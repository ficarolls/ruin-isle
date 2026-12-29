import test from 'node:test';
import assert from 'node:assert/strict';
import { LEVELS } from '../src/levels/index.js';
import { createRun, readCheckpoint, step } from '../src/sim.js';
import { endMemory, keepIsle, talePhase } from '../src/story.js';
import { landing, spans } from '../src/levels/summit/route.js';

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
  assert.deepEqual(helpers, new Set(['watcher', 'antler', 'tide', 'listener']));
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
    }
    assert.deepEqual(seen, invited);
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
  assert.deepEqual(new Set(events.map(s => s.split('/')[1])), new Set(['odd', 'pip', 'dorn', 'mirel', 'antler', 'tide', 'listener', 'watcher']));
});
