import assert from 'node:assert/strict';
import test from 'node:test';
import { FIGHTS } from '../src/lab/fights.js';
import { BOTS, newMemory } from '../src/lab/bots.js';
import { traveller, travelRun } from '../src/lab/travel.js';
import { choose, createRun, step } from '../src/sim.js';
import { keepIsle } from '../src/story.js';
import { RECIPES, SOUNDS } from '../src/sound/effects.js';
import { BY_PART, belongs } from '../src/sound/places.js';
import { createWhere, LINGER, nearParts } from '../src/sound/where.js';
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

const huntCues = {
  active: 'huntRoar', done: 'huntRoar', begin: ['thunder0', 'huntRoar'], again: 'huntRise',
  take: ['slam', 'huntCrumble'], reach: 'huntRoar', caught: ['slam', 'huntRoar'],
  burnt: ['shadowHurt0', 'fireOut'], beat: ['gust', 'slam'], missed: 'aftershock'
};

function readyForHunt(event, parts) {
  const names = SOUNDS[event.type].choose(event);
  for (const name of [names].flat()) assert.ok(belongs(name, 'isle', parts), name + ' in ' + [...parts]);
}

// Record the synthesizer instructions without a device. Only the tone's attack may differ.
function growlCalls(recipe) {
  const calls = [];
  const draw = recipe.draw(null, {
    tone(type, from, to, at, gain, length, attack) { calls.push({ type, from, to, at, gain, length, attack }); },
    hush(...args) { calls.push({ hush: args }); },
    breath(...args) { calls.push({ breath: args }); }
  });
  Array.from(draw);
  return calls;
}

test('the hunt uses the short recipes only on the isle, leaving the vigil its recordings', () => {
  for (const [state, cue] of Object.entries(huntCues)) assert.deepEqual(SOUNDS.hunt.choose({ state }), cue, state);
  for (const [alias, original] of [['huntRoar', 'shadowRoar'], ['huntRise', 'shadowRise'], ['huntCrumble', 'crumble']]) {
    assert.ok(RECIPES[alias]);
    if (alias === 'huntCrumble') assert.equal(RECIPES[alias], RECIPES[original]);
    else {
      const hand = RECIPES[alias], shadow = RECIPES[original];
      assert.equal(hand.seconds, shadow.seconds);
      assert.equal(hand.rate, shadow.rate);
      const actual = growlCalls(hand), expected = growlCalls(shadow);
      assert.equal(expected[0].attack, expected[0].length * .2);
      assert.ok(actual[0].attack > 0 && actual[0].attack < expected[0].attack);
      expected[0].attack = actual[0].attack;
      assert.deepEqual(actual, expected);
    }
    assert.ok(belongs(original, 'vigil') && !belongs(original, 'isle'));
    assert.ok(!belongs(alias, 'vigil') && !belongs(alias, 'meadow'));
  }
  assert.deepEqual(SOUNDS.roar.choose({}), ['shadowRoar', 'thunder0']);
  assert.equal(SOUNDS.rise.choose({}), 'guardianWake');
  assert.equal(SOUNDS.crumble.choose({}), 'crumble');
});

test('each road of the hunt and the Hearth alone have every cue of the hand and its obstacles', () => {
  for (const part of ['forest', 'cave', 'shore', 'hearth']) {
    const parts = new Set([part]);
    for (const state of Object.keys(huntCues)) readyForHunt({ type: 'hunt', state }, parts);
    for (const kind of ['heavy', 'wood', 'fire']) readyForHunt({ type: 'snag', kind }, parts);
    for (const type of ['slam', 'rumble', 'swept']) readyForHunt({ type }, parts);
  }
});

function pendingHunt(part, x, z, power) {
  const run = createRun({ level: 'isle', seed: 1 });
  run.lit = ['meadow', part];
  Object.assign(run.powers, { spear: true, [power]: true });
  Object.assign(run.arts, { counter: true, plunge: true });
  Object.assign(run.tale, { phase: 'isle', memory: null, hunt: 'pending', huntFrom: part });
  const y = LEVELS.isle.floor(x, z, 300, run).y;
  Object.assign(run.hero, { x, z, y, px: x, pz: z, py: y, top: y, safe: { x, z, y, support: 0 } });
  LEVELS.isle.goTo(run, part, []);
  for (const name of run.lit) run.parts[name].done = true;
  return run;
}

test('the first dive and a loaded hunt can sound before the new frame updates the nearby parts', () => {
  const exits = [['forest', -120.4, -204, 'flame', 1, 0], ['cave', 71.6, -201.5, 'hammer', -1, 0], ['shore', 25.25, -334.5, 'dawn', 0, 1]];
  for (const [part, x, z, power, dx, dz] of exits) {
    const run = pendingHunt(part, x, z, power), where = createWhere(), states = [];
    for (let i = 0; i < 30 && !run.hunt; i++) {
      const before = where(run, LEVELS.isle);
      for (const event of step(run, { x: dx, z: dz })) if (event.type === 'hunt') {
        states.push(event.state);
        readyForHunt(event, before);
      }
    }
    assert.deepEqual(states, ['active', 'begin'], part);
    assert.equal(run.part, part === 'forest' ? part : 'hearth');
    const back = createRun({ level: 'isle', seed: 1, checkpoint: keepIsle(run) });
    const loaded = where(back, LEVELS.isle);
    const events = step(back, {}).filter(e => e.type === 'hunt');
    assert.deepEqual(events.map(e => e.state), ['again', 'active'], part);
    for (const event of events) readyForHunt(event, loaded);

    Object.assign(back.hero, { x: 0, z: -180 });
    back.tick += LINGER * 60 + 1;
    const village = where(back, LEVELS.isle);
    assert.ok(village.has('hearth') && !village.has(part));
    for (const state of ['take', 'burnt', 'done']) readyForHunt({ type: 'hunt', state }, village);
  }
});

test('Orrin after Continue: the terrace alone can play the lesson and the answer', () => {
  const run = pendingHunt('cave', 128, -321, 'hammer');
  run.powers.flame = true;
  run.lit = ['meadow', 'forest', 'cave'];
  run.parts.forest.done = true;
  Object.assign(run.tale, { hunt: 'done', huntFrom: 'forest', memory: 3 });
  const checkpoint = keepIsle(run);
  for (const answer of [false, true]) {
    const r = createRun({ level: 'isle', seed: 1, checkpoint }), where = createWhere(), cues = new Set();
    where(r, LEVELS.isle);
    step(r, {});
    assert.equal(r.story.n, 3);
    const alone = new Set(['terrace']);
    for (let i = 0; i < (LINGER + 3) * 60; i++) {
      const o = r.enemies[0], dx = o.x - r.hero.x, dz = o.z - r.hero.z, d = Math.hypot(dx, dz);
      const input = answer ? { x: d > 1.4 ? dx / d : 0, z: d > 1.4 ? dz / d : 0, strike: i % 20 === 0 } : {};
      for (const e of step(r, input)) {
        if (e.enemyType !== 'orrin' || !['hit', 'strike', 'tell'].includes(e.type)) continue;
        for (const name of [SOUNDS[e.type].choose(e)].flat()) cues.add(name);
      }
    }
    assert.deepEqual(where(r, LEVELS.isle), alone);
    const expected = ['tellRaider', 'strikeRaider'];
    if (answer) expected.push('hitRaider', 'hitSmall', 'hitBig');
    assert.deepEqual(cues, new Set(expected));
    for (const name of cues) assert.ok(belongs(name, 'isle', alone), name);
  }
});
