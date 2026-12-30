// The real island keeps updating behind the dinner shot.
import * as THREE from 'three';
import { TINT } from '../isle/hearth/blocks.js';
import { SQUARE, PAVING } from '../../../levels/isle/hearth/village.js';
import { backcloth, boards, setting } from './evening-set.js';
import { cast, resting, dressAtDawn } from './cast.js';
import { cues, ending, vista } from './closing.js';
import { landing } from './plain-landing.js';
import { chairs, dinnerCamera, replyCamera } from './chairs.js';
import { faces, makeFace } from '../../face.js';
import { toon, WARM_LIGHTS } from '../../light.js';

const { PI, sin } = Math;
const { x: X, z: Z } = SQUARE, Y = PAVING.steps.at(-1).y + .012;
const at = (parent, object, x, y, z) => {
  object.position.set(x, y, z);
  parent.add(object);
  return object;
};
function joint(group, suffix) {
  let bone;
  group.traverse(o => { if (o.isBone && o.name.endsWith(suffix)) bone = o; });
  return bone;
}

// One private set of toon inputs. The actors face the two bowls, with
// the larger fire behind them. Keep the unlit side and the night sky.
// No scene lights or other actors participate in this override.
function tableLight() {
  const fire = new THREE.Vector4(0, 0, 0, 0);
  const bowls = Array.from({length:WARM_LIGHTS}, () => ({
    atRadius:new THREE.Vector4(0,0,0,0), radiance:new THREE.Vector3()
  }));
  const uniforms = {uFire:{value:fire}, uWarmLights:{value:bowls}};
  function update(places, t) {
    // World positions of the central flame and the first two cup wicks
    // from setting.burn. Use its clock, including calm and held frames.
    fire.set(X-.09, Y+.96, Z-.12, (.43 + .026*sin(4.1*t)) * .24);
    for(let i=0;i<2;i++) {
      const [,,,x,z]=places[i];
      const flicker=sin(t*9+i);
      bowls[i].atRadius.set(X+x, Y+.39+.16*(.91+.1*flicker), Z+z, 3.1);
      bowls[i].radiance.set(1,.49,.21).multiplyScalar(1.42+.08*flicker).multiplyScalar(.16);
    }
  }
  return {uniforms,update};
}

// Both sides of the painted edge have their own UVs. Join only their
// paint samples in bind space, never their positions, normals or weights.
// A short diffusion across the sleeve removes the one-triangle zigzags.
function sleevePaint(body) {
  const {position:p,_mantle:dye,skinIndex:si,skinWeight:sw}=body.geometry.attributes;
  const arms=body.skeleton.bones.map(b=>/(Left|Right)(Shoulder|Arm|ForeArm)$/.test(b.name));
  const ids=new Map(), samples=[], nodes=[];
  for(let i=0;i<p.count;i++) {
    let arm=0;
    for(let j=0;j<4;j++)if(arms[si.getComponent(i,j)])arm+=sw.getComponent(i,j);
    if(arm<.08)continue;
    const key=[p.getX(i),p.getY(i),p.getZ(i)].join(',');
    let v=ids.get(key);
    if(!v) {
      v={side:0,arm,near:new Set()};
      ids.set(key,v);
      nodes.push(v);
    }
    v.side|=dye.getX(i)>.5?2:1;
    samples[i]=v;
  }
  const index=body.geometry.index.array;
  for(let i=0;i<index.length;i+=3)for(let k=0;k<3;k++){
    const a=samples[index[i+k]], b=samples[index[i+(k+1)%3]];
    if(a && b && a!==b){ a.near.add(b); b.near.add(a); }
  }
  for(const v of nodes)v.paint=v.side===3 ? .5 : v.side===2 ? 1 : 0;
  for(let i=0;i<3;i++){
    for(const v of nodes){
      let s=0;
      for(const q of v.near)s+=q.paint;
      v.next=(2*v.paint+s)/(2+v.near.size);
    }
    for(const v of nodes)v.paint=v.next;
  }
  const colour=new Float32Array(p.count*2);
  samples.forEach((v,i)=>{
    colour[i*2]=v.paint;
    colour[i*2+1]=THREE.MathUtils.smoothstep(v.arm,.08,.44)*
      THREE.MathUtils.smoothstep(Math.min(v.paint,1-v.paint),.01,.26);
  });
  body.geometry.setAttribute('_sleeve',new THREE.BufferAttribute(colour,2));
}

// One lighting model across each eyelid and cheek. Use the original
// albedo and rig. Only these two private bodies change material.
function supperSkin(body, keeper, uniforms) {
  const old = body.material;
  if (keeper) {
    const {skinIndex,skinWeight} = body.geometry.attributes;
    const skin = body.skeleton.bones.map(b => /Head$|Neck|Hand|Thumb|Index|Middle|Ring|Pinky/.test(b.name));
    const share = new Float32Array(skinIndex.count);
    for (let i=0;i<share.length;i++) for (let j=0;j<4;j++)
      if (skin[skinIndex.getComponent(i,j)]) share[i]+=skinWeight.getComponent(i,j);
    body.geometry.setAttribute('_skin',new THREE.BufferAttribute(share,1));
  } else sleevePaint(body);
  body.material = toon({
    key: keeper ? 'supper-keeper' : 'supper-boy', map: old.map, side: THREE.DoubleSide,
    skin: keeper ? 'attribute' : true, retone: !keeper, uniforms,
    vertexHead: keeper ? 'attribute float _hair, _lava;' : 'attribute float _mantle; attribute vec2 _sleeve;',
    head: keeper ? 'varying float vHair, vLava;' : 'varying float vCloth; varying vec2 vSleeve;',
    vertex: keeper ? 'vHair = _hair; vLava = _lava;' : 'vCloth = _mantle; vSleeve = _sleeve;',
    skinMask: keeper ? '(1. - smoothstep(.2,.6,vHair)) * (1. - smoothstep(.2,.6,vLava)) * smoothstep(-.6,-.1,(diffuseColor.r-diffuseColor.b)/max(diffuseColor.r,.001)) * (1. - smoothstep(.42,.62,dot(diffuseColor.rgb,vec3(.3,.55,.15))))' : '',
    albedo: keeper ? '' : `
      float wool=clamp(dot(diffuseColor.rgb,vec3(.30,.59,.11))/.36,.35,1.6);
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.40,.45,.34)*wool,vCloth);
      vec3 binding=mix(vec3(.68,.57,.42),vec3(.40,.45,.34),smoothstep(.14,.86,vSleeve.x));
      diffuseColor.rgb=mix(diffuseColor.rgb,binding*mix(.93,1.02,clamp(wool,0.,1.)),vSleeve.y);`
  });
  body.material.shadowSide=THREE.BackSide;
  old.dispose();
}

// The real facial patches are separate from both clean bodies. The seated
// actors never receive the player's voice or own its entry in the live cast.
function seatedFace(group, who, uniforms) {
  let body;
  group.traverse(o => {
    if (o.isSkinnedMesh && o.name !== 'Cape' && o.skeleton.bones.some(b => /Head$/.test(b.name))
      && (!body || o.geometry.attributes.position.count > body.geometry.attributes.position.count)) body = o;
  });
  if (!body) return null;
  supperSkin(body,who==='keeper',uniforms);
  if (!faces.source) return null;
  const previous = faces.live[who];
  try {
    const face=makeFace(faces.source, group.children[0], body, who);
    if (face) {
      // toon() closes over this own dictionary. Bind before the first
      // warm draw, without replacing the facial uniforms or shader hooks.
      for(const patch of [face.mesh, face.brows]) {
        if(patch) Object.assign(patch.material.userData.uniforms, uniforms);
      }
      // In rest coordinates +X is out of the nose, -Z toward the
      // actor's left. Carry the basis through the very same bind as the face.
      const i=body.skeleton.bones.indexOf(face.mesh.parent);
      const bind=body.skeleton.boneInverses[i].clone().multiply(body.bindMatrix);
      const forward=new THREE.Vector3(1,0,0).transformDirection(bind);
      const right=new THREE.Vector3(0,0,-1).transformDirection(bind);
      const up=new THREE.Vector3().crossVectors(forward,right).normalize();
      face.axes=new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(right,up,forward));
    }
    return face;
  } finally {
    if (previous) faces.live[who] = previous;
    else delete faces.live[who];
  }
}

function soles(group) {
  const feet = [];
  for (const side of ['Left', 'Right']) {
    const foot = joint(group, side + 'Foot'), toe = joint(group, side + 'ToeBase');
    if (!foot) continue;
    const p = foot.getWorldPosition(new THREE.Vector3());
    if (toe) p.lerp(toe.getWorldPosition(new THREE.Vector3()), .58);
    feet.push(group.worldToLocal(p));
  }
  return feet;
}
// Hold the fist against the raised knee. At 15 degrees toward the
// teacher the hand is directly above the leg, but the knuckles sink
// 38 mm into it. Record a contact pose relative to the knee once.
// Let the elbow follow the shoulder on the arc between the two poses.
function kneeRest(group,chest,rotate) {
  const arm=joint(group,'RightArm'), elbow=joint(group,'RightForeArm');
  const hand=joint(group,'RightHand'), knee=joint(group,'RightLeg');
  if(!arm || !elbow || !hand || !knee || !chest)return null;
  const base=[arm,elbow,hand].map(b=>[b,b.quaternion.clone()]);
  const v=()=>new THREE.Vector3(), q=()=>new THREE.Quaternion();
  const up=new THREE.Vector3(0,1,0), arc=q().setFromAxisAngle(up,-Math.PI/12);
  const shoulder=arm.getWorldPosition(v()), bend=elbow.getWorldPosition(v());
  const wrist=hand.getWorldPosition(v()), centre=chest.getWorldPosition(v());
  const upper=bend.distanceTo(shoulder), lower=wrist.distanceTo(bend);
  wrist.sub(centre).applyQuaternion(arc).add(centre);
  wrist.y+=.039;
  const atKnee=knee.worldToLocal(wrist.clone());
  const angle=hand.getWorldQuaternion(q()).normalize().premultiply(arc)
    .premultiply(knee.getWorldQuaternion(q()).normalize().invert());
  const axis=v(),pole=v(),to=v(),from=v(),delta=q(),target=q();
  function align(bone,tip,origin,goal){
    tip.getWorldPosition(from).sub(origin).normalize();
    to.subVectors(goal,origin).normalize();
    rotate(bone,delta.setFromUnitVectors(from,to));
  }
  function fit(){
    knee.localToWorld(wrist.copy(atKnee));
    arm.getWorldPosition(shoulder);
    const d=axis.subVectors(wrist,shoulder).length();
    axis.normalize();
    const along=(upper*upper-lower*lower+d*d)/(2*d);
    const radius=Math.sqrt(Math.max(0,upper*upper-along*along));
    elbow.getWorldPosition(pole).sub(shoulder);
    pole.addScaledVector(axis,-pole.dot(axis)).normalize();
    bend.copy(shoulder).addScaledVector(axis,along).addScaledVector(pole,radius);
    align(arm,elbow,shoulder,bend);
    elbow.getWorldPosition(bend);
    align(elbow,hand,bend,wrist);
    knee.getWorldQuaternion(target).normalize().multiply(angle);
    hand.getWorldQuaternion(delta).normalize().invert();
    rotate(hand,target.multiply(delta));
  }
  return {base,fit};
}

// Accessories follow the same pivot
// without rolling the cup or tilting the hem off the paving.
function gaze(group,face,accessories=[],support=false) {
  const head=joint(group,'Head'), neck=joint(group,'Neck'), chest=joint(group,'Spine2');
  const base=[head,neck,chest].filter(Boolean).map(b=>[b,b.quaternion.clone()]);
  const up=new THREE.Vector3(0,1,0);
  const local=new THREE.Quaternion(), turn=new THREE.Quaternion(), actual=new THREE.Quaternion();
  const rotation=new THREE.Euler(0,0,0,'YXZ');
  const pivot=new THREE.Group(), rest=new THREE.Group();
  if(chest && accessories.length){
    pivot.name='Supper shoulders';
    pivot.position.copy(group.worldToLocal(chest.getWorldPosition(new THREE.Vector3())));
    rest.position.copy(pivot.position).negate();
    group.add(pivot);
    pivot.add(rest);
    rest.add(...accessories);
  }
  function reset(){
    for(const [b,q] of base)b.quaternion.copy(q);
    pivot.rotation.y=0;
  }
  // Delta is in world space. Apply it at a joint, never to the facial patch.
  function rotate(b,delta){
    b.parent.getWorldQuaternion(local).normalize();
    actual.copy(local).invert().multiply(delta).multiply(local);
    b.quaternion.premultiply(actual);
  }
  const restHand=support?kneeRest(group,chest,rotate):null;
  if(restHand)base.push(...restHand.base);
  const target=new THREE.Vector3(), origin=new THREE.Vector3(), gaze=[0,0];
  const {clamp,lerp}=THREE.MathUtils;
  let heading,slope;
  function angles(from,to,blend){
    head.getWorldPosition(origin);
    target.copy(from).sub(origin);
    const yaw=Math.atan2(target.x,target.z);
    const pitch=Math.atan2(target.y,Math.hypot(target.x,target.z));
    target.copy(to).sub(origin);
    heading=lerp(yaw,Math.atan2(target.x,target.z),blend);
    slope=lerp(pitch,Math.atan2(target.y,Math.hypot(target.x,target.z)),blend);
  }
  const carried=new THREE.Quaternion(), desired=new THREE.Quaternion();
  function aim(from,to,blend,nod=0){
    reset();
    if(!head)return gaze;
    angles(from,to,blend);
    const yaw=group.rotation.y+clamp(.67*(heading-group.rotation.y),-.84,.84);
    const pitch=clamp(.83*slope,-.42,.42);
    if(!face?.axes || !neck){
      rotate(head,turn.setFromEuler(rotation.set(-pitch,yaw-group.rotation.y,0,'YXZ')));
      return gaze;
    }
    if(chest){
      pivot.rotation.y=clamp(.36*(yaw-group.rotation.y),-.28,.28);
      rotate(chest,turn.setFromAxisAngle(up,pivot.rotation.y));
      restHand?.fit();
    }
    // The skin at the lip blends Head and Neck. Carry both through the
    // same arc, then allow only a short nod between those two bones.
    head.getWorldQuaternion(carried).normalize().multiply(face.axes).normalize();
    desired.setFromEuler(rotation.set(-pitch,yaw,0,'YXZ'));
    rotate(neck,turn.copy(desired).multiply(carried.invert()));
    if(nod){
      turn.setFromEuler(rotation.set(nod-pitch,yaw,0,'YXZ')).multiply(desired.invert());
      rotate(head,turn);
    }
    return gaze;
  }
  function focus(from,to,blend){
    if(!head || !face?.axes)return gaze;
    angles(from,to,blend);
    head.getWorldQuaternion(carried).normalize().multiply(face.axes).normalize();
    target.set(0,0,1).applyQuaternion(carried);
    gaze[0]=clamp((heading-Math.atan2(target.x,target.z))/.65,-.88,.88);
    gaze[1]=clamp((slope-Math.atan2(target.y,Math.hypot(target.x,target.z)))/.45,-.68,.68);
    return gaze;
  }
  return {aim,focus,reset};
}

// cast() owns the skeleton, transforms and materials. Give these posed
// copies a private attribute table too: makeHero adds attributes, joins
// the original skins and disposes the old geometries after stage.build.
// Only immutable attribute buffers (and the uploaded textures) are shared.
function protect(group) {
  group.traverse(o => {
    if (!o.isMesh) return;
    const source = o.geometry, own = new THREE.BufferGeometry();
    for (const [key, value] of Object.entries(source.attributes)) own.setAttribute(key, value);
    own.setIndex(source.index);
    for (const g of source.groups) own.addGroup(g.start, g.count, g.materialIndex);
    own.setDrawRange(source.drawRange.start, source.drawRange.count);
    own.morphAttributes = { ...source.morphAttributes };
    own.morphTargetsRelative = source.morphTargetsRelative;
    o.geometry = own;
  });
  return group;
}

// The existing plain square already has every house and paving stone.
// Reuse its vertex buffers even if the streaming stage hides the original.
// Its only standing figures are the plain cylinders tagged TINT.people.
function square(home) {
  const g = home.getObjectByName('plain-hearth').geometry;
  const material = new THREE.MeshStandardMaterial();
  material.customProgramCacheKey = () => 'evening-square';
  material.onBeforeCompile = shader => {
    shader.vertexShader = 'attribute vec3 _tint; varying vec3 wallTint;\n' +
      shader.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
        wallTint = _tint;
        if (distance(_tint, vec3(${TINT.people.join(',')})) < .0001) transformed = vec3(0.);`);
    shader.fragmentShader = 'varying vec3 wallTint;\n' +
      shader.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb *= wallTint;');
  };
  return new THREE.Mesh(g, material);
}

async function build(parent, home, files, seats, breathe) {
  const room = new THREE.Group(), dark = new THREE.Group();
  room.name = 'Evening square';
  dark.name = 'Last light';
  parent.add(room, dark);
  const wood = new THREE.MeshStandardMaterial({ color: 0x854030, roughness: .95 });
  const brass = new THREE.MeshStandardMaterial({ color: 0xe9ac51, roughness: .48 });
  const glaze = new THREE.MeshStandardMaterial({ color: 0x419695, roughness: .44 });
  const night = new THREE.MeshBasicMaterial({ color: 0x182443, side: THREE.BackSide, fog: false });
  const heart = new THREE.MeshBasicMaterial({ color: new THREE.Color(5, 3.1, 1.28) });
  const cylinder = new THREE.CylinderGeometry(1, 1, 1, 20);
  const bead = new THREE.IcosahedronGeometry(1, 1);
  const lip = new THREE.TorusGeometry(1, .12, 6, 18);
  function shape(root, geo, mat, x, y, z, w, h = w, d = w) {
    const o = at(root, new THREE.Mesh(geo, mat), x, y, z);
    o.scale.set(w, h, d);
    return o;
  }
  // The front row sits on the lowest step of the amphitheatre.
  if (files.hearth) backcloth(room, home, files.hearth, new THREE.Vector3(X, Y, Z));
  else at(room, square(home), -X, -Y, -Z);
  const warmth = at(parent, new THREE.PointLight(0xffc47b, 16, 8), -.21, 2.46, 5.67);
  const dusk = new THREE.HemisphereLight(0xadc9ff, 0x65527f, 1.28);
  parent.add(dusk);
  const table = at(room, new THREE.Mesh(boards(1), wood), 0, 0, 4.65);
  table.name = 'Supper table';
  const service = setting(room, wood, brass, seats.length + 2);
  const actors = new Map();
  for (const id of ['keeper', 'hero', ...seats.map(s => s.name)]) {
    await breathe();
    const key = id === 'odd' ? 'granny' : id;
    const actor = resting(files[key], key, { dining:true });
    if (id === 'keeper' || id === 'hero') protect(actor);
    actor.name = 'At table ' + id;
    room.add(actor);
    actors.set(id, actor);
  }
  const teacher = actors.get('keeper'), tavi = actors.get('hero');
  const originalCape=tavi.getObjectByName('Cape');
  if(originalCape)originalCape.visible=false;
  // Same settled garment and scarf as the dawn shot. Hide the baked Cape.
  const original=new Set([...teacher.children,...tavi.children]);
  dressAtDawn(teacher, tavi);
  const mantle=teacher.children.filter(o=>!original.has(o));
  const scarf=tavi.children.filter(o=>!original.has(o));
  const lighting = tableLight();
  const teacherFace = seatedFace(teacher, 'keeper', lighting.uniforms), boyFace = seatedFace(tavi, 'tavi', lighting.uniforms);
  const footprints = new Map(Array.from(actors, ([id,actor]) => [id, soles(actor)]));
  const child=actors.get('pip'), ask=gaze(child);
  const heads=[teacher,tavi,child].map(group=>joint(group,'Head'));
  const targets=heads.map(()=>new THREE.Vector3()), moved=targets.map(v=>v.clone());
  const cup = new THREE.Group();
  cup.name = 'Halden cup';
  const hand = joint(teacher, 'RightHand');
  const grip = hand ? teacher.worldToLocal(hand.getWorldPosition(new THREE.Vector3())) :
    new THREE.Vector3(-.28, .49, .37);
  cup.position.copy(grip).add(new THREE.Vector3(-.108, .019, .029));
  teacher.add(cup);
  shape(cup, cylinder, glaze, 0, 0, 0, .093, .176);
  shape(cup, lip, brass, 0, .088, 0, .094).rotation.x = PI / 2;
  // The inner edge of the handle passes through the curled hand.
  shape(cup, lip, glaze, .115, -.015, -.008, .062, .069, .062).rotation.y = .25;
  const look=gaze(teacher,teacherFace,[...mantle,cup]), answer=gaze(tavi,boyFace,scarf,true);

  // An insert of the same table. Only the empty shell and its hinge, no
  // Flick mesh, portrait or second flame anywhere in this isolated picture.
  shape(dark, new THREE.SphereGeometry(9, 16, 8), night, 0, 0, 0);
  at(dark, new THREE.Mesh(boards(4), wood), 0, -.327, 0);
  await breathe();
  const lamp = protect(cast(files.lantern, 'lantern', 'DoorOpen', .995).group);
  lamp.rotation.y = .32;
  // The source includes its actual .28 m height. Keep one physical size
  // on the tabletop and for the insert, and aim the eye at its doorway.
  lamp.scale.setScalar(1.38);
  lamp.traverse(o => {
    if (!o.isMesh) return;
    o.material.metalness = .28;
    o.material.roughness = .53;
  });
  const pane = lamp.getObjectByName('LanternPane');
  if (pane) pane.visible = false;
  // One physical lamp across the cut. The two shots cannot own copies.
  parent.add(lamp);
  const socket = lamp.getObjectByName('LanternSeat');
  const seed = socket ? parent.worldToLocal(socket.getWorldPosition(new THREE.Vector3())) :
    new THREE.Vector3(0, .24, 0);
  const spark = shape(dark, bead, heart, seed.x, seed.y, seed.z, .011);
  const glint = shape(dark, new THREE.PlaneGeometry(.145, .145),
    new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      uniforms: { heat: { value: 0 } },
      vertexShader: `varying vec2 delta;
        void main() {
          delta = uv * 2. - 1.;
          vec4 eye = modelViewMatrix * vec4(0., 0., 0., 1.);
          gl_Position = projectionMatrix * (eye + vec4(position.xy, 0., 0.));
        }`,
      fragmentShader: `varying vec2 delta;
        uniform float heat;
        void main() {
          float light = pow(max(0., 1. - length(delta)), 3.);
          gl_FragColor = vec4(1., .46, .08, light * heat);
        }`
    }), seed.x, seed.y, seed.z, 1);
  const ember = at(parent, new THREE.PointLight(0xffad3f, 0, .68), seed.x, seed.y, seed.z);
  const rim = at(parent, new THREE.DirectionalLight(0xb1cbff, 0), 2, 3, -2);
  parent.add(rim.target);
  let places, pip;
  function seat(friends) {
    places = chairs(seats, friends);
    pip = friends.pip === 'helped';
    for (const actor of actors.values()) actor.visible = false;
    for (const [id, x, z] of places) {
      const actor = actors.get(id);
      actor.visible = true;
      actor.position.set(x, 0, z);
      actor.rotation.y = id === 'keeper' ? .38 : id === 'hero' ? (pip ? .03 : -.25) : id==='mirel' ? -Math.sign(x)*.58 :
        Math.atan2(-x, Math.max(.44, 5.65 - z));
    }
    service.set(places, footprints, actors);
    // Fixed head pivots give the same target on the first frame, a pause
    // and an immediate restore, without looking at last frame's pose.
    look.reset(); answer.reset(); ask.reset();
    heads.forEach((h,i)=>h?.getWorldPosition(targets[i]));
  }
  function compose(rig, age, plan, calm) {
    const { camera, shot } = rig, narrow = camera.aspect < 1;
    const t = calm ? 0 : age / 60, wave = sin(t * 4);
    room.visible = !plan.dark;
    dark.visible = plan.dark;
    rim.intensity = plan.dark ? 2.35 : 1.32;
    dusk.intensity = plan.dark ? 1.06 : 1.28;
    if (!plan.dark) {
      ember.intensity = 0;
      lamp.position.set(.02, .327, 4.84);
      // Pip asks from camera right. The teacher turns to the boy before
      // the reply. With no Pip it is the teacher who asks from the left.
      const glance = plan.glance;
      const reply = plan.replyAge;
      const back = pip && reply >= 0 ? THREE.MathUtils.smoothstep(reply, 24, 69) : 0;
      const [master,boy,kid]=targets;
      // Interpolate angles instead of passing a look through Tavi's own head.
      const towardPip=pip ? 1-glance+back : 0;
      look.aim(pip?kid:boy,boy,glance);
      answer.aim(master,kid,towardPip,plan.nod*.058);
      if(pip)ask.aim(boy,boy,0);
      heads.forEach((h,i)=>h?.getWorldPosition(moved[i]));
      const teacherEyes=look.focus(pip?moved[2]:moved[1],moved[1],glance);
      const eyes=answer.focus(moved[0],moved[2],towardPip);
      teacherFace?.set({ brow_up: .11 + .23 * glance, smile:.07 + .32 * glance,
        brow_sad:.21, jaw: !pip && plan.asking ? .12 : .02 }, teacherEyes);
      boyFace?.set({ brow_up:.28, smile:.18 + .34 * glance, wide:.12, jaw:.19 * plan.nod },
        eyes);
      warmth.position.set(-.5, 1.94, 5.72);
      warmth.color.setHex(0xffdaac);
      warmth.intensity = 8.9 + .47 * wave + .28 * sin(t * 6.27 + .8);
      service.burn(places, t);
      lighting.update(places, t);
      const close = plan.answering;
      const view = close ? replyCamera(pip, camera.aspect) : dinnerCamera(places, camera.aspect);
      // The bonfire must project between the heads even if all guests sit
      // on the right. Aim off the centre of the square, not past the fire.
      shot.at.set(X - .075 + .025 * sin(t * .35), Y + view.y, Z + view.z);
      shot.to.set(X + view.x, Y + view.aim, Z + view.centre);
      shot.lens = view.lens;
    } else {
      warmth.color.setHex(0xffc47b);
      warmth.position.set(.47, .64, .6);
      warmth.intensity = .9;
      lamp.position.set(0, 0, 0);
      spark.visible = glint.visible = plan.lit;
      const breath = calm ? 1 : 1 + .14 * sin(plan.since / 19);
      spark.scale.setScalar(.011 * breath * (1 - plan.dim));
      glint.material.uniforms.heat.value = .68 * breath * (1 - plan.dim);
      ember.intensity = plan.lit ? .045 * breath * (1 - plan.dim) : 0;
      // On a restored last answer the original 720 ticks still run.
      // Drift out to reveal the table rim, without replaying the gathering.
      const drift = calm ? 0 : THREE.MathUtils.smoothstep(plan.since, 96, 670);
      shot.at.set(X + .14 + .15 * drift, Y + .31 + .095 * drift, Z + (narrow ? 1.02 : .96) + .31 * drift);
      shot.to.set(X, Y + .16, Z);
      shot.lens = narrow ? 52 : 44;
    }
    shot.on = 1;
    shot.free = true;
  }
  return { seat, compose };
}

export async function hearthShot(root, home, files, seats, breathe) {
  const group = at(root, new THREE.Group(), X, Y, Z);
  group.name = 'Summit epilogue';
  group.visible = false;
  const dialogue = cues(), support = landing(home);
  // All poses and the empty lantern are complete while the source GLBs
  // are clean. Hidden children participate in the normal stage warm-up.
  const shot = await build(group, home, files, seats, breathe);
  let rig, last;
  function reset() {
    dialogue.reset();
    support?.reset();
    if (rig) { rig.shot.free = false; rig.shot.on = 0; home.visible = true; }
    group.visible = false;
    rig = last = null;
  }
  return {
    group, reset, spoken: dialogue.spoken,
    frame(run, cameraRig, calm) {
      const p = ending(run);
      if (!p) {
        if (rig) {
          // Credits and the meadow share one island stage. Cut its follow
          // pivot to the new fire before the first playable camera update.
          const returned = last.step === 'credits' && run.level === 'isle' &&
            run.part === 'meadow' && run.stepName === 'free';
          reset();
          if (returned) cameraRig.reset(run.hero);
        }
        support?.frame(run, null);
        return false;
      }
      support?.frame(run, p);
      const age = p.story.age ?? 0;
      rig = cameraRig;
      group.visible = p.step === 'epilogue';
      home.visible = !group.visible;
      if (group.visible) {
        if (last !== p) shot.seat(run.friends);
        shot.compose(rig, age, dialogue.frame(age), calm);
      } else vista(rig, age, calm);
      last = p;
      return true;
    },
    // view.dispose walks the stage root, including hidden meshes, before
    // stage.dispose. Never detach or dispose shared buffers early on Skip.
    dispose() { reset(); group.removeFromParent(); },
    get active() { return !!rig; }
  };
}
