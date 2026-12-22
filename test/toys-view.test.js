import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { makeToys } from '../src/view/toys.js';
import { makeEffects } from '../src/view/effects.js';
import { toon, shared } from '../src/view/light.js';
import { LEVELS } from '../src/levels/index.js';
import { SOUNDS } from '../src/sound/effects.js';
import { createRun, step } from '../src/sim.js';
import { apply, indexOf, light, worldOf } from '../src/toys.js';

function picture() {
  const effects = makeEffects(), rig = { shake() {}, kick() {} };
  effects.place({ ground: () => 2 });
  const toys = makeToys({ toon, shared, effects, rig, phone: false }, LEVELS.isle, () => 2);
  return { toys, effects };
}

test('the things of the yard keep to their share of the phone\'s draws: ten at most, and every thing has a slot', () => {
  const { toys } = picture();
  let draws = 0, things = null;
  toys.group.traverse(o => {
    if (o.isMesh) draws++;
    if (o.name === 'toys-things') things = o;
  });
  assert.ok(draws <= 10, `${draws} draws`);
  const slots = new Set(things.geometry.getAttribute('aSlot').array);
  assert.ok(indexOf(LEVELS.isle).things.length < 255);
  for (const [i, thing] of indexOf(LEVELS.isle).things.entries()) if (thing.kind !== 'smoke') assert.ok(slots.has(i), thing.kind);
  assert.ok(things.geometry.getAttribute('position').count / 3 < 60000, 'triangles of all the yard\'s things');
});

test('the picture reads the rules and never writes them: a fire, a fall and a blast drawn change nothing in the run', () => {
  const { toys } = picture();
  const run = createRun({ level: 'isle', seed: 3 });
  worldOf(run);
  const idx = indexOf(LEVELS.isle);
  light(run, idx, 8, -5, { by: 'hero', ox: 17, oz: -10 }, []);
  apply(run, idx.byId.get(9100), 'hammer', { by: 'hero', x: 5, z: 26 }, []);
  apply(run, idx.byId.get(9140), 'sword', { by: 'hero', x: -31, z: 22.5 }, []);
  toys.reset(run);
  for (let i = 0; i < 120; i++) {
    const before = JSON.stringify(run);
    for (const e of step(run, {})) toys.event(e, run);
    const after = JSON.stringify(run);
    toys.update(run, { dt: 1 / 60, mix: .5, time: i / 60 });
    assert.equal(JSON.stringify(run), after);
    assert.notEqual(before, '');
  }
});

test('ten pots broken in a row: no sound comes twice in a row', () => {
  const names = [];
  for (let i = 0; i < 10; i++) names.push([SOUNDS.break.choose({ type: 'break', kind: 'pot', id: 9160 + i })].flat().join('+'));
  for (let i = 1; i < names.length; i++) assert.notEqual(names[i], names[i - 1], names.join(' '));
  const wood = [];
  for (let i = 0; i < 6; i++) wood.push([SOUNDS.break.choose({ type: 'break', kind: 'crate' })].flat().join('+'));
  for (let i = 1; i < wood.length; i++) assert.notEqual(wood[i], wood[i - 1]);
});

void THREE;
