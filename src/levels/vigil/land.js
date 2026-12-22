import { box, circle, makeGround } from '../../geometry.js';

// The vigil: a long bridge from the south, a round square over the clouds, the old temple beyond it to the north.
// Plane x/z, y up, 1 unit is about 1 m; north is -z. The picture and the camera take their sizes from here.
export const SQUARE = { x: 0, z: 0, r: 15 };
// The bridge's box reaches the square's middle, so no corner of it stands loose inside the square.
export const BRIDGE = { half: 4, south: 74, north: SQUARE.z };
// Where the bridge leaves the square's edge: its walls and deck start here.
BRIDGE.foot = SQUARE.z + Math.sqrt(SQUARE.r ** 2 - BRIDGE.half ** 2);
export const SPOTS = {
  bridge: { x: 0, z: 66 },
  door: { x: 0, z: SQUARE.z - SQUARE.r }
};

const height = () => 0;

// The square's balustrade and the bridge's walls hold the hero in: an edge here is a wall, not a drop.
function walk(x, z) {
  return Math.min(circle(x, z, SQUARE.x, SQUARE.z, SQUARE.r), box(x, z, -BRIDGE.half, BRIDGE.half, BRIDGE.north, BRIDGE.south));
}

const hole = () => false;
const colliders = [];

export const ground = { height, walk, hole, colliders, ...makeGround({ walk, colliders }) };

const starts = {
  bridge: { ...SPOTS.bridge, fx: 0, fz: -1 },
  horde: { x: 0, z: 8, fx: 0, fz: -1 },
  colossus: { x: 0, z: 4, fx: 0, fz: -1 },
  king: { x: 0, z: -4, fx: 0, fz: -1 },
  fall: { x: 0, z: -6, fx: 0, fz: -1 }
};

export const start = step => starts[step];
