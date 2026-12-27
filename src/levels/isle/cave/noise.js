// The rule of noise (isle-cave, plan §2): the cave's blind hear, and only that. A step is quiet; a run, a blow, a ring
// are loud. A noise is `{ id, x, z, y, r, by, room, tick }`: heard by a blind one in the same room of hearing
// (land.js ROOMS: rock between rooms keeps it in) within `r`. In a tick the part gathers its noises (the hero's own from
// his state, the things' from the tick's events); the blind read them in the next tick's foes phase, so the order of
// the phases never decides who heard what. Order of what is heard: the loudest (r less the distance), then the nearest,
// then the lower id. Plain data in the part's story, so a save and a replay carry it.
import { roomAt, inRect, FORD_1, FORD_2 } from './land.js';

export const NOISE = {
  /** How long a noise stays fresh, in ticks; a blind one searches its last point this long after. */
  fresh: 60, search: 180,
  /** The hero's: a run's pulse and how often, a roll or dash, a swing, the hammer's swing, a landing, wading. */
  run: 10, pulse: 24, roll: 6, swing: 7, hammer: 16, land: 8, landFrom: 1.5, wade: 4,
  /** A run is the fast run: haste at least this. */
  haste: .5,
  /** The hero's own id in the order of noises: below every thing's and foe's. */
  hero: 0
};

const earsOf = run => (run.story.ears ??= { noise: [], pulse: 0 });

/** Puts one noise in this tick's list: in its room, or nowhere when out of every room (out of doors nobody is blind). */
export function make(run, { id, x, z, y, r, by = null }) {
  const room = roomAt(x, z, y);
  if (!room || !(r > 0)) return null;
  const n = { id: id ?? NOISE.hero, x, z, y, r, by, room, tick: run.tick };
  earsOf(run).noise.push(n);
  return n;
}

const wading = (x, z) => inRect(FORD_1, x, z) || inRect(FORD_2, x, z);

/**
 * The part's step (script.update, after toys and foes' blows): the hero's noises from what he did this tick, the
 * things' from the events, and the old ones forgotten. Returns this tick's noises (the picture draws a ring for each).
 */
export function gather(run, events) {
  const ears = earsOf(run), { hero } = run, made = [];
  ears.noise = ears.noise.filter(n => run.tick - n.tick <= NOISE.fresh);
  const add = n => { const m = make(run, n); if (m) made.push(m); };
  const self = r => add({ id: NOISE.hero, x: hero.x, z: hero.z, y: hero.y, r, by: 'hero' });
  const moving = Math.hypot(hero.vx ?? 0, hero.vz ?? 0) > .5 || Math.hypot(hero.x - (hero.px ?? hero.x), hero.z - (hero.pz ?? hero.z)) > .02;
  // A pulse of the feet: the fast run is loud, wading is a little; walking is silent.
  if (!hero.air && moving && (hero.haste >= NOISE.haste || wading(hero.x, hero.z))) {
    if (ears.pulse <= 0) { self(hero.haste >= NOISE.haste ? NOISE.run : NOISE.wade); ears.pulse = NOISE.pulse; }
    else ears.pulse--;
  } else ears.pulse = 0;
  for (const e of events) {
    if (e.type === 'dash') self(NOISE.roll);
    else if (e.type === 'swing' && e.index !== undefined) self(e.weapon === 'hammer' ? NOISE.hammer : NOISE.swing);
    else if (e.type === 'land' && e.height > NOISE.landFrom) self(NOISE.land);
    else if (e.type === 'noise') add({ id: e.id ?? 1, x: e.x, z: e.z, y: e.y ?? hero.y, r: e.r, by: e.by ?? null });
  }
  if (made.length) events.push(...made.map(n => ({ type: 'heard', ...n })));
  return made;
}

/**
 * What blind `foe` hears now: the best noise of an earlier tick, fresh, in its room, within reach, not its own; or null.
 * `room` may be given when the foe stands out of the rooms' bands (a ringer high under the ceiling counts its roost's).
 */
export function heard(run, foe, room = roomAt(foe.x, foe.z, foe.y ?? 0)) {
  if (!room) return null;
  let best = null, bestKey = null;
  for (const n of earsOf(run).noise) {
    if (n.room !== room || n.tick >= run.tick || run.tick - n.tick > NOISE.fresh || n.by === foe.id) continue;
    const d = Math.hypot(n.x - foe.x, n.z - foe.z);
    if (d > n.r) continue;
    const key = [-(n.r - d), d, n.id];
    if (!best || key[0] < bestKey[0] - 1e-9 || Math.abs(key[0] - bestKey[0]) <= 1e-9 && (key[1] < bestKey[1] - 1e-9 || Math.abs(key[1] - bestKey[1]) <= 1e-9 && key[2] < bestKey[2])) {
      best = n; bestKey = key;
    }
  }
  return best;
}

/**
 * A blind one's ears, kept on it: its fresh point (`at`, until `until`) and its last point to search (`search`, until
 * `searchUntil`). Updated once a tick from what it hears; gives the point it goes to, or null.
 */
export function listen(run, foe, room, searchFor = NOISE.search) {
  const n = heard(run, foe, room);
  const ears = foe.ears ??= { at: null, until: 0, search: null, searchUntil: 0, heardTick: -1, fromId: null };
  if (n && (n.tick > ears.heardTick || n.tick === ears.heardTick && n.id !== ears.fromId && !ears.at)) {
    ears.at = { x: n.x, z: n.z, y: n.y };
    ears.until = n.tick + NOISE.fresh;
    ears.heardTick = n.tick;
    ears.fromId = n.id;
    ears.by = n.by;
  }
  if (ears.at && run.tick > ears.until) {
    ears.search = ears.at;
    ears.searchUntil = run.tick + searchFor;
    ears.at = null;
  }
  if (ears.search && run.tick > ears.searchUntil) ears.search = null;
  return ears.at;
}
