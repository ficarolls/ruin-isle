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
  // From the deck down the causeway, round the tower's rock and over the floor straight to the floater's stern ramp,
  // which lies between the old stumps on the line to the hole (the driver, after two blind players).
  { name: 'bars', points: [p(TOWER.x - 2.75, TOWER.z - 2), p(TOWER.x - 2.75, -336.6), p(21, -336.6), p(20, -341), p(19, -350),
    p(10, -365), p(-4, -378), p(FLOATER_AT.gut.x, -385), p(FLOATER_AT.gut.x, -388)], then: 'none' },
  { name: 'floater', points: [p(FLOATER_AT.gut.x, -396), p(FLOATER_AT.gut.x, -422), p(FLOATER_AT.gut.x, -430)], then: 'none' },
  { name: 'reef', points: [p(-18, -434), p(HOLE.x + 9, HOLE.z), ...spiral, p(HOLE.x + 1, HOLE.z)], then: 'dawn' },
  // Up the spiral to just below the mist (it lies across the ramp near its top), and the Dawn's light at it.
  { name: 'up', points: spiral.slice().reverse().slice(0, -1), then: 'light' },
  // Back over the floater to the field: the ship is a refuge halfway, the field dry before the wall.
  { name: 'out', points: [...spiral.slice(0, 1).reverse(), p(HOLE.x + 9, HOLE.z), p(-18, -434), p(FLOATER_AT.gut.x, -430),
    p(FLOATER_AT.gut.x, -420), p(FLOATER_AT.gut.x, -396), p(FLOATER_AT.gut.x, -386)], then: 'none' },
  // If the sea comes back before he is across, back to the tower over the floor, up the causeway, and the great bell
  // again (the walker never waits in the water).
  { name: 'retreat', points: [p(FLOATER_AT.gut.x, -385), p(-4, -378), p(10, -365), p(19, -350), p(20, -341), p(21, -336.6), p(TOWER.x - 2.75, -336.6), p(TOWER.x - 2.75, TOWER.z - 2),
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
  // (Not on the floater or its ramps: there he walks on and meets them on the ground; a fight on a ramp stalls.)
  const aboard = typeof hero.on === 'number' && hero.on >= 4100 && hero.on <= 4102;
  if (!aboard && run.enemies.some(e => e.hp > 0 && e.state !== 'dead' && Math.hypot(e.x - hero.x, e.z - hero.z) < 14)) return BOTS.careful(run, memory);
  let leg = LEGS[memory.leg];
  if (!leg || !s) return {};
  // The sea is coming or back before he is on the ledge: retreat to the tower and ring again.
  const out = ['ebb', 'out'].includes(stage(s.tide)), onLedge = hero.z < -418;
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

/**
 * The shore's WANDERER for the eye (the driver: lean and wander before any player): a tour of the places where walls
 * stand close to the way (the causeway, the deck by each bell and its rails, the tower's rock and foot, the ship's
 * ramps and walk, the stumps and the lip, the landing, the hole's spiral, the Kettle), in an order the seed shuffles; he
 * rings the bells now and then from the deck. A point he cannot reach in 6 s is left for the next.
 */
const WANDER_POINTS = [
  [TOWER.x - 2.75, -337], [TOWER.x - 2.75, TOWER.z - 2], [BELLS.high.x, BELLS.high.z + 1.2], [BELLS.low.x, BELLS.low.z + 1.2],
  [TOWER.x + 4, TOWER.z - 2], [TOWER.x - 4, TOWER.z - 4.5], [TOWER.x - 2.75, -344], [21, -337], [20, -348], [33, -357],
  [FLOATER_AT.bar.x + 3, FLOATER_AT.bar.z], [FLOATER_AT.gut.x, -390], [FLOATER_AT.gut.x, -400], [FLOATER_AT.gut.x, -415],
  [FLOATER_AT.gut.x, -429], [-15, -398.5], [-8, -398.5], [-20, -436], [HOLE.x + 8, HOLE.z], [HOLE.x, HOLE.z - 6.5],
  [HOLE.x - 6.5, HOLE.z], [HOLE.x + 1, HOLE.z], [31, -380], [38, -386], [40.5, -388], [10, -375], [-30, -394]
];
export function shoreWanderer(run, memory) {
  const { hero } = run;
  memory.tour ??= { order: null, i: 0, since: run.tick };
  const w = memory.tour;
  if (!w.order) {
    let r = (memory.random >>> 0) || 1;
    const next = () => (r = (r * 1103515245 + 12345) >>> 0) / 4294967296;
    w.order = WANDER_POINTS.map((p, k) => [next(), k]).sort((a, b) => a[0] - b[0]).map(([, k]) => k);
  }
  if (run.status === 'choosing') return { choose: 0 };
  const [x, z] = WANDER_POINTS[w.order[w.i % w.order.length]];
  const gap = Math.hypot(x - hero.x, z - hero.z);
  if (gap < .7 || run.tick - w.since > 6 * 60) {
    w.i++;
    w.since = run.tick;
    // On the deck by a bell, a blow now and then (the eye after a blow is one of the places it went wrong).
    if (gap < .7 && Math.abs(hero.y - TOWER.deck) < .6 && w.i % 3 === 0) return { x: 0, z: -.01, strike: true };
    return {};
  }
  return toward(hero, { x, z });
}
