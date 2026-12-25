// The meadow's plain picture: its true land as one coarse mesh in a few flat colours, what one stands on when its full
// picture is late or far. Heights from the rules (src/levels/isle/meadow/land.js); one draw.
import * as THREE from 'three';
import { land } from '../../../../levels/isle/meadow/land.js';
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
  for (let i = 0; i < p.count; i++) p.setY(i, land(p.getX(i), p.getZ(i)) ?? BASE);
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
