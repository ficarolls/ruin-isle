// The kinds of players who come to the game since it switched to the isle, each right: a new one (the vigil, the
// shore of the isle), one with an old save of the meadow (the menu, no prologue, Continue to the isle's shore), one
// with an isle save (Continue goes on from it), and those with a broken save or a prologue left half way.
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

test('three players: a new one, one with an old meadow save, one with an isle save', () => {
  // A new player: no save; the prologue in the vigil opens first.
  const fresh = memoryStorage();
  const newcomer = opened(createFlow({ ...readSave(fresh), checkpoint: !!readIsleSave(fresh).game, resume: null, at: null }));
  assert.equal(newcomer.flow.state, 'prologue');
  assert.ok(newcomer.effects.some(e => e.type === 'start' && e.level === 'vigil'));
  // Its end goes over the water to the shore of the isle.
  const won = next(newcomer.flow, { type: 'won', level: 'vigil' });
  assert.equal(won.flow.state, 'water');
  assert.ok(won.effects.some(e => e.type === 'load' && e.stage === 'isle'));

  // An old save of the meadow: the prologue was seen, so the menu opens; Continue wakes on the isle's shore (the old
  // meadow's checkpoint is not carried over: it is gone with its place).
  const old = memoryStorage();
  const run = createRun({ level: 'meadow', seed: 3 });
  old.setItem(SAVE_KEY, JSON.stringify({ v: 1, ftue: 'seen', checkpoint: checkpoint(run) }));
  const saved = readSave(old);
  assert.equal(saved.seen, true);
  const back = opened(createFlow({ ...saved, checkpoint: !!readIsleSave(old).game, resume: null, at: null }));
  assert.equal(back.flow.state, 'menu');
  assert.ok(!back.effects.some(e => e.level === 'vigil'));
  const going = next(back.flow, { type: 'menu', choice: 'continue' });
  assert.ok(going.effects.some(e => e.type === 'start' && e.level === 'isle' && e.from === 'shore'));

  // A player with an isle save: the menu, and Continue goes on from it.
  const player = memoryStorage();
  player.setItem(SAVE_KEY, old.getItem(SAVE_KEY));
  const isle = createRun({ level: 'isle', seed: 5 });
  step(isle, {});
  writeIsleSave(player, { game: keepIsle(isle), book: newBook(), map: keepMap(newMap()), lessons: [], flick: {} });
  assert.ok(player.data.has(ISLE_KEY));
  const opening = opened(createFlow({ ...readSave(player), checkpoint: !!readIsleSave(player).game, resume: null, at: null }));
  assert.equal(opening.flow.state, 'menu');
  const goes = next(opening.flow, { type: 'menu', choice: 'continue' });
  assert.ok(goes.effects.some(e => e.type === 'start' && e.level === 'isle' && e.checkpoint));
});


test('no player reaches the old meadow: every way the flow can go starts the prologue or the isle', () => {
  const choices = ['continue', 'new', 'settings', 'credits', 'main'];
  const events = [
    { type: 'boot' }, { type: 'loaded' }, { type: 'water-long' }, { type: 'skip' }, { type: 'won', level: 'vigil' },
    { type: 'won', level: 'isle' }, { type: 'shore-done' }, { type: 'confirm-yes' }, { type: 'confirm-no' }, { type: 'again' },
    { type: 'pause' }, { type: 'resume' }, { type: 'back' }, { type: 'lost' }, { type: 'hidden' },
    ...choices.map(choice => ({ type: 'menu', choice })),
    ...['resume', 'main', 'new', 'map', 'book'].map(choice => ({ type: 'pause-menu', choice })),
    { type: 'pause-menu', choice: 'main', down: true }
  ];
  const starts = new Set();
  const seen = new Set();
  // Every player a browser can hold: new, first launch seen, an old meadow save, an isle save, resume words old and new.
  const players = [
    { seen: false, checkpoint: null, resume: null }, { seen: true, checkpoint: null, resume: null },
    { seen: true, checkpoint: { v: 1, level: 'meadow' }, resume: 'meadow' }, { seen: true, checkpoint: true, resume: 'isle' },
    { seen: true, checkpoint: null, resume: 'shore' }, { seen: true, checkpoint: null, resume: 'temple' }
  ];
  const queue = players.map(p => createFlow({ ...p, at: null }));
  while (queue.length && seen.size < 4000) {
    const flow = queue.shift(), key = JSON.stringify(flow);
    if (seen.has(key)) continue;
    seen.add(key);
    for (const event of events) {
      const { flow: after, effects } = next(flow, event);
      for (const effect of effects) {
        if (effect.type === 'start' || effect.type === 'load') starts.add(effect.level ?? effect.stage);
      }
      queue.push(after);
    }
  }
  assert.ok(seen.size > 20, `walked ${seen.size} states`);
  assert.ok(!starts.has('meadow'), `a way leads to the old meadow: ${[...starts].join(', ')}`);
  assert.deepEqual([...starts].sort(), ['isle', 'vigil']);
});

test('a broken save, a prologue left half way, a prologue finished but no isle yet: each goes where it should', () => {
  const at = null;
  // A broken save reads as none: a new player, the prologue.
  const broken = memoryStorage();
  broken.setItem(SAVE_KEY, '{not json');
  broken.setItem(ISLE_KEY, '{"v": 2, "game": {"part": 7}}');
  assert.equal(readIsleSave(broken).game, null);
  const fresh = opened(createFlow({ ...readSave(broken), checkpoint: !!readIsleSave(broken).game, resume: null, at }));
  assert.equal(fresh.flow.state, 'prologue');
  // The old save is never thrown away by reading it.
  assert.equal(broken.getItem(SAVE_KEY), '{not json');
  // A prologue left half way (its resume word, the first launch not yet seen): the night again.
  const half = opened(createFlow({ seen: false, checkpoint: false, resume: 'temple', at }));
  assert.equal(half.flow.state, 'prologue');
  assert.ok(half.effects.some(e => e.type === 'start' && e.level === 'vigil'));
  // A prologue finished, the isle not yet begun (the first launch seen, no isle save): the menu, then the shore.
  const done = opened(createFlow({ seen: true, checkpoint: false, resume: null, at }));
  assert.equal(done.flow.state, 'menu');
  const shore = next(done.flow, { type: 'menu', choice: 'continue' });
  assert.ok(shore.effects.some(e => e.type === 'start' && e.level === 'isle' && e.from === 'shore'));
  // Reloaded behind the water or on the shore scene itself: the shore of the isle.
  const reload = opened(createFlow({ seen: true, checkpoint: false, resume: 'shore', at }));
  assert.equal(reload.flow.state, 'shore');
  assert.ok(reload.effects.some(e => e.type === 'start' && e.level === 'isle' && e.from === 'shore'));
});
