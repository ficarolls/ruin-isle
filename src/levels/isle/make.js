// One open place made of parts: the factory. A part is one record (see `docs/architecture.md`, "Часть острова"); this
// file joins the records into a level, so a new part is one import and one name in the list of its level.
// The rules of every part are always there, whatever picture is loaded, so loading never changes a run.

import { STRIDE, box as boxGap, makeGround } from '../../geometry.js';
import { STEP_UP } from '../../space.js';
import { fixedToy, rest, toyFloor, toySolids, toysPhase } from '../../toys.js';
import { carry as boardCarry, prepareBoard, topOf } from '../../board.js';

/**
 * What one part remembers while the hero is elsewhere: `run.parts[part]`.
 * step and stepTick: where its story stands; story: its own notes (`run.story` is the current part's);
 * gates: its gates; anchor: its last safe place `{ x, z, y, support }`; done: its fire is lit.
 */
export const newPart = () => ({ step: null, stepTick: 0, story: {}, gates: {}, gateTick: {}, anchor: null, done: false });

/**
 * Doors to the rules that a part's script may not import (they import the list of levels, which imports the parts):
 * the step binds them once (sim.js). A part's `guardians` are defined then.
 */
export const doors = {};
const pending = [];
export function bindIsle(given) {
  Object.assign(doors, given);
  for (const spec of pending.splice(0)) doors.defineGuardian(spec);
}

/** Whether (x, z) is inside the box of a platform. */
export const over = (p, x, z) => x >= p.x0 && x <= p.x1 && z >= p.z0 && z <= p.z1;
const inBox = (b, x, z) => x >= b.x0 && x <= b.x1 && z >= b.z0 && z <= b.z1;

// Rock: a wall one walks into, from `low` to `high` (none: every height).
export const wall = (x0, x1, z0, z1, extra) => ({ box: true, x: (x0 + x1) / 2, z: (z0 + z1) / 2, hx: (x1 - x0) / 2, hz: (z1 - z0) / 2, ...extra });

const none = () => [];

/**
 * A level from parts. Each part:
 *   name                      its name in `PARTS` (src/levels/isle/index.js)
 *   ready                     false: a black wall at every height round its `bounds`, nothing else of it is rules
 *   bounds {x0,x1,z0,z1}      the box it owns: `partAt` gives the first part whose box holds a point, else the nearest
 *   land(x, z)                its height there, or null (sea, or not its land); the highest of all parts counts
 *   edges                     rock walls, `wall(...)` with `low`/`high` or none
 *   closed                    boxes of black wall at every height it adds itself (a ready part's own closed edge)
 *   fixed, moving(t), movingAt(t)   platforms: `{ id, x0, x1, z0, z1, top, low }`
 *   boards                    constant boards, or boards(run) for supports that turn and tilt (src/board.js):
 *                             `{ id, hl, hw, pose, prev, fixed }`; ids distinct from platforms and things
 *   warm                      warm air: `[{ x, z, r, top, rise }]`
 *   steep(x, z)               a slope over 45° there: `{ gx, gz, slope }` (the way down), on which the hero slides
 *   waterAt(x, z, run)        deep water above the sea there (its surface), or null: who goes under comes back as from the sea
 *   drowns(run, hero)         deep water over the ground he stands on: 'deep', 'wave', 'rise' or 'free' (sim.js drown), or null
 *   wetAt(run, x, z, y)       whether water will cover that ground before it is still: no safe place there
 *   backAt(run, hero)         where he comes back from the water, `{ x, z, y }`, before the safe place, or null
 *   keepOff(x, z, foe)        optional: ground no foe walks onto by its own will (a foe already on it walks off)
 *   anchor                    `{ x, z, y, fx, fz }`: where one stands again in it; anchors: all of them, for passing
 *   from                      named starts of the lab: `{ tower: { x, z, y, fx, fz } }`, in this part
 *   toys                      its things that break, burn and fall, with its road (src/toys.js)
 *   script                    its own story, all optional: `steps` (its first is where it begins), `story(run)` (its
 *                             notes), `setup(run, events)` (a start or a retry in it), `enter(run, events)`,
 *                             `update(run, events)` (each tick in it), `solids(run, who)` (who 'foes': the foes' own walls), `foeStep(run, e, events)` (a foe's way
 *                             this tick, true when the place moved it), `contact(run, shape, events)`
 *                             (a blow of the hero), `onChoose(run, id, events, from)`, `acts(run)` (a fresh press of
 *                             the power key here is its action: `run.act` is that tick, and the Dawn waits)
 *   memory, hunt              a scene the story controller asks for (src/story.js)
 * `first` names the part a new run starts in; `lab` marks a level for ?lab pages only, which keeps nothing.
 */
export function makeIsle({ name, parts, first, lab = false, kept, extra = {} }) {
  const ready = parts.filter(p => p.ready !== false);
  const unready = parts.filter(p => p.ready === false);
  const FIXED = ready.flatMap(p => p.fixed ?? []);
  const movers = ready.filter(p => p.moving);
  const moving = movers.length ? t => movers.length === 1 ? movers[0].moving(t) : movers.flatMap(p => p.moving(t)) : none;
  const movingAt = t => movers.flatMap(p => (p.movingAt ?? p.moving)(t));
  const fixedBoards = ready.filter(p => Array.isArray(p.boards)).map(p => {
    const boards = p.boards.map(prepareBoard), bounds = { x0: Infinity, x1: -Infinity, z0: Infinity, z1: -Infinity };
    for (const b of boards) {
      bounds.x0 = Math.min(bounds.x0, b.bounds.x0); bounds.x1 = Math.max(bounds.x1, b.bounds.x1);
      bounds.z0 = Math.min(bounds.z0, b.bounds.z0); bounds.z1 = Math.max(bounds.z1, b.bounds.z1);
    }
    return { boards, bounds };
  });
  const boardById = new Map(fixedBoards.flatMap(p => p.boards.map(b => [b.id, b])));
  const boarders = ready.filter(p => typeof p.boards === 'function');
  function findBoard(id, run) {
    const fixed = boardById.get(id);
    if (fixed || !run) return fixed;
    for (const p of boarders) {
      const board = p.boards(run)?.find(b => b.id === id);
      if (board) return board;
    }
    return null;
  }
  const WARM = ready.flatMap(p => p.warm ?? []);
  const CLOSED = [...ready.flatMap(p => p.closed ?? []), ...unready.map(p => p.bounds)];
  const ROCK = [
    ...ready.flatMap(p => p.edges ?? []),
    ...ready.flatMap(p => (p.closed ?? []).map(b => wall(b.x0, b.x1, b.z0, b.z1, { name: 'closed' }))),
    ...unready.map(p => wall(p.bounds.x0, p.bounds.x1, p.bounds.z0, p.bounds.z1, { name: 'closed' }))
  ];
  const ANCHORS = Object.fromEntries(ready.filter(p => p.anchor).map(p => [p.name, p.anchor]));
  // A part's fire, once lit: the last place a return from the sea falls back to there (sim.js isleBack).
  const FIRES = Object.fromEntries(ready.filter(p => p.fire).map(p => [p.name, p.fire]));
  const fireAt = (run, part) => (run.lit ?? []).includes(part) && FIRES[part] ? { ...FIRES[part] } : null;
  const FROM = Object.assign({}, ...ready.map(p => Object.fromEntries(Object.entries(p.from ?? {}).map(([k, v]) => [k, { ...v, part: p.name }]))));
  const BY = Object.fromEntries(parts.map(p => [p.name, p]));
  const scriptOf = run => BY[run.part]?.script ?? null;
  const lands = ready.filter(p => p.land);
  const READY = new Set(ready.map(p => p.name));

  /** The land itself, without platforms: its height, or null over the sea. The highest part counts. */
  function land(x, z) {
    let best = null;
    for (const p of lands) {
      if (p.reach && !inBox(p.reach, x, z)) continue;
      const y = p.land(x, z);
      if (y !== null && (best === null || y > best)) best = y;
    }
    return best;
  }

  /** The part a point belongs to: the first whose box holds it, else the nearest box. */
  function partAt(x, z) {
    let near = null, gap = Infinity;
    for (const p of parts) {
      if (inBox(p.bounds, x, z)) return p.name;
      const d = boxGap(x, z, p.bounds.x0, p.bounds.x1, p.bounds.z0, p.bounds.z1);
      if (d < gap) { gap = d; near = p.name; }
    }
    return near;
  }

  /** Distance to the nearest black wall, for the wind that turns a flier. */
  const closedGap = (x, z) => CLOSED.reduce((best, b) => Math.min(best, boxGap(x, z, b.x0, b.x1, b.z0, b.z1)), Infinity);

  /** Every platform at tick t: the fixed ones and the moving ones in their place. */
  let platformsAt = null, platformsList = null;
  const platforms = t => {
    if (platformsAt !== t) { platformsAt = t; platformsList = [...FIXED, ...moving(t)]; }
    return platformsList;
  };

  function moved(id, t) {
    const now = moving(t).find(p => p.id === id), before = moving(t - 1).find(p => p.id === id);
    if (!now || !before) return null;
    const move = { x: now.x0 - before.x0, y: now.top - before.top, z: now.z0 - before.z0 };
    return move.x || move.y || move.z ? move : null;
  }
  /**
   * How far each moving platform went from tick t - 1 to t, and where its top is now: what its riders follow. A board
   * carries the rider at `body` rigidly (src/board.js): its `move` is his own, its `turn` turns his facing.
   */
  function carryOf(id, t, body) {
    const board = body && findBoard(id, current);
    if (board) {
      const c = board.fixed ? null : boardCarry(board, body.x, body.z);
      return c ? { top: c.y, move: c.move, turn: c.turn } : { top: topOf(board, body.x, body.z) ?? body.y, move: null };
    }
    const now = moving(t).find(p => p.id === id);
    return now ? { top: now.top, move: moved(id, t) } : null;
  }
  const MOVING = new Set(moving(0).map(p => p.id));
  const fixedSupport = (id, run = current) => id === 0 || !MOVING.has(id) && FIXED.some(p => p.id === id) || fixedToy(level, id) ||
    findBoard(id, run)?.fixed === true;

  /** The highest support under (x, z) not above y + STEP_UP: `{ y, id, move }`, or null over the sea. */
  function floor(x, z, y, run) {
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
    // Boards that turn and tilt: their plane where the feet are.
    for (const { boards, bounds } of fixedBoards) {
      if (!inBox(bounds, x, z)) continue;
      for (const b of boards) {
        if (!inBox(b.bounds, x, z)) continue;
        const top = topOf(b, x, z);
        if (top !== null && top <= limit && (!best || top >= best.y)) best = { y: top, id: b.id, move: null, board: true };
      }
    }
    if (run) for (const p of boarders) {
      if (p.bounds && !inBox(p.bounds, x, z)) continue;
      const boards = p.boards(run);
      if (!boards) continue;
      for (const b of boards) {
        const top = topOf(b, x, z);
        if (top !== null && top <= limit && (!best || top >= best.y)) best = { y: top, id: b.id, move: null, board: true };
      }
    }
    return best;
  }

  const SEA = 0;
  /** The height of the land, the sea floor over the sea: what the old rules and pictures read as `height`. */
  const SEA_FLOOR = SEA - 6;
  const height = (x, z) => land(x, z) ?? SEA_FLOOR;
  const hole = (x, z) => land(x, z) === null && !FIXED.some(p => over(p, x, z));
  // The world ends far out at sea; there the land pushes back. To the north it reaches past the farthest ready part.
  const NORTH = Math.max(400, ...ready.map(p => Number.isFinite(p.bounds?.z0) ? 10 - p.bounds.z0 : 400));
  const walk = (x, z) => Math.max(Math.abs(x) - 400, z - 400, -z - NORTH);

  // The sides of platforms are walls up to half a step under their top: higher feet step onto it.
  const side = p => ({ box: true, x: (p.x0 + p.x1) / 2, z: (p.z0 + p.z1) / 2, hx: (p.x1 - p.x0) / 2, hz: (p.z1 - p.z0) / 2,
    low: p.low, high: p.top - STEP_UP, name: `platform-${p.id}` });
  const colliders = [...ROCK, ...FIXED.map(side)];
  const base = makeGround({ walk, colliders });
  // A point without a height stands on the land under it.
  const settle = (p, ...more) => {
    if (p.y !== undefined) return base.settle(p, ...more);
    p.y = land(p.x, p.z) ?? SEA;
    base.settle(p, ...more);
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
    // Ground a part keeps foes off by their will (the cave's fords): there the hero can always turn back or fight.
    const off = p.type && BY[partAt(x, z)]?.keepOff;
    if (off && off(x, z, p) && !off(p.x, p.z, p)) return true;
    const under = floor(x, z, y, run);
    return !under || y - under.y > STEP_UP + 1e-9;
  }

  /** Whether a point stands inside a wall of land, higher than a step over `y`: a body shoved there would sink in it. */
  const inWall = (p, y) => { const g = land(p.x, p.z); return g !== null && g > y + STEP_UP + 1e-9; };

  /** A foe walks by its own will until a blow throws it. */
  const willOf = p => !!p.type && p.state !== 'flinch' && !p.thrown;

  // The rules of one tick ask for the ground without the run: the step binds the run it plays, for the moving platforms.
  let current = null;

  function slide(p, dx, dz, radius, gates, more, willful = willOf(p)) {
    const run = current, steps = Math.max(1, Math.ceil(Math.hypot(dx, dz) / STRIDE));
    let hit = false;
    for (let i = 0; i < steps; i++) {
      const sx = dx / steps, sz = dz / steps, length = Math.hypot(sx, sz) || 1, reach = radius * .7 / length;
      // Look ahead by most of the body, so a wall of land is met by the body's edge and not its middle.
      const ahead = (mx, mz) => blocked(p, p.x + mx * (1 + reach), p.z + mz * (1 + reach), run, willful) ||
        blocked(p, p.x + mx, p.z + mz, run, willful);
      const go = [[sx, sz], [sx, 0], [0, sz]].find(([mx, mz]) => (mx || mz) && !ahead(mx, mz));
      const x0 = p.x, z0 = p.z, y0 = p.y ?? land(p.x, p.z) ?? SEA;
      if (go) { p.x += go[0]; p.z += go[1]; }
      if (!go || go[0] !== sx || go[1] !== sz) hit = true;
      const x1 = p.x, z1 = p.z;
      settle(p, radius, gates, more);
      // A solid's push (a pot by a plinth) may shove the body into a wall of land, where it would sink and fall to the
      // sea: then the push is not taken, only the step (so a body pressed between the two still walks away).
      if (inWall(p, y0)) { const free = !inWall({ x: x1, z: z1 }, y0); p.x = free ? x1 : x0; p.z = free ? z1 : z0; hit = true; }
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
    settle, raycast, inWall,
    bind(run) { current = run; }
  };

  function start(_step, from, run) {
    if (from && FROM[from]) {
      const { part, ...place } = FROM[from];
      if (run && run.part !== part) enter(run, part);
      return place;
    }
    const part = run?.part ?? first;
    // After a defeat: the fight's entrance or the last anchor passed, which the story keeps (src/story.js); also one of
    // another part (he rested by the Hearth's fire and fell into the sea at the meadow's edge: not the crag's top).
    const back = run?.tale?.back ?? null;
    if (back && BY[back.part]) {
      if (run && run.part !== back.part) enter(run, back.part);
      return { x: back.x, z: back.z, y: back.y, fx: back.fx, fz: back.fz };
    }
    const anchor = run?.parts?.[part]?.anchor ?? ANCHORS[part];
    // A kept anchor is a safe place, which faces nowhere: the part's own way there (`faceAt`), else its anchor's.
    const way = (run && BY[part]?.faceAt?.(run, anchor.x, anchor.z)) ?? ANCHORS[part];
    return { x: anchor.x, z: anchor.z, y: anchor.y, fx: way.fx ?? 0, fz: way.fz ?? -1 };
  }

  // The current part's story and gates live in `run.story` and `run.gates` alone; its record holds null for them, so a
  // run copied through JSON shares nothing that the live run shares.
  function story(run) {
    run.part = first;
    run.parts = Object.fromEntries(ready.map(p => [p.name, { ...newPart(), step: p.script?.steps?.[0] ?? null, story: p.script?.story?.(run) ?? {} }]));
    const own = run.parts[first];
    run.stepName = own.step ?? 'play';
    const notes = own.story;
    Object.assign(own, { story: null, gates: null, gateTick: null });
    return notes;
  }

  // A new start or a retry: what grows grows again, fires are out; what lasts stays (toys.js). Then the part's own.
  function setup(run, _step, events = []) {
    if (run.world) rest(run);
    scriptOf(run)?.setup?.(run, events);
  }

  /** The moving platforms are walls too, in their place this tick; and what the current part's story puts there. */
  function solids(run, who) {
    const own = scriptOf(run)?.solids?.(run, who);
    return own?.length ? [...moving(run.tick).map(side), ...toySolids(run), ...own] : [...moving(run.tick).map(side), ...toySolids(run)];
  }

  /** Moves the run's current part to `part`: the one left keeps its record, the new one's comes out of its record. */
  function enter(run, part) {
    const from = run.part;
    Object.assign(run.parts[from] ??= newPart(), { step: run.stepName, stepTick: run.stepTick, story: run.story, gates: run.gates, gateTick: run.gateTick });
    const next = run.parts[part] ??= { ...newPart(), step: BY[part]?.script?.steps?.[0] ?? null, story: BY[part]?.script?.story?.(run) ?? {} };
    run.part = part;
    run.stepName = next.step ?? 'play';
    run.stepTick = next.stepTick;
    run.story = next.story ?? {};
    run.gates = next.gates ?? {};
    run.gateTick = next.gateTick ?? {};
    // A gate saved without its timer stands as it is (no motion of opening from NaN).
    for (const key of Object.keys(run.gates)) run.gateTick[key] ??= 600;
    Object.assign(next, { story: null, gates: null, gateTick: null });
  }

  /** Leaving a part: what is won stays in its record; foes never follow into another part. */
  function update(run, events) {
    const { hero } = run, part = partAt(hero.x, hero.z), from = run.part;
    // The part's anchor follows the hero's safe place in it.
    const safe = hero.safe;
    if (safe && partAt(safe.x, safe.z) === from) run.parts[from].anchor = { ...safe };
    // A closed part is never entered, also by a flier outside its wall: the hero stays in the part he came from.
    if (part !== from && READY.has(part)) goTo(run, part, events);
    scriptOf(run)?.update?.(run, events);
  }

  /** Into another part at once (a part change, or a scene that puts the hero back where he came from). */
  function goTo(run, part, events) {
    const from = run.part;
    // A fight not finished is forgotten: its foes and their warnings stay behind and are gone.
    run.enemies = run.enemies.filter(e => partAt(e.x, e.z) === part);
    run.marks = run.marks.filter(mark => mark.enemyId === undefined || run.enemies.some(e => e.id === mark.enemyId));
    BY[from]?.script?.leave?.(run, events);
    enter(run, part);
    events.push({ type: 'part', from, to: part });
    scriptOf(run)?.enter?.(run, events);
  }

  const ANCHOR_LISTS = Object.fromEntries(ready.filter(p => p.anchor).map(p => [p.name, p.anchors ?? [p.anchor]]));
  // The memory scenes by number, of every part that gives some; a number none gives is skipped by the story controller.
  const scenes = ready.filter(p => p.memory), memory = scenes.length ? Object.assign({}, ...scenes.map(p => p.memory)) : null;
  const hunt = ready.find(p => p.hunt)?.hunt;

  const level = {
    name, steps: ['play'], isle: true, lab, unfinished: true,
    rules: { jump: true, hearts: true, fire: false, push: .45, glide: true, tells: 'body' }, ...ground,
    start, story, setup, update, solids, fixedSupport, fireAt, sea: SEA,
    foeStep: (run, e, events) => scriptOf(run)?.foeStep?.(run, e, events) ?? false,
    // Warm air: the parts' own, and what a part's story adds (the meadow's lit bowl).
    warm: run => { const more = run ? ready.flatMap(p => p.warmOf?.(run) ?? []) : []; return more.length ? [...WARM, ...more] : WARM; },
    closedGap, goTo, enter,
    /** Where the first flight's caught cloak brings him (a part's `firstLanding`: the Hearth's fire place), or null. */
    firstLanding: ready.find(p => p.firstLanding)?.firstLanding ?? null,
    // Slopes too steep to stand on (over 45°): the part under (x, z) gives the way down, or null.
    steep: (x, z) => BY[partAt(x, z)]?.steep?.(x, z) ?? null,
    // Deep water above the sea (the cave's lake): its surface at (x, z), or null; the sea's rule reads it (sim.js).
    waterAt: (x, z, run) => BY[partAt(x, z)]?.waterAt?.(x, z, run) ?? null,
    // A part's tide (the shore): water over standing ground, ground it will cover, where one comes back to from it.
    ...(ready.some(p => p.drowns) ? { drowns: (run, hero) => BY[partAt(hero.x, hero.z)]?.drowns?.(run, hero) ?? null } : {}),
    wetAt: (run, x, z, y) => BY[partAt(x, z)]?.wetAt?.(run, x, z, y) ?? false,
    backAt: (run, hero) => BY[run.part]?.backAt?.(run, hero) ?? null,
    anchor: part => ANCHORS[part],
    anchors: part => ANCHOR_LISTS[part] ?? [],
    contact: (run, shape, events) => scriptOf(run)?.contact?.(run, shape, events),
    onChoose: (run, id, events, from) => scriptOf(run)?.onChoose?.(run, id, events, from),
    aim: (run, shape) => scriptOf(run)?.aim?.(run, shape),
    // A fresh press of the power key by a thing that answers it (a door, a lectern): the part's action, not the Dawn.
    acts: run => !!scriptOf(run)?.acts?.(run),
    /** The word on the power key for the nearby action (a door: Open), or null. */
    actWord: run => scriptOf(run)?.actWord?.(run) ?? null,
    secretChests: parts.flatMap(p => p.script?.secretChests ?? []),
    ...(memory ? { memory } : {}), ...(hunt ? { hunt } : {}),
    // The things of each part that break, burn and fall, and the step's toys phase (toys.js).
    toys: Object.fromEntries(ready.filter(p => p.toys).map(p => [p.name, p.toys])), phases: { toys: toysPhase },
    // What the pictures and the lab read: the parts as given, their land, the moving platforms between two ticks.
    parts, land, moving, movingAt, closed: CLOSED,
    kept: kept ?? (({ cards }) => cards.length ? null : {}),
    ...extra
  };
  // A part's script reaches its level's ground through this, without importing the list of levels.
  for (const p of ready) if (p.script) p.script.level = level;
  for (const p of ready) for (const spec of p.guardians ?? []) doors.defineGuardian ? doors.defineGuardian(spec) : pending.push(spec);
  return level;
}
