// 動きの手直し — モデルに入っている動きのうち、腕だけを書きなおした動きを作る
import {AnimationClip, AnimationMixer, LoopOnce, Quaternion, QuaternionKeyframeTrack, Vector3} from 'three';
import {mukeru} from './kata.js';
import UGOKI from './data/ugoki.json';

// 動き clip を 1/30 秒ずつ送りながら、そのつど向ける(送った割合 0〜1) に腕を向けさせ、na の骨の回りを書きとめて差しかえた動きを返す。
// 画面の骨を借りて測るが、ひと息に（await をはさまずに）すませて、もとの姿に戻す
export function kakinaosu(m, clip, na, mukesaseru) {
  const ude = na.map(n => m.H[n]).filter(Boolean),
    n = Math.max(1, Math.round(clip.duration * 30)),
    toki = Float32Array.from({length: n + 1}, (_, i) => (clip.duration * i) / n),
    kaita = ude.map(() => new Float32Array((n + 1) * 4)),
    hikae = [...m.sudachi].map(([o, r]) => [o, r, o.position.clone(), o.quaternion.clone(), o.scale.clone()]);
  for (const [o, r] of hikae) {
    o.position.fromArray(r.p);
    o.quaternion.fromArray(r.q);
    o.scale.fromArray(r.s);
  }
  const mx = new AnimationMixer(m.karada),
    a = mx.clipAction(clip),
    mae = ude.map(b => b.quaternion.clone()),
    q = m.ne.getWorldQuaternion(new Quaternion());
  a.setLoop(LoopOnce, 1);
  a.clampWhenFinished = true;
  a.play();
  for (let i = 0; i <= n; i++) {
    ude.forEach((b, k) => b.quaternion.copy(mae[k])); // 向けたぶんを戻してから送る（値の変わらない骨を、mixer は書き直さない）
    mx.setTime(toki[i]);
    ude.forEach((b, k) => mae[k].copy(b.quaternion));
    m.ne.updateMatrixWorld(true);
    mukesaseru(i / n, q);
    ude.forEach((b, k) => b.quaternion.toArray(kaita[k], i * 4));
  }
  mx.stopAllAction();
  mx.uncacheRoot(m.karada);
  for (const [o, , p, k, s] of hikae) {
    o.position.copy(p);
    o.quaternion.copy(k);
    o.scale.copy(s);
  }
  m.ne.updateMatrixWorld(true);
  const ji = ude.map(b => b.name + '.quaternion');
  return new AnimationClip(clip.name, clip.duration, [
    ...clip.tracks.filter(t => !ji.includes(t.name)),
    ...ji.map((t, k) => new QuaternionKeyframeTrack(t, toki, kaita[k])),
  ]);
}

// 腕の動きの控え（scripts/build-ugoki.mjs が作る）を読む。n コマ × [上腕, 前腕, 手] × [外, 上, 正面]
const toku = s => Int8Array.from(atob(s), c => c.charCodeAt(0));
// 控えの u（0〜1）の所の、k 番めの骨の向き。めぐる動きは、終わりから始まりへつなぐ
function yomitoru(a, u, k, meguru, v) {
  const n = a.length / 9,
    f = n < 2 ? 0 : meguru ? (((u % 1) + 1) % 1) * n : u * (n - 1),
    i = Math.min(Math.floor(f), n - 1),
    j = meguru ? (i + 1) % n : Math.min(i + 1, n - 1),
    w = f - i;
  for (let x = 0; x < 3; x++) v.setComponent(x, a[i * 9 + k * 3 + x] * (1 - w) + a[j * 9 + k * 3 + x] * w);
  return v.normalize();
}

// 左足がいちばん前に出る所が、ひと回りのどこか（0〜1）
function ashiNoHajime(m, clip) {
  const t = clip.tracks,
    [l, r] = ['LeftUpLeg', 'RightUpLeg'].map(n => m.H[n]),
    [L, R] = [l, r].map(b => b && t.find(t => t.name === b.name + '.quaternion'));
  if (!L || !R) return null;
  const n = 24,
    v = new Vector3(),
    q = new Quaternion(),
    ik = [L, R].map(t => t.createInterpolant()),
    oya = new Quaternion(),
    ne = m.ne.getWorldQuaternion(new Quaternion()).invert();
  l.parent.getWorldQuaternion(oya).premultiply(ne);
  let a = 0,
    b = 0;
  for (let i = 0; i < n; i++) {
    const z = [l, r].map((o, k) => {
      q.fromArray(ik[k].evaluate((clip.duration * i) / n));
      return v
        .copy(m.H[k ? 'RightLeg' : 'LeftLeg'].position)
        .normalize()
        .applyQuaternion(q)
        .applyQuaternion(oya).z;
    });
    a += (z[0] - z[1]) * Math.cos((2 * Math.PI * i) / n);
    b += (z[0] - z[1]) * Math.sin((2 * Math.PI * i) / n);
  }
  return (Math.atan2(b, a) / (2 * Math.PI) + 1) % 1;
}

const _j = new Vector3(),
  _s = new Vector3(),
  _t = new Vector3(),
  _w = new Quaternion(),
  _o = new Quaternion(),
  _n = new Quaternion();
// 前腕 b を、軸まわりにひねる。b から見た向き sode（袖の垂れる側）が、体から見た下へ、いちばん近づく所まで
function tarasu(b, saki, sode, soto, q) {
  b.getWorldQuaternion(_w);
  _j.copy(saki.position).normalize().applyQuaternion(_w);
  _s.copy(sode).applyQuaternion(_w).projectOnPlane(_j).normalize();
  _t.set(0.5 * soto, -1, -0.25)
    .applyQuaternion(q)
    .projectOnPlane(_j)
    .normalize(); // すこし外と後ろへ。真下にすると、腕が真上を通るときに行き先が定まらず、袖が一瞬で返る
  _n.setFromUnitVectors(_s, _t);
  if (_s.dot(_t) < -0.999) _n.setFromAxisAngle(_j, Math.PI);
  _w.premultiply(_n);
  b.parent.getWorldQuaternion(_o);
  b.quaternion.copy(_o.invert().multiply(_w));
  b.updateWorldMatrix(false, true);
}

// 公式の動きが、歩いても走っても手を前で組んだままの御霊（トバリ・ヤーマ・カルマ）の、腕をほどく。
//   手に物を持つ御霊（名簿の motsu）は、持つ右手と、両手で持つ立ち姿をそのままにして、左手だけ動かす
//   この三人の袖は、手を組んだ形で固まっている。腕を真下へ下ろすと、袖が横へ跳ね上がるので、下を向く前腕はすこし前へ持ち上げ、
//   袖がいつも下へ垂れるように、前腕をひねる
//   袖の無い御霊（カルマ）は、録ったままに下ろす
const AGERU = new Vector3(0.45, 0.5, 0.4);
// 袖が広いか。前腕についてくる点が、前腕の線から丈の一割より遠くにあるか
function sodeHiroi(m) {
  const [b, c] = [m.H.LeftForeArm, m.H.LeftHand],
    p = new Vector3(),
    e = b.localToWorld(new Vector3()),
    j = c.localToWorld(new Vector3()).sub(e).normalize();
  for (const o of m.mesh) {
    const i = o.isSkinnedMesh ? o.skeleton.bones.indexOf(b) : -1;
    if (i < 0) continue;
    const {skinIndex: si, skinWeight: sw} = o.geometry.attributes;
    for (let n = 0; n < si.count; n++) {
      let w = 0;
      for (let k = 0; k < 4; k++) if (si.getComponent(n, k) === i) w += sw.getComponent(n, k);
      if (w < 0.6) continue;
      o.localToWorld(o.getVertexPosition(n, p)).sub(e);
      if (p.addScaledVector(j, -p.dot(j)).length() > m.take * 0.1) return true;
    }
  }
  return false;
}
export function kumiHodoki(m) {
  const sode = {},
    tachi = m.clips.Flow_Idle || m.clips.Idle,
    gawa = m.hito.motsu ? ['Left'] : ['Right', 'Left'];
  if (!tachi) return;
  // 袖の垂れる側は、手を組んだ立ち姿で真下だった側
  let hiroi = false;
  kakinaosu(m, tachi, ['RightForeArm', 'LeftForeArm'], (u, q) => {
    if (u) return;
    for (const o of m.mesh) o.skeleton && o.skeleton.update();
    hiroi = sodeHiroi(m);
    for (const g of gawa)
      sode[g] = new Vector3(0, -1, 0).applyQuaternion(q).applyQuaternion(m.H[g + 'ForeArm'].getWorldQuaternion(new Quaternion()).invert());
  });
  const v = new Vector3(),
    w = new Vector3(),
    mage = new Quaternion();
  for (const na in UGOKI) {
    const clip = m.clips[na],
      d = UGOKI[na];
    if (!clip || (m.hito.motsu && na === 'Flow_Idle')) continue;
    if (m.hito.omori && /Punch|Palm/.test(na)) continue; // 構えた左手が、抱えた鉄球をまたいでしまう
    const ashi = d.ashi === undefined ? null : ashiNoHajime(m, clip),
      A = {Right: toku(d.R), Left: toku(d.L)};
    m.clips[na] = kakinaosu(
      m,
      clip,
      gawa.flatMap(g => [g + 'Arm', g + 'ForeArm', g + 'Hand']),
      (u, q) => {
        const t = ashi === null ? u : u - ashi + d.ashi;
        for (const g of gawa) {
          const [ue, mae, te] = ['Arm', 'ForeArm', 'Hand'].map(b => m.H[g + b]),
            muku = (b, c) => mukeru(b, c, [v.x * (g === 'Left' ? 1 : -1), v.y, v.z], 1, q),
            yomi = k => yomitoru(A[g], t, k, ashi !== null, v);
          yomi(0);
          muku(ue, mae);
          w.copy(yomi(1));
          if (hiroi) v.addScaledVector(AGERU, Math.min(1, Math.max(0, -v.y / 0.7))).normalize();
          mage.setFromUnitVectors(w, v);
          muku(mae, te);
          if (hiroi) tarasu(mae, te, sode[g], g === 'Left' ? 1 : -1, q);
          yomi(2).applyQuaternion(mage);
          muku(te, m.teMuki[g + 'Hand'] || m.H[g + 'HandMiddle1']);
        }
      }
    );
  }
}
