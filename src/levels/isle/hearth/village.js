// The Hearth asleep, as the first flight finds it (four-fires, the end of the meadow's release): a round square of
// old paving round a cold fire place, houses with shut shutters round it, a bell tower, five grey figures round the
// ashes and a bench by the fire to rest on. No talk, no quests: the Hearth's own lane wakes it. Plane x/z, y up.
// tools/hearth.py builds public/hearth.glb from these numbers: the rules and the picture stand in the same places.
import { GROUND, HEARTH } from './base.js';
import { drawnBody } from '../body.js';

const { x: X, z: Z } = HEARTH;

/** Where a thing stands round the square: `turn` 0 is north (-z), a quarter east, clockwise from above; `dist` metres. */
export const at = (turn, dist) => ({ x: X + Math.cos(turn * Math.PI * 2 - Math.PI / 2) * dist, z: Z + Math.sin(turn * Math.PI * 2 - Math.PI / 2) * dist });
/** The yaw (as the colliders read it: the front along cos/−sin of it) of a thing at (x, z) turned to the fire. */
export const toFire = (x, z) => Math.atan2(-(x - X), -(z - Z));
/** Higher toward the north: the circle opens like a theatre to him who comes flying from the south. */
export const plinth = turn => 1.5 * (1 + Math.cos(turn * Math.PI * 2)) / 2;

/** The square: paved to `r`, the fire place in the middle (`r` its stone rim), the bench by it facing the fire. */
export const SQUARE = { x: X, z: Z, r: 13.5 };
export const FIRE_PLACE = { x: X, z: Z, r: 2.6, high: GROUND + .55 };
const benchAt = at(.78, 8.4);
export const BENCH = { ...benchAt, w: 2.4, d: .6, yaw: toFire(benchAt.x, benchAt.z) };
/** Three villagers round the ashes. The baked Hearth atlas keeps its original mesh slots. */
// One small family round the fire, faces to it and so to who comes in by the south gap: the warmer on its west side,
// the child north-west of it, the tall one east. The south stays open for the landing and the eye; the guests of the
// other places stand on the same ring between them (FOLK_SPOTS), so at four fires it closes to a circle.
/** The look (fires lit) at which each villager wakes from stone. */
export const WAKES = { warmer: 1, child: 2, heart: 3 };
export const FIGURES = [['warmer', .79, 5.3, 1.82, 0], ['child', .87, 4.7, 1.08, 2], ['heart', .14, 5.4, 1.62, 3]]
  .map(([name, turn, dist, tall, slot]) => {
    const p = at(turn, dist);
    // The body with its arms reaches .62 m out.
    return { name, turn, ...p, yaw: toFire(p.x, p.z), tall, slot, r: .62 };
  });

/**
 * The ten houses round the square, a dense warm nest, each turned to the fire (or a little off it: `skew`), of four
 * kinds: `{ kind, turn, x, z, yaw, w, d, h, eave, plinth, gable }` (w along its front, eave the roof's height at the wall, plinth the stone it
 * stands on; `gable`: its gable end, not its long side, faces the square). The last one stands on a terrace. Gaps: the
 * south for the landing, and the three roads (east at a quarter, west at three quarters, north beside the tower).
 */
// The shed stays below the forest's crown from the fire. Its low eaves clear the landing under the deep overhang.
const KINDS = { cottage: { w: 6, d: 5, h: 3.4, eave: 2.6 }, tall: { w: 5.5, d: 5.5, h: 6.2, eave: 6.2 },
  long: { w: 8, d: 5, h: 3.6, eave: 3.6 }, shed: { w: 4.6, d: 3.6, h: 2.2, eave: 2.56 } };
// Turns found so that the plinths of neighbours stand 1.6 m apart (an alley), the roads 7.5 m, the covered passage 2.4 m,
// the landing's gap 8 m (.local probe solve.mjs); their fronts on a circle of 20 m less half their depth.
const RING = 20;
export const HOUSES = [[.095, 'tall', 0], [.168, 'cottage', -.12, true], [.298, 'long', .08], [.3775, 'cottage', 0, true], [.4455, 'tall', .1],
  [.59, 'long', 0], [.669, 'tall', .1], [.7955, 'shed', 0], [.8745, 'long', .06], [.968, 'cottage', -.1, false, 2.6]]
  .map(([turn, kind, skew, gable = false, terrace = null]) => {
    // A house whose gable faces the square stands with its narrow side to it.
    const k = gable ? { ...KINDS[kind], w: KINDS[kind].d, d: KINDS[kind].w } : KINDS[kind];
    const p = at(turn, RING + (kind === 'long' ? .5 : 0) + k.d / 2 - 2.5);
    return { kind, turn, ...p, yaw: toFire(p.x, p.z) + skew, ...k, plinth: terrace ?? plinth(turn), gable };
  });
/** The order the windows wake in, from the south landing where the first flight arrives. */
export const WAKE = HOUSES.map((h, i) => [i, Math.hypot(h.x - X, h.z - (Z + 16))])
  .sort((a, b) => a[1] - b[1]).map(([i]) => i);
/** The bell tower, a little east of the axis from the landing over the fire, so the temple's outline stays free. */
export const TOWER = { ...at(.031, 23), half: 1.85, h: 15, plinth: plinth(.031) };
/** The well, the low wall with the stone cat, the flags' poles: on the square's paving, off the roads. */
export const WELL = { ...at(.4, 10.6), r: 1.25 };
/** The low wall the stone cat sleeps on (tools/hearth.py draws it 4 x .9 x .6 m, its length across the way to the fire). */
const wallAt = at(.9, 11.6);
export const LOW_WALL = { ...wallAt, yaw: toFire(wallAt.x, wallAt.z) + Math.PI / 2, w: 4, d: .6, h: .9 };
/** The old tree on the square's east side, its crown over the cave road's mouth; the market stall on the west. */
export const TREE = { ...at(.3, 10.8), r: .55, crown: { y0: 3.2, y1: 9, r: 3.6 } };
const stallAt = at(.64, 10.4);
export const STALL = { ...stallAt, yaw: toFire(stallAt.x, stallAt.z), w: 2.8, d: 1.2, h: .95 };
/** The square's floor: paving to r 13.5, then two low steps down (each .22 m) to the ring round the fire (r 9, r 7.8),
 *  where the map of the isle lies in the paving; the fire place in its middle. */
export const PAVING = { y: GROUND + .2, steps: [{ r: 9, y: GROUND - .02 }, { r: 7.8, y: GROUND - .24 }] };
/** Sitting stones round the fire, between the grey people. */
export const SEATS = [.42, .5, .58, .92].map(turn => ({ ...at(turn, 3.5), r: .38, h: .42 }));
/**
 * Where every road out of the Hearth ends: at the smoke of a place not yet woken. Each leaves the square through its
 * gap in the ring of houses (west at about .74, east at .26, north beside the tower), at least 3 m free of stone there.
 */
export const ROADS = [
  { to: 'forest', points: [[X - 12, Z - 1], [X - 26, Z + 1.6], [X - 40, Z - 14], [X - 68, Z - 26]] },
  { to: 'cave', points: [[X + 12, Z - 1], [X + 26, Z + 1.6], [X + 40, Z - 16], [X + 68, Z - 30]] },
  // The shore's road ends on the rim where the shore's beach meets it (isle-shore: at -4 the rim's foot is sea).
  { to: 'shore', points: [[X + 1, Z - 13], [X + 1, Z - 28], [X - 8, Z - 70], [X + 6, Z - 120], [X + 18, Z - 152]] }
];

/**
 * The stone a house stands on (tools/hearth.py lays it from these): its walls and `margin` round them, and before the
 * door steps down to the square at most `steps` metres out. The house's solid holds all of it: the houses are shut in
 * this part (walkable plinths and doors are the Hearth's own lane's, after the author has played).
 */
export const PLINTH = { margin: .4, steps: .9 };

/** Solid things of the village for the rules: src/levels/isle/hearth/solids.js (from shell.js). */

/**
 * For the hunt (isle-hunt): the circle of light that ends it, fixed and apart from how far the fire's light reaches,
 * and the four ways into the square, each a place on the ground outside the circle facing in, with the width of the
 * gap it comes through. A hero over the circle in the air counts as in it when under 6 m over the paving.
 */
export const HUNT = {
  circle: { x: X, z: Z, r: 12, air: 6 },
  ways: {
    meadow: { x: X, y: GROUND, z: Z + 16, fx: 0, fz: -1, width: 8 },
    forest: { x: X - 15, y: GROUND, z: Z - 1, fx: 1, fz: 0, width: 4 },
    cave: { x: X + 15, y: GROUND, z: Z - 1, fx: -1, fz: 0, width: 4 },
    shore: { x: X + 1, y: GROUND, z: Z - 15, fx: 0, fz: 1, width: 4 }
  }
};

/**
 * Where each place's resident stands in the Hearth once that place's fire is lit (`when`), and the lane that brings
 * the figure. Shown by membership of its part in run.lit, never by the count of fires.
 */
export const FOLK_SPOTS = [
  // On the family's ring round the fire, between them; the south (turns .3 to .7) stays open.
  { id: 'odd', when: 'meadow', owner: 'isle-meadow', ...at(.7, 5.8), y: GROUND },
  { id: 'pip', when: 'forest', owner: 'isle-forest', ...at(.05, 5.8), y: GROUND },
  { id: 'dorn', when: 'cave', owner: 'isle-cave', ...at(.25, 5.8), y: GROUND },
  { id: 'mirel', when: 'shore', owner: 'isle-shore', ...at(.95, 5.8), y: GROUND }
].map(s => ({ ...s, yaw: toFire(s.x, s.z) }));

/**
 * The foot of the bridge of light, west of the village (far/index.js starts the bridge's first span on it): a round
 * pedestal of old stone 3 m high that no jump climbs, so no one walks into the light's stones above it.
 */
export const BRIDGE_FOOT = { x: X - 58, z: Z - 82, r: 7, h: 3 };

// Two crowns behind the ring frame the tower from the landing and leave the west gap at turn .82 open.
const onGround = prop => ({ ...prop, y: drawnBody(prop.x, prop.z) });
export const BACK_TREES = [[-21.8, -201.8, .72, 1.12], [9.3, -209, -.46, 1.18]]
  .map(([x, z, yaw, scale], i) => onGround({ name: `back-tree-${i + 1}`, x, z, yaw, scale, r: TREE.r * scale,
    crown: { r: TREE.crown.r * scale, y0: TREE.crown.y0 * scale, y1: TREE.crown.y1 * scale } }));

export const YARD_PROPS = [
  { name: 'woodpile', x: -8.7, z: -197.3, yaw: .79, w: 2.24, d: 1.16, h: .91 },
  { name: 'cart', x: 21.7, z: -185.8, yaw: -.57, w: 2.26, d: 3.18, h: 1.13 },
  { name: 'fence', x: 20.8, z: -197.3, yaw: -.35, w: 3.8, d: .39, h: 1.17 }
].map(onGround);

// Low planting beside the book cottage and the bakery, off the thresholds and away from the landing.
export const GARDEN_BEDS = [
  { x: 10.7, z: -163.21, yaw: -.67, w: 1.84, d: .86 },
  { x: -16.7, z: -163.95, yaw: .57, w: 1.73, d: .86 }
].map(onGround);

/**
 * At two and three fires the child runs her loop round the well (at four she is back with the family by the fire): a
 * ring `r` round it at `speed` m/s, half a lap from the side toward the fire to the far side, a breath there (`rest`
 * seconds), and back. `CHILD.near`: within this he has her attention; she stops and turns to him. Its phase, in ticks,
 * is the Hearth's story's `childRun` (the rules move it; the picture reads it).
 */
export const CHILD = { x: WELL.x, z: WELL.z, r: WELL.r + 1.35, speed: 2.4, rest: 1.4, near: 4 };
const HALF = Math.round(Math.PI * CHILD.r / CHILD.speed * 60), REST = Math.round(CHILD.rest * 60);
export const CHILD_PERIOD = 2 * (HALF + REST);
const FROM = Math.atan2(Z - CHILD.z, X - CHILD.x);
/** Where the child is on her loop at `phase` ticks: { x, z, yaw, running }. */
export function childOnLoop(phase) {
  const t = ((phase % CHILD_PERIOD) + CHILD_PERIOD) % CHILD_PERIOD;
  // Out half a lap, a breath at the far side, on round the other half, a breath at the near side.
  const run = t < HALF ? t : t < HALF + REST ? HALF : t < 2 * HALF + REST ? t - REST : 2 * HALF;
  const running = t < HALF || (t >= HALF + REST && t < 2 * HALF + REST);
  const a = FROM + Math.PI * run / HALF, x = CHILD.x + Math.cos(a) * CHILD.r, z = CHILD.z + Math.sin(a) * CHILD.r;
  // Running she looks along the ring; at a breath, to the fire and her family.
  const yaw = running ? Math.atan2(-Math.sin(a), Math.cos(a)) : toFire(x, z);
  return { x, z, yaw, running };
}

/** The Hearth's story, from its own part or another's run (the view draws the village from the meadow too). */
const storyOf = run => (run.part === 'hearth' ? run.story : run.parts?.hearth?.story) ?? {};
/** Whether a villager is awake: from her fire on; the tall one at three fires only once he came up to her (or at four). */
export function awakeOf(run, name) {
  const look = Math.min(4, run.lit?.length ?? 0);
  return name === 'heart' ? look >= 4 || (look >= WAKES.heart && !!storyOf(run).heartUp) : look >= WAKES[name];
}
/** The family where each is now, awake or stone: the child on her loop at two and three fires. */
export function folkNow(run) {
  const look = Math.min(4, run.lit?.length ?? 0), phase = storyOf(run).childRun ?? 0;
  return FIGURES.map(f => ({ ...f, ...(f.name === 'child' && look >= WAKES.child && look < 4 ? childOnLoop(phase) : {}), awake: awakeOf(run, f.name) }));
}
