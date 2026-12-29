// node tools/tide-limits.mjs --sample   (seed 7, diagnostics only)
// node tools/tide-limits.mjs --full     (100 seeds for each entry and bot)
// stdout is JSON. Keep the individual runs to reproduce any failure.
import { availableParallelism } from 'node:os';
import { isMainThread, parentPort, workerData } from 'node:worker_threads';
import { FIGHTS, limitsOf, playFight } from '../src/lab/fights.js';
import { summarizeTide, tideJobs } from './tide-report.mjs';
import { runWorker, stopAll } from './workers.mjs';

function play({ entry, bot, seed }) {
  const job = `${entry} ${bot} seed ${seed}`;
  parentPort.postMessage({ begin: job });
  const start = performance.now();
  const result = playFight('tide-1', bot, seed, { entry, onTick: tick => parentPort.postMessage({ job, tick }) });
  const ms = Math.round(performance.now() - start);
  return { entry, bot, seed, ms, ...result, limits: limitsOf('tide-1', bot, seed, result) };
}

async function main() {
  const mode = process.argv[2];
  if (process.argv.length !== 3 || !['--sample', '--full'].includes(mode)) throw Error('Use --sample or --full');
  const full = mode === '--full', list = tideJobs(full);
  const lanes = full ? Math.min(4, availableParallelism()) : 1;
  let started = 0;
  const start = performance.now();
  const groups = Array.from({ length: lanes }, (_, i) => list.filter((_, j) => j % lanes === i));
  const runs = (await Promise.all(groups.map(group => runWorker(new URL(import.meta.url), group, {
    onBegin(job) { if (++started % 50 === 1 || !full) console.error(`${started}/${list.length} ${job}`); }
  }))).catch(error => { stopAll(); throw error; })).flat();
  const report = summarizeTide(runs, full, FIGHTS['tide-1'].seen);
  console.log(JSON.stringify({ mode, lanes, ms: Math.round(performance.now() - start), ...report, runs }));
  if (report.failures.length) process.exitCode = 1;
}

if (isMainThread) await main();
else parentPort.postMessage(workerData.map(play));
