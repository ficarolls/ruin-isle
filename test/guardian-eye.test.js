import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createCamera } from '../src/camera.js';
import { createRun, step } from '../src/sim.js';
import { END } from '../src/colossus.js';
import { BOTS, newMemory } from '../src/lab/bots.js';
import { ground, SQUARE, STATUES } from '../src/levels/vigil/land.js';
import { camera, heroPose, vigilShot } from '../src/view/stages/vigil/camera.js';
import { closeStatues, layStatues, statueClearance } from '../src/view/stages/vigil/state.js';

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

function giantHeight(rig, giant) {
  const floor = ground.height(giant.x, giant.z);
  const foot = new THREE.Vector3(giant.x, floor, giant.z).project(rig.camera);
  const head = new THREE.Vector3(giant.x, floor + 9.3, giant.z).project(rig.camera);
  if (foot.z > 1 || head.z > 1 || Math.min(foot.x, head.x) > 1 || Math.max(foot.x, head.x) < -1) return 0;
  return Math.max(0, Math.min(1, head.y) - Math.max(-1, foot.y)) / 2;
}

function median(values) {
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return (sorted[middle] + sorted[Math.ceil(sorted.length / 2) - 1]) / 2;
}

test('guardian eye holds the Keeper over five bots and seeds in all three screen shapes', () => {
  const table = [];
  for (const bot of ['clumsy', 'masher', 'chaser', 'careful', 'skilled']) {
    const summary = screens.map(([w, h]) => ({ bot, screen: `${w}x${h}`, n: 0, shown: 0, cover: 0, longest: 0, inside: 0, lens: 0, turn: 0, swing: 0, heights: [], distances: [], lifts: [], nearBand: 0 }));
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
          // The Keeper as drawn: in the finish the picture flies him to the brow while the rules hold him.
          const cover = hidden(rig.camera.position, heroPose(run, h) ?? h, giant);
          result.n++;
          const gap = Math.hypot(h.x - giant.x, h.z - giant.z);
          // Down on his knee the eye stands back on purpose (its own test in vigil-duels.test.js): not the near band.
          if (!rig.shot.on && !rig.coverSwing && !['wake', 'finish', 'caught', 'dead', 'downed', 'rising'].includes(giant.state)) {
            const at = rig.camera.position, distance = Math.hypot(at.x - h.x, at.z - h.z), lift = at.y - h.y;
            if (gap <= 6) {
              result.heights.push(giantHeight(rig, giant));
              result.distances.push(distance);
              result.lifts.push(lift);
              if (distance >= 8 && distance <= 10 && lift >= 2.8 && lift <= 4) result.nearBand++;
            }
          }
          if (cover) { result.cover++; result.longest = Math.max(result.longest, ++streak[j]); }
          else streak[j] = 0;
          // The end's near shot of the calm head shows the head alone for two seconds (END.head to END.keeper).
          const headAlone = giant.state === 'finish' && giant.stateTick >= END.head && giant.stateTick < END.keeper;
          if (!headAlone) result.shown++;
          if (!headAlone && picture(rig, heroPose(run, h) ?? h)) result.inside++;
          result.lens = Math.max(result.lens, rig.camera.fov);
          // (a scene's whole shot hides the play's eye: it may be set behind it at once, as the end's give-back does)
          const rate = rig.shot.on >= 1 ? 0 : Math.abs(wrap(rig.yaw - prior[j])) / RAD / DT;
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
    console.log(row.bot, row.screen, 'height', median(row.heights).toFixed(3), 'back', median(row.distances).toFixed(3), 'up', median(row.lifts).toFixed(3), 'near band', (row.nearBand / row.heights.length).toFixed(3));
  }
  for (const row of table) {
    const cap = screens.find(([w, h]) => row.screen === `${w}x${h}`)[2];
    const label = `${row.bot} ${row.screen}`;
    console.log(`${label} | ${(100 * row.cover / row.n).toFixed(2)}% | ${(row.longest * DT).toFixed(3)} s | ${(100 * row.inside / row.shown).toFixed(2)}% | ${row.lens.toFixed(1)}° | ${row.turn.toFixed(1)}°/s | ${row.swing.toFixed(1)}°/s`);
    assert.ok(median(row.heights) >= (cap === 84 ? .45 : .55), label + ' giant picture height');
    assert.ok(median(row.distances) >= 8 && median(row.distances) <= 10, label + ' near eye distance');
    assert.ok(median(row.lifts) >= 2.8 && median(row.lifts) <= 4, label + ' near eye height');
    assert.ok(row.nearBand / row.heights.length >= .90, label + ' near eye band');
    assert.ok(row.cover / row.n <= .05, label + ' cover rate');
    assert.ok(row.longest * DT <= .7, label + ' cover duration');
    assert.ok(row.inside / row.shown >= .98, label + ' framing');
    assert.ok(row.lens <= cap + .01, label + ' lens');
    assert.ok(row.turn <= 60 + 1e-6 && row.swing <= 150 + 1e-6, label + ' yaw speed');
  }
});

test('the eye eases out for a distant guardian and comes back into the close band', () => {
  for (const [width, height] of screens) {
    const run = createRun({ level: 'vigil', step: 'colossus' }), hero = run.hero, giant = run.enemies[0];
    Object.assign(hero, { x: 0, y: 0, z: 0, fx: 0, fz: -1 });
    Object.assign(giant, { x: 0, z: -5, state: 'move' });
    const rig = rigFor(run, width, height);
    const update = () => rig.update(run, hero.x, hero.y, hero.z, DT, false);
    const offset = () => [Math.hypot(rig.camera.position.x, rig.camera.position.z), rig.camera.position.y];
    for (let i = 0; i < 180; i++) update();
    for (const [gap, back, lift] of [[16, 14, 6], [5, 8.4, 3.25]]) {
      giant.z = -gap;
      let previous = offset();
      for (let i = 0; i < 360; i++) {
        update();
        const next = offset();
        assert.ok(Math.hypot(next[0] - previous[0], next[1] - previous[1]) / DT <= 3.01, 'eye distance changes softly');
        previous = next;
      }
      assert.ok(Math.abs(previous[0] - back) < .1, 'eye distance settles in its band');
      assert.ok(Math.abs(previous[1] - lift) < .1, 'eye height settles in its band');
    }
  }
});

test('the eye never enters a visible rim statue across three bots and five seeds', () => {
  let approaches = 0;
  for (const bot of ['circler', 'clumsy', 'chaser']) for (const seed of [4, 5, 7, 11, 13]) {
    const run = createRun({ level: 'vigil', step: 'colossus', seed }), memory = newMemory(seed), hero = run.hero;
    const eyes = screens.map(([w, h]) => rigFor(run, w, h));
    for (let i = 0; i < 8000 && run.stepName === 'colossus'; i++) {
      step(run, BOTS[bot](run, memory));
      if (run.stepName !== 'colossus') break;
      for (const rig of eyes) {
        vigilShot(run, rig, hero, DT, false);
        rig.update(run, hero.x, hero.y, hero.z, DT, false);
        const at = rig.camera.position, hidden = closeStatues(STATUES, at, -1);
        approaches += hidden.size;
        const { near, far } = layStatues(STATUES, at, true, -1, 48, hidden);
        for (const index of [...near, ...far]) {
          assert.ok(statueClearance(at, STATUES[index]) >= 3, `${bot} ${seed} tick ${run.tick}: eye near visible statue ${index}`);
        }
      }
    }
    assert.equal(run.stepName, 'king');
  }
  assert.ok(approaches > 0, 'the eye approaches at least one rim statue');
});

test('the guardian walks six metres from its waking bay before reserving a blow', () => {
  const run = createRun({ level: 'vigil', step: 'colossus' }), giant = run.enemies[0];
  while (giant.state === 'wake') step(run);
  const start = Math.hypot(giant.x - SQUARE.x, giant.z - SQUARE.z);
  let tell = false;
  // Whole steps: a start, a step of the loop and a stop, then a turn to the Keeper.
  for (let i = 0; i < 420 && !tell; i++) tell = step(run).some(e => e.type === 'tell' && e.id === giant.id);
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
  // He turns and sets off with whole steps: the weight shifts first, then a foot lands.
  let landed = false;
  for (let i = 0; i < 300 && !(landed && giant.x < 10); i++) landed ||= step(run).some(e => e.type === 'stride' && e.id === giant.id);
  assert.ok(landed && giant.x < 10);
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
