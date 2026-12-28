// The Listener (isle-cave, plan §6): the cave's guardian, blind, nine metres of slate and glass ears. She hears and
// nothing else: her aim is the freshest noise of her hall (noise.js), never the hero himself (guardian.js `target`).
// With nothing heard she walks her two gold rings round the hall, clockwise, past the quiet pockets between the
// columns; heard, she goes for the point: a snap of her head near, a low sweep, a charge from afar along her body's
// path. Struck in the side, a bell crystal on a column calls her there: she smashes it and stands with her back
// turned, open. A move that finds no one where she heard him leaves her listening, and open a moment if he went away.
// When she rises, three sound fronts fan out from the noise's bearing. The vault answers her charge.
// Rules only: her table here, her place's sense in the hooks; numbers in LISTENER.
import { distance, facingToward, position } from '../../../enemies.js';
import { breakThing, whole } from '../../../toys.js';
import { HALL } from './land.js';
import { listen } from './noise.js';
import { BELLS } from './toys.js';
import { finale, lastColumn } from './vault.js';

/** The hall's rings and columns: two gold rings she walks, six columns between them with a bell crystal each. */
export const RINGS = [12, 7];
export const COLUMNS = BELLS.map(b => ({ x: b.column.x, z: b.column.z, r: b.column.r, name: `column-${b.id}` }));

const at = (tick, shape) => ({ at: tick, shape });
/**
 * Her table. hp: tuned so a careful player's first part lasts about a minute. tall: to the tips of her raised ears (the
 * eye takes her for a great foe, src/camera.js GREAT, and duels with her). Her walk 2 m/s; she keeps to her hall
 * (leash 13). A snap is white (the counter answers it); the sweep and the charge are violet.
 */
export const LISTENER = {
  name: 'listener', hp: 2400, keeps: 1, radius: 1.2, speed: 2, tall: 6, tire: 3, rest: 120, shift: 150, recover: 24,
  armor: .2, vulnerable: 1.5, leash: 13.5, shrug: 3, heavy: .12, stun: 150,
  /** Her walk on a ring and her hurry to a sound behind a column, m/s; how long she listens where she struck; open after a miss, at a smashed bell. */
  walk: 2, hurry: 4.5, listen: 120, forget: 600, doubt: 360, sameSpot: 2, missed: 110, bell: 120, missedFrom: 3, bellNear: 3.5,
  /** The charge: her run from the end of the scrape to the hit, and how far it goes at most. */
  charge: { run: 32, far: 18 },
  parts: [
    { below: 1, moves: ['snap', 'sweep', 'charge'] },
    { below: 2 / 3, moves: ['snap', 'sweep', 'charge', 'beam'], enter: 'anger' },
    { below: 1 / 3, moves: ['snap', 'sweep', 'charge', 'beam', 'shards'], enter: 'vault' }
  ],
  moves: {
    snap: { near: 0, far: 4.5, glint: 'white', amount: 1, hits: [at(34, { kind: 'sector', r: 4, arc: 90, ahead: .8 })] },
    sweep: { near: 0, far: 6, glint: 'violet', amount: 1, hits: [at(40, { kind: 'sector', r: 6, arc: 200, low: true })] },
    // Width in touches() is half the width of the whole front.
    beam: { near: 0, far: 20, glint: 'violet', amount: 1, hits: [-40, 0, 40].map((angle, i) =>
      at(44 + i * 14, { kind: 'line', on: 'beam', angle, length: 18, width: .6 })) },
    shards: { near: 0, far: 12, glint: 'violet', amount: 1, hits: [[0, 0], [-2.5, 0], [2.5, 0], [0, -2.5]].map(([side, along], i) =>
      at(50 + i * 12, { kind: 'circle', on: 'shards', side, along, r: 1.3 })) },
    // A line as wide as her body, as long as her run to the point heard (`mark` cuts it at the first column or wall).
    // Heard from farther than her line: she runs at it all the same, her line as long as it goes.
    charge: { near: 5, far: 30, glint: 'violet', amount: 2, paced: false, hits: [at(60, { kind: 'line', length: 18, width: 3, on: 'charge' })] }
  }
};

export const fightOf = run => run.enemies.find(e => e.guard === 'listener') ?? null;

/** What she aims at: the last sound of her hall she heard, until she has struck there; null when there is none. */
function target(run, e) {
  const heard = listen(run, e, 'hall', 0);
  // What she heard she goes for until she has struck there, or a newer sound calls her (or it is long gone).
  if (heard && (!e.goal || e.ears.heardTick > e.goal.tick)) {
    e.goal = { x: heard.x, z: heard.z, tick: e.ears.heardTick };
    // After missing, she tests the next lure in the same spot. A ringing crystal
    // always convinces her, as does a fresh sound somewhere else.
    if (e.ears.by === 'hero' && e.doubt?.until >= run.tick && distance(heard, e.doubt) < LISTENER.sameSpot) {
      e.goal.half = distance(e, heard) / 2;
      e.doubt = null;
    }
  }
  if (e.goal && run.tick - e.goal.tick > LISTENER.forget) e.goal = null;
  const at = e.goal;
  if (at?.half != null) return null;
  // A column between her and it: she goes round first (walk), on her ring towards it.
  if (at && e.state === 'move') {
    if (pathBlocked(run, e, at)) {
      // Crossing the bearing of the sound does not mean she has cleared the post.
      // Keep the side on this particular sound so a replacement starts afresh.
      at.around ??= sideTo(e, at);
      return null;
    }
    delete at.around;
  }
  return at;
}

function sideTo(e, at) {
  const a = Math.atan2(e.z - HALL.z, e.x - HALL.x);
  return Math.sign(Math.sin(Math.atan2(at.z - HALL.z, at.x - HALL.x) - a)) || -1;
}

/** Whether a column stands in her body's way within 3 m on the straight line to `at`. */
function pathBlocked(run, e, at) {
  const d = Math.hypot(at.x - e.x, at.z - e.z) || 1, fx = (at.x - e.x) / d, fz = (at.z - e.z) / d;
  for (let k = .5; k <= Math.min(3, d); k += .5) if (blocked(run, { x: e.x + fx * k, z: e.z + fz * k }, e.radius)) return true;
  return false;
}

/** The spoke between her rings, where she changes from one to the other: midway between two columns at 296°. */
export const SPOKE = 296 * Math.PI / 180;
const ringPoint = (a, r) => ({ x: HALL.x + Math.cos(a) * r, z: HALL.z + Math.sin(a) * r });

/** Heard nothing: she stands and listens where she struck, else walks her ring clockwise (seen from above). */
function walk(run, e) {
  const goal = e.goal;
  if (goal?.half != null) {
    const pace = Math.min(LISTENER.hurry / 60, distance(e, goal) - goal.half);
    Object.assign(e, facingToward(e, goal));
    const next = { x: e.x + pace * e.fx, z: e.z + pace * e.fz };
    if (pace > 1e-6 && !blocked(run, next, e.radius)) Object.assign(e, next);
    else {
      e.goal = e.ears.at = null;
      e.listenUntil = run.tick + LISTENER.listen;
    }
    return true;
  }
  if (e.listenUntil > run.tick) return true;
  const r = e.ring ?? RINGS[0], a = Math.atan2(e.z - HALL.z, e.x - HALL.x);
  // Heard behind a column: round it on her ring the short way towards the sound; else clockwise.
  const heard = e.goal, toward = heard ? (heard.around ?? sideTo(e, heard)) : -1;
  // A little ahead on her ring: off it, she comes back onto it on a slant. Changing rings, straight along the spoke.
  const to = e.crossing === 'spoke' ? ringPoint(SPOKE, e.ring) : ringPoint(a + toward * 1.2 / r, r), dx = to.x - e.x, dz = to.z - e.z, d = Math.hypot(dx, dz) || 1;
  // Called from behind a column she goes at once and fast (her head and ears already turned): the player must see that
  // his blow called her.
  const pace = Math.min(d, (heard ? LISTENER.hurry : LISTENER.walk) / 60), point = { x: e.x + dx / d * pace, z: e.z + dz / d * pace };
  // A column in the way (she was thrown off her ring by a move): round it at the radius she is at.
  const round = Math.hypot(e.x - HALL.x, e.z - HALL.z), aside = ringPoint(a + toward * pace / Math.max(1, round), round);
  if (!blocked(run, point, e.radius)) Object.assign(e, point, { fx: dx / d, fz: dz / d });
  else if (!blocked(run, aside, e.radius)) Object.assign(e, aside, { fx: (aside.x - e.x) / pace, fz: (aside.z - e.z) / pace });
  else {
    // Pressed between a column and her way: a step off the nearest column, to the middle when the wall is near.
    const last = lastColumn(run), posts = last ? [...COLUMNS, last] : COLUMNS;
    const c = posts.reduce((b, k) => distance(k, e) < distance(b, e) ? k : b);
    let ox = e.x - c.x, oz = e.z - c.z;
    if (heard?.around && e.crossing !== 'spoke') {
      // A radial shove away from the post can undo the previous step. Take its
      // tangent with the chosen sense of rotation about the hall instead.
      const sign = (e.x - HALL.x) * ox + (e.z - HALL.z) * oz < 0 ? -toward : toward;
      [ox, oz] = [-sign * oz, sign * ox];
    } else if (round > HALL.r - e.radius - .3) { ox += HALL.x - e.x; oz += HALL.z - e.z; }
    const o = Math.hypot(ox, oz) || 1, off = { x: e.x + ox / o * pace, z: e.z + oz / o * pace };
    if (!blocked(run, off, e.radius) || (distance(off, c) > distance(e, c) &&
        (!last || distance(off, last) >= e.radius + last.r))) Object.assign(e, off);
  }
  // One lap on a ring, then the other: the angle she has walked round, unwrapped.
  const now = Math.atan2(e.z - HALL.z, e.x - HALL.x), turned = Math.atan2(Math.sin(a - now), Math.cos(a - now));
  e.lapped = (e.lapped ?? 0) + Math.abs(turned);
  // One lap done, she changes rings at the spoke only (a gold line in the floor between them): the belt of columns and
  // pockets is crossed there and nowhere else, so one standing still in a pocket is never walked into.
  if (e.lapped >= 2 * Math.PI && !e.crossing) e.crossing = 'wait';
  if (e.crossing === 'wait' && Math.abs(Math.atan2(Math.sin(now - SPOKE), Math.cos(now - SPOKE))) < .06) Object.assign(e, { crossing: 'spoke', ring: r === RINGS[0] ? RINGS[1] : RINGS[0] });
  if (e.crossing === 'spoke' && Math.abs(Math.hypot(e.x - HALL.x, e.z - HALL.z) - e.ring) < .15) Object.assign(e, { crossing: null, lapped: 0 });
  return true;
}

/** Whether a body of radius `r` at `p` would stand in a column or out of her hall. */
function blocked(run, p, r) {
  if (Math.hypot(p.x - HALL.x, p.z - HALL.z) > HALL.r - r) return true;
  const last = lastColumn(run);
  if (last && distance(p, last) < r + last.r) return true;
  // The bell grown round a column stands out of it by a tenth: a fifth of a metre clear of both.
  return COLUMNS.some(c => Math.hypot(p.x - c.x, p.z - c.z) < c.r + .2 + r);
}

/** How far her charge runs from (x, z) along (fx, fz) before a column or the wall: at most to the point, and `far`. */
function chargeLength(run, e, aim) {
  const want = Math.min(LISTENER.charge.far, distance(e, aim) + 1);
  for (let d = .25; d <= want; d += .25) if (blocked(run, { x: e.x + e.fx * d, z: e.z + e.fz * d }, e.radius)) return Math.max(0, d - .25);
  return want;
}

/** During the charge: she scrapes, then runs her line in `charge.run` ticks to its end. */
function drive(run, e, move) {
  if (e.move !== 'charge') return false;
  const hit = move.hits[0].at, from = hit - LISTENER.charge.run, run_ = e.run;
  if (!run_ || e.stateTick < from || e.stateTick > hit) return true;
  const t = (e.stateTick - from) / LISTENER.charge.run;
  Object.assign(e, { x: run_.x + e.fx * run_.length * t, z: run_.z + e.fz * run_.length * t });
  return true;
}

/** Where a hit lands: the charge's line from where she stands, cut where her body would meet a column or the wall. */
function mark(run, e, shape) {
  if (shape.on === 'shards') {
    const { side, along } = shape, { aim, fx, fz, y } = e;
    return { x: aim.x + fx * along + fz * side, z: aim.z + fz * along - fx * side, fx, fz, y };
  }
  if (shape.on === 'beam') {
    const yaw = Math.atan2(e.fx, e.fz) + shape.angle * Math.PI / 180;
    return { ...position(e), y: e.y, fx: Math.sin(yaw), fz: Math.cos(yaw) };
  }
  if (shape.on !== 'charge') return null;
  const aim = e.aim ?? position(e), length = chargeLength(run, e, aim);
  e.run = { x: e.x, z: e.z, length };
  return { x: e.x, z: e.z, y: e.y, fx: e.fx, fz: e.fz, length };
}

/**
 * After a move: she has done with the point she heard (unless a newer noise came meanwhile). A bell crystal whole by
 * the point is smashed and she stands open with her back to the hall; no one hit and the hero gone from the point,
 * open a moment; else she listens there.
 */
function opening(run, e, move, cast, events) {
  const aim = e.aim, ears = e.ears;
  if (ears && ears.heardTick <= e.moveTick) ears.at = null;
  if (e.goal && e.goal.tick <= e.moveTick) e.goal = null;
  e.listenUntil = run.tick + LISTENER.listen;
  if (!aim) return 0;
  const bell = BELLS.find(b => whole(run, b) && Math.hypot(b.x - aim.x, b.z - aim.z) < LISTENER.bellNear);
  if (bell && distance(e, bell) < LISTENER.bellNear + e.radius) {
    breakThing(run, bell, 'listener', events, 'listener');
    Object.assign(e, facingToward(e, bell));
    events.push({ type: 'bellSmash', id: e.id, bell: bell.id, ...position(bell) });
    return LISTENER.bell;
  }
  if (e.landed !== cast && Math.hypot(run.hero.x - aim.x, run.hero.z - aim.z) > LISTENER.missedFrom) {
    if (e.part > 0) e.doubt = { ...position(aim), until: run.tick + LISTENER.doubt };
    return LISTENER.missed;
  }
  return 0;
}

/** The Listener as the engine knows her: her table and her place's sense. The part gives her (make.js `guardians`). */
export const SPEC = { ...LISTENER, target, walk, drive, mark, opening, finale };
