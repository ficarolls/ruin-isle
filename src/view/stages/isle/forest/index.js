// The forest's picture, step C (big forms): read from the rules, drawn from public/forest.glb (tools/forest.py, our own
// Blender script) with instanced meshes: the giants on their root buttresses, their crowns closing a roof with holes
// for the light, the walls of root, the root mass behind the burning tree, the Elder with its shelves and golden crown;
// the land in tones by place (a trodden path, moss, gold dry fields, banks), the brook and its pool as moving water with
// reeds where it is shallow; lamp mushrooms in pairs at every bend of the road, bigger toward its goal; Old Antler from
// public/antler.glb posed by the rules' clip and root; Pip at his stump. Before its fire the stage's ash pales it all;
// its fire's wave brings the colours. Under the roof the hour is bent (`bend`): amber light, dark teal shade.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';
import { BOUNDS, BROOK, ELDER, EMBER, FIXED, FLOOR, GIANTS, GLADE, PIP, POOL, ROOTS as ROOTWORK, ROOT_MASS, SPIT, WATER, brookX, land }
  from '../../../../levels/isle/forest/land.js';
import { FIELDS, ROAD, RIDDLE } from '../../../../levels/isle/forest/toys.js';
import { ROOTS, TORCHES, points } from '../../../../levels/isle/forest/antler.js';
import { sample } from '../../../../levels/isle/forest/antlerPath.js';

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
  const trunks = [[], [], []], crowns = [[], [], []], lumps = [], walls = [], lamps = [], reeds = [];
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
  // Arches of root over the ways (picture only: walked under): a wall-root stood up into a bow between two giants.
  for (const { a, b } of ROOTWORK.arches) {
    const [ax, az] = GIANTS[a], [bx, bz] = GIANTS[b], mx = (ax + bx) / 2, mz = (az + bz) / 2, d = Math.hypot(bx - ax, bz - az);
    walls.push(m4(mx, (land(mx, mz) ?? FLOOR) + 4.5, mz, d / 2, 5, 1.2, Math.atan2(-(bz - az), bx - ax)));
  }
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
  return { trunks, crowns, lumps, walls, lamps, reeds };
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
const eyeInTrunk = (x, y, z) => EYE_TRUNKS.some(t => {
  const h = (y - t.y) / t.tall, r = t.r * trunkRadius(h) + .3;
  return h >= 0 && (x - t.x) ** 2 + (z - t.z) ** 2 < r * r;
}) || inBox(x, z) && y < (drawnLand(x, z) ?? -Infinity) + .4;

// ---------------------------------------------------------------- materials

const WOOD = 'diffuseColor.rgb = vStone.rgb * (.86 + .28 * vnoise(vAt.xz * .35 + vAt.y * .25));';
const LAMP = `diffuseColor.rgb = vStone.rgb;
float lamp = step(.85, vStone.r) * step(vStone.b, .3);
glow += lamp * vec3(1.6, .75, .2) * (.8 + .2 * sin(uTime * 1.7 + vAt.x));`;
const WATER_LOOK = `
float flow = vnoise(vec2(vAt.x * .7, vAt.z * .22 + uTime * .5)) * .6 + vnoise(vec2(vAt.x * 2.1 - uTime * .2, vAt.z * .9 + uTime * 1.1)) * .4;
diffuseColor.rgb = mix(vec3(.004, .035, .045), vec3(.03, .17, .18), flow);
glow += vec3(.10, .22, .20) * smoothstep(.78, .95, flow);`;
const ANTLER_PROPS = {
  head: 'varying float vSick; varying float vEyes; varying float vPiece; uniform float uSick; uniform vec3 uBurnt;\n',
  vertexHead: 'attribute float _sick; attribute float _eyes; attribute float _piece;\n',
  vertex: 'vSick = _sick; vEyes = _eyes; vPiece = _piece;\n',
  albedo: `
float pk = floor(vPiece + .5);
if (pk > .5 && pk < 3.5 && uBurnt[int(pk) - 1] > .5) discard;
if (pk < -.5 && pk > -3.5 && uBurnt[int(-pk) - 1] < .5) discard;
diffuseColor.rgb = vStone.rgb; ao = 1.;
glow += smoothstep(.7, 1., vSick) * vec3(.8, .35, 1.6) * .5 * uSick;
glow += vEyes * vec3(1.9, 1.3, .4) * (1. - uSick);`
};

// ---------------------------------------------------------------- the view

export const forestView = {
  name: 'forest',
  // The forest's foes, the most that stand at once (one group awake at a time; soldiers from two fires).
  foes: { thornling: 4, pretender: 2, soldier: 2 },
  files: ['husk', 'forest', 'antler', 'thornling', 'mimic', 'pip'],
  eyeBlock: eyeInTrunk,
  // Its fire on Old Antler's back in his glade: the colour wave runs from there over the whole forest.
  fire: { x: GLADE.x, y: FLOOR + 4, z: GLADE.z, reach: 170, box: { x0: BOUNDS.x0, z0: BOUNDS.z0, x1: BOUNDS.x1, z1: -158 } },
  /** Under the roof the hour is bent: the sky's light comes down teal and dim, the sun through the holes amber. */
  bend(run, hour) {
    if (run.part !== 'forest' || !hour) return null;
    const h = run.hero;
    if (Math.hypot(h.x - GLADE.x, h.z - GLADE.z) < GLADE.r - 4 || h.y > 50) return null;
    const night = hour.sun?.[1] < .02;
    return {
      skylight: night ? [hour.skylight[0] * .8, hour.skylight[1] * .9, hour.skylight[2] * .9] : [hour.skylight[0] * .78, hour.skylight[1] * .98, hour.skylight[2] * .94],
      bounce: night ? hour.bounce : [.18, .26, .2],
      sunlight: night ? hour.sunlight : [hour.sunlight[0] * 1.05, hour.sunlight[1] * .86, hour.sunlight[2] * .56],
      airDensity: [hour.airDensity[0] * 1.6, hour.airDensity[1], hour.airDensity[2], hour.airDensity[3]]
    };
  },
  /** The warm lights near the eye: the riddle's torch, the burning tree, the torches and bowl on his back. */
  lights(run) {
    if (run.part !== 'forest') return null;
    const s = run.story, out = [
      { x: RIDDLE.torch.x, y: RIDDLE.torch.y + 1.1, z: RIDDLE.torch.z, r: 9, strength: 1.6 },
      { x: EMBER.x, y: FLOOR + 8, z: EMBER.z, r: 18, strength: 2.6 }
    ];
    if (s?.board) {
      const st = s.antler, sm = sample(st.clip, Math.max(0, (run.tick - st.since) / 60)), pts = points(st, sm);
      TORCHES.forEach((k, i) => { if (s.torches[i]) out.push({ x: pts.torches[k].x, y: pts.torches[k].y + .4, z: pts.torches[k].z, r: 10, strength: 1.4 }); });
      if (run.lit?.includes('forest')) out.push({ x: pts.bowl.x, y: pts.bowl.y + 1, z: pts.bowl.z, r: 20, strength: 2.8 });
    }
    return out;
  },
  /** The scene of the power: the eye turns from behind the hero to the burning tree, follows the spark down, and ends
   *  on the hero from the side with the sword held up. */
  shot(run, rig, at, real, calm) {
    const s = run.part === 'forest' ? run.story : null;
    if (s?.flame !== 'scene') {
      if (rig.shot.forest) { rig.shot.on = 0; rig.shot.free = false; rig.shot.forest = false; }
      return;
    }
    const t = s.flameTick / 60, h = run.hero, side = { x: -h.fz, z: h.fx };
    const tree = new THREE.Vector3(EMBER.x, FLOOR + 6, EMBER.z), chest = new THREE.Vector3(h.x, h.y + 1.6, h.z);
    const wide = new THREE.Vector3(h.x - h.fx * 4 + side.x * 4, h.y + 3, h.z - h.fz * 4 + side.z * 4);
    const close = new THREE.Vector3(h.x + side.x * 3.4 + h.fx * .6, h.y + 1.7, h.z + side.z * 3.4 + h.fz * .6);
    const k = calm ? (t < 3 ? 0 : 1) : Math.min(1, Math.max(0, (t - 2.6) / 1.4));
    rig.shot.at.copy(wide).lerp(close, k * k * (3 - 2 * k));
    rig.shot.to.copy(tree).lerp(chest, k);
    rig.shot.lens = 40;
    rig.shot.on = Math.min(1, t / .5, Math.max(0, (5 - t) / .5));
    rig.shot.free = true;
    rig.shot.forest = true;
  },
  /** Tavi in the scene of the power: he watches, then lifts the sword as the spark goes into it. */
  heroPose(run, at, mix) {
    const s = run.part === 'forest' ? run.story : null;
    if (s?.flame !== 'scene') return null;
    const t = (s.flameTick + mix) / 60;
    return t < 3.6 ? { clip: 'Idle', moment: (t / 2) % 1 } : { clip: 'Cheer', moment: Math.min(.999, (t - 3.6) / 1.2) };
  },
  build({ toon }, files) {
    const group = new THREE.Group();
    const wood = toon({ key: 'forest-wood', vertexColors: true, albedo: WOOD });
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
    at.crowns.forEach((list, k) => instanced(geo(`Crown${k}`), wood, list, `forest-crowns-${k}`));
    instanced(geo('Lump'), wood, at.lumps, 'forest-roof', false);
    instanced(geo('RootWall'), wood, at.walls, 'forest-roots');
    instanced(geo('Lamp'), lampLook, at.lamps, 'forest-lamps', false);
    instanced(geo('Reed'), wood, at.reeds, 'forest-reeds', false);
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
    // The burning tree's crown of flame, and the small person of light of the power's scene (stand-in).
    const tongues = [[0, 0, 2.2, 7], [1.2, .6, 1.3, 5], [-1.1, -.5, 1.4, 5.5], [.3, -1.2, 1.1, 4.4], [-.4, 1.1, 1, 4]]
      .map(([dx, dz, r, h]) => new THREE.ConeGeometry(r, h, 7).translate(EMBER.x + dx, FLOOR + 6.5 + h / 2, EMBER.z + dz));
    const flame = new THREE.Mesh(mergeGeometries(tongues), new THREE.MeshBasicMaterial({ color: 0xffb648 }));
    flame.name = 'forest-flame';
    const spark = new THREE.Group(), light = new THREE.MeshBasicMaterial({ color: 0xfff0c0 });
    spark.add(new THREE.Mesh(new THREE.SphereGeometry(.22, 10, 8).translate(0, .62, 0), light),
      new THREE.Mesh(new THREE.ConeGeometry(.2, .55, 8).translate(0, .27, 0), light),
      new THREE.Mesh(new THREE.ConeGeometry(.06, .4, 5).rotateZ(1.1).translate(-.2, .38, 0), light),
      new THREE.Mesh(new THREE.ConeGeometry(.06, .4, 5).rotateZ(-1.1).translate(.2, .38, 0), light));
    spark.visible = false;
    group.add(flame, spark);
    const antler = makeAntler(files.antler, toon);
    group.add(antler.group);
    const pip = makePip(files.pip, toon);
    group.add(pip.group);
    return {
      group,
      update(run) {
        const s = run.parts?.forest && (run.part === 'forest' ? run.story : run.parts.forest.story);
        if (!s?.board) return;
        spark.visible = run.part === 'forest' && s.flame === 'scene';
        if (spark.visible) {
          const t = s.flameTick / 60, h = run.hero, crown = { x: EMBER.x, y: FLOOR + 8, z: EMBER.z };
          const lantern = { x: h.x + h.fz * .5, y: h.y + 1.4, z: h.z - h.fx * .5 }, blade = { x: h.x + h.fx * .6, y: h.y + 2.4, z: h.z + h.fz * .6 };
          const lerp3 = (a, b, k) => ({ x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k, z: a.z + (b.z - a.z) * k });
          const ease = k => k * k * (3 - 2 * k);
          const p = t < 1.2 ? crown : t < 2.8 ? lerp3(crown, lantern, ease((t - 1.2) / 1.6)) : t < 3.8 ? lantern : lerp3(lantern, blade, ease(Math.min(1, (t - 3.8) / .8)));
          spark.position.set(p.x, p.y + (t < 1.2 ? Math.sin(t * 5) * .15 : 0), p.z);
          spark.lookAt(lantern.x, spark.position.y, lantern.z);
          spark.scale.setScalar(t > 4.6 ? Math.max(.01, 1 - (t - 4.6) * 2.5) : 1);
        }
        antler.update(run, s);
        pip.update(run);
      }
    };
  }
};

// ---------------------------------------------------------------- Old Antler and Pip from their files

function toonFor(o, toon, uniforms, key) {
  const name = o.material.name;
  if (name === 'Turf') return toon({ key: `${key}-turf`, map: o.material.map, uniforms, head: 'varying float vAshes; uniform float uSick;\n',
    vertexHead: 'attribute float _ash;\n', vertex: 'vAshes = _ash;\n',
    albedo: 'diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.62, .60, .63) * (.8 + .4 * diffuseColor.g), vAshes * .8 * uSick);' });
  if (name === 'Props') return toon({ key: `${key}-props`, vertexColors: true, uniforms, ...ANTLER_PROPS });
  return toon({ key: `${key}-${o.name}`, map: o.material.map, color: o.material.map ? 0xffffff : o.material.color, uniforms });
}

const LOOPS = new Set(['Sleep', 'Idle', 'Walk', 'Run', 'Rest', 'Tired', 'Kneel', 'Charge']);

/** Old Antler: his model at his root, playing the clip the rules play, at the rules' time (antler.js). */
function makeAntler(gltf, toon) {
  const uniforms = { uSick: { value: 1 }, uBurnt: { value: new THREE.Vector3() } };
  const model = cloneSkinned(gltf.scene), spin = new THREE.Group(), group = new THREE.Group();
  model.traverse(o => {
    if (!o.isMesh) return;
    o.material = toonFor(o, toon, uniforms, 'forest-antler');
    o.castShadow = o.receiveShadow = true;
    o.frustumCulled = false;
  });
  spin.add(model);
  spin.scale.setScalar(gltf.scene.userData?.antler?.tall ?? 16.343);
  group.add(spin);
  group.name = 'forest-antler';
  const mixer = new THREE.AnimationMixer(model), clips = Object.fromEntries(gltf.animations.map(c => [c.name, c]));
  let action = null, playing = null;
  return {
    group,
    update(run, s) {
      const st = s.antler, root = st.root;
      group.position.set(root.x, root.y, root.z);
      group.rotation.y = root.yaw;
      const clip = clips[st.clip] ?? clips.Idle;
      if (playing !== clip) {
        action?.stop();
        action = mixer.clipAction(clip);
        action.play();
        playing = clip;
      }
      const t = Math.max(0, (run.tick - st.since) / 60);
      action.time = LOOPS.has(clip.name) ? t % clip.duration : Math.min(t, clip.duration - 1e-4);
      mixer.update(0);
      const healed = ['healed', 'home', 'lying', 'rest'].includes(st.mode);
      uniforms.uSick.value = healed ? Math.max(0, uniforms.uSick.value - .01) : 1;
      uniforms.uBurnt.value.set(...ROOTS.map(r => s.roots[r] >= 3 || healed ? 1 : 0));
    }
  };
}

/** Pip at his stump: a grey statue before the forest's fire, then a child at play. */
function makePip(gltf, toon) {
  const model = cloneSkinned(gltf.scene), spin = new THREE.Group(), group = new THREE.Group();
  model.traverse(o => { if (o.isMesh) { o.material = toonFor(o, toon, {}, 'forest-pip'); o.castShadow = true; o.frustumCulled = false; } });
  spin.add(model);
  spin.scale.setScalar(gltf.scene.userData?.pip?.tall ?? 1.05);
  group.add(spin);
  group.position.set(PIP.x + 2.1, land(PIP.x + 2.1, PIP.z) ?? FLOOR, PIP.z);
  group.rotation.y = Math.PI * .75;
  group.name = 'forest-pip';
  const mixer = new THREE.AnimationMixer(model), clips = Object.fromEntries(gltf.animations.map(c => [c.name, c]));
  let action = null, playing = null;
  return {
    group,
    update(run) {
      const clip = run.lit?.includes('forest') ? clips.Idle : clips.Statue ?? clips.Idle;
      if (playing !== clip) { action?.stop(); action = mixer.clipAction(clip); action.play(); playing = clip; }
      action.time = (run.tick / 60) % clip.duration;
      mixer.update(0);
    }
  };
}
