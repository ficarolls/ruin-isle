// The streamed Hearth's named meshes, shared atlas, and walked surfaces.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { Box3, Group, Mesh, MeshLambertMaterial, Raycaster, Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { heightAt, world } from '../src/board.js';
import { FIRE_LIGHT, PLANK_BOARDS, SHELLS, TOWER_SHELL, out } from '../src/levels/isle/hearth/shell.js';
import { FIGURES, HOUSES, PAVING, SEATS, SQUARE, TREE } from '../src/levels/isle/hearth/village.js';
import { WAKES, staticBlocks } from '../src/view/stages/isle/hearth/blocks.js';
import { hearthView } from '../src/view/stages/isle/hearth/index.js';

const file = await readFile(new URL('../public/hearth.glb', import.meta.url));
const gltf = JSON.parse(file.toString('utf8', 20, 20 + file.readUInt32LE(12)));
const houses = HOUSES.map((_, i) => [`House${i}`, `House${i}Glass`]);
const square = ['Paving', 'MapMeadow', 'MapForest', 'MapCave', 'MapShore'];
const props = ['SquareProps', 'TreeCrown', 'Pennants', 'Look2', 'Look3', 'Look4'];
const villagers = FIGURES.map((_, i) => [`Villager${i}`, `Villager${i}Awake`]);

function triangles(names) {
  return names.reduce((total, name) => {
    const node = gltf.nodes.find(n => n.name === name);
    assert.ok(node && Number.isInteger(node.mesh), `missing mesh node ${name}`);
    return total + gltf.meshes[node.mesh].primitives.reduce((count, p) => count + gltf.accessors[p.indices].count / 3, 0);
  }, 0);
}

test('hearth: the village shares one atlas and fits the stream budget', () => {
  const counts = houses.map(names => {
    const count = triangles(names);
    assert.ok(count <= 3500, `${names[0]}: ${count} triangles`);
    return count;
  });
  const tower = triangles(['Tower']), paving = triangles(square), things = triangles(props);
  const people = villagers.reduce((sum, [stone, awake]) => {
    const count = triangles([stone]);
    assert.equal(triangles([awake]), count, awake);
    assert.ok(count <= 1800, `${stone}: ${count} triangles`);
    return sum + 2 * count;
  }, 0);
  const total = counts.reduce((sum, count) => sum + count, 0) + tower + paving + things + people;
  console.log(`hearth.glb: ${(file.length / 1e3).toFixed(0)} KB, ${total} triangles, biggest house ${Math.max(...counts)}, tower ${tower}, paving ${paving}, props ${things}, villagers ${people}`);
  assert.ok(tower <= 3000, `${tower} tower triangles`);
  assert.ok(paving <= 3300, `${paving} paving triangles`);
  assert.ok(things <= 14500, `${things} prop triangles`);
  assert.ok(total <= 60000, `${total} triangles`);
  assert.ok(file.length < 2.5e6, `${file.length} bytes`);
  assert.deepEqual(gltf.nodes.filter(n => Number.isInteger(n.mesh)).map(n => n.name).sort(),
    [...houses.flat(), 'Tower', ...square, ...props, ...villagers.flat()].sort());
  assert.equal(gltf.materials.length, 1);
  assert.equal(gltf.textures.length, 1);
});

const loadVillage = async () => {
  // Geometry-only check in Node. The atlas pixels are not needed for the rays.
  globalThis.self = globalThis;
  globalThis.createImageBitmap = async () => ({ width: 64, height: 64 });
  const bytes = file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength);
  return new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(bytes, '');
};

test('hearth: drawn plinths, steps, paving, seats and roof boards match walked heights', async () => {
  const { scene } = await loadVillage();
  const blocks = new Mesh(staticBlocks({ skip: { houses: true, tower: true, paving: true, props: true, people: true } }));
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
  for (const seat of SEATS) {
    for (const t of [0, Math.PI / 2, Math.PI, 3 * Math.PI / 2]) {
      support('SquareProps', { x: seat.x + .9 * seat.r * Math.cos(t), z: seat.z + .9 * seat.r * Math.sin(t) },
        PAVING.steps.at(-1).y + seat.h, .08, 'sitting stone');
    }
  }
  // Use the same walked points as check.py to catch trim or low eaves over the player's path.
  const groundPoints = fileURLToPath(new URL('../tools/ground-points.mjs', import.meta.url));
  const points = JSON.parse(execFileSync(process.execPath, [groundPoints, 'hearth'], { encoding: 'utf8' }));
  const bodies = [...buildings.map(({ name }) => name), ...props, ...villagers.map(([stone]) => stone)]
    .map(name => scene.getObjectByName(name));
  ray.far = 1.2;
  for (const [x, z, y] of points) {
    ray.ray.origin.set(x, y + 1.8, z);
    const [hit] = ray.intersectObjects(bodies, false);
    assert.ok(!hit, hit && `${hit.object.name} is ${(hit.point.y - y).toFixed(2)} m above walked ground at ${x},${z}`);
  }
});

test('hearth: the villagers stay grey stand-ins at every look and the square gains its look details', async () => {
  const hearth = await loadVillage();
  const stage = new Group();
  const full = await hearthView.load({ group: stage, toon: () => new MeshLambertMaterial() }, { hearth }, async () => {});
  const visible = name => full.group.getObjectByName(name).visible;
  for (const lit of [[], ['meadow'], ['meadow', 'shore'], ['meadow', 'shore', 'cave'], ['meadow', 'shore', 'cave', 'forest'], []]) {
    const look = lit.length;
    hearthView.update(full, { part: 'hearth', lit, story: { kindled: look > 0 } });
    assert.equal(full.looks.uLook.value, look);
    assert.equal(full.flame.visible, look > 0);
    if (look) assert.equal(full.flame.scale.x, .5 + 1.1 * (FIRE_LIGHT[look] / FIRE_LIGHT.at(-1)));
    for (const [i, [stone, awake]] of villagers.entries()) {
      // Stand-ins until isle-cast-2's rigged villagers come: stone at every look (GREY_STANDINS in the view).
      const awakeNow = false;
      assert.equal(visible(awake), awakeNow, awake);
      assert.equal(visible(stone), !awakeNow, stone);
    }
    for (const n of [2, 3, 4]) assert.equal(visible(`Look${n}`), look >= n);
  }
  for (const [stone, awake] of villagers) {
    const box = name => new Box3().setFromObject(full.group.getObjectByName(name));
    assert.ok(box(stone).min.distanceTo(box(awake).min) < .004 && box(stone).max.distanceTo(box(awake).max) < .004, stone);
  }
  hearthView.drop(full);
});

test('hearth: the eye stays out from under the wider book cottage roof', () => {
  const { pose, hl } = SHELLS[3].boards[0], a = -.98 * hl;
  const { x, z } = world(pose, a, 0), top = heightAt(pose, a, 0);
  assert.equal(hearthView.eyeBlock(x, top - .05, z), true);
  assert.equal(hearthView.eyeBlock(x, top + .31, z), false);
});

test('hearth: the eye stays out of the old tree crown', () => {
  assert.equal(hearthView.eyeBlock(TREE.x, 2 + TREE.crown.y0 + .5, TREE.z), true);
  assert.equal(hearthView.eyeBlock(TREE.x, 2 + TREE.crown.y1 + .5, TREE.z), false);
});
