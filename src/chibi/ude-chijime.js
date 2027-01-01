// SHIGUSA の studio/ude-chijime.js の写し（scripts/utsusu-shigusa.mjs）。ここは直さない
// 公式の 2026-12-28 版のカルマは、左の前腕が右の1.47倍・ほかの御霊の約2倍長い（正典の絵は左右ほぼ同じ）。右と同じ長さにそろえる。
// 読み込んだ直後の写しだけを変える（GLB は変えない）。直すのは三つ: 前腕の形・手首の骨の場所・鉄球に添えている間の左腕（公式の動きすべて）
//   mawasu=鉄球に沿って左手を体の左側へ回す角度（度）。短くなると、球の正面の元の場所には届かない
//   hada・kote=肌と腕当ての部品。腕当てはひじの側を hosoku 倍に細くし、肌は腕当ての中心へ寄せて、口の太さの michiru 倍まで満たす。magari=ひじの前後この幅で、上腕と前腕の動きを混ぜる（公式は境目で硬く折れ、角が立つ）
import {AnimationMixer, Matrix4, Quaternion, QuaternionKeyframeTrack, Vector3, MathUtils} from 'three';
import {tama} from './ude.js';
import {MOTO} from './moto.js';
export const UDE_CHIJIME = {karma: {g: 'Left', mawasu: 42, hiji: [.35, -1, -.15], hada: /Arms_4$/, kote: /Arms_1$/, hosoku: .86, michiru: .9, magari: .055}};
const V = Vector3, Q = Quaternion, na = b => b.name.replace(/^mixamorig\d*[_:]?/i, '');
export function udeChijime(k, gltf) {
  const s = gltf.scene, H = {}, mesh = [], P = b => b.getWorldPosition(new V()), R = b => b.getWorldQuaternion(new Q()); s.traverse(o => { if (o.isBone) H[na(o)] ??= o; if (o.isMesh) mesh.push(o); }); s.updateMatrixWorld(true);
  const A = H[k.g + 'Arm'], F = H[k.g + 'ForeArm'], T = H[k.g + 'Hand'], hoka = k.g === 'Left' ? 'Right' : 'Left', f = P(H[hoka + 'ForeArm']).distanceTo(P(H[hoka + 'Hand'])) / P(F).distanceTo(P(T)), ball = tama({H, mesh});
  if (f > .97) return null; const mawasu = k.mawasu * Math.min(1, (1 - f) / .32); // 12-29 に差し替わった中身は .92 まで縮んでいる。球の上で手を回す角度は、縮める割合に合わせる（前の中身は .68）
  // 鉄球に添えた姿か: 公式の Idle の、手首と球の中心の近さを基準にする
  const mx = new AnimationMixer(s), tamaP = () => H.RightHand.localToWorld(ball.c.clone()), tataku = (c, t) => { mx.stopAllAction(); const a = mx.clipAction(c); a.play(); mx.setTime(t); s.updateMatrixWorld(true); };
  const moto = Object.values(H).map(b => [b, b.position.clone(), b.quaternion.clone(), b.scale.clone()]), modosu = () => { for (const [b, p, q, z] of moto) { b.position.copy(p); b.quaternion.copy(q); b.scale.copy(z); } s.updateMatrixWorld(true); };
  tataku(gltf.animations.find(c => c.name === 'Idle'), 0); const d0 = P(T).distanceTo(tamaP());
  const world = (b, q) => { b.quaternion.copy(R(b.parent).invert().multiply(q)); b.updateWorldMatrix(false, true); }, aim = (b, c, v) => world(b, new Q().setFromUnitVectors(P(c).sub(P(b)).normalize(), v).multiply(R(b)));
  // いまの姿（長い腕）を読んで、短い腕で球に添え直した3つの骨の向きを返す
  const toku = () => {
    const c = tamaP(), w0 = P(T), w = 1 - MathUtils.smoothstep(w0.distanceTo(c) / d0, 1.1, 1.5); if (w <= 0) return [A, F, T].map(b => b.quaternion.clone());
    const q0 = [A, F, T].map(b => b.quaternion.clone()), p0 = T.position.clone(), qT = R(T), jiku = new V(0, 1, 0), z = new Q().setFromAxisAngle(jiku, mawasu * Math.PI / 180), x = w0.sub(c).applyQuaternion(z);
    T.position.multiplyScalar(f); s.updateMatrixWorld(true);
    const sh = P(A), l1 = sh.distanceTo(P(F)), l2 = P(F).distanceTo(P(T)), v = c.add(x).sub(sh), L = MathUtils.clamp(v.length(), Math.abs(l1 - l2) + .01, (l1 + l2) * .985); info.todoku = Math.max(info.todoku || 0, v.length() / (l1 + l2)); v.normalize();
    const kos = MathUtils.clamp((l1 * l1 + L * L - l2 * l2) / (2 * l1 * L), -1, 1), p = new V(...k.hiji).normalize(); p.addScaledVector(v, -p.dot(v)).normalize();
    aim(A, F, v.clone().multiplyScalar(kos).addScaledVector(p, Math.sqrt(1 - kos * kos)).normalize()); aim(F, T, sh.clone().addScaledVector(v, L).sub(P(F)).normalize()); world(T, z.multiply(qT));
    const q1 = [A, F, T].map((b, i) => q0[i].clone().slerp(b.quaternion, w)); T.position.copy(p0); return q1;
  }, info = {f, d0};
  const atarashii = gltf.animations.map(c => {
    const tr = b => c.tracks.find(t => t.name === b.name + '.quaternion'), a = [A, F, T].map(tr); if (/^Weapon/.test(c.name) || a.some(t => !t)) return null;
    const n = Math.max(1, Math.round(c.duration * 30)), times = Array.from({length: n + 1}, (_, i) => c.duration * i / n), out = [[], [], []];
    for (const t of times) { tataku(c, Math.min(t, c.duration - 1e-4)); toku().forEach((q, i) => { const m = out[i].length; if (m && q.dot(new Q(...out[i].slice(m - 4))) < 0) q.set(-q.x, -q.y, -q.z, -q.w); out[i].push(...q.toArray()); }); [A, F, T].forEach((b, i) => b.quaternion.fromArray(out[i], out[i].length - 4)); }
    return [c, a, times, out];
  });
  mx.stopAllAction(); mx.uncacheRoot(s); modosu(); const tachi = toku();
  for (const x of atarashii) if (x) { const [c, a, times, out] = x; c.tracks = c.tracks.map(t => { const i = a.indexOf(t); return i < 0 ? t : new QuaternionKeyframeTrack(t.name, times, out[i]); }); }
  for (const c of gltf.animations) for (const t of c.tracks) if (t.name === T.name + '.position') { t.values = t.values.map(v => v * f); }
  modosu(); [A, F, T].forEach((b, i) => b.quaternion.copy(tachi[i]));
  // 形: 前腕に付いた点を、ひじから手首への軸に沿って縮める（太さは変えない）
  const jiku = T.position.clone().normalize(), v = new V(), sumi = new Set();
  for (const o of mesh) { if (!o.isSkinnedMesh) continue; const S = o.skeleton, i = S.bones.indexOf(F), G = o.geometry.attributes; if (i < 0 || sumi.has(G.position)) continue; sumi.add(G.position); const M = new Matrix4().multiplyMatrices(S.boneInverses[i], o.bindMatrix), W = M.clone().invert(); let n = 0;
    for (let j = 0; j < G.position.count; j++) { let w = 0; for (let c = 0; c < 4; c++) if (G.skinIndex.getComponent(j, c) === i) w += G.skinWeight.getComponent(j, c); if (!w) continue; n++; const t = Math.max(0, v.fromBufferAttribute(G.position, j).applyMatrix4(M).dot(jiku)); v.addScaledVector(jiku, -w * (1 - f) * t).applyMatrix4(W); G.position.setXYZ(j, v.x, v.y, v.z);
      if (t > 0) { v.fromBufferAttribute(G.normal, j).transformDirection(M); v.addScaledVector(jiku, v.dot(jiku) * (1 / f - 1) * w).transformDirection(W); G.normal.setXYZ(j, v.x, v.y, v.z); } }
    if (n) { G.position.needsUpdate = G.normal.needsUpdate = true; o.geometry.computeBoundingSphere(); o.geometry.computeBoundingBox(); } }
  if (!MOTO.has('futosa')) hijiTotonoeru(k, mesh, A, F, jiku, T.position.length() * f); T.position.multiplyScalar(f); s.updateMatrixWorld(true); return info;
}

// ひじと腕当てのつながり。前腕の骨から見た座標で、t=ひじから手首へ、残り=軸からの離れ
function hijiTotonoeru(k, mesh, A, F, jiku, naga) {
  const kote = mesh.find(o => o.isSkinnedMesh && k.kote.test(o.name)), hada = mesh.find(o => o.isSkinnedMesh && k.hada.test(o.name)); if (!kote || !hada) throw Error('腕当てか肌の部品が見つからない');
  const ss = MathUtils.smoothstep, S = hada.skeleton, fi = S.bones.indexOf(F), ai = S.bones.indexOf(A), v = new V(), omo = (j, i) => { let w = 0; for (let c = 0; c < 4; c++) if (hada.geometry.attributes.skinIndex.getComponent(j, c) === i) w += hada.geometry.attributes.skinWeight.getComponent(j, c); return w; }, kyori = (o, fn) => { const M = new Matrix4().multiplyMatrices(o.skeleton.boneInverses[o.skeleton.bones.indexOf(F)], o.bindMatrix), W = M.clone().invert(), P = o.geometry.attributes.position; for (let j = 0; j < P.count; j++) { v.fromBufferAttribute(P, j).applyMatrix4(M); const t = v.dot(jiku); if (fn(j, t, v.addScaledVector(jiku, -t)) === false) continue; v.addScaledVector(jiku, t).applyMatrix4(W); P.setXYZ(j, v.x, v.y, v.z); } };
  // 腕当て: 口の場所と太さを測り、ひじの側だけ細く
  let kuchi = 9; const R = []; kyori(kote, (j, t, p) => { kuchi = Math.min(kuchi, t); R.push([t, p.length()]); return false; }); const kuchiR = R.filter(r => r[0] < kuchi + .02).map(r => r[1]).sort((a, b) => a - b), futosa = kuchiR[kuchiR.length >> 1] * k.hosoku;
  kyori(kote, (j, t, p) => { p.multiplyScalar(MathUtils.lerp(k.hosoku, 1, ss(t, kuchi, naga))); });
  // 肌: 輪ごとの中心を測り、ひじから口へ向かって、中心を軸へ・太さを口へ合わせる
  const G = hada.geometry.attributes, N = [], w = 12, haba = kuchi / 6, wa = Array.from({length: w}, () => []); kyori(hada, (j, t, p) => { if (omo(j, fi) > .5) { N.push(j); wa[MathUtils.clamp(Math.round(t / haba), 0, w - 1)].push(p.clone()); } return false; });
  const ten = wa.map(P => { if (P.length < 6) return null; const b = [new V(1e9, 1e9, 1e9), new V(-1e9, -1e9, -1e9)]; for (const p of P) { b[0].min(p); b[1].max(p); } const c = b[0].add(b[1]).multiplyScalar(.5), r = P.map(p => p.distanceTo(c)).sort((x, y) => x - y); return {c, r: r[Math.floor(r.length * .6)]}; }); for (let i = 0; i < w; i++) ten[i] ??= ten.slice(0, i).reverse().find(Boolean) || ten.find(Boolean);
  const iru = new Set(N); kyori(hada, (j, t, p) => { if (!iru.has(j) || t <= 0) return false; const x = Math.min(w - 1.001, t / haba), i = Math.floor(x), c = ten[i].c.clone().lerp(ten[i + 1].c, x - i), r = MathUtils.lerp(ten[i].r, ten[i + 1].r, x - i), e = ss(t, 0, kuchi); p.sub(c); const q = MathUtils.lerp(p.length(), futosa * k.michiru, e * .9); if (p.length() > 1e-5 && r > 0) p.setLength(q); p.addScaledVector(c, 1 - e); });
  // ひじの前後で、二つの骨の動きを混ぜる
  const kata = new V().setFromMatrixPosition(S.boneInverses[ai].clone().invert()).applyMatrix4(S.boneInverses[fi]), n = kata.negate().normalize().add(jiku).normalize(), M = new Matrix4().multiplyMatrices(S.boneInverses[fi], hada.bindMatrix);
  for (let j = 0; j < G.position.count; j++) { if (omo(j, fi) + omo(j, ai) < .99) continue; const e = ss(v.fromBufferAttribute(G.position, j).applyMatrix4(M).dot(n), -k.magari, k.magari); G.skinIndex.setXYZW(j, fi, ai, 0, 0); G.skinWeight.setXYZW(j, e, 1 - e, 0, 0); }
  // 面の向きを、同じ場所の点どうしでならして作り直す
  const I = hada.geometry.index.array, na = new Map(), id = [], q = []; for (let j = 0; j < G.position.count; j++) { const key = [G.position.getX(j), G.position.getY(j), G.position.getZ(j)].map(x => Math.round(x * 1e4)).join(); if (!na.has(key)) { na.set(key, q.length); q.push(new V()); } id.push(na.get(key)); }
  const a = new V(), b = new V(), c = new V(), use = new Set(I); for (let i = 0; i < I.length; i += 3) { a.fromBufferAttribute(G.position, I[i]); b.fromBufferAttribute(G.position, I[i + 1]).sub(a); c.fromBufferAttribute(G.position, I[i + 2]).sub(a); b.cross(c); for (let t = 0; t < 3; t++) q[id[I[i + t]]].add(b); }
  for (const j of use) { const m = q[id[j]]; if (m.lengthSq() > 0) { a.copy(m).normalize(); G.normal.setXYZ(j, a.x, a.y, a.z); } }
  for (const o of [kote, hada]) for (const x of ['position', 'normal', 'skinIndex', 'skinWeight']) o.geometry.attributes[x].needsUpdate = true;
}
