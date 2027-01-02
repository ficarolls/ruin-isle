// Who speaks on the isle (talk spec, build.md 25-26). The captions (captions.js) show one line at a time for 1.2 s
// and .25 s a word, an important line before plain ones; this is the isle's choice in front of them: story lines are
// important and always delivered; Flick's banter keeps a pause after the last (25 s, or 60 s when he is set to
// "rarely"), is silent in a fight unless it belongs there, waits at most 3 s, and never repeats a variant of its occasion
// until all were said. While Flick keeps silent after M3, his banter is not said at all, waiting lines too; a story line
// in his own voice survives only if it is his revelation.
import { createCaptions } from './captions.js';
import { LINES, OCCASIONS, SPARK, VOICES, moodOf, nameOf, wordsOf } from './words.js';

const banter = line => line.who === 'flick' && !line.important;
// While Tavi holds the lantern, leave the story and its reminder alone.
// An aside can include a reply from Tavi, so filter both speakers.
const aside = line => !line.important;
const revelation = new Set(['m3Tavi', 'm3Know', 'm3Quiet']);
const hushed = line => line.who === 'flick' && !revelation.has(line.name);

// Opening the lantern may still be on screen when the player finishes holding.
// Let it end before the farewell. Only the spark speaks again at dawn.
const lantern = new Set(['lanternOpen', 'lanternWait', 'lanternBye', 'dawnAgain', 'dawnPrettier']);
const departed = line => line.who === 'flick' && !lantern.has(line.name);

export const SHOW = { base: 1.2, word: .25, wait: 3 };
export const PAUSE = { often: 25, rarely: 60 };

/** A line as the captions take it: `{ name, who, text, important, mood?, next? }`. */
function lineOf(name, who, text, important) {
  return { name, who, text, important, ...(who === 'flick' ? { mood: moodOf(name) } : {}) };
}
/** Lines joined into one exchange: each says the next when it ends. */
function chain(lines) {
  for (let i = lines.length - 2; i >= 0; i--) lines[i].next = lines[i + 1];
  return lines[0] ?? null;
}

/** The lines a story line brings: itself and every answer after it (`next`). */
export function exchangeOf(id) {
  const out = [];
  for (let key = id, n = 0; LINES[key] && n < 20; key = LINES[key].next, n++) out.push(lineOf(key, LINES[key].who, LINES[key].text, true));
  return out;
}

/** What the page shows: the captions' line with the isle's voice, its seconds and Halden's name by memories. */
function shown(line, memories) {
  if (!line) return null;
  return { ...line, id: line.name, name: nameOf(line.who, memories), voice: VOICES[line.who], weight: line.important ? 'story' : 'banter',
    seconds: SHOW.base + SHOW.word * wordsOf(line.text) };
}

export function createTalk({ rate = () => 'often', said = {}, captions = null } = {}) {
  // Without the page's captions the talk keeps its own and advances it by the times `tick` is given (tests).
  const own = !captions;
  captions ??= createCaptions();
  let lastBanter = -Infinity, clock = null;
  // Its own captions follow the times it is given; the page's are advanced by the page.
  const sync = now => {
    if (!own) return;
    captions.advance(clock === null ? 0 : Math.max(0, now - clock));
    clock = clock === null ? now : Math.max(clock, now);
  };
  let silent = null;
  function silence(on, away = false, opening = false) {
    const filter = away ? departed : on ? hushed : opening ? aside : null;
    if (filter === silent) return;
    silent = filter;
    captions.mute = filter;
    if (filter) captions.drop(filter, { replies: true });
  }
  const lastOf = {};
  const count = {};

  /** The next variant of an occasion: in order, none again until all were said; a `main` line most times. */
  function pick(name, knows) {
    const occasion = OCCASIONS[name];
    if (knows && occasion.after) {
      const heard = said[`${name}:after`] ??= [], n = occasion.after.length;
      if (heard.length >= n) heard.length = 0;
      const i = [...Array(n).keys()].find(k => !heard.includes(k));
      heard.push(i);
      return occasion.after[i];
    }
    const n = occasion.lines.length;
    count[name] = (count[name] ?? 0) + 1;
    if (occasion.main) {
      // The main line, and every fourth time one of the others, in turn.
      const rare = occasion.lines.filter(line => line !== occasion.main);
      if (count[name] % 4 !== 0) return occasion.main;
      const heard = said[name] ??= [];
      let i = rare.findIndex((_, k) => !heard.includes(k));
      if (i < 0) { heard.length = 0; i = 0; }
      heard.push(i);
      return rare[i];
    }
    const heard = said[name] ??= [];
    if (heard.length >= n) heard.length = 0;
    const i = [...Array(n).keys()].find(k => !heard.includes(k));
    heard.push(i);
    return occasion.lines[i];
  }

  return {
    said, silence,
    /**
     * A story line by id (a place's `say { line }`), with the lines that follow it. While Flick keeps silent (`quiet`)
     * his own lines are left out; the others are said. Story lines once queued are always said.
     */
    say(id, now, { quiet = false, only = false, replace = false, interrupt = false } = {}) {
      sync(now);
      const lines = (only ? exchangeOf(id).slice(0, 1) : exchangeOf(id)).filter(line =>
        silent ? !silent(line) : !quiet || line.who !== 'flick');
      if (!lines.length) return false;
      captions.say(chain(lines), { replace, interrupt });
      return true;
    },
    /**
     * Flick noticed something. `fight`: a fight is on; `quiet`: Flick keeps silent; `memories`: memories done;
     * `mended`: the silence is over; `over`: after the end, when he is a tiny spark. Gives what happened: 'said'
     * (queued), 'quiet' (silent: the lantern trembles instead), 'busy' (dropped by a pause, a fight or another line).
     */
    notice(name, now, { fight = false, quiet = false, hush = quiet ? 'quiet' : null, memories = 0, mended = false, over = false } = {}) {
      sync(now);
      const occasion = OCCASIONS[name];
      if (!occasion || silent === departed) return 'busy';
      if (silent === hushed || hush === 'quiet') return 'quiet';
      if (silent === aside && occasion.weight !== 'story') return 'busy';
      // A hunt or a film: only what the story needs is said.
      if (hush && occasion.weight !== 'story') return 'busy';
      if (over) {
        if (name !== 'death' || captions.line || captions.waiting) return 'busy';
        captions.say(chain(SPARK.map(([who, text]) => lineOf('spark', who, text, false))));
        return 'said';
      }
      // The clues stop for good at M3; once reconciled, he speaks of the same things as one who knows.
      if (occasion.clue && memories >= 3 && !(mended && occasion.after)) return 'busy';
      const story = occasion.weight === 'story';
      if (!story) {
        if (fight && !occasion.fight) return 'busy';
        if (now - lastBanter < PAUSE[rate()] && name !== 'death') return 'busy';
        if (now - (lastOf[name] ?? -Infinity) < occasion.pause) return 'busy';
        if (captions.line || captions.waiting) return 'busy';
      }
      const variant = pick(name, occasion.clue && mended);
      const lines = Array.isArray(variant) ? variant.map(([who, text]) => lineOf(name, who, text, story)) : [lineOf(name, 'flick', variant, story)];
      captions.say(chain(lines));
      lastOf[name] = now;
      if (!story) lastBanter = now;
      return 'said';
    },
    /** After each frame: what shows now, or null. `quiet`: Flick's banter is not said; `memories` done. */
    tick(now, { quiet = false, hush = quiet ? 'quiet' : null, memories = 0, away = false, opening = false } = {}) {
      silence(hush === 'quiet', away, opening);
      if (!silent) {
        captions.mute = hush ? banter : null;
        if (hush) captions.drop(banter);
      }
      sync(now);
      return shown(captions.line, memories);
    },
    /** A new place or a reload: nothing waits, nothing shows; with `story`, story lines waiting are kept. */
    clear({ story = true } = {}) {
      if (!story) { silence(false); captions.mute = null; captions.reset(); }
      else captions.drop(line => !line.important);
    },
    drop(names) { captions.drop(line => names.has(line.name), { replies: true }); },
    /** The story lines not yet heard to their end, in order: what a save keeps so a reload says them. */
    owed() { return captions.pending(); },
    get current() { return shown(captions.line, 0); },
    get waiting() { return captions.waiting; }
  };
}
