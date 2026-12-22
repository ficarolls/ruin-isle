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

// ---- The prologue does not teach; the meadow teaches Tavi (openspec/changes/last-keeper/specs/lessons).
const vigil = (step, extra = {}) => ({ level: 'vigil', stepName: step, tick: 0, hero: hero(), story: {}, enemies: [], ...extra });

test('the vigil shows only how to walk, and nothing else once the Keeper walks, strikes and rolls', () => {
  const lessons = createLessons(), run = vigil('bridge');
  const want = () => lessons.want({ state: 'prologue', run });
  assert.equal(want(), 'move');
  walk(lessons, run, 6);
  for (const step of ['bridge', 'horde', 'colossus', 'king', 'fall']) {
    run.stepName = step;
    for (const type of ['swing', 'hurt', 'hurt']) lessons.event({ type, cast: 1 }, run);
    lessons.tick(run);
    assert.equal(want(), '', step);
  }
});

test('a King on his knees longer than two seconds asks for the sword, in the vigil only at the King', () => {
  const lessons = createLessons(), king = { state: 'kneel', stateTick: 120 }, run = vigil('king', { enemies: [king] });
  walk(lessons, run, 6);
  const want = () => lessons.want({ state: 'prologue', run });
  assert.equal(want(), '');
  king.stateTick = 121;
  assert.equal(want(), 'strike');
  run.stepName = 'colossus';
  assert.equal(want(), '');
});

test('the meadow teaches Tavi from the start: what the Keeper and the shore walk did does not count', () => {
  const lessons = createLessons(), keeper = vigil('horde');
  walk(lessons, keeper, 30);
  for (const type of ['swing', 'jump']) lessons.event({ type }, keeper);
  keeper.hero.roll = true;
  lessons.event({ type: 'dash' }, keeper);
  // The shore walks Tavi up the sand before the menu; main.js starts the count again when the player takes him.
  const grass = { level: 'meadow', stepName: 'grass', tick: 0, hero: hero(), story: {}, enemies: [] };
  walk(lessons, grass, 8);
  lessons.newGame();
  const want = () => lessons.want({ state: 'playing', run: grass, lessons: true });
  assert.equal(want(), 'move');
  walk(lessons, grass, 6);
  assert.equal(want(), 'strike');
  lessons.event({ type: 'swing' }, grass);
  assert.equal(want(), '');
  walk(lessons, grass, 20);
  assert.equal(want(), 'run');
  grass.hero.haste = 1;
  for (let i = 0; i < 60; i++) walk(lessons, grass, 0);
  assert.equal(want(), 'roll');
  grass.hero.roll = true;
  lessons.event({ type: 'dash' }, grass);
  assert.equal(want(), 'jump');
  lessons.event({ type: 'jump' }, grass);
  assert.equal(want(), '');
});

test('a move done on the meadow is not taught again, but the roll at the red mark is', () => {
  const lessons = createLessons(), run = { level: 'meadow', stepName: 'court', tick: 10, hero: hero({ roll: true }), story: {}, enemies: [] };
  lessons.newGame();
  walk(lessons, run, 6);
  lessons.event({ type: 'dash' }, run);
  assert.deepEqual(lessons.done.sort(), ['move', 'roll']);
  assert.equal(lessons.want({ state: 'playing', run }), '');
  run.story.slow = true;
  assert.equal(lessons.want({ state: 'playing', run }), 'roll');
  run.story.slow = false;
  assert.equal(lessons.want({ state: 'playing', run }), '');
});

test('the first foe of a new game on the meadow slows time to a third once, until the roll; a saved game is not slowed', async () => {
  const { createRun, step, checkpoint } = await import('../src/sim.js');
  const run = createRun({ level: 'meadow', step: 'court', teach: true, seed: 3 });
  let tick = 0;
  while (!run.story.slow && tick++ < 3000) step(run, { x: 0, z: -1 });
  assert.ok(run.story.slow, 'the first warning slows time');
  assert.equal(run.pace, 1 / 3);
  const cast = run.story.taughtCast;
  step(run, { dash: true });
  assert.equal(run.story.slow, false);
  assert.equal(run.pace, 1);
  // Once a game: the next warnings run at full speed.
  for (let i = 0; i < 1200; i++) { step(run, { x: 0, z: -1 }); assert.equal(run.pace, 1); }
  assert.equal(run.story.taughtCast, cast);
  // Continued from a save: no slow time.
  const saved = createRun({ checkpoint: checkpoint(createRun({ level: 'meadow', step: 'court', seed: 3 })), teach: true });
  assert.equal(saved.teach, false);
  for (let i = 0; i < 1200; i++) { step(saved, { x: 0, z: -1 }); assert.equal(saved.pace, 1); }
});

test('the slow time ends at once when its foe dies or its blow is called off', async () => {
  const { createRun, step } = await import('../src/sim.js');
  const run = createRun({ level: 'meadow', step: 'court', teach: true, seed: 3 });
  let tick = 0;
  while (!run.story.slow && tick++ < 3000) step(run, { x: 0, z: -1 });
  const foe = run.enemies.find(e => e.state === 'tell');
  foe.state = 'move';
  step(run, {});
  assert.equal(run.story.slow, false);
  assert.equal(run.pace, 1);
});

test('a dropped press forgets the Dawn too, and a run without the Dawn keeps its old buffer', async () => {
  const { dropPresses } = await import('../src/script.js');
  const run = { buffer: { strike: true, dash: true, jump: 9, power: true } };
  dropPresses(run);
  assert.deepEqual(run.buffer, { strike: false, dash: false, jump: 0, power: false });
  const meadow = { buffer: { strike: true, dash: false, jump: 0 } };
  dropPresses(meadow);
  assert.deepEqual(meadow.buffer, { strike: false, dash: false, jump: 0 });
});

test('an air dash does not end the slow time, a ground roll does; another foe\'s warning does not keep it', async () => {
  const { createRun, step } = await import('../src/sim.js');
  const run = createRun({ level: 'meadow', step: 'court', teach: true, seed: 3 });
  let tick = 0;
  while (!run.story.slow && tick++ < 3000) step(run, { x: 0, z: -1 });
  const taught = run.enemies.find(e => e.id === run.story.taughtBy);
  assert.ok(taught && taught.state === 'tell');
  // An air dash: the hero leaves the ground first.
  run.hero.roll = false;
  const { meadow } = await import('../src/levels/meadow/script.js');
  meadow.update(run, [{ type: 'dash' }]);
  assert.equal(run.story.slow, true, 'an air dash is no roll');
  // Another foe warns while the taught one calls its blow off.
  const other = run.enemies.find(e => e !== taught) ?? { id: -1 };
  other.state = 'tell';
  taught.state = 'move';
  meadow.update(run, []);
  assert.equal(run.story.slow, false);
  assert.equal(run.pace, 1);
});
