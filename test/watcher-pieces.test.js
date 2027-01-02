import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { readFile } from 'node:fs/promises';
import { makeModelFoe } from '../src/view/castfoes.js';

const FILE = new URL('../public/watcher.glb', import.meta.url);
/** The file without its picture: Node has nothing to decode one with. */
async function load() {
  const file = await readFile(FILE), size = file.readUInt32LE(12);
  const gltf = JSON.parse(file.toString('utf8', 20, 20 + size));
  delete gltf.images; delete gltf.textures; delete gltf.samplers;
  gltf.materials = gltf.materials.map(({ name }) => ({ name }));
  let text = JSON.stringify(gltf);
  text += ' '.repeat((4 - Buffer.byteLength(text) % 4) % 4);
  const json = Buffer.from(text), rest = file.subarray(20 + size), head = Buffer.alloc(20);
  head.writeUInt32LE(0x46546C67, 0); head.writeUInt32LE(2, 4); head.writeUInt32LE(20 + json.length + rest.length, 8);
  head.writeUInt32LE(json.length, 12); head.writeUInt32LE(0x4E4F534A, 16);
  const all = Buffer.concat([head, json, rest]);
  return new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(all.buffer.slice(all.byteOffset, all.byteOffset + all.length), '');
}

// The Watcher's pieces as the view keeps them (src/view/castfoes.js): only picture, from his state in the rules.
const gltf = await load();
const foe = () => {
  const f = makeModelFoe('watcher', gltf), scene = new THREE.Group();
  scene.add(f.group);
  return f;
};
const base = { guardian: true, guard: 'watcher', state: 'idle', stateTicks: 60, x: 0, z: 0, px: 0, pz: 0, y: 0, maxHp: 1560 };
// Each frame a tick of the world (t moves), unless `still`: the world's stop at a great moment.
const step = (f, e, n = 3, still = false) => { for (let i = 0; i < n; i++) f.update(e, 1 / 60, still ? 0 : i); };
const broken = f => f.uniforms.uBroken.value.toArray();

test('pieces: whole in his first part, two gone at each border, the right two', () => {
  const f = foe();
  step(f, { ...base, part: 0, hp: 1560 });
  assert.deepEqual(broken(f), [0, 0, 0, 0]);
  step(f, { ...base, part: 0, hp: 1040, state: 'shift' });
  assert.deepEqual(broken(f), [1, 0, 0, 1], 'the dome and the right shoulder at the first border');
  step(f, { ...base, part: 1, hp: 520, state: 'shift' });
  assert.deepEqual(broken(f), [1, 1, 1, 1], 'the left shoulder and the forearm at the second');
});

test('pieces: stones fly at a border and lie; a reload lies them at once; a retry brings him back whole', () => {
  const f = foe();
  step(f, { ...base, part: 0, hp: 1560 });
  step(f, { ...base, part: 0, hp: 1040, state: 'shift' }, 3);
  const stones = f.group.parent.getObjectByName('watcher-stones');
  assert.ok(stones && stones.count > 10, 'stones fly from what broke');
  step(f, { ...base, part: 1, hp: 1040 }, 400);
  assert.ok(stones.count > 10, 'and they still lie there later');
  f.reset();
  assert.deepEqual(broken(f), [0, 0, 0, 0]);
  const g = foe();
  step(g, { ...base, part: 2, hp: 400 }, 1);
  assert.deepEqual(broken(g), [1, 1, 1, 1], 'a reload in his last part shows all four gone');
  assert.ok(g.group.parent.getObjectByName('watcher-stones').count > 10, 'with their stones already on the floor');
});

test('pieces: only open blows leave wounds, a blow on his guard does not', () => {
  const f = foe();
  step(f, { ...base, part: 0, hp: 1560 });
  step(f, { ...base, part: 0, hp: 1500, state: 'tell' });
  assert.equal(f.uniforms.uWound.value, 0, 'a blow on his guard');
  step(f, { ...base, part: 0, hp: 1500, state: 'open' });
  step(f, { ...base, part: 0, hp: 1300, state: 'open' });
  assert.ok(f.uniforms.uWound.value > .1, 'an open blow');
});

test('pieces: a retry without a fresh picture still brings him back whole', () => {
  const f = foe();
  step(f, { ...base, part: 2, hp: 400 }, 2);
  step(f, { ...base, part: 0, hp: 1560 }, 2);
  assert.deepEqual(broken(f), [0, 0, 0, 0]);
  assert.equal(f.uniforms.uWound.value, 0);
});

test('pieces: the real border: the hit puts him in his shift with his old part, the world stops, then the pieces go', () => {
  const f = foe();
  step(f, { ...base, part: 0, hp: 1560 });
  // guardian.js: hurtGuardian sets 'shift' at the border; his part rises only when the shift ends.
  step(f, { ...base, part: 0, hp: 1040, state: 'shift' }, 6, true);
  assert.deepEqual(broken(f), [0, 0, 0, 0], 'whole through the stop');
  assert.ok(f.uniforms.uBlaze.value > .5, 'the cracks blaze in the stop');
  step(f, { ...base, part: 0, hp: 1040, state: 'shift' }, 2);
  assert.deepEqual(broken(f), [1, 0, 0, 1], 'gone when the world moves');
  step(f, { ...base, part: 1, hp: 1040, state: 'idle' }, 3);
  assert.deepEqual(broken(f), [1, 0, 0, 1], 'and not twice when his part rises');
  const g = foe();
  step(g, { ...base, part: 1, hp: 520, state: 'shift' }, 1);
  assert.deepEqual(broken(g), [1, 1, 1, 1], 'a reload in his second shift finds the second border passed');
});

test('pieces: the blow that ends a part counts as an open one', () => {
  const f = foe();
  step(f, { ...base, part: 0, hp: 1200, state: 'open' });
  step(f, { ...base, part: 0, hp: 1040, state: 'shift' }, 1, true);
  assert.ok(f.uniforms.uWound.value > (1560 - 1040) / 1560 - .01);
});

test('pieces: his tired stance never stops the clip that plays on top', () => {
  const f = foe();
  step(f, { ...base, part: 2, hp: 400, state: 'idle' }, 2);
  step(f, { ...base, part: 2, hp: 400, state: 'open', stateTicks: 30 }, 3);
  // The open pose plays Tired itself: the stance under it must not stop it.
  let moving = false;
  f.group.traverse(o => { if (o.isBone && o.quaternion.w < .9999) moving = true; });
  assert.ok(moving, 'he is posed, not left in his bind pose');
});

test('pieces: healed, the small stones go; the big ones and the dome lie on but where he walks', () => {
  const f = foe();
  step(f, { ...base, part: 2, hp: 400 }, 1);
  const stones = f.group.parent.getObjectByName('watcher-stones'), dome = f.group.parent.getObjectByName('WatcherDome');
  const all = stones.count;
  assert.ok(dome?.visible, 'the dome lies by him');
  // He wakes far from where he fought: nothing is in his way.
  step(f, { ...base, part: 2, hp: 0, state: 'awake', x: 40, z: 40, px: 40, pz: 40 }, 240);
  assert.ok(stones.count > 0 && stones.count < all, `the small ones went, the big ones stay (${stones.count} of ${all})`);
  assert.ok(dome.visible, 'the dome stays');
  // He walks across where they lie: those in his way crumble away before him.
  step(f, { ...base, part: 2, hp: 0, state: 'awake', x: 0, z: 0, px: 0, pz: 0 }, 60);
  const near = [];
  for (let i = 0; i < stones.count; i++) {
    const m = new THREE.Matrix4(); stones.getMatrixAt(i, m);
    const p = new THREE.Vector3().setFromMatrixPosition(m);
    if (Math.hypot(p.x, p.z) < 2.4) near.push(p);
  }
  assert.equal(near.length, 0, 'no big stone lies where he stands');
});

test('pieces: the dome rolls to the nearest resting place at the court wall, the same one and the same lie every time', () => {
  // Fought in the court's middle (0, -23); the court one walks on is a circle of 13 m (levels/meadow/land.js COURT).
  const fall = () => {
    const f = foe(), at = { ...base, x: 2, z: -21, px: 2, pz: -21 };
    step(f, { ...at, part: 0, hp: 1560 });
    step(f, { ...at, part: 0, hp: 1040, state: 'shift' }, 2);       // the first border: the dome falls
    for (let i = 0; i < 9 * 60; i++) f.update({ ...at, part: 1, hp: 1040 }, 1 / 60, i);
    return f.group.parent.getObjectByName('WatcherDome');
  };
  const one = fall(), two = fall();
  assert.ok(one.visible && one.scale.x > .01, 'the dome lies as the proof of his fight');
  const spots = [[10.1, -33.1], [-10.1, -33.1], [10.1, -12.9], [-10.1, -12.9]];
  const near = spots.map(([x, z]) => Math.hypot(one.position.x - x, one.position.z - z));
  assert.ok(Math.min(...near) < .02, `it lies on a resting place (${one.position.x.toFixed(2)}, ${one.position.z.toFixed(2)})`);
  const box = new THREE.Box3().setFromObject(one), half = Math.max(box.max.x - box.min.x, box.max.z - box.min.z) / 2;
  assert.ok(Math.hypot(one.position.x, one.position.z + 23) - half > 13, 'no part of it over the court one walks on');
  assert.ok(one.position.distanceTo(two.position) < 1e-6 && one.quaternion.angleTo(two.quaternion) < 1e-6, 'the same fall, the same place and lie');
});

test('pieces: seated, his head turns after Tavi once, not again on every still frame', () => {
  const f = foe(), head = f.group.getObjectByName('mixamorigHead');
  const seated = { ...base, part: 2, hp: 0, state: 'awake', deed: 'done', x: 0, z: 0, fx: 0, fz: 1 };
  const run = { hero: { x: 6, z: 4, y: 0 } };
  for (let i = 0; i < 120; i++) f.update(seated, 1 / 60, i, run);
  const turned = head.quaternion.clone();
  for (let i = 0; i < 30; i++) f.update(seated, 0, 119, run);       // the same frame drawn again: no time passes
  assert.ok(head.quaternion.angleTo(turned) < .01, `the head turned on by ${head.quaternion.angleTo(turned).toFixed(3)} rad on still frames`);
});

test('pieces: the seated statue after his fight (asleep, then at once healed) shows him broken, with no border', () => {
  const f = foe();
  step(f, { ...base, state: 'sleep', part: undefined, hp: undefined }, 1);
  step(f, { ...base, state: 'awake', deed: 'done', part: 2, hp: 0, maxHp: 1 }, 1);
  assert.deepEqual(broken(f), [1, 1, 1, 1], 'both borders passed: all four places gone at once');
  assert.equal(f.uniforms.uBlaze.value, 0, 'no blaze: no border is crossed here');
});

test('pieces: the settled statue (a reload, a return after his fight) is healed at once, with only big stones, and keeps its dome', () => {
  const f = foe();
  const seated = { ...base, state: 'awake', deed: 'done', settled: true, part: 2, hp: 0, maxHp: 1 };
  step(f, { ...base, state: 'sleep', part: undefined, hp: undefined }, 1);
  step(f, seated, 1);
  assert.equal(f.uniforms.uSick.value, 0, 'healed from the first frame: no cure played again');
  assert.equal(f.uniforms.uWound.value, 0, 'no wounds glow on him');
  const stones = f.group.parent.getObjectByName('watcher-stones'), dome = f.group.parent.getObjectByName('WatcherDome');
  assert.ok(stones.count > 0 && stones.count <= 6, `only the big stones lie there (${stones.count})`);
  for (let i = 0; i < 300; i++) f.update(seated, 1 / 60, i);
  assert.ok(dome.visible && dome.scale.x > .01, 'seated, he leaves his dome where it lies');
});

test('pieces: a second border while the first still waits lets the first go at once (dome and all)', () => {
  const f = foe();
  step(f, { ...base, part: 0, hp: 1560 });
  step(f, { ...base, part: 0, hp: 1040, state: 'shift' }, 2, true);    // the first border, the world still
  step(f, { ...base, part: 1, hp: 520, state: 'shift' }, 1, true);     // the second, before the world moved
  const dome = f.group.parent.getObjectByName('WatcherDome');
  assert.ok(dome?.visible, 'the dome of the first border fell');
  step(f, { ...base, part: 2, hp: 520 }, 3);
  assert.deepEqual(broken(f), [1, 1, 1, 1]);
});

test('pieces: a nod broken off ends, and a reset gives the head back to its pose', () => {
  const f = foe(), head = f.group.getObjectByName('mixamorigHead');
  const seated = { ...base, part: 2, hp: 0, state: 'awake', deed: 'done', x: 0, z: 0, fx: 0, fz: 1 };
  for (let i = 0; i < 90; i++) f.update(seated, 1 / 60, i, { hero: { x: 3, z: 3, y: 0 } });   // he stops near: the nod begins
  for (let i = 0; i < 5; i++) f.update(seated, 1 / 60, 90 + i, { hero: { x: 3 + i, z: 3, y: 0 } }); // he walks on
  const fresh = foe(), freshHead = fresh.group.getObjectByName('mixamorigHead');
  fresh.update({ ...base, state: 'sleep' }, 0, 0);
  f.reset();
  f.update({ ...base, state: 'sleep' }, 0, 0);
  assert.ok(head.quaternion.angleTo(freshHead.quaternion) < .01, `after a reset the head is ${head.quaternion.angleTo(freshHead.quaternion).toFixed(3)} rad off its pose`);
});
