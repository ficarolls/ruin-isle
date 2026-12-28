// The body of the isle north of the meadow: one mass of land with bays cut into it, as map.png draws it. The Hearth's
// green plateau in the middle, the forest's high land to the west, foothills rising east to the mountain, the bay of
// the shore behind with the wrecks. The places' own lanes refine their land inside their boxes; until then this is
// their plain land, and the Hearth's rules stand on it. Plane x/z, y up; north is -z.

import { fbm, noise, smoothstep } from '../../geometry.js';

/** A soft blob: 1 in its middle, 0 past its rim; `rx` and `rz` its half sizes. */
const blob = (x, z, cx, cz, rx, rz) => {
  const d = Math.hypot((x - cx) / rx, (z - cz) / rz);
  return 1 - smoothstep(.55, 1, d);
};

/** The Hearth's plateau: flat at 2 m round its fire, as its first rules gave it, rising a little to its rim. */
export const HEARTH_FLAT = { x: 0, z: -180, r: 30, y: 2 };

/** The height of the isle's body at (x, z), or null over the sea. */
export function body(x, z) {
  if (z > -8 || z < -480 || x < -260 || x > 260) return null;
  // Nothing of the body comes near the meadow itself: its arms keep an inlet of 25 to 40 m from it.
  if (z > -150 && x > -84 && x < 52) return null;
  // Nor near its rock: the crag may reach 140 m west and into the sea south-west of it.
  if (z > -76 && x > -150 && x <= -84) return null;
  // Land: the plateau, the forest, the foothills, a northern rim round the bay; its coast ragged.
  // The coast wanders: every shape below is read through a slow warp, so no rim is a circle.
  const wx = x + (fbm(x * .006 + 7, z * .006) - .5) * 90, wz = z + (fbm(x * .006, z * .006 + 4) - .5) * 90;
  const rag = (fbm(x * .022 + 3, z * .022 - 2) - .5) * .55;
  const plateau = Math.max(blob(wx, wz, 0, -214, 96, 78), blob(wx, wz, 0, -170, 40, 34));
  // Necks of land join the plateau to the forest, the foothills and the rim of the bay: one mass, not islets.
  const necks = Math.max(blob(wx, wz, -82, -228, 64, 58), blob(wx, wz, 82, -228, 64, 58), blob(wx, wz, 0, -282, 80, 40)) * .95;
  const forest = Math.max(blob(wx, wz, -150, -232, 84, 92), blob(wx, wz, -196, -190, 46, 52), blob(wx, wz, -112, -292, 60, 44));
  const hills = Math.max(blob(wx, wz, 150, -236, 80, 90), blob(wx, wz, 200, -200, 44, 48), blob(wx, wz, 118, -292, 58, 42));
  const north = Math.max(blob(wx, wz, -120, -340, 80, 52), blob(wx, wz, 120, -340, 80, 52), blob(wx, wz, 0, -318, 70, 34));
  // Two arms embrace the meadow (map.png): foothills in the east down to z -20, forest land behind the crag in the
  // west down to z -60. Low and green-grey; one sees them over narrow inlets, and reaches them only by the cloak.
  const east = Math.max(blob(wx, wz, 112, -110, 62, 58), blob(wx, wz, 118, -48, 56, 44), blob(wx, wz, 150, -150, 60, 50));
  // The west arm steps back west and north of the meadow's rock, which grows west and south-west into the sea.
  const west = Math.max(blob(wx, wz, -150, -132, 52, 50), blob(wx, wz, -158, -100, 36, 28), blob(wx, wz, -168, -168, 48, 44));
  let land = Math.max(plateau, forest, hills, north, necks, east, west) + rag;
  // The bay of the shore, cut into the north: its water reaches in between the forest and the foothills.
  const bay = Math.max(blob(wx, wz, 0, -380, 110, 56), blob(wx, wz, -40, -350, 38, 26) * .8);
  land -= bay * 1.6;
  if (land < .05) return null;
  // Heights: the plateau low and green, the forest high, the foothills climbing to the mountain.
  const coast = smoothstep(.05, .32, land);
  let y = 2 + plateau * 2 + forest * 12 * smoothstep(.2, .8, forest) + hills * 16 * smoothstep(.3, 1, hills) + north * 3 + east * 7 + west * 6;
  y += (fbm(x * .03, z * .03) - .5) * 5 * (1 - plateau * .8);
  // The Hearth's own ground is flat round its fire.
  const near = Math.hypot(x - HEARTH_FLAT.x, z - HEARTH_FLAT.z);
  y = near < HEARTH_FLAT.r ? HEARTH_FLAT.y : y + (HEARTH_FLAT.y - y) * (1 - smoothstep(HEARTH_FLAT.r, HEARTH_FLAT.r + 26, near));
  // Coasts fall in cliffs to the sea.
  return -6 + (y + 6) * coast + (noise(x * .2, z * .2) - .5) * .4 * coast;
}

/**
 * The body as it is drawn: a grid of `step` metres over `x0..x1, z0..z1` (view/stages/isle/hearth/land.js lays its
 * ground on these very corners and triangles), the sea's -7 where the body has none. The rules read the Hearth's floor
 * from it, so the feet stand on what is drawn (on the shore's slope the smooth body stood up to .6 m over the grid).
 */
export const BODY_GRID = { x0: -264, x1: 264, z0: -484, z1: -8, step: 4, sea: -7 };
let corners = null;
/** The drawn height of the grid's corner (i, j). */
export function bodyCorner(i, j) {
  const G = BODY_GRID, nx = (G.x1 - G.x0) / G.step, nz = (G.z1 - G.z0) / G.step;
  if (!corners) corners = new Float32Array((nx + 1) * (nz + 1)).fill(NaN);
  if (i < 0 || j < 0 || i > nx || j > nz) return G.sea;
  const k = j * (nx + 1) + i;
  if (Number.isNaN(corners[k])) corners[k] = bank(i, j) ?? body(G.x0 + i * G.step, G.z0 + j * G.step) ?? G.sea;
  return corners[k];
}
/**
 * The Hearth's bank down to the shore's beach (top 1.2 at the seam z -334): north of the plateau the body fell to the
 * sea between its corners at z -332 and -336, a slot at the seam one walked into and could not leave. Over `x0..x1`
 * the row at `z` stands so low under the beach that the drawn ground halfway, at the seam, is `foot` at least, and
 * the row before it comes down to `mid`: a slope from the plateau's 5 m over its last 6 m, that one sees as a way.
 */
export const BANK = { z: -336, x0: -8, x1: 12, foot: 1.45, mid: 3.2 };
function bank(i, j) {
  const G = BODY_GRID, x = G.x0 + i * G.step, z = G.z0 + j * G.step;
  if (x < BANK.x0 || x > BANK.x1) return null;
  if (z === BANK.z + G.step) { const own = body(x, z); return own === null ? null : Math.min(own, BANK.mid); }
  if (z !== BANK.z) return null;
  const own = body(x, z) ?? G.sea, top = bodyCorner(i, j + 1);
  return Math.max(own, 2 * BANK.foot - top);
}
/** The drawn height at (x, z): the triangle of the grid's cell it lies in (split from (i+1, j) to (i, j+1)). */
export function drawnBody(x, z) {
  const G = BODY_GRID, u = (x - G.x0) / G.step, v = (z - G.z0) / G.step, i = Math.floor(u), j = Math.floor(v), fu = u - i, fv = v - j;
  if (fu + fv <= 1) {
    const h = bodyCorner(i, j);
    return h + (bodyCorner(i + 1, j) - h) * fu + (bodyCorner(i, j + 1) - h) * fv;
  }
  const h = bodyCorner(i + 1, j + 1);
  return h + (bodyCorner(i, j + 1) - h) * (1 - fu) + (bodyCorner(i + 1, j) - h) * (1 - fv);
}
