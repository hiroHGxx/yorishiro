// SHIGUSA の studio/te-utsusu.js の写し（scripts/utsusu-shigusa.mjs）。ここは直さない
// 公式の 2026-12-28 版の咲耶は、指が1つに溶けた「にぎった手」で、指を動かせない。
// 同じ版の於兎のひらいた手（掌＋指5本の別々のかたまり・CC BY 4.0・改変可）を、手の骨を合わせて咲耶へ移す。GLB は変えない
//   tekkou=こぶし用の手甲の部品。移した掌を atsu だけ太らせて、手首から made の割合の所で切った筒に作り直す
//   ookisa=於兎の手に掛ける大きさ。色は、咲耶の手の平均の色に合わせる
import {Bone, BufferAttribute, BufferGeometry, Matrix4, Skeleton, SkinnedMesh, Vector3} from 'three';
import {maeudeNi} from './ude-soroe.js';
export const TE_UTSUSU = {sakuya: {kara: 'oto', saki: /warm skin/i, moto: /warm porcelain/i, ookisa: .95, tekkou: /independent body/i, atsu: .004, made: .6},
  //   subomu=[手首の端の太さ, 掌のどこまでかけて元の太さに戻すか]。於兎は毛の飾りで隠れている端が、ほかの御霊では見えるため
  // 柴・紫苑・アトザも、指は5本に分かれているが、丸めた形とこぶしのままで、ひらけない（12-29）
  //   buhin=手の部品の名。柴は腕と一つの部品で、左右が別（右は _1）。両手とも左の部品へ移し、どちらの部品も腕だけを残す（ude: true）。三人の指は、公式の指の骨にも付いている
  shiba: {kara: 'oto', moto: /warm porcelain/i, buhin: /^tripo_6446631a_1af3_4cb2_97b9_f624c9c7382b(_1)?$/, ookisa: .95, ude: true, subomu: [.9, .35],
    tekubi: {cm: 19.8, hajime: .25, te: 3.2, saki: 3.4, r: [3.3, 3.05, 2.8], kakato: [1.4, .7, .6]}},
  //   （yose・sukui は、いまは誰も使っていない。柴は ude-shin.js が腕の形ごと直す）
  //   yose=[筒の始まりの軸, 手首の骨] を、腕の形のまん中へ移す（前腕の骨から見た場所。前腕の長さを1とする）。ひじの骨は動かさない（動かすと腕を深くたたむ所で前腕が一コマ35度回り、合格ずみの技が検査に落ちた）。柴だけ、骨が形から約5.5cmずれていて、手首を回すと手が腕から外れた
  //   tekubi=腕の先を一本の筒に作り直す。hajime=袖の中の始まり（前腕の長さの割合）、te・saki=手首の手前・掌の中へどこまで曲げてつなぐか、r=太さ [袖の中, 手首, 掌の中]（cm）、cm=前腕の長さ、kote=手の骨にも付いていて手首で引きちぎれる籠手や布（前腕だけに付け直す）、kakato=掌の付け根 [手首の骨の後ろへ残す長さ cm, 端の太さ, 掌のどこまで]
  //   sukui=掌を手首のまん前へもどす。手を腕の端へ寄せた時に、掌が親指の側へ約18度ずれ、腕の筒が弧を描いた。Left・Right=指の向き（手の骨から見て）、yoru=もどす割合（1.3 まで上げると、小指の側の付け根が出っぱる）
  // カルマは、鉄球を外した素手の時だけ（karmaSude）。公式の手は球をつかむ丸い形で、ひらけない。手首の黒い布と金具は前腕に付け直す
  //   nozoku=元の手に重なっている2枚目（爪と指先の色ちがい）。残すと、あとで写した手に合わさって、かけらになって浮く。腕の長さと手首の骨の場所は、先に ude-soroe.js が直す
  karmaSude: {kara: 'oto', nozoku: /^Continuous_bending_wrists_2$/, moto: /warm porcelain/i, buhin: /^Continuous_bending_wrists_1$/, ookisa: .95, subomu: [.9, .35], tekubi: {cm: 21, hajime: .7, te: 2.6, saki: 3.2, r: [3.1, 2.9, 2.7], kakato: [1.2, .7, .6], kote: /^(Continuous_bending_wrists|Karma_WristCuffs)$/}},
  shion: {kara: 'oto', moto: /warm porcelain/i, buhin: /^Shion_ContinuousWrist/, ookisa: .9, subomu: [.9, .35], tekubi: {cm: 22.6, hajime: .7, te: 2.6, saki: 3.2, r: [3.1, 2.9, 2.7], kakato: [1.2, .7, .6], kote: /^Shion_FittedCuff/}},
  atoza: {kara: 'oto', moto: /warm porcelain/i, buhin: /^Atoza_Hands$/, ookisa: 1.05, subomu: [.9, .35], tekubi: {cm: 20.3, hajime: .6, te: 2.8, saki: 3.4, r: [3.5, 3.3, 3], kakato: [1.4, .7, .6], kote: /^Atoza_(ArmsSkin|WristBridge)/}}};
const na = b => b.name.replace(/^mixamorig\d*[_:]?/i, ''), heikin = (c, L) => { const a = [0, 0, 0], n = L ? L.length : c.count; for (let t = 0; t < n; t++) { const i = L ? L[t] : t; [c.getX(i), c.getY(i), c.getZ(i)].forEach((v, k) => (a[k] += v / n)); } return a; };
const teDake = (s, re) => { let r = null, n = 0; s.traverse(o => { if (!o.isSkinnedMesh || !re.test(o.material.name)) return; const S = o.skeleton, G = o.geometry.attributes, H = new Set(['LeftHand', 'RightHand'].map(k => S.bones.findIndex(b => na(b) === k))); let c = 0; for (let j = 0; j < G.position.count; j++) if (H.has(G.skinIndex.getComponent(j, 0)) && G.skinWeight.getComponent(j, 0) > .6) c++; if (c / G.position.count > .5 && c > n) { n = c; r = o; } }); return r; };
// 掌の手首の側をすぼめて、腕や布の中へしまう。g=於兎の手（掌は点がいちばん多く、手首の骨にも付いているかたまり）
function subomeru([hoso, made], p, G, B, saki) {
  const V = j => new Vector3(p[j * 3], p[j * 3 + 1], p[j * 3 + 2]), n = G.position.count;
  for (const s of ['Left', 'Right']) { const L = []; let hiji = new Vector3(), te = new Vector3(), wh = 0, wt = 0;
    for (let j = 0; j < n; j++) { const w = [0, 0]; for (let t = 0; t < 4; t++) { const b = na(B[G.skinIndex.getComponent(j, t)]); if (b === s + 'ForeArm') w[0] += G.skinWeight.getComponent(j, t); if (b === s + 'Hand') w[1] += G.skinWeight.getComponent(j, t); } if (w[0] + w[1] < .5) continue; L.push(j); hiji.addScaledVector(V(j), w[0]); wh += w[0]; te.addScaledVector(V(j), w[1]); wt += w[1]; }
    const o = hiji.divideScalar(wh), d = te.divideScalar(wt).sub(o).normalize(), T = L.map(j => V(j).sub(o).dot(d)), lo = Math.min(...T), haba = (Math.max(...T) - lo) * made; // o=手首の端のまん中、d=指先のほう
    if (saki) { const z = saki[s].clone().sub(o); z.addScaledVector(d, -z.dot(d)); for (let j = 0; j < n; j++) { let w = 0; for (let t = 0; t < 4; t++) if (na(B[G.skinIndex.getComponent(j, t)]).startsWith(s)) w += G.skinWeight.getComponent(j, t); if (w > .5) V(j).add(z).toArray(p, j * 3); } o.add(z); } // 手ごと、腕の端のまん中へ寄せる
    L.forEach((j, i) => { const u = Math.min(1, (T[i] - lo) / haba), f = hoso + (1 - hoso) * u * u * (3 - 2 * u), v = V(j).sub(o), t = v.dot(d); v.addScaledVector(d, -t).multiplyScalar(f).addScaledVector(d, t).add(o).toArray(p, j * 3); }); }
}
// 部品を、手のかたまり（手と指の骨だけに付いた物）と、腕のかたまりに分ける。同じ場所の点はつながっているとみる
function wakeru(o) {
  const G = o.geometry.attributes, I = o.geometry.index.array, B = o.skeleton.bones, n = G.position.count, K = Array.from({length: n}, (_, j) => [0, 1, 2].map(t => G.position.getComponent(j, t).toFixed(4)).join()), oya = new Map(K.map(k => [k, k])), f = k => { while (oya.get(k) !== k) k = oya.get(k); return k; };
  for (let t = 0; t < I.length; t += 3) { const a = f(K[I[t]]); oya.set(f(K[I[t + 1]]), a); oya.set(f(K[I[t + 2]]), a); }
  const W = j => { let w = 0; for (let t = 0; t < 4; t++) if (/^(Left|Right)Hand/.test(na(B[G.skinIndex.getComponent(j, t)]))) w += G.skinWeight.getComponent(j, t); return w; }, g = new Map(); for (let j = 0; j < n; j++) { const r = f(K[j]), e = g.get(r) || {L: [], w: 1}; e.L.push(j); e.w = Math.min(e.w, W(j)); g.set(r, e); }
  const r = {te: [], ude: []}; for (const e of g.values()) r[e.w > .9 ? 'te' : 'ude'].push(...e.L); return r;
}
export function teUtsusu(k, saki, moto) {
  if (k.yose) honeYose(k.yose, saki);
  if (k.nozoku) { const L = []; saki.scene.traverse(o => { if (o.isSkinnedMesh && k.nozoku.test(o.name)) L.push(o); }); if (!L.length) throw Error('外す部品が見つからない'); L.forEach(o => o.removeFromParent()); }
  const A = []; if (k.buhin) saki.scene.traverse(o => { if (o.isSkinnedMesh && k.buhin.test(o.name)) A.push(o); }); const a = k.buhin ? A[0] : teDake(saki.scene, k.saki); const b = teDake(moto.scene, k.moto); if (!a || !b) throw Error('手の部品が見つからない');
  const Sa = a.skeleton, Sb = b.skeleton, g = b.geometry, n = g.attributes.position.count, ia = Sb.bones.map(x => Sa.bones.findIndex(y => na(y) === na(x)));
  const M = Object.fromEntries(['LeftHand', 'RightHand'].map(h => { const i = Sa.bones.findIndex(x => na(x) === h), j = Sb.bones.findIndex(x => na(x) === h); return [h[0], new Matrix4().multiplyMatrices(Sa.boneInverses[i], a.bindMatrix).invert().multiply(new Matrix4().makeScale(k.ookisa, k.ookisa, k.ookisa)).multiply(Sb.boneInverses[j]).multiply(b.bindMatrix)]; }));
  const p = new Float32Array(n * 3), q = new Float32Array(n * 3), c = new Float32Array(n * 3), si = new Uint16Array(n * 4), sw = new Float32Array(n * 4), v = new Vector3(), G = g.attributes, U = k.buhin ? wakeru(a) : null, ca = heikin(a.geometry.attributes.color, U?.te), cb = heikin(G.color);
  for (let j = 0; j < n; j++) {
    let m = 0; for (let t = 1; t < 4; t++) if (G.skinWeight.getComponent(j, t) > G.skinWeight.getComponent(j, m)) m = t; const T = M[na(Sb.bones[G.skinIndex.getComponent(j, m)])[0]];
    v.fromBufferAttribute(G.position, j).applyMatrix4(T).toArray(p, j * 3); v.fromBufferAttribute(G.normal, j).transformDirection(T).toArray(q, j * 3);
    [G.color.getX(j), G.color.getY(j), G.color.getZ(j)].forEach((x, t) => (c[j * 3 + t] = Math.min(1, x / cb[t] * ca[t])));
    for (let t = 0; t < 4; t++) { si[j * 4 + t] = Math.max(0, ia[G.skinIndex.getComponent(j, t)]); sw[j * 4 + t] = G.skinWeight.getComponent(j, t); }
  }
  if (k.subomu) subomeru(k.subomu, p, G, Sb.bones, k.tekubi ? Object.fromEntries(['Left', 'Right'].map(s => [s, new Vector3().setFromMatrixPosition(new Matrix4().multiplyMatrices(Sa.boneInverses[Sa.bones.findIndex(b => na(b) === s + 'Hand')], a.bindMatrix).invert())])) : null);
  if (k.buhin) { const saisho = new Map(); for (let j = 0; j < n; j++) { const key = [0, 1, 2].map(t => G.position.getComponent(j, t).toFixed(4)).join(), i = saisho.get(key) ?? (saisho.set(key, j), j); if (i !== j) p.copyWithin(j * 3, i * 3, i * 3 + 3); } } // もとが同じ場所の点は、移したあともぴったり同じ場所に（ずれると、指のつなぎ目が切れて指が見つからない）
  const o = new BufferGeometry(), ude = k.ude && !k.tekubi ? U.ude : [], ban = new Map(ude.map((j, i) => [j, n + i])), A0 = a.geometry.attributes; // 腕のかたまりは、もとの点のまま後ろへ足す
  for (const [f, A, z] of [['position', p, 3], ['normal', q, 3], ['color', c, 3], ['skinIndex', si, 4], ['skinWeight', sw, 4]]) { const R = new A.constructor((n + ude.length) * z); R.set(A); ude.forEach((j, i) => { for (let t = 0; t < z; t++) R[(n + i) * z + t] = A0[f].getComponent(j, t); }); o.setAttribute(f, new BufferAttribute(R, z)); }
  o.setIndex([...g.index.array, ...Array.from(a.geometry.index.array).filter(j => ban.has(j)).map(j => ban.get(j))]); a.geometry = o; a.updateMorphTargets(); if (k.tekkou) tekkou(k, saki, a); if (k.tekubi) { let o = k.ude ? A[1] : null; if (!o) { o = new SkinnedMesh(a.geometry, a.material); a.parent.add(o); } tekubiTsukuru(k.tekubi, a, o, ca); if (k.tekubi.kote) saki.scene.traverse(o => { if (o.isSkinnedMesh && k.tekubi.kote.test(o.name)) maeudeNi(o); }); }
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

// 手首の骨を、腕の形のまん中へ移す。形はそのまま、回る中心だけが変わる。動きの「骨の場所」の列も、新しい場所にそろえる
export function honeYose(k, gltf) {
  const H = {}, S = new Set(); gltf.scene.traverse(o => { if (o.isBone) H[na(o)] ??= o; if (o.isSkinnedMesh) S.add(o.skeleton); });
  const bind = b => { for (const s of S) { const i = s.bones.indexOf(b); if (i >= 0) return s.boneInverses[i].clone().invert(); } return null; }, sumi = new Set(), oku = (b, M) => { for (const s of S) { const i = s.bones.indexOf(b); if (i >= 0 && !sumi.has(s.boneInverses[i])) { s.boneInverses[i].copy(M).invert(); sumi.add(s.boneInverses[i]); } } }, P = M => new Vector3().setFromMatrixPosition(M), kaeta = new Map();
  for (const g of ['Left', 'Right']) { const F = H[g + 'ForeArm'], T = H[g + 'Hand'], f = bind(F), t = bind(T), L = P(t).applyMatrix4(f.clone().invert()).length(), ko = T.children.filter(b => b.isBone).map(b => [b, bind(b)]), [e, w] = k[g].map(v => new Vector3(...v).multiplyScalar(L).applyMatrix4(f));
    F.userData.jiku = e.applyMatrix4(f.clone().invert()).toArray(); t.setPosition(w); oku(T, t); kaeta.set(T, w.clone().applyMatrix4(f.clone().invert())); for (const [b, m] of ko) if (m) kaeta.set(b, P(m).applyMatrix4(t.clone().invert())); }
  for (const [b, p] of kaeta) { b.position.copy(p); for (const c of gltf.animations) for (const r of c.tracks) if (r.name === b.name + '.position') for (let i = 0; i < r.values.length; i += 3) p.toArray(r.values, i); } gltf.scene.updateMatrixWorld(true);
}
// 手首の筒。輪ごとに補助の骨を一つ持ち、前腕の軸から掌の軸へ、なめらかに曲がった線の上へ毎回置く。輪は丸いので、手をひねっても細らない
class Wa extends Bone { // 前腕の子。手の骨の、前腕から見た場所と向きだけで決まる
  oku() { const {T, u, k, d, E} = this.waza, L = T.position, y = L.clone().sub(E).normalize(), x = d.clone().applyQuaternion(T.quaternion), a = L.clone().addScaledVector(y, -k.te * u), b = L.clone().addScaledVector(x, k.saki * u), s = this.waza.s;
    if (s < 0) { this.position.copy(E).lerp(a, 1 + s); this.quaternion.setFromUnitVectors(UE, y); return; }
    this.position.copy(a).multiplyScalar((1 - s) ** 2).addScaledVector(L, 2 * s * (1 - s)).addScaledVector(b, s * s); this.quaternion.setFromUnitVectors(UE, L.clone().sub(a).multiplyScalar(1 - s).addScaledVector(b.sub(L), s).normalize()); }
  updateMatrixWorld(f) { this.oku(); super.updateMatrixWorld(f); }
  updateWorldMatrix(p, c) { this.oku(); super.updateWorldMatrix(p, c); }
}
const UE = new Vector3(0, 1, 0);
// 同じ場所の点はつながっているとみて、かたまりに分ける
function mure(g) { const P = g.attributes.position, I = g.index.array, K = Array.from({length: P.count}, (_, j) => [0, 1, 2].map(t => P.getComponent(j, t).toFixed(4)).join()), oya = new Map(K.map(k => [k, k])), f = k => { while (oya.get(k) !== k) k = oya.get(k); return k; }; for (let t = 0; t < I.length; t += 3) { const a = f(K[I[t]]); oya.set(f(K[I[t + 1]]), a); oya.set(f(K[I[t + 2]]), a); } const M = new Map(); K.forEach((k, j) => { const r = f(k); if (!M.has(r)) M.set(r, []); M.get(r).push(j); }); return [...M.values()]; }
function tekubiTsukuru(k, te, o, iro) {
  const G = te.geometry.attributes, B = te.skeleton.bones, n = G.position.count, N = 24, katamari = mure(te.geometry), p = [], q = [], c = [], si = [], sw = [], I = [], hone = [], ss = x => x * x * (3 - 2 * x);
  for (const g of ['Left', 'Right']) { const F = B.find(b => na(b) === g + 'ForeArm'), T = B.find(b => na(b) === g + 'Hand'), it = B.indexOf(T), f = B.indexOf(F), m = new Matrix4().multiplyMatrices(te.skeleton.boneInverses[it], te.bindMatrix), d = new Vector3(); let w = 0;
    const omo = (j, x) => { let a = 0; for (let t = 0; t < 4; t++) if (G.skinIndex.getComponent(j, t) === x) a += G.skinWeight.getComponent(j, t); return a; }, hira = katamari.filter(A => A.some(j => omo(j, f) > .4)).flat(); // 掌=前腕の骨にも付いているかたまり
    for (const j of hira) { d.addScaledVector(new Vector3().fromBufferAttribute(G.position, j).applyMatrix4(m), 1); w++; (te.userData.tenohira ??= new Set()).add(j); G.skinIndex.setXYZW(j, it, 0, 0, 0); G.skinWeight.setXYZW(j, 1, 0, 0, 0); } // 掌は手の骨だけに付ける（前腕にも付いていて、曲げると端がとげになって出た）
    if (k.sukui) { const c = d.clone().divideScalar(w), x = new Vector3(...k.sukui[g]).normalize(), z = x.multiplyScalar(c.dot(x)).sub(c).multiplyScalar(k.sukui.yoru), mi = m.clone().invert(), v = new Vector3(), te0 = new Set(B.map((b, i) => na(b).startsWith(g + 'Hand') ? i : -1)); for (let j = 0; j < n; j++) if (te0.has(G.skinIndex.getX(j)) || omo(j, it) > .5) { v.fromBufferAttribute(G.position, j).applyMatrix4(m).add(z).applyMatrix4(mi); G.position.setXYZ(j, v.x, v.y, v.z); } d.addScaledVector(z, w); }
    d.divideScalar(w).normalize(); const E0 = new Vector3(...(F.userData.jiku ?? [0, 0, 0])), L = T.position.distanceTo(E0), u = L / k.cm, S = [];
    { const mi = m.clone().invert(), v = new Vector3(), E = hira.filter(j => omo(j, it) > .5).map(j => { const q = new Vector3().fromBufferAttribute(G.position, j).applyMatrix4(m), t = q.dot(d); return {j, t, r: q.addScaledVector(d, -t)}; }), lo = Math.min(...E.map(e => e.t)), hi = Math.max(...E.map(e => e.t)), [saki, hoso, made] = k.kakato, t1 = lo + (hi - lo) * made, sita = E.filter(e => e.t < t1), c = sita.reduce((a, e) => a.add(e.r), new Vector3()).divideScalar(sita.length); // 掌の付け根: 手首より後ろへ出ている分を縮め、丸く閉じる（曲げたとき、かかとのように出っぱる）
      for (const e of E) if (e.t < t1) { const x = (e.t - lo) / (t1 - lo), y = -saki * u, f = hoso + (1 - hoso) * Math.sqrt(1 - (1 - x) ** 2); v.copy(d).multiplyScalar(y + (t1 - y) * x).addScaledVector(e.r.sub(c), f).addScaledVector(c, x * x).applyMatrix4(mi); G.position.setXYZ(e.j, v.x, v.y, v.z); } } const s0 = -(1 - k.hajime * L / (L - k.te * u)); for (let i = 0; i < 5; i++) S.push(s0 * (1 - i / 5)); for (let i = 0; i <= 12; i++) S.push(i / 12);
    S.forEach((s, i) => { const b = new Wa(); b.name = 'tekubi_' + g + 'ForeArm' + i; b.waza = {T, u, k, d, s, E: E0}; F.add(b); const z = hone.push(b) - 1, r = (s < 0 ? k.r[0] : s < .5 ? k.r[0] + (k.r[1] - k.r[0]) * ss(s * 2) : k.r[1] + (k.r[2] - k.r[1]) * ss(s * 2 - 1)) * u; for (let t = 0; t < N; t++) { const a = t / N * Math.PI * 2; p.push(Math.cos(a) * r, 0, Math.sin(a) * r); q.push(Math.cos(a), 0, Math.sin(a)); c.push(...iro); si.push(z, 0, 0, 0); sw.push(1, 0, 0, 0); if (i) { const x = z * N + t, y = z * N + (t + 1) % N; I.push(x - N, x, y, x - N, y, y - N); } } }); }
  const e = new BufferGeometry(); for (const [f, A, z] of [['position', new Float32Array(p), 3], ['normal', new Float32Array(q), 3], ['color', new Float32Array(c), 3], ['skinIndex', new Uint16Array(si), 4], ['skinWeight', new Float32Array(sw), 4]]) e.setAttribute(f, new BufferAttribute(A, z)); e.setIndex(I); o.geometry = e; o.name = 'Tekubi'; o.updateMorphTargets(); o.frustumCulled = false; o.bind(new Skeleton(hone, hone.map(() => new Matrix4())), new Matrix4());
}
