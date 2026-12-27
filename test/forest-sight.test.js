// The forest draws nothing where it cannot be seen (isle-hunt: on a memory's terrace its whole picture, 131 draws, still
// stood), only its hill from the meadow and the Hearth, and all of it inside.
import test from 'node:test';
import assert from 'node:assert/strict';
import { forestSight } from '../src/view/stages/isle/forest/land.js';
import { BOUNDS, FLOOR } from '../src/levels/isle/forest/land.js';

const at = (part, x, z, y = FLOOR + 1) => ({ part, hero: { x, y, z } });

test('the forest is drawn whole only inside, as its hill from near outside, and not at all in a memory or far away', () => {
  assert.equal(forestSight(at('forest', -112, -219)), 'inside');
  assert.equal(forestSight(at('forest', -112, -219, FLOOR + 60)), 'hill');           // over its roof
  assert.equal(forestSight(at('meadow', -10, 40)), 'hill');
  assert.equal(forestSight(at('hearth', 0, -240)), 'hill');
  assert.equal(forestSight(at('terrace', 330, 330)), 'none');
  assert.ok(BOUNDS.x0 < -112 && BOUNDS.x1 > -112);
});
