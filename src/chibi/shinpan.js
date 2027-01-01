// SHIGUSA の studio/shinpan.js の写し（scripts/utsusu-shigusa.mjs）。ここは直さない
// 公式の 12-28 版は、同じ日付のまま中身が新しくなる。新しい中身では、指と鎖が専用の骨につながった（前は手の骨だけ）。
// こちらの指の関節（yubi.js）は「手の骨に付いた形」から作るので、読み込んだ直後に、その分を手の骨へ戻す。前の中身なら何もしない
import {BufferAttribute} from 'three';
const na = b => b.name.replace(/^mixamorig\d*[_:]?/i, '');
export function teNiModosu(gltf, nokosu = false) {
  let n = 0; const H = {}; gltf.scene.traverse(o => { if (o.isBone) H[na(o)] ??= o; });
  gltf.scene.traverse(o => {
    if (!o.isSkinnedMesh) return;
    // 新しい鎖は輪ごとの重みをそのまま使う。小指に付く旧版は従来通り。
    if (nokosu && /_Chain$/.test(o.name) && H.Chain_01) return;
    const B = o.skeleton.bones, saki = B.map((b, i) => { const x = /^(Left|Right)Hand(Thumb|Index|Middle|Ring|Pinky)\d/.exec(na(b)), h = x ? H[x[1] + 'Hand'] : /^Chain_\d/.test(na(b)) ? H.RightHand : null; return h ? B.indexOf(h) : i; });
    if (saki.every((t, i) => t === i)) return; if (saki.includes(-1)) throw Error('手の骨が無い部品: ' + o.name);
    const G = o.geometry.attributes, N = G.position.count, si = new Uint16Array(N * 4), sw = new Float32Array(N * 4); let kaeta = 0;
    for (let j = 0; j < N; j++) { const W = new Map(); for (let t = 0; t < 4; t++) { const i = G.skinIndex.getComponent(j, t), w = G.skinWeight.getComponent(j, t); if (w > 0 && saki[i] !== i) kaeta++; W.set(saki[i], (W.get(saki[i]) || 0) + w); } [...W].sort((a, b) => b[1] - a[1]).forEach(([i, w], t) => { si[j * 4 + t] = i; sw[j * 4 + t] = w; }); }
    if (!kaeta) return; n += kaeta; o.geometry = o.geometry.clone(); o.geometry.setAttribute('skinIndex', new BufferAttribute(si, 4)); o.geometry.setAttribute('skinWeight', new BufferAttribute(sw, 4));
  });
  return n;
}
