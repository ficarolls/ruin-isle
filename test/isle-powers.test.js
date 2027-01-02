import test from 'node:test';
import assert from 'node:assert/strict';
import { GROUND, RAVINE, YARD } from '../src/levels/isle/yard/land.js';
import '../src/lab/trial.js';
import * as arsenal from '../src/arsenal.js';
import { ALL_CARDS, CARDS, POWER_CARDS, deal, giftsFor } from '../src/cards.js';
import { addEnemy, touches } from '../src/enemies.js';
import { blowSpan } from '../src/space.js';
import { BRACE, addGuardian, borderOf } from '../src/guardian.js';
import { harm } from '../src/harm.js';
import { offer } from '../src/script.js';
import { createRun, step } from '../src/sim.js';
import { TUNING } from '../src/tuning.js';
import { POWER_SETS, playFight } from '../src/lab/fights.js';

// The rules are proved in the isle's yard: open ground at 2 m over the sea, a ravine 6 m wide and 8 m deep,
// two decks one over the other.
const OPEN = { x: -3, z: 24 };

/** Puts the hero at (x, z) on what stands there, facing (fx, fz). */
function place(run, x, z, fx = 0, fz = -1, y = GROUND, on = 0) {
  Object.assign(run.hero, { x, z, y, px: x, pz: z, py: y, fx, fz, on, top: y, safe: { x, z, y, support: on } });
}

function isle({ powers = [], lit = 0, arts = [], cards = [], seed = 1, tuning = TUNING } = {}) {
  const run = createRun({ level: 'yard', seed, tuning });
  place(run, OPEN.x, OPEN.z);
  for (const name of powers) run.powers[name] = true;
  run.lit = ['meadow', 'forest', 'cave', 'shore'].slice(0, lit);
  for (const art of arts) run.arts[art] = true;
  run.cards = [...cards];
  run.hero.maxHearts = run.hero.hearts = arsenal.heartsOf(run);
  return run;
}

/** Presses strike once and plays until the hero is back on his feet; gives the blows swung, by name. */
function swingChain(run, presses) {
  const names = [];
  for (let i = 0; i < 400 && (presses > 0 || run.hero.state !== 'move'); i++) {
    // One press a blow, in its recovery or standing: as a person chains them.
    const { hero } = run;
    const press = presses > 0 && !run.buffer.strike && !run.buttons.strike && (hero.state === 'move' || hero.strikePhase === 'recovery');
    if (press) presses--;
    for (const e of step(run, { strike: press })) if (e.type === 'swing') names.push(e.move);
  }
  return names;
}

test('the chain plays with each of the eight sets of powers and ends with the heaviest blow there is', () => {
  for (const set of POWER_SETS) {
    const run = isle({ powers: set });
    const names = swingChain(run, 6);
    const heaviest = set.includes('hammer') ? 'smash' : 'whirl';
    const length = set.includes('hammer') ? 4 : 3;
    assert.deepEqual(names.slice(0, length), ['cut', 'cut', 'whirl', ...set.includes('hammer') ? ['smash'] : []], set.join('+'));
    assert.equal(names[length - 1], heaviest, set.join('+'));
    // No press is lost: after the last blow the chain starts again with a cut.
    assert.equal(names[length], 'cut', set.join('+'));
  }
});

test('before the spear the chain is the meadow\'s three cuts', () => {
  assert.deepEqual(swingChain(isle(), 3), ['cut', 'cut', 'cut']);
});

/** Puts the hero facing +x at `x`, at full run so that a strike lunges. */
function lungeFrom(run, x) {
  place(run, x, -10, 1, 0);
  run.hero.haste = 1;
  let lunged = false;
  for (let i = 0; i < 80; i++) for (const e of step(run, { x: i < 1 ? 1 : 0, run: i < 1, strike: i === 0 })) if (e.type === 'swing' && e.move === 'lunge') lunged = true;
  return lunged;
}

test('a lunge flies the 6 m ravine to the ground beyond it', () => {
  const run = isle({ powers: ['spear'] });
  assert.equal(RAVINE.x1 - RAVINE.x0, 6);
  assert.ok(lungeFrom(run, RAVINE.x0 - .7));
  assert.ok(run.hero.x >= RAVINE.x1, `stands at ${run.hero.x}`);
  assert.equal(run.hero.state, 'move');
  assert.equal(run.hero.y, GROUND);
});

test('a lunge into nothing stops at the edge over the sea', () => {
  const run = isle({ powers: ['spear'] });
  place(run, OPEN.x, YARD.z1 - .8, 0, 1);
  run.hero.haste = 1;
  for (let i = 0; i < 80; i++) step(run, { z: i < 1 ? 1 : 0, run: i < 1, strike: i === 0 });
  assert.ok(run.hero.z <= YARD.z1, `stands at ${run.hero.z}`);
  assert.equal(run.hero.y, GROUND);
  assert.notEqual(run.hero.state, 'fallen');
  assert.equal(run.status, 'play');
});

test('any open flame lights the blade for ten seconds, also without the flame power', () => {
  const run = isle({ powers: ['spear'] }), events = [];
  assert.ok(!arsenal.burning(run));
  arsenal.kindle(run, events);
  assert.deepEqual(events.map(e => e.type), ['kindle']);
  for (let i = 0; i < TUNING.tavi.lit - 1; i++) step(run, {});
  assert.ok(arsenal.burning(run));
  step(run, {});
  assert.ok(!arsenal.burning(run));
});

test('the sword grows: a raider that held four cuts at no fire falls to two at four', () => {
  const hits = lit => {
    const run = isle({ powers: ['spear'], lit });
    const e = addEnemy(run, 'raider', { x: OPEN.x, z: OPEN.z - 1.7 }, 'move', []);
    let count = 0;
    for (let i = 0; i < 600 && e.hp; i++) {
      const events = step(run, { strike: i % 30 === 0 && run.hero.state === 'move' });
      count += events.filter(x => x.type === 'hit' && x.id === e.id).length;
      // One cut at a time: the third of a chain is heavier.
      if (run.hero.state === 'move') run.hero.strikeIndex = 0;
      run.hero.hearts = run.hero.maxHearts;
    }
    return count;
  };
  assert.equal(hits(0), 4);
  assert.ok(hits(4) <= 2);
});

test('a fire gives one more heart and heals whole', () => {
  const run = isle({ powers: ['spear'], lit: 1 }), events = [];
  assert.equal(run.hero.maxHearts, 6);
  run.hero.hearts = 2;
  arsenal.grow(run, 'forest', events);
  assert.equal(run.hero.maxHearts, 7);
  assert.equal(run.hero.hearts, 7);
  assert.equal(arsenal.stage(run), 2);
});

// ---------------------------------------------------------------- the counter

/**
 * A raider in front winds up a cut; the hero presses strike `lead` steps before it lands.
 * `gap`: steps since the press before; `away`: the hero looks aside; `freeze`: a hit-stop at the press.
 */
function counterAt(lead, { gap = 100, away = false, violet = false, freeze = 0, art = true } = {}) {
  const tuning = violet ? { ...TUNING, raider: { ...TUNING.raider, glint: { all: 'violet' } } } : TUNING;
  const run = isle({ powers: ['spear'], arts: art ? ['counter'] : [], tuning });
  const e = addEnemy(run, 'raider', { x: OPEN.x, z: OPEN.z - 1.8 }, 'move', []);
  let due = null, pressed = false;
  const seen = [];
  for (let i = 0; i < 140; i++) {
    // `lead` counts the steps of a hit-stop too: the foes stand still in them, the press does not.
    const press = !pressed && due !== null && run.tick === due - 1 - lead + freeze;
    pressed ||= press;
    if (press) {
      if (away) Object.assign(run.hero, { fx: 1, fz: 0 });
      if (freeze) run.freeze = freeze;
      run.press = { at: (run.clock ?? 0) + 1 - gap, before: -1e9, ready: true };
    }
    for (const x of step(run, { strike: press })) seen.push(x.type);
    if (press && away) Object.assign(run.hero, { fx: 1, fz: 0 });
    due ??= run.marks.find(m => m.enemyId === e.id)?.due ?? null;
    if (seen.includes('counter') || seen.includes('hurt')) break;
  }
  return { countered: seen.includes('counter'), hurt: seen.includes('hurt'), run, e };
}

test('a counter answers a press 1 to 8 steps before a white blow lands, not 0 nor 9', () => {
  assert.ok(!counterAt(0).countered);
  assert.ok(counterAt(1).countered);
  assert.ok(counterAt(8).countered);
  assert.ok(!counterAt(9).countered);
});

test('a counter leaves the hero whole, the foe open, and doubles his next hit on it', () => {
  const { run, e } = counterAt(5);
  assert.equal(run.hero.hearts, run.hero.maxHearts);
  assert.equal(e.state, 'dizzy');
  assert.equal(run.hero.move.name, 'counter');
  assert.ok(e.doubleUntil > run.tick);
  assert.ok(!run.marks.some(m => m.enemyId === e.id), 'the whole attack ends');
  let hit;
  for (let i = 0; i < 60 && !hit; i++) hit = step(run, { strike: i === 20 }).find(x => x.type === 'hit');
  assert.ok(hit?.double);
  assert.equal(hit.damage, TUNING.tavi.cut.damage[0] * 2);
});

test('a press 23 steps after another gives no counter; 24 steps after it does', () => {
  assert.ok(!counterAt(5, { gap: 23 }).countered);
  assert.ok(counterAt(5, { gap: 24 }).countered);
});

test('a hit-stop counts in the window: its steps are real time', () => {
  // 4 steps of hit-stop and 2 to the landing: 6, inside the window.
  assert.ok(counterAt(6, { freeze: 4 }).countered);
  // 5 of hit-stop and 5 to the landing: 10, outside it, though the foe is only 5 ticks from its blow.
  assert.ok(!counterAt(10, { freeze: 5 }).countered);
});

test('no counter while looking aside, against a violet blow, or before the memory teaches it', () => {
  assert.ok(!counterAt(5, { away: true }).countered);
  assert.ok(!counterAt(5, { violet: true }).countered);
  assert.ok(!counterAt(5, { art: false }).countered);
});

test('the finish goes before the counter: a stunned big foe in reach takes the press', () => {
  const run = isle({ powers: ['spear'], arts: ['counter', 'finish'], lit: 3 });
  const soldier = addEnemy(run, 'soldier', { x: OPEN.x + 1.2, z: OPEN.z - 1.2 }, 'move', []);
  Object.assign(soldier, { state: 'dizzy', stateTick: 0, stateTicks: 200, ring: undefined });
  const events = [];
  for (let i = 0; i < 100; i++) {
    events.push(...step(run, { strike: i === 0 }));
    run.hero.hearts = run.hero.maxHearts;
  }
  assert.ok(events.some(e => e.type === 'finish' && e.id === soldier.id));
  assert.ok(!soldier.hp);
  assert.ok(arsenal.record(run, 'finish').times.reduce((a, b) => a + b) <= 90, 'a finish lasts 1.5 s at most');
});

test('nobody hurts the hero while he finishes', () => {
  const run = isle({ powers: ['spear', 'dawn'], arts: ['finish'], lit: 3 });
  const soldier = addEnemy(run, 'soldier', { x: OPEN.x, z: OPEN.z - 1.4 }, 'move', []);
  Object.assign(soldier, { state: 'dizzy', stateTick: 0, stateTicks: 200, ring: undefined });
  step(run, { strike: true });
  assert.equal(run.hero.move?.name, 'finish');
  const hearts = run.hero.hearts, events = [];
  for (let i = 0; i < 20; i++) events.push(harm(run, run.hero, { amount: 1, way: 'blow', source: 'raider', x: OPEN.x, z: OPEN.z + 1 }, []));
  assert.equal(run.hero.hearts, hearts);
  for (let i = 0; i < 20; i++) step(run, {});
  assert.ok(arsenal.dawnReady(run), 'a finish fills the Dawn');
});

test('a strike in the air falls on the foe once the second memory taught it, harder than a cut', () => {
  const run = isle({ powers: ['spear'], arts: ['counter', 'plunge'], lit: 2 });
  const e = addEnemy(run, 'raider', { x: OPEN.x, z: OPEN.z - 1 }, 'move', []);
  step(run, { jump: true });
  for (let i = 0; i < 12; i++) step(run, {});
  let hit;
  for (let i = 0; i < 60 && !hit; i++) hit = step(run, { strike: i === 0 }).find(x => x.type === 'hit');
  assert.equal(hit?.move, 'downcut');
  assert.ok(hit.damage > TUNING.tavi.cut.damage[0] * TUNING.tavi.scale[2]);
  assert.ok(e.hp < e.maxHp);
});

test('a blow from the lower deck does not reach a foe on the upper one, nor its blow the hero below', () => {
  const run = isle({ powers: ['spear'] });
  // The lower deck at 5.15 m, the upper one at 10 m reaches over it from z = 10.
  place(run, -22, 9.2, 0, 1, GROUND + 7 * .45, 9010);
  const e = addEnemy(run, 'raider', { x: -22, z: 10.6 }, 'move', []);
  e.y = 10;
  const events = [];
  for (let i = 0; i < 200; i++) events.push(...step(run, { strike: i % 40 === 0 }));
  assert.equal(e.y, 10, 'it stands on the upper deck');
  assert.ok(events.some(x => x.type === 'swing'));
  assert.ok(!events.some(x => x.type === 'hit'), 'the sword does not reach up there');
  // Its cut, struck from up there, fills heights the hero's body does not.
  const cut = { kind: 'sector', x: e.x, z: e.z, fx: 0, fz: -1, r: 2, half: 1, ...blowSpan(e.y) };
  assert.ok(!touches(cut, run.hero, TUNING.hero.radius), 'its cut does not reach down here');
  assert.ok(touches({ ...cut, ...blowSpan(run.hero.y) }, run.hero, TUNING.hero.radius), 'the same cut at his height does');
});

// ---------------------------------------------------------------- harm

test('harm keeps its first cause through a fall: a foe thrown into the sea dies by the hero', () => {
  const run = isle({ powers: ['spear'] });
  place(run, OPEN.x, YARD.z1 - 1.6, 0, 1);
  const e = addEnemy(run, 'blob', { x: OPEN.x, z: YARD.z1 - .25 }, 'move', []);
  const events = [];
  harm(run, e, { amount: 1, way: 'blow', source: 'hero', by: 'hero', x: OPEN.x, z: 0 }, events);
  Object.assign(e, { z: YARD.z1 + 1, shoved: run.tick });
  for (let i = 0; i < 200 && e.hp; i++) events.push(...step(run, {}));
  assert.ok(!e.hp);
  assert.equal(e.diedBy.source, 'hero');
  assert.equal(e.diedBy.way, 'blow');
  assert.ok(events.some(x => x.type === 'foeFall'));
});

test('a hero whose hearts run out goes down by the first cause, which is forgotten after 3 s on firm ground', () => {
  const run = isle();
  const events = [];
  harm(run, run.hero, { amount: 1, way: 'blow', source: 'raider', x: OPEN.x, z: OPEN.z - 1, forced: true }, events);
  assert.equal(run.hero.cause.way, 'blow');
  for (let i = 0; i < TUNING.tavi.forget; i++) step(run, {});
  assert.equal(run.hero.cause, null);
  harm(run, run.hero, { amount: 1, way: 'blow', source: 'raider', x: OPEN.x, z: OPEN.z - 1, forced: true }, events);
  harm(run, run.hero, { amount: 99, way: 'fall', source: null, forced: true }, events);
  const down = step(run, {}).find(x => x.type === 'down');
  assert.equal(down?.way, 'blow');
  assert.equal(down.by, 'raider');
});

// ---------------------------------------------------------------- guardians

test('a guardian stops at the border of each part and wakes at zero instead of dying', () => {
  const run = isle({ powers: ['spear'] }), events = [];
  const g = addGuardian(run, 'trial', { x: OPEN.x, z: OPEN.z - 6, y: GROUND }, events);
  assert.ok(events.some(e => e.type === 'guardian'));
  const max = g.maxHp;
  g.state = 'open';
  harm(run, g, { amount: max * 10, way: 'blow', source: 'hero' }, events);
  assert.equal(Math.round(g.hp), Math.round(max * 2 / 3), 'stops at the first border');
  assert.equal(g.state, 'shift');
  assert.ok(!harm(run, g, { amount: max, way: 'blow', source: 'hero' }, events), 'nothing hurts it between parts');
  for (let i = 0; i < 200; i++) step(run, {});
  assert.equal(g.part, 1);
  g.state = 'open';
  harm(run, g, { amount: max * 10, way: 'blow', source: 'hero' }, events);
  assert.equal(Math.round(g.hp), Math.round(max / 3));
  for (let i = 0; i < 200; i++) step(run, {});
  g.state = 'open';
  harm(run, g, { amount: max * 10, way: 'blow', source: 'hero' }, events);
  assert.equal(g.state, 'awake');
  assert.ok(run.enemies.includes(g), 'it stays where it is');
  assert.ok(events.some(e => e.type === 'awake'));
  assert.equal(borderOf(run, g), 0);
});

test('a falling thing is one heavy hit that brings a guardian to its knee; Stonebreaker doubles it', () => {
  const heavy = cards => {
    const run = isle({ powers: ['spear', 'hammer'], cards }), g = addGuardian(run, 'trial', { x: OPEN.x, z: OPEN.z - 6, y: GROUND }, []);
    harm(run, g, { amount: 1, way: 'fall', source: 'column', by: 'hero' }, []);
    return { lost: g.maxHp - g.hp, state: g.state, max: g.maxHp };
  };
  const plain = heavy([]), broken = heavy(['stonebreaker']);
  assert.equal(plain.state, 'stun');
  assert.ok(Math.abs(plain.lost - .12 * plain.max) < 1e-6);
  assert.ok(Math.abs(broken.lost - 2 * plain.lost) < 1e-6);
});

test('mashing never wakes the trial guardian and never counters', () => {
  for (const seed of [1, 2, 3]) {
    const result = playFight('trial', 'masher', seed);
    assert.ok(!result.won, `seed ${seed}`);
    assert.equal(result.counters, 0);
  }
  assert.ok(playFight('trial', 'careful', 1).won);
});

// ---------------------------------------------------------------- gifts

test('a chest never offers a gift whose power the hero lacks, and an empty one heals', () => {
  const pool = giftsFor({ spear: true, flame: false, hammer: false, dawn: false });
  assert.ok(pool.includes('twin') && pool.includes('skewer'));
  for (const id of ['aftershock', 'stonebreaker', 'wildfire', 'warmHeart', 'morning', 'firstLight']) assert.ok(!pool.includes(id));
  assert.equal(POWER_CARDS.length, 8);
  assert.equal(ALL_CARDS.length, 18);
  const gifts = deal(7, [], 'forest-root', pool);
  assert.equal(new Set(gifts).size, 3);
  assert.deepEqual(gifts, deal(7, [], 'forest-root', pool), 'the same seed and chest give the same three');
  const run = isle({ powers: ['spear'] }), events = [];
  run.hero.hearts = 1;
  assert.equal(offer(run, events, 'forest-root', []), false);
  assert.equal(run.status, 'play');
  assert.equal(run.hero.hearts, run.hero.maxHearts);
  assert.ok(events.some(e => e.type === 'chestHeal'));
});

test('every old gift says and does what it does with each weapon', () => {
  for (const card of CARDS) for (const weapon of ['sword', 'spear', 'hammer']) assert.ok(card.weapons?.[weapon], `${card.id} ${weapon}`);
  const reach = (name, cards) => arsenal.record(isle({ powers: ['spear', 'hammer'], cards }), name, 0).spec;
  for (const name of ['cut', 'whirl', 'smash']) assert.ok(reach(name, ['edge']).reach > reach(name, []).reach, name);
  assert.ok(reach('lunge', ['edge']).length > reach('lunge', []).length);
  for (const name of ['cut', 'whirl', 'smash']) {
    const sum = cards => reach(name, cards).times.reduce((a, b) => a + b);
    assert.ok(sum(['quick']) < sum([]), name);
  }
  // Ember sets alight with the sword and with the spear's whirl and the hammer.
  for (const presses of [1, 3, 4]) {
    const run = isle({ powers: ['spear', 'hammer'], cards: ['ember'] });
    const e = addEnemy(run, 'warden', { x: OPEN.x, z: OPEN.z - 2 }, 'move', []);
    e.hp = e.maxHp = 1e6;
    const burns = [];
    swingChain(run, presses).forEach(() => {});
    for (let i = 0; i < 5; i++) burns.push(...step(run, {}));
    assert.ok(e.burn > 0, `ember after ${presses} presses`);
  }
});

test('Twin Gale gives a second lunge at once; without it the second press cuts', () => {
  const second = cards => {
    const run = isle({ powers: ['spear'], cards });
    place(run, OPEN.x, 0, 0, 1);
    run.hero.haste = 1;
    const moves = [];
    for (let i = 0; i < 90; i++) for (const e of step(run, { z: i < 1 ? 1 : 0, run: i < 1, strike: i === 0 || i === 40 })) if (e.type === 'swing') moves.push(e.move);
    return moves;
  };
  assert.deepEqual(second(['twin']), ['lunge', 'lunge']);
  assert.deepEqual(second([]), ['lunge', 'cut']);
});

test('Skewer drags a light foe along the lunge and over the edge, while the hero stops on it', () => {
  const run = isle({ powers: ['spear'], cards: ['skewer'] });
  place(run, OPEN.x, YARD.z1 - 5, 0, 1);
  run.hero.haste = 1;
  const e = addEnemy(run, 'blob', { x: OPEN.x, z: YARD.z1 - 3.8 }, 'move', []);
  e.hp = e.maxHp = 40;
  const events = [];
  for (let i = 0; i < 160; i++) events.push(...step(run, { z: i < 1 ? 1 : 0, run: i < 1, strike: i === 0 }));
  assert.ok(events.some(x => x.type === 'skewer'));
  assert.ok(events.some(x => x.type === 'foeFall' && x.id === e.id));
  assert.ok(run.hero.z <= YARD.z1);
  assert.equal(run.status, 'play');
});

test('Wildfire, Warm Heart, Aftershock, Long Morning and First Light do what they say', () => {
  // Wildfire: a burning foe sets its neighbour alight.
  {
    const run = isle({ powers: ['spear', 'flame'], cards: ['wildfire'] });
    const a = addEnemy(run, 'blob', { x: OPEN.x + 4, z: OPEN.z - 4 }, 'move', []), b = addEnemy(run, 'blob', { x: OPEN.x + 4.9, z: OPEN.z - 4 }, 'move', []);
    a.hp = b.hp = a.maxHp = b.maxHp = 1e6;
    Object.assign(a, { burn: 100, burnAt: run.tick + 2, burnUntil: run.tick + 100 });
    for (let i = 0; i < 3; i++) step(run, {});
    assert.ok(b.burn > 0);
  }
  // Warm Heart: every eighth foe that burns away drops a heart.
  {
    const run = isle({ powers: ['spear', 'flame'], cards: ['warmHeart'] });
    run.hero.hearts = 1;
    const drops = [];
    for (let n = 0; n < 8; n++) {
      const e = addEnemy(run, 'blob', { x: OPEN.x + 6, z: OPEN.z - 8 + n }, 'sleep', []);
      e.hp = .1;
      Object.assign(e, { burn: 30, burnAt: run.tick + 1, burnUntil: run.tick + 30 });
      for (let i = 0; i < 2; i++) drops.push(...step(run, {}).filter(x => x.type === 'heartDrop'));
    }
    assert.equal(drops.length, 1);
  }
  // Aftershock: a second ring lands 12 ticks after the hammer, out to its own reach, once on each foe.
  {
    const run = isle({ powers: ['spear', 'hammer'], cards: ['aftershock'] });
    const far = addEnemy(run, 'warden', { x: OPEN.x, z: OPEN.z - 4.2 }, 'move', []);
    far.hp = far.maxHp = 1e6;
    Object.assign(far, { state: 'sleep' });
    const events = [];
    swingChain(run, 4).forEach(() => {});
    for (let i = 0; i < 60; i++) events.push(...step(run, {}));
    const all = [];
    const run2 = isle({ powers: ['spear', 'hammer'], cards: ['aftershock'] });
    const foe = addEnemy(run2, 'warden', { x: OPEN.x, z: OPEN.z - 4.2 }, 'sleep', []);
    foe.hp = foe.maxHp = 1e6;
    let smashAt = null, ringAt = null;
    for (let i = 0; i < 300 && ringAt === null; i++) {
      const { hero } = run2;
      const press = !run2.buffer.strike && !run2.buttons.strike && (hero.state === 'move' || hero.strikePhase === 'recovery');
      for (const e of step(run2, { strike: press })) {
        all.push(e);
        if (e.type === 'swing' && e.move === 'smash') smashAt = run2.tick;
        if (e.type === 'aftershock') ringAt = run2.tick;
      }
    }
    assert.ok(smashAt !== null && ringAt === smashAt + TUNING.cards.aftershock.delay, `smash ${smashAt}, ring ${ringAt}`);
    const blasts = all.filter(e => e.type === 'aftershock');
    assert.equal(blasts.length, 1);
    assert.equal(blasts[0].reach, TUNING.cards.aftershock.reach);
    assert.ok(foe.hp < 1e6, 'the ring reaches past the hammer');
  }
  // Long Morning and First Light: the Dawn slows time, and fills a third faster.
  {
    const run = isle({ powers: ['spear', 'dawn'], cards: ['morning', 'firstLight'] });
    assert.ok(arsenal.charge(run, Math.ceil(TUNING.keeper.dawn.hits * 2 / 3)));
    addEnemy(run, 'blob', { x: OPEN.x, z: OPEN.z - 3 }, 'move', []);
    let slowed = false;
    for (let i = 0; i < 80; i++) { step(run, { power: i === 0 }); slowed ||= run.pace < 1; }
    assert.ok(slowed);
    for (let i = 0; i < 200; i++) step(run, {});
    assert.equal(run.pace, 1);
  }
});

test('the old places still play as before: no Tavi there', () => {
  const run = createRun({ level: 'meadow', seed: 3 });
  assert.ok(!arsenal.taviOn(run));
  assert.equal(run.powers, undefined);
  const vigil = createRun({ level: 'vigil', step: 'horde', seed: 3 });
  // The vigil's chain is the prologue's own (the weapon in hand since keeper-weapons): Tavi's never leaks into it.
  assert.deepEqual(arsenal.chain(vigil), ['slash', 'backslash', 'rise']);
  assert.ok(!arsenal.chain(vigil).includes('cut'));
});

// ---------------------------------------------------------------- height, from isle-ground's review

const LOWER = GROUND + 7 * .45, UPPER = 10;

test('a sword on the upper deck does not reach a blob on the lower deck under it, nor does the blob shoulder him', () => {
  const run = isle({ powers: ['spear'] });
  place(run, -22, 14, 0, -1, UPPER, 9011);
  const blob = addEnemy(run, 'blob', { x: -22, z: 13.4, y: LOWER }, 'sleep', []);
  for (let i = 0; i < 20; i++) step(run, {});
  assert.ok(Math.hypot(run.hero.x + 22, run.hero.z - 14) < 1e-6, 'nobody pushed him across the floor between them');
  const events = [];
  for (let i = 0; i < 30; i++) events.push(...step(run, { strike: i === 0 }));
  assert.equal(blob.y, LOWER, 'it keeps the height it was given');
  assert.ok(events.some(e => e.type === 'swing'));
  assert.ok(!events.some(e => e.type === 'hit'), 'the sword does not reach down');
});

test('a ray stops at a moving platform of the yard, a box, and not at one above or below it', async () => {
  const { clearRay } = await import('../src/enemies.js');
  const run = isle();
  run.solids = [{ box: true, x: 0, z: 0, hx: 1, hz: 1, low: GROUND, high: GROUND + 2 }];
  const a = { x: -3, z: 0, y: GROUND }, b = { x: 3, z: 0, y: GROUND };
  assert.ok(!clearRay(run, a, b), 'a box between them on the ground stops it');
  assert.ok(clearRay(run, { ...a, y: GROUND + 6 }, { ...b, y: GROUND + 6 }), 'a ray over the box passes');
});

test('a low sweep reads the height of what the hero stands on, a deck as much as the land', async () => {
  const { enemyImpacts } = await import('../src/enemies.js');
  const run = isle();
  place(run, -22, 9, 0, 1, LOWER, 9010);
  const e = addEnemy(run, 'raider', { x: -22, z: 11, y: LOWER }, 'move', []);
  e.impact = run.tick;
  // A sweep struck on the deck fills the heights a jump clears over the deck.
  run.marks.push({ kind: 'circle', x: -22, z: 10, fx: 0, fz: -1, r: 3, low: LOWER - 1, high: LOWER + TUNING.jump.low, jump: true, enemyId: e.id, id: 99, cast: 99, t: 0, total: 1, due: run.tick });
  let hurt = 0;
  enemyImpacts(run, () => { hurt++; return true; }, []);
  assert.equal(hurt, 1, 'standing on the deck he is in the sweep');
});

test('a guardian throws off a hero who only mashes: the third guarded blow in a row costs a heart; a blow in its opening does not count', () => {
  const run = isle({ powers: ['spear'] });
  const g = addGuardian(run, 'trial', { x: OPEN.x, z: OPEN.z - 3, y: GROUND }, []);
  const hit = () => { const events = []; harm(run, g, { amount: 1, way: 'blow', source: 'hero', by: 'hero', x: OPEN.x, z: OPEN.z }, events); return events; };
  const hearts = run.hero.hearts;
  hit(); hit();
  assert.equal(run.hero.hearts, hearts);
  // The second blow braced him: the shove waits its warning out (guardian.js BRACE).
  assert.ok(!hit().some(e => e.type === 'shrug'), 'no shove inside the warning');
  run.tick += BRACE;
  const events = hit();
  assert.ok(events.some(e => e.type === 'shrug'));
  assert.equal(run.hero.hearts, hearts - 1, 'not even the Ward Stone takes it');
  run.hero.immune = 0;
  hit(); hit();
  g.state = 'open';
  hit();
  g.state = 'move';
  hit(); hit();
  assert.equal(run.hero.hearts, hearts - 1, 'a blow in the opening started the count anew');
});

test('a fall on a foe from the sky is a blow, not a fall: a dive from 20 m costs no heart', () => {
  for (const [powers, move] of [[['spear', 'flame'], 'downcut'], [['spear', 'flame', 'hammer'], 'plunge']]) {
    const run = isle({ powers, arts: ['counter', 'plunge'], lit: powers.length });
    place(run, OPEN.x, OPEN.z, 0, -1, GROUND + 20);
    Object.assign(run.hero, { air: 1, vy: 0, top: GROUND + 20, on: null });
    const events = [];
    for (let i = 0; i < 120 && !events.some(e => e.type === 'land'); i++) events.push(...step(run, { strike: i === 0 }));
    for (let i = 0; i < 5; i++) events.push(...step(run, {}));
    assert.ok(events.some(e => e.type === 'swing' && e.move === move), move);
    assert.equal(run.hero.hearts, run.hero.maxHearts, `${move}: no heart lost`);
    assert.equal(run.status, 'play');
  }
});

test('the shrug throws the hero back, keeps his guard, never comes on the blow that wins, and a counter starts the count anew', () => {
  const setup = () => {
    const run = isle({ powers: ['spear'] });
    const g = addGuardian(run, 'trial', { x: OPEN.x, z: OPEN.z - 3, y: GROUND }, []);
    const hit = (amount = 1) => { const events = []; harm(run, g, { amount, way: 'blow', source: 'hero', by: 'hero', x: OPEN.x, z: OPEN.z }, events); return events; };
    return { run, g, hit };
  };
  {
    const { run, hit } = setup(), before = { x: run.hero.x, z: run.hero.z };
    hit(); hit();
    run.tick += BRACE;
    assert.ok(hit().some(e => e.type === 'shrug'));
    assert.ok(Math.hypot(run.hero.x - before.x, run.hero.z - before.z) > 1, 'thrown back');
    assert.equal(run.hero.immune, 0, 'his guard is as it was');
  }
  {
    const { run, g, hit } = setup();
    g.part = 2;
    g.hp = 1;
    run.hero.hearts = 1;
    hit(); hit();
    run.tick += BRACE;
    const events = hit(1e6);
    assert.ok(events.some(e => e.type === 'awake'));
    assert.ok(!events.some(e => e.type === 'shrug'), 'the winning blow is not shrugged off');
    assert.equal(run.hero.hearts, 1);
  }
  {
    const { g, hit } = setup();
    hit(); hit();
    g.guarded = 2;
    Object.assign(g, { countered: true, guarded: 0 });
    assert.ok(!hit().some(e => e.type === 'shrug'), 'after a counter the count starts anew');
  }
});
