// 顔 — 表情・まばたき・口の動き
// 公式の最軽量モデル（2026-12-18）の表情キーは 8 つ。それぞれに、肌からの浮きを防ぐ補助キーが付いている。
//   <key>_SurfaceMid = 4w(1-w)          … 途中のふくらみ
//   <key>_Lid1..7    = max(0, 1-|8w-j|) … まぶたを 8 段で送る
// この式は公式の専用ビューアと同じもの。補助キーを動かさないと、まばたきの途中で目が肌に埋まる。

export const KAGI = ['Blink_L', 'Blink_R', 'SmileEyes', 'MouthSmile', 'MouthOpen', 'BrowWorried', 'BrowAngry', 'BrowRaised'];

// 表情の一覧。1文字の印は名簿（data/meibo.json）の kao で使う
export const KAO = {
  N: {na: 'すまし', w: {}},
  S: {na: 'ほほえみ', w: {MouthSmile: 0.55, SmileEyes: 0.12}},
  H: {na: 'にっこり', w: {SmileEyes: 1, MouthSmile: 1, MouthOpen: 0.35}},
  O: {na: 'わらう', w: {MouthOpen: 0.8, MouthSmile: 0.5}},
  D: {na: 'どや', w: {BrowAngry: 0.35, MouthSmile: 0.85, Blink_L: 0.1, Blink_R: 0.1}},
  K: {na: 'ウインク', w: {Blink_L: 1, MouthSmile: 0.7}},
  Y: {na: 'てれ', w: {BrowWorried: 0.35, Blink_L: 0.4, Blink_R: 0.4, MouthSmile: 0.4}},
  R: {na: 'びっくり', w: {BrowRaised: 1, MouthOpen: 0.55}},
  W: {na: 'こまり', w: {BrowWorried: 0.85, Blink_L: 0.15, Blink_R: 0.15}},
  A: {na: 'おこ', w: {BrowAngry: 0.85, Blink_L: 0.28, Blink_R: 0.28}},
  Z: {na: 'ねむい', w: {Blink_L: 0.65, Blink_R: 0.65}},
};

const clamp01 = v => (v < 0 ? 0 : v > 1 ? 1 : v);

export class Kao {
  constructor(root) {
    this.men = []; // {inf, main:Int16Array(8), mid:Int16Array(8), lid:[8][7]}
    root.traverse(o => {
      const d = o.morphTargetDictionary;
      if (!d || !o.morphTargetInfluences) return;
      const m = {inf: o.morphTargetInfluences, main: [], mid: [], lid: []};
      let aru = false;
      const doko = s => {
        const i = d[s] ?? -1;
        aru ||= i >= 0;
        return i;
      };
      for (const k of KAGI) {
        m.main.push(doko(k));
        m.mid.push(doko(k + '_SurfaceMid'));
        const L = [];
        for (let j = 1; j <= 7; j++) L.push(doko(k + '_Lid' + j));
        m.lid.push(L.some(x => x >= 0) ? L : null);
      }
      if (aru) this.men.push(m); // もとの形が空で、補助だけが効く部品もある
    });
    this.now = new Float32Array(8); // いま出ている重み（まばたき・口は別に足す）
    this.to = new Float32Array(8);
    this.shirushi = 'N';
    this.modoru = 0; // 0 より大きければ、その秒数のあと moto に戻る
    this.moto = 'S';
    this.mabataki = 1.5; // つぎのまばたきまで
    this.mt = -1; // まばたきの経過（-1 は休み）
    this.kuchi = 0; // 口の開き（声から）
    this.k = 0;
    this.set('S', 0, true);
  }

  get aru() {
    return this.men.length > 0;
  }

  // 表情を替える。hold 秒のあと、ふだんの顔（moto）に戻る。0 なら戻らない
  set(shirushi, hold = 0, sugu = false) {
    const e = KAO[shirushi] || KAO.N;
    this.shirushi = shirushi;
    this.nushi = null; // この顔にした動き。別のわけで顔が替われば、もうその動きの物ではない
    for (let i = 0; i < 8; i++) this.to[i] = e.w[KAGI[i]] || 0;
    if (sugu) this.now.set(this.to);
    this.modoru = hold;
  }

  // ふだんの顔を決める
  setMoto(shirushi) {
    this.moto = shirushi;
    this.set(shirushi, 0);
  }

  // 止まった絵にする前に呼ぶ（写真・端末のAR）。まばたきの途中なら、目をひらく。suguni なら、表情の移り変わりと口の動きも終わらせる
  totonoeru(suguni = false) {
    this.mt = -1;
    this.mabataki = Math.max(this.mabataki, 1);
    if (suguni) {
      this.kuchi = 0;
      this.now.set(this.to);
    }
    this.update(0, this.kuchi);
  }

  update(dt, koe = 0) {
    if (this.modoru > 0 && (this.modoru -= dt) <= 0) this.set(this.moto, 0);
    const a = 1 - Math.exp(-dt * 11);
    for (let i = 0; i < 8; i++) this.now[i] += (this.to[i] - this.now[i]) * a;

    // まばたき: 閉じる .07 秒・開く .12 秒。ときどき二度つづける
    let b = 0;
    if (this.mt >= 0) {
      this.mt += dt;
      const t = this.mt;
      b = t < 0.07 ? t / 0.07 : t < 0.1 ? 1 : t < 0.22 ? 1 - (t - 0.1) / 0.12 : 0;
      if (t >= 0.22) {
        this.mt = -1;
        this.mabataki = Math.random() < 0.16 ? 0.12 : 2.2 + Math.random() * 3.6;
      }
    } else if ((this.mabataki -= dt) <= 0) this.mt = 0;

    this.kuchi += (koe - this.kuchi) * (1 - Math.exp(-dt * (koe > this.kuchi ? 34 : 20)));

    const n = this.now,
      w = this._w || (this._w = new Float32Array(8));
    w.set(n);
    const warai = n[2]; // 目が笑っているあいだは、まばたきを重ねない
    w[0] = clamp01(Math.max(n[0], b) * (1 - warai));
    w[1] = clamp01(Math.max(n[1], b) * (1 - warai));
    w[4] = clamp01(Math.max(n[4] * (this.kuchi > 0.02 ? 0.45 : 1), this.kuchi));
    for (const m of this.men) {
      for (let i = 0; i < 8; i++) {
        const v = w[i];
        if (m.main[i] >= 0) m.inf[m.main[i]] = v;
        if (m.mid[i] >= 0) m.inf[m.mid[i]] = 4 * v * (1 - v);
        const L = m.lid[i];
        if (L) for (let j = 0; j < 7; j++) if (L[j] >= 0) m.inf[L[j]] = Math.max(0, 1 - Math.abs(8 * v - (j + 1)));
      }
    }
  }
}
