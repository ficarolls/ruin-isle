// The cloak as a wing: past the top of a jump, while jump is held, the hero glides.
// It falls at most 1.5 m/s, flies 7 m/s where he faces and turns 120° a second towards the stick: a range of
// height × 4.6. Warm air lifts an open cloak. A strike or a dash folds it; it opens again on a new hold.

import { DT } from './space.js';

export const GLIDE = {
  fall: 1.5,                    // m/s down at most, once open
  speed: 7,                     // m/s forward
  turn: 120 * Math.PI / 180,    // a second, at a full stick
  catch: 3.2,                   // how fast the speed comes to 7 m/s, a second: the cloak catches the air in about .3 s
  brake: 30,                    // m/s² that slow a fall to 1.5 m/s
  lift: 14,                     // m/s² of warm air, up to its rise
  reset: 12,                    // ticks of open cloak that start the height of a fall again
  wind: 4.5,                    // m from a closed part where its wind starts to turn the flier
  hover: 3.5,                   // m/s forward in warm air: the cloak rides the column instead of crossing it
  pull: 1.6,                    // m/s that warm air draws a flier towards its middle
  home: 14 * Math.PI / 180,     // a second: how the first flight's caught cloak bends toward its landing place
  sink: 40,                     // m before its landing place where the caught cloak starts to sink to it
  held: 12,                     // m over the ground where warm air takes a shut cloak's fall and sets him down
  linger: 60                    // ticks after the warm air carried him that a cloak let go still falls in its care
};

/** The column of warm air the hero is in, if any. */
// A column on a crag begins at its foot `y0`: under it there is no warm air.
const columnAt = (run, level) => level.warm?.(run).find(w => Math.hypot(run.hero.x - w.x, run.hero.z - w.z) < w.r && run.hero.y < w.top + 2 &&
  run.hero.y > (w.y0 ?? -Infinity) - 2);

const turnToward = (hero, x, z, most) => {
  const now = Math.atan2(hero.fx, hero.fz), want = Math.atan2(x, z);
  let d = want - now;
  d = Math.atan2(Math.sin(d), Math.cos(d));
  const a = now + Math.max(-most, Math.min(most, d));
  // Keep engine-specific last bits out of the stride and the next turn.
  hero.fx = Math.round(Math.sin(a) * 1e10) / 1e10;
  hero.fz = Math.round(Math.cos(a) * 1e10) / 1e10;
};

/**
 * Opens, keeps or folds the cloak, and flies the hero forward when it is open.
 * `level` gives `slide`, `warm(run)` and `closedGap(x, z)`. Returns whether the hero glides this tick.
 */
export function glide(run, level, input, events) {
  const { hero } = run;
  // An open cloak the story caught for him (the first leap, levels/isle/meadow/script.js) stays open until he stands
  // again or closes it on purpose: a short press of jump (under .2 s) folds it; holding jump is harmless (a blind player
  // pressed jump once more in the air, the cloak shut, and he fell 45 m on the very first leap).
  if (!hero.air) { hero.cloakAuto = false; delete hero.autoPress; }
  const down = !!run.buttons.jumpHeld;
  if (hero.cloakAuto && hero.cloak > 0) {
    if (down && !hero.jumpWas) hero.autoPress = run.tick;
    if (!down && hero.autoPress !== undefined) {
      if (run.tick - hero.autoPress < 12) { hero.cloakAuto = false; hero.folded = true; }
      delete hero.autoPress;
    }
  }
  hero.jumpWas = down;
  const held = down || !!hero.cloakAuto;
  if (!held || !hero.air) hero.folded = false;
  // A strike or a dash in the air folds the cloak until jump is pressed and held again.
  // The press is spent on the fold, so a strike that cannot start in the air does not wait for the ground.
  const forced = run.buffer.strike || run.buffer.dash || hero.state !== 'move' || run.status !== 'play';
  if (hero.cloak && (run.buffer.strike || run.buffer.dash || hero.state !== 'move')) {
    hero.folded = true;
    if (hero.state === 'move') run.buffer.strike = run.buffer.dash = false;
  }
  // On the isle the cloak opens only once the first fire burns (world.md); the lab's yard has it from the start.
  // Young Halden of a memory has no cloak to fly with: he stays on the terrace.
  const open = level.rules.glide && (level.lab || !level.isle || run.lit?.length > 0) && !run.story?.young && run.status === 'play' && hero.air > 0 && (hero.vy <= 0 || hero.cloak > 0) && hero.state === 'move' && held && !hero.folded;
  if (!open) {
    if (hero.cloak) {
      events.push({ type: 'cloak', open: false, x: hero.x, z: hero.z, y: hero.y });
      // Let go high: where it closed, for the lesson below. Folded by a blow, a hit or a pause: no lesson this fall.
      if (!held && !forced && hero.air && level.isle) {
        hero.closedAt = hero.y;
        // Let go in the warm air or just out of it (at its top the cloak rides out of the column): the air sets him down.
        if (hero.warmAt !== undefined && run.tick - hero.warmAt <= GLIDE.linger) hero.warmFall = true;
      }
      else if (hero.air) hero.fallTaught = true;
    }
    hero.cloak = 0;
    // A fall with the cloak shut, 6 m after a glide let go or 12 m from any height: Flick shouts that it opens again, and
    // the cloak flutters, the first three times a game (run.taught.reopen counts them). The rule stays: a fall is a fall.
    if (!hero.air) { delete hero.fallTaught; delete hero.warmFall; delete hero.warmHeld; }
    if (hero.closedAt !== undefined && (!hero.air || held || forced)) delete hero.closedAt;
    const taught = run.taught?.reopen === true ? 1 : run.taught?.reopen ?? 0;
    const canFly = level.isle && level.rules.glide && run.lit?.length > 0 && !run.story?.young && run.status === 'play';
    const drop = hero.closedAt !== undefined ? hero.closedAt - hero.y > 6 : (hero.top ?? hero.y) - hero.y > 12;
    if (canFly && hero.air && !held && !forced && !hero.fallTaught && drop && taught < 3) {
      run.taught = { ...(run.taught ?? {}), reopen: taught + 1 };
      hero.fallTaught = true;
      delete hero.closedAt;
      events.push({ type: 'say', line: 'cloakAgain', always: true, interrupt: true }, { type: 'cloakHint', x: hero.x, z: hero.z, y: hero.y });
    }
    return false;
  }
  if (!hero.cloak) {
    // Open again: a fall that comes later is judged again when it is let go (the warm air's care is not kept).
    delete hero.warmFall;
    delete hero.warmHeld;
    // A press older than the cloak is forgotten: only one made in the glide folds it.
    run.buffer.strike = false;
    hero.glideSpeed = Math.hypot(hero.vx ?? 0, hero.vz ?? 0);
    events.push({ type: 'cloak', open: true, x: hero.x, z: hero.z, y: hero.y, ...(hero.cloakAuto ? { auto: true } : {}) });
  }
  hero.cloak++;
  if (hero.cloak >= GLIDE.reset) hero.top = hero.y;
  const size = Math.min(1, Math.hypot(input.x ?? 0, input.z ?? 0));
  // The first flight's caught cloak bends gently to where it lands him (the Hearth's fire place) while he only holds
  // forward or nothing; his own steering always wins (holding forward he flew over the whole village).
  const goal = hero.cloakAuto ? level.firstLanding : null;
  const steering = size > .15 && (input.x * hero.fx + input.z * hero.fz) / size < .94;
  if (goal && !steering) {
    const gx = goal.x - hero.x, gz = goal.z - hero.z, d = Math.hypot(gx, gz);
    if (d > 1) turnToward(hero, gx / d, gz / d, GLIDE.home * DT);
  } else if (size > .15) turnToward(hero, input.x, input.z, GLIDE.turn * DT * size);
  // Near a closed part its wind turns him back, at every height.
  const gap = level.closedGap?.(hero.x, hero.z) ?? Infinity;
  if (gap < GLIDE.wind) {
    const e = .05, gx = level.closedGap(hero.x + e, hero.z) - level.closedGap(hero.x - e, hero.z);
    const gz = level.closedGap(hero.x, hero.z + e) - level.closedGap(hero.x, hero.z - e), g = Math.hypot(gx, gz) || 1;
    turnToward(hero, gx / g, gz / g, GLIDE.turn * 2 * DT);
  }
  const column = columnAt(run, level);
  hero.glideSpeed += ((column ? GLIDE.hover : GLIDE.speed) - hero.glideSpeed) * Math.min(1, GLIDE.catch * DT);
  const stride = hero.glideSpeed * DT;
  let dx = hero.fx * stride, dz = hero.fz * stride;
  if (column) {
    const cx = column.x - hero.x, cz = column.z - hero.z, d = Math.hypot(cx, cz);
    if (d > .5) { dx += cx / d * GLIDE.pull * DT; dz += cz / d * GLIDE.pull * DT; }
  }
  level.slide(hero, dx, dz, run.tuning.hero.radius, run.gates, run.solids);
  return true;
}

/** The fall speed of an open cloak after one tick, in warm air or out of it; `gravity` is the jump's, in m/s². */
export function glideFall(run, level, gravity) {
  const { hero } = run;
  const column = columnAt(run, level);
  // Over the last 40 m of the first flight the caught cloak sinks so that it sets him down at its landing place.
  const goal = hero.cloakAuto && !column ? level.firstLanding : null;
  if (goal) {
    const d = Math.hypot(goal.x - hero.x, goal.z - hero.z), above = hero.y - goal.y;
    if (d < GLIDE.sink && above > 0) {
      const want = -Math.min(GLIDE.fall * 3, above / Math.max(.4, d / Math.max(1, hero.glideSpeed ?? GLIDE.speed)));
      if (want < -GLIDE.fall) return Math.max(want, hero.vy - gravity * DT);
    }
  }
  if (column) hero.warmAt = run.tick;
  if (column && hero.y < column.top) {
    // The rise fades over the last 4 m, so the cloak floats at the top instead of bouncing.
    const rise = column.rise * Math.min(1, (column.top - hero.y) / 4);
    return Math.min(rise, hero.vy + GLIDE.lift * DT);
  }
  if (hero.vy > -GLIDE.fall) return Math.max(-GLIDE.fall, hero.vy - gravity * DT);
  return Math.min(-GLIDE.fall, hero.vy + GLIDE.brake * DT);
}

/**
 * A fall with the cloak shut through a burning fire's warm air: near the ground the air takes it and sets him down
 * softly, as an open cloak would (one let go at the top of the camp fire's column died in his first village, the
 * shout to open it came .7 s before the ground). So does a cloak let go within a second of riding it. Any other fall
 * is a fall: off a roof he can still die.
 * `vy` is the fall's speed after this tick, `under` the support below. Returns the speed the air leaves him.
 */
export function warmCatch(run, level, vy, under, events) {
  const { hero } = run;
  if (hero.cloak || !level.isle || !under || vy >= -GLIDE.fall) return vy;
  const above = hero.y - under.y;
  if (!(hero.warmFall || columnAt(run, level)) || above > GLIDE.held || above <= 0) return vy;
  // Slowed so that he comes down at an open cloak's speed; the height of the fall counts from here, as in a glide.
  if (!hero.warmHeld) events?.push({ type: 'warmCatch', x: hero.x, z: hero.z, y: hero.y, ground: under.y });
  hero.top = hero.y;
  // For the picture: the shut cloak flutters half open while the air holds him.
  hero.warmHeld = true;
  const slow = (vy * vy - GLIDE.fall * GLIDE.fall) / (2 * Math.max(.5, above - .3));
  return Math.min(-GLIDE.fall, vy + slow * DT);
}
