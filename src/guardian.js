// The engine all guardians share: the four of the isle, the King and Halden. A guardian is a table, read here:
//   guardian = { name, hp, parts: [{ below, moves, enter }], moves: { id: { tell, hits: [{ at, shape }], near, far, glint, open } } }
// A move may also say `step` (metres the body goes over its first warning, back if negative), `then` (moves it leads
// into), `weight` (how often it is picked) and `recover`. From the second fire lit before the fight a guardian also
// chains its `links` (`{ move: [moves it leads into] }`, of its current part, each with its own wind-up); from the
// third a part's `extra` joins its moves (design.md 23: it links its moves, then has one more). `pace` may shorten
// its violet wind-ups from a count of fires (see `begin`).
// A guardian that is more than a body (Old Antler, whose back is a board) may give `walk(run, e)` (its own way of going
// when no move fits: true if it went), `drive(run, e, move)` (its own going during a move: true if it went),
// `mark(run, e, shape, hit)` (where and how high a hit lands: `{ x, z, y, fx, fz }`, and a line's `length`) and
// `immune(run, e, hit)`. A guardian that does not see (the Listener) gives `target(run, e)`: the point it aims at
// instead of the hero, or null for none (then no move fits and it goes its own way). A move takes its aim when it
// begins (`e.aim`), and all of it goes by that. `opening(run, e, move, cast, events)` may give ticks it stands open
// after a move (a miss, a smashed bell); `e.landed` is the cast of the last of its blows that met the hero.
// `pick(run, e)` may name the move to begin now (null: the engine's own choice).
// A place may give finale(run, e, events) to keep playing the awakening at zero. It returns true when done.
// It picks a move that fits the distance, never the same twice running when another fits; every `tire` moves it stands
// open. Hurt stops at the border of each part; the next part begins with its `enter` (the place's scene). At zero
// it does not die: it wakes. A falling thing is one heavy hit that brings it to its knee. Rules only, plain data in
// `run`: the table lives here by name, the run keeps only the name.
import * as arsenal from './arsenal.js';
import { seeded } from './cards.js';
import { distance, facing, facingToward, position, radians, touches } from './enemies.js';
import { floor, groundOf } from './levels/ground.js';
import { levelOf } from './levels/index.js';
import { blowSpan } from './space.js';
import { harm } from './harm.js';

const GUARDIANS = {};
const PICK_SALT = 0x6a09e667;

/**
 * Makes a guardian known by its name. Defaults: `speed` 2.4 m/s, `radius` 1, `tire` 3 moves before it stands open
 * for `rest` 90 ticks, `shift` 120 ticks between parts, `recover` 24 after a move, `heavy` a fallen thing's share of
 * its health, `stun` how long that holds it on its knee, `vulnerable` how much more it takes while open, `armor` the share
 * of a blow it takes between openings, `leash` how far from where it woke it ever goes, `shrug` how many blows in a
 * row on its guard it takes before it throws the hero back.
 */
export function defineGuardian(spec) {
  GUARDIANS[spec.name] = { speed: 2.4, radius: 1, tire: 3, rest: 90, shift: 120, recover: 24, heavy: .12, stun: 150, vulnerable: 1.5, link: .4, armor: .2, leash: 12, shrug: 3, ...spec };
  return GUARDIANS[spec.name];
}

export const guardianSpec = e => GUARDIANS[e.guard];

/** The health of a guardian grows with Tavi's sword, so a fight is as long whatever order the places come in. */
const healthOf = (run, spec) => spec.hp * (arsenal.taviOn(run) ? run.tuning.tavi.scale[arsenal.stage(run)] : 1);

/** Puts guardian `name` at `point`, asleep or awake. It takes the run's next id like any foe. */
export function addGuardian(run, name, point, events, { awake = true } = {}) {
  const spec = GUARDIANS[name], hp = healthOf(run, spec);
  const e = {
    id: run.nextId++, type: 'guardian', guardian: true, guard: name, ...position(point), px: point.x, pz: point.z,
    y: point.y ?? 0, tall: spec.tall ?? 3, home: position(point), fx: 0, fz: 1, radius: spec.radius, hp, maxHp: hp, part: 0,
    move: null, last: null, moves: 0, picks: 0, moveTick: 0, cast: null, flash: 1000, burn: 0, burnAt: 0, stormAt: 0,
    state: awake ? 'move' : 'sleep', stateTick: 0, stateTicks: 0, impact: null, request: null, countered: false
  };
  run.enemies.push(e);
  // The Dawn is full at the start of a guardian.
  arsenal.fill(run, events);
  events.push({ type: 'guardian', name, id: e.id, ...position(e) });
  return e;
}

/** The health under which the current part ends: hurt stops there until the next part has begun. */
export function borderOf(run, e) {
  const next = guardianSpec(e).parts[e.part + 1];
  return next ? next.below * e.maxHp : 0;
}

/** Where a guardian aims: the hero, or the point its place's `target` gives (null: nothing). */
export const aimOf = (run, e) => { const own = guardianSpec(e).target; return own ? own(run, e) : run.hero; };
const gapTo = (e, aim) => aim ? distance(e, aim) : Infinity;

const set = (e, state, ticks = 0) => Object.assign(e, { state, stateTick: 0, stateTicks: ticks });
const random = (run, e) => seeded(run.seed, PICK_SALT + e.id * 977 + e.picks++)();

/** The moves of the current part that fit the hero's distance; the last one only if nothing else fits. */
export function movesFor(run, e, gap = gapTo(e, aimOf(run, e))) {
  const spec = guardianSpec(e), part = spec.parts[e.part];
  const names = [...part.moves, ...arsenal.stage(run) >= 3 && part.extra ? [part.extra] : []];
  const fit = names.filter(name => gap >= (spec.moves[name].near ?? 0) && gap <= spec.moves[name].far);
  return fit.length > 1 ? fit.filter(name => name !== e.last) : fit;
}

// Only the active hits get swing numbers. The common table is shared between runs.
function hitsOf(run, move) {
  return move.hits.some(hit => hit.fromStage != null)
    ? move.hits.filter(hit => hit.fromStage == null || arsenal.stage(run) >= hit.fromStage)
    : move.hits;
}

/**
 * The ticks from a move's start to each of its hits. `pace` (`{ fires: share }`): from that many fires lit before the
 * fight, violet wind-ups take that share of their ticks, never under .9; a white one keeps its length, since the
 * counter's moment is learnt by hand. A move whose place reads its hits' own ticks (Old Antler's lap and charge) says
 * `paced: false`.
 */
export function hitTicks(run, spec, move, hits = hitsOf(run, move)) {
  const share = Math.max(.9, Object.entries(spec.pace ?? {}).filter(([n]) => arsenal.stage(run) >= Number(n)).reduce((a, [, v]) => Math.min(a, v), 1));
  return hits.map(hit => move.paced !== false && (hit.glint ?? move.glint ?? 'white') === 'violet' ? Math.round(hit.at * share) : hit.at);
}

/** Starts move `name`: its marks are fixed now, each landing on its own `at`. */
function begin(run, e, name, events) {
  const spec = guardianSpec(e), move = spec.moves[name], aim = aimOf(run, e) ?? run.hero;
  e.aim = position(aim);
  Object.assign(e, facingToward(e, aim));
  const cast = run.nextId++;
  Object.assign(e, { move: name, last: name, moveTick: run.tick, cast, countered: false, from: position(e) });
  if (spec.frames) {
    const { total, marks } = spec.frames(run, e, cast);
    set(e, 'tell', total);
    run.marks.push(...marks);
  } else standardMarks(run, e, spec, move, cast);
  events.push({ type: 'tell', id: e.id, enemyType: 'guardian', guard: e.guard, move: name, ...position(e), cast });
}

function standardMarks(run, e, spec, move, cast) {
  const hits = hitsOf(run, move), ats = hitTicks(run, spec, move, hits);
  const total = Math.max(...ats);
  // At least one tick after the last hit: the move ends after it has landed.
  set(e, 'tell', total + Math.max(1, move.recover ?? spec.recover));
  hits.forEach((hit, i) => run.marks.push({ ...markOf(run, e, hit.shape, move, hit), enemyId: e.id, id: run.nextId++, cast,
    ...move.body !== undefined ? { body: move.body, ...(move.release ? { release: run.tick + move.release } : {}) } : {},
    t: 0, total: ats[i], due: run.tick + ats[i], swing: i, glintColor: hit.glint ?? move.glint ?? 'white',
    // A violet blow, the one only a roll or a jump escapes, costs two hearts unless the move says otherwise.
    amount: hit.amount ?? move.amount ?? ((hit.glint ?? move.glint) === 'violet' ? 2 : 1), ...hit.harm ? { harm: hit.harm } : move.harm ? { harm: move.harm } : {} }));
}

/** Where a hit of a move lands: round the body, in front of it, on the hero, or along a line ahead. */
function markOf(run, e, shape, move, hit) {
  const own = guardianSpec(e).mark?.(run, e, shape, hit), face = own ? { fx: own.fx, fz: own.fz } : facing(e), ahead = shape.ahead ?? 0;
  // `on: 'hero'` lands where the move aimed when it began (the hero then, unless the place aims elsewhere).
  const at = own ? { x: own.x, z: own.z } : shape.on === 'hero' ? (e.aim ?? position(run.hero)) : { x: e.x + face.fx * ahead, z: e.z + face.fz * ahead };
  // A low sweep reaches no higher than a jump clears.
  const y = own?.y ?? e.y;
  const heights = shape.low ? { low: y - 1, high: y + run.tuning.jump.low, jump: true } : blowSpan(y);
  const base = { ...at, ...face, r: 0, half: 0, length: 0, width: 0, ...heights };
  if (shape.kind === 'sector') return { ...base, kind: 'sector', r: shape.r, half: radians(shape.arc / 2) };
  if (shape.kind === 'line') return { ...base, kind: 'line', length: own?.length ?? shape.length, width: shape.width };
  return { ...base, kind: 'circle', r: shape.r };
}

/** The guardians' step of the foes phase: they think, walk, begin their moves and come out of their pauses. */
export function moveGuardians(run, events) {
  for (const e of run.enemies) {
    if (!e.guardian) continue;
    Object.assign(e, { px: e.x, pz: e.z });
    e.stateTick++;
    e.flash++;
    const spec = guardianSpec(e);
    if (e.state === 'sleep' || e.state === 'awake') continue;
    if (e.state === 'finale') {
      if (spec.finale(run, e, events)) wake(e, events);
      continue;
    }
    if (e.state === 'shift' && e.stateTick >= e.stateTicks) {
      e.part++;
      events.push({ type: 'guardianPart', name: e.guard, id: e.id, part: e.part, begun: true });
      set(e, 'move');
    }
    if (['open', 'stun', 'recover'].includes(e.state) && e.stateTick >= e.stateTicks) set(e, 'move');
    if (e.state === 'tell') {
      step(run, e, spec);
      if (e.stateTick >= e.stateTicks) after(run, e, spec, events);
      continue;
    }
    if (e.state !== 'move') continue;
    const now = aimOf(run, e), gapNow = gapTo(e, now);
    if (now) Object.assign(e, facingToward(e, now));
    // Just risen (`calm`, a tick set by the place that wakes him): he comes on but begins no blow yet.
    // A place may choose the move itself (`pick`: Mother Tide's first three, in the order that teaches them).
    const own = e.calm > run.tick ? null : spec.pick?.(run, e), fit = e.calm > run.tick ? [] : own ? [own] : movesFor(run, e, gapNow);
    if (fit.length) {
      const weights = fit.map(name => spec.moves[name].weight ?? 1);
      let left = random(run, e) * weights.reduce((a, b) => a + b, 0);
      begin(run, e, fit.find((_, i) => (left -= weights[i]) < 0) ?? fit.at(-1), events);
      continue;
    }
    // Nothing fits: its own way of going, or it closes in, or backs off from a hero too near for every move.
    if (spec.walk?.(run, e)) continue;
    const near = Math.min(...spec.parts[e.part].moves.map(name => spec.moves[name].near ?? 0));
    const way = gapNow < near ? -1 : 1, pace = spec.speed / 60;
    walk(run, e, e.fx * way * pace, e.fz * way * pace);
  }
}

/** A move with a `step` carries the body over its first hit's warning: forward, or back when the step is negative. */
function step(run, e, spec) {
  const move = spec.moves[e.move];
  if (spec.drive?.(run, e, move)) return;
  if (!move.step) return;
  const first = Math.min(...hitsOf(run, move).map(hit => hit.at)), per = move.step / first;
  if (e.stateTick > first) return;
  walk(run, e, e.fx * per, e.fz * per);
}

/** A guardian walks by its own will, so never off an edge. */
function walk(run, e, dx, dz) {
  const point = { x: e.x, z: e.z };
  groundOf(run).slide(point, dx, dz, e.radius, run.gates, run.solids);
  const { hole } = levelOf(run);
  // Its own steps never leave the support at its height: not into a hole, not off a deck.
  const rim = [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]].some(([x, z]) => {
    const at = { x: point.x + x * e.radius, z: point.z + z * e.radius }, under = floor(run, at.x, at.z, e.y);
    return hole(at.x, at.z, run) || !under || under.y < e.y - .5;
  });
  // A guardian keeps to its ground: it never leaves `leash` metres round where it woke.
  const home = e.home ?? point, far = Math.hypot(point.x - home.x, point.z - home.z) > guardianSpec(e).leash;
  if (!rim && (!far || Math.hypot(point.x - home.x, point.z - home.z) < Math.hypot(e.x - home.x, e.z - home.z))) Object.assign(e, point);
}

/**
 * What follows a move: the move it leads into (`then`, the first of them that fits), an opening it leaves, a rest
 * after `tire` moves, the next move at once (from the second fire), or a pause.
 */
function after(run, e, spec, events) {
  const move = spec.moves[e.move], cast = e.cast;
  e.moves++;
  e.cast = null;
  const gap = gapTo(e, aimOf(run, e));
  const tired = e.moves % spec.tire === 0;
  // The promised rest comes first: no move leads past it.
  const part = spec.parts[e.part], own = [...part.moves, ...arsenal.stage(run) >= 3 && part.extra ? [part.extra] : []];
  const links = arsenal.stage(run) >= 2 ? (spec.links?.[e.move] ?? []).filter(name => own.includes(name)) : [];
  const next = !tired && [...move.then ?? [], ...links].find(name => gap >= (spec.moves[name].near ?? 0) && gap <= spec.moves[name].far);
  if (next) {
    begin(run, e, next, events);
    return;
  }
  const opened = spec.opening?.(run, e, move, cast, events) ?? 0;
  if (tired) {
    set(e, 'open', Math.max(spec.rest, opened));
    // An opening won: one of the giant's great moments, the only stops of the world in his fight (arsenal.greatMoment).
    arsenal.greatMoment(run, 6);
    events.push({ type: 'tired', id: e.id, enemyType: 'guardian' });
  } else if (opened) set(e, 'open', opened);
  else if (move.open) set(e, 'open', move.open);
  else if (arsenal.stage(run) >= 2 && random(run, e) < spec.link) set(e, 'move');
  else set(e, 'recover', spec.recover);
}

/** The landings of guardians' marks: each reaches the hero through `meet` (the counter's door). */
export function guardianImpacts(run, meet, events) {
  const { hero, tuning } = run;
  for (const e of run.enemies) {
    if (!e.guardian || !run.marks.some(mark => mark.enemyId === e.id)) continue;
    for (const mark of run.marks) {
      if (mark.enemyId !== e.id || mark.done) continue;
      mark.t = run.tick - mark.due + mark.total;
      if (run.tick !== mark.due) continue;
      mark.done = true;
      events.push({ type: 'strike', id: e.id, enemyType: 'guardian', guard: e.guard, move: e.move, ...position(mark), r: mark.r, cast: mark.cast, ...(mark.follow ? { follow: true } : {}) });
      // A low sweep fills only the heights near the ground: a jump goes over it.
      if (touches(mark, hero, tuning.hero.radius)) {
        e.landed = mark.cast;
        meet(e, mark);
        if (mark.body !== undefined) events.push({ type: 'contactEnd', cast: mark.cast, swing: mark.swing });
        if (mark.body !== undefined) for (const other of run.marks) {
          if (other.cast === mark.cast && other.swing === mark.swing) other.done = true;
        }
      }
      // A counter ends the whole move: its other hits never land.
      if (e.countered) break;
    }
  }
  run.marks = run.marks.filter(mark => !mark.done);
}

/**
 * Hurt to a guardian, from `harm`. A thing that falls on it is one heavy hit, the same whatever it was, and brings it
 * to its knee; Stonebreaker doubles it. Open, it takes more. Hurt stops at the border of the part.
 */
/** Ticks between his brace (the warning) and the earliest shove. */
export const BRACE = 20;

function wake(e, events) {
  set(e, 'awake');
  events.push({ type: 'awake', name: e.guard, id: e.id, ...position(e) });
}

export function hurtGuardian(run, e, hit, events) {
  if (['shift', 'awake', 'sleep', 'finale'].includes(e.state)) return false;
  const spec = guardianSpec(e);
  if (e.guard === 'king' && e.state === 'tell' && e.move === 'smoke') {
    if (hit.move !== 'dawn') return false;
    drop(run, e);
    set(e, 'stun', 120);
    events.push({ type: 'kneel', id: e.id, enemyType: 'guardian' });
  }
  if (spec.immune?.(run, e, hit)) return false;
  let amount = hit.amount;
  if (hit.way === 'fall') {
    amount = spec.heavy * e.maxHp * (hit.by === 'hero' && run.cards.includes('stonebreaker') ? run.tuning.cards.stonebreaker : 1);
  }
  // Stone between its openings: a blow that is not the answer to a move takes only `armor` of its weight, so mashing
  // never wears it down. Open, stunned or under a felled thing it takes all and more.
  const open = ['open', 'stun'].includes(e.state);
  if (open) amount *= spec.vulnerable;
  else if (hit.way !== 'fall' && !hit.finish) amount *= spec.armor;
  // A guardian answers mashing itself: the third blow in a row on its guard, while it is not open, it shrugs off
  // with a shove that throws the hero back and costs a heart. A blow in an opening, or a counter, starts the count anew.
  // Only blows of the chain count: not the Dawn, not a finish; a count older than two seconds is forgotten; a blow
  // that ends the part or wakes it is never shrugged off.
  if (hit.by === 'hero' && hit.way === 'blow' && !hit.finish && hit.move !== 'dawn') {
    const fresh = run.tick - (e.guardedAt ?? -1e9) <= 120;
    e.guarded = open ? 0 : (fresh ? e.guarded ?? 0 : 0) + 1;
    e.guardedAt = run.tick;
    // The blow before the shove is warned: his seams flare and he braces, and no shove comes for BRACE ticks after.
    if (e.guarded === spec.shrug - 1) {
      e.braceAt = run.tick;
      events.push({ type: 'brace', id: e.id, x: e.x, z: e.z, first: !run.story.braced });
      run.story.braced = true;
    }
    const warned = run.tick - (e.braceAt ?? -1e9) >= BRACE;
    if (e.guarded >= spec.shrug && !warned) e.guarded = spec.shrug - 1;
    else if (e.guarded >= spec.shrug && e.hp - amount > borderOf(run, e)) {
      e.guarded = 0;
      e.shrugAt = run.tick;
      events.push({ type: 'shrug', id: e.id, x: e.x, z: e.z });
      // A shove, not a blow: no Ward Stone takes it, it throws him back, and it leaves his guard as it was.
      const { hero } = run, immune = hero.immune, way = facingToward(e, hero), push = run.tuning.harm.heavy.push;
      harm(run, hero, { amount: 1, way: 'shove', source: run.level === 'summit' ? e.guard : 'guardian', id: e.id, x: e.x, z: e.z, forced: true }, events);
      hero.immune = immune;
      groundOf(run).slide(hero, way.fx * push, way.fz * push, run.tuning.hero.radius, run.gates, run.solids);
      hero.shoved = run.tick;
    }
  }
  const border = borderOf(run, e);
  e.hp = Math.max(border, e.hp - amount);
  // A wound flashes him white; a blow his guard takes only chips stone (view: grey chips and a dull clang).
  if (open || hit.way !== 'blow' || hit.finish) e.flash = 0;
  if (hit.way === 'fall' && e.hp > border) {
    drop(run, e);
    set(e, 'stun', spec.stun);
    arsenal.greatMoment(run, 7);
    events.push({ type: 'kneel', id: e.id, enemyType: 'guardian' });
  }
  if (e.hp <= border) {
    drop(run, e);
    e.guarded = 0;
    if (e.part + 1 < spec.parts.length) {
      set(e, 'shift', spec.shift);
      // A border of his bar: a great moment.
      arsenal.greatMoment(run, 8);
      events.push({ type: 'guardianPart', name: e.guard, id: e.id, part: e.part + 1, enter: spec.parts[e.part + 1].enter ?? null });
    } else {
      e.hp = 0;
      if (spec.finale) {
        set(e, 'finale');
        events.push({ type: 'guardianFinale', name: e.guard, id: e.id, ...position(e) });
      } else wake(e, events);
    }
  }
  return amount > 0;
}

/** Takes back every hit of its move still to land after this tick; one landing now still lands. */
function drop(run, e) {
  run.marks = run.marks.filter(mark => mark.enemyId !== e.id || (mark.body === undefined
    ? mark.due === run.tick && !mark.done : mark.release <= run.tick));
  if (e.lift) e.lift = 0;
  e.cast = null;
}

/** Whether the fight with this guardian is over: it has woken. */
export const woken = e => e.guardian && e.state === 'awake';

// The engine's own test guardian of three parts: no place's story, only its moves. It proves the engine in node tests,
// in `npm run fights` and by hand in the yard (`__lab.trial()`); it lives here so that every bundle knows it.
const ring = (at, r) => ({ at, shape: { kind: 'circle', r } });

// Tuned as a first guardian: a practised player (bot `skilled`) wins about half the fights (docs/testing.md).
export const TRIAL = defineGuardian({
  name: 'trial', hp: 420, radius: 1, speed: 2.6, tall: 2.6, tire: 3, rest: 70, shift: 120, recover: 26, armor: .15, vulnerable: 1.3,
  parts: [
    { below: 1, moves: ['fist', 'sweep'] },
    { below: 2 / 3, moves: ['fist', 'sweep', 'hop', 'stones'], enter: 'rise' },
    { below: 1 / 3, moves: ['fist', 'hop', 'stones', 'rush', 'quake'], enter: 'wall', extra: 'sweep' }
  ],
  moves: {
    // White: a counter answers it. Violet: only a roll or a jump gets out.
    fist: { near: 0, far: 3, glint: 'white', open: 40, step: .6, hits: [{ at: 33, shape: { kind: 'sector', r: 3, arc: 100 } }] },
    sweep: { near: 0, far: 3.4, glint: 'violet', hits: [{ at: 40, shape: { kind: 'circle', r: 3.4, low: true } }] },
    // A shove and a leap back: from there it throws stones or rushes.
    hop: { near: 0, far: 3, glint: 'white', step: -5, recover: 6, then: ['rush', 'stones'], hits: [{ at: 25, shape: { kind: 'circle', r: 2.2 } }] },
    stones: { near: 2.5, far: 9, glint: 'white', hits: [44, 61, 77].map(at => ({ at, shape: { kind: 'circle', r: 1.1, on: 'hero' } })) },
    rush: { near: 4, far: 10, glint: 'violet', open: 60, hits: [{ at: 39, shape: { kind: 'line', length: 7, width: .9 } }] },
    quake: { near: 0, far: 5, glint: 'violet', open: 70, hits: [ring(52, 4.6)] }
  }
});
