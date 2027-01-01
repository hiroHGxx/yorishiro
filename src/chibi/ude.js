// SHIGUSA の src/ude.js の写し（scripts/utsusu-shigusa.mjs）。ここは直さない
import {te as sodeTe} from "./te.js";
// カルマの左腕。(1) massugu: 弓なりの籠手をまっすぐにし、前腕を右腕と同じ長さにする（いつも同じ形。動きの途中で伸び縮みしない）
//               (2) Ude: 立ち姿では左手を鉄球に添え、手ふりではマネキンの腕の向きをそのまま当てる
import {Bone, Skeleton, Matrix4, Quaternion, Vector3, MathUtils} from 'three';
const nameraka = (a, b, x) => MathUtils.smoothstep(x, a, b);
export function massugu(m, {naga = 0.68, g = 'Left', nobasu = 1} = {}) {
  const f = m.H[g + 'ForeArm'], h = m.H[g + 'Hand'], te = new Set();
  h.traverse(b => te.add(b));
  const A = m.mesh.filter(o => o.isSkinnedMesh && o.skeleton.bones.includes(f) && o.skeleton.bones.includes(h));
  // 作られたときの、ひじ e・手首 e+d*L
  const S0 = A[0].skeleton, ba = b => new Vector3().setFromMatrixPosition(S0.boneInverses[S0.bones.indexOf(b)].clone().invert()),
    e = ba(f), d = ba(h).sub(e), L = d.length(), v = new Vector3(), c = new Vector3();
  d.normalize();
  const ux = new Vector3(0, 1, 0).cross(d).normalize(), uy = d.clone().cross(ux);
  // 籠手の筒の中心線。輪切りごとに、鋲（外へ飛び出た点）を捨てながら円を当てる
  const N = 24, wa = Array.from({length: N + 1}, () => []);
  for (const o of A) {
    const G = o.geometry.attributes, i = o.skeleton.bones.indexOf(f);
    if (!/Arms_1$/.test(o.name)) continue;
    for (let j = 0; j < G.position.count; j++) {
      let w = 0; for (let k = 0; k < 4; k++) if (G.skinIndex.getComponent(j, k) === i) w += G.skinWeight.getComponent(j, k);
      if (w < 0.9) continue;
      v.fromBufferAttribute(G.position, j).applyMatrix4(o.bindMatrix).sub(e);
      const t = v.dot(d) / L; if (t < 0 || t > 1.2) continue;
      for (const q of [Math.floor(t * 20) , Math.ceil(t * 20)]) wa[Math.min(N, q)].push([v.dot(ux), v.dot(uy)]);
    }
  }
  const ten = [];
  wa.forEach((P, q) => {
    if (P.length < 12) return;
    let [x, y, r] = [0, 0, 0], Q = P;
    for (let k = 0; k < 8; k++) {
      // 最小二乗の円: x²+y² = 2ax+2by+c
      const M = [[0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]];
      for (const [a, b] of Q) { const R = [a, b, 1], z = a * a + b * b; for (let i = 0; i < 3; i++) { for (let j = 0; j < 3; j++) M[i][j] += R[i] * R[j]; M[i][3] += R[i] * z; } }
      for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) if (i !== j) { const w = M[j][i] / M[i][i]; for (let l = i; l < 4; l++) M[j][l] -= w * M[i][l]; }
      x = M[0][3] / M[0][0] / 2; y = M[1][3] / M[1][1] / 2; r = Math.sqrt(M[2][3] / M[2][2] + x * x + y * y);
      const S = P.map(p => [Math.hypot(p[0] - x, p[1] - y), p]).sort((a, b) => a[0] - b[0]);
      Q = S.slice(0, Math.max(8, Math.floor(S.length * 0.7))).map(s => s[1]);
    }
    if (r > 0.055 && r < 0.12 && q / 20 <= 0.97) ten.push([q / 20, x, y, r]); // 端の、輪になっていない所は捨てる
  });
  // なめらかな三次の線にする
  const kyoku = k => { const M = Array.from({length: 4}, () => Array(5).fill(0)); for (const p of ten) { const R = [1, p[0], p[0] ** 2, p[0] ** 3]; for (let i = 0; i < 4; i++) { for (let j = 0; j < 4; j++) M[i][j] += R[i] * R[j]; M[i][4] += R[i] * p[k]; } }
    for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) if (i !== j) { const w = M[j][i] / M[i][i]; for (let l = i; l < 5; l++) M[j][l] -= w * M[i][l]; } const a = M.map((r, i) => r[4] / r[i]); return t => a[0] + a[1] * t + a[2] * t * t + a[3] * t ** 3; };
  const X = kyoku(1), Y = kyoku(2);
  const t0 = ten[0][0], t1 = ten[ten.length - 1][0];
  // 中心線 C(t)（端の外は、端の傾きのまままっすぐ延ばす）と、そこまでの道のり
  const C = t => { const u = MathUtils.clamp(t, t0, t1), z = 0.02, q = (f, u) => f(u) + (t - u) * (f(u + (t > u ? 0 : z)) - f(u - (t > u ? z : 0))) / z; return d.clone().multiplyScalar(t * L).addScaledVector(ux, q(X, u)).addScaledVector(uy, q(Y, u)); };
  const SEN = Array.from({length: 161}, (_, i) => { const t = -0.3 + i / 100; return {t, p: C(t), m: C(t + 0.01).sub(C(t - 0.01)).normalize()}; });
  let michi = 0; SEN.forEach((s, i) => { if (i) michi += s.p.distanceTo(SEN[i - 1].p); s.s = michi; });
  const mae = SEN[30].s, zen = SEN[130].s - mae, mq = new Quaternion(), mv = new Vector3(), mo = new Vector3();
  // 弓なりの点 → まっすぐな棒の点（ひじから見て。長さは naga 倍）
  const okosu = v => {
    let b = SEN[0], bd = 1e9; for (const s of SEN) { const z = mv.copy(v).sub(s.p).lengthSq(); if (z < bd) { bd = z; b = s; } }
    mo.copy(v).sub(b.p); const zure = mo.dot(b.m); mo.addScaledVector(b.m, -zure).applyQuaternion(mq.setFromUnitVectors(b.m, d));
    return mo.clone().addScaledVector(d, ((b.s + zure - mae) / zen) * L * naga);
  };
  for (const o of A) {
    const S = o.skeleton, i = S.bones.indexOf(f), uchi = S.bones.map(b => te.has(b)), G = (o.geometry = o.geometry.clone()), p = G.attributes.position, B = o.bindMatrix, Bi = B.clone().invert();
    let n = 0;
    for (let j = 0; j < p.count; j++) {
      let w = 0, wh = 0;
      for (let k = 0; k < 4; k++) { const b = G.attributes.skinIndex.getComponent(j, k), x = G.attributes.skinWeight.getComponent(j, k); if (b === i) w += x; else if (uchi[b]) wh += x; }
      if (w + wh < 0.001) continue;
      v.fromBufferAttribute(p, j).applyMatrix4(B);
      const t = Math.max(0, c.copy(v).sub(e).dot(d) / L), chi = -(1 - naga) * L,
        zure = okosu(c.copy(v).sub(e)).add(e).sub(v).addScaledVector(d, -chi * t); // 縮めるだけの場合からの、起こす分
      v.addScaledVector(d, chi * (w * t + wh)).addScaledVector(zure, w * nameraka(0, 0.2, t));
      v.applyMatrix4(Bi); p.setXYZ(j, v.x, v.y, v.z); n++;
    }
    p.needsUpdate = true; G.computeBoundingSphere();
  }
  // 手の骨の、作られたときの場所もずらす
  const zu = new Matrix4().makeTranslation(...d.clone().multiplyScalar((1 - naga) * L).toArray());
  for (const S of new Set(A.map(o => o.skeleton))) S.boneInverses = S.boneInverses.map((I, j) => (te.has(S.bones[j]) ? I.clone().multiply(zu) : I));
  m.udeNaga = {h, p: h.position.clone().multiplyScalar(naga)};
  return ten.map(p => p.map(x => +x.toFixed(3)));
}
const P = b => new Vector3().setFromMatrixPosition(b.matrixWorld), Q = b => b.getWorldQuaternion(new Quaternion());
const oku = (b, q) => { b.quaternion.copy(Q(b.parent).invert().multiply(q)); b.updateWorldMatrix(false, true); };
// 骨 b を、さきの子 c が向き v（世界）を向くように、いちばん小さい回りで回す
const muku = (b, c, v) => oku(b, new Quaternion().setFromUnitVectors(P(c).sub(P(b)).normalize(), v).multiply(Q(b)));
// 鉄球の中心と半径（右手の骨から見て）。いちばん大きい右手の部品から、鋲を除いて測る
export function tama(m) {
  const h = m.H.RightHand, o = m.mesh.filter(o => /Arms_3$/.test(o.name) && o.skeleton.bones.includes(h))[0], S = o.skeleton, i = S.bones.indexOf(h),
    T = new Matrix4().multiplyMatrices(S.boneInverses[i], o.bindMatrix), G = o.geometry.attributes, P = [], v = new Vector3();
  for (let j = 0; j < G.position.count; j++) if (G.skinIndex.getComponent(j, 0) === i && G.skinWeight.getComponent(j, 0) > 0.9) P.push(v.fromBufferAttribute(G.position, j).applyMatrix4(T).clone());
  // 三点ずつの当てずっぽうでなく、外れを捨てながら重心と半径を詰める
  const c = P.reduce((a, p) => a.add(p), new Vector3()).divideScalar(P.length); let R = 0;
  for (let k = 0; k < 60; k++) { const D = P.map(p => p.distanceTo(c)), s = [...D].sort((a, b) => a - b); R = s[Math.floor(s.length * 0.4)]; const z = new Vector3(); let n = 0; P.forEach((p, j) => { if (Math.abs(D[j] - R) < R * 0.12) { z.add(v.copy(p).sub(c).multiplyScalar(1 - R / D[j])); n++; } }); c.addScaledVector(z, 1.5 / Math.max(1, n)); }
  return {c, R};
}
// 体の面の一点: 骨 hone の中心から kara の向きにいちばん出ている所（mesh に当たる部品のうち）。骨から見た場所 p・面の向き n・指の向き teL
function hyomen(m, {hone, mesh, kara, chu = [0, 0, 0], te, muki: mk}) {
  m.ne.updateMatrixWorld(true);
  const b = m.H[hone], s = m.karada.getWorldScale(new Vector3()).y, q = Q(m.ne), d = new Vector3(...kara).normalize().applyQuaternion(q), c = P(b).add(new Vector3(...chu).multiplyScalar(s).applyQuaternion(q)), v = new Vector3();
  let best = null, bs = -1;
  for (const o of m.mesh) { if (!new RegExp(mesh).test(o.name)) continue; o.skeleton?.update();
    for (let j = 0; j < o.geometry.attributes.position.count; j++) { o.localToWorld(o.getVertexPosition(j, v)); const e = v.clone().sub(c), L = e.length(), k = e.dot(d) / L; if (k > 0.985 && L > bs) { bs = L; best = v.clone(); } } }
  if (!best) { const T = m.mesh.filter(o => new RegExp(mesh).test(o.name)).map(o => { const lo = [9,9,9], hi = [-9,-9,-9]; for (let j = 0; j < o.geometry.attributes.position.count; j++) { o.localToWorld(o.getVertexPosition(j, v)); v.toArray().forEach((x, i) => { lo[i] = Math.min(lo[i], x); hi[i] = Math.max(hi[i], x); }); } return o.name + lo.map(x => x.toFixed(2)) + '〜' + hi.map(x => x.toFixed(2)); }); throw new Error('面が見つからない: ' + hone + ' 中心' + c.toArray().map(x => x.toFixed(2)) + ' ' + T.join(' / ')); }
  best = c.clone().addScaledVector(d, best.sub(c).dot(d));
  const bi = Q(b).invert();
  return {p: best.clone().applyMatrix4(b.matrixWorld.clone().invert()), n: (mk ? new Vector3(...mk).normalize().applyQuaternion(q) : d).applyQuaternion(bi), teL: new Vector3(...te).normalize().applyQuaternion(q).applyQuaternion(bi), kyori: bs};
}
// 指を曲げられるようにする。公式の指の骨は、形と逆の向きに入っていて使えない（骨は手首の上、形は下）。
// 指の付け根と先を形から測った表をもとに、自前の指の骨を手の下に作り、頂点を割り当てる
//   表は手の骨から見た場所 {指の名: [付け根, 先]}
export function yubiWake(m, hyou, g = 'Left') {
  const h = m.H[g + 'Hand'], v = new Vector3(), d = new Vector3(), D = new Matrix4(), tashita = new Map(), YU = {}; let kazu = 0;
  const kusari = Object.entries(hyou).map(([n, [a, b]]) => {
    const A = new Vector3(...a), T = [0, 0.42, 0.72, 1].map(x => A.clone().lerp(new Vector3(...b), x)); let oya = h, moto = new Vector3();
    YU[n] = T.slice(0, 3).map(p => { const o = new Bone(); o.name = 'jimae_' + n; o.position.copy(p).sub(moto); moto = p; oya.add(o); oya = o; return o; });
    return {T, B: YU[n]};
  });
  const zen = kusari.flatMap(K => K.B), basho = kusari.flatMap(K => K.T.slice(0, 3));
  const tasu = S => { if (!tashita.has(S)) { const I = S.boneInverses[S.bones.indexOf(h)]; tashita.set(S, new Skeleton([...S.bones, ...zen], [...S.boneInverses, ...basho.map(p => new Matrix4().makeTranslation(-p.x, -p.y, -p.z).multiply(I))])); } return tashita.get(S); };
  for (const o of m.mesh) {
    let S = o.skeleton; if (!S || !S.bones.includes(h)) continue;
    const ih = S.bones.indexOf(h), G0 = o.geometry.attributes; let aru = 0;
    for (let j = 0; j < G0.position.count; j++) if (G0.skinIndex.getComponent(j, 0) === ih && G0.skinWeight.getComponent(j, 0) > 0.9) aru++;
    if (aru < 30) continue;
    D.multiplyMatrices(S.boneInverses[ih], o.bindMatrix); S = tasu(S); o.bind(S, o.bindMatrix);
    const G = (o.geometry = o.geometry.clone()).attributes, si = G.skinIndex, sw = G.skinWeight;
    for (let j = 0; j < G.position.count; j++) {
      if (si.getComponent(j, 0) !== ih || sw.getComponent(j, 0) < 0.9) continue;
      v.fromBufferAttribute(G.position, j).applyMatrix4(D);
      let b = null;
      for (const K of kusari) for (let i = 0; i < 3; i++) {
        const A = K.T[i], L = d.copy(K.T[i + 1]).sub(A).length(); d.divideScalar(L);
        const s = v.clone().sub(A).dot(d) / L, c = MathUtils.clamp(s, i ? 0 : -1, i === 2 ? 1.6 : 1), k = v.distanceTo(A.clone().addScaledVector(d, c * L));
        if (!b || k < b.k) b = {k, K, u: i + c};
      }
      // u: 0=付け根, 1=二つめの節, 2=三つめの節。節の前後でなだらかに渡す
      const y = x => MathUtils.smoothstep(b.u, x - 0.3, x + 0.3), w1 = y(0), w2 = y(1), w3 = y(2), W = [1 - w1, w1 - w2, w2 - w3, w3], N = [ih, ...b.K.B.map(e => S.bones.indexOf(e))];
      for (let k = 0; k < 4; k++) { si.setComponent(j, k, N[k]); sw.setComponent(j, k, W[k]); }
      if (w1 > 0.5) kazu++;
    }
    si.needsUpdate = sw.needsUpdate = true;
  }
  m.jimaeYubi = {YU, hyou}; return kazu;
}
export class Ude {
  // d: マネキンの左腕 [コマ][上腕, 前腕, 手, 掌]、koma: 使う範囲、hira: 手の骨から見た掌の向き、soe: 右手の骨から見た、左手を添える所のずらし
  //   yoru: 手を上げているあいだだけ足す向き [上腕, 前腕, 手, 掌]（ちびは頭が大きく腕が短いので、手を顔の外へ逃がす）
  constructor(m, {temoto, ryote, d, yoru, koma, nagasa, hira, soe = null, okuri = [0.05, 0.6, 0.7, 0.05], ore = 28, mune, atama, tsuyosa = [0.7, 0.8], fure, yubi, kao = [0, 0]}) {
    if (d) { // 1コマごとの細かいぶれを、前後のコマでならす
      const V = d.map(f => f.map(v => new Vector3(...v)));
      d = V.map((f, i) => { const W = [1, 4, 6, 4, 1], o = f.map(() => new Vector3()); W.forEach((w, q) => V[MathUtils.clamp(i + q - 2, 0, V.length - 1)].forEach((v, k) => o[k].addScaledVector(v, w)));
        const ue = MathUtils.smoothstep(o[1].y / 16, -0.6, 0.4); return o.map((v, k) => { v.divideScalar(16); if (yoru) v.addScaledVector(new Vector3(...yoru[k]), ue); return v.normalize().toArray(); }); });
    }
    Object.assign(this, {m, d, koma, nagasa, okuri, ore, t: 0, hira: new Vector3(...hira).normalize(), soe});
    this.ryote = ryote;
    if (temoto) this.sodeTe = sodeTe(m, this.hira, ...temoto, ryote);
    this.tama = soe ? tama(m) : null;
    // 体と頭: 始めのコマからの傾き（四元数）。tsuyosa=[胸, 頭] の効かせる度合い
    const sa = A => { if (!A) return null; const V = A.map(q => new Quaternion(...q)), z = V[koma[0]].clone().invert(); return V.map(q => q.clone().multiply(z)); };
    if (yubi) this.yubiKazu = yubiWake(m, yubi.hyou);
    Object.assign(this, {mune: sa(mune), atama: sa(atama), tsuyosa, yubi, kao, oboe: new Map()});
    // fure: 手が体に触れる仕草 {w:[コマごとの 0〜1], hone, mesh, kara:[中心から見た向き], taka:[高さの範囲], te:[指の向き], ue:[ずらし], atsu, oku}
    if (fure) this.fure = {...fure, ...hyomen(m, fure)};
  }
  // 自分が動かした骨を、動きの再生の前に元へ戻す（再生は、値の変わらない骨を書き直さない）
  modosu() { for (const [b, q] of this.oboe) b.quaternion.copy(q); this.oboe.clear(); }
  oboeru(b) { if (b && !this.oboe.has(b)) this.oboe.set(b, b.quaternion.clone()); return b; }
  yomuQ(A, u) { const f = MathUtils.clamp(this.koma[0] + (this.koma[1] - this.koma[0]) * u, 0, A.length - 1), i = Math.floor(f); return A[i].clone().slerp(A[Math.min(i + 1, A.length - 1)], f - i); }
  yomu(k, u) {
    const f = MathUtils.clamp(this.koma[0] + (this.koma[1] - this.koma[0]) * u, 0, this.d.length - 1), i = Math.floor(f), j = Math.min(i + 1, this.d.length - 1);
    return new Vector3(...this.d[i][k]).lerp(new Vector3(...this.d[j][k]), f - i).normalize();
  }
  // 指の向き te と掌の向き hi から、手の骨の回りを決める
  muke(te, hi) {
    const waku = (x, z) => { z = z.clone().addScaledVector(x, -z.dot(x)).normalize(); return new Matrix4().makeBasis(x, z, x.clone().cross(z)); };
    return new Quaternion().setFromRotationMatrix(waku(te, hi).multiply(waku(this.m.teMuki.LeftHand.clone().normalize(), this.hira).transpose()));
  }
  susumu(dt) {
    const {m} = this, H = m.H, [a, f, h] = ['Arm', 'ForeArm', 'Hand'].map(b => H['Left' + b]), n = [a, f, h];
    this.t += dt;
    const u = this.t / this.nagasa, [k0, k1, k2, k3] = this.okuri,
      w = this.d && u < 1 ? MathUtils.smootherstep(this.t, k0, k1) * (1 - MathUtils.smootherstep(this.t, this.nagasa - k2, this.nagasa - k3)) : 0;
    this.w = w;
    n.forEach(b => this.oboeru(b));
    if (!w && !this.tama) { this.sodeTe?.(0); this.prevPose = null; if (this.yubi) this.nigiru(0); return; }
    if (w) this.taimuki(u, w);
    if (this.tama) h.position.copy(m.udeNaga.p);
    m.ne.updateMatrixWorld(true);
    const muki = Q(m.ne), s = m.karada.getWorldScale(new Vector3()).y;
    // 立ち姿: 公式の手の向きのまま、手首を鉄球の横へ
    const kata = P(a), l1 = P(f).sub(kata).length(), l2 = P(h).sub(P(f)).length();
    const todoku = (v, te, hi, pole) => { // 手首を肩から v の所へ（ひじは pole の側）、手は指 te・掌 hi
      const L = Math.min(v.length(), (l1 + l2) * 0.995); v.normalize(); pole.applyQuaternion(muki);
      const kos = MathUtils.clamp((l1 * l1 + L * L - l2 * l2) / (2 * l1 * L), -1, 1); pole.addScaledVector(v, -pole.dot(v)).normalize();
      const te1 = kata.clone().addScaledVector(v, L), hiji = v.clone().multiplyScalar(kos).addScaledVector(pole, Math.sqrt(1 - kos * kos));
      muku(a, f, hiji.normalize()); muku(f, h, te1.sub(P(f)).normalize()); oku(h, this.muke(te, hi));
      return n.map(b => Q(b));
    };
    const nagate = this.nagate ||= P(H.LeftHandMiddle1 || h.children.find(b => /Middle1/.test(b.name)) || h).sub(P(h)).length();
    let tachi = n.map(b => Q(b)), radius = 0;
    if (this.tama) {
      // 掌を鉄球の横に当てる。n: 球の中心から見た当てる所、te: 指の向き（どちらも体から見て。x=本人の左）
      const {n: nn, te: tt, atsu = 0.04, oku: ok = 0.5} = this.soe,
        no = new Vector3(...nn).normalize(), ts = new Vector3(...tt); ts.addScaledVector(no, -ts.dot(no)).normalize(); no.applyQuaternion(muki); ts.applyQuaternion(muki);
      const hs = H.RightHand.getWorldScale(new Vector3()).x, C = this.tama.c.clone().applyMatrix4(H.RightHand.matrixWorld),
        saki = C.addScaledVector(no, this.tama.R * hs + atsu * s).addScaledVector(ts, -nagate * ok * 2), v = saki.sub(kata);
      tachi = todoku(v, ts, no.clone().negate(), new Vector3(0.55, -1, -0.25));
      radius = this.tama.R * hs;
    }
    // 手ふり: マネキンの向き
    this.mei = {l1: l1.toFixed(3), l2: l2.toFixed(3), R: radius.toFixed(3)};
    if (!w) return;
    const y = k => this.yomu(k, u).applyQuaternion(muki);
    muku(a, f, y(0)); muku(f, h, y(1));
    // 手は、指の向きと掌の向きの両方を合わせる
    // 手首の折れに上限を掛ける。超えた分は前腕のほうへ戻し、掌も同じだけ連れていく
    const ma = y(1), te = y(2), hi = y(3), o = ma.angleTo(te), kg = (this.ore * Math.PI) / 180;
    if (o > kg) { const z = new Quaternion().slerp(new Quaternion().setFromUnitVectors(te, ma), 1 - kg / o); te.applyQuaternion(z); hi.applyQuaternion(z); }
    oku(h, this.muke(te, hi));
    const furi = n.map(b => Q(b)), F = this.fure;
    if (F) { // 触れているあいだは、手を自分の体の面へ合わせる
      const i = MathUtils.clamp(this.koma[0] + (this.koma[1] - this.koma[0]) * u, 0, F.w.length - 1), i0 = Math.floor(i), fw = MathUtils.lerp(F.w[i0], F.w[Math.min(i0 + 1, F.w.length - 1)], i - i0);
      if (fw > 0) {
        const b = H[F.hone], bq = Q(b), p = F.p.clone().applyMatrix4(b.matrixWorld), no = F.n.clone().applyQuaternion(bq).normalize(), te = F.teL.clone().applyQuaternion(bq);
        te.addScaledVector(no, -te.dot(no)).normalize();
        p.addScaledVector(no, (F.atsu ?? 0.03) * s).addScaledVector(te, -nagate * (F.oku ?? 1)).sub(kata);
        this.mei.todoku = (p.length() / (l1 + l2)).toFixed(2);
        const sf = todoku(p, te, no.clone().negate(), new Vector3(...(F.hiji || [1, -0.6, 0])));
        furi.forEach((q, i) => q.slerp(sf[i], fw));
      }
    }
    if (this.sodeTe) {
      // 前腕に対する手の向きを補間。180度付近で経路が反転しても前コマから連続にする。
      for (const pose of [tachi, furi]) pose[2].premultiply(pose[1].clone().invert());
      this.prevPose ||= tachi.map(q => q.clone());
      n.forEach((b,i) => {
        const q = this.prevPose[i].rotateTowards(tachi[i].slerp(furi[i],w), dt * 9);
        oku(b,i === 2 ? Q(f).multiply(q) : q);
      });
      // 触れる姿勢と待機を混ぜたあとも、手首の曲がりを抑える。
      const finger = m.teMuki.LeftHand.clone().normalize().applyQuaternion(Q(h));
      const arm = P(h).sub(P(f)).normalize(), angle = finger.angleTo(arm);
      const limit = MathUtils.lerp(35, this.ore, w) * Math.PI / 180;
      if (angle > limit) {
        const correction = new Quaternion().slerp(new Quaternion().setFromUnitVectors(finger,arm),1-limit/angle);
        oku(h, correction.multiply(Q(h)));
      }
    } else n.forEach((b, i) => oku(b, tachi[i].clone().slerp(furi[i], w)));
    if (this.ryote) {
      const normal = new Vector3(1,0,0).applyQuaternion(muki);
      const ra = this.oboeru(H.RightArm), rf = this.oboeru(H.RightForeArm);
      const qa = Q(ra), qf = Q(rf), mix = MathUtils.smoothstep(w,0,.1);
      muku(ra,rf,P(f).sub(P(a)).normalize().reflect(normal));
      oku(ra,qa.slerp(Q(ra),mix));
      muku(rf,H.RightHand,P(h).sub(P(f)).normalize().reflect(normal));
      oku(rf,qf.slerp(Q(rf),mix));
    }
    this.sodeTe?.(w);
    if (this.yubi) this.nigiru(w);
  }
  // 胸と頭の傾きを、背骨3つと首・頭に分けて当てる
  taimuki(u, w) {
    const H = this.m.H, bq = Q(this.m.ne), bi = bq.clone().invert(), I = new Quaternion(), se = ['Spine', 'Spine1', 'Spine2'].map(n => H[n]).filter(Boolean),
      mawasu = (b, q) => { this.oboeru(b); oku(b, bq.clone().multiply(q).multiply(bi).multiply(Q(b))); };
    const mu = I.clone(); if (this.mune) mu.slerp(this.yomuQ(this.mune, u), w * this.tsuyosa[0]);
    const at = I.clone(); if (this.atama) at.slerp(this.yomuQ(this.atama, u), w * this.tsuyosa[1]);
    // kao: 顔を向ける分 [本人の左へ, 下へ]（度）
    at.premultiply(I.clone().slerp(new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), (this.kao[0] * Math.PI) / 180).multiply(new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), (this.kao[1] * Math.PI) / 180)), w));
    for (const b of se) mawasu(b, I.clone().slerp(mu, 1 / se.length));
    const nokori = at.multiply(mu.clone().invert()); // 胸が連れていった分を除く
    mawasu(H.Neck, I.clone().slerp(nokori, 0.4)); mawasu(H.Head, I.clone().slerp(nokori, 0.6));
  }
  // 指を曲げる。yubi: {hyou: 指の場所の表, mage: {指の名: [3つの節の角度（度）]}}
  nigiru(w) {
    const {YU, hyou} = this.m.jimaeYubi;
    for (const [na, K] of Object.entries(this.yubi.mage)) {
      const [a, b] = hyou[na], jiku = new Vector3(...b).sub(new Vector3(...a)).normalize().cross(this.hira).normalize();
      YU[na].forEach((o, i) => o.quaternion.setFromAxisAngle(jiku, (K[i] * w * Math.PI) / 180));
    }
  }
}
