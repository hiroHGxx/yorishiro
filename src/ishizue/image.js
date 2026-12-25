// 礎 — 画像の土台: ピラミッド、パッチの歪め取り、2次元の合わせ込み
// 座標の約束: 画素の中心を整数座標とする。段 l の座標 u_l = (u_0 + 0.5) / 2^l - 0.5

export class Pyramid {
  constructor(w, h, levels) {
    this.levels = levels;
    this.w = new Int32Array(levels);
    this.h = new Int32Array(levels);
    this.data = [];
    for (let l = 0; l < levels; l++) {
      this.w[l] = w >> l;
      this.h[l] = h >> l;
      // 小数で持つ: 粗い段ではノイズが均されるので、かすかな濃淡も手がかりになる
      this.data.push(new Float32Array(this.w[l] * this.h[l]));
    }
  }
  build(src) {
    this.data[0].set(src);
    for (let l = 1; l < this.levels; l++) halve(this.data[l - 1], this.w[l - 1], this.data[l], this.w[l], this.h[l]);
  }
}

function halve(a, aw, b, bw, bh) {
  for (let y = 0; y < bh; y++) {
    let i = 2 * y * aw,
      j = i + aw,
      o = y * bw;
    for (let x = 0; x < bw; x++, i += 2, j += 2, o++) {
      b[o] = (a[i] + a[i + 1] + a[j] + a[j + 1]) * 0.25;
    }
  }
}

/** アフィン（a00 a01 / a10 a11）で歪めながら n×n を読む。はみ出すと false */
export function sampleAffine(img, w, h, u, v, a00, a01, a10, a11, n, out) {
  const c = (n - 1) * 0.5;
  // 四隅が収まるかを先に見る
  const ex = (Math.abs(a00) + Math.abs(a01)) * c,
    ey = (Math.abs(a10) + Math.abs(a11)) * c;
  if (!(u - ex >= 0 && v - ey >= 0 && u + ex < w - 1 && v + ey < h - 1)) return false;
  let sx = u - (a00 + a01) * c,
    sy = v - (a10 + a11) * c;
  let o = 0;
  for (let y = 0; y < n; y++) {
    let px = sx,
      py = sy;
    for (let x = 0; x < n; x++) {
      const ix = px | 0,
        iy = py | 0;
      const fx = px - ix,
        fy = py - iy;
      const p = iy * w + ix;
      const a = img[p],
        b = img[p + 1],
        c2 = img[p + w],
        d = img[p + w + 1];
      const t = a + (b - a) * fx,
        s = c2 + (d - c2) * fx;
      out[o++] = t + (s - t) * fy;
      px += a00;
      py += a10;
    }
    sx += a01;
    sy += a11;
  }
  return true;
}
