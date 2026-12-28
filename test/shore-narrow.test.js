// Mother Tide's second part. Real clocks for the closing walls, walking, fuse, flight and retry.
import test from 'node:test';
import assert from 'node:assert/strict';
import { step } from '../src/sim.js';
import { clearRay } from '../src/enemies.js';
import { groundOf } from '../src/levels/ground.js';
import { strike } from '../src/blows.js';
import { hurtGuardian } from '../src/guardian.js';
import { apply, hit, indexOf, toysPhase, whole } from '../src/toys.js';
import { LEVELS } from '../src/levels/index.js';
import { FIGHTS } from '../src/lab/fights.js';
import { CENTER, GEAR, WRECKS, inset } from '../src/levels/isle/shore/narrow.js';

const start = () => FIGHTS['tide-1'].setup({ seed: 7 });
const mother = r => r.enemies.find(e => e.guard === 'tide');
const at = (r, x, z) => Object.assign(r.hero, { x, z, px: x, pz: z, hearts: 6 });
function until(r, done, input = {}, limit = 600) {
  for (let i = 0; i < limit && !done(); i++) step(r, input);
  assert.ok(done(), JSON.stringify([r.tick, r.hero.x, r.hero.y, r.hero.z, mother(r)?.state, mother(r)?.move]));
}
function enter(r) {
  const e = mother(r);
  e.state = 'open';
  e.tide.out = true;
  hurtGuardian(r, e, { way: 'blow', amount: e.maxHp }, []);
  assert.equal(e.state, 'shift');
}
function retry(r) {
  r.status = 'down';
  r.downTick = r.tuning.stage.retry - 1;
  until(r, () => r.status === 'play');
}
function narrow() {
  const r = start();
  enter(r);
  until(r, () => r.story.fight.reached);
  retry(r);
  return r;
}

test('Narrow Sea: both faces carry a stationary body inwards for 240 ticks, the decks rise dry', () => {
  const r = start(), f = r.story.fight;
  at(r, 34.5, CENTER.z);
  assert.ok(GEAR.every(t => !whole(r, t)));
  enter(r);
  const pearl = { x: 61, z: -449, y: -9, id: 8493 };
  r.pickups.push(pearl);
  const first = r.tick;
  until(r, () => r.tick === first + 120);
  assert.equal(inset(f), 4);
  assert.ok(r.hero.x >= 38 + r.tuning.hero.radius && pearl.x <= 58 - .3);
  until(r, () => mother(r).part === 1);
  assert.equal(r.tick - first, 240);
  assert.equal(28 - 2 * inset(f), 12);
  assert.equal(r.hero.x, 42 + r.tuning.hero.radius);
  assert.equal(r.hero.hearts, 6);
  assert.ok(pearl.x <= 54 - .3);
  assert.equal(r.hero.y, -9);
  assert.ok(GEAR.every(t => whole(r, t)));
});

test('Narrow Sea: walk both ramps up and down, deck clears the low wave, floor takes it', () => {
  for (const w of WRECKS) {
    const r = narrow(), h = r.hero;
    until(r, () => h.on === w.id + 1, { z: w.dir });
    until(r, () => h.on === w.id, { z: w.dir });
    assert.equal(h.y, -7);
    const hp = h.hearts;
    until(r, () => mother(r).move === 'wave' && mother(r).stateTick === 65);
    assert.equal(h.hearts, hp);
    until(r, () => h.on === w.id + 1, { z: -w.dir });
    until(r, () => h.y === -9 && !h.air, { z: -w.dir });
    assert.equal(r.story.fight.state, 'on');
  }
  const r = narrow(), hp = r.hero.hearts;
  until(r, () => mother(r).move === 'wave' && mother(r).stateTick === 65);
  assert.equal(r.hero.hearts, hp - 2);
});

function openCross() {
  const r = narrow();
  at(r, CENTER.x, CENTER.z + 2);
  until(r, () => mother(r).state === 'open' && mother(r).move === 'cross');
  return r;
}
const wall = (z, low, high) => ({ box: true, name: 'baffle', x: CENTER.x, hx: 6, z, hz: .05, low, high });

test('Narrow Sea: one sword arc through multiple exposed sections hits once, a wall stops it', () => {
  const r = openCross(), e = mother(r), hp = e.hp;
  assert.equal(e.stateTicks, 150);
  const arc = { shape: { kind: 'circle', x: CENTER.x, z: CENTER.z + 2, y: -9, low: -9, high: -7, r: 2.5 } };
  const swing = () => strike(r, r.hero, { name: 'cut', damage: 10, spec: {}, freeze: 0 }, arc, []);
  r.hero.touched = [];
  r.solids.push(wall(CENTER.z + 1, -10, -5));
  swing();
  assert.equal(e.hp, hp);
  r.solids.pop();
  swing();
  swing();
  assert.equal(e.hp, hp - 10);
  assert.deepEqual(r.hero.touched, [e.id]);
});

function fire(r, guns, obstruction) {
  const events = [];
  if (obstruction) r.solids.push(obstruction);
  for (const gun of guns) apply(r, gun, 'fire', { by: 'hero' }, events);
  for (let i = 0; i < 70; i++) {
    r.tick++;
    toysPhase(r, { events, blows: [] });
  }
  return events;
}

test('Narrow Sea: walk to the brazier, light the blade and fire with the next swing', () => {
  const r = narrow(), e = mother(r), hp = e.hp, events = [];
  const go = (ticks, order = {}) => {
    for (let i = 0; i < ticks; i++) events.push(...step(r, order));
  };
  go(93, { z: 1 });
  go(1);
  go(1, { z: 1, strike: true });
  go(65);
  assert.ok(r.hero.litUntil > r.tick);
  go(13, { x: -1 });
  until(r, () => e.move === 'cross' && e.stateTick === 43);
  go(1, { x: -1, strike: true });
  go(65);
  assert.deepEqual(events.map(ev => ev.type).filter(t => ['kindle', 'hiss', 'shot', 'kneel'].includes(t)),
    ['kindle', 'hiss', 'shot', 'kneel']);
  assert.equal(e.hp, hp - .12 * e.maxHp);
});

test('Narrow Sea: one heavy hit per ball, two together, armour at the next border', () => {
  for (const count of [1, 2]) {
    const r = openCross(), e = mother(r), hp = e.hp;
    const events = fire(r, GEAR.slice(0, count));
    assert.equal(events.filter(a => a.type === 'kneel').length, count);
    assert.equal(e.hp, hp - count * .12 * e.maxHp);
    assert.equal(e.stateTicks, 150);
  }
  const r = openCross(), e = mother(r);
  e.hp = e.maxHp / 3 + 12;
  fire(r, GEAR.slice(0, 2));
  assert.equal(e.hp, e.maxHp * (1 / 3));
  assert.equal(e.state, 'shift');
});

test('Narrow Sea: ball clears its own deck and a canopy, clips a low lip, cannot blast through a wall', () => {
  for (const [z, low, high, open] of [[-448, -5.8, -4, true], [-448, -9, -6.4, false], [-445.6, -9, -4, false]]) {
    const r = openCross(), e = mother(r), hp = e.hp;
    const events = fire(r, [GEAR[0]], wall(z, low, high));
    assert.equal(events.filter(a => a.type === 'shot').length, 1);
    assert.equal(e.hp, hp - (open ? .12 * e.maxHp : 0), 'obstacle top ' + high);
  }
});

test('Narrow Sea: a ground canopy cannot hide a wall with the same name from the ball span', () => {
  const r = narrow(), colliders = groundOf(r).colliders;
  const a = { x: 45, z: -451 }, b = { x: 45, z: -445 };
  const clear = () => clearRay(r, a, b, undefined, 0, { low: -6.5, high: -5.9 });
  const n = colliders.length;
  try {
    colliders.push(wall(-449, -5.8, -4));
    assert.ok(clear());
    colliders.push(wall(-447, -9, -6.4));
    assert.ok(!clear());
  } finally {
    colliders.length = n;
  }
});

test('Narrow Sea: retry restores four guns and one live brazier, leaving the shore forgets the fight', () => {
  const r = narrow(), isle = LEVELS.isle, brazier = GEAR.at(-1);
  const things = () => indexOf(isle).things.filter(t => t.fight === 'tide' && whole(r, t));
  for (let i = 0; i < 2; i++) {
    for (const g of GEAR) r.world.toys[g.id] = { broken: true, reload: 9999, ball: { x: 0, z: 0 } };
    retry(r);
    const e = mother(r);
    assert.equal(e.part, 1);
    assert.equal(e.hp, e.maxHp * (2 / 3));
    assert.equal(r.story.fight.closed, 1);
    assert.deepEqual(things().map(t => t.kind), ['cannon', 'cannon', 'cannon', 'cannon', 'brazier']);
    assert.ok(GEAR.every(t => !r.world.toys[t.id]));
    hit(r, { id: 'light' + i, by: 'hero', weapon: 'sword', shape: { ...brazier, kind: 'circle', r: 1 } }, []);
    assert.ok(r.hero.litUntil > r.tick);
  }
  isle.goTo(r, 'hearth', []);
  assert.equal(things().length, 0);
  isle.goTo(r, 'shore', []);
  assert.equal(r.story.fight?.reached ?? false, false);
  assert.ok(!mother(r));
});
