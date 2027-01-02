// The cave: the mountain east of the Hearth (four-fires, world.md "3. Пещера"; plan .local/orchestrate/isle-cave).
// A low miners' arch at the mountain's western foot, a bore and a gallery under a ceiling of rock, the crater where
// the hammer lies under the round hole it punched through the peak, a tunnel to the hall of the underground lake, and
// past a door of crystal the Listener's hall, whose vault falls at the end of her fight.
// The rooms are the land itself (their floors); the rock between them is land as high as the mountain over it, so
// it is a wall to everyone; the mountain's roof over the rooms is fixed platforms at that height. The deep water of
// the lake has no floor: who goes in comes back to the safe place by the shore (sim.js, `waterAt`).
// Plane x/z, y up, 1 unit is about 1 m; north is -z. The picture is made from these very numbers.

import { drawnBody } from '../body.js';
import { smoothstep } from '../../../geometry.js';

/** The box this part owns: it meets the Hearth's at x 72 and the shore's black wall at z -334. */
export const BOUNDS = { x0: 72, x1: 240, z0: -334, z1: -120 };
const inBounds = (x, z) => x >= BOUNDS.x0 && x <= BOUNDS.x1 && z >= BOUNDS.z0 && z <= BOUNDS.z1;

// ---------------------------------------------------------------- places
/** The trail up from the end of the Hearth's road to the arch: middle line with heights, half its width. */
export const TRAIL = [[72, -210, 3, 2], [86, -204, 5.5, 2], [100, -200, 8, 2], [108, -207, 10.5, 2], [111, -211.5, 11.6, 2.2], [115, -214, 12, 2.5]];
/** The arch at the mountain's foot, and the bore into it. */
export const MOUTH = { x: 112, z: -214, y: 12 };
export const BORE = { x0: 114, x1: 140, z0: -218, z1: -210, y: 12 };
/** The gallery of quiet: the ringers' roost under its ceiling of 10 m. */
export const GALLERY = { x0: 140, x1: 178, z0: -224, z1: -204, y: 12, ceiling: 22 };
export const ROOST = { x: 158, z: -214, y: 20 };
/** Where the gallery opens onto the crater's rim. */
export const LINK = { x0: 169, x1: 183, z0: -225, z1: -222, y: 12 };
export const NICHE = { x0: 148, x1: 152, z0: -226, z1: -224, y: 12 };
/** The crater: its floor, its rim; terraces of half a metre between them all round (an amphitheatre one walks). */
export const CRATER = { x: 176, z: -236, r: 12, flat: 8, floor: 8, rim: 12 };
export const HAMMER = { x: 176, z: -236 };
/** The hole the hammer punched through the peak, high over the crater (decoration: a lens of crystal closes it). */
export const RING = { x: 176, z: -236, y: 62, r: 1.5 };
/** The shelf on the crater's east side, its stair from the crater's terraces, the seesaw on it, the upper mine. */
export const STAIR = { x0: 184, x1: 196, z0: -246, z1: -242, y0: 12, y1: 16 };
export const SHELF = { x0: 188, x1: 196, z0: -242, z1: -230, y: 16 };
export const MINE = { x0: 189, x1: 200, z0: -229, z1: -210, y: 23 };
/** The tunnel from the crater to the lake: narrow at its mouth, where the cracked stone stands. */
export const TUNNEL = [[165.3, -241.7, 12, .8], [164.6, -242.2, 12, .8], [162.5, -243.5, 11.8, .8], [158, -246.5, 11, 2], [150, -252, 10.4, 2], [148, -258, 10, 2.2]];
/** The singing wall: a niche off the tunnel's south-east side behind a cracked wall (only the hammer opens it). */
const SONG_AT = (() => {
  const [ax, az, ay] = TUNNEL[3], [bx, bz, by] = TUNNEL[4], px = (ax + bx) / 2, pz = (az + bz) / 2, len = Math.hypot(bx - ax, bz - az);
  const nx = -(bz - az) / len, nz = (bx - ax) / len, k = nx > 0 ? 1 : -1;
  return { px, pz, y: (ay + by) / 2, nx: nx * k, nz: nz * k };
})();
export const SONG = {
  x0: SONG_AT.px + SONG_AT.nx * 3.2 - 1.5, x1: SONG_AT.px + SONG_AT.nx * 3.2 + 1.5,
  z0: SONG_AT.pz + SONG_AT.nz * 3.2 - 1.5, z1: SONG_AT.pz + SONG_AT.nz * 3.2 + 1.5, y: SONG_AT.y,
  door: { x: SONG_AT.px + SONG_AT.nx * 2.3, z: SONG_AT.pz + SONG_AT.nz * 2.3 },
  chest: { x: SONG_AT.px + SONG_AT.nx * 3.9, z: SONG_AT.pz + SONG_AT.nz * 3.9 }
};
/** The hall of the lake. Its south shore, its deep water, the fords and islands, the north shelf. */
export const LAKE = { x0: 116, x1: 176, z0: -290, z1: -256, y: 10, water: 9.6, ceiling: 40 };
/** A bay of the south shore: the standing place from which one sees the whole riddle (A, the water, B, D, the seal). */
export const BAY = { x0: 130, x1: 145, z0: -256.5, z1: -236, y: 10 };
/** The bay's mouth opens east toward prism A, so the bay sees it. */
export const BAY_MOUTH = { x0: 144, x1: 148, z0: -256.5, z1: -249.5, y: 10 };
export const DEEP = { x0: 116, x1: 176, z0: -284, z1: -262 };
export const ISLE_B = { x: 150, z: -276, r: 4, y: 10 };
export const ISLE_C = { x: 166, z: -276, r: 3, y: 10 };
export const JUT = { x0: 164, x1: 168, z0: -268, z1: -262, y: 10 };
export const FORD_1 = { x0: 148, x1: 152, z0: -273, z1: -262, y: 9.6 };
export const FORD_2 = { x0: 148, x1: 152, z0: -284, z1: -279, y: 9.6 };
/** On one of the two fords. */
export const onFord = (x, z) => [FORD_1, FORD_2].some(f => x >= f.x0 && x <= f.x1 && z >= f.z0 && z <= f.z1);
/** The Listener's ledge on the east wall: she walks there behind the water; nobody else reaches it. */
export const LEDGE = { id: 3901, x0: 171, x1: 176, z0: -284, z1: -264, top: 16, low: 9 };
/** The antechamber behind the seal, and the Listener's hall. */
export const ANTE = { x0: 132, x1: 140, z0: -302, z1: -290, y0: 10, y1: 12 };
export const HALL = { x: 128, z: -314, r: 15, y: 12, vault: 42, hole: 7, roof: 46 };
export const SUN = { x: 128, z: -314, r: 6 };
/** Where the Listener sleeps, and wakes: on her outer ring (r 12) behind a column across the hall from its door (206°),
 *  never at a pocket's side. */
export const LISTENER_AT = { x: HALL.x + Math.cos(206 * Math.PI / 180) * 12, z: HALL.z + Math.sin(206 * Math.PI / 180) * 12, y: HALL.y };
/** The warm air of the lit fire (build.md 9): a column under the vault's hole, 40 m up from the hall's floor. */
export const WARM = { x: 128, z: -314, r: 4.5, y0: 12, top: 52, rise: 6 };
export const BOWL = { x: 128, z: -321 };
/** Dorn's mine mouth on the south shore, and his old shaft behind him where the echo lives. */
export const DORN = { x: 121, z: -259 };
export const SHAFT = { x0: 109, x1: 116.5, z0: -262, z1: -256, y: 10 };
/** Nib, crouched in the gallery's niche, his hands over his head. */
export const NIB = { x: 150, z: -225.2, r: .5 };

// ---------------------------------------------------------------- shapes
const inRect = (r, x, z, m = 0) => x >= r.x0 - m && x <= r.x1 + m && z >= r.z0 - m && z <= r.z1 + m;
const inDisc = (c, x, z, m = 0) => (x - c.x) ** 2 + (z - c.z) ** 2 <= (c.r + m) ** 2;
export { inRect, inDisc };

/** Where (x, z) lies along a path of `[x, z, y, half]`: its height there, or null when farther than its half width. */
function onPath(path, x, z) {
  let best = null, gap = Infinity;
  for (let i = 0; i + 1 < path.length; i++) {
    const [ax, az, ay, ah] = path[i], [bx, bz, by, bh] = path[i + 1], dx = bx - ax, dz = bz - az, len = dx * dx + dz * dz;
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / len));
    const d = Math.hypot(x - (ax + dx * t), z - (az + dz * t)), half = ah + (bh - ah) * t;
    if (d <= half && d < gap) { gap = d; best = ay + (by - ay) * t; }
  }
  return best;
}

/** The crater's floor at (x, z): flat in the middle, then terraces of half a metre up to the rim. */
function craterFloor(x, z) {
  const r = Math.hypot(x - CRATER.x, z - CRATER.z);
  if (r > CRATER.r) return null;
  if (r <= CRATER.flat) return CRATER.floor;
  return Math.min(CRATER.rim, CRATER.floor + .5 * Math.ceil((r - CRATER.flat) / .5));
}

const inDeep = (x, z) => inRect(DEEP, x, z) && !inDisc(ISLE_B, x, z) && !inDisc(ISLE_C, x, z) && !inRect(JUT, x, z) && !inRect(FORD_1, x, z) && !inRect(FORD_2, x, z);

/** The floor of a room at (x, z): the highest of the rooms there, or null out of every room. */
export function roomFloor(x, z) {
  let y = null;
  const take = v => { if (v !== null && (y === null || v > y)) y = v; };
  take(onPath(TRAIL, x, z));
  if (inRect(BORE, x, z)) take(BORE.y);
  if (inRect(GALLERY, x, z)) take(GALLERY.y);
  if (inRect(NICHE, x, z)) take(NICHE.y);
  if (inRect(LINK, x, z)) take(LINK.y);
  take(craterFloor(x, z));
  if (inRect(STAIR, x, z)) take(STAIR.y0 + (STAIR.y1 - STAIR.y0) * Math.min(1, Math.max(0, (x - STAIR.x0) / (STAIR.x1 - STAIR.x0 - 2))));
  if (inRect(SHELF, x, z)) take(SHELF.y);
  if (inRect(MINE, x, z)) take(MINE.y);
  take(onPath(TUNNEL, x, z));
  if (inRect(SONG, x, z)) take(SONG.y);
  if (inRect(BAY, x, z) || inRect(BAY_MOUTH, x, z)) take(BAY.y);
  if (inRect(SHAFT, x, z)) take(SHAFT.y);
  if (inRect(LAKE, x, z)) {
    if (inRect(FORD_1, x, z) || inRect(FORD_2, x, z)) take(FORD_1.y);
    else if (!inDeep(x, z)) take(LAKE.y);
  }
  if (inRect(ANTE, x, z)) take(ANTE.y0 + (ANTE.y1 - ANTE.y0) * Math.min(1, Math.max(0, (ANTE.z1 - z) / 6)));
  if (inDisc(HALL, x, z)) take(HALL.y);
  return y;
}

/** Whether (x, z) is in a room, the deep water included. */
export const inRoom = (x, z) => roomFloor(x, z) !== null || inDeep(x, z);

// ---------------------------------------------------------------- the mountain
/** The mountain's footprint: an oval round its rooms. Out of it the isle's body goes on (drawn as the Hearth draws it). */
const FOOT = { x: 156, z: -266, rx: 62, rz: 70 };
const footOf = (x, z) => Math.hypot((x - FOOT.x) / FOOT.rx, (z - FOOT.z) / FOOT.rz);
export const inMountain = (x, z) => footOf(x, z) <= 1 || Math.hypot(x - HALL.x, z - HALL.z) <= HALL.r + 7 ||
  // The upper mine reaches out of the oval: the mountain round it too, so its floor has walls, not a drop to the body.
  x >= MINE.x0 - 4 && x <= MINE.x1 + 4 && z >= MINE.z0 - 4 && z <= MINE.z1 + 4;
/** Its two peaks (the far picture's): the high one over the crater with the hammer's hole, the lower one west of it. */
const PEAKS = [{ x: 176, z: -236, y: 76, fall: 1.15 }, { x: 140, z: -250, y: 64, fall: 1.05 }];

/** The rock's top at (x, z) inside the footprint: a dome, the peaks, the flat shoulder round the hall's vault. */
export function rock(x, z) {
  const d = footOf(x, z);
  let y = 32 + 22 * (1 - d * d);
  for (const p of PEAKS) y = Math.max(y, p.y - p.fall * Math.hypot(x - p.x, z - p.z));
  const h = Math.hypot(x - HALL.x, z - HALL.z);
  // The shoulder: flat at the roof's height round the hole, where the cloak lands after the fire.
  if (h < 28) y = HALL.roof + (y - HALL.roof) * smoothstep(20, 28, h);
  return y;
}

const RIM = Array.from({ length: 8 }, (_, i) => [Math.cos(i * Math.PI / 4) * .55, Math.sin(i * Math.PI / 4) * .55]);

/** The land: rooms, rock, the body round the mountain; null over the sea, over the deep water and out of the box. */
export function land(x, z) {
  if (!inBounds(x, z)) return null;
  const room = roomFloor(x, z);
  if (room !== null) return room;
  if (inDeep(x, z)) return null;
  if (inMountain(x, z)) {
    // A rim of floor half a metre into the rock round every room: a body pushed against a wall (by a crystal, a foe)
    // stands on it, and never inside the rock with no floor under it (it fell through the mountain into the sea).
    let edge = null;
    for (const [dx, dz] of RIM) {
      const y = roomFloor(x + dx, z + dz);
      if (y !== null && (edge === null || y > edge)) edge = y;
    }
    return edge ?? rock(x, z);
  }
  const y = drawnBody(x, z);
  return y < -.3 ? null : y;
}

/** Deep water of the lake at (x, z): its surface, or null. Above the sea, so the sea's rule alone would not catch it. */
export const waterAt = (x, z) => inDeep(x, z) ? LAKE.water : null;

/** On the mountain's open slopes (after the fire one may land on them): over 45° the hero slides down. */
export function steep(x, z) {
  if (!inMountain(x, z) || inRoom(x, z)) return null;
  // The rim of floor round a room is floor, not the mountain's slope (hands-2: the hero slid off it out of the gallery).
  if (land(x, z) < rock(x, z) - .5) return null;
  const e = .5, gx = (rock(x + e, z) - rock(x - e, z)) / (2 * e), gz = (rock(x, z + e) - rock(x, z - e)) / (2 * e);
  const slope = Math.hypot(gx, gz);
  return slope > 1 ? { gx: -gx / slope, gz: -gz / slope, slope } : null;
}

// ---------------------------------------------------------------- roof
/** The roof over the rooms: boxes at the rock's height there (a hero on the shoulder walks on, never into a room). The
 *  hall's roof keeps its hole: before the fight's end nobody reaches the roof. Ids 3900-3999 of the cave's. */
function roofOver(id, x0, x1, z0, z1) {
  let top = 0;
  for (let x = x0; x <= x1; x += (x1 - x0) / 4) for (let z = z0; z <= z1; z += (z1 - z0) / 4) top = Math.max(top, rock(x, z));
  return { id, x0, x1, z0, z1, top, low: top - 4 };
}
const H = HALL, hx0 = H.x - H.r, hx1 = H.x + H.r, hz0 = H.z - H.r, hz1 = H.z + H.r;
export const FIXED = [
  LEDGE,
  roofOver(3910, BORE.x0 + 2, BORE.x1, BORE.z0, BORE.z1),
  roofOver(3911, GALLERY.x0, GALLERY.x1, GALLERY.z0 - 2, GALLERY.z1),
  roofOver(3912, CRATER.x - CRATER.r, CRATER.x + CRATER.r, CRATER.z - CRATER.r, CRATER.z + CRATER.r),
  roofOver(3913, STAIR.x0, MINE.x1, STAIR.z0, MINE.z1 + 1),
  roofOver(3914, 146, 166, -254, -240),
  roofOver(3915, LAKE.x0, LAKE.x1, LAKE.z0, LAKE.z1),
  roofOver(3916, ANTE.x0, ANTE.x1, ANTE.z0, ANTE.z1),
  // The hall's roof round its hole (the vault falls; the hole is in the rules from the start, unreached before it).
  { id: 3917, x0: hx0, x1: hx1, z0: hz0, z1: H.z - H.hole, top: H.roof, low: H.roof - 4 },
  { id: 3918, x0: hx0, x1: hx1, z0: H.z + H.hole, z1: hz1, top: H.roof, low: H.roof - 4 },
  { id: 3919, x0: hx0, x1: H.x - H.hole, z0: H.z - H.hole, z1: H.z + H.hole, top: H.roof, low: H.roof - 4 },
  { id: 3920, x0: H.x + H.hole, x1: hx1, z0: H.z - H.hole, z1: H.z + H.hole, top: H.roof, low: H.roof - 4 }
];

// ---------------------------------------------------------------- ceilings
/** The rooms' ceilings (the picture draws them, the eye keeps under them): each a shape and its height. */
export const CEILINGS = [
  { rect: BORE, y: 17 }, { rect: GALLERY, y: 22 }, { rect: LINK, y: 22 }, { rect: NICHE, y: 16 },
  { disc: { x: CRATER.x, z: CRATER.z, r: CRATER.r }, y: 24 }, { rect: STAIR, y: 24 }, { rect: SHELF, y: 24 }, { rect: MINE, y: 29 },
  { path: TUNNEL, y: 15.5 }, { rect: SONG, y: 14 }, { rect: LAKE, y: 40 }, { rect: BAY, y: 30 }, { rect: BAY_MOUTH, y: 30 }, { rect: SHAFT, y: 15 }, { rect: ANTE, y: 18 }, { disc: HALL, y: 42 }
];
/** The ceiling over (x, z): the lowest of the rooms' there, or null out of every room (out of doors, the trail). */
export function ceilingAt(x, z) {
  let y = null;
  for (const c of CEILINGS) {
    const over = c.rect ? inRect(c.rect, x, z) : c.disc ? inDisc(c.disc, x, z) : onPath(c.path, x, z) !== null;
    if (over && (y === null || c.y < y)) y = c.y;
  }
  return y;
}

// ---------------------------------------------------------------- rooms of hearing
/** Rooms of hearing: a noise is heard only in its own room (cave/noise.js). Each is shapes and a band of heights. */
export const ROOMS = [
  { name: 'gallery', y0: 8, y1: 24, has: (x, z) => inRect(BORE, x, z) || inRect(GALLERY, x, z) || inRect(NICHE, x, z) },
  { name: 'crater', y0: 4, y1: 20, has: (x, z) => craterFloor(x, z) !== null || inRect(LINK, x, z) || inRect(STAIR, x, z) || inRect(SHELF, x, z) },
  { name: 'mine', y0: 20, y1: 30, has: (x, z) => inRect(MINE, x, z) },
  // The lake's hall before the tunnel: where the tunnel's mouth opens onto the shore, the shore is the lake's room.
  { name: 'lake', y0: 4, y1: 40, has: (x, z) => inRect(LAKE, x, z) || inRect(BAY, x, z) || inRect(BAY_MOUTH, x, z) || inRect(SHAFT, x, z) },
  { name: 'tunnel', y0: 5, y1: 16, has: (x, z) => onPath(TUNNEL, x, z) !== null || inRect(SONG, x, z) },
  { name: 'ante', y0: 6, y1: 20, has: (x, z) => inRect(ANTE, x, z) && !inDisc(HALL, x, z) },
  { name: 'hall', y0: 6, y1: 44, has: (x, z) => inDisc(HALL, x, z) }
];
/** The room of hearing at (x, z, y), or null (out of doors). */
export const roomAt = (x, z, y) => ROOMS.find(r => y >= r.y0 && y <= r.y1 && r.has(x, z))?.name ?? null;

// ---------------------------------------------------------------- the road, anchors
/** The road of the story: what falls on it crumbles into rubble (rule 21). */
export const ROAD_LINES = [
  [[72, -210], [86, -204], [100, -200], [108, -207], [111, -211.5], [115, -214], [140, -214], [168, -214], [176, -220], [176, -232], [167.2, -240.4], [164.6, -242.2]],
  [[164.6, -242.2], [158, -246.5], [150, -252], [148, -258], [150, -262], [150, -276], [150, -284], [142, -287], [136, -291], [136, -300], [128, -310], [128, -320]]
];

const spot = (x, z, y, fx = 0, fz = -1) => ({ x, z, y: y ?? land(x, z), fx, fz });
export const SPOTS = {
  trail: spot(76, -208.5, undefined, 1, 0),
  mouth: spot(114, -214, undefined, 1, 0),
  gallery: spot(168, -212, undefined, 0, -1),
  crater: spot(170, -226, undefined, 0, -1),
  shore: spot(146, -259, undefined, 0, -1),
  isleB: spot(152.6, -276.6, undefined, 0, -1),
  shelf: spot(144, -287, undefined, -1, 0),
  door: spot(136, -297, undefined, 0, -1),
  mine: spot(192, -218, undefined, 0, 1),
  bowl: spot(128, -324, undefined, 0, 1)
};
