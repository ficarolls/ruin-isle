// The Keeper's blows: one record per blow, read by the rules, the hero on screen, trails, sound, bots and `look`.
// A place turns it on with `rules.arsenal`; elsewhere the old three sword strikes (0, 1, 2) stay as they were.
import { levelOf } from './levels/index.js';
import { position, radians } from './enemies.js';

/** The four powers the Hollow King takes, in the order he takes them. */
export const POWERS = ['hammer', 'spear', 'dawn', 'fire'];

// weapon: what is in the hands; power: the power the blow needs; shape: how its mark is drawn; motion: how the body moves.
const KINDS = {
  slash: { weapon: 'sword', shape: 'sector', motion: 'step' },
  backslash: { weapon: 'sword', shape: 'sector', motion: 'step' },
  whirl: { weapon: 'spear', power: 'spear', shape: 'circle', motion: 'step' },
  smash: { weapon: 'hammer', power: 'hammer', shape: 'circle', motion: 'step' },
  lunge: { weapon: 'spear', power: 'spear', shape: 'line', motion: 'lunge' },
  plunge: { weapon: 'hammer', power: 'hammer', shape: 'circle', motion: 'plunge' },
  dawn: { weapon: 'dawn', power: 'dawn', shape: 'circle', motion: 'stand' }
};
const CHAIN = ['slash', 'backslash', 'whirl', 'smash'];
const SPEC = { slash: 'slash', backslash: 'slash', whirl: 'whirl', smash: 'smash', lunge: 'lunge', plunge: 'plunge', dawn: 'dawn' };

export const arsenalOn = run => Boolean(levelOf(run).rules.arsenal);

/** How the hero moves here: walk and sprint speed (m/s), ticks to full haste and to full stride. The Keeper has his
 * own; everywhere else the hero's (tuning.hero). The rules, the bots and the inspector read only this. */
export const gaitOf = run => arsenalOn(run) && run.tuning.keeper?.gait || run.tuning.hero;

/** The powers and the Dawn charge live in `run.story`; a place that has none yet gets them whole. */
export function arm(run) {
  run.story.powers ??= Object.fromEntries(POWERS.map(name => [name, true]));
  run.story.charge ??= 0;
}

export const has = (run, power) => !power || Boolean(run.story.powers?.[power]);

/** The blows of the chain that the powers still allow, in order. */
export const chain = run => CHAIN.filter(name => has(run, KINDS[name].power));

/** The whole record of one blow: name, weapon, ticks, shape, damage, hit-stop, motion and whether it ends the chain. */
export function record(run, name, index = 0) {
  const kind = KINDS[name], spec = run.tuning.keeper[SPEC[name]];
  const links = chain(run);
  return {
    name, ...kind, times: spec.times, damage: spec.damage, freeze: spec.freeze,
    last: kind.motion === 'step' ? index >= links.length - 1 : true, spec
  };
}

/**
 * Which blow a press of strike gives now. `index` is the place in the chain; `air`, `running` and `rolled`
 * say how the hero stands. Null in the air without the hammer: the press waits for the ground, as on the meadow.
 */
export function choose(run, { index = 0, air = false, running = false, rolled = false } = {}) {
  if (air) return has(run, 'hammer') ? record(run, 'plunge') : null;
  if ((running || rolled) && has(run, 'spear')) return record(run, 'lunge');
  const links = chain(run), at = index % links.length;
  return record(run, links[at], at);
}

/** The mark a blow leaves this tick. `from` is where a lunge began. */
export function shape(run, move, hero, from) {
  const { spec } = move, { fx, fz } = hero;
  if (move.shape === 'sector') return { kind: 'sector', ...position(hero), fx, fz, r: spec.reach, half: radians(spec.arc / 2) };
  if (move.name === 'lunge') {
    // Stopped by an edge or a wall, the spear reaches no farther than the body went.
    const travelled = Math.hypot(hero.x - from.x, hero.z - from.z);
    return { kind: 'line', ...position(from), fx, fz, length: Math.min(spec.length, travelled + (hero.lungeBlocked ? 0 : spec.tip)), width: spec.width };
  }
  const ahead = spec.ahead ?? 0;
  return { kind: 'circle', x: hero.x + fx * ahead, z: hero.z + fz * ahead, fx, fz, r: spec.reach };
}

/** A sword that has lost its fire still cuts, but weaker; only a place with fire has it at all. */
export const burning = run => Boolean(levelOf(run).rules.fire) && (!arsenalOn(run) || has(run, 'fire'));

/** Landed blows and kills fill the Dawn; it is full at `hits`. Gives true when it just became full. */
export function charge(run, count) {
  const { story } = run;
  if (!count || !has(run, 'dawn') || story.charge >= 1) return false;
  // Sums of 1/14 fall short of 1 by a rounding error: what is that close is full.
  story.charge = Math.min(1, story.charge + count / run.tuning.keeper.dawn.hits);
  if (story.charge > 1 - 1e-9) story.charge = 1;
  return story.charge >= 1;
}

export const dawnReady = run => arsenalOn(run) && has(run, 'dawn') && run.story.charge >= 1;

/** By the third wave the Dawn is always full, however the first two went. */
export function keepPromise(run, events) {
  const { story } = run;
  if (!(story.wave >= 3) || story.promised) return;
  story.promised = true;
  // The place may have filled it already as the wave began; the cue that it is ready sounds either way.
  if (has(run, 'dawn')) {
    story.charge = 1;
    events.push({ type: 'dawnReady' });
  }
}

/** The Hollow King takes a power: it drops out of the chain at once. `index` is the fire that goes out. */
export function take(run, name, index, events) {
  if (!has(run, name)) return;
  run.story.powers[name] = false;
  if (name === 'dawn') run.story.charge = 0;
  events.push({ type: 'lost', name, index });
}
