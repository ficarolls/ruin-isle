// Height on top of the plane: two things touch only when they overlap in height too.
// A thing without heights spans every height, so old places, whose bodies and marks have none, stay flat as before.

/** A blow of the hero reaches from this far under his feet to this far above them. */
export const BLOW = { below: .5, above: 2.2 };
/** A fire burns up to this far above its own floor. */
export const FIRE = 1.5;
/** A step up to this height is walked, and a drop down to it too; more is a jump or a fall. */
export const STEP_UP = .5;
/** How tall a body is when it does not say. */
export const TALL = 1.8;

/**
 * The heights a thing fills, as [low, high].
 * A mark or a solid gives `low` and `high`; a body gives its feet `y` and `tall`; one with neither fills every height.
 */
export function span(thing) {
  if (thing.low !== undefined || thing.high !== undefined) return [thing.low ?? -Infinity, thing.high ?? Infinity];
  if (thing.tall !== undefined && thing.y !== undefined) return [thing.y, thing.y + thing.tall];
  return [-Infinity, Infinity];
}

/** Whether two things share some height. Touching ends count. */
export function overlap(a, b) {
  const [a0, a1] = span(a), [b0, b1] = span(b);
  return a0 <= b1 && b0 <= a1;
}

/** The heights a blow fills when it starts from feet at `y`. */
export const blowSpan = y => ({ low: y - BLOW.below, high: y + BLOW.above });

/** The heights a fire fills over its floor at `y`. */
export const fireSpan = y => ({ low: y, high: y + FIRE });
