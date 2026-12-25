import assert from 'node:assert/strict';
import test from 'node:test';
import { createFlow, next } from '../src/app/flow.js';
import { addEnemy, crowdBlow, crowdChoices, crowdEscape, crowdPick, radians } from '../src/enemies.js';
import { playFight } from '../src/lab/fights.js';
import { checkpoint, createRun, step } from '../src/sim.js';
import { commitSave } from '../src/app/save.js';
import { TUNING } from '../src/tuning.js';
import { LEVELS } from '../src/levels/index.js';
import { SQUARE } from '../src/levels/vigil/land.js';
import { BOTS, newMemory } from '../src/lab/bots.js';

const crowd = run => run.enemies.filter(e => (e.type === 'husk' || e.type === 'soldier') && e.hp);
const idle = { x: 0, z: 0 };

function placeHero(run, x, z, fx = 0, fz = -1) {
  Object.assign(run.hero, { x, z, px: x, pz: z, fx, fz, safe: { x, z }, dashSafe: { x, z } });
}

function startWave(run, wave) {
  run.enemies = [];
  Object.assign(run.story, { wave: wave - 1, waveAt: run.tick + 1 });
  step(run, idle);
  step(run, idle);
}

test('the first launch opens the vigil, and its link and skip go to the same prologue', () => {
  assert.equal(createFlow({ seen: false, checkpoint: null }).level, 'vigil');
  const at = { level: 'vigil', step: 'horde' };
  let { flow, effects } = next(next(createFlow({ seen: false, checkpoint: null, at }), { type: 'boot' }).flow, { type: 'loaded' });
  assert.equal(flow.state, 'prologue');
  assert.deepEqual(effects, [{ type: 'start', ...at }]);
  // The vigil is a prologue: it can be skipped, and the skip goes to the water and on to the meadow.
  ({ flow, effects } = next(flow, { type: 'skip' }));
  assert.equal(flow.state, 'water');
  assert.ok(effects.some(e => e.type === 'load' && e.stage === 'meadow'));
  // Its end crosses the water to the shore; an unrelated win does not end it.
  const playing = next(next(createFlow({ seen: true, checkpoint: null, at }), { type: 'boot' }).flow, { type: 'loaded' }).flow;
  assert.equal(next(playing, { type: 'won', level: 'meadow' }).flow.state, 'prologue');
  assert.equal(next(playing, { type: 'won', level: 'vigil' }).flow.state, 'water');
});

test('the vigil has its five steps and keeps nothing in a save', () => {
  assert.deepEqual(LEVELS.vigil.steps, ['bridge', 'horde', 'colossus', 'king', 'fall']);
  // A checkpoint of the vigil is not one Continue could restore: the save keeps none of it.
  const memory = new Map(), storage = { getItem: k => memory.get(k) ?? null, setItem: (k, v) => memory.set(k, v), removeItem: k => memory.delete(k) };
  const intent = commitSave(storage, { seen: false, checkpoint: null }, { checkpoint: checkpoint(createRun({ level: 'vigil', step: 'horde' })) });
  assert.equal(intent.checkpoint, null);
  assert.equal(LEVELS.vigil.prologue, true);
  assert.ok(!LEVELS.meadow.prologue);
});

test('the three waves are 13, 18 and 24: the first with one soldier (the hammer\'s hint), the last with two', () => {
  const run = createRun({ level: 'vigil', step: 'horde', seed: 3 });
  step(run, idle);
  assert.equal(crowd(run).length, 13);
  assert.equal(crowd(run).filter(e => e.type === 'soldier').length, 1);
  for (const [wave, husks, soldiers] of [[2, 18, 0], [3, 22, 2]]) {
    startWave(run, wave);
    assert.equal(crowd(run).filter(e => e.type === 'husk').length, husks);
    assert.equal(crowd(run).filter(e => e.type === 'soldier').length, soldiers);
    for (const e of crowd(run)) assert.ok(Math.hypot(e.x - SQUARE.x, e.z - SQUARE.z) < SQUARE.r, 'spawned on the square');
  }
});

test('a husk falls to one blow of the burning sword; the soldier\'s armour turns the sword until the hammer breaks it', () => {
  const fight = (type, weapon) => {
    const run = createRun({ level: 'vigil', step: 'horde', seed: 1 });
    run.enemies = [];
    run.story.waveEnd = 1e9;
    run.hero.weapon = weapon;
    placeHero(run, 0, 4);
    const e = addEnemy(run, type, { x: 0, z: 2.6 }, 'move', []);
    e.avoidUntil = Infinity;                                 // it never strikes back (it steps aside instead)
    const hits = [];
    for (let t = 0; t < 1200 && e.hp; t++) {
      const events = step(run, { ...idle, strike: t % 12 < 2 });
      hits.push(...events.filter(ev => ev.type === 'hit' && ev.id === e.id));
      if (e.state === 'flinch' && e.stateTicks > 20) { e.state = 'move'; e.stateTick = 0; }   // up again at once, for the count
    }
    assert.equal(e.hp, 0, `${type} still stands against the ${weapon}`);
    return hits;
  };
  assert.equal(fight('husk', 'sword').length, 1);
  const hammer = fight('soldier', 'hammer'), sword = fight('soldier', 'sword');
  assert.equal(hammer[0].armorBreak, true, 'the first hammer blow breaks the armour');
  assert.ok(hammer.slice(1).every(h => !h.armor), 'then every blow bites in full');
  assert.ok(sword.every(h => h.armor && h.reaction === 'cut'), 'the sword only rings on it');
  assert.ok(hammer.length <= 4 && sword.length > hammer.length + 2, `hammer ${hammer.length} blows, sword ${sword.length}`);
});

test('two shades strike at most, and the others keep moving round the hero', () => {
  const run = createRun({ level: 'vigil', step: 'horde', seed: 5 });
  startWave(run, 3);
  let moved = 0, still = 0;
  for (let t = 0; t < 1800; t++) {
    step(run, idle);
    const striking = run.enemies.filter(e => e.impact !== null && e.impact !== undefined);
    assert.ok(striking.length <= 2, `${striking.length} reserved at tick ${run.tick}`);
    for (const e of crowd(run)) if (e.state === 'move') Math.hypot(e.x - e.px, e.z - e.pz) > 1e-3 ? moved++ : still++;
  }
  assert.ok(still < moved * .05, `${still} still against ${moved} moving`);
});

test('a hero ringed at the balustrade gets no blow without a way out', () => {
  const run = createRun({ level: 'vigil', step: 'horde', seed: 1 });
  run.enemies = [];
  run.story.waveEnd = Infinity;
  // At the west edge: the balustrade there is whole (the bridge, the stair and the guardian's bay open the others).
  placeHero(run, -SQUARE.r + .9, 0, 1, 0);
  const { hero } = run;
  const blow = { kind: 'sector', x: hero.x + 1.8, z: hero.z, fx: -1, fz: 0, r: 1.7, half: radians(50), total: 50 };
  assert.equal(crowdEscape(run, [blow]), true, 'open square: walking away clears the blow');
  // Bodies all round the inner side close every way off the square; the balustrade closes the rest.
  for (let i = 0; i <= 10; i++) {
    const a = radians(-130 + i * 26);
    addEnemy(run, 'husk', { x: hero.x + Math.cos(a) * .8, z: hero.z + Math.sin(a) * .8 }, 'move', []);
  }
  assert.equal(crowdEscape(run, [blow]), false);
  // Without the bodies, a second blow still to land where the hero would go closes that way too.
  run.enemies = [];
  run.marks = [{ kind: 'circle', x: hero.x, z: hero.z, r: 3, total: 54, due: run.tick + 54, done: false }];
  assert.equal(crowdEscape(run, [blow]), false);
  // An older blow that lands before the hero could even react is met where he stands: no second blow on top of it.
  run.marks = [{ kind: 'circle', x: hero.x, z: hero.z, r: 1, total: 54, due: run.tick + 10, done: false }];
  assert.equal(crowdEscape(run, [blow]), false);
});

test('the idle bot passes every wave: the bowls burn what it leaves', () => {
  const run = createRun({ level: 'vigil', step: 'horde', seed: 2 }), memory = newMemory(2);
  const seen = [];
  for (let t = 0; t < 160 * 60 && run.stepName === 'horde'; t++) {
    for (const e of step(run, BOTS.idle(run, memory))) if (e.type === 'flare') seen.push(e.index);
  }
  assert.equal(run.stepName, 'colossus');
  assert.deepEqual(seen, [1, 2, 3]);
  assert.equal(run.status, 'play');
});

test('a run at every step goes on the same after JSON, and its story is whole', () => {
  for (const name of LEVELS.vigil.steps) {
    const run = createRun({ level: 'vigil', step: name, seed: 9 });
    for (const field of ['powers', 'charge', 'pillars']) assert.ok(run.story[field] !== undefined, `${name} lacks ${field}`);
    assert.equal(Object.keys(run.story.powers).length, 4);
    assert.equal(run.story.pillars.length, 4);
    for (let t = 0; t < 90; t++) step(run, { x: Math.sin(t / 9), z: -1, strike: t % 20 < 2 });
    const copy = JSON.parse(JSON.stringify(run));
    for (let t = 0; t < 240; t++) {
      const input = { x: Math.cos(t / 7), z: -.5, strike: t % 16 < 2, dash: t % 70 === 3 };
      assert.deepEqual(step(copy, input), step(run, input));
    }
    assert.deepEqual(copy, run);
  }
});

// ---------------------------------------------------------------- six blows (decision 17 of the last-keeper design)

const BLOWS = { husk: ['claw', 'flurry', 'pounce'], soldier: ['cleave', 'thrust', 'spin'] };

function lone(type, gap, tuning = TUNING) {
  const run = createRun({ level: 'vigil', step: 'horde', seed: 3, tuning });
  run.enemies = [];
  run.story.waveEnd = 1e9;
  placeHero(run, 0, 2);
  const e = addEnemy(run, type, { x: 0, z: 2 - gap }, 'move', []);
  return { run, e };
}

test('every blow of both shades is struck in its own fight, and the inspector finds nothing', () => {
  for (const [type, names] of Object.entries(BLOWS)) for (const name of names) {
    const result = playFight(`${type}-${name}`, 'careful', 1);
    assert.ok(result.seen[`${type}:${name}`], `${type} never struck ${name}`);
    assert.deepEqual(result.faults, []);
  }
});

test('the blows are chosen by distance: from afar a husk leaps, near it claws', () => {
  const far = lone('husk', 4), near = lone('husk', 1.2), soldier = lone('soldier', 3.5);
  assert.deepEqual(crowdChoices(far.run, far.e), ['pounce']);
  assert.deepEqual(crowdChoices(near.run, near.e).sort(), ['claw', 'flurry']);
  assert.deepEqual(crowdChoices(soldier.run, soldier.e), ['thrust']);
  assert.deepEqual(crowdChoices(near.run, near.e, 2.3), [], 'between the bands it closes in');
});

test('a shade does not strike the same blow twice running while another fits', () => {
  const { run, e } = lone('husk', 1.2);
  for (let casts = 0; casts < 30; casts++) {
    Object.assign(e, { last: 'claw', casts });
    assert.equal(crowdPick(run, e).name, 'flurry');
  }
  // Only one fits: then it may repeat.
  const far = lone('husk', 4);
  far.e.last = 'pounce';
  assert.equal(crowdPick(far.run, far.e).name, 'pounce');
});

test('a flurry is one hit: its second swing lands only if the first missed', () => {
  const only = { ...TUNING, husk: { ...TUNING.husk, attacks: { flurry: TUNING.husk.attacks.flurry } } };
  const { run, e } = lone('husk', 1.2, only);
  let tell;
  for (let t = 0; t < 120 && !tell; t++) tell = step(run, idle).find(ev => ev.type === 'tell');
  const marks = run.marks.filter(m => m.enemyId === e.id).sort((a, b) => a.due - b.due);
  assert.equal(marks.length, 2);
  // Stand in the second swing's fan only.
  const way = marks[1], spot = { x: e.x + way.fx * 1.2 + way.fz * .45, z: e.z + way.fz * 1.2 - way.fx * .45 };
  const inFirst = (() => { const m = marks[0], dx = spot.x - m.x, dz = spot.z - m.z; return Math.acos((dx * m.fx + dz * m.fz) / Math.hypot(dx, dz)) <= m.half; })();
  placeHero(run, inFirst ? e.x + way.fx * 1.2 - way.fz * .45 : spot.x, inFirst ? e.z + way.fz * 1.2 + way.fx * .45 : spot.z);
  const hurts = [];
  for (let t = 0; t < 90; t++) {
    run.hero.x = run.hero.px; run.hero.z = run.hero.pz;
    for (const ev of step(run, idle)) if (ev.type === 'hurt') hurts.push(run.tick);
  }
  assert.deepEqual(hurts, [marks[1].due]);
});

test('a leap lands on a spot fixed at its start that no other shade lands on or stands in', () => {
  const { run, e } = lone('husk', 4);
  const blow = crowdBlow(run, e, 'pounce');
  assert.ok(blow?.to);
  const other = addEnemy(run, 'husk', { x: 6, z: 6 }, 'move', []);
  other.to = { ...blow.to };
  assert.equal(crowdBlow(run, e, 'pounce'), null, 'another shade lands there');
  other.to = null;
  Object.assign(other, { x: blow.to.x, z: blow.to.z });
  assert.equal(crowdBlow(run, e, 'pounce'), null, 'another shade stands there');
});

test('every swing of one shade keeps 24 ticks from the swings of another', () => {
  for (const seed of [1, 2, 3]) {
    const run = createRun({ level: 'vigil', step: 'horde', seed });
    startWave(run, 3);
    let last = null;
    for (let t = 0; t < 2000; t++) for (const ev of step(run, idle)) if (ev.type === 'strike') {
      if (last && last.id !== ev.id) assert.ok(run.tick - last.tick >= TUNING.enemy.gap, `seed ${seed}: ${run.tick - last.tick} ticks`);
      last = { id: ev.id, tick: run.tick };
    }
  }
});

test('harm goes by weight: a soldier\'s cleave throws farther and takes more of the Dawn than a husk\'s claw', () => {
  const measure = (type, name) => {
    const only = { ...TUNING, [type]: { ...TUNING[type], attacks: { [name]: TUNING[type].attacks[name] } } };
    const { run } = lone(type, 1.2, only);
    run.story.charge = 1;
    for (let t = 0; t < 200; t++) {
      const before = { x: run.hero.x, z: run.hero.z };
      const hurt = step(run, idle).find(ev => ev.type === 'hurt');
      if (hurt) return { moved: Math.hypot(run.hero.x - before.x, run.hero.z - before.z), lost: 1 - run.story.charge, harm: hurt.harm, still: run.hero.still - run.tick };
    }
    assert.fail(`${type} ${name} never hurt`);
  };
  const claw = measure('husk', 'claw'), cleave = measure('soldier', 'cleave');
  assert.equal(claw.harm, 'light');
  assert.equal(cleave.harm, 'heavy');
  assert.ok(cleave.moved > claw.moved + 1, `${cleave.moved} against ${claw.moved}`);
  assert.ok(Math.abs(claw.lost - 1 / 14) < 1e-9 && Math.abs(cleave.lost - 4 / 14) < 1e-9);
  assert.ok(cleave.still > claw.still);
  // The charge never goes below nothing, and the third wave fills it.
  const run = createRun({ level: 'vigil', step: 'horde', seed: 1 });
  run.story.charge = .02;
  startWave(run, 3);
  assert.equal(run.story.charge, 1);
});

test('a flurry whose first swing hits does not hit again with its second, even on a hero who is not immune', () => {
  const only = { ...TUNING, husk: { ...TUNING.husk, attacks: { flurry: TUNING.husk.attacks.flurry } } };
  const { run, e } = lone('husk', 1.2, only);
  let tell;
  for (let t = 0; t < 120 && !tell; t++) tell = step(run, idle).find(ev => ev.type === 'tell');
  const marks = run.marks.filter(m => m.enemyId === e.id).sort((a, b) => a.due - b.due);
  // Straight ahead the hero stands in both fans.
  const hurts = [];
  for (let t = 0; t < 90; t++) {
    run.hero.immune = 0;
    run.hero.x = run.hero.px; run.hero.z = run.hero.pz;
    for (const ev of step(run, idle)) if (ev.type === 'hurt') hurts.push(run.tick);
  }
  assert.deepEqual(hurts, [marks[0].due]);
});

test('harm takes the Dawn\'s charge down to nothing and no further, and a knock-down stops every press', () => {
  const only = { ...TUNING, soldier: { ...TUNING.soldier, attacks: { cleave: { ...TUNING.soldier.attacks.cleave, harm: 'crush' } } } };
  const { run } = lone('soldier', 1.2, only);
  run.story.charge = .1;
  let hurt;
  for (let t = 0; t < 200 && !hurt; t++) hurt = step(run, idle).find(ev => ev.type === 'hurt');
  assert.equal(hurt.harm, 'crush');
  assert.equal(run.story.charge, 0);
  const at = { x: run.hero.x, z: run.hero.z };
  for (const press of [{ jump: true }, { dash: true }, { strike: true }, { x: 1, z: 0 }]) {
    step(run, { ...idle, ...press });
    step(run, idle);
    assert.equal(run.hero.air, 0, 'no jump');
    assert.ok(!['dash', 'strike'].includes(run.hero.state), `no ${run.hero.state}`);
  }
  assert.ok(Math.hypot(run.hero.x - at.x, run.hero.z - at.z) < .05, 'he does not walk');
});

test('Tavi stands on stone for the whole night but the fall, from a full run', async () => {
  const { travel, newMemory } = await import('../src/lab/bots.js');
  const { ground: land } = await import('../src/levels/vigil/land.js');
  for (const seed of [7, 11]) {
    const run = createRun({ level: 'vigil', seed }), memory = newMemory(seed), bot = travel('walker');
    for (let i = 0; i < 60 * 300 && run.stepName !== 'fall'; i++) {
      step(run, bot(run, memory));
      const p = run.story.pupil;
      assert.ok(land.walk(p.x, p.z) <= 0, `Tavi in the air at ${p.x.toFixed(2)}, ${p.z.toFixed(2)}, ${run.stepName} tick ${run.tick}, seed ${seed}`);
    }
    assert.equal(run.stepName, 'fall');
  }
});

test('Tavi runs by himself: his speed is his true step, it changes within his limit, and the eye never comes near him', async () => {
  const { travel, newMemory } = await import('../src/lab/bots.js');
  const { createCamera } = await import('../src/camera.js');
  const { camera: vigilCamera } = await import('../src/view/stages/vigil/camera.js');
  const { ground: land } = await import('../src/levels/vigil/land.js');
  // The walker's own run, a long sprint along the bridge, and a stop-and-go run.
  const sprint = run => ({ x: 0, z: -1, run: true });
  const stopGo = run => run.stepTick % 120 < 50 ? { x: 0, z: -1, run: run.stepTick % 240 < 120 } : {};
  for (const [name, player] of [['walker', null], ['sprint', sprint], ['stop and go', stopGo]]) {
    const run = createRun({ level: 'vigil', step: 'bridge', seed: 7 }), memory = newMemory(7), bot = player ?? travel('walker');
    const rig = createCamera();
    rig.place(vigilCamera, land.height); rig.body(2.2); rig.resize(1280, 720); rig.reset(run.hero);
    let before = null, nearest = Infinity;
    for (let i = 0; i < 60 * 25 && run.stepName === 'bridge'; i++) {
      step(run, player ? player(run) : bot(run, memory));
      vigilCamera.frame(run);
      rig.update(run, run.hero.x, run.hero.y, run.hero.z, 1 / 60, true);
      const p = run.story.pupil, moved = Math.hypot(p.x - p.px, p.z - p.pz) * 60, speed = Math.hypot(p.vx ?? 0, p.vz ?? 0);
      assert.ok(Math.abs(moved - speed) < 1e-6, `${name}: speed ${speed.toFixed(2)} but moved ${moved.toFixed(2)} m/s at tick ${run.tick}`);
      if (before) assert.ok(Math.hypot(p.vx - before.vx, p.vz - before.vz) <= 16 / 60 + 1e-6, `${name}: a jump of speed at tick ${run.tick}`);
      before = { vx: p.vx ?? 0, vz: p.vz ?? 0 };
      if (i > 60) nearest = Math.min(nearest, Math.hypot(p.x - rig.camera.position.x, p.z - rig.camera.position.z));
    }
    assert.ok(nearest >= 3, `${name}: Tavi came ${nearest.toFixed(2)} m from the eye`);
  }
});

test('on the bridge Tavi stays in the middle half of the picture while the Keeper walks, and beside him when he stops', async () => {
  const THREE = await import('three');
  const { createCamera } = await import('../src/camera.js');
  const { camera: vigilCamera } = await import('../src/view/stages/vigil/camera.js');
  const { ground: land } = await import('../src/levels/vigil/land.js');
  for (const [w, h] of [[1280, 720], [390, 844]]) {
    const run = createRun({ level: 'vigil', step: 'bridge', seed: 7 }), rig = createCamera();
    rig.place(vigilCamera, land.height); rig.body(2.2); rig.resize(w, h); rig.reset(run.hero);
    let inside = 0, counted = 0;
    // Walking, then a stop, before the first shades come (they rise at 5.5 s).
    for (let i = 0; i < 200; i++) {
      step(run, { x: 0, z: -1 });
      vigilCamera.frame(run); rig.update(run, run.hero.x, run.hero.y, run.hero.z, 1 / 60, true);
      rig.camera.updateMatrixWorld();
      if (i < 120) continue;                                 // he has come up beside and ahead of him
      const p = run.story.pupil, q = new THREE.Vector3(p.x, p.y + .8, p.z).project(rig.camera);
      counted++;
      if (Math.abs(q.x) < .5 && Math.abs(q.y) < 1 && q.z < 1) inside++;
    }
    assert.ok(inside / counted > .9, `${w}x${h}: Tavi in the middle half ${(100 * inside / counted).toFixed(0)}% of the walk`);
    for (let i = 0; i < 100; i++) step(run, {});
    assert.ok(run.tick < run.tuning.vigil.first.at);
    const p = run.story.pupil;
    assert.ok(Math.hypot(p.x - run.hero.x, p.z - run.hero.z) < 2.2, `${w}x${h}: beside him at the stop`);
  }
});

test('a thrown spear is turned by the soldier\'s armour as a thrust is', () => {
  const run = createRun({ level: 'vigil', step: 'horde', seed: 1 });
  run.enemies = [];
  run.story.waveEnd = 1e9;
  run.hero.weapon = 'spear';
  placeHero(run, 0, 4);
  const e = addEnemy(run, 'soldier', { x: 0, z: -5 }, 'move', []);
  e.avoidUntil = Infinity;
  const hits = [];
  for (let t = 0; t < 120 && !hits.length; t++) hits.push(...step(run, { ...idle, strike: t === 0, hold: t < 20 }).filter(ev => ev.type === 'hit' && ev.id === e.id));
  assert.equal(hits.length, 1, 'the spear reached him');
  assert.equal(hits[0].armor, true);
  assert.equal(hits[0].reaction, 'pierce');
});
