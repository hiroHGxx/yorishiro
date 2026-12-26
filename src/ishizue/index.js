// 礎（いしずえ / Ishizue）— 水平な面に人形を留めるための追跡エンジン。入口。
//
//   const e = new Ishizue({ width, height, fovLong, cameraHeight });
//   e.pushOrientation(tMs, [x, y, z, w]);   // 端末の向き（カメラ→世界）。来るたびに
//   const r = e.track(tMs, gray);           // 映像1コマごとに
//   const h = e.hit(u, v);                  // 画面の割合座標 → 面の上の点
//
// ここが受け持つのは「いまの姿勢を信じてよいか」の判断と、見失い・復帰の段取り。
// 姿勢を解くのは tracker.js、地図の磨き上げは ba.js、位置の取り直しは reloc.js、端末の向きは sensor.js。
import {Tracker, LAB_PLANE, LAB_FREE} from './tracker.js';
import {Sensor} from './sensor.js';
import {Reloc} from './reloc.js';
import {textureScore} from './detect.js';
import {rcvToQuat, mat3TMul, logSO3} from './vec.js';

const DEG = 180 / Math.PI;
/** 状態: 追えている／仮免（見つけ直したばかり・自信が足りない）／見失い */
const OK = 0,
  TRIAL = 1,
  LOST = 2;
/** コマの間がこれより空いたら「飛んだ」とみなす(ms) */
const GAP_MS = 120;
/** 探し直しは重い。遅い端末では、その重さで次のコマが遅れただけのことがある。それを「飛んだ」と数えて
 *  また探し直す渦に入らないよう、探し直した次のコマは GAP_AFTER まで大目に見る。TIRED より遅れたら、一コマ休む(ms) */
const GAP_AFTER = 400,
  TIRED = 80;
/** 見失ってからこれだけ過ぎたら 'limited' ではなく 'lost' と言う(秒) */
const LOST_SEC = 0.5;
/** 2つの姿勢で、同じ点の写る所が平均でこれだけ（画面の長辺に対する割合）食い違ったら「別の所」とみなす */
const APART = 0.01;

const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const dist3 = (A, B) => Math.hypot(A[0] - B[0], A[1] - B[1], A[2] - B[2]);
/** 点 X[j..j+2] が、姿勢 R, C の画面のどこに写るか（焦点距離 1 の座標）を o に。カメラの後ろなら false */
function seen(R, C, X, j, o) {
  const x = X[j] - C[0],
    y = X[j + 1] - C[1],
    z = X[j + 2] - C[2],
    Z = R[2] * x + R[5] * y + R[8] * z;
  o[0] = (R[0] * x + R[3] * y + R[6] * z) / Z;
  o[1] = (R[1] * x + R[4] * y + R[7] * z) / Z;
  return Z > 0.02;
}

export class Ishizue {
  constructor(o) {
    this.width = o.width;
    this.height = o.height;
    this.long = Math.max(o.width, o.height);
    this.cameraHeight = o.cameraHeight || 0.4;
    const fovLong = o.fovLong || 66;
    this.sensor = new Sensor();
    const f = this.long / 2 / Math.tan(fovLong / 2 / DEG);
    this.trk = new Tracker(o.width, o.height, f, this.cameraHeight, this.sensor);
    this.rl = new Reloc(this.trk);
    /** track() の戻り値。毎回同じ入れ物を使い回す（取っておくなら写すこと） */
    this.out = {
      status: 'starting',
      position: [0, this.cameraHeight, 0],
      quaternion: [0, 0, 0, 1],
      fovLong,
      quality: 0,
      texture: 0,
      tooFast: false,
      points: 0,
    };
    this.Rg = new Float64Array(9); // 最後に確かだった姿勢
    this.Cg = new Float64Array(3);
    this.tex = 0;
    this.plumb = false; // 端末の向き（本当の鉛直）を知って始めた世界か
    this._q = new Float64Array(4);
    this._d = new Float64Array(9);
    this._v = new Float64Array(3);
    this._look = new Float64Array(3);
    this.twin = new Float64Array(3); // 2番手への隔たり
    this._pa = new Float64Array(2);
    this._pb = new Float64Array(2);
    this._sR = new Float64Array(9);
    this._sC = new Float64Array(3);
    this._check = () => this.worth(this.judge(this.trk.t, true));
    this.clear();
  }

  clear() {
    this.mode = OK;
    this.trial = 0; // 仮免で貯めた証拠
    this.wait = 0; // 仮免のまま過ぎたコマ数
    this.doubt = 0; // 平常時からの急落が続いたコマ数
    this.grace = 0; // このコマまでは疑わない（立ち上げの直後）
    this.probe = 0; // 戻った直後の見習いの残りコマ数
    this.moved = false; // 探し直しで別の所へ移ったか
    this.leapt = false; // 探し直しで位置がとんだか（別の所とは限らないが、勢いの見積もりには使えない）
    this.sole = true; // 肩を並べる2番手がいないと確かめてあるか
    this.twin.fill(0);
    this.recheck = 0; // 飛びのあと、必ず探し直す残りコマ数
    this.hunted = false; // 前のコマで探し直したか
    this.tg = 0; // 最後に確かだった時刻と、そのとき見ていた距離
    this.dep = 0;
    // 平常時の「合った割合」「ぴったり合った割合」「証拠の強さ」「残差(px)」
    this.aF = 0.8;
    this.aT = 0.5;
    this.aL = 60;
    this.aS = 0.5;
    this.nA = 0;
    this.trk.tE = 1.2;
  }

  /** カメラ→世界の四元数（three.js と同じ軸）。tMs は track() と同じ時計で */
  pushOrientation(tMs, q) {
    this.sensor.push(tMs, q[0], q[1], q[2], q[3]);
  }

  /** 映像1コマ。gray は width*height の明るさ（左上から） */
  track(tMs, gray) {
    const T = this.trk,
      sn = this.sensor,
      had = sn.ok;
    const back = sn.check(tMs) && !had;
    if (back && this.plumb && T.started && this.mode === OK) sn.align(tMs, T.R);
    T.begin(tMs, gray);
    if (!T.started) return this.first(tMs);
    if (sn.ok && !this.plumb) return this.upright(tMs);

    if (this.tg > tMs) this.tg = tMs; // 時計が戻った（一度だけ先の時刻が届いた、など）: 動ける速さの見積もりを負にしない
    const late = T.tPrev > 0 ? tMs - T.tPrev : 0,
      gap = late > (this.hunted ? GAP_AFTER : GAP_MS);
    const tired = this.hunted && late > TIRED;
    if (gap) {
      T.V.fill(0); // コマが飛んだ: 勢いで先へ延ばさない
      T.Cp.set(T.C);
      this.sole = false;
      this.recheck = 2;
    }
    let solved = false,
      boot = 0;
    if (this.mode === LOST) T.hold();
    else {
      solved = T.step();
      if (!T.booted) boot = this.boot();
      if (boot > 0) solved = true;
    }
    const fixed = boot === 2;

    // 信じてよいか（2=よい 1=あやしい 0=だめ）
    const strict = gap || this.mode !== OK;
    let j = !solved ? 0 : fixed ? 2 : this.judge(tMs, strict);
    if (j === 1 && this.mode === OK && !gap && T.frame < this.grace) j = 2; // 立ち上げの直後は、地図が落ち着くまで待つ
    if (this.mode === OK && !gap) this.doubt = j === 1 ? this.doubt + 1 : 0;

    // だめ・あやしい・戻ったばかりで平常なみでないときは、同じコマで広く探し直して、いちばん良いものを採る
    this.moved = this.leapt = false;
    this.hunted = this.tg > 0 && !fixed && this.shouldSearch(j, strict, tired);
    if (this.hunted) j = this.search(j);
    else if (tired && strict && !this.sole && j > 1) j = 1; // 休んだコマ: 2番手との見分けはまだついていない
    if (j > 0 && this.recheck > 0) this.recheck--;

    const sure = j === 0 ? this.miss(tMs) : this.accept(tMs, j, gap);
    if (sure) {
      T.settle();
      this.keep(tMs);
      this.grow(fixed);
    }
    this.sensor.feedback(tMs, T.R, sure, T.dt);
    T.tPrev = tMs;
    return this.emit();
  }

  /** 最初のコマ。面が見えていれば、重力と「高さ cameraHeight」の仮定だけで始める */
  first(t) {
    const T = this.trk;
    this.plumb = this.sensor.ok;
    if (T.start()) {
      this.mark(t); // 次のコマで見失っても、ここへ戻れるように
      this.out.status = 'tracking';
    } else {
      T.R.set(T.Rp);
      T.C[0] = 0;
      T.C[1] = this.cameraHeight;
      T.C[2] = 0;
      this.out.status = 'starting';
    }
    T.tPrev = t;
    return this.emit();
  }

  /** 端末の向きを知らずに始めた後で、向きが届き始めた: 本当の鉛直が分かったので世界を立て直す。
   *  錨が打ってあれば、その見え方（画素と距離）と水平の向きは保つ */
  upright(t) {
    const T = this.trk,
      R = T.R,
      C = T.C,
      P = T.pivot;
    const x = P[0] - C[0],
      y = P[1] - C[1],
      z = P[2] - C[2];
    const a = R[0] * x + R[3] * y + R[6] * z,
      b = R[1] * x + R[4] * y + R[7] * z,
      c = R[2] * x + R[5] * y + R[8] * z;
    this.sensor.face(t, R);
    this.sensor.predict(t, R);
    T.Rp.set(R);
    for (let i = 0; i < 3; i++) C[i] = P[i] - (R[3 * i] * a + R[3 * i + 1] * b + R[3 * i + 2] * c);
    this.clear();
    if (!(T.hasPivot && C[1] > 0.2 * T.H && T.restart())) {
      T.reset();
      return this.first(t);
    }
    this.plumb = true;
    this.keep(t);
    T.V.fill(0);
    T.tPrev = t;
    this.out.status = 'tracking';
    return this.emit();
  }

  /** 立ち上げ: 視差が出てきたら毎コマ仮の形を求め、十分に出たか、点が減ってきたら確定する。0=まだ 1=仮 2=確定 */
  boot() {
    const T = this.trk;
    if (T.nOkM > T.nOk0) T.nOk0 = T.nOkM;
    const px = T.nOkM >= 10 ? T.parallaxPx() : 0;
    if (!(px > 4)) return 0;
    const due = px > 28 || (px > 8 && T.nOkM < 0.55 * T.nOk0);
    const how = T.bootstrap(due ? 200 : 60); // 2=面の模様で大きさまで決まった 1=立体の形だけ
    const final = due && (how === 2 || px > 40);
    if (!(how === 2 || (how === 1 && px > 14))) return 0;
    if (how === 1) T.floorScale();
    T.bootLabels(final);
    if (final) {
      this.nA = 0;
      this.grace = T.frame + 20;
      return 2;
    }
    if (T.nK === 1 && px > 14 && T.nIn >= 15) {
      T.addKF(false); // 途中の視点も控えておく
      T.baLeft = 0;
    }
    return 1;
  }

  // ───────── 信じてよいかの判断

  /** いまの姿勢を信じてよいか: 2=よい 1=あやしい 0=だめ。strict: コマ飛びの直後・見失いからの復帰中。
   *  見るのは、見えるはずの確かな点のうち合った割合（平常時と比べる）、合った点の散らばり、
   *  センサーの向きとの差、動ける速さ。残差の大きさは地図のゆがみでも増えるので、正誤の見分けには使わない */
  judge(t, strict) {
    const T = this.trk,
      sn = this.sensor.ok,
      turn = 2 * Math.min(4, this.sensor.rate);
    T.gauges();
    mat3TMul(T.Rp, T.R, this._d);
    logSO3(this._d, this._v);
    const ang = Math.hypot(this._v[0], this._v[1], this._v[2]) * DEG;
    const jump = this.tg > 0 ? dist3(T.C, this.Cg) / T.H : 0;
    const F = T.gFrac,
      aF = this.aF;
    if (T.gIn < 8 || F < Math.max(0.2, 0.25 * aF) || T.gCov < 0.3) return 0;
    if ((sn && ang > 8 + turn) || jump > 0.15 + 4e-3 * (t - this.tg)) return 0;
    // 数は合っても、ぴったり合うものが急に減った = 近くの偽の谷
    if (T.gT < 0.3 * this.aT && F < 0.8 * aF) return 1;
    if (strict) {
      const enough = T.gIn >= 12 && F >= Math.max(0.3, 0.38 * aF) && T.gT >= 0.35 * this.aT && T.gCov >= 0.5;
      return enough && !(sn && ang > 7 + turn) ? 2 : 1;
    }
    // 立ち上げ前は「ぜんぶ面」という仮の地図なので、割合が下がるのはふつう
    return !T.booted || F >= Math.min(0.5, Math.max(0.25, 0.55 * aF)) ? 2 : 1;
  }

  /** 証拠の強さ: 「正しい姿勢なら平常時の割合で合う・でたらめならまれにしか合わない」の対数尤度比。
   *  ぴったり合ったかも同じ重さで見る。縞のような模様では、間違った場所でも「だいたい」は合うため */
  proof() {
    const T = this.trk,
      n = T.gW,
      a = T.gFrac * n,
      b = T.gT * n;
    const p = clamp(0.75 * this.aF, 0.3, 0.9),
      q = clamp(0.65 * this.aT, 0.15, 0.9),
      q0 = 0.04 + 0.05 * T.tE;
    const loose = a * Math.log(p / 0.15) + (n - a) * Math.log((1 - p) / 0.85);
    const tight = b * Math.log(q / q0) + (n - b) * Math.log((1 - q) / (1 - q0));
    return 0.5 * loose + 0.5 * tight;
  }

  /** 合い具合が平常なみか */
  usual() {
    const T = this.trk;
    return T.gFrac > 0.7 * this.aF && T.gT > 0.6 * this.aT && this.proof() > 0.4 * this.aL;
  }
  /** 合った割合が平常とほぼ同じか。くり返し模様（布・タイル）では、1周期ずれた所でも「平常なみ」までは合ってしまう */
  same() {
    const T = this.trk;
    return T.gFrac > 0.86 * this.aF && T.gT > 0.78 * this.aT;
  }
  /** もう探し直さなくてよいか: 平常とほぼ同じだけ合い、肩を並べる2番手もいない */
  solid(j) {
    return j === 2 && this.sole && this.same() && this.proof() > 0.7 * this.aL;
  }

  /** judge の結果 v の姿勢の良さ（候補どうしを比べる物差し）: 0=使えない。証拠の強さそのもの、v=2 なら +1000 */
  worth(v) {
    const T = this.trk;
    if (v === 0 || (v === 1 && !(T.gFrac > 0.28 && T.gCov >= 0.5 && T.gIn >= 12))) return 0;
    const L = this.proof();
    return L <= 0 ? 0 : v === 1 ? L : 1000 + L;
  }

  // ───────── 見失いと復帰

  shouldSearch(j, strict, tired) {
    if (j === 0) return true;
    if (tired) return false;
    const fr = this.trk.frame;
    if (j === 1 && (this.mode === OK || fr % 3 === 0)) return true;
    if (strict) return this.recheck > 0 || !this.solid(j);
    return this.probe > 0 && fr % 4 === 0 && !(j === 2 && this.usual());
  }

  /** 姿勢 R, C は、いまの姿勢とは「別の所」か: いま合っている点が、そちらの姿勢では画面のどこに写るかで決める。
   *  くり返し模様で1周期ずれた所なら、どの点もまとめて動く。位置そのものの差では決めない:
   *  点が片側に寄った場面や段のある面では、見え方がほとんど同じまま、位置だけがゆるく動くため */
  apart(R, C) {
    const T = this.trk,
      X = T.pX,
      a = this._pa,
      b = this._pb,
      lim = (0.2 * this.long) / T.f;
    let s = 0,
      n = 0;
    for (let m = 0; m < T.nM; m++) {
      if (!T.cIn[m]) continue;
      n++;
      const j = 3 * T.cP[m];
      s += seen(T.R, T.C, X, j, a) && seen(R, C, X, j, b) ? Math.min(lim, Math.hypot(a[0] - b[0], a[1] - b[1])) : lim;
    }
    return s * T.f >= APART * n * this.long;
  }

  /** 位置を広く探し直す。いまの姿勢（確かさ j）より良いものがあれば採り、なければもとに戻す。採った姿勢の確かさを返す。
   *  別の所に肩を並べる2番手がいるうちは、どちらが本当か言えないので「あやしい」とする（くり返し模様など）。
   *  2番手への隔たり twin は覚えておき、はっきり差がつくまで毎回見比べる */
  search(j) {
    const T = this.trk,
      rl = this.rl,
      w0 = j ? this.worth(j) : 0,
      tw = this.twin;
    if (j && !this.sole) for (let i = 0; i < 3; i++) rl.hint[i] = T.C[i] + tw[i];
    rl.hinted = j > 0 && !this.sole && Math.hypot(tw[0], tw[1], tw[2]) > 0;
    this._sR.set(T.R);
    this._sC.set(T.C);
    let w = rl.attempt(this.Rg, this.Cg, this.look(), this._check, j ? this._sC : null);
    if (w > w0 + (j ? 0.02 * this.aL : 0)) {
      this.moved = j === 0 || this.apart(this._sR, this._sC);
      this.leapt = this.moved || dist3(T.C, this._sC) > 0.05 * T.H;
      if (this.leapt) T.V.fill(0);
      j = w > 1000 ? 2 : 1;
    } else if (j) {
      w = w0;
      T.R.set(this._sR);
      T.C.set(this._sC);
      T.Cp.set(this._sC);
      T.select();
      if (!T.run(4, 0.02 * T.H)) return 0;
      T.gauges();
    } else return 0;
    let w2 = this.moved ? w0 : 0,
      C2 = this._sC;
    for (let i = 0; i < rl.nQ; i++) {
      if (!(rl.qW[i] > w2 && this.apart(rl.qR[i], rl.qC[i]))) continue;
      w2 = rl.qW[i];
      C2 = rl.qC[i];
    }
    this.sole = w - w2 > (this.same() ? Math.max(10, 0.1 * this.aL) : 0.5 * (w % 1000));
    for (let i = 0; i < 3; i++) tw[i] = this.sole ? 0 : C2[i] - T.C[i];
    return this.sole ? j : 1;
  }

  /** 見失ったコマ: 向きはセンサー、位置は据え置き（直前の勢いだけ、すぐに弱めながら） */
  miss(t) {
    const T = this.trk,
      sec = (t - this.tg) * 1e-3;
    this.mode = LOST;
    this.doubt = 0;
    T.R.set(T.Rp);
    T.C.set(T.C1);
    T.nIn = 0;
    for (let i = 0; i < 3; i++) {
      T.V[i] *= 0.7;
      if (sec < 0.15) T.C[i] += T.V[i] * Math.min(T.dt, 0.05);
    }
    this.out.status = sec > LOST_SEC ? 'lost' : 'limited';
    // 立ち上げの前に見失って戻れない: 失うもの（地図）が無いので張り直す。錨を打ったあとでも、点が残っていないなら、待っても戻れない
    if (sec > 1.5 && ((!T.booted && !T.hasPivot) || T.alive() < 8) && T.restart()) {
      this.clear();
      this.keep(t);
      this.out.status = 'limited';
    }
    return false;
  }

  /** 姿勢が求まったコマ。地図に手を入れてよいほど確かなら true */
  accept(t, j, gap) {
    const T = this.trk;
    // 別の所へ移った・コマが飛んだ: 仮免からやり直す（飛んでも、平常なみに合い、2番手もいないなら、そのまま続ける）
    if (this.moved || (gap && this.mode === OK && !(j === 2 && this.sole && this.usual()))) {
      if (this.mode !== TRIAL) this.wait = 0;
      this.mode = TRIAL;
      this.trial = 0;
      this.doubt = 0;
    }
    if (this.mode === TRIAL) {
      // 仮免: 合格の線からの余りを積み上げる。線すれすれで揺れているだけの姿勢は、いくら待っても貯まらない。
      // 証拠（合った点の数と割合）が平常より少ないときは、そのぶんゆっくり貯める。
      // 「だいたい」は合うのに「ぴったり」が合わないのは、縞に沿ってずれた所などの印。長引くほど線を上げ、
      // 弱い一致が居座って貯めるのを防ぐ。両方がそろって少ないのは、見える点が入れ替わっただけなので待たせない
      const F = T.gFrac / this.aF,
        G = T.gT / this.aT,
        off = G < 0.65 * F,
        w = this.wait++;
      const line = off ? Math.min(0.6, 0.36 + 0.02 * Math.max(0, w - 8)) : 0.36;
      const x = 5.5 * (G - line),
        e = clamp(this.proof() / (0.5 * this.aL), 0.15, 1);
      this.trial = Math.max(0, this.trial + (j < 2 ? -0.7 : x < 0 ? Math.max(-0.4, x) : Math.min(1.5, x) * e));
      if (this.trial > 2.6) {
        this.mode = OK;
        this.doubt = 0;
        this.probe = T.booted ? 8 : 0;
      }
    }
    let sure = false;
    if (this.mode === OK) {
      // あやしい状態が長く続いたら（景色が変わったなど）、それを平常とみなし直す
      if (this.doubt > 60) {
        this.doubt = 0;
        this.aF = T.gFrac;
        this.aT = T.gT;
        this.aL = this.proof();
      }
      // 見習い（戻った直後）: 合い具合が平常なみに戻るまでは、地図に手を入れない（ずれた姿勢で地図を汚さない）
      if (this.probe > 0) this.probe = this.usual() ? 0 : this.probe - 1;
      sure = this.doubt === 0 && this.probe === 0;
      this.out.status = this.doubt > 2 ? 'limited' : 'tracking';
      if (this.doubt === 0) this.mark(t);
    } else this.out.status = 'limited';
    if (!gap && !this.leapt) {
      const a = this.mode === OK ? 0.7 : 0.5;
      for (let i = 0; i < 3; i++) T.V[i] += ((T.C[i] - T.C1[i]) / T.dt - T.V[i]) * a;
    }
    return sure;
  }

  /** 最後に確かだった姿勢の控え */
  mark(t) {
    const T = this.trk;
    this.Rg.set(T.R);
    this.Cg.set(T.C);
    this.tg = t;
    let s = 0,
      n = 0;
    for (let m = 0; m < T.nM; m++) {
      if (!T.cIn[m]) continue;
      s += T.cPz[m];
      n++;
    }
    if (n > 4) this.dep = s / n;
  }

  /** 平常時の合い具合をならしておく */
  keep(t) {
    const T = this.trk;
    this.mark(t);
    if (!(T.gN >= 8)) return;
    const a = Math.max(0.03, 1 / ++this.nA);
    this.aF += (T.gFrac - this.aF) * a;
    this.aT += (T.gT - this.aT) * a;
    this.aL += (this.proof() - this.aL) * a;
    this.aS += (T.sigNow - this.aS) * a;
    T.tE = clamp(3 * this.aS, 0.7, 2.5);
  }

  /** 最後に見ていた所: 錨が画面の近くにあれば錨、なければ画面の中ほどの面、それも無ければ平均の奥行き */
  look() {
    const T = this.trk,
      R = this.Rg,
      C = this.Cg,
      P = T.pivot,
      o = this._look;
    const x = P[0] - C[0],
      y = P[1] - C[1],
      z = P[2] - C[2],
      Z = R[2] * x + R[5] * y + R[8] * z;
    const u = (T.f * (R[0] * x + R[3] * y + R[6] * z)) / Z,
      v = (T.f * (R[1] * x + R[4] * y + R[7] * z)) / Z;
    if (Z > 0.05 && Math.abs(u) < 0.75 * this.width && Math.abs(v) < 0.75 * this.height) {
      o.set(P);
      return o;
    }
    let d = this.dep || 1.5 * T.H;
    if (R[5] < -0.15) d = Math.min(d, -C[1] / R[5]);
    o[0] = C[0] + d * R[2];
    o[1] = C[1] + d * R[5];
    o[2] = C[2] + d * R[8];
    return o;
  }

  // ───────── 地図を育てる

  /** 確かなコマでだけ呼ぶ: 鍵コマを足し、束調整を1コマ1反復ずつ進める。fixed: 立ち上げが確定したコマ */
  grow(fixed) {
    const T = this.trk;
    if (fixed || (T.booted && T.wantKF())) T.addKF(false);
    if (fixed) {
      // 面への縛りをゆるめて形を出す → 錨の足元の面を選ぶ → 締める
      this.shape(0.04, 5);
      if (T.replane(1.15, 0.15)) T.classify();
      this.shape(0.015, 4);
      if (T.replane(1.15, 0.15)) T.classify();
      this.shape(0, 4);
      T.solve(3, 1e3, 1e2);
    }
    if (T.baLeft > 0) {
      T.baLeft--;
      T.ba.step();
      if (T.baLeft === 5 || T.baLeft === 2 || T.baLeft === 0) T.classify();
      T.solve(2, 1e3, 1e2);
    }
  }
  shape(relax, n) {
    const T = this.trk;
    T.ba.relax = relax;
    for (let i = 0; i < n; i++) T.ba.step();
    T.classify();
  }

  // ───────── 外へ渡すもの

  emit() {
    const T = this.trk,
      o = this.out;
    rcvToQuat(T.R, this._q);
    for (let i = 0; i < 4; i++) o.quaternion[i] = this._q[i];
    for (let i = 0; i < 3; i++) o.position[i] = T.C[i];
    o.fovLong = 2 * Math.atan(this.long / 2 / T.f) * DEG;
    o.points = T.nIn;
    o.quality = this.quality();
    if (T.frame % 6 === 1) {
      const P = T.lastPyr,
        x = textureScore(P.data[2], P.w[2], P.h[2]);
      this.tex += (x - this.tex) * (T.frame === 1 ? 1 : 0.4);
    }
    o.texture = this.tex;
    o.tooFast = this.speed() > (o.tooFast ? 1.3 : 1.75); // 毎秒100度を超えたら真、75度を切ったら偽
    return o;
  }

  /** 追跡の確かさ 0..1: 合った点の数・割合・散らばり。'limited' の間は半分、見失いの間は 0 */
  quality() {
    const T = this.trk,
      st = this.out.status;
    if (st === 'starting' || st === 'lost' || T.nIn < 5) return 0;
    const n = Math.min(1, T.nIn / 40);
    const f = T.booted ? Math.min(1, T.gFrac / 0.6) * (0.4 + 0.6 * Math.min(1, T.gCov / 0.8)) : 0.7;
    return n * f * (st === 'tracking' ? 1 : 0.5);
  }

  /** 回っている速さ(rad/秒)。センサーが無ければ、解いた姿勢の変わりから */
  speed() {
    const T = this.trk;
    if (this.sensor.ok) return this.sensor.rate;
    if (!T.started || T.frame < 3) return 0;
    mat3TMul(T.R1, T.R, this._d);
    logSO3(this._d, this._v);
    return Math.hypot(this._v[0], this._v[1], this._v[2]) / T.dt;
  }

  /** 画面の割合座標(0..1, 左上原点)の視線が面 y=0 に当たる所。当たらない・浅すぎるなら null。
   *  ここで返した所を「錨」とみなし、以後の地図の微調整は、そのまわりが動いて見えないように行う */
  hit(u, v) {
    const T = this.trk,
      R = T.R,
      C = T.C;
    const a = (u * this.width - 0.5 - T.cx) / T.f,
      b = (v * this.height - 0.5 - T.cy) / T.f;
    const dx = R[0] * a + R[1] * b + R[2],
      dy = R[3] * a + R[4] * b + R[5],
      dz = R[6] * a + R[7] * b + R[8];
    const L = Math.sqrt(dx * dx + dy * dy + dz * dz);
    if (!(dy < -0.05 * L)) return null;
    const z = -C[1] / dy,
      x = C[0] + dx * z,
      zz = C[2] + dz * z;
    T.pivot[0] = x;
    T.pivot[1] = 0;
    T.pivot[2] = zz;
    T.pivC.set(C);
    T.hasPivot = true;
    return {position: [x, 0, zz], distance: z * L};
  }

  /** 面と地図を捨てて始め直す */
  recenter() {
    this.trk.reset();
    this.sensor.reset();
    this.clear();
    this.out.status = 'starting';
  }

  /** 点の重ね描き用。state: plane=面の上 free=面から外れた物 new=まだ未確認 out=外れ miss=合わなかった */
  debugPoints() {
    const T = this.trk,
      r = [];
    for (let m = 0; m < T.nM; m++) {
      const st = T.cSt[m];
      if (!st) continue;
      const lab = T.pLabel[T.cP[m]],
        ok = st === 1;
      const state = !ok ? 'miss' : !T.cIn[m] ? 'out' : lab === LAB_PLANE ? 'plane' : lab === LAB_FREE ? 'free' : 'new';
      r.push({
        u: ((ok ? T.cU[m] : T.cPu[m]) + 0.5) / this.width,
        v: ((ok ? T.cV[m] : T.cPv[m]) + 0.5) / this.height,
        state,
      });
    }
    return r;
  }
}
export default Ishizue;
