import assert from 'node:assert/strict';
import test from 'node:test';
import { playOrder } from '../src/lab/travel.js';

test('the traveller lights the meadow, lands and rests, opens the book, and walks off a roof', () => {
  const order = ['meadow', 'hearth', 'hearth-roofs'];
  const result = playOrder(order, 1);
  assert.deepEqual(result.completed, order);
  assert.deepEqual(result.faults, []);
});
