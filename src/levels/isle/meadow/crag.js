// The crag west of the court, as out/crag-path.png draws it: old sea rock in a few leaning masses of broad facets. A
// green shoulder of 12 m by the court with a gate at its foot; a south mass (22 m) and a west mass (34 m) that make the
// long back; the peak of 54 m behind them; the north mass (32 m) with the cleft and the fall in its east face; and the
// tongue, a round terrace of 46 m jutting north over the sea with air under it, the fire bowl on its north rim.
// The way: steps from the gate round the shoulder to the crack at its top's height, a jump over the crack to the south
// mass, a ledge round it, a natural bridge to the west mass, a ledge round that, then the narrow ledge cut along the
// peak's west and north faces (the keeper's broken arch, the goat) and the last steps onto the terrace.
// Plane x/z, y up; north is -z. Heights are the rules; tools/crag.py grows the rock round them (public/crag.glb).

import { clamp, mix, noise } from '../../../geometry.js';

const FLOOR = 1.6;

/** A mass: middle, radius of its top, top, sides, a turn, and `foot` its radius at the sea: the rock flares from
 *  its top down to its foot. `corners` the top's outline (a little uneven, so its faces differ). */
function stack(name, x, z, r, top, sides, turn, seed, foot = r) {
  const corners = Array.from({ length: sides }, (_, i) => {
    // Corners only ever pulled in, never out over the ramps that hug the stack.
    const a = turn + (i + (noise(seed * .7, i * 2.1) - .5) * .5) / sides * Math.PI * 2, k = Math.min(1.03, 1 + (noise(seed + i * 1.7, seed * .3) - .5) * .44);
    return [x + Math.cos(a) * r * k, z + Math.sin(a) * r * k];
  });
  return { name, x, z, r, top, corners, foot };
}
export const STACKS = [
  stack('shoulder', -33, -15, 9, 12, 9, .2, 3, 12),
  stack('south', -54, -4, 10, 22, 8, .5, 11, 15),
  stack('west', -71, -21, 9.5, 34, 8, .1, 17, 15),
  stack('north', -46, -27, 8, 32, 8, .4, 29, 12),
  stack('peak', -60, -36, 8.5, 54, 9, .35, 23, 18),
  stack('terrace', -45.4, -33.4, 5.2, 46, 14, 0, 31)
];
/** The terrace of the bowl: the crag's top for the rules (the peak behind it is higher, and no way leads there). */
export const HIGH = STACKS[5];
/** The bounds of the crag and its paths, for the pictures and the land. */
export const CRAG = { x: -48, z: -22, top: HIGH.top, peak: STACKS[4].top, x0: -80, x1: -20, z0: -52, z1: 8 };

/** Whether (x, z) is inside a polygon of corners. */
function inside(corners, x, z) {
  let hit = false;
  for (let i = 0, j = corners.length - 1; i < corners.length; j = i++) {
    const [xi, zi] = corners[i], [xj, zj] = corners[j];
    if ((zi > z) !== (zj > z) && x < (xj - xi) * (z - zi) / (zj - zi) + xi) hit = !hit;
  }
  return hit;
}

// The cleft in the north mass's east face, where the spring comes out and falls; the grotto at its foot.
export const CLEFT = { x: -38, z: -27.5, r: 1.25 };
export const POOL = { x: -32.4, z: -27.6, r: 2.4, y: .55, water: .95 };
export const FALL = { x: -38, z: -27.3, top: 31, width: 1.9 };
export const GROTTO = { x: -38.2, z: -27.6, y: 1.2, r: 1.2 };

/** A ramp: points [x, z, y] along it, its half width. */
const ramp = (points, half = .95) => ({ points, half });
/** How far from a mass's middle its rock reaches at height y: its top's radius at the top, its foot's at the sea. */
export const reach = (s, y) => s.r + (s.foot - s.r) * clamp(1 - y / s.top, 0, 1);
/** A ledge wound round a mass, cut into its face, from angle `from` to `to`, rising from y0 to y1; `off` is how far
 *  its middle lies out from the face (less than zero: cut in). */
const wind = (s, from, to, y0, y1, n = 14, off = -.3) => Array.from({ length: n + 1 }, (_, i) => {
  const a = mix(from, to, i / n), y = mix(y0, y1, i / n), r = reach(s, y) + off;
  return [s.x + Math.cos(a) * r, s.z + Math.sin(a) * r, y];
});
const [SHOULDER, SOUTH, WEST, NORTH, PEAK] = STACKS;
const toWest = wind(WEST, .48, 3.6, SOUTH.top, WEST.top, 20);
const rim = (s, to, y) => { const a = Math.atan2(to[1] - s.z, to[0] - s.x); return [s.x + Math.cos(a) * s.r * .92, s.z + Math.sin(a) * s.r * .92, y]; };
const southRim = rim(SOUTH, toWest[0], SOUTH.top);
export const RAMPS = [
  // From the gate at the ledge's end, steps round the shoulder's east and south to the crack in its south-west, at
  // the height of its top. (No ledge passes over another: the land is one height at each point.)
  ramp(wind(SHOULDER, -.9, 2.62, FLOOR, SHOULDER.top, 26)),
  // From the grotto's way off the ledge, under the cleft between the shoulder and the north mass, at the sea.
  ramp([[-24.8, -23.8, FLOOR], [-27.4, -25.4, 1.5], [-30, -26.5, 1.4], [-34.5, -27.4, 1.25], [-37.6, -27.6, 1.2]], .85),
  // Over the crack (one jump), round the south mass by the open sea to its top.
  ramp(wind(SOUTH, -.49, 4.2, SHOULDER.top, SOUTH.top, 24)),
  // The natural bridge from the south mass's top over the saddle to the west mass's ledge.
  ramp([southRim, southRim.map((v, i) => (v + toWest[0][i]) / 2), toWest[0]], 1),
  // Round the west mass, over the sunset sea, to its top.
  ramp(toWest),
  // The narrow ledge cut along the peak's west and north faces over the open sea, past the broken arch, onto the
  // terrace from the north-west.
  ramp(wind(PEAK, 2.27, 6.42, WEST.top, HIGH.top, 28), .8)
];
/** The crack between the shoulder's way and the south mass's ledge: the one jump of the way (2.2 m, at 12 m). */
export const GAP = { from: RAMPS[0].points.at(-1).slice(0, 2), to: RAMPS[2].points[0].slice(0, 2), y: SHOULDER.top };
const onLedge = ([x, z, y]) => ({ x, z, y });
/** The keeper's broken arch over the narrow ledge, and the narrowest place of the way, where the goat waits. */
export const ARCH = onLedge(RAMPS[5].points[14]);
export const NARROW = onLedge(RAMPS[5].points[9]);

/** How far (x, z) is from a ramp's line, and its height there. */
function along(points, x, z) {
  let gap = Infinity, y = 0;
  for (let i = 1; i < points.length; i++) {
    const [ax, az, ay] = points[i - 1], [bx, bz, by] = points[i], dx = bx - ax, dz = bz - az;
    const t = clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz), 0, 1);
    const far = Math.hypot(x - ax - dx * t, z - az - dz * t);
    if (far < gap) { gap = far; y = mix(ay, by, t); }
  }
  return { gap, y };
}

/** Whether a point is near the crag at all: the land asks only there. */
export const nearCrag = (x, z) => x > CRAG.x0 && x < CRAG.x1 && z > CRAG.z0 && z < CRAG.z1;

/** The crag's land at (x, z): a ramp where it runs, a stack's top inside its outline, else null (the sea). */
export function crag(x, z) {
  if (!nearCrag(x, z)) return null;
  let best = null;
  for (const s of STACKS) {
    if (Math.hypot(x - s.x, z - s.z) > s.r * 1.2 || !inside(s.corners, x, z)) continue;
    // The cleft cuts the high stack's east face from its foot: the grotto's floor is in it.
    if (s === NORTH && Math.hypot(x - CLEFT.x, z - CLEFT.z) < CLEFT.r) { best = Math.max(best ?? -Infinity, GROTTO.y); continue; }
    best = Math.max(best ?? -Infinity, s.top);
  }
  for (const r of RAMPS) {
    const { gap, y } = along(r.points, x, z);
    if (gap < r.half && (best === null || y > best)) best = y;
  }
  if (best !== null) return best;
  // The pool under the fall is shallow: one wades in it.
  if (Math.hypot(x - POOL.x, z - POOL.z) < POOL.r) return POOL.y;
  return null;
}

/** The goat's way: every ramp end to end, as x, z, height points. */
export const GOAT_PATH = RAMPS.filter((_, i) => i !== 1).flatMap(r => r.points);
/** Where the path rests: the shoulder, the south and west masses, and the terrace. */
export const RESTS = STACKS.filter(s => s !== PEAK && s !== NORTH).map(s => ({ x: s.x, z: s.z, y: s.top, name: s.name }));
/** The fire bowl on the terrace's north rim (the first flight's numbers start here). */
export const BOWL = { x: -45.6, z: -35.9, y: HIGH.top, r: 1.6 };
/** How far the nearest ramp is (for the path's paint). */
export function rampGap(x, z) {
  if (!nearCrag(x, z)) return Infinity;
  let best = Infinity;
  for (const r of RAMPS) best = Math.min(best, along(r.points, x, z).gap);
  return best;
}
