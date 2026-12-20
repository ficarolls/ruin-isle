import assert from 'node:assert/strict';
import test from 'node:test';
import { COLLIDERS, PLACES, height } from '../src/levels/meadow/land.js';
import { makeWorldTexture } from '../src/view/stages/meadow/land.js';
import { makeRandom } from '../src/view/stages/meadow/grass.js';
import { fishSpots, landingSites, pickSite } from '../src/view/stages/meadow/life.js';

const world = makeWorldTexture(async () => {});

test('flocks sit on the short grass by the path, on gentle ground, clear of what stands in the meadow', async () => {
  const { grassAt } = await world;
  const sites = landingSites(grassAt, makeRandom(0x5eed1a7e));
  assert.ok(sites.length >= 12, `only ${sites.length} landing sites`);
  for (const s of sites) {
    assert.ok(grassAt(s.x, s.z) >= .15 && grassAt(s.x, s.z) <= .8, `no verge at ${s.x}, ${s.z}`);
    assert.ok(Math.abs(height(s.x + 1.5, s.z) - height(s.x, s.z)) <= .45, `steep at ${s.x}, ${s.z}`);
    for (const c of [...COLLIDERS.filter(c => !c.box), ...(PLACES.bushes ?? [])])
      assert.ok(Math.hypot(s.x - c.x, s.z - c.z) >= c.r + 2.2, `${c.name ?? 'bush'} at ${s.x}, ${s.z}`);
  }
});

test('a flock that flies off lands at least 10 m from the hero', async () => {
  const { grassAt } = await world;
  const random = makeRandom(3), sites = landingSites(grassAt, makeRandom(0x5eed1a7e));
  for (let i = 0; i < 200; i++) {
    const from = sites[Math.floor(random() * sites.length)], hero = { x: from.x + (random() - .5) * 8, z: from.z + (random() - .5) * 8 };
    const to = pickSite(sites, hero, from, random);
    assert.ok(Math.hypot(to.x - hero.x, to.z - hero.z) >= 10, 'landed near the hero');
    assert.notEqual(to, from);
  }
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
