// The cave's two blind foes (world.md "Враги", isle-cave plan §5), crowd shades with a way of their own
// (enemies.js `ownWay`): they go for the point they heard (cave/noise.js), never for the hero himself.
//  - the ringer, a bat whose head is a bell: it hangs on its roost until it hears, then flies at 2.8 m, out of the
//    blade's reach (rule 4); it dives bell first at the point (white: a counter grounds it for 90 ticks) or cries round
//    itself (violet), and its cry is a noise of 14 m the others hear. Silence a while and it searches, then goes home.
//  - the digger, a mole in a roof of slate: on the ground it swipes (white) and slams round itself (violet); hearing
//    something far it digs in, its heap runs to the point under the ground (no blade reaches it), swells 40 ticks and it
//    rises there (violet). The hammer on its heap throws it out on its back.
// Rules only; their numbers are in src/tuning.js (`ringer`, `digger`).
import { distance, facingToward, ownWay, position } from '../../../enemies.js';
import { groundOf } from '../../ground.js';
import { listen, NOISE } from './noise.js';
import { onFord, roomAt } from './land.js';

/** Its feet's floor: footing.js keeps every foe's `y` on its floor; flying and burrowing are its `lift` (space.js). */
const floorAt = (run, e) => e.y ?? groundOf(run).floor(e.x, e.z, 99, run)?.y ?? 0;
/** The room a foe hears in: the one of the floor under it (a ringer high under the ceiling hears its roost's room). */
const roomOf = (run, e) => roomAt(e.x, e.z, (e.base ?? e.y ?? 0) + .2);

/** Flies or walks `e` toward (x, z) at `speed` m/s; true when it is there. */
function goTo(run, e, x, z, speed) {
  const gap = Math.hypot(x - e.x, z - e.z), step = speed / 60;
  if (gap < .3) return true;
  const way = facingToward(e, { x, z });
  groundOf(run).slide(e, way.fx * Math.min(step, gap), way.fz * Math.min(step, gap), e.radius, run.gates, run.solids.filter(c => c.name !== `foe-${e.id}`));
  Object.assign(e, way);
  return false;
}

// ---------------------------------------------------------------- the ringer

const ringerSpec = run => run.tuning.ringer;

/** Its lift over its floor: on the roost, in flight out of reach, low while it searches, along its dive, none after a
 *  counter. */
function ringerLift(run, e) {
  const spec = ringerSpec(run);
  e.base = floorAt(run, e);
  if (e.grounded > run.tick) return 0;
  if (e.state === 'roost') return Math.max(0, e.roost.y - e.base);
  if (e.move === 'dive' && (e.state === 'tell' || e.state === 'strike')) {
    // Up over the heard point, then down onto it bell first.
    const total = e.stateTicks || 1, k = Math.min(1, e.stateTick / total);
    return k < .6 ? spec.hover + 1.2 * Math.sin(k / .6 * Math.PI / 2) : (spec.hover + 1.2) * (1 - (k - .6) / .4) + .2;
  }
  const want = e.searching ? spec.search.lift : spec.hover;
  e.liftNow = (e.liftNow ?? want) + (want - (e.liftNow ?? want)) * .06;
  return e.liftNow;
}

/**
 * Having lost the sound it combs the room from the heard point outward in slow arcs at head height, bell first. Close
 * to a living body it stops and listens: a step then is heard (walking is silent only beyond `close`). It gives up at
 * last: up it goes and home. Gives true while it searches.
 */
function search(run, e, events) {
  const spec = ringerSpec(run).search, ears = e.ears, { hero } = run;
  if (!ears?.search || run.tick - ears.heardTick > spec.giveUp) {
    if (e.searching) events.push({ type: 'giveUp', id: e.id, ...position(e) });
    e.searching = false;
    e.listening = 0;
    return false;
  }
  if (!e.searching) Object.assign(e, { searching: true, combFrom: run.tick, listening: 0 });
  const gap = Math.hypot(hero.x - e.x, hero.z - e.z);
  if (e.listening > 0) {
    e.listening--;
    // Under its nose a step is heard: it knows where he is.
    // His own step, not a shove: a body thrown by a blow (hands-4) is not a step.
    const moved = Math.hypot(hero.x - e.stillAt.x, hero.z - e.stillAt.z) > .3 && hero.state === 'move';
    if (moved && gap <= spec.close + .3) {
      events.push({ type: 'noise', id: 0, by: 'hero', x: hero.x, z: hero.z, y: hero.y, r: spec.heard });
      e.listening = 0;
    }
    return true;
  }
  if (gap <= spec.close && !e.listened) {
    e.listening = spec.listen;
    e.listened = true;
    e.stillAt = { x: hero.x, z: hero.z };
    events.push({ type: 'listen', id: e.id, ...position(e) });
    return true;
  }
  if (gap > spec.close + 1) e.listened = false;
  // A slow spiral outward from where it heard, its own way round.
  const t = (run.tick - e.combFrom) / 60, side = e.id % 2 ? 1 : -1, r = 1 + spec.spread * t, a = side * t * spec.speed / Math.max(1, r) + e.id;
  let x = ears.search.x + Math.cos(a) * r, z = ears.search.z + Math.sin(a) * r;
  // It hangs before his face, never in it: its way keeps a metre off him.
  const hx = x - hero.x, hz = z - hero.z, hd = Math.hypot(hx, hz);
  if (hd < 1.1) { x = hero.x + (hd > 1e-6 ? hx / hd : 1) * 1.1; z = hero.z + (hd > 1e-6 ? hz / hd : 0) * 1.1; }
  // Its own kind keeps apart: a little off the others of the flock that search beside it.
  for (const o of run.enemies) {
    if (o === e || o.type !== 'ringer' || !o.searching) continue;
    const ox = e.x - o.x, oz = e.z - o.z, od = Math.hypot(ox, oz);
    if (od < 1.2 && od > 1e-6) { x += ox / od * .8; z += oz / od * .8; }
  }
  goTo(run, e, x, z, spec.speed);
  return true;
}

function ringer(run, e, events) {
  if (!e.hp || e.state === 'dead' || e.state === 'dying') return false;
  const room = roomOf(run, e);
  const at = listen(run, e, room, ringerSpec(run).search.giveUp);
  if (e.state === 'roost') {
    e.lift = ringerLift(run, e);
    if (!at) return true;
    Object.assign(e, { state: 'move', stateTick: 0, stateTicks: 0 });
    events.push({ type: 'roostWake', id: e.id, ...position(e) });
  }
  // A cry is a noise: the flock hears it (never the crier itself), once a cry.
  if (e.move === 'cry' && e.state === 'tell' && e.stateTick === 1) events.push({ type: 'noise', id: e.id, by: e.id, x: e.x, z: e.z, y: e.base ?? e.y, r: ringerSpec(run).cry });
  if (e.state !== 'move') { e.lift = ringerLift(run, e); return false; }
  // Come down out of a dive onto him, it rises off him first: a bell is never in his face, only before it.
  const near = Math.hypot(e.x - run.hero.x, e.z - run.hero.z);
  if (near < .95 && !e.searching && !(e.grounded > run.tick)) {
    const fx = near > 1e-6 ? (e.x - run.hero.x) / near : 1, fz = near > 1e-6 ? (e.z - run.hero.z) / near : 0;
    goTo(run, e, run.hero.x + fx * 1.4, run.hero.z + fz * 1.4, ringerSpec(run).speed);
    e.lift = Math.max(ringerLift(run, e), 2.3);
    return true;
  }
  // What the hero himself made it strikes at; a ring, a fallen stone, a cry it only flies to and circles (a decoy).
  if (at && e.ears.by === 'hero') { e.searching = false; e.lift = ringerLift(run, e); return false; }
  if (at) {
    const a = (run.tick * .05 + e.id) % (Math.PI * 2);
    goTo(run, e, at.x + Math.cos(a) * 2, at.z + Math.sin(a) * 2, ringerSpec(run).speed);
    e.lift = ringerLift(run, e);
    return true;
  }
  const combing = search(run, e, events);
  e.lift = ringerLift(run, e);
  // Walked into while it searches or listens: it starts up over his head, out of his way.
  if (combing && Math.hypot(e.x - run.hero.x, e.z - run.hero.z) < e.radius + run.tuning.hero.radius + .1) e.lift = Math.max(e.lift, 2.3);
  // High in flight it is in nobody's way (enemies.js body); at head height, searching, it is a body one may strike.
  e.airy = e.lift > 2.2 && e.state !== 'tell' && e.state !== 'strike';
  if (combing) return true;
  if (goTo(run, e, e.roost.x, e.roost.z, ringerSpec(run).speed)) {
    Object.assign(e, { state: 'roost', stateTick: 0 });
    e.lift = ringerLift(run, e);
    events.push({ type: 'roost', id: e.id, ...position(e) });
  }
  return true;
}

/** A counter answered: the ringer falls to the ground and lies there, open to the blade. */
export function groundRinger(run, e, events) {
  const spec = ringerSpec(run);
  e.grounded = run.tick + spec.grounded;
  Object.assign(e, { state: 'flinch', stateTick: 0, stateTicks: spec.grounded, impact: null });
  run.marks = run.marks.filter(m => m.enemyId !== e.id);
  e.lift = 0;
  events.push({ type: 'grounded', id: e.id, ...position(e) });
}

ownWay('ringer', { step: ringer, target: (run, e) => e.ears?.by === 'hero' ? e.ears.at : null });

// ---------------------------------------------------------------- the digger

const diggerSpec = run => run.tuning.digger;

function digger(run, e, events) {
  if (!e.hp || e.state === 'dead' || e.state === 'dying') return false;
  const spec = diggerSpec(run), room = roomOf(run, e);
  const at = listen(run, e, room);
  e.base = floorAt(run, e);
  if (e.state === 'lurk') {
    e.lift = 0;
    if (!at) return true;
    Object.assign(e, { state: 'move', stateTick: 0, stateTicks: 0 });
    events.push({ type: 'lurkWake', id: e.id, ...position(e) });
  }
  // Under the ground it is no body in anyone's way (enemies.js `body`).
  e.airy = e.state === 'buried' || e.move === 'rise' && e.state === 'tell';
  if (e.state === 'buried') {
    e.lift = -3;
    // Under the ground it keeps going to where it dug in for, or to a fresher noise.
    if (at) e.dest = { x: at.x, z: at.z };
    const point = e.dest;
    if (!point) {
      Object.assign(e, { state: 'move', stateTick: 0 });
      e.lift = 0;
      events.push({ type: 'surface', id: e.id, ...position(e) });
      return true;
    }
    if (burrow(run, e, point, spec.under) || Math.hypot(point.x - e.x, point.z - e.z) < 1) {
      rise(run, e, events);
      if (e.state === 'tell') e.dest = null;
    }
    return true;
  }
  if (e.thrownUntil > run.tick) { e.lift = 0; return false; }
  e.lift = e.move === 'rise' && e.state === 'tell' ? -3 : 0;
  if (e.state !== 'move') return false;
  if (!at) {
    // Nothing heard for a while: it waits again where it stands, as it waited before.
    if (!e.ears?.search) Object.assign(e, { state: 'lurk', stateTick: 0 });
    return true;
  }
  // Something far: it digs in and goes under the ground.
  if (distance(e, at) > spec.dig) {
    Object.assign(e, { state: 'buried', stateTick: 0, move: null, dest: { x: at.x, z: at.z } });
    e.lift = -3;
    run.marks = run.marks.filter(m => m.enemyId !== e.id);
    events.push({ type: 'dig', id: e.id, ...position(e) });
    return true;
  }
  return false;
}

/** Under the ground: straight on, under everything standing, along the floor it rose from (not through rock, not
 *  under water or a drop). True when there, or when it can go no farther. */
function burrow(run, e, point, speed) {
  const gap = Math.hypot(point.x - e.x, point.z - e.z), step = Math.min(speed / 60, gap);
  if (gap < .3) return true;
  const fx = (point.x - e.x) / gap, fz = (point.z - e.z) / gap, x = e.x + fx * step, z = e.z + fz * step;
  const under = groundOf(run).floor(x, z, e.base + .5, run);
  if (!under || Math.abs(under.y - e.base) > .6 || onFord(x, z)) return true;
  // Not under a crystal or a stone that stands there: it rises before it, as a body standing beside it.
  if ((run.solids ?? []).some(c => !c.box && c.r !== undefined && Math.hypot(c.x - x, c.z - z) < c.r + e.radius)) return true;
  Object.assign(e, { x, z, fx, fz });
  return false;
}

/** Its heap swells under the point and it bursts up there: one violet blow, reserved like any crowd blow. */
function rise(run, e, events) {
  const spec = diggerSpec(run), r = spec.rise, cast = run.nextId;
  // At most two foes at once (enemies.js reserve): a third waits under the ground.
  const busy = run.enemies.filter(o => o !== e && o.impact !== null && o.impact !== undefined && o.hp > 0).length;
  if (busy >= 2) return;
  const impact = run.tick + r.total;
  // The crowd's rule (enemies.js reserve): no two blows land closer than its gap, the first nor any swing.
  const gap = run.tuning.enemy.gap;
  if (impact - (run.lastImpact ?? -Infinity) < gap || run.enemies.some(o => o !== e && o.impact != null && Math.abs(o.impact - impact) < gap) ||
    run.marks.some(m => !m.done && m.enemyId !== e.id && Math.abs(m.due - impact) < gap)) return;
  Object.assign(e, { state: 'tell', stateTick: 0, stateTicks: r.total, move: 'rise', last: 'rise', impact, cast, request: null, castHit: false });
  run.marks.push({ kind: 'circle', x: e.x, z: e.z, fx: e.fx ?? 0, fz: e.fz ?? 1, r: r.r, half: 0, length: 0, width: 0, total: r.total,
    harm: 'heavy', glint: 'violet', enemyId: e.id, id: run.nextId++, cast, t: 0, due: impact, swing: 0 });
  events.push({ type: 'tell', id: e.id, enemyType: e.type, move: 'rise', ...position(e), cast }, { type: 'swell', id: e.id, ...position(e), ticks: r.swell });
}

/** The hammer on its heap: thrown out on its back, open. */
export function throwDigger(run, e, events) {
  const spec = diggerSpec(run);
  run.marks = run.marks.filter(m => m.enemyId !== e.id);
  Object.assign(e, { state: 'flinch', stateTick: 0, stateTicks: spec.thrown, move: null, impact: null });
  e.thrownUntil = run.tick + spec.thrown;
  e.thrownAt = run.tick;
  e.lift = 0;
  // A flinch ends its blow (the inspector and the picture read it so), and it lies thrown out.
  events.push({ type: 'flinch', id: e.id, enemyType: e.type, ...position(e) }, { type: 'thrownOut', id: e.id, ...position(e) });
}

/** Under the ground nothing reaches it. */
const diggerHurt = (run, e, amount) => {
  if (e.state === 'buried' || e.move === 'rise' && e.state === 'tell') return 0;
  // The hammer's blow that throws it out takes a quarter of it: the hammer opens it, the sword earns it.
  if (e.thrownAt === run.tick) return Math.min(amount, e.maxHp * diggerSpec(run).stagger);
  return amount;
};

ownWay('digger', { step: digger, hurt: diggerHurt, target: (run, e) => e.ears?.at ?? null });

export const BLIND = ['ringer', 'digger'];
export { NOISE };
