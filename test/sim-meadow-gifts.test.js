import assert from 'node:assert/strict';
import test from 'node:test';
import { CARDS, OLD_GIFTS, deal, seeded } from '../src/cards.js';
import { addEnemy, damage, distance } from '../src/enemies.js';
import { LOADOUTS, FIGHTS } from '../src/lab/fights.js';
import { createRecorder, replay } from '../src/lab/record.js';
import { LEVELS } from '../src/levels/index.js';
import { PLACES, pathDistance, walk } from '../src/levels/meadow/land.js';
import { dropHeart, offer } from '../src/script.js';
import { checkpoint, choose, createRun, dashCooldown, readCheckpoint, step } from '../src/sim.js';

const meadow = LEVELS.meadow;
const bush = PLACES.bushes[0];
const advance = (run, ticks, input = {}) => Array.from({ length: ticks }, () => step(run, input)).flat();

function place(run, x, z, fx = 1, fz = 0) {
  const y = LEVELS[run.level].height(x, z);
  Object.assign(run.hero, { x, z, y, px: x, pz: z, py: y, fx, fz, safe: { x, z } });
}
function arena(options = {}) {
  const run = createRun(options);
  run.enemies = [];
  place(run, 0, 24);
  return run;
}
function cut(run, target = bush, reverse = false) {
  place(run, target.x - 1.6, target.z, reverse ? -1 : 1);
  return step(run, { strike: true }).concat(advance(run, 20));
}
function pickup(run, point = run.hero) {
  dropHeart(run, 'bush:fixture', point, []);
}
function gift(run, chest, card) {
  offer(run, [], chest);
  run.offer = [card];
  return choose(run, 0);
}
function blow(run, times = [1]) {
  const { hero } = run;
  const e = addEnemy(run, 'blob', { x: hero.x - 1.1, z: hero.z }, 'recover', []);
  e.stateTicks = 1000;
  const cast = run.nextId++;
  Object.assign(e, { impact: run.tick + times[0], cast, castHit: false });
  for (const delay of times) run.marks.push({ kind: 'circle', x: hero.x, z: hero.z, r: 2,
    id: run.nextId++, cast, enemyId: e.id, total: delay, due: run.tick + delay, t: 0 });
  return e;
}

test('bushes stay off the path and outside blob roam circles', () => {
  const run = createRun();
  assert.ok(PLACES.bushes.length >= 15 && PLACES.bushes.length <= 25);
  assert.equal(new Set(PLACES.bushes.map(b => b.id)).size, PLACES.bushes.length);
  for (const b of PLACES.bushes) {
    // Ids 1-99 stand by the road, 100-199 belong to the secrets.
    assert.ok(b.id >= 1 && b.id <= 199);
    assert.ok(pathDistance(b.x, b.z) >= 2);
    assert.ok(walk(b.x, b.z) < -b.r);
    for (const blob of PLACES.blobs) assert.ok(distance(b, blob) > run.tuning.enemy.leash + b.r + run.tuning.blob.radius);
  }
});

test('a sword cuts a bush once and removes its solid immediately', () => {
  const run = arena(), initial = run.solids;
  step(run);
  assert.equal(run.solids, initial);
  place(run, bush.x - 1.6, bush.z);
  step(run, { strike: true });
  const events = advance(run, run.tuning.sword.times[0][0]);
  assert.deepEqual(events.filter(e => e.type === 'bushCut'), [{ type: 'bushCut', id: bush.id, x: bush.x, z: bush.z }]);
  assert.ok(run.story.cut.includes(bush.id));
  assert.ok(!run.solids.some(b => b.id === bush.id));
  const changed = run.solids;
  assert.ok(!advance(run, 10).some(e => e.type === 'bushCut'));
  assert.equal(run.solids, changed);
  assert.equal(distance(meadow.settle({ x: bush.x, z: bush.z }, run.tuning.hero.radius, run.gates, run.solids), bush), 0);
});

test('a bush outside the sword sector or behind a wall stays intact', () => {
  const run = arena();
  assert.ok(!cut(run, bush, true).some(e => e.type === 'bushCut'));
  assert.ok(run.solids.some(b => b.id === bush.id));
  // Use the level contact with a fixture behind the closed front wall.
  const blocked = { id: 99, x: 4, z: .1, r: .5 };
  PLACES.bushes.push(blocked);
  try {
    meadow.contact(run, { kind: 'sector', x: 4, z: 3, fx: 0, fz: -1, r: 4, half: 1 }, []);
    assert.ok(!run.story.cut.includes(blocked.id));
  } finally { PLACES.bushes.pop(); }
});

test('bushes grow back on retry or checkpoint load', () => {
  const run = arena();
  cut(run);
  assert.deepEqual(createRun({ checkpoint: checkpoint(run) }).story.cut, []);
  run.status = 'down';
  run.hero.state = 'down';
  advance(run, run.tuning.stage.retry);
  assert.deepEqual(run.story.cut, []);
  assert.ok(run.solids.some(b => b.id === bush.id));
});

test('a cut bush stays cut when the story changes step', () => {
  const run = arena();
  cut(run);
  place(run, 0, 28);
  step(run);
  assert.equal(run.stepName, 'puzzle');
  assert.ok(run.story.cut.includes(bush.id));
});

test('a full hero gets no heart from a bush', () => {
  for (let seed = 0; seed < 40; seed++) assert.ok(!cut(arena({ seed })).some(e => e.type === 'heartDrop'));
});

test('the same seed yields the same bush hearts and Green Luck raises the chance', () => {
  const rolls = loadout => Array.from({ length: 300 }, (_, seed) => {
    const run = arena({ seed, loadout });
    run.hero.hearts = 2;
    return cut(run).some(e => e.type === 'heartDrop');
  });
  const normal = rolls([]), lucky = rolls(['luck']);
  assert.deepEqual(normal, rolls([]));
  assert.ok(normal.filter(Boolean).length >= 75 && normal.filter(Boolean).length <= 126);
  assert.ok(lucky.filter(Boolean).length >= 168 && lucky.filter(Boolean).length <= 234);
  assert.ok(normal.every((drop, i) => !drop || lucky[i]));
});

test('a heart heals one and emits heartTake before heal; a full hero leaves it', () => {
  const run = arena();
  pickup(run);
  assert.ok(!step(run).some(e => e.type === 'heartTake'));
  assert.equal(run.pickups.length, 1);
  run.hero.hearts = 3;
  const events = step(run);
  assert.deepEqual(events.slice(-2), [{ type: 'heartTake', x: 0, z: 24 }, { type: 'heal', amount: 1 }]);
  assert.equal(run.hero.hearts, 4);
  assert.equal(run.pickups.length, 0);
});

test('a heart expires after its lifetime', () => {
  const run = arena();
  pickup(run);
  advance(run, run.tuning.pickup.life - 1);
  assert.equal(run.pickups.length, 1);
  step(run);
  assert.equal(run.pickups.length, 0);
  pickup(run);
  run.pickups[0].until = run.tick + 1;
  run.status = 'down';
  run.hero.state = 'down';
  step(run);
  assert.equal(run.pickups.length, 0);
});

test('a pickup is cleared on retry', () => {
  const run = arena();
  pickup(run);
  run.status = 'down';
  run.hero.state = 'down';
  advance(run, run.tuning.stage.retry);
  assert.equal(run.pickups.length, 0);
});

test('lethal damage wins over pickup in the same tick', () => {
  const run = arena();
  run.hero.hearts = 1;
  pickup(run);
  blow(run);
  const events = step(run);
  assert.equal(run.status, 'down');
  assert.equal(run.hero.hearts, 0);
  assert.ok(!events.some(e => e.type === 'heartTake'));
});

test('jumping over a heart does not take it', () => {
  const run = arena();
  run.hero.hearts = 3;
  pickup(run, { x: 1.8, z: 24 });
  step(run, { x: 1, jump: true });
  assert.ok(!advance(run, 39, { x: 1 }).some(e => e.type === 'heartTake'));
  assert.equal(run.pickups.length, 1);
  assert.equal(run.hero.hearts, 3);
});

test('small chest opens the court after two secret gifts; secrets do not progress the story', () => {
  const run = createRun({ step: 'puzzle' }), before = { ...run.gates };
  const enemies = run.enemies;
  gift(run, 'thicket', 'edge');
  gift(run, 'stones', 'luck');
  assert.deepEqual(run.gates, before);
  assert.equal(run.enemies, enemies);
  assert.equal(run.stepName, 'puzzle');
  assert.deepEqual(run.story.found, ['thicket', 'stones']);
  run.story.solved = true;
  gift(run, 'small', 'heart');
  assert.equal(run.gates.court, 'open');
  assert.equal(run.offerFrom, null);
  assert.equal(run.story.chests.small, 'open');
});

test('named small and big chests with the old pool match the old deal across 1000 seeds', () => {
  function oldDeal(seed, owned) {
    const random = seeded(seed, owned.length ? 0xf4568ef2 : 0x5582c99c);
    const pool = OLD_GIFTS.filter(id => !owned.includes(id));
    return Array.from({ length: 3 }, () => pool.splice(Math.floor(random() * pool.length), 1)[0]);
  }
  for (let seed = 0; seed < 1000; seed++) {
    const first = oldDeal(seed, []);
    assert.deepEqual(deal(seed, [], 'small', OLD_GIFTS), first);
    for (const card of first) assert.deepEqual(deal(seed, [card], 'big', OLD_GIFTS), oldDeal(seed, [card]));
  }
});

function secretSave() {
  const run = createRun({ step: 'puzzle' });
  gift(run, 'thicket', 'ward');
  gift(run, 'tower', 'seeker');
  return checkpoint(run);
}

test('a checkpoint with secret chests round-trips, and the unopened small chest keeps the gate shut', () => {
  const saved = secretSave(), run = createRun({ checkpoint: JSON.parse(JSON.stringify(saved)) });
  assert.deepEqual(checkpoint(run), saved);
  assert.deepEqual(run.story.found, ['thicket', 'tower']);
  assert.equal(run.gates.court, 'shut');
  assert.equal(run.story.chests.small, 'shut');
  place(run, 0, -13);
  step(run);
  assert.equal(run.stepName, 'puzzle');
  run.status = 'down';
  run.hero.state = 'down';
  advance(run, run.tuning.stage.retry);
  assert.deepEqual(checkpoint(run), saved);
  const { found, ...old } = checkpoint(createRun());
  assert.deepEqual(readCheckpoint(old).found, []);
});

test('an unknown secret chest corrupts a save', () => {
  for (const name of ['bad', 'big', 'small']) assert.equal(readCheckpoint({ ...secretSave(), found: ['thicket', name] }), null);
  assert.equal(readCheckpoint({ ...secretSave(), found: null }), null);
});

test('a repeated secret chest corrupts a save', () => {
  assert.equal(readCheckpoint({ ...secretSave(), found: ['tower', 'tower'] }), null);
});

test('an extra gift corrupts a save', () => {
  assert.equal(readCheckpoint({ ...secretSave(), cards: ['ward', 'seeker', 'heart'] }), null);
});

test('the fifth chest offers three distinct unowned gifts across 200 seeds', () => {
  for (let seed = 0; seed < 200; seed++) {
    const run = createRun({ seed });
    for (const chest of ['thicket', 'stones', 'tower', 'small', 'big']) {
      offer(run, [], chest);
      assert.equal(new Set(run.offer).size, 3);
      assert.ok(run.offer.every(id => CARDS.some(c => c.id === id) && !run.cards.includes(id)));
      assert.deepEqual(run.offer, deal(seed, run.cards, chest));
      choose(run, 0);
    }
  }
  // The six old gifts run low by the fifth chest: it offers the two that are left, never an empty slot.
  const old = createRun({ seed: 3, gifts: OLD_GIFTS });
  for (const chest of ['thicket', 'stones', 'tower', 'small']) { offer(old, [], chest); choose(old, 0); }
  offer(old, [], 'big');
  assert.equal(old.offer.length, 2);
  assert.ok(old.offer.every(id => OLD_GIFTS.includes(id) && !old.cards.includes(id)));
});

test('Ward Stone takes a blow, preserves immunity and is ready after 12 seconds', () => {
  const run = arena({ loadout: ['ward'] });
  blow(run);
  const events = step(run);
  assert.ok(events.some(e => e.type === 'ward'));
  assert.equal(run.hero.hearts, 5);
  assert.equal(run.hero.immune, run.tuning.hero.immune);
  assert.equal(run.stats.hitsTaken, 0);
  assert.equal(run.hero.ward, run.tick + 720);
  run.enemies = [];
  advance(run, 719);
  blow(run);
  assert.ok(step(run).some(e => e.type === 'ward'));
});

test('a second blow after 5 seconds costs a heart', () => {
  const run = arena({ loadout: ['ward'] });
  blow(run);
  step(run);
  run.enemies = [];
  advance(run, 299);
  blow(run);
  assert.ok(step(run).some(e => e.type === 'hurt'));
  assert.equal(run.hero.hearts, 4);
});

test('Ward Stone consumes the cast even after immunity expires', () => {
  const run = arena({ loadout: ['ward'] });
  const foe = blow(run, [1, 61]);
  assert.ok(step(run).some(e => e.type === 'ward'));
  assert.equal(foe.castHit, true);
  assert.ok(!advance(run, 60).some(e => e.type === 'hurt'));
  assert.equal(run.hero.hearts, 5);
});

test('falling costs a heart even with Ward Stone; the temple duel ignores it', () => {
  const run = arena({ loadout: ['ward'] });
  Object.assign(run.hero, { state: 'fallen', stateTick: run.tuning.fall.ticks, air: 20, y: 0 });
  assert.ok(step(run).some(e => e.type === 'back'));
  assert.equal(run.hero.hearts, 4);
  assert.equal(run.hero.ward, 0);
  const temple = FIGHTS.shadow.setup({ seed: 1, loadout: ['ward'] });
  const events = advance(temple, 600);
  assert.ok(events.some(e => e.type === 'hurt'));
  assert.ok(!events.some(e => e.type === 'ward'));
});

test('Fleet Foot permits two dashes 0.5 seconds apart; normal dash waits 0.9', () => {
  for (const loadout of [[], ['fleet']]) {
    const run = arena({ loadout });
    place(run, 0, 24, 0, 1);
    assert.ok(step(run, { dash: true }).some(e => e.type === 'dash'));
    advance(run, 29);
    const events = step(run, { dash: true }).concat(advance(run, 24));
    assert.equal(dashCooldown(run), loadout.length ? 30 : 54);
    assert.equal(events.find(e => e.type === 'dash') !== undefined, true);
    assert.equal(run.hero.dashCooldown, loadout.length ? 6 : 54);
  }
});

function kills(loadout, wounded) {
  return Array.from({ length: 300 }, (_, seed) => {
    const run = arena({ seed, loadout });
    if (wounded) run.hero.hearts = 2;
    const e = addEnemy(run, 'blob', { x: 2, z: 24 }, 'move', []);
    const id = run.nextId, events = [];
    damage(run, e, e.hp, events);
    assert.equal(e.state, 'dead');
    assert.equal(run.nextId, id);
    return events.some(event => event.type === 'heartDrop');
  });
}

test('without Green Luck foes never drop hearts', () => {
  assert.ok(!kills([], true).some(Boolean));
});

test('with Green Luck roughly every third foe drops a heart', () => {
  const drops = kills(['luck'], true);
  assert.deepEqual(drops, kills(['luck'], true));
  assert.ok(drops.filter(Boolean).length >= 75 && drops.filter(Boolean).length <= 126);
});

test('Green Luck gives no hearts for foes killed by a full hero', () => {
  assert.ok(!kills(['luck'], false).some(Boolean));
});

test('lab recordings round-trip new rules state and reject version 2', () => {
  const run = arena({ loadout: ['ward', 'luck'] });
  run.story.found.push('thicket');
  run.hero.ward = 20;
  run.hero.hearts--;
  pickup(run);
  const recorder = createRecorder(run);
  recorder.order(run, {}, step(run));
  const saved = JSON.parse(JSON.stringify(recorder.take()));
  const result = replay(saved);
  assert.ok(result.same);
  assert.deepEqual(result.run, run);
  assert.throws(() => replay({ ...saved, v: 2 }), /Unsupported recording version/);
  for (const [count, cards] of Object.entries(LOADOUTS)) {
    const fight = FIGHTS['story-warden'].setup({ seed: 1, loadout: cards });
    assert.equal(fight.cards.length, Number(count));
    assert.equal(fight.hero.maxHearts, fight.tuning.hero.hearts + (cards.includes('heart') ? fight.tuning.cards.heart : 0));
  }
});

test('Ward Stone on roll tick 22 keeps hearts and ends the roll', () => {
  const run = arena({ loadout: ['ward'] });
  step(run, { dash: true });
  advance(run, 20);
  blow(run);
  const events = step(run);
  assert.equal(run.hero.hearts, run.hero.maxHearts);
  assert.equal(run.hero.state, 'move');
  assert.equal(events.find(e => e.type === 'ward').ended, true);
});
