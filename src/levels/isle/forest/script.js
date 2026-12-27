// The forest's own story (four-fires, world.md "2. Лес", isle-forest plan): the way in, the felling wood, the riddle of
// fire and moss, the burning tree and its flame, the glade of four torches that is Old Antler's back, his fight, his
// rest and the forest's fire on his back. Steps of the part: wood, flame, glade, antler, free.
import { distance, position } from '../../../enemies.js';
import { kindle } from '../../../arsenal.js';
import { burning } from '../../../arsenal.js';
import { indexOf, whole, fell, dirIndex, worldOf } from '../../../toys.js';
import { changeStep, heal, offer } from '../../../script.js';
import { doors } from '../make.js';
import { groundOf } from '../../ground.js';
import { blowSpan, overlap } from '../../../space.js';
import { local, settleBoard } from '../../../board.js';
import { BED, ELDER, EMBER, FIXED, FLOOR, GIANTS, GLADE, HALL, RIM_WALLS, SHELVES, SPOTS, THICKET, WELL } from './land.js';
import { nearestWay, outside } from './rooms.js';
import { GLADE_DRY, GLADE_TREES, MUSHROOMS, RIDDLE } from './toys.js';
import { rollBack } from './foes.js';
import { ANTLER, BOARD_ID, CLIP_OF, ROOTS, ROUND, SLEEP_ROOT, STATIONS, TORCHES, aheadOf, clipDone, clipTime, newAntler, newBoard, onBoard,
  play, points, pose, ringPoint, yawOf } from './antler.js';
import { CLIPS, sample, PLACES } from './antlerPath.js';

const steps = ['wood', 'flame', 'glade', 'antler', 'free'];
const reached = (name, target) => steps.indexOf(name) >= steps.indexOf(target);

// ---------------------------------------------------------------- numbers
/** The burning tree's scene: how near, how long (at most 6 s), how long power is held to skip it. */
/** The rise: how long Tavi is held on his back (at most 4 s, the spec's limit), and where a skip or a second rise begins. */
// hold: the rise's shot is 4.4 s (beings.js riseShot) and holds the controls to its last picture: no shot over a hand.
export const RISE = { hold: 264, seen: 270 };
/** How near the way in the entrance's line is said. */
export const ENTRANCE = 30;
/**
 * The burning tree's scene, in ticks: eyes open in the hollow; the flame steps out and Flick greets it (`hello`); it
 * looks him up and down and turns its back, a held silence, then Flick's "...Rude." (`rude`); it bows to Tavi and goes
 * along his arm into the blade (`blade`); Tavi lifts the burning sword, held at the top; the end (`ticks`, under 7 s).
 */
export const FLAME = { near: 2.6, ticks: 408, skip: 30, hello: 52, rude: 200, blade: 312 };
/** Torches and roots on his back: how near a blow must come, how many burning blows a root takes. */
/** Part 2's dry patches: a stamp within `spark` m of a patch's edge sets it smoking; he shies (`ticks` at `speed` m/s,
 *  once, between his blows) when his body is within `near` m of a smoking one's edge; Flick speaks `say` ticks after.
 *  (He hardly walks in part 2: measured, his body stays 8-12 m from the patches' edges, in his wind-ups and openings.) */
export const SHY = { spark: 11, near: 14, ticks: 50, speed: 2.4, say: 50, stamps: ['stomp', 'trample', 'roots', 'sweep'] };
export const BACK = { torch: 1.1, root: 1.3, burns: 5, breathe: 240, walk: 150, again: 12, stand: 120 };
/** The glade turns asleep (a half turn round its board's middle) only from these hidden places, at most three times. */
export const HIDDEN = [
  { x: ELDER.x + 13, z: ELDER.z + 6, y: SHELVES.s2, r: 4, name: 'hollow' },
  { x: WELL.x, z: WELL.z, y: WELL.floor, r: WELL.r, name: 'well' },
  { x: -149, z: -210, y: FLOOR + 16, r: 6, name: 'upper' }
];
export const TURNS = 3;
/** The bowl on his back: how near the hero must stand to light it. */
export const BOWL = { near: 2.2 };

// ---------------------------------------------------------------- foes: one group awake at a time, by the count of fires
/** Rosters by fires lit before this one (1, 2, 3): the forest's foes grow in number and mix, soldiers from two. */
export const GROUPS = {
  felling: { x: -138, z: -234, y: FLOOR, r: 12, spots: [[-142, -228], [-134, -238], [-146, -236], [-138, -226]],
    roster: [['thornling', 'thornling'], ['thornling', 'thornling', 'thornling', 'pretender'], ['thornling', 'thornling', 'thornling', 'soldier']] },
  thicket: { x: THICKET.x, z: THICKET.z, y: FLOOR, r: 10, spots: [[-174, -184], [-166, -189], [-172, -190], [-168, -183]],
    roster: [['thornling', 'thornling', 'thornling'], ['thornling', 'thornling', 'pretender', 'soldier'], ['thornling', 'pretender', 'pretender', 'soldier']] },
  // Its spots keep clear of the glade's trees (toys.js GLADE_TREES, 6 m in from the glade's rim of 31 m).
  rim: { x: -172, z: -222, y: FLOOR, r: 9, spots: [[-172, -220], [-166, -225], [-176, -228], [-166, -230]],
    roster: [['pretender'], ['pretender', 'thornling', 'thornling'], ['pretender', 'pretender', 'thornling', 'soldier']] },
  upper: { x: -155, z: -210, y: FLOOR + 16, r: 5, spots: [[-155, -208]],
    roster: [[], ['pretender'], ['pretender']] }
};
const LEAVE = 40;

/** The three chests of the forest: in the Elder's hollow, on the well's floor, on the crown under an amber seal that
 *  only the forest's own flame melts. */
export const CHESTS = [
  { name: 'forest.hollow', x: -159, z: -266, y: SHELVES.s2 },
  { name: 'forest.well', x: WELL.x + 2.4, z: WELL.z, y: WELL.floor },
  { name: 'forest.crown', x: -166, z: -270, y: SHELVES.crown, amber: true }
];
const CHEST_REACH = 1.8;

// ---------------------------------------------------------------- notes and the board

function story(run) {
  return {
    entered: false, hall: false, ring: false, flame: 'waiting', flameTick: 0, skipHeld: 0, flameFrom: null,
    torches: [false, false, false, false], roots: { front: 0, middle: 0, rear: 0 },
    antler: newAntler(), board: newBoard(), fight: null, bowl: 'cold', held: false,
    groups: Object.fromEntries(Object.keys(GROUPS).map(name => [name, { state: 'idle', ids: [] }])),
    found: [], chests: {}, breathAt: 0, seenTorches: false, turnedSeen: true, moss: false, breath: false
  };
}

/** The forest's notes, wherever the hero is: the current part's in `run.story`, the others' in their records. */
const notes = run => run.part === 'forest' ? run.story : run.parts?.forest?.story;

/** Old Antler's back, for make.js: the board the forest keeps in its notes. */
export function boards(run) {
  const n = notes(run);
  return n?.board ? [n.board] : [];
}

/** Warm air over the forest's fire once it burns: from his back up to 40 m (build.md 9). */
export function warmOf(run) {
  const n = notes(run);
  if (!run.lit?.includes('forest') || !n?.board) return [];
  const p = n.board.pose;
  return [{ x: p.x, z: p.z, r: 6, y0: p.y, top: p.y + 40, rise: 6 }];
}

// ---------------------------------------------------------------- the engine's hooks for Old Antler

const fightOf = run => run.enemies.find(e => e.guard === 'antler') ?? null;
const onHisBack = run => run.hero.on === BOARD_ID && !run.hero.air;

/** In part 1 he walks round his glade; when the hero has fallen off, he stops with a mushroom under his flank. */
function antlerWalk(run, e) {
  if (e.part !== 0) return false;
  const a = run.story.antler, angle = Math.atan2(e.z - GLADE.z, e.x - GLADE.x);
  if (!onHisBack(run)) {
    // Waiting over the nearest station: the mushroom under his left flank throws the hero back up.
    const st = nearestStation(angle);
    if (Math.abs(angleGap(angle, st.angle)) < .02) return true;
  }
  const next = angle + ROUND.walk / 60 / ROUND.r;
  const to = ringPoint(next, ROUND.r);
  const fx = to.x - e.x, fz = to.z - e.z, d = Math.hypot(fx, fz) || 1;
  Object.assign(e, { x: to.x, z: to.z, fx: fx / d, fz: fz / d });
  void a;
  return true;
}

const angleGap = (a, b) => Math.atan2(Math.sin(a - b), Math.cos(a - b));
const nearestStation = angle => STATIONS.reduce((best, st) => {
  const ahead = ((st.angle - angle) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI);
  return ahead < best.ahead ? { ...st, ahead } : best;
}, { ahead: Infinity });

/** During a move: the charge stops at a giant's trunk (and he is stunned), the lap runs round the glade. */
function antlerDrive(run, e, move) {
  if (e.move === 'lap') {
    const lap = e.lap ??= lapOf(e, run.tick);
    const p = lapAt(lap, run.tick);
    Object.assign(e, { x: p.x, z: p.z, fx: p.fx, fz: p.fz });
    return true;
  }
  if (e.move === 'charge') {
    const first = Math.min(...move.hits.map(h => h.at)), per = move.step / first;
    if (e.stateTick > first) return true;
    const before = position(e);
    const point = { x: e.x, z: e.z };
    // By his own will: the charge stops at the glade's edge, as his walk does (before, it ran him out over the cliff).
    groundOf(run).slide(point, e.fx * per, e.fz * per, e.radius, run.gates, run.solids, true);
    // Against a wall (the rim on the cliff, a fallen trunk) he stops where he stands: his body never goes into it.
    if (!point.hit) Object.assign(e, point);
    if (distance(before, e) < per * .4 && e.stateTick > 4 && GIANTS.some(([x, z, r]) => Math.hypot(e.x - x, e.z - z) < r + e.radius + 1)) {
      // Into a giant's trunk: he staggers and stands stunned, open.
      run.marks = run.marks.filter(m => m.enemyId !== e.id);
      Object.assign(e, { state: 'stun', stateTick: 0, stateTicks: ANTLER.stun, cast: null });
      // Told in this tick's events by antlerStep (the drive has none): the charge's marks end with his kneel.
      e.knelt = run.tick;
    }
    return true;
  }
  return false;
}

/** A lap: from where he is, counter-clockwise round the glade at his run's speed. */
const lapOf = (e, tick) => ({ from: tick, angle: Math.atan2(e.z - GLADE.z, e.x - GLADE.x), r: (ROUND.ring[0] + ROUND.ring[1]) / 2 });
function lapAt(lap, tick) {
  const t = Math.max(0, tick - lap.from - ANTLER.moves.lap.hits[0].at) / 60;
  const a = lap.angle + ROUND.run * t / lap.r, p = ringPoint(a, lap.r), q = ringPoint(a + .01, lap.r);
  const dx = q.x - p.x, dz = q.z - p.z, d = Math.hypot(dx, dz) || 1;
  return { x: p.x, z: p.z, fx: dx / d, fz: dz / d };
}

/** Where a hit lands, and how high: on his back, over its front or its rear, on the hero riding him, on his lap. */
function antlerMark(run, e, shape, hit) {
  const board = run.story.board, p = board.pose, ahead = { fx: Math.cos(p.yaw), fz: Math.sin(p.yaw) };
  const top = p.y;
  switch (shape.on) {
    case 'board': return { x: p.x, z: p.z, y: top, ...ahead };
    case 'front': return { x: p.x + ahead.fx * 8, z: p.z + ahead.fz * 8, y: top, fx: -ahead.fx, fz: -ahead.fz };
    case 'rear': return { x: p.x - ahead.fx * 4, z: p.z - ahead.fz * 4, y: top, ...ahead };
    case 'rider': return { x: run.hero.x, z: run.hero.z, y: onHisBack(run) ? top : run.hero.y, ...ahead };
    case 'lap': {
      const lap = e.lap = lapOf(e, run.tick), q = lapAt(lap, run.tick + hit.at);
      return { x: q.x, z: q.z, y: e.y, fx: q.fx, fz: q.fz };
    }
    default: return null;
  }
}

/** In part 1 only the burning roots hurt him: blows on his back or his legs do nothing. */
const antlerImmune = (run, e, hit) => e.part === 0 && hit.way !== 'root';

/** Old Antler as the engine knows him: his table and his place's sense. The part gives him (make.js `guardians`). */
export const SPEC = { ...ANTLER, walk: antlerWalk, drive: antlerDrive, mark: antlerMark, immune: antlerImmune };

// ---------------------------------------------------------------- setup, entering, leaving

/** A start or a retry in the forest. After a defeat in his fight: he stands on his glade over a station, awake; the
 *  things of the fight stand again (build.md 15); no rise again. The hero at the door; but once his ride is won
 *  (SPEC.keeps), a defeat begins at the start of part 2: his bar at two thirds, the hero on the glade before him. */
function setup(run, events) {
  const s = run.story;
  if (s.fight && !s.fight.won) {
    const st = STATIONS[0], yaw = yawOf(-Math.sin(st.angle), Math.cos(st.angle));
    const part = (s.fight.reached ?? 0) >= (SPEC.keeps ?? Infinity) ? SPEC.keeps : 0;
    Object.assign(s.antler, { mode: 'fight', root: { x: st.root.x, y: FLOOR, z: st.root.z, yaw }, lastState: null });
    play(s.antler, 'Idle', run.tick, true);
    pose(s.antler, s.board, run.tick, s.antler.root);
    s.board.prev = { ...s.board.pose };
    const burnt = part ? BACK.burns : 0;
    s.roots = { front: burnt, middle: burnt, rear: burnt };
    s.torches = [true, true, true, true];
    for (const t of GLADE_TREES) standTree(run, t);
    Object.assign(s, { smoke: [], shied: false, shyAt: 0 });
    wakeAntler(run, events, { retry: true, part });
    if (part) standBefore(run, st);
  }
}

/** The hero on the glade KEEP_GAP m in front of him at station `st`, facing him: back in his fight within moments. */
const KEEP_GAP = 11;
function standBefore(run, st) {
  const { hero } = run, fx = -Math.sin(st.angle), fz = Math.cos(st.angle);
  const x = st.root.x + fx * KEEP_GAP, z = st.root.z + fz * KEEP_GAP, y = FLOOR;
  Object.assign(hero, { x, z, y, px: x, pz: z, py: y, fx: -fx, fz: -fz, top: y, on: 0, safe: { x, z, y, support: 0 }, dashSafe: { x, z, y } });
}

function standTree(run, thing) {
  const w = worldOf(run);
  delete w.fallen[thing.id];
  delete w.toys[thing.id];
  w.broken = w.broken.filter(id => id !== thing.id);
  w.charred = w.charred.filter(id => id !== thing.id);
  w.rev++;
}

/** Leaving the forest: a fight not finished is forgotten (build.md 3); he lies down asleep again, the torches out. */
function leave(run) {
  const s = run.story;
  if (!s || s.fight?.won || s.antler.mode === 'rest') return;
  if (s.antler.mode !== 'sleep') {
    s.antler = newAntler();
    s.board = newBoard();
    s.torches = [false, false, false, false];
    s.roots = { front: 0, middle: 0, rear: 0 };
    s.fight = null;
  }
  for (const g of Object.values(s.groups)) if (g.state === 'awake') Object.assign(g, { state: 'idle', ids: [] });
}

function wakeAntler(run, events, { retry = false, part = 0 } = {}) {
  const s = run.story, a = s.antler;
  const e = doors.addGuardian(run, 'antler', { x: a.root.x, z: a.root.z, y: FLOOR }, events);
  Object.assign(e, { home: { x: GLADE.x, z: GLADE.z }, calm: run.tick + 180, ...aheadOf(a.root) });
  // A kept part: he begins there, at its border, and stands a moment (BACK.stand) before his first blow.
  if (part) Object.assign(e, { part, hp: SPEC.parts[part].below * e.maxHp, calm: run.tick + BACK.stand });
  s.fight = { id: e.id, won: false, since: run.tick, retry, reached: part };
  a.mode = 'fight';
  // The small foes of the glade's rim run off into the forest.
  const rim = s.groups.rim;
  run.enemies = run.enemies.filter(f => !rim.ids.includes(f.id));
  rim.state = 'cleared';
  changeStep(run, 'antler', events);
}

// ---------------------------------------------------------------- the tick

/** The hall's fork mushroom throws him up beside the first deck: coming down from it he drifts onto the deck (FORK.carry
 *  m/s toward its middle), so the way above takes whoever jumps on, also if he does nothing more. */
const FORK = { carry: 4, deck: 2901 };
function forkFlight(run, events) {
  const s = run.story, { hero } = run;
  if (events.some(e => e.type === 'launch' && e.thing === MUSHROOMS.hall.id && !e.hop)) s.fork = true;
  if (!s.fork) return;
  const deck = FIXED.find(p => p.id === FORK.deck);
  if (!hero.air || !deck) { s.fork = false; return; }
  const cx = (deck.x0 + deck.x1) / 2, cz = (deck.z0 + deck.z1) / 2, dx = cx - hero.x, dz = cz - hero.z, d = Math.hypot(dx, dz);
  const over = hero.x > deck.x0 + .6 && hero.x < deck.x1 - .6 && hero.z > deck.z0 + .6 && hero.z < deck.z1 - .6;
  if (hero.y > deck.top + .3 && !over && d > .1) {
    const step = Math.min(d, FORK.carry / 60), point = { x: hero.x, z: hero.z };
    groundOf(run).slide(point, dx / d * step, dz / d * step, run.tuning.hero.radius, run.gates, run.solids);
    Object.assign(hero, { x: point.x, z: point.z });
  }
}

/** One heart to be found in each room before the glade (the driver's word after the first blind player): taken, it
 *  comes again when the hero comes back into the forest. */
export const ROOM_HEARTS = [[-118, -226], [-140, -241], [-126, -197], [-152, -191], [-166, -191], [-150, -257]].map(([x, z], i) => ({ id: 2990 + i, x, z }));
function roomHearts(run, events) {
  const s = run.story;
  s.heartsTaken ??= [];
  for (const e of events) if (e.type === 'heartTake') {
    const h = ROOM_HEARTS.find(p => Math.hypot(p.x - e.x, p.z - e.z) < .1);
    if (h && !s.heartsTaken.includes(h.id)) s.heartsTaken.push(h.id);
  }
  for (const h of ROOM_HEARTS) {
    if (s.heartsTaken.includes(h.id) || run.pickups.some(p => p.id === h.id)) continue;
    run.pickups.push({ id: h.id, x: h.x, z: h.z, until: Number.MAX_SAFE_INTEGER, kept: true });
  }
}

function enter(run) {
  if (run.story) run.story.heartsTaken = [];
}

function update(run, events) {
  const s = run.story, { hero } = run;
  if (run.status !== 'play' && run.status !== undefined) return;
  s.events = events;
  // The entrance's line belongs to the entrance: said once there, on the first steps in from the fog; one who comes
  // in elsewhere (a lab start, a glide down onto the glade) never hears it later in another place.
  if (!s.entered) {
    s.entered = true;
    if (Math.hypot(hero.x - SPOTS.entry.x, hero.z - SPOTS.entry.z) < ENTRANCE) events.push({ type: 'say', line: 'forestEnter' });
  }
  // His throw at the end of the part is no fall: the hints belong to the first part's own fight.
  const legs = run.enemies.find(f => f.guard === 'antler' && f.part === 0 && f.state !== 'shift');
  // Fallen off his back in his first part: once, Flick shows the way back up (the glowing mushroom under his flank).
  if (legs && !s.upTold && s.wasOnBack && !onHisBack(run) && !run.hero.air) {
    s.upTold = true;
    events.push({ type: 'say', line: 'antlerUp' });
  }
  if (legs) s.wasOnBack = s.wasOnBack || onHisBack(run);
  // Steel on his legs in his first part does nothing: once, Flick says where the thorns are.
  if (legs && !s.backTold && events.some(e => e.type === 'hit' && e.id === legs.id)) {
    s.backTold = true;
    events.push({ type: 'say', line: 'antlerBack' }, { type: 'spark', kind: 'legs', x: legs.x, z: legs.z });
  }
  for (const e of events) if (e.type === 'counter' && e.enemyType === 'thornling') {
    const foe = run.enemies.find(f => f.id === e.id);
    if (foe) rollBack(run, foe, events);
  }
  forkFlight(run, events);
  // The burning tree crackles until the forest is lit: heard from about 45 m, louder as one comes nearer (the sound's
  // distance does that), at uneven beats.
  if (!run.lit?.includes('forest') && Math.hypot(hero.x - EMBER.x, hero.z - EMBER.z) < 45 && run.tick % (37 + (Math.floor(run.tick / 37) % 3) * 11) === 0) {
    events.push({ type: 'crackle', x: EMBER.x, z: EMBER.z, y: FLOOR + 3 });
  }
  // The first flame borrowed for the blade (a brazier, the embers): Flick says what it is for, once.
  if (!s.kindleTold && events.some(e => e.type === 'kindle')) { s.kindleTold = true; events.push({ type: 'say', line: 'forestKindle' }); }
  roomHearts(run, events);
  groups(run, events);
  riddle(run, events);
  flameStep(run, events);
  antlerStep(run, events);
  turnAsleep(run, events);
  chests(run, events);
  bowlStep(run, events);
  s.events = null;
  void hero;
}

// ---------------------------------------------------------------- foes

function groups(run, events) {
  const s = run.story, { hero } = run, n = Math.max(1, Math.min(3, (run.lit?.length ?? 1) - (run.lit?.includes('forest') ? 1 : 0)));
  for (const [name, g] of Object.entries(GROUPS)) {
    const st = s.groups[name], d = Math.hypot(hero.x - g.x, hero.z - g.z), level = Math.abs(hero.y - g.y) < 4;
    if (st.state === 'idle' && d < g.r && level && !run.enemies.some(e => !e.guardian && e.hp && !st.ids.includes(e.id) && e.state !== 'dead')) {
      const roster = g.roster[n - 1];
      if (!roster.length) { st.state = 'cleared'; continue; }
      st.ids = roster.map((type, i) => {
        const [x, z] = g.spots[i % g.spots.length];
        const e = doors.addEnemy(run, type, { x, z, y: g.y }, type === 'pretender' ? 'move' : 'spawn', events);
        if (type === 'pretender') e.pretends = true;
        return e.id;
      });
      st.state = 'awake';
    } else if (st.state === 'awake') {
      const alive = run.enemies.filter(e => st.ids.includes(e.id) && e.hp > 0);
      if (!alive.length) st.state = 'cleared';
      else if (d > g.r + LEAVE) {
        run.enemies = run.enemies.filter(e => !st.ids.includes(e.id));
        Object.assign(st, { state: 'idle', ids: [] });
      }
    }
  }
}

// ---------------------------------------------------------------- the riddle and the flame

function riddle(run, events) {
  const s = run.story;
  // The fire stopped at the moss once: Flick says why, once.
  if (!s.moss && RIDDLE.moss.every(m => whole(run, m))) {
    const cells = worldOf(run).cells.burning;
    if (cells.some(b => b.i === Math.floor(-134 / 2) && b.j === Math.floor(-201 / 2)) && run.tick % 60 === 0 && distance(run.hero, RIDDLE.embers) < 14) {
      s.moss = true;
      events.push({ type: 'say', line: 'mossOut' });
    }
  }
  if (!s.ring && RIDDLE.ring.filter(t => !whole(run, t)).length >= 3) {
    s.ring = true;
    events.push({ type: 'ringOpen', ...position(EMBER) }, { type: 'save', why: 'ring' });
  }
}

/** Whether the hero can reach the burning tree: the ring burnt open, or he stands inside it anyhow. */
const atEmber = run => Math.hypot(run.hero.x - EMBER.x, run.hero.z - EMBER.z) < FLAME.near && !run.hero.air;

function flameStep(run, events) {
  const s = run.story, { hero } = run;
  if (s.flame === 'waiting' && atEmber(run)) {
    s.flame = 'scene';
    s.flameTick = 0;
    s.skipHeld = 0;
    events.push({ type: 'flame', state: 'scene', ...position(EMBER) });
  }
  if (s.flame !== 'scene') return;
  hero.still = hero.locked = run.tick + 2;
  s.skipHeld = run.buttons?.powerHeld ? s.skipHeld + 1 : 0;
  s.flameTick++;
  // The scene's two lines at their beats, and the blade alight from the moment the flame goes into it.
  if (s.flameTick === FLAME.hello) events.push({ type: 'say', line: 'emberHello', always: true });
  if (s.flameTick === FLAME.rude) events.push({ type: 'say', line: 'emberRude', always: true });
  if (s.flameTick >= FLAME.blade) hero.litUntil = Math.max(hero.litUntil ?? 0, run.tick + 600);
  if (s.flameTick >= FLAME.ticks || s.skipHeld >= FLAME.skip) {
    s.flame = 'taken';
    if (run.powers && !run.powers.flame) {
      run.powers.flame = true;
      events.push({ type: 'power', name: 'flame', won: true });
    }
    events.push({ type: 'flame', state: 'taken', skipped: s.flameTick < FLAME.ticks, ...position(EMBER) },
      { type: 'say', line: 'flameTaken' }, { type: 'save', why: 'power' });
    if (!reached(run.stepName, 'glade')) changeStep(run, 'glade', events);
  }
}

// ---------------------------------------------------------------- his back: torches, roots, rise, fight, rest

function antlerStep(run, events) {
  const s = run.story, a = s.antler, { hero } = run;
  const e = fightOf(run);
  if (a.mode === 'sleep') {
    pose(a, s.board, run.tick);
    // Four torches lit: he breathes faster and waits for the hero on his back.
    if (s.torches.every(Boolean)) {
      if (run.tick - s.breathAt >= BACK.breathe) {
        s.breathAt = run.tick;
        events.push({ type: 'breathe', ...position(s.board.pose) });
      }
      if (onHisBack(run)) {
        a.mode = 'wake';
        play(a, 'Wake', run.tick, true);
        // Seen once: a later rise (after leaving the forest with the fight unfinished) comes up at once.
        if (s.riseSeen) a.since = run.tick - RISE.seen;
        s.riseSeen = true;
        s.riseSkip = 0;
        events.push({ type: 'rise', ...position(s.board.pose) }, { type: 'say', line: 'antlerWake' }, { type: 'save', why: 'rise' });
      }
    }
    if (!s.breath && distance(hero, GLADE) < GLADE.r + 4 && distance(hero, GLADE) > 12) {
      s.breath = true;
      events.push({ type: 'say', line: 'forestBreath' });
    }
    return;
  }
  if (a.mode === 'wake') {
    // The scene of the rise (the view's eye on him from the ground): Tavi is held, safe on his back, for at most
    // RISE.hold; power held skips to the end of it.
    const t = run.tick - a.since;
    s.riseSkip = run.buttons?.powerHeld ? (s.riseSkip ?? 0) + 1 : 0;
    if (s.riseSkip >= FLAME.skip && t < RISE.seen) a.since = run.tick - RISE.seen;
    if (t < RISE.hold && onHisBack(run)) hero.still = hero.locked = run.tick + 2;
    pose(a, s.board, run.tick);
    if (clipDone(a, run.tick)) {
      play(a, 'Idle', run.tick, true);
      wakeAntler(run, events);
    }
    return;
  }
  if (s.slid) {
    if (hero.air) hero.top = Math.min(hero.top, FLOOR + 1);
    else s.slid = false;
  }
  if (a.mode === 'fight') {
    if (!e) return;
    if (e.knelt === run.tick) events.push({ type: 'kneel', id: e.id, enemyType: 'guardian' });
    if (e.state === 'awake') {
      s.fight.won = true;
      a.mode = 'healed';
      play(a, 'Healed', run.tick, true);
      events.push({ type: 'say', line: 'antlerHealed', always: true });
      pose(a, s.board, run.tick, { ...a.root, x: e.x, z: e.z });
      return;
    }
    // Calm in part 1 while the hero is not on his back: no blow, he walks to a station and waits. Between two moves
    // on his back he walks a while: time to reach a root.
    if (e.part === 0 && !onHisBack(run)) e.calm = run.tick + 2;
    if (e.part === 0 && e.state !== a.lastState && ['recover', 'open'].includes(e.state)) e.calm = run.tick + e.stateTicks + BACK.walk;
    a.lastState = e.state;
    s.fight.reached = Math.max(s.fight.reached ?? 0, e.part);
    // A new part begins: the hero thrown off (or his fire caught) gets two seconds to stand before the first blow.
    if (events.some(x => x.type === 'guardianPart' && x.begun && x.id === e.id)) e.calm = run.tick + BACK.stand;
    const clip = clipFor(run, e);
    play(a, clip, run.tick, clip !== a.clip);
    const yaw = yawOf(e.fx, e.fz);
    const s2 = pose(a, s.board, run.tick, { x: e.x, y: FLOOR, z: e.z, yaw });
    // The throw: past the middle of the throw-off, whoever is on his back slides off his right side.
    if (a.clip === 'ThrowOff' && clipTime(a, run.tick) >= CLIP_SHARE('ThrowOff') && onHisBack(run) && a.thrownAt !== a.since) {
      a.thrownAt = a.since;
      slideOff(run, events);
    }
    // After his first part he will not carry the hero: whoever lands on his back is shaken off at once.
    if (e.part >= 1 && e.state !== 'shift' && onHisBack(run)) slideOff(run, events, false);
    if (e.part === 1) dryPatches(run, s, e, events);
    // A fire under him in part 2: he panics, stands open.
    // Not in the first two seconds of the part: he has just thrown the hero off and stands to look (BACK.stand).
    if (e.part === 1 && ['move', 'recover'].includes(e.state) && !(e.calm > run.tick) && fireUnder(run, e)) {
      Object.assign(e, { state: 'stun', stateTick: 0, stateTicks: 120 });
      events.push({ type: 'panic', id: e.id, ...position(e) });
    }
    // His burning lap fells the trees in his way, each with its warning.
    if (e.move === 'lap' && e.state === 'tell') lapTrees(run, e, events);
    void s2;
    return;
  }
  if (a.mode === 'healed') {
    pose(a, s.board, run.tick, a.root);
    if (clipDone(a, run.tick)) {
      a.mode = 'home';
      play(a, 'Walk', run.tick, true);
    }
    return;
  }
  if (a.mode === 'home') {
    // He walks back to his bed, and lies down in it.
    const to = SLEEP_ROOT, d = Math.hypot(to.x - a.root.x, to.z - a.root.z), step = ROUND.walk / 60;
    if (d <= step) {
      a.mode = 'lying';
      play(a, 'LieDown', run.tick, true);
      pose(a, s.board, run.tick, { ...to });
      run.enemies = run.enemies.filter(f => f.guard !== 'antler');
      return;
    }
    const fx = (to.x - a.root.x) / d, fz = (to.z - a.root.z) / d;
    pose(a, s.board, run.tick, { x: a.root.x + fx * step, y: FLOOR, z: a.root.z + fz * step, yaw: yawOf(fx, fz) });
    return;
  }
  if (a.mode === 'lying') {
    pose(a, s.board, run.tick, { ...SLEEP_ROOT });
    if (clipDone(a, run.tick)) {
      a.mode = 'rest';
      play(a, 'Rest', run.tick, true);
      pose(a, s.board, run.tick, { ...SLEEP_ROOT });
      settleBoard(s.board);
      changeStep(run, 'free', events);
      events.push({ type: 'bowl', state: 'ready', part: 'forest', ...position(s.board.pose) }, { type: 'save', why: 'guardian' });
    }
  }
}

/** Seconds into a clip after which its blow (or its throw) has come. */
const CLIP_SHARE = name => CLIPS[name].seconds * (CLIPS[name].blow?.[0] ?? .6);

function clipFor(run, e) {
  if (e.state === 'shift') return e.part === 0 ? 'ThrowOff' : 'Burn';
  if (e.state === 'tell') return CLIP_OF[e.move] ?? 'Idle';
  if (e.state === 'open') return 'Tired';
  if (e.state === 'stun') return 'Kneel';
  if (e.state === 'recover') return 'Idle';
  return 'Walk';
}

/** Off his right side, a little way down: he lands on the grass. */
function slideOff(run, events, say = true) {
  const board = run.story.board, p = board.pose, right = { x: -Math.sin(p.yaw), z: Math.cos(p.yaw) };
  const { hero } = run, far = board.hw - local(p, hero.x, hero.z).s + 1.2;
  groundOf(run).slide(hero, right.x * far, right.z * far, run.tuning.hero.radius, run.gates, run.solids);
  // A slide down his flank, not a fall: it costs no hearts. A fall's harm is counted from `top`; while the slide lasts
  // antlerStep holds it at the glade (see `slid`).
  Object.assign(hero, { air: 1, vy: 0, on: null, top: FLOOR + 1 });
  run.story.slid = true;
  if (say) events.push({ type: 'say', line: 'antlerThrow' });
  events.push({ type: 'thrown', ...position(hero) });
}

/**
 * The world tells part 2's way before Flick does: where his stamps land by a dry patch it smokes; the first time he
 * comes near a smoking one he shies from it, a visible step back; then Flick's line, once.
 */
function dryPatches(run, s, e, events) {
  s.smoke ??= [];
  for (const x of events) {
    if (x.type !== 'strike' || x.id !== e.id || !SHY.stamps.includes(x.move)) continue;
    GLADE_DRY.forEach((p, i) => {
      if (s.smoke[i] || Math.hypot(x.x - p.x, x.z - p.z) > p.r + SHY.spark) return;
      s.smoke[i] = run.tick;
      events.push({ type: 'smoulder', at: i, x: p.x, z: p.z, y: FLOOR });
    });
  }
  if (!s.shied && ['move', 'recover'].includes(e.state) && !(e.calm > run.tick)) {
    const p = GLADE_DRY.find((q, i) => s.smoke[i] && Math.hypot(e.x - q.x, e.z - q.z) < q.r + e.radius + SHY.near);
    if (p) {
      const dx = e.x - p.x, dz = e.z - p.z, d = Math.hypot(dx, dz) || 1;
      e.shy = { until: run.tick + SHY.ticks, ax: dx / d, az: dz / d };
      s.shied = true;
      s.shyAt = run.tick;
      events.push({ type: 'shy', id: e.id, x: e.x, z: e.z, toward: { x: p.x, z: p.z } });
    }
  }
  // The step back: away from the smoke, his head still to it, only between his blows (never through a wind-up).
  if (e.shy && run.tick < e.shy.until && ['move', 'recover'].includes(e.state)) {
    const step = SHY.speed / 60, point = { x: e.x, z: e.z };
    groundOf(run).slide(point, e.shy.ax * step, e.shy.az * step, e.radius, run.gates, run.solids, true);
    // Never into the hero: his body stops a step short of whoever stands behind him.
    const room = Math.hypot(point.x - run.hero.x, point.z - run.hero.z) - e.radius - run.tuning.hero.radius;
    if (!point.hit && room > .3) Object.assign(e, { x: point.x, z: point.z, fx: -e.shy.ax, fz: -e.shy.az });
    else e.shy = null;
  }
  if (s.shyAt && run.tick === s.shyAt + SHY.say) events.push({ type: 'say', line: 'antlerShy' });
}

function fireUnder(run, e) {
  const cells = worldOf(run).cells.burning;
  return cells.some(b => Math.hypot((b.i + .5) * 2 - e.x, (b.j + .5) * 2 - e.z) < e.radius + 1);
}

function lapTrees(run, e, events) {
  const lap = e.lap;
  if (!lap) return;
  const ahead = lapAt(lap, run.tick + run.tuning.toys.tree.warn + run.tuning.toys.tree.ticks);
  for (const t of GLADE_TREES) {
    if (!whole(run, t) || Math.hypot(t.x - ahead.x, t.z - ahead.z) > 7.5) continue;
    // Toward the middle of the glade, across his way.
    fell(run, t, dirIndex(GLADE.x - t.x, GLADE.z - t.z), { by: null, x: t.x, z: t.z }, events);
  }
}

/** A blow of the hero: a torch lights (and lights the blade), a root burns with an open flame or sparks under steel. */
function contact(run, shape, events) {
  const s = run.story, a = s.antler;
  if (!['sleep', 'fight'].includes(a.mode) && a.mode !== 'wake') return;
  const sm = sample(a.clip, clipTime(a, run.tick)), pts = points(a, sm), span = blowSpan(run.hero.y);
  const near = (p, r) => overlap(span, { low: p.y - 1.2, high: p.y + 1.2 }) && Math.hypot(p.x - shape.x, p.z - shape.z) <= (shape.r ?? shape.length ?? 2) + r;
  const fire = burning(run);
  TORCHES.forEach((name, i) => {
    const p = pts.torches[name];
    if (!near(p, BACK.torch)) return;
    if (s.torches[i]) { kindle(run, events); return; }
    if (!fire) { events.push({ type: 'spark', kind: 'torch', ...p }); return; }
    s.torches[i] = true;
    events.push({ type: 'torch', n: i, lit: s.torches.filter(Boolean).length, ...p });
    if (!s.seenTorches) s.seenTorches = true;
  });
  const e = fightOf(run);
  if (!e || e.part !== 0 || a.mode !== 'fight') return;
  for (const name of ROOTS) {
    const p = pts.roots[name];
    if (s.roots[name] >= BACK.burns || !near(p, BACK.root)) continue;
    // One blow touches a root once (a blow is active several ticks).
    if (run.tick - (s.rootAt?.[name] ?? -1e9) < BACK.again) continue;
    (s.rootAt ??= {})[name] = run.tick;
    if (!fire) {
      // Steel on a root: sparks, a dead sound, and the torches flare: what it wants is fire.
      events.push({ type: 'spark', kind: 'root', root: name, ...p }, { type: 'flare', part: 'torches' });
      continue;
    }
    if (++s.roots[name] < BACK.burns) { events.push({ type: 'rootBurn', root: name, n: s.roots[name], ...p }); continue; }
    events.push({ type: 'rootBurnt', root: name, ...p });
    const burnt = ROOTS.filter(r => s.roots[r] >= BACK.burns).length;
    if (burnt < 3) e.hp = e.maxHp * (1 - burnt / 9);
    else doors.harm(run, e, { amount: e.hp, way: 'root', finish: true, by: 'hero', x: p.x, z: p.z }, events);
  }
}

// ---------------------------------------------------------------- the glade that turns

function turnAsleep(run, events) {
  const s = run.story, a = s.antler, { hero } = run;
  if (a.mode !== 'sleep' || a.turns >= TURNS) return;
  const zone = HIDDEN.find(h => Math.hypot(hero.x - h.x, hero.z - h.z) < h.r && Math.abs(hero.y - h.y) < 3);
  if (!zone || s.turnZone === zone.name) {
    if (!zone) s.turnZone = null;
    return;
  }
  s.turnZone = zone.name;
  // A half turn round his board's middle: the bed fits him either way; each torch keeps its state and goes with him.
  const c = s.board.pose;
  a.turns++;
  a.root = { x: 2 * c.x - a.root.x, y: a.root.y, z: 2 * c.z - a.root.z, yaw: a.root.yaw + Math.PI };
  a.base = { ...a.root };
  pose(a, s.board, run.tick, a.root);
  s.board.prev = { ...s.board.pose };
  s.turnedSeen = false;
  events.push({ type: 'gladeTurned', turns: a.turns });
}

// ---------------------------------------------------------------- chests and the bowl

function chests(run, events) {
  const s = run.story, { hero } = run;
  if (s.turnedSeen === false && s.torches.some(Boolean) && distance(hero, GLADE) < GLADE.r && distance(hero, GLADE) > 10) {
    s.turnedSeen = true;
    events.push({ type: 'say', line: 'gladeTurned' });
  }
  for (const c of CHESTS) {
    if (s.found.includes(c.name) || s.chests[c.name] === 'opening' || hero.air || Math.abs(hero.y - c.y) > .6 || distance(hero, c) > CHEST_REACH) continue;
    if (c.amber && !run.powers?.flame) {
      if (!s.amberTold && burning(run)) { s.amberTold = true; events.push({ type: 'say', line: 'amberBorrowed' }); }
      continue;
    }
    s.chests[c.name] = 'opening';
    events.push({ type: 'chest', which: c.name, ...position(c) });
    const pool = run.gifts.filter(id => !run.cards.includes(id));
    if (pool.length) offer(run, events, c.name, run.gifts);
    else {
      heal(run, hero.maxHearts, events);
      s.found.push(c.name);
    }
  }
}

function onChoose(run, id, events, chest) {
  const s = run.story;
  if (CHESTS.some(c => c.name === chest) && !s.found.includes(chest)) s.found.push(chest);
}

function bowlStep(run, events) {
  const s = run.story, { hero } = run;
  const press = !!run.buttons?.powerHeld && !s.held;
  s.held = !!run.buttons?.powerHeld;
  if (s.antler.mode !== 'rest') return;
  const bowl = onBoard(s.antler.root, sample('Rest', 0), PLACES.bowl);
  // The bowl burns only once the story controller has taken the light (it reads this tick's events after the part):
  // a refused light leaves it ready, never lit for show.
  if (s.asked) {
    if (run.lit?.includes('forest')) events.push({ type: 'bowl', state: 'lit', part: 'forest', ...position(bowl) });
    s.asked = false;
  }
  if (run.lit?.includes('forest')) return;
  if (press && Math.hypot(hero.x - bowl.x, hero.z - bowl.z) < BOWL.near && Math.abs(hero.y - s.board.pose.y) < 1 && !hero.air) {
    // The story controller takes the light, or says why not ("Not while he's looking."); the bowl stays ready.
    events.push({ type: 'light', part: 'forest' });
    s.asked = true;
  }
}

/**
 * The rims hold foes in (solids 'foes'), so two cases are the place's own:
 *  - a foe out of the rooms (thrown or rolled out, off a deck, from flight, out past a way's side into the wings)
 *    walks back in after OUT_BACK ticks: to the nearest way (ways have no rim), then on as ever;
 *  - with the hero out of the rooms beyond the rim (a jump, a glide), foes go back to where they woke, out of his reach,
 *    and wait there; they never stand at the rim to be speared.
 */
const OUT_BACK = 30;
function foeStep(run, e) {
  if (e.guardian || !e.home) return false;
  const out = outside(e.x, e.z);
  if (out > .5) {
    e.outFor = (e.outFor ?? 0) + 1;
    if (e.outFor < OUT_BACK) return false;
    // Behind a rim (it holds foes) to the nearest way, which has none, along the wings; once in it, home as ever.
    const way = nearestWay(e.x, e.z);
    if (!way || way.d < .1) return false;
    const pace = Math.min(way.d, (run.tuning[e.type]?.speed ?? 3) / 60), gx = (way.x - e.x) / way.d, gz = (way.z - e.z) / way.d;
    groundOf(run).slide(e, gx * pace, gz * pace, e.radius, run.gates, run.solids);
    Object.assign(e, { fx: gx, fz: gz });
    e.request = null;
    return true;
  }
  e.outFor = 0;
  if (outside(run.hero.x, run.hero.z) <= 0 || run.hero.air) return false;
  const dx = e.home.x - e.x, dz = e.home.z - e.z, d = Math.hypot(dx, dz);
  if (d > .3) {
    const pace = Math.min(d, (run.tuning[e.type]?.speed ?? 3) / 60);
    groundOf(run).slide(e, dx / d * pace, dz / d * pace, e.radius, run.gates, run.solids);
  }
  const hx = run.hero.x - e.x, hz = run.hero.z - e.z, h = Math.hypot(hx, hz) || 1;
  Object.assign(e, { fx: hx / h, fz: hz / h });
  e.request = null;
  return true;
}

/** The rims' trunks: walls to the hero only inside the rooms (from the wings behind them, after a fall or a glide, he
 *  slides through), to foes always (`who` 'foes'): a foe that followed him out stood in the wings behind them for ever. */
function solids(run, who) {
  return who === 'foes' || outside(run.hero.x, run.hero.z) <= 0 ? RIM_WALLS : [];
}

export const script = { level: null, steps, story, setup, enter, update, contact, onChoose, leave, solids, foeStep };
export { BED, HALL, SPOTS };
