import { ground as meadow } from './meadow/land.js';
import { ground as temple } from './temple/land.js';
import { ground as vigil } from './vigil/land.js';

export const grounds = { meadow, temple, vigil };

export const groundOf = run => grounds[run.level];
