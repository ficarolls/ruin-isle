import { safeKeeper as colossusSafeKeeper } from './colossus.js';
import { STRIDE } from './geometry.js';
import { STEP_UP, floor, groundOf } from './levels/ground.js';
import { glide, glideFall, warmCatch } from './glide.js';
import { LEVELS, levelOf } from './levels/index.js';
import { ALL_CARDS, CARDS, POWER_CARDS } from './cards.js';
import { dropPresses, heal } from './script.js';
import { TUNING } from './tuning.js';
import * as arsenal from './arsenal.js';
import * as blows from './blows.js';
import { fallFoes, keepFoesOn } from './footing.js';
import { addGuardian, defineGuardian, moveGuardians } from './guardian.js';
import { bindIsle } from './levels/isle/make.js';
import { harm, settleHarm } from './harm.js';
import { bindRules, softSupport } from './toys.js';
import { endMemory, enterTemple, finish, found, initIsle, keepIsle, readIsle, restoreIsle, talePhase } from './story.js';
import { lostPhase } from './lost.js';
import { addEnemy } from './enemies.js';
import { choiceStep } from './levels/summit/choice.js';
import { route, landing } from './levels/summit/route.js';
import { PARTS } from './levels/isle/index.js';
import { ARMOR, SMALL, guardianReaction } from './reactions.js';
import {
  blocksHero, body, clearRay, damage, distance, enemyImpacts, facing, facingToward,
  flinch, hittable, moveEnemies, position, radians, rayDisc, release, separateBodies, separateHero, touches
} from './enemies.js';

export { dropPresses };
export const DT = 1 / 60;
// The world's things call the rules through these doors (toys.js).
// The isle's parts reach the guardian engine through these doors (levels/isle/make.js).
bindIsle({
  groundDashStride, addGuardian, defineGuardian, addEnemy, endMemory, enterTemple, finish, harm, found, touches,
  fillDawn: arsenal.fill, choose: arsenal.choose, record: arsenal.record, shape: arsenal.shape
});
bindRules({ clearRay, harm, kindle: arsenal.kindle, ignite: blows.ignite, release, touches, levelOf, groundOf, floor, knows: arsenal.knows, facingFoe: blows.facingFoe, windowOf: blows.windowOf });

function heroAt(run, from) {
  const level = levelOf(run), place = level.start(run.stepName, from, run);
  const y = place.y ?? level.height(place.x, place.z);
  const maxHearts = run.tuning.hero.hearts + (run.cards.includes('heart') ? run.tuning.cards.heart : 0);
  return {
    ...place, px: place.x, pz: place.z, vx: 0, vz: 0, hearts: maxHearts, maxHearts, immune: 0, ward: 0,
    y, py: y, vy: 0, air: 0, leap: false, airDash: false, haste: 0, roll: false, safe: position(place),
    state: 'move', stateTick: 0, strikeIndex: 0, strikePhase: 'windup', dashCooldown: 0, ramp: 0,
    touched: [], windSent: false, dashSafe: position(place),
    // On the isle: the support under the feet, the highest point since the last one, the ticks of open cloak.
    ...(level.isle ? isleFeet(run, place, y) : {})
  };
}

/** What the isle adds to a hero: the support under his feet, the top of his fall, the cloak, the safe place. */
function isleFeet(run, place, y) {
  const on = floor(run, place.x, place.z, y)?.id ?? 0;
  return { on, top: y, cloak: 0, glideSpeed: 0, folded: false, safe: { x: place.x, z: place.z, y, support: on } };
}

function resetEncounter(run, events, from) {
  run.hero = heroAt(run, from);
  run.enemies = [];
  run.marks = [];
  run.projectiles = [];
  run.pickups = [];
  run.buttons = { strike: false, dash: false, jump: false };
  dropPresses(run);
  run.lastImpact = -run.tuning.enemy.gap;
  run.freeze = 0;
  run.offer = null;
  run.offerFrom = null;
  levelOf(run).setup(run, run.stepName, events);
  if (arsenal.arsenalOn(run)) arsenal.arm(run);
  run.solids = levelOf(run).solids?.(run) ?? [];
}

export function checkpoint(run) {
  const { level, seed, stepName, cards } = run;
  return { v: 1, level, seed, step: stepName, cards: [...cards], ...levelOf(run).keep?.(run) };
}

export function readCheckpoint(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  // The isle's save, version 2 (src/story.js): the parts it can stand in, and every gift the isle knows.
  if (value.v === 2) {
    const saved = readIsle(value, { parts: PARTS, stand: PARTS.filter(p => LEVELS.isle.anchor(p)), cards: ALL_CARDS.map(card => card.id),
      needs: Object.fromEntries(POWER_CARDS.map(card => [card.id, card.needs])) });
    return saved && route(saved) ? saved : null;
  }
  const { v, level, seed, step, cards } = value;
  // A level of the lab (the yard) is never restored from a save.
  if (v !== 1 || typeof level !== 'string' || !Object.hasOwn(LEVELS, level) || LEVELS[level].lab ||
    !Number.isInteger(seed) || seed < 0 || seed > 0xffffffff || !Array.isArray(cards)) return null;
  const { steps, kept } = LEVELS[level];
  if (!steps.includes(step) || new Set(cards).size !== cards.length ||
    cards.some(id => !CARDS.some(card => card.id === id))) return null;
  const own = kept(value);
  return own && { v, level, seed, step, cards: [...cards], ...own };
}

export function createRun({ seed = 1, level = 'meadow', step, from, firstVisit = false, teach = false, tuning = TUNING, checkpoint, gifts = CARDS.map(card => card.id), loadout } = {}) {
  const saved = readCheckpoint(checkpoint);
  if (saved) {
    ({ seed, level, step } = saved);
    from = undefined;
    firstVisit = false;
    teach = false;
  }
  const levelSpec = LEVELS[level];
  const run = {
    level, seed, tuning, tick: 0, status: 'play', stepName: step ?? levelSpec.steps[0], stepTick: 0,
    nextId: 1, reducedMotion: false, pace: 1, teach, gates: {}, gateTick: {}, cards: saved?.cards ?? [], gifts: [...gifts], lastHit: null,
    stats: { ticks: 0, hitsTaken: 0, deaths: 0, strikes: 0 }, downTick: 0
  };
  run.story = levelSpec.story?.(run, { from, firstVisit, checkpoint: saved }) ?? {};
  if (levelSpec.isle) initIsle(run);
  if (saved?.v === 2) {
    restoreIsle(run, saved);
    applyRoute(run, route(saved));
  }
  if (loadout && !saved) run.cards = [...loadout];
  resetEncounter(run, [], from);
  return run;
}

export function choose(run, index) {
  if (run.status !== 'choosing' || !Number.isInteger(index) || !run.offer[index]) return [];
  const id = run.offer[index], events = [{ type: 'card', id }];
  run.cards.push(id);
  run.offer = null;
  run.status = 'play';
  const level = levelOf(run);
  if (arsenal.taviOn(run)) arsenal.chosen(run, id, events);
  level.onChoose?.(run, id, events, run.offerFrom);
  run.offerFrom = null;
  run.solids = level.solids?.(run) ?? [];
  events.push({ type: 'checkpoint' });
  return events;
}

function readButtons(run, input, events = []) {
  // A place's scene may lock the hero for a while (`locked`, a tick): no new press is taken then.
  const accepting = run.hero.state !== 'held' && run.hero.state !== 'fallen' && !(run.hero.locked > run.tick);
  let freshStrike = false;
  const waiting = Boolean(run.buffer.strike);
  for (const name of ['strike', 'dash']) {
    const pressed = Boolean(input[name]);
    if (accepting && pressed && !run.buttons[name]) {
      run.buffer[name] = true;
      if (name === 'strike') freshStrike = true;
    }
    run.buttons[name] = pressed;
  }
  const jump = Boolean(input.jump);
  if (accepting && jump && !run.buttons.jump && levelOf(run).rules.jump) run.buffer.jump = run.tuning.jump.keep;
  run.buttons.jump = jump;
  // A press of power before the Dawn is full is forgotten, not kept for later.
  // Only a place of the Keeper keeps the power key: a run elsewhere stays as old recordings knew it.
  if (!arsenal.arsenalOn(run)) return;
  // The weapon in hand is the player's (keeper-weapons), only where the place itself turns the arsenal on.
  if (accepting && input.weapon && arsenal.picksWeapon(run)) switchWeapon(run, input.weapon, events);
  // The strike button still down (design decision 18): a press held past `keeper.hold` ticks is a hold.
  // On the isle one button stays one button: Tavi has no holds (powers and the bar of four fires stay as they are).
  run.buttons.hold = Boolean(input.hold) && !arsenal.taviOn(run);
  // A hold counts from the press, also while the press waits for its blow to start.
  // The tick it acts on; a press the buffer has let go of (a roll, a lost power, a started blow) keeps no time.
  // A new press while none waits starts its own time; one that joins a waiting press keeps the first one's.
  if (arsenal.picksWeapon(run)) readPresses(run, freshStrike, accepting, Boolean(input.calm));
  else if (freshStrike && !waiting) run.buffer.pressedAt = run.tick + 1;
  else if (!run.buffer.strike) run.buffer.pressedAt = null;
  const power = Boolean(input.power);
  // By a thing that answers the key (a door, a lectern) a fresh press is the part's action (run.act), never the Dawn.
  const act = accepting && power && !run.buttons.power && !!levelOf(run).acts?.(run);
  if (act) run.act = run.tick + 1;
  else if (accepting && power && !run.buttons.power && arsenal.dawnReady(run)) run.buffer.power = true;
  // A press kept while the Dawn was full is forgotten once a blow takes some of it.
  if (!arsenal.dawnReady(run)) run.buffer.power = false;
  run.buttons.power = power;
}

/**
 * keeper-weapons: where the player picks the weapon each press of strike is its own (`buffer.presses`, in order, at
 * most two waiting): it counts the ticks it is held (`held`) and whether it is let go (`up`), so it is a tap or a hold
 * by itself, also when it was made and let go while an earlier blow ran. One button: only the last press can be down.
 * `buffer.strike` says whether one waits, as everywhere else.
 */
function readPresses(run, fresh, accepting, calm = false) {
  const presses = run.buffer.presses ??= [];
  const last = presses.at(-1);
  if (last && !last.up) {
    // A hit-stop spent at once with calm motion (`calm`) passes in no time: it does not make a tap a hold.
    if (run.buttons.hold) { if (!calm) last.held++; }
    else last.up = true;
  }
  if (fresh && accepting && presses.length < 2) presses.push({ held: 1, up: false });
  run.buffer.strike = presses.length > 0;
}

/** A waiting press as the rules read it: 'tap', 'hold', or null while it is still down and short of a hold. */
const pressKind = (run, press) => press.held >= run.tuning.keeper.hold ? 'hold' : press.up ? 'tap' : null;

/** keeper-weapons: the chain's next place while it is open (`keeper.chain` ticks after a blow ends), else 0. */
const chainAt = run => run.hero.chain && run.tick <= run.hero.chain.until ? run.hero.chain.next : 0;

/** The projectiles the sim itself moves and ends; a place moves its own kinds. */
const OWN_SHOTS = new Set(['wind', 'spear']);

const moveOf = hero => hero.state === 'strike' && hero.move ? hero.move : null;

function swordShape(run) {
  const { hero, tuning } = run;
  if (moveOf(hero)) return arsenal.shape(run, moveOf(hero), hero, hero.from);
  const { sword, cards } = tuning;
  const edge = run.cards.includes('edge');
  return {
    kind: 'sector', ...position(hero), ...facing(hero), r: sword.reach + (edge ? cards.edgeReach : 0),
    half: radians((sword.arcs[hero.strikeIndex] + (edge ? cards.edgeArc : 0)) / 2)
  };
}

/**
 * A press of 1, 2, 3, the wheel or LB: `wanted` is a weapon's name, 'next' or 'prev'. A weapon he does not own, or the
 * one already in hand, changes nothing. In the middle of a chain the next tap is the new weapon's switch blow.
 */
function switchWeapon(run, wanted, events) {
  const { hero } = run, owned = arsenal.weaponsOf(run), now = hero.weapon ?? 'sword', at = owned.indexOf(now);
  const next = wanted === 'next' ? owned[(at + 1) % owned.length] : wanted === 'prev' ? owned[(at - 1 + owned.length) % owned.length] : wanted;
  if (!owned.includes(next) || next === now) return;
  hero.weapon = next;
  const move = moveOf(hero);
  hero.swap = Boolean(move && move.name !== 'dawn' && !move.finisher) || chainAt(run) > 0 ||
    hero.chainEnd !== undefined && run.tick - hero.chainEnd <= run.tuning.keeper.route;
  // Presses made before the switch and not yet begun are the old weapon's: they go (tap, switch, tap: the switch blow).
  if (run.buffer.presses?.length) { run.buffer.presses.length = 0; run.buffer.strike = false; }
  events.push({ type: 'weapon', weapon: next, swap: hero.swap });
}

/**
 * The Keeper's blow for this press, or null where the old strikes hold. On the isle the finish goes first, and
 * Twin Gale gives a second lunge right after the first.
 */
function pickMove(run, index, air = false) {
  if (!arsenal.arsenalOn(run)) return null;
  const { hero } = run;
  // Tavi on the isle: the finish first, Twin Gale's second lunge, his own chain (the isle picks no weapon).
  if (arsenal.taviOn(run)) {
    if (!air && blows.finishTarget(run)) return arsenal.record(run, 'finish');
    const rolled = hero.rolled !== undefined && run.tick - hero.rolled <= run.tuning.keeper.lunge.after;
    const twin = run.cards.includes('twin') && !hero.twinned && hero.lungeEnd !== undefined &&
      run.tick >= hero.lungeEnd && run.tick - hero.lungeEnd <= run.tuning.cards.twinGap;
    const move = arsenal.choose(run, { index, air, running: hero.haste >= 1 || twin, rolled });
    if (move?.motion === 'lunge') hero.twinned = twin;
    return move;
  }
  // The weapon in hand, if he still owns it; else the first he owns (a test or a scene may set one he lost).
  const owned = arsenal.picksWeapon(run) ? arsenal.weaponsOf(run) : null;
  // A tap during a roll or a run, or within `keeper.grace` ticks after it, is the roll's or the run's blow of the weapon
  // in hand (keeper-weapons): the state when the press counts decides, never the tick it happens to start on.
  const { grace } = run.tuning.keeper, after = owned ? grace : run.tuning.keeper.lunge.after;
  const rolled = hero.rolled != null && run.tick - hero.rolled <= after;
  // In a live chain a tap goes on with the chain, also at a run: the run blow opens from a real run (keeper-weapons).
  const running = (hero.haste >= 1 || Boolean(owned) && hero.ranAt != null && run.tick - hero.ranAt <= grace) && !(owned && !air && chainAt(run) > 0);
  const weapon = owned ? owned.includes(hero.weapon) ? hero.weapon : owned[0] : null;
  // A chain begun soon after the last one ended goes the other way (the old chain through all three weapons).
  if (!weapon && index === 0 && !air) hero.route = hero.chainEnd !== undefined && run.tick - hero.chainEnd <= run.tuning.keeper.route && hero.route === 'A' ? 'B' : 'A';
  // The switch blow opens the new weapon in the middle of a chain: a roll or a run blow wins over it, and it waits no
  // longer than the chain itself would (keeper.route ticks after the last blow).
  if (hero.swap && !moveOf(hero) && hero.chainEnd !== undefined && run.tick - hero.chainEnd > run.tuning.keeper.route) hero.swap = false;
  const juggling = air && hero.juggle > run.tick, swap = Boolean(weapon && hero.swap && !air && !rolled);
  const move = arsenal.choose(run, { index: air ? hero.airCount ?? 0 : index, air, running, rolled, route: hero.route ?? 'A', juggling, weapon, swap });
  // A switch blow given, or a roll or run blow that broke the chain it would open: it waits no more.
  if (move && hero.swap && (move.swap || move.opens)) hero.swap = false;
  // The run's grace is spent by the blow it gave.
  if (move && running && hero.ranAt != null) hero.ranAt = null;
  return move;
}

function startStrike(run, index, events, move) {
  const { hero, tuning } = run, spec = tuning.sword;
  let typed = null;
  if (move === undefined) {
    if (arsenal.picksWeapon(run)) {
      // keeper-weapons: the chain remembers its place for a moment after a blow; a press already held long enough
      // (made while an earlier blow ran) is the finisher of the taps before it, at once.
      index = chainAt(run);
      const press = run.buffer.presses?.[0];
      if (press && pressKind(run, press) === 'hold' && !hero.air) {
        typed = { ...press };
        const taps = index > 0 ? hero.taps ?? 0 : 0, weapon = arsenal.weaponsOf(run).includes(hero.weapon) ? hero.weapon : arsenal.weaponsOf(run)[0];
        move = arsenal.finisher(run, taps, false, weapon) ?? pickMove(run, index);
        if (move?.finisher || move?.heavy) hero.taps = 0;
      } else move = pickMove(run, index);
    } else move = pickMove(run, index);
  }
  Object.assign(hero, { state: 'strike', stateTick: 0, strikeIndex: index, strikePhase: 'windup',
    ramp: 0, haste: 0, touched: [], windSent: false });
  if (move) {
    startMove(run, move, index, events);
    // A throw held while the blow before still ran keeps its press: it aims while the button stays down, and a long
    // one is the volley (keeper-weapons).
    if (typed && move.motion === 'aim') {
      hero.press = typed.up ? { held: typed.held, done: true, volley: typed.held >= tuning.keeper.throw.volley } : { held: typed.held };
      run.buffer.pending = true;
    }
    return;
  }
  let best = spec.aimRange + 1e-9, target;
  const shape = swordShape(run);
  for (const e of run.enemies) {
    const gap = distance(hero, e), { fx, fz } = facingToward(hero, e);
    if (!hittable(e) || gap >= best || gap > shape.r + spec.advance + e.radius ||
      fx * hero.fx + fz * hero.fz < Math.cos(radians(spec.aimAngle)) || !clearRay(run, hero, e)) continue;
    best = gap;
    target = e;
  }
  if (target) {
    const aim = facingToward(hero, target);
    const projected = direction => {
      const point = groundOf(run).slide(position(hero), direction.fx * spec.advance, direction.fz * spec.advance,
        tuning.hero.radius, run.gates, run.solids);
      return { ...shape, ...position(point), ...direction };
    };
    const { aim: levelAim } = levelOf(run);
    const intended = levelAim?.(run, projected(facing(hero)));
    if (!intended || levelAim(run, projected(aim)) === intended) Object.assign(hero, aim);
  }
  const start = position(hero);
  groundOf(run).slide(hero, hero.fx * spec.advance, hero.fz * spec.advance, tuning.hero.radius, run.gates, run.solids);
  if (levelOf(run).hole(hero.x, hero.z, run)) Object.assign(hero, start);
  run.buffer.strike = false;
  events.push({ type: 'windup', index });
}

function startMove(run, move, index, events) {
  const { hero, tuning } = run;
  Object.assign(hero, { move, from: position(hero), lungeSafe: position(hero), lungeBlocked: false, charged: false, contactAt: null, carry: false });
  // A chain blow stands at its own place in the route, past the ones a lost power skipped.
  if (move.opens || !move.finisher && (move.motion === 'step' || move.motion === 'hang')) {
    hero.strikeIndex = move.at;
    // The taps of this chain so far, this one too: a hold chooses its finisher by the taps before it, not by the route.
    // A switch blow carries the chain on: its taps keep counting.
    hero.taps = index === 0 && !move.swap ? 1 : (hero.taps ?? 0) + 1;
  }
  if (move.name === 'sweep') hero.rolled = null;   // null, never undefined: a snapshot keeps every key in its place
  // A press that is still down makes a tap blow wait at its contact until the choice is clear: released, it strikes
  // at once; held on, its wind-up becomes the finisher's. A finisher keeps the press: the throw aims while it is down.
  const picks = arsenal.picksWeapon(run), press = picks && move.name !== 'dawn' ? run.buffer.presses?.[0] : null;
  if (picks) hero.chain = null;
  if (move.finisher) hero.pending = false;
  else if (picks && press && pressKind(run, press) === null && ['step', 'hang', 'lunge'].includes(move.motion)) {
    // keeper-weapons: the press still down and short of a hold waits at the blow's contact (a run blow too): let go,
    // it strikes; held on, it becomes the hold of its place.
    Object.assign(hero, { pending: true, press: { held: press.held, weapon: hero.weapon ?? 'sword' } });
    run.buffer.pending = true;
  } else if (picks) Object.assign(hero, { pending: false, press: null });
  else if ((move.motion === 'step' || move.motion === 'hang') && run.buttons.hold && run.buffer.strike) {
    // The press keeps the weapon it began with (keeper-weapons): a switch while it is held does not change its blow.
    Object.assign(hero, { pending: true, press: { held: run.tick - (run.buffer.pressedAt ?? run.tick) + 1, ...move.weapon && arsenal.picksWeapon(run) ? { weapon: hero.weapon ?? 'sword' } : {} } });
    run.buffer.pending = true;
  } else Object.assign(hero, { pending: false, press: null });
  if (move.motion === 'plunge') hero.vy = Math.max(0, hero.vy);
  if (arsenal.taviOn(run)) startTaviMove(run, move);
  if (move.motion === 'step') {
    // A step blow turns to the nearest foe in front, as the sword does, then steps in.
    let best = tuning.sword.aimRange + 1e-9, target;
    const r = arsenal.shape(run, move, hero, hero).r ?? 0;
    for (const e of run.enemies) {
      const gap = distance(hero, e), { fx, fz } = facingToward(hero, e);
      if (!hittable(e) || gap >= best || gap > r + (move.spec.ahead ?? 0) + tuning.sword.advance + e.radius ||
        fx * hero.fx + fz * hero.fz < Math.cos(radians(tuning.sword.aimAngle)) || !clearRay(run, hero, e)) continue;
      best = gap;
      target = e;
    }
    if (target) Object.assign(hero, facingToward(hero, target));
    const start = position(hero);
    groundOf(run).slide(hero, hero.fx * tuning.sword.advance, hero.fz * tuning.sword.advance, tuning.hero.radius, run.gates, run.solids);
    if (levelOf(run).hole(hero.x, hero.z, run)) Object.assign(hero, start);
    hero.from = position(hero);
  }
  if (move.name === 'dawn') {
    // The charge is spent when the light breaks out: a Dawn cut short in its wind-up keeps it.
    run.buffer.power = false;
  } else if (picks) {
    run.buffer.presses?.shift();
    run.buffer.strike = Boolean(run.buffer.presses?.length);
  } else {
    run.buffer.strike = false;
    if ('pressedAt' in run.buffer) run.buffer.pressedAt = null;
  }
  events.push({ type: 'windup', index, move: move.name, weapon: move.weapon, at: move.at ?? 0, ...(move.swap ? { swap: true } : {}),
    ...(move.opens ? { opens: true } : {}), ...(move.heavy ? { heavy: true } : {}), ...(move.finisher ? { finisher: true } : {}) });
}

/**
 * The strike button kept down after a press (design decision 18), once a tick the game moves. A pause forgets it
 * (`dropPresses` clears `buffer.pending`): the blow then ends where it stands. Released, a tap blow strikes and a throw
 * flies; held past `keeper.hold` ticks a tap blow becomes the finisher of its place in the chain; a throw held to
 * `longest` flies by itself.
 */
function holdPress(run, way, events) {
  const { hero, tuning } = run, press = hero.press, spec = tuning.keeper;
  if (!run.buffer.pending) {
    Object.assign(hero, { state: 'move', stateTick: 0, pending: false, press: null });
    return;
  }
  if (press.done) return;
  const down = run.buttons.hold;
  if (down) press.held++;
  if (hero.pending) {
    if (!down) {
      Object.assign(hero, { pending: false, press: null });
      run.buffer.pending = false;
    } else if (press.held >= spec.hold) {
      const finish = arsenal.finisher(run, Math.max(0, (hero.taps ?? 1) - 1), hero.air > 0, arsenal.picksWeapon(run) ? press.weapon ?? hero.weapon ?? 'sword' : null);
      if (finish) {
        startStrike(run, hero.strikeIndex, events, finish);
        hero.taps = 0;
        // Only the throw goes on reading the button; any other finisher is decided.
        if (finish.motion !== 'aim') { hero.press = null; run.buffer.pending = false; }
      } else {
        Object.assign(hero, { pending: false, press: null });
        run.buffer.pending = false;
      }
    }
    return;
  }
  if (moveOf(hero)?.motion !== 'aim') return;
  // Aiming, the Keeper turns where the stick points; the spear flies on release or when held to the longest.
  if (way) Object.assign(hero, way);
  if (!down || press.held >= spec.throw.longest) {
    // The release is decided; the press still waits for the spear to leave the hand, so a pause forgets it.
    press.done = true;
    press.volley = press.held >= spec.throw.volley;
  }
}

/** The thrown spear leaves the hand: one, or three in a fan after a long hold, each a projectile the sim flies. */
function releaseSpears(run, events) {
  const { hero, tuning } = run, spec = tuning.keeper.throw, volley = Boolean(hero.press?.volley);
  const from = { x: hero.x, z: hero.z, y: hero.y + spec.height };
  const target = arsenal.aimAt(run, hero, facing(hero));
  const length = Math.hypot(hero.fx, hero.fz) || 1;
  Object.assign(hero, { fx: hero.fx / length, fz: hero.fz / length });
  if (target) Object.assign(hero, facingToward(hero, target));
  // The spear pitches to arrive at the foe's height: a foe that flies says its own `y`.
  const gap = target ? Math.max(1, distance(hero, target)) : spec.range;
  const aimY = target ? (target.spearAimY ?? (typeof target.y === 'number' ? target.y : hero.y + 1.2)) : from.y;
  // A large target may mark a height on its surface. Aim at that surface, not its centre.
  const aimGap = target?.spearAimY === undefined ? gap : Math.max(1, gap - target.radius);
  // The spears of one throw share a number: one throw is one landed blow for the Dawn. Plain data, as the run must be.
  const slope = (aimY - from.y) / aimGap, move = volley ? 'volley' : 'throw', group = run.nextId;
  const ways = volley ? [-spec.spread, 0, spec.spread] : [0];
  for (const turn of ways) {
    const a = radians(turn), fx = hero.fx * Math.cos(a) - hero.fz * Math.sin(a), fz = hero.fx * Math.sin(a) + hero.fz * Math.cos(a);
    run.projectiles.push({ id: run.nextId++, kind: 'spear', move, ...from, fx, fz, slope, left: spec.range, touched: [], group, charged: false,
      damage: volley ? spec.volleyDamage : spec.damage });
  }
  run.story.throwHint = false;
  hero.press = null;
  run.buffer.pending = false;
  hero.contactAt = run.tick;
  events.push({ type: 'throw', move, ...from, ...facing(hero), count: ways.length, ...(target ? { target: target.id } : {}) });
  events.push({ type: 'power', name: 'spear' });
  run.stats.strikes++;
}

/** Spears in flight: each tick a swept segment, walls first, then foes in order; husks are pierced, anything else stops it. */
function flySpears(run, events) {
  const { tuning } = run, spec = tuning.keeper.throw, step = spec.speed * DT;
  if (!arsenal.has(run, 'spear')) {
    for (const p of run.projectiles) if (p.kind === 'spear' && p.left > 0) { p.left = 0; events.push({ type: 'spearEnd', x: p.x, y: p.y, z: p.z }); }
    return;
  }
  for (const p of run.projectiles) {
    if (p.kind !== 'spear' || p.left <= 1e-8) continue;
    const travel = Math.min(step, p.left), heightAt = d => p.y + p.slope * d;
    let wall = groundOf(run).raycast(p.x, p.z, p.fx, p.fz, travel, run.gates);
    for (const c of run.solids) wall = Math.min(wall, rayDisc(p.x, p.z, p.fx, p.fz, travel, c, c.r));
    const contacts = [];
    for (const e of run.enemies) {
      if (!hittable(e) || p.touched.includes(e.id)) continue;
      const d = rayDisc(p.x, p.z, p.fx, p.fz, wall, e, e.radius);
      if (!(d <= wall)) continue;
      if (typeof e.y === 'number' && Math.abs(heightAt(d) - e.y) > e.radius + .4) continue;
      contacts.push({ d, e });
    }
    // A place's thrown block: the spear meets it where its segment comes close.
    for (const b of run.projectiles) {
      if (b.kind !== 'block' || b.returning) continue;
      if (events.some(ev => ev.blockId === b.id && (ev.type === 'spearBlock' || ev.type === 'crack'))) continue;
      const d = blockContact(p, travel, b);
      if (d !== null && d <= wall) contacts.push({ d, block: b });
    }
    contacts.sort((a, b) => a.d - b.d || (a.e?.id ?? 0) - (b.e?.id ?? 0));
    let stop = null;
    for (const c of contacts) {
      const at = { x: p.x + p.fx * c.d, z: p.z + p.fz * c.d, y: heightAt(c.d) };
      if (c.block) {
        events.push({ type: 'spearBlock', blockId: c.block.id, move: p.move, ...at, fx: p.fx, fz: p.fz });
        stop = { ...c, at };
        break;
      }
      const e = c.e, pierce = spec.pierce.includes(e.type);
      p.touched.push(e.id);
      spearHit(run, p, e, at, p.damage, !pierce, events);
      if (!pierce) { stop = { ...c, at }; break; }
    }
    if (stop) {
      spearBurst(run, p, stop.at, events);
      Object.assign(p, stop.at, { left: 0 });
      continue;
    }
    const moved = Math.min(travel, wall);
    Object.assign(p, { x: p.x + p.fx * moved, z: p.z + p.fz * moved, y: heightAt(moved) });
    p.left = wall < travel - 1e-9 ? 0 : p.left - travel;
    if (!p.left) events.push({ type: 'spearEnd', x: p.x, y: p.y, z: p.z, wall: wall < travel - 1e-9 });
  }
}

/** How far along this tick's segment the spear passes within reach of a block's centre, or null. */
function blockContact(p, travel, b) {
  const reach = (b.r ?? .9) + .4;
  // Both move over the tick: the spear from its point along its way, the block from where it was (px, py, pz) to where
  // it is. The closest approach of the two, as one moving point against the other, decides.
  const by = b.y ?? p.y, from = { x: b.px ?? b.x, y: b.py ?? by, z: b.pz ?? b.z };
  const w = { x: from.x - p.x, y: from.y - p.y, z: from.z - p.z };
  const v = { x: (b.x - from.x) - p.fx * travel, y: (by - from.y) - p.slope * travel, z: (b.z - from.z) - p.fz * travel };
  // The first moment in the tick they come within reach: already within it at its start is at once.
  const qa = v.x * v.x + v.y * v.y + v.z * v.z, qb = w.x * v.x + w.y * v.y + w.z * v.z, qc = w.x * w.x + w.y * w.y + w.z * w.z - reach * reach;
  if (qc <= 0) return 0;
  const disc = qb * qb - qa * qc;
  if (qa < 1e-12 || disc < 0) return null;
  const s = (-qb - Math.sqrt(disc)) / qa;
  return s >= 0 && s <= 1 ? travel * s : null;
}

function spearHit(run, p, e, at, amount, stuck, events) {
  const fire = arsenal.burning(run) ? { fire: true } : undefined;
  const hit = { type: 'hit', id: e.id, enemyType: e.type, ...at, move: p.move, fx: p.fx, fz: p.fz, stuck, ...fire };
  events.push(hit);
  // keeper-weapons (src/reactions.js): a thrown spear pierces, and the soldier's armour turns it as it turns a thrust.
  let armor = 1;
  if (arsenal.picksWeapon(run)) {
    hit.reaction = SMALL.spear;
    if (e.type === 'soldier' && !e.armorBroken) { hit.armor = true; armor = ARMOR; }
  }
  hit.damage = damage(run, e, amount * armor * (fire ? run.tuning.fire.damage : 1), events, fire);
  hit.killed = !e.hp;
  if (e.hp && !stuck) flinch(run, e, p.fx, p.fz, events);
  // One throw is one landed blow for the Dawn, however many spears or foes; each kill adds its own.
  const count = (p.charged ? 0 : 1) + (hit.killed ? 1 : 0);
  for (const other of run.projectiles) if (other.kind === 'spear' && other.group === p.group) other.charged = true;
  if (arsenal.charge(run, count)) events.push({ type: 'dawnReady' });
}

/** A spear that stops bursts: husks round the point take a little fire too, never the foe it already struck. */
function spearBurst(run, p, at, events) {
  const spec = run.tuning.keeper.throw;
  events.push({ type: 'spearBurst', ...at, move: p.move });
  for (const e of run.enemies) {
    if (!hittable(e) || p.touched.includes(e.id) || !spec.pierce.includes(e.type) ||
      distance(at, e) > spec.burstReach + e.radius || !clearRay(run, at, e)) continue;
    p.touched.push(e.id);
    spearHit(run, p, e, { ...position(e), y: at.y }, spec.burst, false, events);
  }
}

/** What Tavi's blows set up as they begin: the lunge's way, the finish's foe. */
function startTaviMove(run, move) {
  const { hero, tuning } = run;
  Object.assign(hero, { lunge: null, flying: false, skewered: [] });
  if (move.motion === 'lunge') hero.lungeEnd = run.tick + move.times.reduce((a, b) => a + b, 0);
  if (move.motion !== 'finish') return;
  const e = blows.finishTarget(run);
  hero.finishId = e.id;
  Object.assign(hero, facingToward(hero, e));
  const gap = distance(hero, e) - e.radius - tuning.hero.radius - .2;
  if (gap > 0) groundOf(run).slide(hero, hero.fx * gap, hero.fz * gap, tuning.hero.radius, run.gates, run.solids);
}

/** A blow whose power was taken ends at once, and its press is forgotten. */
function dropMove(run, events) {
  const { hero } = run, move = moveOf(hero);
  if (!move || arsenal.has(run, move.power)) return;
  Object.assign(hero, { state: 'move', stateTick: 0 });
  if (move.motion === 'lunge' || hero.carry) leaveBodies(run);
  Object.assign(hero, { carry: false, pending: false, press: null });
  run.buffer.strike = run.buffer.power = run.buffer.pending = false;
  if (run.buffer.presses) run.buffer.presses.length = 0;
  events.push({ type: 'dropped', move: move.name });
}

/** A lunge passes through bodies but never ends inside one: it goes on out of the last body, or back to where it was clear. */
function leaveBodies(run) {
  const { hero, tuning } = run;
  const inside = point => run.enemies.some(e => blocksHero(e) && distance(point, e) < tuning.hero.radius + e.radius - 1e-8);
  if (!inside(hero)) return;
  const point = position(hero), stride = .1;
  for (let i = 0; i < 16 && inside(point); i++) {
    if (groundDashStride(run, point, hero.fx * stride, hero.fz * stride, stride)) break;
  }
  Object.assign(hero, position(inside(point) ? hero.lungeSafe : point));
  // A foe may have walked onto the clear point since: then the nearest free shoulder.
  if (inside(hero)) separateHero(run);
}

/** The storm's last thrust carries him `carry` m over its ticks, the lunge's way: edges and walls stop it. */
function carryStride(run) {
  const { hero, tuning } = run, { spec, times } = hero.move;
  const ticks = times[1] - spec.windows * spec.window, stride = spec.carry / ticks;
  if (!hero.lungeBlocked) hero.lungeBlocked = groundDashStride(run, hero, hero.fx * stride, hero.fz * stride, stride);
  if (run.enemies.every(e => !body(e) || distance(hero, e) >= e.radius + tuning.hero.radius)) hero.lungeSafe = position(hero);
}

/** The fire wheel draws the small foes round it in, each a step a tick, never through a wall or over an edge. */
function pullIn(run, move) {
  const { hero, tuning } = run, { pull, pullSpeed } = move.spec;
  for (const e of run.enemies) {
    if (!hittable(e) || !tuning[e.type]?.crowd) continue;
    const gap = distance(hero, e);
    if (gap > pull || gap < e.radius + tuning.hero.radius + .3 || !clearRay(run, e, hero)) continue;
    const { fx, fz } = facingToward(e, hero), start = position(e);
    groundOf(run).slide(e, fx * pullSpeed, fz * pullSpeed, e.radius, run.gates, run.solids);
    if (levelOf(run).hole(e.x, e.z, run)) Object.assign(e, start);
  }
}

function lungeStride(run) {
  if (arsenal.taviOn(run)) return blows.taviLungeStride(run);
  const { hero, tuning } = run, move = hero.move, { spec } = move, [windup, active] = move.times;
  if (hero.stateTick < windup || hero.stateTick >= windup + active || hero.lungeBlocked) return;
  const stride = spec.length / active;
  hero.lungeBlocked = groundDashStride(run, hero, hero.fx * stride, hero.fz * stride, stride);
  if (run.enemies.every(e => !body(e) || distance(hero, e) >= e.radius + tuning.hero.radius)) hero.lungeSafe = position(hero);
}

function gravity(jump) {
  return 8 * jump.apex / jump.air ** 2;
}

function startJump(run, events) {
  const { hero, tuning, buffer } = run;
  // Undo the drop during grace so the jump starts at the lip.
  hero.y -= hero.vy * DT * (hero.air - 1) / 2;
  Object.assign(hero, { vy: gravity(tuning.jump) * (tuning.jump.air - 1) / (2 * DT), air: 0, leap: true });
  buffer.jump = 0;
  events.push({ type: 'jump', ...position(hero) });
}

export const dashLength = (hero, dash) => hero.roll ? dash.time : dash.airTime;
export function dashPath(hero, dash, tick) {
  const u = Math.max(0, Math.min(1, tick / dashLength(hero, dash)));
  return dash.distance * (hero.roll ? 1 - (1 - u) ** 2 : u);
}
export const dashProtected = (hero, dash, tick = hero.stateTick) => !hero.roll || tick < dash.guard;

function dashStride(run) {
  const { hero, tuning, gates, solids } = run, { slide } = groundOf(run);
  const stride = hero.roll ? dashPath(hero, tuning.dash, hero.stateTick + 1) - dashPath(hero, tuning.dash, hero.stateTick)
    : tuning.dash.distance / dashLength(hero, tuning.dash);
  const dx = hero.fx * stride, dz = hero.fz * stride;
  const intended = { x: hero.x + dx, z: hero.z + dz };
  if (hero.airDash) {
    slide(hero, dx, dz, tuning.hero.radius, gates, solids);
    hero.dashBlocked = hero.hit && distance(hero, intended) > 1e-7;
    return;
  }
  hero.dashBlocked = groundDashStride(run, hero, dx, dz, stride);
}

// Move one grounded dash stride and report whether the rest of the dash is blocked.
export function groundDashStride(run, point, dx, dz, stride) {
  const { tuning, gates, solids } = run, { slide } = groundOf(run), { hole } = levelOf(run);
  const intended = { x: point.x + dx, z: point.z + dz };
  // Check the same small steps as slide, including any turn along a wall.
  const count = Math.ceil(stride / STRIDE);
  let hit = false, blocked = false;
  for (let i = 0; i < count; i++) {
    const from = levelOf(run).isle ? { ...position(point), y: point.y ?? run.hero.y } : position(point);
    const next = slide(from, dx / count, dz / count, tuning.hero.radius, gates, solids);
    if (hole(next.x, next.z, run) || levelOf(run).isle && edge(run, point, next)) {
      blocked = true;
      break;
    }
    Object.assign(point, position(next));
    hit ||= next.hit;
  }
  point.hit = hit;
  return blocked || hit && distance(point, intended) > 1e-7;
}

/** On the isle a roll or a lunge stops at an edge: where the next support is gone or more than half a step down. */
function edge(run, from, to) {
  const y = from.y ?? run.hero.y, under = floor(run, to.x, to.z, y);
  return !under || y - under.y > STEP_UP + 1e-9;
}

export const dashCooldown = run => run.cards.includes('fleet') ? run.tuning.cards.fleetCooldown : run.tuning.dash.cooldown;

function endDash(run, interrupted = false) {
  const { hero, tuning } = run;
  const occupied = () => run.enemies.some(e => blocksHero(e) && distance(hero, e) < tuning.hero.radius + e.radius - 1e-8);
  if (hero.roll && !interrupted && arsenal.arsenalOn(run)) hero.rolled = run.tick;
  Object.assign(hero, { state: 'move', stateTick: 0 });
  if (occupied()) {
    Object.assign(hero, hero.dashSafe);
    if (interrupted && occupied()) separateHero(run);
  }
}

function moveHero(run, input, events) {
  const { hero, tuning } = run;
  if (hero.state === 'held' || hero.state === 'fallen') return false;
  // A harm holds the hero: a stagger stops his feet, a knock-down every press too.
  if (hero.still > run.tick) input = { ...input, x: 0, z: 0 };
  if (hero.floored > run.tick) dropPresses(run);
  const { buffer } = run;
  const size = Math.hypot(input.x ?? 0, input.z ?? 0), scale = Math.max(1, size);
  const x = (input.x ?? 0) / scale, z = (input.z ?? 0) / scale;
  let firstActive = false, next = 0;
  if (hero.state === 'dash' && hero.stateTick >= dashLength(hero, tuning.dash)) endDash(run);
  // Aiming, the stick points the throw; without it, where the eye looks (the order's ax, az); else where he faces.
  const look = Number.isFinite(input.ax) && Number.isFinite(input.az) && Math.hypot(input.ax, input.az) > 1e-6
    ? { fx: input.ax / Math.hypot(input.ax, input.az), fz: input.az / Math.hypot(input.ax, input.az) } : null;
  const stick = Math.hypot(x, z);
  if (hero.state === 'strike' && hero.press) holdPress(run, stick > 1e-9 ? { fx: x / stick, fz: z / stick } : look, events);
  if (hero.state === 'strike') {
    const move = moveOf(hero);
    const times = move ? [move.times] : run.cards.includes('quick') ? tuning.sword.quick : tuning.sword.times;
    const [windup, active, recovery] = times[move ? 0 : hero.strikeIndex];
    // A blow whose press is still down waits on the tick before its contact; the throw aims there.
    if (hero.press && (hero.pending || move?.motion === 'aim' && !hero.press.done)) hero.stateTick = Math.min(hero.stateTick, windup - 1);
    // The hammer from the sky waits in the air for the ground; it lands in `step`.
    if (move?.motion === 'plunge' && hero.air && hero.stateTick <= windup) {
      hero.stateTick = Math.min(hero.stateTick, windup - 1);
      if (hero.stateTick === windup - 1) hero.vy = -move.spec.drop;
      else hero.vy = Math.max(0, hero.vy);
    }
    firstActive = hero.stateTick === windup;
    hero.strikePhase = hero.stateTick < windup ? 'windup' : hero.stateTick < windup + active ? 'active' : 'recovery';
    if (move?.motion === 'lunge' && hero.stateTick === windup + active) leaveBodies(run);
    // An air blow holds him up while it swings, as long as the air chain lasts.
    if (move?.motion === 'hang' && hero.juggle > run.tick && hero.stateTick < windup + active) hero.vy = Math.max(0, hero.vy);
    if (move?.motion === 'storm') {
      const t = hero.stateTick - windup, carrying = t >= move.spec.windows * move.spec.window && t < active;
      if (hero.carry && !carrying) leaveBodies(run);
      hero.carry = carrying;
    }
    if (move?.motion === 'wheel' && hero.strikePhase === 'active') pullIn(run, move);
    if (hero.stateTick >= windup + active + recovery) {
      next = move ? (arsenal.endsChain(run, move, hero.route ?? 'A') ? 0 : hero.strikeIndex + 1) : (hero.strikeIndex + 1) % 3;
      if (move) hero.chainEnd = run.tick;
      // keeper-weapons: the chain stays open a moment after its blow; a finished chain is closed.
      if (move && arsenal.picksWeapon(run)) hero.chain = next ? { next, until: run.tick + tuning.keeper.chain } : null;
      Object.assign(hero, { state: 'move', stateTick: 0 });
    }
  }
  if (hero.state === 'move' && size) Object.assign(hero, { fx: x / Math.min(1, size), fz: z / Math.min(1, size) });
  if (hero.state === 'strike' || hero.state === 'dash' && hero.roll) hero.haste = 0;
  else if (!hero.air && hero.state === 'move') {
    const gait = arsenal.gaitOf(run), age = Math.round(hero.haste * gait.haste) + (input.run ? 1 : -1);
    hero.haste = size ? Math.max(0, Math.min(gait.haste, age)) / gait.haste : 0;
  }
  if (hero.haste >= 1 && arsenal.picksWeapon(run)) hero.ranAt = run.tick;
  const recovering = hero.state === 'strike' && hero.strikePhase === 'recovery';
  const ready = hero.state === 'move' || recovering;
  // The Keeper leaves any blow by a roll from the tick after its first contact.
  // On the isle Tavi keeps his own blows: no roll out of a blow, no recovery cut short (main's Keeper rules).
  const struckBy = moveOf(hero), tavi = arsenal.taviOn(run), rollOut = !tavi && Boolean(struckBy) && hero.contactAt != null && run.tick > hero.contactAt && !hero.pending;
  const grace = !hero.leap && hero.air <= tuning.jump.grace;
  if (ready && buffer.jump && (!hero.air || grace)) {
    if (recovering) Object.assign(hero, { state: 'move', stateTick: 0 });
    startJump(run, events);
  } else if ((ready || rollOut) && buffer.dash && !hero.dashCooldown && (!hero.air || hero.leap && !hero.airDash)) {
    if (struckBy && (struckBy.motion === 'lunge' || hero.carry)) leaveBodies(run);
    if (struckBy) hero.chainEnd = run.tick;
    Object.assign(hero, { carry: false, pending: false, press: null });
    if (hero.swap) hero.swap = false;                 // a roll breaks the chain the switch blow would open
    // keeper-weapons: a roll leaves no press behind, and closes the chain.
    if (buffer.presses) { buffer.presses.length = 0; hero.chain = null; }
    if (struckBy) buffer.pending = false;
    if (size) Object.assign(hero, { fx: x / Math.min(1, size), fz: z / Math.min(1, size) });
    Object.assign(hero, { state: 'dash', stateTick: 0, dashCooldown: dashCooldown(run), ramp: 0,
      dashSafe: position(hero), dashBlocked: false, roll: !hero.air });
    if (hero.air) Object.assign(hero, { airDash: true, vy: 0 });
    else { hero.haste = 0; buffer.strike = false; }
    buffer.dash = false;
    events.push({ type: 'dash', ...position(hero), ...facing(hero) });
  } else if (ready && buffer.power && !hero.air && arsenal.dawnReady(run)) {
    if (recovering) Object.assign(hero, { state: 'move', stateTick: 0 });
    startStrike(run, next, events, arsenal.record(run, 'dawn'));
  } else if (hero.state === 'move' && !hero.air && buffer.strike) startStrike(run, next, events);
  else if (!tavi && recovering && struckBy && buffer.strike && !hero.pending && !(struckBy.motion === 'lunge' || hero.carry) &&
    hero.stateTick >= struckBy.times[0] + struckBy.times[1] + Math.ceil(struckBy.times[2] * tuning.keeper.cancel)) {
    // A tap in a blow's recovery starts the next blow at once: blows flow into each other.
    const after = arsenal.endsChain(run, struckBy, hero.route ?? 'A') ? 0 : hero.strikeIndex + 1;
    hero.chainEnd = run.tick;
    if (arsenal.picksWeapon(run)) hero.chain = after ? { next: after, until: run.tick + tuning.keeper.chain } : null;
    if (!hero.air) startStrike(run, after, events);
    else {
      const move = pickMove(run, 0, true);
      if (move) startStrike(run, 0, events, move);
    }
  }
  else if (hero.state === 'move' && hero.air && buffer.strike) {
    const move = pickMove(run, 0, true);
    if (move) startStrike(run, 0, events, move);
  }
  if (hero.state === 'dash' && !hero.dashBlocked) {
    dashStride(run);
  } else if (moveOf(hero)?.motion === 'lunge' && hero.strikePhase !== 'recovery') {
    lungeStride(run);
  } else if (hero.carry) {
    carryStride(run);
  } else if (moveOf(hero)?.motion === 'wheel' && hero.strikePhase === 'active') {
    // The fire wheel walks where the stick points, slower than a walk.
    const speed = tuning.hero.speed * moveOf(hero).spec.walk * DT;
    groundOf(run).slide(hero, x * speed, z * speed, tuning.hero.radius, run.gates, run.solids);
  } else if (hero.state === 'move' || recovering && hero.state === 'strike') {
    // The Keeper walks by his own gait (the vigil); a burden (the meadow's hive in both arms) slows the walk on the isle.
    const gait = arsenal.gaitOf(run), speed = (gait.speed + (gait.sprint - gait.speed) * hero.haste) * DT * Math.min((hero.ramp + .5) / gait.ramp, 1) * (hero.burden ?? 1);
    hero.ramp = size ? Math.min(hero.ramp + 1, gait.ramp) : 0;
    groundOf(run).slide(hero, x * speed, z * speed, tuning.hero.radius, run.gates, run.solids);
  }
  return firstActive;
}

function moveVertical(run, events) {
  const { hero, tuning } = run;
  if (hero.state === 'held') return false;
  const level = levelOf(run), ground = level.height(hero.x, hero.z);
  const hole = level.hole(hero.x, hero.z, run);
  // This deep the side of the stairs is in the way, also where the ground is firm.
  const lost = run.status === 'play' && hero.y < ground - tuning.fall.depth;
  // A dash in the air keeps its height, until stairs rise to meet it or the edge is lost.
  if (hero.state === 'dash' && hero.airDash && !lost && (hole || hero.y > ground)) return false;
  // Tavi's spear carries him over a gap at the height he left from (blows.js).
  if (hero.flying && moveOf(hero)?.motion === 'lunge') return false;
  if (!hero.air && !hole && !hero.vy) {
    hero.y = ground;
    return false;
  }
  const speed = hero.vy;
  hero.y += speed * DT;
  hero.vy -= gravity(tuning.jump) / DT;
  hero.air++;
  if (hero.state === 'fallen') return false;
  if (!hole && !lost && hero.y <= ground + 1e-9) {
    Object.assign(hero, { y: ground, vy: 0, air: 0, leap: false, airDash: false });
    events.push({ type: 'land', ...position(hero), hard: speed < -tuning.jump.hard });
    return true;
  }
  if (lost) {
    if (!hole) Object.assign(hero, { x: hero.px, z: hero.pz });
    Object.assign(hero, { state: 'fallen', stateTick: 0, haste: 0 });
    events.push({ type: 'fell', ...position(hero) });
  }
  return false;
}

function keepSafe(run) {
  const { hero } = run, { hole } = levelOf(run), { margin } = run.tuning.fall;
  if (hero.air || hero.state !== 'move' && hero.state !== 'strike') return;
  const { x, z } = hero;
  if (![[0, 0], [margin, 0], [-margin, 0], [0, margin], [0, -margin]].some(([dx, dz]) => hole(x + dx, z + dz, run))) {
    hero.safe = position(hero);
  }
}

function backFromFall(run, events) {
  const { hero } = run, level = levelOf(run);
  // Stone the hero last stood on may have fallen since: then he comes back where the step begins.
  const { x, z } = level.hole(hero.safe.x, hero.safe.z, run) ? level.start(run.stepName) : hero.safe;
  const y = level.height(x, z);
  Object.assign(hero, { x, z, y, px: x, pz: z, py: y, vx: 0, vz: 0, vy: 0, air: 0, leap: false, airDash: false,
    immune: Math.max(hero.immune, run.tuning.fall.immune), state: 'move', stateTick: 0, ramp: 0, haste: 0, roll: false });
  dropPresses(run);
  // keeper-weapons: the air chain of the jump that fell ends with it; the next jump begins it again.
  if (hero.airCount) hero.airCount = 0;
  if (hero.juggle != null) hero.juggle = null;
  events.push({ type: 'back', x, z });
  if (level.rules.hearts && !--hero.hearts) down(run, events);
}

function swordContact(run, firstActive, events) {
  const { hero, tuning } = run;
  if (hero.state !== 'strike' || hero.strikePhase !== 'active') return;
  if (moveOf(hero)) return moveContact(run, firstActive, events);
  const index = hero.strikeIndex, shape = swordShape(run);
  const fire = levelOf(run).rules.fire ? { fire: true } : undefined;
  if (firstActive) {
    events.push({ type: 'swing', index, ...position(hero), ...facing(hero), reach: shape.r, half: shape.half, ...fire });
    run.stats.strikes++;
  }
  levelOf(run).contact?.(run, shape, events);
  for (const e of run.enemies) {
    if (!hittable(e) || hero.touched.includes(e.id) || !touches(shape, e, e.radius) || !clearRay(run, shape, e)) continue;
    hero.touched.push(e.id);
    const hit = { type: 'hit', id: e.id, enemyType: e.type, ...position(e), index, ...facing(hero), ...fire };
    events.push(hit);
    hit.damage = damage(run, e, tuning.sword.damage[index] * (fire ? tuning.fire.damage : 1), events, fire);
    hit.killed = !e.hp;
    // A giant never stops the world for a common hit: only the hero's own swing bites in the picture.
    if (arsenal.BIG_FOES.has(e.type)) hit.bite = tuning.sword.freeze[index];
    else run.freeze = Math.max(run.freeze, tuning.sword.freeze[index]);
    if (e.hp) {
      flinch(run, e, hero.fx, hero.fz, events);
      if (run.cards.includes('ember')) {
        if (!e.burn) {
          e.burnAt = run.tick + tuning.cards.emberGap;
          events.push({ type: 'burn', id: e.id });
        }
        e.burn = tuning.cards.emberTime;
        e.burnUntil = run.tick + e.burn;
      }
    }
    if (index === 2 && !hero.windSent && run.cards.includes('wind')) {
      hero.windSent = true;
      const origin = { ...position(hero), ...facing(hero) };
      run.projectiles.push({ id: run.nextId++, kind: 'wind', ...origin, left: tuning.cards.windRange });
      events.push({ type: 'wind', ...origin });
    }
  }
}

/** One of the Keeper's blows touches what is in its mark; each foe once per blow. */
function moveContact(run, firstActive, events) {
  const { hero, tuning } = run, move = hero.move;
  if (move.motion === 'aim') {
    if (firstActive) releaseSpears(run, events);
    return;
  }
  // A blow that strikes again within its contact (the storm's thrusts, the wheel's turns) opens a new window: who was
  // struck may be struck again, and the window swings as a blow of its own.
  const window = blowWindow(hero, move);
  if (window.fresh) {
    hero.touched = [];
    if (window.carry) hero.from = position(hero);
  }
  const mark = swordShape(run);
  const fire = arsenal.burning(run) ? { fire: true } : undefined;
  const drawn = mark.kind === 'sector' ? { reach: mark.r, half: mark.half } : mark.kind === 'line' ? { length: move.spec.length, width: mark.width } : { reach: mark.r };
  if (window.fresh && !firstActive) {
    events.push({ type: 'swing', index: hero.strikeIndex, move: move.name, weapon: move.weapon, shape: mark.kind, window: window.index,
      ...position(mark), ...facing(hero), ...drawn, ...fire });
  }
  if (firstActive) {
    hero.contactAt = run.tick;
    // An air blow counts toward the three when it strikes, not when it begins.
    if (move.motion === 'hang') hero.airCount = (hero.airCount ?? 0) + 1;
    if (move.motion === 'launch') {
      // The rising cut carries the Keeper up with the foes: in the air his taps are the air chain.
      Object.assign(hero, { vy: move.spec.jump, air: Math.max(hero.air, 1), leap: true, juggle: run.tick + move.spec.air, airCount: 0 });
    }
    events.push({ type: 'swing', index: hero.strikeIndex, move: move.name, weapon: move.weapon, shape: mark.kind,
      ...(arsenal.picksWeapon(run) ? { at: move.at ?? 0 } : {}), ...(move.heavy ? { heavy: true } : {}), ...position(move.motion === 'lunge' ? hero.from : mark), ...facing(hero), ...drawn, ...fire });
    if (move.power) events.push({ type: 'power', name: move.power });
    if (move.name === 'dawn') run.story.charge = 0;
    run.stats.strikes++;
    // The hammer's crack meets thrown blocks under it: the place's script sends them back.
    if (move.name === 'crack') for (const b of run.projectiles) {
      if (b.kind === 'block' && !b.returning && (b.y ?? 0) <= move.spec.blocks && touches(mark, b, b.r ?? .9) && clearRay(run, hero, b)) {
        events.push({ type: 'crack', blockId: b.id, ...facing(hero), x: b.x, z: b.z });
      }
    }
  }
  // A lunge cuts along the whole way it went; the Dawn's light goes through stone.
  const light = move.name === 'dawn', burns = move.spec.burns ?? [];
  // The hammer from the sky strikes once, on the tick it lands.
  if (move.motion === 'plunge' && !firstActive) return;
  let landed = 0, struck = 0;
  for (const e of run.enemies) {
    // The Dawn's light goes through stone and finds the foes still rising; a lunge cuts what its way could reach.
    // The light finds foes in a leap too, and those still rising.
    // An air blow reaches the foes it lifted, or any foe while he is still low.
    if (move.motion === 'hang' && (!(e.juggle > run.tick) && hero.y - levelOf(run).height(hero.x, hero.z) > 1.5 ||
      typeof e.y === 'number' && Math.abs(e.y - (hero.y + 1)) > 2.5)) continue;
    if (!(light ? !['dead', 'dying', 'wake'].includes(e.state) : hittable(e)) || hero.touched.includes(e.id) || !touches(mark, e, e.radius) ||
      !light && !clearRay(run, mark.kind === 'line' ? hero.from : mark, e)) continue;
    hero.touched.push(e.id);
    const hit = { type: 'hit', id: e.id, enemyType: e.type, ...position(e), index: hero.strikeIndex, move: move.name, ...facing(hero), ...fire };
    events.push(hit);
    const base = window.carry ? move.spec.carryDamage : move.damage;
    // keeper-weapons (src/reactions.js): each weapon its own answer; the soldier's armour turns all but the hammer.
    const picks = !light && arsenal.picksWeapon(run);
    let armor = 1;
    if (picks && e.type === 'soldier' && !e.armorBroken) {
      if (move.weapon === 'hammer') {
        e.armorBroken = true;
        hit.armorBreak = true;
        events.push({ type: 'armorBreak', id: e.id, enemyType: e.type, ...position(e), ...facing(hero) });
      } else { hit.armor = true; armor = ARMOR; }
    }
    if (picks && SMALL[move.weapon] && !arsenal.BIG_FOES.has(e.type)) hit.reaction = SMALL[move.weapon];
    const amount = light ? (burns.includes(e.type) ? e.hp : move.damage) : base * armor * (fire ? tuning.fire.damage : 1);
    // The Dawn's own burst speaks for its kills: they come without the sword's fire.
    hit.damage = damage(run, e, amount, events, light ? undefined : fire);
    hit.killed = !e.hp;
    if (picks && e.type === 'colossus' && hit.part) {
      const reaction = guardianReaction(move.weapon, hit.part);
      if (reaction) hit.reaction = reaction;
    }
    // Tavi on the isle keeps his measured hit-stop: a giant never stops the world, only his own swing bites.
    if (arsenal.taviOn(run)) {
      if (arsenal.BIG_FOES.has(e.type)) hit.bite = move.freeze;
      else run.freeze = Math.max(run.freeze, move.freeze);
    // A blow that meets several foes holds the frame a little longer. A giant (the guardian, the King) never stops the
    // world for a common hit: only the Keeper's own swing bites in the picture (`bite`, ticks), and the giant goes on.
    } else if (arsenal.BIG_FOES.has(e.type)) hit.bite = Math.min(3, 2 + struck++);   // 2-3 pictures of his own swing, never the world
    else run.freeze = Math.max(run.freeze, move.freeze + Math.min(4, struck++));
    if (light) {
      if (e.hp && !['roar', 'catch', 'still', 'finish', 'kneel', 'downed', 'rising'].includes(e.state)) {
        // The big ones lose their footing: their blow is gone.
        release(run, e);
        Object.assign(e, { state: 'flinch', stateTick: 0, stateTicks: move.spec.stagger, request: null, airy: false });
        events.push({ type: 'flinch', id: e.id, dawn: true });
      }
      continue;
    }
    // A blow against a closed guard chips the stone but does not fill the Dawn.
    if (!hit.guarded) {
      landed += (hero.charged ? 0 : 1) + (hit.killed ? 1 : 0);
      hero.charged = true;
    }
    if (!e.hp) continue;
    // The lunge parts the crowd to both sides; other blows throw foes away from where they struck, each its own way.
    const side = Math.sign((e.x - mark.x) * hero.fz - (e.z - mark.z) * hero.fx) || 1;
    const away = mark.kind === 'line' ? { fx: hero.fz * side, fz: -hero.fx * side } : facingToward({ ...mark, ...facing(hero) }, e);
    const crowd = Boolean(tuning[e.type]?.crowd);
    // The hammer that breaks the soldier's armour throws him down.
    if (hit.armorBreak) throwFoe(run, e, tuning.keeper.armorKnock, away, tuning.enemy.push, events);
    else if (crowd && move.knock) throwFoe(run, e, move.spec.knock, away, tuning.enemy.push, events);
    else if (crowd && (move.motion === 'launch' || move.motion === 'hang' || move.tosses)) {
      throwFoe(run, e, move.spec.lift, away, 0, events);
      e.juggle = run.tick + move.spec.lift;
    } else if (crowd && window.last && move.motion === 'wheel') throwFoe(run, e, 30, away, move.spec.fling, events);
    else flinch(run, e, away.fx, away.fz, events);
  }
  if (arsenal.charge(run, landed)) events.push({ type: 'dawnReady' });
}

/** Where in its contact a blow is: a storm's thrust or carry, a wheel's turn. `fresh`: this tick opens one. */
function blowWindow(hero, move) {
  const spec = move.spec, t = hero.stateTick - move.times[0];
  if (move.motion === 'storm') {
    const stabs = spec.windows * spec.window;
    if (t < stabs) return { index: Math.floor(t / spec.window), fresh: t % spec.window === 0 && t > 0, carry: false };
    return { index: spec.windows, fresh: t === stabs, carry: true, last: true };
  }
  if (move.motion === 'wheel') {
    const turns = Math.ceil(move.times[1] / spec.turn), index = Math.floor(t / spec.turn);
    return { index, fresh: t % spec.turn === 0 && t > 0, last: index === turns - 1 };
  }
  return { index: 0, fresh: false };
}

/** A small foe of the crowd thrown by a heavy blow: its own blow is gone, it is down for `ticks`, slid `push` m away. */
function throwFoe(run, e, ticks, away, push, events) {
  release(run, e);
  Object.assign(e, { state: 'flinch', stateTick: 0, stateTicks: ticks, request: null });
  if (push) {
    const start = position(e);
    groundOf(run).slide(e, away.fx * push, away.fz * push, e.radius, run.gates, run.solids);
    if (levelOf(run).hole(e.x, e.z, run)) Object.assign(e, start);
  }
  events.push({ type: 'flinch', id: e.id, thrown: ticks });
}

function cardContacts(run, events) {
  const { hero, tuning } = run, spec = tuning.cards;
  if (hero.state === 'dash') {
    if (run.enemies.every(e => !body(e) || distance(hero, e) >= e.radius + tuning.hero.radius)) {
      hero.dashSafe = position(hero);
    }
    if (run.cards.includes('storm') && Math.hypot(hero.x - hero.px, hero.z - hero.pz) > 1e-8) {
      const start = { x: hero.px, z: hero.pz };
      for (const e of run.enemies) {
        if (!hittable(e) || run.tick < e.stormAt) continue;
        const relative = { x: hero.x - e.x + e.px, z: hero.z - e.z + e.pz };
        const length = distance(start, relative), { fx, fz } = facingToward({ ...start, ...facing(hero) }, relative);
        if (rayDisc(start.x, start.z, fx, fz, length, { x: e.px, z: e.pz }, e.radius + tuning.hero.radius) > length ||
          !clearRay(run, hero, e)) continue;
        e.stormAt = run.tick + spec.stormGap;
        events.push({ type: 'dashHit', id: e.id, ...position(e) });
        damage(run, e, spec.stormDamage, events);
      }
    }
  }
  // The sim moves only its own projectiles: the wind card's here, the Keeper's spears in `flySpears`; a place's own
  // (the guardian's blocks) move in its script.
  for (const p of run.projectiles) {
    if (p.kind !== 'wind') continue;
    const travel = Math.min(spec.windSpeed * DT, p.left);
    let limit = groundOf(run).raycast(p.x, p.z, p.fx, p.fz, travel, run.gates), target;
    for (const c of run.solids) limit = Math.min(limit, rayDisc(p.x, p.z, p.fx, p.fz, travel, c, c.r));
    const wall = limit;
    for (const e of run.enemies) {
      if (!hittable(e)) continue;
      const contact = rayDisc(p.x, p.z, p.fx, p.fz, limit, e, e.radius);
      if (contact < limit || contact === limit && !target && wall === travel) {
        target = e;
        limit = contact;
      }
    }
    if (target) {
      events.push({ type: 'windHit', id: target.id, ...position(target) });
      damage(run, target, spec.windDamage, events);
    }
    p.x += p.fx * limit;
    p.z += p.fz * limit;
    p.left = target || wall < travel ? 0 : p.left - travel;
  }
  if (arsenal.arsenalOn(run)) flySpears(run, events);
  run.projectiles = run.projectiles.filter(p => !OWN_SHOTS.has(p.kind) || p.left > 1e-8);
  for (const e of run.enemies) {
    if (!hittable(e) || !e.burn) continue;
    e.burn = e.burnUntil - run.tick;
    if (run.tick === e.burnAt) {
      e.burnAt += spec.emberGap;
      damage(run, e, 1, events);
    }
  }
}

function hurt(run, e, mark, events) {
  const { hero, tuning } = run;
  if (hero.spared > run.tick) return false;
  if (!mark.forced && (hero.immune || ['held', 'fallen'].includes(hero.state) || hero.state === 'dash' && dashProtected(hero, tuning.dash) ||
    moveOf(hero)?.motion === 'lunge' && hero.strikePhase === 'active' || hero.state === 'strike' && hero.carry || run.status !== 'play')) return false;
  const push = facingToward({ ...mark, ...facing(e) }, hero);
  const { rules } = levelOf(run);
  const ward = rules.hearts && run.cards.includes('ward') && hero.ward <= run.tick;
  hero.immune = tuning.hero.immune;
  hero.haste = 0;
  const ended = !mark.forced && hero.state === 'dash' && hero.roll;
  if (ward) {
    hero.ward = run.tick + tuning.cards.wardGap;
    events.push({ type: 'ward', ...position(hero), ...push, by: e.type, cast: mark.cast, ...(ended ? { ended: true } : {}) });
  } else {
    if (rules.hearts) hero.hearts--;
    run.stats.hitsTaken++;
    run.lastHit = { type: e.type, move: e.move ?? e.type };
    events.push({ type: 'hurt', ...position(hero), ...push, by: e.type, cast: mark.cast, ...(mark.harm ? { harm: mark.harm } : {}),
      ...(mark.blockId ? { blockId: mark.blockId, markId: mark.markId } : {}) });
  }
  if (ended) {
    hero.ramp = 0;
    dropPresses(run);
    endDash(run, true);
  }
  // A blow with a harm (the prologue's crowd) throws as far as its weight says, holds the hero a moment and takes
  // fourteenths of the Dawn's charge; any other throws the place's own distance. The scripted throw moves him itself.
  // A Ward Stone that takes the blow takes its harm too.
  const harm = mark.harm && !ward ? tuning.harm[mark.harm] : null;
  // keeper-weapons: a blow that leaves his own blow going (light, medium, a mere `still`) leaves his presses and chain too:
  // a combination is lost only when his blow is (a knock-down, an ended roll, below).
  if (harm) {
    hero.still = run.tick + (harm.down ?? harm.still);
    if (harm.down) {
      hero.floored = run.tick + harm.down;
      dropPresses(run);
      // Knocked down, he loses the blow he was swinging.
      if (hero.state === 'strike') Object.assign(hero, { state: 'move', stateTick: 0 });
      else if (hero.state === 'dash') endDash(run, true);
    }
    if (typeof run.story.charge === 'number') run.story.charge = Math.max(0, run.story.charge - harm.charge / 14);
  }
  const throws = harm ? harm.push : rules.push;
  if (!mark.forced) groundOf(run).slide(hero, push.fx * throws, push.fz * throws, tuning.hero.radius, run.gates, run.solids);
  if (!hero.hearts) down(run, events);
  return true;
}

/** Bodies push each other and the hero, but a lunge goes through them. */
function passBodies(run) {
  const { hero } = run, through = moveOf(hero)?.motion === 'lunge' && hero.strikePhase === 'active' || hero.state === 'strike' && hero.carry;
  const kept = through && position(hero);
  separateBodies(run);
  // Back where the lunge put it, still kept on the land and out of walls.
  if (kept) groundOf(run).settle(Object.assign(hero, kept), run.tuning.hero.radius, run.gates, run.solids);
  // A roll or lunge can pass ordinary foes, but the guardian is a wall of stone.
  const guardian = run.enemies.find(e => e.type === 'colossus' && body(e));
  if (guardian && distance(hero, guardian) < guardian.radius + run.tuning.hero.radius) {
    const radius = run.tuning.hero.radius;
    const discs = [...run.solids, { ...position(guardian), r: guardian.radius }];
    groundOf(run).settle(hero, radius, run.gates, discs);
    if (distance(hero, guardian) < guardian.radius + radius - 1e-6)
      Object.assign(hero, colossusSafeKeeper(run, guardian, hero));
  }
}

function down(run, events) {
  Object.assign(run.hero, { state: 'down', stateTick: 0, haste: 0 });
  run.status = 'down';
  run.downTick = 0;
  run.freeze = 0;
  run.stats.deaths++;
  events.push({ type: 'down' });
}

function takeHearts(run, events) {
  if (!run.pickups.length) return;
  const { hero, tuning } = run;
  const eligible = run.status === 'play' && !hero.air && !['down', 'fallen', 'held'].includes(hero.state);
  run.pickups = run.pickups.filter(pickup => {
    if (pickup.until <= run.tick) return false;
    if (!eligible || hero.hearts >= hero.maxHearts || distance(hero, pickup) > tuning.pickup.reach) return true;
    events.push({ type: 'heartTake', ...position(pickup) });
    heal(run, 1, events);
    return false;
  });
}

/**
 * The step of the isle, in the order of build.md: each phase is one named function `(run, at)`, run in this order.
 * `at` carries what one phase leaves for the next: the input, the events, whether a swing became active, a landing.
 * A phase that returns false ends the step there. Phases of other owners come from the level's `phases`, by name.
 * Old places keep their own order in `step` below.
 */
export const ISLE_STEP = ['input', 'carry', 'hero', 'foes', 'heroBlows', 'toys', 'foeBlows', 'harm', 'parts', 'marks'];
const fromLevel = name => (run, at) => levelOf(run).phases?.[name]?.(run, at);

/** Heights of a fall on the isle: up to 9 m is nothing, up to 18 m two hearts, more is the end. 9 and 18 are the milder side. */
export const FALL = { safe: 9, hurt: 18, hearts: 2, fastest: 40 };

/** A fall ends: its height runs from the highest point since the last support. */
function fallHarm(run, height, events) {
  // A hero already down only lands: the end came before the ground.
  if (run.status !== 'play' || height <= FALL.safe + 1e-9 || !levelOf(run).rules.hearts) return;
  const { hero } = run;
  // A fall on a foe from the sky (the sword's downcut, the spear's dive, the hammer's plunge) is a blow, not a fall: the weapon takes the ground.
  if (hero.state === 'strike' && hero.move?.motion === 'plunge') return;
  // Through the one door for hurt: a fall keeps the cause of the shove that began it; the harm phase puts him down.
  const amount = height <= FALL.hurt + 1e-9 ? FALL.hearts : hero.hearts;
  harm(run, hero, { amount, way: 'fall', source: null, forced: true, ...position(hero) }, events);
}

/**
 * On a slope over 45° (a part's `steep`) the hero slides down it, slower the gentler it is, never faster than he walks:
 * he can still jump off it and open the cloak. Only on the land itself, not on a platform.
 */
// out: a part's slope one must never walk up (its `steep` says `out`): a slide faster than the fast run.
export const SLIDE = { least: 2.4, most: 5, per: 1.6, out: 9 };
function slideDown(run, level, under) {
  const { hero, tuning } = run;
  if (!level.steep || under.id !== 0 || hero.state === 'dash') return;
  const s = level.steep(hero.x, hero.z);
  if (!s) return;
  const speed = (s.out ? SLIDE.out : Math.min(SLIDE.most, SLIDE.least + (s.slope - 1) * SLIDE.per)) * DT;
  groundOf(run).slide(hero, s.gx * speed, s.gz * speed, tuning.hero.radius, run.gates, run.solids);
  hero.sliding = run.tick;
}

/** The hero's height on the isle: supports of every height, swept landings, the cloak, the sea. Returns a landing. */
function isleVertical(run, at) {
  const { hero, tuning } = run, level = levelOf(run), g = gravity(tuning.jump) / DT / DT;
  if (hero.state === 'held') return false;
  const under = floor(run, hero.x, hero.z, hero.y);
  if (!hero.air && !hero.vy) {
    if (under && hero.y - under.y <= STEP_UP + 1e-9) {
      Object.assign(hero, { y: under.y, on: under.id, top: under.y });
      slideDown(run, level, under);
      drown(run, level, at.events);
      return false;
    }
    // Walked over an edge: the fall begins here.
    Object.assign(hero, { air: 1, vy: 0, on: null, top: hero.y });
  }
  // A dash in the air keeps its height.
  if (hero.state === 'dash' && hero.airDash) { hero.air++; return false; }
  // Tavi's spear carries him over a gap at the height he left from (blows.js).
  if (hero.flying && moveOf(hero)?.motion === 'lunge') return false;
  const speed = hero.vy;
  hero.top = Math.max(hero.top, hero.y);
  const y = hero.y + speed * DT;
  hero.vy = hero.cloak ? glideFall(run, level, g) : warmCatch(run, level, Math.max(-FALL.fastest, speed - g * DT), under, at.events);
  hero.air++;
  if (hero.state === 'fallen') { hero.y = y; return false; }
  // Swept: the support found from the height before this tick catches a body that would pass through it.
  if (speed <= 0 && under && y <= under.y + 1e-9) {
    const height = hero.top - under.y;
    if (hero.cloak) at.events.push({ type: 'cloak', open: false, x: hero.x, z: hero.z, y: under.y });
    Object.assign(hero, { y: under.y, vy: 0, air: 0, leap: false, airDash: false, on: under.id, top: under.y, cloak: 0, landAt: run.tick });
    at.events.push({ type: 'land', ...position(hero), y: under.y, hard: speed < -tuning.jump.hard, height });
    // A mushroom catches the fall and throws him up again (toys.js); one that threw him lets him fall back to its own
    // level unharmed.
    const thrown = hero.thrownFrom !== undefined && under.y <= hero.thrownFrom + .5;
    hero.thrownFrom = undefined;
    // Into deep water (a part's tide) he goes under: the water takes the fall, no harm of its height.
    drown(run, level, at.events);
    if (hero.state !== 'fallen' && !softSupport(run, under.id) && !thrown) fallHarm(run, height, at.events);
    return true;
  }
  hero.y = y;
  // Down over the sea (or a part's deep water above it, the cave's lake) he goes under and stays there until the retry.
  const sea = level.waterAt?.(hero.x, hero.z, run) ?? level.sea;
  if (run.status !== 'play' && !under && hero.y < sea - 2) Object.assign(hero, { y: sea - 2, vy: 0 });
  if (run.status === 'play' && !under && hero.y < sea - tuning.fall.depth) {
    Object.assign(hero, { state: 'fallen', stateTick: 0, haste: 0, cloak: 0 });
    at.events.push({ type: 'fell', ...position(hero), water: true });
  }
  return false;
}

/**
 * Deep water over the ground he stands on (a part's tide, src/levels/isle/shore/): he goes under as over the sea. The
 * part says how: 'deep' (he went in), 'wave' (a wall of water took him), 'rise' (the water rose round him), 'free' (a
 * wave forgiven) or 'wade' (he walked in by his own will where the sea is everywhere: the shore throws him back); all
 * but 'deep' and 'wave' cost no heart on the way back.
 */
function drown(run, level, events) {
  const { hero } = run;
  if (run.status !== 'play' || hero.state === 'fallen' || hero.state === 'held' || !level.drowns) return;
  const how = level.drowns(run, hero);
  if (!how) return;
  Object.assign(hero, { state: 'fallen', stateTick: 0, haste: 0, cloak: 0 });
  if (how === 'rise' || how === 'free' || how === 'wade') hero.gentle = true;
  events.push({ type: 'fell', ...position(hero), water: true, tide: how });
}

/** Eight ways round, at a metre: none may be a drop he can fall down (a take-off at a rim is no place to come back to). */
const AROUND = Array.from({ length: 8 }, (_, i) => [Math.cos(i * Math.PI / 4), Math.sin(i * Math.PI / 4)]);
/** Whether (x, y, z) is a place to come back to: on fixed support with support all round, no drop within a metre, in no solid. */
function safeAt(run, x, z, y, support) {
  const { margin } = run.tuning.fall, level = levelOf(run);
  const under = floor(run, x, z, y);
  if (!under || Math.abs(under.y - y) > 1e-6 || under.id !== support || !level.fixedSupport(under.id)) return false;
  // Ground the water will cover before it is still again is no place to come back to.
  if (level.wetAt?.(run, x, z, y)) return false;
  // Fixed support all round: a ferry passing beside the rim does not make it safe.
  const all = [[margin, 0], [-margin, 0], [0, margin], [0, -margin]].every(([dx, dz]) => {
    const s = floor(run, x + dx, z + dz, y);
    return s && Math.abs(s.y - y) <= STEP_UP && level.fixedSupport(s.id);
  });
  if (!all) return false;
  if (AROUND.some(([dx, dz]) => { const s = floor(run, x + dx, z + dz, y); return !s || y - s.y > 1; })) return false;
  const p = groundOf(run).settle({ x, z, y }, run.tuning.hero.radius, run.gates, run.solids);
  return !p.hit;
}

/** The safe place on the isle (safeAt); the one before it is kept too, should this one be lost. */
function isleSafe(run) {
  const { hero } = run, level = levelOf(run);
  if (hero.air || hero.state !== 'move' && hero.state !== 'strike' || !level.fixedSupport(hero.on)) return;
  // Written every tick it holds, as before (a defeat's retry starts from it): only where it does not hold, it waits.
  if (!safeAt(run, hero.x, hero.z, hero.y, hero.on)) return;
  // The one before: the last safe place a step or more away, should this one be lost.
  if (!hero.safeBefore || !hero.safe || Math.hypot(hero.safe.x - hero.safeBefore.x, hero.safe.z - hero.safeBefore.z) > 1) hero.safeBefore = hero.safe;
  hero.safe = { x: hero.x, z: hero.z, y: hero.y, support: hero.on };
}

/** Back from the sea: to the safe place if its support still holds, else to the part's anchor. */
function isleBack(run, events) {
  const { hero } = run, level = levelOf(run);
  // Checked again as it is used (ground under the feet, room round, in no solid): else the one before, else the
  // part's fire once it is lit, else the part's own anchor, which always stands.
  const good = p => p && safeAt(run, p.x, p.z, p.y, p.support);
  // A part may name the place itself (the shore's refuges above the coming water, near where he went in).
  const own = level.backAt?.(run, hero) ?? null;
  let { x, z, y } = own ?? (good(hero.safe) ? hero.safe : good(hero.safeBefore) ? hero.safeBefore : level.fireAt?.(run, run.part) ?? level.anchor(run.part));
  if (own || !good(hero.safe)) {
    // The anchor or the one before is the new safe place too: the old one stood on what is gone.
    hero.safe = { x, z, y, support: floor(run, x, z, y)?.id ?? 0 };
  }
  Object.assign(hero, { x, z, y, px: x, pz: z, py: y, vx: 0, vz: 0, vy: 0, air: 0, leap: false, airDash: false, top: y, cloak: 0,
    immune: Math.max(hero.immune, run.tuning.fall.immune), state: 'move', stateTick: 0, ramp: 0, haste: 0, roll: false,
    // Put back elsewhere at once: the eye takes its place there too (camera.js h.warp), it does not swing after him.
    warp: run.tick });
  dropPresses(run);
  events.push({ type: 'back', x, z });
  // The sea costs a heart, through harm: a hero thrown in by a blow is down by that blow. Water that rose round him
  // gently, or a wave forgiven, costs nothing.
  const gentle = hero.gentle;
  delete hero.gentle;
  if (level.rules.hearts && !gentle) harm(run, hero, { amount: 1, way: 'fall', source: null, forced: true, x, z }, events);
}

export const ISLE_PHASES = {
  input(run, at) {
    levelOf(run).bind?.(run);
    if (run.part === 'terrace' && run.tale?.memory) {
      const scene = levelOf(run).memory?.[run.tale.memory];
      at.input = scene?.input?.(run, at.input) ?? at.input;
    }
    run.buttons.jumpHeld = Boolean(at.input.jumpHeld);
    // Held, for the story's choices that are a hold (help): recorded with the input like the jump.
    run.buttons.powerHeld = Boolean(at.input.powerHeld);
    // A scene leads the hero (the shore's cinematic): the story waits for the player's own time. Written only while it
    // holds, so a run and a recording without it stay as they were.
    if (at.input.led) run.buttons.led = true; else delete run.buttons.led;
    if (run.status === 'play') readButtons(run, at.input);
    if (arsenal.taviOn(run)) blows.stampPress(run, run.status === 'play' ? at.input : {});
    if (run.status === 'play') dropMove(run, at.events);
    if (run.freeze > 0) { run.freeze--; return false; }
    run.tick++;
    run.stats.ticks++;
    if (run.status === 'down') {
      const { hero } = run;
      hero.stateTick++;
      hero.py = hero.y;
      if (hero.air) isleVertical(run, at);
      if (++run.downTick >= run.tuning.stage.retry) {
        run.status = 'play';
        run.stepTick = 0;
        at.events.push({ type: 'retry', step: run.stepName });
        resetEncounter(run, at.events);
      }
      return false;
    }
    run.stepTick++;
    for (const name of Object.keys(run.gateTick)) run.gateTick[name]++;
  },
  /** A moving support carries its riders first; one pushed against a wall is moved out of it. */
  carry(run, at) {
    const level = levelOf(run);
    run.solids = level.solids(run);
    // By the support's own id: a rider at its trailing edge goes along too, not only one over its new place.
    const ride = body => {
      const carried = !body.air && !body.vy && body.on ? level.carryOf(body.on, run.tick, body) : null;
      if (!carried?.move) return false;
      body.x += carried.move.x;
      body.z += carried.move.z;
      body.y = carried.top;
      // A board that turns (src/board.js) turns its riders with it.
      if (carried.turn && body.fx !== undefined) {
        const c = Math.cos(carried.turn), n = Math.sin(carried.turn), { fx, fz } = body;
        Object.assign(body, { fx: fx * c - fz * n, fz: fx * n + fz * c });
      }
      return true;
    };
    for (const e of run.enemies) if (e.state !== 'dead' && ride(e)) groundOf(run).settle(e, e.radius, run.gates, run.solids);
    const { hero } = run;
    if (!ride(hero)) return;
    groundOf(run).settle(hero, run.tuning.hero.radius, run.gates, run.solids);
    if (hero.hit) at.events.push({ type: 'pushed', ...position(hero) });
  },
  hero(run, at) {
    const { hero } = run, level = levelOf(run);
    if (hero.immune) hero.immune--;
    if (hero.dashCooldown) hero.dashCooldown--;
    Object.assign(hero, { px: hero.x, pz: hero.z, py: hero.y });
    if (hero.state === 'held') dropPresses(run);
    // An open cloak takes the stick to steer; the feet take nothing.
    // Both hands on Mirel's wheel: keep walking and fighting, no roll or running lunge.
    if (run.part === 'shore' && run.story.wheel) {
      run.buffer.dash = false;
      at.input = { ...at.input, run: false };
    }
    const gliding = hero.cloak > 0;
    at.firstActive = moveHero(run, gliding ? { ...at.input, x: 0, z: 0 } : at.input, at.events);
    if (hero.state !== 'fallen' && hero.state !== 'held') glide(run, level, at.input, at.events);
    at.landed = isleVertical(run, at);
    if (run.buffer.jump && !at.landed) run.buffer.jump--;
    hero.vx = (hero.x - hero.px) / DT;
    hero.vz = (hero.z - hero.pz) / DT;
    if (run.status === 'play') hero.stateTick++;
    isleSafe(run);
    if (hero.state === 'fallen' && hero.stateTick > run.tuning.fall.ticks) isleBack(run, at.events);
    at.x = hero.x;
    at.z = hero.z;
  },
  foes(run, at) {
    // A place may give its foes walls of their own (`solids(run, 'foes')`: the forest's rims, which stop the hero only
    // inside the rooms but foes always); the hero's walls are back before bodies push him.
    const level = levelOf(run);
    run.solids = level.solids(run, 'foes');
    // Foes stand, keep off edges by their own will and fall when thrown: footing.js. The carry phase moves them by e.on.
    if (arsenal.taviOn(run)) fallFoes(run, at.events);
    moveEnemies(run, at.events);
    if (arsenal.taviOn(run)) {
      moveGuardians(run, at.events);
      keepFoesOn(run);
    }
    run.solids = level.solids(run);
    passBodies(run);
  },
  heroBlows(run, at) {
    if (levelOf(run).phases?.heroBlows) return levelOf(run).phases.heroBlows(run, at);
    if (arsenal.taviOn(run)) return blows.heroBlows(run, at);
    swordContact(run, at.firstActive, at.events);
    cardContacts(run, at.events);
  },
  toys: fromLevel('toys'),
  foeBlows(run, at) {
    if (levelOf(run).phases?.foeBlows) return levelOf(run).phases.foeBlows(run, at);
    if (arsenal.taviOn(run)) {
      blows.foeBlows(run, at);
      // The King's hand in the hunt (src/hunt.js): its touch goes through harm, settled next.
      levelOf(run).hunt?.step?.(run, at.events);
      return passBodies(run);
    }
    enemyImpacts(run, (e, mark) => hurt(run, e, mark, at.events), at.events);
    passBodies(run);
  },
  harm(run, at) {
    if (arsenal.taviOn(run)) settleHarm(run, at.events);
    return levelOf(run).phases?.harm?.(run, at);
  },
  parts(run, at) {
    // Pushed by a body or a blow on the ground: the feet find their support again, as the old step does.
    const { hero } = run;
    if (!hero.air && (hero.x !== at.x || hero.z !== at.z)) {
      // Only the step up or down: a drop waits for the next tick, which starts the fall as a walk off an edge does.
      const under = floor(run, hero.x, hero.z, hero.y);
      if (under && Math.abs(hero.y - under.y) <= STEP_UP + 1e-9) Object.assign(hero, { y: under.y, on: under.id });
    }
    takeHearts(run, at.events);
    levelOf(run).update(run, at.events);
    // Parts, then the story (build.md 23): the tale reads what this tick did.
    if (arsenal.taviOn(run)) {
      talePhase(run, at.events);
      lostPhase(run, at.events);
    }
  },
  marks: fromLevel('marks')
};

function applyRoute(run, target) {
  run.level = target.level;
  const level = levelOf(run);
  if (target.part !== run.part) level.enter(run, target.part);
  if (target.anchor) {
    const { x, z, y = level.land(x, z) } = target.anchor;
    run.parts[target.part].anchor = { ...target.anchor, y };
    run.tale.back = run.tale.entry = run.tale.anchor = null;
    if (target.level === 'summit') run.stepName = target.step;
  }
}

function cross(run, events) {
  const way = run.crossing, from = run.part, hearts = run.hero.hearts;
  delete run.crossing;
  if (way === 'camp') {
    run.parts.hearth.anchor = { ...landing, y: LEVELS.isle.land(landing.x, landing.z) };
    run.parts.summit = { step: 'camp', stepTick: 0, anchor: null, done: false, gates: {},
      story: { n: 0, met: [], nib: false, introduced: false, offer: 0 } };
  } else if (way === 'free') {
    LEVELS.isle.enter(run, 'meadow');
    delete run.parts.summit;
    run.stepName = 'free';
  } else if (way === 'back') {
    LEVELS.isle.enter(run, 'hearth');
    delete run.parts.summit;
  }
  const target = route(readCheckpoint(keepIsle(run)));
  if (way === 'free') target.anchor = LEVELS.isle.fireAt(run, 'meadow');
  if (way === 'back') target.anchor = { ...landing, y: LEVELS.isle.land(landing.x, landing.z) };
  applyRoute(run, target);
  resetEncounter(run, events);
  if (way === 'back') Object.assign(run.hero, { fx: 0, fz: 1 });
  run.hero.hearts = hearts;
  events.push({ type: 'part', from, to: run.part }, { type: 'save', why: way });
}

function stepIsle(run, input) {
  const at = { input, events: [], firstActive: false, landed: false };
  if (run.status === 'choosing' || run.status === 'won') return at.events;
  if (!choiceStep(run, input, at.events)) {
    for (const name of ISLE_STEP) if (ISLE_PHASES[name](run, at) === false) break;
  }
  if (run.crossing) cross(run, at.events);
  return at.events;
}


/**
 * Reduced motion spends a hit-stop at once. Its ticks get only the button still down, with its aim (a press held
 * through it stays a hold); then the order goes in once, so a press counts once. Gives the events of all of them.
 * `tick` is the caller's own step (main.js listens to each); the sim's by default.
 */
export function calmStep(run, order, tick = input => step(run, input)) {
  const events = [];
  for (let n = 0; run.freeze && n < 120; n++) events.push(...tick(order.hold ? { hold: true, ax: order.ax, az: order.az, calm: true } : { calm: true }));
  events.push(...tick(order));
  return events;
}

export function step(run, input = {}) {
  if (levelOf(run).isle) return stepIsle(run, input);
  const events = [];
  if (run.status === 'choosing' || run.status === 'won') return events;
  if (run.status === 'play') readButtons(run, input, events);
  // A power the King takes ends its blow at once, also in the middle of a hit-stop.
  if (run.status === 'play') dropMove(run, events);
  if (run.freeze > 0) {
    run.freeze--;
    return events;
  }
  run.tick++;
  run.stats.ticks++;
  const { hero } = run, level = levelOf(run);
  if (run.status === 'down') {
    hero.stateTick++;
    hero.py = hero.y;
    if (hero.air) moveVertical(run, events);
    if (++run.downTick >= run.tuning.stage.retry) {
      run.status = 'play';
      run.stepTick = 0;
      events.push({ type: 'retry', step: run.stepName });
      resetEncounter(run, events);
    } else takeHearts(run, events);
    return events;
  }
  run.stepTick++;
  for (const name of Object.keys(run.gateTick)) run.gateTick[name]++;
  if (hero.immune) hero.immune--;
  if (hero.dashCooldown) hero.dashCooldown--;
  Object.assign(hero, { px: hero.x, pz: hero.z, py: hero.y });
  if (hero.state === 'held') dropPresses(run);
  const firstActive = moveHero(run, input, events);
  moveEnemies(run, events);
  run.solids = level.solids?.(run) ?? [];
  passBodies(run);
  const { x, z } = hero;
  // A place's scene may hold the hero in mid-air too (`hover`, a tick): no fall, no rise, no landing.
  const landed = !(hero.hover > run.tick) && moveVertical(run, events);
  const plunged = landed && moveOf(hero)?.motion === 'plunge' && hero.stateTick < hero.move.times[0];
  // On the ground the air chain is over: a later jump has none of it.
  if (landed && (hero.juggle != null || hero.airCount)) Object.assign(hero, { juggle: null, airCount: 0 });
  if (plunged) Object.assign(hero, { stateTick: hero.move.times[0], strikePhase: 'active' });
  // On landing a kept jump goes first, as on the ground; its press stays ready for the next tick.
  if (landed && hero.state === 'move' && run.buffer.strike && !run.buffer.jump) startStrike(run, 0, events);
  if (run.buffer.jump && !landed) run.buffer.jump--;
  swordContact(run, firstActive || plunged, events);
  cardContacts(run, events);
  enemyImpacts(run, (e, mark) => hurt(run, e, mark, events), events);
  passBodies(run);
  if (!hero.air && (x !== hero.x || z !== hero.z)) moveVertical(run, events);
  hero.vx = (hero.x - hero.px) / DT;
  hero.vz = (hero.z - hero.pz) / DT;
  if (run.status === 'play') hero.stateTick++;
  keepSafe(run);
  if (hero.state === 'fallen' && hero.stateTick > run.tuning.fall.ticks) backFromFall(run, events);
  takeHearts(run, events);
  level.update(run, events);
  // A lock ends the roll or blow in flight; gravity and landing go on.
  if (hero.locked > run.tick && (hero.state === 'dash' || hero.state === 'strike')) {
    if (hero.state === 'dash') endDash(run, true);
    if (moveOf(hero)?.motion === 'lunge' || hero.carry) leaveBodies(run);
    Object.assign(hero, { state: 'move', stateTick: 0, ramp: 0, haste: 0, vx: 0, vz: 0, carry: false, pending: false, press: null });
  }
  if (arsenal.arsenalOn(run)) arsenal.keepPromise(run, events);
  if (run.status === 'won') {
    if (hero.state === 'dash') endDash(run, true);
    hero.haste = 0;
  }
  run.solids = level.solids?.(run) ?? [];
  return events;
}
