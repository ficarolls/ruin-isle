import assert from 'node:assert/strict';
import test from 'node:test';
import { box, makeGround } from '../src/geometry.js';
import { addEnemy, distance } from '../src/enemies.js';
import { LEVELS } from '../src/levels/index.js';
import { grounds } from '../src/levels/ground.js';
import { POWERS, chain, charge, take, weaponsOf } from '../src/arsenal.js';
import { createRun, dropPresses, step } from '../src/sim.js';
import { TUNING } from '../src/tuning.js';

// A small test bridge, not a place of the game: 8 m wide over a drop, a wall across it at z = 20.
const EDGE = 4, WALL = 20;
const ground = makeGround({
  walk: (x, z) => box(x, z, -12, 12, -30, 30),
  colliders: [{ name: 'wall', box: true, x: 0, z: WALL + .5, hx: 12, hz: .5 }]
});
const arena = {
  name: 'arena', steps: ['arena'], rules: { jump: true, hearts: false, fire: true, push: .5, arsenal: true }, ...ground,
  start: () => ({ x: 0, z: 0, fx: 0, fz: 1 }),
  height: () => 0,
  hole: (x) => Math.abs(x) > EDGE,
  setup(run) { run.story = { wave: 0 }; },
  update() {},
  kept: () => ({})
};
LEVELS.arena = arena;
grounds.arena = ground;

// Foes that never wake stand where they are put; the Dawn burns the small blob here as it burns the husk in the prologue.
const tuning = { ...TUNING, enemy: { ...TUNING.enemy, notice: 0 }, keeper: { ...TUNING.keeper, dawn: { ...TUNING.keeper.dawn, burns: ['blob'] } } };
function newRun(powers = {}, weapon = 'sword') {
  const run = createRun({ level: 'arena', tuning });
  Object.assign(run.story.powers, powers);
  run.hero.weapon = weapon;
  return run;
}
const foe = (run, x, z, type = 'raider') => addEnemy(run, type, { x, z }, 'sleep', []);

/** Steps with `input` until `done(events, run)` or `limit` ticks; gives every event on the way. */
function play(run, input, done = () => false, limit = 400) {
  const all = [];
  for (let i = 0; i < limit && !done(all, run); i++) {
    const press = typeof input === 'function' ? input(run, i) : input;
    all.push(...step(run, press));
  }
  return all;
}
const idle = (run, ticks) => play(run, {}, () => false, ticks);
const tap = (run, press, extra = {}) => [...step(run, { ...extra, [press]: true }), ...step(run, extra)];
const of = (events, type) => events.filter(e => e.type === type);
const settled = run => run.hero.state === 'move';

/** One press of strike, then the ticks until that blow reaches its recovery. */
function blow(run) {
  const events = tap(run, 'strike');
  events.push(...play(run, {}, (all, r) => of(events.concat(all), 'windup').length && r.hero.strikePhase === 'recovery', 120));
  return events;
}

/** Presses strike each time the last blow reaches its recovery: the chain as a player taps it. `rest` lets it end. */
function strikes(run, count, rest = true) {
  const moves = [];
  for (let n = 0; n < count; n++) moves.push(...of(blow(run), 'windup').map(e => e.move));
  if (rest) idle(run, 80);
  return moves;
}

test('each weapon taps its own chain of three; a hold gives its strong blow, tap tap hold its great finisher', () => {
  const chains = { sword: ['slash', 'backslash', 'rise'], spear: ['thrust', 'thrust', 'whirl'], hammer: ['smash', 'heave', 'smash'] };
  for (const [weapon, want] of Object.entries(chains)) {
    const run = newRun({}, weapon);
    assert.deepEqual(strikes(run, 3), want, weapon);
    assert.deepEqual(strikes(run, 1), [want[0]], `${weapon} begins again`);
  }
  const held = (weapon, taps) => {
    const run = newRun({}, weapon);
    strikes(run, taps, false);
    return of(play(run, (r, i) => ({ strike: i === 0, hold: i < 40 }), all => of(all, 'windup').length > 1 || of(all, 'windup').some(e => e.move !== chains[weapon][taps % 3]), 80), 'windup').at(-1).move;
  };
  assert.deepEqual(['sword', 'spear', 'hammer'].map(w => held(w, 0)), ['launch', 'throw', 'crack']);
  assert.deepEqual(['sword', 'spear', 'hammer'].map(w => held(w, 2)), ['wheel', 'storm', 'smash']);
});

test('a switch in the middle of a chain opens the new weapon with its switch blow, and the chain goes on', () => {
  const run = newRun();
  assert.deepEqual(strikes(run, 2, false), ['slash', 'backslash']);
  const changed = step(run, { weapon: 'hammer' });
  assert.deepEqual(of(changed, 'weapon').map(e => [e.weapon, e.swap]), [['hammer', true]]);
  const opened = of(blow(run), 'windup')[0];
  assert.equal(opened.move, 'crack');
  assert.equal(opened.swap, true);
  assert.deepEqual(strikes(run, 1, false), ['heave'], 'the hammer chain goes on from its second blow');
  step(run, { weapon: 'spear' });
  assert.equal(of(blow(run), 'windup')[0].move, 'lunge', 'switch chains: sword, hammer, spear');
  // A weapon he does not own, or the one in hand, changes nothing; the wheel's next and prev go round the owned ones.
  const plain = newRun({ hammer: false });
  assert.equal(of(step(plain, { weapon: 'hammer' }), 'weapon').length, 0);
  step(plain, { weapon: 'next' });
  assert.equal(plain.hero.weapon, 'spear');
  step(plain, { weapon: 'next' });
  assert.equal(plain.hero.weapon, 'sword');
});

test('a place without its own arsenal ignores a weapon order', () => {
  const run = createRun({ level: 'meadow' });
  assert.equal(of(step(run, { weapon: 'spear' }), 'weapon').length, 0);
  assert.equal(run.hero.weapon, undefined);
});

test('each blow of the table has its weapon, shape and reach', () => {
  const swings = {};
  const record = events => { for (const e of of(events, 'swing')) swings[e.move] = e; };
  let run;
  for (const weapon of ['sword', 'spear', 'hammer']) {
    run = newRun({}, weapon);
    for (let n = 0; n < 3; n++) record(blow(run));
  }
  run = newRun({}, 'spear');
  record(play(run, (r, i) => ({ z: 1, run: true, strike: i === 30 }), (all) => of(all, 'swing').length > 0, 200));
  run = newRun({}, 'hammer');
  tap(run, 'jump');
  idle(run, 8);
  record(play(run, (r, i) => ({ strike: i === 0 }), all => of(all, 'swing').length > 0, 200));
  run = newRun();
  run.story.charge = 1;
  record(play(run, (r, i) => ({ power: i === 0 }), all => of(all, 'swing').length > 0, 200));
  const table = Object.fromEntries(Object.entries(swings).map(([move, e]) => [move, [e.weapon, e.shape, e.reach ?? e.length, e.half && Math.round(e.half * 360 / Math.PI)]]));
  assert.deepEqual(table, {
    slash: ['sword', 'sector', 2.6, 140], backslash: ['sword', 'sector', 2.6, 140], whirl: ['spear', 'circle', 3.4, undefined],
    smash: ['hammer', 'circle', 3, undefined], heave: ['hammer', 'sector', 2.9, 200], lunge: ['spear', 'line', 7, undefined], plunge: ['hammer', 'circle', 3.5, undefined],
    thrust: ['spear', 'line', 3.2, undefined], rise: ['sword', 'sector', 2.6, 120],
    dawn: ['dawn', 'circle', 12, undefined]
  });
});

test('reach: a foe just inside each mark is hit, just outside is not', () => {
  // [blow, blows before it, foe across and ahead of the Keeper after his step in, how far the mark reaches]
  const cases = [['slash', 0, 0, 1, 2.6, 'sword'], ['whirl', 2, -1, 0, 3.4, 'spear'], ['smash', 0, 0, 1, 1.2 + 3, 'hammer']];
  for (const [name, before, ax, az, reach, weapon] of cases) for (const [gap, hit] of [[-.06, true], [.06, false]]) {
    const run = newRun({}, weapon);
    strikes(run, before, false);
    const step = TUNING.sword.advance, { x, z } = run.hero, d = reach + .45 + gap;
    const e = foe(run, x + ax * d, z + step + az * d);
    e.radius = .45;
    const events = blow(run);
    assert.equal(of(events, 'windup').at(-1).move, name);
    assert.equal(of(events, 'hit').some(h => h.id === e.id), hit, `${name} at ${gap}`);
  }
});

test('the weapons and blows keep what the King has left: every set of lost powers', () => {
  for (let mask = 0; mask < 16; mask++) {
    const powers = Object.fromEntries(POWERS.map((name, i) => [name, !(mask & 1 << i)]));
    const owned = ['sword', ...powers.spear ? ['spear'] : [], ...powers.hammer ? ['hammer'] : []];
    const run = newRun(powers);
    assert.deepEqual(weaponsOf(run), owned, JSON.stringify(powers));
    assert.deepEqual(chain(run), ['slash', 'backslash', 'rise']);
    // At a run: the spear lunges, the sword rises.
    const sprint = newRun(powers, powers.spear ? 'spear' : 'sword');
    const ran = play(sprint, (r, i) => ({ z: 1, run: true, strike: i === 30 }), all => of(all, 'windup').length > 0, 200);
    assert.equal(of(ran, 'windup')[0].move, powers.spear ? 'lunge' : 'rise', JSON.stringify(powers));
    // In the air: the hammer falls from the sky, the spear dives, the sword cuts its air chain.
    const inAir = powers.hammer ? 'hammer' : powers.spear ? 'spear' : 'sword';
    const leap = newRun(powers, inAir);
    tap(leap, 'jump');
    idle(leap, 6);
    const air = play(leap, (r, i) => ({ strike: i === 0 }), all => of(all, 'windup').length > 0, 200);
    assert.equal(of(air, 'windup')[0].move, { hammer: 'plunge', spear: 'dive', sword: 'air1' }[inAir], JSON.stringify(powers));
    assert.equal(of(air, 'land').length, 0, 'the blow comes in the air');
    // Without its fire the sword does not burn and cuts weaker.
    const cut = newRun(powers);
    foe(cut, 0, 1.5);
    const hit = of([...tap(cut, 'strike'), ...idle(cut, 20)], 'hit')[0];
    assert.equal(hit.damage, powers.fire ? 20 : 10, JSON.stringify(powers));
    assert.equal(Boolean(hit.fire), powers.fire);
  }
});

test('a power taken in the wind-up, the contact or the recovery ends its blow and forgets the press', () => {
  for (const [name, start] of [['hammer', run => { run.hero.weapon = 'hammer'; return tap(run, 'strike'); }],
    ['spear', run => { run.hero.weapon = 'spear'; strikes(run, 2, false); return tap(run, 'strike'); }],
    ['dawn', run => { run.story.charge = 1; return tap(run, 'power'); }]]) {
    for (const phase of ['windup', 'active', 'recovery']) {
      const run = newRun();
      const begun = start(run);
      play(run, {}, (all, r) => of(begun.concat(all), 'windup').length && r.hero.strikePhase === phase, 80);
      assert.equal(run.hero.strikePhase, phase);
      // The press for the next blow is already waiting (early in the recovery it waits for the cancel window).
      step(run, { strike: true });
      const events = [];
      take(run, name, 0, events);
      events.push(...step(run, {}));
      assert.deepEqual(of(events, 'lost').map(e => e.name), [name]);
      assert.equal(of(events, 'dropped').length, 1, `${name} in ${phase}`);
      if (name !== 'dawn') assert.equal(run.hero.weapon, name === 'spear' ? 'hammer' : 'sword', 'the next weapon he owns comes into the hand');
      assert.equal(run.hero.state, 'move');
      assert.equal(run.buffer.strike, false);
      assert.equal(of(idle(run, 40), 'windup').length, 0, 'the press is forgotten');
    }
  }
});

test('the lunge goes through five foes in a row and comes out behind them', () => {
  const run = newRun({}, 'spear');
  const row = [2.5, 3.5, 4.5, 5.5, 6.5].map(z => foe(run, 0, z + 1.2));
  for (const e of row) e.hp = e.maxHp = 1000;
  // Run up to full speed, then strike.
  const events = play(run, (r, i) => ({ z: 1, run: true, strike: r.hero.haste >= 1 && !r.hero.move }), (all, r) => r.hero.strikePhase === 'recovery', 200);
  const start = of(events, 'windup')[0];
  assert.equal(start.move, 'lunge');
  assert.deepEqual(new Set(of(events, 'hit').map(h => h.id)), new Set(row.map(e => e.id)));
  assert.ok(row.every(e => run.hero.z > e.z), `the Keeper at ${run.hero.z} is past them: ${row.map(e => e.z.toFixed(2))} ${events.map(e => e.type)}`);
  assert.ok(run.enemies.every(e => distance(run.hero, e) >= e.radius + TUNING.hero.radius - 1e-6), 'not inside a foe');
});

test('the lunge stops at the edge of the bridge and at a wall', () => {
  // Toward the edge: across the bridge.
  let run = newRun({}, 'spear');
  run.hero.fx = 1;
  run.hero.fz = 0;
  play(run, (r, i) => ({ x: 1, run: true, strike: i === 4 }), (all, r) => r.hero.strikePhase === 'recovery', 200);
  assert.ok(Math.abs(run.hero.x) <= EDGE, `still on the bridge at x ${run.hero.x}`);
  idle(run, 60);
  assert.equal(run.hero.state, 'move');
  // At a full run toward the wall.
  run = newRun({}, 'spear');
  run.hero.z = WALL - 6;
  const events = play(run, r => ({ z: 1, run: true, strike: r.hero.haste >= 1 && !r.hero.move }), (all, r) => r.hero.strikePhase === 'recovery', 200);
  assert.equal(of(events, 'windup')[0].move, 'lunge');
  assert.ok(run.hero.z <= WALL - TUNING.hero.radius + 1e-6, `stopped at the wall, z ${run.hero.z}`);
  // Right after a roll a tap is the low sweep (design decision 18), not the lunge.
  const rolled = newRun();
  const swept = play(rolled, (r, i) => ({ z: 1, dash: i === 0, strike: i === 31 }), all => of(all, 'windup').length > 0, 200);
  assert.equal(of(swept, 'windup')[0].move, 'sweep');
});

test('the lunge never ends inside a foe', () => {
  for (const at of [6.2, 6.8, 7.3, 7.6]) {
    const run = newRun();
    const e = foe(run, 0, at);
    e.hp = e.maxHp = 1000;
    run.hero.fx = 0;
    run.hero.fz = 1;
    run.hero.haste = 1;
    step(run, { z: 1, run: true, strike: true });
    play(run, {}, (all, r) => r.hero.strikePhase === 'recovery', 200);
    assert.ok(distance(run.hero, e) >= e.radius + TUNING.hero.radius - 1e-6, `foe at ${at}: Keeper at ${run.hero.z}`);
  }
});

test('the hammer from the sky lands once, on the ground', () => {
  const run = newRun({}, 'hammer');
  const near = foe(run, 0, 2), far = foe(run, 0, 5);
  near.hp = near.maxHp = far.hp = far.maxHp = 1000;
  tap(run, 'jump');
  idle(run, 10);
  const events = play(run, (r, i) => ({ strike: i === 0 }), (all, r) => r.hero.strikePhase === 'recovery', 200);
  const hits = of(events, 'hit');
  assert.deepEqual(hits.map(h => h.id), [near.id], 'one blow on the one foe in reach');
  const landed = events.findIndex(e => e.type === 'land'), hit = events.findIndex(e => e.type === 'hit');
  assert.ok(landed >= 0 && hit > landed, 'the blow comes with the landing');
  assert.equal(of(events, 'swing').length, 1);
  assert.equal(run.freeze >= 0, true);
});

test('the Dawn burns the small foes in 12 m and makes the big ones reel', () => {
  const run = newRun();
  const small = Array.from({ length: 20 }, (_, i) => foe(run, Math.sin(i) * 3.5, Math.cos(i * 1.7) * 11.5, 'blob'));
  const big = foe(run, 0, -6);
  big.hp = big.maxHp = 200;
  const far = foe(run, 0, 13, 'blob');
  run.story.charge = 1;
  const events = [...tap(run, 'power'), ...play(run, {}, (all, r) => r.hero.strikePhase === 'recovery', 120)];
  assert.equal(of(events, 'windup')[0].move, 'dawn');
  assert.ok(small.every(e => !e.hp), 'every small foe in the circle is gone');
  assert.ok(far.hp > 0, 'the one beyond 12 m stays');
  assert.ok(big.hp > 0 && of(events, 'flinch').some(e => e.id === big.id && e.dawn));
  assert.equal(run.story.charge, 0);
  assert.deepEqual(of(events, 'power').map(e => e.name), ['dawn']);
});

test('a press of power before the Dawn is full does nothing, now or later', () => {
  const run = newRun();
  run.story.charge = .5;
  const events = [...tap(run, 'strike'), ...tap(run, 'power')];
  run.story.charge = 1;
  events.push(...play(run, {}, () => false, 60));
  assert.deepEqual(of(events, 'windup').map(e => e.move), ['slash'], 'the cut goes on and no Dawn comes');
  assert.equal(run.story.charge, 1);
});

test('a Dawn pressed before a pause does not come after it', () => {
  const run = newRun();
  run.story.charge = 1;
  tap(run, 'strike');
  tap(run, 'power');
  assert.equal(run.buffer.power, true);
  dropPresses(run);                                   // what the game does on pause
  const events = play(run, {}, () => false, 60);
  assert.deepEqual(of(events, 'windup').map(e => e.move), []);
  assert.equal(run.story.charge, 1, 'the charge is kept for a later press');
});

test('hits and kills fill the Dawn; by the third wave it is full anyway', () => {
  const run = newRun();
  for (let i = 0; i < 4; i++) foe(run, 0, 1.6, 'blob');
  const events = [...tap(run, 'strike'), ...idle(run, 20)];
  // One landed blow and up to four kills.
  const kills = of(events, 'kill').length;
  assert.ok(kills >= 1);
  assert.ok(Math.abs(run.story.charge - (1 + kills) / TUNING.keeper.dawn.hits) < 1e-9);
  const empty = newRun();
  empty.story.wave = 3;
  const filled = step(empty, {});
  assert.equal(empty.story.charge, 1);
  assert.equal(of(filled, 'dawnReady').length, 1);
  empty.story.charge = 0;
  idle(empty, 5);
  assert.equal(empty.story.charge, 0, 'the promise is kept once');
});

test('each blow that lands holds the frame for its hit-stop', () => {
  for (const [count, name, weapon] of [[0, 'slash', 'sword'], [2, 'whirl', 'spear'], [0, 'smash', 'hammer']]) {
    const run = newRun({}, weapon);
    strikes(run, count, false);
    const e = foe(run, run.hero.x, run.hero.z + 1.6);
    e.hp = e.maxHp = 1000;
    const events = [...tap(run, 'strike'), ...play(run, {}, (all) => of(all, 'hit').length > 0, 60)];
    assert.equal(of(events, 'hit')[0].move, name);
    assert.equal(run.freeze, TUNING.keeper[name].freeze);
  }
});

test('on the meadow a strike at a run is the old cut, not a lunge', () => {
  const run = createRun({ level: 'meadow' });
  const events = play(run, (r, i) => ({ z: -1, run: true, strike: r.hero.haste >= 1 }), all => of(all, 'windup').length > 0, 200);
  assert.deepEqual(of(events, 'windup')[0], { type: 'windup', index: 0 });
  assert.equal(run.hero.move, undefined);
});

test('fourteen landed blows fill the Dawn exactly', () => {
  const run = newRun();
  for (let i = 0; i < TUNING.keeper.dawn.hits; i++) charge(run, 1);
  assert.equal(run.story.charge, 1);
});

test('a power taken in the middle of a hit-stop ends its blow at once', () => {
  const run = newRun({}, 'spear');
  strikes(run, 2, false);
  const e = foe(run, run.hero.x, run.hero.z + 1.6);
  e.hp = e.maxHp = 1000;
  tap(run, 'strike');
  play(run, {}, () => run.freeze > 0, 60);
  assert.ok(run.freeze > 0);
  const events = [];
  take(run, 'spear', 0, events);
  events.push(...step(run, {}));
  assert.equal(of(events, 'dropped').length, 1);
  assert.equal(run.hero.state, 'move');
});

test('the lunge does not cut through the wall that stopped it', () => {
  const run = newRun({}, 'spear');
  run.hero.z = WALL - 5;
  const behind = foe(run, 0, WALL + 1.6);
  play(run, r => ({ z: 1, run: true, strike: r.hero.haste >= 1 && !r.hero.move }), (all, r) => r.hero.strikePhase === 'recovery', 200);
  assert.equal(behind.hp, behind.maxHp);
});

test('the Dawn also burns the foes still rising from the ground', () => {
  const run = newRun();
  const rising = Array.from({ length: 6 }, (_, i) => addEnemy(run, 'blob', { x: i - 3, z: 6 }, 'spawn', []));
  run.story.charge = 1;
  play(run, (r, i) => ({ power: i === 0 }), (all, r) => r.hero.strikePhase === 'recovery', 120);
  assert.ok(rising.every(e => !e.hp));
});

test('the hammer from the sky does not land twice after a fall from a ledge', () => {
  const run = newRun();
  tap(run, 'jump');
  idle(run, 10);
  play(run, (r, i) => ({ strike: i === 0 }), (all, r) => r.hero.strikePhase === 'recovery', 200);
  // Off the bridge's edge in the recovery: the fall is a fall, not a second blow.
  run.hero.air = 1;
  run.hero.vy = 0;
  const events = idle(run, 30);
  assert.equal(of(events, 'swing').length, 0);
});

test('a run without the arsenal keeps no power key and no roll mark', () => {
  const run = createRun({ level: 'meadow' });
  play(run, (r, i) => ({ z: -1, dash: i === 2, power: i === 5 }), () => false, 60);
  assert.equal('power' in run.buttons, false);
  assert.equal('rolled' in run.hero, false);
});

test('the player picks the weapon only where the place itself turns the arsenal on; the weapons owned follow the powers', async () => {
  const { picksWeapon, weaponsOf, WEAPONS } = await import('../src/arsenal.js');
  const vigil = createRun({ level: 'vigil', step: 'horde', seed: 1 }), meadow = createRun({ level: 'meadow', seed: 1 });
  assert.equal(picksWeapon(vigil), true);
  assert.equal(picksWeapon(meadow), false);
  assert.deepEqual(weaponsOf(vigil), WEAPONS);
  vigil.story.powers.hammer = false;
  assert.deepEqual(weaponsOf(vigil), ['sword', 'spear']);
  vigil.story.powers.spear = false;
  assert.deepEqual(weaponsOf(vigil), ['sword']);
});

test('a recording keeps each weapon taken into the hand and replays it tick for tick', async () => {
  const { createRecorder, replay } = await import('../src/lab/record.js');
  const run = newRun(), recorder = createRecorder(run);
  const orders = [{ weapon: 'spear' }, { strike: true }, {}, {}, { weapon: 'next' }, { strike: true }, { weapon: 'sword' }, { strike: true }];
  for (let i = 0; i < 120; i++) {
    const order = orders[i] ?? {};
    recorder.order(run, order, step(run, order));
  }
  const taken = recorder.take();
  assert.ok(JSON.stringify(taken).includes('w2') && JSON.stringify(taken).includes('wn'));
  const result = replay(taken);
  assert.equal(result.same, true, JSON.stringify(result.first ?? result));
});

test('every press of every weapon has its own blow: the hammer rams on the run and swings up out of a roll', () => {
  const run = newRun({}, 'hammer');
  const ran = play(run, r => ({ z: 1, run: true, strike: r.hero.haste >= 1 && !r.hero.move }), (all, r) => r.hero.strikePhase === 'recovery', 300);
  assert.equal(of(ran, 'windup')[0].move, 'ram');
  assert.ok(run.hero.z - run.hero.from.z > 3, `the ram carries him (${(run.hero.z - run.hero.from.z).toFixed(2)} m)`);
  const rolled = newRun({}, 'hammer');
  const e = foe(rolled, 0, 4, 'husk');
  e.hp = e.maxHp = 1000;
  const up = play(rolled, (r, i) => ({ z: 1, dash: i === 0, strike: i === 31 }), all => of(all, 'hit').length > 0, 200);
  assert.equal(of(up, 'windup')[0].move, 'upswing');
  assert.ok(e.juggle > rolled.tick, 'the small foe goes up with it');
});

test('in the air the sword cuts its chain, the spear dives down where he lands, and a switch in the air gives its air blow', () => {
  const sword = newRun({}, 'sword');
  tap(sword, 'jump');
  idle(sword, 4);
  const cuts = play(sword, (r, i) => ({ strike: i === 0 || i === 14 }), all => of(all, 'windup').length > 1, 60);
  assert.deepEqual(of(cuts, 'windup').map(e => e.move), ['air1', 'air2']);
  idle(sword, 120);
  assert.equal(sword.hero.airCount, 0, 'the ground ends the air chain');

  const spear = newRun({}, 'spear');
  const near = foe(spear, 0, 2.6), far = foe(spear, 0, 6);
  near.hp = near.maxHp = far.hp = far.maxHp = 1000;
  tap(spear, 'jump');
  idle(spear, 8);
  const dive = play(spear, (r, i) => ({ strike: i === 0 }), (all, r) => r.hero.strikePhase === 'recovery', 200);
  assert.equal(of(dive, 'windup')[0].move, 'dive');
  const landed = dive.findIndex(e => e.type === 'land'), hit = dive.findIndex(e => e.type === 'hit');
  assert.ok(landed >= 0 && hit > landed, 'it strikes as he lands');
  assert.deepEqual(of(dive, 'hit').map(h => h.id), [near.id]);

  const switched = newRun({}, 'sword');
  tap(switched, 'jump');
  idle(switched, 4);
  step(switched, { weapon: 'hammer' });
  const fall = play(switched, (r, i) => ({ strike: i === 0 }), all => of(all, 'windup').length > 0, 60);
  assert.equal(of(fall, 'windup')[0].move, 'plunge', 'the first blow after a switch in the air is the new weapon\'s');
});

test('a tap during a roll or up to .25 s after it is the roll blow of the weapon in hand, at every tick; also after a switch in the roll', () => {
  const ROLL = { sword: 'sweep', spear: 'whirl', hammer: 'upswing' }, grace = TUNING.keeper.grace;
  // The roll's own length, from a roll with no tap.
  const probe = newRun({}, 'sword');
  idle(probe, 5);
  step(probe, { z: 1, dash: true });
  let length = 0;
  while (probe.hero.state === 'dash') { step(probe, { z: 1 }); length++; }
  for (const weapon of ['sword', 'spear', 'hammer']) for (let at = 0; at < length + grace; at++) {
    for (const switched of weapon === 'sword' ? [null] : [weapon]) {
      const run = newRun({}, switched ? 'sword' : weapon);
      idle(run, 5);
      step(run, { z: 1, dash: true });
      let move = null;
      for (let i = 0; i < 120 && !move; i++) {
        const ev = step(run, { z: 1, strike: i === at, ...switched && i === Math.min(at, 3) ? { weapon: switched } : {} });
        move = ev.find(e => e.type === 'windup')?.move ?? null;
      }
      assert.equal(move, ROLL[weapon], `${weapon}${switched ? ' (switched in the roll)' : ''}, tap ${at} ticks into a roll of ${length}`);
    }
  }
});

test('a tap at a full run or up to .25 s after it is the run blow; a tap at every tick of a jump is the air blow', () => {
  const RUN = { sword: 'rise', spear: 'lunge', hammer: 'ram' }, AIRS = { sword: 'air1', spear: 'dive', hammer: 'plunge' }, grace = TUNING.keeper.grace;
  for (const weapon of ['sword', 'spear', 'hammer']) for (const late of [0, 5, grace - 1]) {
    const run = newRun({}, weapon);
    play(run, { z: 1, run: true }, (all, r) => r.hero.haste >= 1, 200);
    idle(run, late);                          // he lets go of the run, and taps a moment later
    const ev = play(run, (r, i) => ({ strike: i === 0 }), all => of(all, 'windup').length > 0, 60);
    assert.equal(of(ev, 'windup')[0].move, RUN[weapon], `${weapon}, ${late} ticks after the run`);
  }
  for (const weapon of ['sword', 'spear', 'hammer']) {
    const flight = newRun({}, weapon);
    tap(flight, 'jump');
    let air = 0;
    while (flight.hero.air && air < 200) { step(flight, {}); air++; }
    for (let at = 1; at < air - 1; at += 2) {
      const run = newRun({}, weapon);
      tap(run, 'jump');
      idle(run, at);
      const ev = play(run, (r, i) => ({ strike: i === 0 }), all => of(all, 'windup').length > 0, 120);
      assert.equal(of(ev, 'windup')[0]?.move, AIRS[weapon], `${weapon}, tap ${at} ticks into a jump of ${air}`);
    }
  }
});

test('the switch blow opens a chain only while the chain is alive: a roll wins over it, and it does not wait for ever', () => {
  // A slash, a switch to the hammer, a roll, a tap: the hammer's roll blow, not its switch blow.
  const rolled = newRun({}, 'sword');
  strikes(rolled, 1, false);
  step(rolled, { weapon: 'hammer' });
  step(rolled, { z: 1, dash: true });
  const up = play(rolled, (r, i) => ({ z: 1, strike: i === 4 }), all => of(all, 'windup').length > 0, 120);
  assert.equal(of(up, 'windup')[0].move, 'upswing');
  // A slash, a switch, then two seconds of nothing: the next tap begins the hammer's chain.
  const late = newRun({}, 'sword');
  strikes(late, 1, false);
  step(late, { weapon: 'hammer' });
  idle(late, 120);
  assert.deepEqual(strikes(late, 1, false), ['smash']);
});

test('the King takes the weapon in hand: the next one he still owns comes into it, in the order of the keys', () => {
  for (const [held, lost, extra, next] of [['hammer', 'hammer', {}, 'sword'], ['spear', 'spear', {}, 'hammer'], ['spear', 'spear', { hammer: false }, 'sword'], ['sword', 'hammer', {}, 'sword']]) {
    const run = newRun(extra, held);
    const events = [];
    take(run, lost, 0, events);
    assert.equal(run.hero.weapon, next, `${held} in hand, ${lost} taken`);
    assert.deepEqual(events.filter(e => e.type === 'weapon'), held === lost ? [{ type: 'weapon', weapon: next, taken: lost }] : []);
  }
});

test('review fixes: a run beats a waiting switch blow, a switch in a launch takes the new weapon, a held press keeps its weapon', () => {
  // Slash, switch to the hammer while the chain lives, run, tap: the chain goes on (its switch blow); once the chain is
  // closed, a tap at a run is the hammer's run blow.
  const ran = newRun({}, 'sword');
  strikes(ran, 1, false);
  step(ran, { weapon: 'hammer' });
  const live = play(ran, r => ({ z: 1, run: true, strike: r.hero.haste >= 1 && r.hero.state === 'move' }), all => of(all, 'windup').length > 0, 300);
  assert.equal(of(live, 'windup')[0].move, 'crack');
  idle(ran, 160);
  const opened = play(ran, r => ({ z: 1, run: true, strike: r.hero.haste >= 1 && r.hero.state === 'move' }), all => of(all, 'windup').length > 0, 300);
  assert.equal(of(opened, 'windup')[0].move, 'ram');
  // A sword launch, a switch to the hammer in the air, a tap: the hammer from the sky, not the sword's air cut.
  const sky = newRun({}, 'sword');
  play(sky, (r, i) => ({ strike: i === 0, hold: i < 30 }), (all, r) => r.hero.air > 0 && r.hero.state === 'move', 120);
  step(sky, { weapon: 'hammer' });
  const fall = play(sky, (r, i) => ({ strike: i === 0 }), all => of(all, 'windup').length > 0, 60);
  assert.equal(of(fall, 'windup')[0]?.move, 'plunge');
  // A sword press held, the spear taken before it becomes a hold: the press stays the sword's (its launch).
  const held = newRun({}, 'sword');
  const ev = play(held, (r, i) => ({ strike: i === 0, hold: i < 40, ...i === 3 ? { weapon: 'spear' } : {} }), all => of(all, 'windup').length > 1, 80);
  assert.ok(!of(ev, 'windup').some(e => e.move === 'throw'), `blows ${of(ev, 'windup').map(e => e.move)}`);
});
