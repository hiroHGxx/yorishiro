// 組む — 描く手順（シェーダ）を、画面を止めずに組み立てる
// 途中で絵の土台（WebGL）が落ちると、three.js の待ちは返ってこない。そこで切り上げる（土台が戻ったあと、描くときに組み直される）
export const kumu = (r, ...a) =>
  new Promise((ok, ng) => {
    if (r.getContext().isContextLost()) return ok();
    const c = r.domElement,
      owari = f => v => {
        c.removeEventListener('webglcontextlost', ochita);
        f(v);
      },
      ochita = owari(ok);
    c.addEventListener('webglcontextlost', ochita);
    r.compileAsync(...a).then(ochita, owari(ng));
  });
