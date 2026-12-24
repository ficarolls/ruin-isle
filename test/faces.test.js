import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { faces, FEELINGS, makeFace, speakLine } from '../src/view/face.js';
import { makeKingFace } from '../src/view/king.js';
import { toon } from '../src/view/light.js';

// The smallest stand-in for a hero: a skinned body of a few points on a Mixamo-named skeleton, its head at the top.
function standIn(prefix = 'mixamorig') {
  const names = ['Hips', 'Spine2', 'Neck', 'Head', 'LeftHand', 'RightHand'];
  const bones = names.map(n => Object.assign(new THREE.Bone(), { name: prefix + n }));
  bones[1].position.y = .5; bones[2].position.y = .25; bones[3].position.y = .08; bones[4].position.set(.3, .1, 0); bones[5].position.set(-.3, .1, 0);
  bones[0].add(bones[1]); bones[1].add(bones[2], bones[4], bones[5]); bones[2].add(bones[3]);
  const geometry = new THREE.BufferGeometry();
  const points = [0, 0, 0, .1, .9, .1, -.1, .9, .1, 0, 1, 0];
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
  geometry.setAttribute('skinIndex', new THREE.Uint16BufferAttribute([0, 0, 0, 0, 3, 0, 0, 0, 3, 0, 0, 0, 3, 0, 0, 0], 4));
  geometry.setAttribute('skinWeight', new THREE.Float32BufferAttribute([1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0], 4));
  const body = new THREE.SkinnedMesh(geometry, toon({ key: 'stand-in' }));
  const model = new THREE.Group();
  model.add(bones[0], body);
  model.updateMatrixWorld(true);
  body.bind(new THREE.Skeleton(bones));
  return { model, body, bones: Object.fromEntries(bones.map(b => [b.name.replace(prefix, ''), b])) };
}

async function facesScene() {
  const data = readFileSync(new URL('../public/faces.glb', import.meta.url));
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  return (await loader.parseAsync(data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength), '')).scene;
}

test('the faces of Tavi, the Keeper and the King live together: feel, look, speak, crack and go without a fault', async () => {
  for (const key of Object.keys(faces.live)) delete faces.live[key];
  const scene = await facesScene();
  const made = {};
  for (const who of ['tavi', 'keeper']) {
    const hero = standIn();
    made[who] = { ...hero, face: makeFace(scene, hero.model, hero.body, who) };
    assert.ok(made[who].face, `no face for ${who}`);
  }
  const king = standIn();
  const kingFace = makeKingFace(king.body, king.bones, king.body.material);
  assert.ok(kingFace && faces.live.king === kingFace, 'the King has no face entry');
  // Stand them near each other, as in the farewell, so each face looks for the others.
  made.keeper.model.position.set(.8, 0, 0); king.model.position.set(0, 0, -3);
  for (const m of [made.tavi.model, made.keeper.model, king.model]) m.updateMatrixWorld(true);
  const all = [made.tavi.face, made.keeper.face, kingFace];
  for (const name of Object.keys(FEELINGS)) {
    made.tavi.face.feel(name, 1);
    made.keeper.face.feel(name, .6);
    for (const face of all) { face.update(1 / 60); face.pose?.(); }
  }
  made.tavi.face.lookAt(faces.live.king.mesh);              // what tavi.js does before the chin turns
  speakLine('look', 'keeper');
  speakLine('over', 'king');
  kingFace.want.crack = 1;
  for (let i = 0; i < 120; i++) for (const face of all) { face.update(1 / 60); face.pose?.(); }
  kingFace.want.crack = 0;
  for (const face of all) { face.update(1 / 60); face.dispose(); }
});
