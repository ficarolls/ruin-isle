import assert from 'node:assert/strict';
import test from 'node:test';
import { LEVELS } from '../src/levels/index.js';
import { ROAD } from '../src/levels/isle/hearth/toys.js';
import { createRun, step } from '../src/sim.js';
import { lostPhase } from '../src/lost.js';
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
  for (let i = 0; i < WAIT; i++) {
    const turn = i * Math.PI / 120;
    const hints = step(run, { x: Math.cos(turn) * .4, z: Math.sin(turn) * .4 }).filter(e => e.type === 'lost');
    if (hints.length) events.push([run.tick, ...hints]);
  }
  assert.deepEqual(events, [[WAIT, { type: 'lost', x: bench.x, z: bench.z, silent: false }]]);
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
