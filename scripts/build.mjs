// index.template.html + src/ → index.html
// 公開物は単一の HTML（外部スクリプトの参照 0 件）。three.js も自作の部品も、esbuild でひとつに束ねて中に入れる。
import {build} from 'esbuild';
import {readFileSync, writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {dirname, join} from 'node:path';
import {fileURLToPath} from 'node:url';
const NE = dirname(dirname(fileURLToPath(import.meta.url)));
const r = await build({
  entryPoints: [join(NE, 'src/main.js')],
  bundle: true,
  write: false,
  format: 'iife',
  target: ['safari16.4', 'chrome111', 'firefox115'],
  minify: !process.argv.includes('--yomu'),
  legalComments: 'none',
  loader: {'.json': 'json'},
  charset: 'utf8',
  logLevel: 'warning',
  metafile: true,
});
let js = r.outputFiles[0].text;

// 版の印: 焼いた日時 + 中身から決まる短い印（端末に届いている版を、≡ の手引きの末尾で確かめられる）
// git の印は使わない。焼いたあとにコミットするので、いつも一つ前を指してしまう
const tpl = readFileSync(join(NE, 'index.template.html'), 'utf8');
const inshu = createHash('sha1').update(js).update(tpl).digest('hex').slice(0, 7);
const d = new Date(),
  z = n => String(n).padStart(2, '0'),
  shirushi = `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())} ${z(d.getHours())}:${z(d.getMinutes())} (${inshu})`;
if (!js.includes('__BUILD__')) throw new Error('src に版の差し込み口がない');
js = js.replace('__BUILD__', shirushi);
js = js.replace(/<\/script/gi, '<\\/script').replace(/<!--/g, '<\\!--');

for (const k of ['/*__APP__*/', '<!--__QR__-->']) if (!tpl.includes(k)) throw new Error('雛形に差し込み口がない: ' + k);
const qr = readFileSync(join(NE, 'img/qr.svg'), 'utf8').trim();
// 同梱している部品（MIT）の許諾文は、焼いた一枚の中にもそのまま入れる
const mit = readFileSync(join(NE, 'node_modules/three/LICENSE'), 'utf8').replace(/\r/g, ''),
  threeHan = JSON.parse(readFileSync(join(NE, 'node_modules/three/package.json'), 'utf8')).version;
const kotowari = `/*
よりしろ — 『月蝕綺譚』の二次創作。公式とは関係ありません

同梱している部品:
three.js ${threeHan} — ${mit.match(/Copyright.*/)[0]}
fflate ${readFileSync(join(NE, 'node_modules/three/examples/jsm/libs/fflate.module.js'), 'utf8').match(/version ([\d.]+)/)[1]} — Copyright (c) 2023 Arjun Barrett
Microsoft Rocketbox（歩く・走る・手をふる、の腕の動きの控え）— Copyright (c) 2020 Microsoft

The MIT License
${mit.slice(mit.indexOf('Permission is hereby')).trim()}
*/
`;
const out = tpl.replace('<!--__QR__-->', () => qr).replace('/*__APP__*/', () => kotowari + js);
writeFileSync(join(NE, 'index.html'), out);
const omosa = Object.entries(r.metafile.outputs)[0][1].inputs,
  su = {};
for (const [k, v] of Object.entries(omosa)) {
  const n = k.includes('node_modules/three')
    ? 'three.js'
    : k.includes('ishizue')
      ? '礎'
      : k.includes('data/')
        ? '名簿'
        : k.includes('usdz')
          ? 'USDZ'
          : '本体';
  su[n] = (su[n] || 0) + v.bytesInOutput;
}
process.stdout.write(
  `焼けた: index.html ${(Buffer.byteLength(out) / 1024).toFixed(0)}KB（${Object.entries(su)
    .map(([k, v]) => `${k} ${(v / 1024).toFixed(0)}`)
    .join('・')}）版 ${shirushi}\n`
);
