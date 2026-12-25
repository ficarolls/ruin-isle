import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { byDeadline, makeWarmUp } from '../src/view/warm.js';

const program = (polls = 0) => ({ usedTimes: 1, polls, isReady() { return this.polls-- <= 0; } });

// Enough of a WebGLRenderer to watch what a warm-up does with it.
function fakeRenderer({ programFor = () => program() } = {}) {
  const props = new WeakMap();
  const r = {
    calls: [], drawn: [], target: null, face: 0, level: 0, shadowMap: { needsUpdate: false },
    properties: { get: m => props.get(m) ?? props.set(m, {}).get(m) },
    getContext: () => ({ isContextLost: () => false }),
    getRenderTarget() { return r.target; },
    getActiveCubeFace() { return r.face; },
    getActiveMipmapLevel() { return r.level; },
    setRenderTarget(target, face = 0, level = 0) { r.calls.push('target'); Object.assign(r, { target, face, level }); },
    compile(object) {
      r.calls.push('compile');
      const found = new Set();
      object.traverse(o => { if (o.material) { found.add(o.material); r.properties.get(o.material).currentProgram = programFor(o.material, o); } });
      return found;
    },
    initTexture() { r.calls.push('texture'); },
    render(scene, camera) {
      r.calls.push('render');
      scene.traverseVisible(o => { if (o.isMesh && o.layers.test(camera.layers)) r.renderBufferDirect(camera, scene, o.geometry, o.material, o); });
    },
    renderBufferDirect(_camera, _scene, _geometry, _material, object) { r.drawn.push(object); }
  };
  return r;
}

function place(count = 3) {
  const scene = new THREE.Scene(), eye = new THREE.PerspectiveCamera(), light = new THREE.DirectionalLight();
  const parent = new THREE.Group();
  parent.visible = false;
  const meshes = Array.from({ length: count }, () => new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial()));
  parent.add(...meshes);
  scene.add(light, parent);
  return { scene, eye, light, parent, meshes };
}

test('a deadline gives the value in time, null after it, and hands a late value over', async () => {
  assert.equal(await byDeadline(Promise.resolve(7), 50), 7);
  assert.equal(await byDeadline(Promise.reject(new Error('x')), 50), null);
  let late, arrive;
  const slow = new Promise(resolve => { arrive = resolve; });
  assert.equal(await byDeadline(slow, 10, value => { late = value; }), null);
  arrive('maps');
  await slow;
  await null;
  assert.equal(late, 'maps');
});

test('a warm-up draws the hidden meshes in the scene target and puts back what it found', async () => {
  const { scene, eye, light, parent, meshes } = place(), renderer = fakeRenderer(), target = {}, before = {};
  renderer.target = before;
  const warmUp = makeWarmUp({ renderer, scene, eye, target: () => target, wait: async () => {} });
  let seen = 0;
  const render = renderer.render;
  renderer.render = (...args) => { assert.equal(renderer.target, target); seen += Number(parent.visible); render(...args); };
  assert.equal(await warmUp(meshes, async () => {}, { live: true, uploaded: new Set() }), true);
  assert.ok(seen > 0 && renderer.drawn.length >= meshes.length, 'drawn for real once');
  assert.equal(parent.visible, false);
  assert.equal(renderer.target, before, 'the caller\'s target is bound again');
  assert.equal(eye.layers.mask, 1);
  assert.equal(light.layers.mask, 1);
  assert.equal(renderer.shadowMap.needsUpdate, true, 'the next picture draws the sun\'s map whole');
  for (const mesh of meshes) assert.equal(mesh.layers.mask, 1);
});

test('a part shown by play during a pause of the warm-up stays shown', async () => {
  const { scene, eye, parent, meshes } = place(40), renderer = fakeRenderer();
  const warmUp = makeWarmUp({ renderer, scene, eye, target: () => null, wait: async () => {} });
  let pauses = 0;
  // A real picture between two batches: the guardian is taken into play.
  const breathe = async () => { if (++pauses === 5) parent.visible = true; };
  await warmUp(meshes, breathe, { live: true });
  assert.ok(pauses > 5);
  assert.equal(parent.visible, true);
});

test('a dropped stage stops its warm-up at the next pause: nothing more reaches the renderer', async () => {
  const { scene, eye, meshes } = place(40), renderer = fakeRenderer(), job = { live: true, uploaded: new Set() };
  const warmUp = makeWarmUp({ renderer, scene, eye, target: () => null, wait: async () => {} });
  let pauses = 0, calls = 0;
  const breathe = async () => { if (++pauses === 2) { job.live = false; calls = renderer.calls.length; } };
  assert.equal(await warmUp(meshes, breathe, job), false);
  assert.equal(renderer.calls.length, calls);
  assert.equal(job.uploaded.size, 0);
});

test('a warm-up waits for the very programs it made, not only for the material\'s current one', async () => {
  const { scene, eye, meshes } = place(1);
  const back = program(6), front = program(0);
  let made = 0;
  // A two-sided see-through material: the back program is made first and is slow, the front one is ready at once.
  const fake = fakeRenderer({ programFor: () => (made++ % 2 ? front : back) });
  let polls = 0;
  const warmUp = makeWarmUp({ renderer: fake, scene, eye, target: () => null, wait: async () => { polls++; } });
  assert.equal(await warmUp(meshes, async () => {}, { live: true }), true);
  assert.ok(back.polls < 0, 'the slow program said it was ready before the warm-up ended');
  assert.ok(polls >= 6);
});
