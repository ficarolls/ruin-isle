// The rig supplies the actual brow in world coordinates. All three views use one arc.
import { smoothstep } from '../../../geometry.js';
import { GUARDIAN, SQUARE, ground } from '../../../levels/vigil/land.js';

const brows = new WeakMap(), offsets = new WeakMap(), catches = new WeakMap();
const scratchPose = {};
const defaultLanding = { x: SQUARE.r - 1.4, z: SQUARE.z };
const defaultBrow = { x: GUARDIAN.x - 2, y: GUARDIAN.y + 6, z: GUARDIAN.z };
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
export function finishPose(run, hero, mix = 0, out = scratchPose) {
  const guardian = run.enemies.find(e => e.type === 'colossus' && e.state === 'finish');
  if (!guardian) return null;
  const t = guardian.stateTick + mix, from = run.story.guardian.from ?? hero;
  const landing = run.story.guardian.landing ?? defaultLanding;
  const brow = brows.get(run) ?? defaultBrow;
  const yaw = Math.atan2(brow.x - from.x, brow.z - from.z);
  const offset = offsets.get(run) ?? defaultOffset;
  const c = Math.cos(yaw), s = Math.sin(yaw);
  const targetX = brow.x - (offset.x * c + offset.z * s);
  const targetZ = brow.z - (-offset.x * s + offset.z * c);
  const targetY = brow.y - offset.y;
  const rising = t < 60, k = rising ? smoothstep(0, 60, t) : smoothstep(64, 123, t);
  const ax = rising ? from.x : targetX, ay = rising ? from.y : targetY, az = rising ? from.z : targetZ;
  const bx = rising ? targetX : landing.x, by = rising ? targetY : 0, bz = rising ? targetZ : landing.z;
  out.x = ax + (bx - ax) * k;
  out.y = ay + (by - ay) * k + (k < 1 ? Math.sin(Math.PI * k) * 2.6 : 0);
  out.z = az + (bz - az) * k;
  out.yaw = yaw;
  out.brow = brow;
  out.clip = t < 120 ? 'Smash' : 'Idle';
  out.moment = t < 59 ? .06 + .26 * smoothstep(4, 59, t) : t < 120 ? .32 + .68 * smoothstep(59, 120, t) : 0;
  out.weapon = t < 120 ? 'hammer' : 'sword';
  return out;
}
