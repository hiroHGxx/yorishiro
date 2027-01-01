// 渡す — iPhone に元から入っているAR（Quick Look）へ、御霊を持たせる。動いたままの USDZ を、この場で作る
//   Android の Scene Viewer へは渡さない。公式の決まりで、頂点の色・表情の変形・二つ以上の動きを持つ GLB は受け付けない（御霊の3Dは全部持っている）
import {AnimationClip, AnimationMixer, Euler, LoopOnce, Matrix4, Quaternion, QuaternionKeyframeTrack, Vector3, VectorKeyframeTrack} from 'three';
import {toUsdz} from './usdz.js';
import {SEI} from './mitama.js';
import {SUGATA, mukeru} from './kata.js';
import {kakinaosu} from './ugoki.js';
import {ato, mb} from './ashiato.js';

export function arAru() {
  const a = document.createElement('a');
  return !!(a.relList && a.relList.supports && a.relList.supports('ar'));
}
const suwaru = m => m.shigusaId === 'suwaru' && !!m.clips.J_suwaru_b;
const clipNa = m => {
  // 座る・立つの途中なら、行き先の姿を渡す。途中の動きのままだと、くり返すたびに座り直し、やめかけた動きは逆向きに渡る
  if (suwaru(m)) return 'J_suwaru_b';
  if (m.shigusaId === 'tachiagaru') return 'J_tatsu';
  const c = m.act && m.act.getClip();
  return c && !m.byou ? c.name : m.clips.Flow_Idle ? 'Flow_Idle' : 'Idle';
};

// 構え（ばんざい・腰に手…）は、動きではなく、立ち姿の上に毎コマ腕の向きを重ねたもの。渡すファイルに入るのは動きだけなので、
// 立ち姿の動きを送りながら構えさせ、腕だけ書きなおした動きを作る（ugoki.js の kakinaosu）
function kamaeru(m, clip) {
  const S = m.sugataTo && SUGATA[m.sugata];
  if (!S || !clip) return clip;
  return kakinaosu(m, clip, [...new Set(S.map(s => s[0]))], (u, q) => {
    for (const [b, c, d] of S) mukeru(m.H[b], m.teMuki[b] || m.H[c] || m.H[c.replace('Middle1', 'Index1')], d, 1, q);
  });
}

// 袖に腕の無い御霊の「小さな舞」は、モデルの動きではなく、体ごとのゆれ（mitama.js の yureru）。立ち姿の動きの長さにちょうど収まる
// 周期にそろえて、体の根もとの動きとして書き足す
function yurasu(m, clip) {
  if (!m.yureru || m.byou || !clip) return clip;
  const n = Math.max(1, Math.round(clip.duration * 30)),
    toki = Float32Array.from({length: n + 1}, (_, i) => (clip.duration * i) / n),
    w = (Math.max(1, Math.round((clip.duration * m.yureru) / 4)) * 4 * Math.PI) / clip.duration,
    tasu = [];
  for (const o of m.karada.children) {
    const r = m.sudachi.get(o);
    if (!r || clip.tracks.some(t => t.name.startsWith(o.name + '.'))) continue;
    const moto = new Matrix4().compose(new Vector3(...r.p), new Quaternion(...r.q), new Vector3(...r.s)),
      p = new Float32Array((n + 1) * 3),
      q = new Float32Array((n + 1) * 4),
      M = new Matrix4(),
      [v, k, s] = [new Vector3(), new Quaternion(), new Vector3()];
    for (let i = 0; i <= n; i++) {
      const b = w * toki[i];
      M.makeRotationFromEuler(new Euler(0, Math.sin(b / 2) * 0.18, Math.sin(b) * 0.09, 'YXZ'))
        .setPosition(0, Math.abs(Math.cos(b)) * 0.03, 0)
        .multiply(moto)
        .decompose(v, k, s);
      v.toArray(p, i * 3);
      k.toArray(q, i * 4);
    }
    tasu.push(new VectorKeyframeTrack(o.name + '.position', toki, p), new QuaternionKeyframeTrack(o.name + '.quaternion', toki, q));
  }
  return new AnimationClip(clip.name, clip.duration, [...clip.tracks, ...tasu]);
}

// 体の支度をした御霊（karada.js）は、袖と裾を、毎コマの計算で動かしている。骨の数を組み直すだけでは、その分が抜けて、
// 袖が腰まで伸び、座った膝が布を突き抜ける（2027-01-01）。体を借りて1コマずつ動かし、画面と同じ計算をさせてから写してもらう
const hakari = (m, clip) => () => {
  const ugokasu = [...m.sudachi].filter(([o]) => o !== m.karada),
    isu = m.isu && m.isu.g,
    hikae = [...ugokasu.map(([o]) => o), m.uki, ...(isu ? [isu] : [])].map(o => [o, o.position.clone(), o.quaternion.clone(), o.scale.clone()]),
    mx = new AnimationMixer(m.karada);
  for (const [o, r] of ugokasu) {
    o.position.fromArray(r.p);
    o.quaternion.fromArray(r.q);
    o.scale.fromArray(r.s);
  }
  m.uki.position.set(0, 0, 0);
  m.uki.quaternion.identity();
  m.uki.scale.set(1, 1, 1);
  if (isu) isu.scale.setScalar(m.isu.dai); // 出しかけでも、出しきった大きさで渡す
  const a = clip && mx.clipAction(clip);
  if (a) {
    a.setLoop(LoopOnce, 1);
    a.clampWhenFinished = true;
    a.play();
  }
  return {
    koma(t) {
      mx.setTime(t);
      m.ne.updateMatrixWorld(true);
    },
    modosu() {
      mx.stopAllAction();
      mx.uncacheRoot(m.karada);
      for (const [o, p, q, s] of hikae) {
        o.position.copy(p);
        o.quaternion.copy(q);
        o.scale.copy(s);
      }
      m.ne.updateMatrixWorld(true);
      return null;
    },
  };
};

export const watasu = {
  // 先に作っておく（iPhone は、押した瞬間にしか AR を開けないため）
  async junbi(m, {onProgress, signal} = {}) {
    m.kao.totonoeru(true); // 顔は、渡したときのまま動かない
    const isu = m.isu && m.isu.g,
      mieta = isu && isu.visible;
    if (isu) isu.visible = suwaru(m); // 腰かけは、座った姿を渡すときだけ。形は、つぎの toUsdz が画面に手を返す前に写し取る
    const t0 = performance.now(),
      clip = yurasu(m, kamaeru(m, m.clips[clipNa(m)] || null)),
      y = toUsdz({
        root: m.karada,
        clip,
        hakaru: m.shitaku ? hakari(m, clip) : null,
        rest: m.sudachi,
        ground: 0, // 座ると、尾や長い髪が足もとより下へ出る。いちばん低い所を床にすると、体ごと浮く
        height: m.take,
        modelHeight: SEI,
        yaw: 0,
        fps: 30,
        onProgress,
        signal,
      });
    if (isu) isu.visible = mieta;
    const f = await y;
    ato(`ARの支度 ${m.hito.id} ${clipNa(m)}${m.sugataTo ? '+' + m.sugata : ''} ${mb(f.size)} ${((performance.now() - t0) / 1000).toFixed(1)}秒`);
    return f;
  },
  hiraku(url) {
    ato('ARへ渡す');
    const a = document.createElement('a');
    a.rel = 'ar';
    a.href = `${url}#allowsContentScaling=1&canonicalWebPageURL=${encodeURIComponent('https://hirohgxx.github.io/yorishiro/')}`;
    a.download = 'yorishiro.usdz'; // 前の iOS は、この名が無いと AR でひらかないことがある（three.js の見本も model-viewer も付けている）
    a.append(document.createElement('img'));
    a.style.display = 'none';
    document.body.append(a);
    a.click();
    setTimeout(() => a.remove(), 1000);
  },
};
