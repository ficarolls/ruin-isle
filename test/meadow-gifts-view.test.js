import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { meadow } from '../src/levels/meadow/script.js';
import { PLACES } from '../src/levels/meadow/land.js';
import { bushVeil, makeBushes, seekerTarget } from '../src/view/stages/meadow/bushes.js';

const hero = { x: 0, y: 2, z: 0 };
const chests = [{ name: 'tower', x: 0, z: 15 }, { name: 'stones', x: 9, z: 0 }, { name: 'thicket', x: 20, z: 0 }];

// The batch tests run without a browser. The leaf spray is painted in a canvas at runtime.
test.before(() => {
  const context = {
    save() {}, translate() {}, rotate() {}, scale() {}, beginPath() {},
    moveTo() {}, bezierCurveTo() {}, fill() {}, restore() {}
  };
  globalThis.document = { createElement: () => ({ getContext: () => context }) };
});
test.after(() => { delete globalThis.document; });

test('meadow batches follow cuts, retries, ground hearts and expiry', () => {
  const view = makeBushes({ toon: () => new THREE.MeshBasicMaterial(), effects: {}, cue() {} });
  const plants = view.group.getObjectByName('Bushes'), stumps = view.group.getObjectByName('Bush stumps');
  const hearts = view.group.getObjectByName('Ground hearts');
  const run = { hero, tick: 0, story: { cut: [] }, pickups: [] };
  const frame = { dt: 0, time: 0, camera: new THREE.PerspectiveCamera() };
  view.reset(run);
  assert.equal(plants.count, PLACES.bushes.length);
  assert.ok(plants.geometry.index.count / 3 < 200);                // triangles of one bush
  run.story.cut.push(PLACES.bushes[0].id);
  run.pickups.push({ id: 'bush:1', x: -15.8, z: 88, until: 600 });
  view.update(run, frame);
  assert.equal(plants.count, PLACES.bushes.length - 1);
  assert.equal(stumps.count, 1);
  assert.equal(hearts.count, 1);
  run.tick = 520;
  view.update(run, frame);
  assert.equal(hearts.count, 1);
  run.tick = 528;
  view.update(run, frame);
  assert.equal(hearts.count, 0);
  run.tick = 600;
  view.update(run, frame);
  assert.equal(hearts.count, 0);
  run.story.cut = [];
  run.pickups = [];
  view.reset(run);
  view.update(run, frame);
  assert.equal(plants.count, PLACES.bushes.length);
  assert.equal(stumps.count, 0);
  assert.equal(hearts.visible, false);
  // A bush by the camera, or between the eye and the hero, thins to dust while the game moves; a still picture keeps it whole.
  const bush = PLACES.bushes[1], veil = plants.geometry.getAttribute('aFade');
  assert.ok(bushVeil({ x: bush.x + 1, z: bush.z }, { x: bush.x + 9, z: bush.z }, bush) < .35);
  assert.equal(bushVeil({ x: bush.x, z: bush.z }, { x: bush.x + 9, z: bush.z }, bush), 0);
  assert.ok(bushVeil({ x: bush.x - 4, z: bush.z }, { x: bush.x + 4, z: bush.z }, bush) < .35);
  assert.equal(bushVeil({ x: bush.x + 8, z: bush.z }, { x: bush.x + 12, z: bush.z }, bush), 1);
  assert.equal(bushVeil({ x: bush.x - 4, y: 6, z: bush.z }, { x: bush.x + 4, y: 0, z: bush.z }, { ...bush, top: 1 }), 1);
  const live = { live: true, dt: 0, real: .1, time: 0, camera: frame.camera, hero: { x: bush.x + 6, y: 0, z: bush.z } };
  live.camera.position.set(bush.x + 1, 3, bush.z);
  for (let i = 0; i < 10; i++) view.update(run, live);
  assert.ok(veil.getX(1) < .4);
  assert.equal(veil.getX(0), 1);
  // A resume (live, no time passed) holds the fade; a picture that is not play shows the bush whole and keeps it.
  const thinned = veil.getX(1);
  view.update(run, { ...live, real: 0 });
  assert.equal(veil.getX(1), thinned);
  view.update(run, frame);
  assert.equal(veil.getX(1), 1);
  view.update(run, { ...live, real: 0 });
  assert.equal(veil.getX(1), thinned);
  // Cut while thinned, then a retry: the bush grows back whole.
  run.story.cut.push(bush.id);
  view.update(run, live);
  run.story.cut = [];
  view.reset(run);
  assert.equal(veil.getX(1), 1);
  view.update(run, frame);
  assert.equal(veil.getX(1), 1);
});

test('Seeker aims at the nearest unopened chest, rings only on live ticks and waits four seconds', t => {
  assert.equal(seekerTarget(hero, chests, [], 20), chests[1]);
  assert.equal(seekerTarget(hero, chests, ['stones'], 20), chests[0]);
  assert.equal(seekerTarget(hero, chests, ['stones', 'tower'], 20), undefined);
  assert.equal(seekerTarget(hero, chests, chests.map(chest => chest.name), 20), undefined);
  assert.equal(seekerTarget(hero, [], [], 20), undefined);
  const cues = [], lights = [];
  const old = meadow.secretChests;
  t.after(() => { meadow.secretChests = old; });
  meadow.secretChests = chests;
  const view = makeBushes({
    toon: () => new THREE.MeshBasicMaterial(),
    effects: { seeker: (_, target) => lights.push(target.name) },
    cue: e => cues.push(e)
  });
  const run = { level: 'meadow', hero, status: 'play', cards: ['seeker'], tick: 0, story: { cut: [], found: [] }, tuning: { cards: { seekerRange: 20 } } };
  const frame = { live: true, dt: 1 / 60, time: 0, hero, camera: new THREE.PerspectiveCamera() };
  view.reset(run);
  view.update(run, frame);          // quality warm-up advances dt but not the run
  view.update({ ...run, tick: 900 }, frame); // a different run is a synthetic picture
  run.tick++;
  view.update(run, { ...frame, dt: 0 });
  view.update(run, frame);
  assert.deepEqual(cues, []);
  run.tick++;
  view.update(run, frame);
  assert.deepEqual(cues, [{ type: 'seeker', x: 0, z: 0 }]);
  assert.deepEqual(lights, ['stones']);
  view.reset(run);                  // a picture reset keeps the chime clock
  run.tick++;
  view.update(run, frame);
  assert.equal(cues.length, 1);
  run.tick = 241;
  view.update(run, frame);
  assert.equal(cues.length, 1);
  run.tick = 242;
  run.story.found.push('stones');
  view.update(run, frame);
  assert.deepEqual(lights, ['stones', 'tower']);
  run.tick = 482;
  run.story.found.push('tower', 'thicket');
  view.update(run, frame);
  assert.equal(cues.length, 2);
});
