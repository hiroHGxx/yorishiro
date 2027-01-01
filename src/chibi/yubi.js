// SHIGUSA の studio/yubi.js の写し（scripts/utsusu-shigusa.mjs）。ここは直さない
// 指: 公式の指の骨は、形の点が一つも付いていないうえ、向きも形とずれている。
//   咲耶・於兎の手は「掌＋指5本」の別々のかたまりでできているので、かたまりごとに軸を測り、指1本に関節を3つ作って点を付け直す（元の GLB は変えない）
import {BufferAttribute, Bone, Matrix4, Quaternion, Skeleton, Vector3} from 'three';
import {teNaosu} from './te-naosu.js';
const V = Vector3, D = Math.PI / 180, NA = ['oya', 'hito', 'naka', 'kusu', 'ko'];
const FUSHI = [.24, .52, .76]; // 付け根・中・先の関節。指の根もとの1/4は掌に埋まっている
export const HITO = {oya: 'oya', hito: 'hito', naka: 'hito', kusu: 'kusu', ko: 'kusu'}; // どの指が、どの数で動くか
export const MAGE = [[72, 82, 50], [36, 34, 30]]; // にぎった時の角度 [指, 親指]
export const OGI = {hito: 12, naka: 4, kusu: -4, ko: -13}; // いっぱいにひらいた扇の角度（親指の側が＋）
const smooth = (x, a, b) => { x = Math.min(1, Math.max(0, (x - a) / (b - a))); return x * x * (3 - 2 * x); };
const naka = A => A.reduce((c, p) => c.add(p), new V()).divideScalar(A.length);
function jiku(P, c) { let v = new V(1, .3, .2).normalize(); for (let i = 0; i < 80; i++) { const n = new V(); for (const p of P) { const d = p.clone().sub(c); n.addScaledVector(d, d.dot(v)); } v = n.normalize(); } return v; }
// 指5本の付け根・先から、手の向き（指先 x・掌 y）を決める。y0=掌の側の目安
export function tenoMuki(Y, y0) {
  const x = new V(); for (const n of NA.slice(1)) x.add(Y[n].b.clone().sub(Y[n].a).normalize()); x.normalize();
  const z = Y.ko.a.clone().sub(Y.hito.a); z.addScaledVector(x, -z.dot(x)).normalize(); const y = x.clone().cross(z).normalize(); if (y.dot(y0) < 0) y.negate(); return {x, y};
}
// 曲げと扇の軸。指は掌の側へ。親指は、掌の前を横切って薬指の根もとの上へ寄せる
export function kuru(Y, {x, y}) {
  const o = {}, ate = naka([Y.naka.a, Y.kusu.a]).lerp(naka([Y.naka.b, Y.kusu.b]), .3).addScaledVector(y, Y.oya.b.distanceTo(Y.oya.a) * .45);
  for (const n of NA) { const d = Y[n].b.clone().sub(Y[n].a).normalize(), t = n === 'oya' ? ate.clone().sub(Y.oya.a) : y.clone(); t.addScaledVector(d, -t.dot(d)).normalize();
    const f = d.clone().addScaledVector(y, -d.dot(y)).normalize(), z = Y.hito.a.clone().sub(Y.ko.a); z.addScaledVector(x, -z.dot(x)).normalize(); // z=親指の側
    o[n] = {mage: d.clone().cross(t).normalize(), ogi: x.clone().cross(z).normalize(), kaku: Math.atan2(f.dot(z), f.dot(x)) / D}; }
  return o;
}
// 関節の回り [付け根, 中, 先]。p={oya,hito,kusu,hira} は 1=100%。naka を足すと、中指だけ別に曲がる（人をさす手。無ければ今までどおり人さし指と一組）
const Qa = (a, d) => new Quaternion().setFromAxisAngle(a, d * D);
export function mawari(K, n, p) {
  const m = (n === 'naka' ? p.naka : null) ?? p[HITO[n]], M = MAGE[n === 'oya' ? 1 : 0], h = p.hira, k = K[n];
  const ogi = n === 'oya' ? h * 14 : h < 0 ? k.kaku * h : OGI[n] * h; // −100%=指どうしが平行になるまで寄せる
  return M.map((d, i) => { const q = Qa(k.mage, d * m); return i ? q : q.premultiply(Qa(k.ogi, ogi * (1 - Math.max(0, m)))); });
}
export const NASHI = {oya: 0, hito: 0, kusu: 0, hira: 0};
// 新しい版のカルマは、指先だけ色ちがいの別の部品（材の名が「… • cloth」）に分かれている。手の部品へ合わせて、ひとつの手にする
const ZOKU = [['position', 3], ['normal', 3], ['color', 3], ['skinIndex', 4], ['skinWeight', 4]], yomu = (a, j, n) => [a.getX(j), a.getY(j), a.getZ(j), n > 3 ? a.getW(j) : 0].slice(0, n);
function awaseru(m, o, bone) {
  if (!o.skeleton?.bones.includes(bone) || !o.visible) return; const x = m.mesh.find(x => x !== o && x.visible && x.parent === o.parent && x.skeleton && x.material.name === o.material.name + ' • cloth'); if (!x) return;
  const h = ['LeftHand', 'RightHand'].map(k => o.skeleton.bones.indexOf(m.H[k])), W = x.geometry.attributes; for (const j of x.geometry.index.array) if (!h.includes(W.skinIndex.getX(j)) || W.skinWeight.getX(j) < .9) return; // 手だけの部品に限る
  const a = o.geometry, b = x.geometry, n = a.attributes.position.count; o.geometry = a.clone(); for (const [k, c] of ZOKU) { const A = a.attributes[k], B = b.attributes[k], R = new (k === 'skinIndex' ? Uint16Array : Float32Array)((n + B.count) * c); for (let j = 0; j < n + B.count; j++) R.set(j < n ? yomu(A, j, c) : yomu(B, j - n, c), j * c); o.geometry.setAttribute(k, new BufferAttribute(R, c)); }
  o.geometry.setIndex([...a.index.array, ...Array.from(b.index.array, i => i + n)]); x.visible = false; o.userData.awaseta = true;
}
// 読み込んだ直後（Mitama へ渡す前）に、手をひとつにまとめる。あとだと、よりしろ側の「開いた手の指を軽く丸める」が肌の部品だけに当たり、色ちがいの爪と小指の付け根が置き去りになって、指が割れる
export function teMatomeru(gltf) {
  const mesh = [], H = {}; gltf.scene.traverse(o => { if (o.isSkinnedMesh) mesh.push(o); if (o.isBone) H[o.name.replace(/^mixamorig\d*[_:]?/i, '')] ??= o; });
  for (const o of mesh) if (o.skeleton.bones.includes(H.LeftHand)) awaseru({mesh, H}, o, H.LeftHand); let n = 0; for (const o of mesh) if (!o.visible && mesh.some(x => x.userData.awaseta && x.material.name + ' • cloth' === o.material.name && x.parent === o.parent)) { o.removeFromParent(); n++; } return n;
}
// 指を関節の前後で輪切りにして点を足す。形は変わらず、曲げたときだけなめらかになる
const KIRI = [.14, .24, .34, .43, .52, .61, .68, .76, .85];
function wagiri(o, Y, T) {
  const G = o.geometry.attributes, I = o.geometry.index.array, n = G.position.count, D = Object.fromEntries(ZOKU.map(([k, c]) => [k, Array.from({length: n}, (_, j) => yomu(G[k], j, c))])), dare = new Map(), out = [], P = j => new V(...D.position[j]).applyMatrix4(T); for (const na of NA) for (const j of Y[na].A) dare.set(j, na);
  for (let i = 0; i < I.length; i += 3) { const na = dare.get(I[i]); if (!na) { out.push(I[i], I[i + 1], I[i + 2]); continue; } const e = Y[na], d = e.b.clone().sub(e.a), l = d.lengthSq(), u = j => P(j).sub(e.a).dot(d) / l; let men = [[I[i], I[i + 1], I[i + 2]]];
    for (const k of KIRI) men = men.flatMap(F => { const U = F.map(u); if (U.every(v => v <= k + 1e-4) || U.every(v => v >= k - 1e-4)) return [F]; const A = [], B = []; F.forEach((a, c) => { const q = (c + 1) % F.length, b = F[q]; if (U[c] <= k) A.push(a); if (U[c] >= k) B.push(a); if ((U[c] - k) * (U[q] - k) < 0) { const t = (k - U[c]) / (U[q] - U[c]), z = D.position.length; for (const [y] of ZOKU) D[y].push(y === 'skinIndex' || y === 'skinWeight' ? D[y][a] : D[y][a].map((v, w) => v + (D[y][b][w] - v) * t)); e.A.push(z); e.P.push(P(z)); A.push(z); B.push(z); } }); return [A, B].filter(x => x.length > 2); });
    for (const F of men) for (let c = 1; c + 1 < F.length; c++) out.push(F[0], F[c], F[c + 1]); }
  for (const [k, c] of ZOKU) o.geometry.setAttribute(k, new BufferAttribute(new (k === 'skinIndex' ? Uint16Array : Float32Array)(D[k].flat()), c)); o.geometry.setIndex(out);
}
// 掌の側は、手の作りで決まる: 左手は「指先の向き × 親指の側の向き」、右手はその逆。立ち姿や球の場所、指の丸みに左右されない
export function tsukuriHira(Y, migi) { const f = new V(); for (const n of NA.slice(1)) f.add(Y[n].b.clone().sub(Y[n].a).normalize()); f.normalize(); const t = Y.hito.a.clone().sub(Y.ko.a); t.addScaledVector(f, -t.dot(f)).normalize(); return f.cross(t).multiplyScalar(migi ? -1 : 1); }
// 合わせた指先は、指とつながっていない小さなかたまり。いちばん近い指の仲間に入れ、指の長さも先まで延ばす
function saki(kakera, L, G, T) {
  for (const A of kakera) { const P = A.map(j => new V().fromBufferAttribute(G.position, j).applyMatrix4(T)), c = naka(P); let best = null;
    for (const e of L) { const d = e.b.clone().sub(e.a), l = d.length(), v = c.clone().sub(e.a), u = v.dot(d.normalize()) / l, yoko = v.addScaledVector(d, -u * l).length() / l; if (u > .5 && u < 1.4 && yoko < .3 && (!best || yoko < best.yoko)) best = {e, yoko}; }
    if (best) (best.e.tasu ||= []).push([A, P]); }
  for (const e of L) { if (!e.tasu) continue; const d = e.b.clone().sub(e.a).normalize(); let hi = e.b.clone().sub(e.a).dot(d); for (const [A, P] of e.tasu) { e.A.push(...A); e.P.push(...P); hi = Math.max(hi, ...P.map(p => p.clone().sub(e.a).dot(d))); } e.b = e.a.clone().addScaledVector(d, hi); }
}
// 掌も細長いと、親指と取り違える（12-28 版のトバリ。親指は点が22個しかない）。いちばん向きの離れた一本が、ほかの指よりずっと長ければ掌とみて、残りの小さなかたまりから親指を選び直す
function oyaErabi(L, chiisai) {
  if (L.length !== 5 || !chiisai.length) return; const na = e => e.a.distanceTo(e.b), nagai = L.reduce((x, e) => (na(e) > na(x) ? e : x)), hoka = L.filter(e => e !== nagai); if (na(nagai) < 1.3 * Math.max(...hoka.map(na))) return;
  const c = naka(hoka.map(e => e.a)), o = chiisai.reduce((x, e) => (e.a.distanceTo(c) < x.a.distanceTo(c) ? e : x)); L.splice(L.indexOf(nagai), 1, o);
}
// 頂点を付け直す。返すのは {Y: 指の付け根と先, B: 関節}
export function yubiTsukuru(m, bone, y0, naosu) { // naosu=手の形そのものの直し（te-naosu.js）
  let best = null;
  for (const o of m.mesh) awaseru(m, o, bone);
  for (const o of m.mesh) {
    const S = o.skeleton, ih = S?.bones.indexOf(bone) ?? -1, G = o.geometry.attributes, I = o.geometry.index?.array; if (ih < 0 || !I) continue;
    const T = new Matrix4().multiplyMatrices(S.boneInverses[ih], o.bindMatrix), W = j => { let w = 0; for (let c = 0; c < 4; c++) if (G.skinIndex.getComponent(j, c) === ih) w += G.skinWeight.getComponent(j, c); return w; };
    const oya = new Map(), f = k => { let r = k; while (oya.get(r) !== r) r = oya.get(r); while (k !== r) { const u = oya.get(k); oya.set(k, r); k = u; } return r; }, key = j => [G.position.getX(j), G.position.getY(j), G.position.getZ(j)].map(v => v.toFixed(4)).join(), K = [];
    for (let j = 0; j < G.position.count; j++) { K.push(key(j)); if (!oya.has(K[j])) oya.set(K[j], K[j]); }
    for (let t = 0; t < I.length; t += 3) { const a = f(K[I[t]]); oya.set(f(K[I[t + 1]]), a); oya.set(f(K[I[t + 2]]), a); }
    const g = new Map(); for (let j = 0; j < K.length; j++) { const r = f(K[j]); if (!g.has(r)) g.set(r, []); g.get(r).push(j); }
    // 手の骨だけに付いた、細長いかたまり
    const hosonagai = (A, min) => [A].map(A => { const P = A.map(j => new V().fromBufferAttribute(G.position, j).applyMatrix4(T)), c = naka(P), v = jiku(P, c), t = P.map(p => p.clone().sub(c).dot(v)), lo = Math.min(...t), hi = Math.max(...t);
      const haba = Math.max(...P.map(p => p.clone().sub(c).addScaledVector(v, -p.clone().sub(c).dot(v)).length())); let a = c.clone().addScaledVector(v, lo), b = c.clone().addScaledVector(v, hi); if (a.length() > b.length()) [a, b] = [b, a]; return {A, P, a, b, hoso: (hi - lo) / haba}; }).filter(e => e.hoso > min), te = [...g.values()].filter(A => A.length < 200 && !o.userData.tenohira?.has(A[0]) && A.every(j => W(j) > .3)), L = te.filter(A => A.length > 30).flatMap(A => hosonagai(A, 2.6)); oyaErabi(L, te.filter(A => A.length > 12 && A.length <= 30).flatMap(A => hosonagai(A, 1.6)));
    if (L.length === 5) { const arai = L.some(e => e.A.length < 60); if (o.userData.awaseta) saki([...g.values()].filter(A => A.length <= 30), L, G, T); const yu = new Set(L.flatMap(e => e.A)); best = {o, S, ih, L, T, arai, te: K.map((_, j) => j).filter(j => !yu.has(j) && W(j) > .3)}; }
  }
  if (!best) throw Error('指のかたまりが5つ見つからない: ' + bone.name);
  const {o, S, ih, L, T, te, arai} = best, muki = e => e.b.clone().sub(e.a).normalize(), so = e => L.reduce((s, x) => s + muki(e).dot(muki(x)), 0);
  L.sort((a, b) => so(a) - so(b)); const [oya, ...yo] = L; yo.sort((a, b) => a.a.distanceTo(oya.a) - b.a.distanceTo(oya.a)); // 向きがいちばん離れているのが親指。あとは親指に近い順
  const Y = Object.fromEntries([oya, ...yo].map((e, i) => [NA[i], e])), B = {}, zen = [], inv = [];
  o.geometry = o.geometry.clone(); if (arai) wagiri(o, Y, T); // 点の粗い指だけ
  y0 = tsukuriHira(Y, /Right/.test(bone.name));
  if (naosu) { const {x, y} = tenoMuki(Y, y0), z = Y.hito.a.clone().sub(Y.ko.a); z.addScaledVector(x, -z.dot(x)).addScaledVector(y, -z.dot(y)).normalize(); teNaosu(naosu, {geo: o.geometry, T, Y, te, x, y, z, cm: .01 / bone.getWorldScale(new V()).x}); }
  for (const n of NA) { const e = Y[n]; let p = bone, moto = new V(); B[n] = FUSHI.map((u, i) => { const b = new Bone(), at = e.a.clone().lerp(e.b, u); b.name = 'jimae_' + bone.name + n + i; b.position.copy(at).sub(moto); moto = at; p.add(b); p = b; zen.push(b); inv.push(new Matrix4().makeTranslation(-at.x, -at.y, -at.z).multiply(S.boneInverses[ih])); return b; }); }
  o.bind(new Skeleton([...S.bones, ...zen], [...S.boneInverses, ...inv]), o.bindMatrix); const {skinIndex: si, skinWeight: sw} = o.geometry.attributes;
  NA.forEach((n, k) => { const e = Y[n], d = e.b.clone().sub(e.a), l = d.length(); d.normalize(); e.A.forEach((j, i) => {
    const u = e.P[i].clone().sub(e.a).dot(d) / l, w = FUSHI.map(f => smooth(u, f - .1, f + .1)), Wt = [1 - w[0], w[0] - w[1], w[1] - w[2], w[2]];
    Wt.forEach((v, c) => { si.setComponent(j, c, c ? S.bones.length + k * 3 + c - 1 : ih); sw.setComponent(j, c, v); }); }); });
  si.needsUpdate = sw.needsUpdate = true;
  return Object.assign(yubiOku(Object.fromEntries(NA.map(n => [n, {a: Y[n].a, b: Y[n].b}])), B, y0), {mono: [o]});
}
export function yubiOku(Y, B, y0) { const muki = tenoMuki(Y, y0), K = kuru(Y, muki); return {Y, B, muki, K, oku(p) { for (const n of NA) mawari(K, n, p).forEach((q, i) => B[n][i].quaternion.copy(q)); }}; }
export const HYOU_NA = {oya: 'Thumb', hito: 'Index', naka: 'Middle', kusu: 'Ring', ko: 'Pinky'};
// 手の骨と、その先に自分で足した指の骨
export const teNoHone = (S, bone) => new Set(S.bones.flatMap((b, i) => { if (b === bone) return [i]; if (!b.name.startsWith('jimae_')) return []; for (let q = b; q; q = q.parent) if (q === bone) return [i]; return []; }));
