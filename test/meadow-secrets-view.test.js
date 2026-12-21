import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import * as THREE from 'three';
import { LEVELS } from '../src/levels/index.js';
import { STONES, TOWER, onSecretStone, walk } from '../src/levels/meadow/land.js';
import { surfaceAt } from '../src/view/stages/meadow/land.js';
import { makeSecrets, placeSecrets } from '../src/view/stages/meadow/secrets.js';

const meadow = LEVELS.meadow;

/** The parts of ruins.glb as plain meshes: positions and indices are all a ray needs. */
function glbParts() {
  const file = readFileSync(new URL('../public/ruins.glb', import.meta.url)), size = file.readUInt32LE(12);
  const json = JSON.parse(file.subarray(20, 20 + size).toString()), bin = file.subarray(20 + size + 8);
  const read = (index, comps) => {
    const acc = json.accessors[index], view = json.bufferViews[acc.bufferView], out = new Float32Array(acc.count * comps);
    const bytes = { 5121: 1, 5122: 2, 5123: 2, 5125: 4, 5126: 4 }[acc.componentType], start = (view.byteOffset ?? 0) + (acc.byteOffset ?? 0);
    for (let i = 0; i < acc.count; i++) for (let c = 0; c < comps; c++) {
      const at = start + i * (view.byteStride ?? comps * bytes) + c * bytes;
      const value = { 5121: () => bin.readUInt8(at), 5122: () => bin.readInt16LE(at), 5123: () => bin.readUInt16LE(at), 5125: () => bin.readUInt32LE(at), 5126: () => bin.readFloatLE(at) }[acc.componentType]();
      out[i * comps + c] = acc.normalized && acc.componentType === 5122 ? Math.max(value / 32767, -1) : value;
    }
    return out;
  };
  const parts = {};
  for (const node of json.nodes) {
    if (node.mesh === undefined) continue;
    const primitive = json.meshes[node.mesh].primitives[0], geometry = new THREE.BufferGeometry(), position = read(primitive.attributes.POSITION, 3);
    geometry.setAttribute('position', new THREE.BufferAttribute(position, 3));
    for (const name of ['normal', 'color']) geometry.setAttribute(name, new THREE.BufferAttribute(new Float32Array(position.length), 3));
    geometry.setIndex(new THREE.BufferAttribute(Uint32Array.from(read(primitive.indices, 1)), 1));
    const mesh = new THREE.Mesh(geometry);
    if (node.scale) mesh.scale.fromArray(node.scale);
    parts[node.name] = mesh;
  }
  return parts;
}

test('drawn stone is under every place the rules let the hero stand on the tower and the stones, and a fall there splashes only in live play', () => {
  const parts = glbParts(), group = new THREE.Group();
  const built = placeSecrets((name, material) => Object.assign(parts[name].clone(), { material }), group), { still } = built;
  group.updateMatrixWorld(true);
  // The chest base is the last piece of each set: a chest stands on the floor, it is not the floor.
  const stones = Object.values(still).flatMap(set => set.slice(0, -1)), ray = new THREE.Raycaster(), down = new THREE.Vector3(0, -1, 0), misses = [];
  const probe = (x, z) => {
    if (walk(x, z) > -.35 || meadow.hole(x, z)) return;
    const y = meadow.height(x, z);
    ray.set(new THREE.Vector3(x, y + .6, z), down);
    const hit = ray.intersectObjects(stones, false)[0];
    // Steps are flat and the way is a ramp: a foot may stand up to .4 m into or above a step.
    if (!hit || Math.abs(hit.point.y - y) > .4) misses.push([x.toFixed(1), z.toFixed(1), y.toFixed(2), hit?.point.y.toFixed(2)]);
  };
  for (let x = TOWER.x - 9; x <= TOWER.x + 5; x += .2) for (let z = TOWER.z - 5; z <= TOWER.z + 5; z += .2) {
    if (onSecretStone(x, z)) probe(x, z);       // the whole way beyond the meadow's own ground, and the top
  }
  // On the stones, all but the capitals' chamfered rim, which the hero's own width hides.
  for (const s of STONES) for (let x = s.x - s.r + .25; x <= s.x + s.r - .25; x += .2) for (let z = s.z - s.r + .25; z <= s.z + s.r - .25; z += .2) probe(x, z);
  assert.deepEqual(misses, []);
  // And what the feet hear and kick up there is stone, not the grass or sand of the land below.
  for (const s of STONES) assert.equal(surfaceAt(s.x, s.z), 'stone');
  for (const [x, z, what] of [[TOWER.x, TOWER.z, 'stone'], [TOWER.x + TOWER.ring, TOWER.z, 'stone'], [26.02, 56.81, 'stone'], [23.25, 59.5, 'grass'], [-12, 80, 'grass']]) {
    assert.equal(surfaceAt(x, z), what, `${x} ${z}`);      // the lowest step of the way too
  }
  // A fall into the sea splashes once the hero is low, on a live frame only: quality pictures and their reset keep it pending.
  const splashes = [], secrets = makeSecrets({ effects: { event: e => splashes.push(e) } }, built);
  const run = { story: { found: [] }, offerFrom: null, hero: { y: 4, state: 'fallen' } };
  secrets.reset(run, true);
  secrets.event({ type: 'fell', x: STONES[0].x + STONES[0].r + .4, z: STONES[0].z }, run);
  run.hero.y = 1;
  secrets.update({ ...run, hero: { y: 9, state: 'move' } }, { dt: 0, live: false });       // a quality picture of another run
  secrets.reset(run, false);
  assert.equal(splashes.length, 0);
  secrets.update(run, { dt: 1 / 60, live: true });
  assert.deepEqual(splashes.map(e => e.type), ['sea']);
});
