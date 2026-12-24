import assert from 'node:assert/strict';
import test from 'node:test';
import { chooseTier, pictureTiers, startTier } from '../src/view/tiers.js';

test('the memory cap keeps a tier out of the choice, a forced quality wins, and nothing fitting leaves tier 0', async () => {
  const rows = pictureTiers(1440, 900, 2, false), cheap = async () => 1;          // a card fast enough for any tier
  const upTo = top => row => row.index <= top;
  assert.equal((await chooseTier(rows, 'auto', 1000 / 60, cheap)).index, 3);
  assert.equal(startTier(rows, upTo(1)), 1);
  assert.equal((await chooseTier(rows, 'auto', 1000 / 60, cheap, 1)).index, 1);
  assert.equal(startTier(rows, upTo(1), 3), 3);
  assert.equal(startTier(rows, () => false), 0);
  assert.equal((await chooseTier(rows, 'auto', 1000 / 60, cheap, 0)).index, 0);
});

test('a phone draws tier 0 however fast a burst says its card is, unless a quality is forced', async () => {
  const rows = pictureTiers(430, 932, 3, true), cheap = async () => 1;
  assert.equal(startTier(rows, () => true), 0);
  assert.equal((await chooseTier(rows, 'auto', 1000 / 60, cheap)).index, 0);
  assert.equal((await chooseTier(rows, 'sharp', 1000 / 60, cheap)).index, 0);
  assert.equal(startTier(rows, () => true, 1), 1);
});

test('on a retina computer the top tier, without MSAA, is chosen where tier 2 is too heavy for memory or time', async () => {
  const rows = pictureTiers(1512, 860, 2, false), notTwo = row => row.index !== 2;
  assert.equal(rows[3].samples, 0);
  assert.equal(startTier(rows, notTwo), 1);
  assert.equal((await chooseTier(rows, 'auto', 1000 / 60, async () => 1, 3, notTwo)).index, 3);
  // Tier 2's MSAA costs 12 ms, the top tier's FXAA 7 ms: the top tier is measured, not given up for tier 1.
  const cost = { 0: 3, 1: 6, 2: 12, 3: 7 };
  assert.equal((await chooseTier(rows, 'auto', 1000 / 60, async row => cost[row.index])).index, 3);
  // On a screen under 1.5 pixels to the CSS pixel the top tier keeps its MSAA and its old size.
  const plain = pictureTiers(1920, 1080, 1, false);
  assert.equal(plain[3].samples, 4);
  assert.ok(plain[3].w * plain[3].h <= 3700000);
});
