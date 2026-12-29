// The hunt of the King's hand (src/hunt.js) played by every hunt bot from every way in, over many seeds: the time to
// the circle, catches and the hand's least distance; a fault prints its rule, way, bot and seed and makes the exit 1.
//   node tools/hunt.mjs [--seeds 6]
// (cutter: cuts the woodcutter's rope in passing; the hand must be held by what it dropped)
// Rules held: who turns or rolls on its reach (walker) gets to the circle at the first try; whoever only runs the road
// (runner, plain, clumsy) gets there caught at most twice on one leg of the way; who stands (idle) is caught and runs again within 3 s; the
// hand is never nearer than 6 m but in its reach and where it lands (and as it lifts off from there).
import { createRun, step } from '../src/sim.js';
import { LEVELS } from '../src/levels/index.js';
import { HUNT_FROM } from '../src/hunt.js';
import { huntBot } from '../src/lab/hunt.js';
import { TUNING } from '../src/tuning.js';

const args = process.argv.slice(2), seeds = Number(args[args.indexOf('--seeds') + 1]) || 6;
const isle = LEVELS.isle, T = TUNING.hunt;
const WAYS = {
  // Each place of a second fire: where its run back begins (a little before its line), and the open field past its edge.
  ...Object.fromEntries(Object.entries(HUNT_FROM).map(([part, e]) => [part, { part, at: { x: e.line.x - e.line.fx * 7, z: e.line.z - e.line.fz * 7 } }])),
  field: { part: 'hearth', from: 'forest', at: { x: -60, z: -212 } }
};

function pending(seed, way) {
  const run = createRun({ level: 'isle', seed });
  const from = way.from ?? way.part;
  run.lit = ['meadow', from];
  Object.assign(run.powers, { spear: true, [{ forest: 'flame', cave: 'hammer', shore: 'dawn' }[from]]: true });
  Object.assign(run.arts, { counter: true, plunge: true });
  for (const p of run.lit) (run.parts[p] ??= { step: null, stepTick: 0, story: {}, gates: {}, anchor: null }).done = true;
  Object.assign(run.tale, { phase: 'isle', memory: null, hunt: 'pending', huntFrom: from });
  const y = isle.floor(way.at.x, way.at.z, 300, run)?.y ?? run.hero.y;
  Object.assign(run.hero, { x: way.at.x, z: way.at.z, y, px: way.at.x, pz: way.at.z, py: y, top: y, fx: 1, fz: 0,
    safe: { x: way.at.x, z: way.at.z, y, support: 0 } });
  isle.goTo(run, way.part, []);
  return run;
}

const faults = [], rows = [];
for (const [name, way] of Object.entries(WAYS)) {
  for (const bot of ['walker', 'runner', 'plain', 'clumsy', 'idle', 'cutter']) {
    for (let seed = 1; seed <= seeds; seed++) {
      // Who stands must stand past the line, or nothing begins.
      const line = HUNT_FROM[way.part]?.line, start = bot === 'idle' && line && !way.from ? { ...way, at: { x: line.x + line.fx * 2, z: line.z + line.fz * 2 } } : way;
      const run = pending(seed, start), play = huntBot(bot);
      let held = false, nearAt = '', caught = 0, least = Infinity, again = [], lastCatch = null, ticks = 0, reaches = 0;
      const far = [], legs = {};
      const limit = bot === 'idle' ? 40 * 60 : 180 * 60;
      for (; ticks < limit && run.tale.hunt !== 'done'; ticks++) {
        for (const e of step(run, play(run))) {
          if (e.type === 'hunt' && e.state === 'caught') { caught++; lastCatch = run.tick; legs[run.hunt?.passed ?? 0] = (legs[run.hunt?.passed ?? 0] ?? 0) + 1; }
          if (e.type === 'snag') held = true;
          if (e.type === 'hunt' && e.state === 'reach') reaches++;
          if (e.type === 'hunt' && e.state === 'again' && lastCatch !== null) again.push(run.tick - lastCatch);
        }
        const h = run.hunt;
        if (h && run.status === 'play' && ['stalk', 'rise'].includes(h.phase)) {
          const d = Math.hypot(h.hand.x - run.hero.x, h.hand.z - run.hero.z);
          if (h.phase === 'stalk') far.push(d);
          if (d < least) { least = d; nearAt = `${h.phase} at tick ${run.tick}`; }
        }
      }
      const worstLeg = Math.max(0, ...Object.values(legs));
      const fault = rule => faults.push(`${rule} (way ${name}, bot ${bot}, seed ${seed}, tick ${run.tick})`);
      if (bot === 'walker' && (run.tale.hunt !== 'done' || caught)) fault(`a dodger did not reach the circle at the first try (${caught} catches)`);
      if ((bot === 'runner' || bot === 'plain' || bot === 'clumsy') && (run.tale.hunt !== 'done' || worstLeg > 2)) fault(`a road runner did not reach the circle, or was caught ${worstLeg} times on one leg`);
      if (bot === 'idle' && !caught) fault('who stands was not caught');
      // Who cuts the woodcutter's rope in passing is saved by it: the hand is held (logs, or the burning rope).
      if (bot === 'cutter' && !held) fault('the cut rope held nothing');
      if (again.some(t => t > 180)) fault(`running again took ${Math.max(...again)} ticks`);
      if (least < T.near - 1e-6) fault(`the hand came ${least.toFixed(2)} m near outside its reach, ${nearAt}`);
      rows.push({ way: name, bot, seed, done: run.tale.hunt === 'done', seconds: +(ticks / 60).toFixed(1), caught, reaches,
        far: far.sort((a, b) => a - b)[Math.floor(far.length / 2)] });
    }
  }
}
const table = {};
for (const r of rows) {
  const k = `${r.way}/${r.bot}`;
  const t = table[k] ??= { runs: 0, done: 0, seconds: [], catches: 0, reaches: 0, far: [] };
  t.runs++; t.done += r.done ? 1 : 0; t.catches += r.caught; t.reaches += r.reaches; if (r.far) t.far.push(r.far); if (r.done) t.seconds.push(r.seconds);
}
for (const [k, t] of Object.entries(table)) {
  const med = t.seconds.sort((a, b) => a - b)[Math.floor(t.seconds.length / 2)];
  const far = t.far.sort((a, b) => a - b)[Math.floor(t.far.length / 2)];
  console.log(`${k.padEnd(18)} done ${t.done}/${t.runs}  median ${med ?? '-'} s  catches ${t.catches}  reaches ${t.reaches}  stalks at ${far?.toFixed(1) ?? '-'} m`);
}
if (faults.length) { console.log(`\n${faults.length} faults:`); for (const f of faults) console.log('  ' + f); process.exit(1); }
console.log('\nNo fault.');
