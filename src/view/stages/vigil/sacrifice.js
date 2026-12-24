// The sacrifice (scene-5-sacrifice.png), the heart of the prologue, about 34 s of the step `fall`, at the south edge of the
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
// Which side of the boy the eye stands on in his shots: Tavi at the left third, his master at the right.
const SIDE = -1;
const tmp = { set(x, y, z) { this.x = x; this.y = y; this.z = z; return this; }, lerp(b, k) { this.x += (b.x - this.x) * k; this.y += (b.y - this.y) * k; this.z += (b.z - this.z) * k; return this; } };
const last = { x: 0, y: 0, z: 0, copy(v) { this.x = v.x; this.y = v.y; this.z = v.z; return this; } };
// How far Tavi has fallen k ticks after the push (pupil.js says the same).
const fallY = k => Math.min(.35, k * .03) - Math.max(0, k - 12) ** 2 * .0014;
const turn = (from, to, k) => {
  let d = (to - from) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return from + d * k;
};

// The bodies' acts through the farewell (src/view/acting.js), by tick: [from, act, hands]. The lines fall at look 510,
// blade 740, keeper 1008, cant 1200, can 1362, live 1554, master 1716 (SACRIFICE.lines).
const KEEPER_ACTS = [
  [S.come, 'KneelTalk', { L: 'shoulderR' }],
  [500, 'KneelTalk', { L: 'cheek' }],                    // "Look at me, Tavi. Not at him.": his hand turns the boy's chin
  [S.shard - 20, 'KneelTalk', { L: 'give', R: 'give' }], // the broken blade across the boy's palms, his hands on the boy's
  [S.cloak, 'KneelCloak', {}],                           // the clasp at the boy's throat, then his hands on his shoulders
  [S.given + 10, 'KneelTalk', { L: 'shoulderR' }],
  [1340, 'KneelTalk', { L: 'cheek' }],                   // "You can. Light them again.": his palm on the boy's cheek
  [S.rise, 'StandUp', {}],
  [S.hands, 'HandsChest', {}],                           // his palms come to the boy's chest, and stay
  [S.push, 'Push', {}],
  [S.stand, 'HoldKing', {}, 'king']
];
const TAVI_ACTS = [
  [480, 'ListenLook', {}], [S.shard - 10, 'TakeBlade', {}], [S.cloak, 'ListenLook', {}], [1200, 'ShakeHead', {}],
  [1330, 'ListenLook', {}], [S.push, null, {}]
];
const actOf = (list, t, who, partner, as = null) => {
  let row = null;
  for (const r of list) if (t >= r[0]) row = r;
  if (!row || !row[1]) return null;
  const act = (acts[who] ??= {});
  act.name = row[1]; act.t = (t - row[0]) / 60; act.partner = row[3] ?? partner; act.hands = row[2];
  return act;
};
const acts = {};

/** Tavi's act in the farewell, or null. */
export function taviAct(run, mix = 0) {
  if (run.stepName !== 'fall' || !run.story.sacrifice) return null;
  return actOf(TAVI_ACTS, run.stepTick + mix, 'tavi', 'keeper');
}

/** The Keeper's pose in the scene, or null outside it (the hero view's scene pose, see src/view/stages/index.js). */
export function sacrificePose(run, mix = 0) {
  const s = run.story.sacrifice, p = run.story.pupil;
  if (run.stepName !== 'fall' || !s || !p) return null;
  const t = run.stepTick + mix, k = s.keeper;
  const king = run.enemies.find(e => e.type === 'shadow');
  keeperPose.x = k.x; keeperPose.y = 0; keeperPose.z = k.z;
  // Toward the boy, turned half to us (the close shot's eye stands outside the edge, to the south): face, hair, the sun.
  const toBoy = Math.atan2(p.x - k.x, p.z - k.z), toUs = 0;
  keeperPose.act = actOf(KEEPER_ACTS, t, 'keeper', 'tavi');
  // Close enough to touch: kneeling his hand reaches the boy's shoulder and cheek; standing, his palms the boy's chest.
  const near = (gap, k) => {
    const dx = p.x - k.x, dz = p.z - k.z, d = Math.hypot(dx, dz) || 1, move = Math.max(0, d - gap);
    return [dx / d * move, dz / d * move];
  };
  if (t < S.rise) {
    // On one knee, face to face with the boy (a little turned to the eye at the boy's side, so his face is seen): the
    // act kneels him; the idle under it breathes.
    keeperPose.yaw = turn(toBoy, toUs, t < S.come ? 0 : .22);
    const [cx, cz] = near(.82, k), c = smoothstep(S.come, S.come + 60, t);
    keeperPose.x = k.x + cx * c; keeperPose.z = k.z + cz * c;
    keeperPose.clip = t < S.come ? 'GetUp' : 'Idle';
    keeperPose.moment = t < S.come ? .56 + .06 * smoothstep(0, 40, t) : (t / 60 / 3) % 1;
    keeperPose.shoulder = 1.18;
    keeperPose.weapon = t < S.shard ? 'sword' : null;
  } else if (t < S.hands) {
    // He stands, bare, before the boy.
    const [cx, cz] = near(.82, k);
    keeperPose.x = k.x + cx; keeperPose.z = k.z + cz;
    keeperPose.yaw = turn(toBoy, toUs, .22);
    keeperPose.clip = 'Idle';
    keeperPose.moment = (t / 60 / 3) % 1;
    keeperPose.shoulder = 1.18 + .44 * smoothstep(S.rise, S.rise + 45, t);
    keeperPose.weapon = null;
  } else if (t < S.push - 6) {
    // His open hands come to the boy's chest, and stay there a moment: it is he who will push, and why.
    const reach = smoothstep(S.hands, S.hands + 24, t), [cx, cz] = near(.82 - .2 * reach, k);
    keeperPose.x = k.x + cx; keeperPose.z = k.z + cz;
    keeperPose.yaw = toBoy;
    keeperPose.clip = 'Idle';
    keeperPose.moment = (t / 60 / 3) % 1;
    keeperPose.shoulder = 1.5;
    keeperPose.weapon = null;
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
/** The sacrifice's eye. Reduced motion (calm) keeps the beats and holds each one still: no glide, no fall with the boy. */
export function sacrificeShot(run, rig, calm = false) {
  const s = run.story.sacrifice, p = run.story.pupil;
  if (run.stepName !== 'fall' || !s || !p) return false;
  const shot = rig.shot, portrait = rig.camera.aspect < 1, t = run.stepTick, k = s.keeper, e = s.edge;
  // Reduced motion holds the beats still: the King where he comes to stand, the boy where he stands.
  const king = calm ? { x: 0, z: S.king.at } : run.enemies.find(f => f.type === 'shadow') ?? { x: 0, z: 10 };
  if (t < S.come) {
    // (a) Wide over the void, from the south-west: the broken edge, the two of them, the stair and the King behind.
    const g = calm ? .5 : smoothstep(0, S.come, t);
    shot.at.set(-5.5 + g * .8, 2.6 + g * .3, e.z + (portrait ? 12 : 9));
    // A tall screen keeps the two of them in its narrow width: it looks toward them, the King above.
    shot.to.set(portrait ? k.x * .6 : 0, 2.6, portrait ? k.z - 2.5 : (k.z + king.z) / 2);
    shot.lens = portrait ? 62 : 46;
  } else if (t >= S.hands && t < S.push) {
    // (b3) From the side, low: the Keeper's open hands on the boy's chest, both faces, and behind them the King running
    // at them: it is the Keeper who will push, to save him.
    const dx = k.x - s.boy.x, dz = k.z - s.boy.z, d = Math.hypot(dx, dz) || 1, ux = dx / d, uz = dz / d;
    const mx = (k.x + s.boy.x) / 2, mz = (k.z + s.boy.z) / 2, side = portrait ? 4.2 : 3.3;
    shot.at.set(mx - uz * side + ux * .6, 1.2, mz + ux * side + uz * .6);   // out over the edge, the King beyond them
    shot.to.set(mx, 1.25, mz - .6);
    shot.lens = portrait ? 58 : 42;
  } else if (t >= S.given && t < S.push) {
    // (b2) From the cloak on the eye is Tavi's: from behind him, back and to the side, so that he stands at the left
    // third, seen from behind, and his master's face and hands at the right third, looking at him; the King's fire small
    // and dark between them in the depth.
    const dx = k.x - s.boy.x, dz = k.z - s.boy.z, d = Math.hypot(dx, dz) || 1, ux = dx / d, uz = dz / d;
    const up = calm ? 1 : smoothstep(S.rise, S.rise + 45, t), tall = portrait, back = tall ? 3.8 : 2.5, side = tall ? 1.25 : 1.25;
    shot.at.set(s.boy.x - ux * back + uz * side * SIDE, 1.55, s.boy.z - uz * back - ux * side * SIDE);
    const f = tall ? .62 : .62;
    shot.to.set(s.boy.x + dx * f, 1.2 + .45 * up, s.boy.z + dz * f);
    shot.lens = tall ? 58 : 38;
  } else if (t < S.push) {
    // (b) Close, outside the edge at the boy's eye: both faces; the King's dark shape fills the picture behind them.
    const g = calm ? .5 : smoothstep(S.come, S.given, t), bx = calm ? s.boy.x : p.x;
    shot.at.set((k.x + bx) / 2 + .15, 1.05, e.z + (portrait ? 3.6 : 2.6) - g * .3);
    shot.to.set((k.x + bx) / 2, 1.2 + g * .15, k.z - .2);
    shot.lens = portrait ? 56 : 40;
  } else if (t < S.near) {
    // (c1) Close, just below and outside the edge, falling with him: the boy large in the lower third, face and hand up,
    // the red cloth blowing up past him; right above, the Keeper leaning out with his open hand, the King only dark
    // and fire behind his back.
    // Still: where he is a third of the way through his fall, the eye does not follow him down.
    const b = calm ? { x: s.boy.x, y: -.45, z: s.boy.z + 1.1 } : p;
    shot.at.set(b.x + .5, b.y - 1.5, b.z + 2.6);
    shot.to.set((b.x + k.x) / 2, b.y + 1.6 + (1.8 - b.y) * .55, (b.z + e.z) / 2 - .4);
    shot.lens = portrait ? 62 : 48;
  } else {
    // (c2) The eye draws back and down over the void, out from the edge more than below it (looking up about 25
    // degrees): the top of the stub, the Keeper's whole figure dark against the King's rib fire and the pale eye of the
    // storm behind. He stays large (9 m at first, 14 m at the end): a quarter of the frame at 9.4 s, an eighth at 11 s.
    const f = calm ? .5 : clamp((t - S.near) / (S.long - S.near), 0, 1), d = 8.6 + 5.4 * smoothstep(0, 1, f), up = 25 * Math.PI / 180;
    const kz = e.z - .45, from = calm ? 1 : clamp((t - S.near) / 20, 0, 1);
    tmp.set(k.x * .6 + 1.4, 1.1 - Math.sin(up) * d, kz + Math.cos(up) * d);
    // Out of the falling shot without a jump: the first half second carries the eye from where it fell.
    if (from < 1) tmp.lerp(last, 1 - from);
    shot.at.copy(tmp);
    // A tall screen looks a little higher: the underside of the stub stays out of its lower half.
    shot.to.set(k.x * .8, portrait ? 2.6 : 1.6, kz - 1.2);
    shot.lens = 38;
  }
  if (t < S.near) last.copy(shot.at);
  shot.on = 1;
  shot.free = true;
  return true;
}

/** How the scene lights: whether the fires are out, and how strong the King's rib fire burns on them (0 to ~1.5). */
export function sacrificeLight(run, out = {}) {
  const on = run.stepName === 'fall' && !!run.story.sacrifice, t = on ? run.stepTick : 0;
  out.dark = on ? 1 : 0;
  // The King's fire is the last light: it grows as he comes and runs, closes with the claws and is out at S.dark.
  out.ribs = on ? (.35 + 1.1 * smoothstep(0, S.king.reach, t)) * (1 - smoothstep(S.claws, S.dark, t)) : 0;
  return out;
}
