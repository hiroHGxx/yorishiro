// SHIGUSA の studio/suso.js の写し（scripts/utsusu-shigusa.mjs）。ここは直さない
import {Box3, Ray, Bone, Object3D, Quaternion, Vector3 as V, Matrix4, Skeleton, MathUtils} from 'three';

const {smoothstep, clamp, lerp} = MathUtils;
const N = 17, RAD = Math.PI*2/N, SUIHEI = Math.PI*.495, OMOSA = .22, NARASHI = 9;
const HIZA = .8, HABA = 2.04, YOSE = .415, TARUMI = .83;
const SUSO = {
  yama: {
    soto:'Yama_Skirt', kin:'Yama_SkirtPattern',
    ashi:['Yama_Legs','Yama_LegsSkin','Yama_RestoredLegsTrial'],
    suji:20, fushi:5, kuchi:.16, kou:.50, kakato:.52, haba:.94, hajime:.07, owari:.32, asobi:.14,
    hiza:.34, kubi:.71, maru:1.52, yoke:.24, atsumi:.13, uchi:.98, sotoHaba:2.45,
    aki:1.85, saki:.785, ushiro:.28, sune:.34, nobose:.43, taka:.105, koshi:.30,
    suki:.065, yuka:.30, narashi:.56, nobi:1.09, tate:.68, kai:5,
    kado:[.91,2.67], de:[.55,1.17], hiro:[.72,3.1], aida:[1.17,2.35],
    tani:[.765,.996], taore:[-.54,-.05], neseru:[-.59,-.14], age:.715,
    yama:.136, fukura:.41, sotoDe:.48, ue:.83, mae:.095, hashi:.052,
    tare:.37, hiki:.13, osu:2, hedate:.055, kakari:.22, nige:[.08,.18]
  },
  shion: {
    soto:'Shion_Skirt', ura:'Shion_Skirt_Inner', obi:'Shion_SashBow',
    ashi:/Shion_Legs|toe_feet/, sune:'Shion_Legs',
    hada:[['Shion_LegsSkin_1','Shion_LegsSkin_2'],
      ['Continuous_body_and_five-toe_feet','Continuous_body_and_five-toe_feet_1']],
    futosa:.91, age:1.16, yoyu:-.04, hiki:.352, ori:[1,.96,.66],
    nobi:1.23, musubi:.70, de:.116
  },
  oto: {
    soto:'Oto_Skirt', obi:/c7382b001_fixed$/, ashi:/c7382b_1$|Spats/, sune:/c7382b_1$/,
    spats:'Oto_Spats', modoshi:.175,
    futosa:1.07, age:1.035, yoyu:.11, hiki:.254, ori:[1,.92,.49],
    nobi:1.23, musubi:.36, de:.042
  },
  sakuya: {
    soto:'Sakuya_Skirt', ura:'Sakuya_SkirtLining', obi:'Sakuya_Obi',
    ashi:/Body_Legs|SkirtFront/, sune:/Body_Legs/, mae:'Sakuya_SkirtFront',
    kuchi:{yose:.196, sune:.14, mae:-.035, koshi:.067, shime:.033},
    futosa:1.095, age:1.09, yoyu:.074, hiki:.225, ori:[1,.93,.46],
    nobi:1.13, musubi:.78, de:.128
  }
};

const koma = (o, f) => Array.from({length:o.geometry.attributes.position.count}, (_, i) => f(i));
function ichi(o, inv) {
  const m = new Matrix4().multiplyMatrices(inv, o.matrixWorld);
  return koma(o, i => o.getVertexPosition(i, new V()).applyMatrix4(m));
}
const wari = (L, t) => L.sort((a,b) => a-b)[Math.floor((L.length-1)*t)];
const kaku = p => (Math.atan2(p.z,p.x) / RAD + N) % N;

// 腰の子。親から見た脚の向きだけで解くので、台ごと寝かせても、控えを戻しても同じ。
class Wa extends Object3D {
  updateMatrixWorld(f) { this.oku(); super.updateMatrixWorld(f); }
  updateWorldMatrix(p,c) { this.oku(); super.updateWorldMatrix(p,c); }
  tasu() {
    const b = new Bone();
    b.name = 'suso_' + this.children.length;
    b.matrixAutoUpdate = false;
    this.add(b);
    return b;
  }
}

function tsuku(b,oya) {
  while(b && b!==oya)b=b.parent;
  return !!b;
}

// 骨は動かさず、脚を前と外へ出した時の面を重みから復元する。
// 公式で布が脚を避けるようになったら、差し替えない。
function ataru(soto, P, ashi, L, naga) {
  const q=new V(), ray=new Ray(), hit=new V(), kado=new Box3();
  for(const l of L) {
    const a=l.u.position, b=new V(.74,-.36,.57*Math.sign(a.z)).normalize();
    const rot=new Quaternion().setFromUnitVectors(l.moto,b);
    const zure=naga && b.clone().sub(l.moto).multiplyScalar(l.naga);
    function mageta(o,p) {
      const A=o.geometry.attributes;
      const ugoku=o.skeleton.bones.map(v=>tsuku(v,l.u));
      return p.map((v,i)=>{
        let w=0;
        for(let j=0;j<4;j++)if(ugoku[A.skinIndex.getComponent(i,j)])w+=A.skinWeight.getComponent(i,j);
        if(naga)return v.clone().addScaledVector(zure,w);
        return v.clone().lerp(q.copy(v).sub(a).applyQuaternion(rot).add(a),w);
      });
    }
    const n=mageta(soto,P), I=soto.geometry.index.array;
    for(const [o,p] of ashi) {
      const t=mageta(o,p), J=o.geometry.index.array;
      for(let i=0;i<J.length;i+=3) {
        const x=t[J[i]], y=t[J[i+1]], z=t[J[i+2]];
        const f=q.subVectors(x,a).dot(b)/l.naga;
        if(!naga && (f<.34 || f>1.12 || q.lengthSq()>l.naga*l.naga*1.6))continue;
        const box=new Box3().setFromPoints([x,y,z]);
        for(let j=0;j<I.length;j++) {
          const u=n[I[j]], v=n[I[j%3===2?j-2:j+1]];
          if(!box.intersectsBox(kado.makeEmpty().expandByPoint(u).expandByPoint(v)))continue;
          ray.origin.copy(u);
          const d=ray.direction.subVectors(v,u).lengthSq();
          ray.direction.normalize();
          if(ray.intersectTriangle(x,y,z,false,hit) && hit.distanceToSquared(u)<d)return true;
        }
      }
    }
  }
  return false;
}

// ポーズ画面の強さゼロにも膝の曲げがある。接触前の小さい回転は元の脚の重みで残す。
// 帯の裏まで含む部品では、結びだけを対象にする。
function asobi(o, moto, L, fusa) {
  const A=moto.geometry.attributes, P=o.geometry.attributes.position;
  const M=o.bindMatrix, inv=M.clone().invert(), src=P.array.slice();
  const f=L.map(l=>{
    const I=[], W=[], ashi=moto.skeleton.bones.map(v=>tsuku(v,l.u));
    for(const i of fusa || koma(o,i=>i)){
      let w=0;
      for(let n=0;n<4;n++)if(ashi[A.skinIndex.getComponent(i,n)])w+=A.skinWeight.getComponent(i,n);
      if(w>0){ I.push(3*i); W.push(w); }
    }
    if(!I.length)return;
    const jiku=l.kijun || l.u.matrix;
    const b=jiku.clone().invert().multiply(M), m=new Matrix4();
    return t=>{
      const e=m.multiplyMatrices(inv,jiku).multiply(b).elements, p=P.array;
      e[0]--;e[5]--;e[10]--;
      for(let n=0;n<I.length;n++){
        const i=I[n], x=src[i], y=src[i+1], z=src[i+2], w=W[n]*t;
        p[i]+=w*(x*e[0]+y*e[4]+z*e[8]+e[12]);
        p[i+1]+=w*(x*e[1]+y*e[5]+z*e[9]+e[13]);
        p[i+2]+=w*(x*e[2]+y*e[6]+z*e[10]+e[14]);
      }
    };
  }).filter(Boolean);
  if(f.length)return t=>{
    P.array.set(src);
    if(t>0)for(const fn of f)fn(t);
    P.needsUpdate=true;
  };
}

export function suso(m, id) {
  const k = SUSO[id];
  if (!k) return;
  const {H, mesh} = m, koshi = H.Hips;
  const sagasu = na => mesh.find(o => o.visible && o.isSkinnedMesh &&
    (na instanceof RegExp ? na.test(o.name) : o.name === na));
  const soto = sagasu(k.soto), ura = sagasu(k.ura), mae = sagasu(k.mae), obi = sagasu(k.obi);
  const L = ['Left','Right'].map(s => ({u:H[s+'UpLeg'], h:H[s+'Leg'], foot:H[s+'Foot']}));
  if(k.kin)return nagai(m,k,sagasu,L,r=>console.info(id+'のすそはそのまま（'+r+'）'));
  const sune=sagasu(k.sune), pants=sagasu(k.spats);
  const hada=k.hada?.flat().map(sagasu) ?? [];
  const ashi = mesh.filter(o => o.visible && o.isSkinnedMesh && k.ashi.test(o.name));
  const yameta = r => console.info(id + 'のすそはそのまま（' + r + '）');
  if (!soto || !sune || !koshi || !obi || k.ura && !ura || k.mae && !mae ||
      k.spats && !pants || hada.some(o=>!o?.geometry.attributes.color) ||
      L.some(({u,h,foot}) => u?.parent!==koshi || h?.parent!==u || foot?.parent!==h ||
        pants && !pants.skeleton.bones.includes(u))) return yameta('部品か骨が違う');
  const buhin=[soto,obi,ura,...ashi].filter(Boolean);
  if(buhin.some(o=>{
    const {index,attributes:A}=o.geometry;
    return !index || !A.position || A.position.isInterleavedBufferAttribute || !A.normal || !A.skinWeight || !A.skinIndex;
  })) return yameta('面か重みがない');
  const inv = koshi.matrixWorld.clone().invert(), P = ichi(soto, inv);
  const top = Math.max(...P.map(p => p.y)), len = top - wari(P.map(p => p.y), .06);
  if(!(len>0))return yameta('丈が測れない');
  const kata=ashi.map(o=>[o,ichi(o,inv)]), ten=kata.flatMap(([,p])=>p);
  for (const l of L) {
    const a = l.u.position, d = l.h.position.clone().applyQuaternion(l.u.quaternion);
    l.jiku = l.h.position.clone().normalize();
    l.naga = d.length();
    l.moto = d.normalize();
    l.muki = new V();
    const r = [];
    for (const p of ten) {
      const v = p.clone().sub(a), t = v.dot(d);
      if (t < l.naga*.55 || t > l.naga*1.24 || v.length() > l.naga*1.45) continue;
      const h = v.addScaledVector(d,-t).length();
      if (h < l.naga*.54) r.push(h);
    }
    l.haba = wari(r,.77);
    if (!l.haba) return yameta('脚の太さが測れない');
  }
  if (!ataru(soto,P,kata,L)) return yameta('試しに脚を上げても当たらない');
  // 前だけで閉じた房を拾い、帯本体の重みは残す。
  const O=ichi(obi,inv), fusa=mure(obi).filter(G=>G.every(i=>O[i].x>0)).flat();
  const idx=obi.geometry.attributes.skinIndex;
  if(obi.skeleton.bones.length+N*4>2**(8*idx.array.BYTES_PER_ELEMENT))return yameta('帯の骨が多い');
  if(!fusa.length)return yameta('結びが見つからない');
  const wa = new Wa(), eri = P.filter(p => top-p.y < len*.08);
  const suji = Array.from({length:N}, (_, i) => {
    const x = Math.cos(i*RAD), z = Math.sin(i*RAD);
    const r = p => p.x*x+p.z*z;
    const ue = Math.max(...eri.map(r)), sita = Math.max(...P.map(r));
    return {x,z,ue,sita,hiraki:Math.atan2(sita-ue,len),jiku:new V(-z,0,x),
      p:Array.from({length:4},()=>new V()), r:[], b:Array.from({length:4},()=>wa.tasu()), a:0, age:0};
  });
  const bones = wa.children.slice();
  for (let i=0;i<N;i++) {
    const s=suji[i], h=suji[(i+1)%N];
    for(let j=0;j<4;j++){
      const a=lerp(s.ue,s.sita,j/3),b=lerp(h.ue,h.sita,j/3);
      s.r.push(Math.hypot(s.x*a-h.x*b,s.z*a-h.z*b)*k.nobi);
    }
  }
  const obiNe=suji.map(()=>wa.tasu());
  function tsukeru(o, musubi=false) {
    o.geometry = o.geometry.clone();
    const A = o.geometry.attributes, p = musubi ? O : o===soto ? P : ichi(o,inv);
    const M = o.bindMatrix.clone().invert(), G = inv.clone().multiply(o.matrixWorld);
    const S=o.skeleton, n=musubi ? S.bones.length : 0;
    const I=musubi ? fusa : p.keys();
    for (const i of I) {
      const t=kaku(p[i]), j=Math.floor(t);
      const f=clamp(3*(top-p[i].y)/len,0,3), k=Math.min(2,Math.floor(f));
      const v=o.getVertexAttribute('normal',i,new V()).transformDirection(G).transformDirection(M);
      const q=p[i].applyMatrix4(M);
      A.position.setXYZ(i,q.x,q.y,q.z);
      A.normal.setXYZ(i,v.x,v.y,v.z);
      const u=t-j, w=f-k, a=n+j*4+k, b=n+((j+1)%N)*4+k;
      A.skinIndex.setXYZW(i,a,b,a+1,b+1);
      // 整数の重みを四捨五入しても、台を動かした分が残らないようにする。
      const W=A.skinWeight, a0=(1-u)*(1-w), a1=u*(1-w), a2=(1-u)*w;
      W.setXYZ(i,a0,a1,a2);
      W.setW(i,Math.max(0,1-W.getX(i)-W.getY(i)-W.getZ(i)));
    }
    const mi=bones.map(()=>new Matrix4());
    const yui=bones.map((b,i)=>i%4===0?obiNe[i/4]:b);
    o.skeleton = musubi ? new Skeleton([...S.bones,...yui],[...S.boneInverses,...mi])
      : new Skeleton(bones,mi);
  }
  m.sokoMesh = mesh.map(o => buhin.includes(o) ? Object.assign(Object.create(o),
    {geometry:o.geometry, skeleton:o.skeleton, visible:o.visible}) : o);
  tsukeru(obi,true);
  tsukeru(soto);
  if (ura) tsukeru(ura);
  const susoHiza=k.hada && kyahan(sune,L,wa,inv);
  if(k.hada) L.forEach((l,i)=>futomomo(...k.hada[i].map(sagasu),l,inv));
  const susumu=mae ? hakama(mae,L,wa,inv,k.kuchi) : pants && spats(pants,L,wa,k.modoshi);
  const nokosu=[soto,ura,obi,mae].filter(Boolean)
    .map(o=>asobi(o,m.sokoMesh[mesh.indexOf(o)],L,o===obi ? fusa : null)).filter(Boolean);
  const t = new V(), q = new V(), shita = new V();
  wa.oku = () => {
    for (const l of L) {
      l.muki.copy(l.jiku).applyQuaternion(l.u.quaternion);
      l.de = l.moto.distanceTo(l.muki);
    }
    const ugoki=smoothstep(Math.max(L[0].de,L[1].de),.065,.19);
    for(const fn of nokosu)fn(1-ugoki);
    susumu?.(ugoki);
    susoHiza?.();
    shita.set(0,-1,0).transformDirection(inv.copy(koshi.matrixWorld).invert());
    // 筋の面に投影したももの上側の接線を取る。水平を越す膝は布の前に出す。
    for (const s of suji) {
      s.a=0;s.taka=0;
      for (const l of L) {
        const p=t.copy(l.u.position).addScaledVector(l.muki,HIZA*l.naga);
        const r=p.x*s.x+p.z*s.z, w=Math.abs(p.x*s.z-p.z*s.x);
        const h=l.haba*k.futosa;
        if (r<=0 || w>=h*HABA) continue;
        const d=r-s.ue, y=Math.max(.12*len,top-p.y);
        const a=Math.atan2(d,y)+Math.asin(Math.min(.96,h/Math.hypot(d,y)));
        const f=smoothstep(l.de,.075,.33)*smoothstep(r,0,h);
        const limit=Math.min(l.de*1.52,k.age,Math.PI*.49-s.hiraki);
        s.taka=Math.max(s.taka,smoothstep(l.muki.y,-.106,.265)*(1-smoothstep(w/h,.55,1.85))*f);
        s.a=Math.max(s.a,Math.min(limit,a-s.hiraki+k.yoyu)*f*(1-smoothstep(w/h,.99,HABA)));
      }
    }
    for (let i=0;i<N;i++) {
      const s=suji[i], mae=suji[(i+N-1)%N], ato=suji[(i+1)%N];
      const m=Math.max(mae.a,ato.a), n=Math.min(mae.a,ato.a);
      s.nami=.5*s.taka+.25*(mae.taka+ato.taka);
      s.age=.60*s.a+.32*m+.08*n;
    }
    for (let i=0;i<N;i++) {
      const s=suji[i];
      const a=.74*s.age+.13*(suji[(i+N-1)%N].age+suji[(i+1)%N].age);
      const g=(shita.x*s.x+shita.z*s.z)*OMOSA;
      const nagasa=s.nagasa=len/(3*Math.cos(s.hiraki));
      let r=s.ue-len*YOSE*s.nami, y=top+len*(k.hiki*smoothstep(a,0,1.06)+.087*s.nami);
      for(let j=0;j<=3;j++){
        const b=a*k.ori[Math.min(j,2)]*(1-TARUMI*s.nami)+g*j/3;
        const z=Math.min(SUIHEI,s.hiraki+b);
        const M=s.b[j].matrix.makeRotationAxis(s.jiku,z-s.hiraki);
        const x=s.ue+(s.sita-s.ue)*j/3;
        q.set(x*s.x,top-len*j/3,x*s.z).applyMatrix4(M);
        s.p[j].set(r*s.x,y,r*s.z);
        M.setPosition(q.negate());
        r+=nagasa*Math.sin(z);
        y-=nagasa*Math.cos(z);
      }
    }
    // 横へ張る所だけ両隣と分け合う。縦の三節は毎回、元の長さに戻す。
    for(let loop=0;loop<NARASHI;loop++) {
      for(let i=0;i<N;i++){
        const s=suji[i], h=suji[(i+1)%N];
        for(let j=0;j<4;j++){
          const p=s.p[j], v=h.p[j], d=t.subVectors(v,p).length();
          if(d<=s.r[j])continue;
          t.multiplyScalar(.48*(1-s.r[j]/d));
          p.add(t);v.sub(t);
        }
      }
      for(const s of suji)for(let j=1;j<=3;j++){
        const p=s.p[j-1],v=s.p[j];
        v.copy(t.subVectors(v,p).setLength(s.nagasa)).add(p);
      }
    }
    for(const s of suji)for(let j=0;j<4;j++){
      const M=s.b[j].matrix;
      M.setPosition(q.setFromMatrixPosition(M).add(s.p[j]));
    }
    for(let i=0;i<N;i++){
      const e=obiNe[i].matrix.identity().elements, m=suji[i].b[0].matrix.elements;
      const s=suji[i];
      // 結びの上側まで裾と同じだけ倒すと、帯の中へ後退する。
      for(let j=0;j<12;j++) e[j]=lerp(e[j],m[j],k.musubi*.42);
      q.set(s.ue*s.x,top,s.ue*s.z);
      t.copy(q).applyMatrix4(obiNe[i].matrix).negate().add(q);
      const de=len*s.age*k.de;
      t.x+=(s.p[0].x-q.x)*.2+de*s.x;
      t.y+=(s.p[0].y-top)*k.musubi*.72;
      t.z+=(s.p[0].z-q.z)*.2+de*s.z;
      obiNe[i].matrix.setPosition(t);
    }
  };
  koshi.add(wa);
  wa.updateMatrixWorld(true);
}

function mure(o) {
  const g=o.geometry, a=g.index.array;
  const r=koma(o,i=>i);
  const root=j=>{while(r[j]!==j)j=r[j];return j;};
  for(let i=0;i<a.length;i+=3){
    r[root(a[i+1])]=root(a[i]); r[root(a[i+2])]=root(a[i]);
  }
  return Object.values(Object.groupBy([...new Set(a)],root));
}

// 前布は左右の短パンと中央のまち。膝の曲げを口だけに少し渡す。
function hakama(o,L,wa,inv,kuchi) {
  o.geometry=o.geometry.clone();
  const A=o.geometry.attributes, p=ichi(o,inv);
  const bones=[L[0].u.parent],mi=[new Matrix4()];
  const M=o.bindMatrix.clone().invert();
  const G=inv.clone().multiply(o.matrixWorld);
  for(let n=0;n<p.length;n++){
    const q=p[n].clone().applyMatrix4(M);
    const v=o.getVertexAttribute('normal',n,new V()).transformDirection(G).transformDirection(M);
    A.position.setXYZ(n,q.x,q.y,q.z);
    A.normal.setXYZ(n,v.x,v.y,v.z);
    A.skinIndex.setXYZW(n,0,0,0,0); A.skinWeight.setXYZW(n,1,0,0,0);
  }
  const groups=mure(o);
  for (const l of L) {
    const b=wa.tasu(), j=bones.push(b)-1, ueB=wa.tasu();bones.push(ueB);
    const z=l.u.matrix.clone().invert(), h=l.jiku, y=l.h.position;
    const d=new V(), q=new V(), rot=new Quaternion(), tilt=new Quaternion(),moto=l.u.quaternion.clone();
    const id=new Quaternion(), c=new V(), sh=new V();
    mi.push(z,z);
    l.kuchi=ugoki=>{
      const a=d.copy(l.foot.position).applyQuaternion(l.h.quaternion).normalize();
      const t=ugoki*Math.max(smoothstep(a.angleTo(h),.356,.92),smoothstep(l.moto.distanceTo(l.muki),.06,.46)*.6);
      rot.copy(moto).slerp(l.u.quaternion,ugoki*(1-kuchi.koshi*t));
      tilt.setFromUnitVectors(h,a);
      rot.multiply(tilt.slerp(id,1-kuchi.sune*t));
      const v=q.copy(y).multiplyScalar(1-kuchi.yose*t);
      a.addScaledVector(h,-a.dot(h));
      a.divideScalar(Math.max(.35,a.length()));
      v.addScaledVector(a,kuchi.mae*l.naga*t);
      v.applyQuaternion(tilt.copy(moto).slerp(l.u.quaternion,ugoki)).add(l.u.position);
      const m=b.matrix.makeRotationFromQuaternion(rot).scale(a.setScalar(1-kuchi.shime*t));
      const delta=v.sub(d.copy(y).applyMatrix4(m));
      const off=q.copy(delta).sub(l.u.position);
      const r=.85;
      sh.copy(off).multiplyScalar(r/l.naga);
      const e=m.elements;
      for(let k=0;k<3;k++)for(let i=0;i<3;i++)e[k*4+i]+=sh.getComponent(i)*h.getComponent(k);
      m.setPosition(off.multiplyScalar(1-r).add(l.u.position));
      const m2=ueB.matrix.copy(m);
      const k=smoothstep(l.muki.y,-.92,-.08);
      c.copy(l.u.position).multiplyScalar(1-.085*k);
      c.y-=l.naga*.155*k;
      m2.scale(d.setScalar(1-.13*k)).setPosition(c);
    };
    for(const G of groups){
      const c=G.reduce((s,j)=>s+p[j].z,0)/G.length;
      if(c*l.u.position.z<.2*l.u.position.z**2) continue;
      for(const n of G) {
        const w=1-smoothstep((l.u.position.y-p[n].y)/l.naga,.15,.95);
        A.skinIndex.setXYZW(n,j,j+1,0,0);
        A.skinWeight.setXYZW(n,1-w,w,0,0);
      }
    }
  }
  o.skeleton=new Skeleton(bones,mi);
  return w=>L.forEach(l=>l.kuchi(w));
}

// 同じ脚が肌と影色の二つの材に分かれている。輪を共有して継ぎ目の色と法線を揃える。
function futomomo(o,oku,l,inv){
  const g=o.geometry.clone(), A=g.attributes, p=ichi(o,inv), ura=ichi(oku,inv);
  if (p.length!==ura.length || p.some((v,i)=>v.distanceTo(ura[i])>l.naga*.001)) return;
  const a=l.u.position, h=l.h.position.clone().applyQuaternion(l.u.quaternion).add(a);
  const y=p.map(v=>(a.y-v.y)/l.naga);
  const top=Math.min(...y);
  if(top<.12||top>.42)return;
  const s=o.skeleton, i=s.bones.indexOf(l.u), j=s.bones.indexOf(l.h);
  const M=o.bindMatrix.clone().invert();
  const D=inv.clone().multiply(o.matrixWorld);
  const c=new V(), C=A.color;
  let n=0;
  for(const k of new Set(g.index.array))if(y[k]>.85&&y[k]<1.05){
    c.add(new V().fromBufferAttribute(C,k)); n++;
  }
  c.divideScalar(n);
  const r=l.naga*.245;
  for(let k=0;k<p.length;k++){
    const t=y[k], v=p[k];
    const x=smoothstep(t,.26,.97), w=1-smoothstep(t,.7,1.02);
    const normal=o.getVertexAttribute('normal',k,new V()).transformDirection(D);
    if(w>0){
      const f=new V(normal.x,0,normal.z);
      const radius=f.length()<.25?0:r*lerp(.63,1,x);
      const u=a.clone().multiplyScalar(.65+.35*x);
      u.y=a.y-l.naga*(t-(top-.11)*(1-smoothstep(t,top,.87)));
      u.x=lerp(a.x,h.x*.12,x);
      u.addScaledVector(f.normalize(),radius);
      v.lerp(u,w);
      const z=new V().fromBufferAttribute(C,k).lerp(c.clone().multiplyScalar(.88+.1*x),w);
      C.setXYZ(k,z.x,z.y,z.z);
    }
    const b=smoothstep(t,.85,1.25), c0=(1-b)*(1-smoothstep(t,.26,1.14));
    const hip=s.bones.indexOf(l.u.parent);
    const f=smoothstep(t,.75,1.10);
    A.skinIndex.setXYZW(k,i,j,hip,s.bones.length);
    A.skinWeight.setXYZW(k,(1-b-c0)*(1-f),b*(1-f),c0*(1-f),f);
    v.applyMatrix4(M);
    A.position.setXYZ(k,v.x,v.y,v.z);
  }
  const I=[...g.index.array,...oku.geometry.index.array];
  g.setIndex(I); g.computeVertexNormals();
  const mi=s.boneInverses.slice();
  mi[s.bones.indexOf(l.u.parent)]=new Matrix4();
  mi[i]=l.u.matrix.clone().invert();
  mi[j]=l.h.matrixWorld.clone().invert().multiply(l.u.parent.matrixWorld);
  o.geometry=g;
  o.skeleton=new Skeleton([...s.bones,l.knee],[...mi,new Matrix4()]);
  oku.visible=false;
}

function spats(o,L,wa,modoshi){
  const S=o.skeleton,bones=S.bones.slice();
  const f=L.map(l=>{
    const b=wa.tasu(),j=S.bones.indexOf(l.u);
    bones[j]=b;
    b.name='suso_'+l.u.name;
    const q=new Quaternion(),moto=l.u.quaternion.clone();
    return ()=>{
      const t=smoothstep(l.muki.y,-.37,.48);
      b.matrix.makeRotationFromQuaternion(q.copy(l.u.quaternion).slerp(moto,modoshi*t)).setPosition(l.u.position);
    };
  });
  o.skeleton=new Skeleton(bones,S.boneInverses);
  return ()=>f.forEach(fn=>fn());
}

function kyahan(o,L,wa,inv) {
  o.geometry=o.geometry.clone(); // 足の裏の高さは、元の形で測る（sokoMesh）
  const S=o.skeleton, A=o.geometry.attributes, p=ichi(o,inv);
  const M=o.bindMatrix.clone().invert(), G=inv.clone().multiply(o.matrixWorld);
  const bones=S.bones.slice(),mi=S.boneInverses.slice();
  const f=L.map(l=>{
    const b=l.knee=wa.tasu(), j=bones.push(b)-1;
    b.name='suso_'+l.h.name;
    mi.push(new Matrix4());
    const a=l.u.position,h=l.h;
    const z=h.position.clone().applyQuaternion(l.u.quaternion).add(a);
    const up=l.u.quaternion.clone().invert(), dn=h.quaternion.clone().invert().multiply(up);
    const u=new Quaternion(), d=new Quaternion(), shift=new V(),v=new V();
    const c=new V();let n=0;
    for(let i=0;i<p.length;i++){
      const t=(a.y-p[i].y)/l.naga;
      if(p[i].z*a.z<=0||t>1.55)continue;
      if(t<1.2){c.add(p[i]);n++}
      const w=1-smoothstep(t,1.14,1.55);
      const m=o.getVertexAttribute('normal',i,new V()).transformDirection(G).transformDirection(M);
      const q=p[i].clone().applyMatrix4(M);
      A.position.setXYZ(i,q.x,q.y,q.z);
      A.normal.setXYZ(i,m.x,m.y,m.z);
      A.skinIndex.setXYZW(i,j,j+1,0,0);A.skinWeight.setXYZW(i,w,1-w,0,0);
    }
    c.divideScalar(n).sub(z);
    const b2=wa.tasu();bones.push(b2);b2.name='suso_sune_'+l.h.name;
    mi.push(new Matrix4());
    return ()=>{
      u.multiplyQuaternions(l.u.quaternion,up);
      d.multiplyQuaternions(l.u.quaternion,h.quaternion).multiply(dn);
      const y=v.copy(h.position).applyQuaternion(l.u.quaternion).add(a);
      b2.matrix.makeRotationFromQuaternion(d).setPosition(shift.copy(z).applyQuaternion(d).negate().add(y));
      const m=b.matrix.makeRotationFromQuaternion(u.slerp(d,.58));
      m.setPosition(shift.copy(z).applyQuaternion(u).negate().add(y));
    };
  });
  o.skeleton=new Skeleton(bones,mi);
  return ()=>f.forEach(fn=>fn());
}

// 足ごとに、上下6段×16方向でいちばん外の点を選ぶ（草履と足袋の外まわり）
function sotoMawari(o,P) {
  const I=new Set();
  for(const g of [1,-1]){
    const L=P.map((p,i)=>[p,i]).filter(([p])=>p.z*g>0), c=new Box3().setFromPoints(L.map(([p])=>p));
    const n=c.getCenter(new V()), t=c.max.y-c.min.y, B=new Map();
    for(const [p,i] of L){
      const x=p.x-n.x, z=p.z-n.z, r=x*x+z*z;
      const e=Math.min(5,Math.floor((p.y-c.min.y)/t*6))*16+Math.floor((Math.atan2(z,x)/Math.PI/2+1)*16)%16;
      if(!(B.get(e)?.[0]>=r))B.set(e,[r,i]);
    }
    for(const [,i] of B.values())I.add(i);
  }
  return {o,I:[...I],p:Array.from(I,()=>new V())};
}

// 腰から見た筋を地と模様で共有する。前垂れの短い所でも縁まで同じ割合で曲げる。
function nagai(m,k,sagasu,L,yameta) {
  const koshi=m.H.Hips, soto=sagasu(k.soto), kin=sagasu(k.kin);
  const ashi=k.ashi.map(sagasu), buhin=[soto,kin,...ashi];
  if(!koshi || buhin.some(o=>!o?.geometry?.index || !o.skeleton ||
    !o.geometry.attributes.skinIndex || !o.geometry.attributes.skinWeight || !o.geometry.attributes.normal) ||
    L.some(l=>l.u?.parent!==koshi || l.h?.parent!==l.u || l.foot?.parent!==l.h))
    return yameta('部品か骨が違う');
  const inv=koshi.matrixWorld.clone().invert(), P=ichi(soto,inv);
  const kata=ashi.map(o=>[o,ichi(o,inv)]);
  for(const l of L) {
    const v=l.h.position.clone().applyQuaternion(l.u.quaternion);
    l.naga=v.length();
    l.moto=v.normalize();
    l.p=new V(); l.q=new V(); l.a=new V(); l.b=new V();
  }
  if(!ataru(soto,P,kata,L,k))return yameta('足袋が当たらない');
  const wa=new Wa(), N=k.suji, J=k.fushi, rad=2*Math.PI/N;
  const top=Math.max(...P.map(p=>p.y)), take=top-Math.min(...P.map(p=>p.y));
  const kaku=p=>(Math.atan2(p.z,p.x)/rad+N)%N;
  const S=Array.from({length:N},(_,i)=>({
    x:Math.cos(i*rad), z:Math.sin(i*rad), len:0, r:[], u:[], v:[],
    p:Array.from({length:J+1},()=>new V()),
    q:Array.from({length:J+1},()=>new V()),
    b:Array.from({length:J+1},()=>wa.tasu())
  }));
  for(const p of P){
    const s=S[Math.round(kaku(p))%N];
    s.len=Math.max(s.len,top-p.y);
  }
  if(S.some(s=>!(s.len>0)))return yameta('丈が測れない');
  const yoko=(i,f)=>lerp(S[i].len,S[(i+1)%N].len,f);
  for(const s of S) {
    const R=Array.from({length:J+1},()=>[]);
    for(const p of P) {
      const r=p.x*s.x+p.z*s.z;
      if(r<=0 || Math.abs(p.x*s.z-p.z*s.x)>r*Math.tan(rad*.65))continue;
      R[clamp(Math.round(J*(top-p.y)/s.len),0,J)].push(r);
    }
    for(let j=0;j<=J;j++)s.r[j]=wari(R[j],.4) || s.r[j-1];
    if(!s.r[0])return yameta('帯の幅が測れない');
  }
  // 足首の口と甲を測る。足の骨と草履の中心は左右にずれている。
  for(const l of L) {
    const f=new V().setFromMatrixPosition(l.foot.matrixWorld).applyMatrix4(inv);
    const p=kata[0][1].filter(v=>v.z*f.z>0);
    const ue=p.filter(v=>v.y>f.y+l.naga*k.kuchi);
    if(!ue.length)return yameta('足袋の口が見つからない');
    const c=new Box3().setFromPoints(ue).getCenter(new V());
    l.haba=wari(p.map(v=>Math.abs(v.z-c.z)),k.haba);
    const mae=Math.max(...p.map(v=>v.x))-c.x;
    const local=l.foot.matrixWorld.clone().invert().multiply(koshi.matrixWorld);
    l.kou=c.clone().setY(f.y).addScaledVector(new V(1,0,0),mae*k.kou).applyMatrix4(local);
    l.kakato=c.clone().setY(f.y);
    l.kakato.x=lerp(c.x,Math.min(...p.map(v=>v.x)),k.kakato);
    l.kakato.applyMatrix4(local);
    l.ato=new V();
    l.kubi=c.applyMatrix4(local);
  }
  const bones=wa.children.slice(), h=new V(), u=new V(), d=new V();
  const soto_=sotoMawari(sagasu(k.ashi[0]),kata[0][1]);
  function tsukeru(o,p) {
    const g=o.geometry.clone(), A=g.attributes, M=o.bindMatrix.clone().invert();
    const G=inv.clone().multiply(o.matrixWorld);
    for(let n=0;n<p.length;n++){
      const t=kaku(p[n]), i=Math.floor(t), a=t-i;
      const z=clamp(J*(top-p[n].y)/yoko(i,a),0,J), j=Math.min(J-1,Math.floor(z)), w=z-j;
      const l=i*(J+1)+j, r=((i+1)%N)*(J+1)+j;
      const q=p[n].applyMatrix4(M), normal=o.getVertexAttribute('normal',n,h);
      normal.transformDirection(G).transformDirection(M);
      A.position.setXYZ(n,q.x,q.y,q.z);
      A.normal.setXYZ(n,normal.x,normal.y,normal.z);
      A.skinIndex.setXYZW(n,l,r,l+1,r+1);
      const W=A.skinWeight;
      W.setXYZ(n,(1-a)*(1-w),a*(1-w),(1-a)*w);
      W.setW(n,Math.max(0,1-W.getX(n)-W.getY(n)-W.getZ(n)));
    }
    o.geometry=g;
    o.skeleton=new Skeleton(bones,bones.map(()=>new Matrix4()));
  }
  const moto=[soto,kin].map(o=>({geometry:o.geometry,skeleton:o.skeleton}));
  tsukeru(soto,P);
  tsukeru(kin,ichi(kin,inv));
  // 長いすそに残る元の重みはひざから下。腰から見たすねの回転で小さな曲げを残す。
  const sune=L.map(l=>({u:l.h,kijun:inv.clone().multiply(l.h.matrixWorld)}));
  const nokosu=[soto,kin].map((o,i)=>asobi(o,moto[i],sune)).filter(Boolean);
  const mat=new Matrix4();
  wa.oku=()=>{
    inv.copy(koshi.matrixWorld).invert();
    // 台を動かしても接地と重さの向きが変わらないよう、台の床を腰に移す。
    const e=mat.copy(m.ne.matrixWorld).invert().multiply(koshi.matrixWorld).elements;
    u.set(e[1],e[5],e[9]);
    const yuka=e[13]/u.length();
    u.normalize();
    let ugoki=0;
    for(const l of L) {
      l.p.setFromMatrixPosition(l.h.matrixWorld).applyMatrix4(inv);
      l.q.setFromMatrixPosition(l.foot.matrixWorld).applyMatrix4(inv);
      l.a.copy(l.kubi).applyMatrix4(l.foot.matrixWorld).applyMatrix4(inv);
      l.b.copy(l.kou).applyMatrix4(l.foot.matrixWorld).applyMatrix4(inv);
      l.ato.copy(l.kakato).applyMatrix4(l.foot.matrixWorld).applyMatrix4(inv);
      const v=d.subVectors(l.p,l.u.position).normalize();
      ugoki=Math.max(ugoki,v.distanceTo(l.moto));
    }
    const w=smoothstep(ugoki,k.hajime,k.owari);
    for(const s of sune)s.kijun.multiplyMatrices(inv,s.u.matrixWorld);
    for(const fn of nokosu)fn(1-smoothstep(ugoki,k.hajime,k.asobi));
    for(const s of S) {
      const {x,z}=s;
      let age=0, saki=0, atama=0, aida=1, maeDe=0;
      for(let j=0;j<=J;j++)s.u[j]=0;
      for(const l of L) {
        const r=l.haba, p=l.p, a=l.a, b=l.b;
        const c=d.copy(l.q).lerp(p,k.sune);
        const takasa=Math.max(0,c.y-top+s.len*k.nobose);
        const haba=Math.abs(c.x*z-c.z*x)/r;
        atama=Math.max(atama,takasa*
          (1-smoothstep(haba,k.kado[0],k.kado[1]))*smoothstep(c.x*x+c.z*z,r,r*3));
        const chikasa=smoothstep((c.x*x+c.z*z)/s.r[J],k.de[0],k.de[1]);
        maeDe=Math.max(maeDe,chikasa*
          (1-smoothstep(haba,k.hiro[0],k.hiro[1]))*smoothstep(takasa/s.len,0,.27));
        const yoko=Math.abs(p.x*z-p.z*x), mae=p.x*x+p.z*z;
        const t=smoothstep(mae,0,r)*(1-smoothstep(yoko/r,k.uchi,k.sotoHaba));
        age=Math.max(age,t*Math.max(0,p.y-top+s.len*k.hiza+r*k.atsumi));
        aida=Math.min(aida,smoothstep(Math.abs(b.z)/r,k.aida[0],k.aida[1]));
        const kai=b.x*x+b.z*z, zure=Math.abs(b.x*z-b.z*x);
        const f=smoothstep(kai,s.r[J]-r*k.aki,s.r[J])*(1-smoothstep(zure/r,k.uchi,k.sotoHaba));
        saki=Math.max(saki,f*Math.max(0,b.y-top+s.len+r*k.saki));
        const e=l.ato, oku=e.x*x+e.z*z;
        const g=smoothstep(oku,s.r[J]-r*k.aki,s.r[J])*
          (1-smoothstep(Math.abs(e.x*z-e.z*x)/r,k.uchi,k.sotoHaba));
        saki=Math.max(saki,g*Math.max(0,e.y-top+s.len+r*k.ushiro));
        for(let j=1;j<=J;j++){
          const y=j/J, v=smoothstep(y,k.hiza,1);
          const m=d.copy(p).lerp(a,v).lerp(b,smoothstep(y,k.kubi,1));
          const haba=Math.abs(m.x*z-m.z*x)/r;
          const de=m.x*x+m.z*z+r*(k.maru-k.yoke*haba*haba)-s.r[j];
          const ura=oku+r*(1-k.yoke*((e.x*z-e.z*x)/r)**2)-s.r[j];
          s.u[j]=Math.max(s.u[j],de*smoothstep(y,0,k.hiza),ura*smoothstep(y,k.hiza,1));
        }
      }
      const end=s.r[J], shita=top-s.len;
      const tilt=u.x*x+u.z*z;
      const atari=Math.max(0,k.suki*take-yuka-u.y*shita-tilt*end);
      const irikomi=atari*(1-smoothstep(tilt,k.taore[0],k.taore[1]));
      const nechiru=atari*k.yuka*smoothstep(tilt,k.neseru[0],k.neseru[1]);
      const ue=Math.min(age,k.taka*s.len);
      const kubi=s.u[J];
      const hiza=Math.min(s.u[Math.round(k.hiza*J)],k.koshi*s.len);
      s.atama=atama;
      s.maeDe=maeDe;
      s.tani=aida*smoothstep(x,k.tani[0],k.tani[1]);
      s.iri=irikomi;
      const lift=Math.min(s.len*k.age,
        Math.max(atari*u.y*smoothstep(tilt,k.taore[0],k.taore[1]),saki*w));
      for(let j=0;j<=J;j++){
        const y=j/J;
        const dy=lift*y*(1+.18*(1-y))+ue*w*y*(1-y);
        const naka=s.u[j];
        const r=lerp(hiza,Math.max(kubi,naka*.71),smoothstep(y,.23,.63))*smoothstep(y,0,.43);
        s.u[j]=w*r+nechiru*smoothstep(y,k.kubi,1);
        s.v[j]=dy;
      }
    }
    for(let i=0;i<N;i++){
      const s=S[i], a=S[(i+N-1)%N], b=S[(i+1)%N];
      for(let j=0;j<=J;j++){
        const r=lerp(s.u[j],(a.u[j]+b.u[j])*.5,k.narashi);
        const y=lerp(s.v[j],Math.max(a.v[j],b.v[j])*.6+(a.v[j]+b.v[j])*.2,k.narashi);
        d.set(s.x*r,y,s.z*r).addScaledVector(u,s.iri*j/J);
        h.set(s.x*s.r[j],top-j*s.len/J,s.z*s.r[j]).add(d);
        d.addScaledVector(u,Math.max(0,k.suki*take-yuka-u.dot(h)));
        s.p[j].copy(d);
      }
    }
    for(let i=0;i<N;i++)for(let j=0;j<=J;j++){
      const s=S[i], p=s.p[j], t=j/J;
      const age=.5*s.atama+.25*(S[(i+N-1)%N].atama+S[(i+1)%N].atama);
      const f=Math.max(0,age-s.len*k.yama)*w;
      const y=f*smoothstep(t,0,k.fukura)*(1-smoothstep(t,k.fukura,1));
      p.x+=y*k.sotoDe*s.x;
      p.z+=y*k.sotoDe*s.z;
      p.y+=y*k.ue;
      s.age=f;
    }
    // 一筋だけが甲に乗っても、隣の金の縁を引き裂かないようにする。
    for(let n=0;n<k.kai;n++)for(let i=0;i<N;i++){
      const s=S[i], b=S[(i+1)%N];
      for(let j=1;j<=J;j++){
        const p=s.p[j], q=b.p[j], t=s.p[j-1];
        const r=Math.min(s.r[j],b.r[j]), max=r*rad*k.nobi;
        d.set(b.x-s.x,0,b.z-s.z).multiplyScalar(r).add(q).sub(p);
        const m=d.length();
        if(m>max) {
          d.multiplyScalar(.48*(1-max/m));
          p.add(d);q.sub(d);
        }
        const v=d.subVectors(p,t).length(), u=s.len/J*k.tate;
        if(v>u){
          d.multiplyScalar((1-u/v)*(j===1?1:.5));
          p.sub(d);
          if(j!==1)t.add(d);
        }
      }
    }
    for(const s of S)for(let j=0;j<=J;j++){
      const p=s.p[j];
      h.set(s.x*s.r[j],top-j*s.len/J,s.z*s.r[j]).add(p);
      p.addScaledVector(u,Math.max(0,k.suki*take-yuka-u.dot(h)));
    }
    for(let i=0;i<N;i++)for(let j=0;j<=J;j++){
      const s=S[i], a=S[(i+N-1)%N], b=S[(i+1)%N];
      const p=d.copy(s.p[j]).multiplyScalar(.5);
      p.addScaledVector(a.p[j],.15).addScaledVector(b.p[j],.15);
      p.addScaledVector(s.p[Math.max(0,j-1)],.1).addScaledVector(s.p[Math.min(J,j+1)],.1);
      const t=j/J;
      const y=s.age*smoothstep(t,0,.37)*(1-smoothstep(t,.37,1));
      const mae=(s.maeDe*.6+(a.maeDe+b.maeDe)*.2)*s.len*k.mae*w*
        smoothstep(t,0,.44)*(1-smoothstep(t,.65,1));
      p.x+=(y*.16+mae)*s.x;
      p.z+=(y*.16+mae)*s.z;
      p.y+=y*.374+mae*.57+s.maeDe*s.len*k.hashi*w*smoothstep(t,.6,1);
      // 前垂れは両足の間が空いた分だけ垂らす。
      p.y-=clamp(p.y,0,s.len*.46)*s.tani*k.tare*t;
      p.x-=Math.max(0,p.x)*s.tani*k.hiki*t;
      h.set(s.x*s.r[j],top-j*s.len/J,s.z*s.r[j]).add(p);
      p.addScaledVector(u,Math.max(0,k.suki*take-yuka-u.dot(h)));
      s.q[j].copy(p);
    }
    osameru(w);
    for(const s of S)for(let j=0;j<=J;j++){
      const p=s.q[j];
      h.set(s.x*s.r[j],top-j*s.len/J,s.z*s.r[j]).add(p);
      s.b[j].matrix.makeTranslation(p.addScaledVector(u,Math.max(0,k.suki*take-yuka-u.dot(h))));
    }
  };
  // 足首と甲の2点だけでは、草履の先と足袋の口の角が布から出る。外まわりの点で最後に照らし、出た分だけ外へ押す。
  // 足がすそより下にある時と、大きく前へ出ている時は、布の外にあるのが正しいので押さない。
  function osameru(w) {
    if(!w)return;
    const o=soto_.o, M=mat.multiplyMatrices(inv,o.matrixWorld);
    const T=soto_.I.map((i,n)=>o.getVertexPosition(i,soto_.p[n]).applyMatrix4(M));
    for(let kai=0;kai<k.osu;kai++)for(const t of T){
      const f=kaku(t), i=Math.floor(f)%N, a=f-Math.floor(f), s=S[i], b=S[(i+1)%N];
      const R=Math.hypot(t.x,t.z), cx=t.x/R, cz=t.z/R;
      // その向きの布の断面: 高さと、軸からの遠さ
      const y=j=>lerp(top-j*s.len/J+s.q[j].y,top-j*b.len/J+b.q[j].y,a);
      const r=j=>lerp((s.x*s.r[j]+s.q[j].x)*cx+(s.z*s.r[j]+s.q[j].z)*cz,(b.x*b.r[j]+b.q[j].x)*cx+(b.z*b.r[j]+b.q[j].z)*cz,a);
      let ue=y(0), ru=r(0);
      for(let j=1;j<=J;j++){
        const sh=y(j), rs=r(j);
        if(t.y<=ue && t.y>=sh && ue>sh){
          const c=(ue-t.y)/(ue-sh), de=R+k.hedate*s.len-lerp(ru,rs,c);
          if(de>0){
            const g=de/s.len, su=smoothstep((t.y-y(J))/s.len,0,k.kakari)*(1-smoothstep(g,k.nige[0],k.nige[1]));
            const W=[(1-a)*(1-c),a*(1-c),(1-a)*c,a*c], z=W.reduce((v,x)=>v+x*x,0);
            [[s,j-1],[b,j-1],[s,j],[b,j]].forEach(([q,n],e)=>{
              const v=de*su*W[e]/z; q.q[n].x+=cx*v; q.q[n].z+=cz*v;
            });
          }
          break;
        }
        ue=sh; ru=rs;
      }
    }
  }
  koshi.add(wa);
  wa.updateMatrixWorld(true);
}
