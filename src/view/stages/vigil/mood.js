// The night of the vigil: a storm turns round the temple, the moon stands in its eye, the stone is pale and cold where
// the moon falls and warm only round the fires. Darker than day but never black: the world must carry the picture.
export const mood = {
  // The light of the moon, from high in the north-west; the moon itself stands lower, in the storm's eye.
  sun: [-.45, .72, -.53],
  sunlight: [.40, .45, .72], skylight: [.12, .125, .23], bounce: [.06, .045, .06], side: [.46, .38, .78],
  sunBands: [-.05, .18, .40, .75], fillBand: [.85, .42, -.3, .8], sunMix: [.72, .28, .55],
  rim: [2.2, -.35, .5, .7], rimShade: [.55, .15, 1.4, .3],
  horizonAway: [.05, .055, .12], horizonSun: [.08, .085, .17], horizonCurve: [.25, 1, 2],
  middleAway: [.022, .03, .075], middleSun: [.035, .045, .11], skyTop: [.008, .012, .04], skyHeights: [0, .22, .14, .85],
  haloColor: [.5, .55, .9], halo: [6, .015, 50, .03],
  aureoleColor: [.6, .65, 1], aureole: [320, 0, 0, 0], discColor: [0, 0, 0], disc: [.99999, 1],
  airDensity: [.0022, 1.3, .7, 1], airHeight: [.6, -20, 60, 0], airRay: [.02, .55, .015, 0],
  // Heavy banks round the horizon, their edges lit cold.
  clouds: {
    hot: [.06, .06, .11], hotSun: [.20, .20, .32], mid: [.03, .03, .055], midSun: [.07, .07, .12],
    dark: [.018, .018, .035], darkSun: [.03, .03, .055], cover: [.85, .75, .6], tint: [.9, .85, 1.05], blend: [.1, .3, .16, .035]
  },
  // Lightning in this storm is violet: the colour of the King's shades.
  moteColor: [1.5, .8, .4], stormColor: [.55, .38, 1.25]
};

// The storm's eye stands over the temple and the moon in it, bitten by a dark body: one picture with world-A.
export const heavens = {
  eye: { dir: [-.02, .33, -.94], angle: .85, turn: .012, hole: .2,
    lit: [.42, .40, .66], mid: [.075, .065, .17], dark: [.018, .016, .05], rim: [.8, .35, 1.6] },
  moon: { dir: [-.04, .35, -.936], size: .05, halo: 1, color: [1.35, 1.38, 1.5], bite: [.55, .28, .82] }
};
