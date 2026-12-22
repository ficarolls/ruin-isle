// Who speaks now (talk spec, build.md 25-26): one line on screen at a time, bottom centre, with the speaker's name.
// It is shown for 1.2 s and .25 s a word (the prologue's rule, last-keeper design 8). Story lines are always delivered,
// in order: they wait for each other and push banter off the screen. Banter waits at most 3 s, keeps a pause after
// the last banter (25 s, or 60 s when Flick is set to "rarely"), is silent in a fight unless it belongs there, and
// never repeats a variant of its occasion until all were said. While Flick keeps silent after M3, his lines are not
// said at all, waiting ones too: `quiet` tells the page so the lantern can tremble instead.
//
// The core (`queue`, `show`, the timing) is the prologue's `lines.js` rule; when that file lands it replaces this core
// and keeps the isle's additions: occasions, variants, pause, said, silence.
import { LINES, OCCASIONS, SPARK, VOICES, moodOf, nameOf, wordsOf } from './words.js';

export const SHOW = { base: 1.2, word: .25, wait: 3 };
export const PAUSE = { often: 25, rarely: 60 };

/** A line ready to show: `{ id, who, voice, text, weight, seconds }`; its caption comes from `nameOf` when shown. */
function lineOf(id, who, text, weight) {
  return { id, who, voice: VOICES[who], text, weight, seconds: SHOW.base + SHOW.word * wordsOf(text), ...(who === 'flick' ? { mood: moodOf(id) } : {}) };
}

/** The lines a story line brings: itself and every answer after it (`next`). */
export function exchangeOf(id) {
  const out = [];
  for (let key = id, n = 0; LINES[key] && n < 20; key = LINES[key].next, n++) out.push(lineOf(key, LINES[key].who, LINES[key].text, 'story'));
  return out;
}

/**
 * The talk of one game. `rate()` gives 'often' or 'rarely' (the setting); all times are seconds of the game clock.
 * `said` keeps which variants of each occasion were heard, so a reload may carry it.
 */
export function createTalk({ rate = () => 'often', said = {} } = {}) {
  let queue = [], current = null, lastBanter = -Infinity;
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

  function drop(filter) {
    queue = queue.filter(entry => !filter(entry));
  }

  return {
    said,
    /**
     * A story line by id (a place's `say { line }`), with the lines that follow it. While Flick keeps silent (`quiet`)
     * his own lines are left out; the others are said. Story lines once queued are always said.
     */
    say(id, now, { quiet = false, only = false } = {}) {
      const lines = (only ? exchangeOf(id).slice(0, 1) : exchangeOf(id)).filter(line => !quiet || line.who !== 'flick');
      if (!lines.length) return false;
      queue.push(...lines.map(line => ({ ...line, at: now })));
      return true;
    },
    /**
     * Flick noticed something. `fight`: a fight is on; `quiet`: Flick keeps silent; `memories`: memories done;
     * `mended`: the silence is over; `over`: after the end, when he is a tiny spark. Gives what happened: 'said'
     * (queued), 'quiet' (silent: the lantern trembles instead), 'busy' (dropped by a pause, a fight or another line).
     */
    notice(name, now, { fight = false, quiet = false, memories = 0, mended = false, over = false } = {}) {
      const occasion = OCCASIONS[name];
      if (!occasion) return 'busy';
      if (quiet) return 'quiet';
      if (over) {
        if (name !== 'death' || current || queue.length) return 'busy';
        queue.push(...SPARK.map(([who, text]) => ({ ...lineOf('spark', who, text, 'banter'), at: now, occasion: name })));
        return 'said';
      }
      // The clues stop for good at M3; once reconciled, he speaks of the same things as one who knows.
      if (occasion.clue && memories >= 3 && !(mended && occasion.after)) return 'busy';
      const story = occasion.weight === 'story';
      if (!story) {
        if (fight && !occasion.fight) return 'busy';
        if (now - lastBanter < PAUSE[rate()] && name !== 'death') return 'busy';
        if (now - (lastOf[name] ?? -Infinity) < occasion.pause) return 'busy';
        if (current || queue.length) return 'busy';
      }
      const variant = pick(name, occasion.clue && mended), weight = story ? 'story' : 'banter';
      const lines = Array.isArray(variant) ? variant.map(([who, text]) => lineOf(name, who, text, weight)) : [lineOf(name, 'flick', variant, weight)];
      queue.push(...lines.map(line => ({ ...line, at: now, occasion: name })));
      lastOf[name] = now;
      if (!story) lastBanter = now;
      return 'said';
    },
    /** After each frame: what shows now, or null. `quiet`: Flick's banter that waits is not said; `memories` done. */
    tick(now, { quiet = false, memories = 0 } = {}) {
      // Silent, Flick's banter is not said; a story line queued before the silence still is (his revelation).
      if (quiet) {
        drop(entry => entry.who === 'flick' && entry.weight === 'banter');
        if (current?.who === 'flick' && current.weight === 'banter') current = null;
      }
      // Banter that waited too long is gone; a story line takes the screen from banter.
      drop(entry => entry.weight === 'banter' && now - entry.at > SHOW.wait);
      if (current && current.weight === 'banter' && queue.some(entry => entry.weight === 'story')) current = null;
      if (current && now >= current.until) current = null;
      if (!current && queue.length) {
        // Story first, in the order it came; banter only when no story waits.
        const i = queue.findIndex(entry => entry.weight === 'story');
        const [next] = queue.splice(i >= 0 ? i : 0, 1);
        current = { ...next, from: now, until: now + next.seconds };
      }
      if (current) current.name = nameOf(current.who, memories);
      return current;
    },
    /** A new place or a reload: nothing waits, nothing shows. Story lines that waited are kept. */
    clear({ story = true } = {}) {
      current = null;
      drop(entry => !story || entry.weight === 'banter');
    },
    /** The story lines not yet heard to their end, in order: what a save keeps so a reload says them. */
    owed() { return [...(current?.weight === 'story' ? [current] : []), ...queue.filter(e => e.weight === 'story')].map(e => e.id); },
    get current() { return current; },
    get waiting() { return queue.length; }
  };
}
