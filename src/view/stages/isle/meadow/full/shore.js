// The shore after the night in the isle's meadow: the prologue's own scene (view/stages/meadow/shore.js), one scene
// for both, in the isle's ground, its temple and its first hour (the stuck dawn the player then walks in).
import { height } from './land.js';
import { PLACES } from '../../../../../levels/isle/meadow/land.js';
import { HOURS } from '../../mood.js';
import { makeLook, makeShore as shoreOf } from '../../../meadow/shore.js';

export { SHORE_LONG, makeLook } from '../../../meadow/shore.js';
export const makeShore = (kit, file, look = makeLook()) => shoreOf(kit, file, look, { height, temple: PLACES.temple, mood: HOURS[0] });
