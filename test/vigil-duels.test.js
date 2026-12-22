import assert from 'node:assert/strict';
import test from 'node:test';
import { readFile } from 'node:fs/promises';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { POWERS, record } from '../src/arsenal.js';
import { damage, enemyImpacts, hittable, position } from '../src/enemies.js';
import { warning } from '../src/colossus.js';
import { LEVELS } from '../src/levels/index.js';
import { createRun, step } from '../src/sim.js';
import { playFight } from '../src/lab/fights.js';
import { makeShadow } from '../src/view/shadow.js';

const make = name => createRun({ level: 'vigil', step: name, seed: 7 });
const update = (run, events = []) => { LEVELS.vigil.update(run, events); return events; };
const foe = run => run.enemies[0];
const lost = events => events.filter(e => e.type === 'lost').map(e => e.name);
const hurt = () => ({ type: 'hurt', by: 'shadow' });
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

test('the four powers go in order and their pillars fade', () => {
  const run = quietKing();
  for (let i = 0; i < POWERS.length; i++) {
    assert.deepEqual(lost(update(run, [hurt()])), [POWERS[i]]);
    assert.equal(run.story.powers[POWERS[i]], false);
    assert.equal(run.story.pillars[i], 1);
    for (let t = 0; t < run.tuning.king.fade; t++) {
      advance(run, 1);
      update(run);
    }
    assert.ok(run.story.pillars[i] < 1e-8);
    advance(run, run.tuning.king.gap - run.tuning.king.fade);
  }
  assert.ok(Object.values(run.story.powers).every(p => !p));
  assert.equal(foe(run).next, null, 'the fourth loss does not set the last blow');
  update(run, [hurt()]);
  assert.equal(foe(run).next, 'last');
});

test('two hits within the four second gap take one power', () => {
  const run = quietKing();
  assert.deepEqual(lost(update(run, [hurt()])), ['hammer']);
  advance(run, 239);
  assert.deepEqual(lost(update(run, [hurt()])), []);
  advance(run, 1);
  assert.deepEqual(lost(update(run, [hurt()])), ['spear']);
});

test('every threshold holds health until its power goes, even inside the gap', () => {
  const run = quietKing(), enemy = foe(run);
  for (const [index, threshold] of run.tuning.king.thresholds.entries()) {
    if (index === 2) {
      damage(run, enemy, enemy.maxHp, []);
      assert.equal(enemy.hp, enemy.maxHp / 2);
      update(run);
      assert.equal(enemy.phase, 2);
    }
    damage(run, enemy, enemy.maxHp, []);
    assert.equal(enemy.hp, enemy.maxHp * threshold);
    if (index) {
      assert.deepEqual(lost(update(run)), []);
      advance(run, 240 - (run.tick - run.story.lossAt));
    }
    assert.deepEqual(lost(update(run)), [POWERS[index]]);
    if (index === 0) {
      for (let t = 0; t < run.tuning.king.catch; t++) step(run);
      assert.notEqual(enemy.state, 'catch');
    }
    damage(run, enemy, 1, []);
    assert.ok(enemy.hp < enemy.maxHp * threshold || index === 1 && enemy.hp === enemy.maxHp / 2);
  }
  damage(run, enemy, enemy.maxHp, []);
  assert.equal(enemy.hp, 1);
});

test('the loss deadline starts at the wake and restarts after the last loss', () => {
  const run = quietKing();
  advance(run, 1499);
  assert.deepEqual(lost(update(run)), []);
  advance(run, 1);
  assert.deepEqual(lost(update(run)), ['hammer']);
  advance(run, 1499);
  assert.deepEqual(lost(update(run)), []);
  advance(run, 1);
  assert.deepEqual(lost(update(run)), ['spear']);
});

test('110 seconds queues the last blow even without a King hit', () => {
  const run = quietKing();
  for (let i = 0; i < 4; i++) {
    advance(run, 1500);
    update(run);
  }
  advance(run, 599);
  update(run);
  assert.equal(foe(run).next, null);
  advance(run, 1);
  update(run);
  assert.equal(foe(run).next, 'last');
});

test('a real sword hit and a King impact on the same tick take one power at the threshold', () => {
  const run = quietKing(), enemy = foe(run);
  enemy.hp = enemy.maxHp * .8 + 1;
  step(run, { strike: true });
  for (let i = 1; i < run.tuning.keeper.slash.times[0]; i++) step(run);
  Object.assign(enemy, { state: 'tell', move: 'breath', impact: run.tick + 1, stateTicks: 50, stateTick: 49 });
  run.marks = [{ ...position(run.hero), kind: 'circle', r: 3, fx: 0, fz: 1,
    enemyId: enemy.id, id: 2, cast: 2, total: 50, due: run.tick + 1, t: 49, harm: 'medium' }];
  const events = step(run);
  assert.ok(events.findIndex(e => e.type === 'hit') >= 0);
  assert.ok(events.findIndex(e => e.type === 'hurt') > events.findIndex(e => e.type === 'hit'));
  assert.deepEqual(lost(events), ['hammer']);
  assert.equal(enemy.hp, enemy.maxHp * .8);
  assert.equal(enemy.state, 'catch');
});

test('the hammer catch happens even during a sword wind-up', () => {
  const run = quietKing(), enemy = foe(run);
  step(run, { strike: true });
  assert.equal(run.hero.move.name, 'slash');
  const events = update(run, [hurt()]);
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
  const events = update(run, [hurt()]);
  assert.ok(events.some(e => e.type === 'catch'));
  assert.equal(enemy.state, 'catch');
  assert.ok(step(run).some(e => e.type === 'dropped' && e.move === 'smash'));
  assert.equal(run.hero.state, 'move');
  assert.equal(run.buffer.strike, false);
  for (let i = 0; i < 69; i++) step(run);
  assert.notEqual(enemy.state, 'catch');
});

test('the guardian low sweep hits below .35 m and misses above it', () => {
  for (const [height, expected] of [[.35, true], [.351, false]]) {
    const run = make('colossus'), enemy = foe(run);
    Object.assign(enemy, { state: 'tell', move: 'sweep', impact: 64 });
    Object.assign(run.hero, { x: enemy.x, z: enemy.z + 3, y: height });
    run.tick = 64;
    run.marks = warning(run, enemy).map(mark => ({ ...mark, enemyId: enemy.id, due: run.tick, cast: 2 }));
    let hit = false;
    enemyImpacts(run, () => { hit = true; return true; }, []);
    assert.equal(hit, expected);
  }
});

test('the guardian kneels instead of dying and finishes itself after four seconds', () => {
  const run = make('colossus'), enemy = foe(run);
  damage(run, enemy, enemy.maxHp, []);
  assert.equal(enemy.hp, 1);
  assert.ok(update(run).some(e => e.type === 'kneel'));
  assert.equal(enemy.state, 'kneel');
  for (let i = 0; i < 239; i++) assert.ok(!step(run).some(e => e.type === 'finish'));
  assert.ok(step(run).some(e => e.type === 'finish' && e.auto));
  assert.equal(enemy.state, 'finish');
  assert.equal(run.hero.state, 'held');
  assert.deepEqual(run.marks, []);
  assert.ok(enemy.stateTicks <= 180);
  const at = position(run.hero);
  for (let i = 0; i < enemy.stateTicks - 1; i++) {
    step(run, { strike: true, x: 1 });
    assert.deepEqual(position(run.hero), at);
  }
  assert.ok(step(run).some(e => e.type === 'felled'));
  assert.equal(run.stepName, 'king');
});

test('a landed blow on the guardian knees begins the same finish immediately', () => {
  const run = make('colossus'), enemy = foe(run);
  enemy.hp = 1;
  update(run);
  const finish = update(run, [hit(run)]).find(e => e.type === 'finish');
  assert.ok(finish && !finish.auto);
  assert.equal(enemy.stateTicks, 150);
});

test('starting on the guardian step wakes exactly one guardian', () => {
  const run = make('colossus');
  assert.equal(run.enemies.length, 1);
  assert.equal(foe(run).type, 'colossus');
  assert.equal(foe(run).state, 'wake');
  assert.equal(run.story.guardian.awake, true);
});

test('idle passes both duels and a won King has the same next step', () => {
  const idle = make('colossus');
  for (let i = 0; i < 200 * 60 && idle.stepName !== 'fall'; i++) step(idle);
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
  for (const [bot, seed] of [['chaser', 16], ['dasher', 3]]) {
    assert.deepEqual(playFight('vigil-king', bot, seed).faults, []);
  }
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
  const model = await new GLTFLoader().parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength), '');
  const king = makeShadow(model, () => 0), run = quietKing(), enemy = foe(run);
  const flames = king.world.children[0].geometry.getAttribute('aAt');
  for (let taken = 0; taken <= POWERS.length; taken++) {
    king.update(enemy, 1 / 60, 0, run);
    assert.equal([0, 1, 2, 3].filter(i => flames.getW(i) > 0).length, taken);
    if (taken < POWERS.length) run.story.powers[POWERS[taken]] = false;
  }
});
