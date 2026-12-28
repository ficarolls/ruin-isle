import { Worker } from 'node:worker_threads';

// Worker threads that cannot stand still without a word (tools/fights.mjs). A worker posts { begin: 'its job' } as it
// begins each job, optional { job, tick } updates and one last message, its report. Only a higher tick for the
// current job resets the watch between starts. The caller stops the others with `stopAll` on failure.

const running = new Set();

/** Runs `file` as a worker with `workerData`; resolves with its report. `label` names it in an error. */
export function runWorker(file, workerData, { label = 'Worker', stuckMinutes = 15, every = 30000, onBegin, onTick } = {}) {
  return new Promise((resolve, reject) => {
    const worker = new Worker(file, { workerData });
    running.add(worker);
    let job, tick = 0, since = Date.now(), done = false;
    const end = () => { done = true; clearInterval(watch); running.delete(worker); };
    const fail = why => {
      if (done) return;
      end();
      worker.terminate();
      reject(new Error(`${label} ${why} (on ${job ?? 'its start'}${tick ? ` tick ${tick}` : ''})`));
    };
    const watch = setInterval(() => {
      const minutes = (Date.now() - since) / 60000;
      if (minutes > stuckMinutes) fail(`made no progress for ${minutes.toFixed(1)} minutes`);
    }, every);
    watch.unref();                                         // the worker holds the run open, never this watch alone
    worker.on('message', message => {
      if (done) return;
      if (message?.begin) { job = message.begin; tick = 0; since = Date.now(); onBegin?.(job); return; }
      if (message?.job !== undefined) {
        if (job === message.job && Number.isSafeInteger(message.tick) && message.tick > tick) {
          tick = message.tick;
          since = Date.now();
          onTick?.(job, tick);
        }
        return;
      }
      end();
      resolve(message);
    });
    worker.once('error', error => fail(`failed: ${error.message}`));
    worker.once('exit', code => fail(code ? `exited with code ${code}` : 'ended without its report'));
  });
}

/** Stops every worker still running: a run that has failed must not be kept standing by the others. */
export function stopAll() {
  for (const worker of running) worker.terminate();
}
