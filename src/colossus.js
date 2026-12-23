// The guardian's three blows. The square keeps the story of its awakening and finish.
import { seeded } from './cards.js';

const MOVES = ['fist', 'sweep', 'stomp'];
const SALT = 0x749af35b;
export const newColossus = () => ({ move: 'fist', next: null, last: null, picks: 0 });

export function stalk(run, e, gap) {
  const spec = run.tuning.colossus;
  if (e.next && gap > spec[e.next].far) e.next = null;
  if (!e.next) {
    const moves = MOVES.filter(move => spec[move] && gap <= spec[move].far);
    const fresh = moves.filter(move => move !== e.last);
    const choices = fresh.length ? fresh : moves;
    if (choices.length) e.next = choices[Math.floor(seeded(run.seed, SALT + e.picks++)() * choices.length)];
  }
  const ready = e.next !== null && run.tick >= e.avoidUntil;
  if (ready) e.move = e.next;
  return { ready, speed: gap > e.radius + run.tuning.hero.radius + .45 ? spec.speed : 0, side: 0 };
}

export function warning(run, e) {
  const spec = run.tuning.colossus[e.move], { x, z, fx, fz } = e;
  const circle = (ahead, r, total) => ({ kind: 'circle', x: x + fx * ahead, z: z + fz * ahead, r, total, harm: spec.harm });
  if (e.move === 'fist') return [circle(spec.ahead, spec.reach, spec.tell)];
  if (e.move === 'sweep') return [{ ...circle(0, spec.reach, spec.tell), low: true }];
  return spec.times.map((total, index) => circle(spec.ahead[index], spec.reach[index], total));
}

export function refused(e) {
  e.last = e.move;
  e.next = null;
}

export function afterBlow(run, e, events) {
  const ticks = run.tuning.colossus.open;
  Object.assign(e, { last: e.move, next: null, state: 'tired', stateTick: 0, stateTicks: ticks });
  events.push({ type: 'tired', id: e.id, enemyType: e.type, x: e.x, z: e.z });
}
