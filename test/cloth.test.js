import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { makeDrape } from '../src/view/cloth.js';

// A cloak as a grid of points hanging 1.5 m from a collar at 1.5 m, its back toward +Z; an arm rod lies just behind
// where the cloth hangs. The cloth must hang round the arm, never through it, and keep the collar where it is.
function cloak(columns = 21, rows = 31) {
  const points = [], index = [];
  for (let r = 0; r < rows; r++) for (let c = 0; c < columns; c++) points.push((c / (columns - 1) - .5) * .8, 1.5 - r / (rows - 1) * 1.5, .05);
  for (let r = 0; r < rows - 1; r++) for (let c = 0; c < columns - 1; c++) {
    const i = r * columns + c;
    index.push(i, i + 1, i + columns, i + 1, i + columns + 1, i + columns);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(points), 3));
  geometry.setIndex(index);
  return { geometry, rest: new Float32Array(points) };
}

test('the cloak hangs round an arm behind it and never through it, and its collar stays', () => {
  const { geometry, rest } = cloak();
  const drape = makeDrape(geometry, rest, 1.5, 0);
  const arm = { a: new THREE.Vector3(-.3, 1.0, .02), b: new THREE.Vector3(-.05, .8, .12), r: .06 };
  for (let i = 0; i < 90; i++) drape.step(rest, [arm], 1 / 60);
  const at = geometry.attributes.position.array, seg = arm.b.clone().sub(arm.a), p = new THREE.Vector3();
  let inside = 0;
  for (let i = 0; i < at.length; i += 3) {
    p.set(at[i], at[i + 1], at[i + 2]).sub(arm.a);
    const t = Math.max(0, Math.min(1, p.dot(seg) / seg.lengthSq()));
    if (p.sub(seg.clone().multiplyScalar(t)).length() < arm.r) inside++;
  }
  assert.equal(inside, 0, `${inside} points of the cloth inside the arm`);
  // The middle of the collar holds where the cloak was laid.
  const mid = Math.floor(21 / 2) * 3;
  assert.ok(Math.abs(at[mid + 1] - 1.5) < 1e-6 && Math.abs(at[mid + 2] - .05) < 1e-6, 'the collar moved');
  // The cloth below the arm hangs, not stretched: every column keeps about its length.
  assert.ok(at[at.length - 2] < .15, `the hem is at ${at[at.length - 2]}`);
});
