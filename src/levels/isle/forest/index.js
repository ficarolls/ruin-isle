// The forest as a part of the isle (see make.js for what a part gives): its land, trunks, decks, anchors, things,
// story and guardian. Old Antler's back is a board (src/board.js) the part keeps in its story.
import { BOUNDS, EDGES, ELDER, ELDER_RISE, FIXED, SPOTS, elderFoot, elderRise, land } from './land.js';
import { forestToys } from './toys.js';
import { downhill, WALL } from './rooms.js';
import { SPEC, script, boards, warmOf } from './script.js';

/** A slide that runs into the Elder's foot goes round it: the part of its way into the foot is taken off (else one
 *  who came down on the wings west of it stood pressed to its roots for ever). */
function roundElder(x, z, { gx, gz }) {
  const dx = x - ELDER.x, dz = z - ELDER.z, d = Math.hypot(dx, dz) || 1, ux = dx / d, uz = dz / d, into = -(gx * ux + gz * uz);
  if (into <= 0 || d > elderFoot(Math.atan2(dz, dx)) + 3) return { gx, gz };
  // Along the foot, the side the slide leaned to (or the way round to the room's middle when it points straight in).
  let tx = gx + into * ux, tz = gz + into * uz;
  if (Math.hypot(tx, tz) < .2) { tx = -uz; tz = ux; }
  const n = Math.hypot(tx, tz);
  return { gx: tx / n, gz: tz / n };
}

export const forest = {
  name: 'forest',
  bounds: BOUNDS,
  reach: { x0: BOUNDS.x0, x1: BOUNDS.x1, z0: BOUNDS.z0, z1: BOUNDS.z1 },
  land, edges: EDGES, fixed: FIXED,
  // The closed wood between the rooms (rooms.js): whoever stands on it slides down into the nearest room.
  steep: (x, z) => { if (elderRise(x, z) !== null) { const dx = x - ELDER.x, dz = z - ELDER.z, d = Math.hypot(dx, dz) || 1; return { gx: dx / d, gz: dz / d, slope: ELDER_RISE }; }
    const s = x > -140 && z > -158 ? null : downhill(x, z); return s ? { ...roundElder(x, z, s), slope: s.d < 1 ? WALL.first : WALL.slope } : null; },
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
