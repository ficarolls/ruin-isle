// The three kinds of players who come to the joined game, each right: a new one (the vigil, the shore, today's meadow
// until isle-meadow switches players), one with an old save of the meadow (the menu, no prologue), and one who opened
// the isle's trial (?level=isle keeps its own key and never the player's).
import test from 'node:test';
import assert from 'node:assert/strict';
import { createFlow, next } from '../src/app/flow.js';
import { ISLE_KEY, SAVE_KEY, readIsleSave, readSave, writeIsleSave } from '../src/app/save.js';
import { checkpoint, createRun, step } from '../src/sim.js';
import { keepIsle } from '../src/story.js';
import { newBook } from '../src/app/book.js';
import { keepMap, newMap } from '../src/app/map.js';

function memoryStorage() {
  const data = new Map();
  return { getItem: k => data.has(k) ? data.get(k) : null, setItem: (k, v) => data.set(k, String(v)), removeItem: k => data.delete(k), data };
}
const opened = flow => next(next(flow, { type: 'boot' }).flow, { type: 'loaded' });

test('three players: a new one, one with an old meadow save, one who opened the isle\'s trial', () => {
  // A new player: no save; the prologue in the vigil opens first.
  const fresh = memoryStorage();
  const newcomer = opened(createFlow({ ...readSave(fresh), resume: null, at: null }));
  assert.equal(newcomer.flow.state, 'prologue');
  assert.ok(newcomer.effects.some(e => e.type === 'start' && e.level === 'vigil'));
  // Its end goes over the water to the shore and today's meadow.
  const won = next(newcomer.flow, { type: 'won', level: 'vigil' });
  assert.equal(won.flow.state, 'water');
  assert.ok(won.effects.some(e => e.type === 'load' && e.stage === 'meadow'));

  // An old save of the meadow: the menu, no prologue, Continue goes to its checkpoint.
  const old = memoryStorage();
  const run = createRun({ level: 'meadow', seed: 3 });
  old.setItem(SAVE_KEY, JSON.stringify({ v: 1, ftue: 'seen', checkpoint: checkpoint(run) }));
  const saved = readSave(old);
  assert.equal(saved.seen, true);
  assert.ok(saved.checkpoint);
  const back = opened(createFlow({ ...saved, resume: null, at: null }));
  assert.equal(back.flow.state, 'menu');
  assert.ok(!back.effects.some(e => e.level === 'vigil'));

  // One who opened the isle's trial: its own key; the player's save stays as it was, and the isle continues.
  const trial = memoryStorage();
  trial.setItem(SAVE_KEY, old.getItem(SAVE_KEY));
  const isle = createRun({ level: 'isle', seed: 5 });
  step(isle, {});
  writeIsleSave(trial, { game: keepIsle(isle), book: newBook(), map: keepMap(newMap()), lessons: [], flick: {} });
  assert.equal(trial.getItem(SAVE_KEY), old.getItem(SAVE_KEY), 'the player\'s save untouched');
  assert.ok(trial.data.has(ISLE_KEY));
  assert.ok(readIsleSave(trial).game);
  const opening = opened(createFlow({ ...readSave(trial), resume: null, at: { level: 'isle' } }));
  assert.equal(opening.flow.state, 'playing');
  assert.ok(opening.effects.some(e => e.type === 'start' && e.level === 'isle'));
  // Without ?level=isle the same browser is the old player again: the menu.
  assert.equal(opened(createFlow({ ...readSave(trial), resume: null, at: null })).flow.state, 'menu');
});
