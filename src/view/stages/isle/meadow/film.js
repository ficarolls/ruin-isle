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

// Key shots: [second, eye at, looks to, lens, cut]. A cut key is reached by a hard cut, not travelled to.
const behind = [v(tavi.x - face.x * 2.9 + right.x * .7, tavi.y + 1.25, tavi.z - face.z * 2.9 + right.z * .7), v(tavi.x + face.x * 80 - right.x * 6, tavi.y - 4, tavi.z + face.z * 80 - right.z * 6), 44];
// The column goes up: back 6 m and a little right, bowl and fire in the left third, Tavi small in the middle, the sun
// to his right.
const wide = [v(tavi.x - face.x * 6.2 + right.x * 1.8, tavi.y + 2.1, tavi.z - face.z * 6.2 + right.z * 1.8), v(tavi.x + face.x * 70 - right.x * 14, tavi.y + 1, tavi.z + face.z * 70 - right.z * 14), 40];
// The ring of colour: up 13 m over the terrace, round to the left over his shoulder, then along with the ring at about
// 20 m, the horizon in the upper third: over the court, along the path, past the tower.
const up = [v(tavi.x - face.x * 4 + right.x * 6, tavi.y + 13, tavi.z - face.z * 4 + right.z * 6), v(-6, 18, -18), 44];
const court = [v(-16, 21, -18), v(18, -4, 12), 48];
const path = [v(-6, 21, 16), v(8, -2, 70), 48];
const tower = [v(14, 21, 40), v(36, -2, 96), 48];
// The north, from over the tower: village, forest, mountain in the morning, and the bridge building itself.
const north = [v(22, 24, 62), v(-8, 34, -260), 42];
const last = [v(tavi.x - face.x * 7 + right.x * 3.5, tavi.y + 3.2, tavi.z - face.z * 7 + right.z * 3.5), v(tavi.x + 10, tavi.y + 6, tavi.z - 70), 42, true];
// The ring runs 27.5 m a second from the bowl: the court at 8.6 s, the path at 9.6, the tower at 11.3; the eye keeps
// just behind its edge.
const KEYS = [[0, behind], [2.8, behind], [4.2, wide], [7, wide], [8, up], [8.9, court], [9.9, path], [11.4, tower], [12.8, north], [15, north], [15.01, last], [16, last]];

/** Where the eye is at second t of the film: between two keys, eased; with `calm`, the key itself (a still shot). */
export function filmShot(t, calm, out) {
  let i = 0;
  while (i < KEYS.length - 2 && t >= KEYS[i + 1][0]) i++;
  const [t0, a] = KEYS[i], [t1, b] = KEYS[i + 1], cut = b[3];
  const k = calm || cut && t < t1 ? 0 : smooth(Math.min(1, Math.max(0, (t - t0) / Math.max(.001, t1 - t0))));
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
