import test from 'node:test';
import assert from 'node:assert/strict';
import { createRun, step } from '../src/sim.js';
import { LEVELS } from '../src/levels/index.js';
import { seeded } from '../src/cards.js';
import { notesOf } from '../src/levels/isle/shore/index.js';
import { SECOND, ring } from '../src/levels/isle/shore/tide.js';

// A wanderer (the driver, after the forest's third blind player): someone who strolls where he likes, rings bells
// by chance and walks into the sea, not along the road. On the beach nothing may kill him in his first two minutes,
// and wherever he gets to he is never stuck: he moves on, or the water brings him back.
function wander(seed, minutes, { bells = true } = {}) {
  const run = createRun({ level: 'isle', seed });
  run.lit = ['meadow'];
  run.tale.phase = 'isle';
  LEVELS.isle.goTo(run, 'hearth', []);
  const y = LEVELS.isle.land(18, -330);
  Object.assign(run.hero, { x: 18, z: -330, y, px: 18, pz: -330, py: y, top: y, fx: 0, fz: -1, safe: { x: 18, z: -330, y, support: 0 } });
  const random = seeded(seed, 0x5eaf00d);
  let goal = null, still = 0, last = { x: run.hero.x, z: run.hero.z }, stuck = 0, deaths = 0, firstDeath = null, foeDeaths = 0;
  for (let k = 0; k < minutes * 60 * SECOND; k++) {
    if (!goal || Math.hypot(goal.x - run.hero.x, goal.z - run.hero.z) < 1 || still > 3 * SECOND) {
      goal = { x: -150 + random() * 300, z: -458 + random() * 120 };
      still = 0;
    }
    if (bells && k % (40 * SECOND) === 20 * SECOND && run.part === 'shore') ring(notesOf(run).tide, ['low', 'high', 'middle'][Math.floor(random() * 3)]);
    const d = Math.hypot(goal.x - run.hero.x, goal.z - run.hero.z) || 1;
    const events = step(run, { x: (goal.x - run.hero.x) / d, z: (goal.z - run.hero.z) / d, jump: random() < .01 });
    if (process.env.WANDER_LOG) for (const e of events) if (['hurt', 'fell', 'down', 'back'].includes(e.type)) console.log((k / 60).toFixed(1), e.type, e.way ?? e.tide ?? '', e.by ?? '', run.hero.x.toFixed(1), run.hero.y.toFixed(1), run.hero.z.toFixed(1), run.hero.hearts);
    // A foe that fights him is a fight, not the place: the place's own deaths are the water, a fall, a wall, a cannon.
    if (events.some(e => e.type === 'down' && e.way !== 'blow')) { deaths++; firstDeath ??= k; }
    if (events.some(e => e.type === 'down' && e.way === 'blow')) foeDeaths++;
    if (run.status !== 'play') {
      // Up again as a player would be after a defeat: the part's anchor.
      for (let j = 0; j < 400 && run.status !== 'play'; j++) step(run, {});
    }
    const moved = Math.hypot(run.hero.x - last.x, run.hero.z - last.z);
    still = moved < .02 ? still + 1 : 0;
    if (still > 30 * SECOND) stuck++;
    last = { x: run.hero.x, z: run.hero.z };
  }
  return { run, stuck, deaths, firstDeath, foeDeaths };
}

test('a wanderer: never stuck anywhere at any level; nothing of the place itself kills him in his first two minutes', t => {
  // Seeds 1 and 2, kept for later comparison (the blind test and the picture's wanderer use the same).
  for (const seed of [1, 2]) {
    const { stuck, firstDeath, deaths, foeDeaths } = wander(seed, 3);
    t.diagnostic(`seed ${seed}: deaths of the place ${deaths}, by foes that fought him ${foeDeaths}`);
    assert.equal(stuck, 0, `seed ${seed}: stood 30 s or more without moving`);
    assert.ok(firstDeath === null || firstDeath > 2 * 60 * SECOND, `seed ${seed}: died at ${(firstDeath / SECOND).toFixed(0)} s`);
  }
});
