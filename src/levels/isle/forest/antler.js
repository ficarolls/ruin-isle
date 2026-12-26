// Old Antler, the forest's guardian (world.md "Старый Рог", isle-forest plan section 5), on the engine of
// src/guardian.js. His back is a board (src/board.js): a glade with four torches at its corners and the forest's fire
// bowl in its middle, the hero's ground for the first part of the fight. Where his board and reach are comes from his
// motion (antlerPath.js, made by isle-cast-2 from his model): the picture plays the same clips, and never decides a rule.
//   1 he walks round his glade with the hero on his back; three thorn roots on it burn with any open flame;
//   2 he throws the hero off: hooves, antlers, a charge, roots out of the ground; a fire under him makes him panic;
//   3 he catches fire himself and runs round the glade; trees fall where he runs; after each lap he stands tired.
// He never dies: at zero he wakes, kneels, shakes the ash off, knows the hero and lies down in his bed again.
import { sample, CLIPS, PLACES } from './antlerPath.js';
import { BED, FLOOR, GLADE } from './land.js';
import { moveBoard } from '../../../board.js';

/** All his wind-ups times this: the one number to tune him by (as the Watcher's WIND). */
export const WIND = 1.25;
const at = n => Math.round(n * WIND);

/** His walk round the glade in the first part, his run in the third: radius, speed (m/s). */
export const ROUND = { r: 18, walk: 1.6, run: 21, ring: [18, 22], laps: 2 };
/** Where he sleeps: head to the western sea (cast yaw pi), his root on his bed's floor, his board level with the glade. */
const SLEEP_YAW = Math.PI;
const BOARD_X = CLIPS.Sleep.board[0][0];
export const SLEEP_ROOT = { x: (BED.x0 + BED.x1) / 2 - BOARD_X * Math.cos(SLEEP_YAW), y: BED.floor, z: (BED.z0 + BED.z1) / 2, yaw: SLEEP_YAW };
export const BOARD_ID = 'antler';

// ---------------------------------------------------------------- his frame and the world's

/** A point of his own frame (x ahead, y up, z right) relative to a root `{ x, y, z, yaw }` (cast yaw: + to his left). */
export function fromRoot(root, v) {
  const c = Math.cos(root.yaw), s = Math.sin(root.yaw);
  return { x: root.x + v[0] * c + v[2] * s, y: root.y + v[1], z: root.z - v[0] * s + v[2] * c };
}
/** Ahead of a root on x/z. */
export const aheadOf = root => ({ fx: Math.cos(root.yaw), fz: -Math.sin(root.yaw) });
/** His cast yaw for a way on x/z. */
export const yawOf = (fx, fz) => Math.atan2(-fz, fx);

/** The board's pose in the world (src/board.js frame: yaw toward its ahead, roll raising its right) at a sample. */
export function boardPose(root, s) {
  const b = s.board, p = fromRoot(root, b), yaw = root.yaw + b[3];
  return { x: p.x, y: p.y, z: p.z, yaw: -yaw, pitch: b[4], roll: -b[5] };
}

/** A board-frame point (u ahead, n up, w right) of a sample, in the world. */
export const onBoard = (root, s, v) => fromRoot(root, placeIn(s.board, v));
/** A head-frame point of a sample, in the world. */
export const onHead = (root, s, v) => fromRoot(root, placeIn(s.head, v));
function placeIn(p, v) {
  const [x, y, z, yaw, pitch, roll] = p;
  const cr = Math.cos(roll), sr = Math.sin(roll), cp = Math.cos(pitch), sp = Math.sin(pitch), cy = Math.cos(yaw), sy = Math.sin(yaw);
  const y1 = v[1] * cr - v[2] * sr, z1 = v[1] * sr + v[2] * cr;
  const x2 = v[0] * cp - y1 * sp, y2 = v[0] * sp + y1 * cp;
  return [x + x2 * cy + z1 * sy, y + y2, z - x2 * sy + z1 * cy];
}

// ---------------------------------------------------------------- what he does now: clip, root, board

/** His notes in the forest's story: the clip he plays since when, his root, the root where the clip began. */
export const newAntler = () => ({ clip: 'Sleep', since: 0, root: { ...SLEEP_ROOT }, base: { ...SLEEP_ROOT }, mode: 'sleep', turns: 0 });
export const newBoard = () => {
  const a = newAntler(), pose = boardPose(a.root, sample('Sleep', 0));
  return { id: BOARD_ID, hl: PLACES.board.half[0], hw: PLACES.board.half[1], corner: PLACES.board.corner ?? BED.corner, pose, prev: { ...pose }, fixed: false };
};

/** Starts clip `name` now, from where the root stands. A clip already playing goes on unless `again`. */
export function play(a, name, tick, again = false) {
  if (a.clip === name && !again) return;
  Object.assign(a, { clip: name, since: tick, base: { ...a.root } });
}

/** Seconds into the current clip. */
export const clipTime = (a, tick) => (tick - a.since) / 60;
/** Whether the current clip has played to its end (a looped one never does). */
export const clipDone = (a, tick) => !CLIPS[a.clip].loop && clipTime(a, tick) >= CLIPS[a.clip].seconds;

/** The clip's own root move from its start (Wake climbs out of the bed, a turn turns him). */
function tracked(a, s) {
  const [dx, dy, dz, dyaw] = s.root, base = a.base, c = Math.cos(base.yaw), n = Math.sin(base.yaw);
  return { x: base.x + dx * c + dz * n, y: base.y + dy, z: base.z - dx * n + dz * c, yaw: base.yaw + dyaw };
}

/**
 * One tick of his body: the root follows the clip's own move (or `root` when the rules move him), the board its clip.
 * Returns the sample, with its world points.
 */
export function pose(a, board, tick, root = null) {
  const s = sample(a.clip, clipTime(a, tick));
  a.root = root ? { ...root } : tracked(a, s);
  moveBoard(board, boardPose(a.root, s));
  return s;
}

/** The world points the rules read from a sample: torches, roots, bowl, head, tips, beams (each blade's edge). */
export function points(a, s) {
  const on = v => fromRoot(a.root, v);
  const map = o => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, on(v)]));
  return {
    torches: map(s.torches), roots: map(s.roots), bowl: on(s.bowl), muzzle: on(s.muzzle), tips: map(s.tips),
    beams: { L: s.beams.L.map(on), R: s.beams.R.map(on) }
  };
}

// ---------------------------------------------------------------- the guardian

/** Four stations on his round, a quarter apart: where he waits for a hero who fell off. */
export const STATIONS = [45, 135, 225, 315].map(d => d * Math.PI / 180).map(angle => {
  const root = { x: GLADE.x + Math.cos(angle) * ROUND.r, z: GLADE.z + Math.sin(angle) * ROUND.r };
  // He walks round counter-clockwise (x/z): his way is the circle's tangent.
  const fx = -Math.sin(angle), fz = Math.cos(angle);
  // The mushroom under the rear of his board on his left: 5 m behind the board's middle, 3.2 m to its left.
  const yaw = yawOf(fx, fz), c = Math.cos(yaw), s = Math.sin(yaw), u = -6, w = -3.2;
  return { angle, root, mushroom: { x: root.x + u * c + w * s, z: root.z - u * s + w * c } };
});
/** The torch names in the order of the board's corners. */
export const TORCHES = ['FL', 'FR', 'HL', 'HR'];
export const ROOTS = ['front', 'middle', 'rear'];

const ring = r => ({ kind: 'circle', r });

/** Plain data for the engine; his place's own sense (`walk`, `drive`, `mark`, `immune`) is given by the script. */
export const ANTLER = {
  name: 'antler', hp: 1800, radius: 3.2, speed: 3, tall: 10.4, tire: 3, rest: 180, shift: 180, recover: 30,
  armor: .15, vulnerable: 1.35, leash: 26, shrug: 3, heavy: .1, stun: 150,
  parts: [
    { below: 1, moves: ['shiver', 'rake', 'buck', 'spores'] },
    { below: 2 / 3, moves: ['stomp', 'gore', 'sweep', 'charge', 'roots'], enter: 'throw' },
    { below: 1 / 3, moves: ['lap', 'trample', 'flare', 'gore'], enter: 'blaze' }
  ],
  moves: {
    // On his back (part 1): all violet; the hero jumps the shiver and the rake, steps away from the buck and the spores.
    shiver: { near: 0, far: 14, glint: 'violet', amount: 1, hits: [{ at: at(64), shape: { ...ring(9), low: true, on: 'board' } }] },
    rake: { near: 0, far: 14, glint: 'violet', amount: 1, hits: [{ at: at(70), shape: { kind: 'line', length: 6, width: 4.6, low: true, on: 'front' } }] },
    buck: { near: 0, far: 14, glint: 'violet', amount: 1, hits: [{ at: at(60), shape: { ...ring(5), on: 'rear' } }] },
    spores: { near: 0, far: 14, glint: 'violet', amount: 1, hits: [50, 64, 78].map(n => ({ at: at(n), shape: { ...ring(1.2), on: 'rider' } })) },
    // On the ground (parts 2 and 3).
    stomp: { near: 0, far: 6.5, glint: 'violet', amount: 1, open: 40, hits: [{ at: at(52), shape: { ...ring(3.4), ahead: 5 } }] },
    gore: { near: 0, far: 7, glint: 'white', open: 40, hits: [{ at: at(46), shape: { kind: 'sector', r: 7, arc: 90 } }] },
    sweep: { near: 0, far: 9, glint: 'violet', amount: 1, hits: [{ at: at(44), shape: { kind: 'sector', r: 9, arc: 200, low: true } }] },
    charge: { near: 6, far: 20, glint: 'violet', amount: 1, open: 70, step: 14, hits: [{ at: at(72), shape: { kind: 'line', length: 18, width: 1.6 } }] },
    roots: { near: 0, far: 15, glint: 'violet', amount: 1, hits: [56, 70, 84].map(n => ({ at: at(n), shape: { ...ring(1.3), on: 'hero' } })) },
    // His burning run round the glade: contact where his body is at each moment (`mark` follows the path).
    lap: { near: 0, far: 60, glint: 'violet', amount: 1, open: 180, weight: 2,
      hits: Array.from({ length: 30 }, (_, i) => ({ at: at(60) + i * 12, shape: { ...ring(3.4), on: 'lap', lap: at(60) + i * 12 } })) },
    trample: { near: 0, far: 5, glint: 'violet', amount: 1, hits: [{ at: at(40), shape: { ...ring(3), ahead: 4 } }] },
    flare: { near: 0, far: 7, glint: 'violet', amount: 1, open: 60, hits: [{ at: at(60), shape: ring(7) }] }
  }
};

/** The clip that shows a move, a state. */
export const CLIP_OF = {
  shiver: 'Shiver', rake: 'Rake', buck: 'Buck', spores: 'Shiver', stomp: 'Stomp', gore: 'Sweep', sweep: 'Sweep',
  charge: 'ChargeWind', roots: 'Roots', lap: 'Run', trample: 'Stomp', flare: 'Burn'
};

export { FLOOR, GLADE };
