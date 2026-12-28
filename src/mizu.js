// 水 — 水遁の絵。溜める（掌のあいだに玉が育つ）→ 放つ（渦を巻いた一筋）→ 当たる（しぶき・面に落ちる輪）
// どの形も「場面の何秒めか」だけで決まる。止めても戻しても、同じ秒なら同じ絵になる
import * as THREE from 'three';
const IRO = `vec3 AI = vec3(.05,.20,.56), MIZU = vec3(.16,.55,.93), ASA = vec3(.62,.88,1.), SHIRO = vec3(.97,.995,1.);`,
  NAMI = `float h3(vec3 p){ p = fract(p * .3183099 + .1); p *= 17.; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float nz(vec3 x){ vec3 i = floor(x), f = fract(x); f = f * f * (3. - 2. * f);
  return mix(mix(mix(h3(i), h3(i + vec3(1,0,0)), f.x), mix(h3(i + vec3(0,1,0)), h3(i + vec3(1,1,0)), f.x), f.y), mix(mix(h3(i + vec3(0,0,1)), h3(i + vec3(1,0,1)), f.x), mix(h3(i + vec3(0,1,1)), h3(i + vec3(1,1,1)), f.x), f.y), f.z); }`;
const zai = o => new THREE.ShaderMaterial({transparent: true, toneMapped: false, ...o});
const nameraka = (t, a, b) => {
  t = Math.min(1, Math.max(0, (t - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const SHIZUKU = 230,
  NAGARE = 0.62; // 放ちつづける秒

export class Mizu {
  constructor() {
    this.gun = new THREE.Group();
    this.gun.visible = false;
    const u = (this.u = {uT: {value: 0}, uTake: {value: 0.2}, uA: {value: new THREE.Vector3()}, uB: {value: new THREE.Vector3()}}),
      ato = {...u, uT: (this.uG = {value: 0})}; // しずくと輪の秒（当たってから。溜めるあいだは場面の秒）
    // 玉
    this.tama = new THREE.Mesh(
      new THREE.IcosahedronGeometry(1, 5),
      zai({
        uniforms: {...u, uK: {value: 0}},
        vertexShader: `uniform float uT, uK, uTake; uniform vec3 uA; varying vec3 vN, vP; ${NAMI}
void main(){ vec3 n = normalize(position); float w = nz(n * 2.6 + uT * 3.) - .5; vP = n; vec3 p = uA + n * uK * uTake * (1. + .34 * w); vN = normalize(n + .5 * w); vec4 m = viewMatrix * vec4(p, 1.); vN = mat3(viewMatrix) * vN; gl_Position = projectionMatrix * m; }`,
        fragmentShader: `uniform float uT; varying vec3 vN, vP; ${NAMI}
void main(){ ${IRO} float f = 1. - abs(normalize(vN).z), a = atan(vP.x, vP.z), s = nz(vec3(vP.y * 5. + a * 1.2 - uT * 5., vP.xz * 2.5)); vec3 c = mix(AI, MIZU, smoothstep(.3, .62, s)); c = mix(c, ASA, smoothstep(.62, .7, s)); c = mix(c, SHIRO, smoothstep(.62, .82, f)); gl_FragColor = vec4(c, .9); }`,
      })
    );
    // 一筋。内の太い流れと、外に巻きつく二本の帯
    const kuda = new THREE.CylinderGeometry(1, 1, 1, 36, 72, true),
      suji = (soto, k) =>
        new THREE.Mesh(
          kuda,
          zai({
            side: soto ? THREE.DoubleSide : THREE.FrontSide,
            uniforms: {...u, uO: this.uO, uS: this.uS},
            vertexShader: `uniform float uT, uTake; uniform vec3 uA, uB; uniform vec2 uO; uniform float uS; varying float vS, vG; varying vec3 vN; varying float vV; ${NAMI}
void main(){ float v = uv.y, g = uv.x * 6.283185; vec3 d = uB - uA; float L = length(d); vec3 z = d / max(L, 1e-5), x = normalize(cross(vec3(0., 1., 0.), z)), y = cross(z, x);
  float s = mix(uO.x, uO.y, v), l = s * L / uTake; // l=背丈で測った道のり
  float r = uS * ${k.toFixed(3)} * mix(.34, 1., smoothstep(0., .55, l)) * sqrt(max(0., 1. - pow(max(0., (v - .9) / .1), 2.))) * sqrt(max(0., 1. - pow(max(0., (.03 - v) / .03), 2.)));
  r *= 1. + .15 * sin(g * 3. + l * 13. - uT * 34.) + .22 * (nz(vec3(cos(g) * 1.6, sin(g) * 1.6, l * 5. - uT * 9.)) - .5);
  vec3 o = x * cos(g) + y * sin(g); vec3 p = uA + d * s + o * r * uTake; p += y * uTake * .035 * sin(l * 5. - uT * 11.);
  vS = l; vG = g; vV = v; vN = mat3(viewMatrix) * o; gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.); }`,
            fragmentShader: soto
              ? `uniform float uT; varying float vS, vG, vV; varying vec3 vN; ${NAMI}
void main(){ ${IRO} float k = abs(fract((vG * 2. + vS * 9. - uT * 26.) / 6.283185) - .5) * 2., n = nz(vec3(cos(vG) * 2., sin(vG) * 2., vS * 7. - uT * 12.)); if (k + n * .28 < .84) discard; gl_FragColor = vec4(mix(ASA, SHIRO, smoothstep(.86, 1., k)), .95); }`
              : `uniform float uT; varying float vS, vG, vV; varying vec3 vN; ${NAMI}
void main(){ ${IRO} float s = sin(vG * 3. + vS * 13. - uT * 34.) * .5 + .5, n = nz(vec3(cos(vG) * 2.4, sin(vG) * 2.4, vS * 6. - uT * 14.)), f = 1. - abs(normalize(vN).z); vec3 c = mix(AI, MIZU, smoothstep(.2, .55, s * .6 + n * .5)); c = mix(c, ASA, smoothstep(.7, .76, s * .55 + n * .55)); c = mix(c, SHIRO, max(smoothstep(.74, .92, f) * .85, smoothstep(.86, .97, vV))); gl_FragColor = vec4(c, .93); }`,
          })
        );
    this.uO = {value: new THREE.Vector2()};
    this.uS = {value: 0};
    this.suji = [
      [false, 0.105],
      [true, 0.15],
    ].map(([s, k]) => suji(s, k));
    // しずく: 溜めるあいだは玉へ集まり、当たったあとは飛び散って面へ落ちる
    const g = new THREE.InstancedBufferGeometry(),
      i = new THREE.IcosahedronGeometry(1, 1),
      ran = (s => () => (s = (s * 16807) % 2147483647) / 2147483647)(20261228);
    g.setAttribute('position', i.attributes.position);
    g.setAttribute('aS', new THREE.InstancedBufferAttribute(Float32Array.from({length: SHIZUKU * 4}, ran), 4));
    g.instanceCount = SHIZUKU;
    this.shizuku = new THREE.Mesh(
      g,
      zai({
        uniforms: {...ato, uDan: {value: 0}, uMade: {value: 0}},
        vertexShader: `attribute vec4 aS; uniform float uT, uTake, uDan, uMade; uniform vec3 uA, uB; varying float vI; varying vec3 vN;
void main(){ vec3 c; float r; vec3 nobi = vec3(0.); float hi = 0.; float a = aS.x * 6.283185;
  if (uDan < .5) { float t = fract(aS.y + uT * (.9 + .5 * aS.z)), k = 1. - t; k *= k; a += t * 5.; float q = (.12 + .34 * aS.w) * k; c = uA + uTake * vec3(cos(a) * q, (aS.z - .35) * .75 * k, sin(a) * q); r = uTake * (.006 + .012 * aS.w) * smoothstep(0., .25, t) * uMade * step(aS.z * .999, .45); }
  else { vec3 d = normalize(vec3(uB.x - uA.x, 0., uB.z - uA.z)), x = vec3(d.z, 0., -d.x); float t0 = aS.y * aS.y * .5, t = uT - t0, e = acos(1. - 1.15 * aS.z), hayasa = 1. + 1.8 * aS.w; vec3 v = (d * (cos(e) * .75 - .1) + (x * cos(a) + vec3(0., 1., 0.) * (sin(a) * .8 + .42)) * sin(e)) * hayasa;
    float g = 5.2, y0 = uB.y / uTake; float ty = (v.y + sqrt(max(0., v.y * v.y + 2. * g * y0))) / g; hi = step(ty, t); float s = min(max(t, 0.), ty); c = uB + uTake * (v * s - vec3(0., .5 * g * s * s, 0.)); vec3 w = v - vec3(0., g * s, 0.); nobi = w * .022 * (1. - hi);
    r = uTake * (.009 + .024 * aS.x * aS.x) * step(0., t) * (1. - hi * smoothstep(0., .5 + .5 * aS.z, t - ty)); }
  vec3 p = position; if (hi > .5) p *= vec3(1.9, .16, 1.9); vec3 q = c + p * r + nobi * uTake * dot(p, normalize(nobi + 1e-5)); vI = aS.w; vN = mat3(viewMatrix) * position; gl_Position = projectionMatrix * viewMatrix * vec4(q, 1.); if (r <= 0.) gl_Position = vec4(2., 2., 2., 1.); }`,
        fragmentShader: `varying float vI; varying vec3 vN; void main(){ ${IRO} float f = 1. - abs(normalize(vN).z); vec3 c = mix(mix(MIZU, ASA, vI), SHIRO, smoothstep(.55, .8, f)); c = mix(c, SHIRO, step(.86, normalize(vN).y)); gl_FragColor = vec4(c, .94); }`,
      })
    );
    // 当たった瞬間の、ひらく輪（こちら向き）と、面にひろがる輪
    this.hana = new THREE.Mesh(
      new THREE.PlaneGeometry(2, 2),
      zai({
        depthWrite: false,
        uniforms: {...ato},
        vertexShader: `uniform float uT, uTake; uniform vec3 uB; varying vec2 vU; void main(){ vU = position.xy; vec4 m = viewMatrix * vec4(uB, 1.); m.xy += position.xy * uTake * .62; m.z += uTake * .2; gl_Position = projectionMatrix * m; }`,
        fragmentShader: `uniform float uT; varying vec2 vU; ${NAMI}
void main(){ ${IRO} float k = clamp(uT / .34, 0., 1.), e = 1. - (1. - k) * (1. - k), d = length(vU), a = atan(vU.y, vU.x), n = nz(vec3(cos(a) * 3.4, sin(a) * 3.4, 2.)); float R = e * (.62 + .36 * n), h = (1. - k) * (.22 + .3 * n); float g = smoothstep(R, R - .02, d) * smoothstep(R - h - .02, R - h, d); if (g < .02) discard; gl_FragColor = vec4(mix(ASA, SHIRO, smoothstep(R - h, R, d)), g * .95); }`,
      })
    );
    this.wa = new THREE.Mesh(
      new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2),
      zai({
        depthWrite: false,
        uniforms: {...ato},
        vertexShader: `uniform float uTake; uniform vec3 uB; varying vec2 vU; void main(){ vU = position.xz; gl_Position = projectionMatrix * viewMatrix * vec4(vec3(uB.x, uTake * .004, uB.z) + position * uTake * .85, 1.); }`,
        fragmentShader: `uniform float uT; varying vec2 vU; ${NAMI}
void main(){ ${IRO} float d = length(vU), n = nz(vec3(vU * 3.2, 1.)), t = uT - .28; if (t <= 0.) discard; float kie = 1. - smoothstep(1.5, 2.6, t), nure = smoothstep(.62 * smoothstep(0., .5, t) + .02, .5 * smoothstep(0., .5, t), d + n * .3 - .12); float w = 0.; for (int i = 0; i < 3; i++) { float s = t - float(i) * .3; if (s > 0.) { float R = .92 * (1. - exp(-s * 2.2)); w = max(w, smoothstep(.035, .0, abs(d - R)) * exp(-s * 1.8)); } }
  vec4 c = vec4(AI * .8, nure * .34); c = mix(c, vec4(SHIRO, .9), w * .8); c.a *= kie; if (c.a < .01) discard; gl_FragColor = c; }`,
      })
    );
    this.tama.renderOrder = 6;
    this.suji.forEach((o, i) => (o.renderOrder = 7 + i));
    this.shizuku.renderOrder = 9;
    this.hana.renderOrder = 10;
    this.wa.renderOrder = -4;
    for (const o of [this.tama, ...this.suji, this.shizuku, this.hana, this.wa]) {
      o.frustumCulled = false;
      o.visible = false;
      this.gun.add(o);
    }
  }
  // t=場面の秒。tame/hanatsu/ataru=合図の秒。te=両の掌のまん中、mune=受ける側の胸（どちらも場の座標）、mae=放つ向き
  egaku(t, {tame, hanatsu, ataru, te, mune, take}) {
    const u = this.u;
    u.uTake.value = take;
    u.uA.value.copy(te);
    const a = t - ataru,
      h = t - hanatsu;
    if (a < 0 || !this.oboe) this.oboe = mune.clone(); // 当たった所。受ける側が飛んでいっても、しぶきはその場でひらく
    u.uB.value.copy(this.oboe);
    // 玉
    const k = nameraka(t, tame, hanatsu - 0.12) * 0.115 * (1 - nameraka(h, 0, 0.16));
    this.tama.visible = k > 0.002;
    this.tama.material.uniforms.uK.value = k;
    // 一筋。先は当たる秒に届き、放ち終えたら、根もとが追いかけて消える
    const saki = Math.min(1, Math.max(0, h / Math.max(0.03, ataru - hanatsu))),
      moto = nameraka(h, NAGARE, NAGARE + 0.2);
    this.uO.value.set(moto * 0.98, saki * (1 + 0.16 * nameraka(a, 0, 0.12)));
    this.uS.value = nameraka(h, -0.03, 0.09) * (1 - 0.55 * nameraka(h, NAGARE - 0.12, NAGARE + 0.2));
    for (const o of this.suji) o.visible = h > 0 && moto < 1 && this.uS.value > 0.01;
    // しずくと輪は、自分の秒で進む
    const s = this.shizuku;
    s.material.uniforms.uDan.value = h < 0 ? 0 : 1;
    s.material.uniforms.uMade.value = nameraka(t, tame - 0.1, tame + 0.35);
    s.visible = h < 0 ? t > tame - 0.1 : a > 0 && a < 2.6;
    this.hana.visible = a > 0 && a < 0.34;
    this.wa.visible = a > 0.28 && a < 2.9;
    u.uT.value = t;
    this.uG.value = h < 0 ? t : a;
    this.gun.visible = true;
  }
  kesu() {
    this.gun.visible = false;
    this.oboe = null;
  }
}
