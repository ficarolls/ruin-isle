import assert from 'node:assert/strict';
import test from 'node:test';
import { runWorker, stopAll } from '../tools/workers.mjs';

// tools/workers.mjs runs fights' workers so that none can stand still without a word (tools/fights.mjs).
const file = name => new URL(`../tools/fixtures/workers/${name}.mjs`, import.meta.url);

test('a worker names each job before its report comes back', async () => {
  const jobs = [];
  assert.deepEqual(await runWorker(file('reports'), {}, { onBegin: job => jobs.push(job) }), { done: true });
  assert.deepEqual(jobs, ['a short job']);
});

test('a worker that ends without its report fails the run and names its job', async () => {
  await assert.rejects(runWorker(file('leaves'), {}, { label: 'Fight worker for seeds 1,2' }),
    /^Error: Fight worker for seeds 1,2 ended without its report \(on its start\)$/);
});

test('a worker that makes no progress fails the run with the job it stands on', { timeout: 60000 }, async t => {
  // Even starting the thread can take seconds on a busy machine. Advance the clock only once the job starts.
  t.after(stopAll);
  t.mock.timers.enable({ apis: ['Date'] });
  await assert.rejects(runWorker(file('stalls'), {}, { every: 50, onBegin: () => t.mock.timers.tick(16 * 60000) }),
    /made no progress for 16\.0 minutes \(on a job that never ends\)/);
});

test('stopAll ends a worker still running: the run is not kept standing by it', { timeout: 60000 }, async t => {
  t.after(stopAll);
  const running = runWorker(file('stalls'), {}, { onBegin: stopAll });
  await assert.rejects(running, /exited with code 1|ended without its report/);
});
