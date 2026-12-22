// The rig supplies the actual brow in world coordinates. All three views use one arc.
import { smoothstep } from '../../../geometry.js';
import { GUARDIAN, SQUARE } from '../../../levels/vigil/land.js';

const brows = new WeakMap();
export function setBrow(run, brow) { brows.set(run, brow); }
export function finishPose(run, hero, mix = 0, out = {}) {
  const guardian = run.enemies.find(e => e.type === 'colossus' && e.state === 'finish');
  if (!guardian) return null;
  const t = guardian.stateTick + mix, from = run.story.guardian.from ?? hero;
  const landing = run.story.guardian.landing ?? { x: SQUARE.r - 1.4, z: SQUARE.z };
  const brow = brows.get(run) ?? { x: GUARDIAN.x - 2, y: GUARDIAN.y + 6, z: GUARDIAN.z };
  const yaw = Math.atan2(brow.x - from.x, brow.z - from.z);
  const targetX = brow.x - Math.sin(yaw) * .8, targetZ = brow.z - Math.cos(yaw) * .8;
  const targetY = brow.y - 1.6;
  const rising = t < 60, k = rising ? smoothstep(0, 60, t) : smoothstep(64, 123, t);
  const ax = rising ? from.x : targetX, ay = rising ? from.y : targetY, az = rising ? from.z : targetZ;
  const bx = rising ? targetX : landing.x, by = rising ? targetY : 0, bz = rising ? targetZ : landing.z;
  out.x = ax + (bx - ax) * k;
  out.y = ay + (by - ay) * k + (k < 1 ? Math.sin(Math.PI * k) * 2.6 : 0);
  out.z = az + (bz - az) * k;
  out.yaw = yaw;
  out.clip = t < 120 ? 'Smash' : 'Idle';
  out.moment = t < 59 ? .06 + .26 * smoothstep(4, 59, t) : t < 120 ? .32 + .68 * smoothstep(59, 120, t) : 0;
  out.weapon = t < 120 ? 'hammer' : 'sword';
  return out;
}
