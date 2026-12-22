// The page's side of the isle's talk and memory: what Flick notices and says, the card of a fall, the Book of Falls,
// the map drawn in as Tavi goes, the lessons taught once, and the save of version 2, written at every lasting change,
// at most once a second, and when the page hides. The rules know none of this (src/story.js is their side).
import { keepIsle, silent, memoriesDone } from '../story.js';
import { LOOSE, PAGES, createFallWatch, pageById, record } from './book.js';
import { keepMap, see } from './map.js';
import { createTalk } from './talk.js';
import { ISLE_LESSONS, clearIsleSave, emptyIsle, readIsleSave, writeIsleSave } from './save.js';

/** How long the card of a fall stays: it lands a quarter second after the fall and is gone before 3 s. */
export const CARD = { in: .25, out: 2.6 };
const IDLE = 20, HIGH = 30, SEE_EVERY = 20, WRITE_GAP = 1;
/** Minutes of play since the game began: the tale counts its ticks, also across reloads. */
const minutesOf = run => Math.floor((run.tale?.clock ?? 0) / 3600);

/**
 * `storage()`: where the save goes, or null to keep it in memory only (debug links); `settings()`: the player's
 * settings; `ui`: the page's elements by id; `cue(event)`: a sound.
 */
export function createIsle({ ui, storage, settings, cue = () => {}, report = () => {}, now = () => performance.now() / 1000 }) {
  let save = storage() ? readIsleSave(storage()) : emptyIsle();
  let talk = createTalk({ rate: () => settings().flick, said: save.flick });
  let watch = createFallWatch(), dirty = false, wroteAt = -Infinity, card = null, still = 0, highIn = new Set();
  let pots = 0, cloakAt = null, glided = false, foes = 0, lesson = { name: '', since: 0 }, quiet = false, preloaded = false;
  const taught = new Set(save.lessons);

  const write = () => {
    dirty = false;
    wroteAt = now();
    const where = storage();
    if (!where) return;
    writeIsleSave(where, { game: save.game, book: save.book, map: keepMap(save.map), lessons: [...taught], flick: talk.said });
  };
  const mark = () => { dirty = true; };

  /** A fight is near: a foe awake within 15 m. Banter keeps quiet then. */
  const fighting = run => run.enemies.some(e => e.hp > 0 && e.state !== 'awake' && Math.hypot(e.x - run.hero.x, e.z - run.hero.z) < 15);
  const context = run => ({
    fight: fighting(run), quiet: silent(run), memories: memoriesDone(run), mended: !!run.tale?.mended, over: !!run.tale?.over
  });
  function notice(name, run) {
    const said = talk.notice(name, now(), context(run));
    // Silent, Flick's lantern trembles instead (fires-story: silence).
    if (said === 'quiet') ui.say?.closest('main')?.style.setProperty('--tremble', String(now()));
    return said;
  }

  function showCard(id, run) {
    const page = pageById(id) ?? LOOSE;
    card = { id, at: now() };
    ui['fall-art'].src = `./falls/${page.id}.webp`;
    ui['fall-name'].textContent = page.name;
    // In the silence after M3 the card has no line: the picture and the name only. The player shall miss him.
    ui['fall-line'].textContent = silent(run) ? '' : page.line;
    ui['fall-line'].hidden = silent(run);
    ui['fall-card'].dataset.tilt = String((card.at * 7 % 1) * 2 - 1);
    ui['fall-card'].classList.remove('in');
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
      watch = createFallWatch();
      talk.clear({ story: false });
      card = null;
      ui['fall-card'].hidden = true;
      pots = 0; cloakAt = null; glided = false; foes = run.enemies.length; still = 0; highIn = new Set();
      save.game ??= keepIsle(run);
      setTimeout(preload, 4000);
    },
    /** New Game: the save is erased whole. */
    newGame() {
      const where = storage();
      if (where) clearIsleSave(where);
      save = emptyIsle();
      taught.clear();
      talk = createTalk({ rate: () => settings().flick, said: save.flick });
    },
    /** The events of one step of the isle. */
    events(events, run) {
      for (const e of events) {
        watch.event(e, run);
        switch (e.type) {
          case 'save': save.game = keepIsle(run); mark(); break;
          case 'say': talk.say(e.line, now()); break;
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
          case 'break': if ((e.kind === 'pot' || e.kind === 'crate') && ++pots % 10 === 0) notice('pots', run); break;
          case 'topple': if (e.kind === 'tree') notice('timber', run); break;
          case 'hurt':
            if (e.by === 'goat') notice('goat', run);
            else if (run.hero.hearts === 1 && run.hero.maxHearts > 2) notice('low', run);
            break;
          case 'foeFall': notice('edge', run); break;
          case 'counter': notice('counter', run); break;
          case 'kindle': notice('kindle', run); break;
          case 'rest': notice('hearth', run); break;
          case 'secret': notice('secret', run); break;
          case 'offerHelp': notice('help', run); break;
          case 'fightWon': report({ guard: e.guard, part: run.part, fire: run.lit.length, tries: e.tries, help: e.help, minutes: minutesOf(run) }); break;
          case 'cloak': cloakAt = e.open ? now() : null; glided = false; break;
          case 'art': lesson = { name: e.name, since: now() }; break;
          case 'power': if (e.won) lesson = { name: e.name, since: now() }; break;
        }
        if (e.type === 'cloak' && e.open) taught.add('glide');
        if (e.type === 'counter') taught.add('counter');
        if (e.type === 'finish') taught.add('finish');
      }
    },
    /** After each step: the map, what Flick notices by himself, the line on screen, the card, the save. */
    tick(run, real) {
      const t = now();
      watch.tick(run);
      if (run.tick % SEE_EVERY === 0 && see(save.map, run.hero.x, run.hero.z)) mark();
      // Standing still a long while; high above the sea; a long glide; a group beaten.
      const moved = Math.hypot(run.hero.x - run.hero.px, run.hero.z - run.hero.pz) > 1e-4;
      still = moved || run.status !== 'play' ? 0 : still + real;
      if (still > IDLE) { still = -600; notice('idle', run); }
      if (run.hero.y > HIGH && !run.hero.air && !highIn.has(run.part)) { highIn.add(run.part); notice('high', run); }
      if (cloakAt !== null && !glided && t - cloakAt > 5) { glided = true; notice('glide', run); }
      const awake = run.enemies.filter(e => e.hp > 0 && !e.guardian).length;
      if (foes > 1 && awake === 0 && run.status === 'play') notice('clear', run);
      foes = awake;
      quiet = silent(run);
      const line = talk.tick(t, { quiet });
      const say = ui.say;
      const shown = line ? `${line.who}|${line.text}` : '';
      if (say.dataset.line !== shown) {
        say.dataset.line = shown;
        say.hidden = !line;
        if (line) {
          ui['say-who'].textContent = line.name;
          ui['say-text'].textContent = line.text;
          say.dataset.who = line.who.toLowerCase();
          cue({ type: 'voice', who: line.voice, words: line.text.split(/\s+/).length });
        }
      }
      if (card) {
        const age = t - card.at, el = ui['fall-card'];
        if (age >= CARD.in && el.hidden) { el.hidden = false; requestAnimationFrame(() => el.classList.add('in')); cue({ type: 'slap' }); }
        if (age >= CARD.out) { el.hidden = true; el.classList.remove('in'); card = null; }
      }
      if (lesson.name && (taught.has(lesson.name) || t - lesson.since > 8)) { taught.add(lesson.name); lesson = { name: '', since: 0 }; mark(); }
      if (dirty && t - wroteAt >= WRITE_GAP) write();
    },
    /** The lesson to show now on the isle, or '': help first while it is offered. */
    want(run) {
      if (run?.tale?.offer) return 'help';
      if (lesson.name && ISLE_LESSONS.includes(lesson.name) && !taught.has(lesson.name)) return lesson.name;
      if (run && run.lit?.length && !taught.has('glide') && !run.hero.air) return 'glide';
      return '';
    },
    /** What the players' numbers say of the isle: never a place in metres. */
    summary(run) {
      const found = Object.entries(save.book.found).sort((a, b) => b[1] - a[1])[0];
      return { part: run.part, fire: run.lit?.length ?? 0, minutes: minutesOf(run), ...(found ? { main_cause: found[0] } : {}) };
    },
    /** The page hides: what waits is written now. */
    flush() { if (dirty) write(); },
    get quiet() { return quiet; },
    get card() { return card; },
    get talk() { return talk; }
  };
}
