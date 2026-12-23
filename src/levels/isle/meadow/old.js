// The island as pure functions: height, where you can walk, what blocks you, where things stand.
// Plane x/z, y up, 1 unit is about 1 m. North (towards the temple) is -z.

import { box, circle, clamp, fbm, makeGround, mix, noise, smin, smoothstep } from '../../../geometry.js';

export const SEA = 0;
export const FLOOR = 1.6;                       // height of the ruin floor
export const COURT = { x: 0, z: -23, r: 13 };
export const PLACES = {
  start: { x: -12, z: 86, fx: .28, fz: -.96 },
  shore: { x: -11.5, z: 106.5, fx: -.94, fz: -.34 },    // the cove below the start; a ledge in the cliff leads up from it
  puzzle: { x: -2.6, z: 27, fx: 0, fz: -1 },
  court: { x: 0, z: -12.6, fx: 0, fz: -1 },
  warden: { x: 0, z: -15.4, fx: 0, fz: -1 },
  puzzleLine: 29,                               // crossing it starts the puzzle step
  courtLine: -12.2,                             // crossing it closes the court
  source: { x: 8, z: 20, dx: 0, dz: -1 },
  mirrorA: { x: 8, z: 11.5 },
  mirrorB: { x: 0, z: 11.5 },
  eye: { x: 0, z: 2.75 },
  chest: { x: 0, z: -4.6 },
  bigChest: { x: 0, z: -22 },
  statue: { x: 0, z: -32.2 },
  temple: { x: 16, z: -190, y: 24 },
  bushes: [
    { id: 1, x: -15.8, z: 88, r: .6 }, { id: 2, x: -8.4, z: 85, r: .65 },
    { id: 3, x: -15, z: 80, r: .55 }, { id: 4, x: -6, z: 80, r: .6 },
    { id: 5, x: -12, z: 74, r: .7 }, { id: 6, x: -2, z: 76, r: .55 },
    { id: 7, x: -8.5, z: 69, r: .6 }, { id: 8, x: -1, z: 71.5, r: .65 },
    { id: 9, x: -12, z: 63, r: .55 }, { id: 10, x: 14.8, z: 66.5, r: .6 },
    { id: 11, x: -15, z: 55, r: .7 }, { id: 12, x: 18, z: 57, r: .65 },
    { id: 13, x: -9.5, z: 37, r: .55 }, { id: 14, x: 18, z: 35, r: .6 },
    { id: 15, x: -6.5, z: 28, r: .65 }, { id: 16, x: 8.5, z: 27, r: .55 },
    { id: 17, x: -7.2, z: 22.5, r: .6 }, { id: 18, x: 3.5, z: 23, r: .7 },
    { id: 19, x: -6.9, z: 14, r: .6 }, { id: 20, x: 5.3, z: 8, r: .55 },
    // The thicket: three in the neck of the cliff nook, one at each side of its mouth (ids 100-199 are the secrets'). Each
    // side bush meets the meadow's edge and leaves the tree by the mouth a wide gap: no narrow slot where a hero could wedge.
    { id: 101, x: -24.3, z: 58.5, r: .62 }, { id: 102, x: -25.4, z: 58.4, r: .66 }, { id: 103, x: -26.5, z: 58.6, r: .6 },
    { id: 104, x: -22.4, z: 57, r: .58 }, { id: 105, x: -23, z: 61.3, r: .6 }
  ],
  blobs: [{ x: 2.5, z: 60 }, { x: 5.5, z: 40 }],
  spawns: [
    { x: -8.6, z: -29.5 }, { x: 8.6, z: -29.5 }, { x: -11, z: -22 }, { x: 11, z: -22 }, { x: 0, z: -29.2 }
  ]
};

// The trodden path, from the start to the gate.
export const PATH = [[-12.6, 92], [-11.5, 82], [-5, 71], [2.5, 62], [7, 51], [6, 39], [0, 30], [-2.8, 22], [-2.9, 13], [-1, 7], [0, 2], [0, -10]];

// The way up from the cove, a ledge along the foot of the cliff: x, z, height.
const RAMP = [[-13, 106, .75], [-18.6, 104.2, .95], [-20.4, 101.6, 1.7], [-18, 99.9, 2.6], [-6.5, 99.9, 6.7], [-3.6, 98.4, 7.4], [-4.4, 94.6, 7.7]];

// Solid things you slide along. `gate` boxes count only while that gate is shut.
const wall = (x0, x1, z0, z1) => ({ box: true, x: (x0 + x1) / 2, z: (z0 + z1) / 2, hx: (x1 - x0) / 2, hz: (z1 - z0) / 2 });
export const COLLIDERS = [
  wall(-17, -2.1, .9, 2.7), wall(2.1, 17, .9, 2.7),           // front wall
  { ...wall(-2.1, 2.1, 1.3, 2.3), gate: 'front' },
  { ...wall(-3.4, 3.4, -11.6, -10.8), gate: 'court' },
  { ...wall(-2.6, 2.6, -36.6, -35.4), gate: 'far' },
  { x: 8, z: 20, r: .85, name: 'source' },
  { x: 8, z: 11.5, r: .62, name: 'mirrorA' },
  { x: 0, z: 11.5, r: .62, name: 'mirrorB' },
  { x: 0, z: -4.6, r: .75, name: 'chest' },
  { x: -7, z: -16.6, r: .8, name: 'pillar' }, { x: 7, z: -16.6, r: .8, name: 'pillar' },
  { x: -7, z: -29.4, r: .8, name: 'pillar' }, { x: 7, z: -29.4, r: .8, name: 'pillar' },
  // Meadow: standing stones, boulders and tree trunks. The tree by the sea stones stands back: a phone's eye behind the
  // hero on the stones would look through its crown.
  { x: -18, z: 72, r: 1.5, name: 'boulder' }, { x: 13.5, z: 63, r: 1.2, name: 'boulder' },
  { x: -7.5, z: 50, r: 1, name: 'menhir' }, { x: -12, z: 46.5, r: 1.1, name: 'menhir' }, { x: 15, z: 33, r: 1.5, name: 'boulder' },
  { x: -10.5, z: 17, r: 1, name: 'menhir' },
  { x: -21, z: 59, r: .55, name: 'tree' }, { x: 17, z: 51, r: .6, name: 'tree' }, { x: -13.5, z: 31, r: .6, name: 'tree' },
  { x: 2.5, z: 79, r: .5, name: 'tree' }, { x: 18.5, z: 38.5, r: .5, name: 'tree' }, { x: -15, z: 24, r: .5, name: 'tree' }
];

const meadow = (x, z) => smin(smin(circle(x, z, -9, 78, 18), circle(x, z, 1, 54, 24), 12), circle(x, z, 0, 21, 19.5), 12);

/** How far a way of x, z, height points is and how high it is there. Near a bend both of its sides count, so there is no step. */
function along(way, x, z) {
  let gap = Infinity, sum = 0, weight = 0;
  for (let i = 1; i < way.length; i++) {
    const [ax, az, ay] = way[i - 1], [bx, bz, by] = way[i], dx = bx - ax, dz = bz - az;
    const t = clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz), 0, 1);
    const far = Math.hypot(x - ax - dx * t, z - az - dz * t);
    const near = 1 / (.02 + far * far) ** 2;
    gap = Math.min(gap, far);
    sum += mix(ay, by, t) * near;
    weight += near;
  }
  return { gap, y: sum / weight };
}
const ramp = (x, z) => along(RAMP, x, z);
const cove = (x, z) => circle(x, z, -12.6, 106.3, 3.4);

/** The island without its secrets: below zero where you may stand. */
function plain(x, z) {
  return Math.min(
    Math.max(meadow(x, z), 1.2 - z),
    z > 80 ? Math.min(ramp(x, z).gap - 1.5, cove(x, z)) : Infinity,
    box(x, z, -4.6, 4.6, -10.6, 3),
    box(x, z, -3.2, 3.2, -13, -9),
    circle(x, z, COURT.x, COURT.z, COURT.r),
    box(x, z, -2.5, 2.5, -41, -34),
    circle(x, z, 0, -44, 7)
  );
}

// Three secrets off the path, each with a chest of three gifts. Where they are the rules keep heights of their own.
// The thicket: a nook on the western cliff, open to the meadow only through a neck that bushes fill.
const NOOK = { x: -28.4, z: 58.5, r: 2.1, y: 6.25 };
const NECK = [-27.4, -21.5, 57.7, 59.3];
// The sea stones: flat tops in a strip of water off the eastern shore. Between them the water is a hole.
// Square tops, as the column capitals that show them; r is half a side. Gaps of about 2 m against a 3.7 m running jump
// end a landing more than keepSafe's .8 m inside a stone, so a fall returns there. The water begins LIP beyond the land.
const STRIP = [22, 42.8, 42.6, 48.2], LIP = .5;
export const STONES = [{ x: 27.6, z: 44.6, r: 1.9, y: 4.3 }, { x: 33.5, z: 46, r: 1.9, y: 4 }, { x: 39.7, z: 45.2, r: 2.3, y: 4.4 }];
const WATER = 4;                                  // the rules' height of the water: a fall begins under it
// The tower on the eastern cliff: one way that climbs once around its trunk, its last stretch to the north, to the top.
export const TOWER = { x: 29.5, z: 57.5, r: 2, ring: 3.8, half: .8, y: 12, trunk: 3 };
export const TOWER_WAY = [[23.6, 58.2, 6.13], ...Array.from({ length: 13 }, (_, i) => {
  const a = (180 + 270 * i / 12) * Math.PI / 180;
  return [TOWER.x + TOWER.ring * Math.cos(a), TOWER.z + TOWER.ring * Math.sin(a), mix(6.3, TOWER.y, i / 12)];
}), [TOWER.x, TOWER.z + TOWER.r - .2, TOWER.y]];
export const SECRET_CHESTS = [
  { name: 'thicket', x: -29.3, z: 58.5, y: NOOK.y, room: { x: NOOK.x, z: NOOK.z, r: NOOK.r } },
  { name: 'stones', x: 40.5, z: 45.2, y: STONES[2].y, room: STONES[2] },
  { name: 'tower', x: TOWER.x, z: TOWER.z - .6, y: TOWER.y, room: { x: TOWER.x, z: TOWER.z, r: TOWER.r } }
];
COLLIDERS.push(...SECRET_CHESTS.map(({ x, z }) => ({ x, z, r: .7, name: 'chest' })));

const nookNear = (x, z) => x > -34 && x < -19 && z > 53 && z < 64;
const stripNear = (x, z) => x > 18.5 && z > 39 && z < 51.5;
const towerNear = (x, z) => x > 20 && z > 49.5 && z < 66;
const onStone = (x, z) => STONES.find(s => Math.abs(x - s.x) < s.r && Math.abs(z - s.z) < s.r);
/** The strip of the sea stones beyond the shore: water, unless a stone stands there. */
const water = (x, z) => stripNear(x, z) && box(x, z, ...STRIP) < 0 && plain(x, z) > LIP;

/** Below zero where you may stand. Distance to the edge, close to metric near it. */
export function walk(x, z) {
  let d = plain(x, z);
  if (nookNear(x, z)) d = Math.min(d, circle(x, z, NOOK.x, NOOK.z, NOOK.r), box(x, z, ...NECK));
  if (stripNear(x, z)) d = Math.min(d, box(x, z, ...STRIP));
  if (towerNear(x, z)) d = Math.min(d, gapTo(TOWER_WAY, x, z) - TOWER.half, circle(x, z, TOWER.x, TOWER.z, TOWER.r));
  return d;
}

/** The water between the sea stones: the only hole of the meadow. */
export const hole = (x, z) => water(x, z) && !onStone(x, z);
/** On the drawn stone of a secret: a sea stone's top, the tower's way beyond the meadow's own ground, or the tower's top. */
export const onSecretStone = (x, z) => Boolean(stripNear(x, z) && onStone(x, z))
  || towerNear(x, z) && (gapTo(TOWER_WAY, x, z) < TOWER.half + .2 && plain(x, z) > 0 || circle(x, z, TOWER.x, TOWER.z, TOWER.r + .6) < 0);

function raised(x, z) {
  const wobble = (fbm(x * .11 + 3, z * .11) - .5) * 5;
  const front = meadow(x, z) - 2.4;
  const back = smin(circle(x, z, 0, -17, 19), circle(x, z, 0, -44, 9.5), 10);
  return smin(front, back, 10) - Math.max(0, wobble + .6);
}

/** Below zero on the raised land, above zero on the cliff, the beach and in the sea. */
export const land = (x, z) => z < 90 ? raised(x, z) : Math.max(raised(x, z), 3.4 - ramp(x, z).gap);

function wild(x, z) {
  const d = raised(x, z);
  const far = smoothstep(8, 84, z);
  let top = FLOOR + far * 6.2;
  const rough = smoothstep(4, 18, z);
  top += rough * ((fbm(x * .06, z * .06) - .45) * 3 + (noise(x * .23, z * .23) - .5) * .5);
  top += 1.1 * Math.exp(-((x + 11) ** 2 + (z - 84) ** 2) / 130);       // the start rise
  // Worn path, slightly sunk.
  top -= rough * .16 * (1 - smoothstep(.6, 1.9, pathDistance(x, z)));
  if (d < -1.2) return top;
  // Grass lip, rock face, then a sand or stone foot that runs under the sea.
  const bay = smoothstep(.42, .62, noise(x * .045 + 9, z * .045 + 4));  // 1 = gentle beach, 0 = cliff
  const run = mix(2.6, 8.5, bay);
  const drop = smoothstep(-1.2, run, d);
  const foot = mix(-.2, .75, bay) - Math.max(0, d - run) * mix(.3, .13, bay) - .25 * noise(x * .5, z * .5);
  return mix(top, foot, drop);
}

/** The land as it looks: the nook's floor raised to a shelf, the strip of the sea stones cut down into the water. */
function shaped(x, z) {
  const y = wild(x, z);
  if (nookNear(x, z)) {
    const d = Math.min(circle(x, z, NOOK.x, NOOK.z, NOOK.r + .3), box(x, z, NECK[0], NECK[1] - .6, NECK[2] - .2, NECK[3] + .2));
    return mix(NOOK.y, y, smoothstep(0, 1.6, d));
  }
  // Only ever deeper: the sea floor out there is lower already.
  // The lip drops where the hole begins, over more than one .5 m cell of the ground's mesh, so nobody sinks through ground
  // that looks firm and nobody stands over ground that is drawn lower.
  if (stripNear(x, z)) return mix(y, Math.min(y, -3), (1 - smoothstep(-1.2, 1.6, box(x, z, ...STRIP) - 1.2)) * smoothstep(LIP - .1, LIP + .5, plain(x, z)));
  return y;
}

export function height(x, z) {
  const top = shaped(x, z);
  if (z < 90 || z > 118) return top;
  // A flat shelf of sand that runs out under the sea, then the ramp with steep sides.
  const beach = .75 - .2 * Math.max(0, z - 107.5) ** 2 - .12 * noise(x * .5, z * .5);
  const sand = mix(beach, top, smoothstep(.2, 4.5, cove(x, z)));
  const { gap, y } = ramp(x, z);
  return mix(y, sand, smoothstep(1.6, 2.9, gap));
}

/** How far a way of points is. */
function gapTo(way, x, z) {
  let best = Infinity;
  for (let i = 1; i < way.length; i++) {
    const [ax, az] = way[i - 1], [bx, bz] = way[i], dx = bx - ax, dz = bz - az;
    const t = clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz), 0, 1);
    best = Math.min(best, Math.hypot(x - ax - dx * t, z - az - dz * t));
  }
  return best;
}

export const pathDistance = (x, z) => gapTo(PATH, x, z);

export const { settle, slide, raycast } = makeGround({ walk, colliders: COLLIDERS });

/** Where the hero stands: on the sea stones, the tower's way and its top the rules keep their own heights. */
export function standing(x, z) {
  if (water(x, z)) return onStone(x, z)?.y ?? WATER;
  if (towerNear(x, z)) {
    if (circle(x, z, TOWER.x, TOWER.z, TOWER.r + .6) < 0) return TOWER.y;
    const { gap, y } = along(TOWER_WAY, x, z);
    if (gap < 1.4) return mix(y, height(x, z), smoothstep(.6, 1.4, gap));
  }
  return height(x, z);
}

export const ground = {
  height: (x, z) => z < 1.4 ? FLOOR : standing(x, z),
  walk, hole, colliders: COLLIDERS, settle, slide, raycast
};
