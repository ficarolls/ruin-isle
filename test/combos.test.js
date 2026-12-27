import assert from 'node:assert/strict';
import test from 'node:test';
import { box, makeGround } from '../src/geometry.js';
import { addEnemy } from '../src/enemies.js';
import { LEVELS } from '../src/levels/index.js';
import { grounds } from '../src/levels/ground.js';
import { SETS, record } from '../src/arsenal.js';
import { createRun, step } from '../src/sim.js';
import { TUNING } from '../src/tuning.js';

// keeper-weapons: every combination of every weapon at human press rates (the author: "check that ALL combinations
// work"). A yard of open stone; presses of 100 ms (6 ticks), holds of 22 ticks; the time from press to press swept.
const ground = makeGround({ walk: (x, z) => box(x, z, -400, 400, -400, 400), colliders: [] });
LEVELS.comboYard = {
  name: 'comboYard', steps: ['yard'], rules: { jump: true, hearts: false, fire: true, push: .5, arsenal: true }, ...ground,
  start: () => ({ x: 0, z: 0, fx: 0, fz: 1 }), height: () => 0, hole: () => false, setup(run) { run.story = { wave: 0 }; }, update() {}, kept: () => ({})
};
ground.hole = () => false;
grounds.comboYard = ground;
const tuning = { ...TUNING, enemy: { ...TUNING.enemy, notice: 0 } };
const TAP = 6, LONG = 22;

/** The blows a combination gives: signs 't' (tap) and 'h' (hold), one every `gap` ticks. */
function play(weapon, signs, gap, { foe = false, walk = false, fast = false, lead = 0, switches = {} } = {}) {
  const run = createRun({ level: 'comboYard', tuning });
  run.hero.weapon = weapon;
  if (foe) { const e = addEnemy(run, 'raider', { x: 0, z: 1.8 }, 'sleep', []); e.hp = e.maxHp = 1e6; }
  const starts = signs.map((s, i) => lead + i * gap), out = [], total = lead + starts.length * gap + 200;
  for (let t = 0; t < total; t++) {
    const at = starts.findLastIndex(s => t >= s), on = at >= 0 && t - starts[at] < (signs[at] === 'h' ? LONG : TAP);
    const order = { strike: on, hold: on, z: walk || fast ? 1 : 0, run: fast, ...switches[t] ? { weapon: switches[t] } : {} };
    for (const e of step(run, order)) if (e.type === 'swing' && !(e.window > 0) || e.type === 'throw') out.push((e.move ?? '?') + (e.heavy ? '!' : ''));
  }
  return out;
}

const HOLD = { sword: 'launch', spear: 'throw', hammer: 'crack' };
const FINISH = { sword: 'wheel', spear: 'storm', hammer: 'smash!' };
/** What a combination must give: the chain's taps, a hold the finisher by the taps before it; at a run the first tap is the run blow. */
function expected(weapon, signs, fast) {
  const set = SETS[weapon], out = [];
  let taps = 0;
  for (const s of signs) {
    if (s === 't') out.push(taps === 0 && fast ? set.run : set.chain[taps % 3]), taps++;
    else out.push(taps >= 2 ? FINISH[weapon] : HOLD[weapon]), taps = 0;
  }
  return out;
}
const blowTicks = name => record(createRun({ level: 'comboYard', tuning }), name.replace('!', ''), 0, 'A').times.reduce((a, b) => a + b, 0);

test('every weapon x every combination x every press rate x still, foe, walking, running: the right blows while the chain is open', () => {
  const CASES = { tap3: ['t', 't', 't'], tapHold: ['t', 'h'], tapTapHold: ['t', 't', 'h'], hold: ['h'] };
  const OPTIONS = { still: {}, foe: { foe: true }, walk: { walk: true }, run: { fast: true, lead: 40 } };
  const failures = [];
  let tested = 0;
  for (const weapon of ['sword', 'spear', 'hammer']) for (const [name, signs] of Object.entries(CASES)) for (const [label, opt] of Object.entries(OPTIONS)) {
    const want = expected(weapon, signs, Boolean(opt.fast));
    for (let gap = 8; gap <= 72; gap += 2) {
      // Only where every pause after a blow is inside the chain's window (measured without hit-stop, so never longer).
      const open = want.slice(0, -1).every(blow => gap - (blow === 'throw' ? 25 : blowTicks(blow)) <= tuning.keeper.chain);
      if (!open) continue;
      tested++;
      const got = play(weapon, signs, gap, opt);
      if (got.join(' ') !== want.join(' ')) failures.push(`${weapon} ${name} ${label} ${Math.round(gap * 1000 / 60)} ms: ${got.join(' ')} (want ${want.join(' ')})`);
    }
  }
  assert.deepEqual(failures, []);
  assert.ok(tested >= 1200, `${tested} cells`);
});

test('all six weapon switches in mid-chain: tap, switch, tap gives the new weapon\'s switch blow, and its chain goes on', () => {
  const weapons = ['sword', 'spear', 'hammer'];
  for (const from of weapons) for (const to of weapons) {
    if (from === to) continue;
    for (const gap of [14, 24, 36]) {
      const got = play(from, ['t', 't', 't'], gap, { switches: { [Math.round(gap / 2)]: to } });
      assert.deepEqual(got, [SETS[from].chain[0], SETS[to].swap, SETS[to].chain[1]], `${from} -> ${to} at ${gap} ticks: ${got}`);
    }
  }
});

test('a chain left longer than its window begins again; a finished chain is closed', () => {
  const long = 20 + tuning.keeper.chain + 60;
  assert.deepEqual(play('sword', ['t', 't'], long), ['slash', 'slash']);
  assert.deepEqual(play('hammer', ['t', 't', 't', 't'], 20 + 30), ['smash', 'heave', 'smash', 'smash'], 'after the third blow the chain is closed');
});
