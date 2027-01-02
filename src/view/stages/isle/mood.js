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

// Two fires: a white-gold sun 65° up in the south, with short, sharp shadows and little haze.
const noon = {
  ...morning,
  sun: [0, .9063, .4226],
  sunlight: [1.13, 1.07, .95], skylight: [.32, .44, .64], bounce: [.24, .23, .22],
  sunBands: [.02, .10, .50, .68], rimShade: [.5, .15, .60, .35], shadowRadius: .75, shadowFill: .79,
  horizonAway: [.28, .52, .86], horizonSun: [.48, .66, .96], horizonCurve: [.35, 1, 4],
  middleAway: [.075, .29, .76], middleSun: [.15, .43, .89], skyTop: [.018, .095, .43],
  haloColor: [.98, .91, .72], halo: [24, .025, 170, .20], aureole: [640, .46, 0, 0],
  discColor: [3.6, 3.38, 2.85], disc: [.99962, .99982],
  airDensity: [.0010, 2.6, .36, 1],
  clouds: { ...morning.clouds, tint: [.84, .94, 1.12], blend: [.22, .32, .16, .055] },
  sea: { deep: [.016, .135, .29], shoal: [.055, .43, .57], clear: [.31, .67, .68], glint: [2.3, 2, 1.55], foam: [.85, .98, 1.05] }
};

// Three fires: a low western sun and long cool shadows under gold, crimson and violet.
const sunset = {
  ...morning,
  sun: [-.997, .080, 0],
  sunlight: [1.62, .88, .42], skylight: [.19, .22, .43], bounce: [.12, .13, .24], side: [.54, .32, -.72],
  sunBands: [-.09, .075, .34, .63], rim: [2.5, -.35, .53, .9], rimShade: [.62, .17, 1.12, .36],
  shadowFill: .65, shadowRadius: 1.25, sunsetBands: 1,
  horizonAway: [.43, .24, .43], horizonSun: [1.23, .62, .25], horizonCurve: [.28, 1, 3],
  middleAway: [.19, .12, .34], middleSun: [.51, .17, .37], skyTop: [.057, .031, .17], skyHeights: [0, .19, .12, .59],
  haloColor: [1, .44, .18], halo: [9, .035, 150, .26],
  aureoleColor: [1, .68, .29], aureole: [370, .68, 0, 0], discColor: [4.5, 3.05, 1.26], disc: [.9979, .99825],
  airDensity: [.0026, 1.7, .55, 1],
  clouds: { ...morning.clouds, tint: [.92, .42, .57], blend: [.18, .44, .25, .05] },
  sea: { deep: [.030, .053, .123], shoal: [.099, .19, .30], clear: [.28, .31, .39], glint: [3.15, 1.73, .49], foam: [.73, .61, .62] },
  seaRoad: 1.5, night: [0, 0, .43, 0]
};

// Four fires: the same key light comes from the moon in the east. Blue fill keeps faces and edges readable.
const night = {
  ...morning,
  sun: [.88, .42, -.22],
  sunlight: [.32, .43, .63], skylight: [.18, .21, .25], bounce: [.10, .12, .18], side: [.55, .34, .75],
  sunMix: [.65, .35, .60], rim: [2.4, -.35, .53, .8], rimShade: [.60, .17, 1.18, .48],
  horizonAway: [.021, .038, .085], horizonSun: [.035, .061, .13], horizonCurve: [.28, 1, 3],
  middleAway: [.010, .021, .060], middleSun: [.023, .042, .10], skyTop: [.004, .010, .033], skyHeights: [0, .20, .14, .72],
  haloColor: [.44, .63, 1], halo: [12, .026, 155, .085], aureole: [320, 0, 0, 0], discColor: [0, 0, 0],
  airDensity: [.0021, 1.65, .58, 1],
  clouds: { ...morning.clouds, blend: [.18, .28, .20, .045] },
  sea: { deep: [.008, .020, .053], shoal: [.021, .063, .115], clear: [.057, .12, .19], glint: [.36, .53, .82], foam: [.23, .34, .50] },
  moteColor: [1.0, .72, .40], night: [1, 1, 1, 0]
};

// After the end: the real sun rises in the east through clean rose and gold.
const dawn = {
  ...morning,
  sun: [.92, .285, -.27],
  sunlight: [1.07, .87, .66], skylight: [.57, .57, .66], bounce: [.43, .41, .39],
  fillBand: [1, .15, -.5, .84], sunMix: [.50, .19, .72], rimShade: [.5, .16, .68, .67], shadowRadius: 2.2,
  horizonAway: [.68, .58, .68], horizonSun: [1.13, .86, .66], horizonCurve: [.27, 1, 2.7],
  middleAway: [.40, .54, .75], middleSun: [.83, .57, .62], skyTop: [.14, .31, .60], skyHeights: [0, .19, .14, .71],
  haloColor: [1, .78, .54], halo: [13, .035, 160, .19], aureole: [540, .55, 0, 0],
  discColor: [3.7, 3.28, 2.37], disc: [.99937, .99965],
  airDensity: [.00085, 2.35, .39, 1],
  clouds: { ...morning.clouds, tint: [1.06, .86, .90], blend: [.39, .35, .21, .06] },
  sea: { deep: [.018, .12, .22], shoal: [.068, .37, .48], clear: [.37, .63, .64], glint: [2.15, 1.74, 1.13], foam: [.86, .92, .94] },
  seaRoad: .18, stormEye: 0, night: [0, 0, .22, 0]
};

export const NIGHT_MOON = { dir: night.sun, size: .044, halo: 2.2, color: [1.28, 1.52, 1.95] };
export const HOURS = [stuck, morning, noon, sunset, night, dawn];
