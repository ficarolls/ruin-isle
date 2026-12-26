import assert from 'node:assert/strict';
import test from 'node:test';
import { boxGapOf } from '../src/geometry.js';
import { roadHolds } from '../src/lab/road.js';
import { playOrder } from '../src/lab/travel.js';
import { wreck } from '../src/lab/wreck.js';
import { grounds } from '../src/levels/ground.js';
import { LEVELS } from '../src/levels/index.js';
import { ROADS } from '../src/levels/isle/hearth/village.js';
import { createRun, step } from '../src/sim.js';

const level = LEVELS.isle, data = level.toys.hearth;

function hearth(seed) {
  const run = createRun({ level: 'isle', seed });
  level.goTo(run, 'hearth', []);
  for (const c of level.colliders) if (c.gate) run.gates[c.gate] = 'open';
  return run;
}

function beforeFlight(seed) {
  const run = createRun({ level: 'isle', from: 'top', seed });
  // The bowl is lit. Enter the real memory so its return puts Tavi at the same takeoff as the whole chapter.
  run.enemies = [];
  run.lit = ['meadow'];
  run.powers.spear = true;
  run.tale.phase = 'isle';
  run.tale.memory = 1;
  run.stepName = 'free';
  run.story.bowl = 'lit';
  step(run);
  return run;
}

test('ten orders of breaking the Hearth leave a return from every reachable floor', () => {
  const failures = [], glides = [];
  for (let seed = 1; seed <= 10; seed++) {
    const run = beforeFlight(seed), result = wreck(run, 'hearth', seed);
    assert.equal(result.broken.length, data.things.length);
    if (result.stuck.length) failures.push({ seed, stuck: result.stuck.length, first: result.stuck[0] });
    const trip = playOrder(['hearth'], seed, run);
    if (!trip.won || trip.faults.length) glides.push({ seed, completed: trip.completed, faults: trip.faults });
  }
  assert.deepEqual(glides, [], 'the traveller lands, rests and opens the book with the Hearth wrecked');
  assert.deepEqual(failures, []);
});

function westChoke() {
  const [from, to] = ROADS[0].points;
  const dx = to[0] - from[0], dz = to[1] - from[1], len = Math.hypot(dx, dz);
  const walls = level.colliders.filter(c => /^house-\d+/.test(c.name));
  let best;
  for (let t = .25; t < len; t += .25) {
    const x = from[0] + t * dx / len, z = from[1] + t * dz / len, y = level.land(x, z);
    const houses = walls.filter(c => c.low <= y + 1.8 && c.high >= y);
    const side = sign => {
      for (let d = .05; d < 16; d += .05) {
        if (houses.some(c => boxGapOf(c, x - sign * d * dz / len, z + sign * d * dx / len) <= 0)) return d;
      }
      return Infinity;
    };
    const left = side(-1), right = side(1), width = left + right;
    if (Number.isFinite(width) && (!best || width < best.width)) best = { x, z, y, width };
  }
  assert.ok(best, 'found a west road cross-section with a house on both sides');
  return { x: best.x, z: best.z, y: best.y };
}

test('a planted door blocks the west road choke point and the check names door 1990', t => {
  const choke = westChoke(), road = { ...data.road, to: [...data.road.to, { name: 'forest-road-choke', ...choke }] };
  assert.deepEqual(roadHolds(hearth(1), road), { missing: [], blockers: [] });

  const door = { id: 1990, kind: 'door', ...choke };
  const planted = { ...level, toys: { ...level.toys, hearth: { ...data, things: [...data.things, door] } } };
  LEVELS.isle = grounds.isle = planted;
  t.after(() => { LEVELS.isle = grounds.isle = level; });
  const result = roadHolds(hearth(1), road);
  assert.ok(result.missing.includes('forest-road-choke'), result.missing);
  assert.deepEqual(result.blockers, [1990]);
});
