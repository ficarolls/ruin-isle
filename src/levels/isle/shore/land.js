// The wreck coast's land in the rules: the beach under the Hearth, the shallows and the wreck field with their sand
// bars, the gut that never dries, the Crown Rock with its ledge and bowl, the reef with the Dawn's hole, the mast's
// isle, the trench where Mother Tide holds the sea. Heights over the sea's middle level (0); under the water it is the
// sea floor, a real support: whether the water over it is deep is the tide's (tide.js, `deep` in index.js).
// Plane x/z, y up, metres; north is -z. Plain blocks for now (plan.md section 1): the picture's big forms trace these.
import { land as hearthLand } from '../hearth/land.js';

export const BOUNDS = { x0: -240, x1: 240, z0: -460, z1: -334 };

// Places of the plan, metres.
export const TOWER = { x: 28, z: -350, rock: 3, r: 8, deck: 6.5 };                   // the bell tower on its rock
export const BEACH = { z0: -356, z1: -334, top: 1.2, low: -.4 };
export const GUT = { z0: -418, z1: -400, x0: -150, x1: 150, y: -18 };
export const LEDGE = { x0: 40, x1: 58, z0: -424, z1: -418, y: 3.5 };                 // the Crown ledge: the fight's door
export const CROWN = { x0: 38, x1: 58, z0: -432, z1: -424, y: 26 };                  // the Crown Rock and its bowl
export const TRENCH = { x0: 34, x1: 62, z0: -458, z1: -432, y: -9 };                 // where the walls stand
export const HOLE = { x: -34, z: -440, r: 8, inner: 6, rim: -6, y: -11 };           // the Dawn's hole
export const MAST = { x: -96, z: -450, nest: 8, half: 2.5 };                          // the isle on one mast
export const REEF = { z0: -458, z1: -418, y: -5 };
/** The sunken hall at the reef's west end: a ruined stone room 3 m below the reef, its walls to -1, a door on its east. */
export const HALL = { x0: -150, x1: -130, z0: -440, z1: -424, floor: -8, wall: -1, thick: 1.5, door: { z0: -434, z1: -430 } };
/** The shell that remembers a voice, on the reef. */
export const SHELL = { x: -70, z: -428, r: .7 };
export const FLOATER = { long: 26, beam: 3.2 };
/** The wrecks lying on the sand with their decks (fixed platforms, index.js), and Mirel's ship on its side. */
export const WRECKS = {
  kettle: { x: 34, z: -386, top: 3, half: [6, 2.5] },
  gull: { x: -82, z: -398, top: 3, half: [6, 2.5] },
  barrow: { x: 96, z: -376, top: 3, half: [6, 2.5] }
};
export const HULL = { x0: 122, x1: 134, z0: -390, z1: -382, top: 7 };
/**
 * The ways up of wreckage: slopes of the land itself (a stair of platforms caught foes' bodies on its steps): from the
 * sand west of each wreck up to its deck, up Mirel's hull from the bar, from the Hearth's rim to the tower's deck.
 */
export const RAMPS = [
  // The Kettle's and the Barrow's from the shallows on their south (their west is where the bars run); the Gull's on
  // its west, away from its bar. Along z a ramp rises toward the north (-z).
  { x0: WRECKS.kettle.x - 3.2, x1: WRECKS.kettle.x - .8, z0: WRECKS.kettle.z + WRECKS.kettle.half[1], z1: WRECKS.kettle.z + WRECKS.kettle.half[1] + 7.5, from: -.5, to: WRECKS.kettle.top, along: 'z' },
  { x0: WRECKS.barrow.x - 1.2, x1: WRECKS.barrow.x + 1.2, z0: WRECKS.barrow.z + WRECKS.barrow.half[1], z1: WRECKS.barrow.z + WRECKS.barrow.half[1] + 7.5, from: -.5, to: WRECKS.barrow.top, along: 'z' },
  { x0: WRECKS.gull.x - WRECKS.gull.half[0] - 7.5, x1: WRECKS.gull.x - WRECKS.gull.half[0], z0: WRECKS.gull.z - 1.2, z1: WRECKS.gull.z + 1.2, from: -.5, to: WRECKS.gull.top },
  { x0: HULL.x0 - 15, x1: HULL.x0, z0: -387.2, z1: -384.8, from: -.5, to: HULL.top },
  // The tower's faces the road: from the Hearth's rim (where the road ends) straight north onto its deck, a causeway
  // over the beach; the first thing one sees of the tower is its way up.
  { x0: TOWER.x - 4.5, x1: TOWER.x - 1, z0: TOWER.z - 1, z1: -336, from: 3.9, to: TOWER.deck, along: 'z' }
];
/** The height of a way up at (x, z), or null off it: it rises along x from `from` to `to`. */
export function rampAt(x, z) {
  const r = RAMPS.find(q => x >= q.x0 && x <= q.x1 && z >= q.z0 && z <= q.z1);
  if (!r) return null;
  const share = r.along === 'z' ? (r.z1 - z) / (r.z1 - r.z0) : (x - r.x0) / (r.x1 - r.x0);
  return r.from + (r.to - r.from) * share;
}
/**
 * The floater, before and after (the driver, after two blind players: the ship lies down where the old bridge stood,
 * on the straight line from the tower to the hole): moored on the field before the flood, in view of the bells; across
 * the gut between the old stumps after it, its bow on the old bridge's north landing. `top`: its walk's height lying
 * there (it floats higher when the water lifts it: index.js floaterPose).
 */
export const FLOATER_AT = {
  bar: { x: -15, z: -385, yaw: -Math.PI / 2, top: .4 },
  gut: { x: -12, z: -408.5, yaw: -Math.PI / 2, top: .6 }
};
/** The old bridge's north landing: a flat of rubble on the reef where the floater's bow ramp comes down. */
export const LANDING = { x0: -16.5, x1: -7.5, z0: -429, z1: -419, y: -2.6, slope: 7 };

const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const inBox = (b, x, z) => x >= b.x0 && x <= b.x1 && z >= b.z0 && z <= b.z1;
// A gentle swell of the sea floor: the same everywhere a test or the picture reads it.
const swell = (x, z) => Math.sin(x * .11) * Math.cos(z * .13) * .3 + Math.sin(x * .031 + z * .027) * .2;

/** The runnel along the way, two legs: the tower's foot to the floater's ramp; the landing to the hole. */
export const RUNNEL = [
  // Out from the tower's foot on the straight line to the hole, to where the floater's ramp comes down.
  [[25, -358], [8, -372], [-12, -386]],
  [[-12, -436], [-23, -439]]
];
const nearLine = (lines, x, z) => {
  let best = Infinity;
  for (const line of lines) for (let k = 0; k < line.length - 1; k++) {
    const [ax, az] = line[k], [bx, bz] = line[k + 1], dx = bx - ax, dz = bz - az;
    const t = Math.min(1, Math.max(0, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)));
    best = Math.min(best, Math.hypot(x - ax - dx * t, z - az - dz * t));
  }
  return best;
};
/**
 * What the sea carved out of its floor: the runnel (28 cm deep, its banks soft), and the long thin hollows between
 * the ripples, joined and broken, many small and a few large, where water stands at low tide (the picture's pools).
 * `bar`: how much of a sand bar lies here (its walk stays shallow).
 */
function carve(x, z, bar = 0) {
  const dip = .28 * (1 - smooth(.8, 2, nearLine(RUNNEL, x, z)));
  const a = x * .82 + z * .57, b = -x * .57 + z * .82;
  const trough = Math.max(0, Math.sin(a * .6 + Math.sin(b * .05) * 2.5 + Math.sin(b * .13 + x * .02)));
  const broken = smooth(.3, .62, .5 + .5 * Math.sin(b * .045 + a * .02) * Math.cos(b * .017 - a * .031));
  const size = .5 + .5 * Math.sin(x * .013 + z * .021);
  const hollow = (.08 + .16 * size * size) * trough ** 6 * broken * (1 - .8 * bar);
  return Math.max(dip, hollow);
}

/** At the old bridge's stumps the lip is a low broken kerb (35 cm, a step one takes only on purpose, with a jump). */
// (The kerb is out: it made a player jump into the gut; the picture lays a low broken edge there.)
const stumpKerb = () => 0;
/** The landing over the reef's height: flat, then falling to the reef northward over `slope` metres. */
function landing(x, z, base) {
  if (x < LANDING.x0 - 2 || x > LANDING.x1 + 2 || z > LANDING.z1 || z < LANDING.z0 - LANDING.slope) return base;
  const across = smooth(LANDING.x0 - 2, LANDING.x0, x) * (1 - smooth(LANDING.x1, LANDING.x1 + 2, x));
  const along = z >= LANDING.z0 ? 1 : 1 - (LANDING.z0 - z) / LANDING.slope;
  return Math.max(base, base + (LANDING.y - base) * across * Math.max(0, along));
}

/** The gut's far lip west of the ledge: a broken ridge of rock 2 m over the reef, so its wall shows from the tower. */
function gutLip(x, z) {
  const along = smooth(-64, -56, x) * (1 - smooth(18, 25, x)), across = smooth(-423, -419.6, z);
  const broken = .7 + .3 * Math.sin(x * .9) * Math.sin(x * .37 + 1) + .2 * Math.sin(x * 2.3);
  return 2.2 * along * across * broken;
}

/** The sand bars of the wreck field: walkable at the middle level (-.5), 4 m wide, from the shallows to the gut's lip. */
export const BARS = [
  [[-10, -378], [10, -386], [22, -386]],                      // to the Kettle's stair
  [[14, -386], [24, -394], [40, -398]],                       // past the Kettle's bow to the gut's lip
  [[41, -398], [41, -384]],                                   // under the floater's stern: its ramp stands on it
  [[-40, -378], [-62, -392], [-82, -398]],                    // to the Gull
  [[60, -378], [80, -376], [96, -376]],                       // to the Barrow
  [[96, -374], [104, -386], [114, -386]]                      // on to the stair up Mirel's hull
];
const BAR = { half: 2, y: -.5 };
function nearBar(x, z) {
  let best = Infinity;
  for (const line of BARS) for (let k = 0; k < line.length - 1; k++) {
    const [ax, az] = line[k], [bx, bz] = line[k + 1], dx = bx - ax, dz = bz - az;
    const t = Math.min(1, Math.max(0, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)));
    best = Math.min(best, Math.hypot(x - ax - dx * t, z - az - dz * t));
  }
  return best;
}

/** The headlands west and east: cliffs from the sea floor to their tops. */
// The bay's sides are plainly walls: cliffs 16 m high, no ledge on them that looks like a way (the first blind player
// walked a 6 m shelf at the east end to nothing).
const CLIFF = 16;
const headland = (x, z) => x < -150 || x > 150 || x > TRENCH.x1 && z < GUT.z0 ? CLIFF : null;

/** The Dawn's hole: the pit and its spiral ramp, one turn from the rim down to its floor. */
function hole(x, z) {
  const dx = x - HOLE.x, dz = z - HOLE.z, r = Math.hypot(dx, dz);
  if (r > HOLE.r) return null;
  if (r < HOLE.inner) return HOLE.y;
  // On the ramp: from the rim (angle 0, due east) round clockwise from above, down 5 m in one turn.
  let a = Math.atan2(dz, dx);
  if (a < 0) a += 2 * Math.PI;
  return HOLE.rim + (HOLE.y - HOLE.rim) * (a / (2 * Math.PI));
}

/** The ramp from the ledge down to the trench round the rock's east side, and the stair from it west to the reef. */
function ramps(x, z) {
  // A level turn at the east end: otherwise a step off the ledge drops him behind its lip and he cannot walk back.
  if (x > LEDGE.x1 && x <= TRENCH.x1 && z < LEDGE.z1 && z >= TRENCH.z1) {
    const start = LEDGE.z1 - 3.5;
    return LEDGE.y + (TRENCH.y - LEDGE.y) * Math.max(0, start - z) / (start - TRENCH.z1);
  }
  // West: from the ledge's west end down to the reef.
  if (z >= -424 && z <= -418 && x < LEDGE.x0 && x >= 30) return LEDGE.y + (REEF.y - LEDGE.y) * (LEDGE.x0 - x) / (LEDGE.x0 - 30);
  return null;
}

/** The rigging of the mast: a stair of rope from the reef floor up to the nest, 2 m wide, on its south side. */
function rigging(x, z) {
  if (Math.abs(x - MAST.x) > 1 || z < MAST.z + MAST.half || z > MAST.z + 18) return null;
  const share = (MAST.z + 18 - z) / (18 - MAST.half);
  return REEF.y + (MAST.nest - REEF.y) * share;
}

/**
 * The land as it is drawn and as it is walked, from ONE grid (the driver: rules and picture from one list; the forest's
 * GRID): the heights at the grid's corners (`rawLand`), between them the triangle the point lies in, split as the mesh
 * is: 2 m cells, half a metre where edges must stay sharp (the tower's rock, the ledge, its ramps and the Crown, the
 * Dawn's hole, the mast's rigging). The shore's picture builds its floor on GRID, so the drawn floor and this are one;
 * the water over it, at every level, is tide.js.
 */
// Each fine box is widened out to the 2 m cells it touches: a box edge between two coarse corners (x 29, z -384.5) left
// a strip that neither drew, and the sea showed through it as a pale band with a ruler's corner (the driver's frame).
const onCells = F => ({ ...F, x0: Math.floor(F.x0 / 2) * 2, x1: Math.ceil(F.x1 / 2) * 2, z0: Math.floor(F.z0 / 2) * 2, z1: Math.ceil(F.z1 / 2) * 2 });
export const GRID = { step: 2, fine: [
  { x0: 16, x1: 40, z0: -362, z1: -338, step: .5 },        // the tower's rock
  { x0: 26, x1: 64, z0: -436, z1: -414, step: .5 },        // the ledge, its stair and ramp, the Crown's foot
  { x0: -44, x1: -24, z0: -450, z1: -430, step: .5 },      // the Dawn's hole and its spiral
  { x0: -80, x1: -60, z0: -438, z1: -418, step: .5 },     // the shell's tidal moat
  { x0: -100, x1: -92, z0: -454, z1: -430, step: .5 },     // the mast's nest and rigging
  { x0: -152, x1: -128, z0: -442, z1: -422, step: .5 },    // the sunken hall's walls and door
  // The ways up of wreckage, so their sides stay sharp.
  ...[[29, 35, -384.5, -375], [-96.5, -86.5, -400, -396], [93.5, 98.5, -374.5, -365], [106, 123, -388, -384]].map(([x0, x1, z0, z1]) => ({ x0, x1, z0, z1, step: .5 })),
  // The runnel the sea leaves along the way (RUNNEL): from the tower's foot to the floater's ramp, and from the
  // ledge's west foot over the reef to the hole; fine, so its banks are drawn by the ground.
  ...[[10, 29, -403, -362], [29, 44, -403, -384.5], [-16, 10, -392, -362], [2, 26, -430, -415], [-24, 2, -442, -424]].map(([x0, x1, z0, z1]) => ({ x0, x1, z0, z1, step: .5 })),
  // The gut's lips where they are seen from the tower: sharp, so it reads as a chasm and not a step.
  ...[[-40, 10, -403, -397], [44, 60, -403, -397], [-40, 2, -424, -415]].map(([x0, x1, z0, z1]) => ({ x0, x1, z0, z1, step: .5 }))
].map(onCells) };
const corners = new Map();
const corner = (x, z) => {
  const k = Math.round((x - BOUNDS.x0) * 2) * 8192 + Math.round((z - BOUNDS.z0) * 2);
  let h = corners.get(k);
  if (h === undefined) { h = rawLand(x, z); corners.set(k, h); }
  return h;
};
const triangle = (h00, h10, h01, h11, fu, fv) => [h00, h10, h01, h11].includes(null) ? null
  : fu + fv <= 1 ? h00 + (h10 - h00) * fu + (h01 - h00) * fv : h11 + (h01 - h11) * (1 - fu) + (h10 - h11) * (1 - fv);
function coarseLand(x, z) {
  const S = GRID.step, u = (x - BOUNDS.x0) / S, v = (z - BOUNDS.z0) / S, i = Math.floor(u), j = Math.floor(v);
  const at = (a, b) => corner(BOUNDS.x0 + a * S, BOUNDS.z0 + b * S);
  return triangle(at(i, j), at(i + 1, j), at(i, j + 1), at(i + 1, j + 1), u - i, v - j);
}
/**
 * Round the Dawn's hole the grid is a ring, not squares: its vertices stand on circles (rings every `dr` metres,
 * `seg` to a turn), so its rim is a circle and not a saw. Walked and drawn alike: each ring cell is two triangles,
 * (r, a), (r + dr, a), (r, a + da) and (r + dr, a + da), (r, a + da), (r + dr, a), and the height inside one is
 * the plane through its three corners. The square cells whose middle lies within `skip` are not drawn: the ring
 * covers them.
 */
export const RING = { x: HOLE.x, z: HOLE.z, r: 10, dr: .5, seg: 96, skip: 9.25 };
const ringCorners = new Map();
export function ringCorner(ri, si) {
  const seg = RING.seg, k = ri * 1024 + ((si % seg) + seg) % seg;
  let c = ringCorners.get(k);
  if (!c) {
    // A ring on the hole's edge or its floor's edge takes the side outside it, whatever the rounding says.
    const on = ri * RING.dr, r = on === HOLE.r || on === HOLE.inner ? on + 1e-4 : on;
    const a = (si / seg) * 2 * Math.PI, x = RING.x + r * Math.cos(a), z = RING.z + r * Math.sin(a);
    // The spiral's seam (angle 0) belongs to its top: the corner just short of a full turn takes its bottom.
    c = { x, z, y: si === seg ? hole(RING.x + r * Math.cos(a - 1e-6), RING.z + r * Math.sin(a - 1e-6)) ?? rawLand(x, z) : rawLand(x, z) };
    if (si !== seg) ringCorners.set(k, c);
  }
  return c;
}
function ringLand(x, z) {
  const dx = x - RING.x, dz = z - RING.z, r = Math.hypot(dx, dz);
  if (r >= RING.r) return undefined;
  let a = Math.atan2(dz, dx);
  if (a < 0) a += 2 * Math.PI;
  const ri = Math.min(Math.floor(r / RING.dr), RING.r / RING.dr - 1), si = Math.min(Math.floor(a / (2 * Math.PI) * RING.seg), RING.seg - 1);
  const p00 = ringCorner(ri, si), p10 = ringCorner(ri + 1, si), p01 = ringCorner(ri, si + 1), p11 = ringCorner(ri + 1, si + 1);
  const plane = (A, B, C) => {
    const d = (B.x - A.x) * (C.z - A.z) - (C.x - A.x) * (B.z - A.z);
    if (Math.abs(d) < 1e-9) return null;
    const u = ((x - A.x) * (C.z - A.z) - (C.x - A.x) * (z - A.z)) / d, v = ((B.x - A.x) * (z - A.z) - (x - A.x) * (B.z - A.z)) / d;
    return { u, v, y: A.y + (B.y - A.y) * u + (C.y - A.y) * v };
  };
  const t1 = plane(p00, p10, p01), t2 = plane(p11, p01, p10);
  // The point is in the first triangle when its own share of the far corner is not negative, else in the second.
  if (t1 && t1.u >= -1e-7 && t1.v >= -1e-7 && t1.u + t1.v <= 1 + 1e-7) return t1.y;
  return t2 ? t2.y : t1.y;
}

/** The fine box (GRID.fine) a point lies in, or null. */
export const fineAt = (x, z) => GRID.fine.find(F => x >= F.x0 && x <= F.x1 && z >= F.z0 && z <= F.z1) ?? null;

/** The height of the shore's land at (x, z), as drawn: every point of its box has one (the sea floor under the sea). */
export function land(x, z) {
  if (!inBox(BOUNDS, x, z)) return null;
  const R = ringLand(x, z);
  if (R !== undefined) return R;
  const F = fineAt(x, z);
  if (!F) return coarseLand(x, z);
  // A fine box's edge takes the coarse surface, so the two meet without a crack (as the mesh does).
  const n = Math.round((F.x1 - F.x0) / F.step), m = Math.round((F.z1 - F.z0) / F.step);
  const at = (a, b) => { const cx = F.x0 + a * F.step, cz = F.z0 + b * F.step; return a === 0 || b === 0 || a === n || b === m ? coarseLand(cx, cz) : corner(cx, cz); };
  const u = (x - F.x0) / F.step, v = (z - F.z0) / F.step, i = Math.min(Math.floor(u), n - 1), j = Math.min(Math.floor(v), m - 1);
  return triangle(at(i, j), at(i + 1, j), at(i, j + 1), at(i + 1, j + 1), u - i, v - j);
}

/** The land's own height at a point: what the grid's corners take. */
export function rawLand(x, z) {
  const f = floorAt(x, z);
  return f ? f.y - f.carve : landAbove(x, z);
}
/** Where standing water lies at low tide (the picture's pools and runnel): the floor's level before the sea carved
 * it, a little under; null off the sea floor. */
export function pondAt(x, z) {
  const f = floorAt(x, z);
  return f ? f.y - .045 : null;
}
/** The sea floor's own height and what was carved out of it there, or null where something else stands. */
function floorAt(x, z) {
  if (!inBox(BOUNDS, x, z) || landAbove(x, z) !== undefined) return null;
  if (z > -378) return { y: -.5 + swell(x, z), carve: carve(x, z, 1) };
  if (z > GUT.z1) {
    // The wreck field: two metres down, its sand bars rising out of it in slopes one walks, the shallows' edge too.
    const field = -2.2 + swell(x, z) * 2, bar = 1 - smooth(BAR.half, BAR.half + 5, nearBar(x, z)), edge = smooth(-386, -378, z);
    const share = Math.max(bar, edge);
    return { y: field + (BAR.y - field) * share + stumpKerb(x, z), carve: carve(x, z, share) };
  }
  if (z >= GUT.z0 && x >= GUT.x0 && x <= GUT.x1) return null;
  if (z >= REEF.z0) return { y: landing(x, z, REEF.y + swell(x, z) + gutLip(x, z)), carve: carve(x, z) };
  return null;
}
/** Everything that is not the carved sea floor; undefined where the sea floor lies. */
function landAbove(x, z) {
  if (!inBox(BOUNDS, x, z)) return null;
  const head = headland(x, z);
  if (head !== null) return head;
  const up = rampAt(x, z);
  if (up !== null) return up;
  if (inBox(CROWN, x, z)) return CROWN.y;
  if (inBox(LEDGE, x, z)) return LEDGE.y;
  const ramp = ramps(x, z);
  if (ramp !== null) return ramp;
  if (inBox(TRENCH, x, z)) return TRENCH.y;
  // The tower's rock: flat on top, its flanks a slope one walks up from the beach all round.
  const fromTower = Math.hypot(x - TOWER.x, z - TOWER.z);
  if (fromTower <= 3) return TOWER.rock;
  if (fromTower <= TOWER.r) return TOWER.rock - (fromTower - 3) * (TOWER.rock - .2) / (TOWER.r - 3);
  if (Math.abs(x - MAST.x) <= MAST.half && Math.abs(z - MAST.z) <= MAST.half) return MAST.nest;
  const shell = Math.hypot(x - SHELL.x, z - SHELL.z);
  if (shell > 2 && shell < 8) return GUT.y;
  const rope = rigging(x, z);
  if (rope !== null) return rope;
  if (inBox(HALL, x, z)) {
    // Inside its walls the floor; the walls round it, open on the east at the door (a ramp down from the reef).
    const inner = x > HALL.x0 + HALL.thick && x < HALL.x1 - HALL.thick && z > HALL.z0 + HALL.thick && z < HALL.z1 - HALL.thick;
    if (x >= HALL.x1 - 4 && z > HALL.door.z0 && z < HALL.door.z1) return REEF.y + (HALL.floor - REEF.y) * (HALL.x1 - x) / 4;
    if (inner) return HALL.floor;
    return HALL.wall;
  }
  const pit = hole(x, z);
  if (pit !== null && z <= REEF.z1) return pit;
  if (z > BEACH.z0) {
    // The beach: from the body's own height at the seam down to the water's edge.
    const top = BEACH.top + (BEACH.low - BEACH.top) * smooth(-340, BEACH.z0, z);
    // At the seam it meets the Hearth's own ground where there is any (else the beach goes on under the sea's edge).
    // At the seam it meets the Hearth's own ground where the Hearth has land at its edge (its rim, x 14..62 and west
    // of -54), falling to the beach over 12 m; where the Hearth's edge is sea the beach goes on to the water.
    const rim = Math.abs(x) <= 72 ? hearthLand(x, BOUNDS.z1 + .05) : null;
    if (rim !== null && z > -346) return top + (rim - top) * smooth(-346, BOUNDS.z1, z);
    return top;
  }
  if (z > GUT.z1) return undefined;
  if (z >= GUT.z0 && x >= GUT.x0 && x <= GUT.x1) return GUT.y;
  if (z >= REEF.z0) return undefined;
  return REEF.y - (REEF.z0 - z) * .2;
}

/** The lab's and the bots' named places, and the anchors (fixed ground at most 20 s apart). */
export const SPOTS = {
  seam: { x: -4, z: -340, y: land(-4, -340), fx: 0, fz: -1 },
  beach: { x: 20, z: -344, y: land(20, -344), fx: 0, fz: -1 },
  tower: { x: TOWER.x, z: TOWER.z + 2.5, y: TOWER.rock, fx: 0, fz: -1 },
  ledge: { x: 46, z: -421, y: LEDGE.y, fx: 0, fz: -1 },
  nest: { x: MAST.x, z: MAST.z, y: MAST.nest, fx: 1, fz: 1 },
  bowl: { x: (CROWN.x0 + CROWN.x1) / 2, z: (CROWN.z0 + CROWN.z1) / 2, y: CROWN.y, fx: 0, fz: 1 },
  hole: { x: HOLE.x, z: HOLE.z, y: HOLE.y, fx: 0, fz: -1 },
  trench: { x: 48, z: -440, y: TRENCH.y, fx: 0, fz: -1 }
};
