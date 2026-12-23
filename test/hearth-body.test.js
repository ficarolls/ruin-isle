// The sleeping Hearth's file (tools/hearth.py): light enough, one material, its breakable things by name.
import assert from 'node:assert/strict';
import { readFile, stat } from 'node:fs/promises';
import test from 'node:test';

const file = await readFile(new URL('../public/hearth.glb', import.meta.url)), size = file.readUInt32LE(12);
const gltf = JSON.parse(file.toString('utf8', 20, 20 + size));
const triangles = name => {
  const p = gltf.meshes.find(m => m.name === name).primitives[0];
  return gltf.accessors[p.indices].count / 3;
};

test('hearth: the village at most 30 000 triangles, its plain one 1 500, the file 700 KB, one material', async () => {
  const bytes = (await stat(new URL('../public/hearth.glb', import.meta.url))).size;
  console.log(`hearth.glb: ${(bytes / 1e3).toFixed(0)} KB, ${triangles('Hearth')} triangles, plain ${triangles('HearthPlain')}`);
  assert.ok(triangles('Hearth') <= 30000);
  assert.ok(triangles('HearthPlain') <= 1500);
  assert.ok(bytes <= 700e3, `${bytes} bytes`);
  assert.equal(gltf.materials.length, 1);
});

test('hearth: its things of wood and clay are their own meshes, named to break', () => {
  const names = gltf.meshes.map(m => m.name).filter(n => n.startsWith('breakable-'));
  for (const what of ['barrel', 'pot', 'woodpile', 'cart']) assert.ok(names.some(n => n.startsWith(`breakable-${what}-`)), what);
});
