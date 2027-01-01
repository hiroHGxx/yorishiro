// 動きの手直し — モデルに入っている動きのうち、腕だけを書きなおした動きを作る
import {AnimationClip, AnimationMixer, LoopOnce, MathUtils, Matrix3, Matrix4, Quaternion, QuaternionKeyframeTrack, Vector3} from 'three';
import {mukeru} from './kata.js';
import {SEI} from './mitama.js';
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

// 腕の動きの控え（scripts/build-ugoki.mjs が作る）を読む。n コマ × [上腕, 前腕, 手（, 掌の向き）] × [外, 上, 正面]
const toku = s => Int8Array.from(atob(s), c => c.charCodeAt(0));
// 控えの u（0〜1）の所の、k 番めの骨の向き。めぐる動きは、終わりから始まりへつなぐ
function yomitoru(a, u, k, meguru, v, haba = 9) {
  const n = a.length / haba,
    f = n < 2 ? 0 : meguru ? (((u % 1) + 1) % 1) * n : u * (n - 1),
    i = Math.min(Math.floor(f), n - 1),
    j = meguru ? (i + 1) % n : Math.min(i + 1, n - 1),
    w = f - i;
  for (let x = 0; x < 3; x++) v.setComponent(x, a[i * haba + k * 3 + x] * (1 - w) + a[j * haba + k * 3 + x] * w);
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
// 骨 b を、軸（b から saki へ）まわりにひねる。b から見た向き sode（袖の垂れる側・掌）が、体から見た向き (x, y, z) へ、いちばん近づく所まで
function tarasu(b, saki, sode, q, x, y, z) {
  b.getWorldQuaternion(_w);
  _j.copy(saki.position || saki)
    .normalize()
    .applyQuaternion(_w);
  _s.copy(sode).applyQuaternion(_w).projectOnPlane(_j).normalize();
  _t.set(x, y, z).applyQuaternion(q).projectOnPlane(_j).normalize();
  _n.setFromUnitVectors(_s, _t);
  if (_s.dot(_t) < -0.999) _n.setFromAxisAngle(_j, Math.PI);
  _w.premultiply(_n);
  b.parent.getWorldQuaternion(_o);
  b.quaternion.copy(_o.invert().multiply(_w));
  b.updateWorldMatrix(false, true);
}

// 公式の動きが、歩いても走っても手を前で組んだままの御霊（トバリ・ヤーマ・カルマ）の、腕をほどく。
//   手に物を持つ御霊（名簿の motsu）は、持つ右手と、両手で持つ立ち姿をそのままにして、左手だけ動かす
//   控えは二組。sode: 袖の広い御霊（トバリ・ヤーマ）。袖が手を組んだ形で固まっているので、前腕をいつも寝かせぎみにした動き。
//   hada: 袖の無い御霊（カルマ）。録ったままの動き。どちらも前腕をひねって、袖がいつも下へ垂れるようにする
// 袖が広いか。前腕についてくる点が、前腕の線から、背丈の13%より遠くにあるか（トバリ39%・ヤーマ20%・カルマの籠手8%）。
// 背丈は、いまの縮め方から割り出す（書きなおしのあいだは、丈の指定が外れている）
function sodeHiroi(m) {
  const [b, c] = [m.H.LeftForeArm, m.H.LeftHand],
    p = new Vector3(),
    e = b.localToWorld(new Vector3()),
    j = c.localToWorld(new Vector3()).sub(e).normalize(),
    kagiri = 0.13 * SEI * m.karada.getWorldScale(new Vector3()).y;
  for (const o of m.mesh) {
    const i = o.isSkinnedMesh ? o.skeleton.bones.indexOf(b) : -1;
    if (i < 0) continue;
    const {skinIndex: si, skinWeight: sw} = o.geometry.attributes;
    for (let n = 0; n < si.count; n++) {
      let w = 0;
      for (let k = 0; k < 4; k++) if (si.getComponent(n, k) === i) w += sw.getComponent(n, k);
      if (w < 0.6) continue;
      o.localToWorld(o.getVertexPosition(n, p)).sub(e);
      if (p.addScaledVector(j, -p.dot(j)).length() > kagiri) return true;
    }
  }
  return false;
}
// 掌の向き（手の骨から見た向き）。手の点のいちばん薄い向きで、手を組んだ立ち姿で体の側を向くほう。平たく伸びた手（トバリ）と開いた手（カルマ）は、指を軽く丸める。握った手（ヤーマ）はそのまま
const MARUMI = 0.75; // 指の付け根から先までで曲げる角（rad）。ほかの御霊の、力を抜いた手くらい
function tehira(m, g, q, hiroi) {
  const te = m.H[g + 'Hand'],
    saki = m.teMuki[g + 'Hand'];
  if (!saki) return null;
  const ko = new Set();
  te.traverse(b => ko.add(b));
  let P = [],
    moto = null;
  for (const o of m.mesh) {
    const t = o.isSkinnedMesh ? o.skeleton.bones.indexOf(te) : -1;
    if (t < 0 || !/skin|porcelain/i.test([].concat(o.material)[0].name)) continue;
    const {position: p, skinIndex: si, skinWeight: sw} = o.geometry.attributes,
      uchi = o.skeleton.bones.map(b => ko.has(b)),
      T = new Matrix4().multiplyMatrices(o.skeleton.boneInverses[t], o.bindMatrix),
      L = [];
    for (let i = 0; i < p.count; i++) {
      let w = 0;
      for (let j = 0; j < 4; j++) if (uchi[si.getComponent(i, j)]) w += sw.getComponent(i, j);
      if (w > 0.9) L.push([i, new Vector3().fromBufferAttribute(p, i).applyMatrix4(T)]);
    }
    if (L.length > P.length) [P, moto] = [L, {o, T}];
  }
  if (P.length < 50) return null;
  // 手の軸に垂直な面で、点の広がりがいちばん小さい向き
  const u = new Vector3(0, 0, 1).cross(saki).normalize(),
    w = saki.clone().cross(u),
    c = P.reduce((a, [, v]) => a.add(v), new Vector3()).divideScalar(P.length);
  let [uu, uw, ww, ss] = [0, 0, 0, 0];
  const d = new Vector3();
  for (const [, v] of P) {
    d.copy(v).sub(c);
    const [a, b] = [d.dot(u), d.dot(w)];
    uu += a * a;
    uw += a * b;
    ww += b * b;
    ss += d.dot(saki) ** 2;
  }
  const kaku = 0.5 * Math.atan2(2 * uw, uu - ww) + Math.PI / 2,
    hira = u.multiplyScalar(Math.cos(kaku)).addScaledVector(w, Math.sin(kaku));
  const usui = uu * Math.cos(kaku) ** 2 + 2 * uw * Math.cos(kaku) * Math.sin(kaku) + ww * Math.sin(kaku) ** 2;
  if (new Vector3(0, 0, -1).applyQuaternion(q).dot(d.copy(hira).applyQuaternion(te.getWorldQuaternion(new Quaternion()))) < 0) hira.negate();
  if (!m.maruZumi && (!hiroi || Math.sqrt(usui / ss) < 0.4)) marumeru(moto.o, moto.T, P, saki, hira);
  return hira;
}
function marumeru(o, T, P, saki, hira) {
  const G = o.geometry;
  G.userData.maru ||= new Set();
  if (G.userData.maru.has(P[0][0])) return; // 形は、同じ御霊のあいだで使い回される
  G.userData.maru.add(P[0][0]);
  const S = P.map(([, v]) => v.dot(saki)),
    [lo, hi] = [Math.min(...S), Math.max(...S)],
    ne = lo + (hi - lo) * 0.42, // 指の付け根
    L = hi - ne,
    moto = new Matrix4().copy(T).invert(),
    jiku = saki.clone().cross(hira),
    naka = P.reduce((a, [, v]) => a + v.dot(hira), 0) / P.length,
    v = new Vector3(),
    k = new Quaternion(),
    R = new Matrix3().setFromMatrix4(T),
    Ri = new Matrix3().setFromMatrix4(moto),
    {position: p, normal: h} = G.attributes;
  P.forEach(([i, x], j) => {
    const s = S[j] - ne;
    if (s <= 0) return;
    const a = (MARUMI * s) / L,
      r = L / MARUMI,
      t = x.dot(hira) - naka;
    v.copy(x)
      .addScaledVector(saki, -s + (r - t) * Math.sin(a))
      .addScaledVector(hira, -t + r - (r - t) * Math.cos(a));
    p.setXYZ(i, ...v.applyMatrix4(moto).toArray());
    k.setFromAxisAngle(jiku, a);
    if (h) h.setXYZ(i, ...v.fromBufferAttribute(h, i).applyMatrix3(R).applyQuaternion(k).applyMatrix3(Ri).normalize().toArray()); // prettier-ignore
  });
  p.needsUpdate = true;
  if (h) h.needsUpdate = true;
}
// SHIGUSA と同じ体にする御霊（karada.js）は、指の関節を作る前に、左手だけを丸めておく（SHIGUSA のカルマは、右手に鉄球を持つ体としてここを通っている）
export function hidariMaru(m) {
  tehira(m, 'Left', new Quaternion(), false);
  m.maruZumi = true;
}
export function kumiHodoki(m) {
  const sode = {},
    hira = {},
    tachi = m.clips.Flow_Idle || m.clips.Idle,
    gawa = m.hito.motsu ? ['Left'] : ['Right', 'Left'];
  if (!tachi) return;
  // 袖の垂れる側は、手を組んだ立ち姿で真下だった側
  let hiroi = false;
  kakinaosu(m, tachi, ['RightForeArm', 'LeftForeArm'], (u, q) => {
    if (u) return;
    for (const o of m.mesh) o.skeleton && o.skeleton.update();
    hiroi = m.sodeHiroi ?? sodeHiroi(m); // 袖を作り直した御霊（karada.js）は、作り直す前に見分けてある
    for (const g of gawa) hira[g] = (m.teHira && m.teHira[g]) || tehira(m, g, q, hiroi);
    for (const g of gawa)
      sode[g] = new Vector3(0, -1, 0).applyQuaternion(q).applyQuaternion(m.H[g + 'ForeArm'].getWorldQuaternion(new Quaternion()).invert());
  });
  const v = new Vector3(),
    KUMI = hiroi ? UGOKI.sode : UGOKI.hada;
  for (const na in KUMI) {
    const clip = m.clips[na],
      d = (m.hito.motsu ? KUMI : {...KUMI, Flow_Wave: UGOKI.sode.Flow_Wave})[na], // 素手のカルマの手ふりは、袖の控えで。録ったままの控えは、下ろすときに手首が一瞬で返る（物を持つ体では、立ち姿へ混ぜて隠れていた）
      haba = d.te ? 12 : 9;
    if (!clip || (m.hito.motsu && na === 'Flow_Idle')) continue;
    if (m.hito.omori && /Punch|Palm/.test(na)) continue; // 構えた左手が、抱えた鉄球をまたいでしまう
    const ashi = d.ashi === undefined ? null : ashiNoHajime(m, clip),
      A = {Right: toku(d.R), Left: toku(d.L)},
      motsu = m.hito.motsu && na === 'Flow_Wave' ? clip.duration : 0; // 物を持つ御霊の手ふりは、両手で持つ立ち姿から上げて、そこへ戻す（腕をいちど真下へ落とさない）
    m.clips[na] = kakinaosu(
      m,
      clip,
      gawa.flatMap(g => [g + 'Arm', g + 'ForeArm', g + 'Hand']),
      (u, q) => {
        const t = ashi === null ? u : u - ashi + d.ashi;
        for (const g of gawa) {
          const [ue, mae, te] = ['Arm', 'ForeArm', 'Hand'].map(b => m.H[g + b]),
            muku = (b, c) => mukeru(b, c, [v.x * (g === 'Left' ? 1 : -1), v.y, v.z], 1, q),
            moto = [ue, mae, te].map(b => b.quaternion.clone()),
            yomi = k => yomitoru(A[g], t, k, ashi !== null, v, haba);
          yomi(0);
          muku(ue, mae);
          yomi(1);
          muku(mae, te);
          const soto = g === 'Left' ? 1 : -1,
            saki = m.teMuki[g + 'Hand'] || m.H[g + 'HandMiddle1'];
          if (hiroi) tarasu(mae, te, sode[g], q, 0.5 * soto, -1, -0.25); // すこし外と後ろへ。真下にすると、腕が真上を通るときに行き先が定まらず、袖が一瞬で返る
          yomi(2);
          muku(te, saki);
          if (d.te && hira[g]) tarasu(te, saki, hira[g], q, yomi(3).x * soto, v.y, v.z);
          if (motsu) {
            const w = MathUtils.smootherstep(u * motsu, 0, 0.6) * (1 - MathUtils.smootherstep(u * motsu, motsu - 0.95, motsu - 0.15));
            [ue, mae, te].forEach((b, k) => b.quaternion.slerp(moto[k], 1 - w));
          }
        }
      }
    );
  }
}
