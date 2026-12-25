// Before the first fire every standable place one can reach on foot, from the shore where a game begins or from the
// court (walk, jump, a run-jump with an air dash, any drop), leads back to the court: no place on the isle's
// meadow, nor on the Hearth's land one walks on into after an early leap of the chasm, has death as its only exit.
// A grid search over the land's floor, up to the closed parts' black walls: npm test samples it at 2 m, the fights
// tool runs it at 1 m.
import { LEVELS } from '../levels/index.js';

const RISE = 1.1, WALK = .55;

/**
 * `{ reachable, trapped: [[x, z, y]], byPart }` for the meadow and the Hearth (`parts`) on a grid of `step` metres. Where one may get to is reckoned
 * generously (`out`: the farthest leap and how much each metre of drop adds), the way back strictly (`home`), so a
 * trap is never hidden by the grid's rounding. Measured by bots (a run at full haste, a jump at the rim, an air dash
 * late in the fall): 12.1 m across the chasm from 6.8 m down to 3.2 m.
 */
export function wayBack({ step = 2, out = { jump: 10.5, drop: 1 }, home = { jump: 9, drop: .5 }, box = { x0: -140, x1: 72, z0: -334, z1: 160 }, parts = ['meadow', 'hearth'], start = { x: -12, z: 86 }, court = { x: 0, z: -23 } } = {}) {
  const isle = LEVELS.isle;
  const cols = Math.round((box.x1 - box.x0) / step) + 1, rows = Math.round((box.z1 - box.z0) / step) + 1;
  const H = new Float32Array(cols * rows).fill(NaN);
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
    const x = box.x0 + i * step, z = box.z0 + j * step;
    // A closed part is a wall at every height: nothing behind it is a place.
    if (!parts.includes(isle.partAt(x, z))) continue;
    const s = isle.floor(x, z, 200, null);
    if (s && s.y > .3) H[j * cols + i] = s.y;
  }
  const id = (i, j) => j * cols + i;
  const moves = (k, { jump, drop }) => {
    const R = Math.ceil((jump + 8 * drop) / step);
    const found = [], i = k % cols, j = (k - i) / cols, h = H[k];
    for (let dj = -R; dj <= R; dj++) for (let di = -R; di <= R; di++) {
      if (!di && !dj) continue;
      const ii = i + di, jj = j + dj;
      if (ii < 0 || jj < 0 || ii >= cols || jj >= rows) continue;
      const t = id(ii, jj), ht = H[t];
      if (Number.isNaN(ht)) continue;
      const near = Math.abs(di) <= 1 && Math.abs(dj) <= 1, d = Math.hypot(di, dj) * step;
      // A step up a little walks; a jump rises at most RISE; a drop from higher carries further (.6 m a metre down).
      if (near && ht - h <= WALK || ht - h <= RISE && d <= jump + Math.max(0, h - ht) * drop) found.push(t);
    }
    return found;
  };
  const edges = [], strict = [];
  for (let k = 0; k < H.length; k++) {
    edges[k] = Number.isNaN(H[k]) ? [] : moves(k, out);
    strict[k] = Number.isNaN(H[k]) ? [] : moves(k, home);
  }
  const into = Array.from({ length: H.length }, () => []);
  strict.forEach((list, k) => { for (const t of list) into[t].push(k); });
  const spread = (from, next) => {
    const seen = new Uint8Array(H.length), queue = [from];
    seen[from] = 1;
    while (queue.length) { const k = queue.pop(); for (const t of next[k]) if (!seen[t]) { seen[t] = 1; queue.push(t); } }
    return seen;
  };
  const cell = p => id(Math.round((p.x - box.x0) / step), Math.round((p.z - box.z0) / step));
  const there = spread(cell(start), edges), fromCourt = spread(cell(court), edges), back = spread(cell(court), into);
  // A place one can be kept at (the rules' safe place, flat a little all round). The sea under a cliff face sends the
  // hero back to the last safe place he stood on, so a cliff face is no trap.
  const flat = k => { const i = k % cols, j = (k - i) / cols; return [[1, 0], [-1, 0], [0, 1], [0, -1]].every(([a, b]) =>
    i + a >= 0 && i + a < cols && j + b >= 0 && j + b < rows && Math.abs(H[id(i + a, j + b)] - H[k]) <= WALK); };
  const trapped = [];
  let reachable = 0;
  const byPart = {};
  for (let k = 0; k < H.length; k++) {
    if (!(there[k] || fromCourt[k])) continue;
    reachable++;
    const part = isle.partAt(box.x0 + (k % cols) * step, box.z0 + Math.floor(k / cols) * step);
    byPart[part] = (byPart[part] ?? 0) + 1;
    if (!back[k] && flat(k)) trapped.push([box.x0 + (k % cols) * step, box.z0 + Math.floor(k / cols) * step, +H[k].toFixed(1)]);
  }
  return { reachable, trapped, courtFromStart: !!there[cell(court)], byPart };
}
