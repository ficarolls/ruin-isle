// The meadow's things that break, burn, fall, roll and explode (rules in src/toys.js): along every stretch of the
// way something to try, about every 15 seconds of walking. Data only. Ids 200-999 of the meadow's 1-999 (the old
// meadow's bushes keep 1-199); ids are kept for good: never reuse one.
import { FLOOR, PATH, RAMPS, STACKS, gorgeX, land } from './land.js';
import { GROTTO, POOL } from './crag.js';

const on = (x, z) => land(x, z) ?? FLOOR;
const at = (id, kind, x, z, extra = {}) => ({ id, kind, x, z, y: on(x, z), ...extra });
const [LOW, SOUTH, WEST] = STACKS;
const top = (s, dx, dz) => ({ x: s.x + dx, z: s.z + dz, y: s.top });

// Dry grass that burns: a long lawn west of the path in the middle of the meadow (a fire meets its 30 m reach
// before the houses of nobody), a strip by the tower's foot, and a patch in front of the ruin by its brazier.
export const FIELDS = [
  { x0: -24, x1: -12, z0: 36, z1: 58 },
  { x0: 12, x1: 22, z0: 52, z1: 64 },
  { x0: -15, x1: -7, z0: 6, z1: 14 }
];

// The pool under the fall puts out a blade and a fire.
export const WATER = [{ x0: POOL.x - POOL.r, x1: POOL.x + POOL.r, z0: POOL.z - POOL.r, z1: POOL.z + POOL.r, y: POOL.water }];

export const THINGS = [
  // The first minute: a patch of fire gourds by the start, a fence by the path, pots at a standing stone.
  ...[[-19, 66], [-17.6, 67.2], [-18.7, 64.5], [-16.4, 65.6], [-20.3, 65]].map(([x, z], i) => at(200 + i, 'gourd', x, z)),
  at(210, 'fence', -6.4, 88.4, { length: 4 }), at(211, 'fence', -2.4, 84.6, { length: 4 }),
  ...[[-11, 47.6], [-10.2, 47.1], [-9.6, 48]].map(([x, z], i) => at(215 + i, 'pot', x, z)),
  // The middle: a stack of crates at the tower's foot, two barrels on the rise to roll at the sleeping blots,
  // a tree that falls across the path if you want it to.
  at(220, 'crate', 23.6, 62.4), at(221, 'crate', 24.7, 62.9), at(222, 'crate', 24.1, 61.5), { id: 223, kind: 'crate', x: 24.2, z: 62.2, y: on(24.2, 62.2) + 1 },
  at(225, 'barrel', 13.4, 47.2), at(226, 'barrel', 14.4, 46.6),
  at(230, 'tree', -17.6, 43.2),
  // Before the ruin: a brazier by its front gate that lights a blade, pots along the front wall, a cracked stone.
  at(240, 'brazier', 5.6, 4.6),
  ...[[-12.2, 4.4], [-11.2, 4.6], [-10.2, 4.3], [-9.2, 4.6]].map(([x, z], i) => at(241 + i, 'pot', x, z)),
  at(246, 'stone', 12.4, 9.4),
  // The court: pots in its corners, crates by the far gate.
  at(250, 'pot', -9.4, -31.2), at(251, 'pot', 9.4, -31.2), at(252, 'pot', -10.6, -15), at(253, 'pot', 10.6, -15),
  at(255, 'crate', -2.4, -38.4), at(256, 'crate', 2.4, -38.4),
  // The court's four columns: the Watcher's club throws them down; a column on him is one heavy blow. They stand
  // again whenever his fight begins, until he is awake (build.md 15).
  ...[[-7, -16.6], [7, -16.6], [-7, -29.4], [7, -29.4]].map(([x, z], i) => ({ id: 290 + i, kind: 'column', x, z, y: FLOOR, fight: 'watcher' })),
  // Gourds on the wide grass west of the court (not on the rock's narrow tops, where a blast throws one into the sea);
  // the crag: a crate on the south stack's top, pots on the west one's.
  ...[[-18, 2], [-16.8, 3.4], [-19.3, 3.3]].map(([x, z], i) => at(260 + i, 'gourd', x, z)),
  // One crate only: the mountain's picture meets the south top's height at one place alone (crate 266 went).
  { id: 265, kind: 'crate', ...top(SOUTH, -.5, 2) },
  ...[[-1.6, -.8], [-2.2, .4]].map(([dx, dz], i) => ({ id: 270 + i, kind: 'pot', ...top(WEST, dx, dz) })),
  // The gorge's mouth: barrels on its slope that roll down it, a crate stack.
  { id: 280, kind: 'barrel', x: gorgeX(-62) + 1.6, z: -62, y: on(gorgeX(-62) + 1.6, -62) },
  { id: 281, kind: 'barrel', x: gorgeX(-63) - 1.2, z: -63, y: on(gorgeX(-63) - 1.2, -63) },
  at(285, 'crate', gorgeX(-56) + 2.6, -56), at(286, 'crate', gorgeX(-56.9) + 2.4, -56.9)
];

// The road of the story: from the start to everything one must reach. What falls on it crumbles into rubble.
const line = points => points.map(([x, z]) => [x, z]);
export const ROAD = {
  width: 3,
  lines: [
    line(PATH),
    [[0, -10], [0, -23], [-12.6, -23]],
    [[-12.6, -23], [-26, -23]],
    ...RAMPS.map(r => line(r.points)),
    // Short links across the ledge and rests between the ramp centre lines.
    line([[-26, -23], RAMPS[1].points[0]]),
    ...[[0, 2], [2, 3], [3, 4]].map(([a, b]) => line([RAMPS[a].points.at(-1), RAMPS[b].points[0]])),
    [[0, -23], [0, -44], [gorgeX(-52), -52], [gorgeX(-64), -64]]
  ],
  from: { x: -12.6, z: 92 },
  to: [
    { name: 'court', x: 0, z: -23 },
    { name: 'grotto', x: GROTTO.x + .5, z: GROTTO.z + .2 },
    { name: 'bowl', x: -45.6, z: -33.6, y: STACKS[3].top },
    { name: 'gorge', x: gorgeX(-64), z: -64 }
  ],
  bounds: { x0: -84, x1: 26, z0: -70, z1: 96 }
};

export const meadow = { things: THINGS, fields: FIELDS, water: WATER, road: ROAD, bounds: { x0: -144, x1: 70, z0: -162, z1: 130 } };
