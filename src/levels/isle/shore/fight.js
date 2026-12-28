// The fight in the trench (isle-shore plan section 6): Mother Tide between the walls of water, part 1. It begins when
// he comes down into the trench; it is forgotten whole if he leaves the shore or the trench before she wakes (rule 3).
// The walls are the sea standing either side: the trench's own sides hold him in the rules (the reef 4 m over it to the
// west, the rock to the east), so running into one pushes him back with a splash and costs nothing; the danger is she.
import { addGuardian, woken } from '../../../guardian.js';
import { FIELD, LESSON, tideAfter, tideGuardian, tideOf } from './tide-guardian.js';

const inTrench = h => h.x >= FIELD.west && h.x <= FIELD.east && h.z >= FIELD.z0 && h.z <= FIELD.z1 && h.y < FIELD.y + 1.5;
/** How near a wall's face a step into it splashes, and how often. */
const SPLASH = { near: .45, every: 30 };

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
    Object.assign(f, { state: 'on', id: e.id });
    // Saved as it begins: a defeat comes back knowing it was tried (no lesson the second time).
    events.push({ type: 'tideFight', state: 'on', id: e.id }, { type: 'save', why: 'tideFight' });
    return;
  }
  if (f.state !== 'on') return;
  if (!her) { Object.assign(f, { state: 'idle', id: null }); return; }
  if (woken(her)) {
    f.state = 'won';
    events.push({ type: 'tideFight', state: 'won', id: her.id }, { type: 'save', why: 'guardian' });
    return;
  }
  // Out of the trench before she wakes: the fight is forgotten, she sinks into the sea.
  if (!inTrench(hero) && !hero.air && hero.y > FIELD.y + 1.5) {
    run.enemies = run.enemies.filter(e => e !== her);
    run.marks = run.marks.filter(m => m.enemyId !== her.id);
    Object.assign(f, { state: 'idle', id: null });
    // Her blows still on their way go with her (the inspector: `withdraw` takes back a foe and its blows).
    events.push({ type: 'tideFight', state: 'gone' }, { type: 'withdraw', id: her.id });
    return;
  }
  // On the first try, after a hit on him she gives him a breath before her next move is fixed.
  if (her.lesson && events.some(ev => ev.type === 'hurt' && ev.by === 'guardian')) her.calm = Math.max(her.calm ?? 0, run.tick + LESSON.afterHit);
  tideAfter(run, her);
  // A step into a wall of water: it throws him back with a splash, no harm.
  const near = Math.min(hero.x - FIELD.west, FIELD.east - hero.x);
  if (near < SPLASH.near && run.tick - f.splashAt > SPLASH.every) {
    f.splashAt = run.tick;
    events.push({ type: 'splash', x: hero.x, z: hero.z, tideWall: true });
  }
}
