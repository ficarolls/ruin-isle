import { FOOTPATH } from '../trail.js';
// The forest's land as drawn (isle-wood): read from the rules, drawn from public/forest.glb (tools/forest.py, our own
// Blender script, its giants on one sculpted foot of arched roots) with instanced meshes: the giants, their crowns
// closing a roof with holes for the light, the walls of root, the root mass behind the burning tree, the Elder with its
// shelves and golden crown; the land in tones by place (a trodden path, moss, gold dry fields, banks), the brook and its
// pool as moving water with reeds where it is shallow; lamp mushrooms in pairs at every bend of the road, bigger toward
// its goal. Before its fire the stage's ash pales it all; its fire's wave brings the colours.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { prepareStrips, stripDraw } from '../strips.js';
import { drawnBody } from '../../../../levels/isle/body.js';
import { BANK, BANK_ROOT, BED, BOUNDS, BROOK, ELDER, EMBER, EDGES, FIXED, FLOOR, GIANTS, GLADE, GLADE_RIM, GRID, HALL, POOL, RAMP, ROOTS as ROOTWORK, ROOT_MASS, SPIT, UPPER, WATER, brookX, fineAt, giantLook, land as ruleLand, rampAt, rampTop, rawLand, SHEET, trunkRadius, TRUNK_BODY, elderFoot as elderRadius }
  from '../../../../levels/isle/forest/land.js';
import { FIELDS, MUSHROOMS, ROAD } from '../../../../levels/isle/forest/toys.js';
import { RIM_TRUNKS, WINGS, outside, wallAt } from '../../../../levels/isle/forest/rooms.js';
import { GATES, makeShafts } from './light.js';
import { SCENE } from './beings.js';
import { SHEET_Z1, outsideTop as sheetOutsideTop, sheetDown, sheetTop } from '../../../../levels/isle/forest/sheet.js';
import { makeEyeGrid } from '../../../eyegrid.js';
import { shared } from '../../../light.js';

// The decks run diagonally through several rooms. Test their short spans, but
// draw the whole mesh if any reaches the eye. The sun keeps the original draw.
export function cullBankMesh(mesh, decks = false) {
  const g = mesh.geometry, p = g.attributes.position, boxes = [];
  if (decks) {
    const spans = new Map(), point = new THREE.Vector3();
    const at = i => g.index ? g.index.getX(i) : i;
    const n = g.index?.count ?? p.count;
    for (let i = 0; i < n; i += 3) {
      const x = (p.getX(at(i)) + p.getX(at(i + 1)) + p.getX(at(i + 2))) / 3;
      const k = Math.floor(x / 8);
      if (!spans.has(k)) spans.set(k, new THREE.Box3());
      const box = spans.get(k);
      for (let j = i; j < i + 3; j++) box.expandByPoint(point.fromBufferAttribute(p, at(j)));
    }
    boxes.push(...spans.values());
  } else boxes.push(new THREE.Box3().setFromBufferAttribute(p));
  for (const box of boxes) box.expandByScalar(.5);
  const clip = new THREE.Matrix4(), eye = new THREE.Frustum();
  let count;
  mesh.onBeforeRender = (_renderer, _scene, camera) => {
    count = g.drawRange.count;
    clip.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse).multiply(mesh.matrixWorld);
    eye.setFromProjectionMatrix(clip);
    for (const box of boxes) if (eye.intersectsBox(box)) return;
    g.drawRange.count = 0;
  };
  mesh.onAfterRender = () => { g.drawRange.count = count; };
}

/** The ground as drawn: the rules' land, but where the great tree's walk-up root lies (rampAt), the ground under it (read
 *  just inside and outside its band and blended): that root is drawn as a root (rampGeometry), not as a hill. */
function land(x, z) {
  if (rampAt(x, z) === null) return ruleLand(x, z);
  const dx = x - RAMP.x, dz = z - RAMP.z, r = Math.hypot(dx, dz) || 1, ux = dx / r, uz = dz / r;
  const a = ruleLand(RAMP.x + ux * (RAMP.r0 - .05), RAMP.z + uz * (RAMP.r0 - .05));
  const b = ruleLand(RAMP.x + ux * (RAMP.r1 + .05), RAMP.z + uz * (RAMP.r1 + .05));
  if (a === null || b === null) return a ?? b;
  return a + (b - a) * (r - RAMP.r0) / (RAMP.r1 - RAMP.r0);
}
/** A giant or root left out of the picture: one not in the rules (its middle in no room or way) that stands in a room's
 *  wings (rooms.js WINGS: the empty floor behind the rim, which belongs to the eye). */
const inWings = (x, z, r) => { const d = outside(x, z); return d >= r + 1 && d - r < WINGS; };
/** The wood's own floor where the closed wood rises over it (rooms.js wallAt): the trees of the closed wood stand on
 *  it, so they grow up out of the wall's slope, packed, never perched on its top. */
function floorAt(x, z) {
  const y = land(x, z), d = outside(x, z);
  return y === null ? null : d > 0 ? Math.min(y, Math.max(FLOOR, y - wallAt(d))) : y;
}
const hash = (x, z) => { const v = Math.sin(x * 12.9898 + z * 78.233) * 43758.5453; return v - Math.floor(v); };
const open = (x, z) => Math.hypot(x - GLADE.x, z - GLADE.z) < GLADE.r - 7 || x > -94;
const knee = (x, z) => x > SPIT.x0 - 1.5 && x < SPIT.x1 + 1.5 && z > SPIT.z0 - 2.5 && z < SPIT.z1 + 2.5;

// ---------------------------------------------------------------- the land, coloured by place

/** Distance from (x, z) to the road of the story (toys.js ROAD), the path one walks. */
function toRoad(x, z) {
  let best = Infinity;
  for (const line of ROAD.lines) for (let i = 1; i < line.length; i++) {
    const [ax, az] = line[i - 1], [bx, bz] = line[i], dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz;
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l2));
    best = Math.min(best, Math.hypot(x - ax - dx * t, z - az - dz * t));
  }
  return best;
}
const smoothstepJs = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
/** Smooth value noise in [0, 1]. */
function smooth(x, z) {
  const i = Math.floor(x), j = Math.floor(z), u = x - i, v = z - j, fu = u * u * (3 - 2 * u), fv = v * v * (3 - 2 * v);
  const a = hash(i, j), b = hash(i + 1, j), c = hash(i, j + 1), d = hash(i + 1, j + 1);
  return a + (b - a) * fu + (c - a) * fv + (a - b - c + d) * fu * fv;
}
/** Ground the scenes' eyes need free of drawn leaves and vines (beings.js films): the burning tree's film side. */
const CLEAR = [{ x0: -154, x1: -146, z0: -198, z1: -188 }];
const clear = (x, z) => CLEAR.some(b => x >= b.x0 && x <= b.x1 && z >= b.z0 && z <= b.z1);
const inField = (x, z) => FIELDS.some(f => x >= f.x0 && x <= f.x1 && z >= f.z0 && z <= f.z1);
const mix3 = (a, b, k) => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
// Linear tones: moss floor, glade grass, trodden earth, dry gold, wet bank, the brook's stony bed.
const GROUND = { moss: [.26, .44, .06], mossDeep: [.10, .24, .07], glade: [.30, .48, .08], path: [.44, .32, .19], gold: [.82, .56, .16],
  cushion: [.34, .52, .07], trodden: [.30, .22, .13], hollow: [.07, .05, .035], torn: [.26, .17, .09], bank: [.13, .24, .07], bed: [.20, .19, .15],
  root: [.17, .085, .04], thorn: [.07, .06, .05] };

function landColour(x, z) {
  // Moss in soft mounds and hollows (never one flat tone, never squares): two scales of smooth noise.
  const mound = smooth(x * .16, z * .16) * .65 + smooth(x * .5 + 7, z * .5 - 3) * .35;
  let c = mix3(GROUND.mossDeep, GROUND.moss, Math.min(1, Math.max(0, mound * 1.4 - .2)));
  const g = Math.hypot(x - GLADE.x, z - GLADE.z);
  if (g < GLADE.r) {
    c = mix3(c, GROUND.glade, .8);
    // Where he has walked round his bed: trodden rings of bare earth.
    const ring = Math.min(Math.abs(g - 15), Math.abs(g - 21.5)), worn = Math.max(0, 1 - ring / 1.8) * (.55 + .45 * smooth(x * .3, z * .3));
    c = mix3(c, GROUND.trodden, worn * .85);
  }
  // The bed he rose from: a dark hollow, torn earth heaped round its rim.
  const bed = Math.hypot(Math.max(BED.x0 - x, 0, x - BED.x1), Math.max(BED.z0 - z, 0, z - BED.z1));
  if (bed === 0) c = GROUND.hollow;
  else if (bed < 4) c = mix3(GROUND.torn, c, smoothstepJs(1, 4, bed) * (.6 + .4 * smooth(x * .9, z * .9)));
  if (inField(x, z)) c = GROUND.gold;
  const b = Math.abs(x - brookX(z));
  if (z > BROOK.z0 - 4 && z < BROOK.z1 + 4 && b < BROOK.half + BROOK.bank) c = mix3(GROUND.bed, GROUND.bank, Math.min(1, b / (BROOK.half + BROOK.bank)));
  const r = toRoad(x, z);
  if (r < 2.4) c = mix3(GROUND.path, c, Math.max(0, (r - 1.2) / 1.2));
  // The riddle's bank: a bright moss cushion where he stands and looks (06), no trodden earth.
  const bank = Math.hypot(x - BANK.x, z - BANK.z);
  if (bank < 7) c = mix3(GROUND.cushion, c, Math.max(0, (bank - 4) / 3));
  // The closed wood: its wall is packed root and thorn, dark with a little moss on the knuckles; deeper in it is the
  // shadow under the roof.
  const d = outside(x, z);
  if (d > 0) {
    // The wings: a dark floor of old moss going into shadow; then the wall of packed root and thorn.
    c = mix3(c, mix3(GROUND.mossDeep, GROUND.hollow, .45), smoothstepJs(0, 3, d));
    const w = d - WINGS, knot = smooth(x * .7 + 3, z * .7) * .6 + smooth(x * 1.9, z * 1.9 - 5) * .4;
    const wall = mix3(GROUND.root, GROUND.thorn, smoothstepJs(.35, .7, knot));
    c = mix3(c, mix3(wall, GROUND.mossDeep, Math.max(0, knot - .62) * 1.6), smoothstepJs(-.5, 1.2, w));
    c = mix3(c, GROUND.hollow, smoothstepJs(4, 16, w) * .7);
  }
  return c;
}

/** The land's mesh is built on the rules' own grid (land.js GRID: 2 m, and half a metre in its fine boxes), its
 *  corners the rules' heights (rawLand, without the great tree's root, which is a mesh of its own), so the drawn floor
 *  and the walked one are one surface. A fine box's edge takes the coarse surface, so the two meet without a crack. */
const corners = new Map();
const corner = (x, z) => { const k = Math.round(x * 4) * 65536 + Math.round(z * 4); let h = corners.get(k); if (h === undefined) corners.set(k, h = rawLand(x, z, false)); return h; };
const SEA_BED = -4;
/** The 2 m grid's surface. Only the view extends the last triangle into the sea. */
function coarse(x, z, shore = false) {
  const S = GRID.step, u = (x - BOUNDS.x0) / S, v = (z - BOUNDS.z0) / S, i = Math.floor(u), j = Math.floor(v), fu = u - i, fv = v - j;
  const at = (a, b) => corner(BOUNDS.x0 + a * S, BOUNDS.z0 + b * S);
  const heights = [at(i, j), at(i + 1, j), at(i, j + 1), at(i + 1, j + 1)];
  if (shore ? heights.every(y => y === null) : heights.includes(null)) return null;
  const [h00, h10, h01, h11] = shore ? heights.map(y => y ?? SEA_BED) : heights;
  return fu + fv <= 1 ? h00 + (h10 - h00) * fu + (h01 - h00) * fv : h11 + (h01 - h11) * (1 - fu) + (h10 - h11) * (1 - fv);
}
/** A corner of a fine box: the land's own height, or on the box's edge the coarse surface it must meet. */
const fineHeight = F => (x, z) => x === F.x0 || x === F.x1 || z === F.z0 || z === F.z1 ? coarse(x, z) : corner(x, z);

/** One grid over a box: each corner coloured by its place; cells over the sea, or `skip`ped, left out. */
function gridGeometry(x0, z0, nx, nz, step, height, skip = () => false) {
  const row = nx + 1, pos = [], col = [], index = [], ys = [];
  for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) {
    const x = x0 + i * step, z = z0 + j * step, y = height(x, z);
    ys.push(y);
    pos.push(x, y ?? SEA_BED, z);
    col.push(...(y === null ? GROUND.bed : landColour(x, z)));
  }
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    const a = j * row + i;
    // A cell wholly over the sea is left out; one half over it slopes down into the water (a shore, not a saw).
    if ([a, a + 1, a + row, a + row + 1].every(q => ys[q] === null) || skip(x0 + (i + .5) * step, z0 + (j + .5) * step)) continue;
    index.push(a, a + row, a + 1, a + 1, a + row, a + row + 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(index);
  g.computeVertexNormals();
  return g.toNonIndexed();
}

// The Hearth stops at x1. Join its 4 m edge to every vertex on our 2 m edge, including the
// steep banks either side of the entrance. Keep the same face in the two views of the wood.
function eastBank(outside) {
  const x = BOUNDS.x1, pos = [], col = [], index = [];
  for (let z = BOUNDS.z0; z <= SHEET_Z1; z += GRID.step) {
    const a = pos.length / 3;
    pos.push(x, corner(x, z) ?? -4, z, x, drawnBody(x, z), z);
    const colour = outside ? [.035, .08, .05] : landColour(x, z);
    col.push(...colour, ...colour);
    if (a) index.push(a - 2, a, a - 1, a - 1, a, a + 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  if (outside) g.setAttribute('aDown', new THREE.Float32BufferAttribute(new Float32Array(pos.length / 3).fill(1), 1));
  g.setIndex(index);
  g.computeVertexNormals();
  return g.toNonIndexed();
}

/** The forest's land: the rules' 2 m grid over its box with their fine boxes let in. */
function landGeometry() {
  const S = GRID.step, nx = Math.round((BOUNDS.x1 - BOUNDS.x0) / S), nz = Math.round((-160 - BOUNDS.z0) / S);
  const g = mergeGeometries([
    eastBank(false),
    gridGeometry(BOUNDS.x0, BOUNDS.z0, nx, nz, S, corner, (x, z) => fineAt(x, z) !== null),
    ...GRID.fine.map(F => gridGeometry(F.x0, F.z0, Math.round((F.x1 - F.x0) / F.step), Math.round((F.z1 - F.z0) / F.step), F.step, fineHeight(F)))
  ]);
  return g;
}

/** The root one walks up (the rules' RAMP round the great tree): a broad flange of root winding up round the trunk, its
 *  top exactly the rules' walking height (rampTop), thick where it grows out of the trunk, thinner at its outer lip.
 *  Bark coordinates (v over 1.5) so the wood look draws grain on it and moss on its top. */
function rampGeometry() {

  const a0 = RAMP.a0 * 180 / Math.PI, a1 = RAMP.a1 * 180 / Math.PI, inner = 2.1, steps = Math.ceil((a1 - a0) / 3);
  // The cross-section, inner (in the trunk) to outer lip: [radius, depth under the top].
  const section = [[inner, 3.2], [inner, 0], [RAMP.r0 - .3, -.05], [RAMP.r1 - .4, -.05], [RAMP.r1 + .15, .35], [RAMP.r1 - .1, 1.0], [RAMP.r0 + .4, 1.7], [inner + .9, 2.8]];
  const pos = [], uv = [], col = [], index = [], n = section.length;
  // Across the slot below the bridge the bank is .35 m below the first step.
  // Roll the end down into it so both boots have a surface at the start angle.
  const slot = a0 + 360 - a1;
  for (let i = -2; i <= steps; i++) {
    const deg = a0 + i * (i < 0 ? slot / 2 : (a1 - a0) / steps), a = deg * Math.PI / 180;
    const top = i < 0 ? FLOOR - (i === -2 ? .45 : .05) : rampTop(Math.min(deg, a1 - 1e-6));
    for (let k = 0; k < n; k++) {
      const [r, d] = section[k];
      pos.push(RAMP.x + Math.cos(a) * r, top - d, RAMP.z + Math.sin(a) * r);
      uv.push(k / n * 3, 2 + i * .2);
      col.push(.30, .13, .056, 1);
    }
  }
  for (let i = 0; i < steps + 2; i++) for (let k = 0; k < n; k++) {
    const a = i * n + k, b = i * n + (k + 1) % n, c = a + n, d = b + n;
    index.push(a, c, b, b, c, d);
  }
  // The slot under the bridge, between the root's top end and its own foot one turn below (rules: rampAt fills it
  // inside r0 at the top's height): a block of root from the bark out to r0, its face toward the foot closed.
  // Taper the foot inward so a shoulder on the inner edge of the first step clears it.
  const base = pos.length / 3, wedge = [[inner, UPPER + .02], [RAMP.r0, UPPER + .02], [RAMP.r0 - .45, FLOOR - .4], [inner, FLOOR - .4]], m = 4, ws = 4;
  for (let i = 0; i <= ws; i++) {
    const a = (a1 + (a0 + 360 - a1) * i / ws) * Math.PI / 180;
    for (const [r, y] of wedge) { pos.push(RAMP.x + Math.cos(a) * r, y, RAMP.z + Math.sin(a) * r); uv.push(r, 2 + i * .2); col.push(.30, .13, .056, 1); }
  }
  for (let i = 0; i < ws; i++) for (let k = 0; k < m; k++) {
    const a = base + i * m + k, b = base + i * m + (k + 1) % m, c = a + m, d = b + m;
    index.push(a, c, b, b, c, d);
  }
  const cap = base + ws * m;
  index.push(cap, cap + 1, cap + 2, cap, cap + 2, cap + 3);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 4));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}

/** The decks of the way above and the Elder's crown floor: planks of the same wood. */
const isBridge = p => Math.min(p.x1 - p.x0, p.z1 - p.z0) <= 2.5 && Math.max(p.x1 - p.x0, p.z1 - p.z0) >= 8;
const paint = (g, rgb) => {
  g = g.index ? g.toNonIndexed() : g;
  const n = g.attributes.position.count, c = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) c.set(rgb, i * 3);
  g.setAttribute('color', new THREE.BufferAttribute(c, 3));
  if (g.attributes.uv) g.deleteAttribute('uv');
  return g;
};
/** A rope between two points, sagging by `sag` in its middle: a thin tube of short straight pieces. */
function rope(a, b, sag, r = .05) {
  const pts = Array.from({ length: 9 }, (_, i) => {
    const t = i / 8;
    return new THREE.Vector3(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t - sag * 4 * t * (1 - t), a.z + (b.z - a.z) * t);
  });
  return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 16, r, 5, false);
}

/** Three golds of the crowns' leaves (linear): bright, middle, amber. */
const GOLDS = [[1.0, .70, .14], [.82, .52, .07], [.62, .30, .05]];
/** Gives a geometry what the gold look reads: uv (a solid texel of the leaf picture unless given), aWind (0: still),
 *  colours as floats of four. */
function goldReady(g, wind = 0) {
  g = g.index ? g.toNonIndexed() : g;
  const n = g.attributes.position.count;
  if (!g.attributes.uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(n * 2).fill(.5), 2));
  if (!g.attributes.aWind) g.setAttribute('aWind', new THREE.Float32BufferAttribute(new Float32Array(n).fill(wind), 1));
  const c = g.attributes.color;
  if (!c || c.itemSize !== 4) {
    const f = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) f.set([c ? c.getX(i) : 1, c ? c.getY(i) : 1, c ? c.getZ(i) : 1, 1], i * 4);
    g.setAttribute('color', new THREE.BufferAttribute(f, 4));
  }
  return g;
}

/** A cloud of gold at a limb's end (06): six soft puffs as its body and about seventy leaf clusters over them (crossed
 *  quads of the leaf picture, three golds), thicker at the outline, some hanging below; every cluster takes its puff's
 *  normal, so the cloud is lit as one. `mat` places the limb (its end near (6.2, 5.2, 0) in its own frame). */
function goldCloud(mat, seed) {
  const parts = [], rnd = i => hash(seed * 7.3 + i * 1.7, seed - i * .37);
  const puffs = Array.from({ length: 6 }, (_, i) => {
    const a = rnd(i) * Math.PI * 2, d = rnd(i + 20);
    return [6.2 + Math.cos(a) * 2.2 * d, 5.2 + (rnd(i + 40) - .3) * 1.6, Math.sin(a) * 2 * d, 1.1 + rnd(i + 60) * .6];
  });
  for (const [x, y, z, r] of puffs) {
    const g = new THREE.IcosahedronGeometry(r, 1).scale(1.1, .85, 1.1).translate(x, y, z);
    const n = g.attributes.position.count, c = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) {
      const up = (g.attributes.position.getY(i) - y) / r, k = Math.min(1, Math.max(0, up * .5 + .5));
      const t = k < .5 ? GOLDS[2].map((v, q) => v + (GOLDS[1][q] - v) * k * 2) : GOLDS[1].map((v, q) => v + (GOLDS[0][q] - v) * (k - .5) * 2);
      c.set([...t, 1], i * 4);
    }
    g.setAttribute('color', new THREE.BufferAttribute(c, 4));
    parts.push(goldReady(g));
  }
  const pos = [], nor = [], uv = [], col = [], wind = [], index = [];
  for (let i = 0; i < 72; i++) {
    const [px, py, pz, pr] = puffs[i % 6];
    // A point on the puff's skin, more often at its outline (sideways), some hanging below.
    const a = rnd(i + 100) * Math.PI * 2, below = rnd(i + 200) < .15, el = below ? -.9 + rnd(i + 300) * .4 : (rnd(i + 300) - .35) * 1.3;
    const nx = Math.cos(a) * Math.cos(el), ny = Math.sin(el), nz = Math.sin(a) * Math.cos(el);
    const cx = px + nx * pr * 1.05, cy = py + ny * pr * .9 - (below ? .25 : 0), cz = pz + nz * pr * 1.05;
    const size = .55 + rnd(i + 400) * .35, tone = GOLDS[Math.floor(rnd(i + 500) * 3)], spin = rnd(i + 600) * Math.PI;
    for (let q = 0; q < 2; q++) {
      const ang = spin + q * Math.PI / 2, ux = Math.cos(ang) * size, uz = Math.sin(ang) * size, base = pos.length / 3;
      for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
        pos.push(cx + ux * sx, cy + sy * size, cz + uz * sx);
        nor.push(nx, ny * .8 + .2, nz);
        uv.push(sx * .5 + .5, sy * .5 + .5);
        col.push(...tone, 1);
        wind.push(1);
      }
      index.push(base, base + 1, base + 2, base, base + 2, base + 3);
    }
  }
  const leaves = new THREE.BufferGeometry();
  leaves.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  leaves.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  leaves.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  leaves.setAttribute('color', new THREE.Float32BufferAttribute(col, 4));
  leaves.setAttribute('aWind', new THREE.Float32BufferAttribute(wind, 1));
  leaves.setIndex(index);
  parts.push(goldReady(leaves));
  return mergeGeometries(parts).applyMatrix4(mat);
}

/** The roof's top seen from outside, and how high one must be to be over it. */
const ROOF = FLOOR + 50;
/** The wood as a hill (map.png: a green hill, one golden giant): what one sees of the forest from outside it or from
 *  over its roof. One mesh of round crowns over its land, big ones high, smaller toward its edges, rising in soft steps
 *  toward the Elder; its skirt comes down to the ground all round but at the gate (a dark arch) and the glade's gap to
 *  the sea; teal-green shade between crowns, gold on lit tops. */
/** The wood as seen from outside (the driver's map: low under the great tree, which rules the picture): the height of
 *  its crowns over its own floor, by the distance in from its land border: some 9 m at the edge, 20-24 m in the middle. */
const outsideTop = (x, z) => sheetOutsideTop(x, z, BOUNDS);
function hillGeometry() {
  // ONE closed dark sheet under the crowns seen from outside (forest-out-crowns sit on it): so no gap ever shows between
  // their heads. A little under their middles; at the box's border, the glade's sky and the way in it folds to the moss.
  const S = 3, x0 = BOUNDS.x0, x1 = BOUNDS.x1, z0 = BOUNDS.z0, z1 = SHEET_Z1;
  const join = x1 - 2 * S, pos = [], col = [], downs = [], index = [];
  // The last six metres use the walked surface, including both shoulders of the road. A coarse
  // triangle across the mouth otherwise closes the passage just before the change of view.
  let previous = [];
  for (let x = x0; x <= x1; x += x < join ? S : GRID.step) {
    const regular = x <= join, column = [];
    for (let z = z0; z <= z1; z += regular ? S : GRID.step) {
      column.push(pos.length / 3);
      pos.push(x, regular ? (sheetTop(x, z, SHEET) ?? -5) : (corner(x, z) ?? -4), z);
      col.push(...mix3([.025, .05, .04], [.05, .10, .06], smooth(x * .2, z * .2)));
      downs.push(sheetDown(x, z, SHEET));
    }
    // Advance whichever side has the next z. Both columns keep all their edges at the 3:2 join.
    if (previous.length) {
      let a = 0, b = 0;
      while (a + 1 < previous.length || b + 1 < column.length) {
        if (b + 1 === column.length || (a + 1 < previous.length && pos[previous[a + 1] * 3 + 2] <= pos[column[b + 1] * 3 + 2])) {
          index.push(previous[a], previous[a + 1], column[b]);
          a++;
        } else {
          index.push(column[b], previous[a], column[b + 1]);
          b++;
        }
      }
    }
    previous = column;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute('aDown', new THREE.Float32BufferAttribute(downs, 1));
  g.setIndex(index);
  g.computeVertexNormals();
  // The way in from the village, seen from outside: the dark of the wood behind its gate (two big trunks stand either
  // side, forest-out-trunks), a card facing the village, the road's own ground running in under it.
  const card = new THREE.PlaneGeometry(13, 11).rotateY(Math.PI / 2).translate(-99, (floorAt(-99, -217) ?? FLOOR) + 5.4, -217).toNonIndexed();
  const n = card.attributes.position.count;
  card.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(n * 3).fill(.012), 3));
  card.setAttribute('aDown', new THREE.Float32BufferAttribute(new Float32Array(n).fill(0), 1));
  card.deleteAttribute('uv');
  // The sea side from outside: grey rock along the wood's coast (where its land meets the sea inside the box), half
  // sunk, under the heads; no wall of trunks there.
  const rocks = [];
  for (let k = 0; k < 400; k++) {
    const x = x0 + hash(k, 1.7) * (x1 - x0), z = z0 + hash(2.3, k) * (z1 - z0), y = floorAt(x, z);
    if (y === null || y < 1) continue;
    let sea = false;
    // Off the east grid the village owns the surface. A missing forest cell there
    // need not mean sea, and a coastal boulder can cover the crossing.
    for (const [dx, dz] of [[6, 0], [-6, 0], [0, 6], [0, -6]]) {
      if (x + dx >= x1 ? drawnBody(x + dx, z + dz) <= 0 : land(x + dx, z + dz) === null) sea = true;
    }
    if (!sea) continue;
    const r = 1.6 + hash(k, 9) * 2.6, rock = new THREE.DodecahedronGeometry(1, 0).scale(r * 1.3, r * .8, r).rotateY(hash(9, k) * 6.28).translate(x, y + r * .15, z);  // (a polyhedron: already non-indexed)
    const n2 = rock.attributes.position.count, tone = .26 + hash(k, 4) * .12;
    rock.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(n2 * 3).map((_, i) => tone * [1, .97, .95][i % 3]), 3));
    rock.setAttribute('aDown', new THREE.Float32BufferAttribute(new Float32Array(n2).fill(0), 1));
    rock.deleteAttribute('uv');
    rock.computeVertexNormals();
    rocks.push(rock);
  }
  return mergeGeometries([g.toNonIndexed(), eastBank(true), card, ...rocks]);
}
/** The crowns seen from outside: round low-faceted heads in three sizes (as the Hearth's road trees), overlapping like
 *  scales on the dark sheet, dark green with a few gold; fewer and smaller toward the edge, none over the glade's sky or
 *  the way in. [matrix, colour] each. */
function outsideCrowns() {
  const out = [], dark = [[.06, .15, .07], [.09, .19, .08], [.12, .23, .10], [.05, .12, .08]], gold = [[.50, .37, .09], [.42, .30, .07]];
  for (let z = BOUNDS.z0 + 3; z < -161; z += 6.5) for (let x = BOUNDS.x0 + 3; x < BOUNDS.x1; x += 6.5) {
    const jx = x + (hash(x, z) - .5) * 5, jz = z + (hash(z, x) - .5) * 5, y = floorAt(jx, jz);
    if (y === null || Math.hypot(jx - GLADE.x, jz - GLADE.z) < GLADE.r - 3 || jx > -116 && Math.abs(jz + 217) < 6) continue;
    let coast = 14;
    for (let d = 3.5; d < coast; d += 3.5) for (let a = 0; a < 8; a++) if (land(jx + Math.cos(a * .785) * d, jz + Math.sin(a * .785) * d) === null) { coast = Math.min(coast, d); break; }
    const border = Math.min(BOUNDS.x1 - jx, -160 - jz, jx - BOUNDS.x0, jz - BOUNDS.z0, coast), edge = smoothstepJs(0, 18, border);
    if (hash(jx * 1.7, jz) > .35 + .65 * edge) continue;
    const kind = hash(jz * 1.3, jx), r = (kind < .3 ? 6.5 : kind < .8 ? 4.6 : 3) * (.7 + .3 * edge) * (.9 + hash(jx, jz * 2) * .25);
    const top = y + outsideTop(jx, jz) * (.45 + .55 * edge);
    // At a level crossing the village can reach the canopy from the side. Keep low heads
    // clear of the two cells nearest that edge, leaving the canopy above steep banks intact.
    if (jx + r * 1.08 > BOUNDS.x1 - 2 * GRID.step && top - r * 1.17 < drawnBody(BOUNDS.x1, jz) + 3) continue;
    // (the first rows toward the meadow and the Hearth stand among their pale trees: their heads go grey-green there, so
    // no hard line runs between the wood and the land's own trees)
    const inland = Math.min(BOUNDS.x1 - jx, -160 - jz), pale = 1 - smoothstepJs(2, 16, inland);
    const c = mix3(hash(jx * 3.1, jz * .7) < .12 ? gold[(hash(jz, 3) * 2) | 0] : dark[(hash(jx, 5) * 4) | 0], [.27, .29, .27], pale * .7);
    out.push([m4(jx, top - r * .35, jz, r * 1.08, r * .82, r * 1.08, hash(jz, jx) * 6.28), c]);
  }
  return out;
}
// The hill's look: crowns mottled in clumps of leaves at two scales (lit tops, dark gaps), and where the sheet comes down
// to the moss, the dark of trunks standing close under the crowns, upright stripes fading upward.
const HILL = `diffuseColor.rgb = vStone.rgb;
ao = 1.;
// (vDown: over 0 the sheet, how far down its side; -2 the wood's heads; -1 the Elder's bark and -3 his crown, in the
//  inside's own wood look, so from the crag he stays red-brown under deep gold)
float head = step(abs(vDown + 2.), .5), elder = step(vDown, -.5) * (1. - head), bark = step(abs(vDown + 1.), .5);
float clump = vnoise(vAt.xz * .45 + vAt.y * .2) * .6 + vnoise(vAt.xz * 1.4 - vAt.y * .5) * .4;
diffuseColor.rgb *= head > .5 ? .85 + .3 * vnoise(vAt.xz * .3 + vAt.y * .4) : elder > .5 ? .86 + .28 * vnoise(vAt.xz * .35 + vAt.y * .25) : .62 + .62 * clump;
float trunks = smoothstep(.35, .5, fract((vAt.x * .7 + vAt.z * .7) * .18 + vnoise(vAt.xz * .05) * 2.)) * smoothstep(.15, .65, vDown);
diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.025, .03, .03), trunks * .85);
float warm = 1. - clamp(uAsh.x, 0., 1.);
// (his bark as the inside's bark look reads it, its texture's own red-brown in place of the texture, keyed warm from the
//  upper left; his crown a deeper gold than the heads round it)
float key = smoothstep(-.25, .85, dot(n, normalize(vec3(.35, .8, .5))));
diffuseColor.rgb = mix(diffuseColor.rgb, vStone.rgb * vec3(.26, .10, .05) * 1.5 * (.85 + .3 * clump) * mix(vec3(.42, .60, .66), vec3(1.), key), bark);
diffuseColor.rgb *= 1. - .3 * elder * (1. - bark);
glow += vStone.rgb * vec3(.20, .16, .05) * clump * (vDown < -.5 ? 0. : 1. - vDown) * (.55 + .45 * smoothstep(-.4, .7, n.y));
glow += bark * diffuseColor.rgb * vec3(1.0, .70, .34) * key * key * .6 * warm;
glow += elder * (1. - bark) * diffuseColor.rgb * vec3(.95, .58, .26) * (pow(max(dot(n, vec3(-.33, .9, -.26)), 0.), 1.6) * .45 + pow(1. - max(dot(n, v), 0.), 3.) * .35) * warm;
// In the ash only the Elder's crown (the one thing over 60 m) keeps a little warmth at its edge, as if it remembered.
glow += elder * vec3(.30, .17, .05) * pow(1. - max(dot(n, v), 0.), 2.5) * smoothstep(58., 64., vAt.y) * (1. - warm) * .8;`;

/** Gold leaves fallen on the road (06): small flat flakes scattered over the trodden way, a gold that is never far. */
function fallenLeaves(itemSize) {
  const parts = [];
  for (const line of ROAD.lines) for (let i = 1; i < line.length; i++) {
    const [ax, az] = line[i - 1], [bx, bz] = line[i], len = Math.hypot(bx - ax, bz - az);
    for (let t = 0; t < len; t += .7) {
      const k = hash(ax + t, az - t);
      if (k < .62) continue;
      const side = (hash(az + t, ax) - .5) * 3.2, x = ax + (bx - ax) * t / len - (bz - az) / len * side, z = az + (bz - az) * t / len + (bx - ax) / len * side;
      const y = land(x, z);
      if (y === null) continue;
      // A leaf: a pointed oval of five corners round its middle, a little cupped.
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute([0, .012, 0, .16, 0, 0, .05, .006, .07, -.1, .006, .05, -.1, .006, -.05, .05, .006, -.07], 3));
      g.setIndex([0, 1, 2, 0, 2, 3, 0, 3, 4, 0, 4, 5, 0, 5, 1]);
      g.computeVertexNormals();
      const size = 1 + hash(x * 2, z) * .6;
      g.scale(size, size, size).rotateX((k - .5) * .3).rotateY(k * 9).translate(x, y + .04, z);
      const n = g.attributes.position.count, c = new Float32Array(n * itemSize);
      const tone = [[.80, .50, .09], [.62, .30, .06], [.86, .66, .20]][Math.floor(hash(z, x) * 3)];
      for (let q = 0; q < n; q++) c.set(itemSize === 4 ? [...tone, 1] : tone, q * itemSize);
      g.setAttribute('color', new THREE.BufferAttribute(c, itemSize));
      parts.push(g);
    }
  }
  for (let k = 0; k < 130; k++) {
    const a = hash(k, 31) * Math.PI * 2, rr = Math.sqrt(hash(k, 33)) * (GLADE.r - 3), x = GLADE.x + Math.cos(a) * rr, z = GLADE.z + Math.sin(a) * rr;
    const y = land(x, z);
    if (y === null) continue;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([0, .012, 0, .16, 0, 0, .05, .006, .07, -.1, .006, .05, -.1, .006, -.05, .05, .006, -.07], 3));
    g.setIndex([0, 1, 2, 0, 2, 3, 0, 3, 4, 0, 4, 5, 0, 5, 1]);
    g.computeVertexNormals();
    g.rotateY(hash(k, 35) * 9).translate(x, y + .04, z);
    const n = g.attributes.position.count, c = new Float32Array(n * itemSize), tone = [[.80, .50, .09], [.62, .30, .06], [.86, .66, .20]][k % 3];
    for (let q = 0; q < n; q++) c.set(itemSize === 4 ? [...tone, 1] : tone, q * itemSize);
    g.setAttribute('color', new THREE.BufferAttribute(c, itemSize));
    parts.push(g);
  }
  return mergeGeometries(parts);
}

// The spiral meets the west bridge from the side. Leave the join open, with posts on
// projecting bearers clear of both the last turn of the root and the full width of the slats.
function westRails(p) {
  const west = p.x0 + .55, east = p.x1 - .55, join = RAMP.x - .65;
  return [[west, join, p.z0 - .5], [west, join, p.z1 + .5], [RAMP.x + 4, east, p.z1 + .5]];
}

/** The decks of the way above as plank floors, and its bridges as rope bridges (06): slats across, two hand ropes on
 *  posts, the slats' top the rules' top (the rules do not sag: the picture sags its ropes only). */
function deckGeometry() {
  const parts = [];
  for (const p of FIXED) {
    if (!isBridge(p)) {
      const w = p.x1 - p.x0, d = p.z1 - p.z0, h = Math.max(.3, p.top - (p.low ?? p.top - .6));
      parts.push(paint(new THREE.BoxGeometry(w, h, d).translate((p.x0 + p.x1) / 2, p.top - h / 2, (p.z0 + p.z1) / 2), [.40, .23, .10]));
      continue;
    }
    const alongX = p.x1 - p.x0 > p.z1 - p.z0, len = alongX ? p.x1 - p.x0 : p.z1 - p.z0, wide = alongX ? p.z1 - p.z0 : p.x1 - p.x0;
    const at = (t, side) => alongX ? new THREE.Vector3(p.x0 + len * t, p.top, (p.z0 + p.z1) / 2 + side * wide / 2)
      : new THREE.Vector3((p.x0 + p.x1) / 2 + side * wide / 2, p.top, p.z0 + len * t);
    for (let x = .25; x < len; x += .55) {
      const c = at(x / len, 0), tone = .85 + .3 * hash(x, p.id);
      const slat = alongX ? new THREE.BoxGeometry(.42, .1, wide * 1.06) : new THREE.BoxGeometry(wide * 1.06, .1, .42);
      parts.push(paint(slat.rotateY((hash(p.id, x) - .5) * .06).translate(c.x, p.top - .05, c.z), [.42 * tone, .25 * tone, .11 * tone]));
    }
    const rails = p.id === 2902 ? westRails(p).map(([x0, x1, z]) => [new THREE.Vector3(x0, p.top, z), new THREE.Vector3(x1, p.top, z)])
      : [-1, 1].map(side => [at(0, side), at(1, side)]);
    for (const [a, b] of rails) {
      if (p.id === 2902) for (const q of [a, b]) {
        const inward = q.z < p.z0 ? 1 : -1;
        parts.push(paint(new THREE.BoxGeometry(.24, .18, 1.1).translate(q.x, p.top - .18, q.z + inward * .34), [.30, .17, .08]));
      }
      for (const q of [a, b]) parts.push(paint(new THREE.CylinderGeometry(.09, .11, 1.4, 6).translate(q.x, p.top + .6, q.z), [.30, .17, .08]));
      parts.push(paint(rope(a.clone().setY(p.top + 1.15), b.clone().setY(p.top + 1.15), .5), [.55, .44, .26]));
      parts.push(paint(rope(a.clone().setY(p.top - .02), b.clone().setY(p.top - .02), .02, .04), [.50, .40, .24]));
    }
  }
  return mergeGeometries(parts);
}

/** Each slice keeps the rules' height at its centre. Share the row between neighbours: separate flat
 *  rectangles left a slit across the brook at every change of height on the way into and out of the pool. */
function waterGeometry() {
  const nx = 10, nz = WATER.length * 2;
  const g = new THREE.PlaneGeometry(1, 1, nx, nz);
  g.deleteAttribute('uv');
  const pos = g.attributes.position, depth = new Float32Array(pos.count * 4);
  for (let row = 0; row <= nz; row++) {
    const a = WATER[Math.max(0, Math.floor((row - 1) / 2))];
    const b = WATER[Math.min(WATER.length - 1, Math.floor(row / 2))];
    const z = row === 0 ? a.z0 : row === nz ? b.z1 : (a.z1 + b.z0) / 2;
    const left = (a.x0 + b.x0) / 2, right = (a.x1 + b.x1) / 2, y = (a.y + b.y) / 2;
    for (let col = 0; col <= nx; col++) {
      const i = row * (nx + 1) + col, x = left + (right - left) * col / nx;
      pos.setXYZ(i, x, y + .02, z);
      const ground = land(x, z);
      depth.set([ground === null ? 2 : Math.max(0, y - ground), 0, 0, 1], i * 4);
    }
  }
  g.setAttribute('color', new THREE.BufferAttribute(depth, 4));
  g.computeVertexNormals();
  return g;
}

// ---------------------------------------------------------------- where the big forms stand (from the rules)

const m4 = (x, y, z, sx, sy, sz, yaw = 0) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z),
  new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw), new THREE.Vector3(sx, sy, sz));

/** The giants drawn whole (06: fewer, real): at each place along the road the few nearest it within 16 m of the road,
 *  and the glade's rim (ten round its open sky, none on the sea side: no bare silhouette under the open sky).
 *  The rest of the rules' giants are drawn as flat teal silhouettes the air finishes. */
// Each place along the road has its few: the gate at the way in (its two giants and their arch), the riddle's bank, the hall of lanterns, the burning tree, the glade's edge, the
// brook under the Elder.
const PLACES = [[-96, -218, 2], [-140, -205, 7], [-122, -222, 4], [-158, -193.5, 2], [-176, -226, 2], [-140, -258, 2]];
const RIM = GIANTS.map(([x, z], i) => [i, Math.hypot(x - GLADE.x, z - GLADE.z) - GLADE.r, x])
  .filter(([, d, x]) => d > -1 && d < 10 && x > GLADE.x - 19).sort((a, b) => a[1] - b[1]).slice(0, 7).map(([i]) => i);
// The giant behind the sleeping board is reachable from the glade. Its distant
// silhouette flares outside the wall at knee height, so use the pressed foot here too.
const REAL = new Set([2, ...RIM, ...PLACES.flatMap(([px, pz, n]) => GIANTS.map(([x, z, r], i) => [i, toRoad(x, z) - r, Math.hypot(x - px, z - pz)])
  .filter(([, d, far]) => d < 16 && far < 30).sort((a, b) => a[2] - b[2]).slice(0, n).map(([i]) => i))]);
/** Where the gold limbs by the bank reach toward: the middle of the riddle's frame. */
const RIDDLE_MID = { x: -142, z: -203 };
/** Where gold hangs at eye height beside the road (06), 4-8 m up from the nearest giant: the gate, the hall, the bank,
 *  the burning tree, the thicket, the glade's edge. */
const GOLD_SPOTS = [[-99, -217], [-117, -219], [-125, -207], [-149, -194], [-166, -193], [-173, -221]];
/** The root mass's sculpt to metres: its trunk 3.4 m in radius, its roots reaching about 10 m. */
const MASS_SCALE = 3.4;
/** The great tree (06's hero object): the giant right of the riddle's bank, at the basin's south end, drawn as the sculpt
 *  itself at this scale (tools/forest.py GREAT_SCALE): its trunk 2.4 m in radius, its roots reaching about 9 m. */
const GREAT_SCALE = 2.4;
const GREAT = GIANTS.findIndex(([x, z]) => Math.hypot(x + 132, z + 214) < 1);
// Its roots are walls in the rules (levels/isle/forest/land.js ROOT_MASS_ROOTS), measured from this sculpt at this scale.

/** The gates' bows (tools/forest.py root_arch): from the middle to a foot, and the top over the ground, in metres. */
const GATE = { road: [5.1, 7.2], above: [3.4, 6.2], secret: [2.8, 4.4] };

/** Which mesh draws giant `i` (as placements does), or null where none is pressed (wings, the great tree): for the
 *  rules' tool that turns the giants so no gap between a foot's roots faces walked ground (tools/forest-giants.mjs). */
export function giantMeshOf(i, phone = false) {
  const [x, z, r] = GIANTS[i];
  if (inWings(x, z, r) || i === GREAT) return null;
  if (REAL.has(i)) return `Trunk${i % 3}`;
  return toRoad(x, z) - r < 18 ? (phone ? 'TrunkLite' : 'TrunkMid') : null;
}

function placements() {
  const trunks = [[], [], []], mid = [], far = [], edge = [], tufts = [], low = [], crowns = [[], [], []], lumps = [], walls = [], rims = [[], []], rimRoots = [], outRow = [], arches = { road: [], above: [], secret: [] }, lamps = [], coldLamps = [], reeds = [], leaves = [], vines = [], stones = [];
  GIANTS.forEach(([x, z, r], i) => {
    if (inWings(x, z, r)) return;
    const look = giantLook(x, z), y = (floorAt(x, z) ?? FLOOR) - .3, tall = knee(x, z) ? .09 : look.tall;
    const matrix = m4(x, y, z, r, tall, r, look.yaw);
    if (i === GREAT) return;
    if (REAL.has(i)) trunks[i % 3].push(matrix);
    else if (toRoad(x, z) - r < 18) mid.push(matrix);
    else far.push(matrix);
    if (!REAL.has(i) && !open(x, z) && !knee(x, z)) lumps.push(m4(x, y + 40 * tall + 2 + hash(z, x) * 3, z, .6 + r * .12, .6 + r * .1, .6 + r * .12, hash(x, z) * 6.28));
    if (REAL.has(i) && !open(x, z) && !knee(x, z)) crowns[0].push(m4(x, y + 40 * tall + 3, z, .9 + r * .25, .9 + r * .2, .9 + r * .25, hash(x, z) * 6.28));
  });
  for (let z = BOUNDS.z0 + 4; z < -164; z += 11) for (let x = BOUNDS.x0 + 4; x < BOUNDS.x1; x += 11) {
    const jx = x + (hash(x, z) - .5) * 7, jz = z + (hash(z, x) - .5) * 7, y = floorAt(jx, jz);
    if (y === null || open(jx, jz) || hash(jx * .3, jz * .7) < .1) continue;
    lumps.push(m4(jx, Math.max(y, FLOOR) + 40 + hash(jx, jz * 2) * 5, jz, 1, 1, 1, hash(jz, jx) * 6.28));
  }
  // The rules' stumps (Pip's): a low round of root as wide as the rules', up to their top.
  for (const st of EDGES.filter(e => e.name === 'stump')) {
    const ground = land(st.x, st.z) ?? FLOOR;
    walls.push(m4(st.x, ground - .3, st.z, st.r * 1.05, Math.max(.4, (st.high - ground + .3) / 1.55), st.r * 1.6, hash(st.x, st.z) * 6.28));
  }
  // The spiral folds the south buttress into the trunk. Restore its foot on
  // the dry bank so the player can see the obstacle before reaching it.
  const foot = BANK_ROOT;
  walls.push(m4(foot.x, FLOOR - .25, foot.z, foot.hx / 1.42, (foot.high - FLOOR + .25) / 1.6, foot.hz / .63, foot.turn));
  // The glade's low rim of root along its cliff to the sea (land.js GLADE_RIM, 1.1 m): one root along each piece.
  for (const r of GLADE_RIM) {
    const mx = (r.x0 + r.x1) / 2, mz = (r.z0 + r.z1) / 2, len = Math.hypot(r.x1 - r.x0, r.z1 - r.z0), ground = land(mx, mz) ?? FLOOR;
    // (never a negative height: where the ground stands over the rim's top that flipped the root inside out)
    // RootWall already tapers past both ends. Keep the hump inside the rim at knee height.
    walls.push(m4(mx, ground - .25, mz, len / 2 + .2, Math.max(.35, (r.top - ground + .25) / 1.55), r.w * .84, Math.atan2(-(r.z1 - r.z0), r.x1 - r.x0)));
  }
  for (const w of ROOTWORK.walls) {
    if (inWings(w.x, w.z, 0)) continue;
    const h = w.high - w.low;
    // A root's hump sinks into the moss at its ends: drawn a quarter longer, it stands at body height over the rules' whole wall.
    walls.push(m4(w.x, w.low + .4 * h / 1.4, w.z, w.hx * 1.25, h / 1.4, Math.max(.9, w.hz * 1.6), w.turn));
  }
  // Arches of root over the ways (picture only: walked under): a wall-root stood up into a bow between two giants;
  // vines hang from them, short enough to pass under.
  for (const { a, b } of ROOTWORK.arches) {
    const [ax, az, ar] = GIANTS[a], [bx, bz, br] = GIANTS[b], mx = (ax + bx) / 2, mz = (az + bz) / 2, d = Math.hypot(bx - ax, bz - az);
    if (inWings(ax, az, ar) || inWings(bx, bz, br)) continue;
    const ground = land(mx, mz) ?? FLOOR;
    walls.push(m4(mx, ground + 4.5, mz, d / 2, 5, 1.2, Math.atan2(-(bz - az), bx - ax)));
    for (let k = -2; k <= 2; k++) {
      const t = k / 5, vx = mx + (bx - ax) * t, vz = mz + (bz - az) * t, top = ground + 4.5 + 5 * Math.cos(t * Math.PI) - .6;
      vines.push(m4(vx, top, vz, 1, Math.min(.75, (top - ground - 2.6) / 6) * (.7 + hash(vx, vz) * .3), 1, hash(vz, vx) * 6.28));
    }
  }
  // The closed wood's first row round every room (rooms.js RIM_TRUNKS, walls in the rules): a trunk at each, and a
  // root humped between each two neighbours, so at eye height one meets wood and roots, never the slope behind.
  const rimRow = RIM_TRUNKS.filter(([x, z]) => rampAt(x, z) === null);
  rimRow.forEach(([x, z, r], i) => {
    // A room's circle can extend over open sea. Keep the row indices so
    // omitting offshore trunks never pairs different roots on dry land.
    const y = land(x, z);
    if (y === null) return;
    const k = r / .75 * (.62 + hash(x, z) * .1);
    rims[(hash(z, x) * 2) | 0].push(m4(x, y - .3, z, k, .9 + hash(x * 3, z) * .25, k, hash(x, z * 3) * 6.28));
    const next = rimRow[i + 1];
    // a root humped between every second pair: the rim's trunks stand 2.2 m apart, so it still reads as roots between
    if (!next || i % 2) return;
    const [nx, nz] = next, gap = Math.hypot(nx - x, nz - z);
    if (gap > 6 || land(nx, nz) === null) return;
    const mx = (x + nx) / 2, mz = (z + nz) / 2, my = land(mx, mz);
    if (my === null) return;
    rimRoots.push(m4(mx, my - .3, mz, gap / 2 + .5, .8 + hash(mx, mz) * .7, .75 + hash(mz, mx) * .35, Math.atan2(-(nz - z), nx - x)));
  });
  // Ferns in the wings, low (under a metre): the dark floor behind the rims is not bare.
  for (let z = BOUNDS.z0 + 2; z < -160; z += 3.6) for (let x = BOUNDS.x0 + 2; x < BOUNDS.x1; x += 3.6) {
    const fx = x + (hash(x, z) - .5) * 3, fz = z + (hash(z, x) - .5) * 3, d = outside(fx, fz);
    if (d < 1.8 || d > 6.5 || fx > -140 && fz > -158 || hash(fx * .7, fz) < .6) continue;
    const y = land(fx, fz), k = .5 + hash(fz, fx * 1.3) * .35;
    if (y !== null) leaves.push(m4(fx, y - .05, fz, k, k * .8, k, hash(fx, fz) * 6.28));
  }
  // Seen from outside: a row of trunks along the wood's land sides (toward the meadow and the Hearth), under the hill's
  // eaves, so its edge is trunks, not a wall of leaves.
  const row = (x, z) => {
    const y = floorAt(x, z);
    if (y === null || x > -114 && Math.abs(z + 217) < 5) return;
    const k = .8 + hash(x, z) * .5;
    outRow.push(m4(x, y - .4, z, k * .7, .22 + hash(z, x) * .06, k * .7, hash(x * 3, z) * 6.28));
  };
  // (no row: bare poles under the edge's heads read as a fence) — only the way in's gate: two big trunks either side.
  for (const side of [-1, 1]) {
    const x = -93, z = -217 + side * 6.8, y = floorAt(x, z) ?? FLOOR;
    outRow.push(m4(x, y - .4, z, 1.5, .42, 1.5, hash(side, 3) * 6.28));
  }
  void row;
  // A gate at every way out of a room (the chain of rooms, rooms.js): a bow of root over the way where it leaves the
  // room, its lamps telling the way: warm gold on the road, cold blue on the way above, a small dim pair on a secret.
  for (const g0 of GATES) {
    // Its feet stand in the closed wood, never on the floor one walks (ground 27 Dec: feet pushed 6 m out still stood in
    // a way): out along the way first, then a wider bow; with neither the gate keeps only its lamps.
    const [span0, high] = GATE[g0.kind], legOut = (gx, gz, sp) => [-1, 1].every(side => outside(gx - g0.dz * sp * side, gz + g0.dx * sp * side) > 1.2);
    let fit = null;
    for (let push = 0; push <= 6 && !fit; push += .5) for (const wide of [1, 1.15, 1.3, 1.5]) {
      if (legOut(g0.x + g0.dx * push, g0.z + g0.dz * push, span0 * wide)) { fit = { push, wide }; break; }
    }
    const bare = !fit;
    if (bare) fit = { push: 0, wide: 1 };
    const span = span0 * fit.wide, g = { ...g0, x: g0.x + g0.dx * fit.push, z: g0.z + g0.dz * fit.push };
    const cx = -g.dz, cz = g.dx, ground = land(g.x, g.z) ?? FLOOR;
    if (!bare) arches[g.kind].push(m4(g.x, ground, g.z, fit.wide, 1, 1, Math.atan2(-cz, cx)));
    const size = g.kind === 'road' ? 1 : g.kind === 'above' ? .8 : .42, list = g.kind === 'above' ? coldLamps : lamps;
    for (const side of [-1, 1]) {
      // (never on the floor one walks: the rules have no lamp, and a body walks into it (ground, 28 Dec): out to the
      //  way's side, up to 3 m, else none)
      let lx = 0, lz = 0, ly = null;
      for (let d = span - 1.1; d <= span + 2; d += .25) {
        lx = g.x + cx * d * side - g.dx * 1.2; lz = g.z + cz * d * side - g.dz * 1.2;
        if (outside(lx, lz) > .5) { ly = land(lx, lz); break; }
      }
      if (ly !== null) list.push(m4(lx, ly - .05, lz, size, size, size, hash(lx, lz) * 6.28));
    }
    // Shelf lamps up its shoulders, the road's the brightest thing of a room's edge: one reads the way from afar.
    if (!bare && g.kind !== 'secret') for (const t of g.kind === 'road' ? [-.72, -.42, .42, .72] : [-.55, .55]) {
      const r = .85 - .45 * (1 - Math.abs(t) ** 1.5), up = high * (1 - Math.abs(t) ** 2.4) - .5 + r * .8, k = size * .42;
      list.push(m4(g.x + cx * t * span, ground + up, g.z + cz * t * span, k, k, k, hash(t, g.x) * 6.28));
    }
  }
  // Vines down the giants beside the road, on the side that faces it.
  GIANTS.forEach(([x, z, r]) => {
    const near = toRoad(x, z);
    if (near > r + 7 || knee(x, z) || inWings(x, z, r)) return;
    const ground = land(x, z) ?? FLOOR;
    for (let k = 0; k < 2; k++) {
      const a = hash(x + k, z) * 6.28, vx = x + Math.cos(a) * r * 1.02, vz = z + Math.sin(a) * r * 1.02;
      vines.push(m4(vx, ground + 9 + hash(z, x + k) * 5, vz, 1.2, 1 + hash(vx, vz) * .5, 1.2, a));
    }
  });
  // Lamp mushrooms in pairs at every bend of the road, bigger toward its goal (the glade).
  ROAD.lines.forEach((line, n) => line.forEach(([x, z], i) => {
    if (i === 0) return;
    const [px, pz] = line[i - 1], dx = x - px, dz = z - pz, d = Math.hypot(dx, dz) || 1, size = .7 + (n * line.length + i) * .03;
    for (const side of [-1, 1]) {
      const lx = x - dz / d * 2.4 * side, lz = z + dx / d * 2.4 * side, ly = land(lx, lz);
      if (ly !== null) lamps.push(m4(lx, ly - .05, lz, size, size, size, hash(lx, lz) * 6.28));
    }
  }));
  // Reeds along the brook's banks where one may wade across.
  for (let z = BROOK.z0 + 6; z < BROOK.z1 - 4; z += 7) for (const side of [-1, 1]) {
    const x = brookX(z) + side * (BROOK.half + .6 + hash(z, side) * .8), y = land(x, z);
    if (y !== null && !(z > POOL.z0 - 2 && z < POOL.z1 + 2)) reeds.push(m4(x, y - .1, z, 1, .8 + hash(x, z) * .5, 1, hash(z, x) * 6));
  }
  // Big leaves along the road's edges (06's near leaves): clumps a step off the trodden way, never on it or in water.
  ROAD.lines.forEach(line => line.forEach(([x, z], i) => {
    if (i === 0) return;
    const [px, pz] = line[i - 1], dx = x - px, dz = z - pz, d = Math.hypot(dx, dz) || 1;
    for (let t = 0; t < d; t += 2.6) for (const side of [-1, 1]) {
      const k = hash(px + t * 3.1, pz + side * 7.7), off = 2.8 + k * 2.4;
      if (k < .5) continue;
      const lx = px + dx / d * t - dz / d * off * side, lz = pz + dz / d * t + dx / d * off * side;
      // Keep the south bank of the entrance clear for a roll. Move low leaves
      // up the slope, keeping their size and turn from the original planting.
      const inset = line === ROAD.lines[0] && i === 1 && side < 0 && off < 4.2 ? .6 : 0;
      const fx = lx - dz / d * inset * side, fz = lz + dx / d * inset * side, fy = land(fx, fz);
      if (fy === null || clear(fx, fz) || toRoad(fx, fz) < 2.4 || Math.abs(fx - brookX(fz)) < BROOK.half + 1 && fz > BROOK.z0 && fz < BROOK.z1) continue;
      const size = .5 + hash(lz, lx) * .4;
      leaves.push(m4(fx, fy - .05, fz, size, size, size, hash(lx, lz) * 6.28));
    }
  }));
  // Round mossy stones in the shallows (06), their tops a hand over the water: the rules ignore them.
  for (const w of WATER) for (let x = w.x0 + .5; x < w.x1; x += 1.3) {
    const z = (w.z0 + w.z1) / 2 + (hash(x, w.z0) - .5) * 2, ground = land(x, z), d = ground === null ? 9 : w.y - ground;
    // At the water's edges (the first and last metre of a slice) nearly always a stone; in the shallows now and then.
    const edge = x < w.x0 + 1.4 || x > w.x1 - 1.4;
    if (d < .05 || d > .9 || hash(z * 1.7, x) < (edge ? .15 : .55)) continue;
    const size = .55 + hash(x * 3, z) * .55;
    stones.push(m4(x, w.y + .38 - size, z, size * (1 + hash(z, x * 2) * .5), size, size, hash(x, z * 3) * 6.28));
  }
  // Gold at eye level (06): a low limb with cushions out of three real giants by the bank, toward the riddle.
  for (const [x, z, r] of GIANTS.filter((g, i) => REAL.has(i) && !inWings(...g)).sort((a, b) => Math.hypot(a[0] - BANK.x, a[1] - BANK.z) - Math.hypot(b[0] - BANK.x, b[1] - BANK.z)).slice(0, 3)) {
    const dx = RIDDLE_MID.x - x, dz = RIDDLE_MID.z - z, d = Math.hypot(dx, dz) || 1, y = (land(x, z) ?? FLOOR) + 8.5 + hash(x, z) * 2.5;
    low.push(m4(x + dx / d * r * .85, y, z + dz / d * r * .85, 1, 1, 1, Math.atan2(-dz, dx)));
  }
  // The bank's near frame (06): three big leaves and two mossy stones by his feet, in the picture's lower corners.
  for (const [x, z, k] of [[-123.6, -202.2, .8], [-124.4, -209, 1.5], [-125.8, -201.2, 1.3]]) leaves.push(m4(x, (land(x, z) ?? FLOOR) - .05, z, k, k, k, hash(x, z) * 6.28));
  for (const [x, z, k] of [[-125.2, -207.6, .55], [-124.1, -200.6, .4]]) stones.push(m4(x, (land(x, z) ?? FLOOR) - k * .45, z, k * 1.3, k, k, hash(z, x) * 6.28));
  // The glade: roots breaking through the ground at its edge (low humps one steps over), leaves, a few flat stones.
  for (let k = 0; k < 14; k++) {
    const a = k / 14 * Math.PI * 2 + hash(k, 3) * .3, rr = GLADE.r - 4 + hash(k, 7) * 4, x = GLADE.x + Math.cos(a) * rr, z = GLADE.z + Math.sin(a) * rr;
    if (x < GLADE.x - 19) continue;
    const y = land(x, z);
    if (y !== null) walls.push(m4(x, y - .55, z, 1.6 + hash(k, 9) * 1.4, .45, .55, a + Math.PI / 2 + (hash(k, 11) - .5) * .8));
  }
  for (let k = 0; k < 9; k++) {
    const a = hash(k, 21) * Math.PI * 2, rr = 6 + hash(k, 23) * (GLADE.r - 10), x = GLADE.x + Math.cos(a) * rr, z = GLADE.z + Math.sin(a) * rr;
    const y = land(x, z), sz = .5 + hash(k, 25) * .7;
    if (y !== null && Math.hypot(Math.max(BED.x0 - x, 0, x - BED.x1), Math.max(BED.z0 - z, 0, z - BED.z1)) > 2) stones.push(m4(x, y - sz * .62, z, sz * 1.6, sz * .7, sz * 1.3, hash(k, 27) * 6));
  }
  // The glade's shore at the gap to the sea: round stones half in the water and roots over the edge, where the land
  // ends (the last point before the sea along each row).
  for (let z = GLADE.z - 26; z < GLADE.z + 26; z += 2.2) {
    let edge = null;
    for (let x = GLADE.x - 10; x > GLADE.x - 50; x -= .5) if (land(x, z) === null) { edge = x + .5; break; }
    if (edge === null) continue;
    const y = land(edge, z) ?? FLOOR, k = hash(edge, z), sz = 1 + k * 1.1;
    stones.push(m4(edge - .6 - k, Math.min(y, 1.5) - sz * .5, z + (k - .5), sz * 1.3, sz, sz * 1.2, k * 6));
    if (k > .55) walls.push(m4(edge + .8, y - .9, z, 1.6, .7, .55, Math.PI / 2 + (k - .5)));
  }
  for (let k = 0; k < 110; k++) {
    const a = hash(k, 51) * Math.PI * 2, rr = Math.sqrt(hash(k, 53)) * (GLADE.r - 2), x = GLADE.x + Math.cos(a) * rr, z = GLADE.z + Math.sin(a) * rr;
    if (smooth(x * .12, z * .12) < .5) continue;
    const y = land(x, z), sz = .7 + hash(k, 55) * .6;
    if (y !== null) tufts.push(m4(x, y - .05, z, sz, sz * (.8 + hash(k, 57) * .5), sz, hash(k, 59) * 6.28));
  }
  // A wall of silhouettes along the forest's far edges: the sky never shows between the trunks at the ground line.
  // (never where one walks: the glade's sea side reaches the west edge)
  for (let z = BOUNDS.z0 + 6; z < -160; z += 6.5) { const x = BOUNDS.x0 + 7 + hash(z, 1) * 4; if (outside(x, z) > 4) edge.push(m4(x, FLOOR - 1, z, 2.2, 1.1, 2.2, hash(1, z) * 6.28)); }
  for (let x = BOUNDS.x0 + 6; x < BOUNDS.x1 - 20; x += 6.5) edge.push(m4(x, FLOOR - 1, BOUNDS.z0 + 7 + hash(x, 2) * 4, 2.2, 1.1, 2.2, hash(2, x) * 6.28));
  // And two from the great tree, reaching over the bank into the top of the riddle's frame.
  for (const [tx, tz, up] of [[-124, -205, 5.5], [-129, -201, 7]]) {
    const [gx, gz] = GREAT >= 0 ? GIANTS[GREAT] : [-132, -214], dx = tx - gx, dz = tz - gz, d = Math.hypot(dx, dz);
    low.push(m4(gx + dx / d * 2.2, (land(gx, gz) ?? FLOOR) + up, gz + dz / d * 2.2, 1.1, 1.1, 1.1, Math.atan2(-dz, dx)));
  }
  // Two lanterns on each rope bridge, on its first and last post (06).
  for (const p of FIXED) if (isBridge(p)) {
    if (p.id === 2902) {
      const [west, , east] = westRails(p);
      lamps.push(m4(west[0], p.top + 1.25, west[2], .32, .32, .32, 0), m4(east[1], p.top + 1.25, east[2], .32, .32, .32, 0));
      continue;
    }
    const alongX = p.x1 - p.x0 > p.z1 - p.z0;
    for (const [x, z] of alongX ? [[p.x0 + .2, p.z1], [p.x1 - .2, p.z0]] : [[p.x0, p.z0 + .2], [p.x1, p.z1 - .2]]) lamps.push(m4(x, p.top + 1.25, z, .32, .32, .32, 0));
  }
  // A banister of small lamp mushrooms along the walk-up root's outer lip: it reads as a way up, the way above, so in
  // its cold blue; at its foot by the bank a pair of bigger ones, one each side of where one steps on.
  if (RAMP) {
    for (let deg = RAMP.a0 * 180 / Math.PI + 6; deg < RAMP.a1 * 180 / Math.PI - 4; deg += 11) {
      const a = deg * Math.PI / 180, top = rampTop(deg);
      if (top !== null) coldLamps.push(m4(RAMP.x + Math.cos(a) * (RAMP.r1 - .25), top - .05, RAMP.z + Math.sin(a) * (RAMP.r1 - .25), .38, .38, .38, a));
    }
    const d0 = RAMP.a0 * 180 / Math.PI + 1, d1 = RAMP.a1 * 180 / Math.PI - 1, foot = (rampTop(d0) ?? Infinity) < (rampTop(d1) ?? Infinity) ? d0 : d1;
    const a = foot * Math.PI / 180, step = foot === d0 ? -1 : 1;
    for (const r of [RAMP.r0 - .2, RAMP.r1 + .35]) {
      const fx = RAMP.x + Math.cos(a + step * .05) * r, fz = RAMP.z + Math.sin(a + step * .05) * r, fy = land(fx, fz);
      if (fy !== null) coldLamps.push(m4(fx, fy - .05, fz, .75, .75, .75, hash(fx, fz) * 6.28));
    }
  }
  // The fork mushroom by the hall (toys.js MUSHROOMS.hall) is an invitation: a ring of small gold lamps round it.
  {
    const { x, z } = MUSHROOMS.hall;
    for (let i = 0; i < 9; i++) {
      const a = i / 9 * 2 * Math.PI + .2, lx = x + Math.cos(a) * 2.3, lz = z + Math.sin(a) * 2.3, ly = land(lx, lz);
      if (ly !== null) lamps.push(m4(lx, ly - .05, lz, .34 + hash(i, x) * .1, .34 + hash(i, x) * .1, .34 + hash(i, x) * .1, a));
    }
  }
  // Gold just over eye level at every place (06): a low limb with cushions from two of its whole giants, toward the
  // road, 1.5 m over the eye's walking height so it never climbs into them.
  for (const [px, pz] of GOLD_SPOTS) {
    const [x, z, r] = GIANTS.filter(([gx, gz, gr]) => Math.hypot(gx - px, gz - pz) < 14 && !inWings(gx, gz, gr)).sort((a, b) => Math.hypot(a[0] - px, a[1] - pz) - Math.hypot(b[0] - px, b[1] - pz))[0] ?? [];
    if (x === undefined) continue;
    const dx = px - x, dz = pz - z, d = Math.hypot(dx, dz) || 1, y = (land(x, z) ?? FLOOR) + 4.7 + hash(x, z) * 1.8;
    low.push(m4(x + dx / d * r * .85, y, z + dz / d * r * .85, .85, .85, .85, Math.atan2(-dz, dx)));
  }
  // The way in: its first pair of lamps before the gate, and one gold crown high over a hole in the roof past it.
  for (const side of [-1, 1]) lamps.push(m4(-88, (land(-88, -215.5 + side * 2.4) ?? FLOOR) - .05, -215.5 + side * 2.4, .8, .8, .8, side));
  crowns[0].push(m4(-108, FLOOR + 30, -219, 1.6, 1.3, 1.6, .7));
  return { trunks, mid, far, edge, tufts, low, crowns, lumps, walls, rims, rimRoots, outRow, arches, lamps, coldLamps, reeds, leaves, vines, stones };
}

// ---------------------------------------------------------------- the eye against what is drawn

// Beyond the last step the rules give no footing, but gridGeometry still draws
// the partly wet squares down to the seabed. The eye must clear that slope.
const shoreHeight = (x, z) => inBox(x, z) && !fineAt(x, z) ? coarse(x, z, true) : null;
export const drawnLand = (x, z) => ruleLand(x, z) ?? shoreHeight(x, z);
const EYE_TRUNKS = [...GIANTS.map(([x, z, r]) => ({ x, z, r, y: (land(x, z) ?? FLOOR) - .3, tall: knee(x, z) ? .09 : 1.15 })),
  { x: ROOT_MASS.x, z: ROOT_MASS.z, r: MASS_SCALE, y: (land(ROOT_MASS.x, ROOT_MASS.z) ?? FLOOR) - .4, tall: 1.75 },
  { x: ELDER.x, z: ELDER.z, r: ELDER.r, y: (land(ELDER.x + ELDER.r + 2, ELDER.z) ?? FLOOR) - .3, tall: 1.5 }];
/** Inside the drawn walk-up root: under its top by up to its depth at that point (a margin over it as over land). */
const inRampRoot = (x, y, z) => { const top = rampAt(x, z); return top !== null && y < top + .4 && y > top - 3.2; };
const inBox = (x, z) => x >= BOUNDS.x0 && x <= BOUNDS.x1 && z >= BOUNDS.z0 && z <= -160;
/** The drawn solid things of the wood as the eye's grid (src/view/eyegrid.js), laid when the wood is built. */
let grid = null, hillGrid = null, treeGrid = null;
/** The brook and the start of the spiral, up to the crowns of the sculpt's buttresses. */
export function underRoot(h) {
  // The eye can still be behind the low arch as he wades out on the west bank.
  const reach = h.y < FLOOR && h.x < RAMP.x ? RAMP.x - POOL.x0 + 2 : RAMP.r1 + 2;
  return h.y < FLOOR + 3.5 && (h.x - RAMP.x) ** 2 + (h.z - RAMP.z) ** 2 < reach * reach;
}
// Beyond the seam only the hill, its gate and the Elder are drawn. The inside's trunks and roots
// must stop blocking the eye on the very frame those meshes disappear (the chase to the Hearth).
export function eyeInHill(x, y, z) {
  return hillGrid?.at(x, y, z);
}
/** The eye's grid laid from outside (the node tests lay the wood's near meshes themselves). */
export const setEyeGrid = g => { grid = g; treeGrid = null; };
/** Whether the eye at (x, y, z) would touch anything the wood draws: with the grid, a sphere of .45 m against the very
 *  meshes drawn; before it is laid, the trunks' radii. The land always by its drawn grid. */
export function eyeInTrunk(x, y, z, r = .45, open = false) {
  if (inBox(x, z)) {
    // On the steep drop to the seabed .4 m vertically leaves almost no
    // clearance across the face while the eye swings. Keep the core exact.
    const floor = ruleLand(x, z), height = floor ?? shoreHeight(x, z);
    if (height !== null && y < height + (r < .1 ? 0 : floor === null ? 1 : .4)) return true;
  }
  if (grid) {
    const hits = g => r < .1 ? g.at(x, y, z) : g.touches(x, y, z, r);
    return hits(grid) || !!(!open && treeGrid && hits(treeGrid));
  }
  return EYE_TRUNKS.some(t => {
    const h = (y - t.y) / t.tall, radius = t.r * trunkRadius(h) + .3;
    return h >= 0 && (x - t.x) ** 2 + (z - t.z) ** 2 < radius * radius;
  }) || inRampRoot(x, y, z);
}

/** The burning tree's branch tips, where its flames grow as leaves (beings.js): tools/forest.py ember_trunk prints them
 *  (EMBER_TIPS, about the tree's foot), placed as the tree is (EMBER, FLOOR - .2). */
export const EMBER_TIPS = [[2.2, 8.96, .8], [.13, 7.85, 1.37], [-2.11, 7.84, 1.43], [-2.91, 8.42, -1.01], [-.41, 9.39, -1.89], [1.07, 8.63, -1.87]]
  .map(([x, y, z]) => ({ x: EMBER.x + x, y: FLOOR - .2 + y, z: EMBER.z + z }));

// ---------------------------------------------------------------- materials

// Wood and moss (06): the grain's noise, warm light from the holes above on what faces up, and a warm edge where the
// form turns away from the eye; in the ash these fall away and the silver stays.
const GROUND_LOOK = `diffuseColor.rgb = vStone.rgb * (.86 + .28 * vnoise(vAt.xz * .35));
float blades = vnoise(vAt.xz * vec2(7., 19.) + vnoise(vAt.xz * .4) * 3.) * .6 + vnoise(vAt.xz * vec2(17., 41.)) * .4;
float inGlade = 1. - smoothstep(0., 1., (length(vAt.xz - vec2(${GLADE.x.toFixed(1)}, ${GLADE.z.toFixed(1)})) - ${(GLADE.r - 4).toFixed(1)}) / 4.);
diffuseColor.rgb *= mix(1., .78 + .44 * blades, .35 + .65 * inGlade);
diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb + vec3(.05, .06, .06) * blades, inGlade);
// The closed wood's wall (steep ground): roots running down it in ridges and grooves, the ridges lit.
float steep = smoothstep(.35, .75, 1. - abs(n.y));
float run = vnoise(vec2((vAt.x - vAt.z) * 1.1 + vnoise(vAt.xz * .3 + vAt.y * .2) * 2.5, vAt.y * .18)) * .7 + vnoise(vec2((vAt.x + vAt.z) * 2.7, vAt.y * .5)) * .3;
diffuseColor.rgb *= mix(1., .35 + 1.25 * smoothstep(.3, .75, run), steep);
float warm = 1. - clamp(uAsh.x, 0., 1.);
glow += diffuseColor.rgb * vec3(.95, .58, .26) * pow(max(dot(n, vec3(-.33, .9, -.26)), 0.), 1.6) * .45 * warm;`;
const WOOD = `diffuseColor.rgb = vStone.rgb * (.86 + .28 * vnoise(vAt.xz * .35 + vAt.y * .25));
float warm = 1. - clamp(uAsh.x, 0., 1.);
glow += diffuseColor.rgb * vec3(.95, .58, .26) * (pow(max(dot(n, vec3(-.33, .9, -.26)), 0.), 1.6) * .45 + pow(1. - max(dot(n, v), 0.), 3.) * .35) * warm;
// In the ash only the Elder's crown (the one thing over 60 m) keeps a little warmth at its edge, as if it remembered.
glow += vec3(.30, .17, .05) * pow(1. - max(dot(n, v), 0.), 2.5) * smoothstep(58., 64., vAt.y) * (1. - warm) * .8;`;
// Crowns glow from within (06): gold cushions lit through, a little more where they face the sky, amber undersides
// never dark.
const CROWN = `diffuseColor.rgb = vStone.rgb;
ao = 1.;
glow += vStone.rgb * vec3(.48, .36, .12) * (.55 + .45 * vnoise(vAt.xz * .12 + vAt.y * .1)) * (.55 + .45 * smoothstep(-.4, .7, n.y));`;
// The giants' wood (06): the sculpt's own picture (its colour and occlusion, public/forest-wood.webp) on its UVs, bark
// grain drawn along the trunks (their UV v over 1.5), moss as a soft cushion on what looks up, never by face; the warm
// light from above and the warm edge as on all wood.
const BARK = `
vec2 uv = vMapUv;
vec3 wood;
if (uv.y < 1.5) wood = texture2D(map, uv).rgb * vStone.rgb * vec3(.82, .9, 1.0);
else {
  float g = vnoise(vec2(uv.x * 9., uv.y * 1.7)) * .6 + vnoise(vec2(uv.x * 26., uv.y * 4.5)) * .4;
  wood = vStone.rgb * (.55 + .75 * g) * vec3(.95, .95, .95);
  // Where a trunk grows on from its sculpted foot, its first metres take the foot's own colour, so no seam shows.
  wood = mix(vec3(.27, .105, .046) * (.8 + .4 * g), wood, smoothstep(2.9, 4.4, uv.y));
}
float fine = vnoise(vAt.xz * 1.3 + vAt.y * .9) * .5 + vnoise(vAt.xz * 4.1 - vAt.y * 2.3) * .5;
// A painted key (06): warm from the upper left as one looks into the forest, the side away from it toward teal; under
// the roof the sun's own light hardly reaches, so this models the form.
float key = smoothstep(-.25, .85, dot(n, normalize(vec3(.35, .8, .5))));
// Moss: a soft-edged cushion on what looks up (its edge broken by noise), olive in the shade, fresh green in the light.
float up = n.y + (fine - .5) * .7 + (vnoise(vAt.xz * .35) - .5) * .3;
vec3 moss = mix(vec3(.06, .10, .03), vec3(.30, .44, .07), key * key) * (.8 + .4 * vnoise(vAt.xz * 2.3 + vAt.y));
diffuseColor.rgb = mix(wood * (.85 + .3 * fine), moss, smoothstep(.38, .9, up) * mix(.35, 1., 1. - clamp(uAsh.x, 0., 1.)));
ao = mix(.35, 1., min(1., vStone.r * 2.5));
float warm = 1. - clamp(uAsh.x, 0., 1.);
diffuseColor.rgb *= mix(vec3(.42, .60, .66), vec3(1.), key);
glow += diffuseColor.rgb * (vec3(1.0, .70, .34) * key * key * 1.2 + vec3(.95, .58, .26) * pow(1. - max(dot(n, v), 0.), 3.) * .35) * warm;
// In the ash the bark is silver: a cool rim where the form turns away, the key a pale moonish grey.
glow += (diffuseColor.rgb * .6 + .05) * (vec3(.55, .66, .78) * pow(1. - max(dot(n, v), 0.), 2.5) * .5 + vec3(.5, .55, .6) * key * .25) * (1. - warm);`;
function elderRimCut(h) {
  const gap = Math.hypot(h.x - ELDER.x, h.z - ELDER.z) - ELDER.foot;
  if (gap >= 1 || h.y > FLOOR + 3) return 0;
  return THREE.MathUtils.clamp(Math.min(1 - gap, outside(h.x, h.z) * 4), 0, 1);
}

// The cut-out of what is soft: uSee.xyz is the hero's middle (view.js sets it every frame).
const SOFT = `{
  vec3 line = uSee.xyz - cameraPosition; float far = max(length(line), .01); vec3 way = line / far;
  float along = dot(vAt - cameraPosition, way), off = length(vAt - cameraPosition - way * clamp(along, 0., far));
  // The eye looks down on the bank. His boots project farther along the ray than his chest.
  float endAt = far + uBank * (0.6 + max(0., -way.y));
  float cut = max((1. - smoothstep(1.4, 1.6, off)) * step(0., along) * (1. - smoothstep(endAt - .6, endAt - .2, along)),
    1. - smoothstep(1.5, 1.7, length(vAt - cameraPosition)));
  if (cut > .999 || cut > 0. && hash1(floor(gl_FragCoord.xy)) < cut) discard;
}
`;
// The last roadside lamp and the burning tree share this draw with every lamp
// in the wood. Only inside the thorn ring, project the foreground onto Tavi's
// plane. This keeps a narrow window even when a gold seam is close to the eye.
const LAMP = `
if (distance(vAt.xz, uEmber.xy) < max(uEmber.z, vLamp * uEmber.w)) {
  vec3 line = uSee.xyz - cameraPosition, ray = vAt - cameraPosition;
  float t = dot(ray, line) / max(dot(line, line), .0001);
  if (t > 0. && t < 1.) {
    float rim = length((ray / t - line) * vec3(1., .54, 1.));
    if (rim < .50 || (rim < .68 && hash1(floor(gl_FragCoord.xy)) > smoothstep(.50, .68, rim))) discard;
  }
}
diffuseColor.rgb = vStone.rgb;
float lamp = step(.85, vStone.r) * step(vStone.b, .3), coldLamp = step(.85, vStone.b) * step(vStone.r, .3);
glow += (lamp * vec3(1.6, .75, .2) + coldLamp * vec3(.35, .8, 1.7)) * (.8 + .2 * sin(uTime * 1.7 + vAt.x));`;
/** A lamp mushroom's cap turned from gold to the way above's cold blue (the lamp look tells them by colour). */
function cold(g) {
  const c = g.attributes.color;
  for (let i = 0; i < c.count; i++) if (c.getX(i) > .85 && c.getZ(i) < .3) c.setXYZ(i, .22, .62, .95);
  return g;
}
// Clear turquoise water (06): deep teal in the middle, bright shallows at its rims, gold glints that run with it.
const WATER_LOOK = `
float flow = vnoise(vec2(vAt.x * .7, vAt.z * .22 + uTime * .5)) * .6 + vnoise(vec2(vAt.x * 2.1 - uTime * .2, vAt.z * .9 + uTime * 1.1)) * .4;
float shallow = 1. - smoothstep(.15, 1.3, vStone.r), rim = 1. - smoothstep(.0, .22, vStone.r);
ao = 1.;
diffuseColor.rgb = mix(mix(vec3(.008, .11, .13), vec3(.03, .26, .27), flow), vec3(.09, .50, .44), shallow);
glow += vec3(.04, .16, .14) * shallow + vec3(.50, .62, .50) * rim * (.6 + .4 * flow) + vec3(.55, .48, .28) * smoothstep(.80, .97, flow) * (.35 + .65 * shallow);`;

/** How much of the wood the hero's eye may see: 'none' in a part that never sees it (a memory's terrace, or 450 m and
 *  more from its box), 'hill' from outside its box or over its roof (its hill, ground, water and the Elder), else
 *  'inside'. */
export function forestSight(run) {
  const h = run.hero;
  if (!h) return 'hill';
  const far = Math.hypot(Math.max(BOUNDS.x0 - h.x, 0, h.x - BOUNDS.x1), Math.max(BOUNDS.z0 - h.z, 0, h.z - (-158)));
  if (run.part === 'terrace' || far > 450) return 'none';
  return h.x > BOUNDS.x1 || h.x < BOUNDS.x0 || h.z > -158 || h.z < BOUNDS.z0 || h.y > ROOF ? 'hill' : 'inside';
}

/** The giants' meshes whose foot is pressed onto the rules' wall (land.js trunkWall). */
// (not TrunkFar: a plain tube of two rings, it stands only behind the wings, never by a walked place)
const PRESSED = new Set(['Trunk0', 'Trunk1', 'Trunk2', 'TrunkMid', 'TrunkLite']);
/**
 * A giant's foot made to stand on the rules' circle (the driver: the rules' wall stays round, the drawing yields): in
 * the mesh's own units (r 1; its foot .3 under the moss), between the floor and 2.4 m over the moss the foot is centred
 * on its own outline and every vertex moved along its radius, by angle, so the outermost line lies on the wall,
 * trunkRadius(TRUNK_BODY / 1.15); the roots' relief stays, pressed into that band, and fades back to the sculpt by 4 m.
 * The normals are made again.
 */
export function pressFoot(g) {
  const p = g.attributes.position, BINS = 72, wall = trunkRadius(TRUNK_BODY / 1.15);
  const lo = .3 + .45, hi = .3 + 2.2, band = .3 + 2.4, top = .3 + 4;
  const fade = y => y <= band ? 1 : y >= top ? 0 : 1 - (y - band) / (top - band);
  const orig = Float32Array.from({ length: p.count }, (_, i) => Math.hypot(p.getX(i), p.getZ(i)));
  // ONLY PRESSED IN, NEVER PUSHED OUT (the driver): what stands out past the wall (.04 of r, .1 m at r 2.6) is drawn in,
  // softly over the angle (read between angles) and the height (fading out by 4 m); a root stays a root, only shorter;
  // the gaps between roots stay as sculpted. A few passes, each reading the outline the last one left.
  const press = () => {
    const outer = new Float32Array(BINS);
    const take = (x, z) => { const k = Math.floor(((Math.atan2(z, x) / (2 * Math.PI)) + 1) % 1 * BINS) % BINS; outer[k] = Math.max(outer[k], Math.hypot(x, z)); };
    // (read along the faces' edges, cut to the band: a face from a wide root under the band up into it stands as wide
    //  at the band's foot as the root, though no vertex of it is in the band; read by vertices alone it stayed out)
    const edge = (i, j) => {
      let ya = p.getY(i), yb = p.getY(j);
      if (ya < lo && yb < lo || ya > hi && yb > hi) return;
      const t0 = ya === yb ? 0 : Math.max(0, Math.min(1, ((ya < yb ? lo : hi) - ya) / (yb - ya))), t1 = ya === yb ? 1 : Math.max(0, Math.min(1, ((ya < yb ? hi : lo) - ya) / (yb - ya)));
      const xa = p.getX(i), za = p.getZ(i), dx = p.getX(j) - xa, dz = p.getZ(j) - za, n = Math.max(1, Math.ceil(Math.hypot(dx, dz) * (t1 - t0) / .04));
      for (let s = 0; s <= n; s++) { const t = t0 + (t1 - t0) * s / n; take(xa + dx * t, za + dz * t); }
    };
    if (g.index) for (let t = 0; t < g.index.count; t += 3) { const a = g.index.getX(t), b = g.index.getX(t + 1), c = g.index.getX(t + 2); edge(a, b); edge(b, c); edge(c, a); }
    else for (let i = 0; i < p.count; i++) { const y = p.getY(i); if (y >= lo && y <= hi) take(p.getX(i), p.getZ(i)); }
    const want = Array.from(outer, o => o > wall + .03 ? (wall + .03) / o : 1);
    const scaleAt = a => { const f = ((a / (2 * Math.PI)) + 1) % 1 * BINS - .5, k = Math.floor(f), t = f - k; return Math.min(want[(k + BINS) % BINS], 1) * (1 - t) + Math.min(want[(k + 1) % BINS], 1) * t; };
    for (let i = 0; i < p.count; i++) {
      const y = p.getY(i), w = fade(y);
      if (!w) continue;
      const x = p.getX(i), z = p.getZ(i), scale = 1 + (scaleAt(Math.atan2(z, x)) - 1) * w;
      if (scale < 1) p.setXYZ(i, x * scale, y, z * scale);
    }
  };
  for (let pass = 0; pass < 6; pass++) press();
  // The AMOUNT of the press smoothed over neighbouring vertices (never the shape): neighbours pressed by very
  // different amounts tore thin plates off the bark. Three passes over the mesh's edges, never above 1 (never out),
  // then once more pressed to the wall where the smoothing let a root out again.
  const ratio = Float32Array.from({ length: p.count }, (_, i) => orig[i] > 1e-6 ? Math.min(1, Math.hypot(p.getX(i), p.getZ(i)) / orig[i]) : 1);
  // (vertices at one place, split by the file at seams, are one: else their amounts differ and the seam tears open)
  const key = i => `${Math.round(p.getX(i) * 1e4)},${Math.round(p.getY(i) * 1e4)},${Math.round(p.getZ(i) * 1e4)}`;
  const groups = new Map(), group = new Int32Array(p.count);
  for (let i = 0; i < p.count; i++) { const k = key(i); if (!groups.has(k)) groups.set(k, groups.size); group[i] = groups.get(k); }
  const idx = g.index, near = Array.from({ length: groups.size }, () => new Set());
  if (idx) for (let t = 0; t < idx.count; t += 3) {
    const a = group[idx.getX(t)], b = group[idx.getX(t + 1)], c = group[idx.getX(t + 2)];
    near[a].add(b).add(c); near[b].add(a).add(c); near[c].add(a).add(b);
  }
  const amount = new Float32Array(groups.size).fill(1);
  for (let i = 0; i < p.count; i++) amount[group[i]] = Math.min(amount[group[i]], ratio[i]);
  for (let pass = 0; pass < 3; pass++) {
    const next = Float32Array.from(amount);
    for (let q = 0; q < amount.length; q++) {
      if (!near[q].size) continue;
      let sum = amount[q], n = 1;
      for (const o of near[q]) { sum += amount[o]; n++; }
      next[q] = Math.min(1, sum / n);
    }
    amount.set(next);
  }
  for (let i = 0; i < p.count; i++) {
    const r0 = Math.hypot(p.getX(i), p.getZ(i)), want = orig[i] * Math.min(1, amount[group[i]]);
    if (r0 > 1e-6) { const k = want / r0; p.setX(i, p.getX(i) * k); p.setZ(i, p.getZ(i) * k); }
  }
  for (let pass = 0; pass < 6; pass++) press();
  p.needsUpdate = true;
  g.computeVertexNormals();
  g.computeBoundingSphere();
  return g;
}

/** A pressed foot's outline as a body meets it: per 5°, counter-clockwise from +x as atan2(z, x) in the mesh's own frame,
 *  the widest it stands between .45 and 2.2 m over its moss, in units of r, read along every face edge (tools/forest-feet.mjs). */
export function footOutline(g, bins = 72) {
  const p = g.attributes.position, idx = g.index, radii = new Float32Array(bins), lo = .3 + .45, hi = .3 + 2.2;
  const take = (x, y, z) => {
    if (y < lo || y > hi) return;
    const k = Math.floor(((Math.atan2(z, x) / (2 * Math.PI)) + 1) % 1 * bins) % bins;
    radii[k] = Math.max(radii[k], Math.hypot(x, z));
  };
  for (let t = 0; t < idx.count; t += 3) for (let e = 0; e < 3; e++) {
    const a = idx.getX(t + e), b = idx.getX(t + (e + 1) % 3), ax = p.getX(a), ay = p.getY(a), az = p.getZ(a), dx = p.getX(b) - ax, dy = p.getY(b) - ay, dz = p.getZ(b) - az;
    const n = Math.max(1, Math.ceil(Math.hypot(dx, dy, dz) / .02));
    for (let s = 0; s <= n; s++) take(ax + dx * s / n, ay + dy * s / n, az + dz * s / n);
  }
  return radii;
}

/** The giants whose roots leave room for him between them however they are turned (ground and the driver, 28 Dec):
 *  GIANTS' indices. */
const BANKED = [0, 1, 2, 23];
const soft = (a, b) => (Math.sin(a * 1.7 + b * .31) + Math.sin(a * .63 - b * .17 + 1.3)) * .25 + .5;
/**
 * A mossy bank between a giant's roots: earth and moss rising from the rules' wall (trunkWall) inward to about 1.2 m at
 * the bark, full and soft, the roots coming out of it; one closed body (the ground judge finds it), drawn with the solid
 * shelves (no draw more). `outline`: the foot's footOutline in the mesh's frame; the giant is turned by yaw
 * (a mesh angle a stands at the world's a - yaw).
 */
function mossBank(x, z, r, yaw, outline, itemSize) {
  const elder = !outline, steps = elder ? 144 : 72, R = 9, wall = elder ? r : r * trunkRadius(TRUNK_BODY / 1.15), pos = [], col = [], index = [];
  // The Elder's foot changes radius every ten degrees. Keep both shoulders at
  // each step. A single high vertex buried the boots on the low side for .5 m.
  const angles = [];
  for (let i = 0; i < steps; i++) {
    const w = i / steps * 2 * Math.PI;
    if (elder && i % 4 === 2) angles.push(w - .0001, w + .0001);
    else angles.push(w);
  }
  const A = angles.length;
  const last = elder ? R : R + 1;
  const moss = [.12, .19, .07], earth = [.2, .13, .07];
  for (let i = 0; i < A; i++) {
    const w = angles[i], f = (((w + yaw) / (2 * Math.PI)) % 1 + 1) % 1 * A, k = Math.floor(f), u = f - k;
    const out = wall - .02 - .06 * hash(i, x), bark = elder ? r - 2 : Math.min((outline[k % A] * (1 - u) + outline[(k + 1) % A] * u) * r, out - .3);
    // (soft, never a band: its crest wanders a little round the tree, and its foot never stands past the wall)
    const top = 1.1 * (.78 + .48 * (soft(w * 3, x) * .6 + soft(w * 7, z) * .4));
    // The Elder's walkable slope ends at the wall, with flat hidden land
    // inside. Carry its height up to the bark instead of sinking under it.
    const rim = land(x + Math.cos(w) * (wall + .001), z + Math.sin(w) * (wall + .001)) ?? FLOOR;
    for (let j = 0; j <= last; j++) {
      // from the wall's foot (j 0, a little under the moss, its slope easing out into the floor) up the bank's round shoulder
      // to the bark (j R - 1), and on up into the trunk (j R), so it lies against the tree and never stands as a shelf
      const t = Math.min(1, j / (R - 1));
      const rad = elder && !j ? elderRadius(w) : j >= R ? bark * .8 : out + (bark - out) * t ** 2;
      const lift = j === R ? top + .6 : j === 0 ? -.12 : top * (1 - (1 - t) ** 2);
      const px = x + Math.cos(w) * rad, pz = z + Math.sin(w) * rad, ground = land(px, pz) ?? FLOOR;
      pos.push(px, j > R ? ground - .12 : (j === 0 ? ground : rim) + lift, pz);
      // (moss over the shoulder, earth showing at its foot and in patches; never one flat green)
      const bare = Math.max((1 - t) ** 3, soft(w * 7.3, x * .1 + j) > .78 ? .5 : 0), tone = .75 + .5 * hash(px * 2.1, pz * 1.7);
      const c = moss.map((m, q) => m + (earth[q] - m) * bare);
      col.push(...c.map(v => v * tone), ...(itemSize === 4 ? [1] : []));
    }
  }
  const at = (i, j) => (i % A) * (last + 1) + j;
  for (let i = 0; i < A; i++) for (let j = 0; j < last; j++) index.push(at(i, j), at(i, j + 1), at(i + 1, j), at(i + 1, j), at(i, j + 1), at(i + 1, j + 1));
  if (elder) {
    // The sculpted bark has a break at the roots. Continue its raised bed
    // across the whole foot instead of turning down into a hollow ring.
    const crest = pos.length / 3, base = crest + 1;
    pos.push(x, FLOOR + 2, z, x, FLOOR - .12, z);
    for (const colour of [moss, earth]) col.push(...colour, ...(itemSize === 4 ? [1] : []));
    for (let i = 0; i < A; i++) {
      index.push(at(i, R), crest, at(i + 1, R), at(i, 0), at(i + 1, 0), base);
    }
  } else {
    // Return down inside the bark before closing below ground.
    for (let i = 0; i < A; i++) index.push(at(i, last), at(i, 0), at(i + 1, last), at(i + 1, last), at(i, 0), at(i + 1, 0));
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, itemSize));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}

/** The Elder's foot (the sculpt's roots spread to 28 m) flattened where one walks round him (see buildLand). */
export const elderFoot = g => {
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const r = Math.hypot(p.getX(i), p.getZ(i)), y = p.getY(i);
    // Match the walking slope in each sector. The sculpt starts .3 m below the floor.
    // (and past 17 m they sink into the moss, half a metre a metre: the ground falls away east of him, where a root at
    //  his foot's height stood at a walker's head)
    if (y < 9 && r > 1) {
      const x = ELDER.x + p.getX(i) * ELDER.r, z = ELDER.z + p.getZ(i) * ELDER.r;
      const cap = (ruleLand(x, z) ?? FLOOR) - FLOOR + .55;
      p.setY(i, Math.min(y, cap) - Math.max(0, r * ELDER.r - 17) * .5);
    }
  }
  g.computeVertexNormals();
  return g;
};

/** The land and its big forms into `group`. */
export async function buildLand(group, toon, files, phone = false) {
  const wood = toon({ key: 'forest-wood', vertexColors: true, albedo: WOOD });
  const leafMap = await new THREE.TextureLoader().loadAsync('./forest-leaf.png');
  leafMap.colorSpace = THREE.SRGBColorSpace;
  const crownLook = toon({ key: 'forest-crown', vertexColors: true, albedo: CROWN, map: leafMap, side: THREE.DoubleSide,
    vertexHead: 'attribute float aWind;\n',
    vertex: 'transformed += aWind * vec3(sin(uTime * 1.7 + position.x * 2.3 + position.y), sin(uTime * 2.3 + position.z * 1.9) * .6, cos(uTime * 1.3 + position.z * 2.1)) * .06;\n' });
  crownLook.alphaTest = .5;
  const ember = { value: new THREE.Vector4(EMBER.x, EMBER.z, 0, 0) };
  const lampLook = toon({ key: 'forest-lamp', vertexColors: true, albedo: LAMP,
    head: 'uniform vec4 uSee; uniform vec4 uEmber; varying float vLamp;',
    vertexHead: 'attribute float aLamp;', vertex: 'vLamp = aLamp;',
    uniforms: { uSee: shared.uSee, uEmber: ember } });
  lampLook.userData.sightCut = true;
  const pressed = new Map();
  const geo = (name, keepUv = false) => {
    if (PRESSED.has(name) && !pressed.has(name)) pressed.set(name, pressFoot(files.forest.scene.getObjectByName(name).geometry.clone()));
    const g = (pressed.get(name) ?? files.forest.scene.getObjectByName(name).geometry).clone();
    for (const n of Object.keys(g.attributes)) if (!['position', 'normal', 'color', ...keepUv ? ['uv'] : []].includes(n)) g.deleteAttribute(n);
    // Colours as plain floats (the file may pack them as normalised shorts), so pieces made here merge with them.
    const c = g.attributes.color;
    if (c && !(c.array instanceof Float32Array)) {
      const f = new Float32Array(c.count * c.itemSize);
      for (let i = 0; i < c.count; i++) for (let k = 0; k < c.itemSize; k++) f[i * c.itemSize + k] = c.getComponent(i, k);
      g.setAttribute('color', new THREE.BufferAttribute(f, c.itemSize));
    }
    return g;
  };
  const barkMap = await new THREE.TextureLoader().loadAsync('./forest-wood.webp');
  barkMap.colorSpace = THREE.SRGBColorSpace;
  barkMap.flipY = false;
  barkMap.anisotropy = 4;
  // From outside (uOut) the parts of the wood's bark that only the inside wants (the low gold limbs, aHide 1) drop out
  // of sight; the rest (the Elder) stays. A mesh without aHide reads 0.
  const outside = { value: 0 };
  const bark = toon({ key: 'forest-bark', vertexColors: true, map: barkMap, albedo: BARK, vertexHead: 'attribute float aHide; uniform float uOut;', vertex: 'transformed *= 1. - aHide * uOut;', uniforms: { uOut: outside } });
  // The rims' trunks, roots and gates are SOFT (a room has no fourth wall): what of them stands within 1.4 m of the line
  // from the eye to the hero, or 1.5 m of the eye, is not drawn, with a clean edge of 20 cm. The eye may stand among them.
  const atBank = { value: 0 };
  const softBark = toon({ key: 'forest-soft-bark', vertexColors: true, map: barkMap, albedo: SOFT + BARK, head: 'uniform vec4 uSee; uniform float uBank;', uniforms: { uSee: shared.uSee, uBank: atBank } });
  softBark.userData.sightCut = true;
  const instanced = (g, material, list, name, shadow = true) => {
    if (!list.length) return null;
    const m = new THREE.InstancedMesh(g, material, list.length);
    list.forEach((mat, i) => m.setMatrixAt(i, mat));
    m.computeBoundingSphere();
    m.castShadow = shadow;
    m.receiveShadow = true;
    m.name = name;
    group.add(m);
    return m;
  };
  const ground = new THREE.Mesh(landGeometry(), toon({ key: 'forest-ground', vertexColors: true, albedo: GROUND_LOOK + FOOTPATH }));
  ground.receiveShadow = true;
  ground.name = 'forest-land';
  const decks = new THREE.Mesh(deckGeometry(), wood);
  decks.castShadow = decks.receiveShadow = true;
  decks.name = 'forest-decks';
  cullBankMesh(decks, true);
  const water = new THREE.Mesh(waterGeometry(), toon({ key: 'forest-water', vertexColors: true, albedo: WATER_LOOK }));
  water.receiveShadow = true;
  water.name = 'forest-water';
  group.add(ground, decks, water);
  const at = placements();
  // The real giants whole; behind them flat teal silhouettes without light or shadow; the gold limbs by the bank.
  // A phone draws the whole giants on the light foot (the same giant; its arches lose a little roundness, not their form).
  if (phone) instanced(geo('TrunkMid', true), bark, at.trunks.flat(), 'forest-trunks', false);
  else at.trunks.forEach((list, k) => instanced(geo(`Trunk${k}`, true), bark, list, `forest-trunks-${k}`, false));
  // Their shadows from a plain trunk of a few faces that draws nothing in the picture (the shadow pass alone sees it).
  const shade = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false });
  const casters = instanced(geo('TrunkFar'), shade, at.trunks.flat(), 'forest-trunk-shadows');
  if (casters) casters.receiveShadow = false;
  const silhouette = toon({ key: 'forest-silhouette', vertexColors: true, albedo: 'diffuseColor.rgb = vStone.rgb; ao = 1.;' });
  const far = instanced(geo('TrunkFar'), silhouette, at.far, 'forest-trunks-far', false);
  // Behind the glade's rings a dense dark teal wall of the far wood (no white sky between trunks but at the sea gap):
  // a band round the glade, open to the sea, in the silhouette look.
  const wallGeo = new THREE.CylinderGeometry(GLADE.r + 34, GLADE.r + 34, 130, 56, 1, true, Math.PI * 1.7, Math.PI * 1.6)
    .translate(GLADE.x, FLOOR + 50, GLADE.z);
  {
    const n = wallGeo.attributes.position.count, c = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) c.set([.05, .13, .14], i * 3);
    wallGeo.setAttribute('color', new THREE.BufferAttribute(c, 3));
    wallGeo.deleteAttribute('uv');
  }
  // With the silhouettes along the forest's far edges: walls seen only from inside (from the belfry or a glide they would
  // stand as a stockade), so they show only while the hero is in the forest.
  const edgeGeo = mergeGeometries(at.edge.map(m => geo('TrunkFar').applyMatrix4(m)));
  wallGeo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(wallGeo.attributes.position.count * edgeGeo.attributes.color.itemSize).map((_, i) => [.05, .13, .14, 1][i % edgeGeo.attributes.color.itemSize]), edgeGeo.attributes.color.itemSize));
  const innerLook = toon({ key: 'forest-inner-walls', vertexColors: true, side: THREE.DoubleSide, albedo: 'diffuseColor.rgb = vStone.rgb; ao = 1.;' });
  const wall = new THREE.Mesh(edgeGeo, innerLook);
  wall.name = 'forest-edge-wall';
  wall.visible = false;
  // The glade's wall only while one is in or by the glade (from elsewhere in the wood it would stand across the view).
  const gladeWall = new THREE.Mesh(wallGeo, innerLook);
  gladeWall.name = 'forest-glade-wall';
  gladeWall.visible = false;
  group.add(wall, gladeWall);
  if (far) far.receiveShadow = false;
  // A phone draws the giants by the road on the lightest foot.
  instanced(geo(phone ? 'TrunkLite' : 'TrunkMid', true), bark, at.mid, 'forest-trunks-mid', false);
  // The gold: the low limbs, the crowns over the whole giants and the roof's masses, still, in one draw.
  // The hall's roof is a draw of its own (the hunt's hand tears it open on the way back: forest-hall-roof can go).
  const overHall = m => { const e = m.elements; return e[12] > HALL.x - HALL.r && e[12] < HALL.x + HALL.r && e[14] > HALL.z - HALL.r && e[14] < HALL.z + HALL.r; };
  const crowned = [...at.crowns[0].map(m => [geo('Crown0'), m]), ...at.lumps.map(m => [geo('Lump'), m])];
  const gold = new THREE.Mesh(mergeGeometries([...at.low.map((m, i) => goldCloud(m, i + 1)),
    ...crowned.filter(([, m]) => !overHall(m)).map(([g, m]) => goldReady(g.applyMatrix4(m)))]), crownLook);
  gold.name = 'forest-gold';
  const hallRoof = crowned.filter(([, m]) => overHall(m));
  if (hallRoof.length) {
    const roof = new THREE.Mesh(mergeGeometries(hallRoof.map(([g, m]) => goldReady(g.applyMatrix4(m)))), crownLook);
    roof.name = 'forest-hall-roof';
    group.add(roof);
  }
  group.add(gold);
  instanced(geo('RootWall', true), bark, at.walls, 'forest-roots');
  // A rim trunk's bark grain from its foot up (no sculpted foot under it to blend into: its v past the blend).
  const rimTrunk = k => { const g = geo(`TrunkRim${k}${phone ? 'Low' : ''}`, true), uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setY(i, uv.getY(i) + 2.6); return g; };
  // The rooms' first row and their gates in one still draw (their places never change).
  const closed = new THREE.Mesh(mergeGeometries([...at.rims.flatMap((list, k) => list.map(m => rimTrunk(k).applyMatrix4(m))),
    ...at.arches.road.map(m => geo('ArchRoad', true).applyMatrix4(m)), ...at.arches.above.map(m => geo('ArchAbove', true).applyMatrix4(m)),
    ...at.arches.secret.map(m => geo('ArchSecret', true).applyMatrix4(m)),
    // (a phone draws the rims' trunks in 6 sides and no roots between them: the rims were its dearest draw)
    ...(phone ? [] : at.rimRoots.map(m => geo('RootWall', true).applyMatrix4(m)))]), softBark);
  closed.castShadow = closed.receiveShadow = true;
  closed.name = 'forest-rims';
  group.add(closed);
  // The small things of the floor in one draw (still: their places never change): reeds, leaves, vines, stones.
  const baked = (name, list) => list.map(mat => geo(name).applyMatrix4(mat));
  const smallParts = [...baked('Reed', at.reeds), ...baked('Leaves', at.leaves), ...baked('Vine', at.vines), ...baked('Stone', at.stones), ...baked('Tuft', at.tufts)];
  smallParts.push(fallenLeaves(smallParts[0].attributes.color.itemSize));
  const banks = [];
  for (const i of BANKED) {
    const name = giantMeshOf(i, phone), [x, z, r] = GIANTS[i];
    if (name) banks.push(mossBank(x, z, r, giantLook(x, z).yaw, footOutline(geo(name)), smallParts[0].attributes.color.itemSize));
  }
  const small = new THREE.Mesh(mergeGeometries(smallParts), wood);
  small.receiveShadow = true;
  small.name = 'forest-small';
  group.add(small);
  // The Elder's sculpt spreads to 28 m. Beyond the rules' steep slope only low ridges remain.
  // The great things, one each: the root mass, the Elder with its shelves and crown, the burning tree.
  // The Elder, and the gold limbs' wood in the same bark as the trunks they leave (one draw).
  const hide = (g, k) => { g.setAttribute('aHide', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count).fill(k), 1)); return g; };
  const elder = new THREE.Mesh(mergeGeometries([hide(elderFoot(geo('Elder', true)).applyMatrix4(m4(ELDER.x, (land(ELDER.x + ELDER.r + 2, ELDER.z) ?? FLOOR) - .3, ELDER.z, ELDER.r, 1, ELDER.r)), 0),
    ...at.low.map(m => hide(geo('LowCrown', true).applyMatrix4(m), 1))]), bark);
  elder.castShadow = elder.receiveShadow = true;
  elder.name = 'forest-elder';
  group.add(elder);
  // The Elder's crown, the tree everyone looks at for half the game (the driver's map.png): six round gold clouds as
  // the wood's own heads (one instanced draw with them, forest-out-crowns), some four times as wide as his trunk, as
  // high as the bare trunk under it, two sizes, the side ones hanging lower over the trunk; all above his shelves.
  const crownHeads = [[0, 84, 0, 23], ...[0, 1, 2, 3, 4].map(k => { const a = k / 5 * 2 * Math.PI + .4, d = 27 + hash(k, 3) * 5; return [Math.cos(a) * d, 69 + hash(3, k) * 5, Math.sin(a) * d, 15 + hash(k, 7) * 3]; })]
    .map(([x, y, z, r], k) => [m4(ELDER.x + x, y, ELDER.z + z, r * 1.15, r * .72, r * 1.1, hash(k, 11) * 6.28), mix3([.80, .57, .14], [.92, .68, .18], hash(k, 13))]);
  const ones = [
    ...FIXED.filter(p => p.id >= 2930 && p.id <= 2932).map(p => [geo('ElderShelf'), m4((p.x0 + p.x1) / 2, p.top - .35, (p.z0 + p.z1) / 2, 1.1, 1, 1.1)])
  ].map(([g, mat]) => g.applyMatrix4(mat));
  banks.push(mossBank(ELDER.x, ELDER.z, ELDER.r, 0, null, ones[0].attributes.color.itemSize));
  // Give the banks the same pale edge as the sculpted bark in the ash.
  const bankWood = toon({ key: 'forest-bank', vertexColors: true, albedo: WOOD + `
    float key = smoothstep(-.25, .85, dot(n, normalize(vec3(.35, .8, .5))));
    glow += (diffuseColor.rgb * .6 + .05) * (vec3(.55, .66, .78) * pow(1. - max(dot(n, v), 0.), 2.5) * .5 + vec3(.5, .55, .6) * key * .25) * (1. - warm);` });
  const great = new THREE.Mesh(mergeGeometries([...ones, ...banks]), bankWood);
  great.castShadow = great.receiveShadow = true;
  great.name = 'forest-great';
  cullBankMesh(great);
  group.add(great);
  // The great tree by the bank (06's hero object): the sculpt itself; its lamps glow with the others below.
  const [gx, gz] = GREAT >= 0 ? GIANTS[GREAT] : [-132, -214];
  const greatAt = m4(gx, (land(gx, gz) ?? FLOOR) - .4, gz, GREAT_SCALE, GREAT_SCALE, GREAT_SCALE, 0);
  // The walkable spiral replaces the sculpt's south buttress. Tuck the buttress into
  // the trunk so that the first blue lamps stand on the path, not inside the wood.
  const tree = geo('GreatTree', true).applyMatrix4(greatAt), points = tree.attributes.position;
  for (let i = 0; i < points.count; i++) {
    const dx = points.getX(i) - gx, dz = points.getZ(i) - gz, r = Math.hypot(dx, dz);
    if (dz <= 0 || r <= RAMP.core) continue;
    const a = Math.atan2(dz, dx);
    const fold = (1 - smoothstepJs(FLOOR + 7, FLOOR + 12, points.getY(i))) * smoothstepJs(.86, 1.27, a) * (1 - smoothstepJs(1.92, 2.35, a));
    const k = 1 - fold * (1 - RAMP.core / r);
    points.setX(i, gx + k * dx);
    points.setZ(i, gz + k * dz);
  }
  tree.computeVertexNormals();
  const greatTree = new THREE.Mesh(tree, bark);
  greatTree.castShadow = greatTree.receiveShadow = true;
  greatTree.name = 'forest-great-tree';
  cullBankMesh(greatTree, true);
  group.add(greatTree);
  const rampGeo = rampGeometry();
  if (rampGeo) {
    const ramp = new THREE.Mesh(rampGeo, bark);
    ramp.castShadow = ramp.receiveShadow = true;
    ramp.name = 'forest-ramp-root';
    group.add(ramp);
  }
  // What glows, in one draw of the lamp look: the road's lamp mushrooms, the great tree's lamps, the burning tree's seams.
  const lamps = baked('Lamp', at.lamps);
  const glowing = new THREE.Mesh(mergeGeometries([...lamps, ...at.coldLamps.map(m => cold(geo('Lamp')).applyMatrix4(m)), geo('GreatLamps').applyMatrix4(greatAt),
    geo('EmberTrunk').applyMatrix4(m4(EMBER.x, FLOOR - .2, EMBER.z, 1, 1, 1))]), lampLook);
  const lampMask = new Uint8Array(glowing.geometry.attributes.position.count);
  lampMask.fill(1, 0, lamps.reduce((count, lamp) => count + lamp.attributes.position.count, 0));
  glowing.geometry.setAttribute('aLamp', new THREE.BufferAttribute(lampMask, 1));
  glowing.castShadow = glowing.receiveShadow = true;
  glowing.name = 'forest-glowing';
  group.add(glowing);
  group.add(makeShafts());
  // The eye's grid from what is drawn solid and hard: trunks, feet, roots, the ramp, decks, crowns and roof masses (not
  // the rims' soft trunks, roots and gates, which open round the eye; not the
  // leaf cards or the glade's far wall; the floor's leaves and stones are in: the eye keeps in front of them).
  grid = makeEyeGrid({ x0: BOUNDS.x0, x1: BOUNDS.x1, y0: 0, y1: 84, z0: BOUNDS.z0, z1: -158 }, .5);
  // Only this sculpt can switch to soft bark. Keep the spiral and the other trunks
  // in the permanent grid, even in cells touched by both meshes.
  tree.computeBoundingBox();
  const { min, max } = tree.boundingBox;
  treeGrid = makeEyeGrid({ x0: Math.floor(min.x), x1: Math.ceil(max.x), y0: Math.floor(min.y), y1: Math.ceil(max.y), z0: Math.floor(min.z), z1: Math.ceil(max.z) });
  treeGrid.add(greatTree);
  for (const o of group.children) {
    if (o === greatTree) continue;
    if (!o.isMesh || !o.visible && o.name !== 'forest-edge-wall') continue;
    if (['forest-land', 'forest-water', 'forest-glowing', 'forest-shafts', 'forest-trunk-shadows', 'forest-glade-wall', 'forest-rims'].includes(o.name)) continue;
    const wind = o.geometry.attributes.aWind, colour = o.geometry.attributes.color;
    // Thin things are soft to the eye as the rims are: leaf cards (aWind) and the bridges' hand ropes (their rope tone).
    grid.add(o, wind ? i => wind.getX(i) > .5 : o.name === 'forest-decks' ? i => colour.getX(i) > .45 && colour.getY(i) > .36 : undefined);
  }
  const outTrunks = null;
  // The outside's crowns: one instanced draw of a faceted head, each its own colour.
  // (a phone's heads have 20 faces, not 80: from the meadow they are far, and the meadow's walk is the phone's dearest)
  const heads = outsideCrowns(), headGeo = new THREE.IcosahedronGeometry(1, phone ? 0 : 1);  // already non-indexed (a polyhedron)
  headGeo.computeVertexNormals();
  // Inside the wood the Elder's crown clouds are one instanced draw; from outside they and all the wood's heads are baked
  // into the sheet's draw (aDown -2), so the meadow draws the whole wood once.
  // His crown: six round clouds, darker under, lit gold over (as the first crown in the wood's look), one still draw
  // inside; from outside the same clouds are in the sheet's draw.
  const crownCloud = ([m], k) => {
    const g = new THREE.IcosahedronGeometry(1, 2), pos = g.attributes.position, c = new Float32Array(pos.count * 3);
    for (let i = 0; i < pos.count; i++) {
      const up = Math.min(1, Math.max(0, pos.getY(i) * .5 + .5)), tone = .82 + hash(pos.getX(i) * 3 + k, pos.getZ(i) * 3) * .3;
      c.set(mix3([.30, .17, .05], [.86, .62, .16], up).map(v => v * tone), i * 3);
    }
    g.setAttribute('color', new THREE.BufferAttribute(c, 3));
    g.deleteAttribute('uv');
    g.applyMatrix4(m);
    g.computeVertexNormals();
    return g;
  };
  const outCrowns = new THREE.Mesh(mergeGeometries(crownHeads.map(crownCloud)), wood);
  outCrowns.name = 'forest-out-crowns';
  const headsOut = [...heads.map(([m, c]) => {
    const g = headGeo.clone().applyMatrix4(m), n = g.attributes.position.count;
    const rgb = new Float32Array(n * 3);
    for (let q = 0; q < n; q++) rgb.set(c, q * 3);
    g.setAttribute('color', new THREE.BufferAttribute(rgb, 3));
    g.setAttribute('aDown', new THREE.Float32BufferAttribute(new Float32Array(n).fill(-2), 1));
    g.deleteAttribute('uv');
    g.computeVertexNormals();
    return g;
  }), ...crownHeads.map((h, k) => { const g = crownCloud(h, k); g.setAttribute('aDown', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count).fill(-3), 1)); g.computeVertexNormals(); return g; })];
  // (no shadow: from outside the wood is far from the sun's box round the hero; one draw less in the meadow)
  outCrowns.castShadow = false;
  group.add(outCrowns);
  if (outTrunks) outTrunks.visible = false;
  // The way in's two gate trunks are baked into the sheet (dark as it is): one draw less from the meadow.
  const gateTrunks = at.outRow.map(m => { const g = geo('TrunkFar'); g.deleteAttribute('normal'); const n = g.attributes.position.count;
    g.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(n * 3).fill(.03), 3)); g.setAttribute('aDown', new THREE.Float32BufferAttribute(new Float32Array(n).fill(.8), 1));
    const t = (g.index ? g.toNonIndexed() : g).applyMatrix4(m); t.computeVertexNormals(); return t; });
  // From outside the Elder's trunk is part of the sheet's draw too (its own colours; aDown -1 tells the look it is bark).
  const elderOut = (() => {
    const g = elderFoot(geo('Elder')).applyMatrix4(m4(ELDER.x, (land(ELDER.x + ELDER.r + 2, ELDER.z) ?? FLOOR) - .3, ELDER.z, ELDER.r, 1, ELDER.r));
    const t = g.index ? g.toNonIndexed() : g, c = t.attributes.color, n = t.attributes.position.count, rgb = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) rgb.set([c.getX(i), c.getY(i), c.getZ(i)], i * 3);
    t.setAttribute('color', new THREE.Float32BufferAttribute(rgb, 3));
    t.setAttribute('aDown', new THREE.Float32BufferAttribute(new Float32Array(n).fill(-1), 1));
    t.computeVertexNormals();
    return t;
  })();
  const hill = new THREE.Mesh(mergeGeometries([hillGeometry(), ...gateTrunks, elderOut, ...headsOut]), toon({ key: 'forest-hill', vertexColors: true, albedo: HILL + '\nif (vDown >= 0. && (n.y > .60 || abs(vAt.x + 72.) < .002)) {\n' + FOOTPATH + '\n}', head: 'varying float vDown;', vertexHead: 'attribute float aDown;', vertex: 'vDown = aDown;' }));
  hill.name = 'forest-hill';
  stripDraw(hill);
  hillGrid = makeEyeGrid(grid.box, grid.cell);
  hillGrid.add(hill);
  hill.visible = false;
  group.add(hill);
  // What only the inside shows: everything of the wood but the outside's own sheet (with the Elder's trunk, the heads and
  // his crown). The crown's instanced draw is inside-only too.
  // (from outside the land and its water lie wholly under the closed sheet: not drawn, 32k triangles and two draws less
  // in the meadow, the phone's dearest place)
  const keep = new Set(['forest-hill', 'forest-out-trunks']);
  const insideOnly = group.children.filter(o => !keep.has(o.name));
  let wasOut = null;
  return {
    *prepare() {
      yield* prepareStrips(ground, 'z');
      yield* prepareStrips(gold, 'z');
      // A whole strip of reeds spans the wood diagonally in a turn by the bank.
      yield* prepareStrips(small, 'z', 8);
      // Keep the trunks around other rooms out of a narrow view along the rim.
      yield* prepareStrips(closed, 'x', 8);
    },
    /** Whether the eye's hero is outside the wood (its hill drawn), after the last update. */
    get out() { return wasOut === true; },
    update(run) {
      // From outside the forest's box or over its roof, the wood is its hill; inside, its trunks and roof.
      const out = forestSight(run) !== 'inside';
      if (out !== wasOut) {
        wasOut = out;
        hill.visible = out;
        if (outTrunks) outTrunks.visible = out;
        outside.value = out ? 1 : 0;
        for (const o of insideOnly) o.visible = !out;
      }
      if (out) return;
      // The cap can intersect his body even from the side. From the bow through
      // the handoff, clear just the foreground lamp and leave the hollow whole.
      ember.value.z = run.part === 'forest' && run.story?.flame !== 'scene' ? EMBER.ring : 0;
      ember.value.w = run.part === 'forest' && run.story?.flame === 'scene' && run.story.flameTick >= SCENE.bow * 60 ? EMBER.ring : 0;
      // At the brook the sculpted foot can hang between his head and the eye even when the
      // line to his chest is clear. Keep the collision grid, but open the same sight line as the rim.
      const open = underRoot(run.hero);
      // Beyond the room the Elder's shoulder can slide him through a rim
      // trunk. As on the west bank, keep the cut open past his boots there.
      atBank.value = open ? THREE.MathUtils.clamp(RAMP.x - RAMP.r1 - run.hero.x, 0, 1) : elderRimCut(run.hero);
      greatTree.material = open ? softBark : bark;
      // Under the roof the far giants are teal silhouettes.
      const inside = run.part === 'forest';
      wall.visible = inside;
      gladeWall.visible = inside && Math.hypot(run.hero.x - GLADE.x, run.hero.z - GLADE.z) < GLADE.r + 8;
      if (far) far.material = inside ? silhouette : bark;
    }
  };
}
