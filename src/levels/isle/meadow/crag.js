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

/**
 * A ramp: points [x, z, y, half?] along it, and its half width (2.7 m across: 2 m for the feet, a hand's breadth at each
 * edge). A point may widen it (its fourth number): at a bend the way is a wider rest, so a run does not carry him off.
 */
const ramp = (points, half = 1.35) => ({ points, half });
/**
 * Points round a stack from angle `from` to `to` at radius r, rising from y0 to y1; level for its first `head` metres and
 * its last `tail` metres, so it meets a rest or another ramp at that one's height over a run, not at a step.
 */
const round = (s, from, to, r, y0, y1, n = 14, head = 0, tail = 0) => {
  const long = Math.abs(to - from) * r;
  return Array.from({ length: n + 1 }, (_, i) => {
    const a = mix(from, to, i / n), d = long * i / n;
    return [s.x + Math.cos(a) * r, s.z + Math.sin(a) * r, mix(y0, y1, clamp((d - head) / (long - head - tail), 0, 1))];
  });
};
const [LOW, SOUTH, WEST] = STACKS;
// Where a ramp meets a stack's top it runs on into it, so an outline pulled in at a corner leaves no gap.
const into = (s, a, y) => [s.x + Math.cos(a) * s.r * .55, s.z + Math.sin(a) * s.r * .55, y];
export const RAMPS = [
  // The ledge out of the breach, from the wall's outer face, at the court's floor and as wide as the ledge (2.8 m); then
  // round the low stack past its south side to its top on the south-west: level for its first 2.5 m (the turn off the
  // ledge) and its last 1.8 m.
  ramp([[-14.4, -23, FLOOR, 1.4], [-21.2, -23.2, FLOOR, 1.4], ...round(LOW, -.45, 2.25, 7.15, FLOOR, LOW.top, 15, 2.5, 1.8), into(LOW, 2.25, LOW.top)]),
  // The grotto's way off the ledge, at the sea north of the low stack (clear of the high stack's top), to the cleft.
  ramp([[-24.8, -23.8, FLOOR], [-28.4, -28.1, 1.5], [-34.2, -27.7, 1.4], [-39.6, -24.8, 1.3], [-44.5, -22.4, 1.2], [-46.9, -21.8, 1.2]], .85),
  // The step over the crack from the low stack's top, then round the south stack's east, south and west to its top:
  // level where it leaves the low top beside the first ramp's end (3.6 m), and for its last 2.2 m onto the south top.
  ramp([into(LOW, 2.6, LOW.top), ...round(SOUTH, -.75, 3.35, 6.6, LOW.top, SOUTH.top, 16, 3.6, 2.2), into(SOUTH, 3.35, SOUTH.top)]),
  // Off the south top to the west, level until clear of the ramp up (3.4 m), out round the ramp below it (a wide level
  // turn), then west along the arch's top (the bridge over the arch) and up the middle slab's face, past the west rest
  // (a wide level turn back) and onto it from the west: 50 m for 10 m.
  ramp([into(SOUTH, 3.75, SOUTH.top), [-48.39, -13.96, SOUTH.top], [-50.0, -14.91, 24.6], [-51.14, -15.59, 24.6, 2.1], [-51.6, -14.2, 24.6],
    [-52.6, -13.0, 24.8], [-53.4, -10.5, 26.35], [-52.5, -5.1, 27.44], [-52.82, -2.93, 27.92],
    [-57.99, 0.12, 29.11], [-63.68, 0.15, 30.25], [-69.12, 0.61, 31.33], [-74.37, 1.42, 33.4],
    [-78.4, 1.34, 33.7, 2.1], [-75.93, -1.88, 34], into(WEST, 2.22, WEST.top)]),
  // From the west rest across the lip's face, a ledge open to the path, up onto the lip and along it to the high top.
  ramp([into(WEST, -1.03, WEST.top), [-69.41, -11.49, 34], [-67.35, -14.94, 35.85], [-65.02, -21.11, 38.89], [-60.61, -25.56, 41.78], [-55.49, -28.7, 44.55], [-52.45, -29.51, HIGH.top], into(HIGH, 2.88, HIGH.top)])
];
/** A ramp point's half width. */
const halfOf = (r, p) => p[3] ?? r.half;
/** How far out a rest is level, as a share of its radius (the picture lays its shelf as far). */
const REST = .9;
/** Level places on the way off the rests: where the first ramp ends and the second leaves the low top beside it. */
export const LANDINGS = [{ x: -36.4, z: -12.6, r: 2, y: LOW.top }];
/**
 * The court's stone lamps at the foot of the stair, where the first ramp begins to climb (2.5 m into its round), so the
 * way up is seen from the court: a post on the shore rock outside its outer edge (a solid: its land stands to its top),
 * and one set on the low stack's wall at its inner edge, over the feet (`wall`: drawn only); and one where each next
 * flight leaves a rest.
 */
export const LAMPS = (() => {
  const a = -.45 + 2.5 / 7.15, at = r => [LOW.x + Math.cos(a) * r, LOW.z + Math.sin(a) * r];
  const [px, pz] = at(7.15 + 1.75), [wx, wz] = at(7.15 - 1.42);
  const out = [{ x: px, z: pz, r: .24, top: rockTop(px, pz) + 1.25, a }, { x: wx, z: wz, r: 0, top: FLOOR + 1.9, a, wall: true }];
  // and at each rest where the way turns, a post beside where the next flight begins, on the rest's own floor: who
  // arrives and looks round sees which way is up
  for (const k of [2, 3, 4]) {
    const P = RAMPS[k].points, [ax, az, ay] = P[1], [bx, bz] = P[2], l = Math.hypot(bx - ax, bz - az), tx = (bx - ax) / l, tz = (bz - az) / l;
    found: for (const back of [.4, 1.2, 0, 2]) for (const aside of [.8, 1.2, 1.6]) for (const side of [1, -1]) {
      const x = ax - tz * side * (RAMPS[k].half + aside) - tx * back, z = az + tx * side * (RAMPS[k].half + aside) - tz * back;
      // on the rest's floor (or the rock's, level with it), not on the way
      const floor = [[0, 0], [.4, 0], [-.4, 0], [0, .4], [0, -.4]].every(([dx, dz]) => { const q = rockTop(x + dx, z + dz); return q !== null && Math.abs(q - ay) < .35; });
      if (!floor || RAMPS.some(r => along(r, x, z).gap < r.half + .6)) continue;
      out.push({ x, z, r: .24, top: ay + 1.25, a: Math.atan2(-tz, tx) });
      break found;
    }
  }
  return out;
})();

/**
 * How far (x, z) is from a ramp's line, its height there, its half width there, how steep it is there; the nearest
 * stretch (`seg`, from point seg - 1 to seg), how far along it (`at`, in metres) and on which side (`side`: 1 to its left).
 */
function along(r, x, z) {
  const points = r.points;
  let gap = Infinity, y = 0, half = r.half, steep = 0, seg = 1, at = 0, side = 1;
  for (let i = 1; i < points.length; i++) {
    const [ax, az, ay] = points[i - 1], [bx, bz, by] = points[i], dx = bx - ax, dz = bz - az, l = Math.hypot(dx, dz) || 1;
    const t = clamp(((x - ax) * dx + (z - az) * dz) / (l * l), 0, 1);
    const ox = x - ax - dx * t, oz = z - az - dz * t, far = Math.hypot(ox, oz);
    if (far < gap) {
      gap = far; y = mix(ay, by, t); half = mix(halfOf(r, points[i - 1]), halfOf(r, points[i]), t); steep = Math.abs(by - ay) / l;
      seg = i; at = t * l; side = ox * -dz + oz * dx >= 0 ? 1 : -1;
    }
  }
  return { gap, y, half, steep, seg, at, side };
}

/**
 * The nearest stretch of the way to (x, z) over every ramp (the grotto's included): which ramp (`ramp`, its index), which
 * stretch (`seg`), how far along it (`at`, metres; `long` its length), the side, how far out (`gap`), its half width and
 * height there. For the picture, which lays each paving stone on the stretch it belongs to.
 */
export function wayNear(x, z) {
  let best = null;
  RAMPS.forEach((r, ramp) => {
    const a = along(r, x, z);
    if (!best || a.gap < best.gap) { const [ax, az] = r.points[a.seg - 1], [bx, bz] = r.points[a.seg]; best = { ramp, ...a, long: Math.hypot(bx - ax, bz - az) }; }
  });
  return best;
}

/**
 * The way's clear room at (x, z) for a point at height `at`: the height of the way's floor if (x, z) is on a ramp's band
 * or within .55 m past its edge (wider above 3 m, as the cut's walls lean back), where the picture's rock is cut back
 * (tools/rock: .6 m past the edge up to 3 m, then .45 m more a metre), else null. The eye may stand
 * anywhere in it, even where the rules' coarser rock map says a wall begins.
 */
export function wayRoom(x, z, at = -Infinity) {
  if (!nearCrag(x, z)) return null;
  // a rest's shelf (laid 1.2 m thick under its top, tools/rock) stands in a lower way's room above 3 m
  if (STACKS.some(s => at > s.top - 1.5 && at < s.top + .6 && Math.hypot(x - s.x, z - s.z) < s.r * REST + .4)) return null;
  let y = null;
  for (const r of RAMPS) {
    if (r.half < 1) continue;
    const a = along(r, x, z);
    // the cut's walls lean back .45 m a metre above 3 m: higher up the room is wider
    if (a.gap < a.half + .55 && (y === null || a.y > y)) y = a.y;
  }
  return y;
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
    const ox = x - ax - dx * t, oz = z - az - dz * t, gap = Math.hypot(ox, oz), half = mix(halfOf(r, r.points[i - 1]), halfOf(r, r.points[i]), t);
    if (gap >= half || best && gap >= best.gap) continue;
    const tx = dx / l, tz = dz / l, side = ox * -tz + oz * tx >= 0 ? 1 : -1;
    best = { ramp: r, half, gap, tx, tz, nx: -tz * side, nz: tx * side };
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
  for (const l of LAMPS) if (!l.wall && Math.hypot(x - l.x, z - l.z) < l.r) return l.top;
  // On the way its band rules, level across its whole width: no rest's outline or other shape stands up inside it.
  // Just past its edge, where it is high enough to fall from, a low kerb of stones (EDGE_STONE): a walk stops at it, a
  // jump goes over it.
  let way = null, kerb = null;
  const rooms = [];
  for (const r of RAMPS) {
    const a = along(r, x, z), k = kerbOf(r, a);
    if (a.gap < a.half && (way === null || a.y > way)) way = a.y;
    else if (k !== null && (kerb === null || k > kerb)) kerb = k;
    // the clear room beside its band (tools/rock cuts the rock .6 m past it): no rest stands there at another height
    if (r.half >= 1 && a.gap < a.half + .6) rooms.push(a.y);
  }
  for (const l of LANDINGS) if (Math.hypot(x - l.x, z - l.z) < l.r && (way === null || l.y > way)) way = l.y;
  if (way !== null) return way;
  let best = null;
  // The cleft under the lip's root: the grotto's floor is in it.
  if (Math.hypot(x - CLEFT.x, z - CLEFT.z) < CLEFT.r) best = GROTTO.y;
  for (const s of STACKS) {
    // A rest is level within .9 of its radius (inside its outline), where the picture lays its shelf level too
    // (tools/rock facets3.py); past that its rock falls away as the picture draws it.
    if (Math.hypot(x - s.x, z - s.z) > s.r * REST || !inside(s.corners, x, z) || rooms.some(y => Math.abs(y - s.top) > .5)) continue;
    best = Math.max(best ?? -Infinity, s.top);
  }
  // a rest at the way's height goes on from it: no kerb between them
  if (best !== null) return kerb !== null && Math.abs(best - kerb) > .5 ? Math.max(best, kerb + EDGE_STONE.high) : best;
  // The pool under the fall is shallow: one wades in it.
  if (Math.hypot(x - POOL.x, z - POOL.z) < POOL.r) return POOL.y;
  if (kerb !== null) return Math.max(rockTop(x, z) ?? -Infinity, kerb + EDGE_STONE.high);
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
  for (const r of RAMPS) best = Math.min(best, along(r, x, z).gap);
  return best;
}

/** The kerb's top at (x, z) if the way's kerb runs there (whether or not rock stands higher), else null. */
export function kerbAt(x, z) {
  let kerb = null;
  for (const r of RAMPS) {
    const a = along(r, x, z), k = kerbOf(r, a);
    if (a.gap < a.half) return null;
    if (k !== null && (kerb === null || k > kerb)) kerb = k;
  }
  return kerb === null ? null : kerb + EDGE_STONE.high;
}
/**
 * The height a kerb answers to just past a ramp's edge (`a` from along()), or null: none at the grotto's way at the sea
 * or within a metre of the floor; on a steep stretch a little higher (KERB_STEEP).
 */
function kerbOf(r, a) {
  if (a.gap < a.half || a.gap >= a.half + EDGE_STONE.wide || r.half < 1 || a.y < FLOOR + 1) return null;
  for (const g of GAPS) if (RAMPS[g.ramp] === r && g.seg === a.seg && g.side === a.side && Math.abs(a.at - g.at) < g.long / 2) return null;
  return a.y + a.steep * KERB_STEEP;
}
/**
 * Where the kerb has fallen: on straight upper stretches, a clear gap of 2.5 m with open sky or sea behind it (the
 * picture's rock breaks away under it: tools/rock facets3.py cuts the shoulder there). Who holds the way passes it; who
 * cuts across or looks elsewhere may fall, onto a ledge or into the sea, and is brought back to the last rest. Each names its ramp, its stretch (from point seg - 1 to seg), how far along it its middle
 * is, its side (1 to the left going up) and its length.
 */
export const GAPS = [
  // the last straight before the turn up to the west rest, the sea below
  { ramp: 3, seg: 12, at: 2.6, side: -1, long: 2.5 },
  // across the lip's face, the lower ledge (25 m) below
  { ramp: 4, seg: 3, at: 3.4, side: 1, long: 2.5 },
  { ramp: 4, seg: 4, at: 3.0, side: 1, long: 2.5 }
];
/** The kerb past the way's open edges (crag()): .45 m wide, .6 m over the way (more than a step); the picture lays its stones on it. */
export const EDGE_STONE = { wide: .45, high: .6 };
// On a steep stretch a kerb answers to a little higher (.3 of its rise a metre): one who runs down across it comes from
// higher up the way (walkOff in src/lab/stair.js finds him through at .2).
const KERB_STEEP = .3;
/**
 * Where the picture lays the kerb's stones: every .8 m along each ramp's edges (round the outside of its bends too)
 * wherever the rules put a kerb there, as { x, z, y (the way's height), top (the kerb's), nx, nz (out from the way) }.
 */
export function wayEdges() {
  const out = [], mid = EDGE_STONE.wide / 2;
  const put = (x, z, y, nx, nz, half) => {
    const sx = x + nx * (half + mid), sz = z + nz * (half + mid), q = crag(sx, sz), top = kerbAt(sx, sz);
    // a kerb is there: the land stands at the kerb's top (not higher: a wall of rock needs no stones)
    if (q === null || top === null || Math.abs(q - top) > .05) return;
    if (out.some(o => Math.hypot(o.x - sx, o.z - sz) < .6)) return;
    out.push({ x: sx, z: sz, y, top, nx, nz });
  };
  for (const r of RAMPS) {
    if (r.half < 1) continue;
    const P = r.points;
    for (const side of [1, -1]) for (let i = 1; i < P.length; i++) {
      const [ax, az, ay] = P[i - 1], [bx, bz, by] = P[i], l = Math.hypot(bx - ax, bz - az) || 1, nx = -(bz - az) / l * side, nz = (bx - ax) / l * side;
      for (let s = 0; s < l; s += .8) { const t = s / l; put(ax + (bx - ax) * t, az + (bz - az) * t, mix(ay, by, t), nx, nz, mix(halfOf(r, P[i - 1]), halfOf(r, P[i]), t)); }
      if (i < P.length - 1) {
        const [cx, cz] = P[i + 1], m = Math.hypot(cx - bx, cz - bz) || 1, mx = -(cz - bz) / m * side, mz = (cx - bx) / m * side;
        const turn = Math.atan2(nx * mz - nz * mx, nx * mx + nz * mz), half = halfOf(r, P[i]);
        if (turn * side < 0) { const a0 = Math.atan2(nz, nx), n = Math.ceil(Math.abs(turn) * half / .8); for (let k = 1; k < n; k++) { const a = a0 + turn * k / n; put(bx, bz, by, Math.cos(a), Math.sin(a), half); } }
      }
    }
  }
  return out;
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
