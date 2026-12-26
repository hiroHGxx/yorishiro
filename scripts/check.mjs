// 検め — 焼いた index.html を手元の Chrome で開き、ひと通りさわって確かめる（約1分）
//   node scripts/build.mjs && node scripts/check.mjs           全部
//   node scripts/check.mjs shiraberu tooshi osoi kotowari naosu iphone nokosu sumi hiroi futari tsukue  えらんで（組を分けて並べると速い）
// shiraberu: 書類だけの検査／tooshi: 開幕から動画まで／osoi: 遅い回線・途切れる回線／kotowari: 端末の問いかけを断られたとき／naosu: 置き直し・迷ったときの案内・カメラを切られたとき／iphone: iPhone らしい条件（震えない・端末のARがある・遅れる許し・黙って止まる映像・持ち替え・絵の土台が落ちる・調子の控え）／nokosu: 歌を一曲まるごと録る・3:4 の写真・アプリの中の窓・掛け合い・なでる／sumi: めったに重ならない順番と条件（続けて替える・支度の途中で裏へ回る・傾きが途切れる・構えたまま座ったままARへ渡る…）／hiroi: 画面の大きさ4種／futari: ふたり・三人の吹き出しが隣の頭に掛からない／tsukue: 模擬の机で留まるか（画素で測る）
// kura: 公式の素材蔵に、御霊と背景がいまも在るか（網が要る。名を挙げたときだけ動く。公式が3Dを差し替えると住所が変わる）
import {build} from 'esbuild';
import puppeteer from 'puppeteer-core';
import http from 'node:http';
import {existsSync, readFileSync, statSync, mkdirSync, writeFileSync} from 'node:fs';
import {extname, join} from 'node:path';
import {execFileSync} from 'node:child_process';
import * as THREE from 'three';
import {kura, NE} from './dai.mjs';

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
  oboe = {tazuneta: 1, fureta: 1, aruita: 1, tsumanda: 1},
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
    [4, '置き方'],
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
  const q = await p.evaluate(() => {
    const r = document.getElementById('shatta').getBoundingClientRect();
    return [r.x + r.width / 2, r.y + r.height / 2];
  });
  await T('touchStart', q);
  await machi(p, 2200);
  await T('touchEnd');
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
    const uka = MEI().find(e => e.id === 'uka').m[0].f;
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
}

// ── 素材蔵に、いまも在るか（網につながっているとき。名を挙げたときだけ） ──
async function kuraAru() {
  const bg = [...readFileSync(join(NE, 'src/heya.js'), 'utf8').matchAll(/\bf: '(bg_[\w.-]+)'/g)].map(m => m[1]);
  const U = [
    ...MEI().flatMap(e => e.m.map(m => [e.na, `https://kura.vibe.co.jp/model3d/${m.f}.glb`])),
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
        document.getElementById('shatta').dispatchEvent(new PointerEvent('pointerdown', {bubbles: true, pointerId: 7, button: 0}));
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
      const yubi = t =>
        p.evaluate(t => document.getElementById('shatta').dispatchEvent(new PointerEvent(t, {bubbles: true, pointerId: 7, button: 0})), t);
      await yubi('pointerdown');
      await machi(p, 1500);
      await p.evaluate(() => moshi.mochikae());
      await p.setViewport({width: 844, height: 390, deviceScaleFactor: 2, isMobile: true, hasTouch: true});
      await p.waitForFunction(() => document.querySelector('#uE video')?.videoWidth, {timeout: 9000}).catch(() => {});
      await yubi('pointerup');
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
      const en = await p.evaluate(() => [...document.querySelectorAll('#nakaM .kao')].filter(b => b.querySelector('.en')).map(b => b.dataset.key));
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
async function sumi() {
  const heyaHe = async p => {
      await p.tap('#heyaE');
      await p.waitForFunction(() => __yori.S.tokoro === 'heya' && __yori.S.hito[0] && __yori.S.hito[0].arawaT < 0, {timeout: 12000});
    },
    shatta = (p, t) =>
      p.evaluate(t => document.getElementById('shatta').dispatchEvent(new PointerEvent(t, {bubbles: true, pointerId: 7, button: 0})), t),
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
  const sagyou = [
    // 「替わる」を続けて頼む
    async () => {
      let okure = () => 0;
      const {b, p, ayamari} = await hiraku({hash: '#uka', kaisen: {okure: f => okure(f)}});
      await heyaHe(p);
      const sakuya = MEI().find(e => e.id === 'sakuya').m[0].f;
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
      const fuda = await p.evaluate(() => document.getElementById('fumi').hidden);
      await owari(
        b,
        ura[0] && !ura[1] && aita && fuda,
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
      await shatta(p, 'pointerdown');
      await machi(p, 60);
      await shatta(p, 'pointerup');
      await machi(p, 500);
      const utsushi = await p.evaluate(() => !document.getElementById('utsushi').hidden);
      const roku = await p
        .waitForFunction(() => document.getElementById('ne').classList.contains('roku') && __yori.mai.mai, {timeout: 6000})
        .then(() => true)
        .catch(() => false);
      const kasanaru = await p.evaluate(() => !document.getElementById('utsushi').hidden);
      hai(!utsushi && roku && !kasanaru, '歌ごと録る支度のあいだのシャッターは、録るのを邪魔しない', JSON.stringify({utsushi, roku, kasanaru}));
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
  // 一度に五つまで（ひらきすぎると、遅さのせいで落ちる）
  await Promise.all(
    [0, 1, 2, 3, 4].map(async () => {
      while (sagyou.length)
        await sagyou
          .shift()()
          .catch(e => hai(false, '検めが途中で止まった（sumi）', e.message));
    })
  );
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
  await machi(p, 900);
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
