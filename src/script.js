import { deal, giftsFor } from './cards.js';

export function gate(run, name, value, events) {
  if (run.gates[name] === value) return;
  run.gates[name] = value;
  run.gateTick[name] = 0;
  if (value !== 'opening') events.push({ type: 'gate', name, open: value === 'open' });
}

export function changeStep(run, name, events) {
  run.stepName = name;
  run.stepTick = 0;
  events.push({ type: 'step', name }, { type: 'checkpoint' });
}

export function heal(run, amount, events) {
  const { hero } = run;
  const restored = Math.min(amount, hero.maxHearts - hero.hearts);
  hero.hearts += restored;
  if (restored) events.push({ type: 'heal', amount: restored });
}

/** Presses that wait for their moment are forgotten when the game stops or the hero is moved; a Dawn press too.
 * The buffer keeps its shape: a run without the Dawn (the meadow's old recordings) gets no `power` field. */
export function dropPresses(run) {
  run.buffer = 'power' in (run.buffer ?? {}) ? { strike: false, dash: false, jump: 0, power: false } : { strike: false, dash: false, jump: 0 };
}

export function dropHeart(run, id, { x, z }, events) {
  run.pickups.push({ id, x, z, until: run.tick + run.tuning.pickup.life });
  events.push({ type: 'heartDrop', id, x, z });
}

/** Taking Seeker late is useful only when it is the last gift left. */
export function chestPool(run, anotherSecret) {
  const eligible = run.powers ? giftsFor(run.powers, run.gifts) : run.gifts;
  if (anotherSecret) return eligible;
  const pool = eligible.filter(id => id !== 'seeker');
  return pool.some(id => !run.cards.includes(id)) ? pool : eligible;
}

/** Opens the choice of three gifts from `chest`; a place may narrow the `pool` to the gifts that can still do something. */
export function offer(run, events, chest = 'small', pool = run.gifts) {
  // On the isle no chest offers a gift whose power the hero has not won back.
  const gifts = deal(run.seed, run.cards, chest, run.powers ? giftsFor(run.powers, pool) : pool);
  // A chest with nothing left to give heals the hero whole instead, and the game goes on.
  if (!gifts.length) {
    heal(run, run.hero.maxHearts, events);
    events.push({ type: 'chestHeal', chest });
    return false;
  }
  run.status = 'choosing';
  run.offerFrom = chest;
  run.offer = gifts;
  dropPresses(run);
  events.push({ type: 'offer' });
  return true;
}
