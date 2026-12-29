// M3, The Spark. Three exchanges, a fresh strike while Orrin kneels, then his gift.
// The lesson only lends the move. The permanent art and the silence belong to endMemory.
import { doors } from '../make.js';
import { beginMemory, finishMemory } from './memory.js';
import { TERRACE, TOWARD } from './place.js';

export const SPARK = { skip: 60, intro: 150, lesson: 18 * 60, window: 10 * 60, extra: 6 * 60,
  chest: 135, draw: 240, speak: 310, give: 900, warm: 970, blade: 1100, end: 1440 };
const at = d => ({ x: TERRACE.x + TOWARD.x * d, z: TERRACE.z + TOWARD.z * d, y: TERRACE.y });

function hold(run, o, kneel) {
  run.marks = run.marks.filter(m => m.enemyId !== o.id);
  const dx = run.hero.x - o.x, dz = run.hero.z - o.z, d = Math.hypot(dx, dz) || 1;
  Object.assign(o, { state: kneel ? 'dizzy' : 'recover', stateTick: 0, stateTicks: 90,
    x: o.px, z: o.pz, fx: dx / d, fz: dz / d, finishLesson: kneel });
}

function leave(run, events, skipped) {
  run.hero.locked = 0;
  finishMemory(run, events, 3, skipped);
}

export const spark = {
  begin(run, events) {
    beginMemory(run, events, 3, { start: at(-2.4), facing: TOWARD, y: TERRACE.y });
  },
  enter(run, events) {
    run.story = { n: 3, young: true, teach: 'finish', phase: 'lesson', at: run.tick, held: 0, hits: 0 };
    doors.addEnemy(run, 'orrin', at(2.4), 'move', events);
  },
  update(run, events) {
    const s = run.story, h = run.hero, o = run.enemies.find(e => e.type === 'orrin');
    if (!run.tale?.memory) return;
    h.hearts = h.maxHearts;
    s.held = run.buttons.powerHeld ? s.held + 1 : 0;
    if (!o || s.held >= SPARK.skip) return leave(run, events, true);
    o.hp = o.maxHp;
    const age = run.tick - s.at;
    if (s.phase === 'lesson') {
      if (age < SPARK.intro) return hold(run, o, false);
      // One answer per exchange, including the counter he learned in the first memory.
      if (events.some(e => e.id === o.id && (e.type === 'hit' || e.type === 'counter')) && age >= (s.next ?? 0)) {
        s.hits++;
        s.next = age + 345;
      }
      if (s.hits < 3 && age < SPARK.lesson) return;
      s.phase = 'kneel';
      s.down = run.tick;
      run.buffer.strike = false;
    }
    if (s.phase === 'kneel') {
      const wait = run.tick - s.down;
      if (wait === SPARK.window) s.again = true;
      if (events.some(e => e.type === 'finish' && e.id === o.id)) s.finished = true;
      if (s.finished && h.state === 'strike' && h.move?.name === 'finish') return hold(run, o, false);
      if (!s.finished && (wait < SPARK.window + SPARK.extra || h.move?.name === 'finish' && h.state === 'strike')) return hold(run, o, true);
      s.phase = 'gift';
      s.gift = run.tick;
      s.from = { x: h.x, z: h.z };
      h.locked = run.tick + SPARK.end + 1;
    }
    const t = run.tick - s.gift;
    hold(run, o, false);
    // Let the finish play out before he offers his sword. If the lesson timed out
    // across the terrace, walk him in to meet Orrin instead of cutting to a new pose.
    const d = Math.hypot(s.from.x - o.x, s.from.z - o.z) || 1;
    const fx = (o.x - s.from.x) / d, fz = (o.z - s.from.z) / d;
    const u = Math.min(1, t / 150);
    const away = d + (1.65 - d) * u * u * (3 - 2 * u);
    Object.assign(h, { x: o.x - fx * away, z: o.z - fz * away, fx, fz });
    if (t === SPARK.speak) events.push({ type: 'say', line: 'm3Hurts', always: true });
    if (t === SPARK.warm) events.push({ type: 'say', line: 'm3Warm', always: true });
    if (t >= SPARK.end) leave(run, events, false);
  }
};
