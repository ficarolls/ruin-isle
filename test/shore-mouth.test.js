import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { createRun, readCheckpoint, step } from '../src/sim.js';
import { keepIsle, silent } from '../src/story.js';
import { createTalk, exchangeOf } from '../src/app/talk.js';
import { guardianSpec, hitTicks, hurtGuardian, movesFor } from '../src/guardian.js';
import { body, hittable, touches } from '../src/enemies.js';
import { fightStep } from '../src/levels/isle/shore/fight.js';
import { heroBlows } from '../src/blows.js';
import { dawnReady, record } from '../src/arsenal.js';
import { hit, whole } from '../src/toys.js';
import { LEVELS } from '../src/levels/index.js';
import { FIGHTS } from '../src/lab/fights.js';
import { BOTS, newMemory } from '../src/lab/bots.js';
import { CENTER, GEAR, WRECKS } from '../src/levels/isle/shore/narrow.js';
import { MOUTH, inGulp, lightMouth } from '../src/levels/isle/shore/mouth.js';
import { FIELD, LEAD, TIDE_HITS } from '../src/levels/isle/shore/tide-guardian.js';
import { LIFT, SUMMIT, saddle } from '../src/levels/isle/shore/lift.js';
import { WALL, TIMES, keepTide, levels, newTide, readTide, step as tickTide } from '../src/levels/isle/shore/tide.js';
import { makeCrest, seaGrid, tide } from '../src/view/stages/isle/shore/water.js';
import { darkSea, makeMotherTide } from '../src/view/stages/isle/shore/mother.js';
import { makeEffects } from '../src/view/effects.js';

const mother = r => r.enemies.find(e => e.guard === 'tide');
const stand = (r, x, z, y = -9, on = 0) => Object.assign(r.hero, { x, z, y, px: x, py: y, pz: z, on, top: y, vx: 0, vz: 0 });
function until(r, done, input = {}, limit = 800) {
  const events = [];
  for (let i = 0; i < limit && !done(); i++) events.push(...step(r, input));
  assert.ok(done(), JSON.stringify([r.tick, r.status, r.hero.x, r.hero.y, r.hero.z, mother(r)?.state, mother(r)?.move]));
  return events;
}
function retry(r) {
  r.status = 'down';
  r.downTick = r.tuning.stage.retry - 1;
  until(r, () => r.status === 'play');
}
function shift(r) {
  const e = mother(r);
  e.state = 'open';
  e.tide.out = true;
  hurtGuardian(r, e, { way: 'blow', amount: e.maxHp }, []);
  assert.equal(e.state, 'shift');
}
function narrow() {
  const r = FIGHTS['tide-1'].setup({ seed: 7 });
  shift(r);
  until(r, () => r.story.fight.reached);
  retry(r);
  return r;
}
function gulp(quiet = false) {
  const r = narrow(), e = mother(r);
  shift(r);
  if (quiet) r.tale.quietUntil = 1e8;
  const events = until(r, () => e.move === 'gulp' && e.state === 'tell');
  assert.equal(events.filter(a => a.line === 'tideMouth' && !a.always).length, 1);
  return r;
}

test('Dark Mouth: both decks take their riders down dry and take every cannonball with them', () => {
  for (const w of WRECKS) {
    const r = narrow(), f = r.story.fight;
    stand(r, w.x, w.z, -7, w.id);
    shift(r);
    r.world.toys[GEAR[0].id] = { ball: { x: 48, y: -6, z: -445, vx: 0, vz: 0, ticks: 60 } };
    until(r, () => f.closed < 1);
    assert.ok(GEAR.every(t => !whole(r, t) && !r.world.toys[t.id]));
    const hp = r.hero.hearts;
    const events = until(r, () => mother(r).part === 2);
    assert.equal(f.closed, 0);
    assert.equal(r.hero.y, -9);
    assert.equal(r.hero.on, 0);
    assert.equal(r.hero.hearts, hp);
    assert.ok(!events.some(a => a.type === 'fell' || a.type === 'hurt'));
  }
});

test('Tide: the lesson and both health boundaries precede the first mouth', () => {
  const r = FIGHTS['tide-1'].setup({ seed: 7 }, 'meadow:spear'), e = mother(r);
  r.hero.immune = 2000;
  const events = until(r, () => e.move === 'tail', {}, 1200);
  assert.deepEqual(events.filter(a => a.type === 'tell' && a.id === e.id).map(a => a.move), ['burst', 'snap', 'tail']);
  assert.equal(e.maxHp, 550);
  stand(r, CENTER.x, CENTER.z);
  for (const part of [1, 2]) {
    shift(r);
    until(r, () => e.part === part);
    assert.equal(e.hp, e.maxHp * ((3 - part) / 3));
    assert.equal(e.tide.gulps, 0);
  }
});

test('Tide: the third fire adds rain after the lesson, all three blows stay where he stood', () => {
  const setup = entry => FIGHTS['tide-1'].setup({ seed: 12 }, entry);
  for (const entry of ['meadow:spear', 'meadow-forest:spear-flame-dawn']) {
    const r = setup(entry);
    for (const gap of [4, 14]) assert.ok(!movesFor(r, mother(r), gap).includes('rain'));
  }
  const r = setup('meadow-forest-cave:spear-flame-hammer-dawn'), e = mother(r), memory = newMemory(12);
  for (const gap of [4, 14]) assert.ok(movesFor(r, e, gap).includes('rain'));
  const moves = [];
  for (let i = 0; i < 800 && moves.length < 4; i++) {
    for (const a of step(r, BOTS.careful(r, memory))) if (a.type === 'tell' && a.id === e.id) moves.push(a.move);
  }
  assert.deepEqual(moves, ['burst', 'snap', 'tail', 'rain']);
  const { x, z } = r.hero, tick = r.tick, cast = e.cast, strikes = [];
  const marks = () => r.marks.filter(m => m.cast === cast);
  assert.deepEqual(marks().map(m => [m.due - tick, m.r, m.amount]), [[50, 1.4, 2], [62, 1.4, 2], [74, 1.4, 2]]);
  for (let i = 1; i <= 74; i++) {
    for (const a of step(r, { z: -1 })) if (a.type === 'strike' && a.move === 'rain') strikes.push(r.tick - tick);
    assert.deepEqual([e.aim.x, e.aim.z], [x, z]);
    for (const m of marks()) assert.deepEqual([m.x, m.z], [x, z]);
  }
  assert.ok(r.hero.z < z - 2);
  assert.deepEqual(strikes, [50, 62, 74]);
  assert.equal(marks().length, 0);
});

test('Tide: rain shows only its own warning in I, clears the target after impact in I and III and leaves no drops on load', () => {
  const view = darkSea(), r = FIGHTS['tide-1'].setup({ seed: 12 }, 'meadow-forest-cave:spear-flame-hammer-dawn');
  const aim = { x: 48, z: -443 }, fight = { pearls: [aim] };
  function visible(part, stateTick, move = 'rain') {
    view.update(r, fight, { part, state: 'tell', move, aim, stateTick });
    const meshes = [];
    view.group.traverseVisible(m => { if (m.isMesh && m.count !== 0) meshes.push(m); });
    return meshes;
  }
  // Reuse the same scene through a change of phase and a checkpoint load.
  for (const part of [2, 0]) {
    const pearls = part === 2 ? 2 : 0;
    const landing = visible(part, 0).find(m => m.geometry.parameters.radius === 1.4);
    assert.ok(landing && landing.position.x === aim.x && landing.position.z === aim.z);
    assert.equal(visible(part, 35).length, pearls + 5); // three drops, ring and spray
    assert.ok(visible(part, 74).includes(landing));
    for (const tick of [75, 84]) {
      const left = visible(part, tick);
      assert.ok(!left.includes(landing));
      assert.equal(left.length, pearls + 1);
      assert.ok(left.some(m => m.isInstancedMesh));
    }
    assert.equal(visible(part, 85).length, pearls);
    assert.equal(visible(part, 0, 'burst').length, pearls);
  }
  visible(0, 35);
  for (const p of r.lit) r.parts[p] = { ...r.parts[p], done: true };
  const loaded = createRun({ checkpoint: keepIsle(r) });
  assert.equal(loaded.part, 'shore');
  view.update(loaded, loaded.story.fight, mother(loaded));
  assert.equal(view.group.visible, false);
});

test('Dark Mouth: even the longest open burst returns before wave, a slide goes straight to coil', () => {
  const r = gulp(), e = mother(r);
  r.hero.immune = 2000;
  until(r, () => e.move === 'gulp' && e.state === 'move');
  const side = e.tide.side, wall = side < 0 ? FIELD.west : FIELD.east;
  const edge = wall - side * (LEAD.far - LEAD.past);
  const slide = structuredClone(r), other = mother(slide);
  stand(slide, edge, CENTER.z);
  until(slide, () => other.move === 'burst' && other.state !== 'tell');
  assert.deepEqual([other.tide.reach, other.tide.out, other.tide.side, other.state], [LEAD.far, false, -side, 'recover']);
  assert.deepEqual([other.passHero, other.lift], [false, 0]);
  const end = slide.tick;
  const skipped = until(slide, () => other.move === 'coil');
  assert.deepEqual(skipped.filter(a => a.type === 'tell').map(a => a.move), ['coil']);
  assert.equal(slide.tick - end, 24 + LEAD.stalk);

  stand(r, edge + side * .01, CENTER.z);
  until(r, () => e.move === 'burst' && e.state === 'open');
  assert.ok(Math.abs(e.tide.reach - (LEAD.far - .01 + 5.5 * .01 / 7)) < 1e-8);
  const opened = r.tick;
  until(r, () => e.state === 'move');
  assert.equal(r.tick - opened, 90);
  assert.ok(e.y < FIELD.y);
  until(r, () => e.y === FIELD.y || e.move === 'wave');
  assert.equal(e.state, 'move');
  assert.equal(e.x, wall + side * FIELD.deep);
  const surfaced = r.tick, z = e.z;
  until(r, () => e.move === 'wave');
  assert.equal(r.tick - opened, 90 + 60);
  assert.ok(r.tick > surfaced && Math.abs(e.z - r.hero.z) <= Math.abs(z - r.hero.z));
});

test('Dark Mouth: every volley in III leads to a tail from the second fire, even at move 99', () => {
  const r = gulp(), e = mother(r);
  stand(r, CENTER.x, CENTER.z);
  r.hero.immune = 4000;
  until(r, () => e.move === 'burst' && e.stateTick === TIDE_HITS.burst);
  const burstAt = r.tick;
  until(r, () => e.move === 'wave');
  const wave = r.marks.find(m => m.cast === e.cast);
  assert.deepEqual([wave.x, wave.z, wave.width, wave.total, wave.amount], [48, FIELD.z0, 6, 64, 2]);
  until(r, () => e.move === 'coil');
  const coil = r.tick + 80;
  assert.equal(coil - burstAt, 402);
  until(r, () => e.move === 'rain');
  const alone = structuredClone(r);
  const next = until(alone, () => mother(alone).move === 'gulp');
  assert.deepEqual(next.filter(a => a.type === 'tell').map(a => a.move), ['gulp']);

  r.lit.push('forest');
  e.moves = 98;
  const rain = until(r, () => e.move === 'tail');
  assert.equal(rain.filter(a => a.type === 'strike' && a.move === 'rain').length, 3);
  assert.equal(rain.filter(a => a.type === 'tired').length, 1);
  const tail = r.marks.find(m => m.cast === e.cast);
  assert.deepEqual([tail.width, tail.total, tail.amount, tail.jump], [1.25, 56, 2, true]);
  const start = r.tick;
  const after = until(r, () => e.move === 'gulp');
  assert.ok(r.tick - start >= 56 + 24 + LEAD.stalk);
  assert.deepEqual(after.filter(a => a.type === 'tell').map(a => a.move), ['gulp']);
  const late = structuredClone(r), foe = mother(late);
  until(late, () => foe.stateTick === 94);
  stand(late, CENTER.x, CENTER.z);
  late.charge = 1;
  until(late, () => foe.state === 'stun', { power: true });
  assert.deepEqual([late.tick - r.tick, foe.stateTicks], [119, 120]);
  until(late, () => foe.move === 'burst' && foe.stateTick === TIDE_HITS.burst);
  assert.ok(late.tick - coil <= 720);
  assert.equal(late.story.fight.pearls.length, 2);

  const again = structuredClone(r);
  retry(again);
  shift(again);
  again.hero.immune = 3000;
  until(again, () => mother(again).move === 'rain', {}, 1400);
  until(again, () => mother(again).move === 'tail', {}, 250);
  until(r, () => e.move === 'rain', {}, 1200);
  const second = until(r, () => e.move === 'gulp', {}, 300);
  assert.deepEqual(second.filter(a => a.type === 'tell').map(a => a.move), ['tail', 'gulp']);
  assert.deepEqual(second.filter(a => a.type === 'strike').map(a => a.move), ['rain', 'rain', 'rain', 'tail']);
  LEVELS.isle.goTo(r, 'hearth', []);
  LEVELS.isle.goTo(r, 'shore', []);
  stand(r, CENTER.x, CENTER.z);
  until(r, () => !!mother(r));
  assert.ok(!mother(r).tide.rains && !mother(r).tide.openBurst);
});

function firstBreath(entry) {
  const r = FIGHTS['tide-1'].setup({ seed: 7 }, entry), e = mother(r);
  stand(r, CENTER.x, CENTER.z);
  for (const part of [1, 2]) {
    shift(r);
    until(r, () => e.part === part);
  }
  until(r, () => e.state === 'move' && !r.freeze && r.tick + 1 >= e.calm);
  stand(r, CENTER.x, CENTER.z);
  Object.assign(r.hero, { fx: 0, fz: -1, state: 'move', stateTick: 0, vy: 0, air: 0 });
  const events = step(r, {});
  assert.equal(events.filter(a => a.type === 'tell' && a.move === 'gulp').length, 1);
  assert.equal(e.tide.gulps, 1);
  assert.equal(e.stateTicks, 144);
  return r;
}

const twoFires = 'meadow-cave:spear-hammer';
const threeFires = 'meadow-forest-cave:spear-flame-hammer-dawn';
test('Dark Mouth: one cast numbers only the active swings, keeping the white bite on one fire', () => {
  // Revisit one fire last. The guardian table is shared across runs.
  for (const entry of [twoFires, threeFires, 'meadow:spear']) {
    const r = firstBreath(entry), e = mother(r), spec = guardianSpec(e);
    const both = r.lit.length >= 2;
    const marks = r.marks.filter(m => m.cast === e.cast);
    assert.deepEqual(hitTicks(r, spec, spec.moves.gulp), both ? [68, 120] : [120]);
    assert.deepEqual(marks.map(m => [m.swing, m.kind, m.glint, m.due - r.tick, m.amount]), [
      ...(both ? [[0, 'line', 'violet', 68, 2]] : []), [Number(both), 'sector', 'white', 120, 1]
    ]);
    const bite = marks.at(-1);
    assert.deepEqual([bite.x, bite.z, bite.r, bite.fz], [MOUTH.x, MOUTH.z, 6, 1]);
    if (!both) continue;
    const m = marks[0];
    assert.deepEqual([m.x, m.z, m.fx, m.fz, m.length, m.width, m.jump], [48, -442.5, 0, -1, 5, 1.25, true]);
    const inside = (x, z, y = -9) => touches(m, { x, y, z, tall: 1.8 }, r.tuning.hero.radius);
    assert.ok(inside(48, -447.85) && !inside(48, -447.86) && !inside(48, -445, -8.64));
    for (const side of [-1, 1]) {
      assert.ok(inside(48 + side * 1.6, -447) && !inside(48 + side * 1.61, -447));
      assert.ok(!inside(48 + side * 2, -447)); // Both pearls are clear.
    }
  }
});

test('Dark Mouth: a missed inhale costs once, the bite still admits a counter', () => {
  const base = firstBreath(twoFires);
  for (const action of ['walk', 'jump', 'ward', 'through', 'counter']) {
    const r = structuredClone(base), e = mother(r), hp = r.hero.hearts, cast = e.cast, start = r.tick;
    if (action === 'ward') { r.cards.push('ward'); r.hero.ward = 0; }
    const log = [];
    for (let i = 1; i <= 120; i++) {
      const input = { jump: action === 'jump' && i === 56, strike: action === 'counter' && i === 116 };
      if (action === 'walk' && i >= 33 && i <= 68) input.x = 1;
      if (['ward', 'through', 'counter'].includes(action) && i >= 69 && i <= 97) input.z = -1;
      for (const a of until(r, () => r.tick === start + i, input, 16)) if (a.cast === cast) log.push([i, a.type]);
      if (i === 68) {
        assert.equal(e.state, 'tell');
        assert.deepEqual(r.marks.filter(m => m.cast === cast).map(m => [m.swing, m.due - start]), [[1, 120]]);
      }
    }
    const ages = type => log.filter(a => a[1] === type).map(a => a[0]);
    assert.deepEqual(ages('glint'), [56, 108]);
    assert.deepEqual(ages('strike'), [68, 120]);
    assert.deepEqual(ages('counter'), action === 'counter' ? [120] : []);
    assert.deepEqual(ages('ward'), action === 'ward' ? [68] : []);
    const paid = action === 'through' || action === 'counter';
    assert.deepEqual(ages('hurt'), paid ? [68] : []);
    assert.equal(hp - r.hero.hearts, paid ? 2 : 0);
    if (action === 'through') assert.equal(r.hero.immune, 2);
    if (action === 'counter') assert.equal(e.state, 'open');
  }
});

test('Dark Mouth: Dawn interrupts either side of the inhaling wave, including the impact tick', () => {
  const base = firstBreath(threeFires);
  for (const at of [67, 68, 69, 114]) {
    const r = structuredClone(base), e = mother(r), start = r.tick, cast = e.cast, hp = r.hero.hearts;
    const events = [];
    for (let i = 1; i <= 120; i++) {
      events.push(...until(r, () => r.tick === start + i, { power: i === at - 24, jump: at === 114 && i === 50 }, 16));
      if (i === at) {
        assert.equal(e.state, 'stun');
        assert.equal(e.stateTicks, 120);
        assert.ok(!r.marks.some(m => m.cast === cast));
      }
    }
    assert.equal(events.filter(a => a.type === 'swing' && a.weapon === 'dawn').length, 1);
    assert.equal(events.filter(a => a.cast === cast && a.type === 'strike').length, Number(at >= 68));
    assert.equal(hp - r.hero.hearts, at === 68 || at === 69 ? 2 : 0);
  }
});

test('Dark Mouth: diagonal return, shorter eighth leap even after a stun, all fixed at the warning', () => {
  const r = gulp(), e = mother(r);
  r.hero.immune = 10000;
  function burst(run, cycle) {
    const foe = mother(run);
    until(run, () => foe.move === 'burst' && foe.state === 'tell');
    const mark = run.marks.find(m => m.cast === foe.cast);
    assert.ok(Math.abs(mark.z - run.hero.z) < 1e-8, 'return ' + cycle);
    assert.equal(foe.tide.reach, cycle >= 8 ? 20 : 23.5);
    assert.deepEqual([mark.length, mark.due - run.tick], [28, 48]);
    const end = mark.x + mark.fx * foe.tide.reach;
    const events = until(run, () => run.tick === mark.due, { z: 1 });
    assert.ok(events.some(a => a.type === 'strike' && a.id === foe.id));
    assert.deepEqual([foe.x, foe.y, foe.z], [end, FIELD.y, mark.z]);
    until(run, () => foe.state === 'open');
    assert.deepEqual([run.tick - mark.due, foe.stateTicks, foe.fireWeak], [24, 90, true]);
    assert.equal(foe.tide.gulps, cycle);
  }
  for (let cycle = 1; cycle <= 8; cycle++) {
    until(r, () => e.move === 'gulp' && e.state === 'tell');
    stand(r, CENTER.x, CENTER.z);
    if (cycle === 8) {
      const flash = structuredClone(r);
      flash.charge = 1;
      until(flash, () => mother(flash).state === 'stun', { power: true });
      burst(flash, cycle);
    }
    burst(r, cycle);
  }
  const leave = structuredClone(r);
  LEVELS.isle.goTo(leave, 'hearth', []);
  LEVELS.isle.goTo(leave, 'shore', []);
  stand(leave, CENTER.x, CENTER.z);
  until(leave, () => !!mother(leave));
  assert.equal(mother(leave).tide.gulps, 0);
  retry(r);
  assert.equal(mother(r).part, 1);
  assert.equal(mother(r).tide.gulps, 0);
});

function leapFrom(side) {
  const r = gulp(), e = mother(r);
  r.hero.immune = 2000;
  until(r, () => e.move === 'gulp' && e.state === 'move');
  stand(r, CENTER.x, CENTER.z);
  e.tide.side = side;
  until(r, () => e.move === 'burst');
  r.hero.immune = 0;
  stand(r, CENTER.x, e.tide.landZ);
  return r;
}

test('Dark Mouth: the head passes over a jump, hits once at +48 and lands solid on either side', () => {
  for (const side of [-1, 1]) {
    const start = leapFrom(side), wall = side < 0 ? FIELD.west : FIELD.east;
    for (const jump of [0, 21, 31, 39]) for (const near of [false, true]) {
      const r = structuredClone(start), e = mother(r), h = r.hero;
      const x = near ? wall - side * (e.tide.reach - .4) : CENTER.x;
      stand(r, x, h.z);
      const hits = [];
      for (let t = 1; t <= 49; t++) {
        const before = h.x;
        for (const a of step(r, { jump: t === jump })) if (a.type === 'hurt') hits.push([t, a.amount]);
        if (t < 48 || t === 49) assert.equal(h.x, before);
        if (t < 36) continue;
        assert.ok(body(e) && hittable(e) && !e.airy);
        assert.equal(e.passHero, t < 48);
        assert.equal(e.lift, t > 36 && t < 48 ? 2.1 * Math.sin(Math.PI * ((t - 36) / 12)) : 0);
      }
      assert.deepEqual(hits, [[48, 2]]);
      if (near) assert.ok(Math.abs(h.x - e.x) >= e.radius + r.tuning.hero.radius - 1e-8);
      else assert.ok(Math.abs(Math.abs(h.x - x) - .45) < 1e-8);
    }
  }
});

test('Dark Mouth: each guarded strike earns one charge increment, roll and lunge exit freely', () => {
  for (const side of [-1, 1]) {
    const start = leapFrom(side);
    for (const at of [36, 37, 38, 40]) {
      const r = structuredClone(start);
      // Meet the departing head a step farther along the line.
      if (at === 40) stand(r, CENTER.x - side * .2, r.hero.z);
      r.charge = .5;
      const hits = [];
      for (let t = 1; t <= 47; t++) {
        const events = step(r, t === at ? { x: at === 40 ? -side : side, strike: true } : {});
        for (const a of events) if (a.type === 'hit') hits.push([t, a.damage, a.guarded]);
      }
      assert.deepEqual(hits, [[Math.max(42, at + 5), 0, true]]);
      assert.equal(r.charge, .5 + 1 / r.tuning.keeper.dawn.hits);
    }
    for (const roll of [true, false]) {
      const r = structuredClone(start), e = mother(r), h = r.hero;
      const cross = (side < 0 ? FIELD.west : FIELD.east) - side * e.tide.reach * 7 / 12;
      stand(r, cross + side * (roll ? 3.6 : 9), h.z);
      for (let t = 1; t <= 42; t++) {
        if (roll) step(r, t === 14 ? { x: -side, dash: true } : {});
        else step(r, t <= 21 ? { x: -side, run: true, strike: t === 21 } : {});
      }
      const safe = roll ? h.dashSafe : h.lungeSafe;
      step(r, {});
      assert.ok(Math.abs(h.x - e.x) < e.radius);
      assert.equal(roll ? h.dashSafe : h.lungeSafe, safe);
      const before = h.x;
      step(r, {});
      assert.equal(h.x, before);
    }
  }
});

test('Dark Mouth: losing the leap clears contact and height even on victory, retry and departure', () => {
  const start = leapFrom(1), at = start.tick + 43;
  until(start, () => start.tick === at, {});
  const clear = e => assert.ok(!e.passHero && !e.lift);
  assert.ok(mother(start).passHero && mother(start).lift > 0);
  for (const win of [false, true]) {
    const r = structuredClone(start), e = mother(r), events = [];
    if (win) e.hp = 1;
    hurtGuardian(r, e, { way: 'fall', source: 'dawn', by: 'hero' }, events);
    fightStep(r, events);
    assert.equal(e.state, win ? 'awake' : 'stun');
    clear(e);
  }
  for (const patch of [{ part: 1 }, { move: 'coil' }, { state: 'recover' }]) {
    const r = structuredClone(start);
    Object.assign(mother(r), patch);
    fightStep(r, []);
    clear(mother(r));
  }
  const r = structuredClone(start);
  retry(r);
  assert.equal(mother(r).part, 1);
  clear(mother(r));
  LEVELS.isle.goTo(start, 'hearth', []);
  LEVELS.isle.goTo(start, 'shore', []);
  stand(start, CENTER.x, CENTER.z);
  until(start, () => !!mother(start));
  assert.equal(mother(start).part, 0);
  clear(mother(start));
});

test('Dark Mouth: Dawn at both 30 degree edges and 12 m, just outside and after the bite', () => {
  const r = gulp(), e = mother(r);
  for (const sign of [-1, 1]) {
    const at = (angle, reach) => ({ x: MOUTH.x + sign * reach * Math.sin(angle), z: MOUTH.z + reach * Math.cos(angle) });
    assert.ok(inGulp(at(Math.PI / 6, 12)));
    for (const p of [at(Math.PI / 6 + .0001, 12), at(0, 12.0001), at(Math.PI, 3)]) {
      Object.assign(r.hero, p);
      assert.ok(!inGulp(p));
      lightMouth(r, [{ type: 'swing', weapon: 'dawn' }]);
      assert.equal(e.state, 'tell');
    }
  }
  stand(r, MOUTH.x, MOUTH.z + 12);
  e.stateTick = 120;
  lightMouth(r, [{ type: 'swing', weapon: 'dawn' }]);
  assert.equal(e.state, 'tell');
});

async function tideView(t) {
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  loader.register(() => ({ name: 'noTextures', loadMaterial: async () => new THREE.MeshBasicMaterial() }));
  const file = await loader.parseAsync(new Uint8Array(await readFile(new URL('../public/tide.glb', import.meta.url))).buffer, '');
  // Only the backdrop texture needs a canvas. Keep the real rig, clips and wall uniforms.
  const ctx = new Proxy({}, { get: () => () => {} });
  globalThis.document = { createElement: () => ({ getContext: () => ctx }) };
  globalThis.Path2D = class {};
  t.after(() => { delete globalThis.document; delete globalThis.Path2D; });
  let marks;
  const view = makeMotherTide(file, ({ uniforms }) => {
    marks = uniforms.uSerpent.value;
    return new THREE.MeshBasicMaterial();
  });
  return { view, marks };
}

test('Dark Mouth: inhale water ends on the low hit, the white star stays on the bite', async t => {
  const { view } = await tideView(t), effects = makeEffects();
  effects.place({ ground: () => FIELD.y });
  const water = view.group.getObjectByName('shore-low-water');
  assert.ok(water?.isMesh);
  for (const [entry, help] of [['meadow:spear', false], [twoFires, false], [threeFires, true]]) {
    const r = firstBreath(entry), e = mother(r), start = r.tick, both = r.lit.length >= 2;
    r.help = help;
    const glints = [];
    for (let i = 1; i <= 109; i++) {
      const events = until(r, () => r.tick === start + i, {}, 16);
      if (![50, 56, 67, 68, 69, 102, 108].includes(i)) continue;
      view.update(r, r.story.fight, 0);
      assert.equal(water.visible, both && i <= 68);
      if (water.visible) {
        const u = water.material.uniforms;
        assert.deepEqual([water.position.x, water.position.z, u.extent.value.x, u.extent.value.y], [48, -442.5, 5, 2.5]);
        assert.deepEqual([u.inhale.value, u.beat.value, u.hit.value, u.glint.value], [1, i, 68, help ? 50 : 56]);
      }
      for (const a of events.filter(a => a.type === 'glint' && a.cast === e.cast)) {
        glints.push([i, a.color, a.swing]);
        effects.bits.reset();
        effects.event(a, r);
        if (a.color === 'violet') {
          assert.ok(!effects.group.children.some(o => o.name === 'Violet glint' && o.visible));
          continue;
        }
        const stars = effects.bits.all.filter(p => p.kind === 3);
        assert.equal(stars.length, 2);
        for (const p of stars) assert.deepEqual([p.x, p.y, p.z], [MOUTH.x, FIELD.y + 3.04, MOUTH.z + 3.2]);
      }
    }
    assert.deepEqual(glints, [
      ...(both ? [[help ? 50 : 56, 'violet', 0]] : []), [help ? 102 : 108, 'white', Number(both)]
    ]);
  }
});

test('Narrow Sea: the far bank reflects the same cross through the glint, then resets', async t => {
  const { view } = await tideView(t);
  const r = narrow(), e = mother(r);
  r.hero.immune = 400;
  stand(r, CENTER.x, CENTER.z + 2);
  until(r, () => e.move === 'cross');
  const m = r.marks.find(a => a.cast === e.cast);
  for (const help of [false, true]) {
    const copy = structuredClone(r), at = help ? 52 : 58;
    copy.help = help;
    const events = until(copy, () => copy.tick === r.tick + at);
    assert.equal(events.filter(a => a.type === 'glint' && a.cast === m.cast).length, 1);
    view.update(copy, copy.story.fight, 0);
    assert.ok(view.crossFoam && view.wallHead);
    assert.deepEqual(view.crossFoam.value.toArray(), [m.x + m.fx * m.length, m.z, 2.5, 0]);
    until(copy, () => copy.tick === m.due);
    view.update(copy, copy.story.fight, 0);
    assert.deepEqual(view.crossFoam.value.toArray(), [0, 0, 0, 0]);
  }
});

test('Dark Mouth: wave and tail replace the distant glint with a ring at his feet', async t => {
  const { view } = await tideView(t);
  const water = view.group.getObjectByName('shore-low-water');
  assert.ok(water?.isMesh);
  const u = water.material.uniforms, effects = makeEffects();
  effects.place({ ground: () => FIELD.y });
  const rings = effects.group.children.filter(o => o.name === 'Violet glint');
  const r = gulp(), e = mother(r);
  r.lit.push('forest');
  r.hero.immune = 2500;
  stand(r, CENTER.x, CENTER.z);
  for (const move of ['wave', 'tail']) {
    until(r, () => e.move === move);
    const mark = r.marks.find(m => m.cast === e.cast);
    const start = r.tick;
    for (const help of [false, true]) {
      const copy = structuredClone(r);
      copy.help = help;
      let flashes = 0;
      for (let tick = 0; tick <= mark.total + 1; tick++) {
        const events = tick ? step(copy, {}) : [];
        view.update(copy, copy.story.fight, 0);
        assert.equal(water.visible, tick <= mark.total);
        if (!water.visible) continue;
        assert.equal(u.extent.value.y, mark.width * 2);
        assert.equal(water.position.x, mark.x);
        assert.equal(water.position.z, mark.z);
        assert.equal(u.beat.value, copy.tick - start);
        assert.equal(u.hit.value, mark.total);
        for (const a of events.filter(a => a.type === 'glint')) {
          flashes++;
          assert.equal(tick, mark.total - (help ? 18 : 12));
          assert.equal(u.glint.value, tick);
          assert.ok(u.pearls.value.every(p => p.y > FIELD.y));
          effects.event(a, copy);
          assert.equal(rings.filter(o => o.visible).length, 0);
          const reset = structuredClone(copy);
          retry(reset);
          view.update(reset, reset.story.fight, 0);
          assert.equal(water.visible, false);
        }
      }
      assert.equal(flashes, 1);
    }
  }
  for (const [guard, part, move] of [['tide', 0, 'tail'], ['tide', 1, 'wave'], ['tide', 2, 'coil'], ['trial', 2, 'tail']]) {
    for (const ring of rings) ring.visible = false;
    const foe = { ...e, guard, part, move };
    effects.event({ id: e.id, type: 'glint', color: 'violet', move }, { ...r, enemies: [foe] });
    assert.equal(rings.filter(o => o.visible).length, 1);
  }
});

test('Dark Mouth: the jaw and its water shadow sink at the mouth in the last bite or stun pose', async t => {
  const { view, marks } = await tideView(t);
  const jaw = view.group.getObjectByName('Jaw');
  const show = r => {
    view.update(r, r.story.fight, 0);
    return jaw.getWorldPosition(new THREE.Vector3());
  };
  for (const dawn of [true, false]) {
    const r = gulp(), e = mother(r);
    if (dawn) {
      r.charge = 1;
      until(r, () => e.state === 'stun', { power: true });
    }
    let at, pose;
    for (let i = 0; e.tide.out && i < 200; i++) {
      at = show(r);
      pose = jaw.getWorldQuaternion(new THREE.Quaternion());
      step(r, {});
    }
    assert.equal(e.state, 'move');
    assert.ok(Math.abs(at.y - FIELD.y - (dawn ? 1.1 : 2.1)) < .15);
    for (let i = 0; i < 14; i++) {
      const p = show(r);
      assert.ok(Math.hypot(p.x - MOUTH.x, p.z - MOUTH.z) < 1e-6);
      assert.ok(i ? p.y < at.y : Math.abs(p.y - at.y) < 1e-6);
      assert.ok(jaw.getWorldQuaternion(new THREE.Quaternion()).angleTo(pose) < 1e-6);
      assert.ok(new THREE.Vector3().copy(marks[1]).distanceTo(p) < 1e-6);
      if (i === 6) {
        view.update(r, null, 0);
        assert.equal(marks[1].w, 0);
      }
      assert.ok(show(r).distanceTo(p) < 1e-6);
      at = p;
      step(r, {});
    }
    // By the last rendered tick even the highest fin is below the floor.
    view.group.updateMatrixWorld(true);
    const bounds = new THREE.Box3();
    view.group.traverse(o => { if (o.isSkinnedMesh) bounds.expandByObject(o, true); });
    assert.ok(!bounds.isEmpty() && bounds.max.y < FIELD.y);
    show(r);
    assert.equal(marks[1].w, 0);
    retry(r);
    show(r);
    assert.equal(mother(r).part, 1);
  }
});

test('Dark Mouth: Flick speaks just once or stays quiet, the real flash stuns for two seconds', () => {
  for (const quiet of [false, true]) {
    const r = gulp(quiet), e = mother(r), hp = e.hp, talk = createTalk();
    assert.equal(talk.say('tideMouth', 0, { quiet: silent(r) }), !quiet);
    r.tale.mended = true;
    if (quiet) {
      talk.tick(5, { quiet: false });
      assert.ok(!talk.current);
    }
    r.charge = 1;
    const events = until(r, () => e.state === 'stun', { power: true }, 90);
    assert.equal(e.stateTicks, 120);
    assert.equal(e.hp, hp - .12 * e.maxHp);
    assert.equal(events.filter(a => a.type === 'kneel').length, 1);
    assert.equal(r.marks.filter(a => a.enemyId === e.id).length, 0);
    retry(r);
    assert.equal(mother(r).part, 1);
    assert.equal(mother(r).hp, mother(r).maxHp * (2 / 3));
    assert.equal(GEAR.filter(t => whole(r, t)).length, 5);
    shift(r);
    assert.ok(!until(r, () => mother(r).move === 'gulp').some(a => a.line === 'tideMouth'));
    LEVELS.isle.goTo(r, 'hearth', []);
    LEVELS.isle.goTo(r, 'shore', []);
    assert.equal(r.story.fight.state, 'idle');
    assert.equal(r.story.fight.reached, false);
    assert.ok(!mother(r));
  }
});

test('Dark Mouth: without Dawn the pair stays on the floor and never signals a charge, even after retry', () => {
  const r = FIGHTS['tide-1'].setup({ seed: 7 }, 'meadow:spear');
  stand(r, CENTER.x, CENTER.z);
  shift(r);
  until(r, () => mother(r).part === 1);
  for (let attempt = 1; attempt <= 2; attempt++) {
    assert.equal(r.story.fight.tries, attempt);
    assert.equal(mother(r).part, 1);
    shift(r);
    until(r, () => mother(r).move === 'gulp' && mother(r).state === 'tell');
    stand(r, CENTER.x + 8, CENTER.z);
    const f = r.story.fight;
    until(r, () => f.pearls?.length === 2);
    for (const p of [...f.pearls].reverse()) {
      const events = until(r, () => Math.hypot(p.x - r.hero.x, p.z - r.hero.z) < .8,
        { get x() { return p.x - r.hero.x; }, get z() { return p.z - r.hero.z; } }, 160);
      assert.equal(r.charge, 0);
      assert.equal(dawnReady(r), false);
      assert.ok(!events.some(a => a.type === 'dawnReady'));
      assert.equal(f.pearls.length, 2);
    }
    if (attempt === 1) retry(r);
  }
});

test('Dark Mouth: a miss spends the flash, two reachable half charges within 12 s, coil and rain', () => {
  const r = gulp(), e = mother(r), f = r.story.fight;
  stand(r, CENTER.x + 8, CENTER.z);
  r.charge = 1;
  until(r, () => !r.charge, { power: true }, 90);
  const missed = r.tick;
  assert.equal(e.state, 'tell');
  until(r, () => e.move === 'burst');
  until(r, () => f.pearls?.length === 2);
  for (const p of [...f.pearls].reverse()) {
    assert.ok(Math.abs(p.x - CENTER.x) <= 12 && Math.abs(p.z - CENTER.z) <= 11);
    const events = until(r, () => !f.pearls.includes(p), { get x() { return p.x - r.hero.x; }, get z() { return p.z - r.hero.z; } }, 160);
    assert.equal(r.charge, 1 - .5 * f.pearls.length);
    assert.equal(events.filter(a => a.type === 'dawnReady').length, f.pearls.length ? 0 : 1);
    assert.equal(dawnReady(r), !f.pearls.length);
  }
  assert.ok(r.tick - missed <= 720);
  jumpWave(r);
  const water = r.marks.find(m => m.cast === e.cast);
  assert.deepEqual([water.kind, water.r, water.jump, water.total], ['circle', 9, true, 80]);
  until(r, () => e.move === 'rain');
  assert.equal(f.pearls.length, 2);
  assert.deepEqual(r.marks.filter(m => m.cast === e.cast).map(m => m.total), [50, 62, 74]);
});

function jumpWave(r) {
  const e = mother(r);
  until(r, () => e.move === 'wave' && e.stateTick === TIDE_HITS.wave - 12);
  const life = r.hero.hearts;
  step(r, { jump: true });
  until(r, () => e.move === 'coil');
  assert.equal(r.status, 'play');
  assert.equal(r.hero.hearts, life);
}

function firstCoil() {
  const r = gulp();
  stand(r, CENTER.x, CENTER.z);
  jumpWave(r);
  return r;
}

test('Dark Mouth: coil strikes the centre once, up to the outer edge of the low water', () => {
  const start = firstCoil();
  for (const [radius, loss] of [[0, 2], [8.25, 2], [9.35, 2], [9.36, 0]]) {
    const r = structuredClone(start), life = r.hero.hearts, hits = [];
    stand(r, CENTER.x + radius, CENTER.z);
    const [mark] = r.marks;
    assert.equal(r.marks.length, 1);
    assert.equal(mark.high, FIELD.y + r.tuning.jump.low);
    const old = r.story.fight.pearls;
    for (let t = 1; t <= 100; t++) {
      for (const a of step(r, {})) {
        if (a.type === 'strike' || a.type === 'glint') hits.push([t, a.type, a.color ?? a.move]);
      }
      assert.equal(r.hero.hearts, life - (t < 80 ? 0 : loss), `radius ${radius}, tick ${t}`);
      assert.equal(r.marks.length, t < 80 ? 1 : 0);
      if (t === 80) {
        assert.notEqual(r.story.fight.pearls, old);
        assert.deepEqual(r.story.fight.pearls.map(p => [p.x, p.z]), [[46, -447], [50, -447]]);
      }
    }
    assert.deepEqual(hits, [[68, 'glint', 'violet'], [80, 'strike', 'coil']]);
  }
});

test('Dark Mouth: coil clears on a timely jump or a step past the brink', () => {
  const start = firstCoil();
  for (const [jump, walk, loss] of [[44, 0, 2], [45, 0, 0], [77, 0, 0], [78, 0, 2], [0, 66, 0], [0, 67, 2]]) {
    const r = structuredClone(start), life = r.hero.hearts;
    stand(r, CENTER.x + (walk ? 8.25 : 0), CENTER.z);
    for (let t = 1; t <= 81; t++) step(r, { jump: t === jump, x: walk && t >= walk ? 1 : 0 });
    assert.equal(life - r.hero.hearts, loss, `jump ${jump}, walk ${walk}`);
  }
});

test('Dark Mouth: coil is gone on tick 81, after a reset and under the rain', () => {
  const r = firstCoil(), e = mother(r), view = darkSea();
  function visible(enemy) {
    view.update(r, r.story.fight, enemy);
    const meshes = [];
    view.group.traverseVisible(o => { if (o.isMesh) meshes.push(o); });
    return meshes;
  }
  const meshes = visible(e);
  const back = meshes.find(o => o.geometry.parameters.radius === 8.25);
  const water = meshes.find(o => o.name === 'shore-coil-water');
  assert.ok(back.material.userData.sightCut);
  assert.ok(water.material.depthTest && !water.material.depthWrite);
  const { radius, impact, glint } = water.material.uniforms;
  assert.equal(radius.value, r.marks[0].r);
  assert.equal(impact.value, r.marks[0].total);
  assert.equal(glint.value, 68);
  assert.equal(visible(null).length, 0);
  r.help = true;
  assert.ok(visible(e).includes(water));
  assert.equal(glint.value, 62);
  r.help = false;
  const layers = () => visible(e).filter(o => o === water || o === back);
  // Keep the picture running through impact even if the burst hurt him.
  r.hero.hearts = Math.max(3, r.hero.hearts);
  until(r, () => e.stateTick === 80, { jump: false });
  assert.equal(r.status, 'play');
  assert.equal(layers().length, 2);
  step(r, {});
  assert.equal(r.status, 'play');
  assert.equal(layers().length, 0);
  until(r, () => e.move === 'rain');
  assert.equal(r.status, 'play');
  assert.equal(layers().length, 0);
});

test('Dark Mouth: same-tick victory, reload on rock, saddle for three seconds, light only on request', () => {
  const r = gulp(), e = mother(r), f = r.story.fight;
  r.charge = 1;
  e.hp = 1;
  const events = until(r, () => f.state === 'won', { power: true }, 90);
  assert.ok(events.some(a => a.type === 'save' && a.why === 'guardian'));
  assert.equal(f.lift.since, r.tick);
  const start = r.tick;
  until(r, () => r.tick === start + 90, { x: 1, jump: true });
  const p = saddle(f, r.tick);
  assert.deepEqual([r.hero.x, r.hero.y, r.hero.z], [p.x, p.y, p.z]);
  // The fight lab assigns the fire count directly. Saves require the matching meadow record too.
  r.parts.meadow = { ...r.parts.meadow, done: true };
  const save = keepIsle(r);
  assert.ok(readCheckpoint(save));
  const loaded = createRun({ checkpoint: save });
  assert.equal(loaded.story.fight.state, 'won');
  assert.ok(!loaded.story.fight.lift && !mother(loaded));
  assert.deepEqual([loaded.hero.x, loaded.hero.y, loaded.hero.z], [SUMMIT.x, SUMMIT.y, SUMMIT.z]);
  const end = until(r, () => !f.lift, { x: 1 });
  assert.equal(r.tick - start, 180);
  assert.equal(r.hero.locked, r.tick);
  assert.deepEqual(LEVELS.isle.backAt(r, { ...CENTER, y: -9 }), SUMMIT);
  assert.equal(end.filter(a => a.line === 'tideHealed').length, 1);
  assert.equal(exchangeOf('tideHealed')[0].who, 'tavi');
  assert.deepEqual(r.lit, ['meadow']);
  // The controller still owns the third fire: before the hunt, touching the bowl cannot bypass it.
  const early = structuredClone(loaded);
  early.lit.push('forest');
  early.powers.flame = true;
  stand(early, SUMMIT.x, -428, SUMMIT.y);
  const denied = step(early, { powerHeld: true });
  assert.ok(denied.some(a => a.line === 'notWhileLooking'));
  assert.deepEqual(early.lit, ['meadow', 'forest']);
  until(r, () => r.hero.z > -429, { z: 1 });
  step(r, { powerHeld: true });
  assert.deepEqual(r.lit, ['meadow', 'shore']);
  assert.equal(r.tale.memory, 2);
});

test('Tide: a short return before snap leaves the next burst within sword height', () => {
  const r = FIGHTS['tide-1'].setup({ seed: 1 }, 'meadow:spear-hammer'), e = mother(r), memory = newMemory(1);
  // After the lesson she bites before she has time to swim the whole way back.
  let under = false, bitten = false, hp;
  for (let i = 0; i < 1000; i++) {
    const events = step(r, BOTS.careful(r, memory));
    if (e.move === 'snap' && e.moves >= 3 && e.state === 'tell') {
      if (!e.tide.out && e.y < FIELD.y) under = true;
      if (under && e.tide.out) {
        assert.equal(e.y, FIELD.y);
        bitten = true;
      }
    }
    if (!bitten || e.move !== 'burst' || e.state !== 'open') continue;
    hp ??= e.hp;
    assert.equal(e.y, FIELD.y);
    if (events.some(a => a.type === 'hit' && a.id === e.id && a.move === 'cut')) {
      assert.ok(e.hp < hp);
      return;
    }
  }
  assert.fail('expected a sword hit after the submerged return and bite');
});

test('Tide: burst surfaces at the lunge even from below, and still slides into the far wall', () => {
  for (const far of [false, true]) {
    const r = FIGHTS['tide-1'].setup({ seed: 7 }), e = mother(r);
    stand(r, far ? FIELD.east - 2 : CENTER.x, CENTER.z);
    until(r, () => e.move === 'burst' && e.state === 'tell');
    const side = e.tide.side;
    e.y = FIELD.y - 4;
    until(r, () => e.stateTick === TIDE_HITS.burst - LEAD.lunge - 1);
    assert.deepEqual([e.y, e.tide.out], [FIELD.y - 4, false]);
    step(r, {});
    assert.deepEqual([e.y, e.tide.out], [FIELD.y, true]);
    until(r, () => e.state !== 'tell');
    assert.deepEqual([e.tide.slid, e.tide.out, e.tide.side, e.state],
      far ? [true, false, -side, 'recover'] : [false, true, side, 'open']);
  }
});

test('Tide: only a burning sword doubles damage to the exposed head, never stacks with a counter', () => {
  const base = narrow(), e = mother(base);
  until(base, () => e.state === 'open' && e.move === 'cross');
  const cross = structuredClone(base);
  const b = GEAR.at(-1);
  hit(base, { id: 'kindle', by: 'hero', weapon: 'sword', shape: { ...b, kind: 'circle', r: 1 } }, []);
  shift(base);
  until(base, () => e.state === 'tell' && e.move === 'burst');
  until(base, () => e.state === 'open' && e.move === 'burst', { z: 1 }, 90);
  assert.equal(base.status, 'play');
  assert.ok(e.fireWeak);
  function swing(run, weapon, source, bonus, counter = false) {
    const r = structuredClone(run), foe = mother(r), h = r.hero, hp = foe.hp;
    if (source === 'brazier') assert.ok(h.litUntil > r.tick);
    else h.litUntil = 0;
    r.powers.flame = source === 'power';
    r.powers.hammer = true;
    r.charge = 1;
    if (counter) foe.doubleUntil = r.tick + 3;
    const move = record(r, weapon);
    stand(r, foe.x, foe.z + 1);
    Object.assign(h, { from: { x: h.x, y: h.y, z: h.z }, fx: 0, fz: -1, state: 'strike', move, touched: [], strikePhase: 'active' });
    const frame = { firstActive: true, events: [] };
    heroBlows(r, frame);
    const contact = frame.events.find(a => a.type === 'hit' && a.id === foe.id);
    assert.ok(contact, weapon);
    assert.equal(!!contact.double, bonus, weapon);
    assert.equal(hp - foe.hp, move.damage * (bonus ? 2 : 1), weapon);
    if (counter) assert.equal(foe.doubleUntil, 0);
  }
  swing(base, 'cut', 'brazier', true);
  swing(base, 'cut', 'power', true);
  swing(base, 'cut', 'power', true, true);
  swing(base, 'cut', 'cold', false);
  for (const move of ['whirl', 'smash', 'dawn']) swing(base, move, 'power', false);
  swing(cross, 'cut', 'power', false);
  swing(cross, 'cut', 'power', true, true);
  until(base, () => e.state !== 'open');
  assert.equal(e.fireWeak, false);
});

test('Tide: the whole rim shares the outer sea row through both bends', async t => {
  const { view } = await tideView(t);
  const { position, kind, columnZ } = view.group.getObjectByName('tide-walls').geometry.attributes;
  assert.ok(columnZ, 'missing wall column anchor');
  assert.equal(columnZ.itemSize, 1);
  assert.equal(columnZ.count, position.count);
  // The island sea is at z=-90. Read its actual Float32 rows in world space.
  function outside(cell) {
    const g = seaGrid(cell), p = g.attributes.position;
    let before = -Infinity, after = Infinity;
    for (let i = 0; i < p.count; i++) {
      if (p.getX(i) <= FIELD.west || p.getX(i) >= FIELD.east) continue;
      const z = p.getZ(i) - 90;
      if (z < FIELD.z0) before = Math.max(before, z);
      else after = Math.min(after, z);
    }
    g.dispose();
    assert.ok(before < FIELD.z0 && after >= FIELD.z0 && after - before <= cell);
    return before;
  }
  const north = outside(4);
  assert.equal(outside(10), -460);
  assert.ok(north < -460);
  const anchors = [];
  let bends = 0, front = 0, sides = 0;
  for (let i = 0; i < position.count;) {
    if (kind.getX(i) >= 2) {
      assert.equal(columnZ.getX(i++), 0, 'backing sheet stays still');
      continue;
    }
    const z = position.getZ(i), anchor = columnZ.getX(i);
    const weight = 1 - THREE.MathUtils.smoothstep(z, FIELD.z0, FIELD.z0 + 4);
    // Anchor and position round independently after the curved path is built.
    assert.ok(Math.abs(anchor - (z - (FIELD.z0 - north) * weight)) <= 3 * 2 ** -15);
    if (z === FIELD.z0) { assert.equal(anchor, north); front++; }
    else if (weight === 0) { assert.equal(anchor, z); sides++; }
    else bends++;
    const first = i;
    while (i < kind.count && kind.getX(i) === 0) i++;
    assert.ok(i > first && i < kind.count && kind.getX(i) === 1);
    assert.equal(position.getY(i - 1), 1);
    assert.equal(position.getY(i), 1);
    while (i < kind.count && kind.getX(i) === 1) i++;
    for (let j = first; j < i; j++) assert.equal(columnZ.getX(j), anchor, 'face and cap move together');
    anchors.push(anchor);
  }
  assert.ok(front && sides && bends);
  assert.equal(anchors.length, 108);
  assert.deepEqual(anchors, anchors.toReversed());
});

test('Tide: the walls share the live crest clock through lift and recovery', async t => {
  const { view } = await tideView(t), wall = view.group.getObjectByName('tide-walls');
  const { uniforms: u, vertexShader: shader } = wall.material;
  assert.ok(u.uTide === tide.uTide, 'walls missing live tide uniform');
  const crest = makeCrest({ columns: 2 }), saved = tide.uTide.value.clone();
  t.after(() => { tide.uTide.value.copy(saved); crest.geometry.dispose(); crest.material.dispose(); });
  assert.equal(crest.material.uniforms.uTide, u.uTide);
  assert.equal(shader.match(/uniform vec4 uTide;/g)?.length, 1);
  assert.ok(shader.includes('if (uTide.w > 0.)'));
  assert.ok(shader.includes('smoothstep(columnZ - band, columnZ + band, uTide.z)'));
  assert.ok(shader.includes('top = mix(top, returned, reached * settled)'));
  assert.ok(shader.includes('rimLift * smoothstep(.69, 1., share)'));
  const r = gulp(), before = structuredClone(r);
  // Supply the same levels as the stage. Exercise the clock and the ride independently.
  const clock = { ...newTide(), phase: 'low', t: TIMES.wave - 1 };
  function draw(run, at) {
    const l = levels(at);
    tide.uTide.value.set(l.ahead, l.behind, l.front, l.crest);
    view.update(run, run.story.fight, l.ahead);
    assert.deepEqual(u.uTide.value.toArray(), [l.ahead, l.behind, l.front, l.crest]);
    assert.equal(u.uWallY.value.y, Math.max(l.ahead + .4, FIELD.y + 5));
    return l;
  }
  assert.equal(draw(r, clock).crest, 0);
  tickTide(clock, [], 80);
  const wave = readTide(keepTide(clock));
  assert.equal(draw(r, wave).crest, WALL.crest);
  r.charge = 1;
  mother(r).hp = 1;
  until(r, () => r.story.fight.state === 'won', { power: true }, 90);
  const start = r.tick;
  for (const age of [0, LIFT / 2, LIFT]) {
    until(r, () => r.tick === start + age);
    draw(r, wave);
    assert.equal(wall.visible, age < LIFT);
    if (age === LIFT / 2) assert.ok(u.uFall.value > 0 && u.uFall.value < 1);
    else assert.equal(u.uFall.value, age / LIFT);
  }
  tickTide(clock, [], 959 - 79);
  assert.equal(draw(before, clock).crest, WALL.crest);
  assert.ok(wall.visible && u.uFall.value === 0);
  tickTide(clock);
  assert.equal(clock.phase, 'middle');
  assert.deepEqual(draw(before, clock), { ahead: 0, behind: 0, front: -1e4, crest: 0 });
  assert.deepEqual(draw(before, wave), levels(wave));
});
