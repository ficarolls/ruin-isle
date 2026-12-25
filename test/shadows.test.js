// The lighter shadow bodies (src/view/shadows.js): a quarter of the triangles over the same vertices, seams welded.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { lighter } from '../src/view/lighter.js';

test('a shadow body keeps a quarter of the triangles, names only vertices that exist, and stays on the body', async () => {
  // A sphere has a seam where its texture wraps: split vertices that only welding lets the simplifier cross.
  const sphere = new THREE.SphereGeometry(1, 64, 48), position = sphere.attributes.position;
  const positions = new Float32Array(position.array), indices = Uint32Array.from(sphere.index.array);
  const { indices: list, error } = await lighter(positions, indices, .25, .01);
  const before = indices.length / 3, after = list.length / 3;
  assert.ok(after <= before * .26 && after >= before * .15, `${before} -> ${after}`);
  assert.ok(list.every(i => i < position.count));
  assert.ok(error <= .01, `error ${error}`);
  // Every vertex it uses lies on the sphere: the shadow is the body's own outline.
  for (const i of list) assert.ok(Math.abs(Math.hypot(positions[i * 3], positions[i * 3 + 1], positions[i * 3 + 2]) - 1) < 1e-5);
});

test('a shadow body never joins two vertices that differ in a seam key (the Watcher\'s _piece)', async () => {
  // A sphere whose top half is place 0 and bottom half place 4, split along the equator: the halves share positions
  // there but not keys.
  const sphere = new THREE.SphereGeometry(1, 48, 32).toNonIndexed(), position = sphere.attributes.position;
  const keys = new Float64Array(position.count), indices = new Uint32Array(position.count);
  for (let t = 0; t < position.count; t += 3) {
    const up = (position.getY(t) + position.getY(t + 1) + position.getY(t + 2)) / 3 > 0;
    for (let k = 0; k < 3; k++) { keys[t + k] = up ? 0 : 4; indices[t + k] = t + k; }
  }
  const { indices: list } = await lighter(new Float32Array(position.array), indices, .25, .01, keys);
  assert.ok(list.length > 0 && list.length < indices.length * .4, `${indices.length / 3} -> ${list.length / 3}`);
  for (let t = 0; t < list.length; t += 3) {
    assert.equal(keys[list[t]], keys[list[t + 1]]);
    assert.equal(keys[list[t]], keys[list[t + 2]]);
  }
});

test('a twin hands on only a real depth material: three would take a null one and fail in every shadow pass', async () => {
  const { makeTwin, SHADOW_LAYER } = await import('../src/view/shadows.js');
  const plain = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 12), new THREE.MeshLambertMaterial());
  const index = Uint32Array.from(plain.geometry.index.array).slice(0, 30);
  const twin = makeTwin(plain, index, null);
  assert.equal(twin.customDepthMaterial, undefined);
  assert.equal(twin.customDistanceMaterial, undefined);
  assert.ok(twin.layers.isEnabled(SHADOW_LAYER) && !twin.layers.isEnabled(0));
  assert.equal(twin.geometry.index.count, 30);
  assert.equal(twin.geometry.attributes.position, plain.geometry.attributes.position);
  const depth = new THREE.MeshDepthMaterial();
  plain.customDepthMaterial = depth;
  assert.equal(makeTwin(plain, index).customDepthMaterial, depth);
});
