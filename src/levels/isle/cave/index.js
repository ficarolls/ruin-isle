// The cave as a part of the isle (see make.js for what a part gives): its land of rooms, the roof over them, the deep
// water of the lake, its anchors, things and story. The Listener joins after the forest's hooks (isle-cave plan §15).
import { BOUNDS, FIXED, SPOTS, WARM, land, onFord, steep, waterAt } from './land.js';
import { caveToys } from './toys.js';
import { script } from './script.js';
import { SPEC } from './listener.js';
import './foes.js';

export const cave = {
  name: 'cave',
  bounds: BOUNDS,
  reach: { x0: BOUNDS.x0, x1: BOUNDS.x1, z0: BOUNDS.z0, z1: BOUNDS.z1 },
  land, fixed: FIXED, steep, waterAt,
  // No foe walks onto a ford: the hero on one can always turn back or fight (the blind that fly go over it).
  keepOff: (x, z, foe) => !((foe.lift ?? 0) > .5) && onFord(x, z),
  warm: [], warmOf: run => run.lit?.includes('cave') ? [WARM] : [],
  // Its fire's place by the bowl: once lit, where a lost return falls back to.
  fire: SPOTS.bowl,
  anchor: SPOTS.mouth,
  anchors: [SPOTS.trail, SPOTS.mouth, SPOTS.gallery, SPOTS.crater, SPOTS.shore, SPOTS.isleB, SPOTS.shelf, SPOTS.door, SPOTS.mine],
  // Named starts of the lab, all with the cave's own prefix (a start's name is the isle's, not the part's).
  from: { cave: SPOTS.mouth, caveTrail: SPOTS.trail, caveGallery: SPOTS.gallery, caveCrater: SPOTS.crater, caveLake: SPOTS.shore,
    caveIsle: SPOTS.isleB, caveShelf: SPOTS.shelf, caveDoor: SPOTS.door, caveMine: SPOTS.mine },
  toys: caveToys,
  script, guardians: [SPEC]
};
