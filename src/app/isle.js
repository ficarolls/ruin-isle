// The page's side of the isle's talk and memory: what Flick notices and says, the card of a fall, the Book of Falls,
// the map drawn in as Tavi goes, the lessons taught once, and the save of version 2, written at every lasting change,
// at most once a second, and when the page hides. The rules know none of this (src/story.js is their side).
import { LINES, VOICES } from './words.js';
import { HOLD_TICKS, beat, gifts, warning } from '../levels/summit/choice.js';
import { open as bridgeOpen } from '../levels/summit/route.js';
import { atColdBowl } from './screens.js';
import { keepIsle, silent, hushOf, memoriesDone, QUIET } from '../story.js';
import { LOOSE, PAGES, createFallWatch, pageById, record } from './book.js';
import { keepMap, see } from './map.js';
import { createTalk, exchangeOf } from './talk.js';
import { ISLE_LESSONS, clearIsleSave, emptyIsle, readIsleSave, writeIsleSave } from './save.js';
import { LEVELS, isIsle } from '../levels/index.js';
import { readCheckpoint } from '../sim.js';

// A checked v2 still names the Hearth while the player is in the temple.
// Restored lines speak first, even when they belong to the preceding shot.
export function summitSpeakers({ game, owed = [] }) {
  if (game?.part !== 'hearth') return [];
  const step = game.parts.summit?.step;
  if (!step && !bridgeOpen(game)) return [];
  const lines = [...owed];
  const question = game.friends.pip === 'helped' ? 'dawnWho' : 'dawnWhoHalden';
  switch (step) {
    case undefined: case 'camp': lines.push('mend', 'bridgeMe'); break;
    case 'king': case 'wave2': lines.push('kingDown'); break;
    case 'lantern': case 'crown': lines.push('lanternBye', 'orrinWarm'); break;
    case 'ascent': lines.push('teacherAgain'); break;
    case 'halden': lines.push('teacherAgain', 'crownHold'); break;
    case 'let': lines.push('crownHold', 'letCloak'); break;
    case 'dawn': lines.push('dawnFunny', question); break;
    case 'epilogue': lines.push(question, 'dawnAgain'); break;
  }
  return [...new Set(lines.flatMap(exchangeOf).map(line => VOICES[line.who]).filter(Boolean))];
}

// One instruction for the banner, the thumb and its accessible name. A held
// button without a counting press (after a gift, skip or pause) needs releasing.
export function summitPrompt(run, device, held) {
  const step = beat(run);
  if (warning(run)) return { text: LINES.bridgeLast.text };
  if (step === 'credits') return { text: 'Ruin Isle' };
  const gift = step === 'let' && gifts[run.story.n];
  if (step !== 'lantern' && !gift) return null;
  const key = device === 'touch' ? '' : device === 'pad' ? ' RB' : ' F';
  const ticks = run.buffer.holdTicks ?? 0;
  if (held && !ticks) {
    return { action: 'Release', text: `Release${key} · ${gift || 'Lantern'} next` };
  }
  const what = gift ? `Return ${gift}` : 'Open lantern';
  return { action: 'Hold', text: `Hold${key} 1s · ${what}`, progress: ticks / HOLD_TICKS };
}

/** How long the card of a fall stays: it lands a quarter second after the fall and is gone before 3 s. */
export const CARD = { in: .25, out: 2.6 };
const withoutLantern = new Set(['crown', 'ascent', 'halden', 'let', 'dawn', 'epilogue', 'credits']);
const returned = ['crownHold', ...gifts.map(gift => 'let' + gift), 'letCloak'];
const skippedLines = {
  crown: new Set(['lanternOpen', 'lanternWait', 'lanternBye', 'orrinWarm', 'orrinDone', 'orrinLong']),
  cloak: new Set(returned),
  dawn: new Set([...returned, 'dawnFunny', 'dawnLantern']),
  epilogue: new Set(['dawnWho', 'dawnWhoHalden', 'dawnTurns', 'dawnAgain', 'dawnPrettier'])
};
// Each row starts with the event id, followed by the other lines it queues.
function restoredOpening(run, owed, step) {
  let rows;
  switch (step) {
    case 'lantern':
      // The old wait covers the opening only. A fresh 30s wait still reminds.
      rows = [['lanternOpen', 'lanternWait']];
      break;
    case 'crown':
      rows = [['lanternBye'], ['orrinWarm', 'orrinDone', 'orrinLong']];
      break;
    case 'let':
      rows = run.story.n === 4 ? [['letCloak']] : !run.story.n ? [['crownHold']] : [];
      break;
    case 'dawn':
      rows = [['dawnFunny', 'dawnLantern']];
      break;
    case 'epilogue':
      rows = [[run.friends.pip === 'helped' ? 'dawnWho' : 'dawnWhoHalden', 'dawnTurns'],
        ['dawnAgain', 'dawnPrettier']];
      break;
    default: return null;
  }
  const last = rows.findLastIndex(group => group.some(name => owed.includes(name)));
  if (last < 0) return null;
  return { step, skip: new Set(rows.slice(0, last + 1).map(group => group[0])) };
}
const flickAway = run => withoutLantern.has(beat(run));
const noLessons = new Set(['let', 'dawn', 'epilogue', 'credits']);
const returningGifts = run => run && noLessons.has(beat(run));
const IDLE = 20, HIGH = 30, SEE_EVERY = 20, WRITE_GAP = 1;
/** Minutes of play since the game began: the tale counts its ticks, also across reloads. */
const minutesOf = run => Math.floor((run.tale?.clock ?? 0) / 3600);

/**
 * `storage()`: where the save goes, or null to keep it in memory only (debug links); `settings()`: the player's
 * settings; `ui`: the page's elements by id; `cue(event)`: a sound.
 */
export function createIsle({ ui, storage, settings, cue = () => {}, report = () => {}, captions = null }) {
  let save = storage() ? readIsleSave(storage()) : emptyIsle();
  // The page's captions show what the talk chooses (captions.js is the one place that shows a line).
  let talk = createTalk({ rate: () => settings().flick, said: save.flick, captions });
  let watch = createFallWatch(), dirty = false, wroteAt = -Infinity, card = null, still = 0, highIn = new Set();
  let pots = 0, cloakAt = null, glided = false, awakeIds = new Set(), quiet = false, preloaded = false, current = null, cardToken = 0;
  // Lessons wait in turn; each goes when its move is done (flame, which has no move of its own, after a while).
  let pending = [], shownSince = 0, lastHeard = '', shownLesson = null, shownFrom = 0;
  const SHOWN_LONG = 360;
  const taught = new Set(save.lessons);
  // The clock of play: lines and the card count only while the game runs, so a pause never eats a story line.
  let clock = 0;
  const now = () => clock;

  const write = () => {
    dirty = false;
    wroteAt = now();
    // Continue can start the same checkpoint twice (menu backdrop, then play).
    // Replace its lines only when writing a new snapshot, never on reading one.
    const lines = owed();
    // A line can have ended during hit-stop or the last frame of its
    // reading allowance. Only round it up for Continue if it will replay.
    const game = current && isIsle(current.level) && !LEVELS[current.level].lab
      ? keepIsle(current, { prettierOwed: lines.includes('teacherPrettier') }) : null;
    // A snapshot that would not read back never takes the place of the last good one: Continue goes there.
    if (!game) save.owed = lines;
    else if (readCheckpoint(JSON.parse(JSON.stringify(game)))) Object.assign(save, { game, owed: lines });
    const where = storage();
    if (!where) return;
    writeIsleSave(where, { game: save.game, book: save.book, map: keepMap(save.map), lessons: [...taught], flick: talk.said, owed: save.owed });
  };
  const learn = name => { if (!taught.has(name)) { taught.add(name); mark(); } pending = pending.filter(n => n !== name); };
  const teach = name => { if (ISLE_LESSONS.includes(name) && !taught.has(name) && !pending.includes(name)) pending.push(name); };
  const announce = text => { if (ui.live) ui.live.textContent = text; };
  const mark = () => { dirty = true; };

  /** A fight is near: a foe awake within 15 m. Banter keeps quiet then. */
  const fighting = run => run.enemies.some(e => e.hp > 0 && e.state !== 'awake' && Math.hypot(e.x - run.hero.x, e.z - run.hero.z) < 15);
  const context = run => ({
    fight: fighting(run), hush: hushOf(run), memories: memoriesDone(run), mended: !!run.tale?.mended, over: !!run.tale?.over
  });
  // Banter that came in the calm after a memory waits for its end (the last two, in order), then is said.
  let waiting = [], held = [], reveal = [];
  let restoredCue;
  // Only the last exchange is consumed on its voice cue. Ordinary dialogue
  // keeps the current subtitle on Continue as before.
  function owed() {
    const ids = talk.owed();
    const line = talk.current;
    if (line && line.who === 'flick' && hushOf(current) === 'quiet' &&
        ids[0] === line.id && lastHeard === `${line.who}|${line.text}`) ids.shift();
    return [...ids, ...reveal];
  }
  // The pause is part of the play clock. Both its origin and the unspoken
  // suffix survive Continue in the existing quietUntil and owed fields.
  const pause = run => run.tale.clock < run.tale.quietUntil - QUIET + 180;
  function filterQuiet(run) {
    const silentNow = hushOf(run) === 'quiet';
    const away = flickAway(run);
    talk.silence(silentNow, away, beat(run) === 'lantern');
    if (!silentNow && !away) return;
    waiting.length = 0;
    for (const e of held) talk.say(e.line, now());
    held.length = 0;
  }
  function notice(name, run) {
    if (hushOf(run) === 'calm') { waiting = [...waiting.filter(n => n !== name), name].slice(-2); return 'busy'; }
    const said = talk.notice(name, now(), context(run));
    // Silent, Flick's lantern trembles instead (fires-story: silence).
    if (said === 'quiet') ui.game?.style.setProperty('--tremble', String(now()));
    return said;
  }

  function showCard(id, run) {
    const page = pageById(id) ?? LOOSE;
    // A new fall while the last card still shows: that card goes, this one lands afresh.
    card = { id, at: now(), token: ++cardToken };
    ui['fall-card'].hidden = true;
    ui['fall-art'].src = `./falls/${page.id}.webp`;
    ui['fall-name'].textContent = page.name;
    // In the silence after M3 the card has no line: the picture and the name only. The player shall miss him.
    const mute = flickAway(run) || ['quiet', 'film'].includes(hushOf(run));
    ui['fall-line'].textContent = mute ? '' : page.line;
    ui['fall-line'].hidden = mute;
    ui['fall-card'].dataset.tilt = String((card.at * 7 % 1) * 2 - 1);
    ui['fall-card'].classList.remove('in');
    announce(page.name);
  }

  function preload() {
    if (preloaded) return;
    preloaded = true;
    // Ahead of the first fall, never holding the way back: the pictures come in the background.
    for (const page of [...PAGES, LOOSE]) { const img = new Image(); img.decoding = 'async'; img.src = `./falls/${page.id}.webp`; }
  }

  return {
    get save() { return save; },
    get book() { return save.book; },
    get map() { return save.map; },
    /** The game to continue, or null. */
    get game() { return save.game; },
    /** A run of the isle begins: nothing of the last one waits to be said. */
    start(run) {
      current = run;
      watch = createFallWatch();
      talk.clear({ story: false });
      waiting = []; held = []; reveal = []; lastHeard = '';
      filterQuiet(run);
      card = null;
      ui['fall-card'].hidden = true;
      pots = 0; cloakAt = null; glided = false; awakeIds = new Set(run.enemies.filter(e => e.hp > 0 && !e.guardian).map(e => e.id)); still = 0; highIn = new Set(); pending = [];
      // A lab level (the yard) keeps nothing, not even in memory.
      if (!LEVELS[run.level]?.lab) save.game ??= keepIsle(run);
      // What was won but not yet tried is taught again after a reload.
      for (const [name, has] of [...Object.entries(run.powers ?? {}), ...Object.entries(run.arts ?? {})]) if (has) teach(name);
      // Story lines owed when the page closed are said again (Flick's revelation, the reconciliation).
      // A restored film begins at age zero. Its opening say is already
      // covered by the saved suffix, including a lone answer without Orrin.
      restoredCue = restoredOpening(run, save.owed ?? [], beat(run));
      for (const id of save.owed ?? []) {
        if (id === 'hearthEnd') continue;
        // The lesson starts over on Continue, including the exchange at the sword.
        if (run.tale?.memory === 3 && id.startsWith('m3')) continue;
        if (hushOf(run) === 'quiet' && pause(run) && id === 'm3Tavi') reveal = exchangeOf(id).map(line => line.name);
        if (!reveal.includes(id)) talk.say(id, now(), { only: true });
      }
      setTimeout(preload, 4000);
    },
    /** New Game: the save is erased whole. */
    newGame() {
      const where = storage();
      if (where) clearIsleSave(where);
      save = emptyIsle();
      taught.clear();
      pending = [];
      // The old run is gone with its save: a page hidden during the new prologue must not write it back.
      current = null;
      reveal = [];
      talk.clear({ story: false });
      dirty = false;
      talk = createTalk({ rate: () => settings().flick, said: save.flick, captions });
    },
    /** The events of one step of the isle. */
    events(events, run) {
      current = run;
      if (restoredCue && beat(run) !== restoredCue.step) restoredCue = null;
      filterQuiet(run);
      for (const e of events) {
        watch.event(e, run);
        switch (e.type) {
          case 'save':
            // Only the choice's save carries skipped. The route's second
            // save must not clear the next scene or an unrelated reply.
            if (e.skipped && skippedLines[e.skipped]) talk.drop(skippedLines[e.skipped]);
            mark(); break;
          case 'card': case 'hunt': mark(); break;
          case 'say':
            if (restoredCue?.skip.delete(e.line)) break;
            if (e.line === 'm3Tavi' && hushOf(run) === 'quiet' && pause(run)) {
              reveal = exchangeOf(e.line).map(line => line.name);
              mark();
              break;
            }
            // In the calm after a memory a place's line waits (the last two) and is said after it; the memory's own lines
            // (always) are said.
            if (!e.always && hushOf(run) === 'calm') { held = [...held.filter(x => x.line !== e.line), e].slice(-2); break; }
            talk.say(e.line, now(), { quiet: !e.always && ['quiet', 'film'].includes(hushOf(run)), replace: !!e.replace, interrupt: !!e.interrupt }); mark(); break;
          case 'down': {
            const id = watch.name(e, run, save.book);
            if (record(save.book, id, run)) cue({ type: 'page' });
            showCard(id, run);
            mark();
            break;
          }
          case 'retry': notice('death', run); break;
          case 'back': notice('sea', run); break;
          case 'ignite': if (Math.hypot((e.x ?? run.hero.x) - run.hero.x, (e.z ?? run.hero.z) - run.hero.z) < 12) notice('burn', run); break;
          case 'break':
            mark();
            if ((e.kind === 'pot' || e.kind === 'crate') && ++pots % 10 === 0) notice('pots', run);
            break;
          case 'topple': mark(); if (e.kind === 'tree') notice('timber', run); break;
          case 'hurt':
            if (e.by === 'goat') notice('goat', run);
            else if (run.hero.hearts === 1 && run.hero.maxHearts > 2) notice('low', run);
            break;
          case 'foeFall': notice('edge', run); break;
          case 'kindle': notice('kindle', run); break;
          // A rest at a fire or a bench (isle-meadow's `bench`), never the `rest` of a barrel that stopped rolling.
          case 'bench': notice('hearth', run); break;
          case 'secret': notice('secret', run); break;
          case 'wayHint': notice('wayHint', run); break;
          case 'offerHelp': notice('help', run); break;
          case 'fightWon': report({ guard: e.guard, part: run.part, fire: run.lit.length, tries: e.tries, help: e.help, minutes: minutesOf(run) }); break;
          // A cloak the story opened for him teaches nothing: the lesson stays until he holds it himself.
          case 'cloak': cloakAt = e.open ? now() : null; glided = false; if (e.open && !e.auto) learn('glide'); break;
          case 'art': teach(e.name); mark(); break;
          // The memory taught the counter on its terrace: its hint goes with the memory (the glide's comes in its place).
          // Memory 2 taught the fall from the air: played, its hint is done; skipped, it waits for the first leap.
          case 'memory':
            if (e.over && e.n === 1) learn('counter');
            if (e.over && e.n === 2 && !e.skipped) learn('plunge');
            break;
          case 'hive': if (e.state === 'home' || e.state === 'dropped') learn('hive'); break;
          case 'power':
            if (e.won) { teach(e.name); mark(); }
            else if (e.name === 'dawn') learn('dawn');
            break;
          case 'swing':
            if (['whirl', 'lunge'].includes(e.move)) learn('spear');
            if (['smash', 'plunge'].includes(e.move)) learn('hammer');
            if (['downcut', 'plunge'].includes(e.move)) learn('plunge');
            break;
          case 'counter': learn('counter'); break;
          case 'finish': learn('finish'); break;
          case 'help': learn('help'); break;
        }
        if (e.type === 'counter') notice('counter', run);
      }
    },
    /** After each step: the map, what Flick notices by himself, the line on screen, the card, the save. */
    tick(run, real) {
      current = run;
      clock += real;
      const t = now();
      filterQuiet(run);
      if (reveal.length && !pause(run)) {
        talk.say(reveal[0], t);
        reveal = [];
        mark();
      }
      watch.tick(run);
      if (run.level !== 'summit' && run.tick % SEE_EVERY === 0 && see(save.map, run.hero.x, run.hero.z)) mark();
      // Standing still a long while; high above the sea; a long glide; a group beaten.
      const moved = Math.hypot(run.hero.x - run.hero.px, run.hero.z - run.hero.pz) > 1e-4;
      still = moved || run.status !== 'play' ? 0 : still + real;
      if (still > IDLE) { still = -600; notice('idle', run); }
      if (run.hero.y > HIGH && !run.hero.air && !highIn.has(run.part)) { highIn.add(run.part); notice('high', run); }
      if (cloakAt !== null && !glided && t - cloakAt > 5) { glided = true; notice('glide', run); }
      // A group beaten, not one gone: the last of them fell in a fight. Foes taken away (a film, a memory, a new
      // part, a lab start) are no win, and Flick says nothing.
      const up = run.enemies.filter(e => e.hp > 0 && !e.guardian), beaten = run.enemies.some(e => awakeIds.has(e.id) && e.hp <= 0);
      if (awakeIds.size > 1 && up.length === 0 && beaten && run.status === 'play') notice('clear', run);
      awakeIds = new Set(up.map(e => e.id));
      quiet = silent(run);
      const hush = hushOf(run);
      if (!hush && waiting.length) { const names = waiting; waiting = []; for (const name of names) notice(name, run); }
      if (!hush && held.length) { const lines = held; held = []; for (const e of lines) talk.say(e.line, now(), {}); }
      // The calm keeps what waits (it is said after); the other reasons drop banter.
      const line = talk.tick(t, { hush: hush === 'calm' ? null : hush, away: flickAway(run),
        opening: beat(run) === 'lantern', memories: memoriesDone(run) });
      // The captions show the line (and Flick's face); here only its voice is heard, once per new line.
      const heard = line ? `${line.who}|${line.text}` : '';
      if (heard !== lastHeard) {
        lastHeard = heard;
        if (hush === 'quiet') mark();
        if (line) cue({ type: 'voice', who: line.voice, words: line.text.split(/\s+/).length });
      }
      if (card) {
        const age = t - card.at, el = ui['fall-card'];
        if (age >= CARD.in && el.hidden) {
          el.hidden = false;
          const token = card.token;
          requestAnimationFrame(() => { if (card?.token === token) el.classList.add('in'); });
          cue({ type: 'slap' });
        }
        if (age >= CARD.out) { el.hidden = true; el.classList.remove('in'); card = null; }
      }
      // The blade's fire has no move to do: its line stays a few seconds and goes.
      if (returningGifts(run)) {
        // The powers remain in v2. Time spent giving them away cannot teach a hidden lesson.
        shownSince = 0;
        shownLesson = null;
      } else if (pending[0] === 'flame') { shownSince ||= t; if (t - shownSince > 6) { learn('flame'); shownSince = 0; } }
      if (dirty && t - wroteAt >= WRITE_GAP) write();
    },
    /** The lesson to show now on the isle, or '': help first while it is offered. */
    want(run) {
      if (returningGifts(run)) return '';
      if (run?.tale?.offer) return flickAway(run) ? 'helpAlone' : 'help';
      // In the lesson of memory 1 its move stands on the screen until it is learned there.
      if (run?.part === 'terrace' && run.story?.phase === 'lesson') return run.story.n === 3 ? 'counter' : run.story.teach ?? 'counter';
      if (run?.part === 'terrace' && run.story.phase === 'kneel') return 'finish';
      // Outside its lesson a memory can be passed over: held, the power button skips it.
      if (run?.part === 'terrace') return 'skip';
      // The cloak's lesson only where it is meant: at the crag's edge once Flick has said "Jump.". It is the line he
      // needs there: a lesson taught again after a reload is not shown on the crag's top, nor after it (it stood over
      // the leap, then would stand over the landing by the fire).
      if (run && !run.tale?.over && run.lit?.length && !taught.has('glide') && !run.hero.air && run.part === 'meadow' && run.hero.y > 40) {
        pending = []; shownLesson = null;
        return run.story?.jumpTold ? 'glide' : '';
      }
      // A lesson taught again after a reload, once shown, goes when he leaves the ground or after six seconds, and does
      // not come back (the spear's stood over the whole first flight).
      while (pending.length && run) {
        if (shownLesson !== pending[0]) { shownLesson = pending[0]; shownFrom = run.tick; }
        if (run.hero.air || run.tick - shownFrom > SHOWN_LONG) { pending.shift(); shownLesson = null; continue; }
        return pending[0];
      }
      if (atColdBowl(run)) return 'bowl';
      // Granny Odd's hive in his arms, the first time: three words, while he carries it.
      if (run?.part === 'meadow' && run.hero.burden < 1 && !taught.has('hive')) return 'hive';
      return '';
    },
    /** What the players' numbers say of the isle: never a place in metres. */
    summary(run) {
      const found = Object.entries(save.book.found).sort((a, b) => b[1] - a[1])[0];
      return { part: run.part, fire: run.lit?.length ?? 0, minutes: minutesOf(run), ...(found ? { main_cause: found[0] } : {}) };
    },
    /** The page hides: what waits is written now. */
    // The page hides: what lasts and the lines still owed are written now.
    flush() { write(); },
    get quiet() { return quiet; },
    get card() { return card; },
    get talk() { return talk; }
  };
}
