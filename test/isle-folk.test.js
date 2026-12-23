// The meadow's folk on the isle (isle-meadow, task 2.9): Granny Odd's hive carried home or dropped, Nib spared or
// struck, the goat of the crag's path that cannot be hurt.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRun, step } from '../src/sim.js';
import { GRANNY, HIVE, HIVE_HOME, NIB, goatAt } from '../src/levels/isle/meadow/folk.js';

/** A run on the meadow after its fire, the hero standing at `at`. */
function lit(at, { fire = true } = {}) {
  const run = createRun({ level: 'isle', seed: 5 });
  if (fire) run.lit = ['meadow'];
  run.stepName = 'free';
  Object.assign(run.hero, { x: at.x, z: at.z, y: at.y ?? run.hero.y, px: at.x, pz: at.z, py: at.y ?? run.hero.y, vx: 0, vz: 0, vy: 0 });
  step(run, {});
  return run;
}
const put = (run, at) => Object.assign(run.hero, { x: at.x, z: at.z, y: at.y, px: at.x, pz: at.z, py: at.y, vy: 0, air: 0 });

test('Granny Odd wakes with the meadow\'s fire, and not before', () => {
  assert.equal(lit(GRANNY, { fire: false }).friends.odd, 'asleep');
  const run = lit(GRANNY);
  assert.equal(run.friends.odd, 'awake');
});

test('the hive is carried home gently: Granny is helped and the game saves', () => {
  const run = lit(HIVE);
  for (let i = 0; i < 3; i++) step(run, {});
  assert.equal(run.story.hive.state, 'carried');
  // Walked home (put there): no roll, no strike.
  put(run, { x: HIVE_HOME.x + 1, z: HIVE_HOME.z, y: GRANNY.y });
  const events = step(run, {});
  assert.equal(run.story.hive.state, 'home');
  assert.equal(run.friends.odd, 'helped');
  assert.ok(events.some(e => e.type === 'save' && e.why === 'help'));
});

test('a roll drops the hive: the bees chase and sting, then settle on it where it fell', () => {
  const run = lit(HIVE);
  for (let i = 0; i < 3; i++) step(run, {});
  assert.equal(run.story.hive.state, 'carried');
  const hearts = run.hero.hearts;
  let events = [];
  for (let i = 0; i < 4; i++) events = events.concat(step(run, { x: 1, z: 0, dash: i === 0 }));
  assert.equal(run.story.hive.state, 'angry');
  assert.ok(events.some(e => e.type === 'hive' && e.state === 'dropped' && e.why === 'roll'));
  let stung = 0;
  for (let i = 0; i < 5 * 60 + 10; i++) stung += step(run, {}).filter(e => e.type === 'hurt' && e.by === 'bees').length;
  assert.ok(stung >= 1, 'the swarm stings');
  assert.ok(run.hero.hearts < hearts);
  assert.equal(run.story.hive.state, 'lying');
});

test('Nib spared waves; struck, he is gone for good and Flick says only "He wasn\'t fighting, Tavi."', () => {
  const run = lit({ x: NIB.x + 3, z: NIB.z });
  for (let i = 0; i < 60; i++) step(run, {});
  assert.equal(run.story.nib.waved, true);
  assert.equal(run.friends.nib, 'awake');
  const other = lit({ x: NIB.x + 1.2, z: NIB.z });
  for (let i = 0; i < 60; i++) step(other, {});
  other.hero.fx = -1; other.hero.fz = 0;
  let events = [];
  for (let i = 0; i < 40; i++) events = events.concat(step(other, { strike: i === 0 }));
  assert.equal(other.friends.nib, 'gone');
  assert.ok(events.some(e => e.type === 'say' && e.line === 'nibGone'));
});

test('the goat cannot be hurt: struck, it shrugs and butts; in its way, it butts him off', () => {
  const run = lit({ x: 0, z: 0 });
  // Mid-way up the first ramp, the hero a metre ahead of it, facing it.
  run.story.goat.s = 12;
  const at = goatAt(12), ahead = goatAt(13);
  put(run, { x: ahead.x, z: ahead.z, y: ahead.y + .05 });
  run.hero.fx = -at.fx; run.hero.fz = -at.fz;
  run.story.goat.wait = 0;
  let events = [];
  for (let i = 0; i < 80; i++) events = events.concat(step(run, { strike: i === 2 }));
  assert.ok(events.some(e => e.type === 'goat' && (e.state === 'shrug' || e.state === 'tell')));
  assert.ok(events.some(e => e.type === 'goat' && e.state === 'butt'));
  assert.ok(events.some(e => e.type === 'hurt' && e.by === 'goat'), 'the butt lands');
  assert.ok(!run.enemies.some(e => e.type === 'goat'), 'the goat is no foe');
});

test('the hive does not leave the meadow: gliding off with it, or a reload, puts it back by the pool; no burden stays', async () => {
  const { folkLeave, folkSetup } = await import('../src/levels/isle/meadow/folk.js');
  const run = lit(HIVE);
  for (let i = 0; i < 3; i++) step(run, {});
  assert.equal(run.story.hive.state, 'carried');
  assert.equal(run.hero.burden, .7);
  folkLeave(run);
  assert.equal(run.story.hive.state, 'lying');
  assert.equal(run.hero.burden, undefined);
  const again = lit(HIVE);
  for (let i = 0; i < 3; i++) step(again, {});
  folkSetup(again);
  assert.equal(again.story.hive.state, 'lying');
});
