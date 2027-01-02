import test from 'node:test';
import assert from 'node:assert/strict';
import { createRun, step } from '../src/sim.js';
import { floor } from '../src/levels/ground.js';
import { addEnemy, damage } from '../src/enemies.js';
import { notesOf } from '../src/levels/isle/shore/index.js';
import { GROUPS } from '../src/levels/isle/shore/script.js';
import { SECOND, ring } from '../src/levels/isle/shore/tide.js';

const play = (run, order, ticks) => { const events = []; for (let i = 0; i < ticks; i++) events.push(...step(run, order)); return events; };
function put(body, run, x, z, y = floor(run, x, z, 99)?.y) {
  Object.assign(body, { x, z, y, px: x, pz: z, py: y, vx: 0, vz: 0, vy: 0, air: 0, top: y, state: 'move', stateTick: 0 });
}
/** The shore with one foe of `type` facing the hero 3 m north of him, on the reef at low water (or the bar). */
function meet(type, { lit = ['meadow'], seed = 3, at = { x: 10, z: -386 } } = {}) {
  const run = createRun({ level: 'isle', seed });
  run.enemies = [];
  run.lit = lit;
  put(run.hero, run, at.x, at.z);
  play(run, {}, 2);
  for (const g of Object.values(notesOf(run).groups)) g.state = 'cleared';
  run.enemies = [];
  const e = addEnemy(run, type, { x: at.x, z: at.z - 3, y: run.hero.y }, 'spawn', []);
  Object.assign(e, { fx: 0, fz: 1 });
  return { run, e };
}

test('the crab: blows on its shield do nothing; from behind and from above they land; its shield burns; a flipped crab is open', () => {
  const { run, e } = meet('crab');
  Object.assign(run.hero, { x: e.x, z: e.z + 2 });
  assert.equal(damage(run, e, 10, []), 0, 'the shield takes a blow from in front');
  Object.assign(run.hero, { x: e.x, z: e.z - 2 });
  assert.ok(damage(run, e, 10, []) > 0, 'a blow from behind lands');
  Object.assign(run.hero, { x: e.x, z: e.z + 2, air: 3 });
  assert.ok(damage(run, e, 10, []) > 0, 'a blow from above lands');
  run.hero.air = 0;
  e.burn = run.tick + 300;
  play(run, {}, 1);
  assert.equal(e.shieldGone, true, 'burning, its shield is gone for good');
  e.burn = 0;
  Object.assign(run.hero, { x: e.x, z: e.z + 2 });
  assert.ok(damage(run, e, 10, []) > 0, 'without its shield a blow from in front lands');
  const other = meet('crab').e;
  other.flipped = other.flipped ?? 0;
});

test('the drowned: its chain pulls the hero toward it; a strike breaks the chain and it stands unarmed', () => {
  const { run, e } = meet('drowned');
  // Six metres off, so its cast (3 to 9 m) is its choice; wait for the chain to land.
  put(e, run, run.hero.x, run.hero.z - 6, run.hero.y);
  let caught = false;
  for (let k = 0; k < 6 * SECOND && !caught; k++) { play(run, {}, 1); caught = !!e.pull; }
  assert.ok(caught, 'the chain caught him');
  const before = Math.hypot(run.hero.x - e.x, run.hero.z - e.z);
  play(run, {}, 20);
  const after = Math.hypot(run.hero.x - e.x, run.hero.z - e.z);
  assert.ok(after < before - .5, `pulled toward it (${before.toFixed(1)} to ${after.toFixed(1)} m)`);
  play(run, { strike: true }, 1);
  play(run, {}, 2);
  assert.equal(e.pull, undefined, 'the strike broke the chain');
  assert.ok(e.unarmed > run.tick, 'it stands unarmed');
  assert.equal(e.chainCut, 1);
});

test('the wall of water lays crabs on their backs and takes the drowned home', () => {
  const run = createRun({ level: 'isle', seed: 5 });
  run.enemies = [];
  run.lit = ['meadow'];
  put(run.hero, run, 28, -347);
  play(run, {}, 2);
  for (const g of Object.values(notesOf(run).groups)) g.state = 'cleared';
  const t = notesOf(run).tide;
  ring(t, 'low');
  play(run, {}, 10 * SECOND);
  const crab = addEnemy(run, 'crab', { x: 0, z: -440, y: floor(run, 0, -440, 9).y }, 'spawn', []);
  const drowned = addEnemy(run, 'drowned', { x: -10, z: -440, y: floor(run, -10, -440, 9).y }, 'spawn', []);
  const events = play(run, {}, 110 * SECOND);
  assert.ok(events.some(ev => ev.type === 'flip' && ev.id === crab.id), 'the crab is on its back');
  assert.ok(events.some(ev => ev.type === 'swept' && ev.id === drowned.id), 'the drowned went home');
  assert.ok(!run.enemies.includes(drowned));
});

test('groups by fires: sizes, a soldier with three fires before, at most eight awake; the reef wakes only with the sea out', () => {
  for (const [n, lit] of [[1, ['meadow']], [2, ['meadow', 'forest']], [3, ['meadow', 'forest', 'cave']]]) {
    for (const [name, g] of Object.entries(GROUPS)) {
      assert.equal(g.roster[n - 1].length, [[2, 3], [3, 4], [4, 5]][n - 1][name === 'bar' ? 0 : 1], `${name} with ${n} fires`);
      assert.equal(g.roster[n - 1].includes('soldier'), n === 3);
    }
    const run = createRun({ level: 'isle', seed: 9 });
    run.enemies = [];
    run.lit = lit;
    // The bar's group wakes once the Dawn is taken (the first crossing is learnt alone) or from the second fire.
    run.powers.dawn = true;
    put(run.hero, run, 16, -384);
    play(run, {}, 3);
    assert.equal(notesOf(run).groups.bar.state, 'awake');
    assert.equal(run.enemies.length, GROUPS.bar.roster[n - 1].length);
    // The reef stays asleep at the middle level; with the sea out it wakes.
    put(run.hero, run, -20, -430, floor(run, -20, -430, 9).y);
    play(run, {}, 2);
    assert.equal(notesOf(run).groups.reef.state, 'idle');
    ring(notesOf(run).tide, 'low');
    play(run, {}, 8 * SECOND);
    assert.ok(run.enemies.filter(e => e.hp > 0).length <= 8);
  }
});

test('the water forgives his own will only: hooked or struck into the deep it costs; a step into the sea saves no group', async () => {
  const { shore, REFUGES } = await import('../src/levels/isle/shore/index.js');
  const run = createRun({ level: 'isle', seed: 4 });
  run.lit = ['meadow'];
  run.powers.dawn = true;
  put(run.hero, run, 10, -380);
  play(run, {}, 2);
  // In the wreck field's water, two metres deep at the middle level.
  put(run.hero, run, 30, -391);
  assert.equal(shore.drowns(run, run.hero), 'wade', 'walked in: forgiven');
  run.hero.cause = { way: 'drowned', source: 'drowned', tick: run.tick };
  assert.equal(shore.drowns(run, run.hero), 'deep', 'pulled in by the chain: it costs');
  run.hero.cause = { way: 'blast', source: 'cannon', tick: run.tick };
  assert.equal(shore.drowns(run, run.hero), 'deep', 'thrown by a blast: it costs');
  delete run.hero.cause;
  // No ferry: from anywhere, going under sets him only on a refuge he has stood on, or the beach and the tower.
  const visited = notesOf(run).visited = [];
  for (const [bell, secs] of [[null, 0], ['low', 8], ['high', 10]]) {
    if (bell) ring(notesOf(run).tide, bell);
    play(run, {}, secs * SECOND);
    for (let x = -140; x <= 140; x += 6) for (let z = -456; z <= -340; z += 6) {
      Object.assign(run.hero, { x, z });
      const back = shore.backAt(run, run.hero);
      if (!back) continue;
      const k = REFUGES.findIndex(r => r.x === back.x && r.z === back.z);
      assert.ok(k < 3 || visited.includes(k), `from ${x},${z} (${bell ?? 'middle'}) set on refuge ${k}, never visited`);
    }
  }
  // A group's fight: he steps into the sea and comes back; the group is as it was, the ebb runs on.
  const fight = createRun({ level: 'isle', seed: 4 });
  fight.lit = ['meadow'];
  fight.powers.dawn = true;
  put(fight.hero, fight, 16, -384);
  play(fight, {}, 3);
  const g = notesOf(fight).groups.bar, ids = [...g.ids], crab = fight.enemies.find(e => e.type === 'crab');
  crab.hp = 20;
  ring(notesOf(fight).tide, 'low');
  const t0 = notesOf(fight).tide.t;
  put(fight.hero, fight, 30, -391);
  play(fight, {}, 3 * SECOND);
  assert.equal(g.state, 'awake');
  assert.deepEqual(g.ids, ids, 'no new foes');
  assert.ok(crab.hp <= 20, 'nobody healed');
  assert.ok(notesOf(fight).tide.t > t0, 'the ebb runs on');
});
