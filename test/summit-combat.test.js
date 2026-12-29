import test from 'node:test';
import assert from 'node:assert/strict';
import { createRun, step } from '../src/sim.js';
import { shape } from '../src/arsenal.js';
import { guardianSpec } from '../src/guardian.js';
import { harm } from '../src/harm.js';
import { answerHelp, keepIsle, talePhase } from '../src/story.js';
import { nameFall } from '../src/app/book.js';
import { FIGHTS } from '../src/lab/fights.js';
import { frames, STANCE } from '../src/levels/summit/teacher.js';

const duel = (name = 'halden') => FIGHTS['summit-' + name].setup({ seed: 7 });
const reload = run => createRun({ checkpoint: keepIsle(run) });
function tell(move, gap = 2, name = 'halden') {
  const r = duel(name), [g] = r.enemies, spec = guardianSpec(g);
  Object.assign(r.hero, { x: g.x, z: g.z + gap, fx: 0, fz: -1 });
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
  const r = duel('king'), h = r.hero, events = [];
  r.friends.nib = 'awake';
  const hit = { amount: 1, way: 'blow', source: 'king' };
  h.immune = 1;
  harm(r, h, hit, events);
  h.immune = 0;
  r.cards.push('ward');
  harm(r, h, hit, events);
  assert.ok(!r.story.nib && events.some(e => e.type === 'ward'));
  h.immune = 0;
  harm(r, h, hit, events);
  assert.ok(r.story.nib && events.some(e => e.type === 'aid'));
  r.cards = [];
  const a = reload(r);
  assert.ok(a.story.nib);
  harm(a, a.hero, hit, []);
  assert.equal(a.hero.hearts, 8);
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
