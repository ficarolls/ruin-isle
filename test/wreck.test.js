import assert from 'node:assert/strict';
import test from 'node:test';
import { seeded } from '../src/cards.js';
import { roadGrid } from '../src/grid.js';
import { boxGapOf } from '../src/geometry.js';
import { roadHolds } from '../src/lab/road.js';
import { WRECK_VILLAGE, wreck, wreckedFlight } from '../src/lab/wreck.js';
import { grounds } from '../src/levels/ground.js';
import { LEVELS } from '../src/levels/index.js';
import { ROADS } from '../src/levels/isle/hearth/village.js';
import { createRun } from '../src/sim.js';

const level = LEVELS.isle, data = level.toys.hearth;

function hearth(seed) {
  const run = createRun({ level: 'isle', seed });
  level.goTo(run, 'hearth', []);
  for (const c of level.colliders) if (c.gate) run.gates[c.gate] = 'open';
  return run;
}

// Two seeds here; npm run fights runs ten (tools/wreck.mjs).
test('two orders of breaking the Hearth leave a return from every reachable floor', () => {
  const failures = [], glides = [];
  for (let seed = 1; seed <= 2; seed++) {
    const { result, trip } = seed === 1 ? wreckedFlight(seed, WRECK_VILLAGE) : { result: wreck(hearth(seed), 'hearth', seed, WRECK_VILLAGE), trip: null };
    // Every thing that breaks is broken (a load only falls when its rope is cut; a brazier only burns: the hunt's yard).
    assert.equal(result.broken.length, data.things.filter(t => !['load', 'brazier'].includes(t.kind)).length);
    if (result.stuck.length) failures.push({ seed, stuck: result.stuck.length, first: result.stuck[0] });
    if (trip && (!trip.won || trip.faults.length)) glides.push({ seed, completed: trip.completed, faults: trip.faults });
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

  const door = { id: 1990, kind: 'wallstone', ...choke };
  const planted = { ...level, toys: { ...level.toys, hearth: { ...data, things: [...data.things, door] } } };
  LEVELS.isle = grounds.isle = planted;
  t.after(() => { LEVELS.isle = grounds.isle = level; });
  const result = roadHolds(hearth(1), { ...road, to: [road.to.at(-1)] });
  assert.ok(result.missing.includes('forest-road-choke'), result.missing);
  assert.deepEqual(result.blockers, [1990]);
});


test('wreck finds a pit exposed only between the second and third breaks', t => {
  const run = hearth(1), bounds = { x0: 0, x1: 6, z0: 0, z1: 4 };
  const road = { from: { x: 0, z: 0, y: 3 }, to: [], bounds };
  const things = [0, 4].map((z, i) => ({ id: 1990 + i, kind: 'wallstone', x: 3.25, z, y: 0, hx: .45, hz: .35 }));
  // All other breaks are out of bounds. The old three-break interval missed the pit.
  things.push(...Array.from({ length: 10 }, (_, i) => ({ ...things[0], id: 2000 + i, x: 100 + i })));
  const land = (x, z) => z < .1 && x <= 2.5 || x < .1 ? 3 : z > 3.9 ? Math.max(0, 3 - x * .5) : 0;
  const patch = {
    ...level, land, colliders: [], toys: { hearth: { road, bounds, things, fields: [], water: [] } },
    walk: (x, z) => x < .1 || x > 5.9 || z < .1 || z > 3.9 ? -2 : 2,
    floor(x, z, y) {
      const top = land(x, z);
      return top > y + .5 ? null : { y: top, id: 0, move: null };
    },
    solids(r) {
      return things.filter(thing => !r.world.broken.includes(thing.id))
        .map(thing => ({ ...thing, box: true, name: `toy-${thing.id}`, low: -1, high: 7 }));
    }
  };
  LEVELS.isle = grounds.isle = patch;
  t.after(() => { LEVELS.isle = grounds.isle = level; });
  function exposesPit(seed) {
    const random = seeded(seed, 0x5eed), order = [...things];
    const pick = () => order.splice(Math.floor(random() * order.length), 1)[0].id;
    return pick() >= 2000 && pick() === 1990 && pick() === 1991;
  }
  let seed = 1;
  while (!exposesPit(seed)) seed++;

  const result = wreck(run, 'hearth', seed, bounds);
  assert.deepEqual(result.broken.slice(1, 3), [1990, 1991]);
  assert.ok(result.stuck.some(p => p.after === 1990 && p.y === 0), result.stuck);
  const grid = roadGrid(run, bounds), home = grid.stand(road.from);
  const back = grid.flood(home, true);
  assert.ok(grid.flood(home, false).queue.every(k => back.seen[k]), 'the finished wreck has no trap');
});
