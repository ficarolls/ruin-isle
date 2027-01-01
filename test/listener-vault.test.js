// The Listener's second and third parts: fixed aim, the ice and the vault.
import assert from 'node:assert/strict';
import test from 'node:test';
import { choose } from '../src/arsenal.js';
import { LEVELS } from '../src/levels/index.js';
import { keepIsle } from '../src/story.js';
import { createRun, step } from '../src/sim.js';
import { ICE, LAST, WARN } from '../src/levels/isle/cave/vault.js';
import { make } from '../src/levels/isle/cave/noise.js';
import { BELLS } from '../src/levels/isle/cave/toys.js';
import { HALL, SPOTS, SUN } from '../src/levels/isle/cave/land.js';
import { harm } from '../src/harm.js';
import { breakThing } from '../src/toys.js';
import { fightOf } from '../src/levels/isle/cave/listener.js';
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

function aimAt(run, part, goal, last) {
  const e = fightOf(run);
  Object.assign(e, { part, hp: e.maxHp * (3 - part) / 3, calm: 0, state: 'move', last, x: HALL.x, z: HALL.z, goal: { ...goal, tick: run.tick } });
  step(run, {});
  return e;
}

test('the careful player carries a cut into the spear and hammer while she is open', async () => {
  const { listenerOrder } = await import('../src/lab/cave.js');
  const run = hall({ x: HALL.x, z: HALL.z + 2.7 }), e = fightOf(run);
  Object.assign(e, { part: 1, hp: e.maxHp * .6, x: HALL.x, z: HALL.z, state: 'open', stateTick: 0, stateTicks: 150 });
  const memory = {}, blows = [];
  for (let t = 0; t < 140 && blows.length < 4; t++) {
    for (const event of step(run, listenerOrder(run, memory, 'careful'))) {
      if (event.type === 'hit' && event.id === e.id) blows.push(event.move);
    }
  }
  assert.deepEqual(blows, ['cut', 'cut', 'whirl', 'smash']);
});

test('a practiced lure allows for movement between the command and the audible swing', async () => {
  const { listenerOrder } = await import('../src/lab/cave.js');
  const run = hall({ x: HALL.x, z: HALL.z + 6.6 }), e = fightOf(run);
  for (const bell of BELLS) breakThing(run, bell, 'listener', [], 'listener');
  Object.assign(e, { part: 1, hp: e.maxHp * .6, x: HALL.x, z: HALL.z, calm: 0 });
  const memory = {};
  const approach = listenerOrder(run, memory, 'careful');
  assert.ok(!approach.strike && approach.z < 0);
  for (let t = 0; t < 60 && e.state !== 'tell'; t++) step(run, listenerOrder(run, memory, 'careful'));
  assert.equal(e.state, 'tell');
  assert.equal(e.ears.by, 'hero');
  // A telegraph takes priority even if a second has passed since the lure.
  memory.listener.lured = run.tick - 60;
  assert.equal(listenerOrder(run, memory, 'careful'), null);
});

test('after a miss she checks a repeated lure halfway, then listens for a fresh sound', () => {
  const at = { x: HALL.x, z: HALL.z + 6.5, y: HALL.y };
  const run = hall(pocket(176)), e = aimAt(run, 1, at, 'charge');
  assert.equal(e.move, 'beam');
  for (let t = 0; t < 120 && e.state === 'tell'; t++) step(run, {});
  assert.equal(e.state, 'open');
  for (let t = 0; t < 125 && e.state === 'open'; t++) step(run, {});
  make(run, { ...at, r: 7, by: 'hero' });
  for (let t = 0; t < 65; t++) {
    step(run, {});
    assert.equal(e.state, 'move');
  }
  assert.ok(Math.abs(e.z - HALL.z - 3.25) < .001);
  assert.ok(e.listenUntil > run.tick);
  make(run, { ...at, x: HALL.x + 4, r: 7, by: 'hero' });
  step(run, {});
  assert.equal(e.state, 'tell');
  assert.equal(e.aim.x, HALL.x + 4);
});

test('anger rings her bells and fans three narrow fronts from the sound she heard', () => {
  const run = hall(pocket(176)), e = fightOf(run);
  const events = [];
  harm(run, e, { way: 'blow', by: 'hero', amount: 1e5 }, events);
  for (let i = 0; i < 165 && !e.part; i++) events.push(...step(run, {}));
  assert.equal(e.part, 1);
  assert.equal(events.filter(x => x.type === 'ring').length, 6);
  aimAt(run, 1, { x: HALL.x, z: HALL.z + 10 }, 'charge');
  assert.equal(e.move, 'beam');
  const rays = run.marks.filter(m => m.enemyId === e.id);
  assert.deepEqual(rays.map(m => m.due - run.tick), [44, 58, 72]);
  assert.deepEqual(rays.map(m => Math.round(Math.atan2(m.fx, m.fz) * 180 / Math.PI)), [-40, 0, 40]);
  assert.ok(rays.every(m => m.length === 18 && m.width === .6));
  const before = rays.map(m => m.fx);
  for (let i = 0; i < 20; i++) step(run, { x: 1, run: true });
  assert.deepEqual(rays.map(m => m.fx), before);
});

test('her charge shakes the ice for 40 ticks before one heavy hit, even if the bell was already broken', () => {
  const run = hall(pocket(176)), bell = ICE[0];
  breakThing(run, bell, 'listener', [], 'listener');
  const e = aimAt(run, 1, bell, 'beam');
  assert.equal(e.move, 'charge');
  for (let i = 0; i < 60; i++) step(run, {});
  const v = run.story.vault, hp = e.hp;
  assert.equal(v.loose.length, 1);
  assert.equal(v.loose[0].due - run.tick, WARN);
  for (let i = 1; i < WARN; i++) step(run, {});
  assert.equal(e.hp, hp);
  step(run, {});
  assert.equal(e.state, 'stun');
  assert.equal(e.stateTicks, 150);
  assert.ok(v.cracked && e.hp < hp);
  assert.equal(v.loose.length, 0);
});

test('the hero can escape the ice during the warning, or lose two hearts at its edge', () => {
  for (const stay of [true, false]) {
    const run = hall(pocket(176)), bell = ICE[0];
    aimAt(run, 1, bell, 'beam');
    for (let i = 0; i < 60; i++) step(run, {});
    const hearts = run.hero.hearts;
    if (stay) place(run, { x: bell.x + 2, z: bell.z, y: HALL.y });
    for (let i = 0; i < WARN; i++) step(run, {});
    assert.equal(run.hero.hearts, hearts - (stay ? 2 : 0));
  }
});

function lastPart() {
  const run = hall(pocket(176)), e = fightOf(run);
  Object.assign(e, { part: 1, hp: e.maxHp / 2 });
  harm(run, e, { way: 'blow', by: 'hero', amount: 1e5 }, []);
  for (let t = 0; t < 170 && e.part !== 2; t++) step(run, {});
  assert.equal(e.part, 2);
  assert.ok(run.story.vault.standing);
  return run;
}

test('a shoulder pressed against the shut door cannot push the hero back into her body (seed 6)', () => {
  const run = hall(pocket(176)), e = fightOf(run);
  Object.assign(e, { part: 1, state: 'open', stateTick: 0, stateTicks: 90,
    x: 131.237, z: -302.506, fx: Math.SQRT1_2, fz: Math.SQRT1_2 });
  place(run, { x: 132.27, z: -301.35, y: HALL.y });
  for (let t = 0; t < 12; t++) {
    step(run, {});
    assert.ok(run.story.listener.shut);
    assert.ok(Math.hypot(e.x - run.hero.x, e.z - run.hero.z) >= e.radius + run.tuning.hero.radius - 1e-6);
  }
});

test('the last prop draws the hammer only at the start of a chain, in reach and in front', () => {
  const run = lastPart(), { hero } = run;
  const near = { x: LAST.x + 2, y: HALL.y, z: LAST.z };
  place(run, near);
  Object.assign(hero, { fx: -1, fz: 0 });
  const normal = choose(run, { index: 1 }).name;
  assert.equal(choose(run).name, 'smash');
  assert.equal(choose(run, { running: true }).name, 'lunge');
  assert.equal(choose(run, { rolled: true }).name, 'lunge');
  assert.equal(choose(run, { air: true }), null);
  hero.fx = 1;
  assert.equal(choose(run).name, 'cut');
  assert.equal(choose(run, { index: 1 }).name, normal);
  hero.fx = -1;
  place(run, { ...near, x: LAST.x + 6 });
  assert.equal(choose(run).name, 'cut');
  place(run, near);
  run.powers.hammer = false;
  assert.equal(choose(run).name, 'cut');
  run.powers.hammer = true;
  run.solids = run.solids.map(p => ({ ...p, hammer: false }));
  assert.equal(choose(run).name, 'cut');
});

test('the careful player circles the last pillar and topples it towards her', async () => {
  const { listenerOrder } = await import('../src/lab/cave.js');
  const run = lastPart(), e = fightOf(run), memory = {};
  Object.assign(e, { x: SUN.x, z: SUN.z, state: 'open', stateTick: 0, stateTicks: 500 });
  place(run, { x: LAST.x + 1.8, z: LAST.z, y: HALL.y });
  const v = run.story.vault, hearts = run.hero.hearts;
  for (let t = 0; t < 300 && !v.down; t++) step(run, listenerOrder(run, memory, 'careful'));
  assert.equal(v.hits, 2);
  assert.ok(v.down && v.cracked);
  assert.equal(run.hero.hearts, hearts);
});

test('before memory two: two real hammer blows fell the column away from him; no third blow draws it', () => {
  const run = lastPart(), e = fightOf(run), v = run.story.vault;
  Object.assign(e, { x: SUN.x, z: SUN.z, state: 'open', stateTick: 0, stateTicks: 500 });
  assert.ok(!run.arts.plunge);
  place(run, { x: LAST.x - 2, z: LAST.z, y: HALL.y });
  Object.assign(run.hero, { fx: 1, fz: 0 });
  for (let hit = 1; hit <= 2; hit++) {
    step(run, { x: .05, strike: true });
    assert.equal(run.hero.move?.name, 'smash');
    for (let i = 0; i < 90 && v.hits < hit; i++) step(run, {});
    assert.equal(v.hits, hit);
    if (hit === 1) for (let i = 0; i < 80; i++) step(run, {});
  }
  const fall = v.loose.find(m => m.what === 'column');
  assert.ok(fall.fx > .99 && fall.length === 14 && fall.width === 1.2);
  step(run, {});
  assert.ok(!run.solids.some(c => c.hammer));
  assert.notEqual(choose(run).name, 'smash');
  // Walking under it after the blow still carries the warning from the second strike.
  place(run, { x: LAST.x + 4, z: LAST.z, y: HALL.y });
  const events = [];
  for (let t = 0; t < 60 && !v.down; t++) events.push(...step(run, {}));
  assert.deepEqual(events.find(x => x.type === 'peril'), { type: 'peril', source: 'column', id: fall.id, since: fall.at });
  assert.equal(run.tick - fall.at, WARN);
  assert.ok(v.down);
  assert.equal(run.tick, fall.due);
  assert.ok(e.hp < e.maxHp / 3);
  assert.ok(v.face && e.state === 'open');
});

test('a fatal fall saves the win on the impact tick, before the awakening', () => {
  const run = lastPart(), e = fightOf(run), v = run.story.vault;
  Object.assign(e, { x: SUN.x, z: SUN.z, hp: 1, state: 'open', stateTick: 0, stateTicks: 500 });
  v.loose.push({ what: 'ice', kind: 'circle', x: e.x, z: e.z, r: 3,
    id: run.nextId++, amount: 2, at: run.tick + 1 - WARN, due: run.tick + 1 });
  const events = step(run, {});
  assert.equal(e.state, 'finale');
  assert.ok(run.story.listener.won);
  assert.ok(events.some(x => x.type === 'save' && x.why === 'guardian'));
  assert.ok(!events.some(x => x.type === 'awake'));
});

test('the fall that wins the fight spares the hero under it; one that does not win still hits him', () => {
  for (const wins of [true, false]) {
    const run = lastPart(), e = fightOf(run), v = run.story.vault;
    Object.assign(e, { x: SUN.x, z: SUN.z, hp: wins ? 1 : e.hp, state: 'open', stateTick: 0, stateTicks: 500 });
    place(run, { x: SUN.x + 2, z: SUN.z, y: HALL.y });
    run.hero.hearts = 2;
    v.loose.push({ what: 'column', kind: 'line', x: LAST.x, z: LAST.z, fx: 1, fz: 0, length: 14, width: 1.2,
      id: run.nextId++, amount: 2, at: run.tick + 1 - WARN, due: run.tick + 1 });
    step(run, {});
    assert.equal(e.state === 'finale', wins);
    assert.equal(run.hero.hearts, wins ? 2 : 0);
  }
});

test('between her first parts she rushes to the rim round the pillars, never through one', () => {
  for (let deg = 190; deg <= 222; deg += 4) for (const r of [6.2, 7.3]) {
    const a = deg * Math.PI / 180, from = { x: HALL.x + Math.cos(a) * r, z: HALL.z + Math.sin(a) * r };
    const gapOf = e => Math.min(...BELLS.map(b => Math.hypot(e.x - b.column.x, e.z - b.column.z) - b.column.r - e.radius));
    if (gapOf({ ...from, radius: 1.2 }) < .05) continue;      // she never stands inside a pillar
    const run = hall(pocket(176)), e = fightOf(run);
    Object.assign(e, { ...from, part: 1, hp: e.maxHp / 2 });
    harm(run, e, { way: 'blow', by: 'hero', amount: 1e5 }, []);
    Object.assign(e, from);
    for (let t = 0; t < 170 && e.part !== 2; t++) {
      step(run, {});
      assert.ok(gapOf(e) > -.1, `from ${deg} degrees, ${r} m: ${gapOf(e).toFixed(2)} at tick ${t}`);
    }
    assert.ok(Math.abs(Math.hypot(e.x - HALL.x, e.z - HALL.z) - 13.6) < .5);
  }
});

test('four shards fall around the original sound even as the hero runs away', () => {
  const run = hall(pocket(176)), e = fightOf(run);
  for (let seed = 1; seed < 30 && e.move !== 'shards'; seed++) {
    run.seed = seed;
    run.marks = [];
    aimAt(run, 2, { x: HALL.x, z: HALL.z + 9 }, 'beam');
  }
  assert.equal(e.move, 'shards');
  const marks = run.marks.filter(m => m.cast === e.cast);
  assert.deepEqual(marks.map(m => [m.total, m.x - e.aim.x, m.z - e.aim.z]), [[50, 0, 0], [62, -2.5, 0], [74, 2.5, 0], [86, 0, -2.5]]);
});

test('without the hammer she breaks the vault herself, reaches the light and stays there after loading', () => {
  const run = lastPart(), e = fightOf(run), events = [];
  // Start behind the eastern pillar, where a turn inside the ring alone cannot clear it.
  Object.assign(e, { x: 138.41, z: -308.14 });
  run.arts.counter = true;
  run.parts.meadow.done = true;
  harm(run, e, { way: 'blow', by: 'hero', amount: 1e5 }, events);
  for (let i = 0; i < 10; i++) events.push(...step(run, {}));
  assert.equal(e.state, 'finale');
  assert.ok(run.story.listener.won);
  const saved = JSON.parse(JSON.stringify(keepIsle(run)));
  const x = run.hero.x;
  for (let i = 0; i < 360 && e.state !== 'awake'; i++) {
    events.push(...step(run, { x: .5 }));
    for (const { column } of BELLS) {
      assert.ok(Math.hypot(e.x - column.x, e.z - column.z) >= e.radius + column.r - 1e-6);
    }
  }
  assert.ok(Math.abs(run.hero.x - x) > 1);
  assert.equal(e.state, 'awake');
  assert.equal(events.filter(x => x.type === 'awake').length, 1);
  assert.ok(run.story.vault.down && !run.story.listener.shut);
  assert.ok(Math.hypot(e.x - SUN.x, e.z - SUN.z) < .01);
  const back = createRun({ checkpoint: saved });
  LEVELS.isle.setup(back, 'play');
  assert.equal(back.story.listener.mode, 'healed');
  assert.ok(back.story.vault.down && !back.story.listener.shut);
  assert.equal(fightOf(back), null);
  place(back, { x: SUN.x + 3, z: SUN.z, y: HALL.y });
  for (let t = 0; t < 50; t++) step(back, { x: -1 });
  assert.ok(back.hero.x >= SUN.x + e.radius + back.tuning.hero.radius - .001);
});

test('from the cave mouth to its fire with the first memory, through both shifts and the awakening', async () => {
  const { LAB_BOTS, newMemory } = await import('../src/lab/bots.js');
  const run = caveRun(SPOTS.mouth, { seed: 2 }), memory = newMemory(2);
  run.arts.counter = true;
  run.parts.meadow.done = true;
  const parts = [];
  let awake = 0;
  for (let t = 0; t < 60 * 600 && run.status === 'play' && !run.lit.includes('cave'); t++) {
    for (const event of step(run, LAB_BOTS.cave(run, memory))) {
      if (event.type === 'guardianPart' && event.begun) parts.push(event.part);
      if (event.type === 'awake' && event.name === 'listener') awake++;
    }
  }
  assert.deepEqual(parts, [1, 2]);
  assert.equal(awake, 1);
  assert.ok(run.story.vault.down && run.story.listener.won);
  assert.deepEqual(run.lit, ['meadow', 'cave']);
});
