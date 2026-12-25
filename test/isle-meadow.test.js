// The meadow as the first part of the isle (isle-meadow): its land and edges, its things and road, its foes, the
// spear and the Stone Watcher.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRun, step } from '../src/sim.js';
import { LEVELS } from '../src/levels/index.js';
import { TUNING } from '../src/tuning.js';
import { IDS } from '../src/levels/isle/index.js';
import { PLACES, LEDGE, SPOTS, land, ASIDE, HEAP, SWEEP } from '../src/levels/isle/meadow/land.js';
import { GOAT_PATH, RAMPS, STACKS } from '../src/levels/isle/meadow/crag.js';
import { THINGS, ROAD } from '../src/levels/isle/meadow/toys.js';
import { WATCHER } from '../src/levels/isle/meadow/watcher.js';
import { roadHolds, brokenSets } from '../src/lab/road.js';
import { restore } from '../src/toys.js';
import { FIGHTS } from '../src/lab/fights.js';
import { BOTS, newMemory } from '../src/lab/bots.js';
import * as old from '../src/levels/isle/meadow/old.js';

const isle = LEVELS.isle;
const openGates = run => { for (const c of isle.colliders) if (c.gate) run.gates[c.gate] = 'open'; return run; };

test('the meadow is the isle\'s first part, on the old meadow\'s coordinates', () => {
  const run = createRun({ level: 'isle', seed: 1 });
  assert.equal(run.part, 'meadow');
  assert.equal(isle.partAt(PLACES.start.x, PLACES.start.z), 'meadow');
  assert.equal(isle.partAt(0, -180), 'hearth');
  for (const name of ['forest', 'cave', 'shore', 'summit']) assert.ok(isle.closed.some(b => isle.partAt((b.x0 + b.x1) / 2, (b.z0 + b.z1) / 2) === name));
  // The old meadow's ground stands where it stood: the path, the puzzle, the court.
  for (const p of [PLACES.start, PLACES.puzzle, PLACES.court]) assert.ok(Math.abs(land(p.x, p.z) - old.ground.height(p.x, p.z)) < 1e-9, `${p.x},${p.z}`);
});

test('walk along every edge: where the old meadow had a wall the hero walks on and falls', () => {
  // Points on the old meadow's walkable rim, each with the way out of it.
  let tried = 0, over = 0;
  for (let a = 0; a < Math.PI * 2; a += Math.PI / 24) for (const c of [{ x: -9, z: 78, r: 26 }, { x: 1, z: 54, r: 30 }]) {
    const dx = Math.cos(a), dz = Math.sin(a);
    let x = c.x, z = c.z;
    while (old.walk(x, z) < 0 && Math.hypot(x - c.x, z - c.z) < 60) { x += dx * .25; z += dz * .25; }
    x -= dx * .6; z -= dz * .6;
    if (z < 6 || old.walk(x, z) >= 0 || old.hole(x, z)) continue;
    const run = createRun({ level: 'yard', seed: 1 });
    run.level = 'isle'; run.part = 'meadow'; run.parts = { meadow: run.parts.yard };
    const y = isle.floor(x, z, 99, run)?.y;
    if (y === undefined) continue;
    tried++;
    const p = { x, z, y };
    isle.bind(run);
    isle.slide(p, dx * 2, dz * 2, .35, {}, []);
    if (Math.hypot(p.x - x, p.z - z) > 1.5) over++;
  }
  assert.ok(tried > 40, `${tried} edge points`);
  // A few points meet a standing stone, a tree or the tower: the rest of the rim lets the hero go.
  assert.ok(over / tried > .85, `${over} of ${tried} let the hero walk off`);
});

test('the crag: four stacks, the way round them climbs to the bowl, its ledge meets the court\'s breach', () => {
  assert.deepEqual(STACKS.map(s => s.top), [12, 24, 34, 46]);
  assert.ok(Math.abs(land(LEDGE.x0 + .3, -23) - 1.6) < 1e-9 && Math.abs(land(LEDGE.x1 - .3, -23) - 1.6) < 1e-9);
  for (const r of RAMPS) for (let i = 1; i < r.points.length; i++) {
    const [ax, az, ay] = r.points[i - 1], [bx, bz, by] = r.points[i];
    // No stretch of the way climbs more than half a step in a stride of the hero.
    assert.ok(Math.abs(by - ay) / Math.max(.01, Math.hypot(bx - ax, bz - az)) < .5 / .12 * .12 * 4.2, `slope at ${bx},${bz}`);
  }
  // The whole way from the court's ledge to the bowl is long: well over a hundred metres of climbing.
  let long = 0;
  for (let i = 1; i < GOAT_PATH.length; i++) long += Math.hypot(GOAT_PATH[i][0] - GOAT_PATH[i - 1][0], GOAT_PATH[i][1] - GOAT_PATH[i - 1][1]);
  assert.ok(long > 140, `the goat's way is ${long.toFixed(0)} m`);
  assert.equal(SPOTS.top.y, 46);
});

test('things of the meadow keep their own ids, and the road of the story holds whole and broken', () => {
  const ids = THINGS.map(t => t.id);
  assert.equal(new Set(ids).size, ids.length);
  for (const id of ids) assert.ok(id >= Math.max(200, IDS.meadow[0]) && id <= IDS.meadow[1], `id ${id}`);
  const sets = [{ fallen: {}, broken: [] }, ...brokenSets(isle, 'meadow', 2, 3).slice(0, 4)];
  for (const set of sets) {
    const run = openGates(createRun({ level: 'isle', seed: 1 }));
    restore(run, set);
    assert.deepEqual(roadHolds(run, ROAD, ROAD.bounds).missing, [], JSON.stringify(set));
  }
});

test('each foe of the meadow has two blows of its own shape, wind-up and glint, and room to escape them', () => {
  for (const type of ['blot', 'slasher', 'tusk']) {
    const attacks = Object.values(TUNING[type].attacks);
    assert.equal(attacks.length, 2, type);
    assert.notEqual(attacks[0].kind, attacks[1].kind, type);
    assert.deepEqual(attacks.map(a => a.glint).sort(), ['violet', 'white'], type);
    assert.notEqual(attacks[0].times[0], attacks[1].times[0], type);
    for (const a of attacks) assert.ok(a.times[0] >= 52, `${type} wind-up ${a.times[0]}`);
  }
});

/** Plays a fight scenario with a bot to its end, or `limit` ticks; gives the run and every event. */
test('the Stone Watcher: five blows and more, three parts, he tears out a column, throws the wall down and wakes', () => {
  assert.ok(Object.keys(WATCHER.moves).length >= 5);
  assert.equal(WATCHER.parts.length, 3);
  // The fallen wall heaps its blocks on the ledge: no way up past him; awake, he sweeps them away.
  const fight = FIGHTS.watcher, run = fight.setup({ seed: 3 }), memory = newMemory(), events = [];
  let shutWhile = null, swept = null, wokeAt = null, sweptAt = null;
  for (let t = 0; t < 8 * 60 * 60 && !(swept && run.enemies.some(f => f.deed === 'done')); t++) {
    const ev = step(run, BOTS.careful(run, memory));
    events.push(...ev);
    if (ev.some(e => e.type === 'awake')) wokeAt = t;
    if (ev.some(e => e.type === 'heapSwept')) sweptAt = t;
    if (ev.some(e => e.type === 'wallFalls')) shutWhile = run.gates.heap;
    swept ??= ev.find(e => e.type === 'heapSwept') ?? null;
    if (run.gates.heap === 'shut') assert.ok(run.hero.x > HEAP.x1 - .2 || run.hero.y > HEAP.high, `hero past the heap at tick ${t}`);
    if (run.status === 'down' && run.downTick > 200) break;
  }
  const parts = events.filter(e => e.type === 'guardianPart' && !e.begun).map(e => e.enter);
  assert.deepEqual(parts, ['column', 'wall']);
  assert.ok(events.some(e => e.type === 'torn'));
  assert.equal(shutWhile, 'shut');
  assert.equal(run.gates.breach, 'open');
  assert.ok(events.some(e => e.type === 'awake' && e.name === 'watcher'));
  assert.equal(run.stepName, 'free');
  assert.ok(swept, 'he sweeps the heap');
  assert.equal(run.gates.heap, 'open');
  // He is not dead: he sits awake by the wall, out of the breach his arm cleared.
  const e = run.enemies.find(f => f.guard === 'watcher' && f.state === 'awake');
  assert.ok(e && Math.hypot(e.x - ASIDE.x, e.z - ASIDE.z) < .1, 'he steps out of the way');
  // At his waking the hero is whole again; at the sweep the eye goes the way up, with Flick's line.
  const awake = events.findIndex(ev => ev.type === 'awake' && ev.name === 'watcher');
  assert.ok(events.slice(awake - 3, awake + 3).some(ev => ev.type === 'heal') || run.hero.hearts === run.hero.maxHearts);
  // One movement, short enough that nobody walks off: at most 10 s from his waking to the sweep (the hero near).
  assert.ok(sweptAt - wokeAt <= 600, `${((sweptAt - wokeAt) / 60).toFixed(1)} s from his waking to the sweep`);
  assert.ok(events.some(ev => ev.type === 'deedLook'), 'the eye goes after him');
  const look = events.find(ev => ev.type === 'wayLook');
  assert.ok(look && look.path.length === 3, 'the eye goes the way up at the sweep');
  assert.ok(events.indexOf(look) < events.indexOf(swept) && events.some(ev => ev.type === 'say' && ev.line === 'heapUp'));
});

test('the Watcher\'s deed waits until the hero is near enough to see it, and heals him at his waking', () => {
  const fight = FIGHTS.watcher, run = fight.setup({ seed: 3 }), memory = newMemory();
  const hurt = [];
  for (let t = 0; t < 8 * 60 * 60 && run.stepName !== 'free'; t++) {
    const ev = step(run, BOTS.careful(run, memory));
    if (ev.some(e => e.type === 'awake')) hurt.push(run.hero.hearts === run.hero.maxHearts);
    if (run.status === 'down' && run.downTick > 200) break;
  }
  assert.equal(run.stepName, 'free');
  assert.deepEqual(hurt, [true], 'whole at his waking');
  // The hero goes far off (30 m north of the sweep, on the meadow): he stays on his knee, the heap stands.
  Object.assign(run.hero, { x: SWEEP.x, z: SWEEP.z + 30, px: SWEEP.x, pz: SWEEP.z + 30, y: land(SWEEP.x, SWEEP.z + 30) });
  for (let t = 0; t < 600; t++) step(run, { x: 0, z: 0 });
  const e = run.enemies.find(f => f.guard === 'watcher' && f.state === 'awake');
  assert.ok(!e.deed, `the deed began unseen: ${e.deed}`);
  assert.equal(run.gates.heap, 'shut');
  // Back within 20 m: the deed begins.
  Object.assign(run.hero, { z: SWEEP.z + 18, pz: SWEEP.z + 18, y: land(SWEEP.x, SWEEP.z + 18) });
  for (let t = 0; t < 20; t++) step(run, { x: 0, z: 0 });
  assert.equal(e.deed, 'walk');
});

test('a save made while the heap still stood reads back with the way up open', async () => {
  const { keepIsle } = await import('../src/story.js');
  const run = createRun({ level: 'isle', seed: 7 });
  run.stepName = 'free';
  run.gates.heap = 'shut';
  const saved = JSON.parse(JSON.stringify(keepIsle(run)));
  const back = createRun({ level: 'isle', seed: 7, checkpoint: saved });
  assert.equal(back.gates.heap, 'open');
});

test('his club knocks a column\'s foot away and it falls on him: one heavy blow, he kneels', () => {
  const run = FIGHTS.watcher.setup({ seed: 5 });
  const e = run.enemies.find(foe => foe.guard === 'watcher');
  const column = THINGS.find(t => t.id === 290);
  // Put him beside the column, facing it, holding his club, and let his club strike.
  Object.assign(e, { x: column.x + 2.4, z: column.z, fx: -1, fz: 0, club: true });
  const events = [{ type: 'strike', enemyType: 'guardian', guard: 'watcher', move: 'club', id: e.id }];
  isle.update(run, events);
  assert.ok(events.some(ev => ev.type === 'topple' && ev.id === 290), JSON.stringify(events.map(ev => ev.type)));
  // It falls back over him: within its band he takes it as one heavy blow and goes to his knee.
  Object.assign(run.hero, { x: column.x - 6, z: column.z + 6 });
  let knelt = false;
  for (let t = 0; t < 200 && !knelt; t++) knelt = step(run, { x: 0, z: 0 }).some(ev => ev.type === 'kneel');
  assert.ok(290 in run.world.fallen, 'the column fell');
  assert.ok(knelt, 'he knelt under it');
});

test('the spear rises out of the court after the second wave; drawn, the Watcher wakes behind the hero', () => {
  const run = createRun({ level: 'isle', seed: 2 });
  Object.assign(run.hero, { x: 0, z: -14, y: 1.6 });
  run.stepName = 'court';
  run.enemies = [];
  run.story.wave = 2;
  let events = step(run, { x: 0, z: 0 });
  assert.equal(run.story.spear, 'rising');
  for (let t = 0; t < 200 && run.story.spear !== 'standing'; t++) step(run, { x: 0, z: 0 });
  assert.equal(run.story.spear, 'standing');
  Object.assign(run.hero, { x: PLACES.bigChest.x, z: PLACES.bigChest.z + 1 });
  events = step(run, { x: 0, z: 0 });
  assert.equal(run.powers.spear, true);
  assert.ok(events.some(e => e.type === 'power' && e.name === 'spear'));
  assert.equal(run.stepName, 'watcher');
  assert.ok(run.enemies.some(e => e.guard === 'watcher'));
});

test('the first fire: Flick\'s words, the film, memory 1 with Orrin, the counter learned, back at the bowl, "Jump."', () => {
  const run = createRun({ level: 'isle', seed: 4 });
  run.tale.phase = 'isle';
  run.stepName = 'free';
  const top = SPOTS.top;
  Object.assign(run.hero, { x: top.x, z: top.z, y: top.y, px: top.x, pz: top.z, py: top.y });
  const memory = newMemory(), seen = [];
  let t = 0;
  // Press the power button by the bowl, then let a careful player play on.
  for (; t < 60 * 60 && !seen.some(e => e.type === 'say' && e.line === 'jump'); t++) {
    const input = t < 3 ? { x: 0, z: 0, powerHeld: t === 1 } : run.part === 'terrace' ? BOTS.careful(run, memory) : { x: 0, z: 0 };
    seen.push(...step(run, input));
  }
  assert.deepEqual(run.lit, ['meadow']);
  assert.equal(run.powers.spear, true);
  for (const beat of ['leap', 'flame', 'column', 'sun', 'wave', 'bridge']) assert.ok(seen.some(e => e.type === 'film' && e.beat === beat), beat);
  assert.ok(seen.some(e => e.type === 'memory' && e.begun));
  assert.ok(seen.some(e => e.type === 'say' && e.line === 'm1Meet'));
  // Orrin answers the first try: "Again. But prettier." on a miss, "Yes. Once more" on a first counter.
  assert.ok(seen.some(e => e.type === 'say' && (e.line === 'm1Again' || e.line === 'm1Once')), 'Orrin answers the first try');
  assert.ok(seen.some(e => e.type === 'memory' && e.over));
  assert.equal(run.arts.counter, true);
  assert.equal(run.part, 'meadow');
  assert.ok(Math.hypot(run.hero.x - top.x, run.hero.z - top.z) < 6, 'back by the bowl');
  assert.ok(seen.some(e => e.type === 'say' && e.line === 'jump'));
  assert.equal(run.film ?? null, null);
});

test('the film and memory 1 skipped by holding give the same: lit, counter learned, back at the bowl', () => {
  const run = createRun({ level: 'isle', seed: 4 });
  run.tale.phase = 'isle';
  run.stepName = 'free';
  const top = SPOTS.top;
  Object.assign(run.hero, { x: top.x, z: top.z, y: top.y, px: top.x, pz: top.z, py: top.y });
  const seen = [];
  for (let t = 0; t < 30 * 60 && !seen.some(e => e.type === 'say' && e.line === 'jump'); t++) seen.push(...step(run, { x: 0, z: 0, powerHeld: t === 1 || t > 430 }));
  assert.deepEqual(run.lit, ['meadow']);
  assert.ok(seen.some(e => e.type === 'scene' && !e.on && e.skipped));
  assert.ok(seen.some(e => e.type === 'memory' && e.over && e.skipped));
  assert.equal(run.arts.counter, true);
  assert.equal(run.part, 'meadow');
});

test('first flight reaches the Hearth: off the bowl\'s crag after the memory, the cloak opens, the name comes once', () => {
  const run = createRun({ level: 'isle', seed: 4 });
  const bowl = isle.parts.find(p => p.name === 'meadow').anchors.find(p => p.y === 46);
  Object.assign(run.tale, { phase: 'isle', memory: 0 });
  run.lit = ['meadow'];
  run.arts = { ...(run.arts ?? {}), counter: true };
  Object.assign(run.story, { bowl: 'lit', jumpTold: true });
  run.stepName = 'free';
  Object.assign(run.hero, { x: bowl.x, z: bowl.z, y: bowl.y, px: bowl.x, pz: bowl.z, py: bowl.y });
  const d = Math.hypot(-bowl.x, -180 - bowl.z), ux = -bowl.x / d, uz = (-180 - bowl.z) / d;
  let titles = 0, hearth = null, air = false;
  for (let t = 0; t < 60 * 30 && hearth === null; t++) {
    const events = step(run, { x: ux, z: uz, jump: !air && t > 2, jumpHeld: true, camera: 0 });
    titles += events.filter(e => e.type === 'title').length;
    if (run.hero.air > 0) air = true;
    if (run.part === 'hearth') hearth = t;
  }
  assert.ok(hearth !== null, 'the glide from the crag reaches the Hearth');
  assert.equal(run.status, 'play');
  assert.equal(titles, 1);
});

test('the name does not come on a glide before Flick says jump', () => {
  const run = createRun({ level: 'isle', seed: 4 });
  const bowl = isle.parts.find(p => p.name === 'meadow').anchors.find(p => p.y === 46);
  run.lit = ['meadow'];
  Object.assign(run.story, { bowl: 'lit' });
  run.stepName = 'free';
  Object.assign(run.hero, { x: bowl.x, z: bowl.z, y: bowl.y, px: bowl.x, pz: bowl.z, py: bowl.y });
  let titles = 0;
  for (let t = 0; t < 240; t++) titles += step(run, { x: 0, z: -1, jump: t === 3, jumpHeld: true }).filter(e => e.type === 'title').length;
  assert.equal(titles, 0);
});

test('the meadow\'s four chests: the ruin\'s small one and three secrets, each its own name, each offers gifts', async () => {
  const { SECRET_CHESTS } = await import('../src/levels/isle/meadow/land.js');
  assert.equal(SECRET_CHESTS.length, 3);
  assert.equal(new Set([...SECRET_CHESTS.map(c => c.name), 'small']).size, 4);
  for (const chest of SECRET_CHESTS) {
    const run = createRun({ level: 'isle', seed: 3 });
    const at = { x: chest.room.x, z: chest.room.z, y: chest.y };
    Object.assign(run.hero, { ...at, px: at.x, pz: at.z, py: at.y, vy: 0 });
    let events = [];
    for (let i = 0; i < 30 && !events.some(e => e.type === 'chest'); i++) events = events.concat(step(run, {}));
    assert.ok(events.some(e => e.type === 'chest' && e.which === chest.name), chest.name);
    assert.ok(events.some(e => e.type === 'offer'), `${chest.name} offers`);
  }
});

test('the rock\'s slopes over 45° slide the hero down slowly; walls and flat tops do not', async () => {
  const { cragSteep, STACKS } = await import('../src/levels/isle/meadow/crag.js');
  for (const s of STACKS) assert.equal(cragSteep(s.x, s.z), null, `${s.name} top is flat`);
  const run = createRun({ level: 'isle', seed: 2 });
  const old = isle.steep;
  try {
    // A slope everywhere, east is down: he slides east, slower than a walk, and can jump off it.
    isle.steep = () => ({ gx: 1, gz: 0, slope: 1.5 });
    const x0 = run.hero.x;
    for (let i = 0; i < 60; i++) step(run, {});
    const moved = run.hero.x - x0;
    assert.ok(moved > 1.5 && moved < 5.5, `slid ${moved.toFixed(2)} m in 1 s`);
    step(run, { jump: true });
    for (let i = 0; i < 3; i++) step(run, { jumpHeld: true });
    assert.ok(run.hero.air > 0, 'he jumps off a slope');
  } finally { isle.steep = old; }
});

test('a teaching line comes at once: Orrin\'s new word replaces his line on screen and any of his waiting', async () => {
  const { createCaptions } = await import('../src/app/captions.js');
  const c = createCaptions();
  const line = (name, text) => ({ name, who: 'orrin', text, important: true });
  c.say(line('m1Meet', "Don't run from it. Meet it."));
  c.say(line('m1Again', 'Again. But prettier.'));
  c.say(line('m1Early', 'Too soon. Let it come to you.'), { replace: true });
  assert.equal(c.line?.name, 'm1Early');
  c.advance(20);
  assert.notEqual(c.line?.name, 'm1Again', 'the late line does not come after');
});

test('a save made in memory 1 reloads whole: in the meadow, the memory owed again; young Halden cannot fly off', async () => {
  const { keepIsle } = await import('../src/story.js');
  const { beginMemory } = await import('../src/levels/isle/terrace/index.js');
  const run = createRun({ level: 'isle', seed: 7 });
  run.lit = ['meadow']; run.powers.spear = true; run.tale.phase = 'isle'; run.tale.memory = 1;
  Object.assign(run.story, { bowl: 'lit' });
  run.stepName = 'free';
  // As the fire's light event leaves it: the meadow's fire done.
  run.parts.meadow = { ...(run.parts.meadow ?? {}), done: true };
  const events = [];
  beginMemory(run, events);
  for (let i = 0; i < 30; i++) step(run, {});
  assert.equal(run.part, 'terrace');
  assert.equal(run.arts.counter, false, 'the art is given at the end, not at the start');
  const saved = JSON.parse(JSON.stringify(keepIsle(run)));
  assert.equal(saved.part, 'meadow');
  const back = createRun({ level: 'isle', seed: 7, checkpoint: saved });
  assert.equal(back.part, 'meadow', 'the save is read back, not dropped');
  assert.equal(back.tale.memory, 1, 'the memory is still owed');
  // Young Halden has no cloak: a jump off the terrace does not open it.
  run.hero.air = 5; run.hero.vy = -1;
  for (let i = 0; i < 10; i++) step(run, { jump: i === 0, jumpHeld: true });
  assert.equal(run.hero.cloak ?? 0, 0);
});

test('a reload before the fire took makes the bowl cold again; one after it passes the film', async () => {
  const { keepIsle } = await import('../src/story.js');
  for (const [lit, bowl] of [[false, 'cold'], [true, 'lit']]) {
    const run = createRun({ level: 'isle', seed: 7 });
    run.stepName = 'free';
    run.lit = lit ? ['meadow'] : [];
    // As the fire's light leaves a run: the spear held, the meadow done, its memory owed (a valid save).
    if (lit) { run.powers.spear = true; run.tale.phase = 'isle'; run.tale.memory = 1; run.parts.meadow = { ...(run.parts.meadow ?? {}), done: true }; }
    Object.assign(run.story, { bowl: 'film', film: 80 });
    const back = createRun({ level: 'isle', seed: 7, checkpoint: JSON.parse(JSON.stringify(keepIsle(run))) });
    assert.equal(back.part, 'meadow');
    assert.equal(back.stepName, 'free', 'the save is read back, not dropped');
    assert.equal(back.story.bowl, bowl);
    assert.equal(back.film ?? null, null);
  }
});

test('a reload in the Watcher\'s fight puts a hero kept in the breach back in the court', async () => {
  const { keepIsle } = await import('../src/story.js');
  const run = FIGHTS.watcher.setup({ seed: 7 });
  run.gates.breach = 'open';
  Object.assign(run.hero, { x: -14.25, z: -23, px: -14.25, pz: -23, y: 1.6, py: 1.6 });
  for (let i = 0; i < 5; i++) step(run, {});
  const back = createRun({ level: 'isle', seed: 7, checkpoint: JSON.parse(JSON.stringify(keepIsle(run))) });
  assert.equal(back.stepName, 'watcher');
  assert.equal(back.gates.breach, 'shut');
  assert.ok(back.hero.x > -11.4, `hero at ${back.hero.x}`);
});

test('the eye of memory 1 turns the walk with it (the camera takes a stage\'s yaw)', async () => {
  const { createCamera } = await import('../src/camera.js');
  const rig = createCamera();
  rig.yaw = Math.PI * 3;
  assert.ok(Math.abs(Math.abs(rig.yaw) - Math.PI) < 1e-9);
});

test('a save made on a chest\'s gift screen reads back with the chest still to find, its gifts offered anew', async () => {
  const { keepIsle } = await import('../src/story.js');
  const { SECRET_CHESTS } = await import('../src/levels/isle/meadow/land.js');
  const chest = SECRET_CHESTS[0], run = createRun({ level: 'isle', seed: 3 });
  const at = { x: chest.room.x, z: chest.room.z, y: chest.y };
  Object.assign(run.hero, { ...at, px: at.x, pz: at.z, py: at.y, vy: 0 });
  for (let i = 0; i < 30 && run.status !== 'choosing'; i++) step(run, {});
  assert.equal(run.status, 'choosing');
  // A secret chest counts as found only once a gift is chosen.
  assert.ok(!run.story.found.includes(chest.name));
  const back = createRun({ level: 'isle', seed: 3, checkpoint: JSON.parse(JSON.stringify(keepIsle(run))) });
  assert.equal(back.status, 'play');
  assert.ok(!back.story.found.includes(chest.name));
  Object.assign(back.hero, { ...at, px: at.x, pz: at.z, py: at.y, vy: 0 });
  let events = [];
  for (let i = 0; i < 30 && !events.some(e => e.type === 'offer'); i++) events = events.concat(step(back, {}));
  assert.ok(events.some(e => e.type === 'offer'), 'its gifts are offered again');
});

test('the Watcher rises before his first blow: none while the drawn spear holds the hero, nor a second after', () => {
  const run = FIGHTS.watcher.setup({ seed: 3 });
  const e = run.enemies.find(f => f.guard === 'watcher');
  Object.assign(run.hero, { x: e.x, z: e.z + 6, px: e.x, pz: e.z + 6 });
  let first = null;
  for (let t = 0; t < 400 && first === null; t++) if (step(run, {}).some(ev => ev.type === 'tell')) first = t;
  assert.ok(first !== null && first >= 100, `first blow at tick ${first}`);
});

test('the rock\'s narrow ways are 2.7 m across, and walking along one keeps a hand\'s breadth from its edge', async () => {
  const { RAMPS, rampAt } = await import('../src/levels/isle/meadow/crag.js');
  const { EDGE } = await import('../src/levels/isle/meadow/script.js');
  for (const [i, r] of RAMPS.entries()) if (i !== 1) assert.ok(r.half >= 1.35, `ramp ${i} is ${r.half * 2} m`);
  // Ground across each ramp's whole width, all along it: no hole where the rock's box ends.
  for (const [i, r] of RAMPS.entries()) for (let k = 1; k < r.points.length; k++) {
    const [ax, az] = r.points[k - 1], [bx, bz] = r.points[k], l = Math.hypot(bx - ax, bz - az);
    for (let t = 0; t <= 1; t += .1) for (const o of [-1, -.5, 0, .5, 1]) {
      const x = ax + (bx - ax) * t - (bz - az) / l * o * (r.half - .05), z = az + (bz - az) * t + (bx - ax) / l * o * (r.half - .05);
      assert.notEqual(land(x, z), null, `ramp ${i} has a hole at ${x.toFixed(1)}, ${z.toFixed(1)}`);
    }
  }
  // Where the way falls away beside it (most of it runs in a cut with a rim of rock outside), a step from its outer edge,
  // walking up along it: the first such straight stretch of the way.
  const drops = (ramp, k) => {
    const [px, pz, py] = ramp.points[k - 1], [qx, qz, qy] = ramp.points[k], at = rampAt((px + qx) / 2, (pz + qz) / 2);
    return at && [2, -2].some(d => { const g = land((px + qx) / 2 + at.nx * d, (pz + qz) / 2 + at.nz * d); return g === null || g < (py + qy) / 2 - 3; });
  };
  const [r, k] = RAMPS.flatMap((ramp, i) => i === 1 ? [] : ramp.points.slice(1).map((_, j) => [ramp, j + 1])).find(([ramp, j]) => drops(ramp, j));
  const [ax, az, ay] = r.points[k - 1], [bx, bz, by] = r.points[k];
  const mx = (ax + bx) / 2, mz = (az + bz) / 2, w = rampAt(mx, mz);
  const sea = (sx, sz) => land(sx, sz) === null;
  const out = sea(mx + w.nx * 2, mz + w.nz * 2) ? 1 : -1;
  for (const [steer, pulled] of [[0, true], [1, false]]) {
    const run = createRun({ level: 'isle', seed: 1 });
    const x = mx + w.nx * out * (r.half - .1), z = mz + w.nz * out * (r.half - .1), y = (ay + by) / 2;
    Object.assign(run.hero, { x, z, px: x, pz: z, y, py: y, vy: 0, air: 0 });
    // Twenty steps on: straight ahead, the ramp's curve has not yet turned away under him.
    for (let t = 0; t < 20; t++) {
      const along = { x: w.tx, z: w.tz };
      step(run, { x: along.x + steer * w.nx * out * .6, z: along.z + steer * w.nz * out * .6 });
      if (run.hero.air) break;
    }
    const at = rampAt(run.hero.x, run.hero.z);
    if (pulled) assert.ok(at && at.half - at.gap >= EDGE.keep - .05, `kept ${(at?.half - at?.gap).toFixed(2)} m from the edge`);
    else assert.ok(!at || run.hero.air || at.half - at.gap < EDGE.keep - .05, 'one who steers out is let go');
  }
});

test('the shore: the shard trembles, a spark leaps into the lantern, Flick is found and speaks, then Tavi looks to the temple', async () => {
  const { SHORE } = await import('../src/levels/isle/meadow/script.js');
  const run = createRun({ level: 'isle', seed: 3, from: 'shore' });
  assert.equal(run.tale.phase, 'shore');
  const seen = [];
  for (let t = 0; t < SHORE.tremble + SHORE.leap + SHORE.rest + 30; t++) seen.push(...step(run, {}).map(e => ({ ...e, t })));
  const leap = seen.find(e => e.type === 'shard' && e.state === 'leap');
  assert.ok(seen.some(e => e.type === 'shard' && e.state === 'trembles'));
  assert.ok(leap, 'the spark leaps');
  assert.equal(run.tale.phase, 'isle', 'Flick is found');
  assert.ok(seen.some(e => e.type === 'say' && e.line === 'shoreSpark' && e.t === leap.t));
  assert.ok(seen.some(e => e.type === 'say' && e.line === 'shoreTemple' && e.t > leap.t));
  assert.ok(seen.some(e => e.type === 'say' && e.line === 'shoreRest'));
  // A start away from the cove (a fight, the lab's court) finds him at once, without the scene.
  const away = FIGHTS.watcher.setup({ seed: 3 });
  step(away, {});
  assert.equal(away.tale.phase, 'isle');
});

test('a blow on the Watcher\'s guard is told apart: the hit says guarded, its sound is the stone clang; open he takes it whole', async () => {
  const { SOUNDS } = await import('../src/sound/effects.js');
  const run = FIGHTS.watcher.setup({ seed: 3 });
  const e = run.enemies.find(f => f.guard === 'watcher');
  // Beside him, facing him, his calm still on: a plain cut lands on his guard.
  Object.assign(run.hero, { x: e.x, z: e.z + 2.2, px: e.x, pz: e.z + 2.2, fx: 0, fz: -1 });
  let hit = null;
  for (let t = 0; t < 40 && !hit; t++) hit = step(run, { strike: t === 0 }).find(ev => ev.type === 'hit') ?? null;
  assert.ok(hit, 'the cut lands');
  assert.equal(hit.guarded, true);
  assert.ok(hit.damage > 0 && hit.damage < 3, `on his guard a cut takes ${hit.damage}`);
  // Open (after his blow): no guard, the whole blow and more.
  Object.assign(e, { state: 'open', stateTick: 0, stateTicks: 60 });
  run.hero.touched = [];
  let open = null;
  for (let t = 0; t < 60 && !open; t++) open = step(run, { strike: t % 20 === 0 }).find(ev => ev.type === 'hit') ?? null;
  assert.ok(open && !open.guarded && open.damage > 10, `open he takes ${open?.damage}`);
  assert.equal(SOUNDS.hit.choose(hit), 'ward');
  assert.notEqual(SOUNDS.hit.choose(open), 'ward');
});

test('mashing his guard: the second blow braces him (seams flare, Flick once), and no shove comes within 20 ticks of it', async () => {
  const { BRACE } = await import('../src/guardian.js');
  const run = FIGHTS.watcher.setup({ seed: 3 });
  const e = run.enemies.find(f => f.guard === 'watcher');
  Object.assign(run.hero, { x: e.x, z: e.z + 2.2, px: e.x, pz: e.z + 2.2, fx: 0, fz: -1 });
  const seen = [];
  for (let t = 0; t < 100; t++) {
    e.state = 'move'; e.calm = run.tick + 10;                       // held still and guarded: only the guard is tested
    seen.push(...step(run, { strike: t % 14 === 0 }).map(ev => ({ ...ev, t: run.tick })));
  }
  const brace = seen.find(ev => ev.type === 'brace'), shove = seen.find(ev => ev.type === 'shrug');
  assert.ok(brace, 'he braces');
  assert.ok(seen.some(ev => ev.type === 'say' && ev.line === 'guardAngry'));
  assert.equal(seen.filter(ev => ev.type === 'say' && ev.line === 'guardAngry').length, 1);
  assert.ok(shove, 'mashing on, he shoves');
  assert.ok(shove.t - brace.t >= BRACE, `shove ${shove.t - brace.t} ticks after the brace`);
});

test('the way back: before the first fire every place one reaches on foot, on the meadow and on the Hearth up to the closed parts\' walls, leads back to the court (2 m grid)', async () => {
  const { wayBack } = await import('../src/lab/reach.js');
  const { CHASM_STEPS } = await import('../src/levels/isle/meadow/land.js');
  const result = wayBack({ step: 2 });
  assert.ok(result.courtFromStart, 'the shore reaches the court');
  assert.ok(result.reachable > 1000, `${result.reachable} places`);
  // One who leaps the chasm early walks on into the Hearth: its land is searched too.
  assert.ok(result.byPart.hearth > 1000 && result.byPart.meadow > 1000, JSON.stringify(result.byPart));
  assert.deepEqual(Object.keys(result.byPart).sort(), ['hearth', 'meadow']);
  assert.deepEqual(result.trapped, []);
  // The fallen blocks in the chasm stand, each a jump above the last.
  for (let i = 1; i < CHASM_STEPS.length; i++) assert.ok(CHASM_STEPS[i].y - CHASM_STEPS[i - 1].y <= 1, 'a jump climbs each');
  for (const s of CHASM_STEPS) assert.equal(land(s.x, s.z), s.y);
});

test('the chasm can be leapt early (full haste, a jump at the rim, an air dash late in the fall), so its way back matters', async () => {
  const { GORGE } = await import('../src/levels/isle/meadow/land.js');
  const floorAt = (x, z) => LEVELS.isle.floor(x, z, 200, null)?.y ?? null;
  const run = createRun({ level: 'isle', seed: 1 });
  run.tale.phase = 'isle';
  Object.assign(run.hero, { x: -5, z: -86, px: -5, pz: -86, y: floorAt(-5, -86), py: floorAt(-5, -86), vy: 0, air: 0, fx: 0, fz: -1 });
  let jumped = -1;
  for (let t = 0; t < 240; t++) {
    const h = run.hero, jump = jumped < 0 && !h.air && floorAt(h.x, h.z - .6) === null;
    if (jump) jumped = t;
    step(run, { x: 0, z: -1, run: true, jump, jumpHeld: jumped >= 0, dash: jumped >= 0 && t === jumped + 28 });
    if (jumped >= 0 && t > jumped + 3 && !run.hero.air) break;
  }
  assert.ok(run.hero.z < GORGE.chasm.z0 && run.hero.state !== 'fallen', `landed at ${run.hero.z.toFixed(1)}`);
});

/** A careful walker along a polyline [x, z]: keeps to its middle, looks 1.5 m ahead. How far he got, and his falls. */
function walkAlong(run, way, ticks) {
  const len = [0];
  for (let i = 1; i < way.length; i++) len.push(len[i - 1] + Math.hypot(way[i][0] - way[i - 1][0], way[i][1] - way[i - 1][1]));
  const ahead = s => {
    let i = 1;
    while (i < way.length - 1 && len[i] < s) i++;
    const f = Math.min(1, Math.max(0, (s - len[i - 1]) / (len[i] - len[i - 1] || 1)));
    return [way[i - 1][0] + (way[i][0] - way[i - 1][0]) * f, way[i - 1][1] + (way[i][1] - way[i - 1][1]) * f];
  };
  let done = 0, k = 1, fell = 0;
  for (let t = 0; t < ticks && done < len.at(-1) - .5; t++) {
    const h = run.hero;
    let best = Infinity, bd = done, bk = k;
    for (let i = k; i < Math.min(way.length, k + 4); i++) {
      const [ax, az] = way[i - 1], [bx, bz] = way[i], ex = bx - ax, ez = bz - az, l2 = ex * ex + ez * ez || 1;
      const f = Math.min(1, Math.max(0, ((h.x - ax) * ex + (h.z - az) * ez) / l2)), d = Math.hypot(h.x - ax - ex * f, h.z - az - ez * f);
      if (d < best - 1e-6) { best = d; bd = len[i - 1] + f * Math.sqrt(l2); bk = i; }
    }
    if (bd >= done) { done = bd; k = bk; }
    const [wx, wz] = ahead(done + 1.5), dx = wx - h.x, dz = wz - h.z, d = Math.hypot(dx, dz) || 1;
    step(run, { x: dx / d, z: dz / d });
    if (h.state === 'fallen') fell++;
  }
  return { done, length: len.at(-1), fell };
}

test('the grotto\'s way at the sea: from the ledge north of the low stack into the cleft under the lip, no fall', async () => {
  const { GROTTO } = await import('../src/levels/isle/meadow/crag.js');
  const run = createRun({ level: 'isle', seed: 2 });
  run.tale.phase = 'isle'; run.stepName = 'free'; run.gates.breach = 'open'; run.gates.heap = 'open';
  const start = { x: -20, z: -23 }, y0 = land(start.x, start.z);
  Object.assign(run.hero, { x: start.x, z: start.z, px: start.x, pz: start.z, y: y0, py: y0, vy: 0, air: 0 });
  const r = walkAlong(run, [[start.x, start.z], ...RAMPS[1].points.map(([x, z]) => [x, z])], 60 * 40);
  assert.ok(r.done >= r.length - .5, `stopped ${r.done.toFixed(0)} m along ${r.length.toFixed(0)} m`);
  assert.equal(r.fell, 0);
  assert.ok(Math.hypot(run.hero.x - GROTTO.x, run.hero.z - GROTTO.z) < 1.5 && run.hero.y < 2, 'in the grotto');
});

test('a walker climbs the crag by the rules alone: from the court along the ledge and every ramp up to the bowl', () => {
  const run = createRun({ level: 'isle', seed: 2 });
  run.tale.phase = 'isle'; run.stepName = 'free';
  // The Watcher has thrown the court's west wall down and swept its heap away.
  run.gates.breach = 'open'; run.gates.heap = 'open';
  const start = { x: -2, z: -23 }, y0 = land(start.x, start.z);
  Object.assign(run.hero, { x: start.x, z: start.z, px: start.x, pz: start.z, y: y0, py: y0, vy: 0, air: 0, fx: -1, fz: 0 });
  // The ledge to the low stack's ramp, then the goat's way: every ramp but the grotto's, end to end. He keeps to the
  // middle of the way and looks 1.5 m ahead along it (a careful walker, not one who cuts corners).
  const way = [[start.x, start.z], [-24.6, -23], ...GOAT_PATH.map(([x, z]) => [x, z])], top = SPOTS.top;
  const len = [0];
  for (let i = 1; i < way.length; i++) len.push(len[i - 1] + Math.hypot(way[i][0] - way[i - 1][0], way[i][1] - way[i - 1][1]));
  const ahead = s => {
    let i = 1;
    while (i < way.length - 1 && len[i] < s) i++;
    const f = Math.min(1, Math.max(0, (s - len[i - 1]) / (len[i] - len[i - 1] || 1)));
    return [way[i - 1][0] + (way[i][0] - way[i - 1][0]) * f, way[i - 1][1] + (way[i][1] - way[i - 1][1]) * f];
  };
  let done = 0, k = 1, fell = 0;
  for (let t = 0; t < 60 * 150 && done < len.at(-1) - .5; t++) {
    const h = run.hero;
    let best = Infinity, bd = done, bk = k;
    for (let i = k; i < Math.min(way.length, k + 4); i++) {
      const [ax, az] = way[i - 1], [bx, bz] = way[i], ex = bx - ax, ez = bz - az, l2 = ex * ex + ez * ez || 1;
      const f = Math.min(1, Math.max(0, ((h.x - ax) * ex + (h.z - az) * ez) / l2)), d = Math.hypot(h.x - ax - ex * f, h.z - az - ez * f);
      if (d < best - 1e-6) { best = d; bd = len[i - 1] + f * Math.sqrt(l2); bk = i; }
    }
    if (bd >= done) { done = bd; k = bk; }
    const [wx, wz] = ahead(done + 1.5), dx = wx - h.x, dz = wz - h.z, d = Math.hypot(dx, dz) || 1;
    step(run, { x: dx / d, z: dz / d });
    if (h.state === 'fallen') fell++;
  }
  assert.ok(done >= len.at(-1) - .5, `stopped ${done.toFixed(0)} m along a way of ${len.at(-1).toFixed(0)} m`);
  assert.equal(fell, 0, 'never fell');
  assert.ok(Math.abs(run.hero.y - top.y) < .6 && Math.hypot(run.hero.x - top.x, run.hero.z - top.z) < 8, `ends at ${run.hero.x.toFixed(1)}, ${run.hero.z.toFixed(1)}, ${run.hero.y.toFixed(1)}`);
});

test('the Hearth before the meadow\'s fire (one who leapt the chasm): nobody, no story, no clue; the bench still heals and keeps the day', async () => {
  const { SPOT } = await import('../src/levels/isle/hearth/land.js');
  const { BENCH, FIRE_PLACE } = await import('../src/levels/isle/hearth/village.js');
  const visit = lit => {
    const run = createRun({ level: 'isle', seed: 2 });
    run.tale.phase = 'isle';
    run.lit = lit;
    const put = p => Object.assign(run.hero, { x: p.x, z: p.z, px: p.x, pz: p.z, y: isle.floor(p.x, p.z, 200, null).y, py: isle.floor(p.x, p.z, 200, null).y, vy: 0, air: 0 });
    put(SPOT);
    const seen = [];
    const walkTo = (p, near) => {
      for (let t = 0; t < 60 * 20; t++) {
        const dx = p.x - run.hero.x, dz = p.z - run.hero.z, d = Math.hypot(dx, dz);
        if (d < near) return true;
        seen.push(...step(run, { x: dx / d, z: dz / d, camera: 0 }));
      }
      return false;
    };
    assert.ok(walkTo({ x: FIRE_PLACE.x, z: FIRE_PLACE.z + FIRE_PLACE.r + 1 }, .5), 'walks to the cold fire');
    run.hero.hearts = 1;
    const by = { x: BENCH.x + (FIRE_PLACE.x - BENCH.x) * .3, z: BENCH.z + (FIRE_PLACE.z - BENCH.z) * .3 };
    put(by);
    assert.ok(walkTo(BENCH, 1.2), 'walks to the bench');
    for (let t = 0; t < 30; t++) seen.push(...step(run, { x: 0, z: 0, camera: 0 }));
    assert.equal(run.part, 'hearth');
    assert.equal(run.status, 'play');
    return { run, seen };
  };
  const cold = visit([]);
  const lines = cold.seen.filter(e => e.type === 'say').map(e => e.line);
  assert.deepEqual(lines.filter(l => l !== 'closed'), [], 'Flick keeps the Hearth\'s clues while the meadow is cold');
  assert.ok(!cold.seen.some(e => e.type === 'bench'), 'no word for a warm fire');
  assert.ok(cold.seen.some(e => e.type === 'save' && e.why === 'rest'), 'the bench keeps the day');
  assert.equal(cold.run.hero.hearts, cold.run.hero.maxHearts, 'the bench heals');
  assert.ok(!cold.seen.some(e => ['spawn', 'fightStart', 'title', 'film', 'kindle', 'ignite'].includes(e.type)), 'nothing starts');
  assert.ok(!cold.run.enemies.some(e => e.hp > 0 && isle.partAt(e.x, e.z) === 'hearth'), 'nobody is there');
  // After the fire the same walk brings the clues and the bench's word.
  const warm = visit(['meadow']);
  const warmLines = warm.seen.filter(e => e.type === 'say').map(e => e.line);
  assert.ok(warmLines.includes('clueRoad') && warmLines.includes('clueFlame'), warmLines.join());
  assert.ok(warm.seen.some(e => e.type === 'bench'));
});

test('the meadow\'s trees on the crag stand on its rock: no trunk foot more than 5 cm over the picture\'s surface', async () => {
  const { cragTrees } = await import('../src/view/stages/isle/meadow/full/cragdress.js');
  const { rockTop } = await import('../src/levels/isle/meadow/crag.js');
  const trees = cragTrees();
  assert.ok(trees.length >= 3, `${trees.length} trees`);
  // makeTrees sinks each trunk .3 m: its foot is at y - .3; the rock round the foot may not be lower than that by 5 cm
  for (const t of trees) for (const [dx, dz] of [[0, 0], [.4, 0], [-.4, 0], [0, .4], [0, -.4]]) {
    const r = rockTop(t.x + dx, t.z + dz);
    assert.ok(r !== null && t.y - .3 <= r + .05, `tree at ${t.x.toFixed(1)}, ${t.z.toFixed(1)}: foot ${(t.y - .3).toFixed(2)} over rock ${r}`);
  }
});

test('the toys on the mountain stand on its picture: no foot more than 5 cm over the rock that is drawn', async () => {
  const { rockTop } = await import('../src/levels/isle/meadow/crag.js');
  // A toy is on the mountain where the rock is drawn under it and it stands above the meadow's floor.
  const high = THINGS.filter(t => rockTop(t.x, t.z) !== null && t.y > 6);
  assert.ok(high.length >= 3, `${high.length} toys on the mountain`);
  // Round its foot, as wide as the toy: a pot's base about .2 m, a crate's half side .35 m.
  const foot = { pot: .2, gourd: .2, barrel: .3, crate: .35 };
  for (const t of high) for (const [dx, dz] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) {
    const r = rockTop(t.x + dx * (foot[t.kind] ?? .35), t.z + dz * (foot[t.kind] ?? .35));
    assert.ok(r !== null && t.y <= r + .05, `${t.kind} ${t.id} at ${t.x.toFixed(1)}, ${t.z.toFixed(1)}: foot ${t.y.toFixed(2)} over rock ${r}`);
  }
});

test('the crag\'s blades stand on its rock: read from the real world texture between its texels, none stands off the drawn surface', async () => {
  const THREE = await import('three');
  const { makeWorldTexture, AREA, STEP } = await import('../src/view/stages/isle/meadow/full/land.js');
  const { rockTop, crag } = await import('../src/levels/isle/meadow/crag.js');
  const { surface } = await import('../src/levels/isle/meadow/land.js');
  const { texture } = await makeWorldTexture(async () => {});
  const data = texture.image.data, w = texture.image.width, h = texture.image.height, f = THREE.DataUtils.fromHalfFloat;
  const at = (i, j, c) => f(data[(j * w + i) * 4 + c]);
  // Every point the shader may read near the crag, as it reads it: height and grass interpolated between four texels.
  // Where the grass lets a blade grow (over .04), its height must be the drawn surface's, within 10 cm.
  let blades = 0;
  const failures = [];
  for (let x = -142; x < -14; x += .23) for (let z = -45; z < 23; z += .23) {
    const fx = (x - AREA.x0) / STEP - .5, fz = (z - AREA.z0) / STEP - .5, i = Math.floor(fx), j = Math.floor(fz), u = fx - i, v = fz - j;
    const mix4 = c => at(i, j, c) * (1 - u) * (1 - v) + at(i + 1, j, c) * u * (1 - v) + at(i, j + 1, c) * (1 - u) * v + at(i + 1, j + 1, c) * u * v;
    if (mix4(1) <= .04) continue;
    const rock = Math.max(rockTop(x, z) ?? -Infinity, crag(x, z, false) ?? -Infinity);
    if (rock < 3.5) continue;                                  // only the crag's own: the sea's shore, low floors and the court are not
    const y = mix4(0), ground = Math.max(rock, surface(x, z));
    blades++;
    // Over the rock by more than 25 cm it hangs in the air (the map, 1 m, and the texels, 0.5 m, bend a sloping ledge a
    // little apart); more than a metre under a high top it hangs under a thin roof (the low stones by the sea only hide it).
    if (y > ground + .25 || ground > 6 && y < ground - 1) failures.push(`${x.toFixed(1)},${z.toFixed(1)}: blade at ${y.toFixed(1)}, rock at ${ground.toFixed(1)}`);
  }
  assert.ok(blades > 500, `${blades} blade places sampled`);
  assert.deepEqual(failures.slice(0, 12), [], `${failures.length} blade places off the rock`);
});

test('the first look comes once, where the way meets the open meadow, names the mountain, and no foe begins an attack during it', async () => {
  const walk = (foe) => {
    const run = createRun({ level: 'isle', seed: 3 });
    run.tale.phase = 'isle';
    run.stepName = 'grass';
    run.enemies = [];
    const y = isle.floor(5, 62, 200, null).y;
    Object.assign(run.hero, { x: 5, z: 62, px: 5, pz: 62, y, py: y, vy: 0, air: 0, fx: 0, fz: -1 });
    if (foe) { const e = { type: 'blob', hp: 1, x: 5, z: 50, y, state: 'idle', stateTick: 0, id: 99 }; run.enemies.push(e); }
    const seen = [];
    for (let t = 0; t < 60 * 4; t++) seen.push(...step(run, { x: 0, z: -1, camera: 0 }));
    return seen;
  };
  const looks = walk(false).filter(e => e.type === 'firstLook');
  assert.equal(looks.length, 1, 'once');
  assert.ok(walk(false).some(e => e.type === 'say' && e.line === 'firstLook'));
  // A foe farther off that would come for him: no attack begins while the look runs (4 s from it).
  const run = createRun({ level: 'isle', seed: 3 });
  run.tale.phase = 'isle';
  run.stepName = 'grass';
  run.enemies = [];
  const y = isle.floor(5, 62, 200, null).y;
  Object.assign(run.hero, { x: 5, z: 62, px: 5, pz: 62, y, py: y, vy: 0, air: 0, fx: 0, fz: -1 });
  const { addEnemy } = await import('../src/enemies.js');
  let lookAt = null, tellAt = null, foe = null;
  for (let t = 0; t < 60 * 10; t++) {
    const events = step(run, { x: 0, z: lookAt === null ? -1 : 0, camera: 0 });
    if (lookAt === null && events.some(e => e.type === 'firstLook')) {
      lookAt = run.tick;
      foe = addEnemy(run, 'blot', { x: run.hero.x, z: run.hero.z - 3 }, 'move', []);
    }
    if (foe && tellAt === null && events.some(e => e.type === 'tell' && e.id === foe.id)) tellAt = run.tick;
  }
  assert.ok(lookAt !== null, 'the look came');
  assert.ok(tellAt !== null && tellAt - lookAt >= 4 * 60, `a foe began an attack ${tellAt - lookAt} ticks after the look began`);
});

test('the high rest is level only on the rock, and the bowl\'s parapet is solid', async () => {
  const { parapet, BOWL } = await import('../src/levels/isle/meadow/crag.js');
  // East of the bowl the rest's outline ran on past the rock's edge: there is no floor at its height now.
  const past = land(-39.49, -33.6);
  assert.ok(past === null || past < 40, `floor at ${past} past the rock`);
  // Walk into a parapet block from the paving: he stops in front of it.
  const run = createRun({ level: 'isle', seed: 2 });
  run.tale.phase = 'isle'; run.stepName = 'free';
  const p = parapet()[0], dx = p.x - BOWL.x, dz = p.z - BOWL.z, d = Math.hypot(dx, dz);
  const sx = BOWL.x + dx / d * 3, sz = BOWL.z + dz / d * 3;
  Object.assign(run.hero, { x: sx, z: sz, px: sx, pz: sz, y: BOWL.y, py: BOWL.y, vy: 0, air: 0 });
  for (let t = 0; t < 90; t++) step(run, { x: dx / d, z: dz / d });
  assert.ok(Math.hypot(run.hero.x - BOWL.x, run.hero.z - BOWL.z) < 4.3, 'stopped at the parapet');
});

test('the stones the fallen wall leaves lie on the court\'s drawn floor: none over the ledge\'s edge or the sea', async () => {
  const { rubbleLay } = await import('../src/view/stages/isle/meadow/full/breach.js');
  const { height } = await import('../src/view/stages/isle/meadow/full/land.js');
  const { BREACH } = await import('../src/levels/isle/meadow/land.js');
  const stones = rubbleLay();
  assert.ok(stones.length >= 4);
  for (const s of stones) {
    // The court's paved floor reaches the breach's outer face; the ledge beyond is drawn narrower than its rules.
    assert.ok(s.x >= BREACH.x0, `a stone out on the ledge at ${s.x}`);
    for (const [dx, dz] of [[0, 0], [s.w / 2, 0], [-s.w / 2, 0], [0, s.d / 2], [0, -s.d / 2]]) {
      const g = height(s.x + dx, s.z + dz);
      assert.ok(g !== null && Math.abs(s.y - g) <= .05, `stone at ${s.x}, ${s.z.toFixed(2)}: foot ${s.y} over ground ${g}`);
    }
    // Off the middle of the way through the gap.
    assert.ok(Math.abs(s.z - (BREACH.z0 + BREACH.z1) / 2) > .9, `a stone in the way at ${s.z}`);
  }
});
