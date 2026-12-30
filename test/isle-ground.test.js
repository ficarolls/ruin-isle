import test from 'node:test';
import assert from 'node:assert/strict';
import { createRun, step, FALL } from '../src/sim.js';
import { floor } from '../src/levels/ground.js';
import { GLIDE } from '../src/glide.js';
import { HEARTH, LIFTS, RAVINE, SPOTS, TOWER, WARM, CLOSED, GROUND } from '../src/levels/isle/yard/land.js';
import { addEnemy, flinch } from '../src/enemies.js';
import { LEVELS } from '../src/levels/index.js';

const isle = (seed = 1) => createRun({ level: 'yard', seed });
const play = (run, order, ticks) => {
  const events = [];
  for (let i = 0; i < ticks; i++) events.push(...step(run, order));
  return events;
};
/** Puts the hero somewhere, standing on whatever is there, or in the air. */
function put(run, x, z, y, facing = [0, -1]) {
  const under = floor(run, x, z, y);
  const standing = under && Math.abs(under.y - y) < 1e-6;
  Object.assign(run.hero, { x, z, y, px: x, pz: z, py: y, fx: facing[0], fz: facing[1], vx: 0, vz: 0, vy: 0,
    air: standing ? 0 : 1, on: standing ? under.id : null, top: y, cloak: 0, state: 'move', stateTick: 0 });
  return run.hero;
}
const glideOrder = (x = 0, z = -1) => ({ x, z, jumpHeld: true });
/** A stick across the way he faces: the cloak turns at its fastest and circles on the spot. */
const circling = run => ({ x: run.hero.fz, z: -run.hero.fx, jumpHeld: true });

test('two floors over each other: the support under the feet depends on their height', () => {
  const run = isle();
  assert.equal(floor(run, -22, 14, 5.2).y, 5.15, 'the lower deck for feet on it');
  assert.equal(floor(run, -22, 14, 10).y, 10, 'the upper deck for feet on it');
  assert.equal(floor(run, -22, 14, 2).y, GROUND, 'the ground under both');
  // Walking on the lower deck under the upper one: nothing stops the hero, and he stays on the lower deck.
  put(run, -29, 14, 5.15, [1, 0]);
  play(run, { x: 1, z: 0 }, 60);
  assert.ok(run.hero.x > -24, `walked under the upper deck to ${run.hero.x}`);
  assert.equal(run.hero.y, 5.15);
  assert.equal(run.hero.air, 0);
});

test('stairs of .45 m are walked up; a wall of land higher than half a step stops the walk', () => {
  const run = isle();
  put(run, -28, -2, GROUND, [0, 1]);
  play(run, { x: 0, z: 1 }, 120);
  assert.ok(Math.abs(run.hero.y - 5.15) < 1e-9, `up the stair to the lower deck: ${run.hero.y}`);
  // From the floor of the ravine its side is a wall.
  put(run, 11, 10, RAVINE.y, [1, 0]);
  play(run, { x: 1, z: 0 }, 90);
  assert.ok(run.hero.x < RAVINE.x1, `held by the side of the ravine at ${run.hero.x}`);
  assert.equal(run.hero.y, RAVINE.y);
});

test('a lift carries the hero, lets him off at the top, and pushes him out of a wall', () => {
  const run = isle();
  // The tower's lift waits at the bottom from tick 0.
  put(run, 0, TOWER.z + TOWER.half + 1.5, GROUND);
  assert.equal(run.hero.on, 9021);
  const travel = Math.round((TOWER.top - GROUND) / LIFTS.tower.speed * 60);
  play(run, { x: 0, z: 0 }, LIFTS.tower.rest + travel + 5);
  assert.ok(Math.abs(run.hero.y - TOWER.top) < 1e-6, `carried to the top: ${run.hero.y}`);
  play(run, { x: 0, z: -1 }, 40);
  assert.equal(run.hero.on, 9012, 'walked off onto the tower');
  assert.ok(Math.abs(run.hero.y - TOWER.top) < 1e-6);

  // The ferry over the ravine pushes a rider against a post that stands in its way.
  const ferry = isle();
  put(ferry, RAVINE.x0 + 1.5, 1.5, GROUND, [0, -1]);
  assert.equal(ferry.hero.on, 9022);
  const solids = LEVELS.yard.solids;
  LEVELS.yard.solids = r => [...solids(r), { x: RAVINE.x0 + 2.6, z: 1.5, r: .3, name: 'post' }];
  try {
    const events = play(ferry, { x: 0, z: 0 }, LIFTS.ferry.rest + 120);
    assert.ok(events.some(e => e.type === 'pushed'), 'pushed');
    const gap = Math.hypot(ferry.hero.x - (RAVINE.x0 + 2.6), ferry.hero.z - 1.5);
    assert.ok(gap >= .3 + .35 - 1e-6, `never inside the post: ${gap}`);
  } finally { LEVELS.yard.solids = solids; }
});

test('a landing is swept: a fast fall never passes through a thin deck', () => {
  const run = isle();
  put(run, -22, 14, 40);
  run.hero.vy = -FALL.fastest;
  const events = play(run, { x: 0, z: 0 }, 120);
  assert.equal(run.hero.y, 10, 'caught by the upper deck');
  assert.ok(events.some(e => e.type === 'land' && e.y === 10));
});

test('falls of 9 m and 18 m exactly are the milder side; 8, 12 and 20 m are nothing, two hearts and the end', () => {
  for (const [height, hearts, down] of [[8, 5, false], [9, 5, false], [9.01, 3, false], [12, 3, false], [18, 3, false], [18.01, 0, true], [20, 0, true]]) {
    const run = isle();
    put(run, 0, 20, GROUND + height);
    play(run, { x: 0, z: 0 }, 130);
    assert.equal(run.stats.deaths, down ? 1 : 0, `${height} m`);
    if (!down) assert.equal(run.hero.hearts, hearts, `${height} m`);
  }
});

test('twelve ticks of open cloak start the height of a fall again', () => {
  const run = isle();
  put(run, 0, 20, GROUND + 30);
  for (let i = 0; i < GLIDE.reset + 2; i++) step(run, circling(run));
  assert.ok(run.hero.cloak >= GLIDE.reset);
  // Folded 6 m over the ground: a fall of about 6 m, no harm, although he began 30 m up.
  while (run.hero.y > GROUND + 6) step(run, circling(run));
  play(run, { x: 0, z: 0 }, 120);
  assert.equal(run.hero.hearts, run.hero.maxHearts);
  assert.equal(run.stats.deaths, 0);
});

test('the safe place is only on land or a fixed support, and it is checked again before use', () => {
  const run = isle();
  put(run, RAVINE.x0 + 1.5, 1.5, GROUND);
  play(run, { x: 0, z: 0 }, 5);
  assert.notEqual(run.hero.safe.support, 9022, 'a ferry is never a safe place');
  // A safe place whose support is gone sends the hero to the part's anchor.
  run.hero.safe = { x: 0, z: -60, y: GROUND, support: 0 };
  put(run, 0, -60, -.5);
  run.hero.vy = -5;
  play(run, { x: 0, z: 0 }, 80);
  assert.equal(run.hero.x, SPOTS.yard.x);
  assert.equal(run.hero.z, SPOTS.yard.z);
  assert.equal(run.hero.hearts, run.hero.maxHearts - 1, 'the sea costs a heart');
});

test('the walk goes over an edge; a roll and a lunge stop at it; a foe walks to it but a blow throws it over', () => {
  const run = isle();
  put(run, RAVINE.x0 - 1, 10, GROUND, [1, 0]);
  play(run, { x: 1, z: 0 }, 30);
  assert.ok(run.hero.y < GROUND, 'walked over the rim and fell');

  const roll = isle();
  put(roll, RAVINE.x0 - 1.5, 10, GROUND, [1, 0]);
  play(roll, { x: 1, z: 0, dash: true }, 1);
  play(roll, { x: 0, z: 0 }, 40);
  assert.ok(roll.hero.x < RAVINE.x0, `the roll stopped at the rim: ${roll.hero.x}`);
  assert.equal(roll.hero.y, GROUND);

  const foe = isle();
  put(foe, RAVINE.x0 - 6, 10, GROUND, [1, 0]);
  const e = addEnemy(foe, 'blob', { x: RAVINE.x0 - .6, z: 10 }, 'chase', []);
  e.y = GROUND;
  put(foe, RAVINE.x1 + 3, 10, GROUND, [-1, 0]);
  play(foe, { x: 0, z: 0 }, 120);
  assert.ok(e.x < RAVINE.x0 + .1, `the foe stays on its side: ${e.x}`);
  // A blow at the rim throws it over.
  e.x = RAVINE.x0 - .1;
  flinch(foe, e, 1, 0, []);
  const events = play(foe, { x: 0, z: 0 }, 120);
  assert.ok(e.y < GROUND - 1, `thrown over, it fell: ${e.y}`);
  assert.ok(!events.some(ev => ev.type === 'fell' && ev.id === e.id) || e.hp === 0);
});

test('a closed part is a wall at every height: its wind turns a flier back', () => {
  const run = isle();
  put(run, CLOSED.x0 - 8, 0, 60, [1, 0]);
  run.hero.vy = -1;
  play(run, glideOrder(0, 0), 600);
  assert.ok(run.hero.x < CLOSED.x0, `never inside: ${run.hero.x}`);
  assert.ok(run.hero.fx < 0, 'turned away');
});

test('the glide from 40 m flies more than 150 m and lands without harm', () => {
  const run = isle();
  // From 40 m over the yard's south rim, out over the open sea.
  put(run, 0, 38, GROUND + 40, [0, 1]);
  run.hero.vy = -.1;
  const startZ = run.hero.z;
  while (run.hero.air && run.hero.state === 'move' && run.hero.y > GROUND && run.tick < 60 * 60) step(run, glideOrder(0, 1));
  const range = run.hero.z - startZ;
  assert.ok(range > 150, `range ${range}`);
  assert.ok(range < 40 * 4.8, `range ${range}`);
});

test('from the tower the Hearth is reached at once; let go and the cloak folds', () => {
  const run = isle();
  put(run, 0, TOWER.z - TOWER.half + .5, TOWER.top, [0, -1]);
  play(run, { x: 0, z: -1, jump: true, jumpHeld: true }, 1);
  // Over the Hearth he lets go and drops onto it.
  const far = () => Math.hypot(run.hero.x - HEARTH.x, run.hero.z - HEARTH.z) > 10;
  while (run.hero.air && far() && run.tick < 60 * 60) step(run, glideOrder());
  play(run, { x: 0, z: 0 }, 300);
  assert.equal(run.part, 'hearth');
  assert.ok(Math.hypot(run.hero.x - HEARTH.x, run.hero.z - HEARTH.z) < HEARTH.r);
  assert.equal(run.hero.hearts, run.hero.maxHearts);

  const drop = isle();
  put(drop, 0, 20, GROUND + 30);
  play(drop, glideOrder(), 40);
  assert.ok(drop.hero.cloak > 0);
  play(drop, { x: 0, z: -1 }, 1);
  assert.equal(drop.hero.cloak, 0, 'folded on release');
  const vy = drop.hero.vy;
  play(drop, { x: 0, z: -1 }, 10);
  assert.ok(drop.hero.vy < vy - 2, 'and falls');
});

test('warm air lifts an open cloak to the top of its column and no higher', () => {
  const run = isle();
  const vent = WARM[0];
  // Circling to the left at 7 m/s and 120° a second keeps him within 3.4 m of the vent's middle.
  put(run, vent.x + 3.3, vent.z, GROUND + 3, [0, -1]);
  run.hero.vy = -1;
  let highest = 0;
  for (let i = 0; i < 60 * 14; i++) {
    step(run, circling(run));
    highest = Math.max(highest, run.hero.y);
  }
  assert.ok(highest > vent.top - 1.5, `${highest}`);
  assert.ok(highest <= vent.top + 1e-9, `${highest}`);
});

test('leaving a part keeps what it won; foes do not follow', () => {
  const run = isle();
  run.story.won = true;
  addEnemy(run, 'blob', { x: 5, z: 20 }, 'chase', []);
  put(run, 0, -95, 30, [0, -1]);
  const events = play(run, glideOrder(), 120);
  assert.equal(run.part, 'hearth');
  assert.ok(events.some(e => e.type === 'part' && e.from === 'yard' && e.to === 'hearth'));
  assert.equal(run.enemies.length, 0);
  assert.deepEqual(run.story, {});
  put(run, 0, -95, 30, [0, 1]);
  play(run, glideOrder(0, 1), 120);
  assert.equal(run.part, 'yard');
  assert.equal(run.story.won, true);
});

test('a run of the isle goes on the same after JSON and back, and is not met by players', async () => {
  const a = isle(4);
  play(a, { x: .3, z: -1, run: true }, 200);
  const b = JSON.parse(JSON.stringify(a));
  for (const run of [a, b]) {
    put(run, 0, TOWER.z - 2.5, TOWER.top);
    play(run, { x: 0, z: -1, jump: true, jumpHeld: true }, 1);
    play(run, glideOrder(.2, -1), 900);
  }
  assert.deepEqual(JSON.parse(JSON.stringify(b)), JSON.parse(JSON.stringify(a)));
  const { LEVELS, isPrologue } = await import('../src/levels/index.js');
  assert.equal(LEVELS.isle.unfinished, true);
  assert.equal(LEVELS.yard.lab, true);
  assert.equal(isPrologue('isle'), false);
});

test('a strike in the glide folds the cloak once; a new hold opens it again', () => {
  const run = isle();
  put(run, 0, 20, GROUND + 30);
  play(run, glideOrder(), 20);
  assert.ok(run.hero.cloak > 0);
  play(run, { ...glideOrder(), strike: true }, 1);
  play(run, glideOrder(), 5);
  assert.equal(run.hero.cloak, 0, 'folded while still held');
  play(run, { x: 0, z: -1 }, 2);
  play(run, glideOrder(), 10);
  assert.ok(run.hero.cloak >= 9, `open again: ${run.hero.cloak}`);
});

test('a hero who is down in the air is not hurt again by the landing', () => {
  const run = isle();
  put(run, 0, 20, GROUND + 10.5);
  run.hero.hearts = 0;
  run.status = 'down';
  run.downTick = 0;
  run.hero.state = 'down';
  const events = play(run, { x: 0, z: 0 }, 80);
  assert.ok(events.some(e => e.type === 'land'), 'landed before the retry');
  assert.ok(!events.some(e => e.type === 'hurt' || e.type === 'down'));
});

test('a rider at the trailing edge of the ferry goes along with it', () => {
  const run = isle();
  // The ferry rests at the west rim; it leaves to the east at the end of its rest.
  put(run, RAVINE.x0 + .1, 1.5, GROUND);
  assert.equal(run.hero.on, 9022);
  play(run, { x: 0, z: 0 }, LIFTS.ferry.rest + 200);
  assert.equal(run.hero.y, GROUND);
  assert.ok(run.hero.x > RAVINE.x0 + 1, `carried: ${run.hero.x}`);
});

test('a run copied through JSON after leaving a part goes on the same when its story changes', () => {
  const run = isle();
  put(run, 0, -95, 30, [0, -1]);
  play(run, glideOrder(), 120);
  assert.equal(run.part, 'hearth');
  const copy = JSON.parse(JSON.stringify(run));
  for (const r of [run, copy]) { r.story.lit = true; r.gates.door = 'open'; play(r, glideOrder(), 30); }
  assert.equal(JSON.stringify(copy), JSON.stringify(run));
});

test('the rule checker finds no fault in a walk off the 18 m post and a deck walk', async () => {
  const { createInspector } = await import('../src/lab/inspect.js');
  const run = isle();
  put(run, 33.5, -8.5, GROUND + 18, [0, 1]);
  const inspector = createInspector(run);
  for (let i = 0; i < 200; i++) inspector.look(step(run, { x: 0, z: 1 }));
  assert.equal(run.hero.hearts, run.hero.maxHearts - 2);
  const deck = isle();
  put(deck, -29, 14, 5.15, [1, 0]);
  const second = createInspector(deck);
  for (let i = 0; i < 90; i++) second.look(step(deck, { x: 1, z: 0 }));
  assert.deepEqual([...inspector.faults, ...second.faults], []);
});

test('a yard run saved and restored through JSON at every tenth tick goes on the same as one never saved', () => {
  // The story of the current part lives in run.story alone; its record in run.parts holds null meanwhile. No alias.
  const orders = tick => tick < 300 ? { x: 0, z: -1, jumpHeld: true } : { x: .7, z: -.7, run: true, jump: tick % 40 === 0 };
  const live = isle(5);
  let restored = isle(5);
  put(live, 0, -95, 30, [0, -1]);
  put(restored, 0, -95, 30, [0, -1]);
  const visited = new Set();
  for (let tick = 0; tick < 600; tick++) {
    visited.add(live.part);
    if (tick % 10 === 0) restored = JSON.parse(JSON.stringify(restored));
    for (const run of [live, restored]) {
      step(run, orders(tick));
      // Something every part writes into its story while it plays, as the fights do.
      run.story.struck = (run.story.struck ?? 0) + 1;
    }
    assert.equal(JSON.stringify(restored), JSON.stringify(live), `differs at tick ${tick}`);
  }
  assert.deepEqual([...visited].sort(), ['hearth', 'yard'], 'the run crossed the border and came back');
  assert.equal(live.parts[live.part].story, null);
});

test('a fall into the sea brings him back on ground, away from the edge, for exactly one heart: from every shore of the isle meadow and the Hearth', async () => {
  const { createRun, step } = await import('../src/sim.js');
  const { floor } = await import('../src/levels/ground.js');
  const run = createRun({ level: 'isle', seed: 7 });
  run.enemies = [];
  run.lit = ['meadow'];                            // the stair's own watch stands down; the meadow is walked freely
  Object.assign(run.gates, { front: 'open', court: 'open', far: 'open', breach: 'open', heap: 'open' });
  // Places on ground with the sea two metres off: a grid over the meadow and the Hearth.
  const edges = [];
  for (let x = -60; x <= 50; x += 5) for (let z = -230; z <= 120; z += 5) {
    const f = floor(run, x, z, 60);
    if (!f || f.id !== 0) continue;
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (!floor(run, x + dx * 2.5, z + dz * 2.5, f.y + 1)) { edges.push({ x, z, y: f.y, dx, dz }); break; }
  }
  assert.ok(edges.length >= 20, `${edges.length} shores`);
  const failed = [];
  let falls = 0;
  for (const e of edges) {
    // He stands there a moment (his safe place is made), then walks into the sea.
    Object.assign(run.hero, { x: e.x - e.dx * 2, z: e.z - e.dz * 2, px: e.x - e.dx * 2, pz: e.z - e.dz * 2, air: 0, vy: 0, state: 'move', stateTick: 0, hearts: run.hero.maxHearts, immune: 0, cloak: 0 });
    const start = floor(run, run.hero.x, run.hero.z, e.y + 1);
    if (!start) continue;
    Object.assign(run.hero, { y: start.y, py: start.y, top: start.y, on: start.id, safe: undefined, safeBefore: undefined });
    run.status = 'play';
    for (let t = 0; t < 30; t++) step(run, { x: 0, z: 0 });
    // A shore he cannot stand by safely (nothing safe within his reach) is not this test's.
    if (!run.hero.safe) continue;
    let back = null;
    for (let t = 0; t < 600 && !back; t++) {
      const ev = step(run, { x: e.dx, z: e.dz });
      if (ev.some(v => v.type === 'back')) back = ev;
    }
    if (!back) continue;                           // a kerb or a wall held him: no fall
    falls++;
    for (let t = 0; t < 90; t++) step(run, { x: 0, z: 0 });
    const h = run.hero, under = floor(run, h.x, h.z, h.y + .1);
    const near = Array.from({ length: 8 }, (_, i) => floor(run, h.x + Math.cos(i * Math.PI / 4), h.z + Math.sin(i * Math.PI / 4), h.y)).some(s => !s || h.y - s.y > 1);
    if (!under || Math.abs(under.y - h.y) > .05 || h.air || near || h.hearts !== h.maxHearts - 1 || run.status !== 'play') failed.push(`${e.x},${e.z}: back at ${h.x.toFixed(1)},${h.y.toFixed(1)},${h.z.toFixed(1)} hearts ${h.hearts} ${near ? 'by a drop' : ''}`);
  }
  assert.ok(falls >= 15, `${falls} falls into the sea`);
  assert.deepEqual(failed, []);
});

test('a leap off the bowl that does not open the cloak comes back on the rock\'s top, not at the rim it leapt from', async () => {
  const { createRun, step } = await import('../src/sim.js');
  const { floor } = await import('../src/levels/ground.js');
  const { SPOTS } = await import('../src/levels/isle/meadow/land.js');
  const run = createRun({ level: 'isle', seed: 7 });
  run.enemies = [];
  run.lit = ['meadow'];
  // A later leap (the first flight is behind him: its cloak no longer opens by itself).
  Object.assign(run.story, { bowl: 'lit', jumpTold: true, flown: true });
  const top = SPOTS.top;
  Object.assign(run.hero, { x: top.x, z: top.z, px: top.x, pz: top.z, y: top.y, py: top.y, top: top.y, on: 0, fx: top.fx, fz: top.fz, air: 0 });
  for (let t = 0; t < 20; t++) step(run, { x: 0, z: 0 });
  // Toward the Hearth through the parapet's gap, a jump at the rim, the key let go at once (the blind player's leap).
  const d = Math.hypot(-top.x, -180 - top.z), way = { x: -top.x / d, z: (-180 - top.z) / d };
  let back = null, jumped = false;
  for (let t = 0; t < 900 && !back; t++) {
    const f = floor(run, run.hero.x + way.x * 1.2, run.hero.z + way.z * 1.2, run.hero.y + 1);
    const jump = !jumped && !run.hero.air && (!f || run.hero.y - f.y > 1);
    jumped ||= jump;
    const ev = step(run, { x: way.x, z: way.z, jump });
    if (ev.some(v => v.type === 'back')) back = ev;
  }
  assert.ok(back, 'he never came back from the sea');
  for (let t = 0; t < 120; t++) step(run, { x: 0, z: 0 });
  const h = run.hero, under = floor(run, h.x, h.z, h.y + .1);
  assert.ok(under && Math.abs(under.y - h.y) < .05 && !h.air && h.y > 40, `back at ${h.x.toFixed(1)}, ${h.y.toFixed(1)}, ${h.z.toFixed(1)}`);
  for (let i = 0; i < 8; i++) {
    const s = floor(run, h.x + Math.cos(i * Math.PI / 4), h.z + Math.sin(i * Math.PI / 4), h.y);
    assert.ok(s && h.y - s.y <= 1, 'back within a metre of a drop');
  }
  assert.equal(h.hearts, h.maxHearts - 1);
});

test('with no good safe place left, a return from the sea ends at the meadow\'s fire once it is lit, else at its anchor', async () => {
  const { createRun, step } = await import('../src/sim.js');
  const { SPOTS } = await import('../src/levels/isle/meadow/land.js');
  for (const lit of [true, false]) {
    const run = createRun({ level: 'isle', seed: 7 });
    run.enemies = [];
    if (lit) run.lit = ['meadow'];
    // In the sea west of the crag, both safe places over open water.
    const sea = { x: -90, z: -40, y: 1, support: 0 };
    Object.assign(run.hero, { x: sea.x, z: sea.z, px: sea.x, pz: sea.z, y: -3, py: -3, air: 1, vy: -5, safe: sea, safeBefore: sea });
    let back = null;
    for (let t = 0; t < 300 && !back; t++) back = step(run, { x: 0, z: 0 }).find(e => e.type === 'back') ?? null;
    assert.ok(back, `no return (lit ${lit})`);
    const want = lit ? SPOTS.top : SPOTS.start;
    assert.ok(Math.hypot(run.hero.x - want.x, run.hero.z - want.z) < .01, `lit ${lit}: back at ${run.hero.x.toFixed(1)}, ${run.hero.z.toFixed(1)}`);
  }
});

test('the first leap from the top: a cloak not held .6 s into the fall opens by itself, once, and teaches nothing', async () => {
  const { createRun, step } = await import('../src/sim.js');
  const { floor } = await import('../src/levels/ground.js');
  const { SPOTS } = await import('../src/levels/isle/meadow/land.js');
  const run = createRun({ level: 'isle', seed: 7 });
  run.enemies = [];
  run.lit = ['meadow'];
  Object.assign(run.story, { bowl: 'lit', jumpTold: true, flown: false });
  const top = SPOTS.top;
  Object.assign(run.hero, { x: top.x, z: top.z, px: top.x, pz: top.z, y: top.y, py: top.y, top: top.y, on: 0, air: 0 });
  for (let t = 0; t < 10; t++) step(run, { x: 0, z: 0 });
  const d = Math.hypot(-top.x, -180 - top.z), way = { x: -top.x / d, z: (-180 - top.z) / d };
  const cloaks = [];
  let jumped = false, opened = null, t = 0;
  for (; t < 1200 && !(opened !== null && !run.hero.air); t++) {
    const f = floor(run, run.hero.x + way.x * 1.2, run.hero.z + way.z * 1.2, run.hero.y + 1);
    const jump = !jumped && !run.hero.air && (!f || run.hero.y - f.y > 1);
    jumped ||= jump;
    const ev = step(run, { x: way.x, z: way.z, jump });       // a tap: the key never held
    for (const e of ev) if (e.type === 'cloak' && e.open) { cloaks.push(e); opened ??= run.hero.air; }
  }
  assert.equal(cloaks.length, 1, 'opened once');
  assert.ok(cloaks[0].auto, 'by itself');
  assert.ok(opened >= 36 && opened <= 40, `opened ${opened} ticks into the fall`);
  assert.ok((run.part === 'meadow' ? run.story : run.parts.meadow.story).flown, 'the first flight is flown');
  assert.ok(run.hero.y > 0, `he glided to land (y ${run.hero.y.toFixed(1)}), not into the sea`);
});

test('the first flight by an unpractised hand: with a wrong heading and a slip of the key it still reaches the Hearth or its shore, 9 times of 10 or more', async () => {
  const { createRun, step } = await import('../src/sim.js');
  const { floor } = await import('../src/levels/ground.js');
  const { SPOTS } = await import('../src/levels/isle/meadow/land.js');
  let seed = 12345;
  const rand = () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296;
  let reached = 0;
  const flights = [];
  for (let n = 0; n < 10; n++) {
    const run = createRun({ level: 'isle', seed: 7 });
    run.enemies = [];
    run.lit = ['meadow'];
    Object.assign(run.story, { bowl: 'lit', jumpTold: true, flown: false });
    const top = SPOTS.top, a0 = Math.atan2(-top.x, -180 - top.z);
    Object.assign(run.hero, { x: top.x, z: top.z, px: top.x, pz: top.z, y: top.y, py: top.y, top: top.y, on: 0, air: 0 });
    for (let t = 0; t < 5; t++) step(run, { x: 0, z: 0 });
    // He runs for the gap, leaps, and in the air steers a little wrong (up to 15° off) and lets the key slip once.
    const off = (rand() * 2 - 1) * 15 * Math.PI / 180, slipAt = 60 + Math.floor(rand() * 400), slip = 6 + Math.floor(rand() * 10);
    let jumped = false, airT = 0;
    for (let t = 0; t < 4000; t++) {
      const h = run.hero, a = h.air ? a0 + off : a0, way = { x: Math.sin(a), z: Math.cos(a) };
      const f = floor(run, h.x + way.x * 1.2, h.z + way.z * 1.2, h.y + 1);
      const jump = !jumped && !h.air && (!f || h.y - f.y > 1);
      jumped ||= jump;
      if (h.air) airT++;
      const held = jumped && h.air && !(airT >= slipAt && airT < slipAt + slip);
      step(run, { ...way, jump, jumpHeld: held });
      if (jumped && !run.hero.air && airT > 30) break;
      if (run.hero.state === 'fallen') break;
    }
    const ok = run.part === 'hearth' && run.hero.state !== 'fallen' && !run.hero.air;
    reached += ok;
    flights.push(`${Math.round(off * 180 / Math.PI)}°/slip ${slipAt}: ${run.part} ${run.hero.x.toFixed(0)},${run.hero.z.toFixed(0)} ${run.hero.state}`);
  }
  assert.ok(reached >= 9, `${reached} of 10: ${flights.join('; ')}`);
});

test('replay precision of a cloak turn before a steered stride', () => {
  const run = isle();
  const h = put(run, 0, 38, GROUND + 40, [0, 1]);
  h.vy = -.1;
  step(run, glideOrder(0, 1));
  assert.ok(h.cloak);
  step(run, glideOrder(1, 0));
  // One tick at 120 degrees per second, stored before it drives the flight.
  assert.deepEqual([h.fx, h.fz], [.0348994967, .999390827]);
  assert.ok(Math.abs(h.x - h.fx * h.glideSpeed / 60) < 1e-15);
});
