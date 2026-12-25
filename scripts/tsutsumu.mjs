// 歌を包む。公式の歌は、作品に組み込んで公開するのはよく、曲そのままの単体再配布はだめ。
// 置いてあるファイルをひとつ落としても、それだけでは鳴らないようにしておく（ほどくのは src/oto.js の hodoku）
// 使い方: node scripts/tsutsumu.mjs <元の m4a のある所>   → oto/uta/<名>.uta
import {readFileSync, writeFileSync} from 'node:fs';
import {dirname, join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {hodoku} from '../src/oto.js';
const NE = dirname(dirname(fileURLToPath(import.meta.url))),
  moto = process.argv[2];
if (!moto) throw new Error('元の m4a のある所を渡してください');
for (const u of JSON.parse(readFileSync(join(NE, 'src/data/uta.json'), 'utf8'))) {
  const na = u.file.replace(/\.(uta|m4a)$/, ''),
    b = readFileSync(join(moto, na + '.m4a'));
  // 排他的論理和なので、包むのもほどくのも同じ計算
  writeFileSync(join(NE, 'oto/uta', na + '.uta'), Buffer.from(hodoku(new Uint8Array(b).buffer)));
  process.stdout.write(`${na} ${b.length}\n`);
}
