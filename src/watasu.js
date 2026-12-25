// 渡す — iPhone に元から入っているAR（Quick Look）へ、御霊を持たせる。動いたままの USDZ を、この場で作る
//   Android の Scene Viewer へは渡さない。公式の決まりで、頂点の色・表情の変形・二つ以上の動きを持つ GLB は受け付けない（御霊の3Dは全部持っている）
import {toUsdz} from './usdz.js';
import {SEI} from './mitama.js';
import {ato, mb} from './ashiato.js';

export function arAru() {
  const a = document.createElement('a');
  return !!(a.relList && a.relList.supports && a.relList.supports('ar'));
}
const clipNa = m => {
  const c = m.act && m.act.getClip();
  return c && !m.byou ? c.name : m.clips.Flow_Idle ? 'Flow_Idle' : 'Idle';
};

export const watasu = {
  // 先に作っておく（iPhone は、押した瞬間にしか AR を開けないため）
  async junbi(m, {onProgress} = {}) {
    m.kao.totonoeru(true); // 顔は、渡したときのまま動かない
    const t0 = performance.now(),
      f = await toUsdz({
        root: m.karada,
        clip: m.clips[clipNa(m)] || null,
        rest: m.sudachi,
        height: m.take,
        modelHeight: SEI,
        yaw: 0,
        fps: 30,
        onProgress,
      });
    ato(`ARの支度 ${m.hito.id} ${clipNa(m)} ${mb(f.size)} ${((performance.now() - t0) / 1000).toFixed(1)}秒`);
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
