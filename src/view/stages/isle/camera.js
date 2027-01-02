// The eye on the isle: it stays out of every shape at its own height, stands back on high places and over the sea.
// One eye for a level of parts: the land, the black walls, the rock edges and the platforms come from the level, the
// places where it stands back and looks (`vista`) from the pictures of its parts.

import { over } from '../../../levels/isle/make.js';
import { nearCrag, wayRoom } from '../../../levels/isle/meadow/crag.js';
import { drawnRock } from './meadow/full/eyerock.js';
import { inBoxFrame } from '../../../geometry.js';

const NEAR = [[.5, 0], [-.5, 0], [0, .5], [0, -.5]];

/** The eye of a level, with the part pictures that may give a vista: `vista(run) -> { aim } | null`. */
/** `options.grace` false: no margin grace in clip (the tests that prove the grace needed use it). */
export function eyeFor(level, views = [], options = {}) {
  const rocks = level.colliders.filter(c => c.box && c.name !== 'closed' && !c.name?.startsWith('platform-') && c.high !== undefined);
  // The Hearth's houses and its people, round solids with a height: the eye stays out of them too.
  const discs = level.colliders.filter(c => !c.box && c.r && c.high !== undefined && /^(house|figure)-/.test(c.name ?? ''));

  /** Whether a point is inside the land or a platform: '' when free, else the name of the first test that refuses it
   *  (the lab's probe counts them). `t` is the tick for the moving ones. */
  function inside(x, y, z, t, run, core = false) {
    // Where a part's picture lets the eye stand in its rock and look in (a room has no fourth wall: the cave's hall,
    // whose rock is drawn from its inside faces only), nothing there refuses it.
    if (views.some(view => view.soft?.(x, y, z, run))) return '';
    // Round the rock's way the eye keeps out of the drawn rock itself (meadow/full/eyerock.js, laid from the loaded
    // mesh): its wall is the picture's. Where no rock is drawn there, the land (the ledge, the meadow) still counts.
    const drawn = nearCrag(x, z) ? drawnRock.inside?.(x, y, z) : undefined;
    if (drawn === true) return 'rock';
    if (drawn === false) {
      if (!drawnRock.hasRock(x, z)) { const ground = level.land(x, z); if (ground !== null && y < ground + .3) return 'land'; }
    } else {
      // Until the mesh is laid: in the way's room (cut .6 m past its edge, 3 m up) only its floor counts; elsewhere the
      // rules' coarse rock, .6 m over it on the crag (its drawn rock stands proud of the rules' top).
      const room = nearCrag(x, z) ? wayRoom(x, z, y) : null;
      if (room !== null && y < room + 3) return y < room + .6 ? 'way' : '';
      const ground = level.land(x, z);
      if (ground !== null && y < ground + (nearCrag(x, z) ? .6 : .3)) return 'land';
      // The rock's picture stands a little proud of its land: keep the eye half a metre off a wall above it.
      // (not where a part draws its land exactly as the rules have it: the forest's one grid, the Hearth's plinths)
      if (!views.some(view => view.exactLand?.(x, z))) for (const [dx, dz] of NEAR) { const g = level.land(x + dx, z + dz); if (g !== null && y < g - .5) return 'gradient'; }
    }
    for (const b of level.closed) if (x > b.x0 - .5 && x < b.x1 + .5 && z > b.z0 && z < b.z1) return 'closed';
    for (const r of rocks) {
      // An open gate is no wall to the eye either.
      if (r.gate && run?.gates?.[r.gate] === 'open') continue;
      if (r.turn) {
        const [lx, lz] = inBoxFrame(r, x, z);
        if (Math.abs(lx) < r.hx + .2 && Math.abs(lz) < r.hz + .2 && y < r.high + .3) {
          // The sculpt opens around the line of sight by the brook. Its movement boxes
          // would otherwise close the same line again.
          if (r.name === 'root' && r.low == null && run?.hero && views.some(v => v.softRoot?.(run.hero))) continue;
          return 'rock-box';
        }
      } else if (x > r.x - r.hx && x < r.x + r.hx + .4 && z > r.z - r.hz && z < r.z + r.hz && y < r.high + .3) return 'rock-box';
    }
    for (const d of discs) if (y < d.high + .3 && (x - d.x) ** 2 + (z - d.z) ** 2 < (d.r + .3) ** 2) return 'disc';
    // What a part's picture puts where the rules have nothing solid (the meadow's fire bowl).
    for (const view of views) { const why = view.eyeBlock?.(x, y, z, run, core); if (why) return typeof why === 'string' ? `eyeBlock:${why}` : 'eyeBlock'; }
    return level.platforms(t).some(p => over(p, x, z) && y > p.low - .3 && y < p.top + .3) ? 'platform' : '';
  }

  // The eaves of a low porch hang between a hero at its door and an eye behind him. They are thin, and he is seen under
  // them: the eye never stands in them, but its line may pass. Stopped there it sat on his head against the tiles.
  const EAVE = 'eyeBlock:eave';
  function room(x, z, dx, dz, far, run) {
    const y = run.hero.y + 1.6;
    for (let s = .3; s < far; s += .3) { const why = inside(x + dx * s, y, z + dz * s, run.tick, run); if (why && why !== EAVE) return s; }
    return far;
  }

  const frame = { wide: 0, foe: null, vista: 0, vistaUp: 0, aim: null, steady: false, aimRate: undefined, room: null };
  const orbit = views.find(view => view.orbit)?.orbit;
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
      // A vista may look down more steeply than the plain 6° (degrees more): over something near, onto the far thing.
      frame.vistaUp = seen?.up ?? 0;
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
    room, orbit,
    /** A duel room a part's picture gives (the cave's hall): `{ back, up }` metres and degrees more on the duel line. */
    duelShell: (run, portrait) => { for (const view of views) { const s = view.duelShell?.(run, portrait); if (s) return s; } return null; },
    /** Whether a wall at his back turns the eye aside even under the hand (a part's picture asks: the forest's rooms). */
    swingTight: run => views.some(view => view.swingTight?.(run)),
    /** The hunt's eye: turned toward the King's hand and a little higher (a part's picture asks: the hunt's view). */
    chase: (run, yaw) => { for (const view of views) { const c = view.chase?.(run, yaw); if (c) return c; } return null; },
    /** Whether the eye at a point would stand inside something (src/camera.js's last test each tick). */
    // (near him, within 1.3 m of his pivot, a part that asks tests only the drawing itself, as clip's grace does)
    blocked: (x, y, z, run) => inside(x, y, z, run.tick, run, !!run?.hero && views.some(view => view.swingTight?.(run)) && Math.hypot(x - run.hero.x, y - run.hero.y - 1.35, z - run.hero.z) < 1.3),
    /** The lab's probe: the free room along a way from (x, z) at his chest's height. */
    roomAt: (x, z, dx, dz, far, run) => room(x, z, dx, dz, far, run),
    // The room's wider lens comes and goes over some frames, not at once.
    look(run, position, at, portrait, lens) {
      frame.room?.offsetEye?.(run, position, at);
      return lens + (wider += ((frame.room?.lens ?? 0) - wider) * .08);
    },
    clip(pivot, direction, length, run) {
      // Where a part asks (swingTight, the forest), a line that begins inside the drawn grid's margin (he leans on the
      // bark, his pivot within its .8 m) may leave it: up to 1.3 m out, a sample refused only by the margin, not by the
      // drawing itself (the core test), lets the line go on, until the first wholly free one.
      const grace = options.grace !== false && !!views.some(view => view.swingTight?.(run));
      let free = !grace, eave = null;
      for (let s = .4; s < length; s += .3) {
        const x = pivot.x + direction.x * s, y = pivot.y + direction.y * s, z = pivot.z + direction.z * s;
        if (!free) {
          if (!inside(x, y, z, run.tick, run)) { free = true; continue; }
          if (s < 1.3 && !inside(x, y, z, run.tick, run, true)) continue;
          free = true;
        }
        // Close in front of a post or a deck rather than behind it: a hidden hero is worse than a near one.
        // (against a wall closer than that, nearer still: at .8 m the eye stood inside the wall the hero leant on)
        const why = inside(x, y, z, run.tick, run);
        if (why === EAVE) { eave ??= s; continue; }
        // (past an eave only to stand clear of it: a wall close beyond it stops the eye before the eave)
        if (why) {
          const at = eave !== null && inside(pivot.x + direction.x * (s - .4), pivot.y + direction.y * (s - .4), pivot.z + direction.z * (s - .4), run.tick, run) ? eave : s;
          return at - .4 >= .8 ? at - .4 : inside(pivot.x + direction.x * .8, pivot.y + direction.y * .8, pivot.z + direction.z * .8, run.tick, run) ? .35 : .8;
        }
      }
      return eave !== null && inside(pivot.x + direction.x * length, pivot.y + direction.y * length, pivot.z + direction.z * length, run.tick, run) ? Math.max(.8, eave - .4) : length;
    }
  };
}
