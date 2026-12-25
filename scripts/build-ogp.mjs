// 共有用の絵 ogp.jpg（1200×630）と、印 img/shirushi-*.png を焼く。
// 宣伝用に別の絵を描かず、この道具が実際に描く場面をそのまま使う。
//   node scripts/build-ogp.mjs
import {join} from 'node:path';
import {dai, kaku, NE} from './dai.mjs';

const {p, owari} = await dai(
  `
import * as THREE from 'three'; import {Ba} from './ba.js'; import {Mitama, yomu} from './mitama.js'; import {Heya, HEYA_BY} from './heya.js'; import MEIBO from './data/meibo.json';
const machi = ms => new Promise(r => setTimeout(r, ms)), MIN = '"Shippori Mincho B1","Hiragino Mincho ProN",serif';
window.ogp = async () => {
  const W = 1200, H = 630, ba = new Ba(document.querySelector('canvas')), heya = new Heya(ba); ba.resize(W, H, 2); await heya.iru({...HEYA_BY.fuzukue, ashi: [.4, .775]}); heya.ashiYTo = .9; heya.update(1, ba.cam, true);
  const hito = []; for (const [id, kao, sg, x, z, t, mu, u] of [['uka', 'D', 'koshi', .008, .03, .142, .12, 0], ['sakuya', 'H', 'te', .102, -.02, .142, -.1, .55], ['emma', 'S', null, .188, .034, .142, -.32, 0]]) {
    const e = MEIBO.find(e => e.id === id), m = new Mitama(e, e.m[0], await yomu(e.m[0].f), {take: t}); ba.hashiraGun.add(m.ne); m.ne.position.set(x, 0, z); m.muki = mu; m.ne.rotation.y = mu; m.jidou = false; m.ne.visible = true; m.kao.setMoto(kao); await m.sonae(ba.r, ba.scene, ba.cam); m.arawareru(.01); hito.push(m); if (sg) m.shigusaAto = () => m.shigusa(sg); m.u = u; }
  for (let i = 0; i < 20; i++) for (const m of hito) m.update(1 / 60, ba.cam); for (const m of hito) { m.shigusaAto && m.shigusaAto(); } for (let i = 0; i < 62; i++) for (const m of hito) m.update(1 / 60, ba.cam);
  ba.sasu(.1, 0, .16, 55 * Math.PI / 180 + .46); ba.kageHiro(.4); ba.egaku(.016); ba.egaku(.016);
  const c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(ba.canvas, 0, 0, W, H);
  // 題の座る左を、宵闇へ静かに沈める
  let g = x.createLinearGradient(0, 0, 560, 0); g.addColorStop(0, 'rgba(13,11,24,.94)'); g.addColorStop(.5, 'rgba(13,11,24,.72)'); g.addColorStop(1, 'rgba(13,11,24,0)'); x.fillStyle = g; x.fillRect(0, 0, 560, H);
  await document.fonts.load('800 108px "Shippori Mincho B1"', 'よりしろ御霊を、あなたの机へ。月蝕綺譚二次創作'); await document.fonts.load('700 30px "Shippori Mincho B1"', '御霊を、あなたの机へ。月蝕綺譚 二次創作'); await machi(300);
  const tate = (s, cx, y, f, w, iro, st = 1.1) => { x.font = w + ' ' + f + 'px ' + MIN; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = iro; for (const k of s) { if (k === '、' || k === '。') x.fillText(k, cx + f * .62, y - f * .12); else x.fillText(k, cx, y + f / 2); y += f * (k === '、' ? .6 : st); } };
  x.shadowColor = 'rgba(0,0,0,.75)'; x.shadowBlur = 16; g = x.createLinearGradient(0, 70, 0, 560); g.addColorStop(0, '#FFF9E6'); g.addColorStop(.34, '#F2D88E'); g.addColorStop(.72, '#CFA040'); g.addColorStop(1, '#96692A'); tate('よりしろ', 214, 66, 116, 800, g, 1.07);
  x.shadowBlur = 8; tate('御霊を、あなたの机へ。', 116, 84, 31, 700, '#E8E4D8', 1.2);
  x.shadowBlur = 6; x.textAlign = 'left'; x.font = '700 21px ' + MIN; x.fillStyle = '#E8E4D8'; x.fillText('月蝕綺譚 二次創作', 60, 588);
  return c.toDataURL('image/jpeg', .9);
};
// 印: 宵闇の地に、金の縁の札。札の字は「依」
window.shirushi = async n => {
  await document.fonts.load('800 100px "Shippori Mincho B1"', '依'); const c = document.createElement('canvas'); c.width = c.height = n; const x = c.getContext('2d'); x.scale(n / 180, n / 180);
  let g = x.createRadialGradient(90, 20, 10, 90, 60, 150); g.addColorStop(0, '#2c2650'); g.addColorStop(.55, '#1a1638'); g.addColorStop(1, '#131320'); x.fillStyle = g; x.fillRect(0, 0, 180, 180);
  // 欠けた月
  x.beginPath(); x.arc(90, 90, 74, 0, 7); x.lineWidth = n < 100 ? 0 : 1.4; x.strokeStyle = 'rgba(240,206,126,.34)'; if (n >= 100) x.stroke();
  x.save(); x.translate(90, 90); x.rotate(-.06); const w = n < 100 ? 104 : 88, h = n < 100 ? 148 : 128, R = (a, b, c, d, r) => { x.beginPath(); x.roundRect(a, b, c, d, r); };
  x.shadowColor = 'rgba(0,0,0,.6)'; x.shadowBlur = 12 * n / 180; x.shadowOffsetY = 5 * n / 180; g = x.createLinearGradient(0, -h / 2, 0, h / 2); g.addColorStop(0, '#2a2544'); g.addColorStop(1, '#141120'); x.fillStyle = g; R(-w / 2, -h / 2, w, h, 7); x.fill(); x.shadowColor = 'transparent';
  g = x.createLinearGradient(0, -h / 2, 0, h / 2); g.addColorStop(0, '#FFF3CC'); g.addColorStop(.45, '#F0CE7E'); g.addColorStop(1, '#A87430'); x.strokeStyle = g; x.lineWidth = n < 100 ? 7 : 3.6; R(-w / 2 + 6, -h / 2 + 6, w - 12, h - 12, 5); x.stroke(); if (n >= 100) { x.lineWidth = 1.2; x.globalAlpha = .7; R(-w / 2 + 12, -h / 2 + 12, w - 24, h - 24, 3); x.stroke(); x.globalAlpha = 1; }
  x.fillStyle = g; x.font = '800 ' + (n < 100 ? 78 : 62) + 'px ' + MIN; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('依', 0, 3); x.restore(); return c.toDataURL('image/png');
};
window.yoi = true;`,
  {w: 1200, h: 630}
);

kaku(join(NE, 'ogp.jpg'), await p.evaluate(() => ogp()));
for (const n of [64, 180, 512]) kaku(join(NE, 'img', `shirushi-${n}.png`), await p.evaluate(n => shirushi(n), n));
await owari();
console.log('焼けた: ogp.jpg・img/shirushi-64/180/512.png');
