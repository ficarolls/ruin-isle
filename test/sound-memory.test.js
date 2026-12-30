// Sounds leave memory with their place (src/sound/places.js): the whole sound system runs on a fake device here.
import assert from 'node:assert/strict';
import { readdir, readFile } from 'node:fs/promises';
import test from 'node:test';
import { LINES, VOICES } from '../src/app/words.js';

const folder = new URL('../public/sound/', import.meta.url);
const names = (await readdir(folder)).sort();
const bytesOf = new Map(await Promise.all(names.map(async file => [file, await readFile(new URL(file, folder))])));
// What build.mjs gives the game: every file in public/sound/, and no music, so the score's parts play.
globalThis.SOUND_FILES = names;
globalThis.MUSIC_FILES = [];

// Samples at 48 kHz in a file, as the PCM test in sound.test.js reads them.
function framesOf(data) {
  if (data.toString('latin1', 0, 4) === 'RIFF') {
    const view = new DataView(data.buffer, data.byteOffset);
    return Math.ceil((data.length - 44) / view.getUint16(32, true) / view.getUint32(24, true) * 48000);
  }
  const last = data.lastIndexOf('OggS'), head = data.indexOf('vorbis');
  return Math.ceil(Number(data.readBigInt64LE(last + 6)) / data.readUInt32LE(head + 11) * 48000);
}

// Any node, parameter or method the engine asks for: it takes every call and value.
const anything = () => new Proxy(function () {}, {
  get(target, key) {
    if (key === 'then') return undefined;
    if (key === Symbol.toPrimitive) return () => 0;
    if (!(key in target)) target[key] = anything();
    return target[key];
  },
  apply: () => anything()
});
function buffer(channels, length, sampleRate) {
  const data = [];
  return { numberOfChannels: channels, length, sampleRate, duration: length / sampleRate,
    getChannelData: ch => (data[ch] ??= new Float32Array(length)) };
}
const sources = [], devices = [];
const decoder = { hold: null, calls: {} };
class Device {
  constructor(channels = 2, length = 1, sampleRate = 48000) {
    Object.assign(this, { length, sampleRate, state: 'running', currentTime: 0, destination: anything() });
    devices.push(this);
    return new Proxy(this, { get: (target, key) => key in target ? target[key] : anything() });
  }
  createBuffer(channels, length, rate) { return buffer(channels, length, rate); }
  createBufferSource() {
    const source = { playbackRate: anything(), connect() {}, disconnect() {}, start(at) { this.at = at; }, stop(at) { this.stoppedAt = at; } };
    sources.push(source);
    return source;
  }
  startRendering() { return Promise.resolve(buffer(1, this.length, this.sampleRate)); }
  resume() { return Promise.resolve(); }
  async decodeAudioData(data) {
    const file = filesOf.get(data);
    decoder.calls[file] = (decoder.calls[file] ?? 0) + 1;
    if (decoder.hold?.file === file) await decoder.hold.promise;
    return buffer(1, framesOf(bytesOf.get(file)), 48000);
  }
}
globalThis.AudioContext = Device;
globalThis.OfflineAudioContext = Device;
globalThis.requestIdleCallback = callback => setTimeout(() => callback({ timeRemaining: () => 50, didTimeout: false }), 0);
const filesOf = new WeakMap();
globalThis.fetch = async url => {
  const file = decodeURIComponent(String(url).split('/').pop()), data = bytesOf.get(file);
  if (!data) return { ok: false };
  return { ok: true, arrayBuffer: async () => {
    const copy = data.buffer.slice(data.byteOffset, data.byteOffset + data.length);
    filesOf.set(copy, file);
    return copy;
  } };
};

const { createSound } = await import('../src/sound/index.js');
const { RECIPES, SOUNDS, voiceTakes } = await import('../src/sound/effects.js');
const { AMBIENCE_NOISE, NOISE_RATE, NOISE_SECONDS, PCM_LIMIT } = await import('../src/sound/engine.js');
const { FILES } = await import('../src/sound/files.js');
const { PLACES, belongs, placesOf } = await import('../src/sound/places.js');
const { partsOf } = await import('../src/sound/places.js');
const { PARTS } = await import('../src/sound/score.js');

// What the queue keeps of each sound: a file where there is one, else its recipe.
const sizes = { [AMBIENCE_NOISE]: NOISE_SECONDS * NOISE_RATE * 4 };
for (const [name, recipe] of [...Object.entries(RECIPES), ...Object.entries(PARTS)]) sizes[name] = Math.ceil(recipe.seconds * recipe.rate) * 4;
for (const [name, file] of Object.entries(FILES)) sizes[name] = framesOf(bytesOf.get(file)) * 4;
const expected = place => Object.entries(sizes).reduce((sum, [name, size]) => sum + (belongs(name, place) ? size : 0), 0);
const wait = () => new Promise(resolve => setTimeout(resolve, 1));

function open() {
  const sound = createSound();
  sound.unlock(true);
  return sound;
}
// A sound plays only while its place is loaded: count what the engine started.
function plays(sound, name, type = name) {
  const before = sound.heard()[name] ?? 0;
  sound.event({ type });
  return (sound.heard()[name] ?? 0) > before;
}

test('every place of the table holds sounds the game has, and loops stay out of it', () => {
  for (const [place, list] of Object.entries(PLACES)) {
    for (const entry of list) {
      const matches = Object.keys(sizes).filter(name => placesOf(name).includes(place) &&
        (entry.endsWith('*') ? name.startsWith(entry.slice(0, -1)) : name === entry));
      assert.ok(matches.length, `${place}: ${entry} names no sound`);
    }
  }
  for (const name of [AMBIENCE_NOISE, 'wind', 'sea', ...Object.keys(PARTS)]) assert.deepEqual(placesOf(name), [], name);
  // Rain is a loop only the places that ask for it load (places.js ASKED); none does now.
  assert.equal(belongs('rain', undefined), false);
});

test('memory goes prologue, meadow, New Game: each place loads, leaves and loads again', async () => {
  const sound = open();
  sound.scene('storm', { level: 'vigil' });
  await sound.settled();
  const vigil = sound.memory();
  assert.equal(vigil, expected('vigil'));
  assert.ok(vigil <= PCM_LIMIT);
  assert.ok(plays(sound, 'shadowRoar', 'bellow'), 'the vigil plays its own sound');
  const ringing = sources.filter(source => source.buffer?.length === sizes.shadowRoar / 4 && source.stoppedAt === undefined);
  assert.ok(ringing.length, 'the roar rings');

  // The prologue ends: the vigil's sounds fall silent and leave the count at once, before the meadow's load.
  sound.scene('meadow', { level: 'meadow' });
  const common = expected(undefined), shared = Object.entries(sizes).reduce((sum, [name, size]) => {
    // What the vigil and the meadow both hold stays loaded; what the vigil shares only with the isle goes.
    const places = placesOf(name);
    return sum + (places.includes('vigil') && places.includes('meadow') ? size : 0);
  }, 0);
  assert.equal(sound.memory(), common + shared);
  assert.ok(ringing.every(source => source.stoppedAt !== undefined), 'what still rang of the vigil stops');
  await sound.settled();
  const meadow = sound.memory();
  assert.equal(meadow, expected('meadow'));
  assert.ok(meadow < vigil, 'the vigil takes more than the meadow');
  assert.ok(!plays(sound, 'shadowRoar', 'bellow'), 'a vigil sound does not play on the meadow');
  assert.ok(plays(sound, 'seeker'), 'the meadow plays its own sound');
  assert.ok(plays(sound, 'jump'), 'the hero is heard everywhere');

  // New Game: the prologue again.
  const roarDecoded = decoder.calls['shadowRoar.ogg'];
  sound.scene('storm', { level: 'vigil', now: true });
  assert.equal(sound.memory(), common + shared);
  await sound.settled();
  assert.equal(sound.memory(), vigil);
  assert.equal(decoder.calls['shadowRoar.ogg'], roarDecoded + 1, 'the file is fetched and decoded again');
  assert.ok(plays(sound, 'door'), 'the vigil is heard again');
  assert.ok(!plays(sound, 'seeker'));
});

test('a skip while a place still loads leaves no half-loaded sound of it, and coming back loads it whole', async () => {
  const sound = open();
  let release;
  decoder.hold = { file: 'shadowRoar.ogg', promise: new Promise(resolve => { release = resolve; }) };
  const before = decoder.calls['shadowRoar.ogg'] ?? 0;
  sound.scene('storm', { level: 'vigil' });
  while ((decoder.calls['shadowRoar.ogg'] ?? 0) === before) await wait();
  // The roar is being decoded: the player skips the prologue.
  sound.scene('meadow', { level: 'meadow', now: true });
  release();
  decoder.hold = null;
  await sound.settled();
  assert.equal(sound.memory(), expected('meadow'));
  assert.ok(!plays(sound, 'shadowRoar', 'bellow'), 'the late roar did not enter memory');

  // Skip back and forth while one decodes: it is kept once, and nothing is left over.
  decoder.hold = { file: 'shadowRoar.ogg', promise: new Promise(resolve => { release = resolve; }) };
  const again = decoder.calls['shadowRoar.ogg'];
  sound.scene('storm', { level: 'vigil' });
  while (decoder.calls['shadowRoar.ogg'] === again) await wait();
  sound.scene('meadow', { level: 'meadow' });
  sound.scene('storm', { level: 'vigil' });
  release();
  decoder.hold = null;
  await sound.settled();
  assert.equal(sound.memory(), expected('vigil'));
  assert.equal(decoder.calls['shadowRoar.ogg'], again + 1, 'the roar in hand was kept, not made twice');
  assert.ok(plays(sound, 'shadowRoar', 'bellow'));
});

// The spoken lines live with their place too: the prologue's all, then from the water only the shore's few, and none
// once the last has ended; a line that still sounds is never cut off by its release.
test('voices: the prologue keeps its own, the shore keeps its few until they end, New Game loads them again', async () => {
  const { LINES, SHORE_VOICES } = await import('../src/app/lines.js');
  const folder = new URL('../public/voice/', import.meta.url);
  for (const file of await readdir(folder)) bytesOf.set(file, await readFile(new URL(file, folder)));
  const prologue = Object.keys(LINES).filter(name => LINES[name].voice);
  const sound = open();
  await sound.keepVoices(prologue);
  for (const name of prologue) assert.ok(sound.voiced(name), `${name} is loaded in the prologue`);
  const all = sound.voiceBytes();
  // The water: the shore's lines stay, the rest leave at once (none of them sounds).
  await sound.keepVoices(SHORE_VOICES);
  for (const name of prologue) assert.equal(sound.voiced(name), SHORE_VOICES.includes(name), name);
  assert.ok(sound.voiceBytes() < all);
  // The last line sounds as the player presses Continue: it stays until it has ended, then leaves.
  const last = SHORE_VOICES.at(-1), long = sound.say(last);
  assert.ok(long > 0, 'it plays');
  await sound.keepVoices([]);
  assert.equal(sound.voiced(last), true, 'not cut off while it sounds');
  assert.equal(sound.voiced(SHORE_VOICES[0]), false);
  await new Promise(resolve => setTimeout(resolve, long * 1000 + 150));
  assert.equal(sound.voiced(last), false, 'gone once it has ended');
  assert.equal(sound.voiceBytes(), 0);
  // New Game: the prologue's voices come back.
  await sound.keepVoices(prologue);
  assert.ok(prologue.every(name => sound.voiced(name)));
  // An unwanted line asked for by name does not sneak back into memory.
  await sound.keepVoices([]);
  await new Promise(resolve => setTimeout(resolve, 20));
  sound.say(prologue[0]);
  await wait();
  assert.equal(sound.voiced(prologue[0]), false);
});

test('voices: a line whose decode ends after its place was left does not come back, nor do the lines queued after it', async () => {
  const { LINES } = await import('../src/app/lines.js');
  const folder = new URL('../public/voice/', import.meta.url);
  for (const file of await readdir(folder)) bytesOf.set(file, await readFile(new URL(file, folder)));
  const lines = Object.keys(LINES).filter(name => LINES[name].voice).slice(0, 3);
  const sound = open();
  let free;
  decoder.hold = { file: `${lines[0]}.ogg`, promise: new Promise(resolve => { free = resolve; }) };
  const loading = sound.keepVoices(lines);
  await wait();
  sound.keepVoices([]);
  free();
  decoder.hold = null;
  await loading;
  await wait();
  for (const name of lines) assert.equal(sound.voiced(name), false, name);
  assert.equal(sound.voiceBytes(), 0);
});

test('on the isle a part\'s sounds load near it, and one still ringing leaves only once it has ended', async () => {
  const sound = open(), context = devices.at(-1);
  sound.scene('isleDawn', { level: 'isle' });
  sound.where(new Set(['meadow']));
  await sound.settled();
  const meadow = sound.memory();
  assert.equal(meadow, Object.entries(sizes).reduce((sum, [name, size]) => sum + (belongs(name, 'isle', new Set(['meadow'])) ? size : 0), 0));
  assert.deepEqual(partsOf('seeker'), ['meadow']);
  const first = sources.length;
  assert.ok(plays(sound, 'seeker'), 'the meadow\'s own sound plays in the meadow');
  // He goes to the cave: the seeker still rings, so it stays until it has ended; the cave's own load.
  sound.where(new Set(['cave']));
  const mine = sources.slice(first);
  assert.ok(mine.length && mine.every(source => source.stoppedAt === undefined), 'not cut');
  await sound.settled();
  const ringing = sound.memory();
  context.currentTime += 30;                                      // long past its end
  sound.where(new Set(['cave']));
  assert.equal(ringing - sound.memory(), sizes.seeker, 'it leaves once it has ended');
  assert.ok(plays(sound, 'cloak', 'cloakHint'), 'the shut cloak can flutter away from the meadow');
  assert.ok(!plays(sound, 'seeker'), 'and is not heard in the cave');
  assert.equal(sound.gaps().missing, 1, 'which counts as a missing cue');
});

const handStart = ['huntRise', 'huntRoar', 'guardianShift', 'toyCatch', 'confirm', 'start', 'slam', 'aftershock', 'page', 'slap'];
const forestRoad = new Set(['forest', 'hearth']);
function fromHunt() {
  const sound = createSound();
  sound.scene('silence', { level: 'isle' });
  sound.where(forestRoad);
  return sound;
}

test('Continue prepares the saved hand without opening the device or playing, then each request plays once', async () => {
  const sound = fromHunt(), outputs = devices.length;
  await sound.prepareHunt(forestRoad);
  assert.equal(sound.state, 'waiting');
  assert.ok(devices.slice(outputs).every(device => device.length > 1));
  assert.deepEqual(sound.heard(), {});
  assert.equal(sound.memory(), handStart.reduce((sum, name) => sum + sizes[name], 0));
  const prepared = devices.length;
  await sound.prepareHunt(forestRoad);
  assert.equal(devices.length, prepared);
  sound.unlock(true);
  for (const state of ['again', 'active']) sound.event({ type: 'hunt', state });
  assert.equal(sound.heard().huntRise, 1);
  assert.equal(sound.heard().huntRoar, 1);
  assert.deepEqual(sound.gaps(), { missing: 0, late: 0, last: null });
  await sound.settled();
  assert.ok(sound.memory() <= PCM_LIMIT);
  assert.equal(sound.heard().huntRise, 1);
  assert.equal(sound.heard().huntRoar, 1);
});

test('the pre-press draw yields to New Game or leaving the isle, even during the first buffer', async () => {
  for (const leave of [false, true]) {
    const sound = fromHunt(), drawing = sound.prepareHunt(forestRoad);
    if (leave) sound.scene('silence', { level: 'vigil' });
    else sound.where(new Set(['meadow']));
    await drawing;
    assert.equal(sound.memory(), 0);
    assert.deepEqual(sound.heard(), {});
  }
  const other = fromHunt();
  await other.prepareHunt(new Set(['cave', 'hearth']));
  assert.equal(other.memory(), handStart.filter(name => name !== 'toyCatch').reduce((sum, name) => sum + sizes[name], 0));
});

test('an unavailable or refused offline context neither blocks Continue nor replays a missed cue', async t => {
  const sound = fromHunt();
  t.after(() => { globalThis.OfflineAudioContext = Device; });
  globalThis.OfflineAudioContext = undefined;
  await sound.prepareHunt(forestRoad);
  assert.equal(sound.memory(), 0);
  globalThis.OfflineAudioContext = class { constructor() { throw new Error('gesture needed'); } };
  await sound.prepareHunt(forestRoad);
  assert.equal(sound.memory(), 0);
  globalThis.OfflineAudioContext = Device;
  sound.unlock(true);
  sound.event({ type: 'hunt', state: 'again' });
  assert.equal(sound.gaps().late, 1);
  await sound.settled();
  assert.equal(sound.heard().huntRise, undefined);
  sound.event({ type: 'hunt', state: 'again' });
  assert.equal(sound.heard().huntRise, 1);
});

test('a press during the first render shares the worker and never catches up a missed cue', async () => {
  const sound = fromHunt(), drawing = sound.prepareHunt(forestRoad);
  const started = devices.length;
  sound.prepareHunt(forestRoad);
  assert.equal(devices.length, started);
  sound.unlock(true);
  sound.event({ type: 'hunt', state: 'again' });
  assert.equal(sound.gaps().late, 1);
  await drawing;
  await sound.settled();
  assert.equal(sound.heard().huntRise, undefined);
  sound.event({ type: 'hunt', state: 'again' });
  assert.equal(sound.heard().huntRise, 1);
  assert.equal(sound.gaps().late, 1);
  assert.ok(sound.memory() <= PCM_LIMIT);
});

test('summitSound keeps the voices and actual fight choices on both sides of the bridge', () => {
  function check(type, event) {
    const sounds = [SOUNDS[type].choose(event)].flat();
    assert.ok(sounds.length, type);
    for (const name of sounds) {
      assert.ok(name in sizes, `${type} chose ${name}`);
      for (const place of ['summit', 'isle', 'yard']) assert.ok(belongs(name, place), `${place} lost ${name}`);
    }
    return sounds[0];
  }
  for (const line of ['bridgeAlone', 'bridgeOdd', 'bridgePip', 'bridgeDorn', 'bridgeMirel',
    'kingDown', 'crownHold', 'teacherPrettier', 'dawnFunny', 'dawnLantern']) {
    const who = VOICES[LINES[line].who];
    assert.ok(who, line);
    const family = check('voice', { who }).replace(/\d+$/, '');
    assert.equal(family.toLowerCase(), 'voice' + who);
    for (const name of Object.keys(sizes).filter(k => k.startsWith(family))) {
      for (const place of ['summit', 'isle', 'yard']) assert.ok(belongs(name, place), `${place} lost ${name}`);
    }
  }
  for (const enemyType of ['husk', 'soldier', 'guardian']) {
    for (const type of ['tell', 'strike', 'hit', 'kill']) check(type, { enemyType, index: 0, fire: true });
  }
  for (const color of ['white', 'violet']) check('glint', { enemyType: 'guardian', color });
  for (const move of ['slash', 'backslash', 'whirl', 'lunge', 'plunge']) check('swing', { move, fire: true });
  for (const move of ['smash', 'dawn', 'plunge']) check('windup', { move });
  for (const type of ['counter', 'kneel', 'finish', 'aftershock', 'guardianPart', 'awake', 'waveClear']) check(type, { tavi: true });
  for (const name of ['huntRoar', 'surge', 'toyHiss', 'voiceChild0', 'voiceHeart0']) {
    assert.ok(belongs(name, 'isle') && belongs(name, 'yard') && !belongs(name, 'summit'), name);
  }
});

const openingSize = speakers => ['confirm', 'start', ...speakers.flatMap(voiceTakes)]
  .reduce((total, name) => total + sizes[name], 0);

for (const speakers of [['tavi', 'flick'], ['orrin', 'tavi', 'halden'], ['tavi', 'orrin', 'pip']]) {
  test('summitSound prepares every take before Enter for ' + speakers.join('/'), async () => {
    const sound = fromHunt();
    await sound.prepareSummit(speakers);
    await sound.prepareSummit(speakers);
    assert.equal(sound.state, 'waiting');
    assert.equal(sound.memory(), openingSize(speakers));
    assert.deepEqual(sound.heard(), {});
    sound.unlock(true);
    assert.ok(plays(sound, 'confirm') && plays(sound, 'start'));
    for (const [i, who] of speakers.entries()) {
      const level = speakers.includes('flick') ? (i ? 'summit' : 'isle') : (i === 2 ? 'isle' : 'summit');
      sound.scene(null, { level });
      const first = sources.length;
      sound.event({ type: 'voice', who });
      assert.ok(voiceTakes(who).some(name => sound.heard()[name] === 1));
      assert.ok(sources.slice(first).some(s => Number.isFinite(s.at)));
    }
    assert.deepEqual(sound.gaps(), { missing: 0, late: 0, last: null });
    await sound.settled();
    assert.ok(sound.memory() <= PCM_LIMIT);
  });
}

for (const why of ['refused', 'stereo']) test('summitSound uses the recipe before Enter for ' + why + ' audio', async t => {
  t.after(() => { globalThis.OfflineAudioContext = Device; });
  globalThis.OfflineAudioContext = class extends Device {
    async decodeAudioData() {
      if (why === 'stereo') return buffer(2, 100, 48000);
      throw new Error('no Vorbis');
    }
  };
  const sound = fromHunt();
  await sound.prepareSummit(['orrin']);
  const size = voiceTakes('orrin').reduce((total, name) => {
    const recipe = RECIPES[name];
    return total + Math.ceil(recipe.seconds * recipe.rate) * 4;
  }, openingSize([]));
  assert.equal(sound.memory(), size);
  assert.equal(sound.state, 'waiting');
  globalThis.OfflineAudioContext = Device;
  sound.unlock(true);
  sound.event({ type: 'voice', who: 'orrin' });
  assert.equal(sound.gaps().late, 0);
  await sound.settled();
  assert.ok(sound.memory() <= PCM_LIMIT);
});

for (const why of ['leave', 'deadline', 'press']) test('summitSound releases a pending decode on ' + why, async t => {
  const sound = fromHunt();
  const old = Promise.withResolvers(), entered = Promise.withResolvers();
  const newer = Promise.withResolvers(), reentered = Promise.withResolvers();
  let calls = 0;
  t.after(() => { globalThis.OfflineAudioContext = Device; });
  if (why === 'deadline') t.mock.timers.enable({ apis: ['setTimeout'] });
  globalThis.OfflineAudioContext = class extends Device {
    async decodeAudioData(data) {
      if (why === 'deadline' && filesOf.get(data) === 'voiceTavi0.ogg') t.mock.timers.tick(1500);
      if (filesOf.get(data) === 'voiceTavi1.ogg') {
        if (++calls === 1) { entered.resolve(); await old.promise; }
        else { reentered.resolve(); await newer.promise; }
      }
      return super.decodeAudioData(data);
    }
  };
  const drawing = sound.prepareSummit(['tavi']);
  await entered.promise;
  if (why === 'leave') sound.scene('silence', { level: 'vigil' });
  if (why === 'deadline') t.mock.timers.tick(500); // A single 2 s budget, including the first take.
  if (why === 'press') {
    globalThis.OfflineAudioContext = Device;
    sound.unlock(true);
    await drawing;
    sound.event({ type: 'voice', who: 'orrin' });
    assert.equal(sound.gaps().late, 1);
    await sound.settled();
    old.resolve();
    await wait();
    assert.ok(voiceTakes('orrin').every(name => !sound.heard()[name]));
    assert.ok(sound.memory() <= PCM_LIMIT);
    return;
  }
  await drawing;
  if (why === 'leave') {
    assert.equal(sound.memory(), openingSize([]));
    sound.scene(null, { level: 'isle' });
  } else {
    assert.equal(sound.memory(), openingSize([]) + sizes.voiceTavi0);
    t.mock.timers.reset();
  }
  const next = sound.prepareSummit(['tavi']);
  await reentered.promise;
  old.resolve();
  await wait();
  assert.equal(sound.memory(), openingSize([]) + sizes.voiceTavi0);
  newer.resolve();
  await next;
  assert.equal(calls, 2);
  assert.equal(sound.memory(), openingSize(['tavi']));
  assert.deepEqual(sound.heard(), {});
});

for (const from of ['Continue', 'Hearth']) test('summitSound starts both voices from ' + from + ' and back', async () => {
  const sound = open();
  if (from === 'Hearth') {
    sound.scene('silence', { level: 'isle' });
    sound.where(new Set(['hearth']));
    await sound.settled();
  }
  sound.scene(null, { level: 'summit' });
  await sound.settled();
  assert.equal(sound.memory(), expected('summit'));
  assert.ok(sound.memory() < expected('isle') && sound.memory() <= PCM_LIMIT);
  function speak(who, family) {
    assert.equal(sound.state, 'running');
    const count = () => Object.entries(sound.heard()).reduce((n, [k, v]) => n + (k.startsWith(family) ? v : 0), 0);
    const before = count(), first = sources.length;
    sound.event({ type: 'voice', who, words: 7 });
    assert.equal(count(), before + 1);
    assert.ok(sources.slice(first).some(s => Number.isFinite(s.at)));
    assert.deepEqual(sound.gaps(), { missing: 0, late: 0, last: null });
  }
  speak('orrin', 'voiceOrrin');
  speak('tavi', 'voiceTavi');
  sound.event({ type: 'kneel', enemyType: 'guardian' });
  assert.equal(sound.heard().slam, 1);
  assert.equal(sound.heard().shadowHurt1, 1);
  sound.scene('silence', { level: 'isle' });
  sound.where(new Set(['hearth']));
  // Returning to the Hearth cannot evict these voices, even for one frame.
  speak('halden', 'voiceHalden');
  await sound.settled();
});

test('The active frames after a spear strike neither start voices nor ask for missing sounds', async () => {
  const sound = open();
  sound.scene('silence', { level: 'isle' });
  await sound.settled();
  const strike = { type: 'strike', enemyType: 'guardian', move: 'rush' };
  sound.event(strike);
  for (let i = 1; i < 18; i++) sound.event({ ...strike, follow: true });
  assert.equal(sound.heard().strikeWarden, 1);
  assert.deepEqual(sound.gaps(), { missing: 0, late: 0, last: null });
});
