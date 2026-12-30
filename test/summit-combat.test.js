import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRun, step } from '../src/sim.js';
import { SOUNDS } from '../src/sound/effects.js';
import { createInspector } from '../src/lab/inspect.js';
import { shape } from '../src/arsenal.js';
import { targetable } from '../src/blows.js';
import { guardianSpec, movesFor } from '../src/guardian.js';
import { harm } from '../src/harm.js';
import { answerHelp, keepIsle, talePhase } from '../src/story.js';
import { nameFall } from '../src/app/book.js';
import { FIGHTS, kingAtRange } from '../src/lab/fights.js';
import { Vector3 } from 'three';
import { createCamera } from '../src/camera.js';
import { LEVELS } from '../src/levels/index.js';
import { eyeFor } from '../src/view/stages/isle/camera.js';
import { vista } from '../src/view/stages/summit/bridge.js';
import { frames, STANCE } from '../src/levels/summit/teacher.js';
import { keeperPose } from '../src/view/stages/summit/duel.js';

test('summitView Halden shows the actual weapon on every frame of each sequence', () => {
  const r = duel(), [g] = r.enemies;
  const file = readFileSync(new URL('../public/keeper.glb', import.meta.url));
  const gltf = JSON.parse(file.subarray(20, 20 + file.readUInt32LE(12)).toString());
  const { blows } = gltf.scenes[0].extras.keeper;
  for (const move of ['pair', 'exchange', 'rush', 'plunge', 'dawn']) {
    g.move = move;
    const { total, marks } = frames(r, g, 1);
    for (let stateTick = 0; stateTick < total; stateTick++) {
      g.stateTick = stateTick;
      const pose = keeperPose(r, g, blows);
      assert.equal(pose.weapon, g.path[Math.max(stateTick, STANCE)].weapon);
      assert.ok(pose.at >= 0 && pose.at <= 1);
    }
    for (const mark of marks.filter(m => !m.follow)) {
      g.stateTick = mark.total;
      const { clip, at } = keeperPose(r, g, blows);
      assert.equal(clip.toLowerCase(), mark.move === 'plunge' ? 'plungeland' : mark.move);
      assert.equal(at, blows[clip].hit);
    }
  }
});

const duel = (name = 'halden') => FIGHTS['summit-' + name].setup({ seed: 7 });
const reload = run => createRun({ checkpoint: keepIsle(run) });
function tell(move, gap = 2, name = 'halden', points) {
  const r = duel(name), [g] = r.enemies, spec = guardianSpec(g);
  Object.assign(r.hero, { x: g.x, z: g.z + gap, fx: 0, fz: -1 });
  if (points) {
    const [x, z, gx, gz] = points;
    Object.assign(r.hero, { x, z, fx: gx - x, fz: gz - z });
    const d = Math.hypot(r.hero.fx, r.hero.fz);
    r.hero.fx /= d;
    r.hero.fz /= d;
    Object.assign(g, { x: gx, z: gz });
  }
  g.calm = 0;
  const pick = spec.pick;
  try {
    spec.pick = () => move;
    step(r);
  } finally {
    if (pick) spec.pick = pick;
    else delete spec.pick;
  }
  assert.equal(g.move, move);
  return r;
}
function until(r, tick, input = {}) {
  const events = [];
  for (let i = 0; r.tick < tick && i < 500; i++) events.push(...step(r, input));
  assert.equal(r.tick, tick);
  return events;
}

test('teacherEveryTickAndShape', () => {
  const v = createRun({ level: 'vigil' });
  v.enemies = [];
  Object.assign(v.hero, { x: 0, z: 60, fx: 0, fz: -1 });
  const r = duel(), [g] = r.enemies;
  Object.assign(g, { x: 0, z: -53, fx: 0, fz: -1, move: 'exchange' });
  const { marks } = frames(r, g, 77);
  const seen = [];
  for (let t = 1; t <= 130; t++) {
    step(v, { strike: [1, 21, 41, 78].includes(t), weapon: t === 41 ? 'spear' : t === 78 ? 'hammer' : null });
    const h = v.hero, m = marks.find(mark => mark.total === t - 1 + STANCE);
    assert.equal(!!m, h.strikePhase === 'active', 'tick ' + t);
    if (!m) continue;
    assert.equal(m.move, h.move.name);
    assert.equal(m.cast, 77);
    const expected = shape(v, h.move, h, h.from);
    expected.z -= 113;
    for (const [key, value] of Object.entries(expected)) {
      if (typeof value === 'number') assert.ok(Math.abs(m[key] - value) < 1e-8, t + ' ' + key);
      else assert.equal(m[key], value);
    }
    seen.push(t);
  }
  assert.equal(seen.length, 34);
  assert.ok(STANCE >= 30);
  g.z = -63;
  g.move = 'rush';
  const edge = frames(r, g, 78).marks.at(-1);
  assert.ok(edge.length < 2 && g.path[edge.total].z > -65);
  const p = tell('plunge', 5);
  assert.equal(p.marks.length, 1);
  const landing = p.marks[0].due;
  until(p, landing);
  p.hero.z = -58;
  until(p, landing + 2);
  assert.equal(p.hero.hearts, 9);
});

test('counterStopsChain', () => {
  for (const help of [false, true]) {
    const r = tell('exchange'), [g] = r.enemies;
    r.help = help;
    const first = g.moveTick + STANCE + 5;
    assert.equal(r.marks[0].due, first);
    const glint = first - (help ? 18 : 12);
    assert.ok(!until(r, glint - 1).some(e => e.type === 'glint'));
    assert.equal(step(r).filter(e => e.type === 'glint').length, 1);
    until(r, first - (help ? 13 : 6));
    step(r, { strike: true });
    assert.ok(until(r, first).some(e => e.type === 'counter'));
    assert.equal(g.stateTicks, r.tuning.tavi.counter.open);
    assert.equal(r.marks.length, 0);
    assert.equal(r.hero.hearts, 9);
  }
  for (const offset of [0, 1]) {
    const r = tell('pair'), due = r.marks[0].due;
    const events = until(r, due + offset - 1);
    events.push(...step(r, { strike: true }), ...until(r, due + 6));
    assert.equal(events.filter(e => e.type === 'glint').length, 1);
    assert.equal(events.filter(e => e.type === 'contactEnd').length, 1);
    assert.ok(!events.some(e => e.type === 'counter'));
    assert.equal(r.hero.hearts, 8);
  }
});

test('smokeDawnAndEmptyCharge', () => {
  const r = tell('smoke', 3, 'king'), [g] = r.enemies;
  step(r, { power: true });
  const events = until(r, 30);
  assert.ok(events.some(e => e.type === 'kneel'));
  assert.equal(g.stateTicks, 120);
  assert.equal(r.marks.length, 0);
  const a = tell('smoke', 3, 'king');
  a.charge = 0;
  until(a, 55, { z: 1 });
  until(a, 115);
  assert.equal(a.hero.hearts, 9);
  assert.equal(a.enemies[0].state, 'open');
});

test('nibOnceAcrossReload', () => {
  for (const name of ['king', 'halden']) {
    const r = duel(name), h = r.hero, events = [];
    r.friends.nib = 'awake';
    const hit = { amount: 1, way: 'blow', source: name };
    h.immune = 1;
    harm(r, h, hit, events);
    h.immune = 0;
    r.cards.push('ward');
    harm(r, h, hit, events);
    assert.ok(!r.story.nib && events.some(e => e.type === 'ward'));
    assert.ok(!events.some(e => e.type === 'aid'));
    h.immune = 0;
    harm(r, h, hit, events);
    assert.equal(h.hearts, 9);
    assert.deepEqual(events.filter(e => e.type === 'aid').map(e => e.name), ['nib']);
    r.cards = [];
    const a = reload(r), after = [];
    assert.ok(a.story.nib);
    harm(a, a.hero, hit, after);
    assert.equal(a.hero.hearts, 8);
    assert.ok(!after.some(e => e.type === 'aid'));
  }
});

test('defeatBookRetryHelp', () => {
  for (const guard of ['king', 'halden']) {
    let r = duel(guard);
    for (let i = 1; i <= 7; i++) {
      r.hero.hearts = 1;
      let count = 0;
      while (r.status === 'play' && count++ < 600) step(r);
      assert.equal(r.status, 'down');
      assert.equal(nameFall({ by: r.lastHit.type, run: r }), guard === 'king' ? 'king' : 'teacher');
      count = 0;
      while (r.status === 'down' && count++ < 180) step(r);
      assert.ok(count < 180 && r.hero.hearts === 9 && r.charge === 1);
      assert.equal(!!r.tale.offer, i === 4 || i === 7);
      if (r.tale.offer) {
        r = reload(r);
        assert.equal(r.tale.offer.guard, guard);
        answerHelp(r, i === 7);
      }
    }
    r = reload(r);
    assert.ok(r.help && r.hero.maxHearts === 11);
    talePhase(r, [{ type: 'awake', name: guard }]);
    assert.ok(!r.help && r.hero.maxHearts === 9 && !r.tale.fights[guard]);
  }
});

test('kingAnswersNoTheft', () => {
  const { run, inspector } = kingAtRange(), [king] = run.enemies;
  assert.equal(run.tick, 1307);
  assert.equal(king.move, 'rush');
  assert.equal(run.hero.hearts, 7);
  assert.deepEqual(inspector.faults, []);
  const { fx, fz, to, from } = king;
  const mark = run.marks[0], length = Math.hypot(to.x - from.x, to.z - from.z) + run.tuning.shadow.rush.claw;
  assert.ok(Math.abs(mark.length - length) < 1e-8 && Math.abs(length - 6) < 1e-8);
  for (const input of [{}, { x: fx, z: fz }, { x: -fz, z: fx }, { x: fz, z: -fx }]) {
    const a = structuredClone(run), [g] = a.enemies;
    for (let t = 1; t <= 48; t++) {
      const events = step(a, input);
      assert.equal(!!g.airy, t >= 39 && t < 48);
      assert.equal(targetable(g), !g.airy);
      assert.equal(events.some(e => e.type === 'strike' && e.cast === mark.cast), t === 48);
      if (t < 48) assert.equal(a.hero.hearts, 7);
    }
    assert.ok(Math.hypot(g.x - to.x, g.z - to.z) < 1e-8);
    assert.equal(a.hero.hearts, input.x === undefined ? 5 : 7);
    assert.deepEqual(a.powers, run.powers);
  }
  // Same approach and sword, but only an active tick on a solid body can charge Dawn.
  for (const start of [33, 35, 43]) {
    const a = structuredClone(run), before = a.charge, hits = [];
    for (let t = 1; t <= 48; t++) {
      const events = step(a, { x: t <= (start === 43 ? 5 : 23) ? -fx : 0, z: t <= (start === 43 ? 5 : 23) ? -fz : 0, strike: t === start });
      for (const e of events) if (e.type === 'hit') hits.push(t);
    }
    assert.deepEqual(hits, start === 35 ? [] : [start + 5]);
    assert.equal(a.charge > before, start !== 35);
  }
  for (const interrupt of [false, true]) {
    const a = structuredClone(run), [g] = a.enemies;
    a.charge = 1;
    if (interrupt) g.hp = g.maxHp / 3 + 1;
    until(a, run.tick + 16);
    step(a, { power: true });
    assert.ok(until(a, run.tick + 41).some(e => e.type === 'hit' && e.move === 'dawn' && e.damage > 0));
    assert.equal(g.airy, !interrupt);
    assert.equal(g.state === 'shift', interrupt);
    assert.equal(a.marks.length, interrupt ? 0 : 1);
    until(a, run.tick + 48);
    assert.equal(a.hero.hearts, interrupt ? 7 : 5);
  }
  const edge = { ...king, x: 12, z: 0, fx: 1, fz: 0, aim: { x: 20, z: 0 } };
  const clipped = guardianSpec(king).mark(run, edge);
  assert.ok(edge.to.x + king.radius <= 15 + 1e-8);
  assert.ok(Math.abs(clipped.length - (edge.to.x - edge.x + 2.6)) < 1e-8);
});

test('Halden steps through a parry at either rim and yields the overlap himself', () => {
  for (const point of [[-12.984, -52.841, -12.379, -53.24], [12.974, -57.735, 12.369, -57.034]]) {
    for (const press of [28, 32]) {
      const r = tell('exchange', 0, 'halden', point), [g] = r.enemies;
      const t = g.moveTick;
      until(r, t + press - 1);
      step(r, { strike: true });
      const events = until(r, t + 35);
      assert.ok(events.some(e => e.type === 'counter'));
      assert.ok(!g.passHero && targetable(g));
      assert.ok(Math.hypot(g.x - r.hero.x, g.z - r.hero.z) >= .7 - 1e-8);
      until(r, t + 60);
      assert.ok(!r.hero.air && Math.abs(r.hero.x - point[0]) < .001);
    }
    for (const mode of ['step', 'roll', 'jump']) {
      const a = tell('exchange', 0, 'halden', point);
      const [e] = a.enemies;
      if (mode === 'step') until(a, 37, { x: e.fz, z: -e.fx });
      else {
        until(a, 24);
        step(a, { x: -e.fx, z: -e.fz, dash: mode === 'roll', jump: mode === 'jump' });
        until(a, 37);
      }
      if (mode === 'roll') assert.equal(a.hero.hearts, 9);
      if (mode === 'step') assert.ok(!a.hero.air);
      if (mode === 'jump') assert.ok(a.hero.air);
    }
  }
});
test('A spent lunge cannot ferry Tavi to the edge or into the hammer', () => {
  for (const point of [[8.865, -54.8, 6.877, -54.796], [6.279, -51.642, 4.971, -51.642]]) {
    const r = tell('exchange', 0, 'halden', point), [e] = r.enemies;
    const events = until(r, 76);
    assert.ok(events.some(a => a.type === 'contactEnd' && a.swing === 2));
    assert.ok(r.hero.immune);
    const x = r.hero.x;
    until(r, 125);
    assert.equal(r.hero.x, x);
    assert.ok(!r.hero.air && r.hero.hearts === 8 && !e.passHero);
  }
  for (const state of ['shift', 'awake', 'down']) {
    const r = tell('exchange', .72), [g] = r.enemies;
    until(r, 31);
    assert.ok(g.passHero && targetable(g));
    if (state === 'down') r.hero.hearts = 0;
    else {
      if (state === 'awake') g.part = 2;
      const events = [];
      harm(r, g, { amount: 1e6, by: 'hero', way: 'blow', move: 'dawn' }, events);
      assert.equal(g.state, state);
    }
    until(r, r.tick + 1);
    assert.ok(!g.passHero, state);
    if (state === 'down') {
      until(r, r.tick + r.tuning.stage.retry);
      assert.ok(!r.enemies[0].passHero && r.hero.hearts === 9);
    }
  }
});

test('Only rolling through Dawn earns M3 in its normal opening', () => {
  for (const answer of ['roll', 'outside', 'hit', 'ward', 'nib', 'immune', 'rest']) {
    const r = tell('dawn', 4), h = r.hero, [g] = r.enemies;
    g.part = 2;
    g.hp = g.maxHp / 3;
    r.charge = 0;
    if (answer === 'ward') r.cards.push('ward');
    if (answer === 'nib') r.friends.nib = 'awake';
    if (answer === 'rest') g.moves = 2;
    until(r, 43);
    if (answer === 'immune') h.immune = 30;
    if (answer === 'outside') h.x = 12.5;
    if (['roll', 'immune', 'rest'].includes(answer)) step(r, { dash: true, z: -1 });
    const events = until(r, 88);
    if (answer === 'ward') assert.ok(events.some(e => e.type === 'ward'));
    if (answer === 'nib') assert.ok(r.story.nib);
    if (answer === 'hit') assert.equal(h.hearts, 7);
    assert.equal(g.stateTicks, answer === 'rest' ? 36 : 32);
    if (answer !== 'roll') {
      assert.equal(g.state, 'open', answer);
      continue;
    }
    assert.equal(g.state, 'stun');
    assert.ok(Math.hypot(g.x - h.x, g.z - h.z) < 1);
    step(r);
    const attacks = step(r, { strike: true });
    assert.equal(h.move.name, 'finish');
    assert.ok(!attacks.some(e => e.type === 'hit'));
    attacks.push(...until(r, 173));
    assert.deepEqual(attacks.filter(e => e.type === 'hit').map(e => e.move), ['finish']);
    assert.equal(r.charge, 1);
    assert.equal(h.hearts, 9);
    assert.ok(!attacks.some(e => e.type === 'tell' || e.type === 'glint'));
    assert.equal(g.state, 'move');
    assert.equal(h.state, 'strike');
    const before = h.x;
    assert.ok(!step(r, { x: 1 }).some(e => e.type === 'tell'));
    assert.equal(h.state, 'move');
    assert.ok(h.x > before);
    assert.ok(step(r, { strike: true }).some(e => e.type === 'tell'));
    assert.notEqual(h.move?.name, 'finish');
    harm(r, h, { amount: 1, way: 'blow', source: 'halden' }, []);
    assert.equal(h.hearts, 8);
  }
});

test('Halden waits only for his own finish and never carries it into retry or letting go', () => {
  for (const branch of ['other', 'retry', 'win', 'again']) {
    const r = tell('dawn', 4), [g] = r.enemies;
    Object.assign(g, { part: 2, hp: branch === 'win' ? 100 : g.maxHp / 3 });
    until(r, 43);
    step(r, { dash: true, z: -1 });
    until(r, 89);
    step(r, { strike: true });
    assert.equal(r.hero.finishId, g.id);
    if (branch === 'other') r.hero.finishId++;
    const events = until(r, 96);
    assert.equal(events.filter(e => e.type === 'finish').length, 1);
    if (branch === 'win') {
      assert.equal(r.stepName, 'let');
      assert.equal(r.freeze, 0);
      assert.equal(r.hero.state, 'move');
      assert.equal(r.hero.move, null);
      assert.equal(r.hero.finishId, null);
      assert.equal(reload(r).stepName, 'let');
      step(r, { strike: true });
      assert.equal(r.story.age, 1);
      assert.equal(r.story.n, 0);
      continue;
    }
    if (branch === 'other') {
      assert.ok(until(r, 120).some(e => e.type === 'tell'));
      continue;
    }
    until(r, 120);
    assert.equal(g.state, 'move');
    assert.equal(g.calm, 122);
    if (branch === 'retry') {
      r.hero.hearts = 0;
      until(r, 121);
      assert.equal(r.status, 'down');
      until(r, 121 + r.tuning.stage.retry);
      assert.notEqual(r.enemies[0], g);
      assert.equal(r.enemies[0].calm, r.tick + 60);
      assert.equal(r.hero.state, 'move');
      assert.ok(until(r, r.tick + 60).some(e => e.type === 'tell'));
    } else {
      const presses = until(r, 174, { strike: true });
      assert.ok(!presses.some(e => ['tell', 'glint', 'finish'].includes(e.type)));
      assert.equal(g.hp, 440);
      assert.ok(step(r).some(e => e.type === 'tell'));
    }
  }
});

test('One audible strike per swing, including a miss, a late contact and a broken series', () => {
  const strikes = events => events.filter(e => e.type === 'strike');
  const audible = events => strikes(events).filter(e => SOUNDS.strike.choose(e).length);
  for (const miss of [true, false]) {
    const r = duel(), [g] = r.enemies, inspector = createInspector(r), events = [];
    Object.assign(r.hero, { x: g.x, z: g.z + 7, fx: 0, fz: -1 });
    for (let i = 0; i < 118; i++) {
      const batch = step(r, miss ? { x: 1 } : {});
      inspector.look(batch);
      events.push(...batch);
    }
    assert.deepEqual(inspector.faults, []);
    assert.equal(inspector.seen['guardian:rush'], 1);
    assert.equal(strikes(events).length, miss ? 18 : 5);
    assert.equal(events.filter(e => e.type === 'contactEnd').length, miss ? 0 : 1);
    assert.equal(r.hero.hearts, miss ? 9 : 7);
    assert.equal(audible(events).length, 1);
    assert.equal(SOUNDS.strike.choose(audible(events)[0]), 'strikeWarden');
    assert.ok(!('follow' in strikes(events)[0]));
    for (const e of strikes(events).slice(1)) {
      assert.equal(e.follow, true);
      assert.deepEqual(SOUNDS.strike.choose(e), []);
    }
  }
  const combo = tell('exchange');
  const attacks = until(combo, 126, { x: 1 });
  assert.equal(audible(attacks).length, 4);
  const stopped = tell('exchange');
  until(stopped, 30);
  step(stopped, { strike: true });
  const cut = until(stopped, 90);
  assert.ok(cut.some(e => e.type === 'counter'));
  assert.equal(audible(cut).length, 1);
  const king = tell('pillars', 5, 'king');
  const pillars = strikes(until(king, 124));
  assert.equal(audible(pillars).length, 4);
  assert.ok(pillars.every(e => !('follow' in e)));
});

test('Halden shows the actual opening weapon and leaves the native close choices intact', () => {
  const r = duel(), [g] = r.enemies, spec = guardianSpec(g);
  assert.equal(spec.rest, 36);
  assert.equal(spec.tire, 3);
  assert.equal(spec.vulnerable, 1.5);
  for (const part of [0, 1, 2]) {
    g.part = part;
    assert.deepEqual(movesFor(r, g, .71), spec.parts[part].moves);
    assert.ok(movesFor(r, g, 7).includes('rush'));
    assert.ok(!movesFor(r, g, 7.01).includes('rush'));
    g.last = 'rush';
    assert.ok(!movesFor(r, g, .71).includes('rush'));
    g.last = null;
  }
  for (const [move, weapon] of [['pair', 'sword'], ['exchange', 'sword'], ['rush', 'spear'], ['plunge', 'hammer']]) {
    const a = tell(move, .71), [e] = a.enemies;
    for (const mark of a.marks.filter(m => m.move === 'lunge')) {
      assert.equal(mark.amount, 2);
      assert.equal(mark.glintColor, 'white');
      const pose = e.path[mark.total];
      assert.ok(Math.abs(mark.length - Math.hypot(pose.x - mark.x, pose.z - mark.z) - pose.tip) < 1e-6);
    }
    for (let i = 0; i < STANCE; i++) {
      assert.equal(e.weapon, weapon);
      step(a);
    }
  }
});

test('Only two completed counters in the second part prompt one hammer, with a fresh count after retry', () => {
  const r = duel(), [e] = r.enemies;
  const wait = n => { for (let i = 0; i < n; i++) step(r); };
  const answer = () => {
    step(r, { strike: true });
    wait(32);
    step(r, { jump: true, jumpHeld: true });
    wait(4);
    step(r, { strike: true });
    wait(45);
  };
  until(r, 60, { z: -1 });
  for (let i = 0; i < 5; i++) {
    assert.equal(e.move, i % 2 ? 'rush' : 'pair');
    wait(i ? 17 : 29);
    answer();
    assert.equal(e.parries, undefined);
  }
  wait(83);
  assert.equal(e.part, 1);
  answer();
  assert.equal(e.parries, 1);
  const retry = structuredClone(r);
  retry.hero.hearts = 0;
  step(retry);
  until(retry, retry.tick + retry.tuning.stage.retry);
  assert.equal(retry.enemies[0].part, 0);
  assert.equal(retry.enemies[0].parries, undefined);
  assert.ok(!retry.enemies[0].answered);
  wait(17);
  assert.equal(e.parries, 1);
  answer();
  assert.equal(e.parries, 2);
  assert.equal(e.move, 'plunge');
  assert.equal(e.weapon, 'hammer');
  assert.equal(e.moveTick, 791);
  assert.equal(guardianSpec(e).pick(r, e), null);
  assert.equal(r.hero.hearts, 9);
  harm(r, e, { amount: 1e6, by: 'hero', way: 'blow', move: 'dawn' }, []);
  until(r, r.tick + 1);
  assert.equal(e.state, 'shift');
  assert.ok(!e.answered && !e.parries);
});

test('a victory on the rim lands the hero before the lantern or the gifts', () => {
  let inspector;
  const tick = (r, input) => {
    const events = step(r, input);
    inspector.look(events);
    assert.ok(!events.some(e => ['land', 'back', 'hurt', 'fell'].includes(e.type)));
  };
  const hold = r => {
    tick(r);
    for (let i = 0; i < 60; i++) tick(r, { power: !i, powerHeld: true });
  };
  for (const guard of ['king', 'halden']) for (const pose of ['standing', 'jump', 'fall', 'occupied', 'outside']) {
    const r = duel(guard), [g] = r.enemies, h = r.hero, king = guard === 'king';
    const x = king ? 15.38 : 13.38, z = king ? 2 : -53.9, y = king ? 0 : 18;
    const standing = pose === 'standing', jump = pose === 'jump';
    const safe = { x: x - 2, y, z, support: 0 };
    Object.assign(h, { hearts: 1, x: standing ? safe.x : x, z, y: y + (standing ? 0 : jump ? 1 : -.3),
      air: standing ? 0 : 2, vy: standing ? 0 : jump ? 3 : -3, safe });
    if (pose === 'occupied') Object.assign(g, { x: safe.x, z: safe.z });
    if (!standing) Object.assign(h, { vx: 4, vz: -1, airDash: true, leap: true, glideSpeed: 5 });
    if (pose === 'outside') h.safe = { x: 0, z: king ? 19 : -50, y, support: 0 };
    if (pose === 'outside') Object.assign(g, { x: 0, z: king ? 3 : -53 });
    const rig = createCamera();
    rig.resize(390, 844);
    rig.place(eyeFor(LEVELS.summit, [{ vista }]), LEVELS.summit.land);
    rig.reset(h);
    rig.update(r, h.x, h.y, h.z, 1 / 60, false);
    g.part = 2;
    harm(r, g, { amount: 1e6, by: 'hero', way: 'blow', move: 'dawn' }, []);
    assert.equal(g.state, 'awake');
    const charge = r.charge, powers = { ...r.powers }, warp = h.warp;
    inspector = createInspector(r);
    tick(r);
    assert.equal(r.stepName, king ? 'lantern' : 'let');
    assert.equal(h.air, 0, guard + ' ' + pose);
    assert.equal(h.on, 0);
    assert.equal(h.y, y);
    assert.equal(LEVELS.summit.land(h.x, h.z), h.y);
    rig.update(r, h.x, h.y, h.z, 1 / 60, false);
    rig.camera.updateMatrixWorld();
    const chest = new Vector3(h.x, h.y + 1, h.z).project(rig.camera);
    assert.ok(Math.abs(chest.x) < .8 && Math.abs(chest.y) < .8 && Math.abs(chest.z) < 1, pose);
    assert.equal(h.hearts, 1);
    assert.equal(r.charge, charge);
    assert.deepEqual(r.powers, powers);
    assert.equal(r.story.n, 0);
    assert.ok(Math.hypot(h.x - g.x, h.z - g.z) >= g.radius + r.tuning.hero.radius);
    assert.deepEqual([h.px, h.py, h.pz], [h.x, h.y, h.z]);
    assert.equal(h.warp, standing ? warp : r.tick);
    assert.deepEqual([h.vx, h.vy, h.vz, h.glideSpeed, h.airDash, h.leap, h.cloak], [0, 0, 0, 0, false, false, 0]);
    if (pose === 'outside') assert.equal(h.z, king ? 3 : -53);
    else if (pose !== 'occupied') assert.deepEqual([h.x, h.z], [safe.x, safe.z]);
    const loaded = reload(r);
    assert.equal(loaded.stepName, r.stepName);
    assert.equal(loaded.hero.air, 0);
    assert.equal(loaded.hero.hearts, 9);
    assert.equal(LEVELS.summit.land(loaded.hero.x, loaded.hero.z), loaded.hero.y);
    hold(r);
    if (king) {
      assert.equal(r.stepName, 'crown');
      if (jump) for (let i = 0; i < 840; i++) tick(r);
      else hold(r);
      assert.equal(r.stepName, 'ascent');
      const before = h.z;
      for (let i = 0; i < 10; i++) tick(r, { z: -1 });
      assert.ok(h.z < before);
      for (let i = 0; i < 180; i++) tick(r);
      assert.equal(r.stepName, 'ascent');
      assert.equal(r.status, 'play');
    } else assert.equal(r.story.n, 1);
    assert.equal(h.hearts, 1);
    assert.equal(h.air, 0);
    assert.deepEqual(inspector.faults, []);
  }
});

test('a real cut can win after a push off the slab and before the fall', () => {
  for (const guard of ['king', 'halden']) {
    const r = duel(guard), [g] = r.enemies, h = r.hero, king = guard === 'king';
    // A displacement at the end of parts: no support now, air starts on the next hero phase.
    const x = king ? 15.38 : 13.38, z = king ? 2 : -53.9;
    Object.assign(h, { x, z, fx: -1, fz: 0, hearts: 1, safe: { x: x - 2, z, y: h.y, support: 0 } });
    Object.assign(g, { x: x - (king ? 2.55 : 1.55), z, fx: 1, fz: 0, hp: 1, part: 2 });
    const inspector = createInspector(r);
    for (let i = 0; i < 6; i++) {
      const events = step(r, { strike: i === 0 });
      inspector.look(events);
      if (i === 4) assert.ok(h.air && !h.warp);
      if (i === 5) assert.deepEqual(events.filter(e => ['hit', 'awake', 'fightWon'].includes(e.type)).map(e => e.type),
        ['hit', 'awake', 'fightWon']);
    }
    assert.equal(r.stepName, king ? 'lantern' : 'let');
    assert.equal(h.warp, 6);
    assert.equal(h.air, 0);
    assert.equal(h.hearts, 1);
    assert.equal(LEVELS.summit.land(h.x, h.z), h.y);
    assert.deepEqual(inspector.faults, []);
  }
});
