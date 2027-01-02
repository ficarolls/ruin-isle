import test from 'node:test';
import assert from 'node:assert/strict';
// Load the stage first to catch a memory that imports the level registry through enemies.
import { terraceView } from '../src/view/stages/isle/terrace/index.js';
import { createRun, readCheckpoint, step } from '../src/sim.js';
import { endMemory, keepIsle, mayLight, QUIET, talePhase } from '../src/story.js';
import { LEVELS } from '../src/levels/index.js';
import { TERRACE, beginMemory } from '../src/levels/isle/terrace/index.js';
import { hand } from '../src/levels/isle/terrace/cage.js';
import { DAWN } from '../src/levels/isle/shore/script.js';
import { taviLook, LANTERN } from '../src/view/arms.js';
import { SOUNDS } from '../src/sound/effects.js';
import { belongs } from '../src/sound/places.js';

const regions = ['forest', 'cave', 'shore'];
const orders = regions.flatMap(a => regions.filter(b => b !== a).map(b => [a, b, regions.find(c => c !== a && c !== b)]));
function play(r, ticks, input = {}) {
  const events = [];
  for (let i = 0; i < ticks; i++) events.push(...step(r, input));
  return events;
}
function beforeLast(order, seed = 7) {
  const r = createRun({ level: 'isle', seed });
  r.tale.phase = 'isle';
  r.film = null;
  for (const part of ['meadow', ...order.slice(0, 2)]) {
    talePhase(r, [{ type: 'light', part }]);
    endMemory(r);
    if (r.lit.length === 2) {
      assert.equal(mayLight(r, order[1]), false);
      r.tale.hunt = 'done';
    }
  }
  LEVELS.isle.goTo(r, order[2], []);
  return r;
}
function stand(r, p) {
  const { x, y, z } = p;
  Object.assign(r.hero, { x, y, z, top: y, px: x, py: y, pz: z, fx: 1, fz: 0, air: 0, on: 0,
    vy: 0, state: 'move', safe: { x, y, z, support: 0 } });
}
function begin(order = orders[0], seed, weapon = 'sword') {
  const r = beforeLast(order, seed), part = order[2];
  talePhase(r, [{ type: 'guardian', name: part }]);
  assert.ok(r.tale.entry);
  talePhase(r, [{ type: 'awake', name: part }]);
  assert.equal(r.tale.entry, null);
  talePhase(r, [{ type: 'light', part }]);
  stand(r, LEVELS.isle.fireAt(r, part));
  r.hero.weapon = weapon;
  talePhase(r, []);
  assert.equal(r.part, 'terrace');
  assert.equal(r.story.n, 4);
  return r;
}
function returned(r, back) {
  assert.equal(r.part, back.part);
  assert.equal(r.tale.phase, 'bridge');
  assert.equal(r.tale.memory, null);
  assert.equal(r.memoryBack, null);
  assert.equal(r.film, null);
  for (const k of ['x', 'y', 'z']) assert.equal(r.hero[k], back[k], back.part + ' ' + k);
  assert.ok(readCheckpoint(keepIsle(r)));
}

test('the fourth fire in every order: replay the whole memory on Continue and return to its own bowl', () => {
  for (const order of orders) {
    const r = begin(order), back = r.memoryBack;
    Object.assign(r.friends, { mirel: 'helped', nib: 'gone' });
    play(r, 25);
    const save = keepIsle(r);
    assert.equal(save.part, order[2]);
    assert.ok(readCheckpoint(save));
    const loaded = createRun({ checkpoint: save });
    assert.equal(loaded.part, order[2]);
    assert.equal(loaded.tale.entry, null);
    step(loaded, {});
    assert.equal(loaded.story.n, 4);
    assert.equal(loaded.story.age, 0);
    const start = loaded.memoryBack;
    play(loaded, 59, { powerHeld: true });
    assert.equal(loaded.part, 'terrace');
    step(loaded, { powerHeld: true });
    returned(loaded, start);
    assert.equal(loaded.friends.mirel, 'helped');
    assert.equal(loaded.friends.nib, 'gone');
    const events = play(r, 50 * 60 - 25);
    assert.equal(events.filter(e => e.line === 'm4Back').length, 1);
    returned(r, back);
  }
});

test('the cage: point and cut without a step, flash once per hand, no wound even if he does nothing', () => {
  const r = begin(), hearts = r.hero.hearts;
  const events = play(r, 326);
  assert.ok(events.some(e => e.type === 'cageBeat' && SOUNDS.cageBeat.choose(e) === 'heartbeat'));
  assert.ok(belongs('heartbeat', 'isle', new Set(['terrace'])));
  const p = hand(r.story), light = r.story.light;
  const input = { x: Math.sin(p.a), z: Math.cos(p.a), strike: true, run: true, jump: true, power: true, dash: true };
  const copy = { ...input };
  step(r, input);
  assert.deepEqual(input, copy);
  play(r, 26);
  assert.equal(r.story.struck, 0);
  assert.ok(r.story.light > light);
  assert.equal(r.hero.x, TERRACE.x);
  assert.equal(r.hero.z, TERRACE.z);
  assert.equal(r.hero.y, TERRACE.y);
  assert.equal(r.hero.haste, 0);
  play(r, 6 * 60 + 55);
  assert.ok(r.story.light < light);
  assert.equal(r.hero.hearts, hearts);
  const back = r.memoryBack;
  play(r, 60, { ...input, powerHeld: true });
  returned(r, back);
  step(r, {});
  assert.equal(r.hero.state, 'move');
  assert.equal(r.hero.air, 0);
});

test('the first lesson keeps its own controls and returns to the meadow', () => {
  const r = createRun({ level: 'isle', seed: 8 });
  r.tale.phase = 'isle';
  talePhase(r, [{ type: 'light', part: 'meadow' }]);
  beginMemory(r, []);
  LEVELS.isle.goTo(r, 'terrace', []);
  const x = r.hero.x;
  play(r, 8, { x: 1 });
  assert.notEqual(r.hero.x, x);
  play(r, 60, { powerHeld: true });
  assert.equal(r.part, 'meadow');
  assert.equal(r.arts.counter, true);
});

test('Flick waits through the Dawn and the full silence, mends once, and a film alone never starts it', () => {
  for (const overdue of [true, false]) {
    const r = beforeLast(['forest', 'cave', 'shore']);
    stand(r, DAWN);
    Object.assign(r.story.tide, { phase: 'low', t: 450 });
    const until = r.tale.quietUntil;
    if (overdue) r.tale.clock = until;
    const quiet = createRun({ checkpoint: keepIsle(r) });
    assert.equal(quiet.tale.quietUntil, until);
    assert.equal(taviLook(quiet).lantern, LANTERN[3] / 2);
    assert.equal(taviLook(r).lantern, LANTERN[3] / 2);
    const ev = play(r, 240);
    assert.equal(r.film, 'dawn');
    assert.equal(taviLook(r).lantern, LANTERN[3] / 2);
    assert.equal(r.tale.mended, false);
    assert.equal(r.tale.quietUntil, until);
    ev.push(...play(r, 60));
    assert.equal(r.film, null);
    assert.equal(r.powers.dawn, true);
    if (!overdue) {
      assert.equal(r.tale.mended, false);
      assert.equal(taviLook(r).lantern, LANTERN[3] / 2);
      assert.equal(until - r.tale.clock, QUIET - 300);
      r.tale.clock = until - 1;
      talePhase(r, ev);
    }
    assert.equal(r.tale.mended, true);
    assert.equal(taviLook(r).lantern, LANTERN[3]);
    r.film = 'memory';
    talePhase(r, ev);
    r.film = null;
    talePhase(r, ev);
    assert.equal(ev.filter(e => e.line === 'mend').length, 1);
  }
});

test('the cloak and sword are Halden’s only in the cage, with Tavi’s loadout intact on either exit', () => {
  for (const weapon of ['hammer', 'spear']) {
    const r = begin(orders[0], 5, weapon), back = r.memoryBack;
    assert.deepEqual(terraceView.heroPose(r), { adult: true, weapon: 'sword' });
    assert.equal(r.story.young, true);
    play(r, 326);
    const p = hand(r.story);
    step(r, { x: -Math.sin(p.a), z: -Math.cos(p.a), strike: true });
    assert.equal(r.hero.move?.weapon, 'sword');
    play(r, 20);
    assert.equal(r.story.struck, -1);
    assert.equal(r.hero.x, TERRACE.x);
    assert.equal(r.hero.z, TERRACE.z);
    play(r, 59, { powerHeld: true });
    step(r, {});
    assert.equal(r.story.skip, 0);
    play(r, 59, { powerHeld: true });
    step(r, { powerHeld: true, dash: true, jump: true, strike: true, power: true });
    returned(r, back);
    assert.equal(terraceView.heroPose(r), null);
    assert.equal(r.hero.weapon, weapon);
    assert.equal(play(r, 15).some(e => ['dash','jump','swing'].includes(e.type)), false);
  }
});

test('the lamp is dark before meeting Flick. No film can mend him early', () => {
  const r = createRun({ level: 'isle' });
  assert.equal(taviLook(r).lantern, 0);
  const c = begin();
  c.tale.clock = c.tale.quietUntil;
  const events = play(c, 120);
  assert.equal(c.tale.mended, false);
  assert.equal(taviLook(c).lantern, LANTERN[4] / 2);
  events.push(...play(c, 60, { powerHeld: true }));
  assert.equal(events.filter(e => e.line === 'mend').length, 1);
  assert.equal(taviLook(c).lantern, LANTERN[4]);
});

test('all six orders on twenty seeds owe the cage once, and only after the fourth fire', () => {
  for (const order of orders) for (let seed = 1; seed <= 20; seed++) {
    const r = begin(order, seed), back = r.memoryBack;
    assert.deepEqual(r.lit, ['meadow', ...order]);
    const events = play(r, 60, { powerHeld: true });
    returned(r, back);
    talePhase(r, events);
    assert.equal(events.filter(e => e.type === 'memory' && e.n === 4 && e.over).length, 1);
    assert.equal(r.part, back.part);
  }
});
