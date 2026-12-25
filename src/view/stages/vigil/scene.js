// The rig supplies the actual brow in world coordinates. All three views use one arc.
import * as THREE from 'three';
import { smoothstep } from '../../../geometry.js';
import { GUARDIAN, SQUARE, ground } from '../../../levels/vigil/land.js';
import { END, KEEPER_WALK, keeperPath } from '../../../colossus.js';

const brows = new WeakMap(), offsets = new WeakMap(), catches = new WeakMap(), catchRigs = new WeakMap();
const scratchPose = {};
const fallenHeads = new WeakMap();
const defaultLanding = { x: SQUARE.r - 1.4, z: SQUARE.z };
const defaultOffset = { x: 0, y: 1.6, z: .8 };
export function closeCatch(run, king) {
  const last = catches.get(run), loss = run.story.lossAt;
  if (last && last.loss === loss) return last.near;
  // Measured with the real rigs at the closing pose. Choose the path once, so a landing
  // on the stair during the catch cannot bring the hammer back into the Keeper's hand.
  const hero = run.hero, kingY = ground.height(king.x, king.z);
  const near = Math.abs(hero.y - kingY) < .35 && Math.hypot(hero.x - king.x, hero.z - king.z) <= 2.05;
  catches.set(run, { loss, near });
  return near;
}
export function setHammerOffset(run, offset) { if (offset) offsets.set(run, offset); }
export function setBrow(run, brow) { brows.set(run, brow); }
export function setFallenHead(run, head) {
  fallenHeads.set(run, { scene: run.story.guardian.collapse, head });
}
export function fallenHead(run) {
  const record = fallenHeads.get(run);
  return record?.scene === run.story.guardian.collapse ? record?.head : null;
}
// Where the end's calm face comes to rest: on its cheek on clear stone beside the Keeper's landing, a step from him,
// looking along (dx, dz) to where the near eye stands (HEAD_EYE metres off, the two-shot eye HEAD_TWO). The crown
// points to the Keeper. Both eyes stay on the square; no rubble may lie on the way between the face and them (sight).
export const HEAD_EYE = 2.8, HEAD_TWO = 5.4, HEAD_GAP = 1.45;
const WALK = KEEPER_WALK;
const headRests = new WeakMap(), bakedRests = new WeakMap();
/** The whole statue's head where his death clip laid it (the view measures it): it takes the place of the chosen spot. */
export function setHeadRest(run, rest) {
  const scene = run.story.guardian.collapse;
  if (!scene) return;
  const on = k => ({ x: rest.x + rest.dx * k, z: rest.z + rest.dz * k });
  bakedRests.set(scene, { ...rest, sight: [{ a: on(0), b: on(2.2), r: 1.1 }, { a: on(0), b: on(HEAD_TWO), r: .7 }] });
}
export function headRest(run) {
  const story = run.story.guardian, scene = story.collapse;
  if (!scene) return null;
  if (bakedRests.has(scene)) return bakedRests.get(scene);
  if (headRests.has(scene)) return headRests.get(scene);
  if (scene.head && scene.side && story.facing) {
    // The whole statue's head where the rules say it lies, before the view has measured it: its face turned to his
    // back's side and a little toward his feet, the crown away from his body (as the death clips lay it).
    const { fx, fz } = story.facing, sign = scene.side === 'l' ? 1 : -1, sx = fz * sign, sz = -fx * sign;
    const dx = -fx * .9 - sx * .44, dz = -fz * .9 - sz * .44, l = Math.hypot(dx, dz) || 1;
    const rest = { x: scene.head.x, z: scene.head.z, dx: dx / l, dz: dz / l, sx, sz, tilt: .2 };
    const on = k => ({ x: rest.x + rest.dx * k, z: rest.z + rest.dz * k });
    rest.sight = [{ a: on(0), b: on(2.2), r: 1.1 }, { a: on(0), b: on(HEAD_TWO), r: .7 }];
    headRests.set(scene, rest);
    return rest;
  }
  const keeper = story.landing ?? defaultLanding, gx = story.x ?? GUARDIAN.x, gz = story.z ?? GUARDIAN.z;
  let ux = keeper.x - gx, uz = keeper.z - gz;
  const d = Math.hypot(ux, uz) || 1; ux /= d; uz /= d;
  const inside = (x, z, margin) => Math.hypot(x - SQUARE.x, z - SQUARE.z) <= SQUARE.r - margin;
  // The stair's middle way to the north stays clear, as for all the rubble.
  const offStair = (x, z) => Math.abs(x - SQUARE.x) >= 3.4 || z >= SQUARE.z - 4.4;
  let best = null;
  // Beside him first (a quarter turn from the giant), the eye looking back toward the ruin; on a cramped rim further round.
  for (const sign of [1, -1]) for (const swing of [0, .4, -.4, .8, -.8, 1.2, -1.2, 1.6, -1.6]) for (const turn of [0, .3, -.3, .6, -.6, .9, -.9, 1.2, -1.2, 1.6, -1.6, 2, -2]) {
    const a = sign * Math.PI / 2 + swing, sx = ux * Math.cos(a) - uz * Math.sin(a), sz = uz * Math.cos(a) + ux * Math.sin(a);
    const x = keeper.x + sx * HEAD_GAP, z = keeper.z + sz * HEAD_GAP;
    // The eye stands away from the giant, so the ruin is behind the face; turned when the square is too small for it.
    const dx = ux * Math.cos(turn) - uz * Math.sin(turn), dz = uz * Math.cos(turn) + ux * Math.sin(turn);
    if (!inside(x, z, 1.4) || !offStair(x, z)) continue;
    const far = Math.max(Math.hypot(x + dx * HEAD_EYE - SQUARE.x, z + dz * HEAD_EYE - SQUARE.z), Math.hypot(x + dx * HEAD_TWO - SQUARE.x, z + dz * HEAD_TWO - SQUARE.z));
    if (far > SQUARE.r - .7) continue;
    // The near eye must not stand in the giant's mound.
    if (Math.hypot(x + dx * HEAD_EYE - gx, z + dz * HEAD_EYE - gz) < 4.5) continue;
    const cost = Math.abs(turn) * 2 + Math.abs(swing) * 1.5 + (sign > 0 ? 0 : .3) + far * .02;
    // The crown lies across the eye's line, on the Keeper's side.
    const side = -sx * -dz + -sz * dx >= 0 ? 1 : -1;
    if (!best || cost < best.cost) best = { cost, x, z, dx, dz, sx: -dz * side, sz: dx * side, tilt: .2 };
  }
  if (!best) {
    const dx = SQUARE.x - keeper.x, dz = SQUARE.z - keeper.z, l = Math.hypot(dx, dz) || 1;
    // No room anywhere: toward the middle of the square, looking across it, the crown to the Keeper's side.
    best = { cost: 0, x: keeper.x + dx / l * HEAD_GAP, z: keeper.z + dz / l * HEAD_GAP, dx: -dz / l, dz: dx / l, sx: -dx / l, sz: -dz / l, tilt: .2 };
  }
  delete best.cost;
  // A wide clear patch in front of the face, a narrower way on to the far eye.
  const on = k => ({ x: best.x + best.dx * k, z: best.z + best.dz * k });
  best.sight = [{ a: on(0), b: on(2.2), r: 1.1 }, { a: on(0), b: on(HEAD_TWO), r: .7 }];
  headRests.set(scene, best);
  return best;
}
export function setCatchRig(run, rig) { if (rig) catchRigs.set(run, rig); }
export function spearCatchPoint(run) {
  const rig = catchRigs.get(run), spear = rig?.group.getObjectByName('KeeperSpear');
  if (!spear?.visible) return null;
  const right = rig.bones.mixamorigRightHand.getWorldPosition(new THREE.Vector3());
  const left = rig.bones.mixamorigLeftHand.getWorldPosition(new THREE.Vector3());
  return right.lerp(left, .5);
}
export function braceKneePoint(run) {
  const knee = catchRigs.get(run)?.bones.mixamorigLeftLeg;
  return knee?.getWorldPosition(new THREE.Vector3());
}
const mourning = { name: 'Mourn', t: 0, until: 1e9, who: 'keeper' }, walking = { name: 'Walk', t: 0, until: 1e9, who: 'keeper', phase: 0, stride: 0 };
function mourn(act, seconds) {
  mourning.t = Math.max(0, seconds);
  return mourning;
}
export function finishPose(run, hero, mix = 0, out = scratchPose) {
  const guardian = run.enemies.find(e => e.type === 'colossus' && e.state === 'finish');
  if (!guardian) return null;
  const t = guardian.stateTick + mix, from = run.story.guardian.from ?? hero;
  const landing = run.story.guardian.landing ?? defaultLanding;
  const brow = brows.get(run) ?? { x: guardian.x + guardian.fx * 2, y: GUARDIAN.y + 6, z: guardian.z + guardian.fz * 2 };
  const yaw = Math.atan2(-guardian.fx, -guardian.fz);
  const offset = offsets.get(run) ?? defaultOffset;
  const c = Math.cos(yaw), s = Math.sin(yaw);
  const targetX = brow.x - (offset.x * c + offset.z * s);
  const targetZ = brow.z - (-offset.x * s + offset.z * c);
  const targetY = brow.y - offset.y;
  const rising = t < 60, k = rising ? smoothstep(0, 60, t) : smoothstep(60, 111, t);
  const ax = rising ? from.x : targetX, ay = rising ? from.y : targetY, az = rising ? from.z : targetZ;
  const bx = rising ? targetX : landing.x, by = rising ? targetY : 0, bz = rising ? targetZ : landing.z;
  out.x = ax + (bx - ax) * k;
  out.y = ay + (by - ay) * k + (rising ? Math.sin(Math.PI * k) * 2.1 : 0);
  out.z = az + (bz - az) * k;
  // Stay on the outside of the guardian on the approach, even from behind.
  // In the last instant the hammer reaches across the gap to the brow.
  const radius = guardian.radius + run.tuning.hero.radius;
  const dx = bx - ax, dz = bz - az, length = dx * dx + dz * dz;
  const nearest = length ? THREE.MathUtils.clamp(((guardian.x - ax) * dx + (guardian.z - az) * dz) / length, 0, 1) : 0;
  if (Math.hypot(ax + dx * nearest - guardian.x, az + dz * nearest - guardian.z) < radius) {
    const a = Math.atan2(ax - guardian.x, az - guardian.z), b = Math.atan2(bx - guardian.x, bz - guardian.z);
    const angle = a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * k;
    // At the brow the Keeper is airborne: let the forged hammer reach its actual contact point.
    // The take-off and landing still clear the entire standing body's solid.
    const contactRadius = Math.min(radius, Math.hypot(targetX - guardian.x, targetZ - guardian.z));
    const gap = THREE.MathUtils.lerp(Math.max(rising ? radius : contactRadius, Math.hypot(ax - guardian.x, az - guardian.z)),
      Math.max(rising ? contactRadius : radius, Math.hypot(bx - guardian.x, bz - guardian.z)), k);
    out.x = guardian.x + Math.sin(angle) * gap;
    out.z = guardian.z + Math.cos(angle) * gap;
  }
  out.yaw = yaw;
  out.brow = brow;
  out.act = null;
  out.bladeDown = 0;
  out.clip = t < 120 ? 'Smash' : 'Idle';
  out.moment = t < 60 ? .06 + .23 * smoothstep(4, 60, t) : t < 120 ? .29 + .71 * smoothstep(60, 120, t) : 0;
  out.weapon = t < 120 ? 'hammer' : 'sword';
  // When the dust has settled he turns to the calm head that lies beside him; then he walks to it (the whole statue's
  // end: to keeperEnd beside the head), and stands with the sword lowered.
  const rest = t >= END.dust ? headRest(run) : null, end = run.story.guardian.keeperEnd;
  if (rest) {
    const toHead = Math.atan2(rest.x - out.x, rest.z - out.z), k = smoothstep(END.dust, END.head, t);
    out.yaw = yaw + Math.atan2(Math.sin(toHead - yaw), Math.cos(toHead - yaw)) * k;
  }
  const path = rest && end && t >= WALK.from ? keeperPath(run.story.guardian, t) : null;
  if (path) {
    // His walk round the crown to beyond the head (the rules' line, colossus.keeperPath).
    out.x = path.x; out.z = path.z;
    if (path.walking) {
      // A walk (acting.js Walk over the stance), its steps by the ground walked, shorter as he slows; facing where he
      // goes, the sword low.
      out.yaw = Math.atan2(path.b.x - path.a.x, path.b.z - path.a.z);
      out.clip = 'Idle';
      out.moment = 0;
      walking.phase = path.walked * WALK.cycles * Math.PI * 2;
      walking.stride = Math.min(1, path.pace * 1.6);
      walking.t = (t - WALK.from) / 60;
      out.act = walking;
      out.bladeDown = .8;
    } else {
      const toHead = Math.atan2(rest.x - out.x, rest.z - out.z), turn = smoothstep(0, 24, t - WALK.from - path.span);
      const walked = Math.atan2(path.b.x - path.a.x, path.b.z - path.a.z);
      out.yaw = walked + Math.atan2(Math.sin(toHead - walked), Math.cos(toHead - walked)) * turn;
      // Stopped at the head: the sword low, the head bowed, still.
      if (t >= WALK.from) {
        out.act = mourn(out.act, (t - WALK.from - path.span) / 60);
        out.bladeDown = .8 + .2 * smoothstep(0, 50, t - WALK.from - path.span);
      }
    }
  }
  return out;
}
