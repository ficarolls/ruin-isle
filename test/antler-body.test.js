import assert from 'node:assert/strict';
import { readFile, stat } from 'node:fs/promises';
import test from 'node:test';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { CLIPS, PLACES, sample } from '../src/levels/isle/forest/antlerPath.js';

// Old Antler, guardian of the forest (four-fires, lane isle-cast-2): public/antler.glb and the rules' numbers
// src/levels/isle/forest/antlerPath.js come out of one build (tools/antler.py with tools/antler_motion.py). The hero
// walks on his back, so the drawn back and the rules' board must agree in every frame of every clip.
const FILE = new URL('../public/antler.glb', import.meta.url);
// Every motion a rule of his fight or the forest's story names (world.md, the lane brief, isle-forest's list).
const NAMES = ['Sleep', 'Wake', 'Idle', 'Walk', 'TurnL', 'TurnR', 'Buck', 'ThrowOff', 'Rake', 'Stomp', 'Sweep', 'ChargeWind',
  'Charge', 'Roots', 'Burn', 'Shiver', 'Flinch', 'Run', 'Tired', 'Knee', 'Kneel', 'Healed', 'LieDown', 'Rest'];
// He alone may spend 18 000 triangles (the driver, 2026-12-26): his back is a place one stands on, 2 m from the eye.
const LIMIT = { bytes: 1.6e6, triangles: 18000 };

/** The file without its pictures: Node has nothing to decode them with. */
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
const root = gltf.scene, info = root.userData.antler, tall = info.tall;
// One skin, three primitives (the scan, the turf, the props): glTF gives each its own mesh in three.js.
const parts = {};
root.traverse(o => { if (o.isSkinnedMesh) parts[o.material.name] = o; });
const turf = parts.Turf, props = parts.Props, scan = Object.entries(parts).find(([n]) => n !== 'Turf' && n !== 'Props')[1];
const clips = Object.fromEntries(gltf.animations.map(c => [c.name, c]));
const mixer = new THREE.AnimationMixer(root);
let action = null;
function poseAt(name, seconds) {
  action?.stop();
  action = mixer.clipAction(clips[name]);
  action.play();
  action.time = Math.min(seconds, clips[name].duration - 1e-4);
  mixer.update(0);
  root.updateMatrixWorld(true);
}
/** A drawn point in metres, the rules' frame (x ahead, y up, z to his right). */
const at = new THREE.Vector3();
const point = (mesh, i) => mesh.getVertexPosition(i, at).applyMatrix4(mesh.matrixWorld).multiplyScalar(tall).toArray();

test('the file is light: at most 1.6 MB and 18 000 triangles, one skin, three materials', async () => {
  const bytes = (await stat(FILE)).size, meshes = Object.values(parts);
  const triangles = meshes.reduce((n, m) => n + m.geometry.index.count / 3, 0);
  console.log(`antler.glb: ${(bytes / 1e6).toFixed(2)} MB, ${triangles} triangles, materials ${Object.keys(parts)}`);
  assert.ok(bytes <= LIMIT.bytes, `${bytes} bytes`);
  assert.ok(triangles <= LIMIT.triangles, `${triangles} triangles`);
  assert.equal(meshes.length, 3);
  assert.ok(turf && props && scan);
  assert.equal(new Set(meshes.map(m => m.skeleton)).size, 1, 'one skeleton');
});

test('every motion the rules name is in the file and in the numbers, with the same length; he is about 17.5 m tall', () => {
  for (const name of NAMES) {
    assert.ok(clips[name], `glb has ${name}`);
    assert.ok(CLIPS[name], `antlerPath has ${name}`);
    assert.ok(Math.abs(clips[name].duration - CLIPS[name].seconds) < .05, `${name}: ${clips[name].duration} s against ${CLIPS[name].seconds}`);
  }
  assert.ok(tall > 16 && tall < 19, `tall ${tall}`);
  for (const [name, b] of Object.entries(info.blows)) {
    assert.ok(0 < b.hit && b.hit <= b.done && b.done <= b.end && b.end <= 1, `${name} ${JSON.stringify(b)}`);
    assert.deepEqual(CLIPS[name].blow, [b.hit, b.done], name);
  }
});

test('the drawn back stays within the promised gap of the rules\' board over the walkable part, in every clip', () => {
  // Points of the turf's top whose rest place lies on the walkable rounded rectangle; and none of the walkable board
  // without such points near it (a hole in the drawn top would be a floor without a picture).
  poseAt('Idle', 0);
  const rest = sample('Idle', 0).board, [hu, hw] = PLACES.board.half, r = PLACES.board.corner;
  const inside = (u, w) => {
    const qu = Math.abs(u) - (hu - r), qw = Math.abs(w) - (hw - r);
    return Math.hypot(Math.max(qu, 0), Math.max(qw, 0)) + Math.min(Math.max(qu, qw), 0) - r <= -.05;
  };
  const top = [];
  for (let i = 0; i < turf.geometry.attributes.position.count; i++) {
    const p = point(turf, i);
    // The top of the mat only: the tongues tucked under an overhanging corner lie far below it and nobody sees them.
    if (inside(p[0] - rest[0], p[2] - rest[2]) && Math.abs(p[1] - rest[1]) <= PLACES.board.gap + .05) top.push(i);
  }
  assert.ok(top.length > 100, `${top.length} turf points on the board`);
  const tops = top.map(i => point(turf, i));
  for (let u = -hu; u <= hu; u += 1) {
    for (let w = -hw; w <= hw; w += 1) {
      if (!inside(u, w)) continue;
      const near = tops.some(p => Math.hypot(p[0] - rest[0] - u, p[2] - rest[2] - w) < 1.1);
      assert.ok(near, `no drawn moss on the board near (${u}, ${w})`);
    }
  }
  let worst = 0, where = '';
  for (const name of NAMES) {
    const c = CLIPS[name];
    for (let s = 0; s <= 1.0001; s += .125) {
      const t = s * c.seconds;
      poseAt(name, t);
      const b = sample(name, t).board;
      const [x, y, z, yaw, pitch, roll] = b;
      // The board's up after Ry(yaw) Rz(pitch) Rx(roll), and its distance to each point.
      const up = new THREE.Vector3(0, 1, 0).applyEuler(new THREE.Euler(roll, yaw, pitch, 'YZX'));
      for (const i of top) {
        const p = point(turf, i), d = Math.abs((p[0] - x) * up.x + (p[1] - y) * up.y + (p[2] - z) * up.z);
        if (d > worst) { worst = d; where = `${name} at ${t.toFixed(2)} s`; }
      }
    }
  }
  console.log(`antler board: worst gap ${worst.toFixed(3)} m (${where}), promised ${PLACES.board.gap} m`);
  assert.ok(worst <= PLACES.board.gap + .02, `${worst.toFixed(3)} m in ${where}`);
});

test('each hoof stands where the rules say, in every clip', () => {
  const hooves = PLACES.legs.map(k => root.getObjectByName(`Hoof${k}`));
  let worst = 0, where = '';
  for (const name of NAMES) {
    const c = CLIPS[name];
    for (let s = 0; s <= 1.0001; s += .1) {
      const t = s * c.seconds;
      poseAt(name, t);
      const want = sample(name, t).hooves;
      hooves.forEach((bone, k) => {
        // The hoof bone's head is the ankle, 0.9 m over the sole the rules read.
        const p = bone.getWorldPosition(new THREE.Vector3()).multiplyScalar(tall);
        const d = Math.hypot(p.x - want[k][0], p.y - .9 - want[k][1], p.z - want[k][2]);
        if (d > worst) { worst = d; where = `${PLACES.legs[k]} in ${name} at ${t.toFixed(2)} s`; }
      });
    }
  }
  console.log(`antler hooves: worst ${worst.toFixed(3)} m (${where})`);
  assert.ok(worst < .25, `${worst.toFixed(3)} m: ${where}`);
  for (const k of PLACES.legs) assert.ok(CLIPS.Walk.contacts[k].length >= 1, `${k} stands in Walk`);
});

test('the board tilts less than 6 degrees wherever the hero should stand on it', () => {
  for (const name of ['Sleep', 'Wake', 'Idle', 'Walk', 'TurnL', 'TurnR', 'Rake', 'Burn', 'Shiver', 'Flinch', 'LieDown', 'Rest']) {
    assert.ok(CLIPS[name].tilt < 6, `${name} tilts ${CLIPS[name].tilt} degrees`);
  }
});

test('the three root-spines and their stumps are closed pieces', () => {
  const piece = props.geometry.attributes._piece, index = props.geometry.index, pos = props.geometry.attributes.position;
  const key = i => [pos.getX(i), pos.getY(i), pos.getZ(i)].map(v => Math.round(v * 1e5)).join(',');
  for (const k of [1, 2, 3, -1, -2, -3]) {
    const edges = new Map();
    let faces = 0;
    for (let t = 0; t < index.count; t += 3) {
      const v = [index.getX(t), index.getX(t + 1), index.getX(t + 2)];
      if (Math.round(piece.getX(v[0])) !== k) continue;
      faces++;
      for (let e = 0; e < 3; e++) {
        const a = key(v[e]), b = key(v[(e + 1) % 3]), id = a < b ? a + '|' + b : b + '|' + a;
        edges.set(id, (edges.get(id) ?? 0) + 1);
      }
    }
    assert.ok(faces > 8, `piece ${k} has ${faces} faces`);
    const open = [...edges.values()].filter(n => n !== 2).length;
    assert.equal(open, 0, `piece ${k}: ${open} edges not shared by exactly two faces`);
  }
});

test('the credits name him, Tripo and his tool', async () => {
  const credits = await readFile(new URL('../CREDITS.md', import.meta.url), 'utf8');
  assert.match(credits, /public\/antler\.glb.*Tripo Studio/);
  assert.match(credits, /public\/antler\.glb.*tools\/antler\.py/);
});
