// The forest's land builds in node as in the game (a load error in the view shows only in the browser otherwise: on
// 27 Dec a crown merge of mismatched colours and a name read before it was set broke two pushed heads).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { createLab } from '../src/lab/control.js';
import { flameHeroPose, flameShot, makeAntler, makeFlameScene } from '../src/view/stages/isle/forest/beings.js';
import { floor } from '../src/levels/ground.js';
import { createRun, step } from '../src/sim.js';
import { LEVELS } from '../src/levels/index.js';
import { EMBER, RAMP, rampTop, WATER } from '../src/levels/isle/forest/land.js';
import { createCamera } from '../src/camera.js';
import { eyeFor } from '../src/view/stages/isle/camera.js';
import { toon } from '../src/view/light.js';
import { drawnBody } from '../src/levels/isle/body.js';
import { BOUNDS, GRID, land as ground, rawLand } from '../src/levels/isle/forest/land.js';
import { SHEET_Z1 } from '../src/levels/isle/forest/sheet.js';
import { drawnAt } from '../src/view/solids.js';
import { buildLand, cullBankMesh } from '../src/view/stages/isle/forest/land.js';

test('bank boxes skip empty views but keep a deck corner across the next span', () => {
  const camera = new THREE.OrthographicCamera(-.1, .1, .1, -.1, .1, 20);
  for (const decks of [false, true]) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([
      -9, 0, 0, -8, 0, 0, -8, 1, 0, 1, 0, 0, 2, 1, 0, 10, 0, 0
    ], 3));
    const mesh = new THREE.Mesh(g);
    mesh.position.set(4, 0, -3);
    mesh.updateMatrixWorld();
    cullBankMesh(mesh, decks);
    const draw = (x, count, expected) => {
      camera.position.x = x + mesh.position.x;
      camera.updateMatrixWorld();
      g.setDrawRange(3, count);
      mesh.onBeforeRender(null, null, camera);
      assert.deepEqual(g.drawRange, { start: 3, count: expected });
      mesh.onAfterRender();
      assert.deepEqual(g.drawRange, { start: 3, count });
      assert.equal(g.index, null);
    };
    draw(16, Infinity, 0);
    draw(-4, 3, decks ? 0 : 3);
    draw(9.95, 3, 3);
    draw(10.4, 0, 0);
    draw(10.4, Infinity, Infinity);
  }
});
import { forestView } from '../src/view/stages/isle/forest/index.js';

test('one crown draw covers every flame tip at full stretch, even at the edge of the picture', t => {
  const scene = makeFlameScene({ whiteflame: { scene: new THREE.Group(), animations: [] } }, toon);
  const mesh = scene.group.getObjectByName('forest-fire-crown'), m = new THREE.Matrix4();
  assert.equal(mesh.count, 9);
  const run = { part: 'forest', hero: EMBER, story: { flame: 'waiting' } };
  let time = 0;
  t.mock.method(performance, 'now', () => time * 1000);
  for (let i = 0; i < mesh.count; i++) {
    time = (Math.PI * 4.5 - i) / (3 + i * .7);
    scene.update(run, run.story);
    mesh.getMatrixAt(i, m);
    assert.ok(Math.abs(m.elements[5] - (1.4 + i % 4 * .5) * 1.15) < 1e-6);
    const tip = new THREE.Vector3(0, 1, 0).applyMatrix4(m);
    assert.ok(mesh.boundingSphere.containsPoint(tip));
    const eye = new THREE.OrthographicCamera(-1, 1, 2, -.001, .1, 10);
    eye.position.copy(tip).z += 3;
    eye.updateMatrixWorld();
    assert.ok(new THREE.Frustum().setFromProjectionMatrix(eye.projectionMatrix.clone().multiply(eye.matrixWorldInverse)).intersectsObject(mesh));
  }
});

test('the flame pose lifts the lit blade in this picture and gives the eye back on exit or skip', () => {
  for (const aspect of [1280 / 720, 390 / 844, 360 / 900]) {
    for (const [dx, dz] of [[1, 0], [-1, 0], [-.41, -.912]]) {
      const h = { x: EMBER.x + 2.53 * dx, y: 14, z: EMBER.z + 2.53 * dz };
      const story = { flame: 'scene', flameTick: 271 }, run = { part: 'forest', story, hero: h };
      const camera = new THREE.PerspectiveCamera(48, aspect, .1, 100);
      const shot = { at: new THREE.Vector3(), to: new THREE.Vector3() };
      const rig = { camera, shot, yaw: .7, settleTo(yaw) { this.yaw = yaw; } };
      const pose = () => flameHeroPose(run, h, 0);
      const bow = pose();
      assert.equal(bow.look.raise, 0);
      for (const tick of [363, 378, 393]) {
        story.flameTick = tick;
        const held = pose();
        assert.equal(held.look.raise, 1);
        assert.equal(held.look.blade, 1);
        assert.equal(held.clip, 'Cheer');
        assert.ok(flameShot(run, rig, h, 1 / 60, false));
        camera.position.copy(shot.at);
        camera.lookAt(shot.to);
        camera.fov = shot.lens;
        camera.updateProjectionMatrix();
        camera.updateMatrixWorld();
        // Grip and light tip in the held Cheer pose, measured in Tavi's local frame.
        for (const [x, y, z] of [[-.25, .91, .29], [-.92, 2.15, 1.06], [0, 1.55, 0]]) {
          const point = new THREE.Vector3(x, y, z).applyAxisAngle(new THREE.Vector3(0, 1, 0), held.yaw);
          const p = point.add(h).project(camera);
          assert.ok(Math.abs(p.x) < .91 && Math.abs(p.y) < .91 && p.z < 1, p.toArray().join());
        }
      }
      story.flame = 'taken';
      assert.equal(pose(), null);
      assert.equal(flameShot(run, rig, h, 1 / 60, false), false);
      assert.equal(shot.on, 0);
      assert.equal(shot.free, false);
      assert.equal(rig.yaw, .7);
    }
  }
});

test('the breathing moss supports the rider even where the ground under it drops away', async t => {
  const saved = ['window', 'self', 'createImageBitmap'].map(k => [k, Object.getOwnPropertyDescriptor(globalThis, k)]);
  t.after(() => {
    for (const [k, d] of saved) if (d) Object.defineProperty(globalThis, k, d); else delete globalThis[k];
  });
  globalThis.self = globalThis;
  globalThis.window = {};
  globalThis.createImageBitmap = async () => ({ width: 1, height: 1 });
  const buf = readFileSync(new URL('../public/antler.glb', import.meta.url));
  const gltf = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength), '');
  const antler = makeAntler(gltf, toon), run = createRun({ level: 'isle', seed: 7 });
  createLab({ run, three: THREE, advance() {}, view: { stage: antler, reset() {} } });
  const lab = window.__lab;
  lab.forest('hall');
  const points = [-233.5, -232, -230.5].map(z => [-189, z, 16.5]);
  let moss;
  antler.group.traverse(o => { if (o.userData.boardSurface === run.story.board.id) moss = o; });
  const phases = [];
  for (const tick of [90, 270]) {
    run.tick = tick;
    antler.update(run, run.story);
    moss.visible = false;
    assert.deepEqual(lab.boardSurfaces(points), [null, null, null], 'no body, prop or hidden moss counts as a floor');
    moss.visible = true;
    const tops = lab.boardSurfaces(points);
    phases.push(tops);
    for (const [i, y] of tops.entries()) {
      const [x, z, feet] = points[i];
      assert.ok(ground(x, z) < feet - .15);
      assert.equal(floor(run, x, z, feet).id, 'antler');
      assert.ok(Math.abs(y - feet) <= .15, `moss at ${x},${z} tick ${tick}: ${y}`);
    }
  }
  assert.ok(phases[0].every((y, i) => y > phases[1][i] + .1), 'ray follows the breathing skin');
  run.story.antler.mode = 'wake';
  assert.deepEqual(lab.boardSurfaces(points), [null, null, null]);
});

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

// Player 5, seed 7. Use the recorded movement vectors, including the held direction after
// each turn. Reinterpreting the keys through the new camera would test different footholds.
function spiralAttempt(x, z, yaw, start) {
  const run = createRun({ level: 'isle', seed: 7 });
  run.tale.phase = 'isle';
  LEVELS.isle.goTo(run, 'forest', []);
  run.enemies = [];
  const h = run.hero, rig = createCamera(), cam = rig.camera;
  Object.assign(h, { x, z, px: x, pz: z, y: 14, py: 14, top: 14, fx: Math.sin(yaw), fz: Math.cos(yaw) });
  rig.resize(1280, 720);
  rig.place(eyeFor(LEVELS.isle, [forestView]), (x, z) => floor(run, x, z, h.y + .6)?.y ?? null);
  rig.reset(h);
  const view = () => rig.update(run, h.x, h.y, h.z, 1 / 60, false);
  for (let i = 0; i < 60; i++) view();
  let tick = start;
  function move(count, x = 0, z = 0, action = '') {
    for (let i = 0; i < count; i++) {
      const previous = cam.position.clone(), q = cam.quaternion.clone();
      const turn = action === 'turnLeft' ? -1 : action === 'turnRight' ? 1 : 0;
      if (turn) rig.turn(turn * 2.3 / 60, 0);
      step(run, { x, z, jump: i === 0 && action === 'jump', run: action === 'run' });
      view();
      cam.updateMatrixWorld();
      tick++;
      if (tick < 1069) continue;
      const feet = new THREE.Vector3(h.x, h.y, h.z).project(cam);
      assert.ok(Math.abs(feet.y) < .96 && Math.abs(feet.x) < .9 && feet.z < 1, `feet out of frame at ${tick}: ${feet.y}`);
      assert.ok(cam.position.distanceTo(new THREE.Vector3(h.x, h.y + 1.2, h.z)) > 2, `close at ${tick}`);
      assert.ok(previous.distanceTo(cam.position) < 1, `eye jumped at ${tick}: ${previous.distanceTo(cam.position)}`);
      assert.ok(q.angleTo(cam.quaternion) < 4 * Math.PI / 180, `turn at ${tick}`);
    }
  }
  const at = (x, z) => assert.ok(Math.hypot(h.x - x, h.z - z) < .02, `tick ${tick}: ${h.x},${h.z}`);
  return { move, at, cam, h };
}

// The blue caps mark the edge. The player must see the actual walking surface inside
// them, including the direction of the next bend, before committing to a step.
function seeBend(group, cam, start) {
  for (const deg of [start, start + 10, start + 20]) {
    const a = deg * Math.PI / 180;
    const point = new THREE.Vector3(RAMP.x + 5 * Math.cos(a), rampTop(deg) + .13, RAMP.z + 5 * Math.sin(a));
    const screen = point.clone().project(cam);
    assert.ok(Math.max(Math.abs(screen.x), Math.abs(screen.y)) < .95 && screen.z < 1, `step at ${deg} degrees out of frame`);
    const ray = new THREE.Raycaster(cam.position, point.clone().sub(cam.position).normalize(), 0, point.distanceTo(cam.position) - .05);
    for (const name of ['forest-great-tree', 'forest-ramp-root', 'forest-roots']) {
      assert.equal(ray.intersectObject(group.getObjectByName(name), false).length, 0, `${name} hides step at ${deg} degrees`);
    }
  }
}

test('the forest land builds whole, inside and from outside', async t => {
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
    await t.test('the forest draws its original meshes while the four bank surfaces prepare in slices', () => {
      const meshes = ['forest-land', 'forest-gold', 'forest-small', 'forest-rims'].map(name => group.getObjectByName(name));
      const old = meshes.map(o => o.geometry.index);
      assert.ok(old[2]);
      assert.ok(old[3] && meshes[3].castShadow);
      let slices = 0;
      for (const _ of land.prepare()) {
        slices++;
        meshes.forEach((o, i) => assert.equal(o.geometry.index, old[i]));
      }
      assert.ok(slices > 3);
      const camera = new THREE.PerspectiveCamera(58, 430 / 932, .1, 500);
      camera.position.set(-138, 19, -204);
      camera.lookAt(-129, 16, -201);
      camera.updateMatrixWorld();
      meshes.forEach((o, i) => {
        const g = o.geometry, n = old[i]?.count ?? g.attributes.position.count;
        o.onBeforeRender(null, null, camera);
        assert.notEqual(g.index, old[i]);
        assert.equal(g.index.count, n);
        assert.ok(g.drawRange.count > 0 && g.drawRange.count < n);
        o.onAfterRender();
        if (o.castShadow) o.onBeforeShadow(null, null, camera, camera);
        assert.equal(g.index, old[i]);
        assert.deepEqual(g.drawRange, { start: 0, count: Infinity });
        if (o.castShadow) o.onAfterShadow(null, null, camera, camera);
      });
    });
    await t.test('the blocked feet meet a drawn bank, with clear ground just outside', () => {
      const blocked = [[-186, -218.5], [-183, -217], [-183, -214], [-181.5, -215.5], [-178.5, -172], [-177, -214],
        [-175.5, -215.5], [-178.5, -263.5], [-174, -260.5], [-166.5, -260.5], [-165, -283], [-159, -277]];
      const points = blocked.map(([x, z]) => [x, z, ground(x, z)]);
      const options = { fit: .35, open: ['forest-land', 'forest-hill', 'forest-small', 'forest-gold'] };
      const cache = {};
      const hits = drawnAt(group, cache, points, options);
      for (const [i, [x, z, y]] of points.entries()) {
        const pushed = LEVELS.isle.settle({ x, z, y }, .35, {});
        assert.ok(pushed.hit && hits[i], `empty wall at ${x},${z}`);
      }
      // The raised bed continues beneath the break in the bark.
      const core = Array.from({ length: 6 }, (_, i) => [-174 + 1.5 * i, -278.5, 14]);
      const bank = group.getObjectByName('forest-great');
      const offCentre = [[-177, -278.5], [-177, -265], [-175.5, -278.5], [-175.5, -266.5],
        [-163.5, -278.5], [-163.5, -277], [-163.5, -265], [-162, -278.5]].map(([x, z]) => [x, z, 14]);
      assert.ok(drawnAt(group, cache, offCentre, options).every(Boolean));
      assert.deepEqual(drawnAt(group, cache, core, options), core.map(() => [bank.name, 4]));
      try {
        bank.visible = false;
        assert.deepEqual(drawnAt(group, cache, core, { ...options, fresh: true }), core.map(() => null));
      } finally { bank.visible = true; }
      // A single back face of a ramp, rim or distant root does not enclose these points.
      const clear = [[-201, -179.5], [-147, -268], [-147, -266.5], [-147, -178], [-136.5, -211],
        [-135, -211], [-133.5, -211], [-132, -211], [-111, -203.5], [-111, -202], [-109.5, -205]]
        .map(([x, z]) => [x, z, ground(x, z)]);
      const inside = drawnAt(group, cache, clear, { open: options.open, near: 0, fresh: true });
      assert.deepEqual(inside, clear.map(() => null));
      const down = new THREE.Raycaster(new THREE.Vector3(), new THREE.Vector3(0, -1, 0), 0, 1.2);
      for (const [x, z] of [[-190.5, -209.5], [-172.5, -259]]) {
        down.ray.origin.set(x, ground(x, z) + 1.8, z);
        const hit = down.intersectObjects(group.children, true).find(h => h.object.visible &&
          /^forest-(trunks-|great$|elder$)/.test(h.object.name));
        assert.ok(!hit, `standing in ${hit?.object.name} at ${x},${z}`);
      }
    });
    await t.test('the eye sees the sloping coast past the last walkable cell', () => {
      const mesh = group.getObjectByName('forest-land');
      const down = new THREE.Raycaster(new THREE.Vector3(), new THREE.Vector3(0, -1, 0));
      // Wander 7, descending to the sea. The cell has one or more wet corners,
      // so there is no footing here even where the face still stands above water.
      for (const [x, z] of [[-204.7, -167.1], [-204.5, -167.4], [-205, -167]]) {
        assert.equal(ground(x, z), null);
        down.ray.origin.set(x, 30, z);
        const y = down.intersectObject(mesh, false)[0]?.point.y;
        assert.ok(y > 0, `missing shore at ${x},${z}`);
        assert.ok(Math.abs(forestView.drawn(x, z) - y) < .001, `shore at ${x},${z} stands at ${y}`);
        assert.ok(forestView.eyeBlock(x, y - .1, z, null, true));
        assert.equal(forestView.eyeBlock(x, y + .5, z, null, true), '');
        assert.ok(forestView.eyeBlock(x, y + .5, z, null));
        assert.equal(forestView.eyeBlock(x, y + 1.1, z, null), '');
      }
    });
    await t.test('the Elder leaves the low side of the step clear through the rim', () => {
      // The return around the foot crosses the 225-degree step. A single
      // shared shoulder used to come .82 m up the leg on the lower side.
      const bank = group.getObjectByName('forest-great');
      const down = new THREE.Raycaster(new THREE.Vector3(), new THREE.Vector3(0, -1, 0), 0, 6);
      for (const [x, z] of [[-178.81, -280.72], [-178.72, -280.81]]) {
        down.ray.origin.set(x, 19, z);
        const top = down.intersectObject(bank, false)[0]?.point.y ?? 14;
        assert.ok(Math.abs(top - ground(x, z)) < .05, `shoulder at ${x},${z}: ${top}`);
      }
      const cut = group.getObjectByName('forest-rims').material.userData.uniforms.uBank;
      for (const [x, z, expected] of [[-172.51, -285.2, 1], [-174.52, -284.67, 1], [-167.91, -286.85, 0]]) {
        land.update({ hero: { x, y: ground(x, z), z }, part: 'forest', lit: [], tick: 1 });
        assert.equal(cut.value, expected);
      }
    });
    await t.test('the west cliff looks out to sea between the grounded trees', () => {
      land.update({ hero: { x: -221, y: 14, z: -224 }, part: 'forest', lit: [], tick: 1 });
      const backdrop = ['forest-rims', 'forest-edge-wall', 'forest-glade-wall', 'forest-trunks-far']
        .map(name => group.getObjectByName(name)).filter(o => o?.visible);
      assert.ok(backdrop.some(o => o.name === 'forest-rims'));
      for (const z of [-229, -224, -220]) {
        const west = new THREE.Raycaster(new THREE.Vector3(-221, 16, z), new THREE.Vector3(-1, 0, 0), 0, 60);
        const hit = west.intersectObjects(backdrop, false)[0];
        assert.ok(!hit, `horizon blocked by ${hit?.object.name} at z=${z}`);
      }
    });
    checkBank(group.getObjectByName('forest-land'));
    checkBank(group.getObjectByName('forest-hill'));
    await t.test('both bridge edges and the spiral landing clear the posts and ropes', () => {
      const deck = group.getObjectByName('forest-decks');
      const ray = new THREE.Raycaster(new THREE.Vector3(), new THREE.Vector3(0, -1, 0), 0, 1.2);
      for (let x = -140; x <= -124; x += .125) {
        for (const z of [-211.35, -211, -210, -209, -208.65]) {
          ray.ray.origin.set(x, 31.8, z);
          assert.equal(ray.intersectObject(deck, false).length, 0, `rail in the way at ${x},${z}`);
        }
      }
      for (let z = -211.75; z <= -210; z += .1) {
        ray.ray.origin.set(-128, 31.8, z);
        assert.equal(ray.intersectObject(deck, false).length, 0, 'approach from the spiral');
      }
    });
    await t.test('low roots do not cover a walker at the cliff or close the bank beyond the bark', () => {
      const isle = LEVELS.isle, roots = group.getObjectByName('forest-roots');
      const ray = new THREE.Raycaster(new THREE.Vector3(), new THREE.Vector3(0, -1, 0), 0, 1.2);
      for (const [x, z] of [[-225, -223], [-210, -259]]) {
        const y = ground(x, z), h = isle.settle({ x, y, z }, .35, {});
        for (const p of [{ x, z }, h]) {
          ray.ray.origin.set(p.x, y + 1.8, p.z);
          assert.equal(ray.intersectObject(roots, false).length, 0, `root at ${p.x},${p.z}`);
        }
      }
      const h = isle.settle({ x: -138, y: ground(-138, -208), z: -208 }, .35, {});
      assert.ok(Math.hypot(h.x + 138, h.z + 208) < .02, 'shoved under the arch');
      // The dry buttress narrows near the ground. Check the same body radius as settle.
      const body = new THREE.Raycaster(new THREE.Vector3(), new THREE.Vector3(), 0, .35);
      function touches({ x, y, z }) {
        for (const height of [.5, 1, 1.6]) for (let i = 0; i < 16; i++) {
          body.ray.origin.set(x, y + height, z);
          body.ray.direction.set(Math.cos(i * Math.PI / 8), 0, Math.sin(i * Math.PI / 8));
          if (body.intersectObject(roots, false).length) return true;
        }
        return false;
      }
      const at = { x: -126, y: ground(-126, -208), z: -208 };
      assert.ok(touches(at), 'dry bank wall has a visible foot');
      assert.ok(!touches(isle.settle({ ...at }, .35, {})), 'body clears the foot after the slide');
    });
    await t.test('the chase eye tests the visible hill on leaving the wood', () => {
      // On the way to the Hearth the hill replaces the wood at x = -72. Its hidden trunks used to
      // stop the chase eye even after the hero crossed that seam (seed 7, portrait).
      const exit = { hero: { x: -71.4, y: 3.24, z: -211.2 }, part: 'forest', lit: [], tick: 2 };
      land.update(exit);
      assert.ok(land.out);
      for (const [x, y, z] of [[-72.6, 5.6, -211.3], [-72.4, 5.4, -211.3], [-71.9, 5.9, -211], [-72.1, 6.2, -211]]) {
        assert.equal(forestView.eyeBlock(x, y, z, exit), '');
      }
      // A vertex of the hill itself still stops the eye.
      const hill = group.getObjectByName('forest-hill').geometry.attributes.position;
      const vertex = new THREE.Vector3();
      for (let i = 0; i < hill.count; i++) {
        vertex.fromBufferAttribute(hill, i);
        if (vertex.y > 5 && vertex.x > -90) break;
      }
      assert.equal(forestView.eyeBlock(vertex.x, vertex.y, vertex.z, exit), 'hill');
      land.update({ hero: { x: 0, y: 14, z: 40 }, part: 'meadow', lit: [], tick: 2 });
    });
    await t.test('the eye finds a way out below the root over the brook', () => {
      // The full grid includes the arch over the pool. The simpler grid in forest-eye-walks does not.
      const run = createRun({ level: 'isle', seed: 7 });
      run.tale.phase = 'isle';
      LEVELS.isle.goTo(run, 'forest', []);
      const eye = eyeFor(LEVELS.isle, [forestView]);
      const tree = group.getObjectByName('forest-great-tree'), bark = tree.material;
      for (const [x, z] of [[-138.26, -212.85], [-138, -218.46]]) {
        const y = LEVELS.isle.land(x, z);
        land.update({ ...run, hero: { x, y, z } });
        assert.equal(tree.material, group.getObjectByName('forest-rims').material);
        for (const yaw of [.3, -.67, -1.07, 2]) {
          Object.assign(run.hero, { x, y, z, px: x, py: y, pz: z, vx: 0, vy: 0, vz: 0, fx: Math.sin(yaw), fz: Math.cos(yaw) });
          const rig = createCamera(), chest = new THREE.Vector3(x, y + 1.2, z);
          rig.resize(1280, 720);
          rig.place(eye, () => y);
          rig.reset(run.hero);
          rig.turn(0, .4 - rig.pitch);
          let close = 0;
          for (let tick = 0; tick < 120; tick++) {
            rig.update(run, x, y, z, 1 / 60, false);
            assert.equal(rig.seen.frame, tick + 1);
            assert.equal(rig.seen.dt, 1 / 60);
            close = rig.camera.position.distanceTo(chest) < 2 ? close + 1 : 0;
            assert.ok(close <= 42, `under the root at ${x},${z}, yaw ${yaw}: over .7 s within 2 m`);
          }
        }
      }
      // Extend the rim cut down to his boots on the way out of the brook (1161),
      // but keep the wood behind his head when he stands against the trunk (1180).
      land.update({ ...run, hero: { x: -142.78, y: 13.62, z: -212.55 } });
      assert.equal(tree.material.userData.uniforms.uBank.value, 1);
      land.update({ ...run, hero: { x: -132.44, y: 14.92, z: -211.27 } });
      assert.equal(tree.material.userData.uniforms.uBank.value, 0);
      land.update({ ...run, hero: { x: -122, y: 14, z: -222 } });
      assert.equal(tree.material, bark);
    });
    await t.test('the missed jump and turn back out of the water keep his feet in frame', () => {
      const { move, at, cam } = spiralAttempt(-129.362575, -205.576837, -.973, 1013);
      move(32, 0, 0, 'turnRight');
      move(24);
      seeBend(group, cam, 89);
      move(48, -.808545, -.588434);
      at(-132.73, -207.60);
      move(30, -.808545, -.588434, 'jump');
      move(15);
      at(-134.96, -208.35);
      move(41, 0, 0, 'turnLeft');
      move(96, -.808550, -.588428, 'run');
    });
    await t.test('the return to the blue lamps, into the trunk and back to the first step', () => {
      const { move, at, cam, h } = spiralAttempt(-125.664074, -197.270447, -2.142, 2845);
      move(35, .540799, -.841152, 'run');
      move(87, -.841152, -.540799, 'run');
      move(54, .841152, .540799);
      move(48, .540799, -.841152);
      at(-126.87, -207.44);
      seeBend(group, cam, 89);
      move(33, -.921018, .389520);
      move(18, -1.310538, -.531498, 'jump');
      move(39, -.389520, -.921018);
      at(-132.58, -210.17);
      seeBend(group, cam, 106);
      move(66, -.122669, -.992448);
      at(-132.44, -211.27);
      seeBend(group, cam, 106);
      move(23, .715827, .698278);
      move(15);
      at(-131.46, -209.79);
      seeBend(group, cam, 89);

      // Continue from his last position, walking the curve up to the bridge.
      for (let tick = 0; tick < 1200 && h.on !== 2902; tick++) {
        const dx = h.x - RAMP.x, dz = h.z - RAMP.z, a = Math.atan2(dz, dx);
        const drift = (Math.hypot(dx, dz) - (RAMP.r0 + RAMP.r1) / 2) * .6;
        move(1, -Math.sin(a) - Math.cos(a) * drift, Math.cos(a) - Math.sin(a) * drift);
        if (tick % 30 === 0) seeBend(group, cam, a * 180 / Math.PI + 8);
      }
      assert.equal(h.on, 2902);
    });
    await t.test('the start of the root meets the bank under both boots', () => {
      // The idle pose straddles the start angle. His centre sets both boots' height:
      // just across the angle the rules return the upper deck, 16 m overhead.
      const x = -131.46, z = -209.79, y = ground(x, z);
      assert.ok(Math.abs(y - 14.04) < .01);
      const ray = new THREE.Raycaster(new THREE.Vector3(), new THREE.Vector3(0, -1, 0), 0, 1.5);
      const meshes = ['forest-ramp-root', 'forest-land'].map(name => group.getObjectByName(name));
      for (const offset of [0, .1, .2, .3]) {
        ray.ray.origin.set(x + offset, y + 1, z);
        const hit = ray.intersectObjects(meshes, false)[0];
        assert.ok(hit && Math.abs(hit.point.y - y) < .15, `step at +${offset}: ${hit?.point.y}`);
      }
    });
    await t.test('steering from the new picture clears the inner wall on the way in', () => {
      // The same keys, now relative to the new picture at the bank, land closer to the wall.
      const { move, at } = spiralAttempt(-131.315, -209.514, -2.923, 4948);
      move(66, -.216612, -.976258);
      at(-132.45, -211.26);
    });
    await t.test('the bow clears the foreground lamp but only play opens the Ember trunk', () => {
      const mesh = group.getObjectByName('forest-glowing');
      assert.ok(mesh.material.userData.sightCut);
      const { uEmber, uSee } = mesh.material.userData.uniforms;
      assert.ok(uSee);
      const ray = new THREE.Raycaster();
      // Wander 7, frames 8286 and 8391. The same draw includes every lamp
      // in the forest. Both occluders must lie within the local cut.
      for (const [tick, x, z, ex, ey, ez] of [
        [9373, -159.201, -196.159, -165.373, 17.699, -192.564],
        [9493, -156.148, -199.187, -159.192, 17.699, -192.396]
      ]) {
        const run = { hero: { x, y: 14, z }, part: 'forest', lit: [], tick, story: { flame: 'taken' } };
        land.update(run);
        const eye = new THREE.Vector3(ex, ey, ez), line = new THREE.Vector3(x, 14.95, z).sub(eye);
        ray.far = line.length();
        ray.set(eye, line.normalize());
        const hit = ray.intersectObject(mesh, false)[0];
        assert.ok(hit, `no foreground at ${tick}`);
        const centre = uEmber.value;
        assert.equal(centre.z, EMBER.ring);
        assert.ok(Math.hypot(hit.point.x - centre.x, hit.point.z - centre.y) < centre.z);
        run.story.flame = 'scene';
        land.update(run);
        assert.equal(uEmber.value.z, 0);
        assert.equal(uEmber.value.w, 0);
        assert.equal(mesh.geometry.attributes.aLamp.getX(hit.face.a), tick === 9373 ? 1 : 0);
        run.story.flameTick = 407;
        land.update(run);
        assert.equal(uEmber.value.z, 0);
        assert.equal(uEmber.value.w, EMBER.ring);
      }
    });
    await t.test('the brook has no steps between the water slices at either end of the pool', () => {
      const water = group.getObjectByName('forest-water');
      const ray = new THREE.Raycaster(new THREE.Vector3(), new THREE.Vector3(0, -1, 0));
      const height = (x, z) => {
        ray.ray.origin.set(x, 30, z);
        return ray.intersectObject(water)[0]?.point.y;
      };
      for (const w of WATER) {
        const x = (w.x0 + w.x1) / 2;
        assert.ok(Math.abs(height(x, (w.z0 + w.z1) / 2) - w.y - .02) < .001);
        if (w !== WATER[0]) {
          assert.ok(Math.abs(height(x, w.z0 - .001) - height(x, w.z0 + .001)) < .001, `water split at z=${w.z0}`);
        }
      }
    });
  } finally { THREE.TextureLoader.prototype.loadAsync = keep; }
});
