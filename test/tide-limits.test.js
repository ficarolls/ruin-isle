import test from 'node:test';
import assert from 'node:assert/strict';
import { FIGHTS } from '../src/lab/fights.js';
import { TIDE_ENTRIES } from '../src/lab/tide.js';
import { readCheckpoint, step } from '../src/sim.js';
import { keepIsle } from '../src/story.js';
import { weaponOf } from '../src/view/arms.js';
import { summarizeTide, tideJobs } from '../tools/tide-report.mjs';

const tide = FIGHTS['tide-1'];

test('Tide entries: orders, early powers and the two paths down from the ledge', () => {
  const orders = {};
  for (const { name, lit, powers, dawn } of TIDE_ENTRIES) {
    const key = lit.join('/');
    (orders[key] ??= new Set()).add(powers.join('/'));
    const r = tide.setup({ seed: 7 }, name), h = r.hero, f = r.story.fight;
    assert.ok(readCheckpoint(keepIsle(r)), name);
    assert.deepEqual(r.lit, lit);
    assert.deepEqual(r.powers, { spear: true, flame: powers.includes('flame'), hammer: powers.includes('hammer'), dawn });
    assert.ok(!lit.includes('cave') || r.powers.hammer);
    assert.ok(!lit.includes('forest') || r.powers.flame);
    assert.deepEqual(r.arts, { counter: true, plunge: lit.length >= 2, finish: lit.length === 3 });
    assert.equal(r.tale.hunt, lit.length === 1 ? 'none' : 'done');
    assert.equal(r.tale.huntFrom, lit[1] ?? null);
    assert.deepEqual([h.hearts, h.maxHearts], [5 + lit.length, 5 + lit.length]);
    assert.deepEqual([h.state, weaponOf(h), r.cards, r.help], ['move', 'sword', ['wind'], false]);
    assert.deepEqual([r.story.dawn, r.story.mist, r.charge], dawn ? ['taken', 'gone', 1] : ['lying', 'none', 0]);
    // Seed 7 from a new game, small chest, both bells, with or without the spiral.
    assert.deepEqual([r.story.tide.phase, r.story.tide.t, r.story.floater.floated], ['low', dawn ? 2694 : 3111, true]);
    assert.ok(Math.hypot(h.x - 59.9933, h.z + 432.09165) < .01);
    assert.equal(h.y, -9);
    assert.equal(r.tale.entry.y, 3.5);
    const mother = r.enemies.find(e => e.id === f.id);
    assert.deepEqual([f.state, f.tries, f.part, mother.lesson, mother.calm - r.tick], ['on', 1, 0, true, 90]);
    assert.equal(mother.hp, 440 + 110 * lit.length);
    assert.equal(mother.maxHp, mother.hp);
  }
  assert.equal(TIDE_ENTRIES.length, 20);
  assert.deepEqual(Object.fromEntries(Object.entries(orders).map(([k, v]) => [k, v.size])), {
    meadow: 8, 'meadow/forest': 4, 'meadow/cave': 4, 'meadow/forest/cave': 2, 'meadow/cave/forest': 2
  });
});

test('after a first-part loss the ledge is the retry point, the second tideFight starts without a lesson', () => {
  for (const name of ['meadow:spear', 'meadow:spear-dawn']) {
    const r = tide.setup({ seed: 7 }, name), charge = r.charge;
    let retry = null, second = false;
    for (let i = 0; i < 3000 && !second; i++) {
      const dx = 48 - r.hero.x, dz = -445 - r.hero.z, d = Math.hypot(dx, dz);
      const walk = d < .15 ? {} : { x: dx / d, z: dz / d };
      const events = step(r, retry === null ? walk : { z: -1 });
      if (events.some(e => e.type === 'retry')) {
        assert.equal(r.hero.y, 3.5);
        retry = r.tick;
      }
      second = events.some(e => e.type === 'tideFight' && e.state === 'on');
    }
    assert.ok(second && retry !== null && retry < r.tick);
    assert.deepEqual([r.story.fight.tries, r.story.fight.part, r.enemies.find(e => e.guard === 'tide').lesson], [2, 0, false]);
    assert.deepEqual([r.hero.hearts, r.charge, r.cards, r.help, r.tale.fights.tide.defeats], [6, charge, ['wind'], false, 1]);
  }
});

test('the stock tide-1 still starts on the floor, before healing on a retry', () => {
  const r = tide.setup({ seed: 7 });
  assert.deepEqual([r.tick, r.hero.hearts, r.hero.maxHearts, r.cards, r.story.tide.phase], [1, 5, 6, [], 'middle']);
  let second = false;
  while (r.tick < 1300 && !second) second = step(r, {}).some(e => e.type === 'tideFight' && e.state === 'on');
  assert.ok(second);
  assert.deepEqual([r.hero.hearts, r.story.fight.tries, r.enemies.find(e => e.guard === 'tide').lesson], [6, 2, false]);
});

test('Tide report checks whole seed sets and per-entry bands, never rates a sample', () => {
  const seen = Object.fromEntries(tide.seen.map(m => [m, 1]));
  const rows = tideJobs(true).map(job => {
    const first = job.entry === 'meadow:spear';
    const wins = { careful: 100, skilled: first ? 25 : 50, masher: 5 };
    return { ...job, seconds: first ? 120 : 150, won: job.seed <= wins[job.bot], counters: 0, faults: [], limits: [], seen };
  });
  assert.equal(rows.length, 6000);
  assert.equal(tideJobs(false).length, 10);
  const check = () => summarizeTide(rows, true, tide.seen).failures;
  const report = summarizeTide(rows, true, tide.seen);
  assert.deepEqual(report.failures, []);
  assert.equal(report.rows.length, 20 * 3);
  assert.equal(report.orders.length, 5 * 3);
  const careful = report.orders.filter(r => r.bot === 'careful');
  assert.deepEqual(careful.map(r => r.count), [800, 400, 400, 200, 200]);
  assert.deepEqual(careful.map(r => r.combinations), [8, 4, 4, 2, 2]);
  assert.equal(report.orders.find(r => r.order === 'meadow' && r.bot === 'skilled').wins, 375);
  assert.equal(report.rows.find(r => r.entry === 'meadow:spear' && r.bot === 'skilled').winRate, .25);
  // One long win in a second combination does not shift the median of the first three fights.
  const sample = summarizeTide([rows[0], rows[1], rows[300]], false, tide.seen);
  assert.deepEqual(sample.rows.map(r => r.median), [120, 150]);
  assert.equal(sample.orders[0].median, 120);
  const stretched = rows.map(r => r.entry.startsWith('meadow:') ? { ...r, seconds: 151 } : { ...r, seconds: 120 });
  assert.deepEqual(summarizeTide(stretched, true, tide.seen).failures, [
    'Careful order medians differ by more than 25%', 'Careful combination medians differ by more than 25%'
  ]);
  assert.deepEqual(summarizeTide(rows.slice(0, 1), false, tide.seen).failures, []);
  rows[0].seconds = 119;
  rows[1].seconds = 241;
  rows[2].won = false;
  rows[100].won = false;
  rows[205].won = true;
  rows[206].counters = 1;
  rows[207].faults = [{}];
  rows[208].limits = [{}];
  rows[209].seed = 1;
  rows[450].won = true;
  for (const row of rows.slice(300, 600)) { row.seconds = 151; row.seen = {}; }
  const errors = check().join('\n');
  for (const message of ['seed 1: win', 'seed 2: win', 'seed 3: win', '24 wins', '51 wins', '6 wins',
    'seed 7: counter', 'seed 8: inspector', 'seed 9: common', 'expected seeds', 'unseen', 'combination medians']) assert.ok(errors.includes(message), message);
  assert.ok(!errors.includes('order medians'));
});
