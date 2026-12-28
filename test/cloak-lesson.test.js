import assert from 'node:assert/strict';
import test from 'node:test';
import { LEVELS } from '../src/levels/index.js';
import { createRun, step } from '../src/sim.js';

// A glide let go high: once 6 m fallen with the cloak shut, Flick shouts that it opens again; holding jump again in the
// air opens it (keys and touch both send jumpHeld). The first three times a game.
test('a glide let go high is taught, a new hold of jump opens the cloak again, and the lesson comes three times', () => {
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
  assert.equal(said.filter(l => l === 'cloakAgain').length, 2, 'again the second time');
  for (const n of [3, 3]) {
    for (let t = 0; t < 60; t++) tick({});
    Object.assign(run.hero, { y: run.hero.y + 14, air: 1, vy: -2, top: run.hero.y + 14 });
    for (let t = 0; t < 120 && run.hero.air; t++) tick({});
    assert.equal(said.filter(l => l === 'cloakAgain').length, n, 'a 14 m fall with the cloak shut: the third time, then no more');
  }
});

test('the first flight\'s caught cloak stays open through a held jump and folds on a short press', () => {
  const level = LEVELS.isle, run = createRun({ level: 'isle' });
  level.goTo(run, 'hearth', []);
  level.setup(run, 'play');
  run.tale.phase = 'isle';
  run.lit = ['meadow'];
  const at = { x: 30, z: -230 }, y = level.land(at.x, at.z) + 30;
  Object.assign(run.hero, { ...at, y, px: at.x, pz: at.z, py: y, air: 1, vy: -1, top: y, cloakAuto: true });
  step(run, {});
  assert.ok(run.hero.cloak > 0, 'open by itself');
  for (let t = 0; t < 30; t++) step(run, { jumpHeld: true });
  for (let t = 0; t < 20; t++) step(run, {});
  assert.ok(run.hero.cloak > 0 && run.hero.air, 'a held jump and its release leave it open');
  step(run, { jumpHeld: true });
  step(run, { jumpHeld: true });
  for (let t = 0; t < 5; t++) step(run, {});
  assert.equal(run.hero.cloak, 0, 'a short press folds it');
});

test('the first flight, holding only forward from the crag, lands him on the square by the fire place; his own steering wins', () => {
  const fly = turn => {
    const level = LEVELS.isle, run = createRun({ level: 'isle' });
    const bowl = level.parts.find(p => p.name === 'meadow').anchors.find(p => p.y === 46);
    for (const c of level.colliders) if (c.gate && !c.gate.startsWith('door-')) run.gates[c.gate] = 'open';
    Object.assign(run.tale, { phase: 'isle', memory: null });
    run.lit = ['meadow'];
    run.powers.spear = true;
    Object.assign(run.story, { bowl: 'lit', jumpTold: true, flown: false });
    run.stepName = 'free';
    const d = Math.hypot(bowl.x, 180 + bowl.z), a = Math.atan2(-bowl.x / d, (-180 - bowl.z) / d) + turn;
    Object.assign(run.hero, { x: bowl.x, z: bowl.z, y: bowl.y, px: bowl.x, pz: bowl.z, py: bowl.y, fx: Math.sin(a), fz: Math.cos(a), safe: { x: bowl.x, z: bowl.z, y: bowl.y, support: 0 } });
    for (let t = 0; t < 40; t++) step(run, { x: run.hero.fx, z: run.hero.fz });
    step(run, { x: run.hero.fx, z: run.hero.fz, jump: true, jumpHeld: true });
    for (let t = 0; t < 4000 && (run.hero.air || t < 60); t++) step(run, { x: run.hero.fx, z: run.hero.fz });
    return run;
  };
  for (const turn of [0, -.17, -.35]) {
    const run = fly(turn), h = run.hero;
    assert.equal(run.part, 'hearth', `turn ${turn}`);
    assert.ok(Math.hypot(h.x, h.z + 180) < 6, `turn ${turn}: landed at ${h.x.toFixed(1)}, ${h.z.toFixed(1)}`);
  }
});

test('on the crag\'s top after a reload the glide line comes first; the lessons taught again wait no more, not even after the landing', async () => {
  const { createIsle } = await import('../src/app/isle.js');
  const level = LEVELS.isle, run = createRun({ level: 'isle' });
  const bowl = level.parts.find(p => p.name === 'meadow').anchors.find(p => p.y === 46);
  for (const c of level.colliders) if (c.gate && !c.gate.startsWith('door-')) run.gates[c.gate] = 'open';
  Object.assign(run.tale, { phase: 'isle', memory: null });
  run.lit = ['meadow'];
  run.powers.spear = true;
  Object.assign(run.story, { bowl: 'lit', jumpTold: false, flown: false });
  run.stepName = 'free';
  Object.assign(run.hero, { x: bowl.x, z: bowl.z, y: bowl.y, px: bowl.x, pz: bowl.z, py: bowl.y, safe: { x: bowl.x, z: bowl.z, y: bowl.y, support: 0 } });
  const isle = createIsle({ ui: { live: {} }, storage: () => null, settings: () => ({ flick: 'often' }) });
  // What was won but not yet tried is taught again after a reload (isle.start): the spear waits.
  isle.events([{ type: 'power', name: 'spear', won: true }], run);
  assert.equal(isle.want(run), '', 'before "Jump." nothing stands over the edge, not the spear');
  run.story.jumpTold = true;
  assert.equal(isle.want(run), 'glide');
  const d = Math.hypot(bowl.x, 180 + bowl.z), a = Math.atan2(-bowl.x / d, (-180 - bowl.z) / d);
  Object.assign(run.hero, { fx: Math.sin(a), fz: Math.cos(a) });
  for (let t = 0; t < 40; t++) step(run, { x: run.hero.fx, z: run.hero.fz });
  step(run, { x: run.hero.fx, z: run.hero.fz, jump: true, jumpHeld: true });
  for (let t = 0; t < 4000 && (run.hero.air || t < 60); t++) step(run, { x: run.hero.fx, z: run.hero.fz });
  assert.equal(run.part, 'hearth');
  assert.ok(!['spear', 'glide'].includes(isle.want(run)), `by the fire: ${isle.want(run)}`);
});

test('let go high in the camp fire\'s warm air, the air sets him down softly; let go long after it, a fall is a fall', async () => {
  const { FIRE_PLACE } = await import('../src/levels/isle/hearth/village.js');
  const level = LEVELS.isle;
  const up = steer => {
    const run = createRun({ level: 'isle' });
    level.goTo(run, 'hearth', []);
    level.setup(run, 'play');
    run.tale.phase = 'isle';
    run.lit = ['meadow'];
    Object.assign(run.story, { kindled: true, flame: true });
    const at = { x: FIRE_PLACE.x, z: FIRE_PLACE.z + FIRE_PLACE.r + .9 }, y = level.land(at.x, at.z);
    Object.assign(run.hero, { ...at, y, px: at.x, pz: at.z, py: y, fx: 0, fz: -1, safe: { ...at, y, support: 0 } });
    step(run, { jump: true, jumpHeld: true, x: 0, z: -1 });
    let top = 0;
    for (let t = 0; t < 2400 && run.hero.air; t++) {
      step(run, { jumpHeld: true, ...steer(run) });
      top = Math.max(top, run.hero.y);
      if (steer.until?.(run, t)) break;
    }
    return { run, top };
  };
  const fall = run => {
    const events = [], hearts = run.hero.hearts;
    for (let t = 0; t < 900 && run.hero.air; t++) events.push(...step(run, {}));
    return { hurt: hearts - run.hero.hearts, down: events.some(e => e.type === 'down'), said: events.some(e => e.line === 'cloakAgain') };
  };
  // At the column's top the cloak rides out of it: let go there.
  const still = () => ({});
  still.until = (run, t) => t > 30 && run.hero.vy <= 0 && Math.hypot(run.hero.x - FIRE_PLACE.x, run.hero.z - FIRE_PLACE.z) > 6;
  let { run, top } = up(still);
  assert.ok(top > 24, `rose to ${top.toFixed(1)}`);
  assert.deepEqual(fall(run), { hurt: 0, down: false, said: true }, 'let go at the top');
  // Circling in the middle of the column, up to its top at 40 m over the square.
  const circle = run => { const a = run.tick * .05; return { x: Math.cos(a) - run.hero.x + FIRE_PLACE.x, z: Math.sin(a) - (run.hero.z - FIRE_PLACE.z) }; };
  circle.until = run => run.hero.y > 37;
  ({ run, top } = up(circle));
  assert.ok(top > 37, `circled up to ${top.toFixed(1)}`);
  assert.deepEqual(fall(run), { hurt: 0, down: false, said: true }, 'let go at 37 m');
  // Out of the warm air for 3 s with the cloak open, then let go over 20 m up: the fall harms as any.
  let out = 0;
  const away = run => { if (Math.hypot(run.hero.x - FIRE_PLACE.x, run.hero.z - FIRE_PLACE.z) > 6) out++; return {}; };
  away.until = () => out > 180;
  ({ run } = up(away));
  assert.ok(run.hero.y > 20, `still ${run.hero.y.toFixed(1)} up`);
  assert.ok(fall(run).hurt > 0, 'a fall long after the warm air is a fall');
});

test('the warm air\'s catch is one event, and the shut cloak shows held while it sets him down', async () => {
  const { FIRE_PLACE } = await import('../src/levels/isle/hearth/village.js');
  const level = LEVELS.isle, run = createRun({ level: 'isle' });
  level.goTo(run, 'hearth', []);
  level.setup(run, 'play');
  run.tale.phase = 'isle';
  run.lit = ['meadow'];
  Object.assign(run.story, { kindled: true, flame: true });
  const at = { x: FIRE_PLACE.x, z: FIRE_PLACE.z + 3.5 }, y = level.land(at.x, at.z) + 24;
  Object.assign(run.hero, { ...at, y, px: at.x, pz: at.z, py: y, air: 1, vy: -2, top: y, warmFall: true });
  let held = 0;
  const events = [];
  for (let t = 0; t < 300 && run.hero.air; t++) { events.push(...step(run, {})); if (run.hero.warmHeld) held++; }
  events.push(...step(run, {}));
  assert.equal(events.filter(e => e.type === 'warmCatch').length, 1);
  assert.ok(held > 5 && run.hero.warmHeld === undefined, `held ${held} ticks, then landed`);
  assert.ok(!events.some(e => e.type === 'hurt'));
});

test('the warm air\'s care ends when the cloak opens again: a later let-go far from it is a fall', async () => {
  const { FIRE_PLACE } = await import('../src/levels/isle/hearth/village.js');
  const level = LEVELS.isle, run = createRun({ level: 'isle' });
  level.goTo(run, 'hearth', []);
  level.setup(run, 'play');
  run.tale.phase = 'isle';
  run.lit = ['meadow'];
  Object.assign(run.story, { kindled: true, flame: true });
  const at = { x: FIRE_PLACE.x, z: FIRE_PLACE.z - 7 }, y = level.land(at.x, at.z) + 26;
  // Let go just out of the column, within its second: in its care.
  Object.assign(run.hero, { ...at, y, px: at.x, pz: at.z, py: y, air: 1, vy: -1, top: y, cloak: 20, warmAt: run.tick, fz: -1, fx: 0 });
  step(run, {});
  assert.equal(run.hero.warmFall, true);
  // Open again and glide away three seconds, then let go high: a fall.
  for (let t = 0; t < 180; t++) step(run, { jumpHeld: true, x: 0, z: -1 });
  assert.equal(run.hero.warmFall, undefined, 'the care is not kept');
  const hearts = run.hero.hearts;
  Object.assign(run.hero, { y: run.hero.y + 20, py: run.hero.y + 20, top: run.hero.y + 20 });
  for (let t = 0; t < 600 && run.hero.air; t++) step(run, {});
  assert.ok(run.hero.hearts < hearts, 'hurt as by any fall');
});
