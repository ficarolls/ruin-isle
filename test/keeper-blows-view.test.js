// The Keeper's blows on screen, without a browser: the living fire wound round his sword and its going out with the
// power of fire, the gold gathering into a weapon that comes into the hand, and the hammer's head sunk into the stone.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { createRun, step } from '../src/sim.js';
import { makeHero } from '../src/view/hero.js';

/** A model file without its pictures: Node has nothing to decode them with. */
async function load(name) {
  const file = await readFile(new URL(`../public/${name}.glb`, import.meta.url)), size = file.readUInt32LE(12);
  const gltf = JSON.parse(file.toString('utf8', 20, 20 + size));
  delete gltf.images; delete gltf.textures; delete gltf.samplers;
  gltf.materials = gltf.materials?.map(({ name: n, pbrMetallicRoughness, emissiveFactor }) => ({ name: n, emissiveFactor,
    pbrMetallicRoughness: { baseColorFactor: pbrMetallicRoughness?.baseColorFactor } }));
  let text = JSON.stringify(gltf);
  text += ' '.repeat((4 - Buffer.byteLength(text) % 4) % 4);
  const json = Buffer.from(text), rest = file.subarray(20 + size), head = Buffer.alloc(20);
  head.writeUInt32LE(0x46546C67, 0); head.writeUInt32LE(2, 4); head.writeUInt32LE(20 + json.length + rest.length, 8);
  head.writeUInt32LE(json.length, 12); head.writeUInt32LE(0x4E4F534A, 16);
  const all = Buffer.concat([head, json, rest]);
  return new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(all.buffer.slice(all.byteOffset, all.byteOffset + all.length), '');
}

const file = await load('keeper');
const effects = { kindled: 0, puff() {}, sparks() {}, gather() {}, kindle(x, y, z, n) { this.kindled += n; } };
let floor = 0;
const keeper = await makeHero(file, null, () => floor, async () => {}, effects);
const flame = file.scene.getObjectByName('Keeper flame');
const look = (run, dt = 1 / 60) => { floor = run.hero.y; keeper.update(run, run.hero.x, run.hero.y, run.hero.z, dt, dt, 1); };

test('the sword burns with its fire wound round the whole blade, from the guard to past the tip', () => {
  const run = createRun({ seed: 7, level: 'vigil', step: 'horde' });
  look(run, 0);
  assert.ok(flame, 'the Keeper has his own flame');
  assert.equal(flame.visible, true);
  // The flame lies along the blade: the tip is far from the hand (the blade is no stub along the wrong axis).
  const tip = keeper.tip(new THREE.Vector3()), hand = file.scene.getObjectByName('KeeperSword').getWorldPosition(new THREE.Vector3());
  assert.ok(tip.distanceTo(hand) > .6, `the tip is ${tip.distanceTo(hand).toFixed(2)} m from the grip`);
  flame.geometry.computeBoundingBox();
  assert.ok(flame.material.uniforms.uLength.value > .3 && flame.material.uniforms.uWidth.value >= .14, 'a fire broad enough to read from the high eye');
});

test('without the power of fire the blade is steel and the flame is out', () => {
  const run = createRun({ seed: 7, level: 'vigil', step: 'horde' });
  run.story.powers.fire = false;
  look(run, 0);
  assert.equal(flame.visible, false);
  assert.equal(keeper.glow.steel, true);
  const spent = createRun({ seed: 7, level: 'vigil', step: 'fall' });
  look(spent, 0);
  assert.equal(flame.visible, false, 'at the fall every power is gone');
});

test('a weapon that comes into the hand gathers gold into it, and the hammer sinks a hand into the stone', () => {
  const run = createRun({ seed: 7, level: 'vigil', step: 'horde' });
  for (const e of run.enemies) e.hp = 1e6;
  look(run, 0);
  const hammer = file.scene.getObjectByName('KeeperHammer'), head = hammer.children.find(o => o.isMesh);
  head.geometry.computeBoundingBox();
  const lowest = () => {
    // The lowest point of the hammer's head in the world: every point of the hammer past where its glow begins.
    const p = head.geometry.attributes.position, g = head.geometry.attributes.aGlow, v = new THREE.Vector3();
    const glowing = [];
    for (let i = 0; i < p.count; i++) if (g.getX(i) > .5) glowing.push(i);
    const start = Math.min(...glowing.map(i => -p.getZ(i))), along = i => -p.getZ(i);  // the model's hammer points down -Z
    let low = Infinity;
    for (let i = 0; i < p.count; i++) if (along(i) >= start - .01) low = Math.min(low, head.localToWorld(v.fromBufferAttribute(p, i)).y);
    return low;
  };
  let deepest = Infinity, smashed = false;
  for (let i = 0; i < 400 && !smashed; i++) {
    // The player takes the hammer (keeper-weapons), then taps.
    step(run, i === 0 ? { weapon: 'hammer' } : { strike: i % 6 === 0 });
    look(run);
    const h = run.hero;
    if (h.state === 'strike' && h.move?.name === 'smash' && h.strikePhase === 'active') deepest = Math.min(deepest, lowest() - run.hero.y);
    if (deepest < Infinity && h.move?.name !== 'smash') smashed = true;
  }
  assert.ok(effects.kindled > 0, 'embers were drawn into the spear or hammer');
  assert.ok(deepest < Infinity, 'the chain reached the smash');
  assert.ok(deepest < -.06 && deepest > -.4, `the head went ${(-deepest).toFixed(2)} m into the stone`);
});
