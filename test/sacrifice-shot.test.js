import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { createRun, step } from '../src/sim.js';
import { sacrificePose, sacrificeShot } from '../src/view/stages/vigil/sacrifice.js';
import { SACRIFICE as S } from '../src/levels/vigil/pupil.js';

// The last sight of the Keeper (shot c2 of the sacrifice) by numbers: how large he stands in the frame.
function frameAt(seconds, aspect) {
  const run = createRun({ level: 'vigil', step: 'fall', seed: 4 });
  while (run.stepTick < seconds * 60) step(run, {});
  const camera = new THREE.PerspectiveCamera(50, aspect, .1, 1000);
  const rig = { camera, shot: { at: new THREE.Vector3(), to: new THREE.Vector3(), lens: 50 } };
  // The shot reads where it came from: give it the frames before.
  for (let t = Math.max(0, run.stepTick - 40); t <= run.stepTick; t++) sacrificeShot({ ...run, stepTick: t }, rig);
  const pose = sacrificePose(run, 0);
  camera.position.copy(rig.shot.at);
  camera.fov = rig.shot.lens;
  camera.lookAt(rig.shot.to);
  camera.updateProjectionMatrix();
  camera.updateMatrixWorld();
  const feet = new THREE.Vector3(pose.x, 0, pose.z).project(camera), head = new THREE.Vector3(pose.x, 2.2, pose.z).project(camera);
  const share = Math.abs(head.y - feet.y) / 2, far = camera.position.distanceTo(new THREE.Vector3(pose.x, 1.1, pose.z));
  const up = Math.atan2(1.1 - camera.position.y, Math.hypot(pose.x - camera.position.x, pose.z - camera.position.z)) * 180 / Math.PI;
  return { share, far, up, inside: Math.abs(head.x) < 1 && Math.abs(head.y) < 1 && Math.abs(feet.y) < 1 };
}

test('the Keeper on the edge stays large as the eye falls away: a quarter of the frame 1.6 s after the fall begins, an eighth 3.2 s after', () => {
  for (const aspect of [16 / 9, 390 / 844]) {
    // The fall's shot (c2) begins at S.near: 1.6 s and 3.2 s into it (once 9.4 s and 11 s of a 12 s scene).
    const early = frameAt(S.near / 60 + .4, aspect), late = frameAt(S.near / 60 + 2, aspect);
    assert.ok(early.inside && late.inside, `the Keeper is in the frame (${aspect.toFixed(2)})`);
    assert.ok(early.share >= .25, `early: ${early.share.toFixed(3)} of the frame high (${aspect.toFixed(2)})`);
    assert.ok(late.share >= .125, `late: ${late.share.toFixed(3)} of the frame high (${aspect.toFixed(2)})`);
    assert.ok(late.far >= 10 && late.far <= 14.5, `the eye ends ${late.far.toFixed(1)} m from him`);
    assert.ok(early.up > 18 && early.up < 40 && late.up > 18 && late.up < 40, `looking up ${early.up.toFixed(0)}°, ${late.up.toFixed(0)}°`);
  }
});

test('with reduced motion each beat of the sacrifice is one still frame: no glide, no fall with the boy', async () => {
  const run = createRun({ level: 'vigil', step: 'fall', seed: 7 }), camera = new THREE.PerspectiveCamera(50, 16 / 9);
  const rig = { camera, shot: { at: new THREE.Vector3(), to: new THREE.Vector3(), lens: 50 } };
  const beats = [[5, S.come - 5], [S.come + 5, S.given - 5], [S.given + 5, S.rise - 5], [S.hands + 5, S.push - 5], [S.push + 5, S.near - 5], [S.near + 5, S.long]];
  for (const [from, to] of beats) {
    while (run.stepTick < from) step(run);
    sacrificeShot(run, rig, true);
    const at = rig.shot.at.clone(), look = rig.shot.to.clone();
    while (run.stepTick < to && run.stepName === 'fall') step(run);
    sacrificeShot(run, rig, true);
    assert.ok(rig.shot.at.distanceTo(at) < 1e-6 && rig.shot.to.distanceTo(look) < 1e-6, `the eye moved within the beat ${from}–${to}`);
  }
});
