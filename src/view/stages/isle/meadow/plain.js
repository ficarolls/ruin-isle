// The meadow's plain picture: a coarse field and the crag's distant rock, batched into one draw.
import * as THREE from 'three';
import { surface } from '../../../../levels/isle/meadow/land.js';
import { BASE } from '../shapes.js';

const COLOURS = { sand: [.62, .58, .5], grass: [.28, .42, .13], rock: [.44, .43, .42], stone: [.5, .49, .47] };

// The ridge rises 26 m right south of the Hearth's square and fills its look back: there the field is laid every metre,
// so its broken crest and the gorge's cuts keep their shape; elsewhere every `step` metres.
const FINE = { x0: -40, x1: 40, z0: -156, z1: -40 };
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
 * as a lid 1.5 to 3.4 m over the Hearth's ground (check.py ground).
 */
export function meadowField({ x0 = -99, x1 = 70, z0 = -156, z1 = 130, step = 2 } = {}) {
  const xs = axis(x0, x1, step, FINE.x0, FINE.x1), zs = axis(z0, z1, step, FINE.z0, FINE.z1);
  // The drawn height, as the full picture draws it (full/land.js: surface): the rock mesh carries the crag's stacks and
  // ramps, the gorge's cuts lean as broken walls. The rules' land drops its holes to the sea floor, and at two metres a
  // cell that drop stood up from the ridge as long torn sheets.
  const ys = zs.map(z => xs.map(x => Math.max(BASE, surface(x, z))));
  const quads = (xs.length - 1) * (zs.length - 1);
  let points = new Float32Array(quads * 18), tint = new Float32Array(quads * 18);
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), n = new THREE.Vector3();
  let k = 0;
  const face = (i0, j0, i1, j1, i2, j2) => {
    a.set(xs[i0], ys[j0][i0], zs[j0]); b.set(xs[i1], ys[j1][i1], zs[j1]); c.set(xs[i2], ys[j2][i2], zs[j2]);
    n.subVectors(c, b).cross(a.clone().sub(b)).normalize();
    const low = Math.min(a.y, b.y, c.y), high = Math.max(a.y, b.y, c.y);
    let colour = n.y < .72 ? rockTone(n.x, n.y, n.z) : high < 1.3 ? COLOURS.sand : low > 20 ? COLOURS.stone : COLOURS.grass;
    if (n.y < .72) {
      // A wall is no flat sheet: each facet a little lighter or darker, darker toward its foot, and its ledges (half
      // up) carry a little of the grass above.
      const x = (a.x + b.x + c.x) / 3, z = (a.z + b.z + c.z) / 3, y = (a.y + b.y + c.y) / 3;
      const grain = .86 + .28 * hash(Math.floor(x * 1.3), Math.floor(y * 1.7), Math.floor(z * 1.3));
      const foot = .8 + .2 * smooth(1, 9, y);
      const ledge = smooth(.42, .7, n.y) * .55;
      colour = colour.map((v, i) => (v * grain * foot) * (1 - ledge) + COLOURS.grass[i] * ledge);
    }
    for (const v of [a, b, c]) { points.set([v.x, v.y, v.z], k); tint.set(colour, k); k += 3; }
  };
  for (let j = 0; j < zs.length - 1; j++) for (let i = 0; i < xs.length - 1; i++) {
    face(i, j, i, j + 1, i + 1, j);
    face(i + 1, j, i, j + 1, i + 1, j + 1);
  }
  // Its edges go down to the sea floor as rock walls: where the field ends at the Hearth (z -156) the ridge's end stands
  // 8 to 12 m high, and from the square its edge was a sheet in the air with nothing under it.
  const walls = [];
  const wall = (x0, z0, y0, x1, z1, y1) => {
    if (Math.max(y0, y1) <= BASE + .01) return;
    const p0 = [x0, y0, z0], p1 = [x1, y1, z1], q0 = [x0, BASE, z0], q1 = [x1, BASE, z1];
    const nx = z1 - z0, nz = -(x1 - x0), l = Math.hypot(nx, nz), colour = rockTone(nx / l, 0, nz / l);
    for (const v of [p0, q0, p1, p1, q0, q1]) walls.push(v, colour);
  };
  const last = zs.length - 1, end = xs.length - 1;
  for (let i = 0; i < end; i++) {
    wall(xs[i + 1], zs[0], ys[0][i + 1], xs[i], zs[0], ys[0][i]);
    wall(xs[i], zs[last], ys[last][i], xs[i + 1], zs[last], ys[last][i + 1]);
  }
  for (let j = 0; j < last; j++) {
    wall(xs[0], zs[j], ys[j][0], xs[0], zs[j + 1], ys[j + 1][0]);
    wall(xs[end], zs[j + 1], ys[j + 1][end], xs[end], zs[j], ys[j][end]);
  }
  const all = new Float32Array(k + walls.length / 2 * 3), allTint = new Float32Array(all.length);
  all.set(points.subarray(0, k)); allTint.set(tint.subarray(0, k));
  for (let w = 0; w < walls.length; w += 2) { all.set(walls[w], k + w / 2 * 3); allTint.set(walls[w + 1], k + w / 2 * 3); }
  points = all; tint = allTint;
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(points, 3));
  g.computeVertexNormals();
  g.setAttribute('_tint', new THREE.BufferAttribute(tint, 3));
  return g;
}

/** The crag's light rock (the phone's, as the player sees it there) in world coordinates like the rest of the plain
 *  picture: flat facets as full/crag.js draws them (shared vertices smoothed the slabs into a torn sheet), each facet in
 *  the meadow's three tones by its direction: up light, toward the meadow mid, away darker. */
export function plainCrag(mesh) {
  mesh.updateWorldMatrix(true, false);
  const { position, color } = mesh.geometry.attributes, index = mesh.geometry.index;
  const count = index ? index.count : position.count, at = k => index ? index.getX(k) : k;
  const points = new Float32Array(count * 3), tint = new Float32Array(count * 3), v = new THREE.Vector3();
  for (let k = 0; k < count; k++) points.set(v.fromBufferAttribute(position, at(k)).applyMatrix4(mesh.matrixWorld).toArray(), k * 3);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(points, 3));
  g.computeVertexNormals();
  const n = g.attributes.normal, mix = (a, b, t) => a + (b - a) * t;
  const step = (e0, e1, x) => { const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0))); return t * t * (3 - 2 * t); };
  for (let k = 0; k < count; k += 3) {
    const nx = n.getX(k), ny = n.getY(k), nz = n.getZ(k), flat = Math.hypot(nx, nz) || 1e-4;
    const toward = (nx / flat * .48 + nz / flat * .88) * flat;
    let tone = mix(.245, .40, step(-.45, .55, toward));
    tone = mix(tone, .50, step(.5, .85, ny));
    for (let j = 0; j < 3; j++) {
      const ao = mix(.8, 1, step(.05, .35, color ? color.getX(at(k + j)) : 1));
      tint.set([tone * ao, (tone - .01) * ao, (tone + .03) * ao], (k + j) * 3);
    }
  }
  g.setAttribute('_tint', new THREE.BufferAttribute(tint, 3));
  return g;
}
