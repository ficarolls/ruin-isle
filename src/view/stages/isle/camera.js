// The eye on the isle: it stays out of every shape at its own height, stands back on high places and over the sea.
import { LEVELS } from '../../../levels/index.js';
import { CLIFF, CLOSED, TOWER, land, over } from '../../../levels/isle/yard/land.js';

const isle = LEVELS.isle;

/** Whether a point is inside the land or a platform. `t` is the tick for the moving ones. */
function inside(x, y, z, t) {
  const ground = land(x, z);
  if (ground !== null && y < ground + .3) return true;
  if (x > CLOSED.x0 - .5 && x < CLOSED.x1 + .5 && z > CLOSED.z0 && z < CLOSED.z1) return true;
  if (x > CLIFF.x0 && x < CLIFF.x1 + .4 && z > CLIFF.z0 && z < CLIFF.z1 && y < CLIFF.top + .3) return true;
  return isle.platforms(t).some(p => over(p, x, z) && y > p.low - .3 && y < p.top + .3);
}

function room(x, z, dx, dz, far, run) {
  const y = run.hero.y + 1.6;
  for (let s = .3; s < far; s += .3) if (inside(x + dx * s, y, z + dz * s, run.tick)) return s;
  return far;
}

const frame = { wide: 0, foe: null, vista: 0, aim: null };
export const camera = {
  pitch: 18 * Math.PI / 180, length: 7.6, lens: 48, portrait: { length: 10.5, lens: 58 },
  surface: .4,
  frame(run) {
    const h = run.hero;
    // On top of the tower the eye stands back and looks north, to the Hearth over the sea.
    const top = !h.air && Math.abs(h.x - TOWER.x) < TOWER.half + .5 && Math.abs(h.z - TOWER.z) < TOWER.half + 4 && h.y > TOWER.top - 1;
    frame.vista = top ? 1 : 0;
    frame.aim = top ? Math.PI : null;
    return frame;
  },
  room,
  clip(pivot, direction, length, run) {
    for (let s = .4; s < length; s += .3) {
      const x = pivot.x + direction.x * s, y = pivot.y + direction.y * s, z = pivot.z + direction.z * s;
      // Close in front of a post or a deck rather than behind it: a hidden hero is worse than a near one.
      if (inside(x, y, z, run.tick)) return Math.max(.8, s - .4);
    }
    return length;
  }
};
