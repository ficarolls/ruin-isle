// The crag west of the court: old sea rock of leaning slabs (the rock of tools/rock), the lowest by the court, the lip
// with the fire bowl (46 m) reaching out over the sea. The goat's path climbs as the painting shows it, seen whole from
// the path: a ledge from the court's breach, a ramp round the low slab to its grassy top, a step over the crack to the
// south stack and up it, west along the arch's top (the bridge over the arch) and up the middle slab's face to its top
// (the west rest), then across the lip's face as a ledge, up onto the lip and along it to the bowl. Each rest is a shelf
// where the path rests and a new side of the isle shows. Under the lip's root a cleft opens toward the path; the
// waterfall comes out of it into a pool, and behind the fall is a grotto, reached at the sea north of the low slab.
// Plane x/z, y up; north is -z. Heights are the rules; the pictures draw the same (stages/isle/meadow/full/crag.js).

import { clamp, mix, noise } from '../../../geometry.js';
import { ROCK_MAP } from './rockmap.js';

const FLOOR = 1.6;

/** A stack: middle, radius, top, sides, a turn; `corners` its outline (a little uneven, so its faces differ). */
function stack(name, x, z, r, top, sides, turn, seed) {
  const corners = Array.from({ length: sides }, (_, i) => {
    // Corners only ever pulled in, never out over the ramps that hug the stack.
    const a = turn + (i + (noise(seed * .7, i * 2.1) - .5) * .5) / sides * Math.PI * 2, k = Math.min(1.03, 1 + (noise(seed + i * 1.7, seed * .3) - .5) * .44);
    return [x + Math.cos(a) * r * k, z + Math.sin(a) * r * k];
  });
  return { name, x, z, r, top, corners };
}
export const STACKS = [
  stack('low', -31.5, -20.5, 6.2, 12, 9, .2, 3),
  stack('south', -43, -10.5, 5.6, 24, 8, .5, 11),
  stack('west', -72.4, -6.5, 5.4, 34, 8, .1, 17),
  stack('high', -45, -31.5, 7.2, 46, 10, .35, 23)
];
export const HIGH = STACKS[3];
/** The bounds of the crag and its paths, for the pictures and the land. */
export const CRAG = { x: -45, z: -22, top: HIGH.top, x0: ROCK_MAP.x0, x1: ROCK_MAP.x0 + ROCK_MAP.nx - 1, z0: ROCK_MAP.z0, z1: ROCK_MAP.z0 + ROCK_MAP.nz - 1 };

// The rock off the way (rockmap.js): its top every metre, read between the four nearest points. Where any of the four
// has no rock, the nearest one decides, so a cliff's edge stays a sharp edge and not a ramp into the sea.
const ROCK = (() => {
  const raw = typeof atob === 'function' ? Uint8Array.from(atob(ROCK_MAP.data), c => c.charCodeAt(0)) : Buffer.from(ROCK_MAP.data, 'base64');
  return new Int16Array(raw.buffer, raw.byteOffset, raw.byteLength / 2);
})();
/** Whether the picture's rock stands up to about `y` at (x, z) (within 1.5 m under it), within half a metre. */
function rockAt(x, z, y) {
  for (const [dx, dz] of [[0, 0], [.5, 0], [-.5, 0], [0, .5], [0, -.5]]) { const r = rockTop(x + dx, z + dz); if (r !== null && r > y - 1.5) return true; }
  return false;
}
/** The rock's top at (x, z) by the map, or null. */
export function rockTop(x, z) {
  const { x0, z0, nx, nz, step } = ROCK_MAP, fx = (x - x0) / step, fz = (z - z0) / step;
  if (fx < 0 || fz < 0 || fx > nx - 1 || fz > nz - 1) return null;
  const i = Math.min(nx - 2, Math.floor(fx)), j = Math.min(nz - 2, Math.floor(fz)), u = fx - i, v = fz - j;
  const a = ROCK[j * nx + i], b = ROCK[j * nx + i + 1], c = ROCK[(j + 1) * nx + i], d = ROCK[(j + 1) * nx + i + 1];
  if (a === -32768 || b === -32768 || c === -32768 || d === -32768) {
    const near = ROCK[(j + (v > .5 ? 1 : 0)) * nx + i + (u > .5 ? 1 : 0)];
    return near === -32768 ? null : near / 10;
  }
  return (a * (1 - u) * (1 - v) + b * u * (1 - v) + c * (1 - u) * v + d * u * v) / 10;
}

/** Whether (x, z) is inside a polygon of corners. */
function inside(corners, x, z) {
  let hit = false;
  for (let i = 0, j = corners.length - 1; i < corners.length; j = i++) {
    const [xi, zi] = corners[i], [xj, zj] = corners[j];
    if ((zi > z) !== (zj > z) && x < (xj - xi) * (z - zi) / (zj - zi) + xi) hit = !hit;
  }
  return hit;
}

// The cleft in the face under the lip's root, opening toward the path, where the spring comes out and falls; the grotto
// at its foot (all four moved together, 12 m west of the high stack's east face where they were).
export const CLEFT = { x: -47.24, z: -21.9, r: 1.25 };
export const POOL = { x: -44.44, z: -20.1, r: 2.4, y: .55, water: .95 };
export const FALL = { x: -47.24, z: -21.7, top: 25, width: 1.9 };
export const GROTTO = { x: -47.44, z: -22, y: 1.2, r: 1.2 };

/** A ramp: points [x, z, y] along it, its half width (2.7 m across: 2 m for the feet, a hand's breadth at each edge). */
const ramp = (points, half = 1.35) => ({ points, half });
const round = (s, from, to, r, y0, y1, n = 14) => Array.from({ length: n + 1 }, (_, i) => {
  const a = mix(from, to, i / n);
  return [s.x + Math.cos(a) * r, s.z + Math.sin(a) * r, mix(y0, y1, i / n)];
});
const [LOW, SOUTH, WEST] = STACKS;
// Where a ramp meets a stack's top it runs on into it, so an outline pulled in at a corner leaves no gap.
const into = (s, a, y) => [s.x + Math.cos(a) * s.r * .55, s.z + Math.sin(a) * s.r * .55, y];
export const RAMPS = [
  // Round the low stack from the ledge, past its south side, to its top on the south-west.
  ramp([...round(LOW, -.3, 2.25, 7.15, FLOOR, LOW.top), into(LOW, 2.25, LOW.top)]),
  // The grotto's way off the ledge, at the sea north of the low stack (clear of the high stack's top), to the cleft.
  ramp([[-24.8, -23.8, FLOOR], [-28.4, -28.1, 1.5], [-34.2, -27.7, 1.4], [-39.6, -24.8, 1.3], [-44.5, -22.4, 1.2], [-46.9, -21.8, 1.2]], .85),
  // The step over the crack from the low stack's top, then round the south stack's east, south and west to its top.
  ramp([into(LOW, 2.6, LOW.top), ...round(SOUTH, -.75, 3.35, 6.6, LOW.top, SOUTH.top, 16), into(SOUTH, 3.35, SOUTH.top)]),
  // Off the south top to the west, out round the ramp below it, then west along the arch's top (the bridge over the
  // arch) and up the middle slab's face, past the west rest and back onto it from the west: 50 m for 10 m.
  ramp([into(SOUTH, 3.75, SOUTH.top), [-51.14, -15.59, 25.3], [-52.8, -10.58, 26.35], [-51.91, -5.14, 27.44], [-52.82, -2.93, 27.92],
    [-57.99, 0.12, 29.11], [-63.68, 0.15, 30.25], [-69.12, 0.61, 31.33], [-74.37, 1.42, 32.39],
    [-78.4, 1.34, 33.19], [-75.93, -1.88, 34], into(WEST, 2.22, WEST.top)]),
  // From the west rest across the lip's face, a ledge open to the path, up onto the lip and along it to the high top.
  ramp([into(WEST, -1.03, WEST.top), [-69.41, -11.49, 34], [-67.35, -14.94, 35.85], [-65.02, -21.11, 38.89], [-60.61, -25.56, 41.78], [-55.49, -28.7, 44.55], [-52.45, -29.51, HIGH.top], into(HIGH, 2.88, HIGH.top)])
];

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

/**
 * The narrow way under (x, z): the ramp it is on, how far from its middle line, the unit way along it (tx, tz, rising
 * with the points) and the unit way out from its middle (nx, nz). Null off every ramp.
 */
export function rampAt(x, z) {
  if (!nearCrag(x, z)) return null;
  let best = null;
  for (const r of RAMPS) for (let i = 1; i < r.points.length; i++) {
    const [ax, az] = r.points[i - 1], [bx, bz] = r.points[i], dx = bx - ax, dz = bz - az, l = Math.hypot(dx, dz) || 1;
    const t = clamp(((x - ax) * dx + (z - az) * dz) / (l * l), 0, 1);
    const ox = x - ax - dx * t, oz = z - az - dz * t, gap = Math.hypot(ox, oz);
    if (gap >= r.half || best && gap >= best.gap) continue;
    const tx = dx / l, tz = dz / l, side = ox * -tz + oz * tx >= 0 ? 1 : -1;
    best = { ramp: r, half: r.half, gap, tx, tz, nx: -tz * side, nz: tx * side };
  }
  return best;
}

/** Whether a point is near the crag at all: the land asks only there. */
export const nearCrag = (x, z) => x > CRAG.x0 && x < CRAG.x1 && z > CRAG.z0 && z < CRAG.z1;

/**
 * The crag's land at (x, z): a ramp where it runs, a stack's top inside its outline, the cleft's grotto, the pool; off
 * those the rock's own top (rockmap.js) unless `rock` is false; else null (the sea).
 */
export function crag(x, z, rock = true) {
  if (!nearCrag(x, z)) return null;
  let best = null;
  // The cleft under the lip's root: the grotto's floor is in it.
  if (Math.hypot(x - CLEFT.x, z - CLEFT.z) < CLEFT.r) best = GROTTO.y;
  for (const s of STACKS) {
    if (Math.hypot(x - s.x, z - s.z) > s.r * 1.2 || !inside(s.corners, x, z)) continue;
    // A rest is level only where the picture's rock carries it: past the rock's edge its outline is air.
    if (!rockAt(x, z, s.top)) continue;
    best = Math.max(best ?? -Infinity, s.top);
  }
  for (const r of RAMPS) {
    const { gap, y } = along(r.points, x, z);
    if (gap < r.half && (best === null || y > best)) best = y;
  }
  if (best !== null) return best;
  // The pool under the fall is shallow: one wades in it.
  if (Math.hypot(x - POOL.x, z - POOL.z) < POOL.r) return POOL.y;
  return rock ? rockTop(x, z) : null;
}

/** The goat's way: every ramp end to end, as x, z, height points. */
export const GOAT_PATH = RAMPS.filter((_, i) => i !== 1).flatMap(r => r.points);
/** Where the path rests: the tops of the three lower stacks, and the bowl's. */
export const RESTS = STACKS.map(s => ({ x: s.x, z: s.z, y: s.top, name: s.name }));
/**
 * The bowl's broken parapet towards the sea: blocks on a ring of 4.5 m, a gap towards the Hearth (north) for the leap,
 * the side toward the meadow and the way's arrival open, some fallen. The picture lays these blocks; the rules make each one a solid.
 */
export function parapet() {
  const out = [], hearth = Math.atan2(-180 - BOWL.z, 0 - BOWL.x), meadow = Math.atan2(.88, .48);
  // and where the way comes up onto the top: the ramp's last metres
  const [ex, ez] = RAMPS[4].points.at(-2), arrive = Math.atan2(ez - BOWL.z, ex - BOWL.x);
  for (let i = 0; i < 26; i++) {
    const a = i / 26 * Math.PI * 2, off = d => Math.abs(Math.atan2(Math.sin(a - d), Math.cos(a - d)));
    const h = Math.sin(i * 12.9898 + 4.1) * 43758.5453, k = h - Math.floor(h);
    if (off(hearth) < .38 || off(meadow) < .7 || off(arrive) < .6 || k < .25) continue;
    out.push({ x: BOWL.x + Math.cos(a) * 4.5, z: BOWL.z + Math.sin(a) * 4.5, a, tall: .45 + (k - .25) / .75 * .5 });
  }
  return out;
}
/** The fire bowl on the high top's rim toward the meadow. */
// On the high top, near its front edge toward the meadow and on the rock (the top drops to the lower ledge 2 to 4 m
// south of it): from the path its outline stands against the sky over the edge, on a low drum of court stone.
export const BOWL = { x: HIGH.x - 2, z: HIGH.z - 2, y: HIGH.top, r: 1.6 };
/** How far the nearest ramp is (for the path's paint). */
export function rampGap(x, z) {
  if (!nearCrag(x, z)) return Infinity;
  let best = Infinity;
  for (const r of RAMPS) best = Math.min(best, along(r.points, x, z).gap);
  return best;
}

// ---------------------------------------------------------------- what the rock gives the rest of the meadow
// The rock of the isle-crag lane will be wider and lower, leaning; it fills in these, and nothing else needs to change.
/** Where the ledge from the court's breach meets the rock: its west end. */
export const LEDGE_WEST = -26;
/** Where grass grows on the rock (its shelves), 0..1, or null to let the meadow decide from height and slope. */
export const shelves = null;
const STEEP = { probe: .25, most: .6 };
/**
 * The rock's slope under (x, z) where it is steeper than 45° but still a slope (not a sheer wall): the way down as
 * { gx, gz } (a unit vector) and its steepness (rise over run). Null on flat rock, on a wall's foot, off the rock.
 */
export function cragSteep(x, z) {
  if (!nearCrag(x, z)) return null;
  const p = STEEP.probe, c = crag(x, z), e = crag(x + p, z), w = crag(x - p, z), n = crag(x, z - p), s = crag(x, z + p);
  if ([c, e, w, n, s].some(v => v === null)) return null;
  // A jump of more than STEEP.most metres between probes is a wall, not a slope: walls stop, they do not slide.
  if ([e, w, n, s].some(v => Math.abs(v - c) > STEEP.most)) return null;
  const gx = (e - w) / (2 * p), gz = (s - n) / (2 * p), slope = Math.hypot(gx, gz);
  return slope > 1 ? { gx: -gx / slope, gz: -gz / slope, slope } : null;
}
