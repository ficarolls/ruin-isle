import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createCamera } from '../src/camera.js';
import { createRun, step } from '../src/sim.js';
import { BOTS, newMemory } from '../src/lab/bots.js';
import { ground, SQUARE, STATUES } from '../src/levels/vigil/land.js';
import { camera, heroPose, vigilShot } from '../src/view/stages/vigil/camera.js';

const RAD = Math.PI / 180, DT = 1 / 60;
const wrap = angle => Math.atan2(Math.sin(angle), Math.cos(angle));
const screens = [[1280, 720, 68], [844, 390, 68], [390, 844, 84]];
const seeds = [3, 5, 7, 11, 13];

function rigFor(run, width, height) {
  const rig = createCamera();
  camera.frame(run);
  rig.place(camera, ground.height);
  rig.resize(width, height);
  rig.body(2.2);
  rig.reset(run.hero);
  return rig;
}

// Same sample as the driver's eye.py, at every step rather than every fifty frames.
function hidden(at, hero, giant) {
  const hx = hero.x - at.x, hz = hero.z - at.z, gx = giant.x - at.x, gz = giant.z - at.z;
  return Math.hypot(gx, gz) < Math.hypot(hx, hz) && Math.abs(wrap(Math.atan2(gx, gz) - Math.atan2(hx, hz))) < 14 * RAD;
}

function picture(rig, hero) {
  return [0.12, 1.1, 2.08].every(y => {
    const p = new THREE.Vector3(hero.x, hero.y + y, hero.z).project(rig.camera);
    return Math.abs(p.x) < 1 && Math.abs(p.y) < 1 && Math.abs(p.z) < 1;
  });
}

test('guardian eye holds the Keeper over five bots and seeds in all three screen shapes', () => {
  const table = [];
  for (const bot of ['clumsy', 'masher', 'chaser', 'careful', 'skilled']) {
    const summary = screens.map(([w, h]) => ({ bot, screen: `${w}x${h}`, n: 0, cover: 0, longest: 0, inside: 0, lens: 0, turn: 0, swing: 0 }));
    for (const seed of seeds) {
      const run = createRun({ level: 'vigil', step: 'colossus', seed }), memory = newMemory(seed), h = run.hero;
      const eyes = screens.map(([w, h]) => rigFor(run, w, h));
      const streak = screens.map(() => 0), prior = eyes.map(rig => rig.yaw);
      for (let i = 0; i < 8000 && run.stepName === 'colossus'; i++) {
        step(run, BOTS[bot](run, memory));
        if (run.stepName !== 'colossus') break;
        const giant = run.enemies.find(e => e.type === 'colossus');
        assert.ok(giant);
        if (!['wake', 'finish'].includes(giant.state) && h.state !== 'fallen')
          assert.ok(Math.hypot(giant.x - h.x, giant.z - h.z) >= giant.radius + run.tuning.hero.radius - 1e-5, `${bot} ${seed} tick ${run.tick}: Keeper in the stone`);
        for (let j = 0; j < eyes.length; j++) {
          const rig = eyes[j], result = summary[j];
          vigilShot(run, rig, h, DT, false);
          rig.update(run, h.x, h.y, h.z, DT, false);
          const cover = hidden(rig.camera.position, h, giant);
          result.n++;
          if (cover) { result.cover++; result.longest = Math.max(result.longest, ++streak[j]); }
          else streak[j] = 0;
          if (picture(rig, heroPose(run, h) ?? h)) result.inside++;
          result.lens = Math.max(result.lens, rig.camera.fov);
          const rate = Math.abs(wrap(rig.yaw - prior[j])) / RAD / DT;
          const key = rig.coverSwing ? 'swing' : 'turn';
          result[key] = Math.max(result[key], rate);
          prior[j] = rig.yaw;
        }
      }
      assert.equal(run.stepName, 'king', `${bot} seed ${seed} finished the guardian scene`);
    }
    table.push(...summary);
  }
  for (const row of table) {
    const cap = screens.find(([w, h]) => row.screen === `${w}x${h}`)[2];
    const label = `${row.bot} ${row.screen}`;
    console.log(`${label} | ${(100 * row.cover / row.n).toFixed(2)}% | ${(row.longest * DT).toFixed(3)} s | ${(100 * row.inside / row.n).toFixed(2)}% | ${row.lens.toFixed(1)}° | ${row.turn.toFixed(1)}°/s | ${row.swing.toFixed(1)}°/s`);
    assert.ok(row.cover / row.n <= .05, label + ' cover rate');
    assert.ok(row.longest * DT <= .7, label + ' cover duration');
    assert.ok(row.inside / row.n >= .98, label + ' framing');
    assert.ok(row.lens <= cap + .01, label + ' lens');
    assert.ok(row.turn <= 60 + 1e-6 && row.swing <= 150 + 1e-6, label + ' yaw speed');
  }
});

test('the guardian walks six metres from its waking bay before reserving a blow', () => {
  const run = createRun({ level: 'vigil', step: 'colossus' }), giant = run.enemies[0];
  while (giant.state === 'wake') step(run);
  const start = Math.hypot(giant.x - SQUARE.x, giant.z - SQUARE.z);
  let tell = false;
  for (let i = 0; i < 300 && !tell; i++) tell = step(run).some(e => e.type === 'tell' && e.id === giant.id);
  assert.ok(tell);
  assert.ok(start - Math.hypot(giant.x - SQUARE.x, giant.z - SQUARE.z) >= 5.8);
});

test('five continuous seconds by the rim reserve a stride toward the middle', () => {
  const run = createRun({ level: 'vigil', step: 'colossus' }), giant = run.enemies[0];
  Object.assign(giant, { x: 10.7, z: 0, px: 10.7, pz: 0, state: 'stuck', stateTicks: 999, rooted: false });
  Object.assign(run.hero, { x: 14, z: 0, y: 0, px: 14, pz: 0 });
  for (let i = 0; i < 299; i++) step(run);
  assert.equal(giant.middle, null);
  step(run);
  assert.ok(giant.middle < 5);
  giant.state = 'move';
  const events = step(run);
  assert.ok(giant.x < 10.7 && events.some(e => e.type === 'stride' && e.id === giant.id));
});

test('the Keeper can turn into cover by hand and the eye leaves that view alone', () => {
  const run = createRun({ level: 'vigil', step: 'colossus' }), giant = run.enemies[0], hero = run.hero;
  Object.assign(giant, { x: 0, z: -4, state: 'move' });
  Object.assign(hero, { x: 0, z: 0, y: 0, fx: 0, fz: -1 });
  const rig = rigFor(run, 1280, 720);
  for (let i = 0; i < 120; i++) rig.update(run, hero.x, hero.y, hero.z, DT, false);
  assert.ok(!camera.cover(run, rig.camera.position));
  rig.turn(Math.PI, 0);
  const yaw = rig.yaw;
  for (let i = 0; i < 180; i++) {
    rig.update(run, hero.x, hero.y, hero.z, DT, false);
    assert.equal(rig.yaw, yaw);
    assert.equal(rig.coverSwing, false);
  }
  assert.ok(camera.cover(run, rig.camera.position));
});

test('stone on the rim and the dead guardian both count as cover', () => {
  const run = createRun({ level: 'vigil', step: 'king' });
  Object.assign(run.story.guardian, { x: 5, z: 0 });
  Object.assign(run.hero, { x: 0, z: 0, y: 0 });
  assert.ok(camera.cover(run, { x: 9, z: 0, y: 4 }));
  Object.assign(run.story.guardian, { x: 16, z: 0 });
  const statue = STATUES.at(-1);
  assert.ok(camera.cover(run, { x: statue.x * 1.2, z: statue.z * 1.2, y: 4 }));
});
