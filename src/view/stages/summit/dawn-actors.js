import * as THREE from 'three';
import { dressAtDawn, wrapOf } from './cast.js';
import { joint, sit, supports } from './dawn-pose.js';
import { applyHeldFit } from './dawn-skin.js';
import { held } from './dawn-weights.js';

const {sin,cos,PI}=Math;
export const bladeShift={x:.042,z:.44};

// Tune only the held poses. Keep the original groups, depth, maps and
// skinning, including the disappearance of Orrin and his silhouette.
function backlight(groups) {
  // The scarf ring and tail use the same wool. Wrap each material once
  // across the whole landing, even when several meshes use it.
  const seen=new Set();
  for(const group of groups)group.traverse(o=>{
    if(!o.isMesh || !o.material.isMeshStandardMaterial)return;
    if(seen.has(o.material))return;
    seen.add(o.material);
    const m=o.material, previous=m.onBeforeCompile, key=m.customProgramCacheKey();
    // Thin folds at the nape catch a sharp grazing highlight. Keep it
    // diffuse on the dyed wool, without dimming the metal or the hair.
    const wool=o.name==='Cape' && m.vertexColors;
    m.customProgramCacheKey=()=>key+(wool?'-wool':'')+'-first-sun';
    m.onBeforeCompile=(shader,renderer)=>{
      previous.call(m,shader,renderer);
      shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
        vec3 west=normalize(mat3(viewMatrix)*vec3(-.43,.23,.86));
        float edge=pow(1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.),2.);
        float lit=smoothstep(-.37,.44,dot(normal,west));
        vec3 scatter=mix(vec3(.058,.034,.097),vec3(.33,.129,.024),lit);
        outgoingLight=outgoingLight*vec3(.96,.89,1.)+diffuseColor.rgb*scatter;
        outgoingLight+=edge*lit*${wool?'vec3(.32,.041,.024)':'vec3(1.26,.54,.125)'};
        #include <opaque_fragment>`);
    };
  });
}

// One connected mantle from the nape over both shoulders down to a pooled
// scalloped hem. Its edge turns forward before it reaches the upper arm.
function settleMantle(teacher,boy,surface) {
  wrapOf(boy,false);
  const keep = new Set(teacher.children);
  dressAtDawn(teacher,boy);
  const cape=teacher.children.find(o=>!keep.has(o)&&o.name==='Cape');
  const neck=joint(teacher,'Neck');
  if(!cape || !neck)return;
  const at=teacher.worldToLocal(neck.getWorldPosition(new THREE.Vector3()));
  const profile=[
    [.096,.219,.084,.063],[.112,.294,.209,.127],[.070,.369,.296,.163],[.015,.422,.343,.188],[-.047,.453,.364,.204],
    [-.103,.466,.369,.23],[-.17,.478,.39,.23],[-.24,.462,.373,.22],
    [-.34,.417,.39,.2],[-.49,.46,.49,.16],[-.62,.49,.564,.155],
    [-.73,.51,.636,.12],[-.79,.526,.69,.11],[-.85,.54,.772,.09],
    [-.89,.55,.85,.09]
  ];
  const p=[],rgb=[],index=[],n=40;
  // A loose shoulder yoke over the actual posed upper arm and collar.
  // Build its envelope once in the local frame of the seated teacher.
  const yoke=[];
  surface.refresh();
  for(let i=0;i<surface.skin.geometry.attributes.position.count;i++){
    const v=surface.position(i);
    if(v.z<at.z-.055 && v.y>at.y-.39 && v.y<at.y+.114 && Math.abs(v.x-at.x)<.51)yoke.push(v.clone());
  }
  for(const [j,[dy,width,sweep,fold]] of profile.entries()){
    const f=Math.max(0,j-2)/(profile.length-3);
    for(let i=0;i<=n;i++) {
      const u=2*i/n-1, v=sin(11*u+1.8*f), wave=sin(5*PI*u+f);
      const x=at.x+u*width+.052*f*f;
      const y=Math.max(.003+.009*(1+wave),at.y+dy*(dy<0 ? at.y/.89 : 1)+.024*v-.06*u*u);
      let z=at.z-sweep+fold*u*u-.033*v-.018*wave;
      if(j<10)for(const q of yoke){
        const dx=q.x-x,dy=q.y-y;
        if(Math.abs(dx)<.16 && Math.abs(dy)<.15)
          z=Math.min(z,q.z-(j<6 ? .055 : .044)+6*(dx*dx+dy*dy));
      }
      p.push(x,y,z);
      const color=new THREE.Color(j===profile.length-3 || j===profile.length-2?0xffb342:0xb02b45);
      rgb.push(...color.multiplyScalar(.82+.13*v+.055*wave).toArray());
      const k=p.length/3-1,b=k-n-1;
      if(i && j)index.push(b-1,b,k,b-1,k,k-1);
    }
  }
  const geo=new THREE.BufferGeometry();
  geo.setAttribute('position',new THREE.Float32BufferAttribute(p,3));
  geo.setAttribute('color',new THREE.Float32BufferAttribute(rgb,3));
  geo.setIndex(index);
  geo.computeVertexNormals();
  cape.geometry.dispose();
  cape.geometry=geo;
}

// Two batches (one for Orrin's fade). Each footprint is on the landing,
// with a short, denser contact and a longer, softer cast towards the eye.
function shade(parent,name) {
  const p=[],rgb=[],index=[];
  function oval(x,z,w,h,a=0,alpha=.46) {
    const base=p.length/3, count=20;
    for(let j=0;j<3;j++)for(let i=0;i<count;i++){
      const angle=i/count*2*PI, r=[0,.55,1][j];
      const u=w*r*cos(angle), v=h*r*sin(angle);
      p.push(x+u*cos(a)+v*sin(a),.006,z-u*sin(a)+v*cos(a));
      rgb.push(.047,.023,.082,[alpha,alpha*.79,0][j]);
      const k=base+count*j+i,next=base+count*j+(i+1)%count;
      if(j)index.push(k-count,next,k,k-count,next-count,next);
    }
  }
  function actor(group,surface) {
    const {x,z}=group.position;
    // Long dawn cast towards the eye and to screen left. In the slab
    // coordinate system the long axis of an oval is (sin(a),cos(a)).
    oval(x-.36,z+.82,.46,1.33,-.41,.41);
    oval(x-.76,z+1.74,.28,.43,-.41,.26);
    oval(x,z,.46,.39,.1,.70);
    for(const id of ['seat','LeftFoot','RightFoot','RightHand']){
      const q=parent.worldToLocal(group.localToWorld(surface.low(id)));
      if(q.y>.09)continue;
      const palm=id==='RightHand';
      oval(q.x,q.z,palm?.082:.167,palm?.094:.218,group.rotation.y,.78);
      oval(q.x-.091,q.z+.195,.12,.35,-.41,.32);
    }
  }
  function finish() {
    const g=new THREE.BufferGeometry();
    g.setAttribute('position',new THREE.Float32BufferAttribute(p,3));
    g.setAttribute('color',new THREE.Float32BufferAttribute(rgb,4));
    g.setIndex(index);
    const mat=new THREE.MeshBasicMaterial({vertexColors:true,transparent:true,depthWrite:false});
    const mesh=new THREE.Mesh(g,mat);
    mesh.name=name;
    parent.add(mesh);
    return mesh;
  }
  return {oval,actor,finish};
}

export function onLanding(roof,teacher,boy,orrin,lamp) {
  const keeper=sit(teacher,false),tavi=sit(boy,true),elder=supports(orrin);
  settleMantle(teacher,boy,keeper);
  backlight([teacher,boy,lamp,orrin]);
  const light=shade(roof,'Tread shadows');
  light.actor(teacher,keeper);
  light.actor(boy,tavi);
  light.oval(-1.29,-4.61,.67,.51,-.25,.61);
  light.oval(lamp.position.x,lamp.position.z,.235,.20,0,.78);
  light.oval(lamp.position.x-.164,lamp.position.z+.39,.156,.575,-.41,.54);
  light.oval(lamp.position.x-.385,lamp.position.z+.833,.134,.167,-.41,.24);
  light.oval(.43+bladeShift.x,-4.823+bladeShift.z,.414,.097,-.18,.68);
  light.oval(.385+bladeShift.x,-4.776+bladeShift.z,.067,.186,-.18,.58);
  light.finish();
  const old=shade(roof,'Orrin contact');
  old.actor(orrin,elder);
  // Fit after measuring the original seat, boots and collar. Only this copy bends.
  applyHeldFit(keeper.skin, Uint8Array.from(atob(held), c => c.charCodeAt(0)));
  return old.finish();
}
