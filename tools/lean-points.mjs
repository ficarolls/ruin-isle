// Where the hero leans on what stands in the forest (check.py lean): beside a giant in a room, against a root wall in a
// room, against a room's rim from inside. One line of JSON: [{ what, x, z, fx, fz }], facing the thing.
import { pathToFileURL } from 'node:url';
import { EDGES, GIANTS, GREAT_TREE, RIM_WALLS, trunkWall } from '../src/levels/isle/forest/land.js';
import { ROOMS, depth } from '../src/levels/isle/forest/rooms.js';

export function leanPoints() {
  const out = [], face = (what, x, z, tx, tz, gap) => {
    const dx = tx - x, dz = tz - z, d = Math.hypot(dx, dz) || 1;
    out.push({ what, x: tx - dx / d * gap, z: tz - dz / d * gap, fx: dx / d, fz: dz / d });
  };
  // Three giants deep in rooms, the hero at their bark on the room's side.
  for (const [x, z, r] of GIANTS.filter(([x, z, r]) => depth(x, z) >= trunkWall(r) + 2).slice(0, 3)) {
    const room = Object.values(ROOMS).find(m => Math.hypot(x - m.x, z - m.z) < m.r);
    face('giant', room.x, room.z, x, z, trunkWall(r) + .55);
  }
  // Two root walls in rooms, the hero at their long side (across the root, on the side away from the great tree's bark).
  for (const w of EDGES.filter(c => c.name === 'root' && depth(c.x, c.z) > 2).slice(0, 2)) {
    const nx = Math.sin(w.turn ?? 0), nz = Math.cos(w.turn ?? 0), away = Math.sign((w.x - GREAT_TREE.x) * nx + (w.z - GREAT_TREE.z) * nz) || 1;
    face('root', w.x + nx * away * 3, w.z + nz * away * 3, w.x, w.z, (w.hz ?? .7) + .6);
  }
  // Three rims from inside: at the hall, the bank and the glade.
  for (const name of ['hall', 'bank', 'glade']) {
    const room = ROOMS[name], t = RIM_WALLS.reduce((b, c) => Math.abs(Math.hypot(c.x - room.x, c.z - room.z) - room.r - 1.1) < .3 && (!b || c.x < b.x) ? c : b, null);
    if (t) face('rim', room.x, room.z, t.x, t.z, t.r + .55 + 1.1);
  }
  return out;
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) console.log(JSON.stringify(leanPoints()));
