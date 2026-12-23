// The Fire Crag west of the court, as out/crag-path.png draws it: a few great slabs of old sea rock leaning the same
// way, the long back rising to the peak (54 m), the tongue jutting north over the sea with the terrace and the fire
// bowl at 46 m, the cleft with the fall, the green shoulder that the meadow walks into. tools/crag.py builds it.
// The way up is cut into the rock (crag-way.js): there a hero stands at exactly the way's heights. Elsewhere the land
// is the rock as built, read from the grid crag.py samples from its mesh (crag-grid.json, one height per point);
// where the rock is steeper than 45 degrees, `cragSteep` says so (no one stands there).
// Plane x/z, y up; north is -z.

import { clamp, mix } from '../../../geometry.js';
import GRID from './crag-grid.json' with { type: "json" };
import { ARCH, BOWL, CLEFT, CRAG, FALL, GAP, GATE, GROTTO, NARROW, POOL, RAMPS, RESTS, TERRACE } from './crag-way.js';

export { ARCH, BOWL, CLEFT, CRAG, FALL, GAP, GATE, GROTTO, NARROW, POOL, RAMPS, RESTS, TERRACE };
/** The crag's top for the rules: the terrace of the bowl. */
export const HIGH = TERRACE;
/** The way's rests as the stacks the land and the pictures know (each a small round of its height). */
export const STACKS = RESTS.map(r => ({ ...r, top: r.y, r: r.name === 'terrace' ? TERRACE.r : 2.5 }));

/** How far (x, z) is from a ramp's line, and its height there. Past its two ends a ramp is not: where one ramp
 *  goes on from another, the next one's own strip is there, and elsewhere the rock itself. */
function along(points, x, z) {
  let gap = Infinity, y = 0;
  for (let i = 1; i < points.length; i++) {
    const [ax, az, ay] = points[i - 1], [bx, bz, by] = points[i], dx = bx - ax, dz = bz - az;
    const s = ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz);
    if ((i === 1 && s < 0) || (i === points.length - 1 && s > 1)) continue;
    const t = clamp(s, 0, 1);
    const far = Math.hypot(x - ax - dx * t, z - az - dz * t);
    if (far < gap) { gap = far; y = mix(ay, by, t); }
  }
  return { gap, y };
}

/** The rock's own height at (x, z) from the grid, or null where there is none (the sea). */
export function rock(x, z) {
  const i = (x - GRID.x0) / GRID.step, j = (z - GRID.z0) / GRID.step, i0 = Math.floor(i), j0 = Math.floor(j);
  if (i0 < 0 || j0 < 0 || i0 >= GRID.w - 1 || j0 >= GRID.d - 1) return null;
  const h = (a, b) => GRID.h[(j0 + b) * GRID.w + i0 + a];
  const q = [h(0, 0), h(1, 0), h(0, 1), h(1, 1)];
  if (q.some(v => v === null)) return null;
  const fi = i - i0, fj = j - j0;
  return mix(mix(q[0], q[1], fi), mix(q[2], q[3], fi), fj) / 10;
}

/** Whether the rock at (x, z) is too steep to stand on (over 45 degrees): one slides from there. */
export function cragSteep(x, z) {
  const a = rock(x - .5, z), b = rock(x + .5, z), c = rock(x, z - .5), d = rock(x, z + .5);
  if ([a, b, c, d].some(v => v === null)) return false;
  return Math.hypot(b - a, d - c) > 1;
}

/** Whether a point is near the crag at all: the land asks only there. */
export const nearCrag = (x, z) => x > CRAG.x0 && x < CRAG.x1 && z > CRAG.z0 && z < CRAG.z1;

/** Whether (x, z) is in the crack across the ledge: there is nothing to stand on but the sea far below. */
function inGap(x, z) {
  const [a, b] = [RAMPS[2].points[1], RAMPS[2].points[2]], dx = b[0] - a[0], dz = b[1] - a[1], len = Math.hypot(dx, dz);
  const u = ((x - GAP.x) * dx + (z - GAP.z) * dz) / len, v = (-(x - GAP.x) * dz + (z - GAP.z) * dx) / len;
  return Math.abs(u) < GAP.along / 2 && Math.abs(v) < GAP.across / 2;
}

/** The crag's land at (x, z): the way where it runs, else the rock as built, else null (the sea). */
export function crag(x, z) {
  if (!nearCrag(x, z)) return null;
  if (inGap(x, z)) return null;
  let best = null;
  for (const r of RAMPS) {
    const { gap, y } = along(r.points, x, z);
    if (gap < r.half && (best === null || y > best)) best = y;
  }
  if (best !== null) return best;
  const y = rock(x, z);
  if (y !== null && y > -1) return y;
  // The pool under the fall is shallow: one wades in it.
  if (Math.hypot(x - POOL.x, z - POOL.z) < POOL.r) return POOL.y;
  return null;
}

/** The goat's way: every ramp end to end but the grotto's, as x, z, height points. */
export const GOAT_PATH = RAMPS.filter((_, i) => i !== 1).flatMap(r => r.points);
/** How far the nearest ramp is (for the path's paint). */
export function rampGap(x, z) {
  if (!nearCrag(x, z)) return Infinity;
  let best = Infinity;
  for (const r of RAMPS) best = Math.min(best, along(r.points, x, z).gap);
  return best;
}
