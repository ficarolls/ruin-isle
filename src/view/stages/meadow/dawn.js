// First light on the shore (scene-6-morning.png): a low sun in the east, pink and gold, long soft light, a calm sea
// and a wide pale sky. The shore scene and the menu after it hold it; the day comes back when the player takes Tavi.
import { mood } from './mood.js';

export const dawn = {
  ...mood,
  sun: [.80, .15, -.22],
  sunlight: [1.38, .98, .84], skylight: [.44, .40, .58], bounce: [.46, .34, .38], side: [.62, .40, .70],
  horizonAway: [.98, .66, .74], horizonSun: [1.42, .86, .50], middleAway: [.62, .58, .82], middleSun: [1.02, .78, .70], skyTop: [.26, .30, .62],
  haloColor: [1, .58, .36], aureoleColor: [1, .70, .52],
  airDensity: [.0066, 1.25, .92, 1],
  clouds: { ...mood.clouds, tint: [1.12, .9, .98] },
  sea: { ...mood.sea, deep: [.06, .16, .26], shoal: [.20, .46, .50], glint: [2.1, 1.35, .95], foam: [1.16, .96, .96] }
};
