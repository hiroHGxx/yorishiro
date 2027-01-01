// 御霊 — 3D の一柱ぶん。読み込み・動き・表情・視線・現れ方をまとめて持つ
import * as THREE from 'three';
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js';
import {Kao, KAGI} from './kao.js';
import {SUGATA, FURI, FURI_HAYASA, HINERI, SHIGUSA, SHIGUSA_BY, mukeru, magaru} from './kata.js';
import {kumiHodoki, hidariMaru} from './ugoki.js';
import {restPose} from './usdz.js';
import {kumu} from './kumu.js';
import {ato, mb} from './ashiato.js';
import {TASU} from './engi.js';
import {shitaku, teNoMoto, shitakuMae, shitakuAto, bukiHazusu} from './karada.js';
import {clipNi} from './jisaku.js';
import {Koshikake} from './isu.js';
import {mimiNashi} from './mimi.js';

export const KURA = 'https://kura.vibe.co.jp/model3d/';
export const SEI = 1.95; // 公式モデルの背丈（モデル単位）。この値で割って「丈」に合わせる

const V3 = THREE.Vector3,
  Q4 = THREE.Quaternion;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const wrap = a => {
  a = (a + Math.PI) % (Math.PI * 2);
  return a < 0 ? a + Math.PI : a - Math.PI;
};
const honename = s => s.replace(/^mixamorig:?/, '');
const ease = t => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const ARUKU = 1.15, // 自作の歩き・走りを、机の上で急ぐぶん速く回す割合
  HASHIRU = 1.5;
const Y = new V3(0, 1, 0);
const _a = new V3(),
  _b = new V3(),
  _c = new V3(),
  _q = new Q4(),
  _q2 = new Q4(),
  _pq = new Q4(),
  _u = {x: 0, z: 0};

// ── 現れる・還る ─────────────────────────────────────────
// 金の像がすっと育ち、足もとから色づいて動き出す。還るときはその逆。
// 途中で体が欠けて見えないよう、画素は抜かない（discard は iPhone の描画も重くする）。
// 金の面の向きは画面の微分から出すので、公式モデルのどの材（光を受ける・受けない）にも同じように効く。
// 公式の材にそのまま書き足し、uKin が 0 のあいだは何もしない（別の材を用意すると、描画の手順が倍になって最初の待ちが延びる）。
function arawaZai(m, u) {
  if (m.userData.yori) return;
  m.userData.yori = 1;
  m.onBeforeCompile = s => {
    for (const k in u) s.uniforms[k] = u[k];
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vYori; uniform float uTake;').replace(
      '#include <project_vertex>',
      // 面より下へ出る所（座ったときの尾・長い髪・裾）は、面の上に寝かせる。机の映像には奥行きが無く、そのままだと机を突き抜けて垂れて見える
      `#include <project_vertex>
vYori = (modelMatrix * vec4(transformed, 1.)).xyz;
if (vYori.y < 0.) { float ys = uTake * .012; vYori.y = ys * (exp(vYori.y / ys) - 1.); mvPosition = viewMatrix * vec4(vYori, 1.); gl_Position = projectionMatrix * mvPosition; }`
    );
    s.fragmentShader = s.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
varying vec3 vYori; uniform float uKin, uMichi, uTake, uSoko;
float yhash(vec3 p){ p = fract(p * .3183099 + .1); p *= 17.; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float ynoise(vec3 x){ vec3 i = floor(x), f = fract(x); f = f * f * (3. - 2. * f);
  return mix(mix(mix(yhash(i), yhash(i + vec3(1,0,0)), f.x), mix(yhash(i + vec3(0,1,0)), yhash(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(yhash(i + vec3(0,0,1)), yhash(i + vec3(1,0,1)), f.x), mix(yhash(i + vec3(0,1,1)), yhash(i + vec3(1,1,1)), f.x), f.y), f.z); }`
      )
      .replace(
        '#include <opaque_fragment>',
        `if (uKin > .5) {
vec3 ynn = normalize(cross(dFdx(vYori), dFdy(vYori))), yvv = normalize(cameraPosition - vYori); ynn *= sign(dot(ynn, yvv) + 1e-5);
float yfr = pow(1. - clamp(dot(ynn, yvv), 0., 1.), 2.6), yry = reflect(-yvv, ynn).y;
vec3 ykin = mix(vec3(.13, .062, .008), vec3(.5, .27, .045), smoothstep(-.9, .75, ynn.y)) + vec3(.62, .4, .11) * smoothstep(.25, .95, yry) + vec3(1.1, .84, .42) * pow(max(yry, 0.), 9.) + vec3(.8, .5, .14) * yfr;
float yh = (vYori.y - uSoko) / uTake + (ynoise(vYori / uTake * 12.) - .5) * .07;
float yk = smoothstep(uMichi, uMichi + .03, yh), yl = exp(-pow((yh - uMichi - .015) / .022, 2.));
outgoingLight = mix(outgoingLight, ykin, yk) + vec3(1.5, 1.1, .5) * yl;
}
#include <opaque_fragment>`
      );
  };
  m.customProgramCacheKey = () => 'yori';
}

// 表だけ描く材。影は両面のまま（影の手順の種類を増やさない）
function omoteZai(z, na) {
  if (!na.has(z)) {
    const c = z.clone();
    c.side = THREE.FrontSide;
    c.shadowSide = z.side;
    na.set(z, c);
  }
  return na.get(z);
}

// ── 身を軽くする ─────────────────────────────────────────
// 公式モデルには、走る・かがむときなどの布や髪の補正が全部入っている（多い子で 218 個・18MB）。この道具の動きで一度も効かないものは外す。
// 動かす量がどの点でも 0 の「空の形」も多い（残したもののうち六割）。これも外す。衣の多くは、変形そのものが要らなくなる。
// 残りの数は 5・10・24 にそろえる。変形の数が違うたびに描画の手順（シェーダー）を一から組み立てることになり、はじめて開いたときの待ちがそこで決まるため。
const KAO_KAGI = new RegExp(`^(${KAGI.join('|')})(_SurfaceMid|_Lid[1-7])?$|^(${TASU.join('|')})$`),
  KAZU = [5, 10, 24, 32, 40];
const TSUKAU = new Set(['Flow_Idle', 'Idle', 'Flow_Walk', 'Walk', 'Flow_Run', ...SHIGUSA.flatMap(d => d.clip || [])]);
function kara(g, i) {
  for (const a in g.morphAttributes) {
    const v = g.morphAttributes[a][i].array;
    for (let j = 0, n = v.length; j < n; j++) if (v[j] !== 0) return false;
  }
  return true;
}
export function karuku(gltf) {
  gltf.animations = gltf.animations.filter(c => TSUKAU.has(c.name));
  const G = new Map(),
    na = {};
  gltf.scene.traverse(o => {
    if (!o.isMesh || !o.morphTargetInfluences) return;
    let k = G.get(o.geometry);
    if (!k) G.set(o.geometry, (k = {n: o.morphTargetInfluences.length, iru: new Set(), mesh: []}));
    k.mesh.push(o);
    na[o.name] = na[o.uuid] = k;
    const d = o.morphTargetDictionary || {};
    for (const s in d) if (KAO_KAGI.test(s)) k.iru.add(d[s]);
    o.userData.memoto = 'Blink_L_Lid1' in d || ('MouthOpen' in d && !('Blink_L' in d)); // まつげ・目・口（影に出さない）。名前が外れる前に見分けておく
  });
  const suji = [];
  for (const c of gltf.animations)
    for (const t of c.tracks) {
      const i = t.name.lastIndexOf('.morphTargetInfluences'),
        k = i > 0 && na[t.name.slice(0, i)];
      if (!k) continue;
      suji.push([c, t, k]);
      t.values.forEach((v, j) => {
        if (Math.abs(v) > 0.004) k.iru.add(j % k.n);
      });
    }
  for (const [g, k] of G) {
    for (const i of k.iru) if (kara(g, i)) k.iru.delete(i);
    const L = (k.L = [...k.iru].sort((a, b) => a - b)),
      P = (k.P = L.length && (KAZU.find(v => v >= L.length) || L.length));
    for (const a in g.morphAttributes) {
      const m = g.morphAttributes[a];
      if (!P) {
        delete g.morphAttributes[a];
        continue;
      }
      const nashi = new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 3), 3);
      g.morphAttributes[a] = Array.from({length: P}, (_, i) => (i < L.length ? m[L[i]] : nashi));
    }
    for (const o of k.mesh) {
      const d = Object.entries(o.morphTargetDictionary || {});
      if (!P) {
        delete o.morphTargetDictionary;
        delete o.morphTargetInfluences;
      } else {
        o.morphTargetDictionary = Object.fromEntries(d.filter(([, i]) => k.iru.has(i)).map(([s, i]) => [s, L.indexOf(i)]));
        o.morphTargetInfluences = new Array(P).fill(0);
      }
    }
  }
  for (const [c, t, {n, L, P}] of suji) {
    if (!P) {
      c.tracks.splice(c.tracks.indexOf(t), 1);
      continue;
    }
    const v = t.values,
      r = new Float32Array((v.length / n) * P);
    for (let b = 0, q = 0; b < v.length; b += n, q += P) for (let i = 0; i < L.length; i++) r[q + i] = v[b + L[i]];
    t.values = r;
  }
}

// 栞の顔は彫りのとおりに陰が付き、肌が白いので、口もとが灰色に沈んで見える。面の向きを正面へ寄せて、ほかの御霊とそろえる
function kaoNarasu(gltf) {
  const T = new V3(0, 0.16, 1).normalize(),
    v = new V3();
  gltf.scene.traverse(o => {
    if (!o.isMesh || !/^Face • clean skin/.test([].concat(o.material)[0].name)) return;
    const N = o.geometry.attributes.normal;
    for (let i = 0; i < N.count; i++) {
      v.fromBufferAttribute(N, i);
      const k = clamp((v.z + 0.45) / 0.95, 0, 1);
      N.setXYZ(i, ...v.lerp(T, 0.68 * k * k * (3 - 2 * k)).normalize());
    }
  });
}

// 口が開いたまま作られている御霊（於兎・マミ・雛之丞・蛇ノ目・シャオラン）の口を、閉じられるようにする。
// 口の中と唇は、肌とは別の部品。どちらも、上の縁に沿った、口角のすこし上がった一本の線へたたんで、それをもとの形にする。開いた形へ戻る分は MouthOpen に足す。
// 名前では決めず、口の中の縦横の比で見分ける（開いている5人は 0.47 以上、閉じている36人は 0.29 以下）。公式の3Dが閉じた口に替われば、何もしない
const KUCHI_AKI = 0.38, // これより縦に長ければ、開いている
  KUCHI_SAGARI = 0.075, // 線のまん中が、口角より下がる分（口の幅に対して）
  KUCHI_FUTOSA = 0.055, // 唇の線の太さ（同じく）
  KUCHI_KIZAMI = 48;
export function kuchiTojiru(gltf) {
  const naka = [],
    hoka = [];
  gltf.scene.traverse(o => {
    if (!o.isMesh || !o.morphTargetDictionary || !('MouthOpen' in o.morphTargetDictionary)) return;
    const zai = [].concat(o.material)[0].name;
    if (/^Mouth\b/.test(zai)) naka.push(o);
    else if (/^Lips\b/.test(zai) || /canine/i.test(o.name + (o.parent ? o.parent.name : ''))) hoka.push(o);
  });
  if (naka.length !== 1 || !naka[0].geometry.index) return false;
  const g = naka[0].geometry,
    hako = new THREE.Box3().setFromBufferAttribute(g.attributes.position),
    x0 = hako.min.x,
    haba = hako.max.x - x0;
  if ((hako.max.y - hako.min.y) / haba < KUCHI_AKI) return false;

  // 部品を縦に切って、切り口の点を上から順に並べる。[高さ, 奥行き, 辺の端, もう一方の端, その間のどこか]
  const kiru = (geo, x) => {
    const p = geo.attributes.position,
      ix = geo.index,
      r = [];
    for (let i = 0; i < ix.count; i++) {
      const a = ix.getX(i),
        b = ix.getX(i % 3 === 2 ? i - 2 : i + 1),
        xa = p.getX(a),
        xb = p.getX(b);
      if ((xa - x) * (xb - x) > 0 || xa === xb) continue;
      const t = (x - xa) / (xb - xa);
      r.push([p.getY(a) + (p.getY(b) - p.getY(a)) * t, p.getZ(a) + (p.getZ(b) - p.getZ(a)) * t, a, b, t]);
    }
    return r.sort((a, b) => b[0] - a[0]);
  };
  const kizami = k => x0 + haba * clamp(k / KUCHI_KIZAMI, 0.004, 0.996),
    kiri = Array.from({length: KUCHI_KIZAMI + 1}, (_, k) => kiru(g, kizami(k)));
  if (kiri.some(r => !r.length)) return false;
  const yL = kiri[0][0][0],
    yR = kiri[KUCHI_KIZAMI][0][0],
    // 刻みごとの、もとの上の縁（ue）・たたむ先の高さ（saki）・そこでの肌の奥行き（oku）
    sen = kiri.map((r, k) => {
      const u = k / KUCHI_KIZAMI,
        saki = yL + (yR - yL) * u - haba * KUCHI_SAGARI * (1 - (2 * u - 1) ** 2);
      let j = r.findIndex(q => q[0] <= saki);
      if (j < 0) j = r.length - 1;
      const a = r[Math.max(0, j - 1)],
        b = r[j],
        t = a[0] === b[0] ? 0 : clamp((a[0] - saki) / (a[0] - b[0]), 0, 1);
      return {ue: r[0][0], saki, oku: a[1] + (b[1] - a[1]) * t, hen: r[0]};
    }),
    // 横の位置 x での値を、両どなりの刻みから
    hiku = (x, f) => {
      const u = clamp((x - x0) / haba, 0, 1) * KUCHI_KIZAMI,
        k = Math.min(KUCHI_KIZAMI - 1, Math.floor(u)),
        a = f(sen[k]);
      return a + (f(sen[k + 1]) - a) * (u - k);
    },
    // ほかの表情での、縁の動き。たたんだ線は、縁といっしょに動かす
    ugoki = {};
  for (const [na, i] of Object.entries(naka[0].morphTargetDictionary)) {
    const m = g.morphAttributes.position[i].clone();
    ugoki[na] = ['getX', 'getY', 'getZ'].map(f => {
      const r = new Map(sen.map(s => [s, m[f](s.hen[2]) + (m[f](s.hen[3]) - m[f](s.hen[2])) * s.hen[4]]));
      return s => r.get(s);
    });
  }
  for (const o of [naka[0], ...hoka]) {
    const p = o.geometry.attributes.position,
      m = o.geometry.morphAttributes.position,
      d = o.morphTargetDictionary,
      kuchibiru = /^Lips\b/.test([].concat(o.material)[0].name);
    let futosa = 0.02; // たたんだあとに残す厚み（もとの何倍か）
    if (kuchibiru && o.geometry.index) {
      const r = kiru(o.geometry, x0 + haba / 2);
      if (r.length) futosa = Math.min(1, (haba * KUCHI_FUTOSA) / Math.max(1e-6, r[0][0] - r[r.length - 1][0]));
    }
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i),
        y = p.getY(i),
        z = p.getZ(i),
        // 唇は、線の上下に同じ太さで。口の中と牙は、唇のうしろへ隠す
        ny = hiku(x, s => s.saki) + (y - hiku(x, s => s.ue)) * futosa,
        nz = hiku(x, s => s.oku) + (kuchibiru ? haba * 0.012 : 0) + (z - hiku(x, s => s.hen[1])) * futosa;
      for (const na in d) {
        const q = m[d[na]];
        if (na.startsWith('MouthOpen') || !q || !ugoki[na]) continue; // MouthOpen_SurfaceMid（途中のふくらみ）は、開くときのものなので、そのまま
        const e = ugoki[na].map(f => hiku(x, f));
        q.setXYZ(i, e[0] + (q.getX(i) - e[0]) * futosa, e[1] + (q.getY(i) - e[1]) * futosa, e[2] + (q.getZ(i) - e[2]) * futosa);
      }
      const q = m[d.MouthOpen];
      q.setXYZ(i, q.getX(i), q.getY(i) + y - ny, q.getZ(i) + z - nz);
      p.setY(i, ny);
      p.setZ(i, nz);
    }
  }
  return true;
}

const loader = new GLTFLoader(),
  KAGE_RT = new THREE.WebGLRenderTarget(4, 4);

const machi = ms => new Promise(r => setTimeout(r, ms));
// 素材蔵から受け取る。15秒なにも届かなければ見切る
async function uketoru(f, {susumi, signal}) {
  const ac = new AbortController(),
    yame = () => ac.abort();
  let mikiri = 0;
  const nobasu = () => {
    clearTimeout(mikiri);
    mikiri = setTimeout(yame, 15000);
  };
  if (signal) signal.addEventListener('abort', yame);
  nobasu();
  try {
    const r = await fetch((f.includes('/') ? f : KURA + f) + '.glb', {signal: ac.signal, mode: 'cors', credentials: 'omit'});
    if (!r.ok) throw Object.assign(new Error('kura ' + r.status), {nai: r.status >= 400 && r.status < 500 && r.status !== 429});
    const zen = +r.headers.get('content-length') || 0;
    if (!r.body || !zen || !susumi) return await r.arrayBuffer();
    const rd = r.body.getReader();
    const all = new Uint8Array(zen);
    let n = 0,
      over = null;
    for (;;) {
      const {done, value} = await rd.read();
      if (done) break;
      nobasu();
      if (n + value.length > all.length) {
        over = over || [all.subarray(0, n)];
        over.push(value);
      } else if (over) over.push(value);
      else all.set(value, n);
      n += value.length;
      susumi(Math.min(0.98, n / zen));
    }
    return over ? await new Blob(over).arrayBuffer() : all.buffer.slice(0, n);
  } finally {
    clearTimeout(mikiri);
    if (signal) signal.removeEventListener('abort', yame);
  }
}
const te404 = (e, signal) => {
  if (signal && signal.aborted) throw e;
  return null;
};
export async function yomu(f, {susumi, signal, id} = {}) {
  if (id && shitaku(id)) {
    // 新しい版。手の支度（咲耶は、於兎の手を借りる）をしてから渡す
    const te = teNoMoto(id),
      [g, moto] = await Promise.all([yomu(f, {susumi, signal, id: 0}), te ? yomu(te, {signal, id: 0}).catch(e => te404(e, signal)) : null]);
    // 借りる手だけが届かないときは、体の支度をまるごと見送り、公式の体と動きで迎える（手が無いだけで、御霊まで呼べなくしない）
    if (te && !moto) g.sonomama = true;
    else shitakuMae(id, g, moto);
    kuchiTojiru(g);
    karuku(g);
    susumi && susumi(1);
    return g;
  }
  let buf = null;
  const t0 = performance.now();
  for (let kai = 0; !buf; kai++) {
    try {
      buf = await uketoru(f, {susumi, signal});
    } catch (e) {
      if (signal && signal.aborted) throw new DOMException('aborted', 'AbortError');
      ato(`届かない ${f} ${e.message}`);
      if (e.nai || kai >= 2) throw Object.assign(new Error('todokanai ' + e.message), {nai: !!e.nai}); // 途切れただけなら、二度までは黙ってやり直す
      await machi(700 * (kai + 1));
    }
    if (signal && signal.aborted) throw new DOMException('aborted', 'AbortError');
  }
  ato(`迎えた ${f} ${mb(buf.byteLength)} ${((performance.now() - t0) / 1000).toFixed(1)}秒`);
  const g = await loader.parseAsync(buf, '');
  if (id === 0) return g;
  kuchiTojiru(g); // 表情の部品を軽くする前に
  karuku(g);
  kaoNarasu(g);
  susumi && susumi(1);
  return g;
}

export class Mitama {
  constructor(hito, m, gltf, {take = 0.2, akarui = false} = {}) {
    this.hito = hito;
    this.m = m;
    this.gltf = gltf;
    this.ne = new THREE.Group(); // 面の上の位置と向き
    this.uki = new THREE.Group(); // 跳ねる・つまむ・つぶれる
    this.karada = gltf.scene;
    this.sudachi = restPose(this.karada); // まだ何も動かしていないときの骨（端末のARへ渡す動きは、ここから組む）
    this.uki.add(this.karada);
    this.ne.add(this.uki);
    this.clips = {};
    for (const c of gltf.animations) this.clips[c.name] = c;
    this.mixer = new THREE.AnimationMixer(this.karada);
    this.H = {};
    this.mesh = [];
    const omote = new Map();
    this.karada.traverse(o => {
      if (o.isBone) this.H[honename(o.name)] = o;
      if (o.isMesh) {
        // 閉じた布や髪は、表だけ描く。二枚重ねの袴の内側が突き抜けて、裏の暗い面が斑に見えていた（並びは scripts/build-omote.mjs で測ったもの）
        if (m.omote[this.mesh.length] === '1' && !o.morphTargetInfluences) o.material = omoteZai(o.material, omote);
        o.frustumCulled = false;
        const ms = [].concat(o.material);
        o.castShadow = !ms[0].isMeshBasicMaterial && !ms[0].transparent && !o.userData.memoto;
        o.receiveShadow = false;
        this.mesh.push(o);
      }
    });
    this.kao = new Kao(this.karada);
    this.teMuki = this._teMuki();
    this.kunda = this._kunda();
    // 立ち姿の骨の向きを控える（歩幅を広げるときの基準）
    this.rest = {};
    for (const n of ['LeftUpLeg', 'RightUpLeg', 'LeftLeg', 'RightLeg']) if (this.H[n]) this.rest[n] = this.H[n].quaternion.clone();
    // あとから向きを足す骨。mixer は値が変わらない骨を書き直さないので、足す前の向きを控えて毎コマ戻す（戻さないと首がねじれていく）
    this.hikae = [
      'Neck',
      'Head',
      'RightArm',
      'RightForeArm',
      'RightHand',
      'LeftArm',
      'LeftForeArm',
      'LeftHand',
      'LeftUpLeg',
      'RightUpLeg',
      'LeftLeg',
      'RightLeg',
    ]
      .filter(n => this.H[n])
      .map(n => [this.H[n], this.H[n].quaternion.clone()]);
    this.setTake(take);
    this.shitaku = shitaku(hito.id) && !gltf.sonomama; // 体の支度をした御霊か
    if (this.kunda && !this.shitaku) kumiHodoki(this);
    this.muki = 0;
    this.mukiTo = null;
    this.jidou = true; // jidou: 背中に回られたら振り向く
    this.miru = true; // こちらを見る
    this.meW = 0;
    this.meTo = 1;
    this.ly = 0;
    this.lp = 0;
    this.vy = 0;
    this.vp = 0;
    this.sokoMade = 0;
    this.sugata = null;
    this.sugataW = 0;
    this.sugataTo = 0;
    this.furi = 0;
    this.waza = null;
    this.wt = 0;
    this.takasa = 0;
    this.vh = 0;
    this.tsumande = false;
    this.tsubure = 0;
    this.vt = 0;
    this.saki = null; // 歩いていく先
    this.hoka = () => []; // いっしょに居る御霊（歩くとき、突き抜けないように）
    this.erandaTe = null; // しぐさの板で、本人にえらんでもらった姿
    this.koe = () => 0; // 口の開き（声から）
    this.shigusaId = null;
    this.hima = 6 + Math.random() * 6;
    this.arawa = {uKin: {value: 0}, uMichi: {value: 1.2}, uTake: {value: take}, uSoko: {value: 0}};
    for (const o of this.mesh) for (const m of [].concat(o.material)) arawaZai(m, this.arawa);
    if (hito.id === 'oto') this.mimi = mimiNashi(this); // 部品の並び（omote）を引き終えたあとで
    this.arawaT = -1;
    this.arawaV = 0;
    this.miesou = 1;
    this.t = 0;
    this.tane = Math.random() * 100; // arawaT: 0=いない … 1=いる（-1 は動いていない）
    this.kage = kageIta();
    this.ne.add(this.kage);
    this.tatsu(0);
    this.mixer.update(0.001);
    this._hikaeru();
    if (this.shitaku) {
      // 体の直しの寸法は、SHIGUSA の背丈（1.9 m）で決めてある。その大きさの立ち姿で組んでから、頼まれた丈へ戻す
      this.setTake(1.9, true);
      this.mixer.update(1 / 15);
      this._hikaeru();
      if (this.kunda) hidariMaru(this);
      shitakuAto(this);
      if (this.kunda) {
        kumiHodoki(this); // 袖は、公式の立ち姿（手を前で組んだ腕）で作ってから、ほどく
        this.tatsu(0); // 立ち姿も、ほどいたほうへ替える（替えないと、自作の動きが届くまで手を組んだまま立つ）
        this.mixer.update(0.001);
        this._hikaeru();
      }
      for (const o of this.mesh) for (const z of [].concat(o.material)) if (!z.userData.yori) arawaZai(z, this.arawa);
      this.setTake(take);
    } else bukiHazusu(this);
    this.ne.updateMatrixWorld(true);
  }

  // 手の絵が、骨の指すほうを向いていない御霊（トバリ・ヤーマ・カルマ）の、絵のほうの手の向き（手の骨から見た向き）。
  // 腕の決め姿と舞の振は、これがあれば中指の骨の代わりに使う。二つともに当てはまるときだけ採る:
  //   腕の骨のつなぎ方が、ほかの御霊とちがう（ひじの骨が、上腕の軸の先に無い。3人は外れが 0.9 以上、ほかは 0.02 まで）
  //   骨と絵の向きが、大きくちがう（3人は 141〜158度、ほかは 45度まで。宇迦だけは、手の骨が手首に無いので 103度と出るが、絵は正しい）
  _teMuki() {
    const r = {},
      T = new THREE.Matrix4();
    for (const n of ['RightHand', 'LeftHand']) {
      const te = this.H[n],
        yubi = this.H[n + 'Middle1'];
      if (!te || !yubi) continue;
      const hiji = this.H[n.replace('Hand', 'ForeArm')].position;
      if (Math.hypot(hiji.x, hiji.z) < 0.5 * hiji.length()) continue;
      const ko = new Set();
      te.traverse(b => ko.add(b));
      let kazu = 99,
        muki = null;
      for (const o of this.mesh) {
        const t = o.isSkinnedMesh ? o.skeleton.bones.indexOf(te) : -1;
        if (t < 0 || !/skin|porcelain/i.test([].concat(o.material)[0].name)) continue;
        const {position: p, skinIndex: si, skinWeight: sw} = o.geometry.attributes,
          uchi = o.skeleton.bones.map(b => ko.has(b)),
          c = new V3();
        let k = 0;
        T.multiplyMatrices(o.skeleton.boneInverses[t], o.bindMatrix);
        for (let i = 0; i < p.count; i++) {
          let w = 0;
          for (let j = 0; j < 4; j++) if (uchi[si.getComponent(i, j)]) w += sw.getComponent(i, j);
          if (w < 0.9) continue;
          c.add(_a.fromBufferAttribute(p, i).applyMatrix4(T));
          k++;
        }
        if (k > kazu) {
          kazu = k;
          muki = c.normalize();
        }
      }
      if (muki && muki.angleTo(yubi.position) > 1.2) r[n] = muki;
    }
    return r;
  }

  // 公式の動きが、手を前で組んだままの御霊か（トバリ・ヤーマ・カルマ）。「手をふる」で、どちらの上腕も動かない（ほかの御霊は、39度より大きく動く）
  _kunda() {
    const c = this._clip(SHIGUSA_BY.te.clip);
    let saidai = -1;
    for (const t of c ? c.tracks : []) {
      if (!/(Right|Left)Arm\.quaternion$/.test(t.name)) continue;
      const a = new Q4().fromArray(t.values, 0),
        b = new Q4();
      for (let i = 0; i < t.values.length; i += 4) saidai = Math.max(saidai, a.angleTo(b.fromArray(t.values, i)));
    }
    return saidai >= 0 && saidai < 0.5 && !!(this.H.LeftArm && this.H.LeftForeArm && this.H.LeftHand);
  }

  // ── 寸法 ──
  setTake(take, tochuu) {
    if (!tochuu) this.takeTo = 0; // 外から決めたら、前に頼まれた伸び縮みは終わり
    this.take = take;
    this.s = take / SEI;
    this.karada.scale.setScalar(this.s);
    if (this.sodeDai) this.sodeDai.scale.setScalar(take / 1.9);
    if (this.arawa) this.arawa.uTake.value = take;
    if (this.kage) this.sukui();
  }
  get top() {
    return this.m.top * this.s;
  }
  // 吹き出しを置く高さ（耳や角の先より少し上）。丈を 1 とする
  get teppenHi() {
    return ((this.m.top + 0.1) * this.s) / this.take;
  }
  atamaPos(out) {
    const h = this.H.Head;
    if (!h) return out.set(this.ne.position.x, this.top * 0.75, this.ne.position.z);
    out.setFromMatrixPosition(h.matrixWorld);
    out.y += (this.m.crown - this.m.head) * 0.85 * this.s;
    return out;
  }
  teppen(out) {
    this.atamaPos(out);
    out.y += (this.m.top - this.m.crown + 0.1) * this.s + (this.m.crown - this.m.head) * 0.15 * this.s;
    return out;
  }

  // ── 動き ──
  _clip(names) {
    for (const n of names) if (this.clips[n]) return this.clips[n];
    return null;
  }
  _play(clip, {fade = 0.28, loop = true, speed = 1} = {}) {
    if (!clip) return null;
    const a = this.mixer.clipAction(clip);
    if (this.act === a && a.enabled && !a.paused && loop) {
      a.timeScale = speed;
      return a;
    }
    // mixer は、はじめて使う動きを始めるとき、いまの骨を「もとの姿勢」として覚え、動きが終わるとそこへ戻す。
    // こちらを見る・決め姿で足した向きのまま渡すと、上を向いた首がもとの姿勢になって残る。足す前へ戻してから渡す
    const ima = this.hikae.map(h => h[0].quaternion.clone());
    this._modosu();
    a.reset();
    a.setLoop(loop ? THREE.LoopRepeat : THREE.LoopOnce, loop ? Infinity : 1);
    a.clampWhenFinished = true;
    a.timeScale = speed;
    a.enabled = true;
    if (this.act === a) {
      a.stopFading();
      a.setEffectiveWeight(1);
    } else if (this.act && fade > 0) {
      a.setEffectiveWeight(1);
      a.crossFadeFrom(this.act, fade, false);
    } else {
      if (this.act) {
        this.act.stop();
        this._hikaeru();
      }
      a.setEffectiveWeight(1);
    }
    a.play();
    this.hikae.forEach((h, i) => h[0].quaternion.copy(ima[i])); // つぎのコマまでの見た目は、変えない
    this.act = a;
    this.once = !loop;
    return a;
  }

  _modosu() {
    for (const h of this.hikae) h[0].quaternion.copy(h[1]);
  }
  _hikaeru() {
    for (const h of this.hikae) h[1].copy(h[0].quaternion);
  }

  // えらんだ姿をやめる。腰をおろしていれば、立ち上がってから
  yameru() {
    this._kaoModosu();
    if (this.shigusaId === 'tachiagaru') return; // もう立ち上がっているところ
    if (this.shigusaId !== 'suwaru' || !this.clips.J_suwaru_c) return this.tatsu();
    this.shigusaId = 'tachiagaru';
    const a = this.act;
    if (a.getClip() === this.clips.J_suwaru_c) {
      a.timeScale = 1; // 座り直しかけて、やはり立つ
      a.paused = false;
      this.once = true;
      return;
    }
    if (a.getClip() === this.clips.J_suwaru_a && a.time < a.getClip().duration * 0.8) {
      a.timeScale = -1.5; // おろしている途中なら、来た道を戻る（座りきった姿へ飛んでから立つと、腰がいちど沈む）
      a.paused = false;
      a.enabled = true;
      return;
    }
    this._play(this.clips.J_suwaru_c, {fade: 0.3, loop: false});
  }

  tatsu(fade = 0.32) {
    this.saki = null; // 歩いている途中なら、そこで止まる（行き先を残すと、立ち姿のまますべっていく）
    this._kaoModosu();
    this.shigusaId = null;
    this.once = false;
    this.meTo = 1;
    this.sugataTo = 0;
    this.waza = null;
    this.yureru = 0;
    this.byou = null;
    this._play(this._clip(['J_tatsu', 'Flow_Idle', 'Idle']), {fade});
    this.act.timeScale = 1;
    this.hima = 7 + Math.random() * 8;
  }

  // しぐさに付いた顔（喜ぶの笑顔）を、しぐさといっしょにしまう。そのあと、なでるなど別のわけで顔が替わっていたら、同じ笑顔でも触らない
  _kaoModosu() {
    if (this.kao.nushi) this.kao.set(this.kao.moto, 0);
  }

  // ── 自作の動き ──  d=ugoki/<御霊>.json の中身。届いたら、しぐさ・歩き・立ち姿を公式の動きから切り替える
  tsukeru(d) {
    if (this.hayasa || !this.ne.parent) return false;
    Object.assign(this.clips, clipNi(d, this.karada));
    this.hayasa = {aruku: this.clips.J_genki.hayasa, hashiru: this.clips.J_hashiru.hayasa};
    if (d.isu) {
      this.isu = new Koshikake(d.isu);
      this.karada.add(this.isu.g); // 体の中に置く。端末のARへも、いっしょに渡る
    }
    if (!this.shigusaId && !this.saki && !this.tsumande && !this.engi && this.mukiTo === null) this.tatsu(0.6);
    return true;
  }
  // 腰かけを、すぐにしまう（二人の場面が始まるとき。ふだんは、すっと消える）
  isuSuteru() {
    if (this.isu) this.isu.g.visible = !!(this.isu.k = 0);
  }
  // この御霊での、しぐさの決めごと
  no(id) {
    const d = SHIGUSA_BY[id];
    return d && d.ji && this._clip(d.ji.clip) ? {...d, ...d.ji} : d;
  }

  // できるしぐさか（モデルに動きが無い・腕の無い体を除く）
  dekiru(id) {
    const d = this.no(id);
    if (!d) return false;
    if (!d.clip && !d.sugata && !d.waza) return false; // 自作の動きが届いていない
    if (this.hito.suberu) return ['rei', 'unazuku', 'mawaru', 'mai'].includes(id);
    if (d.clip) return !!this._clip(d.clip) || !!d.naraba || !!d.mai;
    if (d.sugata) return !!(this.H.RightArm && this.H.RightForeArm && this.H.RightHand);
    return true;
  }

  // えらんだ姿を、いまも保っているか（一度きりの動きは、している間も「えらんである」とは見せない）
  tamotsu(id) {
    return this.shigusaId === id && (!this.no(id).once || (this.sugataTo === 1 && !this.furi));
  }

  // しぐさをする。speed は歌に合わせるときの速さ
  // kime=自作の動きが届いたあとでも、もとの決め姿のほうでする
  shigusa(id, {speed = 1, fade = 0.28, kaisu = 1, kime} = {}) {
    if (!this.dekiru(id)) return false;
    const d = kime ? SHIGUSA_BY[id] : this.no(id);
    this._kaoModosu();
    if (id === 'suwaru' && this.shigusaId === 'tachiagaru' && this.act.getClip() === this.clips.J_suwaru_a) {
      this.act.timeScale = 1; // 途中でやめかけて、また座る
      this.act.paused = false;
      this.shigusaId = id;
      return true;
    }
    if (
      id === 'suwaru' &&
      this.shigusaId === 'tachiagaru' &&
      this.act.getClip() === this.clips.J_suwaru_c &&
      this.act.time < this.clips.J_suwaru_c.duration * 0.8
    ) {
      this.act.timeScale = -1.5; // 立ち上がりかけなら、来た道を戻って座る
      this.act.paused = false;
      this.once = false;
      this.shigusaId = id;
      return true;
    }
    if (this.tsumande) this.modori = null; // 持ち上げているあいだに頼まれたら、前の姿より、新しいほう
    this.saki = null;
    this.waza = null;
    this.yureru = 0;
    this.byou = null;
    this.furi = 0;
    this.shigusaId = id;
    this.meTo = d.me;
    this.kaisu = kaisu;
    const clip = d.clip && !(this.hito.suberu && d.mai) ? this._clip(d.clip) : null;
    if (clip) {
      this.sugataTo = 0;
      this._play(clip, {fade, loop: !!d.loop, speed});
      if (d.hold) this.once = false; // 終わりの姿のまま、つぎに触れるまで待つ
      if (d.kao) {
        this.kao.set(d.kao, clip.duration);
        this.kao.nushi = id;
      }
      return true;
    }
    // モデルに動きが無いときの代わり
    const idle = this._clip(['J_tatsu', 'Flow_Idle', 'Idle']);
    this._play(idle, {fade});
    this.act.timeScale = 1;
    if (d.sugata) {
      this.sugata = this._kime(d);
      this.sugataTo = 1;
      this.furi = 0;
      return true;
    }
    if (d.naraba === 'furu') {
      this.sugata = 'kyoshu';
      this.sugataTo = 1;
      this.furi = 3;
      this.nokori = 2.6;
      return true;
    }
    if (d.mai) {
      this.sugataTo = 0;
      this.yureru = speed;
      return true;
    }
    this.sugataTo = 0;
    this.waza = d.waza;
    this.wt = 0;
    this.wm = this.muki;
    return true;
  }

  // 歌に合わせる。byou() が動きの中の時刻（秒）を返すあいだ、時計でなく拍で進む
  mau(id, byou, fade = 0.22) {
    const c = !this.hito.suberu && this._clip(SHIGUSA_BY[id].clip);
    this.saki = null;
    this.shigusaId = 'mau';
    this.once = false;
    this.meTo = 0.85;
    this.furi = 0;
    this.sugataTo = 0;
    this.byou = byou;
    if (c) {
      this.yureru = 0;
      this._play(c, {fade, speed: 0});
    } else {
      this.yureru = 1;
      this._play(this._clip(['J_tatsu', 'Flow_Idle', 'Idle']), {fade});
    }
  }
  // 舞いながら、姿や小さな動きを重ねる
  // 決め姿の名。右手に鉄球を持つ御霊の「ほおに手」は、左手だけ（歌の締めの決め姿も、ここを通る）
  _kime(d) {
    return d.sugata === 'hoho' && this.hito.omori ? 'hidarihoho' : d.sugata;
  }
  kasaneru(id) {
    const d = SHIGUSA_BY[id];
    if (d.sugata) {
      if (this.hito.suberu || !this.H.RightArm) return;
      this.sugata = this._kime(d);
      this.sugataTo = 1;
    } else {
      this.waza = d.waza;
      this.wt = 0;
    }
  }
  furitsuke(id, haku) {
    if (this.hito.suberu || !this.H.RightArm || !this.H.RightHand) return;
    this.sugata = id;
    this.haku = haku;
    this.sugataTo = 1;
  }
  hodoku() {
    this.sugataTo = 0;
  }

  // 行く手の仲間のまわりを回る向き。u は進みたい向き。近づくほど、まっすぐ向かう分を、まわりに沿う分へ振り替える
  _yokeru(u, cam) {
    const p = this.ne.position;
    for (let i = 0; i < 2; i++)
      for (const h of this.hoka()) {
        const q = h.ne.position,
          dx = p.x - q.x,
          dz = p.z - q.z,
          k = Math.hypot(dx, dz) || 1e-6,
          r = (h.take + this.take) * 0.34, // 並んで立てる、いちばん近い間合い（main の yokeru と同じ）
          w = clamp((r * 0.97 - k) / (r * 0.12), 0, 1),
          nx = dx / k,
          nz = dz / k,
          v = u.x * nx + u.z * nz;
        if (!w || v >= 0) continue; // 遠いか、離れていくところ
        if (!this.saki.gawa) {
          // 回る側は、行く向きに近いほう。まっすぐぶつかるなら、奥（前に出て仲間を隠さない）
          const yoko = u.z * nx - u.x * nz,
            temae = (cam.position.z - q.z) * nx - (cam.position.x - q.x) * nz;
          this.saki.gawa = Math.abs(yoko) > 0.35 ? Math.sign(yoko) : temae > 0 ? -1 : 1;
        }
        u.x -= (nx - nz * this.saki.gawa) * v * w;
        u.z -= (nz + nx * this.saki.gawa) * v * w;
        const l = Math.hypot(u.x, u.z) || 1;
        u.x /= l;
        u.z /= l;
      }
  }

  // 面の上の点まで歩いていく（遠ければ走る）
  aruku(x, z, {hashiru} = {}) {
    const dx = x - this.ne.position.x,
      dz = z - this.ne.position.z,
      d = Math.hypot(dx, dz);
    if (d < this.take * 0.12) return false;
    const run = (hashiru ?? d > this.take * 1.5) && !!this.clips.Flow_Run && !(this.hito.suso && !this.hayasa) && !this.hito.suberu;
    this._kaoModosu();
    this.shigusaId = null;
    this.sugataTo = 0;
    this.waza = null;
    this.yureru = 0;
    this.saki = {x, z, run, jisaku: !!this.hayasa, tikai: d, machi: 0, gawa: 0}; // jisaku: 歩きだしたときに、自作の動きが届いていたか（途中で届いても、着くまでは足と速さを変えない）／tikai: いちばん近づいた所／machi: それから近づけていない秒／gawa: 仲間のどちら側を回るか
    this.meTo = 0.25;
    if (this.hito.suberu) {
      this._play(this._clip(['J_tatsu', 'Flow_Idle', 'Idle']));
      return true;
    }
    if (this.hayasa) this._play(this.clips[run ? 'J_hashiru' : 'J_genki'], {speed: run ? HASHIRU : ARUKU, fade: 0.22});
    else if (run) this._play(this._clip(['Flow_Run']), {speed: 1.05, fade: 0.18});
    else this._play(this._clip(['Flow_Walk', 'Walk']), {speed: 2.1, fade: 0.2});
    return true;
  }

  // つまみ上げる・はなす
  tsumamu(on) {
    if (on === this.tsumande) return;
    this.tsumande = on;
    if (on) {
      // えらんでもらった姿は、置いたあとに戻す。決め姿で保っていたなら、持ち上げる間に自作の動きが届いても、決め姿へ
      this.modori = this.shigusaId && this.shigusaId === this.erandaTe ? {id: this.shigusaId, kime: this.sugataTo === 1 && !this.furi} : null;
      this.shigusaId = null;
      this.saki = null;
      this.sugataTo = 0;
      this.waza = null;
      this.yureru = 0;
      this.meTo = 1;
      const run = !this.hito.suberu && this._clip(['J_hashiru', 'Flow_Run', 'Walk']);
      if (run) this._play(run, {speed: 0.75, fade: 0.15});
      this.kao.set('R', 0);
    } else {
      this.vh = 0;
      if (this.kao.shirushi === 'R') this.kao.set(this.kao.moto, 0);
      if (this.shigusaId) return; // 持ち上げているあいだに頼まれたしぐさを、そのまま続ける
      const mae = this.modori; // 使うのは一度だけ
      this.modori = null;
      if (!mae || !this.shigusa(mae.id, {fade: 0.25, kime: mae.kime})) this.tatsu(0.25);
    }
  }

  mawasu(d) {
    this.muki = wrap(this.muki + d);
    this.mukiTo = null;
    this.jidou = false;
  }

  // ── 現れる・還る ──
  arawareru(sec = 1.7) {
    this.ne.visible = true;
    this._zai(true);
    this.arawaT = 0;
    this.arawaV = 1 / sec;
    this._arawa_(0);
  }
  kaeru(sec = 1.15) {
    this._zai(true);
    this.arawaT = this.arawaT < 0 ? 1 : this.arawaT;
    this.arawaV = -1 / sec;
  }
  _zai(on) {
    this.arawa.uKin.value = on ? 1 : 0;
  }
  // 描画の手順を裏で組み立てておく。画面は止めない
  async sonae(renderer, scene, camera) {
    for (const o of this.mesh) for (const m of [].concat(o.material)) for (const k in m) if (m[k] && m[k].isTexture) renderer.initTexture(m[k]);
    const machi = [kumu(renderer, this.ne, camera, scene)],
      kari = new Map(),
      rt = renderer.getRenderTarget();
    // 影の手順も同時に。影の面へ描くときと同じ条件にしておくと、本番ではこれがそのまま使われる
    renderer.setRenderTarget(KAGE_RT);
    for (const o of this.mesh) {
      if (!o.castShadow) continue;
      const m = [].concat(o.material)[0],
        side = m.shadowSide ?? m.side,
        k = [(o.morphTargetInfluences || []).length, side, m.alphaTest, !!m.map, !!m.alphaMap].join();
      if (kari.has(k)) continue;
      const d = new THREE.MeshDepthMaterial({side, map: m.map, alphaMap: m.alphaMap, alphaTest: m.alphaTest}),
        moto = o.material;
      kari.set(k, d);
      o.material = d;
      machi.push(kumu(renderer, o, camera, scene));
      o.material = moto;
    }
    renderer.setRenderTarget(rt);
    await Promise.allSettled(machi);
    return () => {
      for (const d of kari.values()) {
        d.map = d.alphaMap = null;
        d.dispose();
      }
    };
  }

  // ── 当たり ──  指の線（ray）が触れているか。頭／体／なし
  ataru(ray, hiroi = 0) {
    const s = this.s;
    this.atamaPos(_a);
    const dHead = ray.distanceToPoint(_a) - (0.46 * s + hiroi);
    if (dHead < 0) return 'atama';
    _b.set(this.ne.position.x, this.takasa + 0.12 * s, this.ne.position.z);
    _c.copy(_a);
    _c.y -= 0.3 * s;
    const d = Math.sqrt(ray.distanceSqToSegment(_b, _c)) - (0.33 * s + hiroi);
    return d < 0 ? 'karada' : null;
  }

  // ── 毎コマ ──
  update(dt, cam) {
    if (this.engi) this.engi.modosu();
    this.t += dt;
    if (this.takeTo) {
      const a = this.take + (this.takeTo - this.take) * (1 - Math.exp(-dt * 7));
      if (Math.abs(a - this.takeTo) < 1e-4) {
        this.setTake(this.takeTo);
        this.takeTo = 0;
      } else this.setTake(a, true);
    }
    const p = this.ne.position;

    // 歩く
    if (this.saki) {
      const dx = this.saki.x - p.x,
        dz = this.saki.z - p.z,
        d = Math.hypot(dx, dz);
      const v = this.saki.jisaku
        ? (this.saki.run ? this.hayasa.hashiru * HASHIRU : this.hayasa.aruku * ARUKU) * this.take // 足の裏が流れる速さで進む（すべらない）
        : (this.saki.run ? 2.9 : this.hito.suberu ? 0.7 : this.hito.suso ? 0.5 : 0.8) * this.s * 1.0;
      _u.x = d > 1e-5 ? dx / d : 0;
      _u.z = d > 1e-5 ? dz / d : 0;
      this._yokeru(_u, cam);
      const da = wrap(Math.atan2(_u.x, _u.z) - this.muki);
      this.muki = wrap(this.muki + clamp(da, -9 * dt, 9 * dt));
      const go = Math.min(d, v * dt * clamp(1.2 - Math.abs(da) * 0.9, 0.05, 1));
      p.x += _u.x * go;
      p.z += _u.z * go;
      // 仲間にふさがれて着けないときは、そこで止まる（回り道のあいだは、遠ざかることもあるので、しばらく待つ）
      if (d < this.saki.tikai - this.take * 0.01) {
        this.saki.tikai = d;
        this.saki.machi = 0;
      } else this.saki.machi += dt;
      if (d <= v * dt * 1.5 + 1e-4 || this.saki.machi > 4) {
        this.saki = null;
        this.tsuita = true;
        this.tatsu(0.3);
        this.furimuku();
      }
    }

    // 向き
    _a.copy(cam.position);
    const kochira = Math.atan2(_a.x - p.x, _a.z - p.z);
    if (this.mukiTo === 'cam') {
      const da = wrap(kochira - this.muki),
        st = clamp(da, -5 * dt, 5 * dt);
      this.muki = wrap(this.muki + st);
      if (Math.abs(da) < 0.05) {
        this.mukiTo = null;
        if (this.fumi) {
          this.fumi = false;
          if (!this.shigusaId && !this.saki) this.tatsu(0.25);
        }
      }
    } else if (this.jidou && this.miru && !this.saki && !this.shigusaId && !this.tsumande && this.arawaT < 0) {
      // 背中のほうへ回り込まれたら、少し待ってから振り向く
      if (Math.abs(wrap(kochira - this.muki)) > 1.35) {
        if ((this.sokoMade += dt) > 0.7) {
          this.sokoMade = 0;
          this.furimuku(true);
        }
      } else this.sokoMade = 0;
    }

    // 動きを進める
    if (this.byou && !this.yureru) {
      const d = this.act.getClip().duration,
        b = this.byou();
      this.act.time = ((b % d) + d) % d;
    }
    this._modosu();
    this.mixer.update(dt);
    this._hikaeru();
    if (
      this.shigusaId === 'suwaru' &&
      this.act &&
      this.act.getClip() === this.clips.J_suwaru_a &&
      this.act.time >= this.act.getClip().duration - 0.02
    ) {
      this._play(this.clips.J_suwaru_b, {fade: 0.1}); // 腰をおろしたら、座ったままの小さな動きへ
      this.act.setLoop(THREE.LoopPingPong, Infinity);
    }
    if (this.shigusaId === 'suwaru' && this.act.getClip() === this.clips.J_suwaru_c && this.act.time < 0.05) {
      this._play(this.clips.J_suwaru_b, {fade: 0.1}); // 立ち上がりかけから、座った姿へ戻りついた
      this.act.setLoop(THREE.LoopPingPong, Infinity);
    }
    if (this.shigusaId === 'tachiagaru' && this.act.getClip() === this.clips.J_suwaru_a && this.act.time < 0.05) this.owari();
    if (this.once && this.act) {
      const c = this.act.getClip(),
        nokori = c.duration - this.act.time;
      if ((nokori < 0.3 && !this.act.paused) || !this.act.isRunning()) {
        this.once = false;
        if (--this.kaisu > 0) {
          const id = this.shigusaId,
            k = this.kaisu;
          this.act = null;
          this.shigusa(id, {kaisu: k});
        } else this.owari();
      }
    }

    // 根もとの小さな動き
    let roll = 0,
      yaw = 0,
      hop = 0,
      sy = 1;
    if (this.waza) {
      this.wt += dt;
      const t = this.wt;
      if (this.waza === 'haneru') {
        // しゃがむ → 跳ぶ → 着く、を二度
        const T = 0.62,
          k = Math.floor(t / T),
          u = (t % T) / T;
        if (k >= (this.byou ? 1 : 2)) this._wazaOwari();
        else {
          const a = clamp((u - 0.2) / 0.62, 0, 1);
          hop = Math.sin(a * Math.PI) * 0.34 * this.s * 1.0;
          sy =
            u < 0.2
              ? 1 - 0.1 * Math.sin((u / 0.2) * Math.PI)
              : u > 0.82
                ? 1 - 0.12 * Math.sin(((u - 0.82) / 0.18) * Math.PI)
                : 1 + 0.05 * Math.sin(a * Math.PI);
        }
      } else if (this.waza === 'mawaru') {
        const u = clamp(t / 0.95, 0, 1);
        yaw = ease(u) * Math.PI * 2;
        hop = Math.sin(u * Math.PI) * 0.1 * this.s;
        if (u >= 1) this._wazaOwari();
      } else if (this.waza === 'unazuku') {
        if (t > 1.25) this._wazaOwari();
      }
    }
    if (this.yureru) {
      const b = (this.byou ? this.byou() : this.t) * Math.PI * this.yureru;
      roll = Math.sin(b) * 0.09;
      hop += Math.abs(Math.cos(b)) * 0.03 * this.s;
      yaw = Math.sin(b * 0.5) * 0.18;
    }
    {
      const h = this.byou && HINERI[this.sugata];
      this.hineri = (this.hineri || 0) + ((h ? h(this.haku()) * this.sugataTo : 0) - (this.hineri || 0)) * (1 - Math.exp(-dt * 8));
      yaw += this.hineri;
    }

    // つまむ・落ちる・つぶれる
    if (this.tsumande) {
      this.takasa += (this.take * 0.2 - this.takasa) * (1 - Math.exp(-dt * 14));
      roll += Math.sin(this.t * 9) * 0.07;
    } else if (this.takasa > 0 || this.vh) {
      this.vh -= 9.8 * 0.55 * dt;
      this.takasa += this.vh * dt;
      if (this.takasa <= 0) {
        this.takasa = 0;
        if (this.vh < -0.12) {
          this.vt = Math.max(-3.2, this.vh * 2.4);
          this.chakuchi = true;
        }
        this.vh = 0;
      }
    }
    if (this.vt || Math.abs(this.tsubure) > 0.0005) {
      this.vt += (-this.tsubure * 320 - this.vt * 17) * dt;
      this.tsubure += this.vt * dt;
      if (Math.abs(this.vt) < 0.01 && Math.abs(this.tsubure) < 0.001) {
        this.vt = 0;
        this.tsubure = 0;
      }
      sy *= 1 + clamp(this.tsubure, -0.22, 0.12);
    }

    this.ne.rotation.y = this.muki + yaw;
    this.uki.position.y = this.takasa + hop;
    this.uki.rotation.z = roll;
    this.uki.scale.set(1 / Math.sqrt(sy), sy, 1 / Math.sqrt(sy));
    this._arawa_(dt);

    // 歩幅を広げる（公式の歩きは足ぶみに近いので、進む速さに合わせて脚の振りだけ大きくする）
    if (this.saki && !this.saki.jisaku && !this.saki.run && !this.hito.suso && !this.hito.suberu)
      for (const [n, k] of [
        ['LeftUpLeg', 1.75],
        ['RightUpLeg', 1.75],
        ['LeftLeg', 1.3],
        ['RightLeg', 1.3],
      ]) {
        const b = this.H[n];
        if (b) b.quaternion.copy(_q.copy(this.rest[n]).slerp(_q2.copy(b.quaternion), k));
      }

    this.ne.updateMatrixWorld(true);
    this._sugata(dt);
    this._miru(dt, cam);
    this.kao.update(dt, this.koe());
    this._kage(hop);
    if (this.isu) this.isu.update(dt, /^J_suwaru/.test(this.act.getClip().name), SEI, this.miesou);
    if (this.engi) this.engi.oku();

    // 手持ちぶさたのときの、小さなしぐさ
    if (!this.engi && !this.shigusaId && !this.saki && !this.tsumande && this.mukiTo === null && this.arawaT < 0 && (this.hima -= dt) <= 0) {
      this.hima = 9 + Math.random() * 9;
      this.himaShigusa && this.himaShigusa();
    }
  }

  _wazaOwari() {
    this.waza = null;
    if (!this.byou) this.owari();
  }
  owari() {
    const id = this.shigusaId;
    this.tatsu(0.32);
    this.oshimai && this.oshimai(id);
  }

  furimuku(fumu) {
    this.mukiTo = 'cam';
    if (fumu && !this.hito.suberu && !this.shigusaId) {
      const c = this._clip(['J_odayaka', 'Flow_Walk', 'Walk']);
      if (c) {
        this.fumi = true;
        this._play(c, {speed: this.hayasa ? 1.3 : 1.9, fade: 0.15});
      }
    }
  }

  _sugata(dt) {
    if (this.furi && (this.nokori -= dt) <= 0) {
      this.furi = 0;
      this.owari();
    }
    this.sugataW += (this.sugataTo - this.sugataW) * (1 - Math.exp(-dt * 9));
    if (this.sugataW < 0.004 || !this.sugata) {
      if (!this.sugataTo) this.sugata = null;
      this.ude = null;
      return;
    }
    this.ne.getWorldQuaternion(_pq);
    const q = this._bq || (this._bq = new Q4());
    q.copy(_pq);
    const f = FURI[this.sugata],
      S = f ? f(this.haku(), this.hito.fude || this.hito.omori, this) : SUGATA[this.sugata];
    // 腕の、いまの向き（骨の名 → {c: 子の骨, d: 向き, w: 効かせる度合い, s: 拍についていく先, mae: 形が替わる前}）。決め姿も振も、いまの向きから回っていく
    const U = this.ude || (this.ude = {}),
      hajime = !Object.keys(U).length; // 立ち姿から（効かせる度合いは sugataW が受け持つ）
    if (this.udeNa !== this.sugata) {
      this.udeNa = this.sugata;
      this.udeT = 0;
      let k = hajime ? 0 : 0.6;
      for (const b in U) {
        U[b].mae = {d: [...U[b].d], w: U[b].w};
        U[b].s = null;
      }
      for (const [b, , d] of S) if (U[b]) k = Math.max(k, _a.fromArray(U[b].d).angleTo(_b.fromArray(d)) / Math.PI);
      this.udeL = 0.24 + 0.16 * k; // 大きく替わる腕ほど、すこし長くかける
    }
    this.udeT += dt;
    const kk = 1 - Math.exp(-dt * (FURI_HAYASA[this.sugata] || 13)),
      u = ease(clamp(this.udeT / this.udeL, 0, 1)),
      nai = new Set(Object.keys(U));
    for (const [b, c, d] of S) {
      nai.delete(b);
      // 前の姿で使っていなかった腕（挙手の左など）は、立ち姿から連れてくる
      const v = U[b] || (U[b] = {c, d: [...d], w: hajime ? 1 : 0, mae: hajime ? null : {d: [...d], w: 0}});
      let saki = d;
      if (f) {
        // 振は拍から決まる。腕は少し遅れてついてくるので、そのぶん先の拍を見る
        saki = v.s || (v.s = [...d]);
        for (let i = 0; i < 3; i++) saki[i] += (d[i] - saki[i]) * kk;
      }
      if (!v.mae) v.d = [...saki];
      else {
        magaru(v.mae.d, saki, u, v.d);
        v.w = v.mae.w + (1 - v.mae.w) * u;
        if (u >= 1) v.mae = null;
      }
    }
    // 次の形で使わない腕は、立ち姿へほどいていく
    for (const b of nai) {
      U[b].w = (U[b].mae ? U[b].mae.w : 1) * (1 - u);
      if (U[b].w < 0.004) delete U[b];
    }
    for (const b in U) {
      const {c, d, w} = U[b],
        cb = this.teMuki[b] || this.H[c] || this.H[c.replace('Middle1', 'Index1')],
        dd = this.furi && (b === 'RightForeArm' || b === 'LeftForeArm') ? [d[0] + Math.sin(this.t * 9.5) * 0.42, d[1], d[2]] : d;
      mukeru(this.H[b], cb, dd, this.sugataW * w, q);
    }
  }

  // こちらを見る: 首と頭に分けて、上限つきでなめらかに向ける
  _miru(dt, cam) {
    const h = this.H.Head,
      n = this.H.Neck;
    if (!h) return;
    const to = this.miru ? this.meTo : 0;
    this.meW += (to - this.meW) * (1 - Math.exp(-dt * 5));
    this.atamaPos(_a);
    if (this.miruSaki) {
      if ((this.miruT -= dt) <= 0 || !this.miruSaki.ne.visible) this.miruSaki = null;
    }
    if (this.miruSaki) this.miruSaki.atamaPos(_b).sub(_a);
    else _b.copy(cam.position).sub(_a);
    const yw = wrap(Math.atan2(_b.x, _b.z) - this.ne.rotation.y),
      pt = Math.atan2(_b.y, Math.hypot(_b.x, _b.z));
    const oku = Math.abs(yw) > 2.0 ? 0 : 1; // 真うしろは追わない
    const ty = clamp(yw, -1.05, 1.05) * oku * this.meW,
      tp = clamp(pt, -0.35, 0.62) * oku * this.meW;
    // 2次の遅れ（首がふわっと追いつく）
    const w = 9;
    this.vy += (w * w * (ty - this.ly) - 2 * w * this.vy) * dt;
    this.ly += this.vy * dt;
    this.vp += (w * w * (tp - this.lp) - 2 * w * this.vp) * dt;
    this.lp += this.vp * dt;
    let y = this.ly,
      p = this.lp,
      r = 0;
    if (this.waza === 'unazuku') {
      const u = this.wt;
      p -= Math.sin(clamp(u / 1.2, 0, 1) * Math.PI * 4) > 0 ? Math.sin(clamp(u / 1.2, 0, 1) * Math.PI * 4) * 0.26 : 0;
    }
    if (this.kashige) {
      this.kt = (this.kt || 0) + dt;
      const k = Math.sin(clamp(this.kt / 2.2, 0, 1) * Math.PI);
      r = this.kashige * k;
      if (this.kt > 2.2) {
        this.kashige = 0;
        this.kt = 0;
      }
    }
    if (Math.abs(y) + Math.abs(p) + Math.abs(r) < 0.002) return;
    const by = this.ne.rotation.y;
    const mig = _c.set(Math.cos(by), 0, -Math.sin(by)); // 体の左右の軸
    const mae = _b.set(Math.sin(by), 0, Math.cos(by));
    const kuwaeru = (b, k) => {
      if (!b) return;
      _q.setFromAxisAngle(Y, y * k).multiply(_q2.setFromAxisAngle(mig, -p * k));
      if (r) _q.multiply(_q2.setFromAxisAngle(mae, r * k));
      b.parent.getWorldQuaternion(_pq);
      b.getWorldQuaternion(_q2).premultiply(_q);
      b.quaternion.copy(_pq.invert().multiply(_q2));
      b.updateWorldMatrix(false, true);
    };
    kuwaeru(n, 0.38);
    kuwaeru(h, 0.62);
  }

  _arawa_(dt) {
    if (this.arawaT < 0) return;
    const u = (this.arawaT = clamp(this.arawaT + this.arawaV * dt, 0, 1));
    // 前半で育つ（少し行きすぎて戻る）、後半で足もとから色づく
    const a = clamp(u / 0.44, 0, 1),
      b = clamp((u - 0.36) / 0.64, 0, 1),
      c = 1.55,
      k = 1 + (c + 1) * Math.pow(a - 1, 3) + c * Math.pow(a - 1, 2);
    this.sodachi = Math.max(0.001, k);
    this.miesou = clamp(a * 1.2, 0, 1);
    this.arawa.uMichi.value = -0.1 + 1.24 * (b * b * (3 - 2 * b));
    this.uki.scale.multiplyScalar(this.sodachi);
    this.uki.position.y += (1 - Math.min(1, k)) * this.take * (this.arawaV > 0 ? 0.3 : 0.75);
    this.uki.rotation.y = (1 - a) * (1 - a) * 2.4;
    this.arawa.uSoko.value = this.uki.position.y;
    this.arawa.uTake.value = this.m.top * this.s * Math.max(0.05, k);
    if (this.arawaV > 0 && u >= 1) {
      this.arawaT = -1;
      this.miesou = 1;
      this.uki.rotation.y = 0;
      this._zai(false);
      this.deta && this.deta();
    }
    if (this.arawaV < 0 && u <= 0) {
      this.arawaT = -1;
      this.miesou = 0;
      this.ne.visible = false;
      this.kieta && this.kieta();
    }
  }

  sukui() {
    const k = this.s * 1.5;
    this.kage.scale.set(k * clamp(this.m.w * 1.15, 0.55, 0.9), 1, k * 0.62);
  }
  _kage(hop) {
    const h = (this.takasa + hop) / this.take;
    this.kage.material.opacity = this.miesou * 0.62 * Math.exp(-h * 5);
    const k = 1 + h * 1.4;
    this.sukui();
    this.kage.scale.x *= k;
    this.kage.scale.z *= k;
  }

  suteru() {
    this.mixer.stopAllAction();
    this.mixer.uncacheRoot(this.karada);
    this.ne.removeFromParent();
    if (this.isu) this.isu.suteru();
    const seen = new Set();
    for (const o of this.mesh) {
      o.geometry.dispose();
      if (o.skeleton) o.skeleton.dispose();
      for (const m of [].concat(o.material)) {
        if (seen.has(m)) continue;
        seen.add(m);
        for (const k in m) if (m[k] && m[k].isTexture) m[k].dispose();
        m.dispose();
      }
    }
    this.kage.material.dispose();
  }
}

// ── 足もとの影（やわらかい接地） ──
let kageTex = null,
  kageGeo = null;
function kageIta() {
  if (!kageTex) {
    const c = document.createElement('canvas');
    c.width = c.height = 128;
    const x = c.getContext('2d');
    const g = x.createRadialGradient(64, 64, 4, 64, 64, 63);
    g.addColorStop(0, 'rgba(6,5,14,1)');
    g.addColorStop(0.35, 'rgba(6,5,14,.62)');
    g.addColorStop(0.7, 'rgba(6,5,14,.17)');
    g.addColorStop(1, 'rgba(6,5,14,0)');
    x.fillStyle = g;
    x.fillRect(0, 0, 128, 128);
    kageTex = new THREE.CanvasTexture(c);
    kageTex.colorSpace = THREE.SRGBColorSpace;
    kageGeo = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  }
  const m = new THREE.Mesh(
    kageGeo,
    new THREE.MeshBasicMaterial({map: kageTex, transparent: true, depthWrite: false, toneMapped: false, opacity: 0.6})
  );
  m.position.y = 0.0004;
  m.renderOrder = -5;
  return m;
}
