import * as THREE from 'three';

// Clip to knee..head height before testing the disc. A thin root can pass between
// two spokes or two heights. The clipped triangle projects to a convex polygon.
function touches(tris, t, x, y, z, radius) {
  const i = 9 * t;
  if (Math.max(tris[i + 1], tris[i + 4], tris[i + 7]) < y + .5 ||
      Math.min(tris[i + 1], tris[i + 4], tris[i + 7]) > y + 1.6) return false;
  let poly = [i, i + 3, i + 6].map(k => new THREE.Vector3(tris[k] - x, tris[k + 1] - y, tris[k + 2] - z));
  for (const h of [.5, 1.6]) {
    const next = [];
    let a = poly.at(-1);
    for (const b of poly) {
      const inA = h === .5 ? a.y >= h : a.y <= h, inB = h === .5 ? b.y >= h : b.y <= h;
      if (inA !== inB) next.push(a.clone().lerp(b, (h - a.y) / (b.y - a.y)));
      if (inB) next.push(b);
      a = b;
    }
    poly = next;
  }
  let a = poly.at(-1), left = false, right = false;
  for (const b of poly) {
    const dx = b.x - a.x, dz = b.z - a.z, length2 = dx * dx + dz * dz;
    const u = length2 ? Math.max(0, Math.min(1, -(a.x * dx + a.z * dz) / length2)) : 0;
    if ((a.x + u * dx) ** 2 + (a.z + u * dz) ** 2 <= radius ** 2) return true;
    const cross = a.x * b.z - a.z * b.x;
    left ||= cross > 0;
    right ||= cross < 0;
    a = b;
  }
  return left !== right; // Centre inside. A line seen edge-on has no interior.
}

/** Lab only. A hit is [name, number of exits], or [name, 4] for direct contact. */
export function drawnAt(group, seeing, points, { at = 1, near = .3, open = [], fresh = false, fit = 0 } = {}) {
  // The closed bodies' triangles in world space on a grid of 2 m cells, made once (`fresh` makes it again): a
  // raycaster over the merged forest ran the page out. Open shells (`open`, by name) are left out: a sheet seen
  // from behind is no body, and the land is judged by its own height.
  const CELL = 2;
  if (fresh || !seeing.tris) {
    const NOT = /grass|water|sea|foam|flame|smoke|spark|fog|cloud|sky|life|effect|flower|bush|aura|glow|light|toys/i;
    const tris = [], names = [], bodies = [], cells = new Map(), v = new THREE.Vector3(), m4 = new THREE.Matrix4(), inst = new THREE.Matrix4();
    group.updateWorldMatrix(true, true);
    let body = 0;
    group.traverseVisible(o => {
      if (!o.isMesh || o.isSkinnedMesh || o.userData.isShadowTwin || NOT.test(o.name) || NOT.test(o.parent?.name ?? '')) return;
      const what = o.name || o.parent?.name || 'mesh';
      if (open.includes(what)) return;
      const mat = Array.isArray(o.material) ? o.material[0] : o.material;
      if (!mat || mat.transparent || mat.depthWrite === false) return;
      const pos = o.geometry.attributes.position, index = o.geometry.index;
      if (!pos) return;
      const count = index ? index.count : pos.count, copies = o.isInstancedMesh ? o.count : 1;
      for (let c = 0; c < copies; c++) {
        body++;
        m4.copy(o.matrixWorld);
        if (o.isInstancedMesh) { o.getMatrixAt(c, inst); m4.multiply(inst); }
        for (let i = 0; i + 2 < count; i += 3) {
          const t = tris.length / 9;
          let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
          for (let k = 0; k < 3; k++) {
            v.fromBufferAttribute(pos, index ? index.getX(i + k) : i + k).applyMatrix4(m4);
            tris.push(v.x, v.y, v.z);
            x0 = Math.min(x0, v.x); x1 = Math.max(x1, v.x); z0 = Math.min(z0, v.z); z1 = Math.max(z1, v.z);
          }
          names.push(what);
          bodies.push(body);
          for (let cx = Math.floor(x0 / CELL); cx <= Math.floor(x1 / CELL); cx++) for (let cz = Math.floor(z0 / CELL); cz <= Math.floor(z1 / CELL); cz++) {
            const key = cx * 100003 + cz;
            let list = cells.get(key);
            if (!list) cells.set(key, list = []);
            list.push(t);
          }
        }
      }
    });
    seeing.tris = { tris: new Float32Array(tris), names, bodies: new Uint32Array(bodies), cells };
  }
  const { tris, names, bodies, cells } = seeing.tris;
  // For each body the nearest triangle a horizontal ray from (x, y, z) along (dx, dz) meets within `far`: [distance, back face?, t].
  const cast = (x, y, z, dx, dz, far) => {
    const hits = new Map();
    const seen = new Set();
    for (let s = 0; s <= far + CELL; s += CELL / 2) {
      const key = Math.floor((x + dx * s) / CELL) * 100003 + Math.floor((z + dz * s) / CELL);
      for (const t of cells.get(key) ?? []) {
        if (seen.has(t)) continue;
        seen.add(t);
        const o = t * 9, ax = tris[o], ay = tris[o + 1], az = tris[o + 2];
        const e1x = tris[o + 3] - ax, e1y = tris[o + 4] - ay, e1z = tris[o + 5] - az;
        const e2x = tris[o + 6] - ax, e2y = tris[o + 7] - ay, e2z = tris[o + 8] - az;
        // Moller-Trumbore with the ray (dx, 0, dz): p = d x e2.
        const px = -dz * e2y, py = dz * e2x - dx * e2z, pz = dx * e2y;
        const det = e1x * px + e1y * py + e1z * pz;
        if (Math.abs(det) < 1e-12) continue;
        const inv = 1 / det, tx = x - ax, ty = y - ay, tz = z - az;
        const u = (tx * px + ty * py + tz * pz) * inv;
        if (u < 0 || u > 1) continue;
        const qx = ty * e1z - tz * e1y, qy = tz * e1x - tx * e1z, qz = tx * e1y - ty * e1x;
        const w = (dx * qx + dz * qz) * inv;
        if (w < 0 || u + w > 1) continue;
        const d = (e2x * qx + e2y * qy + e2z * qz) * inv;
        const best = hits.get(bodies[t]);
        if (d <= 0 || d > far || best && d >= best[0]) continue;
        // The face's normal e1 x e2 along the ray: a back face is met from inside.
        const nx = e1y * e2z - e1z * e2y, nz = e1x * e2y - e1y * e2x;
        hits.set(bodies[t], [d, nx * dx + nz * dz > 0, t]);
      }
    }
    return hits;
  };
  return points.map(([x, z, y]) => {
    if (fit) {
      for (let i = Math.floor((x - fit) / CELL); i <= Math.floor((x + fit) / CELL); i++) {
        for (let j = Math.floor((z - fit) / CELL); j <= Math.floor((z + fit) / CELL); j++) {
          for (const t of cells.get(i * 100003 + j) ?? []) {
            if (touches(tris, t, x, y, z, fit)) return [names[t], 4];
          }
        }
      }
    }
    // One remote back face can be the underside of an open ramp. From inside
    // a solid we exit the same body on both sides, even for instanced trunks.
    let name = null, exits = 0;
    for (const [dx, dz] of [[1, 0], [0, 1]]) {
      const a = cast(x, y + at, z, dx, dz, 16), b = cast(x, y + at, z, -dx, -dz, 16);
      if (!fit && near) for (const hits of [a, b]) {
        for (const [distance, , t] of hits.values()) if (distance <= near) return [names[t], 4];
      }
      // A separate root between the point and the trunk's far side must not
      // hide the exit from the enclosing trunk.
      for (const [body, [, back, t]] of a) {
        if (back && b.get(body)?.[1]) {
          name ??= names[t];
          exits += 2;
          break;
        }
      }
    }
    return exits ? [name, exits] : null;
  });
}
