// Solid things of the village for the rules, as the picture draws them (check.py ground holds them to it): the walls of
// each house from shell.js (a shut house one block to its eaves, an open one four walls and its door), the tower's
// shaft and belfry posts, the well, the low wall, the bench, the grey figures, the fire's rim. Plinths, stairs and the
// garden's walls are land (land.js); roofs and the belfry boards (shell.js).
import { GROUND } from './base.js';
import { BACK_TREES, BENCH, BRIDGE_FOOT, FIGURES, FIRE_PLACE, HOUSES, LOW_WALL, STALL, TREE, WELL, YARD_PROPS } from './village.js';
import { DOOR_W, SHELLS, TOWER_SHELL, out } from './shell.js';

/** A wall of a thing's frame as a turned box of the rules. */
const boxOf = (frame, w, extra = {}) => ({ name: w.name, box: true, turn: frame.yaw, ...out(frame, w.a, w.f), hx: w.ha, hz: w.hf, low: w.low, high: w.high, ...extra });

export function villageColliders() {
  const result = [];
  for (const [i, h] of HOUSES.entries()) {
    const shell = SHELLS[i];
    for (const w of shell.walls) result.push(boxOf(h, w));
    // A door that opens is a gate of the part until it is open.
    if (shell.door) result.push(boxOf(h, { name: `door-${shell.door.name}`, a: shell.door.a, f: shell.door.f - .15, ha: DOOR_W / 2, hf: .15, low: shell.door.base - .2, high: shell.door.base + 2.2 }, { gate: `door-${shell.door.name}` }));
  }
  for (const w of TOWER_SHELL.walls) result.push(boxOf(TOWER_SHELL.frame, w));
  result.push({ name: 'well', x: WELL.x, z: WELL.z, r: WELL.r, low: GROUND - 1, high: GROUND + .9 });
  result.push({ name: 'low-wall', box: true, turn: LOW_WALL.yaw, x: LOW_WALL.x, z: LOW_WALL.z, hx: LOW_WALL.w / 2, hz: LOW_WALL.d / 2, low: GROUND - 1, high: GROUND + LOW_WALL.h + .4 });
  // The bench: its seat .6 m up is more than a step.
  result.push({ name: 'bench', box: true, turn: BENCH.yaw, x: BENCH.x, z: BENCH.z, hx: BENCH.w / 2, hz: .25, low: GROUND - 1, high: GROUND + .6 });
  // The child's place by the fire is free while she runs round the well (the Hearth opens its gate then).
  for (const f of FIGURES) result.push({ name: `figure-${f.name}`, x: f.x, z: f.z, r: f.r, low: GROUND - 1, high: GROUND + f.tall, ...(f.name === 'child' ? { gate: 'figure-child' } : {}) });
  result.push({ name: 'tree', x: TREE.x, z: TREE.z, r: TREE.r, low: GROUND - 1, high: GROUND + TREE.crown.y0 });
  for (const { name, x, y, z, r, crown } of BACK_TREES) result.push({ name, x, z, r, low: y - .2, high: y + crown.y0 });
  for (const { name, x, y, z, yaw, w, d, h } of YARD_PROPS) {
    result.push({ name, box: true, turn: yaw, x, z, hx: w / 2, hz: d / 2, low: y - .2, high: y + h });
  }
  result.push({ name: 'stall', box: true, turn: STALL.yaw, x: STALL.x, z: STALL.z, hx: STALL.w / 2, hz: STALL.d / 2, low: GROUND - 1, high: GROUND + STALL.h });
  // The sitting stones are lower than a step: one walks over them (no solid).
  result.push({ name: 'bridge-foot', x: BRIDGE_FOOT.x, z: BRIDGE_FOOT.z, r: BRIDGE_FOOT.r, low: GROUND - 2, high: GROUND + BRIDGE_FOOT.h });
  result.push({ name: 'fire-place', x: FIRE_PLACE.x, z: FIRE_PLACE.z, r: FIRE_PLACE.r, low: GROUND - 1, high: FIRE_PLACE.high });
  return result;
}
