// Death on the isle: one cause, its page in the Book of Falls, the map that hides secrets, lessons taught once.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRun, step } from '../src/sim.js';
import { harm } from '../src/harm.js';
import { AGAIN_TICKS, LOOSE, PAGES, createFallWatch, nameFall, newBook, readBook, record } from '../src/app/book.js';
import { SIGHT, keepMap, newMap, readMap, see, seenAt, shownMarks } from '../src/app/map.js';
import { createIsle } from '../src/app/isle.js';

const run = () => createRun({ level: 'yard', seed: 5 });

test('the book knows 24 ways to fall, each with a name and a line, and its own picture', async () => {
  const { readdir } = await import('node:fs/promises');
  const files = new Set(await readdir(new URL('../public/falls/', import.meta.url)));
  assert.equal(PAGES.length, 24);
  assert.equal(new Set(PAGES.map(p => p.id)).size, 24);
  assert.equal(PAGES.at(-1).name, 'Again, But Prettier');
  for (const page of [...PAGES, LOOSE]) {
    assert.ok(page.name && page.line, page.id);
    assert.ok(files.has(`${page.id}.webp`) && files.has(`${page.id}-ink.webp`), page.id);
  }
});

test('each way of death known so far names its page', () => {
  const r = run();
  const cases = [
    [{ way: 'fall', by: null }, 'gravity'],
    [{ way: 'fall', by: 'tree' }, 'timber'],
    [{ way: 'fall', by: 'column' }, 'structural'],
    [{ way: 'fire', by: 'fire' }, 'warm'],
    [{ way: 'blast', by: 'gourd' }, 'gourd'],
    [{ way: 'blast', by: 'barrel' }, 'roll'],
    [{ way: 'blast', by: 'cannon' }, 'cannonball'],
    [{ way: 'fall', by: 'load' }, 'structural'],
    [{ way: 'blow', by: 'raider' }, LOOSE.id],
    [{ way: 'blow', by: 'goat' }, 'goat'],
    [{ way: 'blow', by: 'king' }, 'king'],
    [{ way: 'blow', by: 'halden' }, 'teacher']
  ];
  for (const [cause, page] of cases) assert.equal(nameFall({ ...cause, run: r }), page, `${cause.way} ${cause.by}`);
  // A fall into the sea; a fall the cloak could have saved; a flight from a cannon; five gourds; soon after coming back.
  assert.equal(nameFall({ way: 'fall', by: null, run: r, inSea: true }), 'shallow');
  r.lit = ['meadow'];
  assert.equal(nameFall({ way: 'fall', by: null, run: r, drop: 25 }), 'glide');
  assert.equal(nameFall({ way: 'fall', by: null, run: r, drop: 25, cloakOpened: true }), 'gravity');
  assert.equal(nameFall({ way: 'fall', by: null, run: r, launched: 'cannon' }), 'cannonball');
  assert.equal(nameFall({ way: 'blast', by: 'gourd', run: r, chain: true }), 'chain');
  assert.equal(nameFall({ way: 'blow', by: 'goat', run: r, sinceBack: AGAIN_TICKS - 1 }), 'again');
  // The same rock twice.
  const book = newBook();
  record(book, 'gravity', r);
  assert.equal(nameFall({ way: 'fall', by: null, run: r, book }), 'gravityAgain');
  // A guardian of a place, the King or the Teacher.
  r.enemies = [{ guardian: true, guard: 'trial', state: 'fight' }];
  assert.equal(nameFall({ way: 'blow', by: 'guardian', run: r }), 'butterKnife');
  r.enemies = [{ guardian: true, guard: 'king', state: 'fight' }];
  assert.equal(nameFall({ way: 'shove', by: 'guardian', run: r }), 'king');
});

test('the first cause wins through a fall, and is forgotten after 3 s on firm ground', () => {
  const r = run();
  for (let i = 0; i < 5; i++) step(r, {});
  // A raider's blow, then a deadly fall: the death is the raider's.
  harm(r, r.hero, { amount: 1, way: 'blow', source: 'raider', x: r.hero.x + 1, z: r.hero.z }, []);
  r.hero.immune = 0;
  harm(r, r.hero, { amount: r.hero.hearts, way: 'fall', source: null, forced: true }, []);
  let down = null;
  for (let i = 0; i < 5 && !down; i++) down = step(r, {}).find(e => e.type === 'down');
  assert.deepEqual([down.way, down.by], ['blow', 'raider']);
  // After a while on firm ground the cause is forgotten: a later fall is the fall's own.
  const s = run();
  for (let i = 0; i < 5; i++) step(s, {});
  harm(s, s.hero, { amount: 1, way: 'blow', source: 'raider', x: s.hero.x + 1, z: s.hero.z }, []);
  for (let i = 0; i < s.tuning.tavi.forget + 5; i++) step(s, {});
  assert.equal(s.hero.cause, null);
});

test('the watch names a death from what happened around it: the sea, a landing, a return', () => {
  const r = run(), watch = createFallWatch();
  watch.event({ type: 'retry' }, r);
  for (let i = 0; i < 10; i++) { r.tick++; watch.tick(r); }
  assert.equal(watch.name({ way: 'fall', by: null }, r, newBook()), 'again');
  // Back from the sea and dead in that very step: the sea. A later fall from a cliff is the cliff's.
  const w2 = createFallWatch();
  w2.event({ type: 'back' }, r);
  assert.equal(w2.name({ way: 'fall', by: null }, r, newBook()), 'shallow');
  r.tick += 200;
  assert.equal(w2.name({ way: 'fall', by: null }, r, newBook()), 'gravity');
});

test('a book with an unknown page is no book; a good one reads back', () => {
  const book = newBook();
  record(book, 'goat', run());
  assert.deepEqual(readBook(JSON.parse(JSON.stringify(book))).found, { goat: 1 });
  assert.equal(readBook({ found: { dragon: 1 } }), null);
  assert.equal(readBook({ found: { goat: 0 } }), null);
  // Outnumbered has a card but no page.
  const b = newBook();
  assert.equal(record(b, LOOSE.id, run()), false);
  assert.deepEqual(b.found, {});
});

test('the map draws in what was seen and never a secret not found', () => {
  const map = newMap();
  assert.ok(see(map, 10, 10));
  assert.ok(seenAt(map, 10, 10) && seenAt(map, 10 + SIGHT * .7, 10));
  assert.ok(!seenAt(map, 10 + SIGHT * 3, 10));
  const marks = [
    { id: 'tower', kind: 'tower', x: 10, z: 10 },
    { id: 'far', kind: 'court', x: 300, z: 300 },
    { id: 'niche', kind: 'chest', x: 12, z: 12, secret: true },
    { id: 'stones', kind: 'chest', x: 300, z: 300, secret: true, found: true }
  ];
  const shown = shownMarks(map, marks, m => !!m.found).map(m => m.id);
  assert.deepEqual(shown, ['tower', 'stones'], 'a secret shows only once found, wherever it is');
  assert.deepEqual(readMap(JSON.parse(JSON.stringify(keepMap(map)))).cells, map.cells);
  assert.equal(readMap({ cells: 'abc' }), null);
});

test('each new skill is taught once: the hint goes when it is done and does not come back; help comes first', () => {
  const ui = { live: {} };
  const isle = createIsle({ ui, storage: () => null, settings: () => ({ flick: 'often' }) });
  const r = run();
  r.lit = ['meadow'];
  // The cloak's hint shows only at the crag's edge once Flick has said "Jump.", never by Odd on the path.
  assert.equal(isle.want(r), '');
  Object.assign(r, { part: 'meadow' });
  r.story = { ...(r.story ?? {}), jumpTold: true };
  r.hero.y = 46;
  assert.equal(isle.want(r), 'glide');
  isle.events([{ type: 'cloak', open: true }], r);
  assert.equal(isle.want(r), '');
  isle.events([{ type: 'art', name: 'counter' }], r);
  assert.equal(isle.want(r), 'counter');
  isle.events([{ type: 'counter' }], r);
  assert.equal(isle.want(r), '');
  isle.events([{ type: 'art', name: 'counter' }], r);
  assert.equal(isle.want(r), '', 'a lesson taught does not come back');
  // Two at once wait in turn; each goes only when its move is done.
  isle.events([{ type: 'power', name: 'spear', won: true }, { type: 'art', name: 'plunge' }], r);
  assert.equal(isle.want(r), 'spear');
  isle.events([{ type: 'swing', move: 'whirl' }], r);
  assert.equal(isle.want(r), 'plunge');
  isle.events([{ type: 'swing', move: 'downcut' }], r);
  assert.equal(isle.want(r), '');
  r.tale = { offer: { guard: 'trial', until: 99 } };
  assert.equal(isle.want(r), 'help');
});

test('the Hearth line answers a rest at a fire or bench, never a barrel that stopped rolling', () => {
  const said = [];
  const isle = createIsle({ ui: { live: {} }, storage: () => null, settings: () => ({ flick: 'often' }) });
  const r = run();
  const before = isle.talk.waiting + (isle.talk.current ? 1 : 0);
  isle.events([{ type: 'rest', id: 9012 }], r);
  assert.equal(isle.talk.waiting + (isle.talk.current ? 1 : 0), before);
  isle.events([{ type: 'bench' }], r);
  assert.ok(isle.talk.current || isle.talk.waiting, 'the bench speaks');
  assert.ok(Array.isArray(said));
});

test('New Game forgets the old run: a page hidden in the new prologue writes no old game back', async () => {
  const { readIsleSave } = await import('../src/app/save.js');
  const kept = new Map(), storage = { getItem: k => kept.get(k) ?? null, setItem: (k, v) => kept.set(k, String(v)), removeItem: k => kept.delete(k) };
  const isle = createIsle({ ui: { live: {} }, storage: () => storage, settings: () => ({ flick: 'often' }) });
  const r = createRun({ level: 'isle', seed: 7 });
  isle.events([{ type: 'save' }], r);
  isle.flush();
  assert.ok(readIsleSave(storage).game, 'the isle run was kept');
  isle.newGame();
  assert.equal(readIsleSave(storage).game, null);
  isle.flush();                                    // the page is hidden during the new prologue
  assert.equal(readIsleSave(storage).game, null, 'the old run came back');
});

test('a snapshot that would not read back never takes the place of the last good game', async () => {
  const { readIsleSave } = await import('../src/app/save.js');
  const kept = new Map(), storage = { getItem: k => kept.get(k) ?? null, setItem: (k, v) => kept.set(k, String(v)), removeItem: k => kept.delete(k) };
  const isle = createIsle({ ui: { live: {} }, storage: () => storage, settings: () => ({ flick: 'often' }) });
  const r = createRun({ level: 'isle', seed: 7 });
  isle.events([{ type: 'save' }], r);
  isle.flush();
  r.parts.meadow.anchor = { x: NaN, y: 0, z: 0, support: 0 };
  r.seed = 8;
  isle.events([{ type: 'save' }], r);
  isle.flush();
  assert.equal(readIsleSave(storage).game?.seed, 7);
});

test('a silent wayfinding hint still trembles the lantern without the King’s fire-out cue', () => {
  const props = [];
  const ui = { live: {}, game: { style: { setProperty: (...args) => props.push(args) } } };
  const isle = createIsle({ ui, storage: () => null, settings: () => ({ flick: 'often' }) });
  const r = run();
  r.tale = { clock: 60, quietUntil: 120 };
  isle.events([{ type: 'lost', name: 'hammer' }], r);
  assert.equal(props.length, 0);
  isle.events([{ type: 'wayHint', x: 2, z: 3, silent: true }], r);
  assert.equal(props.length, 1);
  assert.equal(props[0][0], '--tremble');
});
