import { roadGrid } from './grid.js';
import { levelOf } from './levels/index.js';
import { silent } from './story.js';

const WAIT = 90 * 60, UPDATE = 30;
// Each expansion can sample four neighbours. Leave room for the goal and hero samples as well.
export const WAY_HINT_BUDGET = 300;
const fields = new WeakMap();
const flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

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
  const data = levelOf(run).toys?.[run.part], road = data?.road;
  const goal = road && nextPoint(run, road);
  const name = goal ? `${run.part}:${goal.name}` : null;
  if (!name && !run.lost) return;
  const lost = run.lost ??= { goal: null, best: null, ticks: 0, count: {} };
  if (lost.goal !== name) Object.assign(lost, { goal: name, best: null, ticks: 0 });
  if (!goal || (lost.count[run.part] ?? 0) >= 3 || run.status !== 'play' || run.paused || run.film ||
      run.tale?.hunt === 'active' || run.tale?.offer || run.story.hive?.state === 'carried' ||
      run.enemies.some(e => e.hp > 0 && !['sleep', 'asleep', 'awake', 'dead'].includes(e.state) && flat(run.hero, e) <= 20)) return;

  let cache = fields.get(run);
  if (!cache) fields.set(run, cache = new Map());
  let field = cache.get(name);
  if (!field) {
    // Open the story gates for measuring progress, and leave breakable toys off the static road.
    const check = { ...run, world: null, gates: { ...run.gates } };
    for (const c of levelOf(run).colliders) if (c.gate) check.gates[c.gate] = 'open';
    field = { search: roadGrid(check, road.bounds ?? data.bounds, { staticRoad: true, spacing: 1 }).distanceTo(goal), ready: false };
    cache.set(name, field);
  }
  const wasReady = field.ready;
  field.ready ||= field.search.advance(WAY_HINT_BUDGET);
  if (field.ready && (!wasReady || run.tick % UPDATE === 0)) {
    const distance = field.search.distance(run.hero);
    if (distance !== null) {
      if (lost.best === null) lost.best = distance;
      else if (distance <= lost.best - 3) Object.assign(lost, { best: distance, ticks: 0 });
    }
  }
  if (++lost.ticks < WAIT || !field.ready) return;
  lost.ticks = 0;
  lost.count[run.part] = (lost.count[run.part] ?? 0) + 1;
  events.push({ type: 'wayHint', x: goal.x, z: goal.z, silent: silent(run) });
}
