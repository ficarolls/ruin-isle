// Memory 2, "Four winters" (story.md M2): the same terrace four winters on, in snow at dusk. The other keepers leave
// through its gate one by one with their bags, while Orrin, kneeling with a wooden shield held over his head, teaches
// young Halden to fall on a foe from the air (the plunge: in the lesson his air strike is the sword's downcut). The
// second blow brings the shield's snow down on Orrin's head: the one smile of a sad scene. Then the last keeper goes,
// the gate shuts by itself, and Orrin lights the four bowls alone. One cannot die here; holding power skips it; a
// skipped memory gives what a played one gives (src/story.js endMemory). The story controller begins it (`begin`)
// once the hero stands calm in the part of his second fire, and he comes back there in the same tick.
import { doors } from '../make.js';
import { TERRACE, TOWARD } from './place.js';
import { beginMemory, finishMemory } from './memory.js';

// Three falls on the shield: each a winter, and each winter one of the three keepers goes.
const ENOUGH = 3;
/** Ticks: the skip's hold, Orrin's first word, his own showing for one who never lands it, the scene's end after it. */
export const WINTER = { rest: 180, hold: 180, skip: 60, speak: 125, demo: 2100, after: 600, snow: 90, walk: 1.4, near: 2.2, easy: 3, misses: 3 };

// The terrace's frame, worked out when first asked (index.js and this file import each other).
let frame = null;
/** Where things stand: Halden's start, Orrin kneeling, the hall's door behind Halden, the gate the keepers leave by. */
export function wintersFrame() {
  if (frame) return frame;
  const t = TOWARD, l = { x: -t.z, z: t.x }, C = TERRACE;
  const at = (f, s) => ({ x: C.x + t.x * f + l.x * s, z: C.z + t.z * f + l.z * s });
  frame = {
    start: at(-3, 0), orrin: at(.6, .9),
    // The keepers come out of the temple's hall door on Halden's left and walk across before him, past Orrin, to the
    // gate in the balustrade on his right: in the eye of the lesson, against the sky.
    hall: at(-4.5, 8.1), pass: at(4, 5.5), gate: at(8.1, 4.7), out: at(10.6, 5.6),
    // The four bowls on the balustrade before him, Orrin lights them at the end.
    bowls: [-.42, -.14, .14, .42].map(a => ({ x: C.x + Math.cos(Math.atan2(t.z, t.x) + a) * (C.r + .35), z: C.z + Math.sin(Math.atan2(t.z, t.x) + a) * (C.r + .35) })),
    toward: t, left: l
  };
  return frame;
}

/** Where along their way the three keepers stand waiting, packed to go, a few steps before the gate (fractions of it). */
const WAIT = [.75, .69, .63];

/** The three keepers who leave (Orrin is the fourth): the moss, the slate and the ochre cloak; the last is the old woman. */
export const KEEPERS = ['moss', 'slate', 'ochre'];

const story = () => ({ phase: 'none', n: 2, teach: 'plunge', young: true, hits: 0, misses: 0, said: {}, after: 0, held: 0,
  keepers: KEEPERS.map((_, i) => ({ walk: WAIT[i], gone: false, asked: false, go: false })), gate: 'open', snowAt: null, lit: 0 });

/** The memory begins (called by the story controller): Halden on the terrace, the place he leaves kept to come back to. */
export function beginWinters(run, events) {
  beginMemory(run, events, 2, { start: wintersFrame().start, facing: TOWARD, y: TERRACE.y });
}

const finish = (run, events, skipped) => finishMemory(run, events, 2, skipped);

const say = (run, events, line) => {
  if (run.story.said[line]) return;
  run.story.said[line] = true;
  events.push({ type: 'say', line, always: true, replace: true });
};

/** Orrin as the lesson holds him: kneeling, the shield up, no blow of his own; he cannot be hurt. */
function hold(run, orrin, s) {
  Object.assign(orrin, { state: 'recover', stateTick: 0, stateTicks: 90, hp: orrin.maxHp ?? orrin.hp });
  run.marks = run.marks.filter(m => m.enemyId !== orrin.id);
  if (s.phase === 'lesson') {
    const f = wintersFrame();
    Object.assign(orrin, { x: f.orrin.x, z: f.orrin.z, px: f.orrin.x, pz: f.orrin.z });
  }
  const dx = run.hero.x - orrin.x, dz = run.hero.z - orrin.z, d = Math.hypot(dx, dz) || 1;
  if (s.phase !== 'bowls') Object.assign(orrin, { fx: dx / d, fz: dz / d });
}

function walkKeepers(run, s) {
  const f = wintersFrame(), path = [f.hall, f.pass, f.gate, f.out];
  const legs = path.slice(1).map((p, i) => Math.hypot(p.x - path[i].x, p.z - path[i].z)), whole = legs.reduce((a, b) => a + b, 0);
  s.keepers.forEach((k, i) => {
    // They stand waiting until a fall on the shield sends one, the next only once the one before is through the gate.
    const before = s.keepers[i - 1];
    if (!k.go && k.asked && (!before || before.through)) k.go = true;
    if (!k.go || k.gone) return;
    // The old woman waits in the gate while Halden and Orrin speak.
    const last = i === KEEPERS.length - 1, atGate = (legs[0] + legs[1]) / whole;
    // The old woman walks slower than the others.
    let step = WINTER.walk * (last ? .72 : 1) / 60 / whole;
    if (last && k.walk >= atGate && s.phase !== 'gone') { step = 0; s.atGate = (s.atGate ?? 0) + 1; }
    k.walk = Math.min(1, k.walk + step);
    if (k.walk >= 1) k.gone = true;
    if (!k.through && k.walk >= atGate) k.through = true;
  });
}

/** Where keeper `i` stands now (the picture reads it): on the way from the hall out through the gate, or null. */
export function keeperAt(s, i) {
  const k = s.keepers?.[i];
  if (!k || k.walk === null || k.gone) return null;
  const f = wintersFrame(), path = [f.hall, f.pass, f.gate, f.out];
  const legs = path.slice(1).map((p, j) => Math.hypot(p.x - path[j].x, p.z - path[j].z)), whole = legs.reduce((a, b) => a + b, 0);
  let d = k.walk * whole;
  for (let j = 0; j < legs.length; j++) {
    if (d <= legs[j] || j === legs.length - 1) {
      const a = path[j], b = path[j + 1], u = Math.min(1, d / legs[j]);
      return { x: a.x + (b.x - a.x) * u, z: a.z + (b.z - a.z) * u, fx: (b.x - a.x) / legs[j], fz: (b.z - a.z) / legs[j] };
    }
    d -= legs[j];
  }
  return null;
}

export const winters = {
  story, begin: beginWinters,
  enter(run, events) {
    run.story = story();
    run.story.phase = 'lesson';
    run.story.at = run.tick;
    // The first sets out when Orrin first speaks: the player is looking then.
    const f = wintersFrame();
    doors.addEnemy(run, 'orrin', { ...f.orrin, y: TERRACE.y }, 'move', events);
    const orrin = run.enemies.find(e => e.type === 'orrin');
    if (orrin) Object.assign(orrin, { mood: 'shield', moodAt: run.tick });
  },
  /** The gate stands in the balustrade by the hall's side: a solid of the rules while the memory lasts. */
  solids() {
    const f = wintersFrame();
    // The hall's door stands on the balustrade behind Halden: nobody stands in it.
    return [{ x: f.gate.x + f.left.x * .4, z: f.gate.z + f.left.z * .4, r: .45, name: 'winter-gate-post' },
      { x: f.hall.x, z: f.hall.z, r: 1.6, name: 'winter-hall-door' }];
  },
  update(run, events) {
    const s = run.story;
    if (s.phase === 'none' || !run.tale?.memory) return;
    if (run.hero.hearts < run.hero.maxHearts) run.hero.hearts = run.hero.maxHearts;
    const orrin = run.enemies.find(e => e.type === 'orrin');
    if (!orrin) return finish(run, events, true);
    const age = run.tick - s.at, f = wintersFrame(), h = run.hero;
    const far = Math.hypot(h.x - orrin.x, h.z - orrin.z);
    for (const e of events) {
      if (s.phase !== 'lesson') break;
      // One landed fall, one answer: on the shield, or beside it.
      if (e.type === 'swing' && e.move === 'downcut') {
        const d = Math.hypot(e.x - orrin.x, e.z - orrin.z);
        const on = events.some(x => x.type === 'hit' && x.id === orrin.id && x.move === 'downcut') || s.misses >= WINTER.misses && d < WINTER.easy;
        // While one goes, Orrin asks for no blow: the fall still bursts the snow, it is not counted.
        if (on && run.tick < (s.restUntil ?? 0)) { events.push({ type: 'shield', x: orrin.x, z: orrin.z }); continue; }
        if (on) {
          s.hits++;
          s.keepers[s.hits - 1].asked = true;
          s.restUntil = run.tick + WINTER.rest;
          events.push({ type: 'shield', hit: s.hits, x: orrin.x, z: orrin.z });
          if (s.hits === 1) say(run, events, 'm2Good');
        } else { s.misses++; say(run, events, 'm2Near'); }
      } else if (e.type === 'swing' && e.move !== 'downcut' && far < 3.2 && !h.air) { s.misses++; say(run, events, 'm2Up'); }
    }
    // A jump that lands by him with no blow: strike while you're up.
    if (s.phase === 'lesson') {
      if (h.air > 15) s.flew = true;
      if (!h.air && s.flew) {
        s.flew = false;
        if (far < 3.5 && !events.some(e => e.type === 'swing')) { s.misses++; say(run, events, 'm2Strike'); }
      }
    }
    if (s.phase === 'lesson' && age >= WINTER.speak && !s.said.m2Above) say(run, events, 'm2Above');
    // One who never lands it: Orrin shows it himself and the lesson is over all the same.
    if (s.phase === 'lesson' && s.hits < ENOUGH && age >= WINTER.demo) {
      s.demo = true; s.hits = ENOUGH;
      for (const k of s.keepers) k.asked = true;
      events.push({ type: 'shield', demo: true, x: orrin.x, z: orrin.z });
    }
    if (s.phase === 'lesson' && s.hits >= ENOUGH) {
      s.phase = 'snow';
      s.snowAt = run.tick;
      // The shield's snow falls on his head (the picture shows it); he says nothing.
      Object.assign(orrin, { mood: s.demo ? 'demo' : 'snow', moodAt: run.tick });
    }
    if (s.phase === 'snow' && run.tick - s.snowAt >= WINTER.snow) {
      s.phase = 'talk';
      s.after = 0;
      Object.assign(orrin, { mood: null });
      events.push({ type: 'say', line: 'm2Rule', always: true, replace: true });
    }
    if (s.phase === 'talk' || s.phase === 'gone' || s.phase === 'bowls') s.after++;
    // The old woman goes, and the gate shuts behind her by itself.
    // She stands in the gate while they speak, her hand on its frame, a moment more after it; then she goes.
    if (s.phase === 'talk' && s.after >= 300 && (s.atGate ?? 0) >= 150) s.phase = 'gone';
    if (s.phase === 'gone' && s.keepers[2].gone && s.gate === 'open') { s.gate = 'shut'; s.shutAt = run.tick; events.push({ type: 'gate', name: 'winter', state: 'shut' }); }
    // A breath after the gate shuts, he goes to the bowls (no long wait with nothing said).
    if (s.phase === 'gone' && s.gate === 'shut' && run.tick - s.shutAt >= 60) s.phase = 'bowls';
    // Orrin walks to the bowls on the balustrade and lights all four himself.
    if (s.phase === 'bowls') {
      // He stands on the floor a little inside each bowl (the balustrade is no step for him).
      const bowl = f.bowls[Math.min(3, s.lit)], C = TERRACE, out = Math.hypot(bowl.x - C.x, bowl.z - C.z);
      const target = { x: C.x + (bowl.x - C.x) / out * (C.r - 1.2), z: C.z + (bowl.z - C.z) / out * (C.r - 1.2) };
      const dx = target.x - orrin.x, dz = target.z - orrin.z, d = Math.hypot(dx, dz), reach = .15;
      if (d > reach) {
        const v = Math.min(d, 1.6 / 60);
        Object.assign(orrin, { x: orrin.x + dx / d * v, z: orrin.z + dz / d * v, fx: dx / d, fz: dz / d });
      } else if (s.lit < 4 && (s.litAt ?? -99) + 30 <= run.tick) {
        s.lit++;
        s.litAt = run.tick;
        events.push({ type: 'bowl', state: 'lit', part: 'terrace', n: s.lit, x: bowl.x, z: bowl.z });
      }
    }
    hold(run, orrin, s);
    walkKeepers(run, s);
    // The last picture stands three seconds: three tracks out, his tracks from bowl to bowl, four small fires.
    if (s.after >= WINTER.after && s.lit >= 4 && run.tick - s.litAt >= WINTER.hold) return finish(run, events, false);
    s.held = run.buttons?.powerHeld ? s.held + 1 : 0;
    if (s.held >= WINTER.skip) finish(run, events, true);
  }
};
