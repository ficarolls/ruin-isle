// The whole hour as one person plays it: the isle from its shore to the free play after the credits, one run, the
// places in a given order. It joins the places' own bots (forest.js, cave.js, shore.js, hunt.js, summit.js) with the
// ways between them, by orders alone: no fire is lit for it, no place entered by the lab. What no bot of a place can
// see is found here: whether the story holds together from its first step to its last.
import { LEVELS } from '../levels/index.js';
import { PATH, PLACES } from '../levels/isle/meadow/land.js';
import { BOWL as CAVE_BOWL, HALL, WARM } from '../levels/isle/cave/land.js';
import { LEDGE, TRENCH } from '../levels/isle/shore/land.js';
import { ROADS } from '../levels/isle/hearth/village.js';
import { LEGS, shoreWalker } from './shore.js';
import { caveWalker } from './cave.js';
import { HUNT_FROM } from '../hunt.js';
import { huntBot } from './hunt.js';
import { summitWalker } from './summit.js';
import { BOTS, LAB_BOTS, newMemory } from './bots.js';
import { createInspector } from './inspect.js';
import { choose, createRun, readCheckpoint, step } from '../sim.js';
import { keepIsle } from '../story.js';

/** Every order of the last three fires. */
export const ORDERS = [['forest', 'cave', 'shore'], ['forest', 'shore', 'cave'], ['cave', 'forest', 'shore'],
  ['cave', 'shore', 'forest'], ['shore', 'forest', 'cave'], ['shore', 'cave', 'forest']];

const gap = (hero, [x, z]) => Math.hypot(x - hero.x, z - hero.z);
const toward = (hero, [x, z], speed = 1) => {
  const d = gap(hero, [x, z]) || 1;
  return { x: (x - hero.x) / d * speed, z: (z - hero.z) / d * speed };
};
/** The next point of a way not yet reached; a hero put back elsewhere (a defeat) joins it at its nearest point. */
function along(run, memory, key, way, near = 1) {
  const { hero } = run, m = memory[key] ??= { i: 0, x: hero.x, z: hero.z };
  if (Math.hypot(hero.x - m.x, hero.z - m.z) > 4) m.i = way.reduce((b, p, i) => gap(hero, p) < gap(hero, way[b]) ? i : b, 0);
  m.x = hero.x; m.z = hero.z;
  while (m.i < way.length && gap(hero, way[m.i]) < near) m.i++;
  return m.i < way.length ? around(run, memory, toward(hero, way[m.i])) : null;
}
/** A walk held up by a wall goes round it: a second to one side, then to the other, as a person feels his way. */
function around(run, memory, go) {
  const { hero } = run, m = memory.wall ??= { x: hero.x, z: hero.z, since: run.tick, until: 0, side: 1 };
  if (run.tick < m.until) return { ...go, x: go.x * .2 - go.z * m.side, z: go.z * .2 + go.x * m.side };
  if (!go.x && !go.z || Math.hypot(hero.x - m.x, hero.z - m.z) > .6) Object.assign(m, { x: hero.x, z: hero.z, since: run.tick });
  else if (run.tick - m.since > 40) Object.assign(m, { until: run.tick + 50 + 20 * (m.tries = (m.tries ?? 0) + 1) % 90, side: -m.side, since: run.tick + 90 });
  return go;
}
const foes = (run, r) => run.enemies.some(e => e.hp > 0 && !['dead', 'sleep', 'awake', 'asleep', 'lurk', 'roost'].includes(e.state) && Math.hypot(e.x - run.hero.x, e.z - run.hero.z) < r);
const press = run => ({ power: run.tick % 30 === 0, powerHeld: run.tick % 30 < 15 });

/**
 * The careful bot strikes only an opening. A foe that holds its blow (none of its blows would leave him a way out)
 * never opens: when he has stood by it for a second, he strikes first, as anyone would (cave.js does the same).
 */
function bold(run, memory, order) {
  const { hero } = run, idle = !order.x && !order.z && !order.strike && !order.dash && !order.jump && !order.power && !order.powerHeld;
  memory.idle = idle && hero.state === 'move' ? (memory.idle ?? 0) + 1 : 0;
  if (memory.idle <= 60 || !run.marks.every(m => m.done)) return order;
  const near = run.enemies.filter(e => e.hp > 0 && !e.guardian && !e.airy && e.impact == null && gap(hero, [e.x, e.z]) < 2.4)
    .sort((a, b) => gap(hero, [a.x, a.z]) - gap(hero, [b.x, b.z]))[0];
  if (!near) return order;
  const face = toward(hero, [near.x, near.z], gap(hero, [near.x, near.z]) > 1.6 ? .5 : .05);
  return { ...face, strike: run.tick % 30 === 0 };
}

/** The meadow from the shore to the first flight: the path, the mirrors, the small chest, the court, the Watcher, the bowl. */
function meadow(run, memory) {
  const { hero, story, stepName } = run;
  if (run.film || run.part === 'terrace' || stepName === 'free') return LAB_BOTS.chapter(run, memory.chapter ??= {});
  if (foes(run, 30)) return BOTS.careful(run, memory.fight);
  if (stepName === 'grass') {
    const [x, z] = PATH.find(([, z]) => z < hero.z - 1.2 && z > 29) ?? [PLACES.puzzle.x, PLACES.puzzle.z];
    return toward(hero, [x, z]);
  }
  if (stepName === 'puzzle') {
    if (!story.solved) {
      const m = story.beam.fed.B ? PLACES.mirrorB : PLACES.mirrorA, at = [m.x, m.z + 1.95];
      return gap(hero, at) < .38 ? { z: -1, strike: hero.state === 'move' && !run.buttons.strike } : toward(hero, at);
    }
    if (run.gates.front !== 'open') return toward(hero, [0, 4.2]);
    if (story.chests.small === 'shut') return toward(hero, [PLACES.chest.x, PLACES.chest.z]);
    return hero.z > -7.4 ? toward(hero, [1.65, -7.8]) : toward(hero, [PLACES.court.x, PLACES.court.z - 1]);
  }
  if (stepName === 'court' && ['rising', 'standing'].includes(story.spear)) return toward(hero, [PLACES.bigChest.x, PLACES.bigChest.z]);
  return {};
}

// From the Hearth's square to where each place's own bot takes over.
// The roads the village itself lays; past a road's end that bot walks on alone.
const ROAD = Object.fromEntries(ROADS.map(r => [r.to, r.points]));

function shore(run, memory) {
  const { hero, story } = run;
  // The shore's own walker begins on the Hearth's side of the seam, where the road ends.
  if (run.part !== 'shore' && !memory.shore) {
    const way = along(run, memory, 'road', ROAD.shore, 2);
    if (way) return way;
  }
  const own = memory.shore ??= newMemory(run.seed);
  const fight = story.fight?.state;
  if (fight === 'on') return BOTS.careful(run, memory.fight);
  if (fight === 'won') {
    if (story.fight.lift) return {};
    const bowl = LEVELS.isle.parts.find(p => p.name === 'shore').fire;
    return gap(hero, [bowl.x, bowl.z]) > 1.8 ? toward(hero, [bowl.x, bowl.z]) : press(run);
  }
  // The Dawn is his: over the reef to the ledge and down its ramp into the trench.
  if (run.powers.dawn && story.mist === 'gone' && (own.leg ?? 0) >= LEGS.findIndex(l => l.name === 'out')) {
    if (foes(run, 12)) return BOTS.careful(run, memory.fight);
    const x = (TRENCH.x0 + TRENCH.x1) / 2;
    return along(run, memory, 'trench', [[-20, -434], [10, -430], [34, -426], [LEDGE.x1 - 2, (LEDGE.z0 + LEDGE.z1) / 2], [56, -436], [x, -445]]) ?? {};
  }
  return shoreWalker(run, own);
}

const PLAY = {
  forest(run, memory) {
    const own = memory.forest ??= newMemory(run.seed);
    return bold(run, own, BOTS.walker(run, own));
  },
  cave(run, memory) {
    const own = memory.cave ??= newMemory(run.seed);
    if (run.part === 'hearth' && !run.powers.hammer) {
      const way = along(run, memory, 'road', ROAD.cave, 2);
      if (way) return way;
    }
    const healed = run.part === 'cave' && run.story.listener?.mode === 'healed';
    return healed && gap(run.hero, [CAVE_BOWL.x, CAVE_BOWL.z]) < 2.1 ? press(run) : caveWalker(run, own);
  },
  shore
};

// The ways home, as one walks them: in reverse of the ways in.
function home(run, memory, place) {
  const m = memory.home ??= {};
  const hunted = run.tale.hunt === 'active', h = run.hunt;
  if (hunted && HUNT_FROM[place]) return (m.hunt ??= huntBot('walker'))(run);
  if (!hunted && foes(run, 10)) return BOTS.careful(run, memory.fight);
  const go = (place === 'cave' && (run.part === 'cave' || run.hero.air || !m.over) ? flyOut(run, m) : along(run, m, place, HOME[place], 1.2)) ?? {};
  // The other places give the hunt no way of their own: he runs his way home and rolls aside on the hand's reach.
  if (hunted && h?.phase === 'reach' && h.t >= 20 && m.rolled !== h.tick - h.t) {
    m.rolled = h.tick - h.t;
    return { x: -go.z, z: go.x, dash: true, run: true };
  }
  return hunted ? { ...go, run: true } : go;
}
const HOME = {
  cave: [[0, -183]],
  forest: [[-114, -204], [-112, -213], [-122, -222], [-108, -220], [-90, -217], [-72, -214], [-40, -194], [-26, -178.4], [-12, -181], [0, -183]],
  shore: [...[...ROAD.shore].reverse(), [0, -183]]
};
// Near the fire, on the square's ground.
/** Out of the cave as the place means it: up the warm air through the fallen vault, and on the cloak to the village. */
function flyOut(run, memory) {
  const { hero } = run;
  if (hero.air && hero.y > HALL.roof + 3) memory.over = true;
  if (memory.over) return { ...toward(hero, [0, -183]), jumpHeld: gap(hero, [0, -183]) > 4 };
  const near = gap(hero, [WARM.x, WARM.z]) < WARM.r - 1.5;
  return { ...near ? {} : toward(hero, [WARM.x, WARM.z]), jump: near && !hero.air && run.tick % 30 === 0, jumpHeld: !!hero.air };
}
const atFire = run => run.part === 'hearth' && !run.hero.air && gap(run.hero, [0, -180]) < 6;

/** Knocked off his way he may push at a stone for ever: after ten seconds on one spot he steps about for one, as anyone. */
function freed(run, memory, order) {
  const { hero } = run, busy = Math.hypot(order.x ?? 0, order.z ?? 0) > .5 || order.strike;
  if (!memory.spot || !busy || gap(hero, memory.spot) > 1) memory.spot = [hero.x, hero.z], memory.since = run.tick;
  const held = run.tick - memory.since;
  if (held < 600 || run.enemies.some(e => e.guardian)) return order;
  if (held > 660) memory.since = run.tick;
  return { x: Math.cos(run.tick / 20 + run.tick / 600), z: Math.sin(run.tick / 20 + run.tick / 600) };
}

/** One order of the hour's player. `memory.at`: the leg it is on, for the report. */
export function hourBot(order, seed, next = null) {
  const memory = { fight: newMemory(seed), at: next === null ? 'meadow' : order[next] ?? 'bridge', next: next ?? 0, home: null };
  const play = run => {
    if (run.status === 'choosing') return { choose: 0 };
    if (run.status !== 'play') return {};
    if (run.level === 'summit' || run.tale.phase === 'temple' || run.tale.over) {
      memory.at = 'summit';
      return summitWalker(run, memory.summit ??= newMemory(seed), BOTS.careful);
    }
    if (run.part === 'terrace' || run.film || run.memoryBack) return LAB_BOTS.chapter(run, memory.scene ??= {});
    if (!run.lit.includes('meadow') || run.part === 'meadow') return meadow(run, memory);
    if (memory.at === 'meadow') {
      // The first flight's end: to the fire of the Hearth.
      if (!atFire(run)) return run.hero.air ? LAB_BOTS.chapter(run, memory.chapter ??= {}) : along(run, memory, 'fire', [[0, -183]], 1.5) ?? {};
      memory.at = order[0];
    }
    const place = order[memory.next];
    if (place && run.lit.includes(place) && !run.tale.memory) {
      memory.at = `home from ${place}`;
      if (!atFire(run) || run.tale.hunt === 'active') return home(run, memory, place);
      memory.next++;
      memory.home = memory.road = null;
    }
    const now = order[memory.next];
    if (!now) {
      memory.at = 'bridge';
      if (!run.tale.mended || run.hero.air) return {};
      return along(run, memory, 'bridge', [[-20, -190], [-40, -215], [-55, -240], [-58, -253]], .8) ?? { power: run.tick % 30 === 0 };
    }
    memory.at = now;
    return freed(run, memory, PLAY[now](run, memory));
  };
  return { play, memory };
}

/** The game closed at this save and opened again, then left alone for five seconds: what is wrong with it, in words. */
function reopened(run) {
  const kept = JSON.parse(JSON.stringify(keepIsle(run))), wrong = [];
  if (!readCheckpoint(kept)) return ['A save cannot be read'];
  const back = createRun({ level: 'isle', checkpoint: kept }), inspector = createInspector(back);
  const owed = back.tale.memory, hunted = back.tale.hunt === 'active', { x, z } = back.hero;
  let began = false, hunt = false, down = false, fell = false;
  for (let i = 0; i < 300; i++) {
    const events = step(back, {});
    inspector.look(events);
    for (const e of events) {
      if (e.type === 'memory' && e.begun) began = true;
      if (e.type === 'hunt') hunt = true;
      if (e.type === 'down') down = true;
      if (e.type === 'splash' && !e.tideWall) fell = true;
    }
  }
  if (back.lit.length !== run.lit.length) wrong.push('A fire went out');
  if (owed && !began) wrong.push(`Memory ${owed} does not begin again`);
  if (hunted && !hunt) wrong.push('The hunt does not begin again');
  if (fell) wrong.push(`He wakes over the sea at ${x.toFixed(1)}, ${z.toFixed(1)}`);
  if (down && !back.enemies.length) wrong.push('He dies where he wakes');
  if (back.part !== 'terrace') for (const f of inspector.faults) if (f.rule === 'place' && f.enemy === 'hero') { wrong.push('He wakes in a wall'); break; }
  return wrong;
}

/** The hour played once: where it ended, each leg's seconds and defeats, and every broken rule. */
export function playHour(order, seed, { limit = 100 * 60 * 60, stuck = 15 * 60 * 60, guard = false, next = null, run = createRun({ level: 'isle', seed }), onLeg } = {}) {
  const { play, memory } = hourBot(order, seed, next), inspector = createInspector(run), legs = [], lost = [];
  let leg = null, seconds = 0, saves = 0;
  for (let i = 0; i < limit && !(run.tale.over && run.level === 'isle' && run.stepName === 'free'); i++) {
    const order_ = play(run);
    if (leg?.name !== memory.at) { legs.push(leg = { name: memory.at, seconds: 0, downs: 0, ticks: 0 }); onLeg?.(leg, run); }
    if (run.status === 'choosing') { inspector.look(choose(run, order_.choose ?? 0)); continue; }
    leg.seconds += 1 / (60 * run.pace); seconds += 1 / (60 * run.pace);
    if (++leg.ticks > stuck) break;
    const events = step(run, order_), known = inspector.faults.length;
    inspector.look(events);
    // On the terrace Orrin is led by the memory, blow by blow; the rules of a fight are not asked of him.
    if (run.part === 'terrace') inspector.faults.length = known;
    if (events.some(e => e.type === 'down')) leg.downs++;
    // Every save on the way must be read back whole: else Continue would lose the player's game.
    for (const e of events) if (e.type === 'save' || e.type === 'checkpoint') {
      saves++;
      for (const text of reopened(run)) lost.push({ rule: 'save', tick: run.tick, text: `${text}: ${e.why ?? e.type} in ${run.part}/${run.stepName}` });
    }
    if (guard && run.status === 'play') run.hero.hearts = run.hero.maxHearts;
  }
  const { hero } = run, won = !!run.tale.over && run.stepName === 'free';
  return { won, order, seed, seconds, legs, saves, faults: [...lost, ...inspector.faults], run,
    end: { at: memory.at, part: run.part, step: run.stepName, status: run.status, lit: [...run.lit], tale: { ...run.tale }, x: hero.x, y: hero.y, z: hero.z } };
}
