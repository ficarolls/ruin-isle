import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { SPARKS, makeSparks, sparkAt } from '../src/view/stages/vigil/sparks.js';

test('the four sparks leave the dome together and each lands where it falls, in its own colour', () => {
  const dome = new THREE.Vector3(0, 40, -70);
  const targets = { hammer: new THREE.Vector3(600, 60, 500), flame: new THREE.Vector3(-600, -20, 500), spear: new THREE.Vector3(0, -10, 900), dawn: new THREE.Vector3(40, -120, 120) };
  for (const spark of SPARKS) {
    assert.ok(sparkAt(spark, dome, targets[spark.name], spark.start).distanceTo(dome) < 1e-6);
    assert.ok(sparkAt(spark, dome, targets[spark.name], spark.end).distanceTo(targets[spark.name]) < 1e-6);
  }
  assert.ok(Math.max(...SPARKS.map(s => s.start)) < .5, 'together');
  assert.equal(new Set(SPARKS.map(s => s.color.join())).size, 4);
  const sparks = makeSparks(targets);
  for (let t = 0; t <= 5; t += .25) sparks.update(t, dome, new THREE.Vector3(0, 90, -120));
  const at = sparks.group.children[0].geometry.attributes.position.array;
  assert.ok([...at].every(Number.isFinite));
});
