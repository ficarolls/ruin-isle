import test from 'node:test';
import assert from 'node:assert/strict';
import { createRun, readCheckpoint, step } from '../src/sim.js';
import { endMemory, keepIsle, talePhase } from '../src/story.js';
import { LEVELS } from '../src/levels/index.js';
import { landing, spans } from '../src/levels/summit/route.js';

const reload = run => {
  const checkpoint = JSON.parse(JSON.stringify(keepIsle(run)));
  assert.ok(readCheckpoint(checkpoint));
  return createRun({ checkpoint });
};
function lit(order = ['forest', 'shore', 'cave']) {
  const r = createRun({ level: 'isle', seed: 7 });
  r.tale.phase = 'isle';
  for (const part of ['meadow', ...order]) {
    talePhase(r, [{ type: 'light', part }]);
    if (r.lit.length < 4) endMemory(r);
    if (r.lit.length === 2) r.tale.hunt = 'done';
  }
  return r;
}
function approach(r) {
  LEVELS.isle.goTo(r, 'hearth', []);
  r.parts.hearth.anchor = { ...landing, y: LEVELS.isle.land(landing.x, landing.z) };
  return reload(r);
}
function walk(r, z, count) {
  for (let i = 0; i < count; i++) step(r, { x: 0, z });
}
function cross(r) {
  walk(r, -1, 40);
  assert.equal(LEVELS.isle.actWord(r), 'Cross');
  step(r, { power: true });
  assert.equal(r.level, 'summit');
  assert.equal(r.stepName, 'camp');
}
test('sixOrdersAfterCage', () => {
  const regions = ['forest', 'shore', 'cave'];
  for (const a of regions) for (const b of regions) if (a !== b) {
    const order = [a, b, regions.find(p => p !== a && p !== b)];
    const r = lit(order);
    LEVELS.isle.goTo(r, order[2], []);
    r.parts[r.part].anchor = LEVELS.isle.fireAt(r, r.part);
    const loaded = reload(r);
    assert.equal(spans(loaded), 3);
    step(loaded);
    assert.equal(loaded.story.n, 4);
    for (let i = 0; i < 120 && loaded.part === 'terrace'; i++) step(loaded, { powerHeld: true });
    assert.equal(loaded.part, order[2]);
    assert.equal(spans(loaded), 4);
    cross(approach(loaded));
  }
});
test('turnBackAndReenter', () => {
  const r = lit();
  endMemory(r);
  r.tale.clock = r.tale.quietUntil;
  r.friends.pip = 'helped';
  r.world.broken = [1002];
  const a = approach(r);
  cross(a);
  const b = reload(a);
  assert.equal(b.level, 'summit');
  walk(b, -1, 120);
  assert.ok(b.hero.z < 99);
  walk(b, 1, 156);
  assert.equal(b.part, 'hearth');
  assert.equal(b.tale.phase, 'bridge');
  assert.equal(b.friends.pip, 'helped');
  assert.deepEqual(b.world.broken, [1002]);
  assert.equal(b.parts.summit, undefined);
  const c = reload(b);
  assert.equal(c.level, 'isle');
  cross(c);
  assert.ok(Math.abs(b.hero.z - landing.z) < 1);
});
