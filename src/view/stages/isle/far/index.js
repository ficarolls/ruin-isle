// The parts not built yet, seen from afar: each a few big shapes in flat colours behind its black wall, tall enough to
// stand over the smoke. Sizes from world.md: the tree above the clouds, the mountain with the hole of the hammer,
// the ships of the shore low on the water, the temple on its peak in the eye of the storm.
import { forest, cave, shore, summit } from '../../../../levels/isle/far/index.js';

const mid = b => ({ x: (b.x0 + b.x1) / 2, z: (b.z0 + b.z1) / 2 });

const tree = (() => {
  const { x, z } = mid(forest.bounds);
  return [
    { role: 'far', cone: { x, z, r0: 70, r1: 40, y0: -7, y1: 14, segments: 28 }, rough: .16 },
    { role: 'trunk', cone: { x, z, r0: 9, r1: 5, y0: 10, y1: 120, segments: 12 }, rough: .18 },
    { role: 'crown', ball: { x, y: 125, z, r: 34, sy: .62 }, rough: .12 },
    { role: 'crown', ball: { x: x - 22, y: 112, z: z + 10, r: 20, sy: .6 } },
    { role: 'crown', ball: { x: x + 24, y: 116, z: z - 6, r: 22, sy: .6 } }
  ];
})();
const mountain = (() => {
  const { x, z } = mid(cave.bounds);
  return [
    { role: 'far', cone: { x, z, r0: 78, r1: 10, y0: -7, y1: 105, segments: 28 }, rough: .16 },
    { role: 'far', cone: { x: x - 30, z: z + 25, r0: 40, r1: 6, y0: -7, y1: 60, segments: 20 }, rough: .2 },
    { role: 'hole', ring: { x: x - 14, y: 64, z: z + 18, r: 13, tube: 5, face: .9 } }
  ];
})();
const ships = (() => {
  const { x, z } = mid(shore.bounds);
  return [-70, -20, 35, 90].map((dx, i) => ({ role: 'wreck', x0: x + dx - 9, x1: x + dx + 9, y0: -2, y1: 4 + i % 2 * 2, z0: z - 4 + i * 6, z1: z + 4 + i * 6 }))
    .concat([{ role: 'far', cone: { x, z, r0: 150, r1: 120, y0: -7, y1: 1, segments: 30 }, rough: .1 }]);
})();
const temple = (() => {
  const { x, z } = mid(summit.bounds);
  return [
    { role: 'far', cone: { x, z, r0: 95, r1: 18, y0: -7, y1: 150, segments: 28 }, rough: .16 },
    { role: 'temple', x0: x - 22, x1: x + 22, y0: 146, y1: 172, z0: z - 10, z1: z + 10 },
    { role: 'temple', x0: x - 7, x1: x + 7, y0: 170, y1: 196, z0: z - 6, z1: z + 6 },
    { role: 'temple', cone: { x: x - 22, z, r0: 5, r1: 4, y0: 146, y1: 190, segments: 6 } },
    { role: 'temple', cone: { x: x + 22, z, r0: 5, r1: 4, y0: 146, y1: 190, segments: 6 } }
  ];
})();

export const forestView = { name: 'forest', shapes: tree };
export const caveView = { name: 'cave', shapes: mountain };
export const shoreView = { name: 'shore', shapes: ships };
export const summitView = { name: 'summit', shapes: temple };
