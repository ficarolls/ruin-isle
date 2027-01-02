import assert from 'node:assert/strict';
import test from 'node:test';
import { makeDeadline } from '../src/app/deadline.js';

test('a load that moves never runs out of time; one that stands still does', () => {
  const line = makeDeadline(30000, 1000, () => {});
  assert.equal(line.at, 31000);
  // Ten steps 20 s apart: 200 s in all, and the time left is always the whole limit.
  for (let i = 1; i <= 10; i++) { line.moved(i / 10, 1000 + i * 20000); assert.equal(line.at, 31000 + i * 20000); }
  line.moved(1, 400000);
  line.moved(.5, 400000);
  assert.equal(line.at, 231000, 'the same value again, or a lower one, is no step');
});
