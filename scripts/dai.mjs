// 焼き物の台: src を束ねて手元の Chrome で開き、素材蔵への要求は控え（.kura/）から返す
import {build} from 'esbuild';
import puppeteer from 'puppeteer-core';
import http from 'node:http';
import {existsSync, mkdirSync, readFileSync, writeFileSync} from 'node:fs';
import {basename, dirname, join} from 'node:path';
import {fileURLToPath} from 'node:url';
export const NE = dirname(dirname(fileURLToPath(import.meta.url)));
const HIKAE = process.env.KURA_HIKAE || join(NE, '.kura');
const CHROME = process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
// okure: 御霊の3Dを遅らせるミリ秒（関数なら、ファイル名ごとに決める。背景にも効く）／dame: 何回目の要求を落とすか（回線の悪い所の真似）
// nai: このファイルは素材蔵に無い、と答える（公式が差し替えたときの真似）／shotai: 字の書体を、この約束が済むまで待たせる
export async function kura(p, {okure = 0, dame = null, nai = null, shotai = null} = {}) {
  let kai = 0;
  await p.setRequestInterception(true);
  p.on('request', async q => {
    const u = q.url(),
      m = u.match(/^https:\/\/kura\.vibe\.co\.jp\/(?:model3d|adv\/bg)\/([\w.-]+)$/);
    if (shotai && u.startsWith('https://fonts.gstatic.com/')) await shotai;
    if (!m) return q.continue().catch(() => {});
    const f = join(HIKAE, m[1]);
    if (nai && nai(m[1])) return q.respond({status: 404, headers: {'access-control-allow-origin': '*'}, body: ''});
    if (typeof okure === 'function') await new Promise(r => setTimeout(r, okure(m[1])));
    if (!f.endsWith('.webp')) {
      if (okure > 0) await new Promise(r => setTimeout(r, okure));
      if (dame && dame(++kai)) return q.abort().catch(() => {});
    }
    try {
      if (!existsSync(f)) {
        mkdirSync(HIKAE, {recursive: true});
        const r = await fetch(u);
        if (!r.ok) throw new Error(r.status);
        writeFileSync(f, Buffer.from(await r.arrayBuffer()));
      }
      const b = readFileSync(f);
      await q.respond({
        status: 200,
        contentType: f.endsWith('.webp') ? 'image/webp' : 'model/gltf-binary',
        headers: {'access-control-allow-origin': '*', 'content-length': String(b.length)},
        body: b,
      });
    } catch (e) {
      q.abort().catch(() => {});
    }
  });
}
export async function dai(code, {w = 400, h = 400, d = 1} = {}) {
  const r = await build({
    stdin: {contents: code, resolveDir: join(NE, 'src'), loader: 'js'},
    bundle: true,
    write: false,
    format: 'iife',
    loader: {'.json': 'json'},
    logLevel: 'warning',
  });
  const s = http.createServer((q, o) => {
    if (q.url.startsWith('/ugoki/')) return void o.end(readFileSync(join(NE, 'ugoki', basename(q.url)))); // 自作の動きと、借りる手
    const js = q.url === '/m.js';
    o.writeHead(200, {'content-type': js ? 'text/javascript' : 'text/html; charset=utf-8'});
    o.end(
      js
        ? r.outputFiles[0].text
        : '<!doctype html><meta charset=utf-8><link rel=stylesheet href="https://fonts.googleapis.com/css2?family=Shippori+Mincho+B1:wght@500;700;800&display=block"><style>body{margin:0;background:#131320}</style><canvas></canvas><script src=/m.js></script>'
    );
  });
  await new Promise(k => s.listen(0, '127.0.0.1', k));
  const b = await puppeteer.launch({executablePath: CHROME, headless: 'new', args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist']});
  const p = await b.newPage();
  await p.setViewport({width: w, height: h, deviceScaleFactor: d});
  p.on('pageerror', e => console.log('頁の誤り:', e.message));
  await kura(p);
  await p.goto(`http://127.0.0.1:${s.address().port}/`);
  await p.waitForFunction('window.yoi', {timeout: 60000});
  return {
    p,
    owari: async () => {
      await b.close();
      s.close();
    },
  };
}
export const kaku = (f, d) => writeFileSync(f, Buffer.from(d.split(',')[1], 'base64'));
