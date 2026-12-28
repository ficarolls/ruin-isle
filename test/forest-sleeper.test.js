import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { createCamera } from '../src/camera.js';
import { createRun, step } from '../src/sim.js';
import { BED, FLOOR, WELL } from '../src/levels/isle/forest/land.js';
import { PLACES } from '../src/levels/isle/forest/antlerPath.js';
import { makeEyeGrid } from '../src/view/eyegrid.js';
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
  const h = run.hero, st = run.story.antler;
  const antler = forest.group.getObjectByName('forest-antler');
  const [bark, turf, posts] = [1, 2, 3].map(i => antler.getObjectByName(`AntlerBody_${i}`));
  assert.ok(bark.material.userData.sightCut);
  assert.ok(turf.material.userData.sightCut);
  assert.deepEqual([bark, turf, posts].map(o => !!o.material.userData.eyePass), [false, false, true]);
  const { uSleep } = bark.material.userData.uniforms;
  assert.equal(turf.material.userData.uniforms.uSleep, uSleep);
  // Visit the well twice in one run. Each time compare both ends of the
  // sleeper and the walkable back with a fresh grid of the actual pose.
  function compare(turns) {
    forest.update(run);
    assert.equal(st.turns, turns);
    assert.equal(st.since, 0);
    forest.group.updateMatrixWorld(true);
    const fresh = makeEyeGrid({ x0: BED.x0 - 16, x1: BED.x1 + 16, z0: BED.z0 - 16, z1: BED.z1 + 16, y0: FLOOR - 8, y1: FLOOR + 24 });
    fresh.add(bark);
    fresh.add(turf);
    for (let x = -211; x <= -181; x += .5) for (let z = -242; z <= -222; z += .5) for (let y = 13; y <= 21; y += .5) {
      const why = forestView.eyeBlock(x, y, z, null, true);
      if (why === 'trunk') continue; // the wood's grid has priority
      assert.equal(why === 'sleeper', !!fresh.at(x, y, z), `turn ${turns} at ${x},${y},${z}`);
    }
  }
  function turn(turns) {
    Object.assign(h, { x: WELL.x, z: WELL.z, y: WELL.floor });
    step(run, {});
    compare(turns);
    Object.assign(h, { x: -188.39, y: 14.51, z: -243.13 });
    step(run, {});
  }
  function lookUnderHorn(side) {
    // Stop at the edge, turn both ways, then look back under the horn.
    const x = -196 + side * 9.26, y = 15.27, z = -232 - side * 9.54;
    Object.assign(h, { x, y, z, px: x, py: y, pz: z, vx: 0, vy: 0, vz: 0, state: 'idle' });
    const rig = createCamera();
    rig.resize(1280, 720);
    rig.place(eyeFor(LEVELS.isle, [forestView]), (x, z) => floor(run, x, z, y + .6)?.y ?? null);
    rig.reset(h);
    rig.turn(rig.yaw + 2.2635 - (side < 0 ? Math.PI : 0), .372 - rig.pitch);
    for (const turn of [0, Math.PI / 2, -Math.PI, Math.PI / 2]) {
      if (turn) rig.turn(turn, 0);
      for (let i = 0; i < 50; i++) {
        rig.update(run, x, y, z, 1 / 60, false);
        const eye = rig.camera.position;
        // No hero in this query: check the final eye without any grace, including the margin.
        assert.equal(forestView.eyeBlock(eye.x, eye.y, eye.z, null), '');
        assert.ok(Math.hypot(eye.x - x, eye.y - y - 1.2, eye.z - z) >= 2);
      }
    }
  }
  run.tick = 1; forest.update(run);
  run.tick = 31; compare(0);
  turn(1);
  // Wander 7 at 4810, after the glade's first half turn.
  assert.equal(uSleep.value, 1);
  const eye = new THREE.Vector3(-182.954, 18.887, -238.621);
  const line = new THREE.Vector3(-188.39, 15.41, -243.13).sub(eye);
  const [horn] = new THREE.Raycaster(eye, line.normalize(), 0, 3).intersectObject(bark, false);
  assert.ok(horn);
  assert.equal(forestView.eyeBlock(...horn.point.toArray(), run, true), 'sleeper');
  // At the stop before the hand turn (5282), the steep face of the moss
  // stands between the eye and Tavi's waist. The board top must stay solid.
  const at = new THREE.Vector3(-187.43, 17.25, -229.18), from = new THREE.Vector3(-194.21, 20.67, -230.93);
  const [lip] = new THREE.Raycaster(from, at.clone().sub(from).normalize(), 0, at.distanceTo(from)).intersectObject(turf, false);
  const [top] = new THREE.Raycaster(new THREE.Vector3(-196, 20, -232), new THREE.Vector3(0, -1, 0)).intersectObject(turf, false);
  const boardTop = turf.material.userData.uniforms.uBoardTop.value;
  assert.ok(boardTop >= run.story.board.pose.y + (PLACES.board.gap + .02));
  assert.ok(lip && lip.point.y > boardTop && lip.face.normal.y < .45);
  assert.ok(top && top.point.y < boardTop && top.face.normal.y > .9);
  assert.equal(forestView.eyeBlock(...top.point.toArray(), null, true), 'sleeper');
  lookUnderHorn(1);
  turn(2);
  assert.equal(forestView.eyeBlock(...horn.point.toArray(), run), '');
  lookUnderHorn(-1);
  assert.equal(forestView.eyeBlock(-193, 15, -235, run), 'sleeper');
  Object.assign(run.story.antler, { mode: 'wake', clip: 'Wake', since: run.tick });
  forest.update(run);
  assert.equal(uSleep.value, 0);
  assert.equal(forestView.eyeBlock(-193, 15, -235, run), '');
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
