// よりしろ — 全体の進行。開幕で御霊をえらび、カメラ（または公式の背景）の中へ呼んで、遊んで、写しを残す
import * as THREE from 'three';
import {ato, ashiato} from './ashiato.js';
import {Ba} from './ba.js';
import {Mitama, yomu} from './mitama.js';
import {BAMEN, Engi} from './engi.js';
import {kumu} from './kumu.js';
import {Hi} from './hi.js';
import {Ji} from './ji.js';
import {SHIGUSA} from './kata.js';
import {KAO} from './kao.js';
import {Kamera} from './kamera.js';
import {Heya, HEYA, HEYA_BY, eYomu, KURA_BG} from './heya.js';
import {Oto} from './oto.js';
import {Mai} from './uta.js';
import {shashin, shashinSute, shiageru, kireru, Rokuga, kyouyu, hozon, kyouyuDekiru} from './utsushi.js';
import {watasu, arAru} from './watasu.js';
import {moji, fudaMoji} from './uwagaki.js';
import MEIBO0 from './data/meibo.json';
import {meiboNaosu, shitaku as karadaAri} from './karada.js';
import {yomuUgoki} from './jisaku.js';
import KOE from './data/koe.json';
import KAKEAI from './data/kakeai.json';
import UTA from './data/uta.json';

const HAN = '__BUILD__';
const $ = id => document.getElementById(id),
  clamp = (v, a, b) => (v > a ? (v < b ? v : b) : a); // 数でないもの（NaN）は a に寄る
// 文は、ことばの切れ目でだけ折る。| があればそこで、無ければ「ひらがなから、漢字・カナ・英数・かぎに替わる所」で（読点や句点のあとは、もとから折れる）。
// 切れ目には幅の無い空きを入れ、ほかでは折らない（.bun）。iPhone の Safari には、これを自動でする word-break:auto-phrase がまだ無い。
// 細かい span に割らないのは、読み上げがそのたびに途切れるため。
// ただし、かぎを含むひとかたまりは、折らない枠に入れる。Safari の keep-all は、開きかぎのすぐあとでも、閉じかぎと助詞（「許可」を）のあいだでも折り、
// つなぎの印（U+2060）も効かない（2026-12-26 に WebKit で一つずつ確かめた）
// 送りがなのあとに漢字が続くもの（置き方・落ち着く・使い手）は、ひとつのことばなので割らない
const HITOTSU = /(?:[一-龠々][きぎしちびみりけげせべめれ]|ひらき|はめ|ぬけ|持て|ひと|[飼唄使言]い)$/;
const kireme = s => {
    if (!s.includes('|'))
      s = s.replace(/(?:もう|[ぁ-ん])(?=[一-龠々ァ-ヴA-Za-z0-9「『（])/g, (k, i) => {
        const ato = i + k.length;
        return /^(もう|お|ご)$/.test(k) || (/[一-龠々]/.test(s[ato]) && HITOTSU.test(s.slice(0, ato))) ? k : k + '|';
      });
    return s.replaceAll('|', '\u200b');
  },
  nb = s => {
    const ko = [];
    for (const k of kireme(s).match(/[^\u200b ]*?(?:[\u200b ]+|[、。！？…・：／—]+(?![」』）、。！？…・：／—])|$)/g)) {
      const n = /[「『（」』）]/.test(k) ? k.search(/[\u200b ]*$/) : 0;
      if (n) ko.push(el('span', {class: 'kagi'}, k.slice(0, n)), '\u200b' + k.slice(n));
      else if (typeof ko.at(-1) === 'string') ko.push(ko.pop() + k);
      else ko.push(k);
    }
    return [el('span', {class: 'bun'}, ...ko)];
  };
const el = (tag, at = {}, ...ko) => {
  const e = document.createElement(tag);
  for (const k in at) {
    if (k === 'on') for (const n in at.on) e.addEventListener(n, at.on[n]);
    else if (k === 'html') e.innerHTML = at.html;
    else if (k.startsWith('aria-')) {
      if (at[k] != null) e.setAttribute(k, String(at[k]));
    } else if (at[k] === true) e.setAttribute(k, '');
    else if (at[k] !== false && at[k] != null) e.setAttribute(k, at[k]);
  }
  e.append(...ko.filter(k => k != null).flatMap(k => (tag === 'p' && typeof k === 'string' ? nb(k) : [k])));
  return e;
};
const oshi = (na, f, kata = 'omo', at = {}) => el('button', {class: 'oshi ' + kata, on: {click: f}, ...at}, el('span', {}, na));
const yurui = matchMedia('(prefers-reduced-motion: reduce)');
const yubi = matchMedia('(pointer: coarse)').matches || navigator.maxTouchPoints > 1;

// ── 覚え書き（端末の中だけ） ──
const OBOE = (() => {
  const yomu = () => {
      try {
        const o = JSON.parse(localStorage.getItem('yorishiro2') || '{}');
        return o && typeof o === 'object' ? o : {};
      } catch (e) {
        return {};
      }
    },
    d = yomu();
  return {
    get: (k, v) => d[k] ?? v,
    set: (k, v) => {
      d[k] = v;
      try {
        localStorage.setItem('yorishiro2', JSON.stringify({...yomu(), [k]: v})); // 別の窓でもひらいているとき、そちらで替えた設定を消さない
      } catch (e) {}
    },
  };
})();

// 名簿を一列に。i は顔の一覧の番号
const MEIBO = meiboNaosu(MEIBO0);
const WAKU = MEIBO.map(e => ({e, m: e.m, key: e.id, na: e.na}));
WAKU.forEach((w, i) => {
  w.i = i;
});
const WAKU_BY = Object.assign(Object.create(null), Object.fromEntries(WAKU.map(w => [w.key, w]))); // 親を持たせない（住所の # に constructor と書かれても、御霊と取りちがえない）
const wakuNo = k => WAKU_BY[String(k).replace(/\.1$/, '')]; // 前は、断とナルカに二つめの姿（dan.1）があった。住所や端末の覚えに残っている
const kaoE = w => {
  const i = el('i');
  i.style.backgroundPosition = `${((w.i % 7) / 6) * 100}% ${(Math.floor(w.i / 7) / 5) * 100}%`;
  return i;
};
const KYOU = (() => {
  const d = new Date(),
    n = Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 864e5);
  const h = MEIBO.filter(e => e.id !== 'shiori');
  return h[(n * 17 + 5) % h.length].id;
})();
const mijikai = s => {
  let o = '';
  for (const b of s.match(/[^。]+。?/g) || [s]) {
    if (o && (o + b).length > 50) break;
    o += b;
  }
  return o;
};

const ba = new Ba($('ba')),
  oto = new Oto(),
  kamera = new Kamera(ba),
  heya = new Heya(ba),
  mai = new Mai(oto),
  rokuga = new Rokuga();
oto.on = OBOE.get('oto', true);
const S = {
  tokoro: 'kaimaku',
  dan: 'iru',
  waku: null,
  nushi: null,
  hito: [],
  matsu: null,
  take: clamp(+OBOE.get('takeJibun', 0.2) || 0.2, 0.08, 0.8),
  heya: HEYA_BY[OBOE.get('heya')] ? OBOE.get('heya') : 'fuzukue',
  mato: null,
};
const TAKE_KAIMAKU = 0.2;
// 開幕での丈と横の位置。長い刀を横へ構える断だけ、題字に掛からないよう、すこし小さく右へ
const kaimakuTate = m => {
  const [k, x] = m.hito.id === 'dan' ? [0.93, 0.011] : [1, 0];
  m.setTake(TAKE_KAIMAKU * k);
  return x;
};

// ── 知らせ（画面の上の一行） ──
let tsugeIma = '',
  tsugeT = 0,
  tsugeOmoi = 0;
function tsuge(s, sec = 3.2, omoi = 1) {
  if (s === tsugeIma) {
    tsugeT = Math.max(tsugeT, sec);
    return;
  }
  if (tsugeIma && omoi < tsugeOmoi && tsugeT > 0) return;
  tsugeIma = s;
  tsugeT = sec;
  tsugeOmoi = omoi;
  $('tsuge').replaceChildren(...(s ? [el('span', {}, ...nb(s))] : []));
}
const tsugeKesu = s => {
  if (!s || tsugeIma === s) {
    tsugeIma = '';
    tsugeOmoi = 0;
    $('tsuge').replaceChildren();
  }
};

// ちいさな手ごたえ（Android は振動・iPhone は切り替え釦の感触を借りる）
const tegotae = (() => {
  let l = null;
  return () => {
    try {
      if (navigator.vibrate) {
        navigator.vibrate(9);
        return;
      }
      if (!l) {
        l = el('label', {'aria-hidden': 'true', style: 'display:none'}, el('input', {type: 'checkbox', switch: true, tabindex: '-1'}));
        document.body.append(l);
      }
      l.click();
    } catch (e) {}
  };
})();

// ── 御霊をつくる ──
async function tsukuru(w, {susumi, signal, take = S.take} = {}) {
  moji([700, w.e.serifu.join('')]); // 吹き出しと名札の書体も、いっしょに迎える
  fudaMoji([w.e.na]);
  const ugoki = karadaAri(w.e.id) ? yomuUgoki(w.e.id).catch(() => null) : null; // 自作の動き。3Dと並べて読み、届かなければ公式の動きのまま
  const g = await yomu(w.m.f, {susumi, signal, id: w.e.id});
  const m = new Mitama(w.e, w.m, g, {take});
  m.waku = w;
  m.koe = () => Math.max(oto.kuchi(m), m.utau ? oto.utaKuchi() : 0);
  m.kao.setMoto('S');
  m.himaShigusa = () => hima(m);
  m.hoka = () => S.hito.filter(h => h !== m);
  m.oshimai = () => {
    m.kao.set(m.kao.moto);
  };
  m.ne.visible = false;
  ba.hashiraGun.add(m.ne);
  if (ugoki && m.shitaku) ugoki.then(d => d && !m.saraba && m.tsukeru(d));
  await ba.junbi;
  const katazuke = await m.sonae(ba.r, ba.scene, ba.cam);
  if (signal && signal.aborted) {
    katazuke();
    m.suteru();
    throw new DOMException('aborted', 'AbortError');
  }
  ba.narashi(m.ne);
  katazuke();
  if (!tsukuru.sonae) {
    tsukuru.sonae = true;
    setTimeout(() => ba.sonae(), 2600);
  }
  return m;
}
function noku(m, sec = 1.1) {
  // 還す
  oto.damaru(m);
  ba.uwa.damaru(m);
  m.saraba = true;
  const i = S.hito.indexOf(m);
  if (i >= 0) S.hito.splice(i, 1);
  if (S.nushi === m) S.nushi = S.hito[S.hito.length - 1] || null;
  if (S.matsu === m) S.matsu = null;
  const sute = () => {
    S.kaeru.delete(m);
    ba.uwa.sutete(m);
    m.suteru();
  };
  if (!m.ne.visible || m.miesou <= 0) {
    sute();
    return;
  }
  S.kaeru.add(m);
  m.kieta = sute;
  m.kaeru(sec);
  ba.tsubu.maku(1, m.ne.position.x, 0, m.ne.position.z, m.take);
}
S.kaeru = new Set();

// ── 声と台詞 ──  n: 0=呼びかけ 1=触れたとき 2=机に立ったとき 3=撮るとき 4=なでられたとき
const KAGI_KOE = ['yobu', 'fure', 'tsukue', 'toru', 'nade'];
async function iu(m, n, {kao = true} = {}) {
  const s = m.hito.serifu[n],
    k = KOE[m.hito.id] && KOE[m.hito.id][KAGI_KOE[n]];
  if (!s) return 0;
  kakeaiYame();
  return hanashi(m, s, k && k.file, kao && m.hito.kao[n]);
}
// ひとこと話す。返すのは、話し終わるまでの長さ（秒）
async function hanashi(m, s, file, kao) {
  const ban = (m.iuBan = (m.iuBan || 0) + 1);
  m.damatte = 6;
  for (const h of S.hito) if (h !== m) damaraseru(h); // 話すのは一人ずつ
  let sec = 0,
    deta = false;
  const dasu = () => {
    if (deta || ban !== m.iuBan || m.saraba) return;
    deta = true;
    ba.uwa.iu(m, m.hito.na, s, Math.max(sec + 1, 1.7 + [...s].length * 0.105));
    if (!sec) $('yomiage').textContent = `${m.hito.na}「${s}」`; // 吹き出しは絵なので、声が出ないときは読み上げの口にも渡す
    if (kao) m.kao.set(kao, Math.max(sec + 0.5, 2.2));
  };
  const p = file && oto.on ? oto.koe(m, 'koe/' + file) : Promise.resolve(0);
  setTimeout(dasu, 650); // 声の支度が遅いときは、文字を先に出す
  sec = await p;
  dasu();
  m.damatte = Math.max(6, sec + 5);
  return Math.max(sec + 1, 1.7 + [...s].length * 0.105);
}

// 黙らせる。いま話している声だけでなく、これから話しはじめるところの一言もやめる（場が替わるとき・歌いだすとき）
function damaraseru(m, sugu) {
  m.iuBan = (m.iuBan || 0) + 1;
  oto.damaru(m);
  ba.uwa.damaru(m, sugu);
}

// ── 掛け合い ──  縁のある二人がそろっているとき、互いを見て、順にひとことずつ
const matsu = ms => new Promise(ok => setTimeout(ok, ms)),
  kakeaiMita = {};
const tsukueNoUe = () => S.tokoro === 'kamera' || S.heya === 'fuzukue'; // 机の話は、机の上にいるときだけ
function kakeaiYame() {
  kakeai.ban = (kakeai.ban || 0) + 1;
}
function kakeai(m) {
  if (mai.mai || engi.ima || S.tokoro === 'kaimaku' || S.dan !== 'iru') return false;
  const aite = k => S.hito.find(h => h !== m && h.hito.id === k.kumi.find(i => i !== m.hito.id) && h.arawaT < 0 && h.miesou === 1 && !h.tsumande);
  let k = null;
  for (const x of KAKEAI)
    if (x.kumi.includes(m.hito.id) && aite(x) && (!x.tsukue || tsukueNoUe()) && (!k || (kakeaiMita[x.id] || 0) < (kakeaiMita[k.id] || 0))) k = x;
  if (!k) return false;
  kakeaiMita[k.id] = (kakeaiMita[k.id] || 0) + 1;
  kakeai.t = performance.now();
  kawasu(k, m, aite(k));
  return true;
}
// いま居る御霊のうち、w と掛け合いのある相手
const enAru = w =>
  S.hito.filter(h => h.hito !== w.e && KAKEAI.some(k => k.kumi.includes(h.hito.id) && k.kumi.includes(w.e.id) && (!k.tsukue || tsukueNoUe())));
const EN =
  '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#F0CE7E" stroke-width="2.6" stroke-linejoin="round"><path d="M3.500 5h17v11.500h-9L7 20.500v-4H3.500Z"/></svg>';
async function kawasu(k, m, o) {
  moji([700, k.gyou.map(g => g.s).join('')]);
  kakeaiYame();
  const ban = kakeai.ban;
  m.damatte = o.damatte = 9;
  for (let i = 0; i < 14 && (m.saki || o.saki); i++) await matsu(120); // 並びなおして歩いている途中なら、着いてから
  if (ban !== kakeai.ban || m.saraba || o.saraba) return;
  for (const g of k.gyou) {
    const p = g.dare === m.hito.id ? m : o,
      q = p === m ? o : m;
    for (const [a, b] of [
      [p, q],
      [q, p],
    ]) {
      a.miruSaki = b;
      a.miruT = 12;
      a.damatte = 9;
    }
    const sec = await hanashi(p, g.s, g.file, g.kao);
    if (ban !== kakeai.ban) break;
    await matsu(Math.max(1100, sec * 1000 - 750)); // 話し終わって、ひと息おいてから、返す
    if (ban !== kakeai.ban || p.saraba || q.saraba || !S.hito.includes(p) || !S.hito.includes(q) || mai.mai) break;
  }
  for (const h of [m, o]) if (h.miruSaki) h.miruT = Math.min(h.miruT, 0.7);
}

// 触れたときのこたえ。声と動きを一回おきに返す
const TE = {wave: 'te', bow: 'rei', spell: 'in', nod: 'unazuku', look: 'koshi'};
function kotae(m) {
  const n = (m.kazu = (m.kazu || 0) + 1);
  ba.tsubu.maku(2, m.ne.position.x, 0, m.ne.position.z, m.take);
  oto.narasu('fureru');
  tegotae();
  if (mai.mai) {
    m.kasaneru('haneru');
    m.kao.set('H', 1.6);
    return;
  }
  if (m.shigusaId && m.shigusaId === m.erandaTe) {
    // しぐさの板でえらんでもらった姿は、くずさない（座ったまま話しているところを、写せるように）
    if (n % 3 !== 2 || !kakeai(m)) iu(m, [1, 0, 3][(n - 1) % 3]);
    m.kashige = (n % 2 ? 1 : -1) * 0.12;
    return;
  }
  if (m.shigusaId && !m.once) m.tatsu(0.25);
  const te = TE[m.hito.te] || 'te';
  switch ((n - 1) % 6) {
    case 0:
      iu(m, 1);
      m.kashige = (Math.random() < 0.5 ? 1 : -1) * 0.12;
      break;
    case 1:
      m.shigusa(te);
      m.kao.set(m.hito.kao[0], 2.6);
      if (te === 'koshi') yasumu(m, 2.6);
      break;
    case 2:
      if (kakeai(m)) break;
      iu(m, 0);
      if (m.dekiru('kyoshu')) {
        m.shigusa('kyoshu');
        yasumu(m, 2.2);
      }
      break;
    case 3:
      m.shigusa('haneru');
      m.kao.set('R', 0.7);
      setTimeout(() => !m.saraba && m.kao.set('H', 1.4), 720);
      break;
    case 4:
      iu(m, 3);
      break;
    case 5:
      m.shigusa('mawaru');
      m.kao.set(m.hito.kao[2], 2);
      break;
  }
}
const yasumu = (m, sec) => {
  const id = m.shigusaId;
  clearTimeout(m.yasumi);
  m.yasumi = setTimeout(() => {
    if (!m.saraba && m.shigusaId === id) m.tatsu(0.35);
  }, sec * 1000);
};
function hima(m) {
  // 手持ちぶさたのときの小さな動き
  if (mai.mai || engi.ima || m.tsumande) return;
  const h = S.hito.filter(x => x !== m),
    r = Math.random();
  if (h.length && r < 0.3 && performance.now() - (kakeai.t || 0) > 45000 && !oto.shabetteru && kakeai(m)) return;
  if (h.length && r < 0.5) {
    const a = h[Math.floor(Math.random() * h.length)];
    for (const [p, q] of [
      [m, a],
      [a, m],
    ]) {
      p.miruSaki = q;
      p.miruT = 2.6;
    }
    if (r < 0.25) {
      m.shigusa('unazuku');
      setTimeout(() => !a.saraba && !a.shigusaId && a.shigusa('unazuku'), 900);
    } else m.kao.set('H', 2);
    return;
  }
  if (r < 0.62) {
    m.kashige = (Math.random() < 0.5 ? 1 : -1) * 0.16;
    m.kao.set(m.hito.kao[1], 2.2);
  } else if (r < 0.8) m.shigusa('unazuku');
  else {
    m.shigusa(TE[m.hito.te] || 'te');
    if (m.shigusaId === 'koshi') yasumu(m, 3);
  }
}

// ── 開幕 ──
let eranda = null;
function kaimakuE(w) {
  const e = w.e;
  $('kKyou').textContent = e.id === KYOU ? '今日の御霊' : '';
  $('kNa').textContent = e.na;
  const tsui = t => el('span', {class: 'nb'}, t); // 里と行は、途中で行を替えない
  $('kYomi').replaceChildren(e.yomi, '　', tsui(e.sato + (e.gyou ? '・' + e.gyou : '')));
  $('kCopy').replaceChildren(...nb(mijikai(e.copy)));
  for (const id of ['kRetsu', 'oRetsu'])
    for (const b of $(id).children) {
      const on = b.dataset.key === w.key;
      b.setAttribute('aria-selected', on);
      if (on) yoseru($(id), b);
    }
  kaimakuOki(); // 札の行数が人によって替わる。足もとが名前に掛からないように
}
function yoseru(r, b) {
  if (!r.clientWidth) return; // 隠れている列は送れない。出したときに retsuYose が寄せる
  const R = r.getBoundingClientRect(),
    B = b.getBoundingClientRect();
  // 電話では横に、広い画面では縦に続く。どちらでも、選んだ顔を真ん中へ
  r.scrollTo({
    left: r.scrollLeft + B.left - R.left - (R.width - B.width) / 2,
    top: r.scrollTop + B.top - R.top - (R.height - B.height) / 2,
    behavior: r.dataset.yoi && !yurui.matches ? 'smooth' : 'auto',
  });
  r.dataset.yoi = 1;
  tsuzuki(r);
}
// 縦に続くとき、まだ先がある側をぼかす
function tsuzuki(r) {
  r.classList.toggle('ueni', r.scrollTop > 4);
  r.classList.toggle('shitani', r.scrollTop + r.clientHeight < r.scrollHeight - 6);
}
// 列を出したところで、選んでいる顔を真ん中へ（動きはつけない）
function retsuYose() {
  for (const id of ['kRetsu', 'oRetsu']) {
    const r = $(id),
      b = r.querySelector('[aria-selected=true]');
    delete r.dataset.yoi;
    if (b) yoseru(r, b);
  }
}
function retsu(id) {
  $(id).addEventListener('scroll', e => tsuzuki(e.currentTarget), {passive: true});
  $(id).replaceChildren(
    ...WAKU.map(w =>
      el(
        'button',
        {
          class: 'kao',
          role: 'option',
          'aria-selected': 'false',
          'aria-label': w.na,
          title: w.na,
          'data-key': w.key,
          'data-oto': 'erabu',
          on: {click: () => erabu(w, true)},
        },
        kaoE(w)
      )
    )
  );
}

// 迎えに行っている途中の知らせ（割合だけ書き替える）
function tsugeSusumi(w, v) {
  tsugeIma = '';
  tsuge(`${w.e.na}を迎えに行っています…${v > 0.02 ? ` ${Math.round(v * 100)}%` : ''}`, 20, 2);
}
// 迎えに行けなかったとき。場に誰もいなければ、その場でやり直せる札を出す。
// nai: 素材蔵に姿そのものが無い（公式が新しい3Dに差し替えた）。やり直しても届かないので、電波のせいにしない
function mukaeDame(w, {nai = false} = {}) {
  tsugeKesu();
  if (S.hito.length || !$('utsushi').hidden) {
    tsuge(
      nai
        ? `${w.e.na}の姿が、|素材蔵に見つかりませんでした。|ほかの御霊をえらんでください`
        : '御霊を迎えに行けませんでした。|電波のよい所で、|もう一度えらんでください',
      6,
      3
    );
    return;
  }
  if (nai) {
    fumi(
      midashi('姿が見つかりませんでした'),
      el('p', {}, `公式の素材蔵に、${w.e.na}の3Dが見当たりません。新しい姿に替わったのかもしれません。ほかの御霊なら呼べます。`),
      oshi('ほかの御霊をえらぶ', () => {
        fumiTojiru();
        if (S.tokoro === 'heya' || (S.tokoro === 'kamera' && !$('oRetsu').offsetHeight)) itaHiraku('itaM'); // 電話を横にしていると、机で呼ぶときの顔の列が無い
      })
    );
    return;
  }
  fumi(
    midashi('迎えに行けませんでした'),
    el('p', {}, '電波が届いていないようです。よい所で、もう一度どうぞ。'),
    oshi('もう一度迎えに行く', () => {
      fumiTojiru();
      erabu(w);
    })
  );
}

// えらぶ。開幕ではその場で入れ替わり、置く前なら札の名が替わる
async function erabu(w, sawatta) {
  if (S.tokoro === 'kamera' && (iruka(w) || mukaeNaka.has(w.key))) {
    tsuge(`${w.na}は、|${iruka(w) ? 'もう来ています' : 'いま迎えに行っています'}`, 2.6, 2); // 「替わる」で頼んだ一人が、まだ着いていないこともある
    return;
  }
  if (S.waku === w && (S.hito[0] || S.matsu || eranda)) {
    if (sawatta && S.tokoro === 'kaimaku' && S.hito[0]) kotae(S.hito[0]);
    return;
  }
  if (S.waku) kotozuke.delete(S.waku.e); // 前にえらんでいた相手への、歌の言づても終わり
  S.yobiMachi = false; // 「ここに呼ぶ」を先に押していても、それは前の相手のこと。別の御霊を、置き場所も決めないうちに立たせない
  S.waku = w;
  OBOE.set('saigo', w.key);
  kaimakuE(w);
  if (eranda) eranda.abort();
  const ac = (eranda = new AbortController());
  const doko = S.tokoro;
  if (doko === 'kaimaku') for (const m of [...S.hito]) noku(m, 0.45);
  else if (S.matsu) noku(S.matsu);
  if (doko === 'kamera') ba.fuda.kaku(w.e.na);
  sakidoriKoe(w.e);
  const mi = [$('kMichi'), $('oMichi')],
    susumi = v => {
      if (eranda !== ac) return;
      for (const i of mi) {
        i.style.opacity = 1;
        i.style.width = v * 100 + '%';
      }
      if (S.tokoro === 'heya') tsugeSusumi(w, v);
    };
  susumi(0.04);
  try {
    const m = await tsukuru(w, {signal: ac.signal, susumi, take: doko === 'kaimaku' ? TAKE_KAIMAKU : S.take});
    if (eranda !== ac) {
      m.suteru();
      return;
    }
    eranda = null;
    for (const i of mi) {
      i.style.width = '100%';
      i.style.opacity = 0;
    }
    setTimeout(() => {
      if (!eranda) for (const i of mi) i.style.width = 0;
    }, 450);
    if (S.tokoro === 'kaimaku') {
      const x = kaimakuTate(m);
      S.hito.push(m);
      S.nushi = m;
      tatasu(m, x, 0, 0, {oto: sawatta, sec: 1.35});
      if (sawatta) setTimeout(() => !m.saraba && S.tokoro === 'kaimaku' && iu(m, 0), 950);
    } else if (S.tokoro === 'heya') {
      tsugeKesu(); // 迎えに行っているあいだに、部屋へ移っていたとき
      if (S.hito.length >= 3 || S.hito.some(h => h.waku === w)) m.suteru();
      else heyaTatsu(m);
    } else {
      S.matsu = m;
      m.ne.visible = false;
      if (S.yobiMachi) {
        S.yobiMachi = false;
        yobu();
      }
    }
    okuKoushin();
  } catch (e) {
    if (e.name === 'AbortError') return;
    if (eranda === ac) {
      eranda = null;
      S.waku = null;
      S.yobiMachi = false;
      for (const i of mi) i.style.opacity = 0;
      okuKoushin();
      mukaeDame(w, e);
    }
  }
}
function erandaYame() {
  if (!eranda) return;
  eranda.abort();
  eranda = null;
  for (const k of ['kMichi', 'oMichi']) $(k).style.opacity = 0;
}
const sakidoriKoe = e => {
  const k = KOE[e.id];
  if (k) for (const n of KAGI_KOE) if (k[n]) oto.sakidori('koe/' + k[n].file);
};

// 立たせる
function tatasu(m, x, z, muki, {oto: on = true, sec = 1.7} = {}) {
  if (m.saki) m.tatsu(0); // 前の場で歩いている途中だったら、その行き先は忘れる
  m.ne.position.set(x, 0, z);
  m.muki = muki;
  m.ne.rotation.y = muki;
  m.jidou = true;
  m.arawareru(yurui.matches ? 0.5 : sec);
  ba.tsubu.maku(0, x, 0, z, m.take);
  if (on) oto.narasu('arawareru');
  akariAwase();
}
function akariAwase() {
  const h = S.hito;
  if (!h.length) return;
  let x = 0,
    z = 0,
    t = 0;
  for (const m of h) {
    x += m.ne.position.x;
    z += m.ne.position.z;
    t = Math.max(t, m.take);
  }
  x /= h.length;
  z /= h.length;
  let r = t * 1.75;
  for (const m of h) r = Math.max(r, Math.hypot(m.ne.position.x - x, m.ne.position.z - z) + m.take * 1.5);
  const muki = S.tokoro === 'kamera' ? S.akariMuki || 0 : ((S.tokoro === 'heya' ? HEYA_BY[S.heya].kg : -27) * Math.PI) / 180 + 0.46;
  ba.sasu(x, z, t, muki);
  ba.kageHiro(r);
}

// ── 場へ ──
function gamen(t) {
  S.tokoro = t;
  const k = t === 'kaimaku';
  $('kaimaku').classList.toggle('kie', !k);
  clearTimeout(gamen.t);
  if (k) $('kaimaku').hidden = false;
  else
    gamen.t = setTimeout(() => {
      $('kaimaku').hidden = true;
    }, 380);
  $('modoru').hidden = k;
  $('dougu').hidden = k;
  itaTojiru();
  shitaku();
}
function shitaku() {
  const o = S.dan === 'oku';
  $('okuG').hidden = !o;
  $('iruG').hidden = o || S.tokoro === 'kaimaku';
  $('oRetsu').hidden = $('erabuB').hidden = !!S.okinaosu;
  $('yame').hidden = !S.hito.length && !S.okinaosu;
  for (const b of $('oRetsu').children) {
    const iru = S.hito.some(h => h.waku.key === b.dataset.key),
      ten = b.querySelector('.iru');
    b.setAttribute('aria-disabled', iru);
    if (iru && !ten) b.append(el('b', {class: 'iru', title: 'いまここにいます'}));
    else if (!iru && ten) ten.remove();
  }
  matoUpdate.mae = null;
  if (!o) {
    S.mato = null;
    ba.fuda.shimau();
  }
  retsuYose();
  okuKoushin();
}
function okuKoushin() {
  if (S.dan !== 'oku') return;
  const y = !!S.matsu,
    t = !!S.mato;
  const nashi = !y && !eranda && !S.okinaosu; // まだだれもえらんでいない
  $('yobu').disabled = !(t && (y || eranda));
  $('yobu').firstChild.textContent = S.okinaosu ? 'ここに移す' : nashi ? '御霊をえらぶ' : 'ここに呼ぶ';
  $('yobu').classList.toggle('nashi', nashi);
  $('erabuB').firstChild.textContent = nashi ? '御霊をえらぶ' : '替える'; // 電話を横にして、顔の列が出ていないとき
}

async function kameraHe() {
  if (kamera.aita || kameraHe.ima) return;
  const ima = (kameraHe.ima = {}),
    b = $('hiraku');
  oto.okosu();
  b.disabled = true;
  b.firstChild.textContent = 'カメラを待っています…';
  try {
    const y = await Kamera.yurushi();
    if (kameraHe.ima !== ima) return;
    S.kotowari = y === 'dame';
    // 見切ったあとで許しが届いたとき。まだはじめの画面にいるときだけ使う（遊んでいる最中の画面を奪わない）
    kamera.okure = st => {
      if (S.tokoro !== 'kaimaku' || heyaHe.ima) return false;
      kamera.tsunagu(st).then(ok => {
        if (ok !== true) return;
        if (S.tokoro !== 'kaimaku' || heyaHe.ima) {
          kamera.tojiru('modoru');
          return;
        }
        fumiTojiru();
        kameraNi();
      });
      return true;
    };
    const r = await kamera.hiraku();
    if (kameraHe.ima !== ima) return;
    if (r === 'ok') {
      kameraNi();
      if (S.kotowari && !kotowareta.zumi) kotowareta();
    } else if (r !== 'yame') komatta(r);
  } finally {
    if (kameraHe.ima === ima) kameraYame();
  }
}
// カメラを待つのをやめる（返事がまだでも、あとから届いた許しは使わない）
function kameraYame() {
  kameraHe.ima = null;
  const b = $('hiraku');
  b.disabled = false;
  b.firstChild.textContent = 'カメラをひらく';
}
function kameraNi() {
  heyaKaeYame();
  mukaeYame();
  utaOwari(false);
  if (rokuA) rokuToji();
  oto.narasu('hiraku');
  ba.shiku('utsuru');
  ba.cam.clearViewOffset();
  const m = S.hito[0];
  for (const x of [...S.hito]) if (x !== m) noku(x);
  if (m) {
    S.hito.length = 0;
    S.matsu = m;
    m.ne.visible = false;
    m.setTake(S.take);
    damaraseru(m, true);
  }
  S.dan = 'oku';
  S.okinaosu = false;
  gamen('kamera');
  if (S.waku) ba.fuda.kaku(S.waku.e.na);
  S.hajimeT = performance.now();
  if (!S.waku) erabu(WAKU_BY[KYOU]);
}
// カメラを使わずに会う
async function heyaHe() {
  if (heyaHe.ima) return;
  heyaHe.ima = true;
  heyaKaeYame();
  if (kameraHe.ima || kamera.aita) {
    kameraYame();
    kamera.tojiru('modoru');
  }
  S.yobiMachi = false;
  oto.okosu();
  oto.narasu('hiraku');
  const doko = S.tokoro;
  let h = HEYA_BY[S.heya] || HEYA[0];
  // 背景が届くまでは、いまの画面のまま待つ。9秒で見切って、絵の要らない宵の間へ
  const shirase = setTimeout(() => tsuge(`${h.na}の支度をしています…`, 20, 2), 350);
  try {
    await Promise.race([eYomu(h), new Promise((_, ng) => setTimeout(ng, 9000))]);
  } catch (e) {
    h = HEYA_BY.yoi;
  }
  clearTimeout(shirase);
  heyaHe.ima = false;
  tsugeKesu();
  if (S.tokoro !== doko) return;
  if (h.id !== (S.heya in HEYA_BY ? S.heya : HEYA[0].id)) tsuge('背景を迎えられなかったので、|宵の間にお通しします', 4, 2);
  S.heya = h.id;
  mukaeYame(); // 前の場で頼んだ「替わる」「いっしょに」が、部屋まで追ってこないように
  utaMachiYame();
  const m = S.hito.includes(S.nushi) ? S.nushi : S.hito[0] || S.matsu;
  for (const x of [...S.hito, S.matsu]) if (x && x !== m) noku(x);
  S.hito.length = 0;
  S.matsu = null;
  if (m) {
    m.ne.visible = false;
    damaraseru(m, true);
  }
  await heya.iru(h);
  S.dan = 'iru';
  S.okinaosu = false;
  gamen('heya');
  heya.update(0, ba.cam, true);
  heyaSugu();
  if (m) heyaTatsu(m);
  else if (eranda) tsugeSusumi(S.waku, 0);
  else {
    const w = S.waku || wakuNo(OBOE.get('saigo')) || WAKU_BY[KYOU];
    S.waku = null;
    erabu(w);
  }
}
// 部屋に立たせて、あいさつ
function heyaTatsu(m) {
  S.hito.push(m);
  S.nushi = m;
  if (S.hito.length > 1)
    narabe(m); // 着くまでのあいだに、別の御霊が先に来ていた
  else {
    m.setTake(heyaTake([m]));
    tatasu(m, 0, 0, heyaMuki(0));
  }
  aisatsu(m);
}
const heyaMuki = x => Math.atan2(ba.cam.position.x - x, ba.cam.position.z || 1) * 0.8;
// 歌の板の「◯◯を呼ぶ」から呼んだときは、来たらあいさつの代わりに、その歌を歌いはじめる。
// 板をひらいているあいだは yobuUta、呼ぶと決めたら、相手ごとに言づてる（迎えの途中で別の御霊が先に着いても、板をひらき直しても、消えないように）
let yobuUta = null; // {e: 御霊, u: 歌}
const kotozuke = new Map(); // 御霊 → 歌
function kotozukeru(w) {
  if (yobuUta && yobuUta.e === w.e) utaTanomu(w.e, yobuUta.u);
  else kotozuke.delete(w.e);
  yobuUta = null;
}
// 歌の頼みは、いちばん新しい一つだけを残す（先に着いた人の古い頼みが勝ったり、歌い終わったあとで、前の頼みが動きだしたりしないように）
function utaTanomu(e, u) {
  utaMachiYame();
  kotozuke.set(e, u);
}
function aisatsu(m) {
  m.utaMachi = kotozuke.get(m.hito) || null;
  kotozuke.delete(m.hito);
  m.deta = () => {
    m.deta = null;
    m.kao.set('S');
    if (m.saraba) return;
    if (m.utaMachi && !mai.mai) return; // 歌いだすのは utaMachiMiru
    m.utaMachi = null;
    if (kakeai(m)) {
      m.sasoi = 20;
      return;
    }
    iu(m, tsukueNoUe() ? 2 : 0).then(sec => {
      m.sasoi = sec + 9;
      setTimeout(() => !m.saraba && tebiki(), Math.min(sec * 600, 2200));
    });
  };
}

// 札の所へ呼ぶ
function yobu() {
  if (S.dan !== 'oku' || !S.mato) return;
  if (!S.matsu) {
    if (eranda) {
      S.yobiMachi = true;
      $('yobu').disabled = true;
      $('yobu').firstChild.textContent = '迎えに行っています…';
    }
    return;
  }
  if (iruka(S.matsu.waku)) {
    oriru(); // 札を合わせているあいだに、同じ御霊が来ていた。二人にはしない
    return;
  }
  const m = S.matsu,
    {x, z, muki} = S.mato,
    uta = S.okinaosu;
  // 電話を横にすると、縦の画角が狭い。はじめのひとりは、頭まで画面に入る丈で呼ぶ（大きさを自分で決めてあれば、そのまま）
  if (ba.w > ba.h && !S.hito.length && !uta && !OBOE.get('takeJibun', 0)) {
    const ue = t => _v.set(x, t, z).project(ba.cam).y;
    let t = S.take;
    for (let i = 0; i < 3; i++) t *= clamp((0.8 - ue(0)) / (ue(t * m.teppenHi) - ue(0)), 0.4, 1);
    takeSet(m, Math.max(t, 0.1));
  }
  S.matsu = null;
  S.dan = 'iru';
  S.nushi = m;
  S.hito.push(m);
  m.ne.position.set(x, 0, z);
  m.muki = muki;
  S.akariMuki = muki;
  kamera.kaname(ba.cam, x, z);
  oto.narasu('fuda');
  tegotae();
  ba.fuda.hodokeru();
  setTimeout(
    () => {
      if (m.saraba || S.tokoro !== 'kamera' || !S.hito.includes(m)) return; // 待つあいだに、はじめの画面へ戻ったか、また置き直している
      tatasu(m, m.ne.position.x, m.ne.position.z, m.muki); // 待つあいだに持ち替えて、礎の原点が替わっていることがある（hikkoshi）
      if (!uta) aisatsu(m);
    },
    yurui.matches ? 0 : 360
  );
  S.okinaosu = false;
  const f = ba.fuda.shimau;
  ba.fuda.shimau = () => {};
  shitaku();
  ba.fuda.shimau = f;
  tsugeKesu();
}
// 置くのをやめて、もういる御霊のところへ戻る。置き直しの途中なら、もとの所に立ちなおす
function oriru() {
  if (S.dan !== 'oku' || (!S.hito.length && !S.okinaosu)) return;
  const m = S.matsu;
  S.matsu = null;
  S.yobiMachi = false;
  erandaYame();
  if (m && S.okinaosu) {
    S.hito.push(m);
    S.nushi = m;
    tatasu(m, m.ne.position.x, m.ne.position.z, m.muki, {sec: 0.7});
  } else if (m) noku(m);
  S.okinaosu = false;
  S.dan = 'iru';
  if (S.waku) kotozuke.delete(S.waku.e);
  S.waku = S.nushi.waku;
  shitaku();
  tsugeKesu();
}
function modoru() {
  utaOwari(false);
  if (rokuA) rokuToji();
  itaTojiru();
  if (S.matsu) noku(S.matsu);
  kamera.tojiru('modoru');
  S.hanashita = null;
  S.yobiMachi = false;
  mukaeYame();
  utaMachiYame();
  heyaKaeYame();
  S.utaRoku = false; // 「はじめから終わりまで録る」は、この場かぎり。次に来たときに、いきなり録りはじめない
  const n = S.nushi;
  if (n) erandaYame(); // もう一人いる。途中の一人は、迎えに行くのをやめる
  for (const m of [...S.hito]) if (m !== n) noku(m);
  ba.fuda.shimau();
  ba.cam.clearViewOffset();
  S.dan = 'iru';
  S.okinaosu = false;
  tsugeKesu();
  ba.shiku('yoi');
  heya.ima = HEYA_BY.yoi;
  heya.aspE = 0;
  heya.yori = heya.yoriTo = 1;
  ba.terasuYoi(1);
  gamen('kaimaku');
  kaimakuOki(); // よそにいるあいだに持ち替えていたら、立つ所も替わっている
  if (n) {
    S.waku = n.waku;
    kakeaiYame();
    damaraseru(n, true);
    n.deta = null; // 立ちきる前に戻った。前の場のあいさつはしない
    n.sasoi = 0;
    const x = kaimakuTate(n);
    n.tatsu(0);
    n.ne.position.set(x, 0, 0);
    n.muki = 0;
    n.mukiTo = null;
    n.miru = true;
    if (!n.ne.visible) tatasu(n, x, 0, 0, {oto: false, sec: 0.7}); // 呼んだ直後で、まだ立っていなかった
    kaimakuE(n.waku);
    akariAwase();
  } else if (S.waku && !eranda) {
    const w = S.waku;
    S.waku = null;
    erabu(w);
  }
}

// ── 手引き（はじめの一度だけ） ──
// [覚え書きの鍵, 机で, 背景の中で]
const TEBIKI = [
  ['fureta', '触れてみてください。|こたえてくれます'],
  ['utsushita', '「写真」で一枚。|「動画」は、押すと録りはじめ、|もう一度押すと止まります'],
  ['aruita', '画面の中の机に触れると、|そこまで歩きます', '足もとの床に触れると、|そこまで歩きます'],
  ['tsumanda', '体をつまむと動かせます。|二本指で大きさと向き', '体をつまむと動かせます。|二本指で寄れます'],
];
function tebiki() {
  if (S.tokoro === 'kaimaku' || S.dan !== 'iru' || mai.mai || engi.ima || !$('utsushi').hidden) return;
  const t = TEBIKI.find(([k]) => !OBOE.get(k));
  if (t) tsuge((S.tokoro === 'heya' && t[2]) || t[1], 7, 1);
}
const oboeta = k => {
  if (!OBOE.get(k)) {
    OBOE.set(k, 1);
    tsugeKesu();
    setTimeout(tebiki, 1800);
  }
};

// 言づてられた歌を始める。撮ったものを見ている・録っている・仕上げている・札が出ているあいだは待つ
// （歌ごと録ることにしていると、始まったとたんに、まだ残していない写真や動画を押しのけてしまう）
function utaMachiMiru() {
  const m = S.hito.find(m => m.utaMachi && !m.deta && !m.saraba);
  if (!m || S.dan !== 'iru' || utau.machi || rokuA || rokuga.shiageA || !$('utsushi').hidden || !$('fumi').hidden) return;
  if (ba.ochita || (S.tokoro === 'kamera' && !kamera.aita)) return;
  const u = m.utaMachi;
  for (const h of S.hito) h.utaMachi = null;
  if (!mai.mai) utau(u);
}
// 場が終わる・裏へ回る・カメラを切られる。まだ歌いはじめていない約束も、いっしょに終わる
function utaMachiYame() {
  kotozuke.clear();
  for (const m of S.hito) m.utaMachi = null;
  if (S.matsu) S.matsu.utaMachi = null;
}

// ── 指 ──
const yubiN = new Map(),
  ndc = new THREE.Vector2(),
  sen = new THREE.Raycaster(),
  men = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0),
  _v = new THREE.Vector3(),
  _w = new THREE.Vector3();
const senHiku = (x, y, cam = ba.cam) => {
  ndc.set((x / ba.w) * 2 - 1, -(y / ba.h) * 2 + 1);
  sen.setFromCamera(ndc, cam);
  return sen.ray;
};
const yukaTen = (x, y, out = _w, cam) => {
  const r = senHiku(x, y, cam);
  if (r.direction.y > -0.03) return null;
  return r.intersectPlane(men, out) && r.origin.distanceTo(out) < 6 ? out : null;
};
function daredaro(x, y) {
  if (engi.ima) return null; // 演じているあいだは、触れても崩さない
  const r = senHiku(x, y);
  let best = null,
    bd = 1e9;
  for (const m of S.hito) {
    if (m.miesou < 0.6) continue;
    m.atamaPos(_v);
    const d = ba.cam.position.distanceTo(_v),
      a = m.ataru(r, ((d * Math.tan((ba.cam.fov * Math.PI) / 360) * 2) / ba.h) * 14);
    if (a && d < bd) {
      best = {m, a};
      bd = d;
    }
  }
  return best;
}
const _n = new THREE.Vector3(),
  naka = () => {
    _n.set(0, 0, 0);
    for (const m of S.hito) _n.add(m.ne.position);
    return _n.divideScalar(S.hito.length || 1);
  };
// 体が画面の端から出ない、横の位置の幅 [左, 右]（同じ奥行きなら、横の位置と画面の x は比例する）。han は体の半分の幅（背丈の何倍か）
const hashiMade = (take, z, cam, han = 0.3) => {
  const px = x => _v.set(x, take * 0.5, z).project(cam).x * 0.5 + 0.5,
    a = px(0),
    b = (px(take) - a) / take,
    migi = S.tokoro === 'kaimaku' ? KAI.migi / ba.w : 1;
  return b > 0 ? [(0.02 - a) / b + take * han, (migi - 0.02 - a) / b - take * han] : [-1e9, 1e9];
};
const semai = (m, x, z, cam = motoCam()) => {
  if (S.tokoro === 'kamera') return [x, z];
  const r = HEYA_BY[S.tokoro === 'heya' ? S.heya : 'yoi'].hiro * m.take,
    d = Math.hypot(x, z);
  if (d > r) {
    x *= r / d;
    z *= r / d;
  }
  const [lo, hi] = hashiMade(m.take, z, cam);
  return [lo < hi ? clamp(x, lo, hi) : (lo + hi) / 2, z];
};
let komaN = 0;
// 立てる幅は、寄らない・板も閉じた画面で測る。寄せた画面で測ると、体だけで幅がいっぱいになって、つまんでも動かせない。寄せているあいだはカメラが追うので、これで足りる
const motoCam = () => {
  if (S.tokoro !== 'heya') return ba.cam;
  if (motoCam.koma !== komaN) {
    motoCam.koma = komaN;
    motoCam.c = heya.saki();
  }
  return motoCam.c;
};
// もういる御霊にめり込まない所まで、脇へよける。mae は今の位置（真上をねらったとき、左右にばたつかないように）
function yokeru(x, z, take, m, mae) {
  for (let i = 0; i < 4; i++)
    for (const h of S.hito) {
      if (h === m) continue;
      const p = h.ne.position,
        r = (h.take + take) * 0.34;
      let dx = x - p.x,
        dz = z - p.z;
      if (dx * dx + dz * dz >= r * r) continue;
      if (mae) {
        dx += (mae.x - p.x) * 0.5;
        dz += (mae.z - p.z) * 0.5;
      }
      if (Math.hypot(dx, dz) < r * 0.02) {
        const c = ba.cam.matrixWorld.elements;
        dx = c[0];
        dz = c[2];
      }
      const d = Math.hypot(dx, dz) || 1;
      x = p.x + (dx / d) * r;
      z = p.z + (dz / d) * r;
    }
  return [x, z];
}
// 行き先。場からも画面からもはみ出さず、もういる御霊にも重ならない、いちばん近い所。どこにも無ければ null（動かさない）
// 脇へよけるだけだと、画面の端では外へ押し出されてしまう。よけた先が使えないときは、仲間のまわりをぐるりと見て空きを探す
function ikisaki(m, x, z, mae) {
  const hoka = S.hito.filter(h => h !== m).map(h => ({x: h.ne.position.x, z: h.ne.position.z, r: (h.take + m.take) * 0.34})),
    aku = p => hoka.every(h => Math.hypot(p[0] - h.x, p[1] - h.z) > h.r * 0.98);
  let p = semai(m, x, z);
  if (aku(p)) return p;
  p = semai(m, ...yokeru(p[0], p[1], m.take, m, mae));
  if (aku(p)) return p;
  let yoi = null,
    toku = 1e9;
  for (const h of hoka)
    for (let i = 0; i < 60; i++) {
      const a = (i / 30) * Math.PI,
        q = semai(m, h.x + Math.cos(a) * h.r, h.z + Math.sin(a) * h.r);
      if (!aku(q)) continue;
      let d = Math.hypot(q[0] - x, q[1] - z) + (mae ? Math.hypot(q[0] - mae.x, q[1] - mae.z) * 0.4 : 0);
      for (const o of hoka) d += Math.max(0, m.take * 0.5 - Math.abs(q[0] - o.x)); // 前やうしろに重なって立つ所は、あとまわし
      if (d < toku) {
        toku = d;
        yoi = q;
      }
    }
  return yoi;
}
// 並ぶ途中で触れられると、身ぶりでこたえるために足を止める。仲間に掛かったままなら、みんなの手があいたところで、となりまで歩く
let yoketa = 0;
function kasanariMiru() {
  if (S.tokoro !== 'heya' || S.hito.length < 2 || mai.mai || engi.ima || te || performance.now() - yoketa < 6000) return;
  if (S.hito.some(m => m.saki || m.shigusaId || m.tsumande || m.deta || m.saraba || m.takeTo || m.arawaT >= 0)) return;
  for (const m of S.hito) {
    const p = m.ne.position;
    if (S.hito.every(h => h === m || Math.hypot(p.x - h.ne.position.x, p.z - h.ne.position.z) > (h.take + m.take) * 0.34 * 0.82)) continue;
    const s = ikisaki(m, p.x, p.z, p);
    if (!s || !m.aruku(...s, {hashiru: false})) continue;
    yoketa = performance.now();
    return;
  }
}
let te = null;
// 指の控えを捨てる。裏に回ったときや、ほかの窓が出たときは、離した知らせが来ないことがある
function yubiYame() {
  if (te && te.m && te.dan === 'motsu') te.m.tsumamu(false);
  if (te && te.m && te.dan === 'nade') te.m.kao.set('S');
  yubiN.clear();
  te = null;
}
addEventListener('blur', yubiYame);
$('ba').addEventListener('pointerdown', e => {
  oto.okosu();
  if (e.button) return;
  e.preventDefault();
  try {
    $('ba').setPointerCapture(e.pointerId);
  } catch (_) {}
  yubiN.set(e.pointerId, {x: e.clientX, y: e.clientY});
  const ita = !$('itaS').hidden || !$('itaM').hidden;
  if (ita) itaTojiru();
  if (S.dan === 'oku' || tojita()) {
    te = {oku: !ita, x: e.clientX, y: e.clientY, nani: true}; // 板を閉じただけの一押しでは、呼ばない
    return;
  }
  if (yubiN.size === 2) {
    if (te && te.m && te.dan === 'motsu') te.m.tsumamu(false);
    const [a, b] = [...yubiN.values()];
    te = {
      dan: 'futari',
      m: S.nushi,
      d: Math.max(24, Math.hypot(a.x - b.x, a.y - b.y)), // 同じ点から始まっても、0 で割らない
      a: Math.atan2(b.y - a.y, b.x - a.x),
      take: S.nushi && S.nushi.take,
      yori: heya.yoriTo,
    };
    return;
  }
  if (yubiN.size > 2) return;
  const h = daredaro(e.clientX, e.clientY);
  te = {dan: 'mada', x: e.clientX, y: e.clientY, mx: e.clientX, my: e.clientY, t: performance.now(), m: h && h.m, doko: h && h.a, nade: 0};
  if (h) S.nushi = h.m;
});
$('ba').addEventListener('pointermove', e => {
  const p = yubiN.get(e.pointerId);
  if (!p) return;
  p.x = e.clientX;
  p.y = e.clientY;
  if (!te || te.nani) return;
  if (te.dan === 'futari') {
    if (yubiN.size < 2 || !te.m) return;
    const [a, b] = [...yubiN.values()],
      d = Math.hypot(a.x - b.x, a.y - b.y),
      an = Math.atan2(b.y - a.y, b.x - a.x);
    if (S.tokoro === 'kamera') {
      takeSet(te.m, (te.take * d) / te.d);
      oboeta('tsumanda');
    } else if (S.tokoro === 'heya') {
      // はじめの画面では寄らない（戻す道が無く、題字や名前に顔が重なったままになる）
      heya.yoriTo = clamp((te.yori * d) / te.d, 1, 2.6);
      S.jibunYori = true;
    }
    let da = an - te.a;
    if (da > Math.PI) da -= Math.PI * 2;
    if (da < -Math.PI) da += Math.PI * 2;
    te.m.mawasu(-da);
    te.a = an;
    return;
  }
  const dx = e.clientX - te.mx,
    dy = e.clientY - te.my;
  te.mx = e.clientX;
  te.my = e.clientY;
  const zen = Math.hypot(e.clientX - te.x, e.clientY - te.y);
  if (te.dan === 'mada' && zen > 8) {
    if (te.m && te.doko === 'atama' && !mai.mai) {
      te.dan = 'nade';
      te.m.kao.set('Y');
    } else if (te.m && S.tokoro !== 'kaimaku' && !mai.mai) {
      te.dan = 'motsu';
      const m = te.m;
      if (S.tokoro === 'heya') {
        // 背景の中では、つまんだときの画面のまま、足もとを指の動いた分だけ動かす
        te.cam = ba.cam.clone();
        _v.copy(m.ne.position).project(te.cam);
        te.ashi = [(_v.x * 0.5 + 0.5) * ba.w, (0.5 - _v.y * 0.5) * ba.h];
        heya.mokuteki = new THREE.Vector3(heya.mx, 0, heya.mz);
      } else {
        const y = yukaTen(te.x, te.y);
        te.zure = y ? [m.ne.position.x - y.x, m.ne.position.z - y.z] : [0, 0];
      }
      m.tsumamu(true);
      ba.uwa.damaru(m);
      oto.narasu('tsumamu');
      tegotae();
      oboeta('tsumanda');
    } else te.dan = 'mawasu';
  }
  if (te.dan === 'mawasu' && S.nushi) S.nushi.mawasu(dx * 0.011);
  else if (te.dan === 'motsu') {
    const y = te.cam ? yukaTen(te.ashi[0] + e.clientX - te.x, te.ashi[1] + e.clientY - te.y, _w, te.cam) : yukaTen(e.clientX, e.clientY - 6),
      [zx, zz] = te.zure || [0, 0];
    if (y) te.saki = ikisaki(te.m, y.x + zx, y.z + zz, te.m.ne.position) || te.saki;
  } else if (te.dan === 'nade') {
    te.nade += Math.abs(dx) + Math.abs(dy) * 0.4;
    te.m.kashige = clamp((e.clientX - te.x) / 260, -0.2, 0.2);
    te.m.kt = 1.1;
    if (te.nade > 46) {
      te.nade = 0;
      te.kai = (te.kai || 0) + 1;
      ba.tsubu.maku(2, te.m.ne.position.x, 0, te.m.ne.position.z, te.m.take);
      oto.narasu('fureru');
      if (te.kai === 2) te.m.kao.set('H');
      if (te.kai > 2 && !te.iuta && !(te.m.damatte > 4.7)) {
        te.iuta = true; // 話している最中なら、話し終わるまで待つ。ひとなでに一度だけ
        tegotae();
        iu(te.m, 4);
      }
    }
  }
});
const hanasu = e => {
  if (!yubiN.delete(e.pointerId) || !te) return;
  const t = te;
  if (t.nani) {
    te = null;
    if (e.type !== 'pointerup' || Math.hypot(e.clientX - t.x, e.clientY - t.y) >= 12) return;
    if (tojita()) tojitaFureta();
    else if (t.oku && !$('yobu').disabled) yobu();
    return;
  }
  if (t.dan === 'futari') {
    if (yubiN.size < 2) te = null;
    if (t.m && S.tokoro === 'kamera' && Math.abs(t.m.take - t.take) > t.take * 0.01) OBOE.set('takeJibun', S.take); // 部屋で寄っただけ・回しただけなら、机での丈は決めていない
    return;
  }
  te = null;
  if (t.dan === 'motsu') {
    t.m.tsumamu(false);
    return;
  }
  if (t.dan === 'nade') {
    const m = t.m;
    oboeta('fureta');
    if (!((t.kai || 0) >= 3)) setTimeout(() => !m.saraba && m.kao.set('S'), 1100);
    return;
  }
  if (t.dan !== 'mada' || e.type !== 'pointerup') return;
  if (t.m) {
    oboeta('fureta');
    kotae(t.m);
    return;
  }
  if (S.tokoro === 'kaimaku' || !S.nushi || mai.mai || engi.ima) return;
  const y = yukaTen(e.clientX, e.clientY);
  if (!y) return;
  const p = ikisaki(S.nushi, y.x, y.z, S.nushi.ne.position);
  if (p && S.nushi.aruku(...p)) {
    oboeta('aruita');
    ba.tsubu.maku(2, p[0], -S.nushi.take * 0.72, p[1], S.nushi.take);
    oto.narasu('osu');
  }
};
$('ba').addEventListener('pointerup', hanasu);
$('ba').addEventListener('pointercancel', hanasu);
$('ba').addEventListener(
  'wheel',
  e => {
    e.preventDefault();
    if (S.tokoro === 'heya') {
      S.jibunYori = true;
      heya.butai = 0;
      heya.yoriTo = clamp(heya.yoriTo * Math.exp(-e.deltaY * 0.0016), 1, 2.6);
    } else if (S.nushi && S.tokoro === 'kamera') takeSet(S.nushi, S.nushi.take * Math.exp(-e.deltaY * 0.0012));
  },
  {passive: false}
);
$('ba').addEventListener('keydown', e => {
  const m = S.nushi;
  if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
    m && m.mawasu(e.key === 'ArrowLeft' ? -0.2 : 0.2);
    e.preventDefault();
  } else if (e.key === 'Enter') {
    if (tojita()) tojitaFureta();
    else if (S.dan === 'oku') yobu();
    else if (m) kotae(m);
  }
});
for (const n of ['gesturestart', 'gesturechange', 'dblclick', 'contextmenu'])
  document.addEventListener(
    n,
    e => {
      if (!e.target.closest || !e.target.closest('#utsushi img,#utsushi video')) e.preventDefault();
    },
    {passive: false}
  );

const TAKE = [0.08, 0.8];
function takeSet(m, t) {
  t = clamp(t, ...TAKE);
  m.setTake(t);
  S.take = t;
  const r = $('takeR');
  if (r) {
    r.value = Math.log(t);
    $('takeO').textContent = takeJi(t);
  }
  akariAwase();
}
const takeJi = t => `${Math.round(t * 100)}cm`;

// ── 板 ──
const DAN = [
  ['te', 'しぐさ'],
  ['kao', '顔'],
  ['uta', '歌と舞'],
  ['ba', '場面'],
  ['oki', '置き方'],
];
let danIma = 'te',
  itaUe = 0;
const hiroi = matchMedia('(min-width:560px) and (min-aspect-ratio:1/1)'); // 板が右に寄る画面
const itaHakaru = () => {
  const i = $('itaS').hidden ? ($('itaM').hidden ? null : $('itaM')) : $('itaS'),
    r = i && S.tokoro === 'heya' && i.getBoundingClientRect();
  itaUe = r && !hiroi.matches ? r.top : 0;
  ba.uwa.ita = i && !hiroi.matches ? i.getBoundingClientRect().top : 0;
  ba.uwa.haba = i && hiroi.matches ? i.getBoundingClientRect().left : 0;
  $('dougu').style.right = ba.uwa.haba ? `${ba.w - ba.uwa.haba}px` : '';
};
function itaTojiru() {
  for (const id of ['itaS', 'itaM']) $(id).hidden = true;
  $('bShigusa').setAttribute('aria-expanded', 'false');
  $('bMitama').setAttribute('aria-expanded', 'false');
  itaUe = 0;
  ba.uwa.haba = ba.uwa.ita = 0;
  $('dougu').style.right = '';
}
// 立つ所からの隔たり（引きも寄りもしない大きさに直した px）。いちばん高い頭の先・いちばん低い顎・いちばん手前の足もと・頭の左の端と右の端・いちばん高い背
const kaoPx = {ue: 0, ago: 0, ashi: 0, hidari: 0, migi: 0, tate: 0};
// cam で映したときの隔たりを測る。x, z はカメラの追っている所、bai はその画面の大きさ（倍）。寄っているときは、見ている一人だけを見る（舞では、横の端はみんなの分）
function kaoHakaru(cam, x, z, bai) {
  const {x: mx, y: my} = _v.set(x, 0, z).project(cam),
    W = ba.w / 2 / bai,
    H = ba.h / 2 / bai,
    zen = Math.min(heya.yoriTo, heya.kagiri) < 1.05 || !S.hito.includes(S.nushi),
    a = {ue: -1e9, ago: 1e9, ashi: 0, hidari: 1e9, migi: -1e9, tate: 0};
  for (const m of S.hito) {
    const ashi = _v.copy(m.ne.position).project(cam).y;
    _v.copy(m.ne.position).y += m.teppenHi * m.take;
    const tate = _v.project(cam).y - ashi,
      miru = zen || m === S.nushi;
    a.tate = Math.max(a.tate, tate * H);
    if (miru) {
      const za = m.shigusaId === 'suwaru' ? clamp(m.teppen(_v).y / (m.teppenHi * m.take), 0.4, 1) : 1; // 腰をおろすと、頭が下がる
      if (!(Math.abs(za - m.za) < 0.03)) m.za = za; // 息づかいの上下では動かさない
      const atama = ashi - my + tate * m.za;
      a.ue = Math.max(a.ue, atama * H);
      a.ago = Math.min(a.ago, (atama - tate * (1 - 0.5 / m.teppenHi)) * H); // 顎のすこし下（背丈の半分）
      a.ashi = Math.min(a.ashi, (ashi - my) * H);
    }
    if (miru || mai.mai) {
      const r = atamaHani(m, cam) * 1.35;
      a.hidari = Math.min(a.hidari, (_v.x - r - mx) * W);
      a.migi = Math.max(a.migi, (_v.x + r - mx) * W);
    }
  }
  if (a.ue > a.ago) Object.assign(kaoPx, a);
}
// 頭の丸さは、頭の中心（_v に残す）と、そこから画面の横へ頭の半分だけずらした点を、どちらも画面に写して測る（部屋では絵の一部を切り出して映すので、画角からは出せない）
const atamaHani = (m, cam) => {
  m.atamaPos(_v);
  _w.setFromMatrixColumn(cam.matrixWorld, 0)
    .multiplyScalar(m.take * 0.23)
    .add(_v)
    .project(cam);
  return _w.x - _v.project(cam).x;
};
// 部屋のカメラの目あて。毎コマと、画面の形や背景が替わったときに決める
function heyaMeate() {
  // つまんでいるあいだは、見る所を止めておく（寄せていると、御霊を追って動く床の上を、指が追いかけることになる）
  if (!(te && te.dan === 'motsu')) {
    heya.mokuteki = S.nushi && S.tokoro === 'heya' ? (mai.mai && S.hito.length > 1 ? naka() : S.nushi.ne.position) : null;
    heya.seiTo = S.nushi && S.nushi.ne.visible && S.tokoro === 'heya' ? clamp(S.nushi.teppen(_v).y / TAKE_KAIMAKU / 1.06, 0.1, 1.4) : 1;
  }
  heya.atamaUe = (ba.uwa.ueS + (hiroi.matches ? 44 : 78)) / ba.h; // 横に広い画面では、吹き出しは顔の横へ出せる
  heya.kaoShita = 1 - 96 / ba.h;
  heya.kao = (kaoPx.ue - kaoPx.ago) / ba.h;
  // 舞のあいだの寄り引き。頭の先から足もとまでが、画面に残る所まで（横に長い画面では、すこし寄るだけで足が下の帯へ落ちる）
  heya.ashiShita = ba.h < 500 ? 1 - 88 / ba.h : 0.92;
  heya.butai =
    mai.mai && S.tokoro === 'heya' && !yurui.matches && !S.jibunYori
      ? Math.max(
          1,
          Math.min(
            1 + (mai.yori - 1) * [1, 0.34, 0.12][S.hito.length - 1],
            kaoPx.tate ? ((heya.ashiShita * ba.h - ba.uwa.ueS - 40) * heya.hiki) / kaoPx.tate : 9
          )
        )
      : 0;
  heya.ashiYTo = clamp(1 - 150 / ba.h, 0.7, 0.84);
  heya.itaMe = null;
  heya.kagiri = 9;
  const B = S.tokoro === 'heya' && !rokuA ? ba.uwa.haba : 0; // 録っているあいだは、板をひらいても画角を動かさない
  let hiki = 1,
    x = 0.5,
    moto = 0.5;
  if (itaUe && !rokuA) {
    // 板が下に出る画面では、板の上に立たせる。背の丈と吹き出しが入りきらないときは、顔のほうを残して、足もとを板のうしろへ。
    // 指で寄せたままなら、顔が収まる所まで寄りを戻し（板を閉じれば、元の寄りに戻る）、それでも足りない小さな画面では、すこし引いて見せる
    const kuu = ba.uwa.ueS + 78, // 吹き出しの分を残す
      hairu = Math.max(40, itaUe - 8 - kuu) / Math.max(1, kaoPx.ue - kaoPx.ago);
    heya.kagiri = Math.max(1, hairu);
    hiki = clamp(1 / hairu, 1, 1.8);
    heya.itaMe = {ita: itaUe - 14, kuu, ue: kaoPx.ue, ashi: kaoPx.ashi};
  } else if (B) {
    // 板が右に出る画面では、板の左に頭が収まる所へ、画面のほうを寄せる（歩いた先は、真ん中とはかぎらない）。並びきらないときは、そのぶんだけ引く
    if (mai.mai || heya.yoriTo < 1.05) hiki = clamp((kaoPx.migi - kaoPx.hidari) / (B - 32), 1, 1.9);
    const bai = (heya.butai ? heya.yori : heya.yoriTo) / hiki,
      lo = (16 - kaoPx.hidari * bai) / ba.w,
      hi = (B - 16 - kaoPx.migi * bai) / ba.w;
    moto = clamp(B / 2 / ba.w, 0.25, 0.5);
    x = lo < hi ? clamp(moto, lo, hi) : (lo + hi) / 2;
  }
  heya.migiTo = B ? B / ba.w : 1;
  // 息づかいや足どりの揺れでは動かさない
  if (Math.abs(x - heya.ashiXTo) > 0.012 || x === moto) heya.ashiXTo = x;
  if (Math.abs(hiki - heya.hikiTo) > 0.02 || hiki === 1) heya.hikiTo = hiki;
}
// 画面の形や背景が替わったら、前の寸法から滑らせず、その場で落ち着いた形にする（滑っているあいだに、頭や足が画面の外を通る）
function heyaSugu() {
  for (const m of S.hito) m.ne.updateMatrixWorld(true);
  kaoHakaru(heya.saki(), 0, 0, 1);
  heyaMeate();
  heya.sugu();
  heya.update(0, ba.cam, true);
}
// ひらいたままの板を、いまの顔ぶれに合わせて描き直す（替わる・還る・着くのは、板をひらいたあとにも起きる。古い板のままだと、もう居ない御霊を動かしてしまう）
const itaKao = () =>
  [
    S.nushi?.waku.key,
    ...S.hito.map(h => h.waku.key + (h === S.nushi && h.hayasa ? '動' : '')), // 自作の動きが届くと、札が増える
    '／',
    ...[...mukaeNaka].map(([k, x]) => k + (x.fuyasu ? '＋' : '')),
    eranda && S.waku?.key,
    rokuA && '録', // 録っているあいだは、使える札が替わる
  ].join(' ');
function itaMiru() {
  const s = !$('itaS').hidden;
  if ((!s && $('itaM').hidden) || itaMiru.mae === itaKao()) return;
  const n = $(s ? 'nakaS' : 'nakaM'),
    nagare = () => [...n.querySelectorAll('.nagare')], // 札は横へ送る。「歌と舞」には二段ある
    y = n.scrollTop,
    x = nagare().map(e => e.scrollLeft);
  if (s) danKaku();
  else mitamaKaku(kouho, true);
  n.scrollTop = y;
  nagare().forEach((e, i) => x[i] && (e.scrollLeft = x[i]));
}
function itaHiraku(id, w, u) {
  const o = $(id).hidden;
  itaTojiru();
  yobuUta = w && u ? {e: w.e, u} : null;
  if (yobuUta && mukaeNaka.has(w.key)) utaTanomu(w.e, u); // もう迎えに行っている相手なら、歌だけ替える
  if (!o) {
    oto.narasu('tojiru');
    return;
  }
  $(id).hidden = false;
  $(id === 'itaS' ? 'bShigusa' : 'bMitama').setAttribute('aria-expanded', 'true');
  oto.narasu('hiraku');
  if (id === 'itaS') danKaku();
  else {
    mitamaKaku(w);
    itaHakaru();
  }
}
const kiri = (na, on, f) =>
  el(
    'label',
    {class: 'kiri'},
    el('input', {type: 'checkbox', ...(on ? {checked: true} : {}), on: {change: e => f(e.target.checked, e.target)}}),
    el('i'),
    na
  );
const teB = (na, f, at = {}, soe) => el('button', {class: 'te', on: {click: f}, ...at}, na, soe ? el('small', {}, soe) : null);
const sen_ = s => el('p', {class: 'sen'}, s);
function danKaku() {
  itaMiru.mae = itaKao();
  danKaku2();
  itaHakaru();
}
function danKaku2() {
  // 録っているあいだに使えるのは、しぐさと顔だけ。歌・背景・置き直し・端末のARは、録っているものを壊す
  const yasumi = id => rokuA && !['te', 'kao', 'ba'].includes(id);
  if (yasumi(danIma)) danIma = 'te';
  $('danS').replaceChildren(
    ...DAN.map(([id, na]) =>
      el(
        'button',
        {
          role: 'tab',
          'aria-selected': id === danIma,
          disabled: yasumi(id),
          on: {
            click: () => {
              danIma = id;
              danKaku();
            },
          },
        },
        na
      )
    )
  );
  const n = $('nakaS'),
    m = S.nushi;
  n.scrollTop = 0;
  if (!m) {
    n.replaceChildren(el('p', {}, '御霊を呼ぶと、ここで動かせます'));
    return;
  }
  const dare =
    S.hito.length > 1
      ? [
          el(
            'div',
            {class: 'dare', 'data-dare': true},
            el('span', {}, 'だれが'),
            ...S.hito.map(h =>
              teB(
                h.hito.na,
                () => {
                  S.nushi = h;
                  danKaku();
                },
                {'aria-pressed': h === m}
              )
            )
          ),
        ]
      : [];
  if (danIma === 'te')
    n.replaceChildren(
      ...dare,
      el(
        'div',
        {class: 'nagare'},
        ...SHIGUSA.filter(s => m.dekiru(s.id))
          .map(s => m.no(s.id))
          .map(s =>
            teB(
              s.na,
              e => {
                utaOwari(false);
                m.sasoi = 0; // 撮る誘いで、えらんだ姿をくずさない
                clearTimeout(m.yasumi);
                const d = m.no(s.id); // 板をひらいたあとで、自作の動きが届いていることがある
                m.erandaTe = d.once ? null : s.id;
                if (m.tamotsu(s.id)) {
                  m.erandaTe = null;
                  m.yameru();
                  narabi(n);
                  return;
                }
                m.shigusa(s.id);
                oto.narasu('erabu');
                narabi(n, e.currentTarget, !d.once);
              },
              {'aria-pressed': m.tamotsu(s.id), 'data-oto': '-'}
            )
          )
      )
    );
  else if (danIma === 'kao' && m.waku.key === 'dan') n.replaceChildren(...dare, el('p', {}, ...nb('兜の下なので、|顔は見えません')));
  else if (danIma === 'kao')
    n.replaceChildren(
      ...dare,
      el(
        'div',
        {class: 'nagare'},
        ...Object.entries(KAO).map(([k, v]) =>
          teB(
            v.na,
            e => {
              m.kao.setMoto(k);
              oto.narasu('erabu');
              narabi(n, e.currentTarget, true);
            },
            {'aria-pressed': m.kao.moto === k, 'data-oto': '-'}
          )
        )
      )
    );
  else if (danIma === 'uta') utaKaku(n, m);
  else if (danIma === 'ba') baKaku(n);
  else okiKaku(n, m, dare);
}
const narabi = (n, b, on) => {
  for (const x of n.querySelectorAll('.te[aria-pressed]')) if (!x.closest('[data-dare]')) x.setAttribute('aria-pressed', x === b && !!on);
};

// 歌と舞
function utaKaku(n, m) {
  const iru = S.hito.map(h => h.hito.id),
    nushi = u => MOCHI[u.id] || [],
    mochi = UTA.filter(u => nushi(u).some(e => iru.includes(e.id))),
    min = UTA.filter(u => u.min && !mochi.includes(u)),
    hoka = UTA.filter(u => !u.min && !mochi.includes(u)),
    ima = () => (oto.uta ? oto.uta.u.id : utau.machi && utau.uta); // 鳴っている歌か、支度を待っている歌。もう一度押すと、やめる
  const roku = Rokuga.kata
    ? kiri('はじめから終わりまで、動画に録る', S.utaRoku, (v, b) => {
        S.utaRoku = v && madoMiru('動画');
        b.checked = S.utaRoku;
      })
    : null;
  n.replaceChildren(
    ...(oto.on ? [] : [el('p', {class: 'soegaki', style: 'margin:0 0 8px'}, 'いまは音を消しています。歌をえらぶと、音が入ります')]),
    el(
      'div',
      {class: 'nagare uta mochi'},
      ...[...mochi, ...min].map(u =>
        teB(
          u.na,
          e => {
            if (ima() === u.id) return utaOwari();
            utau(u);
            narabi(n, e.currentTarget, ima() === u.id);
          },
          {'aria-pressed': ima() === u.id, 'data-oto': '-'},
          mochi.includes(u)
            ? `${nushi(u)
                .filter(e => iru.includes(e.id))
                .map(e => e.na)
                .join('・')}の持ち歌`
            : 'みんなの歌'
        )
      )
    ),
    ...(roku ? [roku] : []),
    sen_('ほかの御霊の持ち歌'),
    el(
      'div',
      {class: 'nagare uta'},
      ...hoka.map(u =>
        teB(
          u.na,
          () => {
            const e = nushi(u)[0];
            itaHiraku(
              'itaM',
              WAKU.find(w => w.e === e),
              u
            );
          },
          {},
          `${nushi(u)
            .map(e => e.na)
            .join('・')}を呼ぶ`
        )
      )
    )
  );
}
// 歌の持ち主
const MOCHI = {};
for (const e of MEIBO) for (const u of e.uta || []) (MOCHI[u] = MOCHI[u] || []).push(e);
const UTA_MACHI = '歌を支度しています…',
  ROKU_MACHI = '歌の支度ができたら、|ひとりでに録りはじめます';
// 歌ごと録る支度をしているあいだは、シャッターを押されても、写真も別の録画も始めない（押さなくても録りはじめる、と伝える）
function rokuMachi() {
  if (utau.machi !== 'roku') return false;
  tsuge(ROKU_MACHI, 20, 2);
  return true;
}
// 舞をほどいて、立ち姿に戻す。詞も消す
function maiTome() {
  if (!mai.mai) return;
  if (!S.jibunYori) heya.yoriTo = S.maeYori || 1;
  heya.butai = 0;
  mai.owari();
  for (const x of S.hito) x.utau = false;
  ba.tsubu.tadayou(false);
}
async function utau(u) {
  if (rokuA || rokuga.shiageA) return; // 録っているもの・仕上げているものを捨ててまで、歌いはじめない
  utaMachiYame(); // 前に頼んだ「来たら歌う」は、これで終わり
  if (S.utaRoku && tojita()) {
    tojitaFureta('カメラを閉じたままなので、歌を録れません。ひらいたら、もう一度、歌をえらんでください。');
    return;
  }
  if (!oto.on) oto.setOn(true); // 歌のために入れるのは、今回だけ。消しておく設定は書き替えない
  oto.okosu();
  kakeaiYame();
  for (const h of S.hito) {
    damaraseru(h);
    clearTimeout(h.yasumi);
  }
  maiTome(); // 別の歌の途中なら、いちど立ち姿へ。次の歌を待つあいだ（届かなかったあとも）、前の詞と形のまま固まらないように
  moji([700, (u.shi || []).map(l => l[1]).join('')], [800, u.na]); // 詞と題の書体も、歌といっしょに迎える
  tsuge(UTA_MACHI, 45, 2);
  const ban = (utau.ban = (utau.ban || 0) + 1);
  const roku = !!S.utaRoku,
    hajime = performance.now();
  utau.machi = roku ? 'roku' : 'uta';
  utau.uta = u.id;
  if (roku) itaTojiru(); // 板の分の寄り引きを、録りはじめる前にすませておく
  const yobidashi = oto.utau('uta/' + u.file, u, {
    // 一曲まるごと録るときは、歌の支度がすんでから、前置きの柝より先に録りはじめる
    shitaku: async sec => {
      // 手引きや写しが出ているあいだは、その裏で始めない。閉じるまで待つ。録る前の一呼吸のあいだにもひらけるので、始める寸前まで見ておく（場を替えたら ban が替わって、そのままやめる）
      let kara = hajime,
        muita = false;
      while (ban === utau.ban) {
        if (!$('fumi').hidden || !$('utsushi').hidden || rokuga.shiageA) kara = performance.now() - 400;
        else if (!roku || performance.now() - kara >= 750)
          break; // 板と吹き出しが引っこんでから（はじめの一コマが、動画の顔になる）
        else if (!muita) {
          muita = true;
          tsugeKesu();
          for (const x of S.hito) x.furimuku(true);
        }
        await matsu(50);
      }
      if (!roku || ban !== utau.ban || S.tokoro === 'kaimaku' || !S.hito.length) return;
      for (const x of S.hito) damaraseru(x, true); // 待つあいだに触れられて、話しはじめていることがある
      if (rokuHajime({uta: sec + 4.6})) await matsu(420);
      else {
        utau.ban++; // 録れないなら、歌も始めない。わけは rokuHajime が告げている（歌だけ始まると、録れているように見えてしまう）
        utau.machi = null;
        oto.utaMatanai();
      }
    },
  });
  const h = await yobidashi.catch(e => {
    ato(`歌を始められない ${e.name} ${e.message}`); // 支度の印を残さない（残ると、シャッターが効かないままになる）
    return null;
  });
  if (ban === utau.ban) utau.machi = null;
  if (!h && ban === utau.ban && rokuA && roku) rokuToji(true);
  if (!h) {
    if (ban !== utau.ban) return; // 待つあいだに、別の歌をえらんだか、やめていた
    if (!$('itaS').hidden && danIma === 'uta') danKaku();
    tsuge('歌を迎えられませんでした。|電波のよい所で、|もう一度どうぞ', 5, 3);
    return;
  }
  if (S.tokoro === 'kaimaku' || !S.hito.length) {
    oto.utaYame(0.1);
    tsugeKesu(UTA_MACHI);
    return;
  }
  for (const x of S.hito) damaraseru(x);
  const mochi = S.hito.filter(x => (x.hito.uta || []).includes(u.id));
  for (const x of S.hito) x.utau = !!u.kuchi && (mochi.length ? mochi.includes(x) : true);
  if (!mai.mai) S.maeYori = heya.yoriTo;
  mai.hajime([...S.hito], u);
  ba.tsubu.tadayou(!yurui.matches, S.nushi.ne.position.x, S.nushi.ne.position.z, S.nushi.take);
  tsugeKesu();
  S.jibunYori = false;
  if (!hiroi.matches) itaTojiru();
  else if (!$('itaS').hidden) danKaku();
  if (!OBOE.get('utaroku') && !rokuA && Rokuga.kata)
    setTimeout(() => {
      if (mai.mai && !rokuA) {
        OBOE.set('utaroku', 1);
        tsuge('はじめから終わりまで動画に残すなら、|歌の板の「動画に録る」を|入れてください', 6, 1);
      }
    }, 5200);
}
function utaOwari(namida = true) {
  engiYame(); // 歌をやめる所は、どれも、場面をやめる所でもある（替わる・加わる・場を移る・しぐさをえらぶ）
  const on = mai.mai;
  if (rokuA && rokuTsuzuku) rokuToji(rokuga.byou < 1.2); // 歌ごと録っている途中なら、録るのもここまで（歌の無い録画を続けない）
  utau.ban = (utau.ban || 0) + 1; // まだ支度をしている歌も、ここでやめる
  utau.machi = null;
  oto.utaMatanai();
  tsugeKesu(UTA_MACHI);
  tsugeKesu(ROKU_MACHI);
  if (oto.uta) oto.utaYame(namida ? 0.7 : 0.2);
  maiTome();
  if (!$('itaS').hidden && danIma === 'uta') danKaku();
  if (on) setTimeout(tebiki, 2600);
}
oto.utaOwari = () => {
  if (rokuA && rokuTsuzuku && !document.hidden) {
    // 歌ごと録っているときは、決め姿を少し見せてから、そこで仕上げる
    const ima = rokuga.ima;
    setTimeout(() => rokuA && rokuga.ima === ima && rokuToji(), 1000);
  } else utaOwari(false);
};
mai.shi = (s, dai) => ba.uwa.shi(s, dai);

// 置き方
function okiKaku(n, m, dare) {
  const k = S.tokoro === 'kamera',
    r = el('input', {
      type: 'range',
      id: 'takeR',
      min: Math.log(TAKE[0]),
      max: Math.log(TAKE[1]),
      step: 0.01,
      value: Math.log(m.take),
      'aria-label': '大きさ',
      on: {
        input: e => {
          takeSet(m, Math.exp(+e.target.value));
        },
        change: () => OBOE.set('takeJibun', S.take),
      },
    });
  const ar =
    arAru() &&
    el(
      'div',
      {},
      sen_('端末のARで置く'),
      el(
        'p',
        {style: 'font-size:12.5px;line-height:1.7;color:#BDB4CF'},
        '端末のARへ渡します。いまのしぐさのまま、部屋や庭に等身大でも立ちます。声は出ません'
      ),
      oshi('端末のARで置く', () => arHe(m), 'shizu', {style: 'width:100%;margin-top:7px;height:44px'})
    );
  n.replaceChildren(
    ...dare,
    ...(k
      ? [el('div', {class: 'take'}, el('label', {for: 'takeR'}, '大きさ'), r, el('output', {id: 'takeO'}, takeJi(m.take)))]
      : [
          el(
            'div',
            {class: 'heyaG'},
            ...HEYA.map(h => {
              const b = el('b');
              if (h.f) b.style.backgroundImage = `url(${KURA_BG}${h.f}.webp)`;
              return el('button', {'aria-pressed': h.id === S.heya, 'data-oto': 'erabu', on: {click: () => heyaKae(h)}}, b, el('span', {}, h.na));
            })
          ),
        ]),
    el(
      'div',
      {class: 'gyou'},
      teB('左へまわす', () => m.mawasu(-0.5)),
      teB('こちらを向く', () => {
        m.jidou = true;
        m.furimuku(true);
      }),
      teB('右へまわす', () => m.mawasu(0.5))
    ),
    kiri('こちらを目で追う', m.miru, v => {
      m.miru = v;
      m.jidou = v;
    }),
    ...(ar ? [ar] : []),
    el(
      'div',
      {class: 'gyou', style: 'margin-top:12px'},
      ...(k ? [teB('置き直す', () => okinaosu(m))] : []),
      teB(`${m.hito.na}を還す`, () => {
        if (!S.hito.includes(m)) return;
        utaOwari(false);
        oto.narasu('kaeru');
        noku(m);
        itaTojiru();
        setTimeout(() => narabe(), 500);
        if (!S.hito.length) {
          if (S.tokoro === 'kamera') {
            S.waku = null;
            S.dan = 'oku';
            shitaku();
          } else
            setTimeout(() => {
              // 待つあいだに、はじめの画面へ戻った・次を呼んだ・もう板や札をひらいたなら、出さない
              if (S.tokoro === 'heya' && !S.hito.length && !eranda && !mukaeNaka.size && $('itaM').hidden && $('fumi').hidden) itaHiraku('itaM');
            }, 700);
        }
      })
    )
  );
}
function okinaosu(m) {
  const i = S.hito.indexOf(m);
  if (i < 0) return;
  kaeYame(); // この人と替わるはずだった一人は、もう迎えない（置き直している途中に、相手が居なくなる）
  utaOwari(false);
  itaTojiru();
  S.hito.splice(i, 1);
  damaraseru(m, true);
  m.tatsu(0);
  m.ne.visible = false;
  S.matsu = m;
  S.waku = m.waku;
  S.okinaosu = true;
  S.dan = 'oku';
  kamera.kuminaosu(); // 面の見立ても、はじめからやり直す
  kaimakuE(m.waku);
  ba.fuda.kaku(m.hito.na);
  shitaku();
}
// 背景や画面の形が替わったあとの立ち位置。二人以上は並べ直し、一人なら歩かせた所のまま（広さからはみ出すぶんだけ戻す）
function ichiAwase() {
  if (S.hito.length > 1) narabe(null, true);
  else
    for (const m of S.hito) {
      m.setTake(heyaTake([m]));
      const cam = heya.saki(),
        p = m.ne.position;
      [p.x, p.z] = semai(m, p.x, p.z, cam);
      if (m.saki) {
        [m.saki.x, m.saki.z] = semai(m, m.saki.x, m.saki.z, cam); // 歩いている途中なら、行き先も。前の画面のままだと、画面の外まで歩いていく
        m.saki.tikai = 1e9;
      }
    }
  akariAwase();
}
// 前に頼んだ背景が、場を替えたあとに届いても、替えない
// ── 二人の場面 ──  SHIGUSA で合わせた演技を、二人で通す。炎と地の揺れの絵と音は、こちらで足す
const engi = {ban: 0, ima: null, hi: null, ji: null};
function baKaku(n) {
  n.replaceChildren(
    el('div', {class: 'nagare'}, ...BAMEN.map(b => teB(b.na, () => engiHajime(b.id), {'aria-pressed': !!engi.ima && engi.ima.ba === b}, b.soe))),
    el(
      'p',
      {style: 'font-size:12.5px;line-height:1.7;color:#BDB4CF;margin-top:10px'},
      ...nb('二人が向かい合い、|ひと場面を演じます。|いまいる御霊とは、|入れ替わります')
    )
  );
}
// 二人の立つ所。いまの主の所をまん中にして、画面の横から少し奥へ向けた線の上に並べる（縦の画面でも、飛んでいく先まで入る）
function engiBasho({haba: [USHIRO, MAE], d}) {
  const c = S.nushi ? S.nushi.ne.position : new THREE.Vector3(),
    heyaka = S.tokoro === 'heya',
    migi = _v2.set(1, 0, 0).applyQuaternion(ba.cam.quaternion).setY(0).normalize().clone(),
    migi0 = migi.clone(),
    kaku = ba.w > ba.h ? (heyaka ? 0.22 : 0.3) : heyaka ? 0.5 : 0.62,
    jiku = migi.applyAxisAngle(new THREE.Vector3(0, 1, 0), kaku);
  const cam = heyaka ? heya.saki() : ba.cam;
  let T = heyaka ? heyaTake([{teppenHi: 1.04}]) : S.take * 0.85,
    x = heyaka ? 0 : c.x,
    z = heyaka ? 0 : c.z;
  const oku = k => [x + jiku.x * k * T, z + jiku.z * k * T],
    px = k => {
      const [X, Z] = oku(k);
      return _v3.set(X, T * 0.5, Z).project(cam).x * 0.5 + 0.5;
    };
  // 両の端が画面に入るまで、縮めて、横へ寄せる
  for (let i = 0; i < 6; i++) {
    const a = px(USHIRO),
      b = px(MAE);
    if (!(b > a)) break; // 端がカメラの後ろへ回るほど近い。いまの所のまま
    T = Math.max(heyaka ? 0 : 0.08, T * Math.min(1, 0.94 / (b - a)));
    const k = ((0.5 - (px(USHIRO) + px(MAE)) / 2) / (px(MAE) - px(USHIRO))) * (MAE - USHIRO) * T,
      m = Math.max(0.3, Math.cos(kaku));
    x += migi0.x * k * m;
    z += migi0.z * k * m;
  }
  return {T, A: oku(-1.0), B: oku(-1.0 + d.maai), muki: Math.atan2(jiku.x, jiku.z)};
}
// 術の絵を、演じはじめる前に組む。はじめて描く瞬間に組ませると、炎を放つところで画面が0.2秒止まる（Safari で実測）
function jutsuJunbi() {
  if (engi.junbi) return engi.junbi;
  engi.hi = new Hi();
  engi.ji = new Ji();
  engi.nurasu = [...engi.hi.gun.children, ...engi.ji.gun.children]; // まだ一度も描いていない物
  ba.scene.add(engi.hi.gun, engi.ji.gun);
  return (engi.junbi = Promise.allSettled([engi.hi, engi.ji].map(o => kumu(ba.r, o.gun, ba.cam, ba.scene))));
}
// 組んだだけでは、描く道の支度は終わらない。二人が現れるあいだに、大きさ0で一つずつ描いておく
function jutsuNurasu() {
  for (const o of [engi.hi, engi.ji]) {
    o.gun.visible = engi.nurasu.length > 0;
    o.u.uTake.value = 0;
    for (const m of o.gun.children) m.visible = m === engi.nurasu[0];
  }
  engi.nurasu.shift();
}
async function engiHajime(id = BAMEN[0].id) {
  const bam = BAMEN.find(b => b.id === id);
  if (S.dan !== 'iru' || S.tokoro === 'kaimaku' || !S.nushi || utsusu) return;
  utaOwari(false);
  utaMachiYame();
  mukaeYame();
  kakeaiYame();
  itaTojiru();
  oto.okosu();
  const ban = engi.ban,
    ac = (engi.ac = new AbortController()),
    yame = () => ban !== engi.ban || S.tokoro === 'kaimaku';
  for (const m of S.hito) damaraseru(m);
  const b = engiBasho(bam),
    ids = [bam.jutsu, bam.aite], // 左に、火遁を放つほう。場面を続けて見ても、左右が入れ替わらない
    susumi = [0, 0],
    tsugeS = () => tsuge(`二人を迎えに行っています… ${Math.round((susumi[0] + susumi[1]) * 50)}%`, 40, 2);
  let futari = ids.map(id => S.hito.find(h => h.hito.id === id && h.shitaku) || null); // 手を借りられずに来た御霊は、場面の骨が足りないので、呼び直す
  const e = jutsuJunbi();
  try {
    if (futari.some(m => !m)) {
      tsugeS();
      futari = await Promise.all(
        futari.map((m, i) => {
          if (m) {
            susumi[i] = 1;
            return m;
          }
          return tsukuru(WAKU_BY[ids[i]], {signal: ac.signal, take: b.T, susumi: v => ((susumi[i] = v), ban === engi.ban && tsugeS())});
        })
      );
    }
    await e;
    if (futari.some(m => !m.shitaku)) throw new Error('手が届かない');
    if (yame()) throw new DOMException('aborted', 'AbortError');
  } catch (e) {
    ac.abort();
    for (const m of await Promise.all(futari.map(m => Promise.resolve(m).catch(() => null)))) if (m && !S.hito.includes(m)) m.suteru();
    if (e.name !== 'AbortError') {
      ato(`場面を始められない ${e.name} ${e.message}`);
      if (ban === engi.ban) tsuge('二人を迎えられませんでした。|電波のよい所で、|もう一度どうぞ', 5, 3);
    } else if (ban === engi.ban) tsugeKesu();
    return;
  }
  tsugeKesu();
  for (const m of [...S.hito])
    if (!futari.includes(m)) {
      if (futari.some(f => f.hito.id === m.hito.id)) m.ne.visible = false; // 支度をやり直した同じ御霊は、すぐに入れ替える（二人に見えないように）
      noku(m, 0.7);
    }
  for (const m of futari) damaraseru(m); // 迎えを待つあいだに、先にいた御霊があいさつを始めていることがある
  const [A, B] = futari,
    tachi = [
      [A, b.A, b.muki],
      [B, b.B, b.muki + Math.PI],
    ];
  // 同じ場面をもう一度なら、向かい合ったまま、その場で始める（別の場面は動く幅が違うので、立つ所を決め直す）
  const p = A.ne.position,
    q = B.ne.position,
    sonomama =
      engi.mae === id &&
      S.hito.includes(A) &&
      S.hito.includes(B) &&
      !A.saki &&
      !B.saki &&
      Math.abs(A.take - B.take) < 1e-4 &&
      Math.abs(Math.hypot(q.x - p.x, q.z - p.z) / A.take - bam.d.maai) < 0.03;
  if (sonomama) {
    b.T = A.take;
    tachi[0][2] = Math.atan2(q.x - p.x, q.z - p.z);
    tachi[1][2] = tachi[0][2] + Math.PI;
  }
  S.hito.splice(0, S.hito.length, A, B);
  S.nushi = A;
  S.waku = A.waku;
  engi.mae = id;
  engi.ima = {A, B, ba: bam, t: -1, mae: -1, T: b.T, kieru: 0};
  for (const [m, [x, z], muki] of tachi) {
    clearTimeout(m.yasumi);
    m.sasoi = 0;
    m.erandaTe = m.modori = null; // 持ち上げたまま場面に入っても、離したときに前の姿へ戻さない
    m.deta = null;
    m.tatsu(0.2);
    m.isuSuteru();
    m.kao.setMoto('S');
    m.engi = new Engi(m, bam);
    m.miruMae = m.miru;
    m.miru = false;
    if (!sonomama) m.setTake(b.T);
    if (!sonomama) tatasu(m, x, z, muki, {oto: m === A, sec: 1.25});
    m.jidou = false;
    m.mukiTo = null;
    m.engi.muki = muki - m.muki;
  }
  engiAkari();
  engi.ima.matsu = sonomama ? 0.5 : 0.55; // 立ちきってから、ひと呼吸
}
function engiAkari() {
  const {A, B, T} = engi.ima,
    p = A.ne.position,
    q = B.ne.position,
    muki = S.tokoro === 'kamera' ? S.akariMuki || 0 : ((S.tokoro === 'heya' ? HEYA_BY[S.heya].kg : -27) * Math.PI) / 180 + 0.46;
  ba.sasu(p.x + (q.x - p.x) * 1.1, p.z + (q.z - p.z) * 1.1, T, muki);
  ba.kageHiro(T * 2.6);
}
const _v2 = new THREE.Vector3(),
  _v3 = new THREE.Vector3(),
  _v4 = new THREE.Vector3();
const otoBa = b => [
  ['hitame', b.hanatsu - 32],
  ['hihanatsu', b.hanatsu],
  ['hiataru', b.ukeru],
  ...(b.chi ? [['jiutsu', b.chi.utsu]] : [['chaku', b.ukeru + 14]]),
];
for (const b of BAMEN) b.oto = otoBa(b);
// 毎コマ。体を動かす前に、何コマめかを決める
function engiSusumu(dt) {
  const e = engi.ima;
  if (!e) return;
  if (e.matsu > 0) {
    if (e.A.arawaT < 0 && e.B.arawaT < 0) e.matsu -= dt;
    if (e.matsu <= 0) e.t = 0;
  } else e.t += dt;
  const {d, ukeru, chi, oto: narasu} = e.ba,
    f = Math.max(0, e.t * d.fps),
    nagasa = d.count / d.fps,
    w = e.t < 0 ? 0 : clamp(e.t / 0.25, 0, 1) * clamp((nagasa + 0.35 - e.t) / 0.35, 0, 1);
  for (const m of [e.A, e.B]) {
    const n = Math.atan2(Math.sin(m.engi.muki), Math.cos(m.engi.muki)),
      k = e.t < 0 ? 1 - Math.exp(-dt * 9) : 1; // 向かい合うほうへ、残りの向きを回す
    m.muki += n * k;
    m.engi.muki = n * (1 - k);
    m.engi.f = f;
    m.engi.w = w * w * (3 - 2 * w);
  }
  for (const [na, k] of narasu) if (e.mae < k && f >= k) oto.narasu(na);
  for (const k of [ukeru, chi && chi.utsu]) if (k && e.mae < k && f >= k) tegotae();
  e.mae = e.t < 0 ? -1 : f;
  if (e.t > nagasa + 0.35) engiOwari();
}
// 体が動いたあと。炎は、いまの指先と胸から描く。地の揺れは、打った拳から相手の足もとへ
function engiJutsu() {
  const e = engi.ima;
  heya.yure = 0;
  if (!e) return;
  if (e.t < 0) return jutsuNurasu();
  const {A, B, ba: b, T} = e,
    fps = b.d.fps;
  _v4.copy(B.ne.position).sub(A.ne.position).normalize();
  _v2.setFromMatrixPosition(A.H.RightHand.matrixWorld);
  _v2.addScaledVector(_v4, T * 0.07 * clamp((e.t * fps - b.hanatsu + 6) / 6, 0, 1)); // 突き出したら、手首でなく指の先から
  _v2.y += T * 0.03;
  _v3.setFromMatrixPosition(B.H.Spine2.matrixWorld);
  engi.hi.egaku(e.t, {tame: b.tame / fps, hanatsu: b.hanatsu / fps, ataru: b.ukeru / fps, te: _v2, mune: _v3, take: T, tobu: !b.chi});
  if (!b.chi) return;
  _v2.setFromMatrixPosition(B.H.LeftHand.matrixWorld);
  _v3.setFromMatrixPosition(A.H.LeftFoot.matrixWorld).add(_v4.setFromMatrixPosition(A.H.RightFoot.matrixWorld)).multiplyScalar(0.5);
  engi.ji.egaku(e.t, {utsu: b.chi.utsu / fps, ataru: b.chi.ataru / fps, ken: _v2, ashi: _v3, take: T});
  if (S.tokoro === 'heya' && !yurui.matches) heya.yure = engi.ji.yure(e.t, b.chi.utsu / fps);
}
function engiHodoku() {
  const e = engi.ima;
  engi.ima = null;
  if (!e) return;
  for (const m of [e.A, e.B]) {
    if (m.engi) m.engi.modosu();
    m.engi = null;
    m.miru = m.miruMae;
    m.jidou = true;
  }
  engi.hi.kesu();
  engi.ji.kesu();
  heya.yure = 0;
}
function engiOwari() {
  engiHodoku();
  akariAwase();
  if (!rokuA && !OBOE.get('bamen')) {
    OBOE.set('bamen', 1);
    tsuge('もう一度見るなら、|「しぐさ」の「場面」から', 5, 1);
  }
}
// 途中でやめる（迎えに行っている途中でも）
function engiYame() {
  engi.ban++;
  if (engi.ac) engi.ac.abort();
  engi.ac = null;
  if (engi.ima) engiHodoku();
}
function heyaKaeYame() {
  heyaKae.ban = (heyaKae.ban || 0) + 1;
}
async function heyaKae(h) {
  const ban = (heyaKae.ban = (heyaKae.ban || 0) + 1),
    s = `${h.na}の支度をしています…`,
    shirase = setTimeout(() => ban === heyaKae.ban && S.tokoro === 'heya' && tsuge(s, 20, 2), 350);
  const e = await eYomu(h).then(
    () => null,
    e => e || 1
  );
  clearTimeout(shirase);
  tsugeKesu(s);
  if (ban !== heyaKae.ban || S.tokoro !== 'heya') return; // 待つあいだに、別の背景をえらんだか、部屋を出た
  if (e) {
    tsuge('背景を迎えられませんでした。|電波のよい所で、|もう一度どうぞ', 4, 2);
    return;
  }
  await heya.iru(h);
  S.heya = h.id;
  OBOE.set('heya', h.id);
  heya.update(0, ba.cam, true);
  ichiAwase();
  heyaSugu();
  for (const b of document.querySelectorAll('.heyaG button')) b.setAttribute('aria-pressed', b.textContent === h.na);
}

// 御霊の板: 里ごとの顔。入れ替えるか、いっしょに呼ぶか
let kouho = null;
function mitamaKaku(sentaku, sonomama) {
  itaMiru.mae = itaKao();
  kouho = null;
  const n = $('nakaM'),
    sato = [...new Set(MEIBO.map(e => e.sato))];
  $('mDai').textContent = `御霊をえらぶ（${MEIBO.length}人）`;
  const f = el('div', {class: 'kimeru', hidden: true}),
    en = new Map(
      WAKU.map(w => [
        w,
        enAru(w)
          .map(h => h.hito.na)
          .join('・'),
      ]).filter(([w, na]) => na && !S.hito.some(h => h.hito === w.e))
    );
  const eranda_ = w => {
      kouho = w;
      for (const b of n.querySelectorAll('.kao')) b.setAttribute('aria-pressed', !!w && b.dataset.key === w.key);
    },
    narabu = l =>
      el(
        'div',
        {class: 'kaog'},
        ...l.map(w =>
          el(
            'div',
            {},
            el(
              'button',
              {
                class: 'kao',
                'aria-pressed': 'false',
                'aria-label': w.na + (en.has(w) ? `（${en.get(w)}と話します）` : ''),
                'data-key': w.key,
                'data-oto': 'erabu',
                on: {
                  click: () => {
                    eranda_(w);
                    kimeKaku(f);
                    sakidoriKoe(w.e);
                  },
                },
              },
              kaoE(w),
              iruka(w) ? el('b', {class: 'iru', title: 'いまここにいます'}) : en.has(w) ? el('b', {class: 'en', html: EN}) : null
            ),
            w.na
          )
        )
      );
  const enNo = [...new Set([...en.values()])].join('・');
  n.replaceChildren(
    ...(enNo ? [sen_(`${enNo}と縁のある御霊`), narabu([...en.keys()]), el('p', {class: 'soegaki'}, '並べると、ふたりで話しはじめます')] : []),
    ...sato.flatMap(s => [sen_(s), narabu(WAKU.filter(w => w.e.sato === s))]),
    f
  );
  n.scrollTop = 0;
  if (!sentaku) return;
  const b = n.querySelector(`[data-key="${sentaku.key}"]`);
  eranda_(sentaku);
  kimeKaku(f);
  if (sonomama) return;
  sakidoriKoe(sentaku.e);
  n.scrollTop += b.getBoundingClientRect().top - n.getBoundingClientRect().top - n.clientHeight * 0.3;
}
function kimeKaku(f) {
  const ir = S.hito.find(h => h.waku === kouho),
    ippai = manin();
  f.hidden = false;
  const en = enAru(kouho).map(h => h.hito.na),
    soe = ir
      ? []
      : [
          yobuUta && yobuUta.e === kouho.e
            ? `来たら、そのまま「${yobuUta.u.na}」を歌います`
            : en.length
              ? `${en.join('・')}と並べると、ふたりで話します`
              : '',
          ippai ? '替わる相手は、先に触れてえらべます' : '',
        ].filter(Boolean);
  f.classList.toggle('soe', !!soe.length);
  f.replaceChildren(
    ...soe.map(s => el('p', {class: 'soegaki'}, s)),
    ...(ir
      ? [
          oshi(
            `${kouho.na}は、もう来ています`,
            () => {
              S.nushi = ir;
              itaTojiru();
              kotae(ir);
            },
            'shizu'
          ),
        ]
      : S.matsu && S.matsu.waku === kouho
        ? [oshi(`${kouho.na}を、札の所へ`, () => itaTojiru(), 'shizu')]
        : kuruka(kouho)
          ? [oshi(`${kouho.na}を迎えに行っています…`, () => {}, 'shizu', {disabled: true})]
          : [
              S.dan === 'iru' && S.hito.includes(S.nushi) ? oshi(`${S.nushi.hito.na}と替わる`, () => irekae(kouho), 'shizu') : null, // 札を合わせている途中は、置く一人の選び直しだけ
              oshi(ippai ? '三人まで' : S.hito.length ? 'いっしょに呼ぶ' : '呼ぶ', () => isshoni(kouho), 'omo', {disabled: ippai}),
            ].filter(Boolean))
  );
}
// いま迎えに行っている御霊（枠の鍵 → {ac: やめる口, fuyasu: 席がひとつ要るか, m: 着いた御霊}）。知らせは、いちばん新しい一人ぶんだけ出す。
// 着いてから立つまでの短い間も載せておく。外すのは立つとき（tsuita）。早く外すと、その間に同じ御霊をもう一人呼べてしまう
const mukaeNaka = new Map();
const kuruka = w => mukaeNaka.has(w.key) || (!!eranda && S.waku === w) || (!!S.matsu && S.matsu.waku === w), // こちらへ向かっている途中か、札の所で待っているか
  iruka = w => S.hito.some(h => h.waku === w),
  manin = () => S.hito.length + (S.tokoro === 'heya' && eranda ? 1 : 0) + [...mukaeNaka.values()].filter(x => x.fuyasu).length >= 3;
// 着いた一人を控えから外して、立たせてよいか。迎えをやめていた・場が替わった・もう居る・席が無いときは、その場で手放す
function tsuita(w, x) {
  const ok = mukaeNaka.get(w.key) === x;
  if (ok) mukaeNaka.delete(w.key);
  if (ok && S.tokoro !== 'kaimaku' && S.hito.length < 3 && !iruka(w)) return true;
  x.m.suteru();
  return false;
}
function mukaeYame() {
  for (const x of mukaeNaka.values()) x.ac.abort();
  mukaeNaka.clear();
}
// 頼んである「替わる」を、やめる
function kaeYame() {
  for (const [k, y] of mukaeNaka)
    if (!y.fuyasu) {
      y.ac.abort();
      mukaeNaka.delete(k);
    }
}
async function mukae(w, fuyasu) {
  // 「替わる」は、あとに頼んだほうだけ。先に頼んだほうが遅れて着いて、あとの御霊を押し出さないよう、迎えに行くのをやめる
  if (!fuyasu) kaeYame();
  const x = {ac: new AbortController(), fuyasu};
  mukaeNaka.set(w.key, x);
  const saigo = () => [...mukaeNaka.values()].pop() === x;
  tsugeSusumi(w, 0);
  try {
    const m = await tsukuru(w, {
      signal: x.ac.signal,
      take: S.tokoro === 'kamera' ? S.take : S.hito[0] ? S.hito[0].take : TAKE_KAIMAKU,
      susumi: v => saigo() && tsugeSusumi(w, v),
    });
    if (saigo()) tsugeKesu();
    x.m = m;
    return x;
  } catch (e) {
    if (mukaeNaka.get(w.key) === x) mukaeNaka.delete(w.key);
    if (e.name !== 'AbortError') mukaeDame(w, e);
    return null;
  }
}
async function irekae(w) {
  let o = S.nushi;
  if (S.dan === 'oku') return isshoni(w); // 札を合わせている途中。替わる相手は、まだ立っていない
  if (iruka(w) || kuruka(w)) return;
  const ban = (irekae.ban = (irekae.ban || 0) + 1);
  kotozukeru(w);
  itaTojiru();
  utaOwari(false);
  const x = await mukae(w);
  if (!x) return;
  await irekae.tatsu; // ひとつ前の「替わる」で、前の一人が還り、次がまだ立っていないところなら、立つのを待つ
  if (!S.hito.includes(o)) o = S.nushi; // 待つあいだに、替わる相手が還っていた
  if (ban !== irekae.ban || !o) {
    if (!tsuita(w, x)) return;
    if (ban !== irekae.ban) x.m.suteru();
    else hitoriTatsu(w, x.m); // だれも居なくなっていた。替わりではなく、ひとりで立つ
    return;
  }
  if (mukaeNaka.get(w.key) !== x || iruka(w)) {
    tsuita(w, x);
    return;
  }
  const m = x.m,
    i = S.hito.indexOf(o),
    take = o.take,
    gamen = ba.w + '×' + ba.h,
    ato_ = (S.ato = {ne: {position: o.ne.position.clone(), rotation: {y: 0}}, muki: o.muki}); // 空いた所。礎の原点が替わったら、いっしょに動く（hikkoshi）
  oto.narasu('kaeru');
  noku(o, 0.8);
  x.fuyasu = true; // 席がひとつ空いた。立つまでのあいだ、ほかの人で埋めない
  if (S.dan === 'iru') S.waku = w; // 机で次の一人をえらんでいる途中なら、そちらの名のまま
  OBOE.set('saigo', w.key);
  irekae.tatsu = matsu(650).then(() => {
    if (S.ato === ato_) S.ato = null;
    if (!tsuita(w, x)) return;
    S.hito.splice(Math.min(i, S.hito.length), 0, m);
    S.nushi = m;
    let {x: X, z: Z} = ato_.ne.position;
    if (S.tokoro === 'heya') {
      // 背景の中では、いまの画面と顔ぶれで丈を決め直す（待つあいだに持ち替えていることがある。前の人の丈のままだと、横長の画面で顔が切れる）
      const t = heyaTake(S.hito);
      for (const h of S.hito) if (h !== m && Math.abs(h.take - t) > 1e-4) h.takeTo = t;
      m.setTake(t);
      [X, Z] = semai(m, (X * t) / take, (Z * t) / take);
    } else m.setTake(take);
    tatasu(m, X, Z, ato_.muki);
    if (S.tokoro === 'heya' && gamen !== ba.w + '×' + ba.h) ichiAwase();
    aisatsu(m);
  });
}
// だれも居ない場に、ひとりで立つ。背景の中ならその場に、机なら立つ所をえらんでもらう
function hitoriTatsu(w, m) {
  if (S.tokoro === 'kamera' && (eranda || S.matsu)) {
    m.suteru(); // 待つあいだに、別の御霊をえらんでいた
    return;
  }
  S.waku = w;
  OBOE.set('saigo', w.key);
  if (S.tokoro === 'heya') {
    heyaTatsu(m);
    return;
  }
  S.matsu = m;
  m.ne.visible = false;
  S.dan = 'oku';
  kaimakuE(w);
  ba.fuda.kaku(w.e.na);
  shitaku();
}
// 背景の中での丈。人数ぶんが横に並び、いちばん高い耳や角の先の上にも、吹き出しの空きが残る大きさ
function heyaTake(hito) {
  const h = HEYA_BY[S.heya] || HEYA[0],
    kh = heya.kh || 1,
    ashi = clamp(1 - 150 / ba.h, 0.7, 0.84),
    ue = (hiroi.matches ? ba.uwa.ueS + 84 : ba.uwa.ue + 62) / ba.h, // 二行の吹き出しの分。横に広い画面では、上の帯の空きも使う
    taka = Math.max(1.04, ...hito.map((m, i) => m.teppenHi + (hito.length === 3 && i === 1 ? 0.06 : 0))); // 三人の真ん中は少し奥に立つので、頭が上へ出る
  return TAKE_KAIMAKU * Math.min(1, (0.95 * (ba.w / ba.h) * kh) / (h.ok * [0.86, 1.72, 2.5][hito.length - 1]), (kh * (ashi - ue)) / h.ok / taka);
}
// 背景の中での並び。人数と画面の幅から、丈と間合いを決める
function narabe(shin, sokuza) {
  if (S.tokoro !== 'heya') return;
  const n = S.hito.length;
  if (!n) return;
  engiYame(); // 並べ直すなら、場面はそこまで
  const h = HEYA_BY[S.heya],
    ma = [0, 0.84, 0.77][n - 1],
    t = heyaTake(S.hito);
  const [zx, zz] = (h.zure || [0, 0]).map(v => (v * (n - 1)) / 2),
    oki = S.hito.map((_, i) => [((i - (n - 1) / 2) * ma + zx) * t, ((n === 3 && i === 1 ? -0.3 : 0) + zz) * t]);
  // 絵の足もとが端に寄る画面では、はみ出すぶんだけ、間合いのまま並びごと中へ寄せる
  const cam = heya.saki(),
    haba = oki.map(([X, Z]) => hashiMade(t, Z, cam, 0.42).map(v => v - X)), // 尾や袖の分まで
    lo = Math.max(...haba.map(a => a[0])),
    hi = Math.min(...haba.map(a => a[1])),
    yose = lo < hi ? clamp(0, lo, hi) : (lo + hi) / 2;
  S.hito.forEach((m, i) => {
    const X = oki[i][0] + yose,
      Z = oki[i][1];
    if (m === shin) {
      m.setTake(t);
      tatasu(m, X, Z, heyaMuki(X));
    } else if (sokuza) {
      if (m.saki) m.tatsu(0);
      m.setTake(t);
      m.ne.position.set(X, 0, Z);
      m.jidou = true;
    } else {
      m.takeTo = t;
      m.aruku(X, Z, {hashiru: false});
    }
  });
  if (sokuza) akariAwase();
}
async function isshoni(w) {
  if (iruka(w) || kuruka(w) || manin()) return;
  kotozukeru(w);
  itaTojiru();
  utaOwari(false);
  if (S.tokoro === 'kamera') {
    S.waku = null;
    S.dan = 'oku';
    S.okinaosu = false;
    shitaku();
    erabu(w);
    return;
  }
  const x = await mukae(w, true);
  if (!x) return;
  await irekae.tatsu; // 入れ替わりの途中なら、そちらが立ってから並ぶ（同じ所に重ならないように）
  if (!tsuita(w, x)) return;
  const m = x.m;
  S.hito.push(m);
  S.nushi = m;
  S.waku = w;
  narabe(m);
  aisatsu(m);
}

// ── 撮る ──
let utsusu = null,
  rokuA = false,
  rokuTsuzuku = false, // 歌といっしょに録っている（歌が終わるまで）
  rokuMade = 60; // 何秒で切り上げるか
const ROKU_KAGIRI = 60; // 歌のないときの上限
const NAIRE = () => OBOE.get('naire', true);
// 御霊が写っている上と下（画面の px）。吹き出しが出ていれば、それも入れる
function utsuruHani() {
  let ue = 1e9,
    shita = -1e9;
  for (const m of S.hito) {
    m.teppen(_v).project(ba.cam);
    ue = Math.min(ue, (0.5 - _v.y * 0.5) * ba.h);
    _v.copy(m.ne.position).project(ba.cam);
    shita = Math.max(shita, (0.5 - _v.y * 0.5) * ba.h);
    const f = ba.uwa.fuki.get(m);
    if (f && f.a > 0.5) {
      ue = Math.min(ue, f.y - f.bh / 2);
      shita = Math.max(shita, f.y + f.bh / 2);
    }
  }
  return ue < shita ? [ue, shita] : null;
}
// いま写せるか。カメラが閉じている（最後のコマのまま止まっている）・絵の土台が落ちている（まっ黒になる）あいだは、写真も動画も撮らない
function utsuseru() {
  if (S.tokoro === 'kamera' && !kamera.aita) {
    tojitaFureta();
    return false;
  }
  if (!ba.ochita && !ba.r.getContext().isContextLost()) return true;
  tsuge('いまは、絵が止まっています。|動きだしてから、|もう一度どうぞ', 4, 3);
  return false;
}
async function toru() {
  if (!$('utsushi').hidden || rokuA || rokuga.shiageA || rokuMachi() || !utsuseru()) return;
  oboeta('utsushita');
  oto.narasu('sha');
  tegotae();
  const mk = $('maku');
  mk.classList.remove('sha');
  void mk.offsetWidth;
  mk.classList.add('sha');
  for (const h of S.hito) h.kao.totonoeru();
  let s;
  try {
    const heyaka = S.tokoro === 'heya';
    s = shashin(ba, {shita: heyaka ? heya.hamidashi : 0, haba: heyaka ? ba.uwa.haba : 0, hito: utsuruHani()});
  } catch (e) {
    tsuge('写せませんでした。|もう一度お試しください', 4, 3);
    return;
  }
  utsusu = {s, na: S.hito.map(h => h.hito.na)};
  const im = el('img', {alt: `${utsusu.na.join('と')}の写真`});
  $('uE').replaceChildren(im);
  $('uS').hidden = false;
  $('uKiri').hidden = !kireru(s);
  $('naireB').checked = NAIRE();
  $('kiriB').checked = OBOE.get('kiri34', S.hito.length > 2); // 三人並ぶと、縦長では小さく写るので、はじめは切ったほうを見せる
  utsushiHiraku();
  await yakinaoshi();
}
async function yakinaoshi() {
  const u = utsusu;
  if (!u || !u.s) return;
  $('nokosu').disabled = $('miseru').disabled = true;
  const ban = (u.ban = (u.ban || 0) + 1),
    ima = () => u === utsusu && ban === u.ban,
    erabi = [$('naireB').checked, $('kiriB').checked],
    yaku = () => shiageru(u.s, {namae: erabi[0] ? u.na : null, kiri: !$('uKiri').hidden && erabi[1]}).catch(() => null);
  let f = await yaku();
  if (!f && ima()) {
    await matsu(400); // 手元の空きが足りなかっただけのことが多い。間をおいて、一度だけやり直す
    if (ima()) f = await yaku();
  }
  if (!ima()) return;
  if (!f && u.f) {
    // 名札や切り方を替えられなかった。できあがっている一枚は捨てずに、そのときの選びへ戻す
    [$('naireB').checked, $('kiriB').checked] = u.erabi;
    OBOE.set('naire', u.erabi[0]);
    OBOE.set('kiri34', u.erabi[1]);
    utsushiB(u.f, '写真', 'うまく替えられませんでした。|もとの一枚のままです');
    return;
  }
  if (!f) {
    utsushiToji();
    tsuge('写真に仕上げられませんでした。|もう一度お試しください', 4, 3);
    return;
  }
  utsusu.f = f;
  utsusu.erabi = erabi;
  const im = $('uE').querySelector('img'),
    mae = im.src;
  im.src = URL.createObjectURL(f);
  if (mae) URL.revokeObjectURL(mae);
  utsushiB(f, '写真');
}
// 写しの下の釦。残し方は端末しだい: 共有の窓があればそこへ。アプリの中の窓で共有の口が無いとき（あっても、ひらくのを断られたとき）は、
// 残せないので長押しを案内する。ふつうの窓で共有の窓をひらけなかったら、ひと押しの保存に替える（utsusu.jika）
// 撮ったものは、本人が「もどる」を押すまで画面に残す。渡した先・保存の先で本当に残ったかは、頁からは分からないので、言い切らない
let kyouyuDame = false;
function utsushiB(f, na, shirase) {
  const jika = !!utsusu?.jika,
    k = kyouyuDekiru(f) && !kyouyuDame,
    dame = !k && NAKAMADO,
    n = $('nokosu');
  n.hidden = dame;
  n.disabled = $('miseru').disabled = !!utsusu?.watasuA;
  n.firstChild.textContent = na + (yubi && !jika ? 'に残す' : 'を保存する');
  $('miseru').hidden = !k;
  $('uSoto').hidden = !dame;
  const s =
    shirase ||
    (jika
      ? ''
      : k
        ? `「${na}に残す」を押したら、|つぎの窓で「${na === '写真' ? '画像' : 'ビデオ'}を保存」へ`
        : dame
          ? na === '写真'
            ? '写真を長く押すと、残せます。|残せないときは、|いつものブラウザでどうぞ'
            : 'この窓では、動画を残せません'
          : yubi && na === '写真'
            ? '写真を長く押しても残せます'
            : '');
  $('uHi').replaceChildren(...(s ? nb(s) : []));
}
// かぶせが出ているあいだは、上の帯と下の道具を隠す
const kabuseru = () => {
  const on = !$('fumi').hidden || !$('utsushi').hidden;
  for (const id of ['ue', 'dougu']) $(id).style.visibility = on ? 'hidden' : '';
};
function utsushiHiraku() {
  itaTojiru();
  $('utsushi').hidden = false;
  hiraita($('utsushi'));
  kabuseru();
  $('nokosu').focus({preventScroll: true});
}
function utsushiToji() {
  const v = $('uE').firstChild;
  if (v && v.src) {
    v.pause && v.pause();
    URL.revokeObjectURL(v.src);
  }
  $('uE').replaceChildren();
  $('utsushi').hidden = true;
  kabuseru();
  $(utsusu && !utsusu.s ? 'douga' : 'shatta').focus({preventScroll: true}); // 押した釦へ戻す
  if (utsusu && utsusu.s) shashinSute(utsusu.s);
  utsusu = null;
  setTimeout(tebiki, 1400); // 見ているあいだに出しそびれた手引き
}

// アプリの中の窓で、録ったものを残す口が無いときは、録る前に外のブラウザへ案内する
function madoMiru(na) {
  if (!NAKAMADO || (!kyouyuDame && kyouyuDekiru(new File(['x'], 'x.mp4', {type: 'video/mp4'})))) return true;
  sotoHe(`この窓では、${na}を残せません。`, true);
  return false;
}
// 録っているあいだの釦。「動画」は止める釦になり、「写真」と「御霊」は隠れる（そこに名入れの印が入る）。「しぐさ・歌」は、しぐさと顔だけ使える（danKaku2）。
// 歌といっしょに録っているあいだは、しぐさを替えると歌ごと終わるので、これも休む
function rokuKazari() {
  const naka = rokuA || rokuga.shiageA,
    b = $('douga');
  b.classList.toggle('roku', rokuA);
  b.setAttribute('aria-label', rokuA ? '録るのを止める' : '動画を録る');
  b.disabled = !rokuA && naka;
  $('shatta').disabled = $('bMitama').disabled = naka;
  $('bShigusa').disabled = naka && (rokuTsuzuku || !rokuA);
  $('ne').classList.toggle('roku', naka);
  if (!rokuA) $('dougaJ').textContent = '動画';
}
// 録りはじめる。uta を渡すと（秒）、歌の終わりまで録りつづける
function rokuHajime({uta = 0} = {}) {
  if (rokuA || rokuga.shiageA || !S.hito.length || (!uta && rokuMachi()) || !$('utsushi').hidden || document.hidden || !utsuseru()) return false;
  if (!Rokuga.kata) {
    tsuge('この端末では動画を録れません。|写真でどうぞ', 4, 2);
    return false;
  }
  if (!madoMiru('動画')) return false;
  oto.okosu();
  itaTojiru();
  if (!uta) oto.narasu('rokuA');
  tegotae();
  const k = Math.min(1, 1080 / (ba.w * ba.dpr));
  rokuHajime.hi = ba.hi;
  ba.bai(Math.min(ba.hi, k));
  try {
    rokuga.hajime(ba.canvas, oto.rokuon());
  } catch (e) {
    ba.bai(rokuHajime.hi);
    tsuge('動画を録れませんでした。|写真でどうぞ', 4, 2);
    return false;
  }
  rokuA = true;
  rokuTsuzuku = !!uta || mai.mai;
  rokuMade = uta || (mai.mai && oto.uta ? Math.max(30, oto.uta.sec - oto.utaByou + 2) : ROKU_KAGIRI);
  if (NAIRE()) ba.uwa.shirushi(S.hito.map(h => h.hito.na));
  rokuKazari();
  $('rokuB').textContent = '録っています。もう一度押すと止まります'; // 何秒かは、釦の下に出る
  $('rokuB').hidden = false;
  $('yomiage').textContent = '録りはじめました';
  oboeta('utsushita');
  return true;
}
// 録りおえて、写しの画面へ。sute なら、見せずに捨てる
async function rokuToji(sute) {
  if (!rokuA) return;
  rokuA = false;
  const byou = rokuga.byou,
    uta = rokuTsuzuku;
  itaTojiru(); // 仕上げのあいだに、歌・背景・置き直しを押させない
  $('rokuB').textContent = '仕上げています…';
  $('yomiage').textContent = '録るのを止めました';
  let f = null;
  try {
    const p = rokuga.owari();
    rokuKazari();
    f = await p;
  } catch (e) {}
  rokuTsuzuku = false;
  rokuKazari();
  $('rokuB').hidden = true;
  ba.uwa.shirushi(null);
  oto.rokuYame();
  ba.bai(rokuHajime.hi);
  if (sute === true) return;
  if (mai.mai || uta) utaOwari();
  oto.narasu('rokuB');
  if (S.tokoro === 'kaimaku' && byou < 0.7) return;
  if (byou < 0.7) {
    tsuge('短すぎたようです。|もう一度「動画」を押すまで録れます', 3, 2);
    return;
  }
  if (!f || f.size < 2000) {
    tsuge('動画に仕上げられませんでした。|もう一度お試しください', 4, 3);
    return;
  }
  utsusu = {f};
  const v = el('video', {
    playsinline: true,
    loop: true,
    controls: true,
    autoplay: true,
    'aria-label': '撮った動画',
    // 途中で途切れたものは、ここでは映せないことがある。捨てずに残せるようにしておく
    on: {
      error: () =>
        utsusu && utsusu.f === f && utsushiB(f, '動画', 'この画面では映せない動画になりました。|残せば、ほかの再生アプリでは見られるかもしれません'),
    },
  });
  v.src = URL.createObjectURL(f);
  $('uE').replaceChildren(v);
  $('uS').hidden = true;
  utsushiB(f, '動画');
  utsushiHiraku();
  v.play().catch(() => {});
}
$('shatta').addEventListener('click', toru);
// 録るのか止めるのかは、押しはじめたときの様子で決める（読み上げなどで、押しはじめの知らせが来ないときは、いまの様子で。歌ごと録る支度のあいだから押していた指を、始まってから離しても、止めない）
let dougaOsu = null;
$('douga').addEventListener('pointerdown', () => (dougaOsu = rokuA));
$('douga').addEventListener('click', e => {
  const mae = dougaOsu;
  dougaOsu = null;
  if (e.detail && mae !== null && mae !== rokuA) return;
  oto.okosu();
  if (rokuA) rokuToji();
  else rokuHajime();
});
$('naireB').addEventListener('change', e => {
  OBOE.set('naire', e.target.checked);
  yakinaoshi();
});
$('kiriB').addEventListener('change', e => {
  OBOE.set('kiri34', e.target.checked);
  yakinaoshi();
});
async function nokosuB(bun) {
  const u = utsusu;
  if (!u || !u.f) return;
  const na = u.s ? '写真' : '動画';
  if (!kyouyuDekiru(u.f) || (u.jika && !bun)) {
    hozon(u.f);
    utsushiB(u.f, na, '保存を頼みました。|「ダウンロード」に入ったか、|確かめてください');
    return;
  }
  u.watasuA = true; // 窓は一度にひとつ。返事が来るまで、重ねて押せないように（名札を替えて焼き直しても、釦は戻さない）
  $('nokosu').disabled = $('miseru').disabled = true;
  const r = await kyouyu(u.f, bun);
  u.watasuA = false;
  if (u !== utsusu) return; // 窓が閉じるのを待つあいだに、次を撮っていた
  if (r !== 'dame') {
    utsushiB(u.f, na, r === 'watashita' ? '渡しました。|もう一度えらぶことも、|「もどる」で続けることもできます' : '');
    return;
  }
  // 窓をひらけず、残せていない。残せたとは言わずに、アプリの中の窓なら長押しと、いつものブラウザを、ふつうの窓ならひと押しの保存を案内する
  if (NAKAMADO) kyouyuDame = true;
  else u.jika = true;
  utsushiB(u.f, na, NAKAMADO ? '' : `共有の窓をひらけませんでした。|「${na}を保存する」で|${u.s ? 'どうぞ。|写真を長く押しても残せます' : 'どうぞ'}`);
  $(NAKAMADO ? 'uSoto' : 'nokosu').focus({preventScroll: true});
}
$('nokosu').addEventListener('click', () => nokosuB());
$('miseru').addEventListener('click', () => nokosuB('#月蝕綺譚 #よりしろ'));
$('uSoto').addEventListener('click', () => {
  sotoHe(`ひらき直した先には、いまの${utsusu && utsusu.s ? '写真' : '動画'}は渡せません。撮り直しになります。`, true); // 写しは閉じない。案内を閉じれば、もとの写しに戻る
});
$('uToji').addEventListener('click', utsushiToji);

// ── かぶせの札 ──
let fumiMae = null;
function fumi(...n) {
  fumiMae = document.activeElement;
  $('fumiN').replaceChildren(
    ...n,
    el('button', {
      class: 'maru',
      'aria-label': 'とじる',
      on: {click: fumiTojiru},
      html: '<i><svg width="15" height="15" viewBox="0 0 24 24" stroke="#D9A94C" stroke-width="2.2"><path d="m6 6 12 12M18 6 6 18"/></svg></i>',
    })
  );
  $('fumi').hidden = false;
  hiraita($('fumi'));
  kabuseru();
  $('fumiN').scrollTop = 0;
  const b = $('fumiN').querySelector('.oshi');
  b && b.focus({preventScroll: true});
}
function fumiTojiru() {
  const f = fumi.toji;
  fumi.toji = null;
  $('fumi').hidden = true;
  kabuseru();
  $('fumiN').replaceChildren();
  fumiMae && fumiMae.focus && fumiMae.focus({preventScroll: true});
  f && f(); // この中で次の札を出すことがあるので、片づけたあとに呼ぶ
}
const midashi = s => el('h2', {class: 'midashi', id: 'fumiD'}, s);
const ol = l => el('ol', {}, ...l.map(s => el('li', {}, ...nb(s))));
function tazuneru() {
  const futatsu = typeof (window.DeviceOrientationEvent || {}).requestPermission === 'function';
  fumi(
    midashi('ひらく前に'),
    el(
      'p',
      {},
      futatsu
        ? 'つぎに、端末がふたつ尋ねます。どちらも「許可」を押してください。'
        : 'つぎに、端末がカメラのことを尋ねます。「許可」を押してください。'
    ),
    ol([...(futatsu ? ['動作と方向——|御霊を机に留めるため'] : []), 'カメラ——|机を映すため']),
    el('p', {class: 'chii'}, '映像はこの端末の中だけで使い、どこにも送りません。'),
    oshi('わかった、ひらく', () => {
      OBOE.set('tazuneta', 1);
      fumiTojiru();
      kameraHe();
    })
  );
}
// 「動作と方向」を断られたとき（iPhone）。断った答えは、頁を読み直してもブラウザが覚えているので、直し方まで伝える
function kotowareta() {
  kotowareta.zumi = true;
  const na = /CriOS/.test(UA) ? 'Chrome' : /FxiOS/.test(UA) ? 'Firefox' : /EdgiOS/.test(UA) ? 'Edge' : 'Safari';
  fumi(
    midashi('机に留まりません'),
    el('p', {}, ...nb('「動作と方向」が|許されていないので、|御霊は|画面に留まった|ままになります。|机に立たせるには、|つぎの順でどうぞ。')),
    ol([`${na}をいちど終わらせる`, 'このページをひらき直す', '「カメラをひらく」から、|どちらも「許可」にする']),
    oshi('このまま映す', fumiTojiru),
    oshi(
      'カメラを使わずに会う',
      () => {
        fumiTojiru();
        kamera.tojiru('modoru');
        heyaHe();
      },
      'shizu'
    )
  );
}
// アプリの中の窓（X・LINE など）で開かれているか。カメラや保存を渡してもらえないことがあるので、いつものブラウザへ案内する
const UA = navigator.userAgent,
  IOS = /iPhone|iPad|iPod/.test(UA) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const HAMEKOMI = (() => {
  try {
    return window.self !== window.top;
  } catch (e) {
    return true;
  }
})();
const NAKAMADO =
  /\bLine\/|Instagram|FBA[NV]|Twitter|TikTok|musical_ly|Bytedance|Discord|; wv\)/.test(UA) ||
  (/iPhone|iPad|iPod/.test(UA) && !/Safari\//.test(UA) && !navigator.standalone);
// 写す口が無い窓で、手で写してもらうための欄。中身はえらんだ状態で出す
function jiran(b, s, na, rows) {
  const t = el('textarea', {readonly: true, rows, 'aria-label': na});
  t.value = s;
  b.replaceWith(t);
  t.focus({preventScroll: true});
  t.setSelectionRange(0, s.length);
}
// ページのリンクを写すボタン
const jushoB = u =>
  oshi(
    'このページのリンクを写す',
    async e => {
      const b = e.currentTarget;
      try {
        await navigator.clipboard.writeText(u);
        b.firstChild.textContent = '写しました';
      } catch (_) {
        jiran(b, u, 'このページのリンク', 2);
      }
    },
    'shizu'
  );
// nokoru: 札を閉じれば、いまの場（撮ったもの）に戻れるとき。場を替える釦は出さない
function sotoHe(wake = 'この窓には、カメラが渡されません。', nokoru) {
  const soto = IOS ? 'Safari' : 'Chrome',
    u = location.href.split('#')[0],
    w = S.waku ? '#' + S.waku.key : '';
  const saki = /\bLine\//.test(UA)
    ? u + (u.includes('?') ? '&' : '?') + 'openExternalBrowser=1' + w
    : IOS
      ? 'x-safari-' + u + w
      : `intent://${u.replace(/^https?:\/\//, '')}#Intent;scheme=https;package=com.android.chrome;end`;
  fumi(
    midashi(`${soto}でどうぞ`),
    el('p', {}, `いまは、アプリの中の小さな窓でひらいています。${wake}`),
    oshi(`${soto}でひらく`, () => {
      location.href = saki;
    }),
    jushoB(u + w),
    el('p', {class: 'chii'}, `ひらかないときは、画面の隅の「…」や「共有」から「${IOS ? 'Safariで開く' : 'ブラウザで開く'}」をえらんでください。`),
    ...(nokoru
      ? [oshi('とじる', fumiTojiru, 'shizu')]
      : [
          oshi(
            'カメラを使わずに会う',
            () => {
              fumiTojiru();
              heyaHe();
            },
            'shizu'
          ),
        ])
  );
}
function komatta(r) {
  if (NAKAMADO && r !== 'tsukaichu') {
    sotoHe();
    return;
  }
  const heyaB = oshi(
      'カメラを使わずに会う',
      () => {
        fumiTojiru();
        heyaHe();
      },
      'shizu'
    ),
    mou = oshi('もう一度ひらく', () => {
      fumiTojiru();
      if (S.tokoro === 'kamera') saikai();
      else kameraHe();
    });
  if (HAMEKOMI && (r === 'kyohi' || r === 'nai')) {
    // ほかの頁にはめ込まれた枠。親の頁が許さないかぎり、端末の設定では直らない
    const u = location.href.split('#')[0] + (S.waku ? '#' + S.waku.key : '');
    fumi(
      midashi('枠の中ではひらけません'),
      el('p', {}, 'いまは、ほかのページにはめ込まれた枠の中です。この枠には、カメラが渡されません。よりしろのページを直にひらくと使えます。'),
      oshi('よりしろのページをひらく', () => {
        window.open(u, '_blank', 'noopener');
      }),
      jushoB(u),
      heyaB
    );
  } else if (r === 'kyohi')
    fumi(
      midashi('カメラが閉じています'),
      el('p', {}, 'このページに、カメラの許しが出ていません。'),
      ol(
        IOS
          ? ['アドレス欄の左の印|（ぁあ・≡）を押す', '「Webサイトの設定」をひらく', '「カメラ」を「許可」にする', 'ページを読み込み直す']
          : ['アドレス欄の左の印を押す', '「カメラ」を「許可」にする', 'ページを読み込み直す']
      ),
      oshi('ページを読み込み直す', () => location.reload()),
      heyaB
    );
  else if (r === 'machi')
    fumi(
      midashi('返事を待っています'),
      el('p', {}, '端末の問いかけが出ていたら「許可」を押してください。出ていなければ、もう一度ひらいてみてください。'),
      mou,
      heyaB
    );
  else if (r === 'tsukaichu')
    fumi(
      midashi('カメラがふさがっています'),
      el('p', {}, 'ほかのページやアプリがカメラを使っているようです。そちらを閉じてから、もう一度どうぞ。'),
      mou,
      heyaB
    );
  else
    fumi(
      midashi('カメラが見つかりません'),
      el('p', {}, 'この端末かこの窓では、カメラを使えないようです。背景の中でなら、同じように会えます。'),
      heyaB
    );
}
function chou() {
  const o = el(
    'label',
    {class: 'kiri'},
    el('input', {
      type: 'checkbox',
      ...(oto.on ? {checked: true} : {}),
      on: {
        change: e => {
          oto.okosu();
          oto.setOn(e.target.checked);
          OBOE.set('oto', e.target.checked);
          if (!e.target.checked) {
            // 支度をしている歌は、音の無いまま始めない。来てから歌う約束も終わり（残すと、着いたときに音を戻して歌いだす）
            utaMachiYame();
            if (utau.machi) utaOwari(false);
          }
          if (e.target.checked) oto.narasu('suzu');
        },
      },
    }),
    el('i'),
    '声と音'
  );
  const L = (na, u) => el('a', {href: u, target: '_blank', rel: 'noopener'}, na);
  fumi(
    midashi('手引き'),
    ol([
      '札を机や床に合わせて|「ここに呼ぶ」',
      '触れるとこたえ、|頭はなでられます',
      '縁のあるふたりを並べると、|話しはじめます',
      '画面の中の机に触れると、|そこまで歩きます',
      '体をつまむと動かせます。|二本指で大きさと向き',
      '「写真」で一枚。「動画」は|押すと録りはじめ、|もう一度で止まります（60秒まで）',
      '「しぐさ・歌」の「歌と舞」で、|歌って舞います。|はじめから終わりまで、|動画にも録れます',
    ]),
    el('div', {style: 'margin-top:14px'}, o),
    el('p', {class: 'chii', style: 'margin-top:2px'}, '音が出ないときは、端末の消音も確かめてください。'),
    ...(S.tokoro === 'kamera'
      ? [
          oshi(
            '背景の中で会う',
            () => {
              fumiTojiru();
              const w = S.waku || (S.nushi && S.nushi.waku);
              modoru();
              if (w) S.waku = w;
              heyaHe();
            },
            'shizu'
          ),
        ]
      : S.tokoro === 'heya'
        ? [
            oshi(
              'カメラをひらく',
              () => {
                fumiTojiru();
                modoru();
                kameraMae();
              },
              'shizu'
            ),
          ]
        : []),
    el('h3', {}, 'うまく留まらないとき'),
    el(
      'p',
      {class: 'chii'},
      '模様や物のある、明るい所が得意です。まっさらな白い机、同じ柄が続く布やタイル、鏡やガラス、暗い所は苦手です。御霊の近くに本や小物を置くと、ぐっと落ち着きます。ずれたり、すべって見えたりしたら、「しぐさ・歌」の「置き方」から置き直せます。'
    ),
    el('h3', {}, 'この道具について'),
    el(
      'p',
      {class: 'chii'},
      '『月蝕綺譚 -Luna Occulta-』（Studio\u00a0VIBE／CryptoNinja 外伝）の二次創作です。公式とは関係ありません。御霊の姿・背景・歌は、公式が配っている素材をガイドラインの範囲で使っています。'
    ),
    el(
      'p',
      {class: 'chii'},
      '御霊の3D・歌・背景：『月蝕綺譚』公式の素材蔵（3Dフィギュア：シャックさん）／咲耶・於兎・柴・紫苑・トバリ・アトザ・カルマ・ヤーマの3D：月蝕綺譚 © Studio\u00a0VIBE／CC BY 4.0（改変あり）／動き：Quaternius（CC0）。声は、公式の声の見本をもとに作った合成音声です。見本を使えない御霊は、性格の説明から起こした見立ての声です。公式の声優・配役ではありません。'
    ),
    el(
      'p',
      {class: 'chii'},
      '机に留める仕組み「礎」、効果音、画面は自作です。カメラの映像は、この端末の外へ出ません。写真や動画も、ひとりでに送ることはありません。'
    ),
    el(
      'div',
      {class: 'tsunagi'},
      L('二次創作ガイドライン', 'https://vibe.co.jp/luna-occulta/fanworks'),
      L('作り方と素材', 'https://github.com/hiroHGxx/yorishiro')
    ),
    el('p', {class: 'chii', style: 'margin:0;color:#9D93B5'}, `版 ${HAN}`),
    el('button', {class: 'moji', on: {click: hikaeB}}, '調子の控えを写す（うまく動かないとき）'),
    oshi('とじる', fumiTojiru, 'shizu')
  );
}
// 調子の控え: うまく動かないとき、そのまま貼って渡せる一枚。端末の種類と、足あとだけ。写った物は入れない
function hikae() {
  const g = ba.r.getContext(),
    x = g.getExtension('WEBGL_debug_renderer_info'),
    k = kamera,
    mado = [navigator.standalone && 'ホーム画面から', NAKAMADO && 'アプリの中の窓', HAMEKOMI && '枠の中'].filter(Boolean).join('・') || 'ふつうの窓';
  return [
    `よりしろ 調子の控え（版 ${HAN}）`,
    UA,
    `画面 ${innerWidth}x${innerHeight} ×${devicePixelRatio}　描く画素 ${ba.canvas.width}x${ba.canvas.height}　${mado}`,
    `絵 ${x ? g.getParameter(x.UNMASKED_RENDERER_WEBGL) : '？'}　動画 ${Rokuga.kata || 'なし'}　端末のAR ${arAru() ? 'あり' : 'なし'}`,
    `礎 ${k.jotai} 質${k.shitsu.toFixed(2)} 点${k.tenN || 0} 高さ${k.pos.y.toFixed(2)}m 画角${k.fovLong.toFixed(1)} 計算${k.shirabe.ms.toFixed(1)}ms ${k.shirabe.koma}コマ 明るさ${k.akari.l.toFixed(2)}`,
    `速さ（30秒ごと。1秒の枚数/いちばん遅い一コマms） ${hayasa.join(' ') || 'まだ'}`,
    '足あと（ひらいてからの秒）',
    ...ashiato(),
  ].join('\n');
}
async function hikaeB(e) {
  const b = e.currentTarget,
    s = hikae();
  try {
    await navigator.clipboard.writeText(s);
    b.textContent = '写しました。そのまま貼って送れます';
  } catch (_) {
    jiran(b, s, '調子の控え', 8);
  }
}
// 足あとには、替わったことだけを書き留める。速さは30秒ごとにひとつ
const hayasa = [],
  tome = {t: 0, n: 0, s: 0, osoi: 0, mae: {}};
function kakitome(nama) {
  tome.n++;
  tome.s += nama;
  tome.osoi = Math.max(tome.osoi, nama);
  if (tome.s > 3e4) {
    hayasa.push(`${Math.round((tome.n / tome.s) * 1000)}/${Math.round(tome.osoi)}`);
    if (hayasa.length > 40) hayasa.shift();
    tome.n = tome.s = tome.osoi = 0;
  }
  if ((tome.t += nama) < 250) return;
  tome.t = 0;
  const ima = {
    場: S.tokoro + (S.dan ? '/' + S.dan : ''),
    御霊: S.hito.map(m => m.waku.key).join('・') || 'なし',
    礎: kamera.aita ? kamera.jotai + (kamera.sensorNai ? ' 傾きなし' : '') : 'とじている',
    音: oto.c ? oto.c.state + (oto.on ? '' : ' 切') : 'まだ',
    画素の倍率: ba.hi,
  };
  for (const k in ima)
    if (tome.mae[k] !== ima[k]) {
      tome.mae[k] = ima[k];
      ato(`${k} ${ima[k]}`);
    }
}
// 絵の土台（WebGL）が落ちて、三秒たっても戻らなければ、止まった画面のまま黙らない。ほかの札が出ているあいだは待つ
function ochitaMiru(dt) {
  if (rokuA) rokuToji(); // 止まった絵を録りつづけない。ここまでの分は残す
  ba.ochita += dt;
  if (ba.ochita < 3 || !$('fumi').hidden || !$('utsushi').hidden || rokuga.shiageA) return;
  if (mai.mai || utau.machi) utaOwari(false);
  fumi(
    (ochitaMiru.na = midashi('絵が止まりました')),
    el('p', {}, '端末の都合で、3Dを描けなくなりました。少し待つと戻ることがあります。戻らないときは、ひらき直すと、また会えます。'),
    oshi('ひらき直す', () => location.reload())
  );
  fumi.toji = () => {
    if (ba.ochita) ba.ochita = 1e-3;
  };
}
ba.canvas.addEventListener('webglcontextrestored', () => ochitaMiru.na && ochitaMiru.na.isConnected && fumiTojiru()); // 別の札に替わっていたら、それは閉じない
const kameraMae = () => {
  oto.okosu();
  if (NAKAMADO && !kameraMae.soto) {
    kameraMae.soto = true; // 案内は一度。もう一度押されたら、この窓のまま試す
    sotoHe();
  } else if (OBOE.get('tazuneta') || !yubi) kameraHe();
  else tazuneru();
};

// ── 端末のARへ渡す ──
async function arHe(m) {
  if (!S.hito.includes(m)) return;
  if (NAKAMADO) {
    sotoHe('この窓からは、端末のARへ渡せません。', true);
    return;
  }
  utaOwari(false);
  // 撮影の口はひとつしかないので、渡すあいだは閉じる。戻ってきたときの札は、先に出しておく（戻った合図が来ないことがある）
  const akeru = () => {
    if (!kamera.aita) return;
    S.hanashita = kamera.mie();
    kamera.tojiru();
    okaeri('ARへ渡しているあいだ、カメラを閉じていました。');
  };
  const mi = el('i'),
    b = oshi('支度しています…', () => {}, 'omo', {disabled: true});
  let url = null;
  fumi(
    midashi('端末のARで置く'),
    el('p', {}, `${m.hito.na}の姿を、端末のARへ写しています。`),
    el('div', {class: 'michi', style: 'margin:16px 0 0'}, mi),
    b,
    ol([
      '「ARで見ますか」と尋ねられたら、|見るほうをえらぶ', // 新しい iOS は、ひらく前にいちど尋ねる
      'ひらいたら、|画面の上の「AR」をえらぶ',
      '床や机に向けると立ちます。|つまむと大きさが変わります',
      '左上の ✕ で戻ります',
    ])
  );
  let yame = false;
  const ac = new AbortController();
  arHe.ima = true;
  fumi.toji = () => {
    yame = true;
    ac.abort(); // 閉じたら、写しかけの計算もやめる
    arHe.ima = false;
    setTimeout(() => url && URL.revokeObjectURL(url), 60000);
    if (S.hanashita && S.tokoro === 'kamera' && !kamera.aita) okaeri('席を外しているあいだ、カメラを閉じていました。');
  };
  try {
    const f = await watasu.junbi(m, {
      signal: ac.signal,
      onProgress: v => {
        mi.style.width = Math.round(v * 100) + '%';
      },
    });
    if (yame) return;
    url = URL.createObjectURL(f);
    mi.style.width = '100%';
    const n = oshi('ARをひらく', () => {
      fumiTojiru();
      akeru();
      watasu.hiraku(url);
    });
    b.replaceWith(n);
    n.focus({preventScroll: true});
  } catch (e) {
    if (!yame) {
      console.error(e);
      fumiTojiru();
      tsuge('ARへ渡せませんでした。|もう一度お試しください', 5, 3);
    }
  }
}

// ── 釦 ──
document.addEventListener(
  'click',
  e => {
    if (!e.isTrusted) return; // 指で押したときだけ。手ごたえを借りるための隠し釦（tegotae）では鳴らさない
    const b = e.target.closest && e.target.closest('button,label,a');
    if (!b) return;
    oto.okosu();
    const s = b.dataset ? b.dataset.oto : '';
    if (s !== '-' && !['shatta', 'douga'].includes(b.id)) oto.narasu(s || 'osu');
  },
  true
);
$('hiraku').addEventListener('click', kameraMae);
$('heyaE').addEventListener('click', heyaHe);
$('yobu').addEventListener('click', yobu);
$('yame').addEventListener('click', oriru);
$('modoru').addEventListener('click', modoru);
$('chouB').addEventListener('click', chou);
$('bShigusa').addEventListener('click', () => itaHiraku('itaS'));
$('bMitama').addEventListener('click', () => itaHiraku('itaM'));
$('erabuB').addEventListener('click', () => itaHiraku('itaM'));
for (const b of document.querySelectorAll('[data-toji]')) b.addEventListener('click', itaTojiru);
// 札や写しは、指を離した瞬間にもひらくし（画面に触れたとき）、指を置いている途中にもひらく（録画の上限・カメラを切られたとき）。
// 出る前から押していた指の「クリック」を、出たばかりの自分が受けると、札の外なら閉じ、釦の上なら押されてしまう（撮ったものを捨てる・カメラをひらく）。
// その上で押しはじめた一押しだけを受け取る。何秒たったかでは決めない。鍵盤や読み上げの一押し（detail が 0）は通す
function hiraita(n) {
  n.oshita = false;
}
for (const n of [$('fumi'), $('utsushi')]) {
  n.addEventListener('pointerdown', () => (n.oshita = true), true);
  n.addEventListener(
    'click',
    e => {
      if (!e.detail || n.oshita) return;
      e.preventDefault();
      e.stopPropagation();
    },
    true
  );
}
$('fumi').addEventListener('click', e => {
  if (e.target === $('fumi')) fumiTojiru();
});
document.addEventListener('keydown', e => {
  if (e.key === 'Escape') {
    if (!$('fumi').hidden) fumiTojiru();
    else if (!$('utsushi').hidden) utsushiToji();
    else itaTojiru();
  }
  if (e.key === 'Tab') {
    const k = !$('fumi').hidden ? $('fumi') : !$('utsushi').hidden ? $('utsushi') : null;
    if (!k) return;
    const f = [...k.querySelectorAll('button:not([disabled]),a,input,video')].filter(x => (x.type === 'checkbox' ? x.parentElement : x).offsetParent);
    if (!f.length) return;
    const a = document.activeElement;
    if ((e.shiftKey && a === f[0]) || !k.contains(a)) {
      e.preventDefault();
      f[f.length - 1].focus();
    } else if (!e.shiftKey && a === f[f.length - 1]) {
      e.preventDefault();
      f[0].focus();
    }
  }
});

// 裏に回ったら、カメラはすぐ手放す。戻っても勝手には開かない（iPhone は指で触れないと開けない）
document.addEventListener('visibilitychange', () => {
  ato(document.hidden ? '裏へ回った' : '表へ戻った');
  if (document.hidden) {
    yubiYame();
    utaMachiYame();
    if (rokuA) rokuToji();
    if (mai.mai || utau.machi) utaOwari(false); // まだ支度の途中の歌も、やめる（裏で始まったり、戻ってから「届かなかった」と告げたりしない）
    if (kamera.aita) {
      S.hanashita = kamera.mie();
      kamera.tojiru('ura');
    }
  } else if (S.hanashita && S.tokoro === 'kamera' && !saikai.ima) okaeri('席を外しているあいだ、カメラを閉じていました。');
});
// 使っている途中で、端末の側からカメラを切られた（ほかのアプリが使いはじめた・頁の設定で止めた）。画面が止まったまま黙らない
kamera.owatta = (riyuu, mie) => {
  if (riyuu !== 'kireta' || S.tokoro !== 'kamera' || document.hidden) return;
  utaMachiYame();
  if (rokuA) rokuToji();
  if (mai.mai || utau.machi) utaOwari(false);
  S.hanashita = mie;
  okaeri('ほかのアプリがカメラを使いはじめたか、ページの設定で止められたようです。', 'カメラが閉じました');
};
// 戻ってきたときの札。カメラをひらくのは「カメラをひらく」だけ。× や札の外で閉じたら、カメラも閉じたままにしておく
function okaeri(s, na = 'おかえりなさい') {
  if (okaeri.ima || arHe.ima) return; // ARの支度の札が出ているあいだは、それを閉じたあとで出す（arHe）
  if (rokuA || rokuga.shiageA || !$('utsushi').hidden) {
    okaeri.ato = [s, na]; // 録ったものを仕上げている・見せているあいだは、写しを閉じたあとで出す（koma）
    return;
  }
  okaeri.ato = null;
  okaeri.ima = true;
  fumi(
    midashi(na),
    el('p', {}, s),
    oshi('カメラをひらく', () => {
      fumiTojiru();
      saikai();
    }),
    oshi(
      'はじめの画面へ',
      () => {
        fumiTojiru();
        modoru();
      },
      'shizu'
    )
  );
  fumi.toji = () => {
    okaeri.ima = false;
  };
}
// カメラが閉じたまま、札も閉じてあるとき（断られたあとも）。止まった映像のまま写真を撮らせず、画面かシャッターに触れたら、もう一度たずねる
const TOJITA = 'カメラを閉じています。|画面に触れると、ひらき直せます',
  tojita = () => S.tokoro === 'kamera' && !kamera.aita;
function tojitaFureta(s = 'カメラを閉じたままにしていました。ひらくと、続きから遊べます。') {
  if (!saikai.ima) okaeri(s, 'ひらき直しますか');
}
addEventListener('pagehide', () => {
  if (!kamera.aita) return;
  S.hanashita = kamera.mie();
  kamera.tojiru('ura');
});
// よその頁から「戻る」で帰ってきた（頁がそのまま残っていた）とき。表へ戻った知らせが来ない端末もある
addEventListener('pageshow', e => {
  if (e.persisted && S.hanashita && S.tokoro === 'kamera' && !saikai.ima) okaeri('席を外しているあいだ、カメラを閉じていました。');
});
async function saikai() {
  oto.okosu();
  const ima = (saikai.ima = {}); // ひらき直している途中。裏へ回って戻っても、札を重ねない（kamera が、そのままひらき直す）
  let r = 'yame';
  try {
    const y = await Kamera.yurushi();
    S.kotowari = y === 'dame';
    if (S.tokoro === 'kamera') r = await kamera.hiraku(); // 待つあいだに、はじめの画面へ戻っていたら、ひらかない
  } finally {
    if (saikai.ima === ima) saikai.ima = null;
  }
  if (r !== 'ok') {
    if (r !== 'yame') komatta(r);
    return;
  }
  ba.shiku('utsuru');
  S.hikitsugi = S.hanashita && {...S.hanashita, naka: true};
  S.hanashita = null;
}

// ── 寸法 ──
let gaso = 0; // 測ったときの、画素の細かさ
function hakaru() {
  const w = $('ne').clientWidth,
    h = $('ne').clientHeight;
  if (!w || !h) return;
  if (rokuA && (w !== ba.w || h !== ba.h)) rokuToji(); // 録っている途中で画面の形が替わると、動画が壊れるので、そこまでで仕上げる
  const muki = w !== ba.w; // 持ち替えた
  gaso = devicePixelRatio;
  ba.resize(w, h, Math.min(gaso || 1, yubi ? 2.5 : 2));
  const c = getComputedStyle($('ue'));
  ba.uwa.ue = (parseFloat(c.paddingTop) || 6) + 50;
  ba.uwa.ueS = (parseFloat(c.paddingTop) || 6) + 2;
  ba.uwa.shita = 122 + (parseFloat(getComputedStyle($('dougu')).paddingBottom) || 12) - 12;
  kaimakuOki();
  if (!$('itaS').hidden || !$('itaM').hidden) itaHakaru(); // 板の出る所は、縦と横で替わる
  if (S.tokoro === 'heya' && S.hito.length) {
    heya.update(0, ba.cam, true);
    ichiAwase();
    if (!muki) return;
    yubiYame(); // 前の向きでつまんだ所は、もう指の下に無い
    heyaSugu();
  }
}
// 開幕の立ち位置を、文字と釦の空きに合わせる
const KAI = {...HEYA_BY.yoi, migi: 1e4}; // migi: ここより右は、横長の画面の文字と釦（px）
function kaimakuOki() {
  const k = $('kaimaku');
  if (S.tokoro !== 'kaimaku' || k.hidden) return;
  const s = k.querySelector('.shita').getBoundingClientRect(),
    y = hiroi.matches;
  const ue = Math.max(26, ba.h * 0.045),
    shita = y ? ba.h * 0.86 : s.top + 40;
  KAI.ashi = [y ? clamp((s.left + ba.w * 0.1) / 2 / ba.w, 0.28, 0.4) : 0.545, shita / ba.h];
  KAI.migi = y ? s.left : ba.w;
  KAI.ok = clamp((shita - ue) / ba.h / 1.13, 0.2, 0.62);
  KAI.hor = 0.3;
}
new ResizeObserver(hakaru).observe($('ne'));
addEventListener('orientationchange', () => setTimeout(hakaru, 300));

// 端末の傾きで、背景をわずかに見まわす
addEventListener('deviceorientation', e => {
  if (S.tokoro === 'kamera' || e.gamma === null) return;
  const k = S.katamuki0 || (S.katamuki0 = {g: e.gamma, b: e.beta});
  k.g += (e.gamma - k.g) * 0.01;
  k.b += (e.beta - k.b) * 0.01;
  heya.katamuku((e.gamma - k.g) / 22, (e.beta - k.b) / 22);
});
addEventListener('pointermove', e => {
  if (e.pointerType === 'mouse' && S.tokoro !== 'kamera') heya.katamuku((e.clientX / innerWidth) * 2 - 1, (e.clientY / innerHeight) * 2 - 1);
});

// 礎の原点が替わったとき（持ち替え・カメラの開き直し）、御霊の並びを、いま見ている所へ引き継ぐ。mannaka なら並びの中心を見ている所へ
const mieru = (p, q) => {
  const f = new THREE.Vector3(0, 0, -1).applyQuaternion(q),
    y = Math.atan2(-f.x, -f.z);
  const d = f.y < -0.08 ? Math.min(1.2, -p.y / f.y) : 0.7;
  return {x: p.x + f.x * d, z: p.z + f.z * d, y};
};
function hikkoshi(a, b, mannaka) {
  // 置き直しの途中の一人も数える（やめたときに立ちなおす、もとの所を持っている）
  // 「替わる」の途中で空いている所（S.ato）も、次の一人が立つので動かす
  const H = [...S.hito, S.okinaosu && S.matsu, S.ato].filter(Boolean);
  if (!H.length) return;
  const o = mieru(a.p, a.q),
    n = mieru(b.p, b.q),
    d = n.y - o.y,
    c = Math.cos(d),
    s = Math.sin(d);
  if (mannaka) {
    o.x = H.reduce((v, m) => v + m.ne.position.x, 0) / H.length;
    o.z = H.reduce((v, m) => v + m.ne.position.z, 0) / H.length;
  }
  for (const m of H) {
    const x = m.ne.position.x - o.x,
      z = m.ne.position.z - o.z;
    m.ne.position.x = n.x + x * c + z * s;
    m.ne.position.z = n.z - x * s + z * c;
    m.muki += d;
    m.ne.rotation.y += d;
  }
  S.mato = null;
  S.akariMuki = (S.akariMuki || 0) + d;
  akariAwase();
}
kamera.utsutta = a => {
  S.hikitsugi = a;
};

// ── 毎コマ ──
let mae = 0,
  ashiT = 0,
  hazure = 0;
const hakaT = {n: 0, s: 0, i: 0};
function koma(t) {
  requestAnimationFrame(koma);
  if (document.hidden) {
    mae = t;
    return;
  }
  komaN++;
  const nama = t - mae,
    dt = clamp(nama / 1000, 0.001, 0.05),
    jitsu = Math.min(nama / 1000, 0.25); // 見張りの秒は、遅い端末でも本当の秒で数える（一度の引っかかりでは、進みすぎない）
  mae = t;
  kakitome(nama);
  if (devicePixelRatio !== gaso && !rokuA && !utsusu) hakaru(); // 画素の細かさだけが替わる（窓を別の画面へ動かす・頁を拡大する）と、大きさの見張りは呼ばれない
  if (okaeri.ato && !rokuA && !rokuga.shiageA && $('utsushi').hidden) {
    const a = okaeri.ato;
    okaeri.ato = null;
    if (S.hanashita && S.tokoro === 'kamera' && !kamera.aita) okaeri(...a);
  }
  if (ba.ochita) ochitaMiru(jitsu);
  if (tsugeT > 0 && (tsugeT -= dt) <= 0) tsugeKesu();
  // カメラ
  ba.utsuru.material.uniforms.uUsu.value += ((tojita() ? 0.5 : 0) - ba.utsuru.material.uniforms.uUsu.value) * (1 - Math.exp(-dt * 6)); // 閉じているあいだは、いまの映像ではないと分かるように、暗くしておく
  if (tojita() && !saikai.ima && $('fumi').hidden && $('utsushi').hidden) tsuge(TOJITA, 1, 3);
  else if (kamera.aita) tsugeKesu(TOJITA);
  if (S.tokoro === 'kamera') {
    kamera.miharu(jitsu);
    kamera.awaseru(ba.cam); // 閉じているあいだは、最後の姿勢のまま
    if (S.hikitsugi && kamera.ima) {
      const a = S.hikitsugi,
        b = {...kamera.mie(), naka: a.naka};
      hikkoshi(a, b, a.naka);
      S.hikitsugi = kamera.jotai === 'hajime' ? b : null;
    } // 開き直し・持ち替えのあと、机をつかむまでは見ている所に付いてくる
    if (kamera.akari.atarashii) {
      kamera.akari.atarashii = false;
      ba.terasu(kamera.akari.l, kamera.akari.rgb);
    }
    if (S.dan === 'oku') matoUpdate(dt);
    annai(jitsu);
  } else {
    heya.ima = S.tokoro === 'kaimaku' ? KAI : HEYA_BY[S.heya];
    heya.take = TAKE_KAIMAKU;
    heyaMeate();
    heya.update(dt, ba.cam, yurui.matches);
  }
  // 御霊
  if (te && te.dan === 'motsu' && te.saki) {
    const p = te.m.ne.position,
      k = 1 - Math.exp(-dt * 16);
    p.x += (te.saki[0] - p.x) * k;
    p.z += (te.saki[1] - p.z) * k;
    akariAwase();
  }
  utaMachiMiru();
  kasanariMiru();
  itaMiru();
  mai.update();
  engiSusumu(dt);
  let aruiteru = false;
  for (const m of [...S.hito, ...S.kaeru]) {
    m.update(dt, ba.cam);
    if (m.saki) {
      aruiteru = true;
      if ((m.ashiT = (m.ashiT || 0) - dt) <= 0) {
        m.ashiT = m.saki.run ? 0.19 : 0.27;
        m.ashiK = !m.ashiK;
        oto.narasu('ashi', m.ashiK ? 1 : 0);
      }
    }
    if (m.tsuita) {
      m.tsuita = false;
      akariAwase();
    }
    if (m.chakuchi) {
      m.chakuchi = false;
      oto.narasu('chaku');
      tegotae();
      akariAwase();
      m.kao.set('H', 1.2);
    }
    if (m.damatte > 0) m.damatte -= dt;
    if (
      m.sasoi > 0 &&
      !mai.mai &&
      !m.shigusaId &&
      !m.saki &&
      !m.tsumande &&
      !te &&
      S.dan === 'iru' &&
      !oto.koeIma.has(m) &&
      $('utsushi').hidden &&
      (m.sasoi -= dt) <= 0 &&
      m === S.nushi
    ) {
      iu(m, 3);
      const k = {D: 'koshi', N: 'koshi', H: 'banzai', O: 'banzai', S: 'kyoshu', K: 'yubi', Y: 'hoho'}[m.hito.kao[3]] || 'kyoshu';
      if (m.dekiru(k)) {
        m.shigusa(k);
        yasumu(m, 5);
      }
    }
    m.teppen(_v).project(ba.cam);
    const x = (_v.x * 0.5 + 0.5) * ba.w,
      y = (-_v.y * 0.5 + 0.5) * ba.h,
      soto = _v.z > 1 || x < -30 || x > ba.w + 30 || y > ba.h + 20 || y < -ba.h * 0.4;
    _v.copy(m.ne.position).project(ba.cam);
    ba.uwa.yoseru(m, x, y, dt, !soto && m.miesou > 0.5, (-_v.y * 0.5 + 0.5) * ba.h);
  }
  engiJutsu();
  if (aruiteru) akariAwase();
  {
    let r = 0;
    ba.uwa.atama = [];
    ba.uwa.aki = !tsugeIma;
    for (const m of S.hito) {
      const han = atamaHani(m, ba.cam) * 0.5 * ba.w,
        x = (_v.x * 0.5 + 0.5) * ba.w;
      r = Math.max(r, x);
      ba.uwa.atama.push([x, (0.5 - _v.y * 0.5) * ba.h, han]);
    }
    ba.uwa.shiUpdate(dt, r + ba.h * 0.3);
    if (S.tokoro === 'heya') kaoHakaru(ba.cam, heya.mx * heya.yk, heya.mz * heya.yk, heya.yori / heya.hiki);
  }
  if (rokuA) {
    const b = rokuga.byou;
    $('rokuM').setAttribute('stroke-dasharray', `${Math.min(100, (b / rokuMade) * 100)} 100`);
    const j = `${Math.floor(b / 60)}:${String(Math.floor(b % 60)).padStart(2, '0')}`;
    if ($('dougaJ').textContent !== j) $('dougaJ').textContent = j;
    // 歌ごと録っているときは、歌が終わったところで仕上げる（oto.utaOwari）。電話などで音だけが少し止まっても、歌の途中で切らない
    if (b >= rokuMade + (rokuTsuzuku && oto.uta ? 15 : 0) || rokuga.tomatta) rokuToji();
  }
  ba.egaku(dt);
  // 重いときは、画素を少しずつ粗くする
  if (!rokuA && nama < 200) {
    hakaT.s += nama;
    if (++hakaT.n >= 70) {
      const a = hakaT.s / hakaT.n;
      hakaT.n = hakaT.s = 0;
      karuku(a);
      shirabeA = a;
    }
  }
  if (shirabeOn) shirabe();
}
let shirabeA = 0;
const karu = {dan: 0, mae: 0, kotei: false, matsu: 2};
function karuku(a) {
  if (karu.matsu-- > 0 || karu.kotei) return;
  if (karu.tameshi) {
    karu.tameshi = false;
    if (a > karu.mae * 0.93) {
      karu.dan--;
      karu.kotei = true;
      ba.bai([1, 0.85, 0.72, 0.6][karu.dan]);
      return;
    }
  }
  if (a > 24 && karu.dan < 3) {
    karu.mae = a;
    karu.dan++;
    karu.tameshi = true;
    karu.matsu = 1;
    ba.bai([1, 0.85, 0.72, 0.6][karu.dan]);
  }
}

// 札の置き場: 画面のまん中の、その先の机
function matoUpdate(dt) {
  // 見失っているあいだは、置かせない（礎が知らない所に立たせると、もう戻れない）。まっさらな面だけは、いつまで待っても見つからないので、傾きだけで置けるようにしておく
  const muji = (matoUpdate.muji = kamera.moyou < (matoUpdate.muji ? 0.3 : 0.22)),
    j = kamera.jotai;
  // まだだれも居ないのに見失った（置く前に、別の机へ移った）。前の机に戻ってもらわなくてよいように、いま見えている所から始め直す
  matoUpdate.mayoi = j === 'mishinau' && !muji && !S.hito.length && !kamera.sensorNai ? (matoUpdate.mayoi || 0) + dt : 0;
  if (matoUpdate.mayoi > 1) {
    matoUpdate.mayoi = 0;
    kamera.kuminaosu();
  }
  // 電話を横にすると縦の画角が狭いので、足もとを下げて、頭の入る分を空けておく
  const y = yukaTen(ba.w / 2, ba.h * (ba.w > ba.h ? 0.64 : 0.46)),
    jun = kamera.sensorNai || (j !== 'hajime' && j !== 'yameta' && (j !== 'mishinau' || muji)),
    d = y ? Math.hypot(y.x - ba.cam.position.x, y.z - ba.cam.position.z) : 9,
    ok = y && jun && d < 1.7 && (S.matsu || eranda);
  if (ok) {
    [y.x, y.z] = yokeru(y.x, y.z, S.take, null, S.mato);
    const muki = Math.atan2(ba.cam.position.x - y.x, ba.cam.position.z - y.z),
      k = 1 - Math.exp(-dt * 13);
    if (!S.mato) {
      S.mato = {x: y.x, z: y.z, muki};
    } else {
      S.mato.x += (y.x - S.mato.x) * k;
      S.mato.z += (y.z - S.mato.z) * k;
      let a = muki - S.mato.muki;
      a -= Math.round(a / Math.PI / 2) * Math.PI * 2;
      S.mato.muki += a * k;
    }
    ba.fuda.oku(S.mato.x, S.mato.z, S.mato.muki, S.take);
  } else if (S.mato) {
    S.mato = null;
    ba.fuda.shimau();
  }
  if (!!S.mato !== matoUpdate.mae) {
    matoUpdate.mae = !!S.mato;
    okuKoushin();
    if (S.mato) for (const k of ['hajime', 'ue']) tsugeKesu(ANNAI[k][0]);
  }
}
// 留まりにくいときの、ひとこと（[言葉, 出している秒, 何回つづいたら出すか（0.3秒ごと）]）
const ANNAI = {
  nashi: ['この端末は傾きを読めないので、|画面に留めて映します', 5, 12],
  kotowari: ['「動作と方向」が閉じているので、|画面に留めて映しています', 5, 12],
  kurai: ['少し暗いようです。|明るい所だと、よく留まります', 3, 4],
  hajime: ['机や床を映して、|ゆっくり左右に動かしてください', 2, 1],
  mishinau: ['見失いました。|はじめの所を、ゆっくり映してください', 2, 3],
  hayai: ['もう少し、ゆっくり', 1.2, 2],
  muji: ['無地の所は苦手です。|模様や物のある所へ', 3, 4],
  mayou: ['ここだと留まりにくいようです。|本や小物を、|そばに置いてみてください', 3, 10],
  naosu: ['戻らないときは、|「しぐさ・歌」の「置き方」から|置き直せます', 4, 0],
  ue: ['もう少し、下へ向けてください', 1.2, 2],
};
function annai(dt) {
  const j = kamera.jotai,
    a = annai;
  if (!kamera.aita || j !== 'hajime') a.hajime = 0;
  if (!kamera.aita) return;
  a.t = (a.t || 0) + dt;
  if (a.t < 0.3) return;
  a.t = 0;
  let n = '';
  if (kamera.sensorNai) n = S.kotowari ? 'kotowari' : 'nashi';
  else if (kamera.akari.l < 0.1) n = 'kurai';
  else if (j === 'hajime')
    n = (a.hajime = (a.hajime || 0) + 1) > 10 && kamera.moyou < 0.22 ? 'muji' : 'hajime'; // まっさらな面は、いくら動かしても始まらない。三秒たったら、場所を替えるようにすすめる
  else if (j !== 'otte' && kamera.moyou < 0.22)
    n = 'muji'; // まっさらな面では見失ったままになるので、mishinau より先に見る
  else if (j === 'mishinau') n = 'mishinau';
  else if (kamera.hayai) n = 'hayai';
  else if (j === 'ayau')
    n = 'mayou'; // 布やタイルのように同じ柄が続くと、言い切らずに待ちつづける
  else if (S.dan === 'oku' && !S.mato) n = 'ue';
  a.k = n === a.n ? (a.k || 0) + 1 : 0;
  a.n = n;
  if (!n) return;
  // 八秒たっても戻らなければ、置き直す道を伝える
  const T = ANNAI[S.dan === 'iru' && (n === 'mishinau' || n === 'mayou') && a.k > 26 ? 'naosu' : n];
  if (a.k >= T[2]) {
    if (kamera.sensorNai && a.nashi) return;
    a.nashi = kamera.sensorNai;
    tsuge(T[0], T[1], 2);
  }
}
// 検分（#shirabe を付けて開くと出る）
const shirabeOn = /shirabe|debug/.test(location.hash);
if (shirabeOn) {
  $('shirabe').hidden = false;
  $('ten').hidden = false;
}
function shirabe() {
  const k = kamera,
    p = ba.cam.position;
  $('shirabe').textContent =
    `${HAN}\n${(1000 / (shirabeA || 16.7)).toFixed(0)}fps 画素${ba.canvas.width}x${ba.canvas.height} 倍${ba.hi}\n礎 ${k.jotai} 質${k.shitsu.toFixed(2)} 点${k.tenN || 0} ${k.shirabe.ms.toFixed(1)}ms ${k.shirabe.koma}\n映像 ${k.vw || 0}x${k.vh || 0} 画角${k.fovLong.toFixed(1)}\n位置 ${p.x.toFixed(2)} ${p.y.toFixed(2)} ${p.z.toFixed(2)} 明${k.akari.l.toFixed(2)}\n描画${ba.r.info.render.calls} 三角${(ba.r.info.render.triangles / 1000).toFixed(0)}k\n${ashiato(8).join('\n')}`;
  const c = $('ten');
  if (S.tokoro !== 'kamera' || !k.ishizue) {
    c.width = 1;
    return;
  }
  if (c.width !== ba.w) {
    c.width = ba.w;
    c.height = ba.h;
  }
  const x = c.getContext('2d');
  x.clearRect(0, 0, c.width, c.height);
  for (const q of k.ten()) {
    x.fillStyle = {plane: '#F0CE7E', free: '#7fb0ff', new: '#fff', out: '#C93A2E', miss: '#555'}[q.state] || '#fff';
    x.fillRect(q.x - 2, q.y - 2, 4, 4);
  }
}

// ── はじまり ──
retsu('kRetsu');
retsu('oRetsu');
ba.terasuYoi(1);
hakaru();
requestAnimationFrame(koma);
erabu(hajimeNo());
// はじめに立つ御霊。住所の # で名指しされていればその子。その日はじめてなら今日の御霊、同じ日にひらき直したなら前にえらんだ子
function hajimeNo() {
  let h = location.hash.slice(1);
  try {
    h = decodeURIComponent(h);
  } catch (e) {} // 途中で切れた住所。読めないだけで、止まらない
  for (const x of h.split('&')) {
    const w = wakuNo(x) || WAKU.find(w => w.na === x);
    if (w) return w;
  }
  const d = new Date(),
    hi = `${d.getFullYear()}/${d.getMonth() + 1}/${d.getDate()}`;
  if (OBOE.get('hi') === hi && wakuNo(OBOE.get('saigo'))) return wakuNo(OBOE.get('saigo'));
  OBOE.set('hi', hi);
  return WAKU_BY[KYOU];
}
if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => kaimakuOki());
if (!yubi) {
  $('hiraku').classList.replace('omo', 'shizu');
  $('heyaE').classList.replace('shizu', 'omo');
  $('hiraku').before($('heyaE'));
}
window.__yori = {
  S,
  ba,
  kamera,
  heya,
  oto,
  mai,
  erabu,
  yobu,
  kotae,
  iu,
  toru,
  WAKU_BY,
  modoru,
  heyaHe,
  kameraHe,
  UTA,
  utau,
  utaOwari,
  engi,
  engiHajime,
  narabe,
  heyaKae,
  isshoni,
  irekae,
  HEYA_BY,
  OBOE,
  tsuge,
  rokuga,
  // でたらめに触る検査（scripts/saru.mjs）が、中の様子を見る口
  naka: () => ({
    utsusu,
    rokuA,
    shiage: rokuga.shiageA,
    mukae: [...mukaeNaka.keys()],
    eranda: !!eranda,
    kotozuke: kotozuke.size,
    uta: !!utau.machi,
    te: !!te,
    tsuge: tsugeIma,
  }),
};
