import assert from 'node:assert/strict';
import test from 'node:test';
import { FIGHTS, LOADOUTS, limitsOf, playFight, playLevel } from '../src/lab/fights.js';
import { BOTS, newMemory } from '../src/lab/bots.js';
import { courtDone } from '../src/lab/speed.js';
import { choose, createRun, step } from '../src/sim.js';

test('dasher wins temple waves with five cards', () => {
  for (const seed of [1, 2, 3]) {
    const result = playFight('temple-waves', 'dasher', seed, { loadout: LOADOUTS[5] });
    assert.ok(result.won, `seed ${seed}, ${result.taken} hits`);
    assert.deepEqual(result.faults, []);
  }
});

for (const [name, loadout] of [
  ['raider', LOADOUTS[0]], ['warden', LOADOUTS[0]], ['story-warden', LOADOUTS[0]],
  ['warden-slam', LOADOUTS[0]], ['temple-waves', LOADOUTS[5]]
]) {
  test(`dasher wins ${name} with repeated rolls and uninterrupted sword combos`, () => {
    const fight = FIGHTS[name], seed = 1;
    const run = fight.setup({ seed, loadout }), memory = newMemory(seed);
    let rolls = 0;
    for (let i = 0; i < (fight.limit ?? 2520) && run.status !== 'down' && !fight.win(run); i++) {
      const before = run.hero.state, order = BOTS.dasher(run, memory);
      const events = run.status === 'choosing' ? choose(run, order.choose) : step(run, order);
      const dashed = events.some(e => e.type === 'dash');
      assert.ok(before !== 'strike' || !dashed && run.hero.state !== 'dash', `roll during combo at tick ${run.tick}`);
      if (dashed && run.hero.roll) rolls++;
    }
    assert.ok(fight.win(run), `did not win ${name}`);
    // The raider falls to one combo, so one roll is all that fight needs.
    const least = name === 'raider' ? 1 : 2;
    assert.ok(rolls >= least, `started ${rolls} rolls in ${name}`);
  });
}

test('careful chains a Fleet Foot roll to avoid the slam on tick 61', () => {
  const run = FIGHTS['warden-slam'].setup({ seed: 1, loadout: ['fleet'] }), memory = newMemory(1);
  for (let i = 0; i < 60; i++) step(run, { dash: i === 30 });
  assert.deepEqual([run.tick, run.hero.state, run.hero.stateTick, run.hero.dashCooldown], [60, 'dash', 30, 1]);
  const events = step(run, BOTS.careful(run, memory));
  assert.ok(events.some(e => e.type === 'dash'));
  assert.ok(events.some(e => e.type === 'strike' && e.move === 'slam'));
  assert.equal(run.stats.hitsTaken, 0);
});

test('the small fight set sees every move and holds the limits', () => {
  const faults = [], limits = [], missing = [];
  for (const [name, fight] of Object.entries(FIGHTS)) {
    if (fight.wide) continue;
    const seen = new Set();
    const bots = ['careful', 'masher', 'clumsy'];
    if (fight.shadow) bots.push('idle');
    for (const seed of [1, 2, 3]) for (const bot of bots) {
      const result = playFight(name, bot, seed);
      for (const move of Object.keys(result.seen)) seen.add(move);
      for (const fault of result.faults) faults.push({ name, bot, seed, ...fault });
      limits.push(...limitsOf(name, bot, seed, result));
    }
    for (const move of fight.seen ?? []) if (!seen.has(move)) missing.push({ name, move });
  }
  for (const level of ['meadow', 'temple']) for (const seed of [1, 2, 3]) {
    const result = playLevel(level, 'walker', seed);
    limits.push(...limitsOf(level, 'walker', seed, result));
    for (const fault of result.faults) faults.push({ level, bot: 'walker', seed, ...fault });
  }
  assert.deepEqual({ faults, limits, missing }, { faults: [], limits: [], missing: [] });

  // The speed page plays each court until its last wave is down, not to the quiet gap between waves.
  for (const [level, stepName] of [['meadow', 'court'], ['temple', 'fight']]) {
    const part = { level, step: stepName, untilClear: true }, run = createRun({ level, step: stepName, seed: 7 });
    const memory = newMemory(7);
    let gap = false, done = false;
    for (let i = 0; i < 60 * 60 && !done; i++) {
      const order = BOTS.walker(run, memory);
      if (run.status === 'choosing') choose(run, order.choose);
      else step(run, order);
      if (run.stepName === stepName && run.enemies.every(e => !e.hp)) gap ||= !courtDone(part, run);
      done = courtDone(part, run);
    }
    assert.ok(gap && done, `${level}: gap ${gap}, done ${done}`);
  }
});
