import assert from 'node:assert/strict';
import test from 'node:test';
import { readFile } from 'node:fs/promises';
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { POWERS, greatMoment, record } from '../src/arsenal.js';
import { damage, distance, enemyImpacts, GLINT, hittable, moveEnemies, position } from '../src/enemies.js';
import { END, PARTS, SLOW_PACE, warning } from '../src/colossus.js';
import { guardianMoments } from '../src/levels/vigil/script.js';
import { LEVELS } from '../src/levels/index.js';
import { createRun, step } from '../src/sim.js';
import { FIGHTS } from '../src/lab/fights.js';
import { BOTS, newMemory } from '../src/lab/bots.js';
import { createInspector } from '../src/lab/inspect.js';
import { aim, specOf } from '../src/shadow.js';
import { HAMMER, TAKINGS } from '../src/levels/vigil/takings.js';
import { TUNING } from '../src/tuning.js';
import { SOUNDS } from '../src/sound/effects.js';
import { makeHero } from '../src/view/hero.js';
import { stone, shared, toon } from '../src/view/light.js';
import { build as makeVigilStage } from '../src/view/stages/vigil/index.js';
import { makeShadow } from '../src/view/shadow.js';
import { CORE_HAND, coreSize, downedLight, guardianLight, heartbeat, heldJoints, loadMaps, makeColossus, WAKE_BURST, WAKE_RELEASE, WAKE_SWAP } from '../src/view/colossus.js';
import { RUBBLE, rubbleKeep, rubbleRestSpot } from '../src/view/guardian-chunks.js';
import { GAIT } from '../src/levels/vigil/gait.js';
import { makeFoes } from '../src/view/foes.js';
import { makeEffects } from '../src/view/effects.js';
import { awake, BRAZIERS, COURT, GUARDIAN, STATUES, SQUARE, STAIR, PILLARS, ground } from '../src/levels/vigil/land.js';
import { easePillars, layStatues, makeFightCracks, makeRuin } from '../src/view/stages/vigil/state.js';
import { createCamera } from '../src/camera.js';
import { camera as vigilCamera, finishPose, heroPose, vigilShot } from '../src/view/stages/vigil/camera.js';
import { HEAD_EYE, HEAD_GAP, headRest, spearCatchPoint } from '../src/view/stages/vigil/scene.js';

// The shipped body is ONE skinned statue (public/guardian-body.glb has _CAV): the plate tests below that measure rigid
// plates leaving the body, raw cores under them, or the plate chunk file against the plates, wait for the great breaks
// and the baked end (openspec last-keeper, whole guardian steps b to d), which replace them.
const WHOLE = (() => {
  const file = readFileSync(new URL('../public/guardian-body.glb', import.meta.url));
  const json = JSON.parse(file.toString('utf8', 20, 20 + file.readUInt32LE(12)));
  return json.meshes.some(mesh => mesh.primitives.some(p => p.attributes._CAV !== undefined));
})();
const PLATES = WHOLE && 'plates only: the whole statue keeps his shape (whole guardian, steps b to d)';

const make = name => createRun({ level: 'vigil', step: name, seed: 7 });
const update = (run, events = []) => { LEVELS.vigil.update(run, events); return events; };
const foe = run => run.enemies[0];
const lost = events => events.filter(e => e.type === 'lost').map(e => e.name);
const hurt = () => ({ type: 'hurt', by: 'shadow' });
// A blow that empties the Keeper's life bar: four fires, four lives.
const drain = run => { run.story.life = .01; return hurt(); };
const hit = run => ({ type: 'hit', id: foe(run).id });

function advance(run, ticks) {
  run.tick += ticks;
  run.stepTick += ticks;
}

function quietKing() {
  const run = make('king');
  const enemy = foe(run);
  Object.assign(enemy, { state: 'tired', stateTicks: 20000, stateTick: 0, x: 0, z: -6, px: 0, pz: -6 });
  return run;
}

test('the King refuses pillars when his body closes the only walk out', () => {
  const tuning = { ...TUNING, king: { ...TUNING.king, pillars: { ...TUNING.shadow.pillars, spread: 6 } } };
  // A narrow recess at the north wall leaves a single way south, through the King.
  for (const airy of [true, false]) {
    const run = createRun({ level: 'vigil', step: 'king', seed: 7, tuning }), enemy = foe(run);
    Object.assign(run.hero, { x: 0, z: -62.65 });
    Object.assign(enemy, { x: 0, z: -60.55, fx: 0, fz: -1, state: 'move', phase: 2, next: 'pillars', airy });
    run.solids = [-1.1, 1.1].map(x => ({ box: true, x, z: -61, hx: .55, hz: 2.2 }));
    const events = [];
    moveEnemies(run, events);
    assert.equal(events.some(e => e.type === 'tell' && e.move === 'pillars'), airy);
    assert.equal(run.marks.length, airy ? 4 : 0);
  }
});

test('the four powers go in order and their pillars fade', () => {
  const run = quietKing();
  for (let i = 0; i < POWERS.length; i++) {
    assert.deepEqual(lost(update(run, [drain(run)])), [POWERS[i]]);
    assert.equal(run.story.powers[POWERS[i]], false);
    assert.equal(run.story.pillars[i], 1);
    const wait = TAKINGS[POWERS[i]]?.out ?? 0;
    for (let t = 0; t < wait + run.tuning.king.fade; t++) {
      advance(run, 1);
      update(run);
      if (t < wait - 1) assert.equal(run.story.pillars[i], 1);
    }
    assert.ok(run.story.pillars[i] < 1e-8);
    advance(run, Math.max(0, run.tuning.king.gap - run.tuning.king.fade - wait));
  }
  assert.ok(Object.values(run.story.powers).every(p => !p));
  // The fourth fire's film (taking 4) and the stillness after it run out first.
  for (let i = 0; i < 600 && ['catch', 'still'].includes(foe(run).state); i++) { advance(run, 1); update(run); }
  assert.equal(foe(run).next, null, 'the fourth loss does not set the last blow');
  update(run, [drain(run)]);
  assert.equal(foe(run).next, 'last');
});

test('the fourth loss: its film, then both fighters held for sixty story ticks even without freeze', () => {
  const run = quietKing();
  Object.assign(run.story.powers, { hammer: false, spear: false, dawn: false });
  const enemy = foe(run), spec = specOf(run);
  assert.deepEqual(lost(update(run, [drain(run)])), ['fire']);
  // The flame's film (taking 4) first: the sword breaks in it, and the stillness follows its last tick.
  assert.equal(enemy.state, 'catch');
  for (let i = 0; i < 400 && enemy.state === 'catch'; i++) step(run);
  assert.equal(run.story.sword, 'broken');
  const start = position(run.hero), { y, vy } = run.hero, tick = run.tick;
  assert.equal(enemy.state, 'still');
  for (let i = 0; i < spec.still - 1; i++) {
    run.freeze = 0; // Reduced motion drains hit-stop before stepping.
    step(run, { x: 1, strike: true });
    assert.equal(enemy.state, 'still');
    assert.deepEqual(position(run.hero), start);
    assert.equal(run.hero.y, y);
    assert.equal(run.hero.vy, vy);
    assert.equal(run.hero.state, 'move');
  }
  assert.equal(run.tick, tick + spec.still - 1);
  step(run);
  assert.notEqual(enemy.state, 'still');
});

test('an empty life bar costs one fire and the bar is full again; a hit that leaves life costs none', () => {
  const run = quietKing(), spec = run.tuning.vigil.life;
  // The King's light blow takes `king` times its harm: it leaves life, and no fire goes.
  assert.deepEqual(lost(update(run, [{ ...hurt(), harm: 'light' }])), []);
  assert.ok(Math.abs(run.story.life - (1 - spec.light * spec.king)) < 1e-9);
  assert.deepEqual(lost(update(run, [drain(run)])), ['hammer']);
  assert.equal(run.story.life, 1);
  advance(run, 300);
  assert.deepEqual(lost(update(run, [drain(run)])), ['spear']);
});

test('the King\'s health takes no fire: only the Keeper\'s empty bar does', () => {
  const run = quietKing(), enemy = foe(run);
  damage(run, enemy, enemy.maxHp * .45, []);
  assert.deepEqual(lost(update(run)), []);
  assert.ok(Object.values(run.story.powers).every(Boolean));
  advance(run, 3000);
  assert.deepEqual(lost(update(run)), [], 'no fire goes by time alone while the Keeper fights in the arena');
});
test('110 seconds queues the last blow even without a King hit', () => {
  const run = quietKing();
  advance(run, 6599);
  update(run);
  assert.equal(foe(run).next, null);
  advance(run, 1);
  assert.ok(update(run).some(e => e.type === 'doom'));
  assert.equal(foe(run).next, 'last');
});

test('the last blow comes within three metres of the King even on the far bridge', t => {
  let impactFrom;
  const updateStory = LEVELS.vigil.update;
  // Observe the end of the combat tick before the sacrifice moves the King onto its stage.
  t.mock.method(LEVELS.vigil, 'update', (run, events) => {
    if (events.some(e => e.type === 'strike' && e.move === 'last')) impactFrom = position(run.enemies.find(e => e.type === 'shadow'));
    updateStory(run, events);
  });
  for (const at of [{ x: 0, z: -4 }, { x: 3, z: 70 }, { x: 12, z: 5 }]) {
    const run = quietKing(), enemy = foe(run);
    Object.assign(run.hero, at);
    advance(run, specOf(run).deadline);
    update(run);
    let strike;
    for (let i = 0; i < 200 && !strike; i++) {
      strike = step(run).find(e => e.type === 'strike' && e.move === 'last');
    }
    assert.ok(strike);
    assert.ok(distance(impactFrom, strike) <= 3, `last landed ${distance(impactFrom, strike)} m away`);
    assert.equal(run.story.end, 'lost');
  }
  const run = make('bridge'), inspector = createInspector(run);
  let last;
  for (let i = 0; i < 24000 && !last; i++) {
    const events = step(run);
    inspector.look(events);
    last = events.find(e => e.type === 'strike' && e.move === 'last');
  }
  assert.ok(last);
  assert.ok(distance(impactFrom, last) <= 3);
  assert.deepEqual(inspector.faults, []);
});

test('a King kneeling at 110 seconds can still be struck, then gets up soon enough to end the duel in time', () => {
  const run = quietKing(), enemy = foe(run), spec = specOf(run);
  for (const name of POWERS) run.story.powers[name] = false;
  advance(run, spec.deadline - 1);
  Object.assign(enemy, { phase: 2, hp: 1 });
  update(run);
  assert.equal(enemy.state, 'kneel');
  for (let i = 0; i < 45; i++) step(run);
  assert.equal(hittable(enemy), true);
  assert.equal(enemy.state, 'kneel');
  assert.equal(enemy.next, null);
  for (let i = 45; i < spec.lateKneel - 1; i++) step(run);
  assert.equal(enemy.state, 'kneel');
  assert.ok(step(run).some(e => e.type === 'doom'));
  assert.equal(enemy.next, 'last');
  // The slowed last blow lands and the duel is over before 120 seconds of play.
  let seconds = run.stepTick / 60;
  while (!run.story.end) { step(run); seconds += 1 / 60 / run.pace; }
  assert.ok(seconds <= 120, `${seconds.toFixed(1)} s`);
});

function dawn(run) {
  run.story.charge = 1;
  step(run, { power: true });
  let events = [];
  for (let i = 0; i < 60 && !events.some(e => e.type === 'hit'); i++) events = step(run);
  assert.ok(events.some(e => e.type === 'hit' && e.move === 'dawn'));
  return events;
}

test('the Dawn neither damages nor staggers the King during the roar or catch', () => {
  for (const state of ['roar', 'catch']) {
    const run = quietKing(), enemy = foe(run);
    run.story.powers.hammer = false;
    run.story.powers.spear = false;
    Object.assign(enemy, { state, stateTick: 0, stateTicks: 100, phase: 2, hp: enemy.maxHp / 2 });
    const hp = enemy.hp;
    const events = state === 'roar' ? dawn(run) : (() => {
      run.story.charge = 1;
      const events = [];
      for (let t = 0; t < 60; t++) events.push(...step(run, { power: true }));
      return events;
    })();
    assert.equal(enemy.state, state);
    assert.equal(enemy.hp, hp);
    assert.ok(!events.some(e => e.type === 'flinch'));
  }
});

test('a Dawn stagger brings the leaping King to the ground', () => {
  const run = quietKing(), enemy = foe(run);
  Object.assign(enemy, { state: 'tell', move: 'leap', stateTick: 50, stateTicks: 100, airy: true,
    from: position(enemy), to: { x: 0, z: -8 } });
  const events = dawn(run);
  assert.ok(events.some(e => e.type === 'flinch'));
  assert.equal(enemy.state, 'flinch');
  assert.equal(enemy.airy, false);
  assert.equal(hittable(enemy), true);
});

test('a real sword hit and a King impact that empties the bar on the same tick take one power', () => {
  const run = quietKing(), enemy = foe(run);
  enemy.hp = enemy.maxHp * .8 + 1;
  run.story.life = .05;
  step(run, { strike: true });
  for (let i = 1; i < run.tuning.keeper.slash.times[0]; i++) step(run);
  Object.assign(enemy, { state: 'tell', move: 'breath', impact: run.tick + 1, stateTicks: 50, stateTick: 49 });
  run.marks = [{ ...position(run.hero), kind: 'circle', r: 3, fx: 0, fz: 1,
    enemyId: enemy.id, id: 2, cast: 2, total: 50, due: run.tick + 1, t: 49, harm: 'medium' }];
  const events = step(run);
  assert.ok(events.findIndex(e => e.type === 'hit') >= 0);
  assert.ok(events.findIndex(e => e.type === 'hurt') > events.findIndex(e => e.type === 'hit'));
  assert.deepEqual(lost(events), ['hammer']);
  assert.ok(enemy.hp < enemy.maxHp * .8 + 1, 'the hit landed');
  assert.equal(enemy.state, 'catch');
});

test('the hammer catch happens even during a sword wind-up', () => {
  const run = quietKing(), enemy = foe(run);
  step(run, { strike: true });
  assert.equal(run.hero.move.name, 'slash');
  const events = update(run, [drain(run)]);
  assert.ok(events.some(e => e.type === 'catch'));
  assert.equal(enemy.state, 'catch');
  assert.equal(hittable(enemy), false);
  assert.deepEqual(run.marks, []);
  assert.equal(run.hero.move.name, 'slash');
});

test('catching the hammer cuts an ongoing smash and forgets its next press', () => {
  const run = quietKing(), enemy = foe(run);
  Object.assign(run.hero, { state: 'strike', stateTick: 2, strikePhase: 'windup', move: record(run, 'smash', 3) });
  run.buffer.strike = true;
  run.buttons.strike = true;
  const events = update(run, [drain(run)]);
  assert.ok(events.some(e => e.type === 'catch'));
  assert.equal(enemy.state, 'catch');
  assert.ok(step(run).some(e => e.type === 'dropped' && e.move === 'smash'));
  assert.equal(run.hero.state, 'move');
  assert.equal(run.buffer.strike, false);
  for (let i = 0; i < run.tuning.king.catch - 1; i++) step(run);
  assert.notEqual(enemy.state, 'catch');
});

test('the guardian low sweep hits below .35 m and misses above it', () => {
  for (const [height, expected] of [[.35, true], [.351, false]]) {
    const run = make('colossus'), enemy = foe(run);
    Object.assign(enemy, { state: 'tell', move: 'sweep', impact: 64 });
    assert.equal(warning(run, enemy)[0].harm, 'heavy');
    Object.assign(run.hero, { x: enemy.x - 4, z: enemy.z, y: height });
    run.tick = 64;
    run.marks = warning(run, enemy).map(mark => ({ ...mark, enemyId: enemy.id, due: run.tick, cast: 2 }));
    let hit = false;
    enemyImpacts(run, () => { hit = true; return true; }, []);
    assert.equal(hit, expected);
  }
});

test('each vigil boss impact glints twelve ticks before it lands', () => {
  const cases = [
    [make('colossus'), 'stomp', [60, 84], 'glintGuardian'],
    [make('king'), 'pillars', [74, 90, 106, 122], 'glintKing'],
    [make('king'), 'last', [60], 'glintLast']
  ];
  for (const [run, move, times, sound] of cases) {
    const enemy = foe(run);
    Object.assign(enemy, { state: 'tell', move, impact: times[0], castHit: false });
    // As aim() gives them: the King's marks carry a harm only in the vigil.
    const harm = run.level === 'vigil' ? 'medium' : undefined;
    run.marks = times.map((due, id) => ({ ...position(enemy), kind: 'circle', r: 0, total: due, due, enemyId: enemy.id, cast: 1, id, ...(harm ? { harm } : {}) }));
    const glints = [];
    for (let t = 1; t <= times.at(-1); t++) {
      run.tick = t;
      const events = [];
      enemyImpacts(run, () => false, events);
      for (const event of events.filter(e => e.type === 'glint')) glints.push([t, SOUNDS.glint.choose(event)]);
    }
    assert.deepEqual(glints, sound ? times.map(due => [due - GLINT, sound]) : []);
  }
});

test('the guardian kneels instead of dying and finishes itself after four seconds', () => {
  const run = make('colossus'), enemy = foe(run);
  damage(run, enemy, enemy.maxHp, []);
  assert.equal(enemy.hp, 1);
  assert.ok(update(run).some(e => e.type === 'kneel'));
  assert.equal(enemy.state, 'kneel');
  while (run.tick - run.story.guardian.kneelAt < 239) assert.ok(!step(run).some(e => e.type === 'finish'));
  assert.ok(step(run).some(e => e.type === 'finish' && e.auto));
  assert.equal(enemy.state, 'finish');
  assert.equal(run.hero.state, 'move');
  assert.deepEqual(run.marks, []);
  assert.equal(enemy.stateTicks, run.tuning.colossus.finish);
  const at = position(run.hero);
  while (enemy.stateTick < enemy.stateTicks - 1) {
    const pressed = enemy.stateTick % 2 === 0;
    assert.ok(!step(run, { strike: pressed, dash: pressed, jump: pressed, power: pressed, x: 1 }).some(e => ['windup', 'dash', 'jump'].includes(e.type)));
    // Held where he stood until his blow; then the rules keep him on the picture's line: his landing, and his walk to
    // the head of the lying statue (colossus.keeperPath).
    if (enemy.stateTick < 60) assert.deepEqual(position(run.hero), at);
  }
  assert.deepEqual(position(run.hero), position(run.story.guardian.keeperEnd));
  assert.ok(step(run).some(e => e.type === 'felled'));
  assert.equal(run.stepName, 'king');
});

test('a landed blow on the guardian knees begins the same finish immediately', () => {
  const run = make('colossus'), enemy = foe(run);
  enemy.hp = 1;
  update(run);
  Object.assign(run.hero, { x: enemy.x - 3.5, z: enemy.z, fx: 1, fz: 0 });
  let events = step(run, { strike: true });
  for (let i = 0; i < 30 && !events.some(e => e.type === 'finish'); i++) events = step(run);
  assert.ok(events.some(e => e.type === 'hit' && e.move === 'slash'));
  const finish = events.find(e => e.type === 'finish');
  assert.ok(finish && !finish.auto);
  assert.equal(enemy.stateTicks, run.tuning.colossus.finish);
});

test('the guardian finish interrupts an air dash and the Keeper lands during the finish', () => {
  const run = make('colossus'), enemy = foe(run), spec = run.tuning.colossus;
  enemy.hp = 1;
  update(run);
  while (run.freeze) step(run);
  advance(run, spec.kneel - 5);
  step(run, { jump: true });
  step(run, { dash: true });
  assert.equal(run.hero.state, 'dash');
  step(run);
  step(run);
  assert.ok(step(run).some(e => e.type === 'finish' && e.auto));
  assert.ok(run.hero.air > 0);
  assert.equal(run.hero.state, 'move');
  let landed = false;
  const end = run.tick + spec.finish;
  while (run.tick < end) if (step(run).some(e => e.type === 'land')) landed = true;
  assert.ok(landed);
  assert.equal(run.hero.air, 0);
  assert.equal(run.hero.y, LEVELS.vigil.height(run.hero.x, run.hero.z));
  assert.equal(run.stepName, 'king');
});

test('starting on the guardian step wakes exactly one guardian', () => {
  const run = make('colossus');
  assert.equal(run.enemies.length, 1);
  assert.equal(foe(run).type, 'colossus');
  assert.equal(foe(run).state, 'wake');
  assert.equal(run.story.guardian.awake, true);
});

test('the wake speaks Tavi’s line once from either the guardian start or the horde', () => {
  for (const from of ['colossus', 'horde']) {
    const run = make(from);
    if (from === 'horde') {
      run.story.wave = run.tuning.vigil.waves.length;
      run.story.waveAt = run.tick;
    }
    const spoken = [];
    for (let i = 0; i < run.tuning.colossus.wake + 10; i++) {
      for (const event of step(run)) if (event.type === 'say' && event.line === 'moving') spoken.push(foe(run).stateTick);
    }
    assert.equal(run.stepName, 'colossus');
    assert.equal(spoken.length, 1, from);
    assert.ok(spoken[0] <= 2, `${from}: the wake speaks at ${spoken[0]}`);
  }
});

test('while the row of fires shows a loss after the catch no blow of the King lands, the fourth included', () => {
  let spared = 0;
  for (const seed of [3, 7, 11]) {
    const run = createRun({ level: 'vigil', step: 'king', seed }), spare = run.tuning.king.spare;
    let lostAt = null, taken = 0;
    for (let i = 0; i < 200 * 60 && run.stepName === 'king'; i++) {
      const events = step(run);
      for (const e of events) if (e.type === 'lost') { taken++; lostAt = taken > 1 ? run.tick : null; }
      if (lostAt !== null && run.tick > lostAt && run.tick - lostAt <= spare) {   // the blow that took the fire is on its own tick
        assert.ok(!events.some(e => e.type === 'hurt'), `seed ${seed}: hurt ${run.tick - lostAt} ticks after a loss`);
        if (run.tick - lostAt === spare) spared++;
      }
    }
  }
  assert.ok(spared >= 3, `middle losses seen: ${spared}`);
});

test('risen, the King stands .8 s where he rose before he moves or warns', () => {
  for (const seed of [3, 7]) {
    const run = createRun({ level: 'vigil', step: 'king', seed }), stance = run.tuning.king.stance;
    let at = null;
    for (let i = 0; i < 120 * 60 && run.stepName === 'king'; i++) {
      const events = step(run), king = run.enemies.find(e => e.type === 'shadow');
      if (!at && run.story.stance) at = { x: king.x, z: king.z, tick: run.tick };
      if (at && run.tick < at.tick + stance) {
        assert.ok(Math.hypot(king.x - at.x, king.z - at.z) < 1e-9, `seed ${seed}: moved ${run.tick - at.tick} ticks into his stance`);
        assert.ok(!events.some(e => e.type === 'glint' || e.type === 'tell'), `seed ${seed}: warned in his stance`);
      }
      if (at && run.tick > at.tick + stance) break;
    }
    assert.ok(at, `seed ${seed}: no stance`);
  }
});

test('idle passes both duels and a won King has the same next step', () => {
  const idle = make('colossus');
  for (let i = 0; i < 260 * 60 && idle.stepName !== 'fall'; i++) step(idle);
  assert.equal(idle.stepName, 'fall');
  assert.equal(idle.story.end, 'lost');
  const won = quietKing();
  for (const name of POWERS) won.story.powers[name] = false;
  Object.assign(foe(won), { state: 'kneel', hp: 1, phase: 2 });
  update(won, [hit(won)]);
  assert.equal(won.story.end, 'won');
  for (const run of [idle, won]) {
    assert.equal(run.stepName, 'fall');
    assert.equal(run.story.sword, 'broken');
    assert.deepEqual(Object.values(run.story.powers), [false, false, false, false]);
    assert.deepEqual(run.story.pillars, [0, 0, 0, 0]);
    assert.equal(run.pace, 1);
    for (let i = 0; i < run.tuning.vigil.passage; i++) step(run);
    assert.equal(run.status, 'won');
  }
});


test('the inspector keeps a spent King cast during a power drop in hit-stop', () => {
  let dropped = false;
  // A power dropped in hit-stop is rare in real duels (the films hold both fighters): two duels for the inspector,
  // then the drop itself on a held tick.
  for (const [bot, seed] of [['clumsy', 7], ['dasher', 3]]) {
    const run = FIGHTS['vigil-king'].setup({ seed }), memory = newMemory(seed), inspector = createInspector(run);
    for (let i = 0; i < 120 * 60 && !run.story.end; i++) {
      const frozen = run.freeze > 0, tick = run.tick;
      const events = step(run, BOTS[bot](run, memory));
      if (frozen && events.some(e => e.type === 'dropped')) {
        assert.equal(run.tick, tick);
        dropped = true;
      }
      inspector.look(events);
    }
    assert.deepEqual(inspector.faults, []);
  }
  if (!dropped) {
    const run = quietKing();
    Object.assign(run.story.powers, { hammer: false, spear: false });
    Object.assign(run.hero, { state: 'strike', stateTick: 4, strikePhase: 'windup', move: record(run, 'dawn') });
    run.freeze = 6;
    run.story.powers.dawn = false;
    const tick = run.tick, events = step(run);
    assert.ok(events.some(e => e.type === 'dropped'), 'a power taken during hit-stop drops its blow');
    assert.equal(run.tick, tick, 'on a held tick');
    dropped = true;
  }
  assert.ok(dropped, 'a power was dropped during hit-stop');
});

test('the inspector handles a spent King cast when a power drops during hit-stop', () => {
  const run = quietKing(), enemy = foe(run), hero = run.hero;
  // The hammer is already gone. The spear's contact and the King's finishing hit on the life bar coincide.
  Object.assign(run.story, { life: .05, arena: 'square', side: 'square' });
  run.story.powers.hammer = false;
  run.story.pillars[0] = 0;
  Object.assign(enemy, { home: position(enemy), state: 'tell', move: 'breath', impact: run.tick + 1, stateTicks: 50, stateTick: 49 });
  const move = record(run, 'whirl', 2);
  Object.assign(hero, { state: 'strike', stateTick: move.times[0], strikePhase: 'windup', strikeIndex: 2, move, from: position(hero), charged: false });
  run.marks = [{ ...position(hero), kind: 'circle', r: 3, fx: 0, fz: 1, enemyId: enemy.id, id: 2, cast: 2,
    total: 50, due: run.tick + 1, t: 49, harm: 'medium' }];
  const inspector = createInspector(run), events = step(run);
  inspector.look(events);
  assert.ok(events.some(e => e.type === 'hit' && e.move === 'whirl'));
  assert.ok(events.some(e => e.type === 'hurt'));
  assert.deepEqual(lost(events), ['spear']);
  assert.ok(events.some(e => e.type === 'catch'), 'the spear is taken in its film');
  // A common hit on a giant does not stop the world (design decision 22); a great moment does.
  assert.equal(run.freeze, 0);
  assert.ok(events.some(e => e.type === 'hit' && e.bite > 0));
  assert.ok(greatMoment(run, 6));
  assert.ok(run.freeze > 0);
  const tick = run.tick, frozen = step(run);
  inspector.look(frozen);
  // (In the spear's film the Keeper is held from the loss on: his blow is over then, dropped or held.)
  assert.ok(frozen.some(e => e.type === 'dropped' && e.move === 'whirl') || run.hero.state !== 'strike');
  assert.equal(run.tick, tick);
  while (run.freeze > 0) inspector.look(step(run));
  inspector.look(step(run));
  assert.deepEqual(inspector.faults, []);
});

test('the King lights one rib fire per power taken', async () => {
  // Strip textures, which Node cannot decode, and load the real model and clips.
  const file = await readFile(new URL('../public/shadow.glb', import.meta.url)), size = file.readUInt32LE(12);
  const gltf = JSON.parse(file.toString('utf8', 20, 20 + size));
  delete gltf.images;
  delete gltf.textures;
  delete gltf.samplers;
  gltf.materials = gltf.materials.map(({ name }) => ({ name }));
  let json = JSON.stringify(gltf);
  json += ' '.repeat((4 - Buffer.byteLength(json) % 4) % 4);
  const bytes = Buffer.concat([file.subarray(0, 20), Buffer.from(json), file.subarray(20 + size)]);
  bytes.writeUInt32LE(bytes.length, 8);
  bytes.writeUInt32LE(Buffer.byteLength(json), 12);
  const model = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength), '');
  const weapon = { mesh: new THREE.Mesh(new THREE.BoxGeometry(1, 2, 1)), axis: new THREE.Vector3(0, 1, 0), head: new THREE.Vector3(0, .7, 0) };
  const king = makeShadow(model, () => 0, () => {}, weapon), run = quietKing(), enemy = foe(run);
  const flames = king.world.children[0].geometry.getAttribute('aAt');
  for (let taken = 0; taken <= POWERS.length; taken++) {
    king.update(enemy, 1 / 60, 0, run);
    assert.equal([0, 1, 2, 3].filter(i => flames.getW(i) > 0).length, taken);
    if (taken < POWERS.length) run.story.powers[POWERS[taken]] = false;
  }
  Object.assign(enemy, { state: 'catch', stateTicks: 70 });
  const caught = king.world.children.find(o => o.geometry === weapon.mesh.geometry);
  run.hero.z = enemy.z + 8;
  king.update(enemy, 1 / 60, 30, run);
  assert.equal(caught.visible, true);
  assert.ok(caught.position.toArray().every(Number.isFinite));
  king.update(enemy, 1 / 60, HAMMER.burst + 2, run);
  assert.equal(caught.visible, false);
  Object.assign(enemy, { state: 'tell', move: 'last', stateTicks: 60 });
  king.update(enemy, 1 / 60, 30, run);
  assert.ok(king.uniforms.uLast.value > 1);
});

test('the King takes the powers in the arsenal\'s order', async () => {
  const { TAKES } = await import('../src/shadow.js');
  assert.deepEqual(TAKES, POWERS);
});

test('the guardian waits through its wake, then steps onto the square with no early strikes or inspector faults', () => {
  const run = make('colossus'), enemy = foe(run), inspector = createInspector(run);
  assert.equal(enemy.rooted, true);
  assert.deepEqual(position(enemy), position(GUARDIAN));
  assert.equal(enemy.stateTicks, 270);
  for (let i = 0; i < run.tuning.colossus.wake; i++) {
    const events = step(run);
    inspector.look(events);
    if (i < run.tuning.colossus.wake - 1) assert.deepEqual(position(enemy), position(GUARDIAN));
    else { assert.equal(enemy.rooted, false); assert.ok(distance(enemy, SQUARE) <= SQUARE.r - enemy.radius); }
    assert.ok(!events.some(e => ['tell', 'strike'].includes(e.type)));
  }
  assert.deepEqual(inspector.faults, []);
});

const loadGuardian = () => loadRig('guardian-body');

test('the thrown stone uses mapped and lit stone from the real guardian material', async () => {
  const source = await loadGuardian();
  const view = makeColossus(source), block = view.world.getObjectByName('Guardian blocks');
  const normal = new THREE.Texture(), occlusion = new THREE.Texture();
  assert.equal(block.material.normalMap, null);
  assert.equal(view.useMaps(await loadMaps(false, async path => path.includes('normal') ? normal : occlusion)), true);
  assert.equal(block.material.normalMap, view.mapped.normalMap);
  assert.equal(block.material.normalMap, normal);
  assert.equal(block.material.userData.uniforms.uOcclusion.value, occlusion);
  view.updateMaps(.3);
  assert.deepEqual(block.material.normalScale.toArray(), view.mapped.normalScale.toArray());
  assert.equal(block.material.userData.uniforms.uMapWeight.value, .5);
  assert.ok(block.material.isMeshLambertMaterial);
  assert.ok(block.geometry.attributes.color && block.geometry.attributes.uv);
  assert.ok(block.material.userData.uniforms.uTint.value.r > .5);
});

test('the first kneel tick begins lowering the guardian immediately', async () => {
  const view = makeColossus(await loadGuardian()), run = make('colossus'), enemy = foe(run);
  Object.assign(enemy, { state: 'move', stateTick: 0, stateTicks: 0 });
  view.update(enemy, 0, 0, run);
  const before = view.bones.Hips.getWorldPosition(new THREE.Vector3());
  Object.assign(enemy, { state: 'kneel', stateTick: 0, stateTicks: 240 });
  view.update(enemy, 0, 0, run);
  const first = view.bones.Hips.getWorldPosition(new THREE.Vector3());
  assert.ok(first.y < before.y - .1);
});

test('in the catch the Keeper braces the spear with both hands and the stone fist meets it', async () => {
  const keeper = await makeHero(await loadRig('keeper'), null, ground.height, async () => {});
  const view = makeColossus(await loadGuardian()), run = make('colossus'), enemy = foe(run);
  Object.assign(enemy, { x: 0, z: 0, fx: 0, fz: 1, state: 'caught', stateTicks: 145 });
  Object.assign(run.hero, { x: 0, y: 0, z: 2.8 });
  run.story.guardian.caught = { from: { x: 0, z: 0 }, to: { x: 0, z: 0 } };
  let impactKnee;
  for (let t = 0; t <= 90; t++) {
    enemy.stateTick = t;
    keeper.update(run, 0, 0, 2.8, 1 / 60, 1 / 60, 0, heroPose(run, run.hero, 0, keeper));
    view.update(enemy, 1 / 60, t, run);
    if (t === 79) impactKnee = keeper.bones.mixamorigLeftLeg.getWorldPosition(new THREE.Vector3());
    advance(run, 1);
    if ([30, 65, 79, 90].includes(t)) {
      const spear = keeper.group.getObjectByName('KeeperSpear');
      const grip = spear.getWorldPosition(new THREE.Vector3());
      const axis = new THREE.Vector3(0, 0, -1).transformDirection(spear.matrixWorld);
      assert.ok(Math.abs(axis.y) < .025 && Math.abs(axis.x) > .96, `spear across at tick ${t}`);
      for (const side of ['Left', 'Right']) {
        const hand = keeper.bones[`mixamorig${side}Hand`].getWorldPosition(new THREE.Vector3());
        const off = hand.clone().sub(grip).cross(axis).length();
        assert.ok(off < .07, `${side} grip ${off} at tick ${t}`);
      }
    }
  }
  assert.equal(keeper.weapon, 'spear');
  const contact = spearCatchPoint(run), head = keeper.bones.mixamorigHead.getWorldPosition(new THREE.Vector3());
  assert.ok(contact.y > head.y);
  const knee = keeper.bones.mixamorigLeftLeg.getWorldPosition(new THREE.Vector3());
  assert.ok(knee.y < .36, 'the bracing knee is ' + knee.y + ' m above the paving');
  const shell = view.group.getObjectByName('guardian_body'), positions = shell.geometry.attributes.position;
  const pieces = shell.geometry.attributes._piece;
  let gap = Infinity;
  for (let i = 0; i < pieces.count; i++) if (pieces.getX(i) === 12) {
    const point = shell.localToWorld(shell.applyBoneTransform(i, new THREE.Vector3().fromBufferAttribute(positions, i)));
    gap = Math.min(gap, point.distanceTo(contact));
  }
  assert.ok(gap < .35, 'fist to spear: ' + gap + ' m');
  const cracks = view.world.getObjectByName('Keeper knee cracks');
  assert.ok(cracks.visible && cracks.position.distanceTo(new THREE.Vector3(impactKnee.x, 0, impactKnee.z)) < .01);
  advance(run, 160); view.update(enemy, 0, 90, run);
  assert.ok(cracks.visible && cracks.material.opacity < .5);
  advance(run, 60); view.update(enemy, 0, 90, run);
  assert.equal(cracks.visible, false);
});

test('the portrait wake shot holds the giant through its step onto the square', () => {
  const run = make('colossus'), enemy = foe(run), hero = run.hero;
  const rig = createCamera();
  rig.place(vigilCamera, ground.height); rig.resize(390, 844); rig.reset(hero);
  assert.equal(vigilCamera.keep(run), enemy);
  for (let t = 0; t <= run.tuning.colossus.wake; t++) {
    step(run);
    vigilShot(run, rig, hero, 1 / 60, false);
    rig.update(run, hero.x, hero.y, hero.z, 1 / 60, false);
    if (t < 35) continue;
    const shift = enemy.state === 'wake' ? 5 * THREE.MathUtils.smoothstep(enemy.stateTick, 222, 270) : 0;
    const center = new THREE.Vector3(enemy.x - shift, 4.5, enemy.z);
    for (const point of [center.clone(), center.clone().add(new THREE.Vector3(0, 4.5, 0)), center.clone().add(new THREE.Vector3(0, -4.5, 0)),
      center.clone().add(new THREE.Vector3(0, 0, -3.5)), center.clone().add(new THREE.Vector3(0, 0, 3.5))]) {
      const q = point.project(rig.camera);
      assert.ok(Math.abs(q.x) < 1 && Math.abs(q.y) < 1, 'wake tick ' + t + ': ' + q.toArray());
    }
    if (t >= 35 && t < 210) {
      assert.ok(rig.camera.position.y < 2.2 && rig.camera.position.x < SQUARE.r - 1);
      const bottom = center.clone().add(new THREE.Vector3(0, -4.5, 0)).project(rig.camera);
      const top = center.clone().add(new THREE.Vector3(0, 4.5, 0)).project(rig.camera);
      assert.ok(top.y - bottom.y > .65, 'the giant fills the wake shot');
    }
  }
});

test('after the wake the portrait leaves the move hint clear of the guardian’s head', async () => {
  const run = make('colossus'), enemy = foe(run), hero = run.hero;
  const rig = createCamera(), view = makeColossus(await loadGuardian());
  rig.place(vigilCamera, ground.height); rig.resize(390, 844); rig.reset(hero);
  for (let t = 0; t < 330; t++) {
    step(run);
    vigilShot(run, rig, hero, 1 / 60, false);
    rig.update(run, hero.x, hero.y, hero.z, 1 / 60, false);
  }
  view.group.position.set(enemy.x, 0, enemy.z);
  view.group.rotation.y = Math.atan2(enemy.fx, enemy.fz);
  view.update(enemy, 0, enemy.stateTick, run, rig.camera);
  const body = view.group.getObjectByName('guardian_body'), vertices = body.geometry.attributes.position;
  let top = -Infinity;
  for (let i = 0; i < vertices.count; i++) {
    const p = body.localToWorld(body.applyBoneTransform(i, new THREE.Vector3().fromBufferAttribute(vertices, i))).project(rig.camera);
    top = Math.max(top, p.y);
  }
  // The story hint in this viewport ends at about 27% of screen height.
  assert.ok(top < 1 - 2 * .27, `the giant reaches ${top} in the portrait`);
  assert.ok(new THREE.Vector3(hero.x, hero.y, hero.z).project(rig.camera).y > -.68, 'Keeper remains above the controls');
});

test('the guardian piece rig stays hidden until the hand comes down and each warning has its own outline', async () => {
  const source = await loadGuardian(), view = makeColossus(source), run = make('colossus'), enemy = foe(run);
  for (const age of [0, 130, WAKE_SWAP - 1]) {
    view.update(enemy, 0, age, run);
    assert.equal(view.group.getObjectByName('guardian_body').visible, false);
  }
  view.update(enemy, 0, WAKE_SWAP, run);
  assert.equal(view.group.getObjectByName('guardian_body').visible, true);
  const raised = view.bones.LeftHand.getWorldPosition(new THREE.Vector3());
  view.update(enemy, 0, WAKE_BURST - 5, run);
  const braced = view.bones.LeftHand.getWorldPosition(new THREE.Vector3());
  assert.ok(raised.y - braced.y > 2, 'the hand descends before the burst');
  const body = view.group.getObjectByName('guardian_body'), positions = body.geometry.attributes.position;
  const pieces = body.geometry.attributes._piece;
  let low = Infinity;
  for (let i = 0; i < pieces.count; i++) if (pieces.getX(i) === 9) {
    const p = body.localToWorld(body.applyBoneTransform(i, new THREE.Vector3().fromBufferAttribute(positions, i)));
    low = Math.min(low, p.y);
  }
  assert.ok(low > .75 && low < 1.15, `the fist lands on the .94 m coping: ${low}`);
  assert.ok(braced.x > 3 && braced.z > 2, 'the hand reaches the near rail around the bay');
  const crouch = view.bones.Hips.getWorldPosition(new THREE.Vector3()).y;
  view.update(enemy, 0, 224, run);
  assert.ok(view.bones.Hips.getWorldPosition(new THREE.Vector3()).y > crouch + 1);
  const poses = [];
  for (const move of ['fist', 'sweep', 'stomp']) {
    view.reset();
    Object.assign(enemy, { move, state: 'tell', stateTicks: 64, stateTick: 32 });
    view.update(enemy, 1 / 60, 32, run);
    assert.equal(view.group.getObjectByName('guardian_body').visible, true, move);
    poses.push(['Hips', 'RightHand', 'LeftHand', 'LeftLeg'].map(key => view.bones[key].getWorldPosition(new THREE.Vector3())));
  }
  for (let i = 0; i < poses.length; i++) for (let j = i + 1; j < poses.length; j++) {
    assert.ok(poses[i].some((p, k) => p.distanceTo(poses[j][k]) > 1.5));
  }
});

test('the sweep reaches low and long; the smash opens upright with both fists over the head, then falls forward as one hammer', async () => {
  const view = makeColossus(await loadGuardian()), run = make('colossus'), enemy = foe(run);
  Object.assign(enemy, { x: 0, z: 0, fx: 0, fz: 1 });
  const at = name => view.bones[name].getWorldPosition(new THREE.Vector3());
  for (const move of ['sweep', 'smash']) for (const k of [.54, 1]) {
    view.reset();
    Object.assign(enemy, { move, state: 'tell', stateTicks: run.tuning.colossus[move].tell });
    enemy.stateTick = k * enemy.stateTicks;
    view.update(enemy, 0, enemy.stateTick, run);
    const chest = at('Spine2').sub(at('Hips')).normalize();
    // The smash's whole body is the hammer: open and upright at the top, pitched far forward when the fists land.
    if (move === 'smash') assert.ok(k < 1 ? chest.y >= Math.SQRT1_2 : chest.y <= .8, `${move} at ${k}: chest ${chest.toArray()}`);
    if (move === 'sweep') {
      const shoulder = at('RightArm'), elbow = at('RightForeArm'), fist = at('RightHand');
      assert.ok(shoulder.distanceTo(fist) >= .92 * (shoulder.distanceTo(elbow) + elbow.distanceTo(fist)), `sweep at ${k}: reach`);
      assert.ok(fist.y < at('Hips').y + .3, `sweep at ${k}: wrist ${fist.y}, hips ${at('Hips').y}`);
    } else if (k < 1) {
      for (const side of ['Left', 'Right']) assert.ok(at(side + 'Hand').y > at('Head').y, `${side}: wrist ${at(side + 'Hand').y}, head ${at('Head').y}`);
    } else {
      const body = view.group.getObjectByName('guardian_body'), positions = body.geometry.attributes.position;
      const pieces = body.geometry.attributes._piece;
      for (const id of [9, 12]) {
        let low = Infinity;
        for (let i = 0; i < pieces.count; i++) if (pieces.getX(i) === id) {
          const point = body.localToWorld(body.applyBoneTransform(i, new THREE.Vector3().fromBufferAttribute(positions, i)));
          low = Math.min(low, point.y);
        }
        assert.ok(low < .65 && low > -.5, `fist piece ${id} at ${low} metres`);
      }
    }
  }
});

test('a landed block leaves one bounded cluster of crater rubble at its impact', async () => {
  const view = makeColossus(await loadGuardian()), run = make('colossus'), enemy = foe(run);
  Object.assign(enemy, { state: 'move', x: 0, z: 0 });
  const rubble = view.world.getObjectByName('Guardian impact rubble'), craters = view.world.getObjectByName('Guardian impact craters');
  const event = i => ({ type: 'blockLand', enemyType: 'colossus', blockId: i, x: i, y: 0, z: 2 });
  view.event(event(0), run);
  view.update(enemy, 0, 0, run);
  const first = new THREE.Matrix4(), later = new THREE.Matrix4();
  rubble.getMatrixAt(0, first);
  run.tick += 240; view.update(enemy, 0, 0, run); rubble.getMatrixAt(0, later);
  assert.ok(first.equals(later));
  for (let i = 1; i < 14; i++) view.event(event(i), run);
  view.update(enemy, 0, 0, run);
  assert.equal(craters.count, 8); assert.equal(rubble.count, 56);
  view.reset(); view.update(enemy, 0, 0, run);
  assert.equal(craters.count, 8);
  run.story.guardian = { ...run.story.guardian };
  view.reset(); view.update(enemy, 0, 0, run);
  assert.equal(craters.count, 0, 'a retry starts with fresh paving');
  const next = make('colossus');
  view.update(foe(next), 0, 0, next);
  assert.equal(craters.count, 0);
});

test('the body remains opaque and only an intervening rigid piece can dither', async () => {
  const view = makeColossus(await loadGuardian()), run = make('colossus'), enemy = foe(run);
  Object.assign(enemy, { state: 'move', x: 0, z: 0 });
  Object.assign(run.hero, { x: 0, y: 0, z: 4 });
  const camera = new THREE.PerspectiveCamera();
  camera.position.set(0, 6, 9);
  view.update(enemy, 0, 0, run, camera);
  assert.equal(view.uniforms.uHiddenPiece.value, -1);
  camera.position.set(0, 3, -6);
  view.update(enemy, 0, 0, run, camera);
  assert.ok(view.uniforms.uHiddenPiece.value >= 0 && view.uniforms.uHiddenPiece.value <= 24);
  assert.ok(view.uniforms.uHiddenPieces.value.some(v => v === 1));
  assert.ok(view.uniforms.uHiddenPieces.value.some(v => v === 0));
  assert.equal(view.materials[0].transparent, false);
  assert.equal(view.materials[0].depthWrite, true);
  camera.position.set(0, 6, 9);
  view.update(enemy, 0, 0, run, camera);
  assert.equal(view.uniforms.uHiddenPiece.value, -1);
  // The dead body uses the same opaque single-piece cutout. The detached mantle and arm
  // share its selection, so the arm does not hide the Keeper on his way to the stair.
  Object.assign(enemy, { state: 'dead', stateTick: 150, stateTicks: 150 });
  camera.position.set(0, 3, -6);
  view.update(enemy, 0, 150, run, camera);
  assert.ok(view.uniforms.uHiddenPiece.value >= 0);
  // The arm may have fallen on the other side of the square before the duel ended (plates only: step c brings the
  // whole statue's forearm).
  if (view.whole) return;
  view.group.position.x = -15;
  Object.assign(run.story.guardian, { armLost: true, arm: { x: 12, z: 2, yaw: .8 } });
  view.update(enemy, 0, 150, run);
  const arm = view.world.getObjectByName('Guardian fallen arm');
  const center = arm.localToWorld(arm.userData.pieceBounds.get(8).getCenter(new THREE.Vector3()));
  camera.position.copy(center).add(new THREE.Vector3(0, 0, -4));
  Object.assign(run.hero, { x: center.x, y: center.y - 1.15, z: center.z + 4 });
  view.update(enemy, 0, 150, run, camera);
  assert.ok([7, 8, 9].includes(view.uniforms.uHiddenPiece.value));
  assert.equal(arm.material.userData.uniforms.uHiddenPiece, view.uniforms.uHiddenPiece);
  assert.equal(arm.material.transparent, false);
  assert.equal(arm.material.depthWrite, true);
  camera.position.set(run.hero.x, run.hero.y + 1.15, run.hero.z + 2);
  view.update(enemy, 0, 150, run, camera);
  assert.equal(view.uniforms.uHiddenPiece.value, -1);
});

test('a guardian hit lights its nearest rigid piece and flares the cracks for a few ticks', async () => {
  const view = makeColossus(await loadGuardian()), run = make('colossus'), enemy = foe(run);
  Object.assign(enemy, { state: 'move', x: 0, z: 0, fx: 0, fz: 1 });
  Object.assign(run.hero, { x: 0, z: 4, y: 0 });
  view.update(enemy, 0, 0, run);
  const idleCracks = view.uniforms.uGuardian.value.x;
  enemy.flash = 0;
  view.event({ type: 'hit', enemyType: 'colossus', id: enemy.id, move: 'throw', x: 0, y: 5.8, z: 2.8 }, run);
  view.update(enemy, 1 / 60, 0, run);
  assert.ok(view.uniforms.uStruckPiece.value >= 0 && view.uniforms.uStruckPiece.value <= 24);
  assert.ok(view.uniforms.uStrikeAt.value.w > .9);
  assert.equal(view.uniforms.uGuardian.value.x, idleCracks);
  assert.match(guardianLight.albedo, /glow \+= .* \* lit \* max\(fracture, vStone\.b\)/);
  assert.equal(view.materials[0].userData.uniforms.uFlash.value, 0);
  enemy.flash = 12;
  view.update(enemy, 1 / 60, 0, run);
  assert.equal(view.uniforms.uStrikeAt.value.w, 0);
});

test('the caught-fist shot holds the kneeling Keeper and the falling hand above him', async () => {
  const keeper = await makeHero(await loadRig('keeper'), null, ground.height, async () => {});
  const view = makeColossus(await loadGuardian()), run = make('colossus'), e = foe(run), h = run.hero;
  Object.assign(e, { x: 0, z: 0, fx: 0, fz: 1, state: 'caught', stateTicks: 145 });
  Object.assign(h, { x: 0, y: 0, z: 2.8 });
  run.story.guardian.caught = { from: { x: 0, z: 0 }, to: { x: 0, z: 0 } };
  for (const [width, height] of [[1280, 720], [390, 844]]) {
    const rig = createCamera();
    rig.place(vigilCamera, ground.height); rig.resize(width, height); rig.reset(h);
    let held = 0;
    for (let t = 0; t <= 145; t++) {
      e.stateTick = t; advance(run, 1);
      keeper.update(run, 0, 0, 2.8, 1 / 60, 1 / 60, 0, heroPose(run, h, 0, keeper));
      view.update(e, 1 / 60, t, run);
      vigilShot(run, rig, h, 1 / 60, false); rig.update(run, h.x, h.y, h.z, 1 / 60, false);
      if (rig.shot.on > .95) held++;
      if (![65, 79, 100, 112].includes(t)) continue;
      assert.ok(rig.camera.position.y < 2);
      for (const p of [keeper.bones.mixamorigHead.getWorldPosition(new THREE.Vector3()), spearCatchPoint(run),
        view.bones.RightHand.getWorldPosition(new THREE.Vector3())]) {
        const q = p.clone().project(rig.camera);
        assert.ok(Math.abs(q.x) < 1 && Math.abs(q.y) < 1, `${width}x${height}, ${t}: ${q.toArray()}`);
      }
    }
    assert.ok(held >= 90 && held <= 150, `held ${held} ticks`);
  }
});

test('each device loads its colossus maps, puts them on once before the body is shown and fades them in', async () => {
  const source = await loadGuardian();
  for (const phone of [false, true]) {
    // The whole statue's carving is its own: the maps go on the thrown stone and the chunks (view.mapped).
    const view = makeColossus(source, { ...GUARDIAN, phone }), skin = view.mapped;
    const calls = [], textures = [];
    let arrive;
    const slow = new Promise(resolve => { arrive = resolve; });
    const load = async path => {
      calls.push(path);
      const map = new THREE.Texture(); textures.push(map);
      await slow;
      return map;
    };
    const ready = loadMaps(phone, load);
    assert.deepEqual(calls, phone ? ['./colossus-normal-512.jpg', './colossus-occlusion-256.jpg'] : ['./colossus-normal.jpg', './colossus-occlusion.jpg']);
    view.updateMaps(.6); // The wake may have started while the maps are still on the wire.
    assert.equal(skin.normalMap, null);
    assert.equal(view.uniforms.uMapWeight.value, 0);
    arrive();
    assert.equal(view.useMaps(await ready), true);
    assert.equal(skin.normalMap, textures[0]);
    assert.equal(view.uniforms.uOcclusion.value, textures[1]);
    assert.deepEqual(skin.normalScale.toArray(), [0, 0]);
    assert.equal(view.uniforms.uMapWeight.value, 0);
    view.updateMaps(.3);
    assert.deepEqual(skin.normalScale.toArray(), [.5, -.5]);
    assert.equal(view.uniforms.uMapWeight.value, .5);
    view.reset(); // A retry does not request or fade the textures again.
    view.updateMaps(.3);
    assert.deepEqual(skin.normalScale.toArray(), [1, -1]);
    assert.equal(view.uniforms.uMapWeight.value, 1);
    for (const texture of textures) { assert.equal(texture.flipY, false); assert.equal(texture.colorSpace, THREE.NoColorSpace); }
  }
});

test('a body chosen plain stone never takes the maps later, and a failed map is plain stone', async () => {
  const source = await loadGuardian();
  const view = makeColossus(source), skin = view.materials[0], version = skin.version;
  assert.equal(view.useMaps(null), false);
  const late = await loadMaps(false, async () => new THREE.Texture());
  assert.equal(view.useMaps(late), false, 'the choice is made once');
  assert.equal(skin.normalMap, null);
  assert.equal(skin.version, version, 'the program of the body never changes');
  assert.equal(await loadMaps(false, async path => { if (path.includes('occlusion')) throw new Error('404'); return new THREE.Texture(); }), null);
});

test('all seven guardian wind-ups have distinct stone silhouettes', async () => {
  const view = makeColossus(await loadGuardian()), run = make('colossus'), enemy = foe(run);
  const poses = new Map();
  for (const move of ['fist', 'sweep', 'stamp', 'smash', 'backhand', 'throw', 'charge']) {
    view.reset();
    const spec = run.tuning.colossus[move];
    const time = spec.tell ?? spec.times[0];
    Object.assign(enemy, { move, state: 'tell', stateTicks: time + (spec.flight ?? 0), stateTick: time / 2 });
    view.update(enemy, 0, time / 2, run);
    poses.set(move, ['Head', 'Hips', 'RightHand', 'LeftHand', 'LeftLeg', 'LeftFoot'].map(name => view.bones[name].getWorldPosition(new THREE.Vector3())));
  }
  for (const [name, first] of poses) for (const [other, second] of poses) {
    if (name === other) continue;
    assert.ok(first.some((p, i) => p.distanceTo(second[i]) > .85), name + ' and ' + other);
  }
});

test('each planted foot holds its world point through the rules\' own walks and turns', async () => {
  const view = makeColossus(await loadGuardian()), run = make('colossus'), enemy = foe(run);
  // The Keeper far behind: he turns round by whole steps, walks, stops and stands. He never casts here.
  Object.assign(enemy, { state: 'move', x: 0, z: 4, px: 0, pz: 4, fx: 0, fz: 1, avoidUntil: Infinity, middle: null });
  Object.assign(run.hero, { x: 0, z: -9, px: 0, pz: -9 });
  const held = [null, null], seen = new Set();
  let worst = 0;
  for (let i = 0; i < 900; i++) {
    step(run);
    const g = enemy.gait, table = g?.clip ? GAIT[g.clip] : null;
    if (g?.clip) seen.add(g.clip.replace(/[LR]$/, ''));
    // Four pictures between two ticks, placed and turned as foes.js does.
    for (const mix of [.25, .5, .75, 1]) {
      const goal = Math.atan2(enemy.fx, enemy.fz);
      view.group.position.set(enemy.px + (enemy.x - enemy.px) * mix, 0, enemy.pz + (enemy.z - enemy.pz) * mix);
      view.group.rotation.y = g.pyaw + Math.atan2(Math.sin(goal - g.pyaw), Math.cos(goal - g.pyaw)) * mix;
      view.update(enemy, 1 / 240, enemy.stateTick + mix, run);
      for (let foot = 0; foot < 2; foot++) {
        const at = view.bones[['LeftFoot', 'RightFoot'][foot]].getWorldPosition(new THREE.Vector3());
        const down = !table || table.contacts[foot].some(([a, z]) => g.pt >= a + 1 && g.t <= z && g.pclip === g.clip);
        if (!down) { held[foot] = null; continue; }
        held[foot] ??= at;
        worst = Math.max(worst, at.distanceTo(held[foot]));
      }
    }
  }
  for (const clip of ['Turn90', 'WalkStart', 'WalkLoop', 'WalkStop']) assert.ok(seen.has(clip), 'he played ' + clip);
  assert.ok(worst < .02, 'a planted foot slid ' + worst.toFixed(3) + ' m');
});

test('a guardian who kneels in the middle of a step does not jump: the walk pose is carried to the kneel', async () => {
  const view = makeColossus(await loadGuardian()), run = make('colossus'), enemy = foe(run);
  Object.assign(enemy, { state: 'move', x: 0, z: 0, px: 0, pz: 0, fx: 0, fz: 1, avoidUntil: Infinity, middle: null });
  Object.assign(run.hero, { x: 0, z: 13, px: 0, pz: 13 });
  while (!(enemy.gait?.clip === 'WalkLoop' && enemy.gait.t > 80)) {
    step(run);
    view.group.position.set(enemy.x, 0, enemy.z);
    view.group.rotation.y = Math.atan2(enemy.fx, enemy.fz);
    view.update(enemy, 1 / 60, enemy.stateTick + 1, run);
  }
  const before = view.bones.Hips.getWorldPosition(new THREE.Vector3());
  Object.assign(enemy, { state: 'kneel', stateTick: 0, stateTicks: 240 });
  view.update(enemy, 1 / 60, 1, run);
  const after = view.bones.Hips.getWorldPosition(new THREE.Vector3());
  assert.ok(Math.hypot(after.x - before.x, after.z - before.z) < .3, 'the hips jumped ' + after.distanceTo(before).toFixed(2) + ' m');
});

test('shed mantle and lost arm leave the actual guardian index and persist with the moving ruin', { skip: PLATES }, async () => {
  const view = makeColossus(await loadGuardian()), run = make('colossus'), enemy = foe(run);
  Object.assign(enemy, { state: 'move', stateTicks: 0, x: 1, z: 2, px: 1, pz: 2 });
  view.update(enemy, 0, 0, run);
  const shell = view.group.getObjectByName('guardian_body'), g = shell.geometry;
  const ids = () => new Set(Array.from(g.index.array, i => g.attributes._piece.getX(i)));
  assert.equal(ids().size, 27);
  run.story.guardian.shed = true;
  view.update(enemy, 0, 0, run);
  assert.ok(!ids().has(4)); assert.equal(ids().size, 26);
  Object.assign(run.story.guardian, { armLost: true, arm: { x: 5, z: 3, yaw: .8 }, x: 1, z: 2 });
  view.update(enemy, 0, 0, run);
  for (const id of [4, 7, 8, 9]) assert.ok(!ids().has(id));
  assert.equal(ids().size, 23);
  assert.equal(view.world.getObjectByName('Guardian fallen arm').position.x, 5);
  run.enemies = [];
  const ruin = makeRuin()(run);
  assert.deepEqual([ruin.x, ruin.z, ruin.px, ruin.pz], [1, 2, 1, 2]);
  view.reset(); view.update(ruin, 0, 0, run);
  assert.equal(ids().size, 23);
});

test('a cracked plate lights, then leaves the index and rests as stone through the final collapse', { skip: PLATES }, async () => {
  const view = makeColossus(await loadGuardian()), run = make('colossus'), enemy = foe(run), story = run.story.guardian;
  Object.assign(enemy, { state: 'move', x: 0, z: 0, fx: 0, fz: 1 });
  const shell = view.group.getObjectByName('guardian_body'), geometry = shell.geometry;
  const ids = () => new Set(Array.from(geometry.index.array, i => geometry.attributes._piece.getX(i)));
  story.parts.shin_l.stage = 'cracked';
  view.update(enemy, 0, 0, run);
  assert.ok(ids().has(20));
  assert.equal(view.uniforms.uPieceDamage.value[20], 1);
  Object.assign(story.parts.shin_l, { stage: 'broken', hp: 0, break: { x: 1, y: 1.1, z: 0, tick: run.tick, fx: 0, fz: 1 } });
  view.update(enemy, 0, 0, run);
  assert.ok(!ids().has(20));
  const cores = view.world.getObjectByName('Guardian exposed stone');
  assert.equal(cores.count, 1);
  // A core follows the actual plate bounds in bone space, including its
  // orientation: a column of rock shaped like the limb, normalized to unit bounds.
  const bone = view.bones.LeftLeg, box = new THREE.Box3();
  for (let i = 0; i < geometry.attributes._piece.count; i++) if (geometry.attributes._piece.getX(i) === 20) {
    const p = shell.localToWorld(shell.applyBoneTransform(i, new THREE.Vector3().fromBufferAttribute(geometry.attributes.position, i)));
    box.expandByPoint(bone.worldToLocal(p));
  }
  const coreMatrix = new THREE.Matrix4();
  cores.getMatrixAt(0, coreMatrix);
  coreMatrix.premultiply(bone.matrixWorld.clone().invert());
  const coreBox = cores.geometry.boundingBox.clone().applyMatrix4(coreMatrix);
  assert.ok(coreBox.getCenter(new THREE.Vector3()).distanceTo(box.getCenter(new THREE.Vector3())) < 1e-5);
  const plateSize = box.getSize(new THREE.Vector3()), coreBoxSize = coreBox.getSize(new THREE.Vector3()), scale = bone.getWorldScale(new THREE.Vector3());
  const wanted = coreSize(plateSize, scale);
  assert.ok(coreBoxSize.distanceTo(new THREE.Vector3(wanted.x, wanted.y, wanted.z)) < 1e-5);
  // A hand narrower than the plate on each side (or a third of it at least), nearly as long.
  for (const axis of ['x', 'z']) {
    const metres = (plateSize[axis] - coreBoxSize[axis]) * scale[axis];
    assert.ok(metres >= 2 * CORE_HAND - 1e-6 || coreBoxSize[axis] >= plateSize[axis] * .35 - 1e-6, axis);
    assert.ok(coreBoxSize[axis] < plateSize[axis], axis + ' narrower than the plate');
  }
  assert.ok(Math.abs(coreBoxSize.y - plateSize.y * .9) < 1e-5);
  // The seams beat like a pulse: two close beats, then rest.
  const beats = Array.from({ length: 57 }, (_, t) => heartbeat(t));
  assert.ok(Math.max(...beats) > .9 && Math.min(...beats) < .05);
  // Nothing left between shin and thigh: floating stones in a chain of light.
  assert.equal(view.world.getObjectByName('Guardian held stones').visible, false);
  Object.assign(story.parts.thigh_l, { stage: 'broken', hp: 0, break: { x: 1, y: 2.7, z: 0, tick: run.tick, fx: 0, fz: 1 } });
  assert.deepEqual(heldJoints(story), [['shin_l', 'thigh_l']]);
  view.update(enemy, 0, 0, run);
  assert.equal(view.world.getObjectByName('Guardian held stones').count, 4);
  assert.equal(view.world.getObjectByName('Guardian chains of light').count, 1);
  Object.assign(story.parts.thigh_l, { stage: 'whole', hp: 65, break: undefined });
  view.update(enemy, 0, 0, run);
  assert.equal(cores.material.userData.uniforms.uStrikeAt, view.uniforms.uStrikeAt);
  assert.notEqual(view.uniforms.uFire, shared.uFire);
  assert.equal(view.uniforms.uFire.value.w, 0);
  const plate = view.world.getObjectByName('Guardian broken piece 20');
  assert.ok(plate.visible);
  run.tick += 120; view.update(enemy, 0, 0, run);
  const rest = plate.position.clone();
  assert.ok(view.world.getObjectByName('Guardian settled ruin').visible);
  run.tick += 120; view.update(enemy, 0, 0, run);
  assert.ok(plate.position.distanceTo(rest) < 1e-5);
  view.reset(); view.update(enemy, 0, 0, run);
  assert.ok(view.world.getObjectByName('Guardian broken piece 20').position.distanceTo(rest) < 1e-5);
  story.collapse = { at: run.tick, detached: Array.from({ length: 27 }, (_, id) => ({ id, tick: run.tick })) };
  Object.assign(enemy, { state: 'finish', stateTicks: run.tuning.colossus.finish, stateTick: 225 });
  view.update(enemy, 0, 225, run);
  assert.equal(ids().size, 0);
  assert.ok(view.world.getObjectByName('Guardian broken piece 0').visible);
  assert.equal(view.world.getObjectByName('Guardian exposed stone').count, 0);
  assert.ok(view.world.getObjectByName('Guardian scattered stone').count <= 81);
});

test('the end\'s low eye stands square on to the giant\'s face and holds his head, chest and sky and the Keeper on both screens', () => {
  // Where fights end: the middle of the square, near the east rim (the Keeper's back to the parapet), near the west.
  for (const [gx, gz, lx, lz] of [[0, 0, 3.2, 0], [7.67, 1.74, 10.87, 1.63], [4.4, .09, 7.6, .03], [-7, 3, -9.8, 4.5], [2, -8, 2.5, -11.1]]) {
    for (const [width, height] of [[1280, 720], [390, 844]]) {
      const run = make('colossus'), enemy = foe(run), d = Math.hypot(lx - gx, lz - gz);
      Object.assign(enemy, { x: gx, z: gz, fx: (lx - gx) / d, fz: (lz - gz) / d, state: 'finish', stateTicks: END.total, stateTick: END.gold + 40 });
      Object.assign(run.story.guardian, { landing: { x: lx, y: 0, z: lz }, from: { x: lx, y: 0, z: lz }, collapse: { at: run.tick, detached: [] } });
      Object.assign(run.hero, { x: lx, z: lz });
      const rig = createCamera();
      rig.place(vigilCamera, ground.height); rig.resize(width, height); rig.reset(run.hero);
      vigilShot(run, rig, run.hero, 1 / 60, false);
      const { at, to, lens: fov } = rig.shot, where = `${width} at ${gx},${gz}`;
      assert.ok(Math.abs(at.y - 1.7) < .05 && Math.hypot(at.x - gx, at.z - gz) >= 7, where + ': low and back');
      const angle = Math.atan2(at.z - gz, at.x - gx) - Math.atan2(lz - gz, lx - gx);
      assert.ok(Math.abs(Math.atan2(Math.sin(angle), Math.cos(angle))) <= .56, where + ': before his face, behind the Keeper');
      const lens = new THREE.PerspectiveCamera(fov, width / height, .1, 200);
      lens.position.copy(at); lens.lookAt(to); lens.updateMatrixWorld(true);
      const chest = { x: gx + (lx - gx) / d * 1.2, z: gz + (lz - gz) / d * 1.2 };
      for (const [x, y, z, what] of [[chest.x, 6.9, chest.z, 'sky over his crown'], [chest.x, 2.6, chest.z, 'his chest'],
        [lx, 0, lz, 'the Keeper\'s feet'], [lx, 1.9, lz, 'the Keeper\'s head']]) {
        const p = new THREE.Vector3(x, y, z).project(lens);
        assert.ok(Math.abs(p.x) < .95 && Math.abs(p.y) < .95 && p.z < 1, `${where}: ${what} in the picture ${p.toArray()}`);
      }
    }
  }
});

test('the guardian collapse dust expands in a soft textured particle ring', () => {
  const effects = makeEffects(), bits = effects.bits;
  effects.dustRing(0, .2, 0, 48, 1.8, 8);
  assert.equal(bits.all.length, 48);
  assert.ok(bits.all.every(p => p.kind === 5 && p.life > 1 && p.grow > 1));
  const before = bits.all.map(p => Math.hypot(p.x, p.z));
  bits.update(.3);
  assert.ok(bits.all.every((p, i) => Math.hypot(p.x, p.z) > before[i]));
  assert.match(bits.mesh.material.fragmentShader, /vnoise\(vP \* 3\.4/);
  bits.update(1.5);
  assert.equal(bits.all.length, 0);
});

test('the guardian asks for each great moment and leaves the shared cooldown in charge', () => {
  const run = make('colossus'), spy = test.mock.fn();
  const types = ['blockReturn', 'stagger', 'partBroken', 'downed', 'coreStrike'];
  guardianMoments(run, [...types.map(type => ({ type, enemyType: 'colossus' })),
    { type: 'hit', enemyType: 'colossus' }, { type: 'stagger', enemyType: 'shadow' }], spy);
  assert.equal(spy.mock.callCount(), 5);
  assert.ok(spy.mock.calls.every(call => call.arguments[0] === run));
  for (const type of types) {
    run.freeze = 0;
    run.tick += 90;
    guardianMoments(run, [{ type, enemyType: 'colossus' }]);
    assert.equal(run.freeze, 6, type);
    run.tick++; run.freeze = 0;
    guardianMoments(run, [{ type, enemyType: 'colossus' }]);
    assert.equal(run.freeze, 0, type + ' cooldown');
  }
});

test('the late real chunks replace the fallback at the struck bone, throw, settle and leave the face until the end', { skip: PLATES }, async () => {
  const view = makeColossus(await loadGuardian()), run = make('colossus'), enemy = foe(run), story = run.story.guardian;
  Object.assign(enemy, { state: 'move', x: 0, z: 0, fx: 0, fz: 1 });
  const source = await loadRig('guardian-chunks');
  const calls = [], maps = [];
  maps.push(new THREE.Texture(), new THREE.Texture());
  assert.ok(view.useMaps({ normal: maps[0], occlusion: maps[1] }));
  view.updateMaps(.6);
  let arrive;
  const ready = view.upgradeChunks(path => { calls.push(path); return new Promise(resolve => { arrive = resolve; }); });
  await view.upgradeChunks(() => assert.fail('chunks requested twice'));
  assert.deepEqual(calls, ['./guardian-chunks.glb']);
  assert.ok(!view.chunks);
  function breakPart(name) {
    const [x, y, z] = PARTS[name].at;
    Object.assign(story.parts[name], { stage: 'broken', hp: 0, break: { x, y, z, tick: run.tick, yaw: 0, fx: 0, fz: 1 } });
  }
  breakPart('shin_l'); view.update(enemy, 0, 0, run);
  const bone = view.bones.LeftLeg.matrixWorld.clone();
  const fallback = view.world.getObjectByName('Guardian broken piece 20');
  assert.ok(fallback.visible);
  arrive(source); await ready;
  view.update(enemy, 0, 0, run);
  const { mesh, entries } = view.chunks;
  assert.equal(entries.length, 66);
  assert.equal(mesh.material.normalMap, maps[0]);
  assert.equal(mesh.material.userData.uniforms.uOcclusion.value, maps[1]);
  assert.deepEqual(mesh.material.normalScale.toArray(), [1, -1]);
  assert.ok(!fallback.visible);
  const shin = entries.filter(entry => entry.piece === 'shin_l');
  assert.ok(shin.length >= 2 && shin.length <= 4);
  for (const entry of shin) {
    const at = new THREE.Vector3(...entry.centre).applyMatrix4(bone);
    assert.ok(entry.position.distanceTo(at) < 1e-4, `${entry.node.name} starts at its posed bone`);
    assert.ok(entry.moving);
  }
  const from = shin.map(entry => entry.position.clone());
  // Broken plates fly well clear of the Keeper: 3.5 m and more.
  for (const entry of shin) assert.ok(Math.hypot(entry.flight.spot.x - run.hero.x, entry.flight.spot.z - run.hero.z) >= RUBBLE.near + entry.flight.radius - 1e-6);
  run.tick += 15; view.update(enemy, 0, 0, run);
  assert.ok(shin.every((entry, i) => entry.position.distanceTo(from[i]) > .1));
  assert.ok(shin.every((entry, i) => entry.position.z > from[i].z));
  run.tick += 165; view.update(enemy, 0, 0, run);
  assert.ok(shin.every(entry => !entry.moving));
  const rest = shin.map(entry => entry.position.clone());
  run.tick += 120; view.group.position.x += 4; view.update(enemy, 0, 0, run);
  assert.ok(shin.every((entry, i) => entry.position.equals(rest[i])));
  breakPart('head'); view.update(enemy, 0, 0, run);
  const face = entries.find(entry => entry.piece === 'head' && entry.group === 'end');
  assert.ok(face.written && !face.flight);
  assert.ok(face.matrix.equals(view.bones.Head.matrixWorld));
  assert.ok(entries.filter(entry => entry.piece === 'head' && entry.group === 'break').every(entry => entry.flight));
  story.collapse = { at: run.tick, detached: Array.from({ length: 27 }, (_, id) => ({ id, tick: run.tick, final: true, yaw: 0 })) };
  Object.assign(enemy, { state: 'finish', stateTicks: run.tuning.colossus.finish, stateTick: END.fall });
  view.update(enemy, 0, END.fall, run);
  assert.ok(entries.every(entry => entry.flight));
  run.tick += 180; view.update(enemy, 0, END.fall, run);
  assert.ok(entries.every(entry => !entry.moving));
  const kept = entries.filter(entry => entry.flight && !entry.gone), keeper = story.landing ?? run.hero;
  assert.equal(mesh.geometry.drawRange.count, kept.reduce((sum, entry) => sum + entry.geometry.index.count, 0));
  // What went to gravel lay near the Keeper; what stays lies low but for the end's big pieces.
  for (const entry of entries.filter(entry => entry.flight)) {
    const { rest, height, big, face, keep } = entry.flight;
    assert.equal(keep, face ? 1 : rubbleKeep(rest, keeper, height, big), entry.node.name);
    assert.equal(!!entry.gone, keep === 0, entry.node.name);
    if (!entry.gone && !big) assert.ok(height * keep <= RUBBLE.low + 1e-6, entry.node.name + ' lies low');
  }
  // The calm face lies on its cheek beside the Keeper, turned to the near eye, its crown toward him.
  const drawnKeeper = finishPose(run, run.hero), lie = headRest(run), local = m => new THREE.Vector3(...m).transformDirection(face.restBone.clone().invert()).transformDirection(face.matrix);
  const front = local([0, 0, 1]), top = local([0, 1, 0]);
  assert.ok(front.dot(new THREE.Vector3(lie.dx, Math.tan(lie.tilt), lie.dz).normalize()) > .999, 'the calm face looks to the eye');
  assert.ok(Math.abs(top.y) < 1e-6 && top.x * lie.sx + top.z * lie.sz > .999, 'on its cheek');
  assert.ok(Math.abs(lie.sx * lie.dx + lie.sz * lie.dz) < 1e-9 && top.x * (drawnKeeper.x - lie.x) + top.z * (drawnKeeper.z - lie.z) > 0, 'the crown to the Keeper');
  assert.ok(Math.hypot(face.flight.rest.x - lie.x, face.flight.rest.z - lie.z) < 1e-9, 'where its place is');
  const drawn = finishPose(run, run.hero);
  assert.ok(Math.abs(Math.hypot(lie.x - drawn.x, lie.z - drawn.z) - HEAD_GAP) < 1e-6, 'a step from the Keeper');
  // No stone lies in front of the face within 1.5 m, nor on the way to the eyes that see it: older rubble slides off
  // its patch over a few pictures.
  for (let i = 0; i < 30; i++) view.update(enemy, 0, END.fall, run);
  const stones = mesh.geometry.attributes.position;
  for (const entry of kept) if (entry !== face) {
    let worst = Infinity;
    for (let i = 0; i < entry.geometry.attributes.position.count; i++) {
      const dx = stones.getX(entry.offset + i) - face.flight.rest.x, dz = stones.getZ(entry.offset + i) - face.flight.rest.z;
      const along = dx * lie.dx + dz * lie.dz, across = Math.abs(dx * lie.dz - dz * lie.dx);
      if (along > 0 && along < HEAD_EYE + .5) worst = Math.min(worst, across - (along < 2.2 ? 1 : .5));
    }
    assert.ok(worst >= 0, entry.node.name + ' clear of the face and the way to the eye');
  }
  const positions = mesh.geometry.attributes.position;
  for (const entry of kept) {
    let bottom = Infinity;
    for (let i = 0; i < entry.geometry.attributes.position.count; i++) bottom = Math.min(bottom, positions.getY(entry.offset + i));
    assert.ok(Math.abs(bottom - .015) < 1e-4, entry.node.name + ' rests on the paving');
  }
  // The near shot cuts to the real face and holds it two seconds, low and close; then the eye draws back until the
  // Keeper stands whole beside it.
  for (const [width, height] of [[1280, 720], [390, 844]]) {
    const rig = createCamera();
    rig.place(vigilCamera, ground.height); rig.resize(width, height); rig.reset(run.hero);
    for (const t of [END.head, END.head + 40, END.keeper - 1]) {
      enemy.stateTick = t;
      vigilShot(run, rig, run.hero, 1 / 60, false);
      rig.update(run, run.hero.x, run.hero.y, run.hero.z, 1 / 60, false);
      const eye = rig.camera.position, focus = face.position.clone().add(new THREE.Vector3(0, .02, 0));
      assert.ok(rig.shot.on === 1 && rig.shot.to.distanceTo(focus) < 1e-5, `t ${t}: on the face`);
      assert.ok(eye.y >= .6 && eye.y <= .9, `t ${t}: eye ${eye.y} m up`);
      assert.ok(eye.distanceTo(face.position) >= 2.5 && eye.distanceTo(face.position) <= 3, `t ${t}: ${eye.distanceTo(face.position)} m away`);
      assert.ok(front.dot(eye.clone().sub(face.position).normalize()) > .95, 'the face turned to the eye');
      const projected = focus.clone().project(rig.camera);
      assert.ok(Math.abs(projected.x) < .1 && Math.abs(projected.y) < .1);
    }
    enemy.stateTick = END.rest + 30;
    vigilShot(run, rig, run.hero, 1 / 60, false);
    rig.update(run, run.hero.x, run.hero.y, run.hero.z, 1 / 60, false);
    const keeper = finishPose(run, run.hero);
    for (const point of [face.position, new THREE.Vector3(keeper.x, keeper.y + .02, keeper.z), new THREE.Vector3(keeper.x, keeper.y + 1.85, keeper.z)]) {
      const p = point.clone().project(rig.camera);
      assert.ok(Math.abs(p.x) < .92 && Math.abs(p.y) < .92 && p.z < 1, `${width}: the Keeper whole beside the face ${p.toArray()}`);
    }
    enemy.stateTick = END.fall;
    vigilShot(run, rig, run.hero, 1 / 60, false);
    // The fall is seen from the low eye: 1.7 m up, seven metres and more from the giant.
    const low = rig.shot.at;
    assert.ok(Math.abs(low.y - 1.7) < .05 && Math.hypot(low.x - enemy.x, low.z - enemy.z) >= 7, 'returns to the low eye of the fall');
  }
  // Resting pieces give the Keeper and the north stair approach room,
  // including after he steps into a former rubble spot.
  enemy.state = 'move';
  const stay = shin.find(entry => !entry.gone) ?? kept.find(entry => !entry.flight.big);
  Object.assign(run.hero, { x: stay.position.x, z: stay.position.z });
  // He walks into a pile and pushes it aside over a few frames; nothing stays in him.
  for (let i = 0; i < 40; i++) view.update(enemy, 0, 0, run);
  for (const entry of kept) {
    const { rest } = entry.flight, radius = entry.flight.radius * entry.flight.keep;
    assert.ok(Math.hypot(rest.x - run.hero.x, rest.z - run.hero.z) >= 1 + radius - 1e-3, entry.node.name);
    assert.ok(Math.abs(rest.x) >= 2.7 + radius - 1e-6 || rest.z >= -5 + radius - 1e-6, entry.node.name);
    assert.ok(Math.hypot(rest.x, rest.z) + radius <= 15, entry.node.name);
    assert.ok(Math.hypot(entry.position.x - rest.x, entry.position.z - rest.z) < 1e-5);
  }
  view.reset(); assert.ok(!mesh.visible);
});

test('rubble rests clear of the Keeper and off the eye line; near him it goes to gravel, tall stone to a low remnant', () => {
  const keeper = { x: 4, z: 4, r: RUBBLE.near }, eye = { x: 12, z: 4 };
  const sight = { a: eye, b: keeper, r: RUBBLE.sight };
  // A spot on the line between the eye and the Keeper moves off it, and stays 3.5 m from him.
  const spot = rubbleRestSpot({ x: 9, z: 4 }, .5, keeper, null, null, sight);
  assert.ok(Math.abs(spot.z - 4) >= .5 + RUBBLE.sight - 1e-6 || spot.x > eye.x);
  assert.ok(Math.hypot(spot.x - keeper.x, spot.z - keeper.z) >= RUBBLE.near + .5 - 1e-6);
  assert.deepEqual(rubbleRestSpot({ x: 9, z: 9 }, .5, keeper, null, null, sight), { x: 9, z: 9 });
  assert.equal(rubbleKeep({ x: 5, z: 5 }, keeper, .3), 0, 'within 2.5 m: gravel');
  assert.equal(rubbleKeep({ x: 9, z: 9 }, keeper, .3), 1);
  assert.ok(Math.abs(rubbleKeep({ x: 9, z: 9 }, keeper, 1.2) * 1.2 - RUBBLE.low * .9) < 1e-9, 'a low remnant');
  assert.equal(rubbleKeep({ x: 9, z: 9 }, keeper, 1.2, true), 1, 'the end and the arm keep their big pieces');
  assert.ok(RUBBLE.crumbleTime <= .6);
});

test('the eye keeps the guardian and Keeper in frame in the three screen shapes', () => {
  for (const [width, height] of [[1280, 720], [390, 844], [844, 390]]) for (const gap of [3.5, 8, 15]) {
    const run = make('colossus'), enemy = foe(run), hero = run.hero;
    Object.assign(enemy, { state: 'move', x: 0, z: -gap, px: 0, pz: -gap, fx: 0, fz: 1 });
    Object.assign(hero, { x: 0, z: 0, y: 0, fx: 0, fz: -1, vx: 0, vz: 0 });
    assert.equal(vigilCamera.keep(run), enemy);
    const rig = createCamera();
    rig.place(vigilCamera, ground.height); rig.resize(width, height); rig.reset(hero);
    for (let t = 0; t < 120; t++) { advance(run, 1); rig.update(run, 0, 0, 0, 1 / 60, true); }
    rig.camera.updateMatrixWorld(true);
    for (const point of [[0, 0, 0], [0, 2.2, 0], [-3.45, 5.5, -gap], [3.45, 5.5, -gap], [0, 9, -gap], [0, 0, -gap]]) {
      const q = new THREE.Vector3(...point).project(rig.camera);
      assert.ok(q.toArray().every(v => Math.abs(v) < 1), width + 'x' + height + ', gap ' + gap + ': ' + q.toArray());
    }
    const boots = new THREE.Vector3(0, 0, 0).project(rig.camera), head = new THREE.Vector3(0, 2.2, 0).project(rig.camera);
    assert.ok(boots.y > -.68, `${width}x${height}, gap ${gap}: the Keeper's feet are too low at ${boots.y}`);
    if (height > width) assert.ok(head.y - boots.y > .17, `portrait Keeper is too small: ${head.y - boots.y}`);
  }
});

test('the still guardian gives its place to just one moving statue and the ruin remains after the body is removed', async () => {
  const guardian = await loadGuardian();
  const view = await makeFoes({ kinds: { colossus: 1 }, parts: {}, files: { 'guardian-body': guardian }, ground: () => 0,
    stage: { guardian: { ...GUARDIAN, ruin: makeRuin() } } }, async () => {});
  const statues = [...STATUES, GUARDIAN], eye = { x: 0, z: 0 }, index = statues.length - 1;
  for (const name of ['horde', 'colossus', 'king', 'fall', 'horde']) {
    const run = make(name);
    run.enemies = run.enemies.filter(e => e.type === 'colossus');
    view.update(run, 1, 1 / 60, 1 / 60);
    const laid = layStatues(statues, eye, awake(run), index);
    const still = Number([...laid.near, ...laid.far].includes(index));
    const moving = view.group.children.filter(o => o.visible && o.getObjectByName('guardian_rig')).length;
    assert.equal(still + moving, 1, name);
  }
});

test('the moving guardian joins the pool only when published, after his body file came and was readied', async () => {
  const view = await makeFoes({ kinds: { colossus: 1 }, parts: {}, files: {}, ground: () => 0,
    stage: { guardian: { ...GUARDIAN, ruin: makeRuin() } } }, async () => {});
  const run = make('colossus');
  run.enemies = run.enemies.filter(e => e.type === 'colossus');
  // Before the file: the rules go on and nothing is drawn, nothing throws.
  view.update(run, 1, 1 / 60, 1 / 60);
  assert.equal(view.live.size, 0);
  const made = await view.attach('guardian-body', await loadGuardian());
  assert.equal(made.length, 1);
  assert.equal(await view.attach('guardian-body', await loadGuardian()), made, 'a second ask builds no other body');
  assert.ok(view.group.children.includes(made[0].group), 'in the group, so a warm-up can draw it unseen');
  view.update(run, 1, 1 / 60, 1 / 60);
  assert.equal(view.live.size, 0, 'attached is not yet shown');
  assert.equal(made[0].group.visible, false);
  view.publish(made);
  view.update(run, 1, 1 / 60, 1 / 60);
  assert.equal(view.live.size, 1);
  assert.ok([...view.live.values()][0].group.visible);
  assert.deepEqual(await view.attach('guardian-body', await loadGuardian()), [], 'a published body is not built again');
});

test('the guardian\'s maps are chosen once against the deadline and late maps are thrown away', async () => {
  const view = await makeFoes({ kinds: { colossus: 1 }, parts: {}, files: {}, ground: () => 0,
    stage: { guardian: { ...GUARDIAN, ruin: makeRuin() } } }, async () => {});
  const waiting = [], disposed = [];
  view.fetchMaps(() => new Promise(resolve => {
    const map = new THREE.Texture();
    map.addEventListener('dispose', () => disposed.push(map));
    waiting.push(() => resolve(map));
  }));
  const choice = view.chooseMaps(30);
  assert.equal(view.chooseMaps(1), choice, 'one choice for every caller');
  assert.equal(await choice, null, 'the deadline passed: plain stone');
  assert.equal(view.fetchMaps(), choice, 'after the choice only the choice is kept, no download is asked again');
  for (const arrive of waiting) arrive();
  for (let i = 0; i < 3; i++) await new Promise(resolve => setTimeout(resolve, 0));
  assert.equal(disposed.length, 2, 'maps that come too late are thrown away');
  assert.equal(await view.chooseMaps(30), null, 'still plain stone');
});

test('a block that lands before the guardian is drawn leaves its crater when he comes', async () => {
  const view = await makeFoes({ kinds: { colossus: 1 }, parts: {}, files: {}, ground: () => 0,
    stage: { guardian: { ...GUARDIAN, ruin: makeRuin() } } }, async () => {});
  const run = make('colossus');
  run.enemies = run.enemies.filter(e => e.type === 'colossus');
  view.event({ type: 'blockLand', enemyType: 'colossus', blockId: 3, x: 2, z: 4 }, run);  // the file is still on the wire
  const made = await view.attach('guardian-body', await loadGuardian());
  view.event({ type: 'blockLand', enemyType: 'colossus', blockId: 4, x: -2, z: 5 }, run); // the body is being readied
  view.publish(made);
  view.update(run, 1, 1 / 60, 1 / 60);
  const crater = made[0].world.getObjectByName('Guardian impact craters');
  assert.equal(crater.count, 2);
  view.reset();
  view.update(run, 1, 1 / 60, 1 / 60);
  assert.equal(crater.count, 2, 'taken again, no doubles');
});

test('maps that come in time are chosen, and a failed request is plain stone at once', async () => {
  const kit = { kinds: { colossus: 1 }, parts: {}, files: {}, ground: () => 0, stage: { guardian: { ...GUARDIAN, ruin: makeRuin() } } };
  const quick = await makeFoes(kit, async () => {});
  quick.fetchMaps(async () => new THREE.Texture());
  assert.ok((await quick.chooseMaps(1000)).normal.isTexture);
  const broken = await makeFoes(kit, async () => {});
  broken.fetchMaps(async () => { throw new Error('offline'); });
  const start = performance.now();
  assert.equal(await broken.chooseMaps(5000), null);
  assert.ok(performance.now() - start < 1000, 'a failure does not wait for the deadline');
});

test('stomp cracks rise before both impacts, fade afterwards and disappear after cancellation', () => {
  const run = make('colossus'), enemy = foe(run);
  enemy.move = 'stomp';
  run.marks = warning(run, enemy).map(m => ({ ...m, due: run.tick + m.total, enemyId: enemy.id }));
  const cracks = Array.from({ length: 4 }, () => new THREE.Vector4()), picture = makeFightCracks(cracks);
  picture.update(run);
  const first = cracks[0].w;
  advance(run, 32);
  picture.update(run);
  assert.ok(cracks[0].w > first && cracks[1].w > 0);
  advance(run, 28);
  const mark = run.marks.shift();
  picture.event({ type: 'strike', enemyType: 'colossus', move: 'stomp', ...mark }, run);
  picture.update(run);
  assert.equal(cracks[1].w, 1);
  run.marks.length = 0;
  picture.update(run);
  assert.equal(cracks[0].w, 1);
  assert.equal(cracks[1].w, 0);
  advance(run, 45);
  picture.update(run);
  assert.equal(cracks[0].w, .5);
  advance(run, 45);
  picture.update(run);
  assert.ok(cracks.every(c => c.w === 0));
});

test('the fight keeps its orientation through a pillar loss: after the Dawn\'s film it is the same fight', () => {
  const guardian = make('colossus');
  assert.equal(vigilCamera.frame(guardian).foe, foe(guardian));
  const run = quietKing(), king = foe(run);
  Object.assign(run.story, { side: 'square', arena: 'square' });   // the Keeper is in the King's arena
  const rig = { camera: { aspect: 390 / 844 }, shot: { at: new THREE.Vector3(), to: new THREE.Vector3() } };
  const hero = new THREE.Vector3(run.hero.x, run.hero.y, run.hero.z);
  Object.assign(run.story.powers, { hammer: false, spear: false });
  const { aim } = vigilCamera.frame(run);
  assert.deepEqual(lost(update(run, [drain(run)])), ['dawn']);
  // The Dawn's loss is a film now (takings.js); once it is over the play's eye takes the same fight, turned a little
  // to the dying pillar.
  assert.equal(king.state, 'catch');
  advance(run, run.tuning.king.catch + 2);
  Object.assign(king, { state: 'move', stateTick: 0 });          // its end, as the rules close the film
  run.marks = [{ enemyId: king.id, due: run.tick + 30 }];
  vigilShot(run, rig, hero, 1 / 60, false);
  assert.equal(rig.shot.on, 0);
  assert.equal(vigilCamera.frame(run).aim, aim);
  run.marks = [];
  assert.equal(vigilCamera.frame(run).aim, aim);
  assert.ok(vigilCamera.frame(run).pan > 0);
  const withPan = createCamera(), withoutPan = createCamera();
  for (const eye of [withPan, withoutPan]) {
    eye.place(vigilCamera, ground.height); eye.resize(390, 844); eye.reset(hero);
  }
  const lossAt = run.story.lossAt;
  for (let i = 0; i < 60; i++) {
    run.story.lossAt = lossAt;
    withPan.update(run, hero.x, hero.y, hero.z, 1 / 60, true);
    run.story.lossAt = null;
    withoutPan.update(run, hero.x, hero.y, hero.z, 1 / 60, true);
    assert.equal(withPan.yaw, withoutPan.yaw);
  }
  run.story.lossAt = lossAt;
  advance(run, 120);
  assert.equal(vigilCamera.frame(run).aim, aim);
});

test('the finish leaps with the forged hammer and lands inside the square', () => {
  const run = make('colossus'), enemy = foe(run);
  Object.assign(enemy, { state: 'finish', stateTick: 42 });
  const leap = finishPose(run, run.hero);
  assert.equal(leap.weapon, 'hammer');
  assert.ok(leap.y > run.hero.y + 4);
  enemy.stateTick = 149;
  const land = finishPose(run, run.hero);
  assert.ok(Math.hypot(land.x, land.z) < SQUARE.r - 1);
  assert.equal(land.y, 0);
  assert.equal(land.weapon, 'sword');
});

test('the guardian finishes in four to five seconds and the same dark slumped pose survives as the ruin', async () => {
  const source = await loadGuardian(), view = makeColossus(source), run = make('colossus'), enemy = foe(run);
  // From the strike to the dust 4-5 s of play (the slow half second included), then the near shot of the head.
  assert.equal(run.tuning.colossus.finish, END.total);
  const slow = END.slowUntil - END.strike, played = (END.dust - END.strike - slow) / 60 + slow / 60 / SLOW_PACE;
  assert.ok(played >= 4 && played <= 5, `${played} s`);
  Object.assign(enemy, { state: 'finish', stateTicks: run.tuning.colossus.finish });
  view.update(enemy, 0, 0, run);
  const head = () => view.bones.Head.getWorldPosition(new THREE.Vector3());
  const kneel = head();
  view.update(enemy, 0, 42, run);
  assert.ok(view.world.children.some(mesh => mesh.visible));
  view.update(enemy, 0, run.tuning.colossus.finish, run);
  const finish = head();
  assert.ok(finish.y < kneel.y - 1, `${kneel.y} -> ${finish.y}`);
  Object.assign(enemy, { state: 'dead', stateTicks: 20 });
  view.update(enemy, 0, 0, run);
  assert.ok(head().distanceTo(finish) < .01, `${head().distanceTo(finish)}`);
  assert.equal(view.uniforms.uGuardian.value.x, 0);
  assert.equal(view.uniforms.uGuardian.value.w, 2);
  // The whole statue lies broken in his own parts (the body's stone, drawn part by part), no plate rubble.
  const parts = view.group.children.filter(o => /^Guardian end part /.test(o.name));
  assert.ok(view.whole && parts.length >= 6 && parts.every(o => o.visible || o.geometry.drawRange.count === 0));
  assert.equal(view.group.getObjectByName('guardian_body').visible, false);
  assert.ok(view.world.children.every(mesh => !mesh.visible));
});


test('the portrait catch and last-blow shots keep the Keeper and King inside the frame', () => {
  const run = quietKing(), king = foe(run);
  Object.assign(king, { x: 0, z: COURT.north + 4 });
  Object.assign(run.hero, { x: king.x, y: COURT.y, z: king.z + 2.8 });
  const eye = new THREE.PerspectiveCamera(75, 390 / 844, .1, 1400);
  const shot = { at: new THREE.Vector3(), to: new THREE.Vector3() }, rig = { camera: eye, shot };
  const hero = new THREE.Vector3(run.hero.x, run.hero.y, run.hero.z);
  for (const [state, move, stateTick] of [['catch', 'rake', 30], ['tell', 'last', 35]]) {
    Object.assign(king, { state, move, stateTick, stateTicks: state === 'catch' ? 70 : 60 });
    if (state === 'tell') {
      run.tick += 300;
      vigilShot(run, rig, hero, 1 / 60, false);
      assert.equal(shot.on, 1);
      run.tick += 600;
    } else run.tick += 900;
    vigilShot(run, rig, hero, 1 / 60, false);
    assert.equal(shot.on, 1);
    eye.position.copy(shot.at); eye.lookAt(shot.to); eye.fov = shot.lens;
    eye.updateProjectionMatrix(); eye.updateMatrixWorld(true);
    for (const p of [hero, hero.clone().add(new THREE.Vector3(0, 2.1, 0)),
      new THREE.Vector3(king.x, COURT.y + 5.7, king.z), new THREE.Vector3(king.x, COURT.y, king.z),
      new THREE.Vector3(king.x, COURT.y + 3.3, king.z + 2.1)]) {
      assert.ok(p.clone().applyMatrix4(eye.matrixWorldInverse).z < 0);
      p.clone().project(eye).toArray().forEach((value, index) => {
        assert.ok(Math.abs(value) < (index < 2 ? .9 : 1), `${state}: ${p.toArray()} at ${value}`);
      });
    }
  }
});


// The turn to a dying pillar (the driver's rule, 25 Dec): only where it shows the pillar's head, with the Keeper and the
// King, in the play's own lens; it never widens the lens and never rolls the picture. Else the row of fires tells it.
test('in four real duels a turn to a dying pillar shows its head and the Keeper, never widens the lens nor rolls the picture', () => {
  for (const seed of [1, 7, 26, 49]) for (const [w, h] of [[1280, 720], [390, 844]]) {
    const run = FIGHTS['vigil-king'].setup({ seed }), memory = newMemory(seed);
    const rig = createCamera(), at = new THREE.Vector3(), point = new THREE.Vector3(), side = new THREE.Vector3();
    rig.place(vigilCamera, ground.height); rig.resize(w, h); rig.reset(run.hero);
    const widest = w > h ? 72.5 : 104.5;
    for (let i = 0; i < 7200 && !run.story.end; i++) {
      // Four fires, four lives: the careful bot is hardly hit, so its bar is emptied four times along the duel.
      if (i && i % 700 === 0 && i <= 2800) run.story.life = 0;
      step(run, BOTS.careful(run, memory));
      at.set(run.hero.x, run.hero.y, run.hero.z);
      vigilShot(run, rig, at, 1 / 60, false);
      rig.update(run, at.x, at.y, at.z, 1 / 60, false);
      const cam = rig.camera, frame = vigilCamera.frame(run);
      if (rig.shot.on > 0) continue;
      assert.ok(cam.fov <= widest, `seed ${seed}, ${w} x ${h}, tick ${run.tick}: a ${cam.fov.toFixed(0)} degree lens`);
      assert.ok(Math.abs(side.setFromMatrixColumn(cam.matrixWorld, 0).y) < .01, `seed ${seed}: the picture rolled`);
      if (!(frame.pan > .95 && frame.turn > .95 && frame.turnOk)) continue;
      const b = frame.beacon;
      for (const [x, y, z] of [[b.x, b.y + 2.6 + 460 * frame.beaconLife ** 1.5, b.z], [at.x, at.y + 1, at.z]]) {
        point.set(x, y, z).project(cam);
        assert.ok(Math.abs(point.x) < 1 && Math.abs(point.y) < 1 && point.z < 1, `seed ${seed}, ${w} x ${h}, tick ${run.tick}: turned, and the pillar's head or the Keeper is out of the picture`);
      }
    }
  }
});


test('the portrait follow eye stays off the temple, may go out over the west rail, and keeps both bodies in view', () => {
  for (const [x, z, kx, kz] of [[0, -61.9, 0, -55], [-12.4, -56, -6, -56]]) {
    const run = make('king'), hero = run.hero, king = foe(run);
    Object.assign(hero, { x, y: COURT.y, z, fx: kx - x, fz: kz - z });
    Object.assign(king, { x: kx, z: kz, state: 'tired' });
    const rig = createCamera();
    rig.place(vigilCamera, ground.height); rig.resize(390, 844); rig.reset(hero);
    for (let i = 0; i < 240; i++) rig.update(run, x, COURT.y, z, 1 / 120, true);
    // Past the west rail there is only air, and the eye may go there in the King's duel; never into the temple.
    assert.ok(rig.camera.position.z > COURT.north - .3);
    for (const p of [new THREE.Vector3(x, COURT.y, z), new THREE.Vector3(x, COURT.y + 2, z), new THREE.Vector3(kx, COURT.y + 3, kz)]) {
      assert.ok(p.clone().applyMatrix4(rig.camera.matrixWorldInverse).z < 0);
      assert.ok(p.project(rig.camera).toArray().every(v => Math.abs(v) < 1));
    }
  }
});

test('the King waits in the door until the Keeper stands on the court; a deep step sounds while he climbs', () => {
  const run = make('king'), king = foe(run), spec = specOf(run);
  for (let i = 0; i < 300; i++) assert.ok(!step(run).some(e => e.type === 'rise'));
  assert.equal(king.stateTick, 0);
  // On the stair: no entrance until `come`, and his steps from the door.
  Object.assign(run.hero, { x: 0, z: -40, y: ground.height(0, -40) });
  let steps = 0;
  while (run.stepTick < spec.come - 1) { const events = step(run); steps += events.filter(e => e.type === 'stomp' && e.deep).length; assert.ok(!events.some(e => e.type === 'rise')); }
  assert.ok(steps >= 3, `${steps} deep steps`);
  Object.assign(run.hero, { x: 0, z: -55, y: ground.height(0, -55) });
  assert.ok(step(run).some(e => e.type === 'rise'));
  assert.equal(run.story.wakeAt, run.tick);
  assert.equal(run.story.arena, 'court');
  assert.equal(king.stateTicks, spec.wake);
  for (let i = 0; i < spec.wake; i++) step(run);
  assert.notEqual(king.state, 'wake');
});

test('a Keeper who stays on the stair gets the King in the nearer arena, waiting; his clock runs, and his last blow comes', () => {
  for (const [z, side] of [[-40, 'court'], [-25, 'square']]) {
    const run = make('king'), king = foe(run), spec = specOf(run);
    Object.assign(run.hero, { x: 0, z, y: ground.height(0, z) });
    let rose = false;
    for (let i = 0; i < spec.come + 5 && !rose; i++) rose = step(run).some(e => e.type === 'rise');
    assert.ok(rose, 'he comes after his wait');
    assert.equal(run.story.side, side);
    assert.equal(run.story.arena, null, 'no wall while the Keeper is on the stair');
    for (let i = 0; i < 600; i++) step(run);
    assert.equal(king.state, 'wake', 'he waits in his arena, never on the stair');
    let i = 0;
    for (; i < spec.deadline + 1200 && run.stepName === 'king'; i++) step(run);
    assert.equal(run.stepName, 'fall', `the duel ended within ${(i / 60).toFixed(0)} s more`);
  }
});

test('every fire eaten before his rage: the King comes into it at its hardest', () => {
  const run = make('king'), king = foe(run);
  Object.assign(run.hero, { x: 0, z: -55, y: ground.height(0, -55) });
  while (king.state === 'wake' || run.story.wakeAt === null) step(run);
  for (const name of Object.keys(run.story.powers)) run.story.powers[name] = false;
  king.hp = king.maxHp / 2;
  for (let i = 0; i < 5 && king.phase === 1; i++) step(run);
  assert.equal(king.phase, 3);
});

test('a Keeper who stays on the square brings the King down in one leap, and the fire closes the stair', () => {
  const run = make('king'), king = foe(run), spec = specOf(run);
  let rose = false;
  for (let i = 0; i < spec.come + 5 && !rose; i++) rose = step(run, {}).some(e => e.type === 'rise');
  assert.ok(rose);
  assert.equal(run.story.arena, 'square');
  assert.ok(Math.hypot(king.x, king.z) <= 15, `he lands on the square at ${king.x.toFixed(1)}, ${king.z.toFixed(1)}`);
  // The stair is closed at its foot: walking at it stops before the stair.
  for (let i = 0; i < 600; i++) step(run, { x: 0, z: -1 });
  assert.ok(run.hero.z > STAIR.from - 1.5, `the Keeper went up to ${run.hero.z.toFixed(1)}`);
});

async function loadRig(name) {
  const file = await readFile(new URL('../public/' + name + '.glb', import.meta.url)), size = file.readUInt32LE(12);
  const json = JSON.parse(file.toString('utf8', 20, size + 20));
  delete json.images; delete json.textures; delete json.samplers;
  json.materials = json.materials?.map(({ name, pbrMetallicRoughness, emissiveFactor }) => ({
    name, emissiveFactor, pbrMetallicRoughness: { baseColorFactor: pbrMetallicRoughness?.baseColorFactor }
  }));
  let body = JSON.stringify(json);
  body += ' '.repeat((4 - Buffer.byteLength(body) % 4) % 4);
  const bytes = Buffer.concat([file.subarray(0, 20), Buffer.from(body), file.subarray(20 + size)]);
  bytes.writeUInt32LE(bytes.length, 8);
  bytes.writeUInt32LE(Buffer.byteLength(body), 12);
  return new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength), '');
}

test('both hands meet the first impact circle on the guardian rig', async () => {
  const view = makeColossus(await loadGuardian()), run = make('colossus'), enemy = foe(run);
  Object.assign(enemy, { fx: -1, fz: 0, move: 'stomp', state: 'tell', stateTicks: 60 });
  view.group.position.set(enemy.x, GUARDIAN.y, enemy.z);
  view.group.rotation.y = GUARDIAN.yaw;
  const mark = warning(run, enemy)[0];
  view.update(enemy, 0, mark.total, run);
  for (const hand of ['LeftHand', 'RightHand']) {
    const point = view.bones[hand].getWorldPosition(new THREE.Vector3());
    assert.ok(Math.hypot(point.x - mark.x, point.z - mark.z) <= mark.r, hand + ': ' + point.toArray());
  }
});

test('the forged hammer meets the brow in the real leap pose from different starts', async () => {
  const keeper = await makeHero(await loadRig('keeper'), null, () => 0, async () => {});
  const view = makeColossus(await loadGuardian());
  for (const start of [[0, 0], [10, -4], [11, 4]]) {
    const run = make('colossus'), enemy = foe(run);
    Object.assign(run.hero, { x: start[0], z: start[1], y: 0 });
    Object.assign(enemy, { state: 'finish', stateTicks: 150, fx: -1, fz: 0 });
    view.reset();
    view.group.position.set(enemy.x, GUARDIAN.y, enemy.z);
    view.group.rotation.y = GUARDIAN.yaw;
    for (let t = 0; t <= 60; t++) {
      enemy.stateTick = t;
      view.update(enemy, 1 / 60, t, run);
      const scene = heroPose(run, run.hero, 0, keeper);
      assert.ok(scene.y > 2.2 || distance(scene, enemy) >= enemy.radius + run.tuning.hero.radius - 1e-6,
        'finish leap entered the guardian at tick ' + t);
      keeper.update(run, run.hero.x, run.hero.y, run.hero.z, 1 / 60, 1 / 60, 0, scene);
    }
    const brow = view.uniforms.uBrow.value, head = keeper.hammer.node.localToWorld(keeper.hammer.head.clone());
    assert.ok(head.distanceTo(new THREE.Vector3(brow.x, brow.y, brow.z)) <= .3, head.toArray() + ' / ' + brow.toArray());
  }
});

test('the finish eye stays clear of the guardian and frames the Keeper, hammer and brow at impact', async () => {
  const keeper = await makeHero(await loadRig('keeper'), null, () => 0, async () => {});
  const view = makeColossus(await loadGuardian());
  for (const [w, h] of [[1280, 720], [390, 844]]) {
    for (const [x, z, yaw] of [[0, 0, GUARDIAN.yaw], [10, -4, GUARDIAN.yaw], [11, 4, GUARDIAN.yaw], [14.48, 1.18, -1.87]]) {
      const run = make('colossus'), enemy = foe(run), hero = run.hero;
      Object.assign(hero, { x, z, y: 0, vx: 0, vz: 0, fx: Math.sin(yaw + Math.PI), fz: Math.cos(yaw + Math.PI) });
      run.story.guardian.from = { x, y: 0, z };
      Object.assign(enemy, { state: 'kneel', stateTicks: 240, fx: Math.sin(yaw), fz: Math.cos(yaw) });
      view.reset(); keeper.reset();
      view.group.position.set(enemy.x, GUARDIAN.y, enemy.z);
      view.group.rotation.y = yaw;
      view.update(enemy, 0, 46, run);
      const rig = createCamera();
      rig.place(vigilCamera, ground.height); rig.resize(w, h); rig.reset(hero);
      for (let i = 0; i < 60; i++) rig.update(run, x, 0, z, 1 / 60, true);
      Object.assign(enemy, { state: 'finish', stateTicks: 150 });
      for (let t = 0; t <= 92; t++) {
        enemy.stateTick = t;
        advance(run, 1);
        const eye = rig.camera;
        vigilShot(run, rig, hero, 1 / 60, true);
        rig.update(run, x, 0, z, 1 / 60, true);
        view.update(enemy, 1 / 60, t, run);
        keeper.update(run, x, 0, z, 1 / 60, 1 / 60, 0, heroPose(run, hero, 0, keeper));
        if (t % 10 !== 0 || rig.shot.on === 0) continue;
        const label = `${w}x${h}, from ${x},${z}, tick ${t}`;
        const bounds = new THREE.Box3().setFromObject(view.group, true).getBoundingSphere(new THREE.Sphere());
        assert.ok(!bounds.containsPoint(eye.position), `${label}: eye inside guardian bounds`);
        if (t !== 60) continue;
        assert.equal(rig.shot.on, 1);
        const { uBrow } = view.uniforms;
        const brow = new THREE.Vector3(uBrow.value.x, uBrow.value.y, uBrow.value.z);
        const head = keeper.bones.mixamorigHead.getWorldPosition(new THREE.Vector3());
        for (const p of [keeper.group.position, head, keeper.hammer.node.localToWorld(keeper.hammer.head.clone()), brow]) {
          assert.ok(p.clone().applyMatrix4(eye.matrixWorldInverse).z < 0, `${label}: ${p.toArray()} behind the eye`);
          const q = p.clone().project(eye);
          assert.ok(q.toArray().every(v => Math.abs(v) < 1), `${label}: ${q.toArray()} outside the frame`);
        }
      }
    }
  }
});

// The shared lights start dark (a Vector4's w, its strength, would be 1), and the Dawn's rose light from the King's ribs
// shines only inside its film: out at the film's end, after a skip past it, and when the run begins again mid-film.
test('every shared light starts dark, and the Dawn\'s rose goes out at its film\'s end, at a skip and when the run begins again', async () => {
  for (const name of ['uFire', 'uShard', 'uRose']) assert.equal(shared[name].value.w, 0, name + ' starts lit');
  const king = makeShadow(await loadRig('shadow'), () => 0, () => {}, { mesh: new THREE.Mesh(new THREE.BoxGeometry(1, 2, 1)), axis: new THREE.Vector3(0, 1, 0), head: new THREE.Vector3(0, .7, 0) });
  const D = TAKINGS.dawn;
  const inFilm = t => {
    const run = quietKing(), enemy = foe(run);
    Object.assign(run.story, { taking: 'dawn', lossAt: run.tick - t });
    Object.assign(enemy, { state: 'catch', stateTick: t, stateTicks: 252 });
    return { run, enemy };
  };
  const at = t => { const { run, enemy } = inFilm(t); king.update(enemy, 1 / 60, t, run); return shared.uRose.value.w; };
  assert.ok(at(D.rose + 20) > .5, 'lit while the Dawn sinks into his ribs');
  assert.equal(at(D.shut + 40), 0, 'out after the ribs close');
  at(D.rose + 20);
  // A skip jumps the film to its cut back.
  assert.equal(at(D.out), 0, 'out after a skip');
  at(D.rose + 20);
  const run = quietKing();
  king.update(foe(run), 1 / 60, 0, run);
  assert.equal(shared.uRose.value.w, 0, 'out when the King fights again');
  at(D.rose + 20);
  king.reset();
  assert.equal(shared.uRose.value.w, 0, 'out when the run begins again');
});

test('the King closes on the real hammer head both in reach and when it flies into his hand', async () => {
  const keeper = await makeHero(await loadRig('keeper'), null, () => 0, async () => {});
  const king = makeShadow(await loadRig('shadow'), () => 0, () => {}, keeper.hammer);
  for (const distance of [1.8, 2, 2.2, 2.5, 3, 4, 6, 8]) {
    const run = quietKing(), enemy = foe(run);
    Object.assign(enemy, { state: 'catch', stateTick: 0, stateTicks: 70, x: 0, z: 0 });
    Object.assign(run.hero, { x: 0, y: 0, z: distance });
    king.reset();
    king.group.position.set(0, 0, 0);
    king.group.rotation.y = 0;
    for (let t = 0; t <= 38; t++) {
      enemy.stateTick = t;
      keeper.update(run, 0, 0, distance, 1 / 60, 1 / 60, 0, heroPose(run, run.hero));
      king.update(enemy, 1 / 60, t, run);
    }
    const caught = king.world.children.find(o => o.name === 'Caught hammer');
    const p = (caught.visible ? caught : keeper.hammer.node).localToWorld(keeper.hammer.head.clone());
    const middle = king.bones.RightHandMiddle1.getWorldPosition(new THREE.Vector3());
    assert.equal(caught.visible, distance > 2.05);
    assert.ok(p.distanceTo(middle) <= .3, distance + ': ' + p.distanceTo(middle));
    if (distance === 4) {
      run.story.lossAt = 0; run.tick = HAMMER.burst + 20;
      king.update(enemy, 1 / 60, HAMMER.burst + 20, run);
      const ribbon = king.world.getObjectByName('Taken power');
      assert.equal(ribbon.visible, true);
      const positions = ribbon.geometry.attributes.position, indices = ribbon.geometry.index;
      const center = new THREE.Vector3(), side = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
      const ring = 10, faces = 6;
      for (let j = 0; j < faces; j++) center.add(side.fromBufferAttribute(positions, ring * faces + j));
      center.divideScalar(faces);
      const i = ring * faces * 6;
      a.fromBufferAttribute(positions, indices.getX(i));
      b.fromBufferAttribute(positions, indices.getX(i + 1));
      c.fromBufferAttribute(positions, indices.getX(i + 2));
      assert.ok(b.sub(a).cross(c.sub(a)).dot(a.sub(center)) > 0, 'the visible face points out of the ribbon');
    }
  }
});

test('the court catch keeps the real hammer clear of the brazier flames', async () => {
  const keeper = await makeHero(await loadRig('keeper'), null, () => COURT.y, async () => {});
  const king = makeShadow(await loadRig('shadow'), () => COURT.y, () => {}, keeper.hammer);
  for (const [gap, yaw] of [[1.8, -.8], [1.8, .8], [4, -.4]]) {
    const run = quietKing(), enemy = foe(run), hero = run.hero;
    Object.assign(enemy, { state: 'catch', stateTicks: 70, x: 0, z: -60 });
    Object.assign(hero, { x: Math.sin(yaw) * gap, z: enemy.z + Math.cos(yaw) * gap, y: COURT.y });
    keeper.reset(); king.reset();
    king.group.position.set(enemy.x, COURT.y, enemy.z);
    const eye = new THREE.PerspectiveCamera(57, 1280 / 720, .1, 1400);
    const shot = { at: new THREE.Vector3(), to: new THREE.Vector3() }, rig = { camera: eye, shot };
    for (let t = 0; t <= 38; t++) {
      enemy.stateTick = t;
      keeper.update(run, hero.x, hero.y, hero.z, 1 / 60, 1 / 60, 0, heroPose(run, hero));
      king.update(enemy, 1 / 60, t, run);
      if (t !== 24 && t !== 38) continue;
      vigilShot(run, rig, hero, 1 / 60, true);
      const caught = king.world.getObjectByName('Caught hammer');
      const head = (caught.visible ? caught : keeper.hammer.node).localToWorld(keeper.hammer.head.clone());
      const ray = head.clone().sub(shot.at);
      for (const b of BRAZIERS) {
        // The flame card faces the eye, from the rim up 2.85 m, and is 1.5 m wide (vigil/fire.js).
        const base = new THREE.Vector3(b.x, COURT.y + 2.45, b.z).sub(shot.at);
        const normal = base.clone().setY(0).normalize(), depth = base.dot(normal) / ray.dot(normal);
        if (depth <= 0) continue;
        const p = ray.clone().multiplyScalar(depth).sub(base);
        const across = p.dot(new THREE.Vector3(normal.z, 0, -normal.x));
        assert.ok(Math.abs(across) > 1 || p.y < -.25 || p.y > 3.1, `${gap}, ${yaw}, tick ${t}: fire over hammer`);
      }
    }
  }
});

test('the catch frames both fighters standing at different stair heights', () => {
  for (const [w, h] of [[1280, 720], [390, 844]]) {
    const run = quietKing(), king = foe(run), hero = run.hero;
    Object.assign(hero, { x: -4.5, z: -47, y: ground.height(-4.5, -47) });
    Object.assign(king, { x: -4, z: -55, state: 'catch', stateTick: 30, stateTicks: 70 });
    const eye = new THREE.PerspectiveCamera(75, w / h, .1, 1400);
    const shot = { at: new THREE.Vector3(), to: new THREE.Vector3() }, rig = { camera: eye, shot };
    vigilShot(run, rig, hero, 1 / 60, false);
    eye.position.copy(shot.at); eye.lookAt(shot.to); eye.fov = shot.lens;
    eye.updateProjectionMatrix(); eye.updateMatrixWorld(true);
    for (const p of [new THREE.Vector3(hero.x, hero.y, hero.z), new THREE.Vector3(hero.x, hero.y + 2.1, hero.z),
      new THREE.Vector3(king.x, COURT.y, king.z), new THREE.Vector3(king.x, COURT.y + 5.7, king.z)]) {
      assert.ok(p.clone().applyMatrix4(eye.matrixWorldInverse).z < 0);
      assert.ok(p.project(eye).toArray().every(v => Math.abs(v) < 1), w + ' x ' + h + ': ' + p.toArray());
    }
  }
});

function inPicture(point, eye, label) {
  assert.ok(point.clone().applyMatrix4(eye.matrixWorldInverse).z < 0, `${label}: behind the eye`);
  const q = point.clone().project(eye);
  assert.ok(Math.abs(q.x) < .95 && Math.abs(q.y) < .95 && q.z >= -1 && q.z <= 1,
    `${label}: ${q.toArray()} outside the frame`);
}

test('the closing catch shows the whole Keeper and the hammer clear of the stair and court rails', async () => {
  const keeper = await makeHero(await loadRig('keeper'), null, ground.height, async () => {});
  const king = makeShadow(await loadRig('shadow'), ground.height, () => {}, keeper.hammer);
  const stage = await loadRig('vigil'), court = stage.scene.getObjectByName('court');
  court.updateWorldMatrix(true, false);
  const ray = new THREE.Raycaster();
  for (const [w, h] of [[1280, 720], [390, 844]]) {
    // The duel is never on the stair now (the King's fire closes it): the court, at its middle and at its edge.
    for (const where of ['court', 'court edge']) {
      const run = make('king'), enemy = foe(run), hero = run.hero;
      {
        const x = where === 'court' ? 0 : 11;
        Object.assign(enemy, { x, z: -56, state: 'catch', stateTicks: 70 });
        Object.assign(hero, { x, z: -54.2, y: COURT.y });
      }
      keeper.reset(); king.reset();
      king.group.position.set(enemy.x, ground.height(enemy.x, enemy.z), enemy.z);
      const rig = createCamera();
      rig.place(vigilCamera, ground.height); rig.resize(w, h); rig.reset(hero);
      for (let t = 0; t <= 38; t++) {
        enemy.stateTick = t;
        advance(run, 1);
        vigilShot(run, rig, hero, 1 / 60, true);
        rig.update(run, hero.x, hero.y, hero.z, 1 / 60, true);
        keeper.update(run, hero.x, hero.y, hero.z, 1 / 60, 1 / 60, 0, heroPose(run, hero));
        king.update(enemy, 1 / 60, t, run);
      }
      assert.equal(rig.shot.on, 1);
      const eye = rig.camera, label = `${where}, ${w}x${h}`;
      const caught = king.world.getObjectByName('Caught hammer');
      const hammer = (caught.visible ? caught : keeper.hammer.node).localToWorld(keeper.hammer.head.clone());
      const centre = hammer.clone().project(eye);
      assert.ok(Math.abs(centre.x) < .5 && Math.abs(centre.y) < .5, `${label}: hammer too far from the centre ${centre.toArray()}`);
      const points = ['LeftFoot', 'RightFoot', 'Hips', 'Head'].map(name => [name, keeper.bones['mixamorig' + name].getWorldPosition(new THREE.Vector3())]);
      points.push(['hammer', hammer]);
      for (const [name, point] of points) {
        inPicture(point, eye, `${label}, ${name}`);
        const direction = point.clone().sub(eye.position);
        ray.set(eye.position, direction.clone().normalize());
        ray.far = direction.length() - .05;
        const hits = ray.intersectObject(court).filter(hit => {
          // The rig stands on the rules' smooth slope, so a boot can touch the last stair tread.
          return !name.endsWith('Foot') || hit.distance < direction.length() - .25 ||
            Math.abs(hit.point.x) >= STAIR.half || hit.point.z <= STAIR.to;
        });
        assert.equal(hits.length, 0, `${label}: baked court blocks ${name}, eye ${eye.position.toArray()}, target ${point.toArray()}, hit ${hits[0]?.point.toArray()}`);
      }
    }
  }
});

test('the portrait idle finish frames both the guardian and the Keeper from ticks 15 to 45', async () => {
  const keeper = await makeHero(await loadRig('keeper'), null, ground.height, async () => {});
  const view = makeColossus(await loadGuardian());
  const run = createRun({ level: 'vigil', step: 'colossus', seed: 3 });
  const enemy = foe(run), hero = run.hero, rig = createCamera();
  rig.place(vigilCamera, ground.height); rig.resize(390, 844); rig.body(keeper.height); rig.reset(hero);
  view.group.position.set(enemy.x, GUARDIAN.y, enemy.z);
  const end = run.tuning.colossus.deadline + run.tuning.colossus.kneel + 60;
  for (let i = 0; run.tick < end && i < end + 500; i++) {
    step(run);
    view.group.position.set(enemy.x, GUARDIAN.y, enemy.z);
    view.group.rotation.y = Math.atan2(enemy.fx, enemy.fz);
    vigilShot(run, rig, hero, 1 / 60, true);
    rig.update(run, hero.x, hero.y, hero.z, 1 / 60, true);
    if (run.tick < end - 350) continue;
    view.update(enemy, 1 / 60, enemy.stateTick, run);
    keeper.update(run, hero.x, hero.y, hero.z, 1 / 60, 1 / 60, 0, heroPose(run, hero, 0, keeper));
    if (enemy.state !== 'finish' || enemy.stateTick < 15 || enemy.stateTick > 45 && enemy.stateTick !== 60) continue;
    const eye = rig.camera, label = `idle finish, tick ${run.tick}`;
    const brow = view.uniforms.uBrow.value;
    inPicture(new THREE.Vector3(brow.x, brow.y, brow.z), eye, `${label}, brow`);
    for (const name of ['LeftFoot', 'RightFoot', 'Hips', 'Head']) {
      inPicture(keeper.bones['mixamorig' + name].getWorldPosition(new THREE.Vector3()), eye, `${label}, ${name}`);
    }
    inPicture(keeper.hammer.node.localToWorld(keeper.hammer.head.clone()), eye, `${label}, hammer`);
  }
  assert.equal(run.tick, end);
  assert.equal(enemy.state, 'finish');
  assert.equal(enemy.stateTick, 60);
});

test('a shattered bowl cannot reappear as nearby statues change', async () => {
  // The stage uses the renderer only to bake the sky textures at load. No WebGL is needed for this state test.
  const renderer = { getRenderTarget: () => null, setRenderTarget() {}, render() {} };
  const parts = {}, kit = await loadRig('kit');
  kit.scene.traverse(o => { if (o.isMesh) parts[o.name] = o; });
  const stage = await makeVigilStage({ renderer, stone, shared, toon, parts, phone: true, cue() {} },
    { vigil: await loadRig('vigil'), guardian: await loadRig('guardian'), hero: await loadRig('hero'), cloak: await loadRig('cloak') }, async () => {});
  const run = make('colossus'), guardian = foe(run), bowl = stage.group.getObjectByName('Falling bowl');
  const sculpt = stage.group.getObjectByName('Waking kneeling guardian');
  const frame = { camera: new THREE.PerspectiveCamera(), mix: 0, dt: 1 / 60, real: 1 / 60, time: 0, calm: true };
  stage.reset(run);
  guardian.stateTick = 0;
  stage.update(run, frame);
  assert.equal(sculpt.visible, true);
  assert.equal(sculpt.material.userData.uniforms.uWakeCracks.value, 0);
  assert.notEqual(sculpt.material.userData.uniforms.uFire, shared.uFire);
  assert.equal(sculpt.material.userData.uniforms.uFire.value.w, 0);
  guardian.stateTick = 130;
  stage.update(run, frame);
  assert.equal(bowl.visible, true);
  assert.equal(sculpt.visible, true);
  assert.ok(sculpt.material.userData.uniforms.uWakeCracks.value > .9);
  // The bowl stays in the hands through the swap, falls when they let go and is gone once it has spilled.
  guardian.stateTick = WAKE_RELEASE - 1;
  stage.update(run, frame);
  assert.equal(bowl.visible, true);
  guardian.stateTick = WAKE_RELEASE + 37;
  stage.update(run, frame);
  assert.equal(bowl.visible, false);
  assert.equal(sculpt.visible, false);
  guardian.stateTick = WAKE_SWAP;
  stage.update(run, frame);
  assert.equal(sculpt.visible, false);
  guardian.state = 'move';
  for (const z of [45, 10, -55, 0]) {
    frame.camera.position.z = z;
    stage.update(run, frame);
    assert.equal(bowl.visible, false);
  }
  // The whole nearby rim statue disappears from both instanced batches, including its bowl and fire.
  const rimIndex = STATUES.length - 1, rim = STATUES[rimIndex];
  const sculptures = stage.group.children.filter(o => o.isInstancedMesh && o.material.userData.uniforms?.uStatueCover);
  const bowls = stage.group.children.find(o => o.isInstancedMesh && o.geometry === bowl.geometry);
  const fire = stage.group.children.find(o => o.geometry?.getAttribute('aFire'));
  assert.equal(sculptures.length, 2);
  assert.ok(bowls && fire);
  const matrix = new THREE.Matrix4(), at = new THREE.Vector3();
  const shown = () => sculptures.some(mesh => {
    for (let i = 0; i < mesh.count; i++) {
      mesh.getMatrixAt(i, matrix);
      at.setFromMatrixPosition(matrix);
      if (Math.hypot(at.x - rim.x, at.z - rim.z) < .01) return true;
    }
    return false;
  });
  const life = fire.geometry.getAttribute('aLife');
  const glowIndex = STATUES.length + 1 + BRAZIERS.length + PILLARS.length + rimIndex;
  for (const near of [true, false]) {
    frame.camera.position.set(near ? rim.x : 0, 4, near ? rim.z : 0);
    stage.update(run, frame);
    assert.equal(shown(), !near);
    bowls.getMatrixAt(rimIndex, matrix);
    assert.equal(at.setFromMatrixScale(matrix).length() > 0, !near);
    assert.equal(life.getX(rimIndex) > 0, !near);
    assert.equal(life.getX(glowIndex) > 0, !near);
    assert.equal(bowl.visible, false);
  }
  stage.dispose();
});

test('the King can walk along the stair corner toward the Keeper', () => {
  for (const side of [-1, 1]) {
    const run = quietKing(), king = foe(run);
    Object.assign(king, { x: side * 6.3, z: -52.5, state: 'move', next: null, think: 1000, home: { x: 0, z: -60 } });
    Object.assign(run.hero, { x: side * 3.3, z: -34, y: ground.height(side * 3.3, -34) });
    const before = distance(king, run.hero);
    for (let t = 0; t < 180; t++) {
      advance(run, 1);
      moveEnemies(run, []);
      assert.ok(ground.walk(king.x, king.z) + king.radius <= 1e-6);
    }
    assert.ok(king.z > -48 && distance(king, run.hero) < before - 2, 'the King got stuck on the stair corner: ' + king.x + ', ' + king.z);
  }
});

test('the mantle stays together in the two extreme wind-ups', async () => {
  const view = makeColossus(await loadGuardian()), run = make('colossus'), enemy = foe(run);
  view.group.position.set(enemy.x, GUARDIAN.y, enemy.z);
  view.group.rotation.y = GUARDIAN.yaw;
  view.update(enemy, 0, 0, run);
  const shell = view.group.getObjectByName('guardian_body');
  const sample = mesh => {
    const positions = mesh.geometry.getAttribute('position'), out = [];
    for (let i = 0; i < positions.count; i++) out.push(mesh.localToWorld(mesh.applyBoneTransform(i, new THREE.Vector3().fromBufferAttribute(positions, i))));
    return out;
  };
  const original = sample(shell), indices = shell.geometry.index;
  for (const move of ['stomp', 'fist']) {
    Object.assign(enemy, { move, state: 'tell', stateTicks: 60, stateTick: 30 });
    view.update(enemy, 0, 30, run);
    const posed = sample(shell);
    for (let i = 0; i < indices.count; i += 3) for (let j = 0; j < 3; j++) {
      const a = indices.getX(i + j), b = indices.getX(i + (j + 1) % 3);
      const old = original[a].distanceTo(original[b]), edge = posed[a].distanceTo(posed[b]);
      assert.ok(edge < Math.max(.8, old * 2), move + ': stone edge stretched from ' + old + ' to ' + edge);
    }
  }
});

test('the King has one landing shadow growing over his fixed leap mark, only in the vigil', () => {
  const effects = makeEffects(), run = quietKing(), enemy = foe(run);
  effects.place({ ground: ground.height });
  const shadow = effects.group.getObjectByName('King landing shadow');
  let count = 0;
  effects.group.traverse(o => { if (o.name === 'King landing shadow') count++; });
  assert.equal(count, 1);
  Object.assign(enemy, { x: -2, z: -55, fx: 1, fz: 0, state: 'tell', move: 'leap' });
  Object.assign(run.hero, { x: 5, z: -55 });
  const [mark] = aim(run, enemy).marks, start = run.tick;
  Object.assign(mark, { id: 100, enemyId: enemy.id, due: start + mark.total, t: 0 });
  run.marks = [mark];
  enemy.stateTicks = mark.total;
  const frame = { mix: 0, hero: run.hero, dt: 1 / 60, tall: 1 };
  const drawn = [];
  const add = effects.bits.add.bind(effects.bits);
  effects.bits.add = (kind, x, y, z, options) => { drawn.push({ kind, x, z, t: mark.t }); add(kind, x, y, z, options); };
  let radius = 0;
  // The last tick drawn in the warning is the one before impact: at the impact the King is already striking.
  for (let t = 0; t < mark.total; t++) {
    run.tick = start + t; mark.t = enemy.stateTick = t;
    enemy.x += .03; run.hero.x -= .02; // Neither body can drag the reserved landing spot.
    effects.update(run, frame);
    // Nothing on the ground while he still stands winding up: the shadow comes with the takeoff.
    const airborne = t / mark.total > .42;
    assert.equal(shadow.visible, airborne, `tick ${t}`);
    if (!airborne) continue;
    assert.deepEqual([shadow.position.x, shadow.position.z], [mark.x, mark.z]);
    assert.ok(shadow.scale.x > radius, `tick ${t}: the shadow did not grow`);
    radius = shadow.scale.x;
  }
  assert.equal(shadow.geometry.attributes.position.count, 4);
  assert.equal(shadow.material.depthWrite, false);
  assert.equal(shadow.material.polygonOffset, true);
  assert.equal(shadow.material.blending, THREE.MultiplyBlending);
  assert.ok(Math.abs(radius - mark.r) < mark.r * .1);
  assert.ok(drawn.some(p => p.kind === 'crumb') && drawn.some(p => p.kind === 'spark'));
  assert.ok(drawn.every(p => p.t >= mark.total - 12 && p.t < mark.total && Math.hypot(p.x - mark.x, p.z - mark.z) < mark.r));
  for (const state of ['strike', 'recover', 'move']) {
    enemy.state = state;
    effects.update(run, frame);
    assert.equal(shadow.visible, false, state);
  }
  enemy.state = 'tell'; enemy.move = 'crush';
  effects.update(run, frame);
  assert.equal(shadow.visible, false);
  enemy.move = 'leap';
  run.marks = [];
  effects.update(run, frame);
  assert.equal(shadow.visible, false);

  // Outside the vigil (the old temple is gone; the meadow draws its marks on the ground) a leaping King casts no shadow.
  const other = createRun({ level: 'meadow', step: 'court', seed: 7 }), oldKing = { ...enemy, id: 999, state: 'tell', move: 'leap' };
  other.enemies.push(oldKing);
  other.marks = [{ ...mark, enemyId: oldKing.id, t: mark.total - 6, due: other.tick + 6 }];
  effects.reset(); drawn.length = 0;
  effects.update(other, { ...frame, hero: other.hero });
  assert.equal(shadow.visible, false);
  assert.equal(drawn.length, 0);
  assert.ok(effects.group.children.some(m => m.visible && m.material?.uniforms?.uKind), 'the meadow still draws its warning');
});

test('the guardian raises pebbles and dust at every mark only in the second half before the first blow', () => {
  for (const move of ['stomp', 'fist', 'sweep']) {
    const effects = makeEffects(), run = make('colossus'), enemy = foe(run), start = run.tick;
    effects.place({ ground: () => GUARDIAN.y });
    Object.assign(enemy, { move, state: 'tell', fx: -1, fz: 0 });
    run.marks = warning(run, enemy).map((m, id) => ({ ...m, id, enemyId: enemy.id, due: start + m.total, t: 0 }));
    enemy.stateTicks = run.marks[0].total;
    const frame = { mix: 0, hero: run.hero, dt: 1 / 60, tall: 1 }, drawn = [];
    const add = effects.bits.add.bind(effects.bits);
    effects.bits.add = (kind, x, y, z, options) => { drawn.push({ kind, x, z, tick: run.tick }); add(kind, x, y, z, options); };
    for (let t = 0; t < enemy.stateTicks; t++) {
      run.tick = start + t; enemy.stateTick = t;
      effects.update(run, frame);
      effects.update(run, frame); // Two pictures of one tick cannot emit twice.
      if (t < enemy.stateTicks / 2 || move === 'sweep') assert.equal(drawn.length, 0, `${move}, tick ${t}`);
    }
    if (move !== 'sweep') {
      for (const mark of run.marks) {
        const here = drawn.filter(p => p.x === mark.x && p.z === mark.z);
        const pebbles = here.filter(p => p.kind === 'crumb'), dust = here.filter(p => p.kind === 'dust');
        assert.ok(pebbles.length > 1, move);
        assert.deepEqual(pebbles.map(p => p.tick), dust.map(p => p.tick));
        for (let i = 1; i < pebbles.length; i++) assert.equal(pebbles[i].tick - pebbles[i - 1].tick, 4);
      }
      assert.ok(drawn.every(p => run.marks.some(m => p.x === m.x && p.z === m.z)));
      assert.ok(drawn.every(p => p.tick >= start + enemy.stateTicks / 2 && p.tick < start + enemy.stateTicks));
    }
    // The later stomp mark is still pending after the first impact, but the wind-up is over.
    enemy.state = 'strike'; run.tick = start + enemy.stateTicks;
    const count = drawn.length;
    for (let t = 0; t < 24; t++) { run.tick++; effects.update(run, frame); }
    assert.equal(drawn.length, count);
    enemy.state = 'tell'; enemy.stateTick = enemy.stateTicks * .75;
    run.tick = start + enemy.stateTick; effects.reset(); drawn.length = 0;
    effects.update({ ...run, level: 'meadow' }, frame);
    assert.equal(drawn.length, 0);
  }
});

test('on the court the eye keeps out of the bowls and their flames, off the Keeper\'s head, and keeps him in the picture', () => {
  // A Keeper of the model's own height (2.2 m) backed against a door post, into a corner by a bowl, at the stair's top.
  const spots = [[2.4, -62.2, 0], [-2.4, -62.2, 0], [3.4, -62.4, 20], [9.3, -59.4, 225], [-9.3, -59.4, 135], [8.8, -61.9, 270],
    [11.2, -59.2, 180], [12.4, -59.6, 200], [0, -62.3, 0], [4.5, -52, 180], [-4.5, -52, 180], [12.5, -52, 135]];
  for (const [w, h] of [[1280, 720], [390, 844], [844, 390]]) for (const [x, z, deg] of spots) {
    const run = make('king'), king = foe(run), y = ground.height(x, z), where = `${w}x${h} at ${x}, ${z}, ${deg}°`;
    Object.assign(run.hero, { x, z, px: x, pz: z, y, py: y, fx: Math.sin(deg * Math.PI / 180), fz: Math.cos(deg * Math.PI / 180) });
    Object.assign(king, { x: x * .6, z: z + 5, state: 'move', stateTick: 0 });
    Object.assign(run.story, { wakeAt: run.tick, arena: 'court', side: 'court' });
    const rig = createCamera(), chest = new THREE.Vector3(x, y + 1.85, z), body = new THREE.Vector3(x, y + 1.3, z);
    rig.place(vigilCamera, ground.height); rig.body(2.2); rig.resize(w, h); rig.reset(run.hero);
    for (let i = 0; i < 150; i++) {
      vigilCamera.frame(run);
      rig.update(run, x, y, z, 1 / 60, true);
      if (i < 60) continue;
      const eye = rig.camera.position;
      for (const b of BRAZIERS) assert.ok(eye.y > COURT.y + 6 || Math.hypot(eye.x - b.x, eye.z - b.z) > b.r, `eye in a bowl, ${where}`);
      assert.ok(eye.distanceTo(chest) > 1, `eye in his head, ${where}`);
      rig.camera.updateMatrixWorld();
      const p = body.clone().project(rig.camera);
      assert.ok(Math.abs(p.x) < 1 && Math.abs(p.y) < 1 && p.z < 1, `Keeper out of the picture, ${where}`);
      // The picture looks where the controls walk: forward stays forward.
      const view = new THREE.Vector3(); rig.camera.getWorldDirection(view);
      assert.ok(Math.cos(Math.atan2(view.x, view.z) - rig.yaw) > .7, `the picture turned from the controls, ${where}`);
    }
  }
});

test('a Keeper who stops on the stair never brings the King onto it, not even for his last blow', () => {
  for (const walk of [400, 250]) {
    const run = make('king');
    for (let i = 0; i < 9000 && run.stepName === 'king'; i++) {
      step(run, i < walk ? { x: 0, z: -1 } : {});
      const king = foe(run);
      if (run.stepName === 'king' && run.story.wakeAt !== null) assert.ok(king.z > STAIR.from + 1 || king.z < STAIR.to - .5, `the King on the stair at z ${king.z.toFixed(2)}, tick ${run.tick}`);
    }
    assert.equal(run.stepName, 'fall');
  }
});

test('no blow of the King goes through a court bowl, and he does not queue a crush a bowl keeps short', () => {
  const setup = (k, h, state) => {
    const run = make('king'), king = foe(run);
    Object.assign(run.story, { wakeAt: run.tick, arena: 'court', side: 'court' });
    Object.assign(king, { x: k[0], z: k[1], px: k[0], pz: k[1], state, stateTick: 0, stateTicks: state === 'recover' ? 2 : 0, next: 'crush', think: 0 });
    Object.assign(run.hero, { x: h[0], z: h[1], px: h[0], pz: h[1], y: ground.height(...h), py: ground.height(...h) });
    return run;
  };
  const through = setup([7.6, -61.5], [9.2, -59.6], 'move');
  step(through);
  for (let i = 0; i < 90; i++) assert.ok(!step(through, i < 30 ? { x: 1, z: 0 } : {}).some(e => e.type === 'hurt'), `hurt through the bowl at tick ${through.tick}`);
  const short = setup([8.3, -61.4], [11.6, -57], 'recover');
  for (let i = 0; i < 60; i++) assert.ok(!step(short).some(e => e.type === 'tell' && e.move === 'crush'), 'a crush that cannot reach');
});

test('along the court rails the eye goes out over the air: it stays low and keeps the Keeper and the King in the picture', () => {
  // [from, to, the King's side]: the east, west and south rails, the King on the inner side of the Keeper.
  const walks = [[[12.4, -52.2], [12.4, -59.6], [-4, 0]], [[-12.4, -52.2], [-12.4, -59.6], [4, 0]],
    [[6.2, -51.7], [12.2, -51.7], [0, -4]], [[-6.2, -51.7], [-12.2, -51.7], [0, -4]]];
  for (const [w, h] of [[1280, 720], [390, 844]]) for (const [from, to, side] of walks) {
    const run = make('king'), king = foe(run), where = `${w}x${h} from ${from} to ${to}`;
    Object.assign(run.story, { wakeAt: run.tick, arena: 'court', side: 'court' });
    const rig = createCamera();
    rig.place(vigilCamera, ground.height); rig.body(2.2); rig.resize(w, h);
    for (let i = 0; i <= 240; i++) {
      const k = Math.min(1, i / 180), x = from[0] + (to[0] - from[0]) * k, z = from[1] + (to[1] - from[1]) * k, y = ground.height(x, z);
      Object.assign(run.hero, { x, z, px: x, pz: z, y, py: y, fx: side[0] / 4, fz: side[1] / 4 });
      Object.assign(king, { x: x + side[0], z: z + side[1], state: 'move', stateTick: 0 });
      if (i === 0) rig.reset(run.hero);
      vigilCamera.frame(run);
      rig.update(run, x, y, z, 1 / 60, true);
      if (i < 60) continue;
      const eye = rig.camera.position;
      assert.ok(eye.y - y < 4, `the eye ${(eye.y - y).toFixed(2)} m over the Keeper, ${where}, step ${i}`);
      rig.camera.updateMatrixWorld();
      for (const p of [new THREE.Vector3(x, y + 1.3, z), new THREE.Vector3(king.x, y + 2, king.z)]) {
        const q = p.project(rig.camera);
        assert.ok(Math.abs(q.x) < 1 && Math.abs(q.y) < 1 && q.z < 1, `a body out of the picture, ${where}, step ${i}`);
      }
    }
  }
});

/** Triangles a picture sends to the card from a group: each visible mesh within its draw range, times its instances, and
 * once more for the shadow pass when it casts one. A check of the stage's own share, not a measure of a device. */
function frameTriangles(group) {
  let total = 0;
  group.traverseVisible(o => {
    if (!o.isMesh || !o.geometry) return;
    const g = o.geometry, all = g.index ? g.index.count : g.attributes.position?.count ?? 0;
    const drawn = Math.min(all, g.drawRange.count) / 3 * (o.isInstancedMesh ? o.count : g.isInstancedBufferGeometry ? g.instanceCount : 1);
    total += drawn * (o.castShadow ? 2 : 1);
  });
  return Math.round(total);
}

test('the sacrifice draws only the stub of the bridge and the guardians the eye can see: the phone tier keeps its triangle limit', async () => {
  const renderer = { getRenderTarget: () => null, setRenderTarget() {}, render() {} };
  const parts = {}, kit = await loadRig('kit');
  kit.scene.traverse(o => { if (o.isMesh) parts[o.name] = o; });
  const stage = await makeVigilStage({ renderer, stone, shared, toon, parts, phone: true, cue() {} },
    { vigil: await loadRig('vigil'), guardian: await loadRig('guardian'), hero: await loadRig('hero'), cloak: await loadRig('cloak') }, async () => {});
  const run = make('fall');
  for (let i = 0; i < 234; i++) step(run);
  const camera = new THREE.PerspectiveCamera();
  camera.position.set(-5, 2.8, 27);
  const frame = { camera, mix: 1, dt: 1 / 60, real: 1 / 60, time: 4, calm: false };
  stage.reset(run);
  stage.update(run, frame);
  const fall = frameTriangles(stage.group);
  console.log('sacrifice stage triangles', fall);
  assert.ok(fall < 330000, `${fall} triangles`);
});

test('the guardian phone picture fits the draw and triangle budget with two blocks, a stamp and debris', async () => {
  const renderer = { getRenderTarget: () => null, setRenderTarget() {}, render() {} };
  const parts = {}, kit = await loadRig('kit'), source = await loadGuardian(), effects = makeEffects();
  kit.scene.traverse(o => { if (o.isMesh) parts[o.name] = o; });
  const stage = await makeVigilStage({ renderer, stone, shared, toon, parts, effects, phone: true, cue() {} },
    { vigil: await loadRig('vigil'), guardian: await loadRig('guardian'), hero: await loadRig('hero'), cloak: await loadRig('cloak') }, async () => {});
  const keeper = await makeHero(await loadRig('keeper'), effects, () => 0, async () => {});
  const view = makeColossus(source, stage.guardian, effects), run = make('colossus'), enemy = foe(run);
  Object.assign(enemy, { state: 'strike', move: 'stamp', stateTicks: 20, stateTick: 5, x: 0, z: 0, px: 0, pz: 0 });
  Object.assign(run.story.guardian, { shed: true, armLost: true, arm: { x: 5, z: 2, yaw: 1 }, holes: [{ x: -4, z: 2 }, { x: 3, z: 2 }] });
  run.projectiles = [0, 1].map(i => ({ id: i, kind: 'block', x: i * 2, y: 3, z: 2, born: run.tick - 12, flight: 54, returning: i === 1 }));
  run.marks = [{ kind: 'ring', move: 'stamp', x: 0, z: 0, inner: 3.9, r: 5.8, total: 68, due: run.tick + 5, enemyId: enemy.id }];
  const eye = new THREE.PerspectiveCamera(82, 390 / 844, .1, 1000);
  eye.position.set(0, 4.3, 14); eye.lookAt(0, 3, 0); eye.updateMatrixWorld(true);
  const frame = { camera: eye, mix: 1, dt: 1 / 60, real: 1 / 60, time: 4, calm: false, hero: new THREE.Vector3(run.hero.x, run.hero.y, run.hero.z), tall: 1 };
  stage.reset(run); effects.place(stage);
  effects.dust(0, .2, 0, 30, 5, 1);
  effects.stones(0, 0, 0, 22);
  stage.update(run, frame); view.update(enemy, 1 / 60, 5, run);
  keeper.update(run, run.hero.x, run.hero.y, run.hero.z, 1 / 60, 1 / 60, 0);
  effects.update(run, frame); effects.finish(frame.dt);
  assert.equal(view.world.getObjectByName('Guardian blocks').count, 2);
  assert.ok(view.world.getObjectByName('Guardian stamp wave').count > 0);
  const groups = [stage.group, view.group, view.world, keeper.group, effects.group];
  function budget(label) {
    const triangles = groups.reduce((n, g) => n + frameTriangles(g), 0);
    let draws = 0;
    for (const group of groups) group.traverseVisible(o => {
      if (!o.geometry || !(o.isMesh || o.isPoints || o.isLine)) return;
      const g = o.geometry, count = o.isInstancedMesh ? o.count : g.isInstancedBufferGeometry ? g.instanceCount : 1;
      if (!count || !g.drawRange.count) return;
      draws += Math.max(1, Array.isArray(o.material) ? g.groups.length : 1) * (o.castShadow ? 2 : 1);
    });
    console.log(label, draws, 'draws,', triangles, 'triangles');
    assert.ok(draws <= 120, draws + ' draws');
    assert.ok(triangles <= 450000, triangles + ' triangles');
  }
  budget('guardian phone picture');
  await view.upgradeChunks(() => loadRig('guardian-chunks'));
  for (const [name, part] of Object.entries(run.story.guardian.parts)) {
    const [x, y, z] = PARTS[name].at;
    Object.assign(part, { stage: 'broken', hp: 0, break: { x, y, z, tick: run.tick, fx: 0, fz: 1 } });
  }
  view.update(enemy, 1 / 60, 5, run);
  budget('guardian phone picture with broken plates');
  run.story.guardian.collapse = { at: run.tick, detached: Array.from({ length: 27 }, (_, id) => ({ id, tick: run.tick, final: true })) };
  Object.assign(enemy, { state: 'finish', stateTicks: 270, stateTick: 225 });
  view.update(enemy, 1 / 60, 225, run);
  budget('guardian phone picture with all chunks falling');
  run.tick += 180; view.update(enemy, 1 / 60, 225, run);
  budget('guardian phone picture with all chunks settled');
});

test('a Keeper who waits on the stair sees his four fires go one by one, then the last blow lands at the arena\'s brink, late', () => {
  for (const z of [-40, -25]) {
    const run = make('king'), spec = specOf(run), lost = [];
    Object.assign(run.hero, { x: 0, z, y: ground.height(0, z) });
    let struck = null;
    for (let i = 0; i < 9000 && run.stepName === 'king'; i++) {
      const events = step(run);
      for (const e of events) if (e.type === 'lost') lost.push(run.tick);
      const blow = events.find(e => e.type === 'strike' && e.move === 'last');
      if (blow) struck = { king: { ...position(foe(run)) }, mark: run.marks.find(m => m.enemyId === foe(run).id) ?? blow };
      assert.ok(!events.some(e => e.type === 'hurt'), `the Keeper hurt on the stair at tick ${run.tick}`);
    }
    assert.equal(lost.length, 4, 'four losses');
    assert.ok(lost.every((t, i) => !i || t - lost[i - 1] >= spec.loss - 1), `one at a time: ${lost}`);
    assert.equal(run.story.late, true);
    assert.equal(run.stepName, 'fall');
    assert.ok(struck, 'the last blow fell');
  }
});

test('the life bar: blows take by their harm, the crowd never empties it, it comes back between fights, the guardian says so once', () => {
  const spec = TUNING.vigil.life;
  const crowd = make('horde');
  for (let i = 0; i < 20; i++) update(crowd, [{ type: 'hurt', by: 'husk', harm: 'heavy' }]);
  assert.equal(crowd.story.life, spec.floor, 'the crowd never takes the last of it');
  crowd.enemies = [];
  for (let i = 0; i < 60; i++) update(crowd);
  assert.ok(Math.abs(crowd.story.life - Math.min(1, spec.floor + spec.back)) < 1e-6, 'a second without a fight gives back its share');
  const guardian = make('colossus');
  guardian.story.life = .1;
  foe(guardian).state = 'move';                                     // awake and fighting: no life comes back
  assert.ok(update(guardian, [{ type: 'hurt', by: 'colossus', harm: 'heavy' }]).some(e => e.type === 'lifeOut'));
  assert.equal(guardian.story.life, 0);
  assert.ok(!update(guardian, [{ type: 'hurt', by: 'colossus', harm: 'heavy' }]).some(e => e.type === 'lifeOut'));
});

test('on the square the eye never turns by itself while he stands or fights, and the hand\'s pitch holds everywhere', () => {
  const run = make('horde'), rig = createCamera();
  rig.place(vigilCamera, ground.height); rig.body(2.2); rig.resize(1280, 720);
  // A foe near: he fights. Round the whole rim, standing, and walking along it.
  // Every 30° but the stair's foot (0°), where the stair itself rises behind him.
  for (let a = 30; a < 360; a += 30) {
    const r = SQUARE.r - .8, x = Math.sin(a * Math.PI / 180) * r, z = -Math.cos(a * Math.PI / 180) * r, y = ground.height(x, z);
    Object.assign(run.hero, { x, z, px: x, pz: z, y, vx: 0, vz: 0, fx: -x / r, fz: -z / r });
    run.enemies = [{ ...run.hero, id: 99, type: 'husk', hp: 20, maxHp: 20, state: 'move', x: x * .8, z: z * .8 }];
    rig.reset(run.hero);
    for (let i = 0; i < 30; i++) { vigilCamera.frame(run); rig.update(run, x, y, z, 1 / 60, true); }
    const yaw = rig.yaw;
    for (let i = 0; i < 180; i++) { vigilCamera.frame(run); rig.update(run, x, y, z, 1 / 60, true); }
    assert.ok(Math.abs(Math.atan2(Math.sin(rig.yaw - yaw), Math.cos(rig.yaw - yaw))) < 1e-9, `the eye turned by itself at ${a}°`);
    // The hand looks low: the eye goes there within .2 s and stays.
    rig.turn(0, -5 * Math.PI / 180 - rig.pitch);
    for (let i = 0; i < 12; i++) { vigilCamera.frame(run); rig.update(run, x, y, z, 1 / 60, true); }
    // From the eye's pivot, his chest (the 2.2 m Keeper's): where the hand's pitch is measured.
    const eye = rig.camera.position, height = Math.atan2(eye.y - (y + 1.35 * 2.2 / 1.65), Math.hypot(eye.x - x, eye.z - z));
    assert.ok(height < 2 * Math.PI / 180, `at ${a}° the eye stands ${(height * 180 / Math.PI).toFixed(1)}° high, the hand asked -5°`);
    for (let i = 0; i < 240; i++) { vigilCamera.frame(run); rig.update(run, x, y, z, 1 / 60, true); }
    assert.ok(Math.abs(rig.pitch - -5 * Math.PI / 180) < 1e-6, `at ${a}° the hand's pitch was pulled back while he fought`);
  }
});

test('in a duel the eye brings the foe back slowly after the hand has rested 1.5 s, never faster than 60° a second', () => {
  const run = make('king'), king = foe(run), rig = createCamera();
  Object.assign(run.story, { wakeAt: run.tick, arena: 'court', side: 'court' });
  const x = 0, z = -56, y = ground.height(x, z);
  Object.assign(run.hero, { x, z, px: x, pz: z, y, fx: 0, fz: 1 });
  // The King far to the right of the picture.
  Object.assign(king, { x: 9, z: -58, state: 'move', stateTick: 0 });
  rig.place(vigilCamera, ground.height); rig.body(2.2); rig.resize(390, 844); rig.reset(run.hero);
  rig.turn(0, 0.0001);                                         // the hand has just been on the camera
  const pitch = rig.pitch, yaws = [];
  for (let i = 0; i < 300; i++) { vigilCamera.frame(run); rig.update(run, x, y, z, 1 / 60, true); yaws.push(rig.yaw); }
  const turn = i => Math.atan2(Math.sin(yaws[i] - yaws[i - 1]), Math.cos(yaws[i] - yaws[i - 1]));
  for (let i = 1; i < 88; i++) assert.equal(turn(i), 0, 'no keeping before the hand has rested 1.5 s');
  for (let i = 1; i < yaws.length; i++) assert.ok(Math.abs(turn(i)) <= 60 * Math.PI / 180 / 60 + 1e-9, `${(turn(i) * 3600 / Math.PI * 180 / 60).toFixed(1)}°/s`);
  assert.ok(Math.abs(Math.atan2(Math.sin(yaws.at(-1) - yaws[0]), Math.cos(yaws.at(-1) - yaws[0]))) > .2, 'the eye turned toward him');
  assert.equal(rig.pitch, pitch, 'the pitch is never pulled');
  rig.turn(.05, 0);
  const held = rig.yaw;
  for (let i = 0; i < 60; i++) { vigilCamera.frame(run); rig.update(run, x, y, z, 1 / 60, true); }
  assert.equal(rig.yaw, held, 'the hand wins at once');
});

test('the eye goes out over the bridge parapet but never into its lanterns', () => {
  const pivot = new THREE.Vector3(-3.6, 1.4, 45.4), eye = new THREE.Vector3(4.213, .943, 47.738);
  const direction = eye.clone().sub(pivot), length = direction.length();
  direction.normalize();
  const reach = vigilCamera.clip(pivot, direction, length);
  assert.ok(reach < length - .5, `the eye reaches ${reach.toFixed(2)} of ${length.toFixed(2)} m, into the lantern`);
  const over = new THREE.Vector3(6.5, 3.2, 46).sub(pivot), far = over.length();
  assert.equal(vigilCamera.clip(pivot, over.normalize(), far), far);
});

test('the hammer is taken as a small film on one clock: grip, burst, its name, its pillar, then a breath before the next blow', () => {
  const run = make('king');
  for (let i = 0; i < 3000 && (!run.story.arena || foe(run).state === 'wake'); i++) step(run);
  run.story.life = 0;
  const seen = {};
  for (let t = 0; t <= run.tuning.king.catch + 4 && (t < 2 || run.story.lossAt == null || run.tick - run.story.lossAt <= run.tuning.king.catch + 2); t++) {
    const events = step(run);
    for (const e of events) if (['catch', 'grip', 'burst', 'lost', 'unveil'].includes(e.type) || e.type === 'say') seen[e.type === 'say' ? e.line : e.type] ??= run.tick - (run.story.lossAt ?? run.tick);
    if (run.story.lossAt != null && run.tick - run.story.lossAt === HAMMER.out - 1) assert.equal(run.story.pillars[0], 1, 'the pillar lives until the eye turns to it');
    if (run.story.lossAt != null && run.tick - run.story.lossAt === HAMMER.squeeze + 1 && run.story.staged) {
      const king = foe(run);
      assert.ok(Math.abs(Math.hypot(run.hero.x - king.x, run.hero.z - king.z) - HAMMER.gap) < .05, 'at the cut both stand in the far staging');
    }
  }
  assert.equal(seen.lost, 0);
  assert.equal(seen.grip, HAMMER.caught);
  assert.equal(seen.burst, HAMMER.burst);
  assert.equal(seen.hammer, HAMMER.line);
  assert.ok(HAMMER.line - HAMMER.burst <= 18, 'he names it within .3 s of the burst');
  assert.equal(seen.unveil, HAMMER.out);
  assert.ok(run.story.staged);
  assert.ok(run.story.pillars[0] < 1);
  const king = foe(run);
  assert.notEqual(king.state, 'catch');
  assert.ok(king.think > run.tuning.king.spare - 10 && !king.next, 'both stand off a breath after the film');
  assert.ok(HAMMER.reach < HAMMER.caught && HAMMER.caught < HAMMER.squeeze && HAMMER.squeeze < HAMMER.burst && HAMMER.burst < HAMMER.out && HAMMER.back < run.tuning.king.catch);
});

test('a film can stage the Keeper some metres from the King from every spot of the court and the square', async () => {
  const { stage } = await import('../src/levels/vigil/takings.js');
  const clear = (x, z) => BRAZIERS.every(b => Math.hypot(x - b.x, z - b.z) > b.r + 1.2);
  let spots = 0;
  for (const [x0, z0, x1, z1, floor] of [[-COURT.half + 1.5, COURT.north + 1.5, COURT.half - 1.5, COURT.south - .8, COURT.y], [-SQUARE.r + 2, -SQUARE.r + 2, SQUARE.r - 2, SQUARE.r - 2, 0]]) {
    for (let x = x0; x <= x1; x += 2) for (let z = z0; z <= z1; z += 2) {
      if (ground.walk(x, z) > -1 || Math.abs(ground.height(x, z) - floor) > .1 || !clear(x, z)) continue;
      for (const a of [0, 1.6, 3.1, 4.7]) {
        const king = { x, z }, hero = { x: x + Math.sin(a) * 2, z: z + Math.cos(a) * 2 };
        const spot = stage(king, hero, HAMMER.gap, { walk: ground.walk, height: ground.height, clear });
        assert.ok(spot, `no place for the Keeper with the King at ${x}, ${z}`);
        assert.ok(Math.abs(Math.hypot(spot.x - x, spot.z - z) - HAMMER.gap) < 1e-9);
        assert.ok(ground.walk(spot.x, spot.z) <= -.8 && clear(spot.x, spot.z));
        spots++;
      }
    }
  }
  assert.ok(spots > 100, `${spots}`);
});

test('the guardian\'s travel table is what his clips give', async () => {
  const { bake, loadBody } = await import('../tools/guardian_gait.mjs');
  assert.deepEqual(bake(await loadBody()), GAIT, 'run node tools/guardian_gait.mjs after a change to the clips');
});

test('the back slab never swings more than .055 rad off the chest, through a walk and a knee crash', async () => {
  const view = makeColossus(await loadGuardian()), run = make('colossus'), enemy = foe(run);
  const cape = view.group.getObjectByName('mantle_back_spring');
  assert.ok(cape, 'the spring bone is there');
  let worst = 0;
  // A walk, then a knee crash: the chest moves fast and far.
  Object.assign(enemy, { state: 'move', x: 0, z: 0, px: 0, pz: 0, fx: 0, fz: 1, avoidUntil: Infinity, middle: null });
  Object.assign(run.hero, { x: 0, z: 13, px: 0, pz: 13 });
  for (let i = 0; i < 400; i++) {
    if (i === 250) Object.assign(enemy, { state: 'downed', stateTick: 0, stateTicks: 240 });
    if (i < 250) step(run); else enemy.stateTick++;
    view.group.position.set(enemy.x, 0, enemy.z);
    view.group.rotation.y = Math.atan2(enemy.fx, enemy.fz);
    view.update(enemy, 1 / 60, enemy.stateTick + 1, run);
    worst = Math.max(worst, 2 * Math.acos(Math.min(1, Math.abs(cape.quaternion.w))));
  }
  assert.ok(worst <= .055, `the slab swung ${worst.toFixed(3)} rad off the chest`);
});

test('a carrying blow keeps his pelvis on the rules\' body, however short the rules made it, even in a fresh picture', async () => {
  const { carried } = await import('../src/colossus.js');
  const run = make('colossus'), enemy = foe(run), total = 104, from = { x: 0, z: 0 }, to = { x: 0, z: 6 };
  for (const fresh of [false, true]) {
    let view = makeColossus(await loadGuardian());
    for (let t = 0; t <= total + 30; t += 4) {
      const state = t <= total ? 'tell' : 'strike', k = carried('charge', Math.min(t, total), total);
      Object.assign(enemy, { move: 'charge', state, stateTick: state === 'tell' ? t : t - total, stateTicks: state === 'tell' ? total : 30,
        from, to, x: 0, z: to.z * k, fx: 0, fz: 1, cast: 7 });
      if (fresh && t === total + 4) view = makeColossus(await loadGuardian());
      if (fresh && t < total + 4) continue;
      view.group.position.set(enemy.x, 0, enemy.z);
      view.update(enemy, 1 / 60, enemy.stateTick, run);
      const hips = view.bones.Hips.getWorldPosition(new THREE.Vector3());
      assert.ok(Math.abs(hips.z - enemy.z) < 1.5, `${fresh ? 'fresh ' : ''}tick ${t}: pelvis at ${hips.z.toFixed(2)}, body at ${enemy.z.toFixed(2)}`);
    }
  }
});

test('a cast plays one timeline: the frame never runs back from tell to strike to tired', async () => {
  const view = makeColossus(await loadGuardian()), run = make('colossus'), enemy = foe(run);
  Object.assign(run.story.guardian, { shed: true });
  for (const move of ['throw', 'stamp', 'fist']) {
    view.reset();
    let last = -1;
    const plan = [['tell', 140], ['strike', 6], ['tired', 50]];
    for (const [state, ticks] of plan) for (let t = 0; t < ticks; t += 2) {
      Object.assign(enemy, { move, state, stateTick: t, stateTicks: ticks, cast: 3, castPhase: { shed: true, armLost: false }, x: 0, z: 0, fx: 0, fz: 1 });
      view.update(enemy, 1 / 60, t, run);
      const frame = view.action()?.frame ?? -1;
      assert.ok(frame >= last - 1e-9, `${move} ${state} ${t}: frame ${frame} after ${last}`);
      last = frame;
    }
  }
});

// Down on one knee (downed) the eye stands back and up until the whole kneeling giant and the Keeper are in the picture.
// Over bots and seeds, at 16:9 and on a tall phone: his head (the Head bone and a crown over it) in the picture for at
// least 90 % of the downed time, the Keeper always, never covered by the giant and never a piece of the standing giant
// in the cover dither; his broken shin is the one lit wound and his eyes burn brighter.
// The guardian's right hand piece (mixamorigRightHand in public/guardian-body.glb).
const RIGHT_HAND = 12;
test('down on his knee the eye holds the whole kneeling giant and the Keeper, and the wound and the eyes speak', async () => {
  const source = await loadGuardian(), RAD = Math.PI / 180, DT = 1 / 60;
  const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
  const inside = (p, eye) => { const q = p.clone().project(eye); return Math.abs(q.x) < 1 && Math.abs(q.y) < 1 && q.z < 1; };
  const screens = [[1280, 720, 68], [390, 844, 84]], rows = screens.map(() => ({ n: 0, head: 0, keeper: 0, cover: 0, dither: 0, lens: 0 }));
  let wounds = 0, lit = 0;
  for (const bot of ['clumsy', 'masher', 'careful', 'skilled']) for (const seed of [3, 7, 11]) {
    const run = createRun({ level: 'vigil', step: 'colossus', seed }), memory = newMemory(seed), hero = run.hero;
    const rigs = screens.map(([w, h]) => {
      const rig = createCamera();
      vigilCamera.frame(run); rig.place(vigilCamera, ground.height); rig.resize(w, h); rig.body(2.2); rig.reset(hero);
      return rig;
    });
    const views = screens.map(() => makeColossus(source));
    let seen = false, eyesUp = 0;
    const hand = screens.map(() => 0);
    for (let i = 0; i < 9000 && run.stepName === 'colossus'; i++) {
      step(run, BOTS[bot](run, memory));
      const e = run.enemies.find(e => e.type === 'colossus');
      if (!e || seen && !['downed', 'rising'].includes(e.state)) break;
      for (let j = 0; j < screens.length; j++) {
        vigilShot(run, rigs[j], hero, DT, false);
        rigs[j].update(run, hero.x, hero.y, hero.z, DT, false);
      }
      const near = Math.hypot(e.x - hero.x, e.z - hero.z) < 12;
      if (e.state === 'move' && run.story.guardian.parts.shin_l.stage === 'broken' !== (run.story.guardian.parts.shin_r.stage === 'broken') && near) {
        // His eyes before he goes down, with one shin broken, for the comparison.
        const view = views[0];
        view.group.position.set(e.x, 0, e.z); view.group.rotation.y = Math.atan2(e.fx, e.fz);
        view.update(e, DT, e.stateTick, run, rigs[0].camera);
        eyesUp = view.uniforms.uEyeGlow.value;
      }
      if (e.state !== 'downed') continue;
      seen = true;
      const off = new Set(Object.entries(run.story.guardian.parts).filter(([, p]) => p.stage === 'broken').flatMap(([name]) => PARTS[name].pieces));
      for (let j = 0; j < screens.length; j++) {
        const eye = rigs[j].camera, view = views[j], row = rows[j];
        view.group.position.set(e.x, 0, e.z); view.group.rotation.y = Math.atan2(e.fx, e.fz);
        view.update(e, DT, e.stateTick, run, eye);
        const head = view.bones.Head.getWorldPosition(new THREE.Vector3());
        row.n++;
        row.head += inside(head, eye) && inside(head.clone().add(new THREE.Vector3(0, .7, 0)), eye);
        row.keeper += [.12, 1.1, 2.08].every(y => inside(new THREE.Vector3(hero.x, hero.y + y, hero.z), eye));
        const at = eye.position, hx = hero.x - at.x, hz = hero.z - at.z, gx = e.x - at.x, gz = e.z - at.z;
        row.cover += Math.hypot(gx, gz) < Math.hypot(hx, hz) && Math.abs(wrap(Math.atan2(gx, gz) - Math.atan2(hx, hz))) < 14 * RAD;
        // Broken pieces lie as rubble (chunks in the game); a dithered piece of the giant himself is what must not happen.
        // One narrow known case is counted apart (the driver, 25 Dec): a Keeper standing right where the right hand
        // comes down sees it cut away while it sweeps past him in the first 100 ticks of the kneel (careful seed 3: 56
        // ticks, the Keeper reads clearly in the stills; a cover rule aware of the hands chased it and did not help). At
        // most 60 such ticks in a run; every other tick stays under the 1 % below. The whole-body statue must remove
        // this case (OpenSpec last-keeper, task 8.7), and then this exception goes.
        const cut = [...view.uniforms.uHiddenPieces.value].flatMap((v, id) => v && !off.has(id) ? [id] : []);
        if (cut.length === 1 && cut[0] === RIGHT_HAND && e.stateTick < 100) hand[j]++;
        else row.dither += cut.length > 0;
        row.lens = Math.max(row.lens, eye.fov);
        if (j === 0 && e.stateTick === 120) {
          if (view.whole) {
            // The whole statue: no raw column; the broken shin itself lights, and the wound's light burns in its middle.
            const shin = PARTS[run.story.guardian.limpLeg === 'l' ? 'shin_l' : 'shin_r'].pieces[0];
            const halos = view.world.getObjectByName('Guardian eye halos'), at = halos.geometry.attributes.position;
            const { bone, box } = view.pieceBounds.get(shin), middle = bone.localToWorld(box.getCenter(new THREE.Vector3()));
            const k = run.story.guardian.limpLeg === 'l' ? 4 : 5;
            assert.ok(view.world.getObjectByName(`Guardian break ${k} slab 0`).visible, `${bot} ${seed}: the shin's stone has come off`);
            assert.ok(halos.visible && halos.material.uniforms.uWoundHalo.value.y > 1, `${bot} ${seed}: the wound's light`);
            assert.ok(new THREE.Vector3().fromBufferAttribute(at, 8).distanceTo(middle) < .6, `${bot} ${seed}: the wound's light on the shin`);
            if (run.story.guardian.parts.head.stage !== 'broken') assert.ok(eyesUp > 0 && view.uniforms.uEyeGlow.value >= eyesUp * 1.8);
            wounds++; lit++;
            continue;
          }
          const stone = view.world.getObjectByName('Guardian exposed stone'), wound = stone.geometry.attributes.aWound.array;
          const burning = [...wound.slice(0, stone.count)].filter(v => v > .99), other = [...wound.slice(0, stone.count)].filter(v => v > 0 && v <= .99);
          assert.equal(burning.length, 1, `${bot} ${seed}: one burning column, the broken shin`);
          assert.equal(other.length, 0);
          wounds++;
          // A broken head has no eyes to burn (keeper-weapons: the hammer's new blows can break it before he kneels).
          if (run.story.guardian.parts.head.stage !== 'broken') assert.ok(eyesUp > 0 && view.uniforms.uEyeGlow.value >= eyesUp * 1.8, `${bot} ${seed}: eyes ${view.uniforms.uEyeGlow.value} against ${eyesUp}`);
          // The wound's own light (the third quad of the halos, the same draw) burns in the middle of the broken shin.
          const halos = view.world.getObjectByName('Guardian eye halos'), at = halos.geometry.attributes.position;
          const shin = PARTS[run.story.guardian.limpLeg === 'l' ? 'shin_l' : 'shin_r'].pieces[0], m = new THREE.Matrix4();
          const columns = [...Array(stone.count).keys()].map(k => { stone.getMatrixAt(k, m); return new THREE.Vector3().setFromMatrixPosition(m); });
          const hot = columns[[...wound.slice(0, stone.count)].findIndex(v => v > .99)];
          assert.ok(halos.visible && halos.material.uniforms.uWoundHalo.value.y > 1, `${bot} ${seed}: the wound's light`);
          assert.ok(new THREE.Vector3().fromBufferAttribute(at, 8).distanceTo(hot) < .6, `${bot} ${seed}: the wound's light on the burning column (piece ${shin})`);
          lit++;
        }
      }
    }
    assert.ok(seen, `${bot} ${seed} went down`);
    hand.forEach((n, j) => assert.ok(n <= 60, `${bot} ${seed} ${screens[j].slice(0, 2).join('x')}: the right hand cut away ${n} ticks as it comes down`));
  }
  for (let j = 0; j < screens.length; j++) {
    const row = rows[j], label = screens[j].slice(0, 2).join('x');
    console.log(`downed eye ${label}: head ${(100 * row.head / row.n).toFixed(1)} %, Keeper ${(100 * row.keeper / row.n).toFixed(1)} %, cover ${row.cover}, dither ${row.dither}, lens ${row.lens.toFixed(1)}° over ${row.n} ticks`);
    assert.ok(row.head / row.n >= .9, label + ' head in the picture');
    assert.equal(row.keeper, row.n, label + ' Keeper in the picture');
    assert.equal(row.cover, 0, label + ' cover');
    // A piece between eye and Keeper is cut away only in a soft window round the Keeper (b7), so a passing tick or
    // two is no half-dissolved giant; a kneel that sits in the dither is (more than 1 % of the downed time).
    assert.ok(row.dither <= row.n * .01, `${label} dither ${row.dither} of ${row.n} ticks`);
    assert.ok(row.lens <= screens[j][2] + .01, label + ' lens');
  }
  // Every run that kept him on his knee two seconds showed the wound and the lit eyes; a Keeper who fells him on the
  // knee (the hammer in hand, keeper-weapons) ends a kneel sooner, so not every run gets there.
  assert.ok(wounds >= 9, `${wounds} of 12 runs kept him down two seconds`);
  assert.equal(lit, wounds);
  // Rising, the light settles: nothing burns once he is up.
  assert.equal(downedLight({ state: 'move', stateTick: 0 }), 0);
  assert.equal(downedLight({ state: 'rising', stateTick: 60 }), 0);
});

test('the downed eye eases back and up without a jump in its speed, half the way with reduced motion, and the hand wins', () => {
  for (const [w, h] of [[1280, 720], [390, 844]]) {
    const travel = [];
    for (const calm of [false, true]) {
      const run = make('colossus'), hero = run.hero, e = foe(run);
      Object.assign(hero, { x: 0, y: 0, z: 0, px: 0, pz: 0, fx: 0, fz: -1 });
      Object.assign(e, { x: 0, z: -4, px: 0, pz: -4, fx: 0, fz: 1, state: 'move', stateTick: 0 });
      const rig = createCamera();
      vigilCamera.frame(run, calm); rig.place(vigilCamera, ground.height); rig.resize(w, h); rig.body(2.2); rig.reset(hero);
      const tick = () => { run.tick++; e.stateTick++; rig.update(run, hero.x, hero.y, hero.z, 1 / 60, calm); return rig.camera.position.clone(); };
      for (let i = 0; i < 240; i++) tick();
      const start = rig.camera.position.clone();
      let last = start, speed = null, pull = null, worst = 0, jerk = 0, far = 0;
      for (let i = 0; i < 520; i++) {
        if (i === 0) Object.assign(e, { state: 'downed', stateTick: 0 });
        if (i === 240) Object.assign(e, { state: 'rising', stateTick: 0 });
        if (i === 300) Object.assign(e, { state: 'move', stateTick: 0 });
        const p = tick(), v = p.clone().sub(last).multiplyScalar(60);
        const change = speed ? v.clone().sub(speed) : null;
        if (change) worst = Math.max(worst, change.length());
        if (change && pull) jerk = Math.max(jerk, change.clone().sub(pull).length());
        speed = v; pull = change; last = p;
        far = Math.max(far, p.distanceTo(start));
        if (i === 200) {
          // Held: the whole of him and the Keeper in the picture, the eye well back and up.
          assert.ok(Math.hypot(p.x - hero.x, p.z - hero.z) > (calm ? 9.5 : 12) && p.y > (calm ? 3.6 : 4.1), `${w}x${h} ${calm}: eye at ${p.toArray()}`);
          for (const point of [[0, 7.3, -4], [2.9, 1, -2.7], [-2.9, 1, -2.7], [0, .1, 0], [0, 2.1, 0]])
            assert.ok(Math.abs(new THREE.Vector3(...point).project(rig.camera).x) < 1 && Math.abs(new THREE.Vector3(...point).project(rig.camera).y) < 1, `${w}x${h} ${calm}: ${point}`);
        }
      }
      // The eye glides from rest to rest: its speed changes by at most .8 m/s in a tick (48 m/s²), and that change itself
      // by at most .16 m/s from one tick to the next (it starts and ends at nothing): no jump in its speed nor in its pull.
      assert.ok(worst <= .8, `${w}x${h} ${calm}: the eye's speed jumps by ${worst.toFixed(3)} m/s in a tick`);
      assert.ok(jerk <= .16, `${w}x${h} ${calm}: the eye's pull jumps by ${jerk.toFixed(3)} m/s a tick`);
      console.log(`downed eye ${w}x${h}${calm ? ' calm' : ''}: travel ${far.toFixed(2)} m, speed change ≤ ${worst.toFixed(3)} m/s a tick, its change ≤ ${jerk.toFixed(3)}`);
      assert.ok(last.distanceTo(start) < .05, `${w}x${h} ${calm}: back in the close band`);
      travel.push(far);
      // The hand wins at once, also while he is down.
      Object.assign(e, { state: 'downed', stateTick: 0 });
      for (let i = 0; i < 60; i++) tick();
      const before = rig.yaw;
      rig.turn(.6, 0);
      tick();
      assert.ok(Math.abs(Math.atan2(Math.sin(rig.yaw - before + .6), Math.cos(rig.yaw - before + .6))) < 1e-6, 'the hand turns the eye at once');
    }
    assert.ok(travel[1] < travel[0] * .65, `${w}x${h}: reduced motion travels ${travel[1].toFixed(2)} m against ${travel[0].toFixed(2)} m`);
  }
});

test('out of a short stuck smash he straightens over half a second, never in a snap', async () => {
  const view = makeColossus(await loadGuardian()), run = make('colossus'), enemy = foe(run);
  const head = () => view.bones.Head.getWorldPosition(new THREE.Vector3()).y;
  const plan = [['tell', 75], ['strike', 2], ['stuck', 55], ['move', 40]];
  let last = null, worst = 0;
  for (const [state, ticks] of plan) for (let t = 0; t < ticks; t++) {
    Object.assign(enemy, { move: 'smash', state, stateTick: t, stateTicks: ticks, cast: 9, castPhase: { shed: false, armLost: false },
      from: { x: 0, z: 0 }, to: { x: 0, z: .2 }, x: 0, z: .2, fx: 0, fz: 1, avoidUntil: Infinity });
    if (state === 'move') delete enemy.gait;
    view.update(enemy, 1 / 60, t, run);
    const y = head();
    // From the last heave of the stuck time into his stance: the blow itself may be fast.
    if (last !== null && (state === 'move' || state === 'stuck' && t >= 45)) worst = Math.max(worst, Math.abs(y - last));
    last = y;
  }
  assert.ok(worst < .35, `the head moved ${worst.toFixed(2)} m in one tick`);
});
