import assert from 'node:assert/strict';
import test from 'node:test';
import { kindle } from '../src/arsenal.js';
import { heightAt, world } from '../src/board.js';
import { LEVELS } from '../src/levels/index.js';
import { BOARDS, DOORS, LAMP, PLINTH, SHELLS, TOWER_SHELL, into, out } from '../src/levels/isle/hearth/shell.js';
import { ROAD } from '../src/levels/isle/hearth/toys.js';
import { HOUSES, ROADS } from '../src/levels/isle/hearth/village.js';
import { createRun, step } from '../src/sim.js';

const level = LEVELS.isle;
const gap = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
function hearth(at, y = level.land(at.x, at.z)) {
  const run = createRun({ level: 'isle' });
  level.goTo(run, 'hearth', []);
  level.setup(run, 'play');
  assert.deepEqual(run.enemies, []);
  run.tale.phase = 'isle';
  run.lit = ['meadow'];
  Object.assign(run.hero, { ...at, y, px: at.x, pz: at.z, py: y, safe: { ...at, y, support: 0 } });
  return run;
}

function walk(run, to, ticks = 180) {
  let near = false;
  for (let t = 0; t < ticks && !near; t++) {
    const d = gap(to, run.hero);
    near = d < .09;
    if (!near) step(run, { x: (to.x - run.hero.x) / d, z: (to.z - run.hero.z) / d });
    assert.deepEqual(run.enemies, []);
  }
  return near;
}

test('five lines across each staircase walk up to the landing and back down', () => {
  const stairs = SHELLS.map((s, i) => ({ ...s, frame: HOUSES[i], name: `house ${i}` }));
  stairs.push({ ...TOWER_SHELL, name: 'tower' });
  const failures = [];
  for (const { frame, stairs: treads, plinth, door, name } of stairs) {
    if (!plinth) continue;
    const lowest = treads.at(-1);
    const a0 = lowest?.a0 ?? (door?.a ?? 0) - PLINTH.width / 2;
    const a1 = lowest?.a1 ?? a0 + PLINTH.width;
    for (const fraction of [.03, .25, .5, .75, .97]) {
      const a = a0 + (a1 - a0) * fraction;
      const bottom = out(frame, a, (lowest?.f1 ?? plinth.f1) + .55);
      const top = out(frame, a, plinth.f1 - .22);
      const run = hearth(bottom), y = run.hero.y;
      const up = walk(run, top);
      if (!up || Math.abs(run.hero.y - level.land(run.hero.x, run.hero.z)) > 1e-3 || run.hero.air) {
        failures.push(`${name}, width ${fraction}, up: ${JSON.stringify(into(frame, run.hero.x, run.hero.z))}, y=${run.hero.y}`);
        continue;
      }
      const down = walk(run, bottom);
      for (let t = 0; t < 12; t++) step(run);
      if (!down || Math.abs(run.hero.y - y) > .03 || run.hero.air) {
        failures.push(`${name}, width ${fraction}, down: ${JSON.stringify(into(frame, run.hero.x, run.hero.z))}, y=${run.hero.y}, want ${y}`);
      }
    }
  }
  assert.deepEqual(failures, []);
});

test('each house roof board has an edge with less than 7.5 m to the land', () => {
  const roofs = BOARDS.slice(0, SHELLS.reduce((n, s) => n + s.boards.length, 0));
  for (const b of roofs) {
    const drops = [];
    for (let i = -10; i <= 10; i++) {
      for (const side of [-1, 1]) {
        for (const [a, s, da, ds] of [[side * b.hl, i / 10 * b.hw, side, 0], [i / 10 * b.hl, side * b.hw, 0, side]]) {
          const p = world(b.pose, a + da * .15, s + ds * .15), land = level.land(p.x, p.z);
          if (land !== null) drops.push(heightAt(b.pose, a, s) - land);
        }
      }
    }
    assert.ok(drops.some(d => d >= 0 && d < 7.5), `roof ${b.id}, least drop ${Math.min(...drops)} m`);
  }
});

test('every door blocks a walk and then opens to its own action', () => {
  for (const door of DOORS) {
    const frame = HOUSES[door.house], d = SHELLS[door.house].door;
    const start = out(frame, d.a, d.f + 1), inside = out(frame, d.a, d.f - 1);
    const run = hearth(start, d.base);
    assert.ok(!walk(run, inside, 75), `${door.name} blocks`);
    assert.ok(into(frame, run.hero.x, run.hero.z).f > d.f, `${door.name} kept the hero outside`);
    if (door.opens === 'press') step(run, { power: true });
    else {
      kindle(run, []);
      const len = gap(run.hero, LAMP);
      Object.assign(run.hero, { fx: (LAMP.x - run.hero.x) / len, fz: (LAMP.z - run.hero.z) / len });
      step(run, { strike: true });
      for (let t = 0; t < 60; t++) step(run);
    }
    assert.equal(run.gates[`door-${door.name}`], 'open', door.name);
    assert.ok(walk(run, inside), `${door.name} lets the hero through`);
  }
});

test('the Hearth has no foe at setup or along the west road', () => {
  const run = hearth(ROAD.from);
  assert.ok(walk(run, { x: 0, z: -173 }));
  assert.ok(walk(run, { x: -5, z: -175 }));
  for (const [x, z] of ROADS[0].points) assert.ok(walk(run, { x, z }, 540), `${x}, ${z}`);
  assert.deepEqual(run.enemies, []);
});
