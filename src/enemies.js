import { seeded } from './cards.js';
import { dropHeart } from './script.js';
import { clamp } from './geometry.js';
import { groundOf } from './levels/ground.js';
import { afterBlow, aim, newShadow, refused, stalk, travel } from './shadow.js';

export const radians = degrees => degrees * Math.PI / 180;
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

export function clearRay(run, a, b, skip, padding = 0) {
  const length = distance(a, b) - padding;
  if (length <= 1e-8) return true;
  const { fx, fz } = facingToward(a, b);
  return groundOf(run).raycast(a.x, a.z, fx, fz, length, run.gates, skip) === length &&
    run.solids.every(c => skip?.includes(c.id) || skip?.includes(c.name) || rayDisc(a.x, a.z, fx, fz, length, c, c.r) >= length);
}

export function touches(mark, target, radius) {
  const dx = target.x - mark.x, dz = target.z - mark.z;
  const gap = Math.hypot(dx, dz);
  if (mark.kind === 'circle') return gap <= mark.r + radius + 1e-9;
  const along = dx * mark.fx + dz * mark.fz;
  const across = Math.abs(dx * mark.fz - dz * mark.fx);
  if (mark.kind === 'line') {
    return Math.hypot(along - clamp(along, 0, mark.length), Math.max(0, across - mark.width)) <= radius + 1e-9;
  }
  if (along >= gap * Math.cos(mark.half)) return gap <= mark.r + radius + 1e-9;
  const edge = clamp(along * Math.cos(mark.half) + across * Math.sin(mark.half), 0, mark.r);
  return Math.hypot(along - edge * Math.cos(mark.half), across - edge * Math.sin(mark.half)) <= radius + 1e-9;
}

// The Shadow in the air or as smoke (`airy`) cannot be touched and pushes nobody.
export const body = enemy => enemy.state !== 'dead' && enemy.state !== 'wake' && enemy.state !== 'dying' && !enemy.airy;
// On its knees the Shadow takes the ending blow only after a moment: the combo that felled it does not end it too.
const KNEELS = 45;
export const hittable = enemy => body(enemy) && enemy.state !== 'spawn' && enemy.state !== 'roar' &&
  (enemy.state !== 'kneel' || enemy.stateTick >= KNEELS);
const eventEnemy = e => ({ id: e.id, enemyType: e.type });

function state(e, name, ticks = 0) {
  Object.assign(e, { state: name, stateTick: 0, stateTicks: ticks });
}

export function addEnemy(run, type, point, initial, events, { leashed = false, home = point } = {}) {
  const { hp, radius, wake } = run.tuning[type];
  const e = {
    id: run.nextId++, type, ...position(point), px: point.x, pz: point.z, fx: 0, fz: 1,
    radius, hp, maxHp: hp, home: position(home), burn: 0, burnAt: 0, stormAt: 0,
    flash: 1000, flinchAt: 0, protectedTell: false, request: null, impact: null, avoidUntil: 0
  };
  if (leashed) e.leashed = true;
  state(e, initial, initial === 'wake' ? wake : initial === 'spawn' ? run.tuning.enemy.spawn : 0);
  if (type === 'warden') Object.assign(e, { move: 'slam', moveIndex: 0 });
  if (type === 'shadow') Object.assign(e, newShadow());
  if (run.tuning[type].crowd) Object.assign(e, crowdOf(run, e));
  run.enemies.push(e);
  if (initial === 'spawn') events.push({ type: 'spawn', ...eventEnemy(e), ...position(e) });
  return e;
}

/** Takes back a blow that has not landed. */
export function release(run, e) {
  e.impact = null;
  delete e.cast;
  run.marks = run.marks.filter(mark => mark.enemyId !== e.id);
}

const FOE_SALT = 0x78f5bd19;

export function damage(run, e, amount, events, fire) {
  const damage = amount * (e.state === 'tired' ? run.tuning[e.type].vulnerable : 1);
  // The Shadow falls by the story: it stops at half to rage, and at the end to kneel.
  const least = e.type !== 'shadow' ? 0 : e.phase > 1 ? 1 : e.maxHp / 2;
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
  if (e.leashed) {
    const leash = run.tuning[e.type].leash ?? run.tuning.enemy.leash;
    const x = e.x + dx - e.home.x, z = e.z + dz - e.home.z, gap = Math.hypot(x, z);
    if (gap > leash) {
      dx += x * (leash / gap - 1);
      dz += z * (leash / gap - 1);
    }
  }
  groundOf(run).slide(e, dx, dz, e.radius, run.gates, run.solids);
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
  return [{ kind: 'sector', ...start, r: spec.reach, half: radians(spec.arc / 2), total: spec.tell }];
}

function hasEscape(run, marks, reaction = 34, roll = false) {
  const { hero, tuning } = run, radius = tuning.hero.radius;
  // A roll that is ready in time goes through a single blow.
  if (roll && marks.length === 1 && hero.dashCooldown <= marks[0].total - 16) return true;
  if (!marks.some(mark => touches(mark, hero, radius))) return true;
  const ticks = marks[0].total - reaction;
  for (let i = 0; i < 16; i++) {
    const point = position(hero), angle = i * Math.PI / 8;
    for (let tick = 0; tick < ticks; tick++) {
      const speed = tuning.hero.speed / 60 * Math.min((tick + .5) / tuning.hero.ramp, 1);
      groundOf(run).slide(point, Math.sin(angle) * speed, Math.cos(angle) * speed, radius, run.gates, run.solids);
    }
    if (marks.every(mark => !touches(mark, point, radius))) return true;
  }
  return false;
}

/**
 * The crowd's exit: walking away after the reaction time must clear this blow and every other one still to land, round
 * the bodies of the crowd and along the balustrade. A blow that lands before the hero could react is met where he stands.
 */
export function crowdEscape(run, marks, reaction = 34) {
  const { hero, tuning } = run, radius = tuning.hero.radius, ground = groundOf(run);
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
        const speed = tuning.hero.speed / 60 * Math.min((tick - .5) / tuning.hero.ramp, 1);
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
  return { ring: near + (far - near) * ((e.id * .618034) % 1), side: e.id % 2 ? 1 : -1, turnAt: 0, circling: false };
}

/**
 * Two shades of the crowd attack at most: a blow from its warning to the end of its recovery is one attack. Free slots
 * go to the nearest shades that stand ready; the rest keep their ring.
 */
function strikers(run) {
  let busy = 0;
  const ready = [];
  for (const e of run.enemies) {
    if (e.ring === undefined || !body(e)) continue;
    if (e.state === 'tell' || e.state === 'strike' || e.state === 'recover') busy++;
    else if (e.state === 'move' && run.tick >= e.avoidUntil) ready.push(e);   // a refused shade steps back to its ring
  }
  ready.sort((a, b) => distance(a, run.hero) - distance(b, run.hero) || a.id - b.id);
  return new Set(ready.slice(0, Math.max(0, 2 - busy)));
}

function circle(run, e, gap) {
  const speed = run.tuning[e.type].speed * .6 / 60, toward = Math.max(-1, Math.min(1, gap - e.ring));
  let dx = e.fx * toward + e.fz * e.side * .9, dz = e.fz * toward - e.fx * e.side * .9;
  // It steps round the others instead of into them.
  for (const other of run.enemies) {
    if (other === e || !body(other)) continue;
    const ox = e.x - other.x, oz = e.z - other.z, apart = Math.hypot(ox, oz), room = e.radius + other.radius + .3;
    if (apart < room && apart > 1e-6) {
      dx += ox / apart * 2 * (1 - apart / room);
      dz += oz / apart * 2 * (1 - apart / room);
    }
  }
  const length = Math.hypot(dx, dz) || 1;
  moveEnemy(run, e, dx / length * speed, dz / length * speed);
  // A wall or the balustrade turns it round, now and then: pressed against one it slides along it instead.
  if (e.hit && run.tick >= e.turnAt) {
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
    const marks = warning(run, e), impact = run.tick + marks[0].total;
    if (impact - run.lastImpact < gap || reserved.some(other => Math.abs(other.impact - impact) < gap)) continue;
    const shadow = e.type === 'shadow';
    const free = marks[0].low || marks[0].forced ||
      (e.ring !== undefined ? crowdEscape(run, marks) : hasEscape(run, marks, shadow ? run.tuning.shadow.reaction : undefined, shadow));
    if (!free) {
      e.avoidUntil = run.tick + 18;
      if (shadow) refused(e);
      continue;
    }
    if (shadow) Object.assign(e, { from: position(e), to: aim(run, e).to, next: null, refusals: 0 });
    state(e, 'tell', marks[0].total);
    const cast = run.nextId;
    Object.assign(e, { impact, cast, request: null, castHit: false, chargeTravel: 0 });
    for (const mark of marks) run.marks.push({
      ...facing(e), r: 0, half: 0, length: 0, width: 0, ...mark,
      enemyId: e.id, id: run.nextId++, cast, t: 0, due: run.tick + mark.total
    });
    reserved.push(e);
    events.push({ type: 'tell', ...eventEnemy(e), move: e.move ?? e.type, ...position(e), cast });
  }
}

export function moveEnemies(run, events) {
  run.marks = run.marks.filter(mark => !mark.done);
  const requests = [], striking = run.enemies.some(e => e.ring !== undefined) ? strikers(run) : null;
  for (const e of run.enemies) {
    Object.assign(e, { px: e.x, pz: e.z });
    e.stateTick++;
    e.flash++;
    const spec = run.tuning[e.type];
    if (e.state === 'sleep' && distance(e, run.hero) < run.tuning.enemy.notice) state(e, 'move');
    if (['spawn', 'wake', 'recover', 'flinch', 'dizzy', 'tired', 'roar'].includes(e.state) && e.stateTick >= e.stateTicks) {
      if (e.state === 'wake') run.solids = run.solids.filter(solid => solid.name !== 'statue');
      state(e, 'move');
    }
    if (e.state === 'strike' && e.impact === null) {
      if (e.type === 'shadow') afterBlow(run, e, events);
      else {
        const elapsed = e.stateTick;
        state(e, 'recover', spec.recover);
        e.stateTick = elapsed;
      }
    }
    if (e.type === 'shadow' && e.state === 'tell') travel(run, e);
    if (e.ring !== undefined) e.circling = false;
    if (e.state !== 'move') continue;
    if (e.type === 'warden') e.move = ['slam', 'sweep', 'stones'][e.moveIndex];
    const gap = distance(e, run.hero);
    Object.assign(e, facingToward(e, run.hero));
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
      Object.assign(e, facingToward(e, run.hero));
      continue;
    }
    const range = e.type === 'warden' ? (e.move === 'stones' ? 5.8 : spec[e.move].reach) : spec.range;
    if (gap <= range && run.tick >= e.avoidUntil && clearRay(run, e, run.hero)) {
      e.request ??= run.tick;
      requests.push(e);
      if (gap <= e.radius + run.tuning.hero.radius + .2) continue;
    } else e.request = null;
    const speed = spec.speed / 60;
    const sidestep = gap <= range && (e.request !== null || run.tick < e.avoidUntil);
    const dx = sidestep ? e.fz : e.fx, dz = sidestep ? -e.fx : e.fz;
    moveEnemy(run, e, dx * speed, dz * speed);
    if (e.hit) moveEnemy(run, e, -dz * speed, dx * speed);
    Object.assign(e, facingToward(e, run.hero));
  }
  run.enemies = run.enemies.filter(e => e.state !== 'dead' || e.stateTick < e.stateTicks);
  reserve(run, requests, events);
}

export function separateBodies(run) {
  const bodies = run.enemies.filter(body);
  const fixed = e => ['tell', 'strike', 'sleep', 'spawn'].includes(e.state);
  for (let i = 0; i < bodies.length; i++) {
    const a = bodies[i];
    for (const b of bodies.slice(i + 1)) {
      const overlap = a.radius + b.radius - distance(a, b), { fx, fz } = facingToward(a, b);
      if (overlap <= 0) continue;
      const push = Math.min(.06, overlap / 2);
      if (!fixed(a)) moveEnemy(run, a, -fx * push, -fz * push);
      if (!fixed(b)) moveEnemy(run, b, fx * push, fz * push);
    }
  }
  separateHero(run);
}

export function separateHero(run) {
  const { settle } = groundOf(run);
  const { hero, tuning } = run;
  if (!['dash', 'held', 'fallen'].includes(hero.state)) {
    const discs = run.enemies.filter(body).map(e => ({ ...position(e), r: e.radius }));
    const radius = tuning.hero.radius;
    const extra = [...run.solids, ...discs];
    const start = position(hero);
    settle(hero, radius, run.gates, extra);
    const staticPoint = settle(position(hero), radius, run.gates, run.solids);
    const overlap = discs.find(disc => distance(staticPoint, disc) < disc.r + radius - 1e-6);
    if (!overlap) Object.assign(hero, position(staticPoint));
    else {
      // A charge can wedge the hero between its body and a pillar. Find the nearest clear shoulder.
      let best = Infinity;
      Object.assign(hero, position(staticPoint));
      for (let i = 0; i < 16; i++) {
        const angle = i * Math.PI / 8, gap = overlap.r + radius;
        const point = { x: overlap.x + Math.cos(angle) * gap, z: overlap.z + Math.sin(angle) * gap };
        const legal = settle(position(point), radius, run.gates, run.solids);
        const travel = distance(start, point);
        if (travel >= best || distance(point, legal) > 1e-6 ||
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
    if (e.impact === null) continue;
    const marks = run.marks.filter(mark => mark.enemyId === e.id);
    for (const mark of marks) {
      if (mark.forced) Object.assign(mark, position(hero));
      const clearsLow = mark.low && hero.y - groundOf(run).height(hero.x, hero.z) > tuning.jump.low;
      mark.t = run.tick - mark.due + mark.total;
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
        clearRay(run, origin, hero)) e.castHit = hurt(e, mark);
      if (mark === marks.at(-1)) finishAttack(run, e, mark, events);
      else mark.done = true;
    }
  }
}
