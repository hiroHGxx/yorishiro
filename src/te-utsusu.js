// SHIGUSA（動きの調整台）の studio/te-utsusu.js の写し。直すときは、あちらを直して写し直す
// 公式の 2026-12-28 版の咲耶は、指が1つに溶けた「にぎった手」で、指を動かせない。
// 同じ版の於兎のひらいた手（掌＋指5本の別々のかたまり・CC BY 4.0・改変可）を、手の骨を合わせて咲耶へ移す。GLB は変えない
//   tekkou=こぶし用の手甲の部品。移した掌を atsu だけ太らせて、手首から made の割合の所で切った筒に作り直す
//   ookisa=於兎の手に掛ける大きさ。色は、咲耶の手の平均の色に合わせる
import {BufferAttribute, BufferGeometry, Matrix4, Vector3} from 'three';
export const TE_UTSUSU = {sakuya: {kara: 'oto', saki: /warm skin/i, moto: /warm porcelain/i, ookisa: .95, tekkou: /independent body/i, atsu: .004, made: .6}};
const na = b => b.name.replace(/^mixamorig\d*[_:]?/i, ''), heikin = c => { const a = [0, 0, 0]; for (let i = 0; i < c.count; i++) [c.getX(i), c.getY(i), c.getZ(i)].forEach((v, k) => (a[k] += v / c.count)); return a; };
const teDake = (s, re) => { let r = null, n = 0; s.traverse(o => { if (!o.isSkinnedMesh || !re.test(o.material.name)) return; const S = o.skeleton, G = o.geometry.attributes, H = new Set(['LeftHand', 'RightHand'].map(k => S.bones.findIndex(b => na(b) === k))); let c = 0; for (let j = 0; j < G.position.count; j++) if (H.has(G.skinIndex.getComponent(j, 0)) && G.skinWeight.getComponent(j, 0) > .6) c++; if (c / G.position.count > .5 && c > n) { n = c; r = o; } }); return r; };
export function teUtsusu(k, saki, moto) {
  const a = teDake(saki.scene, k.saki), b = teDake(moto.scene, k.moto); if (!a || !b) throw Error('手の部品が見つからない');
  const Sa = a.skeleton, Sb = b.skeleton, g = b.geometry, n = g.attributes.position.count, ia = Sb.bones.map(x => Sa.bones.findIndex(y => na(y) === na(x)));
  const M = Object.fromEntries(['LeftHand', 'RightHand'].map(h => { const i = Sa.bones.findIndex(x => na(x) === h), j = Sb.bones.findIndex(x => na(x) === h); return [h[0], new Matrix4().multiplyMatrices(Sa.boneInverses[i], a.bindMatrix).invert().multiply(new Matrix4().makeScale(k.ookisa, k.ookisa, k.ookisa)).multiply(Sb.boneInverses[j]).multiply(b.bindMatrix)]; }));
  const p = new Float32Array(n * 3), q = new Float32Array(n * 3), c = new Float32Array(n * 3), si = new Uint16Array(n * 4), sw = new Float32Array(n * 4), v = new Vector3(), G = g.attributes, ca = heikin(a.geometry.attributes.color), cb = heikin(G.color);
  for (let j = 0; j < n; j++) {
    let m = 0; for (let t = 1; t < 4; t++) if (G.skinWeight.getComponent(j, t) > G.skinWeight.getComponent(j, m)) m = t; const T = M[na(Sb.bones[G.skinIndex.getComponent(j, m)])[0]];
    v.fromBufferAttribute(G.position, j).applyMatrix4(T).toArray(p, j * 3); v.fromBufferAttribute(G.normal, j).transformDirection(T).toArray(q, j * 3);
    [G.color.getX(j), G.color.getY(j), G.color.getZ(j)].forEach((x, t) => (c[j * 3 + t] = Math.min(1, x / cb[t] * ca[t])));
    for (let t = 0; t < 4; t++) { si[j * 4 + t] = Math.max(0, ia[G.skinIndex.getComponent(j, t)]); sw[j * 4 + t] = G.skinWeight.getComponent(j, t); }
  }
  const o = new BufferGeometry(); for (const [f, A, z] of [['position', p, 3], ['normal', q, 3], ['color', c, 3], ['skinIndex', si, 4], ['skinWeight', sw, 4]]) o.setAttribute(f, new BufferAttribute(A, z)); o.setIndex(g.index.clone()); a.geometry = o; a.updateMorphTargets(); if (k.tekkou) tekkou(k, saki, a);
}
function tekkou(k, saki, te) {
  const t = teDake(saki.scene, k.tekkou), G = te.geometry.attributes, I = te.geometry.index.array, n = G.position.count, V = j => new Vector3().fromBufferAttribute(G.position, j), iro = heikin(t.geometry.attributes.color), out = {p: [], q: [], si: [], sw: []};
  const oya = Array.from({length: n}, (_, j) => j), f = j => { while (oya[j] !== j) j = oya[j] = oya[oya[j]]; return j; }, onaji = new Map(); for (let j = 0; j < n; j++) { const key = V(j).toArray().map(v => v.toFixed(4)).join(); if (onaji.has(key)) oya[f(j)] = f(onaji.get(key)); else onaji.set(key, j); } for (let i = 0; i < I.length; i += 3) { oya[f(I[i + 1])] = f(I[i]); oya[f(I[i + 2])] = f(I[i]); }
  const mure = new Map(); for (let j = 0; j < n; j++) { const r = f(j); if (!mure.has(r)) mure.set(r, []); mure.get(r).push(j); } const naka = A => A.reduce((c, j) => c.add(V(j)), new Vector3()).divideScalar(A.length);
  for (const g of [1, -1]) { // 左右それぞれ: いちばん点の多いかたまりが掌、ほかの5つが指
    const L = [...mure.values()].filter(A => naka(A).x * g > 0).sort((a, b) => b.length - a.length), te0 = L[0], c = naka(te0), d = L.slice(1, 6).reduce((s, A) => s.add(naka(A)), new Vector3()).divideScalar(5).sub(c).normalize(), T = te0.map(j => V(j).dot(d)), lo = Math.min(...T), kiri = lo + (Math.max(...T) - lo) * k.made, iru = new Set(te0);
    const ten = j => ({p: V(j).addScaledVector(new Vector3().fromBufferAttribute(G.normal, j), k.atsu), q: new Vector3().fromBufferAttribute(G.normal, j), j}), uchi = v => v.p.dot(d) <= kiri, naname = (a, b) => { const u = (kiri - a.p.dot(d)) / (b.p.dot(d) - a.p.dot(d)); return {p: a.p.clone().lerp(b.p, u), q: a.q.clone().lerp(b.q, u).normalize(), j: u < .5 ? a.j : b.j}; };
    for (let i = 0; i < I.length; i += 3) { if (!iru.has(I[i])) continue; const A = [0, 1, 2].map(c => ten(I[i + c])), P = []; A.forEach((a, c) => { const b = A[(c + 1) % 3]; if (uchi(a)) P.push(a); if (uchi(a) !== uchi(b)) P.push(naname(a, b)); });
      for (let c = 1; c + 1 < P.length; c++) for (const v of [P[0], P[c], P[c + 1]]) { out.p.push(...v.p.toArray()); out.q.push(...v.q.toArray()); for (let z = 0; z < 4; z++) { out.si.push(G.skinIndex.getComponent(v.j, z)); out.sw.push(G.skinWeight.getComponent(v.j, z)); } } }
  }
  const m = out.p.length / 3, o = new BufferGeometry(), c = new Float32Array(m * 3).map((_, i) => iro[i % 3]); for (const [f, A, z] of [['position', new Float32Array(out.p), 3], ['normal', new Float32Array(out.q), 3], ['color', c, 3], ['skinIndex', new Uint16Array(out.si), 4], ['skinWeight', new Float32Array(out.sw), 4]]) o.setAttribute(f, new BufferAttribute(A, z));
  o.setIndex(Array.from({length: m}, (_, i) => i)); t.geometry = o; t.updateMorphTargets(); }
