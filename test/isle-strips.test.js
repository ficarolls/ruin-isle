import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { stripDraw, prepareStrips } from '../src/view/stages/isle/strips.js';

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

test('sliced Z strips keep drawing the full sheet until the last slice and respect later subranges', () => {
  const mesh = sheet(), g = mesh.geometry;
  g.rotateY(Math.PI / 2);
  const points = Array.from(g.attributes.position.array);
  g.setAttribute('position', new THREE.Float32BufferAttribute(Array(350).fill(points).flat(), 3));
  const camera = new THREE.OrthographicCamera(-3, 3, 3, -3, .1, 20);
  camera.position.x = 10;
  camera.lookAt(0, 0, 0);
  camera.updateMatrixWorld();
  const before = mesh.onBeforeRender;
  let steps = 0;
  for (const _ of prepareStrips(mesh, 'z')) {
    steps++;
    assert.equal(mesh.onBeforeRender, before);
    assert.equal(g.index, null);
    assert.equal(g.drawRange.count, Infinity);
  }
  assert.ok(steps >= 6);
  mesh.onBeforeRender(null, null, camera);
  assert.ok(g.drawRange.count > 0 && g.drawRange.count < g.attributes.position.count);
  mesh.onAfterRender();
  g.setDrawRange(3, 6);
  mesh.onBeforeRender(null, null, camera);
  assert.equal(g.index, null);
  mesh.onAfterRender();
  assert.deepEqual(g.drawRange, { start: 3, count: 6 });
});

test('Z rows split across X and restore the indexed mesh for the next pass', () => {
  const g = new THREE.BufferGeometry(), points = [];
  for (const x of [24, -24, 0]) points.push(x - 1, -1, 0, x + 1, -1, 0, x, 1, 0);
  g.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
  g.setIndex([0,1,2, 3,4,5, 6,7,8]);
  const mesh = new THREE.Mesh(g), index = g.index;
  for (const _ of prepareStrips(mesh, 'z', 8)) {}
  const camera = new THREE.OrthographicCamera(-2, 2, 2, -2, .1, 20);
  camera.position.z = 5;
  camera.updateMatrixWorld();
  mesh.onBeforeRender(null, null, camera);
  assert.deepEqual([...g.index.array], [3,4,5, 6,7,8, 0,1,2]);
  assert.deepEqual(g.drawRange, { start: 3, count: 3 });
  mesh.onAfterRender();
  assert.equal(g.index, index);
  assert.deepEqual(g.drawRange, { start: 0, count: Infinity });
  g.dispose();
});

test('indexed cells split one long strip, retain shared vertices and ray order and release both indices', () => {
  const g = new THREE.BufferGeometry();
  const points = [];
  for (const z of [40, -40, 0]) points.push(1, -1, z, 3, -1, z, 2, 1, z);
  g.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
  g.setIndex([0,1,2, 6,7,8, 3,4,5, 7,8,6]);
  const mesh = new THREE.Mesh(g), original = g.index, position = g.attributes.position;
  const ray = new THREE.Raycaster(new THREE.Vector3(2, 0, 10), new THREE.Vector3(0, 0, -1));
  const hits = () => ray.intersectObject(mesh).map(h => [h.faceIndex, h.distance, h.face.a]);
  const initial = hits();
  assert.deepEqual(initial, [[1, 10, 6], [3, 10, 7], [2, 50, 3]]);
  const camera = new THREE.OrthographicCamera(-4, 4, 4, -4, .1, 20);
  camera.position.z = 10;
  camera.updateMatrixWorld();
  for (const _ of prepareStrips(mesh, 'x', 32)) {}
  mesh.onBeforeRender(null, null, camera);
  const index = g.index;
  assert.deepEqual([...index.array], [3,4,5, 6,7,8, 7,8,6, 0,1,2]);
  assert.deepEqual(g.drawRange, { start: 3, count: 6 });
  mesh.onAfterRender();
  assert.equal(g.index, original);
  assert.equal(g.attributes.position, position);
  assert.deepEqual(g.drawRange, { start: 0, count: Infinity });
  assert.deepEqual(hits(), initial);
  let released;
  g.addEventListener('dispose', () => { released = [g.index, ...Object.values(g.attributes)]; });
  g.dispose();
  assert.ok(released.includes(original) && released.includes(index));
  assert.equal(g.index, original);
  assert.deepEqual(Object.keys(g.attributes), ['position']);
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
