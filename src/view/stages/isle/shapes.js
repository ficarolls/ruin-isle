// The true shapes of the isle's parts, read from the rules: one list of boxes and wedges per part, each with its role.
// The plain picture and the full one draw the same shapes, so what one stands on in either is what the rules know.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { CLIFF, CLOSED, FIXED, GROUND, HEARTH, POOL, RAVINE, SLOPE, YARD } from '../../../levels/isle/yard/land.js';

const BASE = -7;                       // the land goes down into the sea this far

/** A box from (x0, y0, z0) to (x1, y1, z1); `role` names its colour. */
const block = (role, x0, x1, y0, y1, z0, z1) => ({ role, x0, x1, y0, y1, z0, z1 });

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

/** Every shape of each part. Moving platforms are drawn by the stage, where they are each picture. */
export const SHAPES = {
  yard: [
    ...yardGround(),
    ...FIXED.map(p => block(roleOf(p), p.x0, p.x1, p.low, p.top, p.z0, p.z1)),
    block('cliff', CLIFF.x0, CLIFF.x1, BASE, CLIFF.top, CLIFF.z0, CLIFF.z1)
  ],
  hearth: [{ role: 'ground', disc: { x: HEARTH.x, z: HEARTH.z, r: HEARTH.r }, y0: BASE, y1: GROUND }]
};

export const WALL = block('closed', CLOSED.x0, CLOSED.x1, -12, 260, CLOSED.z0, CLOSED.z1);

/** The geometry of one shape, with its role's colour as the `_tint` of every vertex. */
function geometryOf(shape, tints) {
  let g;
  if (shape.disc) {
    const { x, z, r } = shape.disc;
    g = new THREE.CylinderGeometry(r, r + 1.5, shape.y1 - shape.y0, 64, 1).translate(x, (shape.y0 + shape.y1) / 2, z);
  } else {
    const { x0, x1, y0, y1, z0, z1 } = shape;
    g = new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0).translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
    if (shape.wedge) {
      // The top of the slope rises to the north (-z), as the rules say.
      const p = g.attributes.position;
      for (let i = 0; i < p.count; i++) if (p.getY(i) > y1 - 1e-6 && p.getZ(i) < (z0 + z1) / 2) p.setY(i, shape.wedge.north);
      g.computeVertexNormals();
    }
  }
  g = g.toNonIndexed();
  const tint = tints[shape.role] ?? tints.ground, count = g.attributes.position.count, data = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) data.set(tint, i * 3);
  g.setAttribute('_tint', new THREE.BufferAttribute(data, 3));
  for (const name of Object.keys(g.attributes)) if (!['position', 'normal', '_tint'].includes(name)) g.deleteAttribute(name);
  return g;
}

/** One geometry for a part: one draw. */
export function partGeometry(part, tints) {
  return mergeGeometries(SHAPES[part].map(shape => geometryOf(shape, tints)));
}

export function shapeGeometry(shape, tints) {
  return geometryOf(shape, tints);
}

/** The sea: a plain grid of 2.4 km, where no more than six triangles share a corner (see the stage). */
export const seaGeometry = () => new THREE.PlaneGeometry(2400, 2400, 48, 48).rotateX(-Math.PI / 2);

/** Where a part lies, for a picture's bounds: its middle and its reach. */
export const BOUNDS = {
  yard: { x: 0, z: 0, r: 70 },
  hearth: { x: HEARTH.x, z: HEARTH.z, r: HEARTH.r + 10 }
};
