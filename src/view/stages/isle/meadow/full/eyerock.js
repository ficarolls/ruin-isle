// The rock as the eye must know it: the picture's own crag mesh, laid on a half-metre grid round the way once it is
// loaded, each cell holding the heights where the drawn rock is solid (from its bottom to its top, overhangs too). The
// isle's eye keeps out of it (stages/isle/camera.js), so its wall and the drawn wall never differ. Picture only: the
// rules and the recordings never read it. Until it is built the eye uses the rules' coarser rock.
import * as THREE from 'three';
import { rampGap } from '../../../../../levels/isle/meadow/crag.js';

const CELL = .5, X0 = -110, Z0 = -48, NX = 200, NZ = 140, REACH = 10;
/** `inside(x, y, z)`: true in the drawn rock (with a margin), false in the air, undefined off the grid. */
export const drawnRock = { inside: null, hasRock: null, cells: 0 };

/** Lays `mesh` (a crag mesh, its world matrix applied) on the grid; `breathe` lets frames pass. */
export async function buildDrawnRock(mesh, breathe = async () => {}) {
  const near = new Uint8Array(NX * NZ);
  for (let j = 0; j < NZ; j++) {
    if (j % 20 === 0) await breathe();
    for (let i = 0; i < NX; i++) if (rampGap(X0 + (i + .5) * CELL, Z0 + (j + .5) * CELL) < REACH) near[j * NX + i] = 1;
  }
  const hits = new Map(), g = mesh.geometry, p = g.attributes.position, index = g.index, v = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  mesh.updateWorldMatrix(true, false);
  const count = index ? index.count : p.count;
  for (let t = 0; t < count; t += 3) {
    if (t % 15000 === 0) await breathe();
    for (let k = 0; k < 3; k++) v[k].fromBufferAttribute(p, index ? index.getX(t + k) : t + k).applyMatrix4(mesh.matrixWorld);
    const [a, b, c] = v, d = (b.x - a.x) * (c.z - a.z) - (c.x - a.x) * (b.z - a.z);
    if (Math.abs(d) < 1e-9) continue;                  // upright: no column crosses it
    const up = d < 0;                                  // which way it faces, by its winding seen from above
    const i0 = Math.max(0, Math.floor((Math.min(a.x, b.x, c.x) - X0) / CELL - .5)), i1 = Math.min(NX - 1, Math.ceil((Math.max(a.x, b.x, c.x) - X0) / CELL - .5));
    const j0 = Math.max(0, Math.floor((Math.min(a.z, b.z, c.z) - Z0) / CELL - .5)), j1 = Math.min(NZ - 1, Math.ceil((Math.max(a.z, b.z, c.z) - Z0) / CELL - .5));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const cell = j * NX + i;
      if (!near[cell]) continue;
      const x = X0 + (i + .5) * CELL, z = Z0 + (j + .5) * CELL;
      const u = ((x - a.x) * (c.z - a.z) - (c.x - a.x) * (z - a.z)) / d, w = ((b.x - a.x) * (z - a.z) - (x - a.x) * (b.z - a.z)) / d;
      if (u < 0 || w < 0 || u + w > 1) continue;
      const y = a.y + u * (b.y - a.y) + w * (c.y - a.y);
      (hits.get(cell) ?? hits.set(cell, []).get(cell)).push(y, up ? 1 : 0);
    }
  }
  // each column's solid spans, from below: a face that looks down is where the rock begins, one that looks up where it ends
  const spans = new Map();
  for (const [cell, list] of hits) {
    const order = []; for (let k = 0; k < list.length; k += 2) order.push([list[k], list[k + 1]]);
    order.sort((p, q) => p[0] - q[0]);
    const out = []; let from = null;
    for (const [y, up] of order) {
      if (!up) from = y;
      else { out.push(from ?? -Infinity, y); from = null; }
    }
    spans.set(cell, out);
  }
  for (let k = 0; k < near.length; k++) if (near[k] && !spans.has(k)) spans.set(k, []);
  const solid = (x, y, z, above, below) => {
    const i = Math.floor((x - X0) / CELL), j = Math.floor((z - Z0) / CELL);
    if (i < 0 || j < 0 || i >= NX || j >= NZ) return undefined;
    const s = spans.get(j * NX + i);
    if (!s) return undefined;
    for (let k = 0; k < s.length; k += 2) if (y > s[k] - below && y < s[k + 1] + above) return true;
    return false;
  };
  drawnRock.hasRock = (x, z) => { const i = Math.floor((x - X0) / CELL), j = Math.floor((z - Z0) / CELL); const s = i >= 0 && j >= 0 && i < NX && j < NZ ? spans.get(j * NX + i) : undefined; return s === undefined ? undefined : s.length > 0; };
  drawnRock.inside = (x, y, z) => {
    const here = solid(x, y, z, .35, .25);
    if (here !== false) return here;
    // half a metre off a drawn wall beside it
    for (const [dx, dz] of [[.5, 0], [-.5, 0], [0, .5], [0, -.5]]) if (solid(x + dx, y, z + dz, 0, .1)) return true;
    return false;
  };
  drawnRock.cells = spans.size;
  return drawnRock;
}
