// The switch of the memories M2-M4 on the terrace (story.md, "Воспоминания"): each memory is a scene module
// `{ begin(run, events), enter(run, events), update(run, events), solids?(run) }`, listed by its number in the
// terrace part's `memory` map. The story controller (src/story.js) begins a scene that has `begin` once the hero stands
// calm in the part of that fire; the terrace's script then dispatches `enter` by `run.tale.memory`, and `update` and
// `solids` by `run.story.n`. These two helpers take young Halden there and bring Tavi back, the same for every one.
// (Memory 1 keeps its own start and end in index.js: it is begun by the meadow's film and comes back to the meadow.)
import { doors } from '../make.js';

let terraceOf = null;
/** index.js gives its part here (the two files import each other). */
export function bindTerrace(part) { terraceOf = part; }
const level = () => terraceOf?.script.level;

/**
 * Memory `n` begins: the pose at the fire where it was lit is kept to come back to (`run.memoryBack`, which the save
 * writes as that part's anchor), and young Halden stands on the terrace at `start` facing `facing`, in this tick.
 */
export function beginMemory(run, events, n, { start, facing, y }) {
  const h = run.hero;
  run.memoryBack = { part: run.part, x: h.x, z: h.z, y: h.y, support: h.safe?.support ?? h.on ?? 0, fx: h.fx ?? 0, fz: h.fz ?? -1 };
  Object.assign(h, { x: start.x, z: start.z, y, px: start.x, pz: start.z, py: y, top: y, vy: 0, vx: 0, vz: 0, air: 0, cloak: 0,
    fx: facing.x, fz: facing.z, safe: { x: start.x, z: start.z, y, support: 0 }, state: 'move', stateTick: 0, warp: run.tick });
  run.film = 'memory';
  events.push({ type: 'memory', n, begun: true }, { type: 'scene', name: 'memory', on: true });
  level()?.goTo?.(run, 'terrace', events);
}

/** Where he comes back: the kept pose if what held it still holds and stands for good, else the part's fire, else its anchor. */
export function backPlace(run, back) {
  const lv = level(), part = back.part;
  const under = lv.floor?.(back.x, back.z, back.y + .5, run);
  if (under && Math.abs(under.y - back.y) < .05 && (!under.id || lv.fixedSupport?.(under.id, run))) return back;
  const fire = lv.fireAt?.(run, part);
  if (fire) return { ...fire, part, fx: back.fx, fz: back.fz };
  return { ...lv.anchor(part), part };
}

/** Memory `n` is over, played or skipped: the art is given (story.js endMemory) and Tavi stands back in its part, in this tick. */
export function finishMemory(run, events, n, skipped) {
  doors.endMemory(run, events, { skipped });
  const back = run.memoryBack && backPlace(run, run.memoryBack);
  run.memoryBack = null;
  run.enemies = [];
  if (back) {
    const y = back.y;
    Object.assign(run.hero, { x: back.x, z: back.z, y, px: back.x, pz: back.z, py: y, top: y, vy: 0, vx: 0, vz: 0, air: 0,
      fx: back.fx ?? 0, fz: back.fz ?? -1, safe: { x: back.x, z: back.z, y, support: back.support ?? 0 }, state: 'move', stateTick: 0,
      warp: run.tick });
  }
  run.film = null;
  if (back) level()?.goTo?.(run, back.part, events);
  events.push({ type: 'memory', n, over: true, skipped }, { type: 'scene', name: 'memory', on: false });
}
