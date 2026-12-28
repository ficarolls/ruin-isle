import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { createCamera } from '../src/camera.js';
import { createRun } from '../src/sim.js';
import { LEVELS } from '../src/levels/index.js';
import { floor } from '../src/levels/ground.js';
import { toon } from '../src/view/light.js';
import { makeModelFoe } from '../src/view/castfoes.js';
import { eyeFor } from '../src/view/stages/isle/camera.js';
import { forestView } from '../src/view/stages/isle/forest/index.js';

// The grid depends on Antler's skinned pose. A plain land build has no antlers.
async function model(name) {
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  loader.register(() => ({ name: 'without-images', loadTexture: async () => new THREE.Texture() }));
  const file = readFileSync(new URL(`../public/${name}.glb`, import.meta.url));
  return loader.parseAsync(file.buffer.slice(file.byteOffset, file.byteOffset + file.length), '');
}
async function sleepingForest() {
  const files = {};
  for (const name of ['forest', 'antler', 'pip', 'whiteflame']) files[name] = await model(name);
  const load = THREE.TextureLoader.prototype.loadAsync;
  THREE.TextureLoader.prototype.loadAsync = async () => new THREE.Texture();
  try { return await forestView.build({ toon, phone: false }, files); }
  finally { THREE.TextureLoader.prototype.loadAsync = load; }
}

test('the returning eye clears the sleeping antlers and keeps the board in view', async () => {
  const forest = await sleepingForest(), level = LEVELS.isle;
  const run = createRun({ level: 'isle', seed: 7 });
  run.tale.phase = 'isle';
  run.lit = ['meadow'];
  level.goTo(run, 'forest', []);
  run.enemies = [];
  for (const tick of [1, 31]) { run.tick = tick; forest.update(run); }
  // Seed 7, straight walk between the recorded poses. The hand turns between 5225 and 5228.
  const h = run.hero, rig = createCamera(), cam = rig.camera;
  const place = tick => {
    run.tick = tick;
    const x = -189.95 + (tick - 5219) * 2.96 / 73, z = -234.28 + (tick - 5219) * 6 / 73;
    Object.assign(h, { x, z, px: x - .04, pz: z - .082, y: 16.5, py: 16.5, top: 16.5,
      fx: .44, fz: .9, vx: 2.4, vz: 4.89, vy: 0, air: 0, state: 'move' });
  };
  place(5208);
  rig.resize(1280, 720);
  rig.place(eyeFor(level, [forestView]), (x, z) => floor(run, x, z, h.y + .6)?.y ?? null);
  rig.reset(h);
  rig.yaw = -1.1;
  rig.turn(0, .39 - rig.pitch);
  const view = () => rig.update(run, h.x, h.y, h.z, 1 / 60, false);
  for (let i = 0; i < 40; i++) view();
  for (let tick = 5208; tick <= 5306; tick++) {
    place(tick);
    if (tick === 5227) rig.turn(rig.yaw + .41, .38 - rig.pitch);
    view();
    if (tick === 5292) {
      assert.equal(forestView.eyeBlock(-193, 15, -235, run), 'sleeper');
      assert.equal(forestView.eyeBlock(-188.75, 18, -229.5, run), '');
    }
    const chest = new THREE.Vector3(h.x, h.y + 1.2, h.z);
    assert.ok(cam.position.distanceTo(chest) > 2, `close at ${tick}`);
    cam.updateMatrixWorld();
    const feet = new THREE.Vector3(h.x, h.y, h.z).project(cam);
    assert.ok(Math.max(Math.abs(feet.x), Math.abs(feet.y)) < .96 && feet.z < 1, `feet out at ${tick}`);
  }
});

test('the sleeper keeps his turned horn in the camera grid while Tavi shows through', async () => {
  const forest = await sleepingForest(), run = createRun({ level: 'isle', seed: 7 });
  run.tale.phase = 'isle';
  run.lit = ['meadow'];
  LEVELS.isle.goTo(run, 'forest', []);
  // Wander 7 at 4810, after the glade's first half turn.
  Object.assign(run.hero, { x: -188.39, y: 14.51, z: -243.13 });
  Object.assign(run.story.antler, { since: 1, turns: 1, root: { x: -195.4, y: 9.6, z: -232, yaw: Math.PI * 2 } });
  for (const tick of [4781, 4811]) { run.tick = tick; forest.update(run); }
  forest.group.updateMatrixWorld(true);
  const antler = forest.group.getObjectByName('forest-antler');
  const [bark, turf, posts] = [1, 2, 3].map(i => antler.getObjectByName(`AntlerBody_${i}`));
  assert.ok(bark.material.userData.sightCut);
  assert.ok(!turf.material.userData.sightCut);
  assert.deepEqual([bark, turf, posts].map(o => !!o.material.userData.eyePass), [false, false, true]);
  const { uSleep } = bark.material.userData.uniforms;
  assert.equal(uSleep.value, 1);
  const eye = new THREE.Vector3(-182.954, 18.887, -238.621);
  const line = new THREE.Vector3(-188.39, 15.41, -243.13).sub(eye);
  const [horn] = new THREE.Raycaster(eye, line.normalize(), 0, 3).intersectObject(bark, false);
  assert.ok(horn);
  assert.equal(forestView.eyeBlock(...horn.point.toArray(), run), 'sleeper');
  Object.assign(run.story.antler, { mode: 'wake', clip: 'Wake', since: run.tick });
  forest.update(run);
  assert.equal(uSleep.value, 0);
  assert.equal(forestView.eyeBlock(...horn.point.toArray(), run), '');
});

test('the walking tree opens a sight line during its tell, never in the forest shots', async () => {
  const gltf = await model('mimic');
  const tree = makeModelFoe('pretender', gltf);
  const body = tree.group.getObjectByName('MimicBody');
  assert.ok(body.material.userData.sightCut);
  const { uMimic } = body.material.userData.uniforms;
  const tell = { state: 'tell', stateTicks: 60, move: 'roots' };
  for (const [flame, mode, open] of [['waiting', 'sleep', 1], ['scene', 'sleep', 0], ['taken', 'wake', 0], ['taken', 'sleep', 1]]) {
    tree.update(tell, 1 / 60, 8, { part: 'forest', story: { flame, antler: { mode } } });
    assert.equal(uMimic.value, open);
  }
});
