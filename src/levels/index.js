import { meadow } from './meadow/script.js';
import { vigil } from './vigil/script.js';

// Read through getters: the rules' modules import each other in a ring (enemies, arsenal, the levels), and a level is
// asked for only once everything has loaded.
export const LEVELS = { get meadow() { return meadow; }, get vigil() { return vigil; } };

export const levelOf = run => LEVELS[run.level];
/** A prologue is played once, at the first launch: it may be skipped, and its end crosses the water to the shore. */
export const isPrologue = level => !!LEVELS[level]?.prologue;
