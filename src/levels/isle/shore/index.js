// The wreck coast as a part of the isle (see make.js for what a part gives): its land, the tower of bells, the decks of
// the wrecks, the floater, the tide that covers and uncovers its floor, where one comes back to from the water.
// The guardian, the foes, the cannons, the Dawn and the folk come in their own commits (plan.md, step B).
import { ROOF, PIERS, WAY_HOME, PLUG, STAIR, indoors } from './secrets.js';
import { SUMMIT, saddleBoards } from './lift.js';
import { wreckBoards, wreckSolids } from './narrow.js';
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
  MIREL_HULL, ...ROOF, ...PIERS
];

/** The three bells on the tower's beam, over its deck's sea side, struck from the deck. */
export const BELLS = {
  // Both bells hang on the deck's east half, along its north side, so the picture from the causeway's top and from
  // either bell is open toward the ship's resting place and the hole (north-west): the driver's line, not a post.
  // The flood's small bell nearer the causeway, the great bell of the ebb at the corner toward the sea; 4.5 m apart, so
  // a careless turn between them no longer strikes the wrong one (found by hand).
  high: { x: TOWER.x - 1.5, z: TOWER.z - 4.1, low: TOWER.deck + .9, high: TOWER.deck + 1.8, r: .4 },
  low: { x: TOWER.x + 3, z: TOWER.z - 4.1, low: TOWER.deck + .3, high: TOWER.deck + 1.8, r: .8 }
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

const FLOATER_ID = 4100, RAMP_ID = 4101, BOW_RAMP_ID = 4102;
/** Afloat, its walk stands this far over the water (its hull's draft under it). */
const FLOAT_TOP = 1.5;

/** The part's notes, whether the hero is here or not. */
export const notesOf = run => run.part === 'shore' ? run.story : run.parts?.shore?.story;

/**
 * The floater's pose this tick from its notes and the tide: moored on the field (lying there at low water, afloat at
 * the middle), carried by the flood to the gap between the old stumps, turning a little as it drifts; across the gut it
 * lies on both lips at low water and floats up with the sea (a refuge halfway: whoever stands on it stays dry).
 */
export function floaterPose(notes) {
  const { share, floated } = notes.floater, a = FLOATER_AT.bar, b = FLOATER_AT.gut, k = floated ? 1 : share;
  const x = a.x + (b.x - a.x) * k, z = a.z + (b.z - a.z) * k;
  const rest = k > 0 ? b.top : a.top, top = Math.max(rest, surface(notes.tide, x, z) + FLOAT_TOP);
  return { x, y: top, z, yaw: a.yaw + Math.sin(Math.PI * k) * .45, pitch: 0, roll: 0 };
}

function floaterBoards(run) {
  const notes = notesOf(run);
  if (!notes?.floater) return [];
  const pose = notes.floater.pose ?? floaterPose(notes), prev = notes.floater.prev ?? pose;
  // It rides the water, so it is a moving board always; a ramp of wreckage at each end, its foot on the ground there.
  return [
    { id: FLOATER_ID, hl: FLOATER.long / 2, hw: FLOATER.beam / 2, pose, prev, fixed: false },
    { id: RAMP_ID, hl: RAMP_RUN / 2, hw: FLOATER.beam / 2, pose: rampPose(pose), prev: rampPose(prev), fixed: false },
    { id: BOW_RAMP_ID, hl: RAMP_RUN / 2, hw: FLOATER.beam / 2, pose: rampPose(pose, 'bow'), prev: rampPose(prev, 'bow'), fixed: false }
  ];
}

/** A ramp of the floater for its pose (the rules' boards, and the picture draws the same): its foot on the ground
 * past its stern (south) or its bow (north), its high end at the walk. */
export const RAMP_RUN = 7;
export function rampPose(pose, end = 'stern') {
  const dir = end === 'bow' ? -1 : 1, edge = pose.z + dir * FLOATER.long / 2, low = land(pose.x, edge + dir * RAMP_RUN) ?? -.5;
  // A board's pitch raises its front (-z): the stern's ramp rises toward the floater northward, the bow's falls.
  return { x: pose.x, y: (pose.y + low) / 2, z: edge + dir * RAMP_RUN / 2, yaw: pose.yaw, pitch: dir * Math.atan((pose.y - low) / RAMP_RUN), roll: 0 };
}

/** The floater's hull as a wall from the ground to under its walk, so nobody walks through it; its rope rails and its
 * ramps' rails real too (found by hand: off a ramp's side into the gut, again and again), its ramps' feet open. */
function floaterSolids(run) {
  const notes = notesOf(run);
  if (!notes?.floater) return [];
  const p = notes.floater.pose ?? floaterPose(notes);
  const north = p.z - FLOATER.long / 2, south = p.z + FLOATER.long / 2, x = side => p.x + side * (FLOATER.beam / 2 - .12);
  const out = [{ box: true, x: p.x, z: p.z, hx: FLOATER.beam / 2, hz: FLOATER.long / 2, low: -14, high: p.y - .5, name: 'floater-hull' }];
  for (const side of [-1, 1]) out.push({ box: true, x: x(side), z: p.z, hx: .08, hz: FLOATER.long / 2, low: p.y - .5, high: p.y + .8, name: 'floater-rail' });
  for (const [end, edge, dir] of [['stern', south, 1], ['bow', north, -1]]) {
    // The raised causeway meets the bow from the east. Leave that landing clear.
    if (end === 'bow' && notes.fight?.state === 'won') continue;
    const ramp = rampPose(p, end), foot = edge + dir * (RAMP_RUN - 1.2), rise = Math.tan(Math.abs(ramp.pitch)), n = 3;
    for (let k = 0; k < n; k++) {
      const z0 = edge + (foot - edge) * k / n, z1 = edge + (foot - edge) * (k + 1) / n, top = p.y - Math.abs(z0 - edge) * rise;
      for (const side of [-1, 1]) out.push({ box: true, x: x(side), z: (z0 + z1) / 2, hx: .08, hz: Math.abs(z1 - z0) / 2, low: -14, high: top + .8, name: 'floater-rail' });
    }
  }
  return out;
}

// ---------------------------------------------------------------- the water and the hero

/** Mother Tide holds the sea out of the trench in two walls until she is healed: there no water stands (plan 6). */
// With a margin of 1.5 m: the trench's sides are steep slopes of the grid there, and a step onto one is the wall's face,
// not the sea (found by the bots: a jump at the west face ferried him to the tower and ended the fight).
const HELD = 1.5;
export function held(run, x, z) {
  // Her dry floor continues up the east ramp to the ledge, even at high tide.
  const ramp = x > LEDGE.x1 && x <= TRENCH.x1 && z >= TRENCH.z1 && z < LEDGE.z1;
  const trench = x >= TRENCH.x0 - HELD && x <= TRENCH.x1 + HELD && z >= TRENCH.z0 - HELD && z <= TRENCH.z1 + HELD;
  return indoors(notesOf(run), x, z) || (ramp || trench) && notesOf(run)?.fight?.state !== 'won';
}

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
  boards(run) {
    const s = notesOf(run), fight = s?.fight;
    const boards = [s?.roofOpen ? STAIR : PLUG, ...floaterBoards(run), ...wreckBoards(fight), ...saddleBoards(fight, run.tick)];
    if (fight?.state === 'won' && !fight.lift) boards.push(...WAY_HOME);
    return boards;
  },
  toys: shoreToys,
  fire: SPOTS.bowl,
  warmOf: run => run.lit?.includes('shore') ? [{ x: SPOTS.bowl.x, z: SPOTS.bowl.z, r: 4.5, y0: CROWN.y, top: CROWN.y + 40, rise: 6 }] : [],
  anchor: SPOTS.beach,
  anchors: [SPOTS.seam, SPOTS.beach, { ...SPOTS.tower, y: TOWER.rock }, { x: WRECKS.kettle.x, z: WRECKS.kettle.z, y: WRECKS.kettle.top },
    { x: SPOTS.ledge.x, z: SPOTS.ledge.z, y: SPOTS.ledge.y }],
  // Named starts of the lab, with the part's prefix: `shore` alone is the prologue's beach in the meadow.
  from: { shoreBeach: SPOTS.beach, shoreTower: { ...SPOTS.tower, y: TOWER.rock }, shoreLedge: SPOTS.ledge, shoreHole: SPOTS.hole, shoreTrench: SPOTS.trench },

  /** Deep water over the ground he stands on, and how it came: walked in, a wall, or risen round him. */
  drowns(run, hero) {
    const notes = notesOf(run);
    if (!notes?.tide || notes.fight?.lift) return null;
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
    if (notes.fight?.state === 'won' && hero.x >= TRENCH.x0 - 2 && hero.x <= TRENCH.x1 + 2 &&
        hero.z >= TRENCH.z0 - 2 && hero.z <= LEDGE.z1) return { ...SUMMIT };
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
    if (!best) return null;
    // Set back far (from the gut's floor to the tower's deck): the eye comes there at once (camera.js settles on a
    // warp) instead of sweeping 60 m across the bay through the rock; a short step back keeps its easing.
    if (Math.hypot(best.x - hero.x, best.z - hero.z) > 12) hero.warp = run.tick;
    return { x: best.x, z: best.z, y: best.y };
  },

  script: {
    steps: ['play'],
    story: () => newStory(),
    solids: run => [...floaterSolids(run), ...mistSolids(run), ...wreckSolids(run.story.fight)],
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
