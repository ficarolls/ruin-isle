// Helpers for the cave's tests (not a test file itself): a run standing in the cave, placing the hero, walking.
import { LEVELS } from '../src/levels/index.js';
import { createRun, step } from '../src/sim.js';
import { floor } from '../src/levels/ground.js';
import { SPOTS, land } from '../src/levels/isle/cave/land.js';

const isle = LEVELS.isle;

/** A run standing in the cave at `at`, with the meadow lit (the cave second) unless `lit` says more. */
export function caveRun(at = SPOTS.mouth, { lit = ['meadow'], powers = {}, seed = 1 } = {}) {
  const run = createRun({ level: 'isle', seed });
  run.tale.phase = 'isle';
  run.lit = [...lit];
  Object.assign(run.powers, { spear: true, ...powers });
  isle.goTo(run, 'cave', []);
  isle.setup(run, 'play');
  place(run, at);
  return run;
}
export function place(run, at) {
  const y = at.y ?? land(at.x, at.z);
  Object.assign(run.hero, { x: at.x, z: at.z, y, px: at.x, pz: at.z, py: y, vy: 0, air: 0, safe: { x: at.x, z: at.z, y, support: floor(run, at.x, at.z, y)?.id ?? 0 } });
  return run;
}
/** Walks toward `to` for at most `ticks`; true when there. */
export function walk(run, to, ticks = 600, extra = {}) {
  for (let t = 0; t < ticks; t++) {
    const d = Math.hypot(to.x - run.hero.x, to.z - run.hero.z);
    if (d < .25) return true;
    step(run, { x: (to.x - run.hero.x) / d, z: (to.z - run.hero.z) / d, ...extra });
  }
  return false;
}
