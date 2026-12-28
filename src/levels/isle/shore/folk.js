// The shore's two boats. A wheel is only in his hands for this trip. A save keeps
// the request and its answer, never the burden or a wheel stranded in the water.
import { distance, position, touches } from '../../../enemies.js';
import { land } from './land.js';
import { SECOND, stage, surface } from './tide.js';

const at = (x, z) => ({ x, z, y: land(x, z) });
export const MIREL = at(-42, -346), WHEEL = at(-8, -452);
export const NIB = { ...at(60, -345), r: .45, low: -2, high: 9, wave: 4.5 };

export function freeHands(run) {
  if (run.story.wheel) {
    delete run.story.wheel;
    delete run.hero.burden;
  }
}

export function folkStep(run, events) {
  const { hero: h, friends, story: s, tick } = run;
  if (!friends) return;
  if (friends.nib !== 'gone' && !s.nib.waved && distance(h, NIB) < NIB.wave && !h.air) {
    s.nib.waved = true;
    s.nib.at = tick;
    if (friends.nib === 'asleep') friends.nib = 'awake';
    events.push({ type: 'nib', state: 'wave', ...position(NIB) }, { type: 'save', why: 'nib' });
  }
  if (!run.lit.includes('shore') || friends.mirel === 'helped') return;
  const near = !h.air && Math.abs(h.y - MIREL.y) < 1.5 && distance(h, MIREL) < 5;
  if (near && friends.mirel === 'asleep') {
    friends.mirel = 'awake';
    s.woke = tick;
    events.push({ type: 'say', line: 'mirelPort', always: true }, { type: 'save', why: 'mirel' });
  }
  if (friends.mirel !== 'awake') return;
  if (near && !s.askedWheel && (s.woke > tick || tick >= (s.woke ?? 0) + 4 * SECOND)) {
    s.askedWheel = tick;
    events.push({ type: 'say', line: 'mirelWheel', always: true });
  }
  if (s.wheel) {
    if (h.state === 'fallen' || surface(s.tide, h.x, h.z) > h.y + .9) {
      s.drift = { ...position(h), y: h.y, at: tick };
      freeHands(run);
    } else if (near && distance(h, MIREL) < 2.6) {
      freeHands(run);
      friends.mirel = 'helped';
      s.thanks = tick;
      events.push({ type: 'say', line: 'mirelHelped', always: true }, { type: 'save', why: 'help' });
    }
  } else if (['out', 'warn'].includes(stage(s.tide)) && !h.air && h.state === 'move' &&
      distance(h, WHEEL) < 1.55 && Math.abs(h.y - WHEEL.y) < 1) {
    s.wheel = true;
    delete s.drift;
    h.haste = 0;
    h.burden = 5 / run.tuning.hero.speed;
    run.buffer.dash = false;
    delete h.lungeEnd;
  }
}

export function touchNib(run, shape, events, dawn) {
  if (!run.friends || run.friends.nib === 'gone' || !touches(shape, NIB, NIB.r)) return false;
  if (dawn) {
    run.story.nib.hide = run.tick + 2 * SECOND;
    return false;
  }
  run.friends.nib = 'gone';
  events.push({ type: 'nib', state: 'gone', ...position(NIB) }, { type: 'say', line: 'nibGone', always: true }, { type: 'save', why: 'nib' });
  return true;
}
