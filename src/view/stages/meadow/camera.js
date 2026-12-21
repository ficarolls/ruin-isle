import { COURT, PLACES, TOWER, height, raycast } from './land.js';

const LOW = ['pillar', 'tree', 'menhir', 'mirrorA', 'mirrorB', 'source', 'chest', 'boulder'];       // the eye may pass these
const liveWarden = e => e.type === 'warden' && e.state !== 'dead';

const TRUNK = TOWER.trunk + .15;                // how near the eye may come to the tower's trunk: inside the way's inner edge
const seen = { front: 'shut', court: 'open', far: 'shut' }; // The low court gate fades instead.
function room(x, z, dx, dz, far, run) {
  seen.front = run.gates.front;
  seen.far = run.gates.far;
  // Only on the way, its first stretch too: off it, at the foot, the trunk behind you would lift the eye over the whole
  // tower; clip pulls it in instead.
  const onWay = Math.hypot(run.hero.x - TOWER.x, run.hero.z - TOWER.z) < TOWER.ring + 1.3 && run.hero.y < TOWER.y - .6;
  return Math.min(raycast(x, z, dx, dz, far, seen, LOW), onWay ? trunk(x, z, dx, dz, far) : far);
}

/** Along a ray from the tower's way, how far the trunk is: the eye climbs over it instead of into the hero's hood. */
function trunk(x, z, dx, dz, far) {
  const ox = x - TOWER.x, oz = z - TOWER.z, b = ox * dx + oz * dz, q = ox * ox + oz * oz - TRUNK * TRUNK, disc = b * b - q;
  if (disc < 0) return far;
  const t = -b - Math.sqrt(disc);
  return t > 0 ? Math.min(far, t) : far;
}

const frame = { wide: 0, foe: null, vista: 0, aim: null };
/** On the tower's way the trunk is always at one side: the eye looks along the way and a little in, so it stands out over the sea. */
function alongTower({ x, z, y, fx, fz }) {
  const dx = x - TOWER.x, dz = z - TOWER.z, r = Math.hypot(dx, dz);
  if (Math.abs(r - TOWER.ring) > 1.3 || y < 6.6 || y > TOWER.y - .3) return null;
  const ix = -dx / r, iz = -dz / r, turn = Math.sign(-iz * fx + ix * fz) || 1;
  return Math.atan2(-iz * turn * .8 + ix * .55, ix * turn * .8 + iz * .55);
}
// On top of the tower the eye stands back and looks over the island to the temple.
const onTop = ({ x, z, y }) => Math.hypot(x - TOWER.x, z - TOWER.z) < TOWER.r + .4 && y > TOWER.y - .6;
export const camera = {
  pitch: 19 * Math.PI / 180, length: 7.4, lens: 48, portrait: { length: 10, lens: 56 },
  surface: .4,                                     // a fall into the sea stops the eye at the water
  frame(run) {
    frame.wide = run.stepName === 'court' || run.stepName === 'warden' ? 1 : 0;
    frame.foe = run.stepName === 'warden' ? run.enemies.find(liveWarden) ?? null : null;
    frame.vista = onTop(run.hero) ? 1 : 0;
    // On top the eye turns to the temple, over the ruin: the view the climb was for.
    frame.aim = frame.vista ? Math.atan2(PLACES.temple.x - run.hero.x, PLACES.temple.z - run.hero.z) : alongTower(run.hero);
    return frame;
  },
  room,
  clip(pivot, direction, length, run) {
    const { x: dx, y: dy, z: dz } = direction;
    // Walk out from the hero: the first place where the ground or a wall is in the way is the limit.
    let limit = length;
    const flat = Math.hypot(dx, dz) || 1e-6;
    const wall = room(pivot.x, pivot.z, dx / flat, dz / flat, length * flat + .4, run) / flat;
    if (wall < limit && pivot.y + dy * wall < 7.2) limit = Math.max(2.4, wall - .35);
    for (let s = .6; s < limit; s += .45) {
      const px = pivot.x + dx * s, pz = pivot.z + dz * s, py = pivot.y + dy * s;
      if (py < height(px, pz) + .42) { limit = Math.max(2.4, s - .45); break; }
      // The tower's trunk stands higher than the walls the room ray knows of.
      // The trunk wins over the usual nearest distance: a hand may turn the eye between the hero and the trunk.
      if (py < TOWER.y + .3 && Math.hypot(px - TOWER.x, pz - TOWER.z) < TRUNK) { limit = Math.max(.4, s - .35); break; }
      // The front wall is thick: from inside, only the mouth of its arch lets the eye through.
      if (pivot.z < .3 && pz > .2 && pz < 3.4 && py < 8 && (Math.abs(px) > 1.5 || py > 5.4)) { limit = Math.max(2.4, s - .3); break; }
      if (pivot.z < -9.5 && !(Math.abs(px) < 3.3 && pz > -14) && Math.hypot(px - COURT.x, pz - COURT.z) > 12.7 && Math.hypot(pivot.x, pivot.z + 23) < 13.2 && py < 6.4) { limit = Math.max(2.4, s - .3); break; }
    }
    return Math.min(length, limit);
  }
};
