import { COURT } from '../levels/meadow/land.js';

// Which parts of the isle the hero is in or near, for the sounds kept by part (places.js ISLE_PARTS). It reads the
// level's data only (its `partAt`), never the picture. Near is within NEAR metres, or within what he covers in AHEAD
// seconds at his present speed and heading if that is farther (a glide, the fast run). A part he leaves stays near
// for LINGER seconds more, so its sounds neither go at the border nor come and go as he walks along it.
export const NEAR = 50, AHEAD = 5, LINGER = 20;
const RINGS = [15, 30, NEAR], TURNS = 8, SIDE = 20;

/**
 * A tracker of near parts for one run. `where(run, level, byPart, title)` gives the set of parts he is in or near now
 * (with those still lingering), or null on a level not kept by part. `title`: the title or the shore scene plays over
 * the isle, with the theme (the `fire` part). A new run or a jump back in time starts afresh.
 */
export function createWhere() {
  let lastRun = null, lastTick = -Infinity, lastX = 0, lastZ = 0, vx = 0, vz = 0;
  const seen = new Map();                                  // part -> the tick it was last near
  return function where(run, level, byPart = true, title = false) {
    if (!run || !byPart || typeof level?.partAt !== 'function') return null;
    const { hero } = run, tick = run.tick;
    if (run !== lastRun || tick < lastTick) {
      seen.clear();
      lastRun = run;
      vx = vz = 0;
    } else if (tick > lastTick) {
      // His speed from where he was: it holds for the run, the glide and a carried ride alike.
      const dt = (tick - lastTick) / 60, jump = Math.hypot(hero.x - lastX, hero.z - lastZ);
      if (jump > 40) vx = vz = 0;                          // a warp (a fall, a retry, a memory): no speed out of it
      else { vx = (hero.x - lastX) / dt; vz = (hero.z - lastZ) / dt; }
    }
    lastTick = tick; lastX = hero.x; lastZ = hero.z;
    const near = nearParts(level, hero.x, hero.z, vx, vz, run.lit);
    if (title) near.add('fire');
    for (const part of near) seen.set(part, tick);
    const parts = new Set();
    for (const [part, at] of seen) if (tick - at <= LINGER * 60) parts.add(part);
    return parts;
  };
}

/**
 * The parts within reach of (x, z) for a hero moving at (vx, vz) m/s, without lingering. `lit`: the parts whose fire
 * burns; near a fire still cold the `fire` part counts too: its film (the sunrise, the forest's flame) plays the theme
 * as the fire takes.
 */
export function nearParts(level, x, z, vx = 0, vz = 0, lit = []) {
  const parts = new Set(), add = (px, pz) => { const part = level.partAt(px, pz); if (part) parts.add(part); };
  add(x, z);
  for (const r of RINGS) for (let i = 0; i < TURNS; i++) add(x + Math.cos(i / TURNS * 2 * Math.PI) * r, z + Math.sin(i / TURNS * 2 * Math.PI) * r);
  // Ahead: what he reaches in AHEAD seconds, past the rings, with a margin to each side of his heading.
  const speed = Math.hypot(vx, vz), reach = speed * AHEAD;
  const fires = (level.parts ?? []).filter(part => part.fire && !lit?.includes(part.name)).map(part => part.fire);
  const nearFire = (px, pz) => fires.some(fire => Math.hypot(px - fire.x, pz - fire.z) <= NEAR);
  let court = Math.hypot(x - COURT.x, z - COURT.z) - COURT.r <= NEAR, fire = nearFire(x, z);
  if (reach > NEAR) {
    const fx = vx / speed, fz = vz / speed;
    for (let d = NEAR; d <= reach + 1e-6; d += SIDE) {
      for (const side of [-SIDE, 0, SIDE]) {
        const px = x + fx * d - fz * side, pz = z + fz * d + fx * side;
        add(px, pz);
        if (Math.hypot(px - COURT.x, pz - COURT.z) - COURT.r <= NEAR) court = true;
        if (nearFire(px, pz)) fire = true;
      }
    }
  }
  // The meadow's court is a part of its own for the sounds: its fight's score is there before the first blow.
  if (court && parts.has('meadow')) parts.add('court');
  if (fire) parts.add('fire');
  return parts;
}
