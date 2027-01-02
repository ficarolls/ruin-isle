// The closed wood's outside as one height: the top of the dark sheet the view draws from outside the wood (its heads sit
// on it), as a pure function of the place, for the rules (rooms.js wallAt beside the way in) and for the view's sheet
// (view/stages/isle/forest/land.js hillGeometry). No three.js: the rules can read it. Given by isle-wood, 28 Dec.
// The place's own things come in by argument (land.js imports nothing back from here).
import { outside, wallAt } from './rooms.js';

const hash = (x, z) => { const v = Math.sin(x * 12.9898 + z * 78.233) * 43758.5453; return v - Math.floor(v); };
const step = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
/** Smooth value noise in [0, 1]. */
function smooth(x, z) {
  const i = Math.floor(x), j = Math.floor(z), u = x - i, v = z - j, fu = u * u * (3 - 2 * u), fv = v * v * (3 - 2 * v);
  const a = hash(i, j), b = hash(i + 1, j), c = hash(i, j + 1), d = hash(i + 1, j + 1);
  return a + (b - a) * fu + (c - a) * fv + (a - b - c + d) * fu * fv;
}
/** The north edge of the wood's box toward the Hearth, as the sheet reads it. */
export const SHEET_Z1 = -160;
/** How high the crowns stand over the wood's floor, from outside: 9 m at the box's border to 22 m inside it. */
export function outsideTop(x, z, BOUNDS) {
  const border = Math.min(BOUNDS.x1 - x, SHEET_Z1 - z, x - BOUNDS.x0, z - BOUNDS.z0) + (smooth(x * .05 + 3, z * .05) - .5) * 10;
  return 9 + 13 * step(0, 45, border) + smooth(x * .08, z * .08 + 5) * 3;
}
/**
 * The sheet's top at (x, z), world height, or null off the land: the wood's own floor (its closed wall's foot, wallAt)
 * plus the crowns' height, folding down to the moss toward the meadow and the Hearth (20 m), the glade's sky, the way
 * in and the coast (12 m). `at`: { land(x, z), BOUNDS, GLADE, FLOOR, off(x, z)?, z1? } (off: no land there, by default
 * land gives null, a rules' memo of it keeps the coast's 24 looks cheap; z1: its north edge, SHEET_Z1).
 */
export function sheetTop(x, z, { land, BOUNDS, GLADE, FLOOR, off = (a, b) => land(a, b) === null, z1 = SHEET_Z1 }) {
  const y = land(x, z);
  if (y === null) return null;
  const d = outside(x, z), ground = d > 0 ? Math.min(y, Math.max(FLOOR, y - wallAt(d))) : y;
  const border = Math.min(BOUNDS.x1 - x, z1 - z, x - BOUNDS.x0, z - BOUNDS.z0) / 20, sky = Math.max(0, Math.hypot(x - GLADE.x, z - GLADE.z) - (GLADE.r - 6)) / 10;
  let coast = 12;
  for (let r = 3; r < coast; r += 3) for (let a = 0; a < 8; a++) if (off(x + Math.cos(a * .785) * r, z + Math.sin(a * .785) * r)) { coast = Math.min(coast, r); break; }
  const way = x > -114 ? Math.max(0, Math.abs(z + 217) - 3) / 8 : 1, e = Math.min(1, border, sky, way, coast / 12), f = Math.sqrt(Math.max(0, 1 - (1 - e) ** 2));
  return ground - 1 + (outsideTop(x, z, BOUNDS) - 3) * f;
}
/** How far in from where it folds (x, z) stands, 0 to 1 (1: on top), without the coast: the rules slide down it by this. */
export function sheetEdge(x, z, { BOUNDS, GLADE, z1 = SHEET_Z1 }) {
  const border = Math.min(BOUNDS.x1 - x, z1 - z, x - BOUNDS.x0, z - BOUNDS.z0) / 20, sky = Math.max(0, Math.hypot(x - GLADE.x, z - GLADE.z) - (GLADE.r - 6)) / 10;
  const way = x > -114 ? Math.max(0, Math.abs(z + 217) - 3) / 8 : 1;
  return Math.min(1, border, sky, way);
}
/** How far down its side the sheet has folded at (x, z): 0 on top, 1 at the moss (the view darkens its side by it). */
export function sheetDown(x, z, { land, BOUNDS, GLADE, off = (a, b) => land(a, b) === null, z1 = SHEET_Z1 }) {
  const border = Math.min(BOUNDS.x1 - x, z1 - z, x - BOUNDS.x0, z - BOUNDS.z0) / 20, sky = Math.max(0, Math.hypot(x - GLADE.x, z - GLADE.z) - (GLADE.r - 6)) / 10;
  let coast = 12;
  if (off(x, z)) coast = 0;
  else for (let r = 3; r < coast; r += 3) for (let a = 0; a < 8; a++) if (off(x + Math.cos(a * .785) * r, z + Math.sin(a * .785) * r)) { coast = Math.min(coast, r); break; }
  const way = x > -114 ? Math.max(0, Math.abs(z + 217) - 3) / 8 : 1, e = Math.min(1, border, sky, way, coast / 12);
  return 1 - Math.sqrt(Math.max(0, 1 - (1 - e) ** 2));
}
