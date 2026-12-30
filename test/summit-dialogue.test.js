import test from 'node:test';
import assert from 'node:assert/strict';
import { createRun, dropPresses, readCheckpoint, step } from '../src/sim.js';
import { keepIsle } from '../src/story.js';
import { beat, maxSpeech } from '../src/levels/summit/choice.js';
import { createIsle } from '../src/app/isle.js';
import { createCaptions, lasts } from '../src/app/captions.js';
import { LINES } from '../src/app/words.js';
import { FIGHTS } from '../src/lab/fights.js';
import { createRecorder, replay } from '../src/lab/record.js';

const gifts = ['letHammer', 'letDawn', 'letFlame', 'letSpear'];
const answer = ['dawnFunny', 'dawnLantern'];
const dt = 1 / 60;

function start(t, raw, own = false, batch = 1) {
  if (!raw) t.mock.timers.enable({ apis: ['setTimeout'] });
  const checkpoint = keepIsle(FIGHTS['summit-halden'].setup({ seed: 7 }));
  checkpoint.parts.summit.step = 'let';
  const captions = own ? null : createCaptions(), heard = [], spoken = [], saves = [];
  const store = { getItem: () => raw, setItem: (_, value) => { raw = value; } };
  const page = createIsle({ ui: { 'fall-card': {} }, captions, settings: () => ({ flick: 'often' }),
    storage: () => store, cue(e) { if (e.type === 'voice') heard.push(page.talk.current.id); } });
  const run = createRun({ checkpoint: page.game ?? checkpoint });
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

test('summitDialogue the timed lines still match the reading budget', () => {
  const ticks = id => Math.round(lasts(LINES[id]) * 60) + 3;
  assert.equal(ticks('crownHold'), 219);
  for (const id of gifts) assert.equal(ticks(id), 183);
  assert.equal(ticks('letCloak'), 165);
  assert.equal(ticks('dawnFunny') + ticks('dawnLantern'), 456);
});

for (const batch of [1, 2, 3]) test('summitDialogue fastest with ' + batch + ' steps per picture', t => {
  const a = start(t, null, false, batch);
  a.give();
  assert.equal(a.until('dawn'), 240);
  a.wait(1088);
  assert.equal(beat(a.run), 'dawn');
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
