import { boxGapOf } from './geometry.js';
import { floor, grounds } from './levels/ground.js';
import { STEP_UP } from './space.js';

/** Metres between points of the walk, and the deepest drop the walk takes on its own feet. */
const GRID = .5, DROP = 9, JUMP = 6, FLOORS = 6;
const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];

/** One height-tagged grid for the road checks and the way to the next story point. */
export function roadGrid(run, bounds, { without, staticRoad = false, spacing = GRID, samples } = {}) {
  const ground = grounds[run.level], radius = run.tuning.hero.radius;
  const solids = staticRoad ? [] : ground.solids?.(run) ?? run.solids ?? [];
  const nx = Math.round((bounds.x1 - bounds.x0) / spacing), nz = Math.round((bounds.z1 - bounds.z0) / spacing);
  const xAt = i => bounds.x0 + i * spacing, zAt = j => bounds.z0 + j * spacing;
  const cell = (x, z) => [Math.round((x - bounds.x0) / spacing), Math.round((z - bounds.z0) / spacing)];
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
    const solid = c.turn ? { ...c, cs: Math.cos(c.turn), sn: Math.sin(c.turn) } : c;
    for (let i = Math.floor((c.x - hx - radius) / B); i <= Math.floor((c.x + hx + radius) / B); i++) {
      for (let j = Math.floor((c.z - hz - radius) / B); j <= Math.floor((c.z + hz + radius) / B); j++) {
        const k = i * 1000 + j;
        if (!buckets.has(k)) buckets.set(k, []);
        buckets.get(k).push(solid);
      }
    }
  }
  const blocked = (x, z, y) => {
    if (ground.walk && ground.walk(x, z) + radius > 1e-6) return true;
    const nearby = buckets.get(Math.floor(x / B) * 1000 + Math.floor(z / B));
    if (!nearby) return false;
    for (const c of nearby) {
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
  const floors = samples ?? new Array(size / FLOORS);
  // A lab scan may use the same samples after removing a solid. Only its neighbourhood needs to be sampled again.
  function forget(x, z, margin) {
    const [i, j] = cell(x, z), n = Math.ceil(margin / spacing);
    for (let a = Math.max(0, i - n); a <= Math.min(nx, i + n); a++) {
      for (let b = Math.max(0, j - n); b <= Math.min(nz, j + n); b++) floors[cellId(a, b)] = undefined;
    }
  }
  const standsAt = (i, j) => {
    const k = cellId(i, j);
    if (floors[k]) return floors[k];
    const x = xAt(i), z = zAt(j), list = [];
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
    const [i, j] = indices(k);
    return { x: xAt(i), z: zAt(j), y: height(k) };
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
    const k = cellId(i, j), x = xAt(i), z = zAt(j);
    land[k] ??= ground.land?.(x, z) ?? -Infinity;
    return land[k] <= y + 1.25 && !blocked(x, z, y + 1.25);
  }

  // In reverse, test the very same jump from its takeoff. A safe drop can be too steep to climb back.
  function edges(k, reverse, visit, seen, leaps) {
    const c = Math.floor(k / FLOORS), i = Math.floor(c / (nz + 1)), j = c % (nz + 1), y = height(k);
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

  function flood(start, reverse, targets, jumps = true) {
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

  // Walking edges all cost one cell. Keep the queue between ticks and publish distances once it is exhausted.
  function distanceTo(goal) {
    const distances = new Int32Array(size), queue = [];
    let head = 0, next = 1;
    const put = k => {
      if (distances[k]) return;
      distances[k] = next;
      queue.push(k);
    };
    for (const k of near(goal)) put(k);
    return {
      advance(budget) {
        const end = head + budget;
        while (head < queue.length && head < end) {
          const k = queue[head++];
          next = distances[k] + 1;
          edges(k, true, put, null, false);
        }
        return head === queue.length;
      },
      distance(p) {
        const k = stand(p, STEP_UP);
        return k < 0 || !distances[k] ? null : (distances[k] - 1) * spacing;
      }
    };
  }

  return { distanceTo, flood, near, point, stand, toyIds, samples: floors, forget };
}
