// The cave's blind foes (isle-cave plan §5, tests 16-18; task 6.4): the ringer, the digger, their groups by fires.
import assert from 'node:assert/strict';
import test from 'node:test';
import { step } from '../src/sim.js';
import { blowSpan } from '../src/space.js';
import { TUNING } from '../src/tuning.js';
import { GALLERY, LAKE } from '../src/levels/isle/cave/land.js';
import { GROUPS } from '../src/levels/isle/cave/script.js';
import { groundRinger, throwDigger } from '../src/levels/isle/cave/foes.js';
import { damage } from '../src/enemies.js';
import { caveRun } from './cave-run.js';

const loud = (run, x, z, r = 10) => run.story.ears.noise.push({ id: 0, x, z, y: run.hero.y, r, by: 'hero', room: 'gallery', tick: run.tick });

test('the ringer: out of the blade\'s reach while it hovers, a countered dive grounds it for 90 ticks, a cry wakes the flock', () => {
  const run = caveRun({ x: 150, z: -214 });
  step(run, {});
  const flock = run.enemies.filter(e => e.type === 'ringer');
  assert.equal(flock.length, 3);
  for (const e of flock) assert.equal(e.state, 'roost');
  // A noise of the hero under the roost: they wake, fly at 2.8 m over the floor; the hero's blow reaches 2.2 m.
  loud(run, 158, -214, 14);
  for (let t = 0; t < 30; t++) step(run, {});
  const awake = flock.filter(e => e.state !== 'roost');
  assert.ok(awake.length >= 1);
  for (const e of awake.filter(e => e.state === 'move')) {
    const span = blowSpan(run.hero.y);
    assert.ok(e.y - GALLERY.y >= TUNING.ringer.hover - 1e-6, `flies at ${e.y}`);
    assert.ok(e.y > span.high, 'out of reach');
  }
  // A counter answered: on the ground, open, for 90 ticks.
  const e = awake[0];
  groundRinger(run, e, []);
  assert.equal(e.state, 'flinch');
  assert.ok(Math.abs(e.y - GALLERY.y) < 1e-6);
  for (let t = 0; t < TUNING.ringer.grounded - 2; t++) step(run, {});
  assert.ok(Math.abs(e.y - GALLERY.y) < 1e-6, 'still on the ground');
  for (let t = 0; t < 10; t++) step(run, {});
  assert.ok(e.y > GALLERY.y + 1, 'up again');
  // A cry is a noise the others hear: a roosting ringer in its reach wakes.
  const cry = caveRun({ x: 142, z: -214 });
  step(cry, {});
  const [a, b] = cry.enemies.filter(f => f.type === 'ringer');
  Object.assign(a, { state: 'move' });
  cry.story.ears.noise.push({ id: a.id, x: a.x, z: a.z, y: GALLERY.y, r: TUNING.ringer.cry, by: a.id, room: 'gallery', tick: cry.tick });
  step(cry, {}); step(cry, {});
  if (Math.hypot(a.x - b.x, a.z - b.z) <= TUNING.ringer.cry) assert.notEqual(b.state, 'roost');
  // Its blows: a white dive, a violet cry, of their own shapes and wind-ups.
  const { dive, cry: shout } = TUNING.ringer.attacks;
  assert.equal(dive.glint, 'white');
  assert.equal(shout.glint, 'violet');
  assert.notEqual(dive.kind, shout.kind);
});

test('the digger: untouchable under the ground, its heap warns 40 ticks, the hammer on its heap throws it out', () => {
  const run = caveRun({ x: 146, z: -259 });
  step(run, {});
  const d = run.enemies.find(e => e.type === 'digger');
  assert.ok(d, 'the shore has its digger');
  assert.equal(d.state, 'lurk');
  // A noise of the hero far off: it digs in and goes there under the ground.
  run.story.ears.noise.push({ id: 0, x: 156, z: -259, y: LAKE.y, r: 30, by: 'hero', room: 'lake', tick: run.tick });
  let swell = null;
  for (let t = 0; t < 400 && !swell; t++) {
    for (const e of step(run, {})) if (e.type === 'swell' && e.id === d.id) swell = e;
    if (d.state === 'buried') {
      assert.ok(d.y < LAKE.y - 2, 'under the ground');
      assert.equal(damage(run, d, 10, []), 0, 'no blade reaches it');
    }
  }
  assert.ok(swell, 'its heap swelled');
  assert.ok(swell.ticks >= 40);
  const mark = run.marks.find(m => m.enemyId === d.id);
  assert.ok(mark && mark.total >= 40 && mark.glint === 'violet');
  // The hammer on the heap: out on its back, open.
  throwDigger(run, d, []);
  assert.equal(d.state, 'flinch');
  assert.ok(Math.abs(d.y - LAKE.y) < 1e-6);
  assert.ok(!run.marks.some(m => m.enemyId === d.id));
  const { swipe, slam, rise } = TUNING.digger.attacks;
  assert.equal(swipe.glint, 'white');
  assert.equal(slam.glint, 'violet');
  assert.equal(rise.glint, 'violet');
});

test('groups by fires: sizes, a soldier from two fires, at most 8 awake, at most 2 attack at once', () => {
  for (const [name, g] of Object.entries(GROUPS)) {
    assert.equal(g.roster.length, 3, name);
    for (const roster of g.roster) assert.ok(roster.length >= 1 && roster.length <= 5, name);
    // They grow (or mix) with the fires, never shrink.
    assert.ok(g.roster[1].length >= g.roster[0].length && g.roster[2].length >= g.roster[1].length, name);
  }
  // Soldiers come from two fires lit before, in a group of the cave; none with one.
  assert.ok(!Object.values(GROUPS).some(g => g.roster[0].includes('soldier')));
  assert.ok(Object.values(GROUPS).some(g => g.roster[1].includes('soldier')));
  // Awake in the part: never more than eight, whichever rooms the hero walks.
  const run = caveRun({ x: 146, z: -259 }, { lit: ['meadow', 'forest', 'shore'] });
  let most = 0, attacking = 0;
  for (let t = 0; t < 1200; t++) {
    // A noisy hero: a strike every 30 ticks.
    step(run, { strike: t % 30 === 0, x: Math.sin(t / 80), z: Math.cos(t / 80) * .3 });
    most = Math.max(most, run.enemies.filter(e => e.hp > 0 && e.state !== 'dead').length);
    attacking = Math.max(attacking, run.enemies.filter(e => e.impact !== null && e.impact !== undefined && e.hp > 0).length);
  }
  assert.ok(most <= 8, `${most} awake`);
  assert.ok(attacking <= 2, `${attacking} attacking`);
});
