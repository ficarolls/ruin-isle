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
import { eyeFor } from '../src/view/stages/isle/camera.js';
import { forestView } from '../src/view/stages/isle/forest/index.js';

// The grid depends on Antler's skinned pose. A plain land build has no antlers.
async function sleepingForest() {
  const files = {}, loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  loader.register(() => ({ name: 'without-images', loadTexture: async () => new THREE.Texture() }));
  for (const name of ['forest', 'antler', 'pip', 'whiteflame']) {
    const file = readFileSync(new URL(`../public/${name}.glb`, import.meta.url));
    files[name] = await loader.parseAsync(file.buffer.slice(file.byteOffset, file.byteOffset + file.length), '');
  }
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
