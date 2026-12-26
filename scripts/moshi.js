// 模擬の机 — 検査のときだけ頁に差し込む。模様のある机を描いて getUserMedia の代わりに流し、同じ動きの傾きも届ける。
// カメラの本当の位置がわかっているので、御霊の足もとがどれだけずれたかを画素で測れる
import * as THREE from 'three';

let W = 720,
  H = 1280;
const FOV = 64; // 映像の大きさと、長辺の画角（礎には教えない）
const c = document.createElement('canvas'),
  r = new THREE.WebGLRenderer({canvas: c, antialias: true, preserveDrawingBuffer: true});
r.setSize(W, H, false);
const ru = s => () => (s = (s * 16807) % 2147483647) / 2147483647,
  R = ru(20261225);
const s = new THREE.Scene();
s.background = new THREE.Color('#8d8578');
s.add(new THREE.HemisphereLight('#fff', '#8a7f74', 2.2));
const kg = new THREE.DirectionalLight('#fff3e0', 1.6);
kg.position.set(1, 2, 0.6);
s.add(kg);
// 机: 木目と、紙・文字・しみ
{
  const t = document.createElement('canvas');
  t.width = t.height = 2048;
  const x = t.getContext('2d');
  x.fillStyle = '#b48a5c';
  x.fillRect(0, 0, 2048, 2048);
  for (let i = 0; i < 900; i++) {
    x.strokeStyle = `rgba(${70 + R() * 60},${40 + R() * 40},${20 + R() * 20},${0.05 + R() * 0.22})`;
    x.lineWidth = 0.6 + R() * 3;
    const y = R() * 2048;
    x.beginPath();
    x.moveTo(0, y);
    x.bezierCurveTo(600, y + (R() - 0.5) * 60, 1400, y + (R() - 0.5) * 60, 2048, y + (R() - 0.5) * 40);
    x.stroke();
  }
  for (let i = 0; i < 260; i++) {
    x.fillStyle = `rgba(60,35,15,${0.1 + R() * 0.4})`;
    x.beginPath();
    x.ellipse(R() * 2048, R() * 2048, 1 + R() * 8, 1 + R() * 4, R() * 3, 0, 7);
    x.fill();
  }
  x.save();
  x.translate(1180, 1060);
  x.rotate(0.2);
  x.fillStyle = '#efeadd';
  x.fillRect(0, 0, 420, 560);
  x.fillStyle = '#333';
  x.font = '26px serif';
  for (let i = 0; i < 17; i++) x.fillText('月の欠けた夜は、札を机に'.slice(0, (5 + R() * 8) | 0), 24, 50 + i * 30);
  x.restore();
  x.save();
  x.translate(480, 820);
  x.rotate(-0.3);
  x.fillStyle = '#31506b';
  x.fillRect(0, 0, 300, 420);
  x.fillStyle = '#e4d9b8';
  x.font = '700 60px serif';
  x.fillText('帳', 110, 120);
  x.strokeStyle = '#e4d9b8';
  x.lineWidth = 5;
  x.strokeRect(18, 18, 264, 384);
  x.restore();
  const m = new THREE.CanvasTexture(t);
  m.colorSpace = THREE.SRGBColorSpace;
  m.anisotropy = 8;
  const d = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 1.6).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({map: m}));
  s.add(d);
}
// 机の上の物（面でない点も混ざるように）
for (const [x, z, w, h, d, k] of [
  [-0.33, -0.3, 0.1, 0.16, 0.1, '#7c3f35'],
  [0.36, -0.26, 0.14, 0.05, 0.2, '#4a5d49'],
  [0.05, -0.46, 0.3, 0.2, 0.06, '#cdbb95'],
  [-0.42, 0.12, 0.07, 0.1, 0.07, '#d8d2c4'],
]) {
  const t = document.createElement('canvas');
  t.width = t.height = 128;
  const q = t.getContext('2d');
  q.fillStyle = k;
  q.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 26; i++) {
    q.fillStyle = `rgba(${(R() * 255) | 0},${(R() * 255) | 0},${(R() * 200) | 0},.5)`;
    q.fillRect(R() * 128, R() * 128, 4 + R() * 26, 4 + R() * 26);
  }
  const m = new THREE.CanvasTexture(t);
  m.colorSpace = THREE.SRGBColorSpace;
  const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshLambertMaterial({map: m}));
  b.position.set(x, h / 2, z);
  b.rotation.y = R();
  s.add(b);
}

const cam = new THREE.PerspectiveCamera(FOV, W / H, 0.01, 10),
  T = new THREE.Vector3(),
  rec = [];
let t0 = 0,
  n = 0,
  ugoku = 1,
  taka = 0.4;
// 手持ちの動き: 弧を描いて回りこみ、すこし寄り、手ぶれが乗る
function michi(t) {
  const u = Math.max(0, t - 1.2) * ugoku,
    a = Math.sin(u * 0.55) * 0.62,
    d = 0.46 - 0.1 * Math.sin(u * 0.4),
    h = taka + 0.07 * Math.sin(u * 0.7) - 0.05 * Math.cos(u * 0.33);
  cam.position.set(Math.sin(a) * d + 0.004 * Math.sin(t * 9.1), h + 0.003 * Math.sin(t * 7.3), Math.cos(a) * d + 0.003 * Math.sin(t * 8.2));
  T.set(0.02 * Math.sin(u * 0.9) + 0.003 * Math.sin(t * 11), 0.02, 0.01 + 0.003 * Math.sin(t * 6));
  cam.up.set(0.03 * Math.sin(u * 0.8), 1, 0);
  cam.lookAt(T);
  cam.updateMatrixWorld(true);
}
const q1 = new THREE.Quaternion(-Math.SQRT1_2, 0, 0, Math.SQRT1_2).invert(),
  e = new THREE.Euler(),
  D = 180 / Math.PI,
  yaw = new THREE.Quaternion(),
  qz = new THREE.Quaternion(),
  Z = new THREE.Vector3(0, 0, 1);
// 傾き: 同じカメラの向きから alpha/beta/gamma を起こす。向きのずれ（方位の流れ）と細かい揺れを混ぜる
function katamuki(t) {
  michi(t);
  const q = cam.quaternion
    .clone()
    .premultiply(yaw.setFromAxisAngle(new THREE.Vector3(0, 1, 0), 1.1 + t * 0.002))
    .multiply(qz.setFromAxisAngle(Z, (screen.orientation ? screen.orientation.angle : 0) / D))
    .multiply(q1);
  e.setFromQuaternion(q, 'YXZ');
  const z = () => (Math.random() - 0.5) * 0.05;
  const ev = new Event('deviceorientation');
  Object.assign(ev, {alpha: e.y * D + z(), beta: e.x * D + z(), gamma: -e.z * D + z()});
  window.dispatchEvent(ev);
}
// 何コマ目かを、画面の下の端に白黒の升で書きこむ
const ov = document.createElement('canvas');
ov.width = W;
ov.height = H;
const o = ov.getContext('2d', {alpha: false});
function kaku() {
  const t = (performance.now() - t0) / 1000;
  michi(t);
  r.render(s, cam);
  o.drawImage(c, 0, 0);
  const k = n++;
  for (let i = 0; i < 14; i++) {
    o.fillStyle = (k >> i) & 1 ? '#fff' : '#000';
    o.fillRect(i * 20, H - 20, 20, 20);
  }
  rec[k] = {t, p: cam.position.clone(), v: cam.matrixWorldInverse.clone(), P: cam.projectionMatrix.clone()};
}
window.moshi = {
  rec,
  damatte: false, // 傾きの知らせだけを止める（Android の Chrome は、台に置いて動かないと、知らせてこなくなる）
  ugoku: v => {
    ugoku = v;
  },
  // 目の高さ（m）。低くすると、机を浅く見下ろす
  takasa: v => {
    taka = v;
  },
  hajime() {
    t0 = performance.now();
    this.koma = setInterval(kaku, 1000 / 30);
    setInterval(() => this.damatte || katamuki((performance.now() - t0) / 1000 - 0.012), 1000 / 60);
    navigator.mediaDevices.getUserMedia = async () => ov.captureStream(30);
  },
  // 映像のコマだけを止める（電話や Siri に割り込まれた iPhone の真似。切れたとは言わず、黙る）
  tomeru() {
    clearInterval(this.koma);
  },
  // 縦横の持ち替え: 映像の縦横が入れ替わる（長辺の画角は同じ）
  mochikae() {
    [W, H] = [H, W];
    r.setSize(W, H, false);
    ov.width = W;
    ov.height = H;
    cam.aspect = W / H;
    cam.fov = W > H ? 2 * Math.atan((Math.tan(FOV / D / 2) * H) / W) * D : FOV;
    cam.updateProjectionMatrix();
  },
  // 升を読む
  yomu(v) {
    const q =
      this.q || (this.q = Object.assign(document.createElement('canvas'), {width: 280, height: 20}).getContext('2d', {willReadFrequently: true}));
    q.drawImage(v, 0, v.videoHeight - 20, 280, 20, 0, 0, 280, 20);
    const d = q.getImageData(0, 10, 280, 1).data;
    let k = 0;
    for (let i = 0; i < 14; i++) if (d[(i * 20 + 10) * 4] > 127) k |= 1 << i;
    return k;
  },
  // 画面の点（0〜1）を、k コマ目の本当の机へ打つ
  utsu(k, u, v) {
    const a = rec[k],
      x = new THREE.Vector3(u * 2 - 1, 1 - v * 2, 0.5).applyMatrix4(a.P.clone().invert()).applyMatrix4(a.v.clone().invert()).sub(a.p).normalize();
    const t = -a.p.y / x.y;
    return a.p.clone().addScaledVector(x, t);
  },
  utsusu(k, X) {
    const a = rec[k],
      x = X.clone().applyMatrix4(a.v).applyMatrix4(a.P);
    return [x.x * 0.5 + 0.5, 0.5 - x.y * 0.5];
  },
};
