import { box, circle, clamp, makeGround } from '../../geometry.js';

// The vigil: a long bridge from the south, a round square over the clouds, a stair up to the temple's court to the north.
// Plane x/z, y up, 1 unit is about 1 m; north is -z. The picture and the camera take their sizes from here.
export const SQUARE = { x: 0, z: 0, r: 15 };
// The bridge's box reaches the square's middle, so no corner of it stands loose inside the square.
export const BRIDGE = { half: 4, south: 74, north: SQUARE.z };
// Where the bridge leaves the square's edge: its walls and deck start here.
BRIDGE.foot = SQUARE.z + Math.sqrt(SQUARE.r ** 2 - BRIDGE.half ** 2);
// Behind the hero the bridge falls once the guardian is up: metre by metre from the square outwards; a stub stays.
BRIDGE.stub = 4;
// The stair from the square up to the court, 40 steps: its box also reaches into the square; it climbs from `from` to `to`.
export const STAIR = { half: 5, from: SQUARE.z - SQUARE.r, to: -51, rise: 18 };
// The court before the temple, a step above the square; the door is in the middle of its north side.
export const COURT = { half: 13, south: STAIR.to, north: -63, y: STAIR.rise };
export const DOOR = { x: 0, z: COURT.north, y: COURT.y, width: 5, tall: 8.4 };
// The door's two posts, as round as the eye and the films' staging keep away from them.
export const POSTS = [-1, 1].map(side => ({ x: DOOR.x + side * (DOOR.width / 2 + .55), z: DOOR.z + .5, r: .95 }));
// Where the clouds lie, far under the stone.
export const CLOUDS = -26;
export const SPOTS = {
  bridge: { x: 0, z: 66 },
  door: { x: DOOR.x, z: DOOR.z }
};

// The kneeling guardians, each with a bowl of fire. They kneel outside the balustrade on stone of their own and look in.
// `size` 1 is a statue that kneels 8.6 m high. Along the bridge in pairs; round the square four more.
export const STATUES = [];
// Three pairs, set out from the walls so that from the bridge's start their heads, faces and bowls are all in view.
export const PAIRS = { z: [56, 42, 28], x: 11 };
for (const z of PAIRS.z) for (const side of [-1, 1]) STATUES.push({ x: side * PAIRS.x, z, yaw: -side * Math.PI / 2, size: 1, y: 0 });
for (const angle of [-.62, .62, 2.36, -2.36]) {
  const r = SQUARE.r + 6.2, x = SQUARE.x + Math.sin(angle) * r, z = SQUARE.z - Math.cos(angle) * r;
  STATUES.push({ x, z, yaw: Math.atan2(SQUARE.x - x, SQUARE.z - z), size: 1.1, y: 0 });
}
// The one that wakes: it kneels in a bay of the balustrade, east of the square. Its forward foot and knee stand over
// the square's edge (`FOOT`: where the front of a kneeling guardian's cloak is, in its own space, size 1, facing +z).
// While it kneels that foot is solid; once it is up (the step `colossus` or later) the rules take the stone away.
export const FOOT = { x: 0, z: 1.4, r: 1.4 };
export const GUARDIAN = (() => {
  const angle = Math.PI * .5, r = SQUARE.r + 2.4, x = SQUARE.x + Math.sin(angle) * r, z = SQUARE.z - Math.cos(angle) * r;
  const yaw = Math.atan2(SQUARE.x - x, SQUARE.z - z), size = 1.15, c = Math.cos(yaw), s = Math.sin(yaw);
  return { name: 'guardian', x, z, yaw, size, y: 0,
    knee: { x: x + (FOOT.x * c + FOOT.z * s) * size, z: z + (-FOOT.x * s + FOOT.z * c) * size, r: FOOT.r * size },
    // The cloak's front is wider than one disc: two more at its corners.
    sides: [-1.1, 1.1].map(fx => ({ x: x + (fx * c + 2 * s) * size, z: z + (-fx * s + 2 * c) * size, r: 1 * size })) };
})();
// The four beacons whose pillars of light stand over the land: one for each of the Keeper's powers, in the order the
// King takes them (run.story.pillars). They burn in a row on a small island to the north-east, over the clouds: to the right of the temple from the bridge.
export const PILLARS = [[64, -118], [71, -115], [78, -112], [85, -109]].map(([x, z]) => ({ x, z, y: -10 }));

const AWAKE = new Set(['colossus', 'king', 'fall']);
export const awake = run => AWAKE.has(run?.stepName);

function height(x, z) {
  if (z > STAIR.from + 1 || circle(x, z, SQUARE.x, SQUARE.z, SQUARE.r) < 0) return 0;
  return clamp((STAIR.from - z) / (STAIR.from - STAIR.to), 0, 1) * STAIR.rise;
}

// The balustrades of the square, the bridge, the stair and the court hold the hero in: an edge here is a wall.
function walk(x, z) {
  return Math.min(
    circle(x, z, SQUARE.x, SQUARE.z, SQUARE.r),
    box(x, z, -BRIDGE.half, BRIDGE.half, BRIDGE.north, BRIDGE.south),
    // The overlap is wider than the King's diameter, so the distance field has no artificial wall at the seam.
    box(x, z, -STAIR.half, STAIR.half, STAIR.to - 3.2, SQUARE.z),
    box(x, z, -COURT.half, COURT.half, COURT.north, COURT.south)
  );
}

/** The tick the bridge's metre at z falls, for a run in the step `colossus`; null while it stands for good. */
export function fallsAt(z, run) {
  const spec = run.tuning.vigil.collapse, metre = Math.floor(z - BRIDGE.foot - BRIDGE.stub);
  if (metre < 0) return null;
  return run.tick - run.stepTick + spec.after + metre * spec.metre;
}

/** Past the stub the bridge is gone once the guardian is up: in its step metre by metre, after it all at once. */
function hole(x, z, run) {
  if (!awake(run) || z < BRIDGE.foot + BRIDGE.stub || Math.abs(x) > BRIDGE.half + .5) return false;
  if (run.stepName !== 'colossus') return true;
  return run.tick >= fallsAt(z, run);
}

// The temple's two braziers stand in the court's north corners, against the parapet and the temple: out of the duel's
// ground, with no way behind them for the Keeper, the King or the eye.
export const BRAZIERS = [-1, 1].map(side => ({ x: side * (COURT.half - 1.8), z: COURT.north + 1.7, r: 1.5 }));   // r: the bowl's rim
const colliders = BRAZIERS.map(b => ({ x: b.x, z: b.z, r: b.r, name: 'brazier' }));
// The guardian's foot is solid while it kneels; the sim asks `solids` again every tick.
const kneeling = [GUARDIAN.knee, ...GUARDIAN.sides].map(c => ({ ...c, name: 'knee', id: 'guardian' })), none = [];
// The King's fire closes the stair once his duel has a place: at its top for a duel on the court, at its foot for one
// on the square. A row of solid flames, so neither the Keeper nor the duel goes onto the stair.
export const FIRE_WALL = {
  court: Array.from({ length: 11 }, (_, i) => ({ x: (i - 5) * STAIR.half / 5, z: STAIR.to + 2, r: .75, name: 'fire', id: 'wall' })),
  square: Array.from({ length: 11 }, (_, i) => ({ x: (i - 5) * STAIR.half / 5, z: STAIR.from - 2.2, r: .75, name: 'fire', id: 'wall' }))
};
const solids = run => {
  if (!awake(run)) return kneeling;
  const wall = run?.stepName === 'king' && run.story?.arena ? FIRE_WALL[run.story.arena] : none;
  const arm = run.story?.guardian?.arm;
  return arm ? [...wall, arm] : wall;
};

export const ground = { height, walk, hole, colliders, ...makeGround({ walk, colliders }) };
export { solids };

const starts = {
  bridge: { ...SPOTS.bridge, fx: 0, fz: -1 },
  horde: { x: 0, z: 8, fx: 0, fz: -1 },
  colossus: { x: 0, z: 4, fx: 0, fz: -1 },
  king: { x: 0, z: -4, fx: 0, fz: -1 },
  fall: { x: 0, z: -6, fx: 0, fz: -1 }
};

export const start = step => starts[step];
