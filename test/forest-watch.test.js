import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

// Drive the actual page observer, with independent clocks for input and pictures.
const source = readFileSync(new URL('../check.py', import.meta.url), 'utf8')
  .split('WANDER_WATCH = """')[1].split('"""')[0].replaceAll('EVERY', '6').replaceAll('PIXELS', '6');

function watch() {
  let loop, view = { seen: { frame: 0 } }, tick;
  const window = {}, lab = {
    live(on) { assert.equal(on, true); },
    sight: () => ({ tick, state: 'playing', status: 'play', part: 'forest', eye: [0, 0, 7], hero: [0, 0, 0] }),
    viewWay: () => view, eyeNear: () => false, heroSeen: () => null, fillHearts() {}
  };
  runInNewContext(source, { window, __lab: lab, performance, requestAnimationFrame: f => { loop = f; } });
  return (frame, turns, degrees, dt = 1 / 60, saves = 0, settle = false) => {
    const a = degrees * Math.PI / 180;
    tick = frame;
    view = { turns, settle, d: [Math.sin(a), 0, Math.cos(a)], seen: { frame, dt, saves } };
    loop();
    return window.__wander;
  };
}

test('wander: a held lab still cannot start the watch, the first live pair counts', () => {
  const picture = watch();
  for (let i = 0; i < 10; i++) {
    const held = picture(0, 0, 0, 0);
    assert.equal(held.start.live, null);
    assert.equal(held.frames, 0);
  }
  const w = picture(1, 0, 0, 0);
  assert.equal(w.start.still, 0);
  assert.equal(w.start.live.frame, 1);
  assert.equal(w.turns.length, 0);
  picture(2, 0, 4.1, 1 / 60, 1);
  picture(2, 0, 4.1, 1 / 60, 1);
  assert.equal(w.turns.length, 1);
  assert.equal(w.turnsOver, 1);
  assert.equal(w.badIntervals, 0);
  assert.equal(w.savesAt.length, 1);
  assert.equal(w.savesAt[0].tick, 2);
});

test('wander: a missing first live picture or zero time after it fails even at rest', () => {
  assert.equal(watch()(2, 0, 0).badIntervals, 1);
  const picture = watch();
  picture(1, 0, 0, 0);
  const w = picture(2, 0, 0, 0);
  assert.equal(w.badIntervals, 1);
  assert.equal(w.turns[0].deg, null);
});

test('wander: settling exempts the angle only', () => {
  const picture = watch();
  picture(1, 0, 0, 0);
  const w = picture(2, 0, 90, 1 / 60, 0, true);
  assert.equal(w.turnsOver, 0);
  assert.equal(w.badIntervals, 0);
  picture(3, 0, 90, 0, 0, true);
  assert.equal(w.badIntervals, 1);
});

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
