// src/data/ugoki.json を作る。公式の動きのうち「手を前で組んだまま」に作られているものへ当てる、腕の動きの控え（向きだけ・数KB）
//   node scripts/build-ugoki.mjs
// もとは二つ:
//   人の動きを録ったもの … Microsoft Rocketbox（MIT・https://github.com/microsoft/Microsoft-Rocketbox）。歩く・走る・手をふる
//   公式の3D … 於兎の動き。立ち姿・舞・技は、ほとんどの御霊が同じ動きをしているので、腕もそれにそろえる
// 骨の回りではなく「体から見て、腕がどちらを向いているか」を控える。骨の組み方や手足の長さが違っても、そのまま当てられる
import {existsSync, mkdirSync, readFileSync, writeFileSync} from 'node:fs';
import {join} from 'node:path';
import * as T from 'three';
import {dai, NE} from './dai.mjs';

const OKI = join(process.env.KURA_HIKAE || join(NE, '.kura'), 'motion/rocketbox'),
  MOTO = 'https://raw.githubusercontent.com/microsoft/Microsoft-Rocketbox/master/Assets/Animations/all_animations_max_motextr_';
// もとの名、何コマ控えるか、使うところ（秒）。ふる手は左（右手に物を持つ御霊がいる。公式の手ふりも左手）なので、右でふる録りは左右を入れ替える
const HITO = {
  Flow_Walk: {f: 'xy/f_walk_neutral', n: 20},
  Flow_Run: {f: 'xy/f_run_neutral', n: 16},
  Flow_Wave: {f: 'static/f_wave_01', n: 64, kara: 0.6, made: 3, kagami: true, hiraku: true, kaesu: [1.33, 1.67, 3, 0.5]}, // もとは一往復半。ふっている一往復（1.33〜1.67秒）を、0.5秒かけて三度くり返す
};
// ちびは頭が大きい。人の腕の向きのまま手をふると、手が頬に重なるので、上げているあいだだけ外へひらく（ふれ幅も、小さな手でも見えるようにひろげる）
const HIRAKU = [
    [0.75, -0.25, -0.1],
    [0.72, 0.5, -0.3],
    [0.35, 0.45, -0.1],
  ],
  FURIHABA = [2.6, 1.6], // 前腕・手
  KATA = 3; // 肩の動きは、短い腕でも見えるようにひろげる
const KOUSHIKI = {
  Flow_Idle: 1,
  Flow_Dance: 16,
  Flow_Step: 100,
  Flow_PunchCombo: 60,
  Flow_Slash: 42,
  Flow_TripleSlash: 84,
  Flow_Palm: 52,
  Flow_Spell: 54,
};

globalThis.window = globalThis;
globalThis.document = {createElementNS: () => ({})}; // 読む部品が、絵の入れ物を作ろうとする
const {FBXLoader} = await import('three/examples/jsm/loaders/FBXLoader.js');
async function toru(f) {
  const oki = join(OKI, f.split('/')[1] + '.fbx');
  if (!existsSync(oki)) {
    const r = await fetch(MOTO + f + '.max.fbx');
    if (!r.ok) throw new Error(`${f} ${r.status}`);
    mkdirSync(OKI, {recursive: true});
    writeFileSync(oki, Buffer.from(await r.arrayBuffer()));
  }
  const b = readFileSync(oki);
  return new FBXLoader().parse(b.buffer.slice(b.byteOffset, b.byteOffset + b.length), '');
}
// 左右それぞれ [上腕, 前腕, 手] の向き。x は体の外側、y は上、z は正面を正とする
async function hito({f, n, kara = 0, made, kagami, hiraku, kaesu}) {
  const g = await toru(f),
    c = g.animations[0],
    mx = new T.AnimationMixer(g),
    H = {};
  g.traverse(o => (H[o.name] = o));
  mx.clipAction(c).play();
  const oku = t => (mx.setTime(Math.min(t, c.duration - 1e-4)), g.updateMatrixWorld(true)),
    ichi = k => new T.Vector3().setFromMatrixPosition(H['Bip01_' + k].matrixWorld),
    X = new T.Vector3(),
    Y = new T.Vector3(0, 1, 0);
  for (let i = 0; i < 30; i++) {
    oku((c.duration * i) / 30);
    X.add(ichi('L_Thigh').sub(ichi('R_Thigh')).normalize()); // 体の横。腰は歩くたびにねじれるので、ならす
  }
  X.setY(0).normalize();
  const Z = X.clone().cross(Y),
    muki = (s, a, b) => {
      const v = ichi(`${s}_${b}`)
        .sub(ichi(`${s}_${a}`))
        .normalize();
      return [v.dot(X) * (s === 'L' ? 1 : -1), v.dot(Y), v.dot(Z)];
    },
    o = {R: [], L: []},
    ashi = [],
    nagasa = (made ?? c.duration) - kara;
  const toru1 = t => {
    oku(t);
    return [...'RL'].map(s => [muki(s, 'UpperArm', 'Forearm'), muki(s, 'Forearm', 'Hand'), muki(s, 'Hand', 'Finger2')]);
  };
  const [ka, kb, kai, kt] = kaesu || [0, 0, 0, 0],
    zentai = nagasa - (kb - ka) * (kai ? 1 : 0) + kai * kt,
    zure = kai ? [toru1(ka), toru1(kb)] : null; // くり返しの、終わりと始まりの食い違い。一往復のあいだにならす
  for (let i = 0; i < n; i++) {
    const t = (zentai * i) / (made ? n - 1 : n),
      u = kai ? (kara + t - ka) / kt : -1; // いま何往復めか
    const v = u < 0 ? toru1(kara + t) : u >= kai ? toru1(kb + (u - kai) * kt) : toru1(ka + (u % 1) * (kb - ka));
    if (u >= 1 && u < kai)
      v.forEach((s, x) => s.forEach((d, y) => d.forEach((_, z) => (d[z] += (zure[1][x][y][z] - zure[0][x][y][z]) * (1 - (u % 1))))));
    v.forEach((d, x) => o[kagami ? 'LR'[x] : 'RL'[x]].push(d));
    ashi.push(muki('L', 'Thigh', 'Calf')[2] - muki('R', 'Thigh', 'Calf')[2]);
  }
  if (hiraku) {
    const l = o[kagami ? 'L' : 'R'],
      w = l.map(([u]) => T.MathUtils.smoothstep(u[1], -0.7, 0.1)),
      zen = w.reduce((a, b) => a + b);
    const naka = [1, 2].map(k => l.reduce((a, v, i) => a + v[k][0] * w[i], 0) / zen); // 上げているあいだの、横の真ん中
    // 上げきっているあいだの、肩の動きの真ん中
    const w2 = l.map(([u]) => T.MathUtils.smoothstep(u[1], 0.25, 0.45)),
      zen2 = w2.reduce((a, b) => a + b),
      kata = [0, 1, 2].map(j => l.reduce((a, v, i) => a + v[0][j] * w2[i], 0) / zen2);
    l.forEach((v, i) =>
      v.forEach((d, k) => {
        if (!k) kata.forEach((c, j) => (d[j] += (d[j] - c) * (KATA - 1) * w2[i]));
        else d[0] += (d[0] - naka[k - 1]) * (FURIHABA[k - 1] - 1) * w[i];
        const t = new T.Vector3(...d).addScaledVector(new T.Vector3(...HIRAKU[k]), w[i]).normalize();
        v[k] = t.toArray();
      })
    );
  }
  // 足の運びの始まり（左足がいちばん前に出る所が、ひと回りのどこか。0〜1）。当てる先の足と、ここを合わせる
  if (!made) {
    let a = 0,
      b = 0;
    ashi.forEach((v, i) => ((a += v * Math.cos((2 * Math.PI * i) / n)), (b += v * Math.sin((2 * Math.PI * i) / n))));
    o.ashi = +((Math.atan2(b, a) / (2 * Math.PI) + 1) % 1).toFixed(3);
  }
  return o;
}
const D = {};
for (const k in HITO) D[k] = await hito(HITO[k]);

const oto = JSON.parse(readFileSync(join(NE, 'src/data/meibo.json'))).find(e => e.id === 'oto').m.f;
delete globalThis.document;
delete globalThis.window;
const {p, owari} = await dai(
  `import {yomu} from './mitama.js';
import * as T from 'three';
window.toru = async (f, K) => {
  const g = await yomu(f), H = {}, D = {};
  g.scene.traverse(o => { if (o.isBone) H[o.name.replace(/^mixamorig:?/, '')] = o; });
  const ichi = k => new T.Vector3().setFromMatrixPosition(H[k].matrixWorld),
    muki = (s, a, b) => { const v = ichi(b).sub(ichi(a)).normalize(); return [v.x * s, v.y, v.z]; };
  for (const na in K) {
    const c = g.animations.find(c => c.name === na), mx = new T.AnimationMixer(g.scene), a = mx.clipAction(c);
    a.setLoop(T.LoopOnce, 1); a.clampWhenFinished = true; a.play();
    const o = D[na] = {R: [], L: []}, n = K[na];
    for (let i = 0; i < n; i++) {
      mx.setTime(n > 1 ? c.duration * i / (n - 1) : 0); g.scene.updateMatrixWorld(true);
      for (const [k, s, S] of [['R', -1, 'Right'], ['L', 1, 'Left']])
        o[k].push([muki(s, S + 'Arm', S + 'ForeArm'), muki(s, S + 'ForeArm', S + 'Hand'), muki(s, S + 'Hand', S + 'HandMiddle1')]);
    }
    mx.stopAllAction();
  }
  return D;
};
window.yoi = true;`,
  {w: 200, h: 200}
);
Object.assign(D, await p.evaluate((f, K) => toru(f, K), oto, KOUSHIKI));
await owari();

// ── 袖のある御霊（トバリ・ヤーマ）の動き ──
// 袖は、手を組んだ形で固まっている。前腕が真下や真上を向くと、袖が横へ張り出すので、前腕はいつも寝かせぎみにする。
// 手首は、前腕とまっすぐにしない。下ろした手は重みで落ち、動くときは前腕に少し遅れてついてくる
const v3 = a => new T.Vector3(...a),
  naosu = v => v.normalize().toArray(),
  clamp = T.MathUtils.clamp,
  yawa = T.MathUtils.smootherstep;
const AGERU = v3([0.45, 0.5, 0.4]);
// 録った動き・公式の動きから。前腕を持ち上げ、手はその回りに連れて動かす。ochiru: 手首の落ちる度合い、okure: 手の遅れ（コマ）
const sodeE = (l, {ochiru = 0, okure = 0, meguru = false} = {}) => {
  const m = l.map(([u, mae, te]) => {
    const w = v3(mae).normalize(),
      v = w
        .clone()
        .addScaledVector(AGERU, clamp(-w.y / 0.7, 0, 1))
        .normalize();
    return [u, v, v3(te).normalize().applyQuaternion(new T.Quaternion().setFromUnitVectors(w, v))];
  });
  return m.map(([u, v], i) => {
    const j = i - okure,
      te = m[meguru ? (j + m.length * 2) % m.length : Math.max(0, j)][2].clone(),
      o = ochiru * clamp(1 - Math.max(0, v.y) / 0.5, 0, 1); // 上へ向けた腕の手は、落ちない
    te.y -= o;
    return [u, v.toArray(), naosu(te)];
  });
};
const S = {};
for (const k in D) {
  const meguru = D[k].ashi !== undefined,
    o = k === 'Flow_Run' ? {} : {ochiru: 0.75, okure: meguru ? 1 : k === 'Flow_Idle' ? 0 : 2, meguru}; // 駆け足は、このままでよい（12-27 オーナー）
  S[k] = {...(meguru ? {ashi: D[k].ashi} : {}), R: sodeE(D[k].R, o), L: sodeE(D[k].L, o)};
}
// ここから下は、手で付けた動き。[上腕, 前腕, 手, 掌の向き]
const TACHI = {
  L: [
    [0.34, -0.93, 0.1],
    [0.3, -0.66, 0.68],
    [0.14, -0.9, 0.42],
    [-0.75, -0.2, -0.6],
  ],
  R: [
    [0.3, -0.95, 0.02],
    [0.24, -0.72, 0.64],
    [0.12, -0.92, 0.36],
    [-0.75, -0.2, -0.6],
  ],
};
// 向き a から b へ、近いほうの弧で u だけ回す（まっすぐ混ぜると、ほぼ逆向きの二つのあいだで、まん中が一瞬で返る）
const mawasu = (a, b, u) => {
  const [p, q] = [a, b].map(v => v3(v).normalize());
  return p.applyQuaternion(new T.Quaternion().slerp(new T.Quaternion().setFromUnitVectors(p, q), u));
};
// 掌は、手の回りに連れていく（下ろした手を前へ上げると、掌は体の側から下を通って、正面を向く）
const tsurete = (p, q, u) => {
  const te = mawasu(p[2], q[2], u),
    k = v3(p[3]).applyQuaternion(new T.Quaternion().setFromUnitVectors(v3(p[2]).normalize(), te)),
    o = v3(q[3]).applyQuaternion(new T.Quaternion().setFromUnitVectors(v3(q[2]).normalize(), te));
  return [naosu(te), naosu(k.lerp(o, u))];
};
// 立ち姿: 息に合わせて、肩・肘・手首の順にゆっくりゆれる（4秒でひと回り。はじめと終わりがつながる）
const iki = (p, t, f = 0) => {
  const s = o => Math.sin(2 * Math.PI * (t + f) - o);
  return [
    naosu(v3(p[0]).add(v3([0.05 * s(0), 0, 0.03 * s(0)]))),
    naosu(v3(p[1]).add(v3([0.05 * s(0.5), 0.08 * s(0.5), 0]))),
    naosu(v3(p[2]).add(v3([0.07 * s(1.1), 0, 0.15 * s(1.1)]))),
    p[3],
  ];
};
S.Flow_Idle = {L: [], R: []};
for (let i = 0; i <= 32; i++) for (const s of 'RL') S.Flow_Idle[s].push(iki(TACHI[s], i / 32, s === 'R' ? 0.12 : 0));
// 手をふる: 肘を曲げて前腕を寝かせ、袖を下へ垂らしたまま、手を立てて左右に。3.2秒
const AGE = [
  [0.66, -0.5, 0.42],
  [0.28, 0.58, 0.74],
  [0.05, 0.95, 0.12],
  [0, 0.1, 1],
];
S.Flow_Wave = {L: [], R: []};
for (let i = 0; i < 80; i++) {
  const t = (3.2 * i) / 79,
    // それぞれの骨は、肩から順に遅れて上がり、遅れて下りる
    u = d => yawa(t, d, 0.62 + d) * (1 - yawa(t, 2.25 + d, 3 + d)),
    furi = d => Math.sin(2 * Math.PI * 1.75 * (t - 0.5 - d)) * yawa(t, 0.45 + d, 0.8 + d) * (1 - yawa(t, 2.05, 2.5)),
    p = iki(TACHI.L, 0),
    d = [0, 0.07, 0.17];
  const o = [naosu(mawasu(p[0], AGE[0], u(d[0]))), naosu(mawasu(p[1], AGE[1], u(d[1]))), ...tsurete(p, AGE, u(d[2]))];
  o[0] = naosu(v3(o[0]).add(v3([0.05 * furi(0), 0.03 * furi(0), 0])));
  o[1] = naosu(v3(o[1]).add(v3([0.24 * furi(0.04), 0, 0])));
  o[2] = naosu(v3(o[2]).add(v3([0.5 * furi(0.1), 0, 0])));
  S.Flow_Wave.L.push(o);
  S.Flow_Wave.R.push(iki(TACHI.R, 0.12));
}

// ── 袖の無い御霊（カルマ）の動き ──
// 前腕は録ったまま。手首は同じように落とし、掌は、下ろした腕では体の側へ、上げた腕では正面へ向ける。駆け足だけは、腕の高さを二人とそろえる
const hadaE = (l, ochiru, okure, meguru, kake) =>
  l.map(([u, mae, te], i) => {
    const j = i - okure,
      y = v3(mae).normalize().y,
      t = v3(l[meguru ? (j + l.length * 2) % l.length : Math.max(0, j)][2] || te).normalize();
    t.y -= ochiru * clamp(1 - Math.max(0, y) / 0.5, 0, 1);
    if (kake) {
      // 前へ振った手は体の側へ、後ろへ引いた手は下へ。外へ流れないよう、手先を前腕のほうへ寄せる
      t.x += (mae[0] - t.x) * 0.5;
      return [u, mae, naosu(t), naosu(v3([-0.8, -0.35 - 0.75 * clamp(mae[0] / 0.5, 0, 1), -0.2]))];
    }
    const hira = naosu(mawasu([-0.9, -0.1, -0.35], [-0.15, 0.1, 1], yawa(y, -0.6, 0.8)));
    t.addScaledVector(v3(hira), 0.6 * clamp(-y / 0.8, 0, 1)); // 真下へ下ろした手は、掌の側へ軽く曲がる
    return [u, mae, naosu(t), hira];
  });
for (const k in D) {
  const kake = k === 'Flow_Run',
    m = kake ? S.Flow_Run : D[k],
    meguru = D[k].ashi !== undefined,
    o = [kake ? 0.45 : 0.6, k === 'Flow_Wave' || k === 'Flow_Idle' ? 0 : meguru ? 1 : 2, meguru, kake];
  D[k] = {...(meguru ? {ashi: D[k].ashi} : {}), R: hadaE(m.R, ...o), L: hadaE(m.L, ...o)};
}

// 向きは 1/127 きざみで足りる（0.5度ほど）
const tsume = a => Buffer.from(Int8Array.from(a.flat(2), v => Math.round(v * 127)).buffer).toString('base64');
const tatamu = D =>
  Object.fromEntries(
    Object.entries(D).map(([k, d]) => [
      k,
      {...(d.ashi === undefined ? {} : {ashi: d.ashi}), ...(d.L[0].length > 3 ? {te: 1} : {}), R: tsume(d.R), L: tsume(d.L)},
    ])
  );
const O = {hada: tatamu(D), sode: tatamu(S)};
const F = join(NE, 'src/data/ugoki.json');
writeFileSync(F, JSON.stringify(O, null, 1) + '\n');
console.log(`控えた: ${Object.keys(O.sode).join('・')}　${(JSON.stringify(O).length / 1024).toFixed(1)}KB`);
