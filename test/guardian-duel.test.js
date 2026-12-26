import assert from 'node:assert/strict';
import test from 'node:test';
import { createRun, step } from '../src/sim.js';
import { damage, touches, enemyImpacts } from '../src/enemies.js';
import { afterBlow, choices, keeps, pick, VARIETY, warning, escape, blocks, inArena, swept, stalk, commit, THROW_GAP, deathPlan, PARTS, RISING, LIMP_SPEED, LIMP_WINDUP, END, IMPACTS, SLOW_PACE, PIECE_NAMES, GREAT_GAP, ARM_PLANT, ARM_TEAR, ARM_WAIT } from '../src/colossus.js';
import { LEVELS } from '../src/levels/index.js';
import { COURT, SQUARE, STAIR, ground } from '../src/levels/vigil/land.js';
import { GAIT } from '../src/levels/vigil/gait.js';
import { newGait } from '../src/gait.js';
import { FIGHTS, guardianBlows, playFight } from '../src/lab/fights.js';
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
  // The smash and the backhand are struck from close too: there his step shrinks to nothing.
  assert.deepEqual(choices(run, e, 3.4), ['fist', 'sweep', 'stamp', 'smash']);
  assert.deepEqual(choices(run, e, 4.5), ['fist', 'sweep', 'stamp', 'smash']);
  assert.deepEqual(choices(run, e, 7), ['smash']);
  assert.deepEqual(choices(run, e, 10), ['throw']);
  Object.assign(run.story.guardian, { shed: true });
  assert.deepEqual(choices(run, e, 10), ['throw', 'charge']);
  run.story.guardian.armLost = true;
  assert.deepEqual(choices(run, e, 7), ['backhand']);
  assert.deepEqual(choices(run, e, 3.4), ['fist', 'sweep', 'stamp', 'backhand']);
});

test('a close smash or backhand lands on the Keeper in front, barely steps, and can be escaped', () => {
  for (const move of ['smash', 'backhand']) {
    const { run, e } = duel(), stop = e.radius + run.tuning.hero.radius + .25;
    if (move === 'backhand') Object.assign(run.story.guardian, { shed: true, armLost: true });
    place(run, stop, 0);
    e.move = move;
    const [mark] = warning(run, e), spec = run.tuning.colossus[move];
    assert.ok(Math.hypot(mark.to.x - e.x, mark.to.z - e.z) <= Math.max(0, stop - spec.short) + .1, `${move}: the step shrinks`);
    assert.ok(touches(mark, run.hero, run.tuning.hero.radius), `${move}: the mark covers the Keeper`);
    // Fairly: he stands well inside it, not on its rim.
    assert.ok(Math.hypot(mark.x - run.hero.x, mark.z - run.hero.z) <= mark.r - 1, `${move}: inside, not on the rim`);
    assert.equal(escape(run, e, [mark], mark.to), true, `${move}: a Keeper who reacts gets out`);
  }
});

test('the pick never tells one blow three times running and prefers one unused in his last told blows', () => {
  const { run, e } = duel(), close = ['fist', 'sweep', 'stamp', 'smash'];
  // A blow told twice waits while a whole walk can bring him to another; only with no walk left is it told a third time.
  Object.assign(e, { recent: ['fist', 'smash', 'smash'], last: 'smash' });
  place(run, 8, 0);
  assert.equal(pick(run, e, ['smash']), null);
  place(run, 5, 0);
  assert.equal(pick(run, e, ['smash']), 'smash');
  for (let i = 0; i < 20; i++) assert.notEqual(pick(run, e, close), 'smash');
  // Such a third one is dropped as soon as the Keeper steps in where another blow reaches him.
  e.next = 'smash';
  assert.equal(keeps(e, ['smash']), true);
  assert.equal(keeps(e, close), false);
  e.recent = ['smash', 'fist', 'smash'];
  assert.equal(keeps(e, close), true);
  // One left unused in the last VARIETY told blows is taken before the others.
  Object.assign(e, { recent: ['fist', 'sweep', 'stamp'].slice(-VARIETY), last: 'stamp' });
  for (let i = 0; i < 20; i++) assert.equal(pick(run, e, close), 'smash');
  // Never the one just told or just refused while another is open.
  Object.assign(e, { recent: ['fist', 'sweep', 'stamp', 'smash'], last: 'fist' });
  for (let i = 0; i < 20; i++) assert.ok(!['smash', 'fist'].includes(pick(run, e, close)));
});

test('in a whole duel every close blow of his phase is told and none three times running', () => {
  const rows = [{ name: 'colossus', bot: 'careful', runs: [1, 2, 3, 4, 5].map(seed => playFight('colossus', 'careful', seed)) }];
  const [row] = guardianBlows(rows);
  assert.ok(row.told > 35);
  assert.ok(row.longest <= 2, `longest run ${row.longest}`);
  for (const move of ['fist', 'sweep', 'stamp', 'smash']) assert.ok(row.moves[move].share >= .08, `${move} ${row.moves[move].share}`);
  // The one-armed backhand belongs to the short end after the forearm's moment (a planted smash): told, but seldom.
  assert.ok(row.moves.backhand.told >= 1, `backhand ${row.moves.backhand.told}`);
  for (const r of rows[0].runs) assert.ok(r.armAt !== null && r.armAt < r.kneelAt, `the forearm broke before the end (${r.armAt}, ${r.kneelAt})`);
  assert.equal(row.moves.smash.landed + row.moves.backhand.landed, 0, 'the careful one dodges them all');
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
    run.hero.weapon = 'hammer';
    let hit;
    for (let i = 0; i < 60 && !hit; i++) {
      hit = step(run, { x: -1, strike: i === 0 }).find(ev => ev.type === 'hit' && ev.id === e.id);
    }
    assert.ok(hit?.damage > 0);
    assert.equal(Boolean(hit.guarded), state === 'tell');
    assert.equal(run.story.charge, state === 'tell' ? 0 : 1 / run.tuning.keeper.dawn.hits);
  }
});

test('every fighting pose takes damage and closed stone takes forty percent', () => {
  for (const state of ['move', 'tell', 'strike', 'tired', 'stuck', 'stagger', 'flinch', 'downed', 'kneel']) {
    const { run, e } = duel();
    e.state = state;
    const hit = { type: 'hit', id: e.id, move: 'slash', x: .35, y: 1.1, z: -1 };
    const hp = e.hp, dealt = damage(run, e, 10, [hit]);
    assert.ok(dealt > 0 && hp > e.hp, state);
    assert.ok(PARTS[hit.part], state);
    if (['move', 'tell', 'strike'].includes(state)) assert.equal(dealt, 4);
  }
});

test('plates crack and break where struck, both shins bring the guardian down and it rises slower', () => {
  const { run, e } = duel(), spec = run.tuning.colossus, story = run.story.guardian;
  const strike = (x, y, z, amount) => {
    const hit = { type: 'hit', id: e.id, move: 'slash', x, y, z }, events = [hit];
    const dealt = damage(run, e, amount, events);
    return { hit, events, dealt };
  };
  const left = strike(.35, 1.1, -1, 30);
  assert.equal(left.hit.part, 'shin_l');
  assert.equal(story.parts.shin_l.stage, 'cracked');
  assert.equal(story.parts.shin_r.stage, 'whole');
  assert.equal(left.events.at(-1).type, 'partCracked');
  assert.equal(strike(.35, 1.1, -1, 30).events.at(-1).type, 'partBroken');
  assert.ok(strike(.35, 1.1, -1, 10).dealt > 10 * spec.guard);
  assert.equal(strike(.35, 1.1, 1, 60).hit.part, 'shin_r');
  const events = [];
  LEVELS.vigil.update(run, events);
  assert.equal(e.state, 'downed');
  assert.equal(e.stateTicks, 240);
  assert.ok(events.some(ev => ev.type === 'downed'));
  assert.equal(JSON.parse(JSON.stringify(story.parts)).shin_l.stage, 'broken');
  e.stateTick = e.stateTicks - 1; LEVELS.vigil.update(run, []);
  assert.equal(e.state, 'downed');
  e.stateTick = e.stateTicks; events.length = 0; LEVELS.vigil.update(run, events);
  assert.equal(e.state, 'rising');
  assert.equal(e.stateTicks, RISING);
  assert.ok(story.limp && events.some(ev => ev.type === 'rise' && ev.leg === 'r'));
  assert.equal(story.limpLeg, 'r', 'the shin that broke last');
  e.stateTick = e.stateTicks; LEVELS.vigil.update(run, []);
  assert.equal(e.state, 'move');
  assert.ok(run.tuning.colossus.speed < spec.speed && run.tuning.colossus.fist.tell > spec.fist.tell);
});

test('after the knee crash he rises for a second, neither walking nor striking but hittable, then limps', () => {
  const { run, e } = duel(), spec = run.tuning.colossus, story = run.story.guardian;
  assert.equal(spec.downed, 240);
  assert.equal(LIMP_SPEED, .7);
  assert.equal(LIMP_WINDUP, 1.15);
  place(run, 4.2, 0);
  for (const name of ['shin_r', 'shin_l']) Object.assign(story.parts[name], { hp: 0, stage: 'broken', break: { tick: name === 'shin_l' ? 5 : 3 } });
  let events = step(run);
  assert.equal(e.state, 'downed');
  assert.equal(story.limpLeg, 'l');
  let rose = -1;
  for (let i = 0; i < spec.downed + 40 && rose < 0; i++) if (step(run).some(ev => ev.type === 'rise')) rose = run.tick;
  assert.ok(rose > 0 && e.state === 'rising', `${rose} ${e.state}`);
  const from = { x: e.x, z: e.z };
  for (let i = 1; i < RISING; i++) {
    events = step(run, i === 20 ? { strike: true } : {});
    assert.equal(e.state, 'rising', `tick ${i}`);
    assert.ok(!events.some(ev => ev.type === 'tell' && ev.id === e.id), 'no blow starts');
    assert.equal(e.x, from.x); assert.equal(e.z, from.z);
  }
  const hp = e.hp, hit = { type: 'hit', id: e.id, move: 'slash', x: 4, y: 1.1, z: 0 };
  assert.ok(damage(run, e, 10, [hit]) > 0 && e.hp < hp, 'hittable while rising');
  for (let i = 0; i < 3; i++) step(run);
  assert.equal(e.state === 'rising', false);
  assert.ok(Math.abs(run.tuning.colossus.speed - spec.speed * LIMP_SPEED) < 1e-9);
  assert.ok(Math.abs(run.tuning.colossus.rageSpeed - spec.rageSpeed * LIMP_SPEED) < 1e-9);
  assert.equal(run.tuning.colossus.fist.tell, Math.round(spec.fist.tell * LIMP_WINDUP));
  assert.deepEqual(run.tuning.colossus.stamp.times, spec.stamp.times.map(t => Math.round(t * LIMP_WINDUP)));
});

test('breaking a forearm weakens a fist and a broken shoulder drops the arm', () => {
  const { run, e } = duel(), story = run.story.guardian;
  e.state = 'stuck';
  const hit = { type: 'hit', id: e.id, move: 'slash', x: 2.7, y: .7, z: 1.4 };
  damage(run, e, 70, [hit]);
  assert.equal(hit.part, 'forearm_r');
  assert.equal(story.parts.forearm_r.stage, 'broken');
  e.move = 'fist';
  assert.equal(warning(run, e)[0].harm, 'heavy');
  e.state = 'move';
  const shoulder = { type: 'hit', id: e.id, move: 'throw', x: .4, y: 6.65, z: 1.65 };
  damage(run, e, 70, [shoulder]);
  LEVELS.vigil.update(run, []);
  assert.equal(shoulder.part, 'shoulder_r');
  assert.equal(story.armSide, 'r');
  // The arm is due now; it breaks in his next planted smash, its forearm standing in the floor under the fist.
  assert.equal(story.armLost, false);
  assert.equal(story.armDue, run.tick);
  Object.assign(e, { state: 'stuck', move: 'smash', stateTick: ARM_PLANT, stateTicks: run.tuning.colossus.stuck });
  const events = [];
  LEVELS.vigil.update(run, events);
  assert.equal(story.armLost, true);
  const lost = events.find(ev => ev.type === 'armLost');
  assert.ok(lost?.planted && lost.side === 'r');
  assert.ok(Math.abs(Math.hypot(story.armPlanted.x - (e.x + e.fx * 2.7), story.armPlanted.z - (e.z + e.fz * 2.7)) - 1.4) < .01, 'under the right fist');
  assert.ok(e.stateTicks <= e.stateTick + ARM_TEAR, 'he tears himself free soon');
  assert.ok(!LEVELS.vigil.solids(run).some(s => s.id === 'guardian-arm'), 'the forearm in the floor is no wall');
});

test('a due forearm makes the smash his next blow once ARM_WAIT has gone by without one', () => {
  const { run, e } = duel(), story = run.story.guardian;
  place(run, 3.4, 0);
  run.tick = 1000;
  Object.assign(story, { armDue: run.tick - ARM_WAIT + 1, armSide: 'l' });
  for (let i = 0; i < 6; i++) { e.next = null; e.recent = []; e.last = null; stalk(run, e, []); if (e.next !== 'smash') break; }
  const early = e.next;
  story.armDue = run.tick - ARM_WAIT;
  const seen = new Set();
  for (let i = 0; i < 12; i++) { e.next = null; e.recent = ['fist']; e.last = 'fist'; stalk(run, e, []); seen.add(e.next); }
  assert.deepEqual([...seen], ['smash'], `before the wait it was ${early}`);
});

test('the finish from every fighting state topples the whole body and opens the way to the King', () => {
  for (const state of ['wake', 'move', 'tell', 'strike', 'tired', 'stuck', 'stagger', 'flinch', 'downed', 'rising', 'caught']) {
    const { run, e } = duel(), story = run.story.guardian;
    Object.assign(e, { state, hp: 1 });
    LEVELS.vigil.update(run, []);
    assert.equal(e.state, 'kneel', state);
    LEVELS.vigil.update(run, [{ type: 'hit', id: e.id }]);
    assert.equal(e.state, 'finish', state);
    const seen = [];
    for (let i = 1; i <= e.stateTicks && run.stepName === 'colossus'; i++) {
      e.stateTick = i; run.tick++;
      const events = []; LEVELS.vigil.update(run, events); seen.push(...events);
    }
    assert.equal(run.stepName, 'king', state);
    // One body: no plate leaves him; he falls to a side and breaks where he lies (the view).
    assert.equal(story.collapse.detached.length, 0, state);
    assert.ok(['l', 'r'].includes(story.collapse.side), state);
    assert.equal(story.coreOpen, true);
    for (const type of ['coreStrike', 'goldCracks', 'deathKnee', 'deathImpact', 'dustWave', 'felled']) assert.ok(seen.some(e => e.type === type), type);
    assert.ok(seen.some(e => e.type === 'say' && e.line === 'rest'));
  }
});

test('the end keeps its beats: strike and slow time, stillness, gold, the look, the knee, the fall, the impacts, dust, the head', () => {
  const { run, e } = duel(), story = run.story.guardian;
  Object.assign(e, { hp: 1 });
  LEVELS.vigil.update(run, []);
  LEVELS.vigil.update(run, [{ type: 'hit', id: e.id }]);
  assert.equal(e.state, 'finish');
  assert.equal(e.stateTicks, END.total);
  const at = {}, paces = [];
  for (let i = 1; i <= e.stateTicks && run.stepName === 'colossus'; i++) {
    e.stateTick = i; run.tick++;
    const events = []; LEVELS.vigil.update(run, events);
    paces[i] = run.pace;
    for (const ev of events) (at[ev.type] ??= []).push(i);
  }
  assert.deepEqual(at.coreStrike, [END.strike]);
  assert.deepEqual(at.goldCracks, [END.gold]);
  assert.deepEqual(at.lookDown, [END.look]);
  assert.deepEqual(at.dustWave, [END.dust]);
  // The Keeper's farewell is said in the finish, beside the head, once; the scene holds while it is heard (1.7 s).
  assert.deepEqual(at.say, [END.rest]);
  assert.ok((END.total - END.rest) / 60 >= 1.9);
  assert.deepEqual(at.deathKnee, [END.knee]);
  // Shoulder, chest, head strike the stone a tenth of a second apart as the fall ends.
  assert.deepEqual(at.deathImpact, IMPACTS.map(after => END.fallUntil + after));
  assert.deepEqual(IMPACTS.slice(1).map((t, i) => t - IMPACTS[i]), [6, 6]);
  assert.ok(at.felled[0] >= END.total);
  for (let i = END.strike; i < END.slowUntil; i++) assert.equal(paces[i], SLOW_PACE, `tick ${i}`);
  assert.ok(paces.slice(END.slowUntil).every(pace => pace === 1));
  assert.equal(run.pace, 1);
  // He falls beside the Keeper, never on him: the Keeper's landing and his end place are clear of the lying length
  // (from his middle to where the head lies), and he ends beside the head.
  const head = story.collapse.head, dx = head.x - e.x, dz = head.z - e.z, l2 = dx * dx + dz * dz;
  for (const p of [story.landing, story.keeperEnd]) {
    const k = Math.max(0, Math.min(1, ((p.x - e.x) * dx + (p.z - e.z) * dz) / l2));
    assert.ok(Math.hypot(p.x - e.x - dx * k, p.z - e.z - dz * k) > 2.3, 'clear of the lying length');
  }
  assert.ok(Math.hypot(story.keeperEnd.x - head.x, story.keeperEnd.z - head.z) < 3.4, 'beside the head');
  assert.ok(Math.hypot(run.hero.x - story.keeperEnd.x, run.hero.z - story.keeperEnd.z) < 1e-6, 'the Keeper stays where the scene left him');
  // Beats in order, the head shot after the dust.
  const beats = [END.strike, END.slowUntil, END.gold, END.look, END.out, END.knee, END.fall, END.fallUntil, END.dust, END.settle, END.head, END.keeper, END.rest, END.crane, END.total];
  assert.ok(beats.every((t, i) => !i || t > beats[i - 1]));
  assert.equal(END.gold - END.slowUntil, 36, 'stillness .6 s');
  assert.equal(END.look - END.gold, 72, 'gold cracks 1.2 s');
  assert.equal(END.fallUntil - END.fall, 90, 'the fall 1.5 s');
  // He settles flat in the dust within its first half second; the Keeper stands still a second before his line; the
  // eye rises over him for at least three seconds from it.
  assert.ok(END.settle - END.dust <= 30, 'settled in the dust');
  assert.equal(END.rest - END.keeper, 60, 'still a second before the line');
  assert.ok(END.crane - END.rest >= 180, 'the crane rises slowly');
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
  // One great break at a time: the arm waits until the cape's has finished, then for his planted smash.
  assert.deepEqual(events.filter(ev => ['shed', 'armLost'].includes(ev.type)).map(ev => ev.type), ['shed']);
  Object.assign(e, { state: 'stuck', move: 'smash', stateTick: ARM_PLANT, stateTicks: 999 });
  LEVELS.vigil.update(run, events);
  assert.deepEqual(events.filter(ev => ['shed', 'armLost'].includes(ev.type)).map(ev => ev.type), ['shed']);
  run.tick += GREAT_GAP;
  LEVELS.vigil.update(run, events);
  assert.deepEqual(events.filter(ev => ['shed', 'armLost'].includes(ev.type)).map(ev => ev.type), ['shed', 'armLost']);
  assert.ok(run.story.guardian.armPlanted);
  e.state = 'move';
  e.hp = e.maxHp;
  events.length = 0;
  LEVELS.vigil.update(run, events);
  assert.ok(run.story.guardian.shed && run.story.guardian.armLost);
  assert.ok(!events.some(ev => ev.type === 'shed' || ev.type === 'armLost'));
  const contact = (x, y, z, move = 'throw') => [{ type: 'hit', id: e.id, move, x, y, z }];
  const weak = 10 * run.tuning.colossus.weakSpot;
  assert.equal(damage(run, e, 10, contact(1, 5.8, 0)), weak);
  assert.equal(damage(run, e, 10, contact(-1, 5.8, 0)), 10 * run.tuning.colossus.guard * 1.18);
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
    run.hero.weapon = 'hammer';
    let hit;
    for (let i = 0; i < 100 && !hit; i++) {
      hit = step(run, { x: -.01, strike: i === 0, hold: i < 14 }).find(ev => ev.type === 'hit' && ev.id === e.id);
    }
    assert.equal(hit?.move, 'crack');
    assert.equal(Boolean(hit.guarded), state === 'tell');
    const { guard, crackSpot } = run.tuning.colossus;
    assert.equal(hit.damage, run.tuning.keeper.crack.damage * run.tuning.fire.damage * (state === 'tell' ? guard : crackSpot));
  }
});

test('an ordinary held spear hits the guardian surface at crack height and does more damage from the front', () => {
  const hits = [];
  for (const side of [1, -1]) {
    const { run, e } = duel();
    place(run, side * 11, 0);
    run.hero.weapon = 'spear';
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
    const cost = run.tuning.vigil.life[harm] * run.tuning.vigil.life.guardian;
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
  assert.ok(Math.abs(e.hp - e.maxHp * (.5 + run.tuning.colossus.catchHeal)) < 1e-9);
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
  assert.equal(run.story.life, 1 - run.tuning.vigil.life.crush * run.tuning.vigil.life.guardian);
  LEVELS.vigil.update(run, [{ type: 'hurt', by: 'raider', harm: 'light' }]);
  assert.equal(run.story.life, 1 - run.tuning.vigil.life.crush * run.tuning.vigil.life.guardian - run.tuning.vigil.life.light);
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
  const end = run.tick + run.tuning.colossus.kneel + run.tuning.colossus.finish;
  while (run.tick < end && run.stepName === 'colossus') step(run);
  assert.equal(run.stepName, 'king');
  assert.equal(run.story.guardian.x, -5);
  assert.equal(run.story.guardian.z, 6);
  assert.deepEqual(run.story.guardian.facing, { fx: 0, fz: 1 });
  // He ends beside the head of the lying statue, his length (6.5 m to the head) from where he knelt.
  assert.ok(Math.hypot(run.hero.x + 5, run.hero.z - 6) < 8.5);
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
  const start = run.tick, end = start + run.tuning.colossus.kneel + run.tuning.colossus.finish;
  while (run.tick < end && run.stepName === 'colossus') {
    step(run, { x: -1, strike: true, dash: (run.tick - start) % 60 === 0 });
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
  // Bots and seeds that once caught the gait out: the fallen arm in the way, a limp ending in a stop.
  for (const [bot, seed] of [['careful', 2], ['clumsy', 3], ['circler', 7], ['clumsy', 15], ['clumsy', 24], ['clumsy', 36], ['circler', 25], ['circler', 27]]) {
    const run = FIGHTS.colossus.setup({ seed }), memory = newMemory(seed);
    let last = null, speed = 0, clip = null, walk = [], tick = -1;
    for (let i = 0; i < 5000 && run.stepName === 'colossus'; i++) {
      step(run, BOTS[bot](run, memory));
      // A great moment holds the world still: those steps keep the tick and move nothing.
      if (run.tick === tick) continue;
      tick = run.tick;
      const e = run.enemies.find(x => x.type === 'colossus');
      if (!e) break;
      const now = e.state === 'move' ? e.gait?.clip ?? null : null;
      if (now !== clip) {
        // A walk starts with its start and ends with a stop; a blow never begins mid-step.
        if (now && /^(Walk|Limp)/.test(now)) walk.push(now);
        if (!now && walk.length) {
          assert.equal(walk[0], 'WalkStart', `${bot} ${seed}: a walk began with ${walk[0]}`);
          assert.match(walk.at(-1), /^WalkStop/, `${bot} ${seed}: a walk ended with ${walk.at(-1)}`);
          walk = [];
        }
        if (clip && /^Walk(Start|Loop)/.test(clip) && e.state !== 'move') assert.fail(`${bot} ${seed}: ${e.state} began mid-step at tick ${run.tick}`);
        clip = now;
      }
      if (last && now && /^(Walk|Limp)/.test(now)) {
        const v = Math.hypot(e.x - last.x, e.z - last.z) * 60;
        assert.ok(Math.abs(v - speed) <= .25, `${bot} ${seed}: speed jumped ${speed.toFixed(2)} → ${v.toFixed(2)} at tick ${run.tick}`);
        speed = v;
      } else speed = 0;
      last = now && /^(Walk|Limp)/.test(now) ? { x: e.x, z: e.z } : null;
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

// The driver ran past him up the stair into the court (25 Dec): from there only the throw reaches the Keeper, and it
// waited for two other blows that could never come. Now he keeps throwing, each block avoidable.
test('with the Keeper on the stair or in the court he throws about every three and a half seconds, each block avoidable', () => {
  for (const [where, z] of [['stair', STAIR.from - 12], ['court', COURT.south - 6]]) {
    const { run, e } = duel();
    Object.assign(e, { x: 0, z: -10, px: 0, pz: -10, fx: 0, fz: -1, avoidUntil: 0 });
    let side = -2.5, tells = [], faults = [];
    place(run, side, z);
    const hearts = run.hero.hearts;
    for (let i = 0; i < 2400; i++) {
      // the Keeper stands; after each throw is told he steps to the other side (its landing spot was where he stood)
      place(run, side, z);
      for (const ev of step(run)) if (ev.type === 'tell' && ev.id === e.id) {
        tells.push({ tick: run.tick, move: e.move });
        const marks = run.marks.filter(m => !m.done && m.enemyId === e.id && m.due > run.tick);
        if (!escape({ ...run, marks: run.marks.filter(m => !marks.includes(m)) }, e, marks.map(m => ({ ...m, total: m.due - run.tick })), e.to ?? e)) faults.push(run.tick);
        side = -side;
      }
    }
    assert.ok(tells.length >= 8, `${where}: ${tells.length} blows in 40 s`);
    assert.ok(tells.every(t => t.move === 'throw'), `${where}: ${tells.map(t => t.move)}`);
    const gaps = tells.slice(1).map((t, i) => t.tick - tells[i].tick);
    assert.ok(Math.max(...gaps) <= 240, `${where}: gaps ${gaps}`);
    assert.ok(Math.min(...gaps) >= THROW_GAP, `${where}: gaps ${gaps}`);
    assert.deepEqual(faults, [], `${where}: a block he could not get out of`);
    assert.equal(run.hero.hearts, hearts, `${where}: a block struck the Keeper who stepped aside`);
  }
});

// Review gw-r2 M6 (26 Dec): with the cape broken a Keeper up the stair drew charges that ended at the rim, and at the
// stair's foot or the bridge's end he stood up to 16 s between blows (the walk to the middle, close blows that could
// not reach, a throw refused for its band). Off the square he now has his own choice (offSquareChoices).
test('with the Keeper off the square, before and after each great break, no more than 6 s from one blow to the next, and every blow reaches him', () => {
  const places = { foot: [0, STAIR.from - .5], 'foot, aside': [2, STAIR.from - 3], stair: [0, STAIR.from - 9], court: [4, COURT.south - 9], 'bridge end': [0, SQUARE.r + 1.5], 'bridge stub': [0, SQUARE.r + 3] };
  const faults = [];
  for (const phase of ['whole', 'shed', 'arm', 'limp']) for (const [where, [x, z]] of Object.entries(places)) {
    const run = createRun({ level: 'vigil', step: 'colossus', seed: 1 }), e = run.enemies.find(en => en.type === 'colossus');
    for (let i = 0; i < 300; i++) step(run, {});
    const g = run.story.guardian;
    if (phase !== 'whole') e.hp = e.maxHp * .55;
    if (phase === 'arm' || phase === 'limp') Object.assign(g, { armLost: true, armSide: 'l', armDue: run.tick });
    if (phase === 'limp') Object.assign(g, { limp: true, limpLeg: 'r' });
    let wait = 0, worst = 0, told = 0;
    for (let i = 0; i < 2400; i++) {
      place(run, x, z);
      run.hero.immune = run.tick + 99;
      run.story.life = 1;
      if (phase !== 'whole') g.greatAt = -1e9;
      for (const ev of step(run, {})) if (ev.type === 'tell' && ev.id === e.id) {
        told++;
        const marks = run.marks.filter(m => !m.done && m.cast === ev.cast);
        if (!marks.some(m => touches(m, run.hero, run.tuning.hero.radius))) faults.push(`${phase} ${where}: a ${ev.move} that cannot reach him`);
      }
      if (['tell', 'strike', 'stuck'].includes(e.state)) wait = 0;
      else if (told) worst = Math.max(worst, ++wait);
    }
    if (told < 6) faults.push(`${phase} ${where}: only ${told} blows in 40 s`);
    if (worst > 360) faults.push(`${phase} ${where}: ${(worst / 60).toFixed(1)} s without a blow`);
  }
  assert.deepEqual(faults, []);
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
  // Rising from the knee crash slows his tuned speed to LIMP_SPEED; the gait walks at that pace.
  const spec = run.tuning.colossus;
  run.tuning = { ...run.tuning, colossus: { ...spec, speed: spec.speed * LIMP_SPEED, rageSpeed: spec.rageSpeed * LIMP_SPEED } };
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

// Review gw-r2 Low 12 (26 Dec): the plan's room check joined four insideSquare() calls, which return a point either way,
// so a side whose head would lie past the rim was never marked down.
test('he falls to the side with room: a head past the rim marks a side down when the other fits', () => {
  const run = createRun({ level: 'vigil', step: 'colossus', seed: 7 }), e = run.enemies[0];
  Object.assign(e, { x: 0, z: -11, px: 0, pz: -11, fx: 1, fz: 0 });
  const fits = plan => Math.hypot(plan.head.x - SQUARE.x, plan.head.z - SQUARE.z) + 2.3 <= SQUARE.r;
  const left = deathPlan(run, e, 'l'), right = deathPlan(run, e, 'r');
  assert.ok(!fits(left) && fits(right), `the case needs one side out: left head ${left.head.x.toFixed(1)},${left.head.z.toFixed(1)}, right ${right.head.x.toFixed(1)},${right.head.z.toFixed(1)}`);
  assert.equal(deathPlan(run, e).side, 'r', 'he fell with his head past the rim');
});
