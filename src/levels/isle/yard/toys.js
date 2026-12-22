// The yard's playground of things that break, burn, fall, roll and explode: one of every kind, for tests, the lab and
// the first minute the author judges. Data only; the rules are in src/toys.js. Ids are kept for good: never reuse one.
import { GROUND, RAVINE, SLOPE, land } from './land.js';

const on = (x, z) => land(x, z) ?? GROUND;
const at = (id, kind, x, z, extra = {}) => ({ id, kind, x, z, y: on(x, z), ...extra });

// Dry grass: a long field east of the stream (34 m, so a fire meets its 30 m reach), a strip west of it that a fire
// never reaches across the water, and a patch behind the cannon to light its fuse. All of it keeps away from the
// fight harness in the middle of the yard (src/lab/fights.js), so a blade there never sets it alight.
export const FIELDS = [
  { x0: 14, x1: 22, z0: -20, z1: -2 },
  { x0: 14, x1: 20, z0: -2, z1: 14 },
  { x0: 4, x1: 8, z0: 28, z1: 40 },
  { x0: -40, x1: -32, z0: 34, z1: 38 }
];

// The stream runs in the ravine: its water stops a fire, puts out a blade and a burning foe.
export const WATER = [{ x0: RAVINE.x0, x1: RAVINE.x1, z0: RAVINE.z0, z1: RAVINE.z1, y: RAVINE.y + .6 }];

const GOURDS = [-30, -27.6, -25.2, -22.8, -20.4].map((x, i) => at(9140 + i, 'gourd', x, 22.5));
const POTS = Array.from({ length: 10 }, (_, i) => at(9160 + i, 'pot', -31 + i, 38.6));
const slope = (x, z) => SLOPE.low + (SLOPE.high - SLOPE.low) * (SLOPE.z1 - z) / (SLOPE.z1 - SLOPE.z0);

export const THINGS = [
  // Trees: one beside the stream that bridges it when felled to the east, one in the field, one in the south-west.
  at(9100, 'tree', 6.6, 26),
  at(9101, 'tree', 18, -12),
  at(9102, 'tree', -20, 26),
  // Two columns west of the tower: one falls across the road to it, one onto a foe.
  at(9110, 'column', -9, -30),
  at(9111, 'column', -5.5, -26),
  // Ropes and loads: a weight over the near end of a seesaw, its rope tied to a stake by the far end, so the one who
  // cuts it is the one who flies; a second weight straight over a gourd.
  at(9120, 'seesaw', 30, 30, { axis: 'x', length: 10, width: 1.4 }),
  { id: 9121, kind: 'load', x: 26, z: 30, y: GROUND + 6.5 },
  // A rope's `path` is how it is drawn: from where it is cut, over the beam, down to its load.
  at(9122, 'rope', 34.6, 32.2, { load: 9121, h: 1.4, path: [[34.6, GROUND + 1.4, 32.2], [26, GROUND + 9.1, 30], [26, GROUND + 7.7, 30]] }),
  at(9123, 'post', 26, 28.6, { h: 9, beam: 9124 }), at(9124, 'post', 26, 31.4, { h: 9 }),
  { id: 9125, kind: 'load', x: 37, z: 18, y: GROUND + 5 },
  at(9126, 'rope', 38.4, 18.7, { load: 9125, h: 1.4, path: [[38.4, GROUND + 1.4, 18.7], [38.4, GROUND + 9.1, 18], [37, GROUND + 9.1, 18], [37, GROUND + 6.2, 18]] }),
  at(9127, 'gourd', 37, 18),
  at(9128, 'post', 38.4, 18, { h: 9, arm: [37, 18] }),
  // The barrel hill: three barrels at the top of the slope; a cracked stone at its foot, the posts beyond.
  ...[27, 30, 33].map((x, i) => ({ id: 9130 + i, kind: 'barrel', x, z: -33, y: slope(x, -33) })),
  at(9133, 'stone', 30, -13),
  // The row of five gourds south of the decks, and two crates the blasts splinter.
  ...GOURDS,
  at(9145, 'crate', -26.4, 21), at(9146, 'crate', -23, 21),
  // The cannon looks north up the west side; a brazier beside it lights a blade, a crate stack is its mark.
  at(9150, 'cannon', -36, 32, { fx: 0, fz: -1 }),
  at(9151, 'brazier', -32.5, 30.5),
  at(9152, 'crate', -36, 12), at(9153, 'crate', -35, 12), at(9154, 'crate', -36, 11),
  at(9155, 'brazier', -12, 12),
  // Crates and a row of ten pots in the south-west, a fence, two bushes.
  ...POTS,
  at(9170, 'crate', -17, 35), at(9171, 'crate', -15.9, 35), at(9172, 'crate', -17, 36.1), at(9173, 'crate', -15.1, 36.9),
  at(9174, 'fence', -12, 24, { length: 4 }),
  at(9175, 'bush', 6, 32), at(9176, 'bush', -16, 32),
  // Crystals, and a bank of the black smoke.
  at(9180, 'crystal', -12, 30), at(9181, 'crystal', -11, 31.5), at(9182, 'crystal', -13.2, 31),
  at(9185, 'smoke', 18, 36, { w: 4, d: 3 })
];

// The road of the story: from the start to everything one must reach. What falls on it crumbles into rubble.
export const ROAD = {
  width: 3,
  lines: [
    [[0, 28], [0, -26]],
    [[0, -20], [10, -26], [20, -24], [30, -14]],
    [[0, 6], [-27, -1.5]],
    [[20, -24], [38, -4], [38, 24], [30, 27]]
  ],
  from: { x: 0, z: 28 },
  to: [
    { name: 'tower', x: 0, z: -26 }, { name: 'posts', x: 26, z: -12 }, { name: 'stair', x: -28, z: -1 },
    { name: 'seesaw', x: 31, z: 27 }
  ]
};

export const yard = { things: THINGS, fields: FIELDS, water: WATER, road: ROAD, bounds: { x0: -40, x1: 40, z0: -40, z1: 40 } };
