import test from 'node:test';
import assert from 'node:assert/strict';
import { choose, createRun, step } from '../src/sim.js';
import { floor } from '../src/levels/ground.js';
import { LEVELS } from '../src/levels/index.js';
import { BELLS, REFUGES, WADE, keepShore, notesOf, readShore } from '../src/levels/isle/shore/index.js';
import { FLOATER_AT, LEDGE, MAST, SPOTS, TOWER } from '../src/levels/isle/shore/land.js';
import { BOX, LEVEL, SECOND, TIMES, ring, stage } from '../src/levels/isle/shore/tide.js';
import { TIDE_BOX } from '../src/view/stages/isle/shore/water.js';

const play = (run, order, ticks) => { const events = []; for (let i = 0; i < ticks; i++) events.push(...step(run, order)); return events; };
function put(run, x, z, y = floor(run, x, z, 99)?.y, facing = [0, -1]) {
  const under = floor(run, x, z, y);
  Object.assign(run.hero, { x, z, y, px: x, pz: z, py: y, fx: facing[0], fz: facing[1], vx: 0, vz: 0, vy: 0, air: 0, on: under?.id ?? 0,
    top: y, cloak: 0, state: 'move', stateTick: 0, immune: 0 });
  return run.hero;
}
/** An isle run with the meadow lit, standing in the shore. */
function onShore(x = SPOTS.beach.x, z = SPOTS.beach.z, seed = 7, { foes = false } = {}) {
  const run = createRun({ level: 'isle', seed });
  run.enemies = [];
  run.lit = ['meadow'];
  put(run, x, z);
  play(run, {}, 2);
  assert.equal(run.part, 'shore');
  // The water's own tests meet no foes: the shore's groups count as met.
  if (!foes) {
    for (const g of Object.values(notesOf(run).groups)) g.state = 'cleared';
    run.enemies = [];
  }
  return run;
}
const tideOf = run => notesOf(run).tide;

test('shore anchors stand on fixed support and lie within 20 s of each other', () => {
  const run = onShore();
  const level = LEVELS.isle, anchors = level.anchors('shore');
  assert.ok(anchors.length >= 4);
  for (const a of anchors) {
    const f = floor(run, a.x, a.z, a.y + .1);
    assert.ok(f && Math.abs(f.y - a.y) < 1e-6, `anchor at ${a.x},${a.z} stands at ${f?.y}, not ${a.y}`);
    assert.ok(level.fixedSupport(f.id, run), `anchor at ${a.x},${a.z} on a support that moves`);
  }
  // In a line from the seam to the ledge, each within 20 s of walking (5.5 m/s) of the one before.
  for (let k = 1; k < anchors.length; k++) {
    const d = Math.hypot(anchors[k].x - anchors[k - 1].x, anchors[k].z - anchors[k - 1].z);
    assert.ok(d <= 20 * 5.5, `anchors ${k - 1} and ${k} are ${Math.round(d)} m apart`);
  }
});

test('the drawn tide is the ruled tide: one box and one fade', () => {
  assert.deepEqual([TIDE_BOX.x0, TIDE_BOX.x1, TIDE_BOX.z0, TIDE_BOX.z1, TIDE_BOX.fade], [BOX.x0, BOX.x1, BOX.z0, BOX.z1, BOX.fade]);
});

test('a bell struck from the tower deck rings; struck from below it does not', () => {
  const run = onShore(TOWER.x - 2, TOWER.z - 3, 7);
  put(run, BELLS.low.x, BELLS.low.z + 1.4, TOWER.deck, [0, -1]);
  play(run, {}, 1);
  const events = play(run, { strike: true }, 1).concat(play(run, {}, 30));
  assert.ok(events.some(e => e.type === 'bell' && e.bell === 'low'), 'the great bell rang');
  assert.equal(tideOf(run).phase, 'low');
  const other = onShore(TOWER.x - 2, TOWER.z + 2.5);
  const below = play(other, { strike: true }, 1).concat(play(other, {}, 30));
  assert.ok(!below.some(e => e.type === 'bell'));
});

test('a dull knock before the other bell was rung: Flick points at the other one, once', () => {
  const run = onShore(TOWER.x - 2, TOWER.z - 3, 7);
  put(run, BELLS.high.x, BELLS.high.z + 1.4, TOWER.deck, [0, -1]);
  play(run, {}, 1);
  const first = play(run, { strike: true }, 1).concat(play(run, {}, 40));
  assert.ok(first.some(e => e.type === 'bell' && e.bell === 'high' && e.answer === 'now'), 'the flood came');
  assert.ok(!first.some(e => e.line === 'bellOther'));
  const again = play(run, { strike: true }, 1).concat(play(run, {}, 40));
  assert.ok(again.some(e => e.type === 'bell' && e.answer === 'none'), 'the dull knock');
  assert.equal(again.filter(e => e.line === 'bellOther').length, 1, 'the line, once');
  const third = play(run, { strike: true }, 1).concat(play(run, {}, 40));
  assert.ok(!third.some(e => e.line === 'bellOther'), 'never twice');
});

test('deep and wading: under .9 m he wades; deeper he goes under and comes back near, without a heart; water rising round him costs none', () => {
  // Wading: the shallows at the middle level are half a metre deep.
  const run = onShore(0, -366);
  const hearts = run.hero.hearts;
  play(run, { x: 0, z: -1 }, 60);
  assert.equal(run.hero.state === 'fallen', false);
  assert.ok(run.hero.z < -370, `he waded on (${run.hero.z})`);
  // Deep: off the bar into the wreck field's water (2 m), he goes under and comes back on a refuge, one heart less.
  const deep = onShore(-10, -380);
  const h0 = deep.hero.hearts;
  const events = play(deep, { x: 0, z: -1 }, 40).concat(play(deep, {}, 120));
  const fell = events.find(e => e.type === 'fell' && e.water);
  assert.ok(fell, 'he went under');
  assert.equal(fell.tide, 'wade', 'walked in by his own will');
  const back = events.find(e => e.type === 'back');
  assert.ok(back && REFUGES.some(r => Math.hypot(r.x - back.x, r.z - back.z) < 1e-6), 'back on a refuge');
  assert.ok(Math.hypot(back.x - fell.x, back.z - fell.z) < 60, 'near where he went in');
  assert.equal(deep.hero.hearts, h0, 'the shore throws a stroller back without a heart');
  // Rising: he stands on the beach and the flood rises over him: he is set on a refuge, no heart lost.
  const flood = onShore(-20, -352);
  const h1 = flood.hero.hearts;
  ring(tideOf(flood), 'high');
  const risen = play(flood, {}, 12 * SECOND);
  const under = risen.find(e => e.type === 'fell');
  assert.ok(under && under.tide === 'rise', 'the water rose round him');
  assert.equal(flood.hero.hearts, h1, 'no heart for the water that rose');
  assert.ok(flood.hero.y - (tideOf(flood) && 0) >= 2.4 - WADE, 'he stands above the flood');
  assert.ok(hearts > 0);
});

test('the wave: a hero caught on the floor is set on the nearest refuge shoreward, one heart; the first wave of a game is free', () => {
  const run = onShore(SPOTS.ledge.x, SPOTS.ledge.z);
  const t = tideOf(run);
  ring(t, 'low');
  play(run, {}, 10 * SECOND);
  // While the sea lies out, a step off the gut's lip sets him back where he last stood, not on the tower; no heart.
  put(run, 20, -398);
  play(run, {}, 30);
  const lipHearts = run.hero.hearts, slip = [...play(run, { x: 0, z: -1 }, SECOND), ...play(run, {}, 4 * SECOND)];
  const set = slip.find(e => e.type === 'back');
  assert.ok(slip.some(e => e.type === 'fell' && e.water) && set, 'off the lip and back');
  assert.ok(Math.hypot(set.x - 20, set.z + 399) < 2.5, `back on the lip (${set.x.toFixed(1)}, ${set.z.toFixed(1)})`);
  assert.equal(run.hero.hearts, lipHearts);
  // Off the same lip again at once: one step further, the refuge, not the lip a third time.
  const again = play(run, { x: 0, z: -1 }, 3 * SECOND).find(e => e.type === 'back');
  assert.ok(again && Math.hypot(again.x - 20, again.z + 399) > 10, `the second time a refuge (${again?.x.toFixed(1)}, ${again?.z.toFixed(1)})`);
  // Down the reef stair onto the reef floor, and wait there for the wall.
  put(run, 10, -440);
  play(run, {}, 2);
  const h0 = run.hero.hearts;
  const first = play(run, {}, 115 * SECOND);
  const took = first.find(e => e.type === 'fell' && e.water);
  assert.ok(took, 'the wall took him');
  assert.equal(took.tide, 'free');
  assert.equal(run.hero.hearts, h0, 'the first wave costs nothing');
  const back = first.find(e => e.type === 'back');
  assert.ok(back.z >= took.z - 2, 'set on the shore side of the wall');
  assert.ok(!run.hero.state.startsWith('fall'));
  // The second wall costs a heart.
  ring(t, 'low');
  play(run, {}, 10 * SECOND);
  put(run, 10, -440);
  play(run, {}, 2);
  const h1 = run.hero.hearts;
  const second = play(run, {}, 115 * SECOND);
  assert.equal(second.find(e => e.type === 'fell' && e.water)?.tide, 'wave');
  assert.equal(run.hero.hearts, h1 - 1);
  play(run, {}, 20 * SECOND);
  assert.equal(stage(t), 'still');
});

test('the floater: the flood lifts it as it comes and carries it into the gut, it lies there as a bridge for good; a reload mid-drift goes on', () => {
  const run = onShore();
  const notes = notesOf(run);
  ring(notes.tide, 'high');
  play(run, {}, 5 * SECOND);
  const afloat = notes.floater.pose;
  assert.ok(afloat.y > FLOATER_AT.bar.top + .2, `it floats (${afloat.y})`);
  play(run, {}, 2 * SECOND);
  // Saved half way along its drift, read back: it goes on from there.
  const saved = readShore(JSON.parse(JSON.stringify(keepShore(notes))));
  assert.ok(notes.floater.share > 0 && notes.floater.share < 1, `half way (${notes.floater.share})`);
  // It lies across before the flood falls (high water ends when it lies, about 14 s in all).
  play(run, {}, 5 * SECOND);
  assert.equal(notes.floater.floated, true);
  assert.notEqual(stage(notes.tide), 'drain');
  play(run, {}, 14 * SECOND);
  assert.ok(saved.floater.share > 0 && !saved.floater.floated);
  // Across the gut at low water (the floor round it is under the middle sea): from the field up its stern ramp, along
  // its walk, down its bow ramp onto the old bridge's landing.
  ring(notes.tide, 'low');
  play(run, {}, 7 * SECOND);
  put(run, FLOATER_AT.gut.x, FLOATER_AT.gut.z + 19);
  const walk = play(run, { x: 0, z: -1 }, 7 * SECOND);
  assert.ok(!walk.some(e => e.type === 'fell'), 'no fall on the way');
  assert.ok(run.hero.z < -426.5 && run.hero.y > -4, `over on the landing (${run.hero.x.toFixed(1)}, ${run.hero.y.toFixed(1)}, ${run.hero.z.toFixed(1)})`);
  // Struck again, the flood moves it no more.
  ring(notes.tide, 'high');
  play(run, {}, 45 * SECOND);
  assert.equal(notes.floater.share, 1);
});

/**
 * The walkable ground of the shore on a 1 m grid at one water level: each cell's top (land, decks, boards), whether
 * the water there is deep, and the moves between neighbours: a step up of half a metre, a jump of 1.2 m, any drop.
 */
function grid(run, level) {
  const { x0, x1, z0, z1 } = { x0: -150, x1: 150, z0: -460, z1: -334 };
  const nx = x1 - x0 + 1, nz = z1 - z0 + 1, top = new Float64Array(nx * nz), dry = new Uint8Array(nx * nz);
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    const x = x0 + i, z = z0 + j, f = floor(run, x, z, 40);
    const k = j * nx + i;
    top[k] = f ? f.y : NaN;
    dry[k] = f && level * maskAt(x, z) - f.y <= WADE ? 1 : 0;
  }
  const near = k => { const i = k % nx, j = (k - i) / nx, out = []; if (i > 0) out.push(k - 1); if (i < nx - 1) out.push(k + 1); if (j > 0) out.push(k - nx); if (j < nz - 1) out.push(k + nx); return out; };
  const can = (a, b) => dry[a] && dry[b] && top[b] - top[a] <= 1.2;
  const at = (x, z) => (Math.round(z) - z0) * nx + (Math.round(x) - x0);
  return { nx, nz, top, dry, near, can, at, x0, z0 };
}
import { mask as maskAt } from '../src/levels/isle/shore/tide.js';

/** Breadth first over the grid: metres from the sources, along `can` (or against it). */
function spread(g, sources, back = false, flights = []) {
  const dist = new Float64Array(g.top.length).fill(Infinity), queue = [];
  for (const s of sources) if (g.dry[s]) { dist[s] = 0; queue.push(s); }
  // A cannon is a way too: from the cells round its seat to its mark (the cannons' own test proves the flight).
  const jumps = new Map();
  const add = (k, b) => jumps.set(k, [...(jumps.get(k) ?? []), b]);
  for (const [from, to] of flights) for (const k of from) back ? add(to, k) : add(k, to);
  for (let q = 0; q < queue.length; q++) {
    const a = queue[q];
    for (const b of g.near(a)) if (dist[b] === Infinity && (back ? g.can(b, a) : g.can(a, b))) { dist[b] = dist[a] + 1; queue.push(b); }
    for (const b of jumps.get(a) ?? []) if (dist[b] === Infinity && g.dry[b]) { dist[b] = dist[a] + 30; queue.push(b); }
  }
  return dist;
}

test('no level strands the hero: what he reaches at low, middle or high has a way back to an anchor once the sea is still', async () => {
  // Low and high last a minute at most and end at the middle on their own; the water they leave over him brings him
  // to a refuge (backAt). So: all he can reach at any level must, at the middle level, either be dry with a way home,
  // or be under the water, which brings him to a refuge with a way home.
  const run = onShore();
  const anchors = LEVELS.isle.anchors('shore');
  const { CANNONS, MARKS } = await import('../src/levels/isle/shore/toys.js');
  const marks = [MARKS.c1, MARKS.c2, MARKS.c3, MARKS.c4];
  const flightsOf = g => CANNONS.map((c, k) => [[-1, 0, 1].flatMap(dx => [-1, 0, 1].map(dz => g.at(c.x + dx * 1.5, c.z + dz * 1.5))), g.at(marks[k].x, marks[k].z)]);
  const middle = grid(run, 0), sources = anchors.map(a => middle.at(a.x, a.z)), home = spread(middle, sources, true, flightsOf(middle));
  for (const [name, level] of [['low', LEVEL.low], ['middle', 0], ['high', LEVEL.high]]) {
    const g = grid(run, level), reached = spread(g, anchors.map(a => g.at(a.x, a.z)).concat(REFUGES.map(r => g.at(r.x, r.z))), false, flightsOf(g));
    const stranded = [];
    for (let k = 0; k < reached.length; k++) if (reached[k] < Infinity && middle.dry[k] && home[k] === Infinity) stranded.push(k);
    assert.equal(stranded.length, 0, `${name}: ${stranded.length} cells reached with no way home at the middle level, first at ${stranded.slice(0, 3).map(k => `${g.x0 + k % g.nx},${g.z0 + Math.floor(k / g.nx)}`).join(' ')}`);
  }
  for (const r of REFUGES) assert.ok(home[middle.at(r.x, r.z)] < Infinity, `the refuge at ${r.x},${r.z} has no way home`);
});

test('the Dawn: its scene under 6 s holds the sea a minute; skip gives it at once; its light burns the mist and the shades; kept after a reload', async () => {
  const { DAWN, DAWN_SCENE, MIST } = await import('../src/levels/isle/shore/script.js');
  const { LEGS } = await import('../src/lab/shore.js');
  const { isle } = await import('../src/view/stages/isle/index.js');
  assert.ok(isle.foes.husk >= Math.max(...MIST.shades));
  assert.ok(isle.foes.soldier >= 1, 'room for a soldier as well as the shades');
  const { keepIsle } = await import('../src/story.js');
  const { SPOTS: S } = await import('../src/levels/isle/shore/land.js');
  const run = onShore(S.ledge.x, S.ledge.z);
  Object.assign(run.powers, { spear: true });
  run.parts.meadow.done = true;
  run.arts.counter = true;
  run.tale.phase = 'isle';
  const t = tideOf(run);
  ring(t, 'low');
  play(run, {}, 45 * SECOND);
  assert.equal(stage(t), 'out');
  put(run, DAWN.x + 1, DAWN.z);
  const scene = play(run, {}, 2);
  assert.ok(scene.some(e => e.type === 'scene' && e.name === 'dawn' && e.on));
  assert.ok(t.t <= TIMES.wave - 60 * SECOND + 3, 'the sea holds its breath: a minute of the ebb left');
  const during = play(run, { x: 1, z: 0 }, DAWN_SCENE.ticks - 10);
  assert.ok(Math.hypot(run.hero.x - DAWN.x - 1, run.hero.z - DAWN.z) < .1, 'he stands while the scene plays');
  during.push(...play(run, {}, 14));
  assert.equal(run.powers.dawn, true);
  assert.ok(during.some(e => e.type === 'power' && e.name === 'dawn'));
  assert.ok(during.some(e => e.type === 'dawnReady'), 'full at once for its first trial');
  // Count living bodies, not the corpses still in the list for the death animation.
  function trial(game) {
    const notes = notesOf(game), shades = game.enemies.filter(e => notes.shades.includes(e.id)), h = game.hero;
    assert.equal(notes.mist, 'standing');
    assert.equal(shades.length, 3);
    for (const e of shades) {
      assert.ok(e.hp > 0 && !e.falling, `shade ${e.id} must survive until the flash`);
      assert.equal(e.y, floor(game, e.x, e.z, 0)?.y);
      assert.ok(e.z - e.radius > MIST.z + MIST.hz, 'room on the approach side of the mist');
    }
    assert.ok(game.solids.some(c => c.name === 'dawn-mist'));
    // Follow the same spiral as the walk, then try to walk straight into the mist.
    for (const p of LEGS.find(l => l.name === 'up').points) {
      for (let i = 0; i < 100; i++) {
        const dx = p.x - h.x, dz = p.z - h.z, d = Math.hypot(dx, dz);
        if (d < .35) break;
        step(game, { x: dx / d, z: dz / d });
      }
    }
    play(game, { z: -1 }, 6);
    assert.ok(Math.abs(h.x - MIST.x) < MIST.hx);
    assert.ok(Math.abs(h.z - MIST.z - MIST.hz - game.tuning.hero.radius) < .02, 'blocked at the mist');
    assert.ok(shades.every(e => e.hp > 0), 'all three still alive at the top');
    const burst = play(game, { power: true }, 1).concat(play(game, {}, 90));
    assert.equal(burst.filter(e => e.type === 'swing' && e.weapon === 'dawn').length, 1);
    assert.equal(burst.filter(e => e.type === 'mist' && e.state === 'gone').length, 1);
    assert.ok(!game.solids.some(c => c.name === 'dawn-mist'));
    for (const shade of shades) {
      assert.ok(burst.some(e => e.type === 'hit' && e.id === shade.id && e.move === 'dawn' && e.killed));
      assert.equal(shade.diedBy?.way, 'blow');
      assert.equal(shade.diedBy?.source, 'hero');
    }
  }
  trial(run);
  // Kept: a reload has the power and no mist; the scene never comes again.
  const loaded = createRun({ checkpoint: JSON.parse(JSON.stringify(keepIsle(run))), gifts: run.gifts });
  assert.equal(loaded.powers.dawn, true);
  assert.equal(notesOf(loaded).mist, 'gone');
  // Skip: a second game, the power held 30 ticks into the scene.
  const quick = onShore(S.ledge.x, S.ledge.z);
  ring(tideOf(quick), 'low');
  play(quick, {}, 10 * SECOND);
  put(quick, DAWN.x + 1, DAWN.z);
  play(quick, {}, 2);
  play(quick, { powerHeld: true }, DAWN_SCENE.skip + 1);
  assert.equal(quick.powers.dawn, true, 'skipped: the power at once');
  play(quick, {}, 5);
  trial(quick);
});

test('the Dawn reserves 3/3/4 places on a fast return from the reef, even when skipped', async () => {
  const { DAWN_SCENE, MIST } = await import('../src/levels/isle/shore/script.js');
  const { createInspector } = await import('../src/lab/inspect.js');
  const { LEGS } = await import('../src/lab/shore.js');
  const { damage } = await import('../src/enemies.js');
  const { grow } = await import('../src/arsenal.js');
  const { POWER_OF } = await import('../src/story.js');
  const { isle } = await import('../src/view/stages/isle/index.js');
  assert.ok(isle.foes.soldier >= 1);
  for (const [fires, skip, kill] of [[1, true], [2, true], [3, true], [3, true, true], [3, false]]) {
    const run = onShore(-20, -430, 7, { foes: true }), s = notesOf(run), reef = s.groups.reef;
    for (const part of ['meadow', 'forest', 'cave'].slice(0, fires)) {
      grow(run, part, []);
      run.powers[POWER_OF[part]] = true;
    }
    Object.assign(run.tale, { phase: 'isle', hunt: 'done' });
    ring(s.tide, 'low');
    play(run, {}, 490);
    const h = put(run, -17, -440);
    const live = () => run.enemies.filter(e => !e.guardian && e.hp > 0);
    const roster = () => live().filter(e => reef.ids.includes(e.id)).map(e => [e.type, e.hp]);
    const events = [];
    let inspector;
    function act(input = {}) {
      const frame = step(run, input);
      inspector?.look(frame);
      events.push(...frame);
      assert.ok(live().length <= 8, 'at most eight awake, including the shades');
    }
    act({ x: -1, run: true });
    assert.equal(roster().length, fires + 2);
    const ids = reef.ids.slice();
    damage(run, live()[0], 7, []);
    if (kill) damage(run, live()[1], 1000, []);
    const saved = roster();
    // Run straight off the lip. The spiral would give the reef five seconds to sink.
    for (let i = 0; i < 160 && s.dawn === 'lying'; i++) act({ x: -1, run: true });
    assert.equal(s.dawn, 'scene');
    const early = fires === 3 && skip && !kill;
    // The scene counts its first tick on contact. The skip starts one tick later.
    const ticks = skip ? DAWN_SCENE.skip : DAWN_SCENE.ticks - 1;
    for (let i = 1; i < ticks; i++) act({ powerHeld: skip });
    if (early) {
      // Attach the inspector mid-warning. Withdrawal must cancel the pending hit.
      const e = live()[0], cast = run.nextId++;
      const hook = run.tuning.drowned.attacks.hook, total = hook.times[0];
      Object.assign(e, { state: 'tell', stateTick: 0, stateTicks: total, move: 'hook', struck: run.tick, cast });
      s.struck = { hook: run.tick };
      run.marks.push({ id: cast, cast, enemyId: e.id, x: e.x, z: e.z, fx: e.fx, fz: e.fz,
        kind: hook.kind, length: hook.reach, width: hook.width, t: 0, total, due: run.tick + total });
      inspector = createInspector(run);
    }
    act({ powerHeld: skip });
    assert.equal(s.dawn, 'taken');
    const expected = fires === 3 ? 4 : 3;
    assert.equal(s.shades.length, expected);
    assert.ok(isle.foes.husk >= expected);
    assert.equal(reef.state, early || !skip ? 'sunk' : 'awake');
    const shades = live().filter(e => s.shades.includes(e.id));
    assert.equal(shades.length, expected);
    assert.ok(shades.every(e => e.z - e.radius > MIST.z + MIST.hz && e.y === floor(run, e.x, e.z, 0)?.y));
    if (skip) assert.ok(run.tick - reef.seen < 5 * SECOND);
    if (early) {
      assert.equal(s.struck.hook, undefined);
      assert.deepEqual(inspector.faults, []);
    }
    if (fires !== 3) continue;
    function go({ x, z }, sprint = false) {
      for (let i = 0; i < 200; i++) {
        const dx = x - h.x, dz = z - h.z, d = Math.hypot(dx, dz);
        if (d < .35 && !h.air) return;
        act({ x: dx / d, z: dz / d, run: sprint });
      }
      assert.fail('blocked on the spiral');
    }
    for (const p of LEGS.find(l => l.name === 'up').points) go(p);
    assert.equal(reef.state, 'sunk');
    assert.deepEqual(reef.sunk.map(e => [e.type, e.hp]), saved);
    assert.ok(!run.marks.some(m => ids.includes(m.enemyId)));
    assert.equal(events.filter(e => e.type === 'withdraw' && ids.includes(e.id)).length, saved.length);
    assert.equal(live().length, 4);
    act({ power: true });
    for (let i = 0; i < 90; i++) act();
    assert.equal(events.filter(e => e.type === 'swing' && e.move === 'dawn').length, 1);
    assert.equal(events.filter(e => e.type === 'hit' && e.move === 'dawn' && e.killed && s.shades.includes(e.id)).length, 4);
    assert.equal(s.mist, 'gone');
    for (const p of LEGS.find(l => l.name === 'out').points.slice(0, 3)) go(p);
    go({ x: -16, z: -433 });
    assert.deepEqual(roster(), saved);
    go({ x: -34, z: -440 }, true);
    assert.equal(s.mist, 'gone');
    assert.equal(events.filter(e => e.type === 'spawn' && e.enemyType === 'husk').length, 4);
    if (early) assert.deepEqual(inspector.faults, []);
  }
});

test('the four cannons: lit by any flame; with the hero inside each lands on its own mark, clear of everything, dry at high water', async () => {
  const { CANNONS, MARKS } = await import('../src/levels/isle/shore/toys.js');
  const { apply } = await import('../src/toys.js');
  const marks = [MARKS.c1, MARKS.c2, MARKS.c3, MARKS.c4];
  for (const [k, cannon] of CANNONS.entries()) for (const seed of [1, 2, 3, 5, 8, 13, 21, 34, 55, 89, 144, 233, 377, 610, 987, 1597, 2584, 4181, 6765, 10946]) {
    const run = onShore(cannon.x, cannon.z, seed);
    put(run, cannon.x, cannon.z, cannon.y + 1.1);
    play(run, {}, 2);
    assert.equal(run.hero.on, cannon.id, `seated in cannon ${k + 1}`);
    // Any flame: a lit fuse as a brazier's blade gives it.
    apply(run, cannon, 'fire', { by: 'hero', x: cannon.x - 1, z: cannon.z, ox: cannon.x, oz: cannon.z }, []);
    const events = play(run, {}, 6 * SECOND);
    const landing = events.find(e => e.type === 'land');
    assert.ok(events.some(e => e.type === 'launch' && e.by === 'cannon'), `cannon ${k + 1} shot him (seed ${seed})`);
    assert.ok(landing, `cannon ${k + 1} landed him`);
    const m = marks[k];
    assert.ok(Math.hypot(landing.x - m.x, landing.z - m.z) <= 1.5 && Math.abs(landing.y - m.y) < .6,
      `cannon ${k + 1} landed at ${landing.x.toFixed(1)},${landing.y.toFixed(1)},${landing.z.toFixed(1)}, not on its mark (seed ${seed})`);
    assert.ok(m.y - 2.4 > -WADE, 'its mark is dry at high water');
  }
});

test('three chests open in any order, an empty one heals; the shell says its line once; Nib spared waves, struck is gone, the Dawn never harms him', async () => {
  const { CHESTS, NIB, HALL_MIST } = await import('../src/levels/isle/shore/script.js');
  const { SHELL } = await import('../src/levels/isle/shore/land.js');
  const { MIREL_HULL } = await import('../src/levels/isle/shore/toys.js');
  // Each chest stands where one can stand: on its own floor.
  const run = onShore();
  for (const c of CHESTS) {
    const f = floor(run, c.x, c.z, c.y + .2);
    assert.ok(f && Math.abs(f.y - c.y) < .05, `${c.name} on its floor (${f?.y})`);
  }
  assert.ok(MIREL_HULL.top > 2.4 + WADE);
  // In all six orders each opens once; with no gift left, a chest heals.
  const orders = [[0, 1, 2], [0, 2, 1], [1, 0, 2], [1, 2, 0], [2, 0, 1], [2, 1, 0]];
  for (const order of orders) {
    const r = onShore(SPOTS.ledge.x, SPOTS.ledge.z);
    notesOf(r).hallMist = 'gone';
    // At low water every chest's floor is dry (the hall's lies under the sea at the middle level).
    ring(tideOf(r), 'low');
    play(r, {}, 7 * SECOND);
    let opened = 0;
    for (const k of order) {
      const c = CHESTS[k];
      put(r, c.x + .8, c.z, c.y);
      const ev = play(r, {}, 2);
      if (ev.some(e => e.type === 'chest' && e.which === c.name)) opened++;
      if (r.status === 'choosing') choose(r, 0);
      assert.ok(r.story.found.includes(c.name), `${c.name} kept as found`);
      assert.equal(play(r, {}, 2).filter(e => e.type === 'chest').length, 0, 'once');
    }
    assert.equal(opened, 3, `order ${order}`);
  }
  const empty = onShore();
  empty.gifts = [];
  empty.hero.hearts = 1;
  put(empty, CHESTS[2].x + .8, CHESTS[2].z, CHESTS[2].y);
  play(empty, {}, 3);
  assert.equal(empty.hero.hearts, empty.hero.maxHearts, 'an empty chest heals');
  assert.ok(HALL_MIST.hx > 0);
  // The shell on the reef, at low water: struck, its voice once.
  const s = onShore(SPOTS.ledge.x, SPOTS.ledge.z);
  ring(tideOf(s), 'low');
  play(s, {}, 8 * SECOND);
  put(s, SHELL.x + 1.2, SHELL.z, floor(s, SHELL.x + 1.2, SHELL.z, 0).y, [-1, 0]);
  const voice = play(s, { strike: true }, 1).concat(play(s, {}, 40), play(s, { strike: true }, 1), play(s, {}, 40));
  assert.equal(voice.filter(e => e.type === 'say' && e.line === 'shellVoice').length, 1);
  // Nib: near, he waves; the Dawn's light leaves him; a blade makes him gone for good.
  const n = onShore(NIB.x + 3, NIB.z);
  play(n, {}, 3);
  assert.equal(notesOf(n).nib.waved, true, 'he waved');
  put(n, NIB.x + 1.2, NIB.z, undefined, [-1, 0]);
  n.powers.dawn = true;
  play(n, { power: true }, 1);
  play(n, {}, 60);
  assert.notEqual(n.friends.nib, 'gone', 'the Dawn does not harm him');
  const struck = play(n, { strike: true }, 1).concat(play(n, {}, 30));
  assert.equal(n.friends.nib, 'gone');
  assert.ok(struck.some(e => e.type === 'say' && e.line === 'nibGone'));
});
