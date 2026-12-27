// The hunt's things on the Hearth's ground (isle-hunt, ids 1900-1989): what a runner can break behind him on the way
// from the forest to the village, so the King's hand is held up (src/hunt.js snags). Beside the forest's road, at least
// 3 m off its middle, never on it: the woodcutter's yard with a bundle of logs hanging from its frame over the road's
// edge (one cut of the rope at its post drops it behind him), a stack of crates and a fence to smash in passing, a pair
// of barrels, and dry grass by an old brazier (a lit blade sets it alight behind him). Plain toys of src/toys.js; the
// Hearth's things file adds these to its own.
import { land } from './hearth/land.js';
import { ROADS } from './hearth/village.js';

const on = (x, z) => land(x, z) ?? 2;
const thing = (id, kind, x, z, extra = {}) => ({ id, kind, x, z, y: on(x, z), ...extra });

// A point along the forest road's segment `i` (from the village out), at `t` of it, `side` metres off its middle
// (positive: to the north).
const road = ROADS.find(r => r.to === 'forest').points;
function beside(i, t, side) {
  const [ax, az] = road[i], [bx, bz] = road[i + 1], dx = bx - ax, dz = bz - az, d = Math.hypot(dx, dz);
  // The normal that points north (negative z).
  let nx = -dz / d, nz = dx / d;
  if (nz > 0) { nx = -nx; nz = -nz; }
  return { x: ax + dx * t + nx * side, z: az + dz * t + nz * side, turn: Math.atan2(-dz, dx) };
}

const LOAD = beside(2, .45, 1.4), POST = beside(2, .45, 3.6);
const CRATE = beside(2, .3, -3.4), FENCE = beside(2, .72, -3.4), BRAZIER = beside(1, .55, 3.2), BARREL = beside(1, .3, -3.2);
export const HUNT_THINGS = [
  { id: 1900, kind: 'load', x: LOAD.x, z: LOAD.z, y: on(LOAD.x, LOAD.z) + 2.6 },
  thing(1901, 'rope', POST.x, POST.z, { load: 1900, h: 1.4, path: [[POST.x, on(POST.x, POST.z) + 1.4, POST.z],
    [POST.x, on(POST.x, POST.z) + 3.6, POST.z], [LOAD.x, on(LOAD.x, LOAD.z) + 3.6, LOAD.z], [LOAD.x, on(LOAD.x, LOAD.z) + 3.2, LOAD.z]] }),
  thing(1902, 'crate', CRATE.x, CRATE.z), thing(1903, 'crate', CRATE.x - .9, CRATE.z - .4),
  thing(1904, 'crate', CRATE.x - .45, CRATE.z - .2, { y: on(CRATE.x, CRATE.z) + 1 }),
  thing(1905, 'fence', FENCE.x, FENCE.z, { turn: FENCE.turn, length: 2.4 }),
  thing(1906, 'brazier', BRAZIER.x, BRAZIER.z),
  thing(1907, 'barrel', BARREL.x, BARREL.z), thing(1908, 'barrel', BARREL.x + .9, BARREL.z + .3)
];
/** Dry grass by the brazier, north of the road's bend: a lit blade sets it burning behind him. */
const GRASS = beside(1, .55, 6);
export const HUNT_FIELDS = [{ x0: GRASS.x - 3, x1: GRASS.x + 3, z0: GRASS.z - 2.5, z1: GRASS.z + 2.5 }];
