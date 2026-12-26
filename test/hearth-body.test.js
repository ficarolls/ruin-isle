// The streamed Hearth's named meshes, one flat-colour atlas and budgets for the cottage and square.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

const file = await readFile(new URL('../public/hearth.glb', import.meta.url));
const gltf = JSON.parse(file.toString('utf8', 20, 20 + file.readUInt32LE(12)));
const house = ['House3', 'House3Glass'];
const square = ['Paving', 'MapMeadow', 'MapForest', 'MapCave', 'MapShore'];

function triangles(names) {
  return names.reduce((total, name) => {
    const node = gltf.nodes.find(n => n.name === name);
    assert.ok(node && Number.isInteger(node.mesh), `missing mesh node ${name}`);
    return total + gltf.meshes[node.mesh].primitives.reduce((count, p) => count + gltf.accessors[p.indices].count / 3, 0);
  }, 0);
}

test('hearth: cottage at most 4 000 triangles, paving with inlay 3 000, file under 1 MB', () => {
  const cottage = triangles(house), paving = triangles(square);
  console.log(`hearth.glb: ${(file.length / 1e3).toFixed(0)} KB, house ${cottage} triangles, paving ${paving}`);
  assert.ok(cottage <= 4000, `${cottage} house triangles`);
  assert.ok(paving <= 3000, `${paving} paving triangles`);
  assert.ok(file.length < 1e6, `${file.length} bytes`);
  assert.deepEqual(gltf.nodes.filter(n => Number.isInteger(n.mesh)).map(n => n.name).sort(), [...house, ...square].sort());
  assert.equal(gltf.materials.length, 1);
  assert.equal(gltf.textures.length, 1);
});
