// Offline fit for the seated Keeper. Work in the rest frame of the
// skeleton and in metres on the landing. No joint numbers or vertex IDs.
import { Vector3, MathUtils } from 'three';

const sides=['Left','Right'];
const v=()=>new Vector3();
export function legMesh(skin,landing){
  landing.updateWorldMatrix(true,false);
  landing.updateMatrixWorld(true);
  const {geometry:g,skeleton:sk}=skin;
  const {position,skinWeight:weights,skinIndex:indices}=g.attributes;
  const names=sk.bones.map(b=>b.name.replace(/^mixamorig:?/,''));
  const joints=sk.boneInverses.map(m=>v().setFromMatrixPosition(m.clone().invert()));
  const toSlab=landing.matrixWorld.clone().invert();
  const posedJoints=sk.bones.map(b=>v().setFromMatrixPosition(b.matrixWorld).applyMatrix4(toSlab));
  const local=toSlab.clone().multiply(skin.matrixWorld);
  const legs=sides.map(side=>{
    const [hip,knee,heel]=['UpLeg','Leg','Foot'].map(end=>names.indexOf(side+end));
    if(Math.min(hip,knee,heel)<0)throw Error('missing '+side+' chain');
    const thigh=joints[knee].clone().sub(joints[hip]);
    const shin=joints[heel].clone().sub(joints[knee]);
    const scale=posedJoints[hip].distanceTo(posedJoints[knee])/thigh.length();
    const shinScale=posedJoints[heel].distanceTo(posedJoints[knee])/shin.length();
    return {side,hip,knee,heel,thigh,shin,scale,shinScale};
  });
  const scale=legs.reduce((s,l)=>s+l.scale+l.shinScale,0)/4;
  const diff=v(),rad=v();
  function locate(p,leg){
    diff.subVectors(p,joints[leg.knee]);
    const a=diff.dot(leg.thigh)/leg.thigh.lengthSq();
    const b=diff.dot(leg.shin)/leg.shin.lengthSq();
    const u=(a+b)*.5;
    const gap=rad.copy(diff).addScaledVector(u<0?leg.thigh:leg.shin,-u).length()*scale;
    return {leg,u,gap};
  }
  const points=[], ids=new Map();
  for(let i=0;i<position.count;i++){
    const p=v().fromBufferAttribute(position,i).applyMatrix4(skin.bindMatrix);
    // Exact source positions, not a tolerance on posed points.
    const key=p.x+'|'+p.y+'|'+p.z;
    if(!ids.has(key))ids.set(key,ids.size);
    const weightsOf=new Map();
    for(let j=0;j<4;j++){
      const w=weights.getComponent(i,j), bone=indices.getComponent(i,j);
      if(w>0)weightsOf.set(bone,(weightsOf.get(bone)??0)+w);
    }
    const [l,r]=legs.map(leg=>locate(p,leg));
    // Classify stretched edges only. Never use this side to assign bones.
    const {leg,u,gap}=l.gap<r.gap?l:r;
    const q=skin.getVertexPosition(i,v()).applyMatrix4(local);
    const legWeight=legs.reduce((sum,j)=>sum+(weightsOf.get(j.hip)??0)+(weightsOf.get(j.knee)??0),0);
    points.push({i,p,q,leg,u,gap,legWeight,weights:weightsOf,id:ids.get(key),
      band:u>-.76 && u<.66 && gap<.68*leg.thigh.length()*scale});
  }

  // Pair the two sides of a split edge, never weld a vertex by proximity.
  // A non-manifold edge may belong to two clothes. Leave it separate.
  const parent=points.map(p=>p.i), edges=[],byPosition=new Map(), byIndex=new Set();
  function find(i){ while(parent[i]!==i)i=parent[i];return i; }
  function link(a,b){parent[find(a.i)]=find(b.i);}
  const index=g.index.array;
  for(let f=0;f<index.length;f+=3)for(let k=0;k<3;k++){
    const a=points[index[f+k]],b=points[index[f+(k+1)%3]];
    if(a.id===b.id)continue;
    const key=Math.min(a.id,b.id)*ids.size+Math.max(a.id,b.id);
    if(!byPosition.has(key))byPosition.set(key,[]);
    byPosition.get(key).push([a,b]);
    const pair=Math.min(a.i,b.i)*points.length+Math.max(a.i,b.i);
    if(byIndex.has(pair))continue;
    byIndex.add(pair);
    const rest=a.p.distanceTo(b.p)*scale, length=a.q.distanceTo(b.q);
    edges.push({a,b,rest,length});
  }
  for(const matches of byPosition.values()){
    if(matches.length!==2)continue;
    const [[a,b],[c,d]]=matches;
    if(a.id===d.id && b.id===c.id){link(a,d);link(b,c);}
  }
  const groups=new Map();
  for(const p of points){
    const i=find(p.i);
    if(!groups.has(i))groups.set(i,{members:[],around:new Map(),at:p});
    p.node=groups.get(i);
    p.node.members.push(p);
  }
  for(const {a,b,rest} of edges){
    a.node.around.set(b.node,rest);
    b.node.around.set(a.node,rest);
  }
  return {skin,toSlab,points,edges,nodes:[...groups.values()],names,legs,joints,scale,posedJoints};
}

// A bad edge must have both a large absolute extension and a large ratio.
// Bind-space edges are measured in the same metres as the posed copy.
export function stretched({length,rest}){
  return length > Math.max(.095,rest*2.5+.012);
}
export function legEdge({a,b}){
  return (a.band || b.band || Math.max(a.legWeight,b.legWeight)>.48) &&
    Math.min(a.q.y,b.q.y)<.76;
}

// Offline only. This is a fit for one private seated pose. Solve for skin
// weights on a connected patch of each garment. Keep the rest shape, joints,
// layer boundaries, UVs and all three supports fixed.
export function fitKnees(data,contacts,rows){
  const {skin,names,points,edges,toSlab}=data;
  const pins=Object.values(contacts).map(t=>v().fromArray(t).multiplyScalar(.001));
  const eligible=k=>/^(Hips|Spine\d*|(Left|Right)(UpLeg|Leg))$/.test(names[k]);
  // One more permitted garment blend: torso + thigh(s) with a
  // minor upper arm. No forearm, shoulder, hand or shin in this exception.
  const upperArm=k=>/^(Left|Right)Arm$/.test(names[k]);
  function mixedCloth(p){
    let torso=0,thigh=0,arm=0;
    for(const [k,w] of p.weights){
      if(/^(Hips|Spine\d*)$/.test(names[k]))torso+=w;
      else if(/^(Left|Right)UpLeg$/.test(names[k]))thigh+=w;
      else if(upperArm(k))arm+=w;
      else return false;
    }
    return torso>0 && thigh>0 && arm>0 && arm<=.15 && torso+thigh>=.85;
  }
  const active=new Set(), queue=[];
  const reach=.18;
  function visit(n,distance){
    if(distance>=reach || distance>=(n.distance??Infinity))return;
    if(!n.members.every(p=>[...p.weights.keys()].every(eligible)||mixedCloth(p)))return;
    if(n.members.some(p=>pins.some(t=>p.q.distanceTo(t)<.001)))return;
    n.distance=distance;
    active.add(n);queue.push(n);
  }
  for(const e of edges)if(legEdge(e)&&stretched(e)){
    visit(e.a.node,0);visit(e.b.node,0);
  }
  for(const p of points)if(p.q.y<-.015)visit(p.node,0);
  for(let i=0;i<queue.length;i++){
    const n=queue[i];
    for(const [other,rest] of n.around)visit(other,n.distance+rest);
  }

  // LBS is affine in the normalized weights. Project each allowed response
  // from the bind frame to the slab once. No posed coordinate is edited.
  const sk=skin.skeleton;
  const into=toSlab.clone().multiply(skin.matrixWorld).multiply(skin.bindMatrixInverse);
  const matrices=sk.bones.map((b,k)=>into.clone().multiply(b.matrixWorld).multiply(sk.boneInverses[k]));
  let basisError=0,maxSumError=0;
  for(const n of active){
    const p=n.at;
    // Keep all original influences. Fill vacant slots from the same surface
    // only. Centre cloth may carry Hips, spine and both thighs together.
    const ring=new Map();
    for(const other of n.around.keys())for(const [k,w] of other.at.weights)
      if(eligible(k)&&!p.weights.has(k))ring.set(k,(ring.get(k)??0)+w);
    // Mixed fabric may trade only its own non-arm influences.
    const mixed=mixedCloth(p);
    const keys=mixed ? [...p.weights.keys()] : [...p.weights.keys(),...[...ring].sort((a,b)=>b[1]-a[1]).map(pair=>pair[0])].slice(0,4);
    const w=keys.map(k=>p.weights.get(k)??0);
    const basis=keys.map(k=>p.p.clone().applyMatrix4(matrices[k]));
    const q=v();
    for(let i=0;i<w.length;i++)q.addScaledVector(basis[i],w[i]);
    basisError=Math.max(basisError,q.distanceTo(p.q));
    const total=w.reduce((s,x)=>s+x,0);
    maxSumError=Math.max(maxSumError,Math.abs(total-1));
    for(let i=0;i<w.length;i++)w[i]/=total;
    q.divideScalar(total);
    const twoThighs=data.legs.every(l=>p.weights.has(l.hip));
    const mobility=1-MathUtils.smoothstep(n.distance,.025,reach);
    // Bound the change itself in the outer rings, in addition to slowing
    // the solver there. No cutting from a full correction to zero at a seam.
    const lower=w.map(x=>Math.max(twoThighs ? .2*x : 0,x-.8*mobility));
    n.allowed=true;
    n.fit={keys,basis,w,q,lower,mobility,locked:keys.map(upperArm),grad:keys.map(()=>0)};
  }
  // Follow the original shin influence on the surface, independent of
  // distance to either bone. Gradually recover the usual rule in the
  // knee, over long edges, and at the outer rings of the movable patch.
  function shinMass(n){
    return data.legs.reduce((s,l)=>s+(n.at.weights.get(l.knee)??0),0);
  }
  function blend(a,b,rest){
    const attached=MathUtils.smoothstep(.5*(shinMass(a)+shinMass(b)),.27,.70);
    const small=1-MathUtils.smoothstep(rest,.032,.085);
    const free=.5*((a.fit?.mobility??0)+(b.fit?.mobility??0));
    return attached*small*MathUtils.smoothstep(free,.06,.82);
  }
  const pairs=[];
  for(const a of active)for(const [b,rest] of a.around){
    if(b.fit && a.at.i>b.at.i)continue;
    const keys=[...new Set([...a.fit.keys,...(b.fit?.keys??b.at.weights.keys())])];
    const influence=blend(a,b,rest);
    const limits=keys.map(k=>{
      const i=a.fit.keys.indexOf(k),j=b.fit?.keys.indexOf(k)??-1;
      const x=a.at.weights.get(k)??0,y=b.at.weights.get(k)??0;
      const old=Math.max(.115,Math.abs(x-y)+.004);
      // Avoid spreading a single stray pelvis weight to an entire ring.
      const graded=Math.min(old,.006+rest*(names[k]==='Hips' ? .46 : 1.35));
      return {i,j,x,y,limit:MathUtils.lerp(old,graded,influence)};
    });
    const old=Math.max(.088,rest*2.38+.009);
    const limit=MathUtils.lerp(old,Math.min(old,.0025+1.30*rest),influence);
    pairs.push({a:a.fit,b:b.fit,anchor:b.at.q,limits,limit});
  }

  // Project each constraint onto the normalized simplex. A slot at its
  // lower bound can receive weight but cannot donate any. Both ends share
  // the correction unless one is an anchor or has no useful response.
  function direction(s,sign,axis,slot){
    if(!s || s.w.length<2 || (!axis && slot<0))return 0;
    const {w,basis,lower,grad,mobility}=s;
    let sum=0,count=w.length;
    for(let i=0;i<w.length;i++){
      // Exclude frozen slots from the mean as well as from the step.
      if(s.locked[i]){grad[i]=null;count--;continue;}
      grad[i]=sign*(axis ? basis[i].dot(axis) : Number(i===slot));
      sum+=grad[i];
    }
    let again=true;
    while(again && count){
      again=false;
      const mean=sum/count;
      for(let i=0;i<w.length;i++)if(grad[i]!==null && w[i]<=lower[i]+1e-10 && grad[i]<mean){
        sum-=grad[i];grad[i]=null;count--;again=true;
      }
    }
    const mean=count?sum/count:0;
    let norm=0;
    for(let i=0;i<w.length;i++){
      const g=grad[i]===null?0:grad[i]-mean;
      norm+=g*g;
      grad[i]=g*mobility;
    }
    return norm*mobility;
  }
  function step(s,t){
    const {q,grad,basis,lower,w}=s;
    for(let i=0;i<w.length;i++){
      if(grad[i]<0)t=Math.min(t,(w[i]-lower[i])/-grad[i]);
      if(grad[i]!==0)t=Math.min(t,.035/Math.abs(grad[i]));
    }
    for(let i=0;i<w.length;i++){
      const delta=t*grad[i];
      w[i]+=delta;
      q.addScaledVector(basis[i],delta);
    }
  }
  function adjust(a,b,error,axis,sign=1,i=-1,j=-1){
    const x=direction(a,sign,axis,i),y=direction(b,-sign,axis,j);
    if(x+y<1e-12)return;
    const t=.72*error/(x+y);
    if(x)step(a,t);
    if(y)step(b,t);
  }
  const axis=v(),up=v().set(0,1,0);
  let rounds=0;
  for(;rounds<160;rounds++){
    let worst=0;
    for(const {a,b,limits,limit,anchor} of pairs){
      // Limit newly introduced jumps across every edge, including the
      // outer ring where the other weights belong to the untouched pose.
      for(const {i,j,x,y,limit:cap} of limits){
        const delta=(i<0?x:a.w[i])-(j<0?y:b.w[j]);
        const excess=Math.abs(delta)-cap;
        if(excess>1e-6){
          worst=Math.max(worst,excess);
          adjust(a,b,excess,null,-Math.sign(delta),i,j);
        }
      }
      axis.subVectors(b?.q??anchor,a.q);
      const length=axis.length();
      if(length>limit){
        worst=Math.max(worst,length-limit);
        adjust(a,b,length-limit,axis.multiplyScalar(1/length));
      }
    }
    for(const {fit:s} of active)if(s.q.y<-.002){
      worst=Math.max(worst,-.002-s.q.y);
      adjust(s,null,-.002-s.q.y,up);
    }
    if(worst<1e-5)break;
  }

  for(const {at,fit:{keys,w,locked},members} of active){
    if(!w.some((x,i)=>Math.abs(x-(at.weights.get(keys[i])??0))>1e-7))continue;
    const slots=keys.map((k,i)=>({k,x:w[i],fixed:locked[i]}));
    for(const {i} of members)rows.push({i,slots});
  }
  return {rows:rows.length,patch:active.size,pairs:pairs.length,rounds:Math.min(160,rounds+1),basisError,maxSumError};
}
