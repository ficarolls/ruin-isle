// The Hearth: for now an empty disc of ground round a camp fire, 150 m north of the meadow's court, with warm air to
// 40 m over the fire. Its own lane builds the village on it (four-fires, group 3). Plane x/z, y up; north is -z.

import { circle } from '../../../geometry.js';

export const GROUND = 2;                  // its ground over the sea
export const HEARTH = { x: 0, z: -180, r: 24, fire: { x: 0, z: -180, r: 6 } };
export const SPOT = { x: 0, z: -160, y: GROUND, fx: 0, fz: -1 };
export const WARM = [{ x: HEARTH.fire.x, z: HEARTH.fire.z, r: HEARTH.fire.r, top: GROUND + 40, rise: 6 }];

/** Its land: the disc, or null. */
export const land = (x, z) => circle(x, z, HEARTH.x, HEARTH.z, HEARTH.r) <= 0 ? GROUND : null;
