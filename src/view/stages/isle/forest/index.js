// The forest's picture, step B (blocks): its true shapes in a few flat tones, read from the rules alone. The land as a
// grid of 2 m over its box; the giants in their rows, the walls and arches of root, the root mass behind the burning
// tree and the Elder as plain columns; a roof of crowns over all of it with a few holes for the light (open over the
// glade, the Elder's own crown above the roof); the decks of the way above; the brook and its deep pool; Old Antler as
// a stand-in posed from the rules. Unlit, the forest is ash-pale like the meadow before its fire: only what burns
// keeps its dry gold (the grass of view/toys.js). The full picture (traced from the concepts 05 and 06, modelled in
// Blender) replaces this in step C.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { BOUNDS, BROOK, ELDER, EMBER, FIXED, FLOOR, GIANTS, GLADE, POOL, ROOTS as ROOTWORK, ROOT_MASS, SPIT, WATER, land } from '../../../../levels/isle/forest/land.js';
import { ROOTS, TORCHES, fromRoot, points } from '../../../../levels/isle/forest/antler.js';
import { sample } from '../../../../levels/isle/forest/antlerPath.js';

const STEP = 2;
// Ash-pale before its fire: grey-green floor, pale bark, the crowns a cool grey green; the water still reads as water.
const TONES = { ground: [.5, .52, .47], rock: [.34, .33, .34], trunk: [.47, .43, .39], crown: [.42, .47, .43], deck: [.52, .46, .39],
  water: [.26, .55, .58], board: [.46, .5, .4], body: [.44, .36, .3], antler: [.56, .48, .4], torch: [.56, .54, .5], root: [.36, .22, .38],
  rootwood: [.43, .38, .34], ember: [.95, .7, .3] };

/** A geometry tinted in one tone (the stage's plain material reads `_tint`). */
function tinted(g, tone) {
  g = g.index ? g.toNonIndexed() : g;
  const n = g.attributes.position.count, c = TONES[tone], tint = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) tint.set(c, i * 3);
  g.setAttribute('_tint', new THREE.BufferAttribute(tint, 3));
  for (const name of Object.keys(g.attributes)) if (!['position', 'normal', '_tint'].includes(name)) g.deleteAttribute(name);
  return g;
}

/** The forest's land: a grid over its box; cells with a corner over the sea or the pool are left out. */
function landGeometry() {
  const nx = Math.round((BOUNDS.x1 - BOUNDS.x0) / STEP), nz = Math.round((-160 - BOUNDS.z0) / STEP), row = nx + 1;
  const pos = [], index = [], ys = [];
  for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) {
    const x = BOUNDS.x0 + i * STEP, z = BOUNDS.z0 + j * STEP, y = land(x, z);
    ys.push(y);
    pos.push(x, y ?? -7, z);
  }
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    const a = j * row + i, k = [a, a + 1, a + row, a + row + 1];
    if (k.some(q => ys[q] === null)) continue;
    index.push(a, a + row, a + 1, a + 1, a + row, a + row + 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(index);
  g.computeVertexNormals();
  return tinted(g, 'ground');
}

const hash = (x, z) => { const v = Math.sin(x * 12.9898 + z * 78.233) * 43758.5453; return v - Math.floor(v); };
/** A root as a tube along a bow from `a` to `b` (each { x, y, z }), `lift` m high in its middle. */
const bow = (a, b, lift, r) => new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(new THREE.Vector3(a.x, a.y, a.z),
  new THREE.Vector3((a.x + b.x) / 2, Math.max(a.y, b.y) + lift, (a.z + b.z) / 2), new THREE.Vector3(b.x, b.y, b.z)), 10, r, 6);

function staticGeometry() {
  const parts = [landGeometry()];
  const giant = (x, z, r, tall = 26) => {
    const y = land(x, z) ?? FLOOR;
    parts.push(tinted(new THREE.CylinderGeometry(r * .78, r * 1.2, tall, 9).translate(x, y + tall / 2 - .5, z), 'trunk'));
    // Feet: three flared roots into the ground round each trunk.
    for (let k = 0; k < 3; k++) {
      const a = hash(x, z) * 6.28 + k * 2.09, out = { x: x + Math.cos(a) * r * 2.1, y: (land(x + Math.cos(a) * r * 2.1, z + Math.sin(a) * r * 2.1) ?? y) - .3, z: z + Math.sin(a) * r * 2.1 };
      parts.push(tinted(bow({ x: x + Math.cos(a) * r * .7, y: y + r * 1.4, z: z + Math.sin(a) * r * .7 }, out, .2, r * .32), 'rootwood'));
    }
  };
  // The two root knees that close the dead tree's spit are knees, not trunks: low, so the riddle stands in one frame.
  const knee = (x, z) => x > SPIT.x0 - 1.5 && x < SPIT.x1 + 1.5 && z > SPIT.z0 - 2.5 && z < SPIT.z1 + 2.5;
  for (const [x, z, r] of GIANTS) giant(x, z, r, knee(x, z) ? 3.2 : 26);
  // The root mass behind the burning tree: the foot of something huge, its trunk lost in the roof.
  giant(ROOT_MASS.x, ROOT_MASS.z, ROOT_MASS.r, 44);
  for (let k = 0; k < 6; k++) {
    const a = k * 1.05 + .3, y = land(ROOT_MASS.x, ROOT_MASS.z) ?? FLOOR;
    const out = { x: ROOT_MASS.x + Math.cos(a) * 11, z: ROOT_MASS.z + Math.sin(a) * 11 };
    out.y = (land(out.x, out.z) ?? y) - .5;
    parts.push(tinted(bow({ x: ROOT_MASS.x + Math.cos(a) * 3, y: y + 6, z: ROOT_MASS.z + Math.sin(a) * 3 }, out, 1.5, 1.4), 'rootwood'));
  }
  // Walls of root along the rooms' edges, as the rules have them (low: a jump goes over), and arches over the ways.
  for (const w of ROOTWORK.walls) {
    const h = w.high - w.low;
    parts.push(tinted(new THREE.BoxGeometry(w.hx * 2, h, w.hz * 2, 1, 1, 1).rotateY(w.turn).translate(w.x, w.low + h / 2, w.z), 'rootwood'));
  }
  for (const { a, b } of ROOTWORK.arches) {
    const [ax, az, ar] = GIANTS[a], [bx, bz, br] = GIANTS[b];
    const ya = (land(ax, az) ?? FLOOR) + 4, yb = (land(bx, bz) ?? FLOOR) + 4;
    parts.push(tinted(bow({ x: ax, y: ya, z: az }, { x: bx, y: yb, z: bz }, 4 + (ar + br) * .3, .9), 'rootwood'));
  }
  const ey = land(ELDER.x + ELDER.r + 2, ELDER.z) ?? FLOOR;
  parts.push(tinted(new THREE.CylinderGeometry(ELDER.r * .7, ELDER.r * 1.15, 56 - ey, 18).translate(ELDER.x, (56 + ey) / 2, ELDER.z), 'trunk'));
  for (const p of FIXED) {
    const w = p.x1 - p.x0, d = p.z1 - p.z0, h = Math.max(.3, p.top - (p.low ?? p.top - .6));
    parts.push(tinted(new THREE.BoxGeometry(w, h, d).translate((p.x0 + p.x1) / 2, p.top - h / 2, (p.z0 + p.z1) / 2), 'deck'));
  }
  // The pool reads deep: dark rock walls down from the brook's water to the sea floor under it.
  parts.push(tinted(new THREE.BoxGeometry(POOL.x1 - POOL.x0, BROOK.water + 7, POOL.z1 - POOL.z0).translate((POOL.x0 + POOL.x1) / 2, (BROOK.water - 7) / 2 - .3, (POOL.z0 + POOL.z1) / 2), 'rock'));
  return mergeGeometries(parts);
}

/** The water of the brook and the pool: its own bright tone, so it reads as water from the bank. */
function waterGeometry() {
  return mergeGeometries(WATER.map(w => tinted(new THREE.PlaneGeometry(w.x1 - w.x0, w.z1 - w.z0).rotateX(-Math.PI / 2)
    .translate((w.x0 + w.x1) / 2, w.y + .02, (w.z0 + w.z1) / 2), 'water')));
}

/**
 * The roof: one big crown over each giant and over every 12 m of forest between, closed shapes with a few holes for
 * the shafts of light. None over the glade (it opens to the sea) or the fog of the way in; the Elder's crown stands
 * above the roof, its own.
 */
function roofGeometry() {
  const parts = [], lump = (x, y, z, r) => parts.push(tinted(new THREE.IcosahedronGeometry(r, 1).scale(1, .62, 1).translate(x, y, z), 'crown'));
  // The glade opens only once one stands on it: its rim stays under the crowns' overhang.
  const open = (x, z) => Math.hypot(x - GLADE.x, z - GLADE.z) < GLADE.r - 7 || x > -94;
  for (const [x, z, r] of GIANTS) if (!open(x, z) && !(x > SPIT.x0 - 1.5 && x < SPIT.x1 + 1.5 && z > SPIT.z0 - 2.5 && z < SPIT.z1 + 2.5)) lump(x, (land(x, z) ?? FLOOR) + 21, z, 8 + r * 2);
  for (let z = BOUNDS.z0 + 4; z < -164; z += 10) for (let x = BOUNDS.x0 + 4; x < BOUNDS.x1; x += 10) {
    const jx = x + (hash(x, z) - .5) * 7, jz = z + (hash(z, x) - .5) * 7, y = land(jx, jz);
    if (y === null || open(jx, jz) || hash(jx * .3, jz * .7) < .08) continue;
    lump(jx, Math.max(y, FLOOR) + 19 + hash(jx, jz * 2) * 4, jz, 11 + hash(jz, jx * 3) * 3);
  }
  // Low crowns over the curtain between the burning tree and the glade: the way under them, no sky through it.
  for (const [x, z] of [[-172, -214.5], [-182, -215], [-165, -216]]) lump(x, (land(x, z) ?? FLOOR) + 15, z, 7);
  lump(ELDER.x, 72, ELDER.z, 30);
  return mergeGeometries(parts);
}

/** Old Antler's stand-in: board, body, head, antlers, torches, roots and bowl, moved each frame from the rules. */
function antlerMeshes(material) {
  const board = new THREE.Mesh(tinted(new THREE.BoxGeometry(16, .5, 9).translate(0, -.25, 0), 'board'), material);
  const body = new THREE.Mesh(tinted(new THREE.BoxGeometry(14, 6.4, 7).translate(0, -3.7, 0), 'body'), material);
  const head = new THREE.Mesh(tinted(new THREE.BoxGeometry(4, 3, 2.6), 'body'), material);
  const tips = [0, 1].map(() => new THREE.Mesh(tinted(new THREE.ConeGeometry(.5, 8, 6), 'antler'), material));
  const torches = TORCHES.map(() => new THREE.Mesh(tinted(new THREE.CylinderGeometry(.35, .45, 1.9, 8).translate(0, -.95, 0), 'torch'), material));
  const flames = TORCHES.map(() => new THREE.Mesh(new THREE.SphereGeometry(.4, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffc45a })));
  const roots = ROOTS.map(() => new THREE.Mesh(tinted(new THREE.ConeGeometry(.7, 2.6, 7).translate(0, 1.3, 0), 'root'), material));
  const all = [board, body, head, ...tips, ...torches, ...flames, ...roots];
  for (const m of all) { m.castShadow = m.receiveShadow = true; m.matrixAutoUpdate = true; }
  return { board, body, head, tips, torches, flames, roots, all };
}

/** The trunks as the eye meets them: inside a giant, the root mass or the Elder the eye never stands (the first blind
 *  player saw a grey wall five times); it comes nearer and higher between them. */
const EYE_TRUNKS = [...GIANTS.map(([x, z, r]) => ({ x, z, r: r + .45, high: (land(x, z) ?? 14) + 40 })),
  { x: ROOT_MASS.x, z: ROOT_MASS.z, r: ROOT_MASS.r + .45, high: 60 }, { x: ELDER.x, z: ELDER.z, r: ELDER.r + .6, high: 58 }];
/** The land as it is drawn: the grid's triangle (2 m, split as the mesh is) the point lies in; null over the sea. */
function drawnLand(x, z) {
  const u = (x - BOUNDS.x0) / STEP, v = (z - BOUNDS.z0) / STEP, i = Math.floor(u), j = Math.floor(v), fu = u - i, fv = v - j;
  const at = (a, b) => land(BOUNDS.x0 + a * STEP, BOUNDS.z0 + b * STEP);
  const h00 = at(i, j), h10 = at(i + 1, j), h01 = at(i, j + 1), h11 = at(i + 1, j + 1);
  if ([h00, h10, h01, h11].includes(null)) return null;
  return fu + fv <= 1 ? h00 + (h10 - h00) * fu + (h01 - h00) * fv : h11 + (h01 - h11) * (1 - fu) + (h10 - h11) * (1 - fv);
}
const inBox = (x, z) => x >= BOUNDS.x0 && x <= BOUNDS.x1 && z >= BOUNDS.z0 && z <= -160;
const eyeInTrunk = (x, y, z) => EYE_TRUNKS.some(t => y < t.high && (x - t.x) ** 2 + (z - t.z) ** 2 < t.r * t.r) ||
  // Never under the drawn ground of a hollow (the rules' land is smoother than the grid that draws it).
  inBox(x, z) && y < (drawnLand(x, z) ?? -Infinity) + .4;

export const forestView = {
  name: 'forest',
  // The forest's foes, the most that stand at once (one group awake at a time; soldiers from two fires).
  foes: { thornling: 4, pretender: 2, soldier: 2 }, files: ['husk'],
  eyeBlock: eyeInTrunk,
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
  build({ tinted: tint }) {
    const group = new THREE.Group();
    const material = tint('forest-plain', {});
    const land = new THREE.Mesh(staticGeometry(), material);
    land.castShadow = land.receiveShadow = true;
    land.name = 'forest-blocks';
    const water = new THREE.Mesh(waterGeometry(), material);
    water.receiveShadow = true;
    water.name = 'forest-water';
    const roof = new THREE.Mesh(roofGeometry(), material);
    roof.castShadow = roof.receiveShadow = true;
    roof.name = 'forest-roof';
    // The burning tree that never burns down: a trunk, and a crown of gold that glows.
    const ey = FLOOR;
    const ember = new THREE.Mesh(mergeGeometries([tinted(new THREE.CylinderGeometry(.5, .9, 7, 8).translate(EMBER.x, ey + 3.5, EMBER.z), 'trunk')]), material);
    // Its crown is a flame, not a cap: tongues of gold going up (the second blind player read a round one as a mushroom).
    const tongues = [[0, 0, 2.2, 7], [1.2, .6, 1.3, 5], [-1.1, -.5, 1.4, 5.5], [.3, -1.2, 1.1, 4.4], [-.4, 1.1, 1, 4]]
      .map(([dx, dz, r, h]) => new THREE.ConeGeometry(r, h, 7).translate(EMBER.x + dx, ey + 6.5 + h / 2, EMBER.z + dz));
    const flame = new THREE.Mesh(mergeGeometries(tongues), new THREE.MeshBasicMaterial({ color: 0xffb648 }));
    // The flame inside it as a small person of light (the scene of the power): silent, it looks at Flick, then goes into
    // the blade. A stand-in until its own model.
    const spark = new THREE.Group(), light = new THREE.MeshBasicMaterial({ color: 0xfff0c0 });
    spark.add(new THREE.Mesh(new THREE.SphereGeometry(.22, 10, 8).translate(0, .62, 0), light),
      new THREE.Mesh(new THREE.ConeGeometry(.2, .55, 8).translate(0, .27, 0), light),
      new THREE.Mesh(new THREE.ConeGeometry(.06, .4, 5).rotateZ(1.1).translate(-.2, .38, 0), light),
      new THREE.Mesh(new THREE.ConeGeometry(.06, .4, 5).rotateZ(-1.1).translate(.2, .38, 0), light));
    spark.visible = false;
    group.add(spark);
    ember.castShadow = true;
    group.add(land, water, roof, ember, flame);
    const a = antlerMeshes(material);
    group.add(...a.all);
    return {
      group,
      update(run) {
        const s = run.parts?.forest && (run.part === 'forest' ? run.story : run.parts.forest.story);
        if (!s?.board) return;
        // The scene of the power: the spark of light leaves the crown, hangs before Flick, goes into the blade.
        spark.visible = run.part === 'forest' && s.flame === 'scene';
        if (spark.visible) {
          const t = s.flameTick / 60, h = run.hero, crown = { x: EMBER.x, y: FLOOR + 8, z: EMBER.z };
          const lantern = { x: h.x + h.fz * .5, y: h.y + 1.4, z: h.z - h.fx * .5 }, blade = { x: h.x + h.fx * .6, y: h.y + 2.4, z: h.z + h.fz * .6 };
          const lerp3 = (a, b, k) => ({ x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k, z: a.z + (b.z - a.z) * k });
          const ease = k => k * k * (3 - 2 * k);
          const at = t < 1.2 ? crown : t < 2.8 ? lerp3(crown, lantern, ease((t - 1.2) / 1.6)) : t < 3.8 ? lantern : lerp3(lantern, blade, ease(Math.min(1, (t - 3.8) / .8)));
          spark.position.set(at.x, at.y + (t < 1.2 ? Math.sin(t * 5) * .15 : 0), at.z);
          spark.lookAt(lantern.x, spark.position.y, lantern.z);
          spark.scale.setScalar(t > 4.6 ? Math.max(.01, 1 - (t - 4.6) * 2.5) : 1);
        }
        const p = s.board.pose, st = s.antler;
        a.board.position.set(p.x, p.y, p.z);
        a.board.rotation.set(0, 0, 0);
        a.board.rotateY(-p.yaw);
        a.board.rotateZ(p.pitch);
        a.board.rotateX(p.roll);
        a.body.position.copy(a.board.position);
        a.body.quaternion.copy(a.board.quaternion);
        const sm = sample(st.clip, Math.max(0, (run.tick - st.since) / 60)), pts = points(st, sm);
        const head = fromRoot(st.root, sm.head);
        a.head.position.set(head.x, head.y, head.z);
        a.head.rotation.set(0, st.root.yaw, 0);
        ['L', 'R'].forEach((k, i) => {
          const t = pts.tips[k];
          a.tips[i].position.set((t.x + head.x) / 2, (t.y + head.y) / 2, (t.z + head.z) / 2);
          a.tips[i].lookAt(t.x, t.y, t.z);
          a.tips[i].rotateX(Math.PI / 2);
          a.tips[i].scale.set(1, Math.hypot(t.x - head.x, t.y - head.y, t.z - head.z) / 8, 1);
        });
        TORCHES.forEach((k, i) => {
          const t = pts.torches[k];
          a.torches[i].position.set(t.x, t.y, t.z);
          a.flames[i].position.set(t.x, t.y + .3, t.z);
          a.flames[i].visible = !!s.torches[i];
        });
        ROOTS.forEach((k, i) => {
          const r = pts.roots[k];
          a.roots[i].position.set(r.x, r.y - 1.3, r.z);
          a.roots[i].visible = s.roots[k] < 3;
        });
      }
    };
  }
};
