// 地の揺れ — 拳が床を打った所から、ひびが走り、岩が相手の足もとまで順に突き上がる
// ほかの術の絵と同じく、「打ってからの秒」だけで決まる
import * as THREE from 'three';
import {NAMI, zai, nameraka, ransuu, tane} from './e-dougu.js';
const ISHI = 34, // 飛ぶ石
  IWA = 8, // 突き上がる岩
  CHIRI = 20, // 土けむり
  HIKU = 1.5; // 岩が沈みはじめる秒
// 拳から相手へ向かう横長の座標: z=相手の向き、x=その横。uL=拳から足もとまでの長さ（丈で測る）
const JIKU = `uniform float uH, uTake, uL, uD; uniform vec3 uA, uZ; vec3 oku(vec3 p){ vec3 z = uZ, x = vec3(z.z, 0., -z.x); return uA + (x * p.x + vec3(0., p.y, 0.) + z * p.z) * uTake; }`,
  TSUCHI = `vec3 tsuchi(vec3 n, float k){ float l = clamp(dot(normalize(n), normalize(vec3(.35,.85,.4))) * .5 + .5, 0., 1.); vec3 c = mix(vec3(.13,.10,.14), vec3(.33,.26,.27), smoothstep(.3,.55,l)); c = mix(c, vec3(.60,.49,.42), smoothstep(.68,.82,l)); return c * (.84 + .3 * k); }`;

export class Ji {
  constructor() {
    this.gun = new THREE.Group();
    this.gun.visible = false;
    const u = (this.u = {
        uH: {value: 0},
        uD: {value: 0.17},
        uTake: {value: 0.2},
        uL: {value: 0.6},
        uA: {value: new THREE.Vector3()},
        uZ: {value: new THREE.Vector3(0, 0, 1)},
      }),
      ran = ransuu(815);
    // ひび。床に貼る一枚。割れ目の底が、はじめだけ金に光る
    this.hibi = new THREE.Mesh(
      new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2),
      zai({
        depthWrite: false,
        uniforms: u,
        vertexShader: `${JIKU} varying vec2 vU; void main(){ vec3 p = vec3(position.x * .75, .005, position.z * (uL * .5 + .55) + uL * .5); vU = p.xz; gl_Position = projectionMatrix * viewMatrix * vec4(oku(p), 1.); }`,
        fragmentShader: `uniform float uH, uL, uD; varying vec2 vU; ${NAMI}
float sen(vec2 p, float a, float nagasa, float s){ vec2 d = vec2(sin(a), cos(a)); float l = dot(p, d), w = dot(p, vec2(d.y, -d.x)); w += (nz(vec3(l * 9., s, 0.)) - .5) * .13 + (nz(vec3(l * 27., s, 4.)) - .5) * .05; float h = .021 * (1. - l / nagasa) * step(0., l) * step(l, nagasa); return h > 0. ? smoothstep(h, h * .35, abs(w)) : 0.; }
void main(){ float d = length(vU), hiro = nameru(uH); float w = 0.;
  for (int i = 0; i < 9; i++) { float s = float(i), a = s * .698 + (nz(vec3(s * 3.7, 1., 2.)) - .5) * .5; w = max(w, sen(vU, a, .26 + .3 * nz(vec3(s * 5.1, 7., 1.)), s) * step(d, hiro * .75)); }
  float oku = uL * clamp(uH / uD, 0., 1.) + .22 * hiro; for (int i = 0; i < 3; i++) { float s = float(i); w = max(w, sen(vU, (s - 1.) * .13, uL + .3, 20. + s) * step(vU.y, oku)); }
  float kie = 1. - smoothstep(2.1, 2.9, uH), hikari = exp(-uH * 2.6); vec2 r = vU - vec2(0., 0.); float wa = smoothstep(.07, 0., abs(d - hiro * .72)) * (1. - smoothstep(.05, .42, uH));
  vec4 c = vec4(mix(vec3(.10,.06,.09), vec3(1.,.72,.26), hikari), w * .92); c = mix(c, vec4(.93,.82,.66,.75), wa * (1. - w)); c.a *= kie; if (c.a < .01) discard; gl_FragColor = c; }`.replace(
          'void main(){ float d',
          'float nameru(float t){ return 1. - exp(-t * 9.); }\nvoid main(){ float d'
        ),
      })
    );
    const kazu = (g, n, m) => {
      const q = new THREE.InstancedBufferGeometry();
      q.setAttribute('position', g.attributes.position);
      q.setAttribute('aS', tane(n, ran));
      q.instanceCount = n;
      const o = new THREE.Mesh(q, m);
      return o;
    };
    // 面ごとに一色の、角ばった石にする
    const MEN = `vec3 men = normalize(cross(dFdx(vP), dFdy(vP)));`;
    // 突き上がる岩: 拳から足もとへ、順に。相手のほうへ傾く
    this.iwa = kazu(
      new THREE.ConeGeometry(1, 1, 5, 1).translate(0, 0.5, 0).toNonIndexed(),
      IWA,
      zai({
        transparent: false,
        uniforms: u,
        vertexShader: `${JIKU} attribute vec4 aS; varying vec3 vP; varying float vI; void main(){ float i = float(gl_InstanceID) / ${(IWA - 1).toFixed(1)}, t = uH - uD * i * .95, k = clamp(t / .13, 0., 1.), de = (1. - (1. - k) * (1. - k)) * (1. + .22 * sin(clamp(t / .3, 0., 1.) * 3.14159)) * (1. - smoothstep(${HIKU.toFixed(1)}, ${(HIKU + 0.55).toFixed(2)}, t + aS.x * .25));
  float h = mix(.15, .46, i * i) * (.85 + .3 * aS.y), w = mix(.06, .125, i) * (.85 + .3 * aS.z), a = aS.w * 6.28, ka = .35 + .35 * aS.x; vec3 p = position; p.xz = mat2(cos(a), sin(a), -sin(a), cos(a)) * p.xz * w; p.y *= h; p.z += p.y * ka; p.x += p.y * (aS.z - .5) * .7; p.y -= h * (1. - de) + .01;
  float yoko = (mod(float(gl_InstanceID), 2.) * 2. - 1.) * (.03 + .075 * i) + (aS.y - .5) * .05; p += vec3(yoko, 0., .1 + (uL - .16) * i); vec3 q = oku(p); vP = q / uTake; vI = aS.y; gl_Position = projectionMatrix * viewMatrix * vec4(q, 1.); if (t <= 0. || de <= .02) gl_Position = vec4(2., 2., 2., 1.); }`,
        fragmentShader: `uniform vec3 uA; uniform float uTake, uH; varying vec3 vP; varying float vI; ${TSUCHI} void main(){ if (vP.y < uA.y / uTake) discard; ${MEN} vec3 c = tsuchi(men, vI); float y = vP.y - uA.y / uTake; c = mix(c, vec3(1.,.62,.2), exp(-uH * 2.4) * (1. - smoothstep(.0, .13, y)) * .85); gl_FragColor = vec4(c, 1.); }`,
      })
    );
    // 飛ぶ石
    this.ishi = kazu(
      new THREE.DodecahedronGeometry(1, 0),
      ISHI,
      zai({
        transparent: false,
        uniforms: u,
        vertexShader: `${JIKU} attribute vec4 aS; varying vec3 vP; varying float vI; mat3 mawasu(vec3 a, float r){ float c = cos(r), s = sin(r), o = 1. - c; return mat3(o*a.x*a.x+c, o*a.x*a.y+a.z*s, o*a.z*a.x-a.y*s, o*a.x*a.y-a.z*s, o*a.y*a.y+c, o*a.y*a.z+a.x*s, o*a.z*a.x+a.y*s, o*a.y*a.z-a.x*s, o*a.z*a.z+c); }
void main(){ float i = .22 + .78 * aS.x, t = uH - uD * i, g = 5.2, vy = 1.1 + 1.5 * aS.y * aS.y + .5 * i, ty = 2. * vy / g, s = clamp(t, 0., ty), a = aS.z * 6.28, r = (.012 + .03 * aS.w * aS.w) * (1. - smoothstep(ty + .3, ty + 1.1, t)); vec3 c = vec3(sin(a) * (.05 + .1 * i), 0., uL * i) + vec3(sin(a) * .55, 0., cos(a) * .4 + .15) * s; c.y = max(r * .6, vy * s - .5 * g * s * s);
  vec3 p = mawasu(normalize(aS.xyz - .5 + 1e-3), (s * 9. + a) * (aS.w + .4)) * position * r; vec3 q = oku(c + p); vP = q / uTake; vI = aS.w; gl_Position = projectionMatrix * viewMatrix * vec4(q, 1.); if (t <= 0. || r <= 0.) gl_Position = vec4(2., 2., 2., 1.); }`,
        fragmentShader: `varying vec3 vP; varying float vI; ${TSUCHI} void main(){ ${MEN} gl_FragColor = vec4(tsuchi(men, vI), 1.); }`,
      })
    );
    // 土けむり
    this.chiri = kazu(
      new THREE.IcosahedronGeometry(1, 2),
      CHIRI,
      zai({
        depthWrite: false,
        uniforms: u,
        vertexShader: `${JIKU} attribute vec4 aS; varying vec3 vN, vP; varying float vK; ${NAMI}
void main(){ float i = aS.x, t = uH - uD * i, k = clamp(t / (.55 + .6 * aS.y), 0., 1.), e = 1. - (1. - k) * (1. - k), a = aS.z * 6.28; vec3 c = vec3(sin(a) * (.05 + .34 * e), .03 + .16 * e * aS.w, uL * i + cos(a) * .26 * e); float r = (.03 + .1 * aS.w) * (.35 + e); vec3 n = normalize(position); vP = n * 1.6 + aS.xyz * 7.; vec3 p = c + n * r * (1. + .5 * (nz(vP) - .5)); p.y = max(p.y, .006); vK = k; vN = mat3(viewMatrix) * n; gl_Position = projectionMatrix * viewMatrix * vec4(oku(p), 1.); if (t <= 0. || k >= 1.) gl_Position = vec4(2., 2., 2., 1.); }`,
        fragmentShader: `varying vec3 vN, vP; varying float vK; ${NAMI} void main(){ float f = abs(normalize(vN).z), n = nz(vP * 1.8); if (n * .75 + f * .4 < vK * 1.12) discard; gl_FragColor = vec4(mix(vec3(.42,.34,.33), vec3(.70,.60,.52), smoothstep(.35, .7, f * .6 + n * .5)), .42 * (1. - vK * .7) * smoothstep(0., .35, f)); }`,
      })
    );
    this.hibi.renderOrder = -4;
    this.chiri.renderOrder = 8;
    for (const o of [this.hibi, this.iwa, this.ishi, this.chiri]) {
      o.frustumCulled = false;
      this.gun.add(o);
    }
  }
  // t=場面の秒。utsu/ataru=打つ・足もとに届く秒。ken=打った拳、ashi=相手の足もと（どちらも場の座標）
  egaku(t, {utsu, ataru, ken, ashi, take}) {
    const h = t - utsu,
      u = this.u;
    if (h < 0 || !this.oboe) this.oboe = [ken.clone(), ashi.clone()];
    if (h < 0.04) this.oboe = [ken.clone(), ashi.clone()]; // 打ったあとは、拳を上げても、相手が下がっても動かない
    const [a, b] = this.oboe;
    u.uH.value = h;
    u.uD.value = Math.max(0.08, ataru - utsu);
    u.uTake.value = take;
    u.uA.value.set(a.x, 0, a.z);
    u.uZ.value.set(b.x - a.x, 0, b.z - a.z);
    u.uL.value = Math.max(0.2, u.uZ.value.length() / take);
    u.uZ.value.normalize();
    this.gun.visible = h > 0 && h < 2.9;
    for (const o of this.gun.children) o.visible = true;
  }
  // 画面のゆれ（部屋の中だけで使う。カメラの映像の上では、体だけがずれて机から浮いて見えるので使わない）
  yure(t, utsu) {
    const h = t - utsu;
    return h > 0 && h < 0.6 ? Math.exp(-h * 7) * Math.sin(h * 62) : 0;
  }
  kesu() {
    this.gun.visible = false;
    this.oboe = null;
  }
}
