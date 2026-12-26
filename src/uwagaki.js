// 上書き — 吹き出しと名入れ。
// 画面の文字（DOM）ではなく場の絵として描く。こうすると写真にも動画にも同じものが入る。
import * as THREE from 'three';

const MINCHO = '"Shippori Mincho B1","Hiragino Mincho ProN","Yu Mincho",serif';
// 絵に描く字の書体を取り寄せる。[太さ, 文]… を渡す。みな届いていれば null、まだなら、届いたときに済む約束を返す。
// 書体は、字の区分けごとに分かれて届く。画面の文字とちがい、絵に描いた字は、あとから届いても描き直されない（写真にも動画にも、そのまま残る）。
// だから、御霊や歌を迎えるときに先に頼んでおき、それでも間に合わなければ、届いたときに描き直す。
// document.fonts.check には頼らない。Safari は、頼んだだけでまだ届いていない書体にも「ある」と答える（描いたとたんに取り寄せが始まるので、描き直しに気づけない）
const KITA = {500: new Set(), 700: new Set(), 800: new Set()}; // 届いたと分かっている字
export function moji(...l) {
  const F = document.fonts,
    mada = l.filter(([w, s]) => s && [...s].some(k => !KITA[w].has(k)));
  if (!F || !F.load || !mada.length) return null;
  return Promise.all(
    mada.map(([w, s]) =>
      F.load(`${w} 20px "Shippori Mincho B1"`, s).then(() => {
        for (const k of s) KITA[w].add(k);
      })
    )
  ).catch(() => {});
}

// 折り返し: 読点や文の切れ目を優先し、語の途中では折らず、行の長さをそろえる
const ATAMA = '、。，．？！?!…‥）」』】〉》”’ー〜～♪ぁぃぅぇぉっゃゅょァィゥェォッャュョ)';
const SEG = typeof Intl !== 'undefined' && Intl.Segmenter ? new Intl.Segmenter('ja', {granularity: 'word'}) : null;
const HIRA = /^[ぁ-んー]+$/;
const TSUNAGI = /薬売り|お机|ウケる|片づいて|売りの/g; // 語の途中で切られやすいものは、先にまとめる
function wakeru(s) {
  const o = [];
  let i = 0;
  const g = x => (SEG ? [...SEG.segment(x)].map(y => y.segment) : [...x]);
  for (const m of s.matchAll(TSUNAGI)) {
    o.push(...g(s.slice(i, m.index)), m[0]);
    i = m.index + m[0].length;
  }
  o.push(...g(s.slice(i)));
  return o.filter(Boolean);
}
function katamari(s) {
  // 文節に近いかたまりに分ける
  const t = wakeru(s),
    o = [];
  let mae = ''; // ひとつ前の語（「お机」の「お」や、頭の「……」は次へつなぐ）
  for (const w of t) {
    const z = o[o.length - 1],
      tsugi = z !== undefined && (/^[…—─]+$/.test(z) || mae === 'お' || mae === 'ご');
    if (tsugi) o[o.length - 1] += w;
    else if (/^[…]/.test(w) && (!z || /[。？！?!　 ]$/.test(z))) o.push(w);
    else if (z && (ATAMA.includes(w[0]) || w === '　' || w === ' ' || (!/[、。？！?!…　 ]$/.test(z) && HIRA.test(w)))) o[o.length - 1] += w;
    else o.push(w);
    mae = w;
  }
  return o;
}
export function oru(x, s, max) {
  const hiku = l => x.measureText(l.replace(/[　 ]+$/, '')).width,
    out = [];
  for (const dan of s.split('\n')) {
    let t = katamari(dan);
    t = t.flatMap(w => (hiku(w) > max ? [...w] : [w]));
    const n = t.length;
    if (hiku(dan) <= max) {
      out.push(dan);
      continue;
    }
    const best = new Array(n + 1).fill(Infinity),
      to = new Array(n + 1).fill(n);
    best[n] = 0;
    const gyou = Math.ceil(hiku(dan) / max),
      heikin = hiku(dan) / gyou;
    for (let i = n - 1; i >= 0; i--) {
      let l = '';
      for (let j = i; j < n; j++) {
        l += t[j];
        const w = hiku(l);
        if (w > max) break;
        if (j + 1 < n && ATAMA.includes(t[j + 1][0]) && t[j + 1][0] !== '…') continue;
        const kire = j + 1 === n ? 0 : /[。？！?!…　] ?$/.test(l) ? -0.35 : /、$/.test(l) ? -0.22 : 0.1;
        const d = (w - heikin) / max;
        const c = best[j + 1] + d * d * 2 + 1 + kire + (j + 1 === n && [...l].length < 3 ? 2 : 0);
        if (c < best[i]) {
          best[i] = c;
          to[i] = j + 1;
        }
      }
    }
    for (let i = 0; i < n; i = to[i])
      out.push(
        t
          .slice(i, to[i])
          .join('')
          .replace(/^[　 ]+|[　 ]+$/g, '')
      );
  }
  return out;
}

// 縦書きの一行。字ごとに置き、長音や括弧は寝かせ、句読点と小さい仮名は右上へ寄せる。欧文はまとめて寝かせる
const NEKASU = 'ー〜～—―–…「」『』（）()〈〉《》【】',
  CHIISAI = 'ぁぃぅぇぉっゃゅょゎァィゥェォッャュョヮ';
const jiKiru = s => s.match(/[A-Za-z][A-Za-z ',.\-]*[A-Za-z]|./gu) || [];
const jiTake = (x, k, f) => (k === '　' || k === ' ' ? f * 0.5 : k.length > 1 ? x.measureText(k).width + f * 0.12 : f * 1.13);
export const tateTake = (x, s, f) => jiKiru(s).reduce((a, k) => a + jiTake(x, k, f), 0);
export function tateGaki(x, s, cx, ue, f) {
  x.textAlign = 'center';
  x.textBaseline = 'middle';
  let y = ue;
  for (const k of jiKiru(s)) {
    const h = jiTake(x, k, f),
      c = y + h / 2;
    y += h;
    if (k === '　' || k === ' ') continue;
    if (k.length > 1 || NEKASU.includes(k)) {
      x.save();
      x.translate(cx, c);
      x.rotate(Math.PI / 2);
      x.fillText(k, 0, k.length > 1 ? -f * 0.04 : 0);
      x.restore();
    } else if ('、。，．'.includes(k)) x.fillText(k, cx + f * 0.58, c - f * 0.56);
    else if (CHIISAI.includes(k)) x.fillText(k, cx + f * 0.09, c - f * 0.08);
    else x.fillText(k, cx, c);
  }
  return y - ue;
}
// 仮名ばかりの長い文節が、一列に収まらないとき。語の切れ目でも折る（助詞は、前の語に付けておく）
const komaka = w =>
  wakeru(w).reduce((o, k) => {
    if (o.length && (ATAMA.includes(k[0]) || (k.length === 1 && HIRA.test(k)))) o[o.length - 1] += k;
    else o.push(k);
    return o;
  }, []);
// 詞の一行を、縦の一〜三列に分ける。もとの空き（　）を優先し、長さをそろえる
function tateOru(x, s, f, max) {
  if (tateTake(x, s, f) <= max) return [s];
  const t = s
      .split(/(?<=　)/)
      .flatMap(w => (tateTake(x, w, f) > max * 0.8 ? katamari(w) : [w]))
      .flatMap(w => (tateTake(x, w, f) > max ? komaka(w) : [w])),
    n = t.length,
    zen = tateTake(x, s, f),
    retsu = Math.min(3, Math.ceil(zen / max)),
    heikin = zen / retsu;
  const best = new Array(n + 1).fill(Infinity),
    to = new Array(n + 1).fill(n);
  best[n] = 0;
  for (let i = n - 1; i >= 0; i--) {
    let l = '';
    for (let j = i; j < n; j++) {
      l += t[j];
      const w = tateTake(x, l, f);
      if (w > max && j > i) break;
      const d = (w - heikin) / max,
        c = best[j + 1] + d * d * 3 + 1 + (j + 1 === n || /　$/.test(l) ? 0 : 0.25);
      if (c < best[i]) {
        best[i] = c;
        to[i] = j + 1;
      }
    }
  }
  const o = [];
  for (let i = 0; i < n; i = to[i])
    o.push(
      t
        .slice(i, to[i])
        .join('')
        .replace(/^　+|　+$/g, '')
    );
  return o;
}

class Ita {
  constructor(scene) {
    this.cv = document.createElement('canvas');
    this.x = this.cv.getContext('2d');
    this.tex = new THREE.CanvasTexture(this.cv);
    this.tex.colorSpace = THREE.NoColorSpace;
    this.tex.minFilter = THREE.LinearFilter;
    this.tex.generateMipmaps = false;
    this.tex.premultiplyAlpha = true;
    // 画布の色をそのまま出す（色の変換を通さない）
    this.m = new THREE.Mesh(
      new THREE.PlaneGeometry(1, 1),
      new THREE.ShaderMaterial({
        transparent: true,
        depthTest: false,
        depthWrite: false,
        toneMapped: false,
        blending: THREE.CustomBlending,
        blendSrc: THREE.OneFactor,
        blendDst: THREE.OneMinusSrcAlphaFactor,
        uniforms: {t: {value: this.tex}, a: {value: 0}},
        vertexShader: 'varying vec2 v; void main(){ v = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
        fragmentShader: 'varying vec2 v; uniform sampler2D t; uniform float a; void main(){ gl_FragColor = texture2D(t, v) * a; }',
      })
    );
    this.m.visible = false;
    scene.add(this.m);
    this.w = this.h = 1;
  }
  size(w, h, k) {
    const W = Math.ceil(w * k),
      H = Math.ceil(h * k);
    if (this.cv.width !== W || this.cv.height !== H) {
      this.cv.width = W;
      this.cv.height = H;
      this.tex.dispose();
    } else this.x.clearRect(0, 0, W, H);
    this.x.setTransform(k, 0, 0, k, 0, 0);
    this.w = w;
    this.h = h;
  }
  oku(cx, cy, s = 1) {
    this.m.position.set(cx, cy, 0);
    this.m.scale.set(this.w * s, this.h * s, 1);
  }
}

// 吹き出しの尾
const OGEO = new THREE.BufferGeometry();
OGEO.setAttribute('position', new THREE.Float32BufferAttribute([-7, 0.4, 0, 0, -9, 0, 7, 0.4, 0], 3));
const OZAI = () =>
  new THREE.ShaderMaterial({
    transparent: true,
    depthTest: false,
    depthWrite: false,
    toneMapped: false,
    side: THREE.DoubleSide,
    blending: THREE.CustomBlending,
    blendSrc: THREE.OneFactor,
    blendDst: THREE.OneMinusSrcAlphaFactor,
    uniforms: {a: {value: 0}},
    vertexShader: 'void main(){ gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: 'uniform float a; void main(){ gl_FragColor = vec4(.0894, .0820, .1416, .95) * a; }',
  });

const KADO = 57; // 画面の角の丸いボタンまでの幅（すき間も入れて）
export class Uwagaki {
  constructor() {
    this.scene = new THREE.Scene();
    this.cam = new THREE.OrthographicCamera(0, 1, 1, 0, -1, 1);
    this.fuki = new Map(); // 持ち主 → 吹き出し
    this.ue = 58; // 画面の上の帯（丸いボタンとお知らせ）の下
    this.ueS = 10; // 帯の中でも、ボタンにもお知らせにも掛からない所の上の端
    this.aki = false; // お知らせが出ていない
    this.shita = 128;
    this.haba = 0; // 上の一行・下の操作帯・右の板に掛からない範囲（CSS px）
    this.ita = 0; // 下から出ている板の、上の端（出ていなければ 0）
    this.shiI = [new Ita(this.scene), new Ita(this.scene)];
    this.shiN = 0;
    for (const i of this.shiI) {
      i.a = 0;
      i.t = 9;
      i.ari = false;
    } // 歌の詞
    this.k = 3;
  }
  resize(w, h) {
    const kawaru = w !== this.w || h !== this.h;
    this.w = w;
    this.h = h;
    this.cam.right = w;
    this.cam.top = h;
    this.cam.updateProjectionMatrix();
    if (!kawaru) return;
    // 出ている詞と吹き出しは、いまの縦横で組み直す（縦のまま横に倒すと、長い一行が画面の下へはみ出して、写真でも欠ける）
    for (const i of this.shiI)
      if (i.ari || i.a > 0.01) {
        this.shiKaku(i, i.s, i.dai);
        i.kimeru = true;
      }
    for (const f of this.fuki.values())
      if (f.dasu || f.a > 0.01) {
        this.fukiKaku(f);
        f.haji = true; // 置き場は、滑らせずに決め直す
      }
    if (this.shiruI && this.shiruI.m.visible) this.shirushi(this.shiruI.na);
  }

  // 吹き出しを出す。owner ごとに1つ
  iu(owner, na, s, sec) {
    let f = this.fuki.get(owner);
    if (!f) {
      f = {ita: new Ita(this.scene), o: new THREE.Mesh(OGEO, OZAI()), a: 0};
      f.o.visible = false;
      f.o.renderOrder = 1;
      this.scene.add(f.o);
      this.fuki.set(owner, f);
    }
    f.s = s;
    this.fukiKaku(f);
    f.nokori = sec;
    f.dasu = true;
    f.t = 0;
    f.haji = f.a < 0.05;
    const mada = moji([700, s]);
    if (mada) mada.then(() => f.s === s && this.fuki.get(owner) === f && this.fukiKaku(f));
  }
  fukiKaku(f) {
    const s = f.s,
      x = f.ita.x,
      max = Math.min(236, this.w * 0.62),
      fs = 14,
      lh = 23,
      px = 15,
      py = 11;
    x.setTransform(1, 0, 0, 1, 0, 0);
    x.font = `700 ${fs}px ${MINCHO}`;
    const g = oru(x, s, max);
    let w = 0;
    for (const l of g) w = Math.max(w, x.measureText(l).width);
    const kage = 18,
      W = Math.ceil(w) + px * 2,
      H = g.length * lh + py * 2 - 3;
    f.ita.size(W + kage * 2, H + kage * 2, this.k);
    // 羽二重の小: 縁なし・影で浮かす・尾は面と同じ色
    x.save();
    x.shadowColor = 'rgba(0,0,0,.5)';
    x.shadowBlur = 14 * this.k;
    x.shadowOffsetY = 5 * this.k;
    x.fillStyle = 'rgba(24,22,38,.95)';
    const X = kage,
      Yy = kage;
    x.beginPath();
    const r = 10;
    x.moveTo(X + r, Yy);
    x.arcTo(X + W, Yy, X + W, Yy + H, r);
    x.arcTo(X + W, Yy + H, X, Yy + H, r);
    x.arcTo(X, Yy + H, X, Yy, r);
    x.arcTo(X, Yy, X + W, Yy, r);
    x.closePath();
    x.fill();
    x.restore();
    x.fillStyle = '#E8E4D8';
    x.font = `700 ${fs}px ${MINCHO}`;
    x.textBaseline = 'middle';
    g.forEach((l, i) => x.fillText(l, X + px, Yy + py + lh * (i + 0.5) - 1));
    f.ita.tex.needsUpdate = true;
    f.bw = W;
    f.bh = H;
  }
  // sugu なら、その場で消す（御霊が場から外れると、毎コマの寄せが来なくなるため）
  damaru(owner, sugu) {
    const f = this.fuki.get(owner);
    if (!f) return;
    f.dasu = false;
    if (sugu) {
      f.a = 0;
      f.ita.m.visible = f.o.visible = false;
    }
  }
  // 置き場は三通り（画面の座標・CSS px・上が 0）。ふだんは頭の上(U)。上が詰まって顔に掛かるときは、
  // 横に広い画面なら顔の右(M)か左(H)へ、縦長の画面なら足もとの下(S)へ回す
  yoseru(owner, sx, sy, dt, mieru = true, ashi = sy + 200) {
    const f = this.fuki.get(owner);
    if (!f) return;
    f.t += dt;
    if (f.dasu && (f.nokori -= dt) <= 0) f.dasu = false;
    const m = f.ita.m,
      hw = f.bw / 2,
      hh = f.bh / 2,
      W = this.haba || this.w,
      naka = (v, a, b) => Math.min(b, Math.max(a, v)),
      // 画面の上の帯も、お知らせが出ていなければ使う。角の丸いボタンに掛かるぶんは、内側へ寄せる
      obi = this.aki && f.bw <= this.w - KADO * 2,
      ue = obi ? this.ueS : this.ue,
      cx0 = naka(sx, hw + 10, W - hw - 10),
      cx = obi ? cx0 + (naka(cx0, KADO + hw, this.w - KADO - hw) - cx0) * naka((this.ue - sy + 13 + f.bh) / 14, 0, 1) : cx0,
      so = this.ita ? this.ita - 6 : this.h - this.shita,
      tate = Math.max(40, ashi - sy),
      kao = [tate * 0.36 + 14, tate * 0.28 + 8], // 顔の真ん中から、横に置く吹き出しの端まで（ふだん・詰まっているとき）
      kM = Math.max(kao[1], Math.min(kao[0], W - 10 - f.bw - sx)),
      kH = Math.max(kao[1], Math.min(kao[0], sx - f.bw - 10)),
      ky = sy + tate * 0.24;
    let k = 'U';
    if (sy - 13 - f.bh < ue + (f.k && f.k !== 'U' ? 16 : 0)) {
      const mi = sx + kM + f.bw < W - 9,
        hi = sx - kH - f.bw > 9;
      // 右と左のどちらにも置けるなら、隣の御霊の顔に掛からないほうへ（同じくらいなら、いまの側のまま）
      const kasa = a => this.kasanari(a, ky - hh, a + f.bw, ky + hh, sx),
        m = kasa(sx + kM),
        h = kasa(sx - kH - f.bw),
        hidari = !mi || (hi && (f.k === 'H' ? !(m < h * 0.6) : h < m * 0.6));
      k = W > this.h && (mi || hi) ? (hidari ? 'H' : 'M') : 'S';
      // 三人の真ん中のように、横に置くと隣の頭に掛かるとき（足もとなら、置く所が無いとき）は、自分の髪や耳に少し重ねても、上に出す
      const warui = k === 'S' ? ashi + 15 + f.bh > so + f.bh * 0.45 : (hidari ? h : m) > f.bw * f.bh * 0.05;
      if (warui && ue - (sy - 13 - f.bh) < tate * (f.k === 'U' ? 0.2 : 0.16)) k = 'U';
    }
    // 頭の上と足もとの入れ替えは、顔の前を横切らないよう、いったん消えてから。足もとにも置けないとき（板に押されて体に掛かる）は出さない
    if (f.a < 0.05) f.haji = true;
    const watari = !f.haji && f.k && (k === 'S') !== (f.k === 'S'),
      semai = k === 'S' && ashi + 15 + f.bh > so + f.bh * 0.45;
    f.a += ((f.dasu && mieru && !watari && !semai ? 1 : 0) - f.a) * (1 - Math.exp(-dt * 14));
    m.visible = f.o.visible = f.a > 0.01;
    if (!m.visible) return;
    if (watari) k = f.k;
    if (f.haji || !f.k) {
      f.k = k;
      f.mt = 1;
      f.haji = false;
    } else if (k !== f.k) {
      f.moto = [f.x - sx, f.y - sy];
      f.k = k;
      f.mt = 0;
    }
    f.mt = Math.min(1, f.mt + dt / 0.24);
    const yoko = k === 'M' ? 1 : k === 'H' ? -1 : 0;
    let x = yoko ? sx + yoko * ((yoko > 0 ? kM : kH) + hw) : cx,
      y = k === 'U' ? Math.max(sy - 13 - hh, ue + hh) : naka(yoko ? ky : ashi + 15 + hh, ue + hh, so - hh);
    if (f.mt < 1) {
      const q = f.mt * f.mt * (3 - 2 * f.mt);
      x = (sx + f.moto[0]) * (1 - q) + x * q;
      y = (sy + f.moto[1]) * (1 - q) + y * q;
    }
    f.x = x;
    f.y = y;
    const e = 1 - Math.pow(1 - Math.min(1, f.t / 0.2), 3),
      oki = (1 - e) * 8,
      s = 0.96 + 0.04 * e;
    f.ita.oku(x, this.h - (y + oki), s);
    m.material.uniforms.a.value = f.a;
    const ox = yoko ? x - yoko * hw * s : naka(sx, x - hw + 20, x + hw - 20),
      oy = yoko ? naka(ky, y - hh + 17, y + hh - 17) : y + (k === 'U' ? hh : -hh) * s;
    f.o.position.set(ox, this.h - (oy + oki), 0);
    f.o.rotation.z = k === 'U' ? 0 : k === 'S' ? Math.PI : (-yoko * Math.PI) / 2;
    f.o.scale.setScalar(s);
    f.o.material.uniforms.a.value = f.a * f.mt ** 3;
  }
  // 詞 — 歌のあいだ、右の上に縦で一行ずつ。dai を渡すと曲の題（題の左に小さく出どころ）
  shi(s, dai) {
    const mae = this.shiI[this.shiN];
    if (!s) {
      mae.ari = false;
      return;
    }
    this.shiN ^= 1;
    mae.ari = false;
    const i = this.shiI[this.shiN];
    i.s = s;
    i.dai = dai;
    this.shiKaku(i, s, dai);
    i.ari = true;
    i.t = 0;
    this.gawa(i, mae.hidari);
    const mada = moji([dai ? 800 : 700, s], [700, dai]);
    if (mada) mada.then(() => i.s === s && this.shiKaku(i, s, dai));
  }
  // 詞を、右と左のうち、頭に掛からないほうへ置く（行が替わるときと、画面の縦横が替わったときだけ決める。同じなら前の側のまま）
  gawa(i, maeH) {
    const W = i.bw,
      H = i.bh,
      L = this.haba || this.w,
      y0 = this.ue + 6,
      xr = Math.min(L - 14, this.migi || L),
      r = this.kasanari(xr - W, y0, xr, y0 + H),
      h = this.kasanari(14, y0, 14 + W, y0 + H);
    i.kimeru = false;
    i.hidari = i.dai ? false : this.w > this.h ? h < r * 0.35 && r > W * H * 0.12 : maeH ? !(r < h * 0.6) && h <= r + 1 : h < r * 0.6;
  }
  shiKaku(i, s, dai) {
    const x = i.x,
      f = dai ? 23 : 19,
      F = `${dai ? 800 : 700} ${f}px ${MINCHO}`;
    x.setTransform(1, 0, 0, 1, 0, 0);
    x.font = F;
    const max = Math.min(300, (this.h || 800) * (this.w > this.h ? 0.56 : 0.335)),
      g = tateOru(x, s, f, max),
      ko = f * 1.62,
      dan = f * 0.85,
      kage = 16;
    let H = 0;
    g.forEach((l, k) => {
      H = Math.max(H, tateTake(x, l, f) + dan * k);
    });
    let W = f * 1.3 + ko * (g.length - 1);
    const ff = 13;
    if (dai) {
      W += ff * 2.1;
      x.font = `700 ${ff}px ${MINCHO}`;
      H = Math.max(H, tateTake(x, dai, ff) + f * 1.4);
      x.font = F;
    }
    i.size(W + kage * 2, H + kage * 2, this.k);
    // 地に、薄い墨のにじみを敷く。白い机や明るい空の前でも読めるように
    x.save();
    x.shadowColor = 'rgba(12,10,24,.62)';
    x.shadowBlur = 13 * this.k;
    x.shadowOffsetX = (W + kage * 2) * this.k; // 影だけを使う（形そのものは画布の外に置く）
    x.fillStyle = '#0c0a18';
    g.forEach((l, n) => x.fillRect(kage + W - f * 1.2 - ko * n - (W + kage * 2), kage + dan * n + 2, f * 1.1, tateTake(x, l, f) - 4));
    if (dai) x.fillRect(kage + 1 - (W + kage * 2), kage + f * 1.4, ff * 1.1, tateTake(x, dai, ff) * 0.62);
    x.restore();
    x.save();
    x.shadowColor = 'rgba(8,6,16,.92)';
    x.shadowBlur = 9 * this.k;
    x.fillStyle = dai ? '#F0CE7E' : '#E8E4D8';
    const X = kage + W - f * 0.65;
    for (let k = 0; k < 2; k++) {
      x.font = F;
      x.fillStyle = dai ? '#F0CE7E' : '#E8E4D8';
      g.forEach((l, n) => tateGaki(x, l, X - ko * n, kage + dan * n, f));
      if (dai) {
        x.font = `700 ${ff}px ${MINCHO}`;
        x.fillStyle = '#E8E4D8';
        tateGaki(x, dai, kage + ff * 0.65, kage + f * 1.4, ff);
      }
    } // 影を二度重ねて、明るい映像の上でも読めるように
    x.restore();
    i.tex.needsUpdate = true;
    i.bw = W;
    i.bh = H;
  }
  // 四角（画面の px）と、御霊の頭とが重なる広さ。jibun: 数えない頭の横の位置
  kasanari(x0, y0, x1, y1, jibun = -1e9) {
    return (this.atama || []).reduce(
      (n, [hx, hy, hr]) =>
        Math.abs(hx - jibun) < hr * 0.7
          ? n
          : n + Math.max(0, Math.min(x1, hx + hr) - Math.max(x0, hx - hr)) * Math.max(0, Math.min(y1, hy + hr) - Math.max(y0, hy - hr)),
      0
    );
  }
  // 写真を 3:4 に切るとき、詞が切り口で欠けないよう、切り口の内側（上の端が ue）へ寄せる。返すのは、もとへ戻す関数。詞が無ければ null
  shiYose(ue) {
    const mieru = this.shiI.filter(i => i.m.visible && i.m.material.uniforms.a.value > 0.05);
    if (!mieru.length) return null;
    const mae = mieru.map(i => i.m.position.clone());
    for (const i of mieru) {
      const kasa = x => this.kasanari(x, ue + 14, x + i.bw, ue + 14 + i.bh),
        m = kasa(this.w - 14 - i.bw),
        h = kasa(14);
      i.oku((i.hidari ? m < h * 0.6 : !(h < m * 0.6)) ? this.w - 14 - i.bw / 2 : 14 + i.bw / 2, this.h - (ue + 14 + i.bh / 2));
    }
    return () => mieru.forEach((i, n) => i.m.position.copy(mae[n]));
  }
  shiUpdate(dt, migi) {
    this.migi = migi;
    for (const i of this.shiI) {
      if (i.kimeru) this.gawa(i, i.hidari);
      i.t += dt;
      i.a += ((i.ari && i.t > 0.13 ? 1 : 0) - i.a) * (1 - Math.exp(-dt * (i.ari ? 10 : 24)));
      i.m.visible = i.a > 0.01;
      if (!i.m.visible) continue;
      const W = this.haba || this.w,
        e = 1 - Math.pow(1 - Math.min(1, i.t / 0.5), 3);
      i.oku(i.hidari ? 14 + i.bw / 2 : Math.min(W - 14, migi) - i.bw / 2, this.h - (this.ue + 6 + i.bh / 2 + (1 - e) * 9));
      i.m.material.uniforms.a.value = i.a;
    }
  }
  sutete(owner) {
    const f = this.fuki.get(owner);
    if (f) {
      f.ita.m.removeFromParent();
      f.ita.tex.dispose();
      f.ita.m.geometry.dispose();
      f.ita.m.material.dispose();
      f.o.removeFromParent();
      f.o.material.dispose();
      this.fuki.delete(owner);
    }
  }

  // 動画に添える印。録っているあいだだけ、左下に置く（写真の名入れと同じ札）。
  // 右下には、録りながら使う「しぐさ・歌」の釦がある。左下の「御霊」「写真」は、録っているあいだは隠れている。namae が空なら消す
  shirushi(namae) {
    if (!namae) {
      if (this.shiruI) this.shiruI.m.visible = false;
      return;
    }
    const i = (this.shiruI = this.shiruI || new Ita(this.scene)),
      s = fudaSun(namae, 1),
      k = 12,
      kaku = () => {
        i.x.setTransform(1, 0, 0, 1, 0, 0);
        i.size(s.W + k * 2, s.H + k * 2, this.k);
        fudaEgaku(i.x, namae, k, k, 1);
        i.tex.needsUpdate = true;
      };
    i.na = namae;
    kaku();
    i.oku(13 + s.W / 2, 13 + s.H / 2);
    i.m.material.uniforms.a.value = 1;
    i.m.visible = true;
    const mada = fudaMoji(namae);
    if (mada) mada.then(() => i.na === namae && kaku());
  }

  egaku(r) {
    let any = this.shiI.some(i => i.m.visible) || !!(this.shiruI && this.shiruI.m.visible);
    for (const f of this.fuki.values()) any = any || f.ita.m.visible;
    if (any) r.render(this.scene, this.cam);
  }
}

// 名入れの札。紺地に金の縦書きで、右から御霊の名・作品の名・よりしろ。地があるので、明るい机の上でも読める
// 作品の名と「二次創作」は、写しがひとりで出回ったときに、出どころが分かるように入れる（公式の絵と取り違えられないためにも）
const INSHI = ['月蝕綺譚', '二次創作', 'よりしろ'];
export const fudaMoji = namae => moji([800, namae.join('')], [700, INSHI.join('')]);
const fudaSun = (namae, u) => {
  const f = 15.5 * u,
    st = f * 1.14,
    dan = f * 1.5,
    g = 10 * u,
    gt = g * 1.24,
    gd = g * 1.42,
    px = 9 * u,
    py = 10 * u;
  return {
    f,
    st,
    dan,
    g,
    gt,
    gd,
    px,
    py,
    H: Math.max(0, ...namae.map(n => [...n].length * st), 4 * gt) + py * 2,
    W: dan * namae.length + gd * INSHI.length + px * 2 - (gd - g) * 0.6,
  };
};
// 写真への名入れ（2D の画布に描く）。右下に置く
export function naire(c, namae, {u = c.width / 390} = {}) {
  const s = fudaSun(namae, u);
  fudaEgaku(c.getContext('2d'), namae, c.width - 13 * u - s.W, c.height - 13 * u - s.H, u);
}
function fudaEgaku(x, namae, X, Y, u) {
  const {f, st, dan, g, gt, gd, px, py, H, W} = fudaSun(namae, u),
    r = 3 * u,
    k = (a, w, h, R) => {
      x.beginPath();
      x.roundRect ? x.roundRect(X + a, Y + a, w, h, R) : x.rect(X + a, Y + a, w, h);
    };
  x.save();
  x.shadowColor = 'rgba(8,6,16,.45)';
  x.shadowBlur = 9 * u;
  x.shadowOffsetY = 2.5 * u;
  const n = x.createLinearGradient(0, Y, 0, Y + H);
  n.addColorStop(0, '#26223A');
  n.addColorStop(1, '#161320');
  x.fillStyle = n;
  k(0, W, H, r);
  x.fill();
  x.shadowColor = 'transparent';
  x.lineWidth = 0.8 * u;
  x.strokeStyle = 'rgba(217,169,76,.85)';
  k(2.6 * u, W - 5.2 * u, H - 5.2 * u, r * 0.6);
  x.stroke();
  x.textAlign = 'center';
  x.textBaseline = 'middle';
  const tate = (s, cx, F, w, iro, t) => {
    x.font = `${w} ${F}px ${MINCHO}`;
    x.fillStyle = iro;
    [...s].forEach((m, i) => {
      const y = Y + py + t * (i + 0.5);
      if ('ー〜—'.includes(m)) {
        x.save();
        x.translate(cx, y);
        x.rotate(Math.PI / 2);
        x.fillText(m, 0, 0);
        x.restore();
      } else x.fillText(m, cx, y);
    });
  };
  namae.forEach((m, i) => tate(m, X + W - px - dan * (i + 0.5), f, 800, '#F0CE7E', st));
  INSHI.forEach((m, i) => tate(m, X + W - px - dan * namae.length - gd * (i + 0.5), g, 700, i === 1 ? '#9D93B5' : '#D8D2E0', gt));
  x.restore();
}
