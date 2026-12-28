// 演技 — SHIGUSA で作った二人の場面を、御霊の体に当てる。ふだんの立ち姿の上に重ね、始めと終わりはなめらかに混ぜる
//   焼いた数は SHIGUSA の studio/watasu-bamen.mjs で書き出したもの（骨の回り・体の場所・影・表情を 1/30 秒ごと。公式の3Dは入っていない）
import * as THREE from 'three';
import FUTTOBU from './data/bamen-futtobu.json';
import HANGEKI from './data/bamen-hangeki.json';
import {teMatomeru, yubiTsukuru} from './yubi.js';
import {TE_UTSUSU, teUtsusu} from './te-utsusu.js';
import {KAGI} from './kao.js';
// 場面の一覧。jutsu=火遁を放つ御霊（画面の左に立つ）、ukeru=炎が届くコマ、chi=拳が地を打つ場面か、haba=髪の先まで入れた、二人の動く幅（左の御霊が −1、丈で測る）
const ba_ = (id, na, d, soe, haba) => {
  const jutsu = Object.keys(d.hito).find(k => d.hito[k].aizu['火遁・放つ']),
    aite = Object.keys(d.hito).find(k => k !== jutsu),
    A = d.hito[jutsu].aizu,
    B = d.hito[aite].aizu;
  return {
    id,
    na,
    soe,
    haba,
    d,
    jutsu,
    aite,
    tame: A['火遁・刀印を引く'][0],
    hanatsu: A['火遁・放つ'][1],
    ukeru: B['受け・押される'] ? B['受け・押される'][0] : d.ataru,
    chi: B['反撃・地を打つ'] ? {utsu: d.hanatsu, ataru: d.ataru} : null,
  };
};
export const BAMEN = [ba_('futtobu', 'ふっとぶ', FUTTOBU, '於兎が飛ぶ', [-1.45, 1.5]), ba_('hangeki', '反撃', HANGEKI, '地を打つ', [-1.92, 0.9])];
const MODERU = FUTTOBU.moderu,
  HIRA = FUTTOBU.hito;
export const TASU = ['EyesAngry', 'EyesWorried', 'EyesWide', 'MouthFrown', 'MouthRound']; // 新しい版で増えた、目と口の形
const KAO_NA = new RegExp(`^(${KAGI.join('|')})(_SurfaceMid|_Lid[1-7])?$|^(${TASU.join('|')})$`);
const yurusu = (s, bai) => {
  const b = Uint8Array.from(atob(s), c => c.charCodeAt(0));
  return Float32Array.from(new Int16Array(b.buffer), v => v / bai);
};
const _a = new THREE.Quaternion(),
  _b = new THREE.Quaternion();

// 公式の新しい版（2026-12-28）を、体に組む前に支度する。咲耶の手は、同じ版の於兎のひらいた手を移す
export const shinpan = f => /_20261228_/.test(f);
export const teNoMoto = id => (TE_UTSUSU[id] ? MODERU[TE_UTSUSU[id].kara].f : null);
export function shitaku(id, g, moto) {
  if (moto) teUtsusu(TE_UTSUSU[id], g, moto);
  teMatomeru(g);
}
// 体に組んだあとで、指の関節を足す
export function yubiShitaku(m) {
  const h = HIRA[m.hito.id];
  for (const s of ['Left', 'Right']) yubiTsukuru(m, m.H[s + 'Hand'], new THREE.Vector3(...h.hira[s]), null);
}

const toku = new Map(); // ほどいた数。二度目からは使い回す
function hodoku(ba, id) {
  const kagi = ba.id + id;
  if (toku.has(kagi)) return toku.get(kagi);
  const h = ba.d.hito[id],
    r = {
      gawa: h.gawa,
      na: h.hone.ugoku,
      q: yurusu(h.hone.q, 32767),
      oku: h.hone.oku,
      tomaru: h.hone.tomaru,
      kage: yurusu(h.kage, 8192),
      kao: Object.fromEntries(Object.entries(h.kao).map(([k, v]) => [k, yurusu(v, 8192)])),
    };
  const u = new Int16Array(Uint8Array.from(atob(h.uki), c => c.charCodeAt(0)).buffer);
  r.uki = Float32Array.from(u, (v, i) => v / (i % 7 < 3 ? 4096 : 32767));
  toku.set(kagi, r);
  return r;
}

export class Engi {
  constructor(m, ba) {
    const d = (this.d = hodoku(ba, m.hito.id));
    this.kazu = ba.d.count;
    this.m = m;
    this.f = 0;
    this.w = 0;
    const H = {};
    m.karada.traverse(o => {
      if (o.isBone) H[o.name] = o;
    });
    const hone = n => {
      if (!H[n]) throw new Error('場面の骨が無い ' + n);
      return H[n];
    };
    this.ugoku = d.na.map(hone);
    this.hone = Object.keys(d.oku).map(n => ({
      o: hone(n),
      p: d.oku[n].slice(0, 3),
      q: d.tomaru[n],
      hp: new THREE.Vector3(),
      hq: new THREE.Quaternion(),
    }));
    this.kao = [];
    for (const o of m.mesh) {
      const j = o.morphTargetDictionary;
      if (j && o.morphTargetInfluences)
        for (const k in j) if (KAO_NA.test(k)) this.kao.push({inf: o.morphTargetInfluences, i: j[k], v: d.kao[k], h: 0});
    }
    this.uki = {p: new THREE.Vector3(), q: new THREE.Quaternion()};
    this.nose = false;
  }
  // 前のコマで重ねた分を外す（外さないと、mixer が書き直さない骨に残る）
  modosu() {
    if (!this.nose) return;
    this.nose = false;
    for (const h of this.hone) {
      h.o.position.copy(h.hp);
      h.o.quaternion.copy(h.hq);
    }
    for (const k of this.kao) k.inf[k.i] = k.h;
    this.m.uki.position.copy(this.uki.p);
    this.m.uki.quaternion.copy(this.uki.q);
    this.m.kage.position.z = 0;
  }
  // コマ f の姿を、度合い w で重ねる
  oku() {
    const {d, m, w, kazu} = this;
    if (w <= 0) return;
    this.nose = true;
    const f = Math.min(kazu - 1.001, Math.max(0, this.f)),
      i = Math.floor(f),
      t = f - i,
      mz = (A, k, j) => A[i * k + j] * (1 - t) + A[(i + 1) * k + j] * t;
    for (const h of this.hone) {
      h.hp.copy(h.o.position);
      h.hq.copy(h.o.quaternion);
      h.o.position.lerp(_v.fromArray(h.p), w);
      if (h.q) h.o.quaternion.slerp(_a.fromArray(h.q), w);
    }
    this.ugoku.forEach((o, j) => {
      _a.fromArray(d.q, (j * kazu + i) * 4).normalize();
      _b.fromArray(d.q, (j * kazu + i + 1) * 4).normalize();
      o.quaternion.slerp(_a.slerp(_b, t), w);
    });
    for (const k of this.kao) {
      k.h = k.inf[k.i];
      k.inf[k.i] = k.h + ((k.v ? k.v[i] * (1 - t) + k.v[i + 1] * t : 0) - k.h) * w;
    }
    const u = m.uki,
      T = m.take;
    this.uki.p.copy(u.position);
    this.uki.q.copy(u.quaternion);
    u.position.lerp(_v.set(mz(d.uki, 7, 0) * T, mz(d.uki, 7, 1) * T, mz(d.uki, 7, 2) * T), w);
    _a.fromArray(d.uki, i * 7 + 3).normalize();
    u.quaternion.slerp(_a.slerp(_b.fromArray(d.uki, (i + 1) * 7 + 3).normalize(), t), w);
    const g = m.kage,
      l = (a, b) => a + (b - a) * w;
    g.position.z = mz(d.kage, 4, 0) * T * w;
    g.scale.x = l(g.scale.x, mz(d.kage, 4, 1) * T);
    g.scale.z = l(g.scale.z, mz(d.kage, 4, 2) * T);
    g.material.opacity = l(g.material.opacity, mz(d.kage, 4, 3) * m.miesou);
    m.ne.updateMatrixWorld(true);
  }
}
const _v = new THREE.Vector3();
