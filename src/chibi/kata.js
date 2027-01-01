// SHIGUSA の studio/kata.js の写し（scripts/utsusu-shigusa.mjs）。ここは直さない
// 肩とわき。長さは二の腕を1とする。元の骨には書き込まず、服の側で動きを分ける。
import {Bone, Matrix3, Matrix4, Quaternion, Skeleton, Vector3 as V, MathUtils} from 'three';
const {smoothstep: ss, clamp} = MathUtils;
const KATA = {
  shiba: {
    nuno: /_Arms_[12]$/, age: .25, fukami: .50, katamuki: .22, owari: .54, tarumi: .10,
    waki: /_Tunic_1$/, yose: .42, miage: .11, mifukami: .43, banzai: .24
  },
  sakuya: {nuno: /_Arms_[12]$/, age: .116, fukami: -.10, katamuki: .11, owari: .49},
  oto: {hada: /_continuous_arm_rings_[23]$/, shibori: .44},
  yama: {kake: /_TigerMantle(_Stripe)?$/, soto: .46, age: 1.68, katamuki: .78}
};
const ichi = m => new V().setFromMatrixPosition(m);

// 腕を横に向けた時の袖の上下端を、骨を動かさずに見積もる。
// 付け根の中心が二の腕の途中より下がる分だけ効かせる。袖口の縁は比べない。
function sagari(mesh, A, F, s) {
  const a = ichi(A.matrixWorld), d = ichi(F.matrixWorld).sub(a), L = d.length();
  if (!L) return 0;
  const q = new Quaternion().setFromUnitVectors(d.normalize(), new V(s, 0, 0));
  const p = new V(), r = new V(), ue = [-Infinity, -Infinity], shita = [Infinity, Infinity];
  for (const o of mesh) {
    const S = o.skeleton, i = S.bones.indexOf(A);
    if (i < 0) continue;
    const M = A.matrixWorld.clone().multiply(S.boneInverses[i]).multiply(o.bindMatrix);
    const {position, skinIndex: I, skinWeight: W} = o.geometry.attributes;
    for (let j = 0; j < position.count; j++) for (let c = 0; c < 4; c++) {
      const w = W.getComponent(j, c);
      if (w < .25 || I.getComponent(j, c) !== i) continue;
      r.fromBufferAttribute(position, j).applyMatrix4(M).sub(a);
      o.getVertexPosition(j, p).applyMatrix4(o.matrixWorld).sub(a);
      p.addScaledVector(r, -w).addScaledVector(r.applyQuaternion(q), w).divideScalar(L);
      const x = p.x * s, k = x < .31 ? 0 : 1;
      if (x < -.04 || x > .70 || (k && x < .41)) continue;
      ue[k] = Math.max(ue[k], p.y);
      shita[k] = Math.min(shita[k], p.y);
    }
  }
  const sa = (ue[1] + shita[1] - ue[0] - shita[0]) / 2;
  return Number.isFinite(sa) ? clamp((sa - .025) / .13, 0, 1) : 0;
}

// 胸から見た上へ、付け根からの高さと奥行きに応じて持ち上げる。
// 移動量は「肩山の分 − 傾きと点の内積」。補助骨の行列に足せば毎コマ点をたどらずに済む。
function nunoHiki(k, waki, s, a, d, up, L, invC) {
  const ue = new V(waki ? -s * k.yose : 0, 1, 0).applyMatrix3(new Matrix3().setFromMatrix4(invC));
  const z = new V().crossVectors(d, up), slope = new V(), v = new V();
  const age = L * (waki ? k.miage : k.age);
  return (M, muneUe, u) => {
    // 大きく垂れる布では、腕がひねられても実際に下を向いた側を引き上げる。
    const y0 = v.copy(up).transformDirection(M).dot(muneUe);
    if (k.tarumi && !waki) {
      const z0 = v.copy(z).transformDirection(M).dot(muneUe);
      slope.copy(up).multiplyScalar(y0).addScaledVector(z, z0);
    } else slope.copy(up);
    slope.multiplyScalar(waki ? k.mifukami : k.fukami);
    if (!waki) slope.addScaledVector(d, k.katamuki);
    v.copy(ue).multiplyScalar(u * (.49 + .51 * ss(y0, .25, .9)));
    const h = age + slope.dot(a);
    for (let i = 0; i < 3; i++) {
      const f = v.getComponent(i);
      for (let j = 0; j < 3; j++) M.elements[j * 4 + i] -= f * slope.getComponent(j);
      M.elements[12 + i] += f * h;
    }
  };
}

function musubu(o, H, side, s, k, tsuyosa, G, bones, mi) {
  const A = H[side + 'Arm'], F = H[side + 'ForeArm'], C = H.Spine2;
  const S = o.skeleton, inv = b => S.boneInverses[S.bones.indexOf(b)];
  const moto = k.hada ? H[side + 'Shoulder'] : A, i = S.bones.indexOf(moto);
  if (i < 0 || !inv(A) || !inv(F) || !inv(C) || !tsuyosa) return;
  const a = ichi(inv(A).clone().invert()), d = ichi(inv(F).clone().invert()).sub(a);
  const L = d.length(), waki = k.waki?.test(o.name);
  if (!L) return;
  d.normalize();
  const {position, skinIndex: I, skinWeight: W} = G, p = new V();
  const n = bones.length, up = new V(0, 1, 0).addScaledVector(d, -d.y).normalize();
  let count = 0;
  for (let j = 0; j < position.count; j++) {
    let c = -1, aki = -1;
    for (let l = 0; l < 4; l++) {
      if (!W.getComponent(j, l)) aki = l;
      else if (I.getComponent(j, l) === i) c = l;
    }
    if (c < 0) continue;
    p.fromBufferAttribute(position, j).applyMatrix4(o.bindMatrix).sub(a).divideScalar(L);
    const w = W.getComponent(j, c);
    const t = p.dot(d) - (k.tarumi || 0) * ss(-p.dot(up), .32, .69);
    // すでに4本の時は他の重みを捨てず、そのまま元か補助に振る。
    const u = k.kake || waki ? 1 : k.hada ? 1 - ss(t, .15, .44) : 1 - ss(t, .18, k.owari);
    if (!u || (aki < 0 && u < .5)) continue;
    if (aki >= 0 && u < 1) {
      I.setComponent(j, aki, i);
      W.setComponent(j, aki, w * (1 - u));
      W.setComponent(j, c, w - W.getComponent(j, aki));
    }
    I.setComponent(j, c, n);
    count++;
  }
  if (!count) return;

  // 胸の子にして、腕の後に更新。着付け時の逆行列までここで掛ける。
  const b = new Bone(), local = C.matrixWorld.clone().invert();
  b.name = 'kata_' + o.name + '_' + side;
  C.add(b);
  bones.push(b);
  mi.push(new Matrix4());
  const ue = new V(0, 1, 0).transformDirection(local), soto = new V(s, 0, 0).transformDirection(local);
  const v = new V(), target = new Matrix4();
  let hada, hiki;
  if (k.hada) {
    // 鎖骨側に残る肌だけを、二の腕の付け根の内へ収める。
    const r = 1 - k.shibori;
    hada = new Matrix4().makeScale(r, r, r).setPosition(a.multiplyScalar(k.shibori));
  } else if (k.kake) {
    // 肩掛けと縞を一緒に持ち上げる。胸に残る分が多いほど移動は小さい。
    target.makeScale(1, 1 - k.katamuki, 1);
    target.setPosition(s * k.soto * L, k.age * L + k.katamuki * a.y, 0).premultiply(inv(C));
  } else {
    hiki = nunoHiki(k, waki, s, a, d, up, L, inv(C));
  }
  const motoInv = inv(moto), armInv = inv(A);
  b.updateMatrix = function () {
    local.copy(C.matrixWorld).invert();
    v.copy(F.position).transformDirection(A.matrixWorld).transformDirection(local);
    const y = v.dot(ue), x = v.dot(soto);
    let u = tsuyosa * ss(y, -.62, .02);
    if (k.kake) u *= Math.min(1, .63 * ss(x, .12, .70) + .37 * ss(y, .08, .9) + .16 * ss(y, .76, .98));
    if (hiki) u *= ss(x, .13, .72) * (1 - .44 * ss(y, .03, .85)) + (k.banzai || 0) * ss(y, .65, .98);
    this.matrix.multiplyMatrices(local, moto.matrixWorld).multiply(motoInv);
    if (u > 0 && hiki) hiki(this.matrix, ue, u);
    else if (u > 0) {
      if (hada) target.multiplyMatrices(local, A.matrixWorld).multiply(armInv).multiply(hada);
      const m = this.matrix.elements;
      for (let j = 0; j < 16; j++) m[j] += u * (target.elements[j] - m[j]);
    }
    this.matrixWorldNeedsUpdate = true;
  };
}

export function kataShin(m, id) {
  const k = KATA[id];
  if (!k) return;
  const re = k.nuno || k.hada || k.kake, {H} = m;
  const mesh = m.mesh.filter(o => o.skeleton && re.test(o.name));
  const sayu = [['Left', 1], ['Right', -1]].map(([side, s]) =>
    [side, s, k.nuno ? sagari(mesh, H[side + 'Arm'], H[side + 'ForeArm'], s) : 1]);
  for (const o of m.mesh) {
    if (!o.skeleton || !(re.test(o.name) || k.waki?.test(o.name))) continue;
    const S = o.skeleton, g = o.geometry.clone(), bones = S.bones.slice(), mi = S.boneInverses.slice();
    for (const [side, s, w] of sayu) musubu(o, H, side, s, k, w, g.attributes, bones, mi);
    if (bones.length === S.bones.length) continue;
    // 床の高さは肩を直す前の服で測る。すでにすそ用の控えがあれば残す。
    m.sokoMesh ??= m.mesh.slice();
    const i = m.sokoMesh.indexOf(o);
    if (i >= 0) m.sokoMesh[i] = Object.assign(Object.create(o), {geometry: o.geometry, skeleton: S});
    o.geometry = g;
    o.skeleton = new Skeleton(bones, mi);
  }
  m.ne.updateMatrixWorld(true);
}
