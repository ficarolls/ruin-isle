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

test('only a higher tick from the active job counts, and each new job starts afresh', async () => {
  const ticks = [], messages = [
    { job: 'first', tick: 600 }, { begin: 'first' }, { job: 'first', tick: 1200 },
    { job: 'first', tick: 1200 }, { job: 'first', tick: 600 }, { job: 'first', tick: NaN },
    { begin: 'next' }, { job: 'first', tick: 1800 }, { job: 'next', tick: 600 }, { job: 'next', tick: 1200 }
  ];
  const report = await runWorker(file('reports'), { messages }, { onTick: (job, tick) => ticks.push([job, tick]) });
  assert.deepEqual(ticks, [['first', 1200], ['next', 600], ['next', 1200]]);
  assert.deepEqual(report, { done: true });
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

test('the timeout counts from the last advance and names its tick', { timeout: 60000 }, async t => {
  t.after(stopAll);
  t.mock.timers.enable({ apis: ['Date'] });
  await assert.rejects(runWorker(file('stalls'), { tick: 600 }, {
    every: 50,
    onBegin: () => t.mock.timers.tick(12 * 60000),
    onTick: () => t.mock.timers.tick(16 * 60000)
  }), /made no progress for 16\.0 minutes \(on a job that never ends tick 600\)/);
});
