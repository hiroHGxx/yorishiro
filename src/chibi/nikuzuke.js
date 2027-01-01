// SHIGUSA の studio/nikuzuke.js の写し（scripts/utsusu-shigusa.mjs）。ここは直さない
// 寸法と指の関節を採ったあと、読み込んだ形だけを直す。
import {Box3, BufferAttribute, BufferGeometry, MathUtils, Matrix4, Triangle, Vector3 as V} from 'three';
const NAGAI_SUSO = false;

export const NIKU = {
  shiba: {ude: 'Tekubi', sode: ['Shiba_Arms_1', 'Shiba_Arms_2'], kuchi: .030, te: .026,
    nuno: 'Shiba_Skirt'},
  karma: {hada: 'Karma_Arms_4', kote: 'Karma_Arms_1', michi: .74},
  yama: {hada: 'Yama_RestoredLegsTrial', tabi: 'Yama_Legs', fukura: 1.32}
};
const {smoothstep: ss, lerp} = MathUtils, sayu = ['Left', 'Right'];
const attr = (a, j) => new V().fromBufferAttribute(a, j);
const oku = (a, j, p) => a.setXYZ(j, p.x, p.y, p.z);
const naka = A => A.reduce((v, p) => v.add(p), new V()).divideScalar(A.length);
const ten = o => Array.from({length: o.geometry.attributes.position.count}, (_, j) => j);
function jiku(o, b) {
  const S = o.skeleton, i = S.bones.indexOf(b);
  if (i >= 0) return new Matrix4().multiplyMatrices(S.boneInverses[i], o.bindMatrix);
}
function owari(o) {
  const g = o.geometry;
  g.attributes.position.needsUpdate = g.attributes.normal.needsUpdate = true;
  g.computeBoundingBox(); g.computeBoundingSphere();
  o.boundingBox = o.boundingSphere = null;
}

// 袖口が斜めで骨の軸ともずれる。奥の一周が揃う断面で、肌を通す中心を測る。
function sodeGuchi(o, b, E, q, L) {
  const M = jiku(o, b);
  if (!M || !o.geometry.index) return;
  const P = ten(o).map(j => attr(o.geometry.attributes.position, j).applyMatrix4(M).sub(E).applyQuaternion(q));
  const I = o.geometry.index.array, t = Math.max(...P.map(v => v.y)) - L * .16, A = [];
  for (let i = 0; i < I.length; i += 3) for (let k = 0; k < 3; k++) {
    const a = P[I[i + k]], b = P[I[i + (k + 1) % 3]];
    if (a.y < t && b.y >= t) A.push(a.clone().lerp(b, (t - a.y) / (b.y - a.y)));
  }
  if (A.length < 8 || t <= 0 || t > .8 * L) return;
  const c = new Box3().setFromPoints(A).getCenter(new V());
  const r = Math.min(...A.map(p => p.distanceTo(c)));
  return {t, c: c.setY(0), r};
}

function ude(k, o, sode, F, T, se) {
  if (!o || !sode || !T || !F) return 0;
  const G = o.geometry.attributes, B = o.skeleton.bones;
  const wa = B.filter(b => b.parent === F && b.waza?.T === T).sort((a, b) => a.waza.s - b.waza.s);
  if (!wa.length || wa[0].waza.s >= 0) return 0;
  const E = wa[0].waza.E, L = T.position.distanceTo(E), q = wa[0].quaternion.clone().invert();
  const a = sodeGuchi(sode, F, E, q, L);
  if (!a) return 0;
  const h = se / F.getWorldScale(new V()).x, r = Math.min(h * k.kuchi, a.r * .83);
  const te = h * k.te, A = wa.map(b => ({b, j: [], s: b.waza.s}));
  const m = new Map(A.map(v => [B.indexOf(v.b), v]));
  for (const j of ten(o)) m.get(G.skinIndex.getX(j))?.j.push(j);
  if (A.some(v => !v.j.length)) return 0;
  const moto = v => attr(G.position, v.j[0]).length();
  if (moto(A[0]) >= r * .98 || r < te) return 0;
  const ori = A.find(v => v.s >= 0);
  if (!ori || !Number.isFinite(h)) return 0;
  const end = ori.b.position.distanceTo(E), start = wa[0].position.distanceTo(E);
  if (end <= start || end >= L || a.t >= end) return 0;
  const haba = te * .74;
  // 掌の端は固定。深く折ると内側の輪が追い越すため、曲がり始めをひじ側へ広げる。
  for (const v of A) {
    const t = v.b.position.distanceTo(E);
    v.t = v.s < 0 ? t : end + v.s * (L - end) * 2;
    v.y = v.s < 0 ? lerp(L * .08, -haba, (t - start) / (end - start))
      : -haba * (1 - ss(v.s, .15, .82));
    const u = ss(v.t + v.y, a.t, L);
    v.c = a.c.clone().multiplyScalar(.83 * (1 - ss(v.t, a.t, end)));
    v.r = lerp(lerp(r, te, u), moto(v), ss(v.s, .5, 1));
  }
  A.forEach((v, i) => {
    const l = A[Math.max(0, i - 1)], u = A[Math.min(i + 1, A.length - 1)];
    const d = u.c.clone().sub(l.c);
    for (const j of v.j) {
      const n = attr(G.position, j).normalize();
      oku(G.position, j, n.clone().multiplyScalar(v.r).add(v.c).setY(v.y));
      // 各輪は別の骨の原点に重なるので、前後の輪の傾きから法線を出す。
      n.y = (l.r - u.r - n.dot(d)) / (u.t - l.t + u.y - l.y);
      oku(G.normal, j, n.normalize());
    }
  });
  owari(o);
  return A.length;
}

// 籠手の口は内外二重。ひじを整えた後の軸と、最も手前の内輪を使う。
function kote(k, hada, o, F, T) {
  if (!hada?.geometry.index || !o || !F || !T) return 0;
  const M = jiku(hada, F), K = jiku(o, F), d = T.position.clone().normalize();
  if (!M || !K) return 0;
  function yomu(o, m) {
    return ten(o).map(j => {
      const p = attr(o.geometry.attributes.position, j).applyMatrix4(m), t = p.dot(d);
      return {j, t, p: p.addScaledVector(d, -t), r: p.length()};
    });
  }
  const A = yomu(o, K), t = Math.min(...A.map(v => v.t));
  const wa = A.filter(v => v.t < t + T.position.length() * .003);
  if (t <= 0 || wa.length < 6) return 0;
  const r = Math.min(...wa.map(v => v.r)), P = yomu(hada, M);
  const max = Math.max(...P.filter(v => v.t >= t).map(v => v.r));
  if (!(max > r * .98 && r > 0 && max < r * 2)) return 0;
  const W = M.clone().invert(), G = hada.geometry.attributes, fi = hada.skeleton.bones.indexOf(F);
  const ugoku = new Set();
  for (const v of P) {
    if (v.t <= t * .52) continue;
    let w = 0;
    for (let l = 0; l < 4; l++) if (G.skinIndex.getComponent(v.j, l) === fi) w += G.skinWeight.getComponent(v.j, l);
    // ひじの折り目に近い輪ほど、上腕の側を元の丸みのまま残す。
    const u = Math.max(ss(w, .92, .99), ss(v.t / t, .81, .98));
    const f = lerp(1, k.michi * r / max, ss(v.t, t * .52, t) * u);
    if (f === 1) continue;
    oku(G.position, v.j, v.p.multiplyScalar(f).addScaledVector(d, v.t).applyMatrix4(W));
    ugoku.add(v.j);
  }
  if (ugoku.size) hou(hada, ugoku);
  return ugoku.size;
}

// 動かした点だけ面積で重み付けした法線に替え、離れた所の陰影は残す。
function hou(o, S) {
  const g = o.geometry, G = g.attributes, I = g.index.array;
  const N = new Map([...S].map(j => [j, new V()]));
  for (let i = 0; i < I.length; i += 3) {
    const a = I[i], b = I[i + 1], c = I[i + 2];
    if (!S.has(a) && !S.has(b) && !S.has(c)) continue;
    const p = attr(G.position, a);
    const n = attr(G.position, b).sub(p).cross(attr(G.position, c).sub(p));
    N.get(a)?.add(n); N.get(b)?.add(n); N.get(c)?.add(n);
  }
  for (const [j, n] of N) if (n.lengthSq()) oku(G.normal, j, n.normalize());
  owari(o);
}

// 裏地だけ表地と三角形の割り方が違う。脚に引かれる量がずれると裏が点状に顔を出す。
function ura(o) {
  if (!o?.geometry.index) return 0;
  const g = o.geometry, G = g.attributes, I = g.index.array, P = ten(o).map(j => attr(G.position, j));
  const hako = new Box3().setFromPoints(P), c = hako.getCenter(new V()), h = hako.getSize(new V()).y;
  const muki = P.map((p, j) => p.clone().sub(c).setY(0).normalize().dot(attr(G.normal, j)));
  const omote = [];
  for (let i = 0; i < I.length; i += 3) {
    const a = [I[i], I[i + 1], I[i + 2]];
    if (a.every(j => muki[j] > .25)) omote.push({a, m: new Triangle(...a.map(j => P[j]))});
  }
  const ugoku = new Set();
  for (const [j, p] of P.entries()) {
    const hi = (p.y - hako.min.y) / h;
    if (muki[j] > -.55 || hi < .15 || hi > .48) continue;
    const x = new V(), b = new V();
    let d = h * .075, best;
    for (const a of omote) {
      a.m.closestPointToPoint(p, x);
      const t = x.distanceTo(p);
      if (t < d && a.m.getBarycoord(x, b)) { d = t; best = {a: a.a, w: b.toArray()}; }
    }
    if (!best) continue;
    const W = new Map();
    function yomu(i, u, m) {
      for (let l = 0; l < 4; l++) {
        const k = G.skinIndex.getComponent(i, l), w = u * G.skinWeight.getComponent(i, l);
        if (w) m.set(k, (m.get(k) || 0) + w);
      }
    }
    best.a.forEach((i, l) => yomu(i, best.w[l], W));
    const sa = new Map(W);
    yomu(j, -1, sa);
    const zure = Math.max(...Array.from(sa.values(), Math.abs));
    if (zure < .035) continue;
    // 粗い表の一枚をまたぐ所では、屈んだ時のたわみの分だけ裏へ逃がす。
    const yoyu = Math.max(0, h * .055 - d);
    if (yoyu) oku(G.position, j, p.clone().addScaledVector(attr(G.normal, j), yoyu));
    const A = [...W].sort((a, b) => b[1] - a[1]).slice(0, 4), sum = A.reduce((a, v) => a + v[1], 0);
    for (let l = 0; l < 4; l++) {
      G.skinIndex.setComponent(j, l, A[l]?.[0] || 0);
      G.skinWeight.setComponent(j, l, (A[l]?.[1] || 0) / sum);
    }
    ugoku.add(j);
  }
  if (ugoku.size) {
    G.skinIndex.needsUpdate = G.skinWeight.needsUpdate = true;
    hou(o, ugoku);
  }
  return ugoku.size;
}

// 残った肌は閉じた玉で、伸ばせる境界辺がない。足袋の上端と肌の断面から同じ材の筒を作る。
function sune(k, hada, tabi, H) {
  if (!hada || !tabi) return 0;
  const S = hada.skeleton, G = hada.geometry.attributes, A = tabi.geometry.attributes;
  if (!G.color || !A.skinIndex || !G.skinIndex) return 0;
  const p = [], c = [], si = [], sw = [], I = [], N = 13;
  const omosa = (a, i, j) => {
    let w = 0;
    for (let l = 0; l < 4; l++) if (a.skinIndex.getComponent(j, l) === i) w += a.skinWeight.getComponent(j, l);
    return w;
  };
  for (const s of sayu) {
    const F = H[s + 'Leg'], T = H[s + 'Foot'], f = S.bones.indexOf(F), t = S.bones.indexOf(T);
    const i = tabi.skeleton.bones.indexOf(F), M = jiku(hada, F), K = jiku(tabi, F);
    if (!M || !K || t < 0 || i < 0) return 0;
    const W = M.clone().invert(), L = T.position.length(), d = T.position.clone().normalize();
    const up = S.bones.indexOf(H[s + 'UpLeg']);
    if (up < 0) return 0;
    const thigh = new V().setFromMatrixPosition(S.boneInverses[up].clone().invert()).applyMatrix4(S.boneInverses[f]);
    const wa = ten(tabi).filter(j => omosa(A, i, j) > .75);
    const tama = ten(hada).filter(j => omosa(G, f, j) > .5);
    if (wa.length < 8 || tama.length < 12) return 0;
    const P = wa.map(j => attr(A.position, j).applyMatrix4(K)), C = naka(P);
    const U = tama.map(j => attr(G.position, j).applyMatrix4(M)), h = C.dot(d);
    if (h < .35 * L || h > .9 * L || U.some(v => v.dot(d) < h * .6)) return 0;
    const iro = naka(tama.map(j => attr(G.color, j)));
    const r = Math.min(...P.map(v => v.distanceTo(C))) * .77;
    if (r < L * .06 || r > L * .22) return 0;
    const x = P[0].clone().sub(C).cross(d).normalize(), y = d.clone().cross(x);
    const z = C.clone().addScaledVector(d, -h);
    // 口の重みからすねの骨へ。膝側は長い裾の中で丸く閉じる。
    const w = wa.reduce((a, j) => a + omosa(A, i, j), 0) / wa.length;
    let mae;
    // 元の点数の範囲に収める。膝より上の長さはももの骨から取る。
    for (const [u, b] of [[-.12,.88],[0,1],[.42,k.fukura],[.73,1.24],[1,1.16],
      [1.27,1.24],[1.65,1.35],[2.22,1.38],[2.55,0]]) {
      const a = z.clone().multiplyScalar(1 - ss(u, 0, 1));
      if (u <= 1) a.addScaledVector(d, h * (1 - u));
      else a.addScaledVector(thigh, (u - 1) / 1.55);
      const wu = ss(u, .46, 1.54);
      const start = p.length / 3, wt = (1 - w) * (1 - ss(u, 0, .14));
      for (let j = 0; j < (b ? N : 1); j++) {
        const phi = j * 2 * Math.PI / N;
        const v = a.clone().addScaledVector(x, r * b * Math.cos(phi)).addScaledVector(y, r * b * Math.sin(phi));
        v.applyMatrix4(W).toArray(p, p.length); iro.toArray(c, c.length);
        si.push(f, t, up, 0); sw.push(1 - wt - wu, wt, wu, 0);
      }
      if (mae != null) for (let j = 0; j < N; j++) {
        const l = (j + 1) % N;
        I.push(mae + j, start + (b ? j : 0), mae + l);
        if (b) I.push(mae + l, start + j, start + l);
      }
      mae = start;
    }
  }
  const g = new BufferGeometry();
  for (const [name, a, size] of [['position',p,3],['color',c,3],['skinIndex',si,4],['skinWeight',sw,4]]) {
    g.setAttribute(name, new BufferAttribute(name === 'skinIndex' ? new Uint16Array(a) : new Float32Array(a), size));
  }
  g.setIndex(I); g.computeVertexNormals();
  hada.geometry = g; hada.updateMorphTargets(); owari(hada);
  return p.length / 3;
}

export function nikuzuke(id, m) {
  const k = NIKU[id];
  if (!k) return;
  const get = na => m.mesh.find(o => o.isSkinnedMesh && o.name === na);
  const H = m.H, info = {};
  if (k.ude) {
    const y = b => b.getWorldPosition(new V()).y;
    const se = y(H.HeadTop_End || H.Head) - Math.min(...sayu.map(s => y(H[s + 'ToeBase'] || H[s + 'Foot'])));
    info.ude = sayu.map((s, i) => ude(k, get(k.ude), get(k.sode[i]), H[s + 'ForeArm'], H[s + 'Hand'], se));
    info.ura = ura(get(k.nuno));
  }
  if (k.kote) info.kote = kote(k, get(k.hada), get(k.kote), H.LeftForeArm, H.LeftHand);
  // すねは、長いすそが足をよけるようになるまで外す（いまは、足した肌がすそを突き抜ける）
  if (k.tabi && NAGAI_SUSO) info.sune = sune(k, get(k.hada), get(k.tabi), H);
  if (Object.values(info).flat().includes(0)) console.info('肉づけを見送り（寸法・部品）', id, info);
  return info;
}
