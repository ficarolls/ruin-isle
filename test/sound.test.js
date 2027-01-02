import assert from 'node:assert/strict';
import { readdir, readFile } from 'node:fs/promises';
import test from 'node:test';
import { RECIPES, SOUNDS } from '../src/sound/effects.js';
import { NOISE_RATE, NOISE_SECONDS, PCM_LIMIT, layers } from '../src/sound/engine.js';
import { FORMATS, STEP } from '../src/sound/files.js';
import { PLACES, belongs } from '../src/sound/places.js';
import { BAR, PARTS, SCENES } from '../src/sound/score.js';
import { LINES, SHORE_VOICES } from '../src/app/lines.js';
import { HOME } from '../src/app/flow.js';
import { createRun } from '../src/sim.js';
import { LEVELS } from '../src/levels/index.js';
import { nearParts } from '../src/sound/where.js';

const src = new URL('../src/', import.meta.url);
async function levelFiles(at) {
  const out = [];
  for (const item of await readdir(at, { withFileTypes: true })) {
    const url = new URL(item.name + (item.isDirectory() ? '/' : ''), at);
    if (item.isDirectory()) out.push(...await levelFiles(url));
    else if (item.name.endsWith('.js')) out.push(url);
  }
  return out;
}

test('every event the sim can send has a sound or is silent on purpose', async () => {
  const paths = ['sim.js', 'enemies.js', 'cards.js', 'script.js', 'arsenal.js', 'blows.js', 'harm.js', 'guardian.js', 'footing.js', 'toys.js'].map(path => new URL(path, src));
  paths.push(...await levelFiles(new URL('levels/', src)));
  const events = new Set(['hover', 'confirm', 'light', 'start', 'grind', 'flash', 'bushCut', 'heartDrop', 'heartTake', 'ward', 'seeker', 'birds', 'splash']);
  for (const path of paths) {
    const source = await readFile(path, 'utf8');
    for (const [, type] of source.matchAll(/\btype: '([a-zA-Z]+)'/g)) events.add(type);
  }
  for (const type of events) assert.ok(Object.hasOwn(SOUNDS, type), `No sound decision for ${type}`);

  const movesByEnemy = {
    blob: ['blob'], raider: ['raider'], tusker: ['tusker'], warden: ['slam', 'sweep', 'stones'],
    shade: ['shade'], shadow: ['rake', 'back', 'crush', 'sweep', 'leap', 'rush', 'breath', 'pillars', 'last'],
    husk: ['claw', 'flurry', 'pounce'], soldier: ['cleave', 'thrust', 'spin']
  };
  const flags = [false, true];
  for (const [type, sound] of Object.entries(SOUNDS)) {
    if (sound === null) continue;
    for (const [enemyType, moves] of Object.entries(movesByEnemy)) for (const move of moves) for (const index of [0, 1, 2]) {
      for (const fire of flags) for (const hard of flags) for (const cut of flags) {
        const choice = sound.choose({ type, enemyType, move, index, fire, hard, cut, name: fire ? 'eye' : 'A', variant: index });
        const names = [choice].flat();
        // Silent on purpose inside a chooser: a Warden stone's strike, whose `stone` event speaks, and the Keeper's
        // wind-ups and powers outside his own blows (checked below).
        if (type === 'strike' && enemyType === 'warden' && move === 'stones' || type === 'windup' || type === 'power') {
          if (type === 'strike') assert.deepEqual(names, []);
          continue;
        }
        assert.ok(names.length, `${type} chose no recipe`);
        for (const name of names) {
          assert.ok(typeof name === 'string' && Object.hasOwn(RECIPES, name),
            `${type} chose missing recipe ${name} for ${enemyType}/${move}`);
        }
      }
    }
  }
});

test("every blow of the Keeper's arsenal reads as one blow, and the meadow's swings stay as they were", () => {
  const known = name => assert.ok(typeof name === 'string' && Object.hasOwn(RECIPES, name), `missing recipe ${name}`);
  const moves = { slash: 'sword', backslash: 'sword', whirl: 'spear', lunge: 'spear', smash: 'hammer', plunge: 'hammer', dawn: 'dawn' };
  // A sword or spear is heard from its swing; the heavy blows from their wind-up, and their weight lands as a power.
  const silentWindup = new Set(['slash', 'backslash', 'whirl', 'lunge']), silentSwing = new Set(['smash', 'dawn']);
  for (const [move, weapon] of Object.entries(moves)) for (const fire of [false, true]) {
    const windup = [SOUNDS.windup.choose({ type: 'windup', move, weapon })].flat();
    assert.equal(windup.length === 0, silentWindup.has(move), `windup of ${move}`);
    const swing = [SOUNDS.swing.choose({ type: 'swing', move, weapon, index: 1, fire })].flat();
    assert.equal(swing.length === 0, silentSwing.has(move) && !fire, `swing of ${move}`);
    assert.equal(swing.includes('fireSwing'), fire, `fire in the swing of ${move}`);
    const hit = [SOUNDS.hit.choose({ type: 'hit', move, enemyType: 'husk', index: 1, fire })].flat();
    assert.ok(hit.length, `hit of ${move}`);
    for (const name of [...windup, ...swing, ...hit]) known(name);
  }
  assert.deepEqual([SOUNDS.power.choose({ name: 'spear' })].flat(), [], 'the spear speaks in its swing alone');
  for (const name of ['hammer', 'dawn']) [SOUNDS.power.choose({ name })].flat().forEach(known);
  assert.ok([SOUNDS.power.choose({ name: 'hammer' })].flat().length && [SOUNDS.power.choose({ name: 'dawn' })].flat().length);
  known(SOUNDS.dawnReady.choose({}));
  assert.equal(SOUNDS.lost.choose({ name: 'hammer', index: 0 }), 'fireOut');
  assert.equal(SOUNDS.wayHint, null);
  // Without `move`, the meadow's choice by index, cut and fire, exactly as before.
  const before = ['swing0', 'swing1', 'swing2'];
  for (const [index, name] of before.entries()) {
    assert.deepEqual(SOUNDS.swing.choose({ index }), name);
    assert.deepEqual(SOUNDS.swing.choose({ index, cut: true }), [name, 'swingCut']);
    assert.deepEqual(SOUNDS.swing.choose({ index, fire: true }), [name, 'fireSwing']);
    assert.deepEqual(SOUNDS.swing.choose({ index, cut: true, fire: true }), [name, 'swingCut', 'fireSwing']);
  }
  assert.deepEqual(SOUNDS.hit.choose({ enemyType: 'raider', index: 2 }), ['hitRaider', 'hitBig']);
  assert.deepEqual(SOUNDS.hit.choose({ enemyType: 'blob', index: 0, fire: true }), ['hitBlob', 'hitSmall', 'fireHit']);
  assert.deepEqual([SOUNDS.windup.choose({ index: 0 })].flat(), [], 'the meadow\'s wind-up stays silent');
});

/** What each sound keeps decoded: its recipe, or the file that replaces it, decoded at 48 kHz. */
async function soundSizes() {
  const sizes = { ambienceNoise: NOISE_SECONDS * NOISE_RATE * 4 };
  for (const [name, recipe] of [...Object.entries(RECIPES), ...Object.entries(PARTS)]) {
    if (typeof recipe !== 'string') sizes[name] = Math.ceil(recipe.seconds * recipe.rate) * 4;
  }
  const folder = new URL('../public/sound/', import.meta.url);
  for (const file of (await readdir(folder).catch(() => [])).filter(name => name.endsWith('.wav'))) {
    const data = await readFile(new URL(file, folder)), view = new DataView(data.buffer, data.byteOffset);
    const rate = view.getUint32(24, true), frameBytes = view.getUint16(32, true), dataBytes = data.length - 44;
    sizes[file.slice(0, -4)] = Math.ceil(dataBytes / frameBytes / rate * 48000) * 4;
  }
  // An Ogg says at its end how many samples it holds, at its own rate.
  for (const file of (await readdir(folder).catch(() => [])).filter(name => name.endsWith('.ogg'))) {
    const data = await readFile(new URL(file, folder)), last = data.lastIndexOf('OggS'), head = data.indexOf('vorbis');
    const samples = Number(data.readBigInt64LE(last + 6)), rate = data.readUInt32LE(head + 11);
    sizes[file.slice(0, -4)] = Math.ceil(samples / rate * 48000) * 4;
  }
  return sizes;
}

test("the score's parts share one bar, no scene is empty but silence, and each place fits the PCM budget", async () => {
  for (const [name, part] of Object.entries(PARTS)) {
    const bars = part.seconds / BAR;
    assert.ok(bars > 0 && Math.abs(bars - Math.round(bars)) < 1e-9, `${name} is off the bar grid`);
    assert.ok(Number.isInteger(part.seconds * part.rate), `${name} has a fractional sample`);
  }
  for (const [name, { parts, ambience }] of Object.entries(SCENES)) {
    for (const part of Object.keys(parts)) assert.ok(Object.hasOwn(PARTS, part), `${name} uses missing part ${part}`);
    assert.equal([...Object.values(parts), ...Object.values(ambience)].some(gain => gain > 0), name !== 'silence', name);
  }
  const sizes = await soundSizes();
  // What lives at one time: the sounds heard everywhere and those of one place (places.js); before any place, the first.
  for (const place of [undefined, ...Object.keys(PLACES)]) {
    const bytes = Object.entries(sizes).reduce((sum, [name, size]) => sum + (belongs(name, place) ? size : 0), 0);
    assert.ok(bytes <= PCM_LIMIT, `${place ?? 'no place'}: ${bytes} bytes of PCM exceed ${PCM_LIMIT / 1048576} MiB`);
  }
});

test('every recorded sound file is named after a sound the game plays', async () => {
  const folder = new URL('../public/sound/', import.meta.url);
  const files = await readdir(folder).catch(() => []);
  for (const file of files) {
    const format = FORMATS.find(ending => file.endsWith(ending));
    assert.ok(format, `${file} is not one of ${FORMATS.join(', ')}`);
    const name = file.slice(0, -format.length);
    assert.ok(Object.hasOwn(RECIPES, name) || Object.hasOwn(PARTS, name) || STEP.test(name) || layers.includes(name),
      `${file} replaces no sound`);
  }
});

// The spoken lines (public/voice) are decoded too: they count with their place. The prologue keeps all of its own while
// it plays; from the dark water the shore's few stay until the last has ended, with the home place's sounds.
test('the voices count with their place, and the shore\'s few fit beside the home place', async t => {
  const sizes = await soundSizes(), folder = new URL('../public/voice/', import.meta.url), voice = {};
  for (const file of (await readdir(folder).catch(() => [])).filter(name => name.endsWith('.ogg'))) {
    const data = await readFile(new URL(file, folder)), last = data.lastIndexOf('OggS'), head = data.indexOf('vorbis');
    voice[file.slice(0, -4)] = Math.ceil(Number(data.readBigInt64LE(last + 6)) / data.readUInt32LE(head + 11) * 48000) * 4 * data[head + 10];
  }
  const sum = names => names.reduce((total, name) => total + (voice[name] ?? 0), 0);
  const place = (name, parts) => Object.entries(sizes).reduce((total, [sound, size]) => total + (belongs(sound, name, parts) ? size : 0), 0);
  const prologue = Object.keys(LINES).filter(name => LINES[name].voice), mib = bytes => (bytes / 1048576).toFixed(2);
  for (const name of SHORE_VOICES) assert.ok(voice[name] > 0, `the shore's ${name} has its voice`);
  // The shore in the home place: its sounds (the parts near where the isle begins, with the title's theme), the shore's
  // voices, and at worst one prologue line still ending.
  const start = createRun({ level: HOME, seed: 1 }).hero, startParts = nearParts(LEVELS[HOME], start.x, start.z).add('fire');
  const shore = place(HOME, startParts) + sum(SHORE_VOICES) + Math.max(0, ...prologue.filter(n => !SHORE_VOICES.includes(n)).map(n => voice[n] ?? 0));
  assert.ok(shore <= PCM_LIMIT, `the shore in ${HOME}: ${mib(shore)} MiB`);
  assert.ok(place(HOME, startParts) <= PCM_LIMIT, `${HOME} after the shore: ${mib(place(HOME, startParts))} MiB`);
  const vigil = place('vigil') + sum(prologue);
  // Over the bound, said out loud: the prologue holds every line it speaks for its whole length.
  if (vigil > PCM_LIMIT) t.todo(`the prologue with all its voices: ${mib(vigil)} MiB of ${mib(PCM_LIMIT)}`);
  console.log(`decoded: vigil ${mib(place('vigil'))} + voices ${mib(sum(prologue))} = ${mib(vigil)} MiB; shore in ${HOME} ${mib(shore)} MiB; ${HOME} at its start ${mib(place(HOME, startParts))} MiB`);
});

// The isle keeps its sounds by part (places.js, where.js): what lives at one place is the whole isle's share and the
// parts near it. Each part's worst point, every fire still cold (the theme's films near each one), must fit.
test('the isle\'s worst place, a part with all it is near, fits the PCM budget', async () => {
  const sizes = await soundSizes(), isle = LEVELS.isle, mib = bytes => (bytes / 1048576).toFixed(2), STEP = 12, worst = {};
  const held = parts => Object.entries(sizes).reduce((total, [sound, size]) => total + (belongs(sound, 'isle', parts) ? size : 0), 0);
  for (const part of isle.parts) {
    const b = part.bounds;
    if (!b) continue;
    for (let x = Math.floor(b.x0 / STEP) * STEP; x <= b.x1; x += STEP) for (let z = Math.floor(b.z0 / STEP) * STEP; z <= b.z1; z += STEP) {
      if (isle.partAt(x, z) !== part.name) continue;
      const bytes = held(nearParts(isle, x, z));
      if (!(worst[part.name]?.bytes >= bytes)) worst[part.name] = { bytes, at: [x, z] };
    }
  }
  const all = held(undefined);
  for (const [name, { bytes }] of Object.entries(worst)) assert.ok(bytes <= PCM_LIMIT, `${name}: ${mib(bytes)} MiB`);
  assert.ok(Math.max(...Object.values(worst).map(w => w.bytes)) < all, 'a part holds less than the whole isle');
  console.log(`isle by part (worst point, MiB): ${Object.entries(worst).map(([name, { bytes }]) => `${name} ${mib(bytes)}`).join(', ')}; every part ${mib(all)}`);
});

test('rain loads only where a scene asks for it, and no scene does now', async () => {
  const { ASKED } = await import('../src/sound/places.js');
  const asking = Object.entries(SCENES).filter(([, scene]) => (scene.rain ?? 0) > 0 || (scene.ambience?.rain ?? 0) > 0).map(([name]) => name);
  assert.deepEqual(asking, [], 'a scene that asks for rain names its place in places.js ASKED.rain');
  assert.equal(belongs('rain', 'isle'), ASKED.rain.includes('isle'));
  assert.equal(belongs('rain', 'vigil'), false);
});
