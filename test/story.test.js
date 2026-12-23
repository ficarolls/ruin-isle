// The story controller of the isle (src/story.js): every order of the fires, memories, hunt, silence, help, the return
// after a defeat, and the save of version 2 at every point it is written.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRun, readCheckpoint, step } from '../src/sim.js';
import {
  FIRES, HELP, QUIET, answerHelp, taleOf, endMemory, finish, found, keepIsle, mayLight, silent, talePhase, win
} from '../src/story.js';
import { TRIAL, addGuardian, defineGuardian } from '../src/guardian.js';
import { installTaleIsle } from './tale-isle.js';

installTaleIsle();

const LAST = ['forest', 'cave', 'shore'];
/** The six orders: the meadow always first, then the three others in any order. */
export const ORDERS = [[0, 1, 2], [0, 2, 1], [1, 0, 2], [1, 2, 0], [2, 0, 1], [2, 1, 0]].map(o => ['meadow', ...o.map(i => LAST[i])]);

/** A run of the isle on the shore, as a new game begins. */
function fresh(seed = 1) {
  const run = createRun({ level: 'isle', seed });
  taleOf(run).phase = 'shore';
  return run;
}

/** One tick of the story with these events, as the parts phase would give them. */
function tick(run, events = []) {
  const all = [...events];
  talePhase(run, all);
  return all;
}

/** Lights the fire of `part` with the hero in it; its memory (none in the yard) ends on the next tick. */
function lightIn(run, part) {
  run.part = part;
  const events = tick(run, [{ type: 'light', part }]);
  return [...events, ...tick(run)];
}

/** Walks the hero into another part as `update` would: the part event, then the story. */
function goTo(run, part) {
  const from = run.part;
  run.part = part;
  return tick(run, [{ type: 'part', from, to: part }]);
}

/** Plays a whole order: each fire lit and its memory over, the hunt run to the Hearth; calls `at` at every save. */
function playOrder(run, order, at = () => {}) {
  const seen = events => { for (const e of events) if (e.type === 'save') at(e.why, run); return events; };
  const first = [];
  found(run, first);
  seen(first);
  for (const part of order) {
    const won = [];
    win(run, { meadow: 'spear', forest: 'flame', cave: 'hammer', shore: 'dawn' }[part], won);
    seen(won);
    if (run.lit.length === 2) {
      // The hunt is owed: it begins when the hero leaves the part of the second fire and ends in the Hearth.
      seen(goTo(run, 'yard'));
      seen(goTo(run, 'hearth'));
    }
    // The parts of the fires are not built yet: the hero stands in the yard or the Hearth, which a save can load.
    if (!['yard', 'hearth'].includes(run.part)) run.part = 'yard';
    assert.ok(mayLight(run, part), `${order} ${part}`);
    seen(tick(run, [{ type: 'light', part }]));
    // Its memory: the yard has none, so it ends on the next tick as a skip would.
    seen(tick(run));
  }
}

test('every order of the fires gives memories by count, one art each, the hunt after the second, the bridge after four', () => {
  for (const order of ORDERS) {
    const run = fresh(), memories = [];
    found(run);
    for (const [i, part] of order.entries()) {
      if (i === 2) { goTo(run, 'yard'); goTo(run, 'hearth'); }
      const events = lightIn(run, part);
      memories.push(events.find(e => e.type === 'memory').n);
      if (i === 1) assert.equal(run.tale.hunt, 'pending');
    }
    assert.deepEqual(memories, [1, 2, 3, 4], order.join());
    assert.deepEqual(run.lit, order);
    assert.deepEqual(run.arts, { counter: true, plunge: true, finish: true });
    assert.equal(run.tale.hunt, 'done');
    assert.equal(run.tale.phase, 'bridge');
    assert.deepEqual(run.powers, { spear: true, flame: true, hammer: true, dawn: true });
  }
});

test('the place of the second fire does not matter: the shore second gives M2 and the hunt, the shore fourth gives M4', () => {
  const second = fresh(), fourth = fresh();
  playOrder(second, ['meadow', 'shore', 'forest', 'cave']);
  playOrder(fourth, ['meadow', 'forest', 'cave', 'shore']);
  assert.equal(second.tale.huntFrom, 'shore');
  assert.equal(fourth.tale.huntFrom, 'forest');
});

test('a skipped memory gives what a played one gives, and the same story after it', () => {
  const played = fresh(), skipped = fresh();
  for (const run of [played, skipped]) { found(run); run.part = 'meadow'; }
  // A place with a memory scene keeps the memory owed until the scene ends it.
  const level = { memory: true };
  for (const [run, skip] of [[played, false], [skipped, true]]) {
    run.level = 'isle';
    const events = [{ type: 'light', part: 'meadow' }];
    talePhase(run, events);
    assert.equal(run.tale.memory, 1);
    endMemory(run, events, { skipped: skip });
    assert.equal(events.find(e => e.type === 'art').skipped, skip);
  }
  const strip = run => JSON.stringify({ ...keepIsle(run), tale: { ...keepIsle(run).tale, clock: 0 } });
  assert.equal(strip(played), strip(skipped));
  assert.ok(level.memory);
});

test('closed between the fire and its memory, Continue plays that memory', () => {
  const run = fresh();
  found(run);
  run.part = 'meadow';
  // A place with a memory scene: the stand-in would end it on the next tick.
  const events = [{ type: 'light', part: 'meadow' }];
  talePhase(run, events);
  const save = events.find(e => e.type === 'save' && e.why === 'light');
  assert.ok(save, 'lighting saves at once');
  run.part = 'yard';
  const kept = JSON.parse(JSON.stringify(keepIsle(run)));
  assert.equal(kept.tale.memory, 1);
  assert.equal(kept.arts.counter, false);
  const back = createRun({ level: 'isle', checkpoint: kept });
  assert.equal(back.tale.memory, 1);
  assert.equal(back.arts.counter, false);
  // The memory is owed: playing on gives it, and with it the art.
  const after = [];
  for (let i = 0; i < 2; i++) after.push(...step(back, {}));
  assert.ok(after.some(e => e.type === 'art' && e.name === 'counter'));
  assert.equal(back.tale.memory, null);
});

test('the third bowl waits for the end of the hunt: "Not while he\'s looking."', () => {
  const run = fresh();
  found(run);
  for (const part of ['meadow', 'forest']) lightIn(run, part);
  assert.equal(run.tale.hunt, 'pending');
  run.part = 'cave';
  // A bowl in another part does not take fire while the hunt is owed or on.
  const refused = tick(run, [{ type: 'light', part: 'cave' }]);
  assert.ok(refused.some(e => e.type === 'say' && e.line === 'notWhileLooking'));
  assert.deepEqual(run.lit, ['meadow', 'forest']);
  assert.equal(run.tale.hunt, 'active', 'the hero left the forest: the hunt began');
  goTo(run, 'hearth');
  assert.equal(run.tale.hunt, 'done');
  lightIn(run, 'cave');
  assert.deepEqual(run.lit, ['meadow', 'forest', 'cave']);
});

test('the hunt begins on leaving the part in any way, in the air too, and survives a reload', () => {
  const run = fresh();
  found(run);
  for (const part of ['meadow', 'shore']) lightIn(run, part);
  assert.equal(run.tale.hunt, 'pending');
  run.hero.air = 5;
  const events = goTo(run, 'yard');
  const hunt = events.find(e => e.type === 'hunt');
  assert.deepEqual([hunt.state, hunt.from, hunt.air], ['active', 'shore', true]);
  run.hero.air = 0;
  const back = createRun({ level: 'isle', checkpoint: JSON.parse(JSON.stringify(keepIsle(run))) });
  assert.equal(back.tale.hunt, 'active');
  const again = step(back, {});
  assert.ok(again.some(e => e.type === 'hunt' && e.state === 'active' && e.again), 'starts again at its start');
});

test('silence: Flick keeps quiet from M3 until four powers and 90 s; with four powers held already, after 90 s', () => {
  for (const early of [false, true]) {
    const run = fresh();
    found(run);
    const order = ['meadow', 'forest', 'cave'];
    for (const [i, part] of order.entries()) {
      if (i === 2) { goTo(run, 'yard'); goTo(run, 'hearth'); }
      lightIn(run, part);
    }
    if (early) win(run, 'dawn');
    assert.ok(silent(run));
    const quietFor = () => { let n = 0; while (silent(run) && n < QUIET * 3) { tick(run); n++; } return n; };
    if (!early) {
      // Ninety seconds pass, but the dawn is not held: still quiet.
      for (let i = 0; i < QUIET + 10; i++) tick(run);
      assert.ok(silent(run));
      win(run, 'dawn');
      const events = tick(run);
      assert.ok(events.some(e => e.type === 'say' && e.line === 'mend'));
    } else {
      const n = quietFor();
      assert.ok(n >= QUIET - 2 && n <= QUIET + 1, `quiet for ${n}`);
    }
    assert.ok(!silent(run));
    assert.ok(run.tale.mended);
  }
});

test('help is offered after the fourth defeat in a row at one guardian, held to take; refused, after three more', () => {
  const run = fresh();
  found(run);
  run.part = 'yard';
  const events = [];
  addGuardian(run, 'trial', { x: run.hero.x, z: run.hero.z - 6 }, events);
  tick(run, events);
  assert.ok(run.tale.entry, 'the fight has an entrance');
  const offers = [];
  for (let i = 1; i <= 7; i++) {
    const got = tick(run, [{ type: 'down', way: 'blow', by: 'guardian' }]);
    if (got.some(e => e.type === 'offerHelp')) offers.push(i);
    // Not answered: the offer runs out, which is a no.
    if (run.tale.offer) for (let t = 0; t <= HELP.open; t++) tick(run);
  }
  assert.deepEqual(offers, [4, 7]);
  // The eighth defeat with a hold of the power key: help taken, two hearts more, the wider counter.
  tick(run, [{ type: 'down', way: 'blow', by: 'guardian' }]);
  tick(run, [{ type: 'down', way: 'blow', by: 'guardian' }]);
  tick(run, [{ type: 'down', way: 'blow', by: 'guardian' }]);
  assert.ok(run.tale.offer, 'offered after ten');
  const max = run.hero.maxHearts;
  // The hold comes with the input, recorded like the jump's.
  step(run, { powerHeld: true });
  assert.equal(run.buttons.powerHeld, true);
  for (let t = 0; t < HELP.hold; t++) tick(run);
  assert.equal(run.help, true);
  assert.equal(run.hero.maxHearts, max + 2);
  // Won: help ends and leaves no mark; the numbers hear the tries and the help.
  const won = tick(run, [{ type: 'awake', name: 'trial' }]);
  const fight = won.find(e => e.type === 'fightWon');
  assert.deepEqual([fight.tries, fight.help], [11, true]);
  assert.equal(run.help, false);
  assert.equal(run.hero.maxHearts, max);
  assert.deepEqual(run.tale.fights, {});
  assert.equal(run.tale.entry, null);
});

test('a refused offer says nothing about it, and help is answered once', () => {
  const run = fresh();
  found(run);
  run.tale.offer = { guard: 'trial', until: 10 };
  const events = [];
  assert.ok(answerHelp(run, false, events));
  assert.ok(!answerHelp(run, true, events));
  assert.ok(!events.some(e => e.type === 'say'));
});

test('after a defeat the hero stands at the fight\'s entrance with all hearts, in under 3 s, and keeps what he won', () => {
  const run = createRun({ level: 'isle', seed: 2 });
  run.powers.spear = true;
  run.cards.push('heart');
  const events = [];
  const entry = { x: run.hero.x, z: run.hero.z };
  addGuardian(run, 'trial', { x: run.hero.x, z: run.hero.z - 8 }, events);
  step(run, {});
  // Walk away from the entrance, then fall.
  for (let i = 0; i < 40; i++) step(run, { x: 1, z: 0 });
  run.hero.hearts = 0;
  run.hero.cause = { way: 'blow', source: 'guardian', tick: run.tick };
  let ticks = 0, retried = false;
  while (!retried && ticks < 600) { retried = step(run, {}).some(e => e.type === 'retry'); ticks++; }
  assert.ok(retried && ticks < 180, `back after ${ticks} ticks`);
  assert.ok(Math.hypot(run.hero.x - entry.x, run.hero.z - entry.z) < .5);
  assert.equal(run.hero.hearts, run.hero.maxHearts);
  assert.ok(run.powers.spear);
  assert.ok(run.cards.includes('heart'));
});

test('the save of the isle goes there and back at every point it is written, in each of the six orders', () => {
  let points = 0;
  for (const order of ORDERS) {
    const run = fresh(7);
    playOrder(run, order, (why, r) => {
      points++;
      const kept = JSON.parse(JSON.stringify(keepIsle(r)));
      const read = readCheckpoint(kept);
      assert.ok(read, `${order.join()} after ${why}`);
      const back = createRun({ level: 'isle', checkpoint: kept });
      const again = keepIsle(back);
      // The part stands as saved; the hero is placed again at its anchor.
      assert.deepEqual(again.tale, kept.tale, why);
      for (const key of ['powers', 'lit', 'arts', 'cards', 'friends', 'world', 'part', 'seed']) assert.deepEqual(again[key], kept[key], `${why} ${key}`);
    });
  }
  assert.ok(points >= 6 * 12, `${points} points`);
});

test('a save whose powers, fires or memories contradict each other is no save', () => {
  const run = fresh(4);
  playOrder(run, ['meadow', 'forest', 'cave', 'shore']);
  const good = JSON.parse(JSON.stringify(keepIsle(run)));
  assert.ok(readCheckpoint(good));
  const bad = [
    s => { s.powers.hammer = false; },                     // the cave burns, the hammer is gone
    s => { s.lit.push('meadow'); },                         // one fire twice
    s => { s.lit = ['meadow', 'temple']; },                 // no such fire
    s => { s.arts.finish = false; },                        // four memories, no finish
    s => { s.tale.hunt = 'pending'; },                      // four fires, the hunt still owed
    s => { s.tale.memory = 2; },                            // a memory owed that is not the last
    s => { s.parts.yard.anchor = { x: 'a' }; },
    s => { s.friends.pip = 'dancing'; },
    s => { s.cards.push('nothing'); },
    s => { s.seed = -1; },
    s => { s.part = 'moon'; },
    s => { s.tale = null; }
  ];
  for (const [i, spoil] of bad.entries()) {
    const save = structuredClone(good);
    spoil(save);
    assert.equal(readCheckpoint(save), null, `spoil ${i}`);
  }
  // Nobody wakes before the fire of his part.
  const early = fresh();
  found(early);
  const save = JSON.parse(JSON.stringify(keepIsle(early)));
  save.friends.odd = 'awake';
  assert.equal(readCheckpoint(save), null);
});

test('after the end the powers come back and the tale stays over', () => {
  const run = fresh();
  playOrder(run, ['meadow', 'cave', 'shore', 'forest']);
  for (const name of Object.keys(run.powers)) run.powers[name] = false;
  finish(run);
  assert.ok(Object.values(run.powers).every(Boolean));
  const back = createRun({ level: 'isle', checkpoint: JSON.parse(JSON.stringify(keepIsle(run))) });
  assert.equal(back.tale.over, true);
  assert.equal(back.tale.phase, 'over');
});

test('the six orders are every order of the last three fires', () => {
  assert.equal(new Set(ORDERS.map(o => o.join())).size, 6);
  for (const order of ORDERS) assert.deepEqual([...order].sort(), [...FIRES].sort());
});

test('after review: a broken world, a gift without its power, the shore lit first or an end with no fires is no save', () => {
  const run = fresh(4);
  playOrder(run, ['meadow', 'forest', 'cave', 'shore']);
  const good = JSON.parse(JSON.stringify(keepIsle(run)));
  for (const spoil of [
    s => { s.world.broken = 12; }, s => { s.world.charred = 'x'; }, s => { s.world.fallen = { 5: 99 }; },
    s => { s.powers.hammer = false; s.lit = ['meadow', 'forest']; s.cards = ['aftershock']; }
  ]) {
    const save = structuredClone(good);
    spoil(save);
    assert.equal(readCheckpoint(save), null);
  }
  const early = fresh();
  found(early);
  assert.ok(!mayLight(early, 'shore'), 'the meadow\'s fire is the first');
  const over = JSON.parse(JSON.stringify(keepIsle(fresh())));
  Object.assign(over.tale, { phase: 'over', over: true });
  for (const name of Object.keys(over.powers)) over.powers[name] = true;
  assert.equal(readCheckpoint(over), null);
});

test('after review: what a part remembers (its story and gates) goes there and back', () => {
  const run = createRun({ level: 'isle', seed: 3 });
  step(run, {});
  run.story.chest = 'open';
  run.gates.door = 'open';
  run.parts.hearth.story = { pip: 2 };
  const back = createRun({ level: 'isle', checkpoint: JSON.parse(JSON.stringify(keepIsle(run))) });
  assert.deepEqual([back.story.chest, back.gates.door], ['open', 'open']);
  assert.deepEqual(back.parts.hearth.story, { pip: 2 });
});

test('after review: help counts in its own fight only, and a fight begins at a safe place', () => {
  const run = fresh();
  found(run);
  run.tale.fights.trial = { defeats: 5, offerAt: 4, help: true };
  const max = run.hero.maxHearts;
  const events = [];
  addGuardian(run, 'trial', { x: run.hero.x, z: run.hero.z - 6 }, events);
  tick(run, events);
  assert.equal(run.help, true);
  assert.equal(run.hero.maxHearts, max + 2);
  assert.deepEqual([run.tale.entry.x, run.tale.entry.z], [run.hero.safe.x, run.hero.safe.z]);
  // Another guardian, without help: off for that fight.
  defineGuardian({ ...TRIAL, name: 'other' });
  run.enemies = [];
  const other = [];
  addGuardian(run, 'other', { x: run.hero.x, z: run.hero.z - 6 }, other);
  tick(run, other);
  assert.equal(run.help, false);
  assert.equal(run.hero.maxHearts, max);
});

test('after review: reading the save changes nothing in the run', () => {
  const a = createRun({ level: 'isle', seed: 2 }), b = createRun({ level: 'isle', seed: 2 });
  keepIsle(a);
  assert.equal(JSON.stringify(a), JSON.stringify(b));
});

test('after the second review: help ends on leaving its fight, and comes back with it', () => {
  const run = fresh();
  found(run);
  run.tale.fights.trial = { defeats: 5, offerAt: 4, help: true };
  const events = [];
  addGuardian(run, 'trial', { x: run.hero.x, z: run.hero.z - 6 }, events);
  tick(run, events);
  assert.equal(run.help, true);
  goTo(run, 'hearth');
  assert.equal(run.help, false);
  assert.equal(run.tale.fights.trial.help, true, 'kept for its return');
});
