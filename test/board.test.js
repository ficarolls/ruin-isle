import test from 'node:test';
import assert from 'node:assert/strict';
import { carry, local, moveBoard, settleBoard, topOf, world } from '../src/board.js';
import { makeIsle } from '../src/levels/isle/make.js';
import { createRun, step } from '../src/sim.js';
import { floor, grounds } from '../src/levels/ground.js';
import { LEVELS } from '../src/levels/index.js';
import { yardPart, yardHearth } from '../src/levels/isle/yard/index.js';
import { SPOTS, GROUND } from '../src/levels/isle/yard/land.js';

const near = (a, b, e = 1e-6) => Math.abs(a - b) <= e;

test('a board: its frame, its tilted top, nothing off it', () => {
  const board = { id: 'b', hl: 8, hw: 4.5, pose: { x: 10, y: 5, z: -20, yaw: Math.PI / 2, pitch: .05, roll: -.04 } };
  // Ahead is +z for a yaw of 90 degrees, right is -x.
  const p = local(board.pose, 10, -17);
  assert.ok(near(p.a, 3) && near(p.s, 0), JSON.stringify(p));
  const w = world(board.pose, 0, 2);
  assert.ok(near(w.x, 8) && near(w.z, -20), JSON.stringify(w));
  assert.ok(near(topOf(board, 10, -17), 5 + 3 * Math.tan(.05)));
  assert.ok(near(topOf(board, 8, -20), 5 + 2 * Math.tan(-.04)));
  assert.equal(topOf(board, 10, -29), null, 'past its end');
  assert.equal(topOf(board, 15, -20), null, 'past its side');
  // Rounded corners: the very corner is off, the middle of its end and side are on.
  const round = { ...board, corner: 2.5 };
  const corner = world(round.pose, 7.9, 4.4);
  assert.equal(topOf(round, corner.x, corner.z), null, 'off a rounded corner');
  const end = world(round.pose, 7.9, 0), side = world(round.pose, 0, 4.4);
  assert.ok(topOf(round, end.x, end.z) !== null && topOf(round, side.x, side.z) !== null);
});

test('a board carries a rider rigidly, turn included, and not one off it', () => {
  const board = { id: 'b', hl: 8, hw: 4.5, pose: { x: 0, y: 3, z: 0, yaw: 0, pitch: 0, roll: 0 } };
  moveBoard(board, { x: 1, y: 3.2, yaw: Math.PI / 2 });
  // A rider 4 m ahead of its middle before is 4 m ahead of it now, ahead turned to +z.
  const c = carry(board, 4, 0);
  assert.ok(near(c.x, 1) && near(c.z, 4) && near(c.y, 3.2), JSON.stringify(c));
  assert.ok(near(c.turn, Math.PI / 2));
  assert.equal(carry(board, 0, 6), null, 'off its side the tick before');
  settleBoard(board);
  assert.equal(carry(board, 1, 4), null, 'a settled board carries nobody');
  assert.equal(board.fixed, true);
});

// A level made of the yard with one board that turns round its middle, half a degree and 2 cm up each tick: the
// hook of make.js and the carry of sim.js, with nothing of any place in them.
const BOARD = { x: 0, z: 8, y: GROUND + 2 };
const spinning = {
  ...yardPart,
  name: 'yard',
  boards(run) {
    run.boardTest ??= { id: 'deck', hl: 8, hw: 4.5, pose: { ...BOARD, yaw: 0, pitch: 0, roll: 0 }, prev: null };
    return [run.boardTest];
  }
};
const level = makeIsle({ name: 'yard', parts: [spinning, yardHearth], first: 'yard', lab: true });

test('a dynamic board provider without bounds answers floor queries anywhere', () => {
  const board = { ...spinning, bounds: undefined };
  const world = makeIsle({ name: 'board-test', parts: [yardPart, { ...board, name: 'board' }], first: 'yard' });
  const run = {};
  assert.equal(world.floor(BOARD.x + 5, BOARD.z, BOARD.y + .2, run).id, 'deck');
  run.boardTest.pose.x = 200;
  assert.equal(world.floor(200, BOARD.z, BOARD.y + .2, run).id, 'deck');
});
/** A run on the yard with the board: the lab's slot for the yard takes the level for the length of one test. */
function boardRun(seed, t) {
  const saved = grounds.yard;
  LEVELS.yard = level;
  grounds.yard = level;
  t.after(() => { LEVELS.yard = undefined; grounds.yard = saved; });
  return createRun({ level: 'yard', seed });
}

function turnOn(run, ticks, order = {}) {
  const events = [];
  for (let i = 0; i < ticks; i++) {
    const b = run.boardTest;
    moveBoard(b, { yaw: b.pose.yaw + Math.PI / 360, y: b.pose.y + .02 });
    events.push(...step(run, order));
  }
  return events;
}

test('the hook: a board is a floor, carries and turns the hero, and only a settled one is a safe place', t => {
  const run = boardRun(3, t);
  floor(run, 0, 0, 0);
  const b = run.boardTest;
  const under = floor(run, BOARD.x + 5, BOARD.z, BOARD.y + .2);
  assert.equal(under.id, 'deck');
  assert.ok(near(under.y, BOARD.y));
  Object.assign(run.hero, { x: BOARD.x + 5, z: BOARD.z, y: BOARD.y, px: BOARD.x + 5, pz: BOARD.z, py: BOARD.y, fx: 1, fz: 0,
    vx: 0, vz: 0, vy: 0, air: 0, on: 'deck', state: 'move', stateTick: 0, cloak: 0 });
  turnOn(run, 180);
  // A quarter turn: the hero still stands 5 m ahead of the middle, faces where it faces, 3.6 m higher; never left it.
  const p = local(b.pose, run.hero.x, run.hero.z);
  assert.ok(near(p.a, 5, .05) && near(p.s, 0, .05), `kept his place on it: ${JSON.stringify(p)}`);
  assert.ok(near(run.hero.y, b.pose.y, .03), `on its top: ${run.hero.y} vs ${b.pose.y}`);
  assert.ok(near(run.hero.fz, 1, .02), `turned with it: ${run.hero.fx}, ${run.hero.fz}`);
  assert.equal(run.hero.on, 'deck');
  assert.equal(run.hero.air, 0);
  assert.equal(level.fixedSupport('deck', run), false);
  settleBoard(b);
  assert.equal(level.fixedSupport('deck', run), true);
});

test('the hook: a rider never falls through a board that rises under him, and walks off its edge', t => {
  const run = boardRun(4, t);
  floor(run, 0, 0, 0);
  const b = run.boardTest;
  Object.assign(run.hero, { x: BOARD.x, z: BOARD.z, y: BOARD.y, px: BOARD.x, pz: BOARD.z, py: BOARD.y, fx: 1, fz: 0,
    vx: 0, vz: 0, vy: 0, air: 0, on: 'deck', state: 'move', stateTick: 0, cloak: 0 });
  // Walking and jumping about on it while it turns and rises.
  for (let i = 0; i < 240; i++) {
    const order = i % 60 === 10 ? { jump: true, x: Math.cos(i), z: Math.sin(i) } : { x: Math.cos(i / 30) * .3, z: Math.sin(i / 30) * .3 };
    turnOn(run, 1, order);
    if (!run.hero.air) assert.ok(run.hero.y >= (topOf(b, run.hero.x, run.hero.z) ?? -Infinity) - 1e-6, `not under its top at ${i}`);
  }
  assert.ok(topOf(b, run.hero.x, run.hero.z) !== null, 'still on it');
  // Off its side: he walks over the edge and falls, as from any drop.
  const ahead = world(b.pose, 0, 1);
  const out = { x: ahead.x - b.pose.x, z: ahead.z - b.pose.z };
  for (let i = 0; i < 120 && topOf(b, run.hero.x, run.hero.z) !== null; i++) turnOn(run, 1, out);
  turnOn(run, 3, out);
  assert.equal(topOf(b, run.hero.x, run.hero.z), null, 'walked off');
  assert.ok(run.hero.air > 0 || run.hero.y < b.pose.y - 1, 'and falls');
});
