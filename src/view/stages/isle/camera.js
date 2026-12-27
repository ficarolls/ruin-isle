// The eye on the isle: it stays out of every shape at its own height, stands back on high places and over the sea.
// One eye for a level of parts: the land, the black walls, the rock edges and the platforms come from the level, the
// places where it stands back and looks (`vista`) from the pictures of its parts.

import { over } from '../../../levels/isle/make.js';
import { nearCrag, wayRoom } from '../../../levels/isle/meadow/crag.js';
import { drawnRock } from './meadow/full/eyerock.js';
import { inBoxFrame } from '../../../geometry.js';

const NEAR = [[.5, 0], [-.5, 0], [0, .5], [0, -.5]];

/** The eye of a level, with the part pictures that may give a vista: `vista(run) -> { aim } | null`. */
export function eyeFor(level, views = []) {
  const rocks = level.colliders.filter(c => c.box && c.name !== 'closed' && !c.name?.startsWith('platform-') && c.high !== undefined);
  // The Hearth's houses and its people, round solids with a height: the eye stays out of them too.
  const discs = level.colliders.filter(c => !c.box && c.r && c.high !== undefined && /^(house|figure)-/.test(c.name ?? ''));

  /** The land the eye keeps out of: a part's drawn land where it draws its own (the forest's wings, flat where the
   *  rules' closed wood already rises: the eye may stand there and look in), else the rules'. */
  const landFor = (x, z) => { for (const view of views) { const y = view.eyeLand?.(x, z); if (y !== undefined) return y; } return level.land(x, z); };
  /** Whether a point is inside the land or a platform. `t` is the tick for the moving ones. */
  function inside(x, y, z, t, run) {
    // Round the rock's way the eye keeps out of the drawn rock itself (meadow/full/eyerock.js, laid from the loaded
    // mesh): its wall is the picture's. Where no rock is drawn there, the land (the ledge, the meadow) still counts.
    const drawn = nearCrag(x, z) ? drawnRock.inside?.(x, y, z) : undefined;
    if (drawn === true) return true;
    if (drawn === false) {
      if (!drawnRock.hasRock(x, z)) { const ground = level.land(x, z); if (ground !== null && y < ground + .3) return true; }
    } else {
      // Until the mesh is laid: in the way's room (cut .6 m past its edge, 3 m up) only its floor counts; elsewhere the
      // rules' coarse rock, .6 m over it on the crag (its drawn rock stands proud of the rules' top).
      const room = nearCrag(x, z) ? wayRoom(x, z, y) : null;
      if (room !== null && y < room + 3) return y < room + .6;
      const ground = landFor(x, z);
      if (ground !== null && y < ground + (nearCrag(x, z) ? .6 : .3)) return true;
      // The rock's picture stands a little proud of its land: keep the eye half a metre off a wall above it.
      for (const [dx, dz] of NEAR) { const g = landFor(x + dx, z + dz); if (g !== null && y < g - .5) return true; }
    }
    for (const b of level.closed) if (x > b.x0 - .5 && x < b.x1 + .5 && z > b.z0 && z < b.z1) return true;
    for (const r of rocks) {
      // An open gate is no wall to the eye either.
      if (r.gate && run?.gates?.[r.gate] === 'open') continue;
      if (r.turn) {
        const [lx, lz] = inBoxFrame(r, x, z);
        if (Math.abs(lx) < r.hx + .2 && Math.abs(lz) < r.hz + .2 && y < r.high + .3) return true;
      } else if (x > r.x - r.hx && x < r.x + r.hx + .4 && z > r.z - r.hz && z < r.z + r.hz && y < r.high + .3) return true;
    }
    for (const d of discs) if (y < d.high + .3 && (x - d.x) ** 2 + (z - d.z) ** 2 < (d.r + .3) ** 2) return true;
    // What a part's picture puts where the rules have nothing solid (the meadow's fire bowl).
    if (views.some(view => view.eyeBlock?.(x, y, z, run))) return true;
    return level.platforms(t).some(p => over(p, x, z) && y > p.low - .3 && y < p.top + .3);
  }

  function room(x, z, dx, dz, far, run) {
    const y = run.hero.y + 1.6;
    for (let s = .3; s < far; s += .3) if (inside(x + dx * s, y, z + dz * s, run.tick, run)) return s;
    return far;
  }

  const frame = { wide: 0, foe: null, vista: 0, aim: null, steady: false, aimRate: undefined, room: null };
  let wider = 0;
  return {
    pitch: 18 * Math.PI / 180, length: 7.6, lens: 48, portrait: { length: 10.5, lens: 58 },
    surface: .4,
    // A tall screen turns the eye sooner toward a big foe (src/camera.js).
    tallBoss: true,
    // The fast run is felt in the eye (src/camera.js `rush`).
    rush: true,
    frame(run) {
      let seen = null;
      for (const view of views) if ((seen = view.vista?.(run))) break;
      frame.vista = seen ? 1 : 0;
      frame.aim = seen ? seen.aim : null;
      // A narrow way (the rock's ramps): the eye along it, no swing of its own.
      let way = null;
      // In a room of a part (the Hearth's houses): the eye turns to look in from the door, a little wider.
      let room = null;
      if (!seen) for (const view of views) if ((room = view.room?.(run))) break;
      frame.room = room;
      if (room) { frame.steady = false; frame.aim = room.aim; frame.aimRate = 3; frame.foe = null; return frame; }
      if (!seen) for (const view of views) if ((way = view.way?.(run))) break;
      frame.steady = !!way;
      if (way) { frame.aim = way.aim; frame.aimRate = 1.6; } else frame.aimRate = undefined;
      // A guardian in his fight (the Stone Watcher): the eye keeps him in the picture, slowly, as the old bosses.
      // A long one (Old Antler) is placed by his part's picture: the middle of his body and the hero's gap to it.
      const foe = run.enemies.find(e => e.guardian && !['sleep', 'awake'].includes(e.state)) ?? null;
      let body = null;
      if (foe) for (const view of views) if ((body = view.foeBody?.(run, foe))) break;
      frame.foe = body ? { ...foe, x: body.x, z: body.z, gap: body.gap } : foe;
      return frame;
    },
    room,
    /** Whether the eye at a point would stand inside something (src/camera.js's last test each tick). */
    blocked: (x, y, z, run) => inside(x, y, z, run.tick, run),
    // The room's wider lens comes and goes over some frames, not at once.
    look: (run, position, at, portrait, lens) => lens + (wider += ((frame.room?.lens ?? 0) - wider) * .08),
    clip(pivot, direction, length, run) {
      for (let s = .4; s < length; s += .3) {
        const x = pivot.x + direction.x * s, y = pivot.y + direction.y * s, z = pivot.z + direction.z * s;
        // Close in front of a post or a deck rather than behind it: a hidden hero is worse than a near one.
        // (against a wall closer than that, nearer still: at .8 m the eye stood inside the wall the hero leant on)
        if (inside(x, y, z, run.tick, run)) return s - .4 >= .8 ? s - .4 : inside(pivot.x + direction.x * .8, pivot.y + direction.y * .8, pivot.z + direction.z * .8, run.tick, run) ? .35 : .8;
      }
      return length;
    }
  };
}
