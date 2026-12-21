import assert from 'node:assert/strict';
import test from 'node:test';
import { COLLIDERS, PLACES, height } from '../src/levels/meadow/land.js';
import { makeWorldTexture } from '../src/view/stages/meadow/land.js';
import { makeRandom } from '../src/view/stages/meadow/grass.js';
import * as THREE from 'three';
import { fishSpots, landingSites, makeLife } from '../src/view/stages/meadow/life.js';

const world = makeWorldTexture(async () => {});

test('flocks sit on the short grass by the path, on gentle ground, clear of what stands in the meadow', async () => {
  const { grassAt } = await world;
  const sites = landingSites(grassAt, makeRandom(0x5eed1a7e));
  assert.ok(sites.length >= 12, `only ${sites.length} landing sites`);
  for (const s of sites) {
    assert.ok(grassAt(s.x, s.z) >= .15 && grassAt(s.x, s.z) <= .6, `no verge at ${s.x}, ${s.z}`);
    assert.ok(Math.abs(height(s.x + 1.5, s.z) - height(s.x, s.z)) <= .45, `steep at ${s.x}, ${s.z}`);
    for (const c of [...COLLIDERS.filter(c => !c.box), ...(PLACES.bushes ?? [])])
      assert.ok(Math.hypot(s.x - c.x, s.z - c.z) >= c.r + 2.2, `${c.name ?? 'bush'} at ${s.x}, ${s.z}`);
  }
});

test('a flock that flies off lands at least 10 m from the hero, and still frames make no sound', async () => {
  const { toon } = await import('../src/view/light.js');
  const cues = [], kit = { toon, effects: { bits: { add() {} } }, cue: e => cues.push(e) };
  const flowers = { userData: { sample: [] } };
  const life = makeLife(kit, await world, flowers);
  const camera = new THREE.PerspectiveCamera(48, 16 / 9, .1, 400);
  const hero = new THREE.Vector3(), run = { hero, stepName: 'grass' };
  const frame = { dt: 1 / 60, time: 0, tier: { index: 3 }, hero, camera };
  life.reset(run, true);
  // One live frame far from every flock, then a quality picture and the 40-frame restore after it, which keep the
  // view clock where it was: nothing moves, nothing sounds, though the hero now stands among the birds.
  hero.set(-12, 0, 86);
  frame.time = .5;
  life.update(run, frame);
  const matrices = () => Array.from(life.group.children[0].instanceMatrix.array);
  const before = matrices(), other = life.flocks[1].site;
  hero.set(life.flocks[0].site.x, 0, life.flocks[0].site.z);
  life.event({ type: 'dash', x: other.x, z: other.z });          // a dash just before the quality change
  life.update(run, { ...frame, dt: 0 });
  life.reset(run, false);
  for (let i = 0; i < 40; i++) life.update(run, frame);
  assert.equal(cues.length, 0);
  assert.deepEqual(matrices(), before, 'life moved on a still frame');
  assert.equal(life.flocks[0].state, 'sit');
  // The next live frame: both the flock beside the hero and the startled one take off.
  frame.time += frame.dt;
  life.update(run, frame);
  assert.equal(life.flocks[0].state, 'fly');
  assert.equal(life.flocks[1].state, 'fly');
  cues.length = 0;
  // The hero chases one flock after another, and walks to where each one is about to land.
  const random = makeRandom(11), was = life.flocks.map(f => f.state);
  let landings = 0;
  for (let tick = 0; tick < 60 * 240; tick++) {
    frame.time += frame.dt;
    const flock = life.flocks[Math.floor(tick / 900) % life.flocks.length];
    const goal = flock.state === 'fly' ? flock.target : flock.site;
    const dx = goal.x - hero.x, dz = goal.z - hero.z, d = Math.hypot(dx, dz) || 1, step = Math.min(d, 5.5 * frame.dt);
    hero.x += dx / d * step + (random() - .5) * .01; hero.z += dz / d * step;
    camera.position.set(hero.x, 4, hero.z + 6); camera.lookAt(hero.x, 1, hero.z); camera.updateMatrixWorld();
    life.update(run, frame);
    life.flocks.forEach((f, i) => {
      if (was[i] === 'fly' && f.state === 'sit') {
        landings++;
        for (const b of f.birds) assert.ok(Math.hypot(b.p.x - hero.x, b.p.z - hero.z) >= 10, `a bird landed ${Math.hypot(b.p.x - hero.x, b.p.z - hero.z).toFixed(1)} m from the hero`);
      }
      was[i] = f.state;
    });
  }
  assert.ok(landings >= 4, `only ${landings} landings`);
  assert.ok(cues.some(e => e.type === 'birds'));
});

test('fish jump in water off the west and south shores, never by the east sea stones', async () => {
  // Wherever the hero stands and looks, every splash is in the meadow's shore water.
  const { toon } = await import('../src/view/light.js');
  const splashes = [], kit = { toon, effects: { bits: { add() {} } }, cue: e => e.type === 'splash' && splashes.push(e) };
  const life = makeLife(kit, await world, { userData: { sample: [] } });
  const hero = new THREE.Vector3(), run = { hero, stepName: 'grass' }, frame = { dt: 1 / 15, time: 0, tier: { index: 3 }, hero };
  life.reset(run, true);
  for (const aspect of [16 / 9, 390 / 844]) for (const [x, z] of [[-11.5, 106.5], [-22, 76], [-12, 86], [0, -25], [-18, 30], [8, 60]]) for (let yaw = 0; yaw < 6.28; yaw += 1.57) {
    frame.camera = new THREE.PerspectiveCamera(48, aspect, .1, 400);
    hero.set(x, height(x, z), z);
    frame.camera.position.set(x - Math.sin(yaw) * 6, hero.y + 3.5, z - Math.cos(yaw) * 6);
    frame.camera.lookAt(x + Math.sin(yaw) * 10, hero.y, z + Math.cos(yaw) * 10);
    frame.camera.updateMatrixWorld();
    for (let i = 0; i < 15 * 40; i++) { frame.time += frame.dt; life.update(run, frame); }
  }
  assert.ok(splashes.length > 20, `only ${splashes.length} splashes`);
  // A fish the lowest tier hides drops its half-done search, so it starts with the picture again when shown.
  life.fish[1].on = false; life.fish[1].search = 3;
  frame.time += frame.dt; life.update(run, { ...frame, tier: { index: 0 } });
  assert.equal(life.fish[1].search, 0);
  // So does every fish's after a retry or a quality change while paused (a reset that is not fresh).
  life.fish[0].search = 4; life.reset(run, false);
  assert.equal(life.fish[0].search, 0);
  // At the cove, looking out to sea from high or low, a jump lands in the picture within a minute.
  for (const [aspect, pitch] of [[16 / 9, .05], [16 / 9, .4], [390 / 844, .05], [390 / 844, .4]]) {
    const camera = frame.camera = new THREE.PerspectiveCamera(48, aspect, .1, 400), frustum = new THREE.Frustum();
    hero.set(-11.5, height(-11.5, 106.5), 106.5);
    camera.position.set(-11.5, Math.max(height(-11.5, 102.5) + 1, hero.y + 1.5 + Math.tan(pitch) * 4), 102.5);
    camera.lookAt(-11.5, hero.y + 1.5, 106.5);
    camera.updateMatrixWorld();
    frustum.setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    const from = splashes.length;
    for (let i = 0; i < 15 * 60; i++) { frame.time += frame.dt; life.update(run, frame); }
    assert.ok(splashes.slice(from).some(p => frustum.containsPoint(new THREE.Vector3(p.x, .2, p.z))), `no jump in view at the cove (aspect ${aspect.toFixed(2)}, pitch ${pitch})`);
  }
  for (const p of splashes) {
    assert.ok(height(p.x, p.z) < -.5, `a splash on land at ${p.x.toFixed(1)}, ${p.z.toFixed(1)}`);
    assert.ok(p.z > 4 && p.z < 120 && p.x > -62 && (p.x < -2 || p.z > 91), `a splash off the meadow's shores at ${p.x.toFixed(1)}, ${p.z.toFixed(1)}`);
    assert.ok(!(p.x > 0 && p.z > 34 && p.z < 58), `a splash by the sea stones at ${p.x.toFixed(1)}, ${p.z.toFixed(1)}`);
  }

  const spots = fishSpots();
  assert.ok(spots.length >= 20, `only ${spots.length} fish spots`);
  for (const p of spots) {
    assert.ok(height(p.x, p.z) <= -.7, `dry at ${p.x}, ${p.z}`);
    assert.ok(p.x < 0 || p.z > 92, `east at ${p.x}, ${p.z}`);
    assert.ok(!(p.x > 0 && p.z > 36 && p.z < 56), `sea stones at ${p.x}, ${p.z}`);
  }
});

test('on the meadow the birds and splash sounds load right after the hero\'s own and the warnings', async () => {
  const { rank } = await import('../src/sound/queue.js');
  const { RECIPES } = await import('../src/sound/effects.js');
  const { PARTS } = await import('../src/sound/score.js');
  const where = { surface: 'Grass', area: 'meadow', wanted: 'meadow' };
  const names = [...Object.keys(RECIPES), ...Object.keys(PARTS)], warnings = names.filter(n => /^(tell|strike)/.test(n));
  const after = Math.max(rank('dash', where), rank('stepGrass0', where), rank('jump', where), ...warnings.map(n => rank(n, where)));
  for (const name of ['birds', 'splash']) {
    assert.ok(rank(name, where) > after, `${name} before the hero's own sounds or a warning`);
    for (const other of names) {
      if (other === 'birds' || other === 'splash' || rank(other, where) <= after) continue;
      assert.ok(rank(name, where) < rank(other, where), `${other} loads before ${name}`);
    }
  }
});
