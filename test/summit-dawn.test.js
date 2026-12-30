import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Group, PerspectiveCamera, Vector3, Matrix4, Mesh, BoxGeometry, ShaderLib, Frustum, Sphere, Raycaster, Box3, Color } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import '../src/levels/index.js';
import { seats } from '../src/levels/summit/index.js';
import { faces } from '../src/view/face.js';
import { makeWarmUp } from '../src/view/warm.js';
import { morning, frameMorning } from '../src/view/stages/summit/landscape.js';
import { bladeShift } from '../src/view/stages/summit/dawn-actors.js';
import { supports } from '../src/view/stages/summit/dawn-pose.js';
import { held } from '../src/view/stages/summit/dawn-weights.js';
import { stoneStream } from '../src/view/stages/summit/stone.js';
import { hearthShot } from '../src/view/stages/summit/hearth-shot.js';
import { asset, digest, patchSHA } from '../tools/dawn-model.mjs';

const files={};
for (const k of ['hero','keeper','orrin','lantern','far','guardian','vigil','shadow'])files[k]=await asset(k);
const root3=new Group();
const sources=new Map();
function remember(group) {
  group.traverse(o=>{
    if(!o.material)return;
    for(const m of [o.material].flat())sources.set(m,[m.onBeforeCompile,m.customProgramCacheKey]);
  });
}
// Same order as withSummit.build: originals, then private dinner, then dawn.
for(const key of ['faces','granny','dorn','pip','mirel'])files[key]=await asset(key);
for(const file of Object.values(files))remember(file.scene);
const home=new Group(),tableRoot=new Group(),floor=new Mesh(new BoxGeometry());
floor.name='plain-hearth';
home.add(floor);tableRoot.add(home);
const source=faces.source;
faces.source=files.faces.scene;
try {
  await hearthShot(tableRoot,home,files,seats,async()=>{});
} finally {faces.source=source;}
remember(tableRoot);
const {roof,dissolve}=morning(root3,files);
const rig={camera:new PerspectiveCamera(35,1,.01,740),shot:{at:new Vector3(),to:new Vector3()}};
function pose(aspect,t){
  const {shot,camera}=rig;
  camera.aspect=aspect; frameMorning(rig,t); dissolve(t,aspect);
  camera.position.copy(shot.at); camera.lookAt(shot.to);camera.fov=shot.lens;
  camera.updateProjectionMatrix(); camera.updateMatrixWorld(true);root3.updateMatrixWorld(true);
  return new Frustum().setFromProjectionMatrix(new Matrix4().multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
}
const named=n=>roof.getObjectByName(n);

test('summitView dawn has one fitted skin and preserves the seated contacts and source skin', () => {
  const bytes = Buffer.from(held, 'base64');
  assert.equal(bytes.length, 1367 * 12);
  assert.equal(digest(bytes), patchSHA);
  pose(1280 / 720, 1);
  const actor = named('Summit keeper'), surface = supports(actor);
  const geometry = surface.skin.geometry;
  const original = files.keeper.scene.getObjectByName('KeeperBody').geometry;
  const evening = tableRoot.getObjectByName('At table keeper').getObjectByName('KeeperBody');
  for (const other of [original, evening.geometry]) {
    assert.ok(geometry !== other && geometry.attributes.skinIndex !== other.attributes.skinIndex, 'shared skin indices');
    assert.equal(other.attributes.skinWeight.array.BYTES_PER_ELEMENT, 1);
  }
  const { skinWeight, skinIndex } = geometry.attributes;
  assert.equal(skinWeight.array.BYTES_PER_ELEMENT, 2);
  for (let at = 0; at < bytes.length; at += 12) {
    const i = bytes.readUInt16LE(at);
    let left = 65535;
    for (let j = 0; j < 4; j++) {
      const units = j === 3 ? left : bytes.readUInt16LE(at + 6 + 2 * j);
      assert.equal(skinIndex.getComponent(i, j), bytes[at + 2 + j]);
      assert.equal(skinWeight.array[4 * i + j], units);
      left -= units;
    }
  }
  const mm = v => v.toArray().map(x => Math.round(x * 10000) / 10);
  const low = key => mm(surface.low(key).applyMatrix4(actor.matrix));
  assert.deepEqual(low('seat'), [-1095.6, -4.6, -5199]);
  assert.deepEqual(low('LeftFoot'), [-1033.2, 1.2, -6266.8]);
  assert.deepEqual(low('RightFoot'), [-316.4, 1.3, -6083.3]);
  const boy = named('Summit hero');
  assert.ok(Math.abs(supports(boy).low('RightHand').applyMatrix4(boy.matrix).y) < .015, 'unbraced hand');
  let lowest = Infinity;
  surface.refresh();
  for (let i = 0; i < skinWeight.count; i++) {
    lowest = Math.min(lowest, surface.position(i).applyMatrix4(actor.matrix).y);
  }
  assert.ok(lowest >= -.015, 'garment below slab ' + lowest);
});

test('backlight is private and appears once per standard material, including shared scarf wool',()=>{
  assert.ok(tableRoot.getObjectByName('At table hero') && tableRoot.getObjectByName('At table keeper'),'missing dinner');
  const used=new Set(),mantles=new Set();
  const scarf=named('Summit hero').children.filter(o=>o.isMesh);
  assert.ok(scarf.length===2 && scarf[0].material===scarf[1].material,'shared scarf fixture');
  for(const name of ['keeper','hero','lantern','orrin']){
    let count=0;
    named('Summit '+name).traverse(o=>{
      const m=o.material;
      if(!o.isMesh || !m.isMeshStandardMaterial)return;
      count++;
      assert.ok(!sources.has(m),name+' shares material with source or supper');
      if(used.has(m))return;
      used.add(m);
      const key=m.customProgramCacheKey();
      assert.equal(key.split('-first-sun').length,2,name+' cache key');
      for(let draw=0;draw<2;draw++){
        const {vertexShader,fragmentShader}=ShaderLib.standard;
        const shader={vertexShader,fragmentShader,uniforms:{}};
        m.onBeforeCompile(shader);
        for(const token of ['vec3 west=', 'float edge=', 'float lit=', 'vec3 scatter=', '#include <opaque_fragment>'])
          assert.equal(shader.fragmentShader.split(token).length,2,name+' '+token);
        if(name==='hero' && o.name!=='Cape' && o.geometry.attributes._mantle){
          mantles.add(m);
          assert.ok(shader.uniforms.bare?.value===true && shader.vertexShader.includes('collar = _mantle;') &&
            shader.fragmentShader.includes('uniform bool bare;'),'wrapOf hook was lost');
        }
      }
    });
    assert.ok(count>0,name+' had no standard material');
  }
  assert.ok(mantles.size>0,'no Tavi body tested');
  for(const [m,[before,key]] of sources)
    assert.ok(m.onBeforeCompile===before && m.customProgramCacheKey===key,'changed source or supper material');
});

const bay=named('Four fires at dawn');

// Compare the projected surfaces, not the weapon origin or the actor's joints.
function posed(group, suffix) {
  const { skin } = supports(group);
  const { skinIndex, skinWeight } = skin.geometry.attributes;
  const points = [];
  for (let i = 0; i < skinWeight.count; i++) {
    let weight = 0;
    for (let j = 0; j < 4; j++) {
      const bone = skin.skeleton.bones[skinIndex.getComponent(i, j)];
      if (bone.name.endsWith(suffix)) weight += skinWeight.getComponent(i, j);
    }
    if (weight >= .5) points.push(skin.getVertexPosition(i, new Vector3()).applyMatrix4(skin.matrixWorld));
  }
  assert.ok(points.length, suffix);
  return points;
}

function pieces(group, colours, near = () => true) {
  const points = [], colour = new Color(), matrix = new Matrix4();
  for (const mesh of group.children) {
    if (!mesh.isInstancedMesh || !mesh.instanceColor) continue;
    for (let i = 0; i < mesh.count; i++) {
      mesh.getColorAt(i, colour);
      mesh.getMatrixAt(i, matrix);
      if (!colours.includes(colour.getHex()) || !near(matrix.elements[14])) continue;
      const attr = mesh.geometry.attributes.position;
      for (let j = 0; j < attr.count; j++)
        points.push(new Vector3().fromBufferAttribute(attr, j).applyMatrix4(matrix).applyMatrix4(mesh.matrixWorld));
    }
  }
  assert.ok(points.length, 'missing batch');
  return points;
}

test('summitView sword, hand and first bowl stay separate in the dawn cut', () => {
  const point = new Vector3();
  // Last two prints in the single shadow batch are the blade and crossguard.
  const prints = named('Tread shadows').geometry.attributes.position;
  for (const [offset, x, z] of [[120, .43, -4.823], [60, .385, -4.776]]) {
    point.fromBufferAttribute(prints, prints.count - offset);
    assert.ok(point.distanceTo(new Vector3(x + bladeShift.x, .006, z + bladeShift.z)) < 1e-5, 'detached weapon shadow');
  }
  const box = points => {
    const bounds = new Box3();
    for (const p of points) bounds.expandByPoint(point.copy(p).project(rig.camera));
    return bounds;
  };
  for (const aspect of [390 / 844, 1, 1280 / 720]) {
    pose(aspect, 0);
    const hand = posed(named('Summit hero'), 'RightHand');
    const sword = pieces(roof, [0xeaa246, 0x713e27, 0xffbb47, 0xf4e3cc, 0x796c88]);
    const guard = pieces(roof, [0xffbb47]);
    assert.ok(Math.abs(Math.min(...guard.map(p => p.y)) - roof.position.y) < .004, 'floating guard');
    if (aspect > 1) {
      const head = box(posed(named('Summit keeper'), 'Head'));
      const coals = [[0xff9e51, 1.45], [0xffb642, 1.8], [0xffda72, 1.8]]
        .map(([hex, gain]) => new Color(hex).multiplyScalar(gain).getHex());
      const bowl = box(pieces(named('Morning sanctuary'), coals, z => z > -16));
      assert.ok(bowl.max.x < head.min.x, 'near fire overlaps hair');
    }
    for (let tick = 0; tick <= 66; tick++) {
      const t = tick / 66;
      pose(aspect, t * t * (3 - 2 * t));
      assert.ok(box(hand).min.y > box(sword).max.y, 'blade touches hand at ' + tick);
    }
  }
});
test('summitView dawn stair lamps stand entirely on exposed stone', () => {
  const steps = [], feet = [], glass = [], caps = [];
  const amber = new Color(0xffad58).multiplyScalar(1.12).getHex();
  const lamps = new Map([[0x694e60, feet], [amber, glass], [0x784659, caps]]);
  const tread = new Vector3(2.07, .14, .46);
  for (const mesh of named('Morning sanctuary').children) {
    const positions = mesh.geometry.attributes.position;
    for (let i = 0; i < mesh.count; i++) {
      const matrix = new Matrix4(), colour = new Color();
      mesh.getMatrixAt(i, matrix);
      mesh.getColorAt(i, colour);
      const size = new Vector3().setFromMatrixScale(matrix);
      if (mesh.geometry.type === 'BoxGeometry' && size.distanceTo(tread) < 1e-5)
        steps.push(matrix.invert());
      lamps.get(colour.getHex())?.push({ matrix, positions });
    }
  }
  assert.deepEqual([steps.length, feet.length, glass.length, caps.length], [32, 8, 8, 8]);
  for (let i = 0; i < feet.length; i++) {
    const step = steps[4 * i], next = steps[4 * i + 1];
    let top = 1; // A tread is the unit box in its own frame.
    for (const { matrix, positions } of [feet[i], glass[i], caps[i]]) {
      const center = new Vector3().setFromMatrixPosition(matrix).applyMatrix4(step);
      assert.ok(Math.abs(center.x * tread.x - 1.63) < 1e-5 && Math.abs(center.z * tread.z - .18) < 1e-5,
        'off-axis lamp ' + i);
      const bounds = new Box3();
      for (let j = 0; j < positions.count; j++) {
        const p = new Vector3().fromBufferAttribute(positions, j).applyMatrix4(matrix);
        assert.ok(p.clone().applyMatrix4(next).z > 1, 'intersects riser ' + i);
        bounds.expandByPoint(p.applyMatrix4(step));
      }
      assert.ok(bounds.min.x > -1 && bounds.max.x < 1 && bounds.min.z > -1 && bounds.max.z < 1,
        'overhang on step ' + 4 * i);
      assert.ok(Math.abs(bounds.min.y - top) < 1e-5, 'detached lamp part ' + i);
      top = bounds.max.y;
    }
  }
});

test('only the bay is clipped to its own sea plane, one cut per fragment',()=>{
  const {vertexShader,fragmentShader}=ShaderLib.basic;
  const mat=bay.children.find(o=>o.isInstancedMesh).material;
  const shader={vertexShader,fragmentShader,uniforms:{}};
  mat.onBeforeCompile(shader);
  assert.ok(shader.vertexShader.includes('dryHeight=(instanceMatrix*vec4(transformed,1.)).y;'));
  assert.equal(shader.fragmentShader.split('if(dryHeight<0.)discard;').length,2);
  assert.ok(bay.children.filter(o=>o.isInstancedMesh).every(o=>o.material===mat));
  assert.ok(named('Morning sanctuary').children.every(o=>o.material!==mat));
});
function skyline(){
  const names=[];
  root3.traverse(o=>{if(o.name==='Morning sanctuary'||o.name==='Summit ridge')names.push(o.name);});
  assert.deepEqual(names,['Morning sanctuary']);
}

test('summitView dawn turns on either shot without shifting the bay during the answer', () => {
  const sanctuary = named('Morning sanctuary');
  const sky = named('Daybreak sky and water').material.uniforms.bearing;
  const seen = new Map();
  for (const aspect of [390/844, 1280/720, 1, 390/844, 1280/720]) {
    for (const t of [0, .5, 1]) {
      pose(aspect, t);
      const transform = [...bay.matrixWorld.elements, ...sanctuary.matrixWorld.elements, sky.value];
      if (!seen.has(aspect)) seen.set(aspect, transform);
      assert.deepEqual(transform, seen.get(aspect));
      assert.equal(named('Summit orrin').visible, t < 1);
      assert.equal(named('Orrin contact').visible, t < 1);
      assert.equal(named('Summit sparks').visible, t > 0 && t < 1);
      skyline();
    }
  }
});

const tiles=named('Summit landing tiles');
const batches=[];
roof.traverse(m=>{if(m.isInstancedMesh && m.name!=='Summit sparks')batches.push(m);});
const sphere=s=>[...s.center.toArray(),s.radius];
const matrix=new Matrix4();

test('one warm instance vs. entire landing, including every static dawn batch',async()=>{
  pose(1280/720,0);
  assert.equal(tiles.count,210);
  const full=batches.map(m=>{
    assert.ok(m.boundingSphere,'missing full bounds '+m.name);
    const initial=sphere(m.boundingSphere);
    const ball=new Sphere();
    for(let i=0;i<m.count;i++){
      m.getMatrixAt(i,matrix);
      ball.copy(m.geometry.boundingSphere).applyMatrix4(matrix);
      assert.ok(ball.center.distanceTo(m.boundingSphere.center)+ball.radius<=m.boundingSphere.radius+1e-5,
        'missing instance '+i+' of '+m.name);
    }
    return {name:m.name,count:m.count,initial};
  });
  // Same 210 transforms, deliberately lazy bounds. Use real drawBatch.
  // Mimic just the sortObjects branch of WebGLRenderer in the CPU probe.
  const f=tiles.clone();
  f.boundingSphere=null;
  roof.add(f);
  const group=[f,...batches];
  let sorted=0;
  const renderer={
    shadowMap:{},getRenderTarget:()=>null,getActiveCubeFace:()=>0,getActiveMipmapLevel:()=>0,
    setRenderTarget(){},compile:()=>new Set(),initTexture(){},
    render(){
      for(const m of group){
        assert.ok(m.count===1&&!m.frustumCulled,'warm batch contract');
        if(m.boundingSphere===null)m.computeBoundingSphere();
        sorted++;
      }
    }
  };
  makeWarmUp({renderer,scene:root3,eye:rig.camera,target:()=>null}).now(group,{live:true});
  assert.equal(sorted,group.length);
  assert.equal(f.count,210);
  for(const [i,m] of batches.entries()){
    assert.equal(m.count,full[i].count);
    assert.deepEqual(sphere(m.boundingSphere),full[i].initial);
  }
  let missed = false;
  for(const [width,height] of [[1280,720],[390,844],[844,844]])for(const t of [0,.25,.5,.75,1]){
    const view=pose(width/height,t);
    if (!view.intersectsObject(f)) missed = true;
    assert.ok(view.intersectsObject(tiles), 'missed real landing');
  }
  roof.remove(f);
  assert.ok(missed, 'lazy cull not reproduced');
});

test('slab contact, bevels and closed joints in both axes',()=>{
  pose(1280/720,1);
  assert.equal(tiles.geometry.attributes.position.count,54);
  const ray=new Raycaster(),down=new Vector3(0,-1,0);
  function hit(x,z,i,edge){
    ray.set(new Vector3(x,.08,z).applyMatrix4(roof.matrixWorld),down);
    const h=ray.intersectObject(tiles,false)[0];
    assert.ok(h && h.instanceId===i,'exposed bed or wrong slab '+[x,z,i,h?.instanceId]);
    const y=h.point.y-roof.position.y;
    assert.ok(edge?Math.abs(y+.01486)<.0001:Math.abs(y)<1e-5,'broken lip '+y);
  }
  // 1 mm inside either side of each joint and 20 mm inside on top.
  const centers=[];
  for(let row=0;row<14;row++)for(let column=0;column<15;column++){
    const i=row*15+column;
    tiles.getMatrixAt(i,matrix);
    const {x,z}=new Vector3().setFromMatrixPosition(matrix);
    centers.push({x,z});
    if(column)assert.ok(Math.abs(x-centers[i-1].x-1.89)<.00001,'gap along row '+i);
    if(row)assert.ok(Math.abs(z-centers[i-15].z-1)<.00001,'gap across rows '+i);
    for(const s of [-1,1]){
      hit(x+s*.944,z,i,true);hit(x+s*.925,z,i,false);
      hit(x,z+s*.499,i,true);hit(x,z+s*.48,i,false);
    }
  }
});

test('ready, late, failed, disposed in flight: road never owns the skyline',async t=>{
  const flush=()=>new Promise(resolve=>setImmediate(resolve));
  let gate, unavailable, errors=0;
  t.mock.method(GLTFLoader.prototype,'loadAsync',async url=>{
    if(unavailable)throw Error('missing optional '+url);
    if(gate)await gate.promise;
    return files[url.slice(2,-4)];
  });
  t.mock.method(console,'error',(...args)=>{
    if(String(args[1]).includes('missing optional'))errors++;else throw Error(String(args[0]));
  });
  for(const mode of ['ready','late','failed','cancel']){
    const parent=new Group(),plain=new Group(), dropped=[];
    root3.add(parent);
    const stream=stoneStream(parent,plain,o=>dropped.push(o));
    gate=['late','cancel'].includes(mode)?Promise.withResolvers():null;
    unavailable=mode==='failed';
    stream.update({level:'summit',stepName:'dawn'},Infinity,0);
    await flush();
    assert.equal(parent.children.length,mode==='ready'?1:0,mode);
    skyline();
    if(mode==='cancel')stream.dispose();
    if(gate){gate.resolve();await flush();}
    if(!unavailable&&mode!=='cancel')assert.equal(parent.children.length,1);
    skyline();
    if(mode!=='cancel')stream.dispose();
    if(mode==='cancel')assert.equal(dropped.length,1);
    assert.equal(parent.children.length,0);
    parent.removeFromParent();
  }
  assert.equal(errors,1);
});
