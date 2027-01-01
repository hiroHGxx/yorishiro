// 手を借りる御霊のために、於兎の3Dから「手の部品と骨」だけを取り出す（6.4MB → 約0.2MB）: node scripts/te-dake.mjs → ugoki/te.glb
//   元は 月蝕綺譚 公式ちび3D『於兎』（Studio VIBE・CC BY 4.0）。形は変えず、肌の色の部品（手のほか、腕・首・耳・脚など）だけを残し、服・髪・顔の絵と動きを省いた。名簿の於兎が新しくなったら作り直す
import {readFileSync, writeFileSync} from 'node:fs';
import {dirname, join} from 'node:path';
import {fileURLToPath} from 'node:url';
const NE = dirname(dirname(fileURLToPath(import.meta.url))),
  f = JSON.parse(readFileSync(join(NE, 'src/data/karada.json'))).oto.m.f,
  b = readFileSync(join(NE, '.kura', f.endsWith('.glb') ? f : f + '.glb')),
  n = b.readUInt32LE(12),
  j = JSON.parse(b.subarray(20, 20 + n)),
  bin = b.subarray(28 + n);
const mono = [],
  acc = new Map(),
  A = [],
  B = [],
  katamari = [];
let naga = 0;
const ut = i => {
  // 使うデータだけを、詰めて写す
  if (acc.has(i)) return acc.get(i);
  const a = j.accessors[i],
    v = j.bufferViews[a.bufferView];
  if (a.sparse || (v.extensions && Object.keys(v.extensions).length)) throw new Error('詰め方が違うデータ');
  const tsubu = {5121: 1, 5123: 2, 5125: 4, 5126: 4, 5120: 1, 5122: 2}[a.componentType] * {SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16}[a.type],
    haba = v.byteStride || tsubu,
    ne = (v.byteOffset || 0) + (a.byteOffset || 0),
    hoka = Math.ceil(tsubu / 4) * 4,
    d = Buffer.alloc(v.target === 34963 || a.type === 'SCALAR' ? Math.ceil((a.count * tsubu) / 4) * 4 : a.count * hoka),
    okuri = v.target === 34963 || a.type === 'SCALAR' ? tsubu : hoka;
  for (let k = 0; k < a.count; k++) bin.copy(d, k * okuri, ne + k * haba, ne + k * haba + tsubu);
  B.push({buffer: 0, byteOffset: naga, byteLength: d.length, ...(okuri !== tsubu ? {byteStride: okuri} : {}), ...(v.target ? {target: v.target} : {})});
  naga += d.length;
  katamari.push(d);
  const {bufferView, byteOffset, ...x} = a;
  A.push({...x, bufferView: B.length - 1});
  acc.set(i, A.length - 1);
  return A.length - 1;
};
const te = j.materials.findIndex(m => /warm porcelain/i.test(m.name));
j.nodes.forEach(o => {
  if (o.mesh === undefined) return;
  const m = j.meshes[o.mesh],
    P = m.primitives.filter(p => /warm porcelain/i.test(j.materials[p.material].name));
  delete o.mesh;
  if (!P.length) return void delete o.skin;
  o.mesh = mono.push({name: m.name, primitives: P.map(p => ({attributes: Object.fromEntries(['POSITION', 'NORMAL', 'COLOR_0', 'JOINTS_0', 'WEIGHTS_0'].map(k => [k, ut(p.attributes[k])])), indices: ut(p.indices), material: 0}))}) - 1;
});
const skins = j.skins.map(s => ({...s, inverseBindMatrices: ut(s.inverseBindMatrices)}));
const deru = {
  asset: {version: '2.0', generator: 'yorishiro te-dake', copyright: '月蝕綺譚 -Luna Occulta- 公式ちび3D『於兎』 © Studio VIBE / CC BY 4.0 https://creativecommons.org/licenses/by/4.0/deed.ja 手の部品だけを取り出した改変版'},
  scene: 0,
  scenes: j.scenes,
  nodes: j.nodes,
  materials: [{name: j.materials[te].name, pbrMetallicRoughness: {baseColorFactor: [1, 1, 1, 1], metallicFactor: 0}}],
  meshes: mono,
  skins,
  accessors: A,
  bufferViews: B,
  buffers: [{byteLength: naga}],
};
let J = Buffer.from(JSON.stringify(deru));
J = Buffer.concat([J, Buffer.alloc((4 - (J.length % 4)) % 4, 0x20)]);
const atama = Buffer.alloc(20),
  naka = Buffer.alloc(8);
atama.write('glTF');
atama.writeUInt32LE(2, 4);
atama.writeUInt32LE(28 + J.length + naga, 8);
atama.writeUInt32LE(J.length, 12);
atama.write('JSON', 16);
naka.writeUInt32LE(naga, 0);
naka.write('BIN\0', 4);
writeFileSync(join(NE, 'ugoki/te.glb'), Buffer.concat([atama, J, naka, ...katamari]));
console.log(`ugoki/te.glb ${Math.round((28 + J.length + naga) / 1024)}KB  部品 ${mono.map(m => m.name).join('・')}`);
