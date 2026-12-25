// 名簿の omote を測る。閉じた形（縁の無い布・髪・体）の部品に 1 を立てる。並びは、読み込んだ場をたどる順
//   node scripts/build-omote.mjs     3D を新しい版に替えたら、かならず測り直す
import {readFileSync, writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {dai, NE} from './dai.mjs';
const {p, owari} = await dai(
  `import {yomu} from './mitama.js';
// 位置の同じ点をひとつにまとめ、どの辺も「向きの逆な三角形ふたつ」で分け合っていれば、閉じている
const tojiru = g => {
  const P = g.attributes.position, ix = g.index, na = new Map(), id = new Int32Array(P.count), H = new Map();
  for (let j = 0; j < P.count; j++) {
    const k = [P.getX(j), P.getY(j), P.getZ(j)].map(v => Math.round(v * 1e5)).join();
    if (!na.has(k)) na.set(k, na.size);
    id[j] = na.get(k);
  }
  for (let j = 0, n = ix ? ix.count : P.count; j < n; j += 3) {
    const t = [0, 1, 2].map(q => id[ix ? ix.getX(j + q) : j + q]);
    if (t[0] === t[1] || t[1] === t[2] || t[2] === t[0]) continue;
    for (let q = 0; q < 3; q++) {
      const a = t[q], b = t[(q + 1) % 3], k = Math.min(a, b) * 1e6 + Math.max(a, b);
      H.set(k, (H.get(k) || 0) + (a < b ? 1 : 1000));
    }
  }
  return [...H.values()].every(v => v % 1000 && v % 1000 === Math.floor(v / 1000));
};
window.hakaru = async f => {
  let s = '';
  (await yomu(f)).scene.traverse(o => { if (o.isMesh) s += tojiru(o.geometry) ? 1 : 0; });
  return s;
};
window.yoi = true;`,
  {w: 200, h: 200}
);
const F = join(NE, 'src/data/meibo.json'),
  L = JSON.parse(readFileSync(F));
let n = 0,
  t = 0;
for (const e of L)
  for (const m of e.m) {
    m.omote = await p.evaluate(f => hakaru(f), m.f);
    n += m.omote.length;
    t += m.omote.split('1').length - 1;
  }
writeFileSync(F, JSON.stringify(L, null, 1));
console.log(`測った: ${n} 部品のうち、閉じているもの ${t}`);
await owari();
