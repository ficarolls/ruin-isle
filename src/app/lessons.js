// What the game teaches, one move at a time and when the move is needed: openspec/specs/lessons.
// No page here: main.js feeds it the game's events and ticks and shows the name it returns.

const WALKED = 6, ROAMED = 24, RAN = 60, AGAIN = 240;       // metres, metres, ticks at full haste, ticks
const KNEELS = 120;                                       // ticks
const DONE = { move: 'move', strike: 'strike', jump: 'jump', run: 'run', roll: 'roll' };

/** The King on his knees, waiting for the ending blow longer than two seconds. */
const kneels = run => run.enemies.some(e => e.state === 'kneel' && e.stateTick > KNEELS);

export function createLessons() {
  let done, walked, ranFor, misses, againUntil, stairs, shown, place;
  // The players' numbers count from the page's opening, across games.
  let hits = 0, rolls = 0, runTicks = 0, dropped = 0;

  function reset() {
    done = new Set();
    walked = ranFor = misses = 0;
    againUntil = -1;
    stairs = false;
    shown = place = '';
  }
  reset();

  // The old temple's prologue taught as it went; this goes with it when the vigil becomes the first launch.
  function templeLesson({ stepName: step, hero, story, enemies, tick }) {
    if (step === 'climb' && hero.z >= -97 && hero.z <= -91 && !done.has(DONE.jump)) return 'jump';
    if (!done.has(DONE.move)) return 'move';
    if (step === 'climb' && stairs && !done.has(DONE.run)) return 'run';
    if (step === 'fight' && (story.slow || againUntil > tick)) return 'roll';
    if (step === 'shadow' && againUntil > tick) return 'roll';
    if (step === 'shadow' && enemies.some(e => e.state === 'kneel' && e.stateTick > KNEELS)) return 'strike';
    if (step === 'fight' && story.taughtCast !== undefined && !done.has(DONE.strike)) return 'strike';
    return '';
  }

  return {
    /** A new game forgets what was taught: on the meadow the count starts when the player takes Tavi. */
    newGame: reset,
    /** Each event of a game step. */
    event(e, run) {
      switch (e.type) {
        case 'swing': done.add(DONE.strike); break;
        case 'jump': done.add(DONE.jump); break;
        case 'bolt': stairs = true; break;
        case 'dash':
          if (run.hero.roll) { done.add(DONE.roll); rolls++; }
          misses = 0;
          againUntil = -1;
          break;
        case 'hurt':
          hits++;
          // Two blows in a row that a roll would have missed: teach the roll again for a while.
          if (e.cast !== undefined && ++misses >= 2) { misses = 0; againUntil = run.tick + AGAIN; }
          break;
        case 'strike':
          // The taught blow landed and the hero did not roll: keep the lesson up a little longer.
          if (run.story?.taughtCast === e.cast && !done.has(DONE.roll)) againUntil = run.tick + AGAIN;
          break;
      }
    },
    /** After each game step. */
    tick(run) {
      const { hero } = run, here = `${run.level}:${run.stepName}`;
      // The repeat of a lesson belongs to one fight.
      if (here !== place) { place = here; misses = 0; againUntil = -1; }
      walked += Math.hypot(hero.x - hero.px, hero.z - hero.pz);
      if (walked >= WALKED) done.add(DONE.move);
      if (hero.haste === 1) { runTicks++; if (++ranFor >= RAN) done.add(DONE.run); } else ranFor = 0;
    },
    /** The lesson to show now, or ''. */
    want({ state, run, scene, lessons }) {
      let name = '';
      if (run && state === 'prologue' && run.level === 'temple') name = templeLesson(run);
      else if (run && state === 'prologue') {
        // The prologue does not teach: how to walk until the player walks, the sword to one who leaves the King kneeling.
        // The Dawn's own button is its hint (screens.power).
        if (!done.has(DONE.move)) name = 'move';
        else if (run.stepName === 'king' && kneels(run)) name = 'strike';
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
