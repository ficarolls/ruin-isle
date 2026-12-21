import assert from 'node:assert/strict';
import test from 'node:test';
import { addEnemy, clearRay, touches } from '../src/enemies.js';
import { LEVELS } from '../src/levels/index.js';
import { STAIRS } from '../src/levels/temple/land.js';
import { createRun, step } from '../src/sim.js';
import { TUNING } from '../src/tuning.js';

const { jump, dash, hero: runner } = TUNING;
const near = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-8, `${actual} ≠ ${expected}`);
const advance = (run, ticks, input) => Array.from({ length: ticks }, () => step(run, input)).flat();

function flat() {
  const run = createRun({ step: 'puzzle', tuning: TUNING });
  const x = 0, z = -6, y = LEVELS.meadow.height(x, z);
  Object.assign(run.hero, { x, z, y, px: x, pz: z, py: y, fx: 1, fz: 0, safe: { x, z } });
  return run;
}

test('a jump rises 1.25 m, lasts 40 ticks, carries 3.67 m at a run, and early and late presses count', () => {
  for (const ramp of [0, runner.ramp]) {
    const run = flat(), { hero } = run;
    advance(run, ramp, { x: 1 });
    const { x, y } = hero;
    let peak = y;
    for (let tick = 1; tick <= jump.air; tick++) {
      const events = step(run, { x: 1, jump: true });
      assert.equal(events.some(e => e.type === 'jump'), tick === 1);
      assert.equal(events.some(e => e.type === 'land'), tick === jump.air);
      assert.equal(hero.air, tick === jump.air ? 0 : tick);
      peak = Math.max(peak, hero.y);
    }
    near(peak - y, 1.25);
    near(hero.y, y);
    near(hero.x - x, (jump.air - (ramp ? 0 : runner.ramp / 2)) * runner.speed / 60);
    if (ramp) assert.equal((hero.x - x).toFixed(2), '3.67');
    assert.ok(!advance(run, jump.air, { jump: true }).some(e => e.type === 'jump'));
    assert.equal(hero.air, 0);
  }

  for (const early of [8, 9]) {
    const run = flat();
    step(run, { jump: true });
    advance(run, jump.air - early - 1);
    assert.ok(!step(run, { jump: true }).some(e => e.type === 'jump'));
    advance(run, early - 1);
    assert.equal(run.hero.air, 0);
    assert.equal(advance(run, 2).filter(e => e.type === 'jump').length, early === 8 ? 1 : 0);
  }

  const run = flat();
  step(run, { jump: true });
  assert.ok(!step(run, { strike: true }).some(e => e.type === 'windup'));
  assert.ok(!advance(run, jump.air - 3).some(e => e.type === 'windup'));
  assert.deepEqual(step(run).map(e => e.type), ['land', 'windup']);

  // Both pressed in the air: the jump goes first, as on the ground.
  const both = flat();
  step(both, { jump: true });
  advance(both, jump.air - 5);
  step(both, { jump: true, strike: true });
  assert.deepEqual(advance(both, 4).map(e => e.type), ['land', 'jump']);
});

test('a sprint jump covers 5.33 m and haste freezes in flight for release and press', () => {
  for (const running of [true, false]) {
    const run = createRun({ level: 'temple' }), { hero } = run;
    Object.assign(hero, { x: 0, z: 7, y: 0 });
    advance(run, 12, { z: -1, run: running });
    const z = hero.z;
    step(run, { z: -1, run: running, jump: true });
    advance(run, jump.air - 1, { z: -1, run: !running });
    assert.equal(hero.air, 0);
    assert.equal(hero.haste, Number(running));
    near(z - hero.z, jump.air * (running ? runner.sprint : runner.speed) / 60);
    step(run, { z: -1, run: !running });
    near(hero.haste, running ? 11 / 12 : 1 / 12);
  }
});

test('air dash keeps haste, travels 3.6 m in 12 ticks and restores ramp in five ticks', () => {
  const run = createRun({ level: 'temple' }), { hero } = run;
  Object.assign(hero, { x: 0, z: 7, y: 0 });
  advance(run, 12, { z: -1, run: true });
  const start = hero.z;
  step(run, { z: -1, run: true, jump: true });
  advance(run, 18, { z: -1 });
  const x = hero.z;
  step(run, { z: -1, dash: true });
  advance(run, dash.airTime - 1, { z: -1 });
  near(x - hero.z, dash.distance);
  assert.equal(hero.roll, false);
  assert.equal(hero.haste, 1);
  advance(run, runner.ramp, { z: -1 });
  assert.equal(hero.ramp, runner.ramp);
  assert.equal(hero.haste, 1);
  step(run, { z: -1 });
  near(hero.vz, -8);
  // A dash at jump tick 19 adds 3.6 m, minus the cost of re-accelerating.
  while (hero.air) step(run, { z: -1 });
  near(start - hero.z, jump.air * 8 / 60 + dash.distance - runner.ramp / 2 * 8 / 60);
  assert.ok(start - hero.z < 8.9);
});

test('the longest flat sprint jump and air dash is measured across all takeoff timings', () => {
  let farthest = 0;
  for (let moment = 1; moment < jump.air; moment++) {
    const run = createRun({ level: 'temple' }), { hero } = run;
    Object.assign(hero, { x: 0, z: 7, y: 0 });
    advance(run, 12, { z: -1, run: true });
    const start = hero.z;
    step(run, { z: -1, jump: true, run: true });
    advance(run, moment - 1, { z: -1 });
    step(run, { z: -1, dash: true });
    advance(run, dash.airTime - 1, { z: -1 });
    for (let i = 0; i < jump.air && hero.air; i++) step(run, { z: -1 });
    assert.equal(hero.air, 0);
    farthest = Math.max(farthest, start - hero.z);
  }
  // The unchanged air dash suspends gravity and resets vertical speed, extending a late jump.
  near(farthest, 9.8);
});

test('one dash in the air keeps the height and a second one waits for the ground', () => {
  const run = flat(), { hero } = run;
  step(run, { jump: true });
  advance(run, 12);
  const y = hero.y;
  assert.ok(step(run, { dash: true }).some(e => e.type === 'dash'));
  assert.equal(hero.airDash, true);
  near(hero.y, y);
  for (let i = 1; i < dash.airTime; i++) {
    step(run);
    near(hero.y, y);
  }
  // Clear the cooldown to exercise the air limit on its own.
  hero.dashCooldown = 0;
  assert.ok(!step(run, { dash: true }).some(e => e.type === 'dash'));
  near(hero.y, y);
  assert.equal(run.buffer.dash, true);
  const events = advance(run, jump.air + 2);
  const land = events.findIndex(e => e.type === 'land');
  assert.ok(land >= 0 && events.findIndex(e => e.type === 'dash') > land);
});

test('the hole takes a walker and gives him back at the edge, a jumper crosses it with reach to spare', () => {
  const { temple } = LEVELS, { lip, north: far } = STAIRS;
  function approach(z) {
    const run = createRun({ level: 'temple' });
    for (let i = 0; run.hero.z > z; i++) {
      assert.ok(i < 3000, `stuck at ${run.hero.z}`);
      step(run, { z: -1 });
    }
    return run;
  }
  function dropsAndReturns(run) {
    const hearts = run.hero.hearts, events = [];
    for (let i = 0; i < 200 && events.length < 2 && run.hero.z > far; i++) {
      events.push(...step(run, { z: -1 }).filter(e => e.type === 'fell' || e.type === 'back'));
    }
    assert.deepEqual(events.map(e => e.type), ['fell', 'back']);
    assert.ok(run.hero.z >= lip && run.hero.z <= lip + 2);
    assert.ok(!temple.hole(run.hero.x, run.hero.z, run));
    assert.equal(run.hero.hearts, hearts);
  }
  dropsAndReturns(approach(lip + 2));

  for (const [lead, rest] of [[1, false], [.3, true]]) {
    const run = approach(lip + lead);
    if (rest) step(run);
    const before = run.hero.z;
    const events = step(run, { z: -1, jump: true }).concat(advance(run, jump.air - 1, { z: -1 }));
    assert.deepEqual(events.filter(e => ['jump', 'land', 'fell'].includes(e.type)).map(e => e.type), ['jump', 'land']);
    assert.ok(run.hero.z < far);
    if (rest) assert.ok(lip - far <= .65 * (before - run.hero.z));
  }

  // Who walked over the edge has the six ticks of grace for a jump, but no dash to save him.
  for (const [late, saved] of [[2, true], [12, false]]) {
    const run = approach(lip);
    advance(run, late, { z: -1 });
    const events = step(run, { z: -1, jump: true, dash: !saved }).concat(advance(run, 60, { z: -1 }));
    assert.equal(events.some(e => e.type === 'jump'), saved);
    assert.equal(events.some(e => e.type === 'fell'), !saved);
    assert.ok(!events.some(e => e.type === 'dash'));
  }

  // Over a wide gap the moment of the dash decides; too low it meets the side of the far lip instead of climbing it.
  const ends = new Set();
  for (const runFast of [false, true]) for (let moment = 1; moment < 60; moment++) {
    const run = createRun({ level: 'temple' }), { hero } = run;
    Object.assign(run.story, { crumble: -60 });
    Object.assign(hero, { z: -55.8, y: temple.height(0, -55.8), haste: Number(runFast), ramp: runFast ? runner.ramp : 0 });
    const events = [];
    for (let i = 0; i < 80 && !events.some(e => e.type === 'land' || e.type === 'fell'); i++) {
      const { y } = hero;
      events.push(...step(run, { z: -1, run: runFast, jump: i === 0, dash: i === moment }));
      if (events.some(e => e.type === 'land')) assert.ok(hero.y - y <= TUNING.fall.depth, `lifted ${hero.y - y} at ${moment}`);
    }
    ends.add(events.at(-1).type);
  }
  assert.deepEqual(ends, new Set(['land', 'fell']));

  for (const [x, z] of [[0, -1], [0, 1], [1, 0]]) {
    const run = approach(lip + .3), start = run.hero.z;
    advance(run, dash.time, { x, z, dash: true });
    if (z < 0) {
      assert.ok(run.hero.z >= lip && run.hero.z < lip + .12);
      dropsAndReturns(run);
    } else {
      near(Math.hypot(run.hero.x, run.hero.z - start), dash.distance);
    }
  }
});

test('a low mark misses a jumper and hits a walker', () => {
  for (const jumping of [false, true]) {
    const run = flat(), { hero } = run;
    const enemy = addEnemy(run, 'blob', { x: hero.x + 1, z: hero.z }, 'recover', []);
    enemy.stateTicks = jump.air;
    const due = 10, cast = run.nextId++;
    Object.assign(enemy, { impact: due, cast });
    run.marks.push({ kind: 'circle', x: hero.x, z: hero.z, r: 1, total: due, due, t: 0,
      id: cast, cast, enemyId: enemy.id, low: true });
    const hearts = hero.hearts;
    step(run, { jump: jumping });
    const events = advance(run, due - 1, { x: -.2 });
    assert.equal(events.find(e => e.type === 'strike').cast, cast);
    assert.equal(events.find(e => e.type === 'hurt')?.cast, jumping ? undefined : cast);
    assert.equal(hero.hearts, hearts - Number(!jumping));
  }
});

test('grace-tick takeoff preserves partial haste', () => {
  const run = createRun({ level: 'temple' }), { hero } = run;
  const z = STAIRS.lip + .05, y = LEVELS.temple.height(0, z);
  Object.assign(hero, { x: 0, z, y, ramp: runner.ramp, haste: .5 });
  step(run, { z: -1, run: true });
  assert.ok(hero.air);
  const haste = hero.haste;
  assert.ok(step(run, { z: -1, jump: true }).some(e => e.type === 'jump'));
  assert.equal(hero.haste, haste);
});

test('air dash lands on rising ground and keeps its 12-tick length through a hole edge', () => {
  const run = createRun({ level: 'temple' }), { hero } = run, ground = LEVELS.temple;
  Object.assign(run.story, { crumble: -58 });
  const z = -55, y = ground.height(0, z);
  // Air dash just above rising land; the crumble is a hole after z=-56.
  Object.assign(hero, { x: 0, z, y: y + .01, air: 2, leap: true, vy: 0, fx: 0, fz: -1 });
  // First verify a landing on rising stairs on an intact section.
  Object.assign(hero, { z: -89, y: ground.height(0, -89) + .01 });
  const events = advance(run, dash.airTime, { z: -1, dash: true });
  assert.ok(events.some(e => e.type === 'land'));
  assert.equal(hero.roll, false);
  assert.equal(hero.stateTick, dash.airTime);
  step(run);
  assert.equal(hero.state, 'move');

  // Air dash lands just before the upper stair hole; grounded strides must stop at its lip.
  Object.assign(hero, { x: 0, z: STAIRS.lip + .4, y: ground.height(0, STAIRS.lip + .4), air: 1, leap: true, dashCooldown: 0, fx: 0, fz: -1 });
  step(run, { z: -1, dash: true });
  advance(run, dash.airTime - 1);
  assert.equal(hero.roll, false);
  assert.equal(hero.stateTick, dash.airTime);
  assert.ok(hero.z >= STAIRS.lip);
  step(run);
  assert.equal(hero.state, 'move');
});

test('air dash protects its first and last tick, even if it lands early', () => {
  for (const lands of [false, true]) for (const age of [1, dash.airTime]) {
    const run = lands ? createRun({ level: 'temple' }) : flat(), { hero } = run;
    if (lands) {
      const z = -89;
      Object.assign(hero, { x: 0, z, y: LEVELS.temple.height(0, z) + .01, air: 2, leap: true, vy: 0 });
    } else step(run, { jump: true });
    const enemy = addEnemy(run, 'raider', { x: hero.x + 1, z: hero.z }, 'recover', []);
    enemy.stateTicks = 10000;
    const due = run.tick + age, cast = run.nextId++;
    const mark = { kind: 'circle', x: hero.x, z: hero.z, r: 6, total: age, due, t: 0, id: cast, cast, enemyId: enemy.id };
    Object.assign(enemy, { impact: due, cast, castHit: false });
    run.marks.push(mark);
    const hearts = hero.hearts;
    const events = step(run, { z: -1, dash: true }).concat(advance(run, age - 1));
    assert.equal(hero.air === 0, lands);
    assert.equal(hero.state, 'dash');
    assert.equal(hero.roll, false);
    assert.equal(hero.stateTick, age);
    assert.ok(touches(mark, hero, run.tuning.hero.radius) && clearRay(run, mark, hero));
    assert.ok(events.some(e => e.type === 'strike' && e.cast === cast));
    assert.ok(!events.some(e => e.type === 'hurt'));
    assert.equal(hero.hearts, hearts);
  }
});
