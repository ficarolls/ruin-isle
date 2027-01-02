// The hall answers her blows. A fall keeps its point from the first rattle until it lands.
import { distance, facingToward, position, touches } from '../../../enemies.js';
import { whole } from '../../../toys.js';
import { doors } from '../make.js';
import { HALL, SUN } from './land.js';
import { BELLS } from './toys.js';

// The east, south-west and north-west columns. The ice stays after a bell is smashed.
export const ICE = [BELLS[0], BELLS[2], BELLS[3]];
export const LAST = { x: 120, z: -314, r: .7, name: 'lastColumn', hammer: true };
export const WARN = 40;
export const newVault = () => ({ loose: [], spent: [], down: false, hits: 0 });
export const lastColumn = run => run.story?.vault?.standing && !run.story.listener.won ? LAST : null;

function loosen(run, v, what, mark, amount) {
  v.loose.push({ ...mark, what, amount, id: run.nextId++, at: run.tick, due: run.tick + WARN });
}

/** One contact per hammer blow, even when the head rests in the stone for several ticks. */
export function strikeColumn(run, shape, events) {
  const v = run.story.vault, h = run.hero;
  if (!lastColumn(run) || v.blow === h.blowId || h.move?.weapon !== 'hammer' || !touches(shape, LAST, LAST.r)) return;
  v.blow = h.blowId;
  v.hits++;
  events.push({ type: 'spark', kind: 'column', ...position(LAST) });
  if (v.hits === 2) {
    v.standing = false;
    loosen(run, v, 'column', { kind: 'line', ...position(LAST), ...facingToward(h, LAST), length: 14, width: 1.2 }, 2);
  }
}

function collapse(run, v, events) {
  if (v.down) return;
  Object.assign(v, { down: true, standing: false, opened: run.tick });
  events.push({ type: 'vaultDown', ...position(SUN), y: HALL.y });
}

function land(run, e, v, mark, events) {
  const hit = { way: 'fall', source: mark.what, id: mark.id, ...position(mark), amount: mark.amount };
  // She first: a fall that wins the fight spares the hero under it, as the whole finale does.
  if (mark.what !== 'stone' && touches(mark, e, e.radius)) {
    const before = e.hp;
    doors.harm(run, e, { ...hit, by: 'hero' }, events);
    if (e.hp < before) v.cracked = true;
  }
  if (e.state !== 'finale' && touches(mark, run.hero, run.tuning.hero.radius) && doors.harm(run, run.hero, hit, events)) {
    events.push({ type: 'peril', source: mark.what, id: mark.id, since: mark.at });
  }
  if (mark.what === 'column') collapse(run, v, events);
  events.push({ type: 'vaultFall', what: mark.what, ...position(mark), y: HALL.y });
}

// Out to the nearest clear gap in the belt of columns. The crack travels round the rim from her impact.
function ram(run, e, v) {
  if (!v.ram) {
    const a = Math.atan2(e.z - HALL.z, e.x - HALL.x), step = Math.PI / 3, gap = -4 * Math.PI / 180;
    const angle = gap + Math.round((a - gap) / step) * step;
    const path = route(e, { x: HALL.x + 13.6 * Math.cos(angle), z: HALL.z + 13.6 * Math.sin(angle) });
    v.ram = { angle, path };
    Object.assign(e, facingToward(e, path[1]));
  }
  const { angle, path } = v.ram;
  const t = Math.min(1, Math.max(0, (e.stateTick - 20) / 48));
  if (t) follow(e, path, t * t);
  if (t < 1 || v.fissure) return;
  v.fissure = run.tick;
  for (let i = 1; i < 6; i++) {
    const a = angle + i * Math.PI / 3;
    loosen(run, v, 'stone', { kind: 'circle', x: HALL.x + Math.cos(a) * 12, z: HALL.z + Math.sin(a) * 12, r: 1.5 }, 1);
  }
}

export function vaultStep(run, e, events) {
  const v = run.story.vault;
  if (e.state === 'shift' && !e.part && !v.anger) {
    v.anger = true;
    for (const bell of BELLS) if (whole(run, bell)) {
      events.push({ type: 'ring', id: bell.id, kind: bell.kind, note: bell.note, ...position(bell) });
    }
  }
  if (e.state === 'shift' && e.part === 1) ram(run, e, v);
  // The cracked prop comes clear of the rock. Never put a solid through either body.
  if (v.fissure && !v.standing && !v.hits && !v.down && distance(e, LAST) > LAST.r + e.radius &&
      distance(run.hero, LAST) > LAST.r + run.tuning.hero.radius) v.standing = true;
  // The charge ends before the recovery and her opening. A warning starts at contact, once.
  if (!v.down && e.part && e.state === 'tell' && e.move === 'charge' && events.some(x => x.type === 'strike' && x.cast === e.cast)) {
    const ice = ICE.find(b => !v.spent.includes(b.id) && distance(e, b) <= e.radius + b.column.r + .5);
    if (ice) {
      v.spent.push(ice.id);
      loosen(run, v, 'ice', { kind: 'circle', ...position(ice), r: 3, bell: ice.id }, 2);
    }
  }
  if (v.loose.length) {
    for (const m of v.loose) if (run.tick >= m.due) land(run, e, v, m, events);
    v.loose = v.loose.filter(m => run.tick < m.due);
  }
  // Once in the first shaft of light. Finish any attack already promised.
  if (v.down && !v.face && !['tell', 'shift', 'finale', 'awake'].includes(e.state) && distance(e, SUN) <= SUN.r) {
    v.face = run.tick;
    Object.assign(e, { state: 'open', stateTick: 0, stateTicks: 150 });
  }
}

// In both her rushes she must still pass through a gap in the six pillars.
// Try the direct segment first, then the shortest clear turn on either walking ring.
function clear(a, b) {
  const dx = b.x - a.x, dz = b.z - a.z;
  return BELLS.every(p => {
    const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.z - a.z) * dz) / (dx * dx + dz * dz || 1)));
    return Math.hypot(a.x + t * dx - p.x, a.z + t * dz - p.z) >= p.column.r + 1.2;
  });
}

function route(from, to) {
  const start = position(from), points = [start];
  if (!clear(start, to)) {
    const choices = [];
    for (const radius of [7, 12]) for (let i = 0; i < 72; i++) {
      const a = i * Math.PI / 36;
      const via = { x: HALL.x + radius * Math.cos(a), z: HALL.z + radius * Math.sin(a) };
      if (clear(start, via) && clear(via, to)) choices.push(via);
    }
    const length = p => distance(start, p) + distance(p, to);
    if (choices.length) points.push(choices.sort((a, b) => length(a) - length(b))[0]);
  }
  points.push(position(to));
  return points;
}

function follow(e, path, t) {
  const first = distance(path[0], path[1]), total = first + (path.length > 2 ? distance(path[1], path[2]) : 0);
  const i = t * total > first && path.length > 2 ? 1 : 0, a = path[i], b = path[i + 1];
  const u = (t * total - (i ? first : 0)) / (distance(a, b) || 1);
  Object.assign(e, facingToward(a, b), { x: a.x + (b.x - a.x) * u, z: a.z + (b.z - a.z) * u });
}

/** At zero the win is safe. With no help from the hammer she brings the vault down herself.
 *  No more damage, and the hero can move through the whole scene. */
export function finale(run, e, events) {
  const v = run.story.vault, t = e.stateTick;
  if (!v.end) {
    const face = facingToward(LAST, e);
    const stop = { x: LAST.x + face.fx * 2, z: LAST.z + face.fz * 2 };
    const rush = route(e, stop);
    v.end = { rush, walk: route(v.down ? e : stop, SUN), start: v.down ? 0 : 80 };
    v.loose = [];
    if (!v.down) Object.assign(e, facingToward(e, rush[1]));
  }
  const end = v.end;
  if (t <= end.start) {
    follow(e, end.rush, Math.max(0, (t - WARN) / (end.start - WARN)));
    if (t === end.start) collapse(run, v, events);
  } else {
    const age = t - end.start;
    follow(e, end.walk, Math.min(1, age / 100));
    // Under the shaft, turn toward the mouth of the hall as she raises her face.
    // Never track the hero. The same resting pose is used after Continue.
    if (age > 75) {
      const u = Math.min(1, (age - 75) / 68);
      const yaw = Math.atan2(e.fx, e.fz) * (1 - u * u * (3 - 2 * u));
      e.fx = Math.sin(yaw);
      e.fz = Math.cos(yaw);
    }
  }
  return t >= end.start + 270;
}
