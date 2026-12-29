import { seeded } from './cards.js';
import { gaitOf } from './arsenal.js';
import { dropHeart } from './script.js';
import { clamp, rayIntoBox } from './geometry.js';
import { groundOf } from './levels/ground.js';
import { LEVELS } from './levels/index.js';
import { overlap, TALL } from './space.js';
import { STAIR } from './levels/vigil/land.js';
// The vigil's `floor` is the least a duel foe keeps (shadow.js), not the isle's height of the ground.
import { afterBlow, aim, floor, newShadow, offStair, overHole, refused, specOf, stalk, travel } from './shadow.js';
import * as colossus from './colossus.js';

export const radians = degrees => degrees * Math.PI / 180;

/**
 * A kind of foe with a way of its own (the forest's thornling and pretender): `step(run, e, events)` takes its tick
 * before the crowd's (true: it moved itself), `hurt(run, e, amount)` changes what a blow does to it. Kept on a function,
 * so a place may make its kind known while the modules are still being loaded.
 */
export function ownWay(type, way) { (ownWay.of ??= {})[type] = way; }
const ownOf = e => ownWay.of?.[e.type];
/**
 * What a crowd shade goes for: the hero, or what its own way says (`target(run, e)`: the cave's blind go for the point
 * they heard, isle-cave). Its distance, facing, choice of blow and marks all take it.
 */
export const targetOf = (run, e) => ownOf(e)?.target?.(run, e) ?? run.hero;
export const distance = (a, b) => Math.hypot(b.x - a.x, b.z - a.z);
export const position = ({ x, z }) => ({ x, z });
export const facing = ({ fx, fz }) => ({ fx, fz });
export const facingToward = (a, b) => {
  const gap = distance(a, b);
  return gap > 1e-8 ? { fx: (b.x - a.x) / gap, fz: (b.z - a.z) / gap } : facing(a);
};

export function rayDisc(x, z, dx, dz, length, target, radius) {
  const ox = target.x - x, oz = target.z - z;
  const along = ox * dx + oz * dz, across = ox * dz - oz * dx;
  const square = radius ** 2 - across ** 2;
  if (square < 0) return Infinity;
  const extent = Math.sqrt(square);
  return along + extent >= 0 && along - extent <= length ? Math.max(0, along - extent) : Infinity;
}

export function clearRay(run, a, b, skip, padding = 0, span) {
  const length = distance(a, b) - padding;
  if (length <= 1e-8) return true;
  const { fx, fz } = facingToward(a, b);
  // A solid that changes (a lift, a column) may be a box; one out of the ray's heights does not stop it.
  const ys = [a.y, b.y].filter(y => y !== undefined);
  const heights = span ?? (ys.length ? { low: Math.min(...ys), high: Math.max(...ys) + TALL / 2 } : {});
  // The ground's walls out of those heights (the side of a deck one stands on) do not stop it either.
  const ground = groundOf(run);
  const above = (span || ys.length) && ground.colliders ? ground.colliders.filter(c => c.name && !overlap(c, heights)).map(c => c.name) : [];
  // Never let a high piece suppress a lower wall that shares its name.
  const blocked = span && above.length ? new Set(ground.colliders.filter(c => overlap(c, heights)).map(c => c.name)) : null;
  const passing = above.length ? [...skip ?? [], ...(blocked ? above.filter(name => !blocked.has(name)) : above)] : skip;
  // The ground's own walls at the ray's height, not at the hero's (the isle's raycast reads the hero's by default).
  return ground.raycast(a.x, a.z, fx, fz, length, run.gates, passing, heights.low) === length &&
    run.solids.every(c => skip?.includes(c.id) || skip?.includes(c.name) || !overlap(c, heights) ||
      (c.box ? rayBox(a.x, a.z, fx, fz, c) : rayDisc(a.x, a.z, fx, fz, length, c, c.r)) >= length);
}

/** How far along a ray (from x, z along dx, dz) a box solid begins; Infinity if the ray never enters it. */
export const rayBox = (x, z, dx, dz, c) => rayIntoBox(x, z, dx, dz, c);

export function touches(mark, target, radius) {
  // Height is real: a mark and a body touch only where their heights overlap too (both fill every height in old places).
  if (!overlap(mark, target)) return false;
  const dx = target.x - mark.x, dz = target.z - mark.z;
  const gap = Math.hypot(dx, dz);
  if (mark.kind === 'circle') return gap <= mark.r + radius + 1e-9;
  if (mark.kind === 'ring') return gap + radius >= mark.inner - 1e-9 && gap - radius <= mark.r + 1e-9;
  const along = dx * mark.fx + dz * mark.fz;
  const across = Math.abs(dx * mark.fz - dz * mark.fx);
  if (mark.kind === 'line') {
    return Math.hypot(along - clamp(along, 0, mark.length), Math.max(0, across - mark.width)) <= radius + 1e-9;
  }
  if (along >= gap * Math.cos(mark.half)) return gap <= mark.r + radius + 1e-9;
  const edge = clamp(along * Math.cos(mark.half) + across * Math.sin(mark.half), 0, mark.r);
  return Math.hypot(along - edge * Math.cos(mark.half), across - edge * Math.sin(mark.half)) <= radius + 1e-9;
}

/**
 * Whether a body is above a low sweep: on the isle the sweep fills only heights up to its own `high`; elsewhere a
 * body clears it `jump.low` over the ground. The rules and the inspector both ask this.
 */
export function clearsSweep(run, mark, body) {
  if (!lowBlow(mark)) return false;
  if (typeof mark.high === 'number') return body.y > mark.high;
  return body.y - groundOf(run).height(body.x, body.z) > run.tuning.jump.low;
}

/**
 * A low sweep that a jump clears: the Shadow's (`low: true`) or a guardian's (`jump`). On the isle `low` and `high`
 * are also the heights a mark fills (space.js), so a number there says nothing about jumping.
 */
export const lowBlow = mark => mark.low === true || mark.jump === true;

// The Shadow in the air or as smoke (`airy`) cannot be touched and pushes nobody.
export const body = enemy => enemy.state !== 'dead' && enemy.state !== 'wake' && enemy.state !== 'dying' && !enemy.airy;
export const blocksHero = e => body(e) && !e.passHero;
// On its knees the Shadow takes the ending blow only after a moment: the combo that felled it does not end it too.
const KNEELS = 45;
export const hittable = enemy => body(enemy) && enemy.state !== 'spawn' && enemy.state !== 'roar' && enemy.state !== 'catch' && enemy.state !== 'caught' && enemy.state !== 'still' && enemy.state !== 'finish' &&
  (enemy.state !== 'kneel' || enemy.type === 'colossus' || enemy.stateTick >= KNEELS);
const eventEnemy = e => ({ id: e.id, enemyType: e.type });

function state(e, name, ticks = 0) {
  Object.assign(e, { state: name, stateTick: 0, stateTicks: ticks });
}

export function addEnemy(run, type, point, initial, events, { leashed = false, home = point } = {}) {
  const { hp, radius, wake } = type === 'shadow' ? specOf(run) : run.tuning[type];
  const e = {
    id: run.nextId++, type, ...position(point), px: point.x, pz: point.z, fx: 0, fz: 1, ...point.y !== undefined && LEVELS[run.level]?.isle ? { y: point.y } : {},
    radius, hp, maxHp: hp, home: position(home), burn: 0, burnAt: 0, stormAt: 0,
    flash: 1000, flinchAt: 0, protectedTell: false, request: null, impact: null, avoidUntil: 0
  };
  if (leashed) e.leashed = true;
  state(e, initial, initial === 'wake' ? wake : initial === 'spawn' ? run.tuning.enemy.spawn : 0);
  if (type === 'warden') Object.assign(e, { move: 'slam', moveIndex: 0 });
  if (type === 'shadow') Object.assign(e, newShadow());
  if (type === 'colossus') Object.assign(e, colossus.newColossus());
  if (run.tuning[type].crowd) Object.assign(e, crowdOf(run, e));
  run.enemies.push(e);
  if (initial === 'spawn') events.push({ type: 'spawn', ...eventEnemy(e), ...position(e) });
  return e;
}

/** Takes back a blow that has not landed. */
export function release(run, e) {
  // A crowd shade's leap or lunge stops where it is; a leap that never landed does not make the others wait.
  if (e.ring !== undefined) {
    const struck = run.story.struck, pending = run.marks.some(mark => mark.enemyId === e.id && mark.due > run.tick);
    if (pending && struck?.[e.move] === e.struck) delete struck[e.move];
    Object.assign(e, { to: null, airy: false });
  }
  e.impact = null;
  delete e.cast;
  run.marks = run.marks.filter(mark => mark.enemyId !== e.id);
}

const FOE_SALT = 0x78f5bd19;

export function damage(run, e, amount, events, fire) {
  if (e.state === 'catch' || e.state === 'caught' || e.state === 'still' || e.state === 'finish' || e.type === 'shadow' && run.level === 'vigil' && e.state === 'roar') return 0;
  amount = ownOf(e)?.hurt?.(run, e, amount) ?? amount;
  const hit = e.type === 'colossus' && events.findLast(h => h.type === 'hit' && h.id === e.id && h.damage === undefined);
  const scale = e.type === 'colossus' ? colossus.vulnerability(run, e, events) : e.state === 'tired' ? run.tuning[e.type].vulnerable : 1;
  const damage = amount * scale * (hit ? colossus.hitPart(run, e, hit, amount, events) : 1);
  // The Shadow falls by the story: it stops at half to rage, and at the end to kneel.
  const least = e.type === 'shadow' ? floor(run, e) : e.type === 'colossus' ? 1 : 0;
  e.hp = Math.max(least, e.hp - damage);
  e.flash = 0;
  if (!e.hp) {
    release(run, e);
    e.burn = 0;
    state(e, 'dead', run.tuning.enemy.corpse);
    events.push({ type: 'kill', ...eventEnemy(e), ...position(e), ...fire });
    if (run.cards.includes('luck') && run.hero.hearts < run.hero.maxHearts &&
      seeded(run.seed, FOE_SALT + e.id)() < run.tuning.cards.luckFoe) {
      dropHeart(run, 'foe:' + e.id, e, events);
    }
  }
  return damage;
}

export function flinch(run, e, fx, fz, events) {
  if (!['blob', 'raider', 'shade'].includes(e.type) && !run.tuning[e.type].crowd || run.tick < e.flinchAt ||
    e.state === 'tell' && e.protectedTell) return;
  const { flinch, flinchGap, push } = run.tuning.enemy;
  if (e.state === 'tell') e.protectedTell = true;
  e.flinchAt = run.tick + flinchGap;
  e.request = null;
  release(run, e);
  state(e, 'flinch', flinch);
  moveEnemy(run, e, fx * push, fz * push);
  events.push({ type: 'flinch', id: e.id });
}

function moveEnemy(run, e, dx, dz) {
  if (e.rooted) return;
  if (e.type === 'colossus') return colossus.move(run, e, dx, dz);
  if (e.leashed) {
    const leash = (e.type === 'shadow' ? specOf(run) : run.tuning[e.type]).leash ?? run.tuning.enemy.leash;
    const x = e.x + dx - e.home.x, z = e.z + dz - e.home.z, gap = Math.hypot(x, z);
    if (gap > leash) {
      dx += x * (leash / gap - 1);
      dz += z * (leash / gap - 1);
    }
  }
  const ground = groundOf(run);
  const x = e.x, z = e.z;
  // Walk into the mouth of the staircase before going over the court's south edge.
  if (run.level === 'vigil' && e.type === 'shadow' && e.state === 'move' && dz > 0 &&
      z < STAIR.to && z > STAIR.to - 2 * e.radius && Math.abs(x) > STAIR.half - e.radius - .05) {
    dx = -Math.sign(x) * Math.hypot(dx, dz);
    dz = 0;
  }
  ground.slide(e, dx, dz, e.radius, run.gates, run.solids);
  offStair(run, e);
  // Nor over the void where the bridge broke.
  // (The vigil's broken bridge only: the isle's edges and falls have rules of their own, footing.js.)
  if (e.type === 'shadow' && !ground.isle && overHole(run, e)) Object.assign(e, { x, z });
  // At the corner of the stair and court the union's distance field can leave a disc outside by a few microns.
  if (run.level === 'vigil' && e.type === 'shadow' && ground.walk(e.x, e.z) + e.radius > 1e-6) {
    ground.settle(e, e.radius + .001, run.gates, run.solids);
    if (ground.walk(e.x, e.z) + e.radius > 1e-6) {
      // At the reentrant corner, try sliding along each axis.
      Object.assign(e, { x, z });
      ground.slide(e, dx, 0, e.radius, run.gates, run.solids);
      if (ground.walk(e.x, e.z) + e.radius > 1e-6) Object.assign(e, { x, z });
      const ax = e.x, az = e.z;
      ground.slide(e, 0, dz, e.radius, run.gates, run.solids);
      if (ground.walk(e.x, e.z) + e.radius > 1e-6) Object.assign(e, { x: ax, z: az });
    }
  }
}

function chargeLength(run, e) {
  const { reach } = run.tuning.tusker;
  const point = position(e);
  for (let length = .1; length <= reach + 1e-8; length += .1) {
    groundOf(run).slide(point, e.fx * .1, e.fz * .1, e.radius, run.gates, run.solids);
    if (point.hit && distance(point, { x: e.x + length * e.fx, z: e.z + length * e.fz }) > 1e-6) {
      return clamp((point.x - e.x) * e.fx + (point.z - e.z) * e.fz, 0, length);
    }
  }
  return reach;
}

function warning(run, e) {
  const { hero, tuning } = run, spec = tuning[e.type];
  const start = { ...position(e), ...facing(e) };
  if (e.type === 'blob') {
    return [{ kind: 'circle', ...position(hero), r: spec.reach, total: spec.tell }];
  }
  if (e.type === 'tusker') {
    const travel = chargeLength(run, e);
    return [{ kind: 'line', ...start, width: spec.width, length: Math.min(spec.reach, travel + e.radius), travel, total: spec.tell }];
  }
  if (e.type === 'warden') {
    if (e.move === 'stones') {
      return spec.stones.distances.map((length, i) => ({
        kind: 'circle', x: e.x + e.fx * length, z: e.z + e.fz * length,
        r: spec.stones.reach, total: spec.stones.times[i], index: i
      }));
    }
    const move = spec[e.move];
    if (e.move === 'slam') return [{ kind: 'circle', ...start, r: move.reach, total: move.tell }];
    return [{ kind: 'sector', ...start, r: move.reach, half: radians(move.arc / 2), total: move.tell }];
  }
  if (e.type === 'shadow') return aim(run, e).marks;
  if (e.type === 'colossus') return colossus.warning(run, e);
  return [{ kind: 'sector', ...start, r: spec.reach, half: radians(spec.arc / 2), total: spec.tell }];
}

function hasEscape(run, marks, reaction = 34, roll = false, bodies = []) {
  const { hero, tuning } = run, radius = tuning.hero.radius;
  // A roll that is ready in time goes through a single blow.
  if (roll && marks.length === 1 && hero.dashCooldown <= marks[0].total - 16) return true;
  if (!marks.some(mark => touches(mark, hero, radius))) return true;
  const ticks = marks[0].total - reaction;
  const ground = groundOf(run), solids = [...run.solids, ...bodies];
  const inside = point => bodies.some(b => distance(point, b) < b.r + radius - .02);
  for (let i = 0; i < 16; i++) {
    const point = position(hero), angle = i * Math.PI / 8;
    let clear = true;
    for (let tick = 0; tick < ticks; tick++) {
      const gait = gaitOf(run), speed = gait.speed / 60 * Math.min((tick + .5) / gait.ramp, 1);
      ground.slide(point, Math.sin(angle) * speed, Math.cos(angle) * speed, radius, run.gates, solids);
      // No way out over the void: in the vigil the broken bridge is a hole for every blow (the meadow keeps its old rule).
      if (bodies.length && inside(point) || (bodies.length || run.level === 'vigil') && ground.hole(point.x, point.z, run)) { clear = false; break; }
    }
    if (clear && marks.every(mark => !touches(mark, point, radius))) return true;
  }
  return false;
}

/**
 * The crowd's exit: walking away after the reaction time must clear this blow and every other one still to land, round
 * the bodies of the crowd and along the balustrade. A blow that lands before the hero could react is met where he stands.
 */
export function crowdEscape(run, marks, reaction = 34) {
  const { hero, tuning } = run, radius = tuning.hero.radius, ground = groundOf(run);
  // A hero held by a harm walks only when it lets him go.
  reaction = Math.max(reaction, (hero.still ?? 0) - run.tick);
  const blows = marks.map(mark => ({ mark, at: Math.max(0, mark.total - reaction) }));
  // The blows reserved before this one: one landing on this very tick lands after it, in enemyImpacts.
  for (const mark of run.marks) if (!mark.done && mark.due >= run.tick) blows.push({ mark, at: Math.max(0, mark.due - run.tick - reaction) });
  // Standing still clears a blow that misses him; the others were judged at their own warnings.
  if (!marks.some(mark => touches(mark, hero, radius))) return true;
  const bodies = run.enemies.filter(body).map(e => ({ ...position(e), r: e.radius }));
  const solids = [...run.solids, ...bodies];
  // Settling round many discs can leave a little overlap: a way that ends inside a body is not a way.
  const inside = point => bodies.some(b => distance(point, b) < b.r + radius - .02);
  const last = Math.max(...blows.map(blow => blow.at));
  for (let i = 0; i < 16; i++) {
    const point = position(hero), angle = i * Math.PI / 8;
    let clear = true;
    for (let tick = 0; tick <= last && clear; tick++) {
      if (tick) {
        const gait = gaitOf(run), speed = gait.speed / 60 * Math.min((tick - .5) / gait.ramp, 1);
        ground.slide(point, Math.sin(angle) * speed, Math.cos(angle) * speed, radius, run.gates, solids);
        if (ground.hole(point.x, point.z, run) || inside(point)) clear = false;
      }
      for (const { mark, at } of blows) if (at === tick && touches(mark, point, radius)) clear = false;
    }
    if (clear) return true;
  }
  return false;
}

/** Where a shade of the crowd circles: its own distance in the ring and its own way round. */
function crowdOf(run, e) {
  const [near, far] = run.tuning[e.type].ring;
  return { ring: near + (far - near) * ((e.id * .618034) % 1), side: e.id % 2 ? 1 : -1, turnAt: 0, circling: false,
    move: null, last: null, casts: 0, from: null, to: null, jam: 0, anchor: null, rested: run.tick };
}

const CROWD_SALT = 0x5bd1e995;
/** Ticks before each vigil swing lands that its glint shows and sounds. */
export const GLINT = 12;
const turned = ({ fx, fz }, degrees) => {
  const a = radians(degrees), c = Math.cos(a), s = Math.sin(a);
  return { fx: fx * c + fz * s, fz: fz * c - fx * s };
};

/** The blows of a crowd shade that fit the hero's distance. */
export function crowdChoices(run, e, gap = distance(e, targetOf(run, e))) {
  const attacks = run.tuning[e.type].attacks, struck = run.story.struck ?? {};
  // A blow with a `rest` waits that long after anyone of the crowd struck it: leaps do not come one after another.
  return Object.keys(attacks).filter(name => gap >= attacks[name].near && gap <= attacks[name].far &&
    !(attacks[name].rest && run.tick < (struck[name] ?? -Infinity) + attacks[name].rest));
}

/** A free spot for a body that moves in its blow: on the land, clear of the other bodies and of their own landings. */
function roomAt(run, e, point) {
  const ground = groundOf(run);
  if (ground.walk(point.x, point.z) > -e.radius - .05 || ground.hole(point.x, point.z, run)) return false;
  for (const other of run.enemies) {
    if (other === e) continue;
    const room = other.radius + e.radius + .1;
    if (body(other) && distance(other, point) < room || other.to && distance(other.to, point) < room) return false;
  }
  return true;
}

/**
 * One blow of a crowd shade, fixed at its start: its marks (one a swing), and for a leap or a lunge where the body goes.
 * Null if the blow cannot be struck now, such as a leap whose landing is taken.
 */
export function crowdBlow(run, e, name) {
  const spec = run.tuning[e.type].attacks[name], hero = targetOf(run, e), face = facingToward(e, hero), at = position(e);
  const mark = (total, way = face) => ({ kind: spec.kind, ...at, ...way, total, harm: spec.harm });
  if (spec.kind === 'sector') {
    return { marks: spec.times.map((total, i) => ({ ...mark(total, turned(face, spec.turns?.[i] ?? 0)), r: spec.reach, half: radians(spec.arc / 2), swing: i })) };
  }
  if (spec.around) return { marks: [{ ...mark(spec.times[0]), r: spec.reach }] };
  if (spec.leap) {
    // It lands just short of where the hero stood, facing him; the blow is a circle on that spot.
    const short = e.radius + run.tuning.hero.radius + .05;
    const to = { x: hero.x - face.fx * short, z: hero.z - face.fz * short };
    if (!roomAt(run, e, to) || !clearRay(run, e, to)) return null;
    return { marks: [{ ...mark(spec.times[0]), ...position(hero), r: spec.reach }], from: at, to };
  }
  // A lunge: the body steps ahead at most `step`, never into the hero; the blade's line starts where it stood.
  const reach = Math.min(spec.step, Math.max(0, distance(e, hero) - e.radius - run.tuning.hero.radius - .3));
  // No room to step in: it thrusts from where it stands.
  let to = reach > 0 ? { x: e.x + face.fx * reach, z: e.z + face.fz * reach } : null;
  if (to && (!roomAt(run, e, to) || !clearRay(run, e, to))) to = null;
  return { marks: [{ ...mark(spec.times[0]), length: spec.reach, width: spec.width }], from: at, to };
}

/** The blow a shade strikes now: chosen by the run's seed among those that fit, not the last one if another fits. */
export function crowdPick(run, e) {
  let names = crowdChoices(run, e);
  if (names.length > 1) names = names.filter(name => name !== e.last);
  const order = Math.floor(seeded(run.seed, CROWD_SALT ^ (e.id * 7919 + e.casts))() * names.length);
  for (let i = 0; i < names.length; i++) {
    const name = names[(order + i) % names.length], blow = crowdBlow(run, e, name);
    if (blow) return { name, ...blow };
  }
  return null;
}

/** A leap flies over the last part of its warning and lands on the blow's tick; a lunge steps in just before it. */
function crowdTravel(run, e) {
  const spec = run.tuning[e.type].attacks[e.move], left = e.stateTicks - e.stateTick;
  if (!e.to || !spec) return;
  const span = spec.leap ?? spec.lunge;
  if (left > span) return;
  // Shouldered aside during the warning, it sets off from where it stands now.
  if (left === span) {
    e.from = position(e);
    // The way keeps its length: a lunge never goes farther than its step.
    const way = distance(e.from, e.to), most = spec.step ?? Infinity;
    if (way > most) {
      const to = { x: e.from.x + (e.to.x - e.from.x) * most / way, z: e.from.z + (e.to.z - e.from.z) * most / way };
      e.to = null;
      // The shortened step must not land where another shade will: then it strikes in place.
      if (!roomAt(run, e, to)) return;
      e.to = to;
    }
  }
  const k = smoothTo(1 - left / span);
  const x = e.from.x + (e.to.x - e.from.x) * k, z = e.from.z + (e.to.z - e.from.z) * k;
  if (spec.leap) {
    // In the air it flies straight over everything (the square is round, so its way never leaves it) and lands on its
    // spot, which no one could take.
    e.airy = left > 0;
    Object.assign(e, { x, z });
    // A solid that came while it flew (the guardian's knee as he kneels) pushes it out where it lands.
    if (!left) groundOf(run).settle(e, e.radius, run.gates, run.solids);
  } else {
    // A lunge steps along the ground: it stops at a wall or a body, and never goes farther than its step.
    const others = run.enemies.filter(other => other !== e && body(other)).map(other => ({ ...position(other), r: other.radius }));
    groundOf(run).slide(e, x - e.x, z - e.z, e.radius, run.gates, [...run.solids, ...others]);
    const gone = distance(e.from, e);
    if (gone > spec.step) Object.assign(e, { x: e.from.x + (e.x - e.from.x) * spec.step / gone, z: e.from.z + (e.z - e.from.z) * spec.step / gone });
    groundOf(run).settle(e, e.radius, run.gates, [...run.solids, ...others]);       // the cap must not put it inside a body
  }
  if (!left) e.to = null;
}
const smoothTo = t => t * t * (3 - 2 * t);

/**
 * Two shades of the crowd attack at most: a blow from its warning to the end of its recovery is one attack. Free slots
 * go to the nearest shades that stand ready; the rest keep their ring.
 */
function strikers(run) {
  let busy = 0;
  const ready = [];
  for (const e of run.enemies) {
    // A shade in the air is still in its blow: it counts, though no one can touch it.
    if (e.ring === undefined || ['dead', 'dying'].includes(e.state)) continue;
    if (e.state === 'tell' || e.state === 'strike' || e.state === 'recover') busy++;
    else if (e.state === 'move' && run.tick >= e.avoidUntil) ready.push(e);   // a refused shade steps back to its ring
  }
  // The nearest go first, but a shade that has waited long comes in from farther: soldiers in the outer ring get turns.
  // Soldiers are few and heavy: they come in from farther than a husk.
  const turn = e => distance(e, targetOf(run, e)) - (e.type === 'soldier' ? 2 : 0) - Math.min(3, Math.max(0, (run.tick - e.rested) / 60 - 3) * .5);
  ready.sort((a, b) => turn(a) - turn(b) || a.id - b.id);
  return new Set(ready.slice(0, Math.max(0, 2 - busy)));
}

/** A crowd shade walks along (dx, dz) at `speed` a tick, stepping round the other bodies instead of into them. */
function walkAround(run, e, dx, dz, speed) {
  // It keeps off the others' bodies and off the spots where a leap or a lunge of theirs will land.
  for (const other of run.enemies) {
    if (other === e) continue;
    for (const at of [body(other) ? other : null, other.to]) {
      if (!at) continue;
      const ox = e.x - at.x, oz = e.z - at.z, apart = Math.hypot(ox, oz), room = e.radius + other.radius + .3;
      if (apart < room && apart > 1e-6) {
        dx += ox / apart * 4 * (1 - apart / room);
        dz += oz / apart * 4 * (1 - apart / room);
      }
    }
  }
  const length = Math.hypot(dx, dz) || 1;
  // A landing spot already taken is solid to the others until the leap comes down.
  const landings = run.enemies.filter(other => other !== e && other.to).map(other => ({ ...other.to, r: other.radius }));
  groundOf(run).slide(e, dx / length * speed, dz / length * speed, e.radius, run.gates, landings.length ? [...run.solids, ...landings] : run.solids);
}

function circle(run, e, gap) {
  const speed = run.tuning[e.type].speed * .6 / 60, toward = Math.max(-1, Math.min(1, gap - e.ring));
  walkAround(run, e, e.fx * toward + e.fz * e.side * .9, e.fz * toward - e.fx * e.side * .9, speed);
  // Wedged among the others it gets nowhere: when a second brought it less than half a metre, it turns round too.
  let wedged = false;
  if (++e.jam >= 60) {
    wedged = !!e.anchor && distance(e.anchor, e) < .5;
    e.jam = 0;
    e.anchor = position(e);
  }
  // A wall or the balustrade turns it round, now and then: pressed against one it slides along it instead.
  if (wedged || e.hit && run.tick >= e.turnAt) {
    e.side = -e.side;
    e.turnAt = run.tick + 90;
  }
  e.circling = true;
}

function reserve(run, requests, events) {
  const gap = run.tuning.enemy.gap;
  const reserved = run.enemies.filter(e => e.impact !== null);
  requests.sort((a, b) => a.request - b.request || a.id - b.id);
  for (const e of requests) {
    if (reserved.length >= 2 || reserved.some(other => other.type === 'tusker')) break;
    if (e.type === 'tusker' && reserved.length) break;
    const blow = e.ring !== undefined ? crowdPick(run, e) : null;
    if (e.ring !== undefined && !blow) {
      e.avoidUntil = run.tick + 18;
      continue;
    }
    // While a story holds the foes back (the isle's first look turns the eye from him), none begins an attack.
    if (run.calmUntil > run.tick) continue;
    const guardian = e.type === 'colossus', guardianBlow = guardian ? colossus.prepare(run, e) : null;
    if (guardian && !guardianBlow) { colossus.refused(e); continue; }
    const marks = blow ? blow.marks : guardianBlow ? guardianBlow.marks : warning(run, e), impact = run.tick + marks[0].total;
    if (impact - run.lastImpact < gap || reserved.some(other => Math.abs(other.impact - impact) < gap)) continue;
    // Every swing of the crowd keeps its distance from the swings of the others, not only the first.
    if (blow && marks.some(mark => run.marks.some(other => !other.done && other.enemyId !== e.id &&
      Math.abs(other.due - run.tick - mark.total) < gap))) continue;
    const shadow = e.type === 'shadow';
    // Fixed duel bodies can close the walk out of a multi-hit pattern, just like the walls.
    const bodies = run.level === 'vigil' && (shadow || guardian) && marks.length > 1
      ? run.enemies.filter(body).map(other => ({ ...position(other), r: other.radius })) : [];
    // A low blow is one to jump over (`low === true`); on the isle `low` is a height, a number, and never counts here.
    const free = guardian ? colossus.escape(run, e, marks, guardianBlow.to) : lowBlow(marks[0]) || marks[0].forced ||
      (e.ring !== undefined ? crowdEscape(run, marks) : hasEscape(run, marks, shadow ? specOf(run).reaction : undefined, shadow, bodies));
    if (!free) {
      e.avoidUntil = run.tick + 18;
      if (shadow) refused(e);
      if (guardian) colossus.refused(e);
      continue;
    }
    if (shadow) Object.assign(e, { from: position(e), to: aim(run, e).to, next: null, refusals: 0 });
    if (guardian) colossus.commit(run, e, guardianBlow);
    if (blow && run.tuning[e.type].attacks[blow.name].rest) (run.story.struck ??= {})[blow.name] = run.tick;
    if (blow) e.struck = run.tick;
    if (blow) Object.assign(e, { move: blow.name, last: blow.name, casts: e.casts + 1, from: blow.from ?? null, to: blow.to ?? null, rested: run.tick + marks.at(-1).total });
    state(e, 'tell', marks[0].total);
    const cast = run.nextId;
    Object.assign(e, { impact, cast, request: null, castHit: false, chargeTravel: 0 });
    for (const mark of marks) run.marks.push({
      ...facing(e), r: 0, half: 0, length: 0, width: 0, ...mark,
      enemyId: e.id, ...(run.level === 'vigil' ? { move: e.move } : {}), id: run.nextId++, cast, t: 0, due: run.tick + mark.total
    });
    reserved.push(e);
    events.push({ type: 'tell', ...eventEnemy(e), move: e.move ?? e.type, ...position(e), cast,
      ...(guardian ? { guardianPhase: { shed: run.story.guardian.shed, armLost: run.story.guardian.armLost } } : {}) });
  }
}

export function moveEnemies(run, events) {
  run.marks = run.marks.filter(mark => !mark.done);
  const requests = [], striking = run.enemies.some(e => e.ring !== undefined) ? strikers(run) : null;
  for (const e of run.enemies) {
    // A guardian thinks in its own engine (guardian.js).
    if (e.guardian) continue;
    Object.assign(e, { px: e.x, pz: e.z });
    e.stateTick++;
    e.flash++;
    const spec = run.tuning[e.type];
    if (e.state === 'sleep' && distance(e, run.hero) < run.tuning.enemy.notice) state(e, 'move');
    if (['spawn', 'wake', 'recover', 'flinch', 'dizzy', 'tired', 'stuck', 'stagger', 'roar', 'catch', 'still'].includes(e.state) && e.stateTick >= e.stateTicks) {
      if (e.state === 'wake' && e.type !== 'colossus') run.solids = run.solids.filter(solid => solid.name !== 'statue');
      if (e.state === 'wake' && e.type === 'colossus') colossus.wake(run, e, events);
      state(e, 'move');
    }
    if (e.state === 'strike' && e.impact === null) {
      if (e.type === 'shadow') afterBlow(run, e, events);
      else if (e.type === 'colossus') colossus.afterBlow(run, e, events);
      else {
        const elapsed = e.stateTick;
        state(e, 'recover', spec.recover);
        e.stateTick = elapsed;
        // The crowd's picture plays its recovery from here.
        if (e.ring !== undefined) e.since = elapsed;
      }
    }
    if (e.type === 'shadow' && e.state === 'tell') travel(run, e);
    if (e.type === 'colossus' && e.state === 'tell') colossus.travel(run, e);
    if (e.type === 'colossus') colossus.recover(run, e, events);
    if (e.ring !== undefined && e.state === 'tell') crowdTravel(run, e);
    if (e.ring !== undefined) e.circling = false;
    // The place's own word on a foe's way this tick (the forest: back into its room, or away from a hero beyond the rim).
    if (e.state === 'move' && LEVELS[run.level]?.foeStep?.(run, e, events)) continue;
    if (ownOf(e)?.step?.(run, e, events)) continue;
    if (e.state !== 'move') continue;
    if (e.type === 'colossus') {
      if (colossus.stalk(run, e, events)) { e.request ??= run.tick; requests.push(e); }
      else e.request = null;
      continue;
    }
    if (e.type === 'warden') e.move = ['slam', 'sweep', 'stones'][e.moveIndex];
    const goal = targetOf(run, e), gap = distance(e, goal);
    Object.assign(e, facingToward(e, goal));
    if (e.type === 'shadow') {
      const { ready, speed, side } = stalk(run, e, gap), pace = speed / 60;
      if (ready) {
        e.request ??= run.tick;
        requests.push(e);
      } else e.request = null;
      if (speed) moveEnemy(run, e, (side ? e.fz * side * .8 + e.fx * .3 : e.fx) * pace, (side ? -e.fx * side * .8 + e.fz * .3 : e.fz) * pace);
      Object.assign(e, facingToward(e, run.hero));
      continue;
    }
    if (e.ring !== undefined && !striking.has(e)) {
      e.request = null;
      circle(run, e, gap);
      Object.assign(e, facingToward(e, goal));
      continue;
    }
    if (e.ring !== undefined) {
      e.jam = 0;
      e.anchor = null;
      // A striker asks for a blow when one fits its distance; otherwise it closes in.
      if (crowdChoices(run, e, gap).length && run.tick >= e.avoidUntil && clearRay(run, e, goal)) {
        e.request ??= run.tick;
        requests.push(e);
      } else {
        e.request = null;
        // It closes in, unless it is too near for every blow it has: a shade that only leaps or lunges steps back.
        const tooNear = gap < Math.min(...Object.values(spec.attacks).map(a => a.near));
        if (tooNear) walkAround(run, e, -e.fx, -e.fz, spec.speed * .6 / 60);
        else if (gap > e.radius + run.tuning.hero.radius + .2) walkAround(run, e, e.fx, e.fz, spec.speed / 60);
      }
      Object.assign(e, facingToward(e, goal));
      continue;
    }
    const range = e.type === 'warden' ? (e.move === 'stones' ? 5.8 : spec[e.move].reach) : spec.range;
    if (gap <= range && run.tick >= e.avoidUntil && clearRay(run, e, goal)) {
      e.request ??= run.tick;
      requests.push(e);
      if (gap <= e.radius + run.tuning.hero.radius + .2) continue;
    } else e.request = null;
    const speed = spec.speed / 60;
    const sidestep = gap <= range && (e.request !== null || run.tick < e.avoidUntil);
    const dx = sidestep ? e.fz : e.fx, dz = sidestep ? -e.fx : e.fz;
    moveEnemy(run, e, dx * speed, dz * speed);
    if (e.hit) moveEnemy(run, e, -dz * speed, dx * speed);
    Object.assign(e, facingToward(e, goal));
  }
  run.enemies = run.enemies.filter(e => e.state !== 'dead' || e.stateTick < e.stateTicks);
  reserve(run, requests, events);
}

export function separateBodies(run) {
  const bodies = run.enemies.filter(body);
  // A crowd shade's blow is fixed in its marks, not in its body: the crowd may shoulder it aside while it swings.
  const fixed = e => e.ring !== undefined ? e.state === 'spawn' : ['tell', 'strike', 'sleep', 'spawn'].includes(e.state);
  for (let i = 0; i < bodies.length; i++) {
    const a = bodies[i];
    for (const b of bodies.slice(i + 1)) {
      if (!overlap(a, b)) continue;
      const apart = a.radius + b.radius - distance(a, b), { fx, fz } = facingToward(a, b);
      if (apart <= 0) continue;
      const push = Math.min(.06, apart / 2);
      if (!fixed(a)) moveEnemy(run, a, -fx * push, -fz * push);
      if (!fixed(b)) moveEnemy(run, b, fx * push, fz * push);
    }
  }
  separateHero(run);
}

export function separateHero(run) {
  const { settle, inWall } = groundOf(run);
  // On the isle a wall of land is no collider: a shove must not put the hero inside one (he would sink through it).
  const walled = p => !!inWall?.(p, hero.y);
  const { hero, tuning } = run;
  if (!['dash', 'held', 'fallen'].includes(hero.state)) {
    // Height is real: a foe on the deck above does not shoulder the hero below it.
    const discs = run.enemies.filter(e => blocksHero(e) && overlap(e, hero)).map(e => ({ ...position(e), r: e.radius }));
    const radius = tuning.hero.radius;
    const extra = [...run.solids, ...discs];
    const start = position(hero);
    settle(hero, radius, run.gates, extra);
    // The point keeps the hero's height: on the isle a solid stops only what shares its height.
    const staticPoint = settle({ ...position(hero), y: hero.y }, radius, run.gates, run.solids);
    // Pushed out of a body into a wall of land (a big foe walking him against a rise): that is pressed too, so he goes to
    // the nearest clear shoulder instead of back inside the body.
    const pressed = discs.find(disc => distance(staticPoint, disc) < disc.r + radius - 1e-6) ??
      (walled(staticPoint) ? discs.find(disc => distance(start, disc) < disc.r + radius - 1e-6) : undefined);
    if (!pressed && !walled(staticPoint)) Object.assign(hero, position(staticPoint));
    else if (!pressed) Object.assign(hero, start);
    else {
      // A charge can wedge the hero between its body and a pillar. Find the nearest clear shoulder.
      let best = Infinity;
      Object.assign(hero, position(walled(staticPoint) ? start : staticPoint));
      for (let i = 0; i < 16; i++) {
        const angle = i * Math.PI / 8, gap = pressed.r + radius;
        const point = { x: pressed.x + Math.cos(angle) * gap, z: pressed.z + Math.sin(angle) * gap };
        const legal = settle({ ...position(point), y: hero.y }, radius, run.gates, run.solids);
        const travel = distance(start, point);
        if (travel >= best || distance(point, legal) > 1e-6 || walled(point) ||
          discs.some(disc => distance(point, disc) < disc.r + radius - 1e-6)) continue;
        best = travel;
        Object.assign(hero, point);
      }
    }
  }
}

function finishAttack(run, e, mark, events, crashed = false) {
  e.impact = null;
  delete e.cast;
  mark.done = true;
  e.protectedTell = false;
  if (e.type === 'warden') e.moveIndex = (e.moveIndex + 1) % 3;
  if (mark.index === 2) {
    state(e, 'tired', run.tuning.warden.tired);
    events.push({ type: 'tired', id: e.id });
  } else if (e.type === 'tusker') {
    const spec = run.tuning.tusker;
    state(e, crashed ? 'dizzy' : 'recover', crashed ? spec.crash : spec.recover);
    if (crashed) events.push({ type: 'crash', id: e.id, ...position(e), cast: mark.cast });
  }
}

function chargeTouches(mark, hero, length, nose, radius) {
  const x = hero.px - mark.x, z = hero.pz - mark.z;
  const a = x * mark.fx + z * mark.fz, b = x * mark.fz - z * mark.fx;
  const dx = hero.x - hero.px, dz = hero.z - hero.pz;
  const da = dx * mark.fx + dz * mark.fz - length, db = dx * mark.fz - dz * mark.fx;
  const travel = Math.hypot(da, db);
  const { width } = mark;
  for (const front of [0, nose]) for (const side of [-width, width]) {
    if (rayDisc(a, b, travel ? da / travel : 1, travel ? db / travel : 0, travel, { x: front, z: side }, radius) <= travel) return true;
  }
  const crosses = (left, right, bottom, top) => {
    let start = 0, end = 1;
    for (const [p, d, low, high] of [[a, da, left, right], [b, db, bottom, top]]) {
      if (!d) {
        if (p < low || p > high) return false;
      } else {
        start = Math.max(start, Math.min((low - p) / d, (high - p) / d));
        end = Math.min(end, Math.max((low - p) / d, (high - p) / d));
      }
    }
    return start <= end;
  };
  return crosses(-radius, nose + radius, -width, width) || crosses(0, nose, -width - radius, width + radius);
}

export function enemyImpacts(run, hurt, events) {
  const { hero, tuning } = run;
  for (const e of run.enemies) {
    if (e.type === 'colossus') colossus.blocks(run, e, hurt, events);
    if (e.impact === null) continue;
    // A blow that is the body itself (`body` on the move: a dive, a roll, a charge) ends with the body: a foe killed on
    // the glint does not land it. What has left the body (ore, needles, a wave) still lands (build.md 12).
    if (!(e.hp > 0) && run.tuning[e.type]?.attacks?.[e.move]?.body) {
      run.marks = run.marks.filter(mark => mark.enemyId !== e.id);
      e.impact = null;
      continue;
    }
    const marks = run.marks.filter(mark => mark.enemyId === e.id && !mark.done);
    for (const mark of marks) {
      if (mark.forced) Object.assign(mark, position(hero));
      const clearsLow = clearsSweep(run, mark, hero);
      mark.t = run.tick - mark.due + mark.total;
      // A crowd blow, the colossus's and the King's glint and sound a moment before each swing lands (the King's
      // marks carry a harm only in the vigil). On the isle every blow glints by its own colour, from blows.js.
      if ((e.ring !== undefined || e.type === 'colossus' || e.type === 'shadow' && mark.harm) && !mark.glint && run.tick === mark.due - GLINT) {
        events.push({ type: 'glint', ...eventEnemy(e), move: e.move, swing: mark.swing ?? 0, ...position(e), cast: mark.cast });
      }
      if (run.tick === mark.due) {
        if (e.state === 'tell') {
          const ticks = mark.travel !== undefined ? Math.ceil(mark.travel / (tuning.tusker.charge / 60)) : marks.at(-1).due - mark.due + 1;
          state(e, 'strike', ticks);
        }
        events.push({ type: 'strike', ...eventEnemy(e), move: e.move ?? e.type, ...position(mark), r: mark.r, cast: mark.cast });
        if (mark.index !== undefined) events.push({ type: 'stone', ...position(mark), index: mark.index, cast: mark.cast });
      }
      if (mark.travel !== undefined && e.state === 'strike') {
        const spec = tuning.tusker, length = Math.min(spec.charge / 60, mark.travel - e.chargeTravel);
        const path = { ...mark, ...position(e) };
        moveEnemy(run, e, e.fx * length, e.fz * length);
        e.chargeTravel += length;
        run.lastImpact = run.tick;
        if (!e.castHit && touches(mark, hero, tuning.hero.radius) &&
          chargeTouches(path, hero, length, e.radius, tuning.hero.radius) && clearRay(run, path, hero)) {
          e.castHit = hurt(e, path);
        }
        if (e.chargeTravel >= mark.travel - 1e-8) finishAttack(run, e, mark, events, mark.travel < spec.reach - 1e-8);
        continue;
      }
      if (run.tick !== mark.due) continue;
      run.lastImpact = run.tick;
      const origin = e.type === 'blob' ? e : mark;
      if (mark.forced || !clearsLow && !e.castHit && touches(mark, hero, tuning.hero.radius) &&
        // The King's blows also need a way from his body: none goes through a bowl.
        (mark.block || clearRay(run, origin, hero)) && (e.type !== 'shadow' || clearRay(run, e, hero))) e.castHit = hurt(e, mark);
      if (mark === marks.at(-1)) finishAttack(run, e, mark, events);
      else mark.done = true;
    }
  }
}
