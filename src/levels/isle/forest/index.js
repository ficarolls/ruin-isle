// The forest as a part of the isle (see make.js for what a part gives): its land, trunks, decks, anchors, things,
// story and guardian. Old Antler's back is a board (src/board.js) the part keeps in its story.
import { BOUNDS, EDGES, FIXED, SPOTS, land } from './land.js';
import { forestToys } from './toys.js';
import { downhill, WALL } from './rooms.js';
import { SPEC, script, boards, warmOf } from './script.js';

export const forest = {
  name: 'forest',
  bounds: BOUNDS,
  reach: { x0: BOUNDS.x0, x1: BOUNDS.x1, z0: BOUNDS.z0, z1: BOUNDS.z1 },
  land, edges: EDGES, fixed: FIXED,
  // The closed wood between the rooms (rooms.js): whoever stands on it slides down into the nearest room.
  steep: (x, z) => { const s = x > -140 && z > -158 ? null : downhill(x, z); return s ? { gx: s.gx, gz: s.gz, slope: s.d < 1 ? WALL.first : WALL.slope } : null; },
  boards,
  warm: [], warmOf,
  anchor: SPOTS.entry,
  // Its fire's place: once lit, where a lost return from the sea, the end of a memory and the warm air come back to (by his bed).
  fire: SPOTS.glade,
  anchors: [SPOTS.entry, SPOTS.hall, SPOTS.riddle, SPOTS.ember, SPOTS.thicket, SPOTS.glade, SPOTS.door, SPOTS.elder, SPOTS.well, SPOTS.crown],
  from: { forest: SPOTS.entry, hall: SPOTS.hall, riddle: SPOTS.riddle, ember: SPOTS.ember, glade: SPOTS.glade, elder: SPOTS.elder, crown: SPOTS.crown },
  toys: forestToys,
  script, guardians: [SPEC]
};
