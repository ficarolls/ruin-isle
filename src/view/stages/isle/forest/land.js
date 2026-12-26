// The forest's land as drawn (isle-wood): read from the rules, drawn from public/forest.glb (tools/forest.py, our own
// Blender script, its giants on one sculpted foot of arched roots) with instanced meshes: the giants, their crowns
// closing a roof with holes for the light, the walls of root, the root mass behind the burning tree, the Elder with its
// shelves and golden crown; the land in tones by place (a trodden path, moss, gold dry fields, banks), the brook and its
// pool as moving water with reeds where it is shallow; lamp mushrooms in pairs at every bend of the road, bigger toward
// its goal. Before its fire the stage's ash pales it all; its fire's wave brings the colours.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { BOUNDS, BROOK, ELDER, EMBER, FIXED, FLOOR, GIANTS, GLADE, POOL, ROOTS as ROOTWORK, ROOT_MASS, SPIT, WATER, brookX, land }
  from '../../../../levels/isle/forest/land.js';
import { FIELDS, ROAD } from '../../../../levels/isle/forest/toys.js';
import { makeShafts } from './light.js';

const STEP = 2;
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
const inField = (x, z) => FIELDS.some(f => x >= f.x0 && x <= f.x1 && z >= f.z0 && z <= f.z1);
const mix3 = (a, b, k) => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
// Linear tones: moss floor, glade grass, trodden earth, dry gold, wet bank, the brook's stony bed.
const GROUND = { moss: [.17, .30, .07], mossDeep: [.10, .20, .06], glade: [.26, .42, .09], path: [.44, .29, .14], gold: [.82, .56, .16],
  bank: [.18, .19, .11], bed: [.20, .19, .15] };

function landColour(x, z) {
  let c = mix3(GROUND.moss, GROUND.mossDeep, hash(Math.floor(x / 6), Math.floor(z / 6)) * .7);
  if (Math.hypot(x - GLADE.x, z - GLADE.z) < GLADE.r) c = mix3(c, GROUND.glade, .8);
  if (inField(x, z)) c = GROUND.gold;
  const b = Math.abs(x - brookX(z));
  if (z > BROOK.z0 - 4 && z < BROOK.z1 + 4 && b < BROOK.half + BROOK.bank) c = mix3(GROUND.bed, GROUND.bank, Math.min(1, b / (BROOK.half + BROOK.bank)));
  const r = toRoad(x, z);
  if (r < 2.4) c = mix3(GROUND.path, c, Math.max(0, (r - 1.2) / 1.2));
  return c;
}

/** The forest's land: a grid over its box, each corner coloured by its place; cells over the sea left out. */
function landGeometry() {
  const nx = Math.round((BOUNDS.x1 - BOUNDS.x0) / STEP), nz = Math.round((-160 - BOUNDS.z0) / STEP), row = nx + 1;
  const pos = [], col = [], index = [], ys = [];
  for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) {
    const x = BOUNDS.x0 + i * STEP, z = BOUNDS.z0 + j * STEP, y = land(x, z);
    ys.push(y);
    pos.push(x, y ?? -7, z);
    col.push(...(y === null ? GROUND.bed : landColour(x, z)));
  }
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    const a = j * row + i;
    if ([a, a + 1, a + row, a + row + 1].some(q => ys[q] === null)) continue;
    index.push(a, a + row, a + 1, a + 1, a + row, a + row + 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}

/** The decks of the way above and the Elder's crown floor: planks of the same wood. */
function deckGeometry() {
  return mergeGeometries(FIXED.map(p => {
    const w = p.x1 - p.x0, d = p.z1 - p.z0, h = Math.max(.3, p.top - (p.low ?? p.top - .6));
    const g = new THREE.BoxGeometry(w, h, d).translate((p.x0 + p.x1) / 2, p.top - h / 2, (p.z0 + p.z1) / 2).toNonIndexed();
    const n = g.attributes.position.count, c = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) c.set([.18, .10, .05], i * 3);
    g.setAttribute('color', new THREE.BufferAttribute(c, 3));
    g.deleteAttribute('uv');
    return g;
  }));
}

function waterGeometry() {
  return mergeGeometries(WATER.map(w => {
    const g = new THREE.PlaneGeometry(w.x1 - w.x0, w.z1 - w.z0).rotateX(-Math.PI / 2).translate((w.x0 + w.x1) / 2, w.y + .02, (w.z0 + w.z1) / 2).toNonIndexed();
    g.deleteAttribute('uv');
    return g;
  }));
}

// ---------------------------------------------------------------- where the big forms stand (from the rules)

const m4 = (x, y, z, sx, sy, sz, yaw = 0) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z),
  new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw), new THREE.Vector3(sx, sy, sz));

function placements() {
  const trunks = [[], [], []], crowns = [[], [], []], lumps = [], walls = [], lamps = [], reeds = [], leaves = [], vines = [];
  GIANTS.forEach(([x, z, r], i) => {
    const y = (land(x, z) ?? FLOOR) - .3, k = i % 3, tall = knee(x, z) ? .09 : .95 + hash(x, z) * .2;
    trunks[k].push(m4(x, y, z, r, tall, r, hash(z, x) * 6.28));
    if (!open(x, z) && !knee(x, z)) crowns[(i + 1) % 3].push(m4(x, y + 40 * tall + 3, z, .9 + r * .25, .9 + r * .2, .9 + r * .25, hash(x, z) * 6.28));
  });
  for (let z = BOUNDS.z0 + 4; z < -164; z += 11) for (let x = BOUNDS.x0 + 4; x < BOUNDS.x1; x += 11) {
    const jx = x + (hash(x, z) - .5) * 7, jz = z + (hash(z, x) - .5) * 7, y = land(jx, jz);
    if (y === null || open(jx, jz) || hash(jx * .3, jz * .7) < .1) continue;
    lumps.push(m4(jx, Math.max(y, FLOOR) + 40 + hash(jx, jz * 2) * 5, jz, 1, 1, 1, hash(jz, jx) * 6.28));
  }
  for (const w of ROOTWORK.walls) {
    const h = w.high - w.low;
    walls.push(m4(w.x, w.low + .4 * h / 1.4, w.z, w.hx, h / 1.4, w.hz * 1.6, w.turn));
  }
  // Arches of root over the ways (picture only: walked under): a wall-root stood up into a bow between two giants;
  // vines hang from them, short enough to pass under.
  for (const { a, b } of ROOTWORK.arches) {
    const [ax, az] = GIANTS[a], [bx, bz] = GIANTS[b], mx = (ax + bx) / 2, mz = (az + bz) / 2, d = Math.hypot(bx - ax, bz - az);
    const ground = land(mx, mz) ?? FLOOR;
    walls.push(m4(mx, ground + 4.5, mz, d / 2, 5, 1.2, Math.atan2(-(bz - az), bx - ax)));
    for (let k = -2; k <= 2; k++) {
      const t = k / 5, vx = mx + (bx - ax) * t, vz = mz + (bz - az) * t, top = ground + 4.5 + 5 * Math.cos(t * Math.PI) - .6;
      vines.push(m4(vx, top, vz, 1, Math.min(.75, (top - ground - 2.6) / 6) * (.7 + hash(vx, vz) * .3), 1, hash(vz, vx) * 6.28));
    }
  }
  // Vines down the giants beside the road, on the side that faces it.
  GIANTS.forEach(([x, z, r]) => {
    const near = toRoad(x, z);
    if (near > r + 7 || knee(x, z)) return;
    const ground = land(x, z) ?? FLOOR;
    for (let k = 0; k < 2; k++) {
      const a = hash(x + k, z) * 6.28, vx = x + Math.cos(a) * r * 1.02, vz = z + Math.sin(a) * r * 1.02;
      vines.push(m4(vx, ground + 9 + hash(z, x + k) * 5, vz, 1.2, 1 + hash(vx, vz) * .5, 1.2, a));
    }
  });
  // Lamp mushrooms in pairs at every bend of the road, bigger toward its goal (the glade).
  ROAD.lines.forEach((line, n) => line.forEach(([x, z], i) => {
    if (i === 0) return;
    const [px, pz] = line[i - 1], dx = x - px, dz = z - pz, d = Math.hypot(dx, dz) || 1, size = .9 + (n * line.length + i) * .05;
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
      if (k < .3) continue;
      const lx = px + dx / d * t - dz / d * off * side, lz = pz + dz / d * t + dx / d * off * side, ly = land(lx, lz);
      if (ly === null || toRoad(lx, lz) < 2.4 || Math.abs(lx - brookX(lz)) < BROOK.half + 1 && lz > BROOK.z0 && lz < BROOK.z1) continue;
      const size = .8 + hash(lz, lx) * .7;
      leaves.push(m4(lx, ly - .05, lz, size, size, size, hash(lx, lz) * 6.28));
    }
  }));
  return { trunks, crowns, lumps, walls, lamps, reeds, leaves, vines };
}

// ---------------------------------------------------------------- the eye against what is drawn

/** The drawn land: the grid's triangle the point lies in (2 m, split as the mesh is); null over the sea. */
function drawnLand(x, z) {
  const u = (x - BOUNDS.x0) / STEP, v = (z - BOUNDS.z0) / STEP, i = Math.floor(u), j = Math.floor(v), fu = u - i, fv = v - j;
  const at = (a, b) => land(BOUNDS.x0 + a * STEP, BOUNDS.z0 + b * STEP);
  const h00 = at(i, j), h10 = at(i + 1, j), h01 = at(i, j + 1), h11 = at(i + 1, j + 1);
  if ([h00, h10, h01, h11].includes(null)) return null;
  return fu + fv <= 1 ? h00 + (h10 - h00) * fu + (h01 - h00) * fv : h11 + (h01 - h11) * (1 - fu) + (h10 - h11) * (1 - fv);
}
/** A drawn giant's radius at a height over its foot (tools/forest.py trunk: 1 at the foot to .68 at 40 m; its
 *  buttresses widen it toward the ground up to about 2.9 at the moss). */
const trunkRadius = h => h < 0 || h > 44 ? 0 : (1 - .32 * Math.min(1, h / 40) ** .7) + Math.max(0, 1.2 * (1 - h / 5)) ** 1.3;
const EYE_TRUNKS = [...GIANTS.map(([x, z, r]) => ({ x, z, r, y: (land(x, z) ?? FLOOR) - .3, tall: knee(x, z) ? .09 : 1.15 })),
  { x: ROOT_MASS.x, z: ROOT_MASS.z, r: ROOT_MASS.r, y: (land(ROOT_MASS.x, ROOT_MASS.z) ?? FLOOR) - .3, tall: 1.2 },
  { x: ELDER.x, z: ELDER.z, r: ELDER.r, y: (land(ELDER.x + ELDER.r + 2, ELDER.z) ?? FLOOR) - .3, tall: 1.5 }];
const inBox = (x, z) => x >= BOUNDS.x0 && x <= BOUNDS.x1 && z >= BOUNDS.z0 && z <= -160;
export const eyeInTrunk = (x, y, z) => EYE_TRUNKS.some(t => {
  const h = (y - t.y) / t.tall, r = t.r * trunkRadius(h) + .3;
  return h >= 0 && (x - t.x) ** 2 + (z - t.z) ** 2 < r * r;
}) || inBox(x, z) && y < (drawnLand(x, z) ?? -Infinity) + .4;

// ---------------------------------------------------------------- materials

// Wood and moss (06): the grain's noise, warm light from the holes above on what faces up, and a warm edge where the
// form turns away from the eye; in the ash these fall away and the silver stays.
const WOOD = `diffuseColor.rgb = vStone.rgb * (.86 + .28 * vnoise(vAt.xz * .35 + vAt.y * .25));
float warm = 1. - clamp(uAsh.x, 0., 1.);
glow += diffuseColor.rgb * vec3(.95, .58, .26) * (pow(max(dot(n, vec3(-.33, .9, -.26)), 0.), 1.6) * .45 + pow(1. - max(dot(n, v), 0.), 3.) * .35) * warm;`;
// Crowns glow from within (06): gold cushions lit through, a little more where they face the sky, the dark undersides
// teal.
const CROWN = `diffuseColor.rgb = vStone.rgb;
glow += vStone.rgb * vec3(.42, .32, .10) * (.55 + .45 * vnoise(vAt.xz * .12 + vAt.y * .1)) * smoothstep(-.4, .7, n.y);`;
const LAMP = `diffuseColor.rgb = vStone.rgb;
float lamp = step(.85, vStone.r) * step(vStone.b, .3);
glow += lamp * vec3(1.6, .75, .2) * (.8 + .2 * sin(uTime * 1.7 + vAt.x));`;
// Clear turquoise water (06): deep teal in the middle, bright shallows at its rims, gold glints that run with it.
const WATER_LOOK = `
float flow = vnoise(vec2(vAt.x * .7, vAt.z * .22 + uTime * .5)) * .6 + vnoise(vec2(vAt.x * 2.1 - uTime * .2, vAt.z * .9 + uTime * 1.1)) * .4;
float side = abs(vAt.x - (-143. + 2.5 * sin((vAt.z + 200.) * .06)));
float rim = smoothstep(1.4, 3.1, side);
diffuseColor.rgb = mix(mix(vec3(.010, .13, .15), vec3(.035, .30, .30), flow), vec3(.10, .52, .46), rim);
glow += vec3(.05, .20, .18) * rim + vec3(.55, .48, .28) * smoothstep(.80, .97, flow) * (.4 + .6 * rim);`;

/** The land and its big forms into `group`. */
export function buildLand(group, toon, files) {
  const wood = toon({ key: 'forest-wood', vertexColors: true, albedo: WOOD });
  const crownLook = toon({ key: 'forest-crown', vertexColors: true, albedo: CROWN });
  const lampLook = toon({ key: 'forest-lamp', vertexColors: true, albedo: LAMP });
  const geo = name => {
    const g = files.forest.scene.getObjectByName(name).geometry.clone();
    for (const n of Object.keys(g.attributes)) if (!['position', 'normal', 'color'].includes(n)) g.deleteAttribute(n);
    return g;
  };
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
  const ground = new THREE.Mesh(landGeometry(), wood);
  ground.receiveShadow = true;
  ground.name = 'forest-land';
  const decks = new THREE.Mesh(deckGeometry(), wood);
  decks.castShadow = decks.receiveShadow = true;
  decks.name = 'forest-decks';
  const water = new THREE.Mesh(waterGeometry(), toon({ key: 'forest-water', albedo: WATER_LOOK }));
  water.receiveShadow = true;
  water.name = 'forest-water';
  group.add(ground, decks, water);
  const at = placements();
  at.trunks.forEach((list, k) => instanced(geo(`Trunk${k}`), wood, list, `forest-trunks-${k}`));
  at.crowns.forEach((list, k) => instanced(geo(`Crown${k}`), crownLook, list, `forest-crowns-${k}`));
  instanced(geo('Lump'), crownLook, at.lumps, 'forest-roof', false);
  instanced(geo('RootWall'), wood, at.walls, 'forest-roots');
  instanced(geo('Lamp'), lampLook, at.lamps, 'forest-lamps', false);
  instanced(geo('Reed'), wood, at.reeds, 'forest-reeds', false);
  instanced(geo('Leaves'), wood, at.leaves, 'forest-leaves', false);
  instanced(geo('Vine'), wood, at.vines, 'forest-vines', false);
  // The great things, one each: the root mass, the Elder with its shelves and crown, the burning tree.
  const ones = [
    [geo('RootMass'), m4(ROOT_MASS.x, (land(ROOT_MASS.x, ROOT_MASS.z) ?? FLOOR) - .3, ROOT_MASS.z, ROOT_MASS.r, 1, ROOT_MASS.r)],
    [geo('Elder'), m4(ELDER.x, (land(ELDER.x + ELDER.r + 2, ELDER.z) ?? FLOOR) - .3, ELDER.z, ELDER.r, 1, ELDER.r)],
    [geo('ElderCrown'), m4(ELDER.x, 74, ELDER.z, 1, 1, 1)],
    [geo('EmberTrunk'), m4(EMBER.x, FLOOR - .2, EMBER.z, 1, 1, 1)],
    ...FIXED.filter(p => p.id >= 2930 && p.id <= 2932).map(p => [geo('ElderShelf'), m4((p.x0 + p.x1) / 2, p.top - .35, (p.z0 + p.z1) / 2, 1.1, 1, 1.1)])
  ].map(([g, mat]) => g.applyMatrix4(mat));
  const great = new THREE.Mesh(mergeGeometries(ones), wood);
  great.castShadow = great.receiveShadow = true;
  great.name = 'forest-great';
  group.add(great);
  group.add(makeShafts());
}
