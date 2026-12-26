import assert from 'node:assert/strict';
import test from 'node:test';
import { LEVELS } from '../src/levels/index.js';
import { createRun, step } from '../src/sim.js';

// The first glide let go high: once 6 m fallen with the cloak shut, Flick shouts that it opens again; holding jump
// again in the air opens it (keys and touch both send jumpHeld).
test('a glide let go high is taught once, and a new hold of jump opens the cloak again', () => {
  const level = LEVELS.isle, run = createRun({ level: 'isle' });
  level.goTo(run, 'hearth', []);
  level.setup(run, 'play');
  run.tale.phase = 'isle';
  run.lit = ['meadow'];
  const at = { x: 30, z: -230 }, y = level.land(at.x, at.z) + 16;
  Object.assign(run.hero, { ...at, y, px: at.x, pz: at.z, py: y, air: 1, vy: 0, top: y });
  const said = [], opened = [];
  const tick = input => { for (const e of step(run, input)) { if (e.type === 'say') said.push(e.line); if (e.type === 'cloak' && e.open) opened.push(run.tick); } };
  for (let t = 0; t < 30; t++) tick({ jumpHeld: true });
  assert.ok(run.hero.cloak > 0, 'the cloak opened on the hold');
  for (let t = 0; t < 120 && run.hero.air; t++) tick({});
  assert.equal(said.filter(l => l === 'cloakAgain').length, 1, 'Flick shouts once');
  const before = opened.length;
  for (let t = 0; t < 60; t++) tick({});
  Object.assign(run.hero, { y: run.hero.y + 12, air: 1, vy: -2, top: run.hero.y + 12 });
  for (let t = 0; t < 10; t++) tick({ jumpHeld: true });
  assert.ok(opened.length > before && run.hero.cloak > 0, 'a new hold opens it again');
  for (let t = 0; t < 10; t++) tick({});
  for (let t = 0; t < 120 && run.hero.air; t++) tick({});
  assert.equal(said.filter(l => l === 'cloakAgain').length, 1, 'not twice in a game');
});
