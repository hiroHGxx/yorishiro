// SHIGUSA の studio/hands.js の写し（scripts/utsusu-shigusa.mjs）。ここは直さない
// 袖から出る手。src/te.js（12-27 に合格した左手）と同じ寸法で、左右を別々に置けて、指の握りを 0〜1 で変えられる
// +X=指先、+Y=掌、左手は -Z が親指（右手は鏡なので +Z）
import {Group, Mesh, SphereGeometry, CapsuleGeometry, MeshStandardMaterial, Matrix4, Quaternion, Vector3, DoubleSide} from 'three';
const NAGA = [.078, .082, .071, .057, .062], D = Math.PI / 180;
export function hand(bone, finger, palm, color, right, size = 1) {
  const root = new Group(), x = finger.clone().normalize(), y = palm.clone().addScaledVector(x, -x.dot(palm)).normalize();
  root.quaternion.setFromRotationMatrix(new Matrix4().makeBasis(x, y, x.clone().cross(y)));
  bone.add(root);
  const katachi = new Group(); katachi.scale.set(size, size, right ? -size : size); root.add(katachi);
  const mat = color.isMaterial ? color : new MeshStandardMaterial({color, roughness: .85, side: DoubleSide});
  const part = (parent, geo, a, b, c) => { const o = new Mesh(geo, mat); o.position.set(a, b, c); o.frustumCulled = false; o.castShadow = true; parent.add(o); return o; };
  part(katachi, new SphereGeometry(1, 20, 14), .036, 0, 0).scale.set(.066, .032, .052);
  const joints = [];
  NAGA.forEach((L, i) => {
    const thumb = i === 4, r = thumb ? .016 : .013; let p = katachi;
    for (let j = 0; j < 3; j++) {
      const b = new Group(); p.add(b);
      if (j) b.position.x = L / 3; else if (thumb) b.position.set(.019, .012, -.034); else b.position.set(.074 - i * .002, 0, (i - 1.5) * .024);
      part(b, new CapsuleGeometry(r, L / 3, 5, 10), L / 6, 0, 0).rotation.z = Math.PI / 2;
      joints.push([b, i, j]); p = b;
    }
  });
  // yubi: 指ごとの曲げと扇（自作ポーズ用）。p={oya,hito,kusu,hira}（1=100%）、moto=立ち姿での握り、w=立ち姿からの度合い
  const GUN = ['hito', 'hito', 'kusu', 'kusu', 'oya'], OGI = [12, 4, -4, -13];
  const yubi = (p, moto, w) => {
    for (const [b, i, j] of joints) {
      const k = moto + (p[GUN[i]] - moto) * w, h = p.hira * w;
      if (i === 4) { b.rotation.y = j ? -.38 * k : .92 - 1.35 * k + h * .24; b.rotation.z = ([16, 12, 8][j] * (1 - k) + [44, 34, 24][j] * k) * D; }
      else { b.rotation.y = j ? 0 : OGI[i] * Math.max(0, h) * (1 - Math.max(0, k)) * D; b.rotation.z = ([5, 8, 4][j] * (1 - k) + [72, 78, 45][j] * k) * D; }
    }
  };
  // curl: 0=ひらく 1=にぎる、yasumi: 立ち姿の、かるく曲げた手へ寄せる度合い
  return {root, katachi, yubi, curl(c, yasumi = 0) {
    for (const [b, i, j] of joints) {
      const k = Math.max(c, yasumi * .22);
      if (i === 4) { b.rotation.y = j ? -.38 * k : .92 - 1.35 * k; b.rotation.z = ([16, 12, 8][j] * (1 - k) + [44, 34, 24][j] * k) * D; }
      else { b.rotation.y = 0; b.rotation.z = ([5, 8, 4][j] * (1 - k) + [72, 78, 45][j] * k) * D; }
    }
  }};
}