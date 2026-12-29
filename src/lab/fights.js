import { addEnemy, touches } from '../enemies.js';
import { PLACES } from '../levels/meadow/land.js';
import { BRIDGE, SQUARE, COURT } from '../levels/vigil/land.js';
import { LEVELS } from '../levels/index.js';
import { keepIsle } from '../story.js';
import { king as summitKing } from '../levels/summit/king.js';
import { teacher } from '../levels/summit/teacher.js';
import { choose, createRun, step } from '../sim.js';
import { TUNING } from '../tuning.js';
import { picksWeapon } from '../arsenal.js';
import { BOTS, newMemory, travel } from './bots.js';
import { createInspector } from './inspect.js';
import { ARTS, heartsOf } from '../arsenal.js';
import { SPAWNS } from '../levels/isle/meadow/script.js';
import { GROUPS as CAVE_GROUPS } from '../levels/isle/cave/script.js';
import { GROUPS } from '../levels/isle/forest/script.js';
import { GROUPS as SHORE_GROUPS } from '../levels/isle/shore/script.js';
import { ring as ringTide } from '../levels/isle/shore/tide.js';
import { enterTide } from './tide.js';
import { addGuardian, woken } from '../guardian.js';
import './trial.js';

const FIGHT_LIMIT = 42 * 60;
const LEVEL_LIMIT = 6 * 60 * 60, PROLOGUE_LIMIT = 7 * 60 * 60;

function placeHero(run, x, z) {
  const y = LEVELS[run.level].height(x, z);
  Object.assign(run.hero, { x, z, y, px: x, pz: z, py: y, fx: -1, fz: 0, safe: { x, z, y, support: 0 }, dashSafe: { x, z } });
}

function solo(type, options, { x = 0, z = 55, gap = 1.8, move, wall = false } = {}) {
  const run = createRun({ ...options, level: 'meadow', step: wall ? 'court' : 'grass' });
  run.enemies = [];
  placeHero(run, x, z);
  const enemy = addEnemy(run, type, { x: x - gap, z }, 'move', []);
  if (move) enemy.moveIndex = ['slam', 'sweep', 'stones'].indexOf(move);
  return run;
}

const cleared = run => run.enemies.every(e => !e.hp);
const waveClear = (run, events) => events.some(e => e.type === 'waveClear');
const win = run => run.status === 'won';
const single = (type, details) => ({ setup: options => solo(type, options, details), win: cleared });
const story = (level, step, win) => ({ setup: options => createRun({ ...options, level, step }), win });
const exercise = (type, move, details, seen = [`${type}:${move}`]) => ({ ...single(type, details), seen });

/** The vigil's crowd from one wave on: the fight is won when the bot clears that wave itself, before the bowls flare. */
function horde(wave, edge = false) {
  return { setup(options) {
    const run = createRun({ ...options, level: 'vigil', step: 'horde' });
    if (edge) placeHero(run, 0, -SQUARE.r + 1);
    run.enemies = [];
    run.story.wave = wave - 1;
    run.story.waveAt = run.tick + 1;
    return run;
  }, win: (run, events) => events.some(e => e.type === 'waveClear' && e.index === wave), limit: 45 * 60, crowd: true,
  seen: wave === 3 ? (edge ? ['husk:pounce'] : ['husk:claw', 'husk:flurry', 'husk:pounce']) : [] };
}

/** One shade of the crowd that knows a single blow, at the distance that blow is struck from. */
function crowdBlow(type, name) {
  return { setup(options) {
    const tuning = options.tuning ?? TUNING, spec = tuning[type];
    const only = { ...tuning, [type]: { ...spec, attacks: { [name]: spec.attacks[name] } } };
    const run = createRun({ ...options, tuning: only, level: 'vigil', step: 'horde' });
    run.enemies = [];
    // The bowls never flare on a lone shade, and no wave comes after it.
    // The Keeper's Dawn, promised full by the last wave, stays empty here: it would burn the shade before its blow.
    Object.assign(run.story, { waveEnd: 1e9, wave: run.tuning.vigil.waves.length, promised: true });
    placeHero(run, 0, 2);
    const { near, far } = spec.attacks[name];
    run.story.lone = addEnemy(run, type, { x: 0, z: 2 - Math.max(near + .3, Math.min(far - .2, near ? (near + far) / 2 : 1.4)) }, 'move', []).id;
    return run;
  },
  // A shade that only leaps or lunges keeps away from a hero who stands close: there its blow landing is the end.
  win: (run, events) => run.tuning[type].attacks[name].near
    ? events.some(e => e.type === 'strike' && e.move === name && e.id === run.story.lone) : cleared(run),
  limit: 20 * 60, seen: [`${type}:${name}`], crowd: true };
}

function guardian(move) {
  return { setup(options) {
    const run = createRun({ ...options, level: 'vigil', step: 'colossus' }), [enemy] = run.enemies;
    if (move) {
      const spec = run.tuning.colossus[move];
      placeHero(run, Math.max(3, spec.near + .7), 0);
      Object.assign(enemy, { x: 0, z: 0, px: 0, pz: 0, fx: 1, fz: 0, rooted: false, state: 'move', stateTick: 0, stateTicks: 0, next: move });
      if (move === 'charge' || move === 'backhand') run.story.guardian.shed = true;
      if (move === 'backhand') run.story.guardian.armLost = true;
    }
    return run;
  }, win: move ? (run, events) => events.some(e => e.type === 'strike' && e.enemyType === 'colossus' && e.move === move)
    : run => run.stepName === 'king' && run.story.guardian.defeated,
  limit: move ? 30 * 60 : 120 * 60, ...(move ? { seen: [`colossus:${move}`] } : {}) };
}

/** A fixed incoming block. The drill answers with ordinary inputs, not an injected outcome. */
function blockDrill(answer) {
  const fight = guardian('throw');
  const wins = { roll: 'blockLand', break: 'blockBreak', return: 'stagger' };
  return { ...fight, answer, limit: 5 * 60, seen: [`colossus:${wins[answer]}`],
    win: (run, events) => events.some(e => e.type === wins[answer] && !e.cancelled) && (answer !== 'roll' || run.stats.hitsTaken === 0) };
}

function drillInput(run, answer) {
  const mark = run.marks.find(m => m.block && !m.done), { hero } = run;
  if (answer === 'roll') return { z: mark && mark.due - run.tick <= 12 ? 1 : 0, dash: !!mark && mark.due - run.tick <= 12 && !run.hero.dashCooldown && !run.buttons.dash };
  if (hero.state === 'strike' && hero.press) return { x: -.01, hold: hero.press.held < run.tuning.keeper.hold + 1 };
  // The answer's weapon in hand first (keeper-weapons): the spear breaks the stone in flight, the hammer sends it back.
  const weapon = answer === 'return' ? 'hammer' : 'spear';
  if (picksWeapon(run) && hero.weapon !== weapon) return { weapon };
  if (!mark || hero.state !== 'move') return {};
  if (answer === 'return' && hero.x - run.enemies[0].x > 5.1) return { x: -1, run: true };
  // The press becomes a throw at range, or a crack close to the guardian as the descending stone enters the mark.
  const left = mark.due - run.tick;
  if (left === (answer === 'break' ? 55 : 45)) return { x: -.01, strike: true, hold: true };
  return {};
}

function shadow(move, standalone = false) {
  return { setup(options) {
    const run = createRun({ ...options, level: 'vigil', step: 'king' });
    // The second and third claw of a row are struck at a hero who is close.
    const [enemy] = run.enemies;
    if (move || standalone) {
      placeHero(run, 0, COURT.north + (move === 'rush' ? 9 : 5));
      Object.assign(enemy, { state: 'move', stateTick: 0, stateTicks: 0 });
      run.story.wakeAt = run.tick;
    }
    if (move === 'last') {
      for (const power of Object.keys(run.story.powers)) run.story.powers[power] = false;
      run.story.pillars.fill(0);
    }
    if (move) Object.assign(enemy, { next: move, phase: move === 'pillars' ? 2 : 1 });
    return run;
  }, win: move ? (run, events) => events.some(e => e.type === 'strike' && e.move === move && e.enemyType === 'shadow') : run => !!run.story.end,
    limit: 120 * 60, ...(move ? { seen: [`shadow:${move}`] } : {}) };
}

/** Tavi's sets of powers after the meadow: the spear and any of the other three. */
export const POWER_SETS = [[], ['flame'], ['hammer'], ['dawn'], ['flame', 'hammer'], ['flame', 'dawn'], ['hammer', 'dawn'], ['flame', 'hammer', 'dawn']]
  .map(rest => ['spear', ...rest]);

/** Where the trial is fought in the isle's yard: open ground between the decks, the tower and the ravine. */
export const TRIAL_SPOT = { hero: { x: -10, z: 0 }, guardian: { x: -10, z: -7 } };

/**
 * The plain test guardian in the yard with one set of powers: one fire a power, the arts of as many memories.
 * Fought to its real end: it wakes, or the hero goes down. No 42 s cut.
 */
function trial(powers, wide = false) {
  return { setup(options) {
    const run = createRun({ ...options, level: 'yard' });
    placeHero(run, TRIAL_SPOT.hero.x, TRIAL_SPOT.hero.z);
    Object.assign(run.hero, { fx: 0, fz: -1 });
    for (const name of powers) run.powers[name] = true;
    run.lit = ['meadow', 'forest', 'cave', 'shore'].slice(0, powers.length);
    ARTS.forEach((art, i) => { run.arts[art] = run.lit.length > i; });
    run.hero.maxHearts = run.hero.hearts = 5 + run.lit.length;
    run.story.trial = addGuardian(run, 'trial', { ...TRIAL_SPOT.guardian, y: run.hero.y }, []).id;
    return run;
  }, win: run => run.enemies.some(e => e.id === run.story.trial && woken(e)), limit: 6 * 60 * 60, guardian: true,
  // The other sets are the wide run's (`npm run fights`); the small set of the tests plays the trial with the spear alone.
  ...wide ? { wide: true, seen: [] } : { seen: ['guardian:fist', 'guardian:sweep', 'guardian:hop', 'guardian:stones', 'guardian:rush', 'guardian:quake'] } };
}

/**
 * The isle's meadow (isle-meadow): its foes in the court, alone and in its two waves, and the Stone Watcher, fought
 * on the real land with the spear. The part's story stands at its end, so nothing of it moves on meanwhile.
 */
function meadowRun(options, at = { x: 0, z: -14 }) {
  const run = createRun({ ...options, level: 'isle' });
  run.enemies = [];
  run.stepName = 'free';
  for (const c of LEVELS.isle.colliders) if (c.gate && c.gate !== 'breach') run.gates[c.gate] = 'open';
  const y = LEVELS.isle.floor(at.x, at.z, 99, run)?.y ?? 1.6;
  Object.assign(run.hero, { x: at.x, z: at.z, y, px: at.x, pz: at.z, py: y, top: y, fx: 0, fz: -1, safe: { x: at.x, z: at.z, y, support: 0 }, dashSafe: { x: at.x, z: at.z } });
  run.powers.spear = true;
  return run;
}
const MEADOW_FOES = { blot: ['bite', 'slam'], slasher: ['slash', 'bash'], tusk: ['gore', 'charge'] };
function meadowFoe(type, count = 1) {
  return { setup(options) {
    const run = meadowRun(options);
    for (let i = 0; i < count; i++) addEnemy(run, type, { x: (i - (count - 1) / 2) * 2.4, z: -21, y: 1.6 }, 'move', []);
    return run;
  }, win: cleared, limit: 60 * 60, crowd: true, seen: [] };
}
function meadowWave(roster) {
  return { setup(options) {
    const run = meadowRun(options);
    roster.forEach((type, i) => addEnemy(run, type, { ...SPAWNS[i], y: 1.6 }, 'spawn', []));
    return run;
  }, win: cleared, limit: 90 * 60, crowd: true, seen: [...new Set(roster)].flatMap(type => MEADOW_FOES[type].map(move => `${type}:${move}`)).filter(m => m !== 'blot:bite') };
}
/** The Watcher, as the court gives him: the spear drawn, the columns standing, he rises; fought to his waking. */
function watcherFight(powers = ['spear']) {
  return { setup(options) {
    const run = meadowRun(options, { x: 0, z: -16 });
    for (const name of powers) run.powers[name] = true;
    run.stepName = 'watcher';
    LEVELS.isle.setup(run, 'watcher', []);
    return run;
  }, win: run => run.enemies.some(e => e.id === run.story.watcher && woken(e)), limit: 8 * 60 * 60, guardian: true,
  seen: ['guardian:fist', 'guardian:sweep', 'guardian:stones', 'guardian:club', 'guardian:smash', 'guardian:quake'] };
}
/** One blow of the meadow's foes, made to come: the foe close at hand (the bite) or the Watcher far in his last part. */
function meadowBlow(name) {
  if (name === 'bite') return { setup(options) {
    const run = meadowRun(options);
    addEnemy(run, 'blot', { x: 0, z: -15.1, y: 1.6 }, 'move', []);
    return run;
  }, win: cleared, limit: 30 * 60, crowd: true, seen: ['blot:bite'] };
  return { setup(options) {
    const run = watcherFight().setup(options), e = run.enemies.find(foe => foe.guard === 'watcher');
    // In his last part, with the hero across the court: he charges.
    Object.assign(e, { part: 2, club: true, hp: e.maxHp / 3 - 1, x: 0, z: -30 });
    Object.assign(run.hero, { x: 0, z: -6, px: 0, pz: -6 });
    return run;
  }, win: (run, events) => events.some(e => e.type === 'strike' && e.move === 'charge'), limit: 30 * 60, seen: ['guardian:charge'] };
}

/**
 * The cave (isle-cave): its blind foes in their groups, on the real land, as its script wakes them by the count of
 * fires lit before it (1: the cave second, 2: third, 3: fourth). They hear the hero's blows and come to where they
 * heard them; ringers hang out of reach until they dive. The spear alone, the hammer won in the crater.
 */
const CAVE_BEFORE = [null, ['meadow'], ['meadow', 'forest'], ['meadow', 'forest', 'shore']];
const CAVE_ROOMS = { gallery: { x: 156, z: -214, fx: 0, fz: -1 }, shore: { x: 146, z: -259, fx: 1, fz: 0 }, ante: { x: 136, z: -292, fx: 0, fz: -1 } };
// A lone digger hears either a noise at the seal (far enough to burrow) or a few steps in (close enough to walk).
// With two diggers the farther one already burrows from the usual start.
const AT_SEAL = { x: 138, z: -290.5, fx: 0, fz: -1 };
const CAVE_FOES = { ringer: ['dive', 'cry'], digger: ['swipe', 'slam', 'rise'] };
/** The Listener, the cave second (`fires` 1) or later: the hero steps into her hall, the door shuts behind him, she
 *  wakes on her far ring. `listener-1` is her first part alone (won at its border), `listener` the whole fight. */
const LISTENER_MOVES = ['guardian:snap', 'guardian:sweep', 'guardian:charge'];
function listenerFight(upTo) {
  return { setup(options) {
    const run = caveGroup('ante', 1).setup(options);
    run.story.groups.ante.state = 'cleared';
    run.enemies = [];
    const at = { x: 134, z: -305.5 }, y = LEVELS.isle.land(at.x, at.z);
    Object.assign(run.hero, { x: at.x, z: at.z, y, px: at.x, pz: at.z, py: y, top: y, fx: -.5, fz: -.87, safe: { x: at.x, z: at.z, y, support: 0 } });
    step(run, {});
    return run;
  }, win: run => run.enemies.some(e => e.guard === 'listener' && (upTo === 1 ? e.part >= 1 : woken(e))),
  limit: (upTo === 1 ? 4 : 10) * 60 * 60, guardian: true, seen: upTo === 1 ? LISTENER_MOVES : [...LISTENER_MOVES, 'guardian:beam', 'guardian:shards'], ...upTo === 1 ? {} : { wide: true } };
}
function caveGroup(group, fires) {
  return { setup(options) {
    const run = createRun({ ...options, level: 'isle' });
    run.tale.phase = 'isle';
    run.lit = [...CAVE_BEFORE[fires]];
    ARTS.forEach((art, i) => { run.arts[art] = run.lit.length > i; });
    LEVELS.isle.goTo(run, 'cave', []);
    run.enemies = [];
    run.powers.spear = run.powers.hammer = true;
    if (fires > 1) run.powers.flame = true;
    if (fires > 2) run.powers.dawn = true;
    run.story.hammer = 'taken';
    run.gates.seal = true;
    Object.assign(run.story.seal, { open: true });
    // The other groups are gone: only this one wakes, when the hero stands in its room.
    for (const name of Object.keys(run.story.groups)) if (name !== group) run.story.groups[name].state = 'cleared';
    const at = group === 'ante' && fires < 3 && run.seed % 2 ? AT_SEAL : CAVE_ROOMS[group];
    const y = LEVELS.isle.land(at.x, at.z);
    Object.assign(run.hero, { x: at.x, z: at.z, y, px: at.x, pz: at.z, py: y, top: y, fx: at.fx, fz: at.fz, safe: { x: at.x, z: at.z, y, support: 0 } });
    // The group wakes in its first tick; the bots do not creep: the fight begins as the hero's loud entry wakes it.
    step(run, {});
    run.story.ears.noise.push({ id: 0, x: at.x, z: at.z, y, r: 30, by: 'hero', room: CAVE_GROUPS[group].room, tick: run.tick });
    return run;
  // Won when the group is cleared, or when the hero, alive, has made them lose him: every one left back on its roost or
  // under its floor waiting, 10 s or more into the fight (the blind do not hunt what they cannot hear).
  }, win: run => run.story.groups?.[group]?.state === 'cleared' || run.tick > 600 && run.hero.hearts > 0 &&
    run.enemies.filter(e => e.hp > 0).every(e => e.state === 'roost' || e.state === 'lurk'), limit: 120 * 60, crowd: true,
  // Played by `npm run fights`, not by the tests' small set (their minutes of bots belong to the wide run).
  wide: true,
  seen: [...new Set(CAVE_GROUPS[group].roster[fires - 1])].filter(t => t !== 'soldier').flatMap(t => CAVE_FOES[t].map(m => `${t}:${m}`)) };
}

/**
 * The forest (isle-forest): Old Antler from his rise, the hero on his back with the four torches lit, fought to his
 * waking; and the forest's foes in their groups, on the real land. The spear alone, or the spear and the flame.
 */
function forestRun(options, powers = ['spear'], lit = ['meadow']) {
  const run = createRun({ ...options, level: 'isle' });
  run.tale.phase = 'isle';
  // The fires before the forest, and what they gave: one more heart and a longer sword each, the art of each memory.
  run.lit = [...lit];
  ARTS.forEach((art, i) => { run.arts[art] = run.lit.length > i; });
  LEVELS.isle.goTo(run, 'forest', []);
  run.enemies = [];
  for (const name of powers) run.powers[name] = true;
  run.hero.maxHearts = run.hero.hearts = heartsOf(run);
  return run;
}
/** Old Antler as the second place (one fire lit before), or the fourth (`lit` three: the meadow, the cave, the shore). */
const ANTLER_MOVES = ['guardian:shiver', 'guardian:rake', 'guardian:buck', 'guardian:spores', 'guardian:stomp', 'guardian:gore',
  'guardian:sweep', 'guardian:charge', 'guardian:roots', 'guardian:lap', 'guardian:trample', 'guardian:flare'];
function antlerFight(powers = ['spear'], lit = ['meadow']) {
  return { setup(options) {
    const run = forestRun(options, powers, lit), s = run.story, p = s.board.pose;
    s.ring = true;
    s.flame = 'taken';
    s.torches = [true, true, true, true];
    const x = p.x - Math.cos(p.yaw) * 4, z = p.z - Math.sin(p.yaw) * 4, y = LEVELS.isle.floor(x, z, p.y + 1, run).y;
    Object.assign(run.hero, { x, z, y, px: x, pz: z, py: y, top: y, on: 'antler', air: 0, vy: 0, fx: Math.cos(p.yaw), fz: Math.sin(p.yaw) });
    return run;
  // The tests' small set plays the spear alone, one seed, careful and masher (a careful fight is two minutes of play);
  // the other sets are the wide run's (`npm run fights`).
  }, win: run => run.enemies.some(e => e.guard === 'antler' && woken(e)), limit: 10 * 60 * 60, guardian: true,
  // Its one seed does not bring all twelve moves; the wide run's hundred see every one.
  ...lit.length > 1 || powers.length > 1 ? { wide: true } : { small: { seeds: [1], bots: ['careful', 'masher'],
    seen: ANTLER_MOVES.filter(m => !['guardian:shiver', 'guardian:buck', 'guardian:charge'].includes(m)) } },
  seen: ANTLER_MOVES };
}
const FOREST_FOES = { thornling: ['roll', 'needles'], pretender: ['cross', 'roots'], soldier: ['cleave', 'thrust', 'spin'] };
function forestGroup(roster, at = { x: -138, z: -234 }) {
  return { setup(options) {
    const run = forestRun(options);
    const y = LEVELS.isle.floor(at.x + 6, at.z, 99, run).y;
    Object.assign(run.hero, { x: at.x + 6, z: at.z, y, px: at.x + 6, pz: at.z, py: y, top: y, fx: -1, fz: 0, safe: { x: at.x + 6, z: at.z, y, support: 0 } });
    roster.forEach((type, i) => {
      const e = addEnemy(run, type, { x: at.x - 2 + (i % 2) * 2.5, z: at.z + (i - roster.length / 2) * 2.2, y: LEVELS.isle.floor(at.x, at.z, 99, run).y }, 'move', []);
      if (type === 'pretender') e.pretends = true;
    });
    return run;
  }, win: cleared, limit: 120 * 60, crowd: true,
  seen: [...new Set(roster)].filter(t => t !== 'soldier').flatMap(type => FOREST_FOES[type].map(move => `${type}:${move}`)) };
}

/** The fires lit before the forest, by their count: the meadow first, then the cave and the shore. */
const FIRES_BEFORE = [null, ['meadow'], ['meadow', 'cave'], ['meadow', 'cave', 'shore']];
/**
 * A group of the forest as its script wakes it (GROUPS in forest/script.js, its roster by the fires lit before): the
 * hero steps into its ground with the powers and the hearts and arts of `fires` fires; won when the script calls it
 * cleared. The felling is met before the burning tree, so without the flame; the thicket and the rim after it.
 */
function forestWake(name, fires) {
  return { setup(options) {
    const g = GROUPS[name], before = FIRES_BEFORE[fires];
    const powers = ['spear', ...name === 'felling' ? [] : ['flame'], ...fires >= 2 ? ['hammer'] : [], ...fires >= 3 ? ['dawn'] : []];
    const run = forestRun(options, powers, before), x = g.x + g.r * .55, z = g.z, y = LEVELS.isle.floor(x, z, g.y + 2, run).y;
    Object.assign(run.hero, { x, z, y, px: x, pz: z, py: y, top: y, fx: -1, fz: 0, safe: { x, z, y, support: 0 } });
    return run;
  }, win: run => run.story.groups?.[name]?.state === 'cleared', limit: 120 * 60, crowd: true, wide: true, seen: [] };
}

/**
 * The shore (isle-shore): its groups on the real land, as its script wakes them by the count of fires lit before it
 * (1: the shore second, 2: third, 3: fourth). The bar's group on the middle tide; the reef's with the sea out (the
 * great bell rung as the fight begins, the wall far off: the fight is over long before it comes). The spear alone,
 * the flame with two fires before, the hammer with three.
 */
const SHORE_BEFORE = [null, ['meadow'], ['meadow', 'forest'], ['meadow', 'forest', 'cave']];
const SHORE_AT = { bar: { x: 14, z: -384, fx: 0, fz: -1 }, reef: { x: 6, z: -424, fx: 0, fz: -1 } };
const SHORE_FOES = { crab: ['shove', 'snap'], drowned: ['hook', 'chop'] };
function shoreGroup(group, fires) {
  return { setup(options) {
    const run = createRun({ ...options, level: 'isle' });
    run.tale.phase = 'isle';
    run.lit = [...SHORE_BEFORE[fires]];
    ARTS.forEach((art, i) => { run.arts[art] = run.lit.length > i; });
    LEVELS.isle.goTo(run, 'shore', []);
    run.enemies = [];
    run.powers.spear = true;
    if (fires > 1) run.powers.flame = true;
    if (fires > 2) run.powers.hammer = true;
    // The bar's group meets him once the Dawn is taken (the first crossing is learnt alone).
    if (group === 'bar') run.powers.dawn = true;
    for (const name of Object.keys(run.story.groups)) if (name !== group) run.story.groups[name].state = 'cleared';
    if (group === 'reef') {
      ringTide(run.story.tide, 'low');
      // Out: past the sea's fall, with all but the wall's last minute left.
      run.story.tide.t = 6 * 60;
    }
    const at = SHORE_AT[group], y = LEVELS.isle.floor(at.x, at.z, 20, run)?.y ?? 0;
    Object.assign(run.hero, { x: at.x, z: at.z, y, px: at.x, pz: at.z, py: y, top: y, fx: at.fx, fz: at.fz, safe: { x: at.x, z: at.z, y, support: 0 } });
    step(run, {});
    return run;
  }, win: run => run.story.groups?.[group]?.state === 'cleared', limit: 60 * 60, crowd: true, wide: true,
  seen: [...new Set(SHORE_GROUPS[group].roster[fires - 1])].filter(t => t !== 'soldier').flatMap(t => SHORE_FOES[t].map(m => `${t}:${m}`)) };
}

/**
 * Mother Tide, part 1 "In the walls" (isle-shore): he comes down the ledge's ramp into the trench with the spear, the
 * Dawn taken; the fight begins as he stands on its floor (shore/fight.js). Won when she wakes.
 */
function tideFight(fires = 1) {
  return { setup(options, entry) {
    if (entry !== undefined) return enterTide(options, entry);
    const run = createRun({ ...options, level: 'isle' });
    run.tale.phase = 'isle';
    run.lit = [...SHORE_BEFORE[fires]];
    ARTS.forEach((art, i) => { run.arts[art] = run.lit.length > i; });
    LEVELS.isle.goTo(run, 'shore', []);
    run.enemies = [];
    Object.assign(run.powers, { spear: true, dawn: true });
    for (const g of Object.values(run.story.groups)) g.state = 'cleared';
    const x = 56, z = -436, y = LEVELS.isle.floor(x, z, 0, run)?.y ?? -9;
    Object.assign(run.hero, { x, z, y, px: x, pz: z, py: y, top: y, fx: 0, fz: -1, safe: { x, z, y, support: 0 } });
    step(run, {});
    return run;
  }, win: run => run.story.fight?.state === 'won', limit: 6 * 60 * 60, guardian: true, wide: true,
  seen: ['guardian:burst', 'guardian:snap', 'guardian:tail', 'guardian:wave', 'guardian:cross', 'guardian:gulp', 'guardian:coil', 'guardian:rain'] };
}

// Near the King the duel can end without a single rush. Give him room
// during the first change of part, through normal walking inputs only.
export function kingAtRange() {
  const seed = 5, run = FIGHTS['summit-king'].setup({ seed }), memory = newMemory(seed);
  const [g] = run.enemies, h = run.hero, inspector = createInspector(run);
  let retreat = false;
  for (let i = 0; i < 3600 && run.status === 'play'; i++) {
    if (!g.part && g.state === 'shift') retreat = true;
    const d = Math.hypot(h.x - g.x, h.z - g.z);
    const input = !retreat ? BOTS.careful(run, memory)
      : d > 0 && d < 5 ? { x: (h.x - g.x) / d, z: (h.z - g.z) / d } : {};
    const events = step(run, input);
    inspector.look(events);
    if (events.some(e => e.type === 'tell' && e.move === 'rush')) break;
  }
  return { run, inspector };
}

function summitFight(name) {
  return {
    setup(options) {
      // Let Continue initialise hearts, Dawn, the landing and the encounter in production order.
      const run = createRun({ ...options, level: 'isle' });
      run.lit = ['meadow', 'forest', 'cave', 'shore'];
      for (const part of run.lit) run.parts[part].done = true;
      for (const bag of [run.powers, run.arts]) for (const key of Object.keys(bag)) bag[key] = true;
      Object.assign(run.tale, { phase: 'temple', hunt: 'done', huntFrom: 'forest', mended: true });
      run.friends.nib = 'gone';
      LEVELS.isle.enter(run, 'hearth');
      run.parts.summit = { step: name, anchor: null, story: { n: 0, met: [], nib: false, introduced: true } };
      return createRun({ ...options, checkpoint: keepIsle(run) });
    },
    win: run => run.hero.hearts > 0 && run.stepName === (name === 'king' ? 'lantern' : 'let') && run.story.n === 0,
    limit: 360 * 60, guardian: true, wide: true,
    seen: Object.keys((name === 'king' ? summitKing : teacher).moves).map(move => 'guardian:' + move)
  };
}
export const FIGHTS = {
  'summit-king': summitFight('king'),
  'summit-halden': summitFight('halden'),
  ...Object.fromEntries(['felling', 'thicket', 'rim'].flatMap(name => [1, 2, 3].map(n => [`forest-${name}-${n}`, forestWake(name, n)]))),
  antler: antlerFight(), 'antler-flame': antlerFight(['spear', 'flame']),
  'antler-fourth': antlerFight(['spear', 'flame', 'hammer', 'dawn'], ['meadow', 'cave', 'shore']),
  'forest-thornlings': forestGroup(['thornling', 'thornling', 'thornling']),
  'forest-pretender': forestGroup(['pretender']),
  'forest-thicket': forestGroup(['thornling', 'thornling', 'pretender', 'soldier']),
  'isle-blot': meadowFoe('blot'), 'isle-slasher': meadowFoe('slasher'), 'isle-tusk': meadowFoe('tusk'),
  'isle-blots': meadowFoe('blot', 3),
  'isle-wave-1': meadowWave(['blot', 'blot', 'blot', 'slasher']), 'isle-wave-2': meadowWave(['blot', 'slasher', 'tusk']),
  watcher: watcherFight(),
  ...Object.fromEntries(['gallery', 'shore', 'ante'].flatMap(g => [1, 2, 3].map(n => [`cave-${g}-${n}`, caveGroup(g, n)]))),
  'listener-1': listenerFight(1), listener: listenerFight(3),
  ...Object.fromEntries(['bar', 'reef'].flatMap(g => [1, 2, 3].map(n => [`shore-${g}-${n}`, shoreGroup(g, n)]))),
  'tide-1': tideFight(),
  'isle-bite': meadowBlow('bite'), 'watcher-charge': meadowBlow('charge'),
  ...Object.fromEntries(POWER_SETS.map(set => [set.length === 1 ? 'trial' : `trial-${set.slice(1).join('-')}`, trial(set, set.length > 1)])),
  blob: single('blob'), raider: single('raider'), tusker: single('tusker'), warden: single('warden'),
  shadow: shadow(null, true),
  'meadow-blobs': { win: cleared, travel: true, setup(options) {
    const run = createRun({ ...options, level: 'meadow', step: 'grass' });
    placeHero(run, 5, 55);
    return run;
  } },
  'court-wave-1': story('meadow', 'court', waveClear),
  'court-wave-2': { setup(options) {
    const run = createRun({ ...options, level: 'meadow', step: 'court' });
    run.enemies = [];
    run.story.wave = 2;
    ['blob', 'raider', 'tusker'].forEach((type, i) => addEnemy(run, type, PLACES.spawns[i], 'spawn', []));
    return run;
  }, win: waveClear },
  'story-warden': story('meadow', 'warden', win),
  colossus: guardian(),
  ...Object.fromEntries(['fist', 'sweep', 'stamp', 'smash', 'throw', 'charge', 'backhand'].map(move => [`colossus-${move}`, guardian(move)])),
  'colossus-block-roll': blockDrill('roll'),
  'colossus-block-break': blockDrill('break'),
  'colossus-block-return': blockDrill('return'),
  'vigil-king': { ...story('vigil', 'king', run => run.story.end === 'won'), shadow: true, limit: 160 * 60 },
  // The duel on the square with the Keeper at the bridge's broken stub: the King must never stand over the void.
  'vigil-king-stub': { setup(options) {
    const run = createRun({ ...options, level: 'vigil', step: 'king' }), [enemy] = run.enemies;
    placeHero(run, 0, BRIDGE.foot + BRIDGE.stub - .6);
    Object.assign(run.story, { wakeAt: run.tick, side: 'square', arena: 'square' });
    Object.assign(enemy, { x: 0, z: 6, px: 0, pz: 6, home: { x: 0, z: 6 }, state: 'move', stateTick: 0, stateTicks: 0 });
    return run;
  }, win: run => run.story.end === 'won', limit: 160 * 60 },   // his 25 s in the door, then at most 120 s of duel
  'horde-wave-1': horde(1), 'horde-wave-2': horde(2), 'horde-wave-3': horde(3), 'horde-edge': horde(3, true),
  ...Object.fromEntries([['husk', 'claw'], ['husk', 'flurry'], ['husk', 'pounce'], ['soldier', 'cleave'], ['soldier', 'thrust'], ['soldier', 'spin']]
    .map(([type, name]) => [`${type}-${name}`, crowdBlow(type, name)])),
  'blob-hop': exercise('blob', 'blob', { gap: 1.3 }),
  'raider-cut': exercise('raider', 'raider', { gap: 1.45 }),
  'tusker-charge': exercise('tusker', 'tusker', { gap: 2.5 }),
  'tusker-crash': exercise('tusker', 'tusker', { x: 5.82, z: -16.6, gap: 1.1, wall: true }, ['tusker:crash']),
  'warden-slam': exercise('warden', 'slam', { move: 'slam' }),
  'warden-sweep': exercise('warden', 'sweep', { move: 'sweep' }),
  'warden-stones': exercise('warden', 'stones', { move: 'stones' }, ['warden:stones', 'warden:tired']),
  ...Object.fromEntries(['rake', 'back', 'crush', 'sweep', 'leap', 'rush', 'breath', 'pillars', 'last'].map(move => [`shadow-${move}`, shadow(move)]))
};

function timeOf(run) {
  return 1 / (60 * run.pace);
}

function threatOf(run) {
  return run.marks.some(mark => !mark.done && touches(mark, run.hero, run.tuning.hero.radius));
}

export const LOADOUTS = { 0: [], 2: ['heart', 'ward'], 5: ['heart', 'ward', 'fleet', 'luck', 'quick'] };

export function playFight(name, bot, seed, { tuning, loadout, onTick, entry } = {}) {
  const fight = Object.hasOwn(FIGHTS, name) && FIGHTS[name];
  if (!fight) throw new Error(`Unknown fight ${name}`);
  if (!Object.hasOwn(BOTS, bot)) throw new Error(`Unknown bot ${bot}`);
  const run = fight.setup({ seed, tuning, loadout }, entry), memory = newMemory(seed), inspector = createInspector(run);
  const player = fight.answer && ['careful', 'skilled'].includes(bot) ? run => drillInput(run, fight.answer) : fight.travel ? travel(bot) : BOTS[bot];
  let seconds = 0, duel = 0, given = 0, threat = 0, won = false;
  const blows = new Map();                                 // each blow of the Shadow: did it land
  const told = new Map();                                  // each blow the guardian tells, in order: its move, did it land
  for (let i = 0; i < (fight.limit ?? FIGHT_LIMIT) && run.status !== 'down'; i++) {
    if (i && i % 600 === 0) onTick?.(run.tick);
    const input = player(run, memory);
    let events;
    if (run.status === 'choosing') events = choose(run, input.choose);
    else {
      const elapsed = timeOf(run);
      seconds += elapsed;
      // The King's duel runs from his entrance (run.story.wakeAt), not from the felling of the guardian.
      // (The takings' films are the story's time, not the duel's.)
      if (run.story?.wakeAt != null && !(run.stepName === 'king' && run.enemies.some(e => e.type === 'shadow' && e.state === 'catch' && run.story.taking))) duel += elapsed;
      if (threatOf(run)) threat += elapsed;
      events = step(run, input);
    }
    inspector.look(events);
    for (const event of events) {
      if (event.type === 'hit' || event.type === 'dashHit' || event.type === 'windHit') given++;
      if (event.type === 'strike' && event.enemyType === 'shadow') {
        blows.set(event.cast, blows.get(event.cast) || events.some(e => e.type === 'hurt' && e.cast === event.cast));
      }
      if (event.type === 'tell' && event.enemyType === 'colossus') {
        const phase = event.guardianPhase?.armLost ? 'armless' : event.guardianPhase?.shed ? 'shed' : 'whole';
        told.set(event.cast, { move: event.move, phase, landed: false });
      }
      if (event.type === 'hurt' && event.by === 'colossus' && told.has(event.cast)) told.get(event.cast).landed = true;
    }
    if (fight.win(run, events)) {
      won = true;
      break;
    }
    if (name.startsWith('vigil-king') && run.story.end || name === 'colossus' && run.stepName === 'king') break;
  }
  const guardian = name === 'colossus' ? run.story.guardian : null;
  return { won, seconds, duel, taken: run.stats.hitsTaken, given, counters: run.stats.counters ?? 0, threat: seconds ? threat / seconds : 0,
    ...(told.size ? { guardianBlows: [...told.values()] } : {}),
    ...(guardian ? { partsBroken: Object.values(guardian.parts).filter(p => p.stage === 'broken').length, catches: guardian.catches,
      armDue: guardian.armDue ?? null, armAt: guardian.armLost ? guardian.armAt ?? null : null, kneelAt: guardian.kneelAt ?? null } : {}),
    faults: inspector.faults, seen: inspector.seen, shadowBlows: blows.size, shadowMisses: [...blows.values()].filter(hit => !hit).length, beaten: run.story?.end === 'won', finished: Boolean(run.story?.end), tick: run.tick };
}

export function playLevel(level, bot, seed, onTick) {
  const run = createRun({ level, seed }), inspector = createInspector(run);
  const player = travel(bot), memory = newMemory(seed);
  const beats = Object.fromEntries(LEVELS[level].steps.map(name => [name, 0]));
  const limit = LEVELS[level].prologue ? PROLOGUE_LIMIT : LEVEL_LIMIT;
  let seconds = 0;
  for (let i = 0; i < limit && !win(run); i++) {
    if (i && i % 600 === 0) onTick?.(run.tick);
    const input = player(run, memory);
    if (run.status === 'choosing') {
      inspector.look(choose(run, input.choose));
      continue;
    }
    const elapsed = timeOf(run);
    beats[run.stepName] += elapsed;
    seconds += elapsed;
    inspector.look(step(run, input));
  }
  return { won: win(run), seconds, beats, taken: run.stats.hitsTaken, deaths: run.stats.deaths, faults: inspector.faults, tick: run.tick,
    found: [...run.story.found ?? []] };
}

export const GUARDIAN_MOVES = ['fist', 'sweep', 'stamp', 'smash', 'backhand', 'throw', 'charge'];

/** The guardian's blows per bot: the share of every blow told, how many of each landed, and the longest run of one blow. */
export function guardianBlows(rows) {
  return rows.filter(row => row.runs.some(r => r.guardianBlows)).map(row => {
    const all = row.runs.flatMap(r => r.guardianBlows ?? []), moves = {};
    for (const name of GUARDIAN_MOVES) {
      const of = all.filter(b => b.move === name);
      moves[name] = { told: of.length, landed: of.filter(b => b.landed).length, share: all.length ? of.length / all.length : 0 };
    }
    let longest = 0;
    for (const r of row.runs) {
      let run = 0, last = null;
      for (const { move } of r.guardianBlows ?? []) { run = move === last ? run + 1 : 1; last = move; longest = Math.max(longest, run); }
    }
    const phases = {};
    for (const b of all) (phases[b.phase] ??= {})[b.move] = ((phases[b.phase] ??= {})[b.move] ?? 0) + 1;
    return { name: row.name, bot: row.bot, told: all.length, landed: all.filter(b => b.landed).length, moves, longest, phases };
  });
}

export function limitsOf(scenario, bot, seed, result) {
  const fight = FIGHTS[scenario], limits = [];
  const add = text => limits.push({ scenario, bot, seed, tick: result.tick, text });
  if (fight) {
    if (scenario === 'vigil-king' && (result.duel > 120 || !result.finished)) add(`The King's duel took ${result.duel.toFixed(1)} s from his entrance, or did not finish`);
    // (the run counts the end's scene too: 15.3 s since the crane over the lying statue, END.total 920)
    if (scenario === 'colossus' && bot === 'careful' && (result.seconds < 40 || result.seconds > 74)) add(`Colossus took ${result.seconds.toFixed(1)} seconds`);
    if (scenario === 'colossus' && bot === 'clumsy' && result.seconds > 120) add('Clumsy took more than 120 seconds');
    // Against the King one lost duel is no fault: his band is counted over all seeds (tools/fights.mjs).
    if (bot === 'careful' && !result.won && !fight.shadow && !scenario.startsWith('vigil-king')) add('Careful did not win');
    if (bot === 'careful' && fight.crowd && result.taken > 2) {
      add(`Careful took ${result.taken} hits`);
    }
    // Every blow of the Shadow can be dodged, so the bot that sees them all beats it; the ones that do not look never do.
    if (fight.shadow && bot === 'careful' && !result.beaten && !scenario.startsWith('vigil-king')) add('Careful did not beat the Shadow');
    if (fight.shadow && ['idle', 'masher', 'chaser', 'circler', 'clumsy'].includes(bot) && result.beaten) add(`${bot} beat the Shadow`);
    // A guardian is beaten by those who look; one who mashes never wins and never counters.
    if (fight.guardian && bot === 'masher' && result.won) add('Masher woke the guardian');
    if (fight.guardian && bot === 'masher' && result.counters) add(`Masher countered ${result.counters} times`);
    if (fight.shadow && bot === 'idle' && (!result.shadowBlows || result.shadowMisses)) {
      add(`${result.shadowMisses} of ${result.shadowBlows} Shadow blows missed a stationary hero`);
    }
  } else if (LEVELS[scenario].prologue || bot === 'walker' || bot === 'careful' || bot === 'explorer') {
    if (!result.won) add(`${bot} did not finish`);
    if (LEVELS[scenario].prologue && result.seconds > 420) add(`Prologue took more than seven minutes`);
    // The careful pace counts play: the ending (step `fall`) is cinema with its own bound, so neither hides in the other.
    // 106..266 s: the old 140..300 s (keeper-weapons: three weapons to try, one soldier more in the first wave) less
    // the old ending's 33.7 s.
    const cinema = result.beats?.fall ?? 0, play = result.seconds - cinema;
    if (LEVELS[scenario].prologue && bot === 'careful' && (play < 106 || play > 266)) add(`Prologue took ${play.toFixed(1)} s of play (${result.seconds.toFixed(1)} s in all)`);
    if (LEVELS[scenario].prologue && bot === 'careful' && result.won && (cinema < 40 || cinema > 52)) add(`The ending took ${cinema.toFixed(1)} s (${result.seconds.toFixed(1)} s in all)`);
    const missed = bot === 'explorer' ? (LEVELS[scenario].secretChests ?? []).filter(c => !result.found.includes(c.name)) : [];
    if (missed.length) add(`Explorer missed ${missed.map(c => c.name).join(', ')}`);
  }
  return limits;
}
