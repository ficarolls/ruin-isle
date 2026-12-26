import test from 'node:test';
import assert from 'node:assert/strict';
import { createRun, readCheckpoint, step } from '../src/sim.js';
import { LEVELS } from '../src/levels/index.js';
import { makeIsle } from '../src/levels/isle/make.js';
import { grounds } from '../src/levels/ground.js';

test('the lab yard is never restored from a save', () => {
  const run = createRun({ level: 'yard', seed: 3 });
  assert.equal(LEVELS.yard.lab, true);
  assert.equal(readCheckpoint({ v: 1, level: 'yard', seed: 3, step: 'play', cards: [] }), null);
  assert.equal(run.level, 'yard');
});

test('a flier outside a closed part stays in the part he came from', () => {
  const flat = (x, z) => x > -20 && x < 20 && z > -20 && z < 20 ? 2 : null;
  const level = makeIsle({ name: 'two', first: 'home', parts: [
    { name: 'home', bounds: { x0: -50, x1: 50, z0: -50, z1: 50 }, land: flat, anchor: { x: 0, z: 0, y: 2, fx: 0, fz: -1 } },
    { name: 'far', ready: false, bounds: { x0: 100, x1: 200, z0: -50, z1: 50 } }
  ] });
  LEVELS.two = level; grounds.two = level;
  try {
    const run = createRun({ level: 'two', seed: 1 });
    // Beyond home's box, nearer the closed part's: the nearest box is 'far', but nobody enters a closed part.
    assert.equal(level.partAt(90, 0), 'far');
    Object.assign(run.hero, { x: 90, z: 0, y: 30, py: 30, air: 1 });
    step(run, { x: 0, z: 0 });
    assert.equal(run.part, 'home');
    assert.ok(!('far' in run.parts));
    assert.ok(level.closedGap(95, 0) <= 5 && level.closedGap(0, 0) >= 100);
  } finally { delete LEVELS.two; delete grounds.two; }
});

test('no hole of drawn ground between the Hearth and the black walls of the parts beside it', async () => {
  // The blind player walked north 70 m west of the Hearth and fell through drawn turf: its land stopped 2 m short of
  // the forest's wall. Wherever the isle's body is drawn as land there, the rules give a floor up to the wall.
  const { body, drawnBody } = await import('../src/levels/isle/body.js');
  const { cave } = await import('../src/levels/isle/far/index.js');
  const { BOUNDS: forest } = await import('../src/levels/isle/forest/land.js');
  const holes = [];
  for (const [wall, side] of [[forest.x1, 1], [cave.bounds.x0, -1]]) {
    for (let z = -329.5; z < -158; z += .5) for (const d of [.2, .8, 1.5, 2.5]) {
      const x = wall + side * d;
      if (body(x, z) !== null && drawnBody(x, z) > .5 && LEVELS.isle.land(x, z) === null) holes.push(`${x},${z}`);
    }
  }
  assert.deepEqual(holes.slice(0, 5), []);
});
