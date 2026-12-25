// The Hearth's things that break (src/toys.js): the barrels, pots, woodpiles and the cart that isle-crag's hearth.glb
// stands round the square (its `breakable-<what>-<n>` nodes, here by the same places). Ids 1000 and up (IDS).
import { GROUND, land } from './land.js';

/** From the file's nodes: kind, x, z. A woodpile and the cart break as wood, the size of a crate. */
const FROM_FILE = [
  ['barrel', 15.25, -188.38], ['pot', 15.6, -186.83], ['barrel', 15.6, -171.42], ['pot', 14.97, -169.84],
  ['barrel', -11.98, -167.24], ['pot', -14.2, -167.34], ['barrel', -17.05, -184.38], ['pot', -16.6, -185.9],
  ['barrel', -7.2, -195.3], ['pot', -5.77, -196.17], ['crate', 13.87, -168.53], ['crate', -14.56, -169.42], ['crate', -9.97, -165.6]
];
export const NAMES = ['barrel-1', 'pot-1', 'barrel-2', 'pot-2', 'barrel-3', 'pot-3', 'barrel-4', 'pot-4', 'barrel-5', 'pot-5', 'woodpile-1', 'woodpile-2', 'cart-1'];
// On the land where each stands (the square is not quite flat); a few moved off the house walls (three pots stood
// inside the walls' solids since the houses are boxes on their drawn walls).
export const THINGS = FROM_FILE.map(([kind, x, z], i) => ({ id: 1000 + i, kind, x, z, y: land(x, z) ?? GROUND }));

export const hearthToys = { things: THINGS, fields: [], water: [], bounds: { x0: -70, x1: 70, z0: -336, z1: -156 } };
