// The shore's own story, tick by tick: the tide and its bells, the floater, the Dawn at the bottom of its hole and the
// black mist that is its first trial. The foes, the guardian, the chests and the folk join in their own commits.
import { CABIN, DOOR, PLUG, breakIn } from './secrets.js';
import { folkStep, freeHands, touchNib } from './folk.js';
import { doors } from '../make.js';
import { HALL, HOLE, SHELL, TOWER, TRENCH, land } from './land.js';
import { distance, position, release, touches as reaches } from '../../../enemies.js';
import { heal, offer } from '../../../script.js';
import { MARKS, MIREL_HULL } from './toys.js';
import { chains, wave } from './foes.js';
import { lightMouth } from './mouth.js';
import { fightStep, forgetTide, retryTide } from './fight.js';
import { SECOND, TIMES, newTide, ring, stage, step, surface } from './tide.js';

/** The Dawn's scene: how near, how long (at most 6 s), how long the power key is held to skip it. */
export const DAWN_SCENE = { near: 1.8, ticks: 5 * SECOND, rise: 60, skip: 30 };
/** The Dawn on its stone at the bottom of the hole. */
export const DAWN = { x: HOLE.x, z: HOLE.z, y: HOLE.y };
/** Taking it, the sea holds its breath: this long of the ebb is left, at most. */
export const BREATH = 60 * SECOND;
/** The wall the Dawn burns away. As for the reef, the count depends on fires lit before this shore. */
export const MIST = { x: HOLE.x + 6.45, z: HOLE.z + 2.7, hx: 1.6, hz: 1.6, low: HOLE.rim - 3, high: HOLE.rim + 4, shades: [3, 3, 4] };

/** The three chests (plan.md section 7): the mast's nest, the sunken hall behind its mist, Mirel's cabin on her hull. */
export const CHESTS = [
  { name: 'shore.nest', x: MARKS.c1.x - .6, z: MARKS.c1.z - 2.3, y: MARKS.c1.y },
  { name: 'shore.hall', x: HALL.x0 + 3, z: (HALL.z0 + HALL.z1) / 2, y: HALL.floor },
  { name: 'shore.cabin', x: MIREL_HULL.x1 - 2, z: (MIREL_HULL.z0 + MIREL_HULL.z1) / 2, y: MIREL_HULL.top }
];
const CHEST_REACH = 1.6;
/** The hall's own black mist across its room, before its chest: only the Dawn's light burns it. */
export const HALL_MIST = { x: HALL.x0 + 7, z: (HALL.z0 + HALL.z1) / 2, hx: .8, hz: (HALL.z1 - HALL.z0) / 2 - HALL.thick, low: HALL.floor - 1, high: HALL.wall + 2 };
export { NIB } from './folk.js';

export const newStory = () => ({ tide: newTide(), floater: { share: 0, floated: false, pose: null, prev: null },
  dawn: 'lying', dawnTick: 0, skipHeld: 0, mist: 'none', shades: [], hallMist: 'standing', shell: false, nib: { waved: false },
  found: [], chests: {}, visited: [],
  groups: Object.fromEntries(Object.keys(GROUPS).map(name => [name, { state: 'idle', ids: [] }])) });

/**
 * The groups by the count of fires lit before the shore (1 to 3: the shore second, third or fourth): where they wake,
 * their places, who. The bar's group stands on the sand bars by the Kettle; the reef's rises out of the reef's sand
 * only when the sea has gone (its stage `out`). At most eight foes awake at once.
 */
export const GROUPS = {
  bar: { box: { x0: -20, x1: 60, z0: -398, z1: -376 }, when: () => true,
    spots: [[16, -386], [24, -392], [30, -396], [8, -384], [20, -389], [36, -398], [0, -382]],
    roster: [['crab', 'crab'], ['crab', 'crab', 'drowned'], ['crab', 'crab', 'drowned', 'soldier']] },
  // East of the Dawn's hole, between it and the ledge's stair: the reef's group never stands by the hole's light.
  reef: { box: { x0: -18, x1: 30, z0: -458, z1: -420 }, when: t => stage(t) === 'out',
    spots: [[-2, -428], [8, -432], [-4, -446], [14, -438], [18, -448], [4, -452]],
    roster: [['drowned', 'drowned', 'crab'], ['drowned', 'drowned', 'crab', 'crab'], ['drowned', 'drowned', 'crab', 'crab', 'soldier']] }
};
const AWAKE = 8, SANK = 5 * SECOND;
/** Fires lit before this shore: 1 to 3. */
const firesBefore = run => Math.max(1, Math.min(3, (run.lit?.length ?? 1) - (run.lit?.includes('shore') ? 1 : 0)));

const inside = (hero, b) => hero.x >= b.x0 && hero.x <= b.x1 && hero.z >= b.z0 && hero.z <= b.z1;
const awake = run => run.enemies.filter(e => !e.guardian && e.hp > 0).length;

function sink(run, st, events) {
  const alive = run.enemies.filter(e => st.ids.includes(e.id) && e.hp > 0);
  if (!alive.length) { st.state = 'cleared'; return; }
  st.sunk = alive.map(e => ({ type: e.type, hp: e.hp }));
  for (const e of alive) {
    release(run, e);
    events.push({ type: 'withdraw', id: e.id });
  }
  run.enemies = run.enemies.filter(e => !st.ids.includes(e.id));
  Object.assign(st, { state: 'sunk', ids: [] });
}

function groups(run, events) {
  const s = run.story, { hero } = run, n = firesBefore(run);
  for (const [name, g] of Object.entries(GROUPS)) {
    const st = s.groups[name] ??= { state: 'idle', ids: [] };
    const rise = list => {
      // They rise out of the sand away from him: no foe comes up within 6 m of where he stands.
      const far = g.spots.filter(([x, z]) => Math.hypot(x - hero.x, z - hero.z) >= 6);
      const spots = far.length ? far : [...g.spots].sort((a, b) => Math.hypot(b[0] - hero.x, b[1] - hero.z) - Math.hypot(a[0] - hero.x, a[1] - hero.z));
      return list.map(({ type, hp }, i) => {
        const [x, z] = spots[i % spots.length];
        const e = doors.addEnemy(run, type, { x, z }, 'spawn', events);
        if (hp !== undefined) e.hp = Math.min(e.hp, hp);
        return e.id;
      });
    };
    // The bar's group lets the first crossing be learnt alone: it wakes once the Dawn is taken, or from the second fire.
    const ready = name !== 'bar' || n >= 2 || s.dawn === 'taken' || run.powers?.dawn;
    const here = inside(hero, g.box);
    if (st.state === 'idle' && ready && here && g.when(s.tide)) {
      const roster = g.roster[n - 1];
      if (awake(run) + roster.length > AWAKE) continue;
      st.ids = rise(roster.map(type => ({ type })));
      Object.assign(st, { state: 'awake', seen: run.tick });
    } else if (st.state === 'awake') {
      if (here) st.seen = run.tick;
      // Out of their reach a while (gone up the tower, into the sea and back on a refuge far off), they go down into the
      // sand as they are: no one healed, none new. They rise again, so hurt, when he comes back.
      if (!here && run.tick - st.seen > SANK) sink(run, st, events);
      else if (!run.enemies.some(e => st.ids.includes(e.id) && e.hp > 0)) st.state = 'cleared';
    } else if (st.state === 'sunk' && here && g.when(s.tide) && awake(run) + st.sunk.length <= AWAKE) {
      st.ids = rise(st.sunk);
      Object.assign(st, { state: 'awake', seen: run.tick, sunk: null });
    }
  }
}

/** The floater: lifted by the flood, carried into the gut by its fall, laid there for good. */
function floaterStep(run, events, pose) {
  const s = run.story, t = s.tide, f = s.floater;
  // The flood lifts it off its bar as it comes, and it drifts across the gut while the water stands high.
  if (!f.floated && (t.phase === 'high' && t.t >= TIMES.drift || f.share > 0)) {
    if (f.share === 0 && !s.hinted) { s.hinted = true; events.push({ type: 'say', line: 'floaterHint', always: true }); }
    f.share = Math.min(1, f.share + 1 / TIMES.float);
    if (f.share >= 1) {
      f.floated = true;
      events.push({ type: 'floated' }, { type: 'save', why: 'floater' });
    }
  }
  f.prev = f.pose ?? pose(s);
  f.pose = pose(s);
}

/** The Dawn: the scene at its stone, the sea holding its breath, then the mist and its shades on the way up. */
function dawnStep(run, events) {
  const s = run.story, { hero } = run;
  if (s.dawn === 'lying' && run.powers?.dawn) s.dawn = 'taken';
  if (s.dawn === 'lying' && !hero.air && Math.hypot(hero.x - DAWN.x, hero.z - DAWN.z) < DAWN_SCENE.near && Math.abs(hero.y - DAWN.y) < 1) {
    run.film = 'dawn';
    Object.assign(s, { dawn: 'scene', dawnTick: 0, skipHeld: 0 });
    events.push({ type: 'dawnLight', state: 'scene', x: DAWN.x, z: DAWN.z }, { type: 'scene', name: 'dawn', on: true });
    // The sea holds its breath: whatever was left of the ebb, now a minute at most.
    const t = s.tide;
    if (t.phase === 'low' && t.t > TIMES.wave - BREATH) {
      t.t = TIMES.wave - BREATH;
      events.push({ type: 'tide', bell: null, stage: stage(t) });
    }
  }
  if (s.dawn !== 'scene') return;
  hero.still = hero.locked = run.tick + 2;
  s.skipHeld = run.buttons?.powerHeld ? s.skipHeld + 1 : 0;
  s.dawnTick++;
  if (s.dawnTick === DAWN_SCENE.rise) events.push({ type: 'dawnLight', state: 'rise', x: DAWN.x, z: DAWN.z });
  if (s.dawnTick >= DAWN_SCENE.ticks || s.skipHeld >= DAWN_SCENE.skip) {
    run.film = null;
    s.dawn = 'taken';
    if (run.powers && !run.powers.dawn) {
      run.powers.dawn = true;
      events.push({ type: 'power', name: 'dawn', won: true });
      // Full at once, so the first trial below is the Dawn's own.
      doors.fillDawn(run, events);
    }
    // On the centreline of the spiral, just down the ramp from the solid mist.
    if (s.mist === 'none') {
      s.mist = 'standing';
      const count = MIST.shades[firesBefore(run) - 1];
      // A sprint off the reef and a skipped scene can beat the five seconds.
      for (const [name, g] of Object.entries(GROUPS)) {
        if (awake(run) + count <= AWAKE) break;
        const st = s.groups[name];
        if (st?.state === 'awake' && !inside(hero, g.box)) sink(run, st, events);
      }
      const r = (HOLE.inner + HOLE.r) / 2;
      s.shades = Array.from({ length: count }, (_, k) => {
        const a = .81 + k * .19, x = HOLE.x + r * Math.cos(a), z = HOLE.z + r * Math.sin(a);
        return doors.addEnemy(run, 'husk', { x, z, y: land(x, z) }, 'spawn', events).id;
      });
    }
    events.push({ type: 'dawnLight', state: 'taken', skipped: s.dawnTick < DAWN_SCENE.ticks, x: DAWN.x, z: DAWN.z },
      { type: 'scene', name: 'dawn', on: false }, { type: 'say', line: 'dawnTaken', always: true }, { type: 'save', why: 'power' });
  }
}

/** The Dawn's light burns the mist away for good (and the shades in it, as it burns every shade: blows.js). */
function mistStep(run, events) {
  const s = run.story, { hero } = run;
  for (const ev of events) {
    if (ev.type !== 'swing' || ev.weapon !== 'dawn') continue;
    if (s.mist === 'standing' && Math.hypot(hero.x - MIST.x, hero.z - MIST.z) <= 12) {
      s.mist = 'gone';
      events.push({ type: 'mist', state: 'gone', x: MIST.x, z: MIST.z }, { type: 'save', why: 'mist' });
    }
    if (s.hallMist === 'standing' && hero.y < HALL.wall && Math.hypot(hero.x - HALL_MIST.x, hero.z - HALL_MIST.z) <= 12) {
      s.hallMist = 'gone';
      events.push({ type: 'mist', state: 'gone', x: HALL_MIST.x, z: HALL_MIST.z }, { type: 'save', why: 'mist' });
    }
  }
}

/** The chests: one opens to a hero who stands by it on its own floor; an empty one heals. */
function chests(run, events) {
  const s = run.story, { hero } = run;
  for (const c of CHESTS) {
    if (c.name === 'shore.hall' && s.hallMist !== 'gone') continue;
    if (s.found.includes(c.name) || s.chests[c.name] === 'opening' || hero.air || Math.abs(hero.y - c.y) > .6 || distance(hero, c) > CHEST_REACH) continue;
    s.chests[c.name] = 'opening';
    events.push({ type: 'chest', which: c.name, ...position(c) });
    const pool = run.gifts.filter(id => !run.cards.includes(id));
    if (pool.length) offer(run, events, c.name, run.gifts);
    else {
      heal(run, hero.maxHearts, events);
      s.found.push(c.name);
      events.push({ type: 'save', why: 'chest' });
    }
  }
}

export function onChoose(run, id, events, chest) {
  const s = run.story;
  if (CHESTS.some(c => c.name === chest) && !s.found.includes(chest)) s.found.push(chest);
}

/** The mist stands as a wall on the ramp until the Dawn burns it. */
export function mistSolids(run) {
  const s = run.story, out = s?.cabinOpen ? [...CABIN] : [...CABIN, DOOR];
  // The cracked slab under his feet asks for the hammer like the cave's columns.
  const h = run.hero;
  if (!s?.roofOpen && h?.on === PLUG.id) out.push({ name: 'skylight', hammer: true, x: h.x, z: h.z, r: .1, low: -.05, high: .1 });
  if (s?.mist === 'standing') out.push({ box: true, x: MIST.x, z: MIST.z, hx: MIST.hx, hz: MIST.hz, low: MIST.low, high: MIST.high, name: 'dawn-mist' });
  if (s?.hallMist === 'standing') out.push({ box: true, x: HALL_MIST.x, z: HALL_MIST.z, hx: HALL_MIST.hx, hz: HALL_MIST.hz, low: HALL_MIST.low, high: HALL_MIST.high, name: 'hall-mist' });
  return out;
}

/** One tick of the shore. `pose`: the floater's pose from the notes (index.js). */
/** The tide's words: the white line the first two times; after the first wall, if the floater still lies, its hint. */
function tideWords(run, from, events) {
  const s = run.story;
  for (let k = from; k < events.length; k++) {
    const ev = events[k];
    if (ev.type !== 'tide') continue;
    if (ev.stage === 'warn' && (s.warned ?? 0) < 2) {
      // The fighting floor stays dry. Keep both warnings for the exposed shore.
      const h = run.hero;
      if (s.fight?.state === 'on' && h.x >= TRENCH.x0 && h.x <= TRENCH.x1 &&
          h.z >= TRENCH.z0 && h.z <= TRENCH.z1) continue;
      s.warned = (s.warned ?? 0) + 1;
      events.push({ type: 'say', line: 'waveLine', always: true });
    }
  }
}

/** The refuges he has stood on himself, on foot: only those take him back from the water (index.js backAt). */
function visit(run, refuges) {
  const s = run.story, { hero } = run;
  if (hero.air || hero.state === 'fallen') return;
  // Where he last stood on dry ground while the sea lies out (index.js backAt: a step off a lip costs no walk back).
  if (s.tide.phase === 'low' && hero.y > surface(s.tide, hero.x, hero.z) + .05) s.lastDry = { x: hero.x, z: hero.z, y: hero.y };
  s.visited ??= [];
  refuges.forEach((r, k) => {
    if (!s.visited.includes(k) && Math.hypot(hero.x - r.x, hero.z - r.z) < 3 && Math.abs(hero.y - r.y) < .6) s.visited.push(k);
  });
}

export function update(run, events, pose, refuges = []) {
  const s = run.story, from = events.length;
  visit(run, refuges);
  step(s.tide, events);
  tideWords(run, from, events);
  // The sea out and the floater still on its bar: at the gut's lip, or by the stranded ship, the second thought he
  // lacked (the first blind player): Flick says it wants to swim.
  const h = run.hero, f = s.floater;
  if (!s.hinted && !f.floated && s.tide.phase === 'low' && !h.air && f.pose &&
      (h.z < -395.5 && h.z > -400.5 && Math.abs(h.x) < 150 && h.y > -3.5 || Math.hypot(h.x - f.pose.x, h.z - f.pose.z) < 16)) {
    s.hinted = true;
    events.push({ type: 'say', line: 'floaterHint', always: true });
  }
  // While the sea lies out it is heard everywhere on the shore: a deep far sound, every 6 s at first, every 2 s near
  // the wall (the first blind player never learnt to hurry: he was away when the warning came).
  if (s.tide.phase === 'low' && s.tide.t >= TIMES.fall && s.tide.t < TIMES.wave) {
    const every = (s.tide.t < TIMES.warn * .5 ? 6 : s.tide.t < TIMES.warn ? 4 : 2) * SECOND;
    if ((s.tide.t - TIMES.fall) % every === 0) events.push({ type: 'surge', level: every === 6 * SECOND ? 0 : every === 4 * SECOND ? 1 : 2 });
  }
  // The first time he comes down onto the shore with the tower before him, Flick draws the eye to its bells.
  if (!s.bellsSaid && !run.hero.air && Math.hypot(run.hero.x - TOWER.x, run.hero.z - TOWER.z) < 24 && run.hero.y < TOWER.deck - 1) {
    s.bellsSaid = true;
    events.push({ type: 'say', line: 'bellsHint', always: true });
  }
  s.tide.seen = run.tick;
  floaterStep(run, events, pose);
  if (run.status !== 'play' && run.status !== undefined) {
    if (run.status === 'down') freeHands(run);
    return;
  }
  dawnStep(run, events);
  fightStep(run, events);
  mistStep(run, events);
  groups(run, events);
  chests(run, events);
  folkStep(run, events);
  chains(run, events);
  wave(run, s.tide, events);
}

/** The bells, struck from the tower's deck. */
export function contact(run, shape, events, bells, deck) {
  const s = run.story, dawn = run.hero.move?.name === 'dawn';
  if (dawn) lightMouth(run, events);
  else breakIn(run, shape, events);
  if (touchNib(run, shape, events, dawn)) return;
  // The shell on the reef remembers a voice: struck, it says its line once (a hint before the turn, story.md).
  if (!dawn && !s.shell && reaches(shape, { ...SHELL, low: SHELL.y ?? -6, high: (SHELL.y ?? -6) + 2 }, SHELL.r)) {
    s.shell = true;
    events.push({ type: 'shell', ...position(SHELL) }, { type: 'say', line: 'shellVoice', always: true }, { type: 'save', why: 'shell' });
  }
  if (Math.abs(run.hero.y - deck) > .6) return;
  // One blow rings a bell once: the blade touches it on several ticks of its swing (found by hand: seven rings).
  const hit = run.story.bellHit ??= {};
  for (const [bell, at] of Object.entries(bells)) if (reaches(shape, at, at.r)) {
    if (run.tick - (hit[bell] ?? -99) > 12) {
      const from = events.length;
      ring(run.story.tide, bell, events, { across: !!run.story.floater?.floated });
      const rang = run.story.rang ??= {}, answer = events.slice(from).find(e => e.type === 'bell')?.answer;
      if (answer !== 'none') rang[bell] = true;
      // A dull knock before the other bell was ever rung: Flick points at the other one, once (the third blind player
      // struck the small bell twice, took it for the great one, and walked off for seven minutes).
      else if (!rang[bell === 'high' ? 'low' : 'high'] && !run.story.otherTold) {
        run.story.otherTold = true;
        events.push({ type: 'say', line: 'bellOther', always: true });
      }
      // The hand stops a moment on the bronze.
      run.freeze = Math.max(run.freeze ?? 0, 4);
    }
    hit[bell] = run.tick;
  }
}

/** A start or a retry: no scene left half played. */
export function setup(run, events = []) {
  const s = run.story;
  if (!s) return;
  if (run.film === 'dawn') run.film = null;
  freeHands(run);
  retryTide(run, events);
  if (s.dawn === 'scene') s.dawn = run.powers?.dawn ? 'taken' : 'lying';
}

/** Coming back: the tide went on while he was away (it never waits for him); no scene left half played. */
export function enter(run) {
  const t = run.story.tide;
  if (t && t.seen !== null && run.tick > t.seen) step(t, [], Math.min(run.tick - t.seen, 200 * SECOND));
  setup(run);
}

/** Leaving: the shades of the mist are forgotten with the place's foes (build.md 3); the mist stays. */
export function leave(run) {
  if (run.film === 'dawn') run.film = null;
  const s = run.story;
  if (!s) return;
  if (s.dawn === 'scene') s.dawn = run.powers?.dawn ? 'taken' : 'lying';
  freeHands(run);
  s.shades = [];
  for (const g of Object.values(s.groups ?? {})) if (g.state === 'awake' || g.state === 'sunk') Object.assign(g, { state: 'idle', ids: [], sunk: null });
  // Mother Tide's fight unwon is forgotten whole when he leaves the shore (rule 3).
  forgetTide(run);
}
