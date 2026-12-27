import test from 'node:test';
import assert from 'node:assert/strict';
import { createStream } from '../src/view/stages/isle/stream.js';

/** A stream whose loads are settled by hand: each call gives a promise the test resolves or rejects. */
function harness() {
  const calls = [], shown = [], dropped = [], live = new Set(), failed = [];
  let peak = 0;
  const stream = createStream({
    load(part) {
      let settle;
      const promise = new Promise((resolve, reject) => { settle = { resolve, reject }; });
      const id = `${part}#${calls.length}`;
      calls.push({ part, ...settle });
      live.add(id);
      peak = Math.max(peak, live.size);
      return promise.then(() => id, error => { live.delete(id); throw error; });
    },
    drop(picture) { dropped.push(picture); live.delete(picture); },
    show(part) { shown.push(part); },
    fail(part, error) { failed.push([part, error.message]); }
  });
  return { stream, calls, shown, dropped, live, failed, get peak() { return peak; } };
}
const flush = () => new Promise(resolve => setImmediate(resolve));

test('a cold load shows the part once it arrives; until then the plain picture stands', async () => {
  const h = harness();
  h.stream.want('yard', 0);
  h.stream.update(100);
  assert.equal(h.calls.length, 0, 'waits for the hero to settle');
  h.stream.update(700);
  assert.equal(h.calls.length, 1);
  assert.equal(h.stream.full, null);
  h.calls[0].resolve();
  await flush();
  assert.equal(h.stream.full, 'yard');
  assert.deepEqual(h.shown, ['yard']);
});

test('a failed load tries again later, and a slow one for a part already left never shows', async () => {
  const h = harness();
  h.stream.want('hearth', 0);
  h.stream.update(700);
  h.calls[0].reject(new Error('offline'));
  await flush();
  assert.equal(h.stream.full, null);
  // The wait is counted from the failure, not from when the load began.
  h.stream.update(800);
  h.stream.update(2000);
  assert.equal(h.calls.length, 1, 'not at once');
  h.stream.update(4700);
  assert.equal(h.calls.length, 1, 'not before 4 s after the failure');
  h.stream.update(4800);
  assert.equal(h.calls.length, 2, 'again after a while');
  h.stream.want('yard', 5000);
  h.calls[1].resolve();
  await flush();
  assert.equal(h.stream.full, null, 'the hearth came too late');
  assert.equal(h.dropped.length, 1);
  h.stream.update(5700);
  assert.equal(h.calls.at(-1).part, 'yard');
});

test('turning round on the border ten times starts no load; flying across swaps one full picture for the next', async () => {
  const h = harness();
  h.stream.want('yard', 0);
  h.stream.update(700);
  h.calls[0].resolve();
  await flush();
  for (let i = 0; i < 10; i++) {
    h.stream.want(i % 2 ? 'yard' : 'hearth', 1000 + i * 300);
    h.stream.update(1000 + i * 300 + 200);
  }
  assert.equal(h.calls.length, 1);
  assert.equal(h.stream.full, 'yard', 'the full yard stays while the hero turns on the border');
  h.stream.want('hearth', 5000);
  h.stream.update(5700);
  assert.equal(h.calls.length, 2);
  assert.equal(h.stream.full, 'yard', 'the old one stays until the new one is ready');
  h.calls[1].resolve();
  await flush();
  assert.equal(h.stream.full, 'hearth');
  assert.equal(h.dropped.length, 1, 'the yard went when the hearth came');
  assert.ok(h.peak <= 2, `at most one full and one loading: ${h.peak}`);
});

test('a build that throws is told once, the plain picture stays, and it is tried again while wanted', async () => {
  const h = harness();
  h.stream.want('forest', 0);
  h.stream.update(700);
  h.calls[0].reject(new Error('merge failed'));
  await flush();
  h.stream.update(800);
  assert.equal(h.stream.full, null, 'the plain picture stands');
  h.stream.update(4900);
  assert.equal(h.calls.length, 2, 'tried again');
  h.calls[1].reject(new Error('merge failed'));
  await flush();
  h.stream.update(5000);
  assert.deepEqual(h.failed, [['forest', 'merge failed']], 'told once');
});
