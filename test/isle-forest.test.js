import test from 'node:test';
import assert from 'node:assert/strict';
import { createRun, step } from '../src/sim.js';
import { keepIsle } from '../src/story.js';
import { floor } from '../src/levels/ground.js';
import { LEVELS } from '../src/levels/index.js';
import { worldOf, whole } from '../src/toys.js';
import { BOUNDS, ELDER, EMBER, FLOOR, GLADE, POOL, SPOTS, inBed, land } from '../src/levels/isle/forest/land.js';
import { MUSHROOMS, RIDDLE } from '../src/levels/isle/forest/toys.js';
import { ROOTS, SLEEP_ROOT, STATIONS, TORCHES, onBoard, points } from '../src/levels/isle/forest/antler.js';
import { FOREST_LINES } from '../src/levels/isle/forest/words.js';
import { PLACES, sample } from '../src/levels/isle/forest/antlerPath.js';
import { BOTS, newMemory } from '../src/lab/bots.js';
import { SPOT } from '../src/levels/isle/hearth/land.js';
import { roadHolds } from '../src/lab/road.js';
import { ROAD } from '../src/levels/isle/forest/toys.js';

const isle = LEVELS.isle;

/** A run on the isle after the meadow's fire, spear in hand, in the forest. */
function forestRun(seed = 1) {
  const run = createRun({ level: 'isle', seed });
  run.tale.phase = 'isle';
  run.lit = ['meadow'];
  run.powers.spear = true;
  isle.goTo(run, 'forest', []);
  return run;
}
function put(run, x, z, y, fx = -1, fz = 0) {
  y ??= floor(run, x, z, 100).y;
  const under = floor(run, x, z, y);
  Object.assign(run.hero, { x, z, y, px: x, pz: z, py: y, fx, fz, vx: 0, vz: 0, vy: 0, air: 0, on: under?.id ?? 0, top: y, state: 'move', stateTick: 0 });
}
const play = (run, order, n) => { const ev = []; for (let i = 0; i < n; i++) ev.push(...step(run, order)); return ev; };
const strikeAt = (run, n = 1) => { for (let k = 0; k < n; k++) { play(run, { strike: true }, 1); play(run, {}, 36); } };
const now = run => points(run.story.antler, sample(run.story.antler.clip, (run.tick - run.story.antler.since) / 60));

test('forest anchors stand on fixed support, and the road holds from the way in to the glade', () => {
  const run = forestRun();
  for (const [name, a] of Object.entries(SPOTS)) {
    const under = floor(run, a.x, a.z, a.y + .2);
    assert.ok(under && Math.abs(under.y - a.y) < .05, `${name} stands: ${a.y} vs ${under?.y}`);
    assert.ok(isle.fixedSupport(under.id, run), `${name} on fixed support`);
  }
  const to = ['hall', 'riddle', 'glade', 'elder', 'well'].map(name => ({ name, ...SPOTS[name] }));
  const held = roadHolds(run, { from: SPOTS.entry, to, bounds: { x0: BOUNDS.x0 + 20, x1: BOUNDS.x1, z0: -290, z1: -180 } });
  assert.deepEqual(held.missing, []);
  void ROAD;
});

test('the riddle: embers stop at the moss; cut, the fire burns the dead tree over the pool and opens the ring, on 20 seeds', () => {
  for (let seed = 1; seed <= 20; seed++) {
    const run = forestRun(seed);
    put(run, -124, -203);
    play(run, {}, 300);
    assert.ok(RIDDLE.ring.every(t => whole(run, t)), 'the moss holds the fire');
    for (const m of RIDDLE.moss) { put(run, m.x, m.z - 2.4, undefined, 0, 1); strikeAt(run, 2); }
    assert.ok(RIDDLE.moss.every(m => !whole(run, m)), `seed ${seed}: moss cut`);
    put(run, -124, -203);
    play(run, {}, 60 * 30);
    assert.ok([8, 9, 10].includes(worldOf(run).fallen[RIDDLE.deadwood.id]), `seed ${seed}: the dead tree lies across the water`);
    assert.ok(run.story.ring, `seed ${seed}: the ring opened`);
  }
});

test('the dead tree struck on the lip (a blade lit by the embers beside it burns it first) lies over the water, the way it leans', () => {
  for (const fz of [-.7, 0, .7]) {
    const run = forestRun(2), d = RIDDLE.deadwood, n = Math.hypot(1, fz);
    for (let k = 0; k < 4; k++) { put(run, d.x + 1.3, d.z, undefined, -1 / n, fz / n); strikeAt(run); }
    // Out of its fire, as a person steps back from a burning tree.
    put(run, -124, -203);
    play(run, {}, 420);
    const dir = worldOf(run).fallen[d.id];
    assert.ok([8, 9, 10].includes(dir), `struck facing ${fz}: fell ${dir}`);
  }
});

test('the burning tree gives the flame in under 7 s, its lines at their beats; held power skips it at once', () => {
  const run = forestRun(3);
  put(run, EMBER.x + 2, EMBER.z);
  const ev = play(run, {}, 7 * 60);
  const says = ev.filter(e => e.type === 'say').map(e => e.line);
  assert.ok(says.indexOf('emberHello') < says.indexOf('emberRude') && says.includes('flameTaken'), says.join());
  assert.equal(run.story.flame, 'taken');
  assert.ok(run.powers.flame);
  assert.ok(ev.some(e => e.type === 'save' && e.why === 'power'));
  const quick = forestRun(4);
  put(quick, EMBER.x + 2, EMBER.z);
  play(quick, { powerHeld: true }, 40);
  assert.equal(quick.story.flame, 'taken');
});

/** Four torches lit from his back, as a player would, with the flame. */
function lightTorches(run) {
  run.powers.flame = true;
  const s = run.story;
  for (const name of TORCHES) {
    const t = now(run).torches[name], c = s.board.pose, dx = c.x - t.x, dz = c.z - t.z, d = Math.hypot(dx, dz);
    put(run, t.x + dx / d * 1.6, t.z + dz / d * 1.6, c.y, -dx / d, -dz / d);
    strikeAt(run);
  }
}

test('the glade rises only with the hero on his back, carries him, and gives control back within 4 s', () => {
  const run = forestRun(5), s = run.story;
  lightTorches(run);
  assert.equal(s.antler.mode, 'wake');
  let lowest = Infinity;
  let held = -1;
  for (let t = 0; t < 300; t++) {
    play(run, { x: Math.sin(t / 20) * .4, z: Math.cos(t / 20) * .4 }, 1);
    if (run.hero.locked > run.tick) held = t;
    // Against the board as it stood when it carried him (the tick before): its top under his feet, its tilt included.
    if (run.hero.on === 'antler') {
      const p = s.board.prev, c = Math.cos(p.yaw), n = Math.sin(p.yaw), dx = run.hero.x - p.x, dz = run.hero.z - p.z;
      const top = p.y + (dx * c + dz * n) * Math.tan(p.pitch) + (-dx * n + dz * c) * Math.tan(p.roll);
      lowest = Math.min(lowest, run.hero.y - top);
    }
  }
  assert.ok(held >= 0 && held < 240, `held while he rises, at most 4 s: last held tick ${held}`);
  assert.equal(s.antler.mode, 'fight');
  assert.ok(s.board.pose.y > FLOOR + 10, `up 11 m: ${s.board.pose.y}`);
  assert.ok(lowest > -.4, `never under the board's top: ${lowest}`);
  // Torches lit from the ground: he waits and breathes.
  const ground = forestRun(6);
  ground.powers.flame = true;
  ground.story.torches = [true, true, true, true];
  put(ground, GLADE.x + 14, GLADE.z);
  const ev = play(ground, {}, 300);
  assert.equal(ground.story.antler.mode, 'sleep');
  assert.ok(ev.some(e => e.type === 'breathe'));
});

/** One blow from his back on root `name`, the blade lit or cold. */
function strikeRootOf(run, name, fire) {
  const s = run.story, p = now(run).roots[name], c = s.board.pose, dx = c.x - p.x, dz = c.z - p.z, d = Math.hypot(dx, dz);
  put(run, p.x + dx / d * 1.3, p.z + dz / d * 1.3, undefined, -dx / d, -dz / d);
  const u = floor(run, run.hero.x, run.hero.z, c.y + 1);
  Object.assign(run.hero, { y: u.y, py: u.y, on: u.id });
  run.hero.litUntil = fire ? run.tick + 600 : 0;
  run.hero.hearts = run.hero.maxHearts;
  const ev = play(run, { strike: true }, 1);
  ev.push(...play(run, {}, 36));
  return ev;
}

test('three roots end his first part at exactly two thirds, with borrowed fire too; steel only sparks', () => {
  const run = forestRun(7), s = run.story;
  lightTorches(run);
  play(run, {}, 320);
  run.powers.flame = false;
  const e = run.enemies.find(f => f.guard === 'antler');
  const strikeRoot = (name, fire) => strikeRootOf(run, name, fire);
  const steel = strikeRoot('front', false);
  assert.ok(steel.some(x => x.type === 'spark' && x.kind === 'root'), 'steel sparks');
  assert.equal(s.roots.front, 0);
  for (const name of ROOTS) for (let k = 0; k < 3; k++) strikeRoot(name, true);
  assert.ok(Math.abs(e.hp - e.maxHp * 2 / 3) < 1e-6, `${e.hp} of ${e.maxHp}`);
  assert.ok(['shift', 'move', 'tell', 'stun'].includes(e.state) && (e.part === 1 || e.state === 'shift'));
});

/** The hero falls where he stands; the retry comes. */
function defeat(run) {
  Object.assign(run.hero, { hearts: 0 });
  run.status = 'down';
  run.downTick = 0;
  return play(run, {}, run.tuning.stage.retry + 1);
}

test('the ride, once won, is never played again: a defeat in part 2 or 3 begins at part 2, back in reach within 3 s', () => {
  const run = forestRun(7);
  // The glade's door is the fight's entrance (the last safe place before his back).
  put(run, SPOTS.door.x, SPOTS.door.z);
  play(run, {}, 5);
  // A defeat on his back keeps nothing.
  lightTorches(run);
  play(run, {}, 320);
  defeat(run);
  let e = run.enemies.find(f => f.guard === 'antler');
  assert.equal(e.part, 0);
  assert.equal(e.hp, e.maxHp);
  play(run, {}, 30);
  for (const name of ROOTS) for (let k = 0; k < 3; k++) strikeRootOf(run, name, true);
  for (let t = 0; t < 600 && e.part < 1; t++) play(run, {}, 1);
  assert.equal(e.part, 1, 'part 2 begun');
  for (const later of [1, 2]) {
    if (later === 2) e.part = 2;
    defeat(run);
    e = run.enemies.find(f => f.guard === 'antler');
    assert.equal(e.part, 1, `after a defeat in part ${later + 1}: part 2`);
    assert.ok(Math.abs(e.hp - e.maxHp * 2 / 3) < 1e-6, `${e.hp} of ${e.maxHp}`);
    assert.deepEqual(run.story.roots, { front: 5, middle: 5, rear: 5 });
    assert.ok(Math.hypot(run.hero.x - GLADE.x, run.hero.z - GLADE.z) < GLADE.r, 'the hero on the glade');
    // Walking at him: in sword reach of his body within 3 s, and no blow lands before.
    let reach = -1;
    const hearts = run.hero.hearts;
    for (let t = 0; t < 180 && reach < 0; t++) {
      const dx = e.x - run.hero.x, dz = e.z - run.hero.z, d = Math.hypot(dx, dz);
      if (d - e.radius < 2) reach = t;
      else play(run, { x: dx / d, z: dz / d, fx: dx / d, fz: dz / d }, 1);
    }
    assert.ok(reach >= 0, `in reach after ${reach} ticks`);
    assert.equal(run.hero.hearts, hearts);
  }
});

test('the forest as the second fire: its bowl burns once the light is taken, memory 2 plays (here skipped), the plunge given, kept over a reload', () => {
  const run = forestRun(5), s = run.story;
  // As the real way leaves him: the meadow's memory gave the counter, the burning tree the flame.
  Object.assign(run.arts, { counter: true });
  run.powers.flame = true;
  run.parts.meadow.done = true;
  // His fight won, he lies in his bed: the bowl on his back is ready.
  Object.assign(s, { ring: true, flame: 'taken', torches: [true, true, true, true], fight: { won: true } });
  Object.assign(s.antler, { mode: 'rest', clip: 'Rest', since: run.tick, root: { ...SLEEP_ROOT } });
  play(run, {}, 2);
  const bowl = onBoard(s.antler.root, sample('Rest', 0), PLACES.bowl);
  put(run, bowl.x, bowl.z, s.board.pose.y + .5);
  play(run, {}, 30);
  const pressed = play(run, { powerHeld: true }, 1);
  assert.ok(pressed.some(e => e.type === 'light'), 'the light is asked');
  assert.ok(!pressed.some(e => e.type === 'bowl' && e.state === 'lit'), 'not lit before the story takes it');
  const after = play(run, {}, 60);
  assert.ok(after.some(e => e.type === 'bowl' && e.state === 'lit'), 'lit once taken');
  assert.deepEqual(run.lit, ['meadow', 'forest']);
  // Memory 2 begins on the terrace (isle-hunt); held power skips it, and he stands in the forest again.
  assert.ok(after.some(e => e.type === 'memory' && e.n === 2 && e.begun), 'memory 2 begins');
  play(run, { powerHeld: true }, 90);
  assert.equal(run.part, 'forest');
  assert.equal(run.tale.memory, null, 'memory 2 over');
  assert.equal(run.arts.plunge, true);
  assert.equal(isle.fireAt(run, 'forest')?.x, SPOTS.glade.x);
  const back = createRun({ level: 'isle', checkpoint: JSON.parse(JSON.stringify(keepIsle(run))) });
  assert.deepEqual(back.lit, ['meadow', 'forest']);
  assert.equal(back.tale.memory, null);
  assert.equal(back.arts.plunge, true);
});

test('a game closed on Old Antler\'s back, in the memory of his fire or after it, loads there again', () => {
  const run = forestRun(5), s = run.story;
  Object.assign(run.arts, { counter: true });
  run.powers.flame = true;
  run.parts.meadow.done = true;
  Object.assign(s, { ring: true, flame: 'taken', torches: [true, true, true, true], fight: { won: true } });
  Object.assign(s.antler, { mode: 'rest', clip: 'Rest', since: run.tick, root: { ...SLEEP_ROOT } });
  play(run, {}, 2);
  s.board.fixed = true;
  const bowl = onBoard(s.antler.root, sample('Rest', 0), PLACES.bowl), load = () =>
    createRun({ level: 'isle', checkpoint: JSON.parse(JSON.stringify(keepIsle(run))) });
  put(run, bowl.x, bowl.z, s.board.pose.y + .5);
  run.hero.y = run.hero.py = s.board.pose.y;
  play(run, {}, 30);
  assert.equal(run.hero.safe.support, 'antler', 'his back is the safe place');
  play(run, { powerHeld: true }, 1);
  play(run, {}, 60);
  assert.equal(run.part, 'terrace');
  for (const when of ['in the memory', 'after it']) {
    const back = load();
    assert.deepEqual(back.lit, ['meadow', 'forest'], when);
    assert.equal(back.part, 'forest', when);
    assert.equal(back.tale.memory, when === 'after it' ? null : 2, when);
    assert.equal(back.hero.on, 'antler', when);
    assert.ok(Math.hypot(back.hero.x - bowl.x, back.hero.z - bowl.z) < 1, when);
    play(run, { powerHeld: true }, 90);
  }
});

test('a mushroom one walks onto hops him softly; jumped onto, it throws him up, and catches his fall', () => {
  const run = forestRun(8), m = MUSHROOMS.hall;
  put(run, m.x, m.z, m.y + .45);
  let top = 0, ev = [];
  for (let t = 0; t < 120; t++) { ev.push(...step(run, {})); top = Math.max(top, run.hero.y); }
  assert.ok(ev.some(e => e.type === 'launch' && e.hop), 'a hop');
  assert.ok(top < m.y + .45 + 5 && top > m.y + 2, `hop: ${top}`);
  assert.ok(!run.hero.air, 'he stands on it after its hop');
  ev = play(run, { jump: true }, 1);
  top = 0;
  for (let t = 0; t < 240; t++) { ev.push(...step(run, {})); top = Math.max(top, run.hero.y); }
  assert.ok(ev.some(e => e.type === 'launch' && !e.hop), 'thrown');
  assert.ok(top > m.y + 12, `up: ${top}`);
  assert.equal(run.hero.hearts, run.hero.maxHearts);
  for (const st of STATIONS) assert.ok(Math.hypot(st.mushroom.x - GLADE.x, st.mushroom.z - GLADE.z) < GLADE.r, 'stations on the glade');
});

test('his bed is the board\'s rounded outline, level with the mound while he sleeps', () => {
  const run = forestRun(9), b = run.story.board;
  assert.ok(inBed(b.pose.x, b.pose.z));
  assert.ok(Math.abs(land(b.pose.x + 9.5, b.pose.z) - b.pose.y) < .3, 'the mound meets the board');
  assert.ok(Math.abs(b.pose.y - (FLOOR + 2.5)) < .05);
  // Cross every side and the rounded corners, including the slopes between the half-metre grid samples.
  for (let i = -72; i <= 72; i++) for (let j = -44; j <= 44; j++) {
    const x = b.pose.x + i / 8, z = b.pose.z + j / 8;
    const y = floor(run, x, z, b.pose.y + .3)?.y;
    assert.ok(Math.abs(y - b.pose.y) < .3, `gap beside sleeping Antler at ${x},${z}: ${y}`);
  }
  // The seed 7 wanderer cut diagonally across the lip and walked under the sleeper.
  put(run, -196.67, -226.84);
  for (let i = 0; i < 90; i++) {
    step(run, { x: -0.985, z: -0.175 });
    assert.ok(run.hero.y > FLOOR + 2, `fell inside the bed at tick ${run.tick}`);
  }
});

test('the forest\'s lines: a speaker each, 12 words at most', () => {
  for (const [id, line] of Object.entries(FOREST_LINES)) {
    assert.ok(['flick', 'tavi', 'pip'].includes(line.who), id);
    assert.ok(line.text.split(/\s+/).length <= 12, id);
  }
});

test('the walker goes from the Hearth to the forest\'s fire with the spear alone', () => {
  const run = createRun({ level: 'isle', seed: 1 });
  run.tale.phase = 'isle';
  run.lit = ['meadow'];
  run.powers.spear = true;
  isle.goTo(run, 'hearth', []);
  put(run, SPOT.x, SPOT.z);
  const memory = newMemory(1);
  let t = 0;
  // Old Antler is not tuned yet (the careful bot loses him several times): up to 18 minutes of play, retries included.
  for (; t < 60 * 60 * 18 && !run.lit.includes('forest'); t++) step(run, BOTS.walker(run, memory));
  assert.ok(run.lit.includes('forest'), `lit in ${(t / 60).toFixed(0)} s`);
  assert.equal(run.story.antler.mode, 'rest');
  assert.ok(run.story.board.fixed, 'his back is fixed ground now');
  assert.ok(isle.warm(run).some(w => w.top >= run.story.board.pose.y + 39), 'warm air over his fire');
});

test('the great tree\'s root is walked up from the bank\'s lip round its trunk to the bridge of the way above', async () => {
  const { GREAT_TREE, RAMP } = await import('../src/levels/isle/forest/land.js');
  const run = forestRun(12), r = (RAMP.r0 + RAMP.r1) / 2;
  const at = a => ({ x: GREAT_TREE.x + Math.cos(a) * r, z: GREAT_TREE.z + Math.sin(a) * r });
  const start = at(RAMP.a0 + .1);
  put(run, start.x, start.z);
  let top = 0;
  for (let t = 0; t < 60 * 20 && run.hero.on !== 2902; t++) {
    // Along the band, as a person walks a spiral path: the way round, a little inward when off its middle.
    const a = Math.atan2(run.hero.z - GREAT_TREE.z, run.hero.x - GREAT_TREE.x), d = Math.hypot(run.hero.x - GREAT_TREE.x, run.hero.z - GREAT_TREE.z);
    const ax = -Math.sin(a), az = Math.cos(a), k = (d - r) * .6;
    step(run, { x: ax - Math.cos(a) * k, z: az - Math.sin(a) * k });
    top = Math.max(top, run.hero.y);
  }
  assert.equal(run.hero.on, 2902, `reached the bridge: on ${run.hero.on}, highest ${top.toFixed(1)}`);
  assert.equal(run.hero.hearts, run.hero.maxHearts, 'no fall on the way');
});

test('both edges of the west bridge carry a runner in both directions after the thorns burn', () => {
  for (const dir of [-1, 1]) for (const z of [-210.9, -210, -209.1]) {
    const run = forestRun(7), h = run.hero;
    run.enemies = [];
    run.world.broken.push(2030, 2031);
    run.world.rev++;
    run.solids = isle.solids(run);
    // Start on either landing, clear of the brazier on the east deck.
    put(run, dir > 0 ? -140.3 : -123.7, z, 30, dir, 0);
    const supports = new Set();
    for (let i = 0; i < 135; i++) {
      step(run, { x: dir, z: 0, run: true });
      supports.add(h.on);
      assert.equal(h.y, 30, `fell at ${h.x},${h.z}`);
    }
    assert.deepEqual([...supports], dir > 0 ? [2903, 2902, 2901] : [2901, 2902, 2903]);
  }
});

/** Walks the hero along `line` (world points) with plain direction input; gives the index of the last point reached. */
function walkLine(run, line, limit = 60 * 40) {
  let i = 0;
  for (let t = 0; t < limit && i < line.length; t++) {
    const [x, z] = line[i], dx = x - run.hero.x, dz = z - run.hero.z, d = Math.hypot(dx, dz);
    if (d < (i === line.length - 1 ? 2.5 : 1.2)) { i++; continue; }
    step(run, { x: dx / d, z: dz / d });
  }
  return i;
}

test('the forest is a chain of rooms: every way is walked both ways, at its middle and near both its sides', async () => {
  const { ROOMS, WAYS } = await import('../src/levels/isle/forest/rooms.js');
  const roomOf = ([x, z]) => Object.values(ROOMS).find(r => Math.hypot(x - r.x, z - r.z) < r.r) ?? null;
  // A way's legs: from the room it leaves (its middle) along its own points to the room it enters (its middle); a way
  // that begins outside every room (the road from the Hearth) begins at its first point.
  // A way's legs: from its last point in the room it leaves, along its own points (beside the middle by `off`) to its
  // first point in the room it enters. In a room one walks round its things as one likes: those ends stay on the line.
  const legsOf = (line, shifted) => {
    const legs = [];
    let leg = [line[0]];
    for (let i = 1; i < line.length; i++) {
      if (!roomOf(line[i])) { leg.push(shifted[i]); continue; }
      if (leg.length > 1 || !roomOf(leg[0])) { leg.push(line[i]); if (leg.length > 1) legs.push(leg); }
      leg = [line[i]];
    }
    if (leg.length > 1) legs.push(leg);
    return legs.filter(l => l.length > 2 || !roomOf(l[0]) || !roomOf(l[1]) || roomOf(l[0]) !== roomOf(l[1]));
  };
  for (const way of WAYS.filter(w => w.kind !== 'above')) {
    for (const side of [0, -1, 1]) {
      // A line beside the middle, a step in from the way's side.
      const off = side * Math.max(0, way.half - 1.2), line = way.line.map(([x, z], i, all) => {
        const [ax, az] = all[Math.max(0, i - 1)], [bx, bz] = all[Math.min(all.length - 1, i + 1)], dx = bx - ax, dz = bz - az, d = Math.hypot(dx, dz) || 1;
        return [x - dz / d * off, z + dx / d * off];
      });
      for (const leg of legsOf(way.line, line)) for (const path of [leg, leg.slice().reverse()]) {
        const run = forestRun(2);
        put(run, path[0][0], path[0][1]);
        const got = walkLine(run, path);
        assert.ok(got === path.length, `${way.kind} ${JSON.stringify(way.line[0])}: side ${side}, stopped at ${JSON.stringify(path[got])} from ${run.hero.x.toFixed(1)}, ${run.hero.z.toFixed(1)}`);
      }
    }
  }
});

test('whoever comes down on the closed wood slides into a room or off it: 200 landings, none stranded', async () => {
  const { RIM, outside } = await import('../src/levels/isle/forest/rooms.js');
  const rand = (() => { let s = 7; return () => (s = (s * 16807) % 2147483647) / 2147483647; })();
  let landings = 0, stranded = [], shoved = [];
  while (landings < 200) {
    // (Not on the box's very edge, where the next part's wall stands.)
    const x = BOUNDS.x0 + 2 + rand() * (BOUNDS.x1 - BOUNDS.x0 - 4), z = BOUNDS.z0 + 2 + rand() * (BOUNDS.z1 - BOUNDS.z0 - 4), g = land(x, z);
    if (g === null || outside(x, z) <= 0 || x > -140 && z > -158) continue;
    landings++;
    const run = forestRun(3);
    put(run, x, z, g + 6);
    Object.assign(run.hero, { air: 1, vy: 0, on: null, top: g + 6 });
    // Down off the slope and the wings: in a room, or (down the sheet's fold toward the Hearth) off the wood's land.
    const off = () => outside(run.hero.x, run.hero.z) <= .3 || land(run.hero.x, run.hero.z) === null;
    for (let t = 0; t < 60 * 60 && !off() && run.status === 'play'; t++) {
      const was = { x: run.hero.x, z: run.hero.z }, ev = step(run, {});
      // Nobody is moved more than half a metre in a tick by the rules (a slide, a settle); the sea's return excepted.
      const moved = Math.hypot(run.hero.x - was.x, run.hero.z - was.z);
      if (moved > .5 && !ev.some(e => e.type === 'back') && run.hero.state !== 'fallen') shoved.push([x, z, run.hero.x, run.hero.z, moved].map(n => Math.round(n * 10) / 10));
    }
    // (Over the sea's edge he falls in and is put back on land: not stranded either.)
    if (run.status === 'play' && run.part === 'forest' && !off()) stranded.push([x, z, run.hero.x, run.hero.z].map(n => Math.round(n)));
  }
  assert.deepEqual(stranded, []);
  assert.deepEqual(shoved, []);
});

test('off the Elder\'s shelves and crown, every way: onto his roots and off them by sliding, never shoved', async () => {
  const { FIXED } = await import('../src/levels/isle/forest/land.js');
  for (const id of [2930, 2931, 2932, 2933]) {
    const d = FIXED.find(f => f.id === id), cx = (d.x0 + d.x1) / 2, cz = (d.z0 + d.z1) / 2;
    for (let k = 0; k < 12; k++) {
      // From the deck's middle off its rim, twelve ways round (toward the trunk he stops at its bark).
      const a = k * Math.PI / 6, fx = Math.cos(a), fz = Math.sin(a), run = forestRun(5);
      put(run, cx, cz, d.top, fx, fz);
      let worst = 0, at = null;
      for (let t = 0; t < 60 * 8; t++) {
        const was = { x: run.hero.x, z: run.hero.z }, ev = step(run, t < 120 ? { x: fx, z: fz } : {});
        const moved = Math.hypot(run.hero.x - was.x, run.hero.z - was.z);
        if (t > 2 && moved > worst && !ev.some(e => e.type === 'back' || e.type === 'retry') && run.hero.state !== 'fallen') { worst = moved; at = [run.hero.x, run.hero.y, run.hero.z].map(n => n.toFixed(1)).concat([t, ev.map(e => e.type).join('/'), was.x.toFixed(1), was.z.toFixed(1)]); }
        run.hero.hearts = run.hero.maxHearts;
      }
      assert.ok(worst <= .5, `off deck ${id} toward ${Math.round(a * 180 / Math.PI)}°: moved ${worst.toFixed(2)} m in a tick at ${at}`);
    }
  }
});

test('jumped onto, the hall\'s fork mushroom carries him onto the first deck though he does nothing more', () => {
  const run = forestRun(9), m = MUSHROOMS.hall;
  put(run, m.x, m.z, m.y + .45);
  play(run, {}, 120);
  play(run, { jump: true }, 1);
  play(run, {}, 300);
  assert.equal(run.hero.on, 2901, `on ${run.hero.on} at ${run.hero.x.toFixed(1)}, ${run.hero.y.toFixed(1)}, ${run.hero.z.toFixed(1)}`);
  assert.equal(run.hero.hearts, run.hero.maxHearts);
});

test('a room\'s rim of trunks stands too close to walk between; one comes in from the wings behind it', async () => {
  const { RIM_TRUNKS } = await import('../src/levels/isle/forest/rooms.js');
  let wide = 0;
  for (const [x, z, r] of RIM_TRUNKS) {
    const next = RIM_TRUNKS.filter(([u, w]) => u !== x || w !== z).map(([u, w, q]) => Math.hypot(u - x, w - z) - r - q).filter(g => g > -1).sort((a, b) => a - b)[0];
    if (next > .9 && next < 3) wide++;
  }
  assert.ok(wide < RIM_TRUNKS.length * .05, `${wide} of ${RIM_TRUNKS.length} trunks with a gap a body passes`);
});

test('a person walks straight toward what he sees: from each room the next bright thing, seen, leads to the room\'s arch', async () => {
  const { ROOMS, outside } = await import('../src/levels/isle/forest/rooms.js');
  const { EDGES } = await import('../src/levels/isle/forest/land.js');
  // Room, the thing seen from it, the way's mouth one must come to (the arch of the road on).
  const CHAIN = [
    ['hall', { x: EMBER.x, y: FLOOR + 14, z: EMBER.z }, [-114, -204]],
    // From the bank one walks straight across the water and up its far side (its arch is that shore).
    ['bank', { x: EMBER.x, y: FLOOR + 6, z: EMBER.z }, [-146, -198]],
    ['ember', { x: -172, y: FLOOR + 1, z: -180 }, [-165, -192]],
    ['thicket', { x: -196, y: FLOOR + 6, z: -232 }, [-168, -198]]
  ];
  const { RIM_WALLS } = await import('../src/levels/isle/forest/land.js');
  const trunks = [...EDGES.filter(c => c.r), ...RIM_WALLS, ...(forestRun(5).solids ?? []).filter(c => c.r)];
  const seen = (from, to) => {
    const d = Math.hypot(to.x - from.x, to.z - from.z);
    for (let s = 1; s < d - 2; s += .5) {
      const t = s / d, x = from.x + (to.x - from.x) * t, z = from.z + (to.z - from.z) * t, y = from.y + (to.y - from.y) * t;
      if ((land(x, z) ?? -Infinity) > y) return false;
      if (trunks.some(c => (c.high ?? Infinity) > y && Math.hypot(x - c.x, z - c.z) < c.r)) return false;
    }
    return true;
  };
  const lost = [];
  for (const [name, goal, arch] of CHAIN) {
    const r = ROOMS[name];
    for (let i = 0; i < 20; i++) {
      const a = i * 2.39996, k = Math.sqrt((i + .5) / 20) * (r.r - 1.5), x = r.x + Math.cos(a) * k, z = r.z + Math.sin(a) * k;
      // Not inside the burning tree's trunk and its fire (no one stands there).
      if (outside(x, z) > 0 || land(x, z) === null || Math.hypot(x - EMBER.x, z - EMBER.z) < 3.5) continue;
      const y = land(x, z);
      if (!seen({ x, y: y + 1.6, z }, goal)) continue;
      const run = forestRun(5);
      // After the riddle, as one comes to these rooms: the ring of thorns round the burning tree burnt open.
      run.story.ring = true;
      if (name !== 'bank') run.story.flame = 'taken';
      for (const t of RIDDLE.ring) if (!run.world.broken.includes(t.id)) run.world.broken.push(t.id);
      run.world.rev++;
      run.solids = isle.solids?.(run) ?? run.solids;
      put(run, x, z);
      let reached = false;
      for (let t = 0; t < 6 * 60 && !reached; t++) {
        const dx = goal.x - run.hero.x, dz = goal.z - run.hero.z, d = Math.hypot(dx, dz) || 1;
        step(run, { x: dx / d, z: dz / d });
        reached = Math.hypot(run.hero.x - arch[0], run.hero.z - arch[1]) < 4 || outside(run.hero.x, run.hero.z) === 0 && !(Math.hypot(run.hero.x - r.x, run.hero.z - r.z) < r.r);
      }
      if (!reached) lost.push(`${name} from ${x.toFixed(0)},${z.toFixed(0)}: stood at ${run.hero.x.toFixed(0)},${run.hero.z.toFixed(0)}`);
    }
  }
  assert.deepEqual(lost, []);
});

test('every hand-placed point of the forest stands in a room or a way (or on a deck)', async () => {
  const { outside } = await import('../src/levels/isle/forest/rooms.js');
  const { ROOM_HEARTS, GROUPS, CHESTS } = await import('../src/levels/isle/forest/script.js');
  const points = [
    ...Object.entries(SPOTS).filter(([n]) => n !== 'crown').map(([n, p]) => [`spot ${n}`, p]),
    ...ROOM_HEARTS.map((p, i) => [`heart ${i}`, p]),
    ...Object.entries(GROUPS).filter(([n]) => n !== 'upper').flatMap(([n, g]) => g.spots.map(([x, z], i) => [`group ${n} ${i}`, { x, z }])),
    ...CHESTS.filter(c => c.y === undefined || c.y < FLOOR + 2).map(c => [`chest ${c.id ?? c.name}`, c])
  ];
  for (const [n, p] of points) assert.ok(Number.isFinite(p.x) && Number.isFinite(p.z), `${n} has a place`);
  assert.ok(points.length > 25, `${points.length} points`);
  const off = points.filter(([, p]) => outside(p.x, p.z) > 0).map(([n, p]) => `${n} ${p.x},${p.z}: ${outside(p.x, p.z).toFixed(1)} m out`);
  assert.deepEqual(off, []);
});

test('a fall from the upper spiral leaves a way round the dry root to the bank', async () => {
  const { createInspector } = await import('../src/lab/inspect.js');
  for (const degrees of [0, -6, 6]) {
    const run = forestRun(7), h = run.hero;
    // Nine ticks into the fall. Turn towards the bank while still airborne.
    put(run, -126.13761, -217.10145, 26.65978, .86446, .5027);
    Object.assign(h, { vx: 4.75453, vy: -3, vz: 2.76485, air: 9, on: null, ramp: run.tuning.hero.ramp });
    const inspect = createInspector(run), a = Math.atan2(-.33924922, .94069653) + degrees * Math.PI / 180;
    const runOut = { x: Math.sin(a), z: Math.cos(a), run: true };
    for (let i = 0; i < 193; i++) {
      const { x, z } = h;
      const input = i < 14 ? { x: .84395824, z: .53640888 } : i < 97 ? runOut : i < 108 ? {} : { z: 1, run: true };
      inspect.look(step(run, input));
      if (i === 56) assert.equal(h.y, FLOOR, 'landed beside the root');
      assert.ok(Math.hypot(h.x - x, h.z - z) < .2, 'no sideways shove through the root');
    }
    assert.deepEqual(inspect.faults, []);
    assert.ok(h.z > -203, 'back on the bank');
  }
});

test('a wader can run past the end of the bank root without entering it or being shoved', async () => {
  const { createInspector } = await import('../src/lab/inspect.js');
  const run = forestRun(7);
  // From rest in the water below the blue lamps, along the lip of the spiral.
  put(run, -134.95837923701572, -208.3547383651974, 11.380087186155938);
  const inspect = createInspector(run), h = run.hero;
  let longest = 0;
  for (let i = 0; i < 44; i++) {
    const { x, z } = h;
    inspect.look(step(run, { x: -.8085495460786982, z: -.5884281022656304, run: true }));
    longest = Math.max(longest, Math.hypot(h.x - x, h.z - z));
  }
  assert.deepEqual(inspect.faults, []);
  assert.ok(longest <= run.tuning.hero.sprint / 60 + 1e-6, `shoved ${longest} m`);
  assert.ok(h.x < -138 && h.z < -211, 'past the root');
});

test('a wader keeps his chest clear and can leave the pocket beside the walk-up root', () => {
  for (let x = POOL.x0; x <= POOL.x1; x += .25) for (let z = POOL.z0; z <= POOL.z1; z += .25) {
    assert.ok(land(x, z) + 1.2 > POOL.water, `submerged at ${x},${z}`);
  }
  for (const order of [{ x: -1 }, { z: 1 }]) {
    const run = forestRun(7);
    put(run, -138.26, -212.85);
    const h = run.hero;
    for (let i = 0; i < 100; i++) {
      step(run, order);
      assert.ok(h.y + 1.2 > POOL.water);
      assert.ok(Math.hypot(h.x - h.px, h.z - h.pz) < .2, 'no reset to a safe spot');
    }
    assert.ok(order.x ? h.x < -143.26 : h.z > -207.85, `stuck by the root at ${h.x},${h.z}`);
  }
});

test('the great tree: its ramp keeps 2 m of walking width from the bark out, and a drop off the bridge beside it lands where one can walk away', async () => {
  const { RAMP, rampAt, GREAT_TREE } = await import('../src/levels/isle/forest/land.js');
  const hero = forestRun().tuning.hero.radius;
  for (let deg = 90; deg <= 430; deg += 5) {
    const a = deg * Math.PI / 180;
    let free = 0;
    for (let r = RAMP.core + hero; r <= RAMP.r1; r += .05) if (rampAt(GREAT_TREE.x + Math.cos(a) * r, GREAT_TREE.z + Math.sin(a) * r) !== null) free += .05;
    assert.ok(free >= 2, `at ${deg}°: ${free.toFixed(2)} m to walk`);
  }
  for (const x of [-138, -135, -132, -129, -126]) for (const [z, fz] of [[-208.4, 1], [-211.6, -1]]) {
    const run = forestRun();
    put(run, x, z - fz * 1.2, 30, 0, fz);
    play(run, { z: fz }, 30);
    play(run, {}, 180);
    // Then away: some way out of where he lands takes him 5 m off on the ground (or he stands on the ramp, above).
    const landed = { ...run.hero }, saved = structuredClone(run);
    const away = landed.y > 25 || [0, 1, 2, 3, 4, 5, 6, 7].some(k => {
      const go = structuredClone(saved), a = k * Math.PI / 4;
      play(go, { x: Math.cos(a), z: Math.sin(a) }, 60 * 3);
      return Math.hypot(go.hero.x - landed.x, go.hero.z - landed.z) > 5;
    });
    assert.ok(away, `off the bridge at ${x}, ${z}: shut in at ${landed.x.toFixed(1)}, ${landed.z.toFixed(1)}, ${landed.y.toFixed(1)}`);
  }
});

test('the rims hold foes in: one thrown out into the wings walks back in, and a hero beyond the rim is not stood before', async () => {
  const { GROUPS } = await import('../src/levels/isle/forest/script.js');
  const { outside, ROOMS } = await import('../src/levels/isle/forest/rooms.js');
  for (const name of ['felling', 'thicket', 'rim']) {
    const g = GROUPS[name];
    const wake = () => {
      const run = forestRun(3);
      run.powers.flame = true;
      put(run, g.x, g.z);
      play(run, {}, 150);
      const foes = run.enemies.filter(e => run.story.groups[name].ids.includes(e.id));
      assert.ok(foes.length, `${name}: the group woke`);
      return { run, foes };
    };
    // The room the group stands in, and a point 3 m beyond its rim, straight out from the group.
    const room = Object.values(ROOMS).find(m => Math.hypot(g.x - m.x, g.z - m.z) < m.r);
    const out = (k = 3) => {
      for (let a = 0; a < 2 * Math.PI; a += Math.PI / 18) {
        const x = room.x + Math.cos(a) * (room.r + k + 1.1), z = room.z + Math.sin(a) * (room.r + k + 1.1);
        if (outside(x, z) > k - .5 && land(x, z) !== null && Math.abs(land(x, z) - FLOOR) < 2) return { x, z };
      }
      return null;
    };
    {
      const { run, foes } = wake(), p = out(3), e = foes[0];
      assert.ok(p, `${name}: a place in the wings`);
      const y = floor(run, p.x, p.z, 100).y;
      Object.assign(e, { x: p.x, z: p.z, px: p.x, pz: p.z, y, py: y, vy: 0, state: 'move', stateTick: 0 });
      // The hero stands among the rest of the group meanwhile: kept alive, so the run goes on.
      for (let i = 0; i < 60 * 8; i++) { run.hero.hearts = run.hero.maxHearts; step(run, {}); }
      assert.equal(run.status, 'play');
      assert.ok(outside(e.x, e.z) <= 0, `${name}: thrown out to ${p.x.toFixed(1)}, ${p.z.toFixed(1)}, it stays at ${e.x.toFixed(1)}, ${e.z.toFixed(1)}`);
    }
    {
      // Beyond the rim no one stands: the wings slide him back into a room (the 200 landings), and while he is out
      // there the foes do not come at him: they go back toward where they woke (script.js foeStep).
      const { run, foes } = wake(), p = out(2);
      put(run, p.x, p.z);
      const from = foes.map(e => Math.hypot(e.x - p.x, e.z - p.z));
      let outTicks = 0, closer = 0;
      for (let i = 0; i < 60 * 6 && outside(run.hero.x, run.hero.z) > 0; i++) {
        step(run, {});
        outTicks++;
      }
      foes.forEach((e, i) => { if (Math.hypot(e.x - p.x, e.z - p.z) < from[i] - 1) closer++; });
      assert.ok(outTicks < 60 * 6, `${name}: beyond the rim at ${p.x.toFixed(1)}, ${p.z.toFixed(1)} he stands for 6 s`);
      assert.equal(closer, 0, `${name}: foes came at a hero beyond the rim`);
    }
  }
});

for (const running of [false, true]) {
  test(`the Elder's 225° root shoulder lets him return ${running ? 'at a run' : 'without input'}`, async () => {
    const { outside } = await import('../src/levels/isle/forest/rooms.js');
    const run = forestRun(7), h = run.hero;
    run.enemies = [];
    // On the return from the north rim, just before the root widens from 12.2 to 12.8 m.
    put(run, -178.81, -280.72, FLOOR);
    assert.ok(outside(h.x, h.z) > 0);
    for (let i = 0; i < 360 && outside(h.x, h.z) > 0; i++) {
      const { x, z } = h, dx = x - ELDER.x, dz = z - ELDER.z, d = Math.hypot(dx, dz);
      step(run, running ? { x: -dz / d, z: dx / d, run: true } : {});
      assert.ok(Math.hypot(h.x - ELDER.x, h.z - ELDER.z) >= ELDER.r + run.tuning.hero.radius - .0001);
      // At most the slide (5 m/s) plus the run (8 m/s) in a tick.
      assert.ok(Math.hypot(h.x - x, h.z - z) <= (running ? 13 : 5) / 60 + .0001);
    }
    assert.equal(outside(h.x, h.z), 0, `still outside at ${h.x}, ${h.z}`);
    assert.equal(run.part, 'forest');
  });
}

test("walked over the Elder's ground mushroom toward him, the hop never sets him down inside his roots (no shove out of them)", () => {
  for (const [x, z, fx, fz] of [[-152, -268.4, -1, 0], [-150, -262, -.7, -.7]]) {
    const run = forestRun();
    put(run, x, z, undefined, fx, fz);
    let last = { x, z };
    for (let i = 0; i < 240; i++) {
      step(run, { x: fx, z: fz });
      const h = run.hero, d = Math.hypot(h.x - last.x, h.z - last.z);
      assert.ok(d < .5, `from ${x}, ${z}: carried ${d.toFixed(2)} m in a tick to ${h.x.toFixed(1)}, ${h.z.toFixed(1)}, ${h.y.toFixed(1)}`);
      last = { x: h.x, z: h.z };
    }
  }
});

// giants.js is the list, not a cache of the placing (the driver, 28 Dec): the rooms, free widths, turned looks, landings,
// the eye's cases and the pictures were won on it, so no tree moves because the ground beside a road changed. What it
// must keep is held here; tools/forest-giants.mjs is for new trees only.
test('every giant in the written list stands on land, in no way, wholly in a room or behind its wings, and off the fold one slides down', async () => {
  const { GIANTS, sheetFold, trunkWall } = await import('../src/levels/isle/forest/land.js');
  const { WINGS, depth, inWay, outside } = await import('../src/levels/isle/forest/rooms.js');
  const bad = [];
  for (const [i, [x, z, r]] of GIANTS.entries()) {
    const wall = trunkWall(r), why = [];
    if (land(x, z) === null) why.push('no land');
    if (inWay(x, z, wall)) why.push('in a way');
    if (!(depth(x, z) >= wall + .5 || outside(x, z) - wall >= WINGS)) why.push('on a rim or in the wings');
    if (sheetFold(x, z)) why.push('on the fold');
    if (why.length) bad.push([i, x, z, why.join(', ')]);
  }
  assert.deepEqual(bad, []);
});

test("the riddle's fire costs the clever one heart at most: a second's grace, a step out of it, then rest (the driver, 28 Dec)", () => {
  for (let seed = 1; seed <= 6; seed++) {
    const run = forestRun(seed);
    run.powers.flame = true;
    const m = RIDDLE.moss[0];
    // As my own hands did: right by the moss with a burning blade, striking it, then stepping about in the dry grass.
    put(run, m.x, m.z - 1.2, undefined, 0, 1);
    run.hero.litUntil = run.tick + 600;
    const before = run.hero.hearts;
    strikeAt(run, 3);
    play(run, { z: -1 }, 40);
    play(run, {}, 60 * 5);
    assert.ok(before - run.hero.hearts <= 1, `seed ${seed}: the fire took ${before - run.hero.hearts} hearts`);
  }
});

test("the closed wood's outer fold (the sheet seen from outside, sheet.js): whoever lands on it slides off, outward, and no one walks or runs up it from the Hearth", async () => {
  const { sheetFold } = await import('../src/levels/isle/forest/land.js');
  const { outside } = await import('../src/levels/isle/forest/rooms.js');
  const rand = (() => { let s = 11; return () => (s = (s * 16807) % 2147483647) / 2147483647; })();
  const stranded = [], shoved = [];
  let landings = 0;
  for (let tries = 0; landings < 80 && tries < 40000; tries++) {
    // (Not on the box's very edge, where the next part's wall stands.)
    const x = BOUNDS.x0 + 2 + rand() * (BOUNDS.x1 - BOUNDS.x0 - 2.5), z = BOUNDS.z0 + 2 + rand() * (-160 - BOUNDS.z0), g = land(x, z);
    if (g === null || !sheetFold(x, z)) continue;
    landings++;
    const run = forestRun(5);
    put(run, x, z, g + 4);
    Object.assign(run.hero, { air: 1, vy: 0, on: null, top: g + 4 });
    // Off the fold: out of the forest's box, in the sea's return, or (where it folds toward one) in a room or way.
    const off = () => run.part !== 'forest' || land(run.hero.x, run.hero.z) === null || outside(run.hero.x, run.hero.z) <= .3;
    for (let t = 0; t < 60 * 20 && !off() && run.status === 'play'; t++) {
      const was = { x: run.hero.x, z: run.hero.z }, ev = step(run, {});
      const moved = Math.hypot(run.hero.x - was.x, run.hero.z - was.z);
      if (moved > .5 && !ev.some(e => e.type === 'back') && run.hero.state !== 'fallen') shoved.push([x, z, run.hero.x, run.hero.z, moved].map(n => Math.round(n * 10) / 10));
    }
    if (run.status === 'play' && !off()) stranded.push([x, z, run.hero.x, run.hero.z].map(n => Math.round(n)));
  }
  assert.equal(landings, 80);
  assert.deepEqual(stranded, []);
  assert.deepEqual(shoved, []);
  // Where the Hearth's high ground meets the wood's at its own height (x -72, z -280 to -310): walked and run into for
  // 4 s, the fold sends him back; he never gets 2 m in.
  const deepest = [];
  for (let z = -282; z >= -308; z -= 4) for (const order of [{ x: -1 }, { x: -1, run: true }, { x: -1, z: .4, run: true }]) {
    const run = forestRun(5);
    put(run, -69, z, undefined, -1, 0);
    let least = run.hero.x;
    for (let t = 0; t < 240; t++) { step(run, order); least = Math.min(least, run.hero.x); }
    if (least < BOUNDS.x1 - 2) deepest.push([z, order.run ? 'run' : 'walk', Math.round(least * 10) / 10]);
  }
  assert.deepEqual(deepest, []);
});
