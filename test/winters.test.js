// Memory 2, "Four winters" (isle-hunt): begun by the story controller in the part of the second fire, played on the
// terrace in snow, the plunge learned on Orrin's shield, three keepers gone through the gate, back where Tavi stood.
// On an isle where every part is built (the lab's yard and Hearth, the other parts plain discs at sea) and the terrace.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRun, step } from '../src/sim.js';
import { LEVELS } from '../src/levels/index.js';
import { grounds } from '../src/levels/ground.js';
import { makeIsle } from '../src/levels/isle/make.js';
import { yardHearth, yardPart } from '../src/levels/isle/yard/index.js';
import { terrace } from '../src/levels/isle/terrace/index.js';
import { WINTER, KEEPERS, keeperAt } from '../src/levels/isle/terrace/winters.js';
import { keepIsle } from '../src/story.js';
import * as arsenal from '../src/arsenal.js';

const disc = (name, x, z) => ({
  name, bounds: { x0: x - 60, x1: x + 60, z0: z - 60, z1: z + 60 },
  land: (px, pz) => Math.hypot(px - x, pz - z) < 30 ? 2 : null, anchor: { x, z, y: 2, fx: 0, fz: -1 }
});
// The discs and the terrace go first: the yard's boxes reach to the world's end, and a point belongs to the first box.
const isle = makeIsle({ name: 'isle', first: 'yard', parts: [
  disc('meadow', -300, 140), disc('forest', -300, 300), disc('cave', -160, 300), disc('shore', -20, 300), disc('summit', 140, 300),
  terrace, yardPart, yardHearth
] });
LEVELS.isle = isle;
grounds.isle = isle;

const FOREST = { x: -297, z: 304, y: 2 };

/** A run that has just lit its second fire, the forest's, standing by it: memory 2 owed. */
function lit(seed = 3) {
  const run = createRun({ level: 'isle', seed });
  Object.assign(run.tale, { phase: 'isle' });
  run.lit = ['meadow', 'forest'];
  Object.assign(run.powers, { spear: true, flame: true });
  run.arts.counter = true;
  for (const p of run.lit) (run.parts[p] ??= { step: null, stepTick: 0, story: {}, gates: {}, anchor: null }).done = true;
  run.tale.memory = 2;
  Object.assign(run.hero, { ...FOREST, px: FOREST.x, pz: FOREST.z, py: FOREST.y, top: FOREST.y, fx: 1, fz: 0, safe: { ...FOREST, support: 0 } });
  isle.goTo(run, 'forest', []);
  return run;
}

/** A player of the lesson: walks to Orrin, then (`air`) jumps and strikes at the top, or (`ground`) strikes on the ground. */
function player(run, plan) {
  const s = run.story, h = run.hero, orrin = run.enemies.find(e => e.type === 'orrin');
  if (run.part !== 'terrace' || !orrin || s.phase !== 'lesson' || run.tick - s.at < 130) return { x: 0, z: 0 };
  const dx = orrin.x - h.x, dz = orrin.z - h.z, d = Math.hypot(dx, dz);
  const kind = plan[Math.min(plan.length - 1, s.hits + s.misses)];
  if (h.air) return { x: 0, z: 0, strike: kind !== 'none' && h.vy < 1 && !s.struck ? (s.struck = true) : false };
  s.struck = false;
  if (kind === 'none') return { x: 0, z: 0 };
  // Beside the shield, not on it: a fall that lands 3 m off.
  if (kind === 'far' && d < 2.8) return { x: -dx / d, z: -dz / d };
  if (kind === 'far' && d > 3.4) return { x: dx / d, z: dz / d };
  if (kind !== 'far' && d > 1) return { x: dx / d, z: dz / d };
  if (kind === 'ground') return { x: 0, z: 0, strike: run.tick % 40 === 0 };
  return { x: 0, z: 0, jump: run.tick % 50 === 0, jumpHeld: true };
}

function play(run, plan, { hold = false, limit = 90 * 60 } = {}) {
  const seen = [];
  for (let t = 0; t < limit && !seen.some(e => e.type === 'memory' && e.over); t++) {
    const input = hold && run.part === 'terrace' ? { x: 0, z: 0, powerHeld: true } : player(run, plan);
    seen.push(...step(run, input));
  }
  return seen;
}

test('memory 2 begins by itself in the part of the second fire, on calm ground, and young Halden knows the fall from the air', () => {
  const run = lit();
  Object.assign(run.hero, { y: 8, py: 8, top: 8, air: 8, vy: 0 });
  step(run, { x: 0, z: 0 });
  assert.notEqual(run.part, 'terrace', 'not while he is in the air');
  run.hero.air = 0;
  const events = [];
  for (let i = 0; i < 180 && run.part !== 'terrace'; i++) events.push(...step(run, { x: 0, z: 0 }));
  assert.equal(run.part, 'terrace');
  assert.ok(events.some(e => e.type === 'memory' && e.n === 2 && e.begun));
  assert.equal(run.story.n, 2);
  assert.equal(run.arts.plunge, false, 'the art is given at the end');
  assert.equal(arsenal.knows(run, 'plunge'), true, 'he learns it while he plays it');
  assert.equal(arsenal.choose(run, { air: true })?.name, 'downcut');
  assert.deepEqual(run.memoryBack.part, 'forest');
});

test('memory 2 played with misses teaches the plunge: Orrin answers each kind once, three keepers leave, back by the fire', () => {
  const run = lit();
  const seen = play(run, ['ground', 'far', 'air', 'air', 'air']);
  const said = seen.filter(e => e.type === 'say').map(e => e.line);
  for (const line of ['m2Above', 'm2Up', 'm2Good', 'm2Rule']) assert.ok(said.includes(line), line);
  assert.equal(said.filter(l => l === 'm2Up').length, 1, 'each answer once');
  assert.equal(seen.filter(e => e.type === 'shield' && e.hit).length >= 2, true, 'two falls on the shield');
  assert.ok(seen.some(e => e.type === 'gate' && e.state === 'shut'), 'the gate shuts behind the last keeper');
  assert.equal(seen.filter(e => e.type === 'bowl' && e.part === 'terrace').length, 4, 'Orrin lights the four bowls');
  const over = seen.find(e => e.type === 'memory' && e.over);
  assert.equal(over.skipped, false);
  assert.equal(run.arts.plunge, true);
  assert.equal(run.part, 'forest');
  assert.ok(Math.hypot(run.hero.x - FOREST.x, run.hero.z - FOREST.z) < .01, 'back where he stood');
  assert.equal(run.tale.memory, null);
  assert.equal(run.tale.hunt, 'pending');
  assert.equal(run.tale.huntFrom, 'forest');
  assert.equal(run.film, null);
  const t = (run.tick - 0) / 60;
  assert.ok(t < 75, `the memory lasts at most 75 s (${t.toFixed(1)} s)`);
});

test('memory 2 skipped gives the same art and the same tale; one who never lands it is shown, and it ends', () => {
  const played = lit(), skipped = lit(), idle = lit();
  play(played, ['air']);
  const seen = play(skipped, ['air'], { hold: true });
  assert.ok(seen.some(e => e.type === 'memory' && e.over && e.skipped));
  for (const run of [skipped]) {
    assert.deepEqual(run.arts, played.arts);
    assert.deepEqual([run.tale.hunt, run.tale.huntFrom, run.tale.memory], [played.tale.hunt, played.tale.huntFrom, played.tale.memory]);
    assert.equal(run.part, 'forest');
  }
  // Standing still: at 35 s Orrin shows it himself, and the memory is over well inside 75 s.
  const shown = play(idle, ['none']);
  assert.ok(shown.some(e => e.type === 'shield' && e.demo));
  assert.equal(idle.arts.plunge, true);
  assert.ok(idle.tick / 60 < 75, `${(idle.tick / 60).toFixed(1)} s`);
  assert.ok(WINTER.demo / 60 <= 35);
});

test('the keepers walk out through the gate one by one, the old woman last', () => {
  const run = lit();
  const out = new Set();
  for (let t = 0; t < 90 * 60 && run.part !== 'forest' || t < 2; t++) {
    step(run, player(run, ['air']));
    if (run.part !== 'terrace') break;
    KEEPERS.forEach((_, i) => { if (run.story.keepers[i].gone && !out.has(i)) out.add(i); });
    // Never two walking out at once before the first is gone, save the old woman waiting in the gate.
    const walking = run.story.keepers.filter(k => k.go && !k.gone).length;
    assert.ok(walking <= 2);
    if (run.story.keepers[0].walk !== null && !run.story.keepers[0].gone) assert.ok(keeperAt(run.story, 0));
  }
  assert.deepEqual([...out], [0, 1, 2], 'in order');
});

test('a save made in memory 2 reloads at the forest with the memory owed, and the controller begins it again', () => {
  const run = lit();
  for (let i = 0; i < 40; i++) step(run, { x: 0, z: 0 });
  assert.equal(run.part, 'terrace');
  const saved = JSON.parse(JSON.stringify(keepIsle(run)));
  assert.equal(saved.part, 'forest');
  assert.ok(Math.hypot(saved.parts.forest.anchor.x - FOREST.x, saved.parts.forest.anchor.z - FOREST.z) < .01);
  const back = createRun({ level: 'isle', seed: 3, checkpoint: saved });
  assert.equal(back.part, 'forest');
  assert.equal(back.tale.memory, 2);
  for (let i = 0; i < 5 && back.part !== 'terrace'; i++) step(back, { x: 0, z: 0 });
  assert.equal(back.part, 'terrace', 'begun again');
});

test('a memory with no scene yet (3 and 4) is skipped with its art, as before; 2 is not skipped any more', async () => {
  const { talePhase } = await import('../src/story.js');
  const run = lit();
  const events = [];
  talePhase(run, events);
  assert.equal(run.tale.memory === null && run.part !== 'terrace', false, 'memory 2 waits for its scene');
  run.lit = ['meadow', 'forest', 'cave'];
  Object.assign(run.tale, { memory: 3, hunt: 'done', huntFrom: 'forest' });
  run.powers.hammer = true;
  run.arts.plunge = true;
  const more = [];
  talePhase(run, more);
  assert.equal(run.tale.memory, null);
  assert.equal(run.arts.finish, true);
  assert.ok(more.some(e => e.type === 'art' && e.name === 'finish' && e.skipped));
});

test('one filter of lines, by reason: quiet after M3, then the hunt, then a film; the mend needs a real end of silence', async () => {
  const { hushOf, talePhase } = await import('../src/story.js');
  const run = lit();
  run.film = null;
  assert.equal(hushOf(run), null);
  run.film = 'memory';
  assert.equal(hushOf(run), 'film');
  run.tale.hunt = 'active';
  assert.equal(hushOf(run), 'hunt');
  run.tale.quietUntil = 10;
  assert.equal(hushOf(run), 'quiet');
  // With all powers held and no silence ever begun, the mend does not come.
  Object.assign(run.tale, { quietUntil: null, hunt: 'done', memory: null });
  run.film = 'memory';
  Object.assign(run.powers, { spear: true, flame: true, hammer: true, dawn: true });
  const events = [];
  talePhase(run, events);
  assert.ok(!events.some(e => e.type === 'say' && e.line === 'mend'));
  assert.equal(run.tale.mended, false);
});

test('the mend waits for a film to end (the Dawn as the fourth power) and comes once after it', async () => {
  const { talePhase } = await import('../src/story.js');
  const run = lit();
  Object.assign(run.tale, { memory: null, hunt: 'done', quietUntil: 0, mended: false });
  Object.assign(run.powers, { spear: true, flame: true, hammer: true, dawn: true });
  run.film = 'dawn';
  const during = [];
  talePhase(run, during);
  assert.ok(!during.some(e => e.type === 'say' && e.line === 'mend'), 'not in the film');
  run.film = null;
  const after = [], later = [];
  talePhase(run, after);
  talePhase(run, later);
  assert.equal(after.filter(e => e.type === 'say' && e.line === 'mend').length, 1);
  assert.ok(!later.some(e => e.type === 'say' && e.line === 'mend'), 'once');
});

test('the old woman stands in the gate a while before she goes, and the last picture stands 3 s after the fourth bowl', () => {
  const run = lit();
  let atGate = 0, fourth = null, over = null;
  for (let t = 0; t < 90 * 60 && over === null; t++) {
    const ev = step(run, player(run, ['air']));
    if (run.part === 'terrace' && run.story.atGate) atGate = run.story.atGate;
    for (const e of ev) {
      if (e.type === 'bowl' && e.part === 'terrace' && e.n === 4) fourth = run.tick;
      if (e.type === 'memory' && e.over) over = run.tick;
    }
  }
  assert.ok(atGate >= 150, `she stood ${atGate} ticks`);
  assert.ok(over - fourth >= 180, `held ${over - fourth} ticks`);
  assert.ok(over / 60 < 75);
});

test('three keepers stand by the gate at the start; each fall on the shield sends one, every fall counts, and each going is seen', () => {
  const run = lit();
  for (let i = 0; i < 180 && run.part !== 'terrace'; i++) step(run, { x: 0, z: 0 });
  assert.equal(run.part, 'terrace');
  assert.equal(run.story.keepers.filter(k => !k.gone && keeperAt(run.story, run.story.keepers.indexOf(k))).length, 3, 'three stand there');
  const sent = [], asked = [];
  for (let t = 0; t < 60 * 60 && run.part === 'terrace' && !run.story.keepers[2].go; t++) {
    const was = run.story.keepers.map(k => [k.go, k.asked]);
    step(run, player(run, ['air']));
    run.story.keepers.forEach((k, i) => {
      if (k.go && !was[i][0]) sent.push(i);
      if (k.asked && !was[i][1]) asked.push({ i, hits: run.story.hits });
    });
  }
  assert.deepEqual(sent, [0, 1, 2], 'in order');
  assert.deepEqual(asked.map(x => x.hits), [1, 2, 3], 'each fall asks one to go');
});

test('back from memory 1 or 2, about 8 s of calm: no banter, story lines still said; then the calm is over', async () => {
  const { hushOf, talePhase, CALM } = await import('../src/story.js');
  // Memory 2, played to its end.
  const run = lit();
  play(run, ['air']);
  assert.equal(run.part, 'forest');
  assert.equal(hushOf(run), 'calm');
  for (let i = 0; i < CALM + 2; i++) talePhase(run, []);
  assert.equal(hushOf(run), null);
  // Memory 1, ended as a skip.
  const first = createRun({ level: 'isle', seed: 2 });
  Object.assign(first.tale, { phase: 'isle', memory: 1 });
  first.lit = ['meadow'];
  first.powers.spear = true;
  const { endMemory } = await import('../src/story.js');
  endMemory(first, [], { skipped: true });
  assert.equal(hushOf(first), 'calm');
});
