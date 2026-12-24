// The isle's meadow plays the one shore scene of the game (src/view/stages/meadow/shore.js, shared with the prologue's
// stage): only what differs comes from here, the isle's own first hour as its light.
import { makeLook, makeShore as shore } from '../../../meadow/shore.js';
import { HOURS } from '../../mood.js';

export { SHORE_LONG } from '../../../meadow/shore.js';

export const makeShore = (kit, file) => shore(kit, file, makeLook(), { mood: HOURS[0] });
