// One travel master for the guardian. The rules move the body only by the table baked from its clips
// (tools/guardian_gait.mjs), so the view can play the same clips with planted feet. A walk is whole steps:
// a start, at least the loop's first step or the stop's, and a stop. Decisions fall only where a foot plants.
// Everything here is plain numbers on the enemy, so a run stays JSON and replays tick for tick.
import { GAIT } from './levels/vigil/gait.js';

const distance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const direction = (a, b) => Math.atan2(b.x - a.x, b.z - a.z);
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
const yawOf = e => Math.atan2(e.fx, e.fz);
const face = (e, angle) => Object.assign(e, { fx: Math.sin(angle), fz: Math.cos(angle) });
const DEG = Math.PI / 180;

/** The walk loop's own speed, m/s; the rules' pace plays it faster or slower. */
export const WALK = GAIT.WalkLoop.z.at(-1) / GAIT.WalkLoop.ticks * 60;
const LOOP = GAIT.WalkLoop.ticks, HALF = LOOP / 2, STEP = GAIT.WalkLoop.z[HALF];
const START = GAIT.WalkStart.z.at(-1), STOP = GAIT.WalkStop.z.at(-1);
/** The shortest walk: a start and a stop, one step each. Nearer than this he turns on his feet instead. */
export const SHORTEST = START + STOP;
// He may turn the body on planted feet this far; past it he steps round. A walk bends at most this much a second.
// Round a solid he bends his walk twice as hard as toward the Keeper.
const WAIT = 40;
const TWIST = 30 * DEG, BEND = 14 * DEG / 60, BEND_ROUND = 28 * DEG / 60, LEAVE = 50 * DEG, RATE = .006;

export const newGait = e => ({ clip: null, t: 0, rate: 1, scale: 1, feet: yawOf(e), blocked: 0, wall: false, at: -1, loops: 0, pt: 0, pclip: null, pyaw: yawOf(e) });

export function sample(list, t) {
  const i = Math.min(list.length - 2, Math.floor(t)), k = t - i;
  return list[i] + (list[i + 1] - list[i]) * k;
}

function begin(g, clip, scale = 1) {
  Object.assign(g, { clip, t: 0, scale, blocked: 0 });
  if (clip === 'WalkStart') g.wall = false;
}

function turnClip(off) {
  const side = off > 0 ? 'L' : 'R', small = GAIT['Turn45' + side];
  return Math.abs(off) <= 67.5 * DEG && small ? 'Turn45' + side : 'Turn90' + side;
}

/**
 * Advance the guardian's feet one tick. `to` is where to walk (or null), `stop` how near to stop,
 * `via` a point to steer by on the way (round a solid), `exact` whether to stop nearest to the place rather than short of it, `face` what to look at when standing, `pace` m/s, `turn` the most °/s, `move(dx, dz)` the arena's slide.
 * Returns the gait, whose `clip` is null when he stands in his stance.
 */
export function stride(e, events, { to = null, via = null, stop = 0, exact = false, face: look = null, pace, turn, move, event, tick, limp = null, clear = () => true }) {
  let g = e.gait ??= newGait(e);
  // Anything else he did since the last tick (a blow, a stagger, a scene) ends the walk: he stands in his stance again.
  if (g.at !== tick - 1) g = e.gait = newGait(e);
  g.at = tick;
  // Where this tick starts, so that a picture between two ticks can play the clip and the facing in between.
  Object.assign(g, { pt: g.t, pclip: g.clip, pyaw: yawOf(e) });
  const cap = turn * DEG / 60;
  // A limping guardian walks his limp's own loop (the dragged leg's), started and stopped by the walk's own steps.
  const loop = limp && GAIT['LimpLoop' + limp.toUpperCase()] ? 'LimpLoop' + limp.toUpperCase() : 'WalkLoop';
  const own = GAIT[g.clip ?? ''], speed = own?.z && /Loop/.test(g.clip) ? own.z.at(-1) / own.ticks * 60 : WALK;
  g.rate += Math.max(-RATE, Math.min(RATE, pace / speed - g.rate));
  const yaw = yawOf(e), apart = to ? distance(e, to) : 0, travel = !!to && apart - stop >= SHORTEST;
  if (!g.clip) {
    const goal = travel ? direction(e, via ?? to) : look ? direction(e, look) : yaw;
    const off = wrap(goal - yaw), fromFeet = wrap(goal - g.feet);
    // A walk begins only where its start and stop fit before a solid: else he would graze it in the stop and slide.
    // Hemmed in for longer than WAIT he walks all the same (sliding along it beats standing there for ever).
    const fits = !travel || clear(SHORTEST) || (g.waited = (g.waited ?? 0) + 1) > WAIT;
    if (travel && Math.abs(fromFeet) <= TWIST && Math.abs(off) <= TWIST && fits) { g.waited = 0; begin(g, 'WalkStart'); }
    else if (Math.abs(fromFeet) > TWIST) {
      // The feet step the turn's whole angle, as its clip does. The body, which may already lean that way on planted
      // feet, ends square over them: it turns only what is left between it and its new feet.
      const clip = turnClip(fromFeet), whole = GAIT[clip].yaw.at(-1);
      begin(g, clip, Math.max(0, Math.min(1.5, wrap(g.feet + whole - yaw) / whole)));
    } else {
      // A small turn of the body over feet that stay where they are.
      face(e, yaw + Math.max(-cap, Math.min(cap, off)));
      return g;
    }
  }
  const c = GAIT[g.clip], t0 = g.t;
  // A turn never outruns the rules' turning speed; it plays slower instead.
  let rate = g.rate;
  if (c.yaw) {
    // A slow turn clip plays faster, up to the rules' turning speed on average.
    const whole = Math.abs(c.yaw.at(-1));
    rate = Math.max(1, c.ticks * cap / (whole || 1));
    const ahead = Math.abs(sample(c.yaw, Math.min(c.ticks, t0 + rate)) - sample(c.yaw, t0)) * g.scale;
    if (ahead > cap) rate *= cap / ahead;
  }
  const t1 = Math.min(c.ticks, t0 + rate);
  if (c.yaw) face(e, yaw + Math.max(-cap, Math.min(cap, (sample(c.yaw, t1) - sample(c.yaw, t0)) * g.scale)));
  const walk = dz => {
    if (!dz) return;
    // The end of a stop settles the pelvis back over the feet: the body goes back with it, as the clip does.
    if (dz < 0) { move(e.fx * dz, e.fz * dz); return; }
    if (to && (g.clip !== 'WalkStart' || via)) {
      const yawNow = yawOf(e), off = wrap(direction(e, via ?? to) - yawNow), bend = via ? BEND_ROUND : BEND;
      face(e, yawNow + Math.max(-bend, Math.min(bend, off)));
    }
    const gone = move(e.fx * dz, e.fz * dz);
    g.blocked = gone < dz / 4 ? g.blocked + 1 : 0;
  };
  walk(sample(c.z, t1) - sample(c.z, t0));
  for (let i = 0; i < 2; i++) for (const [s] of c.contacts[i]) {
    if (s > t0 && s <= t1) events.push(event('stride', { foot: i, ...(c.yaw ? { turning: true } : {}) }));
  }
  g.t = t1;
  const passed = mark => t0 < mark && t1 >= mark;
  // Another step goes STEP further; stop now if that would leave him short of room for the stop.
  // `ahead` is how far going on takes him before the next chance to stop: a walk's step, or a whole limp loop.
  const leave = (ahead = STEP) => {
    const wall = g.blocked > 6;
    if (wall) g.wall = true;
    // Toward a body he stops a step short rather than walk into it; toward a place he stops nearest to it.
    // A solid in the way of the next step and the stop after it: he stops now, with whole steps, instead of sliding.
    return !travel || wall || Math.abs(wrap(direction(e, via ?? to) - yawOf(e))) > LEAVE || apart - stop < (exact ? ahead / 2 : ahead) + STOP ||
      !clear(ahead + STOP);
  };
  // The steps of a walk run on without a seam: the tick's time left over is spent in the next clip.
  // A clip that follows another carries its speed over: its playback starts as fast as the last one ended, then eases
  // to its own pace (a limp's slow end into the walk's stop would otherwise leap).
  const keepSpeed = next => {
    const end = c.z ? (c.z[c.ticks] - c.z[c.ticks - 1]) * rate : 0, first = GAIT[next].z[1] - GAIT[next].z[0];
    if (end > 1e-4 && first > 1e-4) g.rate = Math.max(.3, Math.min(2, end / first));
  };
  const over = t0 + rate - t1, carry = next => {
    keepSpeed(next);
    begin(g, next);
    g.t = over;
    walk(sample(GAIT[next].z, over) * g.rate / Math.max(1e-6, rate));
  };
  if (g.clip === 'WalkStart' && t1 >= c.ticks) carry(leave(GAIT[loop].z.at(-1) / (loop === 'WalkLoop' ? 2 : 1)) ? 'WalkStop' : loop);
  else if (/^LimpLoop/.test(g.clip) && t1 >= c.ticks) {
    // A limp stops only at the end of its loop, on the good foot.
    if (leave(c.z.at(-1)) || g.clip !== loop) carry('WalkStop');
    else { g.t = over; g.loops++; walk(sample(c.z, over)); }
  } else if (g.clip === 'WalkLoop' && (passed(HALF) || t1 >= LOOP)) {
    const end = t1 >= LOOP;
    if (end && (leave() || loop !== 'WalkLoop')) carry('WalkStop');
    else if (!end && GAIT.WalkStopR && (leave() || loop !== 'WalkLoop')) { begin(g, 'WalkStopR'); g.t = t1 - HALF; }
    else if (end) { g.t = over; g.loops++; walk(sample(c.z, over)); }
  } else if (t1 >= c.ticks) {
    g.clip = null;
    g.t = 0;
    g.feet = c.yaw ? wrap(g.feet + c.yaw.at(-1)) : yawOf(e);
  }
  return g;
}

export { yawOf, wrap };
