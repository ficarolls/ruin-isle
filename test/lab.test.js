import assert from 'node:assert/strict';
import test from 'node:test';
import { addEnemy } from '../src/enemies.js';
import { BOTS, newMemory } from '../src/lab/bots.js';
import { createLab } from '../src/lab/control.js';
import { REACTION } from '../src/lab/dodge.js';
import { FIGHTS } from '../src/lab/fights.js';
import { createInspector } from '../src/lab/inspect.js';
import { createRecorder, replay } from '../src/lab/record.js';
import { offer } from '../src/script.js';
import { choose, createRun, dropPresses, step } from '../src/sim.js';
import { box, makeGround } from '../src/geometry.js';
import { LEVELS } from '../src/levels/index.js';
import { grounds } from '../src/levels/ground.js';
import { keepIsle } from '../src/story.js';
import { describe, keeperOf } from '../src/lab/look.js';
import { TUNING } from '../src/tuning.js';

const json = value => JSON.parse(JSON.stringify(value));

test('ending the Hearth welcome leaves free exploration without a new direction', () => {
  const run = createRun({ level: 'isle', seed: 7 });
  run.lit = ['meadow'];
  LEVELS.isle.goTo(run, 'hearth', []);
  run.story.ended = true;
  assert.equal(describe(run).split('\n').find(line => line.startsWith('Next:')), 'Next: no active goal.');
});

test('the inspector catches seven planted faults', () => {
  const cases = {
    warning(run, events) {
      events.push({ type: 'strike', id: run.enemies[0].id, cast: 12345 });
      return true;
    },
    mark(run, events) {
      if (!run.marks.length || events.some(e => e.type === 'tell')) return false;
      run.marks[0].x += .1;
      return true;
    },
    turns(run) {
      if (run.enemies.filter(e => e.impact !== null).length !== 2) return false;
      const e = run.enemies.find(e => e.impact === null);
      e.impact = run.tick + 60;
      return true;
    },
    busy(run) {
      run.enemies[0].x = -6;
      return run.tick >= 362;
    },
    place(run) {
      Object.assign(run.hero, { x: 8, z: 20 });
      return true;
    },
    states(run) {
      run.enemies[0].state = 'dizzy';
      return true;
    },
    // A blow the Ward Stone took is checked like a hurt: one with no warning behind it is a fault.
    ward(run, events) {
      events.push({ type: 'ward', x: run.hero.x, z: run.hero.z, by: 'blob', cast: 12345 });
      return true;
    }
  };
  const expected = { ward: 'warning' };
  for (const [rule, plant] of Object.entries(cases)) {
    const clean = FIGHTS['blob-hop'].setup({ seed: 1 });
    if (rule === 'turns') {
      addEnemy(clean, 'blob', { x: 1.4, z: clean.hero.z }, 'move', []);
      addEnemy(clean, 'blob', { x: 0, z: clean.hero.z + 9 }, 'move', []);
    }
    if (rule === 'busy') {
      clean.enemies = [];
      addEnemy(clean, 'shade', { x: -6, z: clean.hero.z }, 'move', []);
    }
    const broken = json(clean);
    const good = createInspector(clean), bad = createInspector(broken);
    let planted = false;
    for (let i = 0; i < 400 && !planted; i++) {
      good.look(step(clean));
      const events = step(broken);
      planted = plant(broken, events);
      bad.look(events);
    }
    assert.ok(planted, `never planted ${rule}`);
    assert.deepEqual(good.faults, [], `clean ${rule} fixture`);
    assert.deepEqual(bad.faults.map(fault => fault.rule), [expected[rule] ?? rule], JSON.stringify(bad.faults));
  }
});

test('the escape rule sees height and dash immunity', () => {
  for (const ready of [false, true]) {
    const run = json(FIGHTS.shadow.setup({ seed: 1 }));
    const inspector = createInspector(run), enemy = run.enemies[0];
    assert.ok(run.hero.y > run.tuning.jump.low);
    run.hero.dashCooldown = ready ? 0 : REACTION + 1;
    run.tuning.shadow.sweep.tell = REACTION;
    // The mark covers every route on the first reaction tick, before a jump clears it.
    Object.assign(enemy, { state: 'tell', move: 'sweep' });
    run.tick++;
    const mark = { id: run.nextId++, cast: enemy.id, enemyId: enemy.id, kind: 'circle',
      x: run.hero.x, z: run.hero.z, r: 8, low: true, total: REACTION, due: run.tick + REACTION };
    run.marks.push(mark);
    inspector.look([{ type: 'tell', id: enemy.id, enemyType: 'shadow', move: 'sweep', cast: mark.cast }]);
    assert.deepEqual(inspector.faults.map(fault => fault.rule), ready ? [] : ['escape']);
  }
});

test('a recording replays tick for tick', t => {
  globalThis.window = {};
  t.after(() => { delete globalThis.window; });
  for (const level of ['meadow', 'vigil']) {
    const run = createRun({ level, seed: 3 });
    // The vigil has no chest, so start its recording with a real offer already open.
    if (level === 'vigil') offer(run, [], 'small');
    const full = createRecorder(run), rolling = createRecorder(run, { rolling: true });
    const game = { run }, lab = createLab(game);
    const events = [], memory = newMemory(run.seed);
    let calls = 0, seconds = 0, froze = false;
    while (calls < 18000) {
      const order = BOTS.walker(run, memory);
      lab.stepping(run);
      if (run.status === 'choosing') {
        const picked = choose(run, order.choose);
        events.push(...picked);
        full.choose(run, order.choose, picked);
        rolling.choose(run, order.choose, picked);
        lab.chose(run, order.choose, picked);
      } else {
        const before = run.tick, pace = run.pace;
        const after = step(run, order);
        if (run.tick > before) seconds += 1 / (60 * pace);
        froze ||= run.tick === before && run.status === 'play';
        events.push(...after);
        full.order(run, order, after);
        rolling.order(run, order, after);
        lab.stepped(run, order, after);
        calls++;
      }
    }
    assert.equal(run.status, 'won');
    assert.ok(froze && events.some(e => e.type === 'card'));
    const saved = json(full.take()), tail = json(rolling.take());
    assert.deepEqual(json(window.__lab.recording()), tail);
    assert.equal(saved.engine, 'node');
    assert.ok(Math.abs(saved.seconds - seconds) < 1e-8);
    assert.equal(saved.calls, calls);
    // The rolling one keeps 60 to 90 s: all of a short run, the last part of a long one (the vigil takes several minutes).
    const trimmed = tail.calls < calls && tail.seconds >= 60 && tail.seconds <= 90 + 1e-8;
    if (seconds < 60) assert.equal(tail.calls, calls);
    else if (seconds > 90) assert.ok(trimmed, `${tail.seconds}`);
    else assert.ok(tail.calls === calls || trimmed, `${tail.seconds}`);
    const played = replay(saved, { inspect: true });
    assert.ok(played.same);
    assert.deepEqual(played.faults, []);
    assert.deepEqual(played.run, run);
    assert.deepEqual(played.events, events);
    const recent = replay(tail, { inspect: true });
    assert.ok(recent.same);
    assert.deepEqual(recent.faults, []);
    assert.deepEqual(recent.run, run);
    assert.deepEqual(recent.events, events.slice(events.length - recent.events.length));
    saved.orders = saved.orders.replace(/(^| )(\d+\*)?[^# ,]+,/, '$1$2-0.625,');
    const changed = replay(saved);
    assert.equal(changed.same, false);
    assert.deepEqual(changed.firstDifference, [0, 60]);
    assert.throws(() => replay({ ...saved, v: 1 }), /version/);
    assert.throws(() => replay({ ...saved, orders: 'no movement' }), /Malformed/);
    game.run = createRun({ level, seed: 4 });
    lab.stepping(game.run);
    lab.stepped(game.run, {}, step(game.run));
    lab.stepping(game.run);
    lab.stepped(game.run, {}, step(game.run));
    const restarted = window.__lab.recording();
    assert.equal(restarted.seed, 4);
    assert.equal(restarted.calls, 2);
    assert.equal(replay(restarted).same, true);
    for (const order of [{ strike: true }, {}, { strike: true }]) {
      lab.stepping(game.run);
      lab.stepped(game.run, order, step(game.run, order));
    }
    assert.equal(game.run.buffer.strike, true);
    dropPresses(game.run);
    lab.stepping(game.run);
    lab.stepped(game.run, {}, step(game.run));
    assert.equal(replay(window.__lab.recording()).same, true);
  }

  const chest = createRun({ level: 'meadow', seed: 7 }), memory = newMemory(7);
  const lab = createLab({ run: chest });
  function chestStep(order) {
    lab.stepping(chest);
    lab.stepped(chest, order, step(chest, order));
  }
  let jumped = false, struck = false, pending = false;
  for (let i = 0; i < 3000 && chest.status === 'play'; i++) {
    const order = BOTS.walker(chest, memory);
    if (!jumped && chest.stepName === 'puzzle' && chest.gates.front === 'open' && chest.hero.z < -1) {
      order.jump = jumped = true;
    } else if (jumped && !struck && chest.hero.air) order.strike = struck = true;
    pending = chest.buffer.strike;
    chestStep(order);
  }
  assert.ok(pending && chest.story.chests.small === 'open' && chest.status === 'choosing');
  assert.equal(chest.buffer.strike, false);
  lab.stepping(chest);
  lab.chose(chest, 0, choose(chest, 0));
  chestStep({ strike: true });
  assert.ok(chest.buffer.strike);
  dropPresses(chest);
  chestStep({});
  const saved = window.__lab.recording();
  assert.equal(saved.orders.split(' ').filter(token => token === '!').length, 1);
  assert.equal(replay(saved, { inspect: true }).same, true);

  const court = createRun({ level: 'meadow', step: 'court', seed: 7 });
  while (!court.marks.length && court.tick < 300) step(court);
  assert.ok(court.marks.length);
  const full = createRecorder(court), rolling = createRecorder(court, { rolling: true });
  for (let i = 0; i < 6500; i++) {
    const events = step(court);
    full.order(court, {}, events);
    rolling.order(court, {}, events);
  }
  assert.ok(court.stats.deaths);
  const tail = rolling.take();
  assert.ok(tail.calls < full.take().calls && tail.seconds >= 60 && tail.seconds < 90);
  for (const saved of [full.take(), tail]) {
    const restored = replay(saved, { inspect: true });
    assert.ok(restored.same);
    assert.deepEqual(restored.faults, []);
  }
});

test('the lab stays out of the player\'s bundle', async () => {
  const { build } = await import('esbuild');
  for (const lab of [false, true]) {
    const { metafile, outputFiles } = await build({ entryPoints: ['src/main.js'], bundle: true, minify: true, format: 'esm', write: false,
      metafile: true, define: { LAB: String(lab) }, logLevel: 'silent' });
    assert.deepEqual(Object.keys(metafile.inputs).filter(file => file.includes('src/lab/')), []);
    const code = outputFiles[0].text;
    assert.ok(code.includes('./speed.js'));
    // Only a build made for the lab knows the controls' file at all.
    assert.equal(code.includes('./control.js'), lab);
  }
});

test('the order language of play.py parses and times right', async () => {
  const { plan } = await import('../src/lab/orders.js');
  assert.deepEqual(plan('forward 1.2, jump, left+strike 0.3, wait 0.5, turn right 45, forward+right'), [
    { ticks: 72, hold: ['forward'], tap: [], turn: 0 },
    { ticks: 6, hold: [], tap: ['jump'], turn: 0 },
    { ticks: 18, hold: ['left'], tap: ['strike'], turn: 0 },
    { ticks: 30, hold: [], tap: [], turn: 0 },
    { ticks: Math.round(Math.PI / 4 / 2.3 * 60), hold: [], tap: [], turn: Math.PI / 4 },
    { ticks: 18, hold: ['forward', 'right'], tap: [], turn: 0 }
  ]);
  // run holds the fast run; it is not a direction.
  assert.deepEqual(plan('forward+run 1'), [{ ticks: 60, hold: ['forward', 'run'], tap: [], turn: 0 }]);
  assert.deepEqual(plan('forward+left+run 1'), [{ ticks: 60, hold: ['forward', 'left', 'run'], tap: [], turn: 0 }]);
  assert.deepEqual(plan('run'), [{ ticks: 18, hold: ['run'], tap: [], turn: 0 }]);
  // power is a tap like strike: alone it lasts .1 s, joined to a direction it takes the segment's time.
  assert.deepEqual(plan('power, left+power 0.5, forward+strike+power'), [
    { ticks: 6, hold: [], tap: ['power'], turn: 0 },
    { ticks: 30, hold: ['left'], tap: ['power'], turn: 0 },
    { ticks: 18, hold: ['forward'], tap: ['strike', 'power'], turn: 0 }
  ]);
  for (const bad of ['fly 1', 'forward -1', 'forward 1 2', 'turn up 30', 'wait+jump', 'forward+back+left', 'wait 61', Array(101).fill('jump').join(',')]) {
    assert.throws(() => plan(bad), Error, bad.slice(0, 20));
  }
  assert.throws(() => plan('fly'), /Known orders: forward/);
});

test('a version 4 recording round-trips running, release, roll and air dash; v3 is rejected', () => {
  const run = createRun({ step: 'puzzle' }), recorder = createRecorder(run);
  for (let i = 0; i < 115; i++) {
    const order = { x: -1, run: i < 12, dash: i === 17 || i === 95, jump: i === 89 };
    recorder.order(run, order, step(run, order));
  }
  const saved = recorder.take(), played = replay(saved);
  assert.equal(saved.v, 4);
  assert.ok(played.same);
  assert.deepEqual(played.run, run);
  assert.equal(played.events.filter(e => e.type === 'dash').length, 2);
  assert.throws(() => replay({ ...saved, v: 3 }), /Unsupported recording version/);
});

test('inspector sees protection at tick 21 and a vulnerable roll tail at tick 22', () => {
  for (const age of [21, 22]) {
    const run = json(FIGHTS.warden.setup({ seed: 1 }));
    const inspector = createInspector(run), enemy = run.enemies[0];
    Object.assign(enemy, { state: 'tell', move: 'stones' });
    run.tick++;
    const times = [REACTION, REACTION + age - 1, REACTION + age - 1];
    run.tuning.warden.stones.times = times;
    for (const total of times) run.marks.push({ id: run.nextId++, cast: enemy.id, enemyId: enemy.id, kind: 'circle',
      x: run.hero.x, z: run.hero.z, r: 20, total, due: run.tick + total });
    inspector.look([{ type: 'tell', id: enemy.id, enemyType: 'warden', move: 'stones', cast: enemy.id }]);
    assert.equal(inspector.faults.some(fault => fault.rule === 'escape'), age === 22);
  }
});

test('input separates one-shot roll presses, pad latch and touch ring hysteresis', async t => {
  const original = Object.getOwnPropertyDescriptors(globalThis);
  const target = () => {
    const el = new EventTarget();
    Object.assign(el, { style: {}, dataset: {}, setPointerCapture() {} });
    return el;
  };
  const surface = target(), stick = target(), win = target();
  stick.firstElementChild = target();
  const pad = { index: 0, connected: true, axes: [0, 0, 0, 0], buttons: Array.from({ length: 16 }, () => ({ pressed: false })) };
  let pads = [pad];
  for (const [key, value] of Object.entries({ window: win, document: { hidden: false, hasFocus: () => true },
    navigator: { getGamepads: () => pads }, innerWidth: 400, matchMedia: () => ({ matches: false }) })) {
    Object.defineProperty(globalThis, key, { configurable: true, value });
    t.after(() => original[key] ? Object.defineProperty(globalThis, key, original[key]) : delete globalThis[key]);
  }
  const { createInput } = await import('../src/input.js');
  const powerButton = target();
  const input = createInput({ surface, stick, strikeButton: target(), dashButton: target(), jumpButton: target(), powerButton });
  const fire = (el, type, details) => el.dispatchEvent(Object.assign(new Event(type, { cancelable: true }), details));
  const key = (code, type = 'keydown') => fire(win, type, { code });
  input.arm(true);
  key('ShiftLeft'); assert.equal(input.run(), true); assert.equal(input.presses().dash, false);
  input.arm(false); input.clear(true); assert.equal(input.run(), false);
  input.arm(true); assert.equal(input.run(), true);
  key('KeyK'); assert.equal(input.presses().dash, true);
  key('KeyK', 'keyup'); key('KeyK');
  assert.equal(input.presses().dash, false); assert.equal(input.presses().dash, true);
  const run = createRun({ step: 'puzzle' });
  key('KeyK', 'keyup'); step(run, input.presses());
  key('KeyK'); assert.ok(step(run, input.presses()).some(e => e.type === 'dash'));
  input.arm(false); input.clear(); input.arm(true);
  key('KeyK'); step(run, input.presses());
  assert.equal(run.buttons.dash, false);
  assert.equal(input.pending, true);
  step(run, input.presses());
  assert.equal(run.buttons.dash, true);
  assert.equal(run.buffer.dash, true);
  key('KeyK', 'keyup'); key('KeyK'); key('KeyJ'); key('Space');
  input.spend(); assert.equal(input.pending, false);
  key('KeyK', 'keyup'); key('KeyK');
  assert.deepEqual(input.presses(), { strike: false, dash: false, jump: false, power: false });
  assert.equal(input.presses().dash, true);
  input.presses(); // The input layer last sent a release, but a bot then held dash.
  const botRun = createRun({ step: 'puzzle' });
  step(botRun, { dash: true });
  key('KeyK', 'keyup'); key('KeyK');
  step(botRun, input.presses(botRun.buttons.dash));
  assert.equal(botRun.buttons.dash, false);
  assert.equal(input.pending, true);
  step(botRun, input.presses(botRun.buttons.dash));
  assert.equal(botRun.buttons.dash, true);
  assert.equal(botRun.buffer.dash, true);
  assert.equal(input.pending, false);
  const reset = createRun({ step: 'puzzle' });
  key('KeyK', 'keyup'); key('KeyK');
  assert.ok(step(reset, input.presses(reset.buttons.dash)).some(e => e.type === 'dash'));
  const mouse = (type, button, buttons, x = 0) => fire(surface, type, { button, buttons, clientX: x, clientY: 0, pointerType: 'mouse' });
  mouse('mousedown', 2, 2); mouse('mousedown', 0, 3); mouse('pointermove', -1, 2); mouse('mouseup', 0, 2);
  assert.deepEqual(input.presses(), { strike: true, dash: false, jump: false, power: false });
  assert.equal(input.presses().dash, true);
  mouse('mousedown', 0, 1); mouse('pointermove', -1, 1, 10); mouse('mouseup', 0, 0, 10);
  assert.equal(input.presses().strike, false); assert.ok(input.turn().x > 0);
  mouse('mousedown', 0, 1);
  fire(win, 'mouseup', { button: 0 });
  mouse('pointermove', -1, 1, 10);
  mouse('mouseup', 0, 0, 10);
  assert.equal(input.presses().strike, false); assert.equal(input.turn().x, 0);
  mouse('mousedown', 0, 1); mouse('mouseup', 0, 0);
  assert.equal(input.presses().strike, true);
  fire(win, 'mouseup', { button: 0 });
  assert.equal(input.presses().strike, false);
  key('ShiftLeft', 'keyup');
  const l3 = on => { pad.buttons[10].pressed = on; input.poll(0); };
  l3(true); assert.equal(input.run(), true);
  l3(false); assert.equal(input.run(), true);
  pad.axes[0] = 1; input.poll(0); assert.equal(input.run(), true);
  pad.axes[0] = 0; input.poll(0); assert.equal(input.run(), false);
  l3(true); l3(false); input.arm(false); input.arm(true); assert.equal(input.run(), false);
  l3(true); l3(false); input.clear(); assert.equal(input.run(), false);
  l3(true); l3(false); key('KeyW'); assert.equal(input.run(), false);
  l3(true); l3(false); pads = [{ ...pad, index: 1 }]; input.poll(0); assert.equal(input.run(), false);
  pads = []; input.poll(0); assert.equal(input.run(), false);
  fire(win, 'pointerdown', { pointerType: 'touch' });
  const finger = (type, x) => fire(surface, type, { pointerType: 'touch', pointerId: 1, clientX: x, clientY: 100 });
  finger('pointerdown', 70);
  finger('pointermove', 140); assert.equal(input.run(), true); assert.ok(Object.hasOwn(stick.dataset, 'run'));
  finger('pointermove', 150); assert.equal(input.run(), true);
  finger('pointermove', 130); assert.equal(input.run(), true);
  finger('pointermove', 120); assert.equal(input.run(), false); assert.ok(!Object.hasOwn(stick.dataset, 'run'));
  finger('pointermove', 140); assert.equal(input.run(), true);
  key('KeyW', 'keyup'); key('KeyW');
  assert.ok(stick.hidden && !Object.hasOwn(stick.dataset, 'run'));
  fire(win, 'pointerdown', { pointerType: 'touch' });
  finger('pointermove', 150); assert.equal(input.run(), false);
  finger('pointerup', 120); assert.equal(input.run(), false);
  // power: F, RB (standard button 5) and the Dawn thumb each give one fresh press; a pause (arm off) and clear drop it.
  key('KeyF'); assert.equal(input.pending, true);
  assert.equal(input.presses().power, true); assert.equal(input.presses().power, false);
  key('KeyF', 'keyup'); key('KeyF'); input.arm(false); input.arm(true); assert.equal(input.presses().power, false);
  key('KeyF', 'keyup'); key('KeyF'); input.clear(); assert.equal(input.presses().power, false);
  pads = [pad]; pad.buttons[5].pressed = true; input.poll(0);
  assert.equal(input.device, 'pad'); assert.equal(input.presses().power, true);
  input.poll(0); assert.equal(input.presses().power, false, 'a held RB is one press');
  pad.buttons[5].pressed = false; input.poll(0);
  fire(powerButton, 'pointerdown', { button: 0 }); assert.equal(input.presses().power, true);
  assert.ok(Object.hasOwn(powerButton.dataset, 'down'));
});

// A small test yard, not a place of the game: the Keeper's rules on flat ground, as test/arsenal.test.js has its arena.
const yardWalk = (x, z) => box(x, z, -20, 20, -20, 20), yardGround = makeGround({ walk: yardWalk, colliders: [] });
LEVELS.arena = {
  name: 'arena', steps: ['arena'], rules: { jump: true, hearts: true, fire: true, push: .5, arsenal: true }, ...yardGround, walk: yardWalk,
  start: () => ({ x: 0, z: 0, fx: 0, fz: 1 }), height: () => 0, hole: () => false,
  setup(run) { run.story = { wave: 0 }; }, update() {}, kept: () => ({})
};
grounds.arena = yardGround;
const yardTuning = { ...TUNING, enemy: { ...TUNING.enemy, notice: 0 } };
const yard = (charge = 0) => {
  const run = createRun({ level: 'arena', seed: 9, tuning: yardTuning });
  run.story.charge = charge;
  return run;
};

test('the power press of the Keeper is recorded and replays, early presses too', () => {
  const run = yard(1 - .5 / TUNING.keeper.dawn.hits);
  const foe = addEnemy(run, 'raider', { x: 0, z: 1.8 }, 'sleep', []);
  foe.hp = foe.maxHp = 500;
  const recorder = createRecorder(run), events = [];
  // An early press (forgotten), a strike that fills the Dawn, then the Dawn itself, a walk and a held press.
  const orders = i => ({ power: i === 2 || i === 60 || i >= 150 && i < 160, strike: i === 10, z: i > 120 && i < 140 ? -1 : 0, run: i > 130 && i < 140 });
  for (let i = 0; i < 220; i++) {
    const order = orders(i), result = step(run, order);
    events.push(...result);
    recorder.order(run, order, result);
  }
  assert.deepEqual(events.filter(e => e.type === 'windup').map(e => e.move), ['slash', 'dawn'], 'the early press did nothing, the late one let the Dawn go');
  assert.ok(events.some(e => e.type === 'dawnReady'));
  const saved = json(recorder.take()), played = replay(saved);
  assert.match(saved.orders, /,p\b/);
  assert.equal(played.same, true);
  assert.deepEqual(played.run, run);
  assert.deepEqual(played.events.filter(e => e.type === 'windup').map(e => e.move), ['slash', 'dawn']);
  // A recording without p is read as before: no press of power at all.
  const old = createRecorder(yard(1));
  const quiet = yard(1), order = { x: 0, z: -1 };
  old.order(quiet, order, step(quiet, order));
  assert.doesNotMatch(old.take().orders, /p/);
});

test('bots that strike let the Dawn go when it is full and foes are near; idle never does', () => {
  for (const name of ['walker', 'careful', 'skilled', 'masher', 'chaser', 'circler', 'dasher', 'clumsy', 'idle']) {
    const run = yard(1), memory = newMemory(run.seed), bot = name === 'walker' ? BOTS.walker : BOTS[name];
    addEnemy(run, 'raider', { x: 0, z: 3.5 }, 'move', []);
    let dawn = false;
    for (let i = 0; i < 90 && !dawn; i++) dawn = step(run, bot(run, memory)).some(e => e.type === 'windup' && e.move === 'dawn');
    assert.equal(dawn, name !== 'idle', name);
  }
  // Not full, or nobody near: the bot keeps the press.
  const empty = yard(.5), memory = newMemory(1);
  addEnemy(empty, 'raider', { x: 0, z: 3.5 }, 'move', []);
  assert.equal(BOTS.walker(empty, memory).power, undefined);
  const alone = yard(1);
  assert.equal(BOTS.walker(alone, newMemory(1)).power, undefined);
});

test('look tells the Keeper\'s blow, weapon, Dawn charge and the powers left', () => {
  const run = yard(.5);
  assert.match(describe(run), /Keeper: sword in hand\. Dawn 50%\. Powers left: hammer, spear, dawn, fire\./);
  run.story.charge = 1;
  assert.match(describe(run), /Dawn 100%\. Dawn ready: press power/);
  step(run, { power: true });
  step(run, {});
  // The wind-up has not spent the Dawn yet: the light spends it.
  assert.match(describe(run), /Keeper: dawn \(windup\), dawn in hand\. Dawn 100%/);
  run.story.powers.dawn = false;
  run.story.powers.hammer = false;
  assert.match(describe(run), /Dawn taken\. Powers left: spear, fire; taken: hammer, dawn\./);
  assert.doesNotMatch(describe(createRun({ step: 'puzzle' })), /Keeper/);
});

test('look reads Tavi’s fires from v2, including charge and each gift returned', () => {
  const h = FIGHTS['summit-halden'].setup({ seed: 7 });
  const checkpoint = json(keepIsle(h));
  const r = createRun({ checkpoint });
  assert.equal(keeperOf(r), null);
  assert.doesNotMatch(describe(r), /Keeper:|Dawn taken/);
  assert.match(describe(r), /Tavi: Dawn 100%. Powers: spear, flame, hammer, dawn\./);
  r.charge = .45;
  assert.match(describe(r), /Tavi: Dawn 45%/);
  checkpoint.parts.summit.step = 'let';
  for (const [n, powers] of ['spear, flame, hammer, dawn', 'spear, flame, dawn', 'spear, flame', 'spear', 'none'].entries()) {
    checkpoint.parts.summit.story.n = n;
    const text = describe(createRun({ checkpoint: json(checkpoint) }));
    assert.ok(text.includes(`Tavi: Dawn ${n < 2 ? '0%' : 'unavailable'}. Powers: ${powers}.`), text);
  }
});

test('look ignores only the hidden boss during warm-up', t => {
  const before = globalThis.window;
  globalThis.window = {};
  t.after(() => { if (before) globalThis.window = before; else delete globalThis.window; });
  const game = { run: FIGHTS['summit-halden'].setup({ seed: 7 }), state: 'playing', rig: { yaw: 0 } };
  createLab(game);
  const boss = { hidden: true, textContent: 'Halden', querySelector: () => ({ style: { transform: 'scaleX(0.5)' } }),
    getClientRects: () => [{}], closest: () => null, classList: { contains: () => false } };
  const { document, getComputedStyle } = globalThis;
  try {
    globalThis.document = { querySelectorAll: () => [], getElementById: id => id === 'boss' ? boss : null };
    globalThis.getComputedStyle = () => ({ visibility: 'visible', opacity: '.004' });
    assert.doesNotMatch(window.__lab.look(), /Halden bar/);
    boss.hidden = false;
    assert.match(window.__lab.look(), /Halden bar 50%/);
  } finally {
    if (document) globalThis.document = document;
    else delete globalThis.document;
    if (getComputedStyle) globalThis.getComputedStyle = getComputedStyle;
    else delete globalThis.getComputedStyle;
  }
});
