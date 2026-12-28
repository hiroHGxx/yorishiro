// 部屋 — カメラを使わずに会うときの場所。公式の背景（素材蔵）に、床の角度を合わせて立たせる
import * as THREE from 'three';
const DEG = Math.PI / 180,
  clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const KURA_BG = 'https://kura.vibe.co.jp/adv/bg/';

// hor: 地平線の高さ（絵の上端0〜下端1。絵の外でもよい）／ashi: 足もとの位置 [横, 縦]／ok: 背丈が絵の高さに占める割合
// l: 明るさ／iro: 灯りの色／kg: 灯りの来る向き（度・0=手前、+は右から）／hiro: 歩ける広さ（背丈の何倍か）／zure: 二人以上で並ぶときのずらし（背丈の何倍か）
export const HEYA = [
  {
    id: 'fuzukue',
    na: '宿の文机',
    f: 'bg_story_inn_v2',
    hor: 0.2,
    ashi: [0.47, 0.8],
    ok: 0.3,
    l: 0.8,
    iro: [1.12, 0.98, 0.8],
    kg: 55,
    hiro: 1.0,
    zure: [-0.06, 0.08],
  },
  {
    id: 'tsukimi',
    na: '月見の縁側',
    f: 'bg_sayo_osonae_v2',
    hor: 0.3,
    ashi: [0.43, 0.84], // 団子の皿と菓子の籠の、あいだの床
    ok: 0.36,
    l: 0.74,
    iro: [0.98, 0.96, 1.08],
    kg: -60,
    hiro: 1.5,
    zure: [-0.2, 0.4], // 並ぶと右の一人が籠に入るので、手前へ
  },
  {
    id: 'kawabe',
    na: '川辺の石',
    f: 'bg_sayo_s11_kawabe_v2',
    hor: 0.3,
    ashi: [0.57, 0.81],
    ok: 0.3,
    l: 0.72,
    iro: [0.86, 0.92, 1.18],
    kg: 30,
    hiro: 1.1,
  },
  {
    id: 'takebayashi',
    na: '月夜の竹林',
    f: 'bg_sayo_take_v2',
    hor: 0.44,
    ashi: [0.5, 0.875],
    ok: 0.36,
    l: 0.74,
    iro: [0.88, 0.96, 1.14],
    kg: 10,
    hiro: 1.4,
  },
  {id: 'irori', na: '囲炉裏の間', f: 'bg_story_irori_v2', hor: 0.3, ashi: [0.5, 0.9], ok: 0.36, l: 0.72, iro: [1.24, 0.92, 0.66], kg: 178, hiro: 1.4},
  {
    id: 'monzen',
    na: '宿場の門前',
    f: 'bg_sayo_s12_monbg_v2',
    hor: 0.55,
    ashi: [0.62, 0.9],
    ok: 0.36,
    l: 0.7,
    iro: [0.9, 0.94, 1.14],
    kg: -40,
    hiro: 1.5,
  },
  {
    id: 'aze',
    na: '夕暮れの畦道',
    f: 'bg_story_aze_katamaru_v2',
    hor: 0.3,
    ashi: [0.45, 0.84],
    ok: 0.32,
    l: 0.95,
    iro: [1.16, 0.98, 0.8],
    kg: 160,
    hiro: 1.2,
  },
  {
    id: 'takibi',
    na: '野営の焚き火',
    f: 'bg_story_yaei_takibi_v2',
    hor: 0.5,
    ashi: [0.62, 0.925],
    ok: 0.34,
    l: 0.7,
    iro: [1.16, 0.94, 0.78],
    kg: -70,
    hiro: 1.1,
  },
  {
    id: 'ido',
    na: '夜桜の井戸',
    f: 'bg_story_well_v2',
    hor: 0.5,
    ashi: [0.27, 0.9],
    ok: 0.34,
    l: 0.7,
    iro: [1.02, 0.92, 1.1],
    kg: 40,
    hiro: 1.0,
    zure: [0.4, 0],
  },
  {
    id: 'hiroba',
    na: '月夜の広場',
    f: 'bg_story_hiroba_ato_v2',
    hor: 0.5,
    ashi: [0.5, 0.84],
    ok: 0.34,
    l: 0.74,
    iro: [0.96, 0.96, 1.08],
    kg: 25,
    hiro: 2.0,
  },
  {
    id: 'shinagaki',
    na: '品書きの上',
    f: 'bg_sayo_s9_shinagaki_v2',
    hor: -0.35,
    ashi: [0.52, 0.72],
    ok: 0.26,
    l: 0.8,
    iro: [1.14, 1.0, 0.82],
    kg: -50,
    hiro: 0.9,
  },
  {id: 'yoi', na: '宵の間', f: null, hor: 0.34, ashi: [0.5, 0.74], ok: 0.42, l: 1, iro: [1, 1, 1], kg: -27, hiro: 2.0},
];
export const HEYA_BY = Object.fromEntries(HEYA.map(h => [h.id, h]));

const loader = new THREE.ImageLoader();
loader.setCrossOrigin('anonymous');
const kaban = new Map();
export function eYomu(h) {
  if (!h.f) return Promise.resolve(null);
  if (!kaban.has(h.id))
    kaban.set(
      h.id,
      new Promise((ok, ng) =>
        loader.load(
          KURA_BG + h.f + '.webp',
          im => {
            const t = new THREE.Texture(im);
            t.colorSpace = THREE.NoColorSpace;
            t.minFilter = THREE.LinearFilter;
            t.generateMipmaps = false;
            t.needsUpdate = true;
            ok({t, w: im.naturalWidth || im.width, h: im.naturalHeight || im.height});
          },
          undefined,
          e => {
            kaban.delete(h.id);
            ng(e);
          }
        )
      )
    );
  return kaban.get(h.id);
}

// 背景の絵は、広げると一枚で約8MBある。三枚だけ手元に残して、長く使っていないものから手放す
function eKaruku(ima) {
  const e = kaban.get(ima);
  if (!e) return;
  kaban.delete(ima);
  kaban.set(ima, e);
  for (const [k, p] of kaban) {
    if (kaban.size <= 3) return;
    kaban.delete(k);
    p.then(
      e => e.t.dispose(),
      () => {}
    );
  }
}

// 絵の中のカメラ。絵の画角を 40 度とみなし、地平線と足もとから、傾き・高さ・距離を逆算する
const F = 40 * DEG,
  TF = Math.tan(F / 2);
export class Heya {
  constructor(ba) {
    this.ba = ba;
    this.ima = HEYA_BY.yoi;
    this.yoriTo = this.yori = 1;
    this.kx = this.ky = 0;
    this.take = 0.2;
    this.ashiXTo = this.ashiX = 0.5;
    this.migiTo = this.migi = 1; // 右の板に隠れずに見えている幅（画面の幅を 1 とする）
    this.ashiShita = 0.92; // 舞で寄るときも、足もとはここより下げない（画面の高さを 1 とする）
    this.bk = 0;
    this.hikiTo = this.hiki = 1; // 三人並んで板の横に収まらないとき、御霊だけをすこし引いて見せる（倍）
    this.seiTo = this.sei = 1; // 見ている御霊の、いまの頭の高さ（take の丈の立ち姿を 1 とする。腰をおろすと下がり、小さな画面で丈を縮めた分も下がる）
    this.atamaUe = 0.1; // 寄ったとき、頭の先より上に残す所（画面の高さを 1 とする）
    this.kaoShita = 0.86; // 寄ったとき、顎をここより下げない（画面の高さを 1 とする）。顔が収まらないほど寄ったら、頭の上は切れてよい
    this.kao = 0.2; // 顔の丈（頭の先から顎まで。寄らない大きさで、画面の高さを 1 とする）
    this.ita = 0; // 板の上に立たせる度合い（0〜1）
    this.itaMe = null; // 板が出ているあいだの目あて（px）。ita: 足もとを置く所／kuu: 頭の先より上に残す所／ue・ashi: いちばん高い頭の先と、いちばん手前の足もとの、立つ所からの高さ（引きも寄りもしない大きさで）
    this._im = {ita: 0, kuu: 0, ue: 0, ashi: 0};
    this.kagiri = 9; // 寄りの限り。板が出ているあいだは、板の上に顔が収まる倍まで
    this.yk = 0;
    this._saki = new THREE.PerspectiveCamera();
  }
  // もとのカメラ（寄らず、板も閉じた形）。立つ所は、動いている途中や板をひらいた姿でなく、こちらで測る（板があるあいだは、カメラのほうが合わせる）
  saki() {
    const ima = {...this};
    Object.assign(this, {ashiX: 0.5, migi: 1, hiki: 1, yori: 1, butai: 0, bk: 0, gx: 0, gy: 0, mx: 0, mz: 0, ita: 0, itaMe: null});
    this.update(0, this._saki, true);
    Object.assign(this, ima);
    return this._saki;
  }
  // 画面の向きが替わったときは、前の向きの寸法から寄せていかずに、すぐ落ち着かせる
  sugu() {
    Object.assign(this, {
      ashiX: this.ashiXTo,
      ashiY: this.ashiYTo || this.ashiY,
      migi: this.migiTo,
      hiki: this.hikiTo,
      sei: this.seiTo,
      ita: this.itaMe ? 1 : 0,
    });
    if (this.itaMe) Object.assign(this._im, this.itaMe);
    this.yori = Math.min(this.butai ? this.yori : this.yoriTo, this.butai || 9, this.kagiri);
    this.mx = this.mokuteki ? this.mokuteki.x : 0;
    this.mz = this.mokuteki ? this.mokuteki.z : 0;
  }
  async iru(h) {
    const e = await eYomu(h);
    this.ima = h;
    this.yoriTo = this.yori = 1;
    const ba = this.ba;
    if (e) {
      ba.eSet(e.t, e.w, e.h, {fx: 0.5, fy: 0.5});
      ba.shiku('e');
      this.aspE = e.w / e.h;
      eKaruku(h.id);
    } else {
      ba.shiku('yoi');
      this.aspE = 0;
      this.kh = 1;
    }
    ba.iro.setRGB(...h.iro);
    ba.terasuYoiTo(h.l, h.iro);
    return h;
  }
  // 傾き（端末）でわずかに見まわす。-1〜1
  katamuku(x, y) {
    this.kx = clamp(x, -1, 1);
    this.ky = clamp(y, -1, 1);
  }
  update(dt, cam, reduced) {
    // 足もとを画面のどこに見せるか
    const ay = this.ashiYTo || 0.8,
      ka = 1 - Math.exp(-dt * 9);
    this.ashiY = this.ashiY ? this.ashiY + (ay - this.ashiY) * ka : ay;
    this.ashiX += (this.ashiXTo - this.ashiX) * ka;
    this.hiki += (this.hikiTo - this.hiki) * ka;
    this.migi += (this.migiTo - this.migi) * ka;
    const im = this._im;
    for (const q in this.itaMe || {}) im[q] = this.ita < 0.01 ? this.itaMe[q] : im[q] + (this.itaMe[q] - im[q]) * ka;
    this.ita += ((this.itaMe ? 1 : 0) - this.ita) * ka;
    const yoko = 0.5 - this.ashiX;
    const h = this.ima,
      k = 1 - Math.exp(-dt * 7);
    // 舞のあいだは、ゆっくり寄ったり引いたりする（butai=寄り先。指で寄せたら任せる）
    if (this.butai) {
      this.bv = (this.bv || 0) + ((Math.min(this.butai, this.kagiri) - this.yori) * 1.7 - (this.bv || 0) * 2.6) * dt;
      this.yori += this.bv * dt;
      this.yoriTo = this.yori;
    } else {
      this.bv = 0;
      this.yori += (Math.min(this.yoriTo, this.kagiri) - this.yori) * k;
    }
    this.bk += ((this.butai ? 1 : 0) - this.bk) * k;
    this.gx = (this.gx || 0) + ((reduced ? 0 : this.kx) - (this.gx || 0)) * (1 - Math.exp(-dt * 4));
    this.gy = (this.gy || 0) + ((reduced ? 0 : this.ky) - (this.gy || 0)) * (1 - Math.exp(-dt * 4));
    const w = this.ba.w,
      H = this.ba.h,
      as = w / H,
      bai = this.yori / this.hiki,
      atama = Math.min(this.atamaUe, this.kaoShita - this.kao * bai), // 頭の先を、ここより上へ出さない
      fi = Math.max(im.ita + im.ashi * bai, im.ue * bai + im.kuu) / H; // 板の上での足もと。いまの大きさから毎回出すので、寄りが動いているあいだも、頭の先はふらつかない
    // 絵のどれだけが画面に出るか（窓の幅と高さ）。足もとが下の操作帯に隠れないよう、足りないぶんは絵の下へはみ出して暗く溶かす
    let kh = 1,
      kw = 1,
      haba = 1;
    if (this.aspE) {
      if (this.aspE > as) kw = as / this.aspE;
      else kh = this.aspE / as;
      const k2 = clamp(h.ashi[1] / 0.8 / kh, 1, Math.max(1, 1 / kw));
      if (kh * k2 <= 1.22) {
        kh *= k2;
        kw *= k2;
      }
      this.kh = kh;
      // 板のぶん横へずらすとき、板に隠れない所に絵の端が出ないよう、足りないぶんだけ絵を広げる（御霊の見える大きさは変えない）
      const tarinu = Math.max((kw * (this.migi - this.ashiX)) / (1 - h.ashi[0]), (kw * this.ashiX) / h.ashi[0]) - 1;
      haba += clamp(tarinu, 0, 0.32) * clamp(Math.abs(yoko) / 0.1, 0, 1);
    }
    // カメラの位置: 絵の画角・地平線・足もとから、傾き muku・高さ hi・奥行き oku を出す
    const muku = Math.atan((0.5 - h.hor) * 2 * TF),
      fu = Math.atan((h.ashi[1] - 0.5) * 2 * TF) + muku,
      L = ((this.take / (2 * h.ok * TF)) * haba * this.hiki) / Math.cos(fu - muku),
      hi = L * Math.sin(fu),
      oku = L * Math.cos(fu);
    // 寄ったときは、見ている御霊を追う（mx,mz: 足もとの位置・yk: 追う度合い）
    const mt = this.mokuteki,
      yu = this.yori,
      yk = clamp((yu - 1) * 1.6, 0, 1);
    this.mx = (this.mx || 0) + ((mt ? mt.x : 0) - (this.mx || 0)) * k;
    this.mz = (this.mz || 0) + ((mt ? mt.z : 0) - (this.mz || 0)) * k;
    this.sei += (this.seiTo - this.sei) * k;
    this.yk = yk;
    // 絵のどこが画面に出ているか（窓の左上）
    const y = yu * haba;
    let x0 = 0,
      y0 = 0;
    this.hamidashi = 0;
    if (this.aspE) {
      const fy = this.ashiY,
        shitaM = 1.2 + Math.max(0, 0.8 - fy - (fi - fy) * this.ita) * 1.4,
        zf = hi * Math.sin(muku) + (oku - this.mz) * Math.cos(muku),
        yf = -hi * Math.cos(muku) + (oku - this.mz) * Math.sin(muku),
        ax = h.ashi[0] + (this.mx / zf / (2 * TF * this.aspE)) * yk,
        ay2 = h.ashi[1] + (0.5 - yf / zf / (2 * TF) - h.ashi[1]) * yk;
      kh /= y;
      kw /= y;
      const nozo = 0.5 + (fy - 0.5) * (1 - 0.35 * clamp(yu - 1, 0, 1)); // 寄ると、足もとは少し真ん中へ
      x0 = clamp(ax - kw * this.ashiX + 0.012 * this.gx, 0, Math.max(0, 1 - kw * this.migi)); // 板に隠れる所は、絵の右の端より先まで出てよい
      const mi = (h.ok / haba / this.hiki) * this.sei; // 体の丈（絵の高さを 1 とする）
      y0 = ay2 - mi * 0.5 * yk - nozo * kh;
      const ue = ay2 - mi * 1.06 - atama * kh; // ここより上を切り出すと、頭の先が画面の上へ出る
      y0 += Math.max(0, Math.min(ay2 - this.ashiShita * kh, ue) - y0) * this.bk; // 舞では足もとも残す。寄りを戻している途中で両方は入らないうちは、頭のほうを残す
      y0 -= Math.max(0, y0 - ue) * Math.max(yk, this.bk); // 大きく寄っても、顔は画面の中に
      y0 += (ay2 - fi * kh - y0) * this.ita; // 板が出ているあいだは、足もとで決める
      y0 = clamp(y0 - (yk ? 0 : 0.008 * this.gy), 0, Math.max(0, shitaM - kh));
      this.hamidashi = clamp((y0 + kh - 1) / kh, 0, 0.5);
      if (this.yure) y0 = clamp(y0 + this.yure * 0.012 * kh, 0, Math.max(y0, 1 - kh)); // 地を打ったときの、画面のゆれ（ふだんの y0 は、板のぶん 1 - kh を越えてよい）
      this.ba.e.material.uniforms.uKiri.value.set(x0, 1 - y0 - kh, kw, kh);
    }
    // カメラ: 絵の全体に対する向きを作り、画面に出ている窓だけを切り出す
    const yo = this.aspE ? 1 : yu,
      mv = this.aspE ? 0 : yk;
    // 寄ると、体の真ん中へ下りていく。大きく寄るほど、頭が画面の上へ切れない高さで止める
    let hh = hi / yo + (1 - 1 / yo) * this.take * 0.45 * this.sei;
    hh += Math.max(0, this.take * 1.05 * this.sei - (oku / yo) * Math.tan(Math.atan(0.66 * TF) - muku) - hh) * yk * yk;
    cam.position.set(this.mx * mv, hh, oku / yo + this.mz * mv);
    cam.rotation.set(-muku, 0, 0, 'YXZ');
    const fullW = this.aspE || as,
      W = fullW * 1000,
      Hh = 1000;
    cam.fov = F / DEG;
    cam.near = 0.01;
    cam.far = 30;
    cam.aspect = fullW;
    if (this.aspE) {
      // 足もとの横位置ぶん、窓をずらす
      const sx = (h.ashi[0] - 0.5) * W;
      cam.setViewOffset(W, Hh, x0 * W - sx, y0 * Hh, kw * W, kh * Hh);
    } else {
      // 絵の無い宵の間でも、板が出ているあいだは、板の上へ。舞で寄るときは、足もとが下の帯へ落ちない所まで
      const sx = (0.5 - h.ashi[0] + yoko) * W - 0.008 * this.gx * W,
        ashi = 0.5 + Math.tan(Math.atan2(hh, oku / yo) - muku) / (2 * TF),
        kubi = 0.5 + Math.tan(Math.atan2(hh - this.take * 1.06 * this.sei, oku / yo) - muku) / (2 * TF), // 頭の先
        mai = clamp(ashi - this.ashiShita, 0, Math.max(0, kubi - atama)) * this.bk,
        agari = mai + (ashi - fi - mai) * this.ita;
      cam.setViewOffset(W, Hh, sx, (agari - 0.005 * this.gy + (this.yure || 0) * 0.012) * Hh, W, Hh);
      this.ba.yoi.material.uniforms.uYuka.value = 0.3 + agari;
    }
    cam.updateProjectionMatrix();
    cam.updateMatrixWorld(true);
  }
  deru(cam) {
    cam.clearViewOffset();
  }
}
