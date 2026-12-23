// The Fire Crag's file (tools/crag.py): light enough, and along the way what one sees is what one stands on.
import assert from 'node:assert/strict';
import { readFile, stat } from 'node:fs/promises';
import test from 'node:test';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { GAP, RAMPS, crag } from '../src/levels/isle/meadow/crag.js';

const file = await readFile(new URL('../public/crag.glb', import.meta.url));
const gltf = await new GLTFLoader().parseAsync(file.buffer.slice(file.byteOffset, file.byteOffset + file.length), '');
const root = gltf.scene;
root.updateMatrixWorld(true);
const mesh = name => root.getObjectByName(name);
const triangles = o => (o.geometry.index?.count ?? o.geometry.attributes.position.count) / 3;

test('crag: one rock of at most 45 000 triangles, a plain one of 1 500, at most 900 KB', async () => {
  const bytes = (await stat(new URL('../public/crag.glb', import.meta.url))).size;
  console.log(`crag.glb: ${(bytes / 1e3).toFixed(0)} KB, rock ${triangles(mesh('Crag'))}, plain ${triangles(mesh('CragPlain'))} triangles`);
  assert.ok(bytes <= 900e3, `${bytes} bytes`);
  assert.ok(triangles(mesh('Crag')) <= 45000);
  assert.ok(triangles(mesh('CragPlain')) <= 1500);
});

test('crag: along the way, every half metre, the rock one sees is within .15 m of where one stands', () => {
  const ray = new THREE.Raycaster(), down = new THREE.Vector3(0, -1, 0), rock = mesh('Crag');
  const faults = [];
  let checked = 0;
  for (const [k, { points }] of RAMPS.entries()) {
    for (let i = 1; i < points.length; i++) {
      const [ax, az] = points[i - 1], [bx, bz] = points[i], n = Math.ceil(Math.hypot(bx - ax, bz - az) / .5);
      for (let j = 0; j < n; j++) {
        const t = j / n, x = ax + (bx - ax) * t, z = az + (bz - az) * t, y = crag(x, z);
        if (y === null) continue;                          // the crack: nothing to stand on, by the rules too
        // Where two ramps meet, the rules stand on the higher one (y), as the rock does.
        ray.set(new THREE.Vector3(x, y + 2, z), down);
        const hit = ray.intersectObject(rock, false)[0];
        checked++;
        if (!hit || Math.abs(hit.point.y - y) > .15) faults.push(`ramp ${k} at ${x.toFixed(1)}, ${z.toFixed(1)}: way ${y.toFixed(2)}, rock ${hit ? hit.point.y.toFixed(2) : 'none'}`);
      }
    }
  }
  assert.ok(checked > 150, `${checked} points`);
  assert.deepEqual(faults.slice(0, 12), [], `${faults.length} of ${checked} points off`);
});

test('crag: the crack is a gap of rules and rock alike', () => {
  assert.equal(crag(GAP.x, GAP.z), null);
});
