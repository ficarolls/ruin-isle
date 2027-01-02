// The story of the isle, on the rules' side (build.md 23-31): one controller, counted in ticks of play and kept in the
// save. The story follows how many fires burn, not where: place lanes only send `light { part }`, and the controller
// gives the memory owed, its art, the hunt, Flick's silence and the end. Skipping a memory gives what playing it gives.
// The scenes themselves (memories, the hunt's hand, the reconciliation) belong to the place lanes; until a place has
// one, its stand-in ends the moment it begins, so every order of the story can be played and tested now.
import * as arsenal from './arsenal.js';
import { levelOf } from './levels/index.js';
import { savedSpeech } from './levels/summit/choice.js';
import { keep as toyKeep, restore as toyRestore } from './toys.js';
// The level of the isle reads only `tale.back`, so the levels never import this file (sim.js calls `talePhase`).

/** The fire of each part gives one power; the power may come before its fire (the spear stands in the meadow). */
export const POWER_OF = { meadow: 'spear', forest: 'flame', cave: 'hammer', shore: 'dawn' };
/** The parts with a fire, in no order: the player chooses the order of the last three. */
export const FIRES = Object.keys(POWER_OF);
/** What memory n teaches: M1 the counter, M2 the plunge, M3 the finish, M4 nothing but knowing. */
export const MEMORY_ART = [null, 'counter', 'plunge', 'finish', null];
export const PHASES = ['shore', 'isle', 'bridge', 'temple', 'over'];
export const HUNTS = ['none', 'pending', 'active', 'done'];
/** Silence after M3 lasts at least this many ticks of play, and until all four powers are held. */
export const QUIET = 90 * 60;
/** After a memory, this many ticks of play with no banter: the memory's mood stays a moment. */
export const CALM = 8 * 60;
/**
 * Help after defeats: offered after the fourth defeat in a row at one guardian, refused: after three more. It is taken
 * by holding the power key for a second, like every choice of the story, so a tap for the Dawn never takes it.
 */
export const HELP = { first: 4, again: 3, open: 600, hold: 60 };
/** Where the hero stands again after a defeat: the fight's entrance, else the last anchor of the part he passed. */
const ANCHOR_REACH = 4;

/** A new tale: the shore before Flick has jumped into the lantern. */
export const newTale = () => ({
  phase: 'shore', memory: null, hunt: 'none', huntFrom: null, quietUntil: null, mended: false, over: false,
  clock: 0, fights: {}, offer: null, entry: null, anchor: null, back: null, held: 0, restart: false
});

/** The run's tale; a run that starts in the yard, a playground of the lab, has the island open from the start. */
export const taleOf = run => run.tale ??= { ...newTale(), phase: run.part === 'yard' ? 'isle' : 'shore' };
/** Memories played or skipped: one a fire, less the one still owed. */
export const memoriesDone = run => (run.lit?.length ?? 0) - (taleOf(run).memory ? 1 : 0);
/** Whether Flick keeps silent now: from the end of M3 until the reconciliation. */
// A part's film (the meadow's first fire, `run.film`) is silent too: no banter over it.
/**
 * The one filter of lines, by reason, strictest first: 'quiet' (from the end of M3 until the mend: nothing of Flick at
 * all; what was queued before stays), 'hunt' (the hand's hunt: banter dropped, story lines said), 'film' (a film or a
 * memory: banter dropped), 'calm' (8 s after a memory: banter waits, then is said), or null. src/app/talk.js applies it where lines are queued and shown.
 */
export function hushOf(run) {
  const tale = taleOf(run);
  if (tale.quietUntil !== null && !tale.mended) return 'quiet';
  if (tale.hunt === 'active') return 'hunt';
  if (run.film) return 'film';
  // Back from a memory: about 8 s with no banter (it waits; story lines and warnings are said).
  return tale.backAt != null && tale.clock - tale.backAt < CALM ? 'calm' : null;
}
export const silent = run => hushOf(run) !== null;
const allPowers = run => arsenal.TAVI_POWERS.every(name => run.powers?.[name]);

/** Flick has jumped into the lantern: the island is open. */
export function found(run, events = []) {
  const tale = taleOf(run);
  if (tale.phase !== 'shore') return false;
  tale.phase = 'isle';
  events.push({ type: 'save', why: 'found' });
  return true;
}

/** A power won back (the spear from the court, the hammer, ...). It stays won: a defeat never takes it. */
export function win(run, name, events = []) {
  if (!run.powers || !arsenal.TAVI_POWERS.includes(name) || run.powers[name]) return false;
  run.powers[name] = true;
  events.push({ type: 'power', name, won: true }, { type: 'save', why: 'power' });
  return true;
}

/** Whether the bowl of `part` takes fire now: the third waits until the hunt is over ("Not while he's looking."). */
export function mayLight(run, part) {
  const tale = taleOf(run);
  if (!FIRES.includes(part) || run.lit?.includes(part) || tale.memory || tale.phase === 'shore') return false;
  // The meadow's fire is always the first: the other three in any order (story.md).
  if (!run.lit?.length && part !== 'meadow') return false;
  return !(run.lit.length === 2 && tale.hunt !== 'done');
}

/** A fire is lit: Tavi grows, its power is his, the memory of its count is owed and saved at once (build.md 24). */
function light(run, part, events) {
  const tale = taleOf(run);
  if (!mayLight(run, part)) {
    if (run.lit?.length === 2 && tale.hunt !== 'done' && !run.lit.includes(part)) events.push({ type: 'say', line: 'notWhileLooking' });
    return;
  }
  arsenal.grow(run, part, events);
  if (!run.powers[POWER_OF[part]]) win(run, POWER_OF[part], events);
  (run.parts[part] ??= { step: null, stepTick: 0, story: {}, gates: {}, anchor: null, done: false }).done = true;
  tale.memory = run.lit.length;
  events.push({ type: 'memory', n: tale.memory, part }, { type: 'save', why: 'light' });
}

/** The memory owed is over, played or skipped: the same art, the same story after it. */
export function endMemory(run, events = [], { skipped = false } = {}) {
  const tale = taleOf(run), n = tale.memory;
  if (!n) return false;
  tale.memory = null;
  tale.backAt = tale.clock;
  const art = MEMORY_ART[n];
  if (art) {
    run.arts[art] = true;
    events.push({ type: 'art', name: art, skipped });
  }
  if (n === 2) {
    tale.hunt = 'pending';
    tale.huntFrom = run.lit[1];
  }
  if (n === 3) {
    // He says who he is, then he is quiet: the exchange is queued before the silence, so it is never filtered.
    events.push({ type: 'say', line: 'm3Tavi', always: true });
    tale.quietUntil = tale.clock + QUIET;
    events.push({ type: 'quiet', on: true });
  }
  if (n === 4) tale.phase = 'bridge';
  events.push({ type: 'save', why: 'memory' });
  return true;
}

/** The hunt reached the Hearth, or its lane says it is over. */
export function endHunt(run, events = []) {
  const tale = taleOf(run);
  if (tale.hunt !== 'active') return false;
  tale.hunt = 'done';
  // Its closing words (the King's, Tavi's, Flick's) go first: the same calm as after a memory.
  tale.backAt = tale.clock;
  events.push({ type: 'hunt', state: 'done' }, { type: 'save', why: 'hunt' });
  return true;
}

/** The end: the sixth sky stays, the powers come back, borrowed from the four places (build.md 31). */
export function finish(run, events = []) {
  const tale = taleOf(run);
  if (tale.over) return false;
  Object.assign(tale, { over: true, phase: 'over', memory: null, quietUntil: null, mended: true, offer: null });
  run.powers ??= {};
  for (const name of arsenal.TAVI_POWERS) run.powers[name] = true;
  events.push({ type: 'save', why: 'over' });
  return true;
}

/** The temple is entered: the last part of the story. */
export function enterTemple(run, events = []) {
  const tale = taleOf(run);
  if (tale.phase !== 'bridge') return false;
  tale.phase = 'temple';
  events.push({ type: 'save', why: 'temple' });
  return true;
}

/** The guardian fight the hero is in now: a guardian of this part that is not awake yet. */
export const fightNow = run => run.enemies?.find(e => e.guardian && e.state !== 'awake' && e.state !== 'asleep' && e.state !== 'sleep') ?? null;

/** Help counts for the fight it was taken for only: it is on while that guardian fights, off elsewhere. */
function helpFor(run, guard) {
  const on = !!run.tale.fights[guard]?.help;
  if (run.help === on) return;
  run.help = on;
  const { hero } = run, max = arsenal.heartsOf(run, on);
  hero.hearts = on ? hero.hearts + (max - hero.maxHearts) : Math.min(hero.hearts, max);
  hero.maxHearts = max;
}

/** Flick's offer of help is answered: yes gives two hearts and a wider counter until that fight is won. */
export function answerHelp(run, yes, events = []) {
  const tale = taleOf(run), offer = tale.offer;
  if (!offer) return false;
  tale.offer = null;
  const fight = tale.fights[offer.guard] ??= { defeats: 0, offerAt: HELP.first, help: false };
  if (yes) {
    fight.help = true;
    helpFor(run, offer.guard);
    events.push({ type: 'help', guard: offer.guard, on: true });
  } else {
    fight.offerAt = fight.defeats + HELP.again;
    events.push({ type: 'help', guard: offer.guard, on: false });
  }
  events.push({ type: 'save', why: 'help' });
  return true;
}

/** A defeat: the book's page is the level's business; here the fight counts it and may offer help. */
function defeated(run, events) {
  const tale = taleOf(run), foe = fightNow(run);
  if (!foe) return;
  const fight = tale.fights[foe.guard] ??= { defeats: 0, offerAt: HELP.first, help: false };
  fight.defeats++;
  if (!fight.help && fight.defeats >= fight.offerAt && !tale.offer) {
    tale.offer = { guard: foe.guard, until: tale.clock + HELP.open };
    tale.held = 0;
    events.push({ type: 'offerHelp', guard: foe.guard, quiet: silent(run) });
  }
}

/** A guardian woke: the fight is won. Help ends and leaves no mark; the numbers hear how it went. */
function won(run, guard, events) {
  const tale = taleOf(run), fight = tale.fights[guard];
  events.push({ type: 'fightWon', guard, tries: (fight?.defeats ?? 0) + 1, help: !!fight?.help });
  delete tale.fights[guard];
  if (tale.offer?.guard === guard) tale.offer = null;
  tale.entry = null;
  helpFor(run, guard);
  events.push({ type: 'save', why: 'guardian' });
}

/**
 * Where the hero stands again after a defeat, kept in `tale.back` for the level's `start` to read: the entrance of the
 * fight he lost, else the last anchor of the part he passed. Null: the part's own anchor.
 */
function resolveBack(tale) {
  tale.back = tale.entry ?? tale.anchor ?? null;
}

/** The last anchor of the part the hero came near: a place gives its anchors with `anchors(part)`, else its one. */
function passAnchors(run) {
  const level = levelOf(run), { hero } = run;
  const list = level.anchors?.(run.part) ?? (level.anchor?.(run.part) ? [level.anchor(run.part)] : []);
  for (const a of list) {
    if (Math.hypot(hero.x - a.x, hero.z - a.z) > ANCHOR_REACH || hero.air) continue;
    const last = run.tale.anchor;
    if (last?.part === run.part && last.x === a.x && last.z === a.z) return;
    run.tale.anchor = { part: run.part, x: a.x, z: a.z, y: a.y, fx: a.fx ?? 0, fz: a.fz ?? -1 };
    return;
  }
}

/**
 * The story step, after the parts (build.md, the step): reads this tick's events and moves the tale. Runs in play only.
 * Holding the power key takes help while it is offered.
 */
export function talePhase(run, events) {
  const tale = taleOf(run);
  if (run.status === 'play') tale.clock++;
  // A memory owed since an earlier tick (a fire lit now waits one tick, so a reload in between can be tested).
  const owed = tale.memory;
  const seen = events.slice();
  for (const e of seen) {
    switch (e.type) {
      case 'light': light(run, e.part, events); break;
      case 'down': defeated(run, events); break;
      case 'awake': won(run, e.name, events); break;
      case 'guardian':
        // The entrance of a fight: where the hero stood when it began; a retry starts there.
        // The safe place, never a point in the air or on something that moves (build.md 6).
        if (!tale.entry && run.hero.safe) tale.entry = { part: run.part, ...run.hero.safe, fx: run.hero.fx ?? 0, fz: run.hero.fz ?? -1 };
        helpFor(run, e.name);
        break;
      case 'part':
        // The hunt is owed after M2 and begins when the hero leaves the part of the second fire, in any way.
        if (tale.hunt === 'pending' && e.from === tale.huntFrom) startHunt(run, events);
        // A fight not finished is forgotten when the hero leaves its part (build.md 3); its help waits for its return.
        if (tale.entry?.part === e.from) { tale.entry = null; tale.offer = null; helpFor(run, null); }
        break;
    }
  }
  // A reload in the hunt: it starts again at its start (its lane puts the hand back at the exit).
  if (tale.restart) {
    tale.restart = false;
    if (tale.hunt === 'active') events.push({ type: 'hunt', state: 'active', from: tale.huntFrom, air: !!run.hero.air, again: true });
  }
  // The hero left the part before the memory ended (a reload, a skip far away): the hunt begins at once.
  if (tale.hunt === 'pending' && run.part !== tale.huntFrom) startHunt(run, events);
  // The stand-in of the hunt: it is over when the hero stands in the Hearth.
  if (tale.hunt === 'active' && run.part === 'hearth' && !run.hero.air && !levelOf(run).hunt) endHunt(run, events);
  // The memory owed: a place without its scene (by number: `level.memory[n]`) ends it as a skip would; a scene the
  // controller begins itself (`begin`) starts once the hero stands calm in the part of that fire (memory 1 is begun by
  // the meadow's own film).
  const scene = owed && tale.memory === owed ? levelOf(run).memory?.[owed] : null;
  if (owed && tale.memory === owed && !scene) endMemory(run, events, { skipped: true });
  else if (scene?.begin && !run.memoryBack && mayBeginMemory(run, owed)) scene.begin(run, events);
  if (tale.offer) {
    tale.held = run.buttons?.powerHeld ? tale.held + 1 : 0;
    if (tale.held >= HELP.hold) answerHelp(run, true, events);
    else if (tale.clock >= tale.offer.until) answerHelp(run, false, events);
  }
  // Only a silence that began (M3 set its end): a null end would pass the clock's comparison.
  // Never inside a film (the shore's Dawn may be the fourth power: the mend comes once, after its scene).
  if (silent(run) && !run.film && tale.quietUntil !== null && allPowers(run) && tale.clock >= tale.quietUntil) {
    tale.mended = true;
    tale.quietUntil = null;
    events.push({ type: 'quiet', on: false }, { type: 'say', line: 'mend' }, { type: 'save', why: 'mend' });
  }
  passAnchors(run);
  resolveBack(tale);
}

/**
 * Whether the memory owed may begin now: the hero stands, in play, on firm ground in the part of that fire, with no
 * film and no fight running (a guardian not yet awake; a healed one may lie by its bowl). It starts then, in the same tick.
 */
function mayBeginMemory(run, n) {
  const { hero } = run;
  return run.status === 'play' && !run.film && run.part === run.lit?.[n - 1] && !hero.air && hero.state === 'move' &&
    !!hero.safe && !run.enemies.some(e => e.guardian && e.state !== 'awake');
}

/** The hunt begins (build.md 27): on leaving the part of the second fire, or at its line on the way back (src/hunt.js). */
export function beginHunt(run, events) {
  if (taleOf(run).hunt !== 'pending') return false;
  startHunt(run, events);
  return true;
}

function startHunt(run, events) {
  const tale = run.tale;
  tale.hunt = 'active';
  events.push({ type: 'hunt', state: 'active', from: tale.huntFrom, air: !!run.hero.air });
}

/** A tale read from a save: whole and clean, or null. */
export function readTale(value, lit) {
  if (!value || typeof value !== 'object') return null;
  const tale = newTale();
  const { phase, memory, hunt, huntFrom, quietUntil, mended, over, clock, fights } = value;
  if (!PHASES.includes(phase) || !HUNTS.includes(hunt) || !Number.isInteger(clock) || clock < 0) return null;
  if (memory !== null && memory !== lit.length) return null;
  if (quietUntil !== null && !Number.isInteger(quietUntil)) return null;
  const done = lit.length - (memory ? 1 : 0);
  // The hunt and the silence follow the memories; the third fire waits for the end of the hunt.
  if (done < 2 ? hunt !== 'none' : hunt === 'none') return null;
  if (lit.length >= 3 && hunt !== 'done') return null;
  if (hunt !== 'none' && huntFrom !== lit[1]) return null;
  if (done < 3 ? quietUntil !== null || mended : quietUntil === null && !mended) return null;
  if (phase === 'shore' && lit.length) return null;
  if ((phase === 'bridge' || phase === 'temple') && done < 4) return null;
  if (!!over !== (phase === 'over')) return null;
  if (!fights || typeof fights !== 'object' || Array.isArray(fights)) return null;
  for (const [guard, f] of Object.entries(fights)) {
    if (!f || !Number.isInteger(f.defeats) || f.defeats < 0 || !Number.isInteger(f.offerAt) || typeof f.help !== 'boolean') return null;
    tale.fights[guard] = { defeats: f.defeats, offerAt: f.offerAt, help: f.help };
  }
  Object.assign(tale, { phase, memory, hunt, huntFrom: huntFrom ?? null, quietUntil, mended: !!mended, over: !!over, clock });
  return tale;
}

/** What a save keeps of the tale: all but the moment (an open offer, the fight's entrance, the last anchor passed). */
export function keepTale(run) {
  const { phase, memory, hunt, huntFrom, quietUntil, mended, over, clock, fights } = run.tale ?? newTale();
  return { phase, memory, hunt, huntFrom, quietUntil, mended, over, clock, fights: structuredClone(fights) };
}

// ---- The save of the isle, version 2 (build.md 29, island-save spec) ----------------------------------------------
// What lasts, from the contracts: the part and each part's step, anchor and fire; powers, fires in order, arts, gifts,
// the world's lasting breaks, the folk and Nib, the tale with its fights. Checked as a whole: a save whose powers, fires
// or memories contradict each other is no save. Hearts are not kept: a loaded hero stands at the anchor with all of them.

/** The folk of the isle and the part whose fire wakes each; Nib sits in every part and wakes with none. */
export const FOLK = { odd: 'meadow', pip: 'forest', dorn: 'cave', mirel: 'shore', nib: null };
export const FOLK_STATES = ['asleep', 'awake', 'helped', 'gone'];
export const newFriends = () => Object.fromEntries(Object.keys(FOLK).map(name => [name, 'asleep']));

// A support is a thing's number or a living board's name (Old Antler's back).
const isSupport = id => Number.isInteger(id) || typeof id === 'string' && /^[a-z][a-z0-9-]{0,31}$/.test(id);
const isPoint = p => p && ['x', 'z', 'y'].every(k => Number.isFinite(p[k])) && isSupport(p.support ?? 0);
const isBool = v => typeof v === 'boolean';

/** The rules' part of a save of the isle. */
export function keepIsle(run, { prettierOwed } = {}) {
  const parts = {};
  for (const [name, part] of Object.entries(run.parts ?? {})) {
    // The current part's story and gates live in the run itself.
    const here = name === run.part;
    parts[name] = { step: (here ? run.stepName : part.step) ?? null, anchor: part.anchor && { ...part.anchor }, done: !!part.done,
      story: structuredClone((here ? run.story : part.story) ?? {}), gates: structuredClone((here ? run.gates : part.gates) ?? {}) };
  }
  // Saved in a memory: it is kept as owed, not as half played; the save stands where the hero left for it, in the
  // part he left (the meadow for memory 1, the part of the second fire for memory 2).
  let part = run.part;
  if (parts.summit) {
    const p = parts.summit, { n, nib, met = [], introduced = false } = p.story;
    p.anchor = null;
    p.gates = {};
    const speech = savedSpeech(p.step, p.story, prettierOwed);
    p.story = { n, nib, met, introduced, offer: Math.max(0, (run.tale.offer?.until ?? 0) - run.tale.clock) };
    if (speech) p.story.speech = speech;
    part = 'hearth';
  }
  const back = run.memoryBack, from = back?.part ?? 'meadow';
  if (run.part === 'terrace' && parts[from]) {
    part = from;
    if (back) parts[from].anchor = { x: back.x, z: back.z, y: back.y, support: back.support ?? 0 };
  }
  return {
    v: 2, level: 'isle', seed: run.seed, part, parts,
    powers: { ...run.powers }, lit: [...run.lit], arts: { ...run.arts }, cards: [...run.cards],
    world: toyKeep(run), friends: { ...(run.friends ?? newFriends()) }, tale: keepTale(run),
    ...(run.taught?.reopen ? { taught: { reopen: true } } : {}),
    ...(run.lost ? { lost: structuredClone(run.lost) } : {})
  };
}

/**
 * A save of the isle read back: whole and clean, or null. `parts`: the parts the isle has; `stand`: those one can stand
 * in when loaded (built, with an anchor); `cards`: the ids of all gifts; `needs`: gift id -> the power it needs.
 */
export function readIsle(value, { parts, stand = parts, cards, needs = {} }) {
  if (!value || typeof value !== 'object' || Array.isArray(value) || value.v !== 2 || value.level !== 'isle') return null;
  const { seed, part, powers, lit, arts, world, friends } = value;
  if (!Number.isInteger(seed) || seed < 0 || seed > 0xffffffff || !stand.includes(part)) return null;
  if (!Array.isArray(value.cards) || new Set(value.cards).size !== value.cards.length || value.cards.some(id => !cards.includes(id))) return null;
  // Powers, fires and arts agree: a lit fire's power is held, the arts follow the memories done.
  if (!powers || !arsenal.TAVI_POWERS.every(name => isBool(powers[name]))) return null;
  if (!Array.isArray(lit) || new Set(lit).size !== lit.length || lit.length > 4 || lit.some(p => !FIRES.includes(p))) return null;
  if (lit.some(p => !powers[POWER_OF[p]])) return null;
  if (!arts || !arsenal.ARTS.every(name => isBool(arts[name]))) return null;
  const tale = readTale(value.tale, lit);
  if (!tale) return null;
  const done = lit.length - (tale.memory ? 1 : 0);
  if (arsenal.ARTS.some((name, i) => arts[name] !== done > i)) return null;
  if (tale.over && !arsenal.TAVI_POWERS.every(name => powers[name])) return null;
  const kept = {};
  if (!value.parts || typeof value.parts !== 'object') return null;
  for (const [name, p] of Object.entries(value.parts)) {
    if (!parts.includes(name) || !p || typeof p !== 'object') return null;
    if (p.step !== null && typeof p.step !== 'string' || !isBool(p.done) || p.anchor !== null && !isPoint(p.anchor)) return null;
    if (FIRES.includes(name) && p.done !== lit.includes(name)) return null;
    // What the place remembers (chests, gates): plain data, small; the place checks its meaning when it sets up.
    const plain = v => v === undefined || v !== null && typeof v === 'object' && !Array.isArray(v) && JSON.stringify(v).length < 8192;
    if (!plain(p.story) || !plain(p.gates)) return null;
    kept[name] = { step: p.step, anchor: p.anchor && { x: p.anchor.x, z: p.anchor.z, y: p.anchor.y, support: p.anchor.support ?? 0 }, done: p.done,
      story: structuredClone(p.story ?? {}), gates: structuredClone(p.gates ?? {}) };
  }
  if (lit.some(p => !kept[p]?.done)) return null;
  if (lit.length && lit[0] !== 'meadow') return null;
  if (tale.over && done < 4) return null;
  if (!world || typeof world !== 'object' || Array.isArray(world)) return null;
  const ids = list => list === undefined || Array.isArray(list) && list.every(Number.isInteger);
  if (!ids(world.broken) || !ids(world.charred)) return null;
  if (world.fallen !== undefined && (!world.fallen || typeof world.fallen !== 'object' || Array.isArray(world.fallen) ||
    Object.entries(world.fallen).some(([id, d]) => !/^\d+$/.test(id) || !Number.isInteger(d) || d < 0 || d > 15))) return null;
  // A power gift needs its power.
  if (value.cards.some(id => needs[id] && !powers[needs[id]])) return null;
  if (!friends || typeof friends !== 'object') return null;
  const folk = newFriends();
  for (const [name, state] of Object.entries(friends)) {
    if (!(name in FOLK) || !FOLK_STATES.includes(state)) return null;
    // Nobody wakes before the fire of his part.
    if (FOLK[name] && state !== 'asleep' && !lit.includes(FOLK[name])) return null;
    folk[name] = state;
  }
  return {
    v: 2, level: 'isle', seed, part, parts: kept, powers: { ...powers }, lit: [...lit], arts: { ...arts },
    cards: [...value.cards], world: { fallen: world.fallen ?? {}, broken: world.broken ?? [], charred: world.charred ?? [] },
    friends: folk, tale,
    ...(value.taught?.reopen === true ? { taught: { reopen: true } } : {}),
    ...readLost(value.lost, parts)
  };
}

function readLost(data, parts) {
  if (!data || !Number.isSafeInteger(data.ticks) || data.ticks < 0 ||
      data.best !== null && (!Number.isFinite(data.best) || data.best < 0) ||
      data.goal !== null && (typeof data.goal !== 'string' || data.goal.length > 80)) return {};
  const count = {};
  for (const part of parts) {
    const n = data.count?.[part];
    if (Number.isInteger(n) && n >= 0 && n <= 3) count[part] = n;
  }
  return { lost: { goal: data.goal, best: data.best, ticks: data.ticks, count } };
}

/** A new run of the isle: its tale and its folk are there from the start, so reading them changes nothing. */
export function initIsle(run) {
  taleOf(run);
  run.friends ??= newFriends();
}

/** A loaded isle: called by `createRun` before the hero is placed, so he stands at the anchor of his part. */
export function restoreIsle(run, saved) {
  run.part = saved.part;
  // The world first: an anchor may stand on a felled tree.
  toyRestore(run, saved.world);
  for (const [name, p] of Object.entries(saved.parts)) {
    run.parts[name] = { ...(run.parts[name] ?? {}), step: p.step, stepTick: 0, anchor: null, done: p.done, story: p.story, gates: p.gates };
  }
  // The current part's story and gates live in the run itself.
  const here = run.parts[run.part];
  run.stepName = here.step ?? run.stepName;
  run.story = here.story ?? {};
  run.gates = here.gates ?? {};
  Object.assign(here, { story: null, gates: null });
  // A kept anchor stands again only on what still holds it, fixed for good (build.md 6). Last, for what holds it may
  // itself come out of a part's story: Old Antler lies where the forest remembers him.
  for (const [name, { anchor: a }] of Object.entries(saved.parts)) {
    const level = levelOf(run), under = a && level.floor?.(a.x, a.z, a.y, run);
    if (under && Math.abs(under.y - a.y) < 1e-6 && level.fixedSupport?.(under.id, run)) run.parts[name].anchor = a;
  }
  run.powers = { ...saved.powers };
  run.lit = [...saved.lit];
  run.arts = { ...saved.arts };
  run.friends = { ...saved.friends };
  if (saved.taught) run.taught = { ...saved.taught };
  if (saved.lost) run.lost = structuredClone(saved.lost);
  run.tale = { ...newTale(), ...structuredClone(saved.tale) };
  // Help taken stays until its fight is won; it is on again when that fight begins again.
  run.help = false;
  // The hunt survives a reload and starts again at its start.
  run.tale.restart = run.tale.hunt === 'active';
}
