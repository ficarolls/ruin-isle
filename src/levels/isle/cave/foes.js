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
import { roomAt } from './land.js';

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

/** Its lift over its floor: on the roost, in flight out of reach, low through its dive, none after a counter. */
function ringerLift(run, e) {
  const spec = ringerSpec(run);
  e.base = floorAt(run, e);
  if (e.grounded > run.tick) return 0;
  if (e.state === 'roost') return Math.max(0, e.roost.y - e.base);
  if (e.move === 'dive' && (e.state === 'tell' || e.state === 'strike')) {
    const total = e.stateTicks || 1, k = Math.min(1, e.stateTick / total);
    return spec.hover * (1 - k) + .3 * k;
  }
  return spec.hover;
}

function ringer(run, e, events) {
  if (!e.hp || e.state === 'dead' || e.state === 'dying') return false;
  const room = roomOf(run, e);
  const at = listen(run, e, room);
  if (e.state === 'roost') {
    e.lift = ringerLift(run, e);
    if (!at) return true;
    Object.assign(e, { state: 'move', stateTick: 0, stateTicks: 0 });
    events.push({ type: 'roostWake', id: e.id, ...position(e) });
  }
  // A cry is a noise: the flock hears it (never the crier itself), once a cry.
  if (e.move === 'cry' && e.state === 'tell' && e.stateTick === 1) events.push({ type: 'noise', id: e.id, by: e.id, x: e.x, z: e.z, y: e.base ?? e.y, r: ringerSpec(run).cry });
  e.lift = ringerLift(run, e);
  if (e.state !== 'move') return false;
  // What the hero himself made it strikes at; a ring, a fallen stone, a cry it only flies to and circles (a decoy).
  if (at && e.ears.by === 'hero') return false;
  // Nothing of his fresh: it circles the point it heard (or searches its last one), then flies home and hangs there.
  const ears = e.ears, point = at ?? ears?.search;
  if (point) {
    const a = (run.tick * .05 + e.id) % (Math.PI * 2);
    goTo(run, e, point.x + Math.cos(a) * 2, point.z + Math.sin(a) * 2, ringerSpec(run).speed * (at ? 1 : .6));
    return true;
  }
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
  if (!under || Math.abs(under.y - e.base) > .6) return true;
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
  e.lift = 0;
  // A flinch ends its blow (the inspector and the picture read it so), and it lies thrown out.
  events.push({ type: 'flinch', id: e.id, enemyType: e.type, ...position(e) }, { type: 'thrownOut', id: e.id, ...position(e) });
}

/** Under the ground nothing reaches it. */
const diggerHurt = (run, e, amount) => e.state === 'buried' || e.move === 'rise' && e.state === 'tell' ? 0 : amount;

ownWay('digger', { step: digger, hurt: diggerHurt, target: (run, e) => e.ears?.at ?? null });

export const BLIND = ['ringer', 'digger'];
export { NOISE };
