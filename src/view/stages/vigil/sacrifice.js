// The sacrifice (scene-5-sacrifice.png), the heart of the prologue, 12 s of the step `fall`: every pillar dead, the King
// over them. The Keeper on one knee with the broken sword looks at the boy, takes off the cloak and lays it round him,
// puts the fragment into his hand ("Take it. Light them again."), pushes him over the edge and turns to the King, bare
// and dark ("Master! No!"). Then we fall with Tavi and look up: the small figure on the edge, the shadow closing over
// it, the last gold going out, the cloud, the water. The rules hold the times (src/levels/vigil/pupil.js).
import { clamp, smoothstep } from '../../../geometry.js';
import { SACRIFICE as S } from '../../../levels/vigil/pupil.js';
import { ground } from '../../../levels/vigil/land.js';

const keeperPose = {};

/** The Keeper's own pose in the scene, or null outside it (the hero view's scene pose, see src/view/stages/index.js). */
export function sacrificePose(run, mix = 0) {
  const s = run.story.sacrifice, p = run.story.pupil;
  if (run.stepName !== 'fall' || !s || !p) return null;
  const t = run.stepTick + mix, k = s.keeper, y = ground.height(k.x, k.z);
  const king = run.enemies.find(e => e.type === 'shadow');
  keeperPose.x = k.x; keeperPose.y = y; keeperPose.z = k.z;
  if (t < S.push - 10) {
    // On one knee, facing the boy.
    keeperPose.yaw = Math.atan2(p.x - k.x, p.z - k.z);
    keeperPose.clip = 'GetUp';
    keeperPose.moment = .56 + .06 * smoothstep(S.come, S.come + 40, t);   // the get-up held on one knee
    keeperPose.shoulder = 1.18;
  } else {
    // The push and up: he rises and turns to the King, bare and dark.
    const up = smoothstep(S.push - 10, S.push + 50, t);
    const toKing = king ? Math.atan2(king.x - k.x, king.z - k.z) : keeperPose.yaw;
    const toBoy = Math.atan2(s.edge.out, 0);
    keeperPose.yaw = toBoy + (toKing - toBoy) * smoothstep(S.push + 20, S.push + 80, t);
    keeperPose.clip = 'GetUp';
    keeperPose.moment = .62 + .38 * up;
    keeperPose.shoulder = 1.18 + .5 * up;
  }
  // The fragment leaves his hand when the boy takes it.
  keeperPose.weapon = t < S.shard ? 'sword' : null;
  return keeperPose;
}

/** The scene's eye; false outside it. */
export function sacrificeShot(run, rig, real) {
  const s = run.story.sacrifice, p = run.story.pupil;
  if (run.stepName !== 'fall' || !s || !p) return false;
  const shot = rig.shot, portrait = rig.camera.aspect < 1, t = run.stepTick, out = s.edge.out;
  const k = s.keeper, y = ground.height(k.x, k.z);
  const king = run.enemies.find(e => e.type === 'shadow') ?? { x: 0, z: k.z - 8 };
  if (t < S.over) {
    // From the court, south of them, low: the Keeper on one knee, the boy before him with the rail and the empty night
    // behind, the King's dark mass over them on the left. A slow push in; the push itself is seen from here.
    const g = smoothstep(0, S.over, t), mx = (k.x + p.x) / 2, mz = (k.z + p.z) / 2;
    // Low on the court, south of them, looking up: the King towers behind the Keeper's back on the left.
    shot.at.set(mx - out * (portrait ? .9 : 2.2), y + .55, mz + (portrait ? 5.6 : 5.3) - g * .6);
    shot.to.set(mx - out * (portrait ? -.1 : 1.6), y + (portrait ? 2.6 : 2.5), mz - .6);
    shot.lens = portrait ? 66 : 52;
  } else {
    // We fall with Tavi and look up: far enough out that the eye clears the rail, the small figure on it and the King
    // over him; once he nears the cloud the eye stays and he falls out of the picture into it.
    // The eye falls with him, a little below and outside: the boy in the cloak in the foreground, the rail above, the
    // Keeper's small figure on it with the King over him, growing smaller.
    const f = clamp((t - S.over) / (S.long - S.over), 0, 1);
    shot.at.set(p.x + out * 1.9, p.y - 1.6, p.z + 2.2);
    shot.to.set(k.x, y + 1.8, k.z - .4);
    shot.lens = (portrait ? 58 : 40) + f * 12;
  }
  shot.on = 1;
  shot.free = true;
  return true;
}

/** How dark the scene grows: the moon nearly closed, the last gold out, the cloud. 0 to 1. */
export function sacrificeDark(run) {
  if (run.stepName !== 'fall' || !run.story.sacrifice) return 0;
  return smoothstep(S.over, S.long, run.stepTick);
}
