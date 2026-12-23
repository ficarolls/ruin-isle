// Tavi, the Keeper's pupil, as plain data in run.story.pupil: where he is, where he looks, his pose, whether he has the
// cloak and the sword's fragment. He is no foe and nothing solid: he follows the night and never stands in the way.
// The picture (src/view/stages/vigil/tavi.js) draws him from these numbers; every way out of the prologue, a skip too,
// ends with him in the cloak with the fragment (the water and the shore).
import { COURT, GUARDIAN, STAIR, ground } from './land.js';

// Where he waits: by a lamp on the rim of the square toward the stair while the crowd fights, at the head of the stair for the King.
const HIDE = { x: -10.6, z: -7.6 }, STAIR_HEAD = { x: -3.6, z: STAIR.to + .6 };
const RUN = 6.4 / 60, WALK = 2.2 / 60;                 // metres a tick
// The sacrifice, in ticks of the step `fall` (12 s): he comes to the Keeper, the cloak and the fragment change hands,
// the push, the fall. The lines are said at these ticks.
export const SACRIFICE = {
  come: 60, cloak: 216, given: 300, shard: 318, push: 462, over: 498, long: 720,
  lines: [[330, 'take'], [474, 'no']]
};

/** Turns him toward (x, z). */
function look(p, x, z) {
  const dx = x - p.x, dz = z - p.z, d = Math.hypot(dx, dz);
  if (d > .05) { p.fx = dx / d; p.fz = dz / d; }
}
/** One tick toward (x, z) at most `pace`; true once there. */
function toward(p, x, z, pace) {
  const dx = x - p.x, dz = z - p.z, d = Math.hypot(dx, dz);
  if (d <= pace) { p.x = x; p.z = z; return true; }
  p.x += dx / d * pace; p.z += dz / d * pace;
  look(p, x, z);
  return false;
}
function setPose(p, pose, tick) { if (p.pose !== pose) { p.pose = pose; p.since = tick; } }

/** Each tick of the vigil, after the rules: Tavi follows the night. */
export function followPupil(run, events) {
  const p = run.story.pupil, { hero, stepName: step, tick } = run;
  if (!p || step === 'fall') { if (p && step === 'fall') sacrifice.tick(run); return; }
  const cheer = events.some(e => e.type === 'waveClear' || e.type === 'felled'), duck = events.some(e => e.type === 'flare' || e.type === 'roar' || e.type === 'catch');
  if (step === 'bridge') {
    // Beside the Keeper, a step ahead and to his left (never between him and the eye behind him), running when he runs.
    const sx = hero.fz, sz = -hero.fx, tx = hero.x + hero.fx * 1.1 + sx * 1.6, tz = hero.z + hero.fz * 1.1 + sz * 1.6;
    const far = Math.hypot(tx - p.x, tz - p.z);
    if (far > .25 && ground.walk(tx, tz) < -.3) { toward(p, tx, tz, far > 2 ? RUN : WALK); setPose(p, 'run', tick); }
    else { look(p, hero.x + hero.fx * 6, hero.z + hero.fz * 6); setPose(p, 'idle', tick); }
  } else if (step === 'horde' || step === 'colossus') {
    const guardian = run.enemies.find(e => e.type === 'colossus');
    if (!toward(p, HIDE.x, HIDE.z, RUN)) setPose(p, 'run', tick);
    else if (guardian?.state === 'wake' && guardian.stateTick < 170) { look(p, GUARDIAN.x, GUARDIAN.z); setPose(p, 'point', tick); }
    else if (cheer) setPose(p, 'cheer', tick);
    else if (duck) setPose(p, 'duck', tick);
    else if (p.pose === 'cheer' && tick - p.since < 100 || p.pose === 'duck' && tick - p.since < 60) { /* holds */ }
    else {
      // Hidden by the lamp, watching the Keeper.
      look(p, hero.x, hero.z);
      setPose(p, 'hide', tick);
    }
  } else if (step === 'king') {
    if (!toward(p, STAIR_HEAD.x, STAIR_HEAD.z, RUN)) setPose(p, 'run', tick);
    else if (duck) setPose(p, 'duck', tick);
    else if (p.pose === 'duck' && tick - p.since < 60) { /* holds */ }
    else { look(p, hero.x, hero.z); setPose(p, 'watch', tick); }
  }
  p.y = ground.height(p.x, p.z);
}

// Where the night ends: the east rail of the court, high over the clouds. The scene cuts there from wherever the duel
// ended; the King stands over them, a step behind the Keeper.
const EDGE = { x: COURT.half - .35, z: -57, out: 1 };
export const sacrifice = {
  /** The King's last blow has fallen (or the King knelt for good): the place of the sacrifice is fixed. */
  begin(run) {
    const { hero, story } = run, edge = EDGE, y = ground.height(edge.x, edge.z);
    const keeper = { x: edge.x - edge.out * 1.45, z: edge.z }, boy = { x: edge.x - edge.out * .55, z: edge.z };
    story.sacrifice = { edge, keeper, boy };
    Object.assign(hero, { x: keeper.x, z: keeper.z, px: keeper.x, pz: keeper.z, y, py: y, vx: 0, vy: 0, vz: 0, air: 0, fx: edge.out, fz: 0, state: 'move', stateTick: 0 });
    // Tavi is already beside him when the scene opens.
    Object.assign(story.pupil, { x: boy.x - .2, z: boy.z + .6, y, fx: -edge.out, fz: 0 });
    // The King, alive in both ends, over them: on his knees a moment after a won duel, then up.
    const king = run.enemies.find(e => e.type === 'shadow');
    if (king) Object.assign(king, { x: keeper.x - edge.out * 4.6, z: edge.z - 1.4, px: keeper.x - edge.out * 4.6, pz: edge.z - 1.4,
      fx: edge.out, fz: 0, state: story.end === 'won' ? 'kneel' : 'still', stateTick: 0, stateTicks: 1e6 });
  },
  tick(run) {
    const p = run.story.pupil, s = run.story.sacrifice, t = run.stepTick;
    if (!s) return;
    // The scene holds the Keeper where he kneels; the picture poses him.
    run.hero.still = run.hero.locked = run.tick + 2;
    const king = run.enemies.find(e => e.type === 'shadow');
    if (king?.state === 'kneel' && t >= 150) Object.assign(king, { state: 'still', stateTick: 0 });
    if (t < SACRIFICE.push) {
      // He runs to his master, then stands before him.
      if (!toward(p, s.boy.x, s.boy.z, RUN)) setPose(p, 'run', run.tick);
      else { look(p, s.keeper.x, s.keeper.z); setPose(p, 'stand', run.tick); }
      p.y = ground.height(p.x, p.z);
    } else {
      // Pushed over the edge: out and down into the clouds.
      setPose(p, 'fall', run.tick);
      const k = t - SACRIFICE.push;
      // Out from the wall as he falls, so the mountain's face never meets him.
      p.x = s.boy.x + s.edge.out * Math.min(4.5, k * .05);
      p.y = ground.height(s.boy.x, s.boy.z) + Math.min(.4, k * .03) - Math.max(0, k - 14) ** 2 * .0016;
    }
    // The Keeper takes off his cloak: from here it is on its way to the boy, then his.
    if (t >= SACRIFICE.cloak) run.story.cape = false;
    if (t >= SACRIFICE.given) p.cloak = true;
    if (t >= SACRIFICE.shard) p.shard = true;
  },
};

