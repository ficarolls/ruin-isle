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
  const { grassAt } = await world;
  const { toon } = await import('../src/view/light.js');
  const cues = [], kit = { toon, effects: { bits: { add() {} } }, cue: e => cues.push(e) };
  const flowers = { userData: { sample: [] } };
  const life = makeLife(kit, grassAt, flowers);
  const camera = new THREE.PerspectiveCamera(48, 16 / 9, .1, 400);
  const hero = new THREE.Vector3(), run = { hero, stepName: 'grass' };
  const frame = { dt: 1 / 60, time: 0, tier: { index: 3 }, hero, camera };
  life.reset(run, true);
  // One live frame far from every flock, then a quality picture and the 40-frame restore after it, which keep the
  // view clock where it was: nothing moves, nothing sounds, though the hero now stands among the birds.
  hero.set(-12, 0, 86);
  frame.time = .5;
  life.update(run, frame);
  hero.set(life.flocks[0].site.x, 0, life.flocks[0].site.z);
  life.update(run, { ...frame, dt: 0 });
  for (let i = 0; i < 40; i++) life.update(run, frame);
  assert.equal(cues.length, 0);
  assert.equal(life.flocks[0].state, 'sit');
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

test('fish jump in water off the west and south shores, never by the east sea stones', () => {
  const spots = fishSpots();
  assert.ok(spots.length >= 20, `only ${spots.length} fish spots`);
  for (const p of spots) {
    assert.ok(height(p.x, p.z) <= -.7, `dry at ${p.x}, ${p.z}`);
    assert.ok(p.x < 0 || p.z > 92, `east at ${p.x}, ${p.z}`);
    assert.ok(!(p.x > 0 && p.z > 36 && p.z < 56), `sea stones at ${p.x}, ${p.z}`);
  }
});
