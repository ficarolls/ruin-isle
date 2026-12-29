import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { stripDraw } from '../src/view/stages/isle/strips.js';

function sheet() {
  const points = [];
  // Shuffled strips, two equal-distance hits and a tip far outside its centroid's strip.
  for (const x of [32, -24, 0, 16, -40, -8, 0, 40, -32, 8]) {
    points.push(x - 2, -2, 0, x + 2, -2, 0, x, 2, 0);
  }
  points.push(4, 0, 0, 38, -1, 0, 38, 1, 0);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
  return new THREE.Mesh(g, new THREE.MeshBasicMaterial());
}

test('strip draws retain every triangle touching a turning frustum, even across several strips', () => {
  const mesh = sheet(), g = mesh.geometry, p = g.attributes.position;
  mesh.position.set(2, 1, -4);
  mesh.rotation.y = .19;
  mesh.updateMatrixWorld();
  stripDraw(mesh);
  const camera = new THREE.PerspectiveCamera(42, .5, .1, 100);
  camera.position.set(2, 1, 12);
  let empty = false, partial = false, spanning = false;
  for (let degree = -180; degree < 180; degree++) {
    camera.rotation.y = degree * Math.PI / 180;
    camera.updateMatrixWorld();
    const clip = new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    const eye = new THREE.Frustum().setFromProjectionMatrix(clip);
    mesh.onBeforeRender(null, null, camera);
    const { start, count } = g.drawRange, order = g.index.array;
    const visible = new Set(order.subarray(start, start + count));
    empty ||= count === 0;
    partial ||= count > 0 && count < p.count;
    for (let i = 0; i < p.count; i++) {
      const at = new THREE.Vector3().fromBufferAttribute(p, i).applyMatrix4(mesh.matrixWorld);
      if (!eye.containsPoint(at)) continue;
      if (i === p.count - 3 && !visible.has(0)) spanning = true;
      for (let j = i - i % 3; j < i - i % 3 + 3; j++) assert.ok(visible.has(j), [degree, i, j]);
    }
    mesh.onAfterRender();
    assert.equal(g.index, null);
    assert.deepEqual(g.drawRange, { start: 0, count: Infinity });
  }
  assert.ok(empty && partial && spanning);
});

test('the sheet keeps vertex seams, original ray order and full shadow range, exposing its index on dispose', () => {
  const mesh = sheet(), g = mesh.geometry, p = g.attributes.position;
  const ray = new THREE.Raycaster(new THREE.Vector3(0, 0, 10), new THREE.Vector3(0, 0, -1));
  const hits = () => ray.intersectObject(mesh).map(h => [h.faceIndex, h.distance]);
  const before = hits();
  assert.deepEqual(before, [[2, 10], [6, 10]]);
  const camera = new THREE.PerspectiveCamera(40, .5, .1, 100);
  camera.position.z = 10;
  camera.updateMatrixWorld();
  stripDraw(mesh);
  mesh.onBeforeRender(null, null, camera);
  const index = g.index;
  assert.equal(new Set(index.array).size, p.count);
  for (let i = 0; i < p.count; i += 3) {
    const a = index.array[i];
    assert.equal(a % 3, 0);
    assert.deepEqual([...index.array.subarray(i, i + 3)], [a, a + 1, a + 2]);
  }
  assert.ok(g.drawRange.count < p.count);
  mesh.onAfterRender();
  mesh.onBeforeShadow();
  assert.equal(g.index, null);
  assert.equal(g.attributes.position, p);
  assert.deepEqual(g.drawRange, { start: 0, count: Infinity });
  assert.deepEqual(hits(), before);
  let removed;
  g.addEventListener('dispose', () => { removed = g.index; });
  g.dispose();
  assert.equal(removed, index);
  assert.equal(g.index, null);
});
