import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { SPARKS, makeSparks, sparkAt } from '../src/view/stages/vigil/sparks.js';

test('the four sparks leave the dome one after another, each from its own side, and each lands where it falls, in its own colour', () => {
  const dome = new THREE.Vector3(0, 40, -70);
  const targets = { hammer: new THREE.Vector3(600, 60, 500), flame: new THREE.Vector3(-600, -20, 500), spear: new THREE.Vector3(0, -10, 900), dawn: new THREE.Vector3(40, -120, 120) };
  for (const spark of SPARKS) {
    assert.ok(sparkAt(spark, dome, targets[spark.name], spark.start).distanceTo(dome) < 1e-6);
    assert.ok(sparkAt(spark, dome, targets[spark.name], spark.end).distanceTo(targets[spark.name]) < 1e-6);
  }
  // One after another, a third of a second or more apart, all out before the high shot (2.5 s); landed before its end
  // (5.5 s) with time for the landing to be seen; breaking out of the dome at least 6 m apart.
  const starts = SPARKS.map(s => s.start).sort((a, b) => a - b);
  assert.ok(starts.every((s, i) => !i || s - starts[i - 1] >= .3) && starts.at(-1) < 1.5, 'one after another');
  assert.ok(SPARKS.every(s => s.end <= 4.8), 'landed with time to be seen');
  for (const a of SPARKS) for (const b of SPARKS) if (a !== b) assert.ok(new THREE.Vector3(...a.out).distanceTo(new THREE.Vector3(...b.out)) >= 6, 'apart');
  assert.equal(new Set(SPARKS.map(s => s.color.join())).size, 4);
  const sparks = makeSparks(targets);
  for (let t = 0; t <= 5; t += .25) sparks.update(t, dome, new THREE.Vector3(0, 90, -120));
  const at = sparks.group.children[0].geometry.attributes.position.array;
  assert.ok([...at].every(Number.isFinite));
});
