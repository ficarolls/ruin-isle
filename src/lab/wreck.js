import { seeded } from '../cards.js';
import { LEVELS, levelOf } from '../levels/index.js';
import { keep, KINDS, MATTER, restore } from '../toys.js';
import { roadGrid } from '../grid.js';
import { floor } from '../levels/ground.js';
import { HEARTH } from '../levels/isle/hearth/base.js';
import { createRun, step } from '../sim.js';
import { playOrder } from './travel.js';

// The breaks are all in the village. Its approaches reach beyond the houses and the last nearby ledges.
export const WRECK_VILLAGE = { x0: HEARTH.x - 36, x1: HEARTH.x + 36, z0: HEARTH.z - 40, z1: HEARTH.z + 24 };

/** Check the return from every reachable floor at prefixes of the seeded break order. */
export function wreck(run, part, seed, bounds) {
  const level = levelOf(run), data = level.toys[part], kept = keep(run), random = seeded(seed, 0x5eed);
  const things = data.things.filter(t => {
    const kind = KINDS[t.kind];
    return kind.lasting || kind.matter === 'gourd' || Object.values(MATTER[kind.matter]).includes('break');
  });
  const { road } = data;
  const local = run.part === part ? run : run.parts[part];
  const check = { ...run, part, story: local.story, stepName: local.stepName ?? local.step, gates: { ...local.gates } };
  for (const c of level.colliders) if (c.gate) check.gates[c.gate] = 'open';
  const broken = [], stuck = new Map();
  // The sea is a way out too: whoever walks into it stands again on safe ground (sim.js). A floor beside open water is
  // no trap.
  // (not the black wall of a closed part, where there is no floor either and no way on)
  const closed = level.colliders.filter(c => c.name === 'closed');
  const walled = (x, z) => closed.some(c => Math.abs(x - c.x) <= c.hx + .5 && Math.abs(z - c.z) <= c.hz + .5);
  const bySea = p => [[.6, 0], [-.6, 0], [0, .6], [0, -.6]].some(([dx, dz]) => floor(check, p.x + dx, p.z + dz, p.y) === null && !walled(p.x + dx, p.z + dz));
  // A sliver of the drawn cliff against a closed part's black wall (its last half metre, where the body's grid steps
  // down under the wall) is no place one stands in play: the wall's wind turns whoever comes near it.
  const byWall = p => walled(p.x, p.z) || [[.8, 0], [-.8, 0], [0, .8], [0, -.8]].some(([dx, dz]) => walled(p.x + dx - Math.sign(dx) * .5, p.z + dz - Math.sign(dz) * .5));
  let previous = null, previousArea = null;
  // The village's compact props only disappear. Fallen trunks elsewhere could affect floors far from their roots.
  const compact = things.every(t => ['barrel', 'pot', 'crate', 'wallstone'].includes(t.kind));
  function scan(area, after) {
    check.world = run.world;
    const samples = compact && area === previousArea ? previous.samples : undefined;
    const grid = roadGrid(check, area, { samples }), home = grid.stand(road.from);
    previous = grid;
    previousArea = area;
    const report = p => {
      const key = `${p.x}:${p.z}:${p.y}`;
      if (!stuck.has(key)) stuck.set(key, { ...p, after });
    };
    if (home < 0) {
      report({ ...road.from, y: road.from.y ?? level.land(road.from.x, road.from.z) });
      return;
    }
    const there = grid.flood(home, false), back = grid.flood(home, true);
    for (const k of there.queue) {
      if (back.seen[k]) continue;
      const p = grid.point(k);
      if (!bySea(p) && !byWall(p)) report(p);
    }
  }
  const full = road.bounds ?? data.bounds, prefix = bounds ?? (part === 'hearth' ? WRECK_VILLAGE : full);
  const size = things.length;
  const interval = Math.max(1, Math.floor(size / 4));
  while (things.length) {
    const [thing] = things.splice(Math.floor(random() * things.length), 1);
    broken.push(thing.id);
    if (compact && previous) {
      const extent = thing.hx === undefined ? KINDS[thing.kind].r : Math.hypot(thing.hx, thing.hz);
      previous.forget(thing.x, thing.z, extent + run.tuning.hero.radius);
    }
    if (KINDS[thing.kind].falls && !kept.broken.includes(thing.id)) kept.fallen[thing.id] ??= Math.floor(random() * 16);
    else if (!kept.broken.includes(thing.id)) kept.broken.push(thing.id);
    if (things.length && broken.length !== 1 && broken.length % interval) continue;
    restore(run, kept);
    scan(things.length ? prefix : bounds ?? full, thing.id);
  }
  if (!broken.length) scan(bounds ?? full, null);
  run.solids = level.solids(run);
  return { stuck: [...stuck.values()], broken };
}

/** On the crag's top with the meadow's fire lit, the memory behind: the takeoff of the whole chapter. */
function beforeFlight(seed) {
  const level = LEVELS.isle;
  const run = createRun({ level: 'isle', from: 'top', seed });
  // The bowl is lit. Enter the real memory so its return puts Tavi at the same takeoff as the whole chapter.
  run.enemies = [];
  run.lit = ['meadow'];
  run.powers.spear = true;
  run.tale.phase = 'isle';
  run.tale.memory = 1;
  run.stepName = 'free';
  run.story.bowl = 'lit';
  step(run);
  return run;
}

/** The Hearth wrecked by a seed, then the traveller flies there from the crag and plays it: `{ result, trip }`. */
export function wreckedFlight(seed, bounds) {
  const run = beforeFlight(seed), result = wreck(run, 'hearth', seed, bounds);
  return { result, trip: playOrder(['hearth'], seed, run) };
}
