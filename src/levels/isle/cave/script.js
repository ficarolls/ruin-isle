// The cave's own story (four-fires, world.md "3. Пещера", isle-cave plan): the dark, the rule of noise, the crystals
// and their notes, the hammer in its crater, the beam through the hall of the lake and the seal it opens, the blind
// foes by the count of fires, the three chests. Steps of the part: dark, hammer, seal, listener, free.
// The hall keeps her first part won across retries and her return to the light across visits.
import { distance, position } from '../../../enemies.js';
import { indexOf, standAgain, whole, worldOf } from '../../../toys.js';
import { changeStep, heal, offer } from '../../../script.js';
import { doors } from '../make.js';
import { groundOf } from '../../ground.js';
import { ANTE, BOWL, CRATER, HALL, HAMMER, ISLE_C, LAKE, LISTENER_AT, SONG, SPOTS, SUN, land, roomAt } from './land.js';
import { COLUMNS, RINGS, SPEC, fightOf } from './listener.js';
import { lastColumn, newVault, strikeColumn, vaultStep } from './vault.js';
import { BEAM } from './toys.js';
import { gather } from './noise.js';
import { groundRinger, throwDigger } from './foes.js';
import { folkStep, newFolk, strikeNib } from './folk.js';

const steps = ['dark', 'hammer', 'seal', 'listener', 'free'];
const reached = (name, target) => steps.indexOf(name) >= steps.indexOf(target);

// ---------------------------------------------------------------- numbers
/** The hammer's scene: how near, how long (at most 6 s), how long the power key is held to skip it. */
export const HAMMER_SCENE = { near: 1.8, ticks: 300, echo: 70, grip: 150, skip: 30 };
/** The seal: ticks of the beam held on it to open, how fast its charge drains when the beam leaves. */
export const SEAL = { charge: 60, drain: 2 };
/** The three chests (chest-gifts): the singing wall's niche, the island past the 6 m gap, the end of the cart. */
export const CHESTS = [
  { name: 'cave.song', x: SONG.chest.x, z: SONG.chest.z, y: SONG.y },
  { name: 'cave.isle', x: ISLE_C.x, z: ISLE_C.z, y: ISLE_C.y },
  { name: 'cave.cart', x: 160, z: -262.8, y: LAKE.y }
];
const CHEST_REACH = 1.6;

/**
 * The blind foes by the count of fires lit before the cave (1, 2 or 3; build.md and the plan's table). Each group wakes
 * when the hero comes into its room of hearing, and is forgotten when he leaves it. `roost` and `lurk` are the blind
 * ones' waiting states (they wait for a noise, not for the hero's nearness); a soldier sees.
 */
export const GROUPS = {
  gallery: {
    room: 'gallery', y: 12,
    spots: [[154, -210, 20], [158, -216.5, 20], [162, -211, 20], [166, -215, 20]],
    roster: [['ringer', 'ringer', 'ringer'], ['ringer', 'ringer', 'ringer', 'ringer'], ['ringer', 'ringer', 'ringer', 'ringer']]
  },
  shore: {
    room: 'lake', y: LAKE.y,
    spots: [[138, -259, null], [144, -259.5, 17], [156, -259.5, 17], [132, -259.5, 17], [124.4, -259.6, null]],
    roster: [['digger', 'ringer', 'ringer'], ['digger', 'digger', 'ringer', 'ringer'], ['digger', 'ringer', 'ringer', 'ringer', 'soldier']]
  },
  ante: {
    room: 'ante', y: ANTE.y1,
    spots: [[136, -296.5, null], [134, -299, 17], [138, -293.5, 17], [136, -300.5, null], [133.5, -294, null]],
    roster: [['digger'], ['digger', 'ringer', 'ringer', 'soldier'], ['digger', 'digger', 'ringer', 'soldier']]
  }
};
/** At most this many foes awake in the part (build.md 17). */
const AWAKE = 8;
/** Out of a group's room this long (a roll through its door and back), the group is forgotten. */
const AWAY = 120;

// ---------------------------------------------------------------- the story's notes

function story() {
  return {
    entered: false, hammer: 'lying', hammerTick: 0, skipHeld: 0,
    seal: { charge: 0, open: false }, beam: null,
    groups: Object.fromEntries(Object.keys(GROUPS).map(name => [name, { state: 'idle', ids: [] }])),
    found: [], chests: {}, ears: { noise: [], pulse: 0 }, folk: newFolk(),
    listener: { mode: 'sleep', shut: false, reached: 0, won: false }
  };
}

/** The cave's notes wherever the hero is: the current part's in `run.story`, the others' in their records. */
export const notes = run => run.part === 'cave' ? run.story : run.parts?.cave?.story;

// ---------------------------------------------------------------- the beam

/** A prism's facing now, in degrees: where it stood, and an eighth round for each blow it took. */
export const facingOf = (run, prism) => (prism.facing + 45 * (worldOf(run).toys[prism.id]?.turn ?? 0)) % 360;
const PRISMS = [BEAM.a, BEAM.b];

/**
 * The beam through the hall: from the crack in the vault onto prism A, then where each prism faces, until it meets
 * rock (land higher than its height), a whole thing that stands in its way, the seal, or 60 m. Gives the points of its
 * path (x, z, y) and what it ended on: 'seal', a thing's id, 'rock' or 'far'. The picture draws exactly this (test 6).
 */
export function beamPath(run) {
  const index = indexOf(script.level);
  const level = PRISMS[0].y + BEAM.height;
  const path = [{ ...BEAM.source }, { x: BEAM.a.x, z: BEAM.a.z, y: level }];
  let from = BEAM.a, end = 'far';
  const used = new Set([BEAM.a.id]);
  for (let leg = 0; leg < 4; leg++) {
    const deg = facingOf(run, from), a = deg * Math.PI / 180, dx = Math.sin(a), dz = -Math.cos(a);
    let hit = null;
    for (let d = .7; d <= 60; d += .25) {
      const x = from.x + dx * d, z = from.z + dz * d;
      if (Math.hypot(x - BEAM.seal.x, z - BEAM.seal.z) <= BEAM.seal.r) { hit = { x, z, end: 'seal' }; break; }
      const ground = land(x, z);
      if (ground !== null && ground > level) { hit = { x, z, end: 'rock' }; break; }
      const thing = index?.things.find(t => !used.has(t.id) && Math.hypot(t.x - x, t.z - z) <= thingR(t) && whole(run, t) && t.y <= level && t.y + (t.h ?? hOf(t)) >= level);
      if (thing) { hit = { x: thing.x, z: thing.z, end: thing.id, thing }; break; }
    }
    if (!hit) { const x = from.x + dx * 60, z = from.z + dz * 60; path.push({ x, z, y: level }); break; }
    path.push({ x: hit.x, z: hit.z, y: level });
    end = hit.end;
    if (hit.thing?.kind === 'prism') { from = hit.thing; used.add(from.id); continue; }
    break;
  }
  return { path, end };
}
const SIZES = { prism: [.6, 1.6], dull: [.9, 2], crystal: [.4, 1.2], cluster: [.9, 2.4], stone: [.9, 1.6], column: [.7, 6], wallstone: [.8, 2.4] };
const thingR = t => SIZES[t.kind]?.[0] ?? 0;
const hOf = t => SIZES[t.kind]?.[1] ?? 0;

function beamStep(run, events) {
  const s = run.story;
  const beam = beamPath(run);
  s.beam = beam;
  if (s.seal.open) return;
  if (beam.end === 'seal') s.seal.charge = Math.min(SEAL.charge, s.seal.charge + 1);
  else s.seal.charge = Math.max(0, s.seal.charge - SEAL.drain);
  if (s.seal.charge >= SEAL.charge) {
    s.seal.open = true;
    run.gates.seal = true;
    run.gateTick.seal = 0;
    events.push({ type: 'seal', open: true, ...position(BEAM.seal) }, { type: 'say', line: 'sealOpen' }, { type: 'save', why: 'seal' });
    if (!reached(run.stepName, 'seal')) changeStep(run, 'seal', events);
  }
}

/** The seal shut is a door of crystal across the antechamber's mouth, at every height a body has there. */
function solids(run) {
  const list = COLUMNS.map(c => ({ ...c }));
  const prop = lastColumn(run);
  if (prop) list.push(prop);
  // After Continue the guardian is a sleeping picture, without the fight's body.
  if (run.story?.listener?.mode === 'healed' && !fightOf(run)) {
    list.push({ ...position(SUN), r: SPEC.radius, low: HALL.y, high: HALL.y + SPEC.tall, name: 'restingListener' });
  }
  if (run.story?.listener?.shut) list.push(HALL_DOOR);
  if (run.gates?.seal) return list;
  return [...list, { box: true, x: (ANTE.x0 + ANTE.x1) / 2, z: ANTE.z1, hx: (ANTE.x1 - ANTE.x0) / 2 + 1.2, hz: .5, low: LAKE.y - 1, high: LAKE.y + 6, name: 'seal' }];
}

// ---------------------------------------------------------------- the Listener

/** The door of her hall: shut behind the hero once he is in, until her fight ends. A step up the antechamber from its
 *  mouth, so her outer ring passes clear of it. */
const HALL_DOOR = { box: true, x: (ANTE.x0 + ANTE.x1) / 2, z: ANTE.z0 + 1.5, hx: (ANTE.x1 - ANTE.x0) / 2 + 1, hz: .5, low: HALL.y - 3, high: HALL.y + 6, name: 'hallDoor' };
/** Far enough in that the door shuts behind him, clear of it. */
const IN_HALL = HALL.r - 2;
const inHall = run => Math.hypot(run.hero.x - HALL.x, run.hero.z - HALL.z) < IN_HALL && Math.abs(run.hero.y - HALL.y) < 3;

/** Her body as drawn: a capsule along her length (2.5 m each way of her middle), 1.5 m round its line (on her inner ring
 *  its ends keep 2 m off the pockets: one standing still there is never touched). The engine knows
 *  her as a disc of her radius; one who stands under her flank (inside her drawn body) is put out beside her, without
 *  harm: no one stands inside her, and the eye's duel line from her middle through him never runs through her. */
const BODY = { half: 2.5, r: 1.5 };
function shoulder(run, e) {
  const { hero } = run;
  if (hero.air || Math.abs(hero.y - (e.y ?? HALL.y)) > 2) return;
  const u = Math.max(-BODY.half, Math.min(BODY.half, (hero.x - e.x) * e.fx + (hero.z - e.z) * e.fz));
  const cx = e.x + e.fx * u, cz = e.z + e.fz * u, d = Math.hypot(hero.x - cx, hero.z - cz), room = BODY.r + run.tuning.hero.radius;
  if (d >= room) return;
  const nx = d > 1e-6 ? (hero.x - cx) / d : -e.fz, nz = d > 1e-6 ? (hero.z - cz) / d : e.fx;
  // Gently: at most 15 cm a tick (a body she walks into is moved aside, never thrown).
  const push = Math.min(room - d, .15), before = position(hero);
  groundOf(run).slide(hero, nx * push, nz * push, run.tuning.hero.radius, run.gates, run.solids);
  // A wall can strip one component from this slide and turn an outward nudge
  // into a step back inside the disc the engine has just separated.
  if (distance(hero, e) < Math.min(distance(before, e), e.radius + run.tuning.hero.radius) - 1e-6) {
    Object.assign(hero, before);
  }
}

/** No foe stands where the door would shut. */
const doorClear = run => !run.enemies.some(e => e.hp > 0 && !e.guardian && Math.abs(e.x - HALL_DOOR.x) < HALL_DOOR.hx + e.radius + .3 && Math.abs(e.z - HALL_DOOR.z) < HALL_DOOR.hz + e.radius + .3);

/** She wakes (or, after a defeat, stands awake on her ring): from the start of her fight, or of a part kept (`keeps`). */
function wakeListener(run, events, part = 0) {
  const L = run.story.listener;
  // Her bells stand again whenever her fight starts (build.md 15).
  standAgain(run, 'listener');
  run.story.vault = newVault();
  const e = doors.addGuardian(run, 'listener', LISTENER_AT, events);
  const fx = HALL.x - e.x, fz = HALL.z - e.z, d = Math.hypot(fx, fz) || 1;
  Object.assign(e, { home: { x: HALL.x, z: HALL.z }, calm: run.tick + 120, ring: RINGS[0], fx: -fz / d, fz: fx / d });
  if (part) Object.assign(e, { part, hp: SPEC.parts[part].below * e.maxHp });
  Object.assign(L, { mode: 'fight', since: run.tick });
  return e;
}

function listenerStep(run, events) {
  const L = run.story.listener;
  if (!run.gates?.seal) return;
  if (L.won && L.mode === 'healed') {
    const press = run.buttons?.powerHeld && !L.held;
    L.held = !!run.buttons?.powerHeld;
    if (press && !run.lit.includes('cave') && !run.hero.air && Math.abs(run.hero.y - HALL.y) < 1 && distance(run.hero, BOWL) < 2.5) {
      events.push({ type: 'light', part: 'cave' });
    }
    return;
  }
  if (L.mode === 'sleep') {
    if (!inHall(run)) return;
    wakeListener(run, events);
    L.shut = doorClear(run);
    if (!reached(run.stepName, 'listener')) changeStep(run, 'listener', events);
    events.push({ type: 'listenerWake', ...position(LISTENER_AT) }, { type: 'save', why: 'listener' });
    return;
  }
  // Back after a defeat, or a foe of the antechamber in the doorway: the door shuts once he is in and it is clear.
  if (!L.shut && inHall(run) && doorClear(run)) L.shut = true;
  const e = fightOf(run);
  if (!e) return;
  if (e.state !== 'finale' && e.state !== 'awake') {
    vaultStep(run, e, events);
    shoulder(run, e);
    L.reached = Math.max(L.reached, e.part);
  }
  // A fall in vaultStep can itself end the fight. Save on that very tick.
  if (e.state === 'finale') {
    if (!L.won) {
      Object.assign(L, { won: true, mode: 'sun' });
      events.push({ type: 'save', why: 'guardian' });
    }
    return;
  }
  if (e.state === 'awake') {
    Object.assign(L, { won: true, mode: 'healed', shut: false });
    changeStep(run, 'free', events);
    events.push({ type: 'bowl', state: 'ready', part: 'cave', ...position(BOWL) }, { type: 'save', why: 'guardian' });
  }
}

// ---------------------------------------------------------------- the hammer

function hammerStep(run, events) {
  const s = run.story, { hero } = run;
  if (s.hammer === 'lying' && run.powers?.hammer) s.hammer = 'taken';
  if (s.hammer === 'lying' && !hero.air && Math.hypot(hero.x - HAMMER.x, hero.z - HAMMER.z) < HAMMER_SCENE.near && Math.abs(hero.y - CRATER.floor) < 1) {
    Object.assign(s, { hammer: 'scene', hammerTick: 0, skipHeld: 0 });
    events.push({ type: 'hammer', state: 'scene', ...position(HAMMER) }, { type: 'scene', name: 'hammer', on: true });
  }
  if (s.hammer !== 'scene') return;
  hero.still = hero.locked = run.tick + 2;
  s.skipHeld = run.buttons?.powerHeld ? s.skipHeld + 1 : 0;
  s.hammerTick++;
  // The mountain answers: one great echo, a ring over every wall of the crater (the picture), far cries (the sound).
  if (s.hammerTick === HAMMER_SCENE.echo) events.push({ type: 'echo', ...position(HAMMER), r: CRATER.r * 3 });
  if (s.hammerTick >= HAMMER_SCENE.ticks || s.skipHeld >= HAMMER_SCENE.skip) {
    s.hammer = 'taken';
    if (run.powers && !run.powers.hammer) {
      run.powers.hammer = true;
      events.push({ type: 'power', name: 'hammer', won: true });
    }
    events.push({ type: 'hammer', state: 'taken', skipped: s.hammerTick < HAMMER_SCENE.ticks, ...position(HAMMER) },
      { type: 'scene', name: 'hammer', on: false }, { type: 'say', line: 'hammerTaken', always: true }, { type: 'save', why: 'power' });
    if (!reached(run.stepName, 'hammer')) changeStep(run, 'hammer', events);
  }
}

// ---------------------------------------------------------------- foes

const firesBefore = run => Math.max(1, Math.min(3, (run.lit?.length ?? 1) - (run.lit?.includes('cave') ? 1 : 0)));

function groups(run, events) {
  const s = run.story, { hero } = run, n = firesBefore(run);
  const here = roomAt(hero.x, hero.z, hero.y);
  const awake = () => run.enemies.filter(e => !e.guardian && e.hp > 0 && e.state !== 'dead').length;
  for (const [name, g] of Object.entries(GROUPS)) {
    const st = s.groups[name];
    if (st.state === 'idle' && here === g.room) {
      const roster = g.roster[n - 1];
      if (!roster.length) { st.state = 'cleared'; continue; }
      // At most eight awake: the next group in the road's order waits for room.
      if (awake() + roster.length > AWAKE) continue;
      st.ids = roster.map((type, i) => {
        const [x, z, high] = g.spots[i % g.spots.length];
        const y = groundOf(run).floor(x, z, g.y + .5, run)?.y ?? g.y;
        const blind = type === 'ringer' ? 'roost' : type === 'digger' ? 'lurk' : 'spawn';
        const e = doors.addEnemy(run, type, { x, z, y }, blind, events);
        if (type === 'ringer') Object.assign(e, { roost: { x, z, y: high ?? y + 2.8 }, lift: (high ?? y + 2.8) - y });
        e.base = y;
        return e.id;
      });
      st.state = 'awake';
      st.seen = run.tick;
    } else if (st.state === 'awake') {
      if (here === g.room) st.seen = run.tick;
      const alive = run.enemies.filter(e => st.ids.includes(e.id) && e.hp > 0);
      if (!alive.length) st.state = 'cleared';
      // Out of its room a while, and no blow of it under way (a blow begun lands first), the group is forgotten.
      else if (here !== g.room && run.tick - (st.seen ?? run.tick) > AWAY && !alive.some(e => e.impact != null || e.state === 'tell' || e.state === 'strike')) {
        run.enemies = run.enemies.filter(e => !st.ids.includes(e.id));
        run.marks = run.marks.filter(m => !st.ids.includes(m.enemyId));
        Object.assign(st, { state: 'idle', ids: [] });
      }
    }
  }
}

/** What the hero's blows do to the blind: a counter grounds a ringer; the hammer on a digger's heap throws it out. */
function blows(run, events) {
  const { hero } = run;
  for (const ev of events) {
    if (ev.type === 'counter') {
      const foe = run.enemies.find(f => f.id === ev.id && f.type === 'ringer');
      if (foe) groundRinger(run, foe, events);
    }
    if (ev.type === 'swing' && ev.weapon === 'hammer') {
      for (const foe of run.enemies) {
        if (foe.type !== 'digger' || foe.state !== 'buried' && !(foe.move === 'rise' && foe.state === 'tell')) continue;
        const gap = distance(hero, foe), ahead = gap < 1e-6 ? 1 : ((foe.x - hero.x) * hero.fx + (foe.z - hero.z) * hero.fz) / gap;
        if (gap < 1.2 || gap <= 3 && ahead > .3) throwDigger(run, foe, events);
      }
    }
  }
}

// ---------------------------------------------------------------- chests

function chests(run, events) {
  const s = run.story, { hero } = run;
  for (const c of CHESTS) {
    if (s.found.includes(c.name) || s.chests[c.name] === 'opening' || hero.air || Math.abs(hero.y - c.y) > .6 || distance(hero, c) > CHEST_REACH) continue;
    if (c.name === 'cave.song' && !songOpen(run)) continue;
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
const songOpen = run => worldOf(run).broken.includes(3032);

function onChoose(run, id, events, chest) {
  const s = run.story;
  if (CHESTS.some(c => c.name === chest) && !s.found.includes(chest)) s.found.push(chest);
}

// ---------------------------------------------------------------- the tick

function enter(run, events) {
  const s = run.story;
  if (s && !s.entered) {
    s.entered = true;
    if (Math.hypot(run.hero.x - SPOTS.mouth.x, run.hero.z - SPOTS.mouth.z) < 40) events?.push({ type: 'say', line: 'caveEnter' });
  }
}

function update(run, events) {
  const s = run.story;
  if (run.status !== 'play' && run.status !== undefined) return;
  s.ears ??= { noise: [], pulse: 0 };
  gather(run, events);
  blows(run, events);
  groups(run, events);
  hammerStep(run, events);
  beamStep(run, events);
  chests(run, events);
  folkStep(run, events);
  listenerStep(run, events);
  // A bell listening at his face: the sound of the cave holds its breath (sound/score.js caveHeld).
  s.held = run.enemies.some(e => e.listening > 0 && Math.hypot(e.x - run.hero.x, e.z - run.hero.z) < 1.9);
}

/** Leaving the cave: the groups are forgotten (build.md 3); what was won stays. */
function leave(run) {
  const s = run.story;
  if (!s) return;
  for (const g of Object.values(s.groups)) if (g.state === 'awake') Object.assign(g, { state: 'idle', ids: [] });
  s.ears = { noise: [], pulse: 0 };
  // Her fight not finished is forgotten (build.md 3): she sleeps again, the door open.
  if (s.listener && !s.listener.won) {
    Object.assign(s.listener, { mode: 'sleep', shut: false, reached: 0 });
    s.vault = null;
  }
  run.enemies = run.enemies.filter(e => e.guard !== 'listener' || s.listener?.won);
  if (s.hammer === 'scene') s.hammer = run.powers?.hammer ? 'taken' : 'lying';
}

/** A start or a retry in the cave: the gates as won; the scene of the hammer never left half played. */
function setup(run, events = []) {
  const s = run.story;
  if (!s) return;
  if (s.seal.open) run.gates.seal = true;
  if (s.hammer === 'scene') s.hammer = run.powers?.hammer ? 'taken' : 'lying';
  // After a defeat in her fight: she stands awake on her ring, the bells whole again (build.md 15); the hero by the
  // door, which stands open until he is in. Her first part once won is not played again (SPEC.keeps).
  const L = s.listener ??= { mode: 'sleep', shut: false, reached: 0, won: false };
  run.enemies = run.enemies.filter(e => e.guard !== 'listener');
  if (L.won) {
    Object.assign(L, { mode: 'healed', shut: false });
    s.vault = { ...newVault(), down: true };
    run.stepName = 'free';
  }
  if (L.mode === 'fight' && !L.won) {
    L.shut = false;
    wakeListener(run, events, L.reached >= SPEC.keeps ? SPEC.keeps : 0);
  }
}

export { BOWL };
function contact(run, shape, events) {
  strikeNib(run, shape, events);
  strikeColumn(run, shape, events);
}

export const script = { level: null, steps, story, setup, enter, update, solids, contact, onChoose, leave, secretChests: CHESTS.map(c => c.name) };
