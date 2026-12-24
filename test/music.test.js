import assert from 'node:assert/strict';
import { readdir } from 'node:fs/promises';
import test from 'node:test';

const folder = new URL('../public/music/', import.meta.url);
const files = (await readdir(folder, { recursive: true })).map(file => file.replaceAll('\\', '/')).filter(file => file.endsWith('.ogg')).sort();
// What build.mjs gives the game.
globalThis.MUSIC_FILES = files;
const { SCENE_TRACKS, TRACK_GAIN, createMusic } = await import('../src/sound/music.js');
const { MUSIC } = await import('../src/sound/files.js');
const { SCENES } = await import('../src/sound/score.js');

test('every scene with music has its loop, in pieces numbered from 0, and nothing else lies in public/music', () => {
  const tracks = new Set(Object.values(SCENE_TRACKS));
  for (const scene of Object.keys(SCENE_TRACKS)) assert.ok(SCENES[scene], `no scene ${scene}`);
  for (const track of tracks) {
    assert.ok(MUSIC[track]?.length > 1, track);
    MUSIC[track].forEach((file, i) => assert.equal(file, `${track}/${i}.ogg`));
    assert.ok(TRACK_GAIN[track] > 0 && TRACK_GAIN[track] <= 1, track);
  }
  assert.deepEqual(Object.keys(MUSIC).sort(), [...tracks].sort());
  assert.equal(files.length, Object.values(MUSIC).reduce((sum, list) => sum + list.length, 0));
});

// A clock, tracks that record what they play, and pieces of 8 s (the last one shorter).
function fakes({ pending = false } = {}) {
  let time = 0;
  const waiting = [];
  const engine = {
    open: true, now: () => time,
    track() {
      const out = {
        played: [],
        gain: { value: 0, ramps: [], cancelScheduledValues() {}, setValueAtTime(value) { this.value = value; },
          linearRampToValueAtTime(value, at) { this.ramps.push([value, +(at - time).toFixed(3)]); this.value = value; } },
        play(buffer, at) {
          const source = { buffer, at, stopped: false, onended: null, stop() { this.stopped = true; } };
          out.played.push(source);
          return source;
        }
      };
      return out;
    }
  };
  const piece = (name, index) => {
    const buffer = { name, index, duration: index === MUSIC[name].length - 1 ? 4.5 : 8 };
    if (!pending) return buffer;
    return new Promise(resolve => waiting.push(() => resolve(buffer)));
  };
  return { engine, piece, waiting, tick(s) { time += s; } };
}

test('the first vigil primes its three upcoming loops, and the meadow is fetched when its place loads', () => {
  const { engine, piece } = fakes(), prefetched = [];
  piece.prefetch = name => prefetched.push(name);
  const music = createMusic(engine, { piece });
  music.prime('vigil'); music.prime('vigil');
  assert.deepEqual(prefetched.sort(), ['climb', 'shadow', 'theme']);
  music.prime('meadow'); music.prime('meadow');
  assert.deepEqual(prefetched.sort(), ['climb', 'meadow', 'shadow', 'theme']);
});

test('a loop plays its pieces end to end, two ahead at most, and round from its last piece to its first', () => {
  const { engine, piece, tick } = fakes();
  const tracks = [];
  const track = engine.track;
  engine.track = () => { const out = track(); tracks.push(out); return out; };
  const music = createMusic(engine, { piece });
  music.scene('storm');
  const [climb] = tracks;
  assert.deepEqual(climb.played.map(s => [s.buffer.index, s.at]), [[0, .05], [1, 8.05]]);
  assert.deepEqual(climb.gain.ramps.at(-1), [TRACK_GAIN.climb, 1.55], 'the fade starts with the first piece');
  const count = MUSIC.climb.length;
  let at = 8.05;
  for (let i = 1; i < count + 1; i++) {
    tick(8);
    climb.played.at(-2).onended();
    const next = climb.played.at(-1);
    assert.equal(next.buffer.index, (i + 1) % count);
    at += climb.played.at(-2).buffer.duration;
    assert.equal(+next.at.toFixed(3), +at.toFixed(3), `piece ${next.buffer.index} starts where the last one ends`);
    if (climb.played.at(-2).buffer.duration < 8) tick(climb.played.at(-2).buffer.duration - 8);
  }
});

test('a scene fades its own loop in and every other one out; the silence cuts at once', () => {
  const { engine, piece } = fakes();
  const outs = [];
  const track = engine.track;
  engine.track = () => { const out = track(); outs.push(out); return out; };
  const music = createMusic(engine, { piece });
  music.scene('storm');
  music.scene('fight');
  assert.equal(outs.length, 1, 'the court fight keeps the climb');
  assert.equal(outs[0].gain.ramps.length, 1);
  music.scene('shadow');
  const [climb, shadow] = outs;
  assert.deepEqual(climb.gain.ramps.at(-1), [0, 2.5]);
  assert.equal(shadow.gain.ramps.at(-1)[0], TRACK_GAIN.shadow);
  music.scene('silence');
  assert.deepEqual(shadow.gain.ramps.at(-1), [0, .15]);
});

test('a loop that fails to load gives its scene back to the parts, and a late decode after a stop is dropped', async () => {
  const { engine, piece, waiting } = fakes({ pending: true });
  const lost = [];
  const outs = [];
  const track = engine.track;
  engine.track = () => { const out = track(); outs.push(out); return out; };
  const music = createMusic(engine, { piece: (name, i) => name === 'theme' ? Promise.reject(new Error('gone')) : piece(name, i), onFail: name => lost.push(name) });
  music.scene('shore');
  await new Promise(resolve => setTimeout(resolve, 0));
  assert.deepEqual(lost, ['theme']);
  assert.ok(!music.has('shore') && music.has('meadow'));

  music.scene('meadow');
  music.scene('silence');
  waiting.shift()();
  await new Promise(resolve => setTimeout(resolve, 0));
  assert.equal(outs.at(-1).played.length, 0, 'the meadow decoded after the silence never plays');
});
