// What the game teaches, one move at a time and when the move is needed: openspec/specs/lessons.
// No page here: main.js feeds it the game's events and ticks and shows the name it returns.
import { picksWeapon, weaponsOf } from '../arsenal.js';

const WALKED = 6, ROAMED = 24, RAN = 60, AGAIN = 240;       // metres, metres, ticks at full haste, ticks
const KNEELS = 120;                                       // ticks
// keeper-weapons: the first minute leads to each weapon once, where it is the answer: the spear to the file of six
// shades on the bridge, the hammer to the armoured soldier of the first wave. Each hint goes when the weapon is taken,
// or after WEAPON_TICKS shown.
const WEAPON_TICKS = 480;
const WEAPON_AT = {
  spear: run => run.stepName === 'bridge' && run.enemies.filter(e => e.type === 'husk' && e.hp > 0 && e.state !== 'spawn').length >= 3,
  hammer: run => run.stepName === 'horde' && run.enemies.some(e => e.type === 'soldier' && e.hp > 0 && e.state !== 'spawn')
};
const DONE = { move: 'move', strike: 'strike', jump: 'jump', run: 'run', roll: 'roll' };

/** The King on his knees, waiting for the ending blow longer than two seconds. */
const kneels = run => run.enemies.some(e => e.state === 'kneel' && e.stateTick > KNEELS);

export function createLessons() {
  let done, walked, ranFor, misses, againUntil, shown, place, taken, hinted;
  // The players' numbers count from the page's opening, across games.
  let hits = 0, rolls = 0, runTicks = 0, dropped = 0;

  function reset() {
    done = new Set();
    walked = ranFor = misses = 0;
    againUntil = -1;
    shown = place = '';
    taken = new Set(['sword']);
    hinted = { spear: 0, hammer: 0 };
  }
  reset();

  return {
    /** A new game forgets what was taught: on the meadow the count starts when the player takes Tavi. */
    newGame: reset,
    /** Each event of a game step. */
    event(e, run) {
      switch (e.type) {
        case 'swing': done.add(DONE.strike); break;
        case 'jump': done.add(DONE.jump); break;
        case 'weapon': taken.add(e.weapon); done.add(e.weapon); break;
        case 'dash':
          if (run.hero.roll) { done.add(DONE.roll); rolls++; }
          misses = 0;
          againUntil = -1;
          break;
        case 'hurt':
          hits++;
          // Two blows in a row that a roll would have missed: teach the roll again for a while. Not on the isle: its
          // white glint asks for the counter, and its own lessons teach that (app/isle.js).
          if (e.cast !== undefined && run.level !== 'isle' && run.level !== 'summit' && ++misses >= 2) { misses = 0; againUntil = run.tick + AGAIN; }
          break;
        case 'strike':
          // The taught blow landed and the hero did not roll: keep the lesson up a little longer. (A blow with no cast
          // and no taught one matched too: on the isle every swing put "roll" up again, far from any foe.)
          if (e.cast !== undefined && run.story?.taughtCast === e.cast && !done.has(DONE.roll)) againUntil = run.tick + AGAIN;
          break;
      }
    },
    /** After each game step. */
    tick(run) {
      const { hero } = run, here = `${run.level}:${run.stepName}:${run.part ?? ''}`;
      // The repeat of a lesson belongs to one fight (on the isle, one part).
      if (here !== place) { place = here; misses = 0; againUntil = -1; }
      walked += Math.hypot(hero.x - hero.px, hero.z - hero.pz);
      if (walked >= WALKED) done.add(DONE.move);
      if (hero.haste === 1) { runTicks++; if (++ranFor >= RAN) done.add(DONE.run); } else ranFor = 0;
      if (shown in hinted) hinted[shown]++;
    },
    /** The lesson to show now, or ''. */
    want({ state, run, scene, lessons }) {
      let name = '';
      if (run && state === 'prologue') {
        // The prologue does not teach: how to walk until the player walks, the sword to one who leaves the King kneeling.
        // The Dawn's own button is its hint (screens.power).
        if (!done.has(DONE.move)) name = 'move';
        else if (run.stepName === 'king' && kneels(run)) name = 'strike';
        else if (!scene && picksWeapon(run)) {
          const owned = weaponsOf(run);
          name = Object.keys(WEAPON_AT).find(w => owned.includes(w) && !taken.has(w) && hinted[w] < WEAPON_TICKS && WEAPON_AT[w](run)) ?? '';
        }
      } else if (run && state === 'playing' && run.level === 'meadow' && (run.story?.slow || againUntil > run.tick)) name = 'roll';
      else if (run && state === 'playing' && !scene && run.stepName === 'grass' && lessons) {
        if (!done.has(DONE.move)) name = 'move';
        else if (!done.has(DONE.strike)) name = 'strike';
        else if (walked > ROAMED) name = ['run', 'roll', 'jump'].find(n => !done.has(n)) ?? '';
      } else if (run && state === 'playing' && againUntil > run.tick) name = 'roll';
      // A lesson that goes away, not for another one, without its move being done counts as dropped.
      if (shown && !name && !done.has(shown)) dropped++;
      shown = name;
      return name;
    },
    /** Counts since the page opened, for the players' numbers. */
    tally() { return { hits, rolls, run_s: Math.floor(runTicks / 60), hints: dropped }; },
    /** What has been done, for checks. */
    get done() { return [...done]; }
  };
}
