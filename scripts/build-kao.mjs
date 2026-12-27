// 顔の一覧（img/kao41.webp）を 3D から焼く。並びは名簿（data/meibo.json）の順
// 人数が変わったら、ファイルの名（kao人数.webp）も替える。古い絵が端末に残っていると、新しい並びとずれて別人の顔が出る
import {dai, kaku, NE} from './dai.mjs';
import {join} from 'node:path';
const {p, owari} = await dai(`
import {Ba} from './ba.js'; import {Mitama, yomu} from './mitama.js'; import MEIBO from './data/meibo.json';
const cv = document.querySelector('canvas'), ba = new Ba(cv), S = 160, N = 7; ba.resize(S, S, 2);
window.yaku = async () => { const all = MEIBO.map(e => [e, e.m]); const c = document.createElement('canvas'); c.width = S * N; c.height = S * Math.ceil(all.length / N); const x = c.getContext('2d'); x.imageSmoothingQuality = 'high';
  for (let i = 0; i < all.length; i++) { const [e, m] = all[i]; const g = await yomu(m.f), h = new Mitama(e, m, g, {take: 1.95}); ba.hashiraGun.add(h.ne); h.kage.visible = false; h.jidou = false; h.miru = false;
    const cam = ba.cam, H = m.crown - m.head, cy = m.head + H * .5 + .02, k = Math.max(1, H / .4); cam.fov = 20; cam.aspect = 1; cam.near = .1; cam.updateProjectionMatrix(); const d = 3.35 * k, a = .2; cam.position.set(Math.sin(a) * d, cy + .12, Math.cos(a) * d); cam.lookAt(0, cy + .03, 0); cam.updateMatrixWorld(true);
    h.kao.setMoto(e.kao[0] === 'K' ? 'S' : e.kao[0]); h.kao.mabataki = 99; for (let k = 0; k < 50; k++) h.update(1 / 60, cam); ba.sasu(0, 0, 1.95, 0); ba.kageHiro(3); ba.yuka.visible = false; ba.egaku(.016); x.drawImage(cv, i % N * S, Math.floor(i / N) * S, S, S); h.suteru(); }
  return [all.length, c.toDataURL('image/webp', .86)]; }; window.yoi = true;`);
const [n, d] = await p.evaluate(() => window.yaku());
kaku(join(NE, 'img/kao41.webp'), d);
console.log(`焼けた: img/kao41.webp ${n}枠`);
await owari();
