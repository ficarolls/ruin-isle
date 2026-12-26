import { seeded } from '../cards.js';
import { levelOf } from '../levels/index.js';
import { keep, KINDS, MATTER, restore } from '../toys.js';
import { roadGrid } from '../lost.js';
import { floor } from '../levels/ground.js';
import { LEVELS } from '../levels/index.js';
import { createRun, step } from '../sim.js';
import { playOrder } from './travel.js';

/** Leave the part wrecked, then see which floors can be reached but cannot get back to the road. */
export function wreck(run, part, seed) {
  const level = levelOf(run), data = level.toys[part], kept = keep(run), random = seeded(seed, 0x5eed);
  const things = data.things.filter(t => {
    const kind = KINDS[t.kind];
    return kind.lasting || kind.matter === 'gourd' || Object.values(MATTER[kind.matter]).includes('break');
  });
  const broken = [];
  while (things.length) {
    const [thing] = things.splice(Math.floor(random() * things.length), 1);
    broken.push(thing.id);
    if (KINDS[thing.kind].falls && !kept.broken.includes(thing.id)) kept.fallen[thing.id] ??= Math.floor(random() * 16);
    else if (!kept.broken.includes(thing.id)) kept.broken.push(thing.id);
  }
  restore(run, kept);
  run.solids = level.solids(run);
  const { road } = data;
  // The part's own doors and story gates are open for this check. The run keeps its real gates for play.
  const local = run.part === part ? run : run.parts[part];
  const check = { ...run, part, story: local.story, stepName: local.stepName ?? local.step, gates: { ...local.gates } };
  for (const c of level.colliders) if (c.gate) check.gates[c.gate] = 'open';
  const grid = roadGrid(check, road.bounds ?? data.bounds);
  const home = grid.stand(road.from);
  if (home < 0) return { stuck: [{ ...road.from, y: road.from.y ?? level.land(road.from.x, road.from.z) }], broken };
  const there = grid.flood(home, false), back = grid.flood(home, true);
  // The sea is a way out too: whoever walks into it stands again on safe ground (sim.js). A floor beside open water is
  // no trap.
  // (not the black wall of a closed part, where there is no floor either and no way on)
  const closed = level.colliders.filter(c => c.name === 'closed');
  const walled = (x, z) => closed.some(c => Math.abs(x - c.x) <= c.hx + .5 && Math.abs(z - c.z) <= c.hz + .5);
  const bySea = p => [[.6, 0], [-.6, 0], [0, .6], [0, -.6]].some(([dx, dz]) => floor(check, p.x + dx, p.z + dz, p.y) === null && !walled(p.x + dx, p.z + dz));
  // A sliver of the drawn cliff against a closed part's black wall (its last half metre, where the body's grid steps
  // down under the wall) is no place one stands in play: the wall's wind turns whoever comes near it.
  const byWall = p => walled(p.x, p.z) || [[.8, 0], [-.8, 0], [0, .8], [0, -.8]].some(([dx, dz]) => walled(p.x + dx - Math.sign(dx) * .5, p.z + dz - Math.sign(dz) * .5));
  return { stuck: there.queue.filter(k => !back.seen[k]).map(grid.point).filter(p => !bySea(p) && !byWall(p)), broken };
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
export function wreckedFlight(seed) {
  const run = beforeFlight(seed), result = wreck(run, 'hearth', seed);
  return { result, trip: playOrder(['hearth'], seed, run) };
}
