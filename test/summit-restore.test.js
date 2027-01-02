import test from 'node:test';
import assert from 'node:assert/strict';
import { FIGHTS } from '../src/lab/fights.js';
import { createRun, step } from '../src/sim.js';
import { beat } from '../src/levels/summit/choice.js';
import { keepIsle } from '../src/story.js';
import { emptyIsle, writeIsleSave } from '../src/app/save.js';
import { createCaptions } from '../src/app/captions.js';
import { createIsle } from '../src/app/isle.js';
import { OCCASIONS } from '../src/app/words.js';

function fixture(where, pip, owed = []) {
  const game = keepIsle(FIGHTS['summit-halden'].setup({ seed: 7 }));
  game.friends.pip = pip ? 'helped' : 'awake';
  const part = game.parts.summit;
  part.step = where;
  part.story.n = where === 'epilogue' ? 4 : 0;
  let raw;
  assert.ok(writeIsleSave({ setItem(_, data) { raw = data; } }, { ...emptyIsle(), game, owed }));
  return raw;
}
function load(raw) {
  const store = { getItem: () => raw, setItem(_, text) { raw = text; } };
  const captions = createCaptions(), voice = [], ages = [], lines = [];
  const page = createIsle({ ui: { 'fall-card': {} }, captions, settings: () => ({ flick: 'often' }),
    storage: () => store, cue(e) {
      if (e.type !== 'voice') return;
      voice.push(page.talk.current.id);
      ages.push(run.story.age);
    } });
  assert.ok(page.game, 'rejected v2 before restoring the first line');
  const run = createRun({ checkpoint: page.game });
  page.start(run);
  function tick(order = {}) {
    page.events(step(run, order), run);
    page.tick(run, 1 / 60);
    const name = captions.advance(1 / 60)?.name;
    if (name && lines.at(-1) !== name) lines.push(name);
  }
  function until(test, limit = 1900) {
    while (!test() && limit-- > 0) tick();
    assert.ok(test(), JSON.stringify({ where: beat(run), lines, voice }));
  }
  function hold() {
    tick();
    for (let i = 0; i < 60; i++) tick({ powerHeld: true, power: i === 0 });
  }
  function save() {
    page.flush();
    assert.equal(JSON.parse(raw).v, 2);
    return raw;
  }
  return { run, tick, hold, until, save, lines, voice, ages, page, captions };
}
function twice(a, at) {
  a.until(() => a.page.talk.current?.id === at);
  const raw = a.save(), expected = JSON.parse(raw).owed;
  assert.equal(expected[0], at);
  const b = load(raw);
  assert.deepEqual(JSON.parse(b.save()).owed, expected);
  b.tick();
  assert.deepEqual(b.page.talk.owed(), expected);
  const c = load(b.save());
  c.tick();
  assert.deepEqual(c.page.talk.owed(), expected);
  assert.deepEqual(c.voice, [at]);
  if (at === 'lanternOpen' || at === 'lanternWait') checkLanternWait(b, at);
  return c;
}
function checkLanternWait(c, at) {
  c.until(() => c.voice.length > 1 && c.voice.at(-1) === 'lanternWait');
  assert.equal(c.run.story.age, 1800);
  assert.deepEqual(c.voice, [at, 'lanternWait']);
  assert.deepEqual(c.ages, [1, 1800]);
}
for (const pip of [true, false]) {
  const series = [pip ? 'dawnWho' : 'dawnWhoHalden', 'dawnTurns', 'dawnAgain', 'dawnPrettier'];
  for (const [i, at] of series.entries()) test('double Continue at ' + at + ', Pip ' + pip, t => {
    t.mock.timers.enable({ apis: ['setTimeout'] });
    const c = twice(load(fixture('epilogue', pip)), at);
    c.until(() => beat(c.run) === 'credits');
    assert.deepEqual(c.lines, series.slice(i));
    assert.deepEqual(c.voice, series.slice(i));
    assert.deepEqual(c.page.talk.owed(), []);
    c.hold();
    assert.ok(c.run.tale.over && c.run.stepName === 'free');
    // No consumption state may leak into another visit.
    const fresh = load(fixture('epilogue', pip));
    fresh.tick();
    assert.deepEqual(fresh.voice, [series[0]]);
  });
}
for (const at of ['lanternOpen', 'lanternBye', 'orrinWarm', 'orrinDone', 'orrinLong']) {
  test('double Continue at ' + at, t => {
    t.mock.timers.enable({ apis: ['setTimeout'] });
    const lantern = at === 'lanternOpen';
    const c = twice(load(fixture(lantern ? 'lantern' : 'crown', false)), at);
    if (lantern) {
      checkLanternWait(c, at);
    } else {
      const group = ['lanternBye', 'orrinWarm', 'orrinDone', 'orrinLong'];
      c.until(() => beat(c.run) === 'ascent');
      assert.deepEqual(c.voice.filter(id => group.includes(id)), group.slice(group.indexOf(at)));
    }
  });
}
test('a fast lantern hold can owe only its own line in crown', t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const a = load(fixture('lantern', false));
  a.hold();
  assert.equal(beat(a.run), 'crown');
  assert.equal(a.page.talk.notice('idle', 100), 'busy');
  assert.deepEqual(a.page.talk.owed(), ['lanternOpen']);
  const b = load(a.save());
  assert.deepEqual(b.page.talk.owed(), ['lanternOpen']);
  b.tick();
  assert.deepEqual(b.page.talk.owed(), ['lanternOpen', 'lanternBye']);
  const c = load(b.save());
  c.tick();
  assert.deepEqual(c.page.talk.owed(), ['lanternOpen', 'lanternBye']);
  c.hold();
  assert.equal(beat(c.run), 'ascent');
  assert.deepEqual(c.page.talk.owed(), ['crownAlone', 'teacherMe']);
});

for (const queued of [false, true]) test('lantern clears a ' + (queued ? 'queued' : 'spoken') + ' aside on the winning cut', t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const c = load(fixture('king', false)), { run, captions, page } = c;
  const { talk } = page;
  Object.assign(run.hero, { x: 3, z: 2, fx: -1, fz: 0 });
  Object.assign(run.enemies[0], { x: .45, z: 2, fx: 1, fz: 0, hp: 1, part: 2 });
  for (let i = 0; i < 4; i++) c.tick({ strike: i === 0 });
  assert.equal(beat(run), 'king');
  assert.equal(talk.notice('secret', 0), 'said');
  c.tick();
  assert.deepEqual(c.voice, ['secret']);
  assert.equal(talk.current.who, 'flick');
  const aside = OCCASIONS.secret.lines[0];
  assert.equal(talk.current.text, aside[0][1]);
  assert.equal(aside[1][0], 'tavi');
  if (queued) {
    talk.say('kingHolding', 0, { interrupt: true });
    assert.equal(captions.waiting, 1);
  }
  c.tick();
  assert.equal(beat(run), 'lantern');
  assert.equal(captions.waiting, 0);
  assert.equal(talk.current?.id, queued ? 'kingHolding' : undefined);
  c.tick();
  assert.deepEqual(talk.owed(), queued ? ['kingHolding', 'lanternOpen'] : ['lanternOpen']);
  c.until(() => !talk.current);
  assert.deepEqual(c.voice, queued ? ['secret', 'kingHolding', 'lanternOpen'] : ['secret', 'lanternOpen']);
  assert.equal(talk.notice('idle', 100), 'busy');
  assert.equal(talk.said.idle, undefined);
  assert.equal(talk.notice('help', 100), 'said');
  assert.deepEqual(talk.owed(), ['help']);
  c.until(() => !talk.current);
  page.events([], FIGHTS['summit-king'].setup({ seed: 7 }));
  assert.equal(talk.notice('idle', 100), 'said');
  assert.deepEqual(talk.said.idle, [0]);
});

test('restoring the reminder leaves the next real wait intact', t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const c = twice(load(fixture('lantern', false)), 'lanternWait');
  checkLanternWait(c, 'lanternWait');
});

test('the covered announcement is consumed only once on the same step', t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const c = load(fixture('epilogue', false, ['dawnTurns']));
  c.tick();
  assert.deepEqual(c.page.talk.owed(), ['dawnTurns']);
  c.page.events([{ type: 'say', line: 'dawnWhoHalden', always: true }], c.run);
  assert.deepEqual(c.page.talk.owed(), ['dawnTurns', 'dawnWhoHalden', 'dawnTurns']);
});

test('an old v2 in the gap has no progress marker and therefore restarts the question', t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const a = load(fixture('epilogue', false));
  a.until(() => a.voice.length === 2 && !a.page.talk.current);
  const data = JSON.parse(a.save());
  assert.deepEqual(data.owed, []);
  assert.equal(data.game.parts.summit.story.age, undefined);
  const b = load(JSON.stringify(data));
  b.tick();
  assert.deepEqual(b.voice, ['dawnWhoHalden']);
});
test('skip drops only the restored scene, empty or unrelated debt starts at the beginning', t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  for (const owed of [[], ['teacherPrettier'], ['dawnPrettier', 'teacherPrettier']]) {
    const c = load(fixture('epilogue', true, owed));
    c.tick();
    assert.deepEqual(c.page.talk.owed(), owed.includes('dawnPrettier') ? owed : [...owed, 'dawnWho', 'dawnTurns']);
    c.hold();
    assert.equal(beat(c.run), 'credits');
    assert.deepEqual(c.page.talk.owed(), owed.filter(k => k === 'teacherPrettier'));
  }
});

test('credits Continue and a held Skip leave no dialogue in free', t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const a = load(fixture('epilogue', false));
  a.hold();
  const c = load(a.save());
  assert.equal(beat(c.run), 'credits');
  for (let i = 0; i < 63; i++) c.tick({ powerHeld: true });
  assert.equal(beat(c.run), 'credits');
  c.hold();
  assert.ok(c.run.tale.over);
  assert.equal(c.run.part, 'meadow');
  assert.deepEqual(c.page.talk.owed(), []);
});
