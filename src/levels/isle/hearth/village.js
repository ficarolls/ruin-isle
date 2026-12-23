// The Hearth asleep, as the first flight finds it (four-fires, the end of the meadow's release): a round square of
// old paving round a cold fire place, houses with shut shutters round it, a bell tower, five grey figures round the
// ashes and a bench by the fire to rest on. No talk, no quests: the Hearth's own lane wakes it. Plane x/z, y up.
import { GROUND, HEARTH } from './land.js';

const { x: X, z: Z } = HEARTH;
const rand = seed => () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296;

/** The square: paved to `r`, the fire place in the middle (`ring` its stone rim), the bench by it facing the fire. */
export const SQUARE = { x: X, z: Z, r: 13 };
export const FIRE_PLACE = { x: X, z: Z, r: 1.7, high: GROUND + .55 };
export const BENCH = { x: X + 3.6, z: Z + 2.4, w: 2.2, d: .6, yaw: Math.atan2(-3.6, -2.4) };
/** Five figures of grey ash round the fire, each turned to it. */
export const FIGURES = [0, 1, 2, 3, 4].map(i => {
  const a = -2.2 + i * 1.12 + (i % 2 ? .12 : -.08), d = 3.1 + (i % 3) * .35;
  return { x: X + Math.cos(a) * d, z: Z + Math.sin(a) * d, yaw: Math.atan2(-Math.cos(a), -Math.sin(a)), tall: 1.55 + (i % 3) * .12, r: .34 };
});

/**
 * The houses round the square, each turned to the fire: `{ x, z, yaw, w, d, h }` (w along its front). The south
 * side, where the flight comes in from the meadow, stays open: one lands on the square.
 */
export const HOUSES = (() => {
  const next = rand(29), out = [];
  for (let i = 0; i < 12; i++) {
    const a = -Math.PI / 2 + (i - 5.5) / 12 * Math.PI * 1.55 + (next() - .5) * .12;
    const w = 6 + next() * 2.5, d = 5 + next() * 1.8, h = 3.6 + next() * 1.6, dist = SQUARE.r + 2.4 + d / 2 + next() * 2.2;
    out.push({ x: X + Math.cos(a) * dist, z: Z + Math.sin(a) * dist, yaw: Math.atan2(-Math.cos(a), -Math.sin(a)), w, d, h });
  }
  return out;
})();
/** The bell tower, north-east behind the houses: a square shaft and its roof. */
export const TOWER = { x: X + 16, z: Z - 27, half: 2.4, h: 15 };
/** Where every road out of the Hearth ends: at the smoke of a place not yet woken. */
export const ROADS = [
  { to: 'forest', points: [[X - 12, Z - 4], [X - 40, Z - 14], [X - 68, Z - 26]] },
  { to: 'cave', points: [[X + 12, Z - 4], [X + 40, Z - 16], [X + 68, Z - 30]] },
  { to: 'shore', points: [[X - 4, Z - 13], [X - 8, Z - 70], [X - 4, Z - 150]] }
];

/** Solid things of the village for the rules: each house as two discs along its front, the tower, the figures, the fire's rim. */
export function villageColliders() {
  const out = [];
  for (const [i, h] of HOUSES.entries()) {
    const ax = Math.cos(h.yaw), az = -Math.sin(h.yaw), r = h.d / 2, off = Math.max(0, h.w / 2 - r);
    for (const s of [-1, 1]) out.push({ name: `house-${i}`, x: h.x + ax * off * s, z: h.z + az * off * s, r, low: GROUND - 2, high: GROUND + h.h + 1.4 });
  }
  out.push({ name: 'bell-tower', box: true, x: TOWER.x, z: TOWER.z, hx: TOWER.half, hz: TOWER.half, low: GROUND - 2, high: GROUND + TOWER.h + 4 });
  for (const [i, f] of FIGURES.entries()) out.push({ name: `figure-${i}`, x: f.x, z: f.z, r: f.r, low: GROUND - 1, high: GROUND + f.tall });
  out.push({ name: 'fire-place', x: FIRE_PLACE.x, z: FIRE_PLACE.z, r: FIRE_PLACE.r, low: GROUND - 1, high: FIRE_PLACE.high });
  return out;
}
