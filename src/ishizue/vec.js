// 礎 — 行列・回転の小物（毎コマの割り当てをしないよう、出力は渡された配列に書く）
// 行列は 3x3 の行優先。カメラの内部軸は「x右・y下・z前」、世界は +Y が上。

export function mat3Mul(A, B, O) {
  // O = A B（O は A,B と別でよいし同じでもよい）
  const a0 = A[0],
    a1 = A[1],
    a2 = A[2],
    a3 = A[3],
    a4 = A[4],
    a5 = A[5],
    a6 = A[6],
    a7 = A[7],
    a8 = A[8];
  const b0 = B[0],
    b1 = B[1],
    b2 = B[2],
    b3 = B[3],
    b4 = B[4],
    b5 = B[5],
    b6 = B[6],
    b7 = B[7],
    b8 = B[8];
  O[0] = a0 * b0 + a1 * b3 + a2 * b6;
  O[1] = a0 * b1 + a1 * b4 + a2 * b7;
  O[2] = a0 * b2 + a1 * b5 + a2 * b8;
  O[3] = a3 * b0 + a4 * b3 + a5 * b6;
  O[4] = a3 * b1 + a4 * b4 + a5 * b7;
  O[5] = a3 * b2 + a4 * b5 + a5 * b8;
  O[6] = a6 * b0 + a7 * b3 + a8 * b6;
  O[7] = a6 * b1 + a7 * b4 + a8 * b7;
  O[8] = a6 * b2 + a7 * b5 + a8 * b8;
}
export function mat3TMul(A, B, O) {
  // O = A^T B
  const a0 = A[0],
    a1 = A[1],
    a2 = A[2],
    a3 = A[3],
    a4 = A[4],
    a5 = A[5],
    a6 = A[6],
    a7 = A[7],
    a8 = A[8];
  const b0 = B[0],
    b1 = B[1],
    b2 = B[2],
    b3 = B[3],
    b4 = B[4],
    b5 = B[5],
    b6 = B[6],
    b7 = B[7],
    b8 = B[8];
  O[0] = a0 * b0 + a3 * b3 + a6 * b6;
  O[1] = a0 * b1 + a3 * b4 + a6 * b7;
  O[2] = a0 * b2 + a3 * b5 + a6 * b8;
  O[3] = a1 * b0 + a4 * b3 + a7 * b6;
  O[4] = a1 * b1 + a4 * b4 + a7 * b7;
  O[5] = a1 * b2 + a4 * b5 + a7 * b8;
  O[6] = a2 * b0 + a5 * b3 + a8 * b6;
  O[7] = a2 * b1 + a5 * b4 + a8 * b7;
  O[8] = a2 * b2 + a5 * b5 + a8 * b8;
}
export function mat3MulT(A, B, O) {
  // O = A B^T
  const a0 = A[0],
    a1 = A[1],
    a2 = A[2],
    a3 = A[3],
    a4 = A[4],
    a5 = A[5],
    a6 = A[6],
    a7 = A[7],
    a8 = A[8];
  const b0 = B[0],
    b1 = B[1],
    b2 = B[2],
    b3 = B[3],
    b4 = B[4],
    b5 = B[5],
    b6 = B[6],
    b7 = B[7],
    b8 = B[8];
  O[0] = a0 * b0 + a1 * b1 + a2 * b2;
  O[1] = a0 * b3 + a1 * b4 + a2 * b5;
  O[2] = a0 * b6 + a1 * b7 + a2 * b8;
  O[3] = a3 * b0 + a4 * b1 + a5 * b2;
  O[4] = a3 * b3 + a4 * b4 + a5 * b5;
  O[5] = a3 * b6 + a4 * b7 + a5 * b8;
  O[6] = a6 * b0 + a7 * b1 + a8 * b2;
  O[7] = a6 * b3 + a7 * b4 + a8 * b5;
  O[8] = a6 * b6 + a7 * b7 + a8 * b8;
}

export function expSO3(x, y, z, O) {
  const t2 = x * x + y * y + z * z,
    t = Math.sqrt(t2);
  let a, b;
  if (t < 1e-6) {
    a = 1 - t2 / 6;
    b = 0.5 - t2 / 24;
  } else {
    a = Math.sin(t) / t;
    b = (1 - Math.cos(t)) / t2;
  }
  const xx = x * x,
    yy = y * y,
    zz = z * z,
    xy = x * y,
    xz = x * z,
    yz = y * z;
  O[0] = 1 - b * (yy + zz);
  O[1] = b * xy - a * z;
  O[2] = b * xz + a * y;
  O[3] = b * xy + a * z;
  O[4] = 1 - b * (xx + zz);
  O[5] = b * yz - a * x;
  O[6] = b * xz - a * y;
  O[7] = b * yz + a * x;
  O[8] = 1 - b * (xx + yy);
}
export function logSO3(R, o) {
  const tr = R[0] + R[4] + R[8];
  let c = (tr - 1) * 0.5;
  if (c > 1) c = 1;
  else if (c < -1) c = -1;
  const x = R[7] - R[5],
    y = R[2] - R[6],
    z = R[3] - R[1];
  if (c > 0.999999) {
    o[0] = x * 0.5;
    o[1] = y * 0.5;
    o[2] = z * 0.5;
    return;
  }
  const t = Math.acos(c),
    s = Math.sin(t);
  if (s > 1e-5) {
    const k = t / (2 * s);
    o[0] = x * k;
    o[1] = y * k;
    o[2] = z * k;
    return;
  }
  // 180度付近
  const a = Math.sqrt(Math.max(0, (R[0] + 1) * 0.5)),
    b = Math.sqrt(Math.max(0, (R[4] + 1) * 0.5)),
    d = Math.sqrt(Math.max(0, (R[8] + 1) * 0.5));
  o[0] = t * a;
  o[1] = t * (R[1] + R[3] >= 0 ? b : -b);
  o[2] = t * (R[2] + R[6] >= 0 ? d : -d);
}
const _e = new Float64Array(9);
export function rotRight(R, x, y, z, O) {
  expSO3(x, y, z, _e);
  mat3Mul(R, _e, O);
} // R Exp(v)

/** 正規直交に戻す（Gram-Schmidt） */
export function orthonormalize(R) {
  let a = R[0],
    b = R[3],
    c = R[6];
  let n = 1 / Math.sqrt(a * a + b * b + c * c);
  a *= n;
  b *= n;
  c *= n;
  let d = R[1],
    e = R[4],
    f = R[7];
  const k = a * d + b * e + c * f;
  d -= k * a;
  e -= k * b;
  f -= k * c;
  n = 1 / Math.sqrt(d * d + e * e + f * f);
  d *= n;
  e *= n;
  f *= n;
  R[0] = a;
  R[3] = b;
  R[6] = c;
  R[1] = d;
  R[4] = e;
  R[7] = f;
  R[2] = b * f - c * e;
  R[5] = c * d - a * f;
  R[8] = a * e - b * d;
}

/** three.js の四元数（カメラ→世界・カメラは x右 y上 z手前）→ 内部軸の R */
export function quatToRcv(x, y, z, w, R) {
  R[0] = 1 - 2 * (y * y + z * z);
  R[1] = -2 * (x * y - z * w);
  R[2] = -2 * (x * z + y * w);
  R[3] = 2 * (x * y + z * w);
  R[4] = -(1 - 2 * (x * x + z * z));
  R[5] = -2 * (y * z - x * w);
  R[6] = 2 * (x * z - y * w);
  R[7] = -2 * (y * z + x * w);
  R[8] = -(1 - 2 * (x * x + y * y));
}
/** 内部軸の R → three.js の四元数 */
export function rcvToQuat(R, q) {
  const m00 = R[0],
    m01 = -R[1],
    m02 = -R[2],
    m10 = R[3],
    m11 = -R[4],
    m12 = -R[5],
    m20 = R[6],
    m21 = -R[7],
    m22 = -R[8];
  const t = m00 + m11 + m22;
  let x, y, z, w, s;
  if (t > 0) {
    s = Math.sqrt(t + 1) * 2;
    w = 0.25 * s;
    x = (m21 - m12) / s;
    y = (m02 - m20) / s;
    z = (m10 - m01) / s;
  } else if (m00 > m11 && m00 > m22) {
    s = Math.sqrt(1 + m00 - m11 - m22) * 2;
    w = (m21 - m12) / s;
    x = 0.25 * s;
    y = (m01 + m10) / s;
    z = (m02 + m20) / s;
  } else if (m11 > m22) {
    s = Math.sqrt(1 + m11 - m00 - m22) * 2;
    w = (m02 - m20) / s;
    x = (m01 + m10) / s;
    y = 0.25 * s;
    z = (m12 + m21) / s;
  } else {
    s = Math.sqrt(1 + m22 - m00 - m11) * 2;
    w = (m10 - m01) / s;
    x = (m02 + m20) / s;
    y = (m12 + m21) / s;
    z = 0.25 * s;
  }
  const n = 1 / Math.sqrt(x * x + y * y + z * z + w * w);
  q[0] = x * n;
  q[1] = y * n;
  q[2] = z * n;
  q[3] = w * n;
}

/** 対称正定値 n×n（行優先 A、右辺 b）を Cholesky で解く。A は壊れる。失敗で false */
export function solveSPD(A, b, n) {
  for (let j = 0; j < n; j++) {
    const jn = j * n;
    let d = A[jn + j];
    for (let k = 0; k < j; k++) {
      const l = A[jn + k];
      d -= l * l;
    }
    if (!(d > 1e-14)) return false;
    d = Math.sqrt(d);
    A[jn + j] = d;
    const inv = 1 / d;
    for (let i = j + 1; i < n; i++) {
      const im = i * n;
      let s = A[im + j];
      for (let k = 0; k < j; k++) s -= A[im + k] * A[jn + k];
      A[im + j] = s * inv;
    }
  }
  for (let i = 0; i < n; i++) {
    const im = i * n;
    let s = b[i];
    for (let k = 0; k < i; k++) s -= A[im + k] * b[k];
    b[i] = s / A[im + i];
  }
  for (let i = n - 1; i >= 0; i--) {
    let s = b[i];
    for (let k = i + 1; k < n; k++) s -= A[k * n + i] * b[k];
    b[i] = s / A[i * n + i];
  }
  return true;
}
