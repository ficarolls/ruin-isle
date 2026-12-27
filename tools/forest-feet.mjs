// The pressed giants' feet as a body meets them: per trunk mesh, after the view's press (land.js pressFoot), the widest
// the mesh stands between .45 and 2.2 m over its moss at 72 angles, in units of r. Writes tools/forest-feet.json.
// Angles count counter-clockwise from +x in the mesh's own frame, as atan2(z, x), before the giant's yaw. The view places
// a giant by m4(x, floor - .3, z, r, tall, r, yaw): a rotation by yaw about +y, so a mesh angle a lands at world angle
// a - yaw (also atan2(z, x)). The band is read in the mesh's own height (tall 1); tall is .95-1.15, so a giant's band
// differs from it by under 20 cm at its top.
//   node tools/forest-feet.mjs
import { writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import * as THREE from 'three';
import { meshGeometry } from '../test/forest-grid.mjs';
import { pressFoot } from '../src/view/stages/isle/forest/land.js';

const BINS = 72, LO = .3 + .45, HI = .3 + 2.2;
/** The outline, as written to tools/forest-feet.json. */
export function feetOutline() {
  const out = { bins: BINS, from: '+x, counter-clockwise as atan2(z, x), mesh frame', world: 'mesh angle a lands at a - yaw', band: [.45, 2.2], meshes: {} };
  for (const name of ['Trunk0', 'Trunk1', 'Trunk2', 'TrunkMid', 'TrunkLite']) {
    const g = pressFoot(meshGeometry(name)), p = g.attributes.position, idx = g.index, radii = new Float32Array(BINS);
    // every triangle edge cut into small steps, so a long face between two angles is read at each angle it crosses
    const v = (i, t) => t.set(p.getX(i), p.getY(i), p.getZ(i)), a = new THREE.Vector3(), b = new THREE.Vector3(), q = new THREE.Vector3();
    const take = pt => {
      if (pt.y < LO || pt.y > HI) return;
      const k = Math.floor(((Math.atan2(pt.z, pt.x) / (2 * Math.PI)) + 1) % 1 * BINS) % BINS;
      radii[k] = Math.max(radii[k], Math.hypot(pt.x, pt.z));
    };
    for (let t = 0; t < idx.count; t += 3) for (let e = 0; e < 3; e++) {
      v(idx.getX(t + e), a); v(idx.getX(t + (e + 1) % 3), b);
      const n = Math.max(1, Math.ceil(a.distanceTo(b) / .02));
      for (let s = 0; s <= n; s++) take(q.lerpVectors(a, b, s / n));
    }
    out.meshes[name] = Array.from(radii, r => +r.toFixed(4));
  }
  return out;
}
// (the convention, proved: a point at mesh angle 0 turned by yaw .5 lands at world angle -.5)
const pt = new THREE.Vector3(1, 0, 0).applyQuaternion(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), .5));
if (Math.abs(Math.atan2(pt.z, pt.x) + .5) > 1e-6) throw new Error('yaw convention changed');
if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const out = feetOutline();
  writeFileSync(new URL('./forest-feet.json', import.meta.url), JSON.stringify(out) + '\n');
  for (const [n, r] of Object.entries(out.meshes)) console.log(n, 'min', Math.min(...r).toFixed(3), 'max', Math.max(...r).toFixed(3));
}
