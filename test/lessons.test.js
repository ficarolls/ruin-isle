import assert from 'node:assert/strict';
import test from 'node:test';
import { createLessons } from '../src/app/lessons.js';

const hero = (extra = {}) => ({ x: 0, z: -40, px: 0, pz: -40, haste: 0, roll: false, ...extra });
const temple = (step, extra = {}) => ({ level: 'temple', stepName: step, tick: 0, hero: hero(), story: {}, ...extra });
const walk = (lessons, run, metres) => {
  run.hero.px = run.hero.x; run.hero.pz = run.hero.z;
  run.hero.x += metres;
  lessons.tick(run);
};

test('one lesson at a time: walk first, then the run on the breaking stairs until a second at full speed', () => {
  const lessons = createLessons(), run = temple('climb');
  const want = () => lessons.want({ state: 'prologue', run });
  assert.equal(want(), 'move');
  walk(lessons, run, 6);
  assert.equal(want(), '');
  lessons.event({ type: 'bolt' }, run);
  assert.equal(want(), 'run');
  run.hero.haste = 1;
  for (let i = 0; i < 59; i++) walk(lessons, run, 0);
  assert.equal(want(), 'run');
  walk(lessons, run, 0);
  assert.equal(want(), '');
});

test('the jump at the hole comes before the run, and the run waits', () => {
  const lessons = createLessons(), run = temple('climb');
  walk(lessons, run, 6);
  lessons.event({ type: 'bolt' }, run);
  run.hero.z = -94;
  assert.equal(lessons.want({ state: 'prologue', run }), 'jump');
  lessons.event({ type: 'jump' }, run);
  assert.equal(lessons.want({ state: 'prologue', run }), 'run');
});

test('the first fight teaches the roll while time is slow, then the sword', () => {
  const lessons = createLessons(), run = temple('fight', { story: { slow: true, taughtCast: 3 } });
  walk(lessons, run, 6);
  assert.equal(lessons.want({ state: 'prologue', run }), 'roll');
  run.hero.roll = true;
  lessons.event({ type: 'dash' }, run);
  run.story.slow = false;
  assert.equal(lessons.want({ state: 'prologue', run }), 'strike');
  lessons.event({ type: 'swing' }, run);
  assert.equal(lessons.want({ state: 'prologue', run }), '');
});

test('the taught blow landing keeps the roll lesson up for four seconds', () => {
  const lessons = createLessons(), run = temple('fight', { story: { slow: false, taughtCast: 3 } });
  walk(lessons, run, 6);
  lessons.event({ type: 'strike', cast: 3 }, run);
  run.tick = 239;
  assert.equal(lessons.want({ state: 'prologue', run }), 'roll');
  run.tick = 240;
  assert.equal(lessons.want({ state: 'prologue', run }), 'strike');
});

test('two marked blows in a row without a roll bring the roll lesson back; a roll between them does not', () => {
  const lessons = createLessons(), run = { level: 'meadow', stepName: 'court', tick: 100, hero: hero(), story: {} };
  lessons.tick(run);
  lessons.event({ type: 'hurt', cast: 1 }, run);
  lessons.event({ type: 'dash' }, run);
  lessons.event({ type: 'hurt', cast: 2 }, run);
  assert.equal(lessons.want({ state: 'playing', run }), '');
  lessons.event({ type: 'hurt', cast: 3 }, run);
  assert.equal(lessons.want({ state: 'playing', run }), 'roll');
  run.tick = 340;
  assert.equal(lessons.want({ state: 'playing', run }), '');
});

test('the meadow does not repeat what the prologue taught in the same game', () => {
  const lessons = createLessons(), climb = temple('climb');
  walk(lessons, climb, 30);
  for (const type of ['swing', 'jump']) lessons.event({ type }, climb);
  climb.hero.roll = true;
  lessons.event({ type: 'dash' }, climb);
  climb.hero.haste = 1;
  for (let i = 0; i < 60; i++) walk(lessons, climb, 0);
  const grass = { level: 'meadow', stepName: 'grass', tick: 0, hero: hero(), story: {} };
  assert.equal(lessons.want({ state: 'playing', run: grass, lessons: true }), '');
  lessons.newGame();
  assert.equal(lessons.want({ state: 'playing', run: grass, lessons: true }), 'move');
});

test('the numbers count blows, ground rolls, seconds at full run and lessons left undone', () => {
  const lessons = createLessons(), run = temple('climb');
  lessons.event({ type: 'hurt' }, run);
  run.hero.roll = true;
  lessons.event({ type: 'dash' }, run);
  run.hero.roll = false;
  lessons.event({ type: 'dash' }, run);
  run.hero.haste = 1;
  for (let i = 0; i < 125; i++) lessons.tick(run);
  assert.equal(lessons.want({ state: 'prologue', run }), 'move');
  assert.equal(lessons.want({ state: 'menu', run }), '');
  assert.deepEqual(lessons.tally(), { hits: 1, rolls: 1, run_s: 2, hints: 1 });
  // A new game keeps the page's counts.
  lessons.newGame();
  assert.deepEqual(lessons.tally(), { hits: 1, rolls: 1, run_s: 2, hints: 1 });
});

test('in the duel two blows in a row bring the roll back, and a kneeling Shadow asks for the sword', () => {
  const lessons = createLessons(), foe = { state: 'move', stateTick: 0 }, run = temple('shadow', { enemies: [foe] });
  const want = () => lessons.want({ state: 'prologue', run });
  walk(lessons, run, 6);
  assert.equal(want(), '');
  lessons.event({ type: 'hurt', cast: 1 }, run);
  lessons.event({ type: 'hurt', cast: 2 }, run);
  assert.equal(want(), 'roll');
  lessons.event({ type: 'dash' }, run);
  assert.equal(want(), '');
  Object.assign(foe, { state: 'kneel', stateTick: 60 });
  assert.equal(want(), '');
  foe.stateTick = 121;
  assert.equal(want(), 'strike');
});
