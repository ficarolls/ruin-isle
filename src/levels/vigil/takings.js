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
export const HAMMER = { stage: 76, release: 8, reach: 6, caught: 34, squeeze: 76, burst: 112, line: 128, keeper: 118, again: 150, drunk: 180, out: 196, back: 204, gap: 5.5,
  cuts: [0, 76, 118, 150, 196] };

/**
 * The spear, the second fire. He takes the thrown spear in the chest (stick); a step back; he looks down at it and
 * laughs without a sound (look .. draw); his hand closes on the shaft and draws it out slowly (draw .. snap) while the
 * eye is close on him; he snaps it in one hand (snap) and names it at once (line); the Keeper's face (keeper .. again);
 * he drinks the fire from the break, his crown grows (again .. drunk); the row comes back over the Keeper's shoulder
 * (out); both stand off (back .. the end). From the second taking on, a press after a second jumps to the cut back.
 */
export const SPEAR = { release: 10, stick: 22, look: 40, draw: 74, snap: 118, line: 132, keeper: 124, again: 152, drunk: 186, out: 196, back: 204, gap: 5.5,
  stage: 40, cuts: [0, 40, 124, 152, 196] };

/**
 * The Dawn, the third fire. At bay, the Keeper casts the Dawn at him (cast .. fly): it strikes and for a breath it seems
 * to work, he is pressed back and his fires pale (hope .. open); then his rib cage opens like a furnace door and the
 * Dawn bends into it, a sunrise sinking into a pit, and the whole night goes rose from below (open .. shut, rose the
 * swell); the ribs close (shut) and he names it (line); the Keeper's face: the light drained out of his raised hand,
 * he goes down on one knee (keeper .. again); the King again as his crown grows a rose-gold flame (drunk); the row
 * comes back over the Keeper's shoulder (out) and the third pillar sinks; both stand off (back .. the end).
 */
// wide .. keeper: the film's one picture: wide, side-on and low, both nearly silhouettes in the rose light, the arc
// between them; at shut it falls dark within .2 s, his crown alone; half a second of dark before the line.
export const DAWN = { cast: 0, fly: 20, hope: 30, open: 50, rose: 70, wide: 80, shut: 118, line: 150, keeper: 150, again: 182, drunk: 204, out: 214, back: 222,
  gap: 6, stage: 40, cuts: [0, 40, 150, 182, 214] };

/**
 * The sword's flame, the fourth and last fire: here the sword breaks. The Keeper puts everything into one burning stroke
 * (swing); the King catches the burning blade in his bare claws (catch); the flame runs out of the blade into his claws
 * and up his arm, a living river (river); he closes his fist and the blade snaps (snap), a short silence; he drinks the
 * river (drink) and names it (line); close on the Keeper's broken blade: its stump still glows, one ember breathing as
 * the shard breathes in the ending, and the Keeper looks at it (keeper .. out); the row with no fire left and the last
 * pillar (out); the King's stillness follows as after every fourth fire. `long`: this film's own length in ticks.
 */
export const FLAME = { swing: 0, catch: 40, river: 50, snap: 140, drink: 150, line: 160, keeper: 215, again: 275, drunk: 210, out: 275, back: 285, gap: 2.2,
  stage: 40, long: 330, cuts: [0, 40, 215, 275, 275] };

/** Every taking that is a film, by the power's name (POWERS). */
export const TAKINGS = { hammer: HAMMER, spear: SPEAR, dawn: DAWN, fire: FLAME };

/**
 * Where every film is shot, by arena: the King's spot and the way from him to the Keeper. The films were built and
 * accepted here (the court: before the door, the Keeper to the south); shot from where the pair happened to stand, a
 * bowl, the wall or his back could fill the frame. In the film's first tick both move here, unseen (the film cuts in),
 * and at its end back where they stood (script.js).
 */
export const FILM_PLACE = { court: { x: 0, z: -60.5, dx: 0, dz: 1 }, square: { x: 0, z: -2, dx: 0, dz: 1 } };

/** A film's length in ticks: its own, or the King's catch. */
export const filmLong = (run, name) => TAKINGS[name]?.long ?? run.tuning.king.catch;

/** The taking on screen now: { name, beats, t, long } with t in ticks since the loss (with the picture's fraction), or null. */
export function takingNow(run, mix = 0) {
  if (run.stepName !== 'king' || run.story.lossAt == null) return null;
  const king = run.enemies.find(e => e.type === 'shadow');
  if (king?.state !== 'catch') return null;
  const name = run.story.taking ?? 'hammer';
  return { name, beats: TAKINGS[name], t: run.tick - run.story.lossAt + mix, long: filmLong(run, name) };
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
