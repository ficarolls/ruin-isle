// The blows of the Keeper and of Tavi: one record per blow, read by the rules, the hero on screen, trails, sound, bots
// and `look`. A place turns the Keeper's on with `rules.arsenal`; the isle gives Tavi his, which grow with the fires lit.
// Elsewhere the old three sword strikes (0, 1, 2) stay as they were. A record never names who swings it.
import { levelOf } from './levels/index.js';
import { position, radians } from './enemies.js';
import { TALL } from './space.js';
import { ALL_CARDS, CARDS } from './cards.js';

/** The four powers the Hollow King takes, in the order he takes them. */
export const POWERS = ['hammer', 'spear', 'dawn', 'fire'];

// weapon: what is in the hands; power: the power the blow needs; shape: how its mark is drawn; motion: how the body moves.
const KINDS = {
  cut: { weapon: 'sword', shape: 'sector', motion: 'step' },
  dive: { weapon: 'sword', shape: 'circle', motion: 'plunge' },
  counter: { weapon: 'sword', shape: 'circle', motion: 'stand' },
  finish: { weapon: 'sword', shape: 'circle', motion: 'finish' },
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

/** Tavi's four powers on the isle, in the order of the places; the fire of his sword is `flame`. */
export const TAVI_POWERS = ['spear', 'flame', 'hammer', 'dawn'];
/** The three arts the memories teach. */
export const ARTS = ['counter', 'plunge', 'finish'];

export const taviOn = run => Boolean(levelOf(run).isle);
export const arsenalOn = run => Boolean(levelOf(run).rules.arsenal) || taviOn(run);

/** How the hero moves here: walk and sprint speed (m/s), ticks to full haste and to full stride. The Keeper has his
 * own (the vigil); Tavi on the isle and everywhere else the hero's (tuning.hero). The rules, the bots and the inspector
 * read only this. */
export const gaitOf = run => arsenalOn(run) && !taviOn(run) && run.tuning.keeper?.gait || run.tuning.hero;

/**
 * The Keeper's powers and Dawn charge live in `run.story`, whole where a place has none yet.
 * Tavi's live in the run itself (`run.powers`, `run.lit`, `run.arts`, `run.charge`): he wins them back one by one.
 */
export function arm(run) {
  if (taviOn(run)) {
    run.powers ??= Object.fromEntries(TAVI_POWERS.map(name => [name, false]));
    run.lit ??= [];
    run.arts ??= Object.fromEntries(ARTS.map(name => [name, false]));
    run.charge ??= 0;
    // The isle's chests know all eighteen gifts; offer() keeps out those whose power is not won.
    if (run.gifts.length === CARDS.length) run.gifts = ALL_CARDS.map(card => card.id);
    // A fresh encounter gives Tavi his whole hearts and a body as tall as the space needs.
    if (run.hero) Object.assign(run.hero, { tall: TALL, maxHearts: heartsOf(run, run.help), hearts: heartsOf(run, run.help) });
    return;
  }
  run.story.powers ??= Object.fromEntries(POWERS.map(name => [name, true]));
  run.story.charge ??= 0;
}

const powersOf = run => taviOn(run) ? run.powers : run.story.powers;
// In a memory he is young Halden with a sword and no powers yet (run.story.young, the terrace).
export const has = (run, power) => !power || !run.story?.young && Boolean(powersOf(run)?.[power]);
export const knows = (run, art) => taviOn(run) && (Boolean(run.arts?.[art]) || art === 'counter' && !!run.story?.young);
const chargeOf = run => taviOn(run) ? run.charge : run.story.charge;
function setCharge(run, value) {
  if (taviOn(run)) run.charge = value;
  else run.story.charge = value;
}

/** How many fires Tavi has lit: the stage of his sword, 0 (the shard) to 4 (Halden's sword). */
export const stage = run => Math.min(4, run.lit?.length ?? 0);

/** The blows of the chain that the powers still allow, in order: Tavi's two cuts, then the spear's whirl or a third cut, then the hammer. */
export function chain(run) {
  if (!taviOn(run)) return CHAIN.filter(name => has(run, KINDS[name].power));
  return ['cut', 'cut', has(run, 'spear') ? 'whirl' : 'cut', ...has(run, 'hammer') ? ['smash'] : []];
}

/** Tavi's numbers for one blow: the sword grows with each fire, the weapons of the Keeper stay as Halden left them. */
function taviSpec(run, name, index) {
  const t = run.tuning.tavi, grow = t.scale[stage(run)], cards = run.cards ?? [];
  const edge = cards.includes('edge') ? run.tuning.cards.edgeReach : 0;
  const quick = cards.includes('quick');
  if (name === 'cut') {
    const at = Math.min(index, 2);
    return {
      times: (quick ? t.cut.quick : t.cut.times)[at], damage: t.cut.damage[at] * grow, freeze: t.cut.freeze[at],
      reach: t.reach[stage(run)] + edge, arc: t.cut.arcs[at] + (edge ? run.tuning.cards.edgeArc : 0), cut: at
    };
  }
  const spec = t[name];
  const times = quick && spec.quick ? spec.quick : spec.times;
  const reach = spec.reach !== undefined ? spec.reach + edge : undefined;
  return { ...spec, times, damage: spec.damage * grow, reach, ...name === 'lunge' ? { length: spec.length + edge } : {} };
}

/** The whole record of one blow: name, weapon, ticks, shape, damage, hit-stop, motion and whether it ends the chain. */
export function record(run, name, index = 0) {
  const kind = KINDS[name];
  const links = chain(run);
  const spec = taviOn(run) ? taviSpec(run, name, index) : run.tuning.keeper[SPEC[name]];
  return {
    name, ...kind, times: spec.times, damage: spec.damage, freeze: spec.freeze,
    last: kind.motion === 'step' ? index >= links.length - 1 : true, spec
  };
}

/**
 * Which blow a press of strike gives now. `index` is the place in the chain; `air`, `running` and `rolled`
 * say how the hero stands. Null in the air without the hammer: the press waits for the ground, as on the meadow.
 * Tavi falls on a foe from the air once the second memory taught him; with the hammer the fall becomes the hammer's.
 * The finish goes before every other blow: the sim asks `finishing` first.
 */
export function choose(run, { index = 0, air = false, running = false, rolled = false } = {}) {
  if (air) {
    if (taviOn(run)) return knows(run, 'plunge') ? record(run, has(run, 'hammer') ? 'plunge' : 'dive') : null;
    return has(run, 'hammer') ? record(run, 'plunge') : null;
  }
  if ((running || rolled) && has(run, 'spear')) return record(run, 'lunge');
  const links = chain(run), at = index % links.length;
  return record(run, links[at], at);
}

/** The mark a blow leaves this tick. `from` is where a lunge began. */
export function shape(run, move, hero, from) {
  const { spec } = move, { fx, fz } = hero;
  if (move.name === 'counter' || move.name === 'finish') return { kind: 'circle', ...position(hero), fx, fz, r: spec.reach };
  if (move.shape === 'sector') return { kind: 'sector', ...position(hero), fx, fz, r: spec.reach, half: radians(spec.arc / 2) };
  if (move.name === 'lunge') {
    // Stopped by an edge or a wall, the spear reaches no farther than the body went.
    const travelled = Math.hypot(hero.x - from.x, hero.z - from.z);
    return { kind: 'line', ...position(from), fx, fz, length: Math.min(spec.length, travelled + (hero.lungeBlocked ? 0 : spec.tip)), width: spec.width };
  }
  const ahead = spec.ahead ?? 0;
  return { kind: 'circle', x: hero.x + fx * ahead, z: hero.z + fz * ahead, fx, fz, r: spec.reach };
}

/** Giants: a common hit on them does not stop the world (design decision 22); only great moments do. Here only the
 * isle's guardians (the Stone Watcher): the prologue's colossus and King come with the rest of guardian-motion's
 * changes when its branch is joined (alone, the rule lets a clumsy player beat the King). */
export const BIG_FOES = new Set(['guardian']);

/**
 * A great moment against a giant (a block sent back, a stagger, a part broken off, the finish) stops the world for
 * `ticks` (5 to 8), never twice within `gap` ticks (1.5 s). The place's script calls it. Gives whether it stopped.
 */
export function greatMoment(run, ticks = 6, gap = 90) {
  if (run.story.momentAt != null && run.tick - run.story.momentAt < gap) return false;
  run.story.momentAt = run.tick;
  run.freeze = Math.max(run.freeze, Math.max(5, Math.min(8, ticks)));
  return true;
}

/**
 * A sword that has lost its fire still cuts, but weaker; only a place with fire has it at all.
 * Tavi's blade burns with the flame power, and for a while after it touched any open flame (`kindle`).
 */
export function burning(run) {
  if (taviOn(run)) return has(run, 'flame') || (run.hero?.litUntil ?? 0) > run.tick;
  return Boolean(levelOf(run).rules.fire) && (!arsenalOn(run) || has(run, 'fire'));
}

/** An open flame lights Tavi's blade for `tavi.lit` ticks, so no place needs the flame power to burn. */
export function kindle(run, events) {
  if (!taviOn(run)) return;
  const was = burning(run);
  run.hero.litUntil = run.tick + run.tuning.tavi.lit;
  if (!was) events.push({ type: 'kindle' });
}

/** A fire is lit: Tavi grows. One more heart, all hearts full, a longer sword (read from `run.lit` by `stage`). */
export function grow(run, part, events) {
  arm(run);
  if (!run.lit.includes(part)) run.lit.push(part);
  const { hero } = run;
  hero.maxHearts = heartsOf(run, run.help);
  if (hero.hearts < hero.maxHearts) events.push({ type: 'heal', amount: hero.maxHearts - hero.hearts });
  hero.hearts = hero.maxHearts;
  events.push({ type: 'grow', stage: stage(run) });
}

/** A gift taken on the isle: Stone Heart gives its two containers and fills two hearts. */
export function chosen(run, id, events) {
  if (id !== 'heart') return;
  const { hero } = run;
  hero.maxHearts = heartsOf(run, run.help);
  const restored = Math.min(run.tuning.cards.heart, hero.maxHearts - hero.hearts);
  hero.hearts += restored;
  if (restored) events.push({ type: 'heal', amount: restored });
}

/** Tavi's heart containers: five, one a fire, two from Stone Heart, two from help; never more than 13. */
export function heartsOf(run, help = false) {
  const { hero, cards } = run.tuning;
  return Math.min(13, hero.hearts + stage(run) + (run.cards?.includes('heart') ? cards.heart : 0) + (help ? 2 : 0));
}

/** Landed blows and kills fill the Dawn; it is full at `hits`. Gives true when it just became full. */
export function charge(run, count) {
  if (!count || !has(run, 'dawn') || chargeOf(run) >= 1) return false;
  // First Light fills the Dawn a third faster.
  const hits = run.tuning.keeper.dawn.hits * (run.cards?.includes('firstLight') ? 2 / 3 : 1);
  // Sums of 1/14 fall short of 1 by a rounding error: what is that close is full.
  let value = Math.min(1, chargeOf(run) + count / hits);
  if (value > 1 - 1e-9) value = 1;
  setCharge(run, value);
  return value >= 1;
}

/** The Dawn is full at once: after rest, at the start of a guardian, after a finish. Gives true if it was not full before. */
export function fill(run, events) {
  if (!has(run, 'dawn') || chargeOf(run) >= 1) return false;
  setCharge(run, 1);
  events.push({ type: 'dawnReady' });
  return true;
}

export const spend = run => setCharge(run, 0);
export const dawnReady = run => arsenalOn(run) && has(run, 'dawn') && chargeOf(run) >= 1;

/** The row of four fires on the screen (src/app/fires.js), always spear, flame, hammer, Dawn. */
export const FIRE_ROW = ['spear', 'flame', 'hammer', 'dawn'];
/**
 * The four fires as the screen shows them, for the Keeper and for Tavi alike (openspec four-fires hud-fires.md):
 * `burning` owned now (a fire not won yet, or taken, is cold), `ready` usable at this moment (a burning blade, a full
 * Dawn), `dawn` its charge 0..1, `life` the Keeper's strength in the King's duel (null elsewhere: on the isle hearts are
 * the life), `quiet` after the hour's end (the powers are lent back and work, they glow calmly).
 */
export function firesOf(run) {
  const tavi = taviOn(run), name = n => !tavi && n === 'flame' ? 'fire' : n;
  const owned = FIRE_ROW.map(n => has(run, name(n)));
  const ready = FIRE_ROW.map((n, i) => owned[i] && (n === 'flame' ? burning(run) : n === 'dawn' ? dawnReady(run) : false));
  return { burning: owned, ready, dawn: chargeOf(run) ?? 0, life: !tavi && typeof run.story?.life === 'number' ? run.story.life : null,
    quiet: tavi && !!run.tale?.over };
}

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
