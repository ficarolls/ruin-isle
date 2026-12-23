// Tavi, the Keeper's pupil, as plain data in run.story.pupil: where he is, where he looks, his pose, whether he has the
// cloak and the sword's fragment. He is no foe and nothing solid: he follows the night and never stands in the way.
// The picture (src/view/stages/vigil/tavi.js) draws him from these numbers; every way out of the prologue, a skip too,
// ends with him in the cloak with the fragment (the water and the shore).
import { BRIDGE, GUARDIAN, STAIR, ground } from './land.js';

// Where he waits: by a lamp on the rim of the square toward the stair while the crowd fights, at the head of the stair for the King.
const HIDE = { x: -10.6, z: -7.6 }, STAIR_HEAD = { x: -3.6, z: STAIR.to + .6 }, STAIR_MOUTH = { x: -3.6, z: STAIR.from + 1 };
// He keeps up with his master, whose full run is 11 m/s: a boy's sprint, a little faster when he has fallen behind.
const RUN = 9.5 / 60, CATCH_UP = 12 / 60, WALK = 2.6 / 60;
const SQUARE_EDGE = BRIDGE.foot - 4;               // he waits for the Keeper just on the square                 // metres a tick
// The sacrifice, in ticks of the step `fall` (12 s): he comes to the Keeper, the cloak and the fragment change hands,
// the push, the fall. The lines are said at these ticks.
export const SACRIFICE = {
  come: 150, cloak: 190, given: 280, shard: 300, push: 462, over: 498, near: 540, stand: 548, turn: 600, claws: 640, long: 780,
  // The King comes down the stair from `from` and stands over them at `at` (z), by the tick `near`.
  king: { from: -22, at: 11.2, near: 470 },
  lines: [[320, 'take'], [480, 'no']]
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
  if (step === 'bridge' && run.stepTick > run.tuning.vigil.first.at + 60 && !run.enemies.some(e => e.hp > 0)) {
    // The first shades are gone: he runs ahead toward the square, turns and waves the Keeper on.
    const tx = hero.x * .5, tz = Math.max(SQUARE_EDGE, hero.z - 8);
    if (!toward(p, tx, tz, RUN)) setPose(p, 'run', tick);
    else { look(p, hero.x, hero.z); setPose(p, 'cheer', tick); }
  } else if (step === 'bridge') {
    // Beside the Keeper, a step ahead and to his left (never between him and the eye behind him), running when he runs.
    const sx = hero.fz, sz = -hero.fx, tx = hero.x + hero.fx * 1.1 + sx * 1.6, tz = hero.z + hero.fz * 1.1 + sz * 1.6;
    const far = Math.hypot(tx - p.x, tz - p.z);
    if (far > .25 && ground.walk(tx, tz) < -.3) { toward(p, tx, tz, far > 6 ? CATCH_UP : far > 2 ? RUN : WALK); setPose(p, 'run', tick); }
    else { look(p, hero.x + hero.fx * 6, hero.z + hero.fz * 6); setPose(p, 'idle', tick); }
  } else if (step === 'horde' || step === 'colossus') {
    const guardian = run.enemies.find(e => e.type === 'colossus');
    // Off the bridge along its middle first, then across the square: never over the void.
    const onBridge = p.z > BRIDGE.foot - 1.5, tx = onBridge ? Math.max(-2.5, Math.min(2.5, p.x)) : HIDE.x, tz = onBridge ? BRIDGE.foot - 2.5 : HIDE.z;
    if (!toward(p, tx, tz, RUN) || onBridge) setPose(p, 'run', tick);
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
    // Across the square to the stair's mouth first, then up it: never through the air beside the stair.
    const below = p.z > STAIR_MOUTH.z + .3, tx = below ? STAIR_MOUTH.x : STAIR_HEAD.x, tz = below ? STAIR_MOUTH.z : STAIR_HEAD.z;
    if (!toward(p, tx, tz, RUN) || below) setPose(p, 'run', tick);
    else if (duck) setPose(p, 'duck', tick);
    else if (p.pose === 'duck' && tick - p.since < 60) { /* holds */ }
    else { look(p, hero.x, hero.z); setPose(p, 'watch', tick); }
  }
  p.y = ground.height(p.x, p.z);
}

// Where the night ends: the south edge of the square, where the bridge broke off; open air and cloud below, the stair and
// the dead temple behind. The last blow throws the Keeper down there (the cut on the blow carries it); Tavi runs to him;
// the King comes down the stair behind them.
const EDGE = { x: 0, z: BRIDGE.foot + BRIDGE.stub - .25 };
export const sacrifice = {
  /** The King's last blow has fallen (or the King knelt for good): the place of the sacrifice is fixed. */
  begin(run) {
    const { hero, story } = run, edge = EDGE;
    const keeper = { x: .55, z: edge.z - 1.3 }, boy = { x: -.5, z: edge.z - 1.05 };
    story.sacrifice = { edge, keeper, boy };
    Object.assign(hero, { x: keeper.x, z: keeper.z, px: keeper.x, pz: keeper.z, y: 0, py: 0, vx: 0, vy: 0, vz: 0, air: 0, fx: -1, fz: 0, state: 'move', stateTick: 0 });
    // Held from this very tick: the scene poses him, the player's presses wait.
    hero.still = hero.locked = run.tick + 2;
    // Tavi comes running from the square.
    Object.assign(story.pupil, { x: -4.2, z: edge.z - 9, y: 0, fx: 0, fz: 1, cloak: false, shard: false });
    // The King, alive in both ends, comes down the stair behind them, looming.
    const king = run.enemies.find(e => e.type === 'shadow'), from = SACRIFICE.king.from;
    if (king) Object.assign(king, { x: 0, z: from, px: 0, pz: from, fx: 0, fz: 1, state: 'loom', stateTick: 0, stateTicks: 1e6, move: king.move ?? 'rake', leashed: false });
  },
  tick(run) {
    const p = run.story.pupil, s = run.story.sacrifice, t = run.stepTick, S = SACRIFICE;
    if (!s) return;
    // The scene holds the Keeper where he kneels; the picture poses him.
    run.hero.still = run.hero.locked = run.tick + 2;
    const king = run.enemies.find(e => e.type === 'shadow');
    if (king) {
      const k = Math.min(1, t / S.king.near), z = S.king.from + (S.king.at - S.king.from) * (1 - (1 - k) ** 1.6);
      king.px = king.x; king.pz = king.z;
      king.z = z;
      king.fx = 0; king.fz = 1;
    }
    if (t < S.push) {
      // He runs to his master, then stands before him.
      if (!toward(p, s.boy.x, s.boy.z, RUN * 1.15)) setPose(p, 'run', run.tick);
      else { look(p, s.keeper.x, s.keeper.z); setPose(p, 'stand', run.tick); }
      p.y = 0;
    } else {
      // Pushed over the broken edge: out and down into the cloud.
      setPose(p, 'fall', run.tick);
      const k = t - S.push;
      p.z = s.boy.z + Math.min(3.2, k * .06);
      p.y = Math.min(.35, k * .03) - Math.max(0, k - 12) ** 2 * .0014;
      p.fx = 0; p.fz = -1;
    }
    // The Keeper takes off his cloak: from here it is on its way to the boy, then his.
    if (t >= S.cloak) run.story.cape = false;
    if (t >= S.given) p.cloak = true;
    if (t >= S.shard) p.shard = true;
  },
};
