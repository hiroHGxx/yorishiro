// 写し — 写真と動画。撮って、見せて、残すところまで
import {naire, fudaMoji} from './uwagaki.js';
import {ato, mb} from './ashiato.js';

const jpg = (c, q = 0.93) => new Promise((ok, ng) => c.toBlob(b => (b ? ok(b) : ng(new Error('toBlob'))), 'image/jpeg', q));
const toki = () => {
  const d = new Date(),
    z = n => String(n).padStart(2, '0');
  return `${d.getFullYear()}${z(d.getMonth() + 1)}${z(d.getDate())}-${z(d.getHours())}${z(d.getMinutes())}${z(d.getSeconds())}`;
};
const gafu = (w, h) => Object.assign(document.createElement('canvas'), {width: w, height: h});
// 使い終わった画布は、縮めて手放す（iPhone の Safari は、画布に使える広さの合計に上限がある）
export const gafuSute = c => {
  if (c) c.width = c.height = 0;
};

// 写真。場をもう一度、画面より細かく描いて焼く。shita: 切り落とす下の割合（部屋の絵の外）／haba: 左から何 px までを残すか（右の板に隠れている所は写さない）／
// hito: 御霊が写っている上と下（画面の px）
export function shashin(ba, {shita = 0, haba = 0, hito = null} = {}) {
  const k = Math.min(3, 2600 / Math.max(ba.w, ba.h));
  // 焼いた一枚の、上から y・幅 w・高さ h のところだけを残す
  const kiru = (c, y, h, w = c.width) => {
    const d = gafu(w, h);
    try {
      d.getContext('2d').drawImage(c, 0, -y);
    } finally {
      gafuSute(c);
    }
    return d;
  };
  const yaku = () => ba.yaku(Math.round(ba.w * k), Math.round(ba.h * k));
  let c = yaku();
  const u = c.width / ba.w;
  if (shita > 0.004 || haba) c = kiru(c, 0, Math.round(c.height * (1 - shita)), haba ? Math.round(haba * u) : c.width);
  ato(`写真 ${c.width}x${c.height}`);
  const s = {c, u, na: `yorishiro-${toki()}.jpg`, hito, c34: null};
  // 歌の詞が出ているときは、3:4 の切り口の内側へ詞を寄せたものも焼いておく（あとから切ると、詞が途中で欠ける）
  if (kireru(s)) {
    const [y, h] = kiriDoko(s),
      modosu = ba.uwa.shiYose(y / s.u);
    if (modosu)
      try {
        s.c34 = kiru(yaku(), y, h);
      } finally {
        modosu();
      }
  }
  return s;
}
export const shashinSute = s => {
  gafuSute(s.c);
  gafuSute(s.c34);
};
// 3:4 に切れるのは、それより縦に長いときだけ
export const kireru = s => s.c.height / s.c.width > 1.42;
// どこで切るか。御霊の頭の上から足もとまでを、まん中に。入りきらないときは頭のほうを残す
function kiriDoko(s) {
  const h = Math.round((s.c.width * 4) / 3),
    [ue, shita] = (s.hito || [s.c.height * 0.3, s.c.height * 0.7].map(v => v / s.u)).map(v => v * s.u);
  const y = shita - ue > h * 0.92 ? ue - h * 0.04 : (ue + shita) / 2 - h * 0.49;
  return [Math.round(Math.min(s.c.height - h, Math.max(0, y))), h];
}
export async function shiageru(s, {namae = null, kiri = false} = {}) {
  let c = s.c;
  if (kiri || namae) {
    const [y, h] = kiri ? kiriDoko(s) : [0, s.c.height];
    c = gafu(s.c.width, h);
    if (kiri && s.c34) c.getContext('2d').drawImage(s.c34, 0, 0);
    else c.getContext('2d').drawImage(s.c, 0, -y);
    if (namae) {
      await Promise.race([fudaMoji(namae), new Promise(ok => setTimeout(ok, 1500))]); // 名札の書体がまだなら、少しだけ待つ
      naire(c, namae, {u: s.u});
    }
  }
  try {
    return new File([await jpg(c)], s.na, {type: 'image/jpeg'});
  } finally {
    if (c !== s.c) gafuSute(c);
  }
}

// 動画。描いている面と、鳴っている音をそのまま録る
const KATA = [
  'video/mp4;codecs=avc1.640028,mp4a.40.2',
  'video/mp4;codecs=avc1.42E01E,mp4a.40.2',
  'video/mp4',
  'video/webm;codecs=vp9,opus',
  'video/webm;codecs=vp8,opus',
  'video/webm',
];
export class Rokuga {
  static get kata() {
    if (typeof MediaRecorder === 'undefined' || !HTMLCanvasElement.prototype.captureStream) return null;
    return (
      KATA.find(k => {
        try {
          return MediaRecorder.isTypeSupported(k);
        } catch (e) {
          return false;
        }
      }) || null
    );
  }
  constructor() {
    this.ima = null; // いま録っている一本
    this.shiageA = false; // 前の一本を仕上げている途中
  }
  // 録りはじめる。器は一本ごとに持つ（前の一本の仕上げが遅い端末でも、混ざらない）
  hajime(canvas, oto) {
    const kata = Rokuga.kata;
    if (!kata) throw new Error('nai');
    const st = canvas.captureStream(30),
      ty = kata.split(';')[0],
      kire = [];
    if (oto) for (const t of oto.getAudioTracks()) st.addTrack(t);
    const r = new MediaRecorder(st, {
      mimeType: kata,
      videoBitsPerSecond: Math.round(Math.min(6.5e6, Math.max(2.5e6, canvas.width * canvas.height * 3.4))), // 26秒の歌で 15〜20MB
      audioBitsPerSecond: 128e3,
    });
    ato(`録る ${kata} ${canvas.width}x${canvas.height}`);
    r.onerror = e => ato(`録る途中の誤り ${(e.error && e.error.name) || ''}`);
    r.ondataavailable = e => {
      if (e.data && e.data.size) kire.push(e.data);
    };
    const matomeru = () =>
        kire.length ? new File([new Blob(kire, {type: ty})], `yorishiro-${toki()}.${ty === 'video/mp4' ? 'mp4' : 'webm'}`, {type: ty}) : null,
      p = new Promise(ok => {
        r.onstop = () => ok(matomeru());
      });
    r.start(1000);
    this.ima = {r, st, p, matomeru, t0: performance.now()};
  }
  get byou() {
    return this.ima ? (performance.now() - this.ima.t0) / 1000 : 0;
  }
  // 端末の側で止まってしまったか（録れたところまでで仕上げる）
  get tomatta() {
    return !!this.ima && this.ima.r.state === 'inactive';
  }
  async owari() {
    const i = this.ima;
    if (!i) return null;
    this.ima = null;
    this.shiageA = true;
    try {
      try {
        if (i.r.state !== 'inactive') i.r.stop();
      } catch (e) {
        ato(`録るのを止められない ${e.name}`);
      }
      // 仕上がりの知らせが来ないことがある。9秒で見切って、それまでに届いているぶんで一本にする（一秒ごとに受け取っているので、終わりの一秒ほどが欠けるだけで済む）
      const f = (await Promise.race([i.p, new Promise(ok => setTimeout(ok, 9000, null))])) || i.matomeru();
      ato(f ? `録れた ${mb(f.size)}` : '録れなかった');
      return f;
    } finally {
      this.shiageA = false;
      for (const t of i.st.getVideoTracks()) t.stop();
    }
  }
}

// 残す口は二つ: 共有の窓（iPhone・Android）と、ひと押しの保存（パソコンや、共有の窓をひらけなかったとき）
export function kyouyuDekiru(f) {
  try {
    return !!(navigator.canShare && navigator.share && navigator.canShare({files: [f]})) && matchMedia('(pointer: coarse)').matches;
  } catch (e) {
    return false;
  }
}
// 共有の窓へ渡す。bun を渡すと、その言葉を添える（言葉と一緒には渡せない端末では、写しだけを渡す）
// 返すのは watashita（渡した。渡した先で残ったかどうかまでは、頁からは分からない） | yameta（人が閉じた） | dame（窓をひらけなかった）
export async function kyouyu(f, bun) {
  ato(`渡す ${f.type} ${mb(f.size)}`);
  const d = {files: [f]};
  try {
    if (bun && navigator.canShare({...d, text: bun})) d.text = bun;
    await navigator.share(d);
    return 'watashita';
  } catch (e) {
    ato(`共有の窓 ${e.name}`);
    return e.name === 'AbortError' ? 'yameta' : 'dame';
  }
}
// ひと押しで保存する。はじまったところまでしか分からない（窓や設定で止められても、知らせは来ない）
export function hozon(f) {
  ato(`保存 ${f.type} ${mb(f.size)}`);
  const a = document.createElement('a'),
    u = URL.createObjectURL(f);
  a.href = u;
  a.download = f.name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(u), 30000);
}
