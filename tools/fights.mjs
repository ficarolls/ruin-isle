import { writeFileSync } from 'node:fs';
import { availableParallelism } from 'node:os';
import { isMainThread, parentPort, workerData } from 'node:worker_threads';
import { runWorker, stopAll } from './workers.mjs';
import { BOTS, BOT_NAMES } from '../src/lab/bots.js';
import { FIGHTS, GUARDIAN_MOVES, LOADOUTS, guardianBlows, kingAtRange, limitsOf, playFight, playLevel } from '../src/lab/fights.js';
import { step } from '../src/sim.js';
import { LEVELS } from '../src/levels/index.js';
import { wayBack } from '../src/lab/reach.js';
import { playOrder, ROUTE } from '../src/lab/travel.js';

const travelling = BOT_NAMES.filter(name => name !== 'idle');
const fightBots = (opts, name) => ['vigil-king', 'summit-halden'].includes(name) && !opts.namedBots ? [...opts.bots, 'skilled'] : opts.bots;
// The explorer knows the meadow's secrets: it plays the meadow only, unless --bot names it.
const botsFor = (opts, level) => opts.namedBots ? opts.levelBots : LEVELS[level].prologue ? [...opts.levelBots, 'idle', 'walker', 'skilled'] : LEVELS[level].secretChests?.length ? [...opts.levelBots, 'explorer'] : opts.levelBots;
const usage = 'node tools/fights.mjs [--seeds 20] [--fight fight-or-level,...] [--bot name,...] [--levels] [--loadout 0|2|5] [--json FILE] [--quick] [--order part,...] [--blows]';

function options(args) {
  const opts = { seedCount: 20, fights: Object.keys(FIGHTS), bots: BOT_NAMES, loadouts: Object.keys(LOADOUTS) };
  let selected, allLevels = false, levelBots;
  for (let i = 0; i < args.length; i++) {
    const key = args[i];
    if (key === '--quick') opts.quick = true;
    else if (key === '--blows') opts.blows = true;
    else if (key === '--levels') allLevels = true;
    else if (['--seeds', '--fight', '--bot', '--json', '--loadout', '--order'].includes(key)) {
      const value = args[++i];
      if (!value || value.startsWith('--')) throw new Error(`Missing value for ${key}`);
      if (key === '--seeds') {
        opts.seedCount = Number(value);
        if (!Number.isSafeInteger(opts.seedCount) || opts.seedCount < 1) throw new Error('Seed count must be a positive integer');
        opts.explicitSeeds = true;
      } else if (key === '--json') opts.file = value;
      else if (key === '--order') {
        opts.order = value.split(',');
        for (const name of opts.order) if (!Object.hasOwn(ROUTE, name)) throw new Error(`Unknown route ${name}`);
      }
      else if (key === '--loadout') {
        if (!Object.hasOwn(LOADOUTS, value)) throw new Error(`Unknown loadout ${value}: use ${Object.keys(LOADOUTS).join(', ')}`);
        opts.loadouts = [value];
      }
      else {
        const table = key === '--fight' ? { ...FIGHTS, ...LEVELS } : BOTS;
        const names = [...new Set(value.split(','))];
        for (const name of names) if (!Object.hasOwn(table, name)) throw new Error(`Unknown ${key.slice(2)} ${name}`);
        if (key === '--fight') selected = names;
        else opts.bots = levelBots = names;
      }
    } else throw new Error(`Unknown option ${key}`);
  }
  if (selected) opts.fights = selected.filter(name => Object.hasOwn(FIGHTS, name));
  opts.levels = selected?.filter(name => Object.hasOwn(LEVELS, name)) ?? [];
  // A place still being built plays its fights only; the whole of it is played once it is done, or when named.
  if ((!selected && !levelBots) || allLevels) opts.levels = Object.keys(LEVELS).filter(name => !LEVELS[name].unfinished || selected?.includes(name));
  opts.levelBots = levelBots ?? travelling;
  opts.namedBots = Boolean(levelBots);
  if (opts.quick && !opts.explicitSeeds) opts.seedCount = 3;
  if (opts.loadouts.length === 1 && !loadoutFights(opts).length) {
    throw new Error(`--loadout needs one of the loadout fights: ${LOADOUT_FIGHTS.join(', ')}`);
  }
  return opts;
}

const measure = values => {
  const sorted = [...values].sort((a, b) => a - b), mid = Math.floor(sorted.length / 2);
  return { median: sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2,
    min: sorted[0], max: sorted.at(-1) };
};
const mean = values => values.reduce((a, b) => a + b, 0) / values.length;
const fmt = n => n.toFixed(1);
const span = ({ median, min, max }) => `${fmt(median)} [${fmt(min)}–${fmt(max)}]`;
const seeds = n => Array.from({ length: n }, (_, i) => i + 1);

const LOADOUT_FIGHTS = ['court-wave-1', 'court-wave-2', 'story-warden'];
const loadoutFights = opts => opts.fights.filter(name => LOADOUT_FIGHTS.includes(name));

// A long duel may outlast the watch on a busy machine. Send the simulation tick, never a heartbeat on a timer.
function begin(job) {
  if (isMainThread) return;
  parentPort.postMessage({ begin: job });
  return tick => parentPort.postMessage({ job, tick });
}

function runFights(opts, numbers) {
  const fights = [], levels = [], loadouts = [], orders = [], faults = [], limits = [], seen = {}, missing = [];
  function store(result, scenario, bot, seed) {
    for (const fault of result.faults) faults.push({ scenario, bot, seed, ...fault });
    for (const [key, hits] of Object.entries(result.seen ?? {})) seen[key] = (seen[key] ?? 0) + hits;
  }

  if (opts.order) {
    const scenario = opts.order.join(','), bot = 'traveller';
    const runs = numbers.map(seed => {
      const onTick = begin(`${scenario} traveller seed ${seed}`);
      const r = playOrder(opts.order, seed, undefined, onTick);
      store(r, scenario, bot, seed);
      if (!r.won) limits.push({ scenario, bot, seed, tick: r.tick, text: `Did not finish ${opts.order[r.completed.length]}` });
      return { seed, ...r };
    });
    orders.push({ scenario, bot, runs });
    return { seedCount: opts.seedCount, fights, levels, loadouts, orders, seen, missing, faults, limits };
  }

  for (const name of opts.fights) {
    // The duel is also played by a practised person: how often that one wins says how hard the Shadow is.
    for (const bot of fightBots(opts, name)) {
      const runs = numbers.map(seed => {
        const onTick = begin(`${name} ${bot} seed ${seed}`);
        const r = playFight(name, bot, seed, { onTick });
        store(r, name, bot, seed);
        limits.push(...limitsOf(name, bot, seed, r));
        return { seed, ...r };
      });
      fights.push({ name, bot, runs });
    }
  }

  for (const level of opts.levels) {
    for (const bot of botsFor(opts, level)) {
      const runs = numbers.map(seed => {
        const onTick = begin(`${level} ${bot} seed ${seed}`);
        const r = playLevel(level, bot, seed, onTick);
        store(r, level, bot, seed);
        limits.push(...limitsOf(level, bot, seed, r));
        return { seed, ...r };
      });
      levels.push({ level, bot, runs });
    }
  }
  // Fixed loadouts isolate the effect of gifts at the three main meadow battles.
  for (const name of loadoutFights(opts)) {
    for (const bot of opts.bots) for (const count of opts.loadouts) {
      const loadout = LOADOUTS[count];
      const runs = numbers.map(seed => {
        const onTick = begin(`${name} --loadout ${count} ${bot} seed ${seed}`);
        const r = playFight(name, bot, seed, { loadout, onTick });
        store(r, `${name} --loadout ${count}`, bot, seed);
        return { seed, ...r };
      });
      loadouts.push({ name, bot, count: Number(count), runs });
    }
  }
  return { seedCount: opts.seedCount, fights, levels, loadouts, orders, seen, missing, faults, limits };
}

function summarize(report) {
  const coverage = new Map();
  for (const row of report.fights) {
    const { name, runs } = row;
    row.wins = runs.filter(r => r.won).length;
    row.seconds = measure(runs.map(r => r.seconds));
    for (const key of ['taken', 'given', 'threat']) row[key] = mean(runs.map(r => r[key]));
    if (!coverage.has(name)) coverage.set(name, new Set());
    for (const r of runs) for (const key of Object.keys(r.seen)) coverage.get(name).add(key);
  }
  const king = coverage.get('summit-king');
  if (king && !king.has('guardian:rush')) {
    const { run, inspector } = kingAtRange(), start = run.tick, cast = run.enemies[0].cast;
    let impact = false;
    for (let i = 1; i <= 48; i++) {
      const events = step(run);
      inspector.look(events);
      if (run.tick === start + 48 && events.some(e => e.type === 'strike' && e.cast === cast && e.move === 'rush')) impact = true;
    }
    for (const fault of inspector.faults) report.faults.push({ ...fault, scenario: 'summit-king', seed: 5, bot: 'retreat' });
    if (impact && inspector.seen['guardian:rush']) {
      king.add('guardian:rush');
      report.seen['summit-king:retreat:rush+48'] = 1;
    }
  }
  for (const [scenario, seen] of coverage) for (const move of FIGHTS[scenario].seen ?? []) {
    if (!seen.has(move)) report.missing.push({ scenario, move });
  }
  for (const row of report.levels) {
    row.wins = row.runs.filter(r => r.won).length;
    row.total = measure(row.runs.map(r => r.seconds));
    row.beats = Object.fromEntries(LEVELS[row.level].steps.map(step => [step, measure(row.runs.map(r => r.beats[step]))]));
    const secrets = LEVELS[row.level].secretChests ?? [];
    if (row.bot === 'explorer') row.secrets = row.runs.filter(r => secrets.every(c => r.found.includes(c.name))).length;
  }
  for (const row of report.loadouts) {
    row.wins = row.runs.filter(r => r.won).length;
    row.taken = mean(row.runs.map(r => r.taken));
  }
  return report;
}

// A worker that dies, ends without its report, or stops advancing fails the run with its job named (tools/workers.mjs).
const requestedMinutes = Number(process.env.FIGHTS_STUCK_MINUTES);
const watchRequested = Number.isFinite(requestedMinutes) && requestedMinutes > 0;
const STUCK_MINUTES = watchRequested ? requestedMinutes : 15;

async function runMatrix(opts) {
  const numbers = seeds(opts.seedCount), work = opts.seedCount * (opts.order ? 1 : opts.fights.reduce((sum, name) => sum + fightBots(opts, name).length, 0) +
    opts.levels.reduce((sum, level) => sum + botsFor(opts, level).length, 0) + loadoutFights(opts).length * opts.bots.length * opts.loadouts.length);
  const lanes = work < 1000 ? 1 : Math.min(4, numbers.length, availableParallelism());
  // A synchronous run cannot watch itself. Honour an explicit timeout even for one seed or a short selection.
  if (lanes < 2 && !watchRequested) return summarize(runFights(opts, numbers));
  // Run distinct seeds on each thread and restore seed order before counting coverage.
  const groups = Array.from({ length: lanes }, (_, i) => numbers.slice(
    Math.floor(i * numbers.length / lanes), Math.floor((i + 1) * numbers.length / lanes)));
  // A whole matrix can take over an hour. Report starts separately from the per-job timeout and the final table.
  const current = groups.map(() => 'starting');
  let started = 0;
  console.error(`Fights: ${work} jobs, workers: ${lanes}, timeout ${STUCK_MINUTES} min without progress`);
  const progress = setInterval(() => console.error(`Fights: ${started}/${work} started | ${current.join(' | ')}`), 60000);
  // The first worker that fails ends the run: the others are stopped, or they would keep it standing.
  const [report, ...rest] = await Promise.all(groups.map(async (group, i) => {
    const result = await runWorker(new URL(import.meta.url), { opts, numbers: group }, {
      label: `Fight worker for seeds ${group.join(',')}`, stuckMinutes: STUCK_MINUTES,
      onBegin(job) { started++; current[i] = job; },
      onTick(job, tick) { current[i] = `${job} tick ${tick}`; }
    });
    current[i] = 'done';
    return result;
  })).catch(error => {
    stopAll();
    throw error;
  }).finally(() => clearInterval(progress));
  for (const other of rest) {
    for (const key of ['fights', 'levels', 'loadouts', 'orders']) report[key].forEach((row, i) => row.runs.push(...other[key][i].runs));
    report.faults.push(...other.faults);
    report.limits.push(...other.limits);
    for (const [key, count] of Object.entries(other.seen)) report.seen[key] = (report.seen[key] ?? 0) + count;
  }
  return summarize(report);
}

function printBlows(report) {
  const rows = guardianBlows(report.fights);
  if (!rows.length) return;
  console.log('\nGuardian blows: share of the told ones % (landed of told)');
  console.log(`${'Fight'.padEnd(12)}${'Bot'.padEnd(9)}${'Told'.padStart(5)}${GUARDIAN_MOVES.map(m => m.padStart(14)).join('')}  run`);
  for (const row of rows) {
    const cells = GUARDIAN_MOVES.map(m => { const c = row.moves[m]; return `${(c.share * 100).toFixed(0)}% (${c.landed}/${c.told})`.padStart(14); });
    console.log(`${row.name.padEnd(12)}${row.bot.padEnd(9)}${String(row.told).padStart(5)}${cells.join('')}  ${row.longest}`);
  }
  console.log('By phase (told)');
  for (const row of rows) for (const [phase, counts] of Object.entries(row.phases)) {
    const total = Object.values(counts).reduce((a, b) => a + b, 0);
    console.log(`  ${row.bot.padEnd(9)}${phase.padEnd(8)}${String(total).padStart(4)}  ${GUARDIAN_MOVES.filter(m => counts[m]).map(m => `${m} ${(counts[m] / total * 100).toFixed(0)}%`).join(', ')}`);
  }
}

function print(report) {
  const { seedCount, fights, levels, seen, missing, faults, limits } = report;
  for (const { scenario, runs } of report.orders) {
    console.log(`${scenario}  traveller  ${runs.filter(r => r.won).length}/${seedCount}  total ${span(measure(runs.map(r => r.seconds)))} s`);
  }
  console.log('Fight              Bot       Wins   Seconds   Taken   Given   Threat');
  for (const row of fights) console.log(`${row.name.padEnd(19)}${row.bot.padEnd(10)}${`${row.wins}/${seedCount}`.padStart(6)}${fmt(row.seconds.median).padStart(10)}${fmt(row.taken).padStart(8)}${fmt(row.given).padStart(8)}${`${fmt(row.threat * 100)}%`.padStart(9)}`);
  if (levels.length) console.log('\nBeats in seconds, median [min–max]');
  for (const row of levels) {
    const cells = Object.entries(row.beats).map(([name, time]) => `${name} ${span(time)}`);
    const secrets = row.secrets === undefined ? '' : `  all secrets ${row.secrets}/${seedCount}`;
    console.log(`${row.level.padEnd(7)} ${row.bot.padEnd(8)} ${row.wins}/${seedCount}  ${cells.join('  ')}  total ${span(row.total)}${secrets}`);
  }
  if (report.loadouts.length) {
    console.log('\nFixed gift loadouts (wins and mean damage in hearts)');
    for (const count of [...new Set(report.loadouts.map(row => row.count))]) {
      const runs = report.loadouts.filter(row => row.count === count).flatMap(row => row.runs);
      console.log(`  ${count} gifts: ${runs.filter(r => r.won).length}/${runs.length} wins, ${fmt(mean(runs.map(r => r.taken)))} damage`);
    }
  }
  for (const row of fights) if (row.name === 'summit-halden' && row.bot === 'skilled' && row.runs.length >= 100) {
    const wins = row.runs.filter(r => r.won).length, n = row.runs.length;
    if (wins < .2 * n || wins > .4 * n) limits.push({ scenario: row.name, bot: row.bot, seed: 0, tick: 0,
      text: 'Halden: skilled won ' + wins + '/' + n + ', expected 20–40%' });
  }
  for (const row of fights) if (FIGHTS[row.name].shadow && row.name === 'vigil-king') {
    const beaten = row.runs.filter(r => r.beaten).length;
    console.log(`${row === fights.find(r => r.name === 'vigil-king') ? '\nThe King beaten\n' : ''}  ${row.bot.padEnd(9)}${beaten}/${seedCount}`);
    if (row.bot === 'skilled' && seedCount >= 100 && (beaten > seedCount * .45 || beaten < seedCount * .1)) limits.push({ scenario: row.name, bot: row.bot, seed: 0, tick: 0, text: `A practised player won ${beaten} of ${seedCount}` });
  }
  // The King's band (the driver's word, 23 Dec): the careful one wins at least 95 of 100 duels, in the court and at the stub.
  for (const row of fights) if (row.name.startsWith('vigil-king') && row.bot === 'careful') {
    const won = row.runs.filter(r => r.won).length;
    // 95 of 100 holds over 100 seeds; a short run of seeds (the default 20) may lose a few more by chance.
    if (won < seedCount * (seedCount >= 100 ? .95 : .85)) limits.push({ scenario: row.name, bot: row.bot, seed: 0, tick: 0, text: `Careful won ${won} of ${seedCount} duels with the King` });
  }
  console.log('\nMoves seen');
  for (const [key, count] of Object.entries(seen).sort()) if (!key.includes('>')) console.log(`  ${key} ${count}`);
  for (const { scenario, move } of missing) console.log(`  UNSEEN ${scenario} ${move}`);
  console.log('\nFaults');
  const groups = new Map();
  for (const entry of faults) {
    const key = `${entry.rule}: ${entry.text} — ${entry.scenario}, ${entry.bot}`;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(entry);
  }
  if (!groups.size) console.log('  none');
  for (const [key, group] of [...groups].sort()) {
    const { seed, tick, enemy } = group[0];
    console.log(`  ${key} (${group.length}) — seed ${seed}, tick ${tick}, enemy ${enemy ?? '–'}`);
  }
  console.log('\nLimits');
  if (!limits.length) console.log('  all checked limits held');
  for (const { scenario, bot, seed, tick, text } of limits) console.log(`  FAIL ${text} — ${scenario}, ${bot}, seed ${seed}, tick ${tick}`);
  const known = fights.find(row => row.name === 'story-warden' && row.bot === 'masher');
  console.log(`  KNOWN meadow Warden can fall to mashing${known ? ` (${known.wins}/${seedCount} here)` : ''} — docs/known-issues.md, rule 1`);
}

async function main() {
  if (process.argv.includes('--help')) console.log(usage);
  else {
    const opts = options(process.argv.slice(2)), report = await runMatrix(opts);
    // The isle's way back, on a 1 m grid, with every whole run: before the first fire no place reached on foot, on
    // the meadow and on the Hearth up to the closed parts' walls, has death as its only exit (npm test samples it at 2 m).
    if (!opts.order && opts.levels.includes('isle')) {
      for (const [x, z, y] of wayBack({ step: 1 }).trapped.slice(0, 5)) {
        report.limits.push({ scenario: 'isle way back', bot: '-', seed: 0, tick: 0, text: `No way back to the court from ${x}, ${z} (${y} m)` });
      }
    }
    print(report);
    if (opts.blows) printBlows(report);
    if (opts.file) writeFileSync(opts.file, JSON.stringify(report, null, 2) + '\n');
    if (report.faults.length || report.missing.length || report.limits.length) process.exitCode = 1;
  }
}

if (!isMainThread) parentPort.postMessage(runFights(workerData.opts, workerData.numbers));
else await main().catch(error => {
  console.error(error.message);
  if (!error.message.startsWith('Fight worker')) console.error(usage);
  process.exitCode = 1;
});
