// The world that answers: things break, burn, fall, roll and explode, by data and by rule (build.md 19-22).
// A thing is data in its part's toys.js: `{ id, kind, x, z, y }`. Its kind names a row of MATTER, what each tool does
// to it. The rules keep only state, in `run.world`, as plain data: what fell and which way, what is broken for good,
// the burning cells, and the things that are busy now. No chance anywhere: one seed and one set of presses give the
// same fires, falls and blasts. Splinters, sparks and dust are the picture's alone (view/toys.js).
import { STEP_UP, TALL, fireSpan, overlap } from './space.js';

// The rules this file calls are handed in by sim.js (`bindRules`): the levels import this file for their floors, and
// the rules import the levels, so a plain import would go round in a circle.
const rules = {};
/** sim.js gives the toys the doors of the rules: harm, kindle, ignite, release, touches, levelOf, groundOf, floor. */
export function bindRules(doors) { Object.assign(rules, doors); }

/**
 * What each tool does to each matter: world.md, "Что чем ломается". `fall` is what a falling thing, a blast or a
 * rolling barrel does to it. A missing tool does nothing; a thing that does nothing must look unbreakable.
 * break: breaks after the kind's `tough` hits of that tool; fell: falls away from the blow after `tough` hits;
 * burn: catches fire; fuse: hisses, then goes off; cut, trace, crush: the grass remembers; spark, ring: a sound and a
 * light that say "heavier"; warm, glow: a crystal's light; recede, vanish: the black smoke; kindle: lights the blade;
 * roll: a barrel sets off downhill.
 */
export const MATTER = {
  grass: { sword: 'cut', spear: 'trace', fire: 'burn', hammer: 'crush' },
  bush: { sword: 'break', spear: 'break', fire: 'burn', hammer: 'break' },
  wood: { sword: 'break', spear: 'break', fire: 'burn', hammer: 'break', fall: 'break' },
  tree: { sword: 'fell', fire: 'burn', hammer: 'fell' },
  deadwood: { sword: 'fell', fire: 'burn', hammer: 'fell' },
  // Wet moss: cut away by any edge or crushed; while it lies, the grass under it does not burn (the forest's riddle).
  moss: { sword: 'break', spear: 'break', hammer: 'break' },
  // Thorns: too thick for steel, they burn.
  thorn: { sword: 'spark', spear: 'spark', hammer: 'spark', fire: 'burn' },
  rope: { sword: 'break', spear: 'break', fire: 'burn' },
  clay: { sword: 'break', spear: 'break', hammer: 'break', dawn: 'ring', fall: 'break' },
  cracked: { sword: 'spark', spear: 'spark', hammer: 'break', fall: 'break' },
  column: { hammer: 'fell' },
  crystal: { sword: 'ring', spear: 'ring', fire: 'warm', hammer: 'break', dawn: 'glow', fall: 'break' },
  // The cave's prisms (isle-cave): every blow turns one an eighth round; nothing breaks it.
  prism: { sword: 'turn', spear: 'turn', hammer: 'turn' },
  smoke: { fire: 'recede', dawn: 'vanish' },
  gourd: { sword: 'fuse', spear: 'fuse', fire: 'fuse', hammer: 'fuse', fall: 'fuse' },
  // Bread on a stall: any blow or fall crumbles it; fire only darkens the crust (nothing).
  bread: { sword: 'break', spear: 'break', hammer: 'break', fall: 'break' },
  iron: { sword: 'spark', spear: 'spark', hammer: 'spark', fire: 'fuse' },
  flame: { sword: 'kindle', spear: 'kindle', hammer: 'kindle' },
  fixed: {}
};
export const TOOLS = ['sword', 'spear', 'fire', 'hammer', 'dawn', 'fall'];
/**
 * The sources of hurt the world's things give (`harm` source), each with the event that warned of it first:
 * a fire is seen as it spreads, a fall groans, a fuse hisses, a rope creaks, a barrel rolls.
 */
export const WORLD_HURTS = { fire: 'ignite', tree: 'topple', column: 'topple', gourd: 'hiss', cannon: 'hiss', load: 'creak', barrel: 'roll' };

/**
 * The kinds of things: their matter, size (r around, h high), how they stand in the way (`solid`: circle or box) and
 * whether one can stand on them (`top`), how many hits of a tool they take, and whether their breaking lasts for good.
 */
export const KINDS = {
  crate: { matter: 'wood', r: .5, h: 1, solid: 'box', top: 1 },
  fence: { matter: 'wood', r: .5, h: 1.1, solid: 'box', tough: { sword: 2 } },
  barrel: { matter: 'wood', r: .45, h: 1, solid: 'circle', top: 1, tough: { sword: 2 }, roll: true },
  pot: { matter: 'clay', r: .3, h: .7, solid: 'circle' },
  bush: { matter: 'bush', r: .7, h: 1.1 },
  tree: { matter: 'tree', r: .4, h: 9, solid: 'circle', tough: { sword: 4 }, lasting: true, falls: 'tree' },
  column: { matter: 'column', r: .7, h: 6, solid: 'circle', tough: { hammer: 2 }, lasting: true, falls: 'column' },
  rope: { matter: 'rope', r: .3, h: 1.4 },
  load: { matter: 'fixed', r: .6, h: 1.2, top: 1.2 },
  stone: { matter: 'cracked', r: .9, h: 1.6, solid: 'circle', lasting: true },
  // A cracked stone that fills a gap in a wall to its top; a wooden door (the road check's planted fault).
  wallstone: { matter: 'cracked', r: .8, h: 2.4, solid: 'box', lasting: true },
  crystal: { matter: 'crystal', r: .4, h: 1.2, solid: 'circle' },
  // The cave's (isle-cave): a prism in its socket for the beam; a dull crystal only the hammer breaks, for good.
  prism: { matter: 'prism', r: .6, h: 1.6, solid: 'circle', lasting: true },
  // A cluster of crystals 1.5-4 m high, rose on the cave's road and blue aside: one rings with its note.
  cluster: { matter: 'crystal', r: .9, h: 2.4, solid: 'circle' },
  dull: { matter: 'crystal', r: .9, h: 2, solid: 'circle', lasting: true, tough: { fall: 1 } },
  smoke: { matter: 'smoke', r: 2, h: 4, solid: 'box', lasting: true },
  gourd: { matter: 'gourd', r: .45, h: .8, solid: 'circle' },
  loaf: { matter: 'bread', r: .2, h: .22 },
  cannon: { matter: 'iron', r: 1.2, h: 1.1, solid: 'box', top: 1.1 },
  brazier: { matter: 'flame', r: .35, h: .9, solid: 'circle' },
  post: { matter: 'fixed', r: .2, h: 9, solid: 'circle' },
  seesaw: { matter: 'fixed', r: 5, h: .5, top: .5 },
  // The forest's (four-fires): a dead tree that leans (`lean`, a direction index) falls the way it leans, give or take
  // a sixteenth, and once down it burns along its length, over water too; moss that keeps the grass under it from
  // burning; thorns; a mushroom that throws whoever stands on it `launch` metres up and catches a fall without harm;
  // embers that smoulder for good, lighting their own cell again whenever it is out.
  deadwood: { matter: 'deadwood', r: .45, h: 8, solid: 'circle', tough: { sword: 4 }, lasting: true, falls: 'log', fuel: true, burnsDown: true },
  moss: { matter: 'moss', r: 1, h: .4, damp: true },
  thorn: { matter: 'thorn', r: .8, h: 2.2, solid: 'circle', lasting: true },
  mushroom: { matter: 'fixed', r: 1.1, h: .6, top: .45, launch: 13.5 },
  embers: { matter: 'flame', r: 1, h: .3, solid: 'circle', smoulder: true }
};

const DT = 1 / 60, GRAVITY = 22.5;
/** The fire grid, in metres. */
export const CELL = 2;
const SIDES = [[1, 0], [0, 1], [-1, 0], [0, -1]];
const ANGLE = Math.PI / 8;

// ---------------------------------------------------------------- the index of a level's things

const indexes = new WeakMap();

/** Everything a level's parts give: things by id, the fuel and water of the fire grid, the roads. Built once. */
export function indexOf(level) {
  const cell = CELL;
  if (!level?.toys) return null;
  let index = indexes.get(level);
  if (index) return index;
  const things = [], fields = [], water = [], roads = [];
  for (const part of Object.values(level.toys)) {
    things.push(...part.things);
    fields.push(...part.fields ?? []);
    water.push(...part.water ?? []);
    if (part.road) roads.push(part.road);
  }
  const byId = new Map(things.map(t => [t.id, t]));
  // Cells under moss, by the moss that covers them: they do not burn while it lies.
  const damp = new Map();
  for (const t of things) {
    if (!KINDS[t.kind]?.damp) continue;
    const r = KINDS[t.kind].r;
    for (let i = Math.floor((t.x - r) / cell); i * cell < t.x + r; i++) for (let j = Math.floor((t.z - r) / cell); j * cell < t.z + r; j++) {
      if (Math.hypot((i + .5) * cell - t.x, (j + .5) * cell - t.z) > r) continue;
      const k = key(i, j);
      if (!damp.has(k)) damp.set(k, []);
      damp.get(k).push(t);
    }
  }
  const fuel = new Map();
  for (const f of fields) {
    for (let i = Math.floor(f.x0 / cell); i * cell < f.x1; i++) for (let j = Math.floor(f.z0 / cell); j * cell < f.z1; j++) {
      const x = (i + .5) * cell, z = (j + .5) * cell;
      if (x < f.x0 || x > f.x1 || z < f.z0 || z > f.z1 || water.some(w => inside(w, x, z))) continue;
      fuel.set(key(i, j), { puzzle: Boolean(f.puzzle) });
    }
  }
  index = { things, byId, fuel, water, roads, cell, damp };
  indexes.set(level, index);
  return index;
}

const key = (i, j) => `${i},${j}`;
const inside = (r, x, z) => x >= r.x0 && x <= r.x1 && z >= r.z0 && z <= r.z1;

const logFuel = new WeakMap();
/**
 * The fuel of cell `k`: the level's dry grass, or a fallen dead tree lying over it (its cells along its band, at the
 * height of its top, over water too). `{ puzzle, y }`, y only for a log; null where nothing burns. Moss that lies keeps
 * the grass under it from burning.
 */
export function fuelOf(run, index, k) {
  const grass = index.fuel.get(k);
  if (grass && index.damp.get(k)?.some(t => whole(run, t))) return null;
  if (grass) return grass;
  const w = worldOf(run);
  let logs = logFuel.get(w);
  if (!logs || logs.rev !== w.rev) {
    logs = { rev: w.rev, cells: new Map() };
    for (const id of Object.keys(w.fallen)) {
      const thing = index.byId.get(Number(id));
      if (!thing || !KINDS[thing.kind].fuel) continue;
      const spec = run.tuning.toys[KINDS[thing.kind].falls], band = bandOf(thing, w.fallen[id], spec), y = thing.y + spec.top;
      for (let s = .5; s < spec.length; s += .5) {
        const c = key(Math.floor((thing.x + band.fx * s) / index.cell), Math.floor((thing.z + band.fz * s) / index.cell));
        if (!logs.cells.has(c)) logs.cells.set(c, { puzzle: true, y });
      }
    }
    logFuel.set(w, logs);
  }
  return logs.cells.get(k) ?? null;
}

/** The world's state: kept for good (`fallen`, `broken`) and busy now (`cells`, `toys`). */
export const newWorld = () => ({ fallen: {}, broken: [], charred: [], cells: { burning: [], spent: {}, wet: {} }, toys: {}, touch: {}, rev: 0 });

/** The world of a run, made the first time it is asked for. */
export function worldOf(run) {
  return run.world ??= newWorld();
}

const stateOf = (run, id) => worldOf(run).toys[id] ??= {};
const kindOf = thing => KINDS[thing.kind];

/** Whether a thing still stands as it was made. */
export function whole(run, thing) {
  if (thing.present && !thing.present(run)) return false;
  const w = worldOf(run), st = w.toys[thing.id];
  if (w.broken.includes(thing.id) || thing.id in w.fallen) return false;
  return !st || !st.broken && !st.fall;
}

/** Where a thing is now: a barrel that rolled stops elsewhere. */
export function placeOf(run, thing) {
  const st = run.world?.toys[thing.id];
  if (st?.x !== undefined) return { x: st.x, z: st.z, y: st.y };
  return st?.y !== undefined ? { x: thing.x, z: thing.z, y: st.y } : thing;
}

// ---------------------------------------------------------------- directions of a fall

/** One of 16 directions, as an index, from a vector. */
export const dirIndex = (dx, dz) => ((Math.round(Math.atan2(dz, dx) / ANGLE) % 16) + 16) % 16;
/** The vector of a direction index. */
export const dirOf = d => ({ fx: Math.cos(d * ANGLE), fz: Math.sin(d * ANGLE) });

/** The band a felled thing lies in: from its foot along its direction, `length` long and `width` wide. */
export function bandOf(thing, d, spec) {
  const { fx, fz } = dirOf(d);
  return { x: thing.x, z: thing.z, fx, fz, length: spec.length, width: spec.width };
}

/** How far (x, z) is outside a band; 0 or less is inside. */
export function bandGap(band, x, z) {
  const dx = x - band.x, dz = z - band.z;
  const along = dx * band.fx + dz * band.fz, across = Math.abs(dx * band.fz - dz * band.fx);
  return Math.hypot(along - Math.max(0, Math.min(band.length, along)), Math.max(0, across - band.width / 2));
}

/** Whether a felled band crosses the road of the story: there it crumbles into rubble one can walk over. */
export function onRoad(index, band) {
  for (const road of index.roads) for (const line of road.lines) for (let i = 1; i < line.length; i++) {
    const [ax, az] = line[i - 1], [bx, bz] = line[i], length = Math.hypot(bx - ax, bz - az);
    for (let s = 0; s <= length; s += .5) {
      const x = ax + (bx - ax) * s / length, z = az + (bz - az) * s / length;
      if (bandGap(band, x, z) <= road.width / 2) return true;
    }
  }
  return false;
}

// ---------------------------------------------------------------- what stands and what one stands on

const cache = new WeakMap();
// While a thing asks what lies under it, it does not count itself.
let skipping = null;

/** The floor under (x, z) not above y + a step, for a thing: everything but the thing itself. */
function floorOf(run, x, z, y, skip = null) {
  skipping = skip;
  try { return rules.floor(run, x, z, y); } finally { skipping = null; }
}

/** Moves a body as walls allow, past every solid but its own. */
function slideOf(run, body, dx, dz, radius, own = null) {
  const solids = (run.solids ?? []).filter(c => c.name !== own);
  rules.groundOf(run).slide(body, dx, dz, radius, run.gates, solids);
  return body;
}

/** The supports and solids of the world now: rebuilt only when something changed shape. */
function shapesOf(run, index) {
  const w = worldOf(run), had = cache.get(run);
  if (had && had.rev === w.rev && had.world === w && run.tick < had.until) return had;
  // `until`: the first tick a timed state (smoke that comes back, a fall that leaves its lean) changes a shape by itself.
  let until = Infinity;
  const tuning = run.tuning.toys, supports = [], solids = [];
  for (const thing of index.things) {
    const kind = kindOf(thing), st = w.toys[thing.id], { x, z, y } = placeOf(run, thing);
    if (thing.id in w.fallen) {
      const spec = tuning[kind.falls], band = bandOf(thing, w.fallen[thing.id], spec);
      const rubble = rubbleOf(index, thing, w.fallen[thing.id], band);
      const top = rubble ? (spec.rubble ?? spec.top) : spec.top;
      supports.push({ id: thing.id, top: y + top, band: { ...band, width: rubble ? spec.width + .4 : spec.width } });
      if (!rubble && top > STEP_UP) {
        for (let s = .5; s < spec.length; s += 1) {
          solids.push({ x: x + band.fx * s, z: z + band.fz * s, r: spec.width / 2, low: y, high: y + top - STEP_UP, name: `toy-${thing.id}` });
        }
      }
      continue;
    }
    if (st?.fall && run.tick - st.fall.at < tuning[kind.falls].warn) until = Math.min(until, st.fall.at + tuning[kind.falls].warn);
    if (thing.present && !thing.present(run) || w.broken.includes(thing.id) || st?.broken || st?.fall && run.tick - st.fall.at >= tuning[kind.falls].warn) continue;
    if (thing.kind === 'smoke' && (st?.recede ?? 0) > run.tick) {
      until = Math.min(until, st.recede);
      continue;
    }
    if (thing.kind === 'load') {
      // A load hangs high over the ground until its rope lets go; where it lies it is a box one climbs.
      const ly = st?.y ?? thing.y;
      supports.push({ id: thing.id, top: ly + kind.top, box: { x0: x - kind.r, x1: x + kind.r, z0: z - kind.r, z1: z + kind.r } });
      solids.push({ box: true, x, z, hx: kind.r, hz: kind.r, r: kind.r, low: ly, high: ly + kind.top - STEP_UP, name: `toy-${thing.id}` });
      continue;
    }
    const top = kind.top !== undefined ? y + kind.top : null;
    if (thing.kind === 'seesaw') {
      const half = thing.length / 2, side = thing.width / 2;
      const box = thing.axis === 'x' ? { x0: x - half, x1: x + half, z0: z - side, z1: z + side } : { x0: x - side, x1: x + side, z0: z - half, z1: z + half };
      supports.push({ id: thing.id, top, box });
      continue;
    }
    const [hx, hz] = boxOf(thing, kind);
    const turn = thing.hx !== undefined && thing.hz !== undefined ? thing.turn : undefined;
    if (top !== null) supports.push({ id: thing.id, top, box: { x0: x - hx, x1: x + hx, z0: z - hz, z1: z + hz } });
    if (!kind.solid) continue;
    const high = top !== null && top - y > STEP_UP ? top - STEP_UP : y + kind.h;
    // A box also gives `r`, so a ray that knows only discs (enemies.js clearRay) still meets it.
    solids.push(kind.solid === 'box' ? { box: true, x, z, hx, hz, ...(turn === undefined ? {} : { turn }), r: Math.max(hx, hz), low: y, high, name: `toy-${thing.id}` }
      : { x, z, r: kind.r, low: y, high, name: `toy-${thing.id}` });
  }
  const shapes = { rev: w.rev, world: w, until, supports, solids };
  cache.set(run, shapes);
  return shapes;
}

/** Whether a fall lies across the road, worked out once for each thing and way. */
function rubbleOf(index, thing, d, band) {
  const memo = index.rubble ??= new Map(), k = `${thing.id}:${d}:${band.length}:${band.width}`;
  if (!memo.has(k)) memo.set(k, onRoad(index, band));
  return memo.get(k);
}

/** Half the sizes of a box-shaped thing along x and z. */
function boxOf(thing, kind) {
  if (thing.hx !== undefined && thing.hz !== undefined) return [thing.hx, thing.hz];
  if (thing.kind === 'fence') return [thing.length / 2, .12];
  if (thing.kind === 'smoke') return [thing.w / 2, thing.d / 2];
  if (thing.kind === 'cannon') return Math.abs(thing.fx) > .5 ? [1.2, .5] : [.5, 1.2];
  return [kind.r, kind.r];
}

/** The highest thing to stand on at (x, z) not above `limit`: `{ y, id }`, or null. For the level's floor. */
export function toyFloor(run, x, z, limit) {
  const index = indexOf(rules.levelOf(run));
  if (!index) return null;
  let best = null;
  for (const s of shapesOf(run, index).supports) {
    if (s.id === skipping || s.top > limit || best && s.top < best.y) continue;
    if (s.band ? bandGap(s.band, x, z) > 0 : !inside(s.box, x, z)) continue;
    best = { y: s.top, id: s.id, move: null };
  }
  return best;
}

/** The solids of the world now, for the level's `solids`. */
export function toySolids(run) {
  const index = indexOf(rules.levelOf(run));
  return index ? shapesOf(run, index).solids : [];
}

/** Things one may stand on that never go away: a safe place may be on them. */
export const fixedToy = (level, id) => {
  const thing = level?.toys && indexOf(level).byId.get(id);
  return Boolean(thing && ['tree', 'column', 'seesaw', 'cannon'].includes(thing.kind));
};

// ---------------------------------------------------------------- blows

/**
 * Whether a thing only the hammer breaks stands in reach ahead of (x, z) facing (fx, fz): cracked stone, a column, the
 * cave's dull crystal (not a crystal that rings). With the hammer won, a strike at one is the hammer's blow (arsenal.js).
 */
export function hammerTarget(run, x, z, fx, fz, reach) {
  const index = indexOf(rules.levelOf?.(run));
  if (!index) return null;
  for (const thing of index.things) {
    const kind = kindOf(thing), m = MATTER[kind.matter];
    if (!m || !['break', 'fell'].includes(m.hammer) || ['break', 'fell', 'cut'].includes(m.sword)) continue;
    if (kind.matter === 'crystal' && thing.kind !== 'dull') continue;
    if (!whole(run, thing)) continue;
    const at = placeOf(run, thing), dx = at.x - x, dz = at.z - z, d = Math.hypot(dx, dz);
    if (d > reach + kind.r) continue;
    if (d > .3 && (dx * fx + dz * fz) / d < .3) continue;
    return thing;
  }
  return null;
}

/** The tool a blow is: the Dawn, the hammer, the spear, or the sword (a foe's blow cuts as a sword does). */
const toolOf = blow => blow.name === 'dawn' ? 'dawn' : blow.weapon === 'hammer' ? 'hammer' : blow.weapon === 'spear' ? 'spear' : 'sword';
const bodyOf = (thing, at) => ({ x: at.x, z: at.z, low: at.y, high: at.y + kindOf(thing).h });

/**
 * One blow touches the things, the grass and the water in its shape: each thing once a blow.
 * blow = { id, by, weapon, flame, power, dir, shape }. A flaming blade also sets alight what burns.
 */
export function hit(run, blow, events) {
  const level = rules.levelOf(run), index = indexOf(level);
  if (!index) return;
  const w = worldOf(run), tool = toolOf(blow), shape = blow.shape, hero = blow.by === 'hero';
  const touched = (w.touch[blow.id] ??= { ids: [], grass: false }).ids;
  // Things fall and roll away from whoever struck: the hero, the foe, or for a lone blow its own middle.
  const actor = hero ? run.hero : blow.foe ?? shape;
  // A blow pushes along its own way: a tree struck from close by falls where the blow went, not where the body slid.
  // Only the player begins a new fire; a burning foe's blow carries the fire it carries (build.md 19).
  const origin = hero ? shape : blow.flame ? blow.foe?.fireFrom : null;
  const ctx = { by: hero ? 'hero' : origin?.by ?? null, x: actor.x, z: actor.z, ox: origin?.x, oz: origin?.z, foe: blow.foe, fx: blow.dir?.fx, fz: blow.dir?.fz };
  for (const thing of index.things) {
    const at = placeOf(run, thing);
    if (Math.abs(at.x - shape.x) > 14 || Math.abs(at.z - shape.z) > 14) continue;
    if (thing.present && !thing.present(run) || touched.includes(thing.id) || !rules.touches(shape, bodyOf(thing, at), kindOf(thing).r)) continue;
    touched.push(thing.id);
    const burning = (w.toys[thing.id]?.burn ?? 0) > run.tick;
    // The Dawn is light, not flame: it lights no blade and no fire.
    if (hero && tool !== 'dawn' && (thing.kind === 'brazier' || burning)) rules.kindle(run, events);
    if (!whole(run, thing)) continue;
    // A burning blade sets what burns alight first, so a crate it strikes burns instead of splintering at once.
    const flame = blow.flame && tool !== 'dawn' && MATTER[kindOf(thing).matter].fire;
    if (flame === 'burn') apply(run, thing, 'fire', ctx, events);
    if ((run.world.toys[thing.id]?.burn ?? 0) <= run.tick) apply(run, thing, tool, ctx, events);
    if (flame && flame !== 'burn' && whole(run, thing)) apply(run, thing, 'fire', ctx, events);
    // The world stops a moment when the hero breaks a thing: longer for what falls or lasts.
    if (hero && !whole(run, thing)) run.freeze = Math.max(run.freeze ?? 0, run.tuning.toys.freeze[kindOf(thing).lasting ? 1 : 0]);
  }
  grassHit(run, index, blow, tool, ctx, events);
}

/** A blow over the grass: it cuts, lights or splashes the cells it covers. */
function grassHit(run, index, blow, tool, ctx, events) {
  const { cell } = index, shape = blow.shape, w = worldOf(run);
  const reach = (shape.r ?? 0) + (shape.length ?? 0) + 1;
  const i0 = Math.floor((shape.x - reach) / cell), i1 = Math.floor((shape.x + reach) / cell);
  const j0 = Math.floor((shape.z - reach) / cell), j1 = Math.floor((shape.z + reach) / cell);
  let grass = false, water = false;
  const first = !w.touch[blow.id]?.grass;
  for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) {
    const x = (i + .5) * cell, z = (j + .5) * cell, y = rules.groundOf(run).height(x, z);
    if (!rules.touches(shape, { x, z, low: y, high: y + .8 }, cell * .5)) continue;
    const k = key(i, j);
    if (index.water.some(r => inside(r, x, z) && shapeLow(shape) <= r.y + .3)) water = true;
    if (!fuelOf(run, index, k)) continue;
    grass = true;
    if (w.cells.burning.some(b => b.k === k) && blow.by === 'hero' && tool !== 'dawn') rules.kindle(run, events);
    if (blow.flame && tool !== 'dawn') light(run, index, i, j, blow.by === 'hero' ? { ...ctx, ox: x, oz: z } : ctx, events);
  }
  if (grass && first) {
    (w.touch[blow.id] ??= { ids: [], grass: false }).grass = true;
    const how = MATTER.grass[tool];
    if (how) events.push({ type: 'grass', how, x: shape.x, z: shape.z, r: reach - 1 });
  }
  if (water && blow.by === 'hero') splash(run, index, shape.x, shape.z, events);
}

const shapeLow = shape => shape.low ?? -Infinity;

/** Water thrown up: the blade goes out, the grass near by is wet and will not burn for a while. */
function splash(run, index, x, z, events) {
  const w = worldOf(run), { cell, } = index, t = run.tuning.toys;
  if (run.hero.litUntil > run.tick) {
    run.hero.litUntil = run.tick;
    events.push({ type: 'quench', x: run.hero.x, z: run.hero.z });
  }
  for (let i = Math.floor((x - 3) / cell); i <= Math.floor((x + 3) / cell); i++) {
    for (let j = Math.floor((z - 3) / cell); j <= Math.floor((z + 3) / cell); j++) {
      const k = key(i, j);
      w.cells.wet[k] = run.tick + t.wet;
      w.cells.burning = w.cells.burning.filter(b => b.k !== k || (w.cells.spent[k] = 1, false));
    }
  }
  for (const thing of index.things) {
    const st = w.toys[thing.id], at = placeOf(run, thing);
    if (Math.hypot(at.x - x, at.z - z) > 3 || Math.abs(at.y - run.hero.y) > 2) continue;
    // Wet now: it will not catch for as long as wet grass will not.
    stateOf(run, thing.id).wet = run.tick + t.wet;
    if (!((st?.burn ?? 0) > run.tick)) continue;
    delete st.burn;
    events.push({ type: 'quench', id: thing.id, x: at.x, z: at.z });
  }
  events.push({ type: 'splash', x, z });
}

/**
 * What a tool does to one thing, by its matter. `ctx` says who began it (`by`), where it came from (x, z), and for a
 * fire where that fire began (ox, oz).
 */
export function apply(run, thing, tool, ctx, events) {
  const kind = kindOf(thing), how = MATTER[kind.matter][tool], st = stateOf(run, thing.id), tuning = run.tuning.toys;
  const at = placeOf(run, thing);
  if (!how) return null;
  const worn = () => {
    const tough = kind.tough?.[tool] ?? 1;
    st.worn = (st.worn ?? 0) + 1;
    if (st.worn >= tough) return true;
    events.push({ type: 'wear', id: thing.id, kind: thing.kind, n: st.worn, of: tough, x: at.x, z: at.z });
    return false;
  };
  switch (how) {
    case 'break':
      if (kind.roll && tool === 'spear') return roll(run, thing, ctx, events);
      if (worn()) breakThing(run, thing, tool === 'hammer' && kind.matter === 'crystal' ? 'shatter' : tool, events, ctx.by);
      break;
    case 'fell':
      if (worn()) fell(run, thing, ctx.fx !== undefined ? dirIndex(ctx.fx, ctx.fz) : dirIndex(at.x - ctx.x, at.z - ctx.z), ctx, events);
      break;
    case 'burn': {
      // A fire needs where it began, and goes no farther from there than its reach.
      if ((st.burn ?? 0) > run.tick || (st.wet ?? 0) > run.tick || ctx.ox === undefined || Math.hypot(at.x - ctx.ox, at.z - ctx.oz) > tuning.reach + 1e-9) break;
      st.burn = run.tick + tuning.burns[kind.matter];
      st.lit = run.tick;
      Object.assign(st, { by: ctx.by, ox: ctx.ox, oz: ctx.oz });
      bump(run);
      events.push({ type: 'ignite', id: thing.id, x: at.x, z: at.z });
      const index = indexOf(rules.levelOf(run));
      const ci = Math.floor(at.x / index.cell), cj = Math.floor(at.z / index.cell);
      if (Math.abs(rules.groundOf(run).height((ci + .5) * index.cell, (cj + .5) * index.cell) - at.y) <= 1.5) light(run, index, ci, cj, { ...ctx, ox: st.ox, oz: st.oz }, events);
      break;
    }
    case 'spark':
      events.push({ type: 'spark', id: thing.id, kind: thing.kind, x: at.x, z: at.z });
      break;
    case 'ring':
      events.push({ type: 'ring', id: thing.id, kind: thing.kind, x: at.x, z: at.z, ...thing.note !== undefined ? { note: thing.note } : {} });
      // Rung by a foe's blow, the sound is that foe's own: it does not call it (cave/noise.js `heard`).
      events.push({ type: 'noise', id: thing.id, x: at.x, z: at.z, y: at.y, r: thing.call ?? tuning.ring, ...ctx.foe ? { by: ctx.foe.id } : {} });
      // A crystal of the cave that has a note shines a moment when it rings (isle-cave).
      if (thing.note !== undefined && kind.matter === 'crystal') st.chime = run.tick + tuning.crystal.chime;
      break;
    case 'turn':
      // A prism turns an eighth round, clockwise seen from above, with its note (isle-cave). Only the hero's blow
      // turns it: a foe striking at its ring would undo the riddle.
      if (ctx.by !== 'hero') break;
      st.turn = ((st.turn ?? 0) + 1) % 8;
      bump(run);
      events.push({ type: 'turn', id: thing.id, n: st.turn, x: at.x, z: at.z, ...thing.note !== undefined ? { note: thing.note } : {} });
      events.push({ type: 'noise', id: thing.id, x: at.x, z: at.z, y: at.y, r: thing.call ?? tuning.ring });
      break;
    case 'warm':
      st.warm = run.tick + tuning.crystal.warm;
      events.push({ type: 'warm', id: thing.id, x: at.x, z: at.z });
      break;
    case 'glow':
      st.glow = run.tick + tuning.crystal.glow;
      events.push({ type: 'glow', id: thing.id, x: at.x, z: at.z });
      events.push({ type: 'noise', x: at.x, z: at.z, y: at.y, r: tuning.crystal.call });
      break;
    case 'recede':
      st.recede = run.tick + tuning.smoke.recede;
      bump(run);
      events.push({ type: 'recede', id: thing.id, x: at.x, z: at.z });
      break;
    case 'vanish':
      breakThing(run, thing, 'dawn', events);
      break;
    case 'fuse':
      if (st.fuse || (st.reload ?? 0) > run.tick) break;
      // A fuse lit by the player begins a fire where it bursts; one lit by a foe's blow alone begins none.
      st.fuse = { at: run.tick + (ctx.chain ? tuning.gourd.chain : thing.kind === 'cannon' ? tuning.cannon.fuse : tuning.gourd.fuse),
        since: run.tick, by: ctx.by, ...ctx.chain || ctx.by !== 'hero' ? { ox: ctx.ox, oz: ctx.oz } : { ox: at.x, oz: at.z }, from: tool };
      events.push({ type: 'hiss', id: thing.id, kind: thing.kind, x: at.x, z: at.z, ticks: st.fuse.at - run.tick });
      break;
    case 'kindle':
      if (ctx.by === 'hero') rules.kindle(run, events);
      break;
  }
  return how;
}

/** The world changed shape: what stands and what one stands on is worked out again. */
const bump = run => { worldOf(run).rev++; };

/** A thing breaks: for good if it is of a lasting kind, else until the next rest. */
export function breakThing(run, thing, how, events, by = null) {
  const w = worldOf(run), st = stateOf(run, thing.id), at = placeOf(run, thing);
  if (kindOf(thing).lasting) {
    if (!w.broken.includes(thing.id)) w.broken.push(thing.id);
    w.broken.sort((a, b) => a - b);
    delete w.toys[thing.id];
  } else {
    for (const name of Object.keys(st)) if (!['x', 'z', 'y'].includes(name)) delete st[name];
    st.broken = true;
  }
  bump(run);
  events.push({ type: 'break', id: thing.id, kind: thing.kind, how, x: at.x, z: at.z, y: at.y });
  if (thing.kind === 'rope') letGo(run, thing, events, by);
}

// ---------------------------------------------------------------- falls

/** A tree or a column starts to fall in direction `d`: it shows and groans `warn` ticks before it moves. */
export function fell(run, thing, d, ctx, events) {
  const st = stateOf(run, thing.id);
  if (st.fall || !whole(run, thing)) return;
  // A leaning tree falls the way it leans, give or take a sixteenth: toward the side the blow pushed.
  if (thing.lean !== undefined) {
    const off = ((d - thing.lean + 24) % 16) - 8;
    d = (thing.lean + Math.max(-1, Math.min(1, off)) + 16) % 16;
  }
  st.fall = { dir: d, at: run.tick, by: ctx.by ?? null, ox: ctx.ox, oz: ctx.oz };
  delete st.burn;
  bump(run);
  events.push({ type: 'topple', id: thing.id, dir: d, kind: thing.kind, x: thing.x, z: thing.z, warn: run.tuning.toys[kindOf(thing).falls].warn });
}

/** A fall lands: everyone in its band is hit hard, the things there take the fall; then it lies as a bridge or wall. */
function land(run, index, thing, events) {
  const w = worldOf(run), st = w.toys[thing.id], kind = kindOf(thing), spec = run.tuning.toys[kind.falls];
  const band = bandOf(thing, st.fall.dir, spec), by = st.fall.by;
  w.fallen[thing.id] = st.fall.dir;
  delete w.toys[thing.id];
  bump(run);
  const mid = { x: thing.x + band.fx * spec.length * .6, z: thing.z + band.fz * spec.length * .6 };
  events.push({ type: 'thud', id: thing.id, kind: thing.kind, dir: st.fall.dir, ...mid, rubble: onRoad(index, band), power: kind.falls === 'column' ? 1 : .7 });
  events.push({ type: 'noise', ...mid, y: thing.y, r: 16 });
  const reach = (body, radius) => bandGap(band, body.x, body.z) <= radius && overlap({ low: thing.y - .5, high: thing.y + 2.5 }, body);
  // A dead tree that fell burning lights its own length where it lands: its fire goes on along the log.
  // The first cell of its length that has not burned yet takes the fire (its foot's cell may have burned out already).
  if (kind.fuel && st.fall.ox !== undefined) {
    for (let s = 1; s < spec.length; s += 1) {
      const i = Math.floor((thing.x + band.fx * s) / index.cell), j = Math.floor((thing.z + band.fz * s) / index.cell);
      if (light(run, index, i, j, { by: by, ox: st.fall.ox, oz: st.fall.oz }, events)) break;
    }
  }
  hurtBodies(run, reach, { hearts: spec.hearts, foe: spec.foe, way: 'fall', source: thing.kind, id: thing.id, since: st.fall.at, by, weight: spec.weight, x: thing.x, z: thing.z }, events);
  for (const other of index.things) {
    if (other === thing || !whole(run, other)) continue;
    const at = placeOf(run, other);
    if (bandGap(band, at.x, at.z) <= kindOf(other).r && overlap({ low: thing.y - .5, high: thing.y + 2.5 }, bodyOf(other, at))) {
      apply(run, other, 'fall', { by, x: thing.x, z: thing.z, ox: st.fall.ox, oz: st.fall.oz }, events);
    }
  }
}

/**
 * Hurts the hero by a thing of the world. `since` is when that very hazard first showed itself (a groan, a hiss, a
 * creak, a roll, the fire's front next door): the `peril` event names it, so the inspector checks each hurt against its
 * own warning (spec falls: 30 ticks at least).
 */
function hurtHero(run, hurt, events) {
  if (hurt.since !== undefined && run.tick - hurt.since < run.tuning.toys.warning) return false;
  const took = rules.harm(run, run.hero, { amount: hurt.hearts, way: hurt.way, source: hurt.source, by: hurt.by, weight: hurt.weight, x: hurt.x, z: hurt.z }, events);
  // Right after the hurt it explains: the inspector pairs the two.
  if (took) events.push({ type: 'peril', source: hurt.source, id: hurt.id ?? null, since: hurt.since ?? null });
  return took;
}

/** Hurts every body that `reach` touches: the hero in hearts, foes in hit points, guardians by their own engine. */
function hurtBodies(run, reach, hurt, events, push) {
  const { hero } = run;
  if (reach({ x: hero.x, z: hero.z, y: hero.y, tall: TALL }, run.tuning.hero.radius)) hurtHero(run, hurt, events);
  for (const e of run.enemies) {
    if (!e.hp || ['dead', 'dying'].includes(e.state) || e.y === undefined && !e.guardian) continue;
    const body = { x: e.x, z: e.z, y: e.y ?? 0, tall: e.tall ?? TALL };
    const direct = e.hitParts && hurt.source === 'cannon';
    if (direct ? hurt.target !== e.id : !reach(body, e.radius)) continue;
    rules.harm(run, e, { amount: hurt.foe, way: direct ? 'fall' : hurt.way, source: hurt.source, by: hurt.by, x: hurt.x, z: hurt.z }, events);
    if (push && e.hp && !e.guardian) {
      const dx = e.x - hurt.x, dz = e.z - hurt.z, d = Math.hypot(dx, dz) || 1;
      rules.release(run, e);
      Object.assign(e, { thrown: true, state: 'flinch', stateTick: 0, stateTicks: 20, request: null, shoved: run.tick });
      slideOf(run, e, dx / d * push, dz / d * push, e.radius);
      e.thrown = false;
    }
  }
}

// ---------------------------------------------------------------- fire

/**
 * Sets the cell (i, j) alight if it is dry grass that has not burned since the last rest, is not wet, and lies within
 * the reach of where this fire began (ctx.ox, ctx.oz). The oldest cells go out to keep the count; a puzzle's never do.
 */
export function light(run, index, i, j, ctx, events) {
  const t = run.tuning.toys, { cell } = index, k = key(i, j), cells = worldOf(run).cells;
  const fuel = fuelOf(run, index, k);
  if (!fuel || cells.spent[k] || (cells.wet[k] ?? 0) > run.tick || cells.burning.some(b => b.k === k)) return false;
  const x = (i + .5) * cell, z = (j + .5) * cell;
  if (ctx.ox === undefined || Math.hypot(x - ctx.ox, z - ctx.oz) > t.reach + 1e-9) return false;
  if (cells.burning.length >= t.cells) {
    const oldest = cells.burning.findIndex(b => !fuelOf(run, index, b.k)?.puzzle);
    if (oldest < 0) return false;
    cells.spent[cells.burning[oldest].k] = 1;
    cells.burning.splice(oldest, 1);
  }
  // seen: when this front first showed itself, the burning neighbour it came from or its own start.
  cells.burning.push({ k, i, j, at: run.tick, seen: ctx.seen ?? run.tick, ox: ctx.ox, oz: ctx.oz, by: ctx.by ?? null });
  events.push({ type: 'ignite', x, z });
  return true;
}

/** Fire under the hero: a second's grace over the toys' warning (ticks), the step it throws him out (m), the rest after. */
export const FIRE_GRACE = 30, FIRE_STEP = 1.2, FIRE_REST = 90;
/** One tick of every fire: cells spread and go out, burn whoever stands in them, light the things on them. */
function burnCells(run, index, events) {
  const t = run.tuning.toys, cells = worldOf(run).cells, { cell } = index, { hero } = run;
  const now = [...cells.burning];
  for (const b of now) {
    // A cell put out this tick to keep the count neither spreads nor burns.
    if (!cells.burning.includes(b)) continue;
    const age = run.tick - b.at;
    if (age >= t.burn) {
      cells.burning = cells.burning.filter(o => o !== b);
      cells.spent[b.k] = 1;
      events.push({ type: 'burnt', x: (b.i + .5) * cell, z: (b.j + .5) * cell });
      continue;
    }
    const ctx = { by: b.by, ox: b.ox, oz: b.oz, seen: b.at };
    if (age === t.spread) for (const [di, dj] of SIDES) light(run, index, b.i + di, b.j + dj, ctx, events);
    // It may have been put out to make room for its own neighbour.
    if (!cells.burning.includes(b)) continue;
    // A log burns at its own top, not on the water under it.
    const x0 = b.i * cell, z0 = b.j * cell;
    const y = fuelOf(run, index, b.k)?.y ?? rules.groundOf(run).height(x0 + cell / 2, z0 + cell / 2), flame = fireSpan(y);
    const within = body => body.x >= x0 && body.x < x0 + cell && body.z >= z0 && body.z < z0 + cell && overlap(flame, body);
    // Embers that smoulder for good warm, never burn: the cell under them hurts nobody (the second blind player).
    // Burning grass under him (the driver, 28 Dec: three hearts in five seconds for solving a riddle punished the clever):
    // a cell newly alight waits a second before it hurts (FIRE_GRACE over the toys' warning), costs ONE heart, throws him
    // a step out toward the unburnt side, and then leaves him alone FIRE_REST ticks.
    if (within({ x: hero.x, z: hero.z, y: hero.y, tall: TALL }) && !smoulderCell(index, b.k) && !(hero.fireRest > run.tick)) {
      const took = hurtHero(run, { hearts: 1, way: 'fire', source: 'fire', id: b.k, since: (b.seen ?? b.at) + FIRE_GRACE, by: b.by, x: hero.x, z: hero.z }, events);
      if (took) {
        let ax = 0, az = 0;
        for (const o of cells.burning) { const dx = hero.x - (o.i + .5) * cell, dz = hero.z - (o.j + .5) * cell, d = Math.hypot(dx, dz); if (d < 4) { ax += dx / (d + .5); az += dz / (d + .5); } }
        const n = Math.hypot(ax, az);
        if (n > 1e-6 && !['held', 'fallen', 'down'].includes(hero.state)) rules.groundOf(run).slide(hero, ax / n * FIRE_STEP, az / n * FIRE_STEP, run.tuning.hero.radius, run.gates, run.solids);
        hero.fireRest = run.tick + FIRE_REST;
      }
      rules.kindle(run, events);
    }
    for (const e of run.enemies) {
      if (!e.hp || e.guardian || e.y === undefined || !within({ x: e.x, z: e.z, y: e.y, tall: e.tall ?? TALL })) continue;
      if (!(e.burnUntil > run.tick)) {
        rules.ignite(run, e, events);
        e.fireFrom = { x: b.ox, z: b.oz, by: b.by };
      }
    }
    if (age % t.fireGap === 0) {
      for (const thing of index.things) {
        const at = placeOf(run, thing);
        if (at.x < x0 - .5 || at.x > x0 + cell + .5 || at.z < z0 - .5 || at.z > z0 + cell + .5 || !whole(run, thing)) continue;
        if (Math.abs(at.y - y) > 1.5) continue;
        apply(run, thing, 'fire', { ...ctx, x: (b.i + .5) * cell, z: (b.j + .5) * cell }, events);
      }
    }
  }
}

/** Burning foes carry the fire where they run: the cell under each burns, still bound to where that fire began. */
function burningFoes(run, index, events) {
  for (const e of run.enemies) {
    if (!e.hp || e.guardian || e.y === undefined) continue;
    if (inWater(index, e)) {
      if (e.burnUntil > run.tick) {
        Object.assign(e, { burn: 0, burnUntil: run.tick });
        events.push({ type: 'quench', id: e.id, x: e.x, z: e.z });
      }
      continue;
    }
    if (!(e.burnUntil > run.tick)) {
      delete e.fireFrom;
      continue;
    }
    // A foe set alight by a burning neighbour carries that neighbour's fire; one the hero's blade lit carries a fire
    // begun by the player where it was struck.
    e.fireFrom ??= run.enemies.find(o => o !== e && o.fireFrom && o.burnUntil > run.tick && Math.hypot(o.x - e.x, o.z - e.z) <= 2.4)?.fireFrom
      ?? { x: e.x, z: e.z, by: 'hero' };
    const i = Math.floor(e.x / index.cell), j = Math.floor(e.z / index.cell);
    // A burning foe on a bridge does not light the grass far under it.
    if (Math.abs(e.y - rules.groundOf(run).height((i + .5) * index.cell, (j + .5) * index.cell)) > 1.5) continue;
    light(run, index, i, j, { by: e.fireFrom.by, ox: e.fireFrom.x, oz: e.fireFrom.z }, events);
  }
}

const inWater = (index, body) => index.water.some(r => inside(r, body.x, body.z) && (body.y ?? -Infinity) <= r.y + .2);

// ---------------------------------------------------------------- the phase

/**
 * The toys phase of the isle's step, after the hero's blows and before the foes': blows of both touch the things,
 * fires spread, falls land, fuses go off, loads drop, barrels roll, the cannon shoots.
 */
export function toysPhase(run, at) {
  const index = indexOf(rules.levelOf(run));
  if (!index) return;
  const w = worldOf(run), events = at.events;
  // The blows remember what they touched until they end: the hero's by id, a foe's charge by its mark.
  const live = new Set([...(at.blows ?? []).map(b => String(b.id)), ...(run.marks ?? []).map(m => `m${m.id}`)]);
  for (const id of Object.keys(w.touch)) if (!live.has(id)) delete w.touch[id];
  for (const blow of at.blows ?? []) hit(run, blow, events);
  // The foes' blows that land this tick break what is fragile too.
  for (const mark of run.marks ?? []) {
    const e = run.enemies.find(foe => foe.id === mark.enemyId);
    if (!e || mark.done) continue;
    const flame = e.burnUntil > run.tick, dir = { fx: e.fx, fz: e.fz };
    if (mark.travel !== undefined) {
      // A charge breaks what it runs through, all the way.
      if (e.state === 'strike' || run.tick >= mark.due) hit(run, { id: `m${mark.id}`, by: e.id, weapon: 'sword', flame, dir, foe: e,
        shape: { kind: 'circle', x: e.x, z: e.z, r: e.radius + .3, low: mark.low, high: mark.high } }, events);
      continue;
    }
    if (mark.due !== run.tick) continue;
    // A white blow the hero answers in time never lands: it breaks nothing. The same test as blows.js `counter`.
    if (answered(run, e, mark)) continue;
    hit(run, { id: `m${mark.id}`, by: e.id, weapon: 'sword', flame, dir, shape: mark, foe: e }, events);
  }
  if (inWater(index, run.hero) && run.hero.litUntil > run.tick) {
    run.hero.litUntil = run.tick;
    events.push({ type: 'quench', x: run.hero.x, z: run.hero.z });
  }
  smoulder(run, index, events);
  burnCells(run, index, events);
  burningFoes(run, index, events);
  for (const id of Object.keys(w.toys).map(Number)) {
    const thing = index.byId.get(id), st = w.toys[id];
    if (thing && st) busy(run, index, thing, st, events);
  }
  flung(run, events);
  bounce(run, index, events);
  for (const e of events) {
    if (e.type !== 'land' || e.height < run.tuning.toys.seesaw.hard) continue;
    const seesaw = index.byId.get(run.hero.on);
    if (seesaw?.kind === 'seesaw') launch(run, seesaw, run.hero, events);
  }
}

/** Whether cell `k` is the bed of smouldering embers. */
function smoulderCell(index, k) {
  index.smoulderKeys ??= new Set(index.things.filter(t => KINDS[t.kind]?.smoulder).map(t => key(Math.floor(t.x / index.cell), Math.floor(t.z / index.cell))));
  return index.smoulderKeys.has(k);
}

/** How near the hero smouldering embers burn. */
const SMOULDER_NEAR = 80;

/** Embers that smoulder for good light their own cell again whenever it is out: a fire that is always there. */
function smoulder(run, index, events) {
  const cells = worldOf(run).cells;
  for (const thing of index.smoulder ??= index.things.filter(t => KINDS[t.kind]?.smoulder)) {
    // Only where the hero may see it: far off it waits, and wakes as he comes.
    if (Math.hypot(thing.x - run.hero.x, thing.z - run.hero.z) > SMOULDER_NEAR) continue;
    const i = Math.floor(thing.x / index.cell), j = Math.floor(thing.z / index.cell), k = key(i, j);
    if (cells.burning.some(b => b.k === k)) continue;
    delete cells.spent[k];
    light(run, index, i, j, { by: null, ox: thing.x, oz: thing.z }, events);
  }
}

/** The vertical speed that carries a body `metres` up under the hero's gravity. */
const upTo = metres => Math.sqrt(2 * GRAVITY * metres);

/**
 * A mushroom: whoever WALKS onto it it throws a soft hop (HOP m) and lets stand after it; whoever comes down on it
 * from a jump or a fall it throws its whole `launch` up (the third blind player was thrown 31 m by walking past one).
 */
export const HOP = 4;
function bounce(run, index, events) {
  const { hero } = run, thing = hero.on !== null && hero.on !== undefined ? index.byId.get(hero.on) : null;
  // Off it, or up from it by his own jump: the next landing on it is a landing.
  if (hero.restOn != null && (hero.air || hero.on !== hero.restOn)) hero.restOn = null;
  if (!thing || !KINDS[thing.kind].launch || hero.air || hero.state === 'held' || run.status !== 'play') return;
  const landed = hero.landAt >= run.tick - 1, fromHop = hero.hopFrom === thing.id;
  hero.hopFrom = null;
  // Down from its own hop: he stands on it (a jump from there is a jump onto it).
  if (landed && fromHop) { hero.restOn = thing.id; return; }
  if (hero.restOn === thing.id) return;
  const full = landed;
  // Thrown from here: a fall back down to the mushroom's own level costs nothing (sim.js), a missed ledge is no death.
  Object.assign(hero, { vy: upTo(full ? thing.launch ?? KINDS[thing.kind].launch : HOP), air: 1, on: null, top: hero.y, leap: true, thrownFrom: hero.y,
    hopFrom: full ? null : thing.id });
  events.push({ type: 'launch', x: hero.x, z: hero.z, by: thing.kind, thing: thing.id, hop: !full });
}

/** Whether a support catches a fall without harm (a mushroom). */
export const softSupport = (run, id) => Boolean(KINDS[indexOf(rules.levelOf(run))?.byId.get(id)?.kind]?.launch);

/** Whether the hero's parry will answer this blow of `e` this tick: blows.js `counter` without its doing. */
function answered(run, e, mark) {
  const { hero } = run, parry = hero.parry;
  if (!parry || parry.id !== e.id || parry.cast !== mark.cast || (mark.glint ?? 'white') !== 'white' || !rules.knows(run, 'counter')) return false;
  const steps = run.clock - parry.at, free = hero.state === 'move' || hero.state === 'strike' && hero.strikePhase === 'recovery';
  return steps >= 1 && steps <= rules.windowOf(run) && free && !(hero.floored > run.tick) && rules.facingFoe(run, e) && !hero.air;
}

/** One tick of a thing that is busy: burning, falling, hissing, dropping, rolling, shooting. */
function busy(run, index, thing, st, events) {
  const t = run.tuning.toys, kind = kindOf(thing);
  if (st.burn !== undefined && !st.broken) {
    const at = placeOf(run, thing);
    if (st.burn <= run.tick) {
      delete st.burn;
      if (kind.falls === 'tree' || kind.burnsDown) {
        // Burnt through: black and bare for good, and it falls away from where its fire came.
        const w = worldOf(run);
        if (!w.charred.includes(thing.id)) w.charred.push(thing.id);
        fell(run, thing, dirIndex(thing.x - st.ox, thing.z - st.oz || 1e-6), { by: st.by, ox: st.ox, oz: st.oz }, events);
      }
      else breakThing(run, thing, 'fire', events, st.by);
      if (!run.world.toys[thing.id]) return;
    } else {
      const age = run.tick - st.lit, ctx = { by: st.by, ox: st.ox, oz: st.oz, x: at.x, z: at.z };
      // A burning thing lights what is next to it, as a cell does.
      if (age === t.spread) {
        for (const other of index.things) {
          const o = placeOf(run, other);
          if (other !== thing && whole(run, other) && Math.hypot(o.x - at.x, o.z - at.z) <= kind.r + kindOf(other).r + 1.2 && Math.abs(o.y - at.y) <= 1.5) {
            apply(run, other, 'fire', ctx, events);
          }
        }
      }
      const near = (body, radius) => Math.hypot(body.x - at.x, body.z - at.z) <= kind.r + radius + .2 && overlap({ low: at.y, high: at.y + kind.h + .5 }, body);
      if (near({ x: run.hero.x, z: run.hero.z, y: run.hero.y, tall: TALL }, run.tuning.hero.radius)) {
        hurtHero(run, { hearts: 1, way: 'fire', source: 'fire', id: thing.id, since: st.lit, by: st.by, x: at.x, z: at.z }, events);
      }
      // A foe against a burning thing catches its fire.
      for (const e of run.enemies) {
        if (!e.hp || e.guardian || e.y === undefined || e.burnUntil > run.tick || !near({ x: e.x, z: e.z, y: e.y, tall: e.tall ?? TALL }, e.radius)) continue;
        rules.ignite(run, e, events);
        e.fireFrom = { x: st.ox, z: st.oz, by: st.by };
      }
    }
  }
  if (st.fall) {
    const spec = t[kind.falls], age = run.tick - st.fall.at;
    if (age === spec.warn) events.push({ type: 'fall', id: thing.id, dir: st.fall.dir, kind: thing.kind, x: thing.x, z: thing.z, ticks: spec.ticks });
    if (age >= spec.warn) bump(run);
    if (age >= spec.warn + spec.ticks) return land(run, index, thing, events);
  }
  if (st.fuse && run.tick >= st.fuse.at) {
    const fuse = st.fuse;
    delete st.fuse;
    if (thing.kind === 'gourd') {
      breakThing(run, thing, 'blast', events);
      blast(run, index, placeOf(run, thing), t.gourd, { by: fuse.by, ox: fuse.ox, oz: fuse.oz, source: 'gourd', id: thing.id, since: fuse.since }, events);
    } else if (thing.kind === 'cannon') shoot(run, thing, st, fuse, events);
  }
  if (st.drop) drop(run, index, thing, st, events);
  if (st.roll) rolling(run, index, thing, st, events);
  if (st.ball) flight(run, index, thing, st, events);
}

/** A gourd goes off: everyone near is hurt and thrown, what is near breaks and burns, the next gourd hisses. */
function blast(run, index, at, spec, ctx, events) {
  const y = at.y ?? rules.groundOf(run).height(at.x, at.z);
  events.push({ type: 'blast', x: at.x, z: at.z, y, r: spec.r, source: ctx.source, id: ctx.id });
  events.push({ type: 'noise', x: at.x, z: at.z, y, r: 18 });
  const reach = (body, radius) => Math.hypot(body.x - at.x, body.z - at.z) <= spec.r + radius && overlap({ low: y - 1, high: y + 3 }, body);
  hurtBodies(run, reach, { hearts: spec.hearts, foe: spec.foe, way: 'blast', target: ctx.target, source: ctx.source, id: ctx.id, since: ctx.since, by: ctx.by, weight: 'heavy', x: at.x, z: at.z }, events, spec.push ?? 1.5);
  // A gourd set off by the player's own blow begins a new fire where it stood; one set off by a fire carries that fire.
  const fire = { by: ctx.by, ox: ctx.ox, oz: ctx.oz, x: at.x, z: at.z, chain: true };
  for (const other of index.things) {
    if (other.id === ctx.id || !whole(run, other)) continue;
    const o = placeOf(run, other);
    if (Math.hypot(o.x - at.x, o.z - at.z) > spec.r + kindOf(other).r || Math.abs(o.y - y) > 3) continue;
    apply(run, other, 'fall', fire, events);
    if (whole(run, other) && MATTER[kindOf(other).matter].fire !== 'fuse') apply(run, other, 'fire', fire, events);
  }
  const { cell } = index;
  for (let i = Math.floor((at.x - spec.r) / cell); i <= Math.floor((at.x + spec.r) / cell); i++) {
    for (let j = Math.floor((at.z - spec.r) / cell); j <= Math.floor((at.z + spec.r) / cell); j++) {
      const gx = (i + .5) * cell, gz = (j + .5) * cell;
      if (Math.hypot(gx - at.x, gz - at.z) <= spec.r && Math.abs(rules.groundOf(run).height(gx, gz) - y) <= 1.5) light(run, index, i, j, fire, events);
    }
  }
}

// ---------------------------------------------------------------- ropes, loads, seesaws

/** A rope cut or burnt lets its load go. */
function letGo(run, rope, events, by = null) {
  const index = indexOf(rules.levelOf(run)), load = index.byId.get(rope.load);
  if (!load || !whole(run, load)) return;
  const st = stateOf(run, load.id);
  if (st.drop || st.down) return;
  // The load falls on whoever cut its rope's account: the hero, a foe, or a fire with its own maker.
  Object.assign(st, { drop: { vy: 0, from: load.y, since: run.tick }, y: load.y, by });
  events.push({ type: 'creak', id: load.id, x: load.x, z: load.z, y: load.y });
}

/** A falling load: it lands on what is under it, hurts who is there, breaks what is there, and works a seesaw. */
function drop(run, index, load, st, events) {
  st.drop.vy -= GRAVITY * DT;
  const next = st.y + st.drop.vy * DT;
  bump(run);
  // What is under it, not counting the load itself.
  const under = floorOf(run, load.x, load.z, st.y, load.id);
  if (!under || next > under.y) {
    st.y = next;
    bump(run);
    return;
  }
  st.y = under.y;
  const since = st.drop.since;
  delete st.drop;
  bump(run);
  st.down = true;
  const t = run.tuning.toys.load, y = st.y;
  events.push({ type: 'thud', id: load.id, kind: 'load', x: load.x, z: load.z, power: .6 });
  events.push({ type: 'noise', x: load.x, z: load.z, y, r: 12 });
  const reach = (body, radius) => Math.hypot(body.x - load.x, body.z - load.z) <= t.r + radius && overlap({ low: y - .2, high: y + 1.6 }, body);
  hurtBodies(run, reach, { hearts: t.hearts, foe: t.foe, way: 'fall', source: 'load', id: load.id, since, by: st.by, weight: 'heavy', x: load.x, z: load.z }, events);
  for (const other of index.things) {
    if (other === load || !whole(run, other)) continue;
    const o = placeOf(run, other);
    if (Math.hypot(o.x - load.x, o.z - load.z) <= t.r + kindOf(other).r && o.y <= y + .2 && o.y + kindOf(other).h >= y - .5) apply(run, other, 'fall', { by: st.by, x: load.x, z: load.z }, events);
  }
  if (under.id) {
    const seesaw = index.byId.get(under.id);
    if (seesaw?.kind === 'seesaw') launch(run, seesaw, { x: load.x, z: load.z }, events);
  }
}

/** A weight on one end of a seesaw: whoever stands on the other end is thrown up. */
function launch(run, seesaw, from, events) {
  const t = run.tuning.toys.seesaw, along = p => seesaw.axis === 'x' ? p.x - seesaw.x : p.z - seesaw.z;
  const side = Math.sign(along(from)) || 1, end = seesaw.length / 2 - t.end, top = seesaw.y + KINDS.seesaw.top;
  const far = p => along(p) * -side >= end && Math.abs(seesaw.axis === 'x' ? p.z - seesaw.z : p.x - seesaw.x) <= seesaw.width / 2 + .3;
  events.push({ type: 'seesaw', id: seesaw.id, side, x: seesaw.x, z: seesaw.z });
  const { hero } = run;
  if (!hero.air && far(hero) && Math.abs(hero.y - top) < .3) {
    Object.assign(hero, { vy: t.lift, air: 1, on: null, top: hero.y, leap: true });
    events.push({ type: 'launch', x: hero.x, z: hero.z, by: 'seesaw' });
  }
  for (const e of run.enemies) {
    if (!e.hp || e.guardian || e.falling || e.y === undefined || !far(e) || Math.abs(e.y - top) > .3) continue;
    rules.release(run, e);
    Object.assign(e, { falling: { from: e.y + t.lift * t.lift / (2 * GRAVITY), vy: t.lift }, state: 'fall', stateTick: 0, stateTicks: 0, request: null });
    events.push({ type: 'launch', id: e.id, x: e.x, z: e.z, by: 'seesaw' });
  }
}

// ---------------------------------------------------------------- barrels

/** A spear sets a barrel rolling, away from the blow. */
function roll(run, thing, ctx, events) {
  const st = stateOf(run, thing.id), at = placeOf(run, thing), t = run.tuning.toys.barrel;
  if (st.roll) return 'roll';
  let dx = at.x - ctx.x, dz = at.z - ctx.z;
  // On a slope a barrel turns downhill: it goes mostly where the ground falls away, a little where it was pushed.
  const h = (x, z) => rules.groundOf(run).height(x, z), gx = h(at.x + .5, at.z) - h(at.x - .5, at.z), gz = h(at.x, at.z + .5) - h(at.x, at.z - .5);
  const g = Math.hypot(gx, gz), p = Math.hypot(dx, dz) || 1;
  if (g > .05) { dx = dx / p * .3 - gx / g * .7; dz = dz / p * .3 - gz / g * .7; }
  const d = Math.hypot(dx, dz) || 1;
  Object.assign(st, { x: at.x, z: at.z, y: at.y, roll: { vx: dx / d * t.speed, vz: dz / d * t.speed, vy: 0, since: run.tick }, by: ctx.by });
  bump(run);
  events.push({ type: 'roll', id: thing.id, x: at.x, z: at.z });
  return 'roll';
}

/** One tick of a rolling barrel: downhill faster, slower on the flat; what it meets it breaks, and breaks itself. */
function rolling(run, index, thing, st, events) {
  const t = run.tuning.toys.barrel, r = st.roll, kind = kindOf(thing);
  const e = .5, gx = rules.groundOf(run).height(st.x + e, st.z) - rules.groundOf(run).height(st.x - e, st.z), gz = rules.groundOf(run).height(st.x, st.z + e) - rules.groundOf(run).height(st.x, st.z - e);
  r.vx += -gx / (2 * e) * t.slope * DT;
  r.vz += -gz / (2 * e) * t.slope * DT;
  const speed = Math.hypot(r.vx, r.vz), slow = Math.max(0, speed - t.drag * DT);
  if (speed > 1e-9) { r.vx *= slow / speed; r.vz *= slow / speed; }
  const body = { x: st.x, z: st.z, y: st.y };
  slideOf(run, body, r.vx * DT, r.vz * DT, kind.r, `toy-${thing.id}`);
  st.x = body.x;
  st.z = body.z;
  bump(run);
  const under = floorOf(run, st.x, st.z, st.y, thing.id);
  if (under && st.y - under.y <= STEP_UP + 1e-9 && r.vy >= 0) st.y = under.y;
  else {
    r.vy -= GRAVITY * DT;
    st.y += r.vy * DT;
    if (under && st.y <= under.y) {
      const height = -r.vy * r.vy / (2 * -GRAVITY);
      st.y = under.y;
      r.vy = 0;
      if (height > 2) return breakThing(run, thing, 'fall', events);
    }
    if (!under && st.y < (rules.levelOf(run).sea ?? 0) - 2) return breakThing(run, thing, 'fall', events);
  }
  bump(run);
  const ctx = { by: st.by, x: st.x, z: st.z, source: 'barrel' };
  const reach = (b, radius) => Math.hypot(b.x - st.x, b.z - st.z) <= kind.r + radius && overlap({ low: st.y, high: st.y + kind.h }, b);
  let met = body.hit;
  const struck = [];
  hurtBodies(run, (b, radius) => {
    const yes = speed > 2 && reach(b, radius);
    if (yes) struck.push(b);
    return yes;
  }, { hearts: t.hearts, foe: t.foe, way: 'blast', source: 'barrel', id: thing.id, since: r.since, by: st.by, weight: 'medium', x: st.x - r.vx * .1, z: st.z - r.vz * .1 }, events);
  if (struck.length) met = true;
  for (const other of index.things) {
    if (other === thing || !whole(run, other)) continue;
    const o = placeOf(run, other);
    if (Math.hypot(o.x - st.x, o.z - st.z) > kind.r + kindOf(other).r + .15 || !overlap({ low: st.y, high: st.y + kind.h }, { low: o.y, high: o.y + kindOf(other).h })) continue;
    apply(run, other, 'fall', ctx, events);
    met = true;
  }
  if (met && speed > 1.5) return breakThing(run, thing, 'fall', events);
  if (Math.hypot(r.vx, r.vz) < t.rest) {
    delete st.roll;
    events.push({ type: 'rest', id: thing.id, x: st.x, z: st.z });
  }
}

// ---------------------------------------------------------------- the cannon

/** The cannon goes off: a ball flies along its mouth, or the hero, if he sat in it. */
function shoot(run, cannon, st, fuse, events) {
  const t = run.tuning.toys.cannon, { hero } = run;
  st.reload = run.tick + t.reload;
  const mouth = { x: cannon.x + cannon.fx * 1.3, z: cannon.z + cannon.fz * 1.3 };
  events.push({ type: 'shot', id: cannon.id, ...mouth, fx: cannon.fx, fz: cannon.fz });
  events.push({ type: 'noise', ...mouth, y: cannon.y, r: 24 });
  if (!hero.air && hero.on === cannon.id) {
    // A cannon may be aimed at its own mark (the shore's): its own rise and speed ahead.
    const fly = cannon.fly ?? t.fly;
    Object.assign(hero, { vy: fly.up, air: 1, on: null, top: hero.y, leap: true, fx: cannon.fx, fz: cannon.fz });
    run.world.flung = { vx: cannon.fx * fly.ahead, vz: cannon.fz * fly.ahead };
    events.push({ type: 'launch', x: hero.x, z: hero.z, by: 'cannon' });
    return;
  }
  st.ball = { x: mouth.x, z: mouth.z, y: cannon.y + .8, left: t.range, by: fuse.by, ox: fuse.ox, oz: fuse.oz, since: fuse.since };
}

/** A ball in flight: it stops at the first body, thing or wall, and bursts there. */
function flight(run, index, cannon, st, events) {
  const t = run.tuning.toys.cannon, b = st.ball, stride = t.speed * DT, steps = 4;
  for (let s = 0; s < steps; s++) {
    b.x += cannon.fx * stride / steps;
    b.z += cannon.fz * stride / steps;
    b.left -= stride / steps;
    const ball = { x: b.x, z: b.z, low: b.y - .3, high: b.y + .3 };
    const touches = (p, r = p.radius) => Math.hypot(p.x - b.x, p.z - b.z) <= r + .3 && overlap(ball, { y: p.y, tall: p.tall ?? TALL });
    const stopped = cannon.checkFlight && !rules.clearRay(run, cannon, b, ['toy-' + cannon.id], 0, ball);
    const hero = touches(run.hero, run.tuning.hero.radius);
    const body = hero || !stopped && run.enemies.find(e => e.hp && e.y !== undefined && (e.hitParts
      ? e.hitParts.some(p => touches(p) && rules.clearRay(run, b, p, undefined, 0, ball))
      : touches(e)));
    const thing = !body && index.things.find(o => o !== cannon && whole(run, o) && kindOf(o).solid &&
      Math.hypot(placeOf(run, o).x - b.x, placeOf(run, o).z - b.z) <= kindOf(o).r + .3 && overlap(ball, bodyOf(o, placeOf(run, o))));
    const ground = (floorOf(run, b.x, b.z, b.y + 2)?.y ?? -Infinity) > b.y;
    if (stopped || body || thing || ground || b.left <= 0) {
      delete st.ball;
      blast(run, index, { x: b.x, z: b.z, y: b.y - .8 }, t, { by: b.by, ox: b.ox, oz: b.oz, source: 'cannon', id: cannon.id, target: body?.id, since: b.since }, events);
      return;
    }
  }
}

/** A hero shot from the cannon flies on until he lands or opens his cloak. */
function flung(run) {
  const f = run.world?.flung, { hero } = run;
  if (!f) return;
  if (!hero.air || hero.cloak > 0 || hero.state === 'fallen' || hero.state === 'held') {
    delete run.world.flung;
    return;
  }
  slideOf(run, hero, f.vx * DT, f.vz * DT, run.tuning.hero.radius);
}

// ---------------------------------------------------------------- rest, save, fights

/**
 * A rest at a fire: grass, bushes, crates, pots and gourds grow again, fires are out, ropes tied again.
 * What lasts stays; a fall half done counts as done.
 */
export function rest(run) {
  const w = worldOf(run);
  finishFalls(run);
  w.toys = {};
  w.cells = { burning: [], spent: {}, wet: {} };
  w.touch = {};
  delete w.flung;
  bump(run);
}

function finishFalls(run) {
  const w = worldOf(run);
  for (const [id, st] of Object.entries(w.toys)) if (st.fall) w.fallen[id] = st.fall.dir;
}

/** What a save keeps of the world: what fell and which way, what is broken for good, which trees burned. A fall half done is done. */
export function keep(run) {
  const w = worldOf(run), fallen = { ...w.fallen };
  for (const [id, st] of Object.entries(w.toys)) if (st.fall) fallen[id] = st.fall.dir;
  return { fallen, broken: [...w.broken], charred: [...w.charred] };
}

/** A loaded world: what lasts, as kept; everything else whole, as after a rest. */
export function restore(run, kept) {
  run.world = newWorld();
  if (!kept) return run.world;
  for (const [id, dir] of Object.entries(kept.fallen ?? {})) if (Number.isInteger(dir) && dir >= 0 && dir < 16) run.world.fallen[id] = dir;
  run.world.broken = (kept.broken ?? []).filter(Number.isInteger).sort((a, b) => a - b);
  run.world.charred = (kept.charred ?? []).filter(Number.isInteger);
  return run.world;
}

/** Things a fight needs stand again whenever that fight starts, until its guardian is awake (build.md 15). */
export function standAgain(run, fight) {
  const index = indexOf(rules.levelOf(run)), w = worldOf(run);
  if (!index) return;
  for (const thing of index.things) {
    if (thing.fight !== fight) continue;
    delete w.fallen[thing.id];
    delete w.toys[thing.id];
    w.broken = w.broken.filter(id => id !== thing.id);
    w.charred = w.charred.filter(id => id !== thing.id);
  }
  bump(run);
}

