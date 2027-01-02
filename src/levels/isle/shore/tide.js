// The tide of the shore: three bells on one tower and the sea that obeys them. Rules only, plain data, counted in
// ticks (60 a second), so a recording plays the same and a save in the middle of an ebb goes on from its tick.
//   low    the great bell: the sea draws back to -12 in 6 s (all but the gut runs dry), stays, shows a white line far out at 55 s and comes back
//          as a wall at 75 s, running south at 9 m/s until it has passed the beach
//   middle the small bell: the sea as it always is (0). Rung in an ebb, the white line comes now and the wall 20 s
//          later (the same warning); rung in a flood, the water falls at once
//   high   the flood: +2.4 in 8 s, high until 14 s (the floater lifts as it comes and lies across the gut by then),
//          falling for 10 s; while it falls its current runs into the gut
// A bell rung while the sea is on its way (falling, rising, warning, the wall) waits until the sea is still again; the
// great bell rung in a flood begins its ebb as soon as the flood falls, from the height the water stands at.
// The picture reads the same numbers (src/view/stages/isle/shore/water.js, TIDE): keep the two in step.

export const SECOND = 60;
export const LEVEL = { low: -12, middle: 0, high: 2.4 };
export const TIMES = {
  fall: 6 * SECOND,          // the ebb's breath
  warn: 52 * SECOND,         // the white line far out (set by the careful first-timer, lab/shore.js; the way is 34 s now)
  wave: 72 * SECOND,         // the wall at the reef's teeth
  rise: 8 * SECOND,          // the flood's rise
  hold: 14 * SECOND,         // the flood's end of high water (30 s first: the dullest wait of the place, the driver)
  drain: 10 * SECOND,        // the flood's fall
  drift: 3 * SECOND,         // the floater lifts off its bar this far into the rise, and drifts across in `float`
  float: 8 * SECOND,
  late: 20 * SECOND          // the middle bell in an ebb: the wall this long after the white line
};
/** The wall: where it starts (z, north of the reef's teeth), how fast it runs south (m a tick), where it is done, its crest. */
export const WALL = { from: -470, speed: 9 / SECOND, done: -326, crest: 1.2, step: 1.5 };
/** Where the tide is whole; at the box's sides it fades over `fade` metres to the open sea's 0, at the south edge over 8. */
export const BOX = { x0: -240, x1: 240, z0: -500, z1: -334, fade: 24, south: 8 };

export const newTide = () => ({ phase: 'middle', t: 0, queue: [], seen: null, free: true, rung: 0, from: 0 });

const smoothstep = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const ease = x => smoothstep(0, 1, x);

/** How much of the tide reaches (x, z): 1 inside its box, 0 out at sea beyond its rim. As the picture's tideMask. */
export function mask(x, z) {
  const f = BOX.fade;
  return smoothstep(BOX.x0 - f, BOX.x0 + f, x) * (1 - smoothstep(BOX.x1 - f, BOX.x1 + f, x)) *
    smoothstep(BOX.z0 - f, BOX.z0 + f, z) * (1 - smoothstep(BOX.z1 - BOX.south, BOX.z1, z));
}

/** Where the wall is this tick (its z), or null while there is none. */
export function front(tide) {
  if (tide.phase !== 'low' || tide.t < TIMES.wave) return null;
  return WALL.from + (tide.t - TIMES.wave) * WALL.speed;
}

/**
 * The water now, as the picture's uniform: `{ ahead, behind, front, crest }`: the level where the wall has not come
 * (south of `front`), the level it brings (north of it), its z (-1e4 with none) and its crest's height.
 */
export function levels(tide) {
  const { phase, t } = tide;
  if (phase === 'low') {
    const from = tide.from ?? 0, ahead = from + (LEVEL.low - from) * ease(t / TIMES.fall), z = front(tide);
    return z === null ? { ahead, behind: ahead, front: -1e4, crest: 0 } : { ahead, behind: LEVEL.middle, front: z, crest: WALL.crest };
  }
  if (phase === 'high') {
    const up = t < TIMES.rise ? ease(t / TIMES.rise) : t < TIMES.hold ? 1 : 1 - ease((t - TIMES.hold) / TIMES.drain);
    const level = LEVEL.high * up;
    return { ahead: level, behind: level, front: -1e4, crest: 0 };
  }
  return { ahead: 0, behind: 0, front: -1e4, crest: 0 };
}

/** The water's face at (x, z): what the hero, the foes and the picture all read. */
export function surface(tide, x, z) {
  const { ahead, behind, front: at, crest } = levels(tide);
  const behindShare = 1 - smoothstep(at - WALL.step, at + WALL.step, z);
  const level = ahead + (behind - ahead) * behindShare;
  const top = crest * Math.exp(-(((z - at + 1) / 2.2) ** 2));
  return (level + top) * mask(x, z);
}

/** Whether the sea is on its way: a bell rung now waits. */
export function moving(tide) {
  const { phase, t } = tide;
  if (phase === 'low') return t < TIMES.fall || t >= TIMES.warn;
  if (phase === 'high') return t < TIMES.rise || t >= TIMES.hold;
  return false;
}

/** Where the ebb or flood is, for the bells and the words: 'still', 'ebb', 'warn', 'wave', 'rise', 'high', 'drain'. */
export function stage(tide) {
  const { phase, t } = tide;
  if (phase === 'low') return t < TIMES.fall ? 'ebb' : t < TIMES.warn ? 'out' : t < TIMES.wave ? 'warn' : 'wave';
  if (phase === 'high') return t < TIMES.rise ? 'rise' : t < TIMES.hold ? 'high' : 'drain';
  return 'still';
}

function begin(tide, bell, events) {
  // The ebb falls from where the water stands (the flood's height, if it begins as the flood falls).
  if (bell === 'low') Object.assign(tide, { phase: 'low', t: 0, from: tide.phase === 'high' ? levels(tide).ahead : 0 });
  else if (bell === 'high') Object.assign(tide, { phase: 'high', t: 0 });
  events.push({ type: 'tide', bell, stage: stage(tide) });
}

/**
 * A bell is struck: `low` (the great bell, the ebb) or `high` (the small bell, the flood); `middle` is the old calming
 * bell, kept for the tests. A bell acts at once while the sea stands at its middle; otherwise only the great bell
 * struck during the flood waits (one thing at most), and every other blow is a dull knock. Returns whether it acted.
 */
export function ring(tide, bell, events = [], { across = false } = {}) {
  // The bell says how the sea took it: `answer` 'now' (it acts), 'waits' (it acts when the sea is still) or 'none' (a
  // dull short tone: nothing it can do now).
  const ev = { type: 'bell', bell };
  events.push(ev);
  const queued = tide.queue.length, acted = strike(tide, bell, events, across);
  ev.answer = acted ? 'now' : tide.queue.length > queued ? 'waits' : 'none';
  return acted;
}
function strike(tide, bell, events, across) {
  tide.rung++;
  const wait = () => { if (!tide.queue.includes(bell)) { tide.queue.push(bell); tide.queue.sort((a, b) => ORDER[a] - ORDER[b]); } return false; };
  if (bell === 'middle') {
    if (tide.phase === 'middle') return false;
    const now = stage(tide);
    if (now === 'ebb' || now === 'rise') return wait();
    if (now !== 'out' && now !== 'high') return false;          // the wall or the fall is on its way already
    calm(tide, events);
    return true;
  }
  // A bell answers only for what the sea can do next (the driver, after careless blows by hand queued three floods):
  // at most one thing ever waits, the great bell struck during the flood, whose ebb begins as the flood falls. The small
  // bell in a running sea, or with the ship already across the gut (`across`), gives its dull knock; so does the great
  // bell in a running ebb. A second flood stays possible while the ship is not across (lost, or after a reload).
  if (tide.phase === 'middle') {
    if (bell === 'high' && across) return false;
    begin(tide, bell, events);
    return true;
  }
  if (bell === 'low' && tide.phase === 'high' && !tide.queue.length) return wait();
  return false;
}
const ORDER = { low: 0, middle: 1, high: 2 };

/** The small bell's work in an ebb lying out (the white line now, the wall 20 s later) or a flood standing high. */
function calm(tide, events) {
  tide.t = tide.phase === 'low' ? TIMES.wave - TIMES.late : TIMES.hold;
  events.push({ type: 'tide', bell: 'middle', stage: stage(tide) });
}

/** One tick of the tide. `ticks` more than one: the tide went on while the hero was away (it never waits for him). */
export function step(tide, events = [], ticks = 1) {
  for (let k = 0; k < ticks; k++) {
    if (tide.phase === 'middle') {
      if (!tide.queue.length) break;
      const bell = tide.queue.shift();
      if (bell !== 'middle') begin(tide, bell, events);
      continue;
    }
    const before = stage(tide);
    tide.t++;
    const done = tide.phase === 'low' ? front(tide) !== null && front(tide) >= WALL.done : tide.t >= TIMES.hold + TIMES.drain;
    if (done) {
      Object.assign(tide, { phase: 'middle', t: 0 });
      events.push({ type: 'tide', bell: null, stage: 'still' });
      continue;
    }
    const now = stage(tide);
    if (now !== before) events.push({ type: 'tide', bell: null, stage: now });
    // The great bell rung in the flood: its ebb begins as the flood falls, from the flood's height.
    if (tide.phase === 'high' && now === 'drain' && tide.queue.includes('low')) {
      tide.queue.splice(tide.queue.indexOf('low'), 1);
      begin(tide, 'low', events);
      continue;
    }
    // The small bell that waited for the sea to lie still acts once it does.
    if (!moving(tide) && tide.queue.includes('middle')) {
      tide.queue.splice(tide.queue.indexOf('middle'), 1);
      calm(tide, events);
    }
  }
  return events;
}

/** A copy for the save, and a check of one read back: null if it is not a tide. */
export const keepTide = tide => ({ phase: tide.phase, t: tide.t, queue: [...tide.queue], free: tide.free, rung: tide.rung, from: tide.from ?? 0 });
export function readTide(value) {
  if (!value || !['low', 'middle', 'high'].includes(value.phase) || !Number.isInteger(value.t) || value.t < 0) return null;
  const queue = Array.isArray(value.queue) ? value.queue.filter(b => b in ORDER).slice(0, 3) : [];
  const from = Number(value.from);
  return { ...newTide(), phase: value.phase, t: value.t, queue, free: value.free !== false, rung: Number.isInteger(value.rung) ? value.rung : 0,
    from: Number.isFinite(from) ? Math.min(LEVEL.high, Math.max(0, from)) : 0 };
}
