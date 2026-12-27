// The Hearth's built shapes as plain numbers, from village.js: what the rules walk on and run into, and what the
// picture draws (the blocks of the plain picture and tools/hearth.py read the same lists). Plane x/z, y up.
//   land: plinth tops and their stairs, the garden's walls (nothing stands over them: the part's height there)
//   boards: roofs, the belfry floor, the tower's top (src/board.js: turned, tilted planes with something under them)
//   walls: thin solids from a floor to a height (the houses' walls with a gap at a door that opens, the tower's shaft
//          and the posts of its belfry); a shut house is one solid to its eaves
// A house's own frame: `a` across its front (to its right, seen from the fire), `f` forward, toward the fire.
import { topOf } from '../../../board.js';
import { fromBoxFrame, inBoxFrame } from '../../../geometry.js';
import { GROUND } from './base.js';
import { HOUSES, TOWER, FIRE_PLACE, at, toFire } from './village.js';

/** World (x, z) of a point `a` across and `f` forward of a thing turned by `yaw` (as village.js turns them). */
export function out(t, a, f) {
  const [x, z] = fromBoxFrame({ ...t, turn: t.yaw }, a, f);
  return { x, z };
}
/** The frame point of a world (x, z): `{ a, f }` (inBoxFrame's own). */
export function into(t, x, z) {
  const [a, f] = inBoxFrame({ ...t, turn: t.yaw }, x, z);
  return { a, f };
}

/** The stone a house stands on: its walls and .4 m round them, 1.3 m before its front (a landing at the door). Then stairs of risers at most .3 m and
 *  treads of .4 m, 1.8 m wide, down to the square. */
export const PLINTH = { margin: .4, front: 1.3, riser: .3, tread: .4, width: 1.8 };
/** How far a roof runs out over the walls, and its rise to the ridge (tools/hearth.py's gables). */
export const ROOF = { cottage: { rise: 2.8, over: .75 }, tall: { rise: 3, over: .75 }, long: { rise: 2.6, over: .75 }, shed: { rise: 1.3, over: .75 } };
/** Where a house's door is along its front. */
const DOOR_A = { cottage: -1.2, tall: 0, long: 0, shed: 0 };
const WALL = .3;
/** A door's width: wide enough that the road check's half-metre grid finds the way through it at any turn. */
export const DOOR_W = 1.6;

/**
 * The doors that open (one per house of the three; the rest are painted shut): `bakery` and `book` open to the power
 * key; `lamp` opens when its window lamp is lit (a blow of fire: the sword's flame, or one kindled at the camp fire).
 * `house` indexes HOUSES.
 */
export const DOORS = [
  { name: 'bakery', house: 5, opens: 'press' },
  { name: 'book', house: 3, opens: 'press' },
  { name: 'lamp', house: 6, opens: 'flame' }
];
const doorOf = i => DOORS.find(d => d.house === i) ?? null;

/** Everything of one house: its plinth's rectangle, its stairs, walls, roof planes and door. */
export function houseShell(h, i) {
  const base = GROUND + h.plinth, hw = h.w / 2, hd = h.d / 2, roof = ROOF[h.kind], door = doorOf(i), da = DOOR_A[h.kind];
  const plinth = h.plinth > .05 ? { a0: -hw - PLINTH.margin, a1: hw + PLINTH.margin, f0: -hd - PLINTH.margin, f1: hd + PLINTH.front, top: base } : null;
  // Stairs: n risers from the plinth's top to the ground; n - 1 treads stand out in front of the plinth.
  const n = plinth ? Math.max(1, Math.ceil(h.plinth / PLINTH.riser - 1e-9)) : 0;
  const stairs = [];
  for (let k = 1; k < n; k++) {
    stairs.push({ a0: da - PLINTH.width / 2, a1: da + PLINTH.width / 2, f0: plinth.f1 + (k - 1) * PLINTH.tread, f1: plinth.f1 + k * PLINTH.tread, top: GROUND + h.plinth * (n - k) / n });
  }
  // Walls: a shut house is one block to its eaves; an open one four walls with a gap of DOOR_W at its door.
  const top = base + h.eave, wallTop = top - .3, walls = [];
  if (!door) walls.push({ name: `house-${i}`, a: 0, f: 0, ha: hw, hf: hd, low: GROUND - 1, high: wallTop });
  else {
    walls.push({ name: `house-${i}-back`, a: 0, f: -hd + WALL / 2, ha: hw, hf: WALL / 2, low: base - .2, high: wallTop });
    for (const side of [-1, 1]) walls.push({ name: `house-${i}-side`, a: side * (hw - WALL / 2), f: 0, ha: WALL / 2, hf: hd, low: base - .2, high: wallTop });
    const l = da - DOOR_W / 2, r = da + DOOR_W / 2;
    walls.push({ name: `house-${i}-front`, a: (-hw + l) / 2, f: hd - WALL / 2, ha: (l + hw) / 2, hf: WALL / 2, low: base - .2, high: wallTop });
    walls.push({ name: `house-${i}-front`, a: (r + hw) / 2, f: hd - WALL / 2, ha: (hw - r) / 2, hf: WALL / 2, low: base - .2, high: wallTop });
    // Over the door the wall goes on from 2.2 m.
    walls.push({ name: `house-${i}-lintel`, a: da, f: hd - WALL / 2, ha: DOOR_W / 2, hf: WALL / 2, low: base + 2.2, high: wallTop });
  }
  // The porch posts of a long house.
  if (h.kind === 'long') for (const s of [-1.7, 1.7]) walls.push({ name: `house-${i}-post`, a: s, f: hd + 1.6, ha: .15, hf: .15, low: base - 1, high: base + 2.6 });
  // Two roof planes, each from the ridge down and out past the walls by `over`: the ridge along the front (over f = 0),
  // or, on a house whose gable faces the square, along its depth (over a = 0).
  const boards = [];
  if (!h.gable) {
    const run = hd + roof.over, slope = roof.rise / hd;
    for (const side of [1, -1]) {
      // Ahead (up the plane) is toward the ridge: against `side`.
      const mid = out(h, 0, side * run / 2), dir = { x: -side * Math.sin(h.yaw), z: -side * Math.cos(h.yaw) };
      boards.push({ hl: run / 2, hw: hw + roof.over, pose: { x: mid.x, z: mid.z, y: top + roof.rise - slope * run / 2, yaw: Math.atan2(dir.z, dir.x), pitch: Math.atan(slope), roll: 0 } });
    }
  } else {
    const run = hw + roof.over, slope = roof.rise / hw;
    for (const side of [1, -1]) {
      const mid = out(h, side * run / 2, 0), dir = { x: -side * Math.cos(h.yaw), z: side * Math.sin(h.yaw) };
      boards.push({ hl: run / 2, hw: hd + roof.over, pose: { x: mid.x, z: mid.z, y: top + roof.rise - slope * run / 2, yaw: Math.atan2(dir.z, dir.x), pitch: Math.atan(slope), roll: 0 } });
    }
  }
  return { plinth, stairs, walls, boards, door: door && { ...door, a: da, f: hd, base }, top, ridge: top + roof.rise };
}

/** The bell tower: a shaft of stone to its belfry floor (7.5 m: a drop from it hurts no one, even from a jump), four
 *  posts round the belfry, its flat top at 14 m with a low rim. Stairs up its plinth face the fire. */
export const BELFRY = 7.5, TOWER_TOP = 14;
export function towerShell() {
  const t = { ...TOWER, yaw: toFire(TOWER.x, TOWER.z), w: 5, d: 5, plinth: TOWER.plinth, kind: 'tower' };
  const hw = TOWER.half, base = GROUND + TOWER.plinth, n = Math.ceil(TOWER.plinth / PLINTH.riser - 1e-9);
  // A landing of a metre before its door, as the houses have.
  const plinth = { a0: -2.5, a1: 2.5, f0: -2.5, f1: 3.5, top: base };
  const stairs = [];
  for (let k = 1; k < n; k++) stairs.push({ a0: -PLINTH.width / 2, a1: PLINTH.width / 2, f0: 3.5 + (k - 1) * PLINTH.tread, f1: 3.5 + k * PLINTH.tread, top: GROUND + TOWER.plinth * (n - k) / n });
  const walls = [{ name: 'tower-shaft', a: 0, f: 0, ha: hw, hf: hw, low: GROUND - 1, high: GROUND + BELFRY - .3 }];
  for (const [sa, sf] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) walls.push({ name: 'tower-post', a: sa * (hw - .25), f: sf * (hw - .25), ha: .25, hf: .25, low: GROUND + BELFRY - .2, high: GROUND + TOWER_TOP - .3 });
  // A board's yaw turns from +x toward +z; the tower frame turns the other way.
  const floorAt = y => ({ hl: hw, hw, pose: { x: t.x, z: t.z, y, yaw: -t.yaw, pitch: 0, roll: 0 } });
  return { frame: t, plinth, stairs, walls, boards: [floorAt(GROUND + BELFRY), floorAt(GROUND + TOWER_TOP)] };
}

/**
 * The walled garden behind the two north-west houses: walls 2.4 m high, .6 m thick, walked on top; a cracked stone in
 * its west wall (the hammer opens it), a stone step inside 1.1 m high, from which the wall's top is a jump. Chest B is
 * in it. Its frame turns to the fire like the houses.
 */
const gardenAt = at(.9, 30.5);
export const GARDEN = { ...gardenAt, yaw: toFire(gardenAt.x, gardenAt.z), ha: 3.6, hf: 3, wall: .6, high: 2.4, gap: { a: -3.6, f: 0, half: .8 }, step: { a: 2.2, f: -1.6, ha: .6, hf: .6, top: 1.1 } };

/** The garden's walls as land: `{ a0, a1, f0, f1, top }` rectangles of its frame (without the cracked stone's gap). */
export function gardenLand(open = false) {
  const { ha, hf, wall, high, gap, step } = GARDEN, t = GROUND + high, out_ = [];
  out_.push({ a0: -ha, a1: ha, f0: -hf, f1: -hf + wall, top: t }, { a0: -ha, a1: ha, f0: hf - wall, f1: hf, top: t });
  out_.push({ a0: ha - wall, a1: ha, f0: -hf, f1: hf, top: t });
  // The west wall, with the cracked stone's gap when it is broken.
  if (open) out_.push({ a0: -ha, a1: -ha + wall, f0: -hf, f1: gap.f - gap.half, top: t }, { a0: -ha, a1: -ha + wall, f0: gap.f + gap.half, f1: hf, top: t });
  else out_.push({ a0: -ha, a1: -ha + wall, f0: -hf, f1: hf, top: t });
  out_.push({ a0: step.a - step.ha, a1: step.a + step.ha, f0: step.f - step.hf, f1: step.f + step.hf, top: GROUND + step.top });
  return out_;
}

/** The houses, the tower and the garden, built once. */
export const SHELLS = HOUSES.map(houseShell);
export const TOWER_SHELL = towerShell();

/** The top of a house's roof at (x, z), or null off it. */
function roofTop(i, x, z) {
  let best = null;
  for (const b of SHELLS[i].boards) {
    const y = topOf(b, x, z);
    if (y !== null && (best === null || y > best)) best = y;
  }
  return best;
}
/** The nearest point of a house's roof (its outline in its frame) toward a point. */
function roofEdge(i, x, z) {
  const h = HOUSES[i], r = ROOF[h.kind], p = into(h, x, z);
  const ea = h.w / 2 + r.over - .05, ef = h.d / 2 + r.over - .05;
  const q = out(h, Math.max(-ea, Math.min(ea, p.a)), Math.max(-ef, Math.min(ef, p.f)));
  return { ...q, y: roofTop(i, q.x, q.z) };
}
/** The belfry floor's edge toward a point: where a plank from a roof rests on it. */
function belfryEdge(x, z) {
  const t = TOWER_SHELL.frame, d = Math.hypot(x - t.x, z - t.z) || 1, r = TOWER.half - .3;
  return { x: t.x + (x - t.x) / d * r, z: t.z + (z - t.z) / d * r, y: GROUND + BELFRY };
}
/**
 * Planks from roof to roof over the gaps, so the roofs make a run round the square (all but the landing's gap in the
 * south): `[from, to, width]`, houses by index (`'belfry'`: the tower's bell floor); a wide one is a covered passage,
 * walked under too. The tall house's plank to the belfry: in three glides the Live Test never reached its chest.
 */
export const PLANKS = [[1, 2, .7], [6, 7, .7], [8, 9, 2.4], [0, 'belfry', .7]];
function plankBoard([i, j, width]) {
  const edge = (k, x, z) => k === 'belfry' ? belfryEdge(x, z) : roofEdge(k, x, z);
  const at = k => k === 'belfry' ? TOWER_SHELL.frame : HOUSES[k];
  const a0 = edge(i, at(j).x, at(j).z), b0 = edge(j, at(i).x, at(i).z);
  const a = edge(i, b0.x, b0.z), b = edge(j, a.x, a.z);
  const len = Math.hypot(b.x - a.x, b.z - a.z);
  if (len < .3) return null;
  return { plank: [i, j], hl: len / 2 + .35, hw: width / 2, pose: { x: (a.x + b.x) / 2, z: (a.z + b.z) / 2, y: (a.y + b.y) / 2, yaw: Math.atan2(b.z - a.z, b.x - a.x), pitch: Math.atan2(b.y - a.y, len), roll: 0 } };
}
export const PLANK_BOARDS = PLANKS.map(plankBoard).filter(Boolean);

/** Board ids of the Hearth: 1500 and up (its things are 1000 and up). */
export const BOARDS = [...SHELLS.flatMap(s => s.boards), ...TOWER_SHELL.boards, ...PLANK_BOARDS].map((b, i) => ({ id: 1500 + i, fixed: true, ...b, prev: b.pose }));

/** Where the camp fire's light reaches on the square, by the count of fires (0: cold). The hunt's circle is apart. */
export const FIRE_LIGHT = [0, 6, 9, 12, 15];
export { FIRE_PLACE };

/** The lectern with the Book of Falls, in the book house; the window lamp of the lamp house (a blow of fire lights it). */
const bookHouse = HOUSES[DOORS.find(d => d.name === 'book').house], lampHouse = HOUSES[DOORS.find(d => d.name === 'lamp').house];
export const LECTERN = { ...out(bookHouse, 1.4, -1), y: GROUND + bookHouse.plinth, r: 1.6 };
export const LAMP = { ...out(lampHouse, 1.7, lampHouse.d / 2 + .25), y: GROUND + lampHouse.plinth + 1.7 };

/** The Hearth's two chests (chest-gifts): each opens to one who stands by it on its own floor. */
export const CHESTS = [
  { name: 'belfry', x: TOWER.x, z: TOWER.z, y: GROUND + BELFRY, room: { x: TOWER.x, z: TOWER.z, r: TOWER.half + .2 } },
  { name: 'garden', ...out(GARDEN, -1.2, 1.2), y: GROUND, room: { x: GARDEN.x, z: GARDEN.z, r: 3 } }
];
