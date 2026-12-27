// The shore's own story, tick by tick: the tide and its bells, the floater, the Dawn at the bottom of its hole and the
// black mist that is its first trial. The foes, the guardian, the chests and the folk join in their own commits.
import { touches } from '../../../enemies.js';
import { doors } from '../make.js';
import { HOLE } from './land.js';
import { SECOND, TIMES, newTide, ring, stage, step } from './tide.js';

/** The Dawn's scene: how near, how long (at most 6 s), how long the power key is held to skip it. */
export const DAWN_SCENE = { near: 1.8, ticks: 5 * SECOND, rise: 60, skip: 30 };
/** The Dawn on its stone at the bottom of the hole. */
export const DAWN = { x: HOLE.x, z: HOLE.z, y: HOLE.y };
/** Taking it, the sea holds its breath: this long of the ebb is left, at most. */
export const BREATH = 60 * SECOND;
/** The black mist on the ramp near its top: a wall the Dawn's light burns away, three small shades in it. */
export const MIST = { x: HOLE.x + 6.45, z: HOLE.z + 2.7, hx: 1.6, hz: 1.6, low: HOLE.rim - 3, high: HOLE.rim + 4, shades: 3 };

export const newStory = () => ({ tide: newTide(), floater: { share: 0, floated: false, pose: null, prev: null },
  dawn: 'lying', dawnTick: 0, skipHeld: 0, mist: 'none', shades: [] });

/** The floater: lifted by the flood, carried into the gut by its fall, laid there for good. */
function floaterStep(run, events, pose) {
  const s = run.story, t = s.tide, f = s.floater;
  if (!f.floated && (t.phase === 'high' && stage(t) === 'drain' || f.share > 0)) {
    f.share = Math.min(1, f.share + 1 / (TIMES.drain));
    if (f.share >= 1) {
      f.floated = true;
      events.push({ type: 'floated' }, { type: 'save', why: 'floater' });
    }
  }
  f.prev = f.pose ?? pose(s);
  f.pose = pose(s);
}

/** The Dawn: the scene at its stone, the sea holding its breath, then the mist and its shades on the way up. */
function dawnStep(run, events) {
  const s = run.story, { hero } = run;
  if (s.dawn === 'lying' && run.powers?.dawn) s.dawn = 'taken';
  if (s.dawn === 'lying' && !hero.air && Math.hypot(hero.x - DAWN.x, hero.z - DAWN.z) < DAWN_SCENE.near && Math.abs(hero.y - DAWN.y) < 1) {
    Object.assign(s, { dawn: 'scene', dawnTick: 0, skipHeld: 0 });
    events.push({ type: 'dawnLight', state: 'scene', x: DAWN.x, z: DAWN.z }, { type: 'scene', name: 'dawn', on: true });
    // The sea holds its breath: whatever was left of the ebb, now a minute at most.
    const t = s.tide;
    if (t.phase === 'low' && t.t > TIMES.wave - BREATH) {
      t.t = TIMES.wave - BREATH;
      events.push({ type: 'tide', bell: null, stage: stage(t) });
    }
  }
  if (s.dawn !== 'scene') return;
  hero.still = hero.locked = run.tick + 2;
  s.skipHeld = run.buttons?.powerHeld ? s.skipHeld + 1 : 0;
  s.dawnTick++;
  if (s.dawnTick === DAWN_SCENE.rise) events.push({ type: 'dawnLight', state: 'rise', x: DAWN.x, z: DAWN.z });
  if (s.dawnTick >= DAWN_SCENE.ticks || s.skipHeld >= DAWN_SCENE.skip) {
    s.dawn = 'taken';
    if (run.powers && !run.powers.dawn) {
      run.powers.dawn = true;
      events.push({ type: 'power', name: 'dawn', won: true });
      // Full at once, so the first trial below is the Dawn's own.
      doors.fillDawn(run, events);
    }
    // The first trial at once: black mist closes the ramp's way up, three small shades in it.
    if (s.mist === 'none') {
      s.mist = 'standing';
      s.shades = Array.from({ length: MIST.shades }, (_, k) => doors.addEnemy(run, 'husk',
        { x: MIST.x - 1 + k, z: MIST.z + 1.5 - k * 1.5, y: HOLE.rim - 1.5 }, 'spawn', events).id);
    }
    events.push({ type: 'dawnLight', state: 'taken', skipped: s.dawnTick < DAWN_SCENE.ticks, x: DAWN.x, z: DAWN.z },
      { type: 'scene', name: 'dawn', on: false }, { type: 'say', line: 'dawnTaken', always: true }, { type: 'save', why: 'power' });
  }
}

/** The Dawn's light burns the mist away for good (and the shades in it, as it burns every shade: blows.js). */
function mistStep(run, events) {
  const s = run.story;
  if (s.mist !== 'standing') return;
  for (const ev of events) {
    if (ev.type !== 'swing' || ev.weapon !== 'dawn') continue;
    const { hero } = run;
    if (Math.hypot(hero.x - MIST.x, hero.z - MIST.z) <= 12) {
      s.mist = 'gone';
      events.push({ type: 'mist', state: 'gone', x: MIST.x, z: MIST.z }, { type: 'save', why: 'mist' });
    }
  }
}

/** The mist stands as a wall on the ramp until the Dawn burns it. */
export function mistSolids(run) {
  const s = run.story;
  return s?.mist === 'standing' ? [{ box: true, x: MIST.x, z: MIST.z, hx: MIST.hx, hz: MIST.hz, low: MIST.low, high: MIST.high, name: 'dawn-mist' }] : [];
}

/** One tick of the shore. `pose`: the floater's pose from the notes (index.js). */
export function update(run, events, pose) {
  const s = run.story;
  step(s.tide, events);
  s.tide.seen = run.tick;
  floaterStep(run, events, pose);
  if (run.status !== 'play' && run.status !== undefined) return;
  dawnStep(run, events);
  mistStep(run, events);
}

/** The bells, struck from the tower's deck. */
export function contact(run, shape, events, bells, deck) {
  if (Math.abs(run.hero.y - deck) > .6) return;
  for (const [bell, at] of Object.entries(bells)) if (touches(shape, at, at.r)) ring(run.story.tide, bell, events);
}

/** A start or a retry: no scene left half played. */
export function setup(run) {
  const s = run.story;
  if (!s) return;
  if (s.dawn === 'scene') s.dawn = run.powers?.dawn ? 'taken' : 'lying';
}

/** Coming back: the tide went on while he was away (it never waits for him); no scene left half played. */
export function enter(run) {
  const t = run.story.tide;
  if (t && t.seen !== null && run.tick > t.seen) step(t, [], Math.min(run.tick - t.seen, 200 * SECOND));
  setup(run);
}

/** Leaving: the shades of the mist are forgotten with the place's foes (build.md 3); the mist stays. */
export function leave(run) {
  const s = run.story;
  if (!s) return;
  if (s.dawn === 'scene') s.dawn = run.powers?.dawn ? 'taken' : 'lying';
  s.shades = [];
}
