// The Hearth asleep, as the first flight finds it (four-fires, the end of the meadow's release): a round square of
// old paving round a cold fire place, houses with shut shutters round it, a bell tower, five grey figures round the
// ashes and a bench by the fire to rest on. No talk, no quests: the Hearth's own lane wakes it. Plane x/z, y up.
// tools/hearth.py builds public/hearth.glb from these numbers: the rules and the picture stand in the same places.
import { GROUND, HEARTH } from './base.js';

const { x: X, z: Z } = HEARTH;

/** Where a thing stands round the square: `turn` 0 is north (-z), a quarter east, clockwise from above; `dist` metres. */
export const at = (turn, dist) => ({ x: X + Math.cos(turn * Math.PI * 2 - Math.PI / 2) * dist, z: Z + Math.sin(turn * Math.PI * 2 - Math.PI / 2) * dist });
/** The yaw (as the colliders read it: the front along cos/−sin of it) of a thing at (x, z) turned to the fire. */
export const toFire = (x, z) => Math.atan2(-(x - X), -(z - Z));
/** Higher toward the north: the circle opens like a theatre to him who comes flying from the south. */
export const plinth = turn => 1.5 * (1 + Math.cos(turn * Math.PI * 2)) / 2;

/** The square: paved to `r`, the fire place in the middle (`r` its stone rim), the bench by it facing the fire. */
export const SQUARE = { x: X, z: Z, r: 15 };
export const FIRE_PLACE = { x: X, z: Z, r: 2.6, high: GROUND + .55 };
const benchAt = at(.78, 7.6);
export const BENCH = { ...benchAt, w: 2.4, d: .6, yaw: toFire(benchAt.x, benchAt.z) };
/**
 * Five grey people of stone round the ashes (tools/hearth_people.py poses them): warming hands, an old woman with
 * her hands to the ashes, one turned away, one with a hand at her heart, and the child on the north side on tiptoe,
 * looking south over the fire for someone. The square's south half stays clear: there the first flight lands.
 */
export const FIGURES = [['warmer', .7, 4.2, 1.82], ['old', .84, 4.1, 1.5], ['child', .0, 4.3, 1.08], ['heart', .16, 4.2, 1.62], ['away', .3, 4.4, 1.7]]
  .map(([name, turn, dist, tall]) => {
    const p = at(turn, dist);
    // r: the body with its arms, as drawn (an arm held to the fire reached .6 m out of a body of .34).
    return { name, turn, ...p, yaw: toFire(p.x, p.z), tall, r: .62 };
  });

/**
 * The eleven houses round the square, each turned to the fire, of three kinds: `{ kind, turn, x, z, yaw, w, d, h,
 * plinth }` (w along its front, h to the eaves, plinth the stone it stands on). Gaps: the south for the landing, and
 * the three roads (east at a quarter, west at three quarters, north beside the tower).
 */
const KINDS = { cottage: { w: 6, d: 5, h: 3.4 }, tall: { w: 5.5, d: 5.5, h: 6.2 }, long: { w: 9, d: 5, h: 3.6 } };
export const HOUSES = [[.13, 'tall', 21], [.2, 'cottage', 20], [.32, 'long', 22], [.39, 'cottage', 20.5], [.45, 'tall', 21],
  [.56, 'cottage', 20], [.62, 'long', 22], [.68, 'tall', 21], [.8, 'cottage', 20.5], [.87, 'long', 22.5], [.92, 'cottage', 20]]
  .map(([turn, kind, dist]) => {
    const p = at(turn, dist);
    return { kind, turn, ...p, yaw: toFire(p.x, p.z), ...KINDS[kind], plinth: plinth(turn) };
  });
/** The bell tower, a little east of the axis from the landing over the fire, so the temple's outline stays free. */
export const TOWER = { ...at(.06, 25), half: 1.85, h: 15, plinth: plinth(.06) };
/** The well, the low wall with the stone cat, the flags' poles: on the square's edge, off the roads. */
export const WELL = { ...at(.4, 10), r: 1.25 };
/** The low wall the stone cat sleeps on (tools/hearth.py draws it 4 x .9 x .6 m, its length across the way to the fire). */
const wallAt = at(.35, 16.2);
export const LOW_WALL = { ...wallAt, yaw: toFire(wallAt.x, wallAt.z) + Math.PI / 2, w: 4, d: .6, h: .9 };
/**
 * Where every road out of the Hearth ends: at the smoke of a place not yet woken. Each leaves the square through its
 * gap in the ring of houses (west at about .74, east at .26, north beside the tower), at least 3 m free of stone there.
 */
export const ROADS = [
  { to: 'forest', points: [[X - 12, Z - 1], [X - 26, Z + 1.6], [X - 40, Z - 14], [X - 68, Z - 26]] },
  { to: 'cave', points: [[X + 12, Z - 1], [X + 26, Z + 1.6], [X + 40, Z - 16], [X + 68, Z - 30]] },
  { to: 'shore', points: [[X + 1, Z - 13], [X + 1, Z - 28], [X - 8, Z - 70], [X - 4, Z - 150]] }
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
  { id: 'odd', when: 'meadow', owner: 'isle-meadow', ...at(.58, 12.5), y: GROUND },
  { id: 'pip', when: 'forest', owner: 'isle-forest', ...at(.7, 12.5), y: GROUND },
  { id: 'dorn', when: 'cave', owner: 'isle-cave', ...at(.3, 12.5), y: GROUND },
  { id: 'mirel', when: 'shore', owner: 'isle-shore', ...at(.12, 12.5), y: GROUND }
].map(s => ({ ...s, yaw: toFire(s.x, s.z) }));

/**
 * The foot of the bridge of light, west of the village (far/index.js starts the bridge's first span on it): a round
 * pedestal of old stone 3 m high that no jump climbs, so no one walks into the light's stones above it.
 */
export const BRIDGE_FOOT = { x: X - 58, z: Z - 82, r: 7, h: 3 };
