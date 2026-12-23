// The crag's own meshes, from its rules (src/levels/isle/meadow/crag.js): each stack a prism of flat faces from the
// sea floor to its top, leaning out a little above the path; each ramp a ledge of stone with a lip, laid along its
// line. The land's material, so grass grows on the tops and the rock is the land's rock.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RAMPS, STACKS, crag, nearCrag } from '../../../../../levels/isle/meadow/crag.js';

/** Whether the land's own mesh leaves (x, z) to the crag's meshes. */
export const cragOwns = (x, z) => nearCrag(x, z) && crag(x, z) !== null;

const BOTTOM = -6;

/** A stack: its outline extruded, its upper half leaning out from the cluster's middle, faces flat, a flat top. */
function stackGeometry(s, middle) {
  const pos = [], out = Math.atan2(s.z - middle.z, s.x - middle.x), n = s.corners.length;
  // Rings every 5 to 7 m, each corner of each ring pushed on its own: the faces break into broad facets, as old
  // sea rock does, never a prism's clean sides. Only inwards above the foot, so no rock stands on a ledge.
  const levels = [BOTTOM];
  for (let y = 2.5; y < s.top - 2; y += 5.5 + 1.5 * Math.sin(y * 1.3 + s.top)) levels.push(y);
  levels.push(s.top);
  const ring = (y, k) => {
    const up = Math.max(0, y) / 46, lean = up * up * .6;
    return s.corners.map(([cx, cz], i) => {
      const h = Math.sin(i * 12.9898 + k * 78.233 + s.top * 3.1) * 43758.5453, jitter = (h - Math.floor(h));
      // The top's rim is rounded in a little: grass hangs over a worn edge, not a cut one.
      const pull = k === 0 ? 1.04 : k === levels.length - 1 ? .9 : 1 - jitter * .16;
      return [s.x + (cx - s.x) * pull + Math.cos(out) * lean, y, s.z + (cz - s.z) * pull + Math.sin(out) * lean];
    });
  };
  const rings = levels.map((y, k) => ring(y, k));
  for (let k = 0; k < rings.length - 1; k++) {
    for (let i = 0; i < n; i++) {
      const a = rings[k][i], b = rings[k][(i + 1) % n], c = rings[k + 1][i], d = rings[k + 1][(i + 1) % n];
      pos.push(...a, ...b, ...c, ...b, ...d, ...c);
    }
  }
  const top = rings.at(-1), mid = [top.reduce((t, p) => t + p[0], 0) / n, s.top, top.reduce((t, p) => t + p[2], 0) / n];
  for (let i = 0; i < n; i++) pos.push(...mid, ...top[(i + 1) % n], ...top[i]);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  return g;
}

/** A ramp: a ledge of stone along its line, its top flat at the rules' height, its outer side a rough lip down. */
function rampGeometry(r) {
  const pos = [], { points, half } = r;
  // The ledge's sideways at each point: across its line, in x/z (points are [x, z, y]).
  const side = i => {
    const q = points[Math.min(points.length - 1, i + 1)], o = points[Math.max(0, i - 1)];
    const dx = q[0] - o[0], dz = q[1] - o[1], len = Math.hypot(dx, dz) || 1;
    return [-dz / len, dx / len];
  };
  for (let i = 0; i < points.length - 1; i++) {
    const [ax, az, ay] = points[i], [bx, bz, by] = points[i + 1], [nx, nz] = side(i), [mx, mz] = side(i + 1);
    const a0 = [ax - nx * half, ay, az - nz * half], a1 = [ax + nx * half, ay, az + nz * half];
    const b0 = [bx - mx * half, by, bz - mz * half], b1 = [bx + mx * half, by, bz + mz * half];
    // The walking top, then both sides down 1.6 m: a slab that hangs on the rock.
    pos.push(...a0, ...a1, ...b0, ...a1, ...b1, ...b0);
    for (const [p, q] of [[a0, b0], [b1, a1]]) {
      const pl = [p[0], p[1] - 1.6, p[2]], ql = [q[0], q[1] - 1.6, q[2]];
      pos.push(...p, ...q, ...pl, ...q, ...ql, ...pl);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  return g;
}

export function makeCrag(material) {
  const middle = { x: STACKS.reduce((t, s) => t + s.x, 0) / STACKS.length, z: STACKS.reduce((t, s) => t + s.z, 0) / STACKS.length };
  const geometry = mergeGeometries([...STACKS.map(s => stackGeometry(s, middle)), ...RAMPS.map(rampGeometry)]);
  const mesh = new THREE.Mesh(geometry, material);
  mesh.receiveShadow = mesh.castShadow = true;
  mesh.name = 'crag';
  return mesh;
}
