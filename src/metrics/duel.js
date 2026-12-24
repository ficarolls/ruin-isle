// How a fight with a boss stands, for the place summary (docs/metrics.md): the share of its health left, whether the
// hero beat it and how it ended (won, lost, or late: ran out of its time); in the vigil also how many of the four powers
// the King took. Plain data in, plain data out: the app and the tests read it the same way.

/** The boss of a run: one whose type is in `bosses` or that is marked as one. */
export const bossOf = (run, bosses) => run?.enemies.find(e => bosses[e.type] !== undefined || e.boss) ?? null;

/**
 * Writes the reading into `out` and returns it, or null when the step has neither a boss nor powers. `step`: the step
 * the reading is for. The King's end comes in the tick the step turns to `fall`, so his result is read for `king` then;
 * `fall` itself is no fight and carries no boss result (the King stands in it, looming).
 */
export function duelOf(run, out, bosses, step = run?.stepName) {
  if (!run) return null;
  const { story } = run, foe = step === 'fall' ? null : bossOf(run, bosses);
  if (!foe && !story.powers) return null;
  for (const key of Object.keys(out)) delete out[key];
  if (story.powers) out.powers_taken = Object.values(story.powers).filter(on => !on).length;
  if (foe) {
    const ending = story.end === 'lost' && story.late ? 'late' : ['won', 'lost', 'late'].includes(story.end) ? story.end : undefined;
    const beaten = ending === 'won' || foe.hp <= 0;
    Object.assign(out, { foe_left: beaten ? 0 : Math.round(Math.max(0, foe.hp) / foe.maxHp * 100), foe_beaten: beaten });
    if (ending) out.fight_end = ending;
  }
  return out;
}
