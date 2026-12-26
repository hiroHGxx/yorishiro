// 猿の検査 — 焼いた index.html を手元の Chrome で開き、でたらめな順番で触りつづけて、守るはずの約束が破れないかを見張る
//   node scripts/saru.mjs [種,種,…] [--te=120] [--narabe=3]
// 人の思いつく組み合わせには限りがある。押し所・画面・なぞり・二本指・長押し・持ち替え・裏へ回る・カメラを切られる・許しを断られる・
// 遅い回線・共有の窓の失敗を、種で決めた順に混ぜる。破れたら、種と、直前の手順と、絵を残して止まる（時刻が絡むので、同じ種でも同じ所で破れるとは限らない）
import {build} from 'esbuild';
import puppeteer from 'puppeteer-core';
import http from 'node:http';
import {existsSync, readFileSync, statSync, mkdirSync} from 'node:fs';
import {extname, join} from 'node:path';
import {kura, NE} from './dai.mjs';

const CHROME = process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  DERU = process.env.CHECK_OUT || join(NE, '.kura', 'check');
mkdirSync(DERU, {recursive: true});
const toi = n => +(process.argv.find(a => a.startsWith(`--${n}=`)) || '').split('=')[1],
  TE = toi('te') || 120,
  NARABE = toi('narabe') || 3,
  TANE = (process.argv.slice(2).find(a => !a.startsWith('--')) || '1,2,3,4,5,6').split(',').map(Number);
const KATA = {
  '.html': 'text/html; charset=utf-8',
  '.webp': 'image/webp',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.m4a': 'audio/mp4',
};
const s = http.createServer((q, o) => {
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
const moshi = (
  await build({entryPoints: [join(NE, 'scripts/moshi.js')], bundle: true, write: false, format: 'iife', logLevel: 'error', absWorkingDir: NE})
).outputFiles[0].text;
const kuji = a => () => {
  a = (a + 0x6d2b79f5) | 0;
  let t = Math.imul(a ^ (a >>> 15), 1 | a);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

// 頁の中に置く見張り。触った釦を覚え、30ms ごとに様子を見る
const MIHARI = tane => {
  const R = (a => () => {
    a = (a * 16807) % 2147483647;
    return a / 2147483647;
  })(tane * 7919 + 13);
  const nemu = t => new Promise(r => setTimeout(r, t));
  // 共有の窓: 渡す・やめる・断られる・重ねて断られる
  let mado = false;
  Object.defineProperty(navigator, 'canShare', {value: () => true, configurable: true});
  Object.defineProperty(navigator, 'share', {
    value: async () => {
      if (mado) throw new DOMException('', 'InvalidStateError');
      mado = true;
      await nemu(R() * 900);
      mado = false;
      const k = R();
      if (k < 0.45) throw new DOMException('', 'AbortError');
      if (k < 0.6) throw new DOMException('', 'NotAllowedError');
    },
    configurable: true,
  });
  const oshi = HTMLAnchorElement.prototype.click;
  HTMLAnchorElement.prototype.click = function () {
    if (!this.download && this.rel !== 'ar') oshi.call(this);
  };
  const mochi = DOMTokenList.prototype.supports;
  DOMTokenList.prototype.supports = function (t) {
    return t === 'ar' ? tane % 2 === 0 : mochi.call(this, t);
  };
  window.__saru = {yabure: [], sawatta: '', sawattaT: 0, todoita: {}};
  const ima = {},
    todoku = (na, on) => {
      if (on && !ima[na]) __saru.todoita[na] = (__saru.todoita[na] || 0) + 1;
      ima[na] = on;
    };
  for (const k of ['click', 'keydown'])
    addEventListener(
      k,
      e => {
        const b = e.target.closest?.('button,label,.kabuse');
        __saru.sawatta = e.key || (b ? b.id || b.textContent.trim().slice(0, 14) : e.target.id || '');
        __saru.sawattaT = performance.now();
      },
      true
    );
  let mae = null;
  setInterval(() => {
    if (!window.__yori) return;
    const {S, ba} = __yori,
      N = __yori.naka(),
      $ = i => document.getElementById(i),
      damena = t => __saru.yabure.length < 6 && !__saru.yabure.includes(t) && __saru.yabure.push(t),
      k = S.hito.map(h => h.waku.key);
    if (new Set(k).size !== k.length) damena('同じ御霊が二人 ' + k);
    if (k.length > 3) damena('四人いる ' + k);
    if (S.tokoro === 'kaimaku' && k.length > 1) damena('はじめの画面に二人 ' + k);
    if (S.matsu && S.hito.includes(S.matsu)) damena('待つ御霊が、立ってもいる');
    if (S.nushi && !S.hito.includes(S.nushi) && S.nushi !== S.matsu) damena('相手が場に居ない');
    if (k.length && !S.nushi) damena('居るのに、相手が決まっていない');
    for (const h of [...S.hito, S.matsu].filter(Boolean)) {
      const p = h.ne.position,
        q = h.ne.quaternion;
      if (![p.x, p.y, p.z, q.x, q.y, q.z, q.w, h.take, h.muki].every(Number.isFinite)) damena('数がこわれた ' + h.waku.key);
      if (h.saraba) damena('還った御霊が場に残る ' + h.waku.key);
    }
    if (![...ba.cam.position.toArray(), ...ba.cam.quaternion.toArray()].every(Number.isFinite)) damena('カメラの位置がこわれた');
    const u = !$('utsushi').hidden;
    if (u !== !!N.utsusu) damena(u ? '写しの札だけが出ている' : '写しが、閉じたのに残っている');
    if (u && N.rokuA) damena('写しの裏で録っている');
    if (N.rokuA !== $('douga').classList.contains('roku')) damena('録っている印と、中身が違う');
    // 撮ったものは、本人が閉じるまで替わらない
    if (
      mae &&
      N.utsusu !== mae &&
      !(performance.now() - __saru.sawattaT < 1500 && /^(uToji|Escape)$/.test(__saru.sawatta)) &&
      !/仕上げられません/.test(N.tsuge)
    )
      damena(`撮ったものが、閉じていないのに消えた（さいごに触れたのは ${__saru.sawatta}）`);
    mae = N.utsusu;
    // どこまで届いたか（浅い所ばかり触っていないかを、あとで見る）
    const heya = S.tokoro === 'heya',
      tsukue = S.tokoro === 'kamera' && S.dan === 'iru',
      ita = !$('itaS').hidden || !$('itaM').hidden;
    todoku('部屋で二人', heya && k.length === 2);
    todoku('部屋で三人', heya && k.length === 3);
    todoku('机', tsukue && k.length === 1);
    todoku('机で二人', tsukue && k.length === 2);
    todoku('机で三人', tsukue && k.length === 3);
    todoku('歌', !!__yori.mai.mai);
    todoku('机で歌', tsukue && !!__yori.mai.mai);
    todoku('録画', N.rokuA);
    todoku('歌ごと録画', N.rokuA && !!__yori.mai.mai);
    todoku('写真', u && !!$('uE').querySelector('img'));
    todoku('動画', u && !!$('uE').querySelector('video'));
    todoku('端末のAR', !$('fumi').hidden && /ARをひらく/.test($('fumiN').textContent));
    todoku('寄せて板', heya && ita && __yori.heya.yoriTo > 1.1);
    todoku(
      '座る',
      S.hito.some(h => h.shigusaId === 'suwaru')
    );
    todoku('背景 ' + S.heya, heya);
    todoku('おかえり', !$('fumi').hidden && /閉じ/.test($('fumiN').textContent));
  }, 30);
};
// 落ち着いたあとに見ること
const OCHITSUKI = () => {
  const {S, ba, kamera, mai, oto} = __yori,
    N = __yori.naka(),
    o = [],
    $ = i => document.getElementById(i),
    mieru = e => !!e && !e.closest('[hidden]') && e.getClientRects().length > 0,
    fuda = !$('fumi').hidden || !$('utsushi').hidden;
  if (S.kaeru.size) o.push('還る途中の御霊が残る');
  if (N.te) o.push('指を離したのに、指の控えが残る');
  if (/支度をしています|迎えに行/.test(N.tsuge)) o.push('済んだのに「' + N.tsuge.slice(0, 20) + '」が残る');
  const iru = new Set([...S.hito, S.matsu].filter(Boolean).map(h => h.ne));
  const yurei = ba.hashiraGun.children.filter(c => !iru.has(c)).length;
  if (yurei) o.push(`だれのものでもない体が ${yurei} つ場に残る`);
  for (const h of S.hito)
    if (!(h.ne.visible && h.arawaT < 0 && h.miesou === 1)) o.push(`${h.hito.na}が現れきっていない（${h.ne.visible} ${h.arawaT} ${h.miesou}）`);
  if (S.tokoro !== 'kamera' && kamera.aita) o.push('机に居ないのに、カメラがひらいている');
  if (S.tokoro === 'kaimaku') {
    if (mai.mai || oto.uta || N.uta) o.push('はじめの画面で歌っている');
    if (S.matsu || N.kotozuke || S.utaRoku) o.push('はじめの画面に、前の場の約束が残る');
    if (!$('itaS').hidden || !$('itaM').hidden) o.push('はじめの画面に板が残る');
  } else if ($('kaimaku') && mieru($('hiraku'))) o.push('場に入ったのに、はじめの画面の釦が見える');
  if (S.tokoro === 'heya') {
    for (const a of S.hito)
      for (const b of S.hito)
        if (a !== b && a.waku.i < b.waku.i) {
          if (Math.abs(a.take - b.take) > 0.004) o.push(`丈がそろわない ${a.hito.na}${a.take.toFixed(3)} ${b.hito.na}${b.take.toFixed(3)}`);
          const d = Math.hypot(a.ne.position.x - b.ne.position.x, a.ne.position.z - b.ne.position.z) / ((a.take + b.take) * 0.34);
          if (d < 0.8) o.push(`${a.hito.na}と${b.hito.na}が重なる（間 ${d.toFixed(2)}）`);
        }
  }
  // 顔と体が、画面の見える所にあるか（机では、端末を動かして外すのは自由なので見ない）
  if (S.tokoro !== 'kamera' && !mai.mai) {
    const ita = [$('itaS'), $('itaM')].find(e => !e.hidden),
      r = ita && ita.getBoundingClientRect(),
      yoko = r && r.left > innerWidth * 0.3, // 板が右に寄る画面
      soko = r && !yoko ? r.top : innerHeight - 30,
      migi = yoko ? r.left : innerWidth,
      yose = __yori.heya.yori > 1.05;
    for (const h of S.hito) {
      if (yose && h !== S.nushi) continue; // 寄っているときは、見ている一人だけを追う
      const V = h.ne.position.clone(),
        px = (x, y) => {
          const v = V.set(x, y, h.ne.position.z).project(ba.cam);
          return [(v.x * 0.5 + 0.5) * innerWidth, (0.5 - v.y * 0.5) * innerHeight];
        },
        q = h.ne.position,
        atama = h.teppen(q.clone()).y,
        ue = px(q.x, atama)[1],
        ago = px(q.x, atama - (h.teppenHi - 0.55) * h.take)[1],
        [x, shita] = px(q.x, 0),
        han = Math.abs(shita - px(q.x, h.take)[1]) * 0.28,
        doko = `頭${ue.toFixed(0)} 顎${ago.toFixed(0)} 足${shita.toFixed(0)} 横${(x - han).toFixed(0)}〜${(x + han).toFixed(0)}／${innerWidth}×${innerHeight}${ita ? ' 板' + (yoko ? r.left : r.top).toFixed(0) : ''}${yose ? ' 寄り' + __yori.heya.yori.toFixed(2) : ''} ${S.heya}`;
      if (ago > soko + 3) o.push(`${h.hito.na}の顔が、見える所より下 ${doko}`);
      if (ue < -innerHeight * 0.03 && ago - ue < innerHeight * 0.8) o.push(`${h.hito.na}の頭が、画面の上へ切れる ${doko}`);
      if (!yose && (x - han < -3 || x + han > migi + 3)) o.push(`${h.hito.na}が、横へ切れる ${doko}`);
      if (!ita && !yose && shita > innerHeight * 1.03) o.push(`${h.hito.na}の足もとが、画面の下 ${doko}`);
    }
  }
  for (const [h, f] of ba.uwa.fuki)
    if (f.a > 0.6 && (f.x - f.bw / 2 < -2 || f.x + f.bw / 2 > innerWidth + 2 || f.y - f.bh / 2 < -2 || f.y + f.bh / 2 > innerHeight + 2))
      o.push(`${h.hito?.na}の吹き出しが、画面から出る`);
  if (document.documentElement.scrollWidth > innerWidth + 1) o.push('横にはみ出している');
  // どこかは必ず押せる
  const oseru = [...document.querySelectorAll('button:not([disabled])')].filter(b => {
    if (!mieru(b)) return false;
    const r = b.getBoundingClientRect(),
      e = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
    return e && (e === b || b.contains(e));
  });
  if (!oseru.length) o.push('押せる所がひとつも無い');
  if (S.tokoro !== 'kaimaku' && !fuda && S.dan === 'iru' && !mieru($('bMitama'))) o.push('下の道具が出ていない');
  return o;
};

async function saru(tane) {
  const R = kuji(tane * 104729),
    erabu = l => l[Math.floor(R() * l.length)],
    yoko0 = R() < 0.2,
    [W, H] = erabu([
      [390, 844],
      [375, 667],
      [320, 568],
      [430, 932],
      [390, 844],
    ]);
  let w = yoko0 ? H : W,
    h = yoko0 ? W : H;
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
  const p = await b.newPage(),
    ayamari = [],
    michi = [];
  await p.setViewport({width: w, height: h, deviceScaleFactor: 1, isMobile: true, hasTouch: true});
  p.on('pageerror', e => ayamari.push('誤り ' + e.message + ' ' + (e.stack || '').split('\n')[1]));
  p.on('console', m => m.type() === 'error' && !/404|ERR_FAILED|net::/.test(m.text()) && ayamari.push('誤り ' + m.text().slice(0, 200)));
  p.on('dialog', d => d.dismiss().catch(() => {}));
  await kura(p, {okure: () => (R() < 0.5 ? 0 : R() * 1800), dame: () => R() < 0.05});
  await p.evaluateOnNewDocument(MIHARI, tane);
  await p.evaluateOnNewDocument(
    o => {
      try {
        localStorage.setItem('yorishiro2', JSON.stringify(o));
      } catch (e) {}
    },
    tane % 3 ? {tazuneta: 1, fureta: 1, aruita: 1, tsumanda: 1, utsushita: 1, utaroku: 1} : {}
  );
  await p.goto(`http://127.0.0.1:${s.address().port}/index.html`, {waitUntil: 'domcontentloaded'});
  await p.waitForFunction(() => window.__yori && __yori.S.hito[0] && __yori.S.hito[0].arawaT < 0, {timeout: 60000}).catch(() => {});
  await p.addScriptTag({content: moshi});
  // カメラの許し: たいていは許す。ときどき遅れ、断られ、取り込み中と言われる
  await p.evaluate(t => {
    moshi.hajime();
    moshi.ugoku(0.4);
    const hiraku = navigator.mediaDevices.getUserMedia,
      R = (a => () => {
        a = (a * 16807) % 2147483647;
        return a / 2147483647;
      })(t * 31 + 7);
    navigator.mediaDevices.getUserMedia = async o => {
      await new Promise(r => setTimeout(r, R() < 0.5 ? 30 : R() * 1300));
      const k = R();
      if (k < 0.08) throw new DOMException('', 'NotAllowedError');
      if (k < 0.16) throw new DOMException('', 'NotReadableError');
      return hiraku(o);
    };
  }, tane);
  const cdp = await p.createCDPSession(),
    yubi = (type, pts) => cdp.send('Input.dispatchTouchEvent', {type, touchPoints: pts.map(([x, y], id) => ({x, y, id}))}).catch(() => {}),
    nemu = t => new Promise(r => setTimeout(r, t));
  const oseru = () =>
    p.evaluate(() =>
      [...document.querySelectorAll('button:not([disabled]),label.kiri')]
        .map(b => {
          const r = b.getBoundingClientRect(),
            x = r.x + r.width / 2,
            y = r.y + r.height / 2;
          if (!r.width || x < 0 || y < 0 || x > innerWidth || y > innerHeight) return null;
          const e = document.elementFromPoint(x, y);
          return e && (e === b || b.contains(e))
            ? {x, y, na: b.id || b.getAttribute('aria-label') || b.textContent.trim().slice(0, 18), oya: b.closest('[id]:not(button)')?.id || ''}
            : null;
        })
        .filter(Boolean)
    );
  // 重み 0 は押さない（読み込み直すと、頁の中の見張りごと消える。その道は check.mjs で見る）
  const OMOSA = {
    ページを読み込み直す: 0,
    ひらき直す: 0,
    modoru: 0.06,
    chouB: 0.25,
    hiraku: 3,
    heyaE: 2.4,
    shatta: 0.6,
    douga: 0.8,
    uToji: 1.6,
    bMitama: 1.6,
    bShigusa: 1.6,
    yobu: 2.5,
  };
  const teta = {
    async osu() {
      const l = await oseru();
      if (!l.length) return '押せる所が無い';
      const om = l.map(b => (OMOSA[b.na] ?? 1) * (/Retsu$/.test(b.oya) ? 0.25 : 1) * (/^nakaM/.test(b.oya) ? 0.5 : 1));
      let k = R() * om.reduce((a, b) => a + b, 0),
        i = 0;
      while (i < l.length - 1 && (k -= om[i]) > 0) i++;
      const {x, y, na} = l[i];
      await yubi('touchStart', [[x, y]]);
      await nemu(20 + R() * 60);
      await yubi('touchEnd', []);
      return '押す ' + na;
    },
    async ba() {
      const x = R() * w,
        y = h * (0.12 + R() * 0.75);
      await yubi('touchStart', [[x, y]]);
      await nemu(20 + R() * 60);
      await yubi('touchEnd', []);
      return `画面に触れる ${x.toFixed(0)},${y.toFixed(0)}`;
    },
    async nazoru() {
      const a =
          R() < 0.6
            ? await p.evaluate(() => {
                const m = __yori.S.nushi;
                if (!m) return null;
                const v = m.teppen(m.ne.position.clone()).lerp(m.ne.position, 0.35).project(__yori.ba.cam);
                return [(v.x * 0.5 + 0.5) * innerWidth, (0.5 - v.y * 0.5) * innerHeight];
              })
            : null,
        x0 = a ? a[0] : R() * w,
        y0 = a ? a[1] : h * (0.15 + R() * 0.7),
        x1 = R() * w,
        y1 = h * (0.15 + R() * 0.75);
      await yubi('touchStart', [[x0, y0]]);
      if (R() < 0.4) await nemu(200 + R() * 300);
      const n = 4 + Math.floor(R() * 8);
      for (let i = 1; i <= n; i++) {
        await yubi('touchMove', [[x0 + ((x1 - x0) * i) / n, y0 + ((y1 - y0) * i) / n]]);
        await nemu(16 + R() * 30);
      }
      await yubi(R() < 0.06 ? 'touchCancel' : 'touchEnd', []);
      return `なぞる ${x0.toFixed(0)},${y0.toFixed(0)} → ${x1.toFixed(0)},${y1.toFixed(0)}`;
    },
    async futahon(bai) {
      const x = w / 2,
        y = h * 0.5,
        d0 = 40 + R() * 60,
        d1 = bai ? d0 * bai : 20 + R() * 150,
        m = R() * 1.2 - 0.6,
        ten = (d, a) => [
          [x - Math.cos(a) * d, y - Math.sin(a) * d],
          [x + Math.cos(a) * d, y + Math.sin(a) * d],
        ];
      await yubi('touchStart', ten(d0, 0));
      for (let i = 1; i <= 6; i++) {
        await yubi('touchMove', ten(d0 + ((d1 - d0) * i) / 6, (m * i) / 6));
        await nemu(20);
      }
      await yubi('touchEnd', []);
      return `二本指 ${d0.toFixed(0)}→${d1.toFixed(0)}`;
    },
    // 録りはじめ、そのあいだにいくつかして、もう一度押して止める（ときどき止め忘れる）
    async roku() {
      const osu = async () => {
        const l = (await oseru()).find(b => b.na === 'douga');
        if (!l) return false;
        await yubi('touchStart', [[l.x, l.y]]);
        await nemu(20 + R() * 500);
        await yubi('touchEnd', []);
        return true;
      };
      if (!(await osu())) return teta.osu();
      const t = 80 + R() * R() * 3600,
        o = [];
      for (let i = Math.floor(R() * 4); i > 0; i--) {
        await nemu(t / 4);
        o.push(await teta[erabu(['osu', 'osu', 'ba', 'nazoru', 'mochikae', 'ura'])]());
      }
      await nemu(t / 2);
      const tomeru = R() < 0.85 && (await p.evaluate(() => __yori.naka().rokuA)) && (await osu());
      return `動画を ${t.toFixed(0)}ms［${o.join('・')}］${tomeru ? '止めた' : ''}`;
    },
    async mochikae() {
      [w, h] = [h, w];
      const saki = R() < 0.5;
      if (saki) await p.evaluate(() => __yori.S.tokoro === 'kamera' && moshi.mochikae());
      if (saki) await nemu(R() * 500);
      await p.setViewport({width: w, height: h, deviceScaleFactor: 1, isMobile: true, hasTouch: true});
      if (!saki) await nemu(R() * 900);
      if (!saki) await p.evaluate(() => __yori.S.tokoro === 'kamera' && moshi.mochikae());
      return `持ち替え ${w}×${h}`;
    },
    async ura() {
      const t = R() < 0.5 ? 60 + R() * 300 : 600 + R() * 2200,
        u = x =>
          p.evaluate(x => {
            Object.defineProperty(document, 'hidden', {value: x, configurable: true});
            Object.defineProperty(document, 'visibilityState', {value: x ? 'hidden' : 'visible', configurable: true});
            document.dispatchEvent(new Event('visibilitychange'));
          }, x);
      await u(true);
      await nemu(t);
      await u(false);
      return `裏へ ${t.toFixed(0)}ms`;
    },
    async kireru() {
      return p.evaluate(() => {
        const t = __yori.kamera.v.srcObject?.getTracks()[0];
        if (!t || !__yori.kamera.aita) return 'カメラはひらいていない';
        t.stop();
        t.dispatchEvent(new Event('ended'));
        return 'カメラを切られる';
      });
    },
    async damaru() {
      return p.evaluate(() => ((moshi.damatte = !moshi.damatte), '傾きを' + (moshi.damatte ? '止める' : '戻す')));
    },
    async kagi() {
      const k = erabu(['Escape', 'Enter', 'ArrowLeft', 'Tab']);
      await p.keyboard.press(k);
      return '鍵 ' + k;
    },
  };
  // 目あてのある手順。でたらめだけでは、二人・歌・録画・ARの奥まで、めったに届かない（途中で気が変わることもある）
  const osuNa = async (re, oya) => {
      const l = (await oseru()).filter(b => re.test(b.na) && (!oya || b.oya === oya));
      if (!l.length) return false;
      const b = erabu(l);
      await yubi('touchStart', [[b.x, b.y]]);
      await nemu(20 + R() * 60);
      await yubi('touchEnd', []);
      return b.na;
    },
    tsuzuke = async (...l) => {
      const o = [];
      for (const [re, oya] of l) {
        if (o.length && R() < 0.08) break;
        const na = await osuNa(re, oya);
        if (!na) {
          o.push('×');
          break;
        }
        o.push(na);
        await nemu(120 + R() * 500);
      }
      return o.join('＞');
    };
  const YARIKATA = {
    いっしょに: () => tsuzuke([/^bMitama$/], [/./, 'nakaM'], [/^いっしょに呼ぶ$/]),
    入れ替え: () => tsuzuke([/^bMitama$/], [/./, 'nakaM'], [/^替わる|入れ替/]),
    歌: () => tsuzuke([/^bShigusa$/], [/^歌と舞$/], [/持ち歌|みんなの歌/]),
    歌ごと: () => tsuzuke([/^bShigusa$/], [/^歌と舞$/], [/動画に録る/], [/持ち歌|みんなの歌/]),
    背景: () => tsuzuke([/^bShigusa$/], [/^置き方$/], [/^(宿の|月見|川辺|月夜|囲炉裏)/]),
    端末のAR: () => tsuzuke([/^bShigusa$/], [/^置き方$/], [/端末のARで置く/]),
    しぐさ: () => tsuzuke([/^bShigusa$/], [/^しぐさ$/], [/./, 'nakaS'], [/./, 'nakaS']),
    呼ぶ: () => tsuzuke([/^yobu$/]),
    机へ: () => tsuzuke([/^modoru$/], [/^hiraku$/]),
    寄せて板: async () => {
      const a = await teta.futahon(1.3 + R() * 1.6);
      await nemu(100 + R() * 400);
      return a + '＞' + (await tsuzuke([/^b(Shigusa|Mitama)$/], [/^(顔|歌と舞|置き方)$/]));
    },
  };
  // 札が出ていれば閉じ、はじめの画面なら場へ入り、机なら呼んでから
  const junbi = async () => {
    if (R() < 0.12) return;
    for (let i = 0; i < 4; i++) {
      const l = (await oseru()).map(b => b.na);
      if (l.includes('uToji')) await osuNa(/^uToji$/);
      else if (l.includes('bMitama')) return;
      else if (l.includes('yobu')) {
        await osuNa(/^yobu$/);
        await nemu(1100);
      } else if (l.includes('heyaE')) {
        await osuNa(R() < 0.6 ? /^heyaE$/ : /^hiraku$/);
        await nemu(1500);
      } else if (!(await osuNa(/ひらく|とじる|閉じる|つづける|もどる/))) await osuNa(/./, 'fumi');
      await nemu(300);
    }
  };
  teta.yarikata = async () => {
    const na = erabu(['いっしょに', 'いっしょに', 'いっしょに', '歌', '歌', '歌ごと', ...Object.keys(YARIKATA)]);
    await junbi();
    return `〈${na}〉${await YARIKATA[na]()}`;
  };
  const WARI = [
    ['osu', 42],
    ['yarikata', 26],
    ['ba', 11],
    ['nazoru', 7],
    ['futahon', 3],
    ['roku', 7],
    ['mochikae', 3],
    ['ura', 3],
    ['kireru', 1.2],
    ['damaru', 1],
    ['kagi', 2],
  ];
  const goukei = WARI.reduce((a, b) => a + b[1], 0);
  let yabure = [],
    n = 0,
    ochi = 0;
  const kakunin = async () => {
    // 落ち着くまで待つ（迎え・歌の支度・仕上げが、いつまでも終わらないのも穴）
    const t0 = Date.now();
    let q;
    do {
      await nemu(250);
      q = await p.evaluate(() => {
        const N = __yori.naka(),
          S = __yori.S;
        return [
          N.eranda && 'えらんだ御霊の迎え',
          N.mukae.length && '迎え ' + N.mukae,
          N.uta && '歌の支度',
          N.shiage && '動画の仕上げ',
          N.rokuA && !__yori.mai.mai && '録画',
          S.kaeru.size && '還る途中',
          S.hito.some(h => h.arawaT >= 0) && '現れる途中',
        ].filter(Boolean);
      });
      // 録りっぱなしなら、人がするように「動画」をもう一度押す。釦が隠れていて押せなければ、60秒の上限で止まるのを待つ
      if (q.includes('録画')) {
        const l = (await oseru()).find(b => b.na === 'douga');
        if (l) {
          await yubi('touchStart', [[l.x, l.y]]);
          await nemu(60);
          await yubi('touchEnd', []);
          await nemu(500);
        }
      }
    } while (q.length && Date.now() - t0 < (q.includes('録画') ? 75000 : 40000));
    if (q.length) return ['いつまでも終わらない: ' + q.join('・')];
    await nemu(1300);
    ochi++;
    let o = await p.evaluate(OCHITSUKI);
    if (o.length) {
      await nemu(3000); // ちょうど何かが動きだした所かもしれない。もう一度見て、まだ破れているものだけを挙げる
      o = await p.evaluate(OCHITSUKI);
    }
    return o;
  };
  const matome = [];
  for (; n < TE && !yabure.length; n++) {
    let k = R() * goukei,
      i = 0;
    while (i < WARI.length - 1 && (k -= WARI[i][1]) > 0) i++;
    const t0 = Date.now();
    michi.push(await teta[WARI[i][0]]().catch(e => '手が滑った ' + e.message.slice(0, 80)));
    const m = R();
    await nemu(m < 0.5 ? m * 200 : m < 0.9 ? 100 + m * 700 : 1200);
    michi[michi.length - 1] += `（${Date.now() - t0}ms）`;
    yabure = [...new Set(ayamari.splice(0)), ...(await p.evaluate(() => __saru.yabure.splice(0)).catch(e => ['頁が答えない ' + e.message]))].slice(
      0,
      8
    );
    if (!yabure.length && n % 14 === 13) {
      yabure = await kakunin().catch(e => ['頁が答えない ' + e.message]);
      yabure.push(...ayamari.splice(0), ...(await p.evaluate(() => __saru.yabure.splice(0)).catch(() => [])));
      matome.push(n);
    }
  }
  const ba = await p
    .evaluate(() => {
      const {S, kamera, mai, ba} = __yori,
        N = __yori.naka();
      return `場 ${S.tokoro}/${S.dan} 居る ${S.hito.map(h => h.waku.key)} 待つ ${S.matsu?.waku.key} 相手 ${S.nushi?.waku.key} カメラ ${kamera.aita}/${kamera.jotai} 歌 ${mai.mai} 録画 ${N.rokuA} 写し ${!!N.utsusu} 形${ba.r.info.memory.geometries} 絵${ba.r.info.memory.textures}`;
    })
    .catch(() => '');
  const t = await p.evaluate(() => __saru.todoita).catch(() => ({}));
  for (const k in t) TODOITA[k] = (TODOITA[k] || 0) + t[k];
  const f = join(DERU, `saru-${tane}.jpg`);
  if (yabure.length) await p.screenshot({path: f, type: 'jpeg', quality: 80}).catch(() => {});
  await Promise.race([b.close().catch(() => {}), nemu(5000)]);
  console.log(
    yabure.length
      ? `✗ 種${tane}　${n}手め　${yabure.join(' ｜ ')}\n   ${ba}\n   直前: ${michi.slice(-12).join(' → ')}\n   絵 ${f}`
      : `○ 種${tane}　${n}手・${ochi}回たしかめて、約束は破れない　${ba}`
  );
  return !yabure.length;
}
const TODOITA = {};
let dame = 0;
const nokori = [...TANE],
  t0 = Date.now();
await Promise.all(
  Array.from({length: Math.min(NARABE, TANE.length)}, async () => {
    while (nokori.length) {
      const t = nokori.shift();
      if (!(await saru(t).catch(e => (console.log(`✗ 種${t}　検査が止まった ${e.message}`), false)))) dame++;
    }
  })
);
console.log(
  '届いた所: ' +
    Object.entries(TODOITA)
      .sort((a, b) => b[1] - a[1])
      .map(([k, v]) => k + ' ' + v)
      .join('・')
);
console.log(`${dame ? `✗ ${dame} 種` : 'すべて ○'}（${TANE.length}種・${((Date.now() - t0) / 1000).toFixed(0)}秒）`);
process.exit(dame ? 1 : 0);
