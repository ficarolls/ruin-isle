// The shore's walker: the main road a player with the spear alone goes, for tests and the lab. From the seam with the
// Hearth up the tower's rock and stair to its deck; the flood bell, and a wait for the floater to lie across the gut;
// the great bell; down to the bars, along the floater to the Crown ledge, down the reef's stair, round the Dawn's hole
// to its stone; the Dawn's light at the mist on the way up; back to the ledge before the wall. Foes on the way it
// fights as the careful bot does. Orders only; it reads the run as a player reads the screen.
import { BOTS } from './bots.js';
import { BELLS, notesOf } from '../levels/isle/shore/index.js';
import { FLOATER_AT, HOLE, LEDGE, TOWER } from '../levels/isle/shore/land.js';
import { stage } from '../levels/isle/shore/tide.js';

const p = (x, z) => ({ x, z });
/** The hole's spiral from its rim (angle 0, east) down one turn to its floor, at 7 m from its middle. */
const spiral = Array.from({ length: 13 }, (_, k) => {
  const a = .25 + k * (2 * Math.PI - .55) / 12;
  return p(HOLE.x + Math.cos(a) * 7, HOLE.z + Math.sin(a) * 7);
});

/** The legs of the road, each a list of points and what to do at its end. */
export const LEGS = [
  { name: 'tower', points: [p(18, -332), p(TOWER.x - 2.75, -336.5), p(TOWER.x - 2.75, TOWER.z - 2), p(BELLS.high.x, TOWER.z - 2), p(BELLS.high.x, BELLS.high.z + 1.3)], then: 'flood' },
  { name: 'wait', points: [], then: 'floated' },
  { name: 'great bell', points: [p(BELLS.low.x, BELLS.low.z + 1.3)], then: 'ebb' },
  { name: 'bars', points: [p(TOWER.x - 2.75, TOWER.z - 2), p(TOWER.x - 2.75, -336.6), p(21, -336.6), p(20, -341), p(19, -350),
    p(20, -360), p(4, -372), p(-8, -378), p(10, -386), p(16, -387), p(24, -394), p(39, -397), p(FLOATER_AT.gut.x, -393), p(FLOATER_AT.gut.x, -386)], then: 'none' },
  { name: 'floater', points: [p(FLOATER_AT.gut.x, -396), p(FLOATER_AT.gut.x, LEDGE.z1 - 1), p(LEDGE.x0 + 1.5, -421)], then: 'none' },
  { name: 'reef', points: [p(30, -421), p(14, -426), p(HOLE.x + 9, HOLE.z), ...spiral, p(HOLE.x + 1, HOLE.z)], then: 'dawn' },
  // Up the spiral to just below the mist (it lies across the ramp near its top), and the Dawn's light at it.
  { name: 'up', points: spiral.slice().reverse().slice(0, -1), then: 'light' },
  { name: 'out', points: [...spiral.slice(0, 1).reverse(), p(HOLE.x + 9, HOLE.z), p(14, -426), p(30, -421), p(LEDGE.x0 + 2, -421)], then: 'none' },
  // If the sea comes back before the ledge is reached, back to the tower by the bars, up the stair, and the great bell
  // again (the walker never waits in the water).
  { name: 'retreat', points: [p(10, -386), p(-8, -378), p(4, -372), p(20, -360), p(19, -350), p(20, -341), p(21, -336.6), p(TOWER.x - 2.75, -336.6), p(TOWER.x - 2.75, TOWER.z - 2),
    p(BELLS.low.x, TOWER.z - 2), p(BELLS.low.x, BELLS.low.z + 1.3)], then: 'ebb', back: true }
];

const toward = (hero, at) => {
  const d = Math.hypot(at.x - hero.x, at.z - hero.z) || 1;
  return { x: (at.x - hero.x) / d, z: (at.z - hero.z) / d };
};

/** One order of the walker. `memory`: from bots.js newMemory, the walker keeps its leg and point in it. */
export function shoreWalker(run, memory) {
  memory.leg ??= 0;
  memory.point ??= 0;
  const { hero } = run, s = notesOf(run);
  if (run.status === 'choosing') return { choose: 0 };
  // Foes first, as a careful player.
  if (run.enemies.some(e => e.hp > 0 && e.state !== 'dead' && Math.hypot(e.x - hero.x, e.z - hero.z) < 14)) return BOTS.careful(run, memory);
  let leg = LEGS[memory.leg];
  if (!leg || !s) return {};
  // The sea is coming or back before he is on the ledge: retreat to the tower and ring again.
  const out = ['ebb', 'out'].includes(stage(s.tide)), onLedge = Math.abs(hero.y - LEDGE.y) < .6 && hero.z < LEDGE.z1 + .5;
  const since = run.tick - (memory.legTick ?? run.tick);
  if (['bars', 'floater'].includes(leg.name) && !out && since > 120 && !onLedge && !hero.air) {
    memory.leg = LEGS.findIndex(l => l.name === 'retreat');
    memory.legTick = run.tick;
    memory.point = 0;
    memory.did = false;
    leg = LEGS[memory.leg];
  }
  // The Dawn's scene and a wait hold still.
  if (s.dawn === 'scene') return {};
  if (memory.point < leg.points.length) {
    const at = leg.points[memory.point];
    if (Math.hypot(at.x - hero.x, at.z - hero.z) < .35) memory.point++;
    return memory.point < leg.points.length ? toward(hero, leg.points[memory.point]) : {};
  }
  // The leg's end.
  const next = () => { memory.leg = leg.back ? LEGS.findIndex(l => l.name === 'bars') : leg.name === 'out' ? LEGS.length : memory.leg + 1; memory.point = 0; memory.did = false; memory.legTick = run.tick; };
  switch (leg.then) {
    case 'flood':
    case 'ebb':
      if (!memory.did) { memory.did = true; return { x: 0, z: -.01, strike: true }; }
      // After the great bell, off the deck only once the sea has gone (a bell may wait for the last wall to pass).
      if (leg.then === 'ebb' && !out) return {};
      next();
      return {};
    case 'floated':
      if (s.floater.floated) next();
      return {};
    case 'dawn':
      if (s.dawn === 'taken') next();
      return {};
    case 'light':
      if (s.mist === 'gone') { next(); return {}; }
      return { x: 0, z: 0, power: !memory.did ? (memory.did = true) : false };
    default:
      next();
      return {};
  }
}

/** What the walker's game has passed, for its test: the leg it is on, and whether the sea is out. */
export const walkerState = (run, memory) => ({ leg: LEGS[memory.leg ?? 0]?.name ?? 'done', out: stage(notesOf(run).tide) });

/**
 * A careful first-timer on the walker's way (the driver's measure of the ebb): 85 % of the walker's pace, and the
 * hesitations found by hand: before each bell he finds its face (2 s), at the gut's lip he looks (3 s), at the
 * floater's foot he hesitates (2 s). `memory.hesitate` scales them (1 by default; the measure varies it by half).
 */
export function shoreNewcomer(run, memory) {
  const f = memory.hesitate ?? 1, hero = run.hero;
  if (memory.pause > 0) { memory.pause--; return {}; }
  const order = shoreWalker(run, memory), leg = LEGS[memory.leg]?.name;
  const wait = (key, seconds) => {
    memory.seen ??= {};
    if (memory.seen[key]) return false;
    memory.seen[key] = true;
    memory.pause = Math.round(seconds * 60 * f);
    return true;
  };
  if (order.strike && Math.abs(hero.y - TOWER.deck) < .6 && wait(`bell ${memory.leg}`, 2)) { memory.did = false; return {}; }
  if (leg === 'bars' && hero.z < -394 && wait('lip', 3)) return {};
  if (leg === 'floater' && wait('foot', 2)) return {};
  return order.x !== undefined || order.z !== undefined ? { ...order, x: (order.x ?? 0) * .85, z: (order.z ?? 0) * .85 } : order;
}
