// The forest: the high land west of the Hearth (four-fires, world.md "2. Лес"). One floor at 14 m under trunks as
// wide as houses, a brook cut into it from a spring in the south to a sink in the north, the glade where Old Antler
// sleeps by the cliff over the western sea, the great tree (the Elder) south-west of the brook. The road comes up
// from the Hearth through a passage of fog 50 m long. Plane x/z, y up, 1 unit is about 1 m; north is -z.
// The picture is made from these very numbers: nothing drawn decides a rule.

import { BAKED } from './giants.js';
import { sheetEdge, sheetTop } from './sheet.js';
import { RIM_TRUNKS, ROAD_LINES, WINGS, depth, inWay, outside, wallAt } from './rooms.js';
import { clamp, fbm, mix, smoothstep } from '../../../geometry.js';
import { STEP_UP } from '../../../space.js';
import { body } from '../body.js';
import { wall } from '../make.js';

/** The box this part owns: it meets the Hearth's at x -72 and the shore's black wall at z -334. */
export const BOUNDS = { x0: -240, x1: -72, z0: -334, z1: -120 };
/** Its floor over the sea. */
export const FLOOR = 14;

// ---------------------------------------------------------------- places
/** The road up from the Hearth: its middle line, and how wide it is walked. */
export const ROAD_IN = [[-72, -214], [-90, -217], [-108, -220], [-122, -222]];
/**
 * The road of the story (toys.js ROAD, the bots' ways): up from the Hearth into the hall, round north-east and in to the
 * riddle's bank heading west (the frame of postcard 06), over the brook north of the pool, round the ring of thorns to
 * the burning tree; from it north to the thicket, then south past the root mass to the glade.
 */
export { ROAD_LINES };
/** The hall of lanterns: the first view. */
export const HALL = { x: -122, z: -222, r: 14 };
/** The brook: its middle by z, its bed and water, how far it runs. */
export const BROOK = { z0: -290, z1: -165, half: 3, bank: 5, bed: FLOOR - 4, water: FLOOR - 3 };
export const brookX = z => -143 + 2.5 * Math.sin((z + 200) * .06);
/** The deep pool at the riddle: one cannot stand in it, so the dead tree on its spit is struck from the east alone. */
/**
 * The riddle's water (postcard 06, isle-wood's frame): the brook widens to 11.5 m below the mossy rise the road arrives
 * on, its face 2.3 m under the rise; shallow (.8 m) near both edges, deeper (1.6 m) in its middle; it narrows back to
 * the brook over 10 m north and south. One wades it everywhere; the blade goes out in it.
 */
export const POOL = { x0: -142.5, x1: -131, z0: -212, z1: -192, water: FLOOR - 2.3, taper: 10 };
/** The spit of the east bank the dead tree stands on, between two root knees. */
/** Where the dead tree stands: on the rise's lip, leaning across the water to the far bank's gold. */
export const LIP = { x: -130.3, z: -196.5 };
/** The old spit's box, kept round the lip for the pictures that still ask for it. */
export const SPIT = { x0: LIP.x - 1, x1: LIP.x + 1, z0: LIP.z - 1, z1: LIP.z + 1 };
/** The burning tree in its ring of thorns, west of the brook. */
export const EMBER = { x: -158, z: -193.5, ring: 4.5 };
/** The dry thicket where the flame is tried first: within 20 m of the burning tree, north of it. */
export const THICKET = { x: -170, z: -186, r: 7 };
/** The great mass of roots behind the burning tree (postcard 06): rock, the foot of something huge. */
/**
 * The great rooted tree of postcard 06 (the driver's word): the giant
 * at the basin's south end by the riddle's bank, drawn as isle-wood's sculpt at 2.4x. Its trunk is r 2.4; its roots are
 * walls but the one that runs to the bank's lip, which is the foot of the root that winds up round it to the bridge of
 * the way above (RAMP): the way above begins in the riddle's frame. (Its old name stays for the pictures and the lab that read it.)
 */
export const ROOT_MASS = { x: -132, z: -214, r: 2.4 };
export const GREAT_TREE = ROOT_MASS;
/** The root one walks up round the great tree: a band from r0 to r1 round its middle, rising from the ground at angle
 *  a0 (its root to the bank's lip) almost once round to the bridge of the way above at a1, which it meets at its top
 *  (radians, x/z: 0 is +x, pi/2 is +z). */
// `core`: inside its band the root fills in to the trunk (no trench between bark and ramp, no nook under the bridge).
export const RAMP = { x: -132, z: -214, core: 2.4, r0: 4.3, r1: 6.3, a0: 82 * Math.PI / 180, top: 382 * Math.PI / 180, a1: 434 * Math.PI / 180 };
const rootWall = ({ x0, z0, x1, z1, w, top }) => ({ box: true, x: (x0 + x1) / 2, z: (z0 + z1) / 2, hx: Math.hypot(x1 - x0, z1 - z0) / 2, hz: w / 2,
  turn: Math.atan2(-(z1 - z0), x1 - x0), high: top, name: 'root' });
/** A low rim of root along the glade's cliff at its south-west, where the sea and the shore lie 8-14 m under it: each a
 *  wall from (x0, z0) to (x1, z1), `w` wide, up to `top`, 1.1 m over the glade. A shove or a blow stops at it; a jump
 *  (1.25 m) goes over it, so one may still leap off on purpose. The rules decide; isle-wood draws it from this list. */
export const GLADE_RIM = [
  { x0: -225.3, z0: -224.2, x1: -226, z1: -229.4, w: .7, top: FLOOR + 1.1 },
  { x0: -226, z0: -229.4, x1: -226, z1: -234.6, w: .7, top: FLOOR + 1.1 },
  { x0: -226, z0: -234.6, x1: -225.1, z1: -239.8, w: .7, top: FLOOR + 1.1 },
  { x0: -225.1, z0: -239.8, x1: -222.8, z1: -244.5, w: .7, top: FLOOR + 1.1 },
  { x0: -222.8, z0: -244.5, x1: -219.5, z1: -248.5, w: .7, top: FLOOR + 1.1 },
  { x0: -219.5, z0: -248.5, x1: -215.9, z1: -251.9, w: .7, top: FLOOR + 1.1 },
  { x0: -215.9, z0: -251.9, x1: -212.8, z1: -256, w: .7, top: FLOOR + 1.1 },
  { x0: -212.8, z0: -256, x1: -208.7, z1: -259.3, w: .7, top: FLOOR + 1.1 },
  { x0: -208.7, z0: -259.3, x1: -203.8, z1: -261.1, w: .7, top: FLOOR + 1.1 }
];
/** The riddle's bank by the torch, where the road arrives heading west and the whole riddle stands in one frame. */
export const BANK = { x: -128, z: -203.5 };
/** Old Antler's glade by the western cliff: flat, 62 m across. He sleeps in his bed in its middle, head to the sea. */
export const GLADE = { x: -196, z: -232, r: 31 };
/** His bed: the board's footprint asleep, 4.4 m deep, with a ramp up at its east (tail) end. */
export const BED = { x0: -204.2, x1: -187.8, z0: -236.7, z1: -227.3, floor: FLOOR - 4.4, ramp: -196, rim: FLOOR + 2.5, mound: 8, corner: 2.5 };
/** The great tree. Its trunk is rock to the rules; one climbs it by the shelf mushrooms on its east side. */
// `r` scales the drawn Elder; `feet` is how far its roots stand at body height (0.45-2.2 m over its moss) at 0, 10, ...
// 350 degrees of atan2(z, x) round its middle, in metres (isle-wood's sculpt, measured after its roots past 14 m were
// flattened under 0.4 m); `foot` the widest of them (elderRise makes them a slope to the rules).
export const ELDER = { x: -170, z: -272, r: 12, foot: 13.7,
  feet: [13.0, 13.3, 13.3, 13.5, 13.5, 13.4, 13.3, 13.7, 13.7, 13.6, 13.2, 13.2, 13.3, 12.9, 13.1, 13.3, 13.1, 12.4, 12.2, 12.3, 12.2, 12.1, 12.2, 12.8, 13.3, 13.4, 13.4, 13.6, 13.4, 13.4, 13.1, 12.8, 13.2, 13.5, 13.4, 13.5] };
/** How far the Elder's foot stands from its middle at angle `a` (radians, atan2(z, x)): the widest of its ten degrees. */
export const elderFoot = a => ELDER.feet[Math.round(((a * 180 / Math.PI) % 360 + 360) % 360 / 10) % 36];
/** The Elder's roots to the rules: a rise of the land under them (as the ramp, a drawn root of its own, not the land's
 *  grid): from nothing at his foot's outline to 6 m, 2.6 m up for every metre in. Walked into, it stops like a wall;
 *  fallen onto (off a shelf, a mushroom's hop), it is too steep to stand on and he slides off it outward, as in the
 *  wings: never shoved out of a wall in one tick. The rise from the land's own height there, or null outside it. */
export const ELDER_RISE = 2.6;
export function elderRise(x, z) {
  const dx = x - ELDER.x, dz = z - ELDER.z, r = Math.hypot(dx, dz);
  // (Inside his bark, r 12, the trunk itself is the wall: no slope there to stand a body on in the rules' sums.)
  if (r > ELDER.foot || r < ELDER.r) return null;
  const t = elderFoot(Math.atan2(dz, dx)) - r;
  return t > 0 ? Math.min(6, t * ELDER_RISE) : null;
}

/** The mushroom well: a pit of 8.6 m (a fall without harm) with a big mushroom on its floor. */
export const WELL = { x: -130, z: -264, r: 5, floor: FLOOR - 8.6 };
export const UPPER = FLOOR + 16;
/** The root ridge down from the third deck, north toward the glade, 26 m long: land, walked both ways (no stair of
 *  steps one cannot climb), clear of the way below from the burning tree to the glade. */
export const RIDGE = { x0: -160, x1: -156, z0: -240, z1: -214 };
/** Pip's stump. */
export const PIP = { x: -118, z: -248 };

// ---------------------------------------------------------------- the land

const inBox = (x, z) => x >= BOUNDS.x0 && x <= BOUNDS.x1 && z >= BOUNDS.z0 && z <= BOUNDS.z1;

/** Distance from (x, z) to a polyline, and how far along it the nearest point lies (0..1 of its length). */
// (Each line's length and box are reckoned once: loading the module asks a hundred thousand times.)
const LINES = new WeakMap();
function lineOf(line) {
  let m = LINES.get(line);
  if (!m) {
    let total = 0, x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
    for (let i = 1; i < line.length; i++) total += Math.hypot(line[i][0] - line[i - 1][0], line[i][1] - line[i - 1][1]);
    for (const [x, z] of line) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
    LINES.set(line, m = { total, x0, x1, z0, z1 });
  }
  return m;
}
/** Whether (x, z) lies more than `r` outside a line's box, so surely more than `r` from the line. */
const farFrom = (line, x, z, r) => { const b = lineOf(line); return x < b.x0 - r || x > b.x1 + r || z < b.z0 - r || z > b.z1 + r; };
function toLine(line, x, z) {
  let best = Infinity, along = 0, run = 0;
  const total = lineOf(line).total;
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
  // Rooms: the floor goes up and down by some 3-6 m from one room of trunks to the next, gently enough to walk.
  // The road keeps near the floor's height: the rooms rise and fall beside it.
  let near = Infinity;
  for (const line of ROAD_LINES) near = Math.min(near, toLine(line, x, z).d);
  const swell = (fbm(x * .02 + 3, z * .02 - 5) - .5) * 16 * mix(.25, 1, smoothstep(3, 14, near));
  const high = mix(b, FLOOR + swell, smoothstep(4, 10, b));
  return mix(high, b, south);
}

/** The forest's land at (x, z), or null over the sea, the deep pool and out of its box. */
/**
 * The land as it is drawn and as it is walked, from ONE grid (the driver: rules and picture from one list): the heights
 * at the grid's corners (`rawLand`), between them the triangle the point lies in, split as the mesh is: 2 m cells, 1 m
 * at the riddle's bank (GRID.fine). isle-wood's picture builds its mesh on GRID, so the drawn floor and this are one.
 */
export const GRID = { step: 2, fine: [
  // The riddle's bank and basin (its lip, its soft shores), the mushroom well, Old Antler's bed: half a metre.
  { x0: -150, x1: -114, z0: -222, z1: -184, step: .5 },
  { x0: -138, x1: -118, z0: -274, z1: -254, step: .5 },
  { x0: -210, x1: -182, z0: -242, z1: -222, step: .5 },
  // T3's root ridge down into the glade (its sides are walls).
  { x0: -164, x1: -152, z0: -244, z1: -210, step: .5 }
] };
const corners = new Map();
const corner = (x, z) => {
  const k = Math.round(x * 2) * 8192 + Math.round(z * 2);
  let h = corners.get(k);
  if (h === undefined) { h = rawLand(x, z, false); corners.set(k, h); }
  return h;
};
const triangle = (h00, h10, h01, h11, fu, fv) => [h00, h10, h01, h11].includes(null) ? null
  : fu + fv <= 1 ? h00 + (h10 - h00) * fu + (h01 - h00) * fv : h11 + (h01 - h11) * (1 - fu) + (h10 - h11) * (1 - fv);
function coarseLand(x, z) {
  const S = GRID.step, u = (x - BOUNDS.x0) / S, v = (z - BOUNDS.z0) / S, i = Math.floor(u), j = Math.floor(v);
  const at = (a, b) => corner(BOUNDS.x0 + a * S, BOUNDS.z0 + b * S);
  return triangle(at(i, j), at(i + 1, j), at(i, j + 1), at(i + 1, j + 1), u - i, v - j);
}
/** The fine box (GRID.fine) a point lies in, or null. */
export const fineAt = (x, z) => GRID.fine.find(F => x >= F.x0 && x <= F.x1 && z >= F.z0 && z <= F.z1) ?? null;
function gridLand(x, z) {
  const F = fineAt(x, z);
  if (!F) return coarseLand(x, z);
  // A fine box's edge takes the coarse surface, so the two meet without a crack (as the mesh does).
  const n = (F.x1 - F.x0) / F.step, m = (F.z1 - F.z0) / F.step;
  const at = (a, b) => { const cx = F.x0 + a * F.step, cz = F.z0 + b * F.step; return a === 0 || b === 0 || a === n || b === m ? coarseLand(cx, cz) : corner(cx, cz); };
  const u = (x - F.x0) / F.step, v = (z - F.z0) / F.step, i = Math.min(Math.floor(u), n - 1), j = Math.min(Math.floor(v), m - 1);
  return triangle(at(i, j), at(i + 1, j), at(i, j + 1), at(i + 1, j + 1), u - i, v - j);
}
export function land(x, z) {
  if (!inBox(x, z)) return null;
  const y = gridLand(x, z), ramp = rampAt(x, z), rise = elderRise(x, z);
  // The great tree's walk-up root is a drawn root of its own (isle-wood's mesh on RAMP), not the land's grid; so are
  // the Elder's roots (elderRise).
  if (rise !== null && y !== null) return y + rise;
  return ramp !== null && (y === null || ramp > y) ? ramp : y;
}

/** The land's own height at a point (the grid's corners): what `land` is drawn and walked from; `withRamp` false leaves
 *  the great tree's root out (it is drawn and walked on its own). The closed wood is its wall (wallLand) but where the
 *  sheet the view draws over it from outside (sheet.js) lies lower: toward the box's border, the glade's sky, the way in
 *  and the coast that sheet folds down to the moss, and the rules fold with it (a cliff the picture did not show stood
 *  at the box's edge by the way in: the eye was refused there and sat in his hood). Never under the wood's own floor. */
export function rawLand(x, z, withRamp = true) {
  const y = wallLand(x, z, withRamp);
  const fold = y === null ? null : sheetFloor(x, z, y);
  return fold === null ? y : Math.min(y, fold);
}
/** The sheet's height at (x, z) held up to the wood's own floor under it and, near the Hearth, to the Hearth's ground
 *  past the box's edge (where that stands higher than the wood's floor, a slide down the fold ended in a ditch against
 *  its bank); or null where the wall stands (no closed wood, or the wall still under the sheet's start). */
function sheetFloor(x, z, y = wallLand(x, z)) {
  if (y === null || !closedAt(x, z)) return null;
  const rise = wallAt(outside(x, z));
  if (rise <= 0) return null;
  const top = sheetTop(x, z, SHEET_RULES);
  return top === null ? null : Math.max(top, y - rise, BOUNDS.x1 - x < 20 ? body(BOUNDS.x1 + .5, z) ?? -Infinity : -Infinity);
}
// The closed wood: not the great tree's root, not the meadow's arm north of the hall (as wallLand's wall).
const closedAt = (x, z) => !(x > -140 && z > -158) && rampAt(x, z) === null;
/** What the sheet over the closed wood stands on, for the rules and the view (one height for both). */
const offs = new Map(), OFF = 1.5;
export const SHEET = { land: (x, z) => wallLand(x, z), BOUNDS, GLADE, FLOOR, off: (x, z) => {
  // Whether there is no land at (x, z), read on a lattice of OFF m and kept (the coast's looks repeat across the grid;
  // the view reads the same, so the picture's fold is the rules' one).
  const i = Math.round(x / OFF), j = Math.round(z / OFF), k = i * 8192 + j;
  let v = offs.get(k);
  if (v === undefined) { v = wallLand(i * OFF, j * OFF) === null; offs.set(k, v); }
  return v;
} };
// The rules' sheet: the picture's, but folding only where a slide down it ends on land or in a room: toward the Hearth
// (the box's east side), the glade's sky and the way in. Not toward its other sides (the shore's black wall, more closed
// wood, the sea) nor the coast: down those folds a slide ended against a wall or in a pit of the sheet's own swell, for
// ever; there the wall stays, and the rooms are the way down.
const SHEET_RULES = { ...SHEET, BOUNDS: { ...BOUNDS, x0: -1e9, z0: -1e9 }, z1: 1e9, off: () => false };
/** On the sheet's fold (it, not the wall, is the land there, and it leans): the way down it, outward, `{ gx, gz, slope }`;
 *  else null. */
export function sheetFold(x, z) {
  const y = wallLand(x, z), here = sheetFloor(x, z, y);
  if (here === null || here >= y || sheetEdge(x, z, SHEET_RULES) >= 1) return null;
  // The way down is out of the fold (the sheet's own height swells and dips with its crowns: down that, a slide stopped
  // in a dip), also where the land is held up flat under it.
  const e = .25, at = (a, b) => sheetEdge(a, b, SHEET_RULES);
  const gx = (at(x + e, z) - at(x - e, z)) / (2 * e), gz = (at(x, z + e) - at(x, z - e)) / (2 * e), n = Math.hypot(gx, gz);
  if (n < 1e-6) return null;
  const h = (a, b) => sheetFloor(a, b) ?? here, down = Math.abs(h(x - gx / n * e, z - gz / n * e) - h(x + gx / n * e, z + gz / n * e)) / (2 * e);
  return { gx: -gx / n, gz: -gz / n, slope: down };
}
/** The land with the closed wood as its wall alone (no sheet): what the sheet stands on. */
function wallLand(x, z, withRamp = true) {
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
  // Flat where things happen: the hall, the glade, round the burning tree, the riddle's bank and the brook's crossing,
  // the thicket, the Elder's foot, the felling wood, the well, Pip's stump.
  for (const [p, r, soft] of [[HALL, HALL.r, 6], [GLADE, GLADE.r, 3], [EMBER, 9, 4], [{ x: -134, z: -201 }, 9, 5], [{ x: -141, z: -190 }, 9, 5],
    [THICKET, THICKET.r, 4], [ELDER, ELDER.r + 10, 6], [{ x: -138, z: -234 }, 11, 5], [WELL, WELL.r + 4, 4], [{ x: -118, z: -248 }, 5, 4]]) {
    const d = Math.hypot(x - p.x, z - p.z);
    if (d < r + soft) y = mix(FLOOR, y, smoothstep(r, r + soft, d));
  }
  // The pool: dark water over a bed one wades on (a fall in costs nothing, the blade goes out); never a hole.
  const basin = basinAt(x, z), onRamp = withRamp ? rampAt(x, z) : null;
  // The great tree's root crosses the basin's edge as a ridge over the water.
  // Its south-east shore is a gentle beach back up to the bank (whoever falls in walks out, not only north to the ford).
  let shore = basin !== null && z < -203 && x > POOL.x1 - 6 ? Math.max(basin, mix(basin, FLOOR, smoothstep(POOL.x1 - 6, POOL.x1 + 1, x))) : basin;
  // Its far (west) side too walks out up to the burning tree's ground: one walks straight toward what one sees (the
  // driver's rule); the ring of thorns, not the water, is what keeps one from the tree until the fire has crossed.
  // Continue the beach into the taper. Cutting it off in a single grid cell left a step
  // beside the walk-up root that trapped a wader against the bark.
  if (shore !== null && x < POOL.x0 + 7) {
    const end = Math.max(0, POOL.z0 - z, z - POOL.z1);
    const rise = Math.min(1, (POOL.x0 + 7 - x) / 8) * (1 - smoothstep(0, 4, end));
    shore = Math.max(shore, mix(shore, FLOOR, rise));
  }
  if (basin !== null) return onRamp !== null ? Math.max(shore, onRamp) : shore;
  // The spit stands at the floor up to the pool.
  // The brook: a bed 4 m down, banks of 5 m one walks up and down.
  // (Where the riddle's water lies, its basin is the brook: no second channel beside it.)
  if (z >= BROOK.z0 - 4 && z <= BROOK.z1 + 4 && !basinSpan(z)) {
    const ends = Math.min(z - (BROOK.z0 - 4), BROOK.z1 + 4 - z);
    const half = BROOK.half * clamp(ends / 4, 0, 1);
    const d = Math.abs(x - brookX(z));
    if (d < half + BROOK.bank) y = mix(BROOK.bed, y, smoothstep(half, half + BROOK.bank, d));
  }
  // The mushroom well.
  const dw = Math.hypot(x - WELL.x, z - WELL.z);
  if (dw < WELL.r) return WELL.floor;
  // Old Antler's bed: his board lies over it while he sleeps, level with the mound round it; a ramp at its tail.
  // Keep the whole interpolated drop under the board. Its outline sits .2 m inside the bed,
  // and a triangle can reach another .71 m out from a lowered half-metre grid corner.
  const lip = 1;
  if (inBed(x, z, lip)) {
    return x <= BED.ramp ? BED.floor : mix(BED.floor, BED.rim, (x - BED.ramp) / (BED.x1 - lip - BED.ramp));
  }
  // The great tree's root one walks up to the first deck.
  const ramp = withRamp ? rampAt(x, z) : null;
  if (ramp !== null) y = Math.max(y, ramp);
  // The root ridge from the third deck down north to the floor: walked both ways.
  if (x >= RIDGE.x0 && x <= RIDGE.x1 && z >= RIDGE.z0 && z <= RIDGE.z1) y = Math.max(y, mix(UPPER, y, (RIDGE.z1 - z) / (RIDGE.z1 - RIDGE.z0)));
  const bed = Math.hypot(Math.max(BED.x0 - x, 0, x - BED.x1), Math.max(BED.z0 - z, 0, z - BED.z1));
  if (bed < BED.mound) y = Math.max(y, mix(BED.rim, y, smoothstep(2, BED.mound, bed)));
  // Between the rooms the wood is closed (rooms.js): a wall rising from the room's edge, then a roof's slope one slides
  // down from. The great tree's root is the way above and stays as it is.
  // Over its own ground near the room, over the forest's floor further out: it only ever rises away from the rooms, so
  // a slide down it always ends in one. (Not in the meadow's arm north of the hall, which is the meadow's.)
  if (ramp === null && y >= 0 && !(x > -140 && z > -158)) {
    const d = outside(x, z);
    if (d > 0) y = mix(y, Math.max(y, FLOOR), smoothstep(0, 2, d)) + wallAt(d);
  }
  // Under the sea's face it is the sea: the coast's slope runs on under the water (5 m down at the glade's cliff foot),
  // and a hero who landed on it stood there under the water for ever instead of going back (sim.js: only no floor
  // under the sea is the sea).
  return y < 0 ? null : y;
}

/** The ramp's walking height at angle `deg` (degrees, as RAMP's angles: 0 is +x, 90 is +z, counted on from a0). */
export const rampTop = deg => {
  let a = deg * Math.PI / 180;
  while (a < RAMP.a0) a += 2 * Math.PI;
  return a > RAMP.a1 ? null : mix(FLOOR, UPPER, Math.min(1, (a - RAMP.a0) / (RAMP.top - RAMP.a0)));
};
/** The great tree's ramp at (x, z): rising along its band from the ground to the deck's top, or null off it. */
/** Near the great tree's walk-up root (2 m round its band): no rim trunk stands there. */
const inRampBand = (x, z) => { const r = Math.hypot(x - GREAT_TREE.x, z - GREAT_TREE.z); return r > RAMP.r0 - 2 && r < RAMP.r1 + 2; };
export function rampAt(x, z) {
  const dx = x - GREAT_TREE.x, dz = z - GREAT_TREE.z, r = Math.hypot(dx, dz);
  if (r < RAMP.core || r > RAMP.r1) return null;
  let a = Math.atan2(dz, dx);
  while (a < RAMP.a0) a += 2 * Math.PI;
  // Inside its band (between the bark and r0) the root fills in: at the ramp's height, and between its top end and its
  // foot (the slot under the bridge) at the top's, so no pocket stays by the trunk where the eye is shut in.
  const inner = r < RAMP.r0;
  if (a > RAMP.a1) return inner ? UPPER : null;
  // It is level at the top for its last stretch, where it passes beside the bridge (never a height under it). Its sides
  // round down as the drawn root's do (a fifth of a metre in its outer half metre: ground measured them .16 m lower).
  const edge = inner ? RAMP.r1 - r : Math.min(r - RAMP.r0, RAMP.r1 - r);
  return mix(FLOOR, UPPER, Math.min(1, (a - RAMP.a0) / (RAMP.top - RAMP.a0))) - .2 * (1 - smoothstep(0, .5, edge));
}

/** Whether (x, z) lies in Old Antler's bed: his board's outline asleep, its corners rounded as the board's. */
export function inBed(x, z, inset = 0) {
  if (x < BED.x0 + inset || x > BED.x1 - inset || z < BED.z0 + inset || z > BED.z1 - inset) return false;
  const hx = (BED.x1 - BED.x0) / 2 - inset, hz = (BED.z1 - BED.z0) / 2 - inset, r = BED.corner - inset;
  const dx = Math.abs(x - (BED.x0 + BED.x1) / 2) - (hx - r), dz = Math.abs(z - (BED.z0 + BED.z1) / 2) - (hz - r);
  return dx <= 0 || dz <= 0 || Math.hypot(dx, dz) <= r;
}

/** Where the riddle's water lies at z: its middle and half width (the brook's own beyond its taper), or null. */
function basinSpan(z) {
  const inside = z >= POOL.z0 && z <= POOL.z1, k = inside ? 1 : 1 - Math.min(1, Math.min(Math.abs(z - POOL.z0), Math.abs(z - POOL.z1)) / POOL.taper);
  if (k <= 0) return null;
  const mid = mix(brookX(z), (POOL.x0 + POOL.x1) / 2, k), half = mix(BROOK.half, (POOL.x1 - POOL.x0) / 2, k);
  return { mid, half, k };
}
/** The riddle basin's bed at (x, z) (with its soft banks of 1.8 m), or null outside it. */
function basinAt(x, z) {
  const span = basinSpan(z);
  if (!span) return null;
  const d = Math.abs(x - span.mid), water = mix(BROOK.water, POOL.water, span.k);
  if (d > span.half + 1.8) return null;
  if (d > span.half) return mix(water + .15, FLOOR, smoothstep(span.half, span.half + 1.8, d));
  const fromEdge = span.half - d;
  // Keep his chest (1.2 m) clear of the surface even at the centre of the pool.
  return water - mix(.8, 1, smoothstep(2.4, 3.6, fromEdge));
}

/** Water of the brook, for the fire (it stops at water) and the blade (it goes out): boxes along its bed, and the pool. */
export const WATER = Array.from({ length: Math.ceil((BROOK.z1 - BROOK.z0) / 2.5) }, (_, i) => {
  // In slices of 2.5 m along the brook; where the riddle's basin is, its width and face.
  const z0 = BROOK.z0 + i * 2.5, z1 = Math.min(BROOK.z1, z0 + 2.5), z = (z0 + z1) / 2, span = basinSpan(z);
  const mid = span ? span.mid : brookX(z), half = span ? span.half : BROOK.half, y = span ? mix(BROOK.water, POOL.water, span.k) : BROOK.water;
  return { x0: mid - half - .4, x1: mid + half + .4, z0, z1, y };
});

// ---------------------------------------------------------------- rock
// The trunks as wide as houses stand in the way at every height; the Elder's trunk ends under its crown. Placed by hand
// where the story wants them (two root knees close the spit at north and south; the decks' giants), and in second and
// third rows by a seeded list that keeps every way, place and deck clear: one is inside a forest, not in a park.
const PLACED = [
  [-110, -230, 2.6], [-128, -232, 2.8], [-150, -220, 3],
  [-120, -210, 2], [-143, -213, 1.4], [-155, -212.5, 1.6],
  [-184, -186, 2.8], [-150, -246, 3], [-112, -256, 2.4], [-142, -280, 2.6], [-190, -270, 2.8],
  // A curtain between the burning tree and the glade (the first blind player saw the open sky through it): the way
  // passes between its middle two; the glade's sky is kept for the moment one walks out onto it.
  [-178.5, -214, 2.6], [-186, -215, 2.4], [-193, -213, 2.6], [-161.5, -215.5, 2.2],
  // The curtain's opening is narrow and bends: one more trunk stands behind it, so the way turns and no straight look
  // reaches the glade's open sky from the burning tree.
  [-174, -213.5, 2.2], [-163, -212, 2], [-166, -221, 2.4]
];
/** The road and the bots' ways: nothing grows on them. */
const WAYS = [...ROAD_LINES, ROAD_IN, [[-130, -196], [-138, -190], [-142, -190], [-147, -190], [-152, -193], [-157, -199]],
  [[-164, -195], [-167, -188], [-167, -198], [-168, -210], [-171, -217], [-170, -224], [-182, -232]]];
/** Places kept open, x z r: the hall, the felling wood, the thicket, the well, Pip, the Elder, the burning tree, the glade. */
const OPEN = [[HALL.x, HALL.z, 10], [-138, -234, 11], [THICKET.x, THICKET.z, THICKET.r + 2], [WELL.x, WELL.z, WELL.r + 3],
  [PIP.x, PIP.z, 4], [ELDER.x, ELDER.z, ELDER.r + 6], [EMBER.x, EMBER.z, 8], [GLADE.x, GLADE.z, GLADE.r + 2]];
/** The decks of the way above and the Elder's shelves, x0 x1 z0 z1: no trunk through them. */
const DECKS = [[-124, -116, -214, -206], [-140, -124, -211, -209], [-146, -140, -214, -206], [-158, -152, -214, -206],
  [-183, -158, -212, -208], [-160, -150, -278, -254], [-184, -156, -286, -258]];
const seeded = seed => () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296;
function clearOf(x, z, r) {
  for (const way of WAYS) if (!farFrom(way, x, z, r + 3) && toLine(way, x, z).d < r + 3) return false;
  for (const [cx, cz, cr] of OPEN) if (Math.hypot(x - cx, z - cz) < cr + r) return false;
  for (const [x0, x1, z0, z1] of DECKS) if (x > x0 - r - 2 && x < x1 + r + 2 && z > z0 - r - 2 && z < z1 + r + 2) return false;
  // The riddle: from the bank to the root mass, nothing in the frame of postcard 06 but what belongs to it.
  if (x > -186 && x < -124 && z > -212 && z < -191) return false;
  if (Math.hypot(x - ROOT_MASS.x, z - ROOT_MASS.z) < RAMP.r1 + r + 2) return false;
  if (z > BROOK.z0 - 6 && z < BROOK.z1 + 6 && Math.abs(x - brookX(z)) < BROOK.half + BROOK.bank + r + 1) return false;
  // Not in the fog of the way in: it is a passage, its trunks stand back.
  if (x > -96) return false;
  const y = land(x, z);
  return y !== null && y > 9 && !inBed(x, z);
}
function rows() {
  const out = PLACED.map(g => [...g]), next = seeded(0x5f0e2a17);
  for (let tries = 0; tries < 30000 && out.length < 320; tries++) {
    const x = BOUNDS.x0 + 8 + next() * (BOUNDS.x1 - BOUNDS.x0 - 8), z = BOUNDS.z0 + 6 + next() * (-162 - BOUNDS.z0 - 6), r = 1.6 + next() * 1.8;
    if (!clearOf(x, z, r) || out.some(([ox, oz, or]) => Math.hypot(x - ox, z - oz) < or + r + 2.2)) continue;
    out.push([+x.toFixed(2), +z.toFixed(2), +r.toFixed(2)]);
  }
  return out;
}
/** Trunks of the giants: x, z, r. */
/**
 * A giant's drawn trunk, one shape for the picture and the rules (tools/forest.py trunk): its radius as a share of its
 * r at height `h` over its foot in the model's 40 m (1 at the foot to .68 at the top, its sculpted foot swelling it to
 * 1.6 at the moss). The rules' wall is its width at the knee (TRUNK_BODY m over its foot, the model's 1.15 tall): the
 * lowest a body stands in it, so no drawn foot reaches past the wall at body height (0.45-2.2 m).
 */
export const trunkRadius = h => h < 0 || h > 44 ? 0 : (1 - .32 * Math.min(1, h / 40) ** .7) + Math.max(0, .6 * (1 - h / 4));
export const TRUNK_BODY = .45;
export const trunkWall = r => r * trunkRadius(TRUNK_BODY / 1.15);
// No giant stands in a way between the rooms (rooms.js): the way is free at its whole width.
// Nor in a room's wings (the empty floor 9 m behind its rim, rooms.js WINGS): those belong to the eye.
// A giant stands wholly inside a room (its trunk off the rim), or wholly behind the wings: none straddles a rim, where
// it would close the room's edge to one sliding in from the wings.
export const placeGiants = () => rows().filter(([x, z, r]) => !inWay(x, z, trunkWall(r)) &&
  (depth(x, z) >= trunkWall(r) + .5 || outside(x, z) - trunkWall(r) >= WINGS));
// Placed once and written down (giants.js, by tools/forest-giants.mjs): reckoned at every page's load they cost a phone
// a second on the title screen. Since 28 Dec the written list is the truth, not the placing (the ground's fold by the
// Hearth would have moved trees whose rooms and looks were won): test/isle-forest.test.js holds what each must keep.
export const GIANTS = BAKED.giants;
/** How a giant is drawn, shared by the rules and the picture (isle-wood): its turn about its middle and its height
 *  (the model's 40 m times this). The picture's feet are pressed onto the rules' circle (trunkWall), so the turn changes
 *  only the bark, not the wall. */
const lookHash = (x, z) => { const v = Math.sin(x * 12.9898 + z * 78.233) * 43758.5453; return v - Math.floor(v); };
/** A giant's look from its place: its turn as tools/forest-giants.mjs wrote it (`looks`, so no gap between its foot's
 *  roots faces walked ground), else from the hash; `looks` null asks the hash alone (what the tool starts from). */
export const giantLookOf = (x, z, looks = BAKED.looks) => ({ yaw: looks?.[`${x},${z}`] ?? lookHash(z, x) * 6.28, tall: .95 + lookHash(x, z) * .2 });
export const giantLook = (x, z) => giantLookOf(x, z);
/** The rims' trunks the rules hold (not by the great tree's walk-up root). */
export const RIM_WALLS = RIM_TRUNKS.filter(([x, z]) => rampAt(x, z) === null && !inRampBand(x, z)).map(([x, z, r]) => ({ x, z, r, name: 'rim-trunk' }));

/**
 * Walls of root along the edges of rooms (low: a jump of 1.25 m goes over), between two giants 6-13 m apart where no
 * way passes: turned boxes `{ x, z, hx, hz, turn, low, high }`. Arches: two giants either side of a way with a root
 * drawn over it, walked under (picture only).
 */
export function placeRoots(giants = GIANTS) {
  const walls = [], arches = [];
  for (let i = 0; i < giants.length; i++) for (let j = i + 1; j < giants.length; j++) {
    const [ax, az, ar] = giants[i], [bx, bz, br] = giants[j], d = Math.hypot(bx - ax, bz - az);
    const mx = (ax + bx) / 2, mz = (az + bz) / 2;
    // (Nearer than 5 m or farther than 15 m a pair is passed whether a way crosses it or not: not asked.)
    if (d <= 5 || d >= 15) continue;
    let crossing = false;
    for (const way of WAYS) for (let t = .1; t <= .9; t += .05) {
      const px = ax + (bx - ax) * t, pz = az + (bz - az) * t;
      if (!farFrom(way, px, pz, 3) && toLine(way, px, pz).d < 3) crossing = true;
    }
    if (crossing) {
      if (d > 5 && d < 15 && arches.length < 10 && !arches.some(a => a.a === i || a.b === i || a.a === j || a.b === j)) arches.push({ a: i, b: j });
      continue;
    }
    if (d < 6 || d > 13 || walls.length >= 40 || (i * 7 + j) % 3) continue;
    if (OPEN.some(([cx, cz, cr]) => Math.hypot(mx - cx, mz - cz) < cr + 2)) continue;
    const hx = (d - ar - br) / 2 + .3;
    if (hx < 1.5) continue;
    let lo = Infinity, hi = -Infinity;
    for (let t = 0; t <= 1; t += .1) { const y = land(ax + (bx - ax) * t, az + (bz - az) * t); if (y !== null) { lo = Math.min(lo, y); hi = Math.max(hi, y); } }
    if (!Number.isFinite(lo) || hi - lo > 2) continue;
    walls.push({ box: true, x: mx, z: mz, hx, hz: .7, turn: Math.atan2(-(bz - az), bx - ax), low: lo - 2, high: hi + 1.1, name: 'root' });
  }
  return { walls, arches };
}
export const ROOTS = BAKED.roots;

const trunk = ([x, z, r], high) => ({ x, z, r: trunkWall(r), high, name: 'trunk' });
/** Its outer roots as isle-wood's sculpt lays them (3.4x), offsets from its middle: each a wall on the ground from
 *  (x0, z0) to (x1, z1), `w` wide, up to `top` over its ground. Its east side is drawn in: no root toward the water. The picture reads this list; the rules decide. */
// Root 2 (to the bank's lip) is the ramp's foot: walked, no wall. Where a root crosses the ramp's band, the ramp is
// the root there: walls stand only inside the band and beyond it.
const ROOT_OFFSETS = [[-1.56, 1.49, -6.59, 6.3, 2.64, 3.34], [1.64, 1.4, 6.44, 5.49, 2.64, 3.57], [.81, -2, 1.62, -4.01, 1.8, 4.23], [-.63, -2.07, -2.5, -8.2, 1.58, 3.63]];
export const ROOT_MASS_ROOTS = ROOT_OFFSETS.map(([a, b, c, d, w, top]) => ({ x0: ROOT_MASS.x + a, z0: ROOT_MASS.z + b, x1: ROOT_MASS.x + c,
  z1: ROOT_MASS.z + d, w, top: rootGround() + top }));
/** The ground the sculpt stands on (isle-wood places it .4 m into the land under its middle). */
function rootGround() { return (land(ROOT_MASS.x, ROOT_MASS.z) ?? FLOOR) - .4; }

/** The parts of a root that lie off the ramp's band (inside it and beyond it): on the band the ramp is the root. */
function offRamp(root) {
  const parts = [], n = 24, on = t => {
    const x = root.x0 + (root.x1 - root.x0) * t, z = root.z0 + (root.z1 - root.z0) * t, r = Math.hypot(x - GREAT_TREE.x, z - GREAT_TREE.z);
    if (r < RAMP.r0 - root.w / 2 || r > RAMP.r1 + root.w / 2) return false;
    // Over the pool the root arches above the wader. Keep the same clearance
    // beyond the spiral, or its wall pushes him into the raised lip of the ramp.
    // Bury the end of a low wall under the high lip. A body on the bank
    // then slides along its side instead of being pushed into the spiral.
    const ramp = rampAt(x, z);
    if (ramp !== null && ramp > root.top + STEP_UP && r >= RAMP.r1 - .5) return false;
    return ramp !== null || land(x, z) < POOL.water;
  };
  let from = null;
  for (let i = 0; i <= n; i++) {
    const t = i / n, free = !on(t);
    if (free && from === null) from = t;
    if ((!free || i === n) && from !== null) {
      const to = free ? t : (i - 1) / n;
      if (to - from > .05) {
        const part = { ...root, x0: root.x0 + (root.x1 - root.x0) * from, z0: root.z0 + (root.z1 - root.z0) * from,
          x1: root.x0 + (root.x1 - root.x0) * to, z1: root.z0 + (root.z1 - root.z0) * to };
        // The west root arches over the pool. Only the last knuckle reaches a
        // wader at knee to head height. Its footprint is measured on GreatTree.
        if (to === 1 && root === ROOT_MASS_ROOTS[0]) {
          const dx = root.x1 - root.x0, dz = root.z1 - root.z0, len = Math.hypot(dx, dz);
          const ux = dx / len, uz = dz / len;
          part.x0 = root.x1 - ux * .29 - uz * .08;
          part.z0 = root.z1 - uz * .29 + ux * .08;
          part.x1 = root.x1 - ux * .12 - uz * .08;
          part.z1 = root.z1 - uz * .12 + ux * .08;
          part.w = 1.14;
        }
        parts.push(part);
      }
      from = null;
    }
  }
  return parts;
}

// The east buttress flares at ground level under the upper spiral.
const buttresses = ROOT_MASS_ROOTS.map(root => offRamp(root).map(rootWall));
export const BANK_ROOT = buttresses[1].at(-1);

export const EDGES = [
  // Only the trunks that stand in a room or by a way are walls: in the closed wood the land itself is the wall, and a
  // body sliding down it must not hang on a trunk.
  ...GIANTS.filter(([x, z, r]) => outside(x, z) < trunkWall(r) + 1).map(g => trunk(g)),
  ...ROOTS.walls.filter(w => outside(w.x, w.z) < 1),
  { x: ROOT_MASS.x, z: ROOT_MASS.z, r: ROOT_MASS.r, name: 'trunk' },
  ...buttresses.flat().filter(w => outside(w.x, w.z) < 1),
  ...GLADE_RIM.map(r => ({ ...rootWall(r), low: FLOOR - 3, name: 'rim' })),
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
export const SHELVES = { s1: FLOOR + 13, s2: FLOOR + 19, s3: FLOOR + 31, crown: FLOOR + 42 };
export const FIXED = [
  deck(2901, -124, -116, -214, -206, UPPER),             // T1 round a giant by the hall
  deck(2902, -140, -124, -211, -209, UPPER, .3),          // the bridge west, over the way below
  deck(2903, -146, -140, -214, -206, UPPER),             // T2 over the brook
  deck(2904, -158, -152, -214, -206, UPPER),             // T3: 6 m west across the gap, its lip as high
  // The shelves reach into his bark: no slot between a shelf and the trunk to fall into and be squeezed out of.
  deck(2930, -160, -150, -278, -270, SHELVES.s1),        // the Elder's first shelf
  deck(2931, -160, -153, -270, -262, SHELVES.s2),        // the shelf of the hollow (its door in the trunk)
  deck(2932, -160, -151, -262, -254, SHELVES.s3),        // the high shelf
  deck(2933, -184, -156, -286, -258, SHELVES.crown, 1)   // the crown: one flies to the Hearth from here
];

// ---------------------------------------------------------------- anchors and warm air
const spot = (x, z, y, fx = 0, fz = -1) => ({ x, z, y: y ?? land(x, z), fx, fz });
export const SPOTS = {
  entry: spot(-90, -217, undefined, -1, 0),
  hall: spot(-122, -222, undefined, -1, 0),
  riddle: spot(-130, -205, undefined, -1, 0),
  ember: spot(-152, -201, undefined, -1, 0),
  thicket: spot(-170, -186, undefined, 0, -1),
  glade: spot(-168, -226, undefined, -1, 0),
  door: spot(-166, -232, undefined, -1, 0),
  elder: spot(-152, -262, undefined, -1, 0),
  well: spot(-124, -258, undefined, 0, -1),
  crown: spot(-162, -262, SHELVES.crown, 1, 0)
};
