// The Narrow Sea. The walls, dry boards, gun positions and exposed back all use the same trench coordinates.
import { standAgain } from '../../../toys.js';
import { TRENCH } from './land.js';

export const CENTER = { x: (TRENCH.x0 + TRENCH.x1) / 2, z: (TRENCH.z0 + TRENCH.z1) / 2 };
export const CLOSE = 240, HALF = 6, PUSH = CENTER.x - TRENCH.x0 - HALF;
// From the announced wall to the jaw hinge, including a glint before she surfaces.
export const SNAP_ADVANCE = 1.4;
export const inset = f => (f?.closed ?? 0) * PUSH;
export const rise = f => Math.max(0, (f?.closed ?? 0) * 4 - 3);
const present = run => run.part === 'shore' && run.story.fight?.closed === 1;
const deckY = TRENCH.y + 2;
export const WRECKS = [-1, 1].map((dir, i) => ({
  id: 4110 + i * 2, dir, x: CENTER.x, z: CENTER.z + dir * 9, hw: 4.4, hl: 2.5, ramp: 4, rw: 1.85
}));
export const GEAR = WRECKS.flatMap(({ dir, x, z }, i) => [-1, 1].map((side, j) => ({
  kind: 'cannon', id: 4241 + i * 2 + j, x: x + side * 2.8, z: z - dir * 1.1, fx: 0, fz: -dir, checkFlight: true
}))).concat({ kind: 'brazier', id: 4245, x: CENTER.x, z: WRECKS[1].z + 1 })
  .map(t => ({ ...t, y: deckY, fight: 'tide', present }));

export function wreckBoards(f) {
  const up = rise(f);
  if (!up) return [];
  return WRECKS.flatMap(({ id, x, z, dir, hl, hw, ramp, rw }) => {
    const pose = { x, z, yaw: dir * Math.PI / 2, pitch: 0, roll: 0, y: TRENCH.y + 2 * up };
    const plank = { ...pose, z: z - dir * (hl + ramp / 2), pitch: Math.atan(2 * up / ramp), y: TRENCH.y + up };
    return [{ id, hw, hl, fixed: up === 1, pose, prev: pose },
      { id: id + 1, hw: rw, hl: ramp / 2, fixed: up === 1, pose: plank, prev: plank }];
  });
}

export function wreckSolids(f) {
  const up = rise(f);
  if (!up) return [];
  return WRECKS.map(w => ({ box: true, name: 'wreck-' + w.id, x: w.x, z: w.z, hx: w.hw,
    hz: w.hl, low: TRENCH.y - 1, high: TRENCH.y + 2 * up - .55 }));
}

// A wall may overtake a stationary body; a slide against a static collider would leave it behind.
// Leave a walk between the hull and the water and lift riders as the two decks surface.
export function squeeze(run, f, closed) {
  const fresh = closed === 1 && f.closed !== 1;
  f.closed = closed;
  if (fresh) standAgain(run, 'tide');
  const west = TRENCH.x0 + inset(f), east = TRENCH.x1 - inset(f), up = rise(f);
  function push(p, r) {
    if (p.z < TRENCH.z0 || p.z > TRENCH.z1 || p.x < TRENCH.x0 - 1 || p.x > TRENCH.x1 + 1) return;
    p.x = Math.max(west + r, Math.min(east - r, p.x));
    if (!up) return;
    for (const w of WRECKS) {
      const along = (p.z - w.z) * w.dir, dx = Math.abs(p.x - w.x);
      if (along > w.hl || along < -w.hl - w.ramp || dx > (along < -w.hl ? w.rw : w.hw)) continue;
      const top = TRENCH.y + 2 * up * Math.min(1, 1 + (along + w.hl) / w.ramp);
      if (p.y < top) p.y = top;
    }
    if (fresh) for (const g of GEAR) {
      const gun = g.kind === 'cannon', hx = r + (gun ? .5 : .35), hz = r + (gun ? 1.2 : .35);
      if (Math.abs(p.x - g.x) < hx && Math.abs(p.z - g.z) < hz) {
        if (gun) p.x = g.x - Math.sign(g.x - CENTER.x) * hx;
        else p.z = g.z - hz;
      }
    }
  }
  push(run.hero, run.tuning.hero.radius);
  for (const p of run.pickups) push(p, .3);
  for (const e of run.enemies) if (e.id !== f.id) push(e, e.radius);
}

// Overlapping vertical capsules. The engine still owns one enemy id for all of them.
export function crossBody(e) {
  return Array.from({ length: 11 }, (_, i) => ({
    x: CENTER.x + (5 - i) * e.tide.side, y: TRENCH.y, z: CENTER.z, radius: 1, tall: 3
  }));
}
