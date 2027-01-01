// 検め — 焼いた index.html を手元の Chrome で開き、ひと通りさわって確かめる（約1分）
//   node scripts/build.mjs && node scripts/check.mjs           全部
//   node scripts/check.mjs shiraberu tooshi osoi kotowari naosu iphone nokosu sumi hiroi futari tsukue  えらんで（組を分けて並べると速い）
// shiraberu: 書類だけの検査／tooshi: 開幕から動画まで／osoi: 遅い回線・途切れる回線／kotowari: 端末の問いかけを断られたとき／naosu: 置き直し・迷ったときの案内・カメラを切られたとき／iphone: iPhone らしい条件（震えない・端末のARがある・遅れる許し・黙って止まる映像・持ち替え・絵の土台が落ちる・調子の控え）／nokosu: 歌を一曲まるごと録る・3:4 の写真・アプリの中の窓・掛け合い・なでる／sumi: めったに重ならない順番と条件（続けて替える・支度の途中で裏へ回る・傾きが途切れる・構えたまま座ったままARへ渡る…）／sanban: 押していた指・歌の頼みの行き先・歩きと持ち替えと板の重なり／miekata: 背景の部屋で寄せる・板をひらく・並ぶとき、顔と体が画面に見えているか／dousa: 首・手・口の動きと、撮る釦／bamen: 二人の場面（ふっとぶ・反撃）／jisaku: 自作の動き（8人・座る腰かけ・歩く足・届かないとき）／hiroi: 画面の大きさ4種／futari: ふたり・三人の吹き出しが隣の頭に掛からない／tsukue: 模擬の机で留まるか（画素で測る）
// kura: 公式の素材蔵に、御霊と背景がいまも在るか（網が要る。名を挙げたときだけ動く。公式が3Dを差し替えると住所が変わる）
import {build} from 'esbuild';
import puppeteer from 'puppeteer-core';
import http from 'node:http';
import {existsSync, readFileSync, statSync, mkdirSync, writeFileSync} from 'node:fs';
import {extname, join} from 'node:path';
import {execFileSync} from 'node:child_process';
import * as THREE from 'three';
import {dai, kura, NE} from './dai.mjs';

const CHROME = process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  DERU = process.env.CHECK_OUT || join(NE, '.kura', 'check');
mkdirSync(DERU, {recursive: true});
const nani = process.argv.slice(2),
  suru = n => !nani.length || nani.includes(n);
let dame = 0;
const hai = (ok, na, soe = '') => {
  if (!ok) dame++;
  console.log(`${ok ? '○' : '✗'} ${na}${soe !== '' ? '　' + soe : ''}`);
  return ok;
};
const KATA = {
  '.html': 'text/html; charset=utf-8',
  '.webp': 'image/webp',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.m4a': 'audio/mp4',
  '.json': 'application/json',
};
const s = http.createServer((q, o) => {
  if (q.url === '/__waku') {
    // 別の住所（localhost）の頁に、許しを付けずにはめ込んだ枠
    o.writeHead(200, {'content-type': KATA['.html']});
    o.end(
      `<!doctype html><link rel=icon href="data:,"><meta name=viewport content="width=device-width"><style>body{margin:0}iframe{border:0;width:100vw;height:100vh}</style><iframe src="http://127.0.0.1:${s.address().port}/index.html#uka"></iframe>`
    );
    return;
  }
  const f = join(NE, decodeURIComponent(new URL(q.url, 'http://x').pathname).replace(/\/$/, '/index.html'));
  if (!f.startsWith(NE) || !existsSync(f) || !statSync(f).isFile()) {
    o.writeHead(404);
    o.end();
    return;
  }
  o.writeHead(200, {'content-type': KATA[extname(f)] || 'application/octet-stream'});
  o.end(readFileSync(f));
});
await new Promise(k => s.listen(0, '127.0.0.1', k));
const machi = (p, ms) => p.evaluate(ms => new Promise(r => setTimeout(r, ms)), ms);
async function hiraku({
  w = 390,
  h = 844,
  d = 2,
  te = true,
  hash = '',
  oboe = {tazuneta: 1, fureta: 1, aruita: 1, tsumanda: 1, utsushita: 1},
  kaisen = {},
  matsu = true,
  mae = null,
  waku = false,
} = {}) {
  const b = await puppeteer.launch({
    executablePath: CHROME,
    headless: 'new',
    args: [
      '--use-angle=metal',
      '--enable-gpu',
      '--ignore-gpu-blocklist',
      '--autoplay-policy=no-user-gesture-required',
      '--disable-background-timer-throttling',
      '--disable-renderer-backgrounding',
    ],
  });
  const p = await b.newPage();
  const ayamari = [];
  await p.setViewport({width: w, height: h, deviceScaleFactor: d, isMobile: te, hasTouch: te});
  p.on('pageerror', e => ayamari.push(e.message));
  p.on('console', m => {
    if (m.type() === 'error') ayamari.push(m.text());
  });
  p.on('response', r => {
    if (r.status() >= 400) ayamari.push(r.status() + ' ' + r.url());
  });
  await kura(p, kaisen);
  if (mae) await p.evaluateOnNewDocument(mae);
  await p.evaluateOnNewDocument(o => {
    try {
      localStorage.setItem('yorishiro2', JSON.stringify(o));
    } catch (e) {}
  }, oboe);
  if (waku) {
    await p.goto(`http://localhost:${s.address().port}/__waku`, {waitUntil: 'domcontentloaded'});
    const f = await p.waitForFrame(f => f.url().includes('/index.html'), {timeout: 20000});
    await f.waitForFunction(() => window.__yori && __yori.S.hito[0] && __yori.S.hito[0].arawaT < 0, {timeout: 40000});
    return {b, p, f, ayamari};
  }
  await p.goto(`http://127.0.0.1:${s.address().port}/index.html${hash}`, {waitUntil: 'domcontentloaded'});
  if (matsu) await p.waitForFunction(() => window.__yori && __yori.S.hito[0] && __yori.S.hito[0].arawaT < 0, {timeout: 40000});
  return {b, p, ayamari};
}
const deta = p =>
  p.waitForFunction(
    () => {
      const m = __yori.S.hito[0];
      return m && m.arawaT < 0 && m.miesou === 1;
    },
    {timeout: 20000}
  );

const MEI = () => JSON.parse(readFileSync(join(NE, 'src/data/meibo.json'), 'utf8'));

// ── 書類だけの検査 ──
function shiraberu() {
  const t = readFileSync(join(NE, 'index.html'), 'utf8'),
    hinagata = readFileSync(join(NE, 'index.template.html'), 'utf8'),
    css = hinagata.slice(hinagata.indexOf('<style>'), hinagata.indexOf('</style>'));
  hai(/<meta charset="utf-8">/i.test(t.slice(0, 300)), '文字の約束が頭にある');
  hai(!/<script[^>]+src=/i.test(t), '外の台本を読まない');
  hai(/connect-src 'self' blob: data: https:\/\/kura\.vibe\.co\.jp;/.test(t), 'つなぐ先が素材蔵だけに限ってある');
  hai(!t.includes('__BUILD__') && !t.includes('/*__APP__*/'), '差し込み口が残っていない', `${(t.length / 1024).toFixed(0)}KB`);
  hai(!/\/Users\/|\/home\/|C:\\Users/.test(t), '手元の道が混ざっていない');
  hai(
    ['og:image', 'og:title', 'twitter:card', 'viewport-fit=cover', 'apple-touch-icon'].every(k => t.includes(k)),
    '共有の札と端末の印'
  );
  const chii = [...css.matchAll(/font(?:-size)?:[^;}]*?(\d+(?:\.\d+)?)px/g)].map(m => +m[1]).filter(v => v < 12);
  hai(!chii.length, '12px 未満の文字が無い', chii.join(','));
  hai(!/#7C7396|#000000|#fff(?:fff)?\b.*background|backdrop-filter/i.test(css), '使わない色・すりガラスが無い');
  const nai = [...t.matchAll(/(?:href|src)="(img\/[^"]+)"|url\((img\/[^)]+)\)/g)].map(m => m[1] || m[2]).filter(f => !existsSync(join(NE, f)));
  hai(!nai.length, '絵がそろっている', nai.join(' '));
  const koe = JSON.parse(readFileSync(join(NE, 'src/data/koe.json'))),
    uta = JSON.parse(readFileSync(join(NE, 'src/data/uta.json'))),
    mei = JSON.parse(readFileSync(join(NE, 'src/data/meibo.json')));
  const kn = mei
    .filter(e => e.id !== 'kanaoni' && e.serifu.some(Boolean))
    .flatMap(e =>
      ['yobu', 'fure', 'tsukue', 'toru', 'nade']
        .filter(k => !koe[e.id] || !koe[e.id][k] || !existsSync(join(NE, 'oto/koe', koe[e.id][k].file)))
        .map(k => e.id + '.' + k)
    );
  hai(!kn.length, '声がそろっている', kn.length ? `足りない ${kn.length}: ${kn.slice(0, 6).join(' ')}…` : `${Object.keys(koe).length}人`);
  const un = uta.filter(u => !existsSync(join(NE, 'oto/uta', u.file)) || !(u.bpm > 0)).map(u => u.id);
  hai(uta.length && !un.length, '歌がそろっている', un.join(' ') || `${uta.length}曲`);
  // 歌は、作品に組み込んで公開するのはよく、曲そのままの単体再配布はだめ。包んでから置く（scripts/tsutsumu.mjs）
  const hadaka = uta
      .filter(u => !u.file.endsWith('.uta') || readFileSync(join(NE, 'oto/uta', u.file)).toString('latin1', 4, 8) === 'ftyp')
      .map(u => u.id),
    oku = (existsSync(join(NE, '.git')) ? execFileSync('git', ['ls-files', 'oto/uta'], {cwd: NE, encoding: 'utf8'}) : '')
      .split('\n')
      .filter(f => /\.(m4a|mp3|wav)$/.test(f));
  hai(!hadaka.length && !oku.length, '歌は、包んだものだけを置いてある', [...hadaka, ...oku].slice(0, 4).join(' '));
  // 掛け合い。二人とも名簿にいて、声の無いはずの御霊のほかは、声がそろっている
  const kake = JSON.parse(readFileSync(join(NE, 'src/data/kakeai.json'), 'utf8')),
    ids = new Set(mei.map(e => e.id)),
    kd = kake.flatMap(k =>
      k.gyou
        .filter(
          g => !ids.has(g.dare) || !k.kumi.includes(g.dare) || !g.s || (g.dare !== 'kanaoni' && (!g.file || !existsSync(join(NE, 'oto/koe', g.file))))
        )
        .map(g => `${k.id}.${g.dare}`)
    );
  hai(kake.length && !kd.length, '掛け合いがそろっている', kd.length ? `足りない ${kd.length}: ${kd.slice(0, 5).join(' ')}` : `${kake.length}場面`);
}

// 傾き → カメラの向き。模擬の机は本体の式の逆を使うので、取り違えていても緑になる。ここでは W3C の行列（Rz(α)Rx(β)Ry(γ)・東北天）から
// じかに起こした向きと突き合わせる。画面の右と上は、持ち替えた角度だけ端末の軸から回る。背面カメラは、画面の裏（−Z）を見ている
async function katamuki() {
  const t = (
    await build({
      stdin: {contents: "export {katamukiQ} from './kamera.js'", resolveDir: join(NE, 'src'), loader: 'js'},
      banner: {js: 'globalThis.addEventListener ||= () => {};'}, // 足あと（ashiato.js）が窓のできごとを聞くので、ここには窓の代わりを置く
      bundle: true,
      write: false,
      format: 'esm',
      logLevel: 'error',
    })
  ).outputFiles[0].text;
  const {katamukiQ} = await import('data:text/javascript;base64,' + Buffer.from(t).toString('base64'));
  const D = Math.PI / 180,
    m = (a, b) => a.map((_, i) => [0, 1, 2].map(j => a[i][0] * b[0][j] + a[i][1] * b[1][j] + a[i][2] * b[2][j])),
    v = (a, x) => a.map(r => r[0] * x[0] + r[1] * x[1] + r[2] * x[2]);
  let zure = 0,
    n = 0;
  for (const muki of [0, 90, 180, 270])
    for (let i = 0; i < 200; i++) {
      const al = (i * 47.3) % 360,
        be = ((i * 31.7) % 360) - 180,
        ga = ((i * 17.9) % 180) - 90,
        [ca, sa, cb, sb, cg, sg] = [al, be, ga].flatMap(x => [Math.cos(x * D), Math.sin(x * D)]),
        R = m(
          m(
            [
              [ca, -sa, 0],
              [sa, ca, 0],
              [0, 0, 1],
            ],
            [
              [1, 0, 0],
              [0, cb, -sb],
              [0, sb, cb],
            ]
          ),
          [
            [cg, 0, sg],
            [0, 1, 0],
            [-sg, 0, cg],
          ]
        ),
        c = Math.cos(muki * D),
        s = Math.sin(muki * D),
        q = katamukiQ(new THREE.Quaternion(), al, be, ga, muki);
      // 東北天 (x,y,z) → 画面の世界（Y が上）(x, z, −y)
      const tadashii = [
        [c, -s, 0],
        [s, c, 0],
        [0, 0, 1],
      ].map(e => {
        const w = v(R, e);
        return [w[0], w[2], -w[1]];
      });
      const e = new THREE.Matrix4().makeRotationFromQuaternion(q).elements;
      tadashii.forEach((a, k) => a.forEach((x, j) => (zure = Math.max(zure, Math.abs(x - e[k * 4 + j])))));
      n++;
    }
  hai(zure < 1e-6, '傾きの式が、W3C の定めた向きと合っている', `${n}通り・ずれ ${zure.toExponential(1)}`);
}

// 鳴らした音が、どの土台で復号したものかを数える（iPhone は、前の土台で復号した音を新しい土台で鳴らすと黙る。机の Chrome は鳴ってしまう）
const OTO_HIKAE = () => {
  const doko = new WeakMap(),
    P = BaseAudioContext.prototype,
    fukugou = P.decodeAudioData,
    d = Object.getOwnPropertyDescriptor(AudioBufferSourceNode.prototype, 'buffer');
  window.__oto = {narashita: 0, chigau: 0};
  P.decodeAudioData = function (a, ok, ng) {
    const kake = b => (doko.set(b, this), b);
    return fukugou.call(this, a, b => ok && ok(kake(b)), ng).then(kake);
  };
  Object.defineProperty(AudioBufferSourceNode.prototype, 'buffer', {
    configurable: true,
    get: d.get,
    set(b) {
      if (doko.has(b)) {
        __oto.narashita++;
        if (doko.get(b) !== this.context) __oto.chigau++;
      }
      d.set.call(this, b);
    },
  });
};

// ── 開幕から写真まで ──
async function tooshi() {
  const {b, p, ayamari} = await hiraku({hash: '#uka', mae: OTO_HIKAE});
  const c = await p.createCDPSession(),
    T = (type, ...q) => c.send('Input.dispatchTouchEvent', {type, touchPoints: q.map(([x, y, id = 0]) => ({x, y, id}))});
  const st = () =>
    p.evaluate(() => {
      const m = __yori.S.nushi,
        ba = __yori.ba,
        g = v => {
          v.project(ba.cam);
          return [(v.x * 0.5 + 0.5) * ba.w, (-v.y * 0.5 + 0.5) * ba.h];
        };
      return {
        ashi: g(m.ne.position.clone()),
        atama: g(m.teppen(m.ne.position.clone())),
        x: m.ne.position.x,
        z: m.ne.position.z,
        muki: m.muki,
        kazu: m.kazu || 0,
        sg: m.shigusaId,
        n: __yori.S.hito.length,
        yori: __yori.heya.yoriTo,
        take: m.take,
      };
    });
  hai(await p.evaluate(() => document.getElementById('kNa').textContent === '宇迦'), '開幕で御霊が立つ');
  await p.screenshot({path: join(DERU, '1-kaimaku.jpg'), type: 'jpeg', quality: 80});
  await p.tap('#heyaE');
  await machi(p, 900);
  await deta(p);
  await machi(p, 2400);
  let a = await st();
  const by = a.atama[1] + (a.ashi[1] - a.atama[1]) * 0.72,
    ky = a.atama[1] + (a.ashi[1] - a.atama[1]) * 0.3;
  hai(await p.evaluate(() => __yori.S.tokoro === 'heya' && !document.getElementById('iruG').hidden), '背景の中で会う');
  await p.screenshot({path: join(DERU, '2-heya.jpg'), type: 'jpeg', quality: 80});
  await T('touchStart', [a.ashi[0], by]);
  await machi(p, 50);
  await T('touchEnd');
  // 声が鳴り、その強弱で口が開いたり閉じたりするか
  const kuchi = await p.evaluate(async () => {
    const m = __yori.S.hito[0],
      L = [],
      t0 = performance.now();
    let koe = false;
    while (performance.now() - t0 < 2300) {
      await new Promise(r => requestAnimationFrame(r));
      koe = koe || __yori.oto.koeIma.has(m);
      L.push(m.kao.kuchi);
    }
    let kai = 0,
      aku = false;
    for (const v of L)
      if (!aku && v > 0.3) {
        aku = true;
        kai++;
      } else if (aku && v < 0.15) aku = false;
    return {koe, kai, max: Math.max(...L)};
  });
  let k = await st();
  hai(k.kazu === a.kazu + 1, '触れるとこたえる');
  hai(kuchi.koe && kuchi.kai >= 2, '声に合わせて口が動く', `${kuchi.kai}度ひらく・いちばん大きくて${kuchi.max.toFixed(2)}`);
  await T('touchStart', [a.ashi[0], by]);
  for (let i = 0; i <= 14; i++) {
    await T('touchMove', [a.ashi[0] + i * 5, by]);
    await machi(p, 16);
  }
  await T('touchEnd');
  await machi(p, 800);
  k = await st();
  hai(Math.abs(k.x - a.x) > 0.02, 'つまむと動く', `${(Math.abs(k.x - a.x) * 100).toFixed(1)}cm`);
  await T('touchStart', [170, k.ashi[1] + 12]);
  await machi(p, 50);
  await T('touchEnd');
  await machi(p, 2600);
  const w = await st();
  hai(Math.abs(w.x - k.x) > 0.02 && !w.sg, 'たたいた所まで歩く');
  await T('touchStart', [60, 300]);
  for (let i = 0; i <= 10; i++) {
    await T('touchMove', [60 + i * 14, 300]);
    await machi(p, 12);
  }
  await T('touchEnd');
  await machi(p, 200);
  const r = await st();
  hai(Math.abs(r.muki - w.muki) > 0.3, '空をなぞると向きが変わる');
  await T('touchStart', [150, 420, 0], [240, 420, 1]);
  for (let i = 0; i <= 10; i++) {
    await T('touchMove', [150 - i * 5, 420, 0], [240 + i * 5, 420, 1]);
    await machi(p, 12);
  }
  await T('touchEnd');
  await machi(p, 300);
  hai((await st()).yori > 1.4, '二本指で寄る');
  await p.evaluate(() => {
    __yori.heya.yoriTo = 1;
  });
  await p.tap('#bShigusa');
  await machi(p, 400);
  hai(await p.evaluate(() => document.querySelectorAll('#nakaS .te').length > 12), 'しぐさの板');
  await p.evaluate(() => [...document.querySelectorAll('#nakaS .te')].find(x => x.textContent === '腰に手').click());
  await machi(p, 900);
  hai((await st()).sg === 'koshi', 'しぐさが動く');
  await p.screenshot({path: join(DERU, '3-shigusa.jpg'), type: 'jpeg', quality: 80});
  for (const [i, n] of [
    [2, '顔'],
    [3, '歌と舞'],
    [5, '置き方'],
  ]) {
    await p.tap(`#danS button:nth-child(${i})`);
    await machi(p, 250);
    hai(await p.evaluate(() => document.querySelectorAll('#nakaS button').length > 2), `${n}の板`);
  }
  if (JSON.parse(readFileSync(join(NE, 'src/data/uta.json'))).length) {
    await p.tap('#danS button:nth-child(3)');
    await machi(p, 250);
    await p.evaluate(() => document.querySelector('#nakaS .uta .te').click());
    const mau = await p
      .waitForFunction(() => __yori.mai.mai && __yori.oto.haku > 3 && __yori.S.nushi.shigusaId === 'mau', {timeout: 9000})
      .then(
        () => true,
        () => false
      );
    hai(mau, '歌うと舞う');
    const shi = await p
      .waitForFunction(() => __yori.mai.shiN >= 0 && __yori.ba.uwa.shiI.some(i => i.ari && i.a > 0.5), {timeout: 12000})
      .then(
        () => true,
        () => false
      );
    hai(shi, '歌詞が出る', shi ? await p.evaluate(() => __yori.mai.u.shi[__yori.mai.shiN][1].replace(/\s+/g, ' ')) : '');
    await p.screenshot({path: join(DERU, '4-mai.jpg'), type: 'jpeg', quality: 80});
    await p.evaluate(() => __yori.utaOwari());
  }
  for (const id of ['sakuya', 'tart']) {
    await p.evaluate(id => __yori.isshoni(__yori.WAKU_BY[id]), id);
    await machi(p, 2300);
  }
  const n = await p.evaluate(() => ({
    n: __yori.S.hito.length,
    x: __yori.S.hito.map(m => {
      const v = m.ne.position.clone().project(__yori.ba.cam);
      return v.x * 0.5 + 0.5;
    }),
  }));
  hai(n.n === 3 && n.x.every(v => v > 0.1 && v < 0.9), '三人で並ぶ', n.x.map(v => v.toFixed(2)).join(' '));
  await p.screenshot({path: join(DERU, '5-sannin.jpg'), type: 'jpeg', quality: 80});
  // 三人とも、目をつぶりかけた所で撮る
  const me = await p.evaluate(() => {
    const L = __yori.S.hito,
      ima = () => L.map(m => m.kao.men.map(f => [...f.inf].map(v => v.toFixed(2)).join()).join('/'));
    for (const m of L) m.kao.set('S', 0, true);
    for (const m of L) m.kao.totonoeru();
    const aita = ima();
    for (const m of L) {
      m.kao.mt = 0.08;
      m.kao.update(0);
    }
    const toji = ima();
    __yori.toru();
    const ato = ima();
    return L.map((m, i) => [toji[i] !== aita[i], ato[i] === aita[i]]);
  });
  hai(
    me.every(([toji, aita]) => toji && aita),
    'まばたきの途中で撮っても、目がひらいている',
    JSON.stringify(me)
  );
  const kara = await p.evaluate(() =>
    __yori.S.hito.flatMap(m =>
      m.mesh
        .filter(o =>
          Object.values(o.morphTargetDictionary || {}).some(i => Object.values(o.geometry.morphAttributes).every(a => !a[i].array.some(v => v)))
        )
        .map(o => o.name)
    )
  );
  hai(!kara.length, '動かす量が 0 の変形を抱えていない', kara.slice(0, 4).join(' '));
  const omote = await p.evaluate(() =>
    __yori.S.hito.map(m => [m.hito.na, m.m.omote.length, m.mesh.length, m.mesh.filter(o => o.material.side === 0).length])
  );
  hai(
    omote.every(([, a, b, c]) => a === b && c > 0),
    '閉じた布や髪は、表だけ描く（名簿の並びが3Dと合っている）',
    omote.map(o => o.join(' ')).join('／')
  );
  await p.waitForFunction(() => !document.getElementById('nokosu').disabled && document.querySelector('#uE img')?.naturalWidth, {timeout: 8000});
  const im = await p.evaluate(() => {
    const i = document.querySelector('#uE img');
    return [i.naturalWidth, i.naturalHeight];
  });
  hai(im[0] >= 1100 && Math.abs(im[1] / im[0] - 4 / 3) < 0.01, '三人の写真は、はじめから 3:4', im.join('×'));
  await p.screenshot({path: join(DERU, '6-shashin.jpg'), type: 'jpeg', quality: 80});
  await p.tap('#uToji');
  await p.tap('#douga');
  await machi(p, 2200);
  await p.tap('#douga');
  await p.waitForFunction(() => document.querySelector('#uE video')?.videoWidth, {timeout: 9000}).catch(() => {});
  const v = await p.evaluate(async () => {
    const v = document.querySelector('#uE video');
    if (!v) return null;
    const b = await (await fetch(v.src)).blob();
    return [b.type, v.videoWidth, v.videoHeight, ((b.size / 1024) | 0) + 'KB'];
  });
  hai(!!v, '動画', v && v.join(' '));
  // 歌を聴いてから、別のアプリへ切り替えて戻り、同じ歌をもう一度
  await p.tap('#uToji');
  const utau = async () => {
    await p.evaluate(() => __yori.utau(__yori.UTA[0]));
    await p.waitForFunction(() => __yori.oto.uta, {timeout: 9000}).catch(() => {});
  };
  await utau();
  await p.evaluate(async () => {
    const ms = t => new Promise(r => setTimeout(r, t));
    let ura = true;
    Object.defineProperty(document, 'hidden', {configurable: true, get: () => ura});
    window.__maeC = __yori.oto.c;
    document.dispatchEvent(new Event('visibilitychange'));
    await ms(400);
    ura = false;
    document.dispatchEvent(new Event('visibilitychange'));
    await ms(300);
    window.__oto = {narashita: 0, chigau: 0};
  });
  await p.tap('#bShigusa');
  await machi(p, 300);
  await utau();
  const o = await p.evaluate(() => ({...__oto, kawatta: __yori.oto.c !== __maeC, jotai: __yori.oto.c.state}));
  hai(o.kawatta && o.narashita > 0 && !o.chigau && o.jotai === 'running', '裏から戻ったら、音の土台を作り直して復号もやり直す', JSON.stringify(o));
  hai(!ayamari.length, '途中で誤りが出ない', ayamari.slice(0, 3).join(' / '));
  await b.close();
}

// ── 遅い回線・途切れる回線 ──
async function osoi() {
  const tatta = (p, doko) =>
    p
      .waitForFunction(doko => __yori.S.tokoro === doko && __yori.S.hito[0] && __yori.S.hito[0].miesou === 1, {timeout: 15000}, doko)
      .then(() => true)
      .catch(() => false);
  {
    const {b, p, ayamari} = await hiraku({hash: '#uka', kaisen: {okure: 2500}, matsu: false});
    await machi(p, 700);
    await p.tap('#heyaE');
    hai((await tatta(p, 'heya')) && !ayamari.length, '遅い回線: 迎えの途中で部屋へ入っても、届いたら立つ', ayamari.slice(0, 2).join(' / '));
    await b.close();
  }
  // つづけて呼ぶ・つづけて替える・待つあいだに戻る。どれも、先に頼んだほうが後から届く
  {
    let okure = () => 0;
    const {b, p, ayamari} = await hiraku({hash: '#uka', kaisen: {okure: f => okure(f)}});
    const yobu = id =>
      p.evaluate(id => {
        document.getElementById('bMitama').click();
        document.querySelector(`#nakaM .kao[data-key="${id}"]`).click();
        [...document.querySelectorAll('#nakaM .kimeru .omo')].pop().click();
        if (!document.getElementById('itaM').hidden) document.querySelector('#itaM [data-toji]').click();
      }, id);
    await p.tap('#heyaE');
    await machi(p, 900);
    await deta(p);
    await yobu('sakuya');
    await p.waitForFunction(() => __yori.S.hito.length === 2, {timeout: 15000});
    await machi(p, 1200);
    okure = f => (f.endsWith('.glb') ? 1500 : 0);
    await yobu('emma');
    await yobu('mami');
    await machi(p, 4500);
    const n = await p.evaluate(() => [__yori.S.hito.length, __yori.S.hito.every(m => Number.isFinite(m.ne.position.x + m.ne.position.z + m.take))]);
    hai(n[0] === 3 && n[1], '遅い回線: つづけて呼んでも、三人まで', `${n[0]}人`);
    const e = await p.evaluate(() => Object.fromEntries(Object.values(__yori.HEYA_BY).map(h => [h.id, h.f])));
    okure = f => (f.startsWith(e.kawabe + '.') ? 1500 : 200);
    await p.evaluate(() => void __yori.heyaKae(__yori.HEYA_BY.kawabe));
    await p.evaluate(() => void __yori.heyaKae(__yori.HEYA_BY.irori));
    await machi(p, 2300);
    hai(await p.evaluate(() => __yori.S.heya === 'irori' && __yori.heya.ima.id === 'irori'), '遅い回線: つづけて背景を替えると、あとのほうになる');
    okure = f => (f.startsWith(e.monzen + '.') ? 900 : 0);
    await p.evaluate(() => {
      __yori.heyaKae(__yori.HEYA_BY.monzen);
      __yori.modoru();
    });
    await machi(p, 1600);
    hai(await p.evaluate(() => __yori.S.tokoro === 'kaimaku' && __yori.ba.haikei === 'yoi'), '遅い回線: 背景を待つあいだに戻ると、開幕のまま');
    await p.addScriptTag({content: await moshiJs()});
    await p.evaluate(() => {
      moshi.hajime();
      __yori.kameraHe();
    });
    await p.waitForFunction(() => __yori.S.mato && !document.getElementById('yobu').disabled, {timeout: 9000}).catch(() => {});
    await p.tap('#yobu');
    await machi(p, 2400);
    okure = () => 1500;
    await yobu('torika');
    await machi(p, 200);
    await p.evaluate(() => __yori.modoru());
    await machi(p, 3500);
    const k = await p.evaluate(() => __yori.S.hito.length);
    hai(k === 1 && !ayamari.length, '遅い回線: 呼ぶ途中で戻っても、開幕は一人', ayamari.slice(0, 2).join(' / ') || `${k}人`);
    await b.close();
  }
  let naotta = false,
    kai = 0;
  const {b, p, ayamari} = await hiraku({hash: '#uka', kaisen: {dame: n => ((kai = n), !naotta)}, matsu: false});
  const fuda = await p
    .waitForFunction(() => !document.getElementById('fumi').hidden && document.querySelector('#fumiN .oshi'), {timeout: 9000})
    .then(() => true)
    .catch(() => false);
  hai(fuda && kai === 3, '途切れる回線: 三度試して、やり直しの札が出る', `${kai}回`);
  naotta = true;
  if (fuda) await p.tap('#fumiN .oshi');
  const ta = ayamari.filter(m => !/Failed to load/.test(m));
  hai((await tatta(p, 'kaimaku')) && !ta.length, '途切れる回線: 直ったあと、札から迎えに行ける', ta.slice(0, 2).join(' / '));
  await b.close();
  // 公式が3Dを差し替えて、住所が変わったとき。電波のせいにせず、ほかの御霊をすすめること
  {
    const uka = MEI().find(e => e.id === 'uka').m.f;
    const {b, p, ayamari} = await hiraku({hash: '#uka', kaisen: {nai: f => f === uka + '.glb'}, matsu: false});
    const fuda = await p
      .waitForFunction(() => /見つかりません/.test(document.getElementById('fumiN').textContent), {timeout: 9000})
      .then(() => true)
      .catch(() => false);
    if (fuda) await p.tap('#fumiN .oshi');
    await p.evaluate(() => document.querySelector('#kRetsu .kao[data-key=oto]').click());
    const ta = ayamari.filter(m => !/404|Failed to load/.test(m));
    hai(fuda && (await tatta(p, 'kaimaku')) && !ta.length, '素材蔵に姿が無いとき: わけを告げて、ほかの御霊を呼べる', ta.slice(0, 2).join(' / '));
    await b.close();
  }
  // 字の書体は、字の区分けごとに分かれて届く。吹き出し・詞・名札・動画の印は絵なので、描いたあとに届いたら描き直すこと。
  // 迎えた御霊の台詞は、言う前から取り寄せておくこと
  {
    let tooru;
    const {b, p, ayamari} = await hiraku({hash: '#uka', kaisen: {shotai: new Promise(ok => (tooru = ok))}});
    await p.evaluate(() => {
      const U = __yori.ba.uwa,
        F = __yori.ba.fuda,
        m = __yori.S.hito[0];
      window.egaku4 = () => {
        U.iu(m, '宇迦', '油揚げは正義。異論は認めないわ', 60);
        U.shi('役に立たない火を');
        U.shirushi(['宇迦']);
        F.na = null;
        F.kaku('宇迦');
      };
      window.utsusu4 = () => [U.fuki.get(m).ita.cv, U.shiI[U.shiN].cv, U.shiruI.cv, F.cv].map(c => c.toDataURL());
      egaku4();
      window.mae4 = utsusu4();
    });
    tooru();
    const saki = await p
      .waitForFunction(
        s =>
          document.fonts.check('700 20px "Shippori Mincho B1"', s + '月蝕綺譚二次創作よりしろ役に立たない火を') &&
          document.fonts.check('800 20px "Shippori Mincho B1"', '宇迦'),
        {timeout: 9000},
        MEI()
          .find(e => e.id === 'uka')
          .serifu.join('')
      )
      .then(() => true)
      .catch(() => false);
    hai(saki, '書体: 迎えた御霊の台詞の字は、まだ言っていない分まで先に届く');
    await machi(p, 400);
    const r = await p.evaluate(() => {
      const ima = utsusu4();
      egaku4();
      const shin = utsusu4();
      return ['吹き出し', '詞', '動画の印', '札'].filter((_, i) => mae4[i] === ima[i] || ima[i] !== shin[i]);
    });
    hai(!r.length && !ayamari.length, '書体: 描いたあとに届いたら、吹き出しも詞も印も札も描き直す', r.join('・') || ayamari.slice(0, 2).join(' / '));
    await b.close();
  }
}

// ── 素材蔵に、いまも在るか（網につながっているとき。名を挙げたときだけ） ──
async function kuraAru() {
  const bg = [...readFileSync(join(NE, 'src/heya.js'), 'utf8').matchAll(/\bf: '(bg_[\w.-]+)'/g)].map(m => m[1]);
  const U = [
    ...MEI().map(e => [e.na, `https://kura.vibe.co.jp/model3d/${e.m.f}.glb`]),
    ...bg.map(f => ['背景', `https://kura.vibe.co.jp/adv/bg/${f}.webp`]),
  ];
  const nai = [];
  await Promise.all(
    [0, 1, 2, 3].map(async k => {
      for (let i = k; i < U.length; i += 4) {
        const r = await fetch(U[i][1], {method: 'HEAD', signal: AbortSignal.timeout(15000)}).catch(e => ({status: e.name}));
        if (r.status !== 200) nai.push(`${U[i][0]} ${r.status} ${U[i][1].split('/').pop()}`);
      }
    })
  );
  hai(!nai.length, '素材蔵に、御霊と背景がすべて在る', nai.length ? nai.join(' / ') : `${U.length}件`);
}

// ── 端末の問いかけを断られたとき ──
async function kotowari() {
  // iPhone の「動作と方向」だけ断られた。カメラは映るので、わけを告げて、画面に留めたまま呼べること
  {
    const {b, p, ayamari} = await hiraku({
      hash: '#uka',
      matsu: false,
      mae: () => {
        DeviceOrientationEvent.requestPermission = async () => 'denied';
        const a = window.addEventListener.bind(window);
        window.addEventListener = (t, ...r) => (t === 'deviceorientation' ? undefined : a(t, ...r));
      },
    });
    await deta(p);
    await p.addScriptTag({content: await moshiJs()});
    await p.evaluate(() => moshi.hajime());
    await p.tap('#hiraku');
    const fuda = await p
      .waitForFunction(() => /机に留まりません/.test(document.getElementById('fumiN').textContent), {timeout: 6000})
      .then(() => true)
      .catch(() => false);
    if (fuda) await p.tap('#fumiN .oshi');
    await p.waitForFunction(() => __yori.S.mato && !document.getElementById('yobu').disabled, {timeout: 9000}).catch(() => {});
    await p.tap('#yobu');
    await machi(p, 1500);
    const tatta = await p.evaluate(() => __yori.S.tokoro === 'kamera' && __yori.S.hito.length === 1 && __yori.kamera.sensorNai);
    hai(fuda && tatta && !ayamari.length, '「動作と方向」を断られても、わけを告げて呼べる', ayamari.slice(0, 2).join(' / '));
    await b.close();
  }
  // カメラを断られた。直し方と、カメラを使わない道を示すこと
  const {b, p, ayamari} = await hiraku({
    hash: '#uka',
    matsu: false,
    mae: () => {
      navigator.mediaDevices.getUserMedia = async () => {
        throw new DOMException('no', 'NotAllowedError');
      };
    },
  });
  await deta(p);
  await p.tap('#hiraku');
  const fuda = await p
    .waitForFunction(() => [...document.querySelectorAll('#fumiN .oshi')].some(e => /使わずに/.test(e.textContent)), {timeout: 6000})
    .then(() => true)
    .catch(() => false);
  if (fuda) await p.evaluate(() => [...document.querySelectorAll('#fumiN .oshi')].find(e => /使わずに/.test(e.textContent)).click());
  const tatta = await p
    .waitForFunction(() => __yori.S.tokoro === 'heya' && __yori.S.hito[0] && __yori.S.hito[0].miesou === 1, {timeout: 12000})
    .then(() => true)
    .catch(() => false);
  hai(fuda && tatta && !ayamari.length, 'カメラを断られても、使わない道で会える', ayamari.slice(0, 2).join(' / '));
  await b.close();
  // ほかの頁にはめ込まれた枠。端末の設定では直らないので、頁を直にひらく道と、カメラを使わない道を示すこと
  {
    const {b, f, ayamari} = await hiraku({waku: true});
    await (await f.$('#hiraku')).tap();
    const fuda = await f
      .waitForFunction(() => /枠の\u200b?中/.test(document.getElementById('fumiN').textContent), {timeout: 6000})
      .then(() => true)
      .catch(() => false);
    const michi = await f.evaluate(() => {
      const o = [...document.querySelectorAll('#fumiN .oshi')].map(e => e.textContent);
      return o.some(t => /ページをひらく/.test(t)) && o.some(t => /使わずに/.test(t));
    });
    hai(fuda && michi && !ayamari.length, '枠にはめ込まれていても、行き止まりにならない', ayamari.slice(0, 2).join(' / '));
    await b.close();
  }
}

// ── 机に留める仕組みの、組み直しと案内 ──
async function naosu() {
  const {b, p, ayamari} = await hiraku({hash: '#uka'});
  await p.addScriptTag({content: await moshiJs()});
  await p.evaluate(() => {
    moshi.hajime();
    // どの映像の一コマで描いているかを控える（本当の机の上の位置へ戻すため）
    const K = __yori.kamera,
      a = K._komaKita.bind(K),
      o = K._otta.bind(K);
    K._komaKita = t => {
      const k = moshi.yomu(K.v),
        m = K.yomi;
      a(t);
      if (!m && K.yomi) K.__k = k;
    };
    K._otta = (k, s) => {
      s.ban = K.__k;
      o(k, s);
    };
    // 御霊の足もとが、本当の机のどこに見えているか（m）。揺れをならすため、まん中の値をとる
    window.__ashi = async m => {
      const X = [],
        Z = [];
      for (let i = 0; i < 9; i++) {
        await new Promise(r => setTimeout(r, 60));
        const v = m.ne.position.clone().project(__yori.ba.cam),
          u = __yori.ba.utsuru.material.uniforms.uKiri.value,
          x = moshi.utsu(K.ima.ban, (1 - u.z) / 2 + u.z * (v.x * 0.5 + 0.5), (1 - u.w) / 2 + u.w * (0.5 - v.y * 0.5));
        X.push(x.x);
        Z.push(x.z);
      }
      return [X, Z].map(a => a.sort((x, y) => x - y)[4]);
    };
  });
  await p.tap('#hiraku');
  await p.waitForFunction(() => __yori.S.mato && !document.getElementById('yobu').disabled, {timeout: 9000});
  await p.tap('#yobu');
  await machi(p, 3500);
  const r = await p.evaluate(async () => {
    const Y = __yori,
      K = Y.kamera,
      m = Y.S.hito[0],
      matsu = ms => new Promise(r => setTimeout(r, ms)),
      osu = (doko, t) => [...document.querySelectorAll(doko)].find(e => t.test(e.textContent)).click();
    const a = await __ashi(m),
      ki = K.ishizue,
      y = K.pos.y;
    document.getElementById('bShigusa').click();
    osu('#itaS [role=tab]', /置き方/);
    osu('#itaS button', /置き直す/);
    await matsu(400);
    const kunda = ki !== K.ishizue,
      taka = K.pos.y / y;
    document.getElementById('yame').click();
    await matsu(1200);
    const b = await __ashi(m);
    return {kunda, taka, zure: Math.hypot(a[0] - b[0], a[1] - b[1]), iru: Y.S.dan === 'iru' && Y.S.hito.length === 1 && m.ne.visible};
  });
  hai(
    r.kunda && r.iru && r.zure < 0.03 && r.taka > 0.7 && r.taka < 1.4,
    '置き直しで礎を組み直し、やめれば元の所に立つ',
    `ずれ${(r.zure * 100).toFixed(1)}cm 高さの比${r.taka.toFixed(2)}`
  );
  // 迷いが続いたら、案内が出る。一瞬では出ない
  const an = await p.evaluate(async () => {
    const K = __yori.kamera,
      T = () => document.getElementById('tsuge').textContent,
      matsu = ms => new Promise(r => setTimeout(r, ms));
    const tomeru = j => {
      for (const [k, v] of [
        ['jotai', j],
        ['moyou', 0.6],
        ['hayai', false],
      ])
        Object.defineProperty(K, k, {configurable: true, get: () => v, set() {}});
    };
    tomeru('otte');
    await matsu(400);
    __yori.tsuge('');
    tomeru('ayau');
    await matsu(700);
    tomeru('otte');
    await matsu(900);
    const chotto = T();
    tomeru('ayau');
    await matsu(4200);
    const zutto = T();
    for (const k of ['jotai', 'moyou', 'hayai']) delete K[k];
    K.jotai = 'otte';
    return {chotto, zutto};
  });
  hai(!an.chotto && /留まりにくい/.test(an.zutto), '迷いが続いたら案内が出る。一瞬では出ない', an.zutto);
  // 端末の側からカメラを切られた
  await p.evaluate(() => {
    const t = __yori.kamera.st.getVideoTracks()[0];
    t.stop();
    t.dispatchEvent(new Event('ended'));
  });
  const fuda = await p
    .waitForFunction(() => /カメラが閉じました/.test(document.getElementById('fumiN').textContent), {timeout: 4000})
    .then(() => true)
    .catch(() => false);
  if (fuda) await p.tap('#fumiN .oshi');
  const tsuzuki = await p
    .waitForFunction(() => __yori.kamera.aita && __yori.kamera.jotai === 'otte' && __yori.S.hito.length === 1, {timeout: 8000})
    .then(() => true)
    .catch(() => false);
  hai(fuda && tsuzuki && !ayamari.length, '途中でカメラを切られたら、告げて、続きから開ける', ayamari.slice(0, 2).join(' / '));
  await b.close();
}

// ── iPhone らしい条件 ──
// 震えない・端末のARがある・共有の窓がある。机の Chrome では通らない道を通す
const IPHONE = () => {
  Object.defineProperty(navigator, 'vibrate', {value: undefined, configurable: true});
  const s = DOMTokenList.prototype.supports,
    c = HTMLAnchorElement.prototype.click;
  DOMTokenList.prototype.supports = function (t) {
    return t === 'ar' ? true : s.call(this, t);
  };
  window.__ar = [];
  HTMLAnchorElement.prototype.click = function () {
    if (this.rel !== 'ar') return c.call(this);
    __ar.push({href: this.href, na: this.download, ko: [...this.children].map(e => e.tagName).join()});
  };
};
// しぐさを選んで「端末のARで置く」を押し、できた USDZ を __usdz に控える（IPHONE と一緒に使う）
const watasu = async (p, shigusa) => {
  const n = await p.evaluate(shigusa => {
    if (!window.__usdz) {
      const u = URL.createObjectURL;
      window.__usdz = [];
      URL.createObjectURL = x => (/usdz/.test(x.type) && __usdz.push(x), u.call(URL, x));
    }
    const m = __yori.S.nushi;
    m.shigusa(shigusa);
    m.kao.set(m.kao.moto);
    return __usdz.length;
  }, shigusa);
  await machi(p, 900);
  await p.evaluate(() => document.getElementById('itaS').hidden && document.getElementById('bShigusa').click());
  await machi(p, 250);
  await osuJi(p, '#danS button', '置き方');
  await machi(p, 200);
  await osuJi(p, '#nakaS button', '端末のARで置く');
  await p.waitForFunction(n => __usdz.length > n, {timeout: 20000}, n);
  await p.evaluate(() => document.querySelector('#fumiN .maru').click());
  await machi(p, 200);
};
// USDZ を three.js の読み手で読み戻し、動きの最初のコマで、いちばん低い所と高い所を測る（m）
const usdJs = async () =>
  (
    await build({
      stdin: {
        contents: `import {AnimationMixer, Vector3} from 'three';
          import {USDLoader} from 'three/examples/jsm/loaders/USDLoader.js';
          window.usdYomu = async b => {
            const g = new USDLoader().parse(await b.arrayBuffer()), x = new AnimationMixer(g);
            for (const k of g.animations) x.clipAction(k).play();
            x.setTime(0);
            g.updateMatrixWorld(true);
            g.ugokasu = t => (x.setTime(t), g.updateMatrixWorld(true)); // t 秒の姿にする
            g.nagasa = g.animations[0].duration;
            return g;
          };
          window.usdTakasa = async b => {
            const g = new USDLoader().parse(await b.arrayBuffer()), x = new AnimationMixer(g), v = new Vector3();
            let a = 1e9, z = -1e9;
            for (const k of g.animations) x.clipAction(k).play();
            x.setTime(0);
            g.updateMatrixWorld(true);
            g.traverse(o => {
              if (o.isMesh) for (let i = 0; i < o.geometry.attributes.position.count; i++) {
                const y = o.getVertexPosition(i, v).applyMatrix4(o.matrixWorld).y;
                a = Math.min(a, y);
                z = Math.max(z, y);
              }
            });
            return [a, z];
          };`,
        resolveDir: NE,
      },
      bundle: true,
      write: false,
      format: 'iife',
      minify: true,
    })
  ).outputFiles[0].text;
const osuJi = (p, doko, ji) =>
  p.evaluate(
    (doko, ji) => {
      const b = [...document.querySelectorAll(doko)].find(b => b.textContent.trim().startsWith(ji));
      if (b) b.click();
      return !!b;
    },
    doko,
    ji
  );
const urahe = (p, h) =>
  p.evaluate(h => {
    Object.defineProperty(document, 'hidden', {value: h, configurable: true});
    document.dispatchEvent(new Event('visibilitychange'));
  }, h);
// 模擬の机で、カメラをひらいて札が置けるまで
async function tsukueHe(p, {yobu = false} = {}) {
  await p.addScriptTag({content: await moshiJs()});
  await p.evaluate(() => moshi.hajime());
  await machi(p, 300);
  await p.tap('#hiraku');
  await p.waitForFunction(() => __yori.S.mato && !document.getElementById('yobu').disabled, {timeout: 12000});
  if (!yobu) return;
  await p.tap('#yobu');
  await p.waitForFunction(() => __yori.S.hito[0] && __yori.S.hito[0].arawaT < 0 && __yori.S.hito[0].miesou === 1, {timeout: 9000});
}
async function iphone() {
  const sagyou = [
    // 壊れたリンクから来た・触れたときの音・呼んですぐ戻る
    async () => {
      const {b, p, ayamari} = await hiraku({hash: '#%E5%AE%87%E8%BF', mae: IPHONE});
      hai(await p.evaluate(() => __yori.S.hito.length === 1 && document.getElementById('fumi').hidden), '壊れたリンクからでも、御霊が立つ');
      const oto = await p.evaluate(async () => {
        const o = __yori.oto,
          a = o.narasu.bind(o),
          L = [];
        o.narasu = (k, ...r) => (L.push(k), a(k, ...r));
        __yori.kotae(__yori.S.hito[0]);
        await new Promise(r => setTimeout(r, 300));
        o.narasu = a;
        return L;
      });
      hai(oto.join() === 'fureru', '震えない端末で触れても、余計な音が鳴らない', oto.join());
      await tsukueHe(p);
      await p.evaluate(() => {
        __yori.yobu();
        setTimeout(() => __yori.modoru(), 100);
      });
      await machi(p, 2600);
      const m = await p.evaluate(() => {
        const L = __yori.S.hito,
          v = L[0] && L[0].ne.position.clone().project(__yori.ba.cam);
        return {n: L.length, x: v ? v.x : 9, mie: !!L[0] && L[0].ne.visible && L[0].miesou === 1, doko: __yori.S.tokoro};
      });
      hai(
        m.n === 1 && m.mie && Math.abs(m.x) < 0.35 && m.doko === 'kaimaku' && !ayamari.length,
        '呼んですぐ戻っても、開幕の真ん中に立っている',
        JSON.stringify(m)
      );
      await b.close();
    },
    // 端末のAR。支度のあいだに裏へ回っても消えず、押せばカメラを閉じて渡り、戻れば続きから
    async () => {
      const {b, p, ayamari} = await hiraku({hash: '#uka', mae: IPHONE});
      await tsukueHe(p, {yobu: true});
      const susumu = async () => {
        await p.tap('#bShigusa');
        await machi(p, 250);
        await osuJi(p, '#danS button', '置き方');
        await machi(p, 200);
        return osuJi(p, '#nakaS button', '端末のARで置く');
      };
      await susumu();
      await machi(p, 200);
      await urahe(p, true);
      await machi(p, 120);
      await urahe(p, false);
      const nokoru = await p
        .waitForFunction(() => [...document.querySelectorAll('#fumiN .oshi')].some(e => /ARをひらく/.test(e.textContent)), {timeout: 9000})
        .then(() => true)
        .catch(() => false);
      await osuJi(p, '#fumiN .oshi', 'ARをひらく');
      await machi(p, 400);
      const a = await p.evaluate(() => ({ar: __ar, aita: __yori.kamera.aita, fuda: !document.getElementById('fumi').hidden}));
      const u = a.ar[0] || {};
      const kata = u.href
        ? await p.evaluate(async h => {
            const b = await fetch(h.split('#')[0]).then(
              r => r.blob(),
              () => null
            );
            return b && [b.type, (b.size / 1024) | 0];
          }, u.href)
        : null;
      hai(
        nokoru && a.ar.length === 1 && /^blob:/.test(u.href) && u.ko === 'IMG' && !a.aita && a.fuda && (!kata || kata[0] === 'model/vnd.usdz+zip'),
        '端末のARへ渡せる（支度中に裏へ回っても消えない）',
        JSON.stringify({nokoru, n: a.ar.length, ko: u.ko, na: u.na, kata, aita: a.aita})
      );
      await urahe(p, true);
      await machi(p, 200);
      await urahe(p, false);
      await machi(p, 200);
      await osuJi(p, '#fumiN .oshi', 'カメラをひらく');
      const modotta = await p
        .waitForFunction(() => __yori.kamera.aita && __yori.kamera.jotai === 'otte' && __yori.S.hito.length === 1, {timeout: 9000})
        .then(() => true)
        .catch(() => false);
      hai(modotta && !ayamari.length, '端末のARから戻ると、続きからひらける', ayamari.slice(0, 2).join(' / '));
      await b.close();
    },
    // 切れたとは言わずに、映像だけが止まる
    async () => {
      const {b, p, ayamari} = await hiraku({hash: '#uka', mae: IPHONE});
      await tsukueHe(p, {yobu: true});
      await p.evaluate(() => moshi.tomeru());
      const t = Date.now(),
        fuda = await p
          .waitForFunction(() => /カメラが閉じました/.test(document.getElementById('fumiN').textContent), {timeout: 6000})
          .then(() => true)
          .catch(() => false);
      hai(fuda && !ayamari.length, '映像が黙って止まったら、わけを告げる', `${((Date.now() - t) / 1000).toFixed(1)}秒`);
      await b.close();
    },
    // 端末が「いまは止めている」と言っていても、絵が来ているあいだは切らない。まっ黒なコマばかりなら告げる
    async () => {
      const {b, p, ayamari} = await hiraku({hash: '#uka', mae: IPHONE});
      await tsukueHe(p, {yobu: true});
      await p.evaluate(() => Object.defineProperty(__yori.kamera.suji, 'muted', {configurable: true, get: () => true}));
      await machi(p, 3200);
      const kiranai = await p.evaluate(() => __yori.kamera.aita && document.getElementById('fumi').hidden);
      await p.evaluate(() => Object.defineProperty(__yori.kamera.akari, 'l', {configurable: true, get: () => 0.01, set() {}}));
      const kiru = await p
        .waitForFunction(() => /カメラが閉じました/.test(document.getElementById('fumiN').textContent), {timeout: 6000})
        .then(() => true)
        .catch(() => false);
      hai(kiranai && kiru && !ayamari.length, '止めていると言われても絵が来ていれば切らず、まっ黒なら告げる', JSON.stringify({kiranai, kiru}));
      await b.close();
    },
    // 歌ごと録る（机の上）。歌が途中で止まれば、録るのもそこまで。録っている途中で裏へ回っても、戻りの札は写しを閉じてから
    async () => {
      const {b, p, ayamari} = await hiraku({hash: '#torika', mae: IPHONE});
      await tsukueHe(p, {yobu: true});
      const utsushi = () =>
          p
            .waitForFunction(() => !document.getElementById('utsushi').hidden && document.querySelector('#uE video')?.videoWidth, {timeout: 9000})
            .then(() => true)
            .catch(() => false),
        roku = () => p.evaluate(() => document.getElementById('ne').classList.contains('roku'));
      await p.evaluate(() => {
        __yori.S.utaRoku = true;
        __yori.utau(__yori.UTA.find(u => u.id === 'nigai_niwa'));
      });
      await p.waitForFunction(() => __yori.mai.mai && document.getElementById('ne').classList.contains('roku'), {timeout: 12000}).catch(() => {});
      await machi(p, 2500);
      const hajime = await roku();
      await p.evaluate(() => __yori.utaOwari());
      const nokoru = await utsushi();
      hai(hajime && nokoru && !(await roku()), '歌ごと録っていて歌が止まったら、録るのもそこまで', JSON.stringify({hajime, nokoru}));
      await osuJi(p, '#utsushi button', 'もどる');
      await machi(p, 400);
      await p.evaluate(() => {
        __yori.S.utaRoku = false;
        document.getElementById('douga').click();
      });
      await machi(p, 1700);
      await urahe(p, true);
      await machi(p, 200);
      await urahe(p, false);
      const mieru = await utsushi();
      await machi(p, 500);
      const kasanari = await p.evaluate(() => !document.getElementById('fumi').hidden);
      await osuJi(p, '#utsushi button', 'もどる');
      await machi(p, 400);
      const okaeri = await p.evaluate(() => /おかえりなさい/.test(document.getElementById('fumiN').textContent));
      hai(
        mieru && !kasanari && okaeri && !ayamari.length,
        '録っている途中で裏へ回ったら、写しを先に見せ、戻りの札はそのあと',
        JSON.stringify({mieru, kasanari, okaeri, ayamari: ayamari.slice(0, 2)})
      );
      await b.close();
    },
    // 許しの返事が遅れて届く。そのあいだに部屋で遊んでいたら、画面を奪わない
    async () => {
      const {b, p, ayamari} = await hiraku({hash: '#uka', mae: IPHONE});
      await p.addScriptTag({content: await moshiJs()});
      await p.evaluate(() => {
        moshi.hajime();
        const g = navigator.mediaDevices.getUserMedia;
        navigator.mediaDevices.getUserMedia = async c => {
          await new Promise(r => setTimeout(r, 17500));
          window.__todoita = (await g(c)).getVideoTracks()[0];
          return new MediaStream([__todoita]);
        };
      });
      await p.tap('#hiraku');
      await p.waitForFunction(() => [...document.querySelectorAll('#fumiN .oshi')].some(e => /使わずに/.test(e.textContent)), {timeout: 16000});
      await osuJi(p, '#fumiN .oshi', 'カメラを使わずに会う');
      await p.waitForFunction(() => __yori.S.tokoro === 'heya' && __yori.S.hito[0].miesou === 1, {timeout: 8000});
      await p.waitForFunction(() => window.__todoita, {timeout: 9000});
      await machi(p, 900);
      const r = await p.evaluate(() => ({
        doko: __yori.S.tokoro,
        aita: __yori.kamera.aita,
        te: __todoita.readyState,
        fuda: document.getElementById('fumi').hidden,
      }));
      hai(
        r.doko === 'heya' && !r.aita && r.te === 'ended' && r.fuda && !ayamari.length,
        '遅れて届いた許しは、部屋の遊びを奪わず、カメラも手放す',
        JSON.stringify(r)
      );
      await b.close();
    },
    // 録っている途中で、端末を横にする
    async () => {
      const {b, p, ayamari} = await hiraku({hash: '#uka', mae: IPHONE});
      await tsukueHe(p, {yobu: true});
      await p.tap('#douga');
      await machi(p, 1500);
      await p.evaluate(() => moshi.mochikae());
      await p.setViewport({width: 844, height: 390, deviceScaleFactor: 2, isMobile: true, hasTouch: true});
      await p.waitForFunction(() => document.querySelector('#uE video')?.videoWidth, {timeout: 9000}).catch(() => {});
      await p.waitForFunction(() => __yori.kamera.jotai === 'otte' && __yori.kamera.vw > __yori.kamera.vh, {timeout: 9000}).catch(() => {});
      await machi(p, 700);
      const r = await p.evaluate(() => {
        const m = __yori.S.hito[0],
          v = m.ne.position.clone().project(__yori.ba.cam),
          d = document.querySelector('#uE video');
        return {
          jotai: __yori.kamera.jotai,
          x: +(v.x * 0.5 + 0.5).toFixed(2),
          y: +(0.5 - v.y * 0.5).toFixed(2),
          d: d && [d.videoWidth, d.videoHeight, +d.duration.toFixed(1)],
        };
      });
      hai(
        r.jotai === 'otte' && r.x > 0.05 && r.x < 0.95 && r.y > 0.05 && r.y < 1.05 && r.d && r.d[1] > r.d[0] && !ayamari.length,
        '録っている途中で横にしても、そこまでが残り、御霊も目の前にいる',
        JSON.stringify(r)
      );
      await b.close();
    },
    // 絵の土台（WebGL）が、端末の都合で落ちる。戻れば続きから、戻らなければ告げる。様子は、調子の控えに残る
    async () => {
      const {b, p, ayamari} = await hiraku({hash: '#uka', mae: IPHONE});
      await tsukueHe(p, {yobu: true});
      const dodai = na =>
        p.evaluate(na => {
          window.__gl = window.__gl || __yori.ba.r.getContext().getExtension('WEBGL_lose_context');
          window.__koma = __yori.kamera.shirabe.koma;
          __gl[na]();
        }, na);
      const tsuzuku = () =>
        p
          .waitForFunction(() => __yori.kamera.shirabe.koma > __koma + 12 && __yori.kamera.jotai === 'otte', {timeout: 6000})
          .then(() => true)
          .catch(() => false);
      let n = 0;
      for (let i = 0; i < 3; i++) {
        await dodai('loseContext');
        await machi(p, 1000);
        await dodai('restoreContext');
        n += await tsuzuku();
        await machi(p, 500);
      }
      const mieru = await p.evaluate(() => {
        const c = __yori.ba.yaku(196, 424),
          d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data,
          iro = new Set();
        for (let i = 0; i < d.length; i += 4) iro.add(((d[i] >> 4) << 8) | ((d[i + 1] >> 4) << 4) | (d[i + 2] >> 4));
        return iro.size;
      });
      hai(n === 3 && mieru > 120, '絵の土台が落ちても、戻れば続きから追える', `${n}/3回 色${mieru}`);
      await dodai('loseContext');
      const fuda = await p
        .waitForFunction(() => /絵が止まりました/.test(document.getElementById('fumiN').textContent), {timeout: 6000})
        .then(() => true)
        .catch(() => false);
      await dodai('restoreContext');
      const kieta = (await tsuzuku()) && (await p.evaluate(() => document.getElementById('fumi').hidden));
      hai(fuda && kieta, '絵の土台が戻らないときは告げ、戻ったら札をひっこめる', JSON.stringify({fuda, kieta}));
      const hikae = await p.evaluate(async () => {
        let s = '';
        Object.defineProperty(navigator, 'clipboard', {value: {writeText: async t => (s = t)}, configurable: true});
        document.getElementById('chouB').click();
        document.querySelector('#fumiN .moji').click();
        await new Promise(r => setTimeout(r, 200));
        return {s, na: document.querySelector('#fumiN .moji').textContent};
      });
      hai(
        ['版 ', 'AppleWebKit', '描く画素', '迎えた uka', 'カメラ ', '場 kamera/iru', '絵の土台が落ちた', '絵の土台が戻った'].every(k =>
          hikae.s.includes(k)
        ) &&
          !/blob:|data:/.test(hikae.s) &&
          /写しました/.test(hikae.na) &&
          !ayamari.length,
        '調子の控えを写せる',
        `${hikae.s.split('\n').length}行${ayamari.length ? ' ' + ayamari.slice(0, 2).join(' / ') : ''}`
      );
      await b.close();
    },
  ];
  await Promise.all(sagyou.map(f => f().catch(e => hai(false, '検めが途中で止まった（iphone）', e.message))));
}

// ── 写しと、ふたりの間 ──
async function nokosu() {
  const heyaHe = async (p, id) => {
    await p.evaluate(id => (id ? __yori.erabu(__yori.WAKU_BY[id]) : 0), id);
    if (id) await p.waitForFunction(id => __yori.S.hito[0] && __yori.S.hito[0].hito.id === id && __yori.S.hito[0].arawaT < 0, {timeout: 20000}, id);
    await p.tap('#heyaE');
    await p.waitForFunction(() => __yori.S.tokoro === 'heya' && __yori.S.hito[0] && __yori.S.hito[0].miesou === 1, {timeout: 12000});
  };
  const sagyou = [
    // 歌を一曲まるごと
    async () => {
      const {b, p, ayamari} = await hiraku({hash: '#torika'});
      await heyaHe(p);
      await machi(p, 600);
      const u = await p.evaluate(() => {
        const u = __yori.UTA.find(u => u.id === 'nigai_niwa');
        __yori.S.utaRoku = true;
        __yori.utau(u);
        return {sec: u.sec, shi: u.shi.length};
      });
      await p.waitForFunction(() => document.getElementById('ne').classList.contains('roku'), {timeout: 9000}).catch(() => {});
      await machi(p, 3000);
      const jama = await p.evaluate(
        () => ['modoru', 'bMitama', 'bShigusa'].filter(id => { const e = document.getElementById(id), c = getComputedStyle(e); return c.visibility !== 'hidden' && +c.opacity > 0.1 && e.getBoundingClientRect().width > 0; }) // prettier-ignore
      );
      await p.waitForFunction(() => document.querySelector('#uE video')?.videoWidth, {timeout: 40000}).catch(() => {});
      const v = await p.evaluate(async () => {
        const v = document.querySelector('#uE video');
        if (!v) return null;
        const bl = await (await fetch(v.src)).blob(),
          c = new AudioContext(),
          d = await c.decodeAudioData(await bl.arrayBuffer()).catch(() => null),
          x = d && d.getChannelData(0),
          n = d && d.sampleRate;
        const oto = [];
        for (let i = 0; d && i + n <= x.length; i += n) {
          let s = 0;
          for (let j = i; j < i + n; j++) s += x[j] * x[j];
          oto.push(Math.sqrt(s / n));
        }
        return {kata: bl.type, mb: bl.size / 1048576, w: v.videoWidth, h: v.videoHeight, sec: d ? d.duration : 0, oto};
      });
      const naru = v ? v.oto.slice(3, Math.floor(u.sec)).filter(x => x > 0.01).length : 0;
      hai(
        v && v.sec > u.sec + 1 && v.sec < u.sec + 7 && naru > u.sec - 6,
        '歌を一曲まるごと、音の入った動画に残せる',
        v && `${v.kata.split(';')[0]} ${v.w}×${v.h} ${v.sec.toFixed(1)}秒 ${v.mb.toFixed(1)}MB 音のある秒${naru}`
      );
      hai(!jama.length && !ayamari.length, '録っているあいだ、釦が画面に残らない', [...jama, ...ayamari].slice(0, 3).join(' / '));
      await b.close();
    },
    // 話す相手の印と、歌の板から呼ぶ
    async () => {
      const {b, p, ayamari} = await hiraku({
        hash: '#uka',
        kaisen: {okure: f => (f.startsWith('benten') ? 1500 : f.startsWith('sakuya') ? 3200 : 0)},
      });
      await heyaHe(p);
      await p.tap('#bMitama');
      await machi(p, 500);
      const en = await p.evaluate(() => [
        ...new Set([...document.querySelectorAll('#nakaM .kao')].filter(b => b.querySelector('.en')).map(b => b.dataset.key)),
      ]); // いちばん上の「縁のある御霊」の列と、里の列の両方に出る
      await p.screenshot({path: join(DERU, '6-en.jpg'), type: 'jpeg', quality: 80});
      // 先に呼んだ別の御霊が、歌い手より先に着いても、歌の約束は消えない
      await p.evaluate(() => document.querySelector('#nakaM [data-key="benten"]').click());
      await osuJi(p, '#nakaM .kimeru .oshi', 'いっしょに呼ぶ');
      await machi(p, 300);
      await p.tap('#bShigusa');
      await machi(p, 250);
      await osuJi(p, '#danS button', '歌と舞');
      await machi(p, 200);
      await osuJi(p, '#nakaS .te', '無用の火');
      await machi(p, 500);
      const shirase = await p.evaluate(() => document.querySelector('#nakaM .kimeru').textContent.replace(/[\u200b\u2060]/g, ''));
      await osuJi(p, '#nakaM .kimeru .oshi', 'いっしょに呼ぶ');
      const utau = await p
        .waitForFunction(() => __yori.S.hito.length === 3 && __yori.mai.mai && __yori.oto.uta && __yori.oto.uta.u.na === '無用の火', {timeout: 20000})
        .then(() => true)
        .catch(() => false);
      hai(
        en.join() === 'izuna' && /無用の火/.test(shirase) && utau && !ayamari.length,
        '話す相手に印が付き、歌の板から呼ぶと、来たらそのまま歌う',
        JSON.stringify({en, shirase: shirase.slice(0, 40), utau})
      );
      await b.close();
    },
    // 3:4 の写真・アプリの中の窓
    async () => {
      const {b, p, ayamari} = await hiraku({
        hash: '#uka',
        mae: () => {
          Object.defineProperty(navigator, 'userAgent', {
            get: () =>
              'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Safari Line/15.6.0',
          });
          delete Navigator.prototype.share;
          delete Navigator.prototype.canShare;
        },
      });
      await p.tap('#hiraku');
      await p.waitForFunction(() => !document.getElementById('fumi').hidden, {timeout: 5000}).catch(() => {});
      const soto = await p.evaluate(() => /窓/.test(document.getElementById('fumiN').textContent) && !__yori.kamera.aita);
      await osuJi(p, '#fumiN .oshi', 'カメラを使わずに会う');
      await p.waitForFunction(() => __yori.S.tokoro === 'heya' && __yori.S.hito[0].miesou === 1, {timeout: 12000});
      await machi(p, 600);
      await p.evaluate(() => __yori.toru());
      const sun = () => p.waitForFunction(() => { const i = document.querySelector('#uE img'); return i && i.naturalWidth && [i.naturalWidth, i.naturalHeight, i.src]; }, {timeout: 9000}).then(h => h.jsonValue()); // prettier-ignore
      const a = await sun();
      await p.evaluate(() => document.getElementById('kiriB').click());
      await p
        .waitForFunction(s => document.querySelector('#uE img').src !== s && document.querySelector('#uE img').naturalWidth, {timeout: 9000}, a[2])
        .catch(() => {});
      const c = await sun();
      hai(Math.abs(c[0] / c[1] - 0.75) < 0.01 && a[1] / a[0] > 1.5, '写真を 3:4 に切れる', `${a[0]}×${a[1]} → ${c[0]}×${c[1]}`);
      const s = await p.evaluate(() => {
        const mie = id => {
          const e = document.getElementById(id);
          return !!e && e.getBoundingClientRect().height > 0;
        };
        if (mie('nokosu')) document.getElementById('nokosu').click();
        return {soto: mie('uSoto'), hi: document.getElementById('uHi').textContent, ji: document.getElementById('tsuge').textContent};
      });
      hai(
        soto && s.soto && !/保存しました|残しました/.test(s.ji + s.hi) && !ayamari.length,
        'アプリの中の窓では、残せたと言わず、外のブラウザをすすめる',
        s.hi
      );
      // 歌のあいだに 3:4 で撮る: 詞を切り口の内側へ寄せた一枚を焼き、画面の詞はもとの所へ戻す
      await p.tap('#uToji');
      await p.evaluate(() => __yori.utau(__yori.UTA[0]));
      await p.waitForFunction(() => __yori.mai.shiN >= 1 && __yori.ba.uwa.shiI.some(i => i.ari && i.a > 0.9), {timeout: 15000});
      const shi = await p.evaluate(() => {
        const {ba} = __yori,
          u = ba.uwa,
          yose = u.shiYose.bind(u),
          yaku = ba.yaku.bind(ba),
          doko = () => u.shiI.filter(i => i.m.visible).map(i => [Math.round(i.m.position.x), Math.round(u.h - i.m.position.y - i.bh / 2)]),
          o = {mae: doko(), yaita: []};
        u.shiYose = ue => {
          o.ue = ue;
          const f = yose(ue);
          return f && (() => (f(), (o.ato = doko())));
        };
        ba.yaku = (...a) => (o.yaita.push(doko()), yaku(...a));
        __yori.toru();
        u.shiYose = yose;
        ba.yaku = yaku;
        return o;
      });
      const naka = shi.yaita[1] || [];
      hai(
        shi.yaita.length === 2 && naka.length && naka.every(v => v[1] >= shi.ue && v[1] < shi.ue + 40) && String(shi.mae) === String(shi.ato),
        '3:4 の写真で、歌の詞が切り口で欠けない',
        `切り口 ${Math.round(shi.ue)}px・詞 ${shi.mae.map(v => v[1])} → ${naka.map(v => v[1])}px`
      );
      await b.close();
    },
    // 掛け合い・なでる
    async () => {
      const {b, p, ayamari} = await hiraku({hash: '#izuna'});
      await heyaHe(p);
      await p.evaluate(() => {
        window.__iu = [];
        const u = __yori.ba.uwa,
          a = u.iu.bind(u);
        u.iu = (m, na, s, sec) => (__iu.push([m.hito.id, s, +performance.now().toFixed(0)]), a(m, na, s, sec));
        __yori.isshoni(__yori.WAKU_BY.uka);
      });
      const kake = JSON.parse(readFileSync(join(NE, 'src/data/kakeai.json'), 'utf8')).filter(k => k.kumi.includes('izuna') && k.kumi.includes('uka'));
      await p
        .waitForFunction(
          G => G.some(s => __iu.some(x => x[1] === s)),
          {timeout: 14000},
          kake.map(k => k.gyou[k.gyou.length - 1].s)
        )
        .catch(() => {});
      const L = await p.evaluate(() => __iu.slice()),
        k = kake.find(k => k.gyou.every((g, i) => L[L.length - k.gyou.length + i] && L[L.length - k.gyou.length + i][1] === g.s)),
        naze = L.map(x => x[0] + '「' + x[1].slice(0, 9) + '」').join(' ');
      hai(!!k && k.gyou.every((g, i) => L[L.length - k.gyou.length + i][0] === g.dare), 'そろうと、ふたりで言葉をかわす', naze);
      // 頭をなでる。三度で、なでられた言葉が出る
      await p.evaluate(() => {
        __yori.modoru();
      });
      await machi(p, 900);
      await p.tap('#heyaE');
      await p.waitForFunction(() => __yori.S.tokoro === 'heya' && __yori.S.hito.length === 1 && __yori.S.hito[0].miesou === 1, {timeout: 12000});
      await machi(p, 1200);
      const c = await p.createCDPSession(),
        T = (type, ...q) => c.send('Input.dispatchTouchEvent', {type, touchPoints: q.map(([x, y]) => ({x, y, id: 0}))});
      await p.evaluate(() => (window.__iu.length = 0));
      const at = await p.evaluate(() => {
        const m = __yori.S.hito[0],
          v = m.atamaPos(m.ne.position.clone()).project(__yori.ba.cam);
        return [(v.x * 0.5 + 0.5) * __yori.ba.w, (-v.y * 0.5 + 0.5) * __yori.ba.h];
      });
      await T('touchStart', at);
      // 混んでいると、来たときのあいさつが遅れて重なる。話し終わるまで待ってからこたえるので、なでられた言葉が出るまで続ける
      for (let i = 0; i < 600 && !(i % 20 === 19 && (await p.evaluate(() => __iu.some(x => x[1] === __yori.S.hito[0].hito.serifu[4])))); i++) {
        await T('touchMove', [at[0] + Math.sin(i * 0.42) * 20, at[1] - 4]);
        await machi(p, 16);
      }
      await T('touchEnd');
      await machi(p, 300);
      const n = await p.evaluate(() => ({L: __iu.map(x => x[1]), s: __yori.S.hito[0].hito.serifu[4]}));
      hai(n.L.includes(n.s) && !ayamari.length, 'なでると、なでられた言葉でこたえる', n.L.join('／').slice(0, 60) || ayamari.slice(0, 2).join(' / '));
      await b.close();
    },
  ];
  await Promise.all(sagyou.map(f => f().catch(e => hai(false, '検めが途中で止まった（nokosu）', e.message))));
}

// ── 隅 ──
// めったに重ならない順番と条件。どれも、GPT-6.3 の査読で見つかり、直す前の版で落ちるのを見てから足した
// 本体が待つ 12秒（許しの返事）と 6秒（はじめのコマ）は縮める。待つ順番は変わらない
const HAYAME = (haya = 900) => {
  const s = window.setTimeout.bind(window);
  window.setTimeout = (f, ms, ...a) => s(f, ms === 12000 || ms === 6000 ? haya : ms, ...a);
};
// 歌だけを遅らせる・落とす（__utaOkure: ミリ秒・__utaDame: 届かない）
const UTA_KAISEN = () => {
  const f = window.fetch.bind(window);
  window.fetch = async (...a) => {
    if (String(a[0]).endsWith('.uta')) {
      if (window.__utaOkure) await new Promise(r => setTimeout(r, window.__utaOkure));
      if (window.__utaDame) throw new TypeError('offline');
    }
    return f(...a);
  };
};
// 細かな場面の検査で使い回す部品
const heyaHe = async p => {
    await p.tap('#heyaE');
    await p.waitForFunction(() => __yori.S.tokoro === 'heya' && __yori.S.hito[0] && __yori.S.hito[0].arawaT < 0, {timeout: 12000});
  },
  dougaOsu = p => p.evaluate(() => document.getElementById('douga').click()),
  owari = async (b, ok, na, soe, ayamari) => {
    const a = ayamari.filter(m => !/Failed to load/.test(m));
    hai(ok && !a.length, na, a.length ? a.slice(0, 2).join(' / ') : soe);
    await b.close();
  },
  // 許しの返事を遅らせる。届いた映像の筋は __suji に控える
  okureru = (p, ms) =>
    p.evaluate(ms => {
      moshi.hajime();
      const g = navigator.mediaDevices.getUserMedia;
      window.__suji = [];
      navigator.mediaDevices.getUserMedia = async c => {
        await new Promise(r => setTimeout(r, ms));
        const st = await g(c);
        __suji.push(st.getVideoTracks()[0]);
        return st;
      };
    }, ms),
  // 足もとが、画面のどこに見えているか（0〜1）
  doko = p =>
    p.evaluate(() => {
      const v = __yori.S.hito[0].ne.position.clone().project(__yori.ba.cam);
      return [v.x * 0.5 + 0.5, 0.5 - v.y * 0.5].map(x => +x.toFixed(3));
    });
// 一度に五つまで並べて回す（ひらきすぎると、遅さのせいで落ちる）。YARU=2,5 で、その番号だけ
async function narabete(sagyou, na) {
  const yaru = (process.env.YARU || '').split(',').filter(Boolean).map(Number),
    l = sagyou.map((f, i) => [f, i + 1]).filter(([, n]) => !yaru.length || yaru.includes(n));
  await Promise.all(
    [0, 1, 2, 3, 4].map(async () => {
      while (l.length) {
        const [f, n] = l.shift();
        await f().catch(e => hai(false, `検めが途中で止まった（${na} の ${n}番目）`, e.message));
      }
    })
  );
}
async function sumi() {
  const sagyou = [
    // 「替わる」を続けて頼む
    async () => {
      let okure = () => 0;
      const {b, p, ayamari} = await hiraku({hash: '#uka', kaisen: {okure: f => okure(f)}});
      await heyaHe(p);
      const sakuya = MEI().find(e => e.id === 'sakuya').m.f;
      okure = f => (f.startsWith(sakuya) ? 1500 : 0);
      await p.evaluate(() => void __yori.irekae(__yori.WAKU_BY.sakuya));
      await machi(p, 150);
      await p.evaluate(() => void __yori.irekae(__yori.WAKU_BY.dan));
      // 立つのを見届けてから、遅れて着くほうが押し出さないかを、しばらく見る
      const tatsu = async k => {
        await p.waitForFunction(k => __yori.S.hito.length === 1 && __yori.S.hito[0].waku.key === k, {timeout: 15000}, k).catch(() => {});
        await machi(p, 2600);
        return p.evaluate(() => __yori.S.hito.map(m => m.waku.key).join('・'));
      };
      const a = await tatsu('dan');
      // 入れ替わりの途中（前の一人が還り、次がまだ立っていない間）に、また替える
      okure = () => 0;
      await p.evaluate(async () => {
        __yori.irekae(__yori.WAKU_BY.emma);
        for (let i = 0; i < 900 && __yori.S.hito.length; i++) await new Promise(r => setTimeout(r, 5));
        __yori.irekae(__yori.WAKU_BY.uka);
      });
      const c = await tatsu('uka');
      await owari(b, a === 'dan' && c === 'uka', '「替わる」を続けて頼むと、あとに選んだ御霊が残る', `${a} → ${c}`, ayamari);
    },
    // 机にもういる御霊を、下の列でまた選ぶ
    async () => {
      const {b, p, ayamari} = await hiraku({hash: '#uka'});
      await tsukueHe(p, {yobu: true});
      await p.evaluate(() => void __yori.isshoni(__yori.WAKU_BY.sakuya));
      await p.waitForFunction(() => __yori.S.dan === 'oku' && __yori.S.matsu, {timeout: 9000});
      await p.evaluate(() => document.querySelector('#oRetsu .kao[data-key=uka]').click());
      await machi(p, 900);
      await p.waitForFunction(() => __yori.S.mato && !document.getElementById('yobu').disabled, {timeout: 9000}).catch(() => {});
      await p.evaluate(() => document.getElementById('yobu').click());
      await machi(p, 1500);
      const r = await p.evaluate(() => __yori.S.hito.map(m => m.waku.key).join('・'));
      await owari(b, r === 'uka・sakuya', '机にもういる御霊は、下の列で選んでも、二人にならない', r, ayamari);
    },
    // 許しの返事がまだのうちに、部屋へ移る。あとから届いた映像を、持ったままにしない
    // （混んでいると、縮めた見切りの札が先に出て、押す所をふさぐ。ここだけ長めに取る）
    async () => {
      const {b, p, ayamari} = await hiraku({hash: '#uka', mae: `(${HAYAME})(2800)`});
      await p.addScriptTag({content: await moshiJs()});
      await okureru(p, 4600);
      await p.tap('#hiraku');
      await machi(p, 200);
      await heyaHe(p);
      await p.waitForFunction(() => __suji.length, {timeout: 9000});
      await machi(p, 500);
      const r = await p.evaluate(() => [__yori.S.tokoro, __yori.kamera.aita, __suji.map(t => t.readyState).join()]);
      await owari(b, r.join() === 'heya,false,ended', '部屋へ移ったあとに許しが届いても、カメラを手放す', r.join(), ayamari);
    },
    // 許しを待つあいだに裏へ回る。裏ではカメラを持たず、戻ったら続きからひらく
    async () => {
      const {b, p, ayamari} = await hiraku({hash: '#uka'});
      await p.addScriptTag({content: await moshiJs()});
      await okureru(p, 900);
      await p.tap('#hiraku');
      await machi(p, 200);
      await urahe(p, true);
      await machi(p, 1600);
      const ura = await p.evaluate(() => [__suji.length > 0, __suji.some(t => t.readyState === 'live')]);
      await urahe(p, false);
      const aita = await p
        .waitForFunction(() => __yori.S.tokoro === 'kamera' && __yori.S.mato && __suji.filter(t => t.readyState === 'live').length === 1, {
          timeout: 9000,
        })
        .then(() => true)
        .catch(() => false);
      const fuda = await p.evaluate(() => document.getElementById('fumi').hidden || document.getElementById('fumiN').textContent.slice(0, 40));
      await owari(
        b,
        ura[0] && !ura[1] && aita && fuda === true,
        '許しを待つあいだに裏へ回ったら、裏ではカメラを持たない',
        JSON.stringify({ura, aita, fuda}),
        ayamari
      );
    },
    // 許しは出たのに、コマが一枚も来ない。黙って待ちつづけない。つなぎかけで裏へ回っても、持ったままにしない
    async () => {
      const {b, p, ayamari} = await hiraku({hash: '#uka', mae: HAYAME});
      await p.addScriptTag({content: await moshiJs()});
      await okureru(p, 1);
      await p.evaluate(() => moshi.tomeru());
      await p.tap('#hiraku');
      await machi(p, 250);
      await urahe(p, true);
      await machi(p, 250);
      const ura = await p.evaluate(() => __suji.some(t => t.readyState === 'live'));
      await urahe(p, false);
      const fuda = await p
        .waitForFunction(() => /カメラが/.test(document.getElementById('fumiN').textContent), {timeout: 5000})
        .then(() => true)
        .catch(() => false);
      const te = await p.evaluate(() => __suji.map(t => t.readyState).join());
      await owari(b, !ura && fuda && !/live/.test(te), '映像が一枚も来ないカメラは、告げて手放す', JSON.stringify({ura, fuda, te}), ayamari);
    },
    // 歌ごと録る支度のあいだに、シャッターを押す・裏へ回る。次の歌が届かない
    async () => {
      const {b, p, ayamari} = await hiraku({hash: '#uka', mae: UTA_KAISEN});
      await heyaHe(p);
      await p.evaluate(() => {
        window.__utaOkure = 1500;
        __yori.S.utaRoku = true;
        __yori.utau(__yori.UTA.find(u => u.id === __yori.S.nushi.hito.uta[0]));
      });
      await machi(p, 400);
      await p.tap('#shatta');
      await p.tap('#douga');
      await machi(p, 500);
      const utsushi = await p.evaluate(() => !document.getElementById('utsushi').hidden);
      const roku = await p
        .waitForFunction(() => document.getElementById('ne').classList.contains('roku') && __yori.mai.mai, {timeout: 6000})
        .then(() => true)
        .catch(() => false);
      const kasanaru = await p.evaluate(() => !document.getElementById('utsushi').hidden);
      hai(
        !utsushi && roku && !kasanaru,
        '歌ごと録る支度のあいだに「写真」や「動画」を押しても、録るのを邪魔しない',
        JSON.stringify({utsushi, roku, kasanaru})
      );
      await p.evaluate(() => __yori.utaOwari());
      await p.waitForFunction(() => !document.getElementById('utsushi').hidden, {timeout: 9000}).catch(() => {});
      await osuJi(p, '#utsushi button', 'もどる');
      await machi(p, 300);
      for (const roku of [true, false]) {
        await p.evaluate(roku => {
          __yori.tsuge('');
          __yori.S.utaRoku = roku;
          __yori.utau(__yori.UTA.filter(u => u.min)[roku ? 0 : 1]);
        }, roku);
        await machi(p, 400);
        await urahe(p, true);
        await machi(p, 200);
        await urahe(p, false);
        await machi(p, 300);
        await p.evaluate(() => __yori.oto.okosu()); // 戻って、はじめに触れた
        await machi(p, 2200);
        const r = await p.evaluate(() => [
          /迎えられません/.test(document.getElementById('tsuge').textContent),
          __yori.mai.mai,
          document.getElementById('ne').classList.contains('roku'),
        ]);
        hai(!r[0] && !r[1] && !r[2], `歌の支度のあいだに裏へ回ったら、静かにやめる（${roku ? '録る' : '録らない'}）`, r.join());
      }
      await b.close();
    },
    async () => {
      const {b, p, ayamari} = await hiraku({hash: '#uka', mae: UTA_KAISEN});
      await heyaHe(p);
      await p.evaluate(() => void __yori.utau(__yori.UTA.find(u => u.id === __yori.S.nushi.hito.uta[0])));
      await p.waitForFunction(() => __yori.mai.shiN >= 0 && __yori.ba.uwa.shiI.some(i => i.ari && i.a > 0.9), {timeout: 15000});
      await p.evaluate(() => {
        window.__utaDame = true;
        __yori.utau(__yori.UTA.find(u => u.min));
      });
      await machi(p, 1800);
      const r = await p.evaluate(() => ({
        tsuge: /迎えられません/.test(document.getElementById('tsuge').textContent),
        mai: __yori.mai.mai,
        shi: __yori.ba.uwa.shiI.some(i => i.ari && i.a > 0.05),
        sugata: __yori.S.nushi.shigusaId,
      }));
      await owari(b, r.tsuge && !r.mai && !r.shi && !r.sugata, '次の歌が届かなければ、前の詞を消して、立ち姿に戻る', JSON.stringify(r), ayamari);
    },
    // 還してすぐ、はじめの画面へ戻る。話している途中で戻る
    async () => {
      const {b, p, ayamari} = await hiraku({hash: '#uka'});
      await heyaHe(p);
      await p.waitForFunction(() => __yori.oto.koeIma.size > 0, {timeout: 6000}).catch(() => {});
      await machi(p, 500);
      await p.evaluate(() => __yori.modoru());
      await machi(p, 700);
      const koe = await p.evaluate(() => [__yori.oto.koeIma.size, Math.max(0, ...[...__yori.ba.uwa.fuki.values()].map(f => +f.a.toFixed(2)))]);
      await machi(p, 700);
      await heyaHe(p);
      await p.tap('#bShigusa');
      await machi(p, 250);
      await osuJi(p, '#danS button', '置き方');
      await machi(p, 200);
      await osuJi(p, '#nakaS button', '宇迦を還す');
      await machi(p, 250);
      await p.evaluate(() => __yori.modoru());
      await machi(p, 1300);
      const ita = await p.evaluate(() => [__yori.S.tokoro, document.getElementById('itaM').hidden]);
      await owari(
        b,
        ita.join() === 'kaimaku,true' && !koe[0] && koe[1] < 0.05,
        'はじめの画面へ戻ったら、前の場の言葉や板が残らない',
        JSON.stringify({ita, koe}),
        ayamari
      );
    },
    // 台に置いて撮る。端末が動かないと、傾きの知らせが途切れる（Android の Chrome は 0.1度より小さい動きを知らせない）
    async () => {
      const {b, p, ayamari} = await hiraku({hash: '#uka'});
      await tsukueHe(p, {yobu: true});
      await p.evaluate(() => moshi.ugoku(0));
      await machi(p, 700);
      const a = await doko(p);
      await p.evaluate(() => (moshi.damatte = true));
      await machi(p, 3200);
      const c = await doko(p),
        ji = await p.evaluate(() => document.getElementById('tsuge').textContent);
      await p.evaluate(() => (moshi.damatte = false));
      await machi(p, 900);
      const d = await doko(p),
        zure = Math.max(...[c, d].map(q => Math.hypot(q[0] - a[0], q[1] - a[1])));
      await owari(
        b,
        zure < 0.03 && !/傾き/.test(ji),
        '傾きの知らせが途切れても、御霊が目の前に留まる',
        `ずれ ${(zure * 100).toFixed(1)}% ${ji}`,
        ayamari
      );
    },
    // 傾きの知らせが、遅れて届きはじめる
    async () => {
      const {b, p, ayamari} = await hiraku({hash: '#uka'});
      await p.addScriptTag({content: await moshiJs()});
      await p.evaluate(() => {
        moshi.hajime();
        moshi.ugoku(0);
        moshi.damatte = true;
        // 端末が、北でないほうを向いている
        const k = window.dispatchEvent.bind(window);
        window.dispatchEvent = e => (e.type === 'deviceorientation' && (e.alpha += 110), k(e));
      });
      await p.tap('#hiraku');
      await p.waitForFunction(() => __yori.S.mato && !document.getElementById('yobu').disabled, {timeout: 12000});
      await p.waitForFunction(() => __yori.kamera.sensorNai, {timeout: 5000});
      await machi(p, 400);
      await p.tap('#yobu');
      await machi(p, 2600);
      const a = await doko(p);
      await p.evaluate(() => (moshi.damatte = false));
      await machi(p, 1800);
      const c = await doko(p),
        ok = a[0] > 0.15 && a[0] < 0.85 && a[1] > 0.1 && a[1] < 1 && Math.hypot(c[0] - a[0], c[1] - a[1]) < 0.1;
      await owari(b, ok, '傾きの知らせが遅れて届いても、御霊が目の前に留まる', `${a.join()} → ${c.join()}`, ayamari);
    },
    // 台に置いた Android: ひらく前に届いたきり、傾きの知らせが黙っている（動かないと知らせてこない）。読めない端末と取りちがえず、その傾きで始める
    async () => {
      const {b, p, ayamari} = await hiraku({hash: '#uka'});
      await p.addScriptTag({content: await moshiJs()});
      await p.evaluate(() => {
        moshi.ugoku(0);
        moshi.takasa(0.2); // 本当は、16度ほど見下ろしている（傾きを知らないと、42度とみなして始まる）
        moshi.hajime();
      });
      await machi(p, 300);
      await p.evaluate(() => (moshi.damatte = true));
      await machi(p, 700);
      await p.tap('#hiraku');
      await p.waitForFunction(() => __yori.S.tokoro === 'kamera' && __yori.kamera.ima, {timeout: 9000});
      let iu = '';
      for (let i = 0; i < 12 && !iu; i++) {
        await machi(p, 500);
        iu = await p.evaluate(() => (/傾きを読めない/.test(document.getElementById('tsuge').textContent) ? '読めないと言った' : ''));
      }
      const r = await p.evaluate(() => ({nai: __yori.kamera.sensorNai, do: +(__yori.ba.cam.rotation.clone().reorder('YXZ').x * 57.296).toFixed(1)}));
      await owari(
        b,
        !iu && !r.nai && r.do > -21 && r.do < -11,
        '台に置いたままひらいても、読めない端末と取りちがえない',
        `${JSON.stringify(r)}${iu}`,
        ayamari
      );
    },
    // 傾きを読めない端末（「動作と方向」を断った iPhone も）で、席を外して戻る
    async () => {
      const {b, p, ayamari} = await hiraku({hash: '#uka'});
      await p.addScriptTag({content: await moshiJs()});
      await p.evaluate(() => {
        moshi.damatte = true;
        moshi.hajime();
      });
      await p.tap('#hiraku');
      await p.waitForFunction(() => __yori.kamera.sensorNai, {timeout: 9000});
      await machi(p, 300);
      await p.tap('#yobu');
      await machi(p, 2200);
      await urahe(p, true);
      await machi(p, 300);
      await urahe(p, false);
      await machi(p, 400);
      await p.tap('#fumiN .oshi');
      await p.waitForFunction(() => __yori.kamera.aita && __yori.kamera.ima, {timeout: 9000});
      await machi(p, 250);
      const D = [];
      for (let i = 0; i < 12; i++) {
        D.push(await doko(p));
        await machi(p, 250);
      }
      const haba = Math.max(...D.map(d => d[1])) - Math.min(...D.map(d => d[1]));
      await owari(
        b,
        haba < 0.03 && D[0][1] > 0.1 && D[0][1] < 0.95,
        '傾きを読めない端末で、席を外して戻っても、御霊が跳ねない',
        `上下の幅 ${(haba * 100).toFixed(1)}% 足もと ${D[0].join()}`,
        ayamari
      );
    },
    // 席を外して戻り、ひらき直すのを待つあいだに、はじめの画面へ戻る。あとから、カメラだけがひらかない
    async () => {
      const {b, p, ayamari} = await hiraku({hash: '#uka'});
      await tsukueHe(p, {yobu: true});
      await okureru(p, 0);
      await urahe(p, true);
      await machi(p, 200);
      await urahe(p, false);
      await machi(p, 400);
      await p.evaluate(() => {
        DeviceOrientationEvent.requestPermission = () => new Promise(r => setTimeout(r, 1500, 'granted'));
      });
      await p.tap('#fumiN .oshi');
      await machi(p, 300);
      await p.tap('#modoru');
      await machi(p, 3200);
      const r = await p.evaluate(() => [__yori.S.tokoro, __yori.kamera.aita, __suji.map(t => t.readyState).join()]);
      await owari(b, r[0] === 'kaimaku' && !r[1] && !/live/.test(r[2]), 'ひらき直すのを待つあいだに戻ったら、カメラをひらかない', r.join(), ayamari);
    },
    // よその頁から「戻る」で帰ってきた。表へ戻った知らせが来ない端末でも、続きの札を出す
    async () => {
      const {b, p, ayamari} = await hiraku({hash: '#uka'});
      await tsukueHe(p, {yobu: true});
      await p.evaluate(() => {
        dispatchEvent(new PageTransitionEvent('pagehide', {persisted: true}));
      });
      await machi(p, 300);
      const a = await p.evaluate(() => __yori.kamera.aita);
      await p.evaluate(() => {
        dispatchEvent(new PageTransitionEvent('pageshow', {persisted: true}));
      });
      await machi(p, 400);
      const fuda = await p.evaluate(() => !document.getElementById('fumi').hidden && document.getElementById('fumiN').textContent);
      if (fuda) await p.tap('#fumiN .oshi');
      const tsuzuki = await p
        .waitForFunction(() => __yori.kamera.aita && __yori.S.hito.length === 1, {timeout: 8000})
        .then(() => true)
        .catch(() => false);
      await owari(b, !a && /おかえり/.test(fuda || '') && tsuzuki, 'よその頁から戻ってきたら、続きの札を出す', `${a} ${tsuzuki}`, ayamari);
    },
    // 共有の窓が閉じた知らせが遅れて届く。そのあいだに撮った次の写しを、閉じない
    async () => {
      const {b, p, ayamari} = await hiraku({
        hash: '#uka',
        mae: () => {
          navigator.canShare = () => true;
          navigator.share = () => new Promise(r => setTimeout(r, 2500));
        },
      });
      await heyaHe(p);
      const toru = async () => {
        await p.evaluate(() => void __yori.toru());
        await p.waitForFunction(() => !document.getElementById('utsushi').hidden && !document.getElementById('nokosu').disabled, {timeout: 9000});
      };
      await toru();
      await p.tap('#nokosu');
      await machi(p, 200);
      await p.tap('#uToji');
      await machi(p, 200);
      await toru();
      await machi(p, 3200);
      const r = await p.evaluate(() => !document.getElementById('utsushi').hidden && !!document.querySelector('#uE img'));
      await owari(b, r, '共有の窓の返事が遅れても、次に撮った写しを閉じない', '', ayamari);
    },
    // まっさらな面で始めたら、動かし方ではなく、場所を替えるようにすすめる
    async () => {
      const {b, p, ayamari} = await hiraku({hash: '#uka'});
      await p.addScriptTag({content: await moshiJs()});
      await p.evaluate(() => {
        moshi.hajime();
        for (const [k, v] of [
          ['jotai', 'hajime'],
          ['moyou', 0.05],
        ])
          Object.defineProperty(__yori.kamera, k, {configurable: true, get: () => v, set() {}});
      });
      await p.tap('#hiraku');
      await p.waitForFunction(() => __yori.S.tokoro === 'kamera', {timeout: 9000});
      const t = Date.now(),
        ji = () => p.evaluate(() => document.getElementById('tsuge').textContent);
      await machi(p, 1500);
      const a = await ji();
      const muji = await p
        .waitForFunction(() => /無地/.test(document.getElementById('tsuge').textContent), {timeout: 6000})
        .then(() => true)
        .catch(() => false);
      await owari(
        b,
        /ゆっくり左右/.test(a) && muji,
        'まっさらな面で始めたら、場所を替えるようにすすめる',
        `${a} → ${((Date.now() - t) / 1000).toFixed(1)}秒 ${await ji()}`,
        ayamari
      );
    },
    // 座ったまま、端末のARへ渡る。尾が足もとより下へ出る御霊でも、体ごと浮かない（渡した中身は、書き出しとは別の作りの読み手で測る）
    async () => {
      const {b, p, ayamari} = await hiraku({hash: '#makami', mae: IPHONE});
      await p.evaluate(() => __yori.oto.setOn(false));
      await heyaHe(p);
      await p.addScriptTag({content: await usdJs()});
      await watasu(p, 'suwaru');
      const r = await p.evaluate(async () => {
        const m = __yori.S.nushi,
          v = m.ne.position.clone();
        let ue = 0,
          shita = 0;
        m.karada.updateWorldMatrix(true, true);
        m.karada.traverse(o => {
          if (!o.isMesh || !o.visible) return;
          for (let i = 0; i < o.geometry.attributes.position.count; i++) {
            const y = o.getVertexPosition(i, v).applyMatrix4(o.matrixWorld).y - m.ne.position.y;
            ue = Math.max(ue, y);
            shita = Math.min(shita, y);
          }
        });
        return {gamen: [shita, ue].map(y => +(y * 1000).toFixed(1)), ar: (await usdTakasa(__usdz.at(-1))).map(y => +(y * 1000).toFixed(1))};
      });
      await owari(
        b,
        r.gamen[0] < -20 && r.ar[0] > -1 && Math.abs(r.ar[1] - r.gamen[1]) < 3,
        '座ったまま端末のARへ渡しても、机から浮かない',
        `頭の高さ 画面${r.gamen[1]}mm・AR ${r.ar[1]}mm、いちばん低い所 AR ${r.ar[0]}mm（尾は、寝かせる前なら ${r.gamen[0]}mm）`,
        ayamari
      );
    },
    // 選んだ構えのまま、端末のARへ渡る
    async () => {
      const {b, p, ayamari} = await hiraku({hash: '#uka', mae: IPHONE});
      await p.evaluate(() => __yori.oto.setOn(false)); // 声が無ければ、口は閉じたまま（渡す姿の違いが、構えだけになる）
      await heyaHe(p);
      await watasu(p, 'banzai');
      await watasu(p, 'koshi');
      await watasu(p, 'banzai');
      const r = await p.evaluate(async () => {
        const a = await Promise.all(__usdz.map(async x => new Uint8Array(await x.arrayBuffer()))),
          c = (x, y) => {
            let n = Math.abs(x.length - y.length);
            for (let i = 0; i < Math.min(x.length, y.length); i++) n += x[i] !== y[i];
            return n;
          };
        return [c(a[0], a[1]), c(a[0], a[2])];
      });
      await owari(
        b,
        r[0] > 6000 && r[1] < 200, // 腕の骨6本 × 16バイト × 121コマで、違いは多くて11616バイト
        '構えたまま、端末のARへ渡る',
        `ばんざいと腰に手の違い ${r[0]}バイト・同じ構えどうし ${r[1]}バイト`,
        ayamari
      );
    },
    // アプリの中の窓で、共有の窓をひらくのを断られた。残せていないのに、残せたと言わない
    async () => {
      const {b, p, ayamari} = await hiraku({
        hash: '#uka',
        mae: () => {
          Object.defineProperty(navigator, 'userAgent', {
            get: () =>
              'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Safari Line/15.6.0',
          });
          navigator.canShare = () => true;
          navigator.share = async () => {
            throw new DOMException('no', 'NotAllowedError');
          };
          HTMLAnchorElement.prototype.click = function () {
            if (this.download) window.__otoshita = (window.__otoshita || 0) + 1;
          };
        },
      });
      await heyaHe(p);
      await machi(p, 400);
      await p.evaluate(() => __yori.toru());
      await p.waitForFunction(() => document.querySelector('#uE img')?.naturalWidth && !document.getElementById('nokosu').disabled, {timeout: 9000});
      await p.tap('#nokosu');
      await machi(p, 500);
      const r = await p.evaluate(() => ({
        ji: document.getElementById('tsuge').textContent + document.getElementById('uHi').textContent,
        nokoru: !document.getElementById('utsushi').hidden,
        soto: document.getElementById('uSoto').getBoundingClientRect().height > 0,
      }));
      await owari(
        b,
        r.nokoru && r.soto && /長く押す/.test(r.ji) && !/保存しました|残しました/.test(r.ji),
        'アプリの中の窓で共有を断られたら、残せたと言わない',
        JSON.stringify(r),
        ayamari
      );
    },
    // 座ると、尾や長い髪は面より下へ出る。机の映像には奥行きが無いので、そのままだと突き抜けて垂れて見える。面の高さから水平に見て測る
    async () => {
      const {b, p, ayamari} = await hiraku({hash: '#makami', w: 400, h: 400});
      const r = await p.evaluate(() => {
        const {S, ba} = __yori,
          m = S.hito[0],
          c = ba.cam.clone(),
          q = m.ne.position,
          [W, H] = [ba.canvas.width, ba.canvas.height],
          gl = ba.r.getContext(),
          P = new Uint8Array(W * H * 4);
        m.jidou = false;
        for (const o of ba.scene.children) if (o !== ba.hashiraGun && !o.isLight) o.visible = false;
        m.kage.visible = false;
        c.clearViewOffset();
        Object.assign(c, {fov: 40, aspect: W / H, near: 0.01});
        c.updateProjectionMatrix();
        c.position.set(q.x + 0.5, 0, q.z);
        c.lookAt(q.x, 0, q.z);
        c.updateMatrixWorld(true);
        const hakaru = () => {
          for (let i = 0; i < 50; i++) m.update(1 / 30, ba.cam);
          m.kage.visible = false;
          ba.r.setRenderTarget(null);
          ba.r.clear();
          ba.r.render(ba.scene, c);
          gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, P);
          const aru = y => {
            for (let x = 0; x < W; x++) for (let k = 0; k < 3; k++) if (Math.abs(P[(y * W + x) * 4 + k] - P[k]) > 6) return true;
          };
          let shita = 0,
            ue = H - 1;
          while (shita < H && !aru(shita)) shita++;
          while (ue > 0 && !aru(ue)) ue--;
          const mm = (2 * Math.tan((20 * Math.PI) / 180) * 0.5 * 1000) / H;
          return [Math.max(0, H / 2 - shita) * mm, (ue - H / 2) * mm].map(v => +v.toFixed(1));
        };
        const tatsu = hakaru();
        m.shigusa('suwaru');
        return {tatsu, suwaru: hakaru()};
      });
      await owari(
        b,
        r.tatsu[0] < 1.5 && r.suwaru[0] < 6 && r.suwaru[1] > 60 && r.suwaru[1] < r.tatsu[1] - 8,
        '座っても、尾が机を突き抜けない',
        `面より下に見える量 立ち${r.tatsu[0]}mm・座り${r.suwaru[0]}mm（高さ ${r.tatsu[1]}→${r.suwaru[1]}mm）`,
        ayamari
      );
    },
  ];
  await narabete(sagyou, 'sumi');
}

// ── 二巡目の査読で見つかった場面 ──
// 歌の板から、歌い手の居ない歌（無用の火＝咲耶）をえらび、その歌い手を呼ぶ。dou: shizu=替わる／omo=いっしょに呼ぶ
const kotozute = async (p, {roku = false, dou = 'shizu'} = {}) => {
    await p.evaluate(() => document.getElementById('bShigusa').click());
    await machi(p, 200);
    await osuJi(p, '#danS button', '歌と舞');
    await machi(p, 150);
    if (roku) await p.evaluate(() => document.querySelector('#nakaS input[type=checkbox]').click());
    await osuJi(p, '#nakaS .te', '無用の火');
    await machi(p, 250);
    await p.evaluate(d => document.querySelector(`#nakaM .kimeru .${d}`).click(), dou);
  },
  // 入れ替わりの、前の一人が還ってから、次がまだ立っていない間（約0.65秒）まで待つ
  aida = p =>
    p.evaluate(async () => {
      for (let i = 0; i < 1600 && __yori.S.hito.length; i++) await new Promise(r => setTimeout(r, 5));
    }),
  dare = p => p.evaluate(() => __yori.S.hito.map(m => m.waku.key).join('・')),
  utsushiMade = p =>
    p.waitForFunction(() => document.querySelector('#uE img')?.naturalWidth && !document.getElementById('nokosu').disabled, {timeout: 9000}),
  mieru = (p, q) => p.evaluate(q => !!document.querySelector(q)?.offsetParent || getComputedStyle(document.querySelector(q)).position === 'fixed', q),
  rokuChu = p => p.evaluate(() => document.getElementById('ne').classList.contains('roku')),
  // 御霊の足もとと頭の先が、画面のどこに見えているか（px）
  ueshita = p =>
    p.evaluate(() =>
      __yori.S.hito.map(m => {
        const V = m.ne.position.constructor,
          c = __yori.ba.cam,
          a = m.atamaPos(new V()),
          t = m.ne.position.clone();
        t.y += m.take * m.teppenHi;
        const [q, w, e] = [a, t, m.ne.position.clone()].map(v => v.project(c));
        return {
          key: m.waku.key,
          x: Math.round((q.x * 0.5 + 0.5) * innerWidth),
          ue: Math.round((0.5 - w.y * 0.5) * innerHeight),
          shita: Math.round((0.5 - e.y * 0.5) * innerHeight),
        };
      })
    );

async function niban() {
  const sagyou = [
    // 言づてた歌い手が着いたとき、撮った写真を見ている
    async () => {
      const {b, p, ayamari} = await hiraku({hash: '#uka', kaisen: {okure: f => (f.startsWith('sakuya') ? 1600 : 0)}});
      await heyaHe(p);
      await kotozute(p, {roku: true, dou: 'omo'});
      await machi(p, 200);
      await p.tap('#shatta');
      await utsushiMade(p);
      const mae = await p.evaluate(() => document.querySelector('#uE img').src);
      await p.waitForFunction(() => __yori.S.hito.length === 2 && __yori.S.hito[1].arawaT < 0, {timeout: 9000});
      await machi(p, 2600);
      const r = await p.evaluate(
          m => [document.querySelector('#uE img')?.src === m, !document.getElementById('utsushi').hidden, !!__yori.oto.uta],
          mae
        ),
        roku = await rokuChu(p);
      await p.tap('#uToji');
      const utau = await p
        .waitForFunction(() => document.getElementById('ne').classList.contains('roku') && __yori.mai.mai, {timeout: 9000})
        .then(() => true)
        .catch(() => false);
      await owari(
        b,
        r.join() === 'true,true,false' && !roku && utau,
        '撮ったものを見ているあいだは、言づてた歌を始めない。閉じたら始まる',
        `写し${r.join()} 録画${roku} 閉じたあと${utau}`,
        ayamari
      );
    },
    // 入れ替わりの隙間に、同じ御霊をもう一度呼ぶ・戻って入り直す
    async () => {
      const {b, p, ayamari} = await hiraku({hash: '#uka'});
      await heyaHe(p);
      await p.evaluate(() => void __yori.irekae(__yori.WAKU_BY.sakuya));
      await aida(p);
      await p.evaluate(() => {
        __yori.isshoni(__yori.WAKU_BY.sakuya);
        __yori.irekae(__yori.WAKU_BY.sakuya);
      });
      await machi(p, 3600);
      const a = await dare(p);
      await p.evaluate(() => void __yori.irekae(__yori.WAKU_BY.uka));
      await aida(p);
      await p.evaluate(() => __yori.modoru());
      await p.tap('#heyaE');
      await machi(p, 4200);
      const c = await dare(p);
      await owari(
        b,
        a === 'sakuya' && /^(uka|sakuya)$/.test(c),
        '入れ替わりの隙間に呼び直しても、戻って入り直しても、同じ御霊は一人',
        `${a}／${c}`,
        ayamari
      );
    },
    // 入れ替わりの隙間に、端末を横にする
    async () => {
      const {b, p, ayamari} = await hiraku({hash: '#uka'});
      await heyaHe(p);
      await p.evaluate(() => void __yori.irekae(__yori.WAKU_BY.benten));
      await aida(p);
      await p.setViewport({width: 844, height: 390, deviceScaleFactor: 2, isMobile: true, hasTouch: true});
      await machi(p, 3200);
      const [r] = await ueshita(p);
      await owari(
        b,
        r && r.key === 'benten' && r.ue > 0 && r.shita < 390 && r.x > 60 && r.x < 784,
        '入れ替わりの途中で横にしても、全身が画面に入る',
        JSON.stringify(r),
        ayamari
      );
    },
    // 席を外して戻り、しばらくしてから傾きが届く。画面に留めていた御霊が、とばない
    async () => {
      const {b, p, ayamari} = await hiraku({hash: '#uka'});
      await tsukueHe(p, {yobu: true});
      await p.evaluate(() => {
        moshi.ugoku(0);
        moshi.takasa(0.25);
        moshi.damatte = true;
      });
      await machi(p, 900);
      await urahe(p, true);
      await machi(p, 700);
      await urahe(p, false);
      await machi(p, 400);
      await p.evaluate(() => document.querySelector('#fumiN .omo').click());
      await p.waitForFunction(() => __yori.kamera.sensorNai && __yori.kamera.ima, {timeout: 9000});
      await machi(p, 700);
      const mae = await doko(p);
      await p.evaluate(() => {
        window.__zure = 0;
        const v0 = __yori.S.hito[0].ne.position.clone().project(__yori.ba.cam);
        window.__miru = setInterval(() => {
          const v = __yori.S.hito[0].ne.position.clone().project(__yori.ba.cam);
          __zure = Math.max(__zure, Math.hypot((v.x - v0.x) * 195, (v.y - v0.y) * 422));
        }, 16);
        moshi.damatte = false;
      });
      await machi(p, 2600);
      const r = await p.evaluate(() => [__yori.kamera.sensorNai, __yori.kamera.jotai, Math.round(__zure)]);
      await owari(
        b,
        !r[0] && r[1] === 'otte' && r[2] < 40,
        '傾きが遅れて届いても、御霊がとばない',
        `いちばん動いた所で ${r[2]}px（${mae.join()} → ${(await doko(p)).join()}・${r[1]}）`,
        ayamari
      );
    },
    // 再開を断られ、札を×で閉じる。古い絵のまま写さない。触れればまた開ける
    async () => {
      const {b, p, ayamari} = await hiraku({hash: '#uka'});
      await tsukueHe(p, {yobu: true});
      await p.evaluate(() => {
        window.__g = navigator.mediaDevices.getUserMedia;
        navigator.mediaDevices.getUserMedia = async () => {
          throw new DOMException('x', 'NotAllowedError');
        };
        __yori.kamera.suji.dispatchEvent(new Event('ended'));
      });
      await p.waitForFunction(() => !document.getElementById('fumi').hidden, {timeout: 5000});
      await p.evaluate(() => document.querySelector('#fumiN .omo').click());
      await machi(p, 700);
      await p.evaluate(() => document.querySelector('#fumiN .maru').click());
      await machi(p, 900);
      await p.tap('#shatta');
      await machi(p, 900);
      const r = await p.evaluate(() => [
        document.getElementById('utsushi').hidden,
        !document.getElementById('fumi').hidden, // シャッターから指を離した「クリック」が、出たばかりの札を閉じていた
        __yori.kamera.aita,
        +__yori.ba.utsuru.material.uniforms.uUsu.value.toFixed(2),
      ]);
      // 札か、画面に触れれば、続きからひらける
      await p.evaluate(() => {
        navigator.mediaDevices.getUserMedia = __g;
        if (!document.getElementById('fumi').hidden) document.querySelector('#fumiN .maru').click();
      });
      await machi(p, 500);
      await p.touchscreen.tap(195, 300);
      await machi(p, 700);
      await p.evaluate(() => document.querySelector('#fumiN .omo')?.click());
      const aita = await p
        .waitForFunction(() => __yori.kamera.aita && document.getElementById('fumi').hidden, {timeout: 6000})
        .then(() => true)
        .catch(() => false);
      await owari(
        b,
        r[0] && r[1] && !r[2] && r[3] > 0.3 && aita,
        'カメラが閉じているあいだは、古い絵のまま写さない。触れればまたひらける',
        JSON.stringify({r, aita}),
        ayamari
      );
    },
    // 歌ごと録る支度のあいだから、「動画」を押しつづける
    async () => {
      const {b, p, ayamari} = await hiraku({hash: '#uka', mae: UTA_KAISEN});
      await heyaHe(p);
      await p.evaluate(() => {
        window.__utaOkure = 700;
        __yori.S.utaRoku = true;
        __yori.utau(__yori.UTA.find(u => u.id === __yori.S.nushi.hito.uta[0]));
      });
      await machi(p, 200);
      const s = await p.evaluate(() => {
        const r = document.getElementById('douga').getBoundingClientRect();
        return [r.x + r.width / 2, r.y + r.height / 2];
      });
      await p.touchscreen.touchStart(...s);
      await p.waitForFunction(() => document.getElementById('ne').classList.contains('roku'), {timeout: 9000}).catch(() => {});
      await machi(p, 1200);
      await p.touchscreen.touchEnd();
      await machi(p, 700);
      const r = [await rokuChu(p), await p.evaluate(() => document.getElementById('utsushi').hidden)];
      await owari(b, r.join() === 'true,true', '支度のあいだから押していた指を離しても、録画は止まらない', r.join(), ayamari);
    },
    // 替わる途中で「置き方」の板をひらく
    async () => {
      const {b, p, ayamari} = await hiraku({hash: '#uka', kaisen: {okure: f => (f.startsWith('sakuya') ? 1200 : 0)}});
      await heyaHe(p);
      await p.evaluate(() => void __yori.irekae(__yori.WAKU_BY.sakuya));
      await p.evaluate(() => document.getElementById('bShigusa').click());
      await machi(p, 200);
      await osuJi(p, '#danS button', '置き方');
      await machi(p, 200);
      const mae = await p.evaluate(() => document.getElementById('nakaS').textContent);
      await p.waitForFunction(() => __yori.S.hito[0]?.waku.key === 'sakuya' && __yori.S.hito[0].arawaT < 0, {timeout: 9000});
      await machi(p, 200);
      const ato = await p.evaluate(() => document.getElementById('nakaS').textContent);
      await owari(
        b,
        /宇迦を還す/.test(mae) && /咲耶を還す/.test(ato) && !/宇迦を還す/.test(ato),
        'ひらいたままの板は、いまここに居る御霊のものになる',
        ato.slice(-40),
        ayamari
      );
    },
    // つながらないカメラを待つあいだに、部屋へ移る。はじめの画面へ戻る
    async () => {
      const {b, p, ayamari} = await hiraku({hash: '#uka'});
      await p.addScriptTag({content: await moshiJs()});
      const komaru = () =>
        p.evaluate(() => {
          moshi.hajime();
          const g = navigator.mediaDevices.getUserMedia;
          window.__yobi = 0;
          navigator.mediaDevices.getUserMedia = async c => {
            if (++__yobi === 1) throw new DOMException('bad', 'NotReadableError');
            return g(c);
          };
        });
      await komaru();
      await p.tap('#hiraku');
      await machi(p, 60);
      await p.tap('#heyaE');
      await machi(p, 2200);
      const r = await p.evaluate(() => [__yobi, __yori.S.tokoro, __yori.kamera.aita]);
      await owari(b, r.join() === '1,heya,false', 'やめたあとは、カメラをもう一度頼まない', r.join(), ayamari);
    },
    // 言づてた歌い手が現れている途中で、裏へ回る。札の裏で歌いださない
    async () => {
      const {b, p, ayamari} = await hiraku({hash: '#uka'});
      await tsukueHe(p, {yobu: true});
      await p.evaluate(() => __yori.erabu && void 0);
      await kotozute(p, {roku: true});
      await p.waitForFunction(() => __yori.S.hito[0]?.waku.key === 'sakuya', {timeout: 9000});
      await machi(p, 200);
      await urahe(p, true);
      await machi(p, 600);
      await urahe(p, false);
      await machi(p, 3600);
      const r = await p.evaluate(() => [!document.getElementById('fumi').hidden, !!__yori.oto.uta, __yori.mai.mai]);
      await owari(b, r.join() === 'true,false,false' && !(await rokuChu(p)), '現れている途中で裏へ回ったら、札の裏で歌いださない', r.join(), ayamari);
    },
    // 録っている途中で絵の土台が落ちる。そこまでの一本を残す
    async () => {
      const {b, p} = await hiraku({hash: '#uka'});
      await heyaHe(p);
      await dougaOsu(p);
      await p.waitForFunction(() => document.getElementById('ne').classList.contains('roku'), {timeout: 5000});
      await machi(p, 1900);
      await p.evaluate(() => {
        const g = __yori.ba.r.getContext();
        window.__ose = g.getExtension('WEBGL_lose_context');
        __ose.loseContext();
      });
      await p.waitForFunction(() => document.querySelector('#uE video')?.videoWidth, {timeout: 9000}).catch(() => {});
      await machi(p, 3300);
      const r = await p.evaluate(() => {
        const v = document.querySelector('#uE video');
        return [v ? +v.duration.toFixed(1) : 0, document.getElementById('utsushi').hidden, document.getElementById('fumi').hidden];
      });
      // 絵が止まっているあいだは、写真も撮らない（まっ黒になる）
      await p.tap('#uToji');
      await machi(p, 200);
      await p.evaluate(() => document.getElementById('fumi').hidden || document.querySelector('#fumiN .maru')?.click());
      await p.evaluate(() => __yori.toru());
      await machi(p, 500);
      const kuro = await p.evaluate(() => !document.getElementById('utsushi').hidden);
      await owari(
        b,
        r[0] > 1 && !r[1] && r[2] && !kuro,
        '録っている途中で絵が止まっても、そこまでが残る。止まっているあいだは写さない',
        `${r[0]}秒・${r.slice(1).join()}・写し${kuro}`,
        []
      );
    },
    // 動画の仕上がりの知らせが、とても遅れて届く
    async () => {
      const {b, p, ayamari} = await hiraku({hash: '#uka'});
      await heyaHe(p);
      await p.evaluate(() => {
        const d = Object.getOwnPropertyDescriptor(MediaRecorder.prototype, 'onstop');
        Object.defineProperty(MediaRecorder.prototype, 'onstop', {
          set(f) {
            d.set.call(this, (...a) => setTimeout(() => f(...a), 9900));
          },
        });
      });
      await dougaOsu(p);
      await machi(p, 2200);
      await dougaOsu(p);
      const v = await p
        .waitForFunction(() => document.querySelector('#uE video')?.videoWidth, {timeout: 14000})
        .then(() => true)
        .catch(() => false);
      await owari(b, v, '仕上がりの知らせが遅れても、録れた動画を捨てない', v, ayamari);
    },
    // 共有の窓がひらかない・返事を待つあいだに重ねて押す。残せていないのに「残しました」と言わない
    async () => {
      const {b, p, ayamari} = await hiraku({
        hash: '#uka',
        mae: () => {
          window.__shared = 0;
          window.__down = [];
          Object.defineProperties(navigator, {
            canShare: {configurable: true, value: () => true},
            share: {configurable: true, value: () => (__shared++, window.__katachi())},
          });
          window.__katachi = () => new Promise(() => {});
          addEventListener(
            'click',
            e => {
              if (!e.target.download) return;
              e.preventDefault();
              __down.push(e.target.download);
            },
            true
          );
        },
      });
      await heyaHe(p);
      await p.tap('#shatta');
      await utsushiMade(p);
      await p.tap('#nokosu');
      await machi(p, 120);
      await p.evaluate(() => (document.getElementById('miseru').click(), document.getElementById('nokosu').click()));
      await machi(p, 300);
      const kasane = await p.evaluate(() => [__shared, __down.length, document.getElementById('utsushi').hidden]);
      await p.tap('#uToji');
      await machi(p, 400);
      await p.evaluate(() => {
        window.__katachi = () => Promise.reject(new DOMException('unavailable', 'NotAllowedError'));
      });
      await p.tap('#shatta');
      await utsushiMade(p);
      await p.tap('#nokosu');
      await machi(p, 500);
      const dame = await p.evaluate(() => [
        document.getElementById('utsushi').hidden,
        __down.length,
        /残しました|保存しました/.test(document.body.innerText),
        document.getElementById('nokosu').textContent.trim(),
      ]);
      await p.tap('#nokosu');
      await machi(p, 400);
      const hozon = await p.evaluate(() => [__down.length, document.getElementById('utsushi').hidden]);
      await owari(
        b,
        kasane.join() === '1,0,false' && dame.slice(0, 3).join() === 'false,0,false' && /保存/.test(dame[3]) && hozon.join() === '1,false',
        '共有の窓がひらかなくても、写しは残り、残せたとは言わない',
        JSON.stringify({kasane, dame, hozon}),
        ayamari
      );
    },
    // 名札を替えるのに失敗しても、できていた写真は消えない
    async () => {
      const {b, p, ayamari} = await hiraku({hash: '#uka'});
      await heyaHe(p);
      await p.tap('#shatta');
      await utsushiMade(p);
      const mae = await p.evaluate(() => {
        HTMLCanvasElement.prototype.toBlob = f => f(null);
        document.getElementById('naireB').click();
        return document.querySelector('#uE img').src;
      });
      await machi(p, 1500);
      const r = await p.evaluate(
        m => [
          document.getElementById('utsushi').hidden,
          document.querySelector('#uE img')?.src === m,
          document.getElementById('naireB').checked,
          document.getElementById('nokosu').disabled,
        ],
        mae
      );
      await owari(b, r.join() === 'false,true,true,false', '名札を替えられなくても、もとの写真が残る', r.join(), ayamari);
    },
    // 録りはじめた直後に裏へ回る。戻ったときに録っていない・短すぎる一本を見せない
    async () => {
      const {b, p, ayamari} = await hiraku({hash: '#uka'});
      await heyaHe(p);
      await dougaOsu(p);
      await machi(p, 100);
      await urahe(p, true);
      await machi(p, 900);
      await urahe(p, false);
      await machi(p, 500);
      const roku = await rokuChu(p);
      const u = await p.evaluate(() => document.getElementById('utsushi').hidden);
      await owari(b, !roku && u, '録りはじめてすぐ裏へ回ったら、戻ったときには録っていない', `${roku} ${u}`, ayamari);
    },
    // 歌ごと録る支度のあいだに、消音にする・御霊に触れる・録画が始められない
    async () => {
      const {b, p, ayamari} = await hiraku({hash: '#uka', mae: UTA_KAISEN});
      await heyaHe(p);
      const utau = () =>
        p.evaluate(() => {
          window.__utaOkure = 1500;
          __yori.S.utaRoku = true;
          __yori.utau(__yori.UTA.find(u => u.id === __yori.S.nushi.hito.uta[0]));
        });
      await utau();
      await machi(p, 200);
      await p.evaluate(() => document.getElementById('chouB').click());
      await machi(p, 200);
      await p.evaluate(() => document.querySelector('#fumi input[type=checkbox]').click());
      await p.keyboard.press('Escape');
      await machi(p, 2600);
      const shizuka = [await rokuChu(p), await p.evaluate(() => __yori.mai.mai)];
      await p.evaluate(() => __yori.oto.setOn(true));
      // 触れて、話しはじめたところで歌が始まる
      await utau();
      await machi(p, 1150);
      await p.evaluate(() => __yori.kotae(__yori.S.nushi));
      await p.waitForFunction(() => document.getElementById('ne').classList.contains('roku') && __yori.mai.mai, {timeout: 9000}).catch(() => {});
      await machi(p, 250);
      const koe = await p.evaluate(() => [__yori.oto.shabetteru, (__yori.ba.uwa.fuki.get(__yori.S.nushi)?.a || 0) > 0.3, __yori.mai.mai]);
      await p.evaluate(() => __yori.utaOwari(false));
      await machi(p, 900);
      await p.evaluate(() => document.getElementById('utsushi').hidden || document.getElementById('uToji').click());
      await machi(p, 600);
      // 録画が始められない。歌だけ始めない
      await p.evaluate(() => {
        MediaRecorder.prototype.start = () => {
          throw new DOMException('busy', 'NotSupportedError');
        };
      });
      await utau();
      await machi(p, 3400);
      const dame = await p.evaluate(() => [__yori.mai.mai, !!__yori.oto.uta, document.getElementById('tsuge').textContent]);
      await owari(
        b,
        shizuka.join() === 'false,false' && koe.join() === 'false,false,true' && !dame[0] && !dame[1] && /録/.test(dame[2]),
        '歌ごと録るとき、消音・話し声・録れない端末のどれでも、おかしな一本にならない',
        JSON.stringify({shizuka, koe, dame}),
        ayamari
      );
    },
    // 途中で切れた動画。残せるが、映せないことを告げる
    async () => {
      const {b, p, ayamari} = await hiraku({hash: '#uka'});
      await heyaHe(p);
      await p.evaluate(() => {
        const M = MediaRecorder.prototype,
          d = Object.getOwnPropertyDescriptor(M, 'ondataavailable');
        Object.defineProperty(M, 'ondataavailable', {
          set(f) {
            d.set.call(this, e => f({data: e.data.slice(0, 3500)}));
          },
        });
      });
      await dougaOsu(p);
      await machi(p, 2000);
      await dougaOsu(p);
      await p
        .waitForFunction(() => document.querySelector('#uE video')?.error || !document.getElementById('tsuge').hidden, {timeout: 9000})
        .catch(() => {});
      await machi(p, 500);
      const r = await p.evaluate(() => [
        document.getElementById('uHi').textContent,
        document.getElementById('nokosu').disabled,
        document.querySelector('#uE video')?.error?.code,
      ]);
      await owari(b, /映せない/.test(r[0]) && !r[1], '映せない動画になったら、告げて、残す口は閉じない', JSON.stringify(r), ayamari);
    },
    // 別の窓で替えた設定を消さない。住所の # が妙でもひらける
    async () => {
      const {b, p, ayamari} = await hiraku({hash: '#constructor'});
      const tatta = await dare(p);
      await p.evaluate(() => {
        const d = JSON.parse(localStorage.yorishiro2);
        d.oto = false;
        d.naire = false;
        localStorage.yorishiro2 = JSON.stringify(d);
        __yori.OBOE.set('kiri34', true);
      });
      const r = await p.evaluate(() => {
        const d = JSON.parse(localStorage.yorishiro2);
        return [d.oto, d.naire, d.kiri34];
      });
      await owari(
        b,
        tatta && r.join() === 'false,false,true',
        '別の窓で替えた設定を消さない。住所の # が妙でもひらける',
        `${tatta} ${r.join()}`,
        ayamari
      );
    },
    // 前の部屋で頼んだ背景が、戻って入り直したあとに届く
    async () => {
      let okure = 0;
      const {b, p, ayamari} = await hiraku({hash: '#uka', kaisen: {okure: f => (/bg_story_irori/.test(f) ? okure : 0)}});
      await heyaHe(p);
      const mae = await p.evaluate(() => __yori.S.heya);
      okure = 2600;
      await p.evaluate(() => void __yori.heyaKae(__yori.HEYA_BY.irori));
      await machi(p, 300);
      await p.evaluate(() => __yori.modoru());
      await machi(p, 500);
      await heyaHe(p);
      await machi(p, 3200);
      const r = await p.evaluate(() => __yori.S.heya);
      await owari(b, r === mae, '前の部屋で頼んだ背景は、入り直したあとに届いても替えない', `${mae} → ${r}`, ayamari);
    },
    // 詞が出ているときに横にする
    async () => {
      const {b, p, ayamari} = await hiraku({hash: '#nemu'});
      await heyaHe(p);
      await p.evaluate(() => void __yori.utau(__yori.UTA.find(u => u.id === __yori.S.nushi.hito.uta[0])));
      await p.waitForFunction(() => __yori.mai.shiN >= 0, {timeout: 15000});
      // いちばん長い一行を出してから
      await p.evaluate(() => {
        const l = Object.values(__yori.UTA.find(u => u.id === __yori.S.nushi.hito.uta[0]).shi)
          .map(x => x[1])
          .sort((a, b) => b.length - a.length)[0];
        __yori.ba.uwa.shi(l);
      });
      await machi(p, 500);
      await p.setViewport({width: 568, height: 320, deviceScaleFactor: 2, isMobile: true, hasTouch: true});
      await machi(p, 700);
      const r = await p.evaluate(() => {
        const u = __yori.ba.uwa,
          i = u.shiI.filter(i => i.m.visible && i.ari)[0];
        return i ? [Math.round(u.ue + 6 + i.bh), u.h, Math.round(i.m.position.x - i.bw / 2), Math.round(i.m.position.x + i.bw / 2)] : null;
      });
      await owari(b, r && r[0] < r[1] && r[2] >= 0 && r[3] <= 568, '詞が出ているときに横にしても、画面からはみ出さない', `下の端 ${r}`, ayamari);
    },
    // 机で板をひらいたまま、横から縦へ
    async () => {
      const {b, p, ayamari} = await hiraku({hash: '#uka', w: 844, h: 390});
      await tsukueHe(p);
      await p.evaluate(() => document.getElementById('yobu').click());
      await p.waitForFunction(() => __yori.S.hito[0]?.arawaT < 0, {timeout: 9000});
      await p.evaluate(() => document.getElementById('bShigusa').click());
      await machi(p, 400);
      await p.setViewport({width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true});
      await machi(p, 1500);
      const r = await p.evaluate(() => {
        const d = document.getElementById('dougu').getBoundingClientRect(),
          s = document.getElementById('shatta').getBoundingClientRect(),
          g = document.getElementById('douga').getBoundingClientRect();
        return [Math.round(d.width), Math.round((s.left + g.right) / 2)];
      });
      await owari(
        b,
        r[0] > 380 && Math.abs(r[1] - 195) < 4,
        '机で板をひらいたまま縦にしても、下の道具が片寄らない',
        `帯 ${r[0]}px・写真と動画の間 ${r[1]}px`,
        ayamari
      );
    },
    // 電話を横にして、机で御霊をえらぶ。「ここに呼ぶ」を先に押してから替えても、勝手に立たない
    async () => {
      const {b, p, ayamari} = await hiraku({hash: '#uka', w: 844, h: 390, kaisen: {okure: f => (f.startsWith('sakuya') ? 1200 : 0)}});
      await tsukueHe(p);
      const aru = await p.evaluate(() => {
        const r = document.getElementById('erabuB').getBoundingClientRect();
        return r.width > 40 && r.height >= 40;
      });
      await p.evaluate(() => document.getElementById('erabuB').click());
      await machi(p, 400);
      const ita = await p.evaluate(() => !document.getElementById('itaM').hidden);
      await p.evaluate(() => {
        document.querySelector('#nakaM [data-key=sakuya]').click();
        const o = document.querySelector('#nakaM .kimeru .omo') || document.querySelector('#nakaM .kimeru .oshi');
        o.click();
      });
      await machi(p, 200);
      await p.evaluate(() => {
        document.getElementById('yobu').click(); // 迎えに行っているあいだに、先に押す
        __yori.erabu(__yori.WAKU_BY.uka); // やはり、宇迦に戻す
      });
      await machi(p, 2600);
      const r = await p.evaluate(() => [__yori.S.hito.length, __yori.S.matsu?.waku.key]);
      // 縦の画角が狭いので、はじめのひとりは、頭まで入る丈で立つ
      await p.waitForFunction(() => !document.getElementById('yobu').disabled, {timeout: 9000});
      await p.evaluate(() => (moshi.ugoku(0), document.getElementById('yobu').click()));
      await p.waitForFunction(() => __yori.S.hito[0]?.arawaT < 0, {timeout: 9000});
      const [u] = await ueshita(p);
      await owari(
        b,
        aru && ita && r.join() === '0,uka' && u.ue > 0 && u.shita < 390,
        '電話を横にしても机で御霊をえらべる。替えても勝手には立たず、呼べば頭まで入る',
        `${aru} ${ita} ${r.join()}・頭${u.ue}px 足もと${u.shita}px`,
        ayamari
      );
    },
    // 写真を焼くのに失敗しても、描く画素の数は元へ戻る。机から離れて立っても、影の床が付いてくる
    async () => {
      const {b, p, ayamari} = await hiraku({hash: '#uka'});
      await tsukueHe(p, {yobu: true});
      const r = await p.evaluate(() => {
        const ba = __yori.ba,
          mae = [ba.canvas.width, ba.canvas.height],
          g = HTMLCanvasElement.prototype.getContext;
        HTMLCanvasElement.prototype.getContext = function (k, ...a) {
          if (k === '2d' && this.width > 900) throw new Error('memory');
          return g.call(this, k, ...a);
        };
        __yori.toru();
        HTMLCanvasElement.prototype.getContext = g;
        const m = __yori.S.hito[0];
        m.ne.position.x += 1.4;
        return {mae, m: m.ne.position.x};
      });
      await machi(p, 900);
      const a = await p.evaluate(() => [
        [__yori.ba.canvas.width, __yori.ba.canvas.height],
        __yori.S.hito[0].ne.position.x - __yori.ba.yuka.position.x,
      ]);
      await owari(
        b,
        a[0].join() === r.mae.join() && Math.abs(a[1]) < 0.02,
        '写真を焼けなくても画素の数は元へ戻り、影の床は御霊に付いてくる',
        `${r.mae.join('×')} → ${a[0].join('×')}・床とのずれ ${a[1].toFixed(2)}m`,
        ayamari
      );
    },
    // ARへ渡す支度を、すぐ閉じる。裏で最後まで計算しつづけない
    async () => {
      const {b, p, ayamari} = await hiraku({
        hash: '#emma',
        mae: IPHONE,
      });
      await heyaHe(p);
      await p.evaluate(() => {
        const B = Blob;
        window.__dekita = 0; // できあがった USDZ の数（渡す前でも、数える）
        window.Blob = class extends B {
          constructor(a, o) {
            super(a, o);
            if (/usdz/.test((o && o.type) || '')) __dekita++;
          }
        };
        document.getElementById('bShigusa').click();
      });
      await machi(p, 250);
      await osuJi(p, '#danS button', '置き方');
      await machi(p, 200);
      await osuJi(p, '#nakaS button', '端末のARで置く');
      await machi(p, 60);
      const deta = await p.evaluate(() => !document.getElementById('fumi').hidden);
      await p.evaluate(() => document.querySelector('#fumiN .maru').click());
      await machi(p, 6000);
      const yame = await p.evaluate(() => __dekita);
      await osuJi(p, '#nakaS button', '端末のARで置く');
      await p.waitForFunction(() => __dekita, {timeout: 20000}).catch(() => {});
      const mou = await p.evaluate(() => __dekita);
      await owari(
        b,
        deta && yame === 0 && mou === 1,
        'ARへ渡す支度を閉じたら、残りの計算もやめる。もう一度押せば渡せる',
        `閉じたあと${yame}・やり直し${mou}`,
        ayamari
      );
    },
  ];
  sagyou.push(
    // 窓を、画素の細かさの違う画面へ動かす。大きさは同じでも、絵の細かさを合わせ直す
    async () => {
      const {b, p, ayamari} = await hiraku({hash: '#uka'}),
        o = [];
      await heyaHe(p);
      for (const d of [2, 1, 3, 2]) {
        await p.setViewport({width: 390, height: 844, deviceScaleFactor: d, isMobile: true, hasTouch: true});
        await machi(p, 400);
        o.push(await p.evaluate(() => __yori.ba.canvas.width));
      }
      await owari(b, o.join() === '780,390,974,780', '画素の細かさだけが替わっても、絵を合わせ直す', o.join(' → '), ayamari);
    },
    // 歌の返事が無い。待っているあいだも、えらんだ歌に印が付いていて、もう一度押せばやめられる
    async () => {
      const {b, p, ayamari} = await hiraku({hash: '#uka', mae: UTA_KAISEN});
      await heyaHe(p);
      await p.evaluate(() => {
        window.__utaOkure = 6e4;
        document.getElementById('bShigusa').click();
        document.querySelector('#danS button:nth-child(3)').click();
      });
      await machi(p, 400);
      const osu = async () => {
          await p.tap('#nakaS .mochi button');
          await machi(p, 500);
          return p.evaluate(() => [
            document.querySelector('#nakaS .mochi button').getAttribute('aria-pressed'),
            __yori.utau.machi || '',
            document.getElementById('tsuge').innerText.replace(/\u200b/g, ''),
          ]);
        },
        a = await osu(),
        c = await osu();
      await owari(
        b,
        a[0] === 'true' && a[1] === 'uta' && /支度/.test(a[2]) && c[0] === 'false' && !c[1] && !/支度/.test(c[2]),
        '歌の支度を待つあいだに、もう一度押せばやめられる',
        `${a.join('・')} → ${c.join('・')}`,
        ayamari
      );
    },
    // ふたり目が来て、先の御霊が脇へ歩きだしたところで触れる。二度目からは身ぶりでこたえるので、足が止まる。そのあと、となりまで歩くか
    async () => {
      const {b, p, ayamari} = await hiraku({hash: '#uka', d: 1});
      await heyaHe(p);
      await p.evaluate(() => {
        __yori.S.hito[0].kazu = 1; // 一度は触れてある
        void __yori.isshoni(__yori.WAKU_BY.oto);
      });
      await p.waitForFunction(() => __yori.S.hito.length === 2 && __yori.S.hito[0].saki, {timeout: 15000});
      await machi(p, 120);
      const aida = () =>
          p.evaluate(() => {
            const [a, b] = __yori.S.hito,
              p = a.ne.position,
              q = b.ne.position;
            return Math.hypot(p.x - q.x, p.z - q.z) / ((a.take + b.take) * 0.34);
          }),
        mune = await p.evaluate(() => {
          const {S, ba} = __yori,
            V = S.hito[0].ne.position.clone();
          V.y = S.hito[0].take * 0.35;
          V.project(ba.cam);
          return [(V.x * 0.5 + 0.5) * innerWidth, (0.5 - V.y * 0.5) * innerHeight];
        });
      await p.touchscreen.tap(...mune);
      await machi(p, 150);
      const tomaru = await p.evaluate(() => !__yori.S.hito[0].saki),
        sugu = await aida();
      const t0 = Date.now();
      while ((await aida()) < 0.95 && Date.now() - t0 < 16000) await machi(p, 200);
      const byou = (Date.now() - t0) / 1000;
      await machi(p, 1500);
      const ato = await aida(),
        aruku = await p.evaluate(() => __yori.S.hito.some(m => m.saki));
      await owari(
        b,
        tomaru && sugu < 0.8 && ato > 0.95 && !aruku,
        '並ぶ途中で触れられて足を止めても、仲間に重なったままにならない',
        `触れたとき ${sugu.toFixed(2)} → ${byou.toFixed(1)}秒で ${ato.toFixed(2)}（1で決まりの間）`,
        ayamari
      );
    }
  );
  await narabete(sagyou, 'niban');
}

// ── 三巡目: 押していた指・歌の頼みの行き先・部屋のカメラの、めったに重ならない順番 ──
// 指を置いたまま待って、離す（naka: そのあいだにすること）
const nagaosu = async (p, x, y, ms, naka) => {
    await p.touchscreen.touchStart(x, y);
    if (naka) await naka();
    await machi(p, ms);
    await p.touchscreen.touchEnd();
    await machi(p, 600);
  },
  // 歌の板から、持ち歌でない歌をえらぶ
  utaE = async (p, ji, dou) => {
    await p.evaluate(() => document.getElementById('itaS').hidden && document.getElementById('bShigusa').click());
    await machi(p, 200);
    await osuJi(p, '#danS button', '歌と舞');
    await machi(p, 200);
    await osuJi(p, '#nakaS .te', ji);
    await machi(p, 250);
    if (dou) await p.evaluate(d => document.querySelector(`#nakaM .kimeru .${d}`)?.click(), dou);
  },
  okure = (na, ms) => ({okure: f => (f.startsWith(na) ? ms : 0)}),
  // 頭と足もとが画面のどこに見えているかを、毎コマ控える
  kakitome = p =>
    p.evaluate(() => {
      const V = __yori.S.hito[0].ne.position.clone();
      window.__k = [];
      (function f() {
        const c = __yori.ba.cam;
        if (__yori.ba.w === innerWidth)
          for (const m of __yori.S.hito) {
            V.copy(m.ne.position).y += m.teppenHi * m.take;
            const ue = (0.5 - V.project(c).y * 0.5) * innerHeight,
              x = (m.atamaPos(V).project(c).x * 0.5 + 0.5) * innerWidth,
              y = (0.5 - V.y * 0.5) * innerHeight;
            __k.push({ue, x, y, w: innerWidth});
          }
        requestAnimationFrame(f);
      })();
    }),
  atamaHaba = p => p.evaluate(() => __yori.ba.uwa.atama.map(a => [a[0] - a[2] * 1.2, a[0] + a[2] * 1.2].map(Math.round)));

async function sanban() {
  const muki = async (p, w, h) => {
      await p.setViewport({width: w, height: h, deviceScaleFactor: 1, isMobile: true, hasTouch: true});
    },
    heyaE = async (p, h) => {
      await p.evaluate(h => __yori.heyaKae(__yori.HEYA_BY[h]), h);
      await machi(p, 500);
    },
    miseteru = p => p.evaluate(() => [!document.getElementById('utsushi').hidden, !!__yori.naka().utsusu, !document.getElementById('fumi').hidden]);
  const sagyou = [
    // 止めようと押している指を離さないうちに、上限やカメラの停止で写しが出る。離した指で、録れたものを捨てない
    async () => {
      const {b, p, ayamari} = await hiraku({hash: '#uka'});
      await tsukueHe(p, {yobu: true});
      // 「動画」の釦の上で、写しの「もどる」にも重なる所を、先に一本録って探しておく
      const waku = id =>
        p.evaluate(id => {
          const r = document.getElementById(id).getBoundingClientRect();
          return [r.left, r.top, r.right, r.bottom];
        }, id);
      const x = await waku('douga');
      await p.tap('#douga');
      await machi(p, 1700);
      await p.tap('#douga');
      await p.waitForFunction(() => __yori.naka().utsusu?.f && document.querySelector('#uE video')?.videoWidth, {timeout: 9000});
      await machi(p, 400);
      const y = await waku('uToji');
      await p.tap('#uToji');
      await machi(p, 700);
      const s = [0, 1].map(i => (Math.max(x[i], y[i]) + Math.min(x[i + 2], y[i + 2])) / 2);
      await p.tap('#douga');
      await machi(p, 1500);
      await nagaosu(p, ...s, 2800, () => p.evaluate(() => void setTimeout(() => __yori.kamera.suji.dispatchEvent(new Event('ended')), 400)));
      const a = await miseteru(p),
        atari = a[0] ? await p.evaluate(s => document.elementFromPoint(...s)?.closest('button')?.id || '', s) : 'uToji';
      if (a[0]) await p.tap('#uToji');
      await machi(p, 400);
      const c = await miseteru(p);
      await owari(
        b,
        atari === 'uToji' && a[0] && a[1] && !c[0],
        '録り終えたときに押していた指を離しても、写しは残る。押し直せば閉じる',
        `離した所の釦「${atari}」・写し${a[0]} → 押し直して${c[0]}`,
        ayamari
      );
    },
    // 閉じたカメラの前で、「動画」を長く押す。出てきた札の釦を、離した指で押したことにしない
    async () => {
      const {b, p, ayamari} = await hiraku({hash: '#uka', w: 568, h: 232});
      await tsukueHe(p, {yobu: true});
      await p.evaluate(() => {
        const g = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
        window.__yobi = 0;
        navigator.mediaDevices.getUserMedia = (...a) => (__yobi++, g(...a));
      });
      await urahe(p, true);
      await machi(p, 800);
      await urahe(p, false);
      await machi(p, 400);
      await p.tap('#fumi .maru');
      await machi(p, 400);
      const s = await p.evaluate(() => {
        const r = document.getElementById('douga').getBoundingClientRect();
        return [r.left + r.width / 2, r.top + r.height / 2];
      });
      await nagaosu(p, ...s, 1750);
      await machi(p, 900);
      const r = await p.evaluate(() => [__yobi, __yori.kamera.aita, __yori.S.tokoro, !document.getElementById('fumi').hidden]);
      await owari(b, r.join() === '0,false,kamera,true', '閉じたカメラは、長押しを離しただけではひらかない', r.join(), ayamari);
    },
    // 一曲ぶん録る歌をえらんで、すぐ手引きをひらく。裏で始めない。場を替えたら、録画の約束も消える。閉じれば始まる
    async () => {
      const {b, p, ayamari} = await hiraku({hash: '#uka'});
      await tsukueHe(p, {yobu: true});
      await p.evaluate(() => {
        const f = MediaRecorder.prototype.start;
        window.__roku = 0;
        MediaRecorder.prototype.start = function (...a) {
          __roku++;
          return f.apply(this, a);
        };
      });
      // ma: 歌をえらんでから、手引きをひらくまで（録りはじめる前には、0.75秒の一呼吸がある）
      const utau = async ma => {
        await p.evaluate(ma => {
          __yori.S.utaRoku = true;
          __yori.utau(__yori.UTA.find(u => u.id === __yori.S.nushi.hito.uta[0]));
          setTimeout(() => document.getElementById('chouB').click(), ma);
        }, ma);
        await machi(p, 3000 + ma);
        return p.evaluate(() => [__roku, !!__yori.oto.uta, !document.getElementById('fumi').hidden]);
      };
      const a = await utau(300);
      await p.evaluate(() => document.querySelector('#fumiN .oshi.shizu').click()); // 背景の中で会う
      await p.waitForFunction(() => __yori.S.tokoro === 'heya' && __yori.S.hito[0]?.arawaT < 0, {timeout: 9000});
      await machi(p, 1800);
      const c = await p.evaluate(() => [__roku, !!__yori.oto.uta]),
        d = await utau(0);
      await p.evaluate(() => document.querySelector('#fumi .maru').click());
      const e = await p
        .waitForFunction(() => __roku === 1 && __yori.mai.mai && __yori.naka().rokuA, {timeout: 6000})
        .then(() => true)
        .catch(() => false);
      await owari(
        b,
        a.join() === '0,false,true' && c.join() === '0,false' && d.join() === '0,false,true' && e,
        '手引きの裏で、歌や録画を始めない。閉じてから始まる',
        `机${a.join()}・部屋へ移って${c.join()}・部屋${d.join()}・閉じたあと${e}`,
        ayamari
      );
    },
    // 迎えに行っているあいだに音を切る。来た御霊が、音を戻して録りはじめない
    async () => {
      const {b, p, ayamari} = await hiraku({hash: '#uka', kaisen: okure('sakuya', 2300)});
      await heyaHe(p);
      await kotozute(p, {roku: true, dou: 'omo'});
      await machi(p, 500);
      await p.evaluate(() => document.getElementById('chouB').click());
      await machi(p, 300);
      await p.evaluate(() => document.querySelector('#fumiN input[type=checkbox]').click());
      const kitta = await p.evaluate(() => !__yori.oto.on);
      await p.keyboard.press('Escape');
      await p.waitForFunction(() => __yori.S.hito.length === 2 && __yori.S.hito[1].arawaT < 0, {timeout: 9000});
      await machi(p, 3200);
      const r = await p.evaluate(() => [__yori.oto.on, __yori.mai.mai, __yori.naka().rokuA]);
      await owari(
        b,
        kitta && r.join() === 'false,false,false',
        '音を切ったあとに着いた御霊が、音を戻して歌いださない',
        `${kitta} ${r.join()}`,
        ayamari
      );
    },
    // 電話を横にして、まだだれも置かないうちに「替える」。替わる相手は居ない。選び直した一人が、札の所に立つ
    async () => {
      const {b, p, ayamari} = await hiraku({hash: '#uka', w: 844, h: 390});
      await tsukueHe(p);
      await p.evaluate(() => document.getElementById('erabuB').click());
      await machi(p, 400);
      await p.evaluate(() => document.querySelector('#nakaM [data-key=sakuya]').click());
      await machi(p, 200);
      const ji = await p.evaluate(() => [...document.querySelectorAll('#nakaM .kimeru button')].map(b => b.textContent.trim()));
      await p.evaluate(() => document.querySelector('#nakaM .kimeru button').click());
      await p
        .waitForFunction(() => __yori.S.matsu?.waku.key === 'sakuya' && !document.getElementById('yobu').disabled, {timeout: 9000})
        .catch(() => {});
      await p.evaluate(() => (moshi.ugoku(0), document.getElementById('yobu').click()));
      await machi(p, 2600);
      const u = await ueshita(p);
      await owari(
        b,
        !/替わる/.test(ji.join()) && u.length === 1 && u[0].key === 'sakuya' && u[0].x > 40 && u[0].x < 804 && u[0].ue > 0 && u[0].shita < 390,
        '横にして、置く前に替えても、選んだ一人が画面の中に立つ',
        `釦 ${ji.join('・')}／${JSON.stringify(u)}`,
        ayamari
      );
    },
    // 置く前・替わる途中に、同じ御霊をもう一度えらぶ
    async () => {
      const {b, p, ayamari} = await hiraku({hash: '#uka', w: 844, h: 390, kaisen: okure('sakuya', 1800)});
      await tsukueHe(p, {yobu: true});
      const osu = q => p.evaluate(q => document.querySelector(q)?.click(), q),
        kazu = k => p.evaluate(k => __yori.S.hito.filter(m => m.waku.key === k).length, k),
        yobu = async () => {
          await p.waitForFunction(() => !document.getElementById('yobu').disabled, {timeout: 6000}).catch(() => {});
          await osu('#yobu');
          await machi(p, 1500);
        };
      await p.evaluate(() => void __yori.isshoni(__yori.WAKU_BY.dan));
      await p.waitForFunction(() => __yori.S.matsu?.waku.key === 'dan', {timeout: 9000});
      await osu('#erabuB');
      await machi(p, 300);
      await osu('#nakaM [data-key=dan]');
      await machi(p, 150);
      const ji = await p.evaluate(() => [...document.querySelectorAll('#nakaM .kimeru button')].map(b => b.textContent.trim()).join('・'));
      await osu('#nakaM .kimeru button');
      await machi(p, 1500);
      await yobu();
      const dan = await kazu('dan');
      // 替わる一人を待ちながら、別の一人を足し、札の列で、待っている一人をえらぶ
      await p.evaluate(() => void __yori.irekae(__yori.WAKU_BY.sakuya));
      await machi(p, 100);
      await p.evaluate(() => void __yori.isshoni(__yori.WAKU_BY.oto));
      await machi(p, 300);
      await p.evaluate(() => void __yori.erabu(__yori.WAKU_BY.sakuya));
      await machi(p, 3600);
      await yobu();
      const saku = await kazu('sakuya');
      await owari(
        b,
        dan === 1 && saku === 1,
        '置く前や替わる途中にえらび直しても、同じ御霊は二人にならない',
        `断${dan}人（${ji}）・咲耶${saku}人`,
        ayamari
      );
    },
    // 歌の頼みは、あとの一つだけ
    async () => {
      const {b, p, ayamari} = await hiraku({hash: '#uka', kaisen: okure('oto_2026', 1500)});
      await heyaHe(p);
      await utaE(p, '無用の火', 'omo');
      await machi(p, 350);
      await utaE(p, 'あかるい係', 'omo');
      await p.waitForFunction(() => __yori.S.hito.length === 3 && __yori.S.hito[2].arawaT < 0, {timeout: 12000});
      const a = await p
        .waitForFunction(() => __yori.oto.uta?.u.id, {timeout: 9000})
        .then(h => h.jsonValue())
        .catch(() => '');
      const machigai = await p.evaluate(() => __yori.UTA.find(u => /無用の火/.test(u.na))?.id);
      await owari(b, a && a !== machigai, '歌を二つ頼んだら、あとに頼んだほうを歌う', `歌ったのは ${a}`, ayamari);
    },
    async () => {
      const {b, p, ayamari} = await hiraku({hash: '#uka', kaisen: okure('sakuya', 3600)});
      await heyaHe(p);
      await kotozute(p, {roku: true, dou: 'omo'});
      await machi(p, 200);
      await p.evaluate(() => void __yori.utau(__yori.UTA.find(u => u.id === __yori.WAKU_BY.uka.e.uta[0])));
      await p.waitForFunction(() => __yori.mai.mai && __yori.naka().rokuA, {timeout: 9000});
      await machi(p, 900);
      await p.tap('#douga');
      await p.waitForFunction(() => __yori.S.hito.length === 2 && __yori.S.hito[1].arawaT < 0, {timeout: 9000});
      await p.waitForFunction(() => __yori.naka().utsusu?.f, {timeout: 9000});
      await machi(p, 900);
      await p.tap('#uToji');
      await machi(p, 3200);
      const r = await p.evaluate(() => [__yori.mai.mai, !!__yori.oto.uta]);
      await owari(b, r.join() === 'false,false', '別の歌を歌い終わったあとで、前に頼んだ歌が動きださない', r.join(), ayamari);
    },
    // 部屋で二本指で寄せただけでは、机での丈を決めたことにしない
    async () => {
      const {b, p, ayamari} = await hiraku({hash: '#uka'});
      await heyaHe(p);
      await p.evaluate(() => {
        const a = document.getElementById('ba');
        for (const [t, i, x] of [
          ['pointerdown', 1, 100],
          ['pointerdown', 2, 200],
          ['pointermove', 2, 350],
          ['pointerup', 2, 350],
          ['pointerup', 1, 100],
        ])
          a.dispatchEvent(new PointerEvent(t, {pointerId: i, clientX: x, clientY: 110}));
      });
      const yori = await p.evaluate(() => __yori.heya.yoriTo);
      await p.evaluate(() => __yori.modoru());
      await muki(p, 844, 390);
      await machi(p, 500);
      await tsukueHe(p);
      await p.evaluate(() => (moshi.ugoku(0), document.getElementById('yobu').click()));
      await p.waitForFunction(() => __yori.S.hito[0]?.arawaT < 0, {timeout: 9000});
      const [u] = await ueshita(p);
      await owari(
        b,
        yori > 1.2 && u.ue > 0 && u.shita < 390,
        '部屋で寄せただけなら、横持ちの机でも頭まで入る丈で立つ',
        `寄り${yori.toFixed(1)}倍・頭${u.ue}px 足もと${u.shita}px`,
        ayamari
      );
    },
    // 机で頼んだ「替わる」が、部屋まで追ってこない
    async () => {
      const {b, p, ayamari} = await hiraku({hash: '#uka', kaisen: okure('sakuya', 2600)});
      await tsukueHe(p, {yobu: true});
      await p.evaluate(() => void __yori.irekae(__yori.WAKU_BY.sakuya));
      await machi(p, 200);
      await p.evaluate(() => {
        navigator.mediaDevices.getUserMedia = () => Promise.reject(new DOMException('no', 'NotAllowedError'));
        __yori.kamera.suji.dispatchEvent(new Event('ended'));
      });
      await p.waitForFunction(() => !document.getElementById('fumi').hidden, {timeout: 5000});
      await p.evaluate(() => document.querySelector('#fumiN .oshi.omo').click());
      await machi(p, 500);
      await osuJi(p, '#fumiN .oshi', 'カメラを使わず');
      await p.waitForFunction(() => __yori.S.tokoro === 'heya', {timeout: 9000});
      await machi(p, 4200);
      const r = await dare(p);
      await owari(b, r === 'uka', '机で頼んだ入れ替わりが、部屋まで追ってこない', r, ayamari);
    },
    // 共有の返事を待つあいだに、名札を替える
    async () => {
      const {b, p, ayamari} = await hiraku({
        hash: '#uka',
        mae: () => {
          window.__shared = 0;
          Object.defineProperties(navigator, {
            canShare: {configurable: true, value: () => true},
            share: {configurable: true, value: () => (__shared++, new Promise(r => setTimeout(r, 2600)))},
          });
        },
      });
      await heyaHe(p);
      await p.tap('#shatta');
      await utsushiMade(p);
      await p.tap('#nokosu');
      await machi(p, 200);
      await p.evaluate(() => document.getElementById('naireB').click());
      await machi(p, 700);
      const tome = await p.evaluate(() => ['nokosu', 'miseru'].map(i => document.getElementById(i).disabled));
      await p.evaluate(() => document.getElementById('nokosu').click());
      const kai = await p.evaluate(() => __shared);
      await machi(p, 2600);
      const ato = await p.evaluate(() => ['nokosu', 'miseru'].map(i => document.getElementById(i).disabled));
      await owari(
        b,
        tome.join() === 'true,true' && kai === 1 && ato.join() === 'false,false',
        '共有の返事を待つあいだに名札を替えても、二度は頼まない',
        `待つあいだ${tome.join()}・${kai}回・返事のあと${ato.join()}`,
        ayamari
      );
    },
    // 閉じたカメラの前で、歌ごと録ると頼む。録れないことを告げる
    async () => {
      const {b, p, ayamari} = await hiraku({hash: '#uka'});
      await tsukueHe(p, {yobu: true});
      await urahe(p, true);
      await machi(p, 800);
      await urahe(p, false);
      await machi(p, 400);
      await p.tap('#fumi .maru');
      await machi(p, 300);
      await p.evaluate(() => {
        __yori.S.utaRoku = true;
        __yori.utau(__yori.UTA.find(u => u.id === __yori.S.nushi.hito.uta[0]));
      });
      await machi(p, 1500);
      const r = await p.evaluate(() => [
        !document.getElementById('fumi').hidden,
        /歌/.test(document.getElementById('fumi').innerText),
        !!__yori.oto.uta || !!__yori.naka().rokuA,
      ]);
      await owari(b, r.join() === 'true,true,false', '閉じたカメラの前では歌を録れないことを、告げる', r.join(), ayamari);
    },
    // 替わる一人を待つあいだに、置き直す
    async () => {
      const {b, p, ayamari} = await hiraku({hash: '#uka', kaisen: okure('sakuya', 1200)});
      await tsukueHe(p, {yobu: true});
      await p.evaluate(() => void __yori.irekae(__yori.WAKU_BY.sakuya));
      await p.evaluate(() => document.getElementById('bShigusa').click());
      await machi(p, 200);
      await osuJi(p, '#danS button', '置き方');
      await machi(p, 200);
      await osuJi(p, '#nakaS button', '置き直す');
      await machi(p, 3600);
      const r = await p.evaluate(() => [__yori.S.matsu?.waku.key, __yori.S.hito.length, document.getElementById('yobu').disabled]);
      await owari(b, r.join() === 'uka,0,false', '置き直している途中に、替わる一人が来て、移す人が消えない', r.join(), ayamari);
    },
    // 歩いている途中で持ち替える
    async () => {
      const {b, p, ayamari} = await hiraku({hash: '#uka', w: 844, h: 390, d: 1}),
        o = [];
      await heyaHe(p);
      for (const [heya, x] of [
        ['yoi', 720],
        ['yoi', 124],
        ['tsukimi', 720],
      ]) {
        await muki(p, 844, 390);
        await machi(p, 500);
        await heyaE(p, heya);
        await p.touchscreen.tap(x, 275);
        await machi(p, 300);
        const aruku = await p.evaluate(() => !!__yori.S.hito[0].saki);
        await muki(p, 390, 844);
        await machi(p, 3400);
        const [[l, r]] = await atamaHaba(p);
        o.push({na: `${heya} ${x}`, l, r, aruku});
      }
      await owari(
        b,
        o.every(a => a.aruku && a.l >= -4 && a.r <= 394),
        '歩いている途中で縦に持ち替えても、画面の中で止まる',
        o.map(a => `${a.na}: 頭${a.l}〜${a.r}px`).join('／'),
        ayamari
      );
    },
    // 右に板をひらいたまま背景を替え、板を閉じる。ひらいているあいだも、閉じたあとも、三人が見えている
    async () => {
      const {b, p, ayamari} = await hiraku({hash: '#uka', w: 1024, h: 768, d: 1}),
        o = [];
      await heyaHe(p);
      for (const k of ['izuna', 'benten']) {
        await p.evaluate(k => void __yori.isshoni(__yori.WAKU_BY[k]), k);
        await p.waitForFunction(k => __yori.S.hito.some(m => m.waku.key === k && m.arawaT < 0), {timeout: 15000}, k);
      }
      let semai = 1e9;
      for (const [w, h] of [
        [1024, 768],
        [568, 568],
        [844, 390],
      ]) {
        await muki(p, w, h);
        await machi(p, 500);
        for (const heya of ['ido', 'tsukimi', 'monzen']) {
          await p.evaluate(() => document.getElementById('itaS').hidden && document.getElementById('bShigusa').click());
          await heyaE(p, heya);
          await machi(p, 900);
          const ita = await p.evaluate(() => document.getElementById('itaS').getBoundingClientRect().left),
            a = await atamaHaba(p);
          await p.evaluate(() => document.querySelector('#itaS [data-toji]').click());
          await machi(p, 1200);
          const c = await atamaHaba(p),
            hashi = [
              Math.min(...a.map(v => v[0])),
              ita - Math.max(...a.map(v => v[1])),
              Math.min(...c.map(v => v[0])),
              w - Math.max(...c.map(v => v[1])),
            ];
          semai = Math.min(semai, ...hashi);
          if (Math.min(...hashi) < -4)
            o.push(`${w}×${h} ${heya} ひらいて ${Math.round(hashi[0])}・${Math.round(hashi[1])}／閉じて ${hashi[2]}・${hashi[3]}`);
        }
      }
      await owari(
        b,
        !o.length,
        '右の板の開け閉めで、三人のだれも切れない',
        o.length ? `9とおりのうち${o.length}: ${o.slice(0, 3).join('｜')}` : `端までいちばん狭くて ${Math.round(semai)}px`,
        ayamari
      );
    },
    // 歩かせた先で、右の板をひらく
    async () => {
      const {b, p, ayamari} = await hiraku({hash: '#uka', w: 844, h: 390, d: 1}),
        o = [];
      await heyaHe(p);
      for (const [heya, x] of [
        ['yoi', 720],
        ['yoi', 124],
        ['fuzukue', 700],
        ['hiroba', 700],
      ]) {
        await heyaE(p, heya);
        await p.touchscreen.tap(x, 275);
        await p.waitForFunction(() => !__yori.S.hito[0].saki, {timeout: 9000});
        await machi(p, 300);
        const [mae] = await atamaHaba(p);
        for (const id of ['bShigusa', 'bMitama']) {
          await p.evaluate(id => document.getElementById(id).click(), id);
          await machi(p, 1100);
          const ita = await p.evaluate(i => document.getElementById(i).getBoundingClientRect().left, id === 'bShigusa' ? 'itaS' : 'itaM'),
            [[l, r]] = await atamaHaba(p);
          o.push({na: `${heya} ${x}`, l, r, ita, mae});
        }
        await p.evaluate(() => document.querySelector('#itaM [data-toji]').click());
        await machi(p, 700);
      }
      const warui = o.filter(a => a.l < -2 || a.r > a.ita + 2);
      await owari(
        b,
        !warui.length,
        '歩かせた先で右に板をひらいても、顔が板に隠れない',
        (warui.length ? warui : o.filter((_, i) => !(i % 2)))
          .map(a => `${a.na}: ${a.l}〜${a.r}px（板${Math.round(a.ita)}px）`)
          .slice(0, 4)
          .join('／'),
        ayamari
      );
    },
    // 寄せたまま舞を始める
    async () => {
      const {b, p, ayamari} = await hiraku({hash: '#nemu', w: 844, h: 390, d: 1}),
        o = [];
      await heyaHe(p);
      await kakitome(p);
      for (const heya of ['yoi', 'fuzukue']) {
        await heyaE(p, heya);
        await p.evaluate(() => {
          __yori.heya.yoriTo = 2.6;
          __yori.S.jibunYori = true;
        });
        await machi(p, 1200);
        await p.evaluate(() => {
          __k.length = 0;
          void __yori.utau(__yori.UTA.find(u => u.id === __yori.S.nushi.hito.uta[0]));
        });
        await p.waitForFunction(() => __yori.mai.mai, {timeout: 9000});
        await machi(p, 3500);
        o.push(await p.evaluate(() => Math.round(Math.min(...__k.map(a => a.ue)))));
        await p.evaluate(() => __yori.utaOwari(false));
        await machi(p, 900);
      }
      await owari(
        b,
        Math.min(...o) > 0,
        '寄せたまま舞を始めても、頭が画面の上へ切れない',
        `いちばん高い頭の先 宵の間${o[0]}px 文机${o[1]}px`,
        ayamari
      );
    },
    // 寄せたまま、横につまんで動かす。指の動いた分だけ動き、奥へ逃げない
    async () => {
      const {b, p, ayamari} = await hiraku({hash: '#uka', d: 1}),
        o = [];
      await heyaHe(p);
      for (const [heya, yori] of [
        ['yoi', 1.75],
        ['fuzukue', 1.75],
        ['yoi', 1],
      ]) {
        await heyaE(p, heya);
        await p.evaluate(y => (__yori.heya.yoriTo = y), yori);
        await machi(p, 1200);
        const mae = await p.evaluate(() => {
            const m = __yori.S.hito[0],
              q = m.ne.position,
              V = q.clone(),
              x = (V.project(__yori.ba.cam).x * 0.5 + 0.5) * innerWidth;
            V.copy(q).y += m.take * 0.3;
            return {x, z: q.z, mune: [x, (0.5 - V.project(__yori.ba.cam).y * 0.5) * innerHeight]};
          }),
          t = p.touchscreen,
          ugoki = 80;
        await t.touchStart(...mae.mune);
        for (let i = 1; i <= 10; i++) {
          await t.touchMove(mae.mune[0] + (ugoki * i) / 10, mae.mune[1]);
          await machi(p, 40);
        }
        await machi(p, 700);
        const ato = await p.evaluate(() => {
          const m = __yori.S.hito[0],
            q = m.ne.position;
          return {x: (q.clone().project(__yori.ba.cam).x * 0.5 + 0.5) * innerWidth, z: q.z / m.take, t: m.tsumande};
        });
        await t.touchEnd();
        await machi(p, 1500);
        const [[l, r]] = await atamaHaba(p);
        o.push({na: `${heya} ${yori}倍`, x: ato.x - mae.x, z: ato.z - mae.z, t: ato.t, l, r});
        await p.evaluate(() => {
          __yori.heya.yoriTo = 1;
          __yori.S.hito[0].ne.position.set(0, 0, 0);
        });
        await machi(p, 500);
      }
      await owari(
        b,
        o.every(a => a.t && Math.abs(a.x - 80) < 12 && Math.abs(a.z) < 0.12 && a.l > -4 && a.r < 394),
        '寄せたまま横につまむと、指の動いた分だけ動き、奥へ逃げない',
        o.map(a => `${a.na}: 横${Math.round(a.x)}px 奥${a.z.toFixed(2)}`).join('／') + '（指は80px）',
        ayamari
      );
    },
    // 寄せて板をひらいたまま、持ち替える。前の向きの寸法が残って、頭が画面の外を通らない
    async () => {
      const {b, p, ayamari} = await hiraku({hash: '#benten', d: 1}),
        o = [];
      await heyaHe(p);
      await kakitome(p);
      for (const heya of ['yoi', 'fuzukue']) {
        await muki(p, 390, 844);
        await machi(p, 500);
        await heyaE(p, heya);
        await p.evaluate(() => {
          __yori.heya.yoriTo = 2.6;
          document.getElementById('itaS').hidden && document.getElementById('bShigusa').click();
          document.querySelector('#danS button:nth-child(3)').click();
        });
        await machi(p, 1200);
        for (const [w, h] of [
          [844, 390],
          [390, 844],
        ]) {
          await p.evaluate(() => (__k.length = 0));
          await muki(p, w, h);
          await machi(p, 900);
          o.push(
            await p.evaluate(
              (w, h, na) => {
                const k = __k.filter(a => a.w === w);
                return {
                  na,
                  ue: Math.round(Math.min(...k.map(a => a.y))),
                  shita: Math.round(Math.max(...k.map(a => a.y))),
                  h,
                  zure: Math.round(Math.max(...k.map(a => Math.abs(a.y - k.at(-1).y)))),
                };
              },
              w,
              h,
              `${heya} ${w}×${h}`
            )
          );
        }
      }
      await owari(
        b,
        o.every(a => a.ue > 0 && a.shita < a.h && a.zure < 40),
        '板をひらいたまま持ち替えても、頭が画面の外を通らない',
        o.map(a => `${a.na}: 頭${a.ue}〜${a.shita}px（落ち着くまで${a.zure}px）`).join('／'),
        ayamari
      );
    },
  ];
  await narabete(sagyou, 'sanban');
}

// ── 体の動き ──
async function karada() {
  const sagyou = [
    // 歩いている途中で、はじめの画面へ戻る
    async () => {
      const {b, p, ayamari} = await hiraku({hash: '#uka'});
      await heyaHe(p);
      await machi(p, 600);
      await p.evaluate(() => {
        const m = __yori.S.nushi;
        m.aruku(-m.take * 2.4, 0);
      });
      await machi(p, 500);
      await p.evaluate(() => __yori.modoru());
      await machi(p, 3600);
      const [r] = await ueshita(p);
      await owari(b, r && r.x > 60 && r.x < 330 && r.ue > 0, '歩いている途中で戻っても、はじめの画面に立っている', JSON.stringify(r), ayamari);
    },
    // ふたり・三人で、画面の端や仲間の向こうへ歩かせる。画面から出ず、突き抜けない
    async () => {
      const {b, p, ayamari} = await hiraku({hash: '#uka', h: 740});
      await heyaHe(p);
      await machi(p, 800);
      const o = [];
      for (const [k, saki] of [
        [
          'oto',
          [
            [15, 593],
            [375, 593],
          ],
        ],
        [
          'sakuya',
          [
            [15, 593],
            [195, 600],
            [375, 593],
            [120, 610],
          ],
        ],
      ]) {
        await p.evaluate(k => void __yori.isshoni(__yori.WAKU_BY[k]), k);
        await p.waitForFunction(k => __yori.S.hito.some(m => m.waku.key === k && m.arawaT < 0), {timeout: 15000}, k);
        await machi(p, 2600);
        for (const [x, y] of saki) {
          await p.touchscreen.tap(x, y);
          let hashi = 0,
            chikai = 9;
          for (let i = 0; i < 26; i++) {
            await machi(p, 110);
            const r = await p.evaluate(() => {
              const S = __yori.S,
                V = S.hito[0].ne.position.constructor;
              let c = 9;
              for (const a of S.hito)
                for (const b of S.hito)
                  if (a !== b)
                    c = Math.min(c, Math.hypot(a.ne.position.x - b.ne.position.x, a.ne.position.z - b.ne.position.z) / ((a.take + b.take) * 0.34));
              return [Math.max(...S.hito.map(m => Math.abs(m.atamaPos(new V()).project(__yori.ba.cam).x))), c];
            });
            hashi = Math.max(hashi, r[0]);
            chikai = Math.min(chikai, r[1]);
          }
          o.push([k === 'oto' ? 2 : 3, x, +hashi.toFixed(2), +chikai.toFixed(2)]);
        }
      }
      await owari(
        b,
        o.every(x => x[2] < 0.95 && x[3] > 0.75),
        '仲間の向こうや画面の端へ歩かせても、画面から出ず、突き抜けない',
        o.map(x => `${x[0]}人→${x[1]}px 端${x[2]} 間${x[3]}`).join('・') + '（端は1で画面の端・間は1でちょうど隣）',
        ayamari
      );
    },
    // えらんだ姿が、触れても・つまんでも・放っておいても、くずれない
    async () => {
      const {b, p, ayamari} = await hiraku({hash: '#izuna'});
      await heyaHe(p);
      await p.evaluate(() => document.getElementById('bShigusa').click());
      await machi(p, 250);
      await osuJi(p, '#nakaS button', '腰をおろす');
      await machi(p, 700);
      await p.evaluate(() => document.getElementById('bShigusa').click());
      const suwaru = () => p.evaluate(() => __yori.S.nushi.shigusaId);
      const r = [await suwaru()];
      for (let i = 0; i < 3; i++) {
        await p.evaluate(() => __yori.kotae(__yori.S.nushi));
        await machi(p, 500);
      }
      r.push(await suwaru());
      // 撮る誘いの時が来ても
      await p.evaluate(() => {
        __yori.S.nushi.sasoi = 0.01;
        __yori.S.nushi.hima_ = 99;
      });
      await machi(p, 900);
      r.push(await suwaru());
      // つまんで置く
      const [q] = await ueshita(p),
        y = q.shita - 22; // 座ると頭が下りてくるので、膝のあたり（頭に触れると、なでるほうになる）
      const c = await p.createCDPSession(),
        t = (type, x, y) => c.send('Input.dispatchTouchEvent', {type, touchPoints: type === 'touchEnd' ? [] : [{x, y}]});
      await t('touchStart', q.x, y);
      await machi(p, 500);
      for (let i = 1; i <= 8; i++) {
        await t('touchMove', q.x + i * 6, y);
        await machi(p, 30);
      }
      const motsu = await p.evaluate(() => __yori.S.nushi.shigusaId);
      await t('touchEnd');
      await machi(p, 900);
      r.push(await suwaru());
      await owari(
        b,
        r.every(x => x === 'suwaru') && motsu !== 'suwaru',
        'えらんだ姿は、触れても、つまんで置いても、くずれない',
        `${r.join('・')}（つまむあいだ ${motsu}）`,
        ayamari
      );
    },
    // 決め姿から決め姿へ、振から振へ。腕が一コマで飛ばない。手拍子で両手が合う（一コマ 1/60 秒の、決まった刻みで測る）
    async () => {
      const {p, owari: tojiru} = await dai(
        `import {Ba} from './ba.js'; import {Mitama, yomu} from './mitama.js'; import {FURI} from './kata.js'; import MEIBO from './data/meibo.json'; import {Quaternion, Vector3} from 'three';
        const ba = new Ba(document.querySelector('canvas')); ba.resize(200, 300, 1);
        const c = ba.cam; c.position.set(0, .15, .42); c.lookAt(0, .1, 0); c.updateMatrixWorld(true);
        const HONE = ['RightArm', 'LeftArm', 'RightForeArm', 'LeftForeArm'], HZ = 125 / 60;
        window.hakaru = async id => {
          const h = MEIBO.find(e => e.id === id), m = new Mitama(h, h.m, await yomu(h.m.f), {take: .2}), mae = HONE.map(() => new Quaternion()), q = new Quaternion();
          ba.hashiraGun.add(m.ne); m.ne.visible = true; m.jidou = false; m.arawaT = -1; m.miesou = 1; m.muki = 0; m.tatsu(.1);
          let t = 0;
          const koma = () => {
              HONE.forEach((n, i) => m.H[n].getWorldQuaternion(mae[i]));
              m.update(1 / 60, c); m.ne.updateMatrixWorld(true); t += 1 / 60;
              return Math.max(...HONE.map((n, i) => mae[i].angleTo(m.H[n].getWorldQuaternion(q)) * 57.2958));
            },
            nagara = n => { let x = 0; for (let k = 0; k < n; k++) x = Math.max(x, koma()); return x; },
            o = {kime: [0], furi: [0]}, tame = (k, x, na) => x > o[k][0] && (o[k] = [Math.round(x), na]);
          nagara(30);
          let kita = '';
          for (const s of ['koshi', 'banzai', 'hoho', 'kyoshu', 'hiroge', 'yubi', 'banzai', 'koshi', 'hiroge', 'hoho', 'yubi', 'kyoshu', 'koshi']) { m.shigusa(s); tame('kime', nagara(50), kita + '→' + s); kita = s; }
          m.tatsu(.1); nagara(40);
          m.mau('ashidori', () => (t * HZ) / 2);
          const haku = () => t * HZ + .075 * HZ;
          for (const a of Object.keys(FURI)) for (const b of Object.keys(FURI)) if (a !== b) for (const f of [0, 2]) {
            m.furitsuke(a, haku); nagara(50); while ((t * HZ) % 4 < f || (t * HZ) % 4 > f + .1) koma();
            m.furitsuke(b, haku); tame('furi', nagara(30), a + '→' + b);
          }
          m.furitsuke('byoushi', haku); nagara(60);
          // 骨と絵の手の向きが食い違う御霊（ヤーマなど）は、骨でなく、絵の手の側で測る
          const te = n => { const h = m.H[n + 'Hand'], y = m.H[n + 'HandMiddle1'] || m.H[n + 'HandIndex1'] || h, d = m.teMuki[n + 'Hand']; return d ? h.localToWorld(d.clone().multiplyScalar(y.position.length())) : new Vector3().setFromMatrixPosition(y.matrixWorld); }; // prettier-ignore
          o.te = 9;
          for (let k = 0; k < 130; k++) { koma(); o.te = Math.min(o.te, te('Right').distanceTo(te('Left')) / .2); }
          o.te = +o.te.toFixed(3);
          m.suteru();
          return o;
        };
        window.yoi = true;`,
        {w: 200, h: 300}
      );
      const o = {};
      for (const id of ['uka', 'emma', 'yama', 'tobari', 'benten']) o[id] = await p.evaluate(id => hakaru(id), id);
      await tojiru();
      const l = Object.values(o);
      hai(
        l.every(x => x.kime[0] <= 35 && x.furi[0] <= 35),
        '決め姿や振を続けて替えても、腕が一コマで飛ばない',
        Object.entries(o)
          .map(([k, x]) => `${k} ${x.kime.join('度 ')}・${x.furi.join('度 ')}`)
          .join('／')
      );
      // 大きな筆を握るエマは、筆を掲げたまま、空いた手だけで拍を取る
      hai(
        Object.entries(o).every(([k, x]) => (k === 'emma' ? x.te > 0.2 : x.te < 0.055)),
        '手拍子で、両手が胸の前で合う',
        Object.entries(o)
          .map(([k, x]) => `${k} ${x.te}`)
          .join('・') + '（丈に対する、手と手の間）'
      );
    },
    // 絵の土台が落ちて戻ったあと、御霊を替える。もう無い物を片づけようとしない
    async () => {
      const {b, p, ayamari} = await hiraku({hash: '#emma'});
      const keikoku = [];
      p.on('console', m => /INVALID_OPERATION|object does not belong/.test(m.text()) && keikoku.push(m.text()));
      await heyaHe(p);
      await p.evaluate(async () => {
        const e = __yori.ba.r.getContext().getExtension('WEBGL_lose_context');
        e.loseContext();
        await new Promise(r => setTimeout(r, 500));
        e.restoreContext();
      });
      await machi(p, 2200);
      await p.evaluate(() => void __yori.irekae(__yori.WAKU_BY.uka));
      await p.waitForFunction(() => __yori.S.hito[0]?.waku.key === 'uka' && __yori.S.hito[0].arawaT < 0, {timeout: 15000}).catch(() => {});
      await machi(p, 600);
      const r = await dare(p);
      await owari(b, r === 'uka' && !keikoku.length, '絵の土台が落ちて戻ったあとに御霊を替えても、警告が出ない', `警告 ${keikoku.length}件`, ayamari);
    },
    // 電話を横にして舞う。寄っていくうちに、足もとが画面の下へ落ちない
    async () => {
      const {b, p, ayamari} = await hiraku({hash: '#nemu', w: 844, h: 390});
      await heyaHe(p);
      await machi(p, 600);
      const [mae] = await ueshita(p);
      await p.evaluate(() => void __yori.utau(__yori.UTA.find(u => u.id === __yori.S.nushi.hito.uta[0])));
      await p.waitForFunction(() => __yori.mai.mai, {timeout: 15000});
      let ashi = 0,
        atama = 999;
      for (let i = 0; i < 64; i++) {
        await machi(p, 220);
        const [r] = await ueshita(p);
        ashi = Math.max(ashi, r.shita);
        atama = Math.min(atama, r.ue);
      }
      await owari(
        b,
        ashi < 390 - 70 && atama > 0,
        '電話を横にして舞っても、足もとが画面の下へ落ちない',
        `足もと ${mae.shita} → いちばん下 ${ashi}px・頭 ${atama}px（高さ390px）`,
        ayamari
      );
    },
    // 横長の画面で三人並べ、板をひらく。だれも板の裏に隠れない。宵の間でも、板が顔に掛からない
    async () => {
      const {b, p, ayamari} = await hiraku({hash: '#uka', w: 1024, h: 640, te: false});
      await p.click('#heyaE');
      await p.waitForFunction(() => __yori.S.tokoro === 'heya' && __yori.S.hito[0]?.arawaT < 0, {timeout: 12000});
      for (const k of ['izuna', 'sakuya']) {
        await p.evaluate(k => void __yori.isshoni(__yori.WAKU_BY[k]), k);
        await p.waitForFunction(k => __yori.S.hito.some(m => m.waku.key === k && m.arawaT < 0), {timeout: 15000}, k);
      }
      const o = [];
      for (const h of ['monzen', 'kawabe', 'takibi']) {
        await p.evaluate(h => __yori.heyaKae(__yori.HEYA_BY[h]), h);
        await p.evaluate(() => document.getElementById('itaS').hidden && document.getElementById('bShigusa').click());
        await machi(p, 2200);
        const l = await p.evaluate(() => document.getElementById('itaS').getBoundingClientRect().left),
          r = await ueshita(p),
          haba = await p.evaluate(
            () =>
              __yori.S.hito[0].take *
              0.2 *
              (__yori.ba.h / 2 / Math.tan((__yori.ba.cam.fov * Math.PI) / 360) / __yori.ba.cam.position.distanceTo(__yori.S.hito[0].ne.position))
          );
        o.push([h, Math.round(l - Math.max(...r.map(x => x.x)) - haba), Math.min(...r.map(x => x.x)) - Math.round(haba)]);
      }
      await b.close();
      const q = await hiraku({hash: '#uka', kaisen: {dame: f => /bg_/.test(f)}});
      await heyaHe(q.p);
      await q.p.evaluate(() => document.getElementById('bShigusa').click());
      await machi(q.p, 1600);
      const [r] = await ueshita(q.p),
        ita = await q.p.evaluate(() => document.getElementById('itaS').getBoundingClientRect().top),
        mannaka = r.ue + (r.shita - r.ue) * 0.45;
      await owari(
        q.b,
        o.every(x => x[1] > -6 && x[2] > -6) && mannaka < ita && r.ue > 0,
        '板をひらいても、横長の三人も、宵の間のひとりも、顔が隠れない',
        `板までの空き ${o.map(x => x.join(' ')).join('・')}／宵の間 頭${r.ue}px 顎の下${Math.round(mannaka)}px 板${Math.round(ita)}px`,
        [...ayamari, ...q.ayamari]
      );
    },
  ];
  await narabete(sagyou, 'karada');
}

// ── 背景の部屋で、顔と体が画面のどこに見えるか ──
// 頭の先・顎のすこし下（背丈の 0.55）・足もと・体の左右（px）
const kaoMiru = p =>
  p.evaluate(() => {
    const {S, ba} = __yori,
      V = S.hito[0].ne.position.clone();
    return S.hito.map(m => {
      const px = (y, q = m.ne.position) => {
          const v = V.set(q.x, y, q.z).project(ba.cam);
          return [(v.x * 0.5 + 0.5) * innerWidth, (0.5 - v.y * 0.5) * innerHeight];
        },
        atama = m.teppen(V.clone()).y,
        ashi = px(0),
        han = Math.abs(ashi[1] - px(m.take)[1]) * 0.38;
      return {
        na: m.waku.key,
        ue: px(atama)[1],
        ago: px(atama - (m.teppenHi - 0.55) * m.take)[1],
        shita: ashi[1],
        hidari: ashi[0] - han,
        migi: ashi[0] + han,
      };
    });
  });
const yoseru = (p, y) =>
  p.evaluate(y => {
    __yori.heya.yoriTo = y;
  }, y);
async function miekata() {
  const heyaE = async (p, h) => {
      await p.evaluate(h => __yori.heyaKae(__yori.HEYA_BY[h]), h);
      await machi(p, 500);
    },
    narabu = async (p, kumi) => {
      for (const k of kumi) {
        await p.evaluate(k => void __yori.isshoni(__yori.WAKU_BY[k]), k);
        await p.waitForFunction(k => __yori.S.hito.some(m => m.waku.key === k && m.arawaT < 0), {timeout: 15000}, k);
      }
    };
  const sagyou = [
    // 指で寄せたまま（寄せないままも）板をひらく。どの札でも、顔が板のうしろへ入らない。閉じれば、元の寄りに戻る
    ...[
      [390, 844, [1, 1.8]],
      [375, 667, [1, 2.4]],
      [320, 568, [1]],
    ].map(([w, h, yori]) => async () => {
      const {b, p, ayamari} = await hiraku({hash: '#uka', w, h, d: 1});
      await heyaHe(p);
      const o = [];
      let n = 0,
        modoru = 0;
      for (const heya of ['yoi', 'fuzukue', 'tsukimi']) {
        await heyaE(p, heya);
        for (const y of yori) {
          await yoseru(p, y);
          await machi(p, 600);
          const mae = (await kaoMiru(p))[0];
          for (const fuda of [2, 3, 4, 5, 0]) {
            if (fuda) {
              await p.evaluate(() => document.getElementById('itaS').hidden && document.getElementById('bShigusa').click());
              await p.evaluate(i => document.querySelector(`#danS button:nth-child(${i})`).click(), fuda);
            } else await p.tap('#bMitama');
            await machi(p, 900);
            const ita = await p.evaluate(i => document.getElementById(i).getBoundingClientRect().top, fuda ? 'itaS' : 'itaM'),
              [r] = await kaoMiru(p);
            n++;
            if (r.ago > ita || r.ue < 0)
              o.push(
                `${heya} ${y}倍 ${['御霊', '', '顔', '歌と舞', '場面', '置き方'][fuda]}: 顎${Math.round(r.ago)} 板${Math.round(ita)} 頭${Math.round(r.ue)}`
              );
          }
          await p.evaluate(() => document.querySelector('#itaM [data-toji]').click());
          await machi(p, 1100);
          modoru = Math.max(modoru, Math.abs((await kaoMiru(p))[0].ue - mae.ue));
        }
      }
      await owari(
        b,
        !o.length && modoru < 4,
        `板をひらいても、顔が板の上に見える ${w}×${h}`,
        o.length ? `${n}とおりのうち${o.length}: ${o.slice(0, 2).join('／')}` : `${n}とおり・閉じて戻るまでのずれ ${modoru.toFixed(1)}px`,
        ayamari
      );
    }),
    // 絵の足もとが端に寄る部屋でも、ふたり・三人が画面に収まる
    async () => {
      const {b, p, ayamari} = await hiraku({hash: '#uka', w: 768, h: 1024, d: 1});
      await heyaHe(p);
      const o = [];
      let n = 0,
        semai = 1e9;
      for (const k of ['izuna', 'benten']) {
        await narabu(p, [k]);
        for (const [w, h] of [
          [768, 1024],
          [375, 667],
        ]) {
          await p.setViewport({width: w, height: h, deviceScaleFactor: 1, isMobile: true, hasTouch: true});
          await machi(p, 400);
          for (const heya of ['tsukimi', 'monzen', 'ido']) {
            await heyaE(p, heya);
            for (const r of await kaoMiru(p)) {
              n++;
              semai = Math.min(semai, r.hidari, w - r.migi);
              if (r.hidari < -1 || r.migi > w + 1) o.push(`${heya} ${w}×${h} ${r.na} ${Math.round(r.hidari)}〜${Math.round(r.migi)}`);
            }
          }
        }
      }
      await owari(
        b,
        !o.length,
        '並んだ御霊が、画面の端で切れない',
        o.length ? `${n}人のうち${o.length}: ${o.slice(0, 3).join('／')}` : `${n}人・端までいちばん狭くて ${Math.round(semai)}px`,
        ayamari
      );
    },
    // 横持ちの電話で寄せる。小さい画面では丈を縮めているので、元の丈のつもりで寄ると、体が下へ沈む
    async () => {
      const {b, p, ayamari} = await hiraku({hash: '#uka', w: 844, h: 390, d: 1});
      await heyaHe(p);
      const o = [];
      let warui = 0;
      for (const heya of ['fuzukue', 'tsukimi', 'yoi']) {
        await heyaE(p, heya);
        for (const y of [1, 1.3, 1.6, 2.4]) {
          await yoseru(p, y);
          await machi(p, 800);
          const [r] = await kaoMiru(p);
          if (r.ue < 0 || r.ago > 390 - 60) warui++;
          o.push(`${heya} ${y}倍 ${Math.round(r.ue)}〜${Math.round(r.ago)}`);
        }
      }
      await owari(b, !warui, '横持ちで寄せても、顔が画面の中にある', o.filter((_, i) => i % 4 > 1).join('・'), ayamari);
    },
    // はじめの画面。寄せは効かず、よそで持ち替えて戻っても、人を替えても、足もとが名前に掛からない
    async () => {
      const {b, p, ayamari} = await hiraku({hash: '#uka', w: 568, h: 320, d: 1});
      const ma = () =>
          p.evaluate(() => {
            const {S, ba} = __yori,
              V = S.hito[0].ne.position.clone().project(ba.cam),
              n = document.getElementById('kNa').getBoundingClientRect();
            return Math.round(n.top - (0.5 - V.y * 0.5) * innerHeight);
          }),
        muki = async (w, h) => {
          await p.setViewport({width: w, height: h, deviceScaleFactor: 1, isMobile: true, hasTouch: true});
          await machi(p, 500);
        };
      await heyaHe(p);
      await muki(320, 568);
      await p.evaluate(() => __yori.modoru());
      await machi(p, 1500);
      const modoru = await ma();
      await p.evaluate(() => __yori.erabu(__yori.WAKU_BY.xiaolan));
      await p.waitForFunction(() => __yori.S.hito.some(m => m.waku.key === 'xiaolan' && m.arawaT < 0), {timeout: 15000});
      await machi(p, 700);
      const kae = await ma(),
        mae = (await kaoMiru(p))[0].ue,
        c = await p.createCDPSession(),
        sawaru = (type, ...x) => c.send('Input.dispatchTouchEvent', {type, touchPoints: x.map((x, id) => ({x, y: 150, id}))});
      await sawaru('touchStart', 150, 190);
      for (let i = 1; i < 9; i++) await sawaru('touchMove', 150 - i * 6, 190 + i * 6);
      await sawaru('touchEnd');
      await machi(p, 900);
      const yori = await p.evaluate(() => __yori.heya.yoriTo),
        zure = Math.abs((await kaoMiru(p))[0].ue - mae);
      await muki(568, 232);
      const todoku = await p.evaluate(() =>
        ['hiraku', 'heyaE'].every(id => {
          const e = document.getElementById(id),
            c = e.getBoundingClientRect(),
            h = document.elementFromPoint((c.left + c.right) / 2, (c.top + c.bottom) / 2);
          return c.top >= -1 && c.bottom <= innerHeight + 1 && e.contains(h);
        })
      );
      await owari(
        b,
        modoru >= 0 && kae >= 0 && yori === 1 && zure < 6 && todoku,
        'はじめの画面で、御霊が名前に掛からず、低い画面でも釦に手が届く',
        `名前まで 持ち替えて戻る${modoru}px・人を替える${kae}px／二本指 ${yori.toFixed(2)}倍・頭のずれ${Math.round(zure)}px／低い画面の釦 ${todoku ? '見える' : '切れる'}`,
        ayamari
      );
    },
    // 寄せていく途中で、頭の位置が飛ばない
    async () => {
      const {b, p, ayamari} = await hiraku({hash: '#uka', d: 1});
      await heyaHe(p);
      const o = [];
      for (const heya of ['yoi', 'fuzukue']) {
        await heyaE(p, heya);
        await machi(p, 600);
        o.push(
          await p.evaluate(() => {
            const {S, ba, heya} = __yori,
              m = S.hito[0],
              cam = ba.cam.clone(),
              V = m.ne.position.clone(),
              ato = {...heya};
            Object.assign(heya, {mx: V.x, mz: V.z, mokuteki: m.ne.position, sei: heya.seiTo});
            let mae = null,
              dai = 0;
            for (let y = 1; y < 2.6; y += 0.02) {
              heya.yori = heya.yoriTo = y;
              heya.update(0, cam, true);
              V.copy(m.ne.position).y += m.teppenHi * m.take;
              const ue = (0.5 - V.project(cam).y * 0.5) * innerHeight;
              if (mae !== null) dai = Math.max(dai, Math.abs(ue - mae));
              mae = ue;
            }
            Object.assign(heya, ato);
            return Math.round(dai);
          })
        );
      }
      await owari(b, Math.max(...o) < 14, '指でゆっくり寄せて、頭の位置が飛ばない', `0.02倍ごとの動き 宵の間${o[0]}px 文机${o[1]}px`, ayamari);
    },
    // 板の開け閉めで、頭が行き過ぎて戻らない
    async () => {
      const {b, p, ayamari} = await hiraku({hash: '#uka', d: 1});
      await heyaHe(p);
      await p.evaluate(() => {
        const {S, ba} = __yori,
          V = S.hito[0].ne.position.clone();
        window.__k = [];
        (function f() {
          const m = S.hito[0];
          V.copy(m.ne.position).y += m.teppenHi * m.take;
          __k.push((0.5 - V.project(ba.cam).y * 0.5) * innerHeight);
          requestAnimationFrame(f);
        })();
      });
      const o = [];
      for (const heya of ['yoi', 'fuzukue']) {
        await heyaE(p, heya);
        await yoseru(p, 1.8);
        await machi(p, 900);
        for (const osu of ['#bShigusa', '#danS button:nth-child(3)', '#itaS [data-toji]']) {
          await p.evaluate(q => {
            __k.length = 0;
            document.querySelector(q).click();
          }, osu);
          await machi(p, 1200);
          o.push(
            await p.evaluate(() => {
              const a = __k[0],
                b = __k.at(-1);
              return Math.max(0, ...__k.map(v => Math.max(Math.min(a, b) - v, v - Math.max(a, b))));
            })
          );
        }
      }
      await owari(b, Math.max(...o) < 6, '板の開け閉めで、頭が行き過ぎない', `行き過ぎ ${o.map(v => Math.round(v)).join('・')}px`, ayamari);
    },
  ];
  await narabete(sagyou, 'miekata');
}

// ── 模擬の机で留まるか ──
const moshiJs = async () =>
  (await build({entryPoints: [join(NE, 'scripts/moshi.js')], bundle: true, write: false, format: 'iife', minify: true})).outputFiles[0].text;
async function tsukue() {
  const {b, p, ayamari} = await hiraku({hash: '#shiori'}); // 列のいちばん奥の御霊で始める
  await p.addScriptTag({content: await moshiJs()});
  await p.evaluate(() => {
    moshi.hajime();
    const K = __yori.kamera,
      a = K._komaKita.bind(K),
      o = K._otta.bind(K);
    K._komaKita = t => {
      const k = moshi.yomu(K.v),
        m = K.yomi;
      a(t);
      if (!m && K.yomi) K.__k = k;
    };
    K._otta = (k, s) => {
      s.ban = K.__k;
      o(k, s);
    };
  });
  await machi(p, 400);
  await p.tap('#hiraku');
  await p.waitForFunction(() => __yori.S.mato && __yori.kamera.jotai === 'otte', {timeout: 9000}).catch(() => {});
  await machi(p, 1500);
  hai(await p.evaluate(() => !!__yori.S.mato && !document.getElementById('yobu').disabled), '札が机に置ける');
  hai(
    await p.evaluate(() => {
      const q = document.querySelector('#oRetsu [aria-selected=true]').getBoundingClientRect();
      return q.width > 0 && q.left >= 0 && q.right <= innerWidth;
    }),
    '呼ぶ列で、選んだ顔が見えている'
  );
  await p.tap('#yobu');
  await machi(p, 2600);
  const r = await p.evaluate(async sec => {
    const Y = __yori,
      K = Y.kamera,
      ba = Y.ba,
      m = Y.S.hito[0],
      ima = () => {
        const v = m.ne.position.clone().project(ba.cam),
          u = ba.utsuru.material.uniforms.uKiri.value;
        return [(1 - u.z) / 2 + u.z * (v.x * 0.5 + 0.5), (1 - u.w) / 2 + u.w * (0.5 - v.y * 0.5)];
      };
    let X = null,
      mae = -1;
    const D = [],
      st = {},
      t0 = performance.now();
    while (performance.now() - t0 < sec * 1000) {
      await new Promise(r => requestAnimationFrame(r));
      if (!K.ima || K.ima.ban === undefined || K.ima.ban === mae) continue;
      mae = K.ima.ban;
      st[K.jotai] = (st[K.jotai] || 0) + 1;
      const q = ima();
      if (!X) {
        X = moshi.utsu(mae, ...q);
        continue;
      }
      const g = moshi.utsusu(mae, X);
      if (g[0] < 0 || g[0] > 1 || g[1] < 0 || g[1] > 1) continue;
      D.push(Math.hypot((g[0] - q[0]) * 720, (g[1] - q[1]) * 1280));
    }
    D.sort((a, b) => a - b);
    return {n: D.length, naka: D[D.length >> 1], p95: D[Math.floor(D.length * 0.95)], st, fov: K.fovLong, ms: K.shirabe.ms};
  }, 14);
  await p.screenshot({path: join(DERU, '7-tsukue.jpg'), type: 'jpeg', quality: 80});
  hai(
    r.n > 200 && r.naka < 4 && r.p95 < 9,
    '回りこんでも足もとが留まる',
    `ずれ 中央${r.naka.toFixed(1)}px・95%${r.p95.toFixed(1)}px（高さ1280pxの映像・${r.n}コマ） 画角${r.fov.toFixed(1)}°（本当は64°） 1コマ${r.ms.toFixed(1)}ms`
  );
  hai((r.st.otte || 0) / Object.values(r.st).reduce((a, b) => a + b, 0) > 0.97, '見失わない', JSON.stringify(r.st));
  hai(!ayamari.length, '途中で誤りが出ない（カメラ）', ayamari.slice(0, 3).join(' / '));
  await b.close();
}

// ── 画面の大きさ ──
async function hiroi(na, w, h, te) {
  const {b, p, ayamari} = await hiraku({w, h, d: 1, te, hash: '#emma'});
  const osu = k => (te ? p.tap(k) : p.click(k));
  const kari = () =>
    p.evaluate(() => {
      const o = [];
      if (document.documentElement.scrollWidth > innerWidth) o.push('横にはみ出す');
      for (const e of document.querySelectorAll('button,label,.shita,.ita,.habutae')) {
        const q = e.getBoundingClientRect();
        if (!q.width || !q.height) continue;
        if (/BUTTON|LABEL/.test(e.tagName) && Math.min(q.width, q.height) < 40)
          o.push(`${e.id || e.textContent.trim().slice(0, 10)} ${q.width.toFixed(0)}×${q.height.toFixed(0)}px`);
        if (!/BUTTON|LABEL/.test(e.tagName) && (q.top < -1 || q.bottom > innerHeight + 1)) o.push(`${e.className} が上下に切れる`);
      }
      return o;
    });
  const o = await kari();
  await p.screenshot({path: join(DERU, `8-${na}-a.jpg`), type: 'jpeg', quality: 80});
  // いちばん後ろの御霊をえらんでも、その顔が一覧の見える所まで送られる
  await p.evaluate(() => document.querySelector('#kRetsu button:last-child').click());
  // 送りは滑らかに動く。混んでいると長くかかるので、止まるのを待ってから見る（止まった先は、いつも同じ厳しさで見る）
  await p.evaluate(
    () =>
      new Promise(r => {
        const n = document.getElementById('kRetsu'),
          t0 = performance.now();
        let mae = NaN,
          tomaru = 0;
        (function f() {
          const ima = n.scrollLeft + n.scrollTop;
          tomaru = ima === mae ? tomaru + 1 : 0;
          mae = ima;
          if ((tomaru > 20 && performance.now() - t0 > 600) || performance.now() - t0 > 8e3) r();
          else requestAnimationFrame(f);
        })();
      })
  );
  if (
    !(await p.evaluate(() => {
      const r = document.getElementById('kRetsu'),
        R = r.getBoundingClientRect(),
        B = r.querySelector('[aria-selected=true]').getBoundingClientRect();
      return B.top > R.top - 2 && B.bottom < R.bottom + 2 && B.left > R.left - 2 && B.right < R.right + 2;
    }))
  )
    o.push('えらんだ顔が一覧の外にある');
  await osu('#heyaE');
  await machi(p, 900);
  await deta(p);
  await osu('#bShigusa');
  await machi(p, 500);
  o.push(...(await kari()));
  await osu('#danS button:nth-child(4)');
  await machi(p, 400);
  o.push(...(await kari()));
  await p.screenshot({path: join(DERU, `8-${na}-b.jpg`), type: 'jpeg', quality: 80});
  await osu('#chouB');
  await machi(p, 400);
  o.push(...(await kari()));
  // 手引きの文が、ことばの途中で折れない（折れてよいのは、切れ目の印・句読点・閉じかぎ・中黒・空きのあと）。
  // 320px では、長いことばが一行に入らないので見ない。Safari だけの折れ方は、ここ（Chrome）では見えない（docs/DEVELOPMENT.md）
  if (w >= 375)
    o.push(
      ...(await p.evaluate(() => {
        const warui = [],
          r = document.createRange();
        let gyou = 0;
        for (const e of document.querySelectorAll('#fumiN p, #fumiN li')) {
          const yomu = document.createTreeWalker(e, NodeFilter.SHOW_TEXT);
          let ue = null,
            mae = '';
          while (yomu.nextNode()) {
            const t = yomu.currentNode;
            for (let i = 0; i < t.length; i++) {
              r.setStart(t, i);
              r.setEnd(t, i + 1);
              const k = [...r.getClientRects()].sort((a, b) => b.width - a.width)[0]; // 行の頭の字は、前の行の終わりにも幅の無い枠が出る
              if (k?.width) {
                if (ue !== null && k.top > ue + 6) {
                  gyou++;
                  if (!/[\u200b、。！？…」』）・：／—\s]$/.test(mae)) warui.push(`「${mae.slice(-5)}/${t.data.slice(i, i + 4)}」で折れる`);
                }
                ue = k.top;
              }
              mae += t.data[i];
            }
          }
        }
        return gyou || innerWidth > 700 ? warui : ['文の折れる所を見つけられない'];
      }))
    );
  hai(!o.length && !ayamari.length, `画面 ${na} ${w}×${h}`, [...new Set([...o, ...ayamari])].slice(0, 5).join(' / '));
  await b.close();
}

// ふたりで立って、板をひらいたとき: 頭が画面の上で切れず、吹き出しが隣の頭に掛からずに出る
async function futari(na, w, h, te, kumi = ['uka', 'izuna']) {
  const {b, p, ayamari} = await hiraku({w, h, d: 1, te, hash: '#' + kumi[0]});
  const osu = k => (te ? p.tap(k) : p.click(k));
  await osu('#heyaE');
  await deta(p);
  for (const [i, k] of kumi.slice(1).entries()) {
    await p.evaluate(k => __yori.isshoni(__yori.WAKU_BY[k]), k);
    await p.waitForFunction(n => __yori.S.hito.length === n && __yori.S.hito.every(m => m.miesou === 1 && !m.saki), {timeout: 20000}, i + 2);
  }
  await machi(p, 4200);
  const o = [];
  for (const ita of [0, 1]) {
    if (ita) await osu('#bShigusa');
    for (const i of kumi.keys()) {
      await p.evaluate(i => __yori.iu(__yori.S.hito[i], 2), i);
      await machi(p, 1000);
      const r = await p.evaluate(i => {
        const {S, ba} = __yori,
          u = ba.uwa,
          f = u.fuki.get(S.hito[i]),
          V = S.hito[0].ne.position.constructor,
          // 隣の頭の丸と、どれだけ重なるか。いちばん重なる一人をとる
          kasa = Math.max(
            ...u.atama
              .filter((_, j) => j !== i)
              .map(
                ([hx, hy, hr]) =>
                  Math.max(0, Math.min(f.x + f.bw / 2, hx + hr) - Math.max(f.x - f.bw / 2, hx - hr)) *
                  Math.max(0, Math.min(f.y + f.bh / 2, hy + hr) - Math.max(f.y - f.bh / 2, hy - hr))
              )
          );
        return {
          a: f.a,
          kasa: kasa / (f.bw * f.bh),
          atama: Math.min(...S.hito.map(m => (0.5 - m.teppen(new V()).project(ba.cam).y / 2) * innerHeight)),
          kakureru: u.haba ? Math.max(...u.atama.map(a => a[0] + a[2])) - u.haba : -1, // 右の板のうしろに、頭が入っていないか
          deru: f.x - f.bw / 2 < 4 || f.x + f.bw / 2 > innerWidth - 4 || f.y - f.bh / 2 < 4,
        };
      }, i);
      const doko = `${ita ? '板・' : ''}${kumi[i]}`;
      if (r.a < 0.5) o.push(`${doko}の吹き出しが出ない`);
      if (r.kasa > 0.05) o.push(`${doko}の吹き出しが隣の頭に ${Math.round(r.kasa * 100)}% 掛かる`);
      if (r.deru) o.push(`${doko}の吹き出しが画面から出る`);
      if (r.kakureru > 0) o.push(`${doko}で、頭が板に ${Math.round(r.kakureru)}px 隠れる`);
      if (r.atama < 10) o.push(`${doko}で頭が切れる（${r.atama.toFixed(0)}px）`);
      await machi(p, 1500);
    }
  }
  await p.evaluate(() => __yori.iu(__yori.S.hito[__yori.S.hito.length > 2 ? 1 : 0], 2));
  await machi(p, 900);
  await p.screenshot({path: join(DERU, `8-futari-${na}.jpg`), type: 'jpeg', quality: 80});
  hai(
    !o.length && !ayamari.length,
    `${kumi.length === 3 ? '三人' : 'ふたり'}の吹き出しと頭 ${na} ${w}×${h}`,
    [...o, ...ayamari].slice(0, 4).join(' / ')
  );
  await b.close();
}

// ── 動作と釦（2026-12-27 オーナーが iPhone で見つけた5つ） ──
// 首が上がったまま戻らない／手首が折れる／手をふらない／口が開いたまま／写真・動画・しぐさの釦を並べる
async function dousa() {
  // 体の様子を、画面の時計を使わずに送って測る
  const HAKARU = () => {
    const m = __yori.S.hito[0],
      V = m.ne.position.constructor,
      Q = m.ne.quaternion.constructor,
      M = m.ne.matrixWorld.constructor,
      cam = __yori.ba.cam.clone(),
      o = new V(),
      D = 180 / Math.PI;
    m.himaShigusa = m.oshimai = null;
    m.jidou = false;
    // 見下ろすカメラの前で n コマ送る
    const okuru = n => {
      for (let i = 0; i < n; i++) {
        m.sasoi = m.muki = 0;
        m.mukiTo = null;
        m.atamaPos(o);
        cam.position.set(o.x, o.y + m.take * 1.2, o.z + m.take * 2.08);
        m.update(1 / 60, cam);
      }
    };
    // 「こちらを見る」を足す前の、顔の上げ下げ（度）
    const kubi = () => {
      const h = m.H.Head,
        me = m.mesh.find(x => x.skeleton && x.skeleton.bones.includes(h)),
        k = me.skeleton,
        q = new Q();
      new M().multiplyMatrices(me.bindMatrixInverse, k.boneInverses[k.bones.indexOf(h)].clone().invert()).decompose(new V(), q, new V());
      const f = m._miru;
      m._miru = () => {};
      m.update(1e-4, cam);
      const v = new V(0, 0, 1).applyQuaternion(q.invert()).applyQuaternion(h.getWorldQuaternion(new Q()));
      m._miru = f;
      m.update(1e-4, cam);
      return Math.atan2(v.y, Math.hypot(v.x, v.z)) * D;
    };
    // 絵の手（骨でなく、肌の点の集まり）が、前腕の先へまっすぐ伸びているか。前腕との角度（度）
    const te = s => {
      const w = m.H[s + 'Hand'],
        ko = new Set();
      w.traverse(b => ko.add(b));
      m.ne.updateMatrixWorld(true);
      let ii = null;
      for (const x of m.mesh) {
        if (!x.isSkinnedMesh || !/skin|porcelain/i.test([].concat(x.material)[0].name)) continue;
        const g = x.geometry.attributes,
          uchi = x.skeleton.bones.map(b => ko.has(b)),
          c = new V();
        let n = 0;
        x.skeleton.update();
        for (let i = 0; i < g.position.count; i++) {
          let u = 0;
          for (let j = 0; j < 4; j++) if (uchi[g.skinIndex.getComponent(i, j)]) u += g.skinWeight.getComponent(i, j);
          if (u < 0.9) continue;
          c.add(x.localToWorld(x.getVertexPosition(i, o)));
          n++;
        }
        if (n > 99 && (!ii || n > ii.n)) ii = {n, c: c.divideScalar(n)};
      }
      const p = b => new V().setFromMatrixPosition(b.matrixWorld);
      return ii.c.sub(p(w)).angleTo(p(w).sub(p(m.H[s + 'ForeArm']))) * D;
    };
    window.__h = {m, V, okuru, kubi, te, ichi: b => new V().setFromMatrixPosition(b.matrixWorld)};
  };
  // koushiki: 自作の動きを届かなくして、公式の動き（歌と舞・届かないとき）のほうを見る
  const hito = async (id, koushiki) => {
    const r = await hiraku({
      hash: '#' + id,
      mae: koushiki
        ? () => {
            const f = window.fetch;
            window.fetch = (u, o) => (/ugoki\/\w+\.json/.test(u) ? Promise.reject(new Error('見ない')) : f(u, o));
          }
        : null,
    });
    await r.p.evaluate(HAKARU);
    return r;
  };
  const sagyou = [
    // しぐさのあと、見上げたままになる（はじめて使う動きが、見上げている途中の首を「もとの姿勢」と覚えていた）
    ...['uka', 'tobari'].map(id => async () => {
      const {b, p, ayamari} = await hito(id);
      const r = await p.evaluate(() => {
        const {m, okuru, kubi} = __h;
        okuru(200);
        const R = [kubi()];
        for (const g of ['te', 'rei', 'haneru']) {
          m.shigusa(g);
          okuru(260);
          m.tatsu();
          okuru(200);
          R.push(kubi());
        }
        return R;
      });
      await owari(b, r.every(v => Math.abs(v - r[0]) < 2), `しぐさのあと、首がもとへ戻る（${id}）`, r.map(v => v.toFixed(1) + '度').join(' → '), ayamari); // prettier-ignore
    }),
    // 骨の向きと絵の手が食い違う3人。食い違わない2人は、公式の手と動きのまま、手を加えていないかを見る
    // （宇迦は、手首の骨が手の中ほどにあって「肌の点の集まり」では測れない。見立てを、いちど間違えた）。
    // 公式の「手をふる」は、上げた手の手首から先だけが揺れるので、指の付け根で見る
    ...['tobari', 'yama', 'karma', 'uka', 'sakuya'].map(id => async () => {
      const {b, p, ayamari} = await hito(id);
      const r = await p.evaluate(() => {
        const {m, okuru, te, ichi} = __h;
        m.shigusa('banzai');
        okuru(120);
        const kaku = [te('Right'), te('Left')];
        m.tatsu();
        okuru(90);
        // 手をふる: 肩より上で、手首が横に行き来する
        m.shigusa('te');
        okuru(40);
        const X = {Right: [], Left: []},
          Y = {Right: -9, Left: -9};
        for (let i = 0; i < 70; i++) {
          okuru(1);
          for (const s in X) {
            const w = ichi(m.H[s + 'Hand']);
            X[s].push(ichi(m.H[s + 'HandMiddle1']).x / m.take);
            Y[s] = Math.max(Y[s], (w.y - ichi(m.H[s + 'Arm']).y) / m.take);
          }
        }
        const furi = Object.keys(X).map(s => [Y[s], Math.max(...X[s]) - Math.min(...X[s])]);
        return {kaku, furi, moto: !Object.keys(m.teMuki || {}).length && !m.kunda};
      });
      if (['uka', 'sakuya'].includes(id)) hai(r.moto, `骨と手がそろっている御霊には、手を加えない（${id}）`);
      else
        hai(
          r.kaku.every(v => v < 60),
          `ばんざいで、手首が折れない（${id}）`,
          r.kaku.map(v => v.toFixed(0) + '度').join('・')
        );
      await owari(b, r.furi.some(([y, x]) => y > 0.02 && x > 0.008), `手をふると、肩より上で手が行き来する（${id}）`, r.furi.map(v => v.map(x => (x * 100).toFixed(1)).join('/')).join('・') + '（丈の%）', ayamari); // prettier-ignore
    }),
    // 公式の動きが手を組んだままの3人。歩き・駆け足で腕が振れ（足と逆に出る）、めぐりの継ぎ目でも、途中でも飛ばない。
    // 「手をふる」は、腕がひとかたまりで滑らず、手首が前腕に遅れてしなる。物を持つ2人は、右手と立ち姿はそのまま
    ...['tobari', 'yama', 'karma'].map(id => async () => {
      const {b, p, ayamari} = await hito(id, true);
      const r = await p.evaluate(() => {
        const {m, V, okuru, ichi} = __h,
          D = 180 / Math.PI,
          muki = (a, b) => ichi(m.H[b]).sub(ichi(m.H[a])).normalize().applyQuaternion(m.ne.getWorldQuaternion(m.ne.quaternion.clone()).invert()),
          haba = L => Math.max(...L.map(v => v.angleTo(L[0]) * D)),
          gawa = m.hito.motsu ? ['Left'] : ['Left', 'Right'],
          aida = () => ichi(m.H.LeftHand).distanceTo(ichi(m.H.RightHand)) / ichi(m.H.LeftArm).distanceTo(ichi(m.H.RightArm)), // 肩の間を1とする（腕の長さは、公式の3Dの版で変わる）
          te = s =>
            (m.teMuki[s + 'Hand'] || m.H[s + 'HandMiddle1'].position)
              .clone()
              .normalize()
              .applyQuaternion(m.H[s + 'Hand'].getWorldQuaternion(m.ne.quaternion.clone())),
          oru = s => muki(s + 'ForeArm', s + 'Hand').angleTo(te(s)) * D,
          o = {motsu: !!m.hito.motsu, tachi: 0, furi: {}, oru: {}, mae: {}, tobu: 0, tsugi: 0};
        okuru(90);
        o.tachi = aida();
        for (const g of ['ashibumi', 'kakeashi']) {
          m.shigusa(g);
          okuru(40);
          const T = {Left: [], Right: []},
            A = [];
          o.oru[g] = 0;
          o.mae[g] = [1, -1];
          for (let i = 0; i < 90; i++) {
            okuru(1);
            o.oru[g] += oru('Left') / 90;
            const y = muki('LeftForeArm', 'LeftHand').y;
            o.mae[g] = [Math.min(o.mae[g][0], y), Math.max(o.mae[g][1], y)];
            for (const s in T) T[s].push(muki(s + 'Arm', s + 'Hand'));
            A.push(muki('LeftUpLeg', 'LeftLeg').z - muki('RightUpLeg', 'RightLeg').z);
          }
          const L = T.Left.map(v => v.z),
            na = L.reduce((a, b) => a + b) / L.length;
          o.furi[g] = [...gawa.map(s => haba(T[s])), L.reduce((a, v, i) => a + (v - na) * A[i], 0)];
          for (const s of gawa) for (let i = 1; i < 90; i++) o.tobu = Math.max(o.tobu, T[s][i].angleTo(T[s][i - 1]) * D);
        }
        for (const n of ['Flow_Walk', 'Flow_Run'])
          for (const t of m.clips[n].tracks.filter(t => /(Left|Right)(Arm|ForeArm|Hand)\.quaternion$/.test(t.name))) {
            const v = t.values,
              k = v.length - 4;
            o.tsugi = Math.max(o.tsugi, 2 * Math.acos(Math.min(1, Math.abs(v[0] * v[k] + v[1] * v[k + 1] + v[2] * v[k + 2] + v[3] * v[k + 3]))) * D);
          }
        m.shigusa('te');
        okuru(45);
        const S = [],
          M = [],
          U = [];
        o.ue = -1;
        m.tatsu();
        okuru(90);
        o.soko = 9;
        m.shigusa('te');
        for (let i = 0; i < 230; i++) {
          okuru(1);
          o.soko = Math.min(o.soko, ichi(m.H.LeftHand).y / m.take);
        }
        m.shigusa('te');
        okuru(45);
        for (let i = 0; i < 70; i++) {
          okuru(1);
          o.ue = Math.max(o.ue, muki('LeftForeArm', 'LeftHand').y);
          if (i > 19 && i < 60) U.push(muki('LeftArm', 'LeftForeArm')); // 上げきって、ふっているあいだ
          const f = muki('LeftForeArm', 'LeftHand'),
            q = m.H.LeftHand.getWorldQuaternion(m.ne.quaternion.clone()),
            t = (m.teMuki.LeftHand || m.H.LeftHandMiddle1.position).clone().normalize().applyQuaternion(q);
          S.push(Math.asin(new V().crossVectors(f, t).z) * D);
          M.push(f.x);
        }
        o.shinari = Math.max(...S) - Math.min(...S);
        o.yoko = Math.max(...M) - Math.min(...M);
        o.kata = haba(U);
        // 差しかえた動きの、前腕の回り（ひねりまで）を、上げてから下ろし終わるまで見る。袖が一瞬で返らない
        o.hineri = [0, ''];
        for (const n of Object.keys(m.clips).filter(n => /^Flow_(Idle|Walk|Run|Wave|Dance|Step)$/.test(n)))
          for (const t of m.clips[n].tracks.filter(t => /(ForeArm|Hand)\.quaternion$/.test(t.name))) {
            const v = t.values;
            for (let i = 4; i < v.length; i += 4) {
              const k =
                (2 * Math.acos(Math.min(1, Math.abs(v[i] * v[i - 4] + v[i + 1] * v[i - 3] + v[i + 2] * v[i - 2] + v[i + 3] * v[i - 1]))) * D) /
                ((t.times[i / 4] - t.times[i / 4 - 1]) * 60);
              if (k > o.hineri[0]) o.hineri = [k, n];
            }
          }
        return o;
      });
      const [a, k] = [r.furi.ashibumi, r.furi.kakeashi];
      hai(!r.motsu && r.tachi > 1.5, `立ち姿の両手は、ほどけている（${id}）`, `肩の間の ${r.tachi.toFixed(2)}倍`); // 組んだままだと 0.6・0.7・1.4倍
      hai(a.slice(0, -1).every(v => v > 15) && k.slice(0, -1).every(v => v > 30) && a.at(-1) < 0 && k.at(-1) < 0, `歩き・駆け足で、腕が足と逆に振れる（${id}）`, `${a.map(v => v.toFixed(0))}／${k.map(v => v.toFixed(0))}`); // prettier-ignore
      hai(r.tobu < 25 && r.tsugi < 1, `腕が、途中でも継ぎ目でも飛ばない（${id}）`, `一コマ ${r.tobu.toFixed(1)}度・継ぎ目 ${r.tsugi.toFixed(2)}度`);
      hai(r.oru.ashibumi > 20, `下ろした手は、前腕と一直線にならず、手首から垂れる（${id}）`, `歩き ${r.oru.ashibumi.toFixed(0)}度・駆け足 ${r.oru.kakeashi.toFixed(0)}度`); // prettier-ignore
      hai(r.mae.kakeashi[0] > -0.6 && (id !== 'karma' || r.mae.ashibumi[0] < -0.7), `駆け足は、三人とも前腕を起こす。袖の無い御霊は、歩きでは下ろす（${id}）`, `前腕の縦 歩き ${r.mae.ashibumi.map(v => v.toFixed(2)).join('〜')}・駆け足 ${r.mae.kakeashi.map(v => v.toFixed(2)).join('〜')}`); // prettier-ignore
      hai(r.hineri[0] < 12, `前腕が、ひねりまで含めて急に返らない（${id}）`, `いちばん速い所 ${r.hineri[0].toFixed(1)}度/コマ（${r.hineri[1]}）`);
      await owari(
        b,
        r.shinari > 18 && r.yoko > 0.2 && r.kata > 4 && r.soko > (r.motsu ? 0.2 : 0) && (id === 'karma' || (r.ue > 0.35 && r.ue < 0.75)),
        `手をふると、肩から動いて手首がしなる。袖の広い御霊は、前腕を立てない（${id}）`,
        `肩 ${r.kata.toFixed(1)}度・手首 ${r.shinari.toFixed(0)}度・前腕の横 ${r.yoko.toFixed(2)}・前腕の上向き ${r.ue.toFixed(2)}・手のいちばん低い所 ${r.soko.toFixed(2)}`,
        ayamari
      );
    }),
    // 腕の書きなおしは、呼ぶ大きさで変わらない（袖の広さの見分けが、丈に引きずられていた）
    async () => {
      const {p, owari: tojiru} = await dai(
        `import {Mitama, yomu} from './mitama.js'; import MEIBO from './data/meibo.json'; import KARADA from './data/karada.json'; import * as T from 'three';
        window.miru = async id => {
          const h = {...MEIBO.find(e => e.id === id), ...KARADA[id], motsu: undefined, omori: undefined}, o = [];
          for (const take of [0.1, 0.2, 1.9]) {
            const m = new Mitama(h, h.m, await yomu(h.m.f, {id}), {take});
            o.push(Object.values(m.clips).flatMap(c => c.tracks.filter(t => /(Arm|Hand)\\.quaternion$/.test(t.name)).flatMap(t => [...t.values])));
          }
          return Math.max(...o.map(l => l.length === o[0].length ? l.reduce((a, v, i) => Math.max(a, Math.abs(v - o[0][i])), 0) : 9));
        };
        // 力を抜いた手の、指先が掌の側へどれだけ寄っているか（手の中ほどの点から見て、手の長さに対する割合）。指の関節で動く手に作り直した体で測る
        window.yubi = async id => {
          const h = {...MEIBO.find(e => e.id === id), ...KARADA[id], motsu: undefined, omori: undefined}, m = new Mitama(h, h.m, await yomu(h.m.f, {id}), {take: 0.2}), o = [];
          m.ne.updateMatrixWorld(true);
          for (const s of ['Left', 'Right']) {
            const te = m.H[s + 'Hand'], gyaku = te.matrixWorld.clone().invert(), ko = new Set(), P = [], v = new T.Vector3(),
              yubi = n => [0, 1].map(i => te.getObjectByName('jimae_' + te.name + n + i).getWorldPosition(new T.Vector3()).applyMatrix4(gyaku)),
              tsukuri = () => { // 掌の側は、指先の向き × 親指の側の向き（右手はその逆）
                const [h, k] = [yubi('hito'), yubi('ko')], f = h[1].clone().sub(h[0]).add(k[1].clone().sub(k[0])).normalize(), t = h[0].clone().sub(k[0]);
                return f.clone().cross(t.addScaledVector(f, -t.dot(f)).normalize()).multiplyScalar(s === 'Right' ? -1 : 1);
              },
              hira = m.teHira ? m.teHira[s] : tsukuri();
            te.traverse(b => /Thumb|oya/.test(b.name) || ko.add(b));
            m.ne.traverseVisible(x => {
              if (!x.isMesh) return;
              const g = x.geometry.attributes, n = g.position.count;
              if (!x.isSkinnedMesh) { if (ko.has(x)) for (let i = 0; i < n; i++) P.push(v.fromBufferAttribute(g.position, i).applyMatrix4(x.matrixWorld).applyMatrix4(gyaku).clone()); return; }
              if (!/skin|porcelain/i.test([].concat(x.material)[0].name)) return;
              x.skeleton.update();
              const U = x.skeleton.bones.map(b => ko.has(b));
              for (let i = 0; i < n; i++) {
                let w = 0;
                for (let j = 0; j < 4; j++) if (U[g.skinIndex.getComponent(i, j)]) w += g.skinWeight.getComponent(i, j);
                if (w > 0.9) P.push(x.localToWorld(x.getVertexPosition(i, v)).applyMatrix4(gyaku).clone());
              }
            });
            const k = (m.teMuki[s + 'Hand'] || m.H[s + 'HandMiddle1'].position).clone().normalize();
            P.sort((x, y) => x.dot(k) - y.dot(k));
            // 付け根と指先を結んだ線から、手の中ほどが甲の側へどれだけ外れているか（弓なりの深さ）
            const L = P.at(-1).dot(k) - P[0].dot(k), wa = (a, b) => { const A = P.filter(p => { const u = (p.dot(k) - P[0].dot(k)) / L; return u >= a && u <= b; }); return A.reduce((c, p) => c.add(p), new T.Vector3()).divideScalar(A.length); },
              [ne, naka, saki] = [wa(0, 0.12), wa(0.42, 0.58), wa(0.92, 1)], j = saki.sub(ne).normalize(), h = hira.clone().addScaledVector(j, -hira.dot(j)).normalize();
            o.push(-naka.sub(ne).dot(h) / L);
          }
          return o;
        };
        window.yoi = true;`,
        {w: 200, h: 200}
      );
      const y = await p.evaluate(async () => (await Promise.all(['tobari', 'yama', 'karma'].map(yubi))).flat());
      hai(
        y.every(v => v > 0.02),
        '力を抜いた手は、指が掌の側へ丸まる',
        `トバリ・ヤーマ・カルマ（左右） ${y.map(v => (v * 100).toFixed(0) + '%').join('・')}`
      );
      const r = [];
      for (const id of ['tobari', 'yama', 'karma']) r.push(await p.evaluate(id => miru(id), id));
      await tojiru();
      hai(
        r.every(v => v < 0.01),
        '腕の動きは、呼ぶ大きさ（10cm・20cm・1.9m）で変わらない',
        r.map(v => v.toFixed(4)).join('・')
      );
    },
    // 御霊の一覧は、ひとり一枠。前の二つめの姿の名（dan.1）が、住所や端末の覚えに残っていても、その人が立つ
    async () => {
      const d = new Date(),
        hi = `${d.getFullYear()}/${d.getMonth() + 1}/${d.getDate()}`,
        r = [],
        A = [];
      for (const o of [{hash: '#naruka.1'}, {hash: '#ナルカ'}, {oboe: {hi, saigo: 'dan.1'}}, {hash: '#dan.1'}]) {
        const {b, p, ayamari} = await hiraku(o);
        r.push(await p.evaluate(() => __yori.S.hito[0].hito.id));
        if (r.length === 4)
          r.push(...(await p.evaluate(() => [Object.keys(__yori.WAKU_BY).length, new Set(Object.values(__yori.WAKU_BY).map(w => w.na)).size])));
        A.push(...ayamari);
        await b.close();
      }
      hai(
        r.join() === 'naruka,naruka,dan,dan,41,41' && !A.length,
        '御霊の一覧は、ひとり一枠（前の名 dan.1 が残っていても、断が立つ）',
        [...r, ...A].join('・')
      );
    },
    // 於兎に、人の耳は無い（うさぎの耳だけ）。髪のすきまの肌も、髪の影の色になっている
    async () => {
      const {b, p, ayamari} = await hito('oto');
      const r = await p.evaluate(() => {
        const {m} = __h,
          na = o => [].concat(o.material)[0].name;
        let mimi = 0;
        m.karada.traverse(o => o.isMesh && /face_with/i.test(o.name) && /^Oto warm porcelain/.test(na(o)) && mimi++);
        const hada = m.mesh.find(o => /face_with/i.test(o.name) && /^Face/.test(na(o)));
        return {
          mimi,
          usagi: Object.keys(m.H).filter(k => /^RabbitEar/.test(k)).length,
          ...m.mimi,
          zai: hada.material.customProgramCacheKey(),
          kage: !!hada.geometry.attributes.aKage,
        };
      });
      await b.close();
      hai(r.mimi === 0 && r.usagi > 0 && r.moyou > 0 && r.futa > 0 && r.nuri > 0 && r.kage && r.zai === 'yori-kage' && !ayamari.length, '於兎: 人の耳は無く、うさぎの耳だけ', JSON.stringify(r) + ayamari.join('・')); // prettier-ignore
    },
    // 公式の3Dの作りが替わったとき、耳の直しは、くちびるなどに触らずに見送る
    async () => {
      const {mimiNashi} = await import(process.env.MIMI || '../src/mimi.js');
      const men = (name, zai, X, y = 0) => {
        // 横 X の所に、三角を一つずつ（x・y・奥行き）
        const g = new THREE.BufferGeometry(),
          P = X.flatMap(x => [x, y, 0, x + 0.01, y, 0, x, y + 0.01, 0.01]);
        g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
        g.setIndex(X.flatMap((_, i) => [i * 3, i * 3 + 1, i * 3 + 2]));
        const o = new THREE.Mesh(g, new THREE.MeshBasicMaterial({name: zai}));
        o.name = name;
        return o;
      };
      const kumu = kaeru => {
        const mesh = [
          men('face_with_1', 'Face', [-0.5, 0, 0.5], 0),
          men('face_with_2', 'Oto warm porcelain', [-0.48, 0.48], 0),
          men('Oto_UpperLip_Shiori', 'Lips', [-0.4, 0, 0.4], -0.1),
          men('Oto_Neck_Shiori', 'Neck', [0], -0.5),
        ];
        mesh[3].geometry.setAttribute(
          'position',
          new THREE.Float32BufferAttribute([0, -0.5, 0, 0.1, -0.5, 0, 0, -0.9, 0, 0, -0.5, 0, 0.1, -0.5, 0, 0, -0.5, 0.1], 3)
        );
        mesh[3].geometry.setIndex([0, 1, 2, 3, 4, 5]);
        const oya = new THREE.Group();
        oya.add(...mesh);
        kaeru?.(mesh, oya);
        const m = {mesh},
          kazu = () => [m.mesh.length, oya.children.length, ...oya.children.map(o => o.geometry.index?.count ?? -1)].join(),
          mae = kazu(),
          w = console.warn;
        let r;
        console.warn = () => {};
        try {
          r = mimiNashi(m);
        } catch (e) {
          r = '落ちた ' + e.message;
        }
        console.warn = w;
        return {r, onaji: kazu() === mae, nokori: m.mesh.length};
      };
      const futsuu = kumu(),
        K = {
          口が耳と同じ材: kumu((M, o) => (M.push(men('face_with_3', 'Oto warm porcelain 2', [0], -0.1)), o.add(M.at(-1)))),
          口だけが耳の名: kumu(M => ((M[1].material.name = 'x'), (M[0].material.name = 'Oto warm porcelain'))),
          面の並びが無い: kumu(M => M[2].geometry.setIndex(null)),
          片耳だけ: kumu(M =>
            M[1].geometry.setIndex([3, 4, 5]).setAttribute('position', new THREE.Float32BufferAttribute([0.48, 0, 0, 0.49, 0, 0, 0.48, 0.01, 0], 3))
          ),
        };
      const dame = Object.entries(K).filter(([, x]) => x.r !== null || !x.onaji);
      hai(futsuu.r?.moyou === 2 && futsuu.nokori === 3 && !dame.length, '於兎: 公式の3Dの作りが替わったら、耳の直しは何も触らずに見送る', JSON.stringify([futsuu, ...dame])); // prettier-ignore
    },
    // もとの3Dが口を開けている5人。ふだんは閉じ、「わっ」では開く
    ...['oto', 'xiaolan', 'hinanojo', 'janome', 'mami'].map(id => async () => {
      const {b, p, ayamari} = await hito(id);
      const r = await p.evaluate(() => {
        const {m, V} = __h,
          x = m.mesh.find(o => /^Mouth\b/.test([].concat(o.material)[0].name) && 'MouthOpen' in (o.morphTargetDictionary || {})),
          v = new V();
        m.koe = () => 0;
        const hi = k => {
          m.kao.set(k, 0, true);
          m.kao.mabataki = 99;
          for (let i = 0; i < 40; i++) m.update(1 / 60, __yori.ba.cam);
          const L = [1e9, -1e9, 1e9, -1e9];
          for (let i = 0; i < x.geometry.attributes.position.count; i++) {
            x.getVertexPosition(i, v);
            L[0] = Math.min(L[0], v.x);
            L[1] = Math.max(L[1], v.x);
            L[2] = Math.min(L[2], v.y);
            L[3] = Math.max(L[3], v.y);
          }
          return (L[3] - L[2]) / (L[1] - L[0]);
        };
        return ['N', 'S', 'D', 'O'].map(hi);
      });
      await owari(b, r.slice(0, 3).every(v => v < 0.25) && r[3] > 0.4, `ふだんは口を閉じ、驚けば開く（${id}）`, r.map(v => v.toFixed(2)).join(' '), ayamari); // prettier-ignore
    }),
    // 四つの釦。押して録りはじめ、しぐさをさせて、もう一度押して止める
    ...[
      [390, 844],
      [320, 568],
      [844, 390],
      [820, 1180],
    ].map(([w, h]) => async () => {
      const {b, p, ayamari} = await hiraku({hash: '#tobari', w, h});
      await heyaHe(p);
      await machi(p, 700);
      const narabi = await p.evaluate(() => {
        const L = ['bMitama', 'shatta', 'douga', 'bShigusa'].map(i => document.getElementById(i).getBoundingClientRect()),
          kasanaru = L.some((r, i) => i && r.left < L[i - 1].right - 0.5),
          uchi = L.every(r => r.left >= 0 && r.right <= innerWidth && r.bottom <= innerHeight && r.width >= 44 && r.height >= 44);
        return [!kasanaru && uchi && L.every(r => Math.abs(r.bottom - L[0].bottom) < 1), document.getElementById('modoru').offsetWidth <= 46];
      });
      hai(narabi.join() === 'true,true', `御霊・写真・動画・しぐさが一列に並ぶ ${w}×${h}`, narabi.join());
      await p.tap('#douga');
      await machi(p, 900);
      await p.tap('#bShigusa');
      await machi(p, 400);
      const naka = await p.evaluate(() => ({
        roku: __yori.naka().rokuA,
        fuda: [...document.querySelectorAll('#danS button')].map(b => +!b.disabled).join(''),
        kakureru: ['bMitama', 'shatta', 'modoru', 'chouB'].every(i =>
          ((c = getComputedStyle(document.getElementById(i))) => c.visibility === 'hidden' || +c.opacity === 0)()
        ),
        kao: (() => {
          const a = __yori.ba.uwa.atama[0],
            i = document.getElementById('itaS').getBoundingClientRect();
          return a[0] < i.left || a[1] < i.top; // 顔のまん中が、板に隠れていない
        })(),
        ji: document.getElementById('dougaJ').textContent,
      }));
      await p.evaluate(() => [...document.querySelectorAll('#nakaS .te')].find(b => /ばんざい/.test(b.textContent)).click());
      await machi(p, 900);
      const sg = await p.evaluate(() => [__yori.S.hito[0].sugata, __yori.naka().rokuA]);
      await p.tap('#douga');
      const byou = await p
        .waitForFunction(() => document.querySelector('#uE video')?.duration, {timeout: 9000})
        .then(h => h.jsonValue())
        .catch(() => 0);
      await owari(
        b,
        naka.roku &&
          naka.fuda === '11010' /* 歌と舞・置き方は録るあいだ休む。場面は録りながら通せる */ &&
          naka.kakureru &&
          naka.kao &&
          /^0:0[1-3]$/.test(naka.ji) &&
          sg.join() === 'banzai,true' &&
          byou > 1.5,
        `押して録り、しぐさをさせ、もう一度押して止める ${w}×${h}`,
        JSON.stringify({...naka, sg, byou}),
        ayamari
      );
    }),
    // 録っているあいだに、消えている「写真」の所を押しても、御霊は歩きださない。
    // 押しはじめの知らせが来ない一押し（読み上げなど）でも、止まる。止めたら板も閉じる
    async () => {
      const {b, p, ayamari} = await hiraku({hash: '#uka'});
      await heyaHe(p);
      await machi(p, 500);
      await p.tap('#douga');
      await machi(p, 700);
      const doko = () => p.evaluate(() => __yori.S.hito[0].ne.position.toArray());
      const a = await doko();
      const s = await p.evaluate(() => ['shatta', 'bMitama'].map(i => document.getElementById(i).getBoundingClientRect()).map(r => [r.x + r.width / 2, r.y + r.height / 2])); // prettier-ignore
      for (const q of s) {
        await p.touchscreen.tap(...q);
        await machi(p, 700);
      }
      const c = await doko(),
        ugoita = Math.hypot(a[0] - c[0], a[2] - c[2]) * 100;
      await p.tap('#bShigusa');
      await machi(p, 300);
      const r = await p.evaluate(() => {
        document.getElementById('douga').dispatchEvent(new MouseEvent('click', {bubbles: true, detail: 1}));
        return [__yori.naka().rokuA, document.getElementById('itaS').hidden];
      });
      await owari(b, ugoita < 0.5 && r.join() === 'false,true', '録っているあいだに消えた釦の所を押しても歩かない。どんな一押しでも止まり、板も閉じる', `${ugoita.toFixed(1)}cm ${r.join()}`, ayamari); // prettier-ignore
    },
    // 素手のカルマの「ほおに手」は、歌の締めでも両手（鉄球を持っていたころは左手だけだった）
    async () => {
      const {b, p, ayamari} = await hito('karma');
      const r = await p.evaluate(() => {
        const {m, okuru, ichi} = __h,
          o = [];
        for (const f of [() => m.shigusa('hoho'), () => (m.mau('ashidori', () => 0, 0.3), m.kasaneru('hoho'))]) {
          m.tatsu();
          okuru(60);
          f();
          okuru(120);
          o.push(['Right', 'Left'].map(s => (ichi(m.H[s + 'Hand']).y - ichi(m.H[s + 'Arm']).y) / m.take));
        }
        return o;
      });
      await owari(b, r.every(([mi, hi]) => mi > 0 && hi > 0), '素手のカルマは、両手をほおに添える（しぐさ・歌の締め）', r.map(v => v.map(x => (x * 100).toFixed(0)).join('/')).join('・') + '（肩からの高さ・丈の%）', ayamari); // prettier-ignore
    },
    // 歌のない動画は、60秒で切り上げる
    async () => {
      const {b, p, ayamari} = await hiraku({hash: '#uka'});
      await heyaHe(p);
      await p.tap('#douga');
      await machi(p, 1500);
      const r = await p.evaluate(async () => {
        const k = __yori.rokuga,
          machi = t => new Promise(r => setTimeout(r, t)),
          o = [];
        for (const v of [59, 60.1]) {
          Object.defineProperty(k, 'byou', {configurable: true, get: () => v});
          await machi(300);
          o.push(__yori.naka().rokuA);
        }
        return o;
      });
      const v = await p.waitForFunction(() => document.querySelector('#uE video')?.videoWidth, {timeout: 9000}).then(() => true, () => false); // prettier-ignore
      await owari(b, r.join() === 'true,false' && v, '歌のない動画は60秒で切り上げて、残す', `${r.join()} ${v}`, ayamari);
    },
  ];
  await narabete(sagyou, 'dousa');
}

// ── 自作の動き（2027-01-01 SHIGUSA から渡した13本・8人） ──
// 荷物が名簿と合う／動いて、ひとりでに立ち姿へ戻る／腰かけが出て、しまわれる／歩く足がすべらない／届かなくても、公式の動きで遊べる
async function jisaku() {
  const KARADA = JSON.parse(readFileSync(join(NE, 'src/data/karada.json'))),
    IDS = Object.keys(KARADA),
    NI = Object.fromEntries(IDS.map(id => [id, JSON.parse(readFileSync(join(NE, `ugoki/${id}.json`)))]));
  hai(
    IDS.length === 8 && IDS.every(id => NI[id].f === KARADA[id].m.f && NI[id].isu && NI[id].ugoki.length === 13),
    '自作の動き: 8人ぶんの荷物が、名簿の3Dと合っている'
  );
  const te = readFileSync(join(NE, 'ugoki/te.glb'));
  hai(
    te.length < 300e3 && /CC BY 4\.0/.test(te.subarray(20, 20 + te.readUInt32LE(12)).toString()),
    '借りる手は小さく、条件の書き付けが入っている',
    `${(te.length / 1024).toFixed(0)}KB`
  );
  const hitori = id => async () => {
    const {b, p, ayamari} = await hiraku({hash: '#' + id, w: 320, h: 568, d: 1});
    await heyaHe(p);
    await p.waitForFunction(() => __yori.S.hito[0].hayasa, {timeout: 20000});
    const r = await p.evaluate(async () => {
      const m = __yori.S.hito[0],
        K = m.H.Hips.position.constructor,
        y = n => m.H[n].getWorldPosition(new K()).y / m.take,
        koma = () => new Promise(k => requestAnimationFrame(k)),
        made = async (f, byou) => {
          for (const t = performance.now(); performance.now() - t < byou * 1000;) {
            if (f()) return true;
            await koma();
          }
          return false;
        },
        na = () => m.act.getClip().name,
        dame = [],
        iu = (ok, n) => ok || dame.push(n);
      m.himaShigusa = null;
      iu(na() === 'J_tatsu', '立ち姿が ' + na());
      for (const [s, c] of Object.entries({
        te: 'J_te',
        rei: 'J_rei',
        yubi: 'J_yubi',
        unazuku: 'J_unazuku',
        hakushu: 'J_hakushu',
        yorokobu: 'J_yorokobu',
      })) {
        m.shigusa(s);
        m.act.timeScale = 2.5; // 待ち時間だけ縮める
        let te = 0;
        iu(na() === c, s + ' が ' + na());
        const o = await made(() => ((te = Math.max(te, y('RightHand'), y('LeftHand'))), !m.shigusaId), 6);
        iu(o && na() === 'J_tatsu', s + ' のあと、立ち姿へ戻らない');
        if (s === 'te') iu(te > y('RightArm') * 0.95, '手をふる手が低い ' + te.toFixed(2));
      }
      m.shigusa('kyoshu');
      iu(await made(() => y('RightHand') > y('RightArm') || y('LeftHand') > y('LeftArm'), 4), '手が上がらない');
      // 座る → 座っている → 立ち上がる
      const koshi = y('Hips');
      m.shigusa('suwaru');
      iu(await made(() => na() === 'J_suwaru_b', 6), '座った姿にならない');
      iu(y('Hips') < koshi - 0.05, '腰が下りていない');
      iu(m.isu.g.visible && m.isu.g.scale.y > m.take * 0.99, '腰かけが出ない');
      m.yameru();
      iu(na() === 'J_suwaru_c', '立ち上がらない');
      iu(await made(() => na() === 'J_tatsu' && !m.isu.g.visible, 7), '立ったあと、腰かけが残る');
      // 歩く・走る。着いている足（低いほう）が、床の上をどれだけ流れるか
      for (const [x, hashiru] of [
        [0.35, false],
        [-0.35, true],
      ]) {
        m.aruku(x * m.take * 4, 0, {hashiru});
        await made(() => m.act.getClip().name === (hashiru ? 'J_hashiru' : 'J_genki') && m.act.time > 0.4, 3);
        let mae = null,
          suberi = [],
          t = performance.now();
        const ashi = n => m.H[n + 'ToeBase'] || m.H[n + 'Foot'];
        await made(() => {
          const A = ['Left', 'Right'].map(n => ashi(n).getWorldPosition(new K())),
            d = A[0].y < A[1].y ? 0 : 1,
            T = performance.now();
          if (mae && mae.d === d && Math.abs(A[0].y - A[1].y) > 0.01 * m.take && T > t)
            suberi.push((Math.hypot(A[d].x - mae.p.x, A[d].z - mae.p.z) / m.take / (T - t)) * 1000);
          mae = {d, p: A[d]};
          t = T;
          return !m.saki;
        }, 1.2);
        suberi.sort((a, b) => a - b);
        const s = suberi[suberi.length >> 1];
        iu(
          suberi.length > 8 && s < (hashiru ? 0.6 : 0.25),
          `${hashiru ? '走る' : '歩く'}足がすべる ${s && s.toFixed(2)}丈/秒（${suberi.length}コマ）`
        );
        m.tatsu();
      }
      return dame;
    });
    await owari(b, !r.length, `${id}: しぐさ6つ・手をあげる・座って立つ・歩く・走る`, r.join('／'), ayamari);
  };
  const todokanai = async () => {
    const {b, p, ayamari} = await hiraku({
      hash: '#sakuya',
      w: 320,
      h: 568,
      d: 1,
      mae: () => {
        const f = window.fetch;
        window.fetch = (u, o) => (/ugoki\/\w+\.json/.test(u) ? Promise.reject(new TypeError('Failed to fetch')) : f(u, o));
      },
    });
    await heyaHe(p);
    const r = await p.evaluate(async () => {
      const m = __yori.S.hito[0];
      m.shigusa('te');
      const a = m.act.getClip().name;
      m.shigusa('suwaru');
      return {a, b: m.act.getClip().name, h: m.dekiru('hakushu'), y: m.dekiru('yorokobu'), n: !!m.hayasa};
    });
    await owari(
      b,
      !/^J_/.test(r.a + r.b) && !r.h && !r.y && !r.n,
      '動きの荷物が届かなくても、公式の動きで遊べて、拍手と喜ぶは札に出ない',
      JSON.stringify(r),
      ayamari
    );
  };
  // 座りかけでやめる・笑顔をしまう・あとから届いた札（2027-01-01 Astra の所見）
  const tochuu = async () => {
    const {b, p, ayamari} = await hiraku({
      hash: '#oto',
      w: 390,
      h: 844,
      d: 1,
      mae: () => {
        const f = window.fetch;
        window.__akeru = null;
        window.fetch = (u, o) => (/ugoki\/\w+\.json/.test(u) ? new Promise(k => (window.__akeru = k)).then(() => f(u, o)) : f(u, o));
      },
    });
    await heyaHe(p);
    await p.tap('#bShigusa');
    await machi(p, 400);
    const r = await p.evaluate(async () => {
      const m = __yori.S.hito[0],
        K = m.H.Hips.position.constructor,
        ma = t => new Promise(r => setTimeout(r, t)),
        koshi = () => m.H.Hips.getWorldPosition(new K()).y / m.take,
        fuda = () => [...document.querySelectorAll('#nakaS .te')].some(x => x.textContent === '拍手'),
        dame = [];
      m.himaShigusa = null;
      if (fuda()) dame.push('届く前から、拍手の札がある');
      __akeru();
      for (let i = 0; i < 60 && !fuda(); i++) await ma(50);
      if (!fuda()) dame.push('ひらいたままの板に、拍手の札が出ない');
      await ma(900);
      const tatsu = koshi();
      m.shigusa('suwaru');
      await ma(500);
      const ima = koshi();
      m.yameru();
      let soko = 9;
      for (const t = performance.now(); performance.now() - t < 2500; await ma(16)) soko = Math.min(soko, koshi());
      if (soko < ima - 0.02) dame.push(`やめたあと、腰がさらに沈む ${ima.toFixed(3)}→${soko.toFixed(3)}（立つと ${tatsu.toFixed(3)}）`);
      if (m.act.getClip().name !== 'J_tatsu' || m.isu.g.visible) dame.push('やめたあと、立ち姿に戻らない');
      const moto = m.kao.moto;
      m.shigusa('yorokobu');
      await ma(500);
      if (m.kao.shirushi !== 'H') dame.push('喜ぶが、笑顔にならない');
      m.yameru();
      if (m.kao.shirushi !== moto) dame.push('やめても、笑顔が残る');
      return dame;
    });
    await owari(b, !r.length, '座りかけでやめると来た道を戻る・喜ぶをやめると顔も戻る・あとから届いた札が、ひらいた板に出る', r.join('／'), ayamari);
  };
  // 借りる手だけが届かないときも、御霊は来る（公式の体と動きで。2027-01-01 Astra の所見。前は「3Dが見当たりません」と出て、誰も来なかった）
  const teNashi = async () => {
    const {b, p, ayamari} = await hiraku({
      hash: '#sakuya',
      mae: () => {
        const f = window.fetch;
        window.fetch = (u, o) => (/ugoki\/te\.glb/.test(u) ? Promise.resolve(new Response('', {status: 404})) : f(u, o));
      },
      matsu: false,
    });
    const kita = await p
      .waitForFunction(() => window.__yori && __yori.S.hito[0] && __yori.S.hito[0].arawaT < 0, {timeout: 20000})
      .then(
        () => true,
        () => false
      );
    const r =
      kita &&
      (await p.evaluate(async () => {
        const m = __yori.S.hito[0];
        await new Promise(r => setTimeout(r, 1500));
        const te = m.shigusa('te');
        return {id: m.hito.id, te, na: m.act.getClip().name, h: m.dekiru('hakushu'), fumi: /見当たりません/.test(document.body.innerText)};
      }));
    await owari(
      b,
      kita && r.id === 'sakuya' && r.te && !/^J_/.test(r.na) && !r.h && !r.fumi,
      '借りる手が届かなくても、御霊は公式の体で来て、しぐさができる',
      JSON.stringify(r),
      ayamari
    );
  };
  // 板の印・持ち上げ中の頼み・歩きの途中で届く・座り直し・場面に腰かけを持ち込まない（同じ日の所見）
  const komakai = async () => {
    const {b, p, ayamari} = await hiraku({
      hash: '#oto',
      mae: () => {
        const f = window.fetch;
        window.__akeru = null;
        window.fetch = (u, o) =>
          /ugoki\/\w+\.json/.test(u) && !window.__aita
            ? new Promise(k => (window.__akeru = () => k((window.__aita = true)))).then(() => f(u, o))
            : f(u, o);
      },
    });
    await heyaHe(p);
    const r = await p.evaluate(async () => {
      const m = __yori.S.hito[0],
        K = m.H.Hips.position.constructor,
        ma = t => new Promise(r => setTimeout(r, t)),
        koshi = () => m.H.Hips.getWorldPosition(new K()).y / m.take,
        na = () => m.act.getClip().name,
        dame = [];
      m.himaShigusa = null;
      // 歩いている途中で届く
      const hayasa = async () => {
        const a = m.ne.position.clone(),
          t = performance.now();
        await ma(250);
        return m.ne.position.distanceTo(a) / m.take / ((performance.now() - t) / 1000);
      };
      m.muki = Math.PI / 2;
      m.aruku(m.ne.position.x + m.take * 1.4, m.ne.position.z, {hashiru: false});
      await ma(500);
      const [v0, c0] = [await hayasa(), na()];
      __akeru();
      for (let i = 0; i < 60 && !m.hayasa; i++) await ma(16);
      const aruku = !!m.saki,
        [v1, c1] = [await hayasa(), na()];
      if (!aruku) dame.push('測る前に、歩き終えた');
      else if (c0 !== c1 || Math.abs(v1 / v0 - 1) > 0.3) dame.push(`歩く途中で届くと、速さが変わる ${v0.toFixed(2)}→${v1.toFixed(2)} ${c0}→${c1}`);
      m.tatsu();
      await ma(300);
      // 立ち上がりかけで、また座る
      m.shigusa('suwaru');
      for (let i = 0; i < 400 && na() !== 'J_suwaru_b'; i++) await ma(16);
      await ma(300);
      const suwari = koshi();
      m.yameru();
      await ma(450);
      const ima = koshi();
      m.shigusa('suwaru');
      let ue = 0;
      for (const t = performance.now(); performance.now() - t < 1200; await ma(16)) ue = Math.max(ue, koshi());
      if (ue > ima + 0.03) dame.push(`また座るとき、いちど立ち姿へ跳ねる ${ima.toFixed(3)}→${ue.toFixed(3)}`);
      for (let i = 0; i < 300 && na() !== 'J_suwaru_b'; i++) await ma(16);
      await ma(200);
      if (na() !== 'J_suwaru_b' || Math.abs(koshi() - suwari) > 0.02)
        dame.push(`座り直しきらない ${na()} ${koshi().toFixed(3)}（${suwari.toFixed(3)}）`);
      // 持ち上げているあいだに頼む
      m.erandaTe = 'suwaru';
      m.tsumamu(true);
      await ma(200);
      m.erandaTe = null;
      m.shigusa('hakushu');
      await ma(200);
      m.tsumamu(false);
      await ma(100);
      if (m.shigusaId !== 'hakushu') dame.push('持ち上げ中に頼んだ拍手が、離すと消える ' + m.shigusaId);
      m.tatsu();
      await ma(400);
      // 板の印
      document.getElementById('bShigusa').click();
      await ma(300);
      const te = n => [...document.querySelectorAll('#nakaS .te')].find(x => x.textContent === n),
        dan = n => [...document.querySelectorAll('#danS button')].find(x => x.textContent.trim() === n);
      te('拍手').click();
      await ma(200);
      dan('顔').click();
      await ma(100);
      dan('しぐさ').click();
      await ma(100);
      if (te('拍手').getAttribute('aria-pressed') === 'true') dame.push('拍手の印が、付いたまま残る');
      te('ばんざい').click();
      await ma(200);
      dan('顔').click();
      await ma(100);
      dan('しぐさ').click();
      await ma(100);
      if (te('ばんざい').getAttribute('aria-pressed') !== 'true') dame.push('ばんざいの印が、付かない');
      // 座ったまま、二人の場面へ
      m.shigusa('suwaru');
      for (let i = 0; i < 400 && na() !== 'J_suwaru_b'; i++) await ma(16);
      if (!m.isu.g.visible) dame.push('座っても、腰かけが出ない');
      await Promise.race([__yori.engiHajime('futtobu'), ma(15000)]);
      if (!__yori.engi.ima) dame.push('場面が始まらない');
      else if (m.isu.g.visible) dame.push('場面の始まりに、腰かけが残る');
      return dame;
    });
    await owari(
      b,
      !r.length,
      '歩く途中で届いても速さが変わらない・座り直し・持ち上げ中の頼み・板の印・場面に腰かけを持ち込まない',
      r.join('／'),
      ayamari
    );
  };
  // 端末のARへ渡した形が、画面の形と合う（2027-01-01 Astra の所見。袖が腰まで伸び、座った膝がすそを突き抜け、腰かけが消えていた）
  // 画面の点（はじめのコマ）ごとに、渡した形のいちばん近い点までの距りを測る。丈を100とする
  // 届く前に選んだ決め姿は、届いてから持ち上げて置いても保つ・届いても、見ていた札は動かない・喜ぶを歩きでやめたら、笑顔もやめる（二巡目の所見）
  const komakai2 = async () => {
    const {b, p, ayamari} = await hiraku({
      hash: '#karma',
      mae: () => {
        const f = window.fetch;
        window.__akeru = null;
        window.fetch = (u, o) =>
          /ugoki\/\w+\.json/.test(u) && !window.__aita
            ? new Promise(k => (window.__akeru = () => k((window.__aita = true)))).then(() => f(u, o))
            : f(u, o);
      },
    });
    await heyaHe(p);
    const r = await p.evaluate(async () => {
      const m = __yori.S.hito[0],
        ma = t => new Promise(r => setTimeout(r, t)),
        fuda = n => [...document.querySelectorAll('#nakaS .te')].find(x => x.textContent.replace(/\s/g, '') === n),
        nagare = () => document.querySelector('#nakaS .nagare'),
        dame = [];
      m.himaShigusa = null;
      document.getElementById('bShigusa').click();
      await ma(400);
      if (nagare().scrollWidth - nagare().clientWidth < 200) return ['札が横へ送れない（測れていない）'];
      fuda('ゆびさす').click();
      await ma(400);
      nagare().scrollLeft = 200;
      await ma(500);
      const koko = nagare().scrollLeft; // 札の区切りに吸いついた所
      __akeru();
      for (let i = 0; i < 60 && !m.hayasa; i++) await ma(16);
      await ma(300);
      if (koko < 100 || Math.abs(nagare().scrollLeft - koko) > 2) dame.push(`動きが届くと、札が先頭へ戻る ${koko}→${nagare().scrollLeft}`);
      m.tsumamu(true);
      await ma(300);
      m.tsumamu(false);
      await ma(500);
      if (m.shigusaId !== 'yubi' || m.sugataTo !== 1 || !m.tamotsu('yubi')) dame.push(`届く前に選んだ指さしが、置くと消える ${m.act.getClip().name}`);
      m.erandaTe = null;
      m.tatsu();
      await ma(300);
      m.shigusa('yorokobu');
      await ma(360);
      const warai = m.kao.shirushi;
      m.aruku(m.ne.position.x + m.take * 1.4, m.ne.position.z, {hashiru: false});
      await ma(100);
      if (warai !== 'H') dame.push(`喜んでも笑わない（測れていない） ${warai}`);
      if (!m.saki || m.kao.shirushi === 'H') dame.push(`喜ぶを歩きでやめても、笑顔が残る ${m.kao.shirushi}`);
      return dame;
    });
    await owari(b, !r.length, '届く前の決め姿は置いても保つ・届いても札は動かない・喜ぶを歩きでやめたら笑顔もしまう', r.join('／'), ayamari);
  };
  // 手を借りられずに来た御霊: 武器は持たない・手が届くようになって場面を始めると、前の自分はすぐに消える（二巡目の所見）
  const teNashi2 = async () => {
    const te404 = () => {
      const f = window.fetch;
      window.fetch = (u, o) => (/ugoki\/te\.glb/.test(u) && !window.__aita ? Promise.resolve(new Response('', {status: 404})) : f(u, o));
    };
    const dame = [];
    {
      const {b, p} = await hiraku({hash: '#karma', mae: te404});
      const r = await p.evaluate(() => {
        const m = __yori.S.hito[0];
        return {shitaku: m.shitaku, tama: m.mesh.filter(o => /ball iron/.test([].concat(o.material).map(z => z.name))).length};
      });
      if (r.shitaku || r.tama) dame.push(`カルマに鉄球が残る ${JSON.stringify(r)}`);
      await b.close();
    }
    const {b, p, ayamari} = await hiraku({hash: '#sakuya', mae: te404});
    await heyaHe(p);
    const r = await p.evaluate(async () => {
      const m = __yori.S.hito[0];
      window.__aita = true;
      await __yori.engiHajime('futtobu');
      return {shitaku: m.shitaku, kaeru: __yori.S.kaeru.has(m), ima: __yori.S.hito.map(h => h.hito.id + h.shitaku).join()};
    });
    if (r.shitaku || r.kaeru || !/sakuyatrue/.test(r.ima)) dame.push(`咲耶が二人見える ${JSON.stringify(r)}`);
    await owari(b, !dame.length, '手を借りられずに来た御霊も武器は持たない・場面で支度をやり直しても、二人に見えない', dame.join('／'), ayamari);
  };
  // ji=動きの中のどこを照らすか（0〜1）
  const arKatachi =
    (id, sugata, ji = 0) =>
    async () => {
      const {b, p, ayamari} = await hiraku({hash: '#' + id, mae: IPHONE});
      await p.evaluate(() => __yori.oto.setOn(false));
      await heyaHe(p);
      await p.waitForFunction(() => __yori.S.hito[0].clips.J_suwaru_b, {timeout: 20000});
      await p.addScriptTag({content: await usdJs()});
      await p.evaluate(s => {
        const m = __yori.S.nushi;
        m.himaShigusa = null;
        m.miru = false;
        m.shigusa(s);
      }, sugata);
      if (sugata === 'suwaru') await p.waitForFunction(() => __yori.S.nushi.act.getClip().name === 'J_suwaru_b', {timeout: 9000});
      await machi(p, 1200);
      await p.evaluate(() => {
        const u = URL.createObjectURL;
        window.__usdz = [];
        URL.createObjectURL = x => (/usdz/.test(x.type) && __usdz.push(x), u.call(URL, x));
        document.getElementById('bShigusa').click();
      });
      await machi(p, 250);
      await osuJi(p, '#danS button', '置き方');
      await machi(p, 200);
      await osuJi(p, '#nakaS button', '端末のARで置く');
      await p.waitForFunction(() => __usdz.length, {timeout: 30000});
      const r = await p.evaluate(async ji => {
        const m = __yori.S.nushi,
          V = m.ne.position.constructor,
          v = new V(),
          g = await usdYomu(__usdz[0]),
          t = (Math.round(ji * m.act.getClip().duration * 30) / Math.round(m.act.getClip().duration * 30)) * m.act.getClip().duration,
          K = 0.02 * m.take,
          masu = new Map(),
          na = (x, y, z) => `${x},${y},${z}`;
        g.ugokasu(t);
        g.traverse(o => {
          if (!o.isMesh) return;
          for (let i = 0; i < o.geometry.attributes.position.count; i++) {
            o.getVertexPosition(i, v).applyMatrix4(o.matrixWorld);
            const k = na(...v.toArray().map(x => Math.floor(x / K)));
            masu.has(k) ? masu.get(k).push(v.x, v.y, v.z) : masu.set(k, [v.x, v.y, v.z]);
          }
        });
        // 画面の体を、渡した動きの同じコマへ
        m.act.time = t;
        m._modosu();
        m.mixer.update(0);
        m._hikaeru();
        m.uki.position.set(0, 0, 0);
        m.uki.rotation.set(0, 0, 0);
        m.uki.scale.set(1, 1, 1);
        m.ne.updateMatrixWorld(true);
        if (m.sugataW > 0.01) {
          m._sugata(0.0001);
          m.ne.updateMatrixWorld(true);
        }
        const gyaku = m.ne.matrixWorld.clone().invert(),
          L = [];
        m.ne.traverseVisible(o => {
          if (!o.isMesh || o === m.kage) return;
          const X = o.geometry.index, // 面に使われている点だけを見る（使われない点は、渡さない）
            tukau = X ? [...new Set(X.array)] : [...Array(o.geometry.attributes.position.count).keys()];
          for (let n = 0; n < tukau.length; n += 5) {
            o.getVertexPosition(tukau[n], v).applyMatrix4(o.matrixWorld).applyMatrix4(gyaku);
            if (v.y < 0.02 * m.take) continue; // 床に寝かせた分は、形が変わる
            const [x, y, z] = v.toArray().map(x => Math.floor(x / K));
            let d = 1e9;
            for (let a = -3; a < 4; a++)
              for (let b = -3; b < 4; b++)
                for (let c = -3; c < 4; c++) {
                  const t = masu.get(na(x + a, y + b, z + c));
                  if (t) for (let j = 0; j < t.length; j += 3) d = Math.min(d, (t[j] - v.x) ** 2 + (t[j + 1] - v.y) ** 2 + (t[j + 2] - v.z) ** 2);
                }
            L.push([
              Math.min(6, (Math.sqrt(d) / m.take) * 100),
              o.name || [].concat(o.material)[0].name,
              v.toArray().map(x => +(x / m.take).toFixed(3)),
            ]);
          }
        });
        L.sort((a, b) => b[0] - a[0]);
        const hazure = {};
        for (const [d, n] of L) if (d > 1.5) hazure[n] = (hazure[n] || 0) + 1;
        return {kazu: L.length, ichi: L[0], p99: L[Math.floor(L.length * 0.01)][0], hazure, wari: L.filter(x => x[0] > 1.5).length / L.length};
      }, ji);
      await owari(
        b,
        r.kazu > 2000 && r.wari < 0.002 && r.ichi[0] < (ji ? 1.5 : 4), // 途中のコマは、肩の補正が抜けると 2.5〜3.2 ずれた
        `端末のARへ渡した${MEI().find(e => e.id === id).na}（${{suwaru: '腰をおろす', yorokobu: '喜ぶ', hoho: 'ほおに手', banzai: 'ばんざい'}[sugata]}${ji ? 'の途中' : ''}）の形が、画面と合う`,
        `点${r.kazu} 99%が ${r.p99.toFixed(2)} 最大 ${r.ichi[0].toFixed(2)}（${r.ichi.slice(1).join(' ')}）${JSON.stringify(r.hazure)}`,
        ayamari
      );
    };
  // 座る・立つの途中から渡す: 腰かけが床から浮かない・やめかけた動きを逆向きに渡さない（同じ日の二巡目の所見）
  const arTochuu = id => async () => {
    const {b, p, ayamari} = await hiraku({hash: '#' + id, mae: IPHONE});
    await p.evaluate(() => __yori.oto.setOn(false));
    await heyaHe(p);
    await p.waitForFunction(() => __yori.S.hito[0].clips.J_suwaru_b, {timeout: 20000});
    await p.addScriptTag({content: await usdJs()});
    await p.evaluate(() => {
      const u = URL.createObjectURL;
      window.__usdz = [];
      URL.createObjectURL = x => (/usdz/.test(x.type) && __usdz.push(x), u.call(URL, x));
      __yori.S.nushi.himaShigusa = null;
      document.getElementById('bShigusa').click();
    });
    await machi(p, 300);
    await osuJi(p, '#danS button', '置き方');
    const dame = [],
      atama = {};
    for (const [na, suwari, tejun] of [
      ['座りかけ', true, [['suwaru', 700]]],
      [
        '座りかけてやめる',
        false,
        [
          ['suwaru', 1500],
          ['', 250],
        ],
      ],
      [
        '立ちかけて座り直す',
        true,
        [
          ['suwaru', 4200],
          ['', 900],
          ['suwaru', 250],
        ],
      ],
    ]) {
      await p.evaluate(async tejun => {
        const m = __yori.S.nushi;
        __usdz.length = 0;
        m.tatsu(0);
        m.isuSuteru();
        await new Promise(r => setTimeout(r, 400));
        for (const [s, ms] of tejun) {
          s ? m.shigusa(s) : m.yameru();
          await new Promise(r => setTimeout(r, ms));
        }
      }, tejun);
      await osuJi(p, '#nakaS button', '端末のARで置く');
      await p.waitForFunction(() => __usdz.length, {timeout: 30000});
      const r = await p.evaluate(async () => {
        const g = await usdYomu(__usdz[0]),
          m = __yori.S.nushi,
          v = m.ne.position.clone(),
          isu = [], // 腰かけの点と、体の点（骨の名で分ける）
          karada = [],
          ashi = [],
          ue = [];
        g.traverse(o => {
          if (!o.isSkinnedMesh) return;
          const {position, skinIndex, skinWeight} = o.geometry.attributes;
          for (let k = 0; k < position.count; k++) {
            const c = [0, 1, 2, 3].find(c => skinWeight.getComponent(k, c) > 0.5);
            if (c !== undefined && /koshikake/.test(o.skeleton.bones[skinIndex.getComponent(k, c)].name)) isu.push([o, k]);
            else if (k % 11 === 0) karada.push([o, k]);
          }
        });
        for (let i = 0; i <= 8; i++) {
          g.ugokasu((g.nagasa * i) / 8);
          const hashi = (L, f, h) => L.reduce((h, [o, k]) => f(h, o.getVertexPosition(k, v).applyMatrix4(o.matrixWorld).y), h) / m.take;
          ashi.push(isu.length ? hashi(isu, Math.min, 9) : 0);
          ue.push(hashi(karada, Math.max, -9));
        }
        document.querySelector('#fumi button.toji, #fumi .toji')?.click();
        return {isu: isu.length, uki: Math.max(...ashi), takasa: [Math.min(...ue), Math.max(...ue)]};
      });
      const t = `${na}: 腰かけ${r.isu} 浮き${(r.uki * 100).toFixed(1)} 頭${r.takasa.map(x => x.toFixed(2))}`;
      if (!!r.isu !== suwari || (suwari && r.uki > 0.01)) dame.push(t);
      if (r.takasa[1] - r.takasa[0] > 0.04) dame.push(t);
      atama[na] = r.takasa[1];
      await p.evaluate(() => [...document.querySelectorAll('#fumi button')].find(x => /やめ|とじ|閉/.test(x.textContent))?.click());
      await machi(p, 400);
    }
    for (const n of ['座りかけ', '立ちかけて座り直す']) if (atama['座りかけてやめる'] - atama[n] < 0.05) dame.push(`${n}のに、頭が下がっていない`);
    await owari(
      b,
      !dame.length,
      `座る・立つの途中から端末のARへ渡しても、行き先の姿で渡る（${MEI().find(e => e.id === id).na}）`,
      dame.join('／'),
      ayamari
    );
  };
  // コマとコマの間: 渡した動きを半コマずつ進め、前後のコマの真ん中から外れる点を探す。二段に分けた骨の軸が一コマで大きく替わると、コマの上では合っていても、間だけ袖が跳ねる（柴の駆け足で 1.25%。三巡目の所見）
  const arAida = (id, L) => async () => {
    const {b, p, ayamari} = await hiraku({hash: '#' + id, mae: IPHONE});
    await p.evaluate(() => __yori.oto.setOn(false));
    await heyaHe(p);
    await p.waitForFunction(() => __yori.S.hito[0].clips.J_suwaru_b, {timeout: 20000});
    await p.addScriptTag({content: await usdJs()});
    await p.evaluate(() => {
      const u = URL.createObjectURL;
      window.__usdz = [];
      URL.createObjectURL = x => (/usdz/.test(x.type) && __usdz.push(x), u.call(URL, x));
      __yori.S.nushi.himaShigusa = null;
      document.getElementById('bShigusa').click();
    });
    await machi(p, 300);
    await osuJi(p, '#danS button', '置き方');
    const dame = [],
      kiroku = [];
    for (const s of L) {
      await p.evaluate(s => {
        __usdz.length = 0;
        __yori.S.nushi.shigusa(s);
      }, s);
      await machi(p, 900);
      await osuJi(p, '#nakaS button', '端末のARで置く');
      await p.waitForFunction(() => __usdz.length, {timeout: 30000});
      const r = await p.evaluate(async () => {
        const g = await usdYomu(__usdz[0]),
          m = __yori.S.nushi,
          v = m.ne.position.clone(),
          ten = [];
        g.traverse(o => {
          if (o.isMesh) for (let k = 0; k < o.geometry.attributes.position.count; k += 7) ten.push([o, k]);
        });
        const F = Math.round(g.nagasa * 30),
          toru = f => {
            g.ugokasu(f / 30);
            const A = new Float32Array(ten.length * 3);
            ten.forEach(([o, k], i) =>
              o
                .getVertexPosition(k, v)
                .applyMatrix4(o.matrixWorld)
                .toArray(A, i * 3)
            );
            return A;
          },
          saidai = [0, 0];
        let a = toru(0);
        for (let f = 0; f + 1 < F; f++) {
          const h = toru(f + 0.5),
            c = toru(f + 1);
          for (let i = 0; i < a.length; i += 3) {
            const d = Math.hypot(h[i] - (a[i] + c[i]) / 2, h[i + 1] - (a[i + 1] + c[i + 1]) / 2, h[i + 2] - (a[i + 2] + c[i + 2]) / 2);
            if (d > saidai[0]) [saidai[0], saidai[1]] = [d, f];
          }
          a = c;
        }
        return {d: (saidai[0] / m.take) * 100, f: saidai[1], F, n: ten.length};
      });
      const t = `${s} ${r.d.toFixed(2)}%（${r.f}/${r.F}コマ・点${r.n}）`;
      kiroku.push(t);
      if (!(r.d < 0.6 && r.F > 5 && r.n > 500)) dame.push(t);
      await p.evaluate(() => [...document.querySelectorAll('#fumi button')].find(x => /やめ|とじ|閉/.test(x.textContent))?.click());
      await machi(p, 300);
    }
    await owari(
      b,
      !dame.length,
      `端末のARへ渡した${MEI().find(e => e.id === id).na}の動きが、コマとコマの間でも跳ねない（${kiroku.join('・')}）`,
      dame.join('／'),
      ayamari
    );
  };
  // 持ち上げているあいだに歌や場面が入ったら、離しても前の姿へ戻らない・なでて笑った顔は、歩きだしても消えない・二段ある札の下の段も動かない（三巡目の所見）
  const komakai3 = async () => {
    const {b, p, ayamari} = await hiraku({
      hash: '#sakuya',
      mae: () => {
        const f = window.fetch;
        window.__akeru = null;
        window.fetch = (u, o) =>
          /ugoki\/\w+\.json/.test(u) && !window.__aita
            ? new Promise(k => (window.__akeru = () => k((window.__aita = true)))).then(() => f(u, o))
            : f(u, o);
      },
    });
    await heyaHe(p);
    const r = await p.evaluate(async () => {
      const m = __yori.S.hito[0],
        ma = t => new Promise(r => setTimeout(r, t)),
        dame = [];
      m.himaShigusa = null;
      document.getElementById('bShigusa').click();
      await ma(300);
      [...document.querySelectorAll('#danS button')].find(x => x.textContent.startsWith('歌と舞')).click();
      await ma(300);
      const dan = () => [...document.querySelectorAll('#nakaS .nagare')].at(-1);
      if (document.querySelectorAll('#nakaS .nagare').length < 2 || dan().scrollWidth - dan().clientWidth < 200)
        return ['下の段が横へ送れない（測れていない）'];
      dan().scrollLeft = 200;
      await ma(500);
      const koko = dan().scrollLeft;
      __akeru();
      for (let i = 0; i < 60 && !m.hayasa; i++) await ma(16);
      await ma(300);
      if (koko < 100 || Math.abs(dan().scrollLeft - koko) > 2) dame.push(`動きが届くと、下の段の札が先頭へ戻る ${koko}→${dan().scrollLeft}`);
      document.getElementById('bShigusa').click();
      // 喜ぶ→なでて笑う→歩く
      m.shigusa('yorokobu');
      await ma(300);
      m.kao.set('Y');
      m.kao.set('H');
      m.aruku(m.ne.position.x + m.take * 1.4, m.ne.position.z, {hashiru: false});
      await ma(100);
      if (!m.saki || m.kao.shirushi !== 'H') dame.push(`なでて笑った顔まで、歩きだすと消える ${m.kao.shirushi}`);
      m.saki = null;
      m.tatsu();
      await ma(200);
      // 指さし→持ち上げる→歌が始まって終わる→離す
      m.shigusa('yubi', {kime: true});
      m.erandaTe = 'yubi';
      await ma(300);
      m.tsumamu(true);
      if (!m.modori) dame.push('持ち上げても、戻す姿を覚えない（測れていない）');
      __yori.mai.hajime([m], {na: '検査', bpm: 120});
      __yori.mai.owari();
      await ma(100);
      m.tsumamu(false);
      await ma(300);
      if (m.shigusaId) dame.push(`歌が終わって離すと、前の姿が戻る ${m.shigusaId}`);
      // 場面
      m.shigusa('yubi', {kime: true});
      m.erandaTe = 'yubi';
      await ma(200);
      m.tsumamu(true);
      await __yori.engiHajime('futtobu');
      const deta = !!m.engi;
      m.tsumamu(false);
      await ma(200);
      if (!deta) dame.push('場面に出ない（測れていない）');
      if (m.shigusaId) dame.push(`場面のあいだに離すと、前の姿が戻る ${m.shigusaId}`);
      return dame;
    });
    await owari(
      b,
      !r.length,
      '持ち上げたまま歌や場面に入ったら前の姿へ戻らない・なでた笑顔は歩いても残る・歌の札の下の段も動かない',
      r.join('／'),
      ayamari
    );
  };
  const AR = [
    ...IDS.map(id => arKatachi(id, 'suwaru')),
    ...['yama', 'tobari'].map(id => arKatachi(id, 'banzai')),
    ...['yorokobu', 'hoho', 'banzai'].map(s => arKatachi('shiba', s, 0.3)),
    ...['karma', 'tobari'].map(arTochuu),
    arAida(process.env.AIDA_HITO || 'shiba', process.env.AIDA?.split(',') || ['kakeashi', 'yorokobu', 'banzai']),
  ];
  await narabete([...IDS.map(hitori), todokanai, tochuu, teNashi, komakai, komakai2, teNashi2, ...AR, komakai3], 'jisaku');
}

// ── 二人の場面（2026-12-28 SHIGUSA から渡した演技） ──
// 札から始まって、ひとりでに終わる／骨の場所が渡した物と合う／途中でやめられる／録れる／細い画面でも札が収まる
async function bamen() {
  const BA = ['futtobu', 'hangeki'].map(id => ({id, ...JSON.parse(readFileSync(join(NE, `src/data/bamen-${id}.json`)))})),
    hajimeru = async (p, id = 'futtobu') => {
      await p.evaluate(id => void __yori.engiHajime(id), id);
      await p.waitForFunction(() => __yori.engi.ima && __yori.engi.ima.t > 0, {timeout: 30000});
    },
    owaru = p => p.waitForFunction(() => !__yori.engi.ima, {timeout: 25000}).then(() => true, () => false), // prettier-ignore
    futsuu = p =>
      p.evaluate(
        () =>
          !__yori.engi.hi.gun.visible &&
          !__yori.engi.ji?.gun.visible &&
          __yori.heya.yure === 0 &&
          __yori.S.hito.every(h => !h.engi && h.jidou && h.miru && Math.abs(h.uki.position.y) < 0.02 && h.uki.quaternion.w > 0.99)
      );
  const sagyou = [
    async () => {
      const {b, p, ayamari} = await hiraku({hash: '#uka', d: 1});
      await heyaHe(p);
      await p.tap('#bShigusa');
      await machi(p, 400);
      await osuJi(p, '#danS button', '場面');
      await machi(p, 300);
      const na = await p.evaluate(() => [...document.querySelectorAll('#nakaS .te')].map(x => x.textContent));
      await p.evaluate(() => document.querySelector('#nakaS .te').click());
      const tatta = await p.waitForFunction(() => __yori.engi.ima && __yori.engi.ima.t > 0, {timeout: 30000}).then(() => true, () => false), // prettier-ignore
        dare = await p.evaluate(() => __yori.S.hito.map(h => h.hito.id).join()),
        t = Date.now(),
        o = await owaru(p);
      await machi(p, 400);
      await owari(b, na.length === 2 && /ふっとぶ/.test(na[0]) && /反撃/.test(na[1]) && tatta && dare === 'sakuya,oto' && o && (await futsuu(p)), '場面: 札は二つ。押すと二人が演じ、終わるとふだんの立ち姿に戻る', `${na.join('／')} ${dare} ${((Date.now() - t) / 1000).toFixed(1)}秒`, ayamari); // prettier-ignore
    },
    ...[
      [844, 390],
      [390, 844],
    ].map(([w, h]) => async () => {
      const {b, p, ayamari} = await hiraku({hash: '#oto', w, h, d: 1});
      await heyaHe(p);
      const r = [];
      for (const id of ['hangeki', 'futtobu', 'hangeki']) {
        await hajimeru(p, id);
        const doko = await p.evaluate(() => __yori.S.hito.map(h => h.hito.id + h.ne.position.toArray().map(v => v.toFixed(3))).join('|'));
        const e = await p.evaluate(
          () =>
            new Promise(owa => {
              const o = {hi: 0, ji: 0, yure: 0, haji: [1, 0]},
                {engi, heya, ba} = __yori,
                hone = [];
              for (const m of __yori.S.hito) m.karada.traverse(x => x.isBone && hone.push(x));
              const v = __yori.S.hito[0].ne.position.clone();
              (function koma() {
                if (!engi.ima) return owa(o);
                for (const k of ['hi', 'ji']) o[k] += +!!engi[k]?.gun.visible;
                for (const x of hone) {
                  const k = v.setFromMatrixPosition(x.matrixWorld).project(ba.cam).x / 2 + 0.5;
                  o.haji = [Math.min(o.haji[0], k), Math.max(o.haji[1], k)];
                }
                o.yure += +(Math.abs(heya.yure) > 0.01);
                requestAnimationFrame(koma);
              })();
            })
        );
        await machi(p, 300);
        r.push({doko, hi: e.hi > 5, ji: e.ji > 5, yure: e.yure > 2, haji: e.haji.map(v => +v.toFixed(2)), moto: await futsuu(p)});
      }
      const ok = r.every(
        (x, i) =>
          (i === 1 || x.doko === r[0].doko) &&
          /^sakuya/.test(x.doko) &&
          x.haji[0] > 0 &&
          x.haji[1] < 1 &&
          x.hi &&
          x.moto &&
          x.ji === (i !== 1) &&
          x.yure === (i !== 1)
      );
      await p.screenshot({path: join(DERU, `12-bamen-${w}.jpg`), type: 'jpeg', quality: 85});
      await owari(b, ok, `場面: 反撃→ふっとぶ→反撃と続けても、左右が同じで、体が画面から出ない。地の揺れは反撃だけに出る ${w}×${h}`, JSON.stringify(r.map(({doko, ...x}) => x)) + ' ' + r[0].doko, ayamari); // prettier-ignore
    }),
    ...BA.map(B => async () => {
      const {b, p, ayamari} = await hiraku({hash: '#sakuya', d: 1});
      await heyaHe(p);
      await hajimeru(p, B.id);
      // 時を止めて、渡した骨の場所と比べる（背丈に対する割合）
      const r = await p.evaluate(async ({hito, count}) => {
        const e = __yori.engi.ima,
          koma = () => new Promise(r => requestAnimationFrame(r)),
          o = {max: 0, na: ''};
        let T = 0;
        Object.defineProperty(e, 't', {get: () => T, set() {}, configurable: true});
        for (const f of Object.keys(Object.values(hito)[0].ten).map(Number)) {
          if (f < 8 || f > count - 3) continue;
          T = f / 30;
          for (let i = 0; i < 3; i++) await koma();
          for (const m of [e.A, e.B]) {
            const inv = m.ne.matrixWorld.clone().invert(),
              hone = {};
            m.karada.traverse(b => b.isBone && (hone[b.name] = b));
            for (const [k, v] of Object.entries(hito[m.hito.id].ten[f])) {
              const n = k.replace('@', ''),
                q = m.ne.position.clone().setFromMatrixPosition((m.H[n] || hone[n]).matrixWorld).applyMatrix4(inv).toArray(), // prettier-ignore
                d = Math.hypot(...v.map((a, i) => a - q[i] / m.take));
              if (d > o.max) [o.max, o.na] = [d, `${m.hito.id} ${k} ${f}コマ`];
            }
          }
        }
        return o;
      }, B);
      await owari(
        b,
        r.max > 0 && r.max < 0.002,
        `場面「${B.name || B.id}」: 骨の場所が、SHIGUSA で決めた所と合う`,
        `いちばん大きい差 ${(r.max * 100).toFixed(2)}% ${r.na}`,
        ayamari
      );
    }),
    async () => {
      const {b, p, ayamari} = await hiraku({hash: '#sakuya', d: 1});
      await heyaHe(p);
      await hajimeru(p);
      await p.waitForFunction(() => __yori.engi.ima.t > 2.7, {timeout: 9000});
      await p.evaluate(() => __yori.utaOwari(false));
      await machi(p, 400);
      const yameta = await futsuu(p);
      await p.tap('#douga');
      await machi(p, 500);
      await hajimeru(p);
      const o = await owaru(p),
        roku = await p.evaluate(() => __yori.naka().rokuA);
      await p.tap('#douga');
      const v = await p.waitForFunction(() => document.querySelector('#uE video')?.videoWidth, {timeout: 15000}).then(() => true, () => false); // prettier-ignore
      await owari(
        b,
        yameta && o && roku && v,
        '場面: 途中でやめられる。もう一度始めて、終わりまで録れる',
        JSON.stringify({yameta, o, roku, v}),
        ayamari
      );
    },
    ...[
      [320, 568],
      [844, 390],
    ].map(([w, h]) => async () => {
      const {b, p, ayamari} = await hiraku({hash: '#uka', w, h, d: 1});
      await heyaHe(p);
      await p.tap('#bShigusa');
      await machi(p, 400);
      await osuJi(p, '#danS button', '場面');
      await machi(p, 300);
      const r = await p.evaluate(() => {
        const t = document.getElementById('danS').getBoundingClientRect(),
          k = [...document.querySelectorAll('#danS button')].map(x => x.getBoundingClientRect());
        return {
          n: k.length,
          deru: k.some(x => x.left < t.left - 1 || x.right > innerWidth),
          oru: k.some(x => x.height > 60),
          hami: [...document.querySelectorAll('#nakaS .te')].filter(x => x.scrollWidth > x.clientWidth + 1).length,
          oshi: Math.min(...k.map(x => Math.min(x.width, x.height))) | 0,
        };
      });
      await p.screenshot({path: join(DERU, `12-fuda-${w}.jpg`), type: 'jpeg', quality: 85});
      await owari(
        b,
        r.n === 5 && !r.deru && !r.oru && !r.hami && r.oshi >= 24,
        `場面: 五つの札が一列に、文字が釦に収まる ${w}×${h}`,
        JSON.stringify(r),
        ayamari
      );
    }),
  ];
  await narabete(sagyou, 'bamen');
}

const t0 = Date.now(),
  sigoto = [];
if (suru('shiraberu')) {
  shiraberu();
  await katamuki().catch(e => hai(false, '検めが途中で止まった（傾き）', e.message));
}
if (suru('tooshi')) sigoto.push(tooshi());
if (suru('osoi')) sigoto.push(osoi());
if (suru('kotowari')) sigoto.push(kotowari());
if (suru('naosu')) sigoto.push(naosu());
if (suru('iphone')) sigoto.push(iphone());
if (suru('nokosu')) sigoto.push(nokosu());
if (suru('sumi')) sigoto.push(sumi());
if (suru('niban')) sigoto.push(niban());
if (suru('sanban')) sigoto.push(sanban());
if (suru('karada')) sigoto.push(karada());
if (suru('dousa')) sigoto.push(dousa());
if (suru('miekata')) sigoto.push(miekata());
if (suru('bamen')) sigoto.push(bamen());
if (suru('jisaku')) sigoto.push(jisaku());
if (nani.includes('kura')) sigoto.push(kuraAru());
if (suru('hiroi'))
  sigoto.push(
    (async () => {
      await Promise.all([hiroi('chiisai', 375, 667, true), hiroi('yoko', 844, 390, true)]);
      await Promise.all([hiroi('ita', 820, 1180, true), hiroi('tsukue', 1440, 900, false)]);
    })()
  );
if (suru('futari'))
  sigoto.push(
    (async () => {
      await Promise.all([futari('chiisai', 375, 667, true), futari('tsukue', 1440, 900, false)]);
      // 名簿でいちばん背の高い弁天・ゴコウと、三人
      await Promise.all([futari('denwa', 390, 844, true, ['uka', 'benten', 'izuna']), futari('yoko', 844, 390, true, ['benten', 'gokou'])]);
      await futari('pasokon', 1280, 720, false, ['uka', 'izuna', 'sakuya']);
    })()
  );
await Promise.all(sigoto.map(q => q.catch(e => hai(false, '検めが途中で止まった', e.message))));
if (suru('tsukue')) await tsukue().catch(e => hai(false, '検めが途中で止まった', e.message)); // 時間を測るので、ほかと重ねない
s.close();
console.log(`${dame ? `✗ ${dame} 件` : 'すべて ○'}（${((Date.now() - t0) / 1000).toFixed(0)}秒・絵は ${DERU}）`);
process.exit(dame ? 1 : 0);
