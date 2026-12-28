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

// A single draw can join unrelated surfaces. Label the connected pieces of
// the actual triangles, welding split normals and UV seams at equal positions.
function pieces(pos, index) {
  // A procedural ring ends at sin(2*pi), a few floating-point ulps from zero.
  const coordinate = x => Math.abs(x) < 1e-12 ? 0 : x;
  const welded = new Uint32Array(pos.count), vertices = new Map();
  for (let i = 0; i < pos.count; i++) {
    const key = [coordinate(pos.getX(i)), coordinate(pos.getY(i)), coordinate(pos.getZ(i))].join(',');
    if (!vertices.has(key)) vertices.set(key, i);
    welded[i] = vertices.get(key);
  }
  const parent = welded.slice(), boundary = new Set();
  const vertex = i => welded[index ? index.getX(i) : i];
  function root(k) {
    while (parent[k] !== k) {
      parent[k] = parent[parent[k]];
      k = parent[k];
    }
    return k;
  }
  // Each shared edge occurs twice. An unpaired edge at sample height
  // means an open section, even if both rays meet the back of a curved wall.
  function edge(a, b) {
    const id = Math.min(a, b) * pos.count + Math.max(a, b);
    if (!boundary.delete(id)) boundary.add(id);
  }
  const count = index ? index.count : pos.count;
  for (let i = 0; i + 2 < count; i += 3) {
    const a = vertex(i), b = vertex(i + 1), c = vertex(i + 2);
    edge(a, b); edge(b, c); edge(c, a);
    parent[root(b)] = root(a);
    parent[root(c)] = root(a);
  }
  return { root, vertex, boundary };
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
    const bounds = [], gaps = [];
    group.traverseVisible(o => {
      if (!o.isMesh || o.isSkinnedMesh || o.userData.isShadowTwin || NOT.test(o.name) || NOT.test(o.parent?.name ?? '')) return;
      const what = o.name || o.parent?.name || 'mesh';
      if (open.includes(what)) return;
      const mat = Array.isArray(o.material) ? o.material[0] : o.material;
      if (!mat || mat.transparent || mat.depthWrite === false) return;
      const pos = o.geometry.attributes.position, index = o.geometry.index;
      if (!pos) return;
      const count = index ? index.count : pos.count, copies = o.isInstancedMesh ? o.count : 1;
      const { root, vertex, boundary } = pieces(pos, index);
      for (let c = 0; c < copies; c++) {
        const ids = new Map();
        m4.copy(o.matrixWorld);
        if (o.isInstancedMesh) { o.getMatrixAt(c, inst); m4.multiply(inst); }
        for (let i = 0; i + 2 < count; i += 3) {
          const t = tris.length / 9, part = root(vertex(i));
          if (!ids.has(part)) {
            ids.set(part, bounds.length);
            gaps.push([]);
            bounds.push(new THREE.Box3());
          }
          const body = ids.get(part);
          let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
          for (let k = 0; k < 3; k++) {
            v.fromBufferAttribute(pos, index ? index.getX(i + k) : i + k).applyMatrix4(m4);
            v.set(Math.fround(v.x), Math.fround(v.y), Math.fround(v.z));
            bounds[body].expandByPoint(v);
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
        for (const edge of boundary) {
          const a = Math.floor(edge / pos.count), b = edge % pos.count;
          const ya = Math.fround(v.fromBufferAttribute(pos, a).applyMatrix4(m4).y);
          const yb = Math.fround(v.fromBufferAttribute(pos, b).applyMatrix4(m4).y);
          if (ya !== yb) gaps[ids.get(root(a))].push([Math.min(ya, yb), Math.max(ya, yb)]);
        }
      }
    });
    // Index interiors too: there may be no triangles at the sample itself.
    const spans = new Map();
    for (const [id, box] of bounds.entries()) {
      for (let i = Math.floor(box.min.x / CELL); i <= Math.floor(box.max.x / CELL); i++) {
        for (let j = Math.floor(box.min.z / CELL); j <= Math.floor(box.max.z / CELL); j++) {
          const key = i * 100003 + j;
          if (!spans.has(key)) spans.set(key, []);
          spans.get(key).push(id);
        }
      }
    }
    seeing.tris = { tris: new Float32Array(tris), names, bodies: new Uint32Array(bodies), cells, spans, bounds, gaps };
  }
  const { tris, names, bodies, cells, spans, bounds, gaps } = seeing.tris;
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
        // Rays through a shared edge can miss both triangles by a rounding error.
        const eps = 1e-12;
        if (u < -eps || u > 1 + eps) continue;
        const qx = ty * e1z - tz * e1y, qy = tz * e1x - tx * e1z, qz = tx * e1y - ty * e1x;
        const w = (dx * qx + dz * qz) * inv;
        if (w < -eps || u + w > 1 + eps) continue;
        const d = (e2x * qx + e2y * qy + e2z * qz) * inv;
        const best = hits.get(bodies[t]);
        if (d <= 0 || d > far + eps || best && d >= best[0]) continue;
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
    // A point near one side of a broad trunk can see the other exit almost
    // a diameter away. Reach the bounds of every piece containing the point.
    const point = new THREE.Vector3(x, y + at, z);
    const reach = new THREE.Box3(point.clone(), point.clone()).expandByScalar(fit ? 0 : near);
    const closed = new Set();
    const key = Math.floor(x / CELL) * 100003 + Math.floor(z / CELL);
    for (const id of spans.get(key) ?? []) {
      if (!bounds[id].containsPoint(point) || gaps[id].some(([lo, hi]) => lo <= point.y && point.y < hi)) continue;
      reach.union(bounds[id]);
      closed.add(id);
    }
    let name = null, exits = 0;
    for (const [dx, dz] of [[1, 0], [0, 1]]) {
      const axis = dx ? 'x' : 'z';
      if (reach.min[axis] === reach.max[axis]) continue;
      const a = cast(x, y + at, z, dx, dz, reach.max[axis] - point[axis]);
      const b = cast(x, y + at, z, -dx, -dz, point[axis] - reach.min[axis]);
      if (!fit && near) for (const hits of [a, b]) {
        for (const [distance, , t] of hits.values()) if (distance <= near) return [names[t], 4];
      }
      // A separate root between the point and the trunk's far side must not
      // hide the exit from the enclosing trunk.
      for (const [body, [, back, t]] of a) {
        if (back && closed.has(body) && b.get(body)?.[1]) {
          name ??= names[t];
          exits += 2;
          break;
        }
      }
    }
    return exits ? [name, exits] : null;
  });
}
