import { meadow } from './meadow/script.js';
import { temple } from './temple/script.js';
import { vigil } from './vigil/script.js';
import { isle } from './isle/index.js';

export const LEVELS = { meadow, temple, vigil, isle };

export const levelOf = run => LEVELS[run.level];
/** A prologue is played once, at the first launch: it may be skipped, and its end crosses the water to the shore. */
export const isPrologue = level => !!LEVELS[level]?.prologue;
