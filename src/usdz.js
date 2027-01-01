// usdz.js — three.js の骨つきモデルを、動いたまま iPhone の AR Quick Look へ渡せる USDZ にする
//
//   import {toUsdz} from './usdz.js';
//   const blob = await toUsdz({root, clip, height: 0.20});
//
// 仕組み（上から順に処理する）
//   1. 集める   … 見えているメッシュを拾い、今の表情（モーフ値）を頂点に焼き込む
//   2. 骨を組む … 実際に頂点を動かす骨と、その先祖だけを残す
//   3. 動きを刻む … クリップを fps ごとに読み、骨ごとの 移動・回転・拡縮 の表にする
//   4. 色を焼く … 画面で見えている色に合わせ（asSeen）、頂点色を小さな色見本テクスチャへ移す
//   5. 綴じる   … USD のバイナリ（.usdc）を自前で書き、無圧縮 zip（64 バイト境界）に入れる
//
// 色見本（色平面）について:
//   iOS の RealityKit は頂点色を材質に使わない。そこで「つながった三角形のうち、色が線形 RGB の
//   1 枚の平面に収まる範囲」を 1 つのまとまりにし、その平面を数テクセルの格子として焼く。
//   線形空間の平面は GPU の双一次補間でそのまま再現できるので、頂点色の補間と同じ見え方になる。
//   まとまりが大きいほど画像が小さくなり、縮小表示でも隣の色がにじみにくい。
//
// RealityKit の癖（macOS 27 で実測）と、ここでの対処。Apple は「macOS の Quick Look は RealityKit の上に作られ、iOS と同じ
// 物理ベースの描画を使う」と説明している（WWDC19「Advances in AR Quick Look」）:
//   ・頂点色と doubleSided を無視する              → 色は画像に焼く。裏の見える面は、裏の三角形を足す（findSides）
//   ・骨で動くメッシュの法線を、三角形から作り直す  → 色の境目で点を分けず、UV を三角形の角ごとに持つ（weldMeshes）。
//                                                     書いた法線から離れる面には、見えない支えを入れる（holdNormals）
//   ・透ける面も奥行きを書き込む                    → 重なった薄い膜は、描く順に少しずつ浮かせる（stackFilms）
//   ・画像に GPU の不可逆圧縮をかける              → 色の格子を 8 テクセル単位にそろえる（Palette.pack）
//   ・明るさの曲線が three.js の画面と違う          → 同じ色に映る値へ直してから焼く（asShown）
//
// 持っていかないもの: 法線・粗さ・金属・AO の画像と、金属の質感（公式の最軽量モデルには無い）。
//
// 参照したもの: OpenUSD / AOUSD Core の公開仕様、Apple の USDZ・AR Quick Look の公開文書、
//   three.js（MIT）の USDCParser（読み取り側）。GPL のコードは参照していない。

import {DataUtils, Matrix3, Matrix4, PropertyBinding, Quaternion, Vector3} from 'three';
import {zlibSync} from 'three/examples/jsm/libs/fflate.module.js';
import {KAGE, KAGE_HIKARI} from './mimi.js';

// ───────────────────────── 設定 ─────────────────────────

const COLOR_TOL = 0.5; // 色平面とみなす誤差（sRGB の 256 段で何段まで）
const COLOR_MAX = 1.05; // 焼いた後の頂点色の誤差の上限。超えたら格子を細かくし、だめなら分割する
const GRIDS = [
  [6, 1],
  [12, 2],
  [16, 4],
]; // 格子の細かさ [使うテクセル数, 余白]。余白込みの 1 辺が 8 の倍数になる組（Palette.pack を参照）
const UNLIT_MIX = 0.5; // 光を受けない材質を、自発光へ逃がす割合（残りは普通に光を受ける）
const UNLIT_ROUND = 0.2; // 光を受けない材質の法線を決める、仮の丸みの半径（背丈との比）
const GAP = 1e-4; // 目に見えない隙間（背丈との比。20cm なら 0.02mm）。重なった薄い膜どうしと、面の表と裏をこれだけ離す
const LAY = 0.012; // 床より下へ出る所を寝かせる厚み（背丈との比。20cm なら 2.4mm）
const LIFT_MAX = 0.1; // 動きの途中で沈む足を床に乗せるために、体を持ち上げてよい高さの上限（背丈との比）
const HOLD_ANGLE = 10; // RealityKit が作り直した法線が、書いた法線からこの角度（度）より離れる点が、
const HOLD_SHARE = 0.05; // この割合以上あるひと続きの面には、法線の支えを入れる（holdNormals）
const GLOW_MAX = 0.5; // 見え方合わせで、自発光へ回す割合の上限（暗い部屋で浮かないように）
const SLICE_MS = 10; // これだけ計算したら画面へ制御を返す
const NAGASA = 120; // 動きの長さの上限（秒）。10分の動きは 30MB になり、受け取る側が重い
const F0_DIELECTRIC = 0.04; // glTF / three.js の誘電体の正面反射率
const PICTURE_MAX = 1536; // 画像テクスチャの 1 辺の上限

// ───────────────────────── 入口 ─────────────────────────

/**
 * @param {object} o
 * @param {import('three').Object3D} o.root  GLTFLoader で読んだ scene。今のモーフ値（表情）を焼き込む
 * @param {import('three').AnimationClip|null} [o.clip]  繰り返し再生させる動き。null なら今の姿勢で静止。
 *                                  クリップが一定値で持つモーフ（踊りの手の形など）はその値、時間で変わるモーフは今の値を使う
 * @param {number} [o.height]       仕上がりの背丈 (m)。既定 0.20
 * @param {number} [o.modelHeight]  元モデルの背丈 (m)。省略時は、素立ち（束ねたときの姿勢）の高さを測る
 * @param {number} [o.yaw]          正面の向き（ラジアン、上から見て反時計回り）
 * @param {number} [o.fps]          動きを刻む細かさ。既定 30
 * @param {(r:number)=>void} [o.onProgress]  0..1
 * @param {Map|null} [o.rest]       restPose(root) の控え。別の動きを再生している最中にも書き出すなら渡す。省くと、動きに記録の
 *                                  無い骨は、向きだけを束ねたときの姿に戻し、位置と拡縮は今の値を使う（公式モデルでは、動きが
 *                                  切り替わる 0.3 秒ほどのあいだに書き出したときだけ、肩や腕が数 mm〜1cm ずれることがある）
 * @param {Function|null} [o.hakaru]  体の側に、毎コマの計算で動く骨（袖・裾の補正など）があるとき渡す。呼ぶと {koma(t), modosu()} を返す関数。koma(t) は
 *                                  体を時刻 t の姿にして行列まで計算し、modosu() は画面の姿に戻す。渡すと、骨の行列を組み直さず、計算ずみの物を写す
 * @param {number} [o.ground]       床の高さ（root の座標）。最初の姿勢でここより下へ出る所（座ったときの尾・長い髪・裾）は、床に寝かせる。
 *                                  省くと、最初の姿勢のいちばん低い所を床にする（尾が垂れていれば、体ごと浮く）
 * @param {boolean} [o.asSeen]      true（既定）なら、three.js の画面（ACESFilmic・露出 1）で見えている色が RealityKit でも
 *                                  同じに映るように色を直す。false なら材質の色をそのまま渡す
 * @param {boolean} [o.keepNormals] true（既定）なら、モデルに書かれた法線（顔や髪の陰の出方）が RealityKit でも保たれるように、
 *                                  見えない三角形を足す（公式モデルで、三角形の数が 1.1〜2.4 倍・中央 1.4 倍になる）。
 *                                  false なら足さず、陰は形どおりに付く。古い端末で動きが重いときの逃げ道にもなる
 * @param {AbortSignal} [o.signal]  途中でやめるための合図。やめると AbortError で終わる
 * @param {object} [o.info]         渡すと、頂点数・時間などの内訳を書き込む（検査用。info.trace に配列を入れておくと頂点の対応表も残す）
 * @returns {Promise<Blob>} model/vnd.usdz+zip
 */
export async function toUsdz({
  root,
  clip = null,
  height = 0.2,
  modelHeight,
  yaw = 0,
  fps = 30,
  onProgress,
  rest = null,
  hakaru = null,
  ground,
  asSeen = true,
  keepNormals = true,
  signal,
  info = {},
}) {
  // 数でない丈や、とほうもなく長い動きは、黙って大きなファイルにせず、ここで断る
  if (!(height > 0.01 && height < 100)) throw new RangeError(`toUsdz: 丈が使えません（${height}）`);
  if (modelHeight !== undefined && !(modelHeight > 0)) throw new RangeError(`toUsdz: もとの丈が使えません（${modelHeight}）`);
  if (!Number.isFinite(yaw)) throw new RangeError(`toUsdz: 向きが使えません（${yaw}）`);
  if (!(fps >= 1 && fps <= 120)) throw new RangeError(`toUsdz: 刻みが使えません（${fps}）`);
  if (clip && !(clip.duration >= 0 && clip.duration <= NAGASA)) throw new RangeError(`toUsdz: 動きが長すぎます（${clip.duration}秒）`);

  const pace = new Pace(onProgress, info, signal);

  try {
    // 画面側で動きが再生中でも崩れないよう、最初の一息（await の前）で状態を写し取る
    const s = hakaru && hakaru();
    if (s) s.koma(0); // 体の側で点まで動かす布（袖の床よけ）は、はじめのコマの形で写す
    const parts = collectParts(root, clip);
    if (s) {
      for (const p of parts) p.pos = p.pos.slice();
      s.modosu();
    }
    if (!parts.length) throw new Error('toUsdz: 見えているメッシュがありません');

    const rig = buildRig(root, parts, clip, rest, hakaru);
    await pace.turn(0.05, 'collect');

    const motion = await sampleMotion(rig, clip, fps, pace, root, hakaru, parts); // 0.05 → 0.20
    const place = await placeModel(parts, rig, motion, {height, modelHeight, yaw, ground}, pace); // → 0.35
    if (place.sunk) layDown(parts, rig, motion, place);
    await plantFeet(parts, rig, motion, place, pace);

    await findSides(parts, pace);
    const look = await bakeLook(parts, asSeen, pace); // → 0.70
    const groups = await weldMeshes(parts, look, rig, motion, place, keepNormals, pace, info.trace); // → 0.80

    const usdc = await writeStage({groups, look, rig, motion, place, info}, pace); // → 0.95
    const files = [['chara.usdc', usdc], ...look.files];
    const bytes = zipStore(files);
    await pace.turn(1, 'zip');

    info.bytes = bytes.length;
    info.files = files.map(([n, b]) => [n, b.length]);
    return new Blob([bytes], {type: 'model/vnd.usdz+zip'});
  } finally {
    pace.close();
  }
}

/** 読み込んだ直後（まだ何も再生していないとき）の骨の姿勢を控える。toUsdz の rest に渡す。 */
export function restPose(root) {
  const m = new Map();
  root.traverse(o => m.set(o, {p: o.position.toArray(), q: o.quaternion.toArray(), s: o.scale.toArray()}));
  return m;
}

// 画面を固めないための歩調取り
class Pace {
  constructor(onProgress, info, signal) {
    this.cb = onProgress;
    this.info = info;
    this.signal = signal;
    info.ms = {};
    info.maxSlice = 0;
    this.t0 = this.last = this.lap = performance.now();
    this.ratio = 0;
    this.queue = [];
    if (typeof MessageChannel !== 'undefined') {
      this.ch = new MessageChannel();
      this.ch.port1.onmessage = () => this.queue.shift()?.();
    }
  }
  get due() {
    return performance.now() - this.last > SLICE_MS;
  }
  async turn(ratio, label) {
    const now = performance.now();
    if (label) {
      this.info.ms[label] = +(now - this.lap).toFixed(1);
    }
    if (ratio !== undefined) this.cb?.((this.ratio = Math.max(this.ratio, ratio)));
    this.info.maxSlice = Math.max(this.info.maxSlice, +(now - this.last).toFixed(1));
    await new Promise(r => {
      if (!this.ch) return setTimeout(r, 0);
      this.queue.push(r);
      this.ch.port2.postMessage(0);
    });
    if (this.signal?.aborted) throw new DOMException('aborted', 'AbortError');
    this.last = performance.now();
    if (label) {
      this.lap = this.last;
      this.info.ms.total = +(this.last - this.t0).toFixed(1);
    }
  }
  close() {
    this.ch?.port1.close();
    this.ch?.port2.close();
  }
}

// ───────────────────────── 1. 集める ─────────────────────────

// 見えているメッシュを、材質ごとの部品に分けて返す。表情は頂点に焼き込む
function collectParts(root, clip) {
  const parts = [];
  const fixed = clipMorphs(root, clip);

  const visit = o => {
    if (o !== root && !o.visible) return;
    if (o.isMesh && o.geometry?.attributes.position) {
      const g = o.geometry,
        all = g.index ? g.index.count : g.attributes.position.count;
      const from = g.drawRange.start,
        to = Math.min(all, from + g.drawRange.count);
      const groups = Array.isArray(o.material) ? g.groups : [{start: 0, count: all, materialIndex: 0}];
      const shared = {pos: null, nor: null}; // 同じメッシュの部品どうしで使い回す

      for (const {start, count, materialIndex} of groups) {
        const material = Array.isArray(o.material) ? o.material[materialIndex] : o.material;
        const a = Math.max(from, start),
          b = Math.min(to, start + count);
        if (!material || material.visible === false || b - a < 3) continue;
        parts.push(readPart(o, material, a, b - ((b - a) % 3), shared, fixed.get(o)));
      }
    }

    for (const c of o.children) visit(c);
  };

  visit(root);
  return parts;
}

// クリップが一定値で押さえているモーフ（踊りのときの手の握りなど）。時間で変わるものは今の表情を優先する
function clipMorphs(root, clip) {
  const out = new Map();
  for (const t of clip?.tracks ?? []) {
    const {nodeName, propertyName, propertyIndex} = PropertyBinding.parseTrackName(t.name);
    if (propertyName !== 'morphTargetInfluences') continue;
    const node = PropertyBinding.findNode(root, nodeName);
    if (!node) continue;

    const n = t.getValueSize(),
      v = t.values;
    // GLTFLoader は複数プリミティブのメッシュを Group にまとめ、トラックは子の数だけ複製する
    const targets = node.isMesh ? [node] : node.children.filter(c => c.isMesh);

    for (let i = 0; i < n; i++) {
      let lo = Infinity,
        hi = -Infinity;
      for (let k = i; k < v.length; k += n) {
        if (v[k] < lo) lo = v[k];
        if (v[k] > hi) hi = v[k];
      }
      if (hi - lo > 1e-3 || Math.abs(hi) < 1e-4) continue;
      for (const m of targets) {
        if (!out.has(m)) out.set(m, new Map());
        out.get(m).set(propertyIndex !== undefined ? +propertyIndex : i, hi);
      }
    }
  }

  return out;
}

function readPart(mesh, material, start, end, shared, fixed) {
  const g = mesh.geometry,
    at = g.attributes;

  if (!shared.pos) {
    shared.pos = bakeMorph(mesh, 'position', floats(at.position, 3), fixed);
    shared.nor = at.normal ? bakeMorph(mesh, 'normal', floats(at.normal, 3), fixed) : null;
  }

  const n = at.position.count;
  let idx = new Uint32Array(end - start);
  if (g.index) {
    const s = g.index;
    for (let i = 0; i < idx.length; i++) idx[i] = s.getX(start + i);
  } else for (let i = 0; i < idx.length; i++) idx[i] = start + i;
  idx = dropFlat(idx);

  const p = {mesh, material, n, idx, pos: shared.pos, nor: shared.nor ?? smoothNormals(shared.pos, idx)};

  // 骨への結びつき。骨の無いメッシュは、自分の節に 100% 結びつける
  if (mesh.isSkinnedMesh && at.skinIndex && at.skinWeight) {
    p.skin = {index: ints(at.skinIndex, 4), weight: floats(at.skinWeight, 4), skeleton: mesh.skeleton, bind: mesh.bindMatrix.clone()};
  }

  p.look = readLook(mesh, material);
  return p;
}

// 今のモーフ値を足し込む。使わない（0 の）モーフは触らない
function bakeMorph(mesh, name, base, fixed) {
  const g = mesh.geometry,
    list = g.morphAttributes[name],
    inf = mesh.morphTargetInfluences;
  if (!list || !inf) return base;

  let out = null;
  for (let m = 0; m < list.length; m++) {
    const w = fixed?.get(m) ?? inf[m] ?? 0;
    if (Math.abs(w) < 1e-5) continue;
    out ??= base.slice();
    const d = floats(list[m], 3);
    if (g.morphTargetsRelative) for (let i = 0; i < out.length; i++) out[i] += w * d[i];
    else for (let i = 0; i < out.length; i++) out[i] += w * (d[i] - base[i]);
  }

  return out ?? base;
}

// 材質から、焼くのに要る値だけを取り出す（色はすべて線形）
function readLook(mesh, m) {
  const unlit = !!m.isMeshBasicMaterial,
    c = m.color,
    e = m.emissive,
    k = m.emissiveIntensity ?? 1;
  const at = mesh.geometry.attributes;
  const look = {
    unlit,
    factor: c ? [c.r, c.g, c.b] : [1, 1, 1],
    emissive: e && !unlit ? [e.r * k, e.g * k, e.b * k] : [0, 0, 0],
    emissiveMapped: !!m.emissiveMap,
    map: m.map ?? null,
    uv: null,
    colors: null,
    alpha: m.transparent ? m.opacity : 1,
    cutoff: m.alphaTest || 0,
    roughness: m.roughness ?? 1,
    specular: m.specularIntensity ?? 1,
  };
  if (m.vertexColors && at.color) look.colors = floats(at.color, 3);
  // 髪の影の色に塗る所（於兎の、頬の横）。画面の材と同じ割合で、地の色と光る色を替える
  if (at.aKage && look.colors) {
    look.kage = at.aKage.array;
    look.colors = look.colors.slice();
    for (let i = 0; i < look.colors.length; i++) look.colors[i] += (KAGE[i % 3] - look.colors[i]) * look.kage[(i / 3) | 0];
  }
  if (look.map) look.uv = floats(at[look.map.channel ? 'uv' + look.map.channel : 'uv'], 2);
  if (!look.uv) look.map = null;
  return look;
}

// ───────────────────────── 2. 骨を組む ─────────────────────────

// rig.nodes  … 計算に使う節（先祖が必ず先に来る）
// rig.joints … USD に書く骨。{ node, parent, inv }
function buildRig(root, parts, clip, rest, hakaru) {
  const nodes = [],
    of = new Map();

  const uchi = o => o === root || (!!o && uchi(o.parent));
  const nodeOf = o => {
    if (o === root || !o) return -1;
    if (of.has(o)) return of.get(o);
    const parent = hakaru && (!o.matrixAutoUpdate || !uchi(o)) ? -1 : nodeOf(o.parent); // 行列をじかに書く骨と、root の外にいる骨は、親をたどらず root から見た行列で持つ
    const r = clip ? rest?.get(o) : null,
      i = nodes.length;
    nodes.push({
      o,
      name: o.name,
      parent,
      used: false,
      moves: false,
      tracks: {},
      m: new Matrix4(),
      p: r ? r.p.slice() : o.position.toArray(),
      q: r ? r.q.slice() : o.quaternion.toArray(),
      s: r ? r.s.slice() : o.scale.toArray(),
    });
    of.set(o, i);
    return i;
  };

  // 部品ごとに「頂点が指す骨の番号 → 骨」の表を作る。重みの乗っていない骨は使わない
  const joints = [],
    byNode = new Map();
  const identity = new Matrix4();

  const jointOf = (node, inv) => {
    // 同じ骨でも逆行列が違えば別扱いにする

    const list = byNode.get(node) ?? byNode.set(node, []).get(node);
    let j = list.find(k => nearMatrix(joints[k].inv, inv));
    if (j === undefined) {
      j = joints.length;
      joints.push({node, inv: inv.clone(), twin: list.length ? list[0] : -1});
      list.push(j);
      nodes[node].used = true;
    }
    return j;
  };

  for (const p of parts) {
    const s = p.skin;
    if (!s) {
      // 骨の無いメッシュ: 自分の節にそのまま乗せる
      p.rigid = jointOf(nodeOf(p.mesh), identity);
      continue;
    }

    const touched = new Uint8Array(s.skeleton.bones.length);
    for (let i = 0; i < s.index.length; i++) if (s.weight[i] > 0) touched[s.index[i]] = 1;
    s.map = new Int32Array(touched.length);
    for (let b = 0; b < touched.length; b++) if (touched[b]) s.map[b] = jointOf(nodeOf(s.skeleton.bones[b]), s.skeleton.boneInverses[b]);
  }

  // 動きを節に結びつける
  for (const t of clip?.tracks ?? []) {
    const {nodeName, propertyName} = PropertyBinding.parseTrackName(t.name);
    const key = {position: 'p', quaternion: 'q', scale: 's'}[propertyName];
    if (!key) continue;
    const o = PropertyBinding.findNode(root, nodeName);
    if (!o || !of.has(o)) continue;
    const nd = nodes[of.get(o)];
    nd.moves = true;
    nd.tracks[key] = t.createInterpolant(new t.ValueBufferType(t.getValueSize()));
  }

  if (clip && !rest) untwist(parts, nodes, of);

  // 頂点を直接は動かさない節でも、動く先祖と、縦横の拡大が違う先祖は骨として残す（せん断を避ける）
  nodes.forEach((nd, i) => {
    const uneven = Math.max(...nd.s) - Math.min(...nd.s) > 1e-4;
    if (nd.used || !(nd.moves || uneven) || !hasUsedChild(nodes, i)) return;
    byNode.set(i, [joints.length]);
    joints.push({node: i, inv: null, twin: -1});
    nd.used = true;
  });

  // 親子の順に並べ替える（USD では親が先に来なければならない）
  const order = joints.map((_, i) => i).sort((a, b) => joints[a].node - joints[b].node || a - b);
  const rank = new Int32Array(order.length);
  order.forEach((j, i) => (rank[j] = i));
  const sorted = order.map(j => joints[j]);
  for (const j of sorted) {
    if (j.twin >= 0) {
      j.parent = rank[j.twin];
      continue;
    } // 双子は本体の子にして、動きをそのまま受け継ぐ
    let a = nodes[j.node].parent;
    while (a >= 0 && !nodes[a].used) a = nodes[a].parent;
    j.parent = a < 0 ? -1 : rank[byNode.get(a)[0]];
    j.direct = a >= 0 && a === nodes[j.node].parent; // 親の骨が真上にいる（移動・回転・拡縮をそのまま使える）
  }

  for (const p of parts) {
    if (p.skin) p.skin.map = p.skin.map.map(j => rank[j]);
    else p.rigid = rank[p.rigid];
  }

  nameJoints(sorted, nodes);
  return {nodes, joints: sorted};
}

// 動きに回転の記録が無い骨には、画面側が足した向き（視線で首を振る、など）や、一つ前の動きの向き（切り替わりの途中で
// 書き出したとき）が残っているかもしれない。素の姿勢の控え（rest）が無いときは、束ねたときの向きに戻す
function untwist(parts, nodes, of) {
  const inv = new Map();
  for (const {skin} of parts) skin?.skeleton.bones.forEach((b, i) => inv.set(b, skin.skeleton.boneInverses[i]));
  for (const [o, i] of of) {
    const nd = nodes[i],
      above = inv.get(o.parent);
    if (nd.tracks.q || !inv.has(o)) continue;
    _m.copy(inv.get(o)).invert();
    if (above) _m.premultiply(above);
    _m.decompose(_v, _q, _s);
    // 根の骨は、束ねたときの座標系が親と同じとき（位置と大きさが、渡す動きのものに近いとき）だけ
    if (!above && !(_v.distanceTo(_p.fromArray(nd.tracks.p?.evaluate(0) ?? nd.p)) < 0.25 * _v.length() && Math.abs(_s.x / nd.s[0] - 1) < 0.1))
      continue;
    _q.toArray(nd.q);
  }
}

function hasUsedChild(nodes, i) {
  for (let k = i + 1; k < nodes.length; k++) {
    if (!nodes[k].used) continue;
    for (let a = nodes[k].parent; a >= 0; a = nodes[a].parent) if (a === i) return true;
  }

  return false;
}

// USD の骨の名は「親/子/孫」の道筋で書く。使える字だけにし、重なりは番号で避ける
function nameJoints(joints, nodes) {
  const seen = new Set();
  joints.forEach((j, i) => {
    let n = nodes[j.node].name
      .replace(/[^A-Za-z0-9_]+/g, '_')
      .replace(/^(?![A-Za-z_])/, '_')
      .slice(0, 40);
    if (n === '_' || seen.has(n)) n = `${n}_${i}`;
    seen.add(n);
    j.path = j.parent < 0 ? n : joints[j.parent].path + '/' + n;
  });
}

// ───────────────────────── 3. 動きを刻む ─────────────────────────

// 節の行列を時刻 t で求める（root から見た座標）。t が null なら今の姿勢
function pose(nodes, t) {
  for (const nd of nodes) {
    if (t !== null)
      for (const k in nd.tracks) {
        const v = nd.tracks[k].evaluate(t),
          o = nd[k];
        for (let i = 0; i < o.length; i++) o[i] = v[i];
      }

    nd.m.compose(_v.fromArray(nd.p), _q.fromArray(nd.q).normalize(), _s.fromArray(nd.s));
    if (nd.parent >= 0) nd.m.premultiply(nodes[nd.parent].m);
  }
}

const _v = new Vector3(),
  _p = new Vector3(),
  _s = new Vector3(),
  _q = new Quaternion(),
  _m = new Matrix4(),
  _n = new Matrix4(); // 作業用。await をまたいで値を残さないこと（書き出しは同時に 2 つ走りうる）

// 骨ごとの 移動・回転・拡縮 と、頂点を動かす行列を、刻んだコマの数だけ並べる
async function sampleMotion(rig, clip, fps, pace, root, hakaru, parts) {
  const {nodes, joints} = rig,
    J = joints.length;
  const seconds = clip ? Math.max(clip.duration, 1e-3) : 0;
  const steps = clip ? Math.max(1, Math.round(seconds * fps)) : 0,
    F = steps + 1;
  const out = {
    steps,
    frames: F,
    seconds,
    rate: clip ? steps / seconds : 30,
    p: new Float32Array(F * J * 3),
    q: new Float32Array(F * J * 4),
    s: new Float32Array(F * J * 3),
    world: new Float32Array(F * J * 12),
  };
  const jika = hakaru && new Float32Array(F * J * 9), // 親から見た、骨の 3×3
    naname = new Uint8Array(J); // せん断のある骨

  let s = null; // 体を借りている間。画面に手を返す前に、かならず戻す
  for (let f = 0; f < F; f++) {
    if (hakaru) {
      s ??= hakaru();
      s.koma(clip ? (seconds * f) / steps : 0);
      _n.copy(root.matrixWorld).invert();
      for (const nd of nodes) nd.m.multiplyMatrices(_n, nd.o.matrixWorld);
    } else pose(nodes, clip ? (seconds * f) / steps : null);

    for (let j = 0; j < J; j++) {
      const jt = joints[j],
        nd = nodes[jt.node],
        a = f * J + j;
      if (jt.twin >= 0) {
        _v.set(0, 0, 0);
        _q.identity();
        _s.set(1, 1, 1);
      } else if (jt.direct && !hakaru) {
        _v.fromArray(nd.p);
        _q.fromArray(nd.q).normalize();
        _s.fromArray(nd.s);
      } else {
        _m.copy(nd.m);
        if (jt.parent >= 0) _m.premultiply(_n.copy(nodes[joints[jt.parent].node].m).invert());
        _m.decompose(_v, _q, _s);
        if (hakaru) {
          const e = _m.elements;
          for (let c = 0; c < 9; c++) jika[a * 9 + c] = e[((c / 3) | 0) * 4 + (c % 3)];
          const naka = (i, k) =>
            Math.abs(e[i] * e[k] + e[i + 1] * e[k + 1] + e[i + 2] * e[k + 2]) /
            (Math.hypot(e[i], e[i + 1], e[i + 2]) * Math.hypot(e[k], e[k + 1], e[k + 2]) || 1);
          if (Math.max(naka(0, 4), naka(0, 8), naka(4, 8)) > 0.02) naname[j] = 1;
        }
      }

      // 隣のコマと逆符号の四元数は、補間が遠回りするので揃える
      if (f) {
        const b = (a - J) * 4,
          o = out.q;
        if (o[b] * _q.x + o[b + 1] * _q.y + o[b + 2] * _q.z + o[b + 3] * _q.w < 0) _q.set(-_q.x, -_q.y, -_q.z, -_q.w);
      }

      _v.toArray(out.p, a * 3);
      _q.toArray(out.q, a * 4);
      _s.toArray(out.s, a * 3);
      put34(out.world, a * 12, nd.m.elements);
    }

    if (pace.due) {
      if (s) s = s.modosu();
      await pace.turn(0.05 + (0.15 * f) / F);
    }
  }
  if (s) s.modosu();
  if (hakaru && naname.includes(1)) nidan(rig, parts, out, jika, naname);

  await pace.turn(0.2, 'motion');
  return out;
}

// せん断のある骨を、二段に分ける。USD の骨は 移動・回転・拡縮 しか書けず、ななめにつぶれた形（柴の肩の補正）が抜ける。
// 3×3 を 回転U・拡縮S・回転V にほどき、一段目に 移動と U・S、二段目に V を書けば、掛け合わせてもとの行列に戻る
const NANAME = 0.003; // 残してよい、ななめのつぶれ（二つの軸の cos）。背丈20cmの袖で 0.1mm に満たない
// 三つの拡縮がほぼ同じ所では、軸はどちらを向いてもよくなり、ぴったりの答えは一コマで80度も回る。コマの上では合っていても、間の補間で袖が跳ねる（柴の駆け足で 2.5mm）。
// 前のコマの V0 から、ぴったりの V へ向けて、つぶれの残りが NANAME に収まるぶんだけ回す。A（＝L×V）も合わせて書き替える
const _v0 = new Quaternion(),
  _v1 = new Quaternion();
function yurumeru(L, V0, V, A) {
  const retsu = M => _m.set(M[0], M[3], M[6], 0, M[1], M[4], M[7], 0, M[2], M[5], M[8], 0, 0, 0, 0, 1);
  _v0.setFromRotationMatrix(retsu(V0));
  _v1.setFromRotationMatrix(retsu(V));
  for (let t = 0; t < 1; t += 1 / 32) {
    const e = _m.makeRotationFromQuaternion(_q.slerpQuaternions(_v0, _v1, t)).elements,
      B = [0, 0, 0, 0, 0, 0, 0, 0, 0];
    for (let c = 0; c < 3; c++) for (let r = 0; r < 3; r++) for (let i = 0; i < 3; i++) B[c * 3 + r] += L[i * 3 + r] * e[c * 4 + i];
    const naka = (i, k) =>
      Math.abs(B[i * 3] * B[k * 3] + B[i * 3 + 1] * B[k * 3 + 1] + B[i * 3 + 2] * B[k * 3 + 2]) /
      (Math.hypot(B[i * 3], B[i * 3 + 1], B[i * 3 + 2]) * Math.hypot(B[k * 3], B[k * 3 + 1], B[k * 3 + 2]) || 1);
    if (Math.max(naka(0, 1), naka(0, 2), naka(1, 2)) > NANAME) continue;
    for (let c = 0; c < 9; c++) {
      V[c] = e[((c / 3) | 0) * 4 + (c % 3)];
      A[c] = B[c];
    }
    return;
  }
}
function nidan(rig, parts, motion, jika, naname) {
  const {joints, nodes} = rig,
    J = joints.length,
    F = motion.frames,
    atama = [],
    shippo = []; // もとの骨の、新しい番号（一段目・二段目）
  let N = 0;
  for (let j = 0; j < J; j++) {
    atama.push(N++);
    shippo.push(naname[j] ? N++ : N - 1);
  }
  const moto = {...motion};
  for (const [k, n] of [
    ['p', 3],
    ['q', 4],
    ['s', 3],
    ['world', 12],
  ]) {
    motion[k] = new Float32Array(F * N * n);
    for (let f = 0; f < F; f++)
      for (let j = 0; j < J; j++) {
        const x = moto[k].subarray((f * J + j) * n, (f * J + j + 1) * n);
        motion[k].set(x, (f * N + atama[j]) * n);
        if (naname[j]) motion[k].set(k === 'world' ? x : k === 'p' ? [0, 0, 0] : k === 's' ? [1, 1, 1] : [0, 0, 0, 1], (f * N + shippo[j]) * n);
      }
  }
  for (let j = 0; j < J; j++) {
    if (!naname[j]) continue;
    const V = [1, 0, 0, 0, 1, 0, 0, 0, 1]; // 前のコマの答えから始める（コマの間で、軸が入れ替わらない）
    for (let f = 0; f < F; f++) {
      const L = jika.subarray((f * J + j) * 9, (f * J + j + 1) * 9),
        A = [0, 0, 0, 0, 0, 0, 0, 0, 0],
        V0 = V.slice(),
        naka = (i, k) => A[i * 3] * A[k * 3] + A[i * 3 + 1] * A[k * 3 + 1] + A[i * 3 + 2] * A[k * 3 + 2];
      for (let c = 0; c < 3; c++) for (let r = 0; r < 3; r++) for (let i = 0; i < 3; i++) A[c * 3 + r] += L[i * 3 + r] * V[c * 3 + i];
      for (let kai = 0; kai < 12; kai++) {
        let nokori = 0;
        for (const [i, k] of [
          [0, 1],
          [0, 2],
          [1, 2],
        ]) {
          const g = naka(i, k),
            a = naka(i, i),
            b = naka(k, k);
          nokori = Math.max(nokori, Math.abs(g) / (Math.sqrt(a * b) || 1));
          if (Math.abs(g) < 1e-9 * Math.sqrt(a * b)) continue;
          const z = (b - a) / (2 * g),
            t = (z < 0 ? -1 : 1) / (Math.abs(z) + Math.sqrt(1 + z * z)),
            c = 1 / Math.sqrt(1 + t * t);
          for (const X of [A, V])
            for (let r = 0; r < 3; r++) {
              const u = X[i * 3 + r],
                w = X[k * 3 + r];
              X[i * 3 + r] = c * (u - t * w);
              X[k * 3 + r] = c * (w + t * u);
            }
        }
        if (nokori < 1e-7) break;
      }
      if (f) yurumeru(L, V0, V, A);
      const S = [0, 1, 2].map(c => Math.hypot(A[c * 3], A[c * 3 + 1], A[c * 3 + 2]) || 1e-9),
        kaku = (k, M) => {
          // 前のコマと逆符号の四元数は、補間が遠回りするので揃える
          const a = (f * N + k) * 4,
            o = motion.q;
          _q.setFromRotationMatrix(M);
          if (f && o[a - N * 4] * _q.x + o[a - N * 4 + 1] * _q.y + o[a - N * 4 + 2] * _q.z + o[a - N * 4 + 3] * _q.w < 0)
            _q.set(-_q.x, -_q.y, -_q.z, -_q.w);
          _q.toArray(o, a);
        },
        U = A.map((x, i) => x / S[(i / 3) | 0]);
      motion.s.set(S, (f * N + atama[j]) * 3);
      kaku(atama[j], _m.set(U[0], U[3], U[6], 0, U[1], U[4], U[7], 0, U[2], U[5], U[8], 0, 0, 0, 0, 1));
      kaku(shippo[j], _m.set(V[0], V[1], V[2], 0, V[3], V[4], V[5], 0, V[6], V[7], V[8], 0, 0, 0, 0, 1)); // V の逆（行と列を入れ替えた物）
    }
  }
  rig.joints = joints.flatMap((t, j) => {
    const u = {...t, parent: t.parent < 0 ? -1 : shippo[t.parent]};
    return naname[j]
      ? [
          {...u, inv: null},
          {node: t.node, inv: t.inv, twin: -1, parent: atama[j]},
        ]
      : [u];
  });
  nameJoints(rig.joints, nodes);
  for (const p of parts) {
    if (p.skin) p.skin.map = p.skin.map.map(j => shippo[j]);
    else p.rigid = shippo[p.rigid];
  }
}

// ───────────── 置き方（背丈・足元・向き）─────────────

// 座標の約束（W は root から見た骨の行列、I はバインドの逆行列）
//   space … root 座標 → 仕上がり（m・足元が 0・正面向き）
//   unit  … 骨の行列に入っている一様な拡大。USD の骨には持たせず、頂点と骨の長さに溶かす
//   base  … 頂点に先に掛けておく行列 = space × 根の骨の先祖。束ねる前の形も、正しい大きさで立つ
// USD 側の計算 Σ w × 骨 × バインドの逆 × 頂点 は、
//   骨 = space W (1/unit)、バインド = base I⁻¹ (1/unit)、頂点 = base p と置くと、space Σ w W I p に等しい
async function placeModel(parts, rig, motion, {height, modelHeight, yaw, ground}, pace) {
  const {joints, nodes} = rig,
    J = joints.length;
  const r = joints.findIndex(j => j.parent < 0),
    above = nodes[joints[r].node].parent;
  let frame = above < 0 ? new Matrix4() : nodes[above].m.clone(); // 根の骨の先祖（動かない）

  // 背丈は、動きに左右されない素立ち（バインド姿勢）で測る
  const plain = emptyBox();
  for (const p of parts) spanBox(p, null, p.skin ? _m.multiplyMatrices(frame, p.skin.bind) : nodes[joints[p.rigid].node].m, plain);
  await pace.turn(0.22);

  // 頂点を実際に動かしてみて、最初の姿勢の箱を測る（動き全体の箱は、床を踏ませてから plantFeet で測る）
  const turn = new Matrix4().makeRotationY(yaw),
    first = emptyBox(),
    M = skinMatrices(rig, motion, 0, turn);
  for (const p of parts) {
    spanBox(p, M, p.skin?.bind, first);
    if (pace.due) await pace.turn(0.3);
  }

  // 素立ちが実際の姿とかけ離れて大きい・小さいなら、束ねたときの座標系が root と違う。背丈は最初の姿勢で測り、座標系は骨の動きから求め直す
  let tall = plain[4] - plain[1];
  const seen = first[4] - first[1],
    b = joints.findIndex(j => j.inv);
  if (!(tall > seen / 3 && tall < seen * 3)) {
    tall = seen;
    frame = get34(new Matrix4(), motion.world, b * 12).multiply(joints[b].inv);
  }
  if (modelHeight > 0) tall = modelHeight;
  const scale = height / tall;

  // 中心: モデルの原点（体の軸）を使う。根の骨が動きの間に大きくずれるときは、その真ん中へ寄せる
  const mid = c => {
    let lo = Infinity,
      hi = -Infinity;
    for (let f = 0; f < motion.frames; f++) {
      const v = motion.world[(f * J + r) * 12 + 9 + c];
      if (v < lo) lo = v;
      if (v > hi) hi = v;
    }
    return Math.abs(lo + hi) / 2 > tall * 0.05 ? (lo + hi) / 2 : 0;
  };
  // 床: ふだんは最初の姿勢のいちばん低い所（足の裏）。そこが決められた床よりはっきり下なら、尾や髪が垂れているとみて、決められた床を使う
  const sunk = ground !== undefined && first[1] < ground - tall * LAY,
    floor = sunk ? ground : first[1],
    center = [mid(0), mid(2)];
  const space = turn
    .clone()
    .scale(_s.set(scale, scale, scale))
    .multiply(_m.makeTranslation(-center[0], -floor, -center[1]));
  const base = space.clone().multiply(frame),
    unit = Math.cbrt(Math.abs(base.determinant()));

  await pace.turn(0.32, 'place');
  return {height, tall, scale, unit, yaw, turn, space, base, floor, sunk, center, extent: null, plain, first};
}

// 床より下へ出る点を、床のすぐ上へ寝かせる。画面では頂点の計算で寝かせているが（mitama.js の arawaZai）、渡した先ではそれができない。
// そこで「床の上」に来るように、束ねる前の形のほうを動かしておく:
//   骨で動かしたあとに足したい縦のずれを、その点の混ぜ行列の逆でくぐらせて、もとの頂点に足す
// ずれは、動きの中でその点がいちばん下がるときの高さから決める（最初の姿勢だけで決めると、尾や髪が揺れて下がるコマで、また沈む）
function layDown(parts, rig, motion, {floor, tall}) {
  const s = tall * LAY,
    M = skinMatrices(rig, motion, 0, IDENTITY),
    probe = Math.min(motion.frames, 13),
    others = Array.from({length: probe - 1}, (_, k) => skinMatrices(rig, motion, Math.round(((k + 1) * motion.steps) / probe), IDENTITY)),
    done = new Map(), // 同じメッシュの部品は、頂点の並びを分け合っている
    a = new Float64Array(12),
    back = new Matrix3();
  const heightAt = (p, i, M, v) => {
    let h = 0;
    for (let k = 0; k < 4; k++) {
      const w = p.skin ? p.skin.weight[i * 4 + k] : k ? 0 : 1;
      if (!w) continue;
      const o = (p.skin ? p.skin.map[p.skin.index[i * 4 + k]] : p.rigid) * 12;
      h += w * (M[o + 1] * v.x + M[o + 4] * v.y + M[o + 7] * v.z + M[o + 10]);
    }
    return h - floor;
  };
  for (const p of parts) {
    if (done.has(p.pos)) {
      p.pos = done.get(p.pos);
      continue;
    }

    const b = p.skin?.bind.elements,
      out = p.pos.slice();
    if (b) back.setFromMatrix4(p.skin.bind).invert();
    for (let i = 0; i < p.n; i++) {
      a.fill(0);
      for (let k = 0; k < 4; k++) {
        const w = p.skin ? p.skin.weight[i * 4 + k] : k ? 0 : 1;
        if (!w) continue;
        const o = (p.skin ? p.skin.map[p.skin.index[i * 4 + k]] : p.rigid) * 12;
        for (let c = 0; c < 12; c++) a[c] += w * M[o + c];
      }

      _v.fromArray(p.pos, i * 3);
      if (b) _v.applyMatrix4(p.skin.bind);
      let h = a[1] * _v.x + a[4] * _v.y + a[7] * _v.z + a[10] - floor;
      if (h >= s * 4) continue; // 床から離れている点は、動いても届かない
      for (const N of others) h = Math.min(h, heightAt(p, i, N, _v));
      if (h >= s) continue;

      // 混ぜ行列の逆の、縦の列だけが要る。つぶれた混ざり方の点（逆が大きくなりすぎる）は触らない
      const x = a[6] * a[5] - a[3] * a[8],
        y = a[0] * a[8] - a[6] * a[2],
        z = a[3] * a[2] - a[0] * a[5],
        det = a[1] * x + a[4] * y + a[7] * z,
        big = Math.hypot(a[0], a[1], a[2]) * Math.hypot(a[3], a[4], a[5]) * Math.hypot(a[6], a[7], a[8]);
      if (Math.abs(det) < big * 0.05) continue;
      _v.set(x, y, z).multiplyScalar(((s * s) / (2 * s - h) - h) / det); // 高さ s で滑らかにつながり、下へ行くほど床に近づく（重なる順は保つ）
      if (b) _v.applyMatrix3(back);
      out[i * 3] += _v.x;
      out[i * 3 + 1] += _v.y;
      out[i * 3 + 2] += _v.z;
    }

    done.set(p.pos, out);
    p.pos = out;
  }
}

// 動きの途中で床より沈むコマ（駆け足で踏みこむ足など）は、そのコマだけ体ごと持ち上げて、床を踏ませる。跳んでいるコマには触らない。
// あわせて、動き全体が収まる箱を測りなおす（受け取る側は、この箱を見て、描くかどうかを決める）。
// 全部の点を全部のコマで動かすと重いので、とびとびのコマで全部の点を動かして、骨ごとに上下・左右・前後へいちばん張り出す点を選び、
// 残りのコマは、選んだ点だけで測る
async function plantFeet(parts, rig, motion, place, pace) {
  const {floor, tall, turn, center, scale} = place,
    J = rig.joints.length,
    P = motion.frames > 24 ? 13 : motion.frames, // 短い動き（駆け足など）は速いので、ぜんぶのコマで選ぶ
    seen = new Set(),
    chosen = new Set(),
    far = new Float32Array(J * 6),
    who = new Int32Array(J * 6);
  let total = 0;
  const bases = parts.map(p => {
    if (seen.has(p.pos)) return -1; // 同じメッシュの部品は、頂点を分け合っている
    seen.add(p.pos);
    total += p.n;
    return total - p.n;
  });
  for (let k = 0; k < P; k++) {
    const M = skinMatrices(rig, motion, P > 1 ? Math.round((k * (motion.frames - 1)) / (P - 1)) : 0, turn);
    far.fill(-Infinity);
    who.fill(-1);
    for (const [n, p] of parts.entries()) {
      if (bases[n] < 0) continue;
      const {pos, rigid} = p,
        s = p.skin,
        b = s && !nearMatrix(s.bind, IDENTITY) ? s.bind.elements : null;
      for (let i = 0; i < p.n; i++) {
        let x = pos[i * 3],
          y = pos[i * 3 + 1],
          z = pos[i * 3 + 2];
        if (b) {
          const X = b[0] * x + b[4] * y + b[8] * z + b[12],
            Y = b[1] * x + b[5] * y + b[9] * z + b[13];
          z = b[2] * x + b[6] * y + b[10] * z + b[14];
          x = X;
          y = Y;
        }
        let X = 0,
          Y = 0,
          Z = 0,
          j = rigid,
          top = 0;
        for (let c = 0; c < 4; c++) {
          const w = s ? s.weight[i * 4 + c] : c ? 0 : 1;
          if (!w) continue;
          const g = s ? s.map[s.index[i * 4 + c]] : rigid,
            o = g * 12;
          if (w > top) {
            top = w;
            j = g;
          }
          X += w * (M[o] * x + M[o + 3] * y + M[o + 6] * z + M[o + 9]);
          Y += w * (M[o + 1] * x + M[o + 4] * y + M[o + 7] * z + M[o + 10]);
          Z += w * (M[o + 2] * x + M[o + 5] * y + M[o + 8] * z + M[o + 11]);
        }
        j *= 6;
        const id = bases[n] + i;
        if (X > far[j]) ((far[j] = X), (who[j] = id));
        if (-X > far[j + 1]) ((far[j + 1] = -X), (who[j + 1] = id));
        if (Y > far[j + 2]) ((far[j + 2] = Y), (who[j + 2] = id));
        if (-Y > far[j + 3]) ((far[j + 3] = -Y), (who[j + 3] = id));
        if (Z > far[j + 4]) ((far[j + 4] = Z), (who[j + 4] = id));
        if (-Z > far[j + 5]) ((far[j + 5] = -Z), (who[j + 5] = id));
      }
      if (pace.due) await pace.turn();
    }
    for (const i of who) if (i >= 0) chosen.add(i);
  }

  // 選んだ点を、[位置 3, 骨 4, 重み 4] の並びにする
  const picked = [...chosen].sort((a, b) => a - b),
    at = new Float32Array(picked.length * 3),
    jt = new Int32Array(picked.length * 4),
    wt = new Float32Array(picked.length * 4);
  let k = 0;
  picked.forEach((id, n) => {
    while (bases[k] < 0 || id >= bases[k] + parts[k].n) k++;
    const p = parts[k],
      i = id - bases[k];
    _v.fromArray(p.pos, i * 3);
    if (p.skin) _v.applyMatrix4(p.skin.bind);
    _v.toArray(at, n * 3);
    for (let c = 0; c < 4; c++) {
      wt[n * 4 + c] = p.skin ? p.skin.weight[i * 4 + c] : c ? 0 : 1;
      jt[n * 4 + c] = (p.skin ? p.skin.map[p.skin.index[i * 4 + c]] : p.rigid) * 12;
    }
  });

  const box = emptyBox();
  let most = 0;
  for (let f = 0; f < motion.frames; f++) {
    const M = skinMatrices(rig, motion, f, turn),
      b = emptyBox();
    for (let n = 0; n < picked.length; n++) {
      const x = at[n * 3],
        y = at[n * 3 + 1],
        z = at[n * 3 + 2];
      let X = 0,
        Y = 0,
        Z = 0;
      for (let c = 0; c < 4; c++) {
        const w = wt[n * 4 + c];
        if (!w) continue;
        const o = jt[n * 4 + c];
        X += w * (M[o] * x + M[o + 3] * y + M[o + 6] * z + M[o + 9]);
        Y += w * (M[o + 1] * x + M[o + 4] * y + M[o + 7] * z + M[o + 10]);
        Z += w * (M[o + 2] * x + M[o + 5] * y + M[o + 8] * z + M[o + 11]);
      }
      if (X < b[0]) b[0] = X;
      if (Y < b[1]) b[1] = Y;
      if (Z < b[2]) b[2] = Z;
      if (X > b[3]) b[3] = X;
      if (Y > b[4]) b[4] = Y;
      if (Z > b[5]) b[5] = Z;
    }

    const lift = Math.min(Math.max(0, floor - b[1]), tall * LIFT_MAX);
    if (lift) {
      most = Math.max(most, lift);
      for (let j = 0; j < J; j++) {
        motion.world[(f * J + j) * 12 + 10] += lift;
        if (rig.joints[j].parent < 0) motion.p[(f * J + j) * 3 + 1] += lift;
      }
    }
    for (let i = 0; i < 3; i++) {
      box[i] = Math.min(box[i], b[i] + (i === 1 ? lift : 0));
      box[i + 3] = Math.max(box[i + 3], b[i + 3] + (i === 1 ? lift : 0));
    }
    if (pace.due) await pace.turn();
  }

  // 選ばなかった点のぶん、横と上は、ほんの少し広めにしておく
  const shift = new Vector3(center[0], floor, center[1]).applyMatrix4(turn),
    pad = tall * 0.005;
  place.extent = Float32Array.from(box, (v, i) => (v - shift.getComponent(i % 3) + (i === 1 ? 0 : i < 3 ? -pad : pad)) * scale);
  place.lift = most * scale;
  await pace.turn(0.35, 'plant');
}

// 頂点を動かす行列 = front × 骨の行列 × バインドの逆行列（コマ f）
function skinMatrices(rig, motion, f, front) {
  const J = rig.joints.length,
    out = new Float64Array(J * 12);
  for (let j = 0; j < J; j++) {
    if (!rig.joints[j].inv) continue;
    get34(_m, motion.world, (f * J + j) * 12);
    put34(out, j * 12, _m.multiply(rig.joints[j].inv).premultiply(front).elements);
  }

  return out;
}

// 部品 p の頂点（先に before を掛け、M があれば骨で動かす）が収まるように箱を広げる
function spanBox(p, M, before, box) {
  const {pos, n} = p,
    s = M && p.skin,
    b = before && !nearMatrix(before, IDENTITY) ? before.elements : null;
  let [x0, y0, z0, x1, y1, z1] = box;
  for (let i = 0; i < n; i++) {
    let x = pos[i * 3],
      y = pos[i * 3 + 1],
      z = pos[i * 3 + 2];
    if (b) {
      const X = b[0] * x + b[4] * y + b[8] * z + b[12],
        Y = b[1] * x + b[5] * y + b[9] * z + b[13];
      z = b[2] * x + b[6] * y + b[10] * z + b[14];
      x = X;
      y = Y;
    }
    if (M) {
      let X = 0,
        Y = 0,
        Z = 0;
      for (let k = 0; k < 4; k++) {
        const w = s ? s.weight[i * 4 + k] : k ? 0 : 1;
        if (!w) continue;
        const o = (s ? s.map[s.index[i * 4 + k]] : p.rigid) * 12;
        X += w * (M[o] * x + M[o + 3] * y + M[o + 6] * z + M[o + 9]);
        Y += w * (M[o + 1] * x + M[o + 4] * y + M[o + 7] * z + M[o + 10]);
        Z += w * (M[o + 2] * x + M[o + 5] * y + M[o + 8] * z + M[o + 11]);
      }

      x = X;
      y = Y;
      z = Z;
    }

    if (x < x0) x0 = x;
    if (x > x1) x1 = x;
    if (y < y0) y0 = y;
    if (y > y1) y1 = y;
    if (z < z0) z0 = z;
    if (z > z1) z1 = z;
  }

  box[0] = x0;
  box[1] = y0;
  box[2] = z0;
  box[3] = x1;
  box[4] = y1;
  box[5] = z1;
}

// ───────────── 裏と表 ─────────────

// iOS の Quick Look は doubleSided を無視し、裏を向いた三角形を描かない。そこで両面の材質は、
//   縁のある面（髪の房・袖・まつ毛など） … 裏を向いた三角形を別に足す
//   閉じた殻（体・袴など）              … 裏は見えないので表だけ。裏返しに作られた殻は、ひっくり返す
// 三角形ごとに p.side = 1（表）・2（裏）・3（両方）を決める。位置が同じ頂点は 1 つとみなし、部品をまたいで調べる
async function findSides(parts, pace) {
  let n = 0,
    T = 0;
  for (const p of parts) {
    p.side = new Uint8Array(p.idx.length / 3).fill(p.material.side === 1 ? 2 : 1);
    n += p.n;
    T += p.side.length;
  }
  if (!parts.some(p => p.material.side === 2)) return;

  // 位置の同じ頂点に、同じ番号を振る（0.01mm 刻み。モデルの単位は m）
  let size = 1 << (33 - Math.clz32(n)),
    used = 0,
    tri = 0;
  const table = new Int32Array(size).fill(-1),
    keys = new Int32Array(n * 3),
    corner = new Int32Array(T * 3);
  for (const {pos, idx, n} of parts) {
    const id = new Int32Array(n);
    for (let i = 0; i < n; i++) {
      const x = Math.round(pos[i * 3] * 1e5),
        y = Math.round(pos[i * 3 + 1] * 1e5),
        z = Math.round(pos[i * 3 + 2] * 1e5);
      let h = Math.imul(x, 73856093) ^ Math.imul(y, 19349663) ^ Math.imul(z, 83492791);
      h ^= h >>> 15;
      for (; ; h++) {
        const k = table[(h &= size - 1)];
        if (k < 0) {
          keys[used * 3] = x;
          keys[used * 3 + 1] = y;
          keys[used * 3 + 2] = z;
          id[i] = table[h] = used++;
          break;
        }
        if (keys[k * 3] === x && keys[k * 3 + 1] === y && keys[k * 3 + 2] === z) {
          id[i] = k;
          break;
        }
      }
    }

    for (let i = 0; i < idx.length; i++) corner[tri++] = id[idx[i]];
    if (pace.due) await pace.turn();
  }

  // 辺ごとに、触れている三角形の数と向きを数える
  size = 1 << (33 - Math.clz32(T * 2));
  const lo = new Int32Array(size),
    hi = new Int32Array(size).fill(-1),
    one = new Int32Array(size),
    two = new Int32Array(size),
    count = new Uint8Array(size),
    sum = new Int8Array(size);
  for (let t = 0; t < T; t++) {
    for (let k = 0; k < 3; k++) {
      const a = corner[t * 3 + k],
        b = corner[t * 3 + ((k + 1) % 3)];
      if (a === b) continue;
      const p = a < b ? a : b,
        q = a < b ? b : a;
      let h = Math.imul(p, 73856093) ^ Math.imul(q, 19349663);
      h ^= h >>> 15;
      while (hi[(h &= size - 1)] >= 0 && (hi[h] !== q || lo[h] !== p)) h++;
      if (hi[h] < 0) {
        hi[h] = q;
        lo[h] = p;
        one[h] = t;
      } else two[h] = t;
      if (count[h] < 9) count[h]++;
      sum[h] += a < b ? 1 : -1;
    }

    if (!(t & 4095) && pace.due) await pace.turn();
  }

  // 2 枚が正しく向き合う辺だけでつなぎ、縁（1 枚だけの辺・向きの食い違う辺）のあるまとまりに印をつける
  const root = Int32Array.from({length: T}, (_, i) => i),
    open = new Uint8Array(T),
    volume = new Float64Array(T);
  const find = t => {
    while (root[t] !== t) t = root[t] = root[root[t]];
    return t;
  };
  for (let h = 0; h < size; h++) if (count[h] === 2 && sum[h] === 0) root[find(one[h])] = find(two[h]);
  for (let h = 0; h < size; h++)
    if (count[h] === 1) open[find(one[h])] = 1;
    else if (count[h] === 2 && sum[h]) open[find(one[h])] = open[find(two[h])] = 1;

  // 体積の符号で、裏返しの殻を見分ける
  for (let t = 0; t < T; t++) {
    const r = find(t),
      o = corner[r * 3] * 3,
      a = corner[t * 3] * 3,
      b = corner[t * 3 + 1] * 3,
      c = corner[t * 3 + 2] * 3;
    const x = keys[o],
      y = keys[o + 1],
      z = keys[o + 2];
    const ax = keys[a] - x,
      ay = keys[a + 1] - y,
      az = keys[a + 2] - z,
      bx = keys[b] - x,
      by = keys[b + 1] - y,
      bz = keys[b + 2] - z,
      cx = keys[c] - x,
      cy = keys[c + 1] - y,
      cz = keys[c + 2] - z;
    volume[r] += ax * (by * cz - bz * cy) + ay * (bz * cx - bx * cz) + az * (bx * cy - by * cx);
  }

  tri = 0;
  for (const {side, material} of parts)
    for (let t = 0; t < side.length; t++, tri++)
      if (material.side === 2) {
        const r = find(tri);
        side[t] = open[r] ? 3 : volume[r] < 0 ? 2 : 1;
      }
  await pace.turn(0.38, 'sides');
}

// ───────────────────────── 4. 色を焼く ─────────────────────────

// 部品を「色見本（頂点色・単色）」と「画像」に振り分け、テクスチャと材質を用意する
async function bakeLook(parts, asSeen, pace) {
  const palette = new Palette(asSeen),
    pictures = new Pictures(asSeen);
  let done = 0,
    all = 0;
  for (const p of parts) all += p.idx.length;

  for (const p of parts) {
    if (p.look.map && !pictures.flatten(p))
      pictures.add(p); // 模様のある画像は画像のまま持っていく
    else palette.add(p); // それ以外は色見本へ
    done += p.idx.length;
    if (pace.due) await pace.turn(0.38 + (0.24 * done) / all);
  }

  palette.pack();
  await pace.turn(0.62, 'color');

  const files = [...(await palette.files(pace)), ...(await pictures.files(pace))];
  await pace.turn(0.7, 'texture');

  // 同じ見え方の部品は、1 枚のメッシュと材質にまとめる
  const groups = [];
  for (const p of parts) {
    const k = p.look,
      key = [p.picture ? p.picture.id : 'palette', k.alpha.toFixed(3), k.cutoff].join('|');
    let s = groups.find(s => s.key === key);
    if (!s) groups.push((s = {key, parts: [], picture: p.picture ?? null, alpha: k.alpha, cutoff: k.cutoff}));
    s.parts.push(p);
  }

  groups.sort((a, b) => (a.alpha < 1) - (b.alpha < 1)); // 透けるものは後ろに並べる
  for (const s of groups) {
    let n = 0,
      rough = 0,
      spec = 0;
    for (const {idx, look} of s.parts) {
      const k = look.unlit ? 0 : Math.min(1, look.specular);
      n += idx.length;
      spec += idx.length * k;
      rough += idx.length * (1 - k * (1 - look.roughness)); // RealityKit は鏡面を弱めても縁だけは光るので、弱いものほど粗くして抑える
    }
    s.roughness = rough / n;
    const f = Math.sqrt(Math.min(0.9, (F0_DIELECTRIC * spec) / n));
    s.ior = (1 + f) / (1 - f); // 正面反射率を屈折率に直す（RealityKit はここから鏡面の強さを決める）
  }

  return {groups, files, palette, pictures};
}

const encode = c => (c <= 0.0031308 ? c * 12.92 : 1.055 * Math.pow(c, 1 / 2.4) - 0.055);
const decode = s => (s <= 0.04045 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4));
const toByte = c => (c <= 0 ? 0 : c >= 1 ? 255 : Math.round(255 * encode(c)));
const LINEAR = Float32Array.from({length: 256}, (_, i) => decode(i / 255));

// 線形値 c のあたりで、sRGB が 1 進むと線形値がいくつ進むか
const slope = c => (c <= 0.0031308 ? 1 / 12.92 : (2.4 / 1.055) * Math.pow((encode(c) + 0.055) / 1.055, 1.4));

// toByte の早見表（画素の数だけ累乗を計算しないため）。暗い側を細かく引けるよう、平方根で引く
const BYTE = Uint8Array.from({length: 4097}, (_, i) => toByte((i / 4096) ** 2));
const quick = c => (c > 0 ? (c < 1 ? BYTE[(Math.sqrt(c) * 4096 + 0.5) | 0] : 255) : 0);

const luma = (a, i) => 0.2126 * a[i] + 0.7152 * a[i + 1] + 0.0722 * a[i + 2];

// ───────────── 見え方合わせ ─────────────
//
// 同じ材質でも、three.js の画面（ACESFilmic）と RealityKit とでは明るさの曲線が違う。そのまま渡すと中間の色が沈み、
// 暗い部屋では肌の自発光だけが橙色に浮く。そこで「正面から光が当たったとき画面で見えている色」を求め、
// RealityKit で同じ色に映る値へ直してから焼く。どちらも、白い面が 1 に映るように揃えて考える。

// RealityKit の曲線: 明るさ SHINE の面が SHOWN に映る（RealityRenderer・macOS 27 で灰色の札を撮った実測。1 を超える側も使う）。
// 曲線は Display P3 の R・G・B それぞれに掛かる（鮮やかな色の札 96 枚の実測と一致）
const SHINE = [0, 0.0025, 0.005, 0.01, 0.015, 0.02, 0.03, 0.04, 0.05, 0.07, 0.1, 0.14, 0.18, 0.28, 0.4, 0.56, 0.72, 0.84, 1, 1.2, 1.44, 1.68];
const SHOWN = [
  0, 0.0009, 0.0018, 0.0046, 0.0084, 0.0129, 0.0217, 0.0319, 0.0427, 0.0657, 0.1013, 0.1467, 0.1955, 0.3135, 0.4516, 0.62, 0.774, 0.878, 1, 1.1316,
  1.2728, 1.385,
];
const UNDO = Float32Array.from({length: 1386}, (_, i) => {
  // SHOWN → SHINE の逆引き（0.001 刻み）

  const d = i / 1000;
  let k = 1;
  while (k < SHOWN.length - 1 && SHOWN[k] < d) k++;
  return SHINE[k - 1] + ((SHINE[k] - SHINE[k - 1]) * (d - SHOWN[k - 1])) / (SHOWN[k] - SHOWN[k - 1]);
});
const undo = d => {
  const x = Math.min(Math.max(d, 0) * 1000, 1384.99),
    i = x | 0;
  return UNDO[i] + (UNDO[i + 1] - UNDO[i]) * (x - i);
};

// three.js の ACESFilmicToneMapping（Stephen Hill の近似・MIT）の、階調の部分
const filmic = x => (x * (x + 0.0245786) - 0.000090537) / (x * (0.983729 * x + 0.432951) + 0.238081);
const FILM_IN = 1 / 0.6,
  FILM_WHITE = 1 / filmic(FILM_IN);
const onScreen = v => Math.min(1, Math.max(0, v)) * FILM_WHITE; // 画面は 0〜1 の外を切り捨てる

// 線形の色 v（3 要素）を、その場で書き換える
function asShown(v) {
  const r = v[0] * FILM_IN,
    g = v[1] * FILM_IN,
    b = v[2] * FILM_IN;
  const R = filmic(0.59719 * r + 0.35458 * g + 0.04823 * b),
    G = filmic(0.076 * r + 0.90834 * g + 0.01566 * b),
    B = filmic(0.0284 * r + 0.13383 * g + 0.83777 * b);
  const x = onScreen(1.60475 * R - 0.53108 * G - 0.07367 * B),
    y = onScreen(-0.10208 * R + 1.10813 * G - 0.00605 * B),
    z = onScreen(-0.00327 * R - 0.07276 * G + 1.07602 * B);

  // sRGB → Display P3 → 曲線を戻す → sRGB
  const p = undo(0.82246 * x + 0.17754 * y),
    q = undo(0.03319 * x + 0.96681 * y),
    s = undo(0.01708 * x + 0.0724 * y + 0.91052 * z);
  v[0] = Math.max(0, 1.22494 * p - 0.22494 * q);
  v[1] = Math.max(0, -0.04206 * p + 1.04206 * q);
  v[2] = Math.max(0, -0.01964 * p - 0.07864 * q + 1.09827 * s);
}

// 部品の色 rgb（線形）を、テクスチャに焼く値へ直す。look.echo … 焼いた色の何倍を自発光にも写すか
function dress(look, rgb, asSeen) {
  const e = look.emissive,
    n = rgb.length / 3;
  let share = look.unlit ? UNLIT_MIX : 0;
  if (asSeen) {
    const glow = luma(e, 0),
      v = [0, 0, 0];
    let mean = 0;
    for (let i = 0; i < rgb.length; i += 3) {
      mean += luma(rgb, i) / n;
      for (let c = 0; c < 3; c++) v[c] = rgb[i + c] + e[c] + (look.kage ? (KAGE_HIKARI[c] - e[c]) * look.kage[i / 3] : 0);
      asShown(v);
      for (let c = 0; c < 3; c++) rgb[i + c] = v[c];
    }

    if (!look.unlit && glow > 0) share = Math.min(GLOW_MAX, glow / (glow + mean)); // 光によらず見えていた割合は、元の材質のまま保つ
    look.emissive = [0, 0, 0];
  }

  for (let i = 0; i < rgb.length; i++) rgb[i] = Math.min(1, Math.max(0, rgb[i] * (1 - share)));
  look.echo = share / (1 - share);
}

// ───────────── 色見本 ─────────────

class Palette {
  constructor(asSeen) {
    this.asSeen = asSeen;
    this.blocks = [];
    this.width = this.height = 0;
    this.glow = false;
    this.worst = 0;
  }

  // 部品の三角形を色平面のまとまりに分け、p.out に新しい頂点の並びを作る
  add(p) {
    const {idx, n, look} = p,
      src = look.colors;
    const rgb = new Float32Array(n * 3);
    for (let i = 0; i < rgb.length; i++) rgb[i] = Math.min(1, Math.max(0, (src ? src[i] : 1) * look.factor[i % 3]));
    dress(look, rgb, this.asSeen);
    if (look.echo > 0 || look.emissive.some(v => v > 0)) this.glow = true;

    const o = (p.out = {
      src: new Uint32Array(idx.length),
      at: new Float32Array(idx.length * 2),
      idx: new Uint32Array(idx.length),
      tri: new Uint32Array(idx.length / 3),
      n: 0,
      runs: [],
    });
    const slot = new Int32Array(n).fill(-1);
    let wrote = 0;

    // まとまり 1 つを、頂点と格子にする。色が収まらなければ半分に割ってやり直す
    const emit = (tris, fit, depth = 0) => {
      const first = o.n;
      for (const t of tris)
        for (let k = 0; k < 3; k++) {
          const v = idx[t * 3 + k];
          if (slot[v] < first) {
            slot[v] = o.n;
            o.src[o.n++] = v;
          }
        }

      if (depth && o.n - first <= 3) fit = fit.fresh(o.src.subarray(first, o.n)); // 分けた末に頂点が 3 つ以下になったら、その色だけで当てはめ直す
      const b = new Block(rgb, o.src.subarray(first, o.n), fit, look, () =>
        Int32Array.from({length: tris.length * 3}, (_, i) => slot[idx[tris[(i / 3) | 0] * 3 + (i % 3)]] - first)
      );

      if (!(b.error <= COLOR_MAX) && tris.length > 1 && depth < 12) {
        const at = tris
          .map(t => {
            let s = 0;
            for (let k = 0; k < 3; k++) s += b.at[(slot[idx[t * 3 + k]] - first) * 2 + b.long];
            return [s, t];
          })
          .sort((x, y) => x[0] - y[0]);
        for (let i = first; i < o.n; i++) slot[o.src[i]] = -1;
        o.n = first;
        emit(
          at.slice(0, at.length >> 1).map(x => x[1]),
          fit,
          depth + 1
        );
        emit(
          at.slice(at.length >> 1).map(x => x[1]),
          fit,
          depth + 1
        );
        return;
      }

      this.worst = Math.max(this.worst, b.error);
      b.settle();
      o.at.set(b.at, first * 2);
      b.at = null;
      for (const t of tris) {
        o.tri[wrote / 3] = t;
        for (let k = 0; k < 3; k++) o.idx[wrote++] = slot[idx[t * 3 + k]];
      }
      o.runs.push(this.blocks.length, first);
      this.blocks.push(b);
    };

    if (src) growPlanes(rgb, idx, emit);
    else {
      const fit = new PlaneFit(rgb, null);
      fit.start(idx[0]);
      emit(
        Array.from({length: idx.length / 3}, (_, i) => i),
        fit,
        99
      );
    }
  }

  // 格子を 1 枚の絵に詰める。
  // RealityKit は画像を読み込むとき、GPU の不可逆圧縮（8×8 テクセルごとに桁を落とす方式）をかける。その中に別の色が混ざると
  // 値が最大 15 段ずれたので、濃淡のある格子は 8 の倍数、単色は 4×4 に揃える（こうすると誤差は 8bit の丸めだけになる。実測）。
  // 似た色を隣どうしに置くのは、縮小表示でのにじみ対策
  pack() {
    const B = this.blocks;
    let area = 0,
      W = 32;
    for (const b of B) area += b.w * b.h;
    while (W * W < area) W <<= 1;
    const order = [...B].sort((p, q) => q.h - p.h || p.tone - q.tone);
    let x = 0,
      y = 0,
      h = 0;
    for (const b of order) {
      if (x + b.w > W) {
        x = 0;
        y += h;
        h = 0;
      }
      b.x = x;
      b.y = y;
      x += b.w;
      h = Math.max(h, b.h);
    }

    this.width = W;
    this.height = Math.max(16, Math.ceil((y + h) / 16) * 16);
  }

  async files(pace) {
    if (!this.blocks.length) return [];
    const {width: W, height: H} = this,
      base = new Uint8Array(W * H * 3),
      glow = this.glow ? new Uint8Array(W * H * 3) : null;
    for (const b of this.blocks) {
      b.paint(base, glow, W);
      if (pace.due) await pace.turn();
    }
    const out = [['tex/base.png', await encodePNG(base, W, H, pace)]];
    if (glow) out.push(['tex/glow.png', await encodePNG(glow, W, H, pace)]);
    return out;
  }

  // 頂点の UV（USD は左下が原点）
  texcoords(o) {
    const out = new Float32Array(o.n * 2);
    for (let r = 0; r < o.runs.length; r += 2) {
      const b = this.blocks[o.runs[r]],
        end = o.runs[r + 3] ?? o.n;
      for (let i = o.runs[r + 1]; i < end; i++) {
        out[i * 2] = (b.x + o.at[i * 2]) / this.width;
        out[i * 2 + 1] = 1 - (b.y + o.at[i * 2 + 1]) / this.height;
      }
    }

    return out;
  }
}

// 三角形を隣へ隣へと広げ、色が 1 点 → 1 直線 → 1 平面 に収まるあいだ、同じまとまりに入れる
function growPlanes(rgb, idx, emit) {
  const T = idx.length / 3,
    across = neighbours(idx);
  const tight = new Float32Array(rgb.length);
  for (let i = 0; i < tight.length; i++) tight[i] = 255 / (COLOR_TOL * slope(rgb[i]));

  const owner = new Int32Array(T).fill(-1),
    stamp = new Int32Array(rgb.length / 3).fill(-1),
    queue = new Int32Array(T);
  const fit = new PlaneFit(rgb, tight),
    keep = new Float64Array(6);

  for (let seed = 0, id = 0; seed < T; seed++) {
    if (owner[seed] >= 0) continue;
    fit.start(idx[seed * 3]);
    const tris = [];
    let head = 0,
      tail = 0;
    queue[tail++] = seed;
    owner[seed] = id;

    while (head < tail) {
      const t = queue[head++],
        dim = fit.dim;
      keep.set(fit.e);
      let ok = true;
      for (let k = 0; k < 3 && ok; k++) {
        const v = idx[t * 3 + k];
        if (stamp[v] !== id && fit.off(v) > 1) ok = fit.widen(v);
      }
      if (!ok) {
        fit.dim = dim;
        fit.e.set(keep);
        owner[t] = -1;
        continue;
      }

      tris.push(t);
      for (let k = 0; k < 3; k++) {
        stamp[idx[t * 3 + k]] = id;
        const h = across[t * 3 + k];
        if (h < 0) continue;
        const u = (h / 3) | 0;
        if (owner[u] < 0) {
          owner[u] = id;
          queue[tail++] = u;
        }
      }
    }

    emit(tris, fit);
    id++;
  }
}

// 色の点・直線・平面への当てはめ。ずれは sRGB の段で測る
class PlaneFit {
  constructor(rgb, tight) {
    this.rgb = rgb;
    this.tight = tight ?? new Float32Array(rgb.length).fill(1);
    this.base = [0, 0, 0];
    this.e = new Float64Array(6);
    this.dim = 0;
    this.s = this.t = 0;
  }

  start(v) {
    for (let c = 0; c < 3; c++) this.base[c] = this.rgb[v * 3 + c];
    this.dim = 0;
  }

  // 頂点 verts の色だけで作り直した当てはめ
  fresh(verts) {
    const f = new PlaneFit(this.rgb, this.tight);
    f.start(verts[0]);
    for (const v of verts) if (f.off(v) > 0.1) f.widen(v);
    return f;
  }

  // 収まらない色が来たら次元を 1 つ増やす。平面からもはみ出すなら断る
  widen(v) {
    if (this.dim === 2) return false;
    for (let c = 0; c < 3; c++) this.e[this.dim * 3 + c] = this.rgb[v * 3 + c] - this.base[c];
    this.dim++;
    return true;
  }

  // 当てはめからのずれ（1 で許容いっぱい）。平面の中の座標を s, t に残す
  off(v) {
    const {rgb, tight, base, e} = this,
      o = v * 3;
    const w0 = tight[o],
      w1 = tight[o + 1],
      w2 = tight[o + 2];
    const r0 = (rgb[o] - base[0]) * w0,
      r1 = (rgb[o + 1] - base[1]) * w1,
      r2 = (rgb[o + 2] - base[2]) * w2;
    this.s = this.t = 0;
    if (this.dim === 0) return Math.max(Math.abs(r0), Math.abs(r1), Math.abs(r2));

    const a0 = e[0] * w0,
      a1 = e[1] * w1,
      a2 = e[2] * w2;
    const aa = a0 * a0 + a1 * a1 + a2 * a2,
      ar = a0 * r0 + a1 * r1 + a2 * r2;
    if (this.dim === 1) {
      const s = (this.s = ar / aa);
      return Math.max(Math.abs(r0 - s * a0), Math.abs(r1 - s * a1), Math.abs(r2 - s * a2));
    }

    const b0 = e[3] * w0,
      b1 = e[4] * w1,
      b2 = e[5] * w2;
    const bb = b0 * b0 + b1 * b1 + b2 * b2,
      ab = a0 * b0 + a1 * b1 + a2 * b2,
      br = b0 * r0 + b1 * r1 + b2 * r2,
      det = aa * bb - ab * ab;
    if (!(det > 1e-12 * aa * bb)) return Infinity;
    const s = (this.s = (ar * bb - br * ab) / det),
      t = (this.t = (br * aa - ar * ab) / det);
    return Math.max(Math.abs(r0 - s * a0 - t * b0), Math.abs(r1 - s * a1 - t * b1), Math.abs(r2 - s * a2 - t * b2));
  }
}

// 辺をはさんだ隣の三角形（半辺の番号）。無ければ -1
function neighbours(idx) {
  const H = idx.length;
  let size = 32;
  while (size < H * 2) size <<= 1;
  const mask = size - 1,
    lo = new Int32Array(size),
    hi = new Int32Array(size).fill(-1),
    at = new Int32Array(size),
    out = new Int32Array(H).fill(-1);
  for (let h = 0; h < H; h++) {
    const a = idx[h],
      b = idx[h % 3 === 2 ? h - 2 : h + 1],
      p = a < b ? a : b,
      q = a < b ? b : a;
    for (let s = (Math.imul(p, 73856093) ^ Math.imul(q, 19349663)) & mask; ; s = (s + 1) & mask) {
      if (hi[s] < 0) {
        hi[s] = q;
        lo[s] = p;
        at[s] = h;
        break;
      }
      if (hi[s] !== q || lo[s] !== p) continue;
      const o = at[s];
      if (o >= 0) {
        out[o] = h;
        out[h] = o;
        at[s] = -2;
      } // 3 枚目以降がつながる辺は、つなげない
      break;
    }
  }

  return out;
}

// 色平面 1 枚ぶんの格子。色 = base + a × A + b × B（線形 RGB）
class Block {
  constructor(rgb, verts, fit, look, corners) {
    const n = verts.length,
      {base, e, dim} = fit;
    this.look = look;
    this.base = [...base];
    this.dim = dim;
    this.A = [0, 0, 0];
    this.B = [0, 0, 0];
    this.range = [0, 0, 0, 0];
    this.at = new Float32Array(n * 2); // 頂点ごとの (a, b)。settle() の後はテクセル単位の位置
    if (dim) this.layAxes(verts, fit);

    // GPU の補間は 1 テクセルの間が 256 段しかない。暗い色から明るい色まで跨ぐときは格子を細かくする
    const low = [1, 1, 1],
      mean = [0, 0, 0],
      last = GRIDS.length - 1;
    for (const v of verts)
      for (let c = 0; c < 3; c++) {
        const q = rgb[v * 3 + c];
        if (q < low[c]) low[c] = q;
        mean[c] += q / n;
      }
    const [a0, a1, b0, b1] = this.range;
    const need = (D, r) => {
      let m = 1;
      for (let c = 0; c < 3; c++) m = Math.max(m, (Math.abs(D[c]) * r) / slope(low[c]) - 0.05);
      const i = GRIDS.findIndex(g => g[0] > m);
      return i < 0 ? last : i;
    };
    let i = dim ? need(this.A, a1 - a0) : -1,
      k = dim === 2 ? need(this.B, b1 - b0) : -1;
    this.long = b1 - b0 > a1 - a0 ? 1 : 0;

    for (;;) {
      [this.na, this.gx] = GRIDS[i] ?? [1, 0];
      [this.nb, this.gy] = GRIDS[k] ?? [1, 0];
      this.error = this.check(rgb, verts, corners);
      if (this.error <= COLOR_MAX || ((dim < 1 || i === last) && (dim < 2 || k === last))) break;
      if (dim) i = Math.min(last, i + 1);
      if (dim === 2) k = Math.min(last, k + 1);
    }

    this.w = dim ? this.na + 2 * this.gx : 4;
    this.h = dim === 2 ? this.nb + 2 * this.gy : dim ? 8 : 4;
    this.tone = weave(toByte(mean[0]), toByte(mean[1]), toByte(mean[2]));
  }

  // 格子の 2 方向を決める。四隅の色が 0〜1 をはみ出すと焼けないので、R・G・B が一定になる向きも候補にする
  layAxes(verts, fit) {
    const {at, base, A, B} = this,
      {e, dim} = fit,
      n = verts.length;
    const L = Math.hypot(e[0], e[1], e[2]),
      f = [e[0] / L, e[1] / L, e[2] / L];

    if (dim === 1) {
      let a0 = Infinity,
        a1 = -Infinity;
      for (let i = 0; i < n; i++) {
        fit.off(verts[i]);
        const a = (at[i * 2] = fit.s * L);
        if (a < a0) a0 = a;
        if (a > a1) a1 = a;
      }
      for (let c = 0; c < 3; c++) A[c] = f[c];
      this.range = [a0, a1, 0, 0];
      return;
    }

    // 平面の中に直交する 2 本 (f, g) を取り、頂点の色をその座標で表す
    const along = e[3] * f[0] + e[4] * f[1] + e[5] * f[2];
    let g = [e[3] - along * f[0], e[4] - along * f[1], e[5] - along * f[2]];
    const M = Math.hypot(...g);
    g = g.map(v => v / M);
    let mx = 0,
      my = 0,
      sxx = 0,
      sxy = 0,
      syy = 0;
    for (let i = 0; i < n; i++) {
      fit.off(verts[i]);
      mx += at[i * 2] = fit.s * L + fit.t * along;
      my += at[i * 2 + 1] = fit.t * M;
    }
    mx /= n;
    my /= n;
    for (let i = 0; i < n; i++) {
      const x = at[i * 2] - mx,
        y = at[i * 2 + 1] - my;
      sxx += x * x;
      sxy += x * y;
      syy += y * y;
    }

    // 候補の向き: 広がりの主軸 2 本と、R・G・B が一定になる 3 本。三角形 1 枚だけなら 3 本の辺（頂点が格子の角にぴったり乗る）
    const single = n === 3,
      ways = [];
    if (single)
      for (const [i, j] of [
        [0, 1],
        [1, 2],
        [2, 0],
      ]) {
        const x = at[j * 2] - at[i * 2],
          y = at[j * 2 + 1] - at[i * 2 + 1],
          h = Math.hypot(x, y);
        ways.push([x / h, y / h]);
      }
    else {
      const turn = 0.5 * Math.atan2(2 * sxy, sxx - syy);
      ways.push([Math.cos(turn), Math.sin(turn)], [-Math.sin(turn), Math.cos(turn)]);
      for (let c = 0; c < 3; c++) {
        const h = Math.hypot(f[c], g[c]);
        if (h > 1e-3) ways.push([-g[c] / h, f[c] / h]);
      }
    }

    let best = null;
    search: for (let i = 0; i < ways.length; i++)
      for (let j = i + 1; j < ways.length; j++) {
        const u = ways[i],
          v = ways[j],
          det = u[0] * v[1] - u[1] * v[0];
        if (Math.abs(det) < (single ? 1e-9 : 0.2)) continue; // ほぼ平行な 2 本は使わない
        let a0 = Infinity,
          a1 = -Infinity,
          b0 = Infinity,
          b1 = -Infinity;
        for (let k = 0; k < n; k++) {
          const x = at[k * 2],
            y = at[k * 2 + 1],
            a = (x * v[1] - y * v[0]) / det,
            b = (u[0] * y - u[1] * x) / det;
          if (a < a0) a0 = a;
          if (a > a1) a1 = a;
          if (b < b0) b0 = b;
          if (b > b1) b1 = b;
        }

        let over = 0; // 四隅のはみ出し（sRGB の段）
        for (let k = 0; k < 4; k++) {
          const a = k & 1 ? a1 : a0,
            b = k & 2 ? b1 : b0,
            x = a * u[0] + b * v[0],
            y = a * u[1] + b * v[1];
          for (let c = 0; c < 3; c++) {
            const q = base[c] + x * f[c] + y * g[c];
            over = Math.max(over, -q / slope(0), (q - 1) / slope(1));
          }
        }

        over = Math.max(0, over * 255 - 0.5);
        const main = i + j === 1,
          cost = over + (main ? 0 : 0.02);
        if (!best || cost < best.cost) best = {cost, u, v, det, range: [a0, a1, b0, b1]};
        if (main && over === 0) break search; // 主軸どうしで収まるなら、それが一番小さい
      }

    const {u, v, det} = best;
    this.range = best.range;
    for (let c = 0; c < 3; c++) {
      A[c] = u[0] * f[c] + u[1] * g[c];
      B[c] = v[0] * f[c] + v[1] * g[c];
    }
    for (let i = 0; i < n; i++) {
      const x = at[i * 2],
        y = at[i * 2 + 1];
      at[i * 2] = (x * v[1] - y * v[0]) / det;
      at[i * 2 + 1] = (u[0] * y - u[1] * x) / det;
    }
  }

  // 格子点 (x, y) の色（線形・0〜1 に収める前）
  texel(x, y, c) {
    const [a0, a1, b0, b1] = this.range;
    const a = this.na > 1 ? a0 + ((a1 - a0) * x) / (this.na - 1) : a0,
      b = this.nb > 1 ? b0 + ((b1 - b0) * y) / (this.nb - 1) : b0;
    return this.base[c] + a * this.A[c] + b * this.B[c];
  }

  // 格子の中での位置（0 〜 na-1, 0 〜 nb-1）
  place(i, k) {
    const lo = this.range[k * 2],
      hi = this.range[k * 2 + 1],
      n = k ? this.nb : this.na;
    return n > 1 && hi > lo ? Math.min(1, Math.max(0, (this.at[i * 2 + k] - lo) / (hi - lo))) * (n - 1) : 0; // 幅がほぼ 0 のとき、丸めだけで格子の外へ出ないように挟む
  }

  // 8bit に丸めた格子から GPU と同じ補間で読み戻し、元の頂点色との最大差（sRGB の段）を返す
  check(rgb, verts, corners) {
    const {na, nb} = this,
      grid = new Float32Array(na * nb * 3),
      want = [0, 0, 0];
    let worst = 0,
      spill = false;
    for (let y = 0, o = 0; y < nb; y++)
      for (let x = 0; x < na; x++)
        for (let c = 0; c < 3; c++) {
          const q = this.texel(x, y, c);
          if (q < -1e-4 || q > 1.002) spill = true;
          grid[o++] = q === q ? LINEAR[quick(q)] : NaN;
        }

    const look = (fx, fy) => {
      // 格子の (fx, fy) で読める色と want の差

      const x = Math.min(na - 1, fx | 0),
        y = Math.min(nb - 1, fy | 0),
        u = fx - x,
        v = fy - y;
      const p = (y * na + x) * 3,
        q = p + (x + 1 < na ? 3 : 0),
        down = y + 1 < nb ? na * 3 : 0;
      for (let c = 0; c < 3; c++) {
        const got = (grid[p + c] * (1 - u) + grid[q + c] * u) * (1 - v) + (grid[p + down + c] * (1 - u) + grid[q + down + c] * u) * v;
        const d = (Math.abs(got - want[c]) * 255) / slope(Math.min(got, want[c])); // 微小な差なので傾きで段に直す
        if (!(d <= worst)) worst = d === d ? d : Infinity; // NaN は、後の頂点で上書きされないように無限大にしておく
      }
    };

    for (let i = 0; i < verts.length; i++) {
      for (let c = 0; c < 3; c++) want[c] = rgb[verts[i] * 3 + c];
      look(this.place(i, 0), this.place(i, 1));
    }

    // 焼けない色（0〜1 の外）を含む格子は、三角形の内側だけがずれることがある。辺の真ん中と重心でも確かめる
    if (spill && worst <= COLOR_MAX)
      for (let t = 0, k = corners(); t < k.length; t += 3)
        for (const w of PROBES) {
          let x = 0,
            y = 0;
          want.fill(0);
          for (let j = 0; j < 3; j++)
            if (w[j]) {
              const i = k[t + j];
              x += w[j] * this.place(i, 0);
              y += w[j] * this.place(i, 1);
              for (let c = 0; c < 3; c++) want[c] += w[j] * rgb[verts[i] * 3 + c];
            }
          look(x, y);
        }

    return worst;
  }

  // 頂点の位置を、余白を含めたテクセル単位に直す
  settle() {
    for (let i = 0; i < this.at.length / 2; i++) {
      const x = this.na > 1 ? this.gx + 0.5 + this.place(i, 0) : this.w / 2,
        y = this.nb > 1 ? this.gy + 0.5 + this.place(i, 1) : this.h / 2;
      this.at[i * 2] = x;
      this.at[i * 2 + 1] = y;
    }
  }

  // 余白にも同じ平面の続きを塗る
  paint(base, glow, W) {
    const {look, gx, gy} = this;
    for (let y = 0; y < this.h; y++)
      for (let x = 0; x < this.w; x++) {
        const o = ((this.y + y) * W + this.x + x) * 3;
        for (let c = 0; c < 3; c++) {
          const q = Math.min(1, Math.max(0, this.texel(x - gx, y - gy, c)));
          base[o + c] = quick(q);
          if (glow) glow[o + c] = quick(look.echo ? q * look.echo : look.emissive[c]);
        }
      }
  }
}

// 似た色が近くに並ぶ番号（RGB の各ビットを編む）
function weave(r, g, b) {
  let o = 0;
  for (let i = 7; i >= 0; i--) o = o * 8 + ((((r >> i) & 1) << 2) | (((g >> i) & 1) << 1) | ((b >> i) & 1));
  return o;
}

// ───────────── 画像 ─────────────

class Pictures {
  constructor(asSeen) {
    this.asSeen = asSeen;
    this.list = [];
    this.pixels = new Map();
  }

  // テクスチャの画素を読む（同じ画像は 1 回だけ）
  read(map) {
    const image = map.image;
    if (this.pixels.has(image)) return this.pixels.get(image);
    const k = Math.min(1, PICTURE_MAX / Math.max(image.width, image.height)),
      w = Math.max(1, Math.round(image.width * k)),
      h = Math.max(1, Math.round(image.height * k));
    const g = makeCanvas(w, h).getContext('2d', {willReadFrequently: true});
    g.drawImage(image, 0, 0, w, h);
    const px = {w, h, data: g.getImageData(0, 0, w, h).data};
    this.pixels.set(image, px);
    return px;
  }

  // 頂点の UV を画像の中の位置（左上が原点・テクセル単位）に直す
  spots(p) {
    const {uv, map} = p.look,
      {w, h} = this.read(map),
      out = new Float32Array(uv.length);
    map.updateMatrix();
    const m = map.matrix.elements;
    for (let i = 0; i < uv.length; i += 2) {
      const u = m[0] * uv[i] + m[3] * uv[i + 1] + m[6],
        v = m[1] * uv[i] + m[4] * uv[i + 1] + m[7];
      out[i] = u * w;
      out[i + 1] = (map.flipY ? 1 - v : v) * h;
    }

    return out;
  }

  // 画像の模様が頂点の間隔より粗い（＝頂点色で足りる）なら、頂点色に直して true を返す
  flatten(p) {
    const {idx, n, look} = p,
      px = this.read(look.map),
      at = (p.spots = this.spots(p));
    if (look.emissiveMapped) {
      for (let c = 0; c < 3; c++) look.factor[c] *= 1 + look.emissive[c];
      look.emissive = [0, 0, 0];
    } // 画像つきの弱い自発光は、地の色に含める
    if (look.cutoff || look.alpha < 1) return false;

    const got = new Float32Array(n * 3),
      a = [0, 0, 0],
      T = idx.length / 3;
    let bad = 0;
    for (let v = 0; v < n; v++) {
      peek(px, at[v * 2], at[v * 2 + 1], a);
      got.set(a, v * 3);
    }
    for (let t = 0; t < T; t++) {
      const i = idx[t * 3],
        j = idx[t * 3 + 1],
        k = idx[t * 3 + 2];
      let worst = 0;
      for (const [p, q, r] of PROBES) {
        peek(px, p * at[i * 2] + q * at[j * 2] + r * at[k * 2], p * at[i * 2 + 1] + q * at[j * 2 + 1] + r * at[k * 2 + 1], a);
        for (let c = 0; c < 3; c++)
          worst = Math.max(worst, Math.abs(encode(a[c]) - encode(p * got[i * 3 + c] + q * got[j * 3 + c] + r * got[k * 3 + c])));
      }

      if (worst > 6 / 255 && ++bad > T * 0.02) return false;
    }

    if (look.colors) for (let i = 0; i < got.length; i++) got[i] *= look.colors[i];
    look.colors = got;
    look.map = null;
    return true;
  }

  add(p) {
    const {idx, look} = p,
      key = [[...look.factor, ...look.emissive].map(v => v.toFixed(4)), look.unlit, !!look.colors].join('|');
    let q = this.list.find(q => q.key === key && q.map.image === look.map.image);
    if (!q) this.list.push((q = {id: 'picture' + this.list.length, key, map: look.map, look, parts: []}));
    q.parts.push(p);
    p.picture = q;

    // 使っている頂点だけを残す
    const slot = new Int32Array(p.n).fill(-1),
      o = (p.out = {src: new Uint32Array(p.n), idx: new Uint32Array(idx.length), tri: Uint32Array.from(p.side, (_, t) => t), n: 0});
    for (let i = 0; i < idx.length; i++) {
      const v = idx[i];
      if (slot[v] < 0) {
        slot[v] = o.n;
        o.src[o.n++] = v;
      }
      o.idx[i] = slot[v];
    }
  }

  texcoords({out: o, spots, look}) {
    const {w, h} = this.read(look.map),
      out = new Float32Array(o.n * 2);
    for (let i = 0; i < o.n; i++) {
      const v = o.src[i];
      out[i * 2] = spots[v * 2] / w;
      out[i * 2 + 1] = 1 - spots[v * 2 + 1] / h;
    }
    return out;
  }

  // 材質の色を掛け、見え方を合わせた画像を書き出す。大きくて透けない絵は JPEG、ほかは PNG
  async files(pace) {
    const out = [];
    for (const q of this.list) {
      const px = this.read(q.map),
        {w, h} = px,
        {factor, emissive, unlit, colors, alpha, cutoff} = q.look,
        keep = unlit ? 1 - UNLIT_MIX : 1;
      const v = [0, 0, 0],
        img = new ImageData(w, h),
        d = img.data,
        s = px.data;

      // 線形の色を 1 画素ぶん焼く（弱い自発光は、地の色に含める）
      const put = (o, r, g, b) => {
        v[0] = r * factor[0] + emissive[0];
        v[1] = g * factor[1] + emissive[1];
        v[2] = b * factor[2] + emissive[2];
        if (this.asSeen) asShown(v);
        for (let c = 0; c < 3; c++) d[o + c] = quick(v[c] * keep);
      };

      let clear = false;
      for (let i = 0, last = -1; i < d.length; i += 4) {
        const code = s[i] | (s[i + 1] << 8) | (s[i + 2] << 16);
        if (code === last) {
          d[i] = d[i - 4];
          d[i + 1] = d[i - 3];
          d[i + 2] = d[i - 2];
        } else put(i, LINEAR[s[i]], LINEAR[s[i + 1]], LINEAR[s[i + 2]]); // 隣と同じ色なら写すだけ
        last = code;
        d[i + 3] = s[i + 3];
        if (s[i + 3] < 250) clear = true;
        if (!(i & 0xffff) && pace.due) await pace.turn();
      }

      if (colors)
        for (const p of q.parts) {
          this.tint(p, px, put);
          if (pace.due) await pace.turn();
        }
      q.alpha = clear && (alpha < 1 || cutoff > 0);
      if (!q.alpha) for (let i = 3; i < d.length; i += 4) d[i] = 255;

      const cv = makeCanvas(w, h),
        photo = !q.alpha && w * h > 65536;
      cv.getContext('2d').putImageData(img, 0, 0);
      const blob = await canvasBlob(cv, photo ? 'image/jpeg' : 'image/png', 0.92);
      q.file = `tex/${q.id}.${blob.type === 'image/jpeg' ? 'jpg' : 'png'}`;
      out.push([q.file, new Uint8Array(await blob.arrayBuffer())]);
      await pace.turn();
    }

    return out;
  }

  // 頂点色を画像に掛け込む（三角形を UV の上で塗る。縁は 1.5 テクセル広げる）
  tint(p, px, put) {
    const {idx, spots: at, look} = p,
      {w, h, data} = px,
      seen = new Uint8Array(w * h),
      v = [0, 0, 0];
    for (const grow of [0, 1.5])
      for (let t = 0; t < idx.length; t += 3) {
        const [i, j, k] = [idx[t], idx[t + 1], idx[t + 2]];
        const x0 = at[i * 2],
          y0 = at[i * 2 + 1],
          x1 = at[j * 2],
          y1 = at[j * 2 + 1],
          x2 = at[k * 2],
          y2 = at[k * 2 + 1];
        const det = (x1 - x0) * (y2 - y0) - (x2 - x0) * (y1 - y0);
        if (Math.abs(det) < 1e-9) continue;
        const ex = (grow * Math.max(Math.hypot(x2 - x1, y2 - y1), Math.hypot(x2 - x0, y2 - y0), Math.hypot(x1 - x0, y1 - y0))) / Math.abs(det);
        for (let y = Math.max(0, Math.floor(Math.min(y0, y1, y2) - grow)); y <= Math.min(h - 1, Math.max(y0, y1, y2) + grow); y++)
          for (let x = Math.max(0, Math.floor(Math.min(x0, x1, x2) - grow)); x <= Math.min(w - 1, Math.max(x0, x1, x2) + grow); x++) {
            if (seen[y * w + x]) continue;
            const X = x + 0.5 - x0,
              Y = y + 0.5 - y0;
            let q = (X * (y2 - y0) - Y * (x2 - x0)) / det,
              r = (Y * (x1 - x0) - X * (y1 - y0)) / det;
            if (q < -ex || r < -ex || q + r > 1 + ex) continue;
            seen[y * w + x] = 1;
            q = Math.min(1, Math.max(0, q));
            r = Math.min(1 - q, Math.max(0, r));
            for (let c = 0; c < 3; c++)
              v[c] =
                LINEAR[data[(y * w + x) * 4 + c]] * ((1 - q - r) * look.colors[i * 3 + c] + q * look.colors[j * 3 + c] + r * look.colors[k * 3 + c]);
            put((y * w + x) * 4, ...v);
          }
      }
  }
}

const PROBES = [
  [0.5, 0.5, 0],
  [0, 0.5, 0.5],
  [0.5, 0, 0.5],
  [1 / 3, 1 / 3, 1 / 3],
];

// 画像から線形の色を読む（双一次補間・外側は繰り返し）
function peek({w, h, data}, x, y, out) {
  x -= 0.5;
  y -= 0.5;
  const xf = Math.floor(x),
    yf = Math.floor(y),
    u = x - xf,
    v = y - yf,
    X = ((xf % w) + w) % w,
    Y = ((yf % h) + h) % h,
    X1 = (X + 1) % w,
    Y1 = (Y + 1) % h;
  for (let c = 0; c < 3; c++)
    out[c] =
      (LINEAR[data[(Y * w + X) * 4 + c]] * (1 - u) + LINEAR[data[(Y * w + X1) * 4 + c]] * u) * (1 - v) +
      (LINEAR[data[(Y1 * w + X) * 4 + c]] * (1 - u) + LINEAR[data[(Y1 * w + X1) * 4 + c]] * u) * v;
}

function makeCanvas(w, h) {
  if (typeof document === 'undefined') return new OffscreenCanvas(w, h);
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

const canvasBlob = (c, type, q) =>
  c.convertToBlob
    ? c.convertToBlob({type, quality: q})
    : new Promise((ok, ng) => c.toBlob(b => (b ? ok(b) : ng(new Error('toUsdz: 画像を書き出せません'))), type, q));

// ───────────── PNG（canvas を通さないので、色が 1 段も変わらない）─────────────

async function encodePNG(rgb, w, h, pace) {
  // 左・上・左上から予想した値との差だけを書く（PNG の Paeth フィルター）。濃淡の多い絵はこれで 3 割ほど小さくなる
  const n = w * 3,
    raw = new Uint8Array(h * (n + 1));
  for (let y = 0, i = 0, o = 0; y < h; y++) {
    raw[o++] = 4;
    for (let x = 0; x < n; x++, i++) {
      const a = x > 2 ? rgb[i - 3] : 0,
        b = y ? rgb[i - n] : 0,
        c = x > 2 && y ? rgb[i - n - 3] : 0;
      const e = a + b - c,
        pa = Math.abs(e - a),
        pb = Math.abs(e - b),
        pc = Math.abs(e - c);
      raw[o++] = rgb[i] - (pa <= pb && pa <= pc ? a : pb <= pc ? b : c);
    }

    if (pace.due) await pace.turn();
  }

  const head = new Uint8Array(13),
    v = new DataView(head.buffer);
  v.setUint32(0, w);
  v.setUint32(4, h);
  head.set([8, 2, 0, 0, 0], 8);

  const chunk = (name, data) => {
    const c = new Uint8Array(data.length + 12),
      d = new DataView(c.buffer);
    d.setUint32(0, data.length);
    for (let i = 0; i < 4; i++) c[4 + i] = name.charCodeAt(i);
    c.set(data, 8);
    d.setUint32(data.length + 8, crc32(c.subarray(4, data.length + 8)));
    return c;
  };

  return join([
    Uint8Array.of(137, 80, 78, 71, 13, 10, 26, 10),
    chunk('IHDR', head),
    chunk('sRGB', Uint8Array.of(0)),
    chunk('IDAT', zlibSync(raw, {level: 1})),
    chunk('IEND', new Uint8Array(0)),
  ]);
}

// ───────────────────────── 5. 綴じる ─────────────────────────

const WEIGHT_STEPS = 1023; // 骨の重みの刻み。1024 種までなら USD の早見表つき圧縮が効く
const BACK = 1,
  ONE_SIDED = 2,
  MIRRORED = 4; // 点の種類の印: 裏の面・片面だけの材質・左右反転して付けた小物

// 同じ見え方の部品を 1 枚のメッシュにつなぐ。点は仕上がりの座標（m）に直しておく
//
// RealityKit は、骨で動くメッシュの法線を「点を共有する三角形」から計算し直す（書いておいた法線は、静止のときだけ使われる）。
// 色の境目で点を分けるとそこに筋が出るので、点は位置・法線・重みが同じなら必ず 1 つにまとめ、UV だけを三角形の角ごとに持たせる。
// 裏の三角形は、法線が打ち消し合わないように点を分ける
async function weldMeshes(parts, look, rig, motion, place, keepNormals, pace, trace) {
  const still = motion.steps ? null : skinMatrices(rig, motion, 0, place.space); // 動かないときは、姿勢を点に焼き込む
  const w = new Float64Array(4),
    j = new Int32Array(4),
    round = UNLIT_ROUND * place.height;
  let done = 0;
  const all = look.groups.reduce((n, g) => n + g.parts.length, 0);

  for (const s of look.groups) {
    let corners = 0,
      spots = 0;
    for (const p of s.parts) {
      spots += p.out.n;
      for (const t of p.out.tri) corners += p.side[t] === 3 ? 6 : 3;
    }
    const g = (s.mesh = {uv: new Float32Array(spots * 2), idx: new Int32Array(corners), st: new Int32Array(corners)}),
      points = new Points(spots, !still);
    const lift = still || !keepNormals ? 0 : GAP * place.height; // 支えを入れるときは、裏の面を少し離す（holdNormals を参照）
    let at = 0,
      to = 0;

    for (const p of s.parts) {
      const {pos, nor, skin, out, side} = p,
        {idx, tri, src} = out,
        film = p.look.alpha < 1 ? stackFilms(p) : null;
      const M = still ? new Matrix4() : place.base.clone();
      if (skin) M.multiply(skin.bind); // await をまたいで使うので、共有の作業用行列は使わない
      const mirror = !skin && get34(_m, motion.world, p.rigid * 12).determinant() < 0; // 左右反転して付けた小物は、三角形の巻きも逆になる
      const N = new Matrix3().getNormalMatrix(M).elements,
        flip = M.determinant() < 0 !== mirror,
        e = M.elements;

      // 元の頂点 v の、表（face = 1）か裏（-1）の点の番号
      const point = (v, face) => {
        let x = pos[v * 3],
          y = pos[v * 3 + 1],
          z = pos[v * 3 + 2],
          a = nor[v * 3],
          b = nor[v * 3 + 1],
          c = nor[v * 3 + 2];
        let X = e[0] * x + e[4] * y + e[8] * z + e[12],
          Y = e[1] * x + e[5] * y + e[9] * z + e[13],
          Z = e[2] * x + e[6] * y + e[10] * z + e[14];
        let A = N[0] * a + N[3] * b + N[6] * c,
          B = N[1] * a + N[4] * b + N[7] * c,
          C = N[2] * a + N[5] * b + N[8] * c;

        // 重みを大きい順に並べる
        let sum = 0;
        for (let k = 0; k < 4; k++) {
          w[k] = skin ? skin.weight[v * 4 + k] : k ? 0 : 1;
          j[k] = w[k] > 0 ? (skin ? skin.map[skin.index[v * 4 + k]] : p.rigid) : 0;
          sum += w[k];
        }
        for (let k = 1; k < 4; k++)
          for (let l = k; l > 0 && w[l] > w[l - 1]; l--) {
            const u = w[l],
              h = j[l];
            w[l] = w[l - 1];
            j[l] = j[l - 1];
            w[l - 1] = u;
            j[l - 1] = h;
          }

        if (still) {
          x = X;
          y = Y;
          z = Z;
          a = A;
          b = B;
          c = C;
          X = Y = Z = A = B = C = 0;
          for (let k = 0; k < 4; k++) {
            const u = w[k] / sum,
              h = j[k] * 12;
            if (!u) continue;
            X += u * (still[h] * x + still[h + 3] * y + still[h + 6] * z + still[h + 9]);
            A += u * (still[h] * a + still[h + 3] * b + still[h + 6] * c);
            Y += u * (still[h + 1] * x + still[h + 4] * y + still[h + 7] * z + still[h + 10]);
            B += u * (still[h + 1] * a + still[h + 4] * b + still[h + 7] * c);
            Z += u * (still[h + 2] * x + still[h + 5] * y + still[h + 8] * z + still[h + 11]);
            C += u * (still[h + 2] * a + still[h + 5] * b + still[h + 8] * c);
          }
        }

        const l = (Math.hypot(A, B, C) || 1) * face;
        A /= l;
        B /= l;
        C /= l; // 裏の点は法線を逆にする（three.js の両面表示と同じ）
        const h = (film ? film[v] * place.height : 0) + (face < 0 ? lift : 0);
        X += A * h;
        Y += B * h;
        Z += C * h;
        if (p.look.unlit) {
          A = X / round;
          C = Z / round;
          B = 1 / Math.hypot(A, 0.5, C);
          A *= B;
          C *= B;
          B *= 0.5;
        } // 光を受けない材質は、体の軸から外へ向かう滑らかな法線にそろえる

        // 重みは、合計がちょうど 1 になるように刻む
        let left = WEIGHT_STEPS;
        if (!still)
          for (let k = 3; k >= 0; k--) {
            w[k] = k ? Math.round((w[k] / sum) * WEIGHT_STEPS) : left;
            left -= w[k];
            if (!w[k]) j[k] = 0;
          }
        return points.add(X, Y, Z, A, B, C, (face < 0 ? BACK : 0) + (p.material.side === 2 ? 0 : ONE_SIDED) + (mirror ? MIRRORED : 0), j, w);
      };

      const made = []; // 検査用: 点の番号 → 元の頂点と表裏
      for (const face of [1, 2]) {
        const slot = new Int32Array(p.n).fill(-1),
          ahead = (face === 1) !== flip;
        for (let t = 0; t < tri.length; t++) {
          if (!(side[tri[t]] & face)) continue;
          for (let k = 0; k < 3; k++) {
            const o = idx[t * 3 + (ahead || !k ? k : 3 - k)],
              v = src[o];
            if (slot[v] < 0) {
              slot[v] = point(v, face === 1 ? 1 : -1);
              if (trace) made.push(slot[v], v, face);
            }
            g.idx[to] = slot[v];
            g.st[to++] = at + o;
          }

          if (!(t & 1023) && pace.due) await pace.turn(0.7 + (0.1 * done) / all);
        }
      }

      g.uv.set(p.picture ? look.pictures.texcoords(p) : look.palette.texcoords(out), at * 2);
      trace?.push({group: look.groups.indexOf(s), mesh: p.mesh, look: p.look, points: made, spots: src.slice(0, out.n)}); // 検査用: 出力がどこから来たか
      at += out.n;
      done++;
      p.out = null;
    }

    Object.assign(g, points.finish());
    dropPinched(g);
    g.seen = [g.n, g.idx.length / 3]; // 支えを足す前の、点と三角形の数
    if (lift) await holdNormals(g, lift, pace);
  }

  await pace.turn(0.8, 'weld');
  return look.groups;
}

// 近い点をまとめたために、同じ点を二度使うようになった三角形（つぶれて見えない）を除く
function dropPinched(g) {
  const {idx, st} = g;
  let to = 0;
  for (let t = 0; t < idx.length; t += 3) {
    const a = idx[t],
      b = idx[t + 1],
      c = idx[t + 2];
    if (a === b || b === c || a === c) continue;
    if (to !== t)
      for (let k = 0; k < 3; k++) {
        idx[to + k] = idx[t + k];
        st[to + k] = st[t + k];
      }
    to += 3;
  }
  if (to === idx.length) return;
  g.idx = idx.slice(0, to);
  g.st = st.slice(0, to);
}

// ───────────── 法線の支え ─────────────
//
// RealityKit は、骨で曲げるメッシュの法線を、毎コマ「その点を使う三角形の、面積で重みづけした平均」に作り直す（macOS 27 で実測）。
// 公式モデルの顔や髪は、陰がきれいに出るように法線を整えてあるので、形どおりに作り直されると、鼻や頬に余計な陰が出る。
// そこで、作り直すと向きの変わるひと続きの面には次の 2 つを足し、書いた法線がそのまま出るようにする。
//   ・同じ点を使う、裏返しの三角形             … 平均が打ち消し合って 0 になる。裏向きなので、表からは見えない
//   ・点ごとに 1 枚、書いた法線を向いた極小の三角形 … 残るのはこの向きだけ。0.02mm なので見えない。足した点は、元の点と同じ重みで動く
// 重みづけの規則が違う環境でも打ち消し合いは変わらず、法線を作り直さない環境では書いた法線がそのまま使われる。
// 両面を描く面では、裏の面を GAP だけ離しておき、裏返しの三角形がその下に隠れるようにする
async function holdNormals(g, tiny, pace) {
  const {n, points: P, normals: N, joint: J, weight: W, kind, idx, st} = g,
    sum = new Float64Array(n * 4),
    corner = new Int32Array(n);
  const root = Int32Array.from({length: n}, (_, i) => i),
    find = v => {
      while (root[v] !== v) v = root[v] = root[root[v]];
      return v;
    };

  // 作り直される法線（外積の和）と、まわりの広さ。つながった三角形は、ひと続きの面とみなす
  for (let t = 0; t < idx.length; t += 3) {
    const a = idx[t] * 3,
      b = idx[t + 1] * 3,
      c = idx[t + 2] * 3;
    const ex = P[b] - P[a],
      ey = P[b + 1] - P[a + 1],
      ez = P[b + 2] - P[a + 2],
      fx = P[c] - P[a],
      fy = P[c + 1] - P[a + 1],
      fz = P[c + 2] - P[a + 2];
    const s = kind[idx[t]] & MIRRORED ? -1 : 1,
      x = s * (ey * fz - ez * fy),
      y = s * (ez * fx - ex * fz),
      z = s * (ex * fy - ey * fx),
      l = Math.sqrt(x * x + y * y + z * z);
    for (let k = t; k < t + 3; k++) {
      const v = idx[k],
        o = v * 4;
      sum[o] += x;
      sum[o + 1] += y;
      sum[o + 2] += z;
      sum[o + 3] += l;
      corner[v] = st[k];
    }
    root[find(idx[t])] = find(idx[t + 1]);
    root[find(idx[t + 1])] = find(idx[t + 2]);
    if (!(t & 4095) && pace.due) await pace.turn();
  }

  // 面ごとに、向きの変わる点を数えて、支えを入れるかどうかを決める
  const all = new Float64Array(n),
    off = new Float64Array(n),
    limit = Math.cos((HOLD_ANGLE * Math.PI) / 180);
  for (let v = 0; v < n; v++) {
    const r = find(v),
      i = v * 3,
      x = sum[v * 4],
      y = sum[v * 4 + 1],
      z = sum[v * 4 + 2];
    all[r] += kind[v] & ONE_SIDED ? Infinity : 1; // 片面だけの材質は、裏を見せてはいけないので対象にしない
    if (!(x * N[i] + y * N[i + 1] + z * N[i + 2] > limit * Math.sqrt(x * x + y * y + z * z))) off[r]++;
  }
  const held = Uint8Array.from({length: n}, (_, v) => (off[find(v)] >= all[find(v)] * HOLD_SHARE ? 1 : 0));
  let more = 0,
    turned = 0;
  for (const h of held) more += h;
  for (let t = 0; t < idx.length; t += 3) turned += held[idx[t]];
  if (!more) return;
  if (pace.due) await pace.turn();

  const widen = (key, room) => {
    const a = new g[key].constructor(g[key].length + room);
    a.set(g[key]);
    return (g[key] = a);
  };
  const points = widen('points', more * 6),
    normals = widen('normals', more * 6),
    joint = widen('joint', more * 8),
    weight = widen('weight', more * 8);
  const tri = widen('idx', (turned + more) * 3),
    uv = widen('st', (turned + more) * 3);
  const a = new Vector3(),
    b = new Vector3(),
    up = new Vector3();
  let to = idx.length;

  for (let t = 0; t < idx.length; t += 3)
    if (held[idx[t]])
      for (const k of [t, t + 2, t + 1]) {
        tri[to] = idx[k];
        uv[to++] = st[k];
      }

  for (let v = 0; v < n; v++) {
    if (!held[v]) continue;

    // 極小の三角形は、点 v から「面の下へ沈む向き a」と「面に沿う向き b」へ張る。面より外へは出ない
    up.fromArray(N, v * 3);
    a.fromArray(sum, v * 4)
      .divideScalar(-sum[v * 4 + 3] || -1)
      .addScaledVector(up, -a.dot(up));
    if (!(a.lengthSq() > 1e-6)) a.set(Math.abs(up.x) < 0.7 ? 1 : 0, Math.abs(up.x) < 0.7 ? 0 : 1, 0).addScaledVector(up, -a.dot(up));
    b.crossVectors(up, a.normalize());

    const size = Math.max(tiny, 0.01 * Math.sqrt(sum[v * 4 + 3])); // 大きな三角形に囲まれた点では、打ち消しの端数に負けない大きさにする
    tri[to] = v;
    uv[to++] = corner[v];
    for (const d of kind[v] & MIRRORED ? [b, a] : [a, b]) {
      const q = g.n++;
      tri[to] = q;
      uv[to++] = corner[v];
      for (let k = 0; k < 3; k++) {
        points[q * 3 + k] = P[v * 3 + k] + d.getComponent(k) * size;
        normals[q * 3 + k] = N[v * 3 + k];
      }
      for (let k = 0; k < 4; k++) {
        joint[q * 4 + k] = J[v * 4 + k];
        weight[q * 4 + k] = W[v * 4 + k];
      }
    }
    if (!(v & 4095) && pace.due) await pace.turn();
  }

  g.extent = boxOf(points);
}

// 点の表。位置・重み・表裏が同じで、法線もほぼ同じ（骨で曲げるメッシュは 20 度未満、静止なら 1 度未満）なら、同じ点とみなす
class Points {
  constructor(guess, skinned) {
    this.near = skinned ? 0.94 : 0.9998;
    this.n = 0;
    this.size = 1 << (34 - Math.clz32(Math.max(16, guess)));
    this.table = new Int32Array(this.size).fill(-1);
    this.grow(guess, skinned);
  }

  grow(room, skinned) {
    const wider = (old, Type, n) => {
      const a = new Type(room * n);
      if (old) a.set(old);
      return a;
    };
    this.room = room;
    this.points = wider(this.points, Float32Array, 3);
    this.normals = wider(this.normals, Float32Array, 3);
    this.kind = wider(this.kind, Uint8Array, 1);
    if (skinned) {
      this.joint = wider(this.joint, Int32Array, 4);
      this.weight = wider(this.weight, Int32Array, 4);
    }
  }

  add(x, y, z, a, b, c, kind, j, w) {
    const {points: P, normals: N, joint: J, weight: W, table, size} = this;
    const kx = Math.round(x * 1e7),
      ky = Math.round(y * 1e7),
      kz = Math.round(z * 1e7); // 0.1μm 刻み
    let h = Math.imul(kx, 73856093) ^ Math.imul(ky, 19349663) ^ Math.imul(kz, 83492791);
    h ^= h >>> 15;
    for (; ; h++) {
      const i = table[(h &= size - 1)];
      if (i < 0) break;
      if (this.kind[i] !== kind) continue;
      const t = i * 3,
        o = i * 4;
      if (Math.abs(P[t] - x) + Math.abs(P[t + 1] - y) + Math.abs(P[t + 2] - z) > 1.5e-7 || N[t] * a + N[t + 1] * b + N[t + 2] * c < this.near)
        continue;
      if (
        J &&
        (J[o] !== j[0] ||
          J[o + 1] !== j[1] ||
          J[o + 2] !== j[2] ||
          J[o + 3] !== j[3] ||
          Math.abs(W[o] - w[0]) + Math.abs(W[o + 1] - w[1]) + Math.abs(W[o + 2] - w[2]) > 4)
      )
        continue;
      return i;
    }

    if (this.n === this.room) this.grow(this.room * 2, !!J);
    const i = (table[h] = this.n++);
    this.points.set([x, y, z], i * 3);
    this.normals.set([a, b, c], i * 3);
    this.kind[i] = kind;
    if (J) {
      this.joint.set(j, i * 4);
      this.weight.set(w, i * 4);
    }
    return i;
  }

  finish() {
    const {n} = this,
      points = this.points.slice(0, n * 3);
    return {
      n,
      kind: this.kind,
      points,
      normals: this.normals.slice(0, n * 3),
      joint: this.joint?.slice(0, n * 4),
      weight: this.weight?.slice(0, n * 4),
      extent: boxOf(points),
    };
  }
}

// 透ける部品の頂点ごとの浮かせ幅（背丈との比）。RealityKit は透ける面でも奥行きを書き込むので、同じ高さに重ねた膜は
// 2 枚目から消えてしまう。頂点でつながったひと続きを 1 枚の膜とみなし、描く順に少しずつ外へ浮かせる
function stackFilms({idx, n}) {
  const root = Int32Array.from({length: n}, (_, i) => i),
    find = v => {
      while (root[v] !== v) v = root[v] = root[root[v]];
      return v;
    };
  for (let t = 0; t < idx.length; t += 3) {
    root[find(idx[t])] = find(idx[t + 1]);
    root[find(idx[t + 1])] = find(idx[t + 2]);
  }
  const order = new Map();
  for (const v of idx) {
    const r = find(v);
    if (!order.has(r)) order.set(r, order.size);
  }
  const gap = Math.min(GAP, (10 * GAP) / order.size);
  return Float32Array.from(root, (_, v) => (order.get(find(v)) ?? 0) * gap);
}

// 骨と動きを仕上がりの座標に直す（placeModel の「座標の約束」のとおり）
function placeBones(rig, motion, place) {
  const {joints} = rig,
    J = joints.length,
    {p, q, s, world, frames} = motion,
    {space, base, unit, turn, scale} = place;
  const ry = new Quaternion().setFromRotationMatrix(turn),
    k = scale / unit;

  for (let a = 0; a < frames * J; a++) {
    _v.fromArray(p, a * 3);
    if (joints[a % J].parent < 0) {
      _v.applyMatrix4(space);
      _q.fromArray(q, a * 4)
        .premultiply(ry)
        .toArray(q, a * 4);
      _s.fromArray(s, a * 3)
        .multiplyScalar(k)
        .toArray(s, a * 3);
    } else _v.multiplyScalar(unit);
    _v.toArray(p, a * 3);
  }

  const bind = new Float64Array(J * 16),
    rest = new Float64Array(J * 16),
    shrink = new Matrix4().makeScale(1 / unit, 1 / unit, 1 / unit);
  for (let j = 0; j < J; j++) {
    if (joints[j].inv) _m.copy(joints[j].inv).invert().premultiply(base);
    else get34(_m, world, j * 12).premultiply(space);
    _m.multiply(shrink).toArray(bind, j * 16);
    _m.compose(_v.fromArray(p, j * 3), _q.fromArray(q, j * 4), _s.fromArray(s, j * 3)).toArray(rest, j * 16);
  }

  return {bind, rest};
}

// USD の場面を組み立てて、.usdc のバイト列にする
async function writeStage({groups, look, rig, motion, place, info}, pace) {
  const c = new Crate(),
    J = rig.joints.length,
    moving = motion.steps > 0;
  const uniform = {uniform: true},
    vertex = {interpolation: 'vertex'},
    four = {interpolation: 'vertex', elementSize: 4};
  const extent = box => c.array('Vec3f', box, 2);

  c.open('Chara', 'Xform', {apiSchemas: c.tokenListOp(['Preliminary_AnchoringAPI']), kind: c.token('component')});
  c.attr('preliminary:anchoring:type', 'token', c.token('plane'), uniform);
  c.attr('preliminary:planeAnchoring:alignment', 'token', c.token('horizontal'), uniform);

  c.open('Body', moving ? 'SkelRoot' : 'Xform', moving ? {apiSchemas: c.tokenListOp(['SkelBindingAPI'])} : {});

  if (moving) {
    const {bind, rest} = placeBones(rig, motion, place),
      names = c.tokens(rig.joints.map(j => j.path));
    const times = c.doubles(Array.from({length: motion.frames}, (_, f) => f));

    c.attr('extent', 'float3[]', extent(place.extent));
    c.rel('skel:skeleton', '/Chara/Body/Skeleton');

    c.open('Skeleton', 'Skeleton', {apiSchemas: c.tokenListOp(['SkelBindingAPI'])});
    c.attr('joints', 'token[]', names, uniform);
    c.attr('bindTransforms', 'matrix4d[]', c.array('Matrix4d', bind, J), uniform);
    c.attr('restTransforms', 'matrix4d[]', c.array('Matrix4d', rest, J), uniform);
    c.rel('skel:animationSource', '/Chara/Body/Skeleton/Motion');

    c.open('Motion', 'SkelAnimation');
    c.attr('joints', 'token[]', names, uniform);
    c.attr('translations', 'float3[]', c.frames('Vec3f', motion.p, J, times, motion.frames));
    c.attr('rotations', 'quatf[]', c.frames('Quatf', motion.q, J, times, motion.frames));
    c.attr('scales', 'half3[]', c.frames('Vec3h', toHalf(motion.s), J, times, motion.frames));
    c.close();
    c.close();
    await pace.turn(0.83);
  }

  info.verts = info.tris = 0;
  info.joints = J;
  info.place = {...place, space: place.space.toArray(), base: place.base.toArray(), turn: undefined, extent: [...place.extent]};
  info.palette = {width: look.palette.width, height: look.palette.height, blocks: look.palette.blocks.length, worst: look.palette.worst};
  info.looks = groups.map(s => ({key: s.key, seen: s.mesh.seen, roughness: s.roughness, ior: s.ior, alpha: s.alpha}));
  for (const [i, s] of groups.entries()) {
    const g = s.mesh;
    info.verts += g.n;
    info.tris += g.idx.length / 3;
    c.open('Mesh' + i, 'Mesh', {apiSchemas: c.tokenListOp(moving ? ['SkelBindingAPI', 'MaterialBindingAPI'] : ['MaterialBindingAPI'])});
    c.attr('doubleSided', 'bool', c.bool(false), uniform); // 裏は三角形として持っている
    c.attr('extent', 'float3[]', extent(g.extent));
    c.attr('faceVertexCounts', 'int[]', c.ints(new Int32Array(g.idx.length / 3).fill(3)));
    c.attr('faceVertexIndices', 'int[]', c.ints(g.idx));
    await pace.turn();
    c.rel('material:binding', '/Chara/Looks/Look' + i);
    c.attr('normals', 'normal3f[]', c.array('Vec3f', g.normals, g.n), vertex);
    c.attr('points', 'point3f[]', c.array('Vec3f', g.points, g.n));
    c.attr('primvars:st', 'texCoord2f[]', c.array('Vec2f', g.uv, g.uv.length / 2), {interpolation: 'faceVarying'});
    c.attr('primvars:st:indices', 'int[]', c.ints(g.st));
    await pace.turn();
    if (moving) {
      c.attr('primvars:skel:geomBindTransform', 'matrix4d', c.identity());
      c.attr('primvars:skel:jointIndices', 'int[]', c.ints(g.joint), four);
      await pace.turn();
      c.attr(
        'primvars:skel:jointWeights',
        'float[]',
        c.table(
          Float32Array.from({length: WEIGHT_STEPS + 1}, (_, k) => k / WEIGHT_STEPS),
          g.weight
        ),
        four
      );
      await pace.turn();
      c.rel('skel:skeleton', '/Chara/Body/Skeleton');
    }

    c.attr('subdivisionScheme', 'token', c.token('none'), uniform);
    c.close();
    s.mesh = null;
  }

  c.close();

  c.open('Looks', 'Scope');
  groups.forEach((s, i) => writeMaterial(c, s, '/Chara/Looks/Look' + i, look.palette));
  c.close();
  c.close();

  const {steps, rate} = motion;
  const bytes = c.finish({
    autoPlay: c.bool(moving),
    customLayerData: c.dictionary({Apple: c.dictionary({preferredIblVersion: c.int(2)})}), // Quick Look の新しい照明を使う
    defaultPrim: c.token('Chara'),
    ...(moving && {
      startTimeCode: c.double(0),
      endTimeCode: c.double(steps),
      timeCodesPerSecond: c.double(rate),
      framesPerSecond: c.double(rate),
      playbackMode: c.token('loop'),
    }),
    metersPerUnit: c.double(1),
    upAxis: c.token('Y'),
  });
  await pace.turn(0.95, 'usdc');
  return bytes;
}

// UsdPreviewSurface の材質。色見本なら地の色と自発光の 2 枚、画像なら 1 枚
function writeMaterial(c, s, path, palette) {
  const pic = s.picture,
    unlit = pic?.look.unlit,
    base = pic ? pic.file : 'tex/base.png',
    glow = pic ? unlit && base : palette.glow && 'tex/glow.png';
  const wrap = pic ? 'repeat' : 'clamp';

  c.open(path.split('/').pop(), 'Material');
  c.attr('outputs:surface', 'token', c.link(path + '/Surface.outputs:surface'));

  c.open('Surface', 'Shader');
  c.attr('info:id', 'token', c.token('UsdPreviewSurface'), {uniform: true});
  c.attr('inputs:diffuseColor', 'color3f', c.link(path + '/Base.outputs:rgb'));
  if (glow) c.attr('inputs:emissiveColor', 'color3f', c.link(path + (glow === base ? '/Base' : '/Glow') + '.outputs:rgb'));
  c.attr('inputs:ior', 'float', c.float(s.ior));
  c.attr('inputs:metallic', 'float', c.float(0));
  if (pic?.alpha) c.attr('inputs:opacity', 'float', c.link(path + '/Base.outputs:a'));
  else if (s.alpha < 1) c.attr('inputs:opacity', 'float', c.float(s.alpha));
  if (pic?.alpha && s.cutoff) c.attr('inputs:opacityThreshold', 'float', c.float(s.cutoff));
  c.attr('inputs:roughness', 'float', c.float(s.roughness));
  c.attr('outputs:surface', 'token');
  c.close();

  for (const [name, file] of glow && glow !== base
    ? [
        ['Base', base],
        ['Glow', glow],
      ]
    : [['Base', base]]) {
    c.open(name, 'Shader');
    c.attr('info:id', 'token', c.token('UsdUVTexture'), {uniform: true});
    c.attr('inputs:file', 'asset', c.asset(file));
    c.attr('inputs:sourceColorSpace', 'token', c.token('sRGB'));
    c.attr('inputs:st', 'float2', c.link(path + '/UV.outputs:result'));
    c.attr('inputs:wrapS', 'token', c.token(wrap));
    c.attr('inputs:wrapT', 'token', c.token(wrap));
    c.attr('outputs:rgb', 'float3');
    if (pic?.alpha) c.attr('outputs:a', 'float');
    c.close();
  }

  c.open('UV', 'Shader');
  c.attr('info:id', 'token', c.token('UsdPrimvarReader_float2'), {uniform: true});
  c.attr('inputs:varname', 'string', c.string('st'));
  c.attr('outputs:result', 'float2');
  c.close();
  c.close();
}

// ───────────── USD バイナリ（crate 0.8.0）の書き手 ─────────────
//
// 値は先頭から順に書き足し、それを指す 8 バイトの札（型・印・位置）を返す。札は [下位, 上位] の対で持つ。
// 最後に、名前・項目・道筋・仕様の表をまとめて書く

const TYPE = {
  Bool: 1,
  Int: 3,
  Float: 8,
  Double: 9,
  String: 10,
  Token: 11,
  AssetPath: 12,
  Matrix4d: 15,
  Quatf: 17,
  Vec2f: 20,
  Vec3f: 24,
  Vec3h: 25,
  Dictionary: 31,
  TokenListOp: 32,
  PathListOp: 34,
  TokenVector: 41,
  Specifier: 42,
  Variability: 44,
  TimeSamples: 46,
  DoubleVector: 48,
};
const IS_ARRAY = 0x80000000,
  IS_INLINED = 0x40000000,
  IS_COMPRESSED = 0x20000000;
const SPEC_ATTRIBUTE = 1,
  SPEC_PRIM = 6,
  SPEC_ROOT = 7,
  SPEC_RELATIONSHIP = 8;

class Crate {
  constructor() {
    this.out = new Sink(1 << 22);
    this.out.skip(88);
    this.names = new Map([[';-)', 0]]); // 0 番は使わない（道筋の表で、負の番号と区別できなくなるため）
    this.strings = new Map();
    this.paths = new Map();
    this.top = {path: '', kids: [], props: []};
    this.stack = [this.top];
    this.pathId('/');
  }

  // ── 番号つきの表 ──
  id(table, key) {
    let i = table.get(key);
    if (i === undefined) table.set(key, (i = table.size));
    return i;
  }
  name(s) {
    return this.id(this.names, s);
  }
  stringId(s) {
    return this.id(this.strings, this.name(s));
  }
  pathId(p) {
    return this.id(this.paths, p);
  }

  // ── 札に直接入る値 ──
  inline(type, value) {
    return [value >>> 0, (IS_INLINED | (TYPE[type] << 16)) >>> 0];
  }
  bool(v) {
    return this.inline('Bool', v ? 1 : 0);
  }
  int(v) {
    return this.inline('Int', v);
  }
  float(v) {
    return this.inline('Float', floatBits(v));
  }
  double(v) {
    return Math.fround(v) === v ? this.inline('Double', floatBits(v)) : this.rep('Double', 0, o => o.f64(v));
  }
  token(s) {
    return this.inline('Token', this.name(s));
  }
  string(s) {
    return this.inline('String', this.stringId(s));
  }
  asset(s) {
    return this.inline('AssetPath', this.name(s));
  }
  identity() {
    return this.inline('Matrix4d', 0x01010101);
  }

  // ── 別の場所に書いて、位置を札に入れる値 ──
  rep(type, flags, write) {
    const o = this.out;
    o.align(8);
    const at = o.n;
    write(o);
    return [at, (flags | (TYPE[type] << 16)) >>> 0];
  }
  array(type, data, count) {
    return this.rep(type, IS_ARRAY, o => {
      o.u64(count);
      o.view(data);
    });
  }
  tokens(list) {
    return this.rep('Token', IS_ARRAY, o => {
      o.u64(list.length);
      for (const s of list) o.u32(this.name(s));
    });
  }
  tokenVector(list) {
    return this.rep('TokenVector', 0, o => {
      o.u64(list.length);
      for (const s of list) o.u32(this.name(s));
    });
  }
  tokenListOp(list) {
    return this.rep('TokenListOp', 0, o => {
      o.u8(0x20);
      o.u64(list.length);
      for (const s of list) o.u32(this.name(s));
    });
  } // 0x20 = prepend
  target(path) {
    return this.rep('PathListOp', 0, o => {
      o.u8(0x03);
      o.u64(1);
      o.u32(this.pathId(path));
    });
  } // 0x03 = 明示の並び
  doubles(list) {
    return this.rep('DoubleVector', 0, o => {
      o.u64(list.length);
      for (const v of list) o.f64(v);
    });
  }
  ints(data) {
    if (data.length < 16) return this.array('Int', data, data.length);
    return this.rep('Int', IS_ARRAY | IS_COMPRESSED, o => {
      o.u64(data.length);
      o.packed(packInts(data));
    });
  }

  // 小数の並びを「早見表＋番号」で書く
  table(lut, index) {
    return this.rep('Float', IS_ARRAY | IS_COMPRESSED, o => {
      o.u64(index.length);
      o.u8(0x74);
      o.u32(lut.length);
      o.view(lut);
      o.packed(packInts(index));
    });
  }

  dictionary(items) {
    return this.rep('Dictionary', 0, o => {
      const keys = Object.keys(items);
      o.u64(keys.length);
      for (const k of keys) {
        o.u32(this.stringId(k));
        o.u64(8);
        o.rep(items[k]);
      }
    });
  }

  // n コマぶん並んだ値（1 コマに count 個）を、時間つきの値にする。全コマ同じなら 1 コマ分だけ書く
  frames(type, data, count, times, n) {
    const step = data.length / n;
    const constant = data.every((v, i) => i < step || Math.abs(v - data[i % step]) <= (type === 'Vec3h' ? 0 : 1e-6));
    if (constant) return this.array(type, data.subarray(0, step), count);
    const reps = Array.from({length: n}, (_, f) => this.array(type, data.subarray(f * step, (f + 1) * step), count));
    const r = this.rep('TimeSamples', 0, o => {
      o.u64(8);
      o.rep(times);
      o.u64(8);
      o.u64(n);
      for (const r of reps) o.rep(r);
    });
    return Object.assign(r, {field: 'timeSamples'});
  }
  link(path) {
    return Object.assign(this.target(path), {field: 'connectionPaths'});
  }

  // ── 場面の組み立て ──
  open(name, typeName, meta = {}) {
    const up = this.stack.at(-1),
      node = {
        name,
        path: up.path + '/' + name,
        kids: [],
        props: [],
        spec: SPEC_PRIM,
        meta: {specifier: this.inline('Specifier', 0), typeName: this.token(typeName), ...meta},
      };
    up.kids.push(node);
    this.stack.push(node);
    this.pathId(node.path);
  }
  close() {
    this.stack.pop();
  }
  attr(name, typeName, value, {uniform, interpolation, elementSize} = {}) {
    this.prop(name, SPEC_ATTRIBUTE, {
      custom: this.bool(false),
      typeName: this.token(typeName),
      variability: this.inline('Variability', uniform ? 1 : 0),
      ...(value && {[value.field ?? 'default']: value}),
      ...(elementSize && {elementSize: this.int(elementSize)}),
      ...(interpolation && {interpolation: this.token(interpolation)}),
    });
  }
  rel(name, path) {
    this.prop(name, SPEC_RELATIONSHIP, {variability: this.inline('Variability', 1), targetPaths: this.target(path)});
  }
  prop(name, spec, meta) {
    const up = this.stack.at(-1),
      path = up.path + '.' + name;
    this.pathId(path);
    up.props.push({name, path, spec, meta, kids: [], props: []});
  }

  // ── 仕上げ: 表を書く ──
  finish(meta) {
    const top = this.top;
    Object.assign(top, {path: '/', spec: SPEC_ROOT, meta});

    // 子の名前の並びを項目に足しながら、先祖から順に一列に並べる
    const prims = [],
      props = [];
    const walk = node => {
      if (node.kids.length) node.meta.primChildren = this.tokenVector(node.kids.map(k => k.name));
      if (node.props.length) node.meta.properties = this.tokenVector(node.props.map(k => k.name));
      prims.push(node);
      props.push(...node.props);
      node.kids.forEach(walk);
    };
    walk(top);

    // 項目（名前＋値）と、その組み合わせ。同じものは使い回す
    const fields = new Map(),
      sets = new Map(),
      setList = [],
      specs = [[], [], []];
    for (const node of [...prims, ...props]) {
      const set = Object.entries(node.meta).map(([k, r]) => this.id(fields, `${this.name(k)},${r[0]},${r[1]}`)),
        key = set.join();
      if (!sets.has(key)) {
        sets.set(key, setList.length);
        setList.push(...set, -1);
      }
      specs[0].push(this.pathId(node.path));
      specs[1].push(sets.get(key));
      specs[2].push(node.spec);
    }

    // 道筋の木。葉は -2、子だけなら -1、兄弟だけなら 0、両方なら兄弟までの距離
    const tree = [[], [], []];
    const plant = (node, more) => {
      const at = tree[0].length,
        below = [...node.kids, ...node.props];
      tree[0].push(this.pathId(node.path));
      tree[1].push(node === top ? 0 : node.spec === SPEC_PRIM ? this.name(node.name) : -this.name(node.name));
      tree[2].push(0);
      below.forEach((k, i) => plant(k, i < below.length - 1));
      tree[2][at] = below.length ? (more ? tree[0].length - at : -1) : more ? 0 : -2;
    };
    plant(top, false);

    const o = this.out,
      toc = [],
      text = new TextEncoder();
    const section = (name, write) => {
      const at = o.n;
      write();
      toc.push([name, at, o.n - at]);
    };
    const intColumn = list => o.packed(packInts(Int32Array.from(list)));

    section('TOKENS', () => {
      const raw = text.encode([...this.names.keys()].join('\0') + '\0');
      o.u64(this.names.size);
      o.u64(raw.length);
      o.packed(lz4(raw));
    });
    section('STRINGS', () => {
      o.u64(this.strings.size);
      for (const i of this.strings.keys()) o.u32(i);
    });
    section('FIELDS', () => {
      const rows = [...fields.keys()].map(k => k.split(',').map(Number)),
        reps = new Uint32Array(rows.length * 2);
      rows.forEach((r, i) => {
        reps[i * 2] = r[1];
        reps[i * 2 + 1] = r[2];
      });
      o.u64(rows.length);
      intColumn(rows.map(r => r[0]));
      o.packed(lz4(new Uint8Array(reps.buffer)));
    });
    section('FIELDSETS', () => {
      o.u64(setList.length);
      intColumn(setList);
    });
    section('PATHS', () => {
      o.u64(this.paths.size);
      o.u64(tree[0].length);
      tree.forEach(intColumn);
    });
    section('SPECS', () => {
      o.u64(specs[0].length);
      specs.forEach(intColumn);
    });

    const tocAt = o.n;
    o.u64(toc.length);
    for (const [name, at, size] of toc) {
      const b = new Uint8Array(16);
      b.set(text.encode(name));
      o.view(b);
      o.u64(at);
      o.u64(size);
    }

    const bytes = o.b.subarray(0, o.n);
    bytes.set(text.encode('PXR-USDC'));
    bytes[9] = 8; // 版 0.8.0
    o.v.setUint32(16, tocAt, true);
    return bytes;
  }
}

// 伸びるバイト列（下位バイトが先）
class Sink {
  constructor(size) {
    this.b = new Uint8Array(size);
    this.v = new DataView(this.b.buffer);
    this.n = 0;
  }
  skip(k) {
    // k バイトぶんの席を取り、その先頭を返す

    if (this.n + k > this.b.length) {
      const b = new Uint8Array(Math.max(this.b.length * 2, this.n + k));
      b.set(this.b.subarray(0, this.n));
      this.b = b;
      this.v = new DataView(b.buffer);
    }
    const at = this.n;
    this.n += k;
    return at;
  }
  align(a) {
    this.skip((a - (this.n % a)) % a);
  }
  u8(v) {
    const at = this.skip(1);
    this.b[at] = v;
  }
  u16(v) {
    const at = this.skip(2);
    this.v.setUint16(at, v, true);
  }
  u32(v) {
    const at = this.skip(4);
    this.v.setUint32(at, v, true);
  }
  u64(v) {
    const at = this.skip(8);
    this.v.setUint32(at, v, true);
    this.v.setUint32(at + 4, v / 4294967296, true);
  }
  f64(v) {
    const at = this.skip(8);
    this.v.setFloat64(at, v, true);
  }
  rep(r) {
    this.u32(r[0]);
    this.u32(r[1]);
  }
  view(a) {
    const at = this.skip(a.byteLength);
    this.b.set(new Uint8Array(a.buffer, a.byteOffset, a.byteLength), at);
  }
  packed(bytes) {
    this.u64(bytes.length);
    this.view(bytes);
  }
}

const _f = new Float32Array(1),
  _u = new Uint32Array(_f.buffer);
function floatBits(v) {
  _f[0] = v;
  return _u[0];
}

function toHalf(a) {
  const o = new Uint16Array(a.length);
  for (let i = 0; i < a.length; i++) o[i] = DataUtils.toHalfFloat(a[i]);
  return o;
}

// 整数の並びを詰める: 隣との差を取り、いちばん多い差は 2 ビットだけ、ほかは 1・2・4 バイトで書いてから LZ4
function packInts(a) {
  const n = a.length,
    diff = new Int32Array(n),
    tally = new Map(),
    out = new Sink(4 + ((n + 3) >> 2) + n * 4);
  let prev = 0,
    common = 0,
    best = 0;
  for (let i = 0; i < n; i++) {
    const d = (diff[i] = a[i] - prev);
    prev = a[i];
    const k = (tally.get(d) ?? 0) + 1;
    tally.set(d, k);
    if (k > best) {
      best = k;
      common = d;
    }
  }

  const {b, v} = out;
  v.setInt32(0, common, true);
  let at = 4 + ((n + 3) >> 2);
  for (let i = 0; i < n; i++) {
    const d = diff[i];
    let code = 0;
    if (d === common) continue;
    if (d >= -128 && d < 128) {
      code = 1;
      b[at++] = d;
    } else if (d >= -32768 && d < 32768) {
      code = 2;
      v.setInt16(at, d, true);
      at += 2;
    } else {
      code = 3;
      v.setInt32(at, d, true);
      at += 4;
    }
    b[4 + (i >> 2)] |= code << ((i & 3) * 2);
  }

  return lz4(b.subarray(0, at));
}

// LZ4 のブロック 1 個（先頭の 0 は USD の「分割なし」の印）
function lz4(src) {
  const n = src.length,
    out = new Uint8Array(n + ((n / 255) | 0) + 24),
    seen = new Int32Array(1 << 14).fill(-1);
  let o = 1,
    i = 0,
    from = 0;
  const more = k => {
    for (; k >= 255; k -= 255) out[o++] = 255;
    out[o++] = k;
  };
  const literals = (end, match) => {
    const k = end - from;
    out[o++] = (Math.min(k, 15) << 4) | Math.min(match, 15);
    if (k >= 15) more(k - 15);
    out.set(src.subarray(from, end), o);
    o += k;
  };

  while (i <= n - 13) {
    // 仕様: 末尾 12 バイトからは一致を始めず、最後の 5 バイトは必ずそのまま書く

    const w = src[i] | (src[i + 1] << 8) | (src[i + 2] << 16) | (src[i + 3] << 24),
      h = Math.imul(w, 2654435761) >>> 18,
      p = seen[h];
    seen[h] = i;
    if (p < 0 || i - p > 65535 || (src[p] | (src[p + 1] << 8) | (src[p + 2] << 16) | (src[p + 3] << 24)) !== w) {
      i += 1 + ((i - from) >> 6);
      continue;
    }
    let k = 4;
    const stop = n - 5 - i;
    while (k < stop && src[p + k] === src[i + k]) k++;
    literals(i, k - 4);
    out[o++] = i - p;
    out[o++] = (i - p) >> 8;
    if (k - 4 >= 15) more(k - 19);
    i += k;
    from = i;
  }

  literals(n, 0);
  return out.subarray(0, o);
}

// ───────────── USDZ（無圧縮 zip・中身を 64 バイト境界に置く）─────────────

function zipStore(files) {
  const text = new TextEncoder(),
    d = new Date();
  const time = (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1),
    date = ((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate();
  const out = new Sink(files.reduce((n, [, b]) => n + b.length + 512, 1024)),
    list = [];

  for (const [name, body] of files) {
    const at = out.n,
      label = text.encode(name),
      crc = crc32(body);
    let pad = (64 - ((at + 30 + label.length) % 64)) % 64;
    if (pad && pad < 4) pad += 64;
    const common = () => {
      out.u16(0);
      out.u16(0);
      out.u16(time);
      out.u16(date);
      out.u32(crc);
      out.u32(body.length);
      out.u32(body.length);
      out.u16(label.length);
    };
    out.u32(0x04034b50);
    out.u16(10);
    common();
    out.u16(pad);
    out.view(label);
    if (pad) {
      out.u16(0x1986);
      out.u16(pad - 4);
      out.skip(pad - 4);
    } // 位置合わせだけの詰め物
    out.view(body);
    list.push(() => {
      out.u32(0x02014b50);
      out.u16(10);
      out.u16(10);
      common();
      out.u16(0);
      out.u16(0);
      out.u16(0);
      out.u16(0);
      out.u32(0);
      out.u32(at);
      out.view(label);
    });
  }

  const at = out.n;
  for (const write of list) write();
  const size = out.n - at;
  out.u32(0x06054b50);
  out.u16(0);
  out.u16(0);
  out.u16(list.length);
  out.u16(list.length);
  out.u32(size);
  out.u32(at);
  out.u16(0);
  return out.b.subarray(0, out.n);
}

const CRC = Array.from({length: 4}, () => new Uint32Array(256));
for (let i = 0; i < 256; i++) {
  let c = i;
  for (let k = 0; k < 8; k++) c = c & 1 ? (c >>> 1) ^ 0xedb88320 : c >>> 1;
  CRC[0][i] = c;
}
for (let k = 1; k < 4; k++) for (let i = 0; i < 256; i++) CRC[k][i] = (CRC[k - 1][i] >>> 8) ^ CRC[0][CRC[k - 1][i] & 255];

function crc32(b) {
  const [A, B, C, D] = CRC,
    end = b.length & ~3;
  let c = -1,
    i = 0;
  for (; i < end; i += 4) {
    c ^= b[i] | (b[i + 1] << 8) | (b[i + 2] << 16) | (b[i + 3] << 24);
    c = D[c & 255] ^ C[(c >>> 8) & 255] ^ B[(c >>> 16) & 255] ^ A[c >>> 24];
  }
  for (; i < b.length; i++) c = A[(c ^ b[i]) & 255] ^ (c >>> 8);
  return (c ^ -1) >>> 0;
}

// ───────────────────────── 小道具 ─────────────────────────

const IDENTITY = new Matrix4();
// 点の集まりを囲む箱
function boxOf(points) {
  const box = emptyBox();
  for (let i = 0; i < points.length; i++) {
    const v = points[i],
      c = i % 3;
    if (v < box[c]) box[c] = v;
    if (v > box[c + 3]) box[c + 3] = v;
  }
  return Float32Array.from(box);
}

const emptyBox = () => [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];

// 属性を、すき間の無い小数の並びにして返す（そのまま使えるなら写さない。書き換え禁止）
function floats(attr, n) {
  if (!attr) return null;
  if (!attr.isInterleavedBufferAttribute && attr.itemSize === n && attr.array instanceof Float32Array) return attr.array;
  const out = new Float32Array(attr.count * n);
  for (let i = 0, o = 0; i < attr.count; i++) for (let c = 0; c < n; c++) out[o++] = c < attr.itemSize ? attr.getComponent(i, c) : 0;
  return out;
}

function ints(attr, n) {
  if (!attr.isInterleavedBufferAttribute && attr.itemSize === n) return attr.array;
  const out = new Uint32Array(attr.count * n);
  for (let i = 0, o = 0; i < attr.count; i++) for (let c = 0; c < n; c++) out[o++] = attr.getComponent(i, c);
  return out;
}

// つぶれた三角形（同じ頂点を 2 回使うもの）を除く
function dropFlat(idx) {
  let o = 0;
  for (let i = 0; i < idx.length; i += 3) {
    const a = idx[i],
      b = idx[i + 1],
      c = idx[i + 2];
    if (a === b || b === c || c === a) continue;
    idx[o++] = a;
    idx[o++] = b;
    idx[o++] = c;
  }
  return idx.subarray(0, o);
}

// 法線の無いモデルのための、面から平均した法線
function smoothNormals(pos, idx) {
  const out = new Float32Array(pos.length);
  for (let i = 0; i < idx.length; i += 3) {
    const a = idx[i] * 3,
      b = idx[i + 1] * 3,
      c = idx[i + 2] * 3;
    const ux = pos[b] - pos[a],
      uy = pos[b + 1] - pos[a + 1],
      uz = pos[b + 2] - pos[a + 2],
      vx = pos[c] - pos[a],
      vy = pos[c + 1] - pos[a + 1],
      vz = pos[c + 2] - pos[a + 2];
    const x = uy * vz - uz * vy,
      y = uz * vx - ux * vz,
      z = ux * vy - uy * vx;
    for (const o of [a, b, c]) {
      out[o] += x;
      out[o + 1] += y;
      out[o + 2] += z;
    }
  }

  return out;
}

function nearMatrix(a, b) {
  for (let i = 0; i < 16; i++) if (Math.abs(a.elements[i] - b.elements[i]) > 1e-5) return false;
  return true;
}

// 行列の上 3 行だけを出し入れする
function put34(out, at, e) {
  for (let c = 0, o = at; c < 16; c += 4) {
    out[o++] = e[c];
    out[o++] = e[c + 1];
    out[o++] = e[c + 2];
  }
}
function get34(m, a, at) {
  return m.set(
    a[at],
    a[at + 3],
    a[at + 6],
    a[at + 9],
    a[at + 1],
    a[at + 4],
    a[at + 7],
    a[at + 10],
    a[at + 2],
    a[at + 5],
    a[at + 8],
    a[at + 11],
    0,
    0,
    0,
    1
  );
}

function join(list) {
  const out = new Uint8Array(list.reduce((n, a) => n + a.length, 0));
  let o = 0;
  for (const a of list) {
    out.set(a, o);
    o += a.length;
  }
  return out;
}
