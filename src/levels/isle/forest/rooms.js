// The forest as a chain of rooms (the driver's plan after the third blind player, 27 Dec): each room free to roam, at
// most three ways out of it, and between them the wood CLOSED: a steep wall that rises from the room's edge and goes on
// rising as a roof's slope, so whoever comes down on it (a glide, a fall from a deck) slides into the nearest room. The
// picture of the walls is isle-wood's; these are the rules.

/** The road of the story through the rooms (land.js re-exports it): its two lines, the Hearth's to the burning tree (over
 *  the brook north of the pool, where its west bank is climbed) and on to the glade. */
export const ROAD_LINES = [
  [[-72, -214], [-108, -220], [-122, -222], [-112, -213], [-114, -204], [-128, -203.5], [-131, -196], [-131, -190], [-137, -184], [-141, -178], [-148, -178], [-152, -184], [-157, -197]],
  [[-164, -196], [-167, -188], [-167, -198], [-168, -210], [-171, -217], [-170, -224], [-182, -232]]
];

/** The rooms: middle, radius. Each keeps its places (hall, bank, burning tree, thicket, glade, the Elder's brook, well). */
export const ROOMS = {
  hall: { x: -110, z: -219, r: 15 },
  bank: { x: -133, z: -201, r: 13 },
  ember: { x: -158, z: -195, r: 13 },
  thicket: { x: -172, z: -180, r: 12 },
  glade: { x: -196, z: -232, r: 31 },
  // The glade's open side to the sea in the west: the light of the arena, its cliff with the low root (GLADE_RIM).
  sea: { x: -224, z: -224, r: 13 },
  felling: { x: -138, z: -234, r: 11 },
  pip: { x: -119, z: -249, r: 7 },
  well: { x: -128, z: -262, r: 9 },
  elder: { x: -162, z: -270, r: 18 },
  beach: { x: -212, z: -175, r: 9 }
};

/**
 * The ways between them: a line of points and its half width. `road`: the road on, lamp arches, at least 5 m wide (the
 * hunt runs it backwards); `above`: the way over the decks, here only where it touches the ground (the root ridge down
 * into the glade); `secret`: dim and narrow. The fork mushroom, the great tree's root and the decks are the way above
 * from the hall: they need no corridor on the ground.
 */
export const WAYS = [
  ...ROAD_LINES.map(line => ({ kind: 'road', half: 4, line })),
  { kind: 'above', half: 2.2, line: [[-158, -214], [-158, -240], [-167, -238]] },                // T3's root ridge down into the glade
  { kind: 'secret', half: 1.6, line: [[-118, -235], [-124, -237], [-129, -237.5]] },                             // hall > felling
  { kind: 'secret', half: 1.6, line: [[-131, -240], [-124, -245]] },                             // felling > Pip's stump
  { kind: 'secret', half: 1.6, line: [[-124, -253], [-127, -255]] },                             // Pip > well
  { kind: 'secret', half: 1.8, line: [[-136, -265], [-145, -268]] },                             // well > the Elder's brook
  { kind: 'secret', half: 1.8, line: [[-184, -256], [-176, -256], [-166, -256]] },                             // glade > the Elder's brook
  { kind: 'secret', half: 1.8, line: [[-183, -182], [-195, -181], [-207, -177]] }                              // thicket > the beach
];

const segment = (x, z, [ax, az], [bx, bz]) => {
  const dx = bx - ax, dz = bz - az, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)));
  return Math.hypot(x - ax - dx * t, z - az - dz * t);
};

/** The nearest point of a way on the ground (not the way above), at its middle line: a way has no rim. */
export function nearestWay(x, z) {
  let best = null;
  for (const w of WAYS) {
    if (w.kind === 'above') continue;
    for (let k = 1; k < w.line.length; k++) {
      const [ax, az] = w.line[k - 1], [bx, bz] = w.line[k], dx = bx - ax, dz = bz - az;
      const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)));
      const px = ax + dx * t, pz = az + dz * t, d = Math.hypot(x - px, z - pz);
      if (!best || d < best.d) best = { x: px, z: pz, d };
    }
  }
  return best;
}

/** How deep (x, z) stands inside its room, in metres (0 or less outside every room). */
export const depth = (x, z) => Math.max(...Object.values(ROOMS).map(r => r.r - Math.hypot(x - r.x, z - r.z)));

/** Whether a trunk of radius r at (x, z) would stand in a way (its walls are then left out: the way is the way). */
export const inWay = (x, z, r) => WAYS.some(w => w.line.some((p, i) => i > 0 && segment(x, z, w.line[i - 1], p) < w.half + r));

/** How far (x, z) is outside every room and way, in metres: 0 inside. `ground`: only the ways on the floor (the way
 *  above's ridge is no place to slide to from beside it). */
export function outside(x, z, ground = false) {
  let d = Infinity;
  for (const r of Object.values(ROOMS)) d = Math.min(d, Math.hypot(x - r.x, z - r.z) - r.r);
  if (d <= 0) return 0;
  for (const w of WAYS) {
    if (ground && w.kind === 'above') continue;
    for (let i = 1; i < w.line.length; i++) d = Math.min(d, segment(x, z, w.line[i - 1], w.line[i]) - w.half);
  }
  return Math.max(0, d);
}

/** The closed wood's rise over its own ground at depth `d` outside the rooms (from 2.2 m out): 3.2 m in its first metre, then
 *  a roof's slope of 1.25 (51°, over the 45° one slides down), up to TOP. */
export const WALL = { first: 3.2, slope: 1.25, top: 45 };
// A room has no fourth wall (the driver, 27 Dec): behind its rim's row of trunks the wood is empty for WINGS m, a flat
// dark floor at the room's height where the eye may stand; only then the painted wall and the slope. The hero stops at
// the rim (its trunks stand close); one who comes down on the wings from the air slides into the room.
export const WINGS = 9;
export const wallAt = d => { d -= WINGS; return d <= 0 ? 0 : Math.min(WALL.top, d < 1 ? WALL.first * d : WALL.first + (d - 1) * WALL.slope); };

/** The way down off the closed wood at (x, z): toward the nearest room or way (numerically), or null inside. */
export function downhill(x, z) {
  if (outside(x, z) <= 0) return null;
  const d = outside(x, z, true), e = .25;
  const gx = outside(x + e, z, true) - outside(x - e, z, true), gz = outside(x, z + e, true) - outside(x, z - e, true), n = Math.hypot(gx, gz) || 1;
  return { gx: -gx / n, gz: -gz / n, d };
}

/**
 * The first row of trunks at every room's rim: a trunk every RIM.step m, RIM.out m outside the room, so close that no
 * one walks between them (gaps of .7 m), none where a way leaves it or another room touches. isle-wood draws them with
 * roots between. In the rules they are walls only to one inside the rooms (script.js solids): one who came down on the
 * wings behind them slides through into the room.
 */
export const RIM = { out: 1.1, step: 2.2, r: .75, back: WINGS };
const placed = [];
export const RIM_TRUNKS = Object.entries(ROOMS).flatMap(([name, room]) => {
  const n = Math.max(6, Math.round(2 * Math.PI * (room.r + RIM.out) / RIM.step)), out = [];
  for (let i = 0; i < n; i++) {
    const a = (i + (name.length % 3) * .33) / n * 2 * Math.PI, x = room.x + Math.cos(a) * (room.r + RIM.out), z = room.z + Math.sin(a) * (room.r + RIM.out);
    // Not in a way's mouth, nor inside another room.
    if (WAYS.some(w => w.line.some((p, k) => k > 0 && segment(x, z, w.line[k - 1], p) < w.half + RIM.r + .4))) continue;
    if (Object.entries(ROOMS).some(([other, r]) => other !== name && Math.hypot(x - r.x, z - r.z) < r.r + RIM.r)) continue;
    // Two rooms' rims meet: not two trunks in one place.
    if (placed.some(([u, w]) => Math.hypot(u - x, w - z) < RIM.step * .7)) continue;
    placed.push([x, z]);
    out.push([x, z, RIM.r]);
  }
  return out;
});

/** Pairs of rooms whose rims stand less than 2 × WINGS apart: they share their wings (isle-wood draws one empty floor). */
export const SHARED_WINGS = Object.entries(ROOMS).flatMap(([a, ra], i, all) => all.slice(i + 1)
  .filter(([, rb]) => Math.hypot(ra.x - rb.x, ra.z - rb.z) - ra.r - rb.r < 2 * WINGS).map(([b]) => [a, b]));
