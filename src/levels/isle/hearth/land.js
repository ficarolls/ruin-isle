// The Hearth: for now its plain plateau in the middle of the isle's body (body.js), flat round a camp fire 150 m
// north of the meadow's court, with warm air to 40 m over the fire. Its own lane builds the village on it
// (four-fires, group 3). Plane x/z, y up; north is -z.

import { body, drawnBody } from '../body.js';

export const GROUND = 2;                  // its ground over the sea
export const HEARTH = { x: 0, z: -180, r: 24, fire: { x: 0, z: -180, r: 6 } };
export const SPOT = { x: 0, z: -160, y: GROUND, fx: 0, fz: -1 };
export const WARM = [{ x: HEARTH.fire.x, z: HEARTH.fire.z, r: HEARTH.fire.r, top: GROUND + 40, rise: 6 }];

/** Its land: the plateau, or null over the sea and out of its box (the black walls of the parts beside it). The box
 *  meets those walls (far/index.js, at x ±72): a strip between them was drawn ground with no floor, a hole one fell in. */
export const BOX = { x0: -72, x1: 72, z0: -334, z1: -156 };
export function land(x, z) {
  if (x < BOX.x0 || x > BOX.x1 || z < BOX.z0 || z > BOX.z1) return null;
  // Where the body is land, its floor is the drawn grid's (body.js drawnBody): the feet stand on what is drawn.
  if (body(x, z) === null) return null;
  const y = drawnBody(x, z);
  return y < -.3 ? null : y;
}
