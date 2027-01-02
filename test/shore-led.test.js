// Story scene 1 on the sand belongs to the player: while the shore's cinematic leads Tavi (`led` on its orders) neither
// ticks nor metres count; the menu after it takes no step; Flick is found once, after the player takes him.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRun, step } from '../src/sim.js';
import { SHORE } from '../src/levels/isle/meadow/script.js';
import { keepIsle } from '../src/story.js';
import { createRecorder, replay } from '../src/lab/record.js';
import { next, createFlow, playable } from '../src/app/flow.js';

const shore = () => createRun({ level: 'isle', seed: 3, from: 'shore' });
const shardOf = run => run.story.shard;
const says = events => events.filter(e => e.type === 'say').map(e => e.line);

test('led ticks do not count: a cinematic longer than the tremble finds no one', () => {
  const run = shore();
  for (let t = 0; t < SHORE.tremble + SHORE.leap + 60 * 10; t++) assert.deepEqual(says(step(run, { led: true })), []);
  assert.equal(shardOf(run), undefined);
  assert.equal(run.tale.phase, 'shore');
  assert.equal(run.buttons.led, true);
});

test('led metres do not count: walked while led, scene 1 still waits its full time in the player\'s hands', () => {
  const run = shore();
  for (let t = 0; t < 120; t++) step(run, { x: 1, z: 0, led: true });
  assert.equal(shardOf(run), undefined);
  // The player takes him: standing still, the full 3.5 s, not a tick less.
  for (let t = 0; t < SHORE.tremble - 1; t++) step(run, {});
  assert.equal(shardOf(run), undefined, 'not before 3.5 s of his own');
  assert.equal(run.buttons.led, undefined, 'the flag goes with the scene');
  step(run, {});
  assert.equal(shardOf(run), 'trembles');
});

test('after the cinematic, 3 m of the player\'s own walking start it as before', () => {
  const run = shore();
  for (let t = 0; t < 200; t++) step(run, { x: 0, z: -1, led: true });
  const from = { x: run.hero.x, z: run.hero.z };
  let t = 0;
  while (shardOf(run) === undefined && t < SHORE.tremble) { step(run, { x: 1, z: 0 }); t++; }
  assert.equal(shardOf(run), 'trembles');
  assert.ok(Math.hypot(run.hero.x - from.x, run.hero.z - from.z) >= 3 - 1e-6, 'counted from where the player took him');
  assert.ok(t > 60 && t < SHORE.tremble);
});

test('the menu after the cinematic and a skip take no step: scene 1 begins with Continue', () => {
  let flow = createFlow({ seen: true, checkpoint: false, resume: 'shore' });
  for (const type of ['boot', 'loaded']) flow = next(flow, { type }).flow;
  assert.equal(flow.state, 'shore');
  flow = next(flow, { type: 'shore-done' }).flow;              // the end, or a skip of the cinematic
  assert.equal(flow.state, 'menu');
  assert.equal(playable(flow), false, 'no rules step behind the menu');
  flow = next(flow, { type: 'menu', choice: 'continue' }).flow;
  assert.equal(flow.state, 'playing');
});

test('one pass: the cinematic, then tremble, spark and Flick\'s first line, Flick found once; shoreRest counts from the spark', () => {
  const run = shore(), seen = [];
  for (let t = 0; t < 60 * 22; t++) seen.push(...step(run, { led: true }).map(e => ({ ...e, t })));
  assert.deepEqual(seen.filter(e => e.type === 'say' || e.type === 'shard'), [], 'nothing of Flick in the cinematic');
  const start = run.tick;
  for (let t = 0; t < SHORE.tremble + SHORE.leap + SHORE.rest + 30; t++) seen.push(...step(run, {}).map(e => ({ ...e, t: run.tick - start })));
  const order = seen.filter(e => e.type === 'shard' || e.type === 'say').map(e => e.state ?? e.line);
  assert.deepEqual(order, ['trembles', 'leap', 'shoreSpark', 'shoreTemple', 'shoreRest']);
  assert.equal(seen.filter(e => e.type === 'save' && e.why === 'found').length, 1, 'found once');
  const leap = seen.find(e => e.state === 'leap'), rest = seen.find(e => e.line === 'shoreRest');
  assert.equal(rest.t - leap.t, SHORE.rest, 'shoreRest in the player\'s time from the spark');
});

test('a reload in the middle: before the spark scene 1 starts again, after it Flick stays found and is never found twice', () => {
  const run = shore();
  for (let t = 0; t < 600; t++) step(run, { led: true });
  for (let t = 0; t < SHORE.tremble + 10; t++) step(run, {});
  assert.equal(shardOf(run), 'trembles');
  const back = createRun({ level: 'isle', checkpoint: JSON.parse(JSON.stringify(keepIsle(run))) });
  assert.equal(back.tale.phase, 'shore', 'not yet found');
  const events = [];
  for (let t = 0; t < SHORE.tremble + SHORE.leap * 2 + SHORE.rest; t++) events.push(...step(back, {}));
  assert.equal(back.tale.phase, 'isle', 'never left unfound');
  assert.equal(events.filter(e => e.type === 'save' && e.why === 'found').length, 1);
  // After the spark: the reload keeps him found, and nothing finds him again.
  const after = createRun({ level: 'isle', checkpoint: JSON.parse(JSON.stringify(keepIsle(back))) });
  assert.equal(after.tale.phase, 'isle');
  const later = [];
  for (let t = 0; t < SHORE.tremble + SHORE.leap + SHORE.rest; t++) later.push(...step(after, {}));
  assert.equal(later.filter(e => e.type === 'save' && e.why === 'found').length, 0);
  assert.ok(!later.some(e => e.line === 'shoreSpark'));
});

test('a recording keeps led (L) and replays the same; one without it is as it always was', () => {
  const run = shore(), recorder = createRecorder(structuredClone(run));
  for (let t = 0; t < 300; t++) { const order = t < 200 ? { x: .5, z: 0, led: true } : {}; recorder.order(run, order, step(run, order)); }
  const taken = recorder.take();
  assert.match(taken.orders, /,L\b/);
  const result = replay(taken);
  assert.equal(result.same, true, `differs at ${JSON.stringify(result.firstDifference)}`);
  assert.equal(result.run.buttons.led, undefined);
});

const film = run => { for (let t = 0; t < 600 && run.story.shard !== 'trembles'; t++) step(run, {}); return run; };
const scenes = events => events.filter(e => e.type === 'scene' && e.name === 'spark');

test('the meeting is a short film: it begins with the tremble, Flick speaks on the flare, it ends after the hold', () => {
  const run = shore(), seen = [];
  for (let t = 0; t < SHORE.tremble + SHORE.leap + SHORE.hold + 5; t++) seen.push(...step(run, {}).map(e => ({ ...e, t })));
  const [on, off] = scenes(seen), leap = seen.find(e => e.state === 'leap');
  assert.equal(on.on, true);
  assert.equal(off.on, false);
  assert.equal(off.skipped, false);
  assert.equal(leap.t - on.t, SHORE.leap, 'the flare comes at its beat');
  assert.equal(off.t - leap.t, SHORE.hold);
  assert.ok(seen.some(e => e.line === 'shoreSpark' && e.t === leap.t), 'his first line on the flare');
});

test('held power skips the film to its end: Flick found once, his line said, no hold carried over', () => {
  const run = film(shore()), seen = [];
  for (let t = 0; t < SHORE.arm; t++) seen.push(...step(run, {}));
  for (let t = 0; t < SHORE.skip + 2; t++) seen.push(...step(run, { powerHeld: true }));
  const off = scenes(seen).find(e => !e.on);
  assert.ok(off?.skipped, 'skipped');
  assert.equal(run.tale.phase, 'isle');
  assert.equal(seen.filter(e => e.type === 'save' && e.why === 'found').length, 1);
  assert.ok(seen.some(e => e.line === 'shoreSpark'));
  assert.ok(run.story.shardTick >= SHORE.hold, 'the film is over');
});

test('no skip by accident: a hold begun before the film, or in its first .3 s, does not count', () => {
  // Held from before the tremble: it must be let go first.
  const early = shore();
  for (let t = 0; t < 600 && early.story.shard !== 'trembles'; t++) step(early, { powerHeld: true });
  for (let t = 0; t < SHORE.skip + 10; t++) step(early, { powerHeld: true });
  assert.equal(early.story.shard, 'trembles', 'not skipped');
  // A press in the first .3 s counts only from .3 s on: a full second of holding from the start does not end it.
  const soon = film(shore());
  for (let t = 0; t < SHORE.skip; t++) step(soon, { powerHeld: true });
  assert.equal(soon.story.shard, 'trembles');
});
