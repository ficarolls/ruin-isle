import assert from 'node:assert/strict';
import test from 'node:test';
import { FIGHTS } from '../src/lab/fights.js';
import { BOTS, newMemory } from '../src/lab/bots.js';
import { traveller, travelRun } from '../src/lab/travel.js';
import { choose, step } from '../src/sim.js';
import { SOUNDS } from '../src/sound/effects.js';
import { BY_PART, belongs } from '../src/sound/places.js';
import { createWhere, nearParts } from '../src/sound/where.js';
import { LEVELS } from '../src/levels/index.js';

// The isle keeps its sounds by part (places.js ISLE_PARTS, where.js). Every part's bots play here; each cue the game
// asks for must be one the isle may hold at that moment, with the parts the hero is in or near: else it would be
// silent there. Two kinds of gap: a sound the isle never loads, and one its part lists leave out where it is played.
function gapsOf(run, drive, limit, done) {
  const where = createWhere(), gaps = new Map();
  let events = [];
  for (let i = 0; i < limit && run.status !== 'down' && !done?.(run, events); i++) {
    const order = drive(run);
    events = run.status === 'choosing' ? choose(run, order.choose) : step(run, order);
    const parts = where(run, LEVELS[run.level], BY_PART.has(run.level));
    for (const e of events) {
      const sound = SOUNDS[e.type];
      if (!sound || e.type === 'flash') continue;
      for (const name of [sound.choose(e)].flat().filter(n => typeof n === 'string')) {
        const why = !belongs(name, run.level) ? 'not on the isle' : !belongs(name, run.level, parts) ? `not in ${[...parts].join('+')}` : null;
        if (why) gaps.set(`${name} in ${run.part}: ${why}`, (gaps.get(`${name} in ${run.part}: ${why}`) ?? 0) + 1);
      }
    }
  }
  return gaps;
}

const PARTS_FIGHTS = Object.keys(FIGHTS).filter(name => /^(forest|antler|cave|listener|shore|tide|isle-|watcher)/.test(name));

test('every cue the isle\'s parts play is loaded where it is played', () => {
  const all = new Map();
  for (const name of PARTS_FIGHTS) {
    const fight = FIGHTS[name], run = fight.setup({ seed: 1 }), memory = newMemory(1);
    for (const [gap, n] of gapsOf(run, r => BOTS.careful(r, memory), Math.min(fight.limit ?? 2520, 3 * 3600), fight.win)) all.set(gap, n);
  }
  const order = ['meadow', 'hearth', 'hearth-roofs'], run = travelRun(1), player = traveller(order), memory = newMemory(1);
  for (const [gap, n] of gapsOf(run, r => player(r, memory), 5 * 3600, () => memory.entry >= order.length)) all.set(gap, n);
  assert.deepEqual([...all.keys()], [], 'cues played where their sound is not loaded');
});

test('near is wider ahead of a fast hero, and the court and a cold fire are parts of their own', () => {
  const isle = LEVELS.isle;
  assert.ok(nearParts(isle, 0, -23).has('court'), 'at the court');
  assert.ok(!nearParts(isle, -12, 86).has('court'), 'not from the isle\'s start, standing');
  assert.ok(nearParts(isle, -12, 86, 0, -14).has('court'), 'but gliding towards it at 14 m/s (5 s ahead)');
  const fire = isle.parts.find(p => p.name === 'meadow').fire;
  assert.ok(nearParts(isle, fire.x, fire.z).has('fire'), 'by the meadow\'s cold bowl');
  assert.ok(!nearParts(isle, fire.x, fire.z, 0, 0, ['meadow']).has('fire'), 'not once it burns');
});

test('a part he leaves stays near for a while; a warp starts with no speed', () => {
  const isle = LEVELS.isle, where = createWhere(), run = { level: 'isle', tick: 0, hero: { x: 0, z: -23 }, lit: [] };
  assert.ok(where(run, isle).has('court'));
  Object.assign(run, { tick: 60 });
  Object.assign(run.hero, { x: -168, z: -226 });                // a warp to the forest's fire
  const after = where(run, isle);
  assert.ok(after.has('forest') && after.has('court'), 'the court lingers after the warp');
  Object.assign(run, { tick: 60 + 21 * 60 });
  assert.ok(!where(run, isle).has('court'), 'and is gone 20 s later');
});

test('the Hearth can sound a fall, a broken loaf and the shut bridge without the forest', () => {
  const hearth = new Set(['hearth']);
  for (const event of [{ type: 'warmCatch' }, { type: 'cloakHint' }, { type: 'break', kind: 'loaf' }]) {
    const name = SOUNDS[event.type].choose(event);
    assert.ok(belongs(name, 'isle', hearth), `${event.type}: ${name}`);
  }
  // Both loaf takes and the knock must be ready even when no forest sounds linger.
  for (const name of ['toyLeaves0', 'toyLeaves1', 'toyKnock0']) assert.ok(belongs(name, 'isle', hearth), name);
});

// A cannon and a falling column can both bring a guardian to its knees. Neither
// place can count on the forest or any other part still being in earshot.
for (const [part, events] of Object.entries({
  cave: [{ type: 'spark', kind: 'column' }, { type: 'echoFlat' }, { type: 'kneel' }],
  shore: [{ type: 'spark', kind: 'cannon' }, { type: 'hiss', kind: 'cannon' }, { type: 'shot' },
    { type: 'blast', source: 'cannon' }, { type: 'kneel' }]
})) {
  test(`the ${part} alone loads every sound of its guardian's heavy hit`, () => {
    const here = new Set([part]), missing = [];
    for (const event of events) {
      for (const name of [SOUNDS[event.type].choose(event)].flat()) {
        if (!belongs(name, 'isle', here)) missing.push(`${event.type}: ${name}`);
      }
    }
    assert.deepEqual(missing, []);
  });
}
