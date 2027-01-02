// The terrace of the memories (story.md, M1-M4): a small round terrace of the old temple, far out over the sea in
// gold light, high in the sky in the corner of the world (inside its 400 m), where the hero plays Halden. Memory 1: Orrin teaches him to meet a blow. One cannot die here; holding
// power skips it, and a skipped memory gives what a played one gives (src/story.js endMemory).
import { doors } from '../make.js';
import { FLOOR } from '../meadow/land.js';
import { cage } from './cage.js';
import { spark } from './spark.js';
import { winters } from './winters.js';
import { bindTerrace } from './memory.js';

/** The scenes of memories 2-4 by number (memory.js): one line each. */
const SCENES = { 2: winters, 3: spark, 4: cage };

// Where the terrace stands and which way the isle lies (place.js, so the memories' scenes import no cycle).
import { TERRACE, TOWARD } from './place.js';
export { TERRACE, TOWARD };
// A little to the side of the hero's line, so the eye behind him sees them both.
const ORRIN = { x: TERRACE.x + TOWARD.x * 3.4 - TOWARD.z * 1.2, z: TERRACE.z + TOWARD.z * 3.4 + TOWARD.x * 1.2 };
const START = { x: TERRACE.x - TOWARD.x * 3, z: TERRACE.z - TOWARD.z * 3 };
const SKIP = 60, ENOUGH = 2, AFTER = 150;

/** Its land: the round floor, a low balustrade round it, nothing beyond (it stands in the sky). */
function land(x, z) {
  const d = Math.hypot(x - TERRACE.x, z - TERRACE.z);
  if (d < TERRACE.r) return TERRACE.y;
  if (d < TERRACE.r + .8) return TERRACE.y + 1.2;
  return null;
}

// Halden is young here and nobody's keeper yet: a pupil's short grey-green cloak (the red one hangs on the
// balustrade), no fire in him.
function story() { return { phase: 'none', met: 0, missed: false, after: 0, held: 0, back: null, young: true }; }

/** The memory begins: Halden on the terrace, Orrin before him; the lesson's first words. */
export function beginMemory(run, events) {
  const back = run.hero.safe ? { ...run.hero.safe, fx: run.hero.fx, fz: run.hero.fz } : { x: run.hero.x, z: run.hero.z, y: run.hero.y };
  run.memoryBack = back;
  // The lesson is the counter: young Halden knows it while he learns it (arsenal.knows); the art itself is given
  // when the memory ends (story.js endMemory), so a save made in it stays whole.
  const at = { x: START.x, z: START.z, y: TERRACE.y };
  Object.assign(run.hero, { x: at.x, z: at.z, y: at.y, px: at.x, pz: at.z, py: at.y, top: at.y, vy: 0, air: 0, fx: TOWARD.x, fz: TOWARD.z,
    safe: { ...at, support: 0 }, state: 'move', stateTick: 0 });
  // A memory is a scene of its own: bars, no lesson, no banter (story.js `silent` reads run.film).
  run.film = 'memory';
  events.push({ type: 'memory', n: 1, begun: true }, { type: 'scene', name: 'memory', on: true });
}

function finish(run, events, skipped) {
  doors.endMemory(run, events, { skipped });
  const from = run.memoryBack?.part ?? 'meadow';
  const back = run.memoryBack;
  run.memoryBack = null;
  run.enemies = [];
  if (back) Object.assign(run.hero, { x: back.x, z: back.z, y: back.y, px: back.x, pz: back.z, py: back.y, top: back.y, vy: 0, air: 0,
    fx: back.fx ?? -.79, fz: back.fz ?? -.61, safe: { x: back.x, z: back.z, y: back.y, support: 0 }, state: 'move', stateTick: 0 });
  run.film = null;
  // Back in the meadow in this very tick, so the memory's own save already stands there.
  if (back) terrace.script.level?.goTo?.(run, from, events);
  events.push({ type: 'memory', n: 1, over: true, skipped }, { type: 'scene', name: 'memory', on: false }, { type: 'say', line: 'm1Who', always: true });
}

export const terrace = {
  name: 'terrace',
  bounds: { x0: 270, x1: 395, z0: 270, z1: 395 },
  land, anchor: { x: START.x, z: START.z, y: TERRACE.y, fx: TOWARD.x, fz: TOWARD.z },
  // The scenes of the story controller, by the memory's number (story.js waits for these instead of skipping the
  // memory; the ones it begins itself carry `begin`). Memory 1 is begun by the meadow's own film.
  memory: { 1: {}, ...SCENES },
  script: {
    steps: ['memory'], story,
    solids: run => SCENES[run.story?.n]?.solids?.(run) ?? [],
    contact: (run, shape, events) => SCENES[run.story?.n]?.contact?.(run, shape, events),
    enter(run, events) {
      if (SCENES[run.tale?.memory]) return SCENES[run.tale.memory].enter(run, events);
      run.story = story();
      run.story.phase = 'lesson';
      run.story.at = run.tick;
      doors.addEnemy(run, 'orrin', { ...ORRIN, y: TERRACE.y }, 'move', events);
      // He opens his arms to his pupil first (a picture's mood: castfoes.js plays it while he walks).
      const orrin = run.enemies.find(e => e.type === 'orrin');
      if (orrin) Object.assign(orrin, { mood: 'welcome', moodAt: run.tick });
      // His first word waits for the two seconds over the balustrade: one sees who says it.
    },
    update(run, events) {
      const s = run.story;
      if (SCENES[s.n]) return SCENES[s.n].update(run, events);
      if (s.phase === 'none' || !run.tale?.memory) return;
      // Nobody dies in a memory: a blow that lands only teaches.
      if (run.hero.hearts < run.hero.maxHearts) run.hero.hearts = run.hero.maxHearts;
      const orrinId = run.enemies.find(e => e.type === 'orrin')?.id;
      for (const e of events) {
        if (e.type === 'hurt' && !s.missed) { s.missed = true; events.push({ type: 'say', line: 'm1Again', always: true, replace: true }); }
        // He says what was wrong, once each: too soon (struck before the light), or away (rolled off from the blow).
        if (e.type === 'hit' && e.id === orrinId && s.phase === 'lesson' && !s.early && !events.some(x => x.type === 'counter')) { s.early = true; events.push({ type: 'say', line: 'm1Early', always: true, replace: true }); }
        // His blow fell short of a hero who stood off: not timing, distance.
        if (e.type === 'strike' && e.enemyType === 'orrin' && s.phase === 'lesson' && !s.far && !events.some(x => x.type === 'hurt' || x.type === 'counter')) {
          const o = run.enemies.find(x => x.id === orrinId);
          if (o && Math.hypot(o.x - run.hero.x, o.z - run.hero.z) > 2.4) { s.far = true; events.push({ type: 'say', line: 'm1Far', always: true, replace: true }); }
        }
        if (e.type === 'dash' && s.phase === 'lesson' && !s.ran && run.enemies.some(x => x.id === orrinId && x.state === 'tell')) { s.ran = true; events.push({ type: 'say', line: 'm1Ran', always: true, replace: true }); }
        if (e.type === 'counter' && e.enemyType === 'orrin' && ++s.met === 1) events.push({ type: 'say', line: 'm1Once', always: true, replace: true });
      }
      const orrin = run.enemies.find(e => e.type === 'orrin');
      if (!s.met && !s.spoke && run.tick - (s.at ?? 0) >= 125) { s.spoke = true; events.push({ type: 'say', line: 'm1Meet', always: true, replace: true }); }
      // While Halden first looks out over the island Orrin waits.
      if (orrin && run.tick - (s.at ?? 0) < 130) { Object.assign(orrin, { state: 'move', stateTick: 0, x: orrin.px ?? orrin.x, z: orrin.pz ?? orrin.z }); run.marks = run.marks.filter(m => m.enemyId !== orrin.id); }
      // Nor does Orrin: a counter that lands only shows that it would.
      if (orrin && orrin.maxHp) orrin.hp = orrin.maxHp;
      if (orrin?.mood === 'welcome' && run.tick - orrin.moodAt > 100) orrin.mood = null;
      if (s.phase === 'lesson' && s.met >= ENOUGH) {
        s.phase = 'done';
        s.after = 0;
        // His word, once, also to one who never missed: whoever hears it from Flick later knows whose it was.
        if (!s.missed) events.push({ type: 'say', line: 'm1Again', always: true, replace: true });
        events.push({ type: 'say', line: 'm1There', always: true, replace: s.missed });
        if (orrin) Object.assign(orrin, { mood: 'laugh', moodAt: run.tick });
      }
      // The lesson learned, he laughs and swings no more, and stands off 2.5 m to hold out the bread.
      if (s.phase === 'done' && orrin) {
        // Held in his rest: no more wind-ups (his laugh is drawn over it).
        Object.assign(orrin, { state: 'recover', stateTick: 0, stateTicks: 90 });
        run.marks = run.marks.filter(m => m.enemyId !== orrin.id);
        const dx = orrin.x - run.hero.x, dz = orrin.z - run.hero.z, d = Math.hypot(dx, dz) || 1;
        if (d < 2.5) Object.assign(orrin, { x: run.hero.x + dx / d * 2.5, z: run.hero.z + dz / d * 2.5 });
        Object.assign(orrin, { px: orrin.x, pz: orrin.z, fx: -dx / d, fz: -dz / d });
      }
      if (s.phase === 'done' && ++s.after >= AFTER) return finish(run, events, false);
      s.held = run.buttons?.powerHeld ? s.held + 1 : 0;
      if (s.held >= SKIP) finish(run, events, true);
    }
  }
};

bindTerrace(terrace);

export { FLOOR };
