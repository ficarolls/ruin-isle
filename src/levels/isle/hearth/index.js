// The Hearth as a part of the isle (see make.js for what a part gives).
import { HEARTH, SPOT, WARM, land } from './land.js';

export const hearth = {
  name: 'hearth',
  bounds: { x0: -70, x1: 70, z0: -334, z1: -158 },
  reach: { x0: HEARTH.x - HEARTH.r, x1: HEARTH.x + HEARTH.r, z0: HEARTH.z - HEARTH.r, z1: HEARTH.z + HEARTH.r },
  land, warm: WARM, anchor: SPOT
};
