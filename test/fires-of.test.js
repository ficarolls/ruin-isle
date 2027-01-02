// The row of four fires on the screen (arsenal.js firesOf): the Keeper's in the vigil, Tavi's on the isle, always in
// the order spear, flame, hammer, Dawn; a fire not won is cold; hearts stay the life on the isle.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRun } from '../src/sim.js';
import { FIRE_ROW, arm, firesOf } from '../src/arsenal.js';
import { finish, win } from '../src/story.js';

test('the row is spear, flame, hammer, Dawn, the same as the screen\'s', async () => {
  const { FIRES } = await import('../src/app/fires.js');
  assert.deepEqual(FIRE_ROW, FIRES);
});

test('the Keeper: all four burn until the King takes one; his strength is the vigil one', () => {
  const run = createRun({ level: 'vigil', seed: 3 });
  arm(run);
  assert.deepEqual(firesOf(run).burning, [true, true, true, true]);
  run.story.powers.fire = false;
  assert.deepEqual(firesOf(run).burning, [true, false, true, true], 'his flame is the sword\'s fire');
  assert.equal(firesOf(run).life, run.story.life ?? null, 'the vigil strength, as the story keeps it');
  run.story.life = .5;
  assert.equal(firesOf(run).life, .5);
});

test('Tavi: cold until won, a won fire burns, the burning blade and the full Dawn are ready now, hearts stay the life', () => {
  const run = createRun({ level: 'isle', seed: 3 });
  arm(run);
  let row = firesOf(run);
  assert.deepEqual(row.burning, [false, false, false, false]);
  assert.equal(row.life, null);
  win(run, 'spear');
  win(run, 'flame');
  row = firesOf(run);
  assert.deepEqual(row.burning, [true, true, false, false]);
  assert.deepEqual(row.ready, [false, true, false, false], 'his blade burns: the flame is usable now');
  win(run, 'dawn');
  run.charge = 1;
  assert.equal(firesOf(run).ready[3], true);
  run.charge = .4;
  assert.equal(firesOf(run).ready[3], false);
  assert.equal(firesOf(run).dawn, .4);
  assert.equal(firesOf(run).quiet, false);
});

test('after the end the powers are lent back: all four burn, quietly', () => {
  const run = createRun({ level: 'isle', seed: 3 });
  arm(run);
  finish(run);
  const row = firesOf(run);
  assert.deepEqual(row.burning, [true, true, true, true]);
  assert.equal(row.quiet, true);
});
