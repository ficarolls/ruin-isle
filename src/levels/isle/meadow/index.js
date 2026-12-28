// The meadow as a part of the isle (see make.js for what a part gives): its land, edges, anchors, warm air and things.
import { BOUNDS, BOWL_WARM, EDGES, SPOTS, WADE, cragSteep, land } from './land.js';
import { body } from '../body.js';

/** The isle's two arms round the meadow (body.js) are the meadow's land too: one reaches them by the cloak. */
const arms = (x, z) => {
  if (z < -158 || x > -84 && x < 66) return null;
  const y = body(x, z);
  return y === null || y < WADE ? null : y;
};
const withArms = (x, z) => land(x, z) ?? arms(x, z);
import { script } from './script.js';
import { meadow as toys } from './toys.js';
import { WATCHER } from './watcher.js';
import { HEARTH } from '../hearth/base.js';

// A quarter turn short of straight at it: the eye then stands clear of the parapet's stones, the hero, the lit bowl and
// the village all in the picture (straight at it, a stone hid him).
const toHearth = (x, z) => { const a = Math.atan2(HEARTH.x - x, HEARTH.z - z) - 25 * Math.PI / 180; return { fx: Math.sin(a), fz: Math.cos(a) }; };

export const meadow = {
  name: 'meadow',
  bounds: BOUNDS,
  reach: { x0: -260, x1: 260, z0: -162, z1: 130 },
  land: withArms, edges: EDGES, steep: cragSteep,
  // The bowl's warm air blows once its fire is lit.
  warm: [], warmOf: run => run.lit?.includes('meadow') ? [BOWL_WARM] : [],
  anchor: SPOTS.start,
  // Its fire's place on the crag's top: once lit, where a lost return from the sea ends.
  fire: SPOTS.top,
  // Standing again on the crag's top once its fire burns: toward the Hearth, the way of the first flight (a returning
  // player saw only a parapet stone, the hero hidden behind it).
  faceAt: (run, x, z) => run.lit?.includes('meadow') && Math.hypot(x - SPOTS.top.x, z - SPOTS.top.z) < 4 ? toHearth(x, z) : null,
  anchors: [SPOTS.start, SPOTS.court, SPOTS.ledge, SPOTS['rest-low'], SPOTS['rest-south'], SPOTS['rest-west'], SPOTS.top, SPOTS.gorge],
  from: { shore: SPOTS.shore, court: SPOTS.court, ledge: SPOTS.ledge, top: SPOTS.top, gorge: SPOTS.gorge },
  script, toys, guardians: [WATCHER]
};
