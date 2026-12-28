import { local, world } from '../board.js';
import { LEVELS } from '../levels/index.js';
import { BOARDS, DOORS, LECTERN, SHELLS, out } from '../levels/isle/hearth/shell.js';
import { BENCH, FIRE_PLACE, HOUSES } from '../levels/isle/hearth/village.js';
import { ROAD } from '../levels/isle/hearth/toys.js';
import { choose, createRun, step } from '../sim.js';
import { LAB_BOTS, newMemory } from './bots.js';
import { createInspector } from './inspect.js';

const book = DOORS.find(d => d.name === 'book'), house = HOUSES[book.house], shell = SHELLS[book.house];
const roof = BOARDS[SHELLS.slice(0, book.house).reduce((n, s) => n + s.boards.length, 0)];
const foot = out(house, shell.door.a, (shell.stairs.at(-1)?.f1 ?? shell.plinth.f1) + .8);
const landing = out(house, shell.door.a, shell.plinth.f1 - .3);
const door = out(house, shell.door.a, shell.door.f + .55);
const inside = out(house, shell.door.a, shell.door.f - 1);
const bench = ROAD.to.find(p => p.name === 'bench');
const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const toward = (a, b) => {
  const d = dist(a, b) || 1;
  return { x: (b.x - a.x) / d, z: (b.z - a.z) / d };
};

function follow(hero, memory, points) {
  let i = memory.way ?? 0;
  while (i < points.length && dist(hero, points[i]) < .27) i++;
  memory.way = i;
  return i < points.length ? toward(hero, points[i]) : null;
}

function circle(hero, radius, center = FIRE_PLACE) {
  const x = hero.x - center.x, z = hero.z - center.z, d = Math.hypot(x, z) || 1;
  const pull = (d - radius) * .8;
  return toward(hero, { x: hero.x + z / d - pull * x / d, z: hero.z - x / d - pull * z / d });
}

function hearth(run, memory) {
  const { hero } = run;
  // Use the memory's own skip. The fight inspector watches the playable road and flight.
  if (run.part === 'terrace') return { powerHeld: true };
  if (run.part !== 'hearth') return LAB_BOTS.chapter(run, memory.glide ??= {});
  if (hero.air) {
    const entry = { x: -8.5, z: -173 };
    if (dist(hero, entry) < 2) memory.over = true;
    return { ...(memory.over ? circle(hero, 9) : toward(hero, entry)), jumpHeld: hero.y > 5 };
  }
  if (!run.story.landed) return {};
  if (!run.story.kindled && !run.story.resting) return toward(hero, bench);
  if (run.gates['door-book'] !== 'open') {
    return follow(hero, memory, [{ x: 3.5, z: -174.7 }, foot, landing, door]) ?? { power: !run.buttons.power };
  }
  return follow(hero, memory.room ??= {}, [inside, LECTERN]) ?? { power: !run.buttons.power };
}

function roofs(run, memory) {
  const { hero } = run;
  // Back out through the door and enter the column from the south. Keep turning until there is height to spare.
  if (!memory.up) {
    const path = follow(hero, memory, [inside, door, foot, { x: 3.5, z: -175 }, { x: 0, z: -175.5 }]);
    if (path) return path;
    memory.up = true;
  }
  if (memory.walk) return toward(hero, world(roof.pose, -roof.hl - 3, 0));
  if (hero.on === roof.id) {
    const p = local(roof.pose, hero.x, hero.z);
    const across = world(roof.pose, p.a, roof.hw * .5);
    if (p.s < roof.hw * .5 - .2) return toward(hero, across);
    memory.walk = true;
    return toward(hero, world(roof.pose, -roof.hl - 3, 0));
  }
  if (hero.y > roof.pose.y + 12) memory.out = true;
  if (memory.out) {
    if (dist(hero, roof.pose) < 5 && hero.y > roof.pose.y + 7) memory.above = true;
    if (memory.above && hero.y > roof.pose.y + 7) return { ...circle(hero, 5, roof.pose), jumpHeld: true };
    if (dist(hero, roof.pose) < 1) memory.drop = true;
    return { ...toward(hero, roof.pose), jumpHeld: !memory.drop };
  }
  return { ...circle(hero, 3.7), jump: !hero.air && !run.buttons.jump, jumpHeld: true };
}

export const ROUTE = {
  meadow: { part: 'meadow', drive: LAB_BOTS.chapter, done: run => run.lit.includes('meadow') },
  hearth: {
    part: 'hearth', drive: hearth,
    done: run => {
      const story = run.part === 'hearth' ? run.story : run.parts.hearth?.story;
      return Boolean(story?.landed && (story.kindled || story.resting) && story.book && story.ended);
    }
  },
  'hearth-roofs': {
    part: 'hearth', drive: roofs,
    done: run => run.part === 'hearth' && Boolean(run.story.roof) && !run.hero.air && run.hero.on === 0
  }
};

export function traveller(order) {
  const entries = order.map(name => {
    if (!Object.hasOwn(ROUTE, name)) throw new Error(`Unknown route ${name}`);
    return ROUTE[name];
  });
  return (run, memory) => {
    memory.entry ??= 0;
    while (entries[memory.entry]?.done(run)) {
      memory.entry++;
      memory.leg = {};
    }
    if (run.status === 'choosing') return { choose: 0 };
    return entries[memory.entry]?.drive(run, memory.leg ??= {}) ?? {};
  };
}

/** The chapter bot starts just after the Watcher's sweep, with the way to the bowl open. */
export function travelRun(seed) {
  const run = createRun({ level: 'isle', from: 'court', seed });
  run.enemies = [];
  run.stepName = 'free';
  run.tale.phase = 'isle';
  run.powers.spear = true;
  Object.assign(run.story.chests, { small: 'open', big: 'open' });
  Object.assign(run.gates, { front: 'open', court: 'open', breach: 'open', heap: 'open' });
  run.solids = LEVELS.isle.solids(run);
  return run;
}

export function playOrder(order, seed, run = travelRun(seed), onTick) {
  const player = traveller(order), memory = newMemory(seed);
  const inspector = createInspector(run), completed = [];
  let seconds = 0;
  for (let i = 0; i < 5 * 60 * 60 && run.status !== 'down'; i++) {
    if (i && i % 600 === 0) onTick?.(run.tick);
    const input = player(run, memory);
    while (completed.length < memory.entry) completed.push(order[completed.length]);
    if (completed.length === order.length) break;
    if (run.status === 'choosing') inspector.look(choose(run, input.choose));
    else {
      seconds += 1 / (60 * run.pace);
      // The book screen belongs to the app. The rules run can carry on after the lectern.
      inspector.look(step(run, input).filter(e => e.type !== 'lectern'));
    }
  }
  return { won: completed.length === order.length, completed, seconds, tick: run.tick, faults: inspector.faults, seen: inspector.seen };
}
