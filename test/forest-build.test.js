// The forest's land builds in node as in the game (a load error in the view shows only in the browser otherwise: on
// 27 Dec a crown merge of mismatched colours and a name read before it was set broke two pushed heads).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import '../src/sim.js';
import { toon } from '../src/view/light.js';
import { drawnBody } from '../src/levels/isle/body.js';
import { BOUNDS, GRID, land as ground, rawLand } from '../src/levels/isle/forest/land.js';
import { SHEET_Z1 } from '../src/levels/isle/forest/sheet.js';
import { buildLand } from '../src/view/stages/isle/forest/land.js';

// Inspect the actual triangles on both sides of the change of view. Every length of the Hearth
// edge must meet both the drawn village surface and the top of the bank, even away from the road.
function checkBank(mesh) {
  const x = BOUNDS.x1, p = mesh.geometry.attributes.position, edges = new Set();
  const terrain = [];
  const key = (z, y, end) => [z, Math.fround(y), Math.fround(end)].join('/');
  for (let i = 0; i < p.count; i += 3) {
    // Include all the decorations too. Low crowns and coastal boulders used to block the seam.
    if (Math.max(p.getX(i), p.getX(i + 1), p.getX(i + 2)) < x - GRID.step * 2 ||
        Math.min(p.getX(i), p.getX(i + 1), p.getX(i + 2)) > x) continue;
    for (let k = 0; k < 3; k++) {
      terrain.push(new THREE.Vector3().fromBufferAttribute(p, i + k));
      let a = i + k, b = i + (k + 1) % 3;
      if (p.getX(a) !== x || p.getX(b) !== x) continue;
      if (p.getZ(a) > p.getZ(b)) [a, b] = [b, a];
      if (p.getZ(b) - p.getZ(a) === GRID.step) edges.add(key(p.getZ(a), p.getY(a), p.getY(b)));
    }
  }
  for (let z = BOUNDS.z0; z < SHEET_Z1; z += GRID.step) {
    for (const height of [drawnBody, rawLand]) {
      assert.ok(edges.has(key(z, height(x, z) ?? -4, height(x, z + GRID.step) ?? -4)), `${mesh.name} gap at ${z} (${height.name})`);
    }
  }
  // Every traversable cell on the seam, including oblique approaches on both shoulders.
  const strip = new THREE.Mesh(new THREE.BufferGeometry().setFromPoints(terrain));
  const ray = new THREE.Raycaster(new THREE.Vector3(), new THREE.Vector3(0, -1, 0), 0, 3);
  for (let z = BOUNDS.z0; z < SHEET_Z1; z += .125) {
    const lip = ground(x - .01, z);
    if (lip === null || Math.abs(lip - drawnBody(x, z)) > .4) continue;
    for (const dx of [.1, .4, .6, 1.5, 2.5, 3.9]) {
      const y = ground(x - dx, z);
      if (y === null) continue;
      ray.ray.origin.set(x - dx, y + 2.9, z);
      const hit = ray.intersectObject(strip, false)[0];
      assert.ok(hit && Math.abs(hit.point.y - y) < .001, `${mesh.name} road at ${x - dx},${z}: ${hit?.point.y} vs ${y}`);
    }
  }
}

test('the forest land builds whole, inside and from outside', async () => {
  const keep = THREE.TextureLoader.prototype.loadAsync;
  THREE.TextureLoader.prototype.loadAsync = async () => new THREE.Texture();
  try {
    const buf = readFileSync(new URL('../public/forest.glb', import.meta.url));
    const gltf = await new Promise((ok, no) => new GLTFLoader().parse(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength), '', ok, no));
    const began = process.cpuUsage(), group = new THREE.Group(), land = await buildLand(group, toon, { forest: gltf }, false), spent = process.cpuUsage(began), took = (spent.user + spent.system) / 1000;
    // (its time on this computer, told; a phone takes several times as long, so it must stay small; the processor's own
    //  time, not the wall's: npm test runs files side by side, and other lanes' runs share the computer)
    console.log(`forest land built in ${Math.round(took)} ms of processor time`);
    assert.ok(took < 6000, `the forest land took ${Math.round(took)} ms to build`);
    group.traverse(o => { if (o.isMesh) assert.ok(o.geometry?.attributes?.position?.count > 0, `${o.name} has no geometry`); });
    land.update({ hero: { x: -110, y: 14, z: -219 }, part: 'forest', lit: [], tick: 1 });
    checkBank(group.getObjectByName('forest-land'));
    land.update({ hero: { x: 0, y: 14, z: 40 }, part: 'meadow', lit: [], tick: 2 });
    checkBank(group.getObjectByName('forest-hill'));
  } finally { THREE.TextureLoader.prototype.loadAsync = keep; }
});
