import assert from 'node:assert/strict';
import test from 'node:test';
import { SAVE_KEY, RESUME_KEY, readSave, writeSave, commitSave, readResume, writeResume } from '../src/app/save.js';
import { SETTINGS_KEY, DEFAULTS, readSettings, writeSettings, clean } from '../src/app/settings.js';
import { checkpoint, createRun, step } from '../src/sim.js';
import { createFlow } from '../src/app/flow.js';

function memory() {
  const values = new Map();
  return {
    getItem: key => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, value),
    removeItem: key => values.delete(key)
  };
}

test('the save round-trips and broken values count as none', () => {
  const storage = memory(), saved = checkpoint(createRun({ level: 'meadow', step: 'court' }));
  const empty = { seen: false, checkpoint: null };
  assert.deepEqual(readSave(storage), empty);
  storage.setItem('ruin-isle.save-n', '7');                                  // an earlier build's write counter
  assert.equal(writeSave(storage, { seen: true, checkpoint: saved }), true);
  assert.deepEqual(readSave(storage), { seen: true, checkpoint: saved });
  assert.deepEqual(JSON.parse(storage.getItem(SAVE_KEY)), { v: 1, ftue: 'seen', checkpoint: saved });
  assert.equal(storage.getItem('ruin-isle.save-n'), null, 'the old counter key stays');
  assert.equal(writeSave(storage, { seen: true, checkpoint: null }), true);
  assert.deepEqual(readSave(storage), { seen: true, checkpoint: null });

  storage.setItem(SAVE_KEY, JSON.stringify({ v: 1, ftue: 'seen', checkpoint: { ...saved, seed: -1 } }));
  assert.deepEqual(readSave(storage), { seen: true, checkpoint: null });
  const vigil = checkpoint(createRun({ level: 'vigil' }));
  for (const raw of ['not JSON', '[]', '{"other":1}', '{"v":1,"ftue":true}', '{"v":1,"ftue":"seen","other":1}',
    '{"v":1,"n":1}', JSON.stringify({ v: 1, checkpoint: vigil }), 'x'.repeat(70 * 1024)]) {
    storage.setItem(SAVE_KEY, raw);
    assert.deepEqual(readSave(storage), empty);
  }
  storage.removeItem(SAVE_KEY);
  storage.setItem('ruin-isle.visited', 'yes');
  assert.deepEqual(readSave(storage), { seen: true, checkpoint: null });

  for (const level of ['meadow', 'vigil', 'shore', null]) {
    writeResume(storage, level);
    assert.equal(readResume(storage), level);
  }
  assert.equal(writeResume(storage, 'vigil'), true);
  assert.equal(storage.getItem(RESUME_KEY), 'temple');
  assert.equal(readResume(storage), 'vigil');
  assert.equal(createFlow({ seen: true, checkpoint: saved, resume: readResume(storage) }).level, 'vigil');
  storage.setItem(RESUME_KEY, 'bad');
  assert.equal(readResume(storage), null);

  assert.deepEqual(clean({ music: '0', effects: 0, camera: 2.1, shake: NaN, picture: 'sharp', extra: 1 }),
    { ...DEFAULTS, effects: 0, picture: 'sharp' });
  assert.deepEqual(clean(null), DEFAULTS);
  storage.setItem('ruin-isle.sound', 'off');
  assert.deepEqual(readSettings(storage), { ...DEFAULTS, music: 0, effects: 0 });
  const settings = { music: .4, effects: .6, camera: 1.5, shake: .2, picture: 'smooth', stats: 'off', flick: 'rarely' };
  assert.equal(writeSettings(storage, settings), true);
  assert.deepEqual(readSettings(storage), settings);
  assert.deepEqual(JSON.parse(storage.getItem(SETTINGS_KEY)), settings);
  storage.setItem(SETTINGS_KEY, 'bad JSON');
  assert.deepEqual(readSettings(storage), DEFAULTS);

  const blocked = () => { throw new Error('storage blocked'); };
  for (const unavailable of [null, undefined, { getItem: blocked, setItem: blocked, removeItem: blocked }]) {
    assert.deepEqual(readSave(unavailable), empty);
    assert.equal(writeSave(unavailable, { seen: true }), false);
    assert.equal(readResume(unavailable), null);
    assert.doesNotThrow(() => writeResume(unavailable, 'vigil'));
    assert.doesNotThrow(() => writeResume(unavailable, null));
    assert.deepEqual(readSettings(unavailable), DEFAULTS);
    assert.equal(writeSettings(unavailable, settings), false);
  }
});

test('after every step Continue and a reload give what this page last saved, whatever storage does', () => {
  const puzzle = checkpoint(createRun({ level: 'meadow', step: 'puzzle', seed: 7 }));
  const court = checkpoint(createRun({ level: 'meadow', step: 'court', seed: 7 }));
  const grass = checkpoint(createRun({ level: 'meadow', step: 'grass', seed: 3 }));
  const old = checkpoint(createRun({ level: 'meadow', step: 'warden', seed: 1 }));
  const kinds = {
    ok: () => memory(),
    blocked: () => ({ getItem() { throw new Error('blocked'); }, setItem() { throw new Error('blocked'); }, removeItem() {} }),
    // Reads what was there before, takes no write.
    full: () => { const s = memory(); s.setItem(SAVE_KEY, JSON.stringify({ v: 1, ftue: 'seen', checkpoint: old })); s.setItem = () => { throw new Error('quota'); }; return s; },
    // Refuses the first two writes, then takes them.
    recovers: () => { const s = memory(), set = s.setItem; let refused = 2; s.setItem = (k, v) => { if (refused-- > 0) throw new Error('quota'); set(k, v); }; return s; }
  };
  // Each step: what the page does, and the checkpoint Continue gives afterwards.
  const steps = [
    ['checkpoint', { checkpoint: puzzle }, puzzle],
    ['checkpoint', { checkpoint: court }, court],
    ['New Game', { checkpoint: null }, null],
    ['skip', { seen: true }, null],
    ['checkpoint', { checkpoint: grass }, grass],
    ['win', { checkpoint: null }, null],
    ['Continue', null, null],
    ['reload', 'reload', null]
  ];
  for (const [kind, make] of Object.entries(kinds)) {
    const storage = make();
    let page = readSave(storage), stored = readSave(storage);
    for (const [name, effect, want] of steps) {
      const label = `${kind}, after ${name}`;
      if (effect === 'reload') {
        // A new page reads storage: it gives the last save storage took, and never one the page had replaced.
        page = readSave(storage);
        assert.deepEqual(page, stored, label);
        continue;
      }
      if (effect) {
        page = commitSave(storage, page, effect);
        if (!page.pending) stored = { seen: page.seen, checkpoint: page.checkpoint };
      }
      assert.deepEqual(page.checkpoint, want, label);
      // A reload at this moment would give the last save storage took.
      assert.deepEqual(readSave(storage), kind === 'blocked' ? { seen: false, checkpoint: null } : stored, `${label}: reload`);
    }
    // Storage that works in the end holds this page's last word.
    if (kind === 'ok' || kind === 'recovers') assert.deepEqual(readSave(storage), { seen: true, checkpoint: null }, `${kind}: stored`);
  }
  // A refused New Game, then storage works again for the prologue's 'seen' only: the clear goes along, seen stays.
  const once = memory(), put = once.setItem;
  once.setItem(SAVE_KEY, JSON.stringify({ v: 1, ftue: 'seen', checkpoint: old }));
  let refused = 1;
  once.setItem = (k, v) => { if (refused-- > 0) throw new Error('quota'); put(k, v); };
  let mine = readSave(once);
  mine = commitSave(once, mine, { checkpoint: null });
  assert.equal(mine.pending, true);
  mine = commitSave(once, mine, { seen: true });
  assert.deepEqual(readSave(once), { seen: true, checkpoint: null });
  assert.equal(commitSave(once, mine, { seen: false }).seen, true, 'a write lowered seen');
  // The exact case of closing read 3: storage that reads but refuses writes, a New Game, then the prologue's 'seen'.
  const full = kinds.full();
  let page = readSave(full);
  page = commitSave(full, page, { checkpoint: null });
  page = commitSave(full, page, { seen: true });
  assert.equal(page.checkpoint, null, 'a refused seen write brought back the checkpoint New Game cleared');
});

// ---- The isle's save, version 2 (src/app/save.js, src/story.js) ----
import { ISLE_KEY, clearIsleSave, commitSave as commitOld, decodeIsle, readIsleSave, writeIsleSave } from '../src/app/save.js';
import { keepIsle } from '../src/story.js';
import { newBook, record } from '../src/app/book.js';
import { keepMap, newMap, see } from '../src/app/map.js';

function memoryStorage() {
  const data = new Map();
  return { getItem: k => data.has(k) ? data.get(k) : null, setItem: (k, v) => data.set(k, String(v)), removeItem: k => data.delete(k), data };
}

test('the old save path keeps a save of the isle it finds: a rollback throws no progress away (build.md 29)', () => {
  const storage = memoryStorage();
  const isle = JSON.stringify({ v: 2, ftue: 'seen', game: null });
  storage.setItem(SAVE_KEY, isle);
  const read = readSave(storage);
  assert.equal(read.seen, true);
  assert.equal(read.checkpoint, null);
  // A write of the old game (a checkpoint, a New Game) leaves the newer save as it was.
  commitOld(storage, read, { seen: true, checkpoint: null });
  assert.equal(storage.getItem(SAVE_KEY), isle);
});

test('the isle saves under its own key; every lasting thing goes there and back', () => {
  const storage = memoryStorage();
  const run = createRun({ level: 'isle', seed: 9 });
  for (let i = 0; i < 3; i++) step(run, {});
  const book = newBook(), map = newMap();
  record(book, 'goat', run);
  record(book, 'gravity', run);
  see(map, 0, 0);
  writeIsleSave(storage, { game: keepIsle(run), book, map: keepMap(map), lessons: ['glide'], flick: { burn: [0, 1] } });
  assert.equal(storage.getItem(SAVE_KEY), null, 'the player\'s save is never touched');
  const back = readIsleSave(storage);
  assert.ok(back.game);
  assert.deepEqual(back.book.found, { goat: 1, gravity: 1 });
  assert.deepEqual(back.map.cells, map.cells);
  assert.deepEqual(back.lessons, ['glide']);
  assert.deepEqual(back.flick, { burn: [0, 1] });
  assert.ok(storage.data.has(ISLE_KEY));
});

test('a broken book, map or lessons lose only themselves; a broken game loses the game', () => {
  const run = createRun({ level: 'isle', seed: 9 });
  step(run, {});
  const good = { v: 2, ftue: 'seen', game: keepIsle(run), book: { found: { goat: 2 } }, map: keepMap(newMap()), lessons: ['glide'], flick: {} };
  const brokenBook = decodeIsle(JSON.stringify({ ...good, book: { found: { dragon: 1 } } }));
  assert.ok(brokenBook.game);
  assert.deepEqual(brokenBook.book.found, {});
  const brokenMap = decodeIsle(JSON.stringify({ ...good, map: { cells: 'nope' } }));
  assert.ok(brokenMap.game);
  assert.deepEqual(brokenMap.book.found, { goat: 2 });
  assert.ok(brokenMap.map.cells.every(b => b === 0));
  const brokenLessons = decodeIsle(JSON.stringify({ ...good, lessons: ['fly'] }));
  assert.deepEqual(brokenLessons.lessons, []);
  const brokenGame = decodeIsle(JSON.stringify({ ...good, game: { ...good.game, lit: ['cave'] } }));
  assert.equal(brokenGame.game, null);
  assert.deepEqual(brokenGame.book.found, { goat: 2 });
  for (const raw of ['not JSON', '[]', '{"v":3}', 'x'.repeat(300 * 1024)]) assert.equal(decodeIsle(raw).game, null);
});

test('an old save of the meadow carries only "the prologue was seen": the isle begins on the shore', () => {
  const old = decodeIsle(JSON.stringify({ v: 1, ftue: 'seen', checkpoint: { v: 1, level: 'meadow', seed: 1, step: 'court', cards: [] } }));
  assert.equal(old.seen, true);
  assert.equal(old.game, null);
});

test('New Game erases the isle\'s save whole', () => {
  const storage = memoryStorage();
  const run = createRun({ level: 'isle', seed: 3 });
  step(run, {});
  const book = newBook();
  record(book, 'timber', run);
  writeIsleSave(storage, { game: keepIsle(run), book, map: keepMap(newMap()), lessons: ['glide'], flick: {} });
  clearIsleSave(storage);
  const back = readIsleSave(storage);
  assert.equal(back.game, null);
  assert.deepEqual(back.book.found, {});
  assert.deepEqual(back.lessons, []);
});
