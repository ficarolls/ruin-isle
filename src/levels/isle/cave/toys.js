// The cave's things (rules in src/toys.js): crystals that ring with a note, the two prisms and the dull crystal of the
// beam, the cracked stone and the column by the hammer, the singing wall, the seesaw to the upper mine. Data only.
// Ids 3000-3999 (IDS); ids are kept for good: never reuse one.
import { CRATER, DEEP, HALL, LAKE, ROAD_LINES, SHELF, SONG, land } from './land.js';

const on = (x, z) => land(x, z) ?? LAKE.y;
const at = (id, kind, x, z, extra = {}) => ({ id, kind, x, z, y: extra.y ?? on(x, z), ...extra });

/**
 * The notes: a pentatonic scale over two octaves, 0 the lowest. A crystal's colour follows its note (low blue, high
 * pale pink) and so does its sign on its faces, so a tune reads without sound (view and sound read `note`).
 */
export const NOTES = 8;
/** How far a crystal of the cave is heard when it rings (cave/noise.js): its call, as the plan's table. */
const CALL = 14;
const crystal = (id, x, z, note, extra = {}) => at(id, 'cluster', x, z, { note, call: CALL, family: 'rose', size: 2.4, ...extra });
/** A blue cluster aside from the road, against the rock: it rings too, and lights the walls. */
const aside = (id, x, z, note, size = 2) => crystal(id, x, z, note, { family: 'blue', size });

/** The bore's row: six crystals going in, a phrase of the cave's theme when struck in order. */
export const ROW = [[118, -216.9, 2, 1.6], [121.5, -211.1, 3, 2], [125, -216.9, 4, 2.4], [128.5, -211.1, 2, 2.2], [132, -216.9, 5, 2.8], [136, -211.1, 4, 3.2]]
  .map(([x, z, note, size], i) => crystal(3001 + i, x, z, note, { size }));
/** At the gallery's door: the first one whose ring reaches the roost (its nearest bell wakes and comes to look). */
export const DOOR_CRYSTAL = crystal(3007, 144, -208.6, 6);

/**
 * The beam: daylight through a crack of the lake hall's vault (`SOURCE`, high on the east) falls on prism A; each
 * prism sends it where it faces (`facing` in degrees, 0 north, clockwise seen from above; a blow adds 45). A from 270
 * to 0 sends it north over the water to B; B from 225 to 315 sends it north-west through the dull crystal D (only the
 * hammer breaks it) into the seal E of the antechamber's door.
 */
export const BEAM = {
  source: { x: 170, z: -258, y: 34 },
  a: at(3020, 'prism', 150, -260, { facing: 270, note: 1, call: CALL }),
  b: at(3021, 'prism', 150, -276, { facing: 225, note: 6, call: CALL }),
  d: at(3022, 'dull', 140, -286),
  seal: { x: 136, z: -290, y: LAKE.y, r: 1.4, low: LAKE.y + .6, high: LAKE.y + 1.8 },
  /** The beam's height over the floor of the prisms. */
  height: 1.2
};

/** By the hammer, within 20 m: the cracked stone that shuts the tunnel's narrow mouth, and a column. */
export const HAMMER_TRY = {
  stone: at(3030, 'stone', 164.6, -242.2),
  column: at(3031, 'column', 168, -232)
};

/** The singing wall: cracked stone across the niche's door (the hammer only), a chord behind it. */
export const SONG_WALL = at(3032, 'wallstone', SONG.door.x, SONG.door.z);

/** The big crystal on the south shore: struck, its rings go out over the water and her ears wake over there. */
export const SHORE_CRYSTAL = crystal(3040, 158, -258.6, 0, { size: 3.8 });

/**
 * The seesaw on the crater's east shelf, its board along z: a load hangs over its south end on a rope tied by the
 * shelf's edge. Cut the rope, the load falls, and whoever stands on the north end flies up beside the upper mine.
 */
const SEESAW = { x: 192, z: -235 };
export const SWING = {
  seesaw: at(3050, 'seesaw', SEESAW.x, SEESAW.z, { axis: 'z', length: 8, width: 1.4 }),
  load: { id: 3051, kind: 'load', x: SEESAW.x, z: -238.4, y: SHELF.y + 6.5 },
  rope: at(3052, 'rope', 195.2, -239.6, { load: 3051, h: 1.4, path: [[195.2, SHELF.y + 1.4, -239.6], [192, SHELF.y + 9.1, -238.4], [192, SHELF.y + 7.7, -238.4]] })
};

/** Blue clusters aside: in the gallery's corners, round the crater's rim, on the lake's walls and the hall's door. */
export const ASIDE = [
  aside(3060, 141.5, -205.2, 7, 1.8), aside(3061, 171, -222.6, 5, 2.6), aside(3062, 166, -205.3, 6, 2.2),
  aside(3063, 186.2, -233, 3, 3), aside(3064, 166.4, -229.4, 1, 2), aside(3065, 183, -245.5, 4, 2.4),
  aside(3066, 118, -257.2, 6, 2.6), aside(3067, 174.2, -257.2, 2, 3.4), aside(3068, 117.5, -288.6, 5, 3.6),
  aside(3069, 131, -288.8, 7, 2.2), aside(3070, 133.6, -296.6, 3, 2)
];

/**
 * The crystals along the way, in groups with a rhythm, so that from every point of the road the next light is in view
 * (the driver's word after the first frames): rose on the road's side of the gallery, blue across from them; a little
 * phrase of three at each turn of the tunnel; the lake's shores and shelf; the far island. Every one of them rings.
 */
const GALLERY_ROSE = [144, 150.5, 157, 163.5, 170, 176].map((x, i) => crystal(3080 + i, x, -205.6, [5, 6, 7, 6, 5, 4][i], { size: [1.8, 2.6, 2, 3, 2.2, 2.8][i] }));
/** Two rose lights at the gallery's door to the crater: the way on is where the road's colour goes. */
const CRATER_DOOR = [crystal(3093, 167.4, -223.2, 6, { size: 2.4 }), crystal(3094, 182, -223.4, 5, { size: 2 })];
const GALLERY_BLUE = [141.5, 155, 161.5].map((x, i) => aside(3090 + i, x, -222.4, [1, 2, 3][i], [2.4, 1.8, 2.8][i]));
const TUNNEL_ROSE = [[160.6, -244.1, 3, 1.6], [154.6, -247, 4, 1.8], [146.6, -255.6, 5, 2]].map(([x, z, n, size], i) => crystal(3095 + i, x, z, n, { size }));
const LAKE_MORE = [
  crystal(3100, 121, -257.6, 2, { size: 2.6 }), crystal(3101, 127, -257.4, 3, { size: 1.8 }), aside(3102, 162, -257.2, 6, 2),
  aside(3103, 168.5, -257.4, 7, 2.6), aside(3104, 120, -288.8, 4, 2.4), aside(3105, 125.5, -289, 5, 3),
  crystal(3106, 146, -288.9, 6, { size: 2.2 }), crystal(3107, 152, -288.8, 7, { size: 2.8 }), aside(3108, 160, -288.9, 3, 3.2),
  aside(3109, 168, -278.4, 1, 2.2), crystal(3110, 131.6, -244, 1, { size: 1.8 }), aside(3111, 143.6, -237.4, 0, 2.6)
];

/** Dorn's echo: five crystals in his shaft, each its note and its sign on its faces (the picture draws the sign). */
export const ECHO = [[110.6, -261, 0, 'star'], [112.6, -256.9, 2, 'wave'], [114.6, -261, 4, 'drop'], [116.2, -256.9, 5, 'ring'], [109.9, -259, 7, 'moon']]
  .map(([x, z, note, sign], i) => ({ ...aside(3120 + i, x, z, note, 1.5), sign }));

/**
 * The Listener's hall: six columns between her two rings (r 7 and 12), each with a bell crystal grown round it a metre
 * over the floor, heard across the whole hall. Struck in the side, a bell calls her there (listener.js);
 * she smashes it. The angles (atan2 of z and x from the middle) keep the antechamber's mouth (about 56°) between two
 * columns.
 */
export const BELLS = [26, 86, 146, 206, 266, 326].map((deg, i) => {
  const a = deg * Math.PI / 180, column = { x: HALL.x + Math.cos(a) * 9.5, z: HALL.z + Math.sin(a) * 9.5, r: .8 };
  return crystal(3210 + i, column.x, column.z, [1, 3, 5, 2, 4, 6][i], { y: HALL.y + 1, size: 1.6, call: 30, column, fight: 'listener' });
});

export const THINGS = [
  ...ROW, DOOR_CRYSTAL, ...ASIDE, ...GALLERY_ROSE, ...CRATER_DOOR, ...GALLERY_BLUE, ...TUNNEL_ROSE, ...LAKE_MORE, ...ECHO, BEAM.a, BEAM.b, BEAM.d, HAMMER_TRY.stone, HAMMER_TRY.column, SONG_WALL, SHORE_CRYSTAL,
  SWING.seesaw, SWING.load, SWING.rope, ...BELLS
];

/** The road of the story (land.js ROAD_LINES): what falls on it crumbles into rubble. */
export const ROAD = {
  width: 3, lines: ROAD_LINES,
  // The story's own doors on the road: the seal (opened by the beam) and the cracked stone (by the hammer).
  gates: ['seal'], open: [3030],
  from: { x: 76, z: -208.5 },
  to: [
    { name: 'crater', x: 172, z: -236 },
    { name: 'shore', x: 146, z: -259 },
    { name: 'isleB', x: 152.4, z: -276 },
    { name: 'shelf', x: 144, z: -287 },
    { name: 'door', x: 136, z: -297 },
    { name: 'bowl', x: 128, z: -322 }
  ],
  bounds: { x0: 72, x1: 200, z0: -332, z1: -196 }
};

export const caveToys = { things: THINGS, fields: [], water: [DEEP], road: ROAD, bounds: { x0: 72, x1: 240, z0: -334, z1: -120 } };

export { CRATER };
