// Framing a film's shot by what it must show, not by hand (the driver's rule for the ending and the takings): every
// shot names its subjects (a face, hands, a thing) and how large they stand; an eye is good when each subject is inside
// the frame at that size, at least 80 % of the rays from the eye to its points are free (bodies, cloaks as capsules,
// stone), and nothing comes nearer than .8 m to the lens. Each named head stands whole in the frame; while a line is
// spoken no head enters the caption's band; two people in one shot stand apart (at most a quarter of the smaller
// silhouette covered). solve() tries the wanted eye, then the other shoulder and small arcs round the aim, and keeps the
// first good one (else the best).
import * as THREE from 'three';

/** Shares of the frame's height (its width in a tall frame) for a subject's head (the driver's sizes). */
export const SIZES = { mask: [.45, .5], close: [.35, .5], two: [.2, .3], medium: [.1, .2], wide: [.012, .12], any: [0, 1] };

/**
 * The caption's band in the frame (x0, y0, x1, y1 in -1..1, measured in the browser with the longest lines): at the top
 * in a wide frame, at the bottom in a tall one (a phone held upright).
 */
export const CAPTION = { top: [-.45, .6, .45, .95], bottom: [-.8, -.95, .8, -.7] };
export const captionBand = aspect => aspect >= 1 ? CAPTION.top : CAPTION.bottom;

const camera = new THREE.PerspectiveCamera(50, 16 / 9, .05, 4000);
const p = new THREE.Vector3(), q = new THREE.Vector3(), d = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
const right = new THREE.Vector3(), camUp = new THREE.Vector3(), corner = new THREE.Vector3();

/** The screen box (x0, y0, x1, y1) of a sphere at c with radius r, or of a capsule's two ends. */
function box(points, r, out = [Infinity, Infinity, -Infinity, -Infinity]) {
  for (const c of points) for (const [sx, sy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    corner.copy(c).addScaledVector(right, sx * r).addScaledVector(camUp, sy * r).project(camera);
    out[0] = Math.min(out[0], corner.x); out[1] = Math.min(out[1], corner.y);
    out[2] = Math.max(out[2], corner.x); out[3] = Math.max(out[3], corner.y);
  }
  return out;
}
const area = b => Math.max(0, b[2] - b[0]) * Math.max(0, b[3] - b[1]);
const meet = (a, b) => [Math.max(a[0], b[0]), Math.max(a[1], b[1]), Math.min(a[2], b[2]), Math.min(a[3], b[3])];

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
 * true when stone stands between. faces: { band, faces: [{ head, r }] }: every face in the picture, named or not: none
 * cut by the frame's top edge, and while a line is spoken (band: [x0, y0, x1, y1], else null) none under its caption. Gives { ok, inside,
 * share, free, clear, kept, apart, score }.
 */
/** How many eyes were judged (the tests count the ending's work with it). */
export const judged = { count: 0 };

export function judge(eye, aim, lens, aspect, subjects, size, blockers, stone = () => false, caption = null) {
  judged.count++;
  camera.aspect = aspect; camera.fov = lens; camera.position.copy(eye); camera.up.copy(up); camera.lookAt(aim);
  camera.updateProjectionMatrix(); camera.updateMatrixWorld();
  right.setFromMatrixColumn(camera.matrixWorld, 0); camUp.setFromMatrixColumn(camera.matrixWorld, 1);
  let inside = true, share = Infinity, rays = 0, freeRays = 0, kept = true, apart = 1, eyes = true;
  const [lo, hi] = SIZES[size] ?? SIZES.any;
  for (const subject of subjects) {
    for (const point of subject.points) {
      p.copy(point).project(camera);
      if (p.z > 1 || Math.abs(p.x) > .96 || Math.abs(p.y) > .96) inside = false;
      rays++;
      if (!stone(eye, point) && !blockers.some(c => c !== subject.body && crosses(eye, point, c))) freeRays++;
    }
    if (subject.head) {
      // The whole head in the frame, and out of the caption's band while a line is spoken.
      const b = box([subject.head], subject.r);
      if (b[0] < -.98 || b[1] < -.98 || b[2] > .98 || b[3] > .98) inside = false;
      p.copy(subject.head).project(camera); if (p.z > 1) inside = false;
      // A close face has its eyes at 30-60 % of the height from the top, never sunk to the bottom under empty sky.
      if (size === 'close' && ((1 - p.y) / 2 < .3 || (1 - p.y) / 2 > .6)) eyes = false;
      p.copy(subject.head).addScaledVector(up, subject.r).project(camera);
      q.copy(subject.head).addScaledVector(up, -subject.r).project(camera);
      // Of the frame's shorter side: in a tall frame (a phone held upright) a head is measured against the width.
      share = Math.min(share, Math.abs(p.y - q.y) / 2 / Math.min(1, aspect));
    }
  }
  if (share === Infinity) share = (lo + hi) / 2;
  if (caption) for (const f of caption.faces) {
    p.copy(f.head).project(camera);
    if (p.z > 1) continue;
    const b = box([f.head], f.r);
    if (caption.band && area(meet(b, caption.band)) > 0) kept = false;
    if (b[1] < 1 && b[3] > 1 && b[2] > -1 && b[0] < 1) kept = false;          // a head cut by the top edge
  }
  // Two people in one shot: the nearer may cover at most a quarter of the other's silhouette.
  const people = subjects.filter(s => s.head && s.body);
  for (let i = 0; i < people.length; i++) for (let j = i + 1; j < people.length; j++) {
    const a = box([people[i].body.a, people[i].body.b], people[i].body.r), b = box([people[j].body.a, people[j].body.b], people[j].body.r);
    apart = Math.min(apart, 1 - area(meet(a, b)) / (Math.min(area(a), area(b)) || 1));
  }
  const free = rays ? freeRays / rays : 1;
  const clear = blockers.every(c => toSegment(eye, c.a, c.b) - c.r >= .8);
  const sized = share >= lo && share <= hi;
  const ok = inside && sized && free >= .8 && clear && kept && apart >= .75 && eyes;
  const score = (inside ? 2 : 0) + (clear ? 1 : 0) + (kept ? 1 : 0) + (eyes ? 1 : 0) + free * 2 + Math.min(apart, .75) * 2 - Math.max(0, lo - share, share - hi) * 6;
  return { ok, inside, share, free, clear, sized, kept, apart, eyes, score };
}

const tryEye = new THREE.Vector3(), best = new THREE.Vector3(), axis = new THREE.Vector3();
/**
 * The eye for a shot: `want` = { eye, aim, lens }; tries it, the mirror across the aim's vertical plane through the
 * subjects' line, arcs of 12 and 24 degrees round the aim, and nearer/farther by 15 %; writes the chosen eye into
 * want.eye (and a raised aim into want.aim) and gives the judgement. A size that does not fit moves the eye along its line until it does.
 */
export function solve(want, aspect, subjects, size, blockers, stone, caption = null, near = null, hint = null) {
  const { eye, aim, lens } = want;
  const base = eye.clone(), baseAim = aim.clone(), offsets = [0, 12, -12, 24, -24, 36, -36];
  let bestScore = -Infinity, bestJudge = null, okFar = Infinity, okJudge = null, okPick = null, bestPick = null;
  const okEye = new THREE.Vector3(), okAim = new THREE.Vector3(), bestAim = new THREE.Vector3();
  const [lo, hi] = SIZES[size] ?? SIZES.any;
  // One candidate: the wanted eye mirrored (the other shoulder), turned round the aim, nearer or farther, its aim lifted.
  function candidate(lift, mirror, deg, scale) {
    aim.copy(baseAim);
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
    aim.y += lift;
    let j = judge(tryEye, aim, lens, aspect, subjects, size, blockers, stone, caption);
    // A size that does not fit: along the same line, to where the head is as large as wanted (a head's share goes as
    // one over the distance).
    if (!j.sized && j.share > 0 && j.share < 1) {
      tryEye.sub(baseAim).multiplyScalar(Math.max(.3, Math.min(3, j.share / ((lo + hi) / 2)))).add(baseAim);
      j = judge(tryEye, aim, lens, aspect, subjects, size, blockers, stone, caption);
    }
    return j;
  }
  // The candidate chosen last time (`hint`, from want.pick), tried first: still good, it is the one the search would
  // keep (the good one nearest the last eye), found in one judgement instead of hundreds.
  if (near && hint) {
    const j = candidate(hint.lift, hint.mirror, hint.deg, hint.scale);
    if (j.ok) { eye.copy(tryEye); want.pick = hint; return j; }
  }
  // Last, the eye tilts up a little (the aim rises): a close head sits lower, out of a caption's band.
  for (let lift = 0; lift <= .3001; lift += .025) for (const mirror of [false, true]) for (const deg of offsets) for (const scale of [1, .85, 1.15]) {
    const j = candidate(lift, mirror, deg, scale);
    if (j.ok) {
      // With no last eye the first good one; else the good one nearest the last eye, so the picture does not jump
      // within a shot.
      if (!near) { eye.copy(tryEye); want.pick = { lift, mirror, deg, scale }; return j; }
      const far = tryEye.distanceTo(near) + lift * 4;
      if (far < okFar) { okFar = far; okJudge = j; okEye.copy(tryEye); okAim.copy(aim); okPick = { lift, mirror, deg, scale }; }
    }
    if (j.score > bestScore) { bestScore = j.score; bestJudge = j; best.copy(tryEye); bestAim.copy(aim); bestPick = { lift, mirror, deg, scale }; }
  }
  if (okJudge) { eye.copy(okEye); aim.copy(okAim); want.pick = okPick; return okJudge; }
  eye.copy(best); aim.copy(bestAim); want.pick = bestPick;
  return bestJudge;
}
