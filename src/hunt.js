// The hunt (story.md scene 4, build.md 27): after memory 2, on the way back from the place of the second fire, noon goes
// dark, the King's hand comes out of the eye of the storm and chases Tavi to the circle of light round the Hearth's
// fire. It cannot be hurt. What he breaks behind him holds it up; a roll or a turn on its reach saves him; who stands is
// caught, and runs again at the last point of the way he passed in 1.5 s. The rules only: one record, `run.hunt`, the
// moment of an attempt (never saved); the story controller (src/story.js) keeps `tale.hunt` none, pending, active, done.
//
// Each place of a second fire joins with one entry in HUNT_FROM: where on its way back the hunt begins (a line crossed
// toward the Hearth), its two points to run again from (the start and the place's edge), and the thing the hand takes
// first. A place without an entry begins it when the hero leaves the place, and runs again from where he left it.
import { levelOf } from './levels/index.js';
import { HUNT } from './levels/isle/hearth/village.js';
import { beginHunt, endHunt } from './story.js';
import { harm } from './harm.js';
import { floor } from './levels/ground.js';
import { outside } from './levels/isle/forest/rooms.js';

const at = (x, z, fx, fz) => ({ x, z, fx, fz });
/** The places of a second fire. `line`: crossed along (fx, fz) the hunt begins; `points`: start, the place's edge. */
export const HUNT_FROM = {
  // The forest: from the hall by the riddle's bank, out under the gate, over the field, into the village from the west.
  // The forest (its rooms, src/levels/isle/forest/rooms.js): from the riddle's bank out under the arch, through the
  // hall under its roof, out along the road over the field and into the village from the west. About 150 m of way.
  forest: { line: at(-120, -204, 1, 0), points: [at(-110, -219.5, 1, -.05), at(-74, -214, 1, .15)],
    // The way a runner takes to the circle (the lab's bots): the road of the story, then the Hearth's forest road.
    way: [[-114, -204], [-112, -213], [-122, -222], [-108, -220], [-90, -217], [-72, -214], [-40, -194], [-26, -178.4], [-12, -181], [0, -180]] }};

const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const groundY = (run, x, z, y = 200) => floor(run, x, z, y)?.y ?? levelOf(run).land?.(x, z) ?? null;

/** Whether (x, z, y) is in the circle of light: on the square within its radius, or over it lower than `air` m. */
export function inCircle(run, hero = run.hero) {
  const c = HUNT.circle;
  if (Math.hypot(hero.x - c.x, hero.z - c.z) >= c.r) return false;
  const under = groundY(run, hero.x, hero.z, hero.y + .5);
  return !hero.air || under !== null && hero.y - under < c.air;
}

/** A new attempt: the hand comes down by the hero, from the point `from` (null: where he stands). */
function attempt(run, from, again, events) {
  const { hero } = run, t = run.tuning.hunt;
  if (from) {
    const y = groundY(run, from.x, from.z) ?? hero.y;
    Object.assign(hero, { x: from.x, z: from.z, y, px: from.x, pz: from.z, py: y, top: y, vx: 0, vz: 0, vy: 0, air: 0, cloak: 0,
      fx: from.fx, fz: from.fz, safe: { x: from.x, z: from.z, y, support: floor(run, from.x, from.z, y + .5)?.id ?? 0 },
      state: 'move', stateTick: 0, warp: run.tick });
  }
  const way = toCircle(hero);
  const back = again ? t.rise : 16;
  const hand = { x: hero.x - way.x * back, z: hero.z - way.z * back, h: again ? 1 : 60, vx: 0, vz: 0 };
  const prev = run.hunt;
  run.hunt = {
    phase: again ? 'rise' : 'dark', t: 0, tick: 0, hand, aim: null, passed: prev?.passed ?? -1, snags: prev?.snags ?? [],
    side: prev?.side ?? 1, held: 0, reaches: 0, legCatches: prev?.legCatches ?? {}, tries: (prev?.tries ?? 0) + (again ? 1 : 0), from: run.tale.huntFrom, caught: false, led: null, said: prev?.said ?? false
  };
  for (const s of run.hunt.snags) s.used = false;
  events.push({ type: 'hunt', state: again ? 'again' : 'begin', from: run.hunt.from, x: hero.x, z: hero.z, air: !!hero.air });
  if (hero.air) setPhase(run.hunt, 'beat');
}

/**
 * The side it stalks on: where there is more sky, the open side (ground under it that is no closed wood) of the two
 * places beside him; it changes only while it rises (lift, rise), never in the middle of a stalk.
 */
function chooseSide(run) {
  const h = run.hunt, t = run.tuning.hunt, hero = run.hero, way = toCircle(hero);
  const openAt = side => {
    const a = t.off * side, bx = -way.x, bz = -way.z;
    const x = hero.x + (bx * Math.cos(a) - bz * Math.sin(a)) * t.behind, z = hero.z + (bx * Math.sin(a) + bz * Math.cos(a)) * t.behind;
    const closed = levelOf(run).partAt?.(x, z) === 'forest' && outside(x, z) > 0;
    return groundY(run, x, z) !== null && !closed;
  };
  const here = h.side ?? 1;
  if (!openAt(here) && openAt(-here)) h.side = -here;
  else h.side = here;
}

/** How often he was caught on the leg of the way he is on now (between two points of it). */
const mercy = h => h.legCatches[h.passed] ?? 0;

/** Which way he moves now, or null when he stands. */
function heading(hero) {
  const vx = hero.x - (hero.px ?? hero.x), vz = hero.z - (hero.pz ?? hero.z);
  return Math.hypot(vx, vz) > .02 ? Math.atan2(vz, vx) : null;
}

const toCircle = p => {
  const dx = HUNT.circle.x - p.x, dz = HUNT.circle.z - p.z, d = Math.hypot(dx, dz) || 1;
  return { x: dx / d, z: dz / d };
};
function setPhase(h, phase) { h.phase = phase; h.t = 0; h.chooseSide = phase === 'lift' || phase === 'rise'; }

/** The point of the way he last passed: the place's edge once he left it, else the start (or where he stood). */
function againFrom(run) {
  const entry = HUNT_FROM[run.hunt.from];
  if (!entry) return run.hunt.leftAt ?? null;
  return entry.points[Math.max(0, run.hunt.passed)];
}

/** What he broke behind him this tick: a felled thing lies along its fall, wood in pieces, fire on the ground. */
function noteBroken(run, events) {
  const h = run.hunt;
  for (const e of events) {
    if (e.type === 'fall' && e.x !== undefined) {
      const d = e.dir * Math.PI / 8, len = e.kind === 'tree' ? 9 : 6;
      h.snags.push({ kind: 'heavy', x: e.x + Math.cos(d) * len / 2, z: e.z + Math.sin(d) * len / 2, r: len / 2, used: false, id: e.id });
    } else if (e.type === 'thud' && e.kind === 'load') {
      // A load dropped from its rope lies across the way.
      h.snags.push({ kind: 'heavy', x: e.x, z: e.z, r: 1.6, used: false, id: e.id });
    } else if (e.type === 'break' && e.x !== undefined && e.how !== 'hand' && e.kind !== 'rope') {
      h.snags.push({ kind: 'wood', x: e.x, z: e.z, r: .8, used: false, id: e.id });
    } else if (e.type === 'ignite' && e.x !== undefined) {
      h.snags.push({ kind: 'fire', x: e.x, z: e.z, r: 1.4, used: false, until: run.tick + run.tuning.hunt.fireLasts });
    }
  }
  // Fire burns out: an old cell holds nothing.
  if (h.snags.length > 64) h.snags = h.snags.filter(s => s.kind !== 'fire' || s.until > run.tick).slice(-64);
}

/** A thing that lies between the hand and Tavi and that it now reaches holds it a while, once an attempt. */
function snagged(run, events) {
  const h = run.hunt, t = run.tuning.hunt, hand = h.hand, hero = run.hero;
  if (h.held >= t.snagMost) return false;
  // What lies across its way to him, behind him: near the line from the hand to him (its fingers reach along it), on
  // the hand's side of him, and already passed by him on his way to the circle.
  const ax = hero.x - hand.x, az = hero.z - hand.z, len2 = ax * ax + az * az || 1, way = toCircle(hero);
  for (const s of h.snags) {
    if (s.used || s.kind === 'fire' && s.until <= run.tick) continue;
    const u = Math.max(0, Math.min(1, ((s.x - hand.x) * ax + (s.z - hand.z) * az) / len2));
    if (Math.hypot(s.x - (hand.x + ax * u), s.z - (hand.z + az * u)) > t.snagReach + s.r) continue;
    if ((s.x - hero.x) * way.x + (s.z - hero.z) * way.z > 1) continue;
    s.used = true;
    const ticks = Math.min(t.snag[s.kind], t.snagMost - h.held);
    h.held += ticks;
    h.snagFor = ticks;
    setPhase(h, 'snag');
    events.push({ type: 'snag', kind: s.kind, x: s.x, z: s.z, ticks });
    return true;
  }
  return false;
}

/** The hand moves on: behind and over him, no faster than its speed, turning slowly, never nearer than `near`. */
function stalk(run, hand, t) {
  // Beside him and a little behind: `off` round from straight behind, on its side (more sky there), so in the eye
  // turned toward it (the camera's chase) it stands in the upper corner and the way ahead is free.
  const hero = run.hero, way = toCircle(hero), side = run.hunt?.side ?? 1, a = t.off * side;
  const bx = -way.x, bz = -way.z, ox = bx * Math.cos(a) - bz * Math.sin(a), oz = bx * Math.sin(a) + bz * Math.cos(a);
  const want = { x: hero.x + ox * t.behind, z: hero.z + oz * t.behind };
  const dx = want.x - hand.x, dz = want.z - hand.z, d = Math.hypot(dx, dz);
  const speed = Math.min(t.speed, d / (t.ease ?? 20));
  // Its heading turns at most `turn` a tick toward where it wants to be.
  const head = Math.atan2(hand.vz, hand.vx), wantHead = Math.atan2(dz, dx);
  let turn = wantHead - head;
  while (turn > Math.PI) turn -= Math.PI * 2;
  while (turn < -Math.PI) turn += Math.PI * 2;
  const moving = Math.hypot(hand.vx, hand.vz) > 1e-4;
  const now = moving ? head + Math.max(-t.turn, Math.min(t.turn, turn)) : wantHead;
  hand.vx = Math.cos(now) * speed;
  hand.vz = Math.sin(now) * speed;
  hand.x += hand.vx;
  hand.z += hand.vz;
  hand.h += (t.over - hand.h) * .05;
  keepOff(hero, hand, t.near);
}

function keepOff(hero, hand, near) {
  const d = dist(hero, hand);
  if (d < near) {
    const k = d > 1e-6 ? near / d : 1;
    hand.x = hero.x + (hand.x - hero.x) * k;
    hand.z = hero.z + (hand.z - hero.z) * k + (d > 1e-6 ? 0 : near);
  }
}

/** The tick of the reach's touch: a hero within `catch` of the palm, low enough, is caught (through harm: a roll or the Ward). */
function land(run, events) {
  const h = run.hunt, t = run.tuning.hunt, hero = run.hero, hand = h.hand;
  events.push({ type: 'slam', x: hand.x, z: hand.z });
  const under = groundY(run, hand.x, hand.z, hero.y + .5) ?? hero.y;
  if (dist(hero, hand) >= t.catch || hero.y - under > t.high || run.status !== 'play') return;
  // Fair to the eye: from the first glow to the touch, a roll or a turn of 45 degrees always saves him.
  const now = heading(hero), then = h.glow?.head;
  const turned = now !== null && then !== null && then !== undefined && Math.abs(Math.atan2(Math.sin(now - then), Math.cos(now - then))) >= t.turned;
  if (h.glow?.rolled || turned) { events.push({ type: 'hunt', state: 'missed', x: hand.x, z: hand.z, by: h.glow?.rolled ? 'roll' : 'turn' }); return; }
  const ward = events.length;
  const took = harm(run, hero, { amount: hero.hearts, way: 'blow', source: 'hand', x: hand.x, z: hand.z }, events);
  if (events.slice(ward).some(e => e.type === 'ward')) {
    // The Ward's light burns the hand: it lets go and draws back.
    setPhase(h, 'recoil');
    events.push({ type: 'hunt', state: 'burnt', by: 'ward', x: hand.x, z: hand.z });
    return;
  }
  if (took && hero.hearts <= 0) {
    h.legCatches[h.passed] = (h.legCatches[h.passed] ?? 0) + 1;
    h.caught = true; events.push({ type: 'hunt', state: 'caught', x: hero.x, z: hero.z }); }
}

/** The beat: a hero in the air is struck down and led to firm ground under him, or back to his safe place over the sea. */
function beat(run, events) {
  const h = run.hunt, t = run.tuning.hunt, hero = run.hero;
  if (!h.led) {
    // Down to the ground under him, if it is a place to stand: not the sea, not the forest's closed wood between its
    // rooms (outside() > 0 there); else back to his safe place.
    const below = groundY(run, hero.x, hero.z, hero.y);
    const closed = levelOf(run).partAt?.(hero.x, hero.z) === 'forest' && outside(hero.x, hero.z) > 0;
    const to = below !== null && !closed ? { x: hero.x, z: hero.z, y: below } : { x: hero.safe.x, z: hero.safe.z, y: hero.safe.y };
    h.led = { from: { x: hero.x, z: hero.z, y: hero.y }, to, t: 0 };
    events.push({ type: 'hunt', state: 'beat', x: hero.x, z: hero.z });
  }
  const led = h.led, k = Math.min(1, ++led.t / t.led);
  const x = led.from.x + (led.to.x - led.from.x) * k, z = led.from.z + (led.to.z - led.from.z) * k;
  const y = led.from.y + (led.to.y - led.from.y) * k * k;
  Object.assign(hero, { x, z, y, px: x, pz: z, py: y, top: y, vy: 0, cloak: 0, locked: run.tick + 2 });
  Object.assign(h.hand, { x: x - toCircle(hero).x * t.near, z: z - toCircle(hero).z * t.near, h: 4 });
  if (k >= 1) {
    Object.assign(hero, { air: 0, vx: 0, vz: 0, safe: { ...led.to, support: floor(run, led.to.x, led.to.z, led.to.y + .5)?.id ?? 0 } });
    events.push({ type: 'land', x, z, y, hard: false, height: 0 });
    h.led = null;
    setPhase(h, 'lift');
  }
}

/**
 * The hunt's step, after the foes' blows and before harm is settled (build.md, the step). Begins it at its line in the
 * place of the second fire, runs an attempt, ends it in the circle.
 */
export function huntStep(run, events) {
  const tale = run.tale;
  if (!tale || run.status !== 'play') return;
  const hero = run.hero, entry = HUNT_FROM[tale.huntFrom];
  // Pending: it begins at the line on the way back (leaving the place begins it in the story controller).
  if (tale.hunt === 'pending' && entry && run.part === tale.huntFrom && !run.film &&
      (hero.x - entry.line.x) * entry.line.fx + (hero.z - entry.line.z) * entry.line.fz > 0) beginHunt(run, events);
  // A new hunt has no attempt of an old one.
  if (tale.hunt === 'pending') run.hunt = null;
  if (tale.hunt !== 'active') { if (run.hunt && tale.hunt === 'done' && run.hunt.phase !== 'burn') run.hunt = null; return burn(run); }
  const t = run.tuning.hunt;
  // A reload in it: from its start. A first beginning: where he stands. After a catch: from the last point passed.
  if (!run.hunt || tale.restart) {
    const fromStart = tale.restart && entry;
    if (tale.restart && run.hunt) run.hunt = null;
    attempt(run, fromStart ? entry.points[0] : null, !!tale.restart, events);
    if (fromStart) run.hunt.passed = 0;
  } else if (run.hunt.caught) {
    attempt(run, againFrom(run), true, events);
  }
  const h = run.hunt, hand = h.hand;
  if (h.chooseSide || h.tick === 0) { chooseSide(run); h.chooseSide = false; }
  h.tick++;
  h.t++;
  // The points of the way he passes: the start (or the line), then the place's edge.
  if (entry) entry.points.forEach((p, i) => { if (i > h.passed && (hero.x - p.x) * p.fx + (hero.z - p.z) * p.fz >= 0) h.passed = i; });
  if (!entry && run.part !== h.from && h.leftAt === undefined) h.leftAt = { x: hero.x, z: hero.z, fx: hero.fx ?? 0, fz: hero.fz ?? -1 };
  if (!h.said && h.tick === 60 && !h.tries) { h.said = true; events.push({ type: 'say', line: 'huntWho', always: true }); }
  // The circle first: in it, he is safe, also in the tick of a touch.
  if (inCircle(run)) {
    setPhase(h, 'burn');
    gone(run);
    events.push({ type: 'say', line: 'huntCarry', always: true });
    endHunt(run, events);
    return;
  }
  noteBroken(run, events);
  flee(run, events);
  for (const e of events) {
    // The Dawn's burst near it drives it back.
    if (e.type === 'power' && e.name === 'dawn' && !e.won && dist(hero, hand) < 14 && h.phase !== 'recoil') {
      setPhase(h, 'recoil');
      events.push({ type: 'hunt', state: 'burnt', by: 'dawn', x: hand.x, z: hand.z });
    }
  }
  // In the air too long, anywhere but over the circle: struck down.
  if (hero.air > t.beatAfter && !['beat', 'reach', 'recoil', 'dark'].includes(h.phase) && !hero.locked) setPhase(h, 'beat');
  switch (h.phase) {
    case 'dark':
      if (h.t >= t.descend) {
        // Out of the eye of the storm, down to him: it moves as it stalks, from high and far.
        hand.h += (t.over - hand.h) * .03;
        stalk(run, hand, t);
        // Low enough to touch the ground, what lies broken behind him holds it already.
        if (hand.h < t.over + 6 && snagged(run, events)) break;
      }
      if (h.tick >= t.take) {
        setPhase(h, 'take');
        // Ahead of him and to one side: he sees how big it is, and runs past it.
        const w = toCircle(hero), take = { x: hero.x + w.x * 15 - w.z * 6, z: hero.z + w.z * 15 + w.x * 6 };
        h.taken = take;
        events.push({ type: 'hunt', state: 'take', x: take.x, z: take.z });
      }
      break;
    case 'take':
      if (h.t >= t.takeHold) setPhase(h, 'lift');
      break;
    case 'rise':
      hand.h += (t.over - hand.h) * .1;
      if (h.t >= t.again) setPhase(h, 'stalk');
      break;
    case 'lift':
      // Drawn back to its far place in one move: that is the breath he gets.
      hand.h += (t.over - hand.h) * .12;
      stalk(run, hand, { ...t, speed: t.back, turn: t.backTurn, ease: t.backEase });
      if (!snagged(run, events) && h.t >= t.lift) setPhase(h, 'stalk');
      break;
    case 'stalk':
      stalk(run, hand, t);
      if (snagged(run, events)) break;
      // A quiet mercy, never told: a catch teaches once. Caught once on this leg of the way, its next reach comes a
      // second later, and its reaches on this leg aim where he is; twice, it only follows, opens and tears until he
      // passes the next point.
      if (mercy(h) < 2 && h.t >= t.stalk + (mercy(h) >= 1 && !h.reaches ? 60 : 0) && dist(hero, hand) < t.reachFrom) {
        setPhase(h, 'reach');
        h.glow = { head: heading(hero), rolled: false };
        events.push({ type: 'hunt', state: 'reach', x: hand.x, z: hand.z });
      }
      break;
    case 'snag':
      if (h.t >= h.snagFor) setPhase(h, 'lift');
      break;
    case 'reach':
      // Until the lock it follows; then its palm comes down to the locked spot, there exactly at the touch.
      if (h.t <= t.lock) {
        // Far still: it rises and spreads where it stalks; after the lock it comes the whole way in one move.
        stalk(run, hand, t);
        hand.h += (t.over + 2 - hand.h) * .15;
        // It aims where he is going, half way: who keeps his line is caught, who turns or rolls on it is not.
        if (h.t === t.lock) {
          // The first reach of the first attempt is the lesson: it aims where he is, not where he goes.
          const lesson = !h.tries && !h.reaches || mercy(h) >= 1;
          const vx = hero.x - (hero.px ?? hero.x), vz = hero.z - (hero.pz ?? hero.z), ahead = lesson ? 0 : (t.reach - t.lock) * t.lead;
          h.aim = { x: hero.x + vx * ahead, z: hero.z + vz * ahead };
          h.lockedFrom = { x: hand.x, z: hand.z, h: hand.h };
        }
      } else {
        const k = (h.t - t.lock) / (t.reach - t.lock), o = h.lockedFrom;
        hand.x = o.x + (h.aim.x - o.x) * k;
        hand.z = o.z + (h.aim.z - o.z) * k;
        hand.h = o.h * (1 - k * k);
      }
      // A roll pressed while its fingers glow is a roll out from under it.
      if (hero.state === 'dash' && hero.roll) h.glow.rolled = true;
      if (h.t >= t.reach) { h.reaches = (h.reaches ?? 0) + 1; land(run, events); if (h.phase === 'reach') setPhase(h, 'stuck'); }
      break;
    case 'stuck':
      if (h.t >= t.stuck) setPhase(h, 'lift');
      break;
    case 'recoil':
      hand.h += (t.over + 6 - hand.h) * .05;
      if (h.t >= t.recoil) setPhase(h, 'lift');
      break;
    case 'beat':
      if (!hero.air && !h.led) { setPhase(h, 'lift'); break; }
      beat(run, events);
      break;
  }
}

/**
 * The small foes while it runs: at the dark they stand still and look up; then they run from the hand, past him, and
 * strike nobody. One its touch comes down by is swept up. They are gone at the circle; their groups stand again later
 * by their place's own rule.
 */
function flee(run, events) {
  const h = run.hunt, t = run.tuning.hunt, hand = h.hand, slam = events.find(e => e.type === 'slam');
  for (const e of run.enemies) {
    if (e.guardian || !(e.hp > 0)) continue;
    if (!e.fleeing) { e.fleeing = true; events.push({ type: 'flee', id: e.id }); }
    run.marks = run.marks.filter(m => m.enemyId !== e.id);
    Object.assign(e, { state: 'recover', stateTick: 0, stateTicks: 90 });
    if (slam && Math.hypot(e.x - slam.x, e.z - slam.z) < t.sweep) { e.hp = 0; e.swept = true; events.push({ type: 'swept', id: e.id, x: e.x, z: e.z }); continue; }
    if (h.phase === 'dark' && h.t < t.freeze) continue;
    const dx = e.x - hand.x, dz = e.z - hand.z, d = Math.hypot(dx, dz) || 1, v = t.fleeSpeed;
    const nx = e.x + dx / d * v, nz = e.z + dz / d * v, under = groundY(run, nx, nz, (e.y ?? 0) + .6);
    // Own will stops at an edge for foes (build.md 7): one with no ground ahead stands and cowers.
    if (under !== null && Math.abs(under - (e.y ?? under)) < .6) Object.assign(e, { x: nx, z: nz, y: under, fx: dx / d, fz: dz / d });
  }
}

/** At the circle the fled are gone. */
function gone(run) {
  run.enemies = run.enemies.filter(e => !e.fleeing);
  run.marks = run.marks.filter(m => m.enemyId === undefined || run.enemies.some(e => e.id === m.enemyId));
}

/** After the circle: the fingers burn on its edge and the hand goes up into the eye. */
function burn(run) {
  const h = run.hunt;
  if (!h || h.phase !== 'burn') return;
  if (++h.t >= run.tuning.hunt.burn) run.hunt = null;
}

/** The hunt's own rules for the level (make.js `hunt`): its end is the circle, not the stand-in's first step in the Hearth. */
export const huntRules = { step: huntStep, inCircle };
