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

// A skip on any tick of the flame's film leaves what the film leaves (the final review: on its snap's own tick the
// sword stayed whole to the end of the duel; on its line's own tick "Your flame." was never said).
test('a skip on any tick round the snap and the line breaks the sword and says "Your flame." once', () => {
  const lineAt = (run, events) => events.filter(e => e.type === 'say' && e.line === 'flame').length;
  for (const at of [FLAME.snap - 1, FLAME.snap, FLAME.snap + 1, FLAME.line - 1, FLAME.line, FLAME.line + 1]) {
    const run = createRun({ level: 'vigil', step: 'king', seed: 7 }), king = run.enemies[0];
    Object.assign(king, { state: 'tired', stateTicks: 20000, stateTick: 0, x: 0, z: -6, px: 0, pz: -6 });
    Object.assign(run.story.powers, { hammer: false, spear: false, dawn: false });
    run.story.life = .01;
    LEVELS.vigil.update(run, [{ type: 'hurt', by: 'shadow' }]);
    let said = 0, pressed = false;
    for (let i = 0; i < 500 && king.state === 'catch'; i++) {
      // The step that runs the film's tick `at`: the sim counts the tick first.
      const press = !pressed && run.tick + 1 - run.story.takeAt === at;
      if (press) pressed = true;
      said += lineAt(run, step(run, press ? { strike: true } : {}));
    }
    assert.ok(pressed, `no press at ${at}`);
    assert.equal(run.story.sword, 'broken', `skip at ${at}: the sword`);
    assert.equal(said, 1, `skip at ${at}: "Your flame." said ${said} times`);
  }
});

// After the fourth film his stillness is timed by his own state, and the loss's clock is not begun again (the final
// review: the fire's ribbon came back and the eye turned to the dead pillar a second time, mid-fight).
test('after the fourth film the loss clock stays where the film began, and his stillness lasts its own length', () => {
  const run = createRun({ level: 'vigil', step: 'king', seed: 7 }), king = run.enemies[0];
  Object.assign(king, { state: 'tired', stateTicks: 20000, stateTick: 0, x: 0, z: -6, px: 0, pz: -6 });
  Object.assign(run.story.powers, { hammer: false, spear: false, dawn: false });
  run.story.life = .01;
  LEVELS.vigil.update(run, [{ type: 'hurt', by: 'shadow' }]);
  const began = run.story.lossAt;
  for (let i = 0; i < 500 && king.state === 'catch'; i++) step(run, {});
  assert.equal(king.state, 'still');
  assert.equal(run.story.lossAt, began, 'the loss clock was begun again');
  let still = 0;
  while (king.state === 'still' && still < 500) { step(run, {}); still++; }
  assert.ok(Math.abs(still - run.tuning.king.still) <= 2, `still for ${still} ticks`);
});

