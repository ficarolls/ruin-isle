// The meadow's plain picture: a coarse field and the crag's distant rock, batched into one draw.
import * as THREE from 'three';
import { surface } from '../../../../levels/isle/meadow/land.js';
import { BASE } from '../shapes.js';

const COLOURS = { sand: [.62, .58, .5], grass: [.28, .42, .13], rock: [.44, .43, .42], stone: [.5, .49, .47] };

// The ridge rises 26 m right south of the Hearth's square and fills its look back: there the field is laid every metre,
// so its broken crest and the gorge's cuts keep their shape; elsewhere every `step` metres.
const FINE = { x0: -26, x1: 26, z0: -156, z1: -118 };
const axis = (from, to, step, fine0, fine1) => {
  const out = [];
  for (let v = from; v < to - 1e-6;) { out.push(v); v = Math.min(to, v + (v >= fine0 && v < fine1 ? 1 : step)); }
  out.push(to);
  return out;
};
// The crag's three rock tones (full/crag.js ROCK): up light, toward the meadow mid, away darker.
const hash = (i, j, k) => { const h = Math.sin(i * 127.1 + j * 311.7 + k * 74.7) * 43758.5453; return h - Math.floor(h); };
const smooth = (e0, e1, x) => { const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0))); return t * t * (3 - 2 * t); };
function rockTone(nx, ny, nz) {
  const flat = Math.hypot(nx, nz) || 1e-4, toward = (nx * .48 + nz * .88);
  let tone = .245 + (.40 - .245) * smooth(-.45, .55, toward / flat * flat);
  tone += (.50 - tone) * smooth(.5, .85, ny);
  return [tone, tone - .01, tone + .03];
}

/**
 * A height field from x0..x1, z0..z1, drawn in flat facets (as the full picture's rock): deep water as the sea floor,
 * steep faces in the crag's rock tones. It ends where the Hearth's part begins (z -156): past it the ridge's end stood
 * as a lid 1.5 to 3.4 m over the Hearth's ground (check.py ground). `fine`: a metre over the ridge (FINE).
 */
export function meadowField(options) {
  const slices = fieldSlices(options);
  for (;;) { const { done, value } = slices.next(); if (done) return value; }
}

/**
 * The same field made a piece at a time (a row of heights or of facets between two `yield`s), for a page that may
 * spend only a few milliseconds of a frame on it; `then`, geometries with position, normal and `_tint` (the crag's rock)
 * appended to it, so that it is the plain picture whole and no merge follows.
 */
export function* fieldSlices({ x0 = -99, x1 = 70, z0 = -156, z1 = 130, step = 2, fine = true, then = [] } = {}) {
  const xs = fine ? axis(x0, x1, step, FINE.x0, FINE.x1) : axis(x0, x1, step, 0, 0);
  const zs = fine ? axis(z0, z1, step, FINE.z0, FINE.z1) : axis(z0, z1, step, 0, 0);
  // The drawn height, as the full picture draws it (full/land.js: surface): the rock mesh carries the crag's stacks and
  // ramps, the gorge's cuts lean as broken walls. The rules' land drops its holes to the sea floor, and at two metres a
  // cell that drop stood up from the ridge as long torn sheets.
  const ys = [];
  for (const z of zs) { ys.push(xs.map(x => Math.max(BASE, surface(x, z)))); yield; }
  const last = zs.length - 1, end = xs.length - 1;
  let walls = 0;
  for (let i = 0; i < end; i++) walls += (Math.max(ys[0][i], ys[0][i + 1]) > BASE + .01) + (Math.max(ys[last][i], ys[last][i + 1]) > BASE + .01);
  for (let j = 0; j < last; j++) walls += (Math.max(ys[j][0], ys[j + 1][0]) > BASE + .01) + (Math.max(ys[j][end], ys[j + 1][end]) > BASE + .01);
  const extra = then.reduce((sum, g) => sum + g.attributes.position.count, 0);
  const count = (end * last * 6 + walls * 6) + extra;
  const points = new Float32Array(count * 3), normals = new Float32Array(count * 3), tint = new Float32Array(count * 3);
  let k = 0;
  // Built without a single allocation per facet, its normals with it (flat: one per facet).
  const put = (x, y, z, nx, ny, nz, r, g, bl) => {
    points[k] = x; points[k + 1] = y; points[k + 2] = z; normals[k] = nx; normals[k + 1] = ny; normals[k + 2] = nz;
    tint[k] = r; tint[k + 1] = g; tint[k + 2] = bl; k += 3;
  };
  const face = (i0, j0, i1, j1, i2, j2) => {
    const ax = xs[i0], ay = ys[j0][i0], az = zs[j0], bx = xs[i1], by = ys[j1][i1], bz = zs[j1], cx = xs[i2], cy = ys[j2][i2], cz = zs[j2];
    // (c - b) x (a - b): up for a facet laid as the rows run.
    const ux = cx - bx, uy = cy - by, uz = cz - bz, vx = ax - bx, vy = ay - by, vz = az - bz;
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
    let r, g, bl;
    if (ny < .72) {
      // A wall is no flat sheet: each facet a little lighter or darker, darker toward its foot, and its ledges (half
      // up) carry a little of the grass above.
      let tone = .245 + (.40 - .245) * smooth(-.45, .55, nx * .48 + nz * .88);
      tone += (.50 - tone) * smooth(.5, .85, ny);
      const y = (ay + by + cy) / 3;
      const shade = (.86 + .28 * hash(Math.floor((ax + bx + cx) / 3 * 1.3), Math.floor(y * 1.7), Math.floor((az + bz + cz) / 3 * 1.3))) *
        (.8 + .2 * smooth(1, 9, y));
      const ledge = smooth(.42, .7, ny) * .55, keep = shade * (1 - ledge), grass = COLOURS.grass;
      r = tone * keep + grass[0] * ledge; g = (tone - .01) * keep + grass[1] * ledge; bl = (tone + .03) * keep + grass[2] * ledge;
    } else {
      const high = Math.max(ay, by, cy), low = Math.min(ay, by, cy);
      [r, g, bl] = high < 1.3 ? COLOURS.sand : low > 20 ? COLOURS.stone : COLOURS.grass;
    }
    put(ax, ay, az, nx, ny, nz, r, g, bl); put(bx, by, bz, nx, ny, nz, r, g, bl); put(cx, cy, cz, nx, ny, nz, r, g, bl);
  };
  for (let j = 0; j < last; j++) {
    for (let i = 0; i < end; i++) {
      face(i, j, i, j + 1, i + 1, j);
      face(i + 1, j, i, j + 1, i + 1, j + 1);
    }
    yield;
  }
  // Its edges go down to the sea floor as rock walls: where the field ends at the Hearth (z -156) the ridge's end stands
  // 8 to 12 m high, and from the square its edge was a sheet in the air with nothing under it.
  const wall = (x0, z0, y0, x1, z1, y1) => {
    if (Math.max(y0, y1) <= BASE + .01) return;
    const dx = z1 - z0, dz = -(x1 - x0), l = Math.hypot(dx, dz), nx = dx / l, nz = dz / l;
    const [r, g, bl] = rockTone(nx, 0, nz);
    put(x0, y0, z0, nx, 0, nz, r, g, bl); put(x0, BASE, z0, nx, 0, nz, r, g, bl); put(x1, y1, z1, nx, 0, nz, r, g, bl);
    put(x1, y1, z1, nx, 0, nz, r, g, bl); put(x0, BASE, z0, nx, 0, nz, r, g, bl); put(x1, BASE, z1, nx, 0, nz, r, g, bl);
  };
  for (let i = 0; i < end; i++) {
    wall(xs[i + 1], zs[0], ys[0][i + 1], xs[i], zs[0], ys[0][i]);
    wall(xs[i], zs[last], ys[last][i], xs[i + 1], zs[last], ys[last][i + 1]);
  }
  for (let j = 0; j < last; j++) {
    wall(xs[0], zs[j], ys[j][0], xs[0], zs[j + 1], ys[j + 1][0]);
    wall(xs[end], zs[j + 1], ys[j + 1][end], xs[end], zs[j], ys[j][end]);
  }
  yield;
  for (const geometry of then) {
    const { position, normal, _tint } = geometry.attributes;
    points.set(position.array, k); normals.set(normal.array, k); tint.set(_tint.array, k); k += position.count * 3;
    yield;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(points, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  g.setAttribute('_tint', new THREE.BufferAttribute(tint, 3));
  return g;
}

/** The crag's light rock (the phone's, as the player sees it there) in world coordinates like the rest of the plain
 *  picture: flat facets as full/crag.js draws them (shared vertices smoothed the slabs into a torn sheet), each facet in
 *  the meadow's three tones by its direction: up light, toward the meadow mid, away darker. */
export function plainCrag(mesh) {
  const slices = cragSlices(mesh);
  for (;;) { const { done, value } = slices.next(); if (done) return value; }
}

/** The same, a thousand facets between two `yield`s. */
export function* cragSlices(mesh) {
  mesh.updateWorldMatrix(true, false);
  const { position, color } = mesh.geometry.attributes, index = mesh.geometry.index, m = mesh.matrixWorld.elements;
  const count = index ? index.count : position.count, at = k => index ? index.getX(k) : k;
  const points = new Float32Array(count * 3), normals = new Float32Array(count * 3), tint = new Float32Array(count * 3);
  for (let k = 0; k < count; k += 3) {
    for (let j = 0; j < 3; j++) {
      const i = at(k + j), x = position.getX(i), y = position.getY(i), z = position.getZ(i), o = (k + j) * 3;
      points[o] = m[0] * x + m[4] * y + m[8] * z + m[12];
      points[o + 1] = m[1] * x + m[5] * y + m[9] * z + m[13];
      points[o + 2] = m[2] * x + m[6] * y + m[10] * z + m[14];
    }
    // Its own plane's normal, (c - b) x (a - b) as computeVertexNormals takes it.
    const o = k * 3, ux = points[o + 6] - points[o + 3], uy = points[o + 7] - points[o + 4], uz = points[o + 8] - points[o + 5];
    const vx = points[o] - points[o + 3], vy = points[o + 1] - points[o + 4], vz = points[o + 2] - points[o + 5];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
    let tone = .245 + (.40 - .245) * smooth(-.45, .55, nx * .48 + nz * .88);
    tone += (.50 - tone) * smooth(.5, .85, ny);
    for (let j = 0; j < 3; j++) {
      const ao = .8 + .2 * smooth(.05, .35, color ? color.getX(at(k + j)) : 1), q = o + j * 3;
      normals[q] = nx; normals[q + 1] = ny; normals[q + 2] = nz;
      tint[q] = tone * ao; tint[q + 1] = (tone - .01) * ao; tint[q + 2] = (tone + .03) * ao;
    }
    if (k % 3000 === 0) yield;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(points, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  g.setAttribute('_tint', new THREE.BufferAttribute(tint, 3));
  return g;
}
