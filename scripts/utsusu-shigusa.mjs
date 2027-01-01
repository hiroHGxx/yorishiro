// SHIGUSA（動きの調整台・../ugoki-dai）から、体の支度の部品と、焼いた動きを写す: node scripts/utsusu-shigusa.mjs
//   src/chibi/ の中は、ここで写した物だけ。直すときは SHIGUSA のほうを直して、写し直す
//   ugoki/<御霊>.json は、SHIGUSA の studio/watasu-hitori.mjs で焼いた物
import {cpSync, existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync} from 'node:fs';
import {dirname, join} from 'node:path';
import {fileURLToPath} from 'node:url';
const NE = dirname(dirname(fileURLToPath(import.meta.url))),
  MOTO = join(NE, '../ugoki-dai');
mkdirSync(join(NE, 'src/chibi'), {recursive: true});
mkdirSync(join(NE, 'ugoki'), {recursive: true});
const STUDIO = 'suso sode-shin kata nikuzuke shinpan ude-shin ude-soroe ude-chijime moto te-utsusu te-naosu yubi hands'.split(' '),
  SRC = ['sode', 'ude', 'te'];
for (const [d, L] of [
  ['studio', STUDIO],
  ['src', SRC],
])
  for (const n of L) {
    const s = readFileSync(join(MOTO, d, n + '.js'), 'utf8').replaceAll("'../src/", "'./");
    for (const [, x] of s.matchAll(/from ['"]\.\/([\w-]+)\.js['"]/g)) if (![...STUDIO, ...SRC].includes(x)) throw new Error(`${n}.js の読む ${x}.js が、写す一覧に無い`);
    writeFileSync(join(NE, 'src/chibi', n + '.js'), `// SHIGUSA の ${d}/${n}.js の写し（scripts/utsusu-shigusa.mjs）。ここは直さない\n${s}`);
  }
// 焼いた動き。体の印（掌の向き・3Dの名と寸法）だけは、体を組むときに要るので、本体に入れる
const shirushi = {},
  meibo = JSON.parse(readFileSync(join(MOTO, 'studio/meibo-shin.json'))),
  yaki = join(MOTO, 'out/watasu/hitori');
if (!existsSync(yaki)) throw new Error('焼いた動きが無い: ' + yaki);
for (const f of readdirSync(yaki).filter(f => /^[a-z]+\.json$/.test(f))) {
  const d = JSON.parse(readFileSync(join(yaki, f)));
  if (d.f !== meibo[d.id].f) throw new Error(d.id + ' は、焼いた3Dと名簿の3Dが違う');
  shirushi[d.id] = {m: meibo[d.id], hira: d.hira};
  cpSync(join(yaki, f), join(NE, 'ugoki', f));
}
writeFileSync(join(NE, 'src/data/karada.json'), JSON.stringify(shirushi));
process.stdout.write(`写した: 部品 ${STUDIO.length + SRC.length}・動き ${Object.keys(shirushi).join(' ')}\n`);
