// The meadow as the first part of the isle, on the coordinates of the old meadow (old.js): the same grass, path,
// ruin and secrets, with real edges instead of walls. Around it the new land: the crag of 46 m west of the court with
// the goat's path wound up it and the fire bowl on top, the waterfall off its south face into a pool, and the gorge
// north of the court that leads to the Hearth. Plane x/z, y up, 1 unit is about 1 m; north is -z.

import { box, circle, clamp, fbm, mix, noise, smoothstep } from '../../../geometry.js';
import { STEP_UP } from '../../../space.js';
import * as old from './old.js';

export const { SEA, FLOOR, COURT, PLACES, PATH, STONES, TOWER, TOWER_WAY, SECRET_CHESTS, pathDistance } = old;

/** The box this part owns (make.js): from the shore in the south to the Hearth's passage in the north. */
export const BOUNDS = { x0: -80, x1: 66, z0: -158, z1: 160 };

// ---------------------------------------------------------------- the crag
// Sea rock of 46 m west of the court, a terrace wound round it: the goat's path. It begins on a ledge off the court's west wall,
// at the court's floor, and climbs a turn every 30 m to the flat top at 46 m, where the bowl stands at the north rim.
export const CRAG = { x: -44, z: -16, top: 46, foot: 19, flat: 8 };
const TURN = 30;                                      // metres of height per turn of the path
const WIDTH = .95;                                    // half the path's width
const START = 0;                                      // the path begins on the crag's east side, facing the court
/** The path's radius at height y: 18 m at the court's floor, the flat top's edge at the top. */
const radiusAt = y => 18 - (y - FLOOR) / (CRAG.top - FLOOR) * (18 - CRAG.flat);
/** The height of the path where it passes angle a the k-th time (k from 0), or null past its end. */
function pathY(a, k) {
  // Clockwise seen from above, which is towards -a in x/z: the angle travelled since the start.
  let travelled = START - a;
  travelled = ((travelled % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2) + k * Math.PI * 2;
  const y = FLOOR + travelled / (Math.PI * 2) * TURN;
  return y <= CRAG.top ? y : null;
}
/** A steady number 0..1 for whole cells of the rock. */
const hash = (i, j) => { const v = Math.sin(i * 127.1 + j * 311.7) * 43758.5453; return v - Math.floor(v); };
/** The rock of the crag without its path: rising 4.4 m for each metre in, a flat top, falling fast past its foot. */
function rock(d, x, z) {
  const rough = (noise(x * .31, z * .31) - .5) * 1.4;
  if (d < CRAG.flat) return CRAG.top;
  if (d <= CRAG.foot) {
    // The rock stands in broken columns: each sector of about 3 m of arc and band of 2 m in depth is pushed out or
    // in as one block, so the crag has flat faces and edges, no lathe's cone.
    const a = Math.atan2(z - CRAG.z, x - CRAG.x), sector = Math.floor((a + Math.PI) * 14 / 3.1), band = Math.floor(d / 2);
    const pushed = d + (hash(sector, band) - .5) * 2.6 - hash(sector + 31, 7) * 1.2;
    const pillar = Math.max(0, hash(sector, 99) - .78) * 14;
    const y = FLOOR + (18 - pushed) * (CRAG.top - FLOOR) / (18 - CRAG.flat) + 1.2 + rough * .4 + pillar;
    return Math.min(CRAG.top + 3.5 * noise(x * .2, z * .2), Math.floor(y / 2.5) * 2.5 + Math.min(2.5, (y % 2.5) * 1.8));
  }
  // Past its foot the rock runs out under the sea in ragged spurs.
  return FLOOR - (d - CRAG.foot) * 3 + rough + 2.5 * (fbm(x * .12, z * .12) - .45);
}
/** How far the crag reaches out at angle a, 1 on average: its outline is a ragged lump, not a circle. The path's
 *  foot at the east stays where the ledge meets it. */
const lobe = a => 1 + .26 * (noise(Math.cos(a) * 1.4 + 5, Math.sin(a) * 1.4 + 2) - noise(Math.cos(START) * 1.4 + 5, Math.sin(START) * 1.4 + 2)) + .08 * Math.sin(a * 3 + 1.1) * Math.sin(a - START);
/** The crag's land at (x, z): the path's terrace where it passes, its rock elsewhere. */
export function crag(x, z) {
  const dx = x - CRAG.x, dz = z - CRAG.z, a = Math.atan2(dz, dx), d = Math.hypot(dx, dz) / lobe(a);
  if (d > CRAG.foot + 4) return null;
  if (d < CRAG.flat + .4) return CRAG.top;
  for (let k = 0; k < 2; k++) {
    const y = pathY(a, k);
    if (y === null) break;
    if (Math.abs(d - radiusAt(y)) < WIDTH) return y;
  }
  return rock(d, x, z);
}
/** The goat's path as a line of x, z, height points: for the goat, the bots and the pictures. */
export const GOAT_PATH = Array.from({ length: 97 }, (_, i) => {
  const travelled = i / 96 * (CRAG.top - FLOOR) / TURN * Math.PI * 2, a = START - travelled;
  const y = FLOOR + travelled / (Math.PI * 2) * TURN, r = radiusAt(y) * lobe(a);
  return [CRAG.x + r * Math.cos(a), CRAG.z + r * Math.sin(a), y];
});
// The ledge from the court's west wall to the path's foot, at the court's floor.
export const LEDGE = { x0: CRAG.x + 17.2, x1: -12.6, z0: -24.4, z1: -21.6 };
/** The fire bowl on the crag's north rim: where Flick goes in, and the warm air of the lit fire. */
export const BOWL = { x: CRAG.x, z: CRAG.z - 5.4, y: CRAG.top, r: 1.6 };

// ---------------------------------------------------------------- the waterfall and its pool
// Off the crag's south-east face a spring falls 22 m into a pool on a low shelf west of the ruin's front wall. Behind
// the falling water, in the crag's foot, a small cave keeps a chest.
export const SHELF = { x0: -41, x1: -15, z0: -14, z1: 4, y: 1.1 };
export const POOL = { x: -36.4, z: -8.6, r: 3.4, y: .55, water: .95 };
export const FALL = { x: -39.2, z: -11, top: 23, width: 2.4 };
export const GROTTO = { x: -40.2, z: -12.6, r: 1.7, y: 1.1 };
function shelf(x, z) {
  if (x < SHELF.x0 - 4 || x > SHELF.x1 + 4 || z < SHELF.z0 - 4 || z > SHELF.z1 + 4) return null;
  // A soft-edged shelf of stone and sand, not a box: two round lobes and a ragged rim.
  const d = Math.min(circle(x, z, -22, -1.5, 7), circle(x, z, -29.5, -5, 6.4), circle(x, z, -36, -9, 5.2)) + (noise(x * .35, z * .35) - .5) * 2.2;
  if (d > 3) return null;
  const pool = circle(x, z, POOL.x, POOL.z, POOL.r);
  if (pool < 0) return mix(POOL.y, SHELF.y, smoothstep(-1.2, 0, pool));
  // The edge of the shelf falls into the sea; the grotto is cut into the crag's foot behind the fall.
  return SHELF.y - Math.max(0, d) * 2.2 + (noise(x * .7, z * .7) - .5) * .08;
}

// ---------------------------------------------------------------- the gorge
// North of the court's far gate a ridge of rock runs 100 m to the Hearth; the gorge cuts through it. Its floor climbs
// to a lip, then a gap of 6 m (the spear's lunge crosses it) and later a chasm of 12 m to the sea (only a cloak
// crosses it, from the higher near rim): before the first fire the way north is shut by the land alone.
export const RIDGE = { x0: -24, x1: 24, z0: -158, z1: -46, top: 26 };
export const GORGE = { gap: { z0: -76, z1: -70 }, chasm: { z0: -110, z1: -98 } };
/** Where the gorge's floor runs, its middle by z. */
export const gorgeX = z => 5.5 * Math.sin((z + 50) * .045);
function gorgeFloor(z) {
  if (z > -50) return FLOOR;
  if (z > GORGE.gap.z1) return mix(FLOOR, 4, smoothstep(-50, -68, z));
  if (z >= GORGE.gap.z0) return null;
  if (z > GORGE.chasm.z1) return mix(4, 6.8, smoothstep(-78, -96, z));
  if (z >= GORGE.chasm.z0) return null;
  return mix(3.2, 2, smoothstep(-112, -150, z));
}
function ridge(x, z) {
  if (x < RIDGE.x0 - 14 || x > RIDGE.x1 + 14 || z < RIDGE.z0 - 2 || z > RIDGE.z1 + 2) return null;
  const middle = gorgeX(z), half = 3.6 + 1.2 * noise(z * .08, 3);
  const side = Math.abs(x - middle);
  const floor = gorgeFloor(z);
  // A ragged outline: the ridge's sides are cliffs, not a box. Narrower where it meets the court and the Hearth.
  const waist = 7 * smoothstep(-60, -46, z) + 7 * smoothstep(-140, -158, z);
  const edge = box(x, z, RIDGE.x0 + waist, RIDGE.x1 - waist, RIDGE.z0, RIDGE.z1) + (fbm(x * .05 + 4, z * .05) - .5) * 14;
  // The ridge's own rock: high in the middle, its sides falling to the sea.
  // Ridged noise: sharp crests and peaks, not a table.
  const crest = 1 - Math.abs(fbm(x * .045 + 9, z * .03) * 2 - 1);
  // Low enough that the isle beyond shows over it from the meadow: the gorge is a cut, not a canyon.
  // A low causeway of rock with grass on top, a few crags on it: from the meadow the village and the temple show
  // over it. The gorge is a cut of 3 to 5 m in it.
  const rise = 3.2 + crest * crest * 4.5 + Math.max(0, noise(x * .09 + 2, z * .09) - .6) * 14 + (noise(x * .2, z * .2) - .5) * 1.6;
  const top = Math.max(rise, (floor ?? 0) + 3) - Math.max(0, edge) * 3.2 - 2 * smoothstep(-140, -158, z);
  // The gap and the chasm cut across the whole ridge: no way round them along its top.
  if (z <= GORGE.gap.z1 && z >= GORGE.gap.z0 || z <= GORGE.chasm.z1 && z >= GORGE.chasm.z0) return null;
  if (side < half) {
    if (floor === null) return null;
    return floor + (noise(x * .6, z * .6) - .5) * .06;
  }
  // The gorge's walls rise steeply from its floor.
  return mix(floor ?? SEA - 4, top, smoothstep(half, half + 2.4, side));
}

// ---------------------------------------------------------------- the ruin's court as land
// The old rules walled the court with their edge; here its ring wall is land of its own height, and its west side has
// a breach that stays shut (a gate of the court's wall) until the Stone Watcher throws the wall down.
const WALL_TOP = FLOOR + 4.2;
export const BREACH = { x0: -14.4, x1: -11.4, z0: -24.6, z1: -21.4 };
function court(x, z) {
  const inside = Math.min(
    box(x, z, -4.6, 4.6, -10.6, 1.4), box(x, z, -3.2, 3.2, -13, -9), circle(x, z, COURT.x, COURT.z, COURT.r),
    box(x, z, -2.5, 2.5, -41, -34), circle(x, z, 0, -44, 7), box(x, z, -3.5, 3.5, -52, -44)
  );
  if (inside < 0) return FLOOR;
  if (box(x, z, BREACH.x0, BREACH.x1, BREACH.z0, BREACH.z1) < 0) return FLOOR;
  if (box(x, z, LEDGE.x0, LEDGE.x1, LEDGE.z0, LEDGE.z1) < 0) return FLOOR;
  // North of the far circle the gorge begins: the ridge gives the land there.
  if (z < -50) return null;
  // A ring of wall round it; past the wall the ruin stands on a sheer cliff over the sea.
  if (inside < 2.2) return WALL_TOP;
  return Math.min(old.height(x, z), FLOOR - 3 - (inside - 2.2) * 2.5);
}

// ---------------------------------------------------------------- the whole part
const OLD_SOUTH = 1.4;
/** Where the old meadow's land is (with its cliffs and beaches), as its height. */
function meadowLand(x, z) {
  if (z < OLD_SOUTH) return court(x, z);
  if (old.hole(x, z)) return null;
  // The old walk's edge was a wall; now its own drawn land is the edge, and the sea stones and the tower keep theirs.
  return old.walk(x, z) <= 0 ? old.ground.height(x, z) : old.height(x, z);
}

/** The land as it is drawn: the same pieces, under the sea too, the holes of the gorge as deep water. */
export function surface(x, z) {
  let y = meadowLand(x, z) ?? old.height(x, z);
  const c = crag(x, z);
  if (c !== null && c > y) y = c;
  const s = shelf(x, z);
  if (s !== null && s > y) y = s;
  if (z < -40) {
    const r = ridge(x, z);
    if (r !== null && r > y) y = r;
    if (r === null && x > RIDGE.x0 - 14 && x < RIDGE.x1 + 14 && z < -60 && z > -150) return -8;
  }
  return y;
}

/** How far the nearest trodden way is: the old path, the goat's path up the crag, the gorge's floor. */
export function trail(x, z) {
  let best = pathDistance(x, z);
  if (z < -44 && z > -158) best = Math.min(best, Math.abs(x - gorgeX(z)) - 1.4);
  const a = Math.atan2(z - CRAG.z, x - CRAG.x), d = Math.hypot(x - CRAG.x, z - CRAG.z) / lobe(a);
  if (d < CRAG.foot + 1 && d > CRAG.flat - 1) {
    for (let k = 0; k < 2; k++) { const y = pathY(a, k); if (y !== null) best = Math.min(best, Math.abs(d - radiusAt(y)) + .2); }
  }
  return Math.max(0, best);
}

/** Deeper than this the sea is water to fall into, not ground to wade. */
export const WADE = -.3;

/** The meadow's land at (x, z): its height, or null over deep water. The highest of its pieces counts. */
export function land(x, z) {
  let y = meadowLand(x, z);
  const c = crag(x, z);
  if (c !== null && (y === null || c > y)) y = c;
  const s = shelf(x, z);
  if (s !== null && (y === null || s > y)) y = s;
  if (z < -40) {
    const r = ridge(x, z);
    if (r !== null && (y === null || r > y)) y = r;
    // The gorge's holes are holes whatever the old land under them says.
    if (r === null && x > RIDGE.x0 - 14 && x < RIDGE.x1 + 14 && z < -60 && z > -150) return null;
  }
  return y === null || y < WADE ? null : y;
}

// ---------------------------------------------------------------- what stands on it
// Solid things one slides along, with the heights they fill: the old meadow's stones and trees, the gates of the ruin.
const wallBox = (x0, x1, z0, z1, extra) => ({ box: true, x: (x0 + x1) / 2, z: (z0 + z1) / 2, hx: (x1 - x0) / 2, hz: (z1 - z0) / 2, ...extra });
const HIGH = { boulder: 2.6, menhir: 3.4, tree: 7, pillar: 6, source: 2.4, mirrorA: 2.2, mirrorB: 2.2, chest: 1.2 };
export const EDGES = [
  ...old.COLLIDERS.map(c => ({ ...c, low: (c.box ? FLOOR : meadowLand(c.x, c.z) ?? FLOOR) - 1, high: (c.box ? FLOOR + 4 : (meadowLand(c.x, c.z) ?? FLOOR) + (HIGH[c.name] ?? 3)) })),
  // The breach in the court's west wall: shut until the Watcher throws the wall down.
  wallBox(BREACH.x0, BREACH.x1, BREACH.z0, BREACH.z1, { gate: 'breach', low: FLOOR - 1, high: WALL_TOP, name: 'breach' })
];

/** Warm air over the lit bowl: its own foot is the crag's top (it blows only once the fire burns: script.js). */
export const BOWL_WARM = { x: BOWL.x, z: BOWL.z, r: 5, y0: CRAG.top, top: CRAG.top + 40, rise: 6 };

// ---------------------------------------------------------------- places
export const SPOTS = {
  start: { ...PLACES.start, y: old.ground.height(PLACES.start.x, PLACES.start.z) },
  shore: { ...PLACES.shore },
  court: { ...PLACES.court, y: FLOOR },
  ledge: { x: LEDGE.x0 + .6, z: (LEDGE.z0 + LEDGE.z1) / 2, y: FLOOR, fx: -1, fz: 0 },
  top: { x: BOWL.x, z: BOWL.z + 2.6, y: CRAG.top, fx: 0, fz: -1 },
  gorge: { x: gorgeX(-56), z: -56, y: gorgeFloor(-56), fx: 0, fz: -1 }
};

/** A mark for map pictures: 2 on the goat path, 1 elsewhere on the land a hero may stand. */
export const mark = (x, z) => {
  const y = land(x, z);
  if (y === null) return 0;
  const a0 = Math.atan2(z - CRAG.z, x - CRAG.x), near = Math.hypot(x - CRAG.x, z - CRAG.z) / lobe(a0);
  if (near < CRAG.foot && near > CRAG.flat + .4) {
    const a = a0;
    for (let k = 0; k < 2; k++) { const py = pathY(a, k); if (py !== null && Math.abs(near - radiusAt(py)) < WIDTH) return 2; }
  }
  return 1;
};

export const STEP = STEP_UP;
export { clamp };
