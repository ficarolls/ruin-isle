// The road of the story cannot be broken (build.md 21): a check that walks the real rules of standing and walls over
// a grid, from a part's start to every place it names and back, with any set of broken and fallen things.
// Other lanes run it on their parts: `node tools/road.mjs --part forest --sets 40`.
import { groundOf } from '../levels/ground.js';
import { roadGrid } from '../grid.js';
import { KINDS } from '../toys.js';
import { seeded } from '../cards.js';

const DEFAULT_BOUNDS = { x0: -40, x1: 40, z0: -40, z1: 40 };

/** Which goal trips fail, and which single toy solids can be lifted to restore a failed trip. */
export function roadHolds(run, road, bounds = road.bounds ?? DEFAULT_BOUNDS) {
  function check(grid, goals, jumps) {
    const home = grid.stand(road.from);
    const ends = goals.map(goal => {
      const exact = grid.stand(goal);
      // A grid point can land against a turned jamb even when there is room to stand by the mark.
      return { goal, near: exact < 0 ? grid.near(goal) : [exact] };
    });
    const all = new Set(ends.flatMap(end => end.near));
    const back = grid.flood(home, true, new Set(all), jumps).seen;
    const targets = new Set([...all].filter(k => back[k]));
    const { seen } = grid.flood(home, false, targets, jumps);
    return { missing: ends.filter(end => !end.near.some(k => back[k] && seen[k])).map(end => end.goal), toyIds: grid.toyIds };
  }

  // Most trips only need walking. Look for jumps only on the trips walking could not finish.
  const grid = roadGrid(run, bounds), walking = check(grid, road.to, false);
  if (!walking.missing.length) return { missing: [], blockers: [] };
  const { missing } = check(grid, walking.missing, true);
  const blockers = [];
  const things = groundOf(run).toys?.[run.part]?.things;
  const ids = things ? things.map(t => t.id).filter(id => walking.toyIds.has(id)) : walking.toyIds;
  if (missing.length) for (const id of ids) {
    const clear = roadGrid(run, bounds, { without: id });
    if (check(clear, missing, false).missing.length < missing.length ||
        check(clear, missing, true).missing.length < missing.length) blockers.push(id);
  }
  return { missing: missing.map(goal => goal.name), blockers: blockers.sort((a, b) => a - b) };
}

/**
 * Sets of broken things to try, as a save keeps them (`{ fallen, broken }`): each lasting thing alone in every way it
 * can fall or break, all of them at once, and `mixed` seeded mixes of some of them.
 */
export function brokenSets(level, part, mixed = 20, seed = 1, { alone = true } = {}) {
  const things = level.toys[part].things.filter(t => KINDS[t.kind].lasting);
  const ways = thing => KINDS[thing.kind].falls ? Array.from({ length: 16 }, (_, d) => ({ fallen: { [thing.id]: d } })) : [{ broken: [thing.id] }];
  const join = parts => parts.reduce((set, p) => ({ fallen: { ...set.fallen, ...p.fallen }, broken: [...set.broken, ...p.broken ?? []] }), { fallen: {}, broken: [] });
  const sets = [];
  if (alone) for (const thing of things) for (const way of ways(thing)) sets.push(join([way]));
  for (let d = 0; d < 16; d += 4) sets.push(join(things.map(t => KINDS[t.kind].falls ? { fallen: { [t.id]: d } } : { broken: [t.id] })));
  const random = seeded(seed, 0x5eed);
  for (let n = 0; n < mixed; n++) {
    const pick = things.filter(() => random() < .5).map(t => {
      const all = ways(t);
      return all[Math.floor(random() * all.length)];
    });
    sets.push(join(pick));
  }
  return sets;
}
