import test from 'node:test';
import assert from 'node:assert/strict';
import { floor } from '../src/levels/ground.js';
import { root, barriers, bridgeWalls } from '../src/levels/summit/bridge.js';
import { LEVELS } from '../src/levels/index.js';
import { createRun, readCheckpoint, step } from '../src/sim.js';
import { endMemory, keepIsle, talePhase } from '../src/story.js';
import { landing, spans } from '../src/levels/summit/route.js';
import { seats } from '../src/levels/summit/index.js';

const reload = run => {
  const checkpoint = JSON.parse(JSON.stringify(keepIsle(run)));
  assert.ok(readCheckpoint(checkpoint));
  return createRun({ checkpoint });
};
function lit(order = ['forest', 'shore', 'cave']) {
  const r = createRun({ level: 'isle', seed: 7 });
  r.tale.phase = 'isle';
  for (const part of ['meadow', ...order]) {
    talePhase(r, [{ type: 'light', part }]);
    if (r.lit.length < 4) endMemory(r);
    if (r.lit.length === 2) r.tale.hunt = 'done';
  }
  return r;
}
function approach(r) {
  LEVELS.isle.goTo(r, 'hearth', []);
  r.parts.hearth.anchor = { ...landing, y: LEVELS.isle.land(landing.x, landing.z) };
  return reload(r);
}
function walk(r, z, count) {
  for (let i = 0; i < count; i++) step(r, { x: 0, z });
}
function cross(r) {
  walk(r, -1, 58);
  assert.equal(LEVELS.isle.actWord(r), 'Cross');
  step(r, { power: true });
  assert.equal(r.level, 'summit');
  assert.equal(r.stepName, 'camp');
}
test('sixOrdersAfterCage', () => {
  const regions = ['forest', 'shore', 'cave'];
  for (const a of regions) for (const b of regions) if (a !== b) {
    const order = [a, b, regions.find(p => p !== a && p !== b)];
    const r = lit(order);
    LEVELS.isle.goTo(r, order[2], []);
    r.parts[r.part].anchor = LEVELS.isle.fireAt(r, r.part);
    const loaded = reload(r);
    assert.equal(spans(loaded), 3);
    step(loaded);
    assert.equal(loaded.story.n, 4);
    for (let i = 0; i < 120 && loaded.part === 'terrace'; i++) step(loaded, { powerHeld: true });
    assert.equal(loaded.part, order[2]);
    assert.equal(spans(loaded), 4);
    cross(approach(loaded));
  }
});
test('turnBackAndReenter', () => {
  const r = lit();
  endMemory(r);
  r.tale.clock = r.tale.quietUntil;
  r.friends.pip = 'helped';
  r.world.broken = [1002];
  const a = approach(r);
  cross(a);
  const noAnchor = keepIsle(a);
  noAnchor.parts.hearth.anchor = null;
  const without = createRun({ checkpoint: noAnchor });
  walk(without, 1, 40);
  assert.equal(without.part, 'hearth');
  assert.ok(Math.abs(without.hero.z - landing.z) < 1);
  const b = reload(a);
  assert.equal(b.level, 'summit');
  walk(b, -1, 120);
  assert.ok(b.hero.z < 99);
  walk(b, 1, 156);
  assert.equal(b.part, 'hearth');
  assert.equal(b.tale.phase, 'bridge');
  assert.equal(b.friends.pip, 'helped');
  assert.deepEqual(b.world.broken, [1002]);
  assert.equal(b.parts.summit, undefined);
  const c = reload(b);
  assert.equal(c.level, 'isle');
  cross(c);
  assert.ok(Math.abs(b.hero.z - landing.z) < 1);
});

import { FIGHTS } from '../src/lab/fights.js';
import { LAB_BOTS, newMemory } from '../src/lab/bots.js';
import { createRecorder, replay } from '../src/lab/record.js';
import { beat, consent, warning } from '../src/levels/summit/choice.js';
import { heartsOf, firesOf } from '../src/arsenal.js';
import { dropPresses } from '../src/sim.js';
import { taviLook } from '../src/view/arms.js';
import { createStream } from '../src/view/stages/isle/stream.js';

function bridge() {
  const r = lit(['forest', 'cave', 'shore']);
  endMemory(r);
  r.friends.nib = 'gone';
  r.tale.clock = r.tale.quietUntil;
  r.stepName = 'free';
  r.story.bowl = 'lit';
  LEVELS.isle.goTo(r, 'hearth', []);
  r.parts.hearth.anchor = { x: -58, z: -247, y: LEVELS.isle.land(-58, -247) };
  return reload(r);
}
function camp() {
  const r = bridge();
  cross(r);
  return r;
}
function fromStep(step, n = 0) {
  const checkpoint = keepIsle(camp());
  checkpoint.tale.phase = 'temple';
  checkpoint.tale.mended = true;
  checkpoint.tale.quietUntil = null;
  checkpoint.parts.summit.step = step;
  checkpoint.parts.summit.story.n = n;
  assert.ok(readCheckpoint(checkpoint));
  return createRun({ checkpoint });
}
function press(r, ticks = 60, play = input => step(r, input)) {
  play({});
  for (let i = 0; i < ticks; i++) play({ power: !i, powerHeld: true });
}

test('earlyFlightAndSilence', () => {
  const a = lit();
  endMemory(a);
  const r = approach(a);
  cross(r);
  for (let i = 0; i < 250; i++) step(r, { z: -1, run: true, power: true, powerHeld: true });
  assert.ok(!warning(r) && !consent(r));
  r.tale.clock = r.tale.quietUntil;
  step(r);
  assert.ok(warning(r));
  for (let i = 0; i < 60; i++) {
    assert.ok(!consent(r));
    assert.ok(!step(r, { power: true, powerHeld: true }).some(e => e.line === 'bridgeLast'));
  }
  assert.equal(beat(r), 'camp');
  assert.ok(!warning(reload(r)));
  step(r);
  assert.ok(consent(r));
  step(r, { power: true });
  assert.equal(beat(r), 'wave1');
});

test('campZeroTwoFour', () => {
  for (const count of [0, 2, 4]) {
    const r = camp();
    const names = ['odd', 'pip', 'dorn', 'mirel'].slice(0, count);
    for (const name of names) r.friends[name] = 'helped';
    step(r);
    for (let i = 0; i < 4; i++) {
      Object.assign(r.hero, { x: -6 + i * 1.6, z: 96 });
      step(r);
    }
    assert.deepEqual(reload(r).story.met, count ? names : ['alone']);
  }
});

test('campApproach reaches each speaker first by walking from the Hearth', () => {
  for (const target of seats) {
    const r = bridge(), lines = [];
    for (const { name } of seats) r.friends[name] = 'helped';
    cross(r);
    function move(input) {
      for (const e of step(r, input)) if (e.type === 'say' && /^bridge(Odd|Pip|Dorn|Mirel|Alone)$/.test(e.line)) lines.push(e.line);
    }
    // Approach along the seat's axis, before the neighbours' talk radii overlap.
    for (let i = 0; i < 100 && r.hero.x > target.x; i++) move({ x: -1 });
    for (let visit = 0; visit < 2; visit++) {
      for (let i = 0; i < 160 && r.hero.z > target.z + 1.7; i++) move({ z: -1 });
      assert.ok(Math.hypot(r.hero.x - target.x, r.hero.z - target.z) < 2, target.name);
      for (let i = 0; i < 20; i++) move({ z: 1 });
    }
    assert.deepEqual(r.story.met, [target.name]);
    assert.deepEqual(lines, ['bridge' + target.name[0].toUpperCase() + target.name.slice(1)]);
  }
});

test('lanternWaitAndSkip', () => {
  const r = fromStep('lantern'), clock = r.tale.clock, tick = r.tick;
  let said = 0;
  for (let i = 0; i < 1900; i++) said += step(r, { powerHeld: true }).filter(e => e.line === 'lanternWait').length;
  assert.equal(said, 1);
  assert.equal(r.tale.clock, clock);
  assert.equal(r.tick, tick);
  assert.equal(beat(r), 'lantern');
  press(r);
  assert.equal(beat(r), 'crown');
  for (let i = 0; i < 100; i++) step(r, { powerHeld: true });
  assert.equal(beat(r), 'crown');
  press(r);
  assert.equal(beat(r), 'ascent');
});

test('fourFreshHolds', () => {
  const r = fromStep('let'), record = createRecorder(r);
  const play = input => record.order(r, input, step(r, input));
  press(r, 59, play);
  dropPresses(r);
  record.sync();
  play({ powerHeld: true });
  assert.equal(r.story.n, 0);
  for (let n = 1; n <= 4; n++) {
    press(r, 120, play);
    assert.equal(r.story.n, n);
    const back = reload(r);
    for (let i = 0; i < 65; i++) step(back, { power: true, powerHeld: true });
    assert.equal(back.story.n, n);
  }
  for (let i = 0; i < 200; i++) play({});
  assert.equal(beat(r), 'dawn');
  assert.ok(replay(record.take()).same);
});

test('handsHudAndStems', () => {
  for (let n = 0; n <= 4; n++) {
    const r = fromStep('let', n), pose = taviLook(r);
    assert.equal(firesOf(r).burning.filter(Boolean).length, 4 - n);
    assert.equal(pose.back.hammer, n === 0);
    assert.equal(pose.back.spear, n < 4);
    assert.equal(pose.sun > 0, n < 2);
    assert.equal(pose.burning, n < 3);
    assert.equal(pose.stage, 4 - n);
  }
});

test('reloadEveryBeat', async () => {
  for (const name of ['wave1', 'wave2', 'king', 'lantern', 'crown', 'ascent', 'halden', 'let', 'dawn', 'epilogue', 'credits']) {
    const r = fromStep(name, ['dawn', 'epilogue', 'credits'].includes(name) ? 4 : 0);
    const next = reload(r);
    assert.equal(beat(next), name);
    assert.equal(next.level, ['epilogue', 'credits'].includes(name) ? 'isle' : 'summit');
    assert.equal(next.hero.y, LEVELS[next.level].land(next.hero.x, next.hero.z));
    const bad = keepIsle(r);
    bad.parts.summit.story.n = 5;
    assert.equal(readCheckpoint(bad), null);
  }
  const clean = camp();
  walk(clean, -1, 125);
  for (const mode of ['late', 'fail', 'obsolete']) {
    let finish, fail, shown = null;
    const stream = createStream({ settle: 0, load: () => new Promise((resolve, reject) => { finish = resolve; fail = reject; }),
      show: name => { shown = name; }, drop() {}, fail() {} });
    stream.want('hearth', 0);
    stream.update(1);
    await Promise.resolve();
    const r = camp();
    walk(r, -1, 75);
    if (mode === 'obsolete') stream.want('meadow', 2);
    if (mode === 'fail') fail(new Error('offline')); else finish({});
    await new Promise(resolve => setImmediate(resolve));
    walk(r, -1, 50);
    assert.deepEqual(r.hero, clean.hero);
    if (mode !== 'late') assert.notEqual(shown, 'hearth');
    stream.dispose();
  }
});

test('dawnCreditsAndContinue', () => {
  const r = fromStep('dawn', 4);
  press(r);
  assert.equal(beat(r), 'epilogue');
  press(r);
  assert.equal(beat(r), 'credits');
  const c = reload(r);
  press(c);
  assert.equal(c.level, 'isle');
  assert.equal(c.part, 'meadow');
  assert.equal(c.stepName, 'free');
  assert.equal(c.hero.y, 46);
  assert.ok(c.tale.over && !c.parts.summit);
  assert.ok(firesOf(c).burning.every(Boolean));
  assert.equal(reload(c).stepName, 'free');
});

test('fourKeepersNoFolk', () => {
  const r = bridge(), m = newMemory(7), visits = [], helpers = new Set();
  let afterKing;
  for (let i = 0; i < 24000 && !r.tale.over; i++) {
    const old = beat(r);
    const events = step(r, LAB_BOTS.summitWalker(r, m));
    for (const e of events) if (e.type === 'aid') helpers.add(e.name);
    if (old === beat(r)) continue;
    if (beat(r) === 'lantern') afterKing = r.hero.hearts;
    if (beat(r) === 'ascent') assert.equal(r.hero.hearts, afterKing);
    if (!['king', 'halden'].includes(beat(r))) continue;
    const name = beat(r);
    visits.push(name);
    if (name === 'king') assert.equal(r.hero.hearts, 9);
    if (name === 'halden') {
      assert.ok(afterKing > 0 && afterKing < 9);
      assert.equal(r.hero.hearts, afterKing);
    }
    const bench = FIGHTS['summit-' + name].setup({ seed: 7 });
    const retry = reload(r);
    retry.hero.hearts = 0;
    retry.status = 'down';
    retry.downTick = retry.tuning.stage.retry - 1;
    step(retry);
    for (const a of [r, reload(r), bench, retry]) {
      assert.equal(a.hero.maxHearts, 9);
      assert.equal(heartsOf(a, false), 9);
      if (a !== r) assert.equal(a.hero.hearts, 9);
      assert.equal(a.charge, 1);
      assert.deepEqual(a.cards, []);
      assert.ok(!a.help && !a.tale.offer && a.friends.nib === 'gone');
      assert.ok(Object.values(a.friends).every(v => v !== 'helped'));
    }
    walk(bench, 0, 8);
    assert.equal(bench.hero.hearts, 9);
  }
  assert.deepEqual(visits, ['king', 'halden']);
  assert.equal(r.stepName, 'free');
  assert.deepEqual(helpers, new Set(['watcher', 'antler', 'tide', 'listener', 'latch']));
});

test('allFriendSubsets', () => {
  const folk = ['odd', 'pip', 'dorn', 'mirel'];
  const waves = ['wave1', 'wave2'].map(name => keepIsle(fromStep(name)));
  for (let mask = 0; mask < 16; mask++) {
    const invited = folk.filter((_, i) => mask & (1 << i)), seen = [];
    for (const save of waves) {
      const r = createRun({ checkpoint: structuredClone(save) });
      for (const name of invited) r.friends[name] = 'helped';
      for (let i = 0; i < 185; i++) {
        for (const event of step(r)) if (event.type === 'aid' && folk.includes(event.name)) seen.push(event.name);
      }
      if (r.stepName === 'wave2') {
        r.enemies = [];
        r.marks = [];
        r.hero.z = 30;
        for (const event of step(r)) if (event.type === 'aid' && folk.includes(event.name)) seen.push(event.name);
      }
    }
    assert.deepEqual(seen.sort(), invited.sort());
  }
});

test('crowdCapAndEscape', () => {
  const r = fromStep('wave1'), m = newMemory(7);
  for (const name of ['odd', 'pip', 'dorn', 'mirel']) r.friends[name] = 'helped';
  const events = [], peak = { wave1: 0, wave2: 0 };
  for (let i = 0; i < 3000 && r.stepName !== 'king'; i++) {
    const wave = r.stepName;
    for (const e of step(r, LAB_BOTS.summitWalker(r, m))) if (e.type === 'aid') events.push(wave + '/' + e.name);
    peak[wave] = Math.max(peak[wave], r.enemies.length);
    assert.ok(r.enemies.filter(e => e.state === 'tell').length <= 2);
  }
  assert.deepEqual(peak, { wave1: 12, wave2: 22 });
  assert.equal(r.stepName, 'king');
  assert.equal(new Set(events).size, events.length);
  assert.deepEqual(new Set(events.map(s => s.split('/')[1])), new Set(['odd', 'pip', 'dorn', 'mirel', 'antler', 'tide', 'listener', 'watcher', 'latch']));
});

test('Antler spans a real break and a fall returns to the nearest stone', () => {
  const r = camp(), m = newMemory(7);
  assert.equal(floor(r, 0, 79, 0), null);
  let acts = 0;
  for (let i = 0; i < 360 && r.hero.z > 79.5; i++) {
    acts += step(r, LAB_BOTS.summitWalker(r, m)).filter(a => a.type === 'aid' && a.name === 'antler').length;
  }
  assert.equal(acts, 1);
  assert.equal(r.hero.on, root.id);
  assert.equal(floor(r, 2.6, 79, 0), null);
  assert.equal(floor(r, 0, 79, 0).id, root.id);
  for (let i = 0; i < 260; i++) {
    if (step(r, { x: 1 }).some(e => e.type === 'back')) break;
  }
  assert.equal(r.hero.hearts, 8);
  assert.equal(r.hero.x, 0);
  assert.ok(r.hero.z === 83 || r.hero.z === 75);
  assert.equal(floor(r, r.hero.x, r.hero.z, 0).id, 0);
  walk(r, -1, 110);
  assert.equal(r.stepName, 'wave1');
  assert.ok(r.story.started);
});

test('The two doors hold against jumps and rolls and the central shortcut belongs to Dorn', () => {
  for (const [name, block] of [['wave1', barriers.door], ['wave2', barriers.leaf]]) {
    for (const x of [0, -3, 3]) {
      const r = fromStep(name);
      Object.assign(r.hero, { x, z: block.z + 2 });
      for (let i = 0; i < 54; i++) {
        step(r, { z: -1, jump: i === 1, dash: i === 10, run: true });
        assert.ok(r.hero.z > block.z);
      }
      assert.equal(r.stepName, name);
    }
  }
  for (const dorn of [false, true]) {
    const r = fromStep('wave2');
    if (dorn) r.friends.dorn = 'helped';
    assert.ok(bridgeWalls(r).includes(barriers.stone));
    step(r);
    assert.ok(bridgeWalls(r).includes(barriers.stone));
    walk(r, 0, 31);
    assert.ok(!bridgeWalls(r).includes(barriers.stone));
    assert.ok(bridgeWalls(r).includes(barriers.rubble));
    assert.ok(bridgeWalls(r).includes(barriers.leaf));
    r.enemies = [];
    r.marks = [];
    r.hero.z = 30;
    walk(r, -1, 115);
    assert.equal(bridgeWalls(r).includes(barriers.rubble), !dorn);
    if (dorn) assert.ok(r.hero.z < 20);
    else {
      assert.ok(r.hero.z > 21);
      for (let i = 0; i < 32; i++) step(r, { x: -1 });
      walk(r, -1, 55);
      assert.equal(r.stepName, 'king');
    }
  }
});

test('Two friends, the inside latch and both wave retries use one action per encounter', () => {
  const r = fromStep('wave1'), m = newMemory(7);
  Object.assign(r.friends, { nib: 'awake', pip: 'helped', mirel: 'helped' });
  const actions = [];
  for (let i = 0; i < 4200 && r.stepName !== 'king'; i++) {
    const name = r.stepName;
    const events = step(r, LAB_BOTS.summitWalker(r, m));
    for (const a of events.filter(a => a.type === 'aid')) actions.push(name + '/' + a.name);
    if (!events.some(e => e.type === 'aid' && ['pip', 'mirel'].includes(e.name))) continue;
    const copy = reload(r);
    assert.equal(copy.stepName, name);
    assert.deepEqual(copy.story.assists, {});
    step(copy);
    assert.ok(copy.story.started);
    copy.hero.hearts = 0;
    step(copy);
    assert.equal(copy.status, 'down');
    copy.downTick = copy.tuning.stage.retry - 1;
    step(copy);
    assert.equal(copy.stepName, name);
    assert.equal(copy.hero.hearts, 9);
    const names = [];
    for (let t = 0; t < 210; t++) for (const e of step(copy)) if (e.type === 'aid') names.push(e.name);
    assert.equal(names.filter(n => n === (name === 'wave1' ? 'pip' : 'mirel')).length, 1);
  }
  assert.equal(r.stepName, 'king');
  assert.equal(r.story.nib, false);
  assert.equal(new Set(actions).size, actions.length);
  for (const key of ['wave1/door', 'wave1/pip', 'wave2/mirel', 'wave2/watcher']) assert.ok(actions.includes(key), key);
  assert.ok(!actions.includes('wave1/latch'));
});

test('A closed latch has a timed fallback and an open door never spends the rescue', () => {
  for (const [nib, key, delay] of [['gone', 'latch', 60], ['awake', 'door', 18]]) {
    const r = fromStep('wave1');
    r.friends.nib = nib;
    step(r);
    r.enemies = [];
    r.marks = [];
    r.hero.z = 56;
    assert.deepEqual(step(r).filter(e => e.type === 'aid').map(e => e.name), [key]);
    walk(r, 0, delay - 1);
    assert.ok(bridgeWalls(r).includes(barriers.door));
    step(r);
    assert.ok(!bridgeWalls(r).includes(barriers.door));
    assert.equal(r.story.nib, false);
    walk(r, -1, 73);
    assert.equal(r.stepName, 'wave2');
    const next = reload(r);
    assert.equal(next.friends.nib, nib);
    assert.equal(next.story.nib, false);
    assert.ok(!step(next).some(e => e.type === 'aid' && e.name === key));
  }
});

import { createIsle } from '../src/app/isle.js';
import { createCaptions } from '../src/app/captions.js';

test('lanternFarewell keeps the story and stops combat, falls and saved banter through Continue', t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const voices = [], captions = createCaptions();
  const ui = { 'fall-card': { dataset: {}, classList: { remove() {} } }, 'fall-line': {}, 'fall-name': {}, 'fall-art': {} };
  const page = createIsle({ ui, storage: () => null, settings: () => ({ flick: 'often' }), captions,
    cue(e) { if (e.type === 'voice') voices.push(e.who); } });
  const r = fromStep('lantern');
  page.start(r);
  press(r, 59, input => page.events(step(r, input), r));
  page.events([{ type: 'offerHelp' }], r);
  assert.deepEqual(page.talk.owed(), ['lanternOpen', 'help']);
  page.events(step(r, { powerHeld: true }), r);
  page.events(step(r), r);
  assert.deepEqual(page.talk.owed(), ['lanternOpen', 'lanternBye']);
  captions.advance(6);
  page.tick(r, 1 / 60);
  assert.equal(page.talk.current.id, 'lanternBye');
  assert.deepEqual(voices, ['flick']);
  captions.advance(6);
  const h = fromStep('halden');
  page.events([{ type: 'down', way: 'hit', by: 'teacher' }], h);
  assert.equal(ui['fall-line'].hidden, true);
  assert.ok(ui['fall-name'].textContent);
  for (const name of ['ascent', 'halden', 'let', 'dawn', 'epilogue', 'credits']) {
    const run = reload(fromStep(name, ['dawn', 'epilogue', 'credits'].includes(name) ? 4 : 0));
    page.save.owed = ['bridgeMe', 'teacherPrettier'];
    page.start(run);
    assert.deepEqual(page.talk.owed(), ['teacherPrettier']);
    captions.advance(8);
    run.hero.hearts = 1;
    for (const type of ['counter', 'hurt', 'retry', 'offerHelp', 'back']) {
      page.events([{ type }], run);
      page.tick(run, 1 / 60);
      assert.equal(page.talk.current, null, name + ' ' + type);
    }
  }
  assert.deepEqual(voices, ['flick']);
  page.events([{ type: 'counter' }], fromStep('king'));
  assert.equal(page.talk.current.id, 'counter');
});

test('dawnQuestion before We take turns belongs to a present speaker, then Flick returns', () => {
  for (const pip of [false, true]) {
    const r = fromStep('epilogue', 4);
    if (pip) r.friends.pip = 'helped';
    const page = createIsle({ ui: {}, storage: () => null, settings: () => ({ flick: 'often' }) });
    page.events(step(r), r);
    assert.equal(page.talk.current.who, pip ? 'pip' : 'halden');
    assert.equal(page.talk.current.text, 'So who keeps the fire now?');
    page.tick(r, 6);
    assert.equal(page.talk.current.id, 'dawnTurns');
    page.tick(r, 6);
    for (let i = 0; i < 420; i++) page.events(step(r), r);
    assert.deepEqual(page.talk.owed(), ['dawnAgain', 'dawnPrettier']);
  }
});

import { summitPrompt } from '../src/app/isle.js';
import { createScreens } from '../src/app/screens.js';

test('giftPrompt follows only counted holds and asks for release on every device', () => {
  const r = fromStep('let');
  const gifts = ['Hammer', 'Dawn', 'Flame', 'Spear'];
  const inputs = [['keys', ' F'], ['pad', ' RB'], ['touch', '']];
  assert.equal(summitPrompt(fromStep('lantern'), 'pad', false).text, 'Hold RB 1s · Open lantern');
  for (const [n, gift] of gifts.entries()) {
    const resumed = reload(r);
    for (const [device, key] of inputs) {
      assert.deepEqual(summitPrompt(resumed, device, false),
        { action: 'Hold', text: `Hold${key} 1s · Return ${gift}`, progress: 0 });
      assert.equal(summitPrompt(resumed, device, true).action, 'Release');
    }
    press(r, 59);
    assert.equal(summitPrompt(r, 'keys', true).progress, 59 / 60);
    dropPresses(r);
    step(r, { powerHeld: true });
    assert.equal(r.story.n, n);
    assert.equal(summitPrompt(r, 'keys', true).action, 'Release');
    step(r);
    assert.equal(summitPrompt(r, 'keys', false).progress, 0);
    step(r, { power: true, powerHeld: true });
    assert.equal(summitPrompt(r, 'pad', true).progress, 1 / 60);
    for (let i = 1; i < 60; i++) step(r, { powerHeld: true });
    assert.equal(r.story.n, n + 1);
    for (const [device, key] of inputs) {
      assert.deepEqual(summitPrompt(r, device, true), n === 3 ? null :
        { action: 'Release', text: `Release${key} · ${gifts[n + 1]} next` });
    }
    for (let i = 0; i < 65; i++) step(r, { powerHeld: true });
    assert.equal(r.story.n, n + 1);
  }
});

test('giftThumb keeps the pressed button and announces the same action as the banner', t => {
  const word = { textContent: 'Dawn' };
  const power = { classList: { remove() {} }, style: { getPropertyValue: () => '' }, querySelector: () => word,
    setAttribute(name, value) { this[name] = value; } };
  const before = globalThis.document;
  const node = { addEventListener() {}, querySelectorAll: () => [], querySelector: () => node };
  globalThis.document = { ...node, body: { dataset: {} } };
  t.after(() => { if (before) globalThis.document = before; else delete globalThis.document; });
  const ui = new Proxy({ power, controls: {} }, { get: (owner, key) => owner[key] ?? node });
  const screens = createScreens(ui, {});
  screens.showDevice('touch', true);
  const check = (run, down, expected) => {
    screens.power(run, false, summitPrompt(run, 'touch', down)?.action);
    assert.equal(ui.power, power);
    assert.equal(power.hidden, false);
    assert.equal(power.inert, false);
    assert.equal(word.textContent, expected);
    assert.equal(power['aria-label'], expected);
  };
  const r = fromStep('let');
  check(r, false, 'Hold');
  press(r);
  check(r, true, 'Release');
  step(r);
  check(r, false, 'Hold');
  check(fromStep('let', 4), true, 'Skip');
  const h = fromStep('halden'), k = fromStep('king');
  h.tale.offer = { guard: 'halden', until: h.tale.clock + 600 };
  k.tale.offer = { guard: 'king', until: k.tale.clock + 600 };
  const page = createIsle({ ui, storage: () => null, settings: () => ({ flick: 'often' }) });
  ui.hint = { dataset: {} };
  for (const [device, key] of [['keys', 'F'], ['pad', 'RB'], ['touch', 'Dawn']]) {
    screens.showDevice(device, true);
    screens.hint(page.want(k));
    assert.match(ui.hint.innerHTML, /Flick burns brighter/);
    screens.hint(page.want(h));
    assert.equal(ui.hint.dataset.want, 'help');
    assert.equal(ui.hint.innerHTML.replace(/<[^>]+>/g, ''), `Hold ${key} 1s for help`);
  }
  check(h, false, 'Dawn');
});

test('bridgeCaption makes room mid-line without restarting the entrance or losing the answer', t => {
  const before = globalThis.document;
  const node = { addEventListener() {}, querySelectorAll: () => [], querySelector: () => node };
  globalThis.document = { ...node, body: { dataset: {} } };
  t.after(() => { if (before) globalThis.document = before; else delete globalThis.document; });
  const classes = new Set(), attrs = {};
  let entrances = 0;
  const caption = {
    classList: { contains: name => classes.has(name), toggle: (name, on) => on ? classes.add(name) : classes.delete(name),
      remove: name => classes.delete(name), add(name) { if (name === 'said') entrances++; classes.add(name); } },
    getAttribute: key => attrs[key], setAttribute(key, value) { attrs[key] = value; }
  };
  const ui = new Proxy({ caption, 'caption-said': {}, 'caption-who': {}, 'caption-mood': {} },
    { get: (owner, key) => owner[key] ?? node });
  const screens = createScreens(ui, {}), captions = createCaptions();
  const page = createIsle({ ui, storage: () => null, settings: () => ({ flick: 'often' }), captions });
  page.events([{ type: 'say', line: 'bridgeMe', always: true }], camp());
  screens.caption(captions.line);
  assert.ok(classes.has('face'));
  screens.caption(captions.line, true);
  assert.ok(!classes.has('face'));
  assert.equal(entrances, 1);
  assert.equal(ui['caption-said'].textContent, 'If he takes me back, I stop being me.');
  for (const id of ['bridgeLet', 'bridgeAsk']) {
    screens.caption(captions.advance(6), true);
    assert.equal(attrs['data-cue'], id);
    assert.ok(!classes.has('face'));
  }
  assert.equal(entrances, 3);
});

import { createCamera } from '../src/camera.js';
import { eyeFor } from '../src/view/stages/isle/camera.js';
import { crossing, grille, vista } from '../src/view/stages/summit/bridge.js';
import { campShot } from '../src/view/stages/summit/cast.js';
import { frameMorning, dawnCut } from '../src/view/stages/summit/landscape.js';
import { pairFor, framePair, flight, handover } from '../src/view/stages/summit/pair.js';
import { bridgeBeacons, leadOf, squareFires } from '../src/view/stages/summit/stone.js';
import { Box3, Group, Vector3 } from 'three';

test('summitView leaves the seated camp shot on input and respects a hand turn', () => {
  const fire = campShot(), rig = createCamera();
  const r = { tick: 1, stepName: 'camp', hero: { x: -5.4, z: 100, state: 'move', ramp: 0 } };
  assert.equal(fire(r, rig), false);
  r.tick += 44;
  assert.equal(fire(r, rig), false);
  r.tick++;
  assert.equal(fire(r, rig), true);
  rig.turn(.1, 0);
  assert.equal(fire(r, rig), false);
  r.tick += 90;
  assert.equal(fire(r, rig), false);
  r.hero.ramp = 1;
  assert.equal(fire(r, rig), false);
  r.hero.ramp = 0;
  assert.equal(fire(r, rig), false);
  r.tick += 45;
  assert.equal(fire(r, rig), true);
  r.hero.state = 'strike';
  assert.equal(fire(r, rig), false);
  r.hero.state = 'move';
  for (const action of ['air', 'ramp']) {
    assert.equal(fire(r, rig), false);
    r.tick += 45;
    assert.equal(fire(r, rig), true);
    r.hero[action] = 1;
    assert.equal(fire(r, rig), false);
    r.hero[action] = 0;
  }
});

test('summitView draws each assist and the actual targets before and after impact', () => {
  // Only the mesh payloads are empty. Exercise the actual stage, batches,
  // skeleton cloning, wave timings and actors without a WebGL context.
  const names = ['granny', 'pip', 'mirel', 'tide', 'nib', 'watcher', 'listener', 'antler', 'dorn'];
  const files = Object.fromEntries(names.map(name => [name, { scene: new Group(), animations: [] }]));
  const temple = new Group(), stage = crossing(temple, files);
  const r = fromStep('wave1');
  for (const name of ['odd', 'pip', 'mirel', 'dorn']) r.friends[name] = 'helped';
  r.friends.nib = 'awake';
  const enemy = { id: 72, x: 0, z: 64, hp: 1 };
  r.enemies = [enemy];
  for (const [wave, actors] of [['wave1', ['odd', 'pip', 'antler', 'door']], ['wave2', ['mirel', 'listener', 'watcher', 'dorn']]]) {
    r.stepName = wave;
    const targets = [{ ...enemy }];
    r.story.assists = Object.fromEntries([...actors, 'tide'].map(key => [key, { at: 100, z: enemy.z, targets }]));
    stage.event({ type: 'aid', name: 'nib', x: 0, y: 0, z: 64 }, { tick: 100 });
    for (const age of [0, 12, 24, 30, 44, 79, 361]) {
      r.tick = 100 + age;
      enemy.hp = age < 30 ? 1 : 0;
      stage.draw(r);
      const crest = temple.getObjectByName('Summit breaker');
      assert.equal(crest.visible, age < 50);
      assert.ok(crest.geometry.attributes.position.array.every(Number.isFinite));
      for (const mesh of temple.children.filter(o => o.isInstancedMesh)) {
        assert.ok(mesh.count <= mesh.instanceMatrix.count && mesh.instanceMatrix.array.every(Number.isFinite));
      }
      if (age === 12) for (const id of [...actors, 'tide', 'nib']) {
        const model = ({ odd: 'granny', door: 'nib' })[id] ?? id;
        assert.ok(temple.children.some(o => o.name === 'Summit ' + model && o.visible), id);
      }
    }
    stage.reset();
  }
});

test('summitView the open grille clears the central aisle from either side', () => {
  assert.deepEqual(grille(0), { x: 0, y: 0, scale: 1 });
  const raised = grille(1);
  // Beyond the parapet and the oblique view back towards the right
  // passage, not merely beyond the x=2.8 walking line.
  assert.ok(raised.y > 3 && raised.x - 4 * raised.scale - .075 > 5.4);
});

test('summitView keeps the cloak on Tavi through the four names and cuts on the question', () => {
  const view = handover();
  // Actual C7 fast input: fourth action at 244, simulation dawn at 484.
  function show(t, cue) {
    const dawn = t >= 484;
    view.spoken(cue);
    return view.frame({ stepName: dawn ? 'dawn' : 'let',
      story: { n: 4, age: t - (dawn ? 484 : 244), speech: dawn ? 633 : 708 } });
  }
  assert.equal(show(244, 'letHammer').echo, 0);
  assert.equal(show(330, 'letHammer').cloth, 0);
  assert.equal(show(484, 'letDawn').echo, 1);
  assert.equal(show(580, 'letFlame').echo, 2);
  assert.equal(show(760, 'letSpear').echo, 3);
  assert.equal(show(945, 'letSpear').cloth, 0);
  assert.equal(show(946, 'letCloak').cloth, 0);
  const held = show(1024, 'letCloak');
  assert.equal(held.cloth, 78);
  assert.deepEqual(show(1024), held);
  assert.equal(show(1103, 'letCloak').cloth, 157);
  assert.equal(show(1104, 'dawnFunny'), null);
  assert.equal(show(1105), null);
  assert.equal(show(1321, 'dawnLantern'), null);
  view.reset();
  assert.equal(show(484, 'dawnLantern'), null);
  view.reset();
  show(330, 'letHammer');
  view.skip();
  assert.equal(show(484), null);
  view.reset();
  // No captions on a late view: the saved debt alone bounds the shot.
  assert.equal(show(484).cloth, 0);
  assert.equal(show(1030).cloth, 78);
  assert.equal(show(1117), null);
  view.reset();
  assert.equal(view.frame({ stepName: 'let', story: { n: 4, age: 51 } }).cloth, 51);
  assert.equal(view.frame({ stepName: 'dawn', story: { n: 4, age: 0 } }), null);
});

test('summitView Flick crosses above the two faces and reaches the cage', () => {
  const belt = flight(0), cage = flight(200);
  assert.ok(belt.y < 1 && belt.x < .3 && flight(46).y > 1.9);
  assert.ok(flight(172).y > 3, 'clear the crown before diving to the cage');
  for (let t = 148; t <= 172; t++) {
    const p = flight(t);
    assert.ok(p.y > 2.2 && p.z > .98 && p.size > .6);
  }
  assert.ok(Math.hypot(cage.x - 2.28, cage.y - .94, cage.z - .83) < .001);
});

test('summitView Orrin stays through the joke and leaves only on the actual reply', () => {
  const cut = dawnCut();
  cut.spoken('letCloak');
  assert.equal(cut.frame(230), 0);
  cut.spoken('dawnFunny');
  assert.equal(cut.frame(456), 0);
  cut.spoken('dawnLantern');
  cut.spoken(undefined);
  assert.equal(cut.frame(457), 0);
  assert.equal(cut.frame(490), .5);
  assert.equal(cut.frame(490), .5);
  cut.spoken('dawnLantern');
  assert.equal(cut.frame(523), 1);
  cut.spoken('dawnFunny');
  assert.equal(cut.frame(599), 1);
  cut.reset();
  assert.equal(cut.frame(0), 0);
  assert.equal(cut.frame(599), 0);
});

test('summitView dawn keeps the landing, lantern and broken blade in the picture', () => {
  const rig = createCamera();
  for (const [w, h] of [[390, 844], [1280, 720]]) {
    rig.resize(w, h);
    frameMorning(rig);
    const { camera, shot } = rig;
    camera.position.copy(shot.at);
    camera.lookAt(shot.to);
    camera.fov = shot.lens;
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    for (const [x, d] of [[1.04, 5.12], [1.71, 4.58], [-.07, 5.48], [-1.19, 5.29], [-1.48, 5.14],
      [-.37, 4.78], [-.74, 4.66]]) {
      const p = new Vector3(x, 18, -57.7 + d);
      assert.equal(LEVELS.summit.land(x, p.z), 18);
      p.project(camera);
      assert.ok(Math.abs(p.x) < .91 && Math.abs(p.y) < .5 && Math.abs(p.z) < 1);
    }
    const tree = new Vector3(-11 * 1.04, 18 - 9.8 + 1.37 * 4.9, -57.7 + 90 * 1.1 - 24).project(camera);
    const head = new Vector3(-.07, 19, -57.7 + 5.48).project(camera);
    assert.ok((tree.x - head.x) * w / 2 > 55);
    frameMorning(rig, 0);
    camera.position.copy(shot.at);
    camera.lookAt(shot.to);
    camera.fov = shot.lens;
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    const faces = [[1.04, 5.12], [-.07, 5.48], [-1.16, 6.59]].map(([x, d]) =>
      new Vector3(x, 19, -57.7 + d).project(camera));
    for (const face of faces) assert.ok(Math.abs(face.x) < .85 && Math.abs(face.y) < .5);
    assert.ok(faces[2].x > faces[1].x + .1 && faces[1].x > faces[0].x + .1);
    const hem = new Vector3(1.61, 18, -57.7 + 4.78).project(camera);
    assert.ok(hem.x > -.91 && hem.y > -.5);
    const shore = new Vector3(0, 11, -57.7 + 84).project(camera);
    assert.ok((shore.x - faces[2].x) * w / 2 > 42);
  }
});

test('the choice cuts to both faces on the same slab, with or without the defeated enemy', () => {
  const rig = createCamera();
  rig.place(eyeFor(LEVELS.summit, [{ vista }]), LEVELS.summit.land);
  for (const name of ['lantern', 'crown', 'let']) {
    const r = fromStep(name);
    const king = name === 'lantern' || name === 'crown';
    for (const [w, h] of [[1280, 720], [390, 844]]) {
      rig.resize(w, h);
      for (const side of [-1, 0, 1]) {
        const hero = r.hero;
        hero.x = side * (king ? 14.6 : 12.6);
        const original = { ...hero };
        const plan = king ? null : handover().frame(r);
        if (!king) assert.ok(plan, 'missing let handover');
        const pair = pairFor(r, plan);
        const { origin, other } = pair;
        assert.equal(origin.x, king ? original.x : 0);
        assert.equal(origin.z, original.z);
        assert.equal(origin.y, original.y);
        assert.equal(LEVELS.summit.land(origin.x, origin.z), origin.y);
        assert.equal(LEVELS.summit.land(other.x, other.z), origin.y);
        rig.reset(hero);
        framePair(pair, rig);
        rig.update(r, hero.x, hero.y, hero.z, 1 / 60, false);
        rig.camera.updateMatrixWorld();
        const point = (p, rise) => new Vector3(p.x, p.y + rise, p.z).project(rig.camera);
        const a = point(origin, 1.4), b = point(other, king ? 2.3 : 1.15);
        assert.ok(a.x < -.08 && b.x > .08 && a.x > -.85 && b.x < .85);
        for (const p of [a, b]) assert.ok(Math.abs(p.y) < .43 && Math.abs(p.z) < 1);
        // Reserve the top third for the prompt and the bottom quarter for
        // captions. The live lab also measures the actual HTML and poses.
        for (const [actor, top] of [[origin, 1.75], [other, king ? 3.05 : 2.16]]) {
          assert.ok(point(actor, top).y < .333 && point(actor, 0).y > -.5);
        }
        assert.ok(r.hero === hero, 'replaced playable hero');
        assert.deepEqual(r.hero, original);
      }
    }
  }
  for (const stepName of ['king', 'halden', 'ascent']) assert.equal(pairFor({ stepName }), null);
});

test('summitView keeps a beacon beyond each opened way in both pictures', () => {
  assert.equal(leadOf(), null);
  for (const name of ['door', 'latch']) assert.equal(leadOf({ [name]: { at: 0 } }), 42);
  assert.ok(bridgeBeacons.includes(42));
  assert.ok(bridgeBeacons.every(z => z > 15));
  const square = new Group(), light = squareFires(square);
  const [entry, exit] = square.children;
  light(23, null);
  const dark = entry.material.color.getHex();
  light(23, leadOf({ watcher: { at: 0 } }));
  assert.notEqual(entry.material.color.getHex(), dark);
  assert.equal(exit.material.color.getHex(), dark);
  light(11, null);
  assert.notEqual(entry.material.color.getHex(), dark);
  assert.equal(exit.material.color.getHex(), dark);
});

test('summitView lets Tavi walk through all four flush lights on the King’s square', () => {
  const square = new Group();
  squareFires(square);
  assert.deepEqual(square.children.map(o => o.position.z), [12, -12]);
  for (const mark of square.children) {
    const bounds = new Box3().setFromObject(mark);
    assert.ok(bounds.min.y >= 0 && bounds.max.y < .04);
    const z = mark.position.z;
    for (const x of [-11, 11]) {
      const r = fromStep('king'), h = r.hero;
      Object.assign(h, { x, px: x, z: z + 1.3, pz: z + 1.3 });
      walk(r, -1, 30);
      assert.ok(h.z < z - 1 && Math.abs(h.x - x) < .01);
      assert.equal(h.y, 0);
      assert.ok(!h.air);
    }
    mark.material.dispose();
  }
  square.children[0].geometry.dispose();
});

test('summitView finds the passage and the stairs, yielding to a hand turn', () => {
  const wave = fromStep('wave2');
  wave.story.started = true;
  wave.enemies = [];
  wave.hero.z = 24;
  wave.story.assists = { watcher: { at: wave.tick - 23 } };
  assert.equal(Math.cos(vista(wave).aim), -1);
  wave.tick++;
  assert.ok(Math.sin(vista(wave).aim) > .4);
  wave.hero.x = -2;
  assert.ok(Math.sin(vista(wave).aim) < 0);
  wave.hero.x = 0;
  wave.story.assists.dorn = { at: wave.tick - 24 };
  assert.equal(Math.cos(vista(wave).aim), -1);
  const run = fromStep('ascent'), h = run.hero;
  for (const [w, height] of [[1280, 720], [390, 844]]) {
    const rig = createCamera();
    rig.resize(w, height);
    rig.place(eyeFor(LEVELS.summit, [{ vista }]), LEVELS.summit.land);
    const frames = n => { for (let i = 0; i < n; i++) rig.update(run, h.x, h.y, h.z, 1 / 60, false); };
    for (const x of [-13, 0, 13]) {
      Object.assign(h, { x, px: x, z: -10, pz: -10 });
      rig.reset(h);
      rig.settleTo(Math.PI / 2);
      frames(120);
      assert.ok(Math.cos(rig.yaw - Math.atan2(-x, -5)) > .99);
      rig.turn(.6, 0);
      const manual = rig.yaw;
      frames(90);
      assert.equal(rig.yaw, manual);
      frames(150);
      assert.ok(Math.cos(rig.yaw - vista(run).aim) > .99);
    }
  }
});
