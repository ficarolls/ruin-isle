import { blowSpan } from '../../space.js';
import { doors } from '../isle/make.js';

export const STANCE = 30;
const sword = [{ weapon: 'sword' }, { weapon: 'sword', index: 1 }];
const orders = {
  pair: sword,
  exchange: [...sword, { weapon: 'spear', swap: true }, { weapon: 'hammer', swap: true }],
  rush: [{ weapon: 'spear', running: true }],
  plunge: [{ weapon: 'hammer', air: true }],
  dawn: [{}]
};

// Use the Keeper's weapon set even though the hero of this run is Tavi.
// One cast starts before the first glint. A miss leaves the later frames live.
export function frames(run, e, cast) {
  const { choose, record, shape } = doors;
  const keeper = { level: 'vigil', tuning: run.tuning, story: { powers: { spear: true, hammer: true, dawn: true } } };
  const actor = { x: e.x, z: e.z, y: e.y, fx: e.fx, fz: e.fz };
  const marks = [], path = [];
  let start = STANCE;
  for (const [swing, order] of orders[e.move].entries()) {
    const move = order.weapon ? choose(keeper, order) : record(keeper, 'dawn');
    const [wind, active, rest] = move.times;
    const plunge = move.motion === 'plunge', light = move.name === 'dawn';
    const from = { x: actor.x, z: actor.z };
    actor.lungeBlocked = false;
    const stride = d => doors.groundDashStride(run, actor, d * e.fx, d * e.fz, d);
    if (move.motion === 'step') stride(run.tuning.sword.advance);
    const first = start + wind;
    for (let t = start; t < first + active + rest; t++) {
      if (t >= first && t < first + active && move.motion === 'lunge' && !actor.lungeBlocked) {
        actor.lungeBlocked = stride(move.spec.length / active);
      }
      const crosses = move.motion === 'step' && t === start || move.motion === 'lunge' && t >= first && t < first + active;
      path[t] = { crosses, x: actor.x, z: actor.z, lift: plunge && t < first ? 2 * (first - t) / wind : 0, weapon: move.weapon };
      if (t < first || t >= first + active || plunge && t !== first) continue;
      const color = plunge || light || move.name === 'crack' ? 'violet' : 'white';
      const area = shape(keeper, move, actor, from);
      if (move.motion === 'lunge') path[t].tip = Math.max(0, area.length - Math.hypot(actor.x - from.x, actor.z - from.z));
      marks.push({ ...area, ...blowSpan(actor.y), id: run.nextId++, enemyId: e.id,
        cast, swing, move: move.name, t: 0, total: t, due: run.tick + t, glintColor: color, follow: t !== first,
        amount: color === 'violet' || move.name === 'lunge' ? 2 : 1, body: !light, ...(light ? { release: run.tick + first } : {}) });
    }
    start = first + active + rest;
  }
  e.path = path;
  e.weapon = path[STANCE].weapon;
  return { marks, total: start };
}

// Keep the announced path while bodies overlap. When it ends or is cut
// short, Halden makes room on his own floor. Tavi never pays for the separation.
export function partBodies(run, e) {
  if (!e.passHero) return;
  const h = run.hero, dx = e.x - h.x, dz = e.z - h.z;
  const gap = Math.hypot(dx, dz), radius = e.radius + run.tuning.hero.radius;
  if (gap >= radius || run.status !== 'play' || e.state === 'awake') {
    e.passHero = false;
    return;
  }
  if (e.state === 'tell' && e.stateTick < e.stateTicks - 1) return;
  const x = gap ? dx / gap : -e.fx, z = gap ? dz / gap : -e.fz;
  for (const [fx, fz] of [[x, z], [-z, x], [z, -x], [-x, -z]]) {
    const point = { x: e.x, y: e.y, z: e.z };
    const mx = h.x + fx * (radius + .001) - e.x, mz = h.z + fz * (radius + .001) - e.z;
    if (doors.groundDashStride(run, point, mx, mz, Math.hypot(mx, mz))) continue;
    Object.assign(e, { x: point.x, z: point.z, passHero: false });
    return;
  }
}

export function teacherAnswer(run, e, events) {
  // Only completed counters in the second part earn a single change of rhythm.
  if (e.part !== 1 || e.state === 'shift' || e.state === 'awake') {
    delete e.parries;
    delete e.answered;
  } else if (!e.answered && events.some(a => a.type === 'counter' && a.id === e.id)) {
    e.parries = (e.parries ?? 0) + 1;
  }
  const h = run.hero;
  // His opening still expires on time. Only the start of another stance
  // waits until the player can answer it, including the first free tick.
  if (h.state === 'strike' && h.move?.name === 'finish' && h.finishId === e.id) {
    e.calm = Math.max(e.calm ?? 0, run.tick + 2);
  }
  // Only rolling through Dawn earns M3, never a ward, Nib or an earlier wound.
  if (e.move !== 'dawn') return;
  if (e.state === 'tell' && h.state === 'dash' && h.roll && h.stateTick < run.tuning.dash.guard &&
      !h.immune && events.some(a => a.type === 'contactEnd' && a.cast === e.cast)) e.rolledAt = e.moveTick;
  if (e.state === 'open' && !e.stateTick && e.stateTicks === teacher.moves.dawn.open && e.rolledAt === e.moveTick) {
    e.state = 'stun';
    events.push({ type: 'kneel', id: e.id, enemyType: 'guardian' });
  }
}

const attack = (far, open, near = 0) => ({ far, near, open, paced: false });
export const teacher = {
  name: 'halden', hp: 930, radius: .35, tall: 2, speed: 3.6, shift: 90, armor: .1,
  // A light series ends in a short guard. Every third completed series leaves
  // him open, as do both heavy moves. A counter still wins the full opening.
  link: 0, recover: 12, rest: 36,
  parts: [
    { moves: ['pair', 'rush'] },
    { below: 2 / 3, moves: ['pair', 'exchange', 'rush'] },
    { below: 1 / 3, moves: ['exchange', 'plunge', 'dawn', 'rush'] }
  ],
  moves: { pair: attack(3, 0), exchange: attack(3.5, 0), rush: attack(7, 0), plunge: attack(3.6, 32), dawn: attack(9, 32) },
  frames,
  pick(run, e) {
    if (e.part === 1 && !e.answered && e.parries >= 2 && Math.hypot(run.hero.x - e.x, run.hero.z - e.z) <= teacher.moves.plunge.far) {
      e.answered = true;
      return 'plunge';
    }
    return null;
  },
  drive(run, e) {
    const p = e.path[e.stateTick];
    if (p) {
      const { crosses, tip, ...pose } = p;
      Object.assign(e, pose);
      if (crosses) e.passHero = true;
    }
    return true;
  }
};
