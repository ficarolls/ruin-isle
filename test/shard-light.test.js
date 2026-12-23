import test from 'node:test';
import assert from 'node:assert/strict';
import { GRIP_AHEAD, TAVI_BLADES, bladeLight } from '../src/view/arms.js';
import { TUNING } from '../src/tuning.js';
import { LINES, MOOD_OF } from '../src/app/words.js';

test('the light completes the shard to the cut\'s reach, shortens with each fire, and Halden\'s sword has none', () => {
  const reach = TUNING.tavi.reach[0], shard = .2;
  assert.ok(Math.abs(bladeLight(reach, 0, shard) - (reach - GRIP_AHEAD - shard)) < 1e-9, 'the shard reaches the cut');
  const lights = TAVI_BLADES.map((b, stage) => bladeLight(TUNING.tavi.reach[stage], stage, stage ? b.metres : shard));
  for (let i = 1; i < lights.length; i++) assert.ok(lights[i] < lights[i - 1], `stage ${i} has less light than ${i - 1}: ${lights}`);
  assert.equal(lights[4], 0);
});

test('Flick says why the shard still fights: a proud story line', () => {
  assert.equal(LINES.shoreRest.who, 'flick');
  assert.equal(LINES.shoreRest.text, "You swing. I'll be the rest of it.");
  assert.ok(LINES.shoreRest.important);
  assert.equal(MOOD_OF.shoreRest, 'proud');
});
