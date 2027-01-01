// SHIGUSA の src/sode.js の写し（scripts/utsusu-shigusa.mjs）。ここは直さない
// 袖の布を、前腕から離して下へ垂らす。公式の3Dのファイルは書き換えず、読み込んだあとの形にだけ当てる
//   sodeHone: 前腕の線から遠い点（布）を、足した骨 sode_L / sode_R へ移す。足した骨は前腕の子で、何もしなければ見た目は変わらない
//   tareru:   毎コマ、足した骨を「組んだ姿で下を向いていた側が、いまも下を向く」ように回す
import {Bone, Matrix4, Quaternion, Vector3} from 'three';
const nameraka = (a, b, x) => ((x = Math.min(1, Math.max(0, (x - a) / (b - a)))), x * x * (3 - 2 * x));
export function sodeHone(m, {uchi = 0.09, soto = 0.3, kaname = 0.35, karada = 0, fuchi = 0, ukasu = 0.006, na: NA = null, ryou = false} = {}) { // na=[左, 右]の部品の名、ryou=左右の袖が一つの部品（その腕に付いた分だけ移す）
  const O = [];
  // 袖の布と、その上に載った模様（ヤーマ）。同じ骨へ、いっしょに移す
  for (const [g, na] of [['Left', NA?.[0] || /Arms_1$|motif_surface$/], ['Right', NA?.[1] || /Arms_2$|motif_surface_1$/]]) {
    let b = null, c = null, e = null;
    const nuno = m.mesh.filter(o => o.isSkinnedMesh && na.test(o.name)).sort((a, b) => /motif/.test(a.name) - /motif/.test(b.name));
    for (const o of nuno) {
    const f = m.H[g + 'ForeArm'],
      h = m.H[g + 'Hand'];
    const S = o.skeleton,
      i = S.bones.indexOf(f),
      I = S.boneInverses[i],
      T = new Matrix4().multiplyMatrices(I, o.bindMatrix), // 作られたときの点 → 前腕から見た所
      saki = h.position.clone(),
      naga = saki.length(),
      jiku = saki.clone().normalize(),
      moto = jiku.clone().multiplyScalar(naga * kaname);
    if (!b) {
      b = new Bone();
      b.name = 'sode_' + g[0];
      b.position.copy(moto);
      f.add(b);
    }
    let kb = S.bones.indexOf(b);
    if (kb < 0) {
    kb = S.bones.push(b) - 1;
    S.boneInverses.push(new Matrix4().makeTranslation(-moto.x, -moto.y, -moto.z).multiply(I));
    S.boneMatrices = null;
    S.boneTexture && S.boneTexture.dispose();
    S.boneTexture = null;
    S.init();
    }
    const G = (o.geometry = o.geometry.clone()),
      {position: p, skinIndex: si, skinWeight: sw} = G.attributes,
      v = new Vector3(),
      // 作られたときの肩の場所を、前腕から見た所で
      kata = new Vector3().setFromMatrixPosition(new Matrix4().multiplyMatrices(I, S.boneInverses[S.bones.indexOf(m.H[g + 'Arm'])].clone().invert())),
      k = kb,
      tani = 1 / new Vector3().setFromMatrixScale(f.matrixWorld).x / 1; // 前腕の目もりのまま測る
    const ih = S.bones.indexOf(h),
      omosa = [0, 0]; // [前腕, 手]
    let n = 0;
    const kagiri = m.take / 1.95; // モデルの寸法 → いまの寸法
    for (let j = 0; j < p.count; j++) {
      v.fromBufferAttribute(p, j).applyMatrix4(T);
      // 前腕の線と上腕の線の、近いほうからの隔たり（肩まわりの布は、もとの骨に残す）
      const t = Math.min(naga, Math.max(0, v.dot(jiku))),
        t2 = Math.min(1, Math.max(0, v.dot(kata) / kata.lengthSq())),
        d = Math.min(_s.copy(v).addScaledVector(jiku, -t).length(), _v.copy(v).addScaledVector(kata, -t2).length()) / (tani * kagiri), // モデルの寸法
        w = nameraka(uchi, soto, d) * (ryou ? [0, 1, 2, 3].reduce((a, c) => a + ([i, ih, ...(ryou === 'kata' ? [S.bones.indexOf(m.H[g + 'Arm'])] : [])].includes(si.getComponent(j, c)) ? sw.getComponent(j, c) : 0), 0) : 1);
      if (!w) continue;
      n++;
      for (let c = 0; c < 4; c++) if (si.getComponent(j, c) === i) omosa[0] += w * sw.getComponent(j, c); else if (si.getComponent(j, c) === ih) omosa[1] += w * sw.getComponent(j, c);
      const W = [0, 1, 2, 3].map(c => [si.getComponent(j, c), sw.getComponent(j, c) * (1 - w)]).sort((a, b) => b[1] - a[1]);
      W[3] = [k, w];
      const zen = W.reduce((a, c) => a + c[1], 0);
      W.forEach(([x, y], c) => (si.setComponent(j, c, x), sw.setComponent(j, c, y / zen)));
    }
    // 肩に近い布を、腕でなく体（肩の骨）に残す。全部が上腕に付いていると、腕を上げたとき前のふちが後ろへ引かれ、胴がえぐれて見える
    if (karada) {
      const a = m.H[g + 'Arm'],
        r = m.sudachi.get(a),
        A0 = new Matrix4().compose(new Vector3().fromArray(r.p), new Quaternion().fromArray(r.q), new Vector3().fromArray(r.s)),
        Ia = S.boneInverses[S.bones.indexOf(a)],
        Ta = new Matrix4().multiplyMatrices(Ia, o.bindMatrix),
        hiji = f.position.clone(),
        L = hiji.length();
      if (!c) {
        c = new Bone();
        c.name = 'kata_' + g[0];
        a.parent.add(c);
      }
      let kk = S.bones.indexOf(c);
      if (kk < 0) {
        kk = S.bones.push(c) - 1;
        S.boneInverses.push(new Matrix4().multiplyMatrices(A0, Ia));
        S.boneMatrices = null;
        S.init();
      }
      hiji.normalize();
      const ude = S.bones.indexOf(a);
      for (let j = 0; j < p.count; j++) {
        v.fromBufferAttribute(p, j).applyMatrix4(Ta);
        const t = v.dot(hiji) / L, // 肩=0、ひじ=1
          w = karada * (1 - nameraka(0.05, 0.85, t));
        if (w < 0.01) continue;
        // 上腕の分だけを、体へ渡す
        const W = [0, 1, 2, 3].map(q => [si.getComponent(j, q), sw.getComponent(j, q)]);
        let u = 0;
        for (const q of W) if (q[0] === ude) ((u += q[1] * w), (q[1] *= 1 - w));
        if (u < 0.005) continue;
        W.sort((x, y) => y[1] - x[1]);
        W[3] = [kk, u];
        const zen = W.reduce((x, q) => x + q[1], 0);
        W.forEach(([x, y], q) => (si.setComponent(j, q, x), sw.setComponent(j, q, y / zen)));
      }
    }
    // 組んだ姿（作られたとき）の、前腕から見た「下」
    const shita = new Vector3(0, -1, 0).transformDirection(I);
    if (e) e.n += n;
    else O.push((e = {b, f, nuno: [], c, a: m.H[g + 'Arm'],
      // 立ち姿では、もとの骨（トバリ=前腕、ヤーマ=手）に付いていたのと同じ所へ置く
      oya: omosa[1] > omosa[0] ? h : f,
      soba: new Matrix4().multiplyMatrices(S.boneInverses[omosa[1] > omosa[0] ? ih : i], S.boneInverses[k].clone().invert()),
      A0: c && new Matrix4().multiplyMatrices(S.boneInverses[S.bones.indexOf(c)], S.boneInverses[S.bones.indexOf(m.H[g + 'Arm'])].clone().invert()).invert(),
      te: h, basho: moto.clone(), shita, moto: new Quaternion().setFromRotationMatrix(new Matrix4().extractRotation(new Matrix4().copy(I).invert())), ima: null, n, zen: p.count}));
    if (/motif/.test(o.name)) e.nuno.push(haritsuke(nuno[0], o, ukasu));
    else if (fuchi) e.nuno.push(haritsuke(o, o, fuchi - 1, kinka(o))); // 1=写すだけ、1.01=0.01 太らせる
    }
  }
  return O;
}
const _q = new Quaternion(),
  _r = new Quaternion(),
  _v = new Vector3(),
  _s = new Vector3();
// 模様（刺繍の金の縁）を、下の布に張りつける。別々に骨の割合を決めると、曲がったとき模様が布の下へもぐって点線にちぎれる
//   いちばん近い布の3点の骨の割合を、近さで混ぜて写し、面の外へわずかに浮かせる
// 点の色が金か（布に縫いこまれた縁の筋）
const kinka = o => {
  const c = o.geometry.attributes.color;
  return j => c && c.getX(j) > 0.35 && c.getY(j) > 0.18 && c.getX(j) > 1.8 * c.getZ(j) && c.getY(j) > 0.4 * c.getX(j);
};
function haritsuke(o, x, ukasu = 0.006, kin = null) {
  const A = o.geometry.attributes,
    B = x.geometry.attributes,
    v = new Vector3(),
    w = new Vector3(),
    N = Array.from({length: A.position.count}, (_, i) => new Vector3().fromBufferAttribute(A.position, i).applyMatrix4(o.bindMatrix)),
    I = N.map((_, i) => i).filter(i => !kin || !kin(i)),
    na = b => o.skeleton.bones[b],
    m = new Vector3().setFromMatrixScale(x.bindMatrix).x;
  B.position = x.geometry.attributes.position = B.position.clone();
  const uki = []; // [点, もとの場所, 浮かせる分]
  for (let j = 0; j < B.position.count; j++) {
    if (kin && !kin(j)) continue;
    v.fromBufferAttribute(B.position, j).applyMatrix4(x.bindMatrix);
    const L = I.map(i => [N[i].distanceToSquared(v), i]).sort((a, b) => a[0] - b[0]).slice(0, 3),
      K = new Map();
    for (const [d, i] of L) for (let c = 0; c < 4; c++) {
      const y = A.skinWeight.getComponent(i, c) / (Math.sqrt(d) + 1e-4);
      if (y) K.set(na(A.skinIndex.getComponent(i, c)), (K.get(na(A.skinIndex.getComponent(i, c))) || 0) + y);
    }
    const W = [...K].map(([b, y]) => [x.skeleton.bones.indexOf(b), y]).filter(e => e[0] >= 0).sort((a, b) => b[1] - a[1]).slice(0, 4),
      zen = W.reduce((a, e) => a + e[1], 0);
    while (W.length < 4) W.push([0, 0]);
    W.forEach(([b, y], c) => (B.skinIndex.setComponent(j, c, b), B.skinWeight.setComponent(j, c, y / zen)));
    if (B.normal && ukasu) uki.push([j, new Vector3().fromBufferAttribute(B.position, j), new Vector3().fromBufferAttribute(B.normal, j).normalize().multiplyScalar(ukasu / m)]);
  }
  return {p: B.position, uki};
}
export function tareru(m, O, {tsuyosa = 1, okure = 0, nogasu = [0.05, 0.28], yoko = 1, hayame = [0.1, 0.7]} = {}, dt = 1 / 60) {
  m.ne.updateMatrixWorld(true);
  const muki = m.ne.getWorldQuaternion(new Quaternion());
  for (const e of O) {
    e.f.getWorldQuaternion(_q);
    _v.copy(e.shita).applyQuaternion(_q);
    // 腕を上げるほど、布をすこし外と後ろへ逃がす（真下だと、裏地が袖の表へ突き抜ける）
    const w = nameraka(-0.6, 0.4, _s.copy(e.b.position).normalize().applyQuaternion(_q).y),
      s = e.b.name.endsWith('L') ? 1 : -1;
    _r.setFromUnitVectors(_v, _s.set(nogasu[0] * s * w, -1, -nogasu[1] * w).normalize().applyQuaternion(muki));
    _r.slerp(new Quaternion(), 1 - tsuyosa);
    // 布の水平の回りは、腕に yoko の割合だけ付いていく（1=腕と同じだけ回る。0=体の向きのまま）
    if (yoko < 1) {
      const moto = muki.clone().multiply(e.moto), // 腕が組んだ姿のままなら、こう向いている
        ima = _r.clone().multiply(_q), // 下へ垂らしたあとの向き
        d = moto.clone().slerp(ima, yoko),
        t = _s.set(nogasu[0] * s * w, -1, -nogasu[1] * w).normalize().applyQuaternion(muki).clone(),
        v = e.shita.clone().applyQuaternion(d);
      _r.copy(new Quaternion().setFromUnitVectors(v, t).multiply(d).multiply(_q.clone().invert()));
    }
    const to = _q.clone().invert().multiply(_r).multiply(_q); // 前腕から見た回り
    // 立ち姿から腕が離れた分だけ効かせる（0=公式の姿のまま、1=布を垂らす）
    const mae = muki.clone().invert().multiply(_q);
    e.hajime ||= {f: mae.clone(), a: e.a.matrix.clone()};
    const kiku = nameraka(...hayame, e.hajime.f.angleTo(mae)),
      M = new Matrix4().copy(e.f.matrixWorld).invert().multiply(e.oya.matrixWorld).multiply(e.soba),
      [mp, mq, ms] = [new Vector3(), new Quaternion(), new Vector3()];
    M.decompose(mp, mq, ms);
    to.copy(mq.slerp(to, kiku));
    e.b.position.copy(mp.lerp(e.basho, kiku));
    if (e.c) {
      const [p0, q0, s0, p1, q1] = [new Vector3(), new Quaternion(), new Vector3(), new Vector3(), new Quaternion()];
      new Matrix4().multiplyMatrices(e.a.matrix, e.A0).decompose(p0, q0, s0);
      new Matrix4().multiplyMatrices(e.hajime.a, e.A0).decompose(p1, q1, s0);
      e.c.position.copy(p0.lerp(p1, kiku));
      e.c.quaternion.copy(q0.slerp(q1, kiku));
    }
    for (const {p, uki} of e.nuno) {
      for (const [j, v0, d] of uki) p.setXYZ(j, v0.x + d.x * kiku, v0.y + d.y * kiku, v0.z + d.z * kiku);
      p.needsUpdate = true;
    }
    if (!e.ima || !okure) e.ima = to.clone();
    else e.ima.slerp(to, 1 - Math.exp(-dt / okure));
    e.b.quaternion.copy(e.ima);
  }
  m.ne.updateMatrixWorld(true);
}
// 袖の中の素の腕のうち、手首から遠い所を外す（ひじが袖から突き出るため）。nokosu: 前腕の、手首がわ何割を残すか
export function hijiHazushi(m, nokosu = 0.4) {
  for (const [g, na] of [['Left', /Arms_3$|Yama_ArmsSkin_1$/], ['Right', /Arms_4$|Yama_ArmsSkin_2$/]]) {
    const o = m.mesh.find(o => o.isSkinnedMesh && na.test(o.name));
    if (!o) continue;
    const f = m.H[g + 'ForeArm'],
      T = new Matrix4().multiplyMatrices(o.skeleton.boneInverses[o.skeleton.bones.indexOf(f)], o.bindMatrix),
      h = m.H[g + 'Hand'].position,
      n = h.length(),
      j = h.clone().normalize(),
      G = (o.geometry = o.geometry.clone()),
      p = G.attributes.position,
      v = new Vector3(),
      t = Array.from({length: p.count}, (_, i) => v.fromBufferAttribute(p, i).applyMatrix4(T).dot(j) / n),
      ix = G.index.array,
      A = [];
    for (let i = 0; i < ix.length; i += 3) if (Math.min(t[ix[i]], t[ix[i + 1]], t[ix[i + 2]]) > 1 - nokosu) A.push(ix[i], ix[i + 1], ix[i + 2]);
    G.setIndex(A);
  }
}

// 前腕だけを縮める（カルマの左腕は右の1.5倍長い）。前腕に付いた面を、前腕の子の骨へ移して、その骨を腕の向きにだけ縮め、手をそのぶん引き寄せる。手の大きさは変わらない
//   hiki: 縮め方（1=そのまま）。前腕が寝ている間（立ち姿で鉄球に手を添えている間）はそのまま、立てるほど縮む
export function chijimeru(m, g = 'Left') {
  const f = m.H[g + 'ForeArm'],
    h = m.H[g + 'Hand'],
    b = new Bone(),
    n = new Bone(),
    p = h.position.clone(),
    q = new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), p.clone().normalize());
  b.quaternion.copy(q); // y が腕の向き
  n.quaternion.copy(q).invert();
  f.add(b);
  b.add(n);
  for (const S of new Set(m.mesh.filter(o => o.isSkinnedMesh).map(o => o.skeleton))) {
    const i = S.bones.indexOf(f);
    if (i >= 0) S.bones[i] = n;
  }
  return {f, h, b, p};
}
export function chijimu(m, e, hiki) {
  m.ne.updateMatrixWorld(true);
  const y = _s.copy(e.p).normalize().applyQuaternion(e.f.getWorldQuaternion(_q)).y,
    s = 1 - (1 - hiki) * nameraka(-0.1, 0.7, y);
  e.b.scale.set(1, s, 1);
  e.h.position.copy(e.p).multiplyScalar(s);
  m.ne.updateMatrixWorld(true);
}

// 虎の肩掛け。襟元と留め具は残し、左の裾ほど上腕に押し上げられる。
export function tora(m) {
  const o = m.mesh.find(o => o.name === 'Yama_TigerMantle');
  m.ne.updateMatrixWorld(true);
  o.skeleton.update();
  const g = o.geometry = o.geometry.clone(), p = g.attributes.position, delta = p.clone();
  const v = new Vector3(), step = new Vector3(), base = new Vector3(), mat = new Matrix4();
  for (let i=0;i<p.count;i++) {
    const read = t => o.localToWorld(o.getVertexPosition(i,t));
    read(v);
    const weight = nameraka(.09,.35,v.x) * (.45+.55*(1-nameraka(.85,1.14,v.y)));
    // 初期姿勢での変位を各頂点のスキニング前の座標へ戻す。
    base.fromBufferAttribute(p,i);
    for(let j=0;j<3;j++){
      p.setComponent(i,j,base.getComponent(j)+1);
      read(step).sub(v).toArray(mat.elements,4*j);
      p.setComponent(i,j,base.getComponent(j));
    }
    step.set(.024,.115,.035).multiplyScalar(weight).applyMatrix4(mat.invert());
    delta.setXYZ(i,step.x,step.y,step.z);
  }
  g.morphTargetsRelative=true;
  g.morphAttributes.position=[delta];
  o.updateMorphTargets();
  const up = () => m.H.LeftForeArm.getWorldPosition(v).sub(m.H.LeftArm.getWorldPosition(step)).normalize().y;
  const rest = up();
  return w => {o.morphTargetInfluences[0] = w * nameraka(rest-.1,.28,up());};
}
