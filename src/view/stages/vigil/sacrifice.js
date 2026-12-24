// The sacrifice (scene-5-sacrifice.png), the heart of the prologue, about 34 s of the step `fall`, at the south edge of the
// square where the bridge broke off. Every fire is out; a cold moon behind, and one warm light: the fire in the King's
// ribs, growing as he comes. Three shots:
//   (a) wide, 2.5 s: the broken edge, the Keeper on one knee, the boy running to him, the King coming down the stair;
//   (b) close, from outside the edge at the boy's eye: both faces, the cloak goes round him, the fragment into his hand,
//       "Take it. Light them again."; behind them the King's shape fills the picture, claws rising;
//   (c) the push, then from below: Tavi falls toward us, red cloth round him, hand up, "Master! No!"; on the edge the
//       small bare figure, his open hand, then he turns to the King; the claws close; the cloud; the water.
// The rules hold the times and places (src/levels/vigil/pupil.js); this is the picture's part.
import * as THREE from 'three';
import { clamp, smoothstep } from '../../../geometry.js';
import { captionBand, solve } from '../../framing.js';
import { SACRIFICE as S } from '../../../levels/vigil/pupil.js';
import { BRIDGE, ground } from '../../../levels/vigil/land.js';
import { lasts } from '../../../app/captions.js';
import { EYE19 } from './isle.js';

// The ending's voices in seconds (public/voice/NAME.ogg): how long each line's caption stays (src/app/captions.js).
const VOICE = { over: 4.61, look: 2.78, blade: 3.91, keeper: 1.81, cant: 2.06, can: 2.38, live: 2.47, master: 1.31 };
/** Is a line's caption on screen at tick t of the step? */
export const captionAt = t => S.lines.some(([at, name]) => t >= at && t < at + lasts(name, VOICE[name]) * 60);

/**
 * Stone between two points, from the rules' own ground (for the framing check only, never the game's eye): the
 * square's rock under its floor, the bridge's deck while it stands, the balustrades along their edges. Cheap: a sample
 * every 25 cm.
 */
export function stoneOf(run) {
  const solid = (x, y, z) => {
    const w = ground.walk(x, z), h = ground.height(x, z), gone = ground.hole(Math.max(-BRIDGE.half, Math.min(BRIDGE.half, x)), z, run);
    if (gone) return false;
    if (w <= 0) return y < h - .02 && y > h - (z < BRIDGE.foot ? 30 : 1.6);
    return w < .45 && y < h + 1.05 && y > h - 1.6;
  };
  const at = new THREE.Vector3();
  return (eye, to) => {
    const n = Math.ceil(eye.distanceTo(to) / .25);
    for (let i = 1; i < n - 1; i++) { at.copy(eye).lerp(to, i / n); if (solid(at.x, at.y, at.z)) return true; }
    return false;
  };
}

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
  [S.lines.find(([, n]) => n === 'look')[0] + 100, 'KneelTalk', { L: 'shoulderR' }],              // at the cut to 13b his hand is down on the boy's shoulder: his face clean
  [S.shard - 20, 'KneelTalk', { L: 'give', R: 'give' }], // the broken blade across the boy's palms, his hands on the boy's
  [S.cloak, 'KneelCloak', {}],                           // the clasp at the boy's throat, then his hands on his shoulders
  [S.given + 10, 'KneelTalk', { L: 'shoulderR' }],
  [S.lines.find(([, n]) => n === 'cant')[0] - 10, 'KneelTalk', {}],                  // "No! I can't!": his hands down, the boy's face clean
  [S.lines.find(([, n]) => n === 'can')[0] - 22, 'KneelTalk', { L: 'cheek' }],                   // "You can. Light them again.": his palm on the boy's cheek
  [S.rise, 'StandUp', {}],
  [S.hands, 'HandsChest', {}],                           // his palms come to the boy's chest, and stay
  [S.push, 'Push', {}],
  [S.stand, 'HoldKing', {}, 'king']
];
const TAVI_ACTS = [
  [S.between, 'BraveBetween', {}, 'king'],             // between them, arms wide, his lantern before the King (lane faces)
  [S.lines.find(([, n]) => n === 'look')[0] - 30, 'ListenLook', {}], [S.shard - 10, 'TakeBlade', {}], [S.cloak, 'ListenLook', {}], [S.lines.find(([, n]) => n === 'cant')[0], 'ShakeHead', {}],
  [S.lines.find(([, n]) => n === 'can')[0] - 32, 'ListenLook', {}],
  [S.push, 'FallReach', {}, 'keeper'],                  // turned to the eye below, head above his hips, reaching up (lane faces)
  [S.lights, null, {}]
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
    // Only once the boy stands at his mark by him: while Tavi stands frozen or runs in between, he stays down, reaching.
    const home = Math.hypot(p.x - s.boy.x, p.z - s.boy.z);
    const [cx, cz] = near(.82, k), c = smoothstep(S.come, S.come + 60, t) * smoothstep(1.6, .4, home);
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
// The ending as storyboarded (cards 9-20, the driver's notes). Each beat names its subjects and their size, and the
// framing tool (view/framing.js) moves a wanted eye to the other shoulder or round small arcs until the subjects are in
// the frame at that size, at least 80 % visible, nothing within .8 m of the lens. The marks: the edge at e.z (open air
// to the south, +z); the Keeper 0.82 m from the boy in the picture (the acts move him); the King from the north.
const lineAt = name => S.lines.find(([, n]) => n === name)[0];
// 12 holds until the boy has come back round to his mark (measured: tick 762), so 13a never starts on an empty
// square or his back.
const HOME = S.back + 62;
const LOOK = lineAt('look'), BLADE = lineAt('blade'), KEEPER = lineAt('keeper'), CANT = lineAt('cant'), CAN = lineAt('can');
const V = () => new THREE.Vector3();
const want = { eye: V(), aim: V(), lens: 40 }, solved = { key: '', eye: V(), lift: 0 }, shown = { beat: '', t: -1, eye: V(), aim: V() };
const bodies = { keeper: { a: V(), b: V(), r: .32 }, tavi: { a: V(), b: V(), r: .25 }, king: { a: V(), b: V(), r: .95 } };
const heads = { keeper: V(), tavi: V(), king: V() };

/** The bodies and heads at t, as the picture has them (kneeling, standing, falling), for the framing tool. */
function cast(run, t, k, b, p, king, calm = false) {
  // Measured in the lab (head bones): kneeling his face is at 1.4 m, risen only 1.47 m (he stays bent over the boy).
  const standing = smoothstep(S.rise, S.rise + 45, t), ky = 1.4 + .07 * standing;
  // Where the picture draws him (his lean over the edge included), else his mark.
  const drawn = sacrificePose(run, 0), kx = drawn?.x ?? k.x, kz = drawn?.z ?? k.z;
  heads.keeper.set(kx, ky, kz);
  bodies.keeper.a.set(kx, .25, kz); bodies.keeper.b.set(kx, ky - .25, kz);
  // Falling (FallReach) he lies back-down in the air, his head a little above his hips and toward his master.
  const lying = smoothstep(S.push + 10, S.push + 34, t), ty = (p.y ?? 0) + 1.39 - .79 * lying;
  heads.tavi.set(p.x, ty, p.z - .5 * lying);
  bodies.tavi.a.set(p.x, (p.y ?? 0) + .25, p.z); bodies.tavi.b.set(p.x, ty - .22, p.z);
  // Measured in the lab: his head bone at y 4.62, .55 m behind his centre (the model is made bowed); the mask's face
  // about .35 m above that bone.
  // Bowed toward the Keeper in card 11 (want.bow 40): the mask comes down and forward.
  const bowed = calm ? (t >= S.crack && t < S.run ? 1 : 0) : smoothstep(S.crack, S.crack + 30, t) * (1 - smoothstep(S.crack + CRACK.close, S.crack + CRACK.close + 5, t));
  heads.king.set(king.x, 4.97 - .45 * bowed, king.z - .5 + .4 * bowed);
  bodies.king.a.set(king.x, .6, king.z); bodies.king.b.set(king.x, 3.9, king.z);
}
const face = (who, r) => ({ head: heads[who], r, body: bodies[who], points: [heads[who],
  heads[who].clone().add(new THREE.Vector3(r, 0, 0)), heads[who].clone().add(new THREE.Vector3(-r, 0, 0)), heads[who].clone().add(new THREE.Vector3(0, r, 0))] });
const thing = (at, r, body = null) => ({ body, points: [at, at.clone().add(new THREE.Vector3(r, 0, 0)), at.clone().add(new THREE.Vector3(-r, 0, 0)), at.clone().add(new THREE.Vector3(0, 0, r))] });

export function sacrificeShot(run, rig, calm = false) {
  const s = run.story.sacrifice, p = run.story.pupil;
  if (run.stepName !== 'fall' || !s || !p) return false;
  const shot = rig.shot, aspect = rig.camera.aspect, portrait = aspect < 1, t = run.stepTick, e = s.edge, b = s.boy;
  // The Keeper where the picture has him (0.82 m from the boy along their line).
  const k = { x: b.x + (s.keeper.x - b.x) * .76, z: b.z + (s.keeper.z - b.z) * .76 };
  const king = calm ? { x: 0, z: S.king.at } : run.enemies.find(f => f.type === 'shadow') ?? { x: 0, z: 10 };
  // Reduced motion holds the boy still where each of his beats leaves him.
  const tavi = !calm ? p : t >= S.run && t < S.back ? { x: .1, y: 0, z: s.keeper.z - 5.2 } : t >= S.over ? { x: b.x, y: -.6, z: b.z + 1.3 } : p;
  cast(run, t, k, b, tavi, king, calm);
  const mx = (k.x + b.x) / 2, mz = (k.z + b.z) / 2, lens = (wide, tall) => portrait ? tall : wide;
  let subjects = null, size = 'any', beat = '', through = null, insert = false;
  const set = (ax, ay, az, tx, ty, tz, l) => { want.eye.set(ax, ay, az); want.aim.set(tx, ty, tz); want.lens = l; };
  if (t < S.come) {
    // 9: the Keeper fallen by his broken blade, a third of the height; the King small on the stair, coming.
    // A slow push in over the shot: the one move in the stillness before the King speaks.
    const push = calm ? 0 : smoothstep(0, S.come, t) * .12;
    beat = '9'; set(k.x - 2.6 * (1 - push), 1.3, e.z + 3.4 - (e.z + 3.4 - k.z) * push, k.x * .4, 1.3, k.z - 2.5, lens(40, 58)); subjects = [face('keeper', .16)]; size = 'wide';
  } else if (t < S.crack) {
    // 10 (kept): low at the Keeper's side, his face in profile under the King who stands over him before the moon,
    // a slow push in. "It is over, old man."
    const g = calm ? 0 : smoothstep(S.come, S.crack, t);
    const far = portrait ? 1.7 : 1;      // a phone held upright: further west, so his cloak does not fill half of it
    // West of him, low: the King huge against the temple and the moon, the Keeper's face in profile at the right.
    const T = [-1.9, 1.05, .75, 50];
    const Q = [.3, 2.0, -4];
    beat = '10'; set(mx + (T[0] - .4 * g) * far, T[1], mz + T[2] * far, mx + Q[0], Q[1], mz + Q[2], lens(T[3], 84));      // east, a little north, low: his face in profile under the King
    subjects = [face('keeper', .16)]; size = 'any';
  } else if (t < S.run) {
    // 11: level with his mask: for one breath it cracks (lane faces' king.js), everything dark but the crack.
    // The mask alone fills half the frame; round him so the dark stands behind, not the lit stair.
    // From near where the Keeper kneels, 46 degrees to the King's left (dark behind, no statue), level with his lowered mask: into the mask from the
    // front, a long lens.
    const A = [46, -.2, 9, 6.8], a = A[0] * Math.PI / 180, h = heads.king;
    beat = '11'; set(h.x + Math.sin(a) * A[2], h.y + A[1], h.z + Math.cos(a) * A[2], h.x, h.y, h.z, lens(A[3], 18));
    subjects = [face('king', .3)]; size = 'mask';
  } else if (t < HOME) {
    // 12: from the side: the King at the left, huge; the boy runs through the picture into the middle and stands, arms
    // wide, his lantern up; the Keeper at the right on the ground, reaching for him. The void lies behind us.
    const cz = portrait ? (tavi.z + k.z) / 2 - .6 : k.z - 4.6;      // wide: the boy's mark in the middle      // tall: the two of them, the King above
    // Wide: low, behind the King's left foot, so he looms over the frame's left; the boy in the middle faces him, his
    // master beyond on the ground at the right.
    // Low behind the King's left leg, a long lens: his leg huge at the right, the boy between, his master beside him.
    set(king.x - 1.1, .7, king.z - 2.95, .1, 1.0, s.keeper.z - 5.2, lens(19, 33));    // on his mark: he runs into the picture
    beat = '12';
    // (He runs into the picture: he is its subject once he has come.)
    // The boy running across is the shot's action, not something in the way of it.
    // The King's leg is the shot's frame, not something in the way.
    // Running in and walking back to his master the boy is the action, not something in the way.
    const moving = t < S.between - 20 || t >= S.back;
    through = moving ? [bodies.tavi, bodies.king] : [bodies.king];
    subjects = moving ? [face('keeper', .16)] : [face('tavi', .14), face('keeper', .16)]; size = 'wide';
  } else if (t < LOOK + 100) {
    // 13a (kept): profile two-shot from the north at their eyes: his hand on the boy's cheek.
    beat = '13a'; set(mx, 1.15, mz - 2.6, mx, 1.15, mz, lens(32, 48)); subjects = [face('keeper', .16), face('tavi', .14)]; size = 'any';
  } else if (t < BLADE) {
    // 13b: over the Keeper's shoulder, higher and further out: Tavi's face, the shoulder a quarter at most.
    // Over the Keeper's other shoulder (the side away from his arm): the boy's free cheek, both eyes and his mouth to us.
    const U = [1.5, .85, .7];
    beat = '13b'; set(k.x + U[1], U[0], k.z + U[2], b.x, 1.33, b.z, lens(26, 26)); subjects = [face('tavi', .14)]; size = 'close';
  } else if (t < S.cloak) {
    // 14: four hands and the broken blade from above at 45 degrees; its small glow lights the palms.
    const hands = new THREE.Vector3(mx - .185, .856, mz + .053);      // the boy's fist round the grip (measured by lane faces)
    // A true insert: low at the hands, square to the line between them from the north (the void dark behind), close:
    // four hands and the broken blade fill half the picture, the heads out of it above (chins at most).
    // Measured by lane faces with the Keeper in the scene (tick 1060): low, under his forearm, to the boy's front-left;
    // the boy's fist closes round the grip, the Keeper's forearm over the top, the void and the King's feet behind.
    beat = '14'; set(mx + .317, .796, mz + .382, mx - .185, .856, mz + .053, lens(35, 70)); insert = true;
    subjects = [thing(hands, .12, bodies.tavi)]; size = 'any';
  } else if (t < KEEPER + 16) {      // (15b a little after his line starts: his forearm leaves his own mouth first)
    // 15a: from the side as 13a: he lays the cloak round him, both faces seen.
    beat = '15a'; set(mx, 1.2, mz - 2.7, mx, 1.15, mz, lens(32, 48)); subjects = [face('keeper', .16), face('tavi', .14)]; size = portrait ? 'medium' : 'two';
  } else if (t < CANT - 10) {
    // 15b: over Tavi's shoulder onto the Keeper's face. "You are the Keeper now."
    beat = '15b'; set(b.x - .85, 1.45, b.z - .7, k.x, heads.keeper.y - .1, k.z, lens(28, 28)); subjects = [face('keeper', .16)]; size = 'close';
  } else if (t < CAN - 12) {
    // 15c: as 13b, onto Tavi's face. "No! I can't!"
    beat = '15c'; set(k.x + .85, 1.5, k.z + .7, b.x, 1.33, b.z, lens(26, 26));      // as 13b: over his other shoulder
    subjects = [face('tavi', .14)]; size = 'close';
  } else if (t < S.hands) {
    // 15d (kept): the Keeper's face, his palm on the boy's cheek, "You can. Light them again."; he rises.
    const up = calm ? 0 : smoothstep(S.rise, S.rise + 45, t);
    // His most important line: his face whole all the time (chin to hair), a slow push in as he speaks.
    const near = calm ? 0 : smoothstep(CAN - 12, S.hands, t) * .1;
    beat = '15d'; set(b.x - .6 * (1 - near), 1.25 + .3 * up, b.z - .5 * (1 - near), k.x, heads.keeper.y - .12, k.z, lens(34, 44));      // the aim on his face as he rises: eyes in the upper third
    subjects = [face('keeper', .16)]; size = 'any';
  } else if (t < S.push - 44) {
    // 16a: the Keeper's face nearly frontal, close; the King's light growing on his edge. "Forgive me, boy. Live."
    beat = '16a'; set(k.x - 1.9, 1.35, k.z - .7, k.x, 1.55, k.z, lens(26, 26)); subjects = [face('keeper', .16)]; size = 'close';
  } else if (t < S.push - 8) {
    // 16b: his palms on the boy's chest.
    // On the boy's chest, toward his master: the palms lie there.
    const toK = Math.atan2(k.x - tavi.x, k.z - tavi.z), chest = new THREE.Vector3(tavi.x + Math.sin(toK) * .2, 1.0, tavi.z + Math.cos(toK) * .2);
    beat = '16b'; if (portrait) set(mx - 1.1, 1.4, mz - 2.4, mx, 1.4, mz, 46); else set(mx - .4, 1.2, mz - 1.4, mx, 1.55, mz, 31);   // both faces: the best picture of the ending (the palms are 16c's)
    subjects = [face('keeper', .16), face('tavi', .14)]; size = 'any';          // the two faces (the palms are 16c's)
  } else if (t < S.over) {
    // 16c: the push from the side, both in full figure at the edge: from out in the air east of the stub, high enough
    // to see over its balustrade, the edge a vertical line; the deck and the Keeper at the right, sky between them, the
    // boy out over the dark at the left.
    beat = '16c'; set(5, 1.4, e.z + 2.5, 0, 1.1, e.z - .6, lens(40, 70));
    subjects = [face('keeper', .16), face('tavi', .14)]; size = 'wide';
  } else if (t < S.lights) {
    // 17: we fall WITH Tavi: he is near us, back down, the cloak flying up round him, his hand up; above, against the
    // moon and the King's fire, the Keeper holds the claws. This is the picture the author asked for.
    const f = calm ? .5 : clamp((t - S.over) / (S.lights - S.over), 0, 1);
    const deep = Math.max(0, -(tavi.y ?? 0));            // out in the void as we fall, clear of the rock under the edge
    // Out as deep as it sinks, so the line to the Keeper clears the broken edge.
    beat = '17'; set(tavi.x + 1.2, (tavi.y ?? 0) - .7 - f * .3, e.z + 4.4 + deep * .9,
      // The edge above, and the boy kept whole in the picture: the aim leans a third toward him.
      (k.x * .7 + king.x * .3) * .67 + tavi.x * .33, 2.2 * .67 + ((tavi.y ?? 0) + 1) * .33, (e.z - .8) * .67 + tavi.z * .33, lens(50, 72));
    subjects = [face('tavi', .14), face('keeper', .16)]; size = 'any';
  } else if (t < S.sparks + 150) {
    // 18: from below, a slow push: the temple's lights die row by row; then the four sparks break out of the dome one
    // after another, four bodies in four colours.
    const g = calm ? 0 : smoothstep(S.lights, S.sparks + 150, t);
    // East of the temple's rock and past the statues, low: the dome against the moon, the sky open for the four.
    beat = '18'; set(60 - g * 6, 4 + g * 3, 10 - g * 8, 0, 46, -62, lens(50, 66));
  } else if (t < S.alone) {
    // 19: high over the southern sea, looking north at the isle with the moon's path beyond it and the temple far
    // on the horizon: the four come out of the dark toward us and fall far apart onto the isle, each lighting its place.
    beat = '19'; set(EYE19.x, EYE19.y, EYE19.z, 0, 10, 330, lens(40, 62));
  } else {
    // 20 (kept): the dark temple, only the King's ribs on the edge, alone; then the cloud closes.
    beat = '20'; set(5.5, 1.2, 27, king.x, 3.2, king.z, lens(40, 56));
  }
  const blockers = Object.values(bodies).filter(b => !(Array.isArray(through) ? through.includes(b) : b === through));
  // Framed for a line a little before it shows, so the eye has eased there when it does.
  // An insert (14: the hands) shows no faces by design: its heads are cut on purpose, so the faces rule rests there.
  const spoken = insert ? { band: null, faces: [] } : { band: captionAt(t) || captionAt(t + 24) ? captionBand(aspect) : null, // Whole heads with their hair (the Keeper's white mane, the boy's mop), not only the face.
    faces: ['keeper', 'tavi', 'king'].map(who => ({ head: heads[who].clone().setY(heads[who].y + (who === 'king' ? 0 : .05)), r: who === 'king' ? .5 : .25 })) };
  if (subjects) {
    // Solved once per beat and every 6 ticks in it (the scene moves slowly), the same for both shoulders' tries.
    const key = `${beat}:${calm ? '' : Math.floor(t / (beat === '17' || beat === '11' ? 2 : 6))}:${aspect.toFixed(2)}:${spoken.band && !calm ? 'line' : ''}`;      // a caption coming on frames anew
    if (solved.key !== key) {
      const last = solved.beat === beat ? solved.eye.clone() : null;
      const aimed = want.aim.y;
      // Solved with a margin round each head: people move between two solutions.
      const margin = { band: spoken.band, faces: spoken.faces.map(f => ({ head: f.head, r: f.r * (size === 'close' ? 1.2 : 1) })) };
      solve(want, aspect, subjects, size, blockers, undefined, margin, last);
      solved.key = key; solved.beat = beat; solved.eye.copy(want.eye); solved.lift = want.aim.y - aimed;
    } else { want.eye.copy(solved.eye); want.aim.y += solved.lift; }
    // Within a shot the eye eases to a new solution (a third of the way in about 3 ticks), never jumps.
    // (Card 11 pans with his bowing head: its eye stands still and the aim follows him at once.)
    if (!calm && beat !== '11' && shown.beat === beat && t > shown.t) {
      const k = 1 - .88 ** (t - shown.t);
      want.eye.copy(shown.eye.lerp(want.eye, k)); want.aim.copy(shown.aim.lerp(want.aim, k));
    }
    if (t !== shown.t || shown.beat !== beat) { shown.beat = beat; shown.t = t; shown.eye.copy(want.eye); shown.aim.copy(want.aim); }
  }
  lastSubjects = subjects ? { subjects, size, bodies: blockers, caption: { ...spoken, band: captionAt(t) ? spoken.band : null }, stone: stoneOf(run), insert } : null;
  shot.at.copy(want.eye); shot.to.copy(want.aim); shot.lens = want.lens;
  shot.on = 1;
  shot.free = true;
  return true;
}

/**
 * Card 11, the King's most important picture, over S.crack..S.run: (a) his fires sink, crown to embers, ribs nearly
 * out, his ember eyes die; (b) in the dark moonlit mask the crack runs; (c) the old eye opens, looks at the Keeper,
 * then at the lantern, and closes (lane faces' king.js, inside want.crackSeconds); (d) his fires jolt back.
 */
export const CRACK = { sink: 20, open: 20, close: 116, back: 124 };      // the crack window 1.6 s: crack .3, eye on the Keeper .6, on the lantern .5, lid .2
export function kingCrack(t) {
  const k = t - S.crack;
  return {
    // 0: his fires as they were; 1: sunk to embers.
    sink: smoothstep(0, CRACK.sink, k) * (1 - smoothstep(CRACK.close, CRACK.close + 8, k)),
    crack: k >= CRACK.open && k < CRACK.close ? 1 : 0, seconds: (CRACK.close - CRACK.open) / 60,
    bow: k >= 0 && k < CRACK.close ? 40 : 0
  };
}

/** The ending's beats and what each must show, for the framing test: [from, to, name]. */
export function sacrificeBeats() {
  return [[0, S.come, '9'], [S.come, S.crack, '10'], [S.crack, S.run, '11'], [S.run, HOME, '12'], [HOME, LOOK + 100, '13a'], [LOOK + 100, BLADE, '13b'], [BLADE, S.cloak, '14'],
    [S.cloak, KEEPER + 16, '15a'], [KEEPER + 16, CANT - 10, '15b'], [CANT - 10, CAN - 12, '15c'], [CAN - 12, S.hands, '15d'], [S.hands, S.push - 44, '16a'],
    [S.push - 44, S.push - 8, '16b'], [S.push - 8, S.over, '16c'], [S.over, S.lights, '17']];
}
/** The subjects of the beat at t and its size, as sacrificeShot frames them (for the framing test). */
export function sacrificeSubjects() { return lastSubjects; }
let lastSubjects = null;

export function sacrificeLight(run, out = {}) {
  const on = run.stepName === 'fall' && !!run.story.sacrifice, t = on ? run.stepTick : 0;
  out.dark = on ? 1 : 0;
  // The King's fire is the last light: it grows as he comes and runs, closes with the claws and is out at S.dark.
  // Low while his mask speaks and cracks, so his own fire does not wash out his face; then it grows as he comes.
  // Nearly out while his mask cracks (card 11).
  out.ribs = on ? (.35 + 1.1 * smoothstep(S.run, S.king.reach, t)) * (1 - .94 * kingCrack(t).sink) * (1 - smoothstep(S.claws, S.lights, t))
    + .9 * smoothstep(S.alone - 30, S.alone, t) * (1 - smoothstep(S.dark, S.long, t)) : 0;
  // The temple's windows burn through the farewell and die after the fall, seen from below.
  out.windows = on ? 1 - smoothstep(S.lights + 30, S.sparks - 30, t) : 1;
  return out;
}
