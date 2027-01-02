// The blows of the Keeper and of Tavi: one record per blow, read by the rules, the hero on screen, trails, sound, bots
// and `look`. A place turns the Keeper's on with `rules.arsenal`; the isle gives Tavi his, which grow with the fires lit.
// Elsewhere the old three sword strikes (0, 1, 2) stay as they were. A record never names who swings it.
import { levelOf } from './levels/index.js';
import { clearRay, distance, facingToward, hittable, position, radians } from './enemies.js';
import { TALL } from './space.js';
import { ALL_CARDS, CARDS } from './cards.js';
import { hammerTarget } from './toys.js';

/** The four powers the Hollow King takes, in the order he takes them. */
export const POWERS = ['hammer', 'spear', 'dawn', 'fire'];

// weapon: what is in the hands; power: the power the blow needs; shape: how its mark is drawn; motion: how the body moves.
export const KINDS = {
  cut: { weapon: 'sword', shape: 'sector', motion: 'step' },
  // downcut: Tavi's sword falling from the air before the hammer (the spear's dive is the Keeper's).
  downcut: { weapon: 'sword', shape: 'circle', motion: 'plunge' },
  counter: { weapon: 'sword', shape: 'circle', motion: 'stand' },
  finish: { weapon: 'sword', shape: 'circle', motion: 'finish' },
  slash: { weapon: 'sword', shape: 'sector', motion: 'step' },
  backslash: { weapon: 'sword', shape: 'sector', motion: 'step' },
  whirl: { weapon: 'spear', power: 'spear', shape: 'circle', motion: 'step' },
  smash: { weapon: 'hammer', power: 'hammer', shape: 'circle', motion: 'step' },
  lunge: { weapon: 'spear', power: 'spear', shape: 'line', motion: 'lunge' },
  plunge: { weapon: 'hammer', power: 'hammer', shape: 'circle', motion: 'plunge' },
  dawn: { weapon: 'dawn', power: 'dawn', shape: 'circle', motion: 'stand' },
  // Holds (design decision 18). The throw aims while the button stays down and lets the spear go on release.
  // The longer chain (design decision 18): a thrust of the spear and a rising cut of the sword.
  thrust: { weapon: 'spear', power: 'spear', shape: 'line', motion: 'step' },
  rise: { weapon: 'sword', shape: 'sector', motion: 'step' },
  // A tap right after a roll: a low sweep that knocks the small ones down.
  sweep: { weapon: 'sword', shape: 'circle', motion: 'step', knock: true },
  throw: { weapon: 'spear', power: 'spear', shape: 'none', motion: 'aim', finisher: true },
  crack: { weapon: 'hammer', power: 'hammer', shape: 'circle', motion: 'step', finisher: true, knock: true },
  launch: { weapon: 'sword', shape: 'sector', motion: 'launch', finisher: true },
  air1: { weapon: 'sword', shape: 'sector', motion: 'hang' },
  air2: { weapon: 'sword', shape: 'sector', motion: 'hang' },
  air3: { weapon: 'sword', shape: 'sector', motion: 'hang' },
  storm: { weapon: 'spear', power: 'spear', shape: 'line', motion: 'storm', finisher: true },
  wheel: { weapon: 'sword', shape: 'circle', motion: 'wheel', finisher: true },
  // keeper-weapons: the blows each weapon lacked. heave: the hammer's second tap, a flat swing round at the waist;
  // ram: the hammer on the run, the shoulder and the haft driven through a line; dive: the spear from the air, down
  // point first where he lands; upswing: the hammer out of a roll, from under up, throwing the small ones high.
  heave: { weapon: 'hammer', power: 'hammer', shape: 'sector', motion: 'step' },
  ram: { weapon: 'hammer', power: 'hammer', shape: 'line', motion: 'lunge', knock: true },
  dive: { weapon: 'spear', power: 'spear', shape: 'circle', motion: 'plunge' },
  upswing: { weapon: 'hammer', power: 'hammer', shape: 'sector', motion: 'step', tosses: true }
};
// Each weapon's set, one grammar for all three (keeper-weapons): its chain of three taps, its hold, its great finisher
// (tap tap hold), its blow on the run, in the air and after a roll, and the blow that opens it in the middle of a
// chain of another weapon (the switch blow). Null: that press waits, as a press in the air always did.
export const SETS = {
  // The sword's tap in the air is its air chain (air1, air2, air3 by the cuts already made in this jump).
  sword: { chain: ['slash', 'backslash', 'rise'], hold: 'launch', finish: 'wheel', run: 'rise', air: 'air1', roll: 'sweep', swap: 'rise' },
  spear: { chain: ['thrust', 'thrust', 'whirl'], hold: 'throw', finish: 'storm', run: 'lunge', air: 'dive', roll: 'whirl', swap: 'lunge' },
  hammer: { chain: ['smash', 'heave', 'smash'], hold: 'crack', finish: 'smash', run: 'ram', air: 'plunge', roll: 'upswing', swap: 'crack' }
};
/** The old chain of six through all three weapons; only places where the player does not pick the weapon use it. */
export const ROUTES = {
  A: ['slash', 'backslash', 'whirl', 'thrust', 'rise', 'smash'],
  B: ['backslash', 'thrust', 'slash', 'whirl', 'rise', 'smash']
};
// A switch blow and the hammer's great smash (tap tap hold) hit harder than the same clip as a tap.
const SWAP_DAMAGE = 1.5, HEAVY_DAMAGE = 1.6;
const AIR = ['air1', 'air2', 'air3'];
const SPEC = { slash: 'slash', backslash: 'slash', whirl: 'whirl', smash: 'smash', lunge: 'lunge', plunge: 'plunge', dawn: 'dawn', throw: 'throw', crack: 'crack',
  thrust: 'thrust', rise: 'rise', sweep: 'sweep', launch: 'launch', air1: 'air', air2: 'air', air3: 'air', storm: 'storm', wheel: 'wheel',
  heave: 'heave', ram: 'ram', dive: 'dive', upswing: 'upswing' };

/** Tavi's four powers on the isle, in the order of the places; the fire of his sword is `flame`. */
const OFFER_ORDER = ['hammer', 'dawn', 'flame', 'spear'];
export const givenCount = run => (run.part === 'summit' ? run.story?.n : run.parts?.summit?.story?.n) ?? 0;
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
  if (picksWeapon(run) && !weaponsOf(run).includes(run.hero.weapon)) run.hero.weapon = weaponsOf(run)[0];
}

const powersOf = run => taviOn(run) ? run.powers : run.story.powers;
// In a memory he is young Halden with a sword and no powers yet (run.story.young, the terrace). He knows the art its
// lesson teaches while he learns it (`run.story.teach`: the counter in memory 1, the fall from the air in memory 2).
export const has = (run, power) => !power || !run.story?.young && Boolean(powersOf(run)?.[power]);
export const knows = (run, art) => taviOn(run) && (Boolean(run.arts?.[art]) || !!run.story?.young && art === (run.story.teach ?? 'counter'));
const chargeOf = run => taviOn(run) ? run.charge : run.story.charge;
function setCharge(run, value) {
  if (taviOn(run)) run.charge = value;
  else run.story.charge = value;
}

/** The weapons a Keeper can hold, in the order of the keys 1, 2, 3; the power each needs (the sword needs none). */
export const WEAPONS = ['sword', 'spear', 'hammer'];
const WEAPON_POWER = { sword: null, spear: 'spear', hammer: 'hammer' };

/**
 * Whether the player picks the weapon in hand here (decision of keeper-weapons): only where the place itself turns the
 * arsenal on. Not `arsenalOn`, which other places may widen.
 */
export const picksWeapon = run => Boolean(levelOf(run).rules.arsenal);

/** The weapons he owns now, by the powers left: the sword always, then the spear and the hammer while he has them. */
export const weaponsOf = run => WEAPONS.filter(name => has(run, WEAPON_POWER[name]));

/**
 * The blows of the chain that the powers still allow, in order. Tavi on the isle: two cuts, then the spear's whirl or a
 * third cut, then the hammer (the isle has no weapon switcher). The Keeper: his weapon's chain where the player picks it,
 * else a route.
 */
export const chain = (run, route = 'A') => taviOn(run) ? ['cut', 'cut', has(run, 'spear') ? 'whirl' : 'cut', ...has(run, 'hammer') ? ['smash'] : []]
  : picksWeapon(run) ? SETS[run.hero.weapon ?? 'sword'].chain : ROUTES[route].filter(name => has(run, KINDS[name].power));

/** How many fires Tavi has lit: the stage of his sword, 0 (the shard) to 4 (Halden's sword). */
export const stage = run => Math.min(4, run.lit?.length ?? 0);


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
export function record(run, name, index = 0, route = 'A') {
  const kind = KINDS[name];
  const spec = taviOn(run) ? taviSpec(run, name, index) : run.tuning.keeper[SPEC[name]];
  // `index` is the place in the chain; the blow ends the chain when no blow the powers allow comes after it. `route` is
  // a weapon's name where the player picks the weapon (its chain), else the old route A or B; Tavi has his own chain.
  const links = taviOn(run) ? chain(run) : AIR.includes(name) ? AIR : SETS[route]?.chain ?? ROUTES[route];
  const later = links.slice(index + 1).some(next => has(run, KINDS[next].power));
  return {
    name, ...kind, times: spec.times, damage: spec.damage, freeze: spec.freeze, at: index,
    last: (kind.motion === 'step' || kind.motion === 'hang') && !kind.finisher ? !later : true, spec
  };
}

/** What the hammer is wanted for in front of Tavi now: a thing only it breaks, or a digger's heap, within its reach. */
function hammerWanted(run) {
  const { hero } = run, reach = run.tuning.tavi.smash.reach;
  if (hammerTarget(run, hero.x, hero.z, hero.fx, hero.fz, reach)) return true;
  // A temporary prop (the last column) only exists while its place lists it as a solid.
  for (const p of run.solids ?? []) {
    if (!p.hammer) continue;
    const d = distance(hero, p);
    if (d <= reach + p.r && (d <= .3 || (p.x - hero.x) * hero.fx + (p.z - hero.z) * hero.fz >= .3 * d)) return true;
  }
  return run.enemies.some(e => (e.lift ?? 0) < -1 && e.hp > 0 && distance(hero, e) <= reach + (e.radius ?? .7));
}

/**
 * Which blow a press of strike gives now. `index` is the place in the chain; `air`, `running` and `rolled`
 * say how the hero stands. Null in the air without the hammer: the press waits for the ground, as on the meadow.
 * Tavi falls on a foe from the air once the second memory taught him; with the hammer the fall becomes the hammer's.
 * The finish goes before every other blow: the sim asks `finishing` first.
 */
export function choose(run, { index = 0, air = false, running = false, rolled = false, route = 'A', juggling = false, weapon = null, swap = false } = {}) {
  // Tavi on the isle: his own chain, his fall from the air once taught, the spear's lunge from a run or a roll.
  if (taviOn(run)) {
    if (air) return knows(run, 'plunge') ? record(run, has(run, 'hammer') ? 'plunge' : 'downcut') : null;
    if ((running || rolled) && has(run, 'spear')) return record(run, 'lunge');
    // Stone with light in its cracks: with the hammer won, a strike at what only the hammer breaks (cracked stone, a
    // column, the dull crystal, the digger's heap) is the hammer's blow at once, drawn from his back with a wind-up of
    // its own. In a fight the chain stays as it is (driver, isle-cave hands-1).
    if (has(run, 'hammer') && index === 0 && hammerWanted(run)) {
      const blow = record(run, 'smash', chain(run).length - 1);
      return { ...blow, times: run.tuning.tavi.draw.times, drawn: true, last: true };
    }
    const links = chain(run), at = index % links.length;
    return record(run, links[at], at);
  }
  // Three blows in the air, then the press after them is the hammer from the sky (or waits for the ground without it).
  // (Where the player picks the weapon, only with the sword in hand: a switch in the air gives the new weapon's blow.)
  if (air && juggling && index < AIR.length && (!weapon || weapon === 'sword')) return record(run, AIR[index], index);
  if (weapon) {
    // The weapon in hand decides (keeper-weapons). A run, roll or switch blow opens its chain: the next tap is its second.
    const set = SETS[weapon], open = name => ({ ...record(run, name, 0, weapon), last: false, at: 0, opens: true });
    // In the air: the sword's air chain (the cuts of this jump so far), the spear's dive, the hammer from the sky. A
    // switch made in the air gives the new weapon's air blow as its first.
    if (air) return set.air === 'air1' ? record(run, AIR[Math.min(index, AIR.length - 1)], Math.min(index, AIR.length - 1))
      : set.air ? record(run, set.air, 0, weapon) : null;
    // A roll or a run decides before a waiting switch blow: the state when the press counts wins.
    if (rolled) return open(set.roll);
    if (running) return open(set.run);
    if (swap) {
      const blow = open(set.swap);
      return { ...blow, swap: true, damage: Math.round(blow.damage * SWAP_DAMAGE), freeze: blow.freeze + 2 };
    }
    const at = index % set.chain.length;
    return record(run, set.chain[at], at, weapon);
  }
  if (air) return has(run, 'hammer') ? record(run, 'plunge') : null;
  if (rolled) return record(run, 'sweep');
  if (running && has(run, 'spear')) return record(run, 'lunge');
  // The next blow of the route the powers still allow, from this place on; after the last, the route begins again.
  const names = ROUTES[route], from = index % names.length;
  for (const at of [...names.keys()].slice(from).concat([...names.keys()])) {
    if (has(run, KINDS[names[at]].power)) return record(run, names[at], at, route);
  }
  return null;
}

/** Whether a chain blow ends its chain now, with the powers left at this moment (one may have gone since it began). */
export function endsChain(run, move, route = 'A') {
  // A run, roll or switch blow opens its weapon's chain: the next tap is the chain's second.
  if (move.opens) return false;
  if (move.finisher || !(move.motion === 'step' || move.motion === 'hang')) return true;
  const links = taviOn(run) ? chain(run) : AIR.includes(move.name) ? AIR : SETS[move.weapon] && picksWeapon(run) ? SETS[move.weapon].chain : ROUTES[route];
  return !links.slice(move.at + 1).some(next => has(run, KINDS[next].power));
}

/** The mark a blow leaves this tick. `from` is where a lunge began. */
export function shape(run, move, hero, from) {
  const { spec } = move, { fx, fz } = hero;
  if (move.name === 'counter' || move.name === 'finish') return { kind: 'circle', ...position(hero), fx, fz, r: spec.reach };
  if (move.shape === 'sector') return { kind: 'sector', ...position(hero), fx, fz, r: spec.reach, half: radians(spec.arc / 2) };
  if (move.motion === 'storm' && hero.carry) {
    // The storm's last thrust carries him: it cuts along the way, as the lunge does.
    const travelled = Math.hypot(hero.x - from.x, hero.z - from.z);
    return { kind: 'line', ...position(from), fx, fz, length: travelled + (hero.lungeBlocked ? 0 : spec.tip), width: spec.width };
  }
  if (move.shape === 'line' && move.motion !== 'lunge') {
    // A thrust of the spear reaches straight ahead of him.
    return { kind: 'line', ...position(hero), fx, fz, length: spec.length, width: spec.width };
  }
  if (move.motion === 'lunge') {
    // Stopped by an edge or a wall, the spear reaches no farther than the body went.
    const travelled = Math.hypot(hero.x - from.x, hero.z - from.z);
    return { kind: 'line', ...position(from), fx, fz, length: Math.min(spec.length, travelled + (hero.lungeBlocked ? 0 : spec.tip)), width: spec.width };
  }
  const ahead = spec.ahead ?? 0;
  return { kind: 'circle', x: hero.x + fx * ahead, z: hero.z + fz * ahead, fx, fz, r: spec.reach };
}

/** A foe close in front, by its edge: a hold then swings the hammer instead of throwing. */
export function foeNear(run) {
  const { hero } = run, near = run.tuning.keeper.throw.near;
  const close = e => {
    const gap = distance(hero, e), { fx, fz } = facingToward(hero, e), r = e.radius ?? e.r ?? .9;
    return gap - r < near && (gap < r + .5 || fx * hero.fx + fz * hero.fz > Math.cos(radians(60)));
  };
  // A thrown block of the guardian coming in low counts too: the hammer sends it back.
  return run.enemies.some(e => hittable(e) && close(e)) ||
    run.projectiles.some(b => b.kind === 'block' && (b.y ?? 0) <= run.tuning.keeper.crack.blocks && close(b));
}

/**
 * What a hold gives, by the taps before it (`index`, the place in the chain where the held press began). Null: no
 * finisher fits the powers left, and the press stays the tap it began as.
 */
export function finisher(run, index, air = false, weapon = null) {
  if (weapon) {
    // Hold: the weapon's strong blow; tap tap hold (two taps or more before it): its great finisher.
    const set = SETS[weapon];
    if (air) return weapon === 'hammer' ? record(run, 'plunge') : null;
    const name = index >= 2 ? set.finish : set.hold, blow = record(run, name, index, weapon);
    if (weapon === 'hammer' && name === 'smash') {
      return { ...blow, finisher: true, knock: true, heavy: true, last: true, damage: Math.round(blow.damage * HEAVY_DAMAGE), freeze: blow.freeze + 3 };
    }
    return blow;
  }
  if (air) return has(run, 'hammer') ? record(run, 'plunge') : null;
  if (index === 0) {
    if (foeNear(run) && has(run, 'hammer')) return record(run, 'crack');
    if (has(run, 'spear')) return record(run, 'throw');
    return has(run, 'hammer') ? record(run, 'crack') : null;
  }
  if (index === 1) return record(run, 'launch');
  if (index === 2) return has(run, 'spear') ? record(run, 'storm') : null;
  return record(run, 'wheel');
}

/**
 * Where the spear goes: the biggest foe, then the nearest, in a narrow cone round `way` (a softer one if that is
 * empty), in reach and in sight. Gives the foe or null.
 */
export function aimAt(run, from, way) {
  const spec = run.tuning.keeper.throw;
  for (const cone of [spec.aim, spec.soft]) {
    let best = null;
    for (const e of run.enemies) {
      if (!hittable(e)) continue;
      const gap = distance(from, e), { fx, fz } = facingToward(from, e);
      if (gap > spec.range + e.radius || fx * way.fx + fz * way.fz < Math.cos(radians(cone)) || !clearRay(run, from, e, undefined, e.radius)) continue;
      if (!best || e.maxHp > best.e.maxHp || e.maxHp === best.e.maxHp && (gap < best.gap - 1e-9 || Math.abs(gap - best.gap) <= 1e-9 && e.id < best.e.id)) best = { e, gap };
    }
    if (best) return best.e;
  }
  return null;
}

/** The place's script asks for the one hint of the prologue: "Hold" with the spear, until the first throw. */
export function throwHint(run, on = true) {
  run.story.throwHint = Boolean(on);
}

/** Giants: a common hit on them does not stop the world (design decision 22); only great moments do: the isle's
 * guardians (the Stone Watcher), the prologue's colossus and the King. */
export const BIG_FOES = new Set(['guardian', 'colossus', 'shadow']);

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
  const given = givenCount(run);
  const owned = FIRE_ROW.map(n => has(run, name(n)) && OFFER_ORDER.indexOf(n) >= given);
  const ready = FIRE_ROW.map((n, i) => owned[i] && (n === 'flame' ? burning(run) : n === 'dawn' ? dawnReady(run) : false));
  return { burning: owned, ready, dawn: given >= 2 ? 0 : chargeOf(run) ?? 0, life: !tavi && typeof run.story?.life === 'number' ? run.story.life : null,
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
  // The weapon in hand taken, the next one he still owns comes into the hand, in the order of the keys (sword, spear,
  // hammer, round again); a switch blow waiting for it is gone with it. A weapon not in hand changes nothing there.
  if (picksWeapon(run) && run.hero.weapon && !weaponsOf(run).includes(run.hero.weapon)) {
    const owned = weaponsOf(run), from = WEAPONS.indexOf(run.hero.weapon);
    run.hero.weapon = [1, 2, 3].map(k => WEAPONS[(from + k) % WEAPONS.length]).find(w => owned.includes(w)) ?? 'sword';
    if (run.hero.swap) run.hero.swap = false;
    events.push({ type: 'weapon', weapon: run.hero.weapon, taken: name });
  }
}
