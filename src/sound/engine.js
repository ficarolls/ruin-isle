import { db } from './synth.js';
import { PARTS } from './score.js';

// Every sound stays decoded, as 32-bit samples, while its place is loaded (places.js). Recorded files decode at the device rate (48 kHz), twice a recipe's.
// Recorded rain, wind and sea loops take most of it: about 3.5 MiB each.
export const PCM_LIMIT = 24 * 1024 * 1024;
export const NOISE_RATE = 24000;
export const NOISE_SECONDS = 3;
export const AMBIENCE_NOISE = 'ambienceNoise';
const VOICES = 24;
const buses = ['world', 'menu', 'music', 'ambience'];
export const layers = ['wind', 'rain', 'sea'];
// A recorded layer skips the filters that shape the noise. These gains put it where the noise was in every scene.
export const RECORDED = { wind: 1.23, rain: 1.11, sea: .62 };
const empty = Object.freeze({});
const clampVolume = value => Math.min(1, Math.max(0, value)) ** 2;

function stop(source, at) {
  try { source?.stop(at); } catch { /* Already finished. */ }
}
function ended() {
  const voice = this.voice;
  voice?.shots.delete(this);
  // A voice that has played out lets its buffer go, so a sound unloaded with its place leaves memory for real.
  if (voice?.source === this) voice.source = null;
  this.disconnect();
}
function set(param, value, at) {
  if (Number.isFinite(value) && Number.isFinite(at)) param.setValueAtTime(value, at);
}
function ramp(param, value, at) {
  if (Number.isFinite(value) && Number.isFinite(at)) param.linearRampToValueAtTime(value, at);
}
function target(param, value, at, ease) {
  if (Number.isFinite(value) && Number.isFinite(at) && Number.isFinite(ease)) param.setTargetAtTime(value, at, ease);
}
function fade(param, value, at, length) {
  if (!Number.isFinite(at)) return;
  if (param.cancelAndHoldAtTime) param.cancelAndHoldAtTime(at);
  else {
    const held = param.value;
    param.cancelScheduledValues(at);
    set(param, held, at);
  }
  ramp(param, value, at + length);
}

/** `limit`: the PCM budget; tools that hold every place at once (listen.js) raise it. */
export function createEngine(makeContext, { limit = PCM_LIMIT } = {}) {
  const buffers = new Map(), voices = [], ambience = {}, swells = {};
  const partVoices = new Map(Object.keys(PARTS).map(name => [name, new Array(VOICES).fill(null)]));
  let context, graph, offline, state = 'waiting', bytes = 0, analyser, samples;
  let music = .64, effects = .64, isPaused = false, isHidden = false, timer, resuming;
  const now = () => context?.currentTime ?? 0;

  function build() {
    const gain = (to, value = 1) => {
      const node = context.createGain();
      if (Number.isFinite(value)) node.gain.value = value;
      if (to) node.connect(to);
      return node;
    };
    const filter = (type, hz, to, q = .707) => {
      const node = context.createBiquadFilter();
      node.type = type;
      if (Number.isFinite(hz)) node.frequency.value = hz;
      if (Number.isFinite(q)) node.Q.value = q;
      if (to) node.connect(to);
      return node;
    };
    const limiter = context.createDynamicsCompressor();
    limiter.threshold.value = -6;
    limiter.knee.value = 0;
    limiter.ratio.value = 20;
    limiter.attack.value = .002;
    limiter.release.value = .12;
    limiter.connect(context.destination);
    const under = filter('lowpass', 20000, limiter, 0);
    const master = gain(under, isHidden ? 0 : 1);
    // Speech: one voice at a time, at the Sound volume; music and the world dip under it (duck).
    const duckWorld = gain(master, 1), duckMusic = gain(master, 1), speech = gain(master, effects);
    // A long, dark echo for a voice from far inside the temple's door.
    const echoIn = gain(), echoDelay = context.createDelay(1), echoBack = gain(echoDelay, .38), echoOut = filter('lowpass', 2400, speech);
    echoIn.connect(echoDelay); echoDelay.delayTime.value = .23; echoDelay.connect(echoBack); echoDelay.connect(echoOut);
    const effectsVolume = gain(duckWorld, effects), musicVolume = gain(duckMusic, music);
    const worldFade = gain(effectsVolume, isPaused ? 0 : 1), musicFade = gain(musicVolume, isPaused ? .35 : 1);
    const bus = { world: gain(worldFade), menu: gain(effectsVolume), music: gain(musicFade), ambience: gain(worldFade) };
    for (let i = 0; i < VOICES; i++) {
      const amp = gain(), pan = context.createStereoPanner();
      amp.connect(pan);
      const routes = {};
      const voice = { index: i, amp, gain: amp.gain, pan: pan.pan, routes, shots: new Set(), source: null, end: -Infinity,
        start: 0, priority: 0, kind: '', loop: false, name: '', from: 0, to: 0, rampAt: 0, rampEnd: 0,
        leadFrom: 0, leadAt: 0, leadEnd: 0 };
      voices.push(voice);
      if (i < layers.length) {
        const name = layers[i], level = gain(bus.ambience, 0);
        ambience[name] = level.gain;
        const swell = gain(level, name === 'wind' ? .08 : .84);
        swells[name] = swell.gain;
        const noisy = gain(swell, 1), recorded = gain(swell, 0);
        voice.noisy = noisy.gain;
        voice.recorded = recorded.gain;
        pan.connect(recorded);
        if (name === 'wind') {
          pan.connect(filter('lowpass', 420, noisy));
          pan.connect(filter('bandpass', 2300, gain(noisy, .10), .5));
        } else if (name === 'rain') {
          pan.connect(filter('highpass', 3000, gain(noisy, .12)));
          pan.connect(filter('bandpass', 7000, gain(noisy, .09), .7));
        } else pan.connect(filter('lowpass', 300, gain(noisy, .45)));
      } else {
        // Pre-wire every bus so a shot adds just its buffer source.
        for (const kind of buses) {
          const route = gain(bus[kind], 0);
          pan.connect(route);
          routes[kind] = route.gain;
        }
      }
    }
    return { master, under, limiter, effectsVolume, musicVolume, worldFade, musicFade, bus, duckWorld, duckMusic, speech, echoIn };
  }

  function updateState() {
    if (offline || context.state === 'running') state = 'running';
    else state = isHidden && context.state === 'suspended' ? 'suspended' : 'interrupted';
  }
  function resume(trusted = false) {
    if (offline || isHidden || (resuming ? !trusted : context.state === 'running')) return;
    try {
      const attempt = context.resume().then(updateState, updateState).finally(() => {
        if (resuming === attempt) resuming = null;
      });
      resuming = attempt;
    } catch { state = 'interrupted'; }
  }
  function unlock(trusted = false) {
    if (!graph) {
      if (!trusted || state === 'none') return;
      const Audio = globalThis.AudioContext || globalThis.webkitAudioContext;
      if (!makeContext && !Audio) { state = 'none'; return; }
      // Safari and every iOS browser put page audio under the ring switch unless it says it plays on its own, as a game does.
      if (!makeContext && globalThis.navigator?.audioSession) {
        try { navigator.audioSession.type = 'playback'; } catch { /* An older session API: the switch decides. */ }
      }
      try {
        // At 48 kHz, the rate of the music, its pieces join to the sample; the browser fits the output to the device.
        if (makeContext) context = makeContext();
        else {
          try { context = new Audio({ latencyHint: 'interactive', sampleRate: 48000 }); }
          catch { context = new Audio({ latencyHint: 'interactive' }); }
        }
        offline = typeof context.startRendering === 'function';
        graph = build();
        context.onstatechange = updateState;
        updateState();
      } catch {
        state = 'interrupted';
        try { context?.close?.()?.catch(() => {}); } catch { /* Audio is unavailable. */ }
        voices.length = 0;
        bytes = 0;
        context = undefined;
        return;
      }
    }
    resume(trusted);
  }

  function start(voice, buffer, name, kind, gain, pan, rate, at, priority, loop, offset) {
    const source = context.createBufferSource();
    source.buffer = buffer;
    source.loop = loop;
    set(source.playbackRate, rate, at);
    for (const old of voice.shots) {
      if (old.end > at) {
        stop(old, at);
        old.end = at;
      }
    }
    for (const bus of buses) {
      const route = voice.routes[bus];
      if (!route) continue;
      route.cancelScheduledValues(at);
      set(route, Number(bus === kind), at);
    }
    // A loop already set to end by this cue's start can finish its fade.
    if (!voice.loop || voice.end <= now()) voice.gain.cancelScheduledValues(at);
    set(voice.gain, gain, at);
    voice.pan.cancelScheduledValues(at);
    set(voice.pan, pan, at);
    source.onended = ended;
    source.connect(voice.amp);
    source.start(at, offset);
    if (voice.loop && voice.kind === 'music' && partVoices.has(voice.name)) partVoices.get(voice.name)[voice.index] = null;
    voice.source = source;
    voice.start = at;
    voice.end = loop ? Infinity : at + (buffer.duration - offset) / rate;
    if (!loop) {
      source.voice = voice;
      source.startAt = at;
      source.end = voice.end;
      source.kind = kind;
      source.priority = priority;
      voice.shots.add(source);
    }
    voice.kind = kind;
    voice.priority = priority;
    voice.loop = loop;
    voice.name = name;
    if (loop && kind === 'music' && partVoices.has(name)) partVoices.get(name)[voice.index] = voice;
    return voice;
  }

  // How often each sound was started: agents cannot listen, so tests count instead.
  const heard = {};
  function play(name, { bus = 'world', gain = 1, pan = 0, rate = 1, at = now(), priority = 1, loop = false, offset = 0 } = empty) {
    const buffer = buffers.get(name);
    if (!buffer || !graph || isHidden || !offline && state !== 'running' && bus !== 'music') return;
    const time = now();
    at = Math.max(at, time);
    if (!Number.isFinite(at) || !Number.isFinite(rate) || rate <= 0) return;
    let pick;
    for (let i = layers.length; i < voices.length; i++) {
      const voice = voices[i];
      if (voice.end > time && (voice.loop || voice.start > time)) continue;
      if (voice.end <= (loop ? time : at)) { pick = voice; break; }
      if (voice.priority > priority) continue;
      let protectedShot = false;
      for (const shot of voice.shots) {
        if (shot.end > at && shot.priority > priority) { protectedShot = true; break; }
      }
      if (protectedShot) continue;
      if (!pick || voice.priority < pick.priority || voice.priority === pick.priority && voice.start < pick.start) pick = voice;
    }
    if (!pick) return;
    heard[name] = (heard[name] ?? 0) + 1;
    try { return start(pick, buffer, name, bus, gain, pan, rate, at, priority, loop, offset); }
    catch { /* A closed or interrupted device can drop a cue. */ }
  }

  function musicPart(name, value, at, length, origin) {
    const time = now(), buffer = buffers.get(name);
    if (!Number.isFinite(at) || !Number.isFinite(value) || !Number.isFinite(length)) return;
    at = Math.max(at, time);
    const instances = partVoices.get(name);
    if (!instances) return;
    if (!value) {
      for (const voice of instances) {
        if (voice && voice.end > time) fadePart(voice, value, at, length, time);
      }
      return;
    }
    let voice;
    for (const candidate of instances) {
      if (candidate?.end === Infinity) { voice = candidate; break; }
    }
    if (voice?.start > time && voice.start > at) {
      stop(voice.source, time);
      voice.end = time;
      voice = undefined;
    }
    if (!voice) {
      if (!buffer) return;
      const offset = Math.max(0, at - origin) % buffer.duration;
      voice = play(name, { bus: 'music', gain: 0, at, loop: true, offset });
      if (!voice) return;
      voice.rampAt = voice.rampEnd = voice.leadAt = voice.leadEnd = at;
      voice.from = voice.to = 0;
      voice.leadFrom = 0;
    }
    return fadePart(voice, value, at, length, time);
  }

  function fadePart(voice, value, at, length, time) {
    if (!value && voice.end <= at + length) return;
    if (value && voice.to === value && (voice.rampAt <= time || voice.rampAt === at)) return;
    if (!value && voice.start > time) {
      stop(voice.source, time);
      voice.end = time;
      return;
    }
    const gain = voice.gain;
    const from = rampValue(voice, time);
    const activeEnd = voice.rampAt <= time ? voice.rampEnd : voice.leadEnd;
    const leadEnd = Math.min(at, Math.max(time, activeEnd));
    const anchor = rampValue(voice, leadEnd);
    const fromAt = Math.min(voice.start > time ? voice.start : time, at);
    gain.cancelScheduledValues(fromAt);
    set(gain, from, fromAt);
    if (at > fromAt) {
      if (leadEnd > fromAt) ramp(gain, anchor, leadEnd);
      set(gain, anchor, at);
    }
    ramp(gain, value, at + length);
    if (!value) {
      voice.end = at + length;
      stop(voice.source, voice.end);
    }
    voice.from = anchor;
    voice.to = value;
    voice.leadFrom = from;
    voice.leadAt = time;
    voice.leadEnd = leadEnd;
    voice.rampAt = at;
    voice.rampEnd = at + length;
    return true;
  }

  function rampValue(voice, at) {
    if (at < voice.start) return 0;
    if (at >= voice.rampEnd) return voice.to;
    if (at <= voice.leadAt) return voice.leadFrom;
    if (at < voice.leadEnd) return voice.leadFrom + (voice.from - voice.leadFrom) * (at - voice.leadAt) / (voice.leadEnd - voice.leadAt);
    if (at <= voice.rampAt) return voice.from;
    return voice.from + (voice.to - voice.from) * (at - voice.rampAt) / (voice.rampEnd - voice.rampAt);
  }

  // all: every one-shot at once (a hidden tab); pendingOnly: only cues still waiting for their time (thunder on its way).
  function drop(all = false, pendingOnly = false) {
    const time = now();
    for (let i = layers.length; i < voices.length; i++) {
      const voice = voices[i];
      let last = time;
      for (const source of voice.shots) {
        if (source.end <= time) continue;
        const pending = source.startAt > time;
        if (all || pending || !pendingOnly && source.kind === 'world') {
          const end = all || pending ? time : Math.min(source.end, time + .06);
          if (!all && !pending) fade(voice.gain, 0, time, .06);
          stop(source, end);
          source.end = end;
        }
        last = Math.max(last, source.end);
      }
      if (!voice.loop) voice.end = last;
    }
  }
  // Speech: a line's voice. One at a time: a new one ends the last (60 ms). Music and the world dip 6 dB under it, .15 s
  // down and .5 s back up. `pan` places a cry in a fight; `echo` (0 to 1) sends it into the door's echo.
  let speaking = null;
  function duck(on, at) {
    for (const node of [graph.duckWorld, graph.duckMusic]) {
      node.gain.cancelScheduledValues(at);
      node.gain.setValueAtTime(node.gain.value, at);
      node.gain.linearRampToValueAtTime(on ? .5 : 1, at + (on ? .15 : .5));
    }
  }
  function speak(buffer, { pan = 0, echo = 0 } = empty) {
    if (!graph || !buffer || isHidden || isPaused || state !== 'running') return null;
    hush(.06);
    const at = now(), source = context.createBufferSource(), amp = context.createGain(), panner = context.createStereoPanner();
    source.buffer = buffer;
    panner.pan.value = Math.max(-.85, Math.min(.85, pan));
    source.connect(amp);
    amp.connect(panner);
    panner.connect(graph.speech);
    if (echo > 0) { const send = context.createGain(); send.gain.value = echo; panner.connect(send); send.connect(graph.echoIn); }
    source.start(at);
    const line = { source, amp, end: at + buffer.duration };
    speaking = line;
    duck(true, at);
    source.onended = () => { if (speaking === line) { speaking = null; duck(false, now()); } };
    return line;
  }
  /** Ends the voice that speaks, with a short fade (pause, mute, skip, the end of a place). */
  function hush(length = .06) {
    if (!speaking || !graph) return;
    const at = now(), { source, amp } = speaking;
    speaking = null;
    amp.gain.setValueAtTime(amp.gain.value, at);
    amp.gain.linearRampToValueAtTime(0, at + length);
    try { source.stop(at + length + .01); } catch { /* already ended */ }
    duck(false, at);
  }
  function paused(on) {
    isPaused = on;
    if (on) hush();
    if (!graph) return;
    target(graph.worldFade.gain, on ? 0 : 1, now(), .08);
    target(graph.musicFade.gain, on ? .35 : 1, now(), .08);
  }
  function hidden(on) {
    isHidden = on;
    clearTimeout(timer);
    if (!graph || offline) return;
    if (on) hush();
    if (!on) {
      drop(true);
      fade(graph.master.gain, 1, now(), .15);
      resume();
      return;
    }
    fade(graph.master.gain, 0, now(), .08);
    timer = setTimeout(async () => {
      try {
        await context.suspend();
        if (!isHidden) resume();
      } catch { /* The device may have closed while hidden. */ }
    }, 120);
  }
  function volume(v) {
    if (Number.isFinite(v.music)) music = clampVolume(v.music);
    if (Number.isFinite(v.effects)) effects = clampVolume(v.effects);
    if (!graph) return;
    target(graph.musicVolume.gain, music, now(), .03);
    target(graph.effectsVolume.gain, effects, now(), .03);
    target(graph.speech.gain, effects, now(), .03);            // speech follows the Sound volume
  }
  function air(name, gain, ease) {
    if (graph) target(ambience[name], gain, now(), ease);
  }
  function swell(name, gain, ease) {
    if (graph) target(swells[name], gain, now(), ease);
  }
  function under(hz) {
    if (graph) fade(graph.under.frequency, hz, now(), hz === 500 ? .8 : .15);
  }
  function meter() {
    if (!graph) return -Infinity;
    try {
      if (!analyser) {
        analyser = context.createAnalyser();
        analyser.fftSize = 2048;
        samples = new Float32Array(analyser.fftSize);
        graph.limiter.connect(analyser);
      }
      analyser.getFloatTimeDomainData(samples);
      let energy = 0;
      for (const sample of samples) energy += sample * sample;
      return db(Math.sqrt(energy / samples.length));
    } catch { return -Infinity; }
  }
  function keep(name, buffer) {
    const size = buffer.length * 4;
    if (buffers.has(name)) return;
    if (bytes + size > limit) throw new Error(`PCM budget exceeded by ${name}`);
    if (buffer.numberOfChannels > 1) {
      const mono = context.createBuffer(1, buffer.length, buffer.sampleRate);
      const data = mono.getChannelData(0);
      for (let ch = 0; ch < buffer.numberOfChannels; ch++) {
        const channel = buffer.getChannelData(ch);
        for (let i = 0; i < data.length; i++) data[i] += channel[i] / buffer.numberOfChannels;
      }
      buffer = mono;
    }
    buffers.set(name, buffer);
    bytes += size;
    const at = now();
    if (name === AMBIENCE_NOISE) {
      for (let i = 0; i < layers.length; i++) {
        if (!buffers.has(layers[i])) start(voices[i], buffer, layers[i], 'ambience', 1, 0, 1, at, 1, true, 0);
      }
    } else if (layers.includes(name)) {
      // A recording of the layer replaces its noise from now on.
      const voice = voices[layers.indexOf(name)];
      stop(voice.source, at);
      start(voice, buffer, name, 'ambience', 1, 0, 1, at, 1, true, 0);
      set(voice.noisy, 0, at);
      set(voice.recorded, RECORDED[name], at);
    }
  }

  // A sound of a place the game has left: what still rings of it stops, waiting cues too, and its samples leave the count.
  /** Whether a sound is still heard: one of its shots has not ended. A sound leaving memory waits for that. */
  function ringing(name) {
    const buffer = buffers.get(name);
    if (!buffer) return false;
    const time = now();
    for (let i = layers.length; i < voices.length; i++) for (const source of voices[i].shots) if (source.buffer === buffer && source.end > time) return true;
    return false;
  }
  function forget(name) {
    const buffer = buffers.get(name);
    if (!buffer) return false;
    const time = now();
    for (let i = layers.length; i < voices.length; i++) {
      const voice = voices[i];
      let last = time;
      for (const source of voice.shots) {
        if (source.end <= time) continue;
        if (source.buffer === buffer) {
          stop(source, time);
          source.end = time;
        }
        last = Math.max(last, source.end);
      }
      if (!voice.loop) voice.end = last;
    }
    buffers.delete(name);
    bytes -= buffer.length * 4;
    return true;
  }

  // A recorded music track: its own level into the music bus, silent at first, and its decoded pieces played end to
  // end at exact times (music.js). They stay out of the PCM budget: music.js keeps two pieces of each track.
  function track() {
    if (!graph) return null;
    const level = context.createGain();
    level.gain.value = 0;
    level.connect(graph.bus.music);
    return {
      gain: level.gain,
      play(buffer, at) {
        const source = context.createBufferSource();
        source.buffer = buffer;
        source.connect(level);
        source.start(at);
        return source;
      }
    };
  }

  return { unlock, play, musicPart, track, drop, paused, hidden, volume, air, swell, under, meter, keep, forget, ringing, now, speak, hush,
    get speaking() { return !!speaking; },
    get state() { return state; }, get open() { return !!graph; }, settling: () => resuming ?? Promise.resolve(), get quiet() { return isPaused || isHidden; },
    decode: data => context.decodeAudioData(data), memory: () => bytes, ready: name => buffers.has(name),
    buffer: name => buffers.get(name), heard: () => ({ ...heard }) };
}
