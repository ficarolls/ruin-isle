// The true shapes of the isle's parts, read from the rules: one list of boxes and wedges per part, each with its role.
// The plain picture and the full one draw the same shapes, so what one stands on in either is what the rules know.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export const BASE = -7;                       // the land goes down into the sea this far

/** A box from (x0, y0, z0) to (x1, y1, z1); `role` names its colour. */
export const block = (role, x0, x1, y0, y1, z0, z1) => ({ role, x0, x1, y0, y1, z0, z1 });

/** The black wall round a closed box, from under the sea into the sky. */
export const wallOf = b => block('closed', b.x0, b.x1, -12, 260, b.z0, b.z1);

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

/** One geometry for a list of shapes: one draw. */
export function partGeometry(shapes, tints) {
  return mergeGeometries(shapes.map(shape => geometryOf(shape, tints)));
}

export function shapeGeometry(shape, tints) {
  return geometryOf(shape, tints);
}

/** The sea: a plain grid of 2.4 km, where no more than six triangles share a corner (see the stage). */
export const seaGeometry = () => new THREE.PlaneGeometry(2400, 2400, 48, 48).rotateX(-Math.PI / 2);
