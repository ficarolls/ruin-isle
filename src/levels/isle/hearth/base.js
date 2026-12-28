// The Hearth's few base numbers, read by its land, its village and its shell: its ground over the sea, the square's
// middle with its camp fire, where one stands again in it, and the warm air over the fire to 40 m (always there: build.md
// 1, the land's own). Plane x/z, y up; north is -z.

export const GROUND = 2;                  // its ground over the sea
export const HEARTH = { x: 0, z: -180, r: 24, fire: { x: 0, z: -180, r: 6 } };
export const SPOT = { x: 0, z: -160, y: GROUND, fx: 0, fz: -1 };
export const WARM = [{ x: HEARTH.fire.x, z: HEARTH.fire.z, r: HEARTH.fire.r, top: GROUND + 40, rise: 6 }];

