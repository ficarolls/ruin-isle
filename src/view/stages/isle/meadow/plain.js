// The meadow's plain picture: a coarse field and the crag's distant rock, batched into one draw.
import * as THREE from 'three';
import { CRAG_FLOOR, land, surface } from '../../../../levels/isle/meadow/land.js';
import { crag } from '../../../../levels/isle/meadow/crag.js';
import { BASE } from '../shapes.js';

const COLOURS = { sand: [.62, .58, .5], grass: [.42, .47, .36], rock: [.44, .43, .42], stone: [.5, .49, .47] };

/**
 * A height field from x0..x1, z0..z1 every `step` m; deep water drawn as the sea floor. It ends where the Hearth's part
 * begins (z -156): past it the ridge's end stood as a lid 1.5 to 3.4 m over the Hearth's ground (check.py ground).
 */
export function meadowField({ x0 = -99, x1 = 70, z0 = -156, z1 = 130, step = 2 } = {}) {
  const w = Math.round((x1 - x0) / step), d = Math.round((z1 - z0) / step);
  const g = new THREE.PlaneGeometry(x1 - x0, z1 - z0, w, d).rotateX(-Math.PI / 2).translate((x0 + x1) / 2, 0, (z0 + z1) / 2);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i), rock = crag(x, z);
    // The rock mesh carries the stacks and paths. Leave only the ground underneath them in the field.
    p.setY(i, rock !== null && rock >= CRAG_FLOOR ? Math.max(BASE, surface(x, z)) : land(x, z) ?? BASE);
  }
  g.computeVertexNormals();
  const n = g.attributes.normal, tint = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i), up = n.getY(i);
    const c = y < 1.3 ? COLOURS.sand : up < .72 ? COLOURS.rock : y > 20 ? COLOURS.stone : COLOURS.grass;
    tint.set(c, i * 3);
  }
  g.setAttribute('_tint', new THREE.BufferAttribute(tint, 3));
  return g;
}

/** The authored distant silhouette, in world coordinates like the rest of the plain picture. */
export function plainCrag(mesh) {
  mesh.updateWorldMatrix(true, false);
  const { position, color } = mesh.geometry.attributes;
  const g = new THREE.BufferGeometry().setIndex(mesh.geometry.index);
  const points = new Float32Array(position.count * 3), tint = new Float32Array(points.length);
  for (let i = 0; i < position.count; i++) {
    points.set([position.getX(i), position.getY(i), position.getZ(i)], i * 3);
  }
  g.setAttribute('position', new THREE.BufferAttribute(points, 3));
  g.applyMatrix4(mesh.matrixWorld);
  g.computeVertexNormals();
  const n = g.attributes.normal;
  for (let i = 0; i < position.count; i++) {
    const light = (.84 + .16 * color.getX(i)) * (.88 + .19 * Math.max(0, n.getY(i)));
    tint.set([.34 * light, .335 * light, .37 * light], i * 3);
  }
  g.setAttribute('_tint', new THREE.BufferAttribute(tint, 3));
  return g;
}
