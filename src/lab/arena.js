// A grey test place of the isle's rules, for node tests and the fight harness until the isle's yard stands:
// a square of firm ground, a gap of 6 m to a ledge beyond it, a cliff to nothing on the other sides, and a bridge 4 m up.
// It is never in LEVELS for players: `install()` adds it where a test or the harness asks.
import { box, makeGround } from '../geometry.js';
import { grounds } from '../levels/ground.js';
import { LEVELS } from '../levels/index.js';

export const ARENA = { half: 15, gap: 6, ledge: [21, 30], bridge: { x0: -5, x1: 5, z0: 8, z1: 10, y: 4 } };
const { half, ledge, bridge } = ARENA;

const onSquare = (x, z) => Math.abs(x) <= half && Math.abs(z) <= half;
const onLedge = (x, z) => x >= ledge[0] && x <= ledge[1] && Math.abs(z) <= 5;
const onBridge = (x, z) => x >= bridge.x0 && x <= bridge.x1 && z >= bridge.z0 && z <= bridge.z1;

// The ground is wide and walkable everywhere: where there is no land, there is a hole, and bodies fall through it.
const walk = (x, z) => box(x, z, -half - 30, ledge[1] + 30, -half - 30, half + 30);
const hole = (x, z) => !onSquare(x, z) && !onLedge(x, z);
const height = () => 0;

/** The highest support under (x, z) not above y + .5: the bridge, the land, or nothing. */
function floor(x, z, y) {
  if (onBridge(x, z) && bridge.y <= y + .5) return { y: bridge.y, id: 9001, move: null };
  if (onSquare(x, z) || onLedge(x, z)) return 0 <= y + .5 ? { y: 0, id: 0, move: null } : null;
  return null;
}

const colliders = [];
export const ground = { height, walk, hole, floor, colliders, ...makeGround({ walk, colliders }) };

export const arena = {
  name: 'arena', steps: ['fight'], isle: true, unfinished: true,
  rules: { jump: true, hearts: true, fire: false, push: .45 }, ...ground,
  start: () => ({ x: 0, z: 0, fx: 0, fz: -1 }),
  setup() {},
  update() {},
  kept: () => ({})
};

/** Adds the arena to the places the rules know, once. */
export function install() {
  LEVELS.arena ??= arena;
  grounds.arena ??= ground;
  return arena;
}
