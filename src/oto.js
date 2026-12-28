// 音 — 声 ＞ 効果音 ＞ 歌。効果音はすべてその場で合成する（素材ファイルを持たない）
//
// iPhone の決まりごと（別の作品で踏んだもの）:
//   ・音の土台（AudioContext）は指で触れた瞬間にしか起きない
//   ・裏から戻ったあと、土台は「動いている」と答えながら黙っていることがある → 作り直す
//   ・前の土台で復号した音は、新しい土台では鳴らないことがある → 復号もやり直す
import {ato} from './ashiato.js';

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

// 音ごとの持ち上げ（倍）。声の短時間音量（-18dB 前後）より、いつも一段下に来るように測って決めた
const BAI = {
  osu: 4.6,
  erabu: 3.3,
  hiraku: 3.6,
  tojiru: 4.6,
  suzu: 1.5,
  ki: 0.9,
  arawareru: 1.15,
  kaeru: 2,
  fureru: 2.4,
  ashi: 2.6,
  chaku: 1.9,
  tsumamu: 3.2,
  fuda: 5.5,
  sha: 1.5,
  rokuA: 2.8,
  rokuB: 1.7,
  dame: 3.2,
};

// 歌の包みをほどく。公式の歌は「作品に組み込んで公開するのはよい・そのままの再配布はだめ」なので、
// 置いてあるファイルだけでは鳴らない形にしてある（包むのは scripts/tsutsumu.mjs。鍵の作り方は同じ）
export function hodoku(a) {
  const b = new Uint8Array(a);
  let s = 0x9e3779b9 ^ b.length;
  for (let i = 0; i < b.length; i++) {
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    b[i] ^= s & 255;
  }
  return b.buffer;
}

const KABAN_MAX = 40e6; // 復号した音を手元に置く上限（バイト）
const UTA_MIKIRU = 40e3; // 歌の取り寄せを見切るまで（ミリ秒。歌はひとつ 1〜2MB）
export class Oto {
  constructor(ne = 'oto/') {
    this.ne = ne;
    this.on = true;
    this.c = null;
    this.furui = false;
    this.nama = new Map(); // ファイル名 → 生のデータ（土台を替えても使い回す）
    this.kaban = new Map(); // ファイル名 → 復号した音（土台ごと）
    this.koeIma = new Map(); // 持ち主 → いまの声
    this.uta = null;
    this.saigo = {};
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) {
        this.furui = true;
        this.yameru();
        if (this.c && this.c.state === 'running') this.c.suspend().catch(() => {});
      }
    });
  }

  setOn(on) {
    this.on = on;
    if (this.c) this.oyaG.gain.setTargetAtTime(on ? 1 : 0, this.c.currentTime, 0.03);
    if (!on) this.yameru();
  }

  // 指で触れた瞬間に呼ぶ。土台が無い・古いときは作り直す
  okosu() {
    if (this.c && !this.furui && this.c.state !== 'closed') {
      if (this.c.state !== 'running') this.c.resume().catch(() => {});
      return this.c;
    }
    const A = window.AudioContext || window.webkitAudioContext;
    if (!A) return null;
    const mae = this.c;
    this.furui = false;
    this.kaban.clear();
    this.koeIma.clear();
    this.uta = null;
    let c;
    try {
      c = new A({latencyHint: 'interactive'});
    } catch (e) {
      return null;
    }
    this.c = c;
    if (mae) {
      try {
        mae.close();
      } catch (e) {}
    }
    this.oyaG = c.createGain();
    this.oyaG.gain.value = this.on ? 1 : 0;
    const lim = c.createDynamicsCompressor();
    lim.threshold.value = -9;
    lim.knee.value = 8;
    lim.ratio.value = 6;
    lim.attack.value = 0.004;
    lim.release.value = 0.16;
    lim.connect(this.oyaG);
    this.oyaG.connect(c.destination);
    const g = v => {
      const n = c.createGain();
      n.gain.value = v;
      n.connect(lim);
      return n;
    };
    this.koeG = g(1);
    this.kouG = g(0.5);
    this.utaG = g(0.62);
    this.hibiki = c.createConvolver();
    this.hibiki.buffer = this._heya(1.25);
    const w = c.createGain();
    w.gain.value = 0.5;
    this.hibiki.connect(w);
    w.connect(this.kouG);
    if (c.state !== 'running') c.resume().catch(() => {});
    if (this.roku) {
      const d = this.roku;
      this.roku = null;
      this.rokuon();
      d.kawaru && d.kawaru(this.roku.stream);
    }
    return c;
  }
  _heya(s) {
    const c = this.c,
      n = Math.floor(s * c.sampleRate),
      b = c.createBuffer(2, n, c.sampleRate);
    for (let k = 0; k < 2; k++) {
      const d = b.getChannelData(k);
      let l = 0;
      for (let i = 0; i < n; i++) {
        const t = i / n,
          a = 0.12 + 0.5 * (1 - t);
        l += (Math.random() * 2 - 1 - l) * a;
        d[i] = l * Math.pow(1 - t, 3.2) * (i < 200 ? i / 200 : 1) * 0.5;
      }
    }
    return b;
  }

  // ── ファイル ──
  async _yomu(f) {
    if (!this.nama.has(f))
      this.nama.set(
        f,
        fetch(this.ne + f)
          .then(r => {
            if (!r.ok) throw new Error(f + ' ' + r.status);
            return r.arrayBuffer();
          })
          .then(a => (f.endsWith('.uta') ? hodoku(a) : a))
          .catch(e => {
            this.nama.delete(f);
            ato(`音が届かない ${f} ${e.message}`);
            throw e;
          })
      );
    return this.nama.get(f);
  }
  sakidori(f) {
    this._yomu(f).catch(() => {});
  }
  async _fukugou(f) {
    const c = this.c;
    if (!c) return null;
    const aru = this.kaban.get(f);
    if (aru) {
      this.kaban.delete(f);
      this.kaban.set(f, aru); // 使った順に並べ直す
      return aru;
    }
    const p = this._yomu(f)
      .then(
        a =>
          new Promise((ok, ng) => {
            const r = c.decodeAudioData(a.slice(0), ok, ng);
            if (r && r.catch) r.catch(ng);
          })
      )
      .then(b => ({b, env: hakaru(b)}));
    this.kaban.set(f, p);
    p.then(
      k => {
        p.omosa = k.b.length * k.b.numberOfChannels * 4;
        this._karuku();
      },
      () => this.kaban.get(f) === p && this.kaban.delete(f)
    );
    return p;
  }
  // 復号した音は大きい（歌ひとつで約11MB）。多すぎたら、長く使っていないものから手放す（鳴っている音は、鳴り終わるまで残る）
  _karuku() {
    let n = 0;
    for (const p of this.kaban.values()) n += p.omosa || 0;
    for (const [f, p] of this.kaban) {
      if (n <= KABAN_MAX) return;
      if (!p.omosa) continue;
      n -= p.omosa;
      this.kaban.delete(f);
    }
  }

  // ── 声 ──  返すのは長さ（秒）。鳴らせなければ 0
  async koe(nushi, f, {v = 1} = {}) {
    if (!this.on || !this.c) return 0;
    const c = this.c;
    this.damaru(nushi);
    const shirushi = (this.saigo[f] = {});
    this._matsu = this._matsu || new Map();
    this._matsu.set(nushi, shirushi);
    let k;
    try {
      k = await this._fukugou(f);
    } catch (e) {
      return 0;
    }
    if (!k || c !== this.c || this._matsu.get(nushi) !== shirushi || !this.on) return 0;
    const s = c.createBufferSource(),
      g = c.createGain();
    s.buffer = k.b;
    g.gain.value = v;
    s.connect(g);
    g.connect(this.koeG);
    const t0 = c.currentTime + 0.02;
    s.start(t0);
    const h = {s, g, t0, env: k.env, sec: k.b.duration};
    this.koeIma.set(nushi, h);
    s.onended = () => {
      if (this.koeIma.get(nushi) === h) this.koeIma.delete(nushi);
    };
    if (this.uta) this._sagaru(k.b.duration);
    return k.b.duration;
  }
  damaru(nushi) {
    this._matsu && this._matsu.delete(nushi);
    const h = this.koeIma.get(nushi);
    if (!h) return;
    this.koeIma.delete(nushi);
    const t = this.c.currentTime;
    h.g.gain.setTargetAtTime(0, t, 0.02);
    try {
      h.s.stop(t + 0.12);
    } catch (e) {}
  }
  // 口の開き 0〜1
  kuchi(nushi) {
    const c = this.c;
    if (!c) return 0;
    const h = this.koeIma.get(nushi);
    if (h) return yomuEnv(h.env, c.currentTime - h.t0 + 0.025);
    return 0;
  }
  get shabetteru() {
    return this.koeIma.size > 0;
  }

  // ── 歌 ──  shitaku: 復号がすみ、鳴らしはじめる直前に待つ仕事（動画を録りはじめる）
  async utau(f, u, {v = 1, shitaku} = {}) {
    if (!this.c) return null;
    const c = this.c;
    this.utaYame(0.15);
    const mk = (this._utaMatsu = {});
    let k;
    try {
      // 返事が無いまま、いつまでも「迎えています」で止まらないように見切る（取り寄せは続くので、次に頼まれたときは、すぐ始められる）
      k = await Promise.race([this._fukugou(f), new Promise((_, ng) => setTimeout(ng, UTA_MIKIRU))]);
    } catch (e) {
      return null;
    }
    if (!k || c !== this.c || this._utaMatsu !== mk) return null;
    if (shitaku) {
      await shitaku(k.b.duration);
      if (c !== this.c || this._utaMatsu !== mk) return null;
    }
    const s = c.createBufferSource(),
      g = c.createGain();
    s.buffer = k.b;
    g.gain.value = v;
    s.connect(g);
    g.connect(this.utaG);
    // 前置き: 柝を二つ、曲の拍の上に打ってから歌に入る（題を見せる間）
    const d = (60 / u.bpm) * (u.bpm > 118 ? 2 : 1),
      mae = clamp(d * 2 + 0.25, 1.35, 2.2),
      t0 = c.currentTime + mae,
      h0 = t0 + (u.haku ? u.haku[u.zero || 0] : 0);
    if (this.on) {
      let q = h0;
      while (q > t0 - 0.12) q -= d;
      this._bai = BAI.ki;
      this._ki(Math.max(c.currentTime + 0.02, q - d), 0.4);
      this._ki(q, 0.5);
    }
    s.start(t0);
    const h = (this.uta = {
      s,
      g,
      t0,
      u,
      sec: k.b.duration,
      env: u.kuchi ? {hz: u.kuchiHz || 30, a: [...u.kuchi].map(x => parseInt(x, 36) / 35)} : null,
    });
    s.onended = () => {
      if (this.uta === h) {
        this.uta = null;
        this.utaOwari && this.utaOwari();
      }
    };
    return h;
  }
  // 支度中（読み込み中）の歌を、始めさせない
  utaMatanai() {
    this._utaMatsu = null;
  }
  utaYame(sec = 0.5) {
    this._utaMatsu = null;
    const h = this.uta;
    if (!h) return;
    this.uta = null;
    const t = this.c.currentTime;
    h.g.gain.setTargetAtTime(0, t, sec / 3);
    try {
      h.s.stop(t + sec + 0.1);
    } catch (e) {}
  }
  // 歌の頭からの秒と拍。耳に届く時刻に合わせる
  get utaByou() {
    const h = this.uta;
    if (!h) return -1;
    const l = this.c.outputLatency || this.c.baseLatency || 0;
    return this.c.currentTime - h.t0 - Math.min(0.12, l);
  }
  // いまの拍（小数）。曲ごとの拍の時刻表から読む。0 が、歌い出しの小節の頭
  get haku() {
    const h = this.uta;
    if (!h) return -1;
    const t = this.utaByou,
      H = h.u.haku,
      z = h.u.zero || 0;
    if (!H) return (t * h.u.bpm) / 60;
    const n = H.length;
    let i = h.hi || 0;
    if (t < H[i]) i = 0;
    while (i < n - 2 && t >= H[i + 1]) i++;
    h.hi = i;
    return i - z + (t - H[i]) / (H[i + 1] - H[i]);
  }
  utaKuchi() {
    const h = this.uta;
    return h && h.env ? yomuEnv(h.env, this.utaByou + 0.02) : 0;
  }
  _sagaru(sec) {
    const g = this.utaG.gain,
      t = this.c.currentTime;
    g.cancelScheduledValues(t);
    g.setTargetAtTime(0.3, t, 0.08);
    g.setTargetAtTime(0.62, t + sec, 0.25);
  }

  yameru() {
    for (const n of [...this.koeIma.keys()]) this.damaru(n);
    this._matsu && this._matsu.clear();
    if (this.uta) {
      this.utaYame(0.05);
      this.utaOwari && this.utaOwari();
    }
  }

  // ── 録る ──  動画に音を入れるための口
  rokuon() {
    const c = this.c;
    if (!c || !c.createMediaStreamDestination) return null;
    if (!this.roku) {
      const d = c.createMediaStreamDestination();
      this.oyaG.connect(d);
      this.roku = {d, stream: d.stream};
    }
    return this.roku.stream;
  }
  rokuYame() {
    if (this.roku) {
      try {
        this.oyaG.disconnect(this.roku.d);
      } catch (e) {}
      this.roku = null;
    }
  }

  // ── 効果音 ──
  _ne(t, f, d, v, {to = 0, type = 'sine', a = 0.003, hib = 0} = {}) {
    const c = this.c,
      o = c.createOscillator(),
      g = c.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f, t);
    if (to) o.frequency.exponentialRampToValueAtTime(to, t + d);
    v *= this._bai || 1;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(v, t + a);
    g.gain.exponentialRampToValueAtTime(1e-4, t + a + d);
    o.connect(g);
    g.connect(this.kouG);
    if (hib) {
      const h = c.createGain();
      h.gain.value = hib;
      g.connect(h);
      h.connect(this.hibiki);
    }
    o.start(t);
    o.stop(t + a + d + 0.02);
  }
  _zatsu(t, d, f, q, v, {type = 'bandpass', to = 0, a = 0.002, hib = 0} = {}) {
    const c = this.c;
    if (!this.zb || this.zb.sampleRate !== c.sampleRate) {
      this.zb = c.createBuffer(1, c.sampleRate, c.sampleRate);
      const x = this.zb.getChannelData(0);
      for (let i = 0; i < x.length; i++) x[i] = Math.random() * 2 - 1;
    }
    const s = c.createBufferSource(),
      b = c.createBiquadFilter(),
      g = c.createGain();
    s.buffer = this.zb;
    s.loop = true;
    b.type = type;
    b.frequency.setValueAtTime(f, t);
    if (to) b.frequency.exponentialRampToValueAtTime(to, t + d);
    b.Q.value = q;
    v *= this._bai || 1;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(v, t + a);
    g.gain.exponentialRampToValueAtTime(1e-4, t + a + d);
    s.connect(b);
    b.connect(g);
    g.connect(this.kouG);
    if (hib) {
      const h = c.createGain();
      h.gain.value = hib;
      g.connect(h);
      h.connect(this.hibiki);
    }
    s.start(t, Math.random() * 0.8);
    s.stop(t + a + d + 0.02);
  }
  // 鐘のような一音（倍音をわずかに外す）
  _kane(t, f, d, v, hib = 0.5) {
    for (const [k, a, e] of [
      [1, 1, 1],
      [2.004, 0.42, 0.62],
      [3.01, 0.2, 0.4],
      [5.43, 0.13, 0.22],
    ])
      this._ne(t, f * k, d * e, v * a, {hib, a: 0.004});
  }
  _suzu(t, n, haba, v) {
    for (let i = 0; i < n; i++) {
      const f = 3100 + Math.random() * 3600,
        u = t + Math.random() * haba;
      this._ne(u, f, 0.1 + Math.random() * 0.22, v * (0.5 + Math.random() * 0.5), {hib: 0.35, a: 0.001});
      this._ne(u, f * 1.52, 0.06, v * 0.3, {a: 0.001});
    }
  }
  _tsuzumi(t, v) {
    this._ne(t, 300, 0.26, v, {to: 392, hib: 0.5});
    this._ne(t, 612, 0.1, v * 0.35, {to: 700});
    this._zatsu(t, 0.03, 1700, 1.2, v * 0.5);
  }

  narasu(id, k = 0) {
    if (!this.on || !this.c || this.c.state !== 'running') return;
    const t = this.c.currentTime + 0.005;
    this._bai = BAI[id] || 1;
    switch (id) {
      case 'osu':
        this._zatsu(t, 0.018, 2300, 2.2, 0.2);
        this._ne(t, 940, 0.035, 0.1, {to: 640});
        break;
      case 'erabu':
        this._kane(t, 1174.7, 0.3, 0.1, 0.4);
        this._zatsu(t, 0.012, 3200, 2, 0.12);
        break;
      case 'hiraku':
        this._zatsu(t, 0.16, 900, 0.8, 0.1, {to: 2600, a: 0.03});
        this._ne(t + 0.02, 587.3, 0.16, 0.06);
        break;
      case 'tojiru':
        this._zatsu(t, 0.12, 2200, 0.8, 0.07, {to: 800, a: 0.02});
        break;
      case 'suzu':
        this._suzu(t, 8, 0.22, 0.07);
        break;
      case 'ki':
        this._ki(t, 0.5);
        this._ki(t + 0.26, 0.62);
        break;
      // 現れる: 都節の音が昇り、鈴が降り、色づききったところで鼓がひとつ
      case 'arawareru':
        [293.7, 311.1, 392, 440, 466.2, 587.3].forEach((f, i) => this._kane(t + i * 0.125, f * 2, 0.85, 0.075 + i * 0.008, 0.8));
        this._zatsu(t, 1.1, 700, 0.7, 0.05, {to: 5200, a: 0.5, hib: 0.3});
        this._suzu(t + 0.75, 14, 0.65, 0.045);
        this._tsuzumi(t + 1.5, 0.34);
        break;
      case 'kaeru':
        [587.3, 466.2, 440, 392, 311.1].forEach((f, i) => this._kane(t + i * 0.1, f * 2, 0.6, 0.06, 0.9));
        this._zatsu(t, 0.9, 4200, 0.7, 0.045, {to: 600, a: 0.1, hib: 0.4});
        this._suzu(t + 0.1, 9, 0.8, 0.03);
        break;
      case 'fureru':
        this._kane(t, 1568, 0.28, 0.07, 0.5);
        this._suzu(t, 3, 0.06, 0.045);
        break;
      case 'ashi':
        this._ne(t, 460 + k * 70 + Math.random() * 30, 0.04, 0.1, {to: 280});
        this._zatsu(t, 0.02, 1500, 1, 0.07);
        break;
      case 'chaku':
        this._ne(t, 190, 0.13, 0.3, {to: 80});
        this._ne(t, 520, 0.06, 0.2, {to: 260});
        this._zatsu(t, 0.05, 900, 0.8, 0.2);
        break;
      case 'tsumamu':
        this._ne(t, 420, 0.09, 0.13, {to: 820});
        this._suzu(t + 0.03, 2, 0.05, 0.03);
        break;
      case 'fuda':
        this._zatsu(t, 0.07, 1500, 0.9, 0.16, {to: 3600});
        this._zatsu(t + 0.05, 0.05, 2600, 1.2, 0.08);
        break;
      // 水遁: 溜める・放つ・当たる
      case 'mizutame':
        this._zatsu(t, 1.0, 260, 1.4, 0.2, {to: 1300, a: 0.7, hib: 0.2});
        for (let i = 0; i < 9; i++) this._ne(t + 0.1 + i * 0.11, 420 + Math.random() * 500, 0.07, 0.05 + i * 0.006, {to: 1100 + Math.random() * 500});
        break;
      case 'mizuhanatsu':
        this._zatsu(t, 0.75, 1500, 0.5, 0.5, {to: 420, a: 0.03, hib: 0.25});
        this._zatsu(t, 0.6, 5200, 0.6, 0.16, {to: 2600, a: 0.04});
        this._ne(t, 150, 0.35, 0.3, {to: 62});
        break;
      case 'mizuataru':
        this._zatsu(t, 0.4, 700, 0.5, 0.65, {to: 200, hib: 0.3});
        this._zatsu(t + 0.03, 0.9, 3600, 0.6, 0.2, {to: 900, a: 0.02, hib: 0.3});
        this._ne(t, 120, 0.22, 0.5, {to: 46});
        for (let i = 0; i < 12; i++)
          this._ne(t + 0.35 + Math.random() * 0.8, 700 + Math.random() * 900, 0.045, 0.045, {to: 1500 + Math.random() * 700});
        break;
      // 火遁: 火がともる・放つ・当たる
      case 'hitame':
        this._zatsu(t, 0.3, 260, 0.8, 0.5, {to: 420, a: 0.03}); // 指の先に、ぼっと火がつく
        this._zatsu(t, 1.15, 200, 0.7, 0.5, {to: 700, a: 0.8, hib: 0.15});
        for (let i = 0; i < 14; i++)
          this._zatsu(t + 0.15 + i * 0.065 + Math.random() * 0.04, 0.012, 2200 + Math.random() * 2600, 3, 0.14 + i * 0.014);
        break;
      case 'hihanatsu':
        this._zatsu(t, 0.95, 300, 0.5, 0.7, {to: 950, a: 0.05, hib: 0.25});
        this._zatsu(t, 0.7, 1700, 0.6, 0.24, {to: 700, a: 0.03});
        this._ne(t, 110, 0.5, 0.34, {to: 48});
        this._zatsu(t, 1.7, 520, 0.5, 0.6, {to: 260, a: 0.55, hib: 0.2}); // 放っているあいだ、ごうごうと燃えつづける
        break;
      case 'hiataru':
        this._zatsu(t, 0.7, 420, 0.5, 0.75, {to: 110, hib: 0.35});
        this._ne(t, 96, 0.4, 0.55, {to: 36});
        for (let i = 0; i < 18; i++) this._zatsu(t + 0.2 + Math.random() * 1.1, 0.014, 1800 + Math.random() * 3200, 3, 0.2);
        break;
      // 地を打つ: ひと突きの重い音のあと、岩が順に上がり、石が落ちる
      case 'jiutsu':
        this._ne(t, 130, 0.5, 0.75, {to: 30});
        this._zatsu(t, 0.5, 240, 0.6, 0.85, {to: 70, hib: 0.35});
        for (let i = 0; i < 5; i++) this._zatsu(t + 0.03 + i * 0.035, 0.16, 520 - i * 50, 0.9, 0.34, {to: 160});
        for (let i = 0; i < 16; i++) this._zatsu(t + 0.5 + Math.random() * 0.8, 0.03, 500 + Math.random() * 1300, 1.6, 0.12);
        break;
      case 'sha':
        this._zatsu(t, 0.016, 3400, 1.1, 0.5);
        this._ne(t, 190, 0.03, 0.3, {to: 110});
        this._zatsu(t + 0.075, 0.03, 2100, 1, 0.42);
        this._ne(t + 0.075, 150, 0.04, 0.22, {to: 90});
        break;
      case 'rokuA':
        this._kane(t, 1318.5, 0.22, 0.11, 0.3);
        break;
      case 'rokuB':
        this._kane(t, 1318.5, 0.16, 0.1, 0.3);
        this._kane(t + 0.12, 987.8, 0.24, 0.1, 0.3);
        break;
      case 'dame':
        this._ne(t, 330, 0.1, 0.12, {to: 247});
        break;
    }
  }
  _ki(t, v) {
    this._ne(t, 1240, 0.055, v * 0.5, {hib: 0.6, a: 0.001});
    this._ne(t, 2630, 0.04, v * 0.32, {hib: 0.5, a: 0.001});
    this._zatsu(t, 0.014, 3300, 1.4, v * 0.6, {hib: 0.4});
  }
}

// 口の動きのもと: 1/60秒ごとの音量を、その声の大きいところを1として並べる
function hakaru(b) {
  const x = b.getChannelData(0),
    sr = b.sampleRate,
    st = Math.floor(sr / 60),
    n = Math.ceil(x.length / st),
    a = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    let s = 0;
    const e = Math.min(x.length, (i + 1) * st);
    for (let j = i * st; j < e; j += 2) s += x[j] * x[j];
    a[i] = Math.sqrt(s / (st / 2));
  }
  const so = Float32Array.from(a).sort(),
    ue = so[Math.floor(n * 0.94)] || 1;
  for (let i = 0; i < n; i++) a[i] = Math.pow(clamp((a[i] / ue - 0.1) / 0.9, 0, 1), 0.75) * 0.82;
  return {hz: 60, a};
}
function yomuEnv(e, t) {
  if (t < 0) return 0;
  const i = t * e.hz,
    k = Math.floor(i);
  if (k + 1 >= e.a.length) return 0;
  return e.a[k] + (e.a[k + 1] - e.a[k]) * (i - k);
}
