// The meadow's own story on the isle: the old meadow's way (grass, the mirrors' puzzle, the court and its waves), its
// bushes and secret chests, on the part's land. Steps of the part: grass, puzzle, court, watcher, free; the spear rises in the court and the Watcher wakes.
import { CHESTS, deal, seeded } from '../../../cards.js';
import { addEnemy, body, clearRay, distance, position, separateHero, touches } from '../../../enemies.js';
import { doors } from '../make.js';
import { breakThing, dirIndex, fell, indexOf, standAgain, whole } from '../../../toys.js';
import { CLUBS } from './watcher.js';
import { beginMemory } from '../terrace/index.js';
import { changeStep, gate as setGate, dropHeart, heal, offer } from '../../../script.js';
import { ASIDE, BOWL, BREACH, FLOOR, HEAP, LEDGE, PLACES, SECRET_CHESTS, SPOTS, SWEEP, land } from './land.js';
import { STACKS, rampAt } from './crag.js';
import { stairWatch } from './stair.js';
import { SHORE } from './shore.js';
import { folkLeave, folkSetup, folkStep, folkStory, strikeGoat, strikeNib } from './folk.js';
import { initialMirrors, trace } from './puzzle.js';

const steps = ['grass', 'puzzle', 'court', 'watcher', 'free'];
const reached = (name, target) => steps.indexOf(name) >= steps.indexOf(target);
const rosters = [['blot', 'blot', 'blot', 'slasher'], ['blot', 'slasher', 'tusk']];
const clock = keys => Object.fromEntries(keys.map(key => [key, 0]));
const BUSH_SALT = 0x2d781ac3;

const solidCache = new WeakMap();
function solids(run) {
  const story = run.story;
  if (!story.chests) return [];
  const statue = !reached(run.stepName, 'watcher');
  const big = ['rising', 'standing'].includes(story.spear);
  // Awake and gone from the rules (a reload, a part change), he still sits by the wall: the picture's seat is solid.
  const seated = run.stepName === 'free' && !run.enemies.some(e => e.guard === 'watcher');
  const { cut } = story;
  const old = solidCache.get(run);
  if (old && old.statue === statue && old.seated === seated && old.big === big && old.cut === cut && old.count === cut.length) return old.solids;
  const list = [];
  if (statue) list.push({ ...PLACES.statue, r: 1, name: 'statue' });
  if (seated) list.push({ x: ASIDE.x, z: ASIDE.z, r: 1.3, name: 'watcher' });
  if (big) list.push({ ...PLACES.bigChest, r: .45, name: 'spear' });
  list.push(...PLACES.bushes.filter(bush => !cut.includes(bush.id)));
  solidCache.set(run, { statue, seated, big, cut, count: cut.length, solids: list });
  return list;
}

// Where the waves come in: clear of the court's columns and of the breach in its west wall.
export const SPAWNS = [{ x: -4.5, z: -31 }, { x: 4.5, z: -31 }, { x: -9.5, z: -20.5 }, { x: 9.5, z: -20.5 }, { x: 0, z: -30.5 }];

function spawnWave(run, index, events) {
  run.story.wave = index;
  run.story.stageAt = null;
  events.push({ type: 'wave', index });
  const farEnough = SPAWNS.filter(p => distance(p, run.hero) >= 4);
  rosters[index - 1].forEach((type, i) => addEnemy(run, type, { ...farEnough[i % farEnough.length], y: 1.6 }, 'spawn', events));
}

/** The part's notes when it is first met: the puzzle gentle, the chests shut, the gates of the ruin shut. */
function story(run) {
  const mirrors = initialMirrors(run.seed, true);
  return {
    mirrors, mirrorTick: clock(['A', 'B']), beam: trace(mirrors, {}), solved: false,
    chests: { small: 'shut', big: 'hidden' }, found: [],
    chestTick: clock(['small', 'big']), wave: 0, stageAt: null, mirrorSwing: 0, gentle: true, cut: [],
    // The spear in the court: hidden, rising out of the cracked ground after the second wave, standing, taken.
    spear: 'hidden', spearTick: 0, watcher: null,
    // The bowl on the crag: cold, Flick's last words before it, lit. The first jump from the crag, told once.
    bowl: 'cold', bowlTick: 0, held: false, jumpTold: false, flown: false,
    ...folkStory()
  };
}

function setup(run, events) {
  const step = run.stepName;
  run.gates.front ??= run.story.solved ? 'open' : 'shut';
  run.gates.court ??= 'shut';
  run.gates.far ??= 'shut';
  run.gates.breach ??= 'shut';
  // The heap stands only in a live fight after the wall fell: a retry stands the wall again, a save after it is past.
  run.gates.heap = 'open';
  for (const key of Object.keys(run.gates)) run.gateTick[key] ??= 0;
  run.story.cut = [];
  run.story.stageAt = null;
  run.story.wave = 0;
  run.story.beam = trace(run.story.mirrors, run.gates);
  // Loaded in the middle of Flick's words or the film of the first fire: once the fire took (the column, saved there)
  // the rest is passed over, as a skip would; before it took, the bowl is cold again and the power button begins it anew.
  if (run.story.bowl === 'film' || run.story.bowl === 'words') {
    const lit = !!run.lit?.includes('meadow');
    run.story.bowl = lit ? 'lit' : 'cold';
    run.story.film = lit ? FILM.long : null;
    run.story.bowlTick = 0;
    run.film = null;
  }
  folkSetup(run);
  // A chest left on its gift screen by a reload is shut again: it offers its gifts anew.
  for (const [which, state] of Object.entries(run.story.chests ?? {})) if (state === 'opening') run.story.chests[which] = 'shut';
  if (step === 'grass') {
    for (const blob of PLACES.blobs) addEnemy(run, 'blot', blob, 'sleep', events, { leashed: true });
  } else if (step === 'court') {
    if (run.story.spear !== 'taken') run.story.spear = 'hidden';
    gate(run, 'court', 'shut', events);
    spawnWave(run, 1, events);
  } else if (step === 'watcher') {
    // A retry or a reload: his fight begins again at its beginning, its columns and the west wall stand again, he is
    // awake at once. A hero kept in the wall's breach or beyond it stands in the court again, on the fight's side.
    const { hero } = run;
    if (hero.x < BREACH.x1 + run.tuning.hero.radius && hero.z > BREACH.z0 - 4 && hero.z < BREACH.z1 + 4 && Math.abs(hero.y - FLOOR) < 2) {
      const x = BREACH.x1 + 2.5, z = (BREACH.z0 + BREACH.z1) / 2;
      Object.assign(hero, { x, z, px: x, pz: z, y: FLOOR, py: FLOOR, vx: 0, vz: 0, vy: 0, air: 0, fx: 1, fz: 0 });
      hero.safe = { x, z, y: FLOOR, support: 0 };
    }
    wakeWatcher(run, events);
  }
}

/** The Watcher's fight begins: its things stand again (build.md 15), he rises from his kneeling. */
function wakeWatcher(run, events) {
  standAgain(run, 'watcher');
  run.gates.breach = 'shut';
  run.gates.heap = 'open';
  // On the court's floor, wherever the hero stands (a retry from the crag's top would raise him otherwise).
  const e = doors.addGuardian(run, 'watcher', { x: PLACES.statue.x, z: PLACES.statue.z, y: FLOOR }, events);
  e.fx = 0; e.fz = 1;
  // He rises first: no blow while the drawn spear still holds the hero, and a second more to see him come.
  e.calm = run.tick + 45 + 60;
  run.story.watcher = e.id;
  events.push({ type: 'wake' });
}

/** The court's columns that still stand. */
const columns = run => (indexOf(script.level)?.things ?? []).filter(t => t.fight === 'watcher' && whole(run, t));

/**
 * His club touched these columns: it knocks the column's foot away, so its top comes down towards him. Lure him to
 * swing at you round a column, and it falls on him: one heavy blow, and he goes to his knee (world.md).
 */
function clubColumns(run, e, events, reach = 7.8) {
  let felled = 0;
  for (const c of columns(run)) {
    const dx = c.x - e.x, dz = c.z - e.z, along = dx * e.fx + dz * e.fz, across = Math.abs(dx * e.fz - dz * e.fx);
    if (along < -1 || along > reach || across > 1.6) continue;
    fell(run, c, dirIndex(-dx, -dz), { by: e.id, x: e.x, z: e.z, foe: e }, events);
    felled++;
  }
  return felled;
}

// His first deed as a friend: he rises from his knee, walks to the breach and sweeps the heap into the sea with one
// arm; it shows the hero the way up. Then he steps out of the breach and sits by the wall. The picture poses him by `deed` (view/castfoes.js).
// At most some 8 s from his waking to the sweep: a short kneel, long steps (a giant's), the sweep.
/** Where the first flight goes: the Hearth's square (levels/isle/hearth/land.js HEARTH). */
const HEARTH_AT = { x: 0, z: -180 };
/** Where he stands again after memory 1: 2.9 m east of the bowl's middle, within Flick's reach for "Jump.". */
const MEMORY_BACK = { x: BOWL.x + Math.sin(110 * Math.PI / 180) * 2.9, z: BOWL.z + Math.cos(110 * Math.PI / 180) * 2.9 };
/** Ticks into a fall from the top after which the first leap's cloak opens by itself (.6 s). */
const AUTO_CLOAK = 36;
const DEED = { kneel: 45, speed: 4.5 / 60, sweep: 54, hit: 30, see: 25 };
// The eye's way at the sweep: the heap as his arm meets it, then through the breach to the stair's foot, then up to
// the bowl's smoke. One movement, with Flick's line (heapUp).
export const WAY_LOOK = [
  { x: (HEAP.x0 + HEAP.x1) / 2, y: FLOOR + 1.2, z: (HEAP.z0 + HEAP.z1) / 2 },
  { x: LEDGE.x0 - 1.5, y: FLOOR + 2.5, z: (LEDGE.z0 + LEDGE.z1) / 2 },
  { x: BOWL.x, y: BOWL.y + 4, z: BOWL.z }
];
function sweepHeap(run, events) {
  const e = run.enemies.find(foe => foe.id === run.story.watcher && foe.state === 'awake');
  if (!e) {
    run.gates.heap = 'open';
    return;
  }
  e.deedTick = (e.deedTick ?? 0) + 1;
  e.px = e.x; e.pz = e.z;
  if (!e.deed) {
    if (run.gates.heap !== 'shut') e.deed = 'done';
    // He keeps his knee until the hero is near enough to see the deed: it never happens behind his back, far away.
    else if (e.deedTick >= DEED.kneel && distance(run.hero, SWEEP) <= DEED.see) {
      e.deed = 'walk';
      e.deedTick = 0;
      // The eye goes after him, gently, to where he goes: the breach; then the way look takes it on at the sweep.
      const walk = Math.hypot(SWEEP.x - e.x, SWEEP.z - e.z) / DEED.speed / 60;
      events.push({ type: 'deedLook', x: SWEEP.x, y: FLOOR + 2.2, z: SWEEP.z, long: walk + .4 });
    }
    return;
  }
  if (e.deed === 'walk' || e.deed === 'aside') {
    const to = e.deed === 'walk' ? SWEEP : ASIDE;
    const dx = to.x - e.x, dz = to.z - e.z, d = Math.hypot(dx, dz);
    if (d > .05) { e.fx = dx / d; e.fz = dz / d; }
    if (d > DEED.speed) {
      e.x += e.fx * DEED.speed; e.z += e.fz * DEED.speed;
    } else if (e.deed === 'walk') {
      Object.assign(e, { x: SWEEP.x, z: SWEEP.z, fx: -1, fz: 0, deed: 'sweep', deedTick: 0 });
      events.push({ type: 'wayLook', path: WAY_LOOK });
    } else {
      // He sits facing the breach he opened: the way the hero goes.
      Object.assign(e, { x: ASIDE.x, z: ASIDE.z, fx: ASIDE.fx, fz: ASIDE.fz, deed: 'done', deedTick: 0 });
    }
    // A hero in his way is shouldered aside at once, as the bodies are each tick (never into a wall of land).
    separateHero(run);
  } else if (e.deed === 'sweep' && e.deedTick === DEED.hit) {
    run.gates.heap = 'open';
    events.push({ type: 'heapSwept', x: (HEAP.x0 + HEAP.x1) / 2, z: (HEAP.z0 + HEAP.z1) / 2 }, { type: 'say', line: 'heapUp', always: true, interrupt: true });
  } else if (e.deed === 'sweep' && e.deedTick >= DEED.sweep) {
    e.deed = 'aside';
    e.deedTick = 0;
  }
}

/** The changes of his field between the parts of his fight. */
function enterPart(run, e, enter, events) {
  if (enter === 'column') {
    // He tears the nearest column out of the floor: from now on it is his club.
    const near = columns(run).sort((a, b) => distance(a, e) - distance(b, e))[0];
    if (near) breakThing(run, near, 'torn', events, e.id);
    e.club = true;
    events.push({ type: 'torn', id: near?.id ?? null, x: e.x, z: e.z });
  } else if (enter === 'wall') {
    // He throws the court's west wall down: behind it the cliff, the sea and the dawn. The way to the crag is open.
    // Its blocks fall on the ledge before it: the sea and the dawn are open, the way up is shut (HEAP).
    gate(run, 'breach', 'open', events);
    run.gates.heap = 'shut';
    run.gateTick.heap = 0;
    events.push({ type: 'wallFalls', x: -13, z: -23 });
  }
}

function gate(run, name, value, events) {
  if (run.gates[name] === value) return;
  setGate(run, name, value, events);
  run.story.beam = trace(run.story.mirrors, run.gates);
}

function openChest(run, which, point, events) {
  // Open for good only once a gift is chosen (onChoose): a save on the gift screen keeps it shut.
  run.story.chests[which] = 'opening';
  run.story.chestTick[which] = 0;
  events.push({ type: 'chest', which, ...position(point) });
  offer(run, events, which, giftsFor(run, which));
}

function giftsFor(run, chest) {
  const closed = SECRET_CHESTS.some(c => c.name !== chest && !run.story.found.includes(c.name));
  const pool = closed ? run.gifts : run.gifts.filter(id => id !== 'seeker');
  return pool.some(id => !run.cards.includes(id)) ? pool : run.gifts;
}

/** A secret chest opens to a hero who stands by it on its own floor: not from below, not in a jump, not in a fall. */
function reachesSecret(run, chest) {
  const { hero } = run;
  return !run.story.found.includes(chest.name) && !hero.air && (hero.state === 'move' || hero.state === 'strike')
    && Math.abs(hero.y - chest.y) < .5 && distance(hero, chest.room) < chest.room.r && distance(hero, chest) <= run.tuning.stage.chestReach;
}

function onChoose(run, id, events, chest) {
  // Stone Heart's hearts are the arsenal's own on the isle (arsenal.chosen): nothing more here.
  if (chest === 'small') {
    run.story.chests.small = 'open';
    gate(run, 'court', 'open', events);
  } else if (CHESTS.slice(2).includes(chest) && !run.story.found.includes(chest)) {
    run.story.found.push(chest);
  }
}

// On a narrow way the hero keeps a hand's breadth from the edge while he walks along it: a soft pull, never a wall.
// Walking straight on where the way bends is still along it; it lets go once he heads out more than about 27°.
export const EDGE = { keep: .3, along: .7, out: .45, pull: 2 };
function keepOnWay(run) {
  const h = run.hero;
  if (h.air || h.state !== 'move' || h.cloak > 0) return;
  const way = rampAt(h.x, h.z), speed = Math.hypot(h.vx ?? 0, h.vz ?? 0);
  if (!way || speed < .5) return;
  const vx = h.vx / speed, vz = h.vz / speed, room = way.half - way.gap;
  if (room >= EDGE.keep || Math.abs(vx * way.tx + vz * way.tz) < EDGE.along || vx * way.nx + vz * way.nz > EDGE.out) return;
  // Only where the edge falls away: beside a stack's wall or its top there is nothing to keep from.
  const beyond = land(h.x + way.nx * (room + .25), h.z + way.nz * (room + .25));
  if (beyond !== null && beyond > h.y - .5) return;
  const push = Math.min(EDGE.keep - room, EDGE.pull / 60);
  script.level.slide(h, -way.nx * push, -way.nz * push, run.tuning.hero.radius, run.gates, run.solids);
}

// Scene 1 (story.md, the shore): Tavi takes a few steps up the sand; the broken sword trembles; a spark leaps out of
// it, hangs before his face as if it looked at him, and arcs into the empty lantern: Flick. Then, his first words done,
// Tavi looks to the temple. The meeting is a short film of the place (`scene` 'spark', 3.9 s, beats in SHORE): he is
// found and speaks on the flare (`leap`), and the film ends `hold` later. Held power skips it (`skip` ticks), a hold begun before `arm` does not.
// The beats of scene 1 live in shore.js (the picture reads them too).
export { SHORE };
function shoreScene(run, events) {
  const story = run.story, hero = run.hero;
  // Scene 1 belongs to the player: while a cinematic leads him (or the menu stands over him, where no step comes) neither
  // ticks nor metres count, and its lines never wait behind Flick's.
  if (run.buttons.led) { if (story.shoreFrom) story.shoreFrom = { x: hero.x, z: hero.z }; return; }
  if (run.tale?.phase === 'shore' && !story.shard) {
    // Away from the cove (a lab's court, a fight): no scene; he is found where he stands, so the fire can take.
    if (Math.hypot(hero.x - SPOTS.shore.x, hero.z - SPOTS.shore.z) > 30) {
      story.shard = 'done';
      doors.found?.(run, events);
      return;
    }
    story.shoreTick = (story.shoreTick ?? 0) + 1;
    story.shoreFrom ??= { x: hero.x, z: hero.z };
    const walked = Math.hypot(hero.x - story.shoreFrom.x, hero.z - story.shoreFrom.z);
    if (story.shoreTick >= SHORE.tremble || walked >= SHORE.walk && story.shoreTick > 60) {
      story.shard = 'trembles';
      story.shardTick = 0;
      story.skipHeld = 0;
      // A hold of power already down when the film begins is not a skip: it must be let go first.
      story.skipArmed = !run.buttons?.powerHeld;
      // Held from this very tick: a roll or blow begun before ends now (sim.js ends what a lock finds in flight).
      hero.still = hero.locked = run.tick + 2;
      events.push({ type: 'shard', state: 'trembles', ...position(hero) }, { type: 'scene', name: 'spark', on: true });
    }
    return;
  }
  if (story.shard === 'trembles' || story.shard === 'leapt' && story.shardTick < SHORE.hold) {
    hero.still = hero.locked = run.tick + 2;
    if (!run.buttons?.powerHeld) story.skipArmed = true;
    const at = story.shard === 'trembles' ? story.shardTick : SHORE.leap + story.shardTick;
    story.skipHeld = story.skipArmed && at >= SHORE.arm && run.buttons?.powerHeld ? story.skipHeld + 1 : 0;
    const skipped = story.skipHeld >= SHORE.skip;
    if (story.shard === 'trembles' && (++story.shardTick >= SHORE.leap || skipped)) {
      // Into the lantern: he is found (the isle opens), and he speaks on the flare.
      story.shard = 'leapt';
      story.shardTick = 0;
      events.push({ type: 'shard', state: 'leap', ...position(hero) }, { type: 'say', line: 'shoreSpark', always: true });
      doors.found?.(run, events);
    } else if (story.shard === 'leapt') story.shardTick++;
    if (skipped || story.shard === 'leapt' && story.shardTick >= SHORE.hold) {
      if (story.shard === 'leapt' && story.shardTick < SHORE.hold) story.shardTick = SHORE.hold;
      events.push({ type: 'scene', name: 'spark', on: false, skipped });
    }
    return;
  }
  if (story.shard === 'leapt') {
    if (++story.shardTick === SHORE.temple) events.push({ type: 'say', line: 'shoreTemple', always: true });
    // After the butter: the light on the shard is his part of every blow.
    if (story.shardTick === SHORE.rest) events.push({ type: 'say', line: 'shoreRest', always: true });
    if (story.shardTick >= SHORE.rest) story.shard = 'done';
  }
}

function update(run, events) {
  keepOnWay(run);
  // off the rock's stair and under it: back to the last rest (stair.js)
  stairWatch(run, events);
  const { mirrorTick, chestTick } = run.story;
  const turned = events.find(e => e.type === 'mirror')?.name;
  for (const key of Object.keys(mirrorTick)) if (key !== turned) mirrorTick[key]++;
  for (const key of Object.keys(chestTick)) chestTick[key]++;
  shoreScene(run, events);
  // The folk live on whatever the hero does (also while he is down: the bees go home).
  folkStep(run, events, script.level);
  if (run.status !== 'play') return;
  const { hero, tuning } = run, stage = tuning.stage;
  const secret = SECRET_CHESTS.find(chest => reachesSecret(run, chest));
  if (secret) {
    events.push({ type: 'chest', which: secret.name, x: secret.x, z: secret.z, y: secret.y });
    offer(run, events, secret.name, giftsFor(run, secret.name));
    return;
  }
  // The first look: where the way comes out on the open meadow the mountain stands whole for once, its smoke over the
  // bowl; the eye turns to it for a moment and Flick names it. Once a game; the player keeps his keys.
  // Never while a foe near him is in the middle of an attack (it waits for the blow to end); for the look itself no foe
  // begins one (run.calmUntil), since the eye looks away from his back for those seconds.
  if (run.stepName === 'grass' && !run.story.looked && !hero.air && Math.abs(hero.x - LOOK.x) < LOOK.half && hero.z < LOOK.z && hero.z > LOOK.z - LOOK.deep
    && !run.enemies.some(e => body(e) && ['tell', 'strike'].includes(e.state) && distance(e, hero) < LOOK.calm)) {
    run.story.looked = true;
    // The foes hold their attacks for the look and a breath after it (2.5 s and its ease in and out).
    run.calmUntil = run.tick + LOOK.hold;
    // The eye aims at the mountain's middle, a little under the bowl: the bowl and its smoke in the upper third, the
    // arch and the way up below them, the mountain's foot near the lower edge.
    const mid = { x: (BOWL.x + CRAG_MIDDLE.x) / 2, z: (BOWL.z + CRAG_MIDDLE.z) / 2 };
    // Flick's line goes with the look, at once, even over the shore's talk (which is said again after it).
    events.push({ type: 'firstLook', x: mid.x, y: BOWL.y - LOOK.under, z: mid.z }, { type: 'say', line: 'firstLook', always: true, interrupt: true });
  }
  if (run.stepName === 'grass' && hero.z < PLACES.puzzleLine) changeStep(run, 'puzzle', events);
  if (run.gates.front === 'opening' && run.gateTick.front >= stage.gate) gate(run, 'front', 'open', events);
  if (run.stepName === 'puzzle') {
    if (run.gates.front === 'open' && run.story.chests.small === 'shut' && distance(hero, PLACES.chest) <= stage.chestReach) {
      openChest(run, 'small', PLACES.chest, events);
    } else if (run.story.chests.small === 'open' && hero.z < PLACES.courtLine) {
      changeStep(run, 'court', events);
      gate(run, 'court', 'shut', events);
      run.enemies = [];
      run.marks = [];
      run.projectiles = [];
      run.lastImpact = -tuning.enemy.gap;
      heal(run, hero.maxHearts, events);
      spawnWave(run, 1, events);
    }
  } else if (run.stepName === 'court') {
    if (run.story.wave > 0 && !run.enemies.some(body)) {
      // The second wave's end is the spear's moment: no banter of a cleared wave over it, its own lines alone.
      if (run.story.wave === 1) events.push({ type: 'waveClear', index: run.story.wave });
      if (run.story.wave === 1) {
        run.story.wave = 0;
        heal(run, 1, events);
        run.story.stageAt = run.tick + stage.wavePause;
      } else {
        // The second wave is gone: the cracked ground of the court splits and the spear rises out of it.
        run.story.wave = 0;
        run.story.spear = 'rising';
        run.story.spearTick = 0;
        events.push({ type: 'spear', state: 'rising', ...position(PLACES.bigChest) }, { type: 'say', line: 'spearFell', always: true });
        run.solids = script.level.solids(run);
        script.level.slide(hero, 0, 0, tuning.hero.radius, run.gates, run.solids);
      }
    }
    if (run.story.stageAt === run.tick && run.story.spear === 'hidden') spawnWave(run, 2, events);
    if (run.story.spear === 'rising' && ++run.story.spearTick >= stage.chestRise) run.story.spear = 'standing';
    if (run.story.spear === 'standing' && distance(hero, PLACES.bigChest) <= stage.chestReach) {
      // He draws it out; the statue behind him opens its eyes.
      run.story.spear = 'taken';
      // Drawing it out takes a moment: held while the stage poses the pull.
      run.story.spearAt = run.tick;
      hero.still = hero.locked = run.tick + 45;
      // As story.js `win` does (not imported here: the list of levels would come round to itself).
      if (run.powers && !run.powers.spear) {
        run.powers.spear = true;
        events.push({ type: 'power', name: 'spear', won: true }, { type: 'save', why: 'power' });
      }
      events.push({ type: 'spear', state: 'taken', ...position(PLACES.bigChest) }, { type: 'say', line: 'spearWakes', always: true });
      changeStep(run, 'watcher', events);
      run.projectiles = [];
      heal(run, hero.maxHearts, events);
      wakeWatcher(run, events);
    }
  } else if (run.stepName === 'watcher') {
    const e = run.enemies.find(foe => foe.id === run.story.watcher);
    for (const ev of [...events]) {
      // The first time he braces against mashing, Flick says what it means.
      if (ev.type === 'brace' && ev.first) events.push({ type: 'say', line: 'guardAngry', always: true });
      if (ev.type === 'guardianPart' && !ev.begun && ev.id === e?.id && ev.enter) enterPart(run, e, ev.enter, events);
      if (ev.type === 'strike' && ev.guard === 'watcher' && e?.club && CLUBS.has(ev.move)) clubColumns(run, e, events);
      // Once, early: his fist meets a column the hero stands behind, and it comes down on him. A player sees it once.
      if (ev.type === 'strike' && ev.guard === 'watcher' && e && ev.move === 'fist' && !run.story.shown) {
        if (clubColumns(run, e, events, 4.2)) run.story.shown = true;
      }
    }
    // A column that came down this tick lies where it fell: he and the hero are pushed out of it at once.
    if (e && events.some(ev => ev.type === 'thud')) {
      run.solids = script.level.solids(run);
      script.level.slide(e, 0, 0, e.radius, run.gates, run.solids, false);
      if (!run.hero.air) script.level.slide(run.hero, 0, 0, run.tuning.hero.radius, run.gates, run.solids);
    }
    if (e && e.state === 'awake') {
      // Awake: he kneels, ash falls from him, he knows the hero. The hero goes on whole. The far gate to the gorge stays
      // shut until the first fire burns: now there is one way on, the breach and the stair up the rock.
      heal(run, run.hero.maxHearts, events);
      gate(run, 'breach', 'open', events);
      changeStep(run, 'free', events);
    }
  } else if (run.stepName === 'free') {
    sweepHeap(run, events);
  }
  bowlSteps(run, events);
}

// Flick's words at the bowl (story.md, scene 3) take their time; then the film of the first fire, 16 s, which the
// rules time (the picture follows): his leap, a breath of silence, the flame, the column, the sun freeing itself from
// the sea, the ring of colour, the first span of the bridge, back behind Tavi. Holding power skips it.
// Where the first look comes: the way's stretch out of the trees onto the open meadow (x -4 to 14, z 38 to 55).
const LOOK = { x: 5, z: 55, half: 9, deep: 17, calm: 16, hold: 4 * 60, under: 13 };
// The mountain's middle: the mean of its stacks (the bowl stands on its north rim).
const CRAG_MIDDLE = { x: STACKS.reduce((t, s) => t + s.x, 0) / STACKS.length, z: STACKS.reduce((t, s) => t + s.z, 0) / STACKS.length };
const BOWL_WORDS = 7 * 60;
export const FILM = {
  long: 16 * 60, leap: 0, flame: 2 * 60, column: Math.round(2.8 * 60), sun: Math.round(3.5 * 60),
  wave: 7 * 60, north: 12 * 60, bridge: Math.round(12.5 * 60), back: 15 * 60, skip: 60
};
const FILM_EVENTS = [['leap', 'leap'], ['flame', 'flame'], ['column', 'column'], ['sun', 'sun'], ['wave', 'wave'], ['bridge', 'bridge']];
/** Where Tavi stands for the film: in front of the bowl, facing the sun on the sea's edge. */
// The bowl stands at his left, a step ahead: (right of the sun's way) .61, -.79; the way itself -.79, -.61.
export const FILM_SPOT = { x: BOWL.x + .61 * 2.4 + .79 * 1.1, z: BOWL.z - .79 * 2.4 + .61 * 1.1 };

/** One beat of the film: what happens at tick `t` of it. */
function filmBeat(run, t, events) {
  for (const [name, beat] of FILM_EVENTS) if (FILM[beat] === t) {
    events.push({ type: 'film', beat: name, part: 'meadow' });
    // The fire takes as the column goes up: the story controller lights it (src/story.js).
    if (name === 'column') events.push({ type: 'light', part: 'meadow' }, { type: 'bowl', state: 'lit', ...BOWL });
  }
}

/** The bowl on the crag: with the Watcher awake, the power button by it begins the first fire. */
function bowlSteps(run, events) {
  const story = run.story, { hero } = run;
  const press = !!run.buttons?.powerHeld && !story.held;
  story.held = !!run.buttons?.powerHeld;
  const at = Math.hypot(hero.x - BOWL.x, hero.z - BOWL.z) < BOWL.r + 1.6 && Math.abs(hero.y - BOWL.y) < 1 && !hero.air;
  // The first time at the cold bowl Flick slips: "we" for "I" (a clue, story.md).
  if (story.bowl === 'cold' && at && !story.clueWe && !run.lit?.includes('meadow')) {
    story.clueWe = true;
    events.push({ type: 'say', line: 'clueWe' });
  }
  if (story.bowl === 'cold' && run.stepName === 'free' && at && press && !run.lit?.includes('meadow')) {
    story.bowl = 'words';
    story.bowlTick = 0;
    // Held from this very tick: a roll or blow begun with the press ends now (sim.js ends what a lock finds in flight).
    hero.still = hero.locked = run.tick + 2;
    events.push({ type: 'bowl', state: 'words', ...BOWL }, { type: 'say', line: 'bowlOut', always: true });
  } else if (story.bowl === 'words' && ++story.bowlTick < BOWL_WORDS) {
    // Flick's words: Tavi stands by the bowl and listens (hero.locked holds his presses; the stage poses him).
    hero.still = hero.locked = run.tick + 2;
  } else if (story.bowl === 'words') {
    story.bowl = 'film';
    story.film = 0;
    story.skipHeld = 0;
    // Tavi stands still in front of the bowl, safe, looking at the sun; the film begins.
    const y = BOWL.y;
    Object.assign(hero, { x: FILM_SPOT.x, z: FILM_SPOT.z, px: FILM_SPOT.x, pz: FILM_SPOT.z, y, py: y, fx: -.79, fz: -.61, state: 'move', stateTick: 0 });
    // Flick goes into the fire: no word of his over the film (`run.film` keeps the story silent, story.js).
    run.film = 'sunrise';
    events.push({ type: 'scene', name: 'sunrise', on: true }, { type: 'bowl', state: 'jump', ...BOWL });
    filmBeat(run, 0, events);
  } else if (story.bowl === 'film') {
    // Safe and still for its length: no foe, no fall, no hurt; power held for a second skips to its end.
    // The rules hold him (hero.locked, hero.still); the stage poses him for the picture (meadow view heroPose).
    hero.still = hero.locked = run.tick + 2;
    story.skipHeld = run.buttons?.powerHeld ? story.skipHeld + 1 : 0;
    const to = story.skipHeld >= FILM.skip ? FILM.long : story.film + 1, skipped = to - story.film > 1;
    for (let t = story.film + 1; t <= to; t++) filmBeat(run, t, events);
    story.film = to;
    if (story.film >= FILM.long) {
      story.bowl = 'lit';
      run.film = null;
      // The fire burns: the court's far gate opens, the way north (to the gorge and the tower) for later.
      gate(run, 'far', 'open', events);
      events.push({ type: 'scene', name: 'sunrise', on: false, skipped });
    }
  }
  // The film over, memory 1 is owed: Halden on the terrace (terrace/index.js), and back here after it.
  if (story.bowl === 'lit' && run.tale?.memory === 1 && !run.memoryBack) {
    beginMemory(run, events);
    // He comes back beside the bowl, on its east side, facing the Hearth through the parapet's gap: the eye behind him
    // looks past the bowl and its fire, not through them, and plain forward runs out through the gap to the edge.
    const b = run.memoryBack, d = Math.hypot(HEARTH_AT.x - MEMORY_BACK.x, HEARTH_AT.z - MEMORY_BACK.z);
    Object.assign(b, { x: MEMORY_BACK.x, z: MEMORY_BACK.z, y: BOWL.y, fx: (HEARTH_AT.x - MEMORY_BACK.x) / d, fz: (HEARTH_AT.z - MEMORY_BACK.z) / d });
  }
  // After the memory, at the crag's edge with the wind: Flick says jump.
  if (story.bowl === 'lit' && !story.jumpTold && run.lit?.includes('meadow') && run.arts?.counter && !run.tale?.memory && at) {
    story.jumpTold = true;
    events.push({ type: 'say', line: 'jump', always: true });
  }
  // The first leap from the top: if the cloak is not held .6 s into the fall, it opens by itself, once (glide.js
  // cloakAuto), and stays open until he holds the key himself; the glide's lesson stays until he does.
  const h = run.hero;
  if (story.jumpTold && !story.flown && !story.caught && h.state === 'move' && h.air >= AUTO_CLOAK && !h.cloak && h.vy < 0 &&
    h.top > BOWL.y - 4 && h.y > BOWL.y - 20 && !run.buttons.jumpHeld) {
    story.caught = true;
    h.cloakAuto = true;
  }
  // The first flight: the cloak opens for the first time after Flick's "Jump.", and the game's name comes again, small.
  if (story.jumpTold && !story.flown && run.hero.cloak > 0) {
    story.flown = true;
    events.push({ type: 'title' });
  }
}

function nearestMirror(run, shape) {
  const reach = { ...shape, r: shape.r + .35 };
  return [['A', PLACES.mirrorA], ['B', PLACES.mirrorB]]
    .filter(([name, point]) => touches(reach, point, .62) && clearRay(run, shape, point, ['mirror' + name]))
    .sort((a, b) => distance(shape, a[1]) - distance(shape, b[1]))[0];
}

function aim(run, shape) {
  if (!run.story.solved) return nearestMirror(run, shape)?.[0];
}

function contact(run, shape, events) {
  // Nib does not fight, the goat cannot be hurt: a blow on either is theirs alone.
  if (strikeNib(run, shape, events) || strikeGoat(run, shape, events)) return;
  const cut = run.story.cut;
  for (const bush of PLACES.bushes) {
    if (cut.includes(bush.id) || !touches(shape, bush, bush.r) || !clearRay(run, shape, bush, [bush.id])) continue;
    cut.push(bush.id);
    events.push({ type: 'bushCut', id: bush.id, ...position(bush) });
    const chance = run.cards.includes('luck') ? run.tuning.cards.luckBush : run.tuning.meadow.heartChance;
    if (run.hero.hearts < run.hero.maxHearts && seeded(run.seed, BUSH_SALT + bush.id)() < chance) {
      dropHeart(run, 'bush:' + bush.id, bush, events);
    }
    run.solids = script.level.solids(run);
  }
  if (run.story.solved || run.story.mirrorSwing === run.stats.strikes) return;
  const mirror = nearestMirror(run, shape);
  if (!mirror) return;
  const [name, point] = mirror, old = run.story.beam.fed;
  run.story.mirrorSwing = run.stats.strikes;
  run.story.mirrors[name] = (run.story.mirrors[name] + 1) % 8;
  run.story.mirrorTick[name] = 0;
  run.story.beam = trace(run.story.mirrors, run.gates);
  events.push({ type: 'mirror', name, ...position(point) });
  for (const key of ['A', 'B', 'eye']) if (run.story.beam.fed[key] && !old[key]) events.push({ type: 'fed', name: key });
  if (run.story.beam.fed.eye) {
    run.story.solved = true;
    gate(run, 'front', 'opening', events);
    events.push({ type: 'solved' });
  }
}

/** `level` is set by the level this part stands in (make.js): its ground and solids. */
export const script = { level: null, steps, story, setup, update, solids, contact, aim, onChoose, leave: folkLeave, secretChests: SECRET_CHESTS };
