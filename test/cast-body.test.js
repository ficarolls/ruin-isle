import assert from 'node:assert/strict';
import { readFile, stat } from 'node:fs/promises';
import test from 'node:test';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';

// The island's people and beasts (four-fires, lane isle-cast): their files, limits, the motions their rules name, props.
// The Stone Watcher has his own test (watcher-body.test.js).
const CAST = {
  granny: { kind: 'person', clips: ['Idle', 'Talk', 'Shoo', 'Huff'], tall: [1.3, 1.6] },
  orrin: { kind: 'person', clips: ['Idle', 'Talk', 'Laugh', 'Welcome', 'Teach', 'Spark'], props: ['OrrinSword'], tall: [1.7, 1.9] },
  nib: { kind: 'person', clips: ['Idle', 'Hide', 'Peek', 'Wave', 'Run'], eyes: true, tall: [.8, 1.1] },
  slasher: { kind: 'small', clips: ['Idle', 'Walk', 'Slash', 'Bash', 'Hurt', 'Thrown', 'Death'], props: ['SlasherSickle'], tall: [1.7, 2.1], blows: ['Slash', 'Bash'] },
  flick: { kind: 'flick', bodies: 2, materials: 2, clips: ['Idle', 'Laugh', 'Angry', 'Scared', 'Sad', 'Proud', 'ProudBlaze', 'Beam', 'Shrink'], tall: [.08, .2], rig: 'own' },
  whiteflame: { kind: 'flick', bodies: 2, materials: 2, clips: ['Idle', 'Peek', 'StepOut', 'LookOver', 'TurnBack', 'Bow', 'IntoBlade'], tall: [.4, .6], rig: 'own' },
  blot: { kind: 'small', clips: ['Idle', 'Hop', 'Bite', 'Slam', 'Hurt', 'Thrown', 'Death'], tall: [.6, 1], rig: 'none', blows: ['Bite', 'Slam'], leaps: ['Slam', .52] },
  goat: { kind: 'big', clips: ['Idle', 'Graze', 'Look', 'Trot', 'Butt', 'Chew'], tall: [1, 1.3], rig: 'none', blows: ['Butt'] },
  // The Tusker alone may spend 6 000 triangles: at most two of him ever stand on the screen (build.md rule 17).
  pip: { kind: 'person', clips: ['Statue', 'Wake', 'Idle', 'Talk', 'Shh', 'Giggle', 'Hide', 'Run'], tall: [.9, 1.2] },
  thornling: { kind: 'small', clips: ['Idle', 'Walk', 'RollWind', 'Roll', 'Burst', 'Hurt', 'Thrown', 'Death'], tall: [.5, .9], rig: 'none', eyes: true, blows: ['Burst'], ownBody: true },
  mimic: { kind: 'big', clips: ['Tree', 'Wake', 'Idle', 'Walk', 'Freeze', 'Cross', 'Sweep', 'Hurt', 'Thrown', 'Death'], tall: [5.5, 7.5], blows: ['Cross', 'Sweep'], eyes: true },
  'villager-heart': { kind: 'villager', key: 'heart', tool: 'heart', rest: 'wait', clips: ['stone', 'wait', 'greet'], tall: [1.7, 1.9] },
  'villager-warmer': { kind: 'villager', key: 'warmer', tool: 'warmer', rest: 'warm', clips: ['stone', 'warm', 'greet'], tall: [1.55, 1.75] },
  'villager-child': { kind: 'villager', key: 'child', tool: 'child', rest: 'look', clips: ['stone', 'look', 'run', 'roll'], tall: [1, 1.2] },
  listener: { kind: 'guardian', bodies: 2, materials: 2, clips: ['Sleep', 'Rest', 'Wake', 'WalkSoft', 'Charge', 'Sweep', 'Beam', 'Hurt', 'Tired', 'Knee', 'Healed', 'Snap', 'Listen', 'Shake', 'Face'], tall: [4.6, 5.6], rig: 'none', rest: 'Rest', top: 1.9, blows: ['Sweep', 'Beam', 'Snap'] },
  dorn: { kind: 'person', clips: ['Statue', 'Wake', 'Idle', 'Talk', 'Salute', 'Laugh', 'Walk'], tall: [1.5, 1.7] },
  ringer: { kind: 'small', clips: ['Idle', 'Fly', 'Cry', 'Dive', 'Hurt', 'Thrown', 'Death'], tall: [.7, 1.1], rig: 'none', blows: ['Cry', 'Dive'], ownBody: true },
  digger: { kind: 'big', clips: ['Idle', 'Walk', 'Dive', 'Rise', 'Swipe', 'Slam', 'Hurt', 'Thrown', 'Death'], tall: [1.2, 1.6], rig: 'none', eyes: true, blows: ['Swipe', 'Slam'], ownBody: true },
  tide: { kind: 'guardian', bodies: 2, materials: 2, clips: ['Swim', 'Coil', 'Tell', 'BurstUp', 'MouthOpen', 'Bite', 'Hurt', 'Lift', 'Healed'], tall: [8, 14], rig: 'none', rest: 'Coil', top: 1.2, eyes: true, blows: ['BurstUp', 'Bite'] },
  crab: { kind: 'big', clips: ['Idle', 'Walk', 'Guard', 'Smash', 'Snip', 'Bash', 'Hurt', 'Thrown', 'Death'], tall: [1.6, 2.0], rig: 'none', eyes: true, blows: ['Smash', 'Snip'] },
  drowned: { kind: 'big', clips: ['Idle', 'Walk', 'Lure', 'Swing', 'Pull', 'Hurt', 'Thrown', 'Death'], tall: [1.9, 2.3], top: 1.6, eyes: true, blows: ['Swing', 'Pull'] },
  mirel: { kind: 'person', clips: ['Statue', 'Wake', 'Idle', 'Talk', 'Point', 'Laugh', 'Walk'], tall: [1.6, 1.9] },
  tusker: { kind: 'big', triangles: 6000, clips: ['Idle', 'Walk', 'Run', 'Charge', 'Gore', 'Hurt', 'Thrown', 'Death'], tall: [1.2, 1.8], rig: 'none', blows: ['Charge', 'Gore'] }
};
const LIMITS = { flick: { bytes: 700e3, triangles: 8000 }, person: { bytes: 700e3, triangles: 8000 }, small: { bytes: 300e3, triangles: 1500 }, villager: { bytes: 500e3, triangles: 4000, bones: 40 }, guardian: { bytes: 1.6e6, triangles: 15000 }, big: { bytes: 300e3, triangles: 3000 } };

/** A file without its picture: Node has nothing to decode one with. */
async function load(name) {
  const file = await readFile(new URL(`../public/${name}.glb`, import.meta.url)), size = file.readUInt32LE(12);
  const gltf = JSON.parse(file.toString('utf8', 20, 20 + size));
  delete gltf.images; delete gltf.textures; delete gltf.samplers;
  gltf.materials = gltf.materials.map(({ name: n }) => ({ name: n }));
  let text = JSON.stringify(gltf);
  text += ' '.repeat((4 - Buffer.byteLength(text) % 4) % 4);
  const json = Buffer.from(text), rest = file.subarray(20 + size), head = Buffer.alloc(20);
  head.writeUInt32LE(0x46546C67, 0); head.writeUInt32LE(2, 4); head.writeUInt32LE(20 + json.length + rest.length, 8);
  head.writeUInt32LE(json.length, 12); head.writeUInt32LE(0x4E4F534A, 16);
  const all = Buffer.concat([head, json, rest]);
  return new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(all.buffer.slice(all.byteOffset, all.byteOffset + all.length), '');
}

const credits = await readFile(new URL('../CREDITS.md', import.meta.url), 'utf8');

for (const [name, want] of Object.entries(CAST)) {
  const gltf = await load(name), root = gltf.scene, limit = { ...LIMITS[want.kind], ...(want.triangles && { triangles: want.triangles }) };

  test(`${name}: light enough, its skinned bodies and materials as few as it needs`, async () => {
    const bytes = (await stat(new URL(`../public/${name}.glb`, import.meta.url))).size;
    let triangles = 0, bodies = 0;
    const materials = new Set();
    root.traverse(o => {
      if (!o.isMesh) return;
      triangles += (o.geometry.index?.count ?? o.geometry.attributes.position.count) / 3;
      materials.add(o.material.name);
      if (o.isSkinnedMesh) bodies++;
    });
    console.log(`${name}.glb: ${(bytes / 1e3).toFixed(0)} KB, ${triangles} triangles`);
    assert.ok(bytes <= limit.bytes, `${bytes} bytes`);
    assert.ok(triangles <= limit.triangles, `${triangles} triangles`);
    assert.equal(bodies, want.bodies ?? 1);
    assert.equal(materials.size, want.materials ?? 1);
    if (limit.bones) {
      let body;
      root.traverse(o => { if (o.isSkinnedMesh) body = o; });
      assert.ok(body.skeleton.bones.length <= limit.bones, `${body.skeleton.bones.length} bones`);
    }
  });

  test(`${name}: every motion its rules name, its props, its height`, () => {
    const clips = new Set(gltf.animations.map(a => a.name));
    for (const clip of want.clips) assert.ok(clips.has(clip), clip);
    for (const prop of want.props ?? []) assert.ok(root.getObjectByName(prop)?.isMesh, prop);
    const tall = root.userData[want.key ?? name]?.tall;
    assert.ok(tall >= want.tall[0] && tall <= want.tall[1], `tall ${tall}`);
    for (const blow of want.blows ?? []) {
      const b = root.userData[want.key ?? name].blows?.[blow];
      assert.ok(b && 0 < b.hit && b.hit <= b.done && b.done <= b.end && b.end < 1, `${blow} ${JSON.stringify(b)}`);
    }
    if (want.eyes) {
      let body;
      root.traverse(o => { if (o.isSkinnedMesh) body = o; });
      assert.ok(body.geometry.attributes._eyes, '_eyes');
    }
    if (want.kind === 'villager') for (const bone of ['mixamorigLids']) assert.ok(root.getObjectByName(bone)?.isBone, bone);
  });

  test(`${name}: in its rest clip it stands on the ground, 1 tall, looking down +X`, () => {
    const mixer = new THREE.AnimationMixer(root);
    mixer.clipAction(gltf.animations.find(a => a.name === (want.rest ?? 'Idle'))).play();
    mixer.update(0);
    root.updateMatrixWorld(true);
    const bodies = [];
    root.traverse(o => { if (o.isSkinnedMesh) bodies.push(o); });   // every skinned body (the Listener's parts are a second)
    const box = new THREE.Box3(), at = new THREE.Vector3();
    for (const body of bodies) {
      for (let i = 0; i < body.geometry.attributes.position.count; i += 3) box.expandByPoint(body.getVertexPosition(i, at).applyMatrix4(body.matrixWorld));
    }
    assert.ok(Math.abs(box.min.y) < .05, `feet at ${box.min.y}`);
    assert.ok(box.max.y > .8 && box.max.y < (want.top ?? 1.15), `top at ${box.max.y}`);   // top: what stands over her (the Listener's ears)
    if (want.rig === 'none') return;                     // four legs, no arms to tell left from right
    const left = root.getObjectByName(want.rig === 'own' ? 'ArmL' : 'mixamorigLeftArm').getWorldPosition(new THREE.Vector3());
    assert.ok(left.z < 0, 'its left arm is on its left: glTF +Z is the figure\'s right when it looks down +X');
  });

  if (want.leaps) test(`${name}: in ${want.leaps[0]} it leaves the ground upward, not sideways`, () => {
    const mixer = new THREE.AnimationMixer(root), clip = gltf.animations.find(a => a.name === want.leaps[0]);
    const action = mixer.clipAction(clip);
    action.play();
    action.time = want.leaps[1] * clip.duration;
    mixer.update(0);
    root.updateMatrixWorld(true);
    const at = root.getObjectByName('Root').getWorldPosition(new THREE.Vector3());
    assert.ok(at.y > .3 && Math.abs(at.z) < .1, `root at ${at.toArray().map(v => v.toFixed(2))}`);
  });

  test(`${name}: the credits name it and its tool`, () => {
    if (!want.ownBody) assert.match(credits, new RegExp(`public/${name}\\.glb.*Tripo Studio`));
    assert.match(credits, new RegExp(`public/${name}\\.glb.*tools/${want.tool ?? name}\\.py`));
  });
}
