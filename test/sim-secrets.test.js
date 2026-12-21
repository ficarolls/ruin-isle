import assert from 'node:assert/strict';
import test from 'node:test';
import { distance } from '../src/enemies.js';
import { EXPLORER_ROUTE, newMemory, travel } from '../src/lab/bots.js';
import { createInspector } from '../src/lab/inspect.js';
import { OLD_GIFTS, deal } from '../src/cards.js';
import { LEVELS } from '../src/levels/index.js';
import { PATH, PLACES, SECRET_CHESTS, STONES, TOWER, TOWER_WAY, pathDistance, walk } from '../src/levels/meadow/land.js';
import { checkpoint, choose, createRun, step } from '../src/sim.js';
import { TUNING } from '../src/tuning.js';

const meadow = LEVELS.meadow;
const [nook, sea, top] = SECRET_CHESTS;
const SHORE = { x: 22.4, z: 45.2 };
const advance = (run, ticks, input = {}) => Array.from({ length: ticks }, () => step(run, input)).flat();

function place(run, x, z, fx = 1, fz = 0) {
  const y = meadow.height(x, z);
  Object.assign(run.hero, { x, z, y, px: x, pz: z, py: y, fx, fz, safe: { x, z }, dashSafe: { x, z } });
}
function quiet(options) {
  const run = createRun(options);
  run.enemies = [];
  return run;
}
/** Walks (or runs and leaps, with `jump`) to a point, at most `ticks` steps. */
function go(run, target, { jump = false, ticks = 600 } = {}) {
  const events = [];
  for (let i = 0; i < ticks && run.status === 'play'; i++) {
    const { hero } = run, gap = distance(hero, target);
    if (gap < .3 && !hero.air) break;
    const x = (target.x - hero.x) / gap, z = (target.z - hero.z) / gap;
    const leap = jump && !hero.air && meadow.hole(hero.x + x * .25, hero.z + z * .25);
    events.push(...step(run, { x, z, jump: leap }));
  }
  return events;
}
function cutThicket(run) {
  for (const id of [101, 102, 103]) {
    const bush = PLACES.bushes.find(b => b.id === id);
    place(run, bush.x + 1.3, bush.z, -1, 0);
    step(run, { strike: true });
    advance(run, 30);
    assert.ok(run.story.cut.includes(id), `bush ${id} is cut`);
  }
}
const take = run => choose(run, 0);

test('each secret lies at least 8 m from the path, and its chest stands in its own room', () => {
  for (const chest of SECRET_CHESTS) {
    assert.ok(pathDistance(chest.x, chest.z) >= 8, chest.name);
    assert.ok(distance(chest, chest.room) < chest.room.r);
    assert.ok(Math.abs(meadow.height(chest.room.x, chest.room.z) - chest.y) < .05, chest.name);
  }
  assert.deepEqual(meadow.secretChests.map(c => c.name), ['thicket', 'stones', 'tower']);
});

test('the nook has one way in, through its neck, and the bushes close it on foot, by dash and by jump', () => {
  const run = quiet();
  // Every walkable point around the nook that is not its neck lies outside the hero's reach.
  for (let z = 54; z <= 63; z += .25) for (let x = -31; x <= -26.8; x += .25) {
    if (walk(x, z) < -TUNING.hero.radius) assert.ok(Math.hypot(x - nook.room.x, z - nook.room.z) < nook.room.r || Math.abs(z - 58.5) < .8, `${x} ${z}`);
  }
  for (const input of [{}, { dash: true }, { jump: true }]) {
    place(run, -22.8, 58.5, -1, 0);
    for (let i = 0; i < 180; i++) step(run, { x: -1, z: 0, ...(i % 20 === 0 ? input : {}) });
    assert.ok(run.hero.x > -24.3 + .6, `stopped by the first bush (${JSON.stringify(input)})`);
    assert.equal(run.status, 'play');
  }
  // From the meadow beside the mouth the chest is out of reach.
  for (const z of [56.6, 60.2]) {                   // beside the mouth, clear of the side bushes
    place(run, -23.4, z, -1, 0);
    advance(run, 120, { x: -1, z: 0 });
    assert.equal(run.status, 'play');
  }
});

test('at the nook mouth no walk, jump or dash from any side wedges the hero in a solid or lets it into the nook uncut', () => {
  const solid = (x, z) => [...meadow.colliders, ...quiet().solids].some(c => !c.box && Math.hypot(x - c.x, z - c.z) < c.r + TUNING.hero.radius);
  // Each way of moving on its own: a walk, jumps, dashes from the ground, and a dash in the air (another path).
  const modes = { walk: () => ({}), jump: i => ({ jump: i % 30 === 5 }), dash: i => ({ dash: i % 20 === 5 }),
    'air dash': i => ({ jump: i === 5, dash: i === 15 }),
    'full haste air dash': i => ({ run: true, jump: i === 12, dash: i === 22 }) };
  const inNook = ({ x, z }) => Math.hypot(x - nook.room.x, z - nook.room.z) < nook.room.r + .3;
  for (let sx = -23.5; sx <= -19; sx += 1) for (let sz = 55.5; sz <= 62.5; sz += 1) for (let a = 0; a < 16; a++) {
    if (walk(sx, sz) > -TUNING.hero.radius || solid(sx, sz)) continue;
    for (const [mode, press] of Object.entries(modes)) {
      const run = quiet(), inspector = createInspector(run), angle = a / 16 * Math.PI * 2;
      place(run, sx, sz);
      for (let i = 0; i < 60; i++) {
        inspector.look(step(run, { x: Math.cos(angle), z: Math.sin(angle), ...press(i) }));
        assert.ok(!inNook(run.hero), `${mode} into the nook from ${sx} ${sz} at ${a}`);
      }
      assert.deepEqual(inspector.faults.filter(f => f.rule === 'place'), [], `${mode} from ${sx} ${sz} at ${a}`);
    }
  }
});

test('after the bushes are cut the hero walks in and the thicket chest offers three gifts', () => {
  const run = quiet();
  cutThicket(run);
  place(run, -22.6, 58.5, -1, 0);
  const events = go(run, { x: nook.x + 1.2, z: nook.z });
  assert.equal(run.status, 'choosing');
  assert.equal(run.offerFrom, 'thicket');
  assert.equal(run.offer.length, 3);
  assert.ok(events.some(e => e.type === 'chest' && e.which === 'thicket' && e.y === nook.y));
  take(run);
  assert.deepEqual(run.story.found, ['thicket']);
  assert.equal(run.story.chests.small, 'shut');
  assert.equal(run.gates.court, 'shut');
});

test('running jumps cross the sea stones to the rock and back, each gap shorter than a running jump', () => {
  // The shore's edge toward the first stone, where the water begins.
  const edge = { x: STONES[0].x - STONES[0].r, z: STONES[0].z, r: 0 };   // tops are squares: along x a side is r away
  while (meadow.hole(edge.x - .02, edge.z)) edge.x -= .02;
  const surfaces = [edge, ...STONES];
  for (let i = 1; i < surfaces.length; i++) {
    const gap = distance(surfaces[i - 1], surfaces[i]) - surfaces[i - 1].r - surfaces[i].r;
    assert.ok(gap > 1.6 && gap < 2.6, `gap ${i}: ${gap}`);
  }
  const run = quiet();
  place(run, SHORE.x - 1, SHORE.z);
  for (const stone of STONES) {
    // Right after a real running landing the place is safe already: a fall now returns to this stone.
    const landing = [];
    for (let i = 0; i < 200 && !landing.length; i++) {
      const gap = distance(run.hero, stone), x = (stone.x - run.hero.x) / gap, z = (stone.z - run.hero.z) / gap;
      const leap = !run.hero.air && meadow.hole(run.hero.x + x * .25, run.hero.z + z * .25);
      if (step(run, { x, z, jump: leap }).some(e => e.type === 'land')) landing.push(step(run, { x, z }));
    }
    assert.ok(landing.length && Math.abs(run.hero.safe.x - stone.x) < stone.r && Math.abs(run.hero.safe.z - stone.z) < stone.r, `safe on ${stone.x}`);
    go(run, stone, { jump: true });
    assert.equal(run.hero.state, 'move');
    assert.ok(distance(run.hero, stone) < stone.r && Math.abs(run.hero.y - stone.y) < 1e-9, `on ${stone.x}`);
  }
  go(run, { x: sea.x - 1.1, z: sea.z });
  assert.equal(run.offerFrom, 'stones');
  take(run);
  for (const stone of [...STONES.slice(0, -1).reverse(), SHORE]) {
    go(run, stone, { jump: true });
    assert.ok(distance(run.hero, stone) < .5 && !meadow.hole(run.hero.x, run.hero.z), `back on ${stone.x}`);
  }
  assert.equal(run.hero.hearts, run.hero.maxHearts);
  assert.equal(run.stats.deaths, 0);
});

test('a fall from every stone, also after a landing off its middle, costs one heart and puts the hero back on it', () => {
  const surfaces = [SHORE, ...STONES];
  surfaces.forEach((stone, i) => {
    const run = quiet(), next = surfaces[i === surfaces.length - 1 ? i - 1 : i + 1], gap = distance(stone, next);
    run.story.found.push('stones');                // the rock's chest is open already
    // Where a running jump from the last surface ends: about 1 m in from the stone's middle.
    const from = i ? surfaces[i - 1] : stone, k = i ? 1.05 / distance(stone, from) : 0;
    place(run, stone.x + (from.x - stone.x) * k, stone.z + (from.z - stone.z) * k);
    advance(run, 2);
    const events = [], away = { x: (next.x - stone.x) / gap, z: (next.z - stone.z) / gap };
    for (let i = 0; i < 140 && !events.some(e => e.type === 'fell'); i++) events.push(...step(run, away));
    events.push(...advance(run, 60));
    assert.ok(events.some(e => e.type === 'fell'), `fell from ${stone.x}`);
    const back = events.find(e => e.type === 'back');
    assert.ok(back && distance(back, stone) < (stone.r ?? 1) + .01, `back from ${stone.x}`);
    assert.equal(run.hero.hearts, run.hero.maxHearts - 1);
    assert.ok(!meadow.hole(run.hero.x, run.hero.z));
  });
});

test('a fall into the water with the last heart is a defeat, and the retry keeps found secrets', () => {
  const run = quiet();
  run.story.found.push('thicket');
  run.cards.push('wind');
  place(run, STONES[0].x, STONES[0].z);
  run.hero.hearts = 1;
  const events = advance(run, 120, { x: 0, z: 1 });
  assert.ok(events.some(e => e.type === 'down'));
  advance(run, TUNING.stage.retry + 400);
  assert.equal(run.status, 'play');
  assert.deepEqual(run.story.found, ['thicket']);
});

test('the water between the stones is the only hole of the meadow', () => {
  for (let z = -50; z <= 120; z += .5) for (let x = -44; x <= 44; x += .5) {
    if (meadow.hole(x, z)) assert.ok(x > 22 && x < 42.8 && z > 42.6 && z < 48.2, `${x} ${z}`);
  }
  for (const stone of STONES) assert.equal(meadow.hole(stone.x, stone.z), false);
  // No blob can follow the hero there.
  for (const blob of PLACES.blobs) assert.ok(blob.x + TUNING.enemy.leash + 3 < 22);
});

test('the tower way climbs on foot without a jump to the top, and leads back down', () => {
  const run = quiet();
  place(run, 21, 58.3);
  // Walking only: never in the air, never a fall, all the way up.
  let air = 0;
  for (const [x, z] of TOWER_WAY) {
    for (let i = 0; i < 600 && distance(run.hero, { x, z }) > .3; i++) {
      const d = distance(run.hero, { x, z });
      step(run, { x: (x - run.hero.x) / d, z: (z - run.hero.z) / d });
      air = Math.max(air, run.hero.air);
    }
  }
  assert.equal(air, 0);
  assert.ok(Math.abs(run.hero.y - TOWER.y) < 1e-9);
  go(run, { x: top.x, z: top.z + 1.1 });
  assert.equal(run.offerFrom, 'tower');
  take(run);
  for (const [x, z] of [...TOWER_WAY].reverse()) go(run, { x, z });
  assert.ok(walk(run.hero.x, run.hero.z) < 0 && run.hero.y < 6.5);
  assert.equal(run.hero.hearts, run.hero.maxHearts);
});

test('the tower way cannot be cut short from the ground or left from the top', () => {
  const run = quiet();
  // Walking or jumping at the way from the meadow beside it ends on the meadow.
  for (const runFast of [false, true]) for (const [x, z, fx, fz] of [[24, 55.5, 1, -.3], [23.6, 61, 1, .2], [24.3, 52.5, 1, 0]]) {
    place(run, x, z, fx, fz);
    Object.assign(run.hero, { haste: Number(runFast), ramp: TUNING.hero.ramp, dashCooldown: 0 });
    for (let i = 0; i < 120; i++) step(run, { x: fx, z: fz, run: runFast, jump: i % 25 === 0, dash: runFast && i === 10 });
    assert.ok(run.hero.y < 7.4, `from ${x} ${z}`);
  }
  // Off the top in any direction but the way: the hero stays on top.
  for (const runFast of [false, true]) for (let a = 0; a < 8; a++) {
    const angle = a * Math.PI / 4, fx = Math.cos(angle), fz = Math.sin(angle);
    if (fz > .9) continue;
    place(run, TOWER.x, TOWER.z, fx, fz);
    Object.assign(run.hero, { haste: Number(runFast), ramp: TUNING.hero.ramp, dashCooldown: 0 });
    for (let i = 0; i < 90; i++) step(run, { x: fx, z: fz, run: runFast, jump: i % 30 === 0, dash: i === 40 });
    assert.ok(distance(run.hero, TOWER) < TOWER.r && run.hero.y > TOWER.y - 1.3, `angle ${a}`);
  }
});

test('a secret chest opens only to a hero standing on its floor: not in a jump, not from the water beside it', () => {
  const run = quiet();
  // A jump at the tower chest from the top's far side: no offer in the air, the offer comes on landing.
  place(run, TOWER.x, TOWER.z + 1.4, 0, -1);
  const events = [];
  for (let i = 0; i < 90 && run.status === 'play'; i++) events.push(...step(run, { x: 0, z: -1, jump: i === 0 }));
  const offered = events.findIndex(e => e.type === 'offer'), landed = events.findIndex(e => e.type === 'land');
  assert.ok(landed >= 0 && offered > landed, `offer ${offered} after landing ${landed}`);
  // In the water beside the rock, within reach of the stones chest, a falling hero opens nothing.
  const low = quiet();
  place(low, sea.x + 1.6, sea.z, 1, 0);
  assert.ok(meadow.hole(low.hero.x, low.hero.z) && distance(low.hero, sea) <= TUNING.stage.chestReach);
  const fall = advance(low, 60);
  assert.ok(fall.some(e => e.type === 'fell') && !fall.some(e => e.type === 'offer'));
});

test("no chest offers Seeker's Chime once every other secret chest is found, and the old pool is untouched", () => {
  // Real histories: each found chest gave the gift it offered first; then the next chest opens where the game opens it.
  const history = (seed, found, gifts) => {
    const run = quiet({ seed, ...(gifts && { gifts }) });
    for (const name of found) {
      const card = deal(seed, run.cards, name, run.gifts).find(id => id !== 'seeker') ?? deal(seed, run.cards, name, run.gifts)[0];
      run.cards.push(card);
      if (name === 'small') run.story.chests.small = 'open';
      else run.story.found.push(name);
    }
    return run;
  };
  const opened = (run, chest) => {
    if (chest === 'small' || chest === 'big') {
      Object.assign(run, { stepName: chest === 'small' ? 'puzzle' : 'court' });
      if (chest === 'small') { run.gates.front = 'open'; place(run, PLACES.chest.x, PLACES.chest.z + 1.5, 0, -1); }
      else { run.story.chests.big = 'shut'; run.story.wave = 0; place(run, PLACES.bigChest.x, PLACES.bigChest.z + 1.5, 0, -1); }
    } else {
      const c = SECRET_CHESTS.find(c => c.name === chest);
      run.story.cut.push(101, 102, 103);
      place(run, chest === 'thicket' ? c.x + 1.2 : chest === 'tower' ? c.x : c.x - 1.1, chest === 'tower' ? c.z + 1.1 : c.z);
    }
    advance(run, 2);
    assert.equal(run.offerFrom, chest);
    return run.offer;
  };
  let seen = 0;
  for (let seed = 1; seed <= 120; seed++) {
    const pool = run => run.gifts.filter(id => id !== 'seeker');
    for (const [found, chest] of [[['thicket', 'tower'], 'stones'], [['tower', 'stones'], 'thicket'], [['thicket', 'stones'], 'tower'],
      [['thicket', 'tower', 'stones'], 'small'], [['thicket', 'tower', 'stones', 'small'], 'big']]) {
      const run = history(seed, found);
      assert.deepEqual(opened(run, chest), deal(seed, run.cards, chest, pool(run)), `seed ${seed}: ${chest} after ${found}`);
    }
    // While another secret is left the full pool deals, Seeker's Chime included.
    const early = history(seed, ['thicket']);
    const offer = opened(early, 'stones');
    assert.deepEqual(offer, deal(seed, early.cards, 'stones', early.gifts));
    seen += offer.includes('seeker');
    // The six old gifts have no Seeker's Chime: the old pool deals exactly as before.
    const old = history(seed, ['thicket', 'tower', 'stones'], OLD_GIFTS);
    assert.deepEqual(opened(old, 'small'), deal(seed, old.cards, 'small', OLD_GIFTS));
  }
  assert.ok(seen > 5, `seeker is still offered while another secret is left (${seen} of 120)`);
});

test('a pool of gifts so small that only Seeker\'s Chime is left still offers it: no chest stands empty', () => {
  // A real history: the thicket, the tower and the ruin's small chest each gave a gift; the sea chest opens last.
  const run = quiet({ gifts: ['edge', 'wind', 'ember', 'seeker'] });
  run.cards.push('edge', 'wind', 'ember');
  run.story.found.push('thicket', 'tower');
  run.story.chests.small = 'open';
  place(run, sea.x - 1.1, sea.z);
  advance(run, 2);
  assert.deepEqual(run.offer, ['seeker']);
});

test('a save after each secret keeps it, also before the mirrors are solved', () => {
  let run = quiet();
  cutThicket(run);
  place(run, -22.6, 58.5, -1, 0);
  go(run, { x: nook.x + 1.2, z: nook.z });
  const events = take(run);
  assert.ok(events.some(e => e.type === 'checkpoint'));
  for (const [chest, target] of [['stones', sea], ['tower', top]]) {
    const saved = JSON.parse(JSON.stringify(checkpoint(run)));
    run = createRun({ checkpoint: saved });
    assert.equal(run.story.solved, false);
    assert.equal(run.stepName, 'grass');
    run.enemies = [];
    place(run, target.room.x + (chest === 'stones' ? -1 : 0), target.room.z + (chest === 'tower' ? 1.1 : 0));
    go(run, { x: target.x + (chest === 'stones' ? -1.1 : 0), z: target.z + (chest === 'tower' ? 1.1 : 0) });
    assert.equal(run.offerFrom, chest);
    take(run);
  }
  const final = createRun({ checkpoint: JSON.parse(JSON.stringify(checkpoint(run))) });
  assert.deepEqual(final.story.found, ['thicket', 'stones', 'tower']);
  assert.equal(final.cards.length, 3);
  // Secrets move no story: the ruin's chests and gates are as before. A found chest does not open again.
  assert.deepEqual(final.story.chests, { small: 'shut', big: 'hidden' });
  assert.equal(final.gates.court, 'shut');
  final.enemies = [];
  place(final, sea.x - 1.1, sea.z);
  advance(final, 30);
  assert.equal(final.status, 'play');
});

test('from every metre of the path something of interest is at most 25 m away', () => {
  // Bushes, secrets and their signs only: the birds of the view are not rules.
  const marks = [...PLACES.bushes, ...SECRET_CHESTS, ...STONES, TOWER];
  for (let i = 1; i < PATH.length; i++) {
    const [ax, az] = PATH[i - 1], [bx, bz] = PATH[i], length = Math.hypot(bx - ax, bz - az);
    for (let t = 0; t <= length; t++) {
      const x = ax + (bx - ax) * t / length, z = az + (bz - az) * t / length;
      if (z < 3) continue;                         // the ruin itself is the goal there
      const nearest = Math.min(...marks.map(m => Math.hypot(m.x - x, m.z - z)));
      assert.ok(nearest <= 25, `${x.toFixed(1)} ${z.toFixed(1)}: ${nearest.toFixed(1)}`);
    }
  }
});

test('the explorer route opens all three chests and finishes the meadow, from the cove too', () => {
  assert.ok(EXPLORER_ROUTE.filter(leg => leg.do === 'open').length === 3);
  const run = createRun({ seed: 5, from: 'shore' }), bot = travel('explorer'), memory = newMemory(5);
  for (let i = 0; i < 4 * 3600 && run.status !== 'won'; i++) {
    const input = bot(run, memory);
    if (run.status === 'choosing') choose(run, input.choose);
    else step(run, input);
  }
  assert.equal(run.status, 'won');
  assert.deepEqual([...run.story.found].sort(), ['stones', 'thicket', 'tower']);
});

test('the eye stays clear of the tower on its way, stands back on top facing the temple, and comes back after the descent', async () => {
  const { createCamera } = await import('../src/camera.js');
  const { camera: limits } = await import('../src/view/stages/meadow/camera.js');
  const { ground } = await import('../src/view/stages/meadow/land.js');
  const rig = createCamera(), run = quiet();
  rig.place(limits, ground);
  rig.resize(16, 9);
  place(run, 21, 58.3);
  rig.reset(run.hero);
  const gap = () => rig.camera.position.distanceTo({ x: run.hero.x, y: run.hero.y + 1.35, z: run.hero.z });
  const walkTo = target => {
    for (let i = 0; i < 600 && distance(run.hero, target) > .3; i++) {
      const d = distance(run.hero, target);
      step(run, { x: (target.x - run.hero.x) / d, z: (target.z - run.hero.z) / d });
      rig.update(run, run.hero.x, run.hero.y, run.hero.z, 1 / 60, false);
      if (run.hero.y > 6.6) assert.ok(gap() > 4, `eye ${gap().toFixed(2)} m from the hero at ${run.hero.x.toFixed(1)} ${run.hero.z.toFixed(1)}`);
    }
  };
  for (let i = 0; i < 240; i++) rig.update(run, run.hero.x, run.hero.y, run.hero.z, 1 / 60, false);
  const normal = gap();
  for (const [x, z] of TOWER_WAY) walkTo({ x, z });
  run.story.found.push('tower');                     // the chest is not the point here
  walkTo(TOWER);
  for (let i = 0; i < 240; i++) rig.update(run, run.hero.x, run.hero.y, run.hero.z, 1 / 60, false);
  assert.ok(gap() > normal + 5, `on top ${gap().toFixed(1)} m`);
  assert.ok(rig.camera.position.z > run.hero.z + 5 && rig.camera.fov > 50, 'behind, looking north, wide');
  for (const [x, z] of [...TOWER_WAY].reverse()) walkTo({ x, z });
  walkTo({ x: 19, z: 58 });
  for (let i = 0; i < 300; i++) rig.update(run, run.hero.x, run.hero.y, run.hero.z, 1 / 60, false);
  assert.ok(Math.abs(gap() - normal) < .6 && Math.abs(rig.camera.fov - 48) < .5, `back to ${gap().toFixed(2)} m`);
  // At the foot, with the tower behind the hero, the eye does not climb over the trunk.
  walkTo({ x: 23, z: 58.9 });
  walkTo({ x: 21.4, z: 58.9 });
  for (let i = 0; i < 300; i++) rig.update(run, run.hero.x, run.hero.y, run.hero.z, 1 / 60, false);
  assert.ok(rig.camera.position.y - run.hero.y < 4.5, `eye ${(rig.camera.position.y - run.hero.y).toFixed(1)} m above the hero at the foot`);
});

test('the explorer started anywhere on the way, the tower top too, picks up there, still finds every secret and gets home', () => {
  for (const [x, z, found] of [[-12, 86, ['thicket', 'tower']], [-28.4, 58.5, []], [29.5, 55.8, ['thicket']],
    [33, 56.05, ['thicket', 'tower']], [33.5, 46, ['thicket', 'tower', 'stones']], [27.6, 44.6, ['thicket']],
    [29.5, 58.6, ['thicket', 'tower', 'stones']], [29.5, 58.6, ['tower', 'stones']], [-12, 86, ['tower']]]) {
    const run = quiet({ seed: 5 }), bot = travel('explorer'), memory = newMemory(5);
    run.story.found.push(...found);
    run.cards.push(...['wind', 'quick', 'edge'].slice(0, found.length));
    run.story.cut.push(101, 102, 103);
    place(run, x, z);
    let falls = 0;
    for (let i = 0; i < 4 * 3600 && run.status !== 'won'; i++) {
      const input = bot(run, memory);
      if (run.status === 'choosing') choose(run, input.choose);
      else falls += step(run, input).filter(e => e.type === 'fell').length;
    }
    assert.equal(run.status, 'won', `from ${x} ${z}`);
    assert.deepEqual([...run.story.found].sort(), ['stones', 'thicket', 'tower']);
    assert.equal(falls, 0, `falls from ${x} ${z}`);
  }
});
