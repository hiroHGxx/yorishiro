// 足あと — 直近のできごとを、この端末の中だけに書き留める。どこへも送らない
// 実機で困ったときに、手引きのいちばん下の「調子の控えを写す」で、本人が写して渡せるようにするためのもの。写った物・写真・動画の中身は入れない
const L = [];
export function ato(s) {
  s = String(s).slice(0, 200);
  const m = L[L.length - 1];
  if (m && m.s === s) m.n++;
  else L.push({t: performance.now() / 1000, s, n: 1});
  if (L.length > 100) L.splice(30, 1); // はじめの三十は残し、そのあとの古いものから捨てる
}
export const ashiato = (n = 100) => L.slice(-n).map(m => `${m.t.toFixed(1)} ${m.s}${m.n > 1 ? ` ×${m.n}` : ''}`);
export const mb = n => `${(n / 1e6).toFixed(1)}MB`;

addEventListener('error', e =>
  ato(
    `誤り ${e.message} ${String(e.filename || '')
      .split('/')
      .pop()}:${e.lineno || ''}`
  )
);
addEventListener('unhandledrejection', e => ato(`誤り ${(e.reason && (e.reason.message || e.reason.name)) || e.reason}`));
