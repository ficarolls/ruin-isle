// The yard's true shapes, read from its rules: boxes and a wedge, each with its role.
import { CLIFF, FIXED, GROUND, POOL, RAVINE, SLOPE, YARD } from '../../../../levels/isle/yard/land.js';
import { BASE, block } from '../shapes.js';

/** The yard's ground as boxes round the ravine, the pool and the slope; the slope is a wedge. */
function yardGround() {
  const g = GROUND, out = [];
  const flat = (x0, x1, z0, z1) => out.push(block('ground', x0, x1, BASE, g, z0, z1));
  flat(YARD.x0, RAVINE.x0, YARD.z0, YARD.z1);
  flat(RAVINE.x0, RAVINE.x1, YARD.z0, RAVINE.z0);
  flat(RAVINE.x1, YARD.x1, YARD.z0, SLOPE.z0);
  flat(RAVINE.x1, SLOPE.x0, SLOPE.z0, SLOPE.z1);
  flat(SLOPE.x1, YARD.x1, SLOPE.z0, SLOPE.z1);
  flat(RAVINE.x1, YARD.x1, SLOPE.z1, POOL.z0);
  flat(RAVINE.x1, POOL.x0, POOL.z0, POOL.z1);
  flat(POOL.x1, YARD.x1, POOL.z0, POOL.z1);
  flat(RAVINE.x1, YARD.x1, POOL.z1, YARD.z1);
  out.push(block('floor', RAVINE.x0, RAVINE.x1, BASE, RAVINE.y, RAVINE.z0, YARD.z1));
  out.push(block('pool', POOL.x0, POOL.x1, BASE, POOL.y, POOL.z0, POOL.z1));
  out.push({ ...block('ground', SLOPE.x0, SLOPE.x1, BASE, SLOPE.low, SLOPE.z0, SLOPE.z1), wedge: { north: SLOPE.high } });
  return out;
}

const roleOf = p => p.id === 9012 ? 'tower' : p.id >= 9001 && p.id <= 9007 ? 'stair' : [9013, 9014, 9015, 9016].includes(p.id) ? 'post' : 'deck';

/** Moving platforms are drawn by the yard's picture, where they are each frame. */
export const SHAPES = [
  ...yardGround(),
  ...FIXED.map(p => block(roleOf(p), p.x0, p.x1, p.low, p.top, p.z0, p.z1)),
  block('cliff', CLIFF.x0, CLIFF.x1, BASE, CLIFF.top, CLIFF.z0, CLIFF.z1)
];
