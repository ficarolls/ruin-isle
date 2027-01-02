import test from 'node:test';
import assert from 'node:assert/strict';
import { overlap, blowSpan, span } from '../src/space.js';
import { floor } from '../src/levels/ground.js';
import { IDS, PARTS, newPart, partOfId } from '../src/levels/isle/index.js';
import { ISLE_PHASES, ISLE_STEP, createRun } from '../src/sim.js';

test('things without heights fill every height, so old places stay flat', () => {
  assert.deepEqual(span({ x: 0, z: 0 }), [-Infinity, Infinity]);
  assert.ok(overlap({ x: 0, z: 0, y: 30, tall: 1.8 }, { kind: 'circle' }));
  assert.ok(overlap({ y: 0, tall: 1.8 }, blowSpan(-.5)));
  assert.ok(!overlap({ y: 0, tall: 1.8 }, blowSpan(4)), 'a blow from a bridge above does not reach under it');
});

test('an old place has one support, its land, at every height', () => {
  const run = createRun({ level: 'meadow' });
  const { x, z } = run.hero;
  assert.deepEqual(floor(run, x, z, 100), { y: run.hero.y, id: 0, move: null });
  assert.deepEqual(floor(run, x, z, -100), { y: run.hero.y, id: 0, move: null });
});

test('every part has its own ids and a record of the same shape', () => {
  for (const part of PARTS) assert.equal(partOfId(IDS[part][0]), part);
  assert.equal(partOfId(1000), 'hearth');
  assert.deepEqual(Object.keys(newPart()), ['step', 'stepTick', 'story', 'gates', 'gateTick', 'anchor', 'done']);
});

test('the step of the isle names a function for each phase in order', () => {
  assert.deepEqual(ISLE_STEP, ['input', 'carry', 'hero', 'foes', 'heroBlows', 'toys', 'foeBlows', 'harm', 'parts', 'marks']);
  for (const name of ISLE_STEP) assert.equal(typeof ISLE_PHASES[name], 'function');
});

test('held jump and power are recorded and read back; an old record lacks them', async () => {
  const { createRecorder, replay } = await import('../src/lab/record.js');
  const { step } = await import('../src/sim.js');
  const run = createRun({ level: 'meadow', seed: 2 }), recorder = createRecorder(run);
  for (const order of [{ x: 0, z: -1, jump: true, jumpHeld: true }, { x: 0, z: -1, jumpHeld: true, powerHeld: true }, { x: 0, z: -1 }]) {
    recorder.order(run, order, step(run, order));
  }
  const saved = JSON.parse(JSON.stringify(recorder.take()));
  assert.equal(saved.orders, '0,-1,jJ 0,-1,JP 0,-1,');
  assert.ok(replay(saved).same);
});
