// The Hearth's things that break (src/toys.js): the barrels, pots, woodpiles and the cart that isle-crag's hearth.glb
// stands round the square (its `breakable-<what>-<n>` nodes, here by the same places). Ids 1000 and up (IDS).
import { GROUND, land } from './land.js';
import { HUNT_FIELDS, HUNT_THINGS } from '../hunt-things.js';
import { villageColliders } from './solids.js';
import { HOUSES, ROADS, BENCH, STALL } from './village.js';
import { DOORS, GARDEN, LECTERN, SHELLS, TOWER_SHELL, out } from './shell.js';
import { boxGapOf, fromBoxFrame, inBoxFrame } from '../../../geometry.js';

/** From the file's nodes: kind, x, z. A woodpile and the cart break as wood, the size of a crate. */
const FROM_FILE = [
  ['barrel', 15.25, -188.38], ['pot', 15.6, -186.83], ['barrel', 15.6, -171.42], ['pot', 14.97, -169.84],
  ['barrel', -11.98, -167.24], ['pot', -14.2, -167.34], ['barrel', -17.05, -184.38], ['pot', -16.6, -185.9],
  ['barrel', -7.2, -195.3], ['pot', -5.77, -196.17], ['crate', 13.87, -168.53], ['crate', -14.56, -169.42], ['crate', -9.97, -165.6]
];
export const NAMES = ['barrel-1', 'pot-1', 'barrel-2', 'pot-2', 'barrel-3', 'pot-3', 'barrel-4', 'pot-4', 'barrel-5', 'pot-5', 'woodpile-1', 'woodpile-2', 'cart-1'];
// On the land where each stands (the square is not quite flat); a few moved off the house walls (three pots stood
// inside the walls' solids since the houses are boxes on their drawn walls).
// Each stands .45 m off its house's solid (the house, its plinth and steps): by the wall, never in it.
// A house's footprint for this: its plinth with the landing and its stairs, as one turned box (a thing on the stairs
// stood in the way of the road; on the plinth it would hang over its edge).
const HOUSE_SOLIDS = [...villageColliders().filter(c => /^house-\d+/.test(c.name)), ...HOUSES.flatMap((h, i) => {
  const s = SHELLS[i];
  if (!s.plinth) return [];
  // and a metre and a half of the square before them, where one walks up to the door.
  const f1 = (s.stairs.length ? s.stairs.at(-1).f1 : s.plinth.f1) + 1.5, f0 = s.plinth.f0, mid = out(h, 0, (f0 + f1) / 2);
  return [{ box: true, turn: h.yaw, ...mid, hx: (s.plinth.a1 - s.plinth.a0) / 2, hz: (f1 - f0) / 2 }];
})];
function offWalls(x, z) {
  // Twice round: a thing pushed off one house may stand against the next (or its porch post).
  for (const c of [...HOUSE_SOLIDS, ...HOUSE_SOLIDS]) {
    if (!c.box) {
      const d = Math.hypot(x - c.x, z - c.z);
      if (d < c.r + .45) [x, z] = [c.x + (x - c.x) / (d || 1) * (c.r + .45), c.z + (z - c.z) / (d || 1) * (c.r + .45)];
      continue;
    }
    if (boxGapOf(c, x, z) >= .45) continue;
    const [lx, lz] = inBoxFrame(c, x, z), fx = c.hx + .45 - Math.abs(lx), fz = c.hz + .45 - Math.abs(lz);
    [x, z] = fromBoxFrame(c, fx < fz ? Math.sign(lx || 1) * (c.hx + .45) : lx, fx < fz ? lz : Math.sign(lz || 1) * (c.hz + .45));
  }
  return [x, z];
}
// Trigonometry in the wall frames differs by a few last bits between
// engines. Store the same derived solids when a replay enters the Hearth.
const fixed = n => Math.round(n * 1e10) / 1e10;
export const THINGS = FROM_FILE.map(([kind, x0, z0], i) => {
  const [x, z] = offWalls(x0, z0);
  return { id: 1000 + i, kind, x: fixed(x), z: fixed(z), y: fixed(land(x, z) ?? GROUND) };
});
// The cracked stone in the walled garden's west wall (the hammer opens the way to its chest): it fills the gap the
// garden's land leaves in that wall.
const gapAt = out(GARDEN, GARDEN.gap.a + GARDEN.wall / 2, GARDEN.gap.f);
THINGS.push({ id: 1013, kind: 'wallstone', x: fixed(gapAt.x), z: fixed(gapAt.z), y: GROUND, hx: .75, hz: .33, turn: fixed(GARDEN.yaw - Math.PI / 2) });
// Three loaves on the market stall before the south gap: they crumble at a blow, and are there again after a rest.
for (const [i, a] of [-.8, .05, .75].entries()) THINGS.push({ id: 1014 + i, kind: 'loaf', ...out(STALL, a, .05), y: GROUND + STALL.h });
NAMES.push('garden-stone-1');

/**
 * The road of the story in the Hearth (build.md 21): from where the glide lands to the fire, the bench, every plinth's
 * top (by its stairs), the rooms behind the doors and the lectern, the tower's plinth, and each road's end at the
 * smoke. What falls on it crumbles. The doors stand open for the check (the story's own gates).
 */
// On a plinth's landing before its door.
const onPlinth = (h, s) => ({ ...out(h, s.stairs.length ? (s.stairs[0].a0 + s.stairs[0].a1) / 2 : 0, s.plinth.f1 - .5), y: s.plinth.top });
const landing = { x: 0, z: -162 }, bench = { x: BENCH.x + .8, z: BENCH.z + .4 };
const bookDoor = SHELLS[DOORS.find(d => d.name === 'book').house].door;
const bookHouse = HOUSES[bookDoor.house];
const xz = ({ x, z }) => [x, z];
const byBook = forward => xz(out(bookHouse, bookDoor.a, bookDoor.f + forward));
// Round the family before the fire (village.js FIGURES), west of the heart, to the square's south side.
const roundFamily = [-4.9, -167.8], squareSouth = [-3.8, -174.2], squareEast = byBook(8);
export const ROAD = {
  width: 3,
  lines: [
    [xz(landing), roundFamily, squareSouth, [-5, -175], xz(bench), ROADS[0].points[0]],
    [squareSouth, squareEast, ROADS[1].points[0]],
    [squareEast, [5, -179], [4, -187], ROADS[2].points[0]],
    // Turn toward the lectern deep enough inside that the hint clears the jambs.
    [squareEast, byBook(-3.5), xz(LECTERN)],
    ...ROADS.map(r => r.points)
  ],
  from: landing,
  to: [
    { name: 'fire', x: 0, z: -176.5 },
    { name: 'bench', ...bench },
    ...HOUSES.flatMap((h, i) => SHELLS[i].plinth ? [{ name: `plinth-${i}`, ...onPlinth(h, SHELLS[i]) }] : []),
    ...DOORS.map(d => ({ name: `room-${d.name}`, ...out(HOUSES[d.house], 0, 0), y: SHELLS[d.house].door.base })),
    { name: 'lectern', x: LECTERN.x, z: LECTERN.z, y: LECTERN.y },
    { name: 'tower', ...out(TOWER_SHELL.frame, 0, 2.9), y: TOWER_SHELL.plinth.top },
    ...ROADS.map(r => ({ name: `to-${r.to}`, x: r.points.at(-1)[0] * .96, z: r.points.at(-1)[1] }))
  ],
  bounds: { x0: -72, x1: 72, z0: -334, z1: -156 }
};

// The hunt's things beside the forest's road (isle-hunt, ids 1900-1989).
export const hearthToys = { things: [...THINGS, ...HUNT_THINGS], fields: [...HUNT_FIELDS], water: [], road: ROAD, bounds: { x0: -70, x1: 70, z0: -336, z1: -156 } };
