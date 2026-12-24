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
