// The spoken lines on screen: one at a time, for 1.5 s and .3 s a word at least, or as long as its voice and .4 s.
// An important line takes the place of a plain one at once; a plain line that waited longer than 3 s is dropped.
// Time is the player's: main.js advances it while the game runs, slow time included, never in a pause.
// This is the one place that shows a line: the prologue's scripts say lines of lines.js by name; the isle's talk
// (talk.js) chooses its lines and hands each over as a line itself, with its answer and Flick's mood.
import { LINES, SPEAKERS, words } from './lines.js';

const BASE = 1.5, PER_WORD = .3, STALE = 3, AFTER_VOICE = .4;

/** How long a line stays: by its name in lines.js, or a line itself; at least as long as its voice and .4 s. */
export const lasts = (line, voice = 0) => Math.max(BASE + PER_WORD * words((typeof line === 'string' ? LINES[line] : line).text),
  voice ? voice + AFTER_VOICE : 0);

/**
 * `lines`: the lines a name may say (lines.js by default); `speaker(who)`: the name shown for a speaker, so one man
 * can be the Keeper before Tavi learns his name and Halden after; `speak(name, line)`: plays a line's recorded voice
 * as it comes on screen and gives its length in seconds (0: no voice).
 */
export function createCaptions({ lines = LINES, speaker = who => SPEAKERS[who]?.name ?? who, speak = () => 0, hush = () => {} } = {}) {
  let now = 0, shown = null, until = 0, waiting = [], mute = null;
  // A muted line is passed over where it would open; what answers it still comes (Flick's silence, Tavi's answer).
  const muted = line => !!mute && mute(line);
  const lineOf = what => {
    if (typeof what !== 'string') return what;
    const line = lines[what];
    if (!line) throw new Error(`No line "${what}" in src/app/lines.js.`);
    return { name: what, ...line };
  };

  function open(line) {
    while (line && muted(line)) line = line.next ? lineOf(line.next) : null;
    shown = line;
    if (line) until = now + lasts(line, line.voice ? speak(line.name, line) : 0);
    else if (waiting.length) open(waiting.shift().line);
  }
  function next() {
    const after = shown?.next;
    shown = null;
    waiting = waiting.filter(w => w.line.important || now - w.at <= STALE);
    if (after) open(lineOf(after));
    else if (waiting.length) open(waiting.shift().line);
  }

  return {
    /** A script says a line by its name, or the isle's talk hands over a line `{ name, who, text, important, next, mood }`. */
    say(what, { replace = false, interrupt = false } = {}) {
      const line = lineOf(what);
      // A line that belongs to a moment on screen (the eye's look) comes at once; the line it cut off is said again
      // after it, whole, and its answers with it.
      if (interrupt) {
        if (shown) waiting.unshift({ line: shown, at: now });
        open(line);
        return;
      }
      // A teaching line comes at once in place of its speaker's line on screen or waiting: late, it would teach wrong.
      if (replace) {
        waiting = waiting.filter(w => w.line.who !== line.who);
        // Another speaker's line on screen keeps its place; this one comes first after it.
        if (shown && shown.who !== line.who && shown.important) waiting.unshift({ line, at: now });
        else open(line);
        return;
      }
      // The Keeper answers Tavi on the exact beat of the fist's throw-off.
      if (line.name === 'notyet' && shown?.name === 'getup') open(line);
      else if (!shown || line.important && !shown.important) open(line);
      else if (line.important) {
        // Behind the important lines already waiting, before the plain ones.
        const plain = waiting.findIndex(w => !w.line.important);
        waiting.splice(plain < 0 ? waiting.length : plain, 0, { line, at: now });
      } else waiting.push({ line, at: now });
    },
    /** The player's seconds go by; gives the line on screen now, or null. */
    advance(seconds) {
      now += seconds;
      while (shown && now >= until) next();
      if (!shown && waiting.length) next();
      return this.line;
    },
    /** Lines that are not to be said after all (Flick's banter in his silence): gone from the screen and the queue. */
    drop(filter, { replies = false } = {}) {
      if (replies) {
        // Copy the links, never edit a definition shared by later conversations.
        const keep = line => {
          if (!line) return null;
          const next = line.next ? keep(lineOf(line.next)) : null;
          return filter(line) ? next : { ...line, next };
        };
        waiting = waiting.map(w => ({ ...w, line: keep(w.line) })).filter(w => w.line);
        const current = keep(shown);
        if (shown && filter(shown)) open(current);
        else shown = current; // same speaker, same deadline, no second voice
        return;
      }
      waiting = waiting.filter(w => !filter(w.line));
      if (shown && filter(shown)) open(shown.next ? lineOf(shown.next) : null);
    },
    /** Lines not to be opened while this holds (null: none); set by the isle's talk for Flick's silence. */
    set mute(test) { mute = test; },
    /** The important lines on screen or waiting, by name, in order: what a save keeps so a reload says them. */
    pending() {
      const out = [];
      const walk = first => { for (let line = first; line; line = line.next && lineOf(line.next)) if (line.important) out.push(line.name); };
      walk(shown);
      for (const w of waiting) walk(w.line);
      return out;
    },
    /** How many lines wait behind the one on screen. */
    get waiting() { return waiting.length; },
    /** A skip, a new game or the end of the place: nothing is said any more. */
    reset() { shown = null; waiting = []; hush(); },
    /** What is on screen: { name, who, speaker, text, important, mood } or null. */
    get line() {
      if (!shown) return null;
      const { name, who, text, important = false, mood } = shown;
      return { name, who, speaker: speaker(who), text, important, ...(mood ? { mood } : {}) };
    }
  };
}
