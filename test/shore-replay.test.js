import test from 'node:test';
import assert from 'node:assert/strict';
import { createRun, step } from '../src/sim.js';
import { floor } from '../src/levels/ground.js';
import { keepIsle } from '../src/story.js';
import { BELLS, notesOf } from '../src/levels/isle/shore/index.js';
import { TOWER } from '../src/levels/isle/shore/land.js';
import { SECOND, stage } from '../src/levels/isle/shore/tide.js';

// 3a, its first half (plan.md section 13): one game through the flood bell, the flood, the floater's drift, the great
// bell, the ebb and the wall, from the tower's deck. The fight's parts and the lift join it with the fight.

/** The orders of that game, tick by tick: from the deck, strike the flood bell, wait; strike the great bell, wait. */
function* orders() {
  for (let k = 0; k < 20; k++) yield {};
  yield { strike: true };
  for (let k = 0; k < 46 * SECOND; k++) yield {};
  // Along the deck east to the great bell, at the far side toward the sea.
  for (let k = 0; k < 31; k++) yield { x: 1, z: 0 };
  for (let k = 0; k < 2; k++) yield { x: 0, z: -1 };
  for (let k = 0; k < 6; k++) yield {};
  yield { strike: true };
  for (let k = 0; k < 130 * SECOND; k++) yield {};
}

function start() {
  const run = createRun({ level: 'isle', seed: 11 });
  run.enemies = [];
  // The water's game meets no foes: the shore's groups count as met.
  for (const g of Object.values(run.parts.shore.story.groups)) g.state = 'cleared';
  // The meadow's fire lit as a save has it: its power, its part done, its memory's art.
  run.lit = ['meadow'];
  run.powers.spear = true;
  run.parts.meadow.done = true;
  run.arts.counter = true;
  run.tale.phase = 'isle';
  const x = BELLS.high.x, z = BELLS.high.z + 1.4, y = TOWER.deck;
  Object.assign(run.hero, { x, z, y, px: x, pz: z, py: y, fx: 0, fz: -1, vx: 0, vz: 0, vy: 0, air: 0, on: floor(run, x, z, y).id, top: y,
    cloak: 0, state: 'move', stateTick: 0, immune: 0 });
  return run;
}

/** What must be the same, call by call: the hero, the tide, the floater. */
const look = run => JSON.stringify({ hero: [run.hero.x, run.hero.y, run.hero.z, run.hero.state, run.hero.hearts], shore: notesOf(run) });

test('one game through bell, flood, drift, ebb and wave plays the same twice, call by call', () => {
  const a = start(), b = start();
  const stages = new Set();
  let k = 0;
  for (const order of orders()) {
    step(a, order);
    step(b, order);
    if (a.part === 'shore') stages.add(stage(notesOf(a).tide));
    if (++k % 30 === 0) assert.equal(look(b), look(a), `apart at tick ${k}`);
  }
  for (const s of ['rise', 'high', 'drain', 'ebb', 'out', 'warn', 'wave', 'still']) assert.ok(stages.has(s), `the game passed ${s}`);
  assert.equal(notesOf(a).floater.floated, true, 'the floater lies across the gut');
});

test('saved and loaded in the middle of the flood, the drift, the ebb and the wall, the shore goes on the same', () => {
  const run = start();
  let k = 0;
  const marks = { rise: null, drain: null, out: null, wave: null };
  for (const order of orders()) {
    step(run, order);
    k++;
    const now = stage(notesOf(run).tide);
    // Not inside a bell's hit-stop (a few ticks the world holds still; a save there loses only those ticks).
    if (now in marks && marks[now] === null && k > 2 && !(run.freeze > 0)) {
      marks[now] = k;
      // A reload now: the hero stands at the part's anchor, the tide and the floater go on from this very tick.
      const loaded = createRun({ checkpoint: JSON.parse(JSON.stringify(keepIsle(run))), gifts: run.gifts });
      assert.equal(loaded.part, 'shore');
      const twin = structuredClone(run);
      for (let j = 0; j < 8 * SECOND; j++) {
        step(loaded, {});
        step(twin, {});
        const [x, y] = [notesOf(loaded), notesOf(twin)];
        assert.deepEqual([x.tide.phase, x.tide.t, x.floater.share, x.floater.floated], [y.tide.phase, y.tide.t, y.floater.share, y.floater.floated], `after ${now}, tick ${j}`);
      }
    }
  }
  assert.deepEqual(Object.values(marks).map(v => v !== null), [true, true, true, true]);
});
