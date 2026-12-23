// The isle's hours, one per count of fires (world.md, "Один день за один час"). One sky for the whole isle; the
// stage names the one the run wants and the view blends to it in 8 s. The yard keeps the clear morning it was made in.
import { mood as meadow } from '../meadow/mood.js';

/** The yard's light: the meadow's clear morning, a higher sun from the south-west. */
export const mood = {
  ...meadow,
  sun: [-.55, .62, .56],
  airDensity: [.0034, 1.25, .92, 1]
};

// No fire yet: a dawn stuck on the edge of the sea. The sun lies on the water in the north-west and does not rise;
// the light is low and rose, the air thick and pale, the sky above it bruised violet. Beautiful, not alive.
const stuck = {
  ...meadow,
  sun: [-.78, .045, -.62],
  sunlight: [1.18, .70, .58], skylight: [.40, .40, .56], bounce: [.36, .30, .36], side: [.6, .3, .74],
  sunBands: [-.06, .14, .40, .74], fillBand: [.92, .30, -.4, .8], sunMix: [.62, .26, .66],
  rim: [2.6, -.4, .5, .8], rimShade: [.6, .2, 1.05, .4],
  horizonAway: [.52, .44, .60], horizonSun: [1.32, .66, .46], horizonCurve: [.30, 1, 2.4],
  middleAway: [.30, .30, .50], middleSun: [.76, .54, .60], skyTop: [.10, .11, .26], skyHeights: [0, .16, .10, .80],
  haloColor: [1, .48, .30], halo: [6, .16, 40, .42],
  aureoleColor: [1, .62, .44], aureole: [260, 1.1, 0, 0], discColor: [2.6, 1.5, .9], disc: [.99905, .99950],
  airDensity: [.0064, 1.15, .86, 1], airHeight: [.62, 0, 70, 0], airRay: [.02, .55, .02, 0],
  clouds: {
    hot: [.96, .70, .70], hotSun: [1.6, .92, .66], mid: [.56, .50, .66], midSun: [.98, .62, .58],
    dark: [.30, .30, .48], darkSun: [.54, .40, .50], cover: [.70, .60, .52], tint: [.92, .88, 1], blend: [.16, .42, .16, .03]
  },
  sea: { deep: [.035, .07, .14], shoal: [.16, .26, .34], clear: [.36, .42, .48], glint: [1.7, .95, .66], foam: [.92, .86, .9] },
  moteColor: [1.3, .9, .8], stormColor: [.52, .46, 1.1]
};

// One fire: the sun has risen. A clear, young morning over a living island.
const morning = {
  ...meadow,
  sun: [-.70, .34, -.62],
  airDensity: [.0046, 1.25, .92, 1]
};

export const HOURS = [stuck, morning, morning, morning, morning, morning];
