// The King's takings as small films (design decision 23). One table of beats, in ticks from the loss (story.lossAt),
// that the rules, both bodies, the eye, the row of fires and the dying pillar all read: the two actors and the camera
// stand on one clock, and a cut falls where a movement does.

/**
 * The hammer, the first fire (the whole film lasts tuning.king.catch). The Keeper swings it down from above (from afar
 * he hurls it); the King's claw closes round its head in full flight (reach .. caught); a beat of stillness; at the cut
 * to the King close (squeeze) both bodies stand in the far staging (stage(): the Keeper some metres off, the hammer in
 * the claw before the King's eyes), he squeezes until the stone bursts between his fingers (burst); he names it at once
 * (line); the Keeper's face for half a second (keeper .. again); the King again as the fire runs up his arm into his
 * ribs and his crown grows (drunk); the row of fires comes back and the taken one breaks with the cut back over the
 * Keeper's shoulder (out), where the hammer's pillar dies; both step back to their stance (back .. the end).
 */
export const HAMMER = { release: 8, reach: 6, caught: 34, squeeze: 76, burst: 112, line: 128, keeper: 118, again: 150, drunk: 180, out: 196, back: 204, gap: 5.5,
  cuts: [0, 76, 118, 150, 196] };

/** The taking on screen now: { name, t } with t in ticks since the loss (with the picture's fraction), or null. */
export function takingNow(run, mix = 0) {
  if (run.stepName !== 'king' || run.story.lossAt == null) return null;
  const king = run.enemies.find(e => e.type === 'shadow');
  if (king?.state !== 'catch') return null;
  return { name: 'hammer', beats: HAMMER, t: run.tick - run.story.lossAt + mix, long: run.tuning.king.catch };
}

/** Which shot of the film's cuts stands at t: 0, 1, 2 ... */
export const shotAt = (beats, t) => beats.cuts.findLastIndex(c => t >= c);

/**
 * Where a film puts the Keeper: `gap` metres from the King, as near the way he stands now as the ground allows (round
 * the King in steps of 15 degrees), on the King's own floor, clear of walls and the court's bowls. `walk` and `height`
 * from the place's ground, `clear(x, z)` for its furniture. Gives { x, z }, or null when nowhere fits.
 */
export function stage(king, hero, gap, { walk, height, clear = () => true }) {
  const base = Math.atan2(hero.x - king.x, hero.z - king.z), floor = height(king.x, king.z);
  for (let i = 0; i <= 12; i++) for (const s of i ? [1, -1] : [1]) {
    const a = base + s * i * Math.PI / 12, x = king.x + Math.sin(a) * gap, z = king.z + Math.cos(a) * gap;
    if (walk(x, z) <= -.8 && Math.abs(height(x, z) - floor) < .3 && clear(x, z)) return { x, z };
  }
  return null;
}
