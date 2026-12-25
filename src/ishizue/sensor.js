// 礎 — 端末センサーの向き: ためておき、任意の時刻の向きを返す。映像との時刻のずれをその場で推定する
import {mat3Mul, mat3TMul, mat3MulT, quatToRcv, logSO3, expSO3, orthonormalize} from './vec.js';

const N = 256;
const TAU_MIN = -240,
  TAU_MAX = 160,
  TAU_STEP = 10,
  NT = (TAU_MAX - TAU_MIN) / TAU_STEP + 1;
const HN = 48; // 見た目から求めた回転の履歴
const STALE = 400; // これだけ札が来なければ、途切れたとみなす(ms)

export class Sensor {
  constructor() {
    this.t = new Float64Array(N);
    this.q = new Float64Array(4 * N);
    this.n = 0; // n: 通し番号
    this.ok = false; // いま頼れるか。コマごとに check() が決める
    /** 遅れ(ms): 「時刻 t の札がついた向き」は実際には t - tau のもの。コマ時刻 t には札 t + tau を引く */
    this.tau = 0;
    this.tauConf = 0;
    this.O = Float64Array.from([1, 0, 0, 0, 1, 0, 0, 0, 1]); // 推定の向き = O * センサーの向き
    this.cost = new Float64Array(NT);
    this.exc = 0;
    this.cnt = 0;
    this.tauSd = 99; // tauSd: 時刻のずれの推定の不確かさ(ms)
    this.hR = new Float64Array(9 * HN);
    this.hT = new Float64Array(HN);
    this.hOk = new Uint8Array(HN);
    this.hn = 0;
    this._lb = -1;
    this._q = new Float64Array(4);
    this._A = new Float64Array(9);
    this._B = new Float64Array(9);
    this._C = new Float64Array(9);
    this._D = new Float64Array(9);
    this._v = new Float64Array(3);
    this.rate = 0; // 直近の角速度 (rad/s)
  }
  reset() {
    this.O.set([1, 0, 0, 0, 1, 0, 0, 0, 1]);
    this.hn = 0;
    this.cost.fill(0);
    this.exc = 0;
    this.cnt = 0;
    this.tauSd = 99;
  }
  /** コマ時刻 t のころの札が届いているか。届いていない間は、見た目だけで追う */
  check(t) {
    const n = this.n;
    this.ok = n > 0 && t - this.t[(n - 1) % N] < STALE && this.t[Math.max(0, n - N) % N] - t < STALE;
    if (!this.ok) this.rate = 0;
    return this.ok;
  }
  /** 途切れから戻ったとき: 見た目で追い続けた姿勢 R に、センサーの側を合わせる */
  align(t, R) {
    if (!this.raw(t, this._A)) return;
    mat3MulT(R, this._A, this.O);
    orthonormalize(this.O);
  }
  /** 鉛直はセンサーのまま、水平の向きだけを R にそろえる */
  face(t, R) {
    this.raw(t, this._A);
    mat3MulT(R, this._A, this._B);
    let s = this._B[2] - this._B[6],
      c = this._B[0] + this._B[8];
    const l = Math.hypot(s, c) || 1;
    s /= l;
    c /= l;
    this.O.set([c, 0, s, 0, 1, 0, -s, 0, c]);
  }

  push(t, x, y, z, w) {
    if (!(isFinite(t) && isFinite(x) && isFinite(y) && isFinite(z) && isFinite(w))) return;
    const l = Math.sqrt(x * x + y * y + z * z + w * w);
    if (!(l > 0.5)) return;
    if (this.n > 0) {
      const p = (this.n - 1) % N;
      if (t <= this.t[p]) {
        if (t < this.t[p] - 500) this.n = 0;
        else return;
      } // 時計が巻き戻ったら作り直す
      else {
        const d = x * this.q[4 * p] + y * this.q[4 * p + 1] + z * this.q[4 * p + 2] + w * this.q[4 * p + 3];
        if (d < 0) {
          x = -x;
          y = -y;
          z = -z;
          w = -w;
        }
        const ad = Math.min(1, Math.abs(d) / l);
        const dt = (t - this.t[p]) * 1e-3;
        const r = (2 * Math.acos(ad)) / Math.max(dt, 0.004);
        this.rate += (r - this.rate) * 0.3;
      }
    }
    const i = this.n % N;
    this.t[i] = t;
    this.q[4 * i] = x / l;
    this.q[4 * i + 1] = y / l;
    this.q[4 * i + 2] = z / l;
    this.q[4 * i + 3] = w / l;
    this.n++;
  }
  /** 札の時刻 t の向き（内部軸の R）。先の時刻は角速度で少しだけ延ばす。信頼できなければ false */
  sample(t, R) {
    const n = this.n;
    if (n === 0) return false;
    const lo = Math.max(0, n - N),
      T = this.t,
      Q = this.q,
      o = this._q;
    let i = n - 1;
    if (t >= T[i % N]) {
      // 外挿: 直近 25〜45ms の角速度
      let j = i;
      while (j > lo && T[i % N] - T[(j - 1) % N] < 45) {
        j--;
        if (T[i % N] - T[j % N] >= 25) break;
      }
      const a = (j % N) * 4,
        b = (i % N) * 4,
        dt = T[i % N] - T[j % N];
      let k = dt > 1 ? Math.min(t - T[i % N], 90) / dt : 0;
      if (t - T[i % N] > 400) k = 0;
      // q = qb * (qa^-1 qb)^k を小角で
      const ax = Q[a],
        ay = Q[a + 1],
        az = Q[a + 2],
        aw = Q[a + 3],
        bx = Q[b],
        by = Q[b + 1],
        bz = Q[b + 2],
        bw = Q[b + 3];
      let dx = aw * bx - ax * bw - ay * bz + az * by,
        dy = aw * by + ax * bz - ay * bw - az * bx,
        dz = aw * bz - ax * by + ay * bx - az * bw;
      dx *= k;
      dy *= k;
      dz *= k;
      const dw = Math.sqrt(Math.max(0, 1 - dx * dx - dy * dy - dz * dz));
      o[0] = bw * dx + bx * dw + by * dz - bz * dy;
      o[1] = bw * dy - bx * dz + by * dw + bz * dx;
      o[2] = bw * dz + bx * dy - by * dx + bz * dw;
      o[3] = bw * dw - bx * dx - by * dy - bz * dz;
    } else {
      while (i > lo && T[i % N] > t) i--;
      if (T[i % N] > t) {
        const b = (i % N) * 4;
        quatToRcv(Q[b], Q[b + 1], Q[b + 2], Q[b + 3], R);
        return false;
      }
      const a = (i % N) * 4,
        b = ((i + 1) % N) * 4,
        k = (t - T[i % N]) / (T[(i + 1) % N] - T[i % N]);
      for (let c = 0; c < 4; c++) o[c] = Q[a + c] * (1 - k) + Q[b + c] * k;
    }
    const l = 1 / Math.sqrt(o[0] * o[0] + o[1] * o[1] + o[2] * o[2] + o[3] * o[3]);
    quatToRcv(o[0] * l, o[1] * l, o[2] * l, o[3] * l, R);
    return true;
  }
  /** コマ時刻 t の生の向き */
  raw(t, R) {
    return this.sample(t + this.tau, R);
  }
  /** コマ時刻 t の向きの予想（ずれの補正ずみ） */
  predict(t, R) {
    if (!this.raw(t, this._A)) {
      if (!this.ok) return false;
    }
    mat3Mul(this.O, this._A, R);
    return true;
  }

  /** 追跡がうまくいったコマの向きで、向きのずれ O と時刻のずれ tau を直す */
  feedback(t, R, ok, dt) {
    const h = this.hn % HN;
    this.hT[h] = t;
    this.hOk[h] = ok ? 1 : 0;
    for (let i = 0; i < 9; i++) this.hR[h * 9 + i] = R[i];
    this.hn++;
    if (!this.ok) return;
    if (ok && this.raw(t, this._A)) {
      mat3MulT(R, this._A, this._B); // R Rs^T
      mat3MulT(this._B, this.O, this._C); // (R Rs^T) O^T
      logSO3(this._C, this._v);
      const a = 1 - Math.exp(-dt / 0.35);
      expSO3(this._v[0] * a, this._v[1] * a, this._v[2] * a, this._D);
      mat3Mul(this._D, this.O, this.O);
      orthonormalize(this.O);
    }
    this.tauStep();
  }
  /** 約 200ms 前の 3 コマぶんの回転を、いろいろなずれで照らし合わせる */
  tauStep() {
    const last = this.hn - 1;
    if (last < 12) return;
    const tNow = this.t[(this.n - 1) % N];
    // センサーの札が tauMax 先まで届いている、いちばん新しい組を選ぶ
    let b = last;
    while (b > last - 20 && b > 4 && this.hT[b % HN] + TAU_MAX > tNow) b--;
    const a = b - 3;
    if (a < Math.max(0, this.hn - HN)) return;
    if (b === this._lb) return;
    this._lb = b;
    const ia = a % HN,
      ib = b % HN;
    if (!this.hOk[ia] || !this.hOk[ib] || !this.hOk[(a + 1) % HN] || !this.hOk[(a + 2) % HN]) return;
    const dt = this.hT[ib] - this.hT[ia];
    if (!(dt > 30 && dt < 400)) return;
    for (let i = 0; i < 9; i++) {
      this._A[i] = this.hR[ia * 9 + i];
      this._B[i] = this.hR[ib * 9 + i];
    }
    mat3TMul(this._A, this._B, this._C);
    logSO3(this._C, this._v);
    const vx = this._v[0],
      vy = this._v[1],
      vz = this._v[2];
    const dec = 0.985;
    this.exc = this.exc * dec + vx * vx + vy * vy + vz * vz;
    this.cnt = this.cnt * dec + 1;
    let bi = -1,
      bc = 1e9;
    for (let k = 0; k < NT; k++) {
      const tau = TAU_MIN + k * TAU_STEP;
      let e = 0;
      if (this.sample(this.hT[ia] + tau, this._A) && this.sample(this.hT[ib] + tau, this._B)) {
        mat3TMul(this._A, this._B, this._C);
        logSO3(this._C, this._v);
        const x = this._v[0] - vx,
          y = this._v[1] - vy,
          z = this._v[2] - vz;
        e = x * x + y * y + z * z;
      } else e = vx * vx + vy * vy + vz * vz;
      this.cost[k] = this.cost[k] * dec + e;
      if (this.cost[k] < bc) {
        bc = this.cost[k];
        bi = k;
      }
    }
    // 谷のとがり具合と残りの大きさから、推定の不確かさ(ms)を見積もる。小さいほど強く寄せる
    if (this.exc < 0.002 || this.cnt < 6 || bi <= 0 || bi >= NT - 1) return;
    const c0 = this.cost[bi - 1],
      c1 = this.cost[bi],
      c2 = this.cost[bi + 1],
      den = c0 - 2 * c1 + c2;
    if (!(den > 1e-9)) return;
    const est = TAU_MIN + (bi + (0.5 * (c0 - c2)) / den) * TAU_STEP,
      kap = den / (TAU_STEP * TAU_STEP);
    const s2 = ((c1 + 1e-5) / (2 * this.cnt)) * 3; // 続く組どうしの重なりぶん(3)を割り増す
    const sd = Math.sqrt((2 * s2) / kap);
    this.tauSd = sd;
    this.tauConf = 12 / sd;
    if (sd < 25) {
      const g = 0.3 / (1 + (sd / 8) * (sd / 8));
      this.tau += (est - this.tau) * g;
    }
  }
}
