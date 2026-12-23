// The isle's horizon (tools/far.py): few large forms, light, each vertex tinted by its role.
import assert from 'node:assert/strict';
import { readFile, stat } from 'node:fs/promises';
import test from 'node:test';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const file = await readFile(new URL('../public/far.glb', import.meta.url));
const gltf = await new GLTFLoader().parseAsync(file.buffer.slice(file.byteOffset, file.byteOffset + file.length), '');

test('far: tree and crown, mountain, temple, village and wrecks, tinted, at most 4 000 triangles and 150 KB', async () => {
  const bytes = (await stat(new URL('../public/far.glb', import.meta.url))).size;
  let triangles = 0;
  for (const name of ['Tree', 'TreeCrown', 'Mountain', 'Temple', 'Village', 'Wrecks']) {
    const mesh = gltf.scene.getObjectByName(name);
    assert.ok(mesh?.isMesh, name);
    assert.ok(mesh.geometry.attributes.color, `${name} has its tints`);
    triangles += (mesh.geometry.index?.count ?? mesh.geometry.attributes.position.count) / 3;
  }
  console.log(`far.glb: ${(bytes / 1e3).toFixed(0)} KB, ${triangles} triangles`);
  assert.ok(triangles <= 4000, `${triangles} triangles`);
  assert.ok(bytes <= 150e3, `${bytes} bytes`);
});
