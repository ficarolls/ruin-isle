import assert from 'node:assert/strict';
import test from 'node:test';
import { box, makeGround } from '../src/geometry.js';
import { addEnemy } from '../src/enemies.js';
import { LEVELS } from '../src/levels/index.js';
import { grounds } from '../src/levels/ground.js';
import { createRun, dropPresses, step } from '../src/sim.js';
import { take } from '../src/arsenal.js';
import { TUNING } from '../src/tuning.js';

// A small test yard, not a place of the game: open stone with a wall across it at z = 20.
const WALL = 20;
const ground = makeGround({
  walk: (x, z) => box(x, z, -30, 30, -30, 40),
  colliders: [{ name: 'wall', box: true, x: 0, z: WALL + .5, hx: 30, hz: .5 }]
});
LEVELS.yard = {
  name: 'yard', steps: ['yard'], rules: { jump: true, hearts: false, fire: true, push: .5, arsenal: true }, ...ground,
  start: () => ({ x: 0, z: 0, fx: 0, fz: 1 }), height: () => 0, hole: () => false,
  setup(run) { run.story = { wave: 0 }; }, update() {}, kept: () => ({})
};
// The crowd's rules ask the ground itself about holes, as the vigil's does.
ground.hole = () => false;
grounds.yard = ground;

// Foes that never wake stand where they are put; the small blob stands in for the husk the spear goes through.
const keeper = { ...TUNING.keeper, throw: { ...TUNING.keeper.throw, pierce: ['blob'] } };
const tuning = { ...TUNING, enemy: { ...TUNING.enemy, notice: 0 }, keeper };
// The spear is in hand unless a test says otherwise (keeper-weapons): its hold is the throw these tests are about.
const newRun = (powers = {}, weapon = 'spear') => {
  const run = createRun({ level: 'yard', tuning });
  Object.assign(run.story.powers, powers);
  run.hero.weapon = weapon;
  return run;
};
const foe = (run, x, z, type = 'raider', hp) => {
  const e = addEnemy(run, type, { x, z }, 'sleep', []);
  if (hp) e.hp = e.maxHp = hp;
  return e;
};
const of = (events, type) => events.filter(e => e.type === type);

/** Presses strike and keeps it down `held` ticks (a tap is 1), then lets go; gives every event until `after` more ticks. */
function press(run, held, after = 90, extra = {}) {
  const events = [];
  for (let t = 0; t < held + after; t++) events.push(...step(run, { ...extra, strike: t === 0, hold: t < held }));
  return events;
}
const swingTick = (run, held) => {
  let tick = null;
  for (let t = 0; t < 60 && tick === null; t++) if (of(step(run, { strike: t === 0, hold: t < held }), 'swing').length) tick = t;
  return tick;
};

test('a tap strikes on the same tick as before, whether the press is one tick or a few', () => {
  const at = swingTick(newRun(), 1);
  for (const held of [2, 3, 4, 5]) assert.equal(swingTick(newRun(), held), at, `held ${held}`);
  // Held past the wind-up but under the hold, the cut waits for the release, then comes at once.
  assert.equal(swingTick(newRun(), 9), 9);
});

test('held 12 ticks a press is a tap; held 13 it is a hold', () => {
  const tap = press(newRun(), 12);
  assert.deepEqual(of(tap, 'windup').map(e => e.move), ['thrust']);
  assert.equal(of(tap, 'throw').length, 0);
  const hold = press(newRun(), 13);
  assert.deepEqual(of(hold, 'windup').map(e => e.move), ['thrust', 'throw']);
  assert.equal(of(hold, 'swing').length, 0, 'the tap blow never struck');
  assert.equal(of(hold, 'throw').length, 1);
});

test('the thrown spear flies at the foe, goes through the small ones and sticks in the big one, then bursts', () => {
  const run = newRun();
  const small = [foe(run, 0, 4, 'blob', 100), foe(run, .2, 7, 'blob', 100)];
  const big = foe(run, 0, 12, 'raider', 500), beside = foe(run, 1.2, 12.6, 'blob', 100);
  const events = press(run, 14, 120);
  const hits = of(events, 'hit');
  assert.deepEqual(hits.map(h => h.id), [small[0].id, small[1].id, big.id, beside.id]);
  assert.ok(hits.every(h => h.move === 'throw' && typeof h.y === 'number'));
  assert.equal(hits[2].stuck, true);
  assert.equal(hits[2].damage, keeper.throw.damage * TUNING.fire.damage);
  assert.equal(hits[3].damage, keeper.throw.burst * TUNING.fire.damage, 'the burst catches the husk beside it');
  assert.equal(of(events, 'spearBurst').length, 1);
  assert.equal(run.projectiles.filter(p => p.kind === 'spear').length, 0);
  assert.ok(Math.abs(run.story.charge - 1 / keeper.dawn.hits) < 1e-9, 'one throw is one landed blow');
});

test('the spear stops at a wall and flies no farther than its reach', () => {
  let run = newRun();
  const behind = foe(run, 0, WALL + 2, 'raider', 500);
  let events = press(run, 14, 120);
  assert.equal(of(events, 'hit').length, 0);
  assert.equal(of(events, 'spearEnd')[0].wall, true);
  assert.equal(behind.hp, 500);
  run = newRun();
  run.hero.fz = -1;
  const far = foe(run, 0, -(keeper.throw.range + 2), 'raider', 500);
  events = press(run, 14, 120);
  assert.equal(of(events, 'hit').length, 0);
  assert.ok(of(events, 'spearEnd').length && far.hp === 500);
});

test('the aim takes the biggest foe in the cone, then the nearest', () => {
  const run = newRun();
  const small = foe(run, -1, 6, 'blob', 100), big = foe(run, 2, 14, 'raider', 600);
  const events = press(run, 14, 120);
  assert.equal(of(events, 'throw')[0].target, big.id);
  assert.ok(small);
});

test('held long, three spears of light fan out; held to the longest the throw goes by itself', () => {
  const events = press(newRun(), keeper.throw.volley + 2, 60);
  assert.equal(of(events, 'throw')[0].count, 3);
  assert.equal(of(events, 'throw')[0].move, 'volley');
  // Still down long after: one throw, at the longest hold.
  const run = newRun();
  const late = press(run, 200, 10);
  assert.equal(of(late, 'throw').length, 1);
});

test('with the hammer in hand a hold is the stone crack', () => {
  const run = newRun({}, 'hammer');
  foe(run, 0, 2, 'raider', 500);
  const events = press(run, 14, 60);
  assert.deepEqual(of(events, 'windup').map(e => e.move), ['smash', 'crack']);
  assert.ok(of(events, 'hit').some(h => h.move === 'crack'));
});

test('a pause in the middle of a hold forgets it: no throw comes after', () => {
  const run = newRun();
  for (let t = 0; t < 8; t++) step(run, { strike: t === 0, hold: true });
  dropPresses(run);
  const events = [];
  for (let t = 0; t < 60; t++) events.push(...step(run, { hold: true }));
  assert.equal(of(events, 'throw').length, 0);
  assert.equal(of(events, 'swing').length, 0);
  assert.equal(run.hero.state, 'move');
});

test('without the spear and the hammer the sword is in hand and its hold is still the rising cut', () => {
  const run = newRun({ spear: false, hammer: false }, 'sword');
  const none = press(run, 14, 60);
  assert.deepEqual(of(none, 'windup').map(e => e.move), ['slash', 'launch']);
});

test('a spear meets a thrown block of the guardian at its height and stops there', () => {
  const run = newRun();
  const block = { kind: 'block', id: 999, x: 0, y: 1.6, z: 9, r: .9 };
  run.projectiles.push(block);
  const behind = foe(run, 0, 14, 'raider', 500);
  const events = press(run, 14, 120);
  assert.equal(of(events, 'spearBlock')[0].blockId, 999);
  assert.equal(behind.hp, 500);
  assert.ok(run.projectiles.includes(block), 'the sim leaves the place its own projectiles');
  // High above the spear, the block is not met.
  const over = newRun();
  over.projectiles.push({ kind: 'block', id: 998, x: 0, y: 6, z: 9, r: .9 });
  assert.equal(of(press(over, 14, 120), 'spearBlock').length, 0);
});

test('a foe that flies is struck only at its own height', () => {
  const run = newRun();
  const low = foe(run, 0, 10, 'raider', 500);
  low.y = 1.4;
  const events = press(run, 14, 120);
  assert.ok(of(events, 'hit').some(h => h.id === low.id));
  const high = newRun();
  const up = foe(high, 0, 10, 'raider', 500);
  up.y = 6;
  // Aimed at it, the spear climbs to it.
  assert.ok(of(press(high, 14, 120), 'hit').some(h => h.id === up.id));
});

test('the meadow keeps no hold', () => {
  const run = createRun({ level: 'meadow' });
  step(run, { strike: true, hold: true });
  assert.equal('hold' in run.buttons, false);
  assert.equal(run.hero.pending, undefined);
});

test('the hammer of a hold meets a thrown block under it and says so; a block high above is missed', () => {
  const run = newRun({}, 'hammer');
  foe(run, 0, 2, 'raider', 500);
  run.projectiles.push({ kind: 'block', id: 501, x: .5, y: 1.2, z: 2.2, r: .9 }, { kind: 'block', id: 502, x: 0, y: 7, z: 2, r: .9 });
  const events = press(run, 14, 60);
  const cracks = of(events, 'crack');
  assert.deepEqual(cracks.map(c => c.blockId), [501]);
  assert.ok(Number.isFinite(cracks[0].fx) && Number.isFinite(cracks[0].fz));
});

/** Taps `n` chain blows, each waited to its recovery. */
const strikes2 = (run, n) => { for (let i = 0; i < n; i++) tapBlow(run); };

/** One tap, then the ticks until that tap's own blow has begun and reached its recovery. */
function tapBlow(run) {
  const events = step(run, { strike: true }), began = () => of(events, 'windup').length;
  for (let t = 0; t < 60 && !(began() && run.hero.strikePhase === 'recovery'); t++) events.push(...step(run, {}));
  return events;
}

/** Taps `taps` times (each tap waits for its blow's recovery), then holds the next press `held` ticks. */
function tapsThenHold(run, taps, held = 14, after = 120, extra = {}) {
  const events = [];
  for (let n = 0; n < taps; n++) events.push(...tapBlow(run));
  events.push(...press(run, held, after, extra));
  return events;
}
const crowdTuning = { ...tuning, husk: { ...TUNING.husk } };

test('tap, hold: the rising cut takes him and the foes up; in the air taps are the air chain, a hold the hammer', () => {
  const run = newRun({}, 'sword');
  const e = foe(run, 0, 1.8, 'husk', 400);
  const events = [];
  events.push(...tapsThenHold(run, 1, 14, 0));
  for (let t = 0; t < 30 && !run.hero.air; t++) events.push(...step(run, {}));
  assert.ok(of(events, 'windup').some(w => w.move === 'launch'));
  assert.ok(run.hero.air > 0, 'he is in the air');
  assert.ok(e.juggle > run.tick, 'the husk hangs');
  for (let n = 0; n < 3; n++) events.push(...tapBlow(run));
  const air = of(events, 'windup').map(w => w.move).filter(m => /^air/.test(m));
  assert.deepEqual(air, ['air1', 'air2', 'air3']);
  events.push(...step(run, { weapon: 'hammer' }));
  events.push(...press(run, 14, 80));
  assert.ok(of(events, 'windup').some(w => w.move === 'plunge'), 'the hold in the air is the hammer from the sky');
});

test('tap, tap, hold: the spear storm strikes four times on the spot and carries him on with the last', () => {
  const run = newRun();
  const e = foe(run, 0, 3, 'raider', 1000);
  const events = tapsThenHold(run, 2, 14, 120);
  assert.ok(of(events, 'windup').some(w => w.move === 'storm'));
  const stormHits = of(events, 'hit').filter(h => h.move === 'storm' && h.id === e.id);
  assert.equal(stormHits.length, 5, 'four thrusts and the carry');
  assert.ok(run.hero.z > 3, `carried past the foe, z ${run.hero.z}`);
});

test('tap, tap, hold: the fire wheel turns, walks, draws husks in and throws them out at the end', () => {
  const run = newRun({}, 'sword');
  const near = foe(run, 0, 4, 'husk', 1000);
  near.state = 'move';
  near.avoidUntil = Infinity;
  const start = { x: near.x, z: near.z };
  const events = tapsThenHold(run, 2, 14, 140, {});
  assert.ok(of(events, 'windup').some(w => w.move === 'wheel'));
  const turns = of(events, 'swing').filter(s => s.move === 'wheel').length;
  assert.ok(turns >= 5, `${turns} turns`);
  assert.ok(of(events, 'hit').filter(h => h.move === 'wheel').length >= 3);
  assert.ok(Math.hypot(near.x - start.x, near.z - start.z) > .1, 'the husk moved');
});

test('a roll leaves a blow from the tick after its first contact, not before', () => {
  const tryRoll = after => {
    const run = newRun();
    step(run, { strike: true });
    for (let t = 0; t < 30 && run.hero.contactAt == null; t++) step(run, {});
    const at = run.hero.contactAt;
    for (let t = 0; t < after; t++) step(run, {});
    step(run, { dash: true });
    return { state: run.hero.state, at };
  };
  assert.equal(tryRoll(1).state, 'dash');
  const before = newRun();
  step(before, { strike: true });
  step(before, { dash: true });
  assert.equal(before.hero.state, 'strike', 'in the wind-up the roll waits');
});

test('a blow that meets several foes holds the frame longer', () => {
  const one = newRun();
  foe(one, 0, 1.6, 'raider', 1000);
  press(one, 1, 0);
  let f1 = 0;
  for (let t = 0; t < 20; t++) { step(one, {}); f1 = Math.max(f1, one.freeze); }
  const many = newRun();
  for (const x of [-.8, 0, .8]) foe(many, x, 1.7, 'raider', 1000);
  press(many, 1, 0);
  let f3 = 0;
  for (let t = 0; t < 20; t++) { step(many, {}); f3 = Math.max(f3, many.freeze); }
  assert.ok(f3 > f1, `${f3} > ${f1}`);
});

test('a recording keeps the held button and where the eye looks, and replays a throw', async () => {
  const { createRecorder, replay } = await import('../src/lab/record.js');
  globalThis.window = {};
  try {
    const run = newRun();
    foe(run, 6, 6, 'raider', 500);
    const recorder = createRecorder(run);
    for (let t = 0; t < 90; t++) {
      const order = { strike: t === 0, hold: t < 20, ...(t < 20 ? { ax: .7071, az: .7071 } : {}) };
      recorder.order(run, order, step(run, order));
    }
    const saved = JSON.parse(JSON.stringify(recorder.take()));
    assert.match(saved.orders, /h,0\.7071,0\.7071/);
    assert.equal(replay(saved).same, true);
    assert.ok(run.enemies[0].hp < 500, 'the throw went where the eye looked');
  } finally { delete globalThis.window; }
});

test('the taps before a hold choose: one or none its strong blow, two or more its great finisher', () => {
  // The hammer's slow blow takes a press longer to wait out, so its hold is kept down longer.
  const finish = (weapon, taps) => of(tapsThenHold(newRun({}, weapon), taps, weapon === 'hammer' ? 40 : 14, 60), 'windup').map(w => w.move).at(-1);
  assert.deepEqual(['sword', 'spear', 'hammer'].map(w => finish(w, 1)), ['launch', 'throw', 'crack']);
  assert.deepEqual(['sword', 'spear', 'hammer'].map(w => finish(w, 2)), ['wheel', 'storm', 'smash']);
});

test('a press dropped by a lost power leaves no time behind: the next short press is a tap', () => {
  const run = newRun();
  strikes2(run, 2);
  step(run, { strike: true });                                    // buffered in the whirl's wind-up
  const events = [];
  take(run, 'spear', 0, events);
  for (let t = 0; t < 30; t++) events.push(...step(run, {}));
  const after = press(run, 3, 60);
  assert.ok(!of(after, 'windup').some(w => w.move === 'crack' || w.move === 'throw'), of(after, 'windup').map(w => w.move).join());
});

test('the careful bot throws at a foe far ahead: its hold reaches the rules', async () => {
  const { BOTS, newMemory } = await import('../src/lab/bots.js');
  const run = newRun();
  foe(run, 0, 14, 'raider', 500).state = 'move';
  const memory = newMemory(1), events = [];
  for (let t = 0; t < 120 && !of(events, 'throw').length; t++) events.push(...step(run, BOTS.careful(run, memory)));
  assert.equal(of(events, 'throw').length, 1);
});
