import test from 'node:test';
import assert from 'node:assert/strict';
import { LEVEL, SECOND, TIMES, WALL, front, keepTide, levels, mask, newTide, readTide, ring, stage, step, surface } from '../src/levels/isle/shore/tide.js';

const run = (tide, seconds, events = []) => { for (let k = 0; k < seconds * SECOND; k++) step(tide, events); return events; };

test('the tide: low falls in 6 s and lasts 72 s, high rises in 8 s, middle ends either now', () => {
  const t = newTide();
  assert.equal(ring(t, 'low'), true);
  run(t, 3);
  assert.ok(levels(t).ahead < 0 && levels(t).ahead > LEVEL.low, 'half way down at 3 s');
  run(t, 3);
  assert.equal(levels(t).ahead, LEVEL.low, 'out at 6 s');
  assert.equal(stage(t), 'out');
  run(t, 46);
  assert.equal(stage(t), 'warn', 'the white line at 52 s');
  run(t, 20);
  assert.equal(stage(t), 'wave', 'the wall at 72 s');
  assert.ok(Math.abs(front(t) - WALL.from) < .2);
  // It runs south at 9 m/s until it has passed the beach.
  const z = front(t);
  run(t, 1);
  assert.ok(Math.abs(front(t) - z - 9) < .2);
  run(t, 20);
  assert.equal(t.phase, 'middle');
  assert.equal(levels(t).ahead, 0);

  const h = newTide();
  ring(h, 'high');
  run(h, 8);
  assert.ok(Math.abs(levels(h).ahead - LEVEL.high) < 1e-9, 'high in 8 s');
  // The small bell while it stands high: it falls now.
  ring(h, 'middle');
  assert.equal(stage(h), 'drain');
  run(h, 10.1);
  assert.equal(h.phase, 'middle');

  const m = newTide();
  ring(m, 'low');
  run(m, 10);
  ring(m, 'middle');
  assert.equal(stage(m), 'warn', 'the small bell in an ebb: the white line now');
  run(m, TIMES.late / SECOND);
  assert.equal(stage(m), 'wave', 'and the wall 20 s later');
});

test('a bell answers only for what the sea can do next: at most one thing waits, no level jumps', () => {
  const t = newTide();
  ring(t, 'low');
  run(t, 1);
  // In a running ebb both bells give the dull knock and nothing waits (careless blows queued three floods by hand).
  const ev = [];
  assert.equal(ring(t, 'high', ev), false);
  assert.equal(ring(t, 'low', ev), false);
  assert.deepEqual(ev.filter(e => e.type === 'bell').map(e => e.answer), ['none', 'none']);
  assert.deepEqual(t.queue, []);
  run(t, 120);
  assert.equal(t.phase, 'middle');
  // The flood: the small bell again is a dull knock; the great bell waits, once; a second blow changes nothing.
  ring(t, 'high');
  run(t, 2);
  const flood = [];
  assert.equal(ring(t, 'high', flood), false);
  ring(t, 'low', flood);
  ring(t, 'low', flood);
  assert.deepEqual(flood.filter(e => e.type === 'bell').map(e => e.answer), ['none', 'waits', 'none']);
  assert.deepEqual(t.queue, ['low']);
  let last = surface(t, 0, -400), worst = 0;
  for (let k = 0; k < 200 * SECOND; k++) {
    step(t);
    const now = surface(t, 0, -400);
    worst = Math.max(worst, Math.abs(now - last));
    last = now;
  }
  // The deepest jump in one tick is the wall passing (6 m over its 3 m step at .15 m a tick, and its crest).
  assert.ok(worst < 1.2, `the water jumped ${worst} m in a tick`);
  assert.equal(t.phase, 'middle', 'the ebb came after the flood, and its wall passed');
  assert.equal(t.queue.length, 0);
  // With the ship across the gut the small bell has nothing to do; without her (lost, a reload) a second flood comes.
  assert.equal(ring(t, 'high', [], { across: true }), false);
  assert.equal(t.phase, 'middle');
  assert.equal(ring(t, 'high', [], { across: false }), true);
  assert.equal(t.phase, 'high');
});

test('the water is whole in the bay and none out at sea', () => {
  assert.equal(mask(0, -400), 1);
  assert.equal(mask(0, -600), 0);
  assert.equal(mask(400, -400), 0);
  assert.equal(mask(0, -300), 0);
  const t = newTide();
  ring(t, 'low');
  run(t, 7);
  assert.equal(surface(t, 0, -400), LEVEL.low);
  assert.equal(surface(t, 0, -700) + 0, 0);
});

test('a tide saved in the middle of an ebb goes on from its tick', () => {
  const t = newTide();
  ring(t, 'low');
  run(t, 70);
  const copy = readTide(JSON.parse(JSON.stringify(keepTide(t))));
  for (let k = 0; k < 30 * SECOND; k++) {
    step(t);
    step(copy);
    assert.equal(surface(copy, 10, -380), surface(t, 10, -380));
  }
  assert.equal(readTide({ phase: 'sideways', t: 0 }), null);
  assert.equal(readTide({ phase: 'low', t: -1 }), null);
});
