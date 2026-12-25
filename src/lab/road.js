// The road of the story cannot be broken (build.md 21): a check that walks the real rules of standing and walls over
// a grid, from a part's start to every place it names and back, with any set of broken and fallen things.
// Other lanes run it on their parts: `node tools/road.mjs --part forest --sets 40`.
import { STEP_UP } from '../space.js';
import { boxGapOf } from '../geometry.js';
import { floor, groundOf } from '../levels/ground.js';
import { KINDS } from '../toys.js';
import { seeded } from '../cards.js';

/** Metres between two points of the walk, and the deepest drop the walk takes on its own feet. */
const GRID = .5, DROP = 9;

/**
 * Whether one can walk from `road.from` to every `road.to` and back, by the rules of this run as it stands: steps up
 * to half a metre, drops down to 9 m, around every solid at the hero's size. Gives `{ missing: [names] }`.
 */
export function roadHolds(run, road, bounds = road.bounds ?? { x0: -40, x1: 40, z0: -40, z1: 40 }) {
  const ground = groundOf(run), radius = run.tuning.hero.radius;
  ground.bind?.(run);
  const solids = ground.solids?.(run) ?? run.solids ?? [];
  const nx = Math.round((bounds.x1 - bounds.x0) / GRID), nz = Math.round((bounds.z1 - bounds.z0) / GRID);
  const at = (i, j) => [bounds.x0 + i * GRID, bounds.z0 + j * GRID];
  const cell = (x, z) => [Math.round((x - bounds.x0) / GRID), Math.round((z - bounds.z0) / GRID)];
  // Solids by 4 m buckets, so each point asks only the ones near it.
  const all = [...ground.colliders ?? [], ...solids], buckets = new Map(), B = 4;
  for (const c of all) {
    // A turned box takes the room of its round reach in the buckets.
    const hx = c.box ? (c.turn ? Math.hypot(c.hx, c.hz) : c.hx) : c.r ?? Infinity, hz = c.box ? (c.turn ? Math.hypot(c.hx, c.hz) : c.hz) : c.r ?? Infinity;
    if (!Number.isFinite(hx + hz)) continue;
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
      if (c.gate && run.gates?.[c.gate] === 'open') continue;
      if ((c.low !== undefined || c.high !== undefined) && (y > (c.high ?? Infinity) || y + 1.8 < (c.low ?? -Infinity))) continue;
      const gap = c.box ? boxGapOf(c, x, z) : Math.hypot(x - c.x, z - c.z) - c.r;
      if (gap < radius - 1e-9) return true;
    }
    return false;
  };
  // The floors one may stand on at each point: from the highest down, so decks and the ground under them both count.
  const floors = new Map();
  const standsAt = (i, j) => {
    const k = i * 100000 + j;
    if (floors.has(k)) return floors.get(k);
    const [x, z] = at(i, j), list = [];
    let y = 200;
    for (let n = 0; n < 6; n++) {
      const s = floor(run, x, z, y);
      if (!s) break;
      if (!blocked(x, z, s.y)) list.push(s.y);
      y = s.y - STEP_UP - .05;
    }
    floors.set(k, list);
    return list;
  };
  const walk = (start, goal) => {
    const [si, sj] = cell(start.x, start.z), [gi, gj] = cell(goal.x, goal.z);
    const first = standsAt(si, sj), sf = start.y === undefined ? first.length - 1 : first.findIndex(y => Math.abs(y - start.y) < .3);
    if (sf < 0) return false;
    // One mark for each floor of each point: (cell * 6 + floor).
    const seen = new Uint8Array((nx + 1) * (nz + 1) * 6), queue = [(si * (nz + 1) + sj) * 6 + sf];
    seen[queue[0]] = 1;
    for (let q = 0; q < queue.length; q++) {
      const node = queue[q], f = node % 6, c = (node - f) / 6, i = Math.floor(c / (nz + 1)), j = c % (nz + 1);
      const y = standsAt(i, j)[f];
      // Arrived: beside the goal, and at its height when it names one (a place on a deck is not reached from under it).
      if (Math.abs(i - gi) <= 1 && Math.abs(j - gj) <= 1 && (goal.y === undefined || Math.abs(y - goal.y) <= STEP_UP)) return true;
      for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const a = i + di, b = j + dj;
        if (a < 0 || b < 0 || a > nx || b > nz) continue;
        const ys = standsAt(a, b);
        for (let n = 0; n < ys.length; n++) {
          if (ys[n] - y > STEP_UP + 1e-9 || y - ys[n] > DROP) continue;
          const next = (a * (nz + 1) + b) * 6 + n;
          if (seen[next]) continue;
          seen[next] = 1;
          queue.push(next);
        }
      }
    }
    return false;
  };
  const missing = [];
  for (const goal of road.to) {
    if (!walk(road.from, goal) || !walk(goal, road.from)) missing.push(goal.name);
  }
  return { missing };
}

/**
 * Sets of broken things to try, as a save keeps them (`{ fallen, broken }`): each lasting thing alone in every way it
 * can fall or break, all of them at once, and `mixed` seeded mixes of some of them.
 */
export function brokenSets(level, part, mixed = 20, seed = 1, { alone = true } = {}) {
  const things = level.toys[part].things.filter(t => KINDS[t.kind].lasting);
  const ways = thing => KINDS[thing.kind].falls ? Array.from({ length: 16 }, (_, d) => ({ fallen: { [thing.id]: d } })) : [{ broken: [thing.id] }];
  const join = parts => parts.reduce((set, p) => ({ fallen: { ...set.fallen, ...p.fallen }, broken: [...set.broken, ...p.broken ?? []] }), { fallen: {}, broken: [] });
  const sets = [];
  if (alone) for (const thing of things) for (const way of ways(thing)) sets.push(join([way]));
  for (let d = 0; d < 16; d += 4) sets.push(join(things.map(t => KINDS[t.kind].falls ? { fallen: { [t.id]: d } } : { broken: [t.id] })));
  const random = seeded(seed, 0x5eed);
  for (let n = 0; n < mixed; n++) {
    const pick = things.filter(() => random() < .5).map(t => {
      const all = ways(t);
      return all[Math.floor(random() * all.length)];
    });
    sets.push(join(pick));
  }
  return sets;
}
