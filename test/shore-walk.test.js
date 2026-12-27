import test from 'node:test';
import assert from 'node:assert/strict';
import { createRun, step } from '../src/sim.js';
import { LEVELS } from '../src/levels/index.js';
import { newMemory } from '../src/lab/bots.js';
import { shoreWalker, walkerState } from '../src/lab/shore.js';
import { notesOf } from '../src/levels/isle/shore/index.js';
import { LEDGE } from '../src/levels/isle/shore/land.js';

// The road in its states (test 3, b to d): the walker with the spear alone, from the Hearth's north rim, rings the
// flood and waits for the floater, rings the ebb, fights the bar's group, crosses the floater to the Crown ledge,
// fights the reef's group, goes down the Dawn's hole, takes the Dawn, burns the mist and stands on the ledge again.
test('the road with the spear alone: from the Hearth to the Dawn and back to the Crown ledge before the wall', () => {
  for (const seed of [3, 7]) {
    const run = createRun({ level: 'isle', seed });
    Object.assign(run, { lit: ['meadow'] });
    run.tale.phase = 'isle';
    run.powers.spear = true;
    run.arts.counter = true;
    run.parts.meadow.done = true;
    LEVELS.isle.goTo(run, 'hearth', []);
    const y = LEVELS.isle.land(18, -330);
    Object.assign(run.hero, { x: 18, z: -330, y, px: 18, pz: -330, py: y, top: y, fx: 0, fz: -1, safe: { x: 18, z: -330, y, support: 0 } });
    const memory = newMemory(seed), hearts = run.hero.hearts;
    let ticks = 0, wet = 0;
    for (; ticks < 300 * 60 && walkerState(run, memory).leg !== 'done'; ticks++) {
      const events = step(run, shoreWalker(run, memory));
      wet += events.filter(e => e.type === 'fell' && e.water).length;
      assert.notEqual(run.status, 'down', `seed ${seed}: down at ${(ticks / 60).toFixed(1)} s`);
    }
    const s = notesOf(run);
    assert.equal(walkerState(run, memory).leg, 'done', `seed ${seed}: the walk ended`);
    assert.equal(run.powers.dawn, true);
    assert.equal(s.mist, 'gone');
    assert.equal(s.floater.floated, true);
    assert.ok(Math.abs(run.hero.y - LEDGE.y) < .6, 'on the ledge');
    assert.equal(run.hero.hearts, hearts, `seed ${seed}: no heart lost on the road (${wet} times in the water)`);
    assert.ok(ticks < 4 * 60 * 60, `seed ${seed}: within four minutes (${(ticks / 60).toFixed(0)} s)`);
  }
});
