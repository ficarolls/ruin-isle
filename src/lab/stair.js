// The rock's stair as a player walks it, for the tests and tools: each ramp from the rest it leaves to the rest it
// reaches, a walker who holds a key along it on a line across it, and one who walks straight off it.
import { createRun, step } from '../sim.js';
import { RAMPS, rampAt } from '../levels/isle/meadow/crag.js';
import { land } from '../levels/isle/meadow/land.js';

const strip = (k, a, b) => RAMPS[k].points.slice(a, RAMPS[k].points.length + b).map(p => [p[0], p[1], p[2]]);
/** Each ramp from the rest it leaves to the rest it reaches (its points into a rest's middle left out). */
export const STRETCHES = { 0: strip(0, 0, -1), 2: strip(2, 1, -1), 3: strip(3, 1, -1), 4: strip(4, 1, 0) };
/** The whole way up, from the breach's ledge to the high top. */
export const WHOLE = [...STRETCHES[0], ...STRETCHES[2], ...STRETCHES[3], ...STRETCHES[4]];
/** Five lines across the way: the middle and either side, as far out as a body walks beside a kerb. */
export const LINES = [-.9, -.45, 0, .45, .9];

/** A run on the isle's meadow after its fight, free to walk anywhere. */
export function freeRun(seed = 2) {
  const run = createRun({ level: 'isle', seed });
  run.tale.phase = 'isle'; run.stepName = 'free'; run.gates.breach = 'open'; run.gates.heap = 'open';
  return run;
}

/** The chain moved `off` to its left, its corners joined by a miter cut short at a sharp turn: his line across. */
function offset(chain, off) {
  const n = (a, b) => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]); return [-(b[1] - a[1]) / l, (b[0] - a[0]) / l]; };
  return chain.map((p, i) => {
    const a = i ? n(chain[i - 1], p) : null, b = i < chain.length - 1 ? n(p, chain[i + 1]) : null;
    let [mx, mz] = a && b ? [a[0] + b[0], a[1] + b[1]] : a ?? b;
    const ml = Math.hypot(mx, mz) || 1; mx /= ml; mz /= ml;
    const k = Math.min(1.4, 1 / Math.max(.2, mx * (a ?? b)[0] + mz * (a ?? b)[1]));
    return [p[0] + mx * off * k, p[1] + mz * off * k, p[2]];
  });
}

/**
 * A walker who holds a key along the way on the line `off` metres left of its middle (looking 1.5 m ahead, as one who
 * turns into a bend), up (`dir` 1) or down, walking or at the fast run, never jumping. Returns whether he got through
 * and, if not, where he stopped, left the way or fell; `onTick(run, order, events)` sees every tick (orders on the
 * recorder's 1/8 grid).
 */
export function walkLine(off, dir = 1, fast = false, chain = WHOLE, onTick = null, run = freeRun(), onStart = null) {
  const base = (dir > 0 ? chain : [...chain].reverse()).filter((p, i, a) => !i || Math.hypot(p[0] - a[i - 1][0], p[1] - a[i - 1][1]) > 1e-6);
  const way = offset(base, off), len = [0];
  for (let i = 1; i < way.length; i++) len.push(len[i - 1] + Math.hypot(way[i][0] - way[i - 1][0], way[i][1] - way[i - 1][1]));
  const at = q => {
    let i = 1; while (i < way.length - 1 && len[i] < q) i++;
    const l = len[i] - len[i - 1], f = Math.min(1, Math.max(0, (q - len[i - 1]) / l)), [ax, az, ay] = way[i - 1], [bx, bz, by] = way[i];
    return { x: ax + (bx - ax) * f, z: az + (bz - az) * f, y: ay + (by - ay) * f };
  };
  const near = (x, z, from) => {
    let best = null;
    for (let i = 1; i < way.length; i++) {
      if (len[i] < from - .5 || len[i - 1] > from + 3) continue;
      const [ax, az, ay] = way[i - 1], [bx, bz, by] = way[i], l = len[i] - len[i - 1], tx = (bx - ax) / l, tz = (bz - az) / l;
      const f = Math.min(l, Math.max(0, (x - ax) * tx + (z - az) * tz)), d = Math.hypot(x - ax - tx * f, z - az - tz * f);
      if (!best || d < best.d) best = { d, s: len[i - 1] + f, y: ay + (by - ay) * f / l };
    }
    return best;
  };
  const [ax, az] = way[0], [bx, bz] = way[1], l0 = len[1], x0 = ax + (bx - ax) / l0 * .6, z0 = az + (bz - az) / l0 * .6, y0 = land(x0, z0);
  Object.assign(run.hero, { x: x0, z: z0, px: x0, pz: z0, y: y0, py: y0, vy: 0, air: 0, top: y0, fx: (bx - ax) / l0, fz: (bz - az) / l0 });
  onStart?.(run);
  let s = 0, still = 0;
  for (let t = 0; t < 60 * 90; t++) {
    const h = run.hero, n = near(h.x, h.z, s);
    s = Math.max(s, n.s);
    if (s >= len.at(-1) - 1.5) return { through: true, s, of: len.at(-1) };
    const a = at(s + 1.5), ix = a.x - h.x, iz = a.z - h.z, m = Math.hypot(ix, iz) || 1, bx0 = h.x, bz0 = h.z;
    const order = { x: Math.round(ix / m * 8) / 8, z: Math.round(iz / m * 8) / 8, run: fast };
    const events = step(run, order);
    onTick?.(run, order, events);
    if (Math.hypot(h.x - bx0, h.z - bz0) < .02 && !h.air) { if (++still > 90) return { through: false, s, of: len.at(-1), why: 'stopped', x: h.x, z: h.z, y: h.y }; } else still = 0;
    if (n.d > 2.6) return { through: false, s, of: len.at(-1), why: 'left the way', x: h.x, z: h.z, y: h.y };
    if (!h.air && h.y < n.y - 1.3) return { through: false, s, of: len.at(-1), why: 'fell', x: h.x, z: h.z, y: h.y };
  }
  return { through: false, s, of: len.at(-1), why: 'timed out', x: run.hero.x, z: run.hero.z, y: run.hero.y };
}

/**
 * From every `every` metres of each ramp's middle line (4 m over the floor and up), one who walks or runs straight out
 * to each side (and at 45° forward and back, `slants`) for `long` seconds: where he falls more than 1.2 m or slides, and
 * ends off the way and over a metre under where he left. Returns those places.
 */
export function walkOff({ every = .3, long = .6, slants = [0, 1, -1], run = freeRun() } = {}) {
  const out = [];
  RAMPS.forEach((r, k) => {
    if (r.half < 1) return;
    const P = r.points;
    for (let i = 1; i < P.length; i++) {
      const [ax, az] = P[i - 1], [bx, bz] = P[i], l = Math.hypot(bx - ax, bz - az), tx = (bx - ax) / l, tz = (bz - az) / l;
      for (let s = 0; s < l; s += every) {
        const x = ax + tx * s, z = az + tz * s, y = land(x, z);
        if (y === null || y < 4) continue;
        for (const side of [1, -1]) for (const ahead of slants) for (const fast of [false, true]) {
          const dx = -tz * side + tx * ahead, dz = tx * side + tz * ahead, m = Math.hypot(dx, dz);
          Object.assign(run.hero, { x, z, px: x, pz: z, y, py: y, vx: 0, vz: 0, vy: 0, air: 0, top: y, state: 'move', stateTick: 0, haste: fast ? 1 : 0, on: 0, cloak: 0 });
          run.status = 'play';
          let fell = 0, slid = false, top = y;
          for (let t = 0; t < long * 60; t++) {
            step(run, { x: dx / m, z: dz / m, run: fast });
            const h = run.hero;
            if (h.air) top = Math.max(top, h.y); else { fell = Math.max(fell, top - h.y); top = h.y; }
            if (h.sliding === run.tick) slid = true;
          }
          const h = run.hero;
          if ((fell > 1.2 || slid) && !rampAt(h.x, h.z) && h.y < y - 1) out.push({ ramp: k, seg: i, at: s, side, ahead, fast, x, z, y, to: [h.x, h.z, h.y] });
        }
      }
    }
  });
  return out;
}
