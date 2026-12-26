import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { createRun, step } from '../src/sim.js';
import { sacrificeBeats, sacrificePose, sacrificeShot, sacrificeSubjects } from '../src/view/stages/vigil/sacrifice.js';
import { judge, judged } from '../src/view/framing.js';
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

// A shot still waiting for its acting: at most a tenth of its samples may fail, and the reason is written here.
const OPEN = { 17: 'Tavi\'s fall (lane faces): his tumble toward the eye below is still to come, so the tool\'s head for him is a guess' };

test('every shot of the ending frames what it names: whole heads inside, at its size, 80 % seen past bodies and stone, nothing within .8 m of the lens, no face under a caption, two people apart', () => {
  for (const aspect of [16 / 9, 390 / 844]) {
    const run = createRun({ level: 'vigil', step: 'fall', seed: 7 });
    const rig = { camera: { aspect }, shot: { at: new THREE.Vector3(), to: new THREE.Vector3(), lens: 50 } };
    for (const [from, to, name] of sacrificeBeats()) {
      while (run.stepTick < from) step(run);
      let n = 0, bad = 0;
      for (; run.stepTick < to && run.stepName === 'fall'; step(run), step(run)) {
        sacrificeShot(run, rig);
        const shot = sacrificeSubjects();
        // Every named beat frames what it names: a beat with no subjects is never framed (16a's line had slipped into
        // a comment, and the Keeper's face was cut on a tall phone during "Forgive me, boy. Live.").
        assert.ok(shot, `${name} at ${run.stepTick} (${aspect.toFixed(2)}): no subjects, so no framing`);
        const j = judge(rig.shot.at, rig.shot.to, rig.shot.lens, aspect, shot.subjects, shot.size, shot.bodies, shot.stone, shot.caption);
        n++;
        if (!j.ok) bad++;
        assert.ok(j.ok || OPEN[name], `${name} at ${run.stepTick} (${aspect.toFixed(2)}): ${JSON.stringify(j)}`);
      }
      if (OPEN[name]) assert.ok(bad <= n * .1, `${name} (${aspect.toFixed(2)}): ${bad} of ${n} samples fail; open: ${OPEN[name]}`);
    }
  }
});

test('with reduced motion each beat of the sacrifice is one still frame: no glide, no fall with the boy', async () => {
  const run = createRun({ level: 'vigil', step: 'fall', seed: 7 }), camera = new THREE.PerspectiveCamera(50, 16 / 9);
  const rig = { camera, shot: { at: new THREE.Vector3(), to: new THREE.Vector3(), lens: 50 } };
  const beats = [[5, S.come - 5], [S.come + 5, S.crack - 5], [S.crack + 5, S.run - 5], [S.run + 5, S.back - 5], [S.cloak + 5, S.lines.find(([, n]) => n === 'keeper')[0] - 5],
    [S.push - 40, S.push - 12], [S.over + 5, S.lights - 5], [S.lights + 5, S.sparks + 145], [S.sparks + 155, S.alone - 5], [S.alone + 5, S.long]];
  for (const [from, to] of beats) {
    while (run.stepTick < from) step(run);
    sacrificeShot(run, rig, true);
    const at = rig.shot.at.clone(), look = rig.shot.to.clone();
    while (run.stepTick < to && run.stepName === 'fall') step(run);
    sacrificeShot(run, rig, true);
    assert.ok(rig.shot.at.distanceTo(at) < 1e-6 && rig.shot.to.distanceTo(look) < 1e-6, `the eye moved within the beat ${from}–${to}`);
  }
});

// The ending looks for its eye only when the last one stops being good (the final review: 546 candidates and more on
// every refresh, 3 to 15 ms each on this PC): the candidate chosen last is judged first.
test('the ending judges few eyes: the last good choice is kept while it stays good', () => {
  for (const aspect of [16 / 9, 390 / 844]) {
    const run = createRun({ level: 'vigil', step: 'fall', seed: 7 });
    const rig = { camera: { aspect }, shot: { at: new THREE.Vector3(), to: new THREE.Vector3(), lens: 50 } };
    const before = judged.count;
    for (let i = 0; i < 2822 && run.stepName === 'fall'; i++) { sacrificeShot(run, rig); step(run); }
    const n = judged.count - before;
    assert.ok(n < 25000, `${aspect.toFixed(2)}: ${n} eyes judged in the ending`);
  }
});

