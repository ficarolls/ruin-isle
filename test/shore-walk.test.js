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
test('the road with the spear alone: from the Hearth to the Dawn and back over the ship before the wall', () => {
  for (const seed of [3]) {
    const run = createRun({ level: 'isle', seed });
    Object.assign(run, { lit: ['meadow'] });
    run.tale.phase = 'isle';
    run.powers.spear = true;
    run.arts.counter = true;
    run.parts.meadow.done = true;
    LEVELS.isle.goTo(run, 'hearth', []);
    // On the Hearth's road, its last leg: from (6,-300) to its end on the rim at (18,-332).
    const y = LEVELS.isle.land(6, -300);
    Object.assign(run.hero, { x: 6, z: -300, y, px: 6, pz: -300, py: y, top: y, fx: 0, fz: -1, safe: { x: 6, z: -300, y, support: 0 } });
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
    // Back over the ship onto the field before the wall (the ship lies between the old stumps, on the line to the hole).
    assert.ok(run.hero.z > -399 && run.hero.z < -380, `back on the field (${run.hero.z.toFixed(1)})`);
    assert.equal(run.hero.hearts, hearts, `seed ${seed}: no heart lost on the road (${wet} times in the water)`);
    assert.ok(ticks < 4 * 60 * 60, `seed ${seed}: within four minutes (${(ticks / 60).toFixed(0)} s)`);
  }
});

/** A run on the Hearth's road at (x, z), the meadow's fire lit. */
function onRoad(x, z) {
  const run = createRun({ level: 'isle', seed: 1 });
  run.lit = ['meadow'];
  run.tale.phase = 'isle';
  LEVELS.isle.goTo(run, 'hearth', []);
  const y = LEVELS.isle.land(x, z);
  Object.assign(run.hero, { x, z, y, px: x, pz: z, py: y, top: y, fx: 0, fz: -1, safe: { x, z, y, support: 0 } });
  return run;
}

test("straight on along the road's last leg, holding forward, he walks onto the beach: no fall, no water, no jump", () => {
  const run = onRoad(6, -300), d = Math.hypot(12, -32), events = [];
  for (let k = 0; k < 9 * 60; k++) events.push(...step(run, { x: 12 / d, z: -32 / d }));
  assert.equal(run.part, 'shore');
  assert.ok(run.hero.z < -343 && run.hero.y < 1.6, `on the sand (${run.hero.y.toFixed(2)}, ${run.hero.z.toFixed(2)})`);
  for (const type of ['fell', 'land', 'hurt']) assert.ok(!events.some(e => e.type === type), `no ${type}`);
});

test("who ignores the road's bend and holds forward along x -4 slides down the Hearth's bank into its slot: no harm, no water; a jump takes him on", () => {
  // The Hearth's rim there falls from 4.9 at z -332 to -.15 at -333.7; no land at -334; the beach at 1.2 from -334.2.
  const run = onRoad(-4, -320), events = [];
  for (let k = 0; k < 6 * 60; k++) events.push(...step(run, { x: 0, z: -1 }));
  for (const type of ['fell', 'hurt', 'down']) assert.ok(!events.some(e => e.type === type), `no ${type}`);
  assert.ok(Math.abs(run.hero.z + 333.7) < .2 && run.hero.y < 0, `held in the slot (${run.hero.y.toFixed(2)}, ${run.hero.z.toFixed(2)})`);
  for (let k = 0; k < 120; k++) step(run, { x: 0, z: -1, jump: k === 2 });
  assert.equal(run.part, 'shore', 'a jump forward takes him onto the beach');
});
