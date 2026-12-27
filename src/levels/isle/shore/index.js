// The wreck coast as a part of the isle (see make.js for what a part gives): its land, the tower of bells, the decks of
// the wrecks, the floater, the tide that covers and uncovers its floor, where one comes back to from the water.
// The guardian, the foes, the cannons, the Dawn and the folk come in their own commits (plan.md, step B).
import { BOUNDS, CROWN, FLOATER, FLOATER_AT, LEDGE, MAST, SPOTS, TOWER, TRENCH, WRECKS, land } from './land.js';
import { LEVEL, SECOND, TIMES, WALL, front, readTide, keepTide, stage, surface } from './tide.js';
import { CHESTS, contact, enter, leave, mistSolids, newStory, onChoose, setup, update } from './script.js';
import { MIREL_HULL, shoreToys } from './toys.js';
import { wreckEdges } from './wrecks.js';
import './foes.js';

/** Water deeper than this over the ground (m) and one goes under; less, one wades. */
export const WADE = .9;

// ---------------------------------------------------------------- fixed things: the tower's deck and stair, the wrecks' decks

/** A wreck lying on the sand: its deck (its way up is a slope of the land, land.js RAMPS). */
const wreck = (id, name, w) => ({ id, name, x0: w.x - w.half[0], x1: w.x + w.half[0], z0: w.z - w.half[1], z1: w.z + w.half[1], top: w.top, low: -14 });
export { WRECKS };

export const FIXED = [
  // The bell tower: its deck over the rock (its way up is the rock's own slope on its south side).
  { id: 4001, name: 'tower-deck', x0: TOWER.x - 4.5, x1: TOWER.x + 4.5, z0: TOWER.z - 5, z1: TOWER.z - 1, top: TOWER.deck, low: TOWER.rock },
  wreck(4010, 'kettle', WRECKS.kettle),
  wreck(4020, 'gull', WRECKS.gull),
  wreck(4030, 'barrow', WRECKS.barrow),
  MIREL_HULL
];

/** The three bells on the tower's beam, over its deck's sea side, struck from the deck. */
export const BELLS = {
  // 1.5 m inside the deck's edges, so a blow's lunge ends on the deck (found by hand: at the edge it carried him off).
  // The flood's small bell nearest the causeway's top (the one a person strikes first: the ship lifts before his eyes),
  // the great bell of the ebb at the far side toward the sea; three plainly different sizes (the first blind player).
  high: { x: TOWER.x - 3, z: TOWER.z - 3.5, low: TOWER.deck + .9, high: TOWER.deck + 1.8, r: .4 },
  middle: { x: TOWER.x, z: TOWER.z - 3.5, low: TOWER.deck + .7, high: TOWER.deck + 1.8, r: .55 },
  low: { x: TOWER.x + 3, z: TOWER.z - 3.5, low: TOWER.deck + .3, high: TOWER.deck + 1.8, r: .8 }
};
/** The bells are bodies one does not walk through (he walked through them), each with room to stand before it. */
const bellEdges = Object.entries(BELLS).map(([name, b]) => ({ box: true, x: b.x, z: b.z, hx: b.r * .8, hz: b.r * .8, low: b.low - .2, high: b.high, name: `bell-${name}` }));

/** The beach and the tower on its rock (reached from the road on foot, before any bell): always refuges. */
const HOME_REFUGES = 3;
/** Places to come back to from the water: fixed ground, dry at high water, each with a way to an anchor. */
export const REFUGES = [
  // The beach at the foot of the road: always a refuge, if the water does not stand over it (the flood does).
  { x: SPOTS.beach.x, z: SPOTS.beach.z, y: SPOTS.beach.y },
  { x: TOWER.x, z: TOWER.z - 3, y: TOWER.deck },
  { x: TOWER.x + 1.5, z: TOWER.z + 2.5, y: TOWER.rock },
  ...Object.values(WRECKS).map(w => ({ x: w.x, z: w.z, y: w.top })),
  { x: (LEDGE.x0 + LEDGE.x1) / 2, z: (LEDGE.z0 + LEDGE.z1) / 2, y: LEDGE.y }
];

// ---------------------------------------------------------------- the floater: on the bar, afloat, across the gut

const FLOATER_ID = 4100, RAMP_ID = 4101;
/** How high it floats on water this deep over the bar's own floor; it lies on the bar under that. */
const DRAFT = 1.1;

/** The part's notes, whether the hero is here or not. */
export const notesOf = run => run.part === 'shore' ? run.story : run.parts?.shore?.story;

/** The floater's pose this tick from its notes and the tide. */
function floaterPose(notes) {
  const { share } = notes.floater, a = FLOATER_AT.bar, b = FLOATER_AT.gut;
  const x = a.x + (b.x - a.x) * share, z = a.z + (b.z - a.z) * share;
  // Afloat: water over the bar's floor (-.5) deeper than its draft lifts it.
  const water = notes.floater.floated ? 0 : surface(notes.tide, a.x, a.z);
  const lift = Math.max(0, water + .5 - DRAFT);
  const top = notes.floater.floated ? b.top : a.top + lift;
  return { x, y: top, z, yaw: a.yaw, pitch: 0, roll: 0 };
}

function floaterBoards(run) {
  const notes = notesOf(run);
  if (!notes?.floater) return [];
  const pose = notes.floater.pose ?? floaterPose(notes), prev = notes.floater.prev ?? pose;
  const boards = [{ id: FLOATER_ID, hl: FLOATER.long / 2, hw: FLOATER.beam / 2, pose, prev, fixed: notes.floater.floated }];
  // A slope of wreckage from the sand up to its walk at its stern: on the shallows' edge where it lies, on the bar
  // across the gut. Lying, it rises and falls with it (a ride on the flood); across the gut it stands for good.
  // Its foot on the ground where it ends, whatever lies there (the bar, the field's sand).
  const ramp = rampPose(pose), rampPrev = rampPose(prev, land(pose.x, pose.z + FLOATER.long / 2 + RAMP_RUN) ?? -.5);
  boards.push({ id: RAMP_ID, hl: RAMP_RUN / 2, hw: FLOATER.beam / 2, pose: ramp, prev: notes.floater.floated ? ramp : rampPrev, fixed: notes.floater.floated });
  return boards;
}

/** The floater's ramp for its pose (the rules' board, and the picture draws the same): its foot on the ground at its
 * stern, whatever lies there; `low` keeps a given foot. */
export const RAMP_RUN = 7;
export function rampPose(pose, low = land(pose.x, pose.z + FLOATER.long / 2 + RAMP_RUN) ?? -.5) {
  const end = pose.z + FLOATER.long / 2;
  return { x: pose.x, y: (pose.y + low) / 2, z: end + RAMP_RUN / 2, yaw: pose.yaw, pitch: Math.atan((pose.y - low) / RAMP_RUN), roll: 0 };
}

/** The floater's hull as a wall from the sand to under its walk, so nobody walks through it. */
function floaterSolids(run) {
  const notes = notesOf(run);
  if (!notes?.floater) return [];
  const p = notes.floater.pose ?? floaterPose(notes);
  // Its bow rests on the ledge's lip: the hull stands as a wall only south of the ledge, never in its way.
  const north = Math.max(p.z - FLOATER.long / 2, LEDGE.z1 + .2), south = p.z + FLOATER.long / 2;
  const hull = { box: true, x: p.x, z: (north + south) / 2, hx: FLOATER.beam / 2, hz: (south - north) / 2, low: -14, high: p.y - .5, name: 'floater-hull' };
  // Across the gut its rope rails are real: one does not walk off a bridge through its rope (the picture draws them).
  if (!notes.floater.floated) return [hull];
  // They end where its bow rests on the ledge, as its hull does, and go on down its ramp to a metre over the sand (found
  // by hand: off the ramp's side at its top, into the gut, again and again).
  const r0 = north + .1, r1 = south, x = side => p.x + side * (FLOATER.beam / 2 - .12);
  const rails = [-1, 1].map(side => ({ box: true, x: x(side), z: (r0 + r1) / 2, hx: .08, hz: (r1 - r0) / 2, low: p.y - .5, high: p.y + .8, name: 'floater-rail' }));
  const ramp = rampPose(p), foot = ramp.z + RAMP_RUN / 2 - 1.2, n = 3, rise = Math.tan(ramp.pitch);
  for (let k = 0; k < n; k++) {
    const z0 = south + (foot - south) * k / n, z1 = south + (foot - south) * (k + 1) / n, top = ramp.y + (ramp.z - z0) * rise;
    for (const side of [-1, 1]) rails.push({ box: true, x: x(side), z: (z0 + z1) / 2, hx: .08, hz: Math.abs(z1 - z0) / 2, low: -14, high: top + .8, name: 'floater-rail' });
  }
  return [hull, ...rails];
}

// ---------------------------------------------------------------- the water and the hero

/** Mother Tide holds the sea out of the trench in two walls until she is healed: there no water stands (plan 6). */
// With a margin of 1.5 m: the trench's sides are steep slopes of the grid there, and a step onto one is the wall's face,
// not the sea (found by the bots: a jump at the west face ferried him to the tower and ended the fight).
const HELD = 1.5;
export const held = (run, x, z) => x >= TRENCH.x0 - HELD && x <= TRENCH.x1 + HELD && z >= TRENCH.z0 - HELD && z <= TRENCH.z1 + HELD
  && notesOf(run)?.fight?.state !== 'won';

/** The highest the water will stand at (x, z) before the sea is still again, the bells that wait included. */
function highest(tide, x, z) {
  let level = surface(tide, x, z);
  if (tide.phase === 'low') level = Math.max(level, LEVEL.middle);
  if (tide.phase === 'high' && stage(tide) !== 'drain' || tide.queue.includes('high')) level = Math.max(level, LEVEL.high);
  return level;
}

const shore = {
  name: 'shore',
  bounds: BOUNDS,
  reach: BOUNDS,
  land,
  fixed: FIXED,
  // The wrecks' ribs, masts' feet and anchors (wrecks.js): thin walls.
  edges: [...wreckEdges(land), ...bellEdges],
  boards: floaterBoards,
  toys: shoreToys,
  anchor: SPOTS.beach,
  anchors: [SPOTS.seam, SPOTS.beach, { ...SPOTS.tower, y: TOWER.rock }, { x: WRECKS.kettle.x, z: WRECKS.kettle.z, y: WRECKS.kettle.top },
    { x: SPOTS.ledge.x, z: SPOTS.ledge.z, y: SPOTS.ledge.y }],
  // Named starts of the lab, with the part's prefix: `shore` alone is the prologue's beach in the meadow.
  from: { shoreBeach: SPOTS.beach, shoreTower: { ...SPOTS.tower, y: TOWER.rock }, shoreLedge: SPOTS.ledge, shoreHole: SPOTS.hole, shoreTrench: SPOTS.trench },

  /** Deep water over the ground he stands on, and how it came: walked in, a wall, or risen round him. */
  drowns(run, hero) {
    const notes = notesOf(run);
    if (!notes?.tide) return null;
    const t = notes.tide, depth = surface(t, hero.x, hero.z) - hero.y;
    if (depth <= WADE || held(run, hero.x, hero.z)) return null;
    const at = front(t);
    if (at !== null && hero.z <= at + 3 && hero.z >= at - 6) {
      if (t.free) { t.free = false; return 'free'; }
      return 'wave';
    }
    // The water rose at his feet since the tick before: it came to him; else he came to it.
    const was = t.t > 0 ? surface({ ...t, t: t.t - 1 }, hero.x, hero.z) : surface(t, hero.x, hero.z);
    if (!hero.air && surface(t, hero.x, hero.z) > was + 1e-9) return 'rise';
    // Walked or jumped in of his own will, the shore throws him back on a refuge without a heart (the sea is all round
    // and the beach is where one first plays: nothing there may kill a stroller, the driver). Thrown in by a blow, it
    // costs as the sea does anywhere.
    // His own will is no living cause at all: whatever put a cause on him (a blow, a shove, a chain, a blast) costs.
    return hero.cause ? 'deep' : 'wade';
  },

  /** Ground the water will cover before it is still: no safe place there. */
  wetAt(run, x, z, y) {
    const notes = notesOf(run);
    return notes?.tide && !held(run, x, z) ? highest(notes.tide, x, z) - y > WADE : false;
  },

  /** Back from the water: the nearest refuge it will not cover; after a wall, the nearest on the shore's side of it. */
  backAt(run, hero) {
    const notes = notesOf(run);
    if (!notes?.tide || run.part !== 'shore') return null;
    const t = notes.tide, wave = front(t) !== null;
    // While the sea lies out, one wrong step off a lip costs no walk back: the last safe ground he stood on, if the
    // wall stays off it 10 s more (the driver: the tower for one step was a punishment for looking round).
    // Fallen again within 5 s of being set back there, he goes one step further: the refuge (a key held too long walks
    // him off the same lip again and again, found by hand at the floater's ramp).
    const safe = notes.lastDry, again = run.tick - (notes.setBack ?? -1e9) < 5 * SECOND;
    if (t.phase === 'low' && stage(t) === 'out' && safe && !again) {
      const reaches = TIMES.wave + Math.max(0, safe.z - WALL.from) / WALL.speed;
      if (reaches - t.t >= 10 * SECOND && surface(t, safe.x, safe.z) < safe.y - .05) {
        notes.setBack = run.tick;
        return { x: safe.x, z: safe.z, y: safe.y };
      }
    }
    // Only refuges he has stood on himself (the beach and the tower always): the water is no ferry ahead past the bells
    // and the floater.
    const known = new Set(notes.visited ?? []);
    const dry = REFUGES.filter((r, k) => (k < HOME_REFUGES || known.has(k)) && highest(t, r.x, r.z) - r.y <= WADE);
    const ahead = wave ? dry.filter(r => r.z >= hero.z - 2) : [];
    const pool = ahead.length ? ahead : dry;
    let best = null, gap = Infinity;
    for (const r of pool) {
      const d = Math.hypot(r.x - hero.x, r.z - hero.z);
      if (d < gap) { gap = d; best = r; }
    }
    return best ? { x: best.x, z: best.z, y: best.y } : null;
  },

  script: {
    steps: ['play'],
    story: () => newStory(),
    solids: run => [...floaterSolids(run), ...mistSolids(run)],
    enter,
    setup,
    leave,
    update: (run, events) => update(run, events, floaterPose, REFUGES),
    contact: (run, shape, events) => contact(run, shape, events, BELLS, TOWER.deck),
    onChoose,
    chests: CHESTS,
    secretChests: CHESTS.map(c => c.name)
  }
};

export { shore };
export const keepShore = notes => ({ tide: keepTide(notes.tide), floater: { share: notes.floater.share, floated: notes.floater.floated }, tries: notes.fight?.tries ?? 0 });
export function readShore(value) {
  const tide = readTide(value?.tide);
  if (!tide) return null;
  const share = Number(value.floater?.share);
  const tries = Number.isInteger(value.tries) && value.tries > 0 ? Math.min(value.tries, 99) : 0;
  return { ...newStory(), tide, floater: { share: Number.isFinite(share) ? Math.min(1, Math.max(0, share)) : 0, floated: !!value.floater?.floated, pose: null, prev: null },
    ...tries ? { fight: { state: 'idle', id: null, splashAt: -1e9, tries } } : {} };
}
export { CROWN, MAST };
