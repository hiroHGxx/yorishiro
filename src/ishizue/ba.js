// 礎 — 鍵コマの束調整（1コマに1反復ずつ）
// 未知数: 鍵コマの姿勢(各6) + 焦点距離(1) + センサーの取り付け傾き(3) + 自由な点の逆奥行き(消去)
// 面の点は「根の画素の視線と y=0 の交点」なので、未知数を持たない。
import {rotRight, orthonormalize, solveSPD, mat3TMul, logSO3, expSO3, mat3Mul} from './vec.js';
import {MAXP, MAXK, LAB_FREE, LAB_PLANE} from './tracker.js';

const D2R = Math.PI / 180;

export class BA {
  constructor(t) {
    this.t = t;
    const D = 6 * 24 + 4;
    this.H = new Float64Array(D * D);
    this.g = new Float64Array(D);
    this.E = new Float64Array(D);
    this.idx = new Int32Array(24);
    this.bR = [];
    this.bC = [];
    for (let k = 0; k < 24; k++) {
      this.bR.push(new Float64Array(9));
      this.bC.push(new Float64Array(3));
    }
    this.bRho = new Float64Array(MAXP);
    this.b = new Float64Array(3);
    this.bb = new Float64Array(3);
    this.Ev = new Float64Array(MAXP);
    this.Cv = new Float64Array(MAXP); // 自由点の消去用
    this.Ju = new Float64Array(14);
    this.Jv = new Float64Array(14);
    this.Ku = new Float64Array(14);
    this.Kv = new Float64Array(14);
    this.lam = 1e-3;
    this.old = new Float64Array(3 * MAXP);
    this.ec = new Float64Array(MAXP * 150);
    this.rot = new Float64Array(9);
    this.v = new Float64Array(3);
    this.a = new Float64Array(9);
    this.vis = 1;
    this.relax = 0; // relax: 面への縛りをゆるめる幅（×H）
    this.Jh = new Float64Array(6);
  }
  reset() {
    this.b.fill(0);
    this.lam = 1e-3;
  }

  /** 線形化。H,g を作り、費用を返す（build=false なら費用だけ） */
  accumulate(build) {
    const t = this.t,
      H = this.H,
      g = this.g,
      D = this.Dn,
      idx = this.idx,
      f = t.f,
      cx = t.cx,
      cy = t.cy,
      Ju = this.Ju,
      Jv = this.Jv;
    const iF = 6 * this.nk,
      c2 = 9;
    let cost = 0;
    if (build) {
      for (let i = 0; i < D * D; i++) H[i] = 0;
      for (let i = 0; i < D; i++) g[i] = 0;
    }
    const E = this.E,
      ec = this.ec;
    this.nFree = 0;
    for (let p = 0; p < t.nP; p++) {
      if (!t.pAlive[p]) continue;
      const h = t.pHost[p];
      if (idx[h] < 0) continue;
      const lab = t.pLabel[p],
        Rh = t.kR[h],
        Ch = t.kC[h],
        bh = 6 * idx[h];
      const mx = (t.pU[p] - cx) / f,
        my = (t.pV[p] - cy) / f;
      const dx = Rh[0] * mx + Rh[1] * my + Rh[2],
        dy = Rh[3] * mx + Rh[4] * my + Rh[5],
        dz = Rh[6] * mx + Rh[7] * my + Rh[8];
      const lam = 1 / t.pRho[p];
      const Xx = Ch[0] + lam * dx,
        Xy = Ch[1] + lam * dy,
        Xz = Ch[2] + lam * dz;
      const wl = (lab === LAB_PLANE ? 1 : lab === LAB_FREE ? 0.8 : 0.5) * this.vis;
      let cr = 0,
        br = 0;
      if (build) E.fill(0, 0, D);
      let any = false;
      for (let k = 0; k < MAXK; k++) {
        const o = k * MAXP + p;
        if (!t.oOk[o] || k === h || idx[k] < 0) continue;
        const R = t.kR[k],
          C = t.kC[k],
          x = Xx - C[0],
          y = Xy - C[1],
          z = Xz - C[2];
        const Yx = R[0] * x + R[3] * y + R[6] * z,
          Yy = R[1] * x + R[4] * y + R[7] * z,
          Yz = R[2] * x + R[5] * y + R[8] * z;
        if (!(Yz > 0.01)) continue;
        const xn = Yx / Yz,
          yn = Yy / Yz,
          eu = t.oU[o] - (f * xn + cx),
          ev = t.oV[o] - (f * yn + cy);
        const L1 = t.oA[o] * wl,
          L2 = t.oB[o] * wl,
          L3 = t.oC[o] * wl;
        const chi = L1 * eu * eu + 2 * L2 * eu * ev + L3 * ev * ev;
        cost += c2 * Math.log(1 + chi / c2);
        if (!build) continue;
        const w = 1 / (1 + chi / c2);
        const iz = f / Yz;
        // du/dXw, dv/dXw
        const ux = iz * (R[0] - xn * R[2]),
          uy = iz * (R[3] - xn * R[5]),
          uz = iz * (R[6] - xn * R[8]);
        const vx = iz * (R[1] - yn * R[2]),
          vy = iz * (R[4] - yn * R[5]),
          vz = iz * (R[7] - yn * R[8]);
        const hu0 = ux,
          hu1 = uy,
          hu2 = uz,
          hv0 = vx,
          hv1 = vy,
          hv2 = vz;
        // d(X)/dφh = λ Rh [φ]x m → 行ベクトル a = λ (h^T Rh)、 a·(φ×m) = φ·(m×a)
        const au0 = lam * (hu0 * Rh[0] + hu1 * Rh[3] + hu2 * Rh[6]),
          au1 = lam * (hu0 * Rh[1] + hu1 * Rh[4] + hu2 * Rh[7]),
          au2 = lam * (hu0 * Rh[2] + hu1 * Rh[5] + hu2 * Rh[8]);
        const av0 = lam * (hv0 * Rh[0] + hv1 * Rh[3] + hv2 * Rh[6]),
          av1 = lam * (hv0 * Rh[1] + hv1 * Rh[4] + hv2 * Rh[7]),
          av2 = lam * (hv0 * Rh[2] + hv1 * Rh[5] + hv2 * Rh[8]);
        Ju[0] = my * au2 - au1;
        Ju[1] = au0 - mx * au2;
        Ju[2] = mx * au1 - my * au0;
        Jv[0] = my * av2 - av1;
        Jv[1] = av0 - mx * av2;
        Jv[2] = mx * av1 - my * av0;
        Ju[3] = hu0;
        Ju[4] = hu1;
        Ju[5] = hu2;
        Jv[3] = hv0;
        Jv[4] = hv1;
        Jv[5] = hv2;
        // 見る側: φk（カメラ軸）, Ck（世界軸）
        Ju[6] = f * xn * yn;
        Ju[7] = -f * (1 + xn * xn);
        Ju[8] = f * yn;
        Jv[6] = f * (1 + yn * yn);
        Jv[7] = -f * xn * yn;
        Jv[8] = -f * xn;
        Ju[9] = -ux;
        Ju[10] = -uy;
        Ju[11] = -uz;
        Jv[9] = -vx;
        Jv[10] = -vy;
        Jv[11] = -vz;
        // log f
        Ju[12] = f * xn - (au0 * mx + au1 * my);
        Jv[12] = f * yn - (av0 * mx + av1 * my);
        const W1 = w * L1,
          W2 = w * L2,
          W3 = w * L3,
          bk = 6 * idx[k];
        const ru = W1 * eu + W2 * ev,
          rv = W2 * eu + W3 * ev;
        const Ku = this.Ku,
          Kv = this.Kv;
        for (let i = 0; i < 13; i++) {
          Ku[i] = W1 * Ju[i] + W2 * Jv[i];
          Kv[i] = W2 * Ju[i] + W3 * Jv[i];
        }
        // 下三角だけ積む
        for (let i = 0; i < 6; i++) {
          const ri = (bh + i) * D + bh,
            a = Ju[i],
            b = Jv[i];
          for (let j = 0; j <= i; j++) H[ri + j] += a * Ku[j] + b * Kv[j];
          g[bh + i] += a * ru + b * rv;
          const rk = (bk + i) * D + bk,
            a2 = Ju[6 + i],
            b2 = Jv[6 + i];
          for (let j = 0; j <= i; j++) H[rk + j] += a2 * Ku[6 + j] + b2 * Kv[6 + j];
          g[bk + i] += a2 * ru + b2 * rv;
          H[iF * D + bh + i] += a * Ku[12] + b * Kv[12];
          H[iF * D + bk + i] += a2 * Ku[12] + b2 * Kv[12];
        }
        if (bk > bh) {
          for (let i = 0; i < 6; i++) {
            const r = (bk + i) * D + bh,
              a = Ju[6 + i],
              b = Jv[6 + i];
            for (let j = 0; j < 6; j++) H[r + j] += a * Ku[j] + b * Kv[j];
          }
        } else {
          for (let i = 0; i < 6; i++) {
            const r = (bh + i) * D + bk,
              a = Ju[i],
              b = Jv[i];
            for (let j = 0; j < 6; j++) H[r + j] += a * Ku[6 + j] + b * Kv[6 + j];
          }
        }
        H[iF * D + iF] += Ju[12] * Ku[12] + Jv[12] * Kv[12];
        g[iF] += Ju[12] * ru + Jv[12] * rv;
        {
          // dX/dρ = -λ² d
          const l2 = -lam * lam,
            ju = l2 * (ux * dx + uy * dy + uz * dz),
            jv = l2 * (vx * dx + vy * dy + vz * dz);
          const q1 = W1 * ju + W2 * jv,
            q2 = W2 * ju + W3 * jv;
          cr += ju * q1 + jv * q2;
          br += ju * ru + jv * rv;
          for (let i = 0; i < 6; i++) {
            E[bh + i] += Ju[i] * q1 + Jv[i] * q2;
            E[bk + i] += Ju[6 + i] * q1 + Jv[6 + i] * q2;
          }
          E[iF] += Ju[12] * q1 + Jv[12] * q2;
        }
        any = true;
      }
      if (lab === LAB_PLANE || (lab !== LAB_FREE && t.pPl[p] > 0)) {
        // 面への引き: 高さ y = Ch.y + dy/ρ を 0 へ。ずれの許し sh は面の点で小さく、未確認の点で大きく
        const sh = (lab === LAB_PLANE ? Math.max(0.006, this.relax) : t.pPl[p] > 0.75 ? 0.035 : t.pPl[p] < 0.35 ? 0.05 : 0.05) * t.H,
          wh = 1 / (sh * sh),
          e = -Xy;
        cost += lab === LAB_PLANE ? 4 * Math.log(1 + (wh * e * e) / 4) : wh * e * e;
        if (build && any) {
          const w = lab === LAB_PLANE ? wh / (1 + (wh * e * e) / 4) : wh,
            jr = -lam * lam * dy;
          // y の微分: Ch.y → 1、φh → λ (Rh 2行目)·(φ×m)、log f → -λ(Rh3 mx + Rh4 my)
          const a0 = lam * Rh[3],
            a1 = lam * Rh[4],
            a2 = lam * Rh[5],
            J = this.Jh;
          J[0] = my * a2 - a1;
          J[1] = a0 - mx * a2;
          J[2] = mx * a1 - my * a0;
          J[3] = 0;
          J[4] = 1;
          J[5] = 0;
          const jf = -(a0 * mx + a1 * my);
          for (let i = 0; i < 6; i++) {
            const r = (bh + i) * D + bh;
            for (let j = 0; j <= i; j++) H[r + j] += w * J[i] * J[j];
            g[bh + i] += w * J[i] * e;
            H[iF * D + bh + i] += w * jf * J[i];
            E[bh + i] += w * J[i] * jr;
          }
          H[iF * D + iF] += w * jf * jf;
          g[iF] += w * jf * e;
          E[iF] += w * jf * jr;
          cr += w * jr * jr;
          br += w * jr * e;
        }
      }
      if (build) {
        // 逆奥行きの弱い引き: いまの値から2倍・半分くらい
        const pr = 1 / Math.pow(0.7 * t.pRho[p], 2);
        cr += pr;
        cr *= 1 + this.lam;
        this.Cv[p] = cr;
        this.Ev[p] = br;
        if (any && this.nFree < MAXP) {
          const q = this.nFree * D;
          for (let i = 0; i < D; i++) ec[q + i] = E[i];
          this.freeIx[this.nFree++] = p;
          const ic = 1 / cr;
          for (let i = 0; i < D; i++) {
            const e = E[i];
            if (e === 0) continue;
            const s = e * ic,
              r = i * D;
            for (let j = 0; j <= i; j++) H[r + j] -= s * E[j];
            g[i] -= s * br;
          }
        }
      }
    }
    cost += this.priors(build);
    return cost;
  }

  /** センサーの重力方向・相対的な向き・焦点距離の引き */
  priors(build) {
    const t = this.t,
      H = this.H,
      g = this.g,
      D = this.Dn,
      iF = 6 * this.nk,
      iB = iF + 1,
      b = this.b;
    let cost = 0;
    const wb = 1 / Math.pow(0.8 * D2R, 2),
      dTau = Math.min(0.025, 0.003 + t.sensor.tauSd * 1e-3),
      sgM = 0.6 * D2R; // 時刻のずれの残り(秒)
    const add = (n, cols, J, e, w) => {
      // 1行
      for (let i = 0; i < n; i++) {
        const ci = cols[i];
        g[ci] += w * J[i] * e;
        for (let j = 0; j <= i; j++) {
          const cj = cols[j];
          if (ci >= cj) H[ci * D + cj] += w * J[i] * J[j];
          else H[cj * D + ci] += w * J[i] * J[j];
        }
      }
    };
    const cols = this.cols,
      J = this.Jr;
    let prev = -1;
    for (let n = 0; n < this.nk; n++) {
      const k = this.ord[n]; // 古い順
      if (!t.kSens[k]) {
        prev = -1;
        continue;
      }
      const R = t.kR[k],
        S = t.kRs[k],
        bk = 6 * this.idx[k];
      // 重力（世界の上）をカメラ軸で: v = R^T y,  s = S^T y
      const vx = R[3],
        vy = R[4],
        vz = R[5],
        sx = S[3],
        sy = S[4],
        sz = S[5];
      // Exp(-b) s
      expSO3(-b[0], -b[1], -b[2], this.a);
      const a = this.a;
      const px = a[0] * sx + a[1] * sy + a[2] * sz,
        py = a[3] * sx + a[4] * sy + a[5] * sz,
        pz = a[6] * sx + a[7] * sy + a[8] * sz;
      const e0 = px - vx,
        e1 = py - vy,
        e2 = pz - vz; // 目標 - いま
      // 重力の信用: 静かなとき 0.3 度、回しているときは時刻のずれぶん緩める
      const sgk = Math.min(sgM, 0.15 * D2R + t.kOm[k] * dTau),
        wg = 1 / (sgk * sgk);
      cost += wg * (e0 * e0 + e1 * e1 + e2 * e2);
      if (build) {
        // dv/dφ = [v]x φ → v×φ = (vy φz - vz φy, vz φx - vx φz, vx φy - vy φx)
        // d(px)/db = +[p]x... Exp(-b)s: δ = -δb × p = p × δb → 目標側なので J は符号を引く
        cols[0] = bk;
        cols[1] = bk + 1;
        cols[2] = bk + 2;
        cols[3] = iB;
        cols[4] = iB + 1;
        cols[5] = iB + 2;
        J[0] = 0;
        J[1] = -vz;
        J[2] = vy;
        J[3] = 0;
        J[4] = pz;
        J[5] = -py;
        add(6, cols, J, e0, wg);
        J[0] = vz;
        J[1] = 0;
        J[2] = -vx;
        J[3] = -pz;
        J[4] = 0;
        J[5] = px;
        add(6, cols, J, e1, wg);
        J[0] = -vy;
        J[1] = vx;
        J[2] = 0;
        J[3] = py;
        J[4] = -px;
        J[5] = 0;
        add(6, cols, J, e2, wg);
      }
      if (prev >= 0) {
        // 鉛直まわりの相対回転: センサーの相対回転との差を、重力軸に落とす
        const Rp = t.kR[prev],
          Sp = t.kRs[prev],
          bp = 6 * this.idx[prev];
        mat3TMul(Rp, R, this.a);
        mat3TMul(Sp, S, this.rot);
        mat3TMul(this.rot, this.a, this.a); // (dS)^T dR
        logSO3(this.a, this.v);
        const e = -(this.v[0] * vx + this.v[1] * vy + this.v[2] * vz);
        const dtS = Math.abs(t.kT[k] - t.kT[prev]) * 1e-3,
          sg = (0.35 + 0.05 * dtS) * D2R + (t.kOm[k] + t.kOm[prev]) * 0.7 * dTau,
          w = 1 / (sg * sg);
        cost += w * e * e;
        if (build) {
          // dR = Rp^T R: φk は右から、φp は左から → k の軸で見ると R^T Rp φp。鉛直成分は v·φk − (Rp^T y)·φp
          cols[0] = bk;
          cols[1] = bk + 1;
          cols[2] = bk + 2;
          cols[3] = bp;
          cols[4] = bp + 1;
          cols[5] = bp + 2;
          J[0] = vx;
          J[1] = vy;
          J[2] = vz;
          J[3] = -Rp[3];
          J[4] = -Rp[4];
          J[5] = -Rp[5];
          add(6, cols, J, e, w);
        }
      }
      prev = k;
    }
    // 焦点距離と取り付け傾きは「ふつうの範囲」を越えると急に固くする（札の取り違えのつじつま合わせに使わせない）
    const lf = Math.log(t.f0 / t.f),
      af = Math.abs(lf) / 0.22,
      wf = (1 + 300 * Math.pow(af, 8)) / (0.08 * 0.08);
    cost += wf * lf * lf;
    if (build) {
      H[iF * D + iF] += wf;
      g[iF] += wf * lf;
    }
    const ab = Math.hypot(b[0], b[1], b[2]) / (1.5 * D2R),
      wbb = wb * (1 + 300 * Math.pow(ab, 8));
    for (let i = 0; i < 3; i++) {
      cost += wbb * b[i] * b[i];
      if (build) {
        H[(iB + i) * D + iB + i] += wbb;
        g[iB + i] -= wbb * b[i];
      }
    }
    return cost;
  }

  /** 1反復。動いた量（目安の px）を返す */
  step() {
    const t = this.t;
    if (t.nK < 2) return 0;
    const idx = this.idx;
    idx.fill(-1);
    this.nk = 0;
    if (!this.ord) {
      this.ord = new Int32Array(24);
      this.cols = new Int32Array(8);
      this.Jr = new Float64Array(8);
      this.freeIx = new Int32Array(MAXP);
    }
    for (let k = 0; k < MAXK; k++) if (t.kUsed[k]) this.ord[this.nk++] = k;
    // 古い順に（挿入整列）
    const ord = this.ord;
    for (let i = 1; i < this.nk; i++) {
      const k = ord[i];
      let j = i - 1;
      while (j >= 0 && t.kSeq[ord[j]] > t.kSeq[k]) {
        ord[j + 1] = ord[j];
        j--;
      }
      ord[j + 1] = k;
    }
    for (let i = 0; i < this.nk; i++) idx[ord[i]] = i;
    const D = (this.Dn = 6 * this.nk + 4),
      iF = 6 * this.nk;
    // 時刻のずれの推定が進んだら、まだ控えのある鍵コマのセンサーの向きを取り直す
    for (let k = 0; k < MAXK; k++) if (t.kUsed[k] && t.kSens[k] && t.t - t.kT[k] < 3200) t.sensor.raw(t.kT[k], t.kRs[k]);
    const sg = Math.max(0.2, t.sig);
    this.vis = 0.04 / (sg * sg);
    const c0 = this.accumulate(true),
      H = this.H,
      g = this.g,
      L = this.lam;
    for (let i = 0; i < D; i++) H[i * D + i] = H[i * D + i] * (1 + L) + (i < iF ? (i % 6 < 3 ? 1e2 : 1e2 / (t.H * t.H)) : 1);
    if (!solveSPD(H, g, D)) {
      this.lam = Math.min(1e2, this.lam * 10);
      return 0;
    }
    // 控え
    for (let n = 0; n < this.nk; n++) {
      const k = ord[n];
      this.bR[k].set(t.kR[k]);
      this.bC[k].set(t.kC[k]);
    }
    this.bRho.set(t.pRho);
    this.bb.set(this.b);
    const f0 = t.f;
    this.old.set(t.pX);
    let mv = 0;
    for (let n = 0; n < this.nk; n++) {
      const k = ord[n],
        i = 6 * n,
        C = t.kC[k];
      rotRight(t.kR[k], g[i], g[i + 1], g[i + 2], t.kR[k]);
      orthonormalize(t.kR[k]);
      C[0] += g[i + 3];
      C[1] += g[i + 4];
      C[2] += g[i + 5];
      if (!(C[1] > 0.01 * t.H)) C[1] = 0.01 * t.H;
      mv = Math.max(mv, Math.hypot(g[i], g[i + 1], g[i + 2]) * t.f, (Math.hypot(g[i + 3], g[i + 4], g[i + 5]) / t.H) * t.f * 0.6);
    }
    t.f = f0 * Math.exp(Math.max(-0.03, Math.min(0.03, g[iF])));
    for (let i = 0; i < 3; i++) this.b[i] += g[iF + 1 + i];
    for (let q = 0; q < this.nFree; q++) {
      const p = this.freeIx[q];
      let s = this.Ev[p];
      const o = q * D,
        ec = this.ec;
      for (let i = 0; i < D; i++) s -= ec[o + i] * g[i];
      let d = s / this.Cv[p];
      const r = t.pRho[p],
        lim = 0.35 * r;
      if (d > lim) d = lim;
      else if (d < -lim) d = -lim;
      t.pRho[p] = Math.max(0.02 / t.H, r + d);
    }
    const c1 = this.accumulate(false);
    if (!(c1 < c0 * 1.0001)) {
      for (let n = 0; n < this.nk; n++) {
        const k = ord[n];
        t.kR[k].set(this.bR[k]);
        t.kC[k].set(this.bC[k]);
      }
      t.pRho.set(this.bRho);
      this.b.set(this.bb);
      t.f = f0;
      this.lam = Math.min(1e2, this.lam * 10);
      return 1;
    }
    this.lam = Math.max(1e-6, this.lam * 0.3);
    t.refreshAll();
    this.gauge();
    return mv;
  }

  /** 錨（pivot）のまわりの面の点が動いて見えないよう、地図全体を x,z,向き,縮尺 でそろえ直す */
  gauge() {
    const t = this.t,
      O = this.old,
      X = t.pX,
      px = t.pivot[0],
      pz = t.pivot[2],
      L2 = Math.pow(0.6 * t.H, 2);
    let sw = 0,
      ox = 0,
      oz = 0,
      nx = 0,
      nz = 0;
    for (let p = 0; p < t.nP; p++) {
      if (!t.pAlive[p] || t.pLabel[p] === LAB_FREE || (t.pLabel[p] !== LAB_PLANE && !(t.pPl[p] > 0))) continue;
      const i = 3 * p,
        dx = O[i] - px,
        dz = O[i + 2] - pz;
      let w = 1 / (1 + (dx * dx + dz * dz) / L2);
      w *= w * (t.pLabel[p] === LAB_PLANE ? 1 : 0.2);
      sw += w;
      ox += w * O[i];
      oz += w * O[i + 2];
      nx += w * X[i];
      nz += w * X[i + 2];
    }
    if (!(sw > 1e-3)) return;
    ox /= sw;
    oz /= sw;
    nx /= sw;
    nz /= sw;
    let a = 0,
      b = 0,
      q = 0;
    for (let p = 0; p < t.nP; p++) {
      if (!t.pAlive[p] || t.pLabel[p] === LAB_FREE || (t.pLabel[p] !== LAB_PLANE && !(t.pPl[p] > 0))) continue;
      const i = 3 * p,
        dx = O[i] - px,
        dz = O[i + 2] - pz;
      let w = 1 / (1 + (dx * dx + dz * dz) / L2);
      w *= w * (t.pLabel[p] === LAB_PLANE ? 1 : 0.2);
      const ax = X[i] - nx,
        az = X[i + 2] - nz,
        bx = O[i] - ox,
        bz = O[i + 2] - oz;
      a += w * (ax * bx + az * bz);
      b += w * (ax * bz - az * bx);
      q += w * (ax * ax + az * az);
    }
    if (!(q > 1e-12)) return;
    // 平面 (x,z) で b' = s Rot(θ) a。 +Y まわりの回転 φ は x' = x cosφ + z sinφ, z' = -x sinφ + z cosφ
    const s = Math.sqrt(a * a + b * b) / q,
      th = Math.atan2(b, a); // a→b の回転（x→z 向き）
    const c = Math.cos(th),
      sn = Math.sin(th);
    const R = this.rot;
    R[0] = c;
    R[1] = 0;
    R[2] = -sn;
    R[3] = 0;
    R[4] = 1;
    R[5] = 0;
    R[6] = sn;
    R[7] = 0;
    R[8] = c;
    const tf = C => {
      const x = C[0] - nx,
        z = C[2] - nz;
      C[0] = s * (c * x - sn * z) + ox;
      C[2] = s * (sn * x + c * z) + oz;
      C[1] *= s;
    };
    for (let n = 0; n < this.nk; n++) {
      const k = this.ord[n];
      tf(t.kC[k]);
      mat3Mul(R, t.kR[k], t.kR[k]);
    }
    tf(t.pivC);
    tf(t.C);
    mat3Mul(R, t.R, t.R);
    tf(t.Cp);
    mat3Mul(R, t.Rp, t.Rp);
    tf(t.C1);
    mat3Mul(R, t.R1, t.R1);
    const V = t.V,
      vx = V[0],
      vz = V[2];
    V[0] = s * (c * vx - sn * vz);
    V[2] = s * (sn * vx + c * vz);
    V[1] *= s;
    mat3Mul(R, t.sensor.O, t.sensor.O);
    if (s !== 1) for (let p = 0; p < t.nP; p++) if (t.pAlive[p]) t.pRho[p] /= s;
    t.refreshAll();
  }
}
