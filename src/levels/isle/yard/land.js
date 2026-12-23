// The yard: a grey playground for the rules of standing, falling and flying, never a place of the game.
// Two decks over each other, a lift, a tower of 46 m with a lift up its side, a ravine, warm air, a pool, a slope,
// a cliff of rock on the west, the sea everywhere else; and 150 m north of the tower an empty Hearth to fly to.
// Plane x/z, y up, 1 unit is about 1 m; north is -z. The picture takes its sizes from here.

import { box, circle } from '../../../geometry.js';

export const SEA = 0;                     // the water's face; under it, past the land, it is deep
export const GROUND = 2;                  // the yard's and the Hearth's ground over the sea
export const YARD = { x0: -40, x1: 40, z0: -40, z1: 40 };
export const RAVINE = { x0: 8, x1: 14, z0: -20, z1: 40, y: -6 };     // 8 m down: a fall without harm
export const POOL = { x0: 16, x1: 24, z0: 16, z1: 24, y: 1.55, water: 1.9 };
export const SLOPE = { x0: 24, x1: 36, z0: -36, z1: -16, low: GROUND, high: 8 };
export const TOWER = { x: 0, z: -30, half: 3, top: GROUND + 46 };
export const HEARTH = { x: 0, z: -180, r: 24, fire: { x: 0, z: -180, r: 6 } };
// A part that is not built yet: a black wall from the sea floor to the sky that nothing opens.
export const CLOSED = { x0: 96, x1: 100, z0: -260, z1: 70 };

export const SPOTS = {
  start: { x: 0, z: 28, fx: 0, fz: -1 },
  yard: { x: 0, z: 28, y: GROUND },
  hearth: { x: 0, z: -160, y: GROUND, fx: 0, fz: -1 },
  tower: { x: 0, z: -30, fx: 0, fz: -1 },
  vent: { x: 26, z: 4, r: 6 }
};

/** The land itself, without platforms: its height, or null over the sea. */
export function land(x, z) {
  if (x >= YARD.x0 && x <= YARD.x1 && z >= YARD.z0 && z <= YARD.z1) {
    if (x >= RAVINE.x0 && x <= RAVINE.x1 && z >= RAVINE.z0) return RAVINE.y;
    if (x >= POOL.x0 && x <= POOL.x1 && z >= POOL.z0 && z <= POOL.z1) return POOL.y;
    if (x >= SLOPE.x0 && x <= SLOPE.x1 && z >= SLOPE.z0 && z <= SLOPE.z1) {
      return SLOPE.low + (SLOPE.high - SLOPE.low) * (SLOPE.z1 - z) / (SLOPE.z1 - SLOPE.z0);
    }
    return GROUND;
  }
  if (circle(x, z, HEARTH.x, HEARTH.z, HEARTH.r) <= 0) return GROUND;
  return null;
}

// Platforms: a flat top over a box, `top` high and `thick` deep (a column reaches down to `low`).
// A moving one gives its place by the tick: the rules never keep its state, so a run plays the same from any tick.
const deck = (id, x0, x1, z0, z1, top, thick = .6) => ({ id, x0, x1, z0, z1, top, low: top - thick });
const STAIR = Array.from({ length: 7 }, (_, i) => deck(9001 + i, -30, -26, i, i + 1, GROUND + (i + 1) * .45, (i + 1) * .45));
const LOWER = GROUND + 7 * .45;                    // 5.15: the top of the stair is the lower deck's floor

/** A lift that waits `rest` ticks at each end and moves between them at `speed` m/s; `t` is the run's tick. */
function lift(t, { from, to, speed, rest }) {
  const travel = Math.round(Math.abs(to - from) / speed * 60), period = 2 * (rest + travel), at = t % period;
  const u = at < rest ? 0 : at < rest + travel ? (at - rest) / travel : at < 2 * rest + travel ? 1 : 1 - (at - 2 * rest - travel) / travel;
  const s = u * u * (3 - 2 * u);
  return from + (to - from) * s;
}

export const LIFTS = {
  // Up from the lower deck to the upper one: a piston, so nothing stands under it.
  deck: { from: LOWER, to: 10, speed: 2, rest: 90 },
  // Up the side of the tower, from the ground to the top: 46 m in about 15 s.
  tower: { from: GROUND, to: TOWER.top, speed: 3.2, rest: 240 },
  // Across the ravine, level with the ground: x of its middle from one rim to the other.
  ferry: { from: RAVINE.x0 + 1.5, to: RAVINE.x1 - 1.5, speed: 1.2, rest: 120 }
};

export const FIXED = [
  ...STAIR,
  deck(9010, -30, -14, 7, 20, LOWER),                         // the lower deck, on two posts
  deck(9015, -15.2, -14.6, 7.6, 8.2, LOWER - .6, LOWER - .6 - GROUND),
  deck(9016, -29.4, -28.8, 18.8, 19.4, LOWER - .6, LOWER - .6 - GROUND),
  deck(9011, -27, -18, 10, 18, 10),                           // the upper deck, over the lower one
  { id: 9012, x0: TOWER.x - TOWER.half, x1: TOWER.x + TOWER.half, z0: TOWER.z - TOWER.half, z1: TOWER.z + TOWER.half,
    top: TOWER.top, low: GROUND },                           // the tower
  deck(9013, 28, 31, -10, -7, GROUND + 9),                    // a post of 9 m and one of 18 m to jump from
  deck(9014, 32, 35, -10, -7, GROUND + 18)
];

/** The moving platforms at tick t, each with its place now. The rules ask many times a tick: the last two are kept. */
const kept = new Map();
export function moving(t) {
  let list = kept.get(t);
  if (!list) {
    if (kept.size > 1) kept.delete(kept.keys().next().value);
    kept.set(t, list = place(t));
  }
  return list;
}
/** The same at any time, fractions of a tick too, never kept: what the picture draws between two ticks. */
export const movingAt = t => place(t);
function place(t) {
  const deckTop = lift(t, LIFTS.deck), towerTop = lift(t, LIFTS.tower), ferry = lift(t, LIFTS.ferry);
  return [
    { id: 9020, x0: -18, x1: -15, z0: 12, z1: 15, top: deckTop, low: LOWER },
    { id: 9021, x0: -1.5, x1: 1.5, z0: TOWER.z + TOWER.half, z1: TOWER.z + TOWER.half + 3, top: towerTop, low: GROUND },
    { id: 9022, x0: ferry - 1.5, x1: ferry + 1.5, z0: 0, z1: 3, top: GROUND, low: GROUND - .6 }
  ];
}

/** Warm air: a column that lifts an open cloak, up to `top`. The yard's vent, and the Hearth's camp fire to 40 m. */
export const WARM = [
  { x: SPOTS.vent.x, z: SPOTS.vent.z, r: SPOTS.vent.r, top: GROUND + 30, rise: 6 },
  { x: HEARTH.fire.x, z: HEARTH.fire.z, r: HEARTH.fire.r, top: GROUND + 40, rise: 6 }
];

// Rock: the cliff along the west, which one walks into; and the closed part, a wall at every height.
const wall = (x0, x1, z0, z1, extra) => ({ box: true, x: (x0 + x1) / 2, z: (z0 + z1) / 2, hx: (x1 - x0) / 2, hz: (z1 - z0) / 2, ...extra });
export const CLIFF = { x0: -46, x1: -40, z0: -40, z1: 40, top: GROUND + 14 };
export const ROCK = [
  wall(CLIFF.x0, CLIFF.x1, CLIFF.z0, CLIFF.z1, { name: 'cliff', low: -20, high: CLIFF.top }),
  wall(CLOSED.x0, CLOSED.x1, CLOSED.z0, CLOSED.z1, { name: 'closed' })
];

/** The part a point belongs to: the passage of open sea between the yard and the Hearth hides the change. */
export const partAt = (x, z) => z < -100 ? 'hearth' : 'yard';

/** Whether (x, z) is inside the box of a platform. */
export const over = (p, x, z) => x >= p.x0 && x <= p.x1 && z >= p.z0 && z <= p.z1;

/** Distance to the closed wall, for the wind that turns a flier. */
export const closedGap = (x, z) => box(x, z, CLOSED.x0, CLOSED.x1, CLOSED.z0, CLOSED.z1);
