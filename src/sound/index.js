import { createEngine } from './engine.js';
import { RECIPES, SOUNDS, place } from './effects.js';
import { FILES, STEP } from './files.js';
import { createQueue } from './queue.js';
import { SCENES, createScore, sceneOf } from './score.js';
import { meadowGroup } from './layers.js';
import { givingControl } from './giving.js';
import { randomFrom } from './synth.js';

const surfaceName = { grass: 'Grass', stone: 'Stone', sand: 'Sand' };
// Every take of each surface: the two recipes and any recorded files beside them.
const takes = [...new Set([...Object.keys(RECIPES), ...Object.keys(FILES)])].filter(name => STEP.test(name)).sort();
const surfaces = Object.fromEntries(Object.entries(surfaceName).map(([key, name]) =>
  [key, takes.filter(take => take.startsWith(`step${name}`))]));
// A recorded step rings on; the next one may start over its tail.
const STEP_GAP = .18;
const immediate = { now: true };

export function createSound({ music = .8, effects = .8 } = {}) {
  const engine = createEngine();
  const giving = givingControl(meadowGroup(engine), sceneOf);
  const score = createScore(engine), queue = createQueue(engine, score.ready);
  const options = { bus: 'world', gain: 1, pan: 0, rate: 1, at: 0, priority: 1 };
  const placed = {}, flash = { variant: 0 }, flashes = new Set();
  const random = randomFrom(0x4d9c3117);
  // A sound marked `hold` that is still ringing is not started again: the stairs crumble 4 times a second.
  const holdUntil = {};
  let total = 0, lastStep = -1, stepUntil = -Infinity, lastHit = -Infinity, far = 1, surface, level;
  // The longest single call, and the longest once every buffer is ready (what play costs).
  let slowestCall = 0, slowestPlay = 0;
  // Cues asked for and not there: `missing` where the hero's parts may not hold them (a list lacks the cue: a gap to
  // fix); `late` where they may, but the sound is still on its way (play goes on without it).
  const gaps = { missing: 0, late: 0, last: null };
  function check(name) {
    if (typeof name !== 'string' || engine.ready(name)) return;
    if (queue.allowed(name)) gaps.late++;
    else { gaps.missing++; gaps.last = name; }
  }
  function took(ms) {
    slowestCall = Math.max(slowestCall, ms);
    if (queue.done()) slowestPlay = Math.max(slowestPlay, ms);
  }
  engine.volume({ music, effects });

  function unlock(trusted = false) {
    const built = engine.open;
    engine.unlock(trusted);
    if (!built && engine.open) {
      score.apply(true);
      giving.unlock();
    }
    if (trusted) score.music?.prime(level ?? 'vigil');
    queue.start();
  }
  /**
   * Whether the browser lets sound play before any press (a first launch may then begin by itself). Where the browser
   * says its policy, that answers; else the context is made now and its state tells: a locked one waits, suspended, for
   * the press that resumes it.
   */
  async function probe() {
    try {
      const policy = globalThis.navigator?.getAutoplayPolicy?.('audiocontext');
      if (policy && policy !== 'allowed') return false;
    } catch { /* No policy to read: the context answers. */ }
    engine.unlock(true);
    // A locked browser may hold the resume unanswered until a press: a moment is enough to tell.
    await Promise.race([engine.settling(), new Promise(done => setTimeout(done, 250))]);
    if (engine.state !== 'running') return false;
    unlock(true);
    return true;
  }
  function scene(name, opts) {
    // The four layers own their fades. At sunrise the usual meadow loop takes over.
    if (name === 'giving') name = null;
    else if (name === 'morning') name = 'meadow';
    if (opts?.level && level !== opts.level) {
      level = opts.level;
      flashes.clear();
      if (engine.open) score.music?.prime(level);
    }
    queue.prioritize(name, opts?.level);
    // A cut (skip, reset, retry) or the silence leaves no thunder on its way to play into it.
    if (engine.open && (opts?.now || name === 'silence')) engine.drop(false, true);
    score.scene(name, opts);
    // A scene's score parts are asked for as it begins: one not there counts as a cue would.
    if (engine.state === 'running') for (const part of Object.keys(SCENES[name]?.parts ?? {})) check(part);
  }
  function event(e, ear) {
    const since = performance.now();
    try { playEvent(e, ear); }
    finally { took(performance.now() - since); }
  }
  function playEvent(e, ear) {
    if (e.type === 'broken') scene('fallen', immediate);
    if (e.type === 'sea') engine.under(500);
    if (engine.state !== 'running') return;
    const sound = SOUNDS[e.type];
    if (!sound) return;
    const time = engine.now();
    if (e.type === 'hit') {
      if (time - lastHit < .03) return;
      lastHit = time;
    }
    place(e, ear, placed);
    options.bus = sound.bus;
    options.priority = sound.priority;
    options.rate = 1;
    options.pan = placed.pan;
    options.at = time;
    // `loud`: an event's own share of its loudness (the hunt's rumble swells as the hand opens).
    options.gain = placed.gain * (e.loud ?? 1);
    let names;
    if (e.type === 'flash') {
      if (score.wanted === 'silence') return;   // the fall and the sea keep their silence; the storm is far behind
      if (e.id != null) {
        if (flashes.has(e.id)) return;
        flashes.add(e.id);
      }
      const d = placed.distance;
      flash.variant = d < 60 ? 0 : far;
      if (d >= 60) far = far === 1 ? 2 : 1;
      options.at += Math.min(4, d / 343);
      options.gain = 1 / (1 + Math.max(0, d - 6) / 60);
      names = sound.choose(flash);
    } else names = sound.choose(e);
    if (typeof names === 'string') check(names);
    else if (names) for (let i = 0; i < names.length; i++) check(names[i]);
    if (sound.hold) {
      if (time < (holdUntil[e.type] ?? -Infinity)) return;
      const voice = engine.play(names, options);
      if (voice) holdUntil[e.type] = voice.end - sound.hold;
      return;
    }
    if (typeof names === 'string') engine.play(names, options);
    else if (names) for (let i = 0; i < names.length; i++) engine.play(names[i], options);
  }
  function air(state) {
    const since = performance.now();
    try { playAir(state); }
    finally { took(performance.now() - since); }
  }
  function playAir({ moving, ground, surface: groundType, time }) {
    if (surface !== groundType) {
      surface = groundType;
      queue.terrain(surfaceName[surface]);
    }
    if (engine.state !== 'running') return;
    score.air(time);
    if (!ground) { total = 0; return; }
    total += moving;
    if (total < 1.9) return;
    total %= 1.9;
    options.at = engine.now();
    if (options.at < stepUntil) return;
    options.bus = 'world';
    options.gain = 1;
    options.pan = 0;
    options.rate = .96 + random() * .08;
    options.priority = 1;
    // A random take, never the one just heard: two in a row sound like a loop.
    const names = surfaces[surface] ?? surfaces.stone;
    let take = Math.floor(random() * names.length);
    if (names.length > 1 && take === lastStep) take = (take + 1) % names.length;
    lastStep = take;
    const voice = engine.play(names[take], options);
    if (voice) stepUntil = Math.min(voice.end, options.at + STEP_GAP);
  }
  // The spoken lines (public/voice/NAME.ogg): fetched and decoded on asking, first ones first (load()), then kept.
  const voices = new Map(), loading = new Map();
  function loadVoice(name) {
    if (voices.has(name) || loading.has(name) || !engine.open) return loading.get(name);
    const job = fetch(`./voice/${name}.ogg`).then(r => r.ok ? r.arrayBuffer() : Promise.reject(new Error(r.status)))
      // A line no longer wanted when its decode ends (its place was left meanwhile) does not come back into memory.
      .then(data => engine.decode(data)).then(buffer => { loading.delete(name); if (wanted.has(name)) voices.set(name, buffer); return buffer; })
      .catch(() => { loading.delete(name); voices.set(name, null); return null; });
    loading.set(name, job);
    return job;
  }
  /** Loads these lines' voices in order, one after another (so the first are ready first). */
  async function loadVoices(names, round = rounds) { for (const name of names) { if (round !== rounds) return; await loadVoice(name); } }
  // The spoken lines live with their place: what is not wanted any more leaves memory, but never while it still sounds.
  const sounding = new Map();
  let wanted = new Set(), rounds = 0;
  function release(name) {
    if (wanted.has(name)) return;
    const left = (sounding.get(name) ?? 0) - performance.now();
    if (left > 0) { setTimeout(() => release(name), left + 50); return; }
    sounding.delete(name);
    voices.delete(name);
  }
  /** Keeps exactly these voices: loads the missing ones in order, lets the others go once they have ended. */
  function keepVoices(names) {
    wanted = new Set(names);
    rounds++;                                            // an older list still loading stops at its next line
    for (const name of [...voices.keys()]) release(name);
    return loadVoices(names, rounds);
  }
  /** Decoded bytes of the voices in memory (all channels, 4 bytes a sample). */
  const voiceBytes = () => [...voices.values()].reduce((sum, b) => sum + (b ? b.length * b.numberOfChannels * 4 : 0), 0);
  /**
   * Says a line's voice if it is loaded: `at` ({ x, z }) places a cry in a fight; `echo` sends it into a long echo.
   * True when it plays: the caption then lasts as long as the voice.
   */
  // A test's record of the voices (only when it sets window.__voiceLog): each line asked, played or not, and each cut.
  const logged = (type, name, extra) => globalThis.__voiceLog?.push({ type, name, at: performance.now(), ...extra });
  let saying = null;
  const cut = why => { if (saying && engine.speaking) logged('cut', saying, { why }); };
  function say(name, { at = null, ear = null, echo = 0 } = {}) {
    const buffer = voices.get(name);
    if (!buffer) { logged('silent', name, { loading: loading.has(name), wanted: wanted.has(name) }); if (wanted.has(name)) loadVoice(name); return 0; }
    cut('next line');
    if (at && ear) place(at, ear, placed);
    if (!engine.speak(buffer, { pan: at && ear ? placed.pan : 0, echo })) { logged('refused', name); return 0; }
    saying = name;
    logged('voice', name, { seconds: buffer.duration });
    sounding.set(name, performance.now() + buffer.duration * 1000 * (echo ? 2 : 1));
    return buffer.duration;
  }
  function reset() {
    giving.reset();
    engine.drop();
    engine.hush();
    engine.under(20000);
    total = 0;
    stepUntil = lastHit = -Infinity;
    for (const type in holdUntil) delete holdUntil[type];
    flashes.clear();
  }
  function hidden(on) {
    engine.hidden(on);
    if (!on) score.apply(true);
  }
  /** Where the hero is: the parts of the isle he is in or near (where.js), or null. Their sounds load, the others go. */
  function where(parts) { queue.reach(parts); }
  return { selectScene: giving.select, showMorning: giving.showMorning,
    unlock, probe, prepareHunt: queue.prepareHunt, prepareSummit: queue.prepareSummit, scene, event, air, hidden, reset, say, where, gaps: () => ({ ...gaps }), loadVoices, keepVoices, voiceBytes, hush: () => { cut('hush'); engine.hush(); }, voiced: name => !!voices.get(name),
    get speaking() { return engine.speaking; },
    get state() { return engine.state; },
    music: () => score.music?.state() ?? {}, slowestCall: () => slowestCall, slowestPlay: () => slowestPlay, heard: engine.heard,
    volume: engine.volume, paused: engine.paused, meter: engine.meter, memory: engine.memory, slowest: queue.slowest, settled: queue.settled };
}
