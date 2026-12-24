import assert from 'node:assert/strict';
import test from 'node:test';
import { CHANGE_MS, DAWN, FIRES, createDawnPrompt, dawnState, fireStates } from '../src/app/fires.js';
import { createRun, step } from '../src/sim.js';
import { travel, newMemory } from '../src/lab/bots.js';

test('the four fires: spear, flame, hammer, Dawn; burning, breaking when lost, dark, lighting when won', () => {
  assert.deepEqual(FIRES, ['spear', 'flame', 'hammer', 'dawn']);
  const memory = {}, all = [true, true, true, true];
  assert.deepEqual(fireStates({ burning: all }, 0, memory), ['burning', 'burning', 'burning', 'burning']);
  assert.deepEqual(fireStates({ burning: [true, true, false, true], lost: 2 }, 100, memory)[2], 'breaking');
  assert.equal(fireStates({ burning: [true, true, false, true] }, 100 + CHANGE_MS + 1, memory)[2], 'dark');
  assert.equal(fireStates({ burning: all, won: 2 }, 2000, memory)[2], 'lighting');
  assert.equal(fireStates({ burning: all }, 2000 + CHANGE_MS + 1, memory)[2], 'burning');
  assert.equal(fireStates({ burning: [false, false, false, false] }, 5000, {})[DAWN], 'dark');
});

test('the Dawn\'s sign: dark when not owned, empty, filling, full', () => {
  assert.equal(dawnState({ burning: [1, 1, 1, 0], dawn: 1 }), 'dark');
  assert.equal(dawnState({ burning: [1, 1, 1, 1], dawn: 0 }), 'empty');
  assert.equal(dawnState({ burning: [1, 1, 1, 1], dawn: .4 }), 'filling');
  assert.equal(dawnState({ burning: [1, 1, 1, 1], dawn: 1 }), 'full');
});

test('the big Dawn prompt comes once in a prologue: full with five foes near, gone after the use or 6 s', () => {
  const prompt = createDawnPrompt();
  assert.equal(prompt.want({ ready: true, near: 3, now: 0 }), false, 'too few foes');
  assert.equal(prompt.want({ ready: true, near: 6, now: 10 }), true);
  assert.equal(prompt.want({ ready: true, near: 0, now: 5000 }), true, 'it stays its 6 s');
  assert.equal(prompt.want({ ready: true, near: 9, now: 6011 }), false);
  assert.equal(prompt.want({ ready: true, near: 9, now: 90000 }), false, 'never again');
  const used = createDawnPrompt();
  assert.equal(used.want({ ready: true, near: 6, now: 0 }), true);
  used.used();
  assert.equal(used.want({ ready: true, near: 9, now: 100 }), false);
  used.reset();
  assert.equal(used.want({ ready: true, near: 9, now: 200 }), true, 'a new prologue may show it again');
});

test('the Dawn fills about once a wave: two to four times on the square, at most twice against the guardian', () => {
  for (const name of ['careful', 'skilled', 'masher']) for (const seed of [1, 3]) {
    const run = createRun({ level: 'vigil', seed }), memory = newMemory(seed), bot = travel(name);
    let square = 0, guardian = 0;
    for (let i = 0; i < 60 * 400 && !['king', 'fall'].includes(run.stepName); i++) {
      const full = run.story.charge >= 1;
      const events = step(run, bot(run, memory));
      for (const e of events) if (e.type === 'dawnReady') {
        // The last wave repeats the ready cue even when the bar was already full.
        if (full) assert.ok(events.some(e => e.type === 'horde' && e.index === 3), 'only the last wave repeats a full-bar cue');
        else if (run.stepName === 'colossus') guardian++;
        else square++;
      }
    }
    assert.ok(square >= (name === 'masher' ? 1 : 2) && square <= 4, `${name} seed ${seed}: ${square} on the square`);
    assert.ok(guardian <= 2, `${name} seed ${seed}: ${guardian} against the guardian`);
  }
});
