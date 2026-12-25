// 礎 — 目印になる点の検出（最小固有値・格子ごと）

/** 段の画像 img(w×h) の矩形 [x0,x1)×[y0,y1) から、最小固有値が最大の点を探す。
 *  半径 r の窓。step で間引き。out[0..3] = x, y, λmin, λmax。見つからなければ false */
export function bestInCell(img, w, h, x0, y0, x1, y1, r, step, minScore, out) {
  const m = r + 1;
  if (x0 < m) x0 = m;
  if (y0 < m) y0 = m;
  if (x1 > w - m) x1 = w - m;
  if (y1 > h - m) y1 = h - m;
  let bs = minScore,
    bx = -1,
    by = -1,
    bl = 0;
  for (let y = y0; y < y1; y += step)
    for (let x = x0; x < x1; x += step) {
      let a = 0,
        b = 0,
        c = 0;
      for (let j = -r; j <= r; j++) {
        let p = (y + j) * w + x - r;
        for (let i = -r; i <= r; i++, p++) {
          const gx = img[p + 1] - img[p - 1],
            gy = img[p + w] - img[p - w];
          a += gx * gx;
          b += gx * gy;
          c += gy * gy;
        }
      }
      const t = (a + c) * 0.5,
        d = Math.sqrt((a - c) * (a - c) * 0.25 + b * b),
        l = t - d;
      if (l > bs) {
        bs = l;
        bx = x;
        by = y;
        bl = t + d;
      }
    }
  if (bx < 0) return false;
  out[0] = bx;
  out[1] = by;
  out[2] = bs;
  out[3] = bl;
  return true;
}

/** 画面の模様の豊かさ 0..1。段の画像を48升ほどに割り、升ごとに2方向の濃淡の手がかりを見て平均する。
 *  目安: 雑誌や布 0.9以上、木目 0.65、無地の机に物が3つ 0.45、暗い木目 0.3、何も無い無地 0.1 */
export function textureScore(img, w, h) {
  const s = Math.max(6, Math.round(Math.sqrt((w * h) / 48))),
    nx = Math.floor((w - 2) / s),
    ny = Math.floor((h - 2) / s);
  let rich = 0;
  for (let j = 0; j < ny; j++) {
    for (let i = 0; i < nx; i++) {
      let a = 0,
        b = 0,
        c = 0;
      for (let y = 1 + j * s; y < 1 + (j + 1) * s; y++) {
        for (let x = 1 + i * s, p = y * w + x; x < 1 + (i + 1) * s; x++, p++) {
          const gx = img[p + 1] - img[p - 1],
            gy = img[p + w] - img[p - w];
          a += gx * gx;
          b += gx * gy;
          c += gy * gy;
        }
      }
      const t = (a + c) * 0.5,
        l = (t - Math.sqrt((a - c) * (a - c) * 0.25 + b * b)) / (s * s);
      rich += Math.min(1, Math.sqrt(l / 60)); // 60: 濃淡の差がおよそ 8/255 ある升を満点とする
    }
  }
  return nx * ny ? rich / (nx * ny) : 0;
}
