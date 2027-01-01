// 自作の動き — SHIGUSA で焼いた骨の回り（ugoki/<御霊>.json・1/30秒）を、公式の動きと同じ形（AnimationClip）に戻して、体に足す
//   体の上下と傾きは、腰の骨に入っている。呼んだ御霊の分だけ、3Dを迎えたあとで読む。届かなければ、公式の動きのまま
import * as THREE from 'three';
import {ato} from './ashiato.js';
const yurusu = (s, bai) => Float32Array.from(new Int16Array(Uint8Array.from(atob(s), c => c.charCodeAt(0)).buffer), v => v / bai);
export const FPS = 30;
const mikata = new Map(); // 名 → 読んだ中身（約束）。同じ御霊を二度呼んでも、読むのは一度
export function yomuUgoki(id, ne = 'ugoki/') {
  if (!mikata.has(id))
    mikata.set(
      id,
      fetch(ne + id + '.json')
        .then(r => {
          if (!r.ok) throw new Error(r.status);
          return r.json();
        })
        .catch(e => {
          mikata.delete(id);
          ato(`動きが届かない ${id} ${e.message}`);
          throw e;
        })
    );
  return mikata.get(id);
}
// d=読んだ中身 → {名: clip}。速さ（丈/秒）は clip.hayasa に付ける
export function clipNi(d, karada) {
  const r = {};
  for (const u of d.ugoki) {
    const owari = u.k ? u.n / FPS : (u.n - 1) / FPS, // くり返す動きは、さいごのコマから始めのコマへ、もう1コマぶんでつなぐ
      n = u.k ? u.n + 1 : u.n,
      toki = Float32Array.from({length: n}, (_, i) => i / FPS),
      wa = (v, j, k) => {
        const a = new Float32Array(n * k);
        for (let i = 0; i < n; i++) for (let t = 0; t < k; t++) a[i * k + t] = v[(j * u.n + (i % u.n)) * k + t];
        if (k === 4) {
          for (let i = 0; i < n; i++) {
            let l = Math.hypot(a[i * 4], a[i * 4 + 1], a[i * 4 + 2], a[i * 4 + 3]);
            if (i && a[i * 4] * a[i * 4 - 4] + a[i * 4 + 1] * a[i * 4 - 3] + a[i * 4 + 2] * a[i * 4 - 2] + a[i * 4 + 3] * a[i * 4 - 1] < 0) l = -l; // つなぎ目で、遠回りさせない
            for (let t = 0; t < 4; t++) a[i * 4 + t] /= l;
          }
        }
        return a;
      },
      tracks = [],
      ugoku = {q: new Set(u.q.na), p: new Set(u.p.na)},
      q = yurusu(u.q.v, 32767),
      p = yurusu(u.p.v, 8192);
    u.q.na.forEach((na, j) => tracks.push(new THREE.QuaternionKeyframeTrack(na + '.quaternion', toki, wa(q, j, 4))));
    u.p.na.forEach((na, j) => tracks.push(new THREE.VectorKeyframeTrack(na + '.position', toki, wa(p, j, 3))));
    for (const na in d.moto) {
      const a = u.t[na] || d.moto[na];
      if (!ugoku.q.has(na)) tracks.push(new THREE.QuaternionKeyframeTrack(na + '.quaternion', [0], a.slice(3)));
      if (!ugoku.p.has(na)) tracks.push(new THREE.VectorKeyframeTrack(na + '.position', [0], a.slice(0, 3)));
    }
    const c = new THREE.AnimationClip('J_' + u.ji, u.h ? u.h / FPS : owari, tracks); // h=ここで姿を保つコマ
    c.hayasa = u.v || 0;
    r[c.name] = c;
  }
  // 腰をおろす・座っている・立ち上がる、に分ける
  for (const [k, [a, b]] of Object.entries(d.suwari || {})) {
    const c = THREE.AnimationUtils.subclip(r.J_suwaru, 'J_suwaru_' + k, a, b, FPS);
    r[c.name] = c;
  }
  if (karada) {
    const aru = new Set();
    karada.traverse(o => aru.add(o.name));
    for (const na in d.moto) if (!aru.has(na)) throw new Error('動きの骨が、体に無い: ' + na);
  }
  return r;
}
