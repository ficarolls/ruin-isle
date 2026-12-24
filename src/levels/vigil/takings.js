// The King's takings as small films (design decision 23). One table of beats, in ticks from the loss (story.lossAt),
// that the rules, both bodies, the eye, the row of fires and the dying pillar all read: the two actors and the camera
// stand on one clock, and a cut falls where a movement does.

/**
 * The hammer, the first fire (the whole film lasts tuning.king.catch). The Keeper swings it down from above (from afar
 * he hurls it); the King's claw closes round its head in full flight (reach .. caught); a beat of stillness; he looks
 * at the Keeper and squeezes (squeeze .. burst): the stone glows and bursts between his fingers, its fire runs up his
 * arm into his ribs (burst .. drunk), its fire on the screen breaks (burst); he names it
 * (line); the eye leaves the film for the play's own, turned to the hammer's pillar as it dies (out); both step back to
 * their stance (back .. the end).
 */
export const HAMMER = { reach: 6, caught: 34, squeeze: 76, burst: 112, line: 124, out: 140, drunk: 168, back: 176, cuts: [0, 76, 140] };

/** The taking on screen now: { name, t } with t in ticks since the loss (with the picture's fraction), or null. */
export function takingNow(run, mix = 0) {
  if (run.stepName !== 'king' || run.story.lossAt == null) return null;
  const king = run.enemies.find(e => e.type === 'shadow');
  if (king?.state !== 'catch') return null;
  return { name: 'hammer', beats: HAMMER, t: run.tick - run.story.lossAt + mix, long: run.tuning.king.catch };
}

/** Which shot of the film's cuts stands at t: 0, 1, 2 ... */
export const shotAt = (beats, t) => beats.cuts.findLastIndex(c => t >= c);
