// The Hearth's land: the isle's body round it (body.js), and on it what nothing stands over: the plinths of the houses
// and the tower with their stairs, the walled garden's walls (shell.js). Roofs and the belfry are boards (shell.js).
// Plane x/z, y up; north is -z.

import { BANK, body, drawnBody } from '../body.js';
import { GROUND, HEARTH, SPOT, WARM } from './base.js';
import { GARDEN, SHELLS, TOWER_SHELL, gardenLand } from './shell.js';
import { inBoxFrame } from '../../../geometry.js';
import { HOUSES, PAVING, SEATS, SQUARE } from './village.js';

export { GROUND, HEARTH, SPOT, WARM };

const inRect = (r, a, f, margin) => a >= r.a0 - margin && a <= r.a1 + margin && f >= r.f0 - margin && f <= r.f1 + margin;
const frameOf = ({ x, z, yaw }) => ({ x, z, turn: yaw, cs: Math.cos(yaw), sn: Math.sin(yaw) });
const BUILT = [...HOUSES.map((h, i) => ({ frame: frameOf(h), rects: [SHELLS[i].plinth, ...SHELLS[i].stairs].filter(Boolean) })),
  { frame: frameOf(TOWER_SHELL.frame), rects: [TOWER_SHELL.plinth, ...TOWER_SHELL.stairs] }];
const gardenFrame = frameOf(GARDEN), openGarden = gardenLand(true), shutGarden = gardenLand();
const REACH = 9;
/** The highest built top at (x, z): a plinth, a stair, a garden wall; null where none is. The garden's west wall
 *  keeps a gap: its cracked stone is a thing of the rules (toys.js) while it stands. */
export function built(x, z, open = true, margin = 0) {
  let top = null;
  for (const b of BUILT) {
    if (Math.abs(x - b.frame.x) > REACH || Math.abs(z - b.frame.z) > REACH) continue;
    const [a, f] = inBoxFrame(b.frame, x, z);
    for (const r of b.rects) if (inRect(r, a, f, margin) && (top === null || r.top > top)) top = r.top;
  }
  if (Math.abs(x - GARDEN.x) < REACH && Math.abs(z - GARDEN.z) < REACH) {
    const [a, f] = inBoxFrame(gardenFrame, x, z);
    for (const r of open ? openGarden : shutGarden) if (inRect(r, a, f, margin) && (top === null || r.top > top)) top = r.top;
  }
  return top;
}

/** Its land: the plateau, or null over the sea and out of its box (the black walls of the parts beside it). The box
 *  meets those walls (far/index.js, at x ±72): a strip between them was drawn ground with no floor, a hole one fell in. */
export const BOX = { x0: -72, x1: 72, z0: -334, z1: -156 };
export function land(x, z) {
  if (x < BOX.x0 || x > BOX.x1 || z < BOX.z0 || z > BOX.z1) return null;
  // Where the body is land, its floor is the drawn grid's (body.js drawnBody): the feet stand on what is drawn.
  // The bank down to the shore (body.js BANK) is land to the seam, also where the smooth body is sea.
  const onBank = z < BANK.z + 6 && x >= BANK.x0 - 1 && x <= BANK.x1 + 2;
  if (!onBank && body(x, z) === null) return null;
  // The square: its paving and the two low steps down to the ring round the fire.
  const r = Math.hypot(x - SQUARE.x, z - SQUARE.z);
  if (r < SQUARE.r) {
    const floor = PAVING.steps.reduce((y, s) => r < s.r ? s.y : y, PAVING.y);
    // The sitting stones round the fire: lower than a step, sat on and walked over.
    const seat = SEATS.find(s => Math.hypot(x - s.x, z - s.z) < s.r);
    return seat ? floor + seat.h : floor;
  }
  const y = drawnBody(x, z);
  if (y < -.3) return null;
  const top = built(x, z);
  return top !== null && top > y ? top : y;
}
