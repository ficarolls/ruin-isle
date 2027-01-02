import { summit } from './summit/index.js';
import { meadow } from './meadow/script.js';
import { vigil } from './vigil/script.js';
import { isle } from './isle/index.js';
import { yard } from './isle/yard/index.js';

// Read through getters: the rules' modules import each other in a ring (enemies, arsenal, the levels), and a level is
// asked for only once everything has loaded. `yard` is the lab's grey playground (lab: true): ?lab pages only.
// A test may set a level in their place (a small isle, a playground); a level it sets is read before the built one.
const set = {};
export const LEVELS = {
  get summit() { return summit; },
  get meadow() { return set.meadow ?? meadow; }, set meadow(level) { set.meadow = level; },
  get vigil() { return set.vigil ?? vigil; }, set vigil(level) { set.vigil = level; },
  get isle() { return set.isle ?? isle; }, set isle(level) { set.isle = level; },
  get yard() { return set.yard ?? yard; }, set yard(level) { set.yard = level; }
};

export const levelOf = run => LEVELS[run.level];
/** Whether a level is made of parts (the isle, or the lab's yard): what asks for the isle asks for this, never the name. */
export const isIsle = name => !!LEVELS[name]?.isle;
/** A prologue is played once, at the first launch: it may be skipped, and its end crosses the water to the shore. */
export const isPrologue = level => !!LEVELS[level]?.prologue;
