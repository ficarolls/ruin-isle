// node tools/tide-limits.mjs --sample   (seed 7, diagnostics only)
// node tools/tide-limits.mjs --full     (100 seeds for each entry and bot)
// Optional: --resume .local/tide-run --lanes 2. Ctrl+C finishes the active fights before unlocking.
// stdout is JSON. Keep the individual runs to reproduce any failure.
import { availableParallelism } from 'node:os';
import { isMainThread, parentPort, workerData } from 'node:worker_threads';
import { FIGHTS, limitsOf, playFight } from '../src/lab/fights.js';
import { summarizeTide, tideJobs } from './tide-report.mjs';
import { openTide, saveTideRow, tidePlan, tideVersion } from './tide-resume.mjs';
import { runWorker, stopAll } from './workers.mjs';

function play({ entry, bot, seed }) {
  const job = `${entry} ${bot} seed ${seed}`;
  parentPort.postMessage({ begin: job });
  const start = performance.now();
  const result = playFight('tide-1', bot, seed, { entry, onTick: tick => parentPort.postMessage({ job, tick }) });
  return { entry, bot, seed, ms: Math.round(performance.now() - start), ...result };
}

function options([mode, ...args]) {
  const usage = 'Use --sample or --full [--resume .local/DIR] [--lanes 1..4]';
  if (!['--sample', '--full'].includes(mode)) throw Error(usage);
  let resume, lanes;
  for (let i = 0; i < args.length; i += 2) {
    const value = args[i + 1];
    if (args[i] === '--resume' && !resume && value && !value.startsWith('--')) resume = value;
    else if (args[i] === '--lanes' && !lanes && /^[1-4]$/.test(value)) lanes = Number(value);
    else throw Error(usage);
  }
  return { mode, resume, lanes: Math.min(availableParallelism(), lanes ?? (mode === '--full' ? 4 : 1)) };
}

async function main() {
  const { mode, resume, lanes } = options(process.argv.slice(2));
  const full = mode === '--full', list = tideJobs(full);
  const version = resume && tideVersion();
  const store = resume && openTide(resume, tidePlan(mode, version, list));
  const pending = store?.pending ?? list.map((job, index) => ({ job, index }));
  const stop = new Int32Array(new SharedArrayBuffer(4));
  const interrupt = () => {
    Atomics.store(stop, 0, 1);
    console.error('Stopping after active fights. Run the same command to resume.');
  };
  if (store) {
    console.error(`Reused ${list.length - pending.length}/${list.length}, pending ${pending.length}`);
    process.on('SIGINT', interrupt);
    process.on('SIGTERM', interrupt);
  }
  let started = 0, writing = false;
  const start = performance.now();
  try {
    const groups = Array.from({ length: Math.min(lanes, pending.length) }, (_, i) => pending.filter((_, j) => j % lanes === i));
    writing = true;
    const batches = await Promise.all(groups.map(group => runWorker(new URL(import.meta.url), { group, stop, target: store?.target, version }, {
      onBegin(job) { if (++started % 50 === 1 || !full) console.error(`${started}/${pending.length} ${job}`); }
    })));
    // Each worker sends its final message only after its last publication. On abnormal termination
    // stopAll cannot guarantee that yet, so leave the coordinator lock for manual inspection.
    writing = false;
    if (store && JSON.stringify(version) !== JSON.stringify(tideVersion())) throw Error('Tide version changed during the run');
    if (Atomics.load(stop, 0)) { process.exitCode = 130; return; }
    const runs = store ? store.results() : batches.flat();
    for (const r of runs) r.limits = limitsOf('tide-1', r.bot, r.seed, r);
    const report = summarizeTide(runs, full, FIGHTS['tide-1'].seen);
    console.log(JSON.stringify({ mode, lanes, ms: Math.round(performance.now() - start), ...report, runs }));
    if (report.failures.length) process.exitCode = 1;
  } finally {
    if (writing) {
      stopAll();
      if (store) console.error('Worker failure. Check for active writers before clearing coordinator.lock in ' + resume);
    } else store?.close();
  }
}

if (isMainThread) await main();
else {
  const { group, target, stop, version } = workerData, results = [];
  if (target && JSON.stringify(version) !== JSON.stringify(tideVersion())) throw Error('Worker loaded a different Tide version');
  for (const { job, index } of group) {
    if (Atomics.load(stop, 0)) break;
    const row = play(job);
    if (target) saveTideRow(target, index, row);
    else results.push(row);
  }
  parentPort.postMessage(results);
}
