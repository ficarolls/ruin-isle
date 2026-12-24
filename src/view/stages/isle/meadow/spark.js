// The eye of the first meeting with Flick (the shore, scene 1): out of the player's hand it travels in .4 s to a near
// shot from the front, his face, the shard's break and the lantern at his hip in one picture, holds through the spark's
// flight and the lantern's flare, and goes back in .5 s. It takes the best free side round him; with none (against
// the cliff, in the water) it stays where it is and only the light plays. Reduced motion: no travel, a cut.
import * as THREE from 'three';
import { SHORE } from '../../../../levels/isle/meadow/script.js';
import { height } from './full/land.js';
import { HOURS } from '../mood.js';

const ease = t => t * t * (3 - 2 * t);
const IN = .4, OUT = .5;
// Round him from his front, in degrees toward his right (where the sword hand and the lantern are) or his left.
const SIDES = [0, 20, -20, 40, -40, 65, -65, 90, -90];
// The low sun of the first hour, seen from the ground: the eye wants it beside or behind him, never at its back.
const SUN = (() => { const [x, , z] = HOURS[0].sun, d = Math.hypot(x, z); return { x: x / d, z: z / d }; })();
let calmNow = false;

/** The film's time in seconds, or null outside it: the break trembles from 0, the flare at SHORE.leap / 60. */
export function sparkTime(run, mix = 0) {
  const story = run.part === 'meadow' ? run.story : null;
  if (story?.shard === 'trembles') return (story.shardTick + mix) / 60;
  if (story?.shard === 'leapt' && story.shardTick < SHORE.hold) return (SHORE.leap + Math.min(SHORE.hold, story.shardTick + mix)) / 60;
  return null;
}
/**
 * Which way he faces in the film (picture only, the rules keep his own): across the low sun with the sun on his right,
 * the break's side, so it lights that side of his face and Flick beside it, and the eye in front never has it behind.
 */
export function filmFacing() {
  // His right (-fz, fx) toward the sun: Flick hangs on that side, lit, against the sea under it.
  return { x: SUN.z, z: -SUN.x };
}
/** His body's yaw in the film: from his own to the film's in the eye's .4 s, and back as the eye goes back. */
export function filmYaw(run, t) {
  const h = run.hero, f = filmFacing(), own = Math.atan2(h.fx, h.fz), film = Math.atan2(f.x, f.z);
  const long = (SHORE.leap + SHORE.hold) / 60, k = ease(Math.min(1, t / IN, Math.max(0, (long - t) / OUT)));
  let d = film - own;
  d = Math.atan2(Math.sin(d), Math.cos(d));
  return own + d * (calmNow ? (t < long ? 1 : 0) : k);
}
/** Whether the last picture asked for reduced motion: the spark's path then has no wobble and no trail. */
export const sparkCalm = () => calmNow;

const eye = new THREE.Vector3(), aim = new THREE.Vector3();
/** Whether the eye at (x, y, z) sees the point (ax, ay, az) over the ground, and stands in clear air itself. */
function clear(x, y, z, ax, ay, az) {
  if (height(x, z) > y - .35) return false;
  for (let i = 1; i < 8; i++) {
    const k = i / 8, px = ax + (x - ax) * k, py = ay + (y - ay) * k, pz = az + (z - az) * k;
    if (height(px, pz) > py - .12) return false;
  }
  return true;
}

/** The best free eye round the hero for the film, or null: chosen once when the film begins and kept to its end. */
function pick(h, tall) {
  // From the belt up, his head near the upper third, Flick in the air on his right: a little to that side.
  const y = h.y ?? 0, ay = y + 1.3, back = tall ? 2.75 : 2.15, f = filmFacing(h), out = tall ? .3 : .18;
  // From his front (as the film turns him), then further round, the nearest free side first.
  for (const side of SIDES) {
    const a = side * Math.PI / 180, c = Math.cos(a), s = Math.sin(a);
    // His right is (-fz, fx) in the rules' frame: turning toward it from his front.
    const dx = f.x * c - f.z * s, dz = f.z * c + f.x * s;
    const x = h.x + dx * back - f.z * out, z = h.z + dz * back + f.x * out, ey = y + 1.42;
    if (clear(x, ey, z, h.x, ay, h.z)) return { x, y: ey, z, ax: h.x - f.z * out, ay, az: h.z + f.x * out };
  }
  return null;
}

let chosen = null, chosenFor = null;
// The play camera as the film began: the eye travels from it round him to the front, and back to it at the end, so it
// never passes through his body. Kept as an angle round him, a distance, a height, its aim and its lens.
const from = { yaw: 0, far: 0, up: 0, aim: new THREE.Vector3(), lens: 50, x: 0, z: 0 }, fwd = new THREE.Vector3();
function around(x, y, z, cx, cy, cz) { return { yaw: Math.atan2(x - cx, z - cz), far: Math.hypot(x - cx, z - cz), up: y - cy }; }
export function sparkToRig(run, rig, calm) {
  calmNow = calm;
  const t = sparkTime(run), s = rig.shot;
  if (t === null) {
    if (s.spark) { s.on = 0; s.free = false; s.spark = false; }
    chosen = chosenFor = null;
    return;
  }
  // One eye for the whole film, taken where he stands as it begins (he is held still meanwhile).
  const h = run.hero, cy = (h.y ?? 0) + 1;
  // Chosen as the film begins, and again if he is moved meanwhile (the sea puts him back on land).
  if (chosenFor !== run.story || Math.hypot(h.x - from.x, h.z - from.z) > 1) {
    chosenFor = run.story;
    from.x = h.x; from.z = h.z;
    chosen = pick(h, rig.camera.aspect < 1);
    const c = rig.camera.position;
    Object.assign(from, around(c.x, c.y, c.z, h.x, cy, h.z), { lens: rig.camera.fov });
    rig.camera.getWorldDirection(fwd);
    from.aim.copy(c).addScaledVector(fwd, Math.max(1, from.far));
  }
  if (!chosen) return;                                         // no free side: the camera stays, the light plays
  const long = (SHORE.leap + SHORE.hold) / 60, lens = rig.camera.aspect < 1 ? 50 : 36;
  const k = calm ? 1 : ease(Math.min(1, t / IN, Math.max(0, (long - t) / OUT)));
  const to = around(chosen.x, chosen.y, chosen.z, h.x, cy, h.z);
  let d = to.yaw - from.yaw;
  d = Math.atan2(Math.sin(d), Math.cos(d));
  const yaw = from.yaw + d * k, far = from.far + (to.far - from.far) * k, up = from.up + (to.up - from.up) * k;
  eye.set(h.x + Math.sin(yaw) * far, cy + up, h.z + Math.cos(yaw) * far);
  aim.set(chosen.ax, chosen.ay, chosen.az).sub(from.aim).multiplyScalar(k).add(from.aim);
  s.at.copy(eye);
  s.to.copy(aim);
  s.lens = from.lens + (lens - from.lens) * k;
  s.on = 1;
  s.free = true;
  s.spark = true;
}
