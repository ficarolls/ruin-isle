import test from 'node:test';
import assert from 'node:assert/strict';
import { LEVELS } from '../src/levels/index.js';
import { NEAR_PARTS, nearParts } from '../src/view/toys.js';

const boxes = new Map(Object.entries(LEVELS.isle.toys).map(([name, part]) => [name, part.bounds]));

test("a part's things are drawn in it and near it, not far from it, and not blinking at the border", () => {
  const shown = new Set(boxes.keys());
  // In the meadow's middle: the forest's box is over 60 m away.
  nearParts({ x: 0, z: 0 }, 'meadow', boxes, shown);
  assert.ok(shown.has('meadow') && !shown.has('forest'), `in the meadow: ${[...shown]}`);
  // Walking west toward the forest: within 60 m of its box it comes.
  const fx = boxes.get('forest').x1;
  nearParts({ x: fx + NEAR_PARTS.near - 1, z: -150 }, 'meadow', boxes, shown);
  assert.ok(shown.has('forest'), 'near the forest');
  // A step back out over 60 m, not yet 70: it stays (no blink).
  nearParts({ x: fx + NEAR_PARTS.near + 5, z: -150 }, 'meadow', boxes, shown);
  assert.ok(shown.has('forest'), 'kept within the slack');
  nearParts({ x: fx + NEAR_PARTS.near + NEAR_PARTS.slack + 1, z: -150 }, 'meadow', boxes, shown);
  assert.ok(!shown.has('forest'), 'gone past the slack');
  // In the forest: its things whatever the boxes say.
  nearParts({ x: -150, z: -220 }, 'forest', boxes, shown);
  assert.ok(shown.has('forest'));
  // A thing of a far part in motion near him (a thrown barrel) brings its part.
  const far = new Set(['meadow']);
  nearParts({ x: 0, z: 0 }, 'meadow', boxes, far, [{ x: 5, z: 5, part: 'forest' }]);
  assert.ok(far.has('forest'), 'a thing in motion near him');
  // No hero (a menu): all of them.
  const none = new Set();
  nearParts(null, null, boxes, none);
  assert.deepEqual([...none].sort(), [...boxes.keys()].sort());
});
