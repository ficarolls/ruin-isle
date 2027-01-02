import test from 'node:test';
import assert from 'node:assert/strict';
import { Box3, Group, PerspectiveCamera, Raycaster, ShaderLib, Triangle, Vector3 } from 'three';
import '../src/levels/index.js';
import { pairFor, framePair, handover } from '../src/view/stages/summit/pair.js';
import { faces, makeFace } from '../src/view/face.js';
import { asset, digest } from '../tools/dawn-model.mjs';
import { resting } from '../src/view/stages/summit/cast.js';
import { supports } from '../src/view/stages/summit/dawn-pose.js';
import { applyHeldFit, applyLetFit } from '../src/view/stages/summit/dawn-skin.js';
import { kneeling } from '../src/view/stages/summit/let-weights.js';
import { patches } from '../src/view/stages/summit/kneel.js';
import { transfer } from '../src/view/stages/summit/transfer.js';

const wall = Object.freeze({ x: 11.96, y: 18, z: -64.44 });

function cameraFor(pair, aspect) {
  const camera = new PerspectiveCamera(40, aspect, .1, 1400);
  const shot = { at: new Vector3(), to: new Vector3() };
  framePair(pair, { camera, shot });
  camera.position.copy(shot.at);
  camera.lookAt(shot.to);
  camera.fov = shot.lens;
  camera.updateProjectionMatrix();
  camera.updateMatrixWorld(true);
  return camera;
}

test('roof cut keeps the wall victory and the spoken tail on the same clear slab', () => {
  const view = handover();
  for (const [stepName, n, age, cue] of [
    ['let', 0, 1, 'crownHold'], ['let', 4, 239, 'letDawn'],
    ['dawn', 4, 0, 'letDawn'], ['dawn', 4, 454, 'letCloak']
  ]) {
    const run = { stepName, hero: wall, story: { n, age, speech: 633 } };
    view.spoken(cue);
    const plan = view.frame(run);
    assert.ok(plan);
    const pair = pairFor(run, plan);
    assert.ok(Math.abs(pair.other.x) < 1e-6, 'keeper behind the rear wall');
    assert.ok(Math.abs(pair.other.z + 55.38) < 1e-6);
    assert.ok(pair.origin.x === 0 && pair.origin.z === -53 && pair.origin.y === 18);
    for (const aspect of [1280/720, 390/844]) {
      const camera = cameraFor(pair, aspect);
      assert.ok(Math.abs(camera.position.z + 54.19) < 1e-6 && camera.position.x > 10);
    }
    assert.ok(run.hero === wall);
  }
  view.spoken('dawnFunny');
  assert.ok(view.frame({ stepName: 'dawn', story: { n: 4, speech: 633, age: 617 } }) === null);
});

const files = {};
for (const name of ['hero', 'keeper', 'orrin', 'lantern', 'flick', 'faces']) files[name] = await asset(name);

function scene() {
  const root = new Group(), teacher = resting(files.keeper, 'keeper', { kneel: true });
  const stage = transfer(root, files, teacher);
  const get = name => root.getObjectByName(name);
  const run = { stepName: 'let', story: {}, buffer: {}, hero: wall };
  function draw(n, age, holdTicks = 0, cloth = 0, echo = -1) {
    run.stepName = n === 4 && age >= 240 ? 'dawn' : 'let';
    run.story = { n, age: age - (run.stepName === 'dawn' ? 240 : 0) };
    run.buffer.holdTicks = holdTicks;
    const plan = { age, cloth, echo, echoAge: 70 };
    const pair = pairFor(run, plan);
    assert.ok(pair.gifts === plan, 'shot and actors share one clock');
    stage.draw(run, pair);
    root.updateMatrixWorld(true);
    return pair;
  }
  return { teacher, get, draw, stage, run };
}

test('only the kneeling keeper receives the 36 rows, including after a second entry', () => {
  const bytes = Buffer.from(kneeling, 'base64');
  assert.equal(digest(bytes), 'e64f35ab582a74ef2794ce229b750f6fa67a7d9b93e44084902e8f16265c902b');
  const { teacher, get, draw, stage } = scene();
  const skin = teacher.getObjectByName('KeeperBody'), shared = skin.geometry;
  const before = digest(shared.attributes.skinWeight.array);
  assert.throws(() => applyHeldFit(skin, bytes), /unexpected/);
  assert.throws(() => applyLetFit(skin, bytes.subarray(12)), /unexpected/);
  const bad = Buffer.from(bytes);
  bad[2] = 255;
  assert.throws(() => applyLetFit(skin, bad), /slot/);
  assert.ok(skin.geometry === shared);
  let disposed = 0;
  for (let pass = 0; pass < 2; pass++) {
    draw(1, 0);
    const fitted = skin.geometry, { skinWeight, skinIndex } = fitted.attributes;
    assert.ok(fitted !== shared && skinWeight.array.buffer !== shared.attributes.skinWeight.array.buffer);
    assert.ok(skinIndex.array.buffer !== shared.attributes.skinIndex.array.buffer);
    fitted.addEventListener('dispose', () => disposed++);
    for (let offset = 0; offset < bytes.length; offset += 12) {
      const i = bytes.readUInt16LE(offset);
      let left = 65535;
      for (let k = 0; k < 4; k++) {
        assert.equal(skinIndex.getComponent(i, k), bytes[offset + 2 + k]);
        const units = k === 3 ? left : bytes.readUInt16LE(offset + 6 + 2*k);
        assert.equal(skinWeight.array[4*i+k], units);
        left -= units;
      }
    }
    const contact = patches(teacher);
    for (const part of ['front', 'rear', 'knee']) {
      const { low, anchor, count } = contact(part);
      const shadow = get('Ground ' + part).getWorldPosition(new Vector3());
      assert.ok(count >= 3 && Math.abs(low - 18.003) < .001, part);
      assert.ok(Math.hypot(anchor.x-shadow.x, anchor.z-shadow.z) < .001, part + ' shadow');
    }
    draw(4, 694, 0, 0);
    assert.ok(skin.geometry === fitted);
    stage.reset();
    assert.equal(disposed, pass + 1);
    assert.ok(skin.geometry === shared && files.keeper.scene.getObjectByName('KeeperBody').geometry === shared);
    assert.equal(digest(shared.attributes.skinWeight.array), before);
  }
});

// Measure the lowest point against the actual posed palm triangles.
function palmGap(boy, side, gift) {
  const p = new Vector3(), foot = new Vector3(0, Infinity, 0);
  gift.traverseVisible(o => {
    if (!o.isMesh) return;
    for (let i = 0; i < o.geometry.attributes.position.count; i++) {
      o.getVertexPosition(i, p).applyMatrix4(o.matrixWorld);
      if (p.y < foot.y) foot.copy(p);
    }
  });
  const { skin } = supports(boy);
  const { index, attributes: { skinIndex, skinWeight } } = skin.geometry;
  const hand = skin.skeleton.bones.map(b => b.name.includes(side + 'Hand'));
  const points = new Map();
  for (let i = 0; i < skinWeight.count; i++) {
    let sum = 0;
    for (let j = 0; j < 4; j++) if (hand[skinIndex.getComponent(i, j)]) sum += skinWeight.getComponent(i, j);
    if (sum >= .5) points.set(i, skin.getVertexPosition(i, new Vector3()).applyMatrix4(skin.matrixWorld));
  }
  const tri = new Triangle();
  let gap = Infinity;
  for (let i = 0; i < index.count; i += 3) {
    const a = points.get(index.getX(i)), b = points.get(index.getX(i+1)), c = points.get(index.getX(i+2));
    if (a && b && c) gap = Math.min(gap, tri.set(a,b,c).closestPointToPoint(foot,p).distanceTo(foot));
  }
  return gap;
}

test('each form leaves its own open palm once, with only a glint for a late line', () => {
  const { get, draw, stage, run } = scene();
  const gifts = ['Hammer', 'Dawn', 'Flame', 'Spear'];
  const homes = new Set();
  for (const [i, name] of gifts.entries()) {
    const gift = get('Offering ' + i), home = get('Home ' + i);
    draw(i, 60 + 240*i, 59);
    assert.ok(gift.visible && get('Summit shard').visible);
    const gap = palmGap(get('Summit hero'), i % 2 ? 'Left' : 'Right', gift);
    assert.ok(gap <= .003, name + ' gap ' + gap);
    const start = gift.position.clone();
    const age = i === 3 ? 0 : 61 + 240*i;
    run.story.age = age;
    stage.event({ type: 'say', line: 'let' + name }, run);
    draw(i+1, age);
    assert.ok(gift.visible && gift.position.distanceTo(start) < 1e-6);
    if (!i) {
      const crown = get('Summit crown');
      assert.ok(crown.position.x > .81 && crown.position.x < 2.09, 'first hold interrupted the crown');
    }
    draw(i+1, age+53);
    assert.ok(home.visible && gift.position.distanceTo(home.position) < .08);
    homes.add(home.position.toArray().join(','));
    draw(i+1, age+54, 0, 0, i);
    assert.ok(!gift.visible && home.visible);
    draw(i+1, age+100, 0, 0, i);
    assert.ok(!gift.visible && !home.visible && get('Memory ' + i).visible);
  }
  assert.equal(homes.size, 4);
  stage.reset();
  draw(2, 0);
  assert.ok(!get('Offering 1').visible && !get('Return sparks').visible);
  const crown = get('Summit crown');
  assert.ok(Math.abs(new Box3().setFromObject(crown,true).min.y - 18) < .001);
});

function fabric(material) {
  const shader = { ...ShaderLib.standard, uniforms: {} };
  material.onBeforeCompile(shader);
  assert.ok(shader.fragmentShader.includes('uniform float bare, uReturnLight;'));
  return shader.uniforms;
}

// Eye and mouth centres from the actual face meshes. The panel may pass
// across a face in projection, provided it stays behind it in depth.
function landmarks(actor, name) {
  const live = faces.live;
  try {
    faces.live = {};
    makeFace(files.faces.scene, actor.children[0], supports(actor).skin, name);
  } finally { faces.live = live; }
  actor.updateMatrixWorld(true);
  const face = actor.getObjectByName(name + ' face');
  const { _part, position } = face.geometry.attributes;
  const eyes = [], lips = [];
  for (let i = 0; i < position.count; i++) {
    const part = Math.round(_part.getX(i));
    if (part === 1 || part === 2) (part === 1 ? eyes : lips).push(
      new Vector3().fromBufferAttribute(position, i).applyMatrix4(face.matrixWorld));
  }
  const mean = points => points.reduce((sum, p) => sum.add(p), new Vector3()).divideScalar(points.length);
  const centre = mean(eyes), span = new Box3().setFromPoints(eyes).getSize(new Vector3());
  const axis = span.x > span.z ? 'x' : 'z';
  const halves = [eyes.filter(p => p[axis] < centre[axis]), eyes.filter(p => p[axis] >= centre[axis])];
  assert.ok(halves.every(a => a.length) && lips.length > 0);
  return [...halves.map(mean), mean(lips)];
}

test('a single mantle clears the faces, settles at 107 and precedes dust at 123', () => {
  const { get, draw, teacher } = scene();
  const cloth = get('Passing mantle'), pin = get('Gold clasp');
  const pos = cloth.geometry.attributes.position, hero = get('Summit hero');
  const boy = fabric(supports(hero).skin.material), keeper = fabric(teacher.getObjectByName('KeeperBody').material);
  const cameras = [1280/720, 390/844].map(aspect => cameraFor(draw(4, 694), aspect));
  const targets = [...landmarks(hero, 'tavi'), ...landmarks(teacher, 'keeper')];
  const ray = new Raycaster(), delta = new Vector3(), last = new Vector3();
  let previous, fastest = 0;
  const point = new Vector3();
  for (let t = 0; t <= 154; t++) {
    draw(4, 694+t, 0, t);
    assert.ok(cloth.visible && !hero.getObjectByName('Cape').visible && !teacher.getObjectByName('Cape').visible);
    assert.ok(pin.position.distanceTo(point.fromBufferAttribute(pos, 14)) < .0001);
    assert.equal(get('Crown dust').visible, t >= 123 && t < 154);
    assert.equal(get('Summit crown').visible, t < 154);
    assert.equal(get('Crown contact').visible, t < 154);
    if (t === 0 || t >= 107) {
      assert.equal(boy.bare.value, t ? 1 : 0);
      assert.equal(keeper.bare.value, t ? 0 : 1);
    }
    let stride = 0;
    for (let i = 0; i < pos.count; i++) {
      point.fromBufferAttribute(pos, i);
      assert.ok(point.y >= 0, 'hem');
      if (previous) stride = Math.max(stride, point.distanceTo(last.fromArray(previous, 3*i)));
    }
    fastest = Math.max(stride, fastest);
    if (t > 107) assert.equal(stride, 0);
    if (t === 107) assert.ok(stride > 0 && stride < .008);
    for (const camera of cameras) {
      for (const target of targets) {
        delta.subVectors(target, camera.position);
        ray.far = delta.length() - .002;
        ray.set(camera.position, delta.normalize());
        assert.ok(!ray.intersectObjects([cloth, pin], false).length, 'face at ' + t);
      }
      if (t < 68 || t > 90) continue;
      let left = Infinity, right = -Infinity;
      for (let i = 0; i < pos.count; i++) {
        point.fromBufferAttribute(pos, i).applyMatrix4(cloth.matrixWorld).project(camera);
        left = Math.min(left, point.x);
        right = Math.max(right, point.x);
      }
      assert.ok((right-left) * (camera.aspect < 1 ? 195 : 640) >= 19, 'narrow at ' + t);
    }
    previous = pos.array.slice();
    if (t === 83) {
      draw(4, 694+t, 0, t);
      assert.ok(pos.array.every((x,i) => x === previous[i]), 'pause changed the cloth');
    }
  }
  assert.ok(fastest < .105);
});
