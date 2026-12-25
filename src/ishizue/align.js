// 礎 — パッチの合わせ込み（inverse compositional・平行移動・平均と分散で正規化）

/** ひな型の下ごしらえ。b は縁つき (n+2)² の輝度。
 *  T/Gx/Gy の o 番地から n² 個、平均0の輝度と勾配を書く。
 *  S[so..so+5] = G11, G12, G22, ΣT², ΣT·Gx, ΣT·Gy */
export function prepTemplate(b, n, T, Gx, Gy, o, S, so) {
  const m = n + 2,
    N = n * n;
  let sT = 0,
    sx = 0,
    sy = 0,
    k = o;
  for (let y = 0; y < n; y++) {
    let p = (y + 1) * m + 1;
    for (let x = 0; x < n; x++, p++, k++) {
      const t = b[p],
        gx = (b[p + 1] - b[p - 1]) * 0.5,
        gy = (b[p + m] - b[p - m]) * 0.5;
      T[k] = t;
      Gx[k] = gx;
      Gy[k] = gy;
      sT += t;
      sx += gx;
      sy += gy;
    }
  }
  sT /= N;
  sx /= N;
  sy /= N;
  let a = 0,
    bb = 0,
    c = 0,
    tt = 0,
    tx = 0,
    ty = 0;
  for (k = o; k < o + N; k++) {
    const t = T[k] - sT,
      gx = Gx[k] - sx,
      gy = Gy[k] - sy;
    T[k] = t;
    Gx[k] = gx;
    Gy[k] = gy;
    a += gx * gx;
    bb += gx * gy;
    c += gy * gy;
    tt += t * t;
    tx += t * gx;
    ty += t * gy;
  }
  S[so] = a;
  S[so + 1] = bb;
  S[so + 2] = c;
  S[so + 3] = tt;
  S[so + 4] = tx;
  S[so + 5] = ty;
}

// evalShift の結果: 0:zncc 1:bx 2:by 3:残差の分散 4:平均 5:ゲイン
export const EV = new Float64Array(8);

/** ひな型を (u,v) に置いたときの一致度と勾配ベクトル。はみ出すと false */
export function evalShift(img, w, h, n, T, Gx, Gy, o, S, so, u, v) {
  const x0 = u - (n - 1) * 0.5,
    y0 = v - (n - 1) * 0.5;
  const ix = Math.floor(x0),
    iy = Math.floor(y0);
  if (!(ix >= 0 && iy >= 0 && ix + n < w && iy + n < h)) return false;
  const fx = x0 - ix,
    fy = y0 - iy;
  const w11 = fx * fy,
    w01 = fx - w11,
    w10 = fy - w11,
    w00 = 1 - fx - fy + w11;
  let k = o,
    sI = 0,
    sII = 0,
    sIT = 0,
    sIx = 0,
    sIy = 0;
  for (let y = 0; y < n; y++) {
    let p = (iy + y) * w + ix;
    let a = img[p],
      c = img[p + w];
    for (let x = 0; x < n; x++, k++) {
      p++;
      const b = img[p],
        d = img[p + w];
      const I = w00 * a + w01 * b + w10 * c + w11 * d;
      a = b;
      c = d;
      sI += I;
      sII += I * I;
      sIT += I * T[k];
      sIx += I * Gx[k];
      sIy += I * Gy[k];
    }
  }
  const N = n * n,
    mean = sI / N,
    vI = sII - sI * mean;
  const tt = S[so + 3];
  if (vI < N * 0.25 || tt < N * 0.25) {
    EV[0] = 0;
    EV[1] = 0;
    EV[2] = 0;
    EV[3] = 1e3;
    EV[4] = mean;
    EV[5] = 1;
    return true;
  }
  let g = Math.sqrt(tt / vI);
  EV[0] = sIT / Math.sqrt(tt * vI);
  if (g > 3) g = 3;
  else if (g < 0.33) g = 0.33;
  EV[1] = g * sIx - S[so + 4];
  EV[2] = g * sIy - S[so + 5];
  EV[3] = Math.max(0, g * g * vI + tt - 2 * g * sIT) / (N - 4);
  EV[4] = mean;
  EV[5] = g;
  return true;
}

// alignShift の結果: 0:u 1:v 2:zncc 3:残差の分散 4:反復回数
export const AL = new Float64Array(8);

/** 平行移動だけの合わせ込み。maxMove より離れたら失敗 */
export function alignShift(img, w, h, n, T, Gx, Gy, o, S, so, u, v, maxIter, maxMove) {
  const u0 = u,
    v0 = v;
  const lam = 1e-3 * (S[so] + S[so + 2]) + n * n * 0.5;
  const a = S[so] + lam,
    b = S[so + 1],
    c = S[so + 2] + lam;
  const det = a * c - b * b;
  if (!(det > 1e-6)) return false;
  const i11 = c / det,
    i12 = -b / det,
    i22 = a / det;
  let it = 0,
    best = -2,
    bu = u,
    bv = v,
    bs = 1e3;
  for (; it < maxIter; it++) {
    if (!evalShift(img, w, h, n, T, Gx, Gy, o, S, so, u, v)) break;
    if (EV[0] > best) {
      best = EV[0];
      bu = u;
      bv = v;
      bs = EV[3];
    } else if (it > 1 && EV[0] < best - 0.02) break;
    const du = i11 * EV[1] + i12 * EV[2],
      dv = i12 * EV[1] + i22 * EV[2];
    let s = 1;
    const m = Math.abs(du) > Math.abs(dv) ? Math.abs(du) : Math.abs(dv);
    if (m > 1.5) s = 1.5 / m;
    u -= du * s;
    v -= dv * s;
    if (Math.abs(u - u0) > maxMove || Math.abs(v - v0) > maxMove) break;
    if (m < 0.012) {
      // 収束。最後の微動ぶんは評価を省く
      if (best === EV[0]) {
        bu = u;
        bv = v;
      }
      it++;
      break;
    }
  }
  if (best < -1) return false;
  AL[0] = bu;
  AL[1] = bv;
  AL[2] = best;
  AL[3] = bs;
  AL[4] = it;
  return true;
}
