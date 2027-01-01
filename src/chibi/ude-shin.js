// SHIGUSA の studio/ude-shin.js の写し（scripts/utsusu-shigusa.mjs）。ここは直さない
// 曲がった姿で作られている腕を、読み込んだ直後にまっすぐへほどいて、骨の線の上へ乗せる。GLB は変えない。
// 柴の公式の袖は、ひじの手前（x=.25 あたり）から前へ約25°曲がった形で、ひじから先が骨から 7〜8cm 前にある（右は手首で後ろへ 4cm もどるS字）。
// ほかの御霊は、腕の形のまん中が骨の線に乗っている。骨をまっすぐにしても形は曲がったまま見えるので、動きの側では直らなかった（12-30）
//   sode=中心線を測る袖、issho=同じ線でほどく物（袖口の裏）、hajime=ほどき始めの x（ここまでは肩の形のまま）、hiji=ひじで混ぜる幅
import {Matrix4, Vector3 as V, MathUtils} from 'three';
const {smoothstep: ss, lerp, clamp} = MathUtils, na = b => b.name.replace(/^mixamorig\d*[_:]?/i, '');
export const UDE_SHIN = {shiba: {sode: /^Shiba_Arms(_\d)?$/, issho: /^Shiba_(ArmsSkin|SleeveHems)/, hajime: [.205, .265], guchi: .04, hiji: .075}};
export function udeShin(k, g) {
  const M = []; g.scene.traverse(o => { if (o.isSkinnedMesh) M.push(o); });
  const sode = M.filter(o => k.sode.test(o.name)), issho = M.filter(o => k.issho.test(o.name)), info = {};
  if (!sode.length) throw Error('袖が見つからない');
  for (const [s, e] of [['Left', 1], ['Right', -1]]) {
    const hone = o => n => { const i = o.skeleton.bones.findIndex(b => na(b) === s + n); return i < 0 ? null : new V().setFromMatrixPosition(new Matrix4().multiplyMatrices(o.skeleton.boneInverses[i], o.bindMatrix).invert()); };
    const o0 = sode.find(o => { const p = o.geometry.attributes.position; let c = 0; for (let j = 0; j < p.count; j++) c += Math.sign(p.getX(j) * e); return c > 0; }); if (!o0) throw Error(s + 'の袖が見つからない');
    const [A, F, H] = ['Arm', 'ForeArm', 'Hand'].map(hone(o0)), sen = x => { const [a, b] = x < F.x * e ? [A, F] : [F, H], t = (x - a.x * e) / ((b.x - a.x) * e); return a.clone().lerp(b, t); }; // 骨の線
    // 中心線: x ごとの輪切りの、上下・前後のまん中
    const P = o0.geometry.attributes.position, I = o0.geometry.index.array, T = Array.from({length: P.count}, (_, j) => new V().fromBufferAttribute(P, j)), x0 = k.hajime[0], dx = .01, C = [], owari = Math.max(...T.map(v => v.x * e)) - k.guchi; // 袖口の縁は斜めなので、手前まで測って先は同じ向きにのばす
    for (let x = x0 - .02; x < owari; x += dx) { const lo = new V(9, 9, 9), hi = new V(-9, -9, -9); let n = 0;
      for (let i = 0; i < I.length; i += 3) for (let q = 0; q < 3; q++) { const a = T[I[i + q]], b = T[I[i + (q + 1) % 3]], u = a.x * e - x, w = b.x * e - x; if (u * w >= 0) continue; const c = a.clone().lerp(b, u / (u - w)); lo.min(c); hi.max(c); n++; }
      if (n < 6) throw Error(s + 'の袖の輪が切れない ' + x); const c = lo.add(hi).multiplyScalar(.5); c.x = x * e; C.push(c); }
    for (let t = 0; t < 4; t++) { const D = C.map(c => c.clone()); for (let i = 1; i < C.length - 1; i++) C[i].copy(D[i - 1]).add(D[i + 1]).multiplyScalar(.25).addScaledVector(D[i], .5); }
    { const n = C.length, d = C[n - 1].clone().sub(C[n - 6]).multiplyScalar(.2); for (let i = 1; i < 9; i++) C.push(C[n - 1].clone().addScaledVector(d, i)); }
    const muki = i => C[Math.min(i + 1, C.length - 1)].clone().sub(C[Math.max(i - 1, 0)]).normalize(), S = [0]; for (let i = 1; i < C.length; i++) S.push(S[i - 1] + C[i].distanceTo(C[i - 1]));
    const waku = t => { const y = new V(0, 1, 0).addScaledVector(t, -t.y).normalize(); return [t, y, t.clone().cross(y)]; }, xa = C[0].x * e;
    // ほどいた先: 長さはそのまま、向きは骨の線
    const saki = l => { const x = xa + l, m = ss(x, k.hajime[0], k.hajime[1] + .05), p = C[0].clone(); p.x = x * e; const b = sen(x); p.y = lerp(C[0].y, b.y, m); p.z = lerp(C[0].z, b.z, m); return p; };
    let ugoita = 0; const zure0 = Math.max(...C.map(c => Math.hypot(c.z - sen(c.x * e).z)));
    for (const o of [o0, ...issho]) { const G = o.geometry.attributes, B = o.skeleton.bones, ia = B.findIndex(b => na(b) === s + 'Arm'), iF = B.findIndex(b => na(b) === s + 'ForeArm'), v = new V(), nn = new V();
      for (let j = 0; j < G.position.count; j++) { v.fromBufferAttribute(G.position, j); if (v.x * e < k.hajime[0]) continue;
        let best = 0, d = 9; for (let i = 0; i < C.length; i++) { const q = Math.abs(v.clone().sub(C[i]).dot(muki(i))); const r = q + .15 * v.distanceTo(C[i]); if (r < d) { d = r; best = i; } }
        const t = muki(best), r = v.clone().sub(C[best]), h = r.dot(t), l = S[best] + h, w0 = waku(t), p = saki(l), w1 = waku(saki(l + .005).sub(saki(l - .005)).normalize()), g1 = ss(v.x * e, ...k.hajime);
        const to = p.addScaledVector(w1[1], r.dot(w0[1])).addScaledVector(w1[2], r.dot(w0[2])); nn.fromBufferAttribute(G.normal, j); const n1 = new V().addScaledVector(w1[0], nn.dot(w0[0])).addScaledVector(w1[1], nn.dot(w0[1])).addScaledVector(w1[2], nn.dot(w0[2]));
        v.lerp(to, g1); nn.lerp(n1, g1).normalize(); G.position.setXYZ(j, v.x, v.y, v.z); G.normal.setXYZ(j, nn.x, nn.y, nn.z); ugoita++;
        // 重み: 肩と胴の分は残し、二の腕と前腕は、ひじをまん中になめらかに分ける
        const W = new Map(); for (let c = 0; c < 4; c++) { const w = G.skinWeight.getComponent(j, c); if (w > 0) W.set(G.skinIndex.getComponent(j, c), (W.get(G.skinIndex.getComponent(j, c)) || 0) + w); }
        const ude = (W.get(ia) || 0) + (W.get(iF) || 0), f = ss(v.x * e, F.x * e - k.hiji, F.x * e + k.hiji); if (ude <= 0) continue; W.set(ia, ude * (1 - f)); W.set(iF, ude * f);
        const L = [...W].filter(q => q[1] > 1e-4).sort((a, b) => b[1] - a[1]).slice(0, 4), sum = L.reduce((a, b) => a + b[1], 0); for (let c = 0; c < 4; c++) { G.skinIndex.setComponent(j, c, L[c]?.[0] ?? 0); G.skinWeight.setComponent(j, c, L[c] ? L[c][1] / sum : 0); } }
      for (const n of ['position', 'normal', 'skinIndex', 'skinWeight']) G[n].needsUpdate = true; o.geometry.computeBoundingBox(); o.geometry.computeBoundingSphere(); }
    info[s] = {ugoita, zure: +(zure0 * 100).toFixed(1), nagasa: +(S.at(-1) * 100).toFixed(1)};
  }
  return info;
}
