// The night of the vigil: a storm turns round the temple, the moon stands in its eye, the stone is pale and cold where
// the moon falls and warm only round the fires. Darker than day but never black: the world must carry the picture.
export const mood = {
  // The light of the moon, from high in the north-west; the moon itself stands lower, in the storm's eye.
  sun: [-.45, .72, -.53],
  sunlight: [.40, .45, .72], skylight: [.12, .125, .23], bounce: [.06, .045, .06], side: [.46, .38, .78],
  sunBands: [-.05, .18, .40, .75], fillBand: [.85, .42, -.3, .8], sunMix: [.72, .28, .55],
  rim: [2.2, -.35, .5, .7], rimShade: [.55, .15, 1.4, .3],
  horizonAway: [.022, .028, .062], horizonSun: [.03, .036, .078], horizonCurve: [.25, 1, 2],
  middleAway: [.008, .012, .034], middleSun: [.012, .017, .046], skyTop: [.003, .005, .016], skyHeights: [0, .22, .14, .85],
  haloColor: [.5, .55, .9], halo: [6, .015, 50, .03],
  aureoleColor: [.6, .65, 1], aureole: [320, 0, 0, 0], discColor: [0, 0, 0], disc: [.99999, 1],
  airDensity: [.0016, 1.3, .6, 1], airHeight: [.6, -20, 60, 0], airRay: [.02, .55, .015, 0],
  // Heavy banks round the horizon, their edges lit cold.
  clouds: {
    hot: [.022, .026, .052], hotSun: [.08, .095, .17], mid: [.012, .015, .034], midSun: [.03, .036, .07],
    dark: [.006, .008, .018], darkSun: [.012, .014, .03], cover: [.85, .75, .6], tint: [.9, .85, 1.05], blend: [.1, .3, .16, .035]
  },
  // Lightning in this storm is violet: the colour of the King's shades.
  moteColor: [1.5, .8, .4], stormColor: [.55, .38, 1.25]
};

// The storm's eye stands over the temple and the moon in it, bitten by a dark body: one picture with world-A.
export const heavens = {
  // Soft heavy masses that wind in round the eye, lit from inside where they curl over it; violet comes only with lightning.
  eye: { dir: [-.02, .335, -.942], angle: .72, turn: .01, hole: .17,
    lit: [.38, .42, .62], mid: [.014, .018, .042], dark: [.004, .006, .016], rim: [.16, .2, .36] },
  // Nearly full, one bite out of its upper right: just over the temple.
  moon: { dir: [-.02, .335, -.942], size: .072, halo: 1.2, color: [1.45, 1.47, 1.55], bite: [.78, .42, .62] }
};
