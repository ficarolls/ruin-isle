import { BEACH_PATH, FOOTPATH, worn } from '../trail.js';
// The isle's body north of the meadow, asleep: the meadow's own ground (its greens, its rock, its sand) on the land of
// body.js, which the ash makes pale until a fire wakes it; soft tufts of grass on the plateau, dark clumps of trees
// on the forest side, foothill rock on the other. Always drawn, a few draws: it is in every picture of the north.
import * as THREE from 'three';
import { BODY_GRID, body, bodyCorner, drawnBody } from '../../../../levels/isle/body.js';
import { MEADOW } from '../meadow/full/land.js';
import { HEARTH, built } from '../../../../levels/isle/hearth/land.js';
import { PAVING, ROADS, SQUARE } from '../../../../levels/isle/hearth/village.js';
import { POOL_HEAD, POOL_LIGHT } from './pools.js';
import { drawnByCave, reachesHall } from '../cave/index.js';
import { BOUNDS as FOREST } from '../../../../levels/isle/forest/land.js';
import { BOUNDS as SHORE, rawLand as beach } from '../../../../levels/isle/shore/land.js';

// The grid the rules read the Hearth's floor from (levels/isle/body.js): the same corners and triangles; what grows on
// it stands on the drawn height.
const onBody = (x, z) => body(x, z) === null ? null : drawnBody(x, z);
const AREA = BODY_GRID, STEP = BODY_GRID.step;
// What an eye is too far to see is not drawn (the crag's top looks over all of it): tufts only within TUFT_NEAR metres
// of the eye, trees past TREE_NEAR as one plain crown, trees and rocks throw shadows only when one stands near the
// hero (the sun's shadow box is about 30 m round him). The lists change when the eye has moved MOVE metres.
const TUFT_NEAR = 75, TREE_NEAR = 100, SHADOW_NEAR = 60, MOVE = 6;
// West of this line inside the forest's box (x -240..-72, z -330..-120) the Hearth's body trees are behind the forest's
// thick air under its roof (past ~40 m only silhouettes read; the Hearth's edge is 48+ m east, behind the giants).
const FOREST_DEEP = { x: -100 };
/** The trees' crowns as [x, z, from y, to y, radius], filled when the land is built: no place for the eye. */
export const CROWNS = [];
// The forest road out of the village and on to the wood's edge (the hunt's way home): no crown hangs over it, nor
// within 5 m of its middle, so the follow eye behind a runner is never shut into the leaves (isle-hunt, 40adcc50).
const ROAD = [...ROADS.find(r => r.to === 'forest').points, [-80, -212]];
function fromRoad(x, z) {
  let near = Infinity;
  for (let i = 1; i < ROAD.length; i++) {
    const [ax, az] = ROAD[i - 1], [bx, bz] = ROAD[i], dx = bx - ax, dz = bz - az;
    const u = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)));
    near = Math.min(near, Math.hypot(x - ax - dx * u, z - az - dz * u));
  }
  return near;
}
/** Whether a point is inside a tree's crown on the Hearth's body. */
export const inCrown = (x, y, z) => CROWNS.some(([cx, cz, lo, hi, r]) => y > lo && y < hi && (x - cx) ** 2 + (z - cz) ** 2 < r * r);
const rand = seed => () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296;
const heightAt = (x, z) => drawnBody(x, z);
// At night the camp fire's warmth reaches out over the grass round the square, fading by 30 m: it draws one in.
const NIGHT_WARMTH = `float hearthNear = 1. - smoothstep(13., 30., length(vAt.xz - vec2(${HEARTH.x.toFixed(1)}, ${HEARTH.z.toFixed(1)})));
glow += diffuseColor.rgb * vec3(.9, .5, .18) * hearthNear * hearthNear * (uNightGlow - 1.) * .82;`;
// Tufts keep this far off the square's paving (and, through built(), off the plinths and stairs).
const GRASS_MARGIN = .6;
/** The forest's own box, north of the meadow's west arm: its picture draws its land there. */
const inForest = (x, z) => x >= FOREST.x0 && x < FOREST.x1 && z >= FOREST.z0 && z < -160;

/** The ground: a grid over the body, cells of open sea left out. */
function groundGeometry() {
  const nx = (AREA.x1 - AREA.x0) / STEP, nz = (AREA.z1 - AREA.z0) / STEP, row = nx + 1, positions = [], index = [];
  for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) {
    const x = AREA.x0 + i * STEP, z = AREA.z0 + j * STEP;
    // The drawn ground stays where the rules have it (outside the square the feet stand on it); under the square's
    // paving it is not drawn at all (the shader leaves it out), so nothing of it shows through the steps down.
    positions.push(x, bodyCorner(i, j), z);
  }
  // The beach starts halfway through a body cell. Cut its two triangles on
  // their diagonal as well as their sides, keeping both original slopes.
  const edge = x => positions.push(x, drawnBody(x, SHORE.z1), SHORE.z1) / 3 - 1;
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    const x = AREA.x0 + i * STEP, z = AREA.z0 + j * STEP;
    const bay = x >= SHORE.x0 && x < SHORE.x1 && z >= SHORE.z0 && z < SHORE.z1;
    if (bay && z + STEP <= SHORE.z1) continue;
    const a = j * row + i, ys = [a, a + 1, a + row, a + row + 1].map(k => positions[k * 3 + 1]);
    if (Math.max(...ys) < -2) continue;
    // The cave and the forest draw their own land (view/stages/isle/cave, forest): the body is not drawn there.
    if (drawnByCave(AREA.x0 + (i + .5) * STEP, AREA.z0 + (j + .5) * STEP) || inForest(AREA.x0 + (i + .5) * STEP, AREA.z0 + (j + .5) * STEP)) continue;
    if (bay) {
      const left = edge(x), mid = edge(x + STEP / 2), right = edge(x + STEP), c = a + row;
      index.push(left, c, mid, mid, c, c + 1, mid, c + 1, right);
    } else index.push(a, a + row, a + 1, a + 1, a + row, a + row + 1);
  }
  // Even the walkable rim can differ by a few centimetres: the beach
  // samples the bank just inland. Join the heights without moving either.
  const join = (x, h, y, end, k, v) => {
    if ((h - y) * (k - v) < 0) {
      const t = (h - y) / (h - y + v - k), cut = x + t * (end - x), at = h + t * (k - h);
      join(x, h, y, cut, at, at);
      join(cut, at, at, end, k, v);
      return;
    }
    const a = positions.length / 3;
    positions.push(x, h, SHORE.z1, x, y, SHORE.z1, end, k, SHORE.z1, end, v, SHORE.z1);
    if (h !== y) index.push(a, a + 2, a + 1);
    if (k !== v) index.push(a + 1, a + 2, a + 3);
  };
  for (let x = SHORE.x0; x < SHORE.x1; x += STEP / 2) {
    const end = x + STEP / 2;
    join(x, drawnBody(x, SHORE.z1), beach(x, SHORE.z1), end, drawnBody(end, SHORE.z1), beach(end, SHORE.z1));
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}

// The meadow's ground, read from far: grass with soft darker tufts in it, rock on the steep, sand by the sea, the
// forest's floor darker, the old paving of the square round the Hearth's fire.
const GROUND = /* glsl */`
float g1 = vnoise(vAt.xz * .21), g2 = vnoise(vAt.xz * 1.3), g3 = vnoise(vAt.xz * 5.1);
vec3 grass = meadow(vAt.xz) * 1.08;
// Tufts as colour: a net of soft darker spots, as grass seen from a little way off.
grass *= mix(.78, 1.08, smoothstep(.25, .75, g2 * .6 + g3 * .4));
float forest = smoothstep(-70., -96., vAt.x) * smoothstep(5., 9., vAt.y);
grass = mix(grass, vec3(.05, .13, .07), forest * .7);
vec3 aw = abs(n) + .001; aw /= aw.x + aw.y + aw.z;
float tone = vnoise(vAt.zy * .22 + 4.) * aw.x + vnoise(vAt.xz * .22) * aw.y + vnoise(vAt.xy * .22 - 3.) * aw.z;
vec3 rock = mix(vec3(.30, .27, .28), vec3(.56, .47, .40), smoothstep(.2, .8, tone));
float strata = vAt.y * .4 + fbm(vAt.xz * .045) * 1.6;
rock *= mix(.86, 1.06, hash1(vec2(floor(strata), 3.))) * (1. - .18 * smoothstep(.10, .0, fract(strata)));
vec3 sand = mix(vec3(.72, .56, .36), vec3(.86, .70, .48), g1 * .5 + g3 * .5);
float steep = smoothstep(.82, .62, n.y + (g1 - .5) * .12);
vec3 facet = normalize(cross(dFdx(vAt), dFdy(vAt)));
if (dot(facet, n) < 0.) facet = -facet;
n = normalize(mix(n, facet, steep * .8));
vec3 c = mix(grass, sand, smoothstep(1.4, .9, vAt.y + (g1 - .5) * .6));
c = mix(c, rock, steep);
c *= mix(.55, 1., smoothstep(-.2, .3, vAt.y));
// Under the square's own paving (the village's model) the ground is not drawn.
if (length(vAt.xz - vec2(${SQUARE.x.toFixed(1)}, ${SQUARE.z.toFixed(1)})) < ${(SQUARE.r - .15).toFixed(2)}) discard;
// The square: rings of old paving round the fire, worn at the edge into the grass.
vec2 q = vAt.xz - vec2(${HEARTH.x.toFixed(1)}, ${HEARTH.z.toFixed(1)});
float r = length(q), a = atan(q.y, q.x), ring = floor(r / 1.3), slab = floor(a / 6.2832 * (10. + ring * 5.));
float k = hash1(vec2(ring, slab)), joint = max(step(.92, fract(r / 1.3)), step(.94, fract(a / 6.2832 * (10. + ring * 5.))));
vec3 pave = vec3(.55, .51, .46) * (.82 + .2 * k) * (1. - .28 * joint);
float paved = smoothstep(${SQUARE.r.toFixed(1)} + 1.2, ${SQUARE.r.toFixed(1)} - .6, r + (g2 - .5) * 2.4 + (k - .5) * 1.4);
c = mix(c, pave, paved);
diffuseColor.rgb = c;
${FOOTPATH}
${NIGHT_WARMTH}
ao = mix(1., .82, (1. - paved) * (1. - steep) * smoothstep(.6, .2, g2));
${BEACH_PATH}`;

/** A tuft: seven narrow blades fanned out of one root, about .5 m. */
function tuft() {
  const pos = [], up = [];
  for (let i = 0; i < 7; i++) {
    const a = i / 7 * Math.PI * 2 + (i % 2) * .4, lean = .16 + (i % 3) * .06, h = .34 + (i % 4) * .07, w = .05;
    const cx = Math.cos(a), sz = Math.sin(a), px = -sz * w, pz = cx * w;
    pos.push(px, 0, pz, -px, 0, -pz, cx * lean, h, sz * lean);
    up.push(0, 0, 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('up', new THREE.Float32BufferAttribute(up, 1));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(pos.map((_, i) => i % 3 === 1 ? 1 : 0), 3));
  return g;
}

/** A tree of the forest side: a dark trunk and three round crowns, as one shape in two colours. */
function treeShape() {
  const parts = [], tint = [];
  const add = (g, c) => { g = g.index ? g.toNonIndexed() : g; parts.push(g); for (let i = 0; i < g.attributes.position.count; i++) tint.push(...c); };
  add(new THREE.CylinderGeometry(.22, .34, 3.4, 6).translate(0, 1.7, 0), [.20, .15, .12]);
  add(new THREE.IcosahedronGeometry(2.1, 1).translate(0, 4.6, 0), [.10, .22, .10]);
  add(new THREE.IcosahedronGeometry(1.6, 1).translate(1.1, 3.9, .5), [.08, .19, .09]);
  add(new THREE.IcosahedronGeometry(1.5, 1).translate(-.9, 4.0, -.7), [.12, .24, .11]);
  const g = new THREE.BufferGeometry(), pos = [];
  for (const p of parts) pos.push(...p.attributes.position.array);
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('_tint', new THREE.Float32BufferAttribute(tint, 3));
  g.computeVertexNormals();
  return g;
}

/** An instanced mesh's matrices kept aside, with where each stands, so a nearer list can be written from them. */
function keepAll(mesh) {
  const all = mesh.instanceMatrix.array.slice(0, mesh.count * 16), at = [];
  for (let i = 0; i < mesh.count; i++) at.push(all[i * 16 + 12], all[i * 16 + 13], all[i * 16 + 14]);
  return { all, at, n: mesh.count };
}

// A turn can put an entire hillside behind the eye without moving far enough to
// rewrite the instance lists. Bound the original poses, including each crown's
// full width, so these strips also cover every later distance selection.
function cullHillside(mesh, kept, { cells = false, refine = false } = {}) {
  const shape = new THREE.Box3().setFromBufferAttribute(mesh.geometry.attributes.position);
  const bins = new Map(), pose = new THREE.Matrix4(), box = new THREE.Box3();
  for (let i = 0; i < kept.n; i++) {
    const x = kept.at[i * 3], z = kept.at[i * 3 + 2];
    // The road sees the hillside diagonally. Split the long strips for
    // the grass and trees, still enclosing all poses before filtering.
    const key = cells ? Math.floor(x / 8) + ':' + Math.floor(z / 8) : Math.floor(x / 32);
    if (!bins.has(key)) bins.set(key, { bounds: new THREE.Box3(), members: refine ? [] : null });
    const bin = bins.get(key);
    bin.members?.push(i);
    pose.fromArray(kept.all, i * 16);
    bin.bounds.union(box.copy(shape).applyMatrix4(pose));
  }
  const strips = [...bins.values()];
  for (const bin of strips) bin.bounds.expandByScalar(.5);
  const clip = new THREE.Matrix4(), eye = new THREE.Frustum();
  let count;
  mesh.onBeforeRender = (_renderer, _scene, camera) => {
    count = mesh.count;
    if (!count) return;
    clip.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse).multiply(mesh.matrixWorld);
    eye.setFromProjectionMatrix(clip);
    for (const { bounds, members } of strips) {
      if (!eye.intersectsBox(bounds)) continue;
      if (!members) return;
      // A sliver of empty grass cell at the gate used to draw the whole
      // plateau. Test only those cells the eye grazes, reusing one box.
      for (const i of members) {
        pose.fromArray(kept.all, i * 16);
        if (eye.intersectsBox(box.copy(shape).applyMatrix4(pose).expandByScalar(.5))) return;
      }
    }
    mesh.count = 0;
  };
  mesh.onAfterRender = () => { mesh.count = count; };
}

/** Writes into `mesh` the kept instances `pick(i)` chooses; returns how many. */
function writeSome(mesh, kept, pick) {
  const out = mesh.instanceMatrix.array;
  let n = 0;
  for (let i = 0; i < kept.n; i++) if (pick(i)) out.set(kept.all.subarray(i * 16, i * 16 + 16), n++ * 16);
  mesh.count = n;
  mesh.instanceMatrix.clearUpdateRanges?.();
  mesh.instanceMatrix.needsUpdate = true;
  return n;
}
const distance = (kept, i, p) => Math.hypot(kept.at[i * 3] - p.x, kept.at[i * 3 + 1] - p.y, kept.at[i * 3 + 2] - p.z);

/** The far tree: one crown round the three and an open trunk, 30 triangles, the same two colours. */
function plainTree() {
  const parts = [], tint = [];
  const add = (g, c) => { g = g.index ? g.toNonIndexed() : g; parts.push(g); for (let i = 0; i < g.attributes.position.count; i++) tint.push(...c); };
  add(new THREE.CylinderGeometry(.22, .34, 3.4, 5, 1, true).translate(0, 1.7, 0), [.20, .15, .12]);
  add(new THREE.IcosahedronGeometry(2.45, 0).scale(1.15, .9, 1.1).translate(.1, 4.35, -.05), [.10, .22, .10]);
  const g = new THREE.BufferGeometry(), pos = [];
  for (const p of parts) pos.push(...p.attributes.position.array);
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('_tint', new THREE.Float32BufferAttribute(tint, 3));
  g.computeVertexNormals();
  return g;
}

/** Everything of the body's land, for the Hearth's view to add to its group; `update(eye, hero)` each picture. */
export function makeBodyLand(toon, pools) {
  const group = new THREE.Group();
  const ground = new THREE.Mesh(groundGeometry(), toon({
    key: 'isle-body', head: MEADOW + POOL_HEAD, albedo: GROUND, after: POOL_LIGHT, uniforms: pools
  }));
  ground.receiveShadow = true;
  ground.frustumCulled = false;
  ground.name = 'isle-body';
  group.add(ground);

  const next = rand(71), m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0);
  const slope = (x, z) => Math.hypot(heightAt(x + 1, z) - heightAt(x - 1, z), heightAt(x, z + 1) - heightAt(x, z - 1)) / 2;

  // Tufts thin out over the plateau. Keep the square, plinths and stairs clear.
  const TUFTS = 9000, tufts = new THREE.InstancedMesh(tuft(), toon({
    key: 'isle-tufts', side: THREE.DoubleSide, head: MEADOW, vertexHead: 'attribute float up; varying float vUp;\n', vertex: 'vUp = up;\n',
    albedo: 'diffuseColor.rgb = meadow(vAt.xz) * mix(.7, 1.25, vUp); n = normalize(n * .3 + vec3(0., 1., 0.));\n' + NIGHT_WARMTH
  }), TUFTS);
  tufts.material.onBeforeCompile = (compile => shader => { compile(shader); shader.fragmentShader = 'varying float vUp;\n' + shader.fragmentShader; })(tufts.material.onBeforeCompile);
  let n = 0, kept = 0;
  for (let guard = 0; n < TUFTS && guard < TUFTS * 6; guard++) {
    const a = next() * Math.PI * 2, d = 6 + Math.pow(next(), 1.6) * 130, x = HEARTH.x + Math.cos(a) * d, z = HEARTH.z + Math.sin(a) * d * .9;
    const y = onBody(x, z);
    if (y === null || y < 1.6 || slope(x, z) > .45 || Math.hypot(x - SQUARE.x, z - SQUARE.z) < SQUARE.r + GRASS_MARGIN || x < -70 || x > 70) continue;
    const k = .7 + next() * .9;
    const yaw = next() * 6.28, height = k * (.8 + next() * .5);
    n++;
    // Keep the rest of the seeded scatter, including the trees that use this generator.
    if (built(x, z, true, .6) !== null || worn(x, z)) continue;
    tufts.setMatrixAt(kept++, m.compose(p.set(x, y - .02, z), q.setFromAxisAngle(Y, yaw), s.set(k, height, k)));
  }
  tufts.count = kept;
  tufts.frustumCulled = false;
  tufts.name = 'body-grass';
  group.add(tufts);

  // Trees on the forest side: clumps of them west of the plateau, thicker towards the forest.
  const TREES = 340, trees = new THREE.InstancedMesh(treeShape(), toon({
    key: 'isle-trees', vertexHead: 'attribute vec3 _tint; varying vec3 vTint;\n', vertex: 'vTint = _tint;\n', albedo: 'diffuseColor.rgb = vTint * (.85 + .3 * vnoise(vAt.xz * .4 + vAt.y));\n'
  }), TREES);
  trees.material.onBeforeCompile = (compile => shader => { compile(shader); shader.fragmentShader = 'varying vec3 vTint;\n' + shader.fragmentShader; })(trees.material.onBeforeCompile);
  n = kept = 0; CROWNS.length = 0;
  for (let guard = 0; n < TREES && guard < TREES * 20; guard++) {
    // Clumps: a centre, then a few round it.
    const cx = -40 - next() * 200, cz = -130 - next() * 230, many = 3 + Math.floor(next() * 6);
    for (let i = 0; i < many && n < TREES; i++) {
      const x = cx + (next() - .5) * 18, z = cz + (next() - .5) * 18, y = onBody(x, z);
      if (y === null || y < 2.2 || slope(x, z) > .6 || Math.hypot(x - HEARTH.x, z - HEARTH.z) < 40) continue;
      if (x > -34 + (next() - .5) * 20) continue;
      if (inForest(x, z)) continue;
      // Its turn is drawn before the road may skip it, so every other tree keeps its place and turn.
      const k = .8 + next() * .7, tall = k * (.85 + next() * .4), turn = next() * 6.28;
      if (fromRoad(x, z) < 5 + 2.7 * k) continue;
      // Count the original pose even where the shore replaces the ground. Do not reseed the slope.
      n++;
      if (z < -334) continue;
      trees.setMatrixAt(kept++, m.compose(p.set(x, y - .3, z), q.setFromAxisAngle(Y, turn), s.set(k, tall, k)));
      // where its crowns are, for the eye (hearthView.eyeBlock): round the trunk out to 2.6 m, 2.2 to 6.8 m up
      CROWNS.push([x, z, y - .3 + 2.2 * tall, y - .3 + 6.8 * tall, 2.7 * k]);
    }
  }
  trees.count = kept;
  trees.castShadow = true;
  trees.frustumCulled = false;
  trees.name = 'body-trees';
  group.add(trees);
  // The same trees far off: one plain crown, no shadow (none of them is in the sun's box round the hero).
  const farTrees = new THREE.InstancedMesh(plainTree(), trees.material, TREES);
  farTrees.count = 0;
  farTrees.frustumCulled = false;
  farTrees.name = 'body-far-trees';
  group.add(farTrees);

  // Foothill rock east of the plateau, up towards the mountain: broken blocks half sunk in the slope.
  const ROCKS = 150, rocks = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(1, 0), toon({
    key: 'isle-rocks', albedo: 'diffuseColor.rgb = mix(vec3(.31, .28, .29), vec3(.52, .45, .39), vnoise(vAt.xz * .35 + vAt.y * .5));\n'
  }), ROCKS);
  // Generator state immediately before the first foothill rock in 868a4c80. A gap in the
  // trees for the hunt road must not reshuffle the mountain.
  const rockRand = rand(3711083798);
  n = kept = 0;
  for (let guard = 0; n < ROCKS && guard < ROCKS * 30; guard++) {
    const x = 36 + rockRand() * 200, z = -120 - rockRand() * 240, y = onBody(x, z);
    if (y === null || y < 2.4 || Math.hypot(x - HEARTH.x, z - HEARTH.z) < 36 || drawnByCave(x, z)) continue;
    const k = 1.2 + Math.pow(rockRand(), 2) * 4.5;
    q.setFromEuler(new THREE.Euler(rockRand() * 3, rockRand() * 6.28, rockRand() * 3));
    s.set(k * (.8 + rockRand() * .6), k * (.5 + rockRand() * .4), k * (.8 + rockRand() * .6));
    // Skip the wreck coast and the hall after consuming the whole pose. Never draw a replacement.
    n++;
    if (z < -334 || reachesHall(x, z, Math.max(s.x, s.y, s.z))) continue;
    rocks.setMatrixAt(kept++, m.compose(p.set(x, y - k * .35, z), q, s));
  }
  rocks.count = kept;
  rocks.castShadow = true;
  rocks.frustumCulled = false;
  rocks.name = 'body-rocks';
  group.add(rocks);

  const keptTufts = keepAll(tufts), keptTrees = keepAll(trees), keptRocks = keepAll(rocks);
  cullHillside(tufts, keptTufts, { cells: true, refine: true });
  cullHillside(trees, keptTrees, { cells: true });
  cullHillside(farTrees, keptTrees, { cells: true });
  cullHillside(rocks, keptRocks);
  const seen = new THREE.Vector3(Infinity, 0, 0);
  const near = (kept, p, r) => { for (let i = 0; i < kept.n; i++) if (distance(kept, i, p) < r) return true; return false; };
  return {
    group,
    update(eye, hero) {
      if (eye.distanceTo(seen) < MOVE) return;
      seen.copy(eye);
      tufts.visible = writeSome(tufts, keptTufts, i => distance(keptTufts, i, eye) < TUFT_NEAR) > 0;
      // Deep in the forest's box (its fog stands between) the body's trees are seen from nowhere: none drawn.
      const deep = eye.x < FOREST_DEEP.x && eye.x > -240 && eye.z > -330 && eye.z < -120;
      trees.visible = !deep && writeSome(trees, keptTrees, i => distance(keptTrees, i, eye) < TREE_NEAR) > 0;
      farTrees.visible = !deep && writeSome(farTrees, keptTrees, i => distance(keptTrees, i, eye) >= TREE_NEAR) > 0;
      const at = { x: hero.x, y: hero.y, z: hero.z };
      trees.castShadow = trees.visible && near(keptTrees, at, SHADOW_NEAR);
      rocks.castShadow = near(keptRocks, at, SHADOW_NEAR);
    }
  };
}
