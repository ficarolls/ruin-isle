// The eye's grid: what a place DRAWS as solid, as half-metre cells of one bit each, filled from the very meshes it draws
// (their triangles rasterised once, as the place is built). The eye asks it whether a sphere round a point touches
// anything drawn, so it never stands inside a trunk, a crown or a root, whatever its shape. One grid per place that
// wants one (the forest first; the cave and the shore may use the same).
import * as THREE from 'three';

const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), p = new THREE.Vector3();
const instance = new THREE.Matrix4(), whole = new THREE.Matrix4();

/** A grid over `box` ({ x0, x1, y0, y1, z0, z1 }) of `cell`-metre cells. */
export function makeEyeGrid(box, cell = .5) {
  const nx = Math.ceil((box.x1 - box.x0) / cell), ny = Math.ceil((box.y1 - box.y0) / cell), nz = Math.ceil((box.z1 - box.z0) / cell);
  const bits = new Uint8Array(Math.ceil(nx * ny * nz / 8));
  const index = (i, j, k) => (k * ny + j) * nx + i;
  const mark = (x, y, z) => {
    const i = Math.floor((x - box.x0) / cell), j = Math.floor((y - box.y0) / cell), k = Math.floor((z - box.z0) / cell);
    if (i < 0 || j < 0 || k < 0 || i >= nx || j >= ny || k >= nz) return;
    const n = index(i, j, k);
    bits[n >> 3] |= 1 << (n & 7);
  };
  const full = (i, j, k) => {
    if (i < 0 || j < 0 || k < 0 || i >= nx || j >= ny || k >= nz) return false;
    const n = index(i, j, k);
    return (bits[n >> 3] >> (n & 7) & 1) === 1;
  };
  /** Marks every cell a triangle passes through (sampled closer than a cell). */
  function triangle(v0, v1, v2) {
    const longest = Math.max(v0.distanceTo(v1), v1.distanceTo(v2), v2.distanceTo(v0));
    const n = Math.max(1, Math.ceil(longest / (cell * .7)));
    for (let u = 0; u <= n; u++) for (let v = 0; v <= n - u; v++) {
      const s = u / n, t = v / n;
      p.copy(v0).multiplyScalar(1 - s - t).addScaledVector(v1, s).addScaledVector(v2, t);
      mark(p.x, p.y, p.z);
    }
  }
  function geometry(g, matrix, skip, skinned = null) {
    const pos = g.attributes.position, idx = g.index, count = idx ? idx.count : pos.count;
    // a skinned body in the pose it holds now (its bones applied), else the plain positions
    const at = (v, i) => (skinned ? skinned.getVertexPosition(i, v) : v.fromBufferAttribute(pos, i)).applyMatrix4(matrix);
    for (let q = 0; q < count; q += 3) {
      const i0 = idx ? idx.getX(q) : q, i1 = idx ? idx.getX(q + 1) : q + 1, i2 = idx ? idx.getX(q + 2) : q + 2;
      if (skip?.(i0)) continue;
      triangle(at(a, i0), at(b, i1), at(c, i2));
    }
  }
  return {
    box, cell,
    /** Lays a drawn mesh (an instanced one: each of its instances) into the grid. `skip(vertex)` leaves triangles out. */
    add(mesh, skip) {
      mesh.updateMatrixWorld(true);
      if (mesh.isInstancedMesh) {
        for (let n = 0; n < mesh.count; n++) {
          mesh.getMatrixAt(n, instance);
          geometry(mesh.geometry, whole.multiplyMatrices(mesh.matrixWorld, instance), skip);
        }
      } else geometry(mesh.geometry, mesh.matrixWorld, skip, mesh.isSkinnedMesh ? mesh : null);
    },
    /** Empties the grid (a body laid anew in another pose). */
    clear() { bits.fill(0); },
    /** Whether the cell (x, y, z) lies in is itself full (the drawing there, not its margin). */
    at(x, y, z) { return full(Math.floor((x - box.x0) / cell), Math.floor((y - box.y0) / cell), Math.floor((z - box.z0) / cell)); },
    /** Whether a sphere of radius `r` round (x, y, z) touches a full cell. */
    touches(x, y, z, r = .45) {
      if (x < box.x0 - r || x > box.x1 + r || y < box.y0 - r || y > box.y1 + r || z < box.z0 - r || z > box.z1 + r) return false;
      const fi = (x - box.x0) / cell, fj = (y - box.y0) / cell, fk = (z - box.z0) / cell, reach = r / cell + .71;
      const i0 = Math.floor(fi - reach), i1 = Math.floor(fi + reach), j0 = Math.floor(fj - reach), j1 = Math.floor(fj + reach);
      const k0 = Math.floor(fk - reach), k1 = Math.floor(fk + reach);
      for (let k = k0; k <= k1; k++) for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
        if (!full(i, j, k)) continue;
        const dx = i + .5 - fi, dy = j + .5 - fj, dz = k + .5 - fk;
        if (dx * dx + dy * dy + dz * dz < reach * reach) return true;
      }
      return false;
    },
    /** How many cells are full (for tests and the lab). */
    filled() { let n = 0; for (const byte of bits) for (let q = byte; q; q &= q - 1) n++; return n; }
  };
}
