import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { box, makeGround } from '../src/geometry.js';
import { addEnemy } from '../src/enemies.js';
import { LEVELS } from '../src/levels/index.js';
import { grounds } from '../src/levels/ground.js';
import { calmStep, createRun, step } from '../src/sim.js';
import { TUNING } from '../src/tuning.js';
import { weaponStates, played } from '../src/app/weapons.js';
import { padTo } from '../src/app/screens.js';

// keeper-weapons, the fixes of the second final review: each test here fails without its fix.
const ground = makeGround({ walk: (x, z) => box(x, z, -60, 60, -60, 60), colliders: [] });
LEVELS.fixYard = {
  name: 'fixYard', steps: ['yard'], rules: { jump: true, hearts: false, fire: true, push: .5, arsenal: true }, ...ground,
  start: () => ({ x: 0, z: 0, fx: 0, fz: 1 }), height: () => 0, hole: () => false, setup(run) { run.story = { wave: 0 }; }, update() {}, kept: () => ({})
};
ground.hole = () => false;
grounds.fixYard = ground;
const tuning = { ...TUNING, enemy: { ...TUNING.enemy, notice: 0 } };
const newRun = (weapon = 'sword') => {
  const run = createRun({ level: 'fixYard', tuning });
  Object.assign(run.story.powers, { spear: true, hammer: true });
  run.hero.weapon = weapon;
  return run;
};
const foe = (run, x, z, hp = 1e6) => { const e = addEnemy(run, 'raider', { x, z }, 'sleep', []); e.hp = e.maxHp = hp; return e; };
const of = (events, type) => events.filter(e => e.type === type);
/** Steps until `until(events)` (at most `max` ticks), the input of each tick from `input(t)`; gives every event. */
function until(run, input, done, max = 120) {
  const events = [];
  for (let t = 0; t < max; t++) {
    const now = step(run, input(t));
    events.push(...now);
    if (done(now)) break;
  }
  return events;
}

test('M4: with calm motion a press in a hit-stop is one blow, and a press held through it stays a hold', () => {
  // One press: the hit-stop is spent, then the order once: one blow more, not two.
  let run = newRun('sword');
  foe(run, 0, 1.6);
  until(run, t => ({ strike: t === 0 }), now => of(now, 'hit').length > 0);
  assert.ok(run.freeze > 0, 'the first cut holds the frame');
  const events = calmStep(run, { strike: true });
  for (let t = 0; t < 120; t++) events.push(...step(run, {}));
  assert.deepEqual(of(events, 'windup').map(e => e.move), ['backslash'], 'one press, one blow');
  // A press begun before the hit and held through its stop: a hold (the Sky Launch), not a tap.
  run = newRun('sword');
  foe(run, 0, 1.6);
  const all = [];
  let down = null;
  for (let t = 0; t < 200; t++) {
    if (down === null && t >= 3) down = t;
    const order = { strike: t === 0 || t === down, hold: down !== null && t - down < 30 };
    all.push(...(run.freeze ? calmStep(run, order) : step(run, order)));
  }
  assert.deepEqual(of(all, 'windup').map(e => e.move), ['slash', 'launch']);
});

test('N2: with calm motion a hit-stop spent at once holds no time: a 100 ms tap stays a tap', () => {
  const kinds = new Set();
  for (let down = 1; down < 40; down++) {
    const run = newRun('hammer');
    for (const x of [-.7, 0, .7]) foe(run, x, 1.7);
    const all = [];
    for (let t = 0; t < 160; t++) {
      const order = { strike: t === 0 || t === down, hold: t >= down && t < down + 6 };
      all.push(...(run.freeze ? calmStep(run, order) : step(run, order)));
    }
    for (const e of of(all, 'windup')) kinds.add(e.move);
    assert.ok(!of(all, 'windup').some(e => e.move === 'crack'), `second press at ${down}: ${of(all, 'windup').map(e => e.move)}`);
  }
  assert.ok(kinds.has('heave'), 'the second tap is the chain');
});

test('N2: a recording keeps the calm hit-stop ticks, and its replay is the same', async () => {
  const { createRecorder, replay } = await import('../src/lab/record.js');
  globalThis.window = {};
  try {
    const run = newRun('hammer');
    for (const x of [-.7, 0, .7]) foe(run, x, 1.7);
    const recorder = createRecorder(run);
    for (let t = 0; t < 120; t++) {
      const order = { strike: t === 0 || t === 6, hold: t >= 6 && t < 12 };
      if (run.freeze) calmStep(run, order, o => { const events = step(run, o); recorder.order(run, o, events); return events; });
      else recorder.order(run, order, step(run, order));
    }
    const saved = JSON.parse(JSON.stringify(recorder.take()));
    assert.match(saved.orders, /c/);
    assert.equal(replay(saved).same, true);
  } finally { delete globalThis.window; }
});

test('M7: a spear hold queued during the blow before keeps its aim and its volley', () => {
  const run = newRun('spear');
  const events = [];
  for (let t = 0; t < 160; t++) events.push(...step(run, { strike: t === 0 || t === 3, hold: t >= 3 && t < 3 + tuning.keeper.throw.volley + 4 }));
  assert.deepEqual(of(events, 'windup').map(e => e.move), ['thrust', 'throw']);
  const thrown = of(events, 'throw');
  assert.equal(thrown.length, 1);
  assert.equal(thrown[0].count, 3, 'held past the volley: three spears');
});

// Low 2, as the author decided: a combination is lost only when his blow is. A claw that leaves his blow going leaves
// his typed-ahead presses; a knock-down takes them.
function clawed(weapon, harm) {
  const run = newRun(weapon);
  const e = foe(run, 4, 0), events = [];
  // tap, tap, hold at 170 ms (10 ticks), the hold 22 ticks; the claw lands in the second blow.
  const starts = [0, 10, 20], long = [1, 1, 22];
  for (let t = 0; t < 200; t++) {
    if (t === 14) {
      Object.assign(e, { state: 'tell', stateTick: 0, stateTicks: 1, impact: run.tick + 1, castHit: false });
      run.marks = [{ kind: 'circle', x: run.hero.x, z: run.hero.z, r: 2, harm, total: 1, due: run.tick + 1, cast: 5, id: 5, enemyId: e.id }];
    }
    const at = starts.findLastIndex(s => t >= s);
    events.push(...step(run, { strike: starts.includes(t), hold: t - starts[at] < long[at] }));
  }
  return events;
}

test('Low 2: a claw in the middle of tap tap hold leaves the combination: the finisher still comes, for every weapon', () => {
  for (const [weapon, last] of [['hammer', 'smash'], ['spear', 'storm'], ['sword', 'wheel']]) {
    const events = clawed(weapon, 'light');
    assert.ok(of(events, 'hurt').length >= 1, `${weapon}: the claw lands`);
    const blows = of(events, 'windup');
    assert.equal(blows.length, 3, `${weapon}: ${blows.map(b => b.move)}`);
    assert.equal(blows[2].move, last, weapon);
    assert.ok(blows[2].finisher || blows[2].heavy || weapon !== 'hammer', 'the Earth Breaker');
  }
});

test('Low 2: a knock-down in the middle takes the presses: nothing comes after it', () => {
  const events = clawed('hammer', 'crush');
  const down = events.findIndex(e => e.type === 'hurt');
  assert.ok(down >= 0, 'the blow lands');
  assert.equal(events.slice(down).filter(e => e.type === 'windup').length, 0);
});

test('Low 7: after a fall the next jump begins the air chain again', () => {
  const run = newRun('sword');
  const air = () => {
    const events = until(run, t => ({ jump: t === 0, strike: t === 12 }), now => of(now, 'windup').length > 0, 40);
    return of(events, 'windup').map(e => e.move);
  };
  // One air cut, then the jump falls into the sea.
  assert.deepEqual(air(), ['air1']);
  for (let t = 0; t < 30 && !run.hero.airCount; t++) step(run, {});
  assert.equal(run.hero.airCount, 1, 'the air chain has its first cut');
  assert.ok(run.hero.air, 'still in the air');
  run.hero.state = 'fallen';
  run.hero.stateTick = run.tuning.fall.ticks + 1;
  until(run, () => ({}), now => of(now, 'back').length > 0, 10);
  for (let t = 0; t < 60; t++) step(run, {});
  assert.deepEqual(air(), ['air1'], 'the first air cut again');
});

test('Low 3: a weapon taken in a film stays in the switcher until the cut back, then breaks', () => {
  const memory = {};
  weaponStates({ owned: ['sword', 'spear', 'hammer'], held: 'hammer' }, 0, memory);
  assert.deepEqual(weaponStates({ owned: ['sword', 'spear'], held: 'sword', filmed: 'hammer' }, 100, memory).states, ['held', 'owned', 'owned']);
  assert.deepEqual(weaponStates({ owned: ['sword', 'spear'], held: 'sword' }, 5000, memory).states, ['held', 'owned', 'gone']);
  // The fires: in place (a film's cut back) the taken fire breaks where it stands; only its flight is gone.
  const css = readFileSync(new URL('../public/style.css', import.meta.url), 'utf8');
  assert.ok(!/#fires\.loss\.inplace \.fire\s*\{\s*animation:\s*none/.test(css), 'nothing stops every animation of the row');
  for (const [i, name] of ['spear', 'flame', 'hammer', 'dawn'].entries()) {
    const rule = new RegExp(`#fires\\.loss\\.inplace\\[data-torn="${i}"\\] \\.fire\\[data-fire="${name}"\\][^{]*\\{[^}]*fire-break`);
    assert.ok(rule.test(css), `the ${name} breaks in place`);
  }
});

test('Low 16: a sign lights only on the card of the weapon in hand', () => {
  const memory = {};
  weaponStates({ owned: ['sword', 'spear', 'hammer'], held: 'spear' }, 0, memory);
  weaponStates({ owned: ['sword', 'spear', 'hammer'], held: 'hammer' }, 100, memory);
  played(memory, 'hold', 200, 'spear');
  assert.equal(weaponStates({ owned: ['sword', 'spear', 'hammer'], held: 'hammer' }, 300, memory).lit, null, "the spear's throw is not the hammer's");
  played(memory, 'hold', 400, 'hammer');
  assert.equal(weaponStates({ owned: ['sword', 'spear', 'hammer'], held: 'hammer' }, 500, memory).lit, 'hold');
});

test('Low 9: the pad lesson names the shoulder that brings the weapon from the one in hand', () => {
  assert.match(padTo('sword', 'spear'), /LB/);
  assert.match(padTo('sword', 'hammer'), /LT/);
  assert.match(padTo('hammer', 'spear'), /LT/);
  assert.match(padTo('spear', 'hammer'), /LB/);
  assert.equal(padTo('spear', 'spear'), '');
});

test('M5: on a tall phone every weapon of the touch arc stands right of the stick (45 % of the width)', () => {
  const css = readFileSync(new URL('../public/style.css', import.meta.url), 'utf8');
  const input = readFileSync(new URL('../src/input.js', import.meta.url), 'utf8');
  const stick = Number(/e\.clientX < innerWidth \* ([\d.]+)/.exec(input)[1]);
  // The tall phone's rules are the ones outside the short screen's @media block.
  const tall = css.replace(/@media \(max-height: 500px\) \{\n[\s\S]*?\n\}\n/g, '');
  const edge = Number(/--right: max\((\d+)px/.exec(css)[1]);
  const size = Number(/\[data-device="touch"\] #weapons \.weapon \{[^}]*width: (\d+)px/.exec(tall)[1]);
  assert.equal(size, 56, 'the touch size stays');
  for (const name of ['sword', 'spear', 'hammer']) {
    const right = Number(new RegExp(`\\[data-device="touch"\\] #weapons \\.weapon\\[data-weapon="${name}"\\] \\{ right: (-?\\d+)(?:px)?;`).exec(tall)[1]);
    for (const width of [360, 390, 430]) {
      const left = width - edge - right - size;
      assert.ok(left >= width * stick + 8, `${name} at ${width} px: its left edge ${left} px, the stick ends at ${width * stick} px`);
    }
  }
});

test('N3: the weapon icons take no touch while a scene, a film or a held scene hides them', () => {
  const css = readFileSync(new URL('../public/style.css', import.meta.url), 'utf8');
  const rule = /:is\(([^)]*)\) #weapons \.weapon \{ pointer-events: none; \}/.exec(css);
  assert.ok(rule, 'a rule turns their touches off');
  for (const state of ['.held', '.film', '.scene']) assert.ok(rule[1].split(',').map(x => x.trim()).includes(state), state);
  // It outweighs the icon's own pointer-events: auto (one class more).
  assert.ok(css.indexOf(rule[0]) > -1 && /#weapons \.weapon \{[^}]*pointer-events: auto/.test(css));
});
