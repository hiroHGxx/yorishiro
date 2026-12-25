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
    ashi: [0.5, 0.83],
    ok: 0.36,
    l: 0.74,
    iro: [0.98, 0.96, 1.08],
    kg: -60,
    hiro: 1.5,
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
    this.hikiTo = this.hiki = 1; // 三人並んで板の横に収まらないとき、御霊だけをすこし引いて見せる（倍）
    this.seiTo = this.sei = 1; // 見ている御霊の、いまの頭の高さ（立ち姿を 1 とする。腰をおろすと下がる）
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
    // 足もとを画面のどこに見せるか（板が出ているあいだは、板をよける）
    const ay = this.ashiYTo || 0.8,
      ka = 1 - Math.exp(-dt * 9);
    this.ashiY = this.ashiY ? this.ashiY + (ay - this.ashiY) * ka : ay;
    this.ashiX += (this.ashiXTo - this.ashiX) * ka;
    this.hiki += (this.hikiTo - this.hiki) * ka;
    const yoko = 0.5 - this.ashiX;
    const h = this.ima,
      k = 1 - Math.exp(-dt * 7);
    // 舞のあいだは、ゆっくり寄ったり引いたりする（butai=寄り先。指で寄せたら任せる）
    if (this.butai) {
      this.bv = (this.bv || 0) + ((this.butai - this.yori) * 1.7 - (this.bv || 0) * 2.6) * dt;
      this.yori += this.bv * dt;
      this.yoriTo = this.yori;
    } else {
      this.bv = 0;
      this.yori += (this.yoriTo - this.yori) * k;
    }
    this.gx = (this.gx || 0) + ((reduced ? 0 : this.kx) - (this.gx || 0)) * (1 - Math.exp(-dt * 4));
    this.gy = (this.gy || 0) + ((reduced ? 0 : this.ky) - (this.gy || 0)) * (1 - Math.exp(-dt * 4));
    const w = this.ba.w,
      H = this.ba.h,
      as = w / H;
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
      // 板のぶん横へずらすとき、絵の端が出ないよう、足りないぶんだけ絵を広げる（御霊の見える大きさは変えない）
      const tarinu = Math.max((kw * (1 - this.ashiX)) / (1 - h.ashi[0]), (kw * this.ashiX) / h.ashi[0]) - 1;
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
    // 絵のどこが画面に出ているか（窓の左上）
    const y = yu * haba;
    let x0 = 0,
      y0 = 0;
    this.hamidashi = 0;
    if (this.aspE) {
      const fy = this.ashiY,
        shitaM = 1.2 + Math.max(0, 0.8 - fy) * 1.4,
        zf = hi * Math.sin(muku) + (oku - this.mz) * Math.cos(muku),
        yf = -hi * Math.cos(muku) + (oku - this.mz) * Math.sin(muku),
        ax = h.ashi[0] + (this.mx / zf / (2 * TF * this.aspE)) * yk,
        ay2 = h.ashi[1] + (0.5 - yf / zf / (2 * TF) - h.ashi[1]) * yk;
      kh /= y;
      kw /= y;
      const nozo = 0.5 + (fy - 0.5) * (1 - 0.35 * clamp(yu - 1, 0, 1)); // 寄ると、足もとは少し真ん中へ
      x0 = clamp(ax - kw * this.ashiX + 0.012 * this.gx, 0, 1 - kw);
      y0 = clamp(ay2 - (h.ok / haba / this.hiki) * 0.5 * this.sei * yk - nozo * kh - (yk ? 0 : 0.008 * this.gy), 0, Math.max(0, shitaM - kh));
      this.hamidashi = clamp((y0 + kh - 1) / kh, 0, 0.5);
      this.ba.e.material.uniforms.uKiri.value.set(x0, 1 - y0 - kh, kw, kh);
    }
    // カメラ: 絵の全体に対する向きを作り、画面に出ている窓だけを切り出す
    const yo = this.aspE ? 1 : yu,
      mv = this.aspE ? 0 : yk;
    // 寄ると、体の真ん中へ下りていく。大きく寄ったときは、頭が画面の上へ切れない高さで止める
    const hh = Math.max(
      hi / yo + (1 - 1 / yo) * this.take * 0.45 * this.sei,
      this.take * 1.05 * this.sei - (oku / yo) * Math.tan(Math.atan(0.66 * TF) - muku) - (1 - yk) * 9
    );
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
      const sx = (0.5 - h.ashi[0] + yoko) * W - 0.008 * this.gx * W;
      cam.setViewOffset(W, Hh, sx, -0.005 * this.gy * Hh, W, Hh);
    }
    cam.updateProjectionMatrix();
    cam.updateMatrixWorld(true);
  }
  deru(cam) {
    cam.clearViewOffset();
  }
}
