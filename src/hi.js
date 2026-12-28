// 炎 — 火遁の絵。溜める（二本指の先に火がともる）→ 放つ（渦を巻く炎）→ 当たる（炎がひらき、火の粉が舞う）
// 水（mizu.js）と同じく、どの形も「場面の何秒めか」だけで決まる。止めても戻しても、同じ秒なら同じ絵になる
import * as THREE from 'three';
import {NAMI, zai, nameraka, ransuu, tane} from './e-dougu.js';
const IRO = `vec3 hiIro(float k){ vec3 c = mix(vec3(.30,.03,.05), vec3(.86,.14,.04), smoothstep(.02,.22,k)); c = mix(c, vec3(1.,.42,.05), smoothstep(.24,.40,k)); c = mix(c, vec3(1.,.74,.20), smoothstep(.44,.56,k)); return mix(c, vec3(1.,.97,.80), smoothstep(.64,.80,k)); }`,
  TAMA = 84, // 炎のかたまり
  KO = 150; // 火の粉
export const MOERU = 0.6; // 放ちつづける秒

export class Hi {
  constructor() {
    this.gun = new THREE.Group();
    this.gun.visible = false;
    // uH=放ってからの秒、uD=手から胸へ届くまでの秒
    const u = (this.u = {
      uT: {value: 0},
      uH: {value: 0},
      uD: {value: 0.1},
      uTake: {value: 0.2},
      uA: {value: new THREE.Vector3()},
      uB: {value: new THREE.Vector3()},
      uK: {value: 0},
      uKora: {value: 0},
    });
    // 指先の火
    this.tomo = new THREE.Mesh(
      new THREE.IcosahedronGeometry(1, 4),
      zai({
        uniforms: u,
        vertexShader: `uniform float uT, uK, uTake; uniform vec3 uA; varying vec3 vN, vP; ${NAMI}
void main(){ vec3 n = normalize(position); float up = max(0., n.y), w = nz(n * 2.2 - vec3(0., uT * 6., 0.)) - .5; vP = n; vec3 p = n * (1. + .5 * w); p.xz *= 1. - .62 * up; p.y += up * up * (1.5 + 1.4 * w); p.x += up * up * .5 * sin(uT * 17.); p = uA + p * uK * uTake; vN = mat3(viewMatrix) * normalize(vec3(n.x, n.y * .4, n.z)); gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.); }`,
        fragmentShader: `uniform float uT; varying vec3 vN, vP; ${NAMI} ${IRO}
void main(){ float f = abs(normalize(vN).z), n = nz(vec3(vP.xz * 3., vP.y * 3. - uT * 9.)); float k = f * .95 - max(0., vP.y) * .3 + (n - .5) * .5; if (k < .12) discard; gl_FragColor = vec4(hiIro(k), .96); }`,
      })
    );
    // 炎の芯。手もとは細く、先へ行くほど太い
    this.uO = {value: new THREE.Vector2()};
    const kuda = new THREE.CylinderGeometry(1, 1, 1, 32, 64, true);
    this.shin = [
      [0.17, 0.0],
      [0.1, 0.34],
    ].map(
      ([futo, atsu]) =>
        new THREE.Mesh(
          kuda,
          zai({
            side: THREE.DoubleSide,
            uniforms: {...u, uO: this.uO},
            vertexShader: `uniform float uT, uTake; uniform vec3 uA, uB; uniform vec2 uO; varying float vS, vG, vV; varying vec3 vN; ${NAMI}
void main(){ float v = uv.y, g = uv.x * 6.283185; vec3 d = uB - uA; float L = length(d); vec3 z = d / max(L, 1e-5), x = normalize(cross(vec3(0., 1., 0.), z)), y = cross(z, x);
  float s = mix(uO.x, uO.y, v), l = s * L / uTake, r = ${futo.toFixed(3)} * mix(.2, 1., smoothstep(0., .8, l)) * sqrt(max(0., 1. - pow(max(0., (v - .86) / .14), 2.))) * sqrt(max(0., 1. - pow(max(0., (.04 - v) / .04), 2.)));
  r *= 1. + .16 * sin(g * 2. + l * 9. - uT * 30.) + .85 * (nz(vec3(cos(g) * 1.5, sin(g) * 1.5, l * 4. - uT * 12.)) - .45);
  vec3 o = x * cos(g) + y * sin(g), p = uA + d * s + o * r * uTake; p.y += uTake * .05 * l * nz(vec3(l * 3. - uT * 8., 0., 1.)); vS = l; vG = g; vV = v; vN = mat3(viewMatrix) * o; gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.); }`,
            fragmentShader: `uniform float uT; varying float vS, vG, vV; varying vec3 vN; ${NAMI} ${IRO}
void main(){ float f = abs(normalize(vN).z), n = nz(vec3(cos(vG) * 2.2, sin(vG) * 2.2, vS * 5. - uT * 15.)) * .65 + nz(vec3(cos(vG) * 5., sin(vG) * 5., vS * 11. - uT * 26.)) * .35; float k = ${atsu.toFixed(2)} + f * .42 + (n - .5) * .95 + .1; if (k < .14) discard; gl_FragColor = vec4(hiIro(k), .96); }`,
          })
        )
    );
    // 炎のかたまり: 手から胸へ流れ、当たるとひらいて昇り、ちぎれて消える
    const kumo = new THREE.InstancedBufferGeometry(),
      i = new THREE.IcosahedronGeometry(1, 2),
      ran = ransuu(20261229);
    kumo.setAttribute('position', i.attributes.position);
    kumo.setAttribute('aS', tane(TAMA, ran));
    kumo.instanceCount = TAMA;
    this.tama = new THREE.Mesh(
      kumo,
      zai({
        uniforms: u,
        vertexShader: `attribute vec4 aS; uniform float uH, uD, uTake, uKora; uniform vec3 uA, uB; varying float vL, vI; varying vec3 vN, vP; ${NAMI}
void main(){ vec3 d = uB - uA, z = normalize(vec3(d.x, 0., d.z) + 1e-5), x = vec3(z.z, 0., -z.x); float a = aS.x * 6.283185, t = uH - aS.y * ${MOERU.toFixed(2)}, s = t / uD, b = t - uD, L = .34 + .42 * aS.w; vec3 c; float r;
  if (b < 0.) { c = uA + d * s + (x * cos(a + s * 5.) + vec3(0., 1., 0.) * sin(a + s * 5.)) * uTake * .075 * s; r = mix(.03, .1, s) * (.7 + .5 * aS.z); vL = .1 * s; }
  else { float e = 1. - exp(-b * 6.), f = acos(1. - 1.5 * aS.z); vec3 v = (z * (cos(f) * .7 - .12) + (x * cos(a) + vec3(0., 1., 0.) * (sin(a) * .7 + .2)) * sin(f)); c = uB + uTake * (v * e * (.26 + .44 * aS.w) + z * e * .12 + vec3(0., b * (.16 + .5 * aS.x), 0.)); r = (.06 + .08 * aS.z * aS.z) * (.75 + .95 * e); if (uKora > .5) { float m = aS.x < .5 ? 1. : -1.; c = uB + uTake * (z * (e * (.25 + .75 * aS.w) - .16) + x * m * (.1 + .3 * e * (.5 + aS.z)) + vec3(0., (aS.z - .55) * .5 * e + b * .22, 0.)); r *= .62; } vL = clamp(.1 + .95 * b / L, 0., 1.); }
  vec3 n = normalize(position); vP = n * 1.7 + aS.xyz * 9.; vI = aS.w; vec3 p = n * r * (1. + .7 * (nz(vP + vec3(0., -uH * 5., 0.)) - .5)); p.y *= 1.15; vec3 q = c + p * uTake; q.y = max(q.y, uTake * .006); vN = mat3(viewMatrix) * n; gl_Position = projectionMatrix * viewMatrix * vec4(q, 1.); if (t < 0. || vL >= 1.) gl_Position = vec4(2., 2., 2., 1.); }`,
        fragmentShader: `uniform float uH; varying float vL, vI; varying vec3 vN, vP; ${NAMI} ${IRO}
void main(){ float f = abs(normalize(vN).z), n = nz(vP * 1.3 + vec3(0., -uH * 4., 0.)) * .7 + nz(vP * 3.1 + vec3(0., -uH * 7., 0.)) * .3; if (n * .8 + f * .42 < vL * 1.18) discard; float k = f * .5 + (n - .5) * .7 + .42 - vL * .72; vec3 c = hiIro(k); c = mix(c, vec3(.17,.12,.18), smoothstep(.62, .95, vL) * step(.45, vI)); gl_FragColor = vec4(c, mix(.95, .62, smoothstep(.6, 1., vL))); }`,
      })
    );
    // 火の粉
    const ko = new THREE.InstancedBufferGeometry(),
      j = new THREE.IcosahedronGeometry(1, 0);
    ko.setAttribute('position', j.attributes.position);
    ko.setAttribute('aS', tane(KO, ran));
    ko.instanceCount = KO;
    this.ko = new THREE.Mesh(
      ko,
      zai({
        uniforms: u,
        vertexShader: `attribute vec4 aS; uniform float uT, uH, uD, uTake, uK; uniform vec3 uA, uB; varying float vI;
void main(){ float a = aS.x * 6.283185, r; vec3 c;
  if (uH < 0.) { float t = fract(aS.y + uT * (.7 + .6 * aS.z)); c = uA + uTake * vec3(cos(a + t * 4.) * .06 * (1. + t), t * .34 + .02, sin(a + t * 4.) * .06 * (1. + t)); r = .009 * (1. - t) * step(aS.w, .3) * smoothstep(.0, .05, uK); }
  else { vec3 z = normalize(vec3(uB.x - uA.x, 0., uB.z - uA.z) + 1e-5), x = vec3(z.z, 0., -z.x); float t = uH - uD - aS.y * .5, L = .7 + 1.1 * aS.w, e = 1. - exp(-t * 3.2), f = acos(1. - 1.4 * aS.z); vec3 v = z * (cos(f) * .8 - .05) + (x * cos(a) + vec3(0., 1., 0.) * (sin(a) * .7 + .35)) * sin(f); c = uB + uTake * (v * e * (.4 + .75 * aS.w) + vec3(sin(t * 5. + a) * .05, t * .34, cos(t * 4. + a) * .05)); r = step(0., t) * (.006 + .012 * aS.x * aS.z) * (1. - smoothstep(.55, 1., t / L)) * (.75 + .25 * sin(t * 40. + a)); }
  vI = aS.w; gl_Position = projectionMatrix * viewMatrix * vec4(c + position * r * uTake, 1.); if (r <= 0.) gl_Position = vec4(2., 2., 2., 1.); }`,
        fragmentShader: `varying float vI; void main(){ gl_FragColor = vec4(mix(vec3(1.,.46,.08), vec3(1.,.88,.5), vI), .97); }`,
      })
    );
    // 当たった瞬間の、ひらく炎の輪（こちら向き）
    this.hana = new THREE.Mesh(
      new THREE.PlaneGeometry(2, 2),
      zai({
        depthWrite: false,
        uniforms: u,
        vertexShader: `uniform float uTake; uniform vec3 uB; varying vec2 vU; void main(){ vU = position.xy; vec4 m = viewMatrix * vec4(uB, 1.); m.xy += position.xy * uTake * .7; m.z += uTake * .12; gl_Position = projectionMatrix * m; }`,
        fragmentShader: `uniform float uH, uD; varying vec2 vU; ${NAMI} ${IRO}
void main(){ float k = clamp((uH - uD) / .26, 0., 1.), e = 1. - (1. - k) * (1. - k), d = length(vU), a = atan(vU.y, vU.x), n = nz(vec3(cos(a) * 3.8, sin(a) * 3.8, 5.)); float R = e * (.5 + .48 * n), h = (1. - k * .55) * (.18 + .34 * n), g = smoothstep(R, R - .02, d) * smoothstep(R - h - .02, R - h, d); if (g < .03) discard; gl_FragColor = vec4(hiIro(.24 + .5 * (1. - k) * (1. - smoothstep(R - h, R, d))), g * .95 * (1. - smoothstep(.35, 1., k))); }`,
      })
    );
    // 床に映る明かり
    this.akari = new THREE.Mesh(
      new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2),
      zai({
        depthWrite: false,
        uniforms: {...u, uL: {value: 0}},
        vertexShader: `uniform float uTake; uniform vec3 uB; varying vec2 vU; void main(){ vU = position.xz; gl_Position = projectionMatrix * viewMatrix * vec4(vec3(uB.x, uTake * .004, uB.z) + position * uTake * 1.05, 1.); }`,
        fragmentShader: `uniform float uL; varying vec2 vU; void main(){ float d = length(vU), a = (1. - smoothstep(0., 1., d)); gl_FragColor = vec4(1., .45, .12, a * a * .5 * uL); if (gl_FragColor.a < .004) discard; }`,
      })
    );
    this.akari.renderOrder = -4;
    [this.tomo, ...this.shin, this.tama, this.hana, this.ko].forEach((o, i) => (o.renderOrder = 6 + i));
    for (const o of [this.tomo, ...this.shin, this.tama, this.ko, this.hana, this.akari]) {
      o.frustumCulled = false;
      o.visible = false;
      this.gun.add(o);
    }
  }
  // t=場面の秒。tame/hanatsu/ataru=合図の秒。te=放つ指先、mune=受ける側の胸（どちらも場の座標）
  // tobu=受ける側が飛ばされるか。飛ぶなら炎はその場でひらき、こらえるなら、押される体についていく
  egaku(t, {tame, hanatsu, ataru, te, mune, take, tobu}) {
    const u = this.u,
      h = t - hanatsu,
      a = t - ataru;
    if (a < 0 || !this.oboe) this.oboe = {b: mune.clone(), a: te.clone()};
    if (!tobu && h < MOERU) this.oboe.b.copy(mune);
    if (h < MOERU) this.oboe.a.copy(te); // 放ち終えたら、手を下ろしても炎の根もとは動かさない
    u.uTake.value = take;
    u.uT.value = t;
    u.uH.value = h;
    u.uD.value = Math.max(0.05, ataru - hanatsu);
    u.uA.value.copy(h < 0 ? te : this.oboe.a);
    u.uB.value.copy(this.oboe.b);
    u.uK.value = nameraka(t, tame, tame + 0.3) * 0.045 * (1 + 0.5 * nameraka(t, hanatsu - 0.25, hanatsu)) * (1 - nameraka(h, 0, 0.12));
    this.tomo.visible = u.uK.value > 0.002;
    const saki = Math.min(1, Math.max(0, h / u.uD.value)),
      moto = nameraka(h, MOERU - 0.08, MOERU + 0.12);
    this.uO.value.set(moto * 0.98, saki);
    for (const o of this.shin) o.visible = h > 0 && moto < 1;
    this.tama.visible = h > 0 && h < MOERU + 1.1;
    this.ko.visible = h < 0 ? this.tomo.visible : a > 0 && a < 2.4;
    this.hana.visible = a > 0 && a < 0.24;
    u.uKora.value = tobu ? 0 : 1;
    this.akari.material.uniforms.uL.value = nameraka(a, 0, 0.08) * (1 - nameraka(a, MOERU, MOERU + 0.7)) * (0.86 + 0.14 * Math.sin(t * 31));
    this.akari.visible = a > 0 && a < MOERU + 0.7;
    this.gun.visible = true;
  }
  kesu() {
    this.gun.visible = false;
    this.oboe = null;
  }
}
