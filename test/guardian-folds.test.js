// The guardian's broken stone never folds over itself: in his baked poses, what lies under the cape and the shin plates
// (the same skin, thinner: tools/guardian_body.py SHELL) bends as the whole skin does. Counted as neighbour triangles
// whose normals turn more than 100 degrees from each other: broken, no more such pairs than the unbroken body has.
import assert from 'node:assert/strict';
import test from 'node:test';
import { readFile } from 'node:fs/promises';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { createRun, step } from '../src/sim.js';
import { makeColossus } from '../src/view/colossus.js';

async function loadBody() {
  const file = await readFile(new URL('../public/guardian-body.glb', import.meta.url));
  return new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength), '');
}

// Which triangles the shader draws (src/view/colossus.js BREAK_HIDE) with the breaks in `broken` (codes 1-7).
const drawn = (code, broken) => code >= 16 ? false : code >= 8 ? broken.has(code - 8) : code === 0 || !broken.has(code);

function folds(mesh, broken) {
  const g = mesh.geometry, index = g.index.array, code = g.getAttribute('_break'), rest = g.attributes.position;
  const count = rest.count, at = new Float32Array(count * 3), v = new THREE.Vector3();
  for (let i = 0; i < count; i++) { mesh.getVertexPosition(i, v); v.toArray(at, i * 3); }
  // edges matched by their rest places (the mesh splits its vertices at sharp facets)
  const key = i => `${Math.round(rest.getX(i) * 2000)},${Math.round(rest.getY(i) * 2000)},${Math.round(rest.getZ(i) * 2000)}`;
  const keys = Array.from({ length: count }, (_, i) => key(i));
  const edges = new Map(), normals = [], codes = [];
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  for (let t = 0; t < index.length; t += 3) {
    if (!drawn(Math.round(code.getX(index[t])), broken)) continue;
    a.fromArray(at, index[t] * 3); b.fromArray(at, index[t + 1] * 3); c.fromArray(at, index[t + 2] * 3);
    const n = b.clone().sub(a).cross(c.clone().sub(a));
    if (n.lengthSq() < 1e-14) continue;
    const f = normals.push(n.normalize()) - 1;
    codes.push(Math.round(code.getX(index[t])));
    for (let j = 0; j < 3; j++) {
      const p = keys[index[t + j]], q = keys[index[t + (j + 1) % 3]];
      if (p === q) continue;
      const e = p < q ? p + '|' + q : q + '|' + p;
      if (!edges.has(e)) edges.set(e, []);
      edges.get(e).push(f);
    }
  }
  // all folded pairs, and those touching a break (its skin while whole, what lies under it once broken)
  let over = 0, near = 0;
  const touches = f => codes[f] > 0 && codes[f] < 16;
  for (const fs of edges.values()) if (fs.length === 2 && normals[fs[0]].dot(normals[fs[1]]) < Math.cos(100 * Math.PI / 180)) {
    over++;
    if (touches(fs[0]) || touches(fs[1])) near++;
  }
  return { over, near };
}

test('in stand, walk, smash, stamp, kneel and lying his broken stone folds over itself no more than the whole body', async () => {
  const source = await loadBody();
  const poses = [
    ['stand', { state: 'move', stateTick: 0, stateTicks: 0 }],
    ['walk', null],
    ['smash 45', { state: 'tell', move: 'smash', stateTick: 45, stateTicks: 70 }],
    ['stamp', { state: 'strike', move: 'stamp', stateTick: 5, stateTicks: 20 }],
    ['kneel', { state: 'kneel', stateTick: 120, stateTicks: 240 }],
    ['lying', { state: 'dead', stateTick: 20, stateTicks: 600 }]
  ];
  const report = [];
  for (const [name, pose] of poses) {
    const view = makeColossus(source), run = createRun({ level: 'vigil', step: 'colossus', seed: 7 }), e = run.enemies[0];
    Object.assign(e, { x: 0, z: 0, px: 0, pz: 0, fx: 0, fz: 1, rooted: false, state: 'move', stateTick: 0, stateTicks: 0, avoidUntil: Infinity });
    if (pose) Object.assign(e, pose);
    else {
      // a walk: the Keeper far off across the square, a second of his stride
      Object.assign(run.hero, { x: 0, z: 9, px: 0, pz: 9 });
      for (let i = 0; i < 70; i++) { step(run, {}); view.update(e, 1 / 60, e.stateTick, run); }
    }
    view.update(e, 1 / 60, e.stateTick, run);
    const mesh = view.group.getObjectByName('guardian_body');
    view.group.updateMatrixWorld(true);
    mesh.skeleton.update();
    const whole = folds(mesh, new Set()), broken = folds(mesh, new Set([1, 2, 4, 5]));
    report.push(`${name} ${whole.over}/${broken.over} (at the breaks ${whole.near}/${broken.near})`);
    assert.ok(broken.over <= whole.over, `${name}: ${broken.over} folded pairs broken, ${whole.over} whole`);
    assert.ok(broken.near <= whole.near, `${name}: at the breaks ${broken.near} folded pairs broken, ${whole.near} whole`);
  }
  console.log('folded neighbour pairs (whole/broken):', report.join(', '));
});
