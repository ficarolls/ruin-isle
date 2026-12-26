// The streamed Hearth's named meshes, shared atlas, and walked surfaces.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { Mesh, Raycaster, Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { heightAt, world } from '../src/board.js';
import { PLANK_BOARDS, SHELLS, TOWER_SHELL, out } from '../src/levels/isle/hearth/shell.js';
import { HOUSES, PAVING, SQUARE } from '../src/levels/isle/hearth/village.js';
import { staticBlocks } from '../src/view/stages/isle/hearth/blocks.js';
import { hearthView } from '../src/view/stages/isle/hearth/index.js';

const file = await readFile(new URL('../public/hearth.glb', import.meta.url));
const gltf = JSON.parse(file.toString('utf8', 20, 20 + file.readUInt32LE(12)));
const houses = HOUSES.map((_, i) => [`House${i}`, `House${i}Glass`]);
const square = ['Paving', 'MapMeadow', 'MapForest', 'MapCave', 'MapShore'];

function triangles(names) {
  return names.reduce((total, name) => {
    const node = gltf.nodes.find(n => n.name === name);
    assert.ok(node && Number.isInteger(node.mesh), `missing mesh node ${name}`);
    return total + gltf.meshes[node.mesh].primitives.reduce((count, p) => count + gltf.accessors[p.indices].count / 3, 0);
  }, 0);
}

test('hearth: every house and the tower share one atlas and fit the stream budget', () => {
  const counts = houses.map(names => {
    const count = triangles(names);
    assert.ok(count <= 3500, `${names[0]}: ${count} triangles`);
    return count;
  });
  const tower = triangles(['Tower']), paving = triangles(square);
  const total = counts.reduce((sum, count) => sum + count, 0) + tower + paving;
  console.log(`hearth.glb: ${(file.length / 1e3).toFixed(0)} KB, ${total} triangles, biggest house ${Math.max(...counts)}, tower ${tower}, paving ${paving}`);
  assert.ok(tower <= 3000, `${tower} tower triangles`);
  assert.ok(paving <= 3300, `${paving} paving triangles`);
  assert.ok(total <= 45000, `${total} triangles`);
  assert.ok(file.length < 2e6, `${file.length} bytes`);
  assert.deepEqual(gltf.nodes.filter(n => Number.isInteger(n.mesh)).map(n => n.name).sort(),
    [...houses.flat(), 'Tower', ...square].sort());
  assert.equal(gltf.materials.length, 1);
  assert.equal(gltf.textures.length, 1);
});

test('hearth: drawn plinths, steps, paving and roof boards match walked heights', async () => {
  // Geometry-only check in Node. The atlas pixels are not needed for the rays.
  globalThis.self = globalThis;
  globalThis.createImageBitmap = async () => ({ width: 64, height: 64 });
  const bytes = file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength);
  const { scene } = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(bytes, '');
  const blocks = new Mesh(staticBlocks({ skip: { houses: true, tower: true, paving: true, people: true } }));
  blocks.name = 'Remaining village blocks';
  scene.add(blocks);
  scene.updateMatrixWorld(true);
  const ray = new Raycaster(new Vector3(), new Vector3(0, -1, 0));
  function support(name, { x, z }, y, tolerance, surface = name) {
    ray.ray.origin.set(x, y + tolerance + .001, z);
    ray.far = 2 * tolerance + .002;
    const hits = ray.intersectObject(scene.getObjectByName(name), false);
    assert.ok(hits.length, `${surface}: no drawn surface within ${tolerance} m of ${y.toFixed(3)} at ${x.toFixed(2)},${z.toFixed(2)}`);
  }
  const buildings = SHELLS.map((shell, i) => ({ ...shell, frame: HOUSES[i], name: houses[i][0] }));
  buildings.push({ ...TOWER_SHELL, name: 'Tower' });
  for (const { name, frame, plinth, stairs, boards } of buildings) {
    for (const [i, rect] of [plinth, ...stairs].entries()) {
      if (!rect) continue;
      for (const u of [.03, .22, .5, .78, .97]) for (const v of [.03, .3, .6, .97]) {
        const point = out(frame, rect.a0 + (rect.a1 - rect.a0) * u, rect.f0 + (rect.f1 - rect.f0) * v);
        support(name, point, rect.top, .15, `${name} foundation ${i}`);
      }
    }
    for (const [i, { pose, hl, hw }] of boards.entries()) {
      for (const u of [-.97, -.8, -.5, 0, .5, .8, .97]) for (const v of [-.97, -.8, -.5, 0, .5, .8, .97]) {
        const a = u * hl, s = v * hw;
        support(name, world(pose, a, s), heightAt(pose, a, s), .10, `${name} board ${i}`);
      }
    }
  }
  for (const { pose, hl, hw, plank } of PLANK_BOARDS) {
    for (const u of [-.97, -.5, 0, .5, .97]) {
      support(blocks.name, world(pose, u * hl, .95 * hw), heightAt(pose, u * hl, .95 * hw), .10, `plank ${plank}`);
    }
  }
  for (const [r, y] of [[3.8, PAVING.steps[1].y], [7.73, PAVING.steps[1].y],
    [7.95, PAVING.steps[0].y], [8.6, PAVING.steps[0].y], [9.1, PAVING.y], [13.43, PAVING.y]]) {
    for (let i = 0; i < 24; i++) {
      const a = i * Math.PI / 12;
      support('Paving', { x: SQUARE.x + r * Math.cos(a), z: SQUARE.z + r * Math.sin(a) }, y, .15);
    }
  }
  // Use the same walked points as check.py to catch trim or low eaves over the player's path.
  const groundPoints = fileURLToPath(new URL('../tools/ground-points.mjs', import.meta.url));
  const points = JSON.parse(execFileSync(process.execPath, [groundPoints, 'hearth'], { encoding: 'utf8' }));
  const bodies = buildings.map(({ name }) => scene.getObjectByName(name));
  ray.far = 1.2;
  for (const [x, z, y] of points) {
    ray.ray.origin.set(x, y + 1.8, z);
    const [hit] = ray.intersectObjects(bodies, false);
    assert.ok(!hit, hit && `${hit.object.name} is ${(hit.point.y - y).toFixed(2)} m above walked ground at ${x},${z}`);
  }
});

test('hearth: the eye stays out from under the wider book cottage roof', () => {
  const { pose, hl } = SHELLS[3].boards[0], a = -.98 * hl;
  const { x, z } = world(pose, a, 0), top = heightAt(pose, a, 0);
  assert.equal(hearthView.eyeBlock(x, top - .05, z), true);
  assert.equal(hearthView.eyeBlock(x, top + .31, z), false);
});
