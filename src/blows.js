// One path for every blow on the isle: the hero's blows touch foes, guardians, level things and toys through here, and
// every blow of a foe that would reach the hero comes through `meet`, where a counter may answer it.
// Rules only, plain data in `run`. The step of the isle calls these by phase (sim.js ISLE_PHASES).
import * as arsenal from './arsenal.js';
import {
  clearRay, distance, enemyImpacts, facing, facingToward, flinch, hittable, position, radians, rayDisc, release, touches
} from './enemies.js';
import { guardianImpacts } from './guardian.js';
import { harm } from './harm.js';
import { floor, groundOf, STEP_UP } from './levels/ground.js';
import { levelOf } from './levels/index.js';
import { dropHeart } from './script.js';
import { blowSpan, overlap, TALL } from './space.js';

/** A thing the hero's blows can touch now: guardians in a change of part or awake take nothing. */
export const targetable = e => hittable(e) && !(e.guardian && ['shift', 'awake', 'sleep'].includes(e.state));

/** A big foe can be finished; small ones fall to the sword anyway. */
export const big = (run, e) => Boolean(e.guardian || run.tuning[e.type]?.big);
/** Stunned: thrown open by a counter or a crash, felled to a knee by a heavy thing. */
export const stunned = e => e.state === 'dizzy' || e.state === 'stun';

// ---------------------------------------------------------------- presses

/**
 * The input phase reads presses also while a hit-stop holds `run.tick` still: the counter keeps its own clock,
 * `run.clock`, one a step whatever happens. A fresh press of strike is stamped with it; a press that can answer a
 * white blow due in the window holds as a parry instead of starting a strike (`hero.parry`).
 */
export function stampPress(run, input) {
  run.clock = (run.clock ?? 0) + 1;
  const { hero } = run, spec = run.tuning.tavi.counter;
  const pressed = Boolean(input.strike), fresh = pressed && !run.pressed;
  run.pressed = pressed;
  if (hero.parry && run.clock - hero.parry.at > windowOf(run)) {
    // The blow it waited for never came: the press becomes the strike it would have been.
    hero.parry = null;
    if (hero.state === 'move' || hero.state === 'strike' && hero.strikePhase === 'recovery') run.buffer.strike = true;
  }
  if (!fresh) return;
  // Another press while a parry waits breaks it: the counter answers one press, not a row of them.
  if (hero.parry) hero.parry = null;
  const before = run.press?.at ?? -1e9;
  const ready = !hero.air && (hero.state === 'move' || hero.state === 'strike' && hero.strikePhase === 'recovery');
  run.press = { at: run.clock, before, ready };
  if (!arsenal.knows(run, 'counter') || !ready || run.clock - before < spec.rest || finishTarget(run)) return;
  const due = parryable(run);
  if (!due) return;
  hero.parry = { at: run.clock, id: due.enemyId, cast: due.cast };
  run.buffer.strike = false;
}

/** How many ticks before a white blow lands a press still answers it: wider with help. */
// The lesson of memory 1 (young Halden, run.story.young) gives the counter the wide window of help.
export const windowOf = run => run.help || run.story?.young ? run.tuning.tavi.counter.help : run.tuning.tavi.counter.window;
/** How many ticks before its landing a blow shines. */
export const glintOf = run => run.help || run.story?.young ? run.tuning.tavi.counter.helpGlint : run.tuning.tavi.counter.glint;

/**
 * Steps from the input phase of this step to the step a mark at `due` lands in: a hit-stop holds the foes, so its
 * steps come first. 0 is this very step.
 */
const lead = (run, due) => run.freeze + due - run.tick - 1;

/** The white blow of a foe in front of the hero that lands within the window and would reach him where he stands. */
function parryable(run) {
  const { hero, tuning } = run;
  let best = null;
  for (const mark of run.marks) {
    const steps = lead(run, mark.due), e = run.enemies.find(foe => foe.id === mark.enemyId);
    if (mark.done || !e || (mark.glint ?? 'white') !== 'white' || steps < 1 || steps > windowOf(run)) continue;
    if (!touches(mark, hero, tuning.hero.radius) || !facingFoe(run, e)) continue;
    if (!best || mark.due < best.due) best = mark;
  }
  return best;
}

export function facingFoe(run, e) {
  const { hero } = run;
  // A body that comes flying (the cave's ringer diving from above) is faced where it will be at the contact; landing
  // within 1.2 m of him, it is faced whatever way he looks. Grounded foes are faced as before.
  if ((e.lift ?? 0) > 0 && e.to) {
    if (Math.hypot(e.to.x - hero.x, e.to.z - hero.z) <= 1.2) return true;
    const at = facingToward(hero, e.to);
    return at.fx * hero.fx + at.fz * hero.fz >= Math.cos(radians(run.tuning.tavi.counter.angle)) - 1e-9;
  }
  const to = facingToward(hero, e);
  return to.fx * hero.fx + to.fz * hero.fz >= Math.cos(radians(run.tuning.tavi.counter.angle)) - 1e-9;
}

// ---------------------------------------------------------------- foes' blows

/** Marks of the isle get their heights and their glint the step they are made. */
function readMarks(run, events) {
  const glint = glintOf(run);
  for (const mark of run.marks) {
    const e = run.enemies.find(foe => foe.id === mark.enemyId);
    if (!e) continue;
    // A low sweep (`low: true`) fills only the heights a jump clears, from where its foe stands; any other blow its body's.
    if (mark.low === true && e.y !== undefined) Object.assign(mark, { low: e.y - 1, high: e.y + run.tuning.jump.low, jump: true });
    else if (mark.low === undefined && mark.high === undefined && e.y !== undefined) Object.assign(mark, blowSpan(e.y));
    mark.glint ??= glintColor(run, e, mark);
    if (!mark.follow && !mark.done && run.tick === mark.due - glint) {
      events.push({ type: 'glint', id: e.id, enemyType: e.type, move: e.move ?? e.type, color: mark.glint, swing: mark.swing ?? 0, ...position(e), cast: mark.cast });
    }
  }
}

/** A blow is white unless its foe says it is violet: the tuning of a kind, a crowd blow, or the guardian's move. */
function glintColor(run, e, mark) {
  const spec = run.tuning[e.type] ?? {};
  if (mark.glintColor) return mark.glintColor;
  if (e.ring !== undefined) return spec.attacks?.[e.move]?.glint ?? 'white';
  return spec.glint?.[e.move ?? e.type] ?? spec.glint?.all ?? 'white';
}

/**
 * The phase of foes' blows on the isle: glints, landings, counters. A landed blow reaches the hero through `harm`;
 * a white one he answered in time ends the whole attack and throws the foe open.
 */
export function foeBlows(run, at) {
  const events = at.events, opened = [];
  readMarks(run, events);
  const meet = (e, mark) => {
    if (counter(run, e, mark, events)) {
      opened.push(e);
      return true;
    }
    return harm(run, run.hero, {
      amount: mark.amount ?? 1, way: 'blow', source: run.level === 'summit' && e.guardian ? e.guard : e.type, id: e.id, move: mark.move ?? e.move ?? e.type,
      ...position(mark), weight: mark.harm, forced: mark.forced, cast: mark.cast
    }, events);
  };
  enemyImpacts(run, meet, events);
  guardianImpacts(run, meet, events);
  // A blow that ended in its own landing must not take the opening back.
  for (const e of opened) if (!e.guardian && e.hp) Object.assign(e, { state: 'dizzy', stateTick: 0, stateTicks: run.tuning.tavi.counter.open });
}

/** The counter: answers the blow `mark` of `e` if the hero's parry waits for it. Gives true when it did. */
export function counter(run, e, mark, events) {
  const { hero } = run, spec = run.tuning.tavi.counter, parry = hero.parry;
  if (!parry || parry.id !== e.id || parry.cast !== mark.cast || (mark.glint ?? 'white') !== 'white' || !arsenal.knows(run, 'counter')) return false;
  const steps = run.clock - parry.at;
  // Only from where a press could have begun it: standing, or in the rest after a blow; never in another blow, a roll
  // or on his back.
  const free = hero.state === 'move' || hero.state === 'strike' && hero.strikePhase === 'recovery';
  if (steps < 1 || steps > windowOf(run) || !free || hero.floored > run.tick || !facingFoe(run, e) || hero.air) {
    hero.parry = null;
    return false;
  }
  hero.parry = null;
  // The whole attack ends: every swing still to come of it.
  if (e.guardian) Object.assign(e, { countered: true, guarded: 0 });
  else release(run, e);
  run.marks = run.marks.filter(other => other.enemyId !== e.id || other.release <= run.tick);
  e.impact = null;
  // No white flash on the foe: both bodies must read clearly in the stop.
  e.doubleUntil = run.tick + spec.double;
  if (e.guardian) Object.assign(e, { state: 'open', stateTick: 0, stateTicks: spec.open });
  const move = arsenal.record(run, 'counter');
  Object.assign(hero, { state: 'strike', stateTick: 0, strikePhase: 'windup', strikeIndex: 0, move, from: position(hero), touched: [e.id], ...facingToward(hero, e) });
  run.buffer.strike = false;
  // A counter that lands on a giant is one of his great moments; on the others the white stop as before.
  if (arsenal.BIG_FOES.has(e.type)) arsenal.greatMoment(run, spec.freeze);
  else run.freeze = Math.max(run.freeze, spec.freeze);
  run.stats.counters = (run.stats.counters ?? 0) + 1;
  events.push({ type: 'counter', id: e.id, enemyType: e.type, ...position(hero), ...facing(hero), at: position(e), cast: mark.cast });
  return true;
}

// ---------------------------------------------------------------- the finish

/** The stunned big foe a press would finish now, or null. */
export function finishTarget(run) {
  const { hero } = run;
  if (!arsenal.knows(run, 'finish') || hero.air) return null;
  const reach = run.tuning.tavi.finish.reach;
  let best = null, gap = Infinity;
  for (const e of run.enemies) {
    const d = distance(hero, e) - e.radius;
    const lesson = e.type === 'orrin' && e.finishLesson && run.part === 'terrace' && run.story.n === 3 && run.story.phase === 'kneel';
    if (!targetable(e) || !(big(run, e) || lesson) || !stunned(e) || d > reach || d >= gap || !overlap(blowSpan(hero.y), e)) continue;
    best = e;
    gap = d;
  }
  return best;
}

// ---------------------------------------------------------------- the lunge over a gap

/** Whether a body at `point` with feet at `y` has no floor to stand on: a hole, nothing, or a drop of more than a step. */
export function edgeAt(run, point, y) {
  if (levelOf(run).hole(point.x, point.z, run)) return true;
  const under = floor(run, point.x, point.z, y);
  return !under || under.y < y - STEP_UP - 1e-9;
}

/**
 * Where a lunge from here goes: on to its end, up to the edge, or over the gap to firm ground not higher than `rise`
 * above the feet within its length. Never into nothing: a lunge with no land beyond the edge stops at the edge.
 */
export function lungePath(run, hero, length) {
  const { rise } = run.tuning.tavi.lunge, step = .1, room = run.tuning.hero.radius + .1;
  const at = d => ({ x: hero.x + hero.fx * d, z: hero.z + hero.fz * d });
  let edge = null;
  for (let d = step; d <= length + 1e-9; d += step) if (edgeAt(run, at(d), hero.y)) { edge = d; break; }
  if (edge === null) return { stop: length, fly: null };
  for (let d = edge; d <= length + 1e-9; d += step) {
    const land = floor(run, at(d).x, at(d).z, hero.y + rise);
    // Ground at about his own height: not higher than `rise`, not the floor of the pit he flies over.
    if (!land || land.y > hero.y + rise || land.y < hero.y - STEP_UP || levelOf(run).hole(at(d).x, at(d).z, run)) continue;
    // The far side must hold the whole body, not a sliver of it.
    const beyond = floor(run, at(d + room).x, at(d + room).z, land.y + STEP_UP);
    if (!beyond || Math.abs(beyond.y - land.y) > STEP_UP || levelOf(run).hole(at(d + room).x, at(d + room).z, run)) continue;
    // The whole way across must be clear: a wall over the gap would leave him hanging over it.
    const way = d + room;
    if (groundOf(run).raycast(hero.x, hero.z, hero.fx, hero.fz, way, run.gates) < way - 1e-6) break;
    // Land that begins within the lunge's length is enough: the spear carries the body onto it whole (at most
    // `room` past the length).
    return { stop: Math.max(length, way), fly: { from: edge - step, to: way, y: land.y } };
  }
  return { stop: Math.max(0, edge - step - room), fly: null };
}

/** Tavi's lunge stride: straight over a gap it may cross, otherwise along the ground and never off an edge. */
export function taviLungeStride(run) {
  const { hero } = run, move = hero.move, [windup, active] = move.times;
  if (hero.stateTick < windup || hero.stateTick >= windup + active || hero.lungeBlocked) return;
  hero.lunge ??= lungePath(run, hero, move.spec.length);
  const path = hero.lunge, stride = Math.max(move.spec.length, path.stop) / active;
  const gone = distance(hero.from, hero), left = Math.min(stride, path.stop - gone);
  if (left <= 1e-6) {
    hero.lungeBlocked = true;
    return;
  }
  if (path.fly && gone + left > path.fly.from && gone < path.fly.to) {
    // Over the gap the spear carries him: no ground to slide on, nothing to stop at but a wall.
    const limit = groundOf(run).raycast(hero.x, hero.z, hero.fx, hero.fz, left, run.gates);
    hero.x += hero.fx * limit;
    hero.z += hero.fz * limit;
    hero.flying = true;
    if (limit < left - 1e-6) {
      // Something stood in the way after all (a moving thing): back to where he left the ground, never into the gap.
      Object.assign(hero, position(hero.from));
      hero.flying = false;
      hero.lungeBlocked = true;
      return;
    }
    if (distance(hero.from, hero) >= path.fly.to - 1e-6) {
      hero.y = path.fly.y;
      hero.flying = false;
      hero.safe = position(hero);
    }
    return;
  }
  const point = position(hero);
  groundOf(run).slide(point, hero.fx * left, hero.fz * left, run.tuning.hero.radius, run.gates, run.solids);
  if (edgeAt(run, point, hero.y)) {
    hero.lungeBlocked = true;
    return;
  }
  hero.lungeBlocked = point.hit && distance(hero, point) < left - 1e-7;
  Object.assign(hero, point);
}

// ---------------------------------------------------------------- the hero's blows

/** The blow the hero swings now, as the plain record toys and level things read. */
function blowOf(run, at) {
  const { hero } = run, move = hero.move, mark = arsenal.shape(run, move, hero, hero.from);
  // The Dawn's light fills every height; every other blow reaches from under his feet to above his head.
  if (move.name !== 'dawn') Object.assign(mark, blowSpan(hero.y));
  if (at.firstActive) hero.blowId = run.nextId++;
  return { id: hero.blowId, by: 'hero', name: move.name, weapon: move.weapon, flame: arsenal.burning(run), power: move.power ?? null,
    dir: facing(hero), shape: mark, first: at.firstActive, cracks: Boolean(move.spec.cracks) };
}

/**
 * The phase of the hero's blows on the isle. Leaves `at.blows`, the blows active this step, for the toys phase.
 * Mirrors, bushes and chests hear the blow through the level's `contact`, as on the meadow.
 */
export function heroBlows(run, at) {
  const { hero } = run, events = at.events;
  at.blows = [];
  const move = hero.state === 'strike' ? hero.move : null;
  // A fall from the sky strikes the tick it lands.
  if (at.landed && move?.motion === 'plunge' && hero.stateTick <= move.times[0] + 1) {
    Object.assign(hero, { stateTick: move.times[0] + 1, strikePhase: 'active' });
    at.firstActive = true;
  }
  if (move && hero.strikePhase === 'active' && move.name !== 'counter') {
    const blow = blowOf(run, at);
    at.blows.push(blow);
    if (blow.first) announce(run, move, blow, events);
    levelOf(run).contact?.(run, blow.shape, events);
    if (move.motion !== 'plunge' || blow.first) strike(run, hero, move, blow, events);
  }
  if (move?.motion === 'lunge') skewer(run, move, events);
  rings(run, events);
  gifts(run, events);
}

function announce(run, move, blow, events) {
  const { hero } = run, mark = blow.shape;
  const drawn = mark.kind === 'sector' ? { reach: mark.r, half: mark.half } : mark.kind === 'line' ? { length: move.spec.length, width: mark.width } : { reach: mark.r };
  events.push({ type: 'swing', index: hero.strikeIndex, move: move.name, weapon: move.weapon, shape: mark.kind, stage: arsenal.stage(run),
    ...position(move.motion === 'lunge' ? hero.from : mark), ...facing(hero), ...drawn, ...blow.flame ? { fire: true } : {} });
  if (move.power) events.push({ type: 'power', name: move.power });
  run.stats.strikes++;
  if (move.name === 'dawn') {
    arsenal.spend(run);
    // Long Morning: the light slows the world for a while.
    if (run.cards.includes('morning')) {
      run.slowUntil = run.tick + move.spec.slow;
      run.pace = Math.min(run.pace, run.tuning.cards.morning);
    }
  }
  if (move.name === 'finish') {
    const e = run.enemies.find(foe => foe.id === hero.finishId);
    // `tavi`: the isle's finish, which sounds its own ring (sound/effects.js); the vigil's booms.
    events.push({ type: 'finish', id: hero.finishId, ...e ? { at: position(e) } : {}, ...arsenal.taviOn(run) ? { tavi: true } : {} });
  }
  // Aftershock: a second ring follows a hammer's blow.
  if (move.weapon === 'hammer' && run.cards.includes('aftershock')) {
    const spec = run.tuning.cards.aftershock;
    // A guardian takes the ring only if it was open when the hammer fell.
    const open = run.enemies.filter(e => e.guardian && ['open', 'stun'].includes(e.state)).map(e => e.id);
    (run.rings ??= []).push({ at: run.tick + spec.delay, ...position(mark), r: spec.reach, damage: move.damage * spec.share, y: hero.y, id: run.nextId++, open });
  }
}

/**
 * One blow `move` of `actor` (whoever swings it; the records name no one) touching the foes in its mark `blow.shape`.
 * Each foe once a blow. The Dawn's light goes through stone and burns the shades.
 */
export function strike(run, actor, move, blow, events, targets = run.enemies) {
  const { tuning } = run, mark = blow.shape, light = move.name === 'dawn', burns = move.spec.burns ?? [];
  const owner = actor === run.hero ? 'hero' : actor.type ?? 'foe';
  let landed = 0;
  for (const e of targets) {
    const reachable = light ? !['dead', 'dying', 'wake', 'awake'].includes(e.state) && !(e.guardian && e.state === 'shift') : targetable(e);
    if (!reachable || actor.touched.includes(e.id)) continue;
    const touchesBody = p => touches(mark, p, p.radius) && (light || clearRay(run, mark.kind === 'line' ? actor.from : mark, p));
    const at = e.hitParts ? e.hitParts.find(touchesBody) : touchesBody(e) && e;
    if (!at) continue;
    if (move.name === 'finish' && e.id !== actor.finishId) continue;
    actor.touched.push(e.id);
    const counterDouble = e.doubleUntil > run.tick;
    const double = counterDouble || (e.fireWeak && e.state === 'open' && blow.flame && blow.weapon === 'sword');
    if (counterDouble) e.doubleUntil = 0;
    const amount = (light && burns.includes(e.type) ? e.hp : move.damage) * (double ? 2 : 1);
    const hit = { type: 'hit', id: e.id, enemyType: e.type, ...position(at), index: actor.strikeIndex, move: move.name, ...facing(actor), ...blow.flame && !light ? { fire: true } : {}, ...double ? { double: true } : {} };
    // A guardian struck while he is not open takes only a share (guardian.js `armor`): the picture and the ear say so.
    if (e.guardian && !['open', 'stun'].includes(e.state) && move.name !== 'finish') hit.guarded = true;
    events.push(hit);
    const before = e.hp;
    harm(run, e, { amount, way: 'blow', source: owner, by: owner, ...position(actor), fire: blow.flame && !light, finish: move.name === 'finish', move: move.name }, events);
    hit.damage = before - e.hp;
    hit.killed = !e.hp;
    // A finish that lands gives the Dawn back.
    if (move.name === 'finish' && actor === run.hero) arsenal.fill(run, events);
    // A giant never stops the world for a common hit (the swing bites in the picture); his finish is a great moment.
    if (arsenal.BIG_FOES.has(e.type)) {
      if (move.name === 'finish') arsenal.greatMoment(run, move.freeze);
      else hit.bite = move.freeze;
    } else run.freeze = Math.max(run.freeze, move.freeze);
    if (light) {
      if (e.hp && !e.guardian) {
        release(run, e);
        Object.assign(e, { state: 'flinch', stateTick: 0, stateTicks: move.spec.stagger, request: null });
        events.push({ type: 'flinch', id: e.id, dawn: true });
      }
      continue;
    }
    landed += (actor.charged ? 0 : 1) + (hit.killed ? 1 : 0);
    actor.charged = true;
    if (e.hp && !e.guardian) {
      const side = Math.sign((e.x - mark.x) * actor.fz - (e.z - mark.z) * actor.fx) || 1;
      flinch(run, e, ...(mark.kind === 'line' ? [actor.fz * side, -actor.fx * side] : [actor.fx, actor.fz]), events);
      // Thrown, it no longer rides what it stood on.
      Object.assign(e, { shoved: run.tick, on: null });
    }
    if (e.hp && actor === run.hero && (blow.flame || run.cards.includes('ember'))) ignite(run, e, events, blow.flame && run.cards.includes('ember') ? 2 : 1);
    if (actor === run.hero && actor.strikeIndex === 2 && move.motion === 'step' && !actor.windSent && run.cards.includes('wind')) {
      actor.windSent = true;
      const origin = { ...position(actor), ...facing(actor) };
      run.projectiles.push({ id: run.nextId++, kind: 'wind', ...origin, y: actor.y, left: tuning.cards.windRange });
      events.push({ type: 'wind', ...origin });
    }
    if (actor === run.hero && move.motion === 'lunge' && run.cards.includes('skewer') && e.hp && e.maxHp <= tuning.cards.skewerHp && !e.guardian) {
      (actor.skewered ??= []).push(e.id);
    }
  }
  if (actor === run.hero && arsenal.charge(run, landed)) events.push({ type: 'dawnReady' });
  return landed;
}

/** Sets a foe alight: the flame of the sword, Ember, a burning neighbour. `times` makes it burn longer. */
export function ignite(run, e, events, times = 1) {
  const spec = run.tuning.cards;
  if (e.guardian || !e.hp) return;
  if (!e.burn) {
    e.burnAt = run.tick + spec.emberGap;
    events.push({ type: 'burn', id: e.id });
  }
  e.burn = spec.emberTime * times;
  e.burnUntil = run.tick + e.burn;
}

/** Skewer: light foes struck by the lunge ride on its point; at an edge the hero stops and they go on over it. */
function skewer(run, move, events) {
  const { hero } = run, ids = hero.skewered;
  if (!ids?.length) return;
  const riding = run.enemies.filter(e => ids.includes(e.id) && e.hp);
  const [windup, active] = move.times, ends = hero.stateTick >= windup + active || hero.lungeBlocked;
  for (const e of riding) {
    const gap = run.tuning.hero.radius + e.radius + .1;
    Object.assign(e, { x: hero.x + hero.fx * gap, z: hero.z + hero.fz * gap, shoved: run.tick, on: null });
    if (ends) {
      // Thrown on: over an edge it falls.
      e.x += hero.fx * 1.2;
      e.z += hero.fz * 1.2;
      events.push({ type: 'skewer', id: e.id, ...position(e) });
    }
  }
  if (ends) hero.skewered = [];
}

/** The rings of Aftershock land on their tick. */
function rings(run, events) {
  if (!run.rings?.length) return;
  for (const ring of run.rings) {
    if (ring.at !== run.tick) continue;
    const mark = { kind: 'circle', x: ring.x, z: ring.z, r: ring.r, ...blowSpan(ring.y) };
    events.push({ type: 'aftershock', ...position(ring), reach: ring.r });
    for (const e of run.enemies) {
      // A guardian on guard shrugs the second ring off: Aftershock rewards a blow in its opening, not mashing.
      if (!targetable(e) || !touches(mark, e, e.radius) || e.guardian && !ring.open?.includes(e.id)) continue;
      harm(run, e, { amount: ring.damage, way: 'blast', source: 'hero', by: 'hero', ...position(ring) }, events);
      if (e.hp && !e.guardian) flinch(run, e, ...Object.values(facingToward(ring, e)), events);
    }
  }
  run.rings = run.rings.filter(ring => ring.at > run.tick);
}

/** What the gifts do between blows: Storm Step on dashes and lunges, Wind Cut's blade, the burning, Wildfire, Warm Heart. */
function gifts(run, events) {
  const { hero, tuning } = run, spec = tuning.cards;
  const dashing = hero.state === 'dash' || hero.state === 'strike' && hero.move?.motion === 'lunge' && hero.strikePhase === 'active';
  if (hero.state === 'dash' && run.enemies.every(e => !targetable(e) || distance(hero, e) >= e.radius + tuning.hero.radius)) hero.dashSafe = position(hero);
  if (dashing && run.cards.includes('storm') && Math.hypot(hero.x - hero.px, hero.z - hero.pz) > 1e-8) {
    const start = { x: hero.px, z: hero.pz };
    for (const e of run.enemies) {
      if (!targetable(e) || run.tick < e.stormAt) continue;
      const relative = { x: hero.x - e.x + e.px, z: hero.z - e.z + e.pz };
      const length = distance(start, relative), { fx, fz } = facingToward({ ...start, ...facing(hero) }, relative);
      if (rayDisc(start.x, start.z, fx, fz, length, { x: e.px, z: e.pz }, e.radius + tuning.hero.radius) > length || !clearRay(run, hero, e)) continue;
      e.stormAt = run.tick + spec.stormGap;
      events.push({ type: 'dashHit', id: e.id, ...position(e) });
      harm(run, e, { amount: spec.stormDamage, way: 'blast', source: 'hero', by: 'hero', ...position(hero) }, events);
    }
  }
  for (const p of run.projectiles) {
    const travel = Math.min(spec.windSpeed / 60, p.left);
    let limit = groundOf(run).raycast(p.x, p.z, p.fx, p.fz, travel, run.gates), target;
    for (const c of run.solids) limit = Math.min(limit, rayDisc(p.x, p.z, p.fx, p.fz, travel, c, c.r));
    const wall = limit;
    for (const e of run.enemies) {
      if (!targetable(e) || (p.y !== undefined && e.y !== undefined && Math.abs(e.y - p.y) > TALL)) continue;
      const contact = rayDisc(p.x, p.z, p.fx, p.fz, limit, e, e.radius);
      if (contact < limit || contact === limit && !target && wall === travel) {
        target = e;
        limit = contact;
      }
    }
    if (target) {
      events.push({ type: 'windHit', id: target.id, ...position(target) });
      harm(run, target, { amount: spec.windDamage, way: 'blast', source: 'hero', by: 'hero', ...position(p) }, events);
    }
    p.x += p.fx * limit;
    p.z += p.fz * limit;
    p.left = target || wall < travel ? 0 : p.left - travel;
  }
  run.projectiles = run.projectiles.filter(p => p.left > 1e-8);
  const scale = tuning.tavi.scale[arsenal.stage(run)];
  for (const e of run.enemies) {
    if (!targetable(e) || !e.burn) continue;
    e.burn = Math.max(0, e.burnUntil - run.tick);
    if (run.tick !== e.burnAt) continue;
    e.burnAt += spec.emberGap;
    // Wildfire: a burning foe sets the next one alight.
    if (run.cards.includes('wildfire')) {
      for (const other of run.enemies) if (other !== e && !other.burn && targetable(other) && overlap(e, other) && distance(e, other) <= spec.wildfire + e.radius + other.radius) {
        ignite(run, other, events);
        // The fire it passes on is still the one that began where it began (toys.js, build.md 19).
        if (e.fireFrom) other.fireFrom = e.fireFrom;
      }
    }
    harm(run, e, { amount: scale, way: 'fire', source: 'hero', by: 'hero', ...position(e), fire: true }, events);
    if (!e.hp && run.cards.includes('warmHeart') && (run.warm = (run.warm ?? 0) + 1) % spec.warm === 0) dropHeart(run, 'warm:' + e.id, e, events);
  }
  if (run.slowUntil !== undefined && run.tick >= run.slowUntil) {
    run.slowUntil = undefined;
    run.pace = 1;
  }
}
