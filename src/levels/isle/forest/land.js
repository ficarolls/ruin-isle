// The forest: the high land west of the Hearth (four-fires, world.md "2. Лес"). One floor at 14 m under trunks as
// wide as houses, a brook cut into it from a spring in the south to a sink in the north, the glade where Old Antler
// sleeps by the cliff over the western sea, the great tree (the Elder) south-west of the brook. The road comes up
// from the Hearth through a passage of fog 50 m long. Plane x/z, y up, 1 unit is about 1 m; north is -z.
// The picture is made from these very numbers: nothing drawn decides a rule.

import { clamp, fbm, mix, smoothstep } from '../../../geometry.js';
import { body } from '../body.js';
import { wall } from '../make.js';

/** The box this part owns: it meets the Hearth's at x -72 and the shore's black wall at z -334. */
export const BOUNDS = { x0: -240, x1: -72, z0: -334, z1: -120 };
/** Its floor over the sea. */
export const FLOOR = 14;

// ---------------------------------------------------------------- places
/** The road up from the Hearth: its middle line, and how wide it is walked. */
export const ROAD_IN = [[-72, -214], [-90, -217], [-108, -220], [-122, -222]];
/** The hall of lanterns: the first view. */
export const HALL = { x: -122, z: -222, r: 14 };
/** The brook: its middle by z, its bed and water, how far it runs. */
export const BROOK = { z0: -290, z1: -165, half: 3, bank: 5, bed: FLOOR - 4, water: FLOOR - 3 };
export const brookX = z => -143 + 2.5 * Math.sin((z + 200) * .06);
/** The deep pool at the riddle: one cannot stand in it, so the dead tree on its spit is struck from the east alone. */
export const POOL = { x0: -147, x1: -140, z0: -206, z1: -196 };
/** The spit of the east bank the dead tree stands on, between two root knees. */
export const SPIT = { x0: -140, x1: -136, z0: -203, z1: -199 };
/** The burning tree in its ring of thorns, west of the brook. */
export const EMBER = { x: -160, z: -201, ring: 4.5 };
/** The dry thicket where the flame is tried first: within 20 m of the burning tree. */
export const THICKET = { x: -176, z: -200, r: 9 };
/** Old Antler's glade by the western cliff: flat, 62 m across. He sleeps in his bed in its middle, head to the sea. */
export const GLADE = { x: -196, z: -232, r: 31 };
/** His bed: the board's footprint asleep, 4.4 m deep, with a ramp up at its east (tail) end. */
export const BED = { x0: -204.2, x1: -187.8, z0: -236.7, z1: -227.3, floor: FLOOR - 4.4, ramp: -196, rim: FLOOR + 2.5, mound: 8, corner: 2.5 };
/** The great tree. Its trunk is rock to the rules; one climbs it by the shelf mushrooms on its east side. */
export const ELDER = { x: -170, z: -272, r: 12 };
/** The mushroom well: a pit of 8.6 m (a fall without harm) with a big mushroom on its floor. */
export const WELL = { x: -130, z: -264, r: 5, floor: FLOOR - 8.6 };
/** Pip's stump. */
export const PIP = { x: -118, z: -248 };

// ---------------------------------------------------------------- the land

const inBox = (x, z) => x >= BOUNDS.x0 && x <= BOUNDS.x1 && z >= BOUNDS.z0 && z <= BOUNDS.z1;

/** Distance from (x, z) to a polyline, and how far along it the nearest point lies (0..1 of its length). */
function toLine(line, x, z) {
  let best = Infinity, along = 0, total = 0, run = 0;
  for (let i = 1; i < line.length; i++) total += Math.hypot(line[i][0] - line[i - 1][0], line[i][1] - line[i - 1][1]);
  for (let i = 1; i < line.length; i++) {
    const [ax, az] = line[i - 1], [bx, bz] = line[i], dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz, l = Math.sqrt(l2);
    const t = clamp(((x - ax) * dx + (z - az) * dz) / l2, 0, 1);
    const d = Math.hypot(x - ax - dx * t, z - az - dz * t);
    if (d < best) { best = d; along = (run + t * l) / total; }
    run += l;
  }
  return { d: best, along };
}

/** The forest's floor before its cuts: 14 m with a soft swell, falling to the coast where the isle's body does. */
function floorAt(x, z) {
  const b = body(x, z);
  if (b === null) return null;
  // South of z -160 the isle's west arm round the meadow stays as the meadow draws it (meadow/index.js arms).
  const south = smoothstep(-172, -160, z);
  const swell = (fbm(x * .018 + 3, z * .018 - 5) - .5) * 2.2;
  const high = mix(b, FLOOR + swell, smoothstep(4, 10, b));
  return mix(high, b, south);
}

/** The forest's land at (x, z), or null over the sea, the deep pool and out of its box. */
export function land(x, z) {
  if (!inBox(x, z)) return null;
  let y = floorAt(x, z);
  if (y === null) return null;
  // The road up from the Hearth: a ramp from the body's height at the box's edge to the floor.
  const road = toLine(ROAD_IN, x, z);
  if (road.d < 10) {
    const from = body(ROAD_IN[0][0], ROAD_IN[0][1]) ?? 3;
    const on = mix(from, FLOOR, smoothstep(.05, .95, road.along));
    y = mix(on, y, smoothstep(5, 10, road.d));
  }
  // Flat where things happen: the hall, the glade, round the burning tree, the thicket, the Elder's foot.
  for (const [p, r, soft] of [[HALL, HALL.r, 6], [GLADE, GLADE.r, 3], [EMBER, 9, 4], [THICKET, THICKET.r, 4], [ELDER, ELDER.r + 10, 6]]) {
    const d = Math.hypot(x - p.x, z - p.z);
    if (d < r + soft) y = mix(FLOOR, y, smoothstep(r, r + soft, d));
  }
  // The deep pool: water to fall into, not ground.
  if (x >= POOL.x0 && x <= POOL.x1 && z >= POOL.z0 && z <= POOL.z1) return null;
  // The spit stands at the floor up to the pool.
  if (x >= SPIT.x0 && x <= SPIT.x1 && z >= SPIT.z0 && z <= SPIT.z1) return FLOOR;
  // The brook: a bed 4 m down, banks of 5 m one walks up and down.
  if (z >= BROOK.z0 - 4 && z <= BROOK.z1 + 4) {
    const ends = Math.min(z - (BROOK.z0 - 4), BROOK.z1 + 4 - z);
    const half = BROOK.half * clamp(ends / 4, 0, 1);
    const d = Math.abs(x - brookX(z));
    if (d < half + BROOK.bank) y = mix(BROOK.bed, y, smoothstep(half, half + BROOK.bank, d));
  }
  // The mushroom well.
  const dw = Math.hypot(x - WELL.x, z - WELL.z);
  if (dw < WELL.r) return WELL.floor;
  // Old Antler's bed: his board lies over it while he sleeps, level with the mound round it; a ramp at its tail.
  if (inBed(x, z)) {
    return x <= BED.ramp ? BED.floor : mix(BED.floor, BED.rim, (x - BED.ramp) / (BED.x1 - BED.ramp));
  }
  const bed = Math.hypot(Math.max(BED.x0 - x, 0, x - BED.x1), Math.max(BED.z0 - z, 0, z - BED.z1));
  if (bed < BED.mound) y = Math.max(y, mix(BED.rim, y, smoothstep(2, BED.mound, bed)));
  return y;
}

/** Whether (x, z) lies in Old Antler's bed: his board's outline asleep, its corners rounded as the board's. */
export function inBed(x, z) {
  if (x < BED.x0 || x > BED.x1 || z < BED.z0 || z > BED.z1) return false;
  const hx = (BED.x1 - BED.x0) / 2, hz = (BED.z1 - BED.z0) / 2, r = BED.corner;
  const dx = Math.abs(x - (BED.x0 + BED.x1) / 2) - (hx - r), dz = Math.abs(z - (BED.z0 + BED.z1) / 2) - (hz - r);
  return dx <= 0 || dz <= 0 || Math.hypot(dx, dz) <= r;
}

/** Water of the brook, for the fire (it stops at water) and the blade (it goes out): boxes along its bed, and the pool. */
export const WATER = [
  { ...POOL, y: BROOK.water },
  ...Array.from({ length: Math.ceil((BROOK.z1 - BROOK.z0) / 5) }, (_, i) => {
    const z0 = BROOK.z0 + i * 5, z1 = Math.min(BROOK.z1, z0 + 5), x = brookX((z0 + z1) / 2);
    return { x0: x - BROOK.half - .4, x1: x + BROOK.half + .4, z0, z1, y: BROOK.water };
  })
];

// ---------------------------------------------------------------- rock
// The trunks as wide as houses stand in the way at every height; the Elder's trunk ends under its crown.
/** Trunks of the giants: x, z, r. Two root knees close the spit at north and south. */
export const GIANTS = [
  [-110, -230, 2.6], [-132, -214, 2.4], [-128, -232, 2.8], [-150, -220, 3], [-116, -206, 2.2],
  [-138.6, -204.2, 1.3], [-138.6, -197.8, 1.3],
  [-120, -210, 2], [-143, -210, 1.6], [-155, -210, 1.8],
  [-170, -214, 2.6], [-184, -190, 2.8], [-150, -246, 3], [-112, -256, 2.4], [-142, -280, 2.6], [-190, -270, 2.8]
];
const trunk = ([x, z, r], high) => ({ x, z, r, high, name: 'trunk' });
export const EDGES = [
  ...GIANTS.map(g => trunk(g)),
  { x: ELDER.x, z: ELDER.z, r: ELDER.r, high: ELDER.top ?? 55.5, name: 'elder' },
  // Pip's stump stands as a low wall.
  { x: PIP.x, z: PIP.z, r: 1.6, high: FLOOR + 1.4, name: 'stump' }
];
export { wall };

// ---------------------------------------------------------------- platforms
// The way above: from the hall a mushroom throws one up to a deck round a giant; a bridge goes west over the brook; a
// gap of 6 m with level lips (the spear's lunge); a deck west of it; a stair of roots down westward to the thicket.
// The Elder's shelves, one over the other on its east side, a mushroom on each; its crown on top.
const deck = (id, x0, x1, z0, z1, top, thick = .6) => ({ id, x0, x1, z0, z1, top, low: top - thick });
export const UPPER = FLOOR + 16;
export const ROOT_STAIR = Array.from({ length: 16 }, (_, i) => deck(2911 + i, -158 - (i + 1) * 1.5, -158 - i * 1.5, -212, -208, UPPER - (i + 1)));
export const SHELVES = { s1: FLOOR + 13, s2: FLOOR + 19, s3: FLOOR + 31, crown: FLOOR + 42 };
export const FIXED = [
  deck(2901, -124, -116, -214, -206, UPPER),             // T1 round a giant by the hall
  deck(2902, -140, -124, -211, -209, UPPER, .3),          // the bridge west, over the way below
  deck(2903, -146, -140, -214, -206, UPPER),             // T2 over the brook
  deck(2904, -158, -152, -214, -206, UPPER),             // T3: 6 m west across the gap, its lip as high
  ...ROOT_STAIR,
  deck(2930, -158, -150, -278, -270, SHELVES.s1),        // the Elder's first shelf
  deck(2931, -160, -153, -270, -262, SHELVES.s2),        // the shelf of the hollow (its door in the trunk)
  deck(2932, -158, -151, -262, -254, SHELVES.s3),        // the high shelf
  deck(2933, -184, -156, -286, -258, SHELVES.crown, 1)   // the crown: one flies to the Hearth from here
];

// ---------------------------------------------------------------- anchors and warm air
const spot = (x, z, y, fx = 0, fz = -1) => ({ x, z, y: y ?? land(x, z), fx, fz });
export const SPOTS = {
  entry: spot(-90, -217, undefined, -1, 0),
  hall: spot(-122, -222, undefined, -1, 0),
  riddle: spot(-130, -205, undefined, -1, 0),
  ember: spot(-152, -201, undefined, -1, 0),
  thicket: spot(-176, -200, undefined, 0, -1),
  glade: spot(-168, -226, undefined, -1, 0),
  door: spot(-166, -232, undefined, -1, 0),
  elder: spot(-152, -262, undefined, -1, 0),
  well: spot(-124, -258, undefined, 0, -1),
  crown: spot(-162, -262, SHELVES.crown, 1, 0)
};
