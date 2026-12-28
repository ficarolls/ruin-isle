// The shore's things: four loaded cannons, each aimed at one place with a hero inside (task 7.2), a brazier by each
// to light a blade, crates on the decks. Data only; the rules are in src/toys.js. Ids are kept for good.
import { GEAR } from './narrow.js';
import { BOUNDS, CROWN, HULL, LEDGE, MAST, TOWER, land } from './land.js';

/** The rules' fall, per second squared (sim.js gravity: 8 x 1.25 m over 40 ticks squared). */
const G = 8 * 1.25 / (40 / 60) ** 2;
/** The cannon's top, where one sits in it (src/toys.js KINDS.cannon). */
const SEAT = 1.1;

/**
 * Aims a cannon at a mark: its look along the ground and the rise and speed that carry a hero sitting in it from its
 * seat to the mark's height, `ahead` m/s along the ground. A flight of t = d / ahead seconds rises
 * up = (dy + g t^2 / 2) / t.
 */
export function aim(from, to, ahead) {
  const dx = to.x - from.x, dz = to.z - from.z, d = Math.hypot(dx, dz), t = d / ahead;
  const dy = to.y - (from.y + SEAT);
  return { fx: dx / d, fz: dz / d, fly: { up: (dy + G * t * t / 2) / t, ahead } };
}

/** Mirel's ship on its side against the east cliff: its hull's flank, high and flat, where cannon C3 lands. */
export const MIREL_HULL = { id: 4040, name: 'mirel-hull', ...HULL, low: -14 };

export const DECKS = {
  gull: { x: -82, z: -398, y: 3 },
  kettle: { x: 34, z: -386, y: 3 },
  barrow: { x: 96, z: -376, y: 3 },
  nest: { x: MAST.x, z: MAST.z, y: MAST.nest }
};
/** Where each cannon lands a hero: a flat place at least 4 m across, dry at high water, with a way to an anchor. */
export const MARKS = {
  c1: { x: MAST.x - .9, z: MAST.z + .9, y: MAST.nest },                         // the mast's nest
  c2: { x: TOWER.x - 1, z: TOWER.z - 3, y: TOWER.deck },                         // the tower's deck
  c3: { x: (MIREL_HULL.x0 + MIREL_HULL.x1) / 2, z: (MIREL_HULL.z0 + MIREL_HULL.z1) / 2, y: MIREL_HULL.top },   // Mirel's hull
  c4: { x: DECKS.gull.x + 2, z: DECKS.gull.z, y: DECKS.gull.y }                 // back from the nest to the Gull
};

const gun = (id, deck, mark, ahead, dx = 0, dz = 0) => {
  const from = { x: deck.x + dx, z: deck.z + dz, y: deck.y };
  return { id, kind: 'cannon', ...from, ...aim(from, mark, ahead) };
};

export const CANNONS = [
  gun(4201, DECKS.gull, MARKS.c1, 22, -3, -1),
  gun(4202, DECKS.kettle, MARKS.c2, 18, -2, 1),
  gun(4203, DECKS.barrow, MARKS.c3, 16, 2, -1),
  gun(4204, DECKS.nest, MARKS.c4, 22, 1.2, -1.5)
];

/** A brazier beside each cannon (any flame lights its fuse: a blade lit here, carried two steps), one by the tower. */
export const BRAZIERS = [
  { id: 4211, kind: 'brazier', x: DECKS.gull.x - 5, z: DECKS.gull.z + 1, y: DECKS.gull.y },
  { id: 4212, kind: 'brazier', x: DECKS.kettle.x - 5, z: DECKS.kettle.z - 1, y: DECKS.kettle.y },
  { id: 4213, kind: 'brazier', x: DECKS.barrow.x - 3, z: DECKS.barrow.z + 1.5, y: DECKS.barrow.y },
  { id: 4214, kind: 'brazier', x: MAST.x + 1.6, z: MAST.z + 1.4, y: MAST.nest },
  { id: 4215, kind: 'brazier', x: TOWER.x - 6, z: TOWER.z + 3, y: land(TOWER.x - 6, TOWER.z + 3) }
];

const crate = (id, deck, dx, dz) => ({ id, kind: 'crate', x: deck.x + dx, z: deck.z + dz, y: deck.y });
export const THINGS = [...CANNONS, ...BRAZIERS,
  crate(4221, DECKS.kettle, -3.5, -1.6), crate(4222, DECKS.kettle, -2.4, -1.6), crate(4223, DECKS.gull, 2, -1.5), crate(4224, DECKS.barrow, -1, 1)];

// The road of the story: the seam, the beach and the tower, the bars, the floater to the ledge, the reef stair to the
// Dawn's hole, the ramp into the trench. What falls on it crumbles into rubble.
export const ROAD = {
  width: 3,
  lines: [
    // The Hearth's road goes straight on from its end on the rim (18,-332), in its last direction (from (6,-300)).
    [[18, -332], [TOWER.x - 2.75, -336.5]],
    [[-4, -340], [-4, -370], [-10, -378], [10, -386], [22, -386]],
    [[14, -386], [24, -394], [40, -398], [44, -396], [44, LEDGE.z1 + .5]],
    [[LEDGE.x0, -421], [30, -421], [-27, -437]],
    [[LEDGE.x1 + 2, LEDGE.z1 - .5], [60, CROWN.z0]]
  ],
  from: { x: 18, z: -332 },
  to: [{ name: 'tower', x: TOWER.x - 2, z: TOWER.z + 3 }, { name: 'ledge', x: 46, z: -421 }, { name: 'hole', x: -27, z: -437 }]
};

export const shoreToys = { things: [...THINGS, ...GEAR], fields: [], water: [], road: ROAD, bounds: BOUNDS };
