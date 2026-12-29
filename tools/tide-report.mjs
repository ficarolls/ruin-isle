import { TIDE_ENTRIES } from '../src/lab/tide.js';

const bots = ['careful', 'skilled', 'masher'];
export function tideJobs(full) {
  const list = [];
  for (const profile of TIDE_ENTRIES) {
    const { name, lit, powers, dawn } = profile;
    // Sample both proven roads with all three bots, plus one careful per later order.
    const basic = powers.length === lit.length + Number(dawn);
    if (!full && !basic) continue;
    for (const bot of bots) {
      if (full) {
        for (let seed = 1; seed <= 100; seed++) list.push({ entry: name, bot, seed });
      } else if (lit.length === 1 || bot === 'careful' && dawn === (lit[1] === 'forest')) {
        list.push({ entry: name, bot, seed: 7 });
      }
    }
  }
  return list;
}

export function summarizeTide(runs, full, moves) {
  const failures = [], rows = [], medians = [];
  for (const r of runs) {
    const key = `${r.entry} ${r.bot} seed ${r.seed}`;
    if (r.faults.length) failures.push(`${key}: inspector faults`);
    if (r.limits.length) failures.push(`${key}: common limits`);
    if (r.bot === 'careful' && (!r.won || !(r.seconds >= 120 && r.seconds <= 240))) {
      failures.push(`${key}: win in 120–240 s required, got ${r.won ? 'win' : 'loss'} at ${r.seconds.toFixed(3)} s`);
    }
    if (r.bot === 'masher' && r.counters) failures.push(`${key}: counter`);
  }
  for (const { name } of TIDE_ENTRIES) {
    const group = runs.filter(r => r.entry === name);
    if (!full && !group.length) continue;
    const unseen = moves.filter(move => !group.some(r => r.seen[move]));
    if (full && unseen.length) failures.push(`${name}: unseen ${unseen.join(', ')}`);
    for (const bot of bots) {
      const batch = group.filter(r => r.bot === bot);
      if (!full && !batch.length) continue;
      const times = batch.filter(r => r.won).map(r => r.seconds).sort((a, b) => a - b);
      const wins = times.length;
      const median = wins ? (times[Math.floor((wins - 1) / 2)] + times[Math.floor(wins / 2)]) / 2 : null;
      rows.push({ entry: name, bot, count: batch.length, wins, median, unseen });
      if (!full) continue;
      if (batch.length !== 100 || new Set(batch.map(r => r.seed)).size !== 100 ||
          batch.some(r => !Number.isInteger(r.seed) || r.seed < 1 || r.seed > 100)) failures.push(`${name} ${bot}: expected seeds 1–100`);
      if (bot === 'careful' && median !== null) medians.push(median);
      if (bot === 'skilled' && (wins < 25 || wins > 50) || bot === 'masher' && wins > 5) failures.push(`${name} ${bot}: ${wins} wins`);
    }
  }
  if (full && Math.max(...medians) > Math.min(...medians) * 1.25) failures.push('Careful medians differ by more than 25%');
  return { rows, failures };
}
