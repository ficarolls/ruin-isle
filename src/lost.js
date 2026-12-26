import { clamp } from './geometry.js';
import { levelOf } from './levels/index.js';
import { silent } from './story.js';

const WAIT = 90 * 60, UPDATE = 30;
const roads = new WeakMap(); // Static graphs, keyed by the part's ROAD data.
const flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

function segment(a, b) {
  return { a, b, dx: b.x - a.x, dz: b.z - a.z, length: flat(a, b) };
}

function project(p, { a, dx, dz, length }) {
  const t = clamp(((p.x - a.x) * dx + (p.z - a.z) * dz) / length ** 2, 0, 1);
  return { x: a.x + dx * t, z: a.z + dz * t, t };
}

function nearest(p, segments) {
  let best = null;
  for (const edge of segments) {
    const point = project(p, edge), gap = flat(p, point);
    if (!best || gap < best.gap) best = { edge, point, gap };
  }
  return best;
}

function roadGraph(road) {
  const nodes = [], lines = [], legs = [], goals = new Map(), routes = new Map();
  function node(x, z) {
    const existing = nodes.find(p => Math.abs(p.x - x) < 1e-8 && Math.abs(p.z - z) < 1e-8);
    if (existing) return existing;
    const p = { x, z, id: nodes.length, links: [] };
    nodes.push(p);
    return p;
  }
  for (const line of road.lines) {
    const points = line.map(([x, z]) => node(x, z));
    for (let i = 1; i < points.length; i++) {
      if (points[i - 1] !== points[i]) lines.push(segment(points[i - 1], points[i]));
    }
  }
  if (!lines.length) return null;
  for (const { name, x, z } of [{ name: 'land', ...road.from }, ...road.to]) {
    const { point } = nearest({ x, z }, lines);
    const goal = node(x, z), onRoad = node(point.x, point.z);
    if (goal !== onRoad) legs.push(segment(onRoad, goal));
    goals.set(name, goal);
  }
  const edges = [];
  // Join shared waypoints, including junctions and goal projections in the middle of a line.
  for (const line of lines) {
    const points = [];
    for (const p of nodes) {
      const at = project(p, line);
      if (flat(p, at) < 1e-8) points.push({ p, t: at.t });
    }
    points.sort((a, b) => a.t - b.t);
    for (let i = 1; i < points.length; i++) edges.push(segment(points[i - 1].p, points[i].p));
  }
  edges.push(...legs);
  for (const { a, b, length } of edges) {
    a.links.push({ to: b, length });
    b.links.push({ to: a, length });
  }

  return { edges, routeTo(name) {
    if (routes.has(name)) return routes.get(name);
    const goal = goals.get(name), distance = new Float64Array(nodes.length).fill(Infinity);
    const visited = new Uint8Array(nodes.length), next = [];
    distance[goal.id] = 0;
    // Dijkstra from the goal. This also gives the next waypoint from every node.
    for (let i = 0; i < nodes.length; i++) {
      let here = null, best = Infinity;
      for (const p of nodes) {
        if (!visited[p.id] && distance[p.id] < best) { here = p; best = distance[p.id]; }
      }
      if (!here) break;
      visited[here.id] = 1;
      for (const { to, length } of here.links) {
        if (best + length >= distance[to.id]) continue;
        distance[to.id] = best + length;
        next[to.id] = here;
      }
    }
    const route = { distance, next };
    routes.set(name, route);
    return route;
  } };
}

function alongRoad(road, goal, hero) {
  if (!roads.has(road)) roads.set(road, roadGraph(road));
  const graph = roads.get(road);
  if (!graph) return null;
  const { edge: { a, b, length }, point, gap } = nearest(hero, graph.edges);
  const { distance, next } = graph.routeTo(goal.name);
  const viaA = point.t * length + distance[a.id], viaB = (1 - point.t) * length + distance[b.id];
  return { point, gap, next, first: viaA <= viaB ? a : b, distance: gap + Math.min(viaA, viaB) };
}

function aheadOf({ point, gap, next, first }) {
  let remaining = Math.max(0, 6 - gap);
  for (let p = first; p; p = next[p.id]) {
    const length = flat(point, p);
    if (remaining < length) {
      const t = remaining / length;
      return { x: point.x + (p.x - point.x) * t, z: point.z + (p.z - point.z) * t };
    }
    remaining -= length;
    point = p;
  }
  return point;
}

function nextPoint(run, road) {
  const { hero, part, story } = run;
  if (part === 'hearth') {
    if (!story.landed) return { name: 'land', ...road.from };
    if (!story.resting && !story.kindled) return road.to.find(p => p.name === 'bench');
    if (!story.book) return road.to.find(p => p.name === 'lectern');
    const kept = road.to.find(p => p.name.startsWith('to-') && run.lost?.goal === `${part}:${p.name}`);
    if (kept) return kept;
    return road.to.reduce((best, p) => p.name.startsWith('to-') && (!best || flat(hero, p) < flat(hero, best)) ? p : best, null);
  }
  if (part === 'meadow' && !run.lit?.includes(part)) {
    return road.to.find(p => p.name === (run.stepName === 'free' ? 'bowl' : 'court'));
  }
  return null;
}

export function lostPhase(run, events) {
  if (run.tale?.phase === 'shore') return;
  const road = levelOf(run).toys?.[run.part]?.road;
  const goal = road && nextPoint(run, road);
  const name = goal ? `${run.part}:${goal.name}` : null;
  if (!name && !run.lost) return;
  const lost = run.lost ??= { goal: null, best: null, ticks: 0, count: {} };
  if (lost.goal !== name) Object.assign(lost, { goal: name, best: null, ticks: 0 });
  if (!goal || (lost.count[run.part] ?? 0) >= 3 || run.status !== 'play' || run.paused || run.film ||
      run.tale?.hunt === 'active' || run.tale?.offer || run.story.hive?.state === 'carried' ||
      run.enemies.some(e => e.hp > 0 && !['sleep', 'asleep', 'awake', 'dead'].includes(e.state) && flat(run.hero, e) <= 20)) return;

  let path;
  if (lost.best === null || run.tick % UPDATE === 0) {
    path = alongRoad(road, goal, run.hero);
    const distance = path?.distance;
    if (Number.isFinite(distance)) {
      if (lost.best === null) lost.best = distance;
      else if (distance <= lost.best - 3) Object.assign(lost, { best: distance, ticks: 0 });
    }
  }
  if (++lost.ticks < WAIT) return;
  path ??= alongRoad(road, goal, run.hero);
  if (!path || !Number.isFinite(path.distance)) return;
  const { x, z } = aheadOf(path);
  lost.ticks = 0;
  lost.count[run.part] = (lost.count[run.part] ?? 0) + 1;
  events.push({ type: 'wayHint', x, z, silent: silent(run) });
}
