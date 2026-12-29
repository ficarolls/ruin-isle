import { choose, record, shape } from '../../arsenal.js';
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
      path[t] = { x: actor.x, z: actor.z, lift: plunge && t < first ? 2 * (first - t) / wind : 0, weapon: move.weapon };
      if (t < first || t >= first + active || plunge && t !== first) continue;
      const color = plunge || light || move.name === 'crack' ? 'violet' : 'white';
      marks.push({ ...shape(keeper, move, actor, from), ...blowSpan(actor.y), id: run.nextId++, enemyId: e.id,
        cast, swing, move: move.name, t: 0, total: t, due: run.tick + t, glintColor: color, follow: t !== first,
        amount: color === 'white' ? 1 : 2, body: !light, ...(light ? { release: run.tick + first } : {}) });
    }
    start = first + active + rest;
  }
  e.path = path;
  return { marks, total: start };
}

const attack = (far, open, near = 0) => ({ far, near, open, paced: false });
export const teacher = {
  name: 'halden', hp: 930, radius: .35, tall: 2, speed: 3.6, shift: 90, armor: .1,
  // A light series ends in a short guard. Every third completed series leaves
  // him open, as do both heavy moves. A counter still wins the full opening.
  link: 0, recover: 12, rest: 54,
  parts: [
    { moves: ['pair', 'rush'] },
    { below: 2 / 3, moves: ['pair', 'exchange', 'rush'] },
    { below: 1 / 3, moves: ['exchange', 'plunge', 'dawn', 'rush'] }
  ],
  moves: { pair: attack(3, 0), exchange: attack(3.5, 0), rush: attack(7.5, 0, 3), plunge: attack(3.6, 32), dawn: attack(9, 32) },
  frames,
  drive(run, e) {
    const p = e.path[e.stateTick];
    if (p) Object.assign(e, p);
    return true;
  }
};
