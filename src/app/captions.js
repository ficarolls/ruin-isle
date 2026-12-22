// The spoken lines on screen: one at a time, for 1.2 s and a quarter second a word (design decision 8).
// An important line takes the place of a plain one at once; a plain line that waited longer than 3 s is dropped.
// Time is the player's: main.js advances it while the game runs, slow time included, never in a pause.
import { LINES, SPEAKERS, words } from './lines.js';

const BASE = 1.2, PER_WORD = .25, STALE = 3;

export const lasts = name => BASE + PER_WORD * words(LINES[name].text);

export function createCaptions() {
  let now = 0, shown = null, until = 0, waiting = [];

  function open(name) {
    shown = name;
    until = now + lasts(name);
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
      if (!shown || line.important && !LINES[shown].important) open(name);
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
    reset() { shown = null; waiting = []; },
    /** What is on screen: { name, who, speaker, text } or null. */
    get line() {
      if (!shown) return null;
      const { who, text } = LINES[shown];
      return { name: shown, who, speaker: SPEAKERS[who].name, text };
    }
  };
}
