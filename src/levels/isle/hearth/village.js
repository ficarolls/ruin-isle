// The Hearth asleep, as the first flight finds it (four-fires, the end of the meadow's release): a round square of
// old paving round a cold fire place, houses with shut shutters round it, a bell tower, five grey figures round the
// ashes and a bench by the fire to rest on. No talk, no quests: the Hearth's own lane wakes it. Plane x/z, y up.
// tools/hearth.py builds public/hearth.glb from these numbers: the rules and the picture stand in the same places.
import { GROUND, HEARTH } from './land.js';

const { x: X, z: Z } = HEARTH;

/** Where a thing stands round the square: `turn` 0 is north (-z), a quarter east, clockwise from above; `dist` metres. */
const at = (turn, dist) => ({ x: X + Math.cos(turn * Math.PI * 2 - Math.PI / 2) * dist, z: Z + Math.sin(turn * Math.PI * 2 - Math.PI / 2) * dist });
/** The yaw (as the colliders read it: the front along cos/−sin of it) of a thing at (x, z) turned to the fire. */
const toFire = (x, z) => Math.atan2(-(x - X), -(z - Z));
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
/** A step lower than this is walked up; a higher one is a wall. */
const WALKED = .35;

/**
 * Solid things of the village for the rules, as the picture draws them (check.py ground holds them to it): each house
 * a box turned to the fire on its drawn walls, its plinth where it is higher than a step and the steps that are, the
 * long houses' porch posts; the tower, the figures, the fire's rim.
 */
export function villageColliders() {
  const out = [];
  for (const [i, h] of HOUSES.entries()) {
    const name = `house-${i}`, turn = h.yaw, side = [Math.sin(turn), Math.cos(turn)], across = [Math.cos(turn), -Math.sin(turn)];
    const along = (a, f) => ({ x: h.x + across[0] * a + side[0] * f, z: h.z + across[1] * a + side[1] * f });
    // The walls, the plinth round them and its steps before the door: one box, grown forward over the steps.
    const back = h.d / 2 + PLINTH.margin, front = back + (h.plinth > .05 ? PLINTH.steps : 0);
    out.push({ name, box: true, turn, ...along(0, (front - back) / 2), hx: h.w / 2 + PLINTH.margin, hz: (front + back) / 2, low: GROUND - 2, high: GROUND + h.plinth + h.h + 2.4 });
    if (h.kind === 'long') for (const s of [-1.7, 1.7]) out.push({ name: `${name}-post`, ...along(s, h.d / 2 + 1.6), r: .2, low: GROUND - 1, high: GROUND + h.plinth + 2.6 });
  }
  // The tower on its plinth of 5 m (tools/hearth.py): the plinth is its solid's foot.
  out.push({ name: 'bell-tower', box: true, x: TOWER.x, z: TOWER.z, hx: 2.5, hz: 2.5, low: GROUND - 2, high: GROUND + TOWER.plinth + TOWER.h + 4 });
  out.push({ name: 'well', x: WELL.x, z: WELL.z, r: WELL.r, low: GROUND - 1, high: GROUND + .9 });
  out.push({ name: 'low-wall', box: true, turn: LOW_WALL.yaw, x: LOW_WALL.x, z: LOW_WALL.z, hx: LOW_WALL.w / 2, hz: LOW_WALL.d / 2, low: GROUND - 1, high: GROUND + LOW_WALL.h + .4 });
  // The bench: its seat .6 m up is more than a step.
  out.push({ name: 'bench', box: true, turn: BENCH.yaw, x: BENCH.x, z: BENCH.z, hx: BENCH.w / 2, hz: .25, low: GROUND - 1, high: GROUND + .6 });
  for (const [i, f] of FIGURES.entries()) out.push({ name: `figure-${i}`, x: f.x, z: f.z, r: f.r, low: GROUND - 1, high: GROUND + f.tall });
  out.push({ name: 'fire-place', x: FIRE_PLACE.x, z: FIRE_PLACE.z, r: FIRE_PLACE.r, low: GROUND - 1, high: FIRE_PLACE.high });
  return out;
}
