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
  [S.lines.find(([, n]) => n === 'look')[0] - 10, 'KneelTalk', { L: 'cheek' }],                    // "Look at me, Tavi. Not at him.": his hand turns the boy's chin
  [S.shard - 20, 'KneelTalk', { L: 'give', R: 'give' }], // the broken blade across the boy's palms, his hands on the boy's
  [S.cloak, 'KneelCloak', {}],                           // the clasp at the boy's throat, then his hands on his shoulders
  [S.given + 10, 'KneelTalk', { L: 'shoulderR' }],
  [S.lines.find(([, n]) => n === 'can')[0] - 22, 'KneelTalk', { L: 'cheek' }],                   // "You can. Light them again.": his palm on the boy's cheek
  [S.rise, 'StandUp', {}],
  [S.hands, 'HandsChest', {}],                           // his palms come to the boy's chest, and stay
  [S.push, 'Push', {}],
  [S.stand, 'HoldKing', {}, 'king']
];
const TAVI_ACTS = [
  [S.between, 'BraveBetween', {}, 'king'],             // between them, arms wide, his lantern before the King (lane faces)
  [S.lines.find(([, n]) => n === 'look')[0] - 30, 'ListenLook', {}], [S.shard - 10, 'TakeBlade', {}], [S.cloak, 'ListenLook', {}], [S.lines.find(([, n]) => n === 'cant')[0], 'ShakeHead', {}],
  [S.lines.find(([, n]) => n === 'can')[0] - 32, 'ListenLook', {}], [S.push, null, {}]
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
// The ending as storyboarded (cards 9-20, the driver's notes): each beat its own shot; faces are read in close shots.
// The marks (pupil.js): the edge at e.z (open air to the south, +z); the Keeper kneels 0.82 m from the boy in the
// picture (the acts move him), the King comes from the north.
const lineAt = name => S.lines.find(([, n]) => n === name)[0];
const LOOK = lineAt('look'), BLADE = lineAt('blade'), KEEPER = lineAt('keeper'), CANT = lineAt('cant'), CAN = lineAt('can');
export function sacrificeShot(run, rig, calm = false) {
  const s = run.story.sacrifice, p = run.story.pupil;
  if (run.stepName !== 'fall' || !s || !p) return false;
  const shot = rig.shot, portrait = rig.camera.aspect < 1, t = run.stepTick, e = s.edge, b = s.boy;
  // The Keeper where the picture has him (0.82 m from the boy along their line).
  const k = { x: b.x + (s.keeper.x - b.x) * .76, z: b.z + (s.keeper.z - b.z) * .76 };
  const king = calm ? { x: 0, z: S.king.at } : run.enemies.find(f => f.type === 'shadow') ?? { x: 0, z: 10 };
  const mx = (k.x + b.x) / 2, mz = (k.z + b.z) / 2, lens = (wide, tall) => portrait ? tall : wide;
  const set = (ax, ay, az, tx, ty, tz, l) => { shot.at.set(ax, ay, az); shot.to.set(tx, ty, tz); shot.lens = l; };
  if (t < S.come) {
    // 9: wide over the void: the broken edge, the Keeper down on one knee by his broken blade, the King on the stair.
    const g = calm ? .5 : smoothstep(0, S.come, t);
    set(-5.5 + g * .8, 2.6 + g * .3, e.z + lens(9, 12), portrait ? k.x * .6 : 0, 2.6, portrait ? k.z - 2.5 : (k.z + king.z) / 2, lens(46, 62));
  } else if (t < S.crack) {
    // 10: low behind the Keeper: the King over him, orange from below, filling the sky. "It is over, old man."
    const g = calm ? 0 : smoothstep(S.come, S.crack, t);
    set(k.x + 1.1, .55, k.z + 2.1 - g * .4, king.x, 3.9, king.z, lens(40, 58));
  } else if (t < S.run) {
    // 11: his mask close: for one breath it cracks, old human eyes (lane faces' king.js shows it), then closes.
    set(king.x + .25, 4.15, king.z + 3.3, king.x, 4.45, king.z, lens(26, 40));
  } else if (t < S.back) {
    // 12: low behind the boy as he runs in between them and stands, arms wide: his lantern before the King's shape,
    // the King fills the sky. His bravest moment.
    const bx = calm ? .15 : p.x, bz = calm ? s.keeper.z - 1.7 : p.z;     // still: where he comes to stand
    set(bx - .35, .75, bz + 2.3, king.x * .5 + bx * .5, 3.4, king.z, lens(38, 56));
  } else if (t < LOOK + 100) {
    // 13a: profile two-shot from the north at their eyes: the Keeper's hand turns the boy's face from the King to his.
    set(mx, 1.15, mz - 2.6, mx, 1.15, mz, lens(32, 48));
  } else if (t < BLADE) {
    // 13b: over the Keeper's left shoulder onto Tavi's face. "Look at me, Tavi. Not at him."
    set(k.x + .45, 1.25, k.z - .55, b.x, 1.3, b.z, lens(24, 36));
  } else if (t < S.cloak) {
    // 14: a true insert: four hands and the blade at the boy's chest, no face cut through.
    set(mx, 1.2, mz - .8, mx, .95, mz, lens(26, 38));
  } else if (t < KEEPER) {
    // 15a: the cloak round the boy: a medium two-shot from the north-west, both whole from the waist.
    set(mx - .9, 1.2, mz - 2.3, mx, 1.05, mz, lens(34, 50));
  } else if (t < CANT - 10) {
    // 15b: over Tavi's right shoulder onto the Keeper's face. "You are the Keeper now."
    set(b.x - .5, 1.2, b.z - .45, k.x, 1.05, k.z, lens(24, 36));
  } else if (t < CAN - 12) {
    // 15c: the reverse, over the Keeper's shoulder onto Tavi's face. "No! I can't!"
    set(k.x + .45, 1.2, k.z - .5, b.x, 1.3, b.z, lens(24, 36));
  } else if (t < S.hands) {
    // 15d: the Keeper's face, his palm on the boy's cheek, "You can. Light them again."; he rises.
    const up = calm ? 0 : smoothstep(S.rise, S.rise + 45, t);
    set(b.x - .6, 1.25 + .3 * up, b.z - .5, k.x, 1.05 + .55 * up, k.z, lens(26 + 8 * up, 40 + 8 * up));
  } else if (t < S.push - 44) {
    // 16a: over Tavi's shoulder onto the standing Keeper's face; the King only as light growing on his back.
    set(b.x - .8, 1.45, b.z + .15, k.x, 1.6, k.z, lens(26, 40));
  } else if (t < S.push - 4) {
    // 16b: insert: his palms flat on the boy's chest.
    set(mx + .2, 1.15, mz - .75, mx, 1.0, mz, lens(26, 38));
  } else if (t < S.over) {
    // 16c: the push, wide from the side over the edge.
    const dx = k.x - b.x, dz = k.z - b.z, d = Math.hypot(dx, dz) || 1, ux = dx / d, uz = dz / d, side = lens(3.3, 4.2);
    set(mx - uz * side + ux * .6, 1.2, mz + ux * side + uz * .6, mx, 1.25, mz - .6, lens(42, 58));
  } else if (t < S.lights) {
    // 17: we fall with Tavi, looking up: small against the sky the Keeper turns and wraps his bare arms round the
    // King's claws and holds. The eye goes down slowly; this is the picture we keep.
    const f = calm ? .4 : clamp((t - S.over) / (S.lights - S.over), 0, 1), y = -1.2 - 4 * smoothstep(0, 1, f);
    set(b.x - .4, y, e.z + .9 + f * .6, k.x * .8 + king.x * .2, 2.4, e.z - 1.4, lens(34, 52));
  } else if (t < S.sparks + 120) {
    // 18: from below, through the cloud: the temple's lights die; then four sparks burst out of its dome.
    set(34, -2, 40, 0, 30, -62, lens(46, 62));
  } else if (t < S.alone) {
    // 19: high over the temple, looking south: the four fall far apart, each its own colour and fall.
    set(0, 95, -118, 0, -10, 120, lens(56, 70));
  } else {
    // 20: the dark temple, only the King's ribs on the edge, alone; then the cloud closes.
    set(5.5, 1.2, 27, king.x, 3.2, king.z, lens(40, 56));
  }
  shot.on = 1;
  shot.free = true;
  return true;
}

export function sacrificeLight(run, out = {}) {
  const on = run.stepName === 'fall' && !!run.story.sacrifice, t = on ? run.stepTick : 0;
  out.dark = on ? 1 : 0;
  // The King's fire is the last light: it grows as he comes and runs, closes with the claws and is out at S.dark.
  out.ribs = on ? (.35 + 1.1 * smoothstep(0, S.king.reach, t)) * (1 - smoothstep(S.claws, S.lights, t))
    + .9 * smoothstep(S.alone - 30, S.alone, t) * (1 - smoothstep(S.dark, S.long, t)) : 0;
  // The temple's windows burn through the farewell and die after the fall, seen from below.
  out.windows = on ? 1 - smoothstep(S.lights + 30, S.sparks - 30, t) : 1;
  return out;
}
