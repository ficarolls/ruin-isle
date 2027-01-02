// The cave's land, hammer, beam and water (isle-cave plan §12, tests 1-7; tasks 6.1 and 6.3).
import assert from 'node:assert/strict';
import test from 'node:test';
import { LEVELS } from '../src/levels/index.js';
import { createRun, step } from '../src/sim.js';
import { floor } from '../src/levels/ground.js';
import { place, walk } from './cave-run.js';
import { apply, hit, restore, whole, worldOf } from '../src/toys.js';
import { roadHolds, brokenSets } from '../src/lab/road.js';
import { CRATER, DEEP, FORD_1, FORD_2, HAMMER, ISLE_C, JUT, LAKE, ROAD_LINES, ROOMS, SPOTS, land, roomAt } from '../src/levels/isle/cave/land.js';
import { BEAM, HAMMER_TRY, ROAD, THINGS } from '../src/levels/isle/cave/toys.js';
import { GROUPS, HAMMER_SCENE, SEAL, beamPath, facingOf } from '../src/levels/isle/cave/script.js';
import { caveRun } from './cave-run.js';

const isle = LEVELS.isle;

const gap = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

test('cave anchors stand on fixed support and lie within 20 s of each other', () => {
  const run = caveRun();
  const anchors = isle.anchors('cave');
  assert.ok(anchors.length >= 9);
  for (const a of anchors) {
    const under = floor(run, a.x, a.z, a.y);
    assert.ok(under && Math.abs(under.y - a.y) < 1e-6, `anchor ${a.x},${a.z} stands on its floor`);
    assert.ok(isle.fixedSupport(under.id), `anchor ${a.x},${a.z} on fixed support`);
  }
  // Along the road each anchor is near the next: 20 s of walking is 110 m; the straight line is kept to half of it.
  const road = [SPOTS.trail, SPOTS.mouth, SPOTS.gallery, SPOTS.crater, SPOTS.shore, SPOTS.isleB, SPOTS.shelf, SPOTS.door];
  for (let i = 1; i < road.length; i++) assert.ok(gap(road[i - 1], road[i]) < 55, `anchors ${i - 1} and ${i}: ${gap(road[i - 1], road[i]).toFixed(1)} m`);
  assert.ok(gap(SPOTS.crater, SPOTS.mine) < 55);
});

test('the road walks Hearth to bowl and back, both ways, full width, over mixed sets of broken things', () => {
  const stone = HAMMER_TRY.stone.id;
  const sets = [{ fallen: {}, broken: [] }, ...brokenSets(isle, 'cave', 12, 3)].map(set => ({ ...set, broken: [...new Set([...set.broken, stone])] }));
  for (const set of sets) {
    const run = caveRun();
    restore(run, set);
    run.gates.seal = true;
    assert.deepEqual(roadHolds(run, ROAD, ROAD.bounds).missing, [], JSON.stringify(set));
  }
  // Shut, the seal stops the road at the antechamber; whole, the cracked stone stops it at the crater.
  const shut = caveRun();
  restore(shut, { fallen: {}, broken: [stone] });
  assert.deepEqual(roadHolds(shut, ROAD, ROAD.bounds).missing, ['door', 'bowl']);
  // Over its width: every half metre along the road, 0.6 m to each side is floor (the narrowest place, the stone's
  // gap, is 1.6 m), never more than a step from the middle's height.
  for (const line of ROAD_LINES) for (let i = 1; i < line.length; i++) {
    const [ax, az] = line[i - 1], [bx, bz] = line[i], len = Math.hypot(bx - ax, bz - az), nx = -(bz - az) / len, nz = (bx - ax) / len;
    for (let d = 0; d <= len; d += .5) {
      const x = ax + (bx - ax) * d / len, z = az + (bz - az) * d / len, y = land(x, z);
      assert.notEqual(y, null, `road ${x.toFixed(1)},${z.toFixed(1)}`);
      for (const k of [-.6, .6]) {
        const side = isle.land(x + nx * k, z + nz * k);
        assert.ok(side !== null && Math.abs(side - y) <= .5 + 1e-9, `width at ${x.toFixed(1)},${z.toFixed(1)}: ${side} against ${y}`);
      }
    }
  }
});

test('the hammer lies in the crater; a cracked stone and a column stand within 20 m; the road goes on through the stone', () => {
  assert.ok(Math.hypot(HAMMER.x - CRATER.x, HAMMER.z - CRATER.z) < CRATER.flat);
  assert.equal(land(HAMMER.x, HAMMER.z), CRATER.floor);
  assert.ok(gap(HAMMER, HAMMER_TRY.stone) <= 20 && gap(HAMMER, HAMMER_TRY.column) <= 20);
  assert.equal(HAMMER_TRY.stone.kind, 'stone');
  assert.equal(HAMMER_TRY.column.kind, 'column');
  // Whole, the stone cuts the road; it is the only thing that does.
  const run = caveRun();
  run.gates.seal = true;
  const held = roadHolds(run, ROAD, ROAD.bounds);
  assert.ok(held.missing.includes('shore'));
  assert.deepEqual(held.blockers, [HAMMER_TRY.stone.id]);
  // The sword only sparks on it; the hammer breaks it.
  const events = [];
  apply(run, HAMMER_TRY.stone, 'sword', { by: 'hero', x: 0, z: 0 }, events);
  assert.ok(whole(run, HAMMER_TRY.stone));
  apply(run, HAMMER_TRY.stone, 'hammer', { by: 'hero', x: 0, z: 0 }, events);
  assert.ok(!whole(run, HAMMER_TRY.stone));
});

test('with the hammer won, one strike at a cracked stone is the hammer, drawn with a wind-up of its own; in the open the chain stays', () => {
  const s = HAMMER_TRY.stone, at = { x: s.x + 1.6, z: s.z + 1.1 };
  const run = caveRun(at, { powers: { hammer: true } });
  const d = Math.hypot(s.x - at.x, s.z - at.z);
  Object.assign(run.hero, { fx: (s.x - at.x) / d, fz: (s.z - at.z) / d });
  let broke = null, swing = null;
  for (let t = 0; t < 120 && broke === null; t++) {
    const events = step(run, { strike: t === 0 });
    swing ??= events.find(e => e.type === 'swing');
    if (events.some(e => e.type === 'break' && e.id === s.id)) broke = t;
  }
  assert.equal(swing?.move, 'smash', 'the first press is the hammer');
  assert.notEqual(broke, null, 'one strike broke the stone');
  assert.ok(broke >= 20, `drawn from his back first (${broke} ticks)`);
  // Facing nothing the hammer alone breaks, the first press is the sword's cut, as in a fight.
  const open = caveRun({ x: 150, z: -214 }, { powers: { hammer: true } });
  let first = null;
  for (let t = 0; t < 30 && !first; t++) first = step(open, { strike: t === 0 }).find(e => e.type === 'swing');
  assert.equal(first?.move, 'cut');
});

test('hammer scene under 6 s; skip grants at once; the power stays; nothing in the crater hears the first smash', () => {
  assert.ok(HAMMER_SCENE.ticks <= 360);
  const at = { x: HAMMER.x + 1, z: HAMMER.z };
  const run = caveRun(at);
  step(run, {});
  assert.equal(run.story.hammer, 'scene');
  let t = 0;
  while (run.story.hammer === 'scene' && t < 400) { step(run, {}); t++; }
  assert.ok(t <= HAMMER_SCENE.ticks + 2, `scene ${t} ticks`);
  assert.equal(run.powers.hammer, true);
  // Held power skips it.
  const skip = caveRun(at);
  step(skip, {});
  let s = 0;
  while (skip.story.hammer === 'scene' && s < 400) { step(skip, { powerHeld: true }); s++; }
  assert.ok(s <= HAMMER_SCENE.skip + 2, `skipped in ${s}`);
  assert.equal(skip.powers.hammer, true);
  // Kept: a copy of the run (as a save carries it) has it, and the scene never plays again.
  const copy = JSON.parse(JSON.stringify(skip));
  assert.equal(copy.powers.hammer, true);
  assert.equal(copy.parts.cave?.story?.hammer ?? copy.story.hammer, 'taken');
  // No group of foes lives in the crater's room of hearing.
  assert.ok(!Object.values(GROUPS).some(g => g.room === 'crater'));
  assert.equal(roomAt(HAMMER.x, HAMMER.z, CRATER.floor), 'crater');
});

test('the beam riddle solves from all 64 prism starts, D broken early or late, turned by every weapon; only the hammer and a fall break D; the seal opens for good', () => {
  const ctx = { by: 'hero', x: 0, z: 0 };
  for (const early of [true, false]) for (let a0 = 0; a0 < 8; a0++) for (let b0 = 0; b0 < 8; b0++) {
    const run = caveRun();
    const w = worldOf(run);
    (w.toys[BEAM.a.id] ??= {}).turn = a0;
    (w.toys[BEAM.b.id] ??= {}).turn = b0;
    if (early) apply(run, BEAM.d, 'hammer', ctx, []);
    const tools = ['sword', 'spear', 'hammer'];
    let n = 0;
    while (facingOf(run, BEAM.a) !== 0) apply(run, BEAM.a, tools[n++ % 3], ctx, []);
    while (facingOf(run, BEAM.b) !== 315) apply(run, BEAM.b, tools[n++ % 3], ctx, []);
    if (!early) assert.equal(beamPath(run).end, BEAM.d.id, 'whole, D stops the beam');
    if (!early) apply(run, BEAM.d, 'hammer', ctx, []);
    assert.equal(beamPath(run).end, 'seal', `start ${a0},${b0}`);
  }
  // What breaks D and what does not.
  for (const [tool, breaks] of [['sword', false], ['spear', false], ['fire', false], ['dawn', false], ['hammer', true], ['fall', true]]) {
    const run = caveRun();
    apply(run, BEAM.d, tool, ctx, []);
    assert.equal(!whole(run, BEAM.d), breaks, tool);
  }
  // A foe's blow at its ring does not turn a prism (hands-1: the shore's foes undid the riddle).
  const foe = caveRun();
  const was = facingOf(foe, BEAM.a);
  apply(foe, BEAM.a, 'sword', { by: null, x: 0, z: 0 }, []);
  assert.equal(facingOf(foe, BEAM.a), was);
  // Nothing breaks a prism; a burning blade turns it once, as steel does.
  const burn = caveRun();
  for (const tool of ['sword', 'spear', 'hammer', 'fire', 'dawn', 'fall']) apply(burn, BEAM.a, tool, ctx, []);
  assert.ok(whole(burn, BEAM.a));
  const before = facingOf(burn, BEAM.a);
  hit(burn, { id: 991, by: 'hero', weapon: 'sword', flame: true, dir: { fx: 1, fz: 0 }, shape: { kind: 'circle', x: BEAM.a.x - .8, z: BEAM.a.z, r: 1.2, low: LAKE.y - .5, high: LAKE.y + 2.2 } }, []);
  assert.equal(facingOf(burn, BEAM.a), (before + 45) % 360);
  // Held 60 ticks the seal opens, and stays open in a copy of the run.
  const run = caveRun(SPOTS.shore);
  const w = worldOf(run);
  (w.toys[BEAM.a.id] ??= {}).turn = 2;
  (w.toys[BEAM.b.id] ??= {}).turn = 2;
  apply(run, BEAM.d, 'hammer', ctx, []);
  for (let t = 0; t < SEAL.charge + 5; t++) step(run, {});
  assert.equal(run.gates.seal, true);
  assert.equal(run.story.seal.open, true);
  assert.equal(JSON.parse(JSON.stringify(run)).gates.seal, true);
});

test('deep water returns the hero near where he went in, one heart; the fords walk full width; the lunge flies the 5 m gap to island C', () => {
  // Off the south shore into the deep: back on the shore near where he went in, a heart less.
  const edge = { x: 136, z: -259 };
  const run = caveRun(edge);
  const hearts = run.hero.hearts;
  let back = null;
  for (let t = 0; t < 240 && !back; t++) for (const e of step(run, { x: 0, z: -1 })) if (e.type === 'back') back = e;
  assert.ok(back, 'he came back');
  assert.ok(Math.hypot(back.x - edge.x, back.z - edge.z) < 4, `back at ${back.x.toFixed(1)},${back.z.toFixed(1)}`);
  assert.equal(run.hero.hearts, hearts - 1);
  // The fords: floor over their whole width, at the water's height.
  for (const f of [FORD_1, FORD_2]) for (let x = f.x0 + .1; x <= f.x1 - .1; x += .4) for (let z = f.z0 + .1; z <= f.z1 - .1; z += .5) {
    assert.ok(land(x, z) !== null, `ford ${x},${z}`);
  }
  // The gap from the jut to island C: 5 m of deep water, lips level (a lunge from 2 m short of the edge flies it).
  assert.equal(land((JUT.x0 + JUT.x1) / 2, JUT.z0 + .2), LAKE.y);
  assert.equal(land(ISLE_C.x, ISLE_C.z + ISLE_C.r - .2), LAKE.y);
  assert.ok(Math.abs((JUT.z0) - (ISLE_C.z + ISLE_C.r) - 5) < .01);
  assert.equal(land(ISLE_C.x, JUT.z0 - 3), null);
  // A run and a strike from the jut: the lunge flies the gap.
  const lunge = caveRun({ x: (JUT.x0 + JUT.x1) / 2, z: JUT.z1 - 1.5 });
  for (let t = 0; t < 80; t++) step(lunge, { x: 0, z: -1, run: true, strike: t === 26 });
  for (let t = 0; t < 40; t++) step(lunge, {});
  assert.ok(Math.hypot(lunge.hero.x - ISLE_C.x, lunge.hero.z - ISLE_C.z) <= ISLE_C.r + .1, `stands at ${lunge.hero.x.toFixed(1)},${lunge.hero.z.toFixed(1)}`);
  void DEEP; void ROOMS; void THINGS;
});

test('Dorn grey before the fire, his three notes in order help him, a wrong note costs nothing, helped is kept; Nib spared or struck is remembered', async () => {
  const { DORN, NIB } = await import('../src/levels/isle/cave/land.js');
  const { ECHO } = await import('../src/levels/isle/cave/toys.js');
  const { FOLK, strikeNib } = await import('../src/levels/isle/cave/folk.js');
  // Before the cave's fire he stays asleep, whoever comes.
  const grey = caveRun({ x: DORN.x + 2, z: DORN.z });
  for (let t = 0; t < 20; t++) step(grey, {});
  assert.equal(grey.friends.dorn, 'asleep');
  // After it: he wakes, says the echo is gone, whistles three notes.
  const run = caveRun({ x: DORN.x + 2, z: DORN.z }, { lit: ['meadow', 'cave'] });
  const said = [];
  for (let t = 0; t < 20; t++) said.push(...step(run, {}).filter(e => e.type === 'say').map(e => e.line));
  assert.equal(run.friends.dorn, 'awake');
  assert.ok(said.includes('dornHello') && said.includes('dornWhistle'), said.join(','));
  // The rings come into a tick's events through the toys' phase; here they are given as the tick's events.
  const { folkStep } = await import('../src/levels/isle/cave/folk.js');
  const strike = id => { const c = ECHO.find(t => t.id === id); return [{ type: 'ring', id: c.id, x: c.x, z: c.z }]; };
  // A wrong note: back to the start, nothing lost.
  const wrong = strike(FOLK.dorn.tune[2]);
  folkStep(run, wrong);
  assert.ok(wrong.some(e => e.type === 'echoFlat'));
  assert.equal(run.story.folk.dorn.got, 0);
  for (const id of FOLK.dorn.tune) folkStep(run, strike(id));
  assert.equal(run.friends.dorn, 'helped');
  assert.equal(JSON.parse(JSON.stringify(run)).friends.dorn, 'helped');
  // Nib: spared, he waves; struck, he is gone for good with Flick's one line.
  const nib = caveRun({ x: NIB.x + 2, z: NIB.z + 3 });
  const waved = [];
  for (let t = 0; t < 10; t++) waved.push(...step(nib, {}).filter(e => e.type === 'nib'));
  assert.ok(waved.some(e => e.state === 'wave'));
  const events = [];
  assert.ok(strikeNib(nib, { kind: 'circle', x: NIB.x, z: NIB.z, r: 1, fx: 0, fz: 1 }, events));
  assert.equal(nib.friends.nib, 'gone');
  assert.ok(events.some(e => e.type === 'say' && e.line === 'nibGone'));
  assert.equal(strikeNib(nib, { kind: 'circle', x: NIB.x, z: NIB.z, r: 1, fx: 0, fz: 1 }, []), false);
});

test('the seesaw throws who stands on its north end up beside the upper mine when the load falls', async () => {
  const { SWING } = await import('../src/levels/isle/cave/toys.js');
  const end = { x: SWING.seesaw.x, z: SWING.seesaw.z + 3.2 };
  const run = caveRun({ x: end.x, z: end.z - .2 }, { powers: { hammer: true } });
  const at = run.hero.y;
  // The rope cut: the load falls on the south end.
  apply(run, SWING.rope, 'sword', { by: 'hero', x: SWING.rope.x, z: SWING.rope.z }, []);
  let top = at;
  for (let t = 0; t < 150; t++) { step(run, t > 40 ? { x: 0, z: -1 } : {}); top = Math.max(top, run.hero.y); }
  assert.ok(top - at > 6, `thrown ${(top - at).toFixed(1)} m up`);
});

test('the lit fire\'s warm air lifts the hero out through the vault and he glides to the Hearth', async () => {
  const { WARM, HALL } = await import('../src/levels/isle/cave/land.js');
  const run = caveRun({ x: WARM.x + .5, z: WARM.z }, { lit: ['meadow', 'cave'] });
  let top = run.hero.y, out = null, high = false;
  for (let t = 0; t < 60 * 40 && !out; t++) {
    high ||= run.hero.y >= HALL.roof + 3;
    const up = !high;
    // In the column: jump and hold it (the cloak opens, the air lifts); above the hole: steer to the Hearth (0, -180).
    const dx = 0 - run.hero.x, dz = -180 - run.hero.z, d = Math.hypot(dx, dz);
    // In the column he circles in it (a glide turns 120° a second: a circle of some 3.3 m), as a player rides warm air.
    const cx = run.hero.x - WARM.x, cz = run.hero.z - WARM.z, c = Math.hypot(cx, cz) || 1;
    const round = { x: -cz / c - cx / c * .6, z: cx / c - cz / c * .6 };
    const input = { jump: t % 40 === 1 && !run.hero.air, jumpHeld: true, ...up ? round : { x: dx / d, z: dz / d } };
    step(run, input);
    top = Math.max(top, run.hero.y);
    // Over the Hearth's square (its own warm air then lifts him again).
    if (run.part === 'hearth' && Math.hypot(run.hero.x, run.hero.z + 180) < 25) out = { ...run.hero };
  }
  assert.ok(top > HALL.roof, `rose to ${top.toFixed(1)} m, over the roof at ${HALL.roof}`);
  assert.ok(out && out.y > 2, 'glided over the Hearth\'s square');
});

test('a reload keeps what the cave gave for good: the hammer, the stone and the dull crystal broken, the seal open, a chest found', async () => {
  const { keepIsle } = await import('../src/story.js');
  const run = caveRun(SPOTS.shore, { powers: { hammer: true } });
  // As a run that lit the meadow has it: its fire done, the art of its memory learnt.
  run.arts.counter = true;
  run.parts.meadow.done = true;
  apply(run, HAMMER_TRY.stone, 'hammer', { by: 'hero', x: 0, z: 0 }, []);
  apply(run, BEAM.d, 'hammer', { by: 'hero', x: 0, z: 0 }, []);
  Object.assign(run.story.seal, { open: true });
  run.gates.seal = true;
  run.story.found.push('cave.song');
  const saved = JSON.parse(JSON.stringify(keepIsle(run)));
  const back = createRun({ checkpoint: saved });
  isle.setup(back, 'play');
  assert.equal(back.part, 'cave');
  assert.equal(back.powers.hammer, true);
  assert.ok(!whole(back, HAMMER_TRY.stone) && !whole(back, BEAM.d));
  assert.equal(back.gates.seal, true);
  assert.ok(back.story.found.includes('cave.song'));
  // The road from the shore to the hall's door holds after the reload.
  assert.deepEqual(roadHolds(back, ROAD, ROAD.bounds).missing, []);
});

test('no foe walks onto a ford: the walker crosses both with the shore\'s groups awake, none of them on one', async () => {
  const { LAB_BOTS, newMemory } = await import('../src/lab/bots.js');
  const { onFord } = await import('../src/levels/isle/cave/land.js');
  for (const seed of [2]) {
    const run = caveRun(SPOTS.mouth, { seed }), memory = newMemory(seed);
    let crossed = 0;
    for (let t = 0; t < 60 * 240 && run.hero.z > -300; t++) {
      step(run, LAB_BOTS.cave(run, memory));
      if (onFord(run.hero.x, run.hero.z)) crossed++;
      // The ringers fly over (and one knocked down lies where it fell): the walkers are the diggers and soldiers.
      for (const e of run.enemies) if (e.hp > 0 && e.type !== 'ringer' && !e.airy) assert.ok(!onFord(e.x, e.z), `seed ${seed}: ${e.type} ${e.id} on a ford at tick ${run.tick}`);
    }
    assert.ok(crossed > 0 && run.hero.z <= -300, `seed ${seed}: crossed and reached the antechamber (${run.hero.x.toFixed(1)}, ${run.hero.z.toFixed(1)})`);
  }
});
