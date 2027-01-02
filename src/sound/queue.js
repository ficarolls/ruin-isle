import { RECIPES, voiceTakes } from './effects.js';
import { AMBIENCE_NOISE, NOISE_RATE, NOISE_SECONDS, layers } from './engine.js';
import { FILES } from './files.js';
import { belongs, placesOf } from './places.js';
import { PARTS, SCENES } from './score.js';
import { randomFrom, render, runSteps, releaseNoise } from './synth.js';

const early = ['move', 'confirm', 'swing0', 'swing1', 'swing2', 'hitBlob', 'hitRaider', 'hitStone',
  'hitWarden', 'hitSmall', 'hitBig', 'shadeHit', 'jump', 'land', 'landHard'];
const core = new Map(early.map((name, i) => [name, i]));
const vigil = /^(tell|strike|shade|shadow|thunder|slam|sweep|last|fire|glint)|^(burn|crumble|door|rise|broken|dark|sea)$/;
const meadow = new Set(['swingCut', 'bushCut', 'kill', 'hurt', 'down', 'heal', 'heartDrop', 'heartTake', 'ward', 'seeker', 'stone', 'crash', 'mirror', 'fedEye', 'fed',
  'solved', 'gate', 'grind', 'chest', 'card', 'gust', 'waveClear', 'wake', 'tired', 'light', 'start']);
// The meadow's birds and fish: two small recordings, fetched right after the enemies' warnings (a fight
// resumed at the court needs those first), before the other meadow sounds, so the first flock is heard.
const wild = new Set(['birds', 'splash']);

/** Which sound to render next: the lowest rank first. */
export function rank(name, { surface = 'Grass', area = 'meadow', wanted } = {}) {
  if (name === AMBIENCE_NOISE) return -1;
  if (core.has(name)) return core.get(name);
  if (name.startsWith(`step${surface}`)) return early.length;
  if (layers.includes(name)) return early.length + .5;   // a recorded layer, heard as soon as it is ready
  if (name === 'dash') return early.length + 1;
  if (SCENES[wanted]?.parts[name]) return 100;
  // A newer place's own sounds (the Keeper's blows in `vigil`) follow the hero's.
  if (area === 'vigil' && placesOf(name).includes(area)) return early.length + 2;
  if (area === 'vigil') return vigil.test(name) ? 200 : 300;
  if (/^(tell|strike)/.test(name)) return 199;
  if (wild.has(name)) return 199.5;
  if (meadow.has(name)) return 200;
  return 300;
}

function idle(callback, minimum = 4, timeout = 1000) {
  if (globalThis.requestIdleCallback) {
    const since = performance.now();
    const wait = deadline => {
      const elapsed = performance.now() - since;
      if (deadline.timeRemaining() >= minimum || deadline.didTimeout && elapsed >= timeout) callback(deadline);
      else globalThis.requestIdleCallback(wait, { timeout: Math.max(1, Math.ceil(timeout - elapsed)) });
    };
    globalThis.requestIdleCallback(wait, { timeout });
  } else globalThis.requestAnimationFrame(() => setTimeout(callback, 0));
}
const nextIdle = () => new Promise(resolve => idle(resolve, 1.5, 250));

async function noise(pace, measure) {
  const Offline = globalThis.OfflineAudioContext || globalThis.webkitOfflineAudioContext;
  const length = NOISE_RATE * NOISE_SECONDS;
  const buffer = new Offline(1, 1, NOISE_RATE).createBuffer(1, length, NOISE_RATE);
  const random = randomFrom(0x1d592ceb), data = buffer.getChannelData(0);
  function* fill() {
    for (let i = 0; i < length; i += 8192) {
      random.fill(data.subarray(i, i + 8192));
      yield;
    }
  }
  await runSteps(fill(), pace, measure);
  return buffer;
}

// Every file the game may play now is asked for at once: one after another, a phone waited on each in turn and
// heard its sounds many seconds late. The queue still decodes them in its order. A place's files are asked for
// when the game enters it (places.js).
const fetched = new Map();
function fetchFile(file) {
  if (!fetched.has(file)) {
    const bytes = fetch(`./sound/${file}`).then(response => {
      if (!response.ok) throw new Error(`Sound file ${file} is unavailable`);
      return response.arrayBuffer();
    });
    bytes.catch(() => {});
    fetched.set(file, bytes);
  }
  return fetched.get(file);
}

async function load(engine, file) {
  const bytes = fetchFile(file);
  fetched.delete(file);                                    // decoding takes the bytes: a second load fetches again
  return engine.decode(await bytes);
}

async function renderJob(engine, name, recipe, pace, measure) {
  if (FILES[name]) {
    try { return await load(engine, FILES[name]); }
    catch (error) {
      if (!recipe || engine.stopped) throw error;
      if (engine.open) console.warn(`${error.message}; the ${name} recipe plays instead`);
    }
  }
  if (typeof recipe !== 'string') return render(recipe, recipe.draw, pace, measure);
  return load(engine, recipe);
}

/** `every`: make every sound of every place (listen.js); the game makes those of the place it is in. */
export function createQueue(engine, onReady, { every = false } = {}) {
  const all = new Map([[AMBIENCE_NOISE, null], ...Object.entries(RECIPES), ...Object.entries(PARTS)]);
  for (const name of Object.keys(FILES)) if (!all.has(name)) all.set(name, null);
  // place: the level whose sounds may live now, undefined until the game names one; making: the sound being made now.
  let running = false, wanted, surface = 'Grass', area = 'meadow', longest = 0, waiters = [], place, making;
  // parts: on a level kept by part, the parts the hero is in or near (where.js); null keeps every part.
  // leaving: sounds no longer allowed that still ring: they leave memory once they have ended.
  let parts = null;
  const leaving = new Set();
  const allowed = name => every || belongs(name, place, parts);
  const jobs = new Map();
  function want(name) {
    if (jobs.has(name) || name === making || engine.ready(name)) return;
    jobs.set(name, all.get(name));
    if (FILES[name]) fetchFile(FILES[name]);
  }
  for (const name of all.keys()) if (allowed(name)) want(name);
  function nextJob() {
    let name, best = Infinity;
    const where = { surface, area, wanted };
    for (const next of jobs.keys()) {
      const score = rank(next, where);
      if (score < best) { name = next; best = score; }
    }
    return name;
  }
  async function work(pace, name = nextJob(), preparation = null) {
    const recipe = jobs.get(name);
    jobs.delete(name);
    making = name;
    let slice = 0, buffer;
    const measure = elapsed => { slice = Math.max(slice, elapsed); };
    try {
      const job = name === AMBIENCE_NOISE ? noise(pace, measure) : renderJob(preparation ?? engine, name, recipe, pace, measure);
      // Only this continuation owns making/jobs. A late fetch or decode
      // cannot publish a buffer or remove the next request for that take.
      buffer = await (preparation ? Promise.race([job, preparation.end]) : job);
    } finally {
      longest = Math.max(longest, slice);
      making = undefined;
    }
    // The game left this sound's place while it was being made: it never enters memory, and loads again on return.
    if (!allowed(name)) return;
    if (preparation?.stopped) { want(name); return; }
    engine.keep(name, buffer);
    onReady?.(name);
  }
  // What may live has changed: the new sounds are asked for, the others leave memory. Between parts of one place a
  // sound still ringing leaves once it has ended (`gently`); a new place cuts the last one's at once (its water is quiet).
  function refresh(gently = false) {
    for (const name of all.keys()) {
      if (allowed(name)) {
        leaving.delete(name);
        want(name);
      } else {
        jobs.delete(name);
        if (FILES[name]) fetched.delete(FILES[name]);
        if (gently && engine.ringing?.(name)) leaving.add(name);
        else engine.forget(name);
      }
    }
    start();
  }
  // The game is in another place: the last one's sounds leave memory before this one's load.
  function enter(level) {
    if (every || level === place) return;
    place = level;
    leaving.clear();
    refresh();
  }
  /** The parts the hero is in or near now (where.js), or null: their sounds load, the others' leave. */
  function reach(next) {
    if (every) return;
    const same = next === parts || next && parts && next.size === parts.size && [...next].every(part => parts.has(part));
    if (!same) {
      parts = next ? new Set(next) : null;
      refresh(true);
      return;
    }
    for (const name of leaving) {
      if (allowed(name)) leaving.delete(name);
      else if (!engine.ringing?.(name)) { engine.forget(name); leaving.delete(name); }
    }
  }
  async function idleWork(deadline) {
    const pace = async () => { deadline = await nextIdle(); };
    pace.remaining = () => deadline?.didTimeout ? Infinity : deadline?.timeRemaining() ?? Infinity;
    try { await work(pace); }
    catch (error) { console.error(error); }
    finally {
      running = false;
      start();
    }
  }
  function start() {
    if (engine.open || place !== 'isle') cancelPreparation?.();
    if (!running && !jobs.size) releaseNoise();
    if (!running && (!engine.open || !jobs.size)) settle();
    if (running || !engine.open || !jobs.size) return;
    running = true;
    idle(idleWork);
  }
  let cancelPreparation;
  // One deadline for the entire saved opening. Neither loading the view
  // nor entering play waits for the network or an offline decoder.
  async function prepareSummit(speakers) {
    const Offline = globalThis.OfflineAudioContext || globalThis.webkitOfflineAudioContext;
    if (running || engine.open || place !== 'isle' || !Offline || !(globalThis.AudioContext || globalThis.webkitAudioContext)) return;
    let decoder, finish;
    const preparation = {
      stopped: false,
      end: new Promise(resolve => { finish = resolve; }),
      async decode(data) {
        if (this.stopped) return null;
        decoder ??= new Offline(1, 1, 48000);
        const buffer = await decoder.decodeAudioData(data);
        // Before a press the output context cannot mix a replacement
        // recording down to mono. Use the speaker's recipe in that case.
        if (buffer.numberOfChannels !== 1) throw new Error('Expected a mono voice');
        return buffer;
      }
    };
    cancelPreparation = () => { preparation.stopped = true; finish(); };
    const timer = setTimeout(cancelPreparation, 2000);
    running = true;
    try {
      for (const name of ['confirm', 'start', ...speakers.flatMap(voiceTakes)]) {
        if (preparation.stopped) break;
        if (!jobs.has(name) || !allowed(name)) continue;
        try { await work(null, name, preparation); }
        catch {
          // Even offline rendering may require a gesture. Leave this
          // request to the normal worker, without replaying any cue.
          if (allowed(name)) want(name);
          break;
        }
      }
    } finally {
      clearTimeout(timer);
      cancelPreparation = null;
      running = false;
      start();
    }
  }
  // Continue can start the hand on the first tick, before the first idle callback. Let the same worker
  // draw its short effects while the saved scene loads. No output device or file decoder is opened here.
  async function prepareHunt(near) {
    if (running || engine.open || place !== 'isle' || !(globalThis.AudioContext || globalThis.webkitAudioContext) ||
        !(globalThis.OfflineAudioContext || globalThis.webkitOfflineAudioContext)) return;
    running = true;
    try {
      for (const name of ['huntRise', 'huntRoar', 'guardianShift', 'toyCatch', 'confirm', 'start', 'slam', 'aftershock', 'page', 'slap']) {
        if (place !== 'isle' || !allowed('huntRise')) break;
        if (!jobs.has(name) || FILES[name] || !RECIPES[name]?.draw || !belongs(name, place, near)) continue;
        try { await work(null, name); }
        catch {
          // Some browsers refuse an offline context before a gesture. Try again in the usual queue after it.
          if (allowed(name)) want(name);
          break;
        }
      }
    } finally {
      running = false;
      start();
    }
  }
  async function drain() {
    if (running || !engine.open) return;
    running = true;
    try {
      while (jobs.size) await work();
    } finally { running = false; if (!jobs.size) releaseNoise(); }
  }
  function prioritize(name, level) {
    wanted = name;
    if (level) {
      area = level;
      enter(level);
    }
    else if (name === 'meadow' || name === 'shore') area = 'meadow';
    else if (name && name !== 'silence') area = 'vigil';
  }
  function terrain(ground) {
    if (ground) surface = ground;
  }
  // Nothing left to render, or nothing will render before a press: whoever waits may go on.
  function settle() {
    for (const resolve of waiters.splice(0)) resolve();
  }
  function settled() {
    return new Promise(resolve => {
      waiters.push(resolve);
      start();
    });
  }
  return { start, drain, prepareHunt, prepareSummit, prioritize, terrain, settled, reach, allowed, done: () => !jobs.size && !running, slowest: () => longest,
    place: () => place, parts: () => parts, pending: () => [...jobs.keys()] };
}
