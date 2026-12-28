// The Listener's first part (isle-cave, plan §6): she hears and nothing else. Still in a pocket between the columns he
// is passed by; a noise calls her; a bell struck aside is smashed and leaves her open with her back turned.
import assert from 'node:assert/strict';
import test from 'node:test';
import { step } from '../src/sim.js';
import { whole } from '../src/toys.js';
import { HALL, LISTENER_AT } from '../src/levels/isle/cave/land.js';
import { BELLS } from '../src/levels/isle/cave/toys.js';
import { make } from '../src/levels/isle/cave/noise.js';
import { LISTENER, RINGS, SPEC, fightOf } from '../src/levels/isle/cave/listener.js';
import { caveRun, place } from './cave-run.js';

/** A run in her hall with the seal open: the hero at `at`, inside, so she wakes on the next tick. */
function hall(at) {
  const run = caveRun({ x: 136, z: -297 }, { powers: { hammer: true } });
  run.gates.seal = true;
  run.story.seal.open = true;
  place(run, { ...at, y: HALL.y });
  step(run, {});
  step(run, {});
  return run;
}
const pocket = deg => ({ x: HALL.x + Math.cos(deg * Math.PI / 180) * 9.5, z: HALL.z + Math.sin(deg * Math.PI / 180) * 9.5 });

// In the third part her outside ring crosses the bearing of a noise behind
// the east pillar. The old shorter-side choice reversed 118 times in 133 ticks.
function behindPost() {
  const run = { tick: 10137, story: {} };
  const e = { state: 'move', part: 2, x: 138, z: -307.48, ring: 12, radius: SPEC.radius,
    goal: { x: 133.73306, z: -310.96579, tick: 10120 } };
  return { run, e };
}

function turn(run, e) {
  const x = e.x - HALL.x, z = e.z - HALL.z;
  SPEC.walk(run, e);
  run.tick++;
  return Math.sign(x * (e.z - HALL.z) - z * (e.x - HALL.x));
}

test('the same sound keeps one way around the pillar, including across a restore (tick 10137)', () => {
  let { run, e } = behindPost();
  for (let i = 0; i < 120; i++) {
    if (i === 20) ({ run, e } = JSON.parse(JSON.stringify({ run, e })));
    if (SPEC.target(run, e)) break;
    assert.equal(turn(run, e), -1);
  }
  assert.ok(run.tick > 10157);
  assert.equal(SPEC.target(run, e), e.goal);
  assert.equal(e.goal.around, undefined);
});

test('a new sound can reverse her detour and forgetting it restores her clockwise walk', () => {
  const { run, e } = behindPost();
  for (let i = 0; i < 12; i++) {
    assert.equal(SPEC.target(run, e), null);
    assert.equal(turn(run, e), -1);
  }
  make(run, { x: 133, z: -310, y: HALL.y, r: 30, by: 'hero' });
  run.tick++;
  assert.equal(SPEC.target(run, e), null);
  assert.equal(turn(run, e), 1);
  run.tick += SPEC.forget + 1;
  assert.equal(SPEC.target(run, e), null);
  assert.equal(e.goal, null);
  assert.equal(turn(run, e), -1);
});

test('off the ring, the step past the base of a post does not shove her backwards (tick 10465)', () => {
  const run = { tick: 10465, story: {} };
  const e = { state: 'move', part: 2, x: 118.33, z: -316.25, ring: 12, radius: SPEC.radius,
    goal: { x: 122.9907, z: -317.20257, tick: 10438 } };
  for (let i = 0; i < 150 && !SPEC.target(run, e); i++) {
    assert.equal(turn(run, e), 1);
    for (const b of BELLS) assert.ok(Math.hypot(e.x - b.x, e.z - b.z) >= e.radius + b.column.r);
  }
  assert.ok(SPEC.target(run, e));
});

test('the Listener wakes on her far ring when he is in, the door shut behind him; still in a pocket, she passes him by and never touches him', () => {
  const run = hall(pocket(176)), e = fightOf(run);
  assert.ok(e, 'she woke');
  assert.ok(Math.hypot(e.x - LISTENER_AT.x, e.z - LISTENER_AT.z) < .5, 'on her far ring');
  assert.equal(run.story.listener.shut, true);
  assert.ok(run.solids.some(c => c.name === 'hallDoor'), 'the door shut');
  let nearest = Infinity, told = 0, rings = new Set(), hearts = run.hero.hearts, moved = 0;
  const stood = { x: run.hero.x, z: run.hero.z };
  // Two minutes: both rings, and the change at the spoke between them.
  for (let t = 0; t < 60 * 120; t++) {
    step(run, {});
    moved = Math.max(moved, Math.hypot(run.hero.x - stood.x, run.hero.z - stood.z));
    if (e.state === 'tell') told++;
    nearest = Math.min(nearest, Math.hypot(e.x - run.hero.x, e.z - run.hero.z) - e.radius);
    rings.add(e.ring);
  }
  assert.equal(told, 0, 'no blow at one who makes no sound');
  assert.equal(run.hero.hearts, hearts, 'unhurt');
  assert.ok(nearest < 2 && nearest > .5, `her side passes close (${nearest.toFixed(2)} m from his middle)`);
  assert.deepEqual([...rings].sort(), [...RINGS].sort(), 'both rings walked');
  assert.ok(moved < .01, `never touched where he stands (moved ${moved.toFixed(2)} m)`);
});

test('a run makes her come: near, a blow at the point she heard', () => {
  const run = hall(pocket(176)), e = fightOf(run);
  for (let t = 0; t < 200; t++) step(run, {});
  // Up and down the pocket at the fast run: loud.
  let told = null;
  for (let t = 0; t < 60 * 20 && !told; t++) {
    step(run, { x: t % 120 < 60 ? 1 : -1, z: 0, run: true });
    if (e.state === 'tell') told = e.move;
  }
  assert.ok(told, 'she struck');
  assert.ok(LISTENER.parts[0].moves.includes(told));
});

test('a bell struck aside calls her: she smashes it and stands open, her back to the hall', () => {
  const bell = BELLS[1], run = hall(pocket(176)), e = fightOf(run), seen = [];
  const go = input => { seen.push(...step(run, input)); };
  const to = (p, ticks) => { for (let t = 0; t < ticks; t++) { const d = Math.hypot(p.x - run.hero.x, p.z - run.hero.z); if (d < .25) return; go({ x: (p.x - run.hero.x) / d, z: (p.z - run.hero.z) / d }); } };
  for (let t = 0; t < 130; t++) go({});
  // The hero walks quietly to a bell's column far from her, strikes it once, and walks quietly back into his pocket.
  const side = Math.atan2(bell.z - HALL.z, bell.x - HALL.x) - 2 / 9.5;
  to({ x: HALL.x + Math.cos(side) * 9.5, z: HALL.z + Math.sin(side) * 9.5 }, 900);
  const face = { x: bell.x - run.hero.x, z: bell.z - run.hero.z }, d = Math.hypot(face.x, face.z);
  for (let t = 0; t < 30; t++) go({ x: face.x / d * .05, z: face.z / d * .05, strike: t === 0 });
  assert.ok(seen.some(x => x.type === 'ring' && x.id === bell.id), 'the bell rang');
  to(pocket(176), 900);
  let smash = null;
  for (let t = 0; t < 60 * 20 && !smash; t++) { go({}); smash = seen.find(x => x.type === 'bellSmash'); }
  assert.ok(smash, 'she smashed a bell');
  assert.equal(smash.bell, bell.id, 'the one struck');
  assert.ok(!whole(run, bell));
  assert.equal(e.state, 'open', 'she stands open');
  assert.ok(e.fx * (bell.x - e.x) + e.fz * (bell.z - e.z) > 0, 'facing the bell');
  assert.ok(e.fx * (run.hero.x - e.x) + e.fz * (run.hero.z - e.z) < 0, 'her back to the hero');
});

test('a defeat in her fight: she awake on her ring again, the bells whole; her first part won is not played again', async () => {
  const { LEVELS } = await import('../src/levels/index.js');
  const run = hall(pocket(176)), e = fightOf(run);
  const { breakThing } = await import('../src/toys.js');
  breakThing(run, BELLS[0], 'listener', [], 'listener');
  Object.assign(e, { part: 1, hp: e.maxHp * .6 });
  step(run, {});
  LEVELS.isle.setup(run, 'listener', []);
  const again = fightOf(run);
  assert.ok(again && again !== e, 'she is there again');
  assert.equal(again.part, 1, 'from her second part');
  assert.ok(BELLS.every(b => whole(run, b)), 'the bells whole');
  assert.equal(run.story.listener.shut, false, 'the door open until he is in');
});
