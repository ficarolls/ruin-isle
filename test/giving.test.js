import assert from 'node:assert/strict';
import test from 'node:test';
import { fetchLayers, frames, layers, meadowGroup } from '../src/sound/layers.js';
import { givingControl } from '../src/sound/giving.js';
import { sceneOf } from '../src/sound/score.js';
import { choiceStep } from '../src/levels/summit/choice.js';
import { FIGHTS } from '../src/lab/fights.js';
import { keepIsle } from '../src/story.js';
import { createRun } from '../src/sim.js';

const close = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-8, `${actual} vs ${expected}`);
const buffer = (name, index) => ({ name, index, sampleRate: 48000, numberOfChannels: 2,
  length: frames[index], duration: frames[index] / 48000 });
const drum = .892102062702179;
function deferred() {
  let resolve, reject;
  const promise = new Promise((yes, no) => { resolve = yes; reject = no; });
  return { promise, resolve, reject };
}

// Independent wall and device clocks. The test delivers ended events explicitly,
// including a last event delayed past a release or a change of run.
function setup(load = buffer) {
  const starts = [], requests = [], alarms = new Map();
  const clock = { audio: 0, wall: 0 };
  const engine = {
    open: true, now: () => clock.audio,
    track() {
      const gain = {
        points: [],
        cancelScheduledValues(at) { this.points = this.points.filter(p => p.at < at); },
        setValueAtTime(value, at) { this.points.push({ value, at }); },
        linearRampToValueAtTime(value, at) { this.points.push({ value, at }); }
      };
      return { gain, play(data, at) {
        let free;
        const source = { ...data, at, gain, stops: [],
          stop(time) { this.stops.push(time); },
          addEventListener(event, listener) { assert.equal(event, 'ended'); free = listener; },
          finish() { free(); this.onended?.(); }
        };
        starts.push(source);
        return source;
      } };
    }
  };
  const deadlines = {
    get now() { return clock.wall; },
    at(t, fn) { alarms.set(fn, t); return () => alarms.delete(fn); }
  };
  const group = meadowGroup(engine, { deadlines, piece(name, index, signal) {
    requests.push({ name, index, signal });
    return load(name, index, signal);
  } });
  function wall(t) {
    clock.wall = t;
    for (const [fn, due] of alarms) if (due <= t) fn();
  }
  return { starts, requests, clock, engine, group, wall, control: givingControl(group, sceneOf) };
}

test('only Halden primes, a late unlock preserves the mask and only a presented dawn starts morning', () => {
  const { control, starts, requests, engine } = setup();
  const run = { level: 'summit', stepName: 'let' };
  const where = { state: 'playing', level: 'vigil', step: 'court', story: { n: 0 } };
  const select = () => control.select(where, run);
  assert.equal(select(), sceneOf(where));
  where.level = 'summit';
  where.step = 'ascent';
  select();
  assert.equal(requests.length, 0);
  where.step = 'halden';
  select(); select();
  assert.equal(requests.length, 4);
  assert.equal(starts.length, 0);
  where.step = 'let';
  assert.equal(select(), 'giving');
  select();
  assert.equal(starts.length, 8);
  assert.deepEqual(starts.slice(0, 4).map(s => s.name), layers);
  assert.ok(starts.slice(0, 4).every(s => s.at === .05));
  control.reset();
  engine.open = false;
  where.story.n = 2;
  select();
  assert.equal(starts.length, 8);
  engine.open = true;
  control.unlock();
  assert.deepEqual(starts.slice(8).map(s => s.name), ['strings', 'woodwinds', 'strings', 'woodwinds']);
  where.story.n = 4;
  select();
  where.step = run.stepName = 'dawn';
  assert.equal(select(), null);
  assert.equal(select(), null);
  assert.equal(control.showMorning(run), true);
  assert.equal(select(), 'morning');
  assert.equal(control.showMorning(run), false);
  assert.equal(control.select(where, { ...run }), null);
  control.reset();
  assert.equal(select(), null);
});

test('the saved mask survives Continue, the minute restarts, and a gift on tick 3600 wins', () => {
  const save = keepIsle(FIGHTS['summit-halden'].setup({ seed: 7 }));
  save.parts.summit.step = 'let';
  for (const n of [0, 1]) {
    save.parts.summit.story.n = n;
    const run = createRun({ checkpoint: save }), changes = [];
    const control = givingControl({ set: (_, mask, quiet) => changes.push([mask, quiet]), leave() {} }, sceneOf);
    function update(r) {
      control.select({ state: 'playing', level: r.level, step: r.stepName, story: r.story }, r);
    }
    run.story.age = 3598;
    choiceStep(run, {}, []);
    update(run);
    assert.deepEqual(changes, [[n, false]]);
    const events = [];
    choiceStep(run, {}, events);
    update(run);
    assert.equal(events[0].line, 'crownHold');
    assert.deepEqual(changes.at(-1), [n, true]);
    const restored = createRun({ checkpoint: keepIsle(run) });
    assert.equal(restored.story.age ?? 0, 0);
    assert.equal(restored.story.remindedAt, undefined);
    update(restored);
    assert.deepEqual(changes.at(-1), [n, false]);
    restored.story.age = 3539;
    choiceStep(restored, {}, []);
    for (let i = 0; i < 60; i++) {
      choiceStep(restored, { power: !i, powerHeld: true }, []);
      update(restored);
    }
    assert.equal(restored.story.remindedAt, n);
    assert.deepEqual(changes.slice(2), [[n, false], [n + 1, false]]);
  }
});

test('release crosses a scheduled join, never a gap, and cannot stop a channel twice', () => {
  for (const before of [.079, .04, .001, 0]) {
    const { starts, clock, group } = setup();
    const run = {};
    group.set(run, 0, false);
    const [first, second] = starts.filter(s => s.name === 'percussion');
    close(second.at, 2.02);
    assert.ok(first.gain === second.gain);
    close(first.gain.points.at(-1).value, drum);
    clock.audio = second.at - before;
    group.set(run, 1, false);
    const end = clock.audio + .08;
    clock.audio += .01;
    group.set(run, 2, false);
    group.leave();
    assert.deepEqual(first.stops, []);
    assert.equal(second.stops.length, 1);
    close(second.stops[0], end);
    close(first.gain.points.at(-1).at, end);
    assert.equal(first.gain.points.at(-1).value, 0);
  }
});

test('a delayed last ended event cannot leave an empty block holding the queue', () => {
  const { starts, clock, group } = setup();
  const run = {};
  group.set(run, 0, false);
  clock.audio = 2.03;
  for (const s of starts.slice(1, 4)) s.finish();
  group.set(run, 1, false);
  starts[0].finish();
  assert.deepEqual(starts.filter(s => s.index === 2).map(s => s.name), layers.slice(1));
  group.leave();
});

test('the two short pieces and the wrap keep the original common phase', () => {
  const { starts, group, clock } = setup();
  group.set({}, 0, false);
  let at = .05;
  for (let i = 0; i <= frames.length; i++) {
    const index = i % frames.length;
    const block = starts.slice(i * 4, i * 4 + 4);
    assert.deepEqual(block.map(s => s.name), layers);
    for (const [j, source] of block.entries()) {
      assert.equal(source.index, index);
      assert.ok(source.gain === starts[j].gain);
      close(source.at, at);
    }
    at += frames[index] / 48000;
    clock.audio = at;
    for (const s of block) s.finish();
  }
  close(starts[52].at, .05 + 25.59);
  group.leave();
});

test('a first decode settling at the deadline cannot beat the delayed timer', async () => {
  const pending = deferred();
  const { starts, requests, clock, group } = setup((k, i) => k === 'bass' ? pending.promise : buffer(k, i));
  group.set({}, 0, false);
  assert.equal(starts.length, 0);
  clock.wall = .75;
  pending.resolve(buffer('bass', 0));
  await pending.promise;
  assert.ok(requests[1].signal.aborted);
  assert.deepEqual(starts.slice(0, 3).map(s => s.name), ['percussion', 'strings', 'woodwinds']);
  assert.ok(starts.every(s => s.name !== 'bass'));
  group.leave();
});

test('timeout uses wall time, leaves the installed first piece and releases the other three', async () => {
  for (const before of [.04, .75]) {
    const pending = deferred();
    const { starts, requests, clock, group, wall } = setup((k, i) =>
      k === 'percussion' && i === 1 ? pending.promise : buffer(k, i));
    const run = {};
    group.set(run, 0, false);
    wall(.749);
    assert.equal(starts.length, 4);
    wall(.750);
    assert.equal(clock.audio, 0);
    assert.equal(starts.length, 7);
    assert.ok(requests[4].signal.aborted);
    const first = starts[0];
    close(first.gain.points.at(-1).at, 2.02);
    clock.audio = 1.15;
    group.set(run, 0, true);
    close(first.gain.points.at(-1).at, 2.02);
    clock.audio = 2.02 - before;
    group.set(run, 1, false);
    const end = Math.min(clock.audio + .08, 2.02);
    close(first.gain.points.at(-1).at, end);
    assert.equal(first.gain.points.at(-1).value, 0);
    if (before < .08) assert.deepEqual(first.stops, []);
    else close(first.stops[0], end);
    pending.resolve(buffer('percussion', 1));
    await pending.promise;
    assert.equal(starts.length, 7);
    group.leave();
  }
});

test('no cold attack or extension of an interrupted fade when the next piece fails', () => {
  for (const time of [0, .02, .05, .11]) {
    const { starts, group, clock } = setup((k, i) => k === 'percussion' && i === 1 ? null : buffer(k, i));
    group.set({}, 0, false);
    clock.audio = time;
    group.leave();
    const first = starts[0], end = time <= first.at ? time : time + .08;
    assert.equal(first.stops.length, 1);
    close(first.stops[0], end);
    close(first.gain.points.at(-1).at, end);
    assert.equal(first.gain.points.at(-1).value, 0);
    if (time <= first.at) assert.ok(first.gain.points.every(p => p.value === 0));
    else close(first.gain.points.at(-2).value, drum / 2);
  }
});

test('old decodes and fading sources count against the same sixteen slots after re-entry', async () => {
  const stale = deferred();
  let calls = 0;
  const { starts, group, requests } = setup((k, i) => ++calls <= 4 ? stale.promise : buffer(k, i));
  group.prime({});
  group.leave();
  group.set({}, 0, false);
  group.leave();
  group.set({}, 0, false);
  assert.equal(requests.length, 16);
  assert.equal(starts.length, 12);
  assert.ok(requests.slice(0, 4).every(r => r.signal.aborted));
  stale.resolve(buffer('percussion', 0));
  await stale.promise;
  await Promise.resolve();
  assert.equal(requests.length, 20);
  assert.equal(starts.length, 16);
  assert.deepEqual(starts.slice(-4).map(s => s.name), layers);
  assert.ok(starts.slice(-4).every(s => s.index === 1));
  group.leave();
  for (const s of starts) s.finish();
  await Promise.resolve();
  assert.equal(starts.length, 16);
});

test('a stale fetch or decode cannot replace or evict compressed bytes of the next run', async () => {
  for (const outcome of ['fetch', 'decode', 'failure']) {
    const old = deferred(), decoding = deferred();
    const requests = [], samples = [];
    const response = byte => ({ ok: true, arrayBuffer: async () => Uint8Array.of(byte).buffer });
    const load = fetchLayers((url, { signal }) => {
      requests.push({ url, signal });
      return requests.length === 1 ? old.promise : response(2);
    }, () => ({
      sampleRate: 48000,
      decodeAudioData(bytes) {
        const data = new Uint8Array(bytes);
        samples.push(data[0]);
        data.fill(0); // each decoder must own a fresh copy
        return samples.at(-1) === 1 ? decoding.promise : buffer('bass', 0);
      }
    }));
    const cancel = new AbortController(), next = new AbortController();
    const first = load('bass', 0, cancel.signal);
    const rejected = assert.rejects(first);
    if (outcome === 'decode') {
      old.resolve(response(1));
      await old.promise;
      await Promise.resolve();
      assert.deepEqual(samples, [1]);
    }
    cancel.abort();
    await load('bass', 0, next.signal);
    if (outcome === 'failure') old.reject(Error('gone'));
    else if (outcome === 'decode') decoding.resolve(buffer('bass', 0));
    else old.resolve(response(1));
    await rejected;
    await load('bass', 0, next.signal);
    assert.equal(requests.length, 2);
    assert.ok(requests[0].signal.aborted && !requests[1].signal.aborted);
    assert.ok(requests.every(r => r.url === './music/giving/bass/0.ogg'));
    assert.deepEqual(samples, outcome === 'decode' ? [1, 2, 2] : [2, 2]);
  }
});
