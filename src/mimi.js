// 於兎の人の耳を無しにする（オーナーの希望・2026-12-29）。うさぎの耳があるのに、人の耳も付いている。公式の3Dは変えず、体に組んだあとで取り除く
//   同じ直しが SHIGUSA の studio/motion.js にもある。片方を変えたら、もう片方も同じにする
import * as THREE from 'three';
const nameraka = THREE.MathUtils.smoothstep,
  zaiNa = o => [].concat(o.material)[0].name;
// 髪の影の色（線形）。肌の材は肌色で自分から光るので、地の色と光る色の両方を替える
export const KAGE = [0.3, 0.07, 0.09],
  KAGE_HIKARI = [0.55, 0.16, 0.21];

// 三つの点がどれも sutsu に当てはまる面を外した並びを返す
function nokori(g, sutsu) {
  const I = g.index.array,
    r = [];
  for (let i = 0; i < I.length; i += 3) if (!(sutsu(I[i]) && sutsu(I[i + 1]) && sutsu(I[i + 2]))) r.push(I[i], I[i + 1], I[i + 2]);
  return r;
}

export function mimiNashi(m) {
  const kao = m.mesh.filter(o => /face_with/i.test(o.name)),
    kouho = kao.filter(o => /^Oto warm porcelain/.test(zaiNa(o))),
    hada = kao.find(o => /^Face/.test(zaiNa(o))),
    moyou = m.mesh.find(o => o.name === 'Oto_UpperLip_Shiori'),
    kubi = m.mesh.find(o => o.name === 'Oto_Neck_Shiori');
  if (!kouho.length) return null; // 公式の3Dが、耳の無い形に替わったら、何もしない
  // 顔の大きさは、耳を外す前に測る
  const hako = new THREE.Box3();
  for (const o of kao) hako.union(new THREE.Box3().setFromBufferAttribute(o.geometry.attributes.position));
  const c = hako.getCenter(new THREE.Vector3()),
    s = hako.getSize(new THREE.Vector3());

  // 公式の3Dの作りが替わったとき、くちびるなどを耳と取りちがえて消さないよう、先に全部を確かめる。一つでも合わなければ、どこにも触らない
  const yame = t => (console.warn('於兎の耳の直しを見送った: ' + t), null);
  if (kouho.length !== 1 || !hada || !moyou || !kubi) return yame('部品がそろわない');
  if (!moyou.geometry.index || !kubi.geometry.index) return yame('面の並びが無い');
  const mimi = kouho[0],
    e = mimi.geometry.attributes.position,
    gawa = [0, 0];
  for (let i = 0; i < e.count; i++) {
    const x = (e.getX(i) - c.x) / s.x;
    if (Math.abs(x) < 0.2) return yame('耳のはずの部品が、顔の中央にかかる');
    gawa[x > 0 ? 1 : 0]++;
  }
  if (!gawa[0] || !gawa[1]) return yame('耳が左右にそろわない');
  // 耳の中の模様は、上くちびると一つの部品なので、横の面だけを外す。首の上のふたは、髪のすきまから白く出っぱって見える
  const a = moyou.geometry.attributes.position,
    k = kubi.geometry.attributes.position,
    ue = new THREE.Box3().setFromBufferAttribute(k).max.y - s.y * 0.004,
    kuchi = nokori(moyou.geometry, i => Math.abs(a.getX(i) - c.x) > s.x * 0.15),
    nodo = nokori(kubi.geometry, i => k.getY(i) > ue),
    r = {moyou: (moyou.geometry.index.count - kuchi.length) / 3, futa: (kubi.geometry.index.count - nodo.length) / 3, nuri: 0};
  if (!r.moyou || !kuchi.length || !r.futa || !nodo.length) return yame('模様か首のふたが見つからない');

  // ここから直す
  mimi.removeFromParent();
  m.mesh.splice(m.mesh.indexOf(mimi), 1);
  moyou.geometry.setIndex(kuchi);
  kubi.geometry.setIndex(nodo);
  // 髪のすきまに残る、頬の横の肌を、髪の影の色にする
  const p = hada.geometry.attributes.position,
    w = new Float32Array(p.count);
  for (let i = 0; i < p.count; i++) {
    const oku = (hako.max.z - p.getZ(i)) / s.z,
      yoko = Math.abs(p.getX(i) - c.x) / s.x;
    w[i] = nameraka(oku, 0.35, 0.385) * Math.max(nameraka(yoko, 0.26, 0.32), nameraka(oku, 0.43, 0.5));
    if (w[i]) r.nuri++;
  }
  hada.geometry.setAttribute('aKage', new THREE.BufferAttribute(w, 1));
  const z = hada.material,
    moto = z.onBeforeCompile,
    vec = v => `vec3(${v.map(x => x.toFixed(3))})`;
  z.onBeforeCompile = (h, g) => {
    moto.call(z, h, g);
    h.vertexShader = h.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float aKage; varying float vKage;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvKage = aKage;');
    h.fragmentShader = h.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vKage;')
      .replace('#include <color_fragment>', `#include <color_fragment>\ndiffuseColor.rgb = mix(diffuseColor.rgb, ${vec(KAGE)}, vKage);`)
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>\ntotalEmissiveRadiance = mix(totalEmissiveRadiance, ${vec(KAGE_HIKARI)}, vKage);`
      );
  };
  z.customProgramCacheKey = () => 'yori-kage'; // 名札を分けないと、ほかの材と同じ手順が使い回されて、効かない
  z.needsUpdate = true;
  return r;
}
