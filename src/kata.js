// 型 — しぐさの一覧と、骨を直に向けて作る決め姿
//
// しぐさは三通り。
//   clip … モデルに入っている動き（先に見つかった名前を使う）
//   sugata … 骨の向きを計算で決める決め姿（立ち姿の上に重ねる。体格が違っても同じ形になる）
//   waza … 根もとを動かす小さな動き（跳ねる・回る・うなずく）
import {Vector3, Quaternion} from 'three';

const _p = new Vector3(),
  _c = new Vector3(),
  _d = new Vector3(),
  _q = new Quaternion(),
  _w = new Quaternion(),
  _pq = new Quaternion(),
  _i = new Quaternion();

// 骨 b を、子 c の向きが dir（体の座標。+X=本人の左, +Y=上, +Z=正面）になるよう w だけ寄せる。c は子の骨か、骨 b から見た向き（Vector3）
export function mukeru(b, c, dir, w, bodyQ) {
  if (!b || !c || w <= 0) return;
  b.updateWorldMatrix(true, false);
  if (c.isVector3) _c.copy(c).applyQuaternion(b.getWorldQuaternion(_w));
  else {
    c.updateWorldMatrix(false, false);
    _p.setFromMatrixPosition(b.matrixWorld);
    _c.setFromMatrixPosition(c.matrixWorld).sub(_p).normalize();
  }
  _d.set(dir[0], dir[1], dir[2]).normalize().applyQuaternion(bodyQ);
  _q.setFromUnitVectors(_c, _d);
  _i.identity().slerp(_q, w);
  b.getWorldQuaternion(_w);
  b.parent.getWorldQuaternion(_pq);
  b.quaternion.copy(_pq.invert().multiply(_i.multiply(_w)));
  b.updateWorldMatrix(false, true);
}
// 向き a から b へ、u だけ回したところ（近いほうの弧で）
export function magaru(a, b, u, out) {
  _c.fromArray(a).normalize();
  _d.fromArray(b).normalize();
  _q.setFromUnitVectors(_c, _d);
  _c.applyQuaternion(_i.identity().slerp(_q, u)).toArray(out);
}

// 両手を、胸の前でちょうど合わせる腕の向き。腕の長さと肩の幅は御霊ごとに違うので、いまの肩の位置から、ひじの曲げを解く
// 返すのは [右, 左]。それぞれ [上腕, 前腕, 手] で、x は体の外側を正とする（ude と同じ）
const TE_UE = [-0.1, 0.86, 0.5];
function awase(m) {
  const H = m.H,
    ichi = b => new Vector3().setFromMatrixPosition(b.matrixWorld),
    q = new Quaternion();
  m.ne.getWorldQuaternion(q).invert();
  const kata = ['Right', 'Left'].map(n => {
      const g = H[n + 'HandMiddle1'] || H[n + 'HandIndex1'],
        [a, b, c, d] = [H[n + 'Arm'], H[n + 'ForeArm'], H[n + 'Hand'], g].map(b => (b ? ichi(b) : null));
      return {a: a.clone().applyQuaternion(q), l1: a.distanceTo(b), l2: b.distanceTo(c), l3: d ? c.distanceTo(d) : 0};
    }),
    naka = kata[0].a.clone().add(kata[1].a).multiplyScalar(0.5);
  return kata.map(({a, l1, l2, l3}, i) => {
    const s = i ? L : R,
      l = l1 + l2,
      te = new Vector3(TE_UE[0] * s, TE_UE[1], TE_UE[2]).normalize();
    // 手首の行き先。高さは肩のすこし下、前へは、ひじがほどよく曲がる所まで
    const w = new Vector3(naka.x + s * 0.022 * m.s, naka.y - 0.12 * l, naka.z).addScaledVector(te, -l3);
    const yoko = Math.hypot(w.x - a.x, w.y - a.y);
    w.z = a.z + Math.max(0.42 * l, Math.sqrt(Math.max(0, (0.84 * l) ** 2 - yoko * yoko)));
    const e = w.clone().sub(a),
      d = Math.min(e.length(), 0.985 * l);
    e.normalize();
    const t = (l1 * l1 - l2 * l2 + d * d) / (2 * d),
      p = new Vector3(s, -0.75, -0.1);
    p.addScaledVector(e, -p.dot(e)).normalize();
    const hiji = e
        .clone()
        .multiplyScalar(t)
        .addScaledVector(p, Math.sqrt(Math.max(0, l1 * l1 - t * t))),
      mae = e.clone().multiplyScalar(d).sub(hiji);
    return [hiji, mae, te].map(v => {
      v.normalize();
      return [v.x * s, v.y, v.z];
    });
  });
}

// 決め姿: [骨, 子, 向き] の並び。左右は本人から見た左右（+X が本人の左）
const R = -1,
  L = 1;
const ude = (s, a, b, c) => {
  const n = s === R ? 'Right' : 'Left';
  const m = v => [v[0] * s, v[1], v[2]];
  const o = [
    [n + 'Arm', n + 'ForeArm', m(a)],
    [n + 'ForeArm', n + 'Hand', m(b)],
  ];
  if (c) o.push([n + 'Hand', n + 'HandMiddle1', m(c)]);
  return o;
};
export const SUGATA = {
  kyoshu: ude(R, [0.74, 0.1, 0.4], [0.34, 0.92, 0.3], [0.06, 1, 0.12]),
  banzai: [...ude(R, [0.86, 0.38, 0.22], [0.42, 0.92, 0.2], [0.2, 1, 0.1]), ...ude(L, [0.86, 0.38, 0.22], [0.42, 0.92, 0.2], [0.2, 1, 0.1])],
  hiroge: [...ude(R, [0.8, -0.5, 0.34], [0.72, 0.3, 0.62], [0.8, 0.36, 0.46]), ...ude(L, [0.8, -0.5, 0.34], [0.72, 0.3, 0.62], [0.8, 0.36, 0.46])],
  hoho: [...ude(R, [0.6, -0.3, 0.72], [-0.1, 0.9, 0.42], [-0.32, 0.92, 0.1]), ...ude(L, [0.6, -0.3, 0.72], [-0.1, 0.9, 0.42], [-0.32, 0.92, 0.1])],
  hidarihoho: ude(L, [0.6, -0.3, 0.72], [-0.1, 0.9, 0.42], [-0.32, 0.92, 0.1]), // 右手に鉄球を持つ御霊（カルマ。名簿の omori）は、左手だけ。両手だと、球が顔を隠す
  koshi: [
    ...ude(R, [0.8, -0.6, -0.12], [-0.5, -0.72, 0.42], [-0.7, -0.5, 0.4]),
    ...ude(L, [0.8, -0.6, -0.12], [-0.5, -0.72, 0.42], [-0.7, -0.5, 0.4]),
  ],
  yubi: [...ude(R, [0.55, 0.28, 0.8], [0.4, 0.42, 0.82], [0.4, 0.4, 0.82]), ...ude(L, [0.8, -0.6, -0.12], [-0.5, -0.72, 0.42], [-0.7, -0.5, 0.4])],
};

// 振 — 舞のあいだの腕。拍 b（小節の頭が 0）から、腕の向きをそのつど決める。左右の並びは SUGATA と同じ
//   ゆれの端が、ちょうど拍に来るようにしてある（cos(πb) は、拍ごとに左右が入れ替わる）
const cos = Math.cos,
  PI = Math.PI,
  nameraka = (a, b, v) => {
    v = Math.min(1, Math.max(0, (v - a) / (b - a)));
    return v * v * (3 - 2 * v);
  };
const maze = (p, q, w) => p.map((v, i) => v + (q[i] - v) * w);
const ryoude = (r, l) => [...ude(R, ...r), ...ude(L, ...l)];
const KOSHI = [
    [0.8, -0.6, -0.12],
    [-0.5, -0.72, 0.42],
    [-0.7, -0.5, 0.4],
  ],
  TSUKI = [
    [0.84, 0.44, 0.3],
    [0.6, 0.78, 0.26],
    [0.5, 0.86, 0.2],
  ],
  HIRAKI = [
    [0.8, -0.16, 0.58],
    [0.36, 0.56, 0.74],
    [0.26, 0.9, 0.35],
  ],
  SAGE = [
    [0.62, -0.62, 0.28],
    [0.66, -0.5, 0.5],
    [0.7, -0.4, 0.5],
  ];
export const FURI = {
  // 両手を上げて、左右へゆらす（頭が大きいので、腕は外へひらいて上げる）
  yura: b => {
    const k = cos(PI * b) * 0.38,
      t = s => [
        [0.86 + k * s * 0.2, 0.36 + k * s * -0.12, 0.24],
        [0.46 + k * s, 0.9, 0.22],
        [0.26 + k * s * 1.25, 0.95, 0.16],
      ];
    return ryoude(t(-1), t(1));
  },
  // 両手をそろえて、右から左へ流す（四拍で一方へ）
  nagashi: b => {
    const k = cos((PI * b) / 4),
      y = 0.1 * cos(PI * b),
      t = s => {
        const saki = Math.max(0, k * s),
          x = k * s;
        return [
          [0.42 + x * 0.62, -0.18 + saki * 0.42 + y, 0.62],
          [0.12 + x * 0.95, 0.12 + saki * 0.4 + y, 0.6],
          [x * 1.1, 0.3 + saki * 0.3 - y, 0.55],
        ];
      };
    return ryoude(t(-1), t(1));
  },
  // 手拍子（二拍めと四拍め）。大きな筆や鉄球を持つ御霊は、それを外に掲げたまま、空いた手だけで拍を取る
  byoushi: (b, fude, m) => {
    const o = Math.min(1, Math.max(0, (Math.pow(Math.abs(cos((PI * b) / 2)), 0.7) - 0.26) / 0.74)), // 合わせた形で、ほんの少し止まる（腕は遅れてついてくるので、止まらないと届ききらない）
      [r, l] = awase(m).map((t, i) => t.map((v, j) => maze(v, HIRAKI[j], fude ? (i ? 0.3 + o * 0.7 : 1) : o)));
    if (fude) r.forEach(v => (v[1] += 0.12 * cos(PI * b)));
    return ryoude(r, l);
  },
  // 月をさす（四拍ごとに左右を替える）
  tsuki: b => {
    const q = ((b % 8) + 8) % 8,
      w = q < 4 ? nameraka(0, 0.7, q) : 1 - nameraka(4, 4.7, q),
      hane = 0.06 * cos(PI * 2 * b),
      T = TSUKI.map(v => [v[0], v[1] + hane, v[2]]);
    return ryoude(
      KOSHI.map((v, i) => maze(v, T[i], w)),
      KOSHI.map((v, i) => maze(T[i], v, w))
    );
  },
  // 胸の前から、ひらく（二拍で開き、二拍で戻す）。大きな筆や鉄球を持つ御霊は、半ばまでしか閉じない（顔を隠すので）
  hiraki: (b, fude) => {
    const u = 0.5 - 0.5 * cos((PI * b) / 2),
      o = fude ? 0.5 + u / 2 : u,
      y = 0.08 * cos(PI * b),
      t = [
        [0.5 + 0.42 * o, -0.4 + 0.34 * o + y, 0.7 - 0.34 * o],
        [-0.42 + 1.3 * o, 0.5 - 0.2 * o + y, 0.74 - 0.3 * o],
        [-0.2 + 1.05 * o, 0.75 - 0.4 * o, 0.5],
      ];
    return ryoude(t, t);
  },
  // 片手ずつ、すくい上げる
  sukui: b => {
    const t = f => {
      const u = 0.5 - 0.5 * cos((PI * (b + f)) / 2);
      return SAGE.map((v, i) =>
        maze(
          v,
          [
            [0.72, 0.34, 0.5],
            [0.34, 0.86, 0.4],
            [0.1, 0.96, 0.26],
          ][i],
          u
        )
      );
    };
    return ryoude(t(0), t(2));
  },
};

// 腕が拍についてくる速さ（書いてないものは 13）
export const FURI_HAYASA = {byoushi: 22};

// 振のあいだの、体のひねり
export const HINERI = {
  nagashi: b => cos((PI * b) / 4) * 0.34,
  sukui: b => cos((PI * b) / 2) * 0.16,
  tsuki: b => {
    const q = ((b % 8) + 8) % 8;
    return (nameraka(0, 0.8, q) - nameraka(4, 4.8, q)) * -0.3 + 0.15;
  },
};

// しぐさの帳面。once=一度で立ち姿に戻る／loop=つづける／hold=形を保つ
// me: 動きのあいだ、こちらを見る強さ（0〜1）
// ji: 自作の動き（ugoki/・SHIGUSA 製）がある御霊では、こちらの決めごとに替える。自作だけのしぐさは、clip も sugata も書かない
export const SHIGUSA = [
  {id: 'te', na: '手をふる', clip: ['Flow_Wave', 'Wave'], naraba: 'furu', once: 1, me: 1, ji: {clip: ['J_te'], me: 0.6}},
  {id: 'rei', na: 'おじぎ', clip: ['Flow_Bow', 'Bow'], once: 1, me: 0.1, ji: {clip: ['J_rei']}},
  {id: 'kyoshu', na: '手をあげる', sugata: 'kyoshu', hold: 1, me: 1, ji: {clip: ['J_ageru'], sugata: null, me: 0.6}},
  {id: 'banzai', na: 'ばんざい', sugata: 'banzai', hold: 1, me: 1},
  {id: 'hoho', na: 'ほおに手', sugata: 'hoho', hold: 1, me: 1},
  {id: 'koshi', na: '腰に手', sugata: 'koshi', hold: 1, me: 1},
  {id: 'hiroge', na: '手をひろげる', sugata: 'hiroge', hold: 1, me: 1},
  {id: 'yubi', na: 'ゆびさす', sugata: 'yubi', hold: 1, me: 0.6, ji: {clip: ['J_yubi'], sugata: null, hold: 0, once: 1, me: 0.3}},
  {id: 'suwaru', na: '腰をおろす', clip: ['Sit_Hold_ClothingClearance_Draft', 'Sit_ClothingClearance_Draft', 'Sit_Hold'], loop: 1, me: 0.8, ji: {clip: ['J_suwaru_a'], loop: 0, hold: 1, me: 0.5}},
  {id: 'haneru', na: 'ぴょんと跳ねる', waza: 'haneru', once: 1, me: 1},
  {id: 'mawaru', na: 'くるりと回る', waza: 'mawaru', once: 1, me: 0},
  {id: 'unazuku', na: 'うなずく', waza: 'unazuku', once: 1, me: 1, ji: {clip: ['J_unazuku'], me: 0.3}},
  {id: 'hakushu', na: '拍手', once: 1, me: 0.5, ji: {clip: ['J_hakushu']}},
  {id: 'yorokobu', na: '喜ぶ', once: 1, me: 0.4, ji: {clip: ['J_yorokobu'], kao: 'H'}},
  {id: 'ashibumi', na: '足ぶみ', clip: ['Flow_Walk', 'Walk'], loop: 1, me: 0.7, ji: {clip: ['J_odayaka'], me: 0.4}},
  {id: 'kakeashi', na: '駆け足', clip: ['Flow_Run'], loop: 1, me: 0.5, ji: {clip: ['J_hashiru'], me: 0.3}},
  {id: 'mai', na: '小さな舞', clip: ['Flow_Dance'], loop: 1, me: 0.7, mai: 1},
  {id: 'ashidori', na: 'ゆるい足どり', clip: ['Flow_Step'], loop: 1, me: 0.8, mai: 1},
  {id: 'in', na: '印を結ぶ', clip: ['Flow_Spell'], once: 1, me: 0.5},
  {id: 'tachi', na: 'ひと太刀', clip: ['Flow_Slash'], once: 1, me: 0.2},
  {id: 'mitachi', na: '三つの太刀', clip: ['Flow_TripleSlash'], once: 1, me: 0.2},
  {id: 'ken', na: '拳', clip: ['Flow_PunchCombo'], once: 1, me: 0.3},
  {id: 'tanagokoro', na: '掌', clip: ['Flow_Palm'], once: 1, me: 0.4},
];
export const SHIGUSA_BY = Object.fromEntries(SHIGUSA.map(s => [s.id, s]));
