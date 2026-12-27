// What makes the wrecks read as wrecks, few and big (the driver: ribs, a mast leaning, chains, before any coral): the
// broken ribs of a hull's end or a bare skeleton standing out of the sand, a mast leaning off a deck, a chain from a
// bow down to its anchor in the sand. Their feet are walls one walks into (height is real), as thin as they are drawn; the picture
// (view/stages/isle/shore) builds them from this same list. Each lies off the ways: the bars, the ramps, the floater.
import { WRECKS } from './land.js';

const { kettle, gull, barrow } = WRECKS;

/** Ribs: pairs of posts across a hull's end, each its own height (broken), the arc over the ones left whole. */
export const RIBS = [
  // A ship's bare skeleton on the field between the bars, on the way's side of the view from the tower to the hole.
  ...[0, 1, 2, 3, 4, 5].map(i => ({ x: -31 + i * 1.5, z0: -397, z1: -391, tall: [2.6, 4.2, 4.6, 4, 3, 1.8][i], whole: i > 0 && i < 4 })),
  // The Barrow's east end, off its bar.
  ...[0, 1, 2].map(i => ({ x: barrow.x + barrow.half[0] + 1 + i * 1.3, z0: barrow.z - barrow.half[1] + .3, z1: barrow.z + barrow.half[1] - .3,
    tall: [3.4, 2.5, 1.6][i], whole: i === 0 }))
];
/** Masts: a foot on a deck, leaning `lean` radians toward (dx, dz), `long` metres. */
export const MASTS = [
  { x: kettle.x + 1.5, z: kettle.z, y: kettle.top, dx: 0, dz: 1, lean: .32, long: 9 },
  { x: barrow.x - 2, z: barrow.z, y: barrow.top, dx: -.4, dz: -1, lean: .45, long: 8 },
  // The Gull's broken stump.
  { x: gull.x + 2, z: gull.z, y: gull.top, dx: .3, dz: -1, lean: .2, long: 4.5 }
];
/** Chains: from a deck's edge down to an anchor lying on the sand. */
export const CHAINS = [
  { from: { x: kettle.x - 2, y: kettle.top - .2, z: kettle.z - kettle.half[1] }, anchor: { x: kettle.x - 1, z: kettle.z - kettle.half[1] - 3.5 } }
];

const post = (x, z, h, name) => ({ box: true, x, z, hx: .16, hz: .16, low: -14, high: h, name });

/** The walls of their feet, for the part's edges. */
export function wreckEdges(floor) {
  const edges = [];
  for (const r of RIBS) for (const z of [r.z0, r.z1]) edges.push(post(r.x, z, (floor(r.x, z) ?? -2) + r.tall, 'wreck-rib'));
  for (const m of MASTS) edges.push(post(m.x, m.z, m.y + 2, 'wreck-mast'));
  for (const c of CHAINS) edges.push(post(c.anchor.x, c.anchor.z, (floor(c.anchor.x, c.anchor.z) ?? -2) + 1.6, 'wreck-anchor'));
  return edges;
}
