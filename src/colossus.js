// The guardian's rules. The square owns its story; the view reads the positions, marks and events.
import { seeded } from './cards.js';
import { clamp, mix, smoothstep } from './geometry.js';
import { SQUARE, STAIR, GUARDIAN, ground } from './levels/vigil/land.js';
import { touches, release } from './enemies.js';
import { shape } from './arsenal.js';
import { SHORTEST, sample, stride } from './gait.js';
import { GAIT } from './levels/vigil/gait.js';
import { PUPIL_WAY } from './levels/vigil/pupil.js';

const MOVES = ['fist', 'sweep', 'stamp', 'smash', 'backhand', 'throw', 'charge'];
const SALT = 0x749af35b;
const point = ({ x, z }) => ({ x, z });
const distance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const direction = (a, b) => Math.atan2(b.x - a.x, b.z - a.z);
const face = (e, angle) => Object.assign(e, { fx: Math.sin(angle), fz: Math.cos(angle) });
const pose = (e, state, stateTicks) => Object.assign(e, { state, stateTick: 0, stateTicks });
const event = (e, type, extra = {}) => ({ type, id: e.id, enemyType: e.type, ...point(e), ...extra });
// After the knee crash he rises (RISING ticks: no travel, no blow) and limps: slower, with longer wind-ups.
export const RISING = 60, LIMP_SPEED = .7, LIMP_WINDUP = 1.15;
export const newColossus = () => ({ move: 'fist', next: null, last: null, recent: [], picks: 0, sinceThrow: 2, thrownAt: -1e9, stride: 0, foot: 0, from: null, to: null, middle: null, spearAimY: 5.8 });

// Centres and radii of the rigid plates in the guardian's body frame, in metres.
// The forearms move to the ground in a stuck smash, the torso comes down in a knee crash.
export const PIECE_NAMES = ['head', 'chest', 'belly', 'hips', 'mantle_back', 'mantle_l', 'mantle_r', 'arm_l', 'forearm_l', 'hand_l',
  'arm_r', 'forearm_r', 'hand_r', 'robe_front_l', 'robe_side_l', 'robe_back_l', 'robe_front_r', 'robe_side_r', 'robe_back_r',
  'thigh_l', 'shin_l', 'foot_l', 'thigh_r', 'shin_r', 'foot_r', 'mantle_out_l', 'mantle_out_r'];
export const PARTS = {
  shin_l: { pieces: [20], at: [1, 1.1, .35], r: .9, hp: 52 },
  shin_r: { pieces: [23], at: [-1, 1.1, .35], r: .9, hp: 52 },
  thigh_l: { pieces: [19, 13, 14], at: [1, 2.7, .35], r: 1.15, hp: 65 },
  thigh_r: { pieces: [22, 16, 17], at: [-1, 2.7, .35], r: 1.15, hp: 65 },
  mantle_lower_l: { pieces: [15], at: [1, 2.1, -.95], r: 1.0, hp: 40 },
  mantle_lower_r: { pieces: [18], at: [-1, 2.1, -.95], r: 1.0, hp: 40 },
  forearm_l: { pieces: [8], at: [2.05, 3.8, .4], r: 1.1, hp: 45 },
  forearm_r: { pieces: [11], at: [-2.05, 3.8, .4], r: 1.1, hp: 45 },
  shoulder_l: { pieces: [5, 25], at: [1.65, 6.65, .4], r: 1.1, hp: 50 },
  shoulder_r: { pieces: [6, 26], at: [-1.65, 6.65, .4], r: 1.1, hp: 50 },
  mantle_back: { pieces: [4], at: [0, 5.8, -1.15], r: 1.15, hp: 50 },
  chest: { pieces: [1], at: [0, 5.8, 1], r: 1.1, hp: 55 },
  head: { pieces: [0], at: [0, 7.8, .5], r: .9, hp: 50 }
};

export const newParts = () => Object.fromEntries(Object.entries(PARTS).map(([name, part]) => [name, { hp: part.hp, stage: 'whole' }]));

const bodyPoint = (e, side, y, front) => ({ x: e.x + e.fz * side + e.fx * front, y, z: e.z - e.fx * side + e.fz * front });

// One shared approximation of the rigid body's pose for the rules. A direct spear contact
// has a height; melee uses the actual swing and the height of its weapon above the Keeper.
function partAt(e, name) {
  const part = PARTS[name];
  let [side, y, front] = part.at;
  if (e.state === 'stuck' && name.startsWith('forearm')) [side, y, front] = [Math.sign(side) * 1.4, .7, 2.7];
  if (['downed', 'kneel', 'finish'].includes(e.state) || e.state === 'rising' && e.stateTick < RISING / 2) {
    if (name.startsWith('forearm')) [side, y, front] = [Math.sign(side) * 1.4, .7, 2.7];
    else if (name === 'head') [y, front] = [2.2, 2.5];
    else if (y > 4) [y, front] = [1.65 + (y - 5.8) * .25, front + 1.6];
    else if (name.startsWith('thigh')) [y, front] = [1.6, -.8];
  }
  return bodyPoint(e, side, y, front);
}

function struckPart(run, e, hit) {
  const h = run.hero, story = run.story.guardian, direct = Number.isFinite(hit.y);
  const mark = !direct && h.move ? shape(run, h.move, h, h.from) : null;
  const dx = h.x - e.x, dz = h.z - e.z, gap = Math.hypot(dx, dz) || 1;
  const height = ({ smash: 2.4, crack: 2.35, storm: 2.15, whirl: 1.85, launch: 2.6, plunge: 2.6, dawn: 3.4 })[hit.move] ?? 1.35;
  const contact = direct ? hit : { x: e.x + dx / gap * 1.55, y: h.y + height, z: e.z + dz / gap * 1.55 };
  let best = Infinity, picked;
  for (const [name, part] of Object.entries(PARTS)) {
    const side = name.endsWith('_l') ? 'l' : 'r';
    if (story.armLost && (story.armSide ?? 'l') === side && name.startsWith('forearm')) continue;
    const at = partAt(e, name);
    const score = Math.hypot(contact.x - at.x, (contact.y - at.y) * 1.35, contact.z - at.z) / part.r;
    const reachable = !mark || touches(mark, at, part.r);
    const planted = !direct && e.state === 'stuck' && name.startsWith('forearm') && reachable && contact.y < 3;
    const rank = score + (reachable ? 0 : 4) - (planted ? 1.8 : 0);
    if (rank < best) { best = rank; picked = name; }
  }
  return { name: picked, at: partAt(e, picked) };
}

export function hitPart(run, e, hit, amount, events) {
  if (!hit || e.state === 'finish') return 1;
  const story = run.story.guardian, parts = story.parts ??= newParts();
  const { name, at } = struckPart(run, e, hit), part = parts[name], spec = PARTS[name];
  hit.part = name;
  hit.partAt = at;
  const bare = part.stage === 'broken';
  if (bare) return 1.18;
  part.hp = Math.max(0, part.hp - amount);
  const stage = part.hp === 0 ? 'broken' : part.hp <= spec.hp * .55 ? 'cracked' : 'whole';
  if (stage !== part.stage) {
    part.stage = stage;
    const type = stage === 'broken' ? 'partBroken' : 'partCracked';
    if (stage === 'broken') {
      part.break = { ...at, tick: run.tick, yaw: Math.atan2(e.fx, e.fz), fx: hit.fx ?? run.hero.fx, fz: hit.fz ?? run.hero.fz };
      if (name === 'chest') story.coreOpen = true;
    }
    events.push(event(e, type, { ...at, part: name, fx: hit.fx ?? run.hero.fx, fz: hit.fz ?? run.hero.fz }));
  }
  return 1;
}

export function inArena(p, radius) {
  return distance(p, SQUARE) <= SQUARE.r - radius + 1e-6;
}

export function insideSquare(p, radius) {
  const r = SQUARE.r - radius, d = distance(p, SQUARE);
  return d <= r ? point(p) : { x: SQUARE.x + (p.x - SQUARE.x) * r / d, z: SQUARE.z + (p.z - SQUARE.z) * r / d };
}

function legal(run, p, radius) {
  return inArena(p, radius) && !ground.hole(p.x, p.z, run) && !ground.settle(point(p), radius, run.gates, run.solids).hit;
}

/** The arena is smaller than the walkable world. Slide along the solid arm and the circle of the square. */
export function move(run, e, dx, dz) {
  const from = point(e);
  const p = insideSquare({ x: e.x + dx, z: e.z + dz }, e.radius);
  ground.slide(e, p.x - e.x, p.z - e.z, e.radius, run.gates, run.solids);
  const bound = insideSquare(e, e.radius);
  Object.assign(e, legal(run, bound, e.radius) ? bound : from);
}

export function wake(run, e, events) {
  const p = insideSquare(GUARDIAN, e.radius + .6);
  Object.assign(e, p, { px: p.x, pz: p.z, rooted: false, avoidUntil: run.tick + 20 });
  e.middle = Math.max(0, distance(p, SQUARE) - 6);
  e.middleStarted = true;
  events.push(event(e, 'stride', { foot: e.foot++ % 2 }));
}

/** Where to steer on the way to `to`: past the first solid (the fallen arm, the King's fire) that the straight line
 * would bring his body into, on the side the line already passes; null when the way is clear. */
function around(run, e, to) {
  if (!to) return null;
  const dx = to.x - e.x, dz = to.z - e.z, length = Math.hypot(dx, dz);
  if (length < 1e-6) return null;
  for (const solid of run.solids) {
    const clear = solid.r + e.radius + .4;
    const k = clamp(((solid.x - e.x) * dx + (solid.z - e.z) * dz) / length ** 2, 0, 1);
    if (k <= 0 || distance({ x: e.x + dx * k, z: e.z + dz * k }, solid) >= clear) continue;
    const side = dx * (solid.z - e.z) - dz * (solid.x - e.x) >= 0 ? -1 : 1;
    return { x: solid.x - dz / length * side * (clear + .3), z: solid.z + dx / length * side * (clear + .3) };
  }
  return null;
}

/** Whether his body can go `length` metres along his facing without touching a solid. */
function clearAhead(run, e, length) {
  return run.solids.every(solid => {
    const along = (solid.x - e.x) * e.fx + (solid.z - e.z) * e.fz;
    if (along <= 0) return true;
    const k = Math.min(along, length);
    return distance({ x: e.x + e.fx * k, z: e.z + e.fz * k }, solid) >= solid.r + e.radius + .05;
  });
}

/** The feet's orders for one tick: the gait moves him only by whole steps of his own clips. */
function feet(run, e, orders) {
  const spec = run.tuning.colossus, story = run.story.guardian;
  return {
    // Limping (both shins broken, then risen) he drags the shin that broke last; his tuned speed is already LIMP_SPEED of his pace.
    ...orders, tick: run.tick, via: around(run, e, orders.to), clear: length => clearAhead(run, e, length), turn: spec.turn, limp: story.limp ? story.limpLeg ?? 'r' : null,
    pace: (story.shed ? spec.rageSpeed : spec.speed),
    event: (type, extra) => event(e, type, extra),
    move(dx, dz) {
      const before = point(e), length = Math.hypot(dx, dz);
      move(run, e, dx, dz);
      // Pressed against the fallen arm, he steps round it.
      if (distance(before, e) < length / 4 && story.arm) {
        const arm = story.arm, side = dx * (arm.z - e.z) - dz * (arm.x - e.x) >= 0 ? -1 : 1;
        move(run, e, -dz * side, dx * side);
      }
      return distance(before, e);
    }
  };
}

// The guardian makes room for the duel before choosing another blow.
function walkMiddle(run, e, events) {
  const g = stride(e, events, feet(run, e, { to: SQUARE, stop: e.middle, exact: true, face: SQUARE }));
  if (!g.clip && (g.wall || distance(e, SQUARE) - e.middle < SHORTEST)) { e.middle = null; return false; }
  return true;
}

export function choices(run, e, gap = distance(e, run.hero)) {
  const story = run.story.guardian, spec = run.tuning.colossus;
  return MOVES.filter(name => (spec[name].near === 0 || gap > spec[name].near) && gap <= spec[name].far &&
    (name !== 'charge' || story.shed) && (name !== 'smash' || !story.armLost) && (name !== 'backhand' || story.armLost));
}

function turn(run, e, target) {
  const yaw = Math.atan2(e.fx, e.fz), goal = direction(e, target);
  const delta = Math.atan2(Math.sin(goal - yaw), Math.cos(goal - yaw)), cap = run.tuning.colossus.turn * Math.PI / 180 / 60;
  face(e, yaw + clamp(delta, -cap, cap));
  return Math.abs(delta) <= .16;
}

function facing(e, target) {
  const yaw = Math.atan2(e.fx, e.fz), goal = direction(e, target);
  return Math.abs(Math.atan2(Math.sin(goal - yaw), Math.cos(goal - yaw))) <= .16;
}

// How many of his last told blows a new pick looks back on.
export const VARIETY = 4;

const twiceTold = e => { const recent = e.recent ?? []; return recent.length >= 2 && recent.at(-1) === recent.at(-2) ? recent.at(-1) : null; };

/** Whether the blow he has chosen still stands: in his band, and not a third one running once another is open. */
export function keeps(e, names) {
  return names.includes(e.next) && !(e.next === twiceTold(e) && names.some(name => name !== e.next));
}

/**
 * The next blow among those his band allows: never the one just refused or just told while another is open, and one
 * unused in his last VARIETY told blows before any he used. So no blow is told three times running, and the slow
 * smash or backhand gets its turn among the quick close blows.
 */
export function pick(run, e, names) {
  // Off the square the throw is the blow for range: it does not wait for another (offSquareChoices).
  const recent = e.recent ?? [], twice = offSquare(run) && twiceTold(e) === 'throw' ? null : twiceTold(e);
  // A blow told twice running waits: with nothing else in his band he walks a whole walk nearer, where another is.
  // Only where no whole walk is left (the Keeper stands just outside the close blows) does he tell it a third time.
  const open = names.filter(name => name !== twice);
  if (!open.length) return walkable(run, e) ? null : twice;
  const allowed = open.filter(name => name !== e.last && name !== recent.at(-1));
  const fresh = allowed.filter(name => !recent.slice(-VARIETY).includes(name));
  const pool = fresh.length ? fresh : allowed.length ? allowed : open;
  return pool[Math.floor(seeded(run.seed, SALT + e.picks++)() * pool.length)];
}

// From the stair or the court, a thrown block about every three and a half seconds (from one cast to the next).
export const THROW_GAP = 210;

/** Whether the Keeper stands off the square: on the stair, in the court, on the bridge's end. */
export const offSquare = run => distance(run.hero, SQUARE) > SQUARE.r;

/**
 * His own choice for a Keeper off the square, where his body stops at the rim: only the blows whose marks reach the
 * Keeper where he stands (so no charge or smash that ends short of him), and the throw at any range once THROW_GAP has
 * gone by since the last one, whatever came between. Far up the stair that is the throw alone, a block every THROW_GAP
 * ticks; at the stair's foot a refused close blow gives way to another, or to the throw.
 */
export function offSquareChoices(run, e, all) {
  const { hero } = run, radius = run.tuning.hero.radius, yaw = direction(e, hero);
  const probe = { ...e, fx: Math.sin(yaw), fz: Math.cos(yaw) };
  const names = all.filter(name => name !== 'throw' && warning(run, { ...probe, move: name }).some(m => touches(m, hero, radius)));
  return run.tick - e.thrownAt >= THROW_GAP ? [...names, 'throw'] : names;
}

// Where he walks to: the Keeper, or the stair mouth while the Keeper is on the stair; and how near he stops.
const goal = (run, e) => run.hero.z < STAIR.from ? { to: { x: 0, z: -SQUARE.r + e.radius + .15 }, stop: .15 }
  : { to: run.hero, stop: e.radius + run.tuning.hero.radius + .25 };
const walkable = (run, e) => { const { to, stop } = goal(run, e); return distance(e, to) - stop >= SHORTEST; };

/** Walk even after a refused cast. The stair is a mouth to guard, the bridge a place to throw into. */
export function stalk(run, e, events) {
  const { hero } = run;
  if (e.middle != null && walkMiddle(run, e, events)) return false;
  const target = hero.z < STAIR.from ? { x: 0, z: -SQUARE.r + e.radius + .15 } : hero;
  // A throw waits for two other blows; with the Keeper off the square he has his own choice (offSquareChoices).
  const all = choices(run, e);
  let names = offSquare(run) ? offSquareChoices(run, e, all) : all.filter(name => name !== 'throw' || e.sinceThrow >= 2);
  // A forearm due to break (phases) for ARM_WAIT ticks without a smash: the smash is his next blow, as soon as his band allows it.
  const story = run.story.guardian;
  if (!story.armLost && story.armDue != null && run.tick - story.armDue >= ARM_WAIT && names.includes('smash')) names = ['smash'];
  if (!keeps(e, names)) e.next = null;
  if (!e.next && names.length) e.next = pick(run, e, names);
  // He casts only standing in his stance, facing the Keeper: a walk ends with its stop first.
  // At the stair mouth he is there once no whole walk would bring him nearer.
  const set = e.next !== null && run.tick >= e.avoidUntil && (target === hero || distance(e, target) - .15 < SHORTEST);
  const stop = target === hero ? e.radius + run.tuning.hero.radius + .25 : .15;
  const openingRoom = e.reposition && run.tick < e.avoidUntil && distance(hero, SQUARE) > SQUARE.r - 3 && distance(e, hero) < 4.2;
  const to = openingRoom ? SQUARE : set ? null : target;
  const g = stride(e, events, feet(run, e, { to, stop: openingRoom ? 0 : stop, exact: target !== hero, face: hero }));
  const ready = set && !g.clip && facing(e, hero);
  if (ready) { e.move = e.next; e.reposition = false; }
  return ready;
}

export function warningTimes(run, e, name = e.move, phase = run.story.guardian) {
  const spec = run.tuning.colossus[name];
  if (name === 'throw') {
    const first = Math.round(spec.tell * (phase.shed ? .85 : 1)) + spec.flight;
    return phase.shed && !phase.armLost ? [first, first + spec.interval] : [first];
  }
  return (spec.times ?? [spec.tell]).map(t => Math.round(t * (phase.shed ? .85 : 1)));
}

/** Follow the attack's facing; stop at the first obstruction, keeping the destination within the square. */
function advance(run, e, max) {
  let p = point(e);
  for (let d = .1; d <= max + 1e-6; d += .1) {
    const next = { x: e.x + e.fx * d, z: e.z + e.fz * d };
    if (!legal(run, next, e.radius)) break;
    p = next;
  }
  return p;
}

export function warning(run, e) {
  const spec = run.tuning.colossus[e.move], times = warningTimes(run, e), { x, z, fx, fz } = e;
  const story = run.story.guardian, parts = story.parts;
  const side = story.armLost && story.armSide === 'r' ? 'l' : 'r';
  const weakened = ['fist', 'smash', 'backhand'].includes(e.move) &&
    (parts?.[`forearm_${side}`].stage === 'broken' || e.move === 'smash' && parts?.forearm_l.stage === 'broken');
  const harm = weakened ? (spec.harm === 'crush' ? 'heavy' : 'medium') : spec.harm;
  const circle = (at, r, total) => ({ kind: 'circle', ...point(at), r, total, harm });
  const ahead = (d, from = e) => ({ x: from.x + fx * d, z: from.z + fz * d });
  if (e.move === 'fist') return [circle(ahead(spec.ahead), spec.reach, times[0])];
  if (e.move === 'sweep') return [{ ...circle(e, spec.reach, times[0]), low: true }];
  // The old double blow is still used by the existing body pose tests until the body lane replaces it.
  if (e.move === 'stomp') return times.map((total, i) => circle(ahead(spec.ahead[i]), spec.reach[i], total));
  if (e.move === 'stamp') return times.map((total, i) => ({ kind: 'ring', x, z, inner: spec.radii[i], r: spec.radii[i + 1], total, low: true, harm: spec.harm }));
  if (e.move === 'smash' || e.move === 'backhand' || e.move === 'charge') {
    const to = advance(run, e, clamp(distance(e, run.hero) - spec.short, 0, spec.step));
    return [{ ...circle(ahead(spec.ahead, to), spec.reach, times[0]), to }];
  }
  const from = { ...ahead(1.4), y: 5.8 }, hero = run.hero;
  // The two landing points fixed now are offset along the attack line, so the same sidestep clears both.
  return times.map((total, i) => {
    const at = i ? ground.settle({ x: hero.x + fx * 1.6, z: hero.z + fz * 1.6 }, .2, run.gates, run.solids) : hero;
    const target = ground.hole(at.x, at.z, run) ? hero : at;
    return { ...circle(target, spec.reach, total), block: true, flight: spec.flight, from, y: ground.height(target.x, target.z) };
  });
}

export function prepare(run, e) {
  // Off the square the throw goes at any range (offSquareChoices).
  if (!choices(run, e).includes(e.move) && !(e.move === 'throw' && offSquare(run))) return null;
  const marks = warning(run, e), to = marks[0].to ?? point(e);
  // Off the square a close blow is told only if it reaches the Keeper as he now faces him; else he picks another.
  if (offSquare(run) && e.move !== 'throw' && !marks.some(m => touches(m, run.hero, run.tuning.hero.radius))) return null;
  return { marks, to };
}

export function commit(run, e, blow) {
  // The picture plays the cast as committed: its phase now, even if a plate or an arm falls before it lands.
  const { shed = false, armLost = false } = run.story.guardian;
  Object.assign(e, { from: point(e), to: blow.to, next: null, castPhase: { shed, armLost } });
  e.recent = [...(e.recent ?? []), e.move].slice(-VARIETY);
  e.sinceThrow = e.move === 'throw' ? 0 : Math.min(2, e.sinceThrow + 1);
  if (e.move === 'throw') e.thrownAt = run.tick;
}

// How fast a limping guardian walks, of his pace (the guardian lane's rules own the limp itself).

// The blows that carry him take the body along their clip's own travel, which lands with the blow.
const CARRY = { smash: 'Smash', backhand: 'Backhand', charge: 'Charge' };

/** How far along its travel a carrying blow has the body `age` ticks into a tell of `total`, 0-1; null without a clip. */
export function carried(move, age, total) {
  const c = GAIT[CARRY[move]];
  if (!c?.impact) return null;
  return clamp(sample(c.z, c.impact * clamp(age / Math.max(1, total), 0, 1)) / c.z[c.impact], 0, 1);
}

function bodyAt(e, to, age, total, span, move = e.move) {
  const k = carried(move, age, total) ?? smoothstep(0, 1, (age - total + span) / span);
  return { x: mix(e.x, to.x, k), z: mix(e.z, to.z, k), r: e.radius };
}

export function travel(run, e) {
  if (!e.to || !e.from) return;
  const spec = run.tuning.colossus[e.move];
  if (!spec?.step) return;
  const p = bodyAt({ ...e.from, radius: e.radius }, e.to, e.stateTick, e.stateTicks, spec.travel, e.move);
  move(run, e, p.x - e.x, p.z - e.z);
}

export function refused(e) {
  e.last = e.move;
  e.next = null;
  e.reposition = true;
}

export function recover(run, e, events) {
  if (e.state !== 'tired' || e.stateTick < 25) return;
  stride(e, events, feet(run, e, { face: run.hero }));
}

export function afterBlow(run, e, events) {
  const spec = run.tuning.colossus;
  Object.assign(e, { last: e.move, next: null, from: null, to: null });
  // A missed swing leaves the stone open for a counter. A landed swing can recover while the Keeper reels.
  const open = e.castHit ? spec.hitOpen : spec.open;
  const rest = e.move === 'smash' ? spec.stuck : open;
  e.avoidUntil = run.tick + rest + (e.move === 'smash' ? 18 : 25);
  pose(e, e.move === 'smash' ? 'stuck' : 'tired', rest);
  events.push(event(e, e.state));
}

/** A fixed parabola; interpolation and collision use the same points. */
export function blockPoint(from, to, k, landingRadius = 0) {
  const y = mix(from.y, to.y - landingRadius, k) + 4 * 1.8 * k * (1 - k);
  // Keep the incoming arc (and its mid-air answers) intact; the last few ticks
  // descend to the block's own radius above the paving.
  return { x: mix(from.x, to.x, k), z: mix(from.z, to.z, k),
    y: landingRadius ? Math.max(y, to.y + .04 * (1 - k)) : y };
}

/** Swept spheres in relative 3D space, so two fast projectiles cannot cross between ticks unseen. */
export function swept(a, b, c, d, radius) {
  const v = [a.x - c.x, a.y - c.y, a.z - c.z], w = [b.x - d.x - v[0], b.y - d.y - v[1], b.z - d.z - v[2]];
  const length = w.reduce((sum, n) => sum + n * n, 0);
  const t = length ? clamp(-v.reduce((sum, n, i) => sum + n * w[i], 0) / length, 0, 1) : 0;
  return Math.hypot(...v.map((n, i) => n + w[i] * t)) <= radius;
}

/** Try a delayed human response against every outstanding impact, including the moving body. */
export function escape(run, e, marks, to = point(e)) {
  const { hero, tuning, tick } = run, radius = tuning.hero.radius, spec = tuning.colossus;
  if (run.marks.some(m => !m.done && m.due === tick && touches(m, hero, radius) &&
    !(m.low && hero.y - ground.height(hero.x, hero.z) > tuning.jump.low) &&
    !(hero.state === 'dash' && (!hero.roll || hero.stateTick < tuning.dash.guard)))) return false;
  const all = [...run.marks.filter(m => !m.done && m.due > tick).map(m => ({ ...m, at: m.due - tick })), ...marks.map(m => ({ ...m, at: m.total }))];
  if (!all.length) return true;
  const last = Math.max(...all.map(m => m.at)), low = all.filter(m => m.low).map(m => m.at);
  const strike = hero.state === 'strike' ? Math.max(0, (hero.move?.times ?? tuning.sword.times[hero.strikeIndex]).slice(0, 2).reduce((a, b) => a + b) - hero.stateTick) : 0;
  const rolling = hero.state === 'dash' ? (hero.roll ? tuning.dash.time : tuning.dash.airTime) - hero.stateTick : 0;
  const wait = Math.max(spec.reaction, (hero.still ?? 0) - tick, (hero.floored ?? 0) - tick, (hero.locked ?? 0) - tick, strike, rolling);
  const approaches = [{ jump: 0, dash: 0 }];
  if (!marks.some(m => m.block)) {
    for (const at of low) approaches.push({ jump: Math.max(wait, at - Math.floor(tuning.jump.air / 2)), dash: 0 });
    for (const mark of all) approaches.push({ jump: 0, dash: Math.max(wait, hero.dashCooldown, hero.air ? tuning.jump.air - hero.air : 0, mark.at - 10) });
  }
  for (const { jump, dash } of approaches) for (let i = 0; i <= 16; i++) {
    const angle = i * Math.PI / 8, dx = i === 16 ? 0 : Math.sin(angle), dz = i === 16 ? 0 : Math.cos(angle);
    const p = { ...point(hero), y: hero.y }, length = tuning.dash.time;
    let safe = true, ramp = 0, vy = hero.vy / 60, airborne = !!hero.air, blocked = hero.state === 'dash' && hero.dashBlocked;
    for (let t = 1; t <= last; t++) {
      const body = bodyAt(e, to, t, marks[0]?.total ?? 1, spec[e.move]?.travel ?? 1);
      const solids = [...run.solids, body];
      const inDash = t <= rolling, roll = inDash || dash && t >= dash && t < dash + length;
      if (dash && t === dash && !inDash) blocked = false;
      const age = inDash ? hero.stateTick + t - 1 : t - dash, rollLength = inDash && !hero.roll ? tuning.dash.airTime : length;
      if (inDash || t >= wait) {
        const speed = roll ? inDash && !hero.roll ? tuning.dash.distance / rollLength
          : tuning.dash.distance * ((1 - age / rollLength) ** 2 - (1 - (age + 1) / rollLength) ** 2)
          : tuning.hero.speed / 60 * Math.min((ramp++ + .5) / tuning.hero.ramp, 1);
        if (!roll || !blocked) {
          const before = point(p);
          ground.slide(p, (inDash ? hero.fx : dx) * speed, (inDash ? hero.fz : dz) * speed, radius, run.gates, solids);
          if (roll && ground.hole(p.x, p.z, run)) { Object.assign(p, before); blocked = true; }
        }
      }
      ground.settle(p, radius, run.gates, solids);
      if (ground.hole(p.x, p.z, run) || distance(p, body) < body.r + radius - 1e-5) { safe = false; break; }
      const floor = ground.height(p.x, p.z), gravity = 8 * tuning.jump.apex / tuning.jump.air ** 2;
      if (t === jump && !airborne) { vy = gravity * (tuning.jump.air - 1) / 2; airborne = true; }
      if (airborne && !(inDash && !hero.roll)) {
        p.y += vy; vy -= gravity;
        if (p.y <= floor) airborne = false;
      }
      if (!airborne) p.y = floor;
      const protectedTick = roll && (inDash && !hero.roll || age < tuning.dash.guard);
      for (const mark of all) {
        const hit = mark.at === t && touches(mark, p, radius) && !(mark.low && p.y - floor > tuning.jump.low);
        if (hit && !protectedTick) { safe = false; break; }
      }
      if (!safe) break;
    }
    if (safe) return true;
  }
  return false;
}

function launch(run, e, mark, events) {
  const r = .8;
  const p = { id: run.nextId++, kind: 'block', enemyId: e.id, markId: mark.id, cast: mark.cast,
    // The flight's endpoint is the centre of the stone at ground contact.
    from: { ...mark.from }, to: { x: mark.x, y: mark.y + r, z: mark.z }, born: run.tick, flight: mark.flight, r, ...mark.from };
  Object.assign(p, { px: p.x, py: p.y, pz: p.z });
  run.projectiles.push(p);
  const holes = run.story.guardian.holes ??= [], side = run.projectiles.filter(block => block.kind === 'block' && block.cast === p.cast).length - 1;
  holes.push(insideSquare({ x: e.x + e.fx * 2 + e.fz * side, z: e.z + e.fz * 2 - e.fx * side }, .3));
  if (holes.length > 16) holes.shift();
  events.push(event(e, 'block', { blockId: p.id, markId: mark.id, x: p.x, y: p.y, z: p.z, to: p.to }));
}

export function cancelBlocks(run, e, events, keepReturning = false) {
  for (const p of run.projectiles) if (p.kind === 'block' && p.enemyId === e.id) {
    if (!p.returning) events.push(event(e, 'blockBreak', { blockId: p.id, markId: p.markId, cancelled: true }));
  }
  run.projectiles = run.projectiles.filter(p => p.kind !== 'block' || p.enemyId !== e.id || keepReturning && p.returning);
}

function answerBlock(run, p, e, mark, events) {
  // The sim already tested the spear's segment and the hammer's first contact, against the block's current position.
  const answer = events.find(ev => ev.blockId === p.id && (ev.type === 'crack' || ev.type === 'spearBlock'));
  if (!answer) return false;
  mark.done = true;
  if (answer.type === 'spearBlock') {
    events.push(event(e, 'blockBreak', { blockId: p.id, markId: p.markId, x: answer.x ?? p.x, y: answer.y ?? p.y, z: answer.z ?? p.z }));
    return true;
  }
  Object.assign(p, { returning: true, from: { x: p.x, y: p.y, z: p.z }, to: { ...point(e), y: 5.6 }, born: run.tick, flight: 36 });
  events.push(event(e, 'blockReturn', { blockId: p.id, markId: p.markId, x: p.x, y: p.y, z: p.z, to: p.to, flight: p.flight }));
  return false;
}

/** Called beside enemy impacts, after the Keeper's hit and crack events have arrived. */
export function blocks(run, e, hurt, events) {
  const marks = run.marks.filter(m => m.enemyId === e.id && m.block && !m.done);
  for (const mark of marks) if (run.tick === mark.due - mark.flight) launch(run, e, mark, events);
  const removed = new Set(), arrived = [];
  for (const p of run.projectiles) {
    if (p.kind !== 'block' || p.enemyId !== e.id) continue;
    const mark = marks.find(m => m.id === p.markId);
    if (!p.returning && mark && answerBlock(run, p, e, mark, events)) { removed.add(p.id); continue; }
    Object.assign(p, { px: p.x, py: p.y, pz: p.z },
      blockPoint(p.from, p.to, Math.min(1, (run.tick - p.born) / p.flight), p.returning ? 0 : p.r));
    if (p.returning) {
      if (run.tick < p.born + p.flight) continue;
      removed.add(p.id);
      arrived.push(p);
      continue;
    }
    if (!mark) {
      removed.add(p.id);
      events.push(event(e, 'blockBreak', { blockId: p.id, markId: p.markId, cancelled: true }));
      continue;
    }
    if (run.tick !== mark.due) continue;
    removed.add(p.id);
    events.push(event(e, 'blockLand', { blockId: p.id, markId: mark.id, x: mark.x, y: mark.y, z: mark.z }));
  }
  run.projectiles = run.projectiles.filter(p => !removed.has(p.id));
  if (arrived.length && !['kneel', 'downed', 'rising', 'finish', 'caught', 'dead'].includes(e.state)) {
    release(run, e);
    cancelBlocks(run, e, events, true);
    pose(e, 'stagger', run.tuning.colossus.stagger);
    for (const p of arrived) events.push(event(e, 'stagger', { blockId: p.id }));
  }
  if (e.move === 'throw' && e.impact !== null && marks.length && marks.every(m => m.done)) {
    e.impact = null;
    delete e.cast;
    pose(e, 'strike', 1);
  }
}

export function vulnerability(run, e, events) {
  const spec = run.tuning.colossus;
  const hit = events.findLast(h => h.type === 'hit' && h.id === e.id && h.damage === undefined);
  // A held hammer crack is a deliberate answer to a long opening. Its extra force
  // reaches the exposed low stone, rewarding the Keeper who waited out the warning.
  const weak = hit?.move === 'crack' ? spec.crackSpot : spec.weakSpot;
  if (['stagger', 'downed', 'kneel'].includes(e.state)) return weak;
  if (!hit) return 1;
  if (['throw', 'volley'].includes(hit.move) && hit.stuck !== false && Number.isFinite(hit.y)) {
    const dx = hit.x - e.x, dz = hit.z - e.z, side = dx * e.fz - dz * e.fx, front = dx * e.fx + dz * e.fz;
    const chest = Math.abs(side) <= 1.1 && hit.y >= 5 && hit.y <= 6.6 && front >= .45 && front <= e.radius + .1;
    const story = run.story.guardian, lostSide = story.armLost && (story.armSide === 'r' ? side < 0 : side > 0);
    const shoulder = Math.abs(side) >= .9 && Math.abs(side) <= 2.1 && hit.y >= 6 && hit.y <= 7.2 && front >= -.25 && front <= 1.2 && !lostSide;
    if (chest || shoulder) return spec.weakSpot;
  }
  if (e.state === 'stuck' && !['throw', 'volley'].includes(hit.move)) {
    const h = run.hero;
    // Both fists are planted in front of the body. Test the actual swing against either low hand.
    const hands = [-1.4, 1.4].map(side => ({ x: e.x + e.fx * 2.7 + e.fz * side, z: e.z + e.fz * 2.7 - e.fx * side }));
    const mark = h.move && shape(run, h.move, h, h.from);
    if (hands.some(hand => Number.isFinite(hit.y) ? distance(hit, hand) <= 1 : mark && touches(mark, hand, 1))) return weak;
  }
  // The closed stone guard yields while the guardian recovers from a blow. Spears can reach its cracks at any time.
  if (['move', 'tell', 'strike'].includes(e.state) && hit.move !== 'dawn') {
    hit.guarded = true;
    return spec.guard;
  }
  if (e.state === 'tired') {
    // A ground hammer blow can break the low cracks in the exposed stone during recovery.
    return ['smash', 'plunge', 'crack'].includes(hit.move) ? weak : spec.vulnerable;
  }
  return 1;
}

export function remember(run, e) {
  Object.assign(run.story.guardian, { x: e.x, z: e.z, facing: { fx: e.fx, fz: e.fz } });
}

// The end's beats, in ticks of the finish (the guardian's death clips DeathL / DeathR play at half the tick: clip frame =
// tick / 2): the strike at the brow (time slows, SLOW_PACE), stillness, gold cracks run over him, his eyes find the
// Keeper and go out, the good knee gives way (knee), he tips over sideways (fall) and strikes the stone at fallUntil:
// shoulder, chest and head a tenth of a second apart (IMPACTS); in the dust he settles flat on his back (settle) and
// breaks along his great cracks. The eye cuts to his face in profile from high beside it (head: the crane's start); the
// Keeper walks into that picture to his head and stands there, sword low, head bowed, still (keeper); he says his line
// (rest) as the eye rises slowly over the whole of him (crane) and holds until the end (total).
export const END = { strike: 60, slowUntil: 72, gold: 108, look: 180, out: 192, knee: 196, fall: 244, fallUntil: 334, dust: 340,
  settle: 364, head: 400, keeper: 580, rest: 640, crane: 880, total: 920 };
export const SLOW_PACE = .4;
// The Keeper's walk at the end, round the crown to his head: from this tick, at most this many metres a second (a
// longer way is walked faster so he stands still by END.keeper), and his walk's cycles (two steps) a metre.
export const KEEPER_WALK = { from: 352, speed: 1.9, cycles: .66 };
/**
 * Where the Keeper stands on the ground in the finish's tick t (the rules keep him there, the picture draws him on the
 * same line): where he struck from until his blow lands (60-111 the picture flies him from it to the landing), then the
 * landing, then from KEEPER_WALK.from the walk round the crown (via) to beyond the head; null without a whole-statue end.
 * `leg` is which part of the walk he is on, `walking` whether he is still on it.
 */
export function keeperPath(story, t) {
  const { from, landing, keeperVia: via, keeperEnd: end } = story;
  if (!from || !landing || !end) return null;
  if (t < 60) return { x: from.x, z: from.z, walking: false };
  if (t < 111) {
    // Round the outside of his body when the straight line would cross it (as the picture's leap does).
    const k = smoothstep(60, 111, t), g = { x: story.x ?? 0, z: story.z ?? 0 }, R = 3.4;
    const dx = landing.x - from.x, dz = landing.z - from.z, l2 = dx * dx + dz * dz || 1;
    const c = clamp(((g.x - from.x) * dx + (g.z - from.z) * dz) / l2, 0, 1);
    if (Math.hypot(from.x + dx * c - g.x, from.z + dz * c - g.z) >= R) return { x: mix(from.x, landing.x, k), z: mix(from.z, landing.z, k), walking: false };
    const a = Math.atan2(from.x - g.x, from.z - g.z), b = Math.atan2(landing.x - g.x, landing.z - g.z);
    const angle = a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * k;
    const r = Math.max(R, mix(Math.hypot(from.x - g.x, from.z - g.z), Math.hypot(landing.x - g.x, landing.z - g.z), k));
    return { x: g.x + Math.sin(angle) * r, z: g.z + Math.cos(angle) * r, walking: false };
  }
  const legs = [[landing, via ?? end], [via ?? end, end]];
  const lengths = legs.map(([a, b]) => Math.hypot(b.x - a.x, b.z - a.z)), length = lengths[0] + lengths[1];
  const span = Math.max(1, Math.min(length / KEEPER_WALK.speed * 60, END.keeper - KEEPER_WALK.from)), u = clamp((t - KEEPER_WALK.from) / span, 0, 1);
  let d = length * (u * u * (3 - 2 * u)), leg = 0;
  if (d > lengths[0] && lengths[1] > 0) { d -= lengths[0]; leg = 1; }
  const [a, b] = legs[leg], k = lengths[leg] ? Math.min(1, d / lengths[leg]) : 1;
  return { x: mix(a.x, b.x, k), z: mix(a.z, b.z, k), leg, a, b, walking: u > 0 && u < 1 && length > .3, span, walked: length * (u * u * (3 - 2 * u)), pace: 4 * u * (1 - u) };
}
// Shoulder, chest, head: ticks after fallUntil.
export const IMPACTS = [0, 6, 12];
// Where his head comes to rest in the death clips, in his body's frame when the finish began (metres: to his left for
// DeathL, his right for DeathR; forward), measured on the baked clips (.local/whole/b3 death_bake.py).
export const DEATH_HEAD = { side: 5.4, front: -2.1 };
// How wide his lying length is from his middle to the head's far side, for the room the fall needs.
const LYING = 2.3;
// The lying statue on the ground in the same frame: a capsule from between the feet to the head, as wide as his
// shoulders with the arms beside him (measured on the baked clips' last pose).
export const DEATH_BODY = { feet: { side: -.4, front: 1.3 }, radius: 2.4 };
/** The nearest distance between the segments a-b and c-d on the ground. */
function segmentGap(a, b, c, d) {
  const along = (p, q, r) => {
    const dx = r.x - q.x, dz = r.z - q.z, l2 = dx * dx + dz * dz || 1, k = clamp(((p.x - q.x) * dx + (p.z - q.z) * dz) / l2, 0, 1);
    return Math.hypot(p.x - q.x - dx * k, p.z - q.z - dz * k);
  };
  const ux = b.x - a.x, uz = b.z - a.z, vx = d.x - c.x, vz = d.z - c.z, den = ux * vz - uz * vx;
  if (Math.abs(den) > 1e-9) {
    const s = ((c.x - a.x) * vz - (c.z - a.z) * vx) / den, t = ((c.x - a.x) * uz - (c.z - a.z) * ux) / den;
    if (s >= 0 && s <= 1 && t >= 0 && t <= 1) return 0;
  }
  return Math.min(along(a, c, d), along(b, c, d), along(c, a, b), along(d, a, b));
}
/** The lying statue of a plan (side 'l' or 'r') on the ground: { a: feet, b: head, r }. */
export function lyingBody(e, side) {
  const sign = side === 'r' ? -1 : 1, at = (x, z) => bodyPoint(e, sign * x, 0, z);
  return { a: at(DEATH_BODY.feet.side, DEATH_BODY.feet.front), b: at(DEATH_HEAD.side, DEATH_HEAD.front), r: DEATH_BODY.radius };
}

/**
 * The finish's plan, fixed as it begins: which side he falls to (the side of the hand he still has, unless the square has
 * no room there or the Keeper would stand in the way), where the Keeper lands from his blow (before him, toward that
 * side, clear of the lying length), where the head will lie and where the Keeper ends beside it.
 */
export function deathPlan(run, e, side = null) {
  const story = run.story.guardian, prefer = story.armLost && story.armSide === 'l' ? -1 : 1;
  const plan = sign => {
    // (metres in his frame as the finish began: x to the side he falls to, z forward; the lying statue spans about
    // -2..6.7 along x and -4.7..3.3 along z, measured on the clips)
    const at = (x, z) => bodyPoint(e, sign * x, 0, z);
    const head = at(DEATH_HEAD.side, DEATH_HEAD.front), middle = at(DEATH_HEAD.side * .5, 0);
    const room = insideSquare(head, LYING) && insideSquare(middle, LYING + 1.5) && insideSquare(at(7.7, -.65), 1) && insideSquare(at(DEATH_BODY.feet.side, DEATH_BODY.feet.front), 1.6);
    const landing = safeKeeper(run, e, at(4.6, 5.6), 2.5);
    // The Keeper's landing clear of the lying statue, and his walk round the crown to beyond the head.
    const clear = Math.abs((landing.x - e.x) * e.fx + (landing.z - e.z) * e.fz) > 4.8;
    // He ends beside the head on the far side from the eye of the end (the face is turned up and to his back's side, the eye
    // stands beyond the crown): round the crown from his landing, never between the eye and the face.
    const via = safeKeeper(run, e, at(8.6, 2), 2.4), keeper = safeKeeper(run, e, at(7.7, -.65), 2.4);
    // The way to the stair stays free: the pupil's from his place by the lamp, and the Keeper's from the head.
    const body = lyingBody(e, sign > 0 ? 'l' : 'r'), mouth = { x: 0, z: STAIR.from + 1.5 };
    const free = segmentGap(body.a, body.b, PUPIL_WAY[0], PUPIL_WAY[1]) > body.r + .8 && segmentGap(body.a, body.b, keeper, mouth) > body.r - .2;
    return { side: sign > 0 ? 'l' : 'r', head, landing, via, keeper, score: (room ? 0 : 2) + (clear ? 0 : 1) + (free ? 0 : 1.5) + (sign === prefer ? 0 : .5) };
  };
  // A side fixed before (as he knelt) stands.
  const [best] = side ? [plan(side === 'l' ? 1 : -1)] : [plan(prefer), plan(-prefer)].sort((a, b) => a.score - b.score);
  delete best.score;
  return best;
}

export function collapse(run, e, events) {
  const story = run.story.guardian, scene = story.collapse;
  if (!scene) return;
  run.pace = e.stateTick >= END.strike && e.stateTick < END.slowUntil ? SLOW_PACE : 1;
  if (e.stateTick === END.strike) {
    if (!story.coreOpen) {
      scene.coreRemoved = { id: 1, ...partAt(e, 'chest'), tick: run.tick, yaw: Math.atan2(e.fx, e.fz), fx: -e.fx, fz: -e.fz };
      story.coreOpen = true;
    }
    events.push(event(e, 'coreStrike'));
  }
  if (e.stateTick === END.gold) events.push(event(e, 'goldCracks'));
  if (e.stateTick === END.look) events.push(event(e, 'lookDown'));
  if (e.stateTick === END.knee) events.push(event(e, 'deathKnee'));
  IMPACTS.forEach((after, i) => { if (e.stateTick === END.fallUntil + after) events.push(event(e, 'deathImpact', { part: ['shoulder', 'chest', 'head'][i] })); });
  if (e.stateTick === END.dust) events.push(event(e, 'dustWave', scene.head ? { x: scene.head.x * .5 + e.x * .5, z: scene.head.z * .5 + e.z * .5 } : {}));
}

// The three great breaks (the cape at shed, a forearm at armLost, a shin at downed) are each an event to watch: one
// finishes (warning, the fall of its pieces, its dust) before the next may start. A phase that comes due within this
// many ticks of the last waits for it.
export const GREAT_GAP = 150;

export function phases(run, e, events) {
  const story = run.story.guardian;
  const parts = story.parts ??= newParts();
  const free = () => run.tick - (story.greatAt ?? -Infinity) >= GREAT_GAP;
  if (!story.limp && parts.shin_l.stage === 'broken' && parts.shin_r.stage === 'broken' && e.state !== 'caught' && e.state !== 'wake' && free()) {
    story.limp = true;
    story.greatAt = run.tick;
    // He drags the leg whose shin broke last.
    story.limpLeg = (parts.shin_l.break?.tick ?? 0) > (parts.shin_r.break?.tick ?? 0) ? 'l' : 'r';
    release(run, e);
    cancelBlocks(run, e, events);
    Object.assign(e, { next: null, request: null, from: null, to: null });
    e.spearAimY = 2;
    pose(e, 'downed', run.tuning.colossus.downed);
    events.push(event(e, 'downed'));
  }
  if (e.state === 'downed' && e.stateTick >= e.stateTicks) {
    // The motion lane reads ordinary speed and tell settings. Change this run's copy.
    const spec = run.tuning.colossus, slow = { ...spec, speed: spec.speed * LIMP_SPEED, rageSpeed: spec.rageSpeed * LIMP_SPEED };
    for (const name of MOVES) {
      const move = spec[name];
      slow[name] = { ...move, ...(move.times ? { times: move.times.map(t => Math.round(t * LIMP_WINDUP)) } : { tell: Math.round(move.tell * LIMP_WINDUP) }) };
    }
    run.tuning = { ...run.tuning, colossus: slow };
    // He pushes up on both fists and stands crooked: hittable, but he neither walks nor strikes yet.
    pose(e, 'rising', RISING);
    events.push(event(e, 'rise', { limp: true, leg: story.limpLeg }));
  }
  if (e.state === 'rising' && e.stateTick >= e.stateTicks) {
    pose(e, 'move', 0);
    e.spearAimY = 5.8;
    e.avoidUntil = run.tick + 12;
  }
  if (!story.shed && e.hp <= e.maxHp * .6 && free()) {
    story.shed = true;
    story.greatAt = run.tick;
    const part = parts.mantle_back;
    if (part.stage !== 'broken') {
      const at = partAt(e, 'mantle_back');
      Object.assign(part, { hp: 0, stage: 'broken', break: { ...at, tick: run.tick, yaw: Math.atan2(e.fx, e.fz), fx: -e.fx, fz: -e.fz } });
      events.push(event(e, 'partBroken', { ...at, part: 'mantle_back', fx: -e.fx, fz: -e.fz }));
    }
    events.push(event(e, 'shed'));
  }
  const brokenShoulder = ['l', 'r'].find(side => parts[`shoulder_${side}`].stage === 'broken');
  // The forearm's break is a moment of its own: once it is due he loses it on his next blow that plants his fists in
  // the floor (a smash, stuck). The forearm stays standing in the cracked floor under the fist; he tears himself back
  // out of the smash with the stump. A smash is his next blow once ARM_WAIT has gone by without one (stalk).
  if (!story.armLost && story.armDue == null && (brokenShoulder || e.hp <= e.maxHp * ARM_DUE)) {
    story.armDue = run.tick;
    story.armSide = brokenShoulder ?? 'l';
  }
  if (!story.armLost && story.armDue != null && e.state === 'stuck' && e.move === 'smash' && e.stateTick >= ARM_PLANT && free()) {
    story.armLost = true;
    story.greatAt = run.tick;
    story.armAt = run.tick;
    story.armSide ??= 'l';
    const side = story.armSide === 'r' ? -1.4 : 1.4;
    story.armPlanted = { ...bodyPoint(e, side, 0, 2.7), yaw: Math.atan2(e.fx, e.fz) };
    // He tears himself back out of the smash sooner than a stuck smash lets him.
    e.stateTicks = Math.min(e.stateTicks, e.stateTick + ARM_TEAR);
    events.push(event(e, 'armLost', { side: story.armSide, planted: story.armPlanted }));
  }
}

// The forearm's moment (phases): it breaks this many ticks into the stuck smash, he tears free this many after, and a
// smash is forced as his next blow once it has been due this long.
export const ARM_PLANT = 6, ARM_TEAR = 42, ARM_WAIT = 360, ARM_DUE = .42;

export function safeKeeper(run, e, preferred, away = e.radius + run.tuning.hero.radius + .05) {
  const start = insideSquare(preferred, run.tuning.hero.radius + .15), radius = run.tuning.hero.radius;
  if (legal(run, start, radius) && distance(start, e) >= away) return start;
  const angle = direction(e, start);
  for (let i = 0; i < 16; i++) {
    const a = angle + i * Math.PI / 8, p = { x: e.x + Math.sin(a) * away, z: e.z + Math.cos(a) * away };
    if (legal(run, p, radius)) return p;
  }
  return { x: 0, z: 0 };
}

/** A short, validated approach for the caught fist; both actors end on firm stone. */
export function catchPath(run, e) {
  const keeper = safeKeeper(run, e, run.hero);
  const gap = e.radius + run.tuning.hero.radius + .45, angle = direction(keeper, e);
  for (let i = 0; i < 16; i++) {
    const a = angle + i * Math.PI / 8, to = { x: keeper.x + Math.sin(a) * gap, z: keeper.z + Math.cos(a) * gap };
    if (!legal(run, to, e.radius)) continue;
    // The approach cannot cross the Keeper's body even if both endpoints are clear.
    const dx = to.x - e.x, dz = to.z - e.z, length = Math.hypot(dx, dz);
    const k = length ? clamp(((keeper.x - e.x) * dx + (keeper.z - e.z) * dz) / length ** 2, 0, 1) : 0;
    if (distance({ x: e.x + dx * k, z: e.z + dz * k }, keeper) < e.radius + run.tuning.hero.radius + .02) continue;
    const steps = Math.max(1, Math.ceil(length / .12));
    const clear = Array.from({ length: steps }, (_, j) => ({ x: mix(e.x, to.x, (j + 1) / steps), z: mix(e.z, to.z, (j + 1) / steps) })).every(p => legal(run, p, e.radius));
    if (!clear) continue;
    const back = insideSquare({ x: to.x + Math.sin(a) * 1.35, z: to.z + Math.cos(a) * 1.35 }, e.radius);
    const retreat = Array.from({ length: 12 }, (_, j) => ({
      x: mix(to.x, back.x, (j + 1) / 12), z: mix(to.z, back.z, (j + 1) / 12)
    })).every(p => legal(run, p, e.radius) && distance(p, keeper) >= e.radius + run.tuning.hero.radius);
    return { keeper, from: point(e), to, back: retreat ? back : to };
  }
  return { keeper: safeKeeper(run, e, { x: e.x + e.fx * gap, z: e.z + e.fz * gap }, gap), from: point(e), to: point(e) };
}

export function caughtTravel(run, e) {
  const scene = run.story.guardian.caught, retreating = e.stateTick >= 108;
  const from = retreating ? scene.to : scene.from, to = retreating ? scene.back ?? scene.to : scene.to;
  const k = retreating ? smoothstep(108, 141, e.stateTick) : smoothstep(0, 55, e.stateTick);
  move(run, e, mix(from.x, to.x, k) - e.x, mix(from.z, to.z, k) - e.z);
  turn(run, e, run.hero);
  face(run.hero, direction(run.hero, e));
}
