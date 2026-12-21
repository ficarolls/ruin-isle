import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readPart, samples } from '../src/lab/speed.js';

// A part of three seconds at 60 Hz: `calls` gives each callback as [time, drawn], as the main loop reports them.
function part(calls, every = 1) {
  const record = samples({ name: 'test', seconds: 3 });
  record.start = 0;
  record.screenHz = 60;
  for (const [time, drawn] of calls) {
    const i = record.count++;
    record.stamps[i] = time;
    record.cpu[i] = 1;
    record.slots[i] = drawn ? every * 1000 / 60 : 0;
  }
  record.end = calls.at(-1)[0];
  return readPart(record).steady;
}
const at = k => k * 1000 / 60;

test('a gap the pace drew nothing in is the pace', () => {
  const calls = Array.from({ length: 150 }, (_, k) => [at(k), !(k >= 100 && k < 104)]);
  const steady = part(calls);
  assert.equal(steady.missed, 4);
  assert.deepEqual(steady.why, [4, 0, 0, 0, 0, 0]);
});

test('a gap with no callbacks is the browser', () => {
  const calls = Array.from({ length: 150 }, (_, k) => [at(k), true]).filter(([time]) => time < at(100) || time >= at(104));
  const steady = part(calls);
  assert.equal(steady.missed, 4);
  assert.deepEqual(steady.why, [0, 0, 0, 0, 0, 4]);
});

test('the half rhythm skipping every other callback is no fault of the pace', () => {
  const calls = Array.from({ length: 150 }, (_, k) => [at(k), k % 2 === 0]).filter(([time]) => time < at(100) || time >= at(102));
  const steady = part(calls, 2);
  assert.equal(steady.missed, 1);
  assert.deepEqual(steady.why, [0, 0, 0, 0, 0, 1]);
});

test('a frame the browser finished late is its own work, a picture the card finished late is the card', () => {
  const make = field => {
    const record = samples({ name: 'test', seconds: 3 });
    record.start = 0;
    record.screenHz = 60;
    for (let k = 0; k < 150; k++) {
      if (k >= 100 && k < 102) continue;
      const i = record.count++;
      record.stamps[i] = at(k);
      record.cpu[i] = 2;
      record.slots[i] = 1000 / 60;
      if (k === 99) record[field][i] = 20;
    }
    record.end = at(149);
    return readPart(record).steady.why;
  };
  assert.deepEqual(make('render'), [0, 0, 0, 2, 0, 0]);
  assert.deepEqual(make('card'), [0, 0, 0, 0, 2, 0]);
});
