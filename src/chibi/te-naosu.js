// SHIGUSA の studio/te-naosu.js の写し（scripts/utsusu-shigusa.mjs）。ここは直さない
// 公式の手の形そのものを、読み込んだあとに整える（元の GLB は変えない。ここから外せば元の形に戻る）
//   咲耶（20261218 版）: 人差し指がいちばん短くて掌に沈み、小指の側ほど前へ出て、掌が於兎の1.5倍厚い
//   数は、手の向きで測った [指先の方, 掌の側, 親指の側]（cm・4本の指の付け根のまん中から）。於兎の手の並びを、咲耶の大きさに合わせた物
import {Quaternion} from 'three';
export const TE_NAOSU = {sakuya: {
  yubi: {oya: [[-2.3, .3, 1.5], [3.4, -.9, 6.1]], hito: [[0, -.2, 2.5], [7.4, -.2, 3.1]], naka: [[.4, -.2, .9], [8.2, -.2, 1.2]], kusu: [[.4, -.2, -.7], [7.7, -.2, -.9]], ko: [[.2, -.2, -2.2], [6.4, -.1, -2.9]]},
  saki: .35,          // 指先のとがりを丸める（先の太さを足す割合。親指はもとから丸いので足さない）
  tenohira: .66,      // 掌のふくらみを薄くする
  tekubi: [-4.6, -.4]}}; // ここから手首の側は触らない／ここから先は全部効く
const smooth = (x, a, b) => { x = Math.min(1, Math.max(0, (x - a) / (b - a))); return x * x * (3 - 2 * x); };
// Y={指: {A: 頂点の番号, P: 手の骨から見た場所, a: 付け根, b: 先}}、x・y・z=手の向き（z は親指の側）、cm=手の骨の1cm、T=形→手の骨、te=手の骨だけに付いた掌の頂点
export function teNaosu(k, {geo, T, Y, te, x, y, z, cm}) {
  const {position: p, normal: n} = geo.attributes, V = x.constructor, Ti = T.clone().invert(), yo = ['hito', 'naka', 'kusu', 'ko'], O = yo.reduce((c, m) => c.add(Y[m].a), new V()).divideScalar(4), at = v => O.clone().addScaledVector(x, v[0] * cm).addScaledVector(y, v[1] * cm).addScaledVector(z, v[2] * cm);
  const kaku = (j, q, m) => { q.clone().applyMatrix4(Ti).toArray(p.array, j * 3); if (n && m) m.clone().transformDirection(Ti).toArray(n.array, j * 3); }, muki = j => n && new V().fromBufferAttribute(n, j).transformDirection(T);
  for (const [na, [a1, b1]] of Object.entries(k.yubi)) {
    const e = Y[na], A = at(a1), B = at(b1), d0 = e.b.clone().sub(e.a), l0 = d0.length(), d1 = B.clone().sub(A), l1 = d1.length(); d0.normalize(); d1.normalize(); const q = new Quaternion().setFromUnitVectors(d0, d1), nobi = l1 / l0;
    e.A.forEach((j, i) => { const r = e.P[i].clone().sub(e.a), t = r.dot(d0), u = t / l0, f = 1 + (na === 'oya' ? 0 : k.saki) * smooth(u, .7, 1); r.addScaledVector(d0, -t).multiplyScalar(f).applyQuaternion(q); e.P[i] = A.clone().addScaledVector(d1, t * nobi).add(r);
      const m = muki(j); if (m) { const s = m.dot(d0); m.addScaledVector(d0, -s).divideScalar(f).addScaledVector(d0, s / nobi).normalize().applyQuaternion(q); } kaku(j, e.P[i], m); });
    e.a = A; e.b = B;
  }
  for (const j of te) { const q = new V().fromBufferAttribute(p, j).applyMatrix4(T), r = q.clone().sub(O), h = r.dot(y), s = 1 + (k.tenohira - 1) * smooth(r.dot(x) / cm, ...k.tekubi); if (h <= 0 || s === 1) continue; const m = muki(j); if (m) { const c = m.dot(y); m.addScaledVector(y, c / s - c).normalize(); } kaku(j, q.addScaledVector(y, h * (s - 1)), m); }
  p.needsUpdate = true; if (n) n.needsUpdate = true;
}
