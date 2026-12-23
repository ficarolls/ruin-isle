// The meadow as a part of the isle (see make.js for what a part gives): its land, edges, anchors, warm air and things.
import { BOUNDS, EDGES, SPOTS, land } from './land.js';
import { script } from './script.js';

export const meadow = {
  name: 'meadow',
  bounds: BOUNDS,
  reach: { x0: -84, x1: 70, z0: -162, z1: 130 },
  land, edges: EDGES,
  // The bowl's warm air blows once its fire is lit (script.js gives it then).
  warm: [],
  anchor: SPOTS.start,
  anchors: [SPOTS.start, SPOTS.court, SPOTS.ledge, SPOTS.top, SPOTS.gorge],
  from: { shore: SPOTS.shore, court: SPOTS.court, ledge: SPOTS.ledge, top: SPOTS.top, gorge: SPOTS.gorge },
  script
};
