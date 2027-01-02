// The fight in the trench (isle-shore plan section 6): Mother Tide between the walls of water. It begins when
// he comes down into the trench; it is forgotten whole if he leaves the shore or the trench before she wakes (rule 3).
// The walls are the sea standing either side: the trench's own sides hold him in the rules (the reef 4 m over it to the
// west, the rock to the east), so running into one pushes him back with a splash and costs nothing; the danger is she.
import { beginLift, ride, SUMMIT } from './lift.js';
import { mouthStep } from './mouth.js';
import { standAgain } from '../../../toys.js';
import { CENTER, CLOSE, HALF, inset, squeeze } from './narrow.js';
import { addGuardian, woken } from '../../../guardian.js';
import { FIELD, LESSON, clearCross, tideAfter, tideGuardian, tideOf } from './tide-guardian.js';

const inTrench = h => h.x >= FIELD.west && h.x <= FIELD.east && h.z >= FIELD.z0 && h.z <= FIELD.z1 && h.y < FIELD.y + 1.5;
/** How near a wall's face a step into it splashes, and how often. */
const SPLASH = { near: .45, every: 30 };

export function retryTide(run, events) {
  const f = run.story.fight;
  if (f?.state === 'won') { delete f.lift; return; }
  if (!f?.reached) return;
  tideGuardian();
  const { x, z } = CENTER, y = FIELD.y;
  Object.assign(run.hero, { x, y, z, px: x, py: y, pz: z, fx: 0, fz: -1, vy: 0, air: 0, on: 0, top: y,
    safe: { x, y, z, support: 0 }, warp: run.tick });
  const e = addGuardian(run, 'tide', { x: x - HALF - FIELD.deep, y, z }, events);
  Object.assign(e, { hp: e.maxHp * (2 / 3), part: 1, calm: run.tick + 60 });
  tideOf(e).stalked = 0;
  Object.assign(f, { state: 'on', id: e.id, part: e.part, pearls: [], closed: 1, splashAt: -1e9, tries: f.tries + 1 });
  standAgain(run, 'tide');
  events.push({ type: 'tideFight', state: 'on', id: e.id, retry: true });
}

export function forgetTide(run) {
  const f = run.story.fight;
  if (f?.state !== 'on') return;
  Object.assign(f, { state: 'idle', id: null, part: 0, reached: false, closed: 0, pearls: [] });
  standAgain(run, 'tide');
}

/** One tick of the fight: it begins, her own rule after the engine's, the walls' splash, its end. */
export function fightStep(run, events) {
  const s = run.story, { hero } = run;
  tideGuardian();
  s.fight ??= { state: 'idle', id: null, splashAt: -1e9, tries: 0 };
  const f = s.fight, her = run.enemies.find(e => e.id === f.id);
  if (f.state === 'idle') {
    if (!inTrench(hero) || hero.air) return;
    const z = Math.min(FIELD.z1 - 1.5, Math.max(FIELD.z0 + 1.5, hero.z));
    const e = addGuardian(run, 'tide', { x: FIELD.west - FIELD.deep, z, y: FIELD.y }, events);
    // Her shadow comes along the wall first: the first move a second and a half after the fight begins.
    tideOf(e).stalked = 0;
    e.calm = run.tick + 90;
    // The first try teaches (LESSON); after a defeat she comes at her full pace: he knows her by then.
    f.tries = (f.tries ?? 0) + 1;
    e.lesson = f.tries === 1;
    Object.assign(f, { state: 'on', id: e.id, part: e.part });
    // Saved as it begins: a defeat comes back knowing it was tried (no lesson the second time).
    events.push({ type: 'tideFight', state: 'on', id: e.id }, { type: 'save', why: 'tideFight' });
    return;
  }
  if (f.state === 'won') {
    f.atBowl = hero.y >= SUMMIT.y - .5 && !run.lit.includes('shore');
    return ride(run, f, events);
  }
  if (f.state !== 'on') return;
  if (!her) { forgetTide(run); return; }
  // Hear the next part as the walls start moving. Both shifts pass
  // the same widths, and the guardian's counter changes at their end.
  f.part = her.part + (her.state === 'shift' ? 1 : 0);
  if (her.airy && (her.part !== 1 || her.move !== 'cross' || her.state !== 'tell')) delete her.airy;
  if (her.passHero && (her.part !== 2 || her.move !== 'burst' || her.state !== 'tell')) {
    her.passHero = false;
    her.lift = 0;
  }
  if (woken(her)) {
    her.fireWeak = false;
    beginLift(run, f, events);
    standAgain(run, 'tide');
    events.push({ type: 'tideFight', state: 'won', id: her.id }, { type: 'save', why: 'guardian' });
    return;
  }
  // Out of the trench before she wakes: the fight is forgotten, she sinks into the sea.
  if (!hero.air && hero.y > FIELD.y + 1.5 && (hero.x < FIELD.west || hero.x > FIELD.east || hero.z < FIELD.z0 || hero.z > FIELD.z1)) {
    run.enemies = run.enemies.filter(e => e !== her);
    run.marks = run.marks.filter(m => m.enemyId !== her.id);
    forgetTide(run);
    // Her blows still on their way go with her (the inspector: `withdraw` takes back a foe and its blows).
    events.push({ type: 'tideFight', state: 'gone' }, { type: 'withdraw', id: her.id });
    return;
  }
  if (her.state === 'shift') {
    if (!f.reached) {
      f.reached = true;
      events.push({ type: 'save', why: 'tideFight' });
    }
    const t = tideOf(her);
    t.out = false;
    delete her.hitParts;
    her.lesson = false;
    if (her.part === 1 && f.closed === 1) {
      // Let a blade lit at the brazier reach the first burst before its ten seconds run out.
      her.stateTicks = CLOSE / 2;
      standAgain(run, 'tide');
    }
    squeeze(run, f, her.part === 1 ? Math.max(0, 1 - (her.stateTick + 1) / her.stateTicks) : her.stateTick / CLOSE);
    Object.assign(her, { x: FIELD.west + inset(f) - FIELD.deep, y: FIELD.y, z: CENTER.z, last: null });
    t.side = -1;
    her.calm = run.tick + 60;
  } else if (her.part === 1) {
    const before = hero.x;
    squeeze(run, f, 1);
    if (hero.x !== before) clearCross(run, her);
  } else if (her.part === 2) mouthStep(run, her, f, events);
  // On the first try, after a hit on him she gives him a breath before her next move is fixed.
  if (her.lesson && events.some(ev => ev.type === 'hurt' && ev.by === 'guardian')) her.calm = Math.max(her.calm ?? 0, run.tick + LESSON.afterHit);
  tideAfter(run, her);
  // A step into a wall of water: it throws him back with a splash, no harm.
  const near = Math.min(hero.x - FIELD.west, FIELD.east - hero.x) - inset(f);
  if (near < SPLASH.near && run.tick - f.splashAt > SPLASH.every) {
    f.splashAt = run.tick;
    events.push({ type: 'splash', x: hero.x, z: hero.z, tideWall: true });
  }
}
