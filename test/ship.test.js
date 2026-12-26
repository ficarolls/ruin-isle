import assert from 'node:assert/strict';
import { readFile, stat } from 'node:fs/promises';
import test from 'node:test';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';

// The wreck on the shore (tools/ship.py): one hull in two states, light, with the ends of its mast bridge.
/** The file without its picture: Node has nothing to decode one with (as test/cast-body.test.js). */
async function load() {
  const file = await readFile(new URL('../public/ship.glb', import.meta.url)), size = file.readUInt32LE(12);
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

test('ship: two states, each light enough, one material', async () => {
  assert.ok((await stat(new URL('../public/ship.glb', import.meta.url))).size <= 300e3);
  const gltf = await load();
  const meshes = {};
  gltf.scene.traverse(o => { if (o.isMesh) meshes[o.name] = o; });
  assert.deepEqual(Object.keys(meshes).sort(), ['ShipBroken', 'ShipWhole']);
  for (const m of Object.values(meshes)) {
    assert.ok(m.geometry.index.count / 3 <= 8000, `${m.name} has ${m.geometry.index.count / 3} triangles`);
    assert.equal(m.material.name, 'Ship');
  }
});

test('ship: 24-28 m long, on the ground, with its mast bridge and decks', async () => {
  const gltf = await load();
  const box = new THREE.Box3().setFromObject(gltf.scene.getObjectByName('ShipBroken'));
  assert.ok(box.max.x - box.min.x >= 24 && box.max.x - box.min.x <= 36);
  const { ship } = gltf.scene.userData;
  assert.ok(ship.long >= 24 && ship.long <= 28);
  for (const state of ['whole', 'broken']) {
    const [a, b] = ship[state].mast;
    assert.ok(Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) > 10, `${state}: the mast spans a gap`);
    assert.ok(Math.abs(b[1] - a[1]) < 1.5, `${state}: the mast lies nearly level, a bridge`);
  }
  assert.ok(ship.broken.decks.stern > 2 && ship.broken.decks.bow > 2);
});
