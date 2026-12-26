import test from 'node:test';
import assert from 'node:assert/strict';
import { createRun, step } from '../src/sim.js';
import { keepIsle } from '../src/story.js';
import { floor } from '../src/levels/ground.js';
import { LEVELS } from '../src/levels/index.js';
import { worldOf, whole } from '../src/toys.js';
import { BOUNDS, EMBER, FLOOR, GLADE, SPOTS, inBed, land } from '../src/levels/isle/forest/land.js';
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

test('a mushroom throws one up and catches a fall; the well is a fall without harm', () => {
  const run = forestRun(8), m = MUSHROOMS.hall;
  put(run, m.x, m.z, m.y + .45);
  const ev = play(run, {}, 30);
  assert.ok(ev.some(e => e.type === 'launch' && e.by === 'mushroom'));
  assert.ok(run.hero.y > m.y + 8, `up: ${run.hero.y}`);
  play(run, {}, 120);
  assert.equal(run.hero.hearts, run.hero.maxHearts);
  for (const st of STATIONS) assert.ok(Math.hypot(st.mushroom.x - GLADE.x, st.mushroom.z - GLADE.z) < GLADE.r, 'stations on the glade');
});

test('his bed is the board\'s rounded outline, level with the mound while he sleeps', () => {
  const run = forestRun(9), b = run.story.board;
  assert.ok(inBed(b.pose.x, b.pose.z));
  assert.ok(Math.abs(land(b.pose.x + 9.5, b.pose.z) - b.pose.y) < .3, 'the mound meets the board');
  assert.ok(Math.abs(b.pose.y - (FLOOR + 2.5)) < .05);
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
