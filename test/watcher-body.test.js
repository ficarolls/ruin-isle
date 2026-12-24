import assert from 'node:assert/strict';
import { readFile, stat } from 'node:fs/promises';
import test from 'node:test';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';

const FILE = new URL('../public/watcher.glb', import.meta.url);
// Every motion a rule of the Stone Watcher's fight or story names (four-fires: world.md, story.md, the lane brief).
const CLIPS = ['Sleep', 'Wake', 'Idle', 'Walk', 'Fist', 'Sweep', 'Stones', 'TearColumn', 'ClubIdle', 'ClubLeft', 'ClubRight',
  'Charge', 'Knee', 'Kneel', 'Tired', 'Healed', 'Sit', 'Sitting'];

/** The file without its picture: Node has nothing to decode one with. */
async function load() {
  const file = await readFile(FILE), size = file.readUInt32LE(12);
  const gltf = JSON.parse(file.toString('utf8', 20, 20 + size));
  delete gltf.images; delete gltf.textures; delete gltf.samplers;
  gltf.materials = gltf.materials.map(({ name }) => ({ name }));
  let text = JSON.stringify(gltf);
  text += ' '.repeat((4 - Buffer.byteLength(text) % 4) % 4);
  const json = Buffer.from(text), rest = file.subarray(20 + size), head = Buffer.alloc(20);
  head.writeUInt32LE(0x46546C67, 0); head.writeUInt32LE(2, 4); head.writeUInt32LE(20 + json.length + rest.length, 8);
  head.writeUInt32LE(json.length, 12); head.writeUInt32LE(0x4E4F534A, 16);
  const all = Buffer.concat([head, json, rest]);
  return new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(all.buffer.slice(all.byteOffset, all.byteOffset + all.length), '');
}

const gltf = await load();
const root = gltf.scene, body = root.getObjectByName('WatcherBody'), table = root.userData.watcher;
const clips = Object.fromEntries(gltf.animations.map(c => [c.name, c]));

// The points of each fist, the ones the hand bone carries most: where they are, the fist is.
const joints = body.geometry.attributes.skinIndex, shares = body.geometry.attributes.skinWeight;
const fistOf = side => {
  const hand = new Set(body.skeleton.bones.flatMap((b, i) => b.name.startsWith(`mixamorig${side}Hand`) ? [i] : [])), out = [];
  for (let i = 0; i < joints.count; i++) {
    let w = 0;
    for (let k = 0; k < 4; k++) if (hand.has(joints.getComponent(i, k))) w += shares.getComponent(i, k);
    if (w > .6) out.push(i);
  }
  return out.filter((_, n) => n % 3 === 0);
};
const FISTS = { Left: fistOf('Left'), Right: fistOf('Right') };
const mixer = new THREE.AnimationMixer(root), spot = new THREE.Vector3();
let action = null;
function poseAt(name, share) {
  action?.stop();
  action = mixer.clipAction(clips[name]);
  action.play();
  action.time = share * clips[name].duration;
  mixer.update(0);
  root.updateMatrixWorld(true);
}
/** The fist's lowest point, its middle, and how far the middle is from the spine's upright line; model units, y up. */
function fist(side) {
  let low = Infinity;
  const middle = new THREE.Vector3();
  for (const i of FISTS[side]) {
    body.getVertexPosition(i, spot).applyMatrix4(body.matrixWorld);
    low = Math.min(low, spot.y);
    middle.add(spot);
  }
  middle.divideScalar(FISTS[side].length);
  const spine = root.getObjectByName('mixamorigSpine1').getWorldPosition(new THREE.Vector3());
  return { low, middle, off: Math.hypot(middle.x - spine.x, middle.z - spine.z) };
}

test('the file is light: at most 1.6 MB; 15 000 triangles one sees whole, 20 000 more for the breaks (insides and the dome rock); one material', async () => {
  const bytes = (await stat(FILE)).size;
  let whole = 0, under = 0, rock = 0;
  const materials = new Set();
  root.traverse(o => {
    if (!o.isMesh) return;
    const piece = o.geometry.attributes._piece, index = o.geometry.index;
    const count = (index?.count ?? o.geometry.attributes.position.count) / 3;
    for (let t = 0; t < count; t++) {
      const v = index ? index.getX(t * 3) : t * 3;
      if (o.name === 'WatcherDome') rock++; else if (piece && piece.getX(v) < -.5) under++; else whole++;
    }
    materials.add(o.material.name);
  });
  console.log(`watcher.glb: ${(bytes / 1e6).toFixed(2)} MB, ${whole} triangles whole, ${under} under the pieces, ${rock} in the dome rock, materials ${[...materials]}`);
  assert.ok(bytes <= 1.6e6, `${bytes} bytes`);
  assert.ok(whole <= 15000, `${whole} triangles`);
  assert.ok(under + rock <= 20000, `${under} + ${rock} triangles for the breaks`);
  assert.equal(materials.size, 1);
});

test('four places break away, two at each border: each skin has its cut, and closed rocks lie under it', () => {
  const piece = body.geometry.attributes._piece, info = gltf.scene.userData.watcher.pieces;
  const stumps = root.getObjectByName('WatcherStumps'), sp = stumps.geometry.attributes._piece;
  assert.deepEqual(info.breaks.flat().sort(), [1, 2, 3, 4]);
  for (const k of [1, 2, 3, 4]) {
    let skin = 0, rock = 0;
    for (let i = 0; i < piece.count; i++) if (Math.round(piece.getX(i)) === k) skin++;
    for (let i = 0; i < sp.count; i++) if (Math.round(sp.getX(i)) === -k) rock++;
    assert.ok(skin > 100 && rock >= 20, `place ${k}: ${skin} points of skin, ${rock} of rock`);
    assert.equal(info.cuts[k].length, 4, `place ${k} has its cut`);
    assert.ok(root.getObjectByName(info.bones[k].replace(/[:.]/g, '')), `place ${k} hangs on ${info.bones[k]}`);
  }
  // Closed: every edge (corners welded by place) has two triangles.
  const w = stumps.geometry.attributes.skinWeight, pos = stumps.geometry.attributes.position, index = stumps.geometry.index;
  // The arm's blocks are rigid; the stumps under the skin move with the skin round them.
  for (let i = 0; i < w.count; i++) if (Math.round(sp.getX(i)) === -3) assert.ok(Math.max(w.getX(i), w.getY(i), w.getZ(i), w.getW(i)) > .99, `corner ${i} of an arm block hangs on more than one bone`);
  const key = i => `${pos.getX(i).toFixed(4)},${pos.getY(i).toFixed(4)},${pos.getZ(i).toFixed(4)}`, edges = new Map();
  const gold = stumps.geometry.attributes._gold;
  for (let t = 0; t < index.count / 3; t++) {
    const v = [0, 1, 2].map(o => index.getX(t * 3 + o));
    if (gold.getX(v[0]) > .5) continue;                   // the seam's thin strip lies on a face, it closes nothing
    for (let e = 0; e < 3; e++) {
      const a = key(v[e]), b = key(v[(e + 1) % 3]), id = a < b ? a + '|' + b : b + '|' + a;
      edges.set(id, (edges.get(id) ?? 0) + 1);
    }
  }
  const open = [...edges.values()].filter(n => n !== 2).length;
  assert.equal(open, 0, `${open} edges of the rocks are open or shared by more than two faces`);
});

test('the parts the game addresses are there: body, column in the right hand, glow marks, height', () => {
  assert.ok(body?.isSkinnedMesh);
  let o = root.getObjectByName('WatcherColumn');
  assert.ok(o?.isMesh, 'WatcherColumn');
  const hand = root.getObjectByName('mixamorigRightHand');
  while (o && o !== hand) o = o.parent;
  assert.equal(o, hand, 'the column hangs from the right hand');
  for (const mark of ['_eyes', '_seams']) {
    const values = body.geometry.attributes[mark];
    assert.ok(values, mark);
    let lit = 0;
    for (let i = 0; i < values.count; i++) if (values.getX(i) > .5) lit++;
    assert.ok(lit >= 10 && lit < values.count / 20, `${mark}: ${lit} of ${values.count}`);
  }
  assert.equal(table.tall, 5.4);
});

test('every motion the rules name is in the file, and every blow says where it lands', () => {
  for (const name of CLIPS) assert.ok(clips[name], name);
  for (const [name, b] of Object.entries(table.blows)) {
    assert.ok(clips[name], name);
    assert.ok(0 < b.hit && b.hit <= b.done && b.done <= b.end && b.end < 1, `${name}: ${JSON.stringify(b)}`);
  }
  for (const name of ['Fist', 'Sweep', 'Stones', 'ClubLeft', 'ClubRight', 'Charge']) assert.ok(table.blows[name], name);
});

test('the mighty right forearm and fist are about 1.4 times the left', () => {
  poseAt('Idle', 0);
  const size = side => {
    const box = new THREE.Box3();
    for (const i of FISTS[side]) box.expandByPoint(body.getVertexPosition(i, spot).applyMatrix4(body.matrixWorld));
    return box.getSize(new THREE.Vector3()).length();
  };
  const ratio = size('Right') / size('Left');
  console.log(`right fist / left fist: ${ratio.toFixed(2)}`);
  assert.ok(ratio > 1.25 && ratio < 1.6, ratio);
});

test('each blow lands where its rule does: the fist down on the ground ahead, the sweep out at the side, three stones', () => {
  const ahead = (name, share, side = 'Right') => { poseAt(name, share); return fist(side); };
  // Fist: at the contact the right fist is at its lowest and well ahead of his chest.
  const smash = ahead('Fist', table.blows.Fist.hit);
  assert.ok(smash.low < .03, `Fist reaches the ground: ${smash.low.toFixed(3)}`);
  assert.ok(smash.middle.x > .3, `Fist lands ahead: ${smash.middle.x.toFixed(3)}`);
  poseAt('Fist', .45);
  const raised = fist('Right').middle.y;
  assert.ok(raised > .85, `the fist is raised high before it falls, so the wind-up reads by silhouette: ${raised.toFixed(3)}`);
  // Sweep: through the contact the fist is far from the body, low enough to hit a hero.
  for (const share of [table.blows.Sweep.hit, (table.blows.Sweep.hit + table.blows.Sweep.done) / 2]) {
    const f = ahead('Sweep', share);
    assert.ok(f.off > .35, `Sweep at ${share} reaches out: ${f.off.toFixed(3)}`);
    assert.ok(f.middle.y < .5, `Sweep at ${share} is low: ${f.middle.y.toFixed(3)}`);
  }
  // The clubs hit along the column: from the fist to its far end, about 4 to 7.5 m from his middle.
  for (const name of ['ClubLeft', 'ClubRight']) {
    const [near, far] = table.blows[name].line;
    assert.ok(near > 3 && near < 4.6 && far > 6.4 && far < 8, `${name} line ${near}..${far}`);
  }
  // Stones: a fist on the ground at each of the three throws.
  for (const share of table.blows.Stones.hits) {
    poseAt('Stones', share);
    const low = Math.min(fist('Left').low, fist('Right').low);
    assert.ok(low < .03, `Stones at ${share}: ${low.toFixed(3)}`);
  }
});

test('no fist goes into the ground or into his own chest in any frame', () => {
  const faults = [];
  for (const clip of gltf.animations) {
    const frames = Math.round(clip.duration * 30);
    for (let f = 0; f <= frames; f++) {
      poseAt(clip.name, Math.min(f / frames, .9999));
      for (const side of ['Left', 'Right']) {
        const { low, off } = fist(side);
        if (low < -.03) faults.push(`${clip.name} ${f} ${side}: fist ${low.toFixed(3)} under the ground`);
        if (off < .16) faults.push(`${clip.name} ${f} ${side}: fist ${off.toFixed(3)} from the spine`);
      }
    }
  }
  assert.deepEqual(faults.slice(0, 12), []);
});

test('the credits name the Watcher and the tool that makes him', async () => {
  const credits = await readFile(new URL('../CREDITS.md', import.meta.url), 'utf8');
  assert.match(credits, /public\/watcher\.glb.*Tripo Studio/);
  assert.match(credits, /public\/watcher\.glb.*tools\/watcher\.py/);
});

test('each rock is larger than its hole at the cut, and carries one gold seam', () => {
  // In the rest pose (`_rest`): every point of the skin that lies on a cut is inside the top of the rock under it.
  const info = gltf.scene.userData.watcher.pieces, stumps = root.getObjectByName('WatcherStumps');
  const rest = body.geometry.attributes._rest, piece = body.geometry.attributes._piece;
  const srest = stumps.geometry.attributes._rest, sp = stumps.geometry.attributes._piece, gold = stumps.geometry.attributes._gold;
  for (const k of [1, 2, 4]) {
    const [nx, ny, nz, level] = info.cuts[k], n = new THREE.Vector3(nx, ny, nz);
    const u = new THREE.Vector3(1, 0, 0).cross(n).normalize(), v = n.clone().cross(u), p = new THREE.Vector3();
    const flat = q => [q.dot(u), q.dot(v)];
    const top = [];
    let seam = 0;
    for (let i = 0; i < srest.count; i++) {
      if (Math.round(sp.getX(i)) !== -k) continue;
      p.fromBufferAttribute(srest, i);
      if (gold.getX(i) > .5) seam++;
      else if (p.dot(n) > level - .004) top.push(flat(p));
    }
    assert.ok(seam > 0, `the rock of place ${k} has its seam`);
    const mid = top.reduce((a, b) => [a[0] + b[0] / top.length, a[1] + b[1] / top.length], [0, 0]);
    const reach = a => Math.max(...top.map(t => { const d = [t[0] - mid[0], t[1] - mid[1]], r = Math.hypot(...d); return r * Math.cos(Math.atan2(d[1], d[0]) - a); }));
    let outside = 0, on = 0;
    for (let i = 0; i < rest.count; i++) {
      if (Math.round(piece.getX(i)) !== k) continue;
      p.fromBufferAttribute(rest, i);
      if (Math.abs(p.dot(n) - level) > .004) continue;
      on++;
      const [x, y] = flat(p), a = Math.atan2(y - mid[1], x - mid[0]);
      if (Math.hypot(x - mid[0], y - mid[1]) > reach(a)) outside++;
    }
    assert.ok(on > 10, `place ${k}: ${on} points on its cut`);
    assert.ok(outside <= on * .03, `place ${k}: ${outside} of ${on} points of its cut lie outside its rock`);
  }
});
