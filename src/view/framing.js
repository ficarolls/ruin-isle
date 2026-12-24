// Framing a film's shot by what it must show, not by hand (the driver's rule for the ending and the takings): every
// shot names its subjects (a face, hands, a thing) and how large they stand; an eye is good when each subject is inside
// the frame at that size, at least 80 % of the rays from the eye to its points are free (bodies, cloaks as capsules,
// stone), and nothing comes nearer than .8 m to the lens. solve() tries the wanted eye, then the other shoulder and
// small arcs round the aim, and keeps the first good one (else the best).
import * as THREE from 'three';

/** Shares of the frame's height for a subject's head (the driver's sizes). */
export const SIZES = { close: [.35, .5], two: [.2, .3], medium: [.1, .2], wide: [.012, .12], any: [0, 1] };

const camera = new THREE.PerspectiveCamera(50, 16 / 9, .05, 4000);
const p = new THREE.Vector3(), q = new THREE.Vector3(), d = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);

/** Distance from point x to the segment a-b. */
function toSegment(x, a, b) {
  d.subVectors(b, a);
  const k = Math.max(0, Math.min(1, q.subVectors(x, a).dot(d) / (d.lengthSq() || 1)));
  return x.distanceTo(q.copy(a).addScaledVector(d, k));
}
/** Does the ray from `eye` to `to` pass through the capsule (a, b, r) before it reaches `to`? */
function crosses(eye, to, { a, b, r }) {
  const length = eye.distanceTo(to);
  for (let s = .04; s < .97; s += .03) {
    p.copy(eye).lerp(to, s);
    if (length * (1 - s) < r * .5) break;                  // the subject's own surface
    if (toSegment(p, a, b) < r) return true;
  }
  return false;
}

/**
 * How an eye frames its subjects. subjects: [{ head: Vector3 (centre), r: head radius, points: [Vector3], body }]
 * (body: the subject's own capsule, not a blocker for its own points). blockers: capsules { a, b, r }. stone(eye, to):
 * true when stone stands between. Gives { ok, inside, share, free, clear, score }.
 */
export function judge(eye, aim, lens, aspect, subjects, size, blockers, stone = () => false) {
  camera.aspect = aspect; camera.fov = lens; camera.position.copy(eye); camera.up.copy(up); camera.lookAt(aim);
  camera.updateProjectionMatrix(); camera.updateMatrixWorld();
  let inside = true, share = Infinity, rays = 0, freeRays = 0;
  const [lo, hi] = SIZES[size] ?? SIZES.any;
  for (const subject of subjects) {
    for (const point of subject.points) {
      p.copy(point).project(camera);
      if (p.z > 1 || Math.abs(p.x) > .96 || Math.abs(p.y) > .96) inside = false;
      rays++;
      if (!stone(eye, point) && !blockers.some(c => c !== subject.body && crosses(eye, point, c))) freeRays++;
    }
    if (subject.head) {
      p.copy(subject.head).addScaledVector(up, subject.r).project(camera);
      q.copy(subject.head).addScaledVector(up, -subject.r).project(camera);
      share = Math.min(share, Math.abs(p.y - q.y) / 2);
    }
  }
  if (share === Infinity) share = (lo + hi) / 2;
  const free = rays ? freeRays / rays : 1;
  const clear = blockers.every(c => toSegment(eye, c.a, c.b) - c.r >= .8);
  const sized = share >= lo && share <= hi;
  const ok = inside && sized && free >= .8 && clear;
  const score = (inside ? 2 : 0) + (clear ? 1 : 0) + free * 2 - Math.max(0, lo - share, share - hi) * 6;
  return { ok, inside, share, free, clear, sized, score };
}

const tryEye = new THREE.Vector3(), best = new THREE.Vector3(), axis = new THREE.Vector3();
/**
 * The eye for a shot: `want` = { eye, aim, lens }; tries it, the mirror across the aim's vertical plane through the
 * subjects' line, arcs of 12 and 24 degrees round the aim, and nearer/farther by 15 %; writes the chosen eye into
 * want.eye and gives the judgement. A size that does not fit moves the eye along its line until it does.
 */
export function solve(want, aspect, subjects, size, blockers, stone) {
  const { eye, aim, lens } = want;
  const base = eye.clone(), offsets = [0, 12, -12, 24, -24, 36, -36];
  let bestScore = -Infinity, bestJudge = null;
  for (const mirror of [false, true]) for (const deg of offsets) for (const scale of [1, .85, 1.15]) {
    tryEye.copy(base).sub(aim);
    if (mirror) {
      // The other shoulder: mirrored across the vertical plane through the aim along the first subject's line.
      axis.copy(subjects[0]?.head ?? aim).sub(aim).setY(0);
      if (axis.lengthSq() < 1e-6) axis.set(1, 0, 0);
      axis.normalize();
      const along = tryEye.dot(axis);
      tryEye.addScaledVector(axis, -2 * along).negate().setY(base.y - aim.y);
    }
    tryEye.applyAxisAngle(up, deg * Math.PI / 180).multiplyScalar(scale).add(aim);
    let j = judge(tryEye, aim, lens, aspect, subjects, size, blockers, stone);
    // A size that does not fit: along the same line, to where the head is as large as wanted (a head's share goes as
    // one over the distance).
    const [lo, hi] = SIZES[size] ?? SIZES.any;
    if (!j.sized && j.share > 0 && j.share < 1) {
      tryEye.sub(aim).multiplyScalar(Math.max(.3, Math.min(3, j.share / ((lo + hi) / 2)))).add(aim);
      j = judge(tryEye, aim, lens, aspect, subjects, size, blockers, stone);
    }
    if (j.ok) { eye.copy(tryEye); return j; }
    if (j.score > bestScore) { bestScore = j.score; bestJudge = j; best.copy(tryEye); }
  }
  eye.copy(best);
  return bestJudge;
}
