// The Hearth as a part of the isle (see make.js for what a part gives).
import { BOX, SPOT, WARM, land } from './land.js';

export const hearth = {
  name: 'hearth',
  bounds: { x0: -70, x1: 70, z0: -334, z1: -158 },
  reach: BOX,
  land, warm: WARM, anchor: SPOT
};
