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

test('a body\'s shadow twin that came after the list was taken is drawn with it, and goes back to its own layer', async () => {
  const { scene, eye, meshes } = place(1), renderer = fakeRenderer(), body = meshes[0];
  // As view/shadows.js leaves it: the twin a child of the body on the shadow layer alone, the body no longer casting.
  const twin = new THREE.Mesh(body.geometry, body.material);
  twin.layers.set(5);
  body.add(twin);
  Object.assign(body.userData, { shadowTwin: twin });
  body.castShadow = false;
  assert.equal(await makeWarmUp({ renderer, scene, eye, target: () => ({}), wait: async () => {} })(meshes, async () => {}, { live: true, uploaded: new Set() }), true);
  assert.ok(renderer.drawn.includes(twin), 'the twin is drawn in the warm-up');
  assert.equal(twin.layers.mask, 1 << 5, 'the twin is back on the shadow layer alone');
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
  const { scene, eye, meshes } = place(1), material = meshes[0].material;
  material.side = THREE.DoubleSide;
  material.transparent = true;
  const back = program(6), front = program(0);
  let inRender = false, readyAtRealDraw = null;
  // Like three, a two-sided see-through material is drawn back, then front, with a program for each. Only the back
  // one, made in the unseen dry draw, is slow; the material's current program afterwards is the quick front one.
  const fake = fakeRenderer({ programFor: m => !inRender ? program(0) : m.side === THREE.BackSide ? back : front });
  fake.render = (s, camera) => {
    inRender = true;
    try {
      s.traverseVisible(o => {
        if (!o.isMesh || !o.layers.test(camera.layers)) return;
        for (const side of [THREE.BackSide, THREE.FrontSide]) {
          o.material.side = side;
          try { fake.renderBufferDirect(camera, s, o.geometry, o.material, o); } finally { o.material.side = THREE.DoubleSide; }
        }
      });
    } finally { inRender = false; }
  };
  // The real draw goes through the renderer's own draw; the dry one goes through the warm-up's hook instead.
  const draw = fake.renderBufferDirect;
  fake.renderBufferDirect = (...args) => { readyAtRealDraw ??= back.polls < 0; return draw(...args); };
  const warmUp = makeWarmUp({ renderer: fake, scene, eye, target: () => null, wait: async () => {} });
  assert.equal(await warmUp(meshes, async () => {}, { live: true }), true);
  assert.equal(fake.properties.get(material).currentProgram, front);
  assert.equal(readyAtRealDraw, true, 'the slow back program was ready before the real draw');
});

test('the warm-up in one go makes the programs, uploads the textures and draws once for real', () => {
  const { scene, eye, parent, meshes } = place(2), renderer = fakeRenderer(), job = { live: true, uploaded: new Set() };
  meshes[0].material.map = new THREE.Texture();
  const warmUp = makeWarmUp({ renderer, scene, eye, target: () => null });
  assert.equal(warmUp.now(meshes, job), true);
  assert.deepEqual([...new Set(renderer.calls)].sort(), ['compile', 'render', 'target', 'texture']);
  assert.equal(renderer.drawn.length, 2);
  assert.ok(job.uploaded.has(meshes[0].material.map));
  assert.equal(parent.visible, false);
  assert.equal(warmUp.now(meshes, { live: false }), false);
});

test('a material shared by two kinds of mesh has both programs awaited before the real draw', async () => {
  const { scene, eye, meshes } = place(2);
  meshes[1].material = meshes[0].material;
  const slow = program(5), quick = program(0);
  let readyAtRealDraw = null;
  // The first mesh's variant (say, instanced and coloured) is slow; the second, compiled after it, is quick.
  const fake = fakeRenderer({ programFor: (_m, o) => (o === meshes[0] ? slow : quick) });
  const draw = fake.renderBufferDirect;
  fake.renderBufferDirect = (...args) => { readyAtRealDraw ??= slow.polls < 0; return draw(...args); };
  const warmUp = makeWarmUp({ renderer: fake, scene, eye, target: () => null, wait: async () => {} });
  assert.equal(await warmUp(meshes, async () => {}, { live: true }), true);
  assert.equal(readyAtRealDraw, true);
});

test('behind play a big picture is uploaded on its own, between two pauses', async () => {
  const { scene, eye, meshes } = place(1), renderer = fakeRenderer();
  meshes[0].material.normalMap = new THREE.Texture({ width: 1024, height: 1024 });
  meshes[0].material.map = new THREE.Texture({ width: 64, height: 64 });
  const order = [], init = renderer.initTexture;
  renderer.initTexture = t => { order.push(t.image.width); init(t); };
  const warmUp = makeWarmUp({ renderer, scene, eye, target: () => null, wait: async () => {} });
  await warmUp(meshes, async () => order.push('breathe'), { live: true }, () => {}, async () => order.push('settle'));
  const at = order.indexOf(1024);
  assert.deepEqual(order.slice(at - 1, at + 2), ['settle', 1024, 'settle']);
});

for (const failure of [null, 'compile', 'dry', 'draw']) {
  test('title lights and target restored after ' + (failure ?? 'each portion'), async () => {
    const { scene, eye, parent, meshes, light } = place(2);
    const omit = new THREE.Group(), renderer = fakeRenderer(), target = {}, old = {};
    omit.add(new THREE.PointLight(), new THREE.HemisphereLight(), new THREE.DirectionalLight());
    scene.add(omit);
    renderer.setRenderTarget(old, 2, 1);
    const { render, compile, renderBufferDirect } = renderer;
    const check = () => {
      assert.ok(!parent.visible && renderer.target === old && renderer.face === 2 && renderer.level === 1);
      assert.ok(renderer.renderBufferDirect === renderBufferDirect);
      for (const o of [eye, light, ...meshes, ...omit.children]) assert.equal(o.layers.mask, 1);
    };
    function inspect(at) {
      const seen = [];
      scene.traverseVisible(o => { if (o.isLight) seen.push(o); });
      assert.ok(seen.length === 1 && seen[0] === light && renderer.target === target);
      if (at === failure) throw Error(at);
    }
    renderer.compile = o => { inspect('compile'); return compile(o); };
    renderer.render = (...args) => {
      inspect(renderer.renderBufferDirect === renderBufferDirect ? 'draw' : 'dry');
      render(...args);
    };
    const warm = makeWarmUp({ renderer, scene, eye, target: () => target });
    for (const visible of [true, false]) {
      omit.visible = visible;
      const restore = () => { check(); assert.equal(omit.visible, visible); };
      const work = warm(meshes, restore, { live: true, omit, batch: 1 });
      if (failure) await assert.rejects(work, new RegExp(failure));
      else assert.equal(await work, true);
      restore();
    }
  });
}

for (const at of ['compile', 'link', 'texture', 'dry', 'draw']) {
  test('title owner lost during ' + at + ' leaves no late renderer calls', async () => {
    const { scene, eye, meshes, parent } = place(2), omit = new THREE.Group();
    scene.add(omit);
    const renderer = fakeRenderer({ programFor: () => program(at === 'link' ? 1 : 0) });
    const direct = renderer.renderBufferDirect, job = { live: true, omit, batch: 1 };
    meshes[0].material.map = new THREE.Texture({ width: 1024, height: 1024 });
    let count;
    function cancel() {
      job.live = false;
      assert.ok(omit.visible && !parent.visible && eye.layers.mask === 1);
      assert.ok(renderer.renderBufferDirect === direct && renderer.target === null);
      count = renderer.calls.length;
      parent.removeFromParent();
    }
    const warm = makeWarmUp({ renderer, scene, eye, target: () => null, wait: cancel });
    const result = await warm(meshes, () => {
      const draws = renderer.calls.filter(c => c === 'render').length;
      if (at === 'compile' || (at === 'dry' && draws === 1) || (at === 'draw' && draws === 3)) cancel();
    }, job, undefined, () => { if (at === 'texture') cancel(); });
    assert.equal(result, false);
    assert.equal(renderer.calls.length, count);
  });
}

test('a long wait for the card is told step by step, upward: no silence while programs finish', async () => {
  // Each program is ready one look later than the one before, as a card that readies them on a first visit.
  let made = 0;
  const { scene, eye, meshes } = place(12), renderer = fakeRenderer({ programFor: m => m.userData.program ??= program(++made) }), told = [];
  const warmUp = makeWarmUp({ renderer, scene, eye, target: () => null, wait: async () => {} });
  assert.equal(await warmUp(meshes, async () => {}, { live: true }, value => told.push(value)), true);
  const wait = told.slice(0, told.findIndex(value => value >= .86));
  assert.ok(new Set(wait).size >= 11, `${new Set(wait).size} steps in the wait`);
  for (let i = 1; i < told.length; i++) assert.ok(told[i] >= told[i - 1] - 1e-9, `${told[i - 1]} then ${told[i]}`);
  assert.ok(Math.abs(told.at(-1) - .96) < 1e-9);
});
