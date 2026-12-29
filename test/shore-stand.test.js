import assert from 'node:assert/strict';
import test from 'node:test';
import { BOTS, newMemory } from '../src/lab/bots.js';
import { REACTION } from '../src/lab/dodge.js';
import { FIGHTS } from '../src/lab/fights.js';
import { floor, grounds, STEP_UP } from '../src/levels/ground.js';
import { CENTER } from '../src/levels/isle/shore/narrow.js';
import { RAIN } from '../src/levels/isle/shore/mouth.js';

// One stride outside a warning, facing the spot where the guardian will be open.
function approach(move, offset, shape, hits) {
  const run = FIGHTS['tide-1'].setup({ seed: 7 });
  const enemy = run.enemies.find(e => e.guard === 'tide');
  Object.assign(enemy, { state: 'tell', move, stand: { ...CENTER } });
  Object.assign(run.hero, { x: CENTER.x, z: CENTER.z + offset, y: -9 });
  run.marks = hits.map(total => ({
    ...CENTER, low: -10, high: -7, ...shape, enemyId: enemy.id, cast: 1, glint: 'violet',
    total, t: REACTION, due: run.tick + total - REACTION
  }));
  const memory = newMemory(7);
  memory.tookAt = run.tick;
  return { run, enemy, memory, walk: () => BOTS.careful(run, memory).z };
}

const cross = () => approach('cross', 2.93, {
  kind: 'line', fx: 1, fz: 0, x: CENTER.x - 6, length: 12, width: 2.5
}, [70]);

test('stand: remain outside a noticed crossing, free to walk away and return after impact', () => {
  const { run, enemy, walk } = cross();
  const [mark] = run.marks;
  mark.t = REACTION - 1;
  assert.equal(walk(), -1);
  mark.t++;
  assert.equal(walk(), 0);
  enemy.stand.z = CENTER.z + 5;
  assert.equal(walk(), 1);
  enemy.stand.z = CENTER.z;
  mark.done = true;
  assert.equal(walk(), -1);
});

test('stand: a missed signal stays missed without another random draw', () => {
  const { run, memory } = cross();
  const [mark] = run.marks;
  memory.noticed[mark.cast] = -1;
  mark.t = mark.total - 1;
  const before = memory.random;
  assert.equal(BOTS.skilled(run, memory).z, -1);
  assert.equal(memory.random, before);
});

test('stand: wait through all three drops of one rain, then move immediately', () => {
  const { run, walk } = approach('rain', 1.83, { kind: 'circle', r: 1.4 }, RAIN);
  for (let tick = REACTION; tick <= RAIN.at(-1); tick++) {
    for (const mark of run.marks) {
      mark.t = tick;
      mark.done = tick >= mark.total;
    }
    assert.equal(walk(), tick < RAIN.at(-1) ? 0 : -1, 'tick ' + tick);
    run.tick++;
  }
});

function ramp() {
  const scene = approach('wave', 3.232, {
    kind: 'line', fx: 0, fz: 1, length: 40, width: 6, high: -8.65, jump: true
  }, [64]);
  scene.run.story.fight.closed = 1;
  const h = scene.run.hero;
  h.y = floor(scene.run, h.x, h.z, -8).y;
  assert.ok(h.y > scene.run.marks[0].high);
  return scene;
}

test('stand: the next step down the wreck ramp would enter the low wave', () => {
  const { run, walk } = ramp();
  assert.equal(walk(), 0);
  run.marks[0].done = true;
  assert.equal(walk(), -1);
});

test('stand: a jump or vertical motion keeps the current height', () => {
  const { run, walk } = ramp();
  run.hero.air = 1;
  assert.equal(walk(), -1);
  Object.assign(run.hero, { air: 0, vy: -1 });
  assert.equal(walk(), -1);
});

test('stand: follow a step down but not a distant floor or gap', t => {
  const { run, walk } = ramp();
  const support = t.mock.method(grounds.isle, 'floor', () => ({ y: run.hero.y - 2 }));
  assert.equal(walk(), -1);
  support.mock.mockImplementation(() => null);
  assert.equal(walk(), -1);
  support.mock.mockImplementation(() => ({ y: run.hero.y - STEP_UP }));
  assert.equal(walk(), 0);
});
