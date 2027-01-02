import * as THREE from 'three';

export function joint(group, suffix) {
  let bone;
  group.traverse(o=>{ if(o.isBone && o.name.endsWith(suffix))bone=o; });
  return bone;
}

// Measure in the figure's frame, with the same skinning used to draw it.
// All four transforms (including parent and mesh inverse) must be current.
export function supports(group) {
  const mesh=group.children[0].getObjectByProperty('isSkinnedMesh',true);
  let skin=mesh;
  group.traverse(o=>{
    if(o.isSkinnedMesh && o.name!=='Cape' && o.skeleton.bones.some(b=>/Hips$/.test(b.name)) &&
      (!skin || skin.name==='Cape' || o.geometry.attributes.position.count>skin.geometry.attributes.position.count))skin=o;
  });
  if(!skin)throw Error('No seated skin: '+group.name);
  const {skinWeight:weights,skinIndex:indices}=skin.geometry.attributes;
  const parts={seat:[],LeftFoot:[],RightFoot:[],RightHand:[]};
  const names=skin.skeleton.bones.map(b=>b.name.replace(/^mixamorig:?/,''));
  for(let i=0;i<weights.count;i++){
    let main=0;
    for(let j=1;j<4;j++)if(weights.getComponent(i,j)>weights.getComponent(i,main))main=j;
    const bone=names[indices.getComponent(i,main)];
    if(/^(Hips|LeftUpLeg|RightUpLeg)$/.test(bone))parts.seat.push(i);
    else if(/^Left(Foot|Toe)/.test(bone))parts.LeftFoot.push(i);
    else if(/^Right(Foot|Toe)/.test(bone))parts.RightFoot.push(i);
    else if(/^RightHand/.test(bone))parts.RightHand.push(i);
  }
  const into=new THREE.Matrix4(),v=new THREE.Vector3();
  function refresh(){
    group.updateWorldMatrix(true,false);
    group.updateMatrixWorld(true);
    into.copy(group.matrixWorld).invert().multiply(skin.matrixWorld);
  }
  function position(i){ return skin.getVertexPosition(i,v).applyMatrix4(into); }
  function low(key){
    refresh();
    const min=new THREE.Vector3(0,Infinity,0);
    for(const i of parts[key]){
      const q=position(i);
      // Ignore the far side of the bent thigh and the hem beyond the seat.
      if(key==='seat' && (q.z>.175 || Math.abs(q.x)>.25 || q.z<-.34))continue;
      if(q.y<min.y)min.copy(q);
    }
    if(!Number.isFinite(min.y))throw Error(group.name+' missing '+key);
    return min;
  }
  return {skin,position,low,refresh};
}

// Fit the actual sole, not the foot joint. Preserve the boot orientation
// and both bone lengths. The same two links let the boy brace on the slab.
export function sit(group,brace) {
  const surface=supports(group);
  const get=b=>group.worldToLocal(b.getWorldPosition(new THREE.Vector3()));
  group.children[0].position.y-=surface.low('seat').y+.004;
  const q=new THREE.Quaternion();
  function turn(bone,tip,dy) {
    const d=get(tip).sub(get(bone)), n=d.length();
    const h=THREE.MathUtils.clamp(dy/n,-.993,.993);
    const target=d.clone().setY(0);
    if(target.lengthSq()<1e-8)target.z=1;
    target.normalize().multiplyScalar(Math.sqrt(1-h*h)).setY(h);
    const space=bone.parent.getWorldQuaternion(new THREE.Quaternion()).normalize().invert()
      .multiply(group.getWorldQuaternion(new THREE.Quaternion()).normalize());
    q.setFromUnitVectors(d.normalize().applyQuaternion(space),target.applyQuaternion(space));
    bone.quaternion.premultiply(q).normalize();
    bone.updateWorldMatrix(true,true);
  }
  function plant(root,mid,end,key,brace=false) {
    const angle=end.getWorldQuaternion(new THREE.Quaternion()).normalize();
    const a=get(root),b=get(mid),c=get(end),upper=a.distanceTo(b),lower=b.distanceTo(c);
    for(let i=0;i<3;i++){
      const y=get(end).y-surface.low(key).y+.001;
      const min=Math.max(a.y-upper*.984,y-lower*.976);
      const max=Math.min(a.y+upper*.984,y+lower*(brace?.985:.82));
      turn(root,mid,THREE.MathUtils.clamp(b.y,min,max)-a.y);
      turn(mid,end,y-get(mid).y);
      end.quaternion.copy(end.parent.getWorldQuaternion(q).normalize().invert().multiply(angle)).normalize();
      end.updateWorldMatrix(true,true);
    }
  }
  for(const side of ['Left','Right'])
    plant(joint(group,side+'UpLeg'),joint(group,side+'Leg'),joint(group,side+'Foot'),side+'Foot');
  if(brace)plant(joint(group,'RightArm'),joint(group,'RightForeArm'),joint(group,'RightHand'),'RightHand',true);
  surface.refresh();
  return surface;
}
