// The cave's things (rules in src/toys.js): crystals that ring with a note, the two prisms and the dull crystal of the
// beam, the cracked stone and the column by the hammer, the singing wall, the seesaw to the upper mine. Data only.
// Ids 3000-3999 (IDS); ids are kept for good: never reuse one.
import { CRATER, DEEP, LAKE, ROAD_LINES, SHELF, SONG, land } from './land.js';

const on = (x, z) => land(x, z) ?? LAKE.y;
const at = (id, kind, x, z, extra = {}) => ({ id, kind, x, z, y: extra.y ?? on(x, z), ...extra });

/**
 * The notes: a pentatonic scale over two octaves, 0 the lowest. A crystal's colour follows its note (low blue, high
 * pale pink) and so does its sign on its faces, so a tune reads without sound (view and sound read `note`).
 */
export const NOTES = 8;
/** How far a crystal of the cave is heard when it rings (cave/noise.js): its call, as the plan's table. */
const CALL = 14;
const crystal = (id, x, z, note, extra = {}) => at(id, 'crystal', x, z, { note, call: CALL, ...extra });

/** The bore's row: six crystals going in, a phrase of the cave's theme when struck in order. */
export const ROW = [[118, -216.6, 2], [121.5, -211.4, 3], [125, -216.6, 4], [128.5, -211.4, 2], [132, -216.6, 5], [136, -211.4, 4]]
  .map(([x, z, note], i) => crystal(3001 + i, x, z, note));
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
export const SHORE_CRYSTAL = crystal(3040, 158, -258.6, 0);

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

export const THINGS = [
  ...ROW, DOOR_CRYSTAL, BEAM.a, BEAM.b, BEAM.d, HAMMER_TRY.stone, HAMMER_TRY.column, SONG_WALL, SHORE_CRYSTAL,
  SWING.seesaw, SWING.load, SWING.rope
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
