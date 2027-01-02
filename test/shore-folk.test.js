import test from 'node:test';
import assert from 'node:assert/strict';
import { createRun, readCheckpoint, step, choose } from '../src/sim.js';
import { keepIsle } from '../src/story.js';
import { floor } from '../src/levels/ground.js';
import { FIGHTS } from '../src/lab/fights.js';
import { MIREL, NIB, WHEEL } from '../src/levels/isle/shore/folk.js';
import { CHESTS } from '../src/levels/isle/shore/script.js';
import { TIMES } from '../src/levels/isle/shore/tide.js';
import { SOUNDS } from '../src/sound/effects.js';
import { belongs } from '../src/sound/places.js';

function stand(r, x, z, limit = 99, fx = 0, fz = -1) {
  const { y, id } = floor(r, x, z, limit);
  Object.assign(r.hero, { x, y, z, fx, fz, on: id, air: 0, state: 'move', stateTick: 0, vy: 0, vx: 0, vz: 0, top: y });
}
function play(r, n, input = {}) {
  const events = [];
  for (let i = 0; i < n; i++) events.push(...step(r, input));
  return events;
}
function walk(r, x, z, extra = {}) {
  const events = [], h = r.hero;
  for (let i = 0; i < 850; i++) {
    const dx = x - h.x, dz = z - h.z, dist = Math.hypot(dx, dz);
    if (dist < .1 || r.status === 'choosing') return events;
    events.push(...step(r, { x: dx / dist, z: dz / dist, ...extra }));
    if (h.state === 'fallen') break;
  }
  assert.fail(JSON.stringify({ to: [x,z], at: [h.x,h.y,h.z,h.on], tick: r.tick, state: h.state, events: events.slice(-4) }));
}
function coast() {
  const r = FIGHTS['tide-1'].setup({ seed: 7 });
  r.enemies = [];
  r.parts.meadow.done = true;
  r.story.fight = { state: 'won' };
  Object.assign(r.story.floater, { floated: true, share: 1, pose: null });
  for (const g of Object.values(r.story.groups)) g.state = 'cleared';
  stand(r, 48, -428);
  play(r, 1, { powerHeld: true });
  play(r, 2);
  assert.ok(r.lit.includes('shore'));
  assert.equal(r.story.n, 2);
  const back = play(r, 60, { powerHeld: true });
  assert.ok(back.some(e => e.type === 'memory' && e.n === 2 && e.over && e.skipped));
  assert.equal(r.part, 'shore');
  return r;
}
function reload(r) {
  const save = JSON.parse(JSON.stringify(keepIsle(r)));
  assert.ok(readCheckpoint(save));
  return createRun({ checkpoint: save });
}

test('from the bowl on foot over her back, the ledge, both ramps and the beach at middle water', () => {
  const r = coast();
  for (const [x,z] of [[48,-433.2],[33.7,-433.2],[33.7,-421.35],[45,-421.35],[-6,-421.35],[-6,-426.5],[-12,-426.5],[-12,-376],[-12,-349],[-4,-340]]) {
    const ev = walk(r, x, z, { run: true });
    assert.ok(!ev.some(e => e.type === 'fell' || e.type === 'hurt'));
  }
});

function takeWheel(r) {
  stand(r, MIREL.x + 2, MIREL.z);
  const lines = play(r, 260).filter(e => e.type === 'say').map(e => e.line);
  assert.deepEqual(lines, ['mirelPort', 'mirelWheel']);
  Object.assign(r.story.tide, { phase: 'low', t: TIMES.fall + 1 });
  stand(r, WHEEL.x, WHEEL.z);
  play(r, 2);
  assert.equal(r.story.wheel, true);
}
test('Mirel: a real ebb, no roll or sprint with the wheel, deliver once, remember help', () => {
  const r = coast();
  takeWheel(r);
  const events = play(r, 30, { z: 1, run: true, dash: true });
  assert.ok(!events.some(e => e.type === 'dash'));
  assert.ok(Math.abs(r.hero.vz - 5) < .01);
  const saved = reload(r);
  assert.ok(!saved.hero.burden && !saved.story.wheel);
  assert.ok(play(saved, 1, { dash: true }).some(e => e.type === 'dash'));
  for (const [x, z] of [[-12,-435],[-12,-375],[-41,-346]]) events.push(...walk(r, x, z, { run: true }));
  assert.equal(r.friends.mirel, 'helped');
  assert.equal(events.filter(e => e.line === 'mirelHelped').length, 1);
  assert.ok(!r.hero.burden);
  const back = reload(r);
  assert.equal(back.friends.mirel, 'helped');
  stand(back, MIREL.x, MIREL.z);
  assert.ok(!play(back, 4).some(e => e.why === 'help'));
  assert.ok(play(back, 1, { dash: true }).some(e => e.type === 'dash'));
});
test('the returning wave takes only the wheel, and the return from water gives back the roll', () => {
  const r = coast();
  takeWheel(r);
  r.story.tide.t = TIMES.wave + 100;
  const events = play(r, 155);
  assert.ok(events.some(e => e.type === 'fell' && e.water));
  assert.ok(!r.hero.burden && !r.story.wheel);
  assert.equal(r.friends.mirel, 'awake');
  assert.equal(r.hero.state, 'move');
  assert.ok(play(r, 1, { dash: true }).some(e => e.type === 'dash'));
});

test('Nib waves, hides from Dawn, and is gone after a blow even on reload. Both cues load on the shore alone', () => {
  const r = coast();
  stand(r, NIB.x, NIB.z + 1.4);
  r.charge = 1;
  const ev = play(r, 2).concat(play(r, 1, { power: true }), play(r, 55));
  assert.ok(r.story.nib.hide > r.tick);
  assert.equal(reload(r).friends.nib, 'awake');
  ev.push(...play(r, 1, { strike: true }), ...play(r, 35));
  assert.equal(reload(r).friends.nib, 'gone');
  const cues = ev.filter(e => e.type === 'nib').map(e => SOUNDS.nib.choose(e));
  assert.deepEqual(cues, ['nibWave', 'nibGone']);
  for (const name of cues) assert.ok(belongs(name, 'isle', new Set(['shore'])));
});

function open(r, k) {
  assert.equal(r.offerFrom, CHESTS[k].name);
  choose(r, 0);
  assert.ok(reload(r).story.found.includes(CHESTS[k].name));
}
test('on foot up the rigging, then through the low-water door. Only the Dawn can clear the hall', () => {
  const r = coast();
  Object.assign(r.story.tide, { phase: 'low', t: TIMES.fall + 1 });
  stand(r, -96, -431);
  walk(r, -96, -450);
  walk(r, -97.5, -451.4);
  open(r, 0);
  stand(r, -128, -432, 0);
  walk(r, -140, -432);
  play(r, 1, { strike: true });
  play(r, 55, { x: -1 });
  assert.equal(r.story.hallMist, 'standing');
  assert.ok(r.hero.x > -143);
  r.charge = 1;
  play(r, 1, { power: true });
  play(r, 60);
  walk(r, -147, -432);
  open(r, 1);
  walk(r, -128, -432);
});
test('hammer through the skylight at middle water, recover the gift and climb out on the slab', () => {
  const r = coast();
  stand(r, -135, -433);
  play(r, 2);
  play(r, 1, { strike: true });
  play(r, 65);
  assert.ok(!r.story.roofOpen);
  r.powers.hammer = true;
  play(r, 1, { strike: true });
  play(r, 100);
  assert.ok(r.story.roofOpen);
  walk(r, -135, -437.8);
  walk(r, -141, -437);
  r.charge = 1;
  play(r, 1, { power: true });
  play(r, 65);
  walk(r, -147, -432);
  open(r, 1);
  walk(r, -135, -437.8);
  walk(r, -135, -425);
  assert.ok(r.hero.y > 0);
});
test('the cabin bars the way until a spear breaks the boards', () => {
  const r = coast();
  stand(r, 128, -386, 7, 1, 0);
  play(r, 25, { x: 1 });
  assert.ok(r.hero.x < 130 && !r.story.cabinOpen);
  play(r, 1, { x: 1, strike: true, run: true });
  play(r, 45);
  assert.ok(!r.story.cabinOpen);
  play(r, 22, { x: 1, run: true });
  play(r, 1, { x: 1, run: true, strike: true });
  play(r, 50);
  assert.ok(r.story.cabinOpen);
  walk(r, 132, -386);
  open(r, 2);
});

test('a running thrust clears the shell moat in each direction', () => {
  const r = coast();
  Object.assign(r.story.tide, { phase:'low', t:TIMES.fall + 1 });
  stand(r, -59, -428);
  for (const x of [-1,1]) {
    const lip = x < 0 ? -61.6 : -68.45;
    if (x > 0) walk(r, -71.4, -428);
    walk(r, lip, -428, { run:true });
    const events = play(r, 1, { x, strike:true, run:true }).concat(play(r, 42));
    assert.ok(events.some(e => e.move === 'lunge'));
    assert.ok(x < 0 ? r.hero.x < -68 : r.hero.x > -62, String(r.hero.x));
    assert.ok(!r.hero.air && r.hero.state !== 'fallen');
  }
});

test('broken piers from the Gull to the cracked roof at middle tide with ordinary jumps', () => {
  const r = coast(), h = r.hero;
  stand(r, -88, -398, 3);
  function hop(x, z) {
    const dx = x - h.x, dz = z - h.z, n = Math.hypot(dx,dz);
    const events = play(r, 1, { jump:true, x:dx/n, z:dz/n });
    events.push(...walk(r, x, z), ...play(r, 20));
    assert.ok(!events.some(e => e.type === 'fell'));
    assert.ok(!h.air && h.y > 0, [h.x,h.y,h.z]);
  }
  walk(r, -93, -398);
  hop(-96.5, -398);
  for (let i = 0; i < 7; i++) {
    walk(r, -98.5-i*6, -398);
    hop(-102-i*6, -398);
  }
  walk(r, -137, -399.5);
  for (let i = 0; i < 4; i++) {
    hop(-137, -403-i*6);
    walk(r, -137, -405.5-i*6);
  }
  hop(-137, -427);
});
