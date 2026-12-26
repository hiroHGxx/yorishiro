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

// 骨 b を、子 c の向きが dir（体の座標。+X=本人の左, +Y=上, +Z=正面）になるよう w だけ寄せる
export function mukeru(b, c, dir, w, bodyQ) {
  if (!b || !c || w <= 0) return;
  b.updateWorldMatrix(true, false);
  c.updateWorldMatrix(false, false);
  _p.setFromMatrixPosition(b.matrixWorld);
  _c.setFromMatrixPosition(c.matrixWorld).sub(_p).normalize();
  _d.set(dir[0], dir[1], dir[2]).normalize().applyQuaternion(bodyQ);
  _q.setFromUnitVectors(_c, _d);
  _i.identity().slerp(_q, w);
  b.getWorldQuaternion(_w);
  b.parent.getWorldQuaternion(_pq);
  b.quaternion.copy(_pq.invert().multiply(_i.multiply(_w)));
  b.updateWorldMatrix(false, true);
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
  // 手拍子（二拍めと四拍め）
  byoushi: b => {
    const o = Math.pow(Math.abs(cos((PI * b) / 2)), 0.7),
      t = [
        maze([0.34, -0.5, 0.8], [0.8, -0.16, 0.58], o),
        maze([-0.98, 0.3, 0.34], [0.36, 0.56, 0.74], o),
        maze([-0.55, 0.8, 0.3], [0.26, 0.9, 0.35], o),
      ];
    return ryoude(t, t);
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
  // 胸の前から、ひらく（二拍で開き、二拍で戻す）。大きな筆を握る御霊は、半ばまでしか閉じない（筆と袖が、顔を隠すので）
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
export const SHIGUSA = [
  {id: 'te', na: '手をふる', clip: ['Flow_Wave', 'Wave'], naraba: 'furu', once: 1, me: 1},
  {id: 'rei', na: 'おじぎ', clip: ['Flow_Bow', 'Bow'], once: 1, me: 0.1},
  {id: 'kyoshu', na: '手をあげる', sugata: 'kyoshu', hold: 1, me: 1},
  {id: 'banzai', na: 'ばんざい', sugata: 'banzai', hold: 1, me: 1},
  {id: 'hoho', na: 'ほおに手', sugata: 'hoho', hold: 1, me: 1},
  {id: 'koshi', na: '腰に手', sugata: 'koshi', hold: 1, me: 1},
  {id: 'hiroge', na: '手をひろげる', sugata: 'hiroge', hold: 1, me: 1},
  {id: 'yubi', na: 'ゆびさす', sugata: 'yubi', hold: 1, me: 0.6},
  {id: 'suwaru', na: '腰をおろす', clip: ['Sit_Hold_ClothingClearance_Draft', 'Sit_ClothingClearance_Draft', 'Sit_Hold'], loop: 1, me: 0.8},
  {id: 'haneru', na: 'ぴょんと跳ねる', waza: 'haneru', once: 1, me: 1},
  {id: 'mawaru', na: 'くるりと回る', waza: 'mawaru', once: 1, me: 0},
  {id: 'unazuku', na: 'うなずく', waza: 'unazuku', once: 1, me: 1},
  {id: 'ashibumi', na: '足ぶみ', clip: ['Flow_Walk', 'Walk'], loop: 1, me: 0.7},
  {id: 'kakeashi', na: '駆け足', clip: ['Flow_Run'], loop: 1, me: 0.5},
  {id: 'mai', na: '小さな舞', clip: ['Flow_Dance'], loop: 1, me: 0.7, mai: 1},
  {id: 'ashidori', na: 'ゆるい足どり', clip: ['Flow_Step'], loop: 1, me: 0.8, mai: 1},
  {id: 'in', na: '印を結ぶ', clip: ['Flow_Spell'], once: 1, me: 0.5},
  {id: 'tachi', na: 'ひと太刀', clip: ['Flow_Slash'], once: 1, me: 0.2},
  {id: 'mitachi', na: '三つの太刀', clip: ['Flow_TripleSlash'], once: 1, me: 0.2},
  {id: 'ken', na: '拳', clip: ['Flow_PunchCombo'], once: 1, me: 0.3},
  {id: 'tanagokoro', na: '掌', clip: ['Flow_Palm'], once: 1, me: 0.4},
];
export const SHIGUSA_BY = Object.fromEntries(SHIGUSA.map(s => [s.id, s]));
