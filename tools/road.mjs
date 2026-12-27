// The road of the story cannot be broken: walks the real rules from a part's start to every place its road names and
// back, whole, with each lasting thing broken or felled alone in every way, with all of them, and with seeded mixes.
// Exit 1 when any set cuts the road. Usage: node tools/road.mjs [--part yard] [--sets 40] [--seed 1]
import { LEVELS } from '../src/levels/index.js';
import { createRun } from '../src/sim.js';
import { restore } from '../src/toys.js';
import { brokenSets, roadHolds } from '../src/lab/road.js';

const args = process.argv.slice(2), value = (name, fallback) => {
  const i = args.indexOf(name);
  return i < 0 ? fallback : args[i + 1];
};
const level = LEVELS[value('--level', 'yard')], part = value('--part', 'yard');
const mixed = Number(value('--sets', 40)), seed = Number(value('--seed', 1));
const data = level?.toys?.[part];
if (!data?.road) {
  console.error(`No road in ${part}: give its toys.js a ROAD with from, to and lines.`);
  process.exit(2);
}
const sets = [{ fallen: {}, broken: [] }, ...brokenSets(level, part, mixed, seed)];
let cut = 0;
const started = Date.now();
for (const set of sets) {
  const run = createRun({ level: level.name, seed });
  run.part = part;
  // The road is about what breaks and falls: the story's own gates stand open for it.
  for (const c of level.colliders) if (c.gate) run.gates[c.gate] = 'open';
  // A part's own gates of the story (the cave's seal) and the things that are its doors (the cave's cracked stone,
  // which the hammer opens) stand open too.
  for (const gate of data.road.gates ?? []) run.gates[gate] = true;
  restore(run, { ...set, broken: [...new Set([...set.broken ?? [], ...data.road.open ?? []])] });
  const { missing, blockers } = roadHolds(run, data.road, data.road.bounds ?? data.bounds);
  if (missing.length) {
    cut++;
    const doors = blockers.map(id => `${data.things.find(t => t.id === id)?.kind ?? 'toy'} ${id}`);
    console.log(`cut: ${missing.join(', ')} with ${JSON.stringify(set)}${doors.length ? `; blocked by ${doors.join(', ')}` : ''}`);
  }
}
console.log(`${part}: ${sets.length} sets, ${cut} cut the road, ${((Date.now() - started) / 1000).toFixed(1)} s`);
process.exit(cut ? 1 : 0);
