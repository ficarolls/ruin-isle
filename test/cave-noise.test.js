// The rule of noise (isle-cave plan §2, tests 12-15; task 6.2): a step is quiet, a run, a blow and a ring are loud,
// the blind hear in their own room only, and all of them go to the ring.
import assert from 'node:assert/strict';
import test from 'node:test';
import { step } from '../src/sim.js';
import { apply } from '../src/toys.js';
import { BORE, CRATER, GALLERY, LAKE, roomAt } from '../src/levels/isle/cave/land.js';
import { DOOR_CRYSTAL, NOTES, ROW, SHORE_CRYSTAL } from '../src/levels/isle/cave/toys.js';
import { NOISE, heard, make } from '../src/levels/isle/cave/noise.js';
import { caveRun, walk } from './cave-run.js';

const heroNoises = events => events.filter(e => e.type === 'heard' && e.by === 'hero').map(e => e.r);

test('a walk is silent; a run, a swing, a roll, a landing, wading and the hammer carry as tuned; noise stays in its room', () => {
  // Walking along the gallery: not one noise.
  const run = caveRun({ x: 142, z: -214 });
  const walked = [];
  for (let t = 0; t < 90; t++) walked.push(...heroNoises(step(run, { x: 1, z: 0 })));
  assert.deepEqual(walked, []);
  // The fast run: a pulse of 10 m every 24 ticks.
  const ran = [];
  for (let t = 0; t < 72; t++) ran.push(...heroNoises(step(run, { x: -1, z: 0, run: true })));
  assert.ok(ran.length >= 2 && ran.length <= 4 && ran.every(r => r === NOISE.run), JSON.stringify(ran));
  // A swing of the sword, a roll: 7 m and 6 m.
  const still = caveRun({ x: 150, z: -214 });
  for (let t = 0; t < 30; t++) step(still, {});
  const swing = [];
  for (let t = 0; t < 30; t++) swing.push(...heroNoises(step(still, { strike: t === 0 })));
  assert.deepEqual(swing, [NOISE.swing]);
  const roll = [];
  for (let t = 0; t < 40; t++) roll.push(...heroNoises(step(still, { x: 1, z: 0, dash: t === 0 })));
  assert.ok(roll.includes(NOISE.roll), JSON.stringify(roll));
  // The hammer's swing: 16 m.
  const hammer = caveRun({ x: 150, z: -214 }, { powers: { hammer: true } });
  const blows = [];
  for (let t = 0; t < 160; t++) blows.push(...heroNoises(step(hammer, { strike: t % 16 === 0 && t < 80 })));
  assert.ok(blows.includes(NOISE.hammer), JSON.stringify(blows));
  // Wading the ford: 4 m pulses.
  const wade = caveRun({ x: 150, z: -263.2 });
  const waded = [];
  for (let t = 0; t < 60; t++) waded.push(...heroNoises(step(wade, { x: 0, z: -1 })));
  assert.ok(waded.length >= 1 && waded.every(r => r === NOISE.wade), JSON.stringify(waded));
  // A noise has its room, and none out of doors; rooms are bands of height too.
  assert.equal(roomAt(150, -214, GALLERY.y), 'gallery');
  assert.equal(roomAt(BORE.x0 + 2, -214, BORE.y), 'gallery');
  assert.equal(roomAt(CRATER.x, CRATER.z, CRATER.floor), 'crater');
  assert.equal(roomAt(150, -270, LAKE.y + 50), null);
  assert.equal(roomAt(90, -200, 8), null);
  const room = caveRun({ x: 150, z: -214 });
  step(room, {});
  make(room, { id: 77, x: 160, z: -214, y: GALLERY.y, r: 30 });
  step(room, {});
  assert.ok(heard(room, { id: 1, x: 165, z: -214, y: GALLERY.y }));
  assert.equal(heard(room, { id: 1, x: CRATER.x, z: CRATER.z, y: CRATER.floor }), null, 'the crater hears nothing of the gallery');
});

test('everyone went to the ring: a crystal rung draws every awake blind foe in hearing; louder wins, then nearer, then the lower id', () => {
  const run = caveRun({ x: 148, z: -214 });
  // The gallery's flock wakes when the hero is in the gallery: put them awake (as if a noise had woken them).
  for (let t = 0; t < 2; t++) step(run, {});
  const flock = run.enemies.filter(e => e.type === 'ringer');
  assert.equal(flock.length, 3);
  // The crystal at the gallery's door rings: 14 m round it. The ringers in reach hear it the next tick and go to it.
  const crystal = DOOR_CRYSTAL;
  apply(run, crystal, 'sword', { by: 'hero', x: run.hero.x, z: run.hero.z }, []);
  const events = [];
  // The ring event comes from the toys' own phase in the sim: ring it through a tick.
  run.story.ears.noise.push({ id: crystal.id, x: crystal.x, z: crystal.z, y: crystal.y, r: crystal.call, by: null, room: 'gallery', tick: run.tick });
  events.push(...step(run, {}));
  step(run, {});
  for (const e of flock) {
    const inReach = Math.hypot(e.x - crystal.x, e.z - crystal.z) <= crystal.call;
    if (inReach) assert.deepEqual(e.ears?.at && { x: e.ears.at.x, z: e.ears.at.z }, { x: crystal.x, z: crystal.z }, `ringer ${e.id}`);
  }
  assert.ok(flock.some(e => e.ears?.at), 'at least one heard it');
  // The order of what is heard.
  const order = caveRun({ x: 150, z: -214 });
  step(order, {});
  const foe = { id: 9, x: 160, z: -214, y: GALLERY.y };
  const t = order.tick;
  order.story.ears.noise = [
    { id: 5, x: 150, z: -214, y: 12, r: 14, room: 'gallery', tick: t - 1 },     // 4 m to spare
    { id: 6, x: 166, z: -214, y: 12, r: 12, room: 'gallery', tick: t - 1 }      // 6 m to spare: louder here
  ];
  assert.equal(heard(order, foe).id, 6);
  order.story.ears.noise = [
    { id: 5, x: 154, z: -214, y: 12, r: 12, room: 'gallery', tick: t - 1 },     // 6 m, 6 m to spare
    { id: 6, x: 163, z: -214, y: 12, r: 9, room: 'gallery', tick: t - 1 }       // 3 m, 6 m to spare: nearer
  ];
  assert.equal(heard(order, foe).id, 6);
  order.story.ears.noise = [
    { id: 8, x: 156, z: -214, y: 12, r: 10, room: 'gallery', tick: t - 1 },
    { id: 7, x: 164, z: -214, y: 12, r: 10, room: 'gallery', tick: t - 1 }      // the same: the lower id
  ];
  assert.equal(heard(order, foe).id, 7);
  // Never what was made this very tick; never its own.
  order.story.ears.noise = [{ id: 9, x: 160, z: -214, y: 12, r: 10, room: 'gallery', tick: t - 1, by: 9 }, { id: 3, x: 160, z: -214, y: 12, r: 10, room: 'gallery', tick: t }];
  assert.equal(heard(order, foe), null);
  void events;
});

test('a silent hero is lost after 60 ticks and searched for 180; the flock goes back to its roost; cries never feed themselves', () => {
  const run = caveRun({ x: 156, z: -214 });
  step(run, {});
  // One loud noise of the hero under the roost, then silence.
  run.story.ears.noise.push({ id: 0, x: 156, z: -214, y: 12, r: 10, by: 'hero', room: 'gallery', tick: run.tick });
  const cries = [];
  let lost = null, home = null;
  for (let t = 0; t < 900; t++) {
    for (const e of step(run, {})) if (e.type === 'tell' && e.move === 'cry') cries.push(t);
    const flock = run.enemies.filter(e => e.type === 'ringer' && e.hp > 0);
    if (lost === null && flock.every(e => !e.ears?.at) && t > 5) lost = t;
    if (home === null && lost !== null && flock.every(e => e.state === 'roost')) home = t;
  }
  assert.ok(lost !== null && lost <= NOISE.fresh + 4, `lost at ${lost}`);
  assert.ok(home !== null, 'the flock went home');
  assert.ok(home >= lost, 'searched first');
  assert.ok(cries.length <= 3, `${cries.length} cries`);
});

test('crystal notes: each crystal of the cave has its note; a tune of eight strikes replays the same, call by call', () => {
  for (const c of [...ROW, DOOR_CRYSTAL, SHORE_CRYSTAL]) assert.ok(Number.isInteger(c.note) && c.note >= 0 && c.note < NOTES, `${c.id}`);
  assert.ok(new Set(ROW.map(c => c.note)).size >= 4, 'a phrase, not one note');
  const play = () => {
    const run = caveRun({ x: 124, z: -214 });
    const notes = [];
    for (let i = 0; i < 8; i++) {
      const c = ROW[i % ROW.length], events = [];
      apply(run, c, 'sword', { by: 'hero', x: run.hero.x, z: run.hero.z }, events);
      notes.push(...events.filter(e => e.type === 'ring').map(e => e.note));
      step(run, {});
    }
    return notes;
  };
  const a = play(), b = play();
  assert.equal(a.length, 8);
  assert.deepEqual(a, b);
});
