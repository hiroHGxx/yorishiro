// 術の絵で使い回す部品（炎 hi.js・地の揺れ ji.js）
import * as THREE from 'three';
export const NAMI = `float h3(vec3 p){ p = fract(p * .3183099 + .1); p *= 17.; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float nz(vec3 x){ vec3 i = floor(x), f = fract(x); f = f * f * (3. - 2. * f);
  return mix(mix(mix(h3(i), h3(i + vec3(1,0,0)), f.x), mix(h3(i + vec3(0,1,0)), h3(i + vec3(1,1,0)), f.x), f.y), mix(mix(h3(i + vec3(0,0,1)), h3(i + vec3(1,0,1)), f.x), mix(h3(i + vec3(0,1,1)), h3(i + vec3(1,1,1)), f.x), f.y), f.z); }`;
export const zai = o => new THREE.ShaderMaterial({transparent: true, toneMapped: false, ...o});
export const nameraka = (t, a, b) => {
  t = Math.min(1, Math.max(0, (t - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
export const ransuu = s => () => (s = (s * 16807) % 2147483647) / 2147483647; // いつも同じ並びの乱数
export const tane = (n, ran) => new THREE.InstancedBufferAttribute(Float32Array.from({length: n * 4}, ran), 4);
