// Tavi, the Keeper's pupil, as plain data in run.story.pupil: where he is, where he looks, his pose, whether he has the
// cloak and the sword's fragment. He is no foe and nothing solid: he follows the night and never stands in the way.
// The picture (src/view/stages/vigil/tavi.js) draws him from these numbers; every way out of the prologue, a skip too,
// ends with him in the cloak with the fragment (the water and the shore).
import { BRIDGE, GUARDIAN, STAIR, ground } from './land.js';

// Where he waits: by a lamp on the rim of the square toward the stair while the crowd fights, at the head of the stair for the King.
const HIDE = { x: -10.6, z: -7.6 }, STAIR_HEAD = { x: -3.6, z: STAIR.to + .6 }, STAIR_MOUTH = { x: -3.6, z: STAIR.from + 1 };
// His way to the stair once the guardian has fallen (the King's step): the fallen statue must leave it free.
export const PUPIL_WAY = [HIDE, STAIR_MOUTH];
// A boy's run, in metres a tick: his top speed is below his master's full run (11 m/s), so at a long sprint he falls
// behind and catches up when the Keeper slows. He never jumps to a speed: ACCEL is how much it may change in a tick.
const RUN = 8.6 / 60, WALK = 2.6 / 60, ACCEL = 16 / 3600;
const SQUARE_EDGE = BRIDGE.foot - 4, LEAD = 2.8;
// The bridge's first parapet lantern (src/view/stages/vigil/bridge.js LANTERN: every 6 m from the foot, 3.5 m in).
const LANTERN_FIRST = BRIDGE.foot + 3.5;               // he waits for the Keeper just on the square                 // metres a tick
// The sacrifice, in ticks of the step `fall` (about 34 s), slow and clearly placed: the boy runs to the Keeper; the King
// comes down and stops ten steps away, sure of himself; the Keeper on one knee, face to face with the boy, gives him
// the broken sword, then his cloak (from here the eye is Tavi's); stands; only then the King runs, and the Keeper, his
// hands on the boy's chest, says his last word and pushes him over the edge, turns and holds the King. The lines are
// said at these ticks. `hands`: his hands come to the boy's chest; `rise`: he stands up.
export const SACRIFICE = {
  // Timed to the lines as they are said (each on screen for its voice and .4 s, or its reading time if longer).
  // The ending (storyboard cards 9-20): the King over him ("over"); his mask cracks (crack); Tavi runs in between them
  // (run .. between), arms wide before that huge shape, and is led back (back); the farewell; the push; the fall; the
  // temple's lights die from below (lights); four sparks leave the dome (sparks); the dark temple, his ribs alone (alone).
  come: 150, crack: 432, run: 560, between: 650, back: 700, shard: 980, cloak: 1170, given: 1260, rise: 1600, hands: 1740, push: 1924,
  over: 1960, near: 2002, stand: 2010, turn: 2062, claws: 2102, lights: 2146, sparks: 2400, alone: 2730, dark: 2760, long: 2822,
  // The King comes down the stair from `from`, stops at `at` (z, ten steps from them) by `stop`; at `run` he runs at
  // them, to `near` (z) by `reach`, and stands over the edge.
  king: { from: -22, at: 6.2, stop: 220, run: 1720, near: 11.2, reach: 1920 },
  lines: [[200, 'over'], [730, 'look'], [960, 'blade'], [1228, 'keeper'], [1420, 'cant'], [1582, 'can'], [1774, 'live'], [1936, 'master']]
};

/** Turns him toward (x, z). */
function look(p, x, z) {
  const dx = x - p.x, dz = z - p.z, d = Math.hypot(dx, dz);
  if (d > .05) { p.fx = dx / d; p.fz = dz / d; }
}
/**
 * One tick toward (x, z), at most `pace` metres a tick: he runs there by himself, speeding up and slowing down within
 * ACCEL, easing in as he arrives, never stepping off the stone. His speed (p.vx, p.vz, metres a second) is what the
 * picture's step cycle follows. True once there and still.
 */
function toward(p, x, z, pace, carry = null) {
  const dx = x - p.x, dz = z - p.z, d = Math.hypot(dx, dz);
  // `carry`: the speed of the place he keeps to (his master's, metres a tick), so he holds it instead of trailing.
  const want = Math.min(pace, d * .09), cx = carry?.x ?? 0, cz = carry?.z ?? 0;
  let wx = (d > 1e-6 ? dx / d * want : 0) + cx, wz = (d > 1e-6 ? dz / d * want : 0) + cz;
  const top = Math.hypot(wx, wz);
  if (top > pace) { wx *= pace / top; wz *= pace / top; }
  let vx = (p.vx ?? 0) / 60, vz = (p.vz ?? 0) / 60;
  // He sees the parapet coming: if he could not stop before it at his limit, he brakes now instead of running into it.
  const v = Math.hypot(vx, vz);
  if (v > 1e-6) {
    const stop = v * v / (2 * ACCEL) + .15;
    if (ground.walk(p.x + vx / v * stop, p.z + vz / v * stop) > -.25) { wx = 0; wz = 0; }
  }
  let ax = wx - vx, az = wz - vz;
  const a = Math.hypot(ax, az);
  if (a > ACCEL) { ax *= ACCEL / a; az *= ACCEL / a; }
  vx += ax; vz += az;
  p.px = p.x; p.pz = p.z;
  // At the parapet itself he brakes within his limit; only a speed below it stops at once.
  let nx = p.x + vx, nz = p.z + vz;
  if (ground.walk(nx, nz) > -.05) {
    const v1 = Math.hypot(vx, vz), keep = Math.max(0, v1 - ACCEL) / (v1 || 1);
    vx *= keep; vz *= keep; nx = p.x + vx; nz = p.z + vz;
    if (ground.walk(nx, nz) > -.05) { vx = vz = 0; nx = p.x; nz = p.z; }
  }
  p.x = nx; p.z = nz;
  p.vx = vx * 60; p.vz = vz * 60;
  if (Math.hypot(vx, vz) > .004) look(p, p.x + vx * 60, p.z + vz * 60);
  return d < .3 && Math.hypot(vx, vz) < .01;
}
/** Stands still: his speed goes out within ACCEL. */
function stand(p) { toward(p, p.x + (p.vx ?? 0) / 60 * 2, p.z + (p.vz ?? 0) / 60 * 2, 0); }
function setPose(p, pose, tick) { if (p.pose !== pose) { p.pose = pose; p.since = tick; } }

/** Each tick of the vigil, after the rules: Tavi follows the night. */
export function followPupil(run, events) {
  const p = run.story.pupil, { hero, stepName: step, tick } = run;
  // Where he stood last tick: the picture moves him between the two.
  if (p) { p.px = p.x; p.pz = p.z; }
  if (!p || step === 'fall') { if (p && step === 'fall') sacrifice.tick(run); return; }
  const cheer = events.some(e => e.type === 'waveClear' || e.type === 'felled'), duck = events.some(e => e.type === 'flare' || e.type === 'roar' || e.type === 'catch' || e.type === 'caught');
  if (step === 'bridge' && run.stepTick > run.tuning.vigil.first.at + 60 && !run.enemies.some(e => e.hp > 0)) {
    // The first shades are gone: he runs ahead toward the square, turns and waves the Keeper on.
    const tx = hero.x * .5, tz = Math.max(SQUARE_EDGE, hero.z - 8);
    if (!toward(p, tx, tz, RUN)) setPose(p, 'run', tick);
    else { look(p, hero.x, hero.z); setPose(p, 'cheer', tick); }
  } else if (step === 'bridge') {
    // Near his master, where the eye finds him: 2.8 m ahead and 1.5 m to the side of the Keeper's line, on the side away
    // from the parapet the Keeper keeps to. When the Keeper stops he comes to stand beside him and looks at him. Fallen
    // behind at a long sprint, he runs by the parapet, out of the eye's way. When shades are near he runs back behind
    // his master to a lantern of the parapet, crouches and peeks.
    if (Math.abs(hero.x) > 1.2) p.side = -Math.sign(hero.x);
    p.side ??= -1;
    const keeperRuns = Math.hypot(hero.vx ?? 0, hero.vz ?? 0) > .5;
    p.still = keeperRuns ? 0 : (p.still ?? 0) + 1;
    const shades = run.enemies.some(e => e.hp > 0 && e.state !== 'dead' && Math.hypot(e.x - hero.x, e.z - hero.z) < 14);
    let tx, tz, pose = 'run';
    if (shades) {
      // A lantern of the parapet just behind the Keeper (the bridge's lanterns, every 6 m from the foot): near him,
      // never back where the eye stands.
      let k = Math.round((hero.z + 2.5 - LANTERN_FIRST) / 6);
      if (LANTERN_FIRST + k * 6 + .9 > hero.z + 4.5) k--;
      tx = p.side * (BRIDGE.half - .7); tz = Math.min(BRIDGE.south - 2, LANTERN_FIRST + Math.max(0, k) * 6 + .9);
      pose = 'hide';
    } else if (p.still > 24) { tx = hero.x + p.side * 1.4; tz = hero.z - .3; pose = 'idle'; }
    else {
      const behind = p.z > hero.z + .5;
      tx = behind ? p.side * (BRIDGE.half - .35) : hero.x + p.side * 1.5;
      tz = Math.max(SQUARE_EDGE, hero.z - LEAD);
    }
    tx = Math.max(-(BRIDGE.half - .35), Math.min(BRIDGE.half - .35, tx));
    const carry = pose === 'run' ? { x: (hero.vx ?? 0) / 60, z: (hero.vz ?? 0) / 60 } : null;
    const far = Math.hypot(tx - p.x, tz - p.z), there = toward(p, tx, tz, far > 1 || carry ? RUN : WALK, carry);
    if (!there && Math.hypot(p.vx, p.vz) > .5) setPose(p, 'run', tick);
    else {
      look(p, hero.x, hero.z);
      setPose(p, pose === 'run' ? 'idle' : pose, tick);
    }
  } else if (step === 'horde' || step === 'colossus') {
    const guardian = run.enemies.find(e => e.type === 'colossus');
    // Off the bridge along its middle first, then across the square: never over the void.
    const onBridge = p.z > BRIDGE.foot - 1.5, tx = onBridge ? Math.max(-2.5, Math.min(2.5, p.x)) : HIDE.x, tz = onBridge ? BRIDGE.foot - 2.5 : HIDE.z;
    if (!toward(p, tx, tz, RUN) || onBridge) setPose(p, 'run', tick);
    else if (guardian?.state === 'wake' && guardian.stateTick < 170) { look(p, GUARDIAN.x, GUARDIAN.z); setPose(p, 'point', tick); }
    else if (cheer) setPose(p, 'cheer', tick);
    else if (duck) setPose(p, 'duck', tick);
    else if (p.pose === 'cheer' && tick - p.since < 100 || p.pose === 'duck' && tick - p.since < 60) { /* holds */ }
    else if (p.pose === 'hide' && tick - p.since > 420) setPose(p, 'cheer', tick);   // a wave now and then: here I am
    else {
      // Hidden by the lamp, watching the Keeper.
      look(p, hero.x, hero.z);
      setPose(p, 'hide', tick);
    }
  } else if (step === 'king') {
    // The way up: while the King waits and the Keeper is still below, Tavi runs to the stair's foot, turns and waves his
    // lantern ("Up there, Master!"). Once the Keeper climbs, he follows: never through the air beside the stair.
    const keeperBelow = hero.z > STAIR.from - 1 && run.story.wakeAt === null;
    if (keeperBelow) {
      if (!toward(p, STAIR_MOUTH.x, STAIR_MOUTH.z + .4, RUN)) setPose(p, 'run', tick);
      else { look(p, hero.x, hero.z); setPose(p, 'cheer', tick); }
      p.y = ground.height(p.x, p.z);
      return;
    }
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
    Object.assign(story.pupil, { x: -4.2, z: edge.z - 9, px: -4.2, pz: edge.z - 9, vx: 0, vz: 0, y: 0, fx: 0, fz: 1, cloak: false, shard: false });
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
      const K = S.king, come = Math.min(1, t / K.stop), dash = Math.max(0, Math.min(1, (t - K.run) / (K.reach - K.run)));
      const z = t < K.run ? K.from + (K.at - K.from) * (1 - (1 - come) ** 1.6) : K.at + (K.near - K.at) * dash * dash;
      king.px = king.x; king.pz = king.z;
      king.z = z;
      king.fx = 0; king.fz = 1;
    }
    const between = { x: .1, z: s.keeper.z - 5.2 };            // the middle between the King's claws and his master
    if (t < S.run) {
      // Frozen on the square, he watches the King stand over his master.
      look(p, 0, king?.z ?? 0); setPose(p, 'stand', run.tick);
      p.y = 0;
    } else if (t < S.back) {
      // His bravest moment: he runs in between them and stands, arms wide, his little lantern before that huge shape.
      if (t < S.between && !toward(p, between.x, between.z, RUN * 1.5)) setPose(p, 'run', run.tick);
      else { p.vx = p.vz = 0; look(p, 0, king?.z ?? 0); setPose(p, 'cheer', run.tick); }
      p.y = 0;
    } else if (t < S.push) {
      // Led back to the edge by his master's hand, he stands before him.
      if (!toward(p, s.boy.x, s.boy.z, RUN * .7)) setPose(p, 'run', run.tick);
      else { look(p, s.keeper.x, s.keeper.z); setPose(p, 'stand', run.tick); }
      p.y = 0;
    } else {
      // Pushed over the broken edge: out and down into the cloud.
      setPose(p, 'fall', run.tick);
      p.vx = p.vz = 0;
      const k = t - S.push;
      // Slow, as in a dream: the shot falls with him and the edge stays above, against the moon (card 17).
      p.z = s.boy.z + Math.min(4.2, k * .05);
      // About 4 m in the shot itself; out of it he drops fast into the cloud.
      p.y = Math.min(.35, k * .03) - Math.max(0, k - 12) ** 2 * .00009 - Math.max(0, t - S.lights) ** 2 * .003;
      p.fx = 0; p.fz = -1;
    }
    // The Keeper takes off his cloak: from here it is on its way to the boy, then his.
    if (t >= S.cloak) run.story.cape = false;
    if (t >= S.given) p.cloak = true;
    if (t >= S.shard) p.shard = true;
  },
};
