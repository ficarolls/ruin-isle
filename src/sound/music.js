import { MUSIC } from './files.js';

// Recorded music: each scene plays one loop from public/music/ (tools/music.py makes them from the Suno songs).
// A scene with a loop leaves its parts in score.js silent; one without, or whose loop fails to load, keeps them.
export const SCENE_TRACKS = { shore: 'theme', meadow: 'meadow', storm: 'climb', fight: 'climb', shadow: 'shadow', memory: 'theme',
  coast: 'theme', ebb: 'climb', reef: 'climb', whiteLine: 'climb',
  tideWall: 'shadow', tideCross: 'climb', tideMouth: 'shadow', tideLift: 'theme' };
// One loop through the ebb. A change in level alone fades the existing
// output, keeping the pieces already playing and the next one queued.
const SHARE = { coast: .34, ebb: .30, reef: .55, whiteLine: .88, tideWall: .7 };
// The meadow is a separate place, reached long after the prologue's first picture.
export const primeTracks = (names, place) => names.filter(name => place !== 'vigil' || name !== SCENE_TRACKS.meadow);
// Every loop is -16 LUFS. These put each scene where it was with the parts, near -20 LUFS (tools/listen.py).
// The vigil's climb and shadow loops stand 2.6 dB higher since its rain went: the scenes keep their loudness.
export const TRACK_GAIN = { theme: .63, meadow: .5, climb: .73, shadow: .72 };
const IN = 1.5, OUT = 2.5, CUT = .15;
// A loop plays as 8 s pieces end to end. The next piece is decoded and placed once less than this is left, so
// about two pieces of a playing track are decoded at a time: 6 MiB, where a whole loop would take 35 MiB.
const AHEAD = 9;

export function trackOf(scene, failed) {
  const name = SCENE_TRACKS[scene];
  return name && MUSIC[name]?.length && !failed?.has(name) ? name : null;
}

/** The game's way to get a piece: fetched once, kept compressed, decoded each time it is due. */
export function fetchPieces(engine) {
  const bytes = new Map();
  const load = file => {
    if (!bytes.has(file)) {
      const loading = fetch(`./music/${file}`).then(response => {
        if (!response.ok) throw new Error(`Music ${file} is unavailable`);
        return response.arrayBuffer();
      });
      bytes.set(file, loading);
      loading.catch(() => bytes.delete(file));
    }
    return bytes.get(file);
  };
  // decodeAudioData takes the bytes it is given, so each decode gets a copy.
  const piece = (name, index) => load(MUSIC[name][index]).then(data => engine.decode(data.slice(0)));
  piece.prefetch = name => { load(MUSIC[name][0]).catch(() => {}); };
  return piece;
}

/**
 * `piece(name, index)`: a decoded piece, or a promise of one; offline (tools/listen.py) they come decoded.
 * `onFail(name)`: a loop that will not load or decode.
 */
export function createMusic(engine, { piece = fetchPieces(engine), onFail } = {}) {
  const tracks = new Map(), failed = new Set();
  let wanted = null, level = 0;
  const primed = new Set();

  function open(name) {
    if (tracks.has(name)) return tracks.get(name);
    if (!engine.open || failed.has(name) || !MUSIC[name]?.length) return null;
    const out = engine.track();
    if (!out) return null;
    const track = { name, out, count: MUSIC[name].length, index: 0, on: false, run: 0, queue: [], end: 0,
      loading: false, first: null, stop: 0 };
    tracks.set(name, track);
    return track;
  }
  function fail(name) {
    if (failed.has(name)) return;
    failed.add(name);
    const track = tracks.get(name);
    if (track) halt(track);
    tracks.delete(name);
    onFail?.(name);
  }
  // Keeps the next piece placed right after the last one. `run` tells a decode that finishes after a stop to drop it.
  function pump(track, run) {
    if (!track.on || run !== track.run || track.loading) return;
    const time = engine.now();
    while (track.queue.length && track.queue[0].end <= time) track.queue.shift();
    if (track.end > time + AHEAD) return;
    const last = track.queue.at(-1);
    const index = last ? (last.index + 1) % track.count : track.index;
    const place = buffer => {
      if (!track.on || run !== track.run) return;
      const now = engine.now();
      // A piece decoded too late (a slow device, a hidden tab) starts a moment later instead of never.
      const at = track.queue.length && track.end > now + .02 ? track.end : now + .05;
      const source = track.out.play(buffer, at);
      track.queue.push({ index, at, end: at + buffer.duration, source });
      track.end = at + buffer.duration;
      source.onended = () => pump(track, run);
      if (track.first) {
        // The fade in starts with the music, not in the silence of the first decode.
        const [value, length] = track.first;
        track.first = null;
        const gain = track.out.gain;
        gain.cancelScheduledValues(0);
        gain.setValueAtTime(0, at);
        gain.linearRampToValueAtTime(value, at + length);
      }
      pump(track, run);
    };
    let got;
    try { got = piece(track.name, index); } catch { fail(track.name); return; }
    if (typeof got?.then !== 'function') {
      if (got) place(got); else fail(track.name);
      return;
    }
    track.loading = true;
    // A stopped loop may already be waiting for its replacement decode.
    got.then(buffer => {
      if (run !== track.run) return;
      track.loading = false;
      place(buffer);
    }, () => {
      if (run !== track.run) return;
      track.loading = false;
      fail(track.name);
    });
  }
  function halt(track) {
    clearTimeout(track.stop);
    track.stop = 0;
    const time = engine.now();
    // It starts again from the piece it was playing.
    const playing = track.queue.find(item => item.at <= time && time < item.end);
    if (playing) track.index = playing.index;
    for (const item of track.queue) {
      item.source.onended = null;
      try { item.source.stop(); } catch { /* already stopped */ }
    }
    track.queue = [];
    track.end = 0;
    track.on = false;
    track.first = null;
    track.loading = false;
    track.run++;
  }
  function fade(track, value, length) {
    const at = engine.now(), gain = track.out.gain;
    if (value) {
      clearTimeout(track.stop);
      track.stop = 0;
      if (!track.on) {
        track.on = true;
        track.first = [value, length];
        pump(track, track.run);
        return;
      }
      if (track.first) { track.first = [value, length]; return; }
    } else {
      if (!track.on) return;
      if (track.first) { halt(track); return; }
      clearTimeout(track.stop);
      track.stop = setTimeout(() => halt(track), length * 1000 + 60);
    }
    gain.cancelScheduledValues(at);
    gain.setValueAtTime(gain.value, at);
    gain.linearRampToValueAtTime(value, at + length);
  }

  /** The loop for `scene`; `now` cuts instead of crossfading. */
  function scene(name, now = false) {
    const track = trackOf(name, failed);
    const value = track ? TRACK_GAIN[track] * (SHARE[name] ?? 1) : 0;
    if (track === wanted && value === level && !now) return;
    const moved = track !== wanted;
    wanted = track;
    level = value;
    if (track) open(track);
    for (const [key, item] of tracks) {
      const on = key === track;
      fade(item, on ? value : 0, now || name === 'silence' ? CUT : on ? (moved ? IN : .6) : OUT);
    }
  }
  /** The first piece of each upcoming loop, fetched before its scene. */
  function prime(place) {
    if (!piece.prefetch) return;
    for (const name of primeTracks(Object.keys(MUSIC), place)) if (!primed.has(name)) {
      primed.add(name); piece.prefetch(name);
    }
  }
  return { scene, prime, has: name => !!trackOf(name, failed), get wanted() { return wanted; },
    state: () => Object.fromEntries([...tracks].map(([name, t]) => [name,
      { gain: +t.out.gain.value.toFixed(3), playing: t.on, piece: t.queue[0]?.index ?? t.index }])) };
}
