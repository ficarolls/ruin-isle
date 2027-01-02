/**
 * How long a load may stand still before the player is told. A first visit on a slow phone or a slow line can take
 * minutes and is well as long as it moves; only silence is a fault. So every step forward starts the time again.
 */
export function makeDeadline(limit, now, fail) {
  let furthest = 0;
  return {
    at: now + limit,
    fail,
    /** A step of the load, 0 to 1. The same value again is no step. */
    moved(value, at) {
      if (!(value > furthest)) return;
      furthest = value;
      this.at = at + limit;
    }
  };
}
