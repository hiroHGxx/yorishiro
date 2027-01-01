// 体の支度 — 公式のちび3Dを、SHIGUSA（動きの調整台）と同じ形に整える。元の GLB は変えない
//   手を指の動く形に替える・腕の長さと袖をそろえる・肩とすそを動きについてこさせる。中身の部品は src/chibi/（SHIGUSA の写し）
//   順番は SHIGUSA の studio/motion.js の character() と同じ。片方を変えたら、もう片方も同じにする
import * as THREE from 'three';
import KARADA from './data/karada.json';
import {teNiModosu} from './chibi/shinpan.js';
import {UDE_SHIN, udeShin} from './chibi/ude-shin.js';
import {UDE_CHIJIME, udeChijime} from './chibi/ude-chijime.js';
import {UDE_SOROE, UDE_KAWA, KAMI_YOSE, udeKoteSaki, udeSoroe, udeKawa, kamiYose} from './chibi/ude-soroe.js';
import {TE_UTSUSU, teUtsusu, honeYose} from './chibi/te-utsusu.js';
import {teMatomeru, yubiTsukuru} from './chibi/yubi.js';
import {hijiHazushi} from './chibi/sode.js';
import {nikuzuke} from './chibi/nikuzuke.js';
import {sodeShin} from './chibi/sode-shin.js';
import {suso} from './chibi/suso.js';
import {kataShin} from './chibi/kata.js';
import {hand} from './chibi/hands.js';

const V = THREE.Vector3,
  SAYU = ['Left', 'Right'];
// 武器は持たない（オーナー・2026-12-30）。持ったままの腕では、拍手や手ふりができないため
const HAZUSU = {karma: /ball iron/, yama: /CourtTablet/};
const te = id => TE_UTSUSU[id + 'Sude'] || TE_UTSUSU[id];

export const meiboNaosu = L => L.map(h => (KARADA[h.id] ? {...h, m: KARADA[h.id].m, omori: undefined, motsu: undefined} : h));
export const shitaku = id => !!KARADA[id];
// 手を借りる御霊が読む、於兎の手だけの3D（scripts/te-dake.mjs。まるごとの 6.4MB が 0.2MB になる）
export const teNoMoto = id => (te(id) ? 'ugoki/te' : null);

// 体に組む前。g=読み込んだばかりの3D、moto=手を借りる3D
export function shitakuMae(id, g, moto) {
  teNiModosu(g, true);
  if (UDE_SHIN[id]) udeShin(UDE_SHIN[id], g);
  if (UDE_SOROE[id]) {
    honeYose(UDE_SOROE[id].yose, g);
    udeKoteSaki(UDE_SOROE[id], g);
    if (UDE_CHIJIME[id]) udeChijime(UDE_CHIJIME[id], g);
    udeSoroe(UDE_SOROE[id], g);
    udeKawa(UDE_KAWA[id], g);
    kamiYose(KAMI_YOSE[id], g);
  }
  if (moto) {
    teNiModosu(moto, true);
    teUtsusu(te(id), g, moto);
  }
  teMatomeru(g);
}

// 持っている武器を外す。手を借りられず、公式の体のまま迎えるときも外す（残すと「ほおに手」で鉄球が顔を隠す）
export function bukiHazusu(m) {
  const hazusu = HAZUSU[m.hito.id];
  if (!hazusu) return;
  for (const o of m.mesh.filter(o => hazusu.test([o.name, ...[].concat(o.material).map(z => z.name)].join()))) {
    o.removeFromParent();
    m.mesh.splice(m.mesh.indexOf(o), 1);
    o.geometry.dispose();
  }
}

// 体に組んだあと（立ち姿で）。m=Mitama
export function shitakuAto(m) {
  const id = m.hito.id,
    hira = KARADA[id].hira;
  bukiHazusu(m);
  const sode = id === 'yama' || id === 'tobari';
  if (sode) m.sodeHiroi = true; // 舞と歌の腕は、袖の広い御霊の控えを使う（袖を作り直したあとでは、点の付き方から見分けられない）
  if (sode) hijiHazushi(m, 0.4);
  m.ne.updateMatrixWorld(true);
  if (id === 'yama') yamaNoTe(m);
  else for (const s of SAYU) yubiTsukuru(m, m.H[s + 'Hand'], new V(...hira[s]), null);
  nikuzuke(id, m);
  if (sode) {
    // 袖の部品は、面の上の骨（ne）の大きさを物差しにする。丈が変わっても合うように、体と同じだけ縮む台を渡す
    const dai = (m.sodeDai = new THREE.Group());
    m.ne.add(dai);
    sodeShin(Object.create(m, {ne: {value: dai}}), id === 'yama');
  }
  suso(m, id);
  kataShin(m, id);
}

// ヤーマの手は、笏をにぎった一つのかたまりで、指が動かない。作り物の、指の動く手に替える。色は公式の手の平均に合わせる
function yamaNoTe(m) {
  const moto = m.mesh.find(o => o.name === 'Yama_ArmsSkin_3');
  if (!moto) throw new Error('ヤーマの手が見つからない');
  const iro = moto.material.clone(),
    c = moto.geometry.attributes.color;
  if (c) {
    const a = [0, 0, 0];
    for (let i = 0; i < c.count; i++) [c.getX(i), c.getY(i), c.getZ(i)].forEach((v, k) => (a[k] += v));
    iro.color.multiply(new THREE.Color(...a.map(v => v / c.count)));
    iro.vertexColors = false;
  }
  for (const o of m.mesh) if (/^Yama_ArmsSkin_[34]$/.test(o.name)) o.visible = false;
  const q = new THREE.Quaternion();
  for (const s of SAYU) {
    const b = m.H[s + 'Hand'],
      r = b.getWorldQuaternion(q).invert(),
      x = new V(s === 'Left' ? -1 : 1, 0, 0.12).normalize().applyQuaternion(r),
      y = new V(0, 0, -1).applyQuaternion(r),
      t = hand(b, x, y, iro, s === 'Right', 1.12);
    t.curl(0, 1);
    (m.teHira ||= {})[s] = y;
    m.teMuki[s + 'Hand'] = x; // 決め姿と舞の腕は、替えた手の指先を向ける
    let n = 0;
    t.root.traverse(o => {
      o.name = 'te_' + s + n++; // 焼いた動きは、この名で関節を探す
      if (o.isMesh) m.mesh.push(o);
    });
  }
}
