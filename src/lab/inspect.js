import { inBoxFrame, stops } from '../geometry.js';
import { gaitOf } from '../arsenal.js';
import { blocksHero, body, clearRay, clearsSweep, distance, facingToward, lowBlow, position, rayDisc, touches } from '../enemies.js';
import { dashLength, dashPath, dashProtected } from '../sim.js';
import { STRIDE } from '../geometry.js';
import { groundOf } from '../levels/ground.js';
import { levelOf } from '../levels/index.js';
import { directions, REACTION } from './dodge.js';
import { specOf, warningTimes } from '../shadow.js';
import { guardianSpec, hitTicks } from '../guardian.js';
import { TALL, overlap as spans } from '../space.js';
import { WORLD_HURTS } from '../toys.js';
import * as colossus from '../colossus.js';
import { overlap as heights } from '../space.js';
/** Whether two bodies share some height (each its feet, lift and height; the hero's height the body's own). */
const heightsMeet = (a, b) => a.y === undefined || b.y === undefined || spans({ y: a.y, lift: a.lift, tall: a.tall ?? TALL }, { y: b.y, lift: b.lift, tall: b.tall ?? TALL });

const BUSY = 6 * 60;
// A hurt from a thing of the world must follow its warning by this many ticks at least (spec falls).
const WORLD_WARNING = 30;
// Settle aims within 1e-6 of contact. Leave room for its four passes at a seam.
const EPS = 1e-5;
const PLACE_GRACE = 2;
// Two separation passes can each push a movable enemy by .06 per tick.
const SEPARATION = .12;
// A walker presses into a body that stands still, for its tell, by about one stride; both may then hold still
// for a whole tell. A few centimetres of overlap cannot be seen; more than this can.
const CROWD = .1;
const shape = ['kind', 'x', 'z', 'fx', 'fz', 'r', 'inner', 'half', 'length', 'width', 'travel', 'low', 'forced', 'index', 'total', 'due', 'cast', 'enemyId', 'block', 'flight'];
const changing = ['tick', 'stepTick', 'nextId', 'downTick', 'freeze', 'pace', 'hero', 'enemies', 'marks', 'projectiles', 'pickups', 'solids', 'story', 'stats', 'lastImpact', 'gateTick'];

// On the isle a counter throws a foe open (dizzy) and a blow may throw it over an edge (fall) from any state.
const light = {
  spawn: ['move', 'tell', 'flinch', 'dead', 'fall'], move: ['tell', 'flinch', 'dead', 'fall'], tell: ['strike', 'flinch', 'dead', 'dizzy', 'fall'],
  strike: ['recover', 'flinch', 'dead', 'dizzy', 'fall'], recover: ['move', 'tell', 'flinch', 'dead', 'fall'],
  flinch: ['move', 'tell', 'dead', 'fall'], dizzy: ['move', 'tell', 'flinch', 'dead', 'fall'], fall: ['flinch', 'dead'], dead: []
};
const awake = ['shift', 'awake'];
// The vigil's colossus (colossus.js): its own states, apart from the isle's guardian engine.
const guardian = { wake: ['move', 'tell', 'kneel'], move: ['tell', 'flinch', 'kneel', 'caught', 'stagger'], tell: ['strike', 'flinch', 'kneel', 'caught', 'stagger'],
  strike: ['tired', 'stuck', 'flinch', 'kneel', 'caught', 'stagger'], tired: ['move', 'tell', 'flinch', 'kneel', 'caught', 'stagger'],
  stuck: ['move', 'tell', 'flinch', 'kneel', 'caught', 'stagger'], stagger: ['move', 'tell', 'flinch', 'kneel', 'caught'], caught: ['move', 'kneel'], flinch: ['move', 'tell', 'kneel', 'finish', 'caught', 'stagger'],
  kneel: ['finish'], downed: ['rising', 'kneel', 'caught'], rising: ['move', 'kneel', 'finish'], finish: ['dead'], dead: [] };
for (const name of ['move', 'tell', 'strike', 'tired', 'stuck', 'stagger', 'flinch', 'caught']) guardian[name].push('downed');
const states = {
  blob: { ...light, sleep: ['move', 'tell', 'flinch', 'dead'] },
  raider: light,
  shade: light,
  husk: light,
  blot: { ...light, sleep: ['move', 'tell', 'flinch', 'dead'] },
  slasher: light,
  tusk: light,
  orrin: light,
  soldier: light,
  // The cave's blind (isle-cave): the ringer waits on its roost and flies home to it; the digger waits on its floor,
  // goes under the ground and rises from under it with a blow.
  ringer: { ...light, roost: ['move', 'flinch', 'dead'], move: [...light.move, 'roost'] },
  digger: { ...light, lurk: ['move', 'buried', 'flinch', 'dead'], move: [...light.move, 'buried', 'lurk'], recover: [...light.recover, 'buried'],
    flinch: [...light.flinch, 'buried'], buried: ['move', 'tell', 'flinch', 'dead'] },
  // A thornling rolls at the hero in `move`: a counter meets the roll and throws it open.
  thornling: { ...light, move: [...light.move, 'dizzy'] },
  pretender: light,
  // The shore's (isle-shore): the crab and the Drowned keep the crowd's states (their shield, chain and flip are their
  // own notes, not states).
  crab: light,
  drowned: light,
  tusker: { spawn: ['move', 'tell', 'dead'], move: ['tell', 'dead'], tell: ['strike', 'recover', 'dizzy', 'dead'],
    strike: ['recover', 'dizzy', 'dead'], recover: ['move', 'tell', 'dead'], dizzy: ['move', 'tell', 'dead'], dead: [] },
  warden: { wake: ['move', 'tell', 'dead'], move: ['tell', 'dead'], tell: ['strike', 'dead'],
    strike: ['recover', 'tired', 'dead'], recover: ['move', 'tell', 'dead'], tired: ['move', 'tell', 'dead'], dead: [] },
  colossus: guardian,
  shadow: { wake: ['move', 'tell'], move: ['tell', 'roar', 'kneel'], tell: ['strike', 'recover', 'roar', 'kneel'],
    strike: ['recover', 'tired', 'roar', 'kneel'], recover: ['move', 'tell', 'roar', 'kneel'], tired: ['move', 'tell', 'roar', 'kneel'],
    roar: ['move', 'tell'], kneel: ['move', 'tell', 'dying'], dying: [] },
  // The engine of guardian.js: a part's border or zero may come in any state but a change of part.
  guardian: { sleep: ['move'], move: ['tell', 'stun', ...awake], tell: ['move', 'open', 'recover', 'stun', ...awake],
    open: ['move', 'tell', 'stun', ...awake], recover: ['move', 'tell', 'stun', ...awake], stun: ['move', 'tell', ...awake], shift: ['move', 'tell'], finale: ['awake'], awake: [] }
};

const kingStates = {
  wake: ['move', 'tell', 'catch', 'still', 'flinch'],
  move: ['tell', 'roar', 'kneel', 'catch', 'still', 'still', 'flinch'],
  tell: ['strike', 'recover', 'roar', 'kneel', 'catch', 'still', 'still', 'flinch'],
  strike: ['recover', 'tired', 'roar', 'kneel', 'catch', 'still', 'still', 'flinch'],
  recover: ['move', 'tell', 'roar', 'kneel', 'catch', 'still', 'still', 'flinch'],
  tired: ['move', 'tell', 'roar', 'kneel', 'catch', 'still', 'still', 'flinch'],
  roar: ['move', 'tell', 'still', 'flinch'],
  catch: ['move', 'tell', 'roar', 'kneel', 'flinch', 'still'],     // (still: after the last fire's film, taking 4)
  flinch: ['move', 'tell', 'roar', 'kneel', 'catch', 'still'],
  still: ['move', 'tell', 'roar', 'kneel'],
  // The sacrifice: the King looms over the two of them, whatever he did when the duel ended.
  loom: [],
  kneel: ['dying'], dying: []
};
// The deadline or a failed last chance cuts the current pose and starts the last blow.
const doomFrom = ['wake', 'move', 'tell', 'strike', 'recover', 'tired', 'roar', 'catch', 'flinch', 'kneel'];

function forced(mark, cast) {
  return mark.forced && cast.type === 'shadow' && cast.move === 'last';
}

function jumpHeight(jump, age) {
  return age > 0 && age < jump.air ? 4 * jump.apex * age * (jump.air - age) / jump.air ** 2 : 0;
}

function escape(run, marks, cast) {
  const { hero, tuning, gates, solids, tick } = run;
  const ground = groundOf(run), radius = tuning.hero.radius;
  // Only older blows that beat this reaction window were judged at their own tell.
  if (marks.some(mark => mark.cast === cast && mark.due - tick < REACTION && touches(mark, hero, radius))) return false;
  marks = marks.filter(mark => mark.due - tick >= REACTION);
  if (!marks.length) return true;
  const last = Math.max(...marks.map(mark => mark.due - tick));
  const firstLow = Math.min(...marks.filter(lowBlow).map(mark => mark.due - tick));
  const approaches = [{ dash: 0, jump: 0 }];
  if (tuning.dash.distance > 0) {
    // A dash is a short immunity: try it at several moments, not only the first one it is ready.
    for (let at = Math.max(REACTION, hero.dashCooldown); at <= last; at += 4) approaches.push({ dash: at, jump: 0 });
  }
  if (firstLow < Infinity) approaches.push({ dash: 0, jump: Math.max(REACTION, firstLow - Math.floor(tuning.jump.air / 2)) });
  for (const { dash, jump } of approaches) for (const dir of jump ? [...directions, { x: 0, z: 0 }] : directions) {
    const point = position(hero);
    const roll = { roll: true }, length = dashLength(roll, tuning.dash);
    let ramp = 0, blocked = false, legal = true;
    let y = hero.y, vy = 0, air = false;
    for (let t = REACTION; t <= last; t++) {
      if (t === jump) {
        y = ground.height(point.x, point.z);
        vy = jumpHeight(tuning.jump, 1);
        air = true;
      }
      const dashing = dash && t >= dash && t < dash + length;
      const age = t - dash;
      if (dashing) {
        const stride = dashPath(roll, tuning.dash, age + 1) - dashPath(roll, tuning.dash, age);
        const substeps = Math.ceil(stride / STRIDE);
        ramp = 0;
        if (!blocked) {
          const intended = { x: point.x + dir.x * stride, z: point.z + dir.z * stride };
          let hit = false;
          for (let i = 0; i < substeps; i++) {
            const next = ground.slide(position(point), dir.x * stride / substeps, dir.z * stride / substeps, radius, gates, solids);
            if (ground.hole(next.x, next.z, run)) {
              blocked = true;
              break;
            }
            hit ||= next.hit;
            Object.assign(point, next);
          }
          blocked ||= hit && distance(point, intended) > 1e-7;
        }
      } else {
        const gait = gaitOf(run), speed = gait.speed / 60 * Math.min((ramp++ + .5) / gait.ramp, 1);
        ground.slide(point, dir.x * speed, dir.z * speed, radius, gates, solids);
      }
      const hole = ground.hole(point.x, point.z, run);
      const height = ground.height(point.x, point.z);
      if (air) {
        y += vy;
        vy -= 8 * tuning.jump.apex / tuning.jump.air ** 2;
        if (!hole && y <= height) {
          air = false;
          y = height;
        }
      } else y = height;
      const due = marks.filter(mark => mark.due === tick + t);
      if (hole && (!air || y < height - tuning.fall.depth || due.length) || due.some(mark =>
        (!dashing || !dashProtected(roll, tuning.dash, age) || mark.forced) && touches(mark, point, radius) && !(mark.low && y - height > tuning.jump.low))) {
        legal = false;
        break;
      }
    }
    if (legal) return true;
  }
  return false;
}

function swept(run, mark, enemy, hit) {
  if (!enemy || !touches(mark, hit, run.tuning.hero.radius)) return false;
  const { hero, tuning } = run;
  const speed = tuning.tusker.charge / 60, elapsed = run.tick - mark.due;
  const length = Math.min(speed, mark.travel - elapsed * speed);
  if (length < -EPS) return false;
  const x = hero.px - enemy.px, z = hero.pz - enemy.pz;
  const start = { x: x * mark.fx + z * mark.fz, z: x * mark.fz - z * mark.fx };
  const stride = Math.max(0, length);
  const end = groundOf(run).slide({ x: enemy.px, z: enemy.pz }, mark.fx * stride, mark.fz * stride, enemy.radius, run.gates, run.solids);
  const dx = hit.x - hero.px - (end.x - enemy.px), dz = hit.z - hero.pz - (end.z - enemy.pz);
  const vx = dx * mark.fx + dz * mark.fz, vz = dx * mark.fz - dz * mark.fx;
  const travel = Math.hypot(vx, vz), radius = tuning.hero.radius;
  const fx = travel ? vx / travel : 1, fz = travel ? vz / travel : 0;
  const w = mark.width, nose = enemy.radius;
  for (const x of [0, nose]) for (const z of [-w, w]) {
    if (rayDisc(start.x, start.z, fx, fz, travel, { x, z }, radius) <= travel) return true;
  }
  // Rounded rectangle swept in the hero's relative frame, including its four corner discs.
  for (const [left, right, bottom, top] of [[-radius, nose + radius, -w, w], [0, nose, -w - radius, w + radius]]) {
    let begin = 0, end = 1;
    for (const [p, d, low, high] of [[start.x, vx, left, right], [start.z, vz, bottom, top]]) {
      if (!d) {
        if (p < low || p > high) begin = Infinity;
      } else {
        begin = Math.max(begin, Math.min((low - p) / d, (high - p) / d));
        end = Math.min(end, Math.max((low - p) / d, (high - p) / d));
      }
    }
    if (begin <= end) return true;
  }
  return false;
}

function finite(value) {
  if (typeof value === 'number') return Number.isFinite(value);
  if (Array.isArray(value)) {
    for (const item of value) if (!finite(item)) return false;
  } else if (value && typeof value === 'object') {
    for (const item of Object.values(value)) if (!finite(item)) return false;
  }
  return true;
}

function wallDepth(ground, run, point, radius) {
  let depth = 0;
  for (const list of [ground.colliders, run.solids]) for (const c of list) {
    if (c.gate && run.gates[c.gate] === 'open') continue;
    // A solid with heights stops only what shares them (the isle's platforms): the rules' own test.
    if (!stops(c, point)) continue;
    const [lx, lz] = c.box ? inBoxFrame(c, point.x, point.z) : [point.x - c.x, point.z - c.z], x = Math.abs(lx), z = Math.abs(lz);
    if (c.box) {
      const dx = x - c.hx, dz = z - c.hz;
      if (dx >= radius || dz >= radius) continue;
      depth = Math.max(depth, radius - Math.hypot(Math.max(dx, 0), Math.max(dz, 0)) - Math.min(0, Math.max(dx, dz)));
    } else {
      const limit = radius + c.r;
      if (x < limit && z < limit) depth = Math.max(depth, limit - Math.hypot(x, z));
    }
  }
  return depth;
}

function canReach(run, enemy) {
  const ground = groundOf(run), { hero, tuning } = run, spec = tuning[enemy.type];
  if (enemy.type === 'colossus') return hero.state !== 'fallen' && hero.state !== 'held';
  // A guardian has no tuning of a kind: its engine paces it (Old Antler waits at a station for a hero who fell off).
  if (!spec) return false;
  if (enemy.rooted) return distance(enemy, hero) <= spec.range;
  const range = enemy.type === 'shadow' ? spec.leap.far : spec.attacks ? Math.max(...Object.values(spec.attacks).map(a => a.far)) : spec.range ?? Math.max(spec.slam.reach, spec.sweep.reach, ...spec.stones.distances);
  const gap = distance(enemy, hero);
  const leash = (enemy.type === 'shadow' ? specOf(run) : spec).leash ?? tuning.enemy.leash;
  if (enemy.leashed && distance(enemy.home, hero) > leash + range) return false;
  if (hero.state === 'held' || hero.state === 'fallen' || ground.hole(hero.x, hero.z, run)) return false;
  if (!clearRay(run, enemy, hero, [], tuning.hero.radius)) return false;
  const { fx, fz } = facingToward(enemy, hero);
  for (let d = .5; d < gap - range; d += .5) {
    const x = enemy.x + d * fx, z = enemy.z + d * fz;
    if (ground.walk(x, z) > 0 || ground.hole(x, z, run)) return false;
  }
  return true;
}

export function createInspector(run) {
  const faults = [], seen = {};
  const stones = new Map(), reported = new Set(), casts = new Map(), hurtCasts = new Map(), busy = new Map(), breaches = new Map();
  let tick = run.tick, status = run.status, lastFirst = -Infinity, lastSwing = null;
  let hitsTaken = run.stats.hitsTaken, hearts = run.hero.hearts;
  let statesBefore = new Map(run.enemies.map(e => [e.id, e.state]));
  const count = name => { seen[name] = (seen[name] ?? 0) + 1; };
  const fault = (rule, enemy, text, key = text) => {
    const id = `${rule}:${enemy ?? ''}:${key}`;
    if (reported.has(id)) return;
    reported.add(id);
    faults.push({ rule, tick: run.tick, enemy: enemy ?? null, text });
  };
  if (!Number.isFinite(run.seed) || !finite(run.tuning)) fault('place', null, 'Non-finite number in run setup');

  function capture(id, enemy, type, move, told, marks, already = false) {
    const cast = { enemy, type, move, marks: marks.map(mark => ({ ...mark, ...(mark.from ? { from: { ...mark.from } } : {}), ...(mark.to ? { to: { ...mark.to } } : {}) })), struck: new Set(), stones: new Set() };
    if (already) for (const mark of marks) if (mark.due <= told || mark.due <= run.tick) {
      cast.struck.add(mark.id);
      if (mark.index !== undefined) cast.stones.add(mark.id);
    }
    casts.set(id, cast);
    return cast;
  }

  for (const mark of run.marks) if (!casts.has(mark.cast)) {
    const e = run.enemies.find(e => e.id === mark.enemyId);
    capture(mark.cast, mark.enemyId, e?.type, e?.move ?? e?.type, mark.due - mark.total, run.marks.filter(m => m.cast === mark.cast), true);
  }

  // The lab can attach to a JSON run in the middle of a stone's flight.
  for (const p of run.projectiles.filter(p => p.kind === 'block')) {
    const mark = run.marks.find(m => m.id === p.markId) ?? { id: p.markId, due: p.born + p.flight };
    stones.set(p.id, { mark, born: p.born, from: { ...p.from }, to: { ...p.to }, flight: p.flight,
      owner: p.enemyId, ...(p.returning ? { outcome: 'blockReturn' } : {}) });
  }

  function warnings(events, cleared, cancelled) {
    const now = run.tick, owners = new Map();
    for (const event of events) if (event.type === 'tell') {
      const marks = run.marks.filter(mark => mark.cast === event.cast);
      if (!marks.length && (cleared || cancelled.has(event.id))) continue;
      const cast = capture(event.cast, event.id, event.enemyType, event.move, now, marks);
      const spec = event.enemyType === 'shadow' ? specOf(run) : run.tuning[event.enemyType], move = spec?.attacks?.[event.move] ?? spec?.[event.move] ?? spec;
      const enemy = run.enemies.find(e => e.id === event.id);
      const totals = enemy?.guard === 'halden' ? guardianSpec(enemy).frames({ ...run }, { ...enemy }, event.cast).marks.map(m => m.total)
        : enemy?.guardian ? hitTicks(run, guardianSpec(enemy), guardianSpec(enemy).moves[event.move])
        : event.enemyType === 'colossus' && enemy ? colossus.warningTimes(run, enemy, event.move, event.guardianPhase)
        : event.enemyType === 'shadow' && spec[event.move] ? warningTimes(spec, event.move, enemy?.phase)
        : move?.times ?? [move?.tell];
      if (!Number.isSafeInteger(event.cast) || marks.length !== totals.length || marks.some((mark, i) =>
        mark.due !== now + mark.total || mark.total < 1 || mark.total !== totals[i] || mark.enemyId !== event.id)) {
        fault('warning', event.id, 'Tell lacks a full warning for each mark');
      }
      const live = run.marks.filter(mark => !mark.done && !forced(mark, casts.get(mark.cast) ?? {}));
      if (marks.some(mark => !forced(mark, cast)) && live.some(mark => touches(mark, run.hero, run.tuning.hero.radius)) &&
        run.status === 'play' && run.hero.state === 'move' && !run.hero.air && !(event.enemyType === 'colossus' && enemy
          ? colossus.escape({ ...run, marks: live.filter(m => m.cast !== event.cast) }, enemy, marks, enemy.to) : escape(run, live, event.cast))) {
        fault('escape', event.id, `No exit after ${REACTION} ticks for ${event.move}`);
      }
    }
    for (const mark of run.marks) {
      if (!mark.done) owners.set(mark.enemyId, run.enemies.find(e => e.id === mark.enemyId)?.type);
      const cast = casts.get(mark.cast), old = cast?.marks.find(m => m.id === mark.id);
      if (!old) fault('warning', mark.enemyId, 'Mark has no tell');
      else if (shape.some(key => old[key] !== mark[key] && !(forced(old, cast) && (key === 'x' || key === 'z')))) {
        fault('mark', mark.enemyId, `Shape changed during ${cast.move}`);
      }
    }
    for (const enemy of run.enemies) if (enemy.impact !== null) owners.set(enemy.id, enemy.type);
    if (owners.size > 2) fault('turns', null, `${owners.size} enemies reserved blows`);
    if (owners.size > 1 && [...owners.values()].includes('tusker')) fault('turns', null, 'Tusker reserved a blow with another enemy');

    // The world's things warn by their own events (src/toys.js): each hurt from one follows its `peril`, which names
    // that very hazard and when it first showed itself.
    const perils = events.filter(event => event.type === 'peril');
    for (const event of events) {
      if (['blockBreak', 'blockReturn'].includes(event.type)) {
        for (const cast of casts.values()) if (cast.marks.some(m => m.id === event.markId)) cast.struck.add(event.markId);
        if (!event.cancelled) count(`colossus:${event.type}`);
      }
      if (['blockLand', 'stagger', 'stride', 'shed', 'armLost', 'caught'].includes(event.type) && event.enemyType === 'colossus') count(`colossus:${event.type}`);
      if (event.type === 'contactEnd') {
        const cast = casts.get(event.cast);
        if (cast) for (const m of cast.marks) if (m.swing === event.swing && m.due > now) cast.struck.add(m.id);
      }
      if (!['strike', 'stone', 'hurt', 'ward', 'crash'].includes(event.type)) continue;
      if (event.type === 'hurt' && Object.hasOwn(WORLD_HURTS, event.by)) {
        const peril = perils.find(p => p.source === event.by);
        if (!peril || peril.since === null || now - peril.since < (run.tuning.toys?.warning ?? WORLD_WARNING)) fault('warning', event.by, `${event.by} hurt without its warning`);
        continue;
      }
      // A fall or the sea hurts without a blow: it has no tell.
      if (event.type === 'hurt' && event.way && event.way !== 'blow') continue;
      // A blow the Ward Stone takes is still a blow: it must land where and when its cast said.
      const blow = event.type === 'hurt' || event.type === 'ward';
      const cast = casts.get(event.cast);
      const named = run.level === 'summit' && cast?.type === 'guardian' ? run.enemies.find(e => e.id === cast.enemy)?.guard : null;
      const key = named ? event.cast + '/' + cast.marks.find(m => m.due === now)?.swing : event.cast;
      if (blow && hurtCasts.has(key)) {
        fault('hit', hurtCasts.get(key), 'Second hurt from one cast');
      }
      if (!cast || (event.id !== undefined && event.id !== cast.enemy) || (event.by && event.by !== (named ?? cast.type)) ||
        (event.enemyType && event.enemyType !== cast.type) || (event.move && event.move !== cast.move)) {
        fault('warning', event.id ?? event.by, `${event.type} has no matching tell`);
        continue;
      }
      const due = cast.marks.find(mark => mark.due === now && (event.type !== 'stone' || mark.index === event.index));
      if (event.type === 'crash') {
        const mark = cast.marks[0];
        const enemy = run.enemies.find(e => e.id === cast.enemy), spec = run.tuning.tusker;
        if (event.id !== cast.enemy || cast.type !== 'tusker' || mark?.kind !== 'line' || cast.crashed ||
          now !== mark.due + Math.max(1, Math.ceil((mark.travel - 1e-8) / (spec.charge / 60))) - 1 ||
          !(enemy?.chargeTravel >= mark.travel - 1e-8 && mark.travel < spec.reach - 1e-8)) {
          fault('warning', cast.enemy, 'Extra or mistimed crash for a tusker charge');
        } else cast.crashed = true;
        continue;
      }
      if (blow) {
        const charge = cast.marks[0]?.travel !== undefined, mark = charge ? cast.marks[0] : due;
        const end = charge ? mark.due + Math.max(1, Math.ceil(mark.travel / (run.tuning.tusker.charge / 60))) - 1 : now;
        if (!mark || now < mark.due || now > end || !cast.struck.has(mark.id)) {
          fault('warning', cast.enemy, 'Hurt outside the warned impact');
          continue;
        }
        hurtCasts.set(key, cast.enemy);
        // On the isle the sweep has its own heights (clearsSweep); elsewhere a jump clears it by the jump's low height
        // over the ground under the blow, as the vigil measured it.
        const cleared = levelOf(run).isle ? clearsSweep(run, mark, { ...run.hero, y: run.hero.y - EPS })
          : run.hero.y - groundOf(run).height(event.x, event.z) > run.tuning.jump.low + EPS;
        if (lowBlow(mark) && run.hero.air && cleared) {
          fault('hit', cast.enemy, 'Low mark hit above jump clearance');
        }
        const enemy = run.enemies.find(e => e.id === cast.enemy);
        if (!forced(mark, cast) && !(charge ? swept(run, mark, enemy, event) : touches(mark, event, run.tuning.hero.radius))) {
          fault('hit', cast.enemy, `Hurt outside ${charge ? 'swept charge' : 'mark'}`);
        }
        continue;
      }
      const impacts = event.type === 'stone' ? cast.stones : cast.struck;
      if (!due || impacts.has(due.id)) {
        fault('warning', cast.enemy, `Extra or mistimed ${event.type} for ${cast.move}`);
        continue;
      }
      if (!forced(due, cast) && (event.x !== due.x || event.z !== due.z || event.type === 'strike' && event.r !== due.r)) {
        fault('mark', cast.enemy, `Impact moved away from the ${cast.move} mark`);
      }
      if (event.type === 'strike' && !cast.struck.size) {
        if (now - lastFirst < run.tuning.enemy.gap) fault('turns', cast.enemy, 'First impacts were too close together');
        lastFirst = now;
        count(`${cast.type}:${cast.move}`);
      }
      // The crowd's swings: every one of them keeps the gap from another shade's, not only the first of a blow.
      if (event.type === 'strike' && run.tuning[cast.type]?.crowd) {
        if (lastSwing && lastSwing.enemy !== cast.enemy && now - lastSwing.tick < run.tuning.enemy.gap) {
          fault('turns', cast.enemy, 'Swings of two shades too close together');
        }
        lastSwing = { tick: now, enemy: cast.enemy };
      }
      impacts.add(due.id);
    }

    for (const [id, cast] of casts) {
      const pending = cast.marks.filter(mark => !cast.struck.has(mark.id) || (mark.index !== undefined && !cast.stones.has(mark.id)));
      const ended = cleared || cancelled.has(cast.enemy);
      if (!ended && pending.some(mark => now >= mark.due || !run.marks.some(live => live.id === mark.id))) {
        fault('warning', cast.enemy, `Missing impact for ${cast.move}`);
      }
      // Hit-stop and down can keep spent marks until the next game tick or retry.
      if (!run.marks.some(mark => mark.cast === id) && (ended || !pending.length)) casts.delete(id);
    }
  }

  function blockFlight(events) {
    for (const event of events) {
      if (event.type === 'block') {
        const cast = [...casts.values()].find(c => c.marks.some(m => m.id === event.markId));
        const mark = cast?.marks.find(m => m.id === event.markId);
        if (!mark?.block || run.tick !== mark.due - mark.flight || stones.has(event.blockId)) {
          fault('warning', event.id, 'Block launched without its fixed warning');
          continue;
        }
        stones.set(event.blockId, { mark, born: run.tick, from: mark.from, to: { x: mark.x, y: mark.y + .8, z: mark.z }, flight: mark.flight, owner: event.id });
      } else if (['blockBreak', 'blockReturn', 'blockLand'].includes(event.type)) {
        const stone = stones.get(event.blockId);
        if (!stone || stone.outcome || stone.mark.id !== event.markId) {
          fault('warning', event.id, 'Missing or repeated block outcome');
          continue;
        }
        const answer = event.type === 'blockBreak' && !event.cancelled ? 'spearBlock' : event.type === 'blockReturn' ? 'crack' : null;
        if (answer && !events.some(e => e.type === answer && e.blockId === event.blockId)) {
          fault('hit', event.id, `${event.type} without its ${answer} contact`);
        }
        stone.outcome = event.type;
        if (event.type === 'blockLand' && run.tick !== stone.mark.due) fault('warning', event.id, 'Block landed at the wrong tick');
        if (event.type === 'blockReturn') Object.assign(stone, { from: { x: event.x, y: event.y, z: event.z }, to: event.to, born: run.tick, flight: event.flight });
      } else if (event.type === 'stagger' && event.blockId) {
        const stone = stones.get(event.blockId);
        if (!stone || stone.outcome !== 'blockReturn' || stone.staggered || run.tick !== stone.born + stone.flight) fault('warning', event.id, 'Missing or repeated returned-block stagger');
        else stone.staggered = true;
      }
    }
    for (const p of run.projectiles.filter(p => p.kind === 'block')) {
      const stone = stones.get(p.id);
      if (!stone) continue;    // a lab may start during a flight
      const expected = colossus.blockPoint(stone.from, stone.to, Math.min(1, (run.tick - stone.born) / stone.flight), p.returning ? 0 : p.r);
      if (Math.hypot(p.x - expected.x, p.y - expected.y, p.z - expected.z) > EPS) fault('mark', stone.owner, 'Block left its fixed arc');
    }
    for (const [id, stone] of stones) {
      if (run.projectiles.some(p => p.id === id)) continue;
      if (!stone.outcome) fault('warning', stone.owner, 'Block disappeared without an outcome');
      stones.delete(id);
    }
  }

  function positions(ground) {
    const { hero, enemies, tuning } = run;
    const bodies = enemies.filter(body);
    const heroSolid = !['held', 'fallen'].includes(hero.state);
    const persistent = (key, depth, limit, id, message, grace) => {
      if (depth <= EPS) return breaches.delete(key);
      const age = (breaches.get(key) ?? 0) + 1;
      breaches.set(key, age);
      if (depth > limit || age > grace) fault('place', id, message);
    };
    function check(point, radius, id, grace) {
      persistent(`${id}:wall`, wallDepth(ground, run, point, radius), STRIDE, id, 'Body in a wall', grace);
      if (!point.rooted) persistent(`${id}:edge`, ground.walk(point.x, point.z) + radius, STRIDE, id, 'Body outside walk', grace);
      if (point.leashed) {
        const leash = (point.type === 'shadow' ? specOf(run) : tuning[point.type]).leash ?? tuning.enemy.leash;
        persistent(`${id}:leash`, distance(point, point.home) - leash, STRIDE, id, 'Enemy beyond leash', PLACE_GRACE);
      }
    }
    if (hero.state !== 'held') check(hero, tuning.hero.radius, 'hero', hero.state === 'dash' ? dashLength(hero, tuning.dash) + PLACE_GRACE : PLACE_GRACE);
    for (let i = 0; i < bodies.length; i++) {
      const e = bodies[i];
      if (e.type === 'colossus' && !e.rooted && !colossus.inArena(e, e.radius)) fault('place', e.id, 'Guardian outside square');
      check(e, e.radius, e.id, PLACE_GRACE);
      // On the isle a foe thrown over an edge falls by the rules; elsewhere a hole is a fault, also under the King's front.
      if (ground.hole(e.x, e.z, run) && !(ground.isle && e.vy) || e.type === 'shadow' && !ground.isle && ground.hole(e.x, e.z + e.radius, run)) fault('place', e.id, 'Enemy in a hole');
      for (let j = i + 1; j < bodies.length; j++) {
        // Height is real (build.md 4): a ringer flying over another body is not in it (space.js overlap, with lift).
        const other = bodies[j], overlap = heightsMeet(e, other) ? e.radius + other.radius - distance(e, other) : 0;
        const grace = Math.ceil((e.radius + other.radius) / SEPARATION) + PLACE_GRACE;
        persistent(`${e.id}:${other.id}`, overlap - CROWD, Infinity, e.id, `Overlaps enemy ${other.id}`, grace);
      }
      // A dash and the Keeper's lunge go through bodies; the lunge comes out clear of them.
      const passing = hero.state === 'dash' || hero.state === 'strike' && (hero.move?.motion === 'lunge' && hero.strikePhase === 'active' || hero.carry);
      // Height is real, as in separateHero: a hero riding above a body (Old Antler's back) does not overlap it.
      if (e.guard === 'halden' && e.passHero && (e.state !== 'tell' || e.stateTick >= e.stateTicks - 1)) {
        fault('place', e.id, 'Halden did not separate after the swing');
      }
      const overlap = heroSolid && blocksHero(e) && !passing && heightsMeet(e, hero) ? e.radius + tuning.hero.radius - distance(e, hero) : 0;
      persistent(`hero:${e.id}`, overlap, Infinity, e.id, 'Overlaps hero', PLACE_GRACE);
    }
  }

  function look(events = []) {
    const damage = run.stats.hitsTaken - hitsTaken;
    if (damage > 0 && damage > events.filter(event => event.type === 'hurt').length) {
      fault('hit', null, 'damage without a hurt event');
    }
    hitsTaken = run.stats.hitsTaken;
    // A heart may go only by a hurt, or by a fall where the level says so (event `back`).
    const lost = hearts - run.hero.hearts, paid = events.filter(e => e.type === 'hurt' || e.type === 'back').reduce((sum, e) => sum + (e.amount ?? 1), 0);
    if (lost > 0 && lost > paid && run.status !== 'down' && !events.some(e => e.type === 'retry')) {
      fault('hit', null, 'a heart lost without a hurt or a fall');
    }
    hearts = run.hero.hearts;
    if (run.tick === tick && !events.length) return;
    tick = run.tick;
    const cleared = status === 'down' || run.status === 'down' ||
      events.some(e => e.type === 'retry' || e.type === 'part' || e.type === 'step' && !run.marks.length);
    status = run.status;
    if (run.marks.length || casts.size || stones.size || events.length || run.enemies.length > 2) {
      // A counter ends the whole attack; a guardian's change of part or waking takes back what was still to land;
      // the vigil's downed, catch, caught, stagger, still, finish, doom and spare do the same for the King and the colossus.
      // `withdraw`: a place takes a foe back whole (Mother Tide sinks when he leaves her trench).
      const ends = ['kill', 'flinch', 'roar', 'kneel', 'counter', 'guardianPart', 'guardianFinale', 'awake', 'foeFall', 'withdraw',
        ...(run.level === 'vigil' ? ['downed', 'catch', 'caught', 'stagger', 'still', 'finish', 'doom', 'spare'] : [])];
      const cancelled = new Set(events.filter(e => ends.includes(e.type)).map(e => e.id));
      blockFlight(events);
      warnings(events, cleared, cancelled);
    }
    if (cleared) lastFirst = -Infinity;
    for (const key of changing) {
      if (!finite(run[key])) fault('place', null, `Non-finite number in ${key}`);
    }
    positions(groundOf(run));
    const after = new Map();
    for (const e of run.enemies) {
      // A pose forced on him starts his two seconds again: his smash stuck in the stones, and a flinch (the Dawn's light
      // throws him off his feet even while he is stuck, and stuck and flinch together outlast two seconds).
      if (e.type === 'colossus' && events.some(event => ['stride', 'tired', 'stuck', 'flinch'].includes(event.type) && event.id === e.id)) busy.delete(e.id);
      // A guardian in the middle of his steps is busy: a turn, or a walk he chose (to the square's middle, too). A slow
      // limping start lands its first foot only in the loop.
      if (e.type === 'colossus' && e.gait?.clip && e.gait.at >= run.tick - 1) busy.delete(e.id);
      const past = statesBefore.get(e.id);
      const king = e.type === 'shadow' && run.level === 'vigil';
      const allowed = king ? kingStates : states[e.type];
      const doom = king && e.state === 'move' && doomFrom.includes(past) && events.some(event => event.id === e.id && event.type === 'doom');
      const risesAfterDuel = king && run.stepName === 'fall' && past === 'kneel' && e.state === 'still';
      const looms = king && run.stepName === 'fall' && e.state === 'loom';
      const finale = e.state === 'finale' && guardianSpec(e)?.finale &&
        (past === 'finale' || events.some(x => x.type === 'guardianFinale' && x.id === e.id));
      const inSun = e.guard === 'listener' && e.state === 'open' && run.story.vault?.face === tick;
      after.set(e.id, e.state);
      if (!allowed || !Object.hasOwn(allowed, e.state) || (e.state === 'finale' ? !finale :
          past && past !== e.state && !allowed[past]?.includes(e.state) && !doom && !risesAfterDuel && !looms && !inSun)) {
        fault('states', e.id, `${e.type} switched from ${past ?? 'entry'} to ${e.state}`);
      }
      if (past !== e.state) count(`${e.type}:${past ?? 'entry'}>${e.state}`);
      // The cave's blind (isle-cave) wait, search and go home when they hear nothing of him: no way to him to make.
      const blind = e.ears !== undefined && !(e.ears.at && e.ears.by === 'hero') || ['roost', 'lurk', 'buried'].includes(e.state);
      if (blind || ['dead', 'sleep', 'wake', 'spawn', 'tell', 'strike', 'kneel', 'downed', 'rising', 'dying', 'awake', 'shift', 'fall', 'finish', 'catch', 'caught', 'still', 'loom', 'stagger'].includes(e.state) || status !== 'play' ||
        e.pretends) {  // a pretender stands still as a tree while it is seen: that is its trick, not a stall
        busy.delete(e.id);
        continue;
      }
      let since = busy.get(e.id);
      if (!since) {
        since = { tick, progress: 0 };
        busy.set(e.id, since);
      }
      // A shade of the crowd that keeps its ring round the hero is busy too, as long as it gets somewhere: a shade that
      // only shakes on one spot is not.
      if (e.circling) {
        since.from ??= { x: e.x, z: e.z };
        if (distance(since.from, e) > 4 * SEPARATION) since.progress = Infinity;
      } else if (e.x !== e.px || e.z !== e.pz) since.progress += distance({ x: e.px, z: e.pz }, run.hero) - distance(e, run.hero);
      if (since.progress > SEPARATION) Object.assign(since, { tick, progress: 0, from: null });
      else if (tick - since.tick >= (e.type === 'colossus' ? 120 : BUSY)) {
        if (canReach(run, e)) fault('busy', e.id, `${e.type} made no progress for ${e.type === 'colossus' ? 2 : 6} seconds`);
        Object.assign(since, { tick, progress: 0, from: null });
      }
    }
    for (const id of statesBefore.keys()) if (!after.has(id)) busy.delete(id);
    statesBefore = after;
    for (const event of events) if (event.type === 'crash' || event.type === 'tired') count(event.type === 'crash' ? 'tusker:crash' : `${run.enemies.find(e => e.id === event.id)?.type}:tired`);
  }

  return { look, faults, seen };
}
