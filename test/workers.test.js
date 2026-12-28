import assert from 'node:assert/strict';
import test from 'node:test';
import { runWorker, stopAll } from '../tools/workers.mjs';

// tools/workers.mjs runs fights' workers so that none can stand still without a word (tools/fights.mjs).
const file = name => new URL(`../tools/fixtures/workers/${name}.mjs`, import.meta.url);

test('a worker\'s report comes back', async () => {
  assert.deepEqual(await runWorker(file('reports'), {}), { done: true });
});

test('a worker that ends without its report fails the run and names its job', async () => {
  await assert.rejects(runWorker(file('leaves'), {}, { label: 'Fight worker for seeds 1,2' }),
    /^Error: Fight worker for seeds 1,2 ended without its report \(on its start\)$/);
});

test('a worker that makes no progress fails the run with the job it stands on', async () => {
  await assert.rejects(runWorker(file('stalls'), {}, { stuckMinutes: .02, every: 50 }),
    /made no progress for 0\.0 minutes \(on a job that never ends\)/);
});

test('stopAll ends a worker still running: the run is not kept standing by it', async () => {
  const running = runWorker(file('stalls'), {}, { stuckMinutes: 60, every: 50 });
  await new Promise(resolve => setTimeout(resolve, 200));
  stopAll();
  await assert.rejects(running, /exited with code 1|ended without its report/);
});
