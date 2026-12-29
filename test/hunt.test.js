// The hunt of the King's hand (isle-hunt, src/hunt.js) on the real isle: after memory 2 in the forest, from the hall
// on the way back, to the circle of light round the Hearth's fire.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRun, step } from '../src/sim.js';
import { LEVELS } from '../src/levels/index.js';
import { HUNT_FROM, inCircle } from '../src/hunt.js';
import { huntBot } from '../src/lab/hunt.js';
import { hushOf, keepIsle, mayLight } from '../src/story.js';
import { nameFall } from '../src/app/book.js';
import { TUNING } from '../src/tuning.js';

const isle = LEVELS.isle, T = TUNING.hunt;
const LINE = HUNT_FROM.forest.line;

/** Memory 2 over in the forest: the hunt owed, Tavi in the hall a little before (or past) its line. */
function pending(seed = 1, { past = false, y: up = 0, field = false } = {}) {
  const run = createRun({ level: 'isle', seed });
  run.lit = ['meadow', 'forest'];
  Object.assign(run.powers, { spear: true, flame: true });
  Object.assign(run.arts, { counter: true, plunge: true });
  for (const p of run.lit) (run.parts[p] ??= { step: null, stepTick: 0, story: {}, gates: {}, anchor: null }).done = true;
  Object.assign(run.tale, { phase: 'isle', memory: null, hunt: 'pending', huntFrom: 'forest' });
  // `field`: out on the Hearth's open ground west of the village, where the hunt is begun by leaving the forest.
  const at = field ? { x: -60, z: -212 } : { x: past ? LINE.x + 1 : -127, z: -204 }, ground = isle.floor(at.x, at.z, 300, run).y, y = ground + up;
  Object.assign(run.hero, { x: at.x, z: at.z, y, px: at.x, pz: at.z, py: y, top: y, fx: 1, fz: 0, air: up ? 10 : 0, vy: 0,
    safe: { x: at.x, z: at.z, y: ground, support: 0 } });
  isle.goTo(run, field ? 'hearth' : 'forest', []);
  return run;
}

function play(run, bot, limit = 120 * 60, until = () => false) {
  const seen = [];
  for (let t = 0; t < limit && run.tale.hunt !== 'done' && !until(run, seen); t++) {
    const ev = step(run, bot(run));
    for (const e of ev) seen.push({ ...e, at: run.tick });
  }
  return seen;
}

test('the hunt begins at its line on the way back, in the hall, with no word of Flick\'s banter while it runs', () => {
  const run = pending();
  const seen = play(run, huntBot('walker'), 60 * 3);
  const begin = seen.find(e => e.type === 'hunt' && e.state === 'active');
  assert.ok(begin, 'begun');
  assert.equal(run.part, 'forest', 'inside the place, before its edge');
  assert.ok(seen.some(e => e.type === 'say' && e.line === 'huntWho'), 'the King asks who lights his fires');
  assert.equal(hushOf(run), 'hunt');
  assert.equal(mayLight(run, 'cave'), false, 'the third bowl waits: "Not while he\'s looking."');
});

test('a runner who turns or rolls on the reach gets away from the forest at the first try; the circle ends it', () => {
  for (const seed of [1, 2, 3]) {
    const run = pending(seed);
    const seen = play(run, huntBot('walker'));
    assert.equal(run.tale.hunt, 'done', `seed ${seed}`);
    assert.ok(!seen.some(e => e.type === 'hunt' && e.state === 'caught'), `never caught (seed ${seed})`);
    assert.ok(seen.some(e => e.type === 'hunt' && e.state === 'reach'), 'it did reach for him');
    assert.ok(inCircle(run));
    assert.ok(seen.some(e => e.type === 'say' && e.line === 'huntCarry'));
    assert.ok(seen.some(e => e.type === 'save' && e.why === 'hunt'));
  }
});

test('who stands is caught by the hand, the book names it, and he runs again from the way in under 3 s', () => {
  const run = pending(1, { past: true });
  const seen = play(run, huntBot('idle'), 30 * 60, (r, s) => s.some(e => e.type === 'hunt' && e.state === 'again'));
  const caught = seen.find(e => e.type === 'hunt' && e.state === 'caught');
  assert.ok(caught, 'caught');
  assert.ok(caught.at < 12 * 60, `soon (${(caught.at / 60).toFixed(1)} s)`);
  const down = seen.find(e => e.type === 'down');
  assert.deepEqual([down.way, down.by], ['blow', 'hand']);
  assert.equal(nameFall({ way: down.way, by: down.by, run }), 'hand', 'The Hand: "I stood in its shadow."');
  const again = seen.find(e => e.type === 'hunt' && e.state === 'again');
  assert.ok(again.at - caught.at < 3 * 60, `running again after ${again.at - caught.at} ticks`);
  assert.equal(run.status, 'play');
  const start = HUNT_FROM.forest.points[0];
  assert.ok(Math.hypot(run.hero.x - start.x, run.hero.z - start.z) < .01, 'at the start of the way');
  assert.equal(run.hero.hearts, run.hero.maxHearts);
});

test('caught after he has passed the forest\'s edge, he runs again from the edge', () => {
  // Out on the field, past the forest's edge: a catch there runs again from the edge.
  const run = pending(2, { field: true });
  const seen = play(run, huntBot('idle'), 180 * 60, (r, s) => s.some(e => e.type === 'hunt' && e.state === 'again' && Math.hypot(e.x - HUNT_FROM.forest.points[1].x, e.z - HUNT_FROM.forest.points[1].z) < .01));
  const agains = seen.filter(e => e.type === 'hunt' && e.state === 'again');
  assert.ok(agains.length >= 1, 'caught at least once');
  const edge = HUNT_FROM.forest.points[1];
  assert.ok(agains.some(e => Math.hypot(e.x - edge.x, e.z - edge.z) < .01), 'from the edge once he passed it');
});

test('the hand is never nearer than 6 m but in its reach and where it lands', () => {
  const run = pending(3), bot = huntBot('runner');
  let least = Infinity;
  for (let t = 0; t < 120 * 60 && run.tale.hunt !== 'done'; t++) {
    step(run, bot(run));
    const h = run.hunt;
    if (h && run.status === 'play' && ['stalk', 'lift', 'rise', 'dark'].includes(h.phase)) least = Math.min(least, Math.hypot(h.hand.x - run.hero.x, h.hand.z - run.hero.z));
  }
  assert.ok(least >= T.near - 1e-6, `least ${least.toFixed(2)} m`);
});

test('leaving in the air, he is struck down to the ground first, unhurt, and the hunt runs on the ground', () => {
  const run = pending(1, { past: true, y: 14 });
  run.hero.cloak = 1;
  const seen = play(run, () => ({ x: 1, z: 0, jumpHeld: true }), 8 * 60, r => r.hunt?.phase === 'stalk' && !r.hero.air);
  assert.ok(seen.some(e => e.type === 'hunt' && e.state === 'beat'), 'beaten down');
  assert.equal(run.hero.air, 0);
  assert.equal(run.hero.hearts, run.hero.maxHearts, 'no fall harm');
  assert.ok(!seen.some(e => e.type === 'down'));
});

test('what he broke behind him holds the hand: a felled thing, wood in pieces, fire; each once an attempt, and seen', () => {
  const held = {};
  for (const kind of ['heavy', 'wood', 'fire']) {
    const run = pending(1, { field: true });
    // Until it stalks; then the thing lies between it and him.
    for (let t = 0; t < 10 * 60 && run.hunt?.phase !== 'stalk'; t++) step(run, {});
    const hand = run.hunt.hand, hero = run.hero;
    run.hunt.snags.push({ kind, x: hand.x + (hero.x - hand.x) * .3, z: hand.z + (hero.z - hand.z) * .3, r: 1, used: false, until: run.tick + 600 });
    // He walks on; the hand follows over it.
    const seen = [];
    for (let t = 0; t < 300; t++) seen.push(...step(run, { x: 1, z: 0 }));
    const snag = seen.find(e => e.type === 'snag');
    assert.ok(snag, kind);
    assert.equal(snag.kind, kind);
    held[kind] = snag.ticks;
    assert.equal(seen.filter(e => e.type === 'snag').length, 1, 'once');
  }
  assert.deepEqual(held, T.snag);
});

test('the Ward saves once in an attempt, and is seen: the hand burns and draws back; the next touch catches', () => {
  const run = pending(1, { past: true });
  run.cards.push('ward');
  const seen = play(run, huntBot('idle'), 40 * 60, (r, s) => s.some(e => e.type === 'hunt' && e.state === 'caught'));
  const burnt = seen.find(e => e.type === 'hunt' && e.state === 'burnt' && e.by === 'ward');
  assert.ok(burnt, 'the ward burns the hand');
  assert.ok(seen.some(e => e.type === 'ward'));
  const caught = seen.find(e => e.type === 'hunt' && e.state === 'caught');
  assert.ok(caught && caught.at > burnt.at + T.recoil, 'caught after its recoil');
});

test('the hunt survives a reload and starts again at its start; once over, it never comes again', () => {
  const run = pending();
  play(run, huntBot('walker'), 60 * 8);
  assert.equal(run.tale.hunt, 'active');
  const back = createRun({ level: 'isle', seed: 1, checkpoint: JSON.parse(JSON.stringify(keepIsle(run))) });
  assert.equal(back.tale.hunt, 'active');
  const seen = step(back, {});
  const start = HUNT_FROM.forest.points[0];
  assert.ok(seen.some(e => e.type === 'hunt' && e.state === 'again'));
  assert.ok(Math.hypot(back.hero.x - start.x, back.hero.z - start.z) < .01, 'at the start');
  assert.equal(back.part, 'forest');
  play(back, huntBot('walker'));
  assert.equal(back.tale.hunt, 'done');
  // Over: walking back into the forest and out again begins nothing.
  const after = [];
  for (let t = 0; t < 600; t++) after.push(...step(back, { x: -1, z: 0, run: true }));
  assert.ok(!after.some(e => e.type === 'hunt' && (e.state === 'active' || e.state === 'begin')));
  assert.equal(back.tale.hunt, 'done');
  assert.equal(mayLight(back, 'cave'), true);
});

/** Walks east (or runs) until the hand's reach glows; then from tick `at` of its glow does `act`; gives the touch's outcome. */
function reachOutcome(seed, act, at, { which = 1, fast = false } = {}) {
  const run = pending(seed, { field: true });
  let seen = 0, glowAt = null;
  const straight = { x: 1, z: 0, run: fast };
  for (let t = 0; t < 40 * 60; t++) {
    const h = run.hunt;
    if (h?.phase === 'reach' && h.t === 0 && glowAt === null) { seen++; if (seen === which) glowAt = run.tick; }
    let input = straight;
    if (glowAt !== null && run.tick - glowAt >= at) input = act === 'roll' && run.tick - glowAt === at ? { ...turn45, dash: true } : act === 'turn' ? turn45 : straight;
    const ev = step(run, input);
    if (ev.some(e => e.type === 'hunt' && e.state === 'caught')) return glowAt !== null ? 'caught' : 'early';
    if (glowAt !== null && run.tick - glowAt > T.reach + 2) return 'safe';
  }
  return 'none';
}
const turn45 = { x: Math.SQRT1_2, z: Math.SQRT1_2 };

test('fair to the eye: from the first glow to the touch a roll or a 45 degree turn always saves; a straight walk is caught, full haste runs out of it', () => {
  for (const which of [1, 2]) {
    for (const at of [0, 8, 16, 24, 32, 38]) {
      assert.equal(reachOutcome(1, 'roll', at, { which }), 'safe', `roll at ${at} of reach ${which}`);
      assert.equal(reachOutcome(1, 'turn', at, { which }), 'safe', `turn at ${at} of reach ${which}`);
    }
  }
  // Walking straight on, the second reach (aimed 40 % along his line) catches him.
  assert.equal(reachOutcome(1, 'none', 0, { which: 2 }), 'caught');
  // Running straight on at full haste across its line carries him out of the palm (the aim leads him 40 % only).
  assert.equal(reachOutcome(2, 'none', 0, { which: 2, fast: true }), 'safe');
});

test('the first reach of the first attempt aims where he is (a lesson), the later ones where he goes', () => {
  const run = pending(1, { field: true });
  const aims = [];
  for (let t = 0; t < 30 * 60 && aims.length < 2; t++) {
    step(run, { x: 1, z: 0 });
    const h = run.hunt;
    if (h?.phase === 'reach' && h.t === T.lock) aims.push(Math.hypot(h.aim.x - run.hero.x, h.aim.z - run.hero.z));
  }
  assert.ok(aims[0] < 1e-6, `first: ${aims[0]}`);
  assert.ok(aims[1] > .5, `second: ${aims[1]}`);
});

test('the small foes flee while it runs: none strikes, the touch sweeps one up, and at the circle they are gone', async () => {
  const { addEnemy } = await import('../src/enemies.js');
  const run = pending(1);
  // Two thornlings in the bank, awake, by him.
  for (const [dx, dz] of [[3, 2], [4, -1]]) addEnemy(run, 'thornling', { x: run.hero.x + dx, z: run.hero.z + dz, y: run.hero.y }, 'move', []);
  const bot = huntBot('walker'), seen = [];
  for (let t = 0; t < 120 * 60 && run.tale.hunt !== 'done'; t++) {
    const ev = step(run, bot(run));
    seen.push(...ev);
    if (run.tale.hunt === 'active') for (const e of run.enemies) if (!e.guardian && e.hp > 0) assert.ok(e.fleeing, `foe ${e.id} flees`);
  }
  assert.equal(run.tale.hunt, 'done');
  assert.ok(seen.some(e => e.type === 'flee'), 'there were foes to flee');
  const fromFoes = seen.filter(e => e.type === 'hurt' && e.by !== 'hand');
  assert.equal(fromFoes.length, 0, 'no foe hurt him');
  assert.ok(!run.enemies.some(e => e.fleeing), 'gone at the circle');
});

test('the hunt\'s yard: one cut of the rope drops the logs across the way, and the hand that comes there is held by them', async () => {
  const { HUNT_THINGS } = await import('../src/levels/isle/hunt-things.js');
  const rope = HUNT_THINGS.find(t => t.kind === 'rope'), load = HUNT_THINGS.find(t => t.kind === 'load');
  // From the field west of the yard, the hand behind him; no flame, so his blow cuts the rope at once.
  const run = pending(1, { field: true });
  run.powers.flame = false;
  const seen = [];
  const near = () => Math.hypot(run.hero.x - rope.x, run.hero.z - (rope.z + 1.1));
  for (let t = 0; t < 20 * 60 && near() > .4; t++) {
    const dx = rope.x - run.hero.x, dz = rope.z + 1.1 - run.hero.z, d = Math.hypot(dx, dz) || 1;
    seen.push(...step(run, { x: dx / d, z: dz / d }));
  }
  Object.assign(run.hero, { fx: 0, fz: -1 });
  for (let t = 0; t < 40; t++) seen.push(...step(run, { x: 0, z: 0, strike: t === 2 }));
  assert.ok(seen.some(e => e.type === 'thud' && e.kind === 'load'), 'the logs fell');
  assert.ok(run.hunt.snags.some(s => s.kind === 'heavy' && Math.hypot(s.x - load.x, s.z - load.z) < .5), 'they lie where they fell');
  const bot = huntBot('walker');
  for (let t = 0; t < 30 * 60 && run.tale.hunt === 'active' && !seen.some(e => e.type === 'snag' && e.kind === 'heavy'); t++) seen.push(...step(run, bot(run)));
  assert.ok(seen.some(e => e.type === 'snag' && e.kind === 'heavy'), `held by the logs (${seen.filter(e => e.type === 'snag').map(e => e.kind)})`);
});
test('a quiet mercy: whoever only runs along the road is caught at most twice on a leg and reaches the circle, from every way in', () => {
  for (const start of [{}, { field: true }]) {
    for (const seed of [1, 2]) {
      const run = pending(seed, start);
      const seen = play(run, huntBot('runner'), 180 * 60);
      const caught = seen.filter(e => e.type === 'hunt' && e.state === 'caught').length;
      assert.equal(run.tale.hunt, 'done', `${JSON.stringify(start)} seed ${seed}: reached the circle`);
      assert.ok(caught <= 4, `${JSON.stringify(start)} seed ${seed}: caught ${caught} times`);
    }
  }
});

test('struck down over the forest\'s closed wood, he is led back to his safe place, not onto the wood', async () => {
  const { outside } = await import('../src/levels/isle/forest/rooms.js');
  const run = pending(1, { past: true });
  // Find a point of closed wood near him, and put him high over it, gliding.
  let wood = null;
  for (let r = 6; r < 40 && !wood; r += 2) for (let a = 0; a < 6.28 && !wood; a += .3) {
    const x = run.hero.x + Math.cos(a) * r, z = run.hero.z + Math.sin(a) * r;
    if (outside(x, z) > 2) wood = { x, z };
  }
  assert.ok(wood, 'closed wood nearby');
  // Past the dark (the beat waits for the hand to be down from the eye).
  for (let t = 0; t < 30 * 60 && run.hunt?.phase !== 'stalk'; t++) step(run, {});
  Object.assign(run.hero, { x: wood.x, z: wood.z, px: wood.x, pz: wood.z, y: run.hero.y + 20, py: run.hero.y + 20, air: 60, vy: 0, cloak: 1 });
  const seen = [];
  for (let t = 0; t < 120 && !seen.some(e => e.type === 'land'); t++) seen.push(...step(run, { jumpHeld: true }));
  assert.ok(seen.some(e => e.type === 'hunt' && e.state === 'beat'));
  assert.ok(outside(run.hero.x, run.hero.z) <= 0, `stands at ${run.hero.x.toFixed(1)}, ${run.hero.z.toFixed(1)}`);
});
