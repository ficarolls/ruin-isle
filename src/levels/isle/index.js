// The isle: one open place made of parts (make.js). A new part is one import and one name in `parts` below; its record
// says all the rules need of it, and its pictures stand in src/view/stages/isle/<part>/.

import { makeIsle, newPart } from './make.js';
import { meadow } from './meadow/index.js';
import { hearth } from './hearth/index.js';
import { summit } from './far/index.js';
import { shore } from './shore/index.js';
import { cave } from './cave/index.js';
import { forest } from './forest/index.js';
import { terrace } from './terrace/index.js';
import { huntRules } from '../../hunt.js';

export { newPart };

/** The parts in the order of the story; the yard is a grey playground for tests and the lab, never met by players. */
export const PARTS = ['meadow', 'hearth', 'forest', 'cave', 'shore', 'summit', 'yard', 'terrace'];

/** Ids of things in each part, so a kept id never moves from one part to another. */
export const IDS = {
  meadow: [1, 999], hearth: [1000, 1999], forest: [2000, 2999], cave: [3000, 3999],
  shore: [4000, 4999], summit: [5000, 5999], yard: [9000, 9999], terrace: [6000, 6999]
};

export const partOfId = id => PARTS.find(part => id >= IDS[part][0] && id <= IDS[part][1]) ?? null;

// The hunt of the King's hand (src/hunt.js) ends in the Hearth's circle of light, not at the first step in the Hearth.
export const isle = makeIsle({ name: 'isle', parts: [meadow, hearth, forest, cave, shore, summit, terrace], first: 'meadow', extra: { hunt: huntRules } });
