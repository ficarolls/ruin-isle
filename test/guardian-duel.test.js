import assert from 'node:assert/strict';
import test from 'node:test';
import { createRun, step } from '../src/sim.js';
import { damage, touches, enemyImpacts } from '../src/enemies.js';
import { afterBlow, choices, warning, escape, blocks, inArena, swept, stalk, commit } from '../src/colossus.js';
import { LEVELS } from '../src/levels/index.js';
import { SQUARE, STAIR, ground } from '../src/levels/vigil/land.js';
import { GAIT } from '../src/levels/vigil/gait.js';
import { newGait } from '../src/gait.js';
import { FIGHTS, playFight } from '../src/lab/fights.js';
import { BOTS, newMemory } from '../src/lab/bots.js';
import { createInspector } from '../src/lab/inspect.js';
import { createCaptions } from '../src/app/captions.js';

function duel() {
  const run = createRun({ level: 'vigil', step: 'colossus', seed: 7 }), e = run.enemies[0];
  Object.assign(e, { x: 0, z: 0, px: 0, pz: 0, fx: 1, fz: 0, rooted: false, state: 'move', stateTick: 0, stateTicks: 0 });
  place(run, 4, 0);
  return { run, e };
}

function place(run, x, z) {
  const y = ground.height(x, z);
  Object.assign(run.hero, { x, z, y, px: x, pz: z, py: y, air: 0, safe: { x, z } });
}

test('the guardian walks and turns within the square, guarding the stair mouth', () => {
  const { run, e } = duel();
  place(run, 0, STAIR.from - 12);
  let strides = 0, prior = Math.atan2(e.fx, e.fz);
  for (let i = 0; i < 750; i++) {
    const events = step(run);
    strides += events.filter(ev => ev.type === 'stride').length;
    assert.ok(inArena(e, e.radius));
    const now = Math.atan2(e.fx, e.fz);
    if (e.state !== 'caught') assert.ok(Math.abs(Math.atan2(Math.sin(now - prior), Math.cos(now - prior))) <= run.tuning.colossus.turn * Math.PI / 10800 + 1e-6);
    prior = now;
  }
  assert.ok(strides >= 2);
  assert.ok(e.z < -10 && e.z >= -13.000001, 'guard at the stair mouth');
});

test('the guardian closes at its declared walking pace while waiting to cast', () => {
  for (const shed of [false, true]) {
    const { run, e } = duel();
    run.story.guardian.shed = shed;
    place(run, 13, 0);
    e.avoidUntil = run.tick + 600;
    // A walk is whole steps of his own clip; its loop plays at the rules' pace.
    while (e.gait?.clip !== 'WalkLoop') step(run);
    const start = e.x;
    let ticks = 0;
    while (e.gait.t < GAIT.WalkLoop.ticks / 2) { step(run); ticks++; }
    const pace = (e.x - start) / ticks * 60;
    assert.ok(Math.abs(pace - (shed ? 3.2 : 2.7)) < .1, `${shed ? 'raging' : 'calm'} walk at ${pace.toFixed(2)} m/s`);
  }
});

test('distance bands and permanent phases choose their own blows', () => {
  const { run, e } = duel();
  assert.deepEqual(choices(run, e, 4.5), ['fist', 'sweep', 'stamp']);
  assert.deepEqual(choices(run, e, 7), ['smash']);
  assert.deepEqual(choices(run, e, 10), ['throw']);
  Object.assign(run.story.guardian, { shed: true });
  assert.deepEqual(choices(run, e, 10), ['throw', 'charge']);
  run.story.guardian.armLost = true;
  assert.deepEqual(choices(run, e, 7), ['backhand']);
});

test('a second block requires two committed non-throw moves, and the guardian walks when a cast is unavailable', () => {
  const { run, e } = duel();
  place(run, 11, 0);
  run.tick = 100;
  assert.equal(stalk(run, e, []), true);
  assert.equal(e.move, 'throw');
  commit(run, e, { to: { x: e.x, z: e.z } });
  for (const name of ['fist', 'sweep']) {
    e.next = 'throw'; e.last = 'throw';
    assert.equal(stalk(run, e, []), false);
    assert.equal(e.gait.clip, 'WalkStart');
    e.move = name;
    commit(run, e, { to: { x: e.x, z: e.z } });
  }
  assert.equal(stalk(run, e, []), true);
  assert.equal(e.move, 'throw');
});

test('a missed swing leaves a longer opening than a landed one', () => {
  const { run, e } = duel(), spec = run.tuning.colossus;
  e.move = 'sweep';
  for (const [landed, ticks] of [[false, spec.open], [true, spec.hitOpen]]) {
    e.castHit = landed;
    afterBlow(run, e, []);
    assert.equal(e.state, 'tired');
    assert.equal(e.stateTicks, ticks);
  }
  assert.ok(spec.open > spec.hitOpen);
});

test('a blow against closed stone chips it but fills the Dawn only when the guardian is open', () => {
  for (const state of ['tell', 'tired']) {
    const { run, e } = duel();
    Object.assign(e, { state, stateTicks: 999 });
    place(run, 3.5, 0);
    let hit;
    for (let i = 0; i < 60 && !hit; i++) {
      hit = step(run, { x: -1, strike: i === 0 }).find(ev => ev.type === 'hit' && ev.id === e.id);
    }
    assert.ok(hit?.damage > 0);
    assert.equal(Boolean(hit.guarded), state === 'tell');
    assert.equal(run.story.charge, state === 'tell' ? 0 : 1 / run.tuning.keeper.dawn.hits);
  }
});

test('the stamp is three continuous annuli with a jump clearance', () => {
  const { run, e } = duel();
  e.move = 'stamp';
  const marks = warning(run, e);
  assert.equal(marks.length, 3);
  for (let i = 1; i < marks.length; i++) assert.equal(marks[i].inner, marks[i - 1].r);
  const mark = marks[0];
  assert.ok(touches(mark, { x: mark.inner - .35, z: 0 }, .35));
  assert.ok(touches(mark, { x: mark.r + .35, z: 0 }, .35));
  assert.ok(!touches(mark, { x: mark.r + .36, z: 0 }, .35));
  assert.ok(!touches(mark, { x: mark.inner - .36, z: 0 }, .35));
  for (const height of [.35, .351]) {
    const { run, e } = duel();
    Object.assign(e, { move: 'stamp', state: 'tell', impact: 1, castHit: false });
    place(run, 3, 0);
    run.hero.y = height;
    run.tick = 1;
    run.marks = [{ ...mark, due: 1, enemyId: e.id, cast: 2 }];
    let hurt = 0;
    enemyImpacts(run, () => ++hurt, []);
    assert.equal(hurt, height <= .35 ? 1 : 0);
  }
});

test('a two-block cast has a walking answer even with a spent roll and a fallen arm', () => {
  const { run, e } = duel();
  run.story.guardian.shed = true;
  run.story.guardian.arm = { x: 9, z: 2.6, r: 1.6, name: 'fallen arm' };
  run.solids = LEVELS.vigil.solids(run);
  e.move = 'throw';
  run.hero.dashCooldown = 999;
  for (const [x, z] of [[11, 0], [12, 7], [0, 14], [0, -18]]) {
    place(run, x, z);
    const gap = Math.hypot(x, z);
    Object.assign(e, { fx: x / gap, fz: z / gap });
    const marks = warning(run, e);
    assert.equal(marks.length, 2);
    assert.equal(marks[1].total - marks[0].total, 30);
    assert.ok(escape(run, e, marks));
  }
  run.hero.locked = run.tick + 500;
  assert.equal(escape(run, e, warning(run, e)), false);
});

test('both blocks launch and land on their fixed spots in one throw', () => {
  const { run, e } = duel();
  run.story.guardian.shed = true;
  place(run, 11, 0);
  e.next = 'throw';
  const inspector = createInspector(run), launches = [], lands = [];
  for (let i = 0; i < 160 && lands.length < 2; i++) {
    const events = step(run);
    inspector.look(events);
    for (const ev of events) {
      if (ev.type === 'block') launches.push({ ...ev, tick: run.tick });
      if (ev.type === 'blockLand') lands.push({ ...ev, tick: run.tick });
    }
  }
  assert.equal(launches.length, 2);
  assert.equal(lands.length, 2);
  for (const [i, launch] of launches.entries()) {
    assert.equal(lands[i].blockId, launch.blockId);
    assert.equal(lands[i].tick - launch.tick, 54);
    assert.deepEqual([lands[i].x, lands[i].z], [launch.to.x, launch.to.z]);
    assert.ok(Math.abs(launch.to.y - lands[i].y - .8) < 1e-6);
  }
  assert.equal(launches[1].tick - launches[0].tick, 30);
  assert.equal(run.story.guardian.holes.length, 2);
  assert.deepEqual(inspector.faults, []);
});

function stone() {
  const { run, e } = duel();
  place(run, 10, 0);
  Object.assign(e, { move: 'throw', state: 'tell' });
  const mark = { ...warning(run, e)[0], id: 99, enemyId: e.id, cast: 7 };
  mark.due = mark.total;
  run.marks = [mark];
  e.impact = mark.due;
  const events = [];
  run.tick = mark.due - mark.flight;
  blocks(run, e, () => false, events);
  return { run, e, mark, id: run.projectiles[0].id, events };
}

test('a stone lands, breaks, or returns once; a returned stone cancels the impact and staggers once', () => {
  for (const outcome of ['land', 'break', 'return']) {
    const { run, e, mark, id, events } = stone();
    let hurt = 0;
    for (let t = run.tick + 1; t <= mark.due + 40; t++) {
      run.tick = t;
      const tickEvents = [];
      if (t === mark.due - 5) tickEvents.push({ type: 'hit', move: 'smash', blockId: id });
      if (t === mark.due - 4 && outcome !== 'land') tickEvents.push(outcome === 'break' ? { type: 'spearBlock', move: 'throw', blockId: id } : { type: 'crack', blockId: id });
      const previous = run.projectiles.find(p => p.id === id);
      const xyz = previous && [previous.x, previous.y, previous.z];
      enemyImpacts(run, () => { hurt++; return true; }, tickEvents);
      const block = run.projectiles.find(p => p.id === id);
      if (block) assert.deepEqual([block.px, block.py, block.pz], xyz);
      events.push(...tickEvents.filter(ev => ['blockBreak', 'blockReturn', 'blockLand', 'stagger'].includes(ev.type)));
      if (outcome === 'return' && t > mark.due - 4 + 36) assert.equal(e.state, 'stagger');
    }
    assert.equal(events.filter(ev => ['blockLand', 'blockBreak', 'blockReturn'].includes(ev.type)).length, 1);
    const kind = { land: 'blockLand', break: 'blockBreak', return: 'blockReturn' }[outcome];
    assert.equal(events.filter(ev => ev.type === kind).length, 1);
    assert.equal(events.filter(ev => ev.type === 'stagger').length, outcome === 'return' ? 1 : 0);
    assert.equal(run.projectiles.length, 0);
    if (outcome !== 'land') assert.ok(mark.done);
    assert.ok(hurt <= 1);
  }
  assert.ok(swept({ x: -2, y: 3, z: 0 }, { x: 2, y: 3, z: 0 }, { x: 0, y: 3, z: 2 }, { x: 0, y: 3, z: -2 }, .1));
  assert.ok(!swept({ x: -2, y: 3, z: 0 }, { x: 2, y: 3, z: 0 }, { x: 0, y: 0, z: 2 }, { x: 0, y: 0, z: -2 }, .1));
});

test('a block hurts only on its landing tick and breaks at the spear contact', () => {
  const { run, e, mark, id } = stone();
  for (let t = run.tick + 1; t <= mark.due; t++) {
    run.tick = t;
    const events = [], hits = [];
    enemyImpacts(run, () => { hits.push(t); return true; }, events);
    assert.equal(hits.length, Number(t === mark.due));
    assert.equal(events.filter(ev => ev.type === 'blockLand').length, hits.length);
  }
  const broken = stone(), contact = { x: 6.2, y: 3.29, z: .42 };
  broken.run.tick++;
  const events = [{ type: 'spearBlock', blockId: broken.id, ...contact }];
  enemyImpacts(broken.run, () => assert.fail('broken block hurt'), events);
  const split = events.find(ev => ev.type === 'blockBreak');
  assert.deepEqual([split.x, split.y, split.z], [contact.x, contact.y, contact.z]);
  assert.equal(broken.run.projectiles.length, 0);
});

test('both phase flags and the solid arm survive healing; spear cracks and stuck arms take extra damage', () => {
  const { run, e } = duel();
  const events = [];
  e.hp = e.maxHp * .2;
  LEVELS.vigil.update(run, events);
  assert.deepEqual(events.filter(ev => ['shed', 'armLost'].includes(ev.type)).map(ev => ev.type), ['shed', 'armLost']);
  assert.ok(run.story.guardian.arm);
  assert.ok(LEVELS.vigil.solids(run).some(s => s.id === 'guardian-arm'));
  e.hp = e.maxHp;
  events.length = 0;
  LEVELS.vigil.update(run, events);
  assert.ok(run.story.guardian.shed && run.story.guardian.armLost);
  assert.ok(!events.some(ev => ev.type === 'shed' || ev.type === 'armLost'));
  const contact = (x, y, z, move = 'throw') => [{ type: 'hit', id: e.id, move, x, y, z }];
  const weak = 10 * run.tuning.colossus.weakSpot;
  assert.equal(damage(run, e, 10, contact(1, 5.8, 0)), weak);
  assert.equal(damage(run, e, 10, contact(-1, 5.8, 0)), 10);
  e.state = 'stuck';
  assert.equal(damage(run, e, 10, contact(2.7, .5, -1.4, 'slash')), weak);
  assert.equal(damage(run, e, 10, contact(2.7, .5, 1.4, 'slash')), weak);
  assert.equal(damage(run, e, 10, contact(-2.2, .5, 0, 'slash')), 10);
  e.state = 'stagger';
  assert.equal(damage(run, e, 10, contact(-2.2, .5, 0, 'slash')), weak);
});

test('ordinary sword taps reach the glowing fists in the stone from the front but not from behind', () => {
  const hits = [];
  for (const x of [4, -4]) {
    const { run, e } = duel();
    place(run, x, 1.4);
    Object.assign(e, { state: 'stuck', stateTicks: 999 });
    for (let i = 0; i < 60; i++) {
      const hit = step(run, { x: -Math.sign(x), strike: i === 0 }).find(ev => ev.type === 'hit' && ev.id === e.id);
      if (hit) { hits.push(hit.damage); break; }
    }
  }
  assert.equal(hits.length, 2);
  assert.ok(Math.abs(hits[0] / hits[1] - duel().run.tuning.colossus.weakSpot) < 1e-9);
});

test('the hammer breaks exposed low cracks only during the guardian’s recovery', () => {
  for (const state of ['tell', 'tired']) {
    const { run, e } = duel();
    Object.assign(e, { state, stateTicks: 999 });
    place(run, 3.5, 0);
    let hit;
    for (let i = 0; i < 100 && !hit; i++) {
      hit = step(run, { x: -.01, strike: i === 0, hold: i < 14 }).find(ev => ev.type === 'hit' && ev.id === e.id);
    }
    assert.equal(hit?.move, 'crack');
    assert.equal(Boolean(hit.guarded), state === 'tell');
    const { guard, weakSpot } = run.tuning.colossus;
    assert.equal(hit.damage, run.tuning.keeper.crack.damage * run.tuning.fire.damage * (state === 'tell' ? guard : weakSpot));
  }
});

test('an ordinary held spear hits the guardian surface at crack height and does more damage from the front', () => {
  const hits = [];
  for (const side of [1, -1]) {
    const { run, e } = duel();
    place(run, side * 11, 0);
    Object.assign(e, { state: 'stuck', stateTicks: 999 });
    for (let i = 0; i < 100; i++) {
      const events = step(run, { x: -.01 * side, strike: i === 0, hold: i < 14 });
      const hit = events.find(ev => ev.type === 'hit' && ev.move === 'throw' && ev.id === e.id);
      if (hit) { hits.push(hit); break; }
    }
  }
  assert.equal(hits.length, 2);
  assert.ok(hits.every(hit => hit.stuck && Math.abs(hit.y - 5.8) < .1 && Math.abs(hit.x) > 1.9));
  assert.ok(Math.abs(hits[0].damage / hits[1].damage - duel().run.tuning.colossus.weakSpot) < 1e-9);
});

function impact(run, e, harm) {
  Object.assign(e, { state: 'tell', stateTick: 0, stateTicks: 1, impact: run.tick + 1, castHit: false });
  run.marks = [{ kind: 'circle', x: run.hero.x, z: run.hero.z, r: 2, harm, total: 1, due: run.tick + 1, cast: 5, id: 5, enemyId: e.id }];
  return step(run);
}

test('only accepted hurts charge life; zero life catches the fist and restores life and HP once', () => {
  for (const harm of ['light', 'medium', 'heavy', 'crush']) {
    const { run, e } = duel();
    const cost = run.tuning.vigil.life[harm];
    assert.ok(impact(run, e, harm).some(ev => ev.type === 'hurt'));
    assert.ok(Math.abs(run.story.life - (1 - cost)) < 1e-9);
    assert.ok(!impact(run, e, harm).some(ev => ev.type === 'hurt'));
    assert.ok(Math.abs(run.story.life - (1 - cost)) < 1e-9);
  }
  const { run, e } = duel();
  place(run, 10, 0);
  e.hp = e.maxHp * .5;
  run.story.life = .1;
  const events = impact(run, e, 'crush');
  assert.equal(events.filter(ev => ev.type === 'lifeOut').length, 1);
  assert.ok(events.some(ev => ev.type === 'caught'));
  assert.equal(e.state, 'caught');
  assert.ok(run.hero.spared > run.tick);
  assert.deepEqual(run.marks, []);
  assert.equal(run.story.life, 0);
  // A forced impact would normally ignore ordinary immunity; the scene's general flag still refuses it.
  run.hero.immune = 0;
  const before = run.stats.hitsTaken;
  Object.assign(e, { impact: run.tick + 1, castHit: false });
  run.marks = [{ kind: 'circle', x: run.hero.x, z: run.hero.z, r: 2, forced: true, harm: 'crush', total: 1,
    due: run.tick + 1, cast: 6, id: 6, enemyId: e.id }];
  assert.ok(!step(run).some(ev => ev.type === 'hurt'));
  assert.equal(run.stats.hitsTaken, before);
  const rise = [];
  let riseAt;
  for (let i = 0; i < run.tuning.colossus.caught + 10; i++) {
    const events = step(run, { x: 1, strike: true, dash: true });
    assert.ok(!events.some(ev => ev.type === 'hurt'));
    const rose = events.filter(ev => ev.type === 'rise' && ev.caught);
    if (rose.length) riseAt = run.tick;
    rise.push(...rose);
  }
  assert.equal(rise.length, 1);
  assert.equal(run.story.life, .5);
  assert.ok(run.hero.spared <= run.tick);
  assert.ok(Math.abs(e.hp - e.maxHp * .58) < 1e-9);
  assert.ok(run.story.guardian.shed);
  assert.ok(inArena(e, e.radius));
  // Continue through the rest of the one-second breathing room with the Keeper close.
  place(run, e.x + e.fx * 3, e.z + e.fz * 3);
  while (run.tick < riseAt + 60) {
    const events = step(run);
    assert.ok(!events.some(ev => ev.type === 'tell' && ev.id === e.id));
    assert.equal(run.marks.filter(m => m.enemyId === e.id).length, 0);
  }
});

test('the vigil charges its shared life from hurt events in the script alone', () => {
  const { run } = duel();
  LEVELS.vigil.update(run, [{ type: 'ward', by: 'colossus', harm: 'crush' }]);
  assert.equal(run.story.life, 1);
  LEVELS.vigil.update(run, [{ type: 'hurt', by: 'colossus', harm: 'crush' }]);
  assert.equal(run.story.life, 1 - run.tuning.vigil.life.crush);
  LEVELS.vigil.update(run, [{ type: 'hurt', by: 'raider', harm: 'light' }]);
  assert.equal(run.story.life, 1 - run.tuning.vigil.life.crush - run.tuning.vigil.life.light);
  assert.equal(run.stats.hitsTaken, 0);
});

test('the first caught fist has both voices, the second only the Keeper and later catches are silent', () => {
  const { run, e } = duel();
  const spoken = events => events.filter(ev => ev.type === 'say').map(ev => [e.stateTick, ev.line]);
  const captions = createCaptions({ speak: name => name === 'getup' ? 2.5 : 0 });
  for (const expected of [[[0, 'getup'], [96, 'notyet']], [[96, 'notyet']], [], []]) {
    captions.reset();
    run.story.life = .01;
    const events = [{ type: 'hurt', by: 'colossus', harm: 'crush' }];
    LEVELS.vigil.update(run, events);
    assert.equal(e.state, 'caught');
    const lines = spoken(events);
    for (const [, name] of lines) captions.say(name);
    let answer;
    for (let i = 0; i < run.tuning.colossus.caught; i++) {
      const next = spoken(step(run));
      lines.push(...next);
      for (const [, name] of next) captions.say(name);
      if (captions.advance(1 / 60)?.name === 'notyet' && answer === undefined) answer = e.stateTick;
    }
    if (expected.length) assert.ok(Math.abs(answer - 96) <= 6, `caption appeared at tick ${answer}`);
    assert.equal(e.state, 'move');
    assert.deepEqual(lines, expected);
  }
});

test('kneeling wins on the same tick; the last position and facing survive the finish', () => {
  const { run, e } = duel();
  Object.assign(e, { x: -5, z: 6, fx: 0, fz: 1, hp: 1 });
  place(run, -5, 10);
  run.story.life = .1;
  const events = impact(run, e, 'crush');
  assert.ok(events.some(ev => ev.type === 'lifeOut'));
  assert.ok(events.some(ev => ev.type === 'kneel'));
  assert.ok(!events.some(ev => ev.type === 'caught'));
  assert.equal(run.story.guardian.defeated, true);
  for (let i = 0; i < run.tuning.colossus.kneel + run.tuning.colossus.finish; i++) step(run);
  assert.equal(run.stepName, 'king');
  assert.equal(run.story.guardian.x, -5);
  assert.equal(run.story.guardian.z, 6);
  assert.deepEqual(run.story.guardian.facing, { fx: 0, fz: 1 });
  assert.ok(Math.hypot(run.hero.x + 5, run.hero.z - 6) < 5);
  assert.ok(Math.hypot(run.hero.x - SQUARE.x, run.hero.z - SQUARE.z) < SQUARE.r);
  assert.equal(playFight('colossus', 'idle', 1).won, false);
});

test('the stamp and finish keep the Keeper outside the two metre stone body', () => {
  const { run, e } = duel();
  Object.assign(e, { move: 'stamp', state: 'tell', stateTick: 0, stateTicks: 78 });
  place(run, 3, 0);
  const clear = () => assert.ok(Math.hypot(run.hero.x - e.x, run.hero.z - e.z) >= e.radius + run.tuning.hero.radius - 1e-6);
  for (let i = 0; i < 78; i++) {
    step(run, { x: -1, dash: i === 0, strike: i === 31 });
    clear();
  }
  e.hp = 1;
  step(run);
  // The end may arrive while the player is pressing into the stone.
  for (let i = 0; i < run.tuning.colossus.kneel + run.tuning.colossus.finish && run.stepName === 'colossus'; i++) {
    step(run, { x: -1, strike: true, dash: i % 60 === 0 });
    clear();
  }
  assert.equal(run.stepName, 'king');
});

test('the roll, break and return drills use ordinary player inputs', () => {
  for (const answer of ['roll', 'break', 'return']) {
    const result = playFight('colossus-block-' + answer, 'careful', 1);
    assert.ok(result.won, answer);
    assert.deepEqual(result.faults, []);
    const kind = { roll: 'blockLand', break: 'blockBreak', return: 'blockReturn' }[answer];
    assert.equal(result.seen[`colossus:${kind}`], 1);
    if (answer === 'return') assert.equal(result.seen['colossus:stagger'], 1);
  }
});

test('the guardian walks in whole steps of his clips: smooth speed, decisions at a planted foot, a stop before a blow', () => {
  for (const [bot, seed] of [['careful', 2], ['clumsy', 3], ['circler', 7]]) {
    const run = FIGHTS.colossus.setup({ seed }), memory = newMemory(seed);
    let last = null, speed = 0, clip = null, walk = [];
    for (let i = 0; i < 5000 && run.stepName === 'colossus'; i++) {
      step(run, BOTS[bot](run, memory));
      const e = run.enemies.find(x => x.type === 'colossus');
      if (!e) break;
      const now = e.state === 'move' ? e.gait?.clip ?? null : null;
      if (now !== clip) {
        // A walk starts with its start and ends with a stop; a blow never begins mid-step.
        if (now && /^Walk/.test(now)) walk.push(now);
        if (!now && walk.length) {
          assert.equal(walk[0], 'WalkStart', `${bot} ${seed}: a walk began with ${walk[0]}`);
          assert.match(walk.at(-1), /^WalkStop/, `${bot} ${seed}: a walk ended with ${walk.at(-1)}`);
          walk = [];
        }
        if (clip && /^Walk(Start|Loop)/.test(clip) && e.state !== 'move') assert.fail(`${bot} ${seed}: ${e.state} began mid-step at tick ${run.tick}`);
        clip = now;
      }
      if (last && now && /^Walk/.test(now)) {
        const v = Math.hypot(e.x - last.x, e.z - last.z) * 60;
        assert.ok(Math.abs(v - speed) <= .25, `${bot} ${seed}: speed jumped ${speed.toFixed(2)} → ${v.toFixed(2)} at tick ${run.tick}`);
        speed = v;
      } else speed = 0;
      last = now && /^Walk/.test(now) ? { x: e.x, z: e.z } : null;
    }
  }
});

test('a run in the middle of a guardian step goes through JSON and on tick for tick', () => {
  const { run, e } = duel();
  place(run, 13, 0);
  e.avoidUntil = run.tick + 600;
  while (e.gait?.clip !== 'WalkLoop') step(run);
  for (let i = 0; i < 20; i++) step(run);
  const copy = JSON.parse(JSON.stringify(run));
  for (let i = 0; i < 200; i++) { step(run); step(copy); }
  assert.deepEqual(copy.enemies[0], run.enemies[0]);
});

test('short of the stair mouth by less than a whole walk he still casts at a Keeper on the stair', () => {
  const { run, e } = duel();
  Object.assign(e, { x: 0, z: -10, px: 0, pz: -10, fx: 0, fz: -1, avoidUntil: 0 });
  place(run, 0, STAIR.from - 8);
  let tell = false;
  for (let i = 0; i < 720 && !tell; i++) tell = step(run).some(ev => ev.type === 'tell' && ev.id === e.id);
  assert.ok(tell, 'he never cast');
});

test('a target just past the twist turns the feet once, never back again', () => {
  const { run, e } = duel();
  const yaw = 29 * Math.PI / 180;
  Object.assign(e, { fx: Math.sin(yaw), fz: Math.cos(yaw), avoidUntil: Infinity });
  e.gait = { ...newGait(e), feet: 0, at: run.tick };
  const a = 32 * Math.PI / 180;
  place(run, e.x + Math.sin(a) * 4, e.z + Math.cos(a) * 4);
  const turns = [];
  for (let i = 0; i < 240; i++) {
    step(run);
    const clip = e.gait?.clip;
    if (clip && /^Turn/.test(clip) && turns.at(-1) !== clip) turns.push(clip);
  }
  assert.deepEqual(turns, ['Turn45L']);
});

test('limping he walks his dragging loop at seven tenths of his pace, and stops with whole steps short of the Keeper', () => {
  const loop = GAIT.LimpLoopL, walk = GAIT.WalkLoop;
  assert.ok(Math.abs(loop.z.at(-1) / loop.ticks / (walk.z.at(-1) / walk.ticks) - .7) < .03, 'the limp clip is .7 of the walk');
  const { run, e } = duel();
  Object.assign(run.story.guardian, { limp: true, limpLeg: 'l' });
  Object.assign(e, { x: -11, px: -11 });
  place(run, 12, 0);
  e.avoidUntil = run.tick + 900;
  let seen = false;
  for (let i = 0; i < 600 && !seen; i++) { step(run); seen = e.gait?.clip === 'LimpLoopL'; }
  assert.ok(seen, 'he limps');
  // One whole loop, after the pace has settled from the walk's start.
  const first = e.gait.loops;
  for (let i = 0; i < 400 && e.gait.loops === first; i++) step(run);
  const start = e.x, loops = e.gait.loops;
  let ticks = 0;
  for (; ticks < 400 && e.gait.clip === 'LimpLoopL' && e.gait.loops === loops; ticks++) step(run);
  const pace = (e.x - start) / ticks * 60;
  assert.ok(Math.abs(pace - 2.7 * .7) < .2, `limp at ${pace.toFixed(2)} m/s`);
  // He goes on until a stop, never past the Keeper's reach: a limp loop is budgeted whole at its end.
  let stopped = false;
  for (let i = 0; i < 1200 && !stopped; i++) { step(run); stopped = e.gait?.clip == null || /^WalkStop/.test(e.gait.clip); }
  assert.ok(stopped, 'he stops');
  for (let i = 0; i < 300 && e.gait?.clip; i++) step(run);
  const gap = Math.hypot(run.hero.x - e.x, run.hero.z - e.z), reach = e.radius + run.tuning.hero.radius + .25;
  assert.ok(gap >= reach - .05, `he limped to ${gap.toFixed(2)} m, inside his stop distance ${reach.toFixed(2)}`);
});
