import * as T from 'three';
import { warm, gaze, fire, noise, finish } from './night.js';
const { sin, cos, PI } = Math;
const vec = (x,y,z)=>new T.Vector3(x,y,z);
const grassY=.005;

// Measure the two contact patches once after posing. Work in the held
// copy's frame (including the GLB scale), even under a transformed parent.
function plantNib(actor) {
  const body = actor.getObjectByName('NibBody');
  if (!body?.isSkinnedMesh || !body.skeleton) return null;
  const { position, skinWeight, skinIndex } = body.geometry.attributes;
  if (!position || !skinWeight || !skinIndex) return null;
  const toes = ['Left', 'Right'].map(side => body.skeleton.bones.find(o => o.name.endsWith(side + 'ToeBase')));
  if (!toes.every(Boolean)) return null;
  // As in gaze(), use the SkinnedMesh override before reading the skin.
  actor.parent?.updateWorldMatrix(true, false);
  actor.updateMatrixWorld(true);
  body.skeleton.update();
  const inverse = actor.matrixWorld.clone().invert(), toActor = inverse.clone().multiply(body.matrixWorld);
  const toe = toes.map(bone => bone.getWorldPosition(vec(0, 0, 0)).applyMatrix4(inverse));
  const p = new T.Vector3(), low = [Infinity, Infinity], foot = [[], []];
  for (let i = 0; i < position.count; i++) {
    body.getVertexPosition(i, p).applyMatrix4(toActor);
    if (p.y > .14) continue;
    const j = p.distanceToSquared(toe[0]) < p.distanceToSquared(toe[1]) ? 0 : 1;
    low[j] = Math.min(low[j], p.y);
    foot[j].push(p.x, p.y, p.z);
  }
  if (!low.every(Number.isFinite)) return null;
  actor.position.y = grassY - Math.min(...low);
  return foot.map((points, j) => {
    const centre = new T.Vector3();
    let count = 0;
    for (let i = 0; i < points.length; i += 3) {
      if (points[i + 1] > low[j] + .012) continue;
      centre.add(p.fromArray(points, i));
      count++;
    }
    return centre.divideScalar(count);
  });
}

// A single mesh over the existing walkable surface. The remainder of the
// island still uses its own floor. No growth over the break at 76..82.
function carpet(group, beat, actors, nib) {
  const spots = Array.from({length:actors.length*3},()=>new T.Vector4(0,0,1,0));
  const mat = new T.ShaderMaterial({
    uniforms:{wick:beat, footprints:{value:spots}},
    vertexShader:`
      varying vec3 landing;
      void main(){
        vec4 at=modelMatrix*vec4(position,1.);
        landing=at.xyz;
        gl_Position=projectionMatrix*viewMatrix*at;
      }`,
    fragmentShader:noise+`
      uniform vec4 footprints[${spots.length}];
      uniform float wick;
      varying vec3 landing;
      void main(){
        vec2 v=landing.xz;
        vec2 d=v-vec2(-4.,98.);
        float r=length(d);
        float chips=drift(v*8.2)+.34*drift(v*34.);
        float turf=drift(v*1.68)*.67+chips*.33;
        float width=1.2+.16*drift(v*.64);
        float path=abs(v.x+.95*sin(v.y*.46)+.15*sin(v.y*1.1))/width;
        float worn=max(1.-smoothstep(.81,1.88,r+.69*turf),
                       1.-smoothstep(.08,1.67,path+.76*turf));
        vec3 ground=mix(mix(vec3(.023,.055,.044),vec3(.102,.196,.119),turf),
                         vec3(.19,.113,.084),worn)*(.62+.58*chips);
        // Fragment coordinates span both slabs continuously at z=88.
        float shoulder=1.-smoothstep(.076,.22,abs(path-1.1+.21*(chips-.56)));
        ground=mix(ground,vec3(.247,.194,.189)*(.51+.57*chips),shoulder*.55);
        float ledge=1.-smoothstep(.0,.34,v.y-82.);
        ground*=1.-.28*ledge;
        vec3 base=ground*vec3(.62,.76,1.12);
        base+=wick*vec3(1.,.43,.13)*(.086+ground*2.18)/(1.+.92*r*r);
        float rim=r-.54-.024*sin(14.*atan(d.y,d.x));
        float occlusion=max(.67*exp(-28.*rim*rim),.71*exp(-4.*r*r));
        for(int i=0;i<${spots.length};i++){
          vec4 spot=footprints[i];
          vec2 delta=(v-spot.xy)*spot.z;
          occlusion=max(occlusion,spot.w*exp(-dot(delta,delta)));
        }
        gl_FragColor=vec4(base*(1.-occlusion),1.);
        ${finish}
      }`
  });
  const field=new T.Shape([[-9,113],[9,113],[9,88],[8,88],[8,82],[-4,82],[-4,88],[-9,88]]
    .map(([x,z])=>new T.Vector2(x,-z)));
  const turf=new T.Mesh(new T.ShapeGeometry(field).rotateX(-PI/2),mat);
  turf.position.y=grassY;
  turf.name='Warm grass';
  group.add(turf);
  // Hip and two shoe shadows follow the actual world position even at
  // either end of the sitting zone. Never draw a missing guest's shadow.
  const anchors=actors.map(actor=>{
    const soles=actor===nib && plantNib(actor);
    if(soles){
      const [left,right]=soles;
      return [left.clone().lerp(right,.5),left,right];
    }
    const foot=[vec(-.14,0,.2),vec(.14,0,.2)];
    actor.updateWorldMatrix(true,true);
    actor.traverse(o=>{
      if(!o.isBone || !/ToeBase$/.test(o.name))return;
      const j=/Right/.test(o.name)?1:0;
      actor.worldToLocal(o.getWorldPosition(foot[j]));
      foot[j].z-=.08;
    });
    return [vec(0,0,.06),...foot];
  });
  const p=vec(0,0,0);
  return ()=>{
    for(let i=0;i<actors.length;i++){
      const actor=actors[i];
      actor.updateWorldMatrix(true,false);
      for(let j=0;j<3;j++){
        const shoe=j!==0, target=spots[3*i+j];
        p.copy(anchors[i][j]).applyMatrix4(actor.matrixWorld);
        target.set(p.x,p.z,shoe ? 4.45 : 2.02,actor.visible ? (shoe ? .94 : .88) : 0);
      }
    }
  };
}

// Baked vertex colours on one draw. No repeated meshes for individual
// stones, cut logs, clover heads or tufts. Avoid a blocking surface.
function rim(group) {
  let n=711;
  const rand=()=>((n=Math.imul(1664525,n)+1013904223>>>0)/4294967296);
  const p=[], rgb=[], tmp=vec(0,0,0);
  const rock=new T.IcosahedronGeometry(1,0);
  const basalt=new T.IcosahedronGeometry(1,1);
  const log=new T.CylinderGeometry(.92,1,2,8).toNonIndexed();
  const nrm=vec(0,0,0);
  function put(g,x,y,z,w,h,d,turn,tilt,color,mode='rock'){
    const c=new T.Color(color), a=g.attributes.position;
    const rot=new T.Euler(0,turn,tilt,'YXZ');
    for(let j=0;j<a.count;j++) {
      tmp.fromBufferAttribute(a,j);
      tmp.set(tmp.x*w,tmp.y*h,tmp.z*d).applyEuler(rot);
      nrm.fromBufferAttribute(g.attributes.normal,j);
      nrm.set(nrm.x/w,nrm.y/h,nrm.z/d).normalize().applyEuler(rot);
      const dx=x+4+tmp.x, dz=z-98+tmp.z, height=y+tmp.y;
      const face=Math.max(0,(-dx*nrm.x+(.49-height)*nrm.y-dz*nrm.z)/Math.hypot(dx,dz,.49-height));
      const daylight=.32+.43*Math.max(0,nrm.y)+.23*Math.max(0,-nrm.z);
      const heat=face*2.65/(1+3*(dx*dx+dz*dz));
      const ao=mode==='ring'?Math.min(1,.22+4.8*Math.max(0,height)):1;
      p.push(x+tmp.x,height,z+tmp.z);
      if(mode==='ember')rgb.push(c.r*1.48,c.g*1.15,c.b*.73);
      else rgb.push(c.r*ao*(daylight+heat),c.g*ao*(daylight+heat*.45),c.b*ao*(daylight*1.26+heat*.13));
    }
  }
  // Individual cool faces towards the camera, warm bevels towards the wood.
  for(let j=0;j<13;j++) {
    const a=j*2*PI/13, r=.595+.028*rand();
    put(basalt,-4+r*cos(a),.047,98+r*sin(a),.124+.046*rand(),.107+.073*rand(),.161,-a,.21*rand(),
      j%2?0x776675:0x836956,'ring');
  }
  for(let j=0;j<37;j++){
    const a=j*2.4, r=Math.sqrt(rand())*.44;
    put(rock,-4+r*cos(a),.082+.051*rand(),98+r*sin(a),.048+rand()*.054,.038,.061,a,.28,
      [0xff7825,0xbd3119,0x6c2316,0xf7490a][j%4],'ember');
  }
  for(const [x,z,turn,y,tilt] of [
    [-.06,.185,.42,.189,1.51],[.03,-.18,-.43,.191,1.64],
    [-.15,.014,1.22,.274,1.35],[.16,-.03,-1.04,.275,1.78]
  ]){
    const len=.375;
    const at=vec(x-4,y,z+98);
    put(log,at.x,at.y,at.z,.079,len,.079,turn,tilt,0x663324);
    const axis=vec(0,1,0).applyEuler(new T.Euler(0,turn,tilt,'YXZ'));
    for(const sign of [-1,1]){
      const end=at.clone().addScaledVector(axis,sign*(len+.002));
      put(log,end.x,end.y,end.z,.065,.004,.065,turn,tilt,0xd78342);
    }
    for(let j=0;j<4;j++){
      const chip=at.clone().addScaledVector(axis,rand()*.42-.21);
      put(rock,chip.x,chip.y+.071,chip.z,.026,.014,.019,turn,0,0xee5720,'ember');
    }
  }
  // Low field stones follow the path, then stop with a chipped edge at z=82.
  for(let j=0;j<22;j++){
    const z=82.36+j*.57, x=-.95*sin(z*.46)-.15*sin(z*1.1);
    put(basalt,x-.23+.46*(j%2),-.049,z,.46+.18*rand(),.082,.265,.2*rand()-.1,0,0x96847e);
    for(const side of [-1,1]){
      put(rock,x+side*(1.42+.08*rand()),-.021,z,.16,.068,.31,.12*side,0,0x847585);
    }
  }
  for(let i=0;i<20;i++){
    const x=-3.7+.60*i;
    put(basalt,x,-.139,82.24,.344,.21,.222,0,.037,0x81738a);
  }
  for(const x of [-3.97,7.94])for(let i=0;i<10;i++){
    put(basalt,x,-.11,82.38+.59*i,.195,.16+.04*rand(),.316,0,0,0x716678);
  }
  for(let j=0;j<72;j++){
    const x=j%2?-9.1:9.15, z=88.2+24.45*rand(), k=.32+.77*rand();
    put(rock,x,-.8*k,z,k,.88*k,k*1.4,rand(),0,0x4c5067);
    put(rock,x,-.09*k,z,k*.92,k*.19,k*1.23,rand(),0,0x496749);
  }
  for(let j=0;j<620;j++) {
    const x=-8.98+17.9*rand(), z=88.12+24.8*rand();
    const r=Math.hypot(x+4,z-98);
    if(r<.93 || Math.abs(x+.95*sin(z*.46))<1 || (Math.abs(x)<6.8&&r>4&&rand()<.64))continue;
    const height=.034+rand()*.082, color=new T.Color(j%2?0x6e8658:0x527468);
    for(let i=0;i<4;i++){
      const a=i*2.4+rand(), dx=.026*cos(a), dz=.026*sin(a);
      p.push(x-dx,.003,z-dz,x+dx,.003,z+dz,x-dz*2,height,z+dx*2);
      const warm=1+1.8/(1+.36*r*r);
      for(const k of [.36,.36,1.32])rgb.push(color.r*k*warm,color.g*k,color.b*k);
    }
    if(j%13===0)put(rock,x,height,z,.048,.023,.049,x,.2,0xffdfad);
  }
  rock.dispose(); basalt.dispose(); log.dispose();
  const geom=new T.BufferGeometry();
  geom.setAttribute('position', new T.Float32BufferAttribute(p,3));
  geom.setAttribute('color', new T.Float32BufferAttribute(rgb,3));
  const mesh=new T.Mesh(geom,new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide}));
  mesh.name='Outcrop and hearth';
  group.add(mesh);
}
function stoneSeat(mirel) {
  // The high sitting pose keeps both knees inside the same skirt. Its
  // support belongs to her copy and leaves with her at the cannon cue.
  const seat=new T.CylinderGeometry(.284,.31,.31,9);
  const colors=[],pigment=new T.Color(0x736275);
  for(let i=0;i<seat.attributes.position.count;i++){
    const gain=.67+1.8*seat.attributes.position.getY(i);
    colors.push(pigment.r*gain,pigment.g*gain,pigment.b*gain);
  }
  seat.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  const stool=new T.Mesh(seat,new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide}));
  stool.position.set(0,.155,0);
  stool.name='Stone stool';
  mirel.add(stool);
}

export function lightCamp(group, boy, folk, nib, watcher) {
  const clock={value:0}, beat={value:1};
  const actors=[boy,...folk,nib];
  const mirel=folk.find(o=>o.name==='Summit mirel');
  if(mirel)stoneSeat(mirel);
  const eyes=gaze(watcher);
  for (const actor of [...actors,watcher]) actor.traverse(o=>{
    if(!o.isMesh || !o.material.isMeshStandardMaterial)return;
    warm(o.material,beat,actor===watcher && o.geometry.attributes._eyes ? eyes : false);
  });
  const shadows=carpet(group,beat,actors,nib);
  rim(group);
  fire(group,clock);
  return run=>{
    const t=(run.tick??0)/60;
    clock.value=t;
    beat.value=1.06+.092*sin(5.3*t)+.039*cos(8*t);
    shadows();
  };
}

// The camp wall at 86..88 belongs to the rules. This one draw is just the
// threshold at its inner lip. Separate ferrules and a central sun clasp
// retract below the edge on crossing. Resume in a wave starts fully open.
export function threshold(parent){
  const xyz=[],rgb=[],groups=[];
  const box=new T.BoxGeometry().toNonIndexed();
  const stone=new T.CylinderGeometry(.86,1,1,8).toNonIndexed();
  const rot=new T.Euler(),p=new T.Vector3(),n=new T.Vector3(),c=new T.Color();
  const ink=0x433852, slate=0x71657b, worn=0xb79c86, brass=0xd69c56, gilt=0xf7ca7d;
  function set(g, x,y,z, w,h,d, color, roll=0){
    rot.set(0,0,roll);
    c.setHex(color);
    const {position,normal}=g.attributes;
    for(let i=0;i<position.count;i++){
      p.fromBufferAttribute(position,i);
      p.set(p.x*w,p.y*h,p.z*d).applyEuler(rot);
      n.fromBufferAttribute(normal,i).applyEuler(rot);
      const light=.54+.53*Math.max(0,n.y)+.27*Math.max(0,n.z)+.10*n.x;
      xyz.push(x+p.x,y+p.y,z+p.z);
      rgb.push(c.r*light,c.g*light,c.b*(light+.08));
    }
  }
  let start=0;
  function segment(delay){
    groups.push([start,xyz.length,delay]);
    start=xyz.length;
  }
  const Z=87.87;
  for(const side of [-1,1]){
    const posts=[0,1.74,4.72,6.96,8.77];
    for(let i=1;i<posts.length;i++){
      const a=posts[i-1], b=posts[i], x=b*side;
      const inner=i===1;
      const top=inner ? .624 : .408;
      // The outside posts bear on z>=88 even where the next slab narrows.
      set(box,x,.039,87.955,.373,.078,.394,ink);
      set(stone,x,.064,Z,.20,.13,.20,ink);
      set(stone,x,.145,Z,.174,.089,.174,worn);
      set(stone,x,top*.5+.074,Z,.137,top-.14,.137,slate);
      set(stone,x,top-.075,Z,.153,.048,.153,brass);
      set(stone,x,top-.023,Z,.181,.070,.181,ink);
      set(stone,x,top+.032,Z,.147,.065,.147,worn);
      if(inner)set(box,x,.352,Z+.132,.097,.097,.026,gilt,PI/4);
      segment(2+i);
      // Two braided cords sag into the central clasp. Leave air below.
      const height=u=>((1-u)*(inner ? .29 : i===2 ? .50 : .31)+u*(inner ? .50 : .31))-.109*sin(PI*u);
      for(let j=0;j<8;j++){
        const u=j/8, v=(j+1)/8;
        const dx=(b-a)/8, dy=height(v)-height(u);
        const cx=(a+(u+v)*.5*(b-a))*side, cy=(height(u)+height(v))*.5;
        const roll=side*Math.atan2(dy,dx);
        set(box,cx,cy,Z,Math.hypot(dx,dy)+.009,.074,.063,ink,roll);
        set(box,cx,cy+.012,Z+.034,Math.hypot(dx,dy)+.007,.032,.014,brass,roll);
        if(j===3 || j===6)set(box,cx,cy,Z+.014,.055,.11,.094,worn,roll);
        segment(Math.abs(cx)*.69);
      }
    }
  }
  set(stone,0,.054,Z,.207,.109,.194,ink);
  set(box,0,.302,Z,.385,.385,.148,ink,PI/4);
  set(box,0,.302,Z+.082,.316,.316,.046,gilt,PI/4);
  set(box,0,.302,Z+.12,.26,.26,.041,slate,PI/4);
  set(box,0,.302,Z+.155,.122,.122,.038,gilt,PI/4);
  segment(0);
  box.dispose(); stone.dispose();
  const geometry=new T.BufferGeometry();
  const position=new T.Float32BufferAttribute(xyz,3).setUsage(T.DynamicDrawUsage);
  geometry.setAttribute('position',position);
  geometry.setAttribute('color',new T.Float32BufferAttribute(rgb,3));
  geometry.computeBoundingSphere();
  geometry.boundingSphere.radius+=.77;
  const mesh=new T.Mesh(geometry,new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide}));
  mesh.name='Threshold clasp';
  mesh.visible=false;
  parent.add(mesh);
  let armed=false, last=0;
  function reset(){
    mesh.visible=false;
    armed=false;
  }
  function draw(run){
    if(run.stepName==='camp')armed=true;
    else if(!armed || run.stepName!=='wave1' || run.stepTick>=16)return reset();
    const age=run.stepName==='camp'?0:1+run.stepTick;
    mesh.visible=true;
    if(last===age)return;
    last=age;
    for(const [first,end,delay] of groups){
      const f=T.MathUtils.clamp((age-delay)/9,0,1);
      const drop=.76*f*f*(3-2*f);
      for(let j=first+1;j<end;j+=3)position.array[j]=xyz[j]-drop;
    }
    position.needsUpdate=true;
  }
  return {draw,reset};
}
