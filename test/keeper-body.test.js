import assert from 'node:assert/strict';
import { readFile, stat } from 'node:fs/promises';
import test from 'node:test';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';

const FILE = new URL('../public/keeper.glb', import.meta.url);
const WEAPONS = { KeeperSword: [-.085, .465], KeeperSpear: [-.24, .83], KeeperHammer: [-.24, .405] };   // grip to the ends, along +Y
const CHAINS = ['FR', 'R', 'B', 'L', 'FL'];

/** The Keeper's file without its picture: Node has nothing to decode one with. */
async function keeperFile() {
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

const gltf = await keeperFile();
const root = gltf.scene, named = name => root.getObjectByName(name);
const table = root.userData.keeper;

test('the file is small: at most 2.5 MB and 40 000 triangles', async () => {
  const bytes = (await stat(FILE)).size;
  let triangles = 0;
  root.traverse(o => { if (o.isMesh) triangles += (o.geometry.index?.count ?? o.geometry.attributes.position.count) / 3; });
  console.log(`keeper.glb: ${(bytes / 1e6).toFixed(2)} MB, ${triangles} triangles`);
  assert.ok(bytes <= 2.5e6, `${bytes} bytes`);
  assert.ok(triangles <= 40000, `${triangles} triangles`);
});

test('the parts the game addresses are there: body, cape and its chains, weapons, blade, glow masks, blow table', () => {
  const body = named('KeeperBody'), cape = named('Cape');
  assert.ok(body?.isSkinnedMesh && cape?.isSkinnedMesh, 'body and cape are skinned meshes');
  assert.equal(body.skeleton.bones.length, cape.skeleton.bones.length);
  for (const side of CHAINS) for (let i = 0; i < 5; i++) assert.ok(named(`Cape${side}${i}`)?.isBone, `Cape${side}${i}`);
  const hand = named('mixamorigRightHand');
  for (const name of Object.keys(WEAPONS)) {
    let o = named(name);
    assert.ok(o, name);
    while (o && o !== hand) o = o.parent;
    assert.equal(o, hand, `${name} hangs from the right hand`);
  }
  assert.ok(named('KeeperBlade')?.isMesh);
  for (const mask of ['_hair', '_lava']) {
    const values = body.geometry.attributes[mask];
    assert.ok(values, mask);
    let lit = 0;
    for (let i = 0; i < values.count; i++) if (values.getX(i) > .5) lit++;      // read through getX: the file may store it quantized
    assert.ok(lit > 50 && lit < values.count / 4, `${mask}: ${lit} of ${values.count}`);
  }
  const clips = new Set(gltf.animations.map(a => a.name));
  for (const name of ['Idle', 'Run', 'Dash', 'JumpStart', 'JumpIdle', 'JumpLand', 'Hit', 'Down']) assert.ok(clips.has(name), name);
  for (const [name, b] of Object.entries(table.blows)) {
    assert.ok(clips.has(name), name);
    assert.ok(0 <= b.hit && b.hit <= b.done && b.done <= b.end && b.end <= 1, `${name}: ${JSON.stringify(b)}`);
    assert.ok(b.weapon === null || b.weapon in WEAPONS, name);
  }
  assert.equal(table.height, 2.2);
});

test('the cloak is one whole closed cloth: every edge joins two faces, no slits, no holes, no loose pieces', () => {
  const geometry = named('Cape').geometry, position = geometry.attributes.position, index = geometry.index;
  // The file splits a corner where its normals or colours part; the same place is the same corner.
  const ids = new Map(), id = i => {
    const key = [position.getX(i), position.getY(i), position.getZ(i)].map(x => Math.round(x * 1e5)).join(',');
    if (!ids.has(key)) ids.set(key, ids.size);
    return ids.get(key);
  };
  const edges = new Map(), links = new Map();
  for (let t = 0; t < index.count; t += 3) {
    const c = [0, 1, 2].map(k => id(index.getX(t + k)));
    for (let k = 0; k < 3; k++) {
      const a = c[k], b = c[(k + 1) % 3], key = a < b ? `${a} ${b}` : `${b} ${a}`;
      edges.set(key, (edges.get(key) ?? 0) + 1);
      for (const [x, y] of [[a, b], [b, a]]) (links.get(x) ?? links.set(x, []).get(x)).push(y);
    }
  }
  const open = [...edges.values()].filter(n => n !== 2).length;
  const seen = new Set([0]), stack = [0];
  while (stack.length) for (const o of links.get(stack.pop())) if (!seen.has(o)) { seen.add(o); stack.push(o); }
  console.log(`cloak: ${index.count / 3} triangles, ${ids.size} corners, ${open} edges not shared by two faces`);
  assert.equal(open, 0, 'edges not shared by exactly two faces');
  assert.equal(seen.size, ids.size, 'the cloak is one piece');
});

test('in every frame of every clip the arms and the weapon in hand stay out of the back of the cape and the weapon out of the head', () => {
  const cape = named('Cape');
  // faces: what an arm must not cross; solid: that and the front wings, which nothing pushes off a weapon.
  const index = cape.geometry.index, faces = [], solid = [];
  // The top of the cloak, under the mantle, is held by the chest as the back is: an arm through it is an arm through
  // the body, which the clips answer for, not the cloth. What swings is checked.
  const chest = cape.skeleton.bones.indexOf(named('mixamorigSpine2')), joints = cape.geometry.attributes.skinIndex, shares = cape.geometry.attributes.skinWeight;
  const held = i => { let w = 0; for (let k = 0; k < 4; k++) if (joints.getComponent(i, k) === chest) w += shares.getComponent(i, k); return w > .4; };
  // The cloak's two front wings hang behind the arms over the shoulders; the game's cloth pushes them back from an arm
  // that swings into them (src/view/hero.js, CAPE_HANG.keeper.wings), as it does the whole cape here at its made shape.
  // The back between them must stay clear of the clips' arms.
  const wing = new Set(cape.skeleton.bones.flatMap((b, i) => /^Cape(FL|FR)\d$/.test(b.name) ? [i] : []));
  const winged = i => { let w = 0; for (let k = 0; k < 4; k++) if (wing.has(joints.getComponent(i, k))) w += shares.getComponent(i, k); return w > .5; };
  for (let t = 0; t < index.count; t += 3) {
    const face = [index.getX(t), index.getX(t + 1), index.getX(t + 2)];
    if (face.some(held)) continue;
    solid.push(face);
    if (!face.every(winged)) faces.push(face);
  }
  const mixer = new THREE.AnimationMixer(root), ray = new THREE.Ray(), hit = new THREE.Vector3();
  const at = name => named(`mixamorig${name}`).getWorldPosition(new THREE.Vector3());
  const faults = [];
  for (const clip of gltf.animations) {
    const weapon = clip.name in table.blows ? table.blows[clip.name].weapon : 'KeeperSword';
    const action = mixer.clipAction(clip);
    mixer.stopAllAction();
    action.play();
    const frames = Math.round(clip.duration * 30);
    for (let f = 0; f <= frames; f++) {
      mixer.setTime(f / 30);
      root.updateMatrixWorld(true);
      const places = new Map();
      const place = i => places.get(i) ?? places.set(i, cape.getVertexPosition(i, new THREE.Vector3()).applyMatrix4(cape.matrixWorld)).get(i);
      const crosses = (from, to, list = faces) => {
        ray.origin.copy(from);
        ray.direction.subVectors(to, from).normalize();
        const length = from.distanceTo(to);
        return list.some(([a, b, c]) => ray.intersectTriangle(place(a), place(b), place(c), false, hit) && hit.distanceTo(from) < length);
      };
      const rods = [];
      for (const side of ['Left', 'Right']) {
        const shoulder = at(`${side}Arm`), elbow = at(`${side}ForeArm`), wrist = at(`${side}Hand`);
        rods.push([`${side} arm`, shoulder.lerp(elbow, .45), elbow], [`${side} forearm`, elbow, wrist]);
      }
      if (weapon) {
        const w = named(weapon), [low, high] = WEAPONS[weapon];
        // The file turns each node to +Y up: the weapon's shaft, +Y in Blender, is its node's -Z here.
        const a = w.localToWorld(new THREE.Vector3(0, 0, -low)), b = w.localToWorld(new THREE.Vector3(0, 0, -high));
        rods.push([weapon, a, b]);
        const centre = at('Head').add(new THREE.Vector3(0, .05, 0)), close = new THREE.Line3(a, b).closestPointToPoint(centre, true, new THREE.Vector3());
        if (close.distanceTo(centre) < .05) faults.push(`${clip.name} frame ${f}: ${weapon} in the head`);
      }
      for (const [name, from, to] of rods) if (crosses(from, to, name === weapon ? solid : faces)) faults.push(`${clip.name} frame ${f}: ${name} through the cape`);
    }
  }
  assert.deepEqual(faults, []);
});
