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

// A worker that answers only when told to: the replies of src/view/shadow-worker.js, in a test's own time.
function fakeWorker() {
  const made = [];
  globalThis.Worker = class {
    constructor() { this.sent = []; this.ended = false; made.push(this); }
    postMessage(data) { this.sent.push(data); }
    terminate() { this.ended = true; }
    answer() { for (const { id, indices } of this.sent.splice(0)) this.onmessage({ data: { id, indices: indices.slice(0, 30) } }); }
  };
  return made;
}
const big = () => {
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(1, 64, 48), new THREE.MeshLambertMaterial());
  mesh.castShadow = true;
  return mesh;
};

test('a twin comes only to a body that still stands in a scene, and a body built again on its geometry reuses it', async t => {
  const { makeShadowTwins } = await import('../src/view/shadows.js');
  const workers = fakeWorker();
  t.after(() => { delete globalThis.Worker; });
  const sun = new THREE.DirectionalLight(), twins = makeShadowTwins(sun, null), scene = new THREE.Scene();
  const stage = new THREE.Group(), gone = big(), kept = big();
  stage.add(gone);
  scene.add(stage, kept);
  twins.scan([scene]);
  assert.equal(workers[0].sent.length, 2);
  scene.remove(stage);
  workers[0].answer();
  assert.equal(gone.userData.shadowTwin, undefined, 'a stage taken away got a twin');
  assert.ok(gone.castShadow);
  assert.ok(kept.userData.shadowTwin?.isMesh && !kept.castShadow);
  // The same geometry again (the streamed Watcher): its twin geometry, at once, with no new job.
  const again = new THREE.Mesh(kept.geometry, kept.material);
  again.castShadow = true;
  scene.add(again);
  twins.scan([scene]);
  assert.equal(workers[0].sent.length, 0);
  assert.equal(again.userData.shadowTwin.geometry, kept.userData.shadowTwin.geometry);
  // The body geometry goes: its twin geometry goes with it, and the listener too.
  const twinGeometry = kept.userData.shadowTwin.geometry;
  let disposed = 0;
  twinGeometry.addEventListener('dispose', () => disposed++);
  kept.geometry.dispose();
  assert.equal(disposed, 1);
  assert.equal(kept.geometry._listeners?.dispose?.length ?? 0, 0, 'the body geometry still holds its twin');
});

test('a broken worker leaves no body waiting: each keeps its own shadow', async t => {
  const { makeShadowTwins } = await import('../src/view/shadows.js');
  const workers = fakeWorker();
  t.after(() => { delete globalThis.Worker; });
  const twins = makeShadowTwins(new THREE.DirectionalLight(), null), scene = new THREE.Scene(), body = big();
  scene.add(body);
  twins.scan([scene]);
  assert.equal(body.userData.shadowTwin, 'asked');
  workers[0].onerror();
  assert.ok(workers[0].ended);
  assert.equal(body.userData.shadowTwin, undefined);
  assert.ok(body.castShadow);
});
