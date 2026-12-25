import assert from 'node:assert/strict';
import test from 'node:test';
import { ringParts } from '../src/sound/synth.js';

test('a ring leaves out every partial at or over half the context\'s rate, and keeps the rest as they were', () => {
  const parts = [1, 2.76, 5.4, 8.93];
  // The armour's burst (980 Hz) at 16 kHz: its top partial (8751 Hz) is over 8 kHz and goes; at 48 kHz all four sound.
  assert.deepEqual(ringParts(980, parts, 16000).map(([i]) => i), [0, 1, 2]);
  assert.deepEqual(ringParts(980, parts, 48000).map(([i]) => i), [0, 1, 2, 3]);
  for (const rate of [8000, 16000, 22050, 44100, 48000]) for (const base of [310, 760, 980, 1170, 1320, 1480, 1850]) {
    for (const [i, p] of ringParts(base, parts, rate)) {
      assert.ok(base * p < rate / 2, `${base} Hz x ${p} at ${rate}`);
      assert.equal(parts[i], p, 'the index keeps the partial\'s own gain and length');
    }
  }
});
