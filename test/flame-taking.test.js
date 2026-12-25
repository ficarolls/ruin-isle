import assert from 'node:assert/strict';
import test from 'node:test';
import { LEVELS } from '../src/levels/index.js';
import { createRun, step } from '../src/sim.js';
import { FIGHTS } from '../src/lab/fights.js';
import { BOTS, newMemory } from '../src/lab/bots.js';
import { FLAME } from '../src/levels/vigil/takings.js';

// The sword breaks once in a run: at the snap of the last fire's film (taking 4), or, when the King is beaten before
// his fourth fire, at the end of the duel. Either way it is broken when the ending begins, and its stump glows there.
const runTo = (bot, seed) => {
  const run = FIGHTS['vigil-king'].setup({ seed }), memory = newMemory(seed);
  let breaks = 0, brokenAtFall = null, fourth = false;
  for (let i = 0; i < 160 * 60 && run.stepName !== 'fall'; i++) {
    const events = step(run, BOTS[bot](run, memory));
    breaks += events.filter(e => e.type === 'broken').length;
    if (events.some(e => e.type === 'lost' && e.name === 'fire')) fourth = true;
    if (run.stepName === 'fall') brokenAtFall = run.story.sword;
  }
  return { run, breaks, brokenAtFall, fourth };
};

test('the sword breaks exactly once in a run, before the ending, both when all four fires are taken and when the King is beaten first', () => {
  const ways = new Set();
  for (const [bot, seed] of [['clumsy', 7], ['idle', 3], ['careful', 1], ['careful', 4]]) {
    const { run, breaks, brokenAtFall, fourth } = runTo(bot, seed);
    if (run.stepName !== 'fall') continue;
    ways.add(fourth ? 'film' : 'beaten');
    assert.equal(breaks, 1, `${bot} ${seed}: ${breaks} breaks`);
    assert.equal(brokenAtFall, 'broken', `${bot} ${seed}: the sword is not broken when the ending begins`);
  }
  assert.ok(ways.has('film'), 'no run took the fourth fire');
});

test('a skipped flame film leaves what the whole film leaves: the sword broken, the stillness after it', () => {
  const states = [];
  for (const skip of [false, true]) {
    const run = createRun({ level: 'vigil', step: 'king', seed: 7 }), king = run.enemies[0];
    Object.assign(king, { state: 'tired', stateTicks: 20000, stateTick: 0, x: 0, z: -6, px: 0, pz: -6 });
    Object.assign(run.story.powers, { hammer: false, spear: false, dawn: false });
    run.story.life = .01;
    LEVELS.vigil.update(run, [{ type: 'hurt', by: 'shadow' }]);
    assert.equal(king.state, 'catch');
    let breaks = 0;
    for (let i = 0; i < 500 && king.state === 'catch'; i++) {
      const press = skip && i === 70;
      breaks += step(run, press ? { strike: true } : {}).filter(e => e.type === 'broken').length;
    }
    assert.equal(king.state, 'still');
    assert.equal(breaks, 1);
    states.push({ sword: run.story.sword, fire: run.story.powers.fire, still: king.state });
  }
  assert.deepEqual(states[1], states[0]);
  assert.ok(FLAME.snap > 70, 'the skip in this test falls before the snap');
});

test('beaten before his fourth fire, the King\'s end breaks the sword, once, as the ending begins', () => {
  const run = createRun({ level: 'vigil', step: 'king', seed: 7 }), king = run.enemies[0];
  Object.assign(king, { state: 'kneel', stateTicks: 20000, stateTick: 0, x: 0, z: -6, px: 0, pz: -6 });
  assert.equal(run.story.powers.fire, true);
  assert.notEqual(run.story.sword, 'broken');
  const events = [{ type: 'hit', id: king.id }];
  LEVELS.vigil.update(run, events);
  assert.equal(run.story.end, 'won');
  assert.equal(run.stepName, 'fall');
  assert.equal(run.story.sword, 'broken');
  assert.equal(events.filter(e => e.type === 'broken').length, 1);
});

test('the flame\'s film puts the sword in his hand, whatever he held (a guard for lab shortcuts)', () => {
  const run = createRun({ level: 'vigil', step: 'king', seed: 7 }), king = run.enemies[0];
  Object.assign(king, { state: 'tired', stateTicks: 20000, stateTick: 0, x: 0, z: -6, px: 0, pz: -6 });
  Object.assign(run.story.powers, { hammer: false, spear: false, dawn: false });
  run.hero.weapon = 'spear';
  run.story.life = .01;
  LEVELS.vigil.update(run, [{ type: 'hurt', by: 'shadow' }]);
  assert.equal(king.state, 'catch');
  assert.equal(run.hero.weapon, 'sword');
});
