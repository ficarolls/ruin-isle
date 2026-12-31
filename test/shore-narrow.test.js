// Mother Tide's second part. Real clocks for the closing walls, walking, fuse, flight and retry.
import test from 'node:test';
import assert from 'node:assert/strict';
import { step } from '../src/sim.js';
import { body, clearRay } from '../src/enemies.js';
import { groundOf } from '../src/levels/ground.js';
import { ignite, strike } from '../src/blows.js';
import { hurtGuardian } from '../src/guardian.js';
import { apply, hit, indexOf, toysPhase, whole } from '../src/toys.js';
import { LEVELS } from '../src/levels/index.js';
import { FIGHTS } from '../src/lab/fights.js';
import { CENTER, GEAR, HALF, WRECKS, crossBody, inset } from '../src/levels/isle/shore/narrow.js';
import { FIELD } from '../src/levels/isle/shore/tide-guardian.js';
import { fightStep } from '../src/levels/isle/shore/fight.js';
import { createInspector } from '../src/lab/inspect.js';
import { makeEffects } from '../src/view/effects.js';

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

function onFloor(r, x, z, fx) {
  Object.assign(r.hero, { x, z, y: FIELD.y, px: x, pz: z, py: FIELD.y, top: FIELD.y,
    fx, fz: 0, vy: 0, vx: 0, vz: 0, air: 0, on: 0, ramp: 0, haste: 0, state: 'move', stateTick: 0 });
}

// Mirror the start before the first wave. Keep the real warning, travel and opening clocks.
function crossing(side) {
  const r = FIGHTS['tide-1'].setup({ seed: 7 }, 'meadow-forest:spear-flame-dawn'), e = mother(r);
  onFloor(r, CENTER.x, CENTER.z, 1);
  enter(r);
  until(r, () => e.part === 1);
  e.tide.side = side;
  e.x = e.px = CENTER.x + side * (HALF + FIELD.deep);
  onFloor(r, CENTER.x, CENTER.z + 2, -side);
  until(r, () => e.move === 'wave' && e.stateTick === 50);
  step(r, { jump: true });
  until(r, () => e.move === 'cross' && e.state === 'tell');
  return r;
}

test('Narrow Sea: the marked line hits at 70 before the head becomes solid at 71', () => {
  for (const side of [-1, 1]) {
    const base = crossing(side);
    for (const mode of ['axis', 'rim', 'jump', 'walk', 'roll', 'lunge']) {
      const r = structuredClone(base), e = mother(r), h = r.hero, start = r.tick;
      const foot = r.tuning.hero.radius, radius = e.radius + foot;
      const offset = mode === 'rim' ? HALF - foot : mode === 'lunge' ? -4 : 0;
      onFloor(r, CENTER.x - side * offset, CENTER.z, -side);
      const inspector = createInspector(r), cast = e.cast, hp = h.hearts;
      const m = r.marks.find(a => a.cast === cast);
      assert.deepEqual([m.fx, m.length, m.width, m.due - start], [-side, 12, 2.5, 70]);
      const strikes = [], hurts = [];
      for (let i = 1; i <= 71; i++) {
        const input = {};
        if (mode === 'jump' && i === 55) input.jump = true;
        if (mode === 'walk' && i >= 30 && i < 64) input.z = 1;
        if (mode === 'roll' && i === 58) Object.assign(input, { dash: true, x: -side });
        if (mode === 'lunge' && i === 2) input.weapon = 'spear';
        if (mode === 'lunge' && i >= 24) Object.assign(input, { x: -side, run: true, strike: i === 54 });
        const events = step(r, input);
        inspector.look(events);
        assert.equal(inspector.faults.length, 0, mode + ' +' + i);
        assert.equal(r.tick, start + i);
        assert.equal(r.status, 'play');
        for (const a of events) {
          if (a.cast === cast && a.type === 'strike') strikes.push(i);
          if (a.type === 'hurt') hurts.push([i, a.amount]);
        }
        assert.equal(!!e.airy, i >= 59 && i <= 70);
        assert.ok(Math.abs(h.x - CENTER.x) <= HALF - foot + 1e-8);
        if (i <= 70) {
          assert.equal(e.hitParts.length, 0);
          const k = Math.max(0, (i - 58) / 12);
          assert.ok(Math.abs(e.x - CENTER.x - side * (HALF - 11 * k)) < 1e-8);
        }
        if (mode === 'axis') assert.ok(Math.abs(h.x - CENTER.x + (i >= 70 ? side * .45 : 0)) < 1e-8);
        if (mode === 'lunge' && i === 70) {
          assert.equal(h.move?.motion, 'lunge');
          assert.ok(Number.isFinite(h.lungeSafe?.x));
        }
      }
      assert.deepEqual(strikes, [70]);
      const hit = ['axis', 'rim', 'jump'].includes(mode);
      assert.deepEqual(hurts, hit ? [[70, 2]] : []);
      assert.equal(hp - h.hearts, hit ? 2 : 0);
      assert.ok(body(e));
      assert.deepEqual([e.state, e.stateTick, e.stateTicks], ['open', 0, 150]);
      assert.deepEqual(e.hitParts, crossBody(e));
      if (mode === 'rim') {
        assert.equal(h.x, CENTER.x - side * (HALF - foot));
        assert.ok(Math.abs(Math.hypot(h.x - e.x, h.z - e.z) - radius) < 1e-8);
      }
    }
  }
});

test('Narrow Sea: crossing clears on interruption and a lethal hit restarts with a solid head', () => {
  const r = crossing(-1), e = mother(r), start = r.tick;
  onFloor(r, CENTER.x, CENTER.z, 1);
  r.hero.hearts = 2;
  const inspector = createInspector(r);
  const advance = () => {
    const events = step(r, {});
    inspector.look(events);
    assert.equal(inspector.faults.length, 0);
    return events;
  };
  for (let i = 1; i <= 70; i++) {
    advance();
    if (i !== 66) continue;
    assert.ok(e.airy);
    for (const state of ['move', 'shift', 'stun', 'awake', 'withdraw']) {
      const copy = structuredClone(r), foe = mother(copy);
      if (state === 'withdraw') Object.assign(copy.hero, { x: FIELD.west - 2, y: FIELD.y + 2, air: 0 });
      else foe.state = state;
      fightStep(copy, []);
      if (state === 'withdraw') assert.ok(!mother(copy) && !copy.marks.some(m => m.enemyId === foe.id));
      else assert.ok(!foe.airy);
    }
  }
  assert.equal(r.status, 'down');
  assert.equal(r.tick, start + 70);
  let retries = 0;
  for (let n = 0; n < r.tuning.stage.retry + 8 && r.status === 'down'; n++) {
    retries += advance().filter(a => a.type === 'retry').length;
  }
  assert.equal(retries, 1);
  assert.equal(r.tick, start + 70 + r.tuning.stage.retry);
  const fresh = mother(r);
  assert.ok(fresh.id !== e.id && fresh.part === 1 && !fresh.airy && !fresh.hitParts && !fresh.tide.snapSide);
  assert.equal(r.hero.hearts, r.hero.maxHearts);
  advance();
  assert.ok(body(fresh) && !r.marks.length);
});

test('Narrow Sea: a travelling head cannot burn and a wind blade can hit on the first open tick', () => {
  for (const side of [-1, 1]) {
    const r = crossing(side), e = mother(r), hp = e.hp;
    onFloor(r, CENTER.x + side * 2.5, CENTER.z + 3.5, -side);
    until(r, () => e.stateTick === 66);
    const fire = [];
    ignite(r, e, fire);
    assert.ok(!e.burn && !fire.length);
    r.projectiles.push({ id: r.nextId++, kind: 'wind', x: CENTER.x - side * 3.2, z: CENTER.z,
      fx: -side, fz: 0, y: FIELD.y, left: r.tuning.cards.windRange });
    until(r, () => e.stateTick === 70);
    assert.equal(e.hp, hp);
    assert.equal(step(r, {}).filter(a => a.type === 'windHit').length, 1);
    assert.ok(e.hp < hp);
  }
});

function afterCross(side) {
  const r = crossing(side), e = mother(r);
  until(r, () => e.state === 'open' && e.stateTick === 149);
  const wall = CENTER.x - side * HALF;
  onFloor(r, wall + side * 3.5, CENTER.z, -side);
  step(r, {});
  assert.equal(e.move, 'snap');
  return r;
}

test('Narrow Sea: snap comes from the landing bank but the next crossing keeps its start', () => {
  for (const side of [-1, 1]) {
    const r = afterCross(side), e = mother(r), start = r.tick;
    const m = r.marks.find(a => a.cast === e.cast), wall = CENTER.x - side * HALF;
    assert.deepEqual([m.kind, m.fx, m.x, m.z, m.r, m.due - start], ['sector', side, wall, CENTER.z, 5, 46]);
    assert.ok(Math.abs(m.half - 35 * Math.PI / 180) < 1e-8);
    for (const counter of [false, true]) {
      const copy = structuredClone(r), foe = mother(copy), hp = copy.hero.hearts;
      const events = [];
      for (let i = 1; i <= 46; i++) {
        events.push(...step(copy, { strike: counter && i === 41 }));
        assert.equal(foe.tide.side, side);
        assert.ok((foe.x - CENTER.x) * side < 0);
        if (i === 30) assert.equal(foe.x, wall + side * 1.4);
      }
      assert.equal(events.filter(a => a.type === 'counter').length, Number(counter));
      assert.equal(hp - copy.hero.hearts, counter ? 0 : 1);
      if (counter) assert.equal(foe.state, 'open');
      until(copy, () => foe.move === 'cross');
      const line = copy.marks.find(a => a.cast === foe.cast);
      assert.deepEqual([line.x, line.fx], [CENTER.x + side * HALF, -side]);
      assert.ok(!foe.airy && !foe.tide.snapSide && Array.isArray(foe.hitParts));
      assert.equal(foe.hitParts.length, 0);
    }
  }
});

test('Narrow Sea: early and ordinary white stars meet the lip, never a cancelled snap', () => {
  const effects = makeEffects();
  effects.place({ ground: () => FIELD.y });
  for (const side of [-1, 1]) {
    const base = afterCross(side);
    for (const help of [false, true]) {
      const r = structuredClone(base), e = mother(r), cast = e.cast;
      r.help = help;
      until(r, () => e.stateTick === (help ? 27 : 33));
      const cancel = structuredClone(r), other = mother(cancel);
      const flash = step(r, {}).filter(a => a.type === 'glint' && a.cast === cast);
      assert.equal(flash.length, 1);
      assert.equal(e.tide.out, !help);
      effects.bits.reset();
      effects.event(flash[0], r);
      const stars = effects.bits.all.filter(p => p.kind === 3);
      assert.equal(stars.length, 2);
      for (const p of stars) {
        assert.ok(Math.abs(p.x - (CENTER.x - side * (HALF - 1.4 - 2.23))) < 1e-8);
        assert.equal(p.y, FIELD.y + 1.52);
        assert.equal(p.z, CENTER.z);
      }
      // Only an exposed head can receive the heavy hit that crosses the phase boundary.
      if (help) continue;
      other.hp = other.maxHp / 3 + 1;
      hurtGuardian(cancel, other, { way: 'fall', by: 'hero' }, []);
      assert.equal(other.state, 'shift');
      assert.ok(!cancel.marks.some(a => a.cast === cast));
      effects.bits.reset();
      effects.event(flash[0], cancel);
      assert.equal(effects.bits.all.length, 0);
      until(cancel, () => other.part === 2);
      assert.ok(!other.airy && !other.tide.snapSide && !other.hitParts);
    }
  }
});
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
