import { ground as meadow } from './meadow/land.js';
import { ground as temple } from './temple/land.js';
import { ground as vigil } from './vigil/land.js';

export const grounds = { meadow, temple, vigil };

export const groundOf = run => grounds[run.level];

/** A step up to this height is walked, and a drop down to it too; more is a jump or a fall. */
export const STEP_UP = .5;

/**
 * The support under (x, z) for feet at height y: `{ y, id, move }`, or null when there is none.
 * A ground with platforms answers itself with the highest support not above y + STEP_UP; `id` names it (0 is the land)
 * and `move` is how far it carried its riders this tick, `{ x, y, z }`, or null for a support that stands still.
 * An old place has one support, its land, everywhere but over its holes, whatever the height.
 */
export function floor(run, x, z, y) {
  const ground = groundOf(run);
  if (ground.floor) return ground.floor(x, z, y, run);
  return ground.hole(x, z, run) ? null : { y: ground.height(x, z), id: 0, move: null };
}
