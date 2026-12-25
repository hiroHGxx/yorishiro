// 礎 — 復帰: 見失ったあとや大きくコマが飛んだあとに、位置を広く探して取り直す
// 向きは端末センサーで分かっているので、探すのは位置だけ。粗い段(1/8)で、地図の点の小さな絵を
// 予想の場所から上下左右へまとめてずらしながら合わせ、いちばん合うずれから位置を解き、ふつうの精密合わせにつなぐ。
import {MAXK, LAB_PLANE, LAB_FREE} from './tracker.js';
import {solveSPD, mat3MulT} from './vec.js';

const NHY = 12,
  NTRY = 4,
  N = 8,
  NN = N * N,
  MAXR = 56,
  S = 10,
  SW = 2 * S + 1,
  SS = SW * SW,
  LV = 3;

export class Reloc {
  constructor(t) {
    this.t = t;
    const w = (this.w = t.pyr.w[LV]),
      h = (this.h = t.pyr.h[LV]);
    this.inv = new Float32Array(w * h);
    this.I1 = new Float64Array((w + 1) * (h + 1));
    this.I2 = new Float64Array((w + 1) * (h + 1));
    this.z = new Float32Array(MAXR * SS);
    this.b1 = new Float32Array(SS);
    this.b2 = new Float32Array(SS);
    this.acc = new Float32Array(SS);
    this.cnt = new Float32Array(SS);
    this.ix = new Int32Array(MAXR);
    this.x0 = new Int32Array(MAXR);
    this.y0 = new Int32Array(MAXR);
    this.all = new Int32Array(256);
    this.wt = new Float32Array(MAXR);
    this.mu = new Float64Array(MAXR);
    this.mv = new Float64Array(MAXR);
    this.ok = new Uint8Array(MAXR);
    this.A = new Float64Array(9);
    this.g = new Float64Array(3);
    this.cC = new Float64Array(3);
    this.bC = new Float64Array(3);
    this.kd = new Float64Array(MAXK);
    this.turn = 0;
    this.n = 0;
    this.hn = 0;
    this.hC = [];
    for (let i = 0; i < NHY; i++) this.hC.push(new Float64Array(3));
    this.hS = new Float64Array(NHY);
    this.hU = new Uint8Array(NHY);
    this.wR = new Float64Array(9);
    this.wC = new Float64Array(3);
    // 精密に合わせ終えた候補: 姿勢と良さ
    this.qC = [];
    this.qR = [];
    for (let i = 0; i < NTRY; i++) {
      this.qC.push(new Float64Array(3));
      this.qR.push(new Float64Array(9));
    }
    this.qW = new Float64Array(NTRY);
    this.nQ = 0;
    this.hint = new Float64Array(3); // 必ず見比べる位置（前のコマの2番手）
    this.hinted = false;
  }
  /** 今のコマの粗い段の下ごしらえ: 8×8 の窓ごとの 1/（標準偏差×√画素数） */
  image() {
    const {w, h, I1, I2, inv} = this,
      I = this.t.pyr.data[LV],
      W = w + 1;
    for (let y = 0; y < h; y++) {
      let a = 0,
        b = 0;
      for (let x = 0; x < w; x++) {
        const v = I[y * w + x];
        a += v;
        b += v * v;
        I1[(y + 1) * W + x + 1] = I1[y * W + x + 1] + a;
        I2[(y + 1) * W + x + 1] = I2[y * W + x + 1] + b;
      }
    }
    inv.fill(0);
    for (let y = 0; y + N <= h; y++)
      for (let x = 0; x + N <= w; x++) {
        const p = y * W + x,
          q = p + N * W,
          s = I1[q + N] - I1[q] - I1[p + N] + I1[p],
          e = I2[q + N] - I2[q] - I2[p + N] + I2[p],
          v = e - (s * s) / NN;
        inv[y * w + x] = v > NN * 2 ? 1 / Math.sqrt(v) : 0;
      }
  }
  /** 位置の候補 C のまわりを探す。向きは t.Rp。合い具合の山ごとに位置を解いて帳面(hC,hS)に足す */
  coarse(C, peaks) {
    const t = this.t,
      w = this.w,
      h = this.h,
      I = t.pyr.data[LV],
      T = t.T[LV],
      St = t.S[LV],
      q = 1 / (1 << LV);
    t.R.set(t.Rp);
    t.C.set(C);
    t.select();
    this.n = 0;
    let n = 0;
    for (let m = 0; m < t.nM && n < 256; m++) if (t.tmpl(m, LV) && St[m * 6 + 3] > NN * 6) this.all[n++] = m;
    if (n < 8) return 0;
    const R = t.R,
      f = t.f,
      X = t.pX;
    let nr = 0;
    const step = Math.max(1, n / MAXR);
    for (let i = 0; i < n && nr < MAXR; i += step) {
      const m = this.all[i | 0],
        p = t.cP[m],
        j = 3 * p,
        x = X[j] - C[0],
        y = X[j + 1] - C[1],
        z = X[j + 2] - C[2],
        Z = R[2] * x + R[5] * y + R[8] * z;
      const u = (f * (R[0] * x + R[3] * y + R[6] * z)) / Z + t.cx,
        v = (f * (R[1] * x + R[4] * y + R[7] * z)) / Z + t.cy;
      this.ix[nr] = m;
      this.x0[nr] = Math.round((u + 0.5) * q - 0.5 - (N - 1) / 2);
      this.y0[nr] = Math.round((v + 0.5) * q - 0.5 - (N - 1) / 2);
      const lb = t.pLabel[p];
      this.wt[nr] = (lb === LAB_PLANE ? 1 : lb === LAB_FREE ? 0.8 : t.booted ? 0.2 : t.pPl[p] > 0 ? 0.8 : 0.3) * (0.3 + t.pGood[p]);
      nr++;
    }
    this.n = nr;
    const Z = this.z,
      acc = this.acc,
      cnt = this.cnt,
      b1 = this.b1,
      b2 = this.b2;
    acc.fill(0);
    cnt.fill(0);
    let W = 0;
    for (let r = 0; r < nr; r++) {
      const m = this.ix[r],
        o = m * NN,
        k = 1 / Math.sqrt(St[m * 6 + 3]),
        base = r * SS;
      for (let sy = -S, s = 0; sy <= S; sy++)
        for (let sx = -S; sx <= S; sx++, s++) {
          const x = this.x0[r] + sx,
            y = this.y0[r] + sy;
          if (x < 0 || y < 0 || x + N > w || y + N > h) {
            Z[base + s] = -2;
            continue;
          }
          const iv = this.inv[y * w + x];
          if (iv === 0) {
            Z[base + s] = 0;
            continue;
          }
          let d = 0,
            a = o;
          for (let j = 0; j < N; j++) {
            const p = (y + j) * w + x;
            d +=
              T[a] * I[p] +
              T[a + 1] * I[p + 1] +
              T[a + 2] * I[p + 2] +
              T[a + 3] * I[p + 3] +
              T[a + 4] * I[p + 4] +
              T[a + 5] * I[p + 5] +
              T[a + 6] * I[p + 6] +
              T[a + 7] * I[p + 7];
            a += N;
          }
          Z[base + s] = d * iv * k;
        }
      // 1升ぶんの食い違い（奥行き・縮尺の差）を許すため、3×3 の最大をとってから足す
      for (let y = 0; y < SW; y++)
        for (let x = 0; x < SW; x++) {
          const s = y * SW + x;
          let v = Z[base + s];
          if (x > 0 && Z[base + s - 1] > v) v = Z[base + s - 1];
          if (x < SW - 1 && Z[base + s + 1] > v) v = Z[base + s + 1];
          b1[s] = v;
        }
      for (let y = 0; y < SW; y++)
        for (let x = 0; x < SW; x++) {
          const s = y * SW + x;
          let v = b1[s];
          if (y > 0 && b1[s - SW] > v) v = b1[s - SW];
          if (y < SW - 1 && b1[s + SW] > v) v = b1[s + SW];
          b2[s] = v;
        }
      const wr = this.wt[r];
      W += wr;
      for (let s = 0; s < SS; s++) {
        if (Z[base + s] < -1) continue;
        const v = b2[s];
        cnt[s] += wr;
        if (v > 0) acc[s] += wr * v * v;
      }
    }
    for (let s = 0; s < SS; s++) {
      const c = cnt[s];
      b1[s] = c < 0.3 * W ? 0 : acc[s] / Math.max(c, 0.6 * W);
    }
    for (let k = 0; k < peaks; k++) {
      // 高い山から順に
      let bs = 0,
        bi = -1;
      for (let s = 0; s < SS; s++)
        if (b1[s] > bs) {
          bs = b1[s];
          bi = s;
        }
      if (bi < 0 || bs < 0.12) break;
      const by = (bi / SW) | 0,
        bx = bi % SW;
      // 点ごとに、選んだずれの近く(±2)でいちばん合う所 → 粗い対応
      let c = 0;
      for (let r = 0; r < nr; r++) {
        let bz = 0.45,
          bu = -1,
          bv = -1;
        for (let y = Math.max(0, by - 2); y <= Math.min(SW - 1, by + 2); y++)
          for (let x = Math.max(0, bx - 2); x <= Math.min(SW - 1, bx + 2); x++) {
            const v = Z[r * SS + y * SW + x];
            if (v > bz) {
              bz = v;
              bu = x;
              bv = y;
            }
          }
        this.ok[r] = 0;
        if (bu < 0) continue;
        this.ok[r] = 1;
        c++;
        this.mu[r] = (this.x0[r] + bu - S + N / 2) / q - 0.5;
        this.mv[r] = (this.y0[r] + bv - S + N / 2) / q - 0.5;
      }
      if (c >= 6 && this.position(C)) this.push(this.bC, bs);
      for (let y = Math.max(0, by - 3); y <= Math.min(SW - 1, by + 3); y++)
        for (let x = Math.max(0, bx - 3); x <= Math.min(SW - 1, bx + 3); x++) b1[y * SW + x] = 0;
    }
    return this.hn;
  }
  /** 位置の候補を帳面に足す（ごく近いものは良いほうだけ残す） */
  push(C, s) {
    const H = this.t.H;
    let j = -1;
    for (let i = 0; i < this.hn; i++) {
      const A = this.hC[i];
      if (Math.hypot(A[0] - C[0], A[1] - C[1], A[2] - C[2]) < 0.05 * H) {
        if (this.hS[i] >= s) return;
        j = i;
        break;
      }
    }
    if (j < 0) {
      if (this.hn < NHY) j = this.hn++;
      else {
        j = 0;
        for (let i = 1; i < NHY; i++) if (this.hS[i] < this.hS[j]) j = i;
        if (this.hS[j] >= s) return;
      }
    }
    this.hC[j].set(C);
    this.hS[j] = s;
    this.hU[j] = 0;
  }
  /** 向きを固定して、粗い対応から位置だけを解く（外れに強い重みつき・線形） */
  position(C0) {
    const t = this.t,
      R = t.R,
      f = t.f,
      X = t.pX,
      A = this.A,
      g = this.g,
      C = this.bC;
    C.set(C0);
    const p0 = R[0] * C0[0] + R[3] * C0[1] + R[6] * C0[2],
      p1 = R[1] * C0[0] + R[4] * C0[1] + R[7] * C0[2],
      p2 = R[2] * C0[0] + R[5] * C0[1] + R[8] * C0[2];
    let c0 = p0,
      c1 = p1,
      c2 = p2;
    for (let it = 0; it < 6; it++) {
      A.fill(0);
      g.fill(0);
      const lim = it === 0 ? 1e9 : it < 3 ? 32 : 18,
        pr = Math.pow(6 / (0.6 * t.H), 2);
      let nn = 0;
      for (let r = 0; r < this.n; r++) {
        if (!this.ok[r]) continue;
        const j = 3 * t.cP[this.ix[r]],
          ax = R[0] * X[j] + R[3] * X[j + 1] + R[6] * X[j + 2],
          ay = R[1] * X[j] + R[4] * X[j + 1] + R[7] * X[j + 2],
          az = R[2] * X[j] + R[5] * X[j + 1] + R[8] * X[j + 2];
        const xn = (this.mu[r] - t.cx) / f,
          yn = (this.mv[r] - t.cy) / f,
          Z = az - c2;
        if (Z < 0.02) continue;
        const k = f / Z,
          e1 = k * (ax - c0 - xn * Z),
          e2 = k * (ay - c1 - yn * Z),
          e = Math.hypot(e1, e2);
        if (e > lim) continue;
        const u = it === 0 ? 1 / (1 + (e / 20) * (e / 20)) : 1 - (e / lim) * (e / lim),
          w = this.wt[r] * u * u * k * k;
        nn++;
        const b1 = ax - xn * az,
          b2 = ay - yn * az; // c0 - xn c2 = b1,  c1 - yn c2 = b2
        A[0] += w;
        A[4] += w;
        A[6] -= w * xn;
        A[7] -= w * yn;
        A[8] += w * (xn * xn + yn * yn);
        g[0] += w * b1;
        g[1] += w * b2;
        g[2] -= w * (xn * b1 + yn * b2);
      }
      if (nn < 5) return false;
      A[0] += pr;
      A[4] += pr;
      A[8] += pr;
      g[0] += pr * p0;
      g[1] += pr * p1;
      g[2] += pr * p2;
      if (!solveSPD(A, g, 3)) return false;
      c0 = g[0];
      c1 = g[1];
      c2 = g[2];
    }
    C[0] = R[0] * c0 + R[1] * c1 + R[2] * c2;
    C[1] = R[3] * c0 + R[4] * c1 + R[5] * c2;
    C[2] = R[6] * c0 + R[7] * c1 + R[8] * c2;
    return C[1] > 0.03 * t.H;
  }
  /** 1コマぶんの復帰の試み。Rg, Cg: 最後に確かだった姿勢、P: そのとき見ていた所（回り込みの中心）、
   *  now: いまの仮の位置（あれば、そのまわりの別の山も調べる）。
   *  check() は「いまの t.R, t.C」の良さを返す（0=だめ）。いちばん良い姿勢を t に置き、その値を返す。
   *  合わせ終えた候補は qC, qW に残す（2番手との差を見るため） */
  attempt(Rg, Cg, P, check, now) {
    const t = this.t,
      Rp = t.Rp,
      c = this.cC,
      H = t.H;
    this.image();
    this.hn = 0;
    if (this.hinted) this.push(this.hint, 9);
    if (now) {
      c.set(now);
      this.coarse(c, 4);
    }
    // 甲: 動いていない  乙: 見ていた所を中心に、向きの変わったぶんだけ回り込んだ
    if (!now) {
      c.set(Cg);
      this.coarse(c, 3);
    }
    const M = this._M || (this._M = new Float64Array(9));
    mat3MulT(Rp, Rg, M);
    const x = Cg[0] - P[0],
      y = Cg[1] - P[1],
      z = Cg[2] - P[2];
    const ox = P[0] + M[0] * x + M[1] * y + M[2] * z,
      oy = Math.max(0.1 * H, P[1] + M[3] * x + M[4] * y + M[5] * z),
      oz = P[2] + M[6] * x + M[7] * y + M[8] * z;
    if (now || Math.hypot(ox - Cg[0], oy - Cg[1], oz - Cg[2]) > 0.06 * H) {
      c[0] = ox;
      c[1] = oy;
      c[2] = oz;
      if (!now) this.push(c, 0.25);
      this.coarse(c, 3);
    }
    // 丙: 似た向きの鍵コマの位置（似ている順に、毎コマ1つずつ回す）
    if (!now) {
      let nk = 0;
      const ord = this.ord || (this.ord = new Int32Array(MAXK));
      for (let k = 0; k < MAXK; k++) {
        if (!t.kUsed[k]) continue;
        const K = t.kR[k];
        this.kd[k] = 1 - (K[2] * Rp[2] + K[5] * Rp[5] + K[8] * Rp[8]);
        if (this.kd[k] < 0.35) ord[nk++] = k;
      }
      for (let i = 1; i < nk; i++) {
        const k = ord[i];
        let j = i - 1;
        while (j >= 0 && this.kd[ord[j]] > this.kd[k]) {
          ord[j + 1] = ord[j];
          j--;
        }
        ord[j + 1] = k;
      }
      const lim = Math.min(nk, 8);
      if (lim) {
        c.set(t.kC[ord[this.turn % lim]]);
        this.coarse(c, 2);
        this.turn++;
      }
    }
    // 良い順に精密に合わせて確かめる。見込みのあるものは、合わせた姿勢で点を選び直してもう一度詰める
    let best = 0,
      last = -1,
      tried = 0;
    this.nQ = 0;
    for (let it = 0; it < NTRY; it++) {
      let b = -1;
      for (let i = 0; i < this.hn; i++) if (!this.hU[i] && (b < 0 || this.hS[i] > this.hS[b])) b = i;
      if (b < 0) break;
      this.hU[b] = 1;
      tried++;
      t.R.set(Rp);
      t.C.set(this.hC[b]);
      t.Cp.set(this.hC[b]);
      t.select();
      if (!t.run(8, 0.25 * H)) continue;
      if (!(check() > 0)) continue;
      t.Cp.set(t.C);
      t.select();
      if (!t.run(5, 0.1 * H)) continue;
      const q = check();
      if (!(q > 0)) continue;
      this.qC[this.nQ].set(t.C);
      this.qR[this.nQ].set(t.R);
      this.qW[this.nQ++] = q;
      if (q > best) {
        best = q;
        last = it;
        this.wR.set(t.R);
        this.wC.set(t.C);
      }
    }
    if (best <= 0) return 0;
    if (last !== tried - 1) {
      t.R.set(this.wR);
      t.C.set(this.wC);
      t.Cp.set(this.wC);
      t.select();
      if (!t.run(4, 0.05 * H)) return 0;
      best = check();
    }
    return best;
  }
}
