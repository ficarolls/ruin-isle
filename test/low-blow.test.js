// A low blow is one to jump over (`low === true`, the vigil); on the isle `low` is a height, a number, and never one.
import test from 'node:test';
import assert from 'node:assert/strict';
import { lowBlow } from '../src/enemies.js';

test('a low blow is low === true; a mark with a height is not one', () => {
  assert.equal(lowBlow({ low: true }), true);
  assert.equal(lowBlow({ jump: true }), true);
  assert.equal(lowBlow({ low: 1.5, high: 3 }), false);
  assert.equal(lowBlow({ low: 0, high: 2 }), false);
  assert.equal(lowBlow({}), false);
});
