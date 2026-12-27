import { STRIDE } from './geometry.js';
import { STEP_UP, floor, groundOf } from './levels/ground.js';
import { glide, glideFall } from './glide.js';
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
import { endMemory, found, initIsle, readIsle, restoreIsle, talePhase } from './story.js';
import { lostPhase } from './lost.js';
import { addEnemy } from './enemies.js';
import { PARTS } from './levels/isle/index.js';
import {
  body, clearRay, damage, distance, enemyImpacts, facing, facingToward,
  flinch, hittable, moveEnemies, position, radians, rayDisc, release, separateBodies, separateHero, touches
} from './enemies.js';

export { dropPresses };
export const DT = 1 / 60;
// The world's things call the rules through these doors (toys.js).
// The isle's parts reach the guardian engine through these doors (levels/isle/make.js).
bindIsle({ addGuardian, defineGuardian, addEnemy, endMemory, harm, found });
bindRules({ harm, kindle: arsenal.kindle, ignite: blows.ignite, release, touches, levelOf, groundOf, floor, knows: arsenal.knows, facingFoe: blows.facingFoe, windowOf: blows.windowOf });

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
    return readIsle(value, { parts: PARTS, stand: PARTS.filter(p => LEVELS.isle.anchor(p)), cards: ALL_CARDS.map(card => card.id),
      needs: Object.fromEntries(POWER_CARDS.map(card => [card.id, card.needs])) });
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
  if (saved?.v === 2) restoreIsle(run, saved);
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

function readButtons(run, input) {
  // A place's scene may lock the hero for a while (`locked`, a tick): no new press is taken then.
  const accepting = run.hero.state !== 'held' && run.hero.state !== 'fallen' && !(run.hero.locked > run.tick);
  for (const name of ['strike', 'dash']) {
    const pressed = Boolean(input[name]);
    if (accepting && pressed && !run.buttons[name]) run.buffer[name] = true;
    run.buttons[name] = pressed;
  }
  const jump = Boolean(input.jump);
  if (accepting && jump && !run.buttons.jump && levelOf(run).rules.jump) run.buffer.jump = run.tuning.jump.keep;
  run.buttons.jump = jump;
  // A press of power before the Dawn is full is forgotten, not kept for later.
  // Only a place of the Keeper keeps the power key: a run elsewhere stays as old recordings knew it.
  if (!arsenal.arsenalOn(run)) return;
  const power = Boolean(input.power);
  // By a thing that answers the key (a door, a lectern) a fresh press is the part's action (run.act), never the Dawn.
  const act = accepting && power && !run.buttons.power && !!levelOf(run).acts?.(run);
  if (act) run.act = run.tick + 1;
  else if (accepting && power && !run.buttons.power && arsenal.dawnReady(run)) run.buffer.power = true;
  // A press kept while the Dawn was full is forgotten once a blow takes some of it.
  if (!arsenal.dawnReady(run)) run.buffer.power = false;
  run.buttons.power = power;
}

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
 * The Keeper's blow for this press, or null where the old strikes hold. On the isle the finish goes first, and
 * Twin Gale gives a second lunge right after the first.
 */
function pickMove(run, index, air = false) {
  if (!arsenal.arsenalOn(run)) return null;
  const { hero } = run;
  if (arsenal.taviOn(run) && !air && blows.finishTarget(run)) return arsenal.record(run, 'finish');
  const rolled = hero.rolled !== undefined && run.tick - hero.rolled <= run.tuning.keeper.lunge.after;
  const twin = arsenal.taviOn(run) && run.cards.includes('twin') && !hero.twinned && hero.lungeEnd !== undefined &&
    run.tick >= hero.lungeEnd && run.tick - hero.lungeEnd <= run.tuning.cards.twinGap;
  const move = arsenal.choose(run, { index, air, running: hero.haste >= 1 || twin, rolled });
  if (move?.motion === 'lunge') hero.twinned = twin;
  return move;
}

function startStrike(run, index, events, move = pickMove(run, index)) {
  const { hero, tuning } = run, spec = tuning.sword;
  Object.assign(hero, { state: 'strike', stateTick: 0, strikeIndex: index, strikePhase: 'windup',
    ramp: 0, haste: 0, touched: [], windSent: false });
  if (move) return startMove(run, move, index, events);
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
  Object.assign(hero, { move, from: position(hero), lungeSafe: position(hero), lungeBlocked: false, charged: false });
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
  } else run.buffer.strike = false;
  events.push({ type: 'windup', index, move: move.name, weapon: move.weapon });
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
  if (move.motion === 'lunge') leaveBodies(run);
  run.buffer.strike = false;
  run.buffer.power = false;
  events.push({ type: 'dropped', move: move.name });
}

/** A lunge passes through bodies but never ends inside one: it goes on out of the last body, or back to where it was clear. */
function leaveBodies(run) {
  const { hero, tuning } = run;
  const inside = point => run.enemies.some(e => body(e) && distance(point, e) < tuning.hero.radius + e.radius - 1e-8);
  if (!inside(hero)) return;
  const point = position(hero), stride = .1;
  for (let i = 0; i < 16 && inside(point); i++) {
    if (groundDashStride(run, point, hero.fx * stride, hero.fz * stride, stride)) break;
  }
  Object.assign(hero, position(inside(point) ? hero.lungeSafe : point));
  // A foe may have walked onto the clear point since: then the nearest free shoulder.
  if (inside(hero)) separateHero(run);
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
  const occupied = () => run.enemies.some(e => body(e) && distance(hero, e) < tuning.hero.radius + e.radius - 1e-8);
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
  if (hero.state === 'strike') {
    const move = moveOf(hero);
    const times = move ? [move.times] : run.cards.includes('quick') ? tuning.sword.quick : tuning.sword.times;
    const [windup, active, recovery] = times[move ? 0 : hero.strikeIndex];
    // The hammer from the sky waits in the air for the ground; it lands in `step`.
    if (move?.motion === 'plunge' && hero.air && hero.stateTick <= windup) {
      hero.stateTick = Math.min(hero.stateTick, windup - 1);
      if (hero.stateTick === windup - 1) hero.vy = -move.spec.drop;
      else hero.vy = Math.max(0, hero.vy);
    }
    firstActive = hero.stateTick === windup;
    hero.strikePhase = hero.stateTick < windup ? 'windup' : hero.stateTick < windup + active ? 'active' : 'recovery';
    if (move?.motion === 'lunge' && hero.stateTick === windup + active) leaveBodies(run);
    if (hero.stateTick >= windup + active + recovery) {
      next = move ? (move.last ? 0 : hero.strikeIndex + 1) : (hero.strikeIndex + 1) % 3;
      Object.assign(hero, { state: 'move', stateTick: 0 });
    }
  }
  if (hero.state === 'move' && size) Object.assign(hero, { fx: x / Math.min(1, size), fz: z / Math.min(1, size) });
  if (hero.state === 'strike' || hero.state === 'dash' && hero.roll) hero.haste = 0;
  else if (!hero.air && hero.state === 'move') {
    const gait = arsenal.gaitOf(run), age = Math.round(hero.haste * gait.haste) + (input.run ? 1 : -1);
    hero.haste = size ? Math.max(0, Math.min(gait.haste, age)) / gait.haste : 0;
  }
  const recovering = hero.state === 'strike' && hero.strikePhase === 'recovery';
  const ready = hero.state === 'move' || recovering;
  const grace = !hero.leap && hero.air <= tuning.jump.grace;
  if (ready && buffer.jump && (!hero.air || grace)) {
    if (recovering) Object.assign(hero, { state: 'move', stateTick: 0 });
    startJump(run, events);
  } else if (ready && buffer.dash && !hero.dashCooldown && (!hero.air || hero.leap && !hero.airDash)) {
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
  else if (hero.state === 'move' && hero.air && buffer.strike) {
    const move = pickMove(run, 0, true);
    if (move) startStrike(run, 0, events, move);
  }
  if (hero.state === 'dash' && !hero.dashBlocked) {
    dashStride(run);
  } else if (moveOf(hero)?.motion === 'lunge' && hero.strikePhase !== 'recovery') {
    lungeStride(run);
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
  const { hero, tuning } = run, move = hero.move, mark = swordShape(run);
  const fire = arsenal.burning(run) ? { fire: true } : undefined;
  const drawn = mark.kind === 'sector' ? { reach: mark.r, half: mark.half } : mark.kind === 'line' ? { length: move.spec.length, width: mark.width } : { reach: mark.r };
  if (firstActive) {
    events.push({ type: 'swing', index: hero.strikeIndex, move: move.name, weapon: move.weapon, shape: mark.kind,
      ...position(move.motion === 'lunge' ? hero.from : mark), ...facing(hero), ...drawn, ...fire });
    if (move.power) events.push({ type: 'power', name: move.power });
    if (move.name === 'dawn') run.story.charge = 0;
    run.stats.strikes++;
  }
  // A lunge cuts along the whole way it went; the Dawn's light goes through stone.
  const light = move.name === 'dawn', burns = move.spec.burns ?? [];
  // The hammer from the sky strikes once, on the tick it lands.
  if (move.motion === 'plunge' && !firstActive) return;
  let landed = 0;
  for (const e of run.enemies) {
    // The Dawn's light goes through stone and finds the foes still rising; a lunge cuts what its way could reach.
    // The light finds foes in a leap too, and those still rising.
    if (!(light ? !['dead', 'dying', 'wake'].includes(e.state) : hittable(e)) || hero.touched.includes(e.id) || !touches(mark, e, e.radius) ||
      !light && !clearRay(run, mark.kind === 'line' ? hero.from : mark, e)) continue;
    hero.touched.push(e.id);
    const hit = { type: 'hit', id: e.id, enemyType: e.type, ...position(e), index: hero.strikeIndex, move: move.name, ...facing(hero), ...fire };
    events.push(hit);
    const amount = light ? (burns.includes(e.type) ? e.hp : move.damage) : move.damage * (fire ? tuning.fire.damage : 1);
    // The Dawn's own burst speaks for its kills: they come without the sword's fire.
    hit.damage = damage(run, e, amount, events, light ? undefined : fire);
    hit.killed = !e.hp;
    // A giant never stops the world for a common hit: only the Keeper's own swing bites in the picture.
    if (arsenal.BIG_FOES.has(e.type)) hit.bite = move.freeze;
    else run.freeze = Math.max(run.freeze, move.freeze);
    if (light) {
      if (e.hp && !['roar', 'catch', 'still', 'finish', 'kneel'].includes(e.state)) {
        // The big ones lose their footing: their blow is gone.
        release(run, e);
        Object.assign(e, { state: 'flinch', stateTick: 0, stateTicks: move.spec.stagger, request: null, airy: false });
        events.push({ type: 'flinch', id: e.id, dawn: true });
      }
      continue;
    }
    landed += (hero.charged ? 0 : 1) + (hit.killed ? 1 : 0);
    hero.charged = true;
    // The lunge parts the crowd to both sides; other blows drive foes back.
    const side = Math.sign((e.x - mark.x) * hero.fz - (e.z - mark.z) * hero.fx) || 1;
    if (e.hp) flinch(run, e, ...(mark.kind === 'line' ? [hero.fz * side, -hero.fx * side] : [hero.fx, hero.fz]), events);
  }
  if (arsenal.charge(run, landed)) events.push({ type: 'dawnReady' });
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
  for (const p of run.projectiles) {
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
  run.projectiles = run.projectiles.filter(p => p.left > 1e-8);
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
  if (!mark.forced && (hero.immune || ['held', 'fallen'].includes(hero.state) || hero.state === 'dash' && dashProtected(hero, tuning.dash) ||
    moveOf(hero)?.motion === 'lunge' && hero.strikePhase === 'active' || run.status !== 'play')) return false;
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
    events.push({ type: 'hurt', ...position(hero), ...push, by: e.type, cast: mark.cast, ...(mark.harm ? { harm: mark.harm } : {}) });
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
  const { hero } = run, through = moveOf(hero)?.motion === 'lunge' && hero.strikePhase === 'active';
  const kept = through && position(hero);
  separateBodies(run);
  // Back where the lunge put it, still kept on the land and out of walls.
  if (kept) groundOf(run).settle(Object.assign(hero, kept), run.tuning.hero.radius, run.gates, run.solids);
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
  // A fall on a foe from the sky (the sword's dive, the hammer's plunge) is a blow, not a fall: the weapon takes the ground.
  if (hero.state === 'strike' && hero.move?.motion === 'plunge') return;
  // Through the one door for hurt: a fall keeps the cause of the shove that began it; the harm phase puts him down.
  const amount = height <= FALL.hurt + 1e-9 ? FALL.hearts : hero.hearts;
  harm(run, hero, { amount, way: 'fall', source: null, forced: true, ...position(hero) }, events);
}

/**
 * On a slope over 45° (a part's `steep`) the hero slides down it, slower the gentler it is, never faster than he walks:
 * he can still jump off it and open the cloak. Only on the land itself, not on a platform.
 */
export const SLIDE = { least: 2.4, most: 5, per: 1.6 };
function slideDown(run, level, under) {
  const { hero, tuning } = run;
  if (!level.steep || under.id !== 0 || hero.state === 'dash') return;
  const s = level.steep(hero.x, hero.z);
  if (!s) return;
  const speed = Math.min(SLIDE.most, SLIDE.least + (s.slope - 1) * SLIDE.per) * DT;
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
  hero.vy = hero.cloak ? glideFall(run, level, g) : Math.max(-FALL.fastest, speed - g * DT);
  hero.air++;
  if (hero.state === 'fallen') { hero.y = y; return false; }
  // Swept: the support found from the height before this tick catches a body that would pass through it.
  if (speed <= 0 && under && y <= under.y + 1e-9) {
    const height = hero.top - under.y;
    if (hero.cloak) at.events.push({ type: 'cloak', open: false, x: hero.x, z: hero.z, y: under.y });
    Object.assign(hero, { y: under.y, vy: 0, air: 0, leap: false, airDash: false, on: under.id, top: under.y, cloak: 0 });
    at.events.push({ type: 'land', ...position(hero), y: under.y, hard: speed < -tuning.jump.hard, height });
    // A mushroom catches the fall and throws him up again (toys.js); one that threw him lets him fall back to its own
    // level unharmed.
    const thrown = hero.thrownFrom !== undefined && under.y <= hero.thrownFrom + .5;
    hero.thrownFrom = undefined;
    if (!softSupport(run, under.id) && !thrown) fallHarm(run, height, at.events);
    return true;
  }
  hero.y = y;
  // Down over the sea he goes under and stays there until the retry, out of sight.
  if (run.status !== 'play' && !under && hero.y < level.sea - 2) Object.assign(hero, { y: level.sea - 2, vy: 0 });
  if (run.status === 'play' && !under && hero.y < level.sea - tuning.fall.depth) {
    Object.assign(hero, { state: 'fallen', stateTick: 0, haste: 0, cloak: 0 });
    at.events.push({ type: 'fell', ...position(hero), water: true });
  }
  return false;
}

/** Eight ways round, at a metre: none may be a drop he can fall down (a take-off at a rim is no place to come back to). */
const AROUND = Array.from({ length: 8 }, (_, i) => [Math.cos(i * Math.PI / 4), Math.sin(i * Math.PI / 4)]);
/** Whether (x, y, z) is a place to come back to: on fixed support with support all round, no drop within a metre, in no solid. */
function safeAt(run, x, z, y, support) {
  const { margin } = run.tuning.fall, level = levelOf(run);
  const under = floor(run, x, z, y);
  if (!under || Math.abs(under.y - y) > 1e-6 || under.id !== support || !level.fixedSupport(under.id)) return false;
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
  let { x, z, y } = good(hero.safe) ? hero.safe : good(hero.safeBefore) ? hero.safeBefore : level.fireAt?.(run, run.part) ?? level.anchor(run.part);
  if (!good(hero.safe)) {
    // The anchor or the one before is the new safe place too: the old one stood on what is gone.
    hero.safe = { x, z, y, support: floor(run, x, z, y)?.id ?? 0 };
  }
  Object.assign(hero, { x, z, y, px: x, pz: z, py: y, vx: 0, vz: 0, vy: 0, air: 0, leap: false, airDash: false, top: y, cloak: 0,
    immune: Math.max(hero.immune, run.tuning.fall.immune), state: 'move', stateTick: 0, ramp: 0, haste: 0, roll: false });
  dropPresses(run);
  events.push({ type: 'back', x, z });
  // The sea costs a heart, through harm: a hero thrown in by a blow is down by that blow.
  if (level.rules.hearts) harm(run, hero, { amount: 1, way: 'fall', source: null, forced: true, x, z }, events);
}

export const ISLE_PHASES = {
  input(run, at) {
    levelOf(run).bind?.(run);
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
    run.solids = levelOf(run).solids(run);
    // Foes stand, keep off edges by their own will and fall when thrown: footing.js. The carry phase moves them by e.on.
    if (arsenal.taviOn(run)) fallFoes(run, at.events);
    moveEnemies(run, at.events);
    if (arsenal.taviOn(run)) {
      moveGuardians(run, at.events);
      keepFoesOn(run);
    }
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

function stepIsle(run, input) {
  const at = { input, events: [], firstActive: false, landed: false };
  if (run.status === 'choosing' || run.status === 'won') return at.events;
  for (const name of ISLE_STEP) if (ISLE_PHASES[name](run, at) === false) break;
  return at.events;
}

export function step(run, input = {}) {
  if (levelOf(run).isle) return stepIsle(run, input);
  const events = [];
  if (run.status === 'choosing' || run.status === 'won') return events;
  if (run.status === 'play') readButtons(run, input);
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
    if (moveOf(hero)?.motion === 'lunge') leaveBodies(run);
    Object.assign(hero, { state: 'move', stateTick: 0, ramp: 0, haste: 0, vx: 0, vz: 0 });
  }
  if (arsenal.arsenalOn(run)) arsenal.keepPromise(run, events);
  if (run.status === 'won') {
    if (hero.state === 'dash') endDash(run, true);
    hero.haste = 0;
  }
  run.solids = level.solids?.(run) ?? [];
  return events;
}
