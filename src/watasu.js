// 渡す — iPhone に元から入っているAR（Quick Look）へ、御霊を持たせる。動いたままの USDZ を、この場で作る
//   Android の Scene Viewer へは渡さない。公式の決まりで、頂点の色・表情の変形・二つ以上の動きを持つ GLB は受け付けない（御霊の3Dは全部持っている）
import {AnimationClip, AnimationMixer, Euler, LoopOnce, Matrix4, Quaternion, QuaternionKeyframeTrack, Vector3, VectorKeyframeTrack} from 'three';
import {toUsdz} from './usdz.js';
import {SEI} from './mitama.js';
import {SUGATA, mukeru} from './kata.js';
import {ato, mb} from './ashiato.js';

export function arAru() {
  const a = document.createElement('a');
  return !!(a.relList && a.relList.supports && a.relList.supports('ar'));
}
const clipNa = m => {
  const c = m.act && m.act.getClip();
  return c && !m.byou ? c.name : m.clips.Flow_Idle ? 'Flow_Idle' : 'Idle';
};

// 構え（ばんざい・腰に手…）は、動きではなく、立ち姿の上に毎コマ腕の向きを重ねたもの。渡すファイルに入るのは動きだけなので、
// 立ち姿の動きを 1/30 秒ずつ送りながら構えさせ、そのときの腕の回りを書きとめて、腕だけ差しかえた動きを作る。
// 画面の骨を借りて測るが、ひと息に（await をはさまずに）すませて、もとの姿に戻す
function kamaeru(m, clip) {
  const S = m.sugataTo && SUGATA[m.sugata];
  if (!S || !clip) return clip;
  const ude = [...new Set(S.map(s => s[0]))].map(n => m.H[n]).filter(Boolean),
    n = Math.max(1, Math.round(clip.duration * 30)),
    toki = Float32Array.from({length: n + 1}, (_, i) => (clip.duration * i) / n),
    kaita = ude.map(() => new Float32Array((n + 1) * 4)),
    hikae = [...m.sudachi].map(([o, r]) => [o, r, o.position.clone(), o.quaternion.clone(), o.scale.clone()]);
  for (const [o, r] of hikae) {
    o.position.fromArray(r.p);
    o.quaternion.fromArray(r.q);
    o.scale.fromArray(r.s);
  }
  const mx = new AnimationMixer(m.karada),
    a = mx.clipAction(clip),
    mae = ude.map(b => b.quaternion.clone()),
    q = m.ne.getWorldQuaternion(new Quaternion());
  a.setLoop(LoopOnce, 1);
  a.clampWhenFinished = true;
  a.play();
  for (let i = 0; i <= n; i++) {
    ude.forEach((b, k) => b.quaternion.copy(mae[k])); // 構えさせたぶんを戻してから送る（値の変わらない骨を、mixer は書き直さない）
    mx.setTime(toki[i]);
    ude.forEach((b, k) => mae[k].copy(b.quaternion));
    m.ne.updateMatrixWorld(true);
    for (const [b, c, d] of S) mukeru(m.H[b], m.teMuki[b] || m.H[c] || m.H[c.replace('Middle1', 'Index1')], d, 1, q);
    ude.forEach((b, k) => b.quaternion.toArray(kaita[k], i * 4));
  }
  mx.stopAllAction();
  mx.uncacheRoot(m.karada);
  for (const [o, , p, k, s] of hikae) {
    o.position.copy(p);
    o.quaternion.copy(k);
    o.scale.copy(s);
  }
  m.ne.updateMatrixWorld(true);
  const na = ude.map(b => b.name + '.quaternion');
  return new AnimationClip(clip.name, clip.duration, [
    ...clip.tracks.filter(t => !na.includes(t.name)),
    ...na.map((t, k) => new QuaternionKeyframeTrack(t, toki, kaita[k])),
  ]);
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

export const watasu = {
  // 先に作っておく（iPhone は、押した瞬間にしか AR を開けないため）
  async junbi(m, {onProgress, signal} = {}) {
    m.kao.totonoeru(true); // 顔は、渡したときのまま動かない
    const t0 = performance.now(),
      f = await toUsdz({
        root: m.karada,
        clip: yurasu(m, kamaeru(m, m.clips[clipNa(m)] || null)),
        rest: m.sudachi,
        ground: 0, // 座ると、尾や長い髪が足もとより下へ出る。いちばん低い所を床にすると、体ごと浮く
        height: m.take,
        modelHeight: SEI,
        yaw: 0,
        fps: 30,
        onProgress,
        signal,
      });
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
