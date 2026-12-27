// Review gw-r2 Low 16 (26 Dec): the gait tool fell back to public/guardian.glb, which has no rig, and then broke on
// an undefined rig. It now names what is missing.
import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { bake, loadBody } from '../tools/guardian_gait.mjs';

test('the gait tool needs the body file and says so, with no fallback to the still statues', async () => {
  await assert.rejects(loadBody(new URL('./no-such-guardian-body.glb', import.meta.url)), /needs .*no-such-guardian-body\.glb.*ENOENT/);
});

test('the gait tool stops on a body file without the rig', () => {
  assert.throws(() => bake({ scene: new THREE.Group(), animations: [] }), /no guardian_rig/);
});
