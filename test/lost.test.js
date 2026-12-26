import assert from 'node:assert/strict';
import test from 'node:test';
import { LEVELS } from '../src/levels/index.js';
import { ROAD } from '../src/levels/isle/hearth/toys.js';
import { createRun, step } from '../src/sim.js';
import { lostPhase, WAY_HINT_BUDGET } from '../src/lost.js';
import { grounds } from '../src/levels/ground.js';
import { endMemory } from '../src/story.js';

const WAIT = 5400, bench = ROAD.to.find(p => p.name === 'bench');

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
  assert.deepEqual(events, [[WAIT, { type: 'wayHint', x: bench.x, z: bench.z, silent: false }]]);
  assert.deepEqual(JSON.parse(JSON.stringify(run.lost)), run.lost);
});

test('slow steady progress resets the clock, as does progress after the first hint', () => {
  const run = at(0, -160);
  assert.deepEqual(wait(run, WAIT * 2, tick => put(run, 0, -160 - tick / 900)), []);
  const again = at(0, -162);
  assert.equal(wait(again, WAIT).length, 1);
  assert.deepEqual(wait(again, WAIT - 300), []);
  put(again, 0, -173);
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

test('one hint tick has bounded road sampling and waits for the field, even across world revisions', t => {
  const run = at(ROAD.from.x, ROAD.from.z);
  const ground = grounds.isle, original = ground.floor, cells = new Set();
  t.mock.method(ground, 'floor', function (x, z, y, check) {
    if (check !== run) cells.add(`${x},${z}`);
    return original.call(this, x, z, y, check);
  });
  run.lost = { goal: 'hearth:bench', count: {}, ticks: WAIT - 1, best: null };
  assert.deepEqual(wait(run, 1), []);
  assert.equal(run.lost.ticks, WAIT);
  assert.ok(cells.size > 0 && cells.size <= 4 * WAY_HINT_BUDGET + 10, cells.size);
  let hints = [];
  for (let tick = 0; tick < 120 && !hints.length; tick++) {
    run.world.rev++;
    cells.clear();
    hints = wait(run, 1);
    assert.ok(cells.size <= 4 * WAY_HINT_BUDGET + 10, cells.size);
  }
  assert.equal(hints.length, 1);
  assert.equal(hints[0].type, 'wayHint');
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
