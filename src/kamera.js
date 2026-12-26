// カメラ — 映像・傾き・追従（礎）をひとつにまとめる
//
// 流れ: 映像のコマが来る → GPU で小さな白黒にして読み出す → 礎が端末の位置と向きを出す
//       → 「追ったのと同じコマ」を背景に敷いて、その位置から御霊を描く。
// 追ったコマと敷くコマがずれないので、動かしても御霊が机に張り付いて見える。
import * as THREE from 'three';
import {Ishizue} from './ishizue/index.js';
import {ato} from './ashiato.js';

const NAGAI = 512; // 追従に使う白黒の長辺（画素）
const KAKU = 66; // 背面カメラの長辺の画角（度）。機種の差は礎が動きながら詰める
const TAKASA = 0.4; // 机からカメラまでの高さの仮置き（m）
const DEG = Math.PI / 180;
const machi = ms => new Promise(r => setTimeout(r, ms));
// 裏へ回ったら（ura）・表へ戻ったら、果たされる約束。もうそうなっていれば、すぐ果たされる
const kawaru = ura =>
  new Promise(ok => {
    const f = () => {
      if (document.hidden !== ura) return;
      document.removeEventListener('visibilitychange', f);
      ok(ura ? 'ura' : 'omote');
    };
    document.addEventListener('visibilitychange', f);
    f();
  });

const _e = new THREE.Euler(),
  _qz = new THREE.Quaternion(),
  _Z = new THREE.Vector3(0, 0, 1);
const _q1 = new THREE.Quaternion(-Math.SQRT1_2, 0, 0, Math.SQRT1_2);

// 傾きセンサーの角度 → カメラの向き（Y が上）
export function katamukiQ(out, alpha, beta, gamma, muki) {
  _e.set(beta * DEG, alpha * DEG, -gamma * DEG, 'YXZ');
  return out
    .setFromEuler(_e)
    .multiply(_q1)
    .multiply(_qz.setFromAxisAngle(_Z, -muki * DEG));
}
export const gamenMuki = () =>
  screen.orientation && typeof screen.orientation.angle === 'number' ? screen.orientation.angle : +window.orientation || 0;

// そのコマが写った時刻。傾きと突き合わせるので、時計の合わない値（別の起点・未来・古すぎ）は使わない
const utsuttaToki = (now, md) => {
  const c = md && md.captureTime,
    p = md && md.presentationTime;
  if (c > 0 && now - c > -5 && now - c < 400) return c;
  if (p > 0 && now - p > -60 && now - p < 400) return p - 25;
  return now - 25;
};

const HAIIRO = {
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }',
  // 1画素に横4画素ぶんの明るさを詰める。4点の平均で縮める。行は上から下の順に並ぶ
  fragmentShader: `precision highp float; varying vec2 vUv; uniform sampler2D t; uniform vec2 s; uniform vec2 k;
float g(vec2 p){ vec2 d = k * .25; vec3 c = texture2D(t, p + vec2(-d.x, -d.y)).rgb + texture2D(t, p + vec2(d.x, -d.y)).rgb + texture2D(t, p + vec2(-d.x, d.y)).rgb + texture2D(t, p + d).rgb; return dot(c, vec3(.07475, .14675, .0285)); }
void main(){ float x = floor(gl_FragCoord.x) * 4., y = 1. - gl_FragCoord.y / s.y; gl_FragColor = vec4(g(vec2((x + .5) / s.x, y)), g(vec2((x + 1.5) / s.x, y)), g(vec2((x + 2.5) / s.x, y)), g(vec2((x + 3.5) / s.x, y))); }`,
};

export class Kamera {
  constructor(ba) {
    this.ba = ba;
    const v = (this.v = document.createElement('video'));
    v.muted = true;
    v.playsInline = true;
    v.autoplay = true;
    v.setAttribute('playsinline', '');
    v.setAttribute('muted', '');
    v.setAttribute('aria-hidden', 'true');
    v.tabIndex = -1;
    // 頁に差しておく（見えない大きさ）。iPhone は、頁に無い・見えない映像のコマを止めることがある
    v.style.cssText = 'position:fixed;left:0;top:0;width:2px;height:2px;opacity:.01;pointer-events:none;z-index:-1';
    this.aita = false; // 映像が来ている
    this.katamuku = false; // 傾きが、ひらいてから一度でも届いたか
    this.jotai = 'yameta'; // yameta | hajime | otte | ayau | mishinau
    this.shirabe = {ms: 0, koma: 0};
    this.pos = new THREE.Vector3(0, TAKASA, 0);
    this.q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -32 * DEG);
    this.fovLong = KAKU;
    this.shitsu = 0;
    this.moyou = 1;
    this.hayai = false;
    this.koma = []; // 映像のコマを持つ器（順に使い回す）
    this.tame = []; // 直近の傾き [時刻, 向き]
    this.takasa = TAKASA; // 礎を組むときの高さ。追えているあいだは、いまの高さを控える
    this.akari = {l: 0.6, rgb: new THREE.Color(1, 1, 1)};
    this._sensor = this._sensor.bind(this);
    // 傾きは、ひらく前から受けて、最後のひとつを控えておく。Android の Chrome は 0.1度より小さい動きを知らせてこないので、
    // 台に置いたままひらくと、ひらいたあとには一度も届かない（そのときは、最後に届いた向きのまま）
    this.saigo = null;
    addEventListener('deviceorientation', e => {
      if (e.beta !== null && e.gamma !== null) this.saigo = e;
    });
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) this.saigo = null; // 裏にいるあいだに、持ち方は変わる
    });
    this.naiTan = false; // 傾きを読めない端末だとわかっているか（一度でも届いたら取り消す）
    this.naiMae = null; // 前に描いたとき、画面に留めていたか
    this.todoki = false; // 画面に留めているあいだに傾きが届き、礎を組み直して、最初の答えを待っているか
    this.eMama = false; // 端末を持ち替えても、映像の縦横（または画面の向き）だけは替わらない端末か
    const g = new THREE.PlaneGeometry(2, 2);
    this.ko = {scene: new THREE.Scene(), cam: new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1)};
    this.koZai = new THREE.ShaderMaterial({
      ...HAIIRO,
      uniforms: {t: {value: null}, s: {value: new THREE.Vector2()}, k: {value: new THREE.Vector2()}},
      depthTest: false,
      depthWrite: false,
      toneMapped: false,
      blending: THREE.NoBlending,
    });
    this.koMen = new THREE.Mesh(g, this.koZai);
    this.koMen.frustumCulled = false;
    this.ko.scene.add(this.koMen);
    this.iroZai = new THREE.MeshBasicMaterial({depthTest: false, depthWrite: false, toneMapped: false});
    this.iroRT = new THREE.WebGLRenderTarget(8, 8, {depthBuffer: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter});
  }

  // 傾きセンサーの許し。指で触れた直後に呼ぶこと（iPhone は問いかけが出る）
  static async yurushi() {
    const D = window.DeviceOrientationEvent;
    if (!D) return 'nai';
    if (typeof D.requestPermission !== 'function') return 'iranai';
    try {
      const r = await D.requestPermission();
      ato('傾きの許し ' + r);
      return r === 'granted' ? 'yoi' : 'dame';
    } catch (e) {
      ato('傾きの許し ' + e.name);
      return 'dame';
    }
  }

  // カメラを開く。返す riyuu: ok | yame（待つあいだにやめた） | kyohi（許されていない） | tsukaichu（ほかで使用中） | nai（カメラが無い） | machi（返事が無い）
  async hiraku() {
    if (this.aita) return 'ok';
    const md = navigator.mediaDevices;
    if (!md || !md.getUserMedia) return 'nai';
    this.jotai = 'hajime';
    const ban = (this.ban = (this.ban || 0) + 1); // 途中でやめたときの見分け
    const sei = [
      {audio: false, video: {facingMode: {ideal: 'environment'}, width: {ideal: 1920}, height: {ideal: 1080}, frameRate: {ideal: 30}}},
      {audio: false, video: {facingMode: 'environment'}},
      {audio: false, video: true},
    ];
    let i = 0;
    while (i < sei.length) {
      const p = md.getUserMedia(sei[i]);
      // 返事がないまま固まることがある（iPhone）。12秒で見切るが、あとから許されたらそのまま使う
      const r = await Promise.race([
        p.then(
          s => ({s}),
          e => ({e})
        ),
        machi(12000).then(() => ({t: 1})),
      ]);
      if (ban !== this.ban) {
        p.then(tomeru, () => {}); // やめたあとで許しが届いても、持ったままにしない（返事がまだなら、届いたときに手放す）
        return 'yame';
      }
      if (r.s) {
        const ok = await this.tsunagu(r.s);
        if (ban !== this.ban) return 'yame';
        if (ok !== 'ura') return ok ? 'ok' : 'tsukaichu';
        // 待つあいだに裏へ回っていた。裏ではカメラを持たない。戻ってきたら、もらい直す（許しは済んでいる）
        await kawaru(false);
        if (ban !== this.ban) return 'yame';
        this.jotai = 'hajime';
        continue;
      }
      if (r.t) {
        p.then(
          s => {
            // 受け取り手（okure）が要らないと言ったら、その場で手放す
            if (!(ban === this.ban && !this.aita && this.okure && this.okure(s))) tomeru(s);
          },
          () => {}
        );
        this.jotai = 'yameta';
        ato('カメラの返事が、12秒ない');
        return 'machi';
      }
      const warui = r.e;
      ato(`カメラ ${warui.name} ${warui.message}`);
      if (['NotAllowedError', 'SecurityError'].includes(warui.name)) {
        this.jotai = 'yameta';
        return 'kyohi';
      }
      if (warui.name === 'NotFoundError') {
        this.jotai = 'yameta';
        return 'nai';
      }
      await machi(500);
      if (ban !== this.ban) return 'yame'; // 待つあいだにやめていたら、もう頼まない
      i++;
    }
    this.jotai = 'yameta';
    return 'tsukaichu';
  }

  // 許しの出た映像をつなぐ。返すのは true（映った） | false（コマが来ない・途中でやめた） | 'ura'（裏へ回ったので、手放した）
  async tsunagu(st) {
    this.st = st;
    const v = this.v;
    if (!v.isConnected) document.body.append(v);
    v.srcObject = st;
    const t = (this.suji = st.getVideoTracks()[0]);
    this.uragawa = !(t && t.getSettings && t.getSettings().facingMode === 'user');
    const kireta = new Promise(r => {
      t &&
        t.addEventListener('ended', () => {
          if (this.st !== st) return;
          if (this.aita) this.tojiru('kireta');
          else r(false); // つながる前に切られた
        });
    });
    const deta = new Promise(r => {
      if (v.readyState >= 2 && v.videoWidth) r(true);
      else v.addEventListener('loadeddata', () => r(true), {once: true});
    });
    v.play().catch(() => {}); // 待たない（コマが一枚も来ないと、この約束はいつまでも果たされない）
    const ok = await Promise.race([kawaru(true), deta, kireta, machi(6000).then(() => false)]);
    if (ok !== true || this.st !== st) {
      tomeru(st);
      if (this.st === st) this.st = null;
      this.jotai = 'yameta';
      if (ok === false) ato('カメラの映像が来ない');
      return ok === 'ura' && ok;
    }
    this.aita = true;
    this.jotai = 'hajime';
    this.t0 = performance.now();
    const g = (t && t.getSettings && t.getSettings()) || {};
    ato(`カメラ ${v.videoWidth}x${v.videoHeight} ${Math.round(g.frameRate || 0)}fps ${g.facingMode || ''} ${(t && t.label) || ''}`);
    this.tomari = 0;
    this.maeKita = this.maeMita = 0;
    addEventListener('deviceorientation', this._sensor);
    if (this.saigo) {
      const {alpha, beta, gamma} = this.saigo;
      this._sensor({alpha, beta, gamma, timeStamp: performance.now()});
    }
    this._mawasu();
    return true;
  }

  // 手放す。裏に回るとき・端末のARへ渡すときは必ず呼ぶ（iPhone は撮影の口がひとつしかない）
  tojiru(riyuu) {
    const mie = this.mie(); // 手放す直前の見え方
    if (this.aita) ato(`カメラを閉じた ${riyuu || ''}`);
    this.ban = (this.ban || 0) + 1;
    this.aita = false;
    this.jotai = 'yameta';
    this.katamuku = this.todoki = false;
    this.naiMae = null;
    removeEventListener('deviceorientation', this._sensor);
    if (this.cb && this.v.cancelVideoFrameCallback) this.v.cancelVideoFrameCallback(this.cb);
    this.cb = 0;
    if (this.st) tomeru(this.st);
    this.st = this.suji = null;
    this.v.srcObject = null;
    this.ishizue = null;
    this.tame = [];
    this.yomi = false;
    this.ima = null;
    if (riyuu === 'modoru') this.takasa = TAKASA; // 開き直して続けるときは高さを覚えておき、はじめの画面へ戻ったら忘れる
    this.owatta && this.owatta(riyuu, mie);
  }

  _sensor(e) {
    if (e.beta === null || e.gamma === null) return;
    const q = this._qs || (this._qs = new THREE.Quaternion());
    katamukiQ(q, e.alpha || 0, e.beta, e.gamma, gamenMuki());
    const t =
      (e.timeStamp > 1e6 && e.timeStamp < performance.now() + 1e5) || (e.timeStamp > 0 && Math.abs(e.timeStamp - performance.now()) < 1e4)
        ? e.timeStamp
        : performance.now();
    const osoi = !this.katamuku && this.naiMae && this.ishizue; // 画面に留めて描いていたところへ、遅れて届いた
    this.katamuku = true;
    this.naiTan = false;
    const m = gamenMuki(),
      k = [q.x, q.y, q.z, q.w];
    if (m !== this.tameMuki) {
      this.tameMuki = m;
      this.tame = [];
    }
    this.tame.push([t, k]);
    if (this.tame.length > 20) this.tame.shift();
    if (osoi) {
      // 傾きを知らずに追っていた世界は、鉛直から外れている。はじめから組み直し、最初の答えが出てから、机に留める描き方へ移る
      this.todoki = true;
      this._kumu();
    } else if (this.ishizue) this.ishizue.pushOrientation(t, k);
  }

  // 映像のコマだけが止まっていないかを見張る（画面を描くたびに呼ぶ）。電話や Siri に割り込まれたとき、iPhone のカメラは
  // 「切れた」と言わずに黙るか、まっ黒なコマを送りつづけることがある。二秒つづいたら、切れたものとして手放す。
  // 端末が「いまは止めている」（muted）と言っていても、絵の写ったコマが来ているあいだは切らない（ひらいた直後や、共有の窓から戻ったときに立つことがある）。
  // 逆に、まっ黒でも、端末が止めていると言わないなら切らない（レンズを手で覆ったり、机に伏せたりしただけ）
  miharu(dt) {
    if (!this.aita) return;
    if (this.maeKita !== this.maeMita && !(this.suji && this.suji.muted && this.akari.l < 0.03)) {
      this.maeMita = this.maeKita;
      this.tomari = 0;
      return;
    }
    const mae = this.tomari;
    this.tomari += dt;
    if (mae <= 0.6 && this.tomari > 0.6 && this.v.paused) this.v.play().catch(() => {}); // 止められただけなら、動かしてみる
    if (this.tomari > 2) this.tojiru('kireta');
  }

  // 映像のコマごとに一度ずつ回す
  _mawasu() {
    const v = this.v,
      ban = this.ban;
    if (v.requestVideoFrameCallback) {
      const f = (now, md) => {
        if (ban !== this.ban) return;
        this.cb = v.requestVideoFrameCallback(f);
        this._komaKita(utsuttaToki(now, md));
      };
      this.cb = v.requestVideoFrameCallback(f);
    } else {
      let mae = -1;
      const f = now => {
        if (ban !== this.ban) return;
        requestAnimationFrame(f);
        if (v.currentTime !== mae && v.readyState >= 2) {
          mae = v.currentTime;
          this._komaKita(now - 25);
        }
      };
      requestAnimationFrame(f);
    }
  }

  _junbi(w, h) {
    // 向きを変えるなどで映像の縦横が替わったら、器も礎も作り直す
    this.vw = w;
    this.vh = h;
    this.v.width = w;
    this.v.height = h;
    const k = NAGAI / Math.max(w, h);
    this.gw = Math.round((w * k) / 4) * 4;
    this.gh = Math.round(h * k);
    for (const c of this.koma) c.tex.dispose();
    this.koma = [0, 1].map(() => {
      const t = new THREE.Texture(this.v);
      t.isVideoTexture = true;
      t.update = () => {};
      t.minFilter = t.magFilter = THREE.LinearFilter;
      t.generateMipmaps = false;
      t.colorSpace = THREE.NoColorSpace;
      return {tex: t};
    });
    if (this.rt) this.rt.dispose();
    this.rt = new THREE.WebGLRenderTarget(this.gw / 4, this.gh, {
      depthBuffer: false,
      minFilter: THREE.NearestFilter,
      magFilter: THREE.NearestFilter,
      generateMipmaps: false,
    });
    this.buf = new Uint8Array(this.gw * this.gh);
    this.koZai.uniforms.s.value.set(this.gw, this.gh);
    this.koZai.uniforms.k.value.set(1 / this.gw, 1 / this.gh);
    this._kumu();
    this.ima = null;
  }
  // 礎を組む。前のがあれば、いまの姿勢と高さを引き継ぐ（高さが変わると物差しが変わって、御霊の大きさが急に違って見える）
  _kumu() {
    const mae = this.ishizue ? this.mie() : null;
    this.ishizue = new Ishizue({
      width: this.gw,
      height: this.gh,
      fovLong: KAKU,
      cameraHeight: Math.min(1.6, Math.max(0.12, this.takasa)),
    });
    for (const [t, k] of this.tame) this.ishizue.pushOrientation(t, k); // 組み直した直後から向きがわかるように、直近の傾きを渡す
    const l = this.tame[this.tame.length - 1],
      ima = performance.now();
    if (l && ima - l[0] > 100) this.ishizue.pushOrientation(ima, l[1]); // 黙っているのは、動いていないから。最後の向きのまま始める
    this.kawari = mae;
  }
  // はじめから組み直す。面の高さの取りちがえや、たまったずれは、礎が自分では気づけないので、人が「置き直す」を押したときに捨てる
  kuminaosu() {
    if (this.ishizue && this.aita) this._kumu();
  }

  _komaKita(t) {
    const v = this.v,
      w = v.videoWidth,
      h = v.videoHeight;
    if (!w || !h) return;
    // 長く引っかかった明けの一コマ目は捨てる。止まる前の古い絵が「いま」の時刻で届き、一コマだけ御霊がとぶことがある。続けては捨てない
    const ima = performance.now(),
      aita = ima - (this.maeKita || ima) > 300;
    this.maeKita = ima;
    if (aita && !this.suteta) {
      this.suteta = true;
      return;
    }
    this.suteta = false;
    if (this.ba.ochita || document.hidden) return; // 絵の土台が落ちているあいだは、空の絵しか読めない
    if (this.yomi && ima - this.yomiT < 1500) return; // 前のコマを読み終えるまでは飛ばす（土台が落ちると、読み終わりの返事が来ないことがある）
    const muki = gamenMuki();
    if (w !== this.vw || h !== this.vh || muki !== this.muki || !this.ishizue) {
      // 端末の持ち替えでは、映像の縦横と画面の向きが、別々の時刻に替わる。どちらも落ち着いてから、一度だけ組み直す
      // （先に片方だけで組むと、もう片方が替わったときに、また組むことになって、そのたびに御霊が少しずれる）
      const k = `${w}/${h}/${muki}`;
      if (k !== this.kawariK) {
        this.kawariK = k;
        this.kawariT = ima;
      }
      if (this.ishizue) {
        const g = (muki - this.muki) % 180 !== 0, // 画面の縦横が入れ替わった
          e = w > h !== this.vw > this.vh; // 映像の縦横が入れ替わった
        if (ima - this.kawariT < (g !== e && !this.eMama ? 1000 : 260)) return;
        if (g || e) this.eMama = g !== e; // 待っても片方しか替わらなかった端末では、次からは待たない
      }
      this.muki = muki;
      this._junbi(w, h);
    }
    const s = this.koma.find(c => c !== this.ima); // いま背景に敷いているほうには上書きしない（礎の答えが出る前に、絵だけが先へ進んでしまう）
    const r = this.ba.r,
      rt0 = r.getRenderTarget();
    s.tex.needsUpdate = true;
    this.koZai.uniforms.t.value = s.tex;
    this.koMen.material = this.koZai;
    r.setRenderTarget(this.rt);
    r.render(this.ko.scene, this.ko.cam);
    if (this.shirabe.koma % 12 === 0) this._iro(s);
    r.setRenderTarget(rt0);
    this.yomi = true;
    this.yomiT = ima;
    const yo = (this.yomiN = (this.yomiN || 0) + 1);
    const ban = this.ban,
      ish = this.ishizue,
      buf = this.buf;
    const okuru = () => {
      if (ban !== this.ban || ish !== this.ishizue || yo !== this.yomiN) {
        if (yo === this.yomiN) this.yomi = false;
        return;
      }
      const a = performance.now(),
        k = ish.track(t, buf);
      this.shirabe.ms += (performance.now() - a - this.shirabe.ms) * 0.1;
      this.tenN = k.points;
      this._otta(k, s);
      this.yomi = false;
    };
    r.readRenderTargetPixelsAsync(this.rt, 0, 0, this.gw / 4, this.gh, buf).then(okuru, () => {
      try {
        r.readRenderTargetPixels(this.rt, 0, 0, this.gw / 4, this.gh, buf);
        okuru();
      } catch (e) {
        if (yo === this.yomiN) this.yomi = false;
      }
    });
  }

  // まわりの明るさと色のかたより（12コマに一度・8×8画素）
  _iro(s) {
    const r = this.ba.r;
    if (this.iroYomi && performance.now() - this.iroT < 3000) return;
    this.iroT = performance.now();
    this.iroZai.map = s.tex;
    this.iroZai.needsUpdate = !this.iroHaji;
    this.iroHaji = true;
    this.koMen.material = this.iroZai;
    r.setRenderTarget(this.iroRT);
    r.render(this.ko.scene, this.ko.cam);
    this.koMen.material = this.koZai;
    const b = this.iroBuf || (this.iroBuf = new Uint8Array(256));
    this.iroYomi = true;
    r.readRenderTargetPixelsAsync(this.iroRT, 0, 0, 8, 8, b).then(
      () => {
        this.iroYomi = false;
        let R = 0,
          G = 0,
          B = 0;
        for (let i = 0; i < 256; i += 4) {
          R += b[i];
          G += b[i + 1];
          B += b[i + 2];
        }
        R /= 64 * 255;
        G /= 64 * 255;
        B /= 64 * 255;
        const m = (R + G + B) / 3 + 1e-3;
        this.akari.l = m;
        const y = v => 1 + (Math.min(1.35, Math.max(0.7, v / m)) - 1) * 0.45;
        this.akari.rgb.setRGB(y(R), y(G), y(B));
        this.akari.atarashii = true;
      },
      () => {
        this.iroYomi = false;
      }
    );
  }

  _otta(k, s) {
    const t0 = this.shirabe;
    t0.koma++;
    this.ima = s;
    this.jotai = {starting: 'hajime', tracking: 'otte', limited: 'ayau', lost: 'mishinau'}[k.status] || 'hajime';
    this.shitsu = k.quality || 0;
    this.moyou = k.texture ?? 1;
    this.hayai = !!k.tooFast;
    this.fovLong = k.fovLong || KAKU;
    this.pos.fromArray(k.position);
    this.q.fromArray(k.quaternion);
    if (this.jotai === 'otte') this.takasa = this.pos.y;
    if (this.todoki) this.todoki = this.naiMae = false; // 見え方の引き継ぎは、下の一度だけ
    if (this.kawari) {
      const m = this.kawari;
      this.kawari = null;
      this.utsutta && this.utsutta(m);
    }
    this.atarashii = true;
  }

  // 画面の点（CSS px）→ 追従に使っているコマの中の位置（0〜1・左上が原点）
  _uv(x, y) {
    const u = this.ba.utsuru.material.uniforms.uKiri.value,
      kw = Math.abs(u.z),
      kh = u.w;
    return [(1 - kw) / 2 + (kw * x) / this.ba.w, (1 - kh) / 2 + (kh * y) / this.ba.h, kw, kh];
  }
  // 御霊が立つ所を礎に伝える。そこがいちばんずれないように追ってくれる
  kaname(cam, x, z) {
    if (!this.ishizue) return;
    const v = _k.set(x, 0, z).project(cam),
      [a, b] = this._uv((v.x * 0.5 + 0.5) * this.ba.w, (-v.y * 0.5 + 0.5) * this.ba.h);
    this.ishizue.hit(a, b);
  }
  // 検分用: 追っている点を画面の座標で
  ten() {
    if (!this.ishizue) return [];
    const u = this.ba.utsuru.material.uniforms.uKiri.value,
      kw = Math.abs(u.z),
      kh = u.w;
    return this.ishizue
      .debugPoints()
      .map(p => ({x: ((p.u - (1 - kw) / 2) / kw) * this.ba.w, y: ((p.v - (1 - kh) / 2) / kh) * this.ba.h, state: p.state}));
  }

  // 傾きを読めない端末か（ひらいてから、まだ一度も届かない）。届いていた知らせが途中で黙っても、読めないとはみなさない。
  // Android の Chrome は 0.1度より小さい動きを知らせてこないので、台に置いて撮ると黙る。そのあいだ礎は、見た目だけで追いつづける
  get sensorNai() {
    return this.aita && (this.todoki || (!this.katamuku && (this.naiTan || performance.now() - this.t0 > 1500)));
  }
  // 画面に出ている見え方の、カメラの位置と向き（傾きを読めないあいだは、決まった見下ろし方）
  mie() {
    return this.sensorNai ? {p: TOME.p.clone(), q: TOME.q.clone()} : {p: this.pos.clone(), q: this.q.clone()};
  }

  // 描く直前に: いま敷くコマと、その位置をカメラに写す
  awaseru(cam) {
    if (!this.ima) return false;
    const u = this.ba.utsuru.material.uniforms;
    u.uTex.value = this.ima.tex;
    const as = this.ba.w / this.ba.h,
      at = this.vw / this.vh;
    let kw = 1,
      kh = 1;
    if (at > as) kw = as / at;
    else kh = at / as;
    const kage = this.uragawa === false;
    u.uKiri.value.set((1 - kw) / 2 + (kage ? kw : 0), (1 - kh) / 2, kage ? -kw : kw, kh);
    const tL = Math.tan((this.fovLong * DEG) / 2),
      tV = this.vh >= this.vw ? tL : (tL * this.vh) / this.vw;
    cam.fov = (2 * Math.atan(tV * kh)) / DEG;
    cam.aspect = as;
    cam.near = 0.01;
    cam.far = 30;
    cam.updateProjectionMatrix();
    const nai = this.sensorNai;
    // 机に留めるのと、画面に留めるのとが替わった（待っても傾きが届かない・遅れて届きはじめた）。並びを、いままでの見え方から引き継ぐ
    if (this.naiMae !== null && nai !== this.naiMae && this.utsutta) this.utsutta({p: cam.position.clone(), q: cam.quaternion.clone()});
    this.naiMae = nai;
    if (nai && !this.katamuku) this.naiTan = true;
    cam.position.copy(nai ? TOME.p : this.pos);
    cam.quaternion.copy(nai ? TOME.q : this.q);
    cam.updateMatrixWorld(true);
    return true;
  }
}
// 傾きを読めないときの、決まった見下ろし方
const TOME = {p: new THREE.Vector3(0, TAKASA, 0), q: new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -30 * DEG)},
  _k = new THREE.Vector3();

const tomeru = s => {
  for (const t of s.getTracks()) t.stop();
};
