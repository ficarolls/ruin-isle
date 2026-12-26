import assert from 'node:assert/strict';
import test from 'node:test';
import { box, makeGround } from '../src/geometry.js';
import { addEnemy } from '../src/enemies.js';
import { LEVELS } from '../src/levels/index.js';
import { grounds } from '../src/levels/ground.js';
import { KINDS, POWERS, SETS, finisher, record } from '../src/arsenal.js';
import { HEROES, movesFor } from '../src/app/moves.js';
import { createFlow, next } from '../src/app/flow.js';
import { createRun, step } from '../src/sim.js';
import { TUNING } from '../src/tuning.js';

// A small test yard, not a place of the game: open stone, nothing in the way.
const ground = makeGround({ walk: (x, z) => box(x, z, -40, 40, -40, 60), colliders: [] });
LEVELS.movesYard = {
  name: 'movesYard', steps: ['yard'], rules: { jump: true, hearts: false, fire: true, push: .5, arsenal: true }, ...ground,
  start: () => ({ x: 0, z: 0, fx: 0, fz: 1 }), height: () => 0, hole: () => false,
  setup(run) { run.story = { wave: 0 }; }, update() {}, kept: () => ({})
};
ground.hole = () => false;
grounds.movesYard = ground;
const tuning = { ...TUNING, enemy: { ...TUNING.enemy, notice: 0 } };
const keeper = TUNING.keeper;
const STRIKES = new Set(['tap', 'hold', 'long']);

/**
 * Plays a row's press order through the rules, as a player would press it: each strike press waits for the blow before
 * it to reach its recovery. Gives the blows that wound up, in order, and every event.
 */
function play(row) {
  const run = createRun({ level: 'movesYard', tuning, seed: 7 });
  run.hero.weapon = row.weapon ?? 'sword';
  // A foe close in front for `near`; far ahead otherwise, so a held press throws at it.
  addEnemy(run, 'raider', { x: 0, z: row.press.includes('near') ? 2.2 : 14 }, 'sleep', []).hp = 1e6;
  if (row.press.includes('power')) run.story.charge = 1;
  const events = [], blows = [];
  let input = {};
  const tick = (extra = {}) => {
    const got = step(run, { ...input, ...extra });
    for (const e of got) if (e.type === 'windup' && e.move) blows.push(e.move);
    events.push(...got);
  };
  const waitBlow = () => {
    for (let t = 0; t < 200; t++) {
      const { hero } = run;
      const m = hero.state === 'strike' && hero.move;
      // A tap counts in a blow's recovery once its cancel share has passed (src/sim.js), or when he stands again.
      if (hero.state === 'move' || m && !hero.pending && !hero.press &&
        hero.stateTick >= m.times[0] + m.times[1] + Math.ceil(m.times[2] * keeper.cancel)) break;
      tick();
    }
  };
  for (const sign of row.press) {
    if (sign === 'near') continue;
    if (sign === 'run') {
      input = { z: 1, run: true };
      for (let t = 0; t < 120 && run.hero.haste < 1; t++) tick();
      assert.equal(run.hero.haste, 1, `${row.id}: never reached full haste`);
      continue;
    }
    if (sign === 'roll') {
      tick({ dash: true });
      for (let t = 0; t < 60 && run.hero.state === 'dash'; t++) tick();
      continue;
    }
    if (sign === 'power') { tick({ power: true }); waitBlow(); continue; }
    if (sign === 'jump') { tick({ jump: true }); for (let t = 0; t < 8; t++) tick(); continue; }
    const held = sign === 'tap' ? 1 : sign === 'hold' ? keeper.hold + 1 : keeper.throw.volley + 2;
    for (let t = 0; t < held; t++) tick({ strike: t === 0, hold: true });
    tick();
    waitBlow();
  }
  input = {};
  for (let t = 0; t < 120; t++) tick();
  return { run, blows, events };
}

test('every hero of the table has at most seven rows a weapon, each with a name of two words and signs it can draw', () => {
  const signs = new Set([...STRIKES, 'near', 'roll', 'jump', 'run', 'power']);
  for (const hero of HEROES) {
    const rows = movesFor(hero);
    assert.ok(rows.length > 0, hero);
    for (const weapon of new Set(rows.map(r => r.weapon))) assert.ok(rows.filter(r => r.weapon === weapon).length <= 7, `${hero} ${weapon}`);
    // Every pose of the picture is one row's, once.
    const poses = rows.map(r => r.cell).filter(c => c !== null);
    assert.deepEqual([...poses].sort((a, b) => a - b), [...poses.keys()], `${hero}: poses`);
    assert.equal(new Set(rows.map(r => r.id)).size, rows.length, `${hero}: two rows share an id`);
    for (const row of rows) {
      assert.equal(row.name.split(' ').length, 2, `${row.id}: "${row.name}"`);
      assert.ok(row.press.length && row.press.every(s => signs.has(s)), `${row.id}: ${row.press}`);
      assert.ok(row.power === null || POWERS.includes(row.power), `${row.id}: power ${row.power}`);
    }
  }
  assert.deepEqual(movesFor('nobody'), []);
});

test('every row of the Keeper names a blow of the arsenal, and needs the power that blow needs', () => {
  const run = createRun({ level: 'movesYard', tuning });
  for (const row of movesFor('keeper')) {
    assert.ok(Object.hasOwn(KINDS, row.blow), `${row.id}: no blow ${row.blow}`);
    for (const name of row.air ?? []) assert.ok(Object.hasOwn(KINDS, name), `${row.id}: no blow ${name}`);
    assert.equal(record(run, row.blow).name, row.blow);
    // Every row needs what its blow needs.
    assert.equal(row.power, KINDS[row.blow].power ?? null, `${row.id}: power`);
  }
  const chain = movesFor('keeper').find(r => r.id === 'chain');
  assert.equal(chain.press.length, SETS.sword.chain.length, 'the chain row has one tap per blow of the sword chain');
  assert.equal(chain.blow, SETS.sword.chain[0]);
});

test('a finisher row has as many taps before its hold as the index that gives its blow', () => {
  const run = createRun({ level: 'movesYard', tuning });
  for (const row of movesFor('keeper')) {
    const at = row.press.findIndex(s => s === 'hold' || s === 'long');
    if (at < 0) continue;
    const taps = row.press.slice(0, at).filter(s => s === 'tap').length;
    assert.ok(KINDS[row.blow].finisher || row.heavy, `${row.id}: ${row.blow} is no finisher`);
    // `near` rows need a foe close in front: crack; the others are what a hold gives with nobody there.
    if (row.press.includes('near')) {
      addEnemy(run, 'raider', { x: 0, z: 2 }, 'sleep', []);
      assert.equal(finisher(run, taps, false, row.weapon).name, row.blow, row.id);
      run.enemies.length = 0;
    } else assert.equal(finisher(run, taps, false, row.weapon).name, row.blow, row.id);
  }
});

test('each row pressed as its signs say gives its blow in the rules', () => {
  for (const row of movesFor('keeper')) {
    const { blows, events } = play(row);
    if (row.press.every(s => s === 'tap')) {
      assert.deepEqual(blows, SETS[row.weapon].chain, `three taps are the ${row.weapon} chain`);
      continue;
    }
    const expected = [row.blow, ...row.air ?? []];
    assert.deepEqual(blows.slice(-expected.length), expected, `${row.id}: blows ${blows}`);
    if (row.blow === 'throw') {
      const thrown = events.filter(e => e.type === 'throw');
      assert.equal(thrown.length, 1, `${row.id}: throws`);
      assert.equal(thrown[0].count, row.id === 'volley' ? 3 : 1, `${row.id}: spears`);
    }
  }
});

test('a taken power greys exactly its rows; the others stay', () => {
  for (const power of POWERS) {
    const rows = movesFor('keeper', { hammer: true, spear: true, dawn: true, fire: true, [power]: false });
    assert.equal(rows.length, movesFor('keeper').length, 'rows of taken powers stay');
    for (const row of rows) assert.equal(row.taken, row.power === power, `${power} taken: ${row.id}`);
  }
  assert.ok(movesFor('keeper').every(r => !r.taken), 'no powers given: all owned');
  assert.deepEqual(movesFor('keeper', { spear: false }).filter(r => r.taken).map(r => r.id), ['thrusts', 'throw', 'volley', 'storm', 'lunge', 'dive', 'whirl']);
});

test('the Moves open from the pause and go back to it, by Back or by the pause key', () => {
  let flow = { ...createFlow({ seen: true, checkpoint: false }), state: 'prologue', level: 'vigil' };
  flow = next(flow, { type: 'pause' }).flow;
  assert.equal(flow.state, 'paused');
  const opened = next(flow, { type: 'pause-menu', choice: 'moves' });
  assert.equal(opened.flow.state, 'moves');
  assert.ok(opened.effects.some(e => e.type === 'focus' && e.state === 'moves'));
  for (const type of ['back', 'pause']) assert.equal(next(opened.flow, { type }).flow.state, 'paused', type);
  assert.equal(next(opened.flow, { type: 'skip' }).flow.state, 'water', 'a skip from under the pause still crosses the water');
});
