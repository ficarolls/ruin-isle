// The spoken lines on screen: one at a time, for 1.5 s and .3 s a word at least, or as long as its voice and .4 s.
// An important line takes the place of a plain one at once; a plain line that waited longer than 3 s is dropped.
// Time is the player's: main.js advances it while the game runs, slow time included, never in a pause.
import { LINES, SPEAKERS, words } from './lines.js';

const BASE = 1.5, PER_WORD = .3, STALE = 3, AFTER_VOICE = .4;

export const lasts = (name, voice = 0) => Math.max(BASE + PER_WORD * words(LINES[name].text), voice ? voice + AFTER_VOICE : 0);

/**
 * `speak(name, line)`: plays the line's voice as it comes on screen and gives its length in seconds (0: no voice).
 * `hush()`: every line was cut (reset): the faces stop saying them.
 */
export function createCaptions({ speak = () => 0, hush = () => {} } = {}) {
  let now = 0, shown = null, until = 0, waiting = [];

  function open(name) {
    shown = name;
    until = now + lasts(name, LINES[name].voice ? speak(name, LINES[name]) : 0);
  }
  function next() {
    const after = shown && LINES[shown].next;
    shown = null;
    waiting = waiting.filter(w => LINES[w.name].important || now - w.at <= STALE);
    if (after) open(after);
    else if (waiting.length) open(waiting.shift().name);
  }

  return {
    /** A script says a line by its name. */
    say(name) {
      const line = LINES[name];
      if (!line) throw new Error(`No line "${name}" in src/app/lines.js.`);
      // The Keeper answers Tavi on the exact beat of the fist's throw-off.
      if (name === 'notyet' && shown === 'getup') open(name);
      else if (!shown || line.important && !LINES[shown].important) open(name);
      else if (line.important) {
        // Behind the important lines already waiting, before the plain ones.
        const plain = waiting.findIndex(w => !LINES[w.name].important);
        waiting.splice(plain < 0 ? waiting.length : plain, 0, { name, at: now });
      } else waiting.push({ name, at: now });
    },
    /** The player's seconds go by; gives the line on screen now, or null. */
    advance(seconds) {
      now += seconds;
      while (shown && now >= until) next();
      if (!shown && waiting.length) next();
      return this.line;
    },
    /** A skip, a new game or the end of the place: nothing is said any more. */
    reset() { shown = null; waiting = []; hush(); },
    /** What is on screen: { name, who, speaker, text } or null. */
    get line() {
      if (!shown) return null;
      const { who, text } = LINES[shown];
      return { name: shown, who, speaker: SPEAKERS[who].name, text };
    }
  };
}
