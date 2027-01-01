// SHIGUSA の studio/ude-soroe.js の写し（scripts/utsusu-shigusa.mjs）。ここは直さない
// カルマの両腕を、ほかの御霊と同じ割合の長さにそろえる（2026-12-30 オーナー「他のキャラの長さに合わせようか」）。
// 肩の高さに対する腕の長さ: ほかの御霊 0.39〜0.51、カルマは左前腕を直したあとでも 0.70 で、下げた手がひざの下まで届いていた。
// 読み込んだ直後の写しだけを変える（GLB は変えない）。太さはそのまま、骨の軸に沿って縮める
//   yose=手首の骨を籠手の先のまん中へ（右だけ約2cm。左は元のまま）。縮める前の場所で書く
//   naga=[上腕, 前腕] の長さ（cm）、kote=手の骨に付いている手首の布と金具（先に前腕へ付け直す。あとだと、縮める前の場所へ飛ぶ）
import {Bone, BufferAttribute, BufferGeometry, MathUtils, Matrix3, Matrix4, Quaternion, Skeleton, Vector3} from 'three';
export const UDE_SOROE = {karma: {naga: [21.5, 21], yose: {Left: [[0, 0, 0], [.897, -.415, -.154]], Right: [[0, 0, 0], [.945, .245, .246]]}, kote: /^(Continuous_bending_wrists|Karma_WristCuffs)$/}};
const na = b => b.name.replace(/^mixamorig\d*[_:]?/i, '');
export function maeudeNi(o) { const B = o.skeleton.bones, G = o.geometry.attributes, ut = new Map(['Left', 'Right'].map(g => [B.findIndex(b => na(b) === g + 'Hand'), B.findIndex(b => na(b) === g + 'ForeArm')])); for (let j = 0; j < G.position.count; j++) for (let t = 0; t < 4; t++) { const f = ut.get(G.skinIndex.getComponent(j, t)); if (f >= 0) G.skinIndex.setComponent(j, t, f); } } // 手の骨に付いた分を、前腕へ移す
export function udeKoteSaki(k, gltf) { gltf.scene.traverse(o => { if (o.isSkinnedMesh && k.kote.test(o.name)) maeudeNi(o); }); }
export function udeSoroe(k, gltf) {
  const s = gltf.scene, H = {}, mesh = [], P = b => b.getWorldPosition(new Vector3()); s.traverse(o => { if (o.isBone) H[na(o)] ??= o; if (o.isSkinnedMesh) mesh.push(o); }); s.updateMatrixWorld(true);
  const Z = []; for (const g of ['Left', 'Right']) [['Arm', 'ForeArm'], ['ForeArm', 'Hand']].forEach(([a, b], i) => { const A = H[g + a], B = H[g + b], f = k.naga[i] / 100 / P(A).distanceTo(P(B)); Z.push({A, B, f, jiku: B.position.clone().normalize()}); });
  for (const o of mesh) { // 点ごとに、付いている骨それぞれの分だけ、軸に沿って縮める。混ざった点も、割合どおりに寄る
    const G = o.geometry.attributes, S = o.skeleton, L = Z.map(z => ({...z, i: S.bones.indexOf(z.A)})).filter(z => z.i >= 0).map(z => { const M = new Matrix4().multiplyMatrices(S.boneInverses[z.i], o.bindMatrix); const W = M.clone().invert(); return {...z, M, W, R: new Matrix3().setFromMatrix4(W)}; }), v = new Vector3(), d = new Vector3(), n = new Vector3(); if (!L.length) continue; const moto = G.position.clone(); let kaeta = 0;
    for (let j = 0; j < G.position.count; j++) { d.set(0, 0, 0); let q = null; for (const z of L) { let w = 0; for (let c = 0; c < 4; c++) if (G.skinIndex.getComponent(j, c) === z.i) w += G.skinWeight.getComponent(j, c); if (!w) continue; const t = Math.max(0, v.fromBufferAttribute(moto, j).applyMatrix4(z.M).dot(z.jiku)); if (!t) continue; d.add(v.copy(z.jiku).multiplyScalar(-w * (1 - z.f) * t).applyMatrix3(z.R)); if (w > .5) q = z; }
      if (!d.lengthSq()) continue; kaeta++; G.position.setXYZ(j, moto.getX(j) + d.x, moto.getY(j) + d.y, moto.getZ(j) + d.z); if (q) { n.fromBufferAttribute(G.normal, j).transformDirection(q.M); n.addScaledVector(q.jiku, n.dot(q.jiku) * (1 / q.f - 1)).transformDirection(q.W); G.normal.setXYZ(j, n.x, n.y, n.z); } }
    if (kaeta) { G.position.needsUpdate = G.normal.needsUpdate = true; o.geometry.computeBoundingSphere(); o.geometry.computeBoundingBox(); } }
  for (const {B, f} of Z) { B.position.multiplyScalar(f); for (const c of gltf.animations) for (const t of c.tracks) if (t.name === B.name + '.position') t.values = t.values.map(v => v * f); }
  s.updateMatrixWorld(true); return Z.map(z => +z.f.toFixed(3));
}
// 腕の皮を、肩からひじ、籠手の中まで続く一本のなめらかな筒に作り直す（12-30 オーナー「下ろした時、ひじのあたりが凹んでいる」）。
// 公式の皮は、鉄球を抱える曲がった姿で作られていて、伸ばすと、ひじで太さが 8→11→5.5cm と急に変わり、折れて見えた
//   futosa=[肩からの長さ cm, 半径 cm] の表（21 前後がひじ、終わりは籠手の中）。まん中の骨は、ひじの曲がりの半分だけ回る（曲げてもやせない）
export const UDE_KAWA = {karma: {Left: /Arms_4$/, Right: /Arms_5$/, futosa: [[-3, .2], [-2, 2.7], [0, 4.3], [2, 5.05], [4, 5.3], [8, 5.2], [12, 4.75], [16, 4.4], [21, 4.15], [25, 3.9], [28, 3.6], [31, 3.2]], haba: 4.5}};
class Hiji extends Bone { // 上腕の子。ひじの場所で、上腕と前腕のちょうど間を向く
  oku() { const {F, qA, qF} = this.waza; this.position.copy(F.position); this.quaternion.copy(qA).slerp(TMP.copy(F.quaternion).multiply(qF), .5); }
  updateMatrixWorld(f) { this.oku(); super.updateMatrixWorld(f); }
  updateWorldMatrix(p, c) { this.oku(); super.updateWorldMatrix(p, c); }
}
const TMP = new Quaternion();
export function udeKawa(k, gltf) {
  const s = gltf.scene, H = {}, Y = new Vector3(0, 1, 0), ss = MathUtils.smoothstep; s.traverse(o => { if (o.isBone) H[na(o)] ??= o; }); s.updateMatrixWorld(true);
  for (const g of ['Left', 'Right']) {
    let o = null; s.traverse(x => { if (x.isSkinnedMesh && k[g].test(x.name)) o = x; }); if (!o) throw Error(g + 'の腕の皮が見つからない');
    const A = H[g + 'Arm'], F = H[g + 'ForeArm'], T = H[g + 'Hand'], R = b => b.getWorldQuaternion(new Quaternion()), P = b => b.getWorldPosition(new Vector3()), L = F.position.length(), u = L / (P(A).distanceTo(P(F)) * 100);
    const jA = F.position.clone().normalize(), jF = T.position.clone().normalize(), qA = new Quaternion().setFromUnitVectors(Y, jA), S = new Quaternion().setFromUnitVectors(jA.clone().applyQuaternion(R(A)), jF.clone().applyQuaternion(R(F))), qF = R(F).invert().multiply(S).multiply(R(A)).multiply(qA);
    const M = new Hiji(); M.name = 'hiji_' + g; M.waza = {F, qA, qF}; A.add(M);
    const kesu = new Matrix4().makeTranslation(0, -L, 0), inv = [new Matrix4().makeRotationFromQuaternion(qA), kesu, new Matrix4().makeRotationFromQuaternion(qF).multiply(kesu)];
    const B = k.futosa, r = t => { let i = 0; while (i < B.length - 2 && t > B[i + 1][0]) i++; const p = j => B[Math.max(0, Math.min(B.length - 1, j))], [a, b, c, d] = [p(i - 1), p(i), p(i + 1), p(i + 2)], x = Math.max(0, Math.min(1, (t - b[0]) / (c[0] - b[0]))), h = c[0] - b[0], m0 = a === b ? (c[1] - b[1]) : (c[1] - a[1]) / (c[0] - a[0]) * h, m1 = d === c ? (c[1] - b[1]) : (d[1] - b[1]) / (d[0] - b[0]) * h; return (2 * x ** 3 - 3 * x * x + 1) * b[1] + (x ** 3 - 2 * x * x + x) * m0 + (-2 * x ** 3 + 3 * x * x) * c[1] + (x ** 3 - x * x) * m1; };
    const C = o.geometry.attributes.color, iro = [0, 1, 2].map(c => { const a = Array.from({length: C.count}, (_, j) => C.getComponent(j, c)).sort((x, y) => x - y); return a[a.length >> 1]; });
    const N = 32, p = [], q = [], c = [], si = [], sw = [], I = [], z0 = B[0][0], z1 = B[B.length - 1][0], n = Math.round((z1 - z0) / .5), Lc = L / u;
    for (let i = 0; i <= n; i++) { const t = z0 + (z1 - z0) * i / n, R0 = r(t), dr = (r(t + .05) - r(t - .05)) / .1, f = ss(t, Lc - k.haba, Lc + k.haba), w = f < .5 ? [1 - 2 * f, 2 * f, 0] : [0, 2 - 2 * f, 2 * f - 1]; for (let j = 0; j < N; j++) { const a = j / N * Math.PI * 2, v = new Vector3(Math.cos(a), -dr, Math.sin(a)).normalize(); p.push(Math.cos(a) * R0 * u, t * u, Math.sin(a) * R0 * u); q.push(v.x, v.y, v.z); c.push(...iro); si.push(0, 1, 2, 0); sw.push(...w, 0); if (i) { const x = i * N + j, y = i * N + (j + 1) % N; I.push(x - N, x, y, x - N, y, y - N); } } }
    const e = new BufferGeometry(); for (const [f, X, z] of [['position', new Float32Array(p), 3], ['normal', new Float32Array(q), 3], ['color', new Float32Array(c), 3], ['skinIndex', new Uint16Array(si), 4], ['skinWeight', new Float32Array(sw), 4]]) e.setAttribute(f, new BufferAttribute(X, z)); e.setIndex(I);
    o.geometry = e; o.name = 'Karma_UdeKawa_' + g; o.updateMorphTargets(); o.frustumCulled = false; o.bind(new Skeleton([A, M, F], inv), new Matrix4());
  }
  s.updateMatrixWorld(true);
}
// 髪をまん中へ: 公式のカルマは、髪だけがどの高さでもそろって約5cm 左に付いている（顔・首・胴はまん中）。立ち姿で、頭が左へ寄って見えた（12-30）
//   yoko=寄せる長さ cm（−が御霊の右）、mae=[前後 cm の始め, 終わり, 残す割合]: 顔の前の髪は、寄せる量を減らす（全部寄せると、分け目から額が突き出る）
export const KAMI_YOSE = {karma: {buhin: /Hair|RearRoots/, yoko: -4.7, mae: [2, 26, .2]}};
export function kamiYose(k, gltf) {
  let n = 0; gltf.scene.traverse(o => { if (!o.isSkinnedMesh || !k.buhin.test(o.name)) return; const G = o.geometry.attributes.position, v = new Vector3(), W = o.bindMatrix.clone().invert(); if (sumi.has(G)) return; sumi.add(G); for (let j = 0; j < G.count; j++) { v.fromBufferAttribute(G, j).applyMatrix4(o.bindMatrix); v.x += k.yoko / 100 * (1 - (1 - k.mae[2]) * MathUtils.smoothstep(v.z * 100, k.mae[0], k.mae[1])); v.applyMatrix4(W); G.setXYZ(j, v.x, v.y, v.z); } G.needsUpdate = true; o.geometry.computeBoundingBox(); o.geometry.computeBoundingSphere(); n++; });
  if (!n) throw Error('髪が見つからない'); return n;
}
const sumi = new WeakSet(); // 部品どうしで同じ点を使っている時に、二度寄せない
