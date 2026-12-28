import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

// Drive the actual page observer, with independent clocks for input and pictures.
const source = readFileSync(new URL('../check.py', import.meta.url), 'utf8')
  .split('WANDER_WATCH = """')[1].split('"""')[0].replaceAll('EVERY', '6').replaceAll('PIXELS', '6');

function watch() {
  let loop, view, tick;
  const window = {}, lab = {
    sight: () => ({ tick, state: 'playing', status: 'play', part: 'forest', eye: [0, 0, 7], hero: [0, 0, 0] }),
    viewWay: () => view, eyeNear: () => false, heroSeen: () => null, fillHearts() {}
  };
  runInNewContext(source, { window, __lab: lab, performance, requestAnimationFrame: f => { loop = f; } });
  return (frame, turns, degrees, dt = 1 / 60) => {
    const a = degrees * Math.PI / 180;
    tick = frame;
    view = { turns, d: [Math.sin(a), 0, Math.cos(a)], seen: { frame, dt } };
    loop();
    return window.__wander;
  };
}

test('wander: an input queued during a screenshot belongs to the next picture only', () => {
  const picture = watch();
  picture(1, 0, 0);
  picture(1, 1, 0);
  picture(1, 1, 0);
  const w = picture(2, 1, 88, .1);
  assert.equal(w.turnsOver, 0);
  assert.equal(w.handTurns, 1);
  assert.equal(w.turns.length, 1);
  assert.ok(w.turns[0].deg > 14);
  picture(3, 1, 91.8);
  assert.equal(w.turnsOver, 0);
  picture(3, 1, 91.8);
  picture(4, 1, 96);
  assert.equal(w.turnsOver, 1);
  assert.equal(w.badIntervals, 0);
});

test('wander: a hand turn cannot validate a missing frame or invalid interval', () => {
  for (const [frame, dt] of [[3, .1], [2, 0], [2, NaN], [1, .1]]) {
    const picture = watch();
    picture(1, 0, 0);
    const w = picture(frame, 1, 45, dt);
    assert.equal(w.badIntervals, 1);
    assert.equal(w.turns[0].deg, null);
  }
});
