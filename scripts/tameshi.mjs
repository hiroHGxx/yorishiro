// ためしの版を作る。いま公開している版を残したまま、別の道（…/yorishiro/shin/）に置いて、実機で確かめるためのもの
// 使い方: node scripts/build.mjs && node scripts/tameshi.mjs <出す先のフォルダ>
// 焼いたものと中身は同じ。変えるのは、自分のリンク・QR・検索に載せない印だけ
import {cpSync, mkdirSync, readFileSync, readdirSync, writeFileSync} from 'node:fs';
import {dirname, join} from 'node:path';
import {fileURLToPath} from 'node:url';
const NE = dirname(dirname(fileURLToPath(import.meta.url))),
  saki = process.argv[2],
  HON = 'https://hirohgxx.github.io/yorishiro/';
if (!saki) throw new Error('出す先のフォルダを渡してください');
const yomu = f => readFileSync(join(NE, f), 'utf8');
let h = yomu('index.html');
const kae = (a, b, n) => {
  const k = h.split(a).length - 1;
  if (k !== n) throw new Error(`${a.slice(0, 60)} は ${n} か所のはずが ${k} か所`);
  h = h.split(a).join(b);
};
kae(yomu('img/qr.svg').trim(), yomu('img/qr-tameshi.svg').trim(), 1);
kae('<meta name="theme-color"', '<meta name="robots" content="noindex">\n<meta name="theme-color"', 1);
kae(HON, HON + 'shin/', 4); // canonical・og:url・og:image・端末のARのリンク
mkdirSync(join(saki, 'oto/koe'), {recursive: true});
mkdirSync(join(saki, 'oto/uta'), {recursive: true});
writeFileSync(join(saki, 'index.html'), h);
cpSync(join(NE, 'ogp.jpg'), join(saki, 'ogp.jpg'));
cpSync(join(NE, 'img'), join(saki, 'img'), {recursive: true});
cpSync(join(NE, 'ugoki'), join(saki, 'ugoki'), {recursive: true}); // 自作の動き
let n = 0;
for (const [d, k] of [
  ['koe', '.m4a'],
  ['uta', '.uta'], // 包んだものだけ。元の m4a は出さない
])
  for (const f of readdirSync(join(NE, 'oto', d)))
    if (f.endsWith(k)) {
      cpSync(join(NE, 'oto', d, f), join(saki, 'oto', d, f));
      n++;
    }
process.stdout.write(`ためしの版: ${saki}（音 ${n} 本）→ ${HON}shin/\n`);
