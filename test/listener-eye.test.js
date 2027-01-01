// The eye in a duel with a great foe (src/camera.js): a place's duel shell (`duelShell`, the cave's hall) stands it
// farther back and higher; without one the path is as it was. In the Listener's hall a practised player's minute keeps
// his chest seen: in the picture, not behind the hall's rock, and where her body stands on the line, seen through.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createCamera } from '../src/camera.js';
import { eyeFor } from '../src/view/stages/isle/camera.js';
import { caveView } from '../src/view/stages/isle/cave/index.js';
import { makeBodyLand } from '../src/view/stages/isle/hearth/land.js';
import { makeToys } from '../src/view/toys.js';
import { shared, toon } from '../src/view/light.js';
import { indexOf } from '../src/toys.js';
import { BELLS } from '../src/levels/isle/cave/toys.js';
import { forestView } from '../src/view/stages/isle/forest/index.js';
import { step } from '../src/sim.js';
import { floor } from '../src/levels/ground.js';
import { LEVELS } from '../src/levels/index.js';
import { FIGHTS } from '../src/lab/fights.js';
import { BOTS, newMemory } from '../src/lab/bots.js';
import { HALL, land } from '../src/levels/isle/cave/land.js';

const isle = LEVELS.isle;

test('only the six hall bells get the sight cut in the shared crystal draw', () => {
  const toys = makeToys({ toon, shared, rig: {}, effects: {} }, isle, () => 2);
  const mesh = toys.group.getObjectByName('toys-things');
  const { aSlot, aPart } = mesh.geometry.attributes, things = indexOf(isle).things;
  const bells = new Set(BELLS.map(b => b.id)), marked = new Set();
  for (let i = 0; i < aPart.count; i++) {
    const thing = things[aSlot.getX(i)];
    if (aPart.getX(i) === 2.25) marked.add(thing.id);
    if (thing?.kind === 'cluster') assert.equal(aPart.getX(i), bells.has(thing.id) ? 2.25 : 2);
  }
  assert.deepEqual(marked, bells);
  assert.equal(mesh.material.userData.sightCut, true);
  toys.dispose();
});

test('the eye looking back into the healed hall stays in front of the entrance wall', () => {
  const eye = eyeFor(isle, [caveView]);
  const run = { part: 'cave', tick: 1, hero: { x: 135.79, y: 12, z: -306.10 }, story: { vault: { down: true } } };
  const chest = new THREE.Vector3(run.hero.x, run.hero.y + 1.35, run.hero.z);
  const field = new THREE.Mesh(caveView.shapes()[0].geometry);
  const ray = new THREE.Raycaster();
  for (let yaw = 205; yaw <= 232; yaw++) {
    const a = yaw * Math.PI / 180;
    const back = new THREE.Vector3(-Math.sin(a), Math.tan(eye.pitch), -Math.cos(a)).normalize();
    for (const length of [eye.length, eye.portrait.length]) {
      ray.far = eye.clip(chest, back, length, run);
      ray.set(chest.clone().addScaledVector(back, ray.far), back.clone().negate());
      assert.ok(ray.far > 2, `too close at ${yaw}°`);
      assert.equal(ray.intersectObject(field, false).length, 0, `entrance at ${yaw}°, ${length} m`);
    }
  }
});

test('foothill rocks leave the wreck coast and the hall camera clear', () => {
  const rocks = makeBodyLand(() => new THREE.MeshBasicMaterial(), {}).group.getObjectByName('body-rocks');
  const matrix = new THREE.Matrix4(), centre = new THREE.Vector3();
  assert.equal(rocks.count, 128);
  for (let i = 0; i < rocks.count; i++) {
    rocks.getMatrixAt(i, matrix);
    centre.setFromMatrixPosition(matrix);
    assert.ok(centre.z >= -334, `rock ${i} on the wreck coast`);
    const d = Math.hypot(centre.x - HALL.x, centre.z - HALL.z);
    const k = 1 - matrix.getMaxScaleOnAxis() / d;
    const x = HALL.x + (centre.x - HALL.x) * k, z = HALL.z + (centre.z - HALL.z) * k;
    assert.ok(d > HALL.r && !caveView.soft(x, HALL.y + 5, z, { part: 'cave', hero: HALL }), `rock ${i}`);
  }
});

function fly(run, eye, bot, ticks, each) {
  const rig = createCamera(), memory = newMemory(run.seed ?? 1);
  rig.resize(1280, 720);
  rig.place(eye, (x, z) => floor(run, x, z, run.hero.y + .6)?.y ?? null);
  rig.reset(run.hero);
  const path = [];
  for (let t = 0; t < ticks && run.status === 'play'; t++) {
    step(run, BOTS[bot](run, memory));
    const h = run.hero;
    rig.update(run, h.x, h.y, h.z, 1 / 60, false);
    path.push(rig.camera.position.toArray().map(n => Math.round(n * 1e4) / 1e4));
    each?.(rig, run);
  }
  return path;
}

test('without a duel shell the eye of a duel goes as before: Old Antler\'s path is the same with a hook that gives none', () => {
  const plain = eyeFor(isle, [forestView]), hooked = eyeFor(isle, [forestView, { name: 'none', duelShell: () => null }]);
  const a = fly(FIGHTS.antler.setup({ seed: 3 }), plain, 'careful', 60 * 25);
  const b = fly(FIGHTS.antler.setup({ seed: 3 }), hooked, 'careful', 60 * 25);
  assert.deepEqual(b, a);
});

test('in the Listener\'s hall the duel eye stands farther back than without her shell', () => {
  const shell = eyeFor(isle, [caveView]), none = eyeFor(isle, [{ ...caveView, duelShell: undefined }]);
  const far = (eye) => { let sum = 0, n = 0; fly(FIGHTS['listener-1'].setup({ seed: 2 }), eye, 'careful', 60 * 20, (rig, run) => {
    if (rig.near > .9) { sum += rig.camera.position.distanceTo(new THREE.Vector3(run.hero.x, run.hero.y + 1, run.hero.z)); n++; } }); return sum / Math.max(1, n); };
  assert.ok(far(shell) > far(none) + 1.5, 'farther back with the shell');
});

/** Whether the hero's chest is seen: in the picture, the line to it not through rock, and not through her body unless
 *  the duel's see-through is on. */
function seen(rig, run) {
  const h = run.hero, chest = new THREE.Vector3(h.x, h.y + 1.1, h.z), cam = rig.camera;
  cam.updateMatrixWorld();
  const p = chest.clone().project(cam);
  if (!(Math.abs(p.x) < 1 && Math.abs(p.y) < 1 && p.z < 1)) return false;
  const e = run.enemies.find(f => f.guard === 'listener');
  for (let s = .03; s < .97; s += .02) {
    const q = cam.position.clone().lerp(chest, s), g = land(q.x, q.z);
    if (Math.hypot(q.x - HALL.x, q.z - HALL.z) < HALL.r - .5 && g !== null && q.y < g - .05) return false;
    if (e && rig.see < .5 && q.y < (e.y ?? HALL.y) + 4.5) {
      const u = Math.max(-3.5, Math.min(3.5, (q.x - e.x) * e.fx + (q.z - e.z) * e.fz));
      if (Math.hypot(q.x - (e.x + e.fx * u), q.z - (e.z + e.fz * u)) < e.radius + .8) return false;
    }
  }
  return true;
}

test('the hall caps the summed automatic turn from reset, across pi and out of close, while the hand turns freely', () => {
  const run = FIGHTS['listener-1'].setup({ seed: 7 }), h = run.hero;
  const e = run.enemies.find(f => f.guard === 'listener');
  const rig = createCamera();
  rig.resize(1280, 720);
  rig.place(eyeFor(isle, [caveView]), () => HALL.y);
  Object.assign(h, { x: HALL.x, z: HALL.z + 8, fx: 0, fz: 1 });
  function tick() {
    const before = rig.yaw;
    rig.update(run, h.x, h.y, h.z, 1 / 60, false);
    const delta = rig.yaw - before;
    const rate = Math.atan2(Math.sin(delta), Math.cos(delta)) * 60 * 180 / Math.PI;
    assert.ok(Math.abs(rate) <= 80.001, `turn ${rate}°/s`);
    return rate;
  }
  for (let trial = 0; trial < 2; trial++) {
    rig.reset(h);
    Object.assign(e, { x: HALL.x - 11, z: HALL.z - 6, fx: 1, fz: 0 });
    assert.ok(tick() < 0 && rig.near < .01);
    rig.yaw = Math.PI - .001;
    assert.ok(tick() > 0 && rig.yaw < 0);
    Object.assign(e, { x: HALL.x + 2, z: HALL.z });
    for (let i = 0; i < 100; i++) tick();
    assert.ok(rig.near > .9);
    Object.assign(e, { x: HALL.x - 11, z: HALL.z - 6 });
    for (let i = 0; i < 180; i++) tick();
    assert.ok(rig.near < .1);
    const before = rig.yaw;
    rig.turn(1, 0);
    tick();
    assert.ok(Math.abs(Math.sin(rig.yaw - before) + Math.sin(1)) < 1e-6);
  }
});

test('a practised player\'s minute with the Listener: his chest seen in 90 % of the frames, never hidden 1 s', () => {
  const run = FIGHTS['listener-1'].setup({ seed: 7 });
  let frames = 0, shown = 0, gap = 0, worst = 0, previous, peak = 0;
  fly(run, eyeFor(isle, [caveView]), 'skilled', 60 * 60, (rig, r) => {
    if (previous != null) {
      const delta = rig.yaw - previous;
      peak = Math.max(peak, Math.abs(Math.atan2(Math.sin(delta), Math.cos(delta))) * 60 * 180 / Math.PI);
    }
    previous = rig.yaw;
    frames++;
    if (seen(rig, r)) { shown++; gap = 0; } else worst = Math.max(worst, ++gap);
  });
  console.log(`listener eye: seen ${(100 * shown / frames).toFixed(1)} % of ${frames}, longest hidden ${worst} ticks, peak turn ${peak.toFixed(2)}°/s`);
  assert.ok(peak <= 80.001, `auto turn ${peak}°/s`);
  assert.ok(shown / frames >= .9, `seen in ${(100 * shown / frames).toFixed(1)} % of ${frames}`);
  assert.ok(worst < 60, `hidden at most ${worst} ticks in a row`);
});

test('the healed Listener is one body when turned aside and out of the sightline only after lighting', async () => {
  const { restingFade } = await import('../src/view/stages/isle/cave/index.js');
  const run = { part: 'cave', hero: { x: 128, y: 12, z: -319.4 }, story: { listener: { mode: 'healed' } }, lit: [] };
  const eye = { x: 128, y: 15, z: -312 };
  assert.equal(restingFade(run, eye), 0);
  run.lit.push('cave');
  assert.equal(restingFade(run, eye), 1);
  assert.ok(restingFade(run, { ...eye, z: -309 }));
  for (const side of [{ x: 136, z: -319.4 }, { x: 127, z: -327 }, { x: 128, y: 50, z: -314 }])
    assert.equal(restingFade(run, { ...eye, ...side }), 0);
  for (const dir of [-1, 1]) {
    let last = 1;
    for (let i = 0; i <= 90; i++) {
      const a = i * Math.PI / 180;
      const fade = restingFade(run, { x: 128 + dir * 7 * Math.sin(a), y: 15.7, z: -319.4 + 7 * Math.cos(a) });
      assert.ok(Math.abs(fade - last) < .07);
      last = fade;
    }
    assert.equal(last, 0);
  }
  run.hero.z = -315.55;
  const touch = restingFade(run, { x: 128, y: 15.7, z: -322.78 });
  assert.ok(touch > .7 && touch < .9);
  run.story.listener.mode = 'fight';
  assert.equal(restingFade(run, eye), 0);
});

test('by the beam\'s first prism the eye stops before the drawn corner of the tunnel, not behind it', async () => {
  const { caveView, underDrawn } = await import('../src/view/stages/isle/cave/index.js');
  // Where the hour's bot stood with the whole picture wall: the hero at the prism, the eye back up the tunnel.
  const hero = { x: 149, y: 10, z: -259.5 }, eye = { x: 151.81, y: 13.7, z: -252.84 };
  const on = f => [hero.x + (eye.x - hero.x) * f, hero.y + 1.35 + (eye.y - hero.y - 1.35) * f, hero.z + (eye.z - hero.z) * f];
  assert.ok(!caveView.eyeBlock(...on(0), null), 'free at his chest');
  const first = Array.from({ length: 51 }, (_, i) => i / 50).find(f => caveView.eyeBlock(...on(f), null));
  assert.ok(first > .4 && first < .95, `the line meets the drawn rock at ${first}`);
  assert.ok(underDrawn(...on(first)));
});
