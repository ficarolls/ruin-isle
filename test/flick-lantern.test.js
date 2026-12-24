// Tavi's lantern and Flick in it, as the game draws them (src/view/flick.js): three draws in all, no shadows, Flick
// 8.5 cm tall on his seat, the door on its hinge, a mood clip for every mood a line can have.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { MOOD_CLIPS, SIZES, makeLantern } from '../src/view/flick.js';
import { MOODS } from '../src/app/words.js';

/** A file without its picture: Node has nothing to decode one with (as cast-body.test.js). */
async function load(name) {
  const file = await readFile(new URL(`../public/${name}.glb`, import.meta.url)), size = file.readUInt32LE(12);
  const gltf = JSON.parse(file.toString('utf8', 20, 20 + size));
  delete gltf.images; delete gltf.textures; delete gltf.samplers;
  gltf.materials = gltf.materials.map(({ name: n, pbrMetallicRoughness: p }) => ({ name: n, pbrMetallicRoughness: { baseColorFactor: p?.baseColorFactor } }));
  let text = JSON.stringify(gltf);
  text += ' '.repeat((4 - Buffer.byteLength(text) % 4) % 4);
  const json = Buffer.from(text), rest = file.subarray(20 + size), head = Buffer.alloc(20);
  head.writeUInt32LE(0x46546C67, 0); head.writeUInt32LE(2, 4); head.writeUInt32LE(20 + json.length + rest.length, 8);
  head.writeUInt32LE(json.length, 12); head.writeUInt32LE(0x4E4F534A, 16);
  const all = Buffer.concat([head, json, rest]);
  return new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(all.buffer.slice(all.byteOffset, all.byteOffset + all.length), '');
}

const [lanternFile, flickFile] = await Promise.all([load('lantern'), load('flick')]);

test('the lantern with Flick is three draws, none casting a shadow', () => {
  const made = makeLantern(lanternFile, flickFile, { value: 1 });
  const meshes = [];
  made.group.traverse(o => { if (o.isMesh) meshes.push(o); });
  assert.equal(meshes.length, 3, meshes.map(m => m.name).join());
  assert.ok(meshes.every(m => !m.castShadow));
  assert.ok(meshes.every(m => !Array.isArray(m.material)), 'one material each: one draw each');
});

test('Flick sits 8.5 cm tall in his lantern, which is 28 cm, and hides until he is home', () => {
  const made = makeLantern(lanternFile, flickFile, { value: 1 });
  made.group.updateMatrixWorld(true);
  const spin = made.flick.children[0];
  assert.ok(Math.abs(spin.getWorldScale(new THREE.Vector3()).x - SIZES.seated) < 1e-6);
  const file = new THREE.Box3().setFromObject(lanternFile.scene), body = made.group.children[0];
  assert.ok(Math.abs((file.max.y - file.min.y) * SIZES.lantern - SIZES.lantern) < .03, `lantern ${((file.max.y - file.min.y) * SIZES.lantern).toFixed(3)} m`);
  assert.ok(Math.abs(body.position.y + file.max.y * SIZES.lantern) < 1e-6, 'it hangs by its top from the anchor');
  made.update(.016, { home: false });
  assert.equal(made.flick.visible, false);
  made.update(.016, { home: true, lit: .4 });
  assert.equal(made.flick.visible, true);
});

test('every mood of a line has its clip, and the door opens on its hinge', () => {
  const clips = flickFile.animations.map(c => c.name);
  for (const mood of MOODS) assert.ok(clips.includes(MOOD_CLIPS[mood]), `${mood} → ${MOOD_CLIPS[mood]}`);
  const made = makeLantern(lanternFile, flickFile, { value: 1 });
  const mesh = made.group.children[0];
  made.update(.016, { door: 1 });
  assert.ok(Math.abs(mesh.material.userData.uniforms.uDoor.value + 110 * Math.PI / 180) < 1e-9);
});
