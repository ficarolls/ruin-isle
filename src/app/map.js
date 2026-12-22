// The map in the pause (task 3.2): Tavi's own map, drawn in as he goes. What he has seen is kept as cells of 16 m over
// the whole isle, one bit each; the drawing reads them (src/app/mapView.js). Marks of places (a tower, a bowl, a part's
// name) show once their cell was seen; a secret shows only once it is found, so the map never gives one away.

export const CELL = 16;
/** The isle reaches 400 m from its middle every way (the walk limit of the isle's ground). */
export const REACH = 400;
export const SIDE = Math.ceil(2 * REACH / CELL);
/** How far the hero sees for the map: the cells within this many metres of him are drawn in. */
export const SIGHT = 40;

const BYTES = Math.ceil(SIDE * SIDE / 8);
export const newMap = () => ({ cells: new Array(BYTES).fill(0) });

const index = (x, z) => {
  const i = Math.floor((x + REACH) / CELL), j = Math.floor((z + REACH) / CELL);
  return i < 0 || j < 0 || i >= SIDE || j >= SIDE ? -1 : j * SIDE + i;
};

export function seenAt(map, x, z) {
  const k = index(x, z);
  return k >= 0 && !!(map.cells[k >> 3] & 1 << (k & 7));
}

/** The hero stands at (x, z): every cell within sight is seen. Gives whether anything new was drawn. */
export function see(map, x, z, sight = SIGHT) {
  let fresh = false;
  for (let dz = -sight; dz <= sight; dz += CELL / 2) {
    for (let dx = -sight; dx <= sight; dx += CELL / 2) {
      if (dx * dx + dz * dz > sight * sight) continue;
      const k = index(x + dx, z + dz);
      if (k < 0 || map.cells[k >> 3] & 1 << (k & 7)) continue;
      map.cells[k >> 3] |= 1 << (k & 7);
      fresh = true;
    }
  }
  return fresh;
}

/** The share of the isle's cells seen, 0..1. */
export function seenShare(map) {
  let n = 0;
  for (const byte of map.cells) for (let b = byte; b; b &= b - 1) n++;
  return n / (SIDE * SIDE);
}

/**
 * The marks to draw: those whose place was seen; a secret only when found (`found(mark)`), whatever was seen.
 * A mark: `{ id, kind, x, z, name?, secret? }`.
 */
export function shownMarks(map, marks, found = () => false) {
  return marks.filter(mark => mark.secret ? found(mark) : seenAt(map, mark.x, mark.z));
}

/** What a save keeps: the bits as a base64 string. */
export function keepMap(map) {
  let text = '';
  for (const byte of map.cells) text += String.fromCharCode(byte);
  return { cells: btoa(text) };
}

/** A map read from a save, or null when it is not one (then only the map is lost). */
export function readMap(value) {
  if (!value || typeof value !== 'object' || typeof value.cells !== 'string') return null;
  let text;
  try { text = atob(value.cells); } catch { return null; }
  if (text.length !== BYTES) return null;
  return { cells: [...text].map(c => c.charCodeAt(0)) };
}
