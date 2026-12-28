// The saddle is a real moving board. The climb is a moment of the win, never a checkpoint in midair.
import { CROWN, SPOTS } from './land.js';
import { CENTER } from './narrow.js';

export const LIFT = 180;
export const SUMMIT = { x: CENTER.x, z: CROWN.z0 + 2, y: CROWN.y, support: 0 };
const SADDLE = 4114;
// tide.glb saddle.half, in metres at the model's full height.
const rest = { x: CENTER.x, y: CROWN.y, z: CROWN.z0 - 1.2, yaw: Math.PI / 2, pitch: 0, roll: 0 };

export function saddle(f, tick) {
  if (!f?.lift) return rest;
  const { x, y, z, since } = f.lift;
  const t = Math.min(1, Math.max(0, (tick - since) / LIFT)), up = t * t * (3 - 2 * t);
  return { ...rest, x: x + (rest.x - x) * up, z: z + (rest.z - z) * up, y: y + (rest.y - y) * up };
}

export function saddleBoards(f, tick) {
  if (f?.state !== 'won') return [];
  return [{ id: SADDLE, hw: .98, hl: 1.49, fixed: false, pose: saddle(f, tick), prev: saddle(f, tick - 1) }];
}

export function beginLift(run, f, events) {
  const { x, y, z } = run.hero;
  Object.assign(f, { state: 'won', closed: 0, lift: { x, y, z, since: run.tick }, pearls: [] });
  run.hero.safe = { ...SUMMIT };
  run.parts.shore.anchor = { ...SUMMIT };
  ride(run, f, events);
}

export function ride(run, f, events) {
  const h = run.hero, held = !!run.buttons?.powerHeld, press = held && !f.held;
  f.held = held;
  if (f.lift) {
    const { x, y, z } = saddle(f, run.tick), end = f.lift.since + LIFT;
    Object.assign(h, { x, y, z, top: y, on: SADDLE, fx: 0, fz: 1, vx: 0, vy: 0, vz: 0, air: 0,
      state: 'move', stateTick: 0, locked: end, still: end, safe: { ...SUMMIT } });
    if (run.tick >= end) {
      delete f.lift;
      events.push({ type: 'say', line: 'tideHealed' }, { type: 'bowl', state: 'ready', part: 'shore', ...SPOTS.bowl });
    }
    return;
  }
  // As in the forest, the story decides whether the next fire can be lit in this order.
  if (f.asked && run.lit.includes('shore')) events.push({ type: 'bowl', state: 'lit', part: 'shore', ...SPOTS.bowl });
  f.asked = false;
  if (press && !run.lit.includes('shore') && !h.air && Math.abs(h.y - CROWN.y) < 1 &&
      Math.hypot(h.x - SPOTS.bowl.x, h.z - SPOTS.bowl.z) < 1.8) {
    f.asked = true;
    events.push({ type: 'light', part: 'shore' });
  }
}
