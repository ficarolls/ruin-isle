// The great bell's look (isle-shore): struck, the sea runs out and the eye offers the ship lying across the gut and the
// Dawn's gold beyond her from the tower's deck. That one picture says "over her, to there": both ends of the ship and
// the gold stand in it, on a wide and on a tall screen, and the bell gallows hides none of them.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createRun, step } from '../src/sim.js';
import { floor } from '../src/levels/ground.js';
import { LEVELS } from '../src/levels/index.js';
import { createCamera } from '../src/camera.js';
import { eyeFor } from '../src/view/stages/isle/camera.js';
import { shoreView, GALLOWS, cullShoreLand, shorePicture, landGeometry, distantBank } from '../src/view/stages/isle/shore/index.js';
import { makeBodyLand } from '../src/view/stages/isle/hearth/land.js';
import { drawnBody } from '../src/levels/isle/body.js';
import { SECOND, TIMES, step as stepTide } from '../src/levels/isle/shore/tide.js';
import { makeCrest, tide } from '../src/view/stages/isle/shore/water.js';
import { makeTwin } from '../src/view/shadows.js';
import { BELLS, floaterPose, keepShore, notesOf, rampPose, readShore, shore } from '../src/levels/isle/shore/index.js';
import { BOUNDS, FLOATER, HOLE, land, rawLand } from '../src/levels/isle/shore/land.js';
import { FIELD, TIDE_HITS } from '../src/levels/isle/shore/tide-guardian.js';
import { BOTS, newMemory } from '../src/lab/bots.js';
import { FIGHTS } from '../src/lab/fights.js';

const isle = LEVELS.isle, eye = eyeFor(isle, [shoreView]);

test('Narrow Sea: move eye and target equally along the bank, release a transverse view and phase III', () => {
  const r = FIGHTS['tide-1'].setup({ seed: 7 }), e = r.enemies.find(f => f.guard === 'tide');
  Object.assign(r.story.fight, { closed: 1, reached: true, part: 1 });
  e.part = 1;
  const { offsetEye } = shoreView.room(r);
  assert.equal(typeof offsetEye, 'function');
  for (const side of [-1, 1]) {
    const from = { x: 48 + side * 6.37, y: -6, z: -439 };
    const at = { x: 48 + side * 5.65, y: -8, z: -445 };
    const dx = at.x - from.x;
    offsetEye(r, from, at);
    assert.ok(Math.abs(from.x - (48 + side * 5.3)) < 1e-8);
    assert.ok(Math.abs(at.x - from.x - dx) < 1e-8);
    assert.deepEqual([from.y, from.z, at.y, at.z], [-6, -439, -8, -445]);
    const across = { x: 48 + side * 6.37, y: -6, z: -445 };
    const target = { x: 48, y: -8, z: -445 };
    offsetEye(r, across, target);
    assert.deepEqual([across.x, target.x], [48 + side * 6.37, 48]);
  }
  e.part = 2;
  assert.ok(!shoreView.room(r)?.offsetEye);
});

test('Narrow Sea: sample the current head through its parents and clear the window without a live pose', async () => {
  const { syncWallHead } = await import('../src/view/stages/isle/shore/index.js');
  assert.equal(typeof syncWallHead, 'function');
  const root = new THREE.Group(), bone = new THREE.Bone(), out = new THREE.Vector4();
  root.add(bone);
  bone.position.set(.125, 1.5, -.25);
  const fight = { state: 'on', part: 1, closed: 1 };
  for (const side of [-1, 1]) {
    const x = 48 + side * 5.65;
    root.position.set(x, -9, -445);
    const frame = { hero: { x }, heroBones: { mixamorigHead: bone } };
    syncWallHead(out, fight, frame);
    assert.deepEqual(out.toArray(), [x + .125, -7.5, -445.25, side]);
    root.position.z++;
    syncWallHead(out, fight, frame);
    assert.equal(out.z, -444.25);
    for (const [f, pose] of [[null, frame], [fight, {}], [{ ...fight, part: 2 }, frame],
      [{ ...fight, state: 'won' }, frame], [fight, { ...frame, hero: { x: 48 } }]]) {
      out.set(1, 2, 3, 4);
      syncWallHead(out, f, pose);
      assert.deepEqual(out.toArray(), [0, 0, 0, 0]);
    }
  }
});

test('Tide: the moving crest cuts the trench per fragment using the live sea bounds', () => {
  const crest = makeCrest({ columns: 2 }), m = crest.material;
  assert.ok(m.uniforms.uTideCut === tide.uTideCut);
  assert.ok(m.fragmentShader.includes('if (dryTrench(vAt.xz)) discard;'));
  crest.geometry.dispose();
  m.dispose();
});

test('Tide: a protected fighter keeps both shore warnings without losing the surge', () => {
  const r = FIGHTS['tide-1'].setup({ seed: 7 });
  r.hero.air = 1;
  const warn = () => {
    Object.assign(r.story.tide, { phase: 'low', t: TIMES.warn - 1 });
    const events = [];
    shore.script.update(r, events);
    assert.equal(events.filter(a => a.type === 'tide' && a.stage === 'warn').length, 1);
    assert.equal(events.filter(a => a.type === 'surge').length, 1);
    return events.filter(a => a.type === 'say' && a.line === 'waveLine' && a.always).length;
  };
  assert.equal(warn(), 0);
  assert.equal(r.story.warned ?? 0, 0);
  Object.assign(r.hero, { x: 10, px: 10, z: -390, pz: -390 });
  for (const count of [1, 2, 2]) {
    const before = r.story.warned ?? 0;
    assert.equal(warn(), count - before);
    assert.equal(r.story.warned, count);
  }
});

test('the forest screens the moving sea only below the crowns, with room to turn on both boundaries', () => {
  const run = { part: 'forest', hero: { z: -222, cloak: 0 } };
  const far = (phase, height, was = false) => distantBank(run, { position: { y: height } }, phase, was);
  for (const phase of ['low', 'high']) {
    run.hero.z = -222;
    assert.equal(far(phase, 26), true);
    assert.equal(far(phase, 28, true), true);
    assert.equal(far(phase, 30, true), false);
    assert.equal(far(phase, 28), false);
    run.hero.cloak = 1;
    assert.equal(far(phase, 12, true), false);
    run.hero.cloak = 0;
    run.part = 'hearth';
    assert.equal(far(phase, 8, true), false);
    run.part = 'forest';
    run.hero.z = -250;
    assert.equal(far(phase, 18), false);
    assert.equal(far(phase, 18, true), true);
    run.hero.z = -255;
    assert.equal(far(phase, 18, true), false);
  }
  run.hero.z = -214;
  assert.equal(far(undefined, 10), false);
  assert.equal(far('middle', 40), false);
  assert.equal(far('middle', 40, true), true);
});

test('the last body triangles and both beach grids reach the seam without moving the feet or cliffs', () => {
  const body = () => makeBodyLand(() => new THREE.MeshBasicMaterial(), {}).group.getObjectByName('isle-body');
  const bank = body(), ray = new THREE.Raycaster(), z = BOUNDS.z1;
  const down = (mesh, x, at, height) => {
    ray.set(new THREE.Vector3(x, height + .25, at), new THREE.Vector3(0, -1, 0));
    const hit = ray.intersectObject(mesh)[0];
    assert.ok(hit && Math.abs(hit.point.y - height) < .00001, `${x},${at} expected ${height}, saw ${hit?.point.y}`);
  };
  const near = new THREE.Mesh(landGeometry()), far = new THREE.Mesh(landGeometry(true));
  for (const x of [-64.1, -6.2, 1.5, 18.5, 20.4, 21.039626, 22.4, 62.1, 63.7]) {
    for (const dz of [.006436, .7, 1.8]) {
      down(bank, x, z + dz, drawnBody(x, z + dz));
      down(near, x, z - dz, land(x, z - dz));
    }
    const i = Math.floor(x / 2) * 2, h = THREE.MathUtils.lerp(rawLand(i, z), rawLand(i + 2, z), (x - i) / 2);
    down(far, x, z - 1e-7, h);
    const y = drawnBody(x, z), sign = Math.sign(h - y);
    if (Math.abs(h - y) < .00001) continue;
    ray.set(new THREE.Vector3(x, (h + y) / 2, z + .1 * sign), new THREE.Vector3(0, 0, -sign));
    assert.ok(Math.abs(ray.intersectObject(bank)[0]?.distance - .1) < .00001, `open rim at ${x}`);
  }
  for (const mesh of [near, far]) {
    const p = mesh.geometry.attributes.position, edge = new Set();
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), at = p.getZ(i);
      if (x === BOUNDS.x1) assert.equal(p.getY(i), rawLand(x, at));
      if (at === z && x % 2 === 0 && p.getY(i) === Math.fround(rawLand(x, z))) edge.add(x);
    }
    assert.equal(edge.size, 241);
  }
  assert.deepEqual(body().geometry.index.array, bank.geometry.index.array);
});

test('the long coast can miss a diagonal sun box even when it meets each plane, but enter the sunrise box', () => {
  const land = new THREE.BoxGeometry(490, 40, 166).toNonIndexed();
  const mesh = new THREE.Mesh(land);
  mesh.position.z = -417;
  mesh.updateMatrixWorld();
  const sun = new THREE.OrthographicCamera(-26, 26, 26, -26, 1, 150);
  const target = new THREE.Vector3(0, 0, -130);
  const direction = new THREE.Vector3(1, .5, 1).normalize();
  const aim = back => {
    sun.position.copy(target).addScaledVector(direction, back);
    sun.lookAt(target);
    sun.updateProjectionMatrix();
    sun.updateMatrixWorld();
  };
  aim(75);
  const frustum = new THREE.Frustum().setFromProjectionMatrix(
    new THREE.Matrix4().multiplyMatrices(sun.projectionMatrix, sun.matrixWorldInverse));
  assert.ok(frustum.intersectsBox(new THREE.Box3().setFromObject(mesh)));
  cullShoreLand(mesh);
  const draw = (body, expected) => {
    const g = body.geometry;
    g.setDrawRange(3, 3);
    body.onBeforeShadow(null, body, null, sun, g);
    assert.equal(g.drawRange.count, expected);
    body.onAfterShadow(null, body, null, sun, g);
    assert.deepEqual(g.drawRange, { start: 3, count: 3 });
  };
  draw(mesh, 0);
  const twin = makeTwin(mesh, Uint32Array.from([0, 1, 2, 3, 4, 5]));
  mesh.add(twin);
  mesh.updateMatrixWorld();
  draw(twin, 0);
  Object.assign(sun, { left: -150, right: 150, top: 150, bottom: -150, far: 600 });
  aim(280);
  draw(mesh, 3);
  draw(twin, 3);
});

test('the coast tests sight and sunlight separately, before and after its shadow twin and on re-entry', () => {
  const land = new THREE.BoxGeometry(4, 3, 5).toNonIndexed();
  const lit = new THREE.OrthographicCamera(-5, 5, 5, -5, .1, 40);
  lit.position.z = 10;
  lit.updateMatrixWorld();
  const away = lit.clone();
  away.rotation.y = Math.PI;
  away.updateMatrixWorld();
  const dispose = land.dispose;
  const draw = (body, camera, sun) => {
    const g = body.geometry, range = g.drawRange, original = { ...range };
    if (sun) body.onBeforeShadow(null, body, camera, sun, g);
    else body.onBeforeRender(null, null, camera, g);
    const count = range.count;
    if (sun) body.onAfterShadow(null, body, camera, sun, g);
    else body.onAfterRender(null, null, camera, g);
    assert.equal(g.drawRange, range);
    assert.deepEqual(range, original);
    return count;
  };
  for (let i = 0; i < 2; i++) {
    const mesh = new THREE.Mesh(land);
    land.setDrawRange(3, 18);
    cullShoreLand(mesh);
    assert.equal(draw(mesh, away), 0);
    assert.equal(draw(mesh, away, lit), 18);
    assert.equal(draw(mesh, lit), 18);
    assert.equal(draw(mesh, lit, away), 0);
    // The worker hands back its own indexed mesh after the first shadow pass.
    const twin = makeTwin(mesh, Uint32Array.from([0, 1, 2, 3, 4, 5]));
    mesh.add(twin);
    twin.geometry.setDrawRange(3, 3);
    assert.equal(draw(twin, lit, away), 0);
    assert.equal(draw(twin, away, lit), 3);
    twin.visible = false;
    mesh.castShadow = true;
    assert.equal(draw(mesh, away, lit), 18);
    assert.equal(draw(mesh, lit, away), 0);
    land.setDrawRange(0, Infinity);
    assert.equal(draw(mesh, away), 0);
    assert.equal(draw(mesh, lit), Infinity);
    assert.equal(land.dispose, dispose);
    land.dispose();
  }
});

test('away from the shore both draws see the tide of entry without consuming a queued bell', () => {
  const run = createRun({ level: 'isle', seed: 7 }), s = notesOf(run);
  Object.assign(s.tide, { phase: 'high', t: 830, seen: 100, queue: ['low'] });
  s.floater.share = .4;
  const check = tick => {
    run.tick = tick;
    const source = notesOf(run), before = structuredClone(source), expected = structuredClone(source.tide);
    if (expected.seen !== null && tick > expected.seen) stepTide(expected, [], Math.min(tick - expected.seen, 200 * SECOND));
    const view = shorePicture(run);
    assert.deepEqual(view.tide, expected);
    assert.notEqual(view.tide.queue, source.tide.queue);
    assert.deepEqual(view.floater.pose, floaterPose({ tide: expected, floater: source.floater }));
    shoreView.lights(run);
    assert.equal(shorePicture(run).floater.pose, view.floater.pose);
    assert.deepEqual(view.tide, expected);
    assert.deepEqual(source, before);
  };
  for (const tick of [100, 109, 110, 111, 4400, 4900, 13000, 109]) check(tick);
  s.tide.queue.length = 0;
  check(111);
  s.floater.share = .7;
  check(111);
  run.parts.shore.story = readShore(keepShore(s));
  assert.equal(notesOf(run).tide.seen, null);
  check(18000);
  run.story = notesOf(run);
  run.part = 'shore';
  assert.equal(shorePicture(run), run.story);
});

test('the bow light can be asked first after the wave has passed the ship offscreen', () => {
  const run = createRun({ level: 'isle', seed: 7 }), s = notesOf(run);
  Object.assign(s.tide, { phase: 'low', t: 330, seen: 1726 });
  Object.assign(s.floater, { floated: true, share: 1 });
  s.floater.pose = floaterPose(s);
  const before = structuredClone(s);
  const lamp = tick => {
    run.tick = tick;
    return shoreView.lights(run).find(light => light.strength === 1.2);
  };
  const low = lamp(1767);
  assert.equal(low.y, 3.1);
  const high = lamp(8942);
  assert.equal(high.y, 4);
  assert.deepEqual(lamp(8942), high);
  assert.deepEqual(lamp(1767), low);
  assert.deepEqual(s, before);
});

test('before the first visit and after loading, the bow light follows the deck even without a cached pose', () => {
  const run = createRun({ level: 'isle', seed: 7 });
  const first = notesOf(run);
  const lamp = () => shoreView.lights(run).find(light => light.strength === 1.2);
  for (const share of [0, .5, 1]) {
    const saved = keepShore(first);
    saved.floater = { share, floated: share === 1 };
    const s = run.parts.shore.story = share ? readShore(saved) : first;
    assert.equal(s.floater.pose, null);
    const deck = shore.boards(run).find(board => board.pose && !board.fixed).pose;
    const light = lamp();
    assert.ok(light, 'the bow is lit before a shore tick');
    const bowX = deck.x + Math.cos(deck.yaw) * FLOATER.long / 2;
    const bowZ = deck.z + Math.sin(deck.yaw) * FLOATER.long / 2;
    assert.ok(Math.hypot(light.x - bowX, light.z - bowZ) < 1);
    assert.equal(s.floater.pose, null);
  }
  delete run.parts.shore;
  assert.equal(lamp(), undefined);
});

/** He has just struck the great bell from the deck: the ship lies across the gut, the ebb 1 s old. */
function struck() {
  const run = createRun({ level: 'isle', seed: 7 });
  run.tale.phase = 'isle';
  run.lit = ['meadow'];
  isle.goTo(run, 'shore', []);
  const s = notesOf(run);
  for (const g of Object.values(s.groups)) g.state = 'cleared';
  run.enemies = [];
  const x = BELLS.low.x, z = BELLS.low.z + 1.3, y = floor(run, x, z, 20).y;
  Object.assign(run.hero, { x, z, y, px: x, pz: z, py: y, fx: 0, fz: -1, vx: 0, vz: 0, vy: 0, air: 0, top: y, state: 'move', stateTick: 0 });
  Object.assign(s.tide, { phase: 'low', t: 60, queue: [] });
  Object.assign(s.floater, { floated: true, share: 1, pose: null, prev: null });
  return run;
}

/** Whether the segment from a to b crosses the box (slab test). */
function crosses(a, b, box) {
  let t0 = 0, t1 = 1;
  for (const k of ['x', 'y', 'z']) {
    const d = b[k] - a[k], lo = box[k][0], hi = box[k][1];
    if (Math.abs(d) < 1e-9) { if (a[k] < lo || a[k] > hi) return false; continue; }
    let u = (lo - a[k]) / d, v = (hi - a[k]) / d;
    if (u > v) [u, v] = [v, u];
    t0 = Math.max(t0, u); t1 = Math.min(t1, v);
    if (t0 > t1) return false;
  }
  return true;
}

for (const size of [[1280, 720], [390, 844]]) {
  test(`Dark Mouth: see either burst coming after the bite or a Dawn stun, ${size.join('x')}`, () => {
    for (const side of [-1, 1]) {
      const r = FIGHTS['tide-1'].setup({ seed: 7 }), h = r.hero, e = r.enemies.find(f => f.guard === 'tide');
      // Start the seventh bite on the left, the eighth on the right. Run into the coming line.
      const flash = side > 0, z = flash ? -451.27 : -454.47;
      Object.assign(h, { x: 48, px: 48, z: -445, pz: -445 });
      Object.assign(e, { part: 2, hp: e.maxHp / 3, calm: 0, lesson: false });
      Object.assign(e.tide, { side, gulps: flash ? 7 : 6 });
      const rig = createCamera(), p = new THREE.Vector3();
      rig.resize(...size);
      rig.place(eyeFor(isle, [shoreView]), (x, z) => floor(r, x, z, h.y + .6)?.y ?? null);
      rig.reset(h);
      rig.settleTo(Math.PI);
      let stunned = false, warned = 0, hit = false;
      for (let i = 0; i < 300 && !hit; i++) {
        const approach = flash ? e.state === 'stun' && e.stateTick > 20 : i > 120;
        const events = step(r, { power: flash && i === 3, z: approach && h.z > z + .06 ? -1 : 0, run: true });
        rig.update(r, h.x, h.y, h.z, 1 / 60, false);
        rig.camera.updateMatrixWorld();
        if (e.state === 'stun') stunned = true;
        if (e.move !== 'burst') continue;
        if (e.stateTick >= 12 && e.stateTick <= TIDE_HITS.burst - 12) {
          const m = r.marks.find(mark => mark.cast === e.cast);
          p.set(m.x, FIELD.y + 2.4, m.z).project(rig.camera);
          assert.ok(Math.abs(p.x) < .92 && Math.abs(p.y) < .92 && p.z < 1, 'wall at ' + e.stateTick);
          warned++;
        }
        hit = events.some(a => a.type === 'hurt' && a.by === 'guardian');
      }
      assert.deepEqual([stunned, warned, hit], [flash, 25, true]);
    }
  });

  test(`Mother Tide: the eye keeps Tavi in view and finds the other wall before the tail, ${size.join('x')}`, () => {
    const run = FIGHTS['tide-1'].setup({ seed: 7 }), memory = newMemory(7), rig = createCamera();
    const h = run.hero, cam = rig.camera, point = new THREE.Vector3();
    rig.resize(...size);
    rig.place(eye, (x, z) => floor(run, x, z, h.y + .6)?.y ?? null);
    rig.reset(h);
    function visible(x, y, z) {
      point.set(x, y, z).project(cam);
      return Math.max(Math.abs(point.x), Math.abs(point.y), Math.abs(point.z)) < 1;
    }
    let sawBurst = false, sawTail = false;
    for (let i = 0; i < 450; i++) {
      step(run, BOTS.skilled(run, memory));
      rig.update(run, h.x, h.y, h.z, 1 / 60, false);
      cam.updateMatrixWorld();
      assert.ok(visible(h.x, h.y + .86, h.z), 'lost Tavi at tick ' + run.tick);
      const e = run.enemies.find(f => f.guard === 'tide');
      if (e?.state !== 'tell') continue;
      const west = e.tide.side < 0;
      if (e.move === 'burst' && e.stateTick === 0) sawBurst = visible(west ? FIELD.west : FIELD.east, FIELD.y + 2.3, e.z);
      if (e.move === 'tail' && e.stateTick === TIDE_HITS.tail - 18) sawTail = visible(west ? FIELD.east : FIELD.west, FIELD.y + .65, e.aim.z);
    }
    assert.ok(sawBurst, 'the swell must be in view from the start');
    assert.ok(sawTail, 'give him at least .3 s to jump the tail');
  });

  test(`after the great bell the eye shows the ship's two ends and the gold, none behind the gallows, ${size.join('x')}`, () => {
    const run = struck(), rig = createCamera();
    rig.resize(size[0], size[1]);
    rig.place(eye, (x, z) => floor(run, x, z, run.hero.y + .6)?.y ?? null);
    rig.reset(run.hero);
    const s = notesOf(run);
    // The ebb's 6 s: the look must stand by the 3rd (the vista eases in).
    for (let i = 0; i < 3 * 60; i++) { step(run, {}); rig.update(run, run.hero.x, run.hero.y, run.hero.z, 1 / 60, false); }
    assert.ok(s.floater.pose, 'the ship has her pose');
    const cam = rig.camera;
    cam.updateMatrixWorld();
    const pose = s.floater.pose, ends = ['stern', 'bow'].map(end => rampPose(pose, end));
    const points = {
      'ship stern': { x: ends[0].x, y: pose.y + .3, z: ends[0].z },
      'ship bow': { x: ends[1].x, y: pose.y + .3, z: ends[1].z },
      'ship middle': { x: pose.x, y: pose.y + .3, z: pose.z },
      // her keel at both ends: the whole hull over the beam, not her rail alone
      'stern keel': { x: ends[0].x, y: pose.y - 1.2, z: ends[0].z },
      'bow keel': { x: ends[1].x, y: pose.y - 1.2, z: ends[1].z },
      'gold foot': { x: HOLE.x, y: HOLE.y + 1.4, z: HOLE.z },
      'gold shaft': { x: HOLE.x, y: HOLE.y + 8, z: HOLE.z }
    };
    const at = cam.position, where = [];
    for (const [name, p] of Object.entries(points)) {
      const q = new THREE.Vector3(p.x, p.y, p.z).project(cam);
      where.push(`${name} ${q.x.toFixed(2)},${q.y.toFixed(2)}`);
      assert.ok(Math.abs(q.x) < .92 && Math.abs(q.y) < .92 && q.z < 1, `${name} out of the picture (${q.x.toFixed(2)}, ${q.y.toFixed(2)}); eye ${at.x.toFixed(1)},${at.y.toFixed(1)},${at.z.toFixed(1)}`);
      for (const [part, box] of Object.entries(GALLOWS)) {
        assert.ok(!crosses(at, p, box), `${name} behind the gallows' ${part}; eye ${at.x.toFixed(1)},${at.y.toFixed(1)},${at.z.toFixed(1)}; ${where.join('; ')}`);
      }
    }
  });
}

test('outside the pit the portrait descent looks down the same stairs with or without the Dawn', () => {
  const at = { x: 43.05, y: 22.05, z: -432.8 };
  function descent(taken, lift = false) {
    const rig = createCamera();
    rig.camera.aspect = 390 / 844;
    const story = { dawn: taken ? 'taken' : 'lying', fight: { state: 'won', lift } };
    shoreView.shot({ part: 'shore', story, powers: { dawn: taken } }, rig, at);
    const { on, to, at: eye, lens } = rig.shot;
    return { on, direction: to.clone().sub(eye).normalize(), lens };
  }
  const won = descent(true);
  assert.ok(won.on > 0 && won.direction.y < 0 && won.lens > 0);
  assert.deepEqual(descent(false), won);
  assert.equal(descent(true, true).on, 0);
});
