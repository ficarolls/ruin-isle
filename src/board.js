// A board: a moving support that turns and tilts, as the back of a beast or the deck of a thing afloat. A part gives
// its boards to make.js (`boards(run)`); each is plain data the part keeps in the run, so a run copied through JSON
// plays on the same:
//   { id, hl, hw, pose, prev, fixed }
//   pose, prev = { x, y, z, yaw, pitch, roll }   its middle and turn this tick and the tick before
//   hl, hw                                        half its length (along yaw) and half its width
//   corner                                        the radius its corners are rounded by (0: square)
//   fixed                                         true once it moves no more: a safe place may stand on it
// Its top is a plane through its middle: `pitch` raises its front, `roll` its right side (both radians, small).
// Ahead is (cos yaw, sin yaw) on x/z, right is (-sin yaw, cos yaw). A rider is carried rigidly: where he stood on the
// board the tick before, there he stands on it now, turned by its turn.

/** (x, z) in the frame of a pose: `a` metres ahead of its middle, `s` to its right. */
export function local(pose, x, z) {
  const c = Math.cos(pose.yaw), n = Math.sin(pose.yaw), dx = x - pose.x, dz = z - pose.z;
  return { a: dx * c + dz * n, s: -dx * n + dz * c };
}

/** The point `a` ahead and `s` right of a pose's middle, on x/z. */
export function world(pose, a, s) {
  const c = Math.cos(pose.yaw), n = Math.sin(pose.yaw);
  return { x: pose.x + a * c - s * n, z: pose.z + a * n + s * c };
}

/** The height of a pose's plane at a point of its frame. */
export const heightAt = (pose, a, s) => pose.y + a * Math.tan(pose.pitch ?? 0) + s * Math.tan(pose.roll ?? 0);

/** Whether a point of a board's frame lies on it: its rectangle, the corners rounded by `corner`. */
export function within(board, { a, s }) {
  const x = Math.abs(a), z = Math.abs(s);
  if (x > board.hl + 1e-9 || z > board.hw + 1e-9) return false;
  const r = board.corner ?? 0, cx = board.hl - r, cz = board.hw - r;
  return x <= cx || z <= cz || Math.hypot(x - cx, z - cz) <= r + 1e-9;
}

/** Cache the plane and its enclosing rectangle for a board whose pose is fixed. */
export function prepareBoard(board) {
  const { x, z, yaw, pitch, roll } = board.pose;
  const c = Math.cos(yaw), s = Math.sin(yaw);
  const hx = Math.abs(c) * board.hl + Math.abs(s) * board.hw + 1e-9;
  const hz = Math.abs(s) * board.hl + Math.abs(c) * board.hw + 1e-9;
  return { ...board, plane: { c, s, rise: Math.tan(pitch ?? 0), tilt: Math.tan(roll ?? 0) },
    bounds: { x0: x - hx, x1: x + hx, z0: z - hz, z1: z + hz } };
}

/** The board's top at (x, z) now, or null off it. */
export function topOf(board, x, z) {
  const { pose, plane } = board, dx = x - pose.x, dz = z - pose.z;
  const c = plane?.c ?? Math.cos(pose.yaw), s = plane?.s ?? Math.sin(pose.yaw);
  const a = dx * c + dz * s, side = dz * c - dx * s;
  // (through `within`, so a board's own shape rules, such as isle-forest's rounded corners, still apply)
  if (!within(board, { a, s: side })) return null;
  return plane ? pose.y + a * plane.rise + side * plane.tilt : heightAt(pose, a, side);
}

/** The shortest turn from angle `from` to angle `to`. */
export const turnOf = (from, to) => Math.atan2(Math.sin(to - from), Math.cos(to - from));

/**
 * Where a rider at (x, z) the tick before is now: `{ x, z, y, move: { x, y, z }, turn }`, or null if he was not over it
 * then (or it did not move). His place on the board is kept; his height is its plane there now.
 */
export function carry(board, x, z) {
  const prev = board.prev ?? board.pose, now = board.pose;
  const p = local(prev, x, z);
  if (!within(board, p)) return null;
  const at = world(now, p.a, p.s), y = heightAt(now, p.a, p.s);
  const before = heightAt(prev, p.a, p.s), turn = turnOf(prev.yaw, now.yaw);
  const move = { x: at.x - x, y: y - before, z: at.z - z };
  if (!move.x && !move.y && !move.z && !turn) return null;
  return { x: at.x, z: at.z, y, move, turn };
}

/** Moves a board on: its pose becomes `prev`, the new pose its `pose`. Returns the board. */
export function moveBoard(board, pose) {
  board.prev = { ...board.pose };
  board.pose = { ...board.pose, ...pose };
  return board;
}

/** A board that stands still from now: no carry, and a safe place may stand on it. */
export function settleBoard(board) {
  board.prev = { ...board.pose };
  board.fixed = true;
  return board;
}
