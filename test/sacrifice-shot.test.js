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

test('falling with Tavi the eye looks up at the Keeper on the edge, small against the King, and keeps him in the frame', () => {
  for (const aspect of [16 / 9, 390 / 844]) {
    const early = frameAt(S.over / 60 + .6, aspect), late = frameAt(S.claws / 60 + .5, aspect);
    assert.ok(early.inside && late.inside, `the Keeper is in the frame (${aspect.toFixed(2)})`);
    assert.ok(late.share > .04 && late.share < .4, `small against the sky: ${late.share.toFixed(3)} of the frame high (${aspect.toFixed(2)})`);
    assert.ok(early.up > 15 && late.up > 15 && late.up < 75, `looking up ${early.up.toFixed(0)}°, ${late.up.toFixed(0)}°`);
  }
});

test('with reduced motion each beat of the sacrifice is one still frame: no glide, no fall with the boy', async () => {
  const run = createRun({ level: 'vigil', step: 'fall', seed: 7 }), camera = new THREE.PerspectiveCamera(50, 16 / 9);
  const rig = { camera, shot: { at: new THREE.Vector3(), to: new THREE.Vector3(), lens: 50 } };
  const beats = [[5, S.come - 5], [S.come + 5, S.crack - 5], [S.crack + 5, S.run - 5], [S.run + 5, S.back - 5], [S.cloak + 5, S.lines.find(([, n]) => n === 'keeper')[0] - 5],
    [S.push - 40, S.push - 8], [S.over + 5, S.lights - 5], [S.lights + 5, S.sparks + 115], [S.sparks + 125, S.alone - 5], [S.alone + 5, S.long]];
  for (const [from, to] of beats) {
    while (run.stepTick < from) step(run);
    sacrificeShot(run, rig, true);
    const at = rig.shot.at.clone(), look = rig.shot.to.clone();
    while (run.stepTick < to && run.stepName === 'fall') step(run);
    sacrificeShot(run, rig, true);
    assert.ok(rig.shot.at.distanceTo(at) < 1e-6 && rig.shot.to.distanceTo(look) < 1e-6, `the eye moved within the beat ${from}–${to}`);
  }
});
