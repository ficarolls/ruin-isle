// A low doorway when the water is out, a cracked skylight above the tide.
// The broken slab makes the way back up. The air pocket only opens with it.
import { touches } from '../../../enemies.js';
import { HALL, HULL } from './land.js';

const slab = (id, x0, x1, z0, z1, top = .6) => ({ id, name: id < 4045 ? 'vault' : 'pier', x0, x1, z0, z1, top, low: top - .65 });
export const ROOF = [
  slab(4041, HALL.x0, -137, HALL.z0, HALL.z1), slab(4042, -133, HALL.x1, HALL.z0, HALL.z1),
  slab(4043, -137, -133, HALL.z0, -438), slab(4044, -137, -133, -426, HALL.z1)
];
// The broken viaduct between the Gull's stair and the hall. Short gaps even at middle water.
export const PIERS = Array.from({ length: 8 }, (_, i) =>
  slab(4045 + i, -99 - i * 6, -94 - i * 6, -400, -396, .25));
for (let i = 0; i < 4; i++) PIERS.push(slab(4053 + i, -139, -135, -406 - i * 6, -401 - i * 6, .25));

const panel = (id, x, z, y, hl, hw, yaw = 0, pitch = 0) => {
  const pose = { x, z, y, yaw, pitch, roll: 0 };
  return { id, pose, prev: pose, hl, hw, fixed: true };
};
// The exposed back curves west of the Crown and meets its ledge. The remains
// of the old causeway rise with it. Both ends overlap the ship's sloping ramps.
export const BACK = [
  panel(4162, 41, -433.2, 20, 6, 1.3, 0, Math.atan(1)),
  panel(4163, 33.7, -433.2, 14, 1.3, 1.3),
  panel(4164, 33.7, -427.3, 8.75, 4.6, 1.3, Math.PI / 2, Math.atan(-10.5 / 9.2)),
  panel(4165, 36.25, -421.35, 3.5, 3.85, 1.35)
];
export const ROAD = [
  panel(4166, 26.2, -421.35, 1.9, 6.2, 1.35, 0, Math.atan(3.2 / 12.4)),
  panel(4167, 7.75, -421.35, .3, 12.25, 1.35),
  panel(4168, -6, -424, .3, 1.5, 4),
  panel(4170, -10.5, -426.5, .3, 3, 1.5),
  panel(4171, -12, -430.5, -1.35, 2.5, 1.5, Math.PI / 2, Math.atan(3.3 / 5)),
  panel(4172, -12, -423.65, .3, 1.5, 1.35),
  panel(4169, -12, -388, -.15, 10, 1.5, -Math.PI / 2, Math.atan(.45 / 10))
];
export const WAY_HOME = [...BACK, ...ROAD];
export const PLUG = panel(4160, -135, -432, .6, 2, 6);
export const STAIR = panel(4161, -135, -432, (.6 + HALL.floor) / 2, 6, 1.25, Math.PI / 2, Math.atan((.6 - HALL.floor) / 12));
export const indoors = (s, x, z) => s?.roofOpen && x >= HALL.x0 && x <= HALL.x1 && z >= HALL.z0 && z <= HALL.z1;

const side = (x, z, hx, hz) => ({ name: 'cabin', box: true, x, z, hx, hz, low: HULL.top, high: HULL.top + 3 });
export const DOOR = side(130, -386, .15, 1.3);
export const CABIN = [side(132, -388, 2, .15), side(132, -384, 2, .15), side(133.85, -386, .15, 2),
  side(130, -387.65, .15, .35), side(130, -384.35, .15, .35)];

export function breakIn(run, shape, events) {
  const { story: s, hero: h } = run;
  if (!s.cabinOpen && h.move?.weapon === 'spear' && touches(shape, DOOR, .95)) {
    s.cabinOpen = true;
    events.push({ type: 'save', why: 'cabin' });
  }
  if (!s.roofOpen && h.move?.weapon === 'hammer' && Math.abs(h.y - PLUG.pose.y) < .5 &&
      Math.abs(h.x - PLUG.pose.x) <= PLUG.hl && Math.abs(h.z - PLUG.pose.z) <= PLUG.hw) {
    s.roofOpen = true;
    events.push({ type: 'save', why: 'roof' });
  }
}
