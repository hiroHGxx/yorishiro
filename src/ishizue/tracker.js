// 礎 — 追跡の本体
// 地図 = 鍵コマ（画像と姿勢）と、鍵コマの画素に根を張った点。点は「面(y=0)の上」か「自由な奥行き」のどちらか。
// 毎コマ: 予想 → 粗い段で全点いっしょに姿勢を直接合わせ → 点ごとに精密合わせ → 頑健な姿勢の最小二乗。
import {Pyramid, sampleAffine} from './image.js';
import {prepTemplate, evalShift, alignShift, EV, AL} from './align.js';
import {bestInCell} from './detect.js';
import {mat3Mul, mat3TMul, expSO3, logSO3, rotRight, orthonormalize, solveSPD} from './vec.js';
import {BA} from './ba.js';

export const MAXP = 720,
  MAXK = 24,
  MAXM = 170,
  NL = 4;
export const NP = 8,
  NP2 = NP * NP,
  NB = NP + 2;
export const LAB_NEW = 0,
  LAB_PLANE = 1,
  LAB_FREE = 2;

const D2R = Math.PI / 180;

export class Tracker {
  constructor(w, h, f, height, sensor) {
    this.w = w;
    this.h = h;
    this.cx = (w - 1) / 2;
    this.cy = (h - 1) / 2;
    this.f = f;
    this.f0 = f;
    this.H = height;
    this.sensor = sensor;
    this.pyr = new Pyramid(w, h, NL);
    // いまの姿勢（R: カメラ→世界・内部軸, C: 位置）
    this.R = new Float64Array(9);
    this.C = new Float64Array(3);
    this.V = new Float64Array(3);
    this.Rp = new Float64Array(9);
    this.Cp = new Float64Array(3); // 予想
    this.R1 = new Float64Array(9);
    this.C1 = new Float64Array(3);
    this.tPrev = 0;
    // 点
    this.pAlive = new Uint8Array(MAXP);
    this.pLabel = new Uint8Array(MAXP);
    this.pHost = new Int16Array(MAXP);
    this.pU = new Float64Array(MAXP);
    this.pV = new Float64Array(MAXP);
    this.pRho = new Float64Array(MAXP);
    this.pX = new Float64Array(3 * MAXP);
    this.pE = new Float64Array(6 * MAXP); // 位置と、点の小さな面を張る2軸
    this.pStr = new Float32Array(MAXP);
    this.pGood = new Float32Array(MAXP);
    this.pTry = new Uint16Array(MAXP);
    this.pCo = new Uint8Array(MAXP); // pCo: 粗い段の点（白い机のかすかな濃淡など）
    this.pOu = new Float32Array(MAXP);
    this.pOv = new Float32Array(MAXP);
    this.pSeen = new Int32Array(MAXP);
    this.pRes = new Float32Array(MAXP); // 直近の残差(px)
    this.pH = new Float32Array(MAXP);
    this.pSg = new Float32Array(MAXP); // 自由な奥行きで解いた高さと、その不確かさ（視差不足なら大）
    this.pPl = new Float32Array(MAXP); // 未確認の点の「面らしさ」(0..1)。まわりの確かめずみの点から見積もる
    this.nP = 0; // 使用中の上限番地
    // 鍵コマ
    this.kUsed = new Uint8Array(MAXK);
    this.kR = [];
    this.kC = [];
    this.kP = [];
    this.kRs = [];
    this.kT = new Float64Array(MAXK);
    this.kSeq = new Int32Array(MAXK);
    this.kOm = new Float64Array(MAXK);
    for (let k = 0; k < MAXK; k++) {
      this.kR.push(new Float64Array(9));
      this.kC.push(new Float64Array(3));
      this.kRs.push(new Float64Array(9));
      this.kP.push(null);
    }
    this.kSens = new Uint8Array(MAXK);
    this.nK = 0;
    this.kNext = 0;
    // 観測（鍵コマ × 点）: 位置と精度（2x2 対称）
    const KO = MAXK * MAXP;
    this.oOk = new Uint8Array(KO);
    this.oU = new Float32Array(KO);
    this.oV = new Float32Array(KO);
    this.oA = new Float32Array(KO);
    this.oB = new Float32Array(KO);
    this.oC = new Float32Array(KO);
    // いまのコマの候補
    this.nM = 0;
    this.cP = new Int32Array(MAXM);
    this.cK = new Int16Array(MAXM);
    this.cW = new Float32Array(MAXM);
    this.cSt = new Uint8Array(MAXM);
    this.cU = new Float64Array(MAXM);
    this.cV = new Float64Array(MAXM);
    this.cA = new Float64Array(MAXM);
    this.cB = new Float64Array(MAXM);
    this.cC = new Float64Array(MAXM);
    this.cZ = new Float32Array(MAXM);
    this.cE = new Float32Array(MAXM);
    this.cIn = new Uint8Array(MAXM);
    this.cAf = new Float64Array(4 * MAXM);
    this.cPu = new Float64Array(MAXM);
    this.cPv = new Float64Array(MAXM);
    this.cPz = new Float64Array(MAXM);
    this.T = [];
    this.GX = [];
    this.GY = [];
    this.S = [];
    this.tOk = [];
    for (let l = 0; l < NL; l++) {
      this.T.push(new Float32Array(MAXM * NP2));
      this.GX.push(new Float32Array(MAXM * NP2));
      this.GY.push(new Float32Array(MAXM * NP2));
      this.S.push(new Float64Array(MAXM * 6));
      this.tOk.push(new Uint8Array(MAXM));
    }
    this.tb = new Float32Array(NB * NB);
    this.cell = Math.max(20, Math.round(Math.sqrt((w * h) / 130)));
    this.gw = Math.ceil(w / this.cell);
    this.gh = Math.ceil(h / this.cell);
    const G = this.gw * this.gh;
    this.g1 = new Int32Array(G);
    this.g2 = new Int32Array(G);
    this.s1 = new Float32Array(G);
    this.s2 = new Float32Array(G);
    this.dcell = Math.max(16, Math.round(Math.sqrt((w * h) / 260)));
    this.dw = Math.ceil(w / this.dcell);
    this.dh = Math.ceil(h / this.dcell);
    this.docc = new Uint8Array(this.dw * this.dh);
    this._gR = 1 / (2 * (1.6 * this.dcell) * (1.6 * this.dcell));
    this.H6 = new Float64Array(36);
    this.g6 = new Float64Array(6);
    this.J = new Float64Array(12);
    this.gB = new Float64Array(3);
    this.gW = 0;
    this.gOk = false;
    this._a = new Float64Array(9);
    this._b = new Float64Array(9);
    this._v = new Float64Array(3);
    this._o4 = new Float64Array(4);
    this._es = new Float64Array(MAXM);
    this.ba = new BA(this);
    this.baLeft = 0;
    this.booted = false;
    this.frame = 0;
    this.lastKF = 0;
    this.pivot = new Float64Array(3);
    this.pivC = new Float64Array(3);
    this.hasPivot = false;
    this.nIn = 0;
    this.nOkM = 0;
    this.sig = 0.5;
    this.sigNow = 0.5;
    this.started = false;
    this.flN = 0;
    this.flL = 0;
    this.tE = 1.2;
  }

  // ───────── 幾何の小物
  /** 点 p の世界位置を、根のある鍵コマから計算し直す */
  refresh(p) {
    const k = this.pHost[p],
      R = this.kR[k],
      C = this.kC[k],
      f = this.f;
    const a = (this.pU[p] - this.cx) / f,
      b = (this.pV[p] - this.cy) / f;
    const dx = R[0] * a + R[1] * b + R[2],
      dy = R[3] * a + R[4] * b + R[5],
      dz = R[6] * a + R[7] * b + R[8];
    const z = 1 / this.pRho[p];
    if (this.pLabel[p] === LAB_PLANE && dy > -0.03) return false;
    const i = 3 * p;
    this.pX[i] = C[0] + dx * z;
    this.pX[i + 1] = C[1] + dy * z;
    this.pX[i + 2] = C[2] + dz * z;
    return z > 0;
  }
  refreshAll() {
    for (let p = 0; p < this.nP; p++) if (this.pAlive[p] && !this.refresh(p)) this.kill(p);
  }
  kill(p) {
    this.pAlive[p] = 0;
    for (let k = 0; k < MAXK; k++) this.oOk[k * MAXP + p] = 0;
  }
  flat(p) {
    const i = 6 * p,
      E = this.pE;
    E[i] = 1;
    E[i + 1] = 0;
    E[i + 2] = 0;
    E[i + 3] = 0;
    E[i + 4] = 0;
    E[i + 5] = 1;
  }
  /** 根の鍵コマに正対する小さな面 */
  fronto(p) {
    const k = this.pHost[p],
      R = this.kR[k],
      i = 6 * p,
      E = this.pE;
    E[i] = R[0];
    E[i + 1] = R[3];
    E[i + 2] = R[6];
    E[i + 3] = R[1];
    E[i + 4] = R[4];
    E[i + 5] = R[7];
  }

  // ───────── 始まり
  reset() {
    this.pAlive.fill(0);
    this.kUsed.fill(0);
    this.oOk.fill(0);
    this.nP = 0;
    this.nK = 0;
    this.kNext = 0;
    this.V.fill(0);
    this.started = false;
    this.booted = false;
    this.baLeft = 0;
    this.f = this.f0;
    this.flN = 0;
    this.ba.reset();
    this.nIn = 0;
    this.hasPivot = false;
  }

  /** 新しい画像。姿勢の予想を作る */
  begin(t, gray) {
    this.pyr.build(gray);
    this.lastPyr = this.pyr;
    this.frame++; // lastPyr: 鍵コマに渡したあとも、このコマの絵を指す
    this.dt = this.tPrev ? Math.min(0.2, Math.max(0.005, (t - this.tPrev) * 1e-3)) : 1 / 30;
    this.t = t;
    const s = this.sensor;
    if (s.ok && s.predict(t, this.Rp)) {
      /* センサーの向き */
    } else if (this.started) this.Rp.set(this.R);
    else if (!s.raw(t, this.Rp)) {
      this.Rp.fill(0);
      this.Rp[0] = 1;
      this.Rp[4] = this.Rp[8] = -0.743;
      this.Rp[5] = -0.669;
      this.Rp[7] = 0.669;
    } // 傾きが一度も届いていない: 机を42度見下ろしていると仮定して始める（途切れているだけなら、最後に届いた向きから）
    // センサーの示す鉛直（カメラ軸）。取り付けの傾き b は束調整が推定する
    this.gOk = false;
    if (s.ok && s.raw(t, this._a)) {
      const S = this._a,
        b = this.ba.b,
        B = this._b,
        G = this.gB;
      expSO3(-b[0], -b[1], -b[2], B);
      for (let i = 0; i < 3; i++) G[i] = B[3 * i] * S[3] + B[3 * i + 1] * S[4] + B[3 * i + 2] * S[5];
      const sg = Math.min(1.5, (this.booted ? 0.5 : 1.0) + (s.rate / D2R) * Math.min(0.025, 0.002 + s.tauSd * 1e-3)) * D2R;
      this.gW = 1 / (sg * sg);
      this.gOk = true;
    }
    for (let i = 0; i < 3; i++) this.Cp[i] = this.C[i] + this.V[i] * this.dt;
  }

  /** 最初の鍵コマ。面が見えていなければ false */
  start() {
    this.R.set(this.Rp);
    this.C[0] = 0;
    this.C[1] = this.H;
    this.C[2] = 0;
    this.V.fill(0);
    this.nM = 0;
    if (!this.hasPivot) this.setPivotCenter();
    this.addKF(true);
    let n = 0;
    for (let p = 0; p < this.nP; p++) if (this.pAlive[p] && this.pPl[p] > 0) n++;
    if (n < 12) {
      this.reset();
      return false;
    }
    this.started = true;
    this.lastKF = this.frame;
    this.nOk0 = 0;
    return true;
  }
  /** 地図に生きている点の数 */
  alive() {
    let n = 0;
    for (let p = 0; p < this.nP; p++) n += this.pAlive[p] ? 1 : 0;
    return n;
  }
  /** 地図だけを捨てて、いまの姿勢・錨のまま張り直す。面が見えていない・模様が足りないときは、何もしない(false)。
   *  空の地図にすると、元の所を映しても照らし合わせる相手がなく、二度と戻れない */
  restart() {
    if (!(this.R[5] < -0.12) || this.corners() < 12) return false;
    this.pAlive.fill(0);
    this.kUsed.fill(0);
    this.oOk.fill(0);
    this.nP = 0;
    this.nK = 0;
    this.kNext = 0;
    this.booted = false;
    this.baLeft = 0;
    this.nOk0 = 0;
    this.flN = 0;
    this.sig = 0.5;
    this.sigNow = 0.5;
    this.f = this.f0;
    this.ba.reset();
    this.nM = 0;
    this.pivC.set(this.C);
    this.addKF(true);
    return true;
  }
  setPivotCenter() {
    const R = this.R,
      C = this.C,
      dy = R[5];
    if (dy < -0.1) {
      const z = Math.min(-C[1] / dy, 6 * this.H);
      this.pivot[0] = C[0] + R[2] * z;
      this.pivot[1] = 0;
      this.pivot[2] = C[2] + R[8] * z;
    } else {
      this.pivot[0] = C[0];
      this.pivot[1] = 0;
      this.pivot[2] = C[2];
    }
    this.pivC.set(C);
  }

  // ───────── 候補えらびとひな型
  select() {
    const R = this.R,
      C = this.C,
      f = this.f,
      cx = this.cx,
      cy = this.cy,
      w = this.w,
      h = this.h,
      gw = this.gw,
      cell = this.cell;
    this.g1.fill(-1);
    this.g2.fill(-1);
    this.s1.fill(0);
    this.s2.fill(0);
    const X = this.pX,
      mg = 9;
    for (let p = 0; p < this.nP; p++) {
      if (!this.pAlive[p]) continue;
      const i = 3 * p,
        x = X[i] - C[0],
        y = X[i + 1] - C[1],
        z = X[i + 2] - C[2];
      const c = R[2] * x + R[5] * y + R[8] * z;
      if (c < 0.02) continue;
      const u = (f * (R[0] * x + R[3] * y + R[6] * z)) / c + cx,
        v = (f * (R[1] * x + R[4] * y + R[7] * z)) / c + cy;
      if (!(u > mg && v > mg && u < w - mg && v < h - mg)) continue;
      const lab = this.pLabel[p];
      let s = (lab === LAB_PLANE ? 3 : lab === LAB_FREE ? 2 : this.pPl[p] > 0 ? 1.4 : 0.8) * (0.15 + this.pGood[p]) * (0.5 + this.pStr[p]);
      if (this.pSeen[p] === this.frame - 1) s *= 1.3;
      const g = ((v / cell) | 0) * gw + ((u / cell) | 0);
      if (s > this.s1[g]) {
        this.g2[g] = this.g1[g];
        this.s2[g] = this.s1[g];
        this.g1[g] = p;
        this.s1[g] = s;
      } else if (s > this.s2[g]) {
        this.g2[g] = p;
        this.s2[g] = s;
      }
    }
    let n = 0;
    for (let g = 0; g < this.g1.length && n < MAXM; g++) if (this.g1[g] >= 0) this.cP[n++] = this.g1[g];
    for (let g = 0; g < this.g2.length && n < MAXM; g++) if (this.g2[g] >= 0) this.cP[n++] = this.g2[g];
    this.nM = 0;
    for (let m = 0; m < n; m++) {
      const p = this.cP[m];
      if (this.source(p, this.nM)) {
        this.cP[this.nM] = p;
        this.nM++;
      }
    }
  }
  /** 点 p のひな型をどの鍵コマから取るか決め、歪みの 2x2（いま→元）を求める */
  source(p, m) {
    const X = this.pX,
      i = 3 * p,
      C = this.C,
      R = this.R,
      f = this.f;
    const x = X[i] - C[0],
      y = X[i + 1] - C[1],
      z = X[i + 2] - C[2],
      L = Math.sqrt(x * x + y * y + z * z);
    let bc = 1e9,
      bk = -1;
    const host = this.pHost[p];
    for (let k = 0; k < MAXK; k++) {
      if (!this.kUsed[k] || !(this.oOk[k * MAXP + p] || k === host)) continue;
      const K = this.kC[k],
        a = X[i] - K[0],
        b = X[i + 1] - K[1],
        c = X[i + 2] - K[2],
        D = Math.sqrt(a * a + b * b + c * c);
      const cs = (a * x + b * y + c * z) / (D * L);
      const lr = Math.abs(Math.log2(D / L));
      const cost = (1 - cs) * 6 + lr * 0.4 + (k === host ? 0 : 0.06);
      if (cost < bc) {
        bc = cost;
        bk = k;
      }
    }
    if (bk < 0 || bc > 3.5) return false;
    // J = d(u,v)/d(面の2軸)
    const E = this.pE,
      e = 6 * p,
      e0 = E[e],
      e1 = E[e + 1],
      e2 = E[e + 2],
      e3 = E[e + 3],
      e4 = E[e + 4],
      e5 = E[e + 5];
    let Z = R[2] * x + R[5] * y + R[8] * z,
      xn = (R[0] * x + R[3] * y + R[6] * z) / Z,
      yn = (R[1] * x + R[4] * y + R[7] * z) / Z;
    let a1 = R[0] * e0 + R[3] * e1 + R[6] * e2,
      b1 = R[1] * e0 + R[4] * e1 + R[7] * e2,
      c1 = R[2] * e0 + R[5] * e1 + R[8] * e2;
    let a2 = R[0] * e3 + R[3] * e4 + R[6] * e5,
      b2 = R[1] * e3 + R[4] * e4 + R[7] * e5,
      c2 = R[2] * e3 + R[5] * e4 + R[8] * e5;
    const p00 = (f / Z) * (a1 - xn * c1),
      p01 = (f / Z) * (a2 - xn * c2),
      p10 = (f / Z) * (b1 - yn * c1),
      p11 = (f / Z) * (b2 - yn * c2);
    const det = p00 * p11 - p01 * p10;
    if (!(Math.abs(det) > ((1e-3 * f * f) / (Z * Z)) * 60)) return false;
    const Q = this.kR[bk],
      K = this.kC[bk],
      x2 = X[i] - K[0],
      y2 = X[i + 1] - K[1],
      z2 = X[i + 2] - K[2];
    Z = Q[2] * x2 + Q[5] * y2 + Q[8] * z2;
    if (!(Z > 0.01)) return false;
    xn = (Q[0] * x2 + Q[3] * y2 + Q[6] * z2) / Z;
    yn = (Q[1] * x2 + Q[4] * y2 + Q[7] * z2) / Z;
    a1 = Q[0] * e0 + Q[3] * e1 + Q[6] * e2;
    b1 = Q[1] * e0 + Q[4] * e1 + Q[7] * e2;
    c1 = Q[2] * e0 + Q[5] * e1 + Q[8] * e2;
    a2 = Q[0] * e3 + Q[3] * e4 + Q[6] * e5;
    b2 = Q[1] * e3 + Q[4] * e4 + Q[7] * e5;
    c2 = Q[2] * e3 + Q[5] * e4 + Q[8] * e5;
    const q00 = (f / Z) * (a1 - xn * c1),
      q01 = (f / Z) * (a2 - xn * c2),
      q10 = (f / Z) * (b1 - yn * c1),
      q11 = (f / Z) * (b2 - yn * c2);
    const id = 1 / det,
      A = this.cAf,
      j = 4 * m;
    A[j] = (q00 * p11 - q01 * p10) * id;
    A[j + 1] = (-q00 * p01 + q01 * p00) * id;
    A[j + 2] = (q10 * p11 - q11 * p10) * id;
    A[j + 3] = (-q10 * p01 + q11 * p00) * id;
    const s2 = Math.abs(A[j] * A[j + 3] - A[j + 1] * A[j + 2]);
    if (!(s2 > 0.12 && s2 < 9)) return false;
    // 極端につぶれた歪みは使わない
    const fr = A[j] * A[j] + A[j + 1] * A[j + 1] + A[j + 2] * A[j + 2] + A[j + 3] * A[j + 3];
    if (fr > 14 * s2 || fr > 16) return false;
    this.cK[m] = bk;
    for (let l = 0; l < NL; l++) this.tOk[l][m] = 0;
    return true;
  }
  /** 段 l のひな型を作る（まだなら） */
  tmpl(m, l) {
    const st = this.tOk[l][m];
    if (st) return st === 1;
    const p = this.cP[m],
      k = this.cK[m],
      A = this.cAf,
      j = 4 * m;
    let us, vs;
    if (k === this.pHost[p]) {
      us = this.pU[p];
      vs = this.pV[p];
    } else {
      const o = k * MAXP + p;
      us = this.oU[o];
      vs = this.oV[o];
    }
    const det = Math.abs(A[j] * A[j + 3] - A[j + 1] * A[j + 2]);
    let ls = Math.round(l + 0.5 * Math.log2(det));
    if (ls < 0) ls = 0;
    else if (ls > NL - 1) ls = NL - 1;
    const r = (1 << l) / (1 << ls),
      q = 1 / (1 << ls),
      P = this.kP[k];
    if (
      !sampleAffine(
        P.data[ls],
        P.w[ls],
        P.h[ls],
        (us + 0.5) * q - 0.5,
        (vs + 0.5) * q - 0.5,
        A[j] * r,
        A[j + 1] * r,
        A[j + 2] * r,
        A[j + 3] * r,
        NB,
        this.tb
      )
    ) {
      this.tOk[l][m] = 2;
      return false;
    }
    prepTemplate(this.tb, NP, this.T[l], this.GX[l], this.GY[l], m * NP2, this.S[l], m * 6);
    this.tOk[l][m] = 1;
    return true;
  }

  // ───────── 姿勢の一歩
  prior(H, g, wr, wt) {
    // 回転と位置の予想に引く
    if (this.gOk) {
      // 重力の綱: v = R^T y を、センサーの鉛直 gB（カメラ軸）へ
      const Q = this.R,
        vx = Q[3],
        vy = Q[4],
        vz = Q[5],
        w = this.gW,
        e0 = this.gB[0] - vx,
        e1 = this.gB[1] - vy,
        e2 = this.gB[2] - vz;
      // dv/dφ = v × φ
      H[0] += w * (vz * vz + vy * vy);
      H[6] -= w * vx * vy;
      H[7] += w * (vz * vz + vx * vx);
      H[12] -= w * vx * vz;
      H[13] -= w * vy * vz;
      H[14] += w * (vx * vx + vy * vy);
      g[0] += w * (vz * e1 - vy * e2);
      g[1] += w * (-vz * e0 + vx * e2);
      g[2] += w * (vy * e0 - vx * e1);
    }
    mat3TMul(this.Rp, this.R, this._a);
    logSO3(this._a, this._v); // R = Rp Exp(v)
    for (let i = 0; i < 3; i++) {
      H[i * 7] += wr;
      g[i] -= wr * this._v[i];
    }
    const R = this.R,
      x = this.C[0] - this.Cp[0],
      y = this.C[1] - this.Cp[1],
      z = this.C[2] - this.Cp[2];
    const a = R[0] * x + R[3] * y + R[6] * z,
      b = R[1] * x + R[4] * y + R[7] * z,
      c = R[2] * x + R[5] * y + R[8] * z;
    H[21] += wt;
    H[28] += wt;
    H[35] += wt;
    g[3] -= wt * a;
    g[4] -= wt * b;
    g[5] -= wt * c;
  }
  apply(d) {
    const R = this.R,
      C = this.C;
    C[0] += R[0] * d[3] + R[1] * d[4] + R[2] * d[5];
    C[1] += R[3] * d[3] + R[4] * d[4] + R[5] * d[5];
    C[2] += R[6] * d[3] + R[7] * d[4] + R[8] * d[5];
    rotRight(R, d[0], d[1], d[2], R);
    orthonormalize(R);
    if (C[1] < 0.02 * this.H) C[1] = 0.02 * this.H;
  }

  /** 段 l で、全パッチの明るさの差から姿勢を直接合わせる */
  direct(l, iters, wr, wt) {
    const s = 1 / (1 << l),
      I = this.pyr.data[l],
      w = this.pyr.w[l],
      h = this.pyr.h[l],
      f = this.f,
      cx = this.cx,
      cy = this.cy;
    const H = this.H6,
      g = this.g6,
      T = this.T[l],
      GX = this.GX[l],
      GY = this.GY[l],
      S = this.S[l],
      X = this.pX;
    const R = this.R,
      C = this.C,
      fl = f * s;
    for (let it = 0; it < iters; it++) {
      H.fill(0);
      g.fill(0);
      let n = 0;
      for (let m = 0; m < this.nM; m++) {
        if (this.tOk[l][m] !== 1) continue;
        const p = this.cP[m],
          i = 3 * p,
          x = X[i] - C[0],
          y = X[i + 1] - C[1],
          z = X[i + 2] - C[2];
        const Z = R[2] * x + R[5] * y + R[8] * z;
        if (Z < 0.02) continue;
        const xn = (R[0] * x + R[3] * y + R[6] * z) / Z,
          yn = (R[1] * x + R[4] * y + R[7] * z) / Z;
        let u = f * xn + cx,
          v = f * yn + cy;
        if (this.pLabel[p] !== LAB_PLANE) {
          u += this.pOu[p];
          v += this.pOv[p];
        }
        if (!evalShift(I, w, h, NP, T, GX, GY, m * NP2, S, m * 6, (u + 0.5) * s - 0.5, (v + 0.5) * s - 0.5)) continue;
        const zc = EV[0];
        if (zc < 0.25) continue;
        const q = 6 * m,
          G11 = S[q],
          G12 = S[q + 1],
          G22 = S[q + 2];
        let wz = (zc - 0.25) / 0.6;
        if (wz > 1) wz = 1;
        const W = (this.cW[m] * wz * wz) / (EV[3] + 6 + 0.012 * (G11 + G22));
        // J (2x6): 回転(カメラ軸) と 位置(カメラ軸)
        const iz = fl / Z;
        const a0 = fl * xn * yn,
          a1 = -fl * (1 + xn * xn),
          a2 = fl * yn,
          a3 = -iz,
          a5 = iz * xn;
        const b0 = fl * (1 + yn * yn),
          b1 = -fl * xn * yn,
          b2 = -fl * xn,
          b4 = -iz,
          b5 = iz * yn;
        // G J
        const c0 = G11 * a0 + G12 * b0,
          c1 = G11 * a1 + G12 * b1,
          c2 = G11 * a2 + G12 * b2,
          c3 = G11 * a3,
          c4 = G12 * b4,
          c5 = G11 * a5 + G12 * b5;
        const d0 = G12 * a0 + G22 * b0,
          d1 = G12 * a1 + G22 * b1,
          d2 = G12 * a2 + G22 * b2,
          d3 = G12 * a3,
          d4 = G22 * b4,
          d5 = G12 * a5 + G22 * b5;
        H[0] += W * (a0 * c0 + b0 * d0);
        H[6] += W * (a1 * c0 + b1 * d0);
        H[7] += W * (a1 * c1 + b1 * d1);
        H[12] += W * (a2 * c0 + b2 * d0);
        H[13] += W * (a2 * c1 + b2 * d1);
        H[14] += W * (a2 * c2 + b2 * d2);
        H[18] += W * a3 * c0;
        H[19] += W * a3 * c1;
        H[20] += W * a3 * c2;
        H[21] += W * a3 * c3;
        H[24] += W * b4 * d0;
        H[25] += W * b4 * d1;
        H[26] += W * b4 * d2;
        H[27] += W * b4 * d3;
        H[28] += W * b4 * d4;
        H[30] += W * (a5 * c0 + b5 * d0);
        H[31] += W * (a5 * c1 + b5 * d1);
        H[32] += W * (a5 * c2 + b5 * d2);
        H[33] += W * (a5 * c3 + b5 * d3);
        H[34] += W * (a5 * c4 + b5 * d4);
        H[35] += W * (a5 * c5 + b5 * d5);
        const e1 = -W * EV[1],
          e2 = -W * EV[2];
        g[0] += a0 * e1 + b0 * e2;
        g[1] += a1 * e1 + b1 * e2;
        g[2] += a2 * e1 + b2 * e2;
        g[3] += a3 * e1;
        g[4] += b4 * e2;
        g[5] += a5 * e1 + b5 * e2;
        n++;
      }
      if (n < 6) return false;
      this.prior(H, g, wr, wt);
      if (!solveSPD(H, g, 6)) return false;
      // 一歩が大きすぎるときは縮める
      const mr = Math.hypot(g[0], g[1], g[2]),
        mt = Math.hypot(g[3], g[4], g[5]);
      const mp = mr * f + (mt * f) / (this.C[1] * 1.5 + 0.05);
      const lim = 14 * (1 << l);
      if (mp > lim) {
        const k = lim / mp;
        for (let i = 0; i < 6; i++) g[i] *= k;
      }
      this.apply(g);
      if (mp < 0.08 * (1 << l)) break;
    }
    return true;
  }

  /** 観測 m の精度 Λ = (σ² G^-1 + s0 I)^-1 を px 単位（段0）で。
   *  sc: 段の縮尺の2乗, vv: 画素の雑音の分散, s0: 位置の床(px²) */
  info2(m, S, sc, vv, s0) {
    const q = 6 * m,
      a = (S[q] * sc) / vv,
      b = (S[q + 1] * sc) / vv,
      c = (S[q + 2] * sc) / vv; // 情報 I。(I^-1 + s I)^-1 = I (I + s I2)^-1
    const d1 = 1 + s0 * a,
      d2 = 1 + s0 * c,
      d3 = s0 * b,
      dt = d1 * d2 - d3 * d3;
    this.cA[m] = (a * d2 - b * d3) / dt;
    this.cB[m] = (b * d1 - a * d3) / dt;
    this.cC[m] = (c * d1 - b * d3) / dt;
  }
  /** 点ごとの精密合わせ */
  measure() {
    const f = this.f,
      cx = this.cx,
      cy = this.cy,
      X = this.pX,
      R = this.R,
      C = this.C;
    let ok = 0;
    for (let m = 0; m < this.nM; m++) {
      const p = this.cP[m],
        i = 3 * p,
        x = X[i] - C[0],
        y = X[i + 1] - C[1],
        z = X[i + 2] - C[2];
      this.cSt[m] = 0;
      const Z = R[2] * x + R[5] * y + R[8] * z;
      if (Z < 0.02) continue;
      const pu = (f * (R[0] * x + R[3] * y + R[6] * z)) / Z + cx,
        pv = (f * (R[1] * x + R[4] * y + R[7] * z)) / Z + cy;
      this.cPu[m] = pu;
      this.cPv[m] = pv;
      this.cPz[m] = Z;
      if (!(pu > 6 && pv > 6 && pu < this.w - 7 && pv < this.h - 7)) continue;
      let u = pu,
        v = pv;
      if (this.pLabel[p] !== LAB_PLANE) {
        u += this.pOu[p];
        v += this.pOv[p];
      }
      this.cSt[m] = 2;
      const P = this.pyr;
      if (this.pCo[p]) {
        // 粗い段だけで測る
        if (!this.tmpl(m, 2)) {
          this.cSt[m] = 0;
          continue;
        }
        if (
          !alignShift(
            P.data[2],
            P.w[2],
            P.h[2],
            NP,
            this.T[2],
            this.GX[2],
            this.GY[2],
            m * NP2,
            this.S[2],
            m * 6,
            (u + 0.5) * 0.25 - 0.5,
            (v + 0.5) * 0.25 - 0.5,
            7,
            2
          )
        )
          continue;
        this.cZ[m] = AL[2];
        if (AL[2] < 0.65) continue;
        this.cU[m] = (AL[0] + 0.5) * 4 - 0.5;
        this.cV[m] = (AL[1] + 0.5) * 4 - 0.5;
        this.info2(m, this.S[2], 1 / 16, Math.max(AL[3], 0.3) * 2, 0.12);
        this.cSt[m] = 1;
        ok++;
        continue;
      }
      if (!this.tmpl(m, 1)) {
        this.cSt[m] = 0;
        continue;
      }
      if (
        !alignShift(
          P.data[1],
          P.w[1],
          P.h[1],
          NP,
          this.T[1],
          this.GX[1],
          this.GY[1],
          m * NP2,
          this.S[1],
          m * 6,
          (u + 0.5) * 0.5 - 0.5,
          (v + 0.5) * 0.5 - 0.5,
          7,
          3.5
        )
      )
        continue;
      const z1 = AL[2],
        u1 = (AL[0] + 0.5) * 2 - 0.5,
        v1 = (AL[1] + 0.5) * 2 - 0.5,
        r1 = AL[3];
      if (z1 < 0.6) {
        this.cZ[m] = z1;
        continue;
      }
      let lv = 1;
      if (
        this.tmpl(m, 0) &&
        alignShift(P.data[0], P.w[0], P.h[0], NP, this.T[0], this.GX[0], this.GY[0], m * NP2, this.S[0], m * 6, u1, v1, 6, 1.6)
      ) {
        if (AL[2] > 0.7 && AL[2] > z1 - 0.2) lv = 0;
      }
      const S = this.S[lv];
      let rv, sc;
      if (lv === 0) {
        this.cU[m] = AL[0];
        this.cV[m] = AL[1];
        this.cZ[m] = AL[2];
        rv = AL[3];
        sc = 1;
      } else {
        this.cU[m] = u1;
        this.cV[m] = v1;
        this.cZ[m] = z1;
        rv = r1;
        sc = 0.25;
        if (z1 < 0.72) continue;
      }
      this.info2(m, S, sc, Math.max(rv, 3) * 2.0, 0.04); // 隣どうしの相関ぶん割り引く
      this.cSt[m] = 1;
      ok++;
    }
    this.nOkM = ok;
    return ok;
  }

  /** 測れた位置から姿勢を解く。kind: 0=地図だけ */
  solve(iters, wr, wt) {
    const f = this.f,
      cx = this.cx,
      cy = this.cy,
      X = this.pX,
      R = this.R,
      C = this.C,
      H = this.H6,
      g = this.g6,
      es = this._es;
    let sig = this.sig,
      n = 0;
    for (let it = 0; it <= iters; it++) {
      n = 0;
      const last = it === iters;
      if (!last) {
        H.fill(0);
        g.fill(0);
      }
      // 残差のばらつき（中央値）を先に見る
      for (let m = 0; m < this.nM; m++) {
        if (this.cSt[m] !== 1) continue;
        const p = this.cP[m],
          i = 3 * p,
          x = X[i] - C[0],
          y = X[i + 1] - C[1],
          z = X[i + 2] - C[2];
        const Z = R[2] * x + R[5] * y + R[8] * z;
        const eu = this.cU[m] - ((f * (R[0] * x + R[3] * y + R[6] * z)) / Z + cx),
          ev = this.cV[m] - ((f * (R[1] * x + R[4] * y + R[7] * z)) / Z + cy);
        // px 相当（Λ の上限 25 = 0.2px）
        const e = Math.sqrt(Math.max(0, this.cA[m] * eu * eu + 2 * this.cB[m] * eu * ev + this.cC[m] * ev * ev)) * 0.2;
        this.cE[m] = e;
        if (this.cW[m] >= 0.5) es[n++] = e;
      }
      if (n < 5) {
        n = 0;
        for (let m = 0; m < this.nM; m++) if (this.cSt[m] === 1) es[n++] = this.cE[m];
        if (n < 5) return false;
      }
      const med = quickMedian(es, n);
      sig = Math.min(1.5, Math.max(0.12, 1.4826 * med * 0.85));
      if (last) break;
      const c2 = it < 2 ? 36 * sig * sig : 20 * sig * sig; // Tukey の幅
      for (let m = 0; m < this.nM; m++) {
        if (this.cSt[m] !== 1) continue;
        const e = this.cE[m];
        let w = 1 - (e * e) / c2;
        if (w <= 0) continue;
        w = w * w * this.cW[m];
        const p = this.cP[m],
          i = 3 * p,
          x = X[i] - C[0],
          y = X[i + 1] - C[1],
          z = X[i + 2] - C[2];
        const Z = R[2] * x + R[5] * y + R[8] * z,
          xn = (R[0] * x + R[3] * y + R[6] * z) / Z,
          yn = (R[1] * x + R[4] * y + R[7] * z) / Z;
        const eu = this.cU[m] - (f * xn + cx),
          ev = this.cV[m] - (f * yn + cy);
        const iz = f / Z,
          a0 = f * xn * yn,
          a1 = -f * (1 + xn * xn),
          a2 = f * yn,
          a3 = -iz,
          a5 = iz * xn;
        const b0 = f * (1 + yn * yn),
          b1 = -f * xn * yn,
          b2 = -f * xn,
          b4 = -iz,
          b5 = iz * yn;
        const L11 = w * this.cA[m],
          L12 = w * this.cB[m],
          L22 = w * this.cC[m];
        const c0 = L11 * a0 + L12 * b0,
          c1 = L11 * a1 + L12 * b1,
          cc2 = L11 * a2 + L12 * b2,
          c3 = L11 * a3,
          c4 = L12 * b4,
          c5 = L11 * a5 + L12 * b5;
        const d0 = L12 * a0 + L22 * b0,
          d1 = L12 * a1 + L22 * b1,
          d2 = L12 * a2 + L22 * b2,
          d3 = L12 * a3,
          d4 = L22 * b4,
          d5 = L12 * a5 + L22 * b5;
        H[0] += a0 * c0 + b0 * d0;
        H[6] += a1 * c0 + b1 * d0;
        H[7] += a1 * c1 + b1 * d1;
        H[12] += a2 * c0 + b2 * d0;
        H[13] += a2 * c1 + b2 * d1;
        H[14] += a2 * cc2 + b2 * d2;
        H[18] += a3 * c0;
        H[19] += a3 * c1;
        H[20] += a3 * cc2;
        H[21] += a3 * c3;
        H[24] += b4 * d0;
        H[25] += b4 * d1;
        H[26] += b4 * d2;
        H[27] += b4 * d3;
        H[28] += b4 * d4;
        H[30] += a5 * c0 + b5 * d0;
        H[31] += a5 * c1 + b5 * d1;
        H[32] += a5 * cc2 + b5 * d2;
        H[33] += a5 * c3 + b5 * d3;
        H[34] += a5 * c4 + b5 * d4;
        H[35] += a5 * c5 + b5 * d5;
        const f1 = L11 * eu + L12 * ev,
          f2 = L12 * eu + L22 * ev;
        g[0] += a0 * f1 + b0 * f2;
        g[1] += a1 * f1 + b1 * f2;
        g[2] += a2 * f1 + b2 * f2;
        g[3] += a3 * f1;
        g[4] += b4 * f2;
        g[5] += a5 * f1 + b5 * f2;
      }
      this.prior(H, g, wr, wt);
      if (!solveSPD(H, g, 6)) return false;
      this.apply(g);
    }
    this.sig += (sig - this.sig) * 0.3;
    const thr = Math.max(0.9, 4.2 * sig);
    let nin = 0;
    for (let m = 0; m < this.nM; m++) {
      this.cIn[m] = 0;
      if (this.cSt[m] !== 1) continue;
      if (this.cE[m] < thr) {
        this.cIn[m] = 1;
        nin++;
      }
    }
    this.nIn = nin;
    this.sigNow = sig;
    return nin >= 5;
  }

  /** 1コマ。true なら姿勢が解けた（信用してよいかは入口の judge が決める） */
  step() {
    this.R1.set(this.R);
    this.C1.set(this.C);
    this.R.set(this.Rp);
    this.C.set(this.Cp);
    this.select();
    return this.run(6, 0.02 * this.H * (0.5 + this.dt * 30) + 0.35 * Math.hypot(this.V[0], this.V[1], this.V[2]) * this.dt);
  }
  /** 見失っている間: 追跡はせず、前の姿勢の控えと、センサーの向きだけを置く */
  hold() {
    this.R1.set(this.R);
    this.C1.set(this.C);
    this.R.set(this.Rp);
    this.nM = 0;
    this.nIn = 0;
  }
  /** いまの R,C の近くで、粗い段から精密に合わせる。sp: 位置の予想の許し(m) */
  run(iters, sp) {
    const n = this.nM;
    for (let m = 0; m < n; m++) {
      const p = this.cP[m],
        lab = this.pLabel[p],
        r = this.pRes[p];
      let w = lab === LAB_PLANE ? 1 : lab === LAB_FREE ? 0.7 : this.pPl[p] > 0 ? (this.booted ? 0.15 : 0.8) : this.booted ? 0.02 : 0.2;
      w *= 0.3 + 0.7 * this.pGood[p];
      this.cW[m] = w / (1 + (r / 2.5) * (r / 2.5));
      this.cSt[m] = 0;
      this.cIn[m] = 0;
    }
    this.nIn = 0;
    this.nOkM = 0;
    if (n < 6) return false;
    // センサーの向きの信用: ふだん 0.35度、速く振っているときは緩める
    const rate = this.sensor.rate,
      sr = (this.sensor.ok ? 0.35 + 1.0 * Math.min(3, rate) : 3) * D2R,
      wr = 1 / (sr * sr),
      wt = 1 / (sp * sp);
    for (let m = 0; m < n; m++) {
      this.tmpl(m, 3);
      this.tmpl(m, 2);
    }
    this.direct(3, iters, wr, wt);
    this.direct(2, iters, wr, wt);
    this.measure();
    let good = false;
    if (this.nOkM >= 5) good = this.solve(5, wr, wt * 0.3);
    return good;
  }
  /** 合い具合を数える。確かめずみの点だけで数え、それが少ない所（見始めたばかりの場所）ではまだ確かでない点も入れる。
   *  gFrac: 見えるはずの点のうち合った割合、gT: ぴったり合った割合、gCov: 点のある升のうち合った升の割合 */
  gauges() {
    this.tally(this.booted);
    if (this.booted && this.gN < 14) this.tally(false);
  }
  tally(sureOnly) {
    // 点の重み: 角のように2方向に手がかりがある点は重く、縞や線の上の点（線に沿ってどこでも合う）は軽く
    const q = this.vq || (this.vq = new Uint8Array(40));
    q.fill(0);
    let nc = 0,
      ni = 0,
      W = 0,
      Wi = 0,
      Wt = 0;
    const gx = 4 / this.w,
      gy = 5 / this.h,
      X = this.pX,
      R = this.R,
      C = this.C,
      S = this.S[1],
      ok = this.tOk[1];
    for (let m = 0; m < this.nM; m++) {
      const p = this.cP[m];
      if (sureOnly && this.pLabel[p] === LAB_NEW) continue;
      if (this.pTry[p] > 8 && this.pGood[p] < 0.35) continue;
      const i = 3 * p,
        x = X[i] - C[0],
        y = X[i + 1] - C[1],
        z = X[i + 2] - C[2],
        Z = R[2] * x + R[5] * y + R[8] * z;
      if (Z < 0.02) continue;
      const u = (this.f * (R[0] * x + R[3] * y + R[6] * z)) / Z + this.cx,
        v = (this.f * (R[1] * x + R[4] * y + R[7] * z)) / Z + this.cy;
      if (!(u > 8 && v > 8 && u < this.w - 9 && v < this.h - 9)) continue;
      const j = 6 * m;
      let w = 0.4;
      if (ok[m] === 1) {
        const a = S[j],
          b = S[j + 1],
          c = S[j + 2],
          t = a + c;
        w = t > 0 ? (4 * (a * c - b * b)) / (t * t) : 0;
        w = 0.1 + 0.9 * Math.min(1, 1.6 * w);
      }
      const c = ((v * gy) | 0) * 4 + ((u * gx) | 0);
      nc++;
      W += w;
      q[c] |= 1;
      if (this.cSt[m] === 1 && this.cE[m] < this.tE) Wt += w;
      if (this.cIn[m]) {
        ni++;
        Wi += w;
        q[c + 20] = 1;
      }
    }
    let a = 0,
      b = 0;
    for (let c = 0; c < 20; c++) {
      a += q[c] & 1;
      b += q[c + 20];
    }
    this.gN = nc;
    this.gIn = ni;
    this.gFrac = nc ? Wi / W : 0;
    this.gCov = a ? b / a : 0;
    this.gT = nc ? Wt / W : 0;
    this.gW = W; // このコマの残りの計算では、重力の綱（prior）の重みも、この値になる。別々の値に分けても、実写62本×3通りで良くはならなかったので、このままにしている
  }

  /** うまくいったコマの後始末: 点の成績、ずれの記録 */
  settle() {
    for (let m = 0; m < this.nM; m++) {
      const p = this.cP[m],
        st = this.cSt[m];
      if (st === 0) continue;
      this.pTry[p]++;
      if (st === 1) {
        const i = 3 * p,
          X = this.pX,
          R = this.R,
          C = this.C,
          x = X[i] - C[0],
          y = X[i + 1] - C[1],
          z = X[i + 2] - C[2],
          Z = R[2] * x + R[5] * y + R[8] * z;
        const eu = this.cU[m] - ((this.f * (R[0] * x + R[3] * y + R[6] * z)) / Z + this.cx),
          ev = this.cV[m] - ((this.f * (R[1] * x + R[4] * y + R[7] * z)) / Z + this.cy);
        this.pOu[p] = eu;
        this.pOv[p] = ev;
        this.pSeen[p] = this.frame;
        this.pRes[p] += (this.cE[m] - this.pRes[p]) * 0.4;
        this.pGood[p] += ((this.cIn[m] ? 1 : 0.3) - this.pGood[p]) * 0.1;
      } else {
        this.pGood[p] -= this.pGood[p] * 0.07;
        this.pOu[p] *= 0.7;
        this.pOv[p] *= 0.7;
        if (this.pTry[p] > 12 && this.pGood[p] < 0.12) this.kill(p);
      }
    }
  }

  // ───────── 立ち上げ: どの点が面の上かを、視差が出た時点で多数決する
  /** 並進による見かけの動き(px)の中央値。回転だけならここまで動くはず、という位置との差 */
  parallaxPx() {
    const f = this.f,
      cx = this.cx,
      cy = this.cy,
      R = this.Rp,
      es = this._es;
    let n = 0;
    for (let m = 0; m < this.nM; m++) {
      if (this.cSt[m] !== 1) continue;
      const p = this.cP[m],
        k = this.pHost[p],
        Q = this.kR[k];
      if (this.kSeq[k] !== 0) continue; // 最初の鍵コマに対して測る
      const a = (this.pU[p] - cx) / f,
        b = (this.pV[p] - cy) / f,
        dx = Q[0] * a + Q[1] * b + Q[2],
        dy = Q[3] * a + Q[4] * b + Q[5],
        dz = Q[6] * a + Q[7] * b + Q[8];
      const Z = R[2] * dx + R[5] * dy + R[8] * dz;
      if (Z < 0.05) continue;
      es[n++] = Math.hypot(
        (f * (R[0] * dx + R[3] * dy + R[6] * dz)) / Z + cx - this.cU[m],
        (f * (R[1] * dx + R[4] * dy + R[7] * dz)) / Z + cy - this.cV[m]
      );
    }
    return n < 8 ? 0 : quickMedian(es, n);
  }
  /** 仮説 (R,C) の採点。面の点は再投影(2次元の一致)、それ以外は「どこかの奥行きで説明がつくか」(1次元の一致=半分の重み)。
   *  面の点が細い帯に並ぶだけ（縦の面の文字の行など）のときは、面としての重みを落とす */
  scoreHyp(R, C, thr, mark) {
    const f = this.f,
      cx = this.cx,
      cy = this.cy,
      X = this.hX,
      t2 = thr * thr;
    let sp = 0,
      se = 0;
    this.hPl = 0;
    this.hEp = 0;
    let sw = 0,
      mx = 0,
      mz = 0,
      xx = 0,
      xz = 0,
      zz = 0;
    for (let m = 0; m < this.nM; m++) {
      if (mark) mark[m] = 0;
      if (this.cSt[m] !== 1) continue;
      const p = this.cP[m],
        i = 3 * m,
        w = this.hW[m],
        xm = (this.cU[m] - cx) / f,
        ym = (this.cV[m] - cy) / f;
      let x = X[i] - C[0],
        y = X[i + 1] - C[1],
        z = X[i + 2] - C[2];
      let Z = R[2] * x + R[5] * y + R[8] * z;
      if (Z > 0.02 && this.hE[m]) {
        const eu = f * ((R[0] * x + R[3] * y + R[6] * z) / Z - xm),
          ev = f * ((R[1] * x + R[4] * y + R[7] * z) / Z - ym),
          e2 = eu * eu + ev * ev;
        if (e2 < t2) {
          const q = w * (1 - (0.6 * e2) / t2);
          sp += q;
          this.hPl++;
          if (mark) mark[m] = 1;
          const a = X[i],
            c = X[i + 2];
          sw += q;
          mx += q * a;
          mz += q * c;
          xx += q * a * a;
          xz += q * a * c;
          zz += q * c * c;
          continue;
        }
      }
      const K = this.kC[this.pHost[p]],
        a = K[0] - C[0],
        b = K[1] - C[1],
        c = K[2] - C[2];
      x = X[i] - K[0];
      y = X[i + 1] - K[1];
      z = X[i + 2] - K[2]; // 根からの向き（長さ = 面までの距離）
      const ax = R[0] * a + R[3] * b + R[6] * c,
        ay = R[1] * a + R[4] * b + R[7] * c,
        az = R[2] * a + R[5] * b + R[8] * c;
      const bx = R[0] * x + R[3] * y + R[6] * z,
        by = R[1] * x + R[4] * y + R[7] * z,
        bz = R[2] * x + R[5] * y + R[8] * z;
      const px = xm * bz - bx,
        py = ym * bz - by,
        qx = ax - xm * az,
        qy = ay - ym * az,
        pp = px * px + py * py;
      if (pp < 1e-12) continue;
      const k = (px * qx + py * qy) / pp;
      if (!(k > 0.08 && k < 20)) continue;
      Z = az + k * bz;
      if (Z < 0.02) continue;
      const rx = qx - k * px,
        ry = qy - k * py,
        e = (f * f * (rx * rx + ry * ry)) / (Z * Z);
      if (e < t2) {
        se += 0.5 * w * (1 - (0.6 * e) / t2);
        this.hEp++;
        if (mark) {
          mark[m] = 2;
          this.hK[m] = k;
        }
      }
    }
    let spread = 0;
    if (sw > 1e-6) {
      mx /= sw;
      mz /= sw;
      xx = xx / sw - mx * mx;
      xz = xz / sw - mx * mz;
      zz = zz / sw - mz * mz;
      const t = (xx + zz) * 0.5,
        d = Math.sqrt((xx - zz) * (xx - zz) * 0.25 + xz * xz);
      spread = Math.min(1, Math.sqrt(Math.max(0, t - d)) / (0.1 * this.H));
    }
    return sp * (0.5 + 0.5 * spread) + se;
  }
  /** 仮説を6自由度で磨く。面の点は2次元のずれ、それ以外は奥行きを消した1次元のずれで効かせる */
  refineHyp(R, C, thr, iters) {
    const f = this.f,
      cx = this.cx,
      cy = this.cy,
      X = this.hX,
      H = this.H6,
      g = this.g6,
      J = this.J;
    const R0 = this._sR,
      C0 = this._sC;
    R0.set(this.R);
    C0.set(this.C); // solve 系と同じ道具（prior/apply）を使うので、いまの姿勢を借りる
    this.R.set(R);
    this.C.set(C);
    const sr = (this.rcN > 0 ? 0.4 : 3) * D2R,
      wr = 1 / (sr * sr),
      Q = this.R,
      D = this.C;
    let ok = true;
    const Rp0 = this._sP;
    Rp0.set(this.Rp);
    this.rotPen(R);
    if (this.rcB >= 0) this.Rp.set(this.rcR[this.rcB]);
    for (let it = 0; it < iters; it++) {
      this.scoreHyp(Q, D, thr, this.hMark);
      H.fill(0);
      g.fill(0);
      const c2 = thr * thr;
      for (let m = 0; m < this.nM; m++) {
        const mk = this.hMark[m];
        if (!mk) continue;
        const p = this.cP[m],
          i = 3 * m;
        let x,
          y,
          z,
          dx = 0,
          dy = 0,
          dz = 0;
        if (mk === 1) {
          x = X[i];
          y = X[i + 1];
          z = X[i + 2];
        } else {
          const K = this.kC[this.pHost[p]],
            k = this.hK[m];
          dx = X[i] - K[0];
          dy = X[i + 1] - K[1];
          dz = X[i + 2] - K[2];
          x = K[0] + k * dx;
          y = K[1] + k * dy;
          z = K[2] + k * dz;
        }
        x -= D[0];
        y -= D[1];
        z -= D[2];
        const Z = Q[2] * x + Q[5] * y + Q[8] * z;
        if (Z < 0.02) continue;
        const xn = (Q[0] * x + Q[3] * y + Q[6] * z) / Z,
          yn = (Q[1] * x + Q[4] * y + Q[7] * z) / Z,
          eu = this.cU[m] - (f * xn + cx),
          ev = this.cV[m] - (f * yn + cy),
          iz = f / Z;
        const a0 = f * xn * yn,
          a1 = -f * (1 + xn * xn),
          a2 = f * yn,
          a5 = iz * xn,
          b0 = f * (1 + yn * yn),
          b1 = -f * xn * yn,
          b2 = -f * xn,
          b5 = iz * yn;
        const add = (n1, n2, w) => {
          // 1行: n·e = n·J d
          J[0] = n1 * a0 + n2 * b0;
          J[1] = n1 * a1 + n2 * b1;
          J[2] = n1 * a2 + n2 * b2;
          J[3] = -n1 * iz;
          J[4] = -n2 * iz;
          J[5] = n1 * a5 + n2 * b5;
          const e = n1 * eu + n2 * ev,
            u = 1 - (e * e) / c2,
            ww = u > 0 ? w * u * u : 0;
          if (ww === 0) return;
          for (let r = 0; r < 6; r++) {
            g[r] += ww * J[r] * e;
            for (let c = 0; c <= r; c++) H[r * 6 + c] += ww * J[r] * J[c];
          }
        };
        const w = this.hW[m] * 4; // 観測の細かさ 0.5px
        if (mk === 1) {
          add(1, 0, w);
          add(0, 1, w);
        } else {
          const cz = Q[2] * dx + Q[5] * dy + Q[8] * dz;
          let gu = Q[0] * dx + Q[3] * dy + Q[6] * dz - xn * cz,
            gv = Q[1] * dx + Q[4] * dy + Q[7] * dz - yn * cz;
          const l = Math.hypot(gu, gv);
          if (l < 1e-9) continue;
          gu /= l;
          gv /= l;
          add(-gv, gu, w);
        }
      }
      this.prior(H, g, wr, 1e-2);
      if (!solveSPD(H, g, 6)) {
        ok = false;
        break;
      }
      const mv = Math.hypot(g[0], g[1], g[2]) * f + (Math.hypot(g[3], g[4], g[5]) * f) / this.H;
      this.apply(g);
      if (mv < 0.05) break;
    }
    if (ok) {
      R.set(this.R);
      C.set(this.C);
    }
    this.R.set(R0);
    this.C.set(C0);
    this.Rp.set(Rp0);
    return ok;
  }
  /** センサーの相対回転（最初の鍵コマ → 今）を、時刻のずれの候補ごとに作る */
  sensorCands() {
    const s = this.sensor;
    if (!this.rcR) {
      this.rcR = [];
      for (let i = 0; i < 7; i++) this.rcR.push(new Float64Array(9));
      this.rcB = -1;
    }
    if (!s.ok) return 0;
    let k0 = -1;
    for (let k = 0; k < MAXK; k++) if (this.kUsed[k] && this.kSeq[k] === 0) k0 = k;
    if (k0 < 0) return 0;
    let n = 0;
    const wide = s.tauConf > 1.5 ? 10 : 25;
    for (let j = -3; j <= 3; j++) {
      const tau = s.tau + j * wide;
      if (!s.sample(this.kT[k0] + tau, this._a) || !s.sample(this.t + tau, this._b)) continue;
      mat3TMul(this._a, this._b, this._a);
      mat3Mul(this.kR[k0], this._a, this.rcR[n]);
      n++;
    }
    return n;
  }
  /** いちばん近い回転の候補からの離れ具合で、仮説の点数を割り引く（1 = 割り引きなし） */
  rotPen(R) {
    this.rcB = -1;
    if (!(this.rcN > 0)) return 1;
    let b = 1e9;
    for (let j = 0; j < this.rcN; j++) {
      mat3TMul(this.rcR[j], R, this._a);
      logSO3(this._a, this._v);
      const a = Math.hypot(this._v[0], this._v[1], this._v[2]);
      if (a < b) {
        b = a;
        this.rcB = j;
      }
    }
    const q = b / D2R;
    return 1 / (1 + q * q * q * q);
  }
  /** 立ち上げ。二通りの作り方で位置の仮説を出し、良いものを磨いて選ぶ:
   *  甲 = 面の2点 → 位置、 乙 = 任意の2点 → 動いた向き（エピポーラ）＋ 面の1点 → 大きさ */
  bootstrap(iters) {
    if (!this.hW) {
      this.hW = new Float32Array(MAXM);
      this.hMark = new Uint8Array(MAXM);
      this.hK = new Float64Array(MAXM);
      this.hIx = new Int32Array(MAXM);
      this.tC = new Float64Array(3);
      this.rs = 12345;
      this._sR = new Float64Array(9);
      this._sC = new Float64Array(3);
      this._sP = new Float64Array(9);
      this.rcN = 0;
      this.hX = new Float64Array(3 * MAXM);
      this.hE = new Uint8Array(MAXM);
      this.hIe = new Int32Array(MAXM);
      this.bN = 4;
      this.bR = [];
      this.bC = [];
      this.bS = new Float64Array(this.bN);
      for (let i = 0; i < this.bN; i++) {
        this.bR.push(new Float64Array(9));
        this.bC.push(new Float64Array(3));
      }
    }
    const f = this.f,
      cx = this.cx,
      cy = this.cy,
      ix = this.hIx;
    let n = 0,
      ne = 0;
    const pv = this.pivot,
      PR = this.R,
      PC = this.C,
      qx = pv[0] - PC[0],
      qy = pv[1] - PC[1],
      qz = pv[2] - PC[2],
      qZ = PR[2] * qx + PR[5] * qy + PR[8] * qz;
    let pu = cx,
      pw = cy;
    if (qZ > 0.02) {
      pu = Math.max(0, Math.min(this.w, (f * (PR[0] * qx + PR[3] * qy + PR[6] * qz)) / qZ + cx));
      pw = Math.max(0, Math.min(this.h, (f * (PR[1] * qx + PR[4] * qy + PR[7] * qz)) / qZ + cy));
    }
    for (let m = 0; m < this.nM; m++) {
      if (this.cSt[m] !== 1) continue;
      const du = (this.cU[m] - pu) / (this.w * 0.5),
        dv = (this.cV[m] - pw) / (this.w * 0.5);
      this.hW[m] = 0.3 + 0.7 * Math.exp(-(du * du + dv * dv) * 1.5); // 錨（または画面の中ほど）に近い面をひいき
      ix[n++] = m;
      const p = this.cP[m],
        k = this.pHost[p],
        Q = this.kR[k],
        K = this.kC[k],
        a = (this.pU[p] - cx) / f,
        b = (this.pV[p] - cy) / f; // 根の視線が面に当たる所
      const dx = Q[0] * a + Q[1] * b + Q[2],
        dy = Q[3] * a + Q[4] * b + Q[5],
        dz = Q[6] * a + Q[7] * b + Q[8],
        L = Math.sqrt(a * a + b * b + 1);
      let z = -K[1] / dy;
      const el = dy / L < -0.1 && z < 10 * this.H;
      if (!el) z = 3 * this.H;
      else this.hIe[ne++] = m;
      this.hE[m] = el ? 1 : 0;
      this.hX[3 * m] = K[0] + z * dx;
      this.hX[3 * m + 1] = el ? 0 : K[1] + z * dy;
      this.hX[3 * m + 2] = K[2] + z * dz;
    }
    const X = this.hX;
    if (n < 10 || ne < 6) return 0;
    const B = this.bN,
      bS = this.bS;
    bS.fill(0);
    const keep = (R, C, s) => {
      let w = 0;
      for (let i = 1; i < B; i++) if (bS[i] < bS[w]) w = i;
      if (s > bS[w]) {
        bS[w] = s;
        this.bR[w].set(R);
        this.bC[w].set(C);
      }
    };
    keep(this.R, this.C, this.scoreHyp(this.R, this.C, 3, null) * 1.02 * this.rotPen(this.R));
    const rnd = () => {
      this.rs = (Math.imul(this.rs, 1103515245) + 12345) & 0x7fffffff;
      return this.rs / 0x7fffffff;
    };
    // 回転の候補: 最初の鍵コマから今までのセンサーの相対回転を、時刻のずれを振って作る（ずれはまだ分かっていない）
    const T = this.tC,
      NC = (this.rcN = this.sensorCands());
    for (let it = 0; it < iters; it++) {
      const R = NC > 0 ? this.rcR[(it >> 2) % NC] : this.R;
      const kou = !(it & 2),
        m1 = kou ? this.hIe[(rnd() * ne) | 0] : ix[(rnd() * n) | 0],
        m2 = kou ? this.hIe[(rnd() * ne) | 0] : ix[(rnd() * n) | 0];
      if (m1 === m2) continue;
      if (Math.abs(this.cU[m1] - this.cU[m2]) + Math.abs(this.cV[m1] - this.cV[m2]) < 35) continue;
      if (it & 2) {
        // 乙
        const kh = this.pHost[this.cP[m1]];
        if (this.pHost[this.cP[m2]] !== kh) continue;
        const h = this.kC[kh];
        const m3 = this.hIe[(rnd() * ne) | 0],
          v = this._v,
          c1 = this._c1 || (this._c1 = new Float64Array(3)),
          c2 = this._c2 || (this._c2 = new Float64Array(3));
        const nrm = (m, o) => {
          const i = 3 * m,
            K = this.kC[this.pHost[this.cP[m]]],
            x = (this.cU[m] - cx) / f,
            y = (this.cV[m] - cy) / f;
          const a = R[0] * x + R[1] * y + R[2],
            b = R[3] * x + R[4] * y + R[5],
            c = R[6] * x + R[7] * y + R[8],
            d = X[i] - K[0],
            e = X[i + 1] - K[1],
            g = X[i + 2] - K[2];
          o[0] = b * g - c * e;
          o[1] = c * d - a * g;
          o[2] = a * e - b * d;
        };
        nrm(m1, c1);
        nrm(m2, c2);
        v[0] = c1[1] * c2[2] - c1[2] * c2[1];
        v[1] = c1[2] * c2[0] - c1[0] * c2[2];
        v[2] = c1[0] * c2[1] - c1[1] * c2[0];
        const l = Math.hypot(v[0], v[1], v[2]);
        if (!(l > 1e-9)) continue;
        v[0] /= l;
        v[1] /= l;
        v[2] /= l;
        // 面の点 m3 が観測の画素に写る大きさ s: (X3 - (h + s v)) の写り = (xm, ym)
        const i = 3 * m3,
          xm = (this.cU[m3] - cx) / f,
          ym = (this.cV[m3] - cy) / f,
          a = X[i] - h[0],
          b = X[i + 1] - h[1],
          c = X[i + 2] - h[2];
        const px = R[0] * a + R[3] * b + R[6] * c,
          py = R[1] * a + R[4] * b + R[7] * c,
          pz = R[2] * a + R[5] * b + R[8] * c,
          tx = R[0] * v[0] + R[3] * v[1] + R[6] * v[2],
          ty = R[1] * v[0] + R[4] * v[1] + R[7] * v[2],
          tz = R[2] * v[0] + R[5] * v[1] + R[8] * v[2];
        const g1 = px - xm * pz,
          g2 = py - ym * pz,
          h1 = tx - xm * tz,
          h2 = ty - ym * tz,
          hh = h1 * h1 + h2 * h2;
        if (!(hh > 1e-9)) continue;
        const s = (g1 * h1 + g2 * h2) / hh;
        if (!(Math.abs(s) < 4 * this.H)) continue;
        T[0] = h[0] + s * v[0];
        T[1] = h[1] + s * v[1];
        T[2] = h[2] + s * v[2];
      } else {
        // 甲
        let a00 = 1e-9,
          a01 = 0,
          a02 = 0,
          a11 = 1e-9,
          a12 = 0,
          a22 = 1e-9,
          g0 = 0,
          g1 = 0,
          g2 = 0;
        for (let q = 0; q < 2; q++) {
          const m = q ? m2 : m1,
            i = 3 * m,
            x = (this.cU[m] - cx) / f,
            y = (this.cV[m] - cy) / f;
          for (let c = 0; c < 2; c++) {
            const s = c ? y : x,
              vx = R[c] - s * R[2],
              vy = R[3 + c] - s * R[5],
              vz = R[6 + c] - s * R[8],
              d = vx * X[i] + vy * X[i + 1] + vz * X[i + 2];
            a00 += vx * vx;
            a01 += vx * vy;
            a02 += vx * vz;
            a11 += vy * vy;
            a12 += vy * vz;
            a22 += vz * vz;
            g0 += vx * d;
            g1 += vy * d;
            g2 += vz * d;
          }
        }
        const c00 = a11 * a22 - a12 * a12,
          c01 = a02 * a12 - a01 * a22,
          c02 = a01 * a12 - a02 * a11,
          det = a00 * c00 + a01 * c01 + a02 * c02;
        if (!(Math.abs(det) > 1e-10)) continue;
        T[0] = (c00 * g0 + c01 * g1 + c02 * g2) / det;
        T[1] = (c01 * g0 + (a00 * a22 - a02 * a02) * g1 + (a01 * a02 - a00 * a12) * g2) / det;
        T[2] = (c02 * g0 + (a01 * a02 - a00 * a12) * g1 + (a00 * a11 - a01 * a01) * g2) / det;
      }
      if (!(T[1] > 0.1 * this.H && T[1] < 6 * this.H)) continue;
      const s = this.scoreHyp(R, T, 3, null);
      let w = 1e9;
      for (let i = 0; i < B; i++) if (bS[i] < w) w = bS[i];
      if (s > w) keep(R, T, s);
    }
    let bi = -1,
      bs = 0;
    for (let i = 0; i < B; i++) {
      if (!(bS[i] > 0)) continue;
      this.refineHyp(this.bR[i], this.bC[i], 2.5, 4);
      this.refineHyp(this.bR[i], this.bC[i], 1.8, 4);
      const s = this.scoreHyp(this.bR[i], this.bC[i], 1.8, null) * this.rotPen(this.bR[i]);
      if (s > bs) {
        bs = s;
        bi = i;
      }
    }
    if (bi < 0) return 0;
    this.R.set(this.bR[bi]);
    this.C.set(this.bC[bi]);
    this.scoreHyp(this.R, this.C, 1.8, this.hMark);
    if (this.hPl >= 8 && this.hPl + this.hEp >= 0.5 * n) return 2;
    return this.hEp >= 25 && this.hPl + this.hEp >= 0.6 * n ? 1 : 0;
  }
  /** 面に模様がなく、立体の形だけが分かったとき: 大きさは決めようがないので、
   *  「見えている物の足もとが面に触れる」ように選ぶ。
   *  点の奥行きの倍率 k は 1=面の上・1未満=面より上・1超=面より下。大きいほうから 6% の所を 1 に合わせる */
  floorScale() {
    if (this.nK !== 1) return;
    let n = 0,
      W = 0;
    const ks = this._es,
      ws = this.hWk || (this.hWk = new Float64Array(MAXM));
    for (let m = 0; m < this.nM; m++) {
      const mk = this.hMark[m];
      if (!mk || this.cSt[m] !== 1 || !this.hE[m]) continue;
      const k = mk === 1 ? 1 : this.hK[m],
        w = this.hW[m];
      let j = n++;
      while (j > 0 && ks[j - 1] < k) {
        ks[j] = ks[j - 1];
        ws[j] = ws[j - 1];
        j--;
      }
      ks[j] = k;
      ws[j] = w;
      W += w;
    }
    if (n < 12) return;
    let a = 0,
      q = 1;
    for (let j = 0; j < n; j++) {
      a += ws[j];
      if (a >= 0.06 * W) {
        q = ks[j];
        break;
      }
    }
    let l = -Math.log(Math.max(0.2, Math.min(5, q)));
    if (this.flN) l = this.flL + (l - this.flL) * 0.3;
    this.flL = l;
    this.flN = 1;
    const s = Math.exp(l); // コマごとに揺れないよう、ゆっくり寄せる
    let k0 = 0;
    for (let k = 0; k < MAXK; k++) if (this.kUsed[k]) k0 = k;
    const K = this.kC[k0],
      C = this.C;
    if (K[1] + s * (C[1] - K[1]) < 0.1 * this.H) return;
    for (let i = 0; i < 3; i++) C[i] = K[i] + s * (C[i] - K[i]);
    for (let m = 0; m < this.nM; m++) {
      if (this.hMark[m] === 2) this.hK[m] *= s;
      else if (this.hMark[m] === 1) {
        this.hMark[m] = 2;
        this.hK[m] = s;
      }
    }
  }
  /** 立ち上げの結果を点に写す。final=false は仮（毎コマやり直す）: 奥行きだけ入れて次のコマの追跡を助ける */
  bootLabels(final) {
    for (let m = 0; m < this.nM; m++) {
      if (this.cSt[m] !== 1) continue;
      const p = this.cP[m],
        k = this.pHost[p],
        K = this.kC[k],
        Q = this.kR[k],
        i = 3 * m,
        mk = this.hMark[m];
      const zp = Q[2] * (this.hX[i] - K[0]) + Q[5] * (this.hX[i + 1] - K[1]) + Q[8] * (this.hX[i + 2] - K[2]);
      if (mk === 1) {
        this.pLabel[p] = final ? LAB_PLANE : LAB_NEW;
        this.pRho[p] = 1 / zp;
        this.flat(p);
        this.pOu[p] = this.pOv[p] = 0;
        if (final) {
          this.pGood[p] = 0.8;
          this.pRes[p] = 0;
        }
      } else if (mk === 2) {
        const Z = this.hK[m] * zp;
        if (!(Z > 0.02)) continue;
        this.pLabel[p] = LAB_FREE;
        this.pRho[p] = 1 / Z;
        this.fronto(p);
        this.pOu[p] = this.pOv[p] = 0;
        if (final) {
          this.pGood[p] = 0.6;
          this.pRes[p] = 0;
        }
      } else if (final) this.pGood[p] *= 0.6;
      if (!this.refresh(p)) this.kill(p);
    }
    if (final) this.booted = true;
  }

  // ───────── 鍵コマ
  wantKF() {
    if (this.frame - this.lastKF < 5) return false;
    // 見ている場所（追えている点の重心）に対する向きと距離の変わり
    let sx = 0,
      sy = 0,
      sz = 0,
      n = 0;
    this.docc.fill(0);
    for (let m = 0; m < this.nM; m++)
      if (this.cIn[m]) {
        const i = 3 * this.cP[m];
        sx += this.pX[i];
        sy += this.pX[i + 1];
        sz += this.pX[i + 2];
        n++;
      }
    if (n < 8) return false;
    sx /= n;
    sy /= n;
    sz /= n;
    const C = this.C,
      x = sx - C[0],
      y = sy - C[1],
      z = sz - C[2],
      L = Math.hypot(x, y, z);
    let best = 9;
    for (let k = 0; k < MAXK; k++) {
      if (!this.kUsed[k]) continue;
      const K = this.kC[k],
        a = sx - K[0],
        b = sy - K[1],
        c = sz - K[2],
        D = Math.hypot(a, b, c);
      const ang = Math.acos(Math.max(-1, Math.min(1, (a * x + b * y + c * z) / (D * L)))) / D2R;
      // 視線の先が画面に入っていたか
      const R = this.kR[k],
        Zk = R[2] * a + R[5] * b + R[8] * c,
        uk = ((R[0] * a + R[3] * b + R[6] * c) / Zk) * this.f,
        vk = ((R[1] * a + R[4] * b + R[7] * c) / Zk) * this.f;
      const off = Zk > 0 ? Math.max(Math.abs(uk) / (this.w * 0.5), Math.abs(vk) / (this.h * 0.5)) : 3;
      const cost = ang / (this.nK < 3 ? 5 : 8) + Math.abs(Math.log2(D / L)) / 0.35 + Math.max(0, off - 0.35) / 0.4;
      if (cost < best) best = cost;
    }
    if (best > 1) return true;
    // 追える点が減ってきた
    return this.nIn < 45 && this.frame - this.lastKF > 15 && best > 0.35;
  }

  freeSlot() {
    for (let k = 0; k < MAXK; k++) if (!this.kUsed[k]) return k;
    // いちばん近い仲間がいる鍵コマを捨てる（最初の1枚と直近2枚は残す）
    let bk = -1,
      bd = 1e9;
    for (let k = 0; k < MAXK; k++) {
      if (this.kSeq[k] === 0 || this.kSeq[k] >= this.kNext - 2) continue;
      let d1 = 1e9,
        d2 = 1e9;
      for (let j = 0; j < MAXK; j++)
        if (j !== k) {
          const A = this.kC[k],
            B = this.kC[j];
          let d = Math.hypot(A[0] - B[0], A[1] - B[1], A[2] - B[2]) / this.H;
          const P = this.kR[k],
            Q = this.kR[j];
          d += 1 - (P[2] * Q[2] + P[5] * Q[5] + P[8] * Q[8]);
          if (d < d1) {
            d2 = d1;
            d1 = d;
          } else if (d < d2) d2 = d;
        }
      const d = d1 * d2;
      if (d < bd) {
        bd = d;
        bk = k;
      }
    }
    this.dropKF(bk);
    return bk;
  }
  dropKF(k) {
    // ここに根のある点は、別の鍵コマへ植え替える
    for (let p = 0; p < this.nP; p++) {
      if (!this.pAlive[p]) continue;
      if (this.pHost[p] === k) {
        let nk = -1,
          bw = 0;
        for (let j = 0; j < MAXK; j++)
          if (j !== k && this.kUsed[j] && this.oOk[j * MAXP + p]) {
            const w = this.oA[j * MAXP + p] + this.oC[j * MAXP + p];
            if (w > bw) {
              bw = w;
              nk = j;
            }
          }
        if (nk < 0) {
          this.kill(p);
          continue;
        }
        const o = nk * MAXP + p,
          i = 3 * p,
          R = this.kR[nk],
          C = this.kC[nk];
        const Z = R[2] * (this.pX[i] - C[0]) + R[5] * (this.pX[i + 1] - C[1]) + R[8] * (this.pX[i + 2] - C[2]);
        if (!(Z > 0.01)) {
          this.kill(p);
          continue;
        }
        this.pHost[p] = nk;
        this.pU[p] = this.oU[o];
        this.pV[p] = this.oV[o];
        this.pRho[p] = 1 / Z;
        this.oOk[o] = 0;
        if (!this.refresh(p)) this.kill(p);
      }
      this.oOk[k * MAXP + p] = 0;
    }
    this.kUsed[k] = 0;
    this.nK--;
  }

  addKF(first) {
    const k = this.freeSlot();
    this.kUsed[k] = 1;
    this.nK++;
    this.kSeq[k] = this.kNext++;
    this.kR[k].set(this.R);
    this.kC[k].set(this.C);
    this.kT[k] = this.t;
    this.kSens[k] = this.sensor.ok && this.sensor.raw(this.t, this.kRs[k]) ? 1 : 0;
    this.kOm[k] = this.sensor.rate;
    // 画像は入れ替えで渡す（写さない）
    const spare = this.kP[k] || new Pyramid(this.w, this.h, NL);
    this.kP[k] = this.pyr;
    this.pyr = spare;
    this.docc.fill(0);
    const dw = this.dw,
      dc = this.dcell;
    for (let m = 0; m < this.nM; m++) {
      const p = this.cP[m],
        o = k * MAXP + p;
      if (this.cSt[m] !== 1 || this.cZ[m] < (this.pCo[p] ? 0.68 : 0.72) || !this.pAlive[p]) continue;
      this.oOk[o] = 1;
      this.oU[o] = this.cU[m];
      this.oV[o] = this.cV[m];
      this.oA[o] = this.cA[m];
      this.oB[o] = this.cB[m];
      this.oC[o] = this.cC[m];
      this.docc[((this.cV[m] / dc) | 0) * dw + ((this.cU[m] / dc) | 0)] = 1;
    }
    this.addPoints(k, first);
    this.lastKF = this.frame;
    this.baLeft = first ? 0 : 8;
    return k;
  }
  newSlot() {
    for (let p = 0; p < this.nP; p++) if (!this.pAlive[p]) return p;
    if (this.nP < MAXP) return this.nP++;
    // いちばん成績の悪い点を追い出す
    let b = -1,
      bs = 1e9;
    for (let p = 0; p < MAXP; p++) {
      const s = this.pGood[p] * (this.pLabel[p] === LAB_PLANE ? 2 : 1) + (this.frame - this.pSeen[p] < 30 ? 1 : 0);
      if (s < bs) {
        bs = s;
        b = p;
      }
    }
    this.kill(b);
    return b;
  }
  addPoints(k, first) {
    this.scan(this.kP[k], (u, v, str, co) => this.plant(k, first, u, v, str, co));
  }
  /** いまの絵で、面の上に植えられる点の数（地図には触らない） */
  corners() {
    let n = 0;
    this.docc.fill(0);
    this.scan(this.lastPyr, (u, v) => {
      if (this.ground(this.R, this.C, (u - this.cx) / this.f, (v - this.cy) / this.f)) n++;
    });
    return n;
  }
  /** 向き (a,b,1) は、面の上にありうるか */
  ground(R, C, a, b) {
    const dy = R[3] * a + R[4] * b + R[5];
    return !(dy / Math.sqrt(a * a + b * b + 1) > -0.12 || -C[1] / dy > 9 * this.H);
  }
  /** 絵 P の、まだ点の無い升（docc）から、植える所を選んで put(u, v, 強さ, 粗い段か) に渡す */
  scan(P, put) {
    const dc = this.dcell * 0.5,
      o = this._o4,
      dw = this.dw,
      dh = this.dh;
    for (let gy = 0; gy < dh; gy++)
      for (let gx = 0; gx < dw; gx++) {
        if (this.docc[gy * dw + gx]) continue;
        const I = P.data[1],
          w = P.w[1],
          h = P.h[1],
          x0 = Math.round(gx * dc),
          y0 = Math.round(gy * dc);
        if (
          !bestInCell(
            I,
            w,
            h,
            Math.max(6, x0),
            Math.max(6, y0),
            Math.min(w - 6, Math.round(x0 + dc)),
            Math.min(h - 6, Math.round(y0 + dc)),
            3,
            1,
            500,
            o
          )
        )
          continue;
        this.docc[gy * dw + gx] = 1;
        put(o[0] * 2 + 0.5, o[1] * 2 + 0.5, Math.min(1, Math.sqrt(o[2]) / 150), 0);
      }
    // 角の見つからなかった所（2×2升）には、粗い段の点を植える
    const dq = this.dcell * 0.25;
    for (let gy = 0; gy < dh; gy += 2)
      for (let gx = 0; gx < dw; gx += 2) {
        const q = gy * dw + gx;
        if (this.docc[q] || (gx + 1 < dw && this.docc[q + 1]) || (gy + 1 < dh && (this.docc[q + dw] || (gx + 1 < dw && this.docc[q + dw + 1]))))
          continue;
        const I = P.data[2],
          w = P.w[2],
          h = P.h[2],
          x0 = Math.round(gx * dq),
          y0 = Math.round(gy * dq);
        if (
          !bestInCell(
            I,
            w,
            h,
            Math.max(6, x0),
            Math.max(6, y0),
            Math.min(w - 6, Math.round(x0 + 2 * dq)),
            Math.min(h - 6, Math.round(y0 + 2 * dq)),
            3,
            1,
            110,
            o
          )
        )
          continue;
        put(o[0] * 4 + 1.5, o[1] * 4 + 1.5, Math.min(0.3, Math.sqrt(o[2]) / 150), 1);
      }
  }
  /** 鍵コマ k の画素 (u,v) に点を植える */
  plant(k, first, u, v, str, co) {
    const R = this.kR[k],
      C = this.kC[k],
      a = (u - this.cx) / this.f,
      b = (v - this.cy) / this.f;
    // 面に当たらない向きの点は、とりあえず錨より少し遠くに
    const r0 = 1 / (1.3 * Math.hypot(this.pivot[0] - C[0], C[1], this.pivot[2] - C[2]) + 1e-3);
    const dy = R[3] * a + R[4] * b + R[5],
      elig = this.ground(R, C, a, b); // 面の上にありうる向きか
    const p = this.newSlot();
    if (p < 0) return;
    for (let m = 0; m < this.nM; m++) if (this.cP[m] === p) this.cSt[m] = this.cIn[m] = 0; // 使い回した番号に、前の点の観測を残さない（このコマの残りの計算が、別の点として使ってしまう）
    // まわりの点の札から: 面の点ばかりなら面、自由な点ばかりならその奥行きから始める
    let wP = 0,
      wF = 0,
      rF = 0;
    if (!first)
      for (let m = 0; m < this.nM; m++) {
        if (!this.cIn[m]) continue;
        const lb = this.pLabel[this.cP[m]];
        if (lb === LAB_NEW) continue;
        const du = this.cU[m] - u,
          dv = this.cV[m] - v,
          g = Math.exp(-(du * du + dv * dv) * this._gR);
        if (g < 0.01) continue;
        if (lb === LAB_PLANE) wP += g;
        else {
          wF += g;
          rF += g / this.cPz[m];
        }
      }
    const pl = !elig ? 0 : first ? 0.6 : (wP + 0.3) / (wP + wF + 0.6);
    this.pAlive[p] = 1;
    this.pLabel[p] = LAB_NEW;
    this.pHost[p] = k;
    this.pU[p] = u;
    this.pV[p] = v;
    this.pRho[p] = elig ? -dy / C[1] : wF > 0.05 ? rF / wF : r0;
    this.pPl[p] = pl;
    this.pSg[p] = 1e9;
    this.pStr[p] = str;
    this.pCo[p] = co;
    this.pGood[p] = first ? 0.7 : 0.5;
    this.pTry[p] = 0;
    this.pOu[p] = 0;
    this.pOv[p] = 0;
    this.pSeen[p] = this.frame;
    this.pRes[p] = 0;
    if (elig) this.flat(p);
    else this.fronto(p);
    if (!this.refresh(p)) this.kill(p);
  }

  /** 錨の足元の水平面を選び直す。候補の高さ y ごとに、錨を打った視点から見て錨に近い向きの点で採点する:
   *    その高さに載っている点 = 賛成（一列に並ぶだけなら4割に割り引く）、
   *    その高さより下に見えている点 = 反対（そこに面があるなら隠れて見えないはず）。
   *  いまの画面では何も動いて見えないように、錨の画素と距離を保って移す。動かしたら true */
  replane(gain, add) {
    const P = this.pivot,
      K = this.pivC,
      nP = this.nP;
    if (!(K[1] > 1e-3)) return false;
    let ax = P[0] - K[0],
      ay = P[1] - K[1],
      az = P[2] - K[2];
    const D = Math.hypot(ax, ay, az);
    ax /= D;
    ay /= D;
    az /= D;
    if (!this._rw) {
      this._rw = new Float32Array(MAXP);
      this._ri = new Int32Array(MAXP);
    }
    const a2 = 1 / (0.17 * 0.17),
      lam = 1.4;
    let n = 0; // 近さの目安 0.17rad（約10度）、反対の重み 1.4
    for (let p = 0; p < nP; p++) {
      if (!this.pAlive[p] || !(this.pSg[p] < 0.04 * D) || this.pGood[p] < 0.2) continue;
      const i = 3 * p,
        x = this.pX[i] - K[0],
        y = this.pX[i + 1] - K[1],
        z = this.pX[i + 2] - K[2],
        L = Math.hypot(x, y, z),
        c = (x * ax + y * ay + z * az) / L;
      if (!(c > 0.3)) continue;
      const q = 1 + 2 * (1 - c) * a2;
      this._rw[n] = 1 / (q * q);
      this._ri[n++] = p;
    }
    if (n < 8) return false;
    const score = y => {
      let on = 0,
        bel = 0,
        c = 0,
        mx = 0,
        mz = 0,
        xx = 0,
        xz = 0,
        zz = 0;
      for (let j = 0; j < n; j++) {
        const p = this._ri[j],
          t = Math.max(0.01 * D, 1.5 * this.pSg[p]),
          e = (this.pH[p] - y) / t,
          w = this._rw[j];
        if (e < 1 && e > -1) {
          const v = w * (1 - e * e),
            X = this.pX[3 * p],
            Z = this.pX[3 * p + 2];
          on += v;
          c++;
          mx += v * X;
          mz += v * Z;
          xx += v * X * X;
          xz += v * X * Z;
          zz += v * Z * Z;
        } else if (e < -1.5) bel += w * Math.min(1, -e - 1.5);
      }
      if (on < 1e-6) return -bel * lam;
      mx /= on;
      mz /= on;
      xx = xx / on - mx * mx;
      xz = xz / on - mx * mz;
      zz = zz / on - mz * mz;
      const m = (xx + zz) * 0.5,
        d = Math.sqrt((xx - zz) * (xx - zz) * 0.25 + xz * xz),
        sp = Math.min(1, Math.sqrt(Math.max(0, m - d)) / (0.05 * D));
      this._sc = c;
      return on * (0.4 + 0.6 * sp) - lam * bel;
    };
    let bs = -1e9,
      by = 0,
      bc = 0;
    for (let j = 0; j < n; j++) {
      if (this._rw[j] < 0.004) continue;
      const y = this.pH[this._ri[j]];
      if (y > 0.6 * K[1]) continue;
      const s = score(y);
      if (s > bs && this._sc >= 5) {
        bs = s;
        by = y;
        bc = this._sc;
      }
    }
    const s0 = score(0);
    if (bc < 5 || !(bs > 0) || Math.abs(by) < 0.012 * D || bs < Math.max(0, s0) * gain + add) return false;
    this.shiftPlane(by);
    return true;
  }
  /** 高さ y の水平面を y=0 に移す（いまのカメラの姿勢は変えない） */
  shiftPlane(y) {
    const C = this.C,
      P = this.pivot;
    if (!(C[1] - y > 0.05 * this.H && C[1] > 0.02 * this.H)) return false;
    // いまのカメラから錨へ向かう視線が、新しい面に当たる所 P'。 X' = s (X - P') + P
    const k = (C[1] - y) / C[1],
      qx = C[0] + (P[0] - C[0]) * k,
      qz = C[2] + (P[2] - C[2]) * k,
      s = 1 / k;
    const tf = A => {
      A[0] = s * (A[0] - qx) + P[0];
      A[1] = s * (A[1] - y);
      A[2] = s * (A[2] - qz) + P[2];
    };
    for (let j = 0; j < MAXK; j++) if (this.kUsed[j]) tf(this.kC[j]);
    tf(this.pivC);
    tf(this.C);
    tf(this.Cp);
    tf(this.C1);
    for (let i = 0; i < 3; i++) this.V[i] *= s;
    for (let p = 0; p < this.nP; p++)
      if (this.pAlive[p]) {
        this.pRho[p] /= s;
        if (this.pLabel[p] === LAB_PLANE) this.pLabel[p] = LAB_FREE;
      }
    this.refreshAll();
    return true;
  }

  /** 視差のたまった点を「面の上」か「自由な奥行き」に振り分ける */
  classify() {
    const f = this.f,
      cx = this.cx,
      cy = this.cy;
    for (let p = 0; p < this.nP; p++) {
      if (!this.pAlive[p]) continue;
      const h = this.pHost[p],
        R = this.kR[h],
        C = this.kC[h],
        a = (this.pU[p] - cx) / f,
        b = (this.pV[p] - cy) / f;
      const dx = R[0] * a + R[1] * b + R[2],
        dy = R[3] * a + R[4] * b + R[5],
        dz = R[6] * a + R[7] * b + R[8];
      const rp = dy < -0.03 ? -dy / C[1] : 0;
      // 自由な奥行きの最小二乗（鍵コマの観測だけで）
      let rho = this.pRho[p],
        sens = 0,
        ef = 0,
        n = 0;
      for (let it = 0; it < 5; it++) {
        let A = 0,
          B = 0,
          wS = 0;
        ef = 0;
        n = 0;
        sens = 0;
        for (let k = 0; k < MAXK; k++) {
          const o = k * MAXP + p;
          if (!this.oOk[o] || k === h) continue;
          const Q = this.kR[k],
            K = this.kC[k],
            tx = C[0] - K[0],
            ty = C[1] - K[1],
            tz = C[2] - K[2];
          // Y*rho = Q^T (d + rho t)
          const vx = dx + rho * tx,
            vy = dy + rho * ty,
            vz = dz + rho * tz;
          const X = Q[0] * vx + Q[3] * vy + Q[6] * vz,
            Y = Q[1] * vx + Q[4] * vy + Q[7] * vz,
            Z = Q[2] * vx + Q[5] * vy + Q[8] * vz;
          if (!(Z > 0.02)) continue;
          const x = X / Z,
            y = Y / Z,
            sX = Q[0] * tx + Q[3] * ty + Q[6] * tz,
            sY = Q[1] * tx + Q[4] * ty + Q[7] * tz,
            sZ = Q[2] * tx + Q[5] * ty + Q[8] * tz;
          const ju = (f / Z) * (sX - x * sZ),
            jv = (f / Z) * (sY - y * sZ),
            eu = this.oU[o] - (f * x + cx),
            ev = this.oV[o] - (f * y + cy);
          const L1 = this.oA[o],
            L2 = this.oB[o],
            L3 = this.oC[o],
            e2 = (L1 * eu * eu + 2 * L2 * eu * ev + L3 * ev * ev) * 0.04,
            w = 1 / (1 + e2);
          A += w * (L1 * ju * ju + 2 * L2 * ju * jv + L3 * jv * jv);
          B += w * (ju * (L1 * eu + L2 * ev) + jv * (L2 * eu + L3 * ev));
          ef += w * e2;
          wS += w;
          n++;
          const sn = Math.sqrt((L1 * ju * ju + 2 * L2 * ju * jv + L3 * jv * jv) * 0.04) * rho * 0.1;
          if (sn > sens) sens = sn;
        }
        if (n === 0 || !(A > 1e-9)) {
          n = 0;
          break;
        }
        ef = Math.sqrt(ef / Math.max(wS, 1e-6));
        let d = B / A;
        const lim = 0.4 * rho;
        if (d > lim) d = lim;
        else if (d < -lim) d = -lim;
        rho += d;
        if (rho < 0.02 / this.H) rho = 0.02 / this.H;
      }
      if (n === 0 || sens < 1.0) {
        this.pSg[p] = 1e9;
        continue;
      } // まだ視差が足りない
      const dist = Math.sqrt(dx * dx + dy * dy + dz * dz) / rho,
        hs = C[1] + dy / rho,
        hgt = Math.abs(hs); // 面からの高さ
      const was = this.pLabel[p],
        sg = ((0.1 * Math.max(0.35, Math.min(1.2, ef))) / sens) * dist; // 高さの不確かさ
      this.pH[p] = hs;
      this.pSg[p] = sg;
      const tol = Math.max(0.01 * dist, Math.min(0.06 * dist, 2.5 * sg)) * (was === LAB_PLANE ? 1.25 : 0.9);
      const flatOk = rp > 0 && hgt < tol;
      if (flatOk) {
        if (was !== LAB_PLANE) {
          this.pLabel[p] = LAB_PLANE;
          this.pRho[p] = hgt < 0.02 * dist ? rho : rp;
          this.flat(p);
          this.pOu[p] = 0;
          this.pOv[p] = 0;
        }
      } else if (ef < 1.2) {
        this.pLabel[p] = LAB_FREE;
        this.pRho[p] = rho;
        if (was !== LAB_FREE) {
          this.pOu[p] = 0;
          this.pOv[p] = 0;
          if (hgt > 0.05 * this.H) this.fronto(p);
        }
      } else {
        this.pGood[p] *= 0.6;
        if (this.pGood[p] < 0.1) {
          this.kill(p);
          continue;
        }
      }
      if (!this.refresh(p)) this.kill(p);
    }
  }
}

/** 並べ替えずに中央値（quickselect・a は壊れる） */
export function quickMedian(a, n) {
  let lo = 0,
    hi = n - 1;
  const k = n >> 1;
  while (lo < hi) {
    const x = a[(lo + hi) >> 1];
    let i = lo,
      j = hi;
    while (i <= j) {
      while (a[i] < x) i++;
      while (a[j] > x) j--;
      if (i <= j) {
        const t = a[i];
        a[i] = a[j];
        a[j] = t;
        i++;
        j--;
      }
    }
    if (k <= j) hi = j;
    else if (k >= i) lo = i;
    else break;
  }
  return a[k];
}
