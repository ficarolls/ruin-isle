import assert from 'node:assert/strict';
import test from 'node:test';
import { fieldSlices, meadowField } from '../src/view/stages/isle/meadow/plain.js';

test('the meadow plain field is made in hundreds of small slices, and comes out as made in one piece', () => {
  const whole = meadowField(), slices = fieldSlices();
  let count = 0, value;
  for (;;) { const step = slices.next(); count++; if (step.done) { value = step.value; break; } }
  assert.ok(count > 200, `${count} slices`);
  assert.deepEqual(value.attributes.position.array, whole.attributes.position.array);
  assert.deepEqual(value.attributes._tint.array, whole.attributes._tint.array);
  for (const v of value.attributes.normal.array) assert.ok(Number.isFinite(v));
});

test('the stand-in at the stage start is a small field', () => {
  const standIn = meadowField({ step: 6, fine: false });
  assert.ok(standIn.attributes.position.count / 3 < 4000, `${standIn.attributes.position.count / 3} triangles`);
});
