// The rig supplies the actual brow in world coordinates. All three views use one arc.
import * as THREE from 'three';
import { smoothstep } from '../../../geometry.js';
import { GUARDIAN, SQUARE, ground } from '../../../levels/vigil/land.js';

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
  out.clip = t < 120 ? 'Smash' : 'Idle';
  out.moment = t < 60 ? .06 + .23 * smoothstep(4, 60, t) : t < 120 ? .29 + .71 * smoothstep(60, 120, t) : 0;
  out.weapon = t < 120 ? 'hammer' : 'sword';
  return out;
}
