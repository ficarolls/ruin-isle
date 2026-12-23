// The way up the Fire Crag, cut into its rock (tools/crag.py grows the rock as out/crag-path.png draws it and cuts
// this way into it; crag.js reads the rest of the rock from the grid that tool writes). Plane x/z, y up; north is -z.
// Each ramp: points [x, z, y] along its middle and its half width; a hero stands exactly at these heights.

const FLOOR = 1.6;

/** A ramp: points [x, z, y] along it, its half width. */
const ramp = (points, half = .95) => ({ points, half });

export const RAMPS = [
  // From the gate at the meadow's edge, steps over the green shoulder to its crest under the middle mass.
  ramp([[-17, -21, FLOOR], [-22, -22, 3.5], [-27, -23, 5.5], [-32, -24, 7.5], [-37, -24, 9.5], [-41, -23.5, 11],
    [-44.5, -22.5, 12.2]], 1.1),
  // At the foot of the cleft mass, along the shore under the shoulder to the grotto behind the fall.
  ramp([[-17, -21, FLOOR], [-21, -27, 1.5], [-26, -32, 1.4], [-30.5, -34.5, 1.3], [-34, -35, 1.2]], .85),
  // The ledge cut up the middle mass's east face (the crack across it is the one jump), round its south to its back.
  ramp([[-44.5, -22.5, 12.2], [-46.2, -20.5, 13], [-46.3, -17.5, 14.5], [-46.4, -14.5, 16], [-47.5, -12, 17.5],
    [-51, -10.8, 19.5], [-54.5, -11.8, 21.5], [-57, -14.5, 23]]),
  // Over the middle mass's back and the natural bridge across the saddle to the low end of the long back.
  ramp([[-57, -14.5, 23], [-59.5, -16.5, 23], [-64.5, -17.5, 22.5], [-70, -18, 22.5]], 1),
  // Up the long back's broad steps to the shelf under the peak.
  ramp([[-70, -18, 22.5], [-72.5, -20.5, 25], [-74, -24, 28.5], [-74.5, -27.5, 32], [-72.5, -30, 33.5]]),
  // The narrow ledge cut round the peak's west and north faces over the sea, past the keeper's broken arch, over the
  // neck to the terrace.
  ramp([[-72.5, -30, 33.5], [-72.6, -33, 35], [-70.6, -36, 36.5], [-67.5, -38.4, 38], [-64, -40.8, 39.6],
    [-60.5, -42.8, 41.2], [-56.5, -43.4, 42.6], [-52.5, -41.5, 44.4], [-49, -39, 46]], .8)
];
/** The crack across the ledge up the middle mass: the one jump of the way (2.2 m across, at 14.5 m). */
export const GAP = { x: -46.3, z: -17.5, along: 2.2, across: 7, y: 14.5 };
/** The terrace on the tongue: the crag's top for the rules (the peak behind it is higher; no way leads there). */
export const TERRACE = { name: 'terrace', x: -45.4, z: -35.2, r: 7, top: 46 };
/** The fire bowl on the terrace's north rim (the first flight's numbers start here). */
export const BOWL = { x: -45.6, z: -35.9, y: TERRACE.top, r: 1.6 };
/** The cleft in the cleft mass's east face, where the spring comes out and falls; the pool and the grotto. */
export const CLEFT = { x: -35.5, z: -35, r: 1.25 };
export const FALL = { x: -35, z: -35, top: 31, width: 1.9 };
export const POOL = { x: -31.5, z: -35.5, r: 2.4, y: .55, water: .95 };
export const GROTTO = { x: -35.8, z: -35, y: 1.2, r: 1.2 };
const onLedge = ([x, z, y]) => ({ x, z, y });
/** The keeper's broken arch over the narrow ledge, and the narrowest place of the way, where the goat waits. */
export const ARCH = onLedge(RAMPS[5].points[4]);
export const NARROW = onLedge(RAMPS[5].points[5]);
/** The gate at the foot, where the meadow walks into the shoulder. */
export const GATE = onLedge(RAMPS[0].points[1]);
/** Where the way rests: the shoulder's crest, the middle mass's back, the shelf under the peak, the terrace. */
export const RESTS = [
  { name: 'shoulder', x: -44.5, z: -22.5, y: 12.2 },
  { name: 'middle', x: -57, z: -14.5, y: 23 },
  { name: 'shelf', x: -72.5, z: -30, y: 33.5 },
  { name: 'terrace', x: TERRACE.x, z: TERRACE.z, y: TERRACE.top }
];
/** The crag for the eye (its top: the terrace, its middle and its flat) and its bounds, for the pictures and the land. */
export const CRAG = { x: TERRACE.x, z: TERRACE.z, flat: TERRACE.r, top: TERRACE.top, peak: 54, x0: -94, x1: -10, z0: -56, z1: 4 };
