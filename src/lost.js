import { boxGapOf } from './geometry.js';
import { floor, groundOf } from './levels/ground.js';
import { STEP_UP } from './space.js';
import { levelOf } from './levels/index.js';
import { silent } from './story.js';

const WAIT = 90 * 60, UPDATE = 30;
const fields = new WeakMap();
const flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

function nextPoint(run, road) {
  const { hero, part, story } = run;
  if (part === 'hearth') {
    if (!story.landed) return { name: 'land', ...road.from };
    if (!story.resting && !story.kindled) return road.to.find(p => p.name === 'bench');
    if (!story.book) return road.to.find(p => p.name === 'lectern');
    return road.to.reduce((best, p) => p.name.startsWith('to-') && (!best || flat(hero, p) < flat(hero, best)) ? p : best, null);
  }
  if (part === 'meadow' && !run.lit?.includes(part)) {
    return road.to.find(p => p.name === (run.stepName === 'free' ? 'bowl' : 'court'));
  }
  return null;
}

export function lostPhase(run, events) {
  if (run.tale?.phase === 'shore') return;
  const data = levelOf(run).toys?.[run.part], road = data?.road;
  const goal = road && nextPoint(run, road);
  const name = goal ? `${run.part}:${goal.name}` : null;
  if (!name && !run.lost) return;
  const lost = run.lost ??= { goal: null, best: null, ticks: 0, count: {} };
  if (lost.goal !== name) Object.assign(lost, { goal: name, best: null, ticks: 0 });
  if (!goal || (lost.count[run.part] ?? 0) >= 3 || run.status !== 'play' || run.paused || run.film ||
      run.tale?.hunt === 'active' || run.tale?.offer || run.story.hive?.state === 'carried' ||
      run.enemies.some(e => e.hp > 0 && !['sleep', 'asleep', 'awake', 'dead'].includes(e.state) && flat(run.hero, e) <= 20)) return;

  if (run.tick % UPDATE === 0) {
    let cache = fields.get(run);
    if (!cache) fields.set(run, cache = new Map());
    let field = cache.get(name);
    // The story's own gates stand open for the distance to a story point. A closed book door is part of the way.
    if (!field || field.world !== run.world || field.rev !== run.world?.rev) {
      const check = { ...run, gates: { ...run.gates } };
      for (const c of levelOf(run).colliders) if (c.gate) check.gates[c.gate] = 'open';
      const distance = roadGrid(check, road.bounds ?? data.bounds, { jumps: false }).distanceTo(goal);
      field = { world: run.world, rev: run.world?.rev, distance };
      cache.set(name, field);
    }
    const distance = field.distance(run.hero);
    if (distance !== null) {
      if (lost.best === null) lost.best = distance;
      else if (distance <= lost.best - 3) Object.assign(lost, { best: distance, ticks: 0 });
    }
  }
  if (++lost.ticks < WAIT) return;
  lost.ticks = 0;
  lost.count[run.part] = (lost.count[run.part] ?? 0) + 1;
  events.push({ type: 'lost', x: goal.x, z: goal.z, silent: silent(run) });
}

/** Metres between points of the walk, and the deepest drop the walk takes on its own feet. */
const GRID = .5, DROP = 9, JUMP = 6, FLOORS = 6;
const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];

/** One height-tagged grid for the road checks and the way to the next story point. */
export function roadGrid(run, bounds, { without, jumps = true } = {}) {
  const ground = groundOf(run), radius = run.tuning.hero.radius;
  const solids = ground.solids?.(run) ?? run.solids ?? [];
  const nx = Math.round((bounds.x1 - bounds.x0) / GRID), nz = Math.round((bounds.z1 - bounds.z0) / GRID);
  const at = (i, j) => [bounds.x0 + i * GRID, bounds.z0 + j * GRID];
  const cell = (x, z) => [Math.round((x - bounds.x0) / GRID), Math.round((z - bounds.z0) / GRID)];
  // Solids by 4 m buckets, so each point asks only the ones near it.
  const all = [...ground.colliders ?? [], ...solids], buckets = new Map(), B = 4, toyIds = new Set();
  for (const c of all) {
    if (c.gate && run.gates?.[c.gate] === 'open') continue;
    const id = c.name?.startsWith('toy-') ? Number(c.name.slice(4)) : null;
    if (id === without) continue;
    // A turned box takes the room of its round reach in the buckets.
    const hx = c.box ? (c.turn ? Math.hypot(c.hx, c.hz) : c.hx) : c.r ?? Infinity, hz = c.box ? (c.turn ? Math.hypot(c.hx, c.hz) : c.hz) : c.r ?? Infinity;
    if (!Number.isFinite(hx + hz)) continue;
    if (c.x + hx + radius < bounds.x0 || c.x - hx - radius > bounds.x1 ||
        c.z + hz + radius < bounds.z0 || c.z - hz - radius > bounds.z1) continue;
    if (id !== null) toyIds.add(id);
    for (let i = Math.floor((c.x - hx - radius) / B); i <= Math.floor((c.x + hx + radius) / B); i++) {
      for (let j = Math.floor((c.z - hz - radius) / B); j <= Math.floor((c.z + hz + radius) / B); j++) {
        const k = i * 1000 + j;
        if (!buckets.has(k)) buckets.set(k, []);
        buckets.get(k).push(c);
      }
    }
  }
  const blocked = (x, z, y) => {
    if (ground.walk && ground.walk(x, z) + radius > 1e-6) return true;
    for (const c of buckets.get(Math.floor(x / B) * 1000 + Math.floor(z / B)) ?? []) {
      if ((c.low !== undefined || c.high !== undefined) && (y > (c.high ?? Infinity) || y + 1.8 < (c.low ?? -Infinity))) continue;
      const gap = c.box ? boxGapOf(c, x, z) : Math.hypot(x - c.x, z - c.z) - c.r;
      if (gap < radius - 1e-9) return true;
    }
    return false;
  };
  // The floors one may stand on at each point: from the highest down, so decks and the ground under them both count.
  const cellId = (i, j) => i * (nz + 1) + j;
  const inside = (i, j) => i >= 0 && j >= 0 && i <= nx && j <= nz;
  const size = (nx + 1) * (nz + 1) * FLOORS;
  const floors = new Array(size / FLOORS);
  const standsAt = (i, j) => {
    const k = cellId(i, j);
    if (floors[k]) return floors[k];
    const [x, z] = at(i, j), list = [];
    let y = 200;
    for (let n = 0; n < FLOORS; n++) {
      const s = floor(run, x, z, y);
      if (!s || s.y > y + STEP_UP + 1e-9) break;
      if (!blocked(x, z, s.y)) list.push(s.y);
      y = s.y - STEP_UP - .05;
    }
    floors[k] = list;
    return list;
  };
  const node = (i, j, f) => cellId(i, j) * FLOORS + f;
  const indices = k => {
    const c = Math.floor(k / FLOORS);
    return [Math.floor(c / (nz + 1)), c % (nz + 1)];
  };
  const height = k => floors[Math.floor(k / FLOORS)][k % FLOORS];
  const point = k => {
    const [x, z] = at(...indices(k));
    return { x, z, y: height(k) };
  };
  function stand(p, tolerance = .3) {
    const [i, j] = cell(p.x, p.z);
    if (!inside(i, j)) return -1;
    const ys = standsAt(i, j);
    const f = p.y === undefined ? ys.length - 1 : ys.findIndex(y => Math.abs(y - p.y) <= tolerance);
    return f < 0 ? -1 : node(i, j, f);
  }
  function near(p) {
    const [i, j] = cell(p.x, p.z), found = [];
    for (let a = i - 1; a <= i + 1; a++) for (let b = j - 1; b <= j + 1; b++) {
      if (!inside(a, b)) continue;
      const ys = standsAt(a, b);
      if (p.y === undefined) {
        if (ys.length) found.push(node(a, b, ys.length - 1));
      } else ys.forEach((y, f) => {
        if (Math.abs(y - p.y) <= STEP_UP) found.push(node(a, b, f));
      });
    }
    return found;
  }

  const land = new Array(floors.length);
  function clear(i, j, y) {
    const k = cellId(i, j), [x, z] = at(i, j);
    land[k] ??= ground.land?.(x, z) ?? -Infinity;
    return land[k] <= y + 1.25 && !blocked(x, z, y + 1.25);
  }

  // In reverse, test the very same jump from its takeoff. A safe drop can be too steep to climb back.
  function edges(k, reverse, visit, seen, leaps) {
    const [i, j] = indices(k), y = height(k);
    for (const [di, dj] of DIRS) {
      let checked = 0, pass = true;
      for (let d = 1; d <= (leaps ? JUMP : 1) && pass; d++) {
        const a = i + di * d, b = j + dj * d;
        if (!inside(a, b)) break;
        const ys = standsAt(a, b);
        for (let f = 0; f < ys.length; f++) {
          const next = node(a, b, f);
          if (seen?.[next]) continue;
          const rise = reverse ? y - ys[f] : ys[f] - y;
          if (rise < -DROP || rise > 1 + 1e-9) continue;
          const walk = d === 1 && rise <= STEP_UP + 1e-9;
          if (walk && !leaps) visit(next, d);
          else if (!walk && leaps) {
            if (reverse) {
              let open = true;
              for (let n = 1; n < d && open; n++) open = clear(i + di * n, j + dj * n, ys[f]);
              if (open) visit(next, d);
            } else {
              while (checked + 1 < d && pass) {
                checked++;
                pass = clear(i + di * checked, j + dj * checked, y);
              }
              if (pass) visit(next, d);
            }
          }
        }
      }
    }
  }

  function flood(start, reverse, targets) {
    const seen = new Uint8Array(size), queue = [];
    const add = k => {
      if (seen[k]) return;
      seen[k] = 1;
      queue.push(k);
      targets?.delete(k);
    };
    if (start >= 0) add(start);
    // Walk the open ground first. Then test jumps only to floors walking did not reach.
    let walk = 0, leap = 0;
    while (walk < queue.length && targets?.size !== 0) {
      while (walk < queue.length && targets?.size !== 0) edges(queue[walk++], reverse, add, seen, false);
      if (!jumps || targets?.size === 0) break;
      while (leap < walk && walk === queue.length) edges(queue[leap++], reverse, add, seen, true);
    }
    return { seen, queue };
  }

  // Search back from the goal. Keep the frontier so the next query can search farther without starting over.
  // A bucket holds cells at the same distance, in half metres, so a jump costs its full length.
  function distanceTo(goal) {
    const distances = new Int32Array(size).fill(-1), rows = [];
    let d = 0;
    const put = (k, length) => {
      const next = d + length;
      if (distances[k] !== -1 && distances[k] <= next) return;
      distances[k] = next;
      (rows[next] ??= []).push(k);
    };
    for (const k of near(goal)) put(k, 0);
    return p => {
      const k = stand(p, STEP_UP);
      if (k < 0) return null;
      while (d < rows.length && (distances[k] < 0 || d < distances[k])) {
        if (rows[d]) for (const n of rows[d]) if (distances[n] === d) {
          edges(n, true, put, null, false);
          if (jumps) edges(n, true, put, null, true);
        }
        d++;
      }
      return distances[k] < 0 ? null : distances[k] * GRID;
    };
  }

  return { distanceTo, flood, near, point, stand, toyIds };
}
