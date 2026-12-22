// The isle: one open place made of parts. Each part keeps its own record; the rules of every part are always there,
// whatever picture is loaded, so loading never changes a run.

import { STRIDE, makeGround } from '../../geometry.js';
import { STEP_UP } from '../../space.js';
import { fixedToy, rest, toyFloor, toySolids, toysPhase } from '../../toys.js';
import { yard as yardToys } from './yard/toys.js';
import { CLIFF, FIXED, ROCK, SEA, SPOTS, TOWER, WARM, YARD, closedGap, land, moving, over, partAt as yardPartAt } from './yard/land.js';

/** The parts in the order of the story; the yard is a grey playground for tests and the lab, never met by players. */
export const PARTS = ['meadow', 'hearth', 'forest', 'cave', 'shore', 'summit', 'yard'];

/** Ids of things in each part, so a kept id never moves from one part to another. */
export const IDS = {
  meadow: [1, 999], hearth: [1000, 1999], forest: [2000, 2999], cave: [3000, 3999],
  shore: [4000, 4999], summit: [5000, 5999], yard: [9000, 9999]
};

export const partOfId = id => PARTS.find(part => id >= IDS[part][0] && id <= IDS[part][1]) ?? null;

/**
 * What one part remembers while the hero is elsewhere: `run.parts[part]`.
 * step and stepTick: where its story stands; story: its own notes (`run.story` is the current part's);
 * gates: its gates; anchor: its last safe place `{ x, z, y, support }`; done: its fire is lit.
 */
export const newPart = () => ({ step: null, stepTick: 0, story: {}, gates: {}, anchor: null, done: false });

// The parts built so far: the yard and the empty Hearth. A part's anchor is where one stands again after a fall
// into the sea when the last safe place is gone, and after a retry.
const BUILT = ['yard', 'hearth'];
const ANCHORS = { yard: SPOTS.yard, hearth: SPOTS.hearth };
export const partAt = (x, z) => yardPartAt(x, z);

/** Every platform at tick t: the fixed ones and the moving ones in their place. */
let platformsAt = null, platformsList = null;
export const platforms = t => {
  if (platformsAt !== t) { platformsAt = t; platformsList = [...FIXED, ...moving(t)]; }
  return platformsList;
};

/** How far each moving platform went from tick t - 1 to t, and where its top is now: what its riders follow. */
export function carryOf(id, t) {
  const now = moving(t).find(p => p.id === id);
  return now ? { top: now.top, move: moved(id, t) } : null;
}
function moved(id, t) {
  const now = moving(t).find(p => p.id === id), before = moving(t - 1).find(p => p.id === id);
  if (!now || !before) return null;
  const move = { x: now.x0 - before.x0, y: now.top - before.top, z: now.z0 - before.z0 };
  return move.x || move.y || move.z ? move : null;
}
const MOVING = new Set(moving(0).map(p => p.id));
export const fixedSupport = id => id === 0 || !MOVING.has(id) && FIXED.some(p => p.id === id) || fixedToy(isle, id);

/** The highest support under (x, z) not above y + STEP_UP: `{ y, id, move }`, or null over the sea. */
export function floor(x, z, y, run) {
  const t = run?.tick ?? 0, limit = y + STEP_UP + 1e-9;
  let best = null;
  const ground = land(x, z);
  if (ground !== null && ground <= limit) best = { y: ground, id: 0, move: null };
  for (const p of platforms(t)) {
    if (p.top <= limit && over(p, x, z) && (!best || p.top >= best.y)) best = { y: p.top, id: p.id, move: null };
  }
  // What the world's things give to stand on: a felled tree, a crate, a seesaw (toys.js).
  const toy = run?.world ? toyFloor(run, x, z, limit) : null;
  if (toy && (!best || toy.y >= best.y)) best = toy;
  if (best && MOVING.has(best.id)) best.move = moved(best.id, t);
  return best;
}

/** The height of the land, the sea floor over the sea: what the old rules and pictures read as `height`. */
const SEA_FLOOR = SEA - 6;
const height = (x, z) => land(x, z) ?? SEA_FLOOR;
const hole = (x, z) => land(x, z) === null && !FIXED.some(p => over(p, x, z));
// The world ends far out at sea; there the land pushes back.
const walk = (x, z) => Math.max(Math.abs(x), Math.abs(z)) - 400;

// The sides of platforms are walls up to half a step under their top: higher feet step onto it.
const side = p => ({ box: true, x: (p.x0 + p.x1) / 2, z: (p.z0 + p.z1) / 2, hx: (p.x1 - p.x0) / 2, hz: (p.z1 - p.z0) / 2,
  low: p.low, high: p.top - STEP_UP, name: `platform-${p.id}` });
const colliders = [...ROCK, ...FIXED.map(side)];
const base = makeGround({ walk, colliders });
// A point without a height stands on the land under it.
const settle = (p, ...rest) => {
  if (p.y !== undefined) return base.settle(p, ...rest);
  p.y = land(p.x, p.z) ?? SEA;
  base.settle(p, ...rest);
  delete p.y;
  return p;
};

/**
 * Whether a body at `p` may move to (x, z). The land higher than half a step is a wall to everyone;
 * a drop of more than half a step stops a body that moves of its own will (a foe, a roll, a lunge),
 * never the hero's walk or a body thrown by a blow.
 */
function blocked(p, x, z, run, willful) {
  const y = p.y ?? land(p.x, p.z) ?? SEA;
  const ground = land(x, z);
  if (ground !== null && ground > y + STEP_UP + 1e-9) return true;
  if (!willful) return false;
  const under = floor(x, z, y, run);
  return !under || y - under.y > STEP_UP + 1e-9;
}

/** A foe walks by its own will until a blow throws it. */
const willOf = p => !!p.type && p.state !== 'flinch' && !p.thrown;

// The rules of one tick ask for the ground without the run: the step binds the run it plays, for the moving platforms.
let current = null;

function slide(p, dx, dz, radius, gates, extra, willful = willOf(p)) {
  const run = current, steps = Math.max(1, Math.ceil(Math.hypot(dx, dz) / STRIDE));
  let hit = false;
  for (let i = 0; i < steps; i++) {
    const sx = dx / steps, sz = dz / steps, length = Math.hypot(sx, sz) || 1, reach = radius * .7 / length;
    // Look ahead by most of the body, so a wall of land is met by the body's edge and not its middle.
    const ahead = (mx, mz) => blocked(p, p.x + mx * (1 + reach), p.z + mz * (1 + reach), run, willful) ||
      blocked(p, p.x + mx, p.z + mz, run, willful);
    const go = [[sx, sz], [sx, 0], [0, sz]].find(([mx, mz]) => (mx || mz) && !ahead(mx, mz));
    if (go) { p.x += go[0]; p.z += go[1]; }
    if (!go || go[0] !== sx || go[1] !== sz) hit = true;
    settle(p, radius, gates, extra);
    hit ||= p.hit;
  }
  p.hit = hit;
  return p;
}

// A ray without a height runs at the height of the hero of the bound run: a blow or a look on a deck is not stopped
// by the deck's own sides.
const raycast = (x, z, dx, dz, far, gates, skip, y = current?.hero.y) => base.raycast(x, z, dx, dz, far, gates, skip, y);

const ground = {
  height, walk, hole, colliders, floor, partAt, platforms, slide, carryOf,
  settle, raycast,
  bind(run) { current = run; }
};

// The lab may start on the tower's top, at its north rim: the flight to the Hearth starts there.
const TOP = { x: 0, z: TOWER.z - TOWER.half + .8, y: TOWER.top, fx: 0, fz: -1 };

function start(_step, from, run) {
  if (from === 'tower') return { ...TOP };
  const part = run?.part ?? 'yard';
  // After a defeat: the fight's entrance or the last anchor passed, which the story keeps (src/story.js).
  const back = run?.tale?.back?.part === part ? run.tale.back : null;
  if (back) return { x: back.x, z: back.z, y: back.y, fx: back.fx, fz: back.fz };
  const anchor = run?.parts?.[part]?.anchor ?? ANCHORS[part];
  // A kept anchor is a safe place, which faces nowhere: the part's own anchor gives the way.
  const way = ANCHORS[part];
  return { x: anchor.x, z: anchor.z, y: anchor.y, fx: way.fx ?? 0, fz: way.fz ?? -1 };
}

// The current part's story and gates live in `run.story` and `run.gates` alone; its record holds null for them, so a
// run copied through JSON shares nothing that the live run shares.
function story(run) {
  run.part = 'yard';
  run.parts = Object.fromEntries(BUILT.map(part => [part, newPart()]));
  Object.assign(run.parts.yard, { story: null, gates: null });
  return {};
}

// A new start or a retry: what grows grows again, fires are out; what lasts stays (toys.js).
function setup(run) { if (run.world) rest(run); }

/** The moving platforms are walls too, in their place this tick. */
function solids(run) {
  return [...moving(run.tick).map(side), ...toySolids(run)];
}

/** Leaving a part: what is won stays in its record; foes never follow into another part. */
function update(run, events) {
  const { hero } = run, part = partAt(hero.x, hero.z), from = run.part;
  // The part's anchor follows the hero's safe place in it.
  const safe = hero.safe;
  if (safe && partAt(safe.x, safe.z) === from) run.parts[from].anchor = { ...safe };
  if (part === from) return;
  Object.assign(run.parts[from], { step: run.stepName, stepTick: run.stepTick, story: run.story, gates: run.gates });
  // A fight not finished is forgotten: its foes and their warnings stay behind and are gone.
  run.enemies = run.enemies.filter(e => partAt(e.x, e.z) === part);
  run.marks = run.marks.filter(mark => mark.enemyId === undefined || run.enemies.some(e => e.id === mark.enemyId));
  const next = run.parts[part] ??= newPart();
  run.part = part;
  run.stepName = next.step ?? 'play';
  run.stepTick = next.stepTick;
  run.story = next.story ?? {};
  run.gates = next.gates ?? {};
  Object.assign(next, { story: null, gates: null });
  events.push({ type: 'part', from, to: part });
}

export const isle = {
  name: 'isle', steps: ['play'], isle: true, unfinished: true,
  rules: { jump: true, hearts: true, fire: false, push: .45, glide: true, tells: 'body' }, ...ground,
  start, story, setup, update, solids, fixedSupport, sea: SEA,
  warm: () => WARM,
  closedGap,
  anchor: part => ANCHORS[part],
  // The things of each part that break, burn and fall, and the step's toys phase (toys.js).
  toys: { yard: yardToys }, phases: { toys: toysPhase },
  cliff: CLIFF, yard: YARD,
  // Nothing of the yard is saved: it is a playground behind ?level=isle.
  kept: ({ cards }) => cards.length ? null : {}
};
