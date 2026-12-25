// The eye of the first meeting with Flick (the shore, scene 1): out of the player's hand it travels in .4 s to a near
// shot from the front, his face, the shard's break and the lantern at his hip in one picture, holds through the spark's
// flight and the lantern's flare, and goes back in .5 s. It takes the best free side round him; with none (against
// the cliff, in the water) it stays where it is and only the light plays. Reduced motion: no travel, a cut.
import * as THREE from 'three';
import { SHORE } from '../../../../levels/isle/meadow/shore.js';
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
 * Which way he faces in the film (picture only, the rules keep his own), chosen once as it begins: of eight ways, the
 * one whose eye in front of him is free and sees open sea or sky behind him and Flick (low ground far behind), with the
 * sun beside him rather than at the eye's back.
 */
let facing = null, facingFor = null;
export function filmFacing(h, story = null) {
  if (facing && (!story || story === facingFor)) return facing;
  const y = h.y ?? 0;
  let best = { x: SUN.z, z: -SUN.x }, score = -Infinity;
  for (let i = 0; i < 8; i++) {
    const a = i * Math.PI / 4, f = { x: Math.sin(a), z: Math.cos(a) };
    const ex = h.x + f.x * 2.2, ez = h.z + f.z * 2.2;
    if (!clear(ex, y + 1.42, ez, h.x, y + 1.3, h.z)) continue;
    // Behind him as the eye looks (along -f), 10 to 30 m out: the lower, the more sky and sea.
    let open = 0;
    for (const d of [10, 18, 30]) open -= Math.max(0, height(h.x - f.x * d, h.z - f.z * d) - y);
    const across = 1 - Math.abs(f.x * SUN.x + f.z * SUN.z);              // the sun beside him
    const value = open * 2 + across + (-f.z * SUN.x + f.x * SUN.z > 0 ? .3 : 0);
    if (value > score) { score = value; best = f; }
  }
  facing = best;
  facingFor = story;
  return best;
}
/** His body's yaw in the film: from his own to the film's in the eye's .4 s, and back as the eye goes back. */
export function filmYaw(run, t) {
  const h = run.hero, f = filmFacing(h, run.story), own = Math.atan2(h.fx, h.fz), film = Math.atan2(f.x, f.z);
  const long = (SHORE.leap + SHORE.hold) / 60, k = ease(Math.min(1, t / IN, Math.max(0, (long - t) / OUT)));
  let d = film - own;
  d = Math.atan2(Math.sin(d), Math.cos(d));
  return own + d * (calmNow ? (t < long ? 1 : 0) : k);
}
/** Whether the last picture asked for reduced motion: the spark's path then has no wobble and no trail. */
export const sparkCalm = () => calmNow;
/** Where the film's eye stands (null without one): Flick turns his face between Tavi and it, so the player sees it. */
export const sparkEye = () => chosen ? { x: chosen.x, y: chosen.y, z: chosen.z } : null;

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
function pick(h, tall, story) {
  // From the belt up, his head near the upper third, Flick in the air on his right: a little to that side.
  const y = h.y ?? 0, ay = y + 1.3, back = tall ? 2.75 : 2.15, f = filmFacing(h, story), out = tall ? .3 : .18;
  // From his front (as the film turns him), then further round, the nearest free side first.
  for (const side of SIDES) {
    const a = side * Math.PI / 180, c = Math.cos(a), s = Math.sin(a);
    // His right is (-fz, fx) in the rules' frame: turning toward it from his front.
    const dx = f.x * c - f.z * s, dz = f.z * c + f.x * s;
    const x = h.x + dx * back - f.z * out, z = h.z + dz * back + f.x * out, ey = y + 1.32;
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
    chosen = pick(h, rig.camera.aspect < 1, run.story);
    const c = rig.camera.position;
    Object.assign(from, around(c.x, c.y, c.z, h.x, cy, h.z), { lens: rig.camera.fov });
    rig.camera.getWorldDirection(fwd);
    from.aim.copy(c).addScaledVector(fwd, Math.max(1, from.far));
  }
  if (!chosen) return;                                         // no free side: the camera stays, the light plays
  const long = (SHORE.leap + SHORE.hold) / 60, lens = rig.camera.aspect < 1 ? 50 : 36;
  const k = calm ? 1 : ease(Math.min(1, t / IN, Math.max(0, (long - t) / OUT)));
  // The dive: the eye sinks with the spark to his hip and stays on the lantern until he sits in it and speaks.
  const f = filmFacing(h, run.story), y = h.y ?? 0, rx = -f.z, rz = f.x;
  const hip = { x: h.x + f.x * 1.3 + rx * .45, y: y + .85, z: h.z + f.z * 1.3 + rz * .45 };
  const dive = !clear(hip.x, hip.y, hip.z, h.x + rx * .3, y + .68, h.z + rz * .3) ? 0
    : calm ? (t >= SHORE.arc / 60 ? 1 : 0) : ease(Math.min(1, Math.max(0, (t - SHORE.arc / 60) / ((SHORE.leap - SHORE.arc) / 60))));
  const to = around(chosen.x + (hip.x - chosen.x) * dive, chosen.y + (hip.y - chosen.y) * dive, chosen.z + (hip.z - chosen.z) * dive, h.x, cy, h.z);
  let d = to.yaw - from.yaw;
  d = Math.atan2(Math.sin(d), Math.cos(d));
  const yaw = from.yaw + d * k, far = from.far + (to.far - from.far) * k, up = from.up + (to.up - from.up) * k;
  eye.set(h.x + Math.sin(yaw) * far, cy + up, h.z + Math.cos(yaw) * far);
  // Tall, the caption sits low over the picture: the lantern stands higher in the frame, above it.
  const low = rig.camera.aspect < 1 ? .5 : .68;
  aim.set(chosen.ax + (h.x + rx * .3 - chosen.ax) * dive, chosen.ay + (y + low - chosen.ay) * dive, chosen.az + (h.z + rz * .3 - chosen.az) * dive)
    .sub(from.aim).multiplyScalar(k).add(from.aim);
  s.at.copy(eye);
  s.to.copy(aim);
  s.lens = from.lens + (lens - from.lens) * k;
  s.on = 1;
  s.free = true;
  s.spark = true;
}
