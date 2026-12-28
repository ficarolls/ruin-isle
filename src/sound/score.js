import { createMusic } from './music.js';
import { stage as tideStage } from '../levels/isle/shore/tide.js';
import { note } from './synth.js';

export const TEMPO = 72;
const BEAT = 60 / TEMPO;
export const BAR = 4 * BEAT;
const part = (bars, draw) => ({ seconds: bars * BAR, rate: 24000, loop: true, draw });
const melody = [
  [[62, 1], [65, .5], [67, .5], [69, 2]],
  [[67, 1], [65, .5], [64, .5], [62, 1], [60, 1]],
  [[62, 1], [65, .5], [69, .5], [72, 1.5], [71, .5]],
  [[69, 1], [67, .5], [64, .5], [62, 2]]
];
const chords = [[50, 53, 57], [48, 52, 55], [43, 47, 50], [50, 53, 57]].map(chord => chord.map(note));

export const PARTS = {
  drone: part(1, function* (ctx, s) {
    const low = s.filter('lowpass', 380, .65, ctx.destination);
    const depth = ctx.createGain();
    depth.gain.value = 80;
    depth.connect(low.frequency);
    s.oscillator('sine', 1 / BAR, 0, BAR + .51, depth);
    yield;
    const body = s.held(0, .132, BAR + .52, .02, .01, low);
    s.oscillator('sawtooth', note(38), 0, BAR + .52, body);
    s.oscillator('sawtooth', note(45), 0, BAR + .52, body);
    yield;
    const air = s.filter('bandpass', 710, .85, ctx.destination);
    s.noiseSource(0, BAR + .52, s.held(0, .065, BAR + .52, .02, .01, air));
  }),
  drum: part(2, function* (_, s) {
    s.drum(0, .33);
    yield;
    s.drum(2 * BEAT, .30);
    for (let i = 0; i < 4; i++) {
      yield;
      s.drum((3 + i / 4) * BEAT, .065 + i * .04);
    }
    yield;
    s.drum(BAR, .35);
    yield;
    s.drum(BAR + 1.5 * BEAT, .13);
    yield;
    s.drum(BAR + 2 * BEAT, .30);
    yield;
    s.drum(2 * BAR, .33);
  }),
  pulse: part(1, function* (ctx, s) {
    const low = s.filter('lowpass', 900, .75, ctx.destination);
    const notes = [50, 50, 53, 50, 52, 50, 48, 50, 50];
    for (let i = 0; i < notes.length; i++) {
      const t = i / 2 * BEAT, freq = note(notes[i]);
      s.tone('sawtooth', freq, freq, t, i % 2 ? .12 : .17, .09, .009, low);
      if (i % 2) {
        yield;
        s.hush(6000, 6000, 2, t, .12, .015, .002);
      }
      yield;
    }
  }),
  // The isle's bowed hush (isle-meadow's stuck dawn before the first fire and its memory in gold): the temple's hush kept
  // under the isle's name when the temple went.
  isleHush: part(1, function* (_, s) { yield* s.bow(note(57), 0, .23, BAR + .7); }),
  shadow: part(2, function* (ctx, s) {
    const end = 2 * BAR + .53, root = note(26), flat = note(27);
    const low = s.filter('lowpass', 510, .9, ctx.destination);
    const bass = s.held(0, .132, end, .03, .01, low);
    s.oscillator('sine', root, 0, end, bass);
    s.oscillator('sine', flat, 0, end, bass);
    s.oscillator('sawtooth', root * 2, 0, end, bass);
    for (let i = 0; i <= 2; i++) {
      yield;
      const at = i * BAR;
      s.hush(500, 480, 3.2, at, .17, BAR, BAR * .56);
      yield;
      s.hush(1500, 1350, 4, at, .12, BAR, BAR * .62);
      yield;
      s.drum(at, .32);
      yield;
      s.drum(at + .28, .22);
    }
  }),
  theme: part(4, function* (_, s) {
    for (let bar = 0; bar < chords.length; bar++) {
      const at = bar * BAR;
      yield* s.pad(chords[bar], at, .089, BAR + .20);
      let beat = 0;
      for (const [midi, length] of melody[bar]) {
        s.pluck(note(midi), at + beat * BEAT, beat ? .18 : .23, length * BEAT + .17);
        beat += length;
        yield;
      }
    }
    yield* s.pad(chords[0], 4 * BAR, .089, BAR + .20);
    s.pluck(note(62), 4 * BAR, .23, BEAT + .17);
  })
};

export const SCENES = {
  // The vigil's night has wind and thunder but no rain: nobody sees rain there, so nobody hears it.
  storm: { parts: { drone: 1, drum: .8 }, ambience: { wind: .6, sea: .25 } },
  fight: { parts: { drone: 1, drum: 1, pulse: .8 }, ambience: { wind: .6, sea: .25 } },
  shadow: { parts: { shadow: 1, drum: .6 }, ambience: { wind: .8, sea: .25 } },
  silence: { parts: {}, ambience: {} },
  // After the sword breaks: all sound falls into a held breath, and the wind.
  fallen: { parts: {}, ambience: { wind: .45 } },
  // Tavi wakes to the sea alone; the theme comes in as he stands.
  dawn: { parts: {}, ambience: { sea: .85, wind: .18 } },
  shore: { parts: { theme: 1 }, ambience: { sea: .7, wind: .25 } },
  meadow: { parts: {}, ambience: { wind: 1, sea: .15 } },
  // The isle (isle-meadow): the stuck dawn before the first fire, a bowed hush over sea and wind; a memory in gold
  // with the theme; after the fire the meadow's own loop; a guardian's fight the climb's.
  isleDawn: { parts: { isleHush: .7 }, ambience: { sea: .6, wind: .45 } },
  memory: { parts: { isleHush: .25 }, ambience: { wind: .15 } },
  // The cave (isle-cave): almost silence, the hush low and far; held: a bell listens at his face, all else sinks away.
  caveHush: { parts: { isleHush: .16 }, ambience: { wind: .06 } },
  caveHeld: { parts: {}, ambience: { wind: .11 } },
  // Only the recorded loops here. If one cannot load, the sea and wind
  // continue without asking for the prologue's synthesis buffers.
  coast: { parts: {}, ambience: { sea: .7, wind: .24 } },
  ebb: { parts: {}, ambience: { sea: .55, wind: .28 } },
  reef: { parts: {}, ambience: { sea: .35, wind: .37 } },
  whiteLine: { parts: {}, ambience: { sea: 1, wind: .5 } },
  tideWall: { parts: {}, ambience: { sea: .8, wind: .33 } },
  tideCross: { parts: {}, ambience: { sea: .75, wind: .4 } },
  tideMouth: { parts: {}, ambience: { sea: .65, wind: .45 } },
  tideLift: { parts: {}, ambience: { sea: .7, wind: .25 } },
  cage: { parts: {}, ambience: { wind: .11 } }
};

function shoreScene({ fight, tide } = {}) {
  if (fight?.state === 'on') return ['tideWall', 'tideCross', 'tideMouth'][fight.part] ?? 'tideWall';
  if (fight?.state === 'won' && (fight.lift || fight.atBowl || fight.asked)) return 'tideLift';
  if (tide?.phase !== 'low') return 'coast';
  const stage = tideStage(tide);
  return stage === 'ebb' ? 'ebb' : stage === 'out' ? 'reef' : 'whiteLine';
}

const vigilScenes = { bridge: 'storm', horde: 'fight', colossus: 'fight', king: 'shadow', fall: 'fallen' };
export function sceneOf({ state, level, step, waking, part, lit = 0, film, story }) {
  if (state === 'loading') return null;
  if (state === 'shore' && waking) return 'dawn';
  if (state === 'ready' || state === 'menu' || state === 'shore') return 'shore';
  if (state === 'water') return 'silence';
  if (level === 'meadow') return 'meadow';
  if (level === 'isle' || level === 'yard') {
    // The film of the first fire: silence until the column takes (2.8 s), then the theme.
    if (film === 'sunrise') return (story?.film ?? 0) < 168 ? 'silence' : 'shore';
    if (film === 'memory' || part === 'terrace') return story?.n === 4 ? 'cage' : 'memory';
    if (part === 'shore') return shoreScene(story);
    // The forest's scene of the power: a hush while the two flames meet, the theme as Tavi lifts the burning sword.
    if (part === 'forest' && story?.flame === 'scene') return (story.flameTick ?? 0) < 312 ? 'silence' : 'shore';
    if (part === 'meadow' && (step === 'watcher' || step === 'court' && story?.wave > 0)) return 'fight';
    if (part === 'cave') return story?.held ? 'caveHeld' : 'caveHush';
    return lit > 0 ? 'meadow' : 'isleDawn';
  }
  return level === 'vigil' ? vigilScenes[step] ?? null : null;
}

const parts = Object.keys(PARTS);
const airNames = ['wind', 'rain', 'sea'];
const noOptions = Object.freeze({});

/** `music`: the options of createMusic (music.js), or false for the parts alone. */
export function createScore(engine, music = {}) {
  const tracks = music && createMusic(engine, { ...music, onFail: () => apply() });
  let wanted = null, origin, transition = 0, immediate = true, lastSwell = -Infinity;
  const swells = {};
  const nextBar = time => origin === undefined ? time : origin + (Math.floor((time - origin) / BAR) + 1) * BAR;
  function gainOf(part) {
    // A scene with a recorded loop leaves its parts silent.
    return tracks?.has(wanted) ? 0 : SCENES[wanted]?.parts[part] ?? 0;
  }
  function setPart(part, at, length) {
    const gain = gainOf(part);
    const started = engine.musicPart(part, gain, at, length, origin ?? at);
    if (origin === undefined && started) origin = at;
  }
  function apply(now = false) {
    if (!engine.open) return;
    immediate = now || wanted === 'silence' || wanted === 'cage' || wanted === null;
    const time = engine.now();
    transition = immediate ? time : nextBar(time);
    const scene = SCENES[wanted] ?? SCENES.silence;
    for (const name of airNames) engine.air(name, scene.ambience[name] ?? 0, wanted === 'silence' ? .025 : .8);
    for (const part of parts) setPart(part, transition, immediate ? .15 : gainOf(part) ? .4 : 1.2);
    tracks?.scene(wanted, immediate);
  }
  function scene(name, { now = false } = noOptions) {
    if (name === wanted && !now) return;
    wanted = name;
    if (name && name !== 'silence') engine.under(20000);
    apply(now);
  }
  function ready(part) {
    if (!gainOf(part)) return;
    const time = engine.now();
    const at = immediate ? time : transition > time ? transition : nextBar(time);
    setPart(part, at, immediate ? .15 : .4);
  }
  function air(time) {
    const scene = SCENES[wanted]?.ambience;
    const at = engine.now();
    if (!scene || engine.quiet || at - lastSwell < .1) return;
    lastSwell = at;
    const wind = .5 + .5 * Math.sin(time * .37) * Math.sin(time * .83 + 2);
    if (scene.wind > 0) swell('wind', wanted === 'meadow' ? .045 + wind * .075 : .11 + wind * .10, .4);
    if (scene.rain > 0) swell('rain', .84 + .045 * Math.sin(time * 1.73), .28);
    if (scene.sea > 0) swell('sea', .73 + .26 * Math.sin(time * 2 * Math.PI / 9), .5);
  }
  function swell(name, gain, ease) {
    if (swells[name] === gain) return;
    swells[name] = gain;
    engine.swell(name, gain, ease);
  }
  return { scene, apply, ready, air, music: tracks || null, get wanted() { return wanted; } };
}
