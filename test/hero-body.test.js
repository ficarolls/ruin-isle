import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { createRun, step } from '../src/sim.js';
import { levelOf } from '../src/levels/index.js';
import { shared } from '../src/view/light.js';
import { makeHero } from '../src/view/hero.js';

/** The hero's file without its picture: Node has nothing to decode one with. */
async function heroFile() {
  const file = await readFile(new URL('../public/hero.glb', import.meta.url)), size = file.readUInt32LE(12);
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

async function stage() {
  const blade = new THREE.Mesh(new THREE.BoxGeometry(.1, 2, .1));
  blade.userData.origin = [0, 0, 0];
  const run = createRun({ level: 'meadow', step: 'puzzle' });   // the apprentice's model at his own gait
  const hero = await makeHero(await heroFile(), blade, (x, z) => levelOf(run).height(x, z), async () => {});
  let skin, hand;
  hero.group.traverse(o => { if (o.isSkinnedMesh) skin = o; else if (o.geometry === blade.geometry) hand = o.parent; });
  const { skinIndex, skinWeight } = skin.geometry.attributes, index = skin.geometry.index;
  const cape = skin.skeleton.bones.map(b => b.name.startsWith('Cape')), swings = [];
  for (let i = 0; i < skinIndex.count; i++) {
    let share = 0;
    for (let k = 0; k < 4; k++) if (cape[skinIndex.getComponent(i, k)]) share += skinWeight.getComponent(i, k);
    swings.push(share > .5);
  }
  const cloth = [], body = [], names = skin.skeleton.bones.map(b => b.name);
  const main = i => names[skinIndex.getComponent(i, [0, 1, 2, 3].reduce((a, b) => skinWeight.getComponent(i, b) > skinWeight.getComponent(i, a) ? b : a))];
  for (let t = 0; t < index.count; t += 3) {
    const face = [index.getX(t), index.getX(t + 1), index.getX(t + 2)];
    if (face.every(i => swings[i])) cloth.push(face);
    else if (/Head|Neck|Spine|Hips|Leg|Foot/.test(main(face[0]))) body.push(face);
  }
  const at = name => hero.bones[`mixamorig${name}`].getWorldPosition(new THREE.Vector3());
  const ray = new THREE.Ray(), hit = new THREE.Vector3();
  /** Where the skin is now; then: does the line from one point to another cross any of these faces? */
  const lines = () => {
    const places = new Map();
    const place = i => places.get(i) ?? places.set(i, skin.getVertexPosition(i, new THREE.Vector3()).applyMatrix4(skin.matrixWorld)).get(i);
    return (from, to, faces) => {
      ray.origin.copy(from);
      ray.direction.subVectors(to, from).normalize();
      const length = from.distanceTo(to);
      return faces.some(([a, b, c]) => ray.intersectTriangle(place(a), place(b), place(c), false, hit) && hit.distanceTo(from) < length);
    };
  };
  return {
    run, cloth,
    tick(input) {
      step(run, input);
      shared.uTime.value += 1 / 60;
      hero.update(run, run.hero.x, run.hero.y, run.hero.z, 1 / 60, 1 / 60, 1);
    },
    /** Which arms pass through the cape now: the middle line of each from under the sleeve to the wrist. */
    pierced() {
      const crosses = lines(), out = [];
      for (const side of ['Left', 'Right']) {
        const shoulder = at(`${side}Arm`), elbow = at(`${side}ForeArm`), wrist = at(`${side}Hand`);
        for (const [from, to] of [[shoulder.lerp(elbow, .45), elbow], [elbow, wrist]]) if (crosses(from, to, cloth)) out.push(side);
      }
      return out;
    },
    /** What the blade goes through now, from the guard to the tip: the hero, the ground. */
    cut() {
      const guard = hand.localToWorld(new THREE.Vector3(0, .22, 0)), tip = hero.tip(new THREE.Vector3()), out = [];
      if (lines()(guard, tip, body)) out.push('body');
      if (tip.y < levelOf(run).height(tip.x, tip.z)) out.push('ground');
      return out;
    }
  };
}

test('the arms never pass through the cape: standing, running, running fast and stopping', async () => {
  const s = await stage(), ahead = { x: 0, z: -1 };
  assert.ok(s.cloth.length > 1000, 'the cape swings on its own bones');
  const faults = [];
  for (const [name, ticks, input] of [['idle', 45, {}], ['run', 80, ahead], ['fast run', 80, { ...ahead, dash: true }], ['stop', 40, {}]]) {
    for (let i = 0; i < ticks; i++) {
      s.tick(input);
      if (i % 4 === 0) for (const side of s.pierced()) faults.push(`${name}, tick ${i}: ${side}`);
    }
  }
  assert.deepEqual(faults, []);
});

test('in the roll the blade meets neither the hero nor the ground, from a run and from standing', async () => {
  const s = await stage(), faults = [];
  for (const [name, input] of [['run', { x: 0, z: -1 }], ['stand', {}]]) {
    for (let i = 0; i < 60; i++) s.tick(i < 20 ? input : {});
    for (let i = 0; i < 20; i++) s.tick(input);
    for (let i = 0; i < 32; i++) {
      s.tick({ ...input, dash: i < 3 });
      if (!i) assert.equal(s.run.hero.state, 'dash');
      for (const what of s.cut()) faults.push(`${name}, tick ${i}: ${what}`);
    }
  }
  assert.deepEqual(faults, []);
});
