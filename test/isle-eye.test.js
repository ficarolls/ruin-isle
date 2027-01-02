import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createCamera } from '../src/camera.js';
import { eyeFor } from '../src/view/stages/isle/camera.js';
import { yardHearthView, yardView } from '../src/view/stages/isle/yard/index.js';

import { createRun, step } from '../src/sim.js';
import { floor } from '../src/levels/ground.js';
import { LEVELS } from '../src/levels/index.js';
import { GROUND, TOWER, land, over, CLIFF } from '../src/levels/isle/yard/land.js';

const isleEye = eyeFor(LEVELS.yard, [yardView, yardHearthView]);

/** Flies a run tick by tick with the eye following, as the game does, and checks every picture. */
function fly(run, orders, size, check) {
  const rig = createCamera();
  rig.resize(size[0], size[1]);
  rig.place(isleEye, (x, z) => floor(run, x, z, run.hero.y + .6)?.y ?? null);
  rig.reset(run.hero);
  for (const [order, ticks] of orders) for (let i = 0; i < ticks; i++) {
    step(run, order);
    const h = run.hero;
    rig.update(run, h.x, h.y, h.z, 1 / 60, false);
    check(rig.camera, h, run);
  }
}

/** Whether a straight line from the eye to the hero's chest passes inside the land or a platform. */
function hidden(camera, h, run) {
  const from = camera.position, to = new THREE.Vector3(h.x, h.y + 1, h.z);
  for (let s = .05; s < .95; s += .02) {
    const p = from.clone().lerp(to, s), ground = land(p.x, p.z);
    if (ground !== null && p.y < ground - .05) return true;
    if (p.x > CLIFF.x0 && p.x < CLIFF.x1 && p.z > CLIFF.z0 && p.z < CLIFF.z1 && p.y < CLIFF.top) return true;
    if (LEVELS.yard.platforms(run.tick).some(q => over(q, p.x, p.z) && p.y > q.low + .05 && p.y < q.top - .05)) return true;
  }
  return false;
}

/** Whether the hero is in the picture: his chest, and in a glide his feet and his head too, the whole flier. */
function inView(camera, h) {
  camera.updateMatrixWorld();
  // Leaning into the glide his boots trail about a metre behind and his head is ahead of his feet.
  const points = h.cloak > 30 ? [[-.8, .45], [0, .9], [.5, 1.4]] : [[0, .9]];
  return points.every(([ahead, dy]) => {
    const p = new THREE.Vector3(h.x + h.fx * ahead, h.y + dy, h.z + h.fz * ahead).project(camera);
    return Math.abs(p.x) < .95 && Math.abs(p.y) < .95 && p.z < 1;
  });
}

for (const size of [[1280, 720], [390, 844]]) {
  test(`the eye keeps the whole hero through a fall of 40 m, folded out of a glide, ${size.join('x')}`, () => {
    const run = createRun({ level: 'yard' });
    Object.assign(run.hero, { x: 0, z: 20, y: GROUND + 40, py: GROUND + 40, air: 1, on: null, top: GROUND + 40, fx: 0, fz: -1 });
    let falling = 0;
    fly(run, [[{ x: 0, z: -1, jumpHeld: true }, 40], [{ x: 0, z: -1 }, 300]], size, (camera, h) => {
      if (!h.air || h.cloak) return;
      falling++;
      camera.updateMatrixWorld();
      for (const dy of [.05, .9, 1.6]) {
        const p = new THREE.Vector3(h.x, h.y + dy, h.z).project(camera);
        assert.ok(Math.abs(p.x) < .95 && Math.abs(p.y) < .95 && p.z < 1, `${dy} m of him out of the picture at ${h.y.toFixed(1)} m, falling ${(-h.vy).toFixed(1)} m/s`);
      }
    });
    assert.ok(falling > 60, 'the fall was measured');
  });

  test(`the eye of a glide from the tower stays above the hero and sees him, ${size.join('x')}`, () => {
    const run = createRun({ level: 'yard', from: 'tower' });
    let first = 0;
    fly(run, [[{ x: 0, z: -1 }, 20], [{ x: 0, z: -1, jump: true, jumpHeld: true }, 1], [{ x: .4, z: -1, jumpHeld: true }, 240]], size, (camera, h) => {
      if (!h.air) return;
      assert.ok(inView(camera, h), `hero out of the picture at tick ${h.air}`);
      // A short moment after leaving the tower the eye is over him, and stays there.
      if (h.air > 30) {
        first ||= h.air;
        assert.ok(camera.position.y > h.y + .6, `eye under or level with him at tick ${h.air}: ${camera.position.y.toFixed(2)} vs ${h.y.toFixed(2)}`);
      }
    });
    assert.ok(run.hero.cloak > 0);
  });

  test(`a glide pressed against the tower's face never loses the hero, ${size.join('x')}`, () => {
    const run = createRun({ level: 'yard' });
    Object.assign(run.hero, { x: 0, z: TOWER.z + TOWER.half + 6, y: 30, py: 30, air: 1, on: null, top: 30, fx: 0, fz: -1 });
    fly(run, [[{ x: 0, z: -1, jumpHeld: true }, 300]], size, (camera, h) => {
      assert.ok(inView(camera, h), `hero out of the picture at ${h.z.toFixed(2)}, ${h.y.toFixed(2)}`);
      assert.ok(!hidden(camera, h, run), `hero hidden by the tower at ${h.z.toFixed(2)}, ${h.y.toFixed(2)}`);
    });
    // And the western cliff, flown into from the yard below its top, then along it.
    Object.assign(run.hero, { x: -30, z: 0, y: 12, py: 12, air: 1, on: null, top: 12, fx: -1, fz: 0, cloak: 0 });
    fly(run, [[{ x: -1, z: 0, jumpHeld: true }, 120], [{ x: -1, z: .6, jumpHeld: true }, 120]], size, (camera, h) => {
      if (!h.air) return;
      assert.ok(inView(camera, h), `hero out of the picture at ${h.z.toFixed(2)}, ${h.y.toFixed(2)}`);
      assert.ok(!hidden(camera, h, run), `hero hidden by the tower at ${h.z.toFixed(2)}, ${h.y.toFixed(2)}`);
    });
  });
}

test('a glance cut short in its fade-in fades out from there, never on toward the place first', () => {
  const run = createRun({ seed: 7, level: 'yard' });
  const rig = createCamera();
  rig.resize(1280, 720);
  rig.place(isleEye, (x, z) => floor(run, x, z, run.hero.y + .6)?.y ?? null);
  rig.reset(run.hero);
  const h = run.hero, tick = () => rig.update(run, h.x, h.y, h.z, 1 / 60, false);
  rig.glance(new THREE.Vector3(h.x + 30, h.y + 10, h.z + 30));
  for (let i = 0; i < 2; i++) tick();
  const early = rig.shot.on;
  assert.ok(early > 0 && early < .1, `early ${early}`);
  rig.endGlance();
  let most = 0, ticks = 0;
  while (rig.glancing && ticks < 120) { tick(); most = Math.max(most, rig.shot.on); ticks++; }
  assert.ok(most <= early + 1e-9, `the glance swung on to ${most}`);
  assert.ok(!rig.glancing && rig.shot.on === 0, 'the glance never ended');
  // One left alone holds at full and eases out as before.
  rig.glance(new THREE.Vector3(h.x + 30, h.y + 10, h.z + 30));
  const seen = [];
  for (let i = 0; i < 60 * 4 && rig.glancing; i++) { tick(); seen.push(rig.shot.on); }
  assert.equal(Math.max(...seen), 1);
  assert.ok(seen.length > 60 * 2.5 && seen.length < 60 * 3.5, `${seen.length} ticks`);
});
