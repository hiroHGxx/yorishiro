// 舞 — 歌の拍に合わせた振付。二小節をひと組（四拍子なら8拍・三拍子なら12拍で四小節）にして、足・腕・跳ね・回り・決め姿をつなぐ
//   Flow_Dance は 1.0 秒で 2 拍、Flow_Step は 1 秒ごとに手が入れ替わる（＝2拍で片手）。時計でなく拍で送るので、歌とずれない
// ひと組 = [足, 腕（無しは体の動きのまま）, しめくくりの技]
const KUMI = [
  ['mai', null, null],
  ['ashidori', 'nagashi', 'mawaru'],
  ['mai', 'yura', null],
  ['ashidori', 'byoushi', 'haneru'],
  ['mai', 'tsuki', null],
  ['ashidori', 'sukui', 'mawaru'],
  ['mai', 'hiraki', null],
  ['ashidori', 'yura', 'haneru'],
];
// 部屋での寄り引き（ひと組ごと）。一人のときの倍率。二人・三人では、はみ出さない所までに抑える
const YORI = [1.04, 1.12, 1.34, 1.3, 1.08, 1.2, 1.46, 1.24];
const SHIME = {D: 'koshi', H: 'banzai', O: 'banzai', K: 'yubi', Y: 'hoho', S: 'kyoshu', N: 'kyoshu', W: 'hoho', A: 'koshi', R: 'banzai', Z: 'hoho'};

export class Mai {
  constructor(oto) {
    this.oto = oto;
    this.hito = [];
    this.kumi = -1;
  }
  get mai() {
    return this.hito.length > 0;
  }
  hajime(hito, u) {
    this.hito = hito;
    this.u = u;
    this.kumi = -1;
    this.shime = false;
    this.haku0 = -1;
    this.shiN = -1;
    this.osoi = u.bpm < 84;
    this.nagasa = (u.hyoushi || 4) === 3 ? 12 : 8;
    this.yori = 1.02;
    for (const m of hito) {
      m.modori = null; // 持ち上げたまま歌に入っても、終わって離したときに前の姿へ戻さない
      m.furimuku();
      m.kao.setMoto('S');
    }
    this.shi && this.shi(u.na, '月蝕綺譚');
  }
  owari(nokoru = true) {
    const h = this.hito;
    this.hito = [];
    this.shi && this.shi('');
    for (const m of h)
      if (nokoru) {
        m.tatsu(0.35);
        m.kao.setMoto('S');
      }
  }
  update() {
    if (!this.hito.length) return;
    const o = this.oto,
      h = o.uta;
    if (!h) return;
    const b = o.haku,
      t = o.utaByou,
      u = this.u,
      nokori = h.sec - t;
    this.hito.forEach((m, i) => {
      m._b = b + i * 2;
    }); // 並んだ御霊は二拍ずつずらす（左右はそろい、流れだけが追いかける）
    // 詞: 歌い出しの少し前に出し、次の行か、歌い終わりの少しあとで替える
    if (this.shi && u.shi) {
      let n = -1;
      for (let i = 0; i < u.shi.length; i++) if (t >= u.shi[i][0] - 0.22) n = i;
      if (n !== this.shiN) {
        this.shiN = n;
        if (n >= 0) {
          this.shi(u.shi[n][1]);
          this.kesu = u.shi[n][2] + 0.9;
        }
      } else if (n >= 0 && this.kesu && t > this.kesu) {
        this.kesu = 0;
        this.shi('');
      }
    }
    // 終わりの二拍: 決め姿
    if (!this.shime && nokori < Math.max(1.7, (60 / u.bpm) * 3.2)) {
      this.shime = true;
      this.yori = 1.4;
      for (const m of this.hito) {
        const k = m.hito.kao[3] || 'S';
        m.mau('ashidori', () => m._b / 2, 0.3);
        m.kasaneru(SHIME[k] || 'kyoshu');
        m.kao.set(k === 'N' ? 'S' : k === 'S' ? 'H' : k);
      }
      return;
    }
    if (this.shime || b < 0) return;
    const N = this.nagasa,
      k = Math.floor(b / N),
      haku = Math.floor(b),
      [ashi, ude, waza] = KUMI[k % KUMI.length];
    if (k !== this.kumi) {
      this.kumi = k;
      this.yori = YORI[k % YORI.length];
      for (const m of this.hito) {
        m.mau(ashi, () => m._b / 2);
        if (ude) m.furitsuke(ude, () => m._b + (0.075 * u.bpm) / 60);
        else m.hodoku();
        m.kao.setMoto(k % 4 === 2 ? 'H' : 'S');
      }
    }
    if (haku !== this.haku0) {
      this.haku0 = haku;
      const n = haku % N;
      if (waza && n === N - 2)
        for (const m of this.hito) {
          if (waza === 'haneru' && this.osoi) m.kasaneru('mawaru');
          else m.kasaneru(waza);
        }
      this.uchi && this.uchi(n);
    }
  }
}
