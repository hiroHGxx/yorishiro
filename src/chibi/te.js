// SHIGUSA の src/te.js の写し（scripts/utsusu-shigusa.mjs）。ここは直さない
// 袖から出る左手。+X は指先、+Y は掌の内側、-Z は親指側（掌を正面に、指を上にすると親指が画面左）。
import {Group, Mesh, SphereGeometry, CapsuleGeometry, MeshStandardMaterial, Matrix4} from 'three';
export function te(m, hira, id, pose, ryote) {
  const yama = id === 'yama';
  const skin = m.mesh.find(o => o.name === (yama ? 'Yama_ArmsSkin_3' : 'Tobari_Arms_5'));
  if (!skin) throw Error(id + ' 左手なし');
  skin.visible = false;
  const root = new Group(), x = m.teMuki.LeftHand.clone().normalize(), y = hira.clone().addScaledVector(x,-x.dot(hira)).normalize();
  root.quaternion.setFromRotationMatrix(new Matrix4().makeBasis(x,y,x.clone().cross(y)));
  m.H.LeftHand.add(root);
  const mat = new MeshStandardMaterial({color:yama ? 0xace857 : 0xffe6e2, roughness:0.85});
  function part(parent,geo,a,b,c) {
    const o = new Mesh(geo,mat); parent.add(o); o.position.set(a,b,c); return o;
  }
  part(root,new SphereGeometry(1,20,14),.036,0,0).scale.set(.066,.032,.052);
  const joints = [];
  for(let i=0;i<5;i++){
    const thumb=i===4, r=thumb?.016:.013, L=[.078,.082,.071,.057,.062][i];
    let p=root;
    for(let j=0;j<3;j++){
      const b=new Group(); p.add(b);
      if(j) b.position.x=L/3;
      else if(thumb) { b.position.set(.019,.012,-.034); b.rotation.y=.78; }
      else b.position.set(.074-i*.002,0,(i-1.5)*.024);
      part(b,new CapsuleGeometry(r,L/3,5,10),L/6,0,0).rotation.z=Math.PI/2;
      joints.push({b,i,j}); p=b;
    }
  }
  // トバリの左右の手は元のモデルで同一メッシュ。右の手首に鏡像を置く。
  const right = !yama && root.clone();
  const parent = ryote ? m.ne : m.H.RightHand;
  if (right) { parent.add(right); right.matrixAutoUpdate=false; }
  const gesture = root.quaternion.clone();
  let hold;
  return w => {
    if (yama) {
      if (!hold) {
        // 笏の左端を包む。指先は前、掌は笏側、親指は上。
        const basis = new Matrix4().makeBasis(x.set(0,0,1),y.set(-1,0,0),x.clone().cross(y));
        hold = m.H.LeftHand.getWorldQuaternion(gesture.clone()).invert()
          .multiply(m.ne.getWorldQuaternion(gesture.clone())).multiply(gesture.clone().setFromRotationMatrix(basis));
      }
      root.quaternion.copy(hold).slerp(gesture,w);
    }
    if (right && (ryote || !w)) {
      root.updateWorldMatrix(true,false);
      right.matrix.copy(m.ne.matrixWorld).invert().multiply(root.matrixWorld)
        .premultiply(new Matrix4().makeScale(-1,1,1))
        .setPosition(m.ne.worldToLocal(m.H.RightHand.getWorldPosition(x)));
      if (!ryote) right.matrix.premultiply(m.ne.matrixWorld).premultiply(parent.matrixWorld.clone().invert());
      right.matrixWorldNeedsUpdate=true;
    }
    for(const {b,i,j} of joints){
      const closed = pose===3 || pose===6 || (pose===5 && i!==0);
      const rest = yama ? [72,20,12] : [16,22,10];
      const target = closed ? [72,78,45] : pose===5 ? [0,0,0] : [5,8,4];
      if (i===4) {
        const grip = (yama ? 1-w : 0) + (closed ? w : 0);
        if (!j) b.rotation.y = .92 - 1.35*grip;
        else b.rotation.y = -.38*grip;
        b.rotation.z = ([16,12,8][j]*(1-grip)+[44,34,24][j]*grip)*Math.PI/180;
      } else b.rotation.z=(rest[j]*(1-w)+target[j]*w)*Math.PI/180;
    }
    if (right && (ryote || !w)) for (let i=0;i<5;i++){
      let l=root.children[i+1], r=right.children[i+1];
      for(let j=0;j<3;j++){ r.quaternion.copy(l.quaternion); l=l.children[1]; r=r.children[1]; }
    }
  };
}
