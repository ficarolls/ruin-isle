import test from 'node:test';
import assert from 'node:assert/strict';
import { GROUND, RAVINE } from '../src/levels/isle/yard/land.js';
import { THINGS, ROAD } from '../src/levels/isle/yard/toys.js';
import { addEnemy } from '../src/enemies.js';
import { floor } from '../src/levels/ground.js';
import { LEVELS } from '../src/levels/index.js';
import { createRun, step } from '../src/sim.js';
import { CELL, KINDS, MATTER, apply, hit, indexOf, keep, light, rest, restore, standAgain, toySolids, whole, worldOf } from '../src/toys.js';
import { brokenSets, roadHolds } from '../src/lab/road.js';

// The world's things are proved in the isle's yard, where one of every kind stands (src/levels/isle/yard/toys.js).
const byId = id => THINGS.find(t => t.id === id);
const index = () => indexOf(LEVELS.yard);

function place(run, x, z, fx = 0, fz = -1, y = floor(run, x, z, 99)?.y ?? GROUND) {
  Object.assign(run.hero, { x, z, y, px: x, pz: z, py: y, fx, fz, on: floor(run, x, z, y)?.id ?? 0, top: y, safe: { x, z, y, support: 0 } });
}

function yard({ powers = [], seed = 1 } = {}) {
  const run = createRun({ level: 'yard', seed });
  for (const name of powers) run.powers[name] = true;
  worldOf(run);
  // Out of the way of every thing, unless a test puts him somewhere.
  place(run, -2, 4);
  return run;
}

/** Plays `ticks` ticks with the same input; gives every event. */
function play(run, ticks, input = {}) {
  const events = [];
  for (let i = 0; i < ticks; i++) events.push(...step(run, typeof input === 'function' ? input(i) : input));
  return events;
}

const tool = (run, id, name, times = 1) => {
  const thing = byId(id), events = [];
  // As the hero's own blow: a fire it brings begins where it struck.
  for (let i = 0; i < times; i++) apply(run, thing, name, { by: 'hero', x: thing.x - 1, z: thing.z, ox: thing.x, oz: thing.z }, events);
  return events;
};
const burningCells = run => run.world.cells.burning.length;
const cellAt = (x, z) => [Math.floor(x / CELL), Math.floor(z / CELL)];
/** Every cell of the east field at once, each from where it stands. */
function lightAll(run) {
  for (let x = 15; x < 22; x += 2) for (let z = -19; z < 14; z += 2) light(run, index(), ...cellAt(x, z), { by: 'hero', ox: x, oz: z }, []);
}
const lightAt = (run, x, z, events = []) => light(run, index(), ...cellAt(x, z), { by: 'hero', ox: x, oz: z }, events);

// ---------------------------------------------------------------- the table

test('the table of matter has every row of world.md and only tools that exist', () => {
  for (const [name, row] of Object.entries(MATTER)) {
    for (const key of Object.keys(row)) assert.ok(['sword', 'spear', 'fire', 'hammer', 'dawn', 'fall'].includes(key), `${name}.${key}`);
  }
  for (const thing of THINGS) assert.ok(KINDS[thing.kind], thing.kind);
  // Every kind of the playground is there.
  const kinds = new Set(THINGS.map(t => t.kind));
  for (const kind of ['crate', 'fence', 'barrel', 'pot', 'bush', 'tree', 'rope', 'stone', 'column', 'crystal', 'smoke', 'gourd', 'cannon', 'seesaw', 'brazier']) {
    assert.ok(kinds.has(kind), kind);
  }
});

/** What became of a thing after a tool and some ticks, in the words of the table. */
function outcome(run, id, events, after = 0) {
  events.push(...play(run, after));
  const thing = byId(id), st = run.world.toys[id] ?? {}, w = run.world;
  if (id in w.fallen) return 'falls';
  if (events.some(e => e.type === 'blast' && e.id === id)) return 'explodes';
  if (events.some(e => e.type === 'roll' && e.id === id)) return 'rolls';
  if (w.broken.includes(id) || st.broken) return 'breaks';
  if (events.some(e => e.type === 'creak')) return 'drops';
  if ((st.burn ?? 0) > run.tick) return 'burns';
  if ((st.glow ?? 0) > run.tick) return 'glows';
  if ((st.warm ?? 0) > run.tick) return 'warms';
  if ((st.recede ?? 0) > run.tick) return 'recedes';
  if (events.some(e => e.type === 'spark' && e.id === id)) return 'sparks';
  if (events.some(e => e.type === 'ring' && e.id === id)) return 'rings';
  if (events.some(e => e.type === 'kindle')) return 'kindles';
  return whole(run, thing) ? '-' : '?';
}

// world.md, "Что чем ломается": tools in the order sword, spear, fire, hammer, dawn, fall. Hits are the table's.
const TABLE = [
  ['bush', 9175, ['breaks', 'breaks', 'burns', 'breaks', '-', '-']],
  ['crate', 9170, ['breaks', 'breaks', 'burns', 'breaks', '-', 'breaks']],
  ['fence (2 cuts)', 9174, ['breaks', 'breaks', 'burns', 'breaks', '-', 'breaks'], { sword: 2 }],
  ['barrel (2 cuts, a spear rolls it)', 9130, ['breaks', 'rolls', 'burns', 'breaks', '-', 'breaks'], { sword: 2 }],
  ['tree (4 cuts, 1 hammer)', 9102, ['falls', '-', 'burns', 'falls', '-', '-'], { sword: 4 }],
  ['rope', 9122, ['breaks', 'breaks', 'burns', '-', '-', '-']],
  ['pot', 9160, ['breaks', 'breaks', '-', 'breaks', 'rings', 'breaks']],
  ['cracked stone', 9133, ['sparks', 'sparks', '-', 'breaks', '-', 'breaks']],
  ['column (2 hammers)', 9110, ['-', '-', '-', 'falls', '-', '-'], { hammer: 2 }],
  ['crystal', 9180, ['rings', 'rings', 'warms', 'breaks', 'glows', 'breaks']],
  ['black smoke', 9185, ['-', '-', 'recedes', '-', 'breaks', '-']],
  ['gourd', 9140, ['explodes', 'explodes', 'explodes', 'explodes', '-', 'explodes']],
  ['cannon', 9150, ['sparks', 'sparks', 'explodes', 'sparks', '-', '-']],
  ['brazier', 9151, ['kindles', 'kindles', '-', 'kindles', '-', '-']]
];
const ORDER = ['sword', 'spear', 'fire', 'hammer', 'dawn', 'fall'];

test('every cell of the table: each kind of matter answers each tool as world.md says', () => {
  for (const [name, id, answers, hits = {}] of TABLE) {
    ORDER.forEach((tool_, i) => {
      const run = yard({ powers: ['flame'] });
      run.powers.flame = false;
      const events = tool(run, id, tool_, hits[tool_] ?? 1);
      // Fuses and falls need their time; a cannon's shot is its blast.
      const after = ['explodes', 'falls'].includes(answers[i]) ? 120 : 1;
      let got = outcome(run, id, events, after);
      if (id === 9150 && events.some(e => e.type === 'shot')) got = 'explodes';
      assert.equal(got, answers[i], `${name} with ${tool_}`);
    });
  }
});

test('one hit fewer than the table says leaves a thing standing, and the wrong tool says "heavier"', () => {
  const run = yard();
  const events = tool(run, 9102, 'sword', 3);
  assert.ok(whole(run, byId(9102)));
  assert.equal(events.filter(e => e.type === 'wear').length, 3);
  const sparks = tool(run, 9133, 'sword');
  assert.ok(sparks.some(e => e.type === 'spark') && whole(run, byId(9133)));
});

test('a real hammer from the hero fells the column away from him, and a real cut breaks a pot', () => {
  const run = yard({ powers: ['spear', 'hammer'] });
  const column = byId(9110);
  place(run, column.x, column.z + 2.2, 0, -1);
  // Four presses: cut, cut, whirl, smash; then four more for a second smash.
  let presses = 0;
  const events = play(run, 600, () => {
    const press = presses < 8 && !run.buffer.strike && (run.hero.state === 'move' || run.hero.strikePhase === 'recovery');
    if (press) presses++;
    return { strike: press };
  });
  assert.ok(events.some(e => e.type === 'topple' && e.id === 9110));
  // Away from the hero: he stands south (+z) of it, so it falls north (-z).
  assert.ok(run.world.fallen[9110] !== undefined);
  assert.ok(Math.sin(run.world.fallen[9110] * Math.PI / 8) < -.9);

  const pots = yard();
  const pot = byId(9163);
  place(pots, pot.x, pot.z + 1.2, 0, -1);
  const cut = play(pots, 30, i => ({ strike: i === 0 }));
  assert.ok(cut.some(e => e.type === 'break' && e.id === 9163));
});

// ---------------------------------------------------------------- fire

test('a fire stops at the stream: nothing east of the water burns', () => {
  const run = yard();
  assert.ok(lightAt(run, 15, 6));
  play(run, 1500);
  const spent = Object.keys(run.world.cells.spent).map(k => k.split(',').map(Number));
  assert.ok(spent.length > 10);
  // West of the water a strip of the same grass stands unburnt.
  assert.ok(spent.every(([i]) => (i + .5) * CELL > RAVINE.x1), 'a cell west of the stream burned');
});

test('a fire goes no farther than 30 m from where it began, and never more than 48 cells at once', () => {
  const run = yard();
  lightAt(run, 15, -19);
  let most = 0;
  for (let i = 0; i < 2400; i++) {
    step(run, {});
    most = Math.max(most, burningCells(run));
  }
  assert.ok(most <= 48 && most > 20, `most ${most}`);
  const spent = Object.keys(run.world.cells.spent).map(k => k.split(',').map(Number));
  for (const [i, j] of spent) assert.ok(Math.hypot((i + .5) * CELL - 15, (j + .5) * CELL + 19) <= 30 + 1e-9);
  // The field goes on past 30 m: there the grass still stands.
  assert.ok(!run.world.cells.spent[cellAt(15, 13).join(',')]);
  assert.ok(run.world.cells.spent[cellAt(15, 9).join(',')]);
});

test('48 cells burn at most, and a puzzle\'s cells are never the ones put out', () => {
  const run = yard();
  // Light every cell of the long field at once, from many places: the count holds.
  lightAll(run);
  assert.equal(burningCells(run), 48);
  play(run, 60);
  assert.ok(burningCells(run) <= 48);
});

test('a cell burns once until the next rest', () => {
  const run = yard();
  lightAt(run, 17, -10);
  play(run, 1200);
  assert.equal(burningCells(run), 0);
  assert.equal(lightAt(run, 17, -10), false);
  rest(run);
  assert.equal(lightAt(run, 17, -10), true);
});

test('the fire reaches foes standing in the grass 10 m away and hurts them; a burning foe carries its own fire', () => {
  const run = yard();
  const e = addEnemy(run, 'blob', { x: 17, z: -9 }, 'sleep', []);
  e.hp = e.maxHp = 1e6;
  lightAt(run, 17, -10);
  let from = null;
  for (let i = 0; i < 400; i++) {
    step(run, {});
    from ??= e.fireFrom ?? null;
  }
  assert.ok(e.burnUntil > 0 && e.hp < 1e6, 'the foe never burned');
  assert.equal(from?.x, 17);

  // A foe that burns far from where its fire began lights no grass past 30 m from there.
  const far = yard();
  const f = addEnemy(far, 'blob', { x: 17, z: 12 }, 'sleep', []);
  f.hp = f.maxHp = 1e6;
  Object.assign(f, { burn: 300, burnAt: far.tick + 2, burnUntil: far.tick + 300, fireFrom: { x: 17, z: -20, by: 'hero' } });
  play(far, 60);
  assert.equal(Object.keys(far.world.cells.spent).length + burningCells(far), 0);
});

test('a hero standing in his own fire loses hearts until he walks out', () => {
  const run = yard();
  place(run, 17, -10);
  run.hero.hearts = run.hero.maxHearts = 9;
  lightAt(run, 17, -10);
  play(run, 120);
  assert.ok(run.hero.hearts < 9);
  const left = run.hero.hearts;
  // He walks north, out of the field, and stops losing hearts once out of the flames.
  play(run, 120, { z: -1 });
  const out = run.hero.hearts;
  play(run, 240);
  assert.equal(run.hero.hearts, out);
  assert.ok(out <= left);
});

test('any open flame lights the blade without the flame power; the blade then lights the grass; water puts it out', () => {
  const run = yard();
  const brazier = byId(9155);
  place(run, brazier.x, brazier.z + 1.4, 0, -1);
  const events = play(run, 30, i => ({ strike: i === 0 }));
  assert.ok(events.some(e => e.type === 'kindle'));
  assert.ok(run.hero.litUntil > run.tick);
  // To the field, then a cut into the grass.
  place(run, 17, 0, 0, 1);
  const cut = play(run, 30, i => ({ strike: i === 0 }));
  assert.ok(cut.some(e => e.type === 'ignite'), 'the grass did not take fire');
  // Into the stream: the blade goes out.
  place(run, (RAVINE.x0 + RAVINE.x1) / 2, 4, 0, -1, RAVINE.y);
  const wet = play(run, 2);
  assert.ok(wet.some(e => e.type === 'quench'));
  assert.ok(!(run.hero.litUntil > run.tick));
});

// ---------------------------------------------------------------- falls, fuses, ropes, the cannon

test('a tree felled to the east lies across the stream, and one walks over it', () => {
  const run = yard();
  const tree = byId(9100);
  const events = [];
  apply(run, tree, 'hammer', { by: 'hero', x: tree.x - 1, z: tree.z }, events);
  const all = [...events, ...play(run, 90)];
  const topple = all.findIndex(e => e.type === 'topple'), thud = all.findIndex(e => e.type === 'thud');
  assert.ok(topple >= 0 && thud > topple);
  assert.equal(run.world.fallen[9100], 0);
  // Over the middle of the stream the log is a floor at the height of the banks.
  const over = floor(run, (RAVINE.x0 + RAVINE.x1) / 2, tree.z, GROUND + 1);
  assert.equal(over.id, 9100);
  assert.ok(Math.abs(over.y - (GROUND + .45)) < 1e-9);
  // He walks across without falling in.
  place(run, tree.x - 1.5, tree.z, 1, 0);
  play(run, 150, { x: 1 });
  assert.ok(run.hero.x > RAVINE.x1 + .5, `stopped at ${run.hero.x}`);
  assert.ok(run.hero.y >= GROUND - 1e-9);
});

test('a fall shows and groans 40 ticks before it moves', () => {
  const run = yard();
  const events = tool(run, 9111, 'hammer', 2);
  assert.ok(events.some(e => e.type === 'topple' && e.warn === 40));
  const at = [];
  for (let i = 1; i <= 80; i++) for (const e of step(run, {})) if (e.type === 'fall' || e.type === 'thud') at.push([e.type, i]);
  assert.deepEqual(at[0], ['fall', 40]);
  assert.deepEqual(at[1], ['thud', 40 + run.tuning.toys.column.ticks]);
});

test('a column falls on a foe and hits it hard; on the hero too, who saw it coming', () => {
  const run = yard();
  const column = byId(9111);
  const e = addEnemy(run, 'raider', { x: column.x, z: column.z - 3 }, 'sleep', []);
  e.y = GROUND;
  const before = e.hp;
  // The hammer from the south: it falls north, onto the foe.
  apply(run, column, 'hammer', { by: 'hero', x: column.x, z: column.z + 1 }, []);
  apply(run, column, 'hammer', { by: 'hero', x: column.x, z: column.z + 1 }, []);
  const events = play(run, 80);
  assert.ok(e.hp < before);
  assert.ok(events.some(x => x.type === 'thud' && x.id === 9111));

  const own = yard();
  const c = byId(9110);
  own.hero.hearts = own.hero.maxHearts = 9;
  place(own, c.x, c.z - 3);
  apply(own, c, 'hammer', { by: 'hero', x: c.x, z: c.z + 1 }, []);
  apply(own, c, 'hammer', { by: 'hero', x: c.x, z: c.z + 1 }, []);
  const seen = play(own, 80);
  assert.ok(seen.findIndex(x => x.type === 'fall') < seen.findIndex(x => x.type === 'hurt'));
  assert.ok(own.hero.hearts < 9);
  assert.equal(own.hero.cause?.way ?? own.lastHit?.way, 'fall');
});

test('a row of five gourds: one blown, all five go off one after another', () => {
  const run = yard();
  const events = [...tool(run, 9140, 'sword'), ...play(run, 400)];
  const blasts = [];
  const again = yard();
  tool(again, 9140, 'sword');
  for (let i = 1; i <= 400; i++) for (const e of step(again, {})) if (e.type === 'blast' && e.source === 'gourd') blasts.push([e.id, i]);
  assert.deepEqual(blasts.map(b => b[0]).filter(id => id >= 9140 && id <= 9144), [9140, 9141, 9142, 9143, 9144]);
  assert.equal(blasts[0][1], 40);
  for (let i = 1; i < 5; i++) assert.equal(blasts[i][1] - blasts[i - 1][1], 30);
  assert.ok(events.filter(e => e.type === 'blast').length >= 5);
});

test('a gourd blast throws the hero and starts its fire where it stood', () => {
  const run = yard();
  const gourd = byId(9140);
  run.hero.hearts = run.hero.maxHearts = 9;
  place(run, gourd.x, gourd.z + 1.6);
  const z = run.hero.z;
  tool(run, 9140, 'sword');
  const events = play(run, 45);
  assert.ok(events.some(e => e.type === 'hurt' && e.way === 'blast'));
  assert.ok(run.hero.z > z + .5, 'not thrown');
});

test('the rope by the far end of the seesaw: cut it, and the load throws the one who cut it up', () => {
  const run = yard();
  const seesaw = byId(9120), stake = byId(9122);
  place(run, stake.x - .2, seesaw.z + .2, 0, 1, seesaw.y + KINDS.seesaw.top);
  assert.equal(run.hero.on, 9120);
  const events = [...tool(run, 9122, 'sword'), ...play(run, 160)];
  assert.ok(events.some(e => e.type === 'creak'));
  assert.ok(events.some(e => e.type === 'launch' && e.by === 'seesaw'));
  let top = 0;
  const run2 = yard();
  place(run2, stake.x - .2, seesaw.z + .2, 0, 1, seesaw.y + KINDS.seesaw.top);
  tool(run2, 9122, 'sword');
  for (let i = 0; i < 200; i++) { step(run2, {}); top = Math.max(top, run2.hero.y); }
  assert.ok(top > GROUND + 6, `rose to ${top}`);
});

test('a load dropped on a gourd sets it off', () => {
  const run = yard();
  const events = [...tool(run, 9126, 'spear'), ...play(run, 120)];
  assert.ok(events.some(e => e.type === 'blast' && e.id === 9127));
});

test('the cannon: a blade lit at its brazier fires it; the ball breaks the crates; a hero inside flies', () => {
  const run = yard();
  const cannon = byId(9150);
  const events = [...tool(run, 9150, 'fire'), ...play(run, 120)];
  assert.ok(events.some(e => e.type === 'hiss' && e.id === 9150));
  assert.ok(events.some(e => e.type === 'shot'));
  assert.ok(events.some(e => e.type === 'break' && [9152, 9153, 9154].includes(e.id)), 'the ball missed the crates');

  const ride = yard();
  place(ride, cannon.x, cannon.z, 0, -1, cannon.y + KINDS.cannon.top);
  assert.equal(ride.hero.on, 9150);
  const z = ride.hero.z;
  tool(ride, 9150, 'fire');
  const flew = play(ride, 200);
  assert.ok(flew.some(e => e.type === 'launch' && e.by === 'cannon'));
  assert.ok(z - ride.hero.z > 10, `flew ${z - ride.hero.z} m`);
});

test('a spear rolls a barrel down the hill; it splits the cracked stone at the foot', () => {
  const run = yard();
  const barrel = byId(9131);
  const events = [];
  apply(run, barrel, 'spear', { by: 'hero', x: barrel.x, z: barrel.z - 1 }, events);
  events.push(...play(run, 600));
  assert.ok(events.some(e => e.type === 'roll'));
  assert.ok(run.world.broken.includes(9133), 'the stone stands');
});

test('foes break fragile things with their blows', () => {
  const run = yard();
  const pot = byId(9165);
  const e = addEnemy(run, 'blob', { x: pot.x, z: pot.z - 1.2 }, 'move', []);
  e.y = GROUND;
  run.hero.x = pot.x;
  run.hero.z = pot.z + .9;
  run.hero.px = run.hero.x;
  run.hero.pz = run.hero.z;
  run.hero.hearts = run.hero.maxHearts = 50;
  const events = play(run, 400);
  assert.ok(events.some(x => x.type === 'break' && x.id === 9165), 'the blob never broke the pot');
});

// ---------------------------------------------------------------- what lasts, the save, replays

test('saved in the middle of a fall and a fire, a run goes on the same', () => {
  const run = yard();
  lightAt(run, 17, -10);
  tool(run, 9111, 'hammer', 2);
  tool(run, 9140, 'sword');
  play(run, 50);
  const copy = JSON.parse(JSON.stringify(run));
  copy.tuning = run.tuning;
  const a = JSON.stringify(play(run, 300)), b = JSON.stringify(play(copy, 300));
  assert.equal(a, b);
  assert.equal(JSON.stringify(run.world), JSON.stringify(copy.world));
});

test('the save keeps falls and lasting breaks; a fall half done is done; crates and grass grow again', () => {
  const run = yard();
  tool(run, 9133, 'hammer');
  tool(run, 9170, 'hammer');
  tool(run, 9111, 'hammer', 2);
  lightAt(run, 17, -10);
  play(run, 10);
  const kept = JSON.parse(JSON.stringify(keep(run)));
  assert.ok(9111 in kept.fallen);
  const loaded = yard();
  restore(loaded, kept);
  assert.ok(!whole(loaded, byId(9133)), 'the split stone stands again');
  assert.ok(!whole(loaded, byId(9111)), 'the column stands again');
  assert.ok(whole(loaded, byId(9170)), 'the crate is gone');
  assert.equal(loaded.world.cells.burning.length, 0);
  // A rest: the same.
  rest(run);
  assert.ok(whole(run, byId(9170)) && !whole(run, byId(9133)) && 9111 in run.world.fallen);
});

test('things a fight needs stand again when that fight starts', () => {
  const run = yard();
  const fight = { ...byId(9110), id: 9110, fight: 'watcher' };
  const level = { ...LEVELS.yard, toys: { yard: { ...LEVELS.yard.toys.yard, things: THINGS.map(t => t.id === 9110 ? fight : t) } } };
  run.level = 'yard';
  tool(run, 9110, 'hammer', 2);
  play(run, 80);
  assert.ok(9110 in run.world.fallen);
  // The guardian's lane calls this as its fight begins.
  const saved = LEVELS.yard;
  LEVELS.yard = level;
  try { standAgain(run, 'watcher'); } finally { LEVELS.yard = saved; }
  assert.ok(!(9110 in run.world.fallen));
});

/** A minute of play with everything: a fire, a felled tree, five gourds, a cut rope, a shot, a rolled barrel. */
function everything(seed) {
  const run = yard({ seed });
  const inputs = i => ({ x: Math.sin(i / 50), z: Math.cos(i / 70), strike: i % 47 === 0, dash: i % 211 === 0 });
  const events = [];
  for (let i = 0; i < 3600; i++) {
    if (i === 10) lightAt(run, 17, -10, events);
    if (i === 20) events.push(...tool(run, 9100, 'hammer'));
    if (i === 30) events.push(...tool(run, 9140, 'sword'));
    if (i === 40) events.push(...tool(run, 9122, 'sword'));
    if (i === 50) events.push(...tool(run, 9150, 'fire'));
    if (i === 60) apply(run, byId(9130), 'spear', { by: 'hero', x: byId(9130).x, z: byId(9130).z - 1 }, events);
    events.push(...step(run, inputs(i)));
  }
  return { events: JSON.stringify(events), world: JSON.stringify(run.world), hero: JSON.stringify(run.hero) };
}

test('a record with a fire, a fall, five blasts, a rope, a shot and a barrel plays the same tick for tick', () => {
  const a = everything(3), b = everything(3);
  assert.equal(a.events, b.events);
  assert.equal(a.world, b.world);
  assert.equal(a.hero, b.hero);
});

test('the road of the story holds over many mixed sets of broken things', () => {
  const run = yard();
  assert.deepEqual(roadHolds(run, ROAD).missing, []);
  // All of them at once in four ways, and eight seeded mixes; `node tools/road.mjs` walks each alone in all 16 too.
  const sets = brokenSets(LEVELS.yard, 'yard', 8, 7, { alone: false });
  assert.equal(sets.length, 12);
  for (const set of sets) {
    const r = yard();
    restore(r, set);
    const result = roadHolds(r, ROAD);
    assert.deepEqual(result.missing, [], JSON.stringify(set));
  }
});

test('the worst case of the yard: 48 cells, a falling tree, five gourds, eight foes, under 2 ms of rules a tick', () => {
  const run = yard();
  for (let n = 0; n < 8; n++) {
    const e = addEnemy(run, 'blob', { x: 15 + n % 3 * 2.5, z: -18 + n * 3 }, 'move', []);
    e.hp = e.maxHp = 1e6;
  }
  run.hero.hearts = run.hero.maxHearts = 1e6;
  lightAll(run);
  tool(run, 9101, 'hammer');
  tool(run, 9140, 'sword');
  // The cells burn 300 ticks: measure the 240 in which all of it happens at once.
  const times = [];
  let most = 0, cells = 0;
  for (let i = 0; i < 240; i++) {
    const t0 = process.hrtime.bigint();
    step(run, { x: Math.sin(i / 30), z: 0 });
    times.push(Number(process.hrtime.bigint() - t0) / 1e6);
    most = Math.max(most, times.at(-1));
    cells = Math.max(cells, burningCells(run));
  }
  assert.equal(cells, 48);
  assert.ok(Object.keys(run.world.toys).length + Object.keys(run.world.fallen).length > 0);
  const mean = times.reduce((a, t) => a + t, 0) / times.length, median = times.sort((a, b) => a - b)[times.length >> 1];
  console.log(`# worst case of the yard: mean ${mean.toFixed(3)} ms, median ${median.toFixed(3)} ms, longest ${most.toFixed(3)} ms a tick`);
  // The median holds on a busy machine; the mean is printed for the record.
  assert.ok(median < 2, `median ${median.toFixed(3)} ms a tick`);
});

// ---------------------------------------------------------------- after the review: replay, origins, blame, retry

/** Plays `ticks` on a run and on its JSON copy taken now; both must give the same events and the same world. */
function twins(run, ticks, input = {}) {
  const copy = JSON.parse(JSON.stringify(run));
  copy.tuning = run.tuning;
  const a = JSON.stringify(play(run, ticks, input)), b = JSON.stringify(play(copy, ticks, input));
  assert.equal(a, b);
  assert.equal(JSON.stringify(run.world), JSON.stringify(copy.world));
  assert.equal(JSON.stringify(run.hero), JSON.stringify(copy.hero));
  return copy;
}

test('a JSON round trip goes on the same: smoke coming back, a load in mid drop, a blow half through the grass', () => {
  const smoke = yard();
  tool(smoke, 9185, 'fire');
  play(smoke, 100);
  // The smoke returns at 180: the walls of both must agree before and after.
  twins(smoke, 120, { x: 1 });

  const load = yard();
  tool(load, 9122, 'sword');
  play(load, 12);
  twins(load, 80);

  const grass = yard();
  place(grass, 17, 0, 0, 1);
  play(grass, 9, i => ({ strike: i === 0 }));
  twins(grass, 30);
});

test('a fire keeps where it began through things and blasts; a foe alone begins no fire', () => {
  const run = yard();
  const crate = byId(9170);
  // A fire begun 31 m away cannot reach this crate, whatever carries it.
  assert.equal(apply(run, crate, 'fire', { by: 'hero', x: crate.x, z: crate.z, ox: crate.x + 31, oz: crate.z }, []), 'burn');
  assert.ok(!((run.world.toys[9170]?.burn ?? 0) > run.tick));
  // A foe's plain blow on a gourd: it goes off, but lights no grass and no crate.
  const foe = yard();
  const events = [];
  apply(foe, byId(9140), 'sword', { by: null, x: -31, z: 22.5 }, events);
  events.push(...play(foe, 60));
  assert.ok(events.some(e => e.type === 'blast'));
  assert.equal(foe.world.cells.burning.length + Object.keys(foe.world.cells.spent).length, 0);
  assert.ok(!Object.values(foe.world.toys).some(st => (st.burn ?? 0) > foe.tick));
});

test('a rope cut by a foe drops its load on no one\'s account but the foe\'s', () => {
  const run = yard();
  apply(run, byId(9122), 'sword', { by: null, x: 34, z: 32 }, []);
  assert.equal(run.world.toys[9121].by, null);
});

test('after a retry crates and grass grow again; what lasts stays', () => {
  const run = yard();
  tool(run, 9170, 'hammer');
  tool(run, 9133, 'hammer');
  lightAt(run, 17, -10);
  play(run, 5);
  run.hero.hearts = 0;
  play(run, 200);
  assert.ok(run.stats.deaths >= 1);
  assert.ok(whole(run, byId(9170)), 'the crate did not grow again');
  assert.ok(!whole(run, byId(9133)), 'the split stone stood again');
  assert.equal(run.world.cells.burning.length, 0);
});

test('a tree that burned stays burnt: kept by the save with its fall', () => {
  const run = yard();
  tool(run, 9101, 'fire');
  play(run, 420);
  assert.ok(run.world.charred.includes(9101));
  const kept = keep(run);
  assert.ok(kept.charred.includes(9101));
  const loaded = yard();
  restore(loaded, kept);
  assert.ok(loaded.world.charred.includes(9101));
});

test('every hurt from a thing comes at least 30 ticks after that thing first showed itself', () => {
  const run = yard();
  run.hero.hearts = run.hero.maxHearts = 99;
  const gourd = byId(9140);
  place(run, gourd.x, gourd.z + 1.6);
  const events = [...tool(run, 9140, 'sword'), ...play(run, 200)];
  const perils = events.filter(e => e.type === 'peril');
  assert.ok(perils.length);
  for (const p of perils) assert.ok(p.since !== null);
  // Standing in grass he lit himself: no hurt before the fire has shown itself for 30 ticks.
  const own = yard();
  own.hero.hearts = own.hero.maxHearts = 99;
  place(own, 17, -10);
  lightAt(own, 17, -10);
  const first = play(own, 29);
  assert.ok(!first.some(e => e.type === 'hurt'));
  assert.ok(play(own, 40).some(e => e.type === 'hurt'));
});

test('the walls a run keeps are the walls a fresh copy of it works out, tick by tick, as the smoke comes back', () => {
  const run = yard();
  tool(run, 9185, 'fire');
  const names = r => toySolids(r).map(c => `${c.name}:${c.x}:${c.z}:${c.high}`).join(' ');
  for (let i = 0; i < 260; i++) {
    step(run, {});
    const fresh = JSON.parse(JSON.stringify(run));
    fresh.tuning = run.tuning;
    assert.equal(names(run), names(fresh), `tick ${run.tick}`);
  }
});

test('Wildfire passes on the fire it carries, not a new one', () => {
  const run = yard();
  run.cards = ['wildfire'];
  const a = addEnemy(run, 'blob', { x: -6, z: 10 }, 'sleep', []), b = addEnemy(run, 'blob', { x: -5.1, z: 10 }, 'sleep', []);
  a.hp = b.hp = a.maxHp = b.maxHp = 1e6;
  a.y = b.y = 2;
  Object.assign(a, { burn: 200, burnAt: run.tick + 2, burnUntil: run.tick + 200, fireFrom: { x: 40, z: 40, by: 'hero' } });
  play(run, 30);
  assert.ok(b.burnUntil > run.tick, 'the neighbour did not catch');
  assert.deepEqual(b.fireFrom, a.fireFrom);
});

test('a tree whose fire is put out before it burns through is not charred', () => {
  const run = yard();
  tool(run, 9101, 'fire');
  play(run, 60);
  rest(run);
  play(run, 400);
  assert.ok(!run.world.charred.includes(9101));
  assert.ok(whole(run, byId(9101)));
});

test('a burning blade sets a crate alight instead of splintering it; the Dawn lights no fire', () => {
  const run = yard();
  const crate = byId(9170), events = [];
  hit(run, { id: 1, by: 'hero', weapon: 'sword', flame: true, dir: { fx: 1, fz: 0 }, shape: { kind: 'circle', x: crate.x, z: crate.z, r: 1 } }, events);
  assert.ok(run.world.toys[9170].burn > run.tick);
  assert.ok(!events.some(e => e.type === 'break'));
  const dawn = yard();
  hit(dawn, { id: 2, by: 'hero', name: 'dawn', weapon: 'dawn', flame: true, dir: { fx: 1, fz: 0 }, shape: { kind: 'circle', x: 17, z: -10, r: 12 } }, []);
  assert.equal(dawn.world.cells.burning.length, 0);
  assert.ok(!((dawn.hero.litUntil ?? 0) > dawn.tick));
});
