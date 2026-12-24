import assert from 'node:assert/strict';
import test from 'node:test';
import { createRun, step } from '../src/sim.js';
import { duelOf } from '../src/metrics/duel.js';

const BOSSES = { warden: 'The Warden', shadow: 'The Shadow', colossus: 'The Guardian' };

test('the King\'s result is read for the king step in the tick the step turns to the sacrifice, and fall has none', () => {
  const run = createRun({ level: 'vigil', step: 'king', seed: 7 });
  Object.assign(run.hero, { z: -55, y: 18 });
  while (run.stepName === 'king') step(run);
  const king = duelOf(run, {}, BOSSES, 'king');
  assert.equal(king.fight_end, 'lost');
  assert.equal(king.foe_beaten, false);
  assert.ok(king.foe_left > 0);
  assert.equal(king.powers_taken, 4);
  const fall = duelOf(run, {}, BOSSES, 'fall');
  assert.deepEqual(fall, { powers_taken: 4 });
});
