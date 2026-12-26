// 場 — 描く面。背景（宵・公式の背景・カメラの映像）、灯り、影、札、金の粒、吹き出し
import * as THREE from 'three';
import {Uwagaki, moji} from './uwagaki.js';
import {kumu} from './kumu.js';
import {ato} from './ashiato.js';

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

const HAIKEI_VS = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 1., 1.); }';

export class Ba {
  constructor(canvas) {
    this.canvas = canvas;
    const r = (this.r = new THREE.WebGLRenderer({canvas, antialias: true, alpha: false, powerPreference: 'high-performance'}));
    r.toneMapping = THREE.ACESFilmicToneMapping;
    r.toneMappingExposure = 1;
    r.shadowMap.enabled = true;
    r.shadowMap.type = THREE.PCFShadowMap;
    r.debug.checkShaderErrors = /shirabe|debug/.test(location.hash); // 組み立ての検めは画面を止めるので、検分のときだけ
    r.setClearColor('#131320', 1);
    r.autoClear = false;
    r.info.autoReset = true;
    // 絵の土台（WebGL）は、端末の都合で落とされることがある。戻すのは three.js が引き受けるので、ここでは落ちてからの秒を数えるだけ
    this.ochita = 0;
    canvas.addEventListener('webglcontextlost', () => {
      this.ochita = 1e-3;
      this.tebanasu();
      ato('絵の土台が落ちた');
    });
    canvas.addEventListener('webglcontextrestored', () => {
      this.ochita = 0;
      ato('絵の土台が戻った');
    });
    this.scene = new THREE.Scene();
    this.cam = new THREE.PerspectiveCamera(40, 1, 0.01, 30);

    // 灯り: 公式の専用ビューアと同じ組み合わせ（色が公式の見え方とそろう）
    this.sora = new THREE.HemisphereLight('#ffffff', '#8f899a', 2.1);
    this.kagi = new THREE.DirectionalLight('#fff4ed', 2.3);
    this.fuchi = new THREE.DirectionalLight('#e6edff', 1.8);
    this.kagi.castShadow = true;
    this.kagi.shadow.mapSize.set(1024, 1024);
    this.kagi.shadow.radius = 5;
    this.kagi.shadow.bias = -0.0006;
    this.kagi.shadow.normalBias = 0.002;
    this.scene.add(this.sora, this.kagi, this.kagi.target, this.fuchi, this.fuchi.target);
    this.akarui = 1;
    this.iro = new THREE.Color(1, 1, 1);

    this.yuka = new THREE.Mesh(
      new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2),
      new THREE.ShadowMaterial({color: '#05040c', opacity: 0.34, depthWrite: false})
    );
    this.yuka.receiveShadow = true;
    this.yuka.renderOrder = -6;
    this.yuka.frustumCulled = false;
    this.scene.add(this.yuka);
    this.hashiraGun = new THREE.Group();
    this.scene.add(this.hashiraGun);

    this._haikei();
    this.fuda = new Fuda();
    this.scene.add(this.fuda.ne);
    this.tsubu = new Tsubu();
    this.scene.add(this.tsubu.pt);
    this.uwa = new Uwagaki();
    this.hi = 1; // 画素の倍率
    this.w = this.h = 1;
    this.sasu(0, 0, 0.2, 0);
    // 背景と床の手順だけ先に組み立てる。御霊の重い組み立てのあとに並ぶと、画面が何秒も止まる。できるまでは頁の地の色のまま
    this.yoshi = false;
    this.junbi = Promise.allSettled([this.yoi, this.yuka].map(o => kumu(r, o, this.cam, this.scene))).then(() => {
      this.yoshi = true;
      this.egaku(0);
    });
  }

  // ── 背景 ──
  _haikei() {
    const geo = new THREE.PlaneGeometry(2, 2);
    const mk = (fs, u) => {
      const m = new THREE.Mesh(
        geo,
        new THREE.ShaderMaterial({vertexShader: HAIKEI_VS, fragmentShader: fs, uniforms: u, depthTest: false, depthWrite: false, toneMapped: false})
      );
      m.renderOrder = -1000;
      m.frustumCulled = false;
      m.visible = false;
      this.scene.add(m);
      return m;
    };
    // 宵: 天心の月あかりがかすかに差す宵闇藍。帯が出ないよう、ごく薄い粒を足す
    this.yoi = mk(
      `varying vec2 vUv; uniform float uAsp, uT; uniform float uYuka;
float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
void main(){
  vec2 p = vec2((vUv.x - .5) * uAsp, vUv.y);
  float d = length((p - vec2(0., 1.16)) * vec2(1., .82));
  vec3 a = vec3(.141, .125, .243), b = vec3(.094, .078, .196), c = vec3(.0745, .0745, .1255);
  vec3 k = mix(a, b, smoothstep(0., .55, d)); k = mix(k, c, smoothstep(.4, 1.05, d));
  float y = smoothstep(uYuka + .002, uYuka - .3, vUv.y); k = mix(k, vec3(.0627, .055, .11), y * .85);
  k += (h(gl_FragCoord.xy + fract(uT)) - .5) / 255. * 1.6;
  gl_FragColor = vec4(k, 1.); }`,
      {uAsp: {value: 0.5}, uT: {value: 0}, uYuka: {value: 0.3}}
    );
    // 映像: いま追っているコマをそのまま敷く
    this.utsuru = mk(
      `varying vec2 vUv; uniform sampler2D uTex; uniform vec4 uKiri; uniform float uUsu;
void main(){ vec3 c = texture2D(uTex, uKiri.xy + vUv * uKiri.zw).rgb; gl_FragColor = vec4(mix(c, vec3(.0745, .0745, .1255), uUsu), 1.); }`,
      {uTex: {value: null}, uKiri: {value: new THREE.Vector4(0, 0, 1, 1)}, uUsu: {value: 0}}
    );
    // 絵: 公式の背景。見まわすと少しだけずれる。横は、端の先に折り返した絵が続く（右の板に隠れる所まで、ずらせるように）
    this.e = mk(
      `varying vec2 vUv; uniform sampler2D uTex; uniform vec4 uKiri; uniform float uDeru;
void main(){ vec2 p = uKiri.xy + vUv * uKiri.zw; vec3 c = texture2D(uTex, vec2(1. - abs(1. - abs(p.x)), max(p.y, .002))).rgb; c = mix(c, vec3(.055, .05, .095), smoothstep(.03, -.1, p.y)); gl_FragColor = vec4(mix(vec3(.0745, .0745, .1255), c, uDeru), 1.); }`,
      {uTex: {value: null}, uKiri: {value: new THREE.Vector4(0, 0, 1, 1)}, uDeru: {value: 1}}
    );
    this.shiku('yoi');
  }
  shiku(na) {
    this.haikei = na;
    this.yoi.visible = na === 'yoi';
    this.utsuru.visible = na === 'utsuru';
    this.e.visible = na === 'e';
  }

  // 絵の土台が落ちたら、積みこんであった形・肌理・手順の控えも手放す。戻ったあとの一コマめで、手元の絵から積みなおされる
  // （控えを残すと、戻ったあとに御霊が替わるたび、もう無い土台の物を片づけようとして、警告が何百も出る）
  tebanasu() {
    for (const s of [this.scene, this.uwa.scene])
      s.traverse(o => {
        if (o.geometry) o.geometry.dispose();
        if (o.skeleton) o.skeleton.dispose();
        for (const m of o.material ? [].concat(o.material) : []) {
          for (const t of [...Object.values(m), ...Object.values(m.uniforms || {}).map(u => u.value)]) if (t && t.isTexture) t.dispose();
          m.dispose();
        }
      });
  }

  // 絵を敷く。中心と寄りは fx,fy（0〜1・既定は中央）で決める
  eSet(tex, w, h, {fx = 0.5, fy = 0.5, yori = 1} = {}) {
    this.eTex = {tex, w, h, fx, fy, yori};
    this.e.material.uniforms.uTex.value = tex;
    this.eKiri(0, 0);
  }
  eKiri(dx, dy) {
    const t = this.eTex;
    if (!t) return;
    const as = this.w / this.h,
      at = t.w / t.h;
    let kw = 1,
      kh = 1;
    if (at > as) kw = as / at;
    else kh = at / as;
    kw /= t.yori;
    kh /= t.yori;
    const x = clamp((1 - kw) * t.fx + dx * kw, 0, 1 - kw),
      y = clamp((1 - kh) * (1 - t.fy) + dy * kh, 0, 1 - kh);
    this.e.material.uniforms.uKiri.value.set(x, y, kw, kh);
  }

  // ── 寸法 ──
  resize(w, h, dpr) {
    this.w = w;
    this.h = h;
    this.dpr = dpr;
    this._size();
    this.uwa.resize(w, h);
    this.yoi.material.uniforms.uAsp.value = w / h;
    if (this.eTex) this.eKiri(0, 0);
  }
  _size() {
    let W = Math.round(this.w * this.dpr * this.hi),
      H = Math.round(this.h * this.dpr * this.hi);
    W &= ~1;
    H &= ~1;
    if (this.canvas.width !== W || this.canvas.height !== H) {
      this.r.setPixelRatio(1);
      this.r.setSize(W, H, false);
    }
    this.r.setViewport(0, 0, W, H);
  }
  bai(v) {
    this.hi = v;
    this._size();
  }

  // 灯りと影を、立っている所に合わせる
  sasu(x, z, take, muki) {
    const c = Math.cos(muki),
      s = Math.sin(muki),
      R = (a, b) => [x + a * c + b * s, z - a * s + b * c];
    const k = take * 1.0;
    let q = R(-2 * k, 4 * k);
    this.kagi.position.set(q[0], 4.6 * k, q[1]);
    this.kagi.target.position.set(x, take * 0.4, z);
    q = R(3 * k, -2 * k);
    this.fuchi.position.set(q[0], 2 * k, q[1]);
    this.fuchi.target.position.set(x, take * 0.5, z);
    this.kagi.target.updateMatrixWorld();
    this.fuchi.target.updateMatrixWorld();
    this.yuka.position.set(x, 0, z); // 影を受ける床も付いていく（机では、原点から離れた所に立つ）
    this.sashi = {x, z, take, muki};
  }
  kageHiro(rad) {
    const c = this.kagi.shadow.camera;
    if (Math.abs((this._kr || 0) - rad) < rad * 0.04) return;
    this._kr = rad;
    c.left = c.bottom = -rad;
    c.right = c.top = rad;
    c.near = rad * 0.1;
    c.far = rad * 12;
    c.updateProjectionMatrix();
    this.yuka.scale.setScalar(rad * 5);
  }

  // まわりの明るさに合わせる（カメラの映像から）。l=0..1 の明るさ, rgb=色のかたより
  terasu(l, rgb) {
    const a = clamp(0.42 + l * 1.25, 0.5, 1.12);
    this.akarui += (a - this.akarui) * 0.12;
    if (rgb) this.iro.lerp(rgb, 0.08);
    this._teru();
  }
  terasuYoi(v = 1) {
    this.akarui = v;
    this.iro.set(1, 1, 1);
    this._teru();
  }
  terasuYoiTo(v, rgb) {
    this.akarui = v;
    this.iro.setRGB(...rgb);
    this._teru();
  }
  _teru() {
    const a = this.akarui;
    this.sora.intensity = 2.1 * a;
    this.kagi.intensity = 2.3 * a;
    this.fuchi.intensity = 1.8 * a;
    this.sora.color.set('#ffffff').multiply(this.iro);
    this.kagi.color.set('#fff4ed').multiply(this.iro);
  }

  // 見せる前に一度だけ、隅の一画素へ描いて支度をすませる（影の手順・骨・形の積みこみ）。現れる瞬間に引っかからない
  narashi(ne) {
    const r = this.r,
      v = ne.visible;
    ne.visible = true;
    r.setScissorTest(true);
    r.setScissor(0, 0, 1, 1);
    r.render(this.scene, this.cam);
    r.setScissorTest(false);
    ne.visible = v;
  }
  // ほかの手順（札・粒・映像・絵・吹き出し）も、手の空いたときに組み立てておく
  async sonae() {
    for (const [s, c] of [
      [this.scene, this.cam],
      [this.uwa.scene, this.uwa.cam],
    ])
      try {
        await kumu(this.r, s, c);
      } catch (e) {}
  }

  egaku(dt) {
    if (!this.yoshi) return;
    this.yoi.material.uniforms.uT.value = (this.yoi.material.uniforms.uT.value + dt) % 10;
    this.tsubu.update(dt, this.cam, this.canvas.height);
    this.fuda.update(dt);
    this.r.clear();
    this.r.render(this.scene, this.cam);
    this.uwa.egaku(this.r);
  }

  // 大きく焼く（写真）。同じ場面を w×h の画素で描いて 2D の画布に写す
  yaku(w, h, {uwa = true} = {}) {
    const W = this.canvas.width,
      H = this.canvas.height,
      r = this.r;
    w &= ~1;
    h &= ~1;
    try {
      r.setSize(w, h, false);
      r.setViewport(0, 0, w, h);
      this.tsubu.update(0, this.cam, h);
      r.clear();
      r.render(this.scene, this.cam);
      if (uwa) this.uwa.egaku(r);
      const c = document.createElement('canvas');
      c.width = w;
      c.height = h;
      c.getContext('2d').drawImage(this.canvas, 0, 0);
      return c;
    } finally {
      // 焼けなくても（画布の広さが足りないなど）、描く画素の数は元へ戻す
      r.setSize(W, H, false);
      r.setViewport(0, 0, W, H);
      this.egaku(0);
    }
  }
}

// ── 札（依代） ──  呼ぶ前に、立つ場所と向きを示す
class Fuda {
  constructor() {
    this.ne = new THREE.Group();
    this.ne.visible = false;
    this.cv = document.createElement('canvas');
    this.cv.width = 256;
    this.cv.height = 400;
    this.tex = new THREE.CanvasTexture(this.cv);
    this.tex.colorSpace = THREE.SRGBColorSpace;
    this.tex.anisotropy = 4;
    this.zai = new THREE.MeshBasicMaterial({map: this.tex, transparent: true, toneMapped: false, depthWrite: false, side: THREE.DoubleSide});
    this.ita = new THREE.Mesh(new THREE.PlaneGeometry(0.64, 1), this.zai);
    this.ita.rotation.x = -Math.PI / 2;
    this.ita.position.y = 0.006;
    this.ita.renderOrder = 2;
    const kg = new THREE.Mesh(
      new THREE.PlaneGeometry(0.74, 1.1).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({color: '#05040c', transparent: true, opacity: 0.34, depthWrite: false, toneMapped: false})
    );
    kg.position.set(0.012, 0.001, 0.016);
    kg.renderOrder = 1;
    // 立つ広さを示す四隅の鉤（金の細い線）
    const g = new THREE.BufferGeometry();
    const P = [],
      q = 1.02,
      l = 0.2,
      t = 0.017;
    const bar = (x, z, dx, dz) => {
      const nx = -dz * t,
        nz = dx * t;
      const a = [x - nx, z - nz],
        b = [x + nx, z + nz],
        c = [x + dx * l + nx, z + dz * l + nz],
        d = [x + dx * l - nx, z + dz * l - nz];
      for (const v of [a, b, c, a, c, d]) P.push(v[0], 0, v[1]);
    };
    for (const sx of [-1, 1])
      for (const sz of [-1, 1]) {
        bar(sx * q, sz * q, -sx, 0);
        bar(sx * q, sz * q, 0, -sz);
      }
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
    this.kagi = new THREE.Mesh(
      g,
      new THREE.MeshBasicMaterial({color: '#F0CE7E', transparent: true, opacity: 0.85, toneMapped: false, depthWrite: false, side: THREE.DoubleSide})
    );
    this.kagi.position.y = 0.002;
    this.kagi.renderOrder = 1;
    this.kg = kg;
    this.ne.add(kg, this.kagi, this.ita);
    this.t = 0;
    this.maku = 0;
    this.na = null;
  }
  kaku(na) {
    const mada = moji([800, na]),
      k = na + !mada;
    if (this.na === k) return;
    this.na = k;
    if (mada) mada.then(() => this.na === k && this.kaku(na)); // 書体が遅れて届いたら、描き直す
    const c = this.cv,
      x = c.getContext('2d'),
      W = c.width,
      H = c.height;
    x.clearRect(0, 0, W, H);
    const g = x.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, '#26223a');
    g.addColorStop(1, '#141120');
    x.fillStyle = g;
    kado(x, 4, 4, W - 8, H - 8, 10);
    x.fill();
    x.lineWidth = 3;
    x.strokeStyle = '#D9A94C';
    kado(x, 13, 13, W - 26, H - 26, 6);
    x.stroke();
    x.lineWidth = 1.2;
    x.strokeStyle = 'rgba(240,206,126,.6)';
    kado(x, 21, 21, W - 42, H - 42, 4);
    x.stroke();
    x.textAlign = 'center';
    x.textBaseline = 'middle';
    x.fillStyle = '#F0CE7E';
    const ch = [...na],
      sz = ch.length <= 2 ? 104 : ch.length === 3 ? 84 : 66;
    x.font = `800 ${sz}px "Shippori Mincho B1","Hiragino Mincho ProN",serif`;
    const st = sz * 1.06,
      y0 = H / 2 - (st * (ch.length - 1)) / 2;
    ch.forEach((s, i) => {
      const y = y0 + st * i;
      if (s === 'ー') {
        x.save();
        x.translate(W / 2, y);
        x.rotate(Math.PI / 2);
        x.fillText(s, 0, 0);
        x.restore();
      } else x.fillText(s, W / 2, y);
    });
    this.tex.needsUpdate = true;
  }
  oku(x, z, muki, take) {
    this.ne.visible = true;
    this.ne.position.set(x, 0, z);
    this.ne.rotation.y = muki;
    this.ne.scale.setScalar(take * 0.5);
  }
  // 札が起き上がり、金の粒になって消える
  hodokeru() {
    this.maku = 0.001;
  }
  shimau() {
    this.ne.visible = false;
    this.maku = 0;
    this.ita.position.y = 0.006;
    this.ita.rotation.set(-Math.PI / 2, 0, 0);
    this.zai.opacity = 1;
    this.kagi.material.opacity = 0.85;
    this.kg.material.opacity = 0.34;
  }
  update(dt) {
    if (!this.ne.visible) return;
    this.t += dt;
    if (!this.maku) {
      this.kagi.material.opacity = 0.62 + Math.sin(this.t * 2.2) * 0.22;
      return;
    }
    this.maku += dt;
    const u = clamp(this.maku / 0.85, 0, 1),
      e = 1 - Math.pow(1 - u, 3);
    this.ita.rotation.x = (-Math.PI / 2) * (1 - e);
    this.ita.rotation.z = 0;
    this.ita.position.y = 0.006 + e * 0.62;
    this.ita.rotation.y = 0;
    this.zai.opacity = 1 - clamp((u - 0.62) / 0.38, 0, 1);
    this.kagi.material.opacity = 0.85 * (1 - e);
    this.kg.material.opacity = 0.34 * (1 - e);
    if (u >= 1) this.shimau();
  }
}

// ── 金の粒 ──  数を決めて GPU で動かす
class Tsubu {
  constructor(n = 520) {
    this.n = n;
    const g = new THREE.BufferGeometry();
    const s = new Float32Array(n * 4),
      p = new Float32Array(n * 3);
    for (let i = 0; i < n * 4; i++) s[i] = Math.random();
    g.setAttribute('position', new THREE.BufferAttribute(p, 3));
    g.setAttribute('aS', new THREE.BufferAttribute(s, 4));
    this.u = {uT: {value: 0}, uK: {value: 0}, uO: {value: new THREE.Vector3()}, uTake: {value: 0.2}, uPx: {value: 800}, uUsu: {value: 0}};
    this.pt = new THREE.Points(
      g,
      new THREE.ShaderMaterial({
        uniforms: this.u,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        toneMapped: false,
        vertexShader: `attribute vec4 aS; uniform float uT, uK, uTake, uPx, uUsu; uniform vec3 uO; varying float vA;
void main(){ vec3 q; float a = aS.x * 6.2831, life, z = 1.;
  if (uK < .5) { // 現れる: 足もとから巻き上がる
    float s = aS.y * .75, t = clamp((uT - s) / (.75 + aS.z * .8), 0., 1.); float r = (.16 + .5 * aS.w) * (1. - .45 * t); a += t * (3. + 3. * aS.z) ; q = vec3(cos(a) * r, t * (.55 + .75 * aS.w), sin(a) * r); life = sin(t * 3.1416);
  } else if (uK < 1.5) { // 還る: ほどけて上へ散る
    float s = aS.y * .7, t = clamp((uT - s) / (.8 + aS.z * .7), 0., 1.); float r = .1 + .3 * aS.w + t * .35; a += t * 1.6; q = vec3(cos(a) * r, (1. - aS.y) * .95 + t * .6, sin(a) * r); life = smoothstep(0., .15, t) * (1. - t);
  } else if (uK < 2.5) { // ひと粒ぶん: 触れたとき
    float t = clamp(uT / (.5 + aS.z * .6), 0., 1.); q = vec3(cos(a) * t * (.12 + .3 * aS.w), .8 + t * (.1 + .35 * aS.y) - t * t * .2, sin(a) * t * (.12 + .3 * aS.w)); life = aS.x < .06 ? (1. - t) : 0.;
  } else { // 漂う: 宵の間・舞の間
    float t = fract(aS.y + uT * (.02 + .035 * aS.z)); q = vec3((aS.x - .5) * 4.6 + sin(uT * .3 + aS.w * 9.) * .12, t * 2.3, (aS.z - .5) * 3.2 - .4); life = sin(t * 3.1416) * (.35 + .65 * sin(uT * (.8 + aS.w * 2.) + aS.x * 40.) * .5 + .3) * (aS.w < .16 ? 1. : 0.) * uUsu; z = .8;
  }
  vec4 m = modelViewMatrix * vec4(uO + q * uTake, 1.); gl_Position = projectionMatrix * m; vA = life; gl_PointSize = clamp(uPx * uTake * (.011 + .02 * aS.w * aS.w) * z * projectionMatrix[1][1] * .5 / -m.z, 1.2, 40.); if (life <= .001) gl_Position = vec4(2., 2., 2., 1.); }`,
        fragmentShader: `varying float vA; void main(){ float d = length(gl_PointCoord - .5) * 2.; float a = exp(-d * d * 4.5) - .011; if (a <= 0.) discard; gl_FragColor = vec4(mix(vec3(.85, .62, .25), vec3(1., .93, .74), exp(-d * d * 12.)) * a * vA, 1.); }`,
      })
    );
    this.pt.frustumCulled = false;
    this.pt.visible = false;
    this.pt.renderOrder = 20;
    this.nokori = 0;
  }
  maku(k, x, y, z, take) {
    this.u.uK.value = k;
    this.u.uT.value = 0;
    this.u.uO.value.set(x, y, z);
    this.u.uTake.value = take;
    this.nokori = k === 2 ? 1.2 : 2.6;
    this.pt.visible = true;
  }
  tadayou(on, x = 0, z = 0, take = 0.2) {
    this.uku = on ? {x, z, take} : null;
  }
  update(dt, cam, px) {
    this.u.uPx.value = px;
    if (this.nokori > 0) {
      this.nokori -= dt;
      this.u.uT.value += dt;
      if (this.nokori <= 0) this.pt.visible = false;
      return;
    }
    const w = this.uku;
    this.usu = (this.usu || 0) + ((w ? 1 : 0) - (this.usu || 0)) * Math.min(1, dt * 2);
    if (w) {
      if (this.u.uK.value !== 3) {
        this.u.uK.value = 3;
        this.u.uT.value = Math.random() * 50;
      }
      this.u.uO.value.set(w.x, 0, w.z);
      this.u.uTake.value = w.take;
    }
    this.pt.visible = this.usu > 0.02 && this.u.uK.value === 3;
    this.u.uUsu.value = this.usu;
    this.u.uT.value += dt;
  }
}

export function kado(x, a, b, w, h, r) {
  x.beginPath();
  x.moveTo(a + r, b);
  x.arcTo(a + w, b, a + w, b + h, r);
  x.arcTo(a + w, b + h, a, b + h, r);
  x.arcTo(a, b + h, a, b, r);
  x.arcTo(a, b, a + w, b, r);
  x.closePath();
}
