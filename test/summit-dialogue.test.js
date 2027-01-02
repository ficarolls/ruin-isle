import test from 'node:test';
import assert from 'node:assert/strict';
import { createRun, dropPresses, readCheckpoint, step } from '../src/sim.js';
import { keepIsle } from '../src/story.js';
import { beat, maxSpeech } from '../src/levels/summit/choice.js';
import { createIsle, summitSpeakers } from '../src/app/isle.js';
import { decodeIsle } from '../src/app/save.js';
import { createLessons } from '../src/app/lessons.js';
import { createCaptions, lasts } from '../src/app/captions.js';
import { LINES } from '../src/app/words.js';
import { FIGHTS } from '../src/lab/fights.js';
import { BOTS, newMemory } from '../src/lab/bots.js';
import { createRecorder, replay } from '../src/lab/record.js';

const gifts = ['letHammer', 'letDawn', 'letFlame', 'letSpear'];
const answer = ['dawnFunny', 'dawnLantern'];
const handoverLines = ['crownHold', ...gifts, 'letCloak', ...answer];
const dt = 1 / 60;

function start(t, raw, own = false, batch = 1, battle) {
  if (!raw) t.mock.timers.enable({ apis: ['setTimeout'] });
  const checkpoint = keepIsle(FIGHTS['summit-halden'].setup({ seed: 7 }));
  checkpoint.parts.summit.step = 'let';
  const captions = own ? null : createCaptions(), heard = [], spoken = [], saves = [];
  const store = { getItem: () => raw, setItem: (_, value) => { raw = value; } };
  const page = createIsle({ ui: { 'fall-card': {} }, captions, settings: () => ({ flick: 'often' }),
    storage: () => store, cue(e) { if (e.type === 'voice') heard.push(page.talk.current.id); } });
  const run = battle ?? createRun({ checkpoint: page.game ?? checkpoint });
  page.start(run);
  const recording = createRecorder(run);
  let ticks = 0;
  function tick(input = {}) {
    const events = step(run, input);
    recording.order(run, input, events);
    page.events(events, run);
    const writes = events.filter(e => e.type === 'save');
    saves.push(...writes);
    if (writes.length) page.flush();
    page.tick(run, dt);
    if (++ticks % batch === 0) captions?.advance(batch / 60);
    const line = page.talk.current?.id;
    if (line && spoken.at(-1) !== line) spoken.push(line);
  }
  function wait(n) { for (let i = 0; i < n; i++) tick(); }
  function press() {
    tick();
    for (let i = 0; i < 60; i++) tick({ power: !i, powerHeld: true });
  }
  function give(rest = []) {
    for (let i = 0; i < 4; i++) {
      wait(rest[i] ?? 0);
      press();
      assert.equal(run.story.n, i + 1);
    }
  }
  function until(next) {
    let n = 0;
    while (beat(run) !== next && n < 2000) { tick(); n++; }
    assert.equal(beat(run), next);
    return n;
  }
  function save() { page.flush(); return raw; }
  return { run, page, tick, wait, press, give, until, save, recording, heard, spoken, saves };
}

test('summitSound reads the checked Hearth v2, including the speaker of the restored suffix', () => {
  const game = keepIsle(FIGHTS['summit-halden'].setup({ seed: 7 }));
  const p = game.parts.summit;
  const speakers = (...owed) => summitSpeakers(decodeIsle(JSON.stringify({ v: 2, game, owed })));
  assert.equal(game.level, 'isle');
  assert.equal(game.part, 'hearth');
  assert.equal(p.step, 'halden');
  assert.deepEqual(speakers(), ['halden', 'king']);
  assert.deepEqual(speakers('teacherMe', 'teacherPrettier'), ['tavi', 'halden', 'king']);
  assert.deepEqual(speakers('crownHold', 'dawnFunny', 'crownHold'), ['king', 'orrin', 'tavi', 'halden']);
  p.step = 'ascent';
  assert.deepEqual(speakers(), ['halden']);
  assert.deepEqual(speakers('teacherMe'), ['tavi', 'halden']);
  p.step = 'crown';
  assert.deepEqual(speakers('lanternOpen'), ['flick', 'orrin', 'tavi']);
  p.step = 'let';
  assert.deepEqual(speakers(), ['king', 'tavi']);
  assert.deepEqual(speakers('teacherPrettier', 'crownHold'), ['halden', 'king', 'tavi']);
  p.step = 'dawn';
  p.story.n = 4;
  assert.deepEqual(speakers('dawnFunny', 'dawnLantern'), ['orrin', 'tavi', 'halden']);
  assert.deepEqual(speakers('dawnLantern'), ['tavi', 'orrin', 'halden']);
  game.friends.pip = 'helped';
  assert.deepEqual(speakers(), ['orrin', 'tavi', 'pip']);
  p.step = 'epilogue';
  assert.deepEqual(speakers('dawnPrettier'), ['flick', 'pip', 'tavi']);
  p.step = 'not-a-beat';
  assert.deepEqual(speakers('dawnFunny'), []);
  delete game.parts.summit;
  game.tale.phase = 'bridge';
  assert.deepEqual(speakers(), ['tavi', 'flick']);
  game.tale.memory = 4;
  assert.deepEqual(speakers(), []);
  assert.deepEqual(summitSpeakers({ game: keepIsle(createRun({ level: 'isle' })) }), []);
});

test('summitDialogue the timed lines still match the reading budget', () => {
  const ticks = id => Math.round(lasts(LINES[id]) * 60) + 3;
  assert.equal(ticks('teacherPrettier'), 111);
  assert.equal(maxSpeech, 1227);
  assert.equal(ticks('crownHold'), 219);
  for (const id of gifts) assert.equal(ticks(id), 183);
  assert.equal(ticks('letCloak'), 165);
  assert.equal(ticks('dawnFunny') + ticks('dawnLantern'), 456);
});

// Stage just the last opening. The real approach, tell, counter and cut
// decide the remaining time. The first hit of this fight was long ago.
function lateWin(t, batch = 1, pauseAtCounter = false) {
  const run = FIGHTS['summit-halden'].setup({ seed: 7 }), g = run.enemies[0];
  Object.assign(g, { part: 2, hp: 1, last: 'dawn' });
  const x = g.x + 9, z = g.z;
  Object.assign(run.hero, { x, z, px: x, pz: z, fx: -1, fz: 0 });
  run.story.again = true;
  const a = start(t, null, false, batch, run), memory = newMemory(7);
  for (let i = 0; i < 120 && g.state !== 'tell'; i++) a.tick();
  assert.equal(g.move, 'rush');
  let at;
  for (let i = 0; i < 360 && beat(run) === 'halden'; i++) {
    a.tick(BOTS.careful(run, memory));
    if (!at && run.story.prettier) {
      at = run.tick;
      if (pauseAtCounter) {
        dropPresses(run);
        a.recording.sync();
        const deadline = g.prettierUntil;
        t.mock.timers.tick(1500);
        assert.equal(run.tick, at);
        assert.equal(deadline, at + 111);
        assert.equal(g.prettierUntil, deadline);
        assert.equal(a.page.talk.current.id, 'teacherPrettier');
      }
    }
  }
  assert.equal(beat(run), 'let');
  assert.equal(a.page.talk.current.id, 'teacherPrettier');
  assert.ok(at && run.tick > at && run.tick - at < 111);
  assert.equal(run.story.speech, 111 - (run.tick - at));
  assert.ok(!Object.hasOwn(g, 'prettierUntil'));
  return a;
}

for (const batch of [1, 2, 3]) test('summitDialogue late first counter, fastest gifts, batch ' + batch, t => {
  const a = lateWin(t, batch), left = a.run.story.speech;
  a.give();
  assert.equal(a.until('dawn'), 240);
  assert.equal(a.until('epilogue'), 1089 + left - 1);
  assert.deepEqual(a.heard, ['teacherPrettier', 'crownHold', ...gifts, 'letCloak', ...answer]);
  assert.deepEqual(a.page.talk.owed(), []);
  assert.ok(replay(a.recording.take()).same);
});

for (const where of ['victory', 'crown', 'first gift']) test('summitDialogue late counter v2 twice at ' + where, t => {
  const a = lateWin(t);
  if (where === 'crown') a.wait(10);
  if (where === 'first gift') a.press();
  const n = a.run.story.n;
  const owed = ['teacherPrettier'];
  if (where !== 'victory') owed.push('crownHold');
  if (n) owed.push('letHammer');
  const speech = n ? 111 + 219 + 183 : 111;
  let raw = a.save();
  for (let i = 0; i < 2; i++) {
    const v = JSON.parse(raw);
    assert.equal(v.v, 2);
    assert.ok(readCheckpoint(v.game));
    assert.deepEqual(v.owed, owed);
    assert.equal(v.game.parts.summit.story.speech, speech);
    const b = start(t, raw);
    assert.equal(b.run.story.age, undefined);
    assert.equal(b.run.story.n, n);
    assert.deepEqual(b.page.talk.owed(), owed);
    raw = b.save(); // even the second save can precede the opening tick
  }
  const c = start(t, raw);
  c.tick();
  assert.equal(c.run.story.speech, speech - 1 + (n ? 0 : 219));
  assert.deepEqual(c.page.talk.owed(), ['teacherPrettier', 'crownHold', ...gifts.slice(0, n)]);
  for (let i = n; i < 4; i++) c.press();
  c.until('epilogue');
  assert.deepEqual(c.heard, ['teacherPrettier', 'crownHold', ...gifts, 'letCloak', ...answer]);
  assert.deepEqual(c.page.talk.owed(), []);
  assert.ok(replay(c.recording.take()).same);
});

for (const n of [0, 1]) test('summitDialogue paid counter in the final frame of the allowance n=' + n, t => {
  const a = lateWin(t);
  if (n) a.press();
  for (let i = 0; i < 111 && a.page.talk.current.id === 'teacherPrettier'; i++) a.tick();
  assert.equal(a.page.talk.current.id, 'crownHold');
  const tail = n ? 219 + 183 : 0;
  const before = a.run.story.speech;
  assert.equal(keepIsle(a.run).parts.summit.story.speech, tail + 111);
  let raw = a.save();
  assert.equal(a.run.story.speech, before);
  for (let i = 0; i < 2; i++) {
    const b = start(t, raw);
    assert.equal(b.run.story.speech ?? 0, tail);
    assert.deepEqual(b.page.talk.owed(), ['crownHold', ...gifts.slice(0, n)]);
    b.tick();
    assert.equal(b.run.story.speech, n ? tail - 1 : 219);
    raw = b.save();
    assert.ok(!JSON.parse(raw).owed.includes('teacherPrettier'));
  }
});

for (const skip of [false, true]) test('summitDialogue late counter, pause and ' + (skip ? 'both skips' : 'read gifts'), t => {
  const a = lateWin(t, 1, true);
  const before = a.run.story.speech;
  dropPresses(a.run);
  a.recording.sync();
  t.mock.timers.tick(1500);
  a.save();
  assert.equal(a.run.story.speech, before);
  assert.equal(a.page.talk.current.id, 'teacherPrettier');
  a.give(skip ? [] : [360, 180, 180, 180]);
  if (skip) {
    a.press();
    assert.equal(beat(a.run), 'dawn');
    assert.deepEqual(a.page.talk.owed(), []);
    a.press();
    assert.deepEqual(a.saves.filter(e => e.skipped).map(e => e.skipped), ['cloak', 'dawn']);
  } else {
    assert.equal(a.until('dawn'), 240);
    assert.equal(a.until('epilogue'), 600);
  }
  assert.equal(beat(a.run), 'epilogue');
  assert.deepEqual(a.page.talk.owed(), []);
  assert.ok(replay(a.recording.take()).same);
});

for (const batch of [1, 2, 3]) test('summitDialogue fastest with ' + batch + ' steps per picture', t => {
  const a = start(t, null, false, batch);
  a.give();
  assert.equal(a.until('dawn'), 240);
  a.wait(1088);
  assert.equal(beat(a.run), 'dawn');
  assert.deepEqual(a.spoken, handoverLines);
  assert.deepEqual(a.heard, handoverLines);
  assert.deepEqual(a.heard.slice(-2), answer);
  assert.deepEqual(a.page.talk.owed(), []);
  a.tick();
  assert.equal(beat(a.run), 'epilogue');
  assert.ok(replay(a.recording.take()).same);
});

for (const [label, rest, length] of [
  ['read between gifts', [0, 180, 180, 180], 600],
  ['wait at the crown, then fast', [1200], 930],
  ['wait between gifts', [0, 0, 1200], 686],
  ['one minute reminder', [3599], 1089]
]) test('summitDialogue ' + label, t => {
  const a = start(t);
  a.give(rest);
  assert.equal(a.until('dawn'), 240);
  const before = a.spoken.length;
  assert.equal(a.until('epilogue'), length);
  if (label === 'read between gifts') {
    assert.deepEqual(a.spoken, handoverLines);
    assert.deepEqual(a.heard, handoverLines);
  }
  assert.deepEqual(a.spoken.slice(-2), answer);
  assert.ok(a.spoken.length >= before + 2);
  assert.deepEqual(a.heard.slice(-2), answer);
  assert.equal(a.heard.filter(id => id === 'crownHold').length, rest[0] === 3599 ? 2 : 1);
  assert.deepEqual(a.page.talk.owed(), []);
  assert.ok(a.saves.every(e => !Object.hasOwn(e, 'skipped')));
  assert.ok(replay(a.recording.take()).same);
});

test('summitDialogue pause on 59 forgets only the press', t => {
  const a = start(t);
  a.tick();
  for (let i = 0; i < 59; i++) a.tick({ power: !i, powerHeld: true });
  const before = a.run.story.speech;
  dropPresses(a.run);
  a.recording.sync();
  assert.equal(a.run.story.speech, before);
  a.tick({ powerHeld: true });
  assert.equal(a.run.story.n, 0);
  a.give();
  a.until('epilogue');
  assert.deepEqual(a.heard.slice(-2), answer);
  assert.ok(replay(a.recording.take()).same);
});

for (const where of ['fourth gift', 'cloak', 'dawn entry', 'gifts pending', ...answer]) {
  test('summitDialogue two v2 reloads at ' + where, t => {
    const a = start(t);
    a.give();
    if (where === 'cloak') a.wait(20);
    else if (where !== 'fourth gift') {
      a.until('dawn');
      if (where === 'gifts pending') a.wait(30);
      if (answer.includes(where)) {
        for (let i = 0; i < 1200 && a.page.talk.current?.id !== where; i++) a.tick();
        assert.equal(a.page.talk.current?.id, where);
      }
    }
    const saved = a.save(), first = start(t, saved);
    const expected = [...JSON.parse(saved).owed];
    if (where === 'fourth gift') expected.push('letCloak');
    if (where === 'dawn entry') expected.push(...answer);
    first.wait(2);
    assert.deepEqual(first.page.talk.owed(), expected);
    const second = start(t, first.save());
    second.wait(2);
    assert.deepEqual(second.page.talk.owed(), expected);
    second.until('epilogue');
    assert.deepEqual(second.heard, where === 'fourth gift' || where === 'cloak' ? [...expected, ...answer] : expected);
    assert.deepEqual(second.page.talk.owed(), []);
    assert.ok(replay(second.recording.take()).same);
  });
}

for (const own of [true, false]) test('summitDialogue explicit skips remove only their debt, own clock ' + own, t => {
  const a = start(t, null, own);
  a.give();
  a.press();
  assert.equal(beat(a.run), 'dawn');
  assert.deepEqual(a.page.talk.owed(), []);
  a.tick();
  a.page.talk.say('teacherPrettier', 0);
  a.press();
  assert.equal(beat(a.run), 'epilogue');
  assert.deepEqual(a.page.talk.owed(), ['teacherPrettier']);
  assert.deepEqual(a.saves.filter(e => e.skipped).map(e => e.skipped), ['cloak', 'dawn']);
  assert.equal(a.saves.filter(e => e.why === 'epilogue').length, 2);
  a.tick();
  assert.ok(a.page.talk.owed().includes('dawnWhoHalden'));
  a.press();
  assert.equal(beat(a.run), 'credits');
  assert.ok(!a.page.talk.owed().some(id => id.startsWith('dawn')));
  a.press();
  assert.equal(a.run.stepName, 'free');
  assert.ok(replay(a.recording.take()).same);
});

test('summitDialogue Continue defers unlearned powers through the gifts and credits', t => {
  const teacher = createLessons();
  // A roll reminder from a previous fight is the fallback in main.help.
  const earlier = { level: 'meadow', stepName: 'court', tick: 1, hero: { x: 0, z: 0, px: 0, pz: 0 } };
  teacher.tick(earlier);
  for (const cast of [1, 2]) teacher.event({ type: 'hurt', cast }, earlier);
  assert.equal(teacher.want({ run: earlier, state: 'playing' }), 'roll');
  const a = start(t);
  hidden(a, 'let');
  a.give();
  a.until('dawn');
  const saved = JSON.parse(a.save());
  assert.deepEqual(saved.lessons, []);
  function hidden(game, step) {
    const { run, page } = game;
    assert.equal(beat(run), step);
    teacher.tick(run);
    assert.equal(page.want(run) || teacher.want({ run, state: 'playing', lessons: true }), '');
  }
  const b = start(t, JSON.stringify(saved));
  hidden(b, 'dawn');
  b.until('epilogue');
  hidden(b, 'epilogue');
  b.until('credits');
  hidden(b, 'credits');
  b.press();
  assert.ok(b.run.tale.over && b.run.powers.spear);
  assert.equal(b.page.want(b.run), 'spear');
  assert.deepEqual(JSON.parse(b.save()).lessons, []);

  // Even when the timed flame lesson is first, no hidden seconds count.
  const c = start(t, JSON.stringify({ ...saved, lessons: ['spear'] }));
  c.wait(400);
  hidden(c, 'dawn');
  assert.deepEqual(JSON.parse(c.save()).lessons, ['spear']);
});

test('summitDialogue old v2 remains valid and invalid speech cannot stall the ending', t => {
  const a = start(t);
  a.give();
  const v2 = keepIsle(a.run), s = v2.parts.summit.story;
  delete s.speech;
  assert.ok(readCheckpoint(v2));
  for (const value of [-1, null, false, 1.2, '2', maxSpeech + 1]) {
    s.speech = value;
    assert.equal(readCheckpoint(v2), null);
  }
});
