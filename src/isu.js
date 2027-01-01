// 腰かけ — 座るあいだだけ、体のうしろに出る小さな木の台。寸法は SHIGUSA の studio/isu.js が決め、焼いた動き（ugoki/）に入っている（丈を1とする）
import * as THREE from 'three';
// 角を落とした箱（面6・ふち12・かど8）。底が 0。大きさのまま作る（あとで伸ばすと、落とした角がゆがむ）
function hako(w, h, d, r) {
  const R = [w / 2, h / 2, d / 2],
    P = [],
    // k の向きの面の、かど s の点。ほかの二つの向きには r だけ内がわ
    ten = (s, k) => s.map((v, i) => v * (i === k ? R[i] : R[i] - r)),
    men = (...A) => {
      const [a, b, c] = A.map(p => new THREE.Vector3(...p)),
        ura = b.clone().sub(a).cross(c.clone().sub(a)).dot(a.clone().add(b).add(c)) < 0; // 外を向いていなければ、裏返す
      for (let i = 1; i + 1 < A.length; i++) P.push(...A[0], ...(ura ? [...A[i + 1], ...A[i]] : [...A[i], ...A[i + 1]]));
    },
    F = [-1, 1];
  for (const k of [0, 1, 2]) {
    const [i, j] = [(k + 1) % 3, (k + 2) % 3],
      s = (a, b, c) => Object.assign([0, 0, 0], {[k]: a, [i]: b, [j]: c});
    for (const a of F) {
      men(ten(s(a, -1, -1), k), ten(s(a, 1, -1), k), ten(s(a, 1, 1), k), ten(s(a, -1, 1), k));
      for (const b of F) men(ten(s(-1, a, b), i), ten(s(1, a, b), i), ten(s(1, a, b), j), ten(s(-1, a, b), j));
    }
  }
  for (const a of F) for (const b of F) for (const c of F) men(...[0, 1, 2].map(k => ten([a, b, c], k)));
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  g.computeVertexNormals();
  return g.translate(0, h / 2, 0);
}
export class Koshikake {
  constructor([w, h, d, z]) {
    this.g = new THREE.Group();
    this.k = 0;
    this.dai = 1;
    const ki = (this.ki = new THREE.MeshStandardMaterial({color: 0x6e4630, roughness: 0.75, name: 'koshikake ki'})),
      nuno = (this.nuno = new THREE.MeshStandardMaterial({color: 0x4a2f5e, roughness: 0.95, name: 'koshikake nuno'})),
      shiki = Math.min(0.022, h * 0.16), // 敷物の厚み
      ita = 0.02,
      oku = (geo, zai, x, y, k) => {
        const m = new THREE.Mesh(geo, zai);
        m.name = 'koshikake';
        m.position.set(x, y, k);
        m.castShadow = m.receiveShadow = true;
        this.g.add(m);
      };
    oku(hako(w * 0.94, shiki, d * 0.94, shiki * 0.45), nuno, 0, h - shiki, z);
    oku(hako(w, ita, d, 0.004), ki, 0, h - shiki - ita, z);
    for (const s of [-1, 1]) oku(hako(ita, h - shiki - ita, d * 0.82, 0.003), ki, s * (w / 2 - ita * 1.6), 0, z);
    oku(hako(w - ita * 4, ita, ita, 0.003), ki, 0, h * 0.3, z);
    this.g.visible = false;
  }
  // suwaru=座る動きのあいだか。dai=丈1の、ここでの大きさ。miesou=体の見え方（0〜1）
  update(dt, suwaru, dai, miesou) {
    this.dai = dai;
    const saki = suwaru && miesou > 0.5 ? 1 : 0;
    this.k = saki ? Math.min(1, this.k + dt / 0.22) : Math.max(0, this.k - dt / 0.22);
    this.g.visible = this.k > 0;
    if (!this.g.visible) return;
    const e = 1 - (1 - this.k) ** 3; // 床から、すっと立ち上がる
    this.g.scale.set(dai * (0.7 + 0.3 * e), dai * e, dai * (0.7 + 0.3 * e));
  }
  suteru() {
    this.g.removeFromParent();
    this.g.traverse(o => o.geometry && o.geometry.dispose());
    this.ki.dispose();
    this.nuno.dispose();
  }
}
