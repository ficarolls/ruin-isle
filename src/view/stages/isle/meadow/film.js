// The film of the first fire (16 s, timed by the rules: src/levels/isle/meadow/script.js FILM): where the eye stands
// and looks at each moment. Beside 03-sunrise.png: low behind Tavi's shoulder with the bowl at the left and the sun on
// the sea's edge in the middle; up and round with the ring of colour over the court, the meadow and the tower; round
// to the north for the village, the forest, the mountain and the first span of the bridge; back behind Tavi.
// With reduced motion the eye cuts between still shots instead of travelling.
import * as THREE from 'three';
import { FILM, FILM_SPOT } from '../../../../levels/isle/meadow/script.js';
import { BOWL } from '../../../../levels/isle/meadow/land.js';

const smooth = t => t * t * (3 - 2 * t);
const face = { x: -.79, z: -.61 }, right = { x: -face.z, z: face.x };
const tavi = { x: FILM_SPOT.x, y: BOWL.y, z: FILM_SPOT.z };
const v = (x, y, z) => new THREE.Vector3(x, y, z);

// Key shots: [second, eye at, looks to, lens].
const behind = [v(tavi.x - face.x * 2.9 + right.x * .7, tavi.y + 1.25, tavi.z - face.z * 2.9 + right.z * .7), v(tavi.x + face.x * 80 - right.x * 6, tavi.y - 4, tavi.z + face.z * 80 - right.z * 6), 44];
const closer = [v(tavi.x - face.x * 2.3 + right.x * .6, tavi.y + 1.2, tavi.z - face.z * 2.3 + right.z * .6), v(tavi.x + face.x * 80 - right.x * 5, tavi.y - 1, tavi.z + face.z * 80 - right.z * 5), 40];
const rise = [v(BOWL.x + 6, BOWL.y + 4.5, BOWL.z + 8), v(-6, 10, -10), 46];
const over = [v(BOWL.x + 12, BOWL.y + 1.5, BOWL.z + 16), v(20, 14, 70), 46];
const north = [v(BOWL.x + 8, BOWL.y + 4, BOWL.z + 10), v(10, 30, -360), 40];
const KEYS = [[0, behind], [3.5, behind], [7, closer], [9.4, rise], [11.6, over], [13.2, north], [15, north], [16, behind]];

/** Where the eye is at second t of the film: between two keys, eased; with `calm`, the key itself (a still shot). */
export function filmShot(t, calm, out) {
  let i = 0;
  while (i < KEYS.length - 2 && t >= KEYS[i + 1][0]) i++;
  const [t0, a] = KEYS[i], [t1, b] = KEYS[i + 1], k = calm ? 0 : smooth(Math.min(1, Math.max(0, (t - t0) / Math.max(.001, t1 - t0))));
  out.at.copy(a[0]).lerp(b[0], k);
  out.to.copy(a[1]).lerp(b[1], k);
  out.lens = a[2] + (b[2] - a[2]) * k;
  return out;
}

/** Writes the film's eye into the rig while the meadow's film runs; gives the eye back over its last half second. */
export function filmToRig(run, rig, calm) {
  const story = run.part === 'meadow' ? run.story : null;
  if (story?.bowl !== 'film') {
    if (rig.shot.film) { rig.shot.on = 0; rig.shot.free = false; rig.shot.film = false; }
    return;
  }
  const t = story.film / 60;
  filmShot(t, calm, rig.shot);
  rig.shot.on = Math.min(1, t / .6, (FILM.long / 60 - t) / .5);
  rig.shot.free = true;
  rig.shot.film = true;
}
