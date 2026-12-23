import { meadow } from './meadow/script.js';
import { temple } from './temple/script.js';
import { vigil } from './vigil/script.js';
import { isle } from './isle/index.js';
import { yard } from './isle/yard/index.js';

// `yard` is the lab's grey playground (lab: true): ?lab pages only.
export const LEVELS = { meadow, temple, vigil, isle, yard };

export const levelOf = run => LEVELS[run.level];
/** Whether a level is made of parts (the isle, or the lab's yard): what asks for the isle asks for this, never the name. */
export const isIsle = name => !!LEVELS[name]?.isle;
/** A prologue is played once, at the first launch: it may be skipped, and its end crosses the water to the shore. */
export const isPrologue = level => !!LEVELS[level]?.prologue;
