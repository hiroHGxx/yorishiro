// SHIGUSA の studio/sode-shin.js の写し（scripts/utsusu-shigusa.mjs）。ここは直さない
// 12-28 差し替え分。旧版にも同名の骨があるので、布の重みで見分ける。
import {Float32BufferAttribute, Object3D, Matrix4, MathUtils, Quaternion, Skeleton, Vector3} from 'three';
const V = Vector3, Q = Quaternion, {smoothstep} = MathUtils;
const R = b => new Q().setFromRotationMatrix(new Matrix4().extractRotation(b.matrixWorld));
const P = b => new V().setFromMatrixPosition(b.matrixWorld);
const sode = o => o.isSkinnedMesh && /_Arms_([12]|motif_surface(_1)?)$|_ArmsPattern/.test(o.name);
export function sodeAri(m) {
  if (!['Left', 'Right'].every(s => m.H['ClothSleeve' + s + 'Inner'] &&
      m.H['ClothSleeve' + s + 'Outer'])) return false;
  return m.mesh.filter(sode).some(o => {
    const {skinIndex: i, skinWeight: w} = o.geometry.attributes;
    const B = o.skeleton.bones.map(b => /^ClothSleeve/.test(b.name));
    for (let j = 0; j < i.count; j++) for (let k = 0; k < 4; k++)
      if (w.getComponent(j, k) > 0 && B[i.getComponent(j, k)]) return true;
    return false;
  });
}

// 公式の Wave、Flow_Spell、Flow_Dance のように、下向きを保ちつつ少しだけ腕に従う。
// 手を返しても袖口を巻き込まない。回転の正弦を使い、真上・真下でも向きが飛ばないようにする。
function tsuru(m, side, saki) {
  const b = m.H['ClothSleeve' + side + (saki ? 'Outer' : 'Inner')];
  const f = m.H[side + 'ForeArm'], h = m.H[side + 'Hand'];
  const inv = R(f).invert(), q0 = R(b), p0 = P(b).sub(P(saki ? h : f));
  // 手のひねりを親から受けない。腕の更新後に台の座標で決める。
  b.scale.setFromMatrixScale(b.matrixWorld);
  m.ne.add(b);
  const update = b.updateMatrix;
  b.updateMatrix = function () {
    const dai = R(m.ne), d = dai.clone().invert().multiply(R(f)).multiply(inv);
    const v = new V(d.x * .30, d.y * .82, d.z * .30).multiplyScalar(2 * d.w);
    const q = dai.multiply(new Q().setFromAxisAngle(v.clone().normalize(), v.length()));
    const p = saki ? h.position.clone().applyMatrix4(f.matrixWorld) : P(f);
    p.add(p0.clone().applyQuaternion(q).multiplyScalar(new V().setFromMatrixScale(m.ne.matrixWorld).x));
    this.position.copy(p).applyMatrix4(this.parent.matrixWorld.clone().invert());
    this.quaternion.copy(R(this.parent).invert().multiply(q).multiply(q0));
    update.call(this);
  };
  return b;
}

export function sodeShin(m, yama) {
  m.ne.updateMatrixWorld(true);
  const {Spine2, Hips} = m.H;
  const B = [Spine2, Hips];
  for (const side of ['Left', 'Right']) B.push(tsuru(m, side, false), tsuru(m, side, true));
  B.push(m.H.LeftForeArm, m.H.RightForeArm);
  // 立ち姿の実際の点を新しい基準にする。裏地、縁、模様にも同じ場所から同じ重みを与える。
  const S = new Skeleton(B), yuka = [];
  const kata = P(m.H.LeftArm), hiji = P(m.H.LeftForeArm), te0 = P(m.H.LeftHand);
  const haba = kata.x, mae = te0.z, naga = hiji.distanceTo(te0);
  const naka = (hiji.x + te0.x) / 2;
  for (const o of m.mesh.filter(sode)) {
    const g = o.geometry.clone(), {position, skinIndex, normal} = g.attributes;
    const skinWeight = new Float32BufferAttribute(position.count * 4, 4);
    g.setAttribute('skinWeight', skinWeight);
    const moyo = /motif_surface|ArmsPattern/.test(o.name);
    const haori = o.name === 'Tobari_Arms_2', p = new V();
    const fuchi = [];
    const axis = hiji.clone().sub(te0).normalize();
    for (let j = 0; j < position.count; j++) {
      o.getVertexPosition(j, p);
      position.setXYZ(j, p.x, p.y, p.z);
      p.applyMatrix4(o.matrixWorld);
      const x = Math.abs(p.x), y = p.y, z = p.z, i = p.x > 0 ? 2 : 4;
      let ude, te;
      if (haori) {
        // 背中から続く一枚布。背とコウモリ形の裾は腰へ、肩先だけをひじへ渡す。
        ude = smoothstep(x / haba, .72, 1.7) * smoothstep(z / mae, -.78, .65) *
          smoothstep(y / te0.y, .46, .96) * (1 - smoothstep(y, hiji.y, kata.y));
        te = .28 * smoothstep(z / mae, .18, .92);
      } else if (yama) {
        // 脇からひじまで広く混ぜ、赤い裏地が途中で折れないようにする。
        ude = smoothstep((z + .44 * (x - naka)) / naga, -1.15, .58);
        te = smoothstep(z - .42 * (x - naka), hiji.z - .28 * naga, mae);
      } else {
        ude = 1 - smoothstep(y, hiji.y, kata.y);
        te = smoothstep(z - .32 * (x - haba), hiji.z, mae * .90);
      }
      if (!haori) {
        const d = new V(x, y, z).sub(te0);
        const w = 1 - smoothstep(d.length() / naga, .48, 1.21);
        const a = 1 - w;
        d.addScaledVector(axis, -d.dot(axis));
        const v = 1 - smoothstep(d.length() / naga, .18, .67);
        if (v * w > 0 || moyo) {
          // 袖口の内側に手首が通る丸みを残す。外の縁に向けて広がりを弱める。
          const r = Math.max(d.length() / naga, .04);
          const hiro = yama ? .28 : Math.hypot(r, .29) / r - 1;
          d.multiplyScalar(hiro).addScaledVector(axis, (yama ? .005 : .05) * naga);
          if (p.x < 0) d.x *= -1;
          d.multiplyScalar(v * w);
          // 金の細線が、粗い布の三角形に隠れない程度に浮かせる。
          if (moyo && normal) d.addScaledVector(new V().fromBufferAttribute(normal, j), .012 * naga);
          // 両手で印を結ぶときに、反対の袖が手首を覆わないようにする。
          const hiki = yama ? null : axis.clone().multiplyScalar(.145 * naga * v * w);
          if (hiki && p.x < 0) hiki.x *= -1;
          fuchi.push({j: j * 3, i, d, hiki});
        }
        skinIndex.setXYZW(j, i, i + 1, 0, i === 2 ? 6 : 7);
        skinWeight.setXYZW(j, a * ude * (1 - te), a * ude * te, a * (1 - ude), w);
        continue;
      }
      const mune = smoothstep(y, te0.y * .62, kata.y);
      skinIndex.setXYZW(j, i, i + 1, 0, 1);
      skinWeight.setXYZW(j, ude * (1 - te), ude * te, (1 - ude) * mune, (1 - ude) * (1 - mune));
    }
    o.geometry = g;
    o.bind(S, o.matrixWorld);
    yuka.push(neru(o, m, naga, fuchi, haori));
  }
  // tsunagu の控えを戻したあとも、全身と袖の行列が揃ってから接地させる。
  const ato = new Object3D();
  ato.updateMatrix = () => { for (const f of yuka) f(); };
  m.ne.add(ato);
  m.ne.updateMatrixWorld(true);
}

// 接地の物差しだけは以前と同じにする。腕や腰に付いていた布も pose の接地点に含まれる。
// 描画する布を使うと、裾を床へ戻した分だけ体全体が浮く。写しは場面にも保存にも入れない。
export function sokoSode(m) {
  const mesh = m.mesh.filter(sode).map(o => {
    const x = o.clone(false), S = o.skeleton;
    x.skeleton = new Skeleton(S.bones.map(b => {
      if (!/^ClothSleeve/.test(b.name)) return b;
      const parent = b.parent, local = b.matrix.clone(), mat = new Matrix4();
      return {name: b.name, get matrixWorld() { return mat.multiplyMatrices(parent.matrixWorld, local); }};
    }), S.boneInverses.slice());
    x.bindMatrixInverse = o.bindMatrixInverse;
    x.localToWorld = p => o.localToWorld(p);
    return x;
  });
  return mesh;
}

// 床に当たった布を少し外へ流す。各点の高さを決める行だけを混ぜ、
// 必要な持ち上げ量をスキニング前の座標へ戻す。毎回、立ち姿の点から解く。
function neru(o, m, naga, fuchi, haori) {
  const {ne} = m;
  const {position, skinIndex, skinWeight} = o.geometry.attributes;
  const p = position.array, moto = p.slice(), I = skinIndex.array;
  const W = skinWeight.array;
  const {bones, boneInverses} = o.skeleton;
  const M = bones.map(() => new Matrix4());
  const saki = [2, 4].map(i => new V().setFromMatrixPosition(boneInverses[i+1].clone().invert()));
  // 羽織で手が触れ得るのは前端だけ。位置で候補を絞っておく。
  const maeTen = [], w = [];
  if (haori) for (let j = 0, k = 0; j < p.length; j += 3, k += 4) {
    if (p[j+2] > 0) maeTen.push({j, k, r: naga * .46 * smoothstep(p[j+2] / naga, 0, .48)});
  }
  return () => {
    const scale = new V().setFromMatrixScale(ne.matrixWorld).x, len = naga * scale;
    const h = len * .16;
    for (let i = 0; i < M.length; i++)
      M[i].multiplyMatrices(bones[i].matrixWorld, boneInverses[i]).multiply(o.bindMatrix);
    p.set(moto);
    for (const [k, i] of [2, 4].entries()) {
      const mae = saki[k].clone().applyMatrix4(ne.matrixWorld);
      w[i] = smoothstep(P(bones[i+1]).distanceTo(mae) / len, .01, .66);
    }
    const yose = 1 - smoothstep(P(m.H.LeftHand).distanceTo(P(m.H.RightHand)) / len, .36, .79);
    for (const {j, i, d, hiki} of fuchi) {
      if (hiki && yose) {
        const t = yose * w[i];
        p[j] += hiki.x*t; p[j+1] += hiki.y*t; p[j+2] += hiki.z*t;
      }
      p[j] += d.x*w[i]; p[j+1] += d.y*w[i]; p[j+2] += d.z*w[i];
    }
    // 起き上がりなどで手をついたとき、手首に触れる羽織の前端だけを後ろへ逃がす。
    if (haori) {
      const L = P(m.H.LeftHand), R = P(m.H.RightHand), v = new V(), t = new V();
      for (const {j, k, r} of maeTen) {
        v.set(0, 0, 0);
        for (let n = k; n < k+4; n++)
          v.addScaledVector(t.fromArray(p, j).applyMatrix4(M[I[n]]), W[n]);
        const i = I[k], d = v.distanceToSquared(i === 2 ? L : R) / (len*len);
        p[j+2] -= w[i] * r * (1 - smoothstep(d, .10, .94));
      }
    }
    for (let j = 0, k = 0; j < p.length; j += 3, k += 4) {
      let a = 0, b = 0, c = 0, d = 0;
      for (let t = k; t < k + 4; t++) {
        const w = W[t], r = M[I[t]].elements;
        a += w*r[1]; b += w*r[5]; c += w*r[9]; d += w*r[13];
      }
      const y = a*p[j] + b*p[j+1] + c*p[j+2] + d - ne.matrixWorld.elements[13];
      if (y >= h) continue;
      const age = (h-y)**2 / (2*h-y), soto = age / scale * .62 * Math.tanh(p[j] / naga * 3);
      const t = (age - a*soto) / Math.max(1e-10, a*a + b*b + c*c);
      p[j] += soto + a*t; p[j+1] += b*t; p[j+2] += c*t;
    }
    position.needsUpdate = true;
  };
}
