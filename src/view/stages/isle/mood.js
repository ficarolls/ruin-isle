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
  // Cold hour: slate land, a deep blue-violet storm sky, one small warm sun low on the left (seen looking north).
  sun: [-.80, .055, -.60],
  sunlight: [1.02, .66, .50], skylight: [.27, .31, .50], bounce: [.17, .17, .26], side: [.55, .3, .78],
  sunBands: [-.04, .16, .42, .76], fillBand: [.95, .28, -.4, .8], sunMix: [.66, .26, .6],
  rim: [2.4, -.4, .5, .8], rimShade: [.62, .2, 1.1, .4],
  horizonAway: [.22, .26, .44], horizonSun: [.74, .40, .32], horizonCurve: [.86, 1, 8],
  middleAway: [.10, .115, .26], middleSun: [.22, .18, .32], skyTop: [.025, .03, .10], skyHeights: [0, .12, .06, .62],
  haloColor: [1, .5, .28], halo: [18, .05, 220, .5],
  aureoleColor: [1, .62, .40], aureole: [900, 1.2, 0, 0], discColor: [3.2, 1.9, 1.05], disc: [.99955, .99975],
  // The haze begins behind the ruin: crisp near, pale blue far, in clear steps.
  airDensity: [.0058, 2.1, .78, 1], airHeight: [.6, 0, 70, 0], airRay: [.02, .55, .02, 0],
  clouds: {
    hot: [.50, .50, .66], hotSun: [1.15, .68, .50], mid: [.25, .25, .42], midSun: [.50, .36, .46],
    dark: [.08, .08, .19], darkSun: [.22, .17, .28], cover: [.76, .66, .58], tint: [.40, .38, .56], blend: [.06, .22, .16, .03]
  },
  sea: { deep: [.02, .045, .10], shoal: [.08, .15, .22], clear: [.22, .27, .36], glint: [1.6, .85, .55], foam: [.70, .72, .82] },
  moteColor: [1.2, .8, .7], stormColor: [.42, .36, 1.0]
};

// One fire: the sun has risen. A clear, young morning over a living island: blue sky, low gold light, crisp air,
// the far land in light blue.
const morning = {
  ...meadow,
  sun: [-.72, .30, -.62],
  sunlight: [1.55, 1.18, .80], skylight: [.40, .52, .74], bounce: [.36, .34, .30], side: [.5, .4, .76],
  horizonAway: [.44, .60, .86], horizonSun: [.95, .80, .62], horizonCurve: [.6, 1, 6],
  middleAway: [.22, .42, .80], middleSun: [.42, .56, .80], skyTop: [.05, .17, .50], skyHeights: [0, .12, .06, .55],
  haloColor: [1, .72, .40], halo: [10, .05, 120, .22], discColor: [3.4, 2.7, 1.8], disc: [.99945, .9997],
  // Full colour near and in the middle distance; the air begins at about 150 m and gathers far off.
  airDensity: [.0016, 2.6, .55, 1], airHeight: [.5, 0, 70, 0],
  clouds: { ...meadow.clouds, hot: [.96, .94, .94], hotSun: [1.6, 1.3, .96], mid: [.62, .68, .84], dark: [.40, .47, .66], cover: [.50, .38, .30], tint: [1, 1, 1] },
  // Foam a little green-blue, never paper white.
  sea: { deep: [.01, .07, .18], shoal: [.06, .34, .44], clear: [.32, .58, .58], glint: [2.4, 1.8, .9], foam: [.80, .92, .92] }
};

export const HOURS = [stuck, morning, morning, morning, morning, morning];
