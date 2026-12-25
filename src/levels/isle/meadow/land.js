// The meadow as the first part of the isle, on the coordinates of the old meadow (old.js): the same grass, path,
// ruin and secrets, with real edges instead of walls. Around it the new land: the crag of 46 m west of the court with
// the goat's path wound up it and the fire bowl on top, the waterfall off its south face into a pool, and the gorge
// north of the court that leads to the Hearth. Plane x/z, y up, 1 unit is about 1 m; north is -z.

import { box, circle, clamp, fbm, mix, noise, smoothstep } from '../../../geometry.js';
import { STEP_UP } from '../../../space.js';
import * as old from './old.js';
import { BOWL, CRAG, HIGH, LEDGE_WEST, STACKS, crag, nearCrag, parapet, rampGap } from './crag.js';

export const { SEA, FLOOR, COURT, PLACES, PATH, STONES, TOWER, TOWER_WAY, SECRET_CHESTS, pathDistance } = old;

/** The box this part owns (make.js): from the shore in the south to the Hearth's passage in the north. */
// West to -140: room for the rock of the isle-crag lane, wider and lower into the sea west and south-west.
/** Crag floors lower than this are drawn by the land's mesh, higher ones (stack tops, ramps) by the crag's. */
export const CRAG_FLOOR = 3;
export const BOUNDS = { x0: -140, x1: 66, z0: -158, z1: 160 };
/** Where the Hearth's part begins, north of the ridge's end. */
const HEARTH_EDGE = -156;

// ---------------------------------------------------------------- the crag (crag.js), its ledge
export { BOWL, CLEFT, CRAG, FALL, GOAT_PATH, GROTTO, POOL, RAMPS, RESTS, STACKS, cragSteep, nearCrag, shelves } from './crag.js';
// The ledge from the court's west wall to the crag's low stack, at the court's floor.
// From the rock (crag.js LEDGE_WEST) to the court's breach.
export const LEDGE = { x0: LEDGE_WEST, x1: -12.6, z0: -24.4, z1: -21.6 };

// ---------------------------------------------------------------- the gorge
// North of the court's far gate a ridge of rock runs 100 m to the Hearth; the gorge cuts through it. Its floor climbs
// to a lip, then a gap of 6 m (the spear's lunge crosses it) and later a chasm of 12 m to the sea (only a cloak
// crosses it, from the higher near rim): before the first fire the way north is shut by the land alone.
export const RIDGE = { x0: -24, x1: 24, z0: -158, z1: -46, top: 26 };
export const GORGE = { gap: { z0: -76, z1: -70 }, chasm: { z0: -110, z1: -98 } };
/** Where the gorge's floor runs, its middle by z. */
export const gorgeX = z => 5.5 * Math.sin((z + 50) * .045);
// Blocks fallen into the chasm along the gorge's floor, each a step higher toward the meadow: the way back for one who
// crossed early to the far side (a jump and an air dash carry over it), climbed with a jump at each.
export const CHASM_STEPS = [[-108.8, 3.8], [-105.6, 4.6], [-102.4, 5.4], [-99.2, 6.2]].map(([z, y]) => ({ x: gorgeX(z) + .8, z, y, r: 1.5 }));
function gorgeFloor(z) {
  if (z > -50) return FLOOR;
  if (z > GORGE.gap.z1) return mix(FLOOR, 4, smoothstep(-50, -68, z));
  if (z >= GORGE.gap.z0) return null;
  if (z > GORGE.chasm.z1) return mix(4, 6.8, smoothstep(-78, -96, z));
  if (z >= GORGE.chasm.z0) return null;
  return mix(3.2, 2, smoothstep(-112, -150, z));
}
/**
 * Whether (x, z) is in the gap or the chasm. On the gorge's floor each is exactly as wide as GORGE says (the spear's
 * lunge, the cloak); off the floor its rims break back crookedly, 1 to 5 m wider, as rock that fell away: never narrower.
 */
export function inCut(x, z, side = Math.abs(x - gorgeX(z))) {
  const off = smoothstep(4, 8, side);
  const back = (k, most) => off * (1 + (most - 1) * noise(x * .13 + k, k * 1.7));
  const { gap, chasm } = GORGE;
  return z <= gap.z1 + back(1, 3.2) && z >= gap.z0 - back(2, 3.2) || z <= chasm.z1 + back(3, 5) && z >= chasm.z0 - back(4, 5);
}
/** For the picture: how deep into a cut (x, z) lies from its nearer rim, in metres, and that rim's z; null outside. */
function cutRim(x, z) {
  const side = Math.abs(x - gorgeX(z)), off = smoothstep(4, 8, side);
  const back = (k, most) => off * (1 + (most - 1) * noise(x * .13 + k, k * 1.7));
  for (const [cut, a, b, most] of [[GORGE.gap, 1, 2, 3.2], [GORGE.chasm, 3, 4, 5]]) {
    const hi = cut.z1 + back(a, most), lo = cut.z0 - back(b, most);
    if (z <= hi && z >= lo) return hi - z < z - lo ? { depth: hi - z, rim: hi + .05 } : { depth: z - lo, rim: lo - .05 };
  }
  return null;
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
  // Its rim rounds off a little before the cliff: a shoulder of a metre, then the fall.
  const out = Math.max(0, edge), fall = out * 1.1 + Math.max(0, out - 1.1) * 2.6;
  const top = Math.max(rise, (floor ?? 0) + 3) - fall - 2 * smoothstep(-140, -158, z);
  // The gap and the chasm cut across the whole ridge: no way round them along its top; only the fallen blocks stand in it.
  if (inCut(x, z, side)) {
    for (const step of CHASM_STEPS) if (Math.hypot(x - step.x, z - step.z) < step.r) return step.y;
    return null;
  }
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
// The wall's great blocks, fallen on the ledge before the breach: they shut the way up until the Watcher, awake and
// knowing the hero, sweeps them into the sea from the court (`SWEEP`). Higher than any jump (tuning: apex 1.25 m).
export const HEAP = { x0: -17.6, x1: -14.6, z0: -25, z1: -21, high: FLOOR + 2.8 };
export const SWEEP = { x: -12.6, z: -23 };
// Where he steps after the sweep, out of the breach and its way: by the court's wall, south of it.
export const ASIDE = { x: -9, z: -28.6, fx: -.6, fz: .8 };
function court(x, z, drawn = false) {
  // The way in from the front gate to the court's gateway stops .4 m short of its drawn walls (it ran to their face:
  // there the hero stood 10 cm from the stone and the eye had no room but inside it).
  const inside = Math.min(
    box(x, z, -4.2, 4.2, -10.6, 1.4), box(x, z, -3.2, 3.2, -13, -9), circle(x, z, COURT.x, COURT.z, COURT.r),
    box(x, z, -2.5, 2.5, -41, -34), circle(x, z, 0, -44, 7), box(x, z, -3.5, 3.5, -52, -44)
  );
  if (inside < 0) return FLOOR;
  if (box(x, z, BREACH.x0, BREACH.x1, BREACH.z0, BREACH.z1) < 0) return FLOOR;
  if (box(x, z, LEDGE.x0, LEDGE.x1, LEDGE.z0, LEDGE.z1) < 0) return FLOOR;
  // North of the far circle the gorge begins: the ridge gives the land there.
  if (z < -50) return null;
  // A ring of wall round it; past the wall the ruin stands on a sheer cliff over the sea.
  // Drawn, the ring is the ruin's floor: the ruin's own stones stand on it as its wall.
  if (inside < 2.2) return drawn ? FLOOR : WALL_TOP;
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
  let y = (z < OLD_SOUTH ? court(x, z, true) : meadowLand(x, z)) ?? old.height(x, z);
  // The crag draws its stacks and ramps itself (stages/isle/meadow/full/crag.js): the land under them is the sea's floor.
  // Its low floors (the grotto, the pool's rim, the ledge's end) are the land's own mesh, at their height.
  if (nearCrag(x, z)) {
    const c = crag(x, z, false);
    if (c !== null && c < CRAG_FLOOR && c > y) y = c;
    // Round the rock's foot the old meadow's low shore is water now: deep, so the sea shows no shelf of foam there.
    else if (c === null && y < 1) y = Math.min(y, -2.4);
  }
  if (z < -40) {
    const r = ridge(x, z);
    if (r !== null && r > y) y = r;
    if (r === null && x > RIDGE.x0 - 14 && x < RIDGE.x1 + 14 && z < -60 && z > -150) {
      // A cut's wall leans into it over a few metres as it falls, so its crooked rim reads as broken rock, not steps.
      const cut = cutRim(x, z), top = cut && ridge(x, cut.rim);
      return top == null ? -8 : -8 + (top + 8) * (1 - smoothstep(0, 2.6, cut.depth));
    }
  }
  return y;
}

/** How far the nearest trodden way is: the old path, the goat's path up the crag, the gorge's floor. */
export function trail(x, z) {
  let best = pathDistance(x, z);
  if (z < -44 && z > -158) best = Math.min(best, Math.abs(x - gorgeX(z)) - 1.4);
  best = Math.min(best, rampGap(x, z) + .15);
  return Math.max(0, best);
}

/** Deeper than this the sea is water to fall into, not ground to wade. */
export const WADE = -.3;

/** The meadow's land at (x, z): its height, or null over deep water. The highest of its pieces counts. */
export function land(x, z) {
  // Past z -156 the Hearth's part begins (hearth/land.js BOX): its drawn ground is the floor there, not the ridge's end
  // (which stood 1.5 m over it in the rules and in the meadow's plain picture).
  if (z < HEARTH_EDGE) return null;
  let y = meadowLand(x, z);
  if (nearCrag(x, z)) {
    const c = crag(x, z);
    if (c !== null && (y === null || c > y)) y = c;
    else if (c === null && y !== null && y < 1) y = null;
  }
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
const TALL = { boulder: 2.6, menhir: 3.4, tree: 7, pillar: 6, source: 2.4, mirrorA: 2.2, mirrorB: 2.2, chest: 1.2 };
export const EDGES = [
  // The court's pillars are things of the Watcher's fight now (toys.js): not walls of the land.
  ...old.COLLIDERS.filter(c => c.name !== 'pillar').map(c => ({ ...c, low: (c.box ? FLOOR : meadowLand(c.x, c.z) ?? FLOOR) - 1, high: (c.box ? FLOOR + 4 : (meadowLand(c.x, c.z) ?? FLOOR) + (TALL[c.name] ?? 3)) })),
  // The breach in the court's west wall: shut until the Watcher throws the wall down.
  wallBox(BREACH.x0, BREACH.x1, BREACH.z0, BREACH.z1, { gate: 'breach', low: FLOOR - 1, high: WALL_TOP, name: 'breach' }),
  // Its heap on the ledge: open (no heap) until the wall falls, shut until the Watcher sweeps it away.
  wallBox(HEAP.x0, HEAP.x1, HEAP.z0, HEAP.z1, { gate: 'heap', low: FLOOR - 1, high: HEAP.high, name: 'heap' }),
  // Low stubs of the old ruin's walls that the picture draws (public/ruins.glb) and the old meadow's rules never had:
  // the far gate's two jambs, east of the court's gateway, and two on the meadow north of it. One walked through them
  // (test/drawn-walls.test.js finds such places).
  ...[[-4.8, -3.2, -40, -37.6, 1.8], [3.2, 4.8, -40, -37.6, 1.8], [3.2, 5.4, -12.4, -10.2, 1.4], [-11.4, -9.2, 1.6, 3.9, 1.6], [12.2, 14.9, 1.6, 2.9, 1.9]]
    .map(([x0, x1, z0, z1, tall]) => wallBox(x0, x1, z0, z1, { low: FLOOR - 1, high: FLOOR + tall, name: 'ruin stub' })),
  // The bowl's parapet: each block a solid (the picture lays the same blocks, full/cragdress.js).
  ...parapet().map(p => ({ x: p.x, z: p.z, r: .5, low: BOWL.y - 1, high: BOWL.y + .1 + p.tall, name: 'parapet' }))
];

/** Warm air over the lit bowl: its own foot is the crag's top (it blows only once the fire burns: script.js). */
// The fire's warm air carries a glider up to 18 m over the bowl: high enough to reach the Hearth easily, low enough
// that one who circles in it is not carried out of sight of the land (it went up 40 m, and players circled to 86 m).
export const BOWL_WARM = { x: BOWL.x, z: BOWL.z, r: 5, y0: HIGH.top, top: HIGH.top + 18, rise: 6 };

// ---------------------------------------------------------------- places
export const SPOTS = {
  start: { ...PLACES.start, y: old.ground.height(PLACES.start.x, PLACES.start.z) },
  shore: { ...PLACES.shore },
  court: { ...PLACES.court, y: FLOOR },
  ledge: { x: LEDGE.x0 + .6, z: (LEDGE.z0 + LEDGE.z1) / 2, y: FLOOR, fx: -1, fz: 0 },
  // Behind the bowl on the high top, facing it and the meadow beyond.
  top: { x: BOWL.x - .48 * 2.6, z: BOWL.z - .88 * 2.6, y: HIGH.top, fx: .48, fz: .88 },
  // The rests on the way up the rock: a fall that costs the last heart begins again on the last one passed, not at
  // the foot of the rock.
  ...Object.fromEntries(STACKS.filter(s => s !== HIGH).map(s => [`rest-${s.name}`, { x: s.x, z: s.z, y: s.top, fx: 0, fz: -1 }])),
  gorge: { x: gorgeX(-56), z: -56, y: gorgeFloor(-56), fx: 0, fz: -1 }
};

/** A mark for map pictures: 2 on the goat path, 1 elsewhere on the land a hero may stand. */
export const mark = (x, z) => {
  const y = land(x, z);
  if (y === null) return 0;
  return rampGap(x, z) < .95 ? 2 : 1;
};

export const STEP = STEP_UP;
export { clamp };
