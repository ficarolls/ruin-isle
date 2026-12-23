// The places seen from afar, each one good low shape with a strong outline, modelled once from map.png and the
// twelve pictures: the giant tree, the mountain with the round hole, the temple on its peak, the masts in the bay,
// the village of the Hearth. A few hundred triangles each, one geometry each, every vertex tinted by its role.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

/** A steady random for the shapes: the same isle every time. */
function random(seed) {
  let s = seed >>> 0 || 1;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}

/** Tints every vertex of `g` with `tint` and keeps only what the plain picture reads. */
function tinted(g, tint) {
  g = g.index ? g.toNonIndexed() : g;
  for (const name of Object.keys(g.attributes)) if (!['position', 'normal'].includes(name)) g.deleteAttribute(name);
  const n = g.attributes.position.count, data = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) data.set(tint, i * 3);
  g.setAttribute('_tint', new THREE.BufferAttribute(data, 3));
  return g;
}

/** A tapered tube along points [x, y, z], radii per point, `sides` round: trunks, branches, masts. */
function tube(points, radii, sides = 6) {
  const pos = [], v = new THREE.Vector3(), up = new THREE.Vector3(), side = new THREE.Vector3(), ahead = new THREE.Vector3();
  const rings = points.map((p, i) => {
    const a = new THREE.Vector3(...p), b = new THREE.Vector3(...points[Math.min(points.length - 1, i + 1)]);
    const c = new THREE.Vector3(...points[Math.max(0, i - 1)]);
    ahead.subVectors(b, c).normalize();
    up.set(0, 1, 0);
    if (Math.abs(ahead.dot(up)) > .95) up.set(1, 0, 0);
    side.crossVectors(ahead, up).normalize();
    up.crossVectors(side, ahead).normalize();
    return Array.from({ length: sides }, (_, k) => {
      const t = k / sides * Math.PI * 2;
      return v.copy(a).addScaledVector(side, Math.cos(t) * radii[i]).addScaledVector(up, Math.sin(t) * radii[i]).clone();
    });
  });
  for (let i = 0; i < rings.length - 1; i++) {
    for (let k = 0; k < sides; k++) {
      const a = rings[i][k], b = rings[i][(k + 1) % sides], c = rings[i + 1][k], d = rings[i + 1][(k + 1) % sides];
      pos.push(...a.toArray(), ...c.toArray(), ...b.toArray(), ...b.toArray(), ...c.toArray(), ...d.toArray());
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  return g;
}

/** A rough lump of rock or leaves: an icosahedron pushed in and out, flat-faced, stretched by sx, sy, sz. */
function lump(x, y, z, r, { sx = 1, sy = 1, sz = 1, rough = .22, detail = 1, seed = 1, flat = false } = {}) {
  const g = new THREE.IcosahedronGeometry(r, detail), p = g.attributes.position, next = random(seed);
  const pushed = new Map();
  for (let i = 0; i < p.count; i++) {
    const key = `${p.getX(i).toFixed(3)},${p.getY(i).toFixed(3)},${p.getZ(i).toFixed(3)}`;
    if (!pushed.has(key)) pushed.set(key, 1 + (next() - .5) * 2 * rough);
    const k = pushed.get(key);
    let py = p.getY(i) * k * sy;
    if (flat && py < 0) py *= .15;                       // a lump that sits on the sea or the land, flat below
    p.setXYZ(i, x + p.getX(i) * k * sx, y + py, z + p.getZ(i) * k * sz);
  }
  g.computeVertexNormals();
  return g;
}

/** A box from its middle and sizes, turned by `yaw`. */
const block = (x, y, z, w, h, d, yaw = 0) => new THREE.BoxGeometry(w, h, d).rotateY(yaw).translate(x, y, z);

/** A pitched roof: a prism over a w x d house, its ridge along x. */
function roof(x, y, z, w, h, d, yaw = 0) {
  const g = new THREE.CylinderGeometry(.01, 1, 1, 3, 1).rotateZ(Math.PI / 2).rotateY(Math.PI / 2);
  g.scale(w * .58, h, d * .62).rotateY(yaw).translate(x, y + h / 2, z);
  return g;
}

const C = {
  rock: [.34, .34, .38], dark: [.24, .24, .29], bark: [.33, .31, .32], leaf: [.40, .42, .43], land: [.33, .35, .34],
  stone: [.46, .45, .47], roof: [.35, .32, .33], hull: [.28, .25, .24], window: [.04, .04, .06], sand: [.5, .48, .46]
};

/** The giant tree of the forest, bare and grey before its fire; its land round it in cliffs. */
export function giantTree(x, z) {
  const parts = [], next = random(77);
  // The land of the forest: a plateau of cliffs with the dome of lesser trees on it.
  parts.push(tinted(lump(x, 4, z, 62, { sx: 1.25, sy: .34, sz: 1, rough: .16, detail: 2, seed: 3, flat: true }), C.land));
  for (let i = 0; i < 7; i++) {
    const a = i / 7 * Math.PI * 2 + .3, d = 34 + next() * 22;
    parts.push(tinted(lump(x + Math.cos(a) * d, 22 + next() * 6, z + Math.sin(a) * d * .8, 9 + next() * 6, { sy: .7, rough: .3, seed: 10 + i }), C.leaf));
  }
  // The trunk, flared at its roots, leaning a little; four roots.
  parts.push(tinted(tube([[x, 14, z], [x + 1, 40, z - 1], [x + 3, 70, z - 2], [x + 2, 96, z - 1]], [11, 8, 6.5, 5], 8), C.bark));
  for (let i = 0; i < 4; i++) {
    const a = i / 4 * Math.PI * 2 + .6;
    parts.push(tinted(tube([[x, 26, z], [x + Math.cos(a) * 12, 16, z + Math.sin(a) * 12], [x + Math.cos(a) * 20, 10, z + Math.sin(a) * 20]], [5, 3.5, 1.8], 5), C.bark));
  }
  // Big bare branches reaching out and up, each splitting once; a few grey tufts at their ends.
  for (let i = 0; i < 7; i++) {
    const a = i / 7 * Math.PI * 2 + next(), out = 22 + next() * 14, y0 = 74 + next() * 18;
    const mid = [x + Math.cos(a) * out * .5, y0 + 14, z + Math.sin(a) * out * .5], end = [x + Math.cos(a) * out, y0 + 30 + next() * 10, z + Math.sin(a) * out];
    parts.push(tinted(tube([[x + 2, y0, z - 1], mid, end], [3.4, 2.2, .9], 5), C.bark));
    const b = a + (next() - .5) * 1.4, twig = [end[0] + Math.cos(b) * 10, end[1] + 6, end[2] + Math.sin(b) * 10];
    parts.push(tinted(tube([mid, twig], [1.6, .6], 4), C.bark));
    if (i % 2 === 0) parts.push(tinted(lump(...end, 6 + next() * 3, { sy: .55, rough: .35, seed: 40 + i }), C.leaf));
  }
  return mergeGeometries(parts);
}

/** The mountain of the cave: two peaks and an arch between them, the round hole the hammer made under the arch. */
export function holedMountain(x, z, face) {
  const parts = [], cos = Math.cos(face), sin = Math.sin(face);
  // Across the face (perpendicular to where it looks) the two peaks stand apart; the arch spans the gap.
  const across = (d, y, f = 0) => [x + -sin * d + cos * f, y, z + cos * d + sin * f];
  parts.push(tinted(lump(...across(-30, 30), 54, { sx: 1, sy: 1.5, sz: 1, rough: .2, detail: 2, seed: 21, flat: true }), C.rock));
  parts.push(tinted(lump(...across(34, 24), 44, { sx: 1, sy: 1.25, sz: 1, rough: .22, detail: 2, seed: 22, flat: true }), C.rock));
  parts.push(tinted(lump(...across(70, 10), 30, { sy: .9, rough: .25, seed: 23, flat: true }), C.dark));
  parts.push(tinted(lump(...across(-74, 8), 28, { sy: .8, rough: .25, seed: 24, flat: true }), C.dark));
  // The ring of the hole: thick, a little rough, facing the meadow; through it the sky shows.
  const ring = new THREE.TorusGeometry(19, 7.5, 7, 18).rotateY(face + Math.PI / 2);
  const [rx, , rz] = across(2, 0, 6);
  ring.translate(rx, 62, rz);
  parts.push(tinted(ring, C.rock));
  return mergeGeometries(parts);
}
/** Where the dim crystals stand round the hole's foot. */
export function crystalsOf(x, z, face) {
  const cos = Math.cos(face), sin = Math.sin(face), next = random(5), list = [];
  for (let i = 0; i < 9; i++) {
    const d = -20 + next() * 40, f = 14 + next() * 10, y = 40 + next() * 14;
    list.push({ x: x + -sin * d + cos * f, y, z: z + cos * d + sin * f, s: 2.2 + next() * 3.2, cool: next() > .5 });
  }
  return list;
}

/** The temple on its peak: the peak, the long hall, three towers; its windows are cut dark into its face. */
export function templePeak(x, z) {
  const parts = [];
  parts.push(tinted(lump(x, 40, z, 78, { sx: 1.2, sy: 1.55, sz: 1, rough: .18, detail: 2, seed: 31, flat: true }), C.dark));
  parts.push(tinted(lump(x - 70, 10, z + 30, 40, { sy: .9, rough: .22, seed: 32, flat: true }), C.dark));
  parts.push(tinted(lump(x + 80, 8, z + 20, 44, { sy: .8, rough: .22, seed: 33, flat: true }), C.dark));
  const top = 152;
  parts.push(tinted(block(x, top + 4, z, 70, 8, 40), C.stone));                          // the terrace
  parts.push(tinted(block(x, top + 18, z + 4, 56, 20, 22), C.stone));                    // the hall
  parts.push(tinted(block(x, top + 32, z + 4, 40, 8, 18), C.stone));
  parts.push(tinted(block(x, top + 46, z + 4, 14, 30, 14), C.stone));                    // the middle tower
  parts.push(tinted(roof(x, top + 61, z + 4, 15, 8, 15), C.roof));
  for (const s of [-1, 1]) {
    parts.push(tinted(block(x + s * 30, top + 32, z + 2, 9, 44, 9), C.stone));           // the side towers
    parts.push(tinted(new THREE.ConeGeometry(6.5, 12, 4).rotateY(Math.PI / 4).translate(x + s * 30, top + 60, z + 2), C.roof));
  }
  // Steps down the front of the peak.
  for (let i = 0; i < 6; i++) parts.push(tinted(block(x, top - 2 - i * 6, z + 22 + i * 7, 18 - i, 3, 8), C.stone));
  return mergeGeometries(parts);
}
/** The temple's black windows: boxes just proud of its face (drawn black, unlit). */
export function templeWindows(x, z) {
  const top = 152, list = [];
  for (let i = -3; i <= 3; i++) list.push(block(x + i * 7, top + 18, z + 15.2, 3.2, 8, .6));
  list.push(block(x, top + 50, z + 11.2, 4, 7, .6));
  for (const s of [-1, 1]) list.push(block(x + s * 30, top + 40, z + 6.7, 3, 7, .6));
  list.push(block(x, top + 10, z + 15.4, 7, 10, .6));                                   // the door
  return mergeGeometries(list);
}

/** Wrecks in the bay of the shore: hulls sunk aslant, their masts and yards standing out of the water. */
export function wrecks(x, z) {
  const parts = [], next = random(9);
  const spots = [[-150, 10], [-80, -20], [-20, 25], [50, -10], [120, 15], [170, -30]];
  for (const [dx, dz] of spots) {
    const yaw = next() * Math.PI, tilt = (next() - .5) * .5, sx = x + dx, sz = z + dz;
    const hull = new THREE.CylinderGeometry(4.5, 3, 26, 6, 1).rotateZ(Math.PI / 2 + tilt).rotateY(yaw).scale(1, .55, 1).translate(sx, .4, sz);
    parts.push(tinted(hull, C.hull));
    const masts = 1 + Math.floor(next() * 2);
    for (let m = 0; m < masts; m++) {
      const along = (m - (masts - 1) / 2) * 9, mx = sx + Math.cos(yaw) * along, mz = sz - Math.sin(yaw) * along, lean = (next() - .5) * 8;
      parts.push(tinted(tube([[mx, 0, mz], [mx + lean * .5, 14, mz + lean * .3], [mx + lean, 26 + next() * 6, mz + lean * .6]], [.7, .55, .35], 4), C.hull));
      parts.push(tinted(tube([[mx - 5, 18, mz], [mx + 5 + lean * .5, 18 + (next() - .5) * 3, mz]], [.3, .3], 3), C.hull));
    }
  }
  return mergeGeometries(parts);
}

/** The Hearth's village as one sees it from the meadow before its fire: small, grey, unlit, round its plaza. */
export function village(x, z, r) {
  const parts = [], next = random(13);
  parts.push(tinted(new THREE.CylinderGeometry(r * .42, r * .44, .6, 24).translate(x, 2.3, z), C.stone));
  for (let i = 0; i < 11; i++) {
    const a = i / 11 * Math.PI * 2 + next() * .3, d = r * (.58 + next() * .26), w = 5 + next() * 3, h = 4 + next() * 2.5, dd = 5 + next() * 2.5;
    const hx = x + Math.cos(a) * d, hz = z + Math.sin(a) * d, yaw = -a + Math.PI / 2;
    parts.push(tinted(block(hx, 2 + h / 2, hz, w, h, dd, yaw), C.stone));
    parts.push(tinted(roof(hx, 2 + h, hz, w + .8, 2.6, dd + .8, yaw), C.roof));
  }
  // The bell tower and its roof; two flag poles.
  parts.push(tinted(block(x + r * .3, 10, z - r * .55, 4.5, 16, 4.5), C.stone));
  parts.push(tinted(new THREE.ConeGeometry(3.6, 5, 4).rotateY(Math.PI / 4).translate(x + r * .3, 20.5, z - r * .55), C.roof));
  for (const s of [-1, 1]) parts.push(tinted(tube([[x + s * r * .5, 2, z + r * .1], [x + s * r * .5, 13, z + r * .1]], [.25, .2], 3), C.hull));
  return mergeGeometries(parts);
}
