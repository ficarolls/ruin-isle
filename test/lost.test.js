import assert from 'node:assert/strict';
import test from 'node:test';
import { LEVELS } from '../src/levels/index.js';
import { ROAD } from '../src/levels/isle/hearth/toys.js';
import { DOORS, DOOR_W, SHELLS, into, out } from '../src/levels/isle/hearth/shell.js';
import { HOUSES } from '../src/levels/isle/hearth/village.js';
import { createRun, step } from '../src/sim.js';
import { lostPhase } from '../src/lost.js';
import { grounds } from '../src/levels/ground.js';
import { endMemory } from '../src/story.js';

const WAIT = 5400;
// The road's first leg from the landing (round the family before the fire): a point `d` metres along it.
const [[fx, fz], [tx, tz]] = ROAD.lines[0], LEG = Math.hypot(tx - fx, tz - fz);
const along = d => ({ x: fx + (tx - fx) * d / LEG, z: fz + (tz - fz) * d / LEG });

function at(x, z) {
  const run = createRun({ level: 'isle' });
  LEVELS.isle.goTo(run, 'hearth', []);
  run.lit = ['meadow'];
  run.tale.phase = 'isle';
  run.story.landed = true;
  put(run, x, z);
  return run;
}

function put(run, x, z) {
  const y = LEVELS.isle.land(x, z);
  Object.assign(run.hero, { x, z, y, px: x, pz: z, py: y, on: 0 });
}

function wait(run, ticks, move = () => {}) {
  const events = [];
  for (let i = 0; i < ticks; i++) {
    move(++run.tick);
    lostPhase(run, events);
  }
  return events;
}

test('circling takes exactly 5400 eligible sim ticks to draw the first hint', () => {
  const run = at(ROAD.from.x, ROAD.from.z), events = [];
  assert.deepEqual(wait(run, WAIT - 240), []);
  for (let i = 0; i < 240; i++) {
    const turn = i * Math.PI / 120;
    const hints = step(run, { x: Math.cos(turn) * .25, z: Math.sin(turn) * .25 }).filter(e => e.type === 'wayHint');
    if (hints.length) events.push([run.tick, ...hints]);
  }
  assert.equal(events.length, 1);
  const [[tick, hint]] = events;
  assert.equal(tick, WAIT);
  assert.equal(hint.silent, false);
  assert.ok(Math.hypot(hint.x - along(6).x, hint.z - along(6).z) < .5, hint);
  assert.deepEqual(JSON.parse(JSON.stringify(run.lost)), run.lost);
});

test('slow steady progress resets the clock, as does progress after the first hint', () => {
  const run = at(along(0).x, along(0).z);
  assert.deepEqual(wait(run, WAIT * 2, tick => { const p = along(tick / 900); put(run, p.x, p.z); }), []);
  const again = at(ROAD.from.x, ROAD.from.z);
  assert.equal(wait(again, WAIT).length, 1);
  assert.deepEqual(wait(again, WAIT - 300), []);
  put(again, ...Object.values(along(LEG)));
  assert.deepEqual(wait(again, 600), []);
  assert.equal(again.lost.ticks, 571);
});

test('a nearby awake foe, choosing, pause, a hunt, a film and a carried hive hold the clock', () => {
  const run = at(-8, -164);
  const blocks = [
    [run, 'enemies', [{ hp: 1, state: 'move', x: -8, z: -164 }]],
    [run, 'status', 'choosing'],
    [run, 'paused', true],
    [run.tale, 'hunt', 'active'],
    [run, 'film', 'sunrise'],
    [run.story, 'hive', { state: 'carried' }]
  ];
  for (const [owner, key, value] of blocks) {
    const before = owner[key];
    owner[key] = value;
    assert.deepEqual(wait(run, WAIT), [], key);
    assert.equal(run.lost.ticks, 0, key);
    owner[key] = before;
  }
  assert.equal(wait(run, WAIT).length, 1);
});

test('after M3 the lantern still gets three hints without Flick', () => {
  const run = at(-8, -164);
  run.tale.memory = 3;
  endMemory(run, []);
  const events = wait(run, WAIT * 4);
  assert.equal(events.length, 3);
  assert.ok(events.every(e => e.silent));
  assert.equal(run.lost.count.hearth, 3);
});

test('an expiring hint samples no floor, even across world revisions', t => {
  const run = at(ROAD.from.x, ROAD.from.z);
  const floor = t.mock.method(grounds.isle, 'floor');
  wait(run, WAIT - 1);
  run.world.rev++;
  const [hint] = wait(run, 1);
  assert.equal(hint.type, 'wayHint');
  assert.equal(hint.silent, false);
  assert.ok(Math.hypot(hint.x - along(6).x, hint.z - along(6).z) < .5, hint);
  assert.equal(floor.mock.callCount(), 0);
});

test('a JSON copy at 5399 eligible ticks gives the same hints on the same ticks', () => {
  const run = at(ROAD.from.x, ROAD.from.z);
  assert.deepEqual(wait(run, WAIT - 1), []);
  const copy = JSON.parse(JSON.stringify(run));
  const ticks = [];
  for (let i = 0; i <= WAIT * 2 + 1; i++) {
    const events = wait(run, 1);
    assert.deepEqual(wait(copy, 1), events);
    assert.equal(copy.tick, run.tick);
    assert.deepEqual(copy.lost, run.lost);
    if (events.length) ticks.push(run.tick);
  }
  assert.deepEqual(ticks, [WAIT, WAIT * 2, WAIT * 3]);
});

test('the lectern hint points six metres through the book house doorway', () => {
  const { house } = DOORS.find(d => d.name === 'book'), frame = HOUSES[house], door = SHELLS[house].door;
  const start = out(frame, door.a, door.f + 5), run = at(start.x, start.z);
  run.story.kindled = true;
  const [hint] = wait(run, WAIT);
  const target = into(frame, hint.x, hint.z);
  assert.equal(run.lost.goal, 'hearth:lectern');
  assert.ok(Math.abs(target.a - door.a) < 1e-8, target.a);
  assert.ok(Math.abs(target.f - (door.f - 1)) < 1e-8, target.f);
  for (const gap of [.5, 1, 1.5, 2, 3, 4]) {
    const p = out(frame, door.a, door.f + gap);
    put(run, p.x, p.z);
    run.lost = { goal: 'hearth:lectern', best: null, ticks: WAIT - 1, count: {} };
    const [event] = wait(run, 1), to = into(frame, event.x, event.z);
    const atDoor = Math.abs(to.a - door.a) * gap / (door.f + gap - to.f);
    assert.ok(to.f < door.f && atDoor < DOOR_W / 2 - run.tuning.hero.radius, `${gap} m out: ${atDoor} m off-centre`);
  }
});

test('after the book, crossing between the nearest road ends keeps the chosen goal and the wait', () => {
  const west = ROAD.to.find(p => p.name === 'to-forest'), east = ROAD.to.find(p => p.name === 'to-cave');
  const run = at(west.x, west.z);
  run.story.kindled = run.story.book = true;
  wait(run, 1);
  assert.equal(run.lost.goal, 'hearth:to-forest');
  put(run, east.x, east.z);
  wait(run, 1);
  assert.equal(run.lost.goal, 'hearth:to-forest');
  assert.equal(run.lost.ticks, 2);
});
