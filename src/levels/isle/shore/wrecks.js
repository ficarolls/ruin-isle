// What makes the wrecks read as wrecks, few and big (the driver: ribs, a mast leaning, chains, before any coral): the
// broken ribs of a hull's end or a bare skeleton standing out of the sand, a mast leaning off a deck, a chain from a
// bow down to its anchor in the sand. Their feet are walls one walks into (height is real), as thin as they are drawn; the picture
// (view/stages/isle/shore) builds them from this same list. Each lies off the ways: the bars, the ramps, the floater.
import { TOWER, WRECKS } from './land.js';

const { kettle, gull, barrow } = WRECKS;

/** Ribs: pairs of posts across a hull's end, each its own height (broken), the arc over the ones left whole. */
export const RIBS = [
  // A ship's bare skeleton on the field between the bars, on the way's side of the view from the tower to the hole.
  ...[0, 1, 2, 3, 4, 5].map(i => ({ x: -31 + i * 1.5, z0: -397, z1: -391, tall: [2.6, 4.2, 4.6, 4, 3, 1.8][i], whole: i > 0 && i < 4 })),
  // The Barrow's east end, off its bar.
  ...[0, 1, 2].map(i => ({ x: barrow.x + barrow.half[0] + 1 + i * 1.3, z0: barrow.z - barrow.half[1] + .3, z1: barrow.z + barrow.half[1] - .3,
    tall: [3.4, 2.5, 1.6][i], whole: i === 0 }))
];
/** The stumps of an old bridge across the gut where the straight line from the tower meets it: posts on both lips,
 * nothing between. Here one crossed once; find another. */
export const STUMPS = [
  // Framing the gap the floater lies down in (its beam 3.2 m about x -12): two on each side, on both lips.
  { x: -15.6, z: -399.3, tall: 1.8 }, { x: -14.4, z: -399.3, tall: 2.7 }, { x: -9.6, z: -399.3, tall: 2.2 }, { x: -8.4, z: -399.3, tall: 1.1 },
  { x: -15.6, z: -418.8, tall: 2.3 }, { x: -14.4, z: -418.8, tall: 1.4 }, { x: -9.6, z: -418.8, tall: 2.9 }, { x: -8.4, z: -418.8, tall: 1.6 }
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

/**
 * The rails round the tower's deck and along its causeway: real walls (found by hand: ringing the great bell at the
 * deck's north edge, a blow's step carried him off it, twice). Each is a line [x0, z0, x1, z1] at the deck's height
 * or along the causeway; the causeway's foot (1.5 m) and its top onto the deck stay open.
 */
const D = { x0: TOWER.x - 4.5, x1: TOWER.x + 4.5, z0: TOWER.z - 5, z1: TOWER.z - 1 }, C = { x0: TOWER.x - 4.5, x1: TOWER.x - 1 };
export const RAILS = [
  [D.x0, D.z0, D.x1, D.z0], [D.x1, D.z0, D.x1, D.z1], [D.x0, D.z0, D.x0, D.z1], [C.x1, D.z1, D.x1, D.z1],
  [C.x0, D.z1, C.x0, -337.5], [C.x1, D.z1, C.x1, -337.5]
];
/** Rails stand 0.8 m over what they guard, so a jump (its apex 1.25 m) clears them: one may still dive on purpose. */
const RAIL = .8;
function rails(floor) {
  const out = [];
  RAILS.forEach(([x0, z0, x1, z1], k) => {
    // In pieces of 2 m, each as high as the walk beside it: the deck, or the causeway rising along its rails.
    const len = Math.hypot(x1 - x0, z1 - z0), n = Math.max(1, Math.ceil(len / 2));
    for (let i = 0; i < n; i++) {
      const xa = x0 + (x1 - x0) * i / n, xb = x0 + (x1 - x0) * (i + 1) / n, za = z0 + (z1 - z0) * i / n, zb = z0 + (z1 - z0) * (i + 1) / n;
      const top = k < 4 ? TOWER.deck : Math.max(floor(xa, za) ?? 0, floor(xb, zb) ?? 0);
      out.push({ box: true, x: (xa + xb) / 2, z: (za + zb) / 2, hx: Math.max(.08, Math.abs(xb - xa) / 2), hz: Math.max(.08, Math.abs(zb - za) / 2),
        low: -6, high: top + RAIL, name: 'tower-rail' });
    }
  });
  return out;
}

const post = (x, z, h, name) => ({ box: true, x, z, hx: .16, hz: .16, low: -14, high: h, name });

/** The walls of their feet, for the part's edges. */
export function wreckEdges(floor) {
  const edges = [];
  for (const r of RIBS) for (const z of [r.z0, r.z1]) edges.push(post(r.x, z, (floor(r.x, z) ?? -2) + r.tall, 'wreck-rib'));
  for (const m of MASTS) edges.push(post(m.x, m.z, m.y + 2, 'wreck-mast'));
  for (const st of STUMPS) edges.push(post(st.x, st.z, (floor(st.x, st.z) ?? -2) + st.tall, 'bridge-stump'));
  for (const c of CHAINS) edges.push(post(c.anchor.x, c.anchor.z, (floor(c.anchor.x, c.anchor.z) ?? -2) + 1.6, 'wreck-anchor'));
  edges.push(...rails(floor));
  return edges;
}
