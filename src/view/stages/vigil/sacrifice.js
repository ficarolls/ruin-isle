// The sacrifice (scene-5-sacrifice.png), the heart of the prologue, 12 s of the step `fall`, at the south edge of the
// square where the bridge broke off. Every fire is out; a cold moon behind, and one warm light: the fire in the King's
// ribs, growing as he comes. Three shots:
//   (a) wide, 2.5 s: the broken edge, the Keeper on one knee, the boy running to him, the King coming down the stair;
//   (b) close, from outside the edge at the boy's eye: both faces, the cloak goes round him, the fragment into his hand,
//       "Take it. Light them again."; behind them the King's shape fills the picture, claws rising;
//   (c) the push, then from below: Tavi falls toward us, red cloth round him, hand up, "Master! No!"; on the edge the
//       small bare figure, his open hand, then he turns to the King; the claws close; the cloud; the water.
// The rules hold the times and places (src/levels/vigil/pupil.js); this is the picture's part.
import { clamp, smoothstep } from '../../../geometry.js';
import { SACRIFICE as S } from '../../../levels/vigil/pupil.js';

const keeperPose = {};
// How far Tavi has fallen k ticks after the push (pupil.js says the same).
const fallY = k => Math.min(.35, k * .03) - Math.max(0, k - 12) ** 2 * .0014;
const turn = (from, to, k) => {
  let d = (to - from) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return from + d * k;
};

/** The Keeper's pose in the scene, or null outside it (the hero view's scene pose, see src/view/stages/index.js). */
export function sacrificePose(run, mix = 0) {
  const s = run.story.sacrifice, p = run.story.pupil;
  if (run.stepName !== 'fall' || !s || !p) return null;
  const t = run.stepTick + mix, k = s.keeper;
  const king = run.enemies.find(e => e.type === 'shadow');
  keeperPose.x = k.x; keeperPose.y = 0; keeperPose.z = k.z;
  // Toward the boy, turned half to us (the close shot's eye stands outside the edge, to the south): face, hair, the sun.
  const toBoy = Math.atan2(p.x - k.x, p.z - k.z), toUs = 0;
  if (t < S.push - 6) {
    keeperPose.yaw = turn(toBoy, toUs, t < S.come ? 0 : .42);
    keeperPose.clip = 'GetUp';
    keeperPose.moment = .56 + .06 * smoothstep(0, 40, t);    // the get-up held on one knee
    keeperPose.shoulder = 1.18;
    keeperPose.weapon = t < S.shard ? 'sword' : null;
  } else if (t < S.stand) {
    // The push: he leans out over the edge after the boy, the open hand he pushed with still out, his face calm.
    const lean = smoothstep(S.push - 6, S.push + 12, t);
    keeperPose.z = k.z + (s.edge.z - .45 - k.z) * lean;
    keeperPose.yaw = toUs;
    keeperPose.clip = 'Lunge';
    keeperPose.moment = .2 + .17 * lean;
    keeperPose.shoulder = 1.4;
    keeperPose.weapon = null;
  } else {
    // Up, bare and dark at the edge; then he turns to face the King.
    const toKing = king ? Math.atan2(king.x - k.x, king.z - k.z) : Math.PI;
    keeperPose.z = s.edge.z - .45;
    keeperPose.yaw = turn(toUs, toKing, smoothstep(S.turn, S.turn + 50, t));
    keeperPose.clip = 'GetUp';
    keeperPose.moment = .9 + .1 * smoothstep(S.stand, S.stand + 30, t);
    keeperPose.shoulder = 1.62;
    keeperPose.weapon = null;
  }
  return keeperPose;
}

/** The scene's eye; false outside it. */
export function sacrificeShot(run, rig) {
  const s = run.story.sacrifice, p = run.story.pupil;
  if (run.stepName !== 'fall' || !s || !p) return false;
  const shot = rig.shot, portrait = rig.camera.aspect < 1, t = run.stepTick, k = s.keeper, e = s.edge;
  const king = run.enemies.find(f => f.type === 'shadow') ?? { x: 0, z: 10 };
  if (t < S.come) {
    // (a) Wide over the void, from the south-west: the broken edge, the two of them, the stair and the King behind.
    const g = smoothstep(0, S.come, t);
    shot.at.set(-5.5 + g * .8, 2.6 + g * .3, e.z + (portrait ? 12 : 9));
    shot.to.set(0, 2.6, (k.z + king.z) / 2);
    shot.lens = portrait ? 62 : 46;
  } else if (t < S.push) {
    // (b) Close, outside the edge at the boy's eye: both faces; the King's dark shape fills the picture behind them.
    const g = smoothstep(S.come, S.push, t);
    shot.at.set((k.x + p.x) / 2 + .15, 1.05, e.z + (portrait ? 3.6 : 2.6) - g * .3);
    shot.to.set((k.x + p.x) / 2, 1.2 + g * .15, k.z - .2);
    shot.lens = portrait ? 56 : 40;
  } else if (t < S.near) {
    // (c1) Close, just below and outside the edge, falling with him: the boy large in the lower third, face and hand up,
    // the red cloth blowing up past him; right above, the Keeper leaning out with his open hand, the King only dark
    // and fire behind his back.
    shot.at.set(p.x + .5, p.y - 1.5, p.z + 2.6);
    shot.to.set((p.x + k.x) / 2, p.y + 1.6 + (1.8 - p.y) * .55, (p.z + e.z) / 2 - .4);
    shot.lens = portrait ? 62 : 48;
  } else {
    // (c2) The eye keeps falling, more slowly than he does: the lone figure gets small by distance, stands, turns to
    // the King, the claws close, the fire goes out. Looking up from below and outside the edge, at the night.
    const f = clamp((t - S.near) / (S.long - S.near), 0, 1), start = fallY(S.near - S.push);
    const y = start - 1.5 - f * 9;
    shot.at.set(k.x * .4 + .3, y, e.z + 2.2 + (1.5 - y) * .32);
    shot.to.set(k.x * .6, 1.6, e.z - .6);
    shot.lens = (portrait ? 50 : 36) - f * 4;                 // narrow: the figure and the night, no guardian beside it
  }
  shot.on = 1;
  shot.free = true;
  return true;
}

/** How the scene lights: whether the fires are out, and how strong the King's rib fire burns on them (0 to ~1.5). */
export function sacrificeLight(run, out = {}) {
  const on = run.stepName === 'fall' && !!run.story.sacrifice, t = on ? run.stepTick : 0;
  out.dark = on ? 1 : 0;
  out.ribs = on ? .35 + 1.1 * smoothstep(0, S.king.near, t) - .9 * smoothstep(S.claws + 40, S.long, t) : 0;
  return out;
}
