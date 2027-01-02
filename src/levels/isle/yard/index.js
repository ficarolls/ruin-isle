// The yard as a part, and the lab's level made of it and the empty Hearth: a grey playground for the rules of standing,
// falling, flying, fighting and breaking, behind ?lab only. It keeps nothing. Its coordinates never change: tests,
// the trial guardian, the bench route `yard` and play.py stand on them.

import { makeIsle } from '../make.js';
import { CLIFF, CLOSED, EDGES, FIXED, SPOTS, TOWER, WARM, YARD, land as yardLand, moving, movingAt } from './land.js';
import { yard as toys } from './toys.js';

const inYard = (x, z) => x >= YARD.x0 && x <= YARD.x1 && z >= YARD.z0 && z <= YARD.z1;

export const yardPart = {
  name: 'yard',
  bounds: { x0: -Infinity, x1: Infinity, z0: -100, z1: Infinity },
  land: (x, z) => inYard(x, z) ? yardLand(x, z) : null,
  edges: EDGES, closed: [CLOSED],
  fixed: FIXED, moving, movingAt,
  warm: [WARM[0]],
  anchor: SPOTS.yard,
  // The lab may start on the tower's top, at its north rim: the flight to the Hearth starts there.
  from: { tower: { x: 0, z: TOWER.z - TOWER.half + .8, y: TOWER.top, fx: 0, fz: -1 } },
  toys
};

/** The yard's own empty Hearth: everything north of the open sea at z -100. */
export const yardHearth = {
  name: 'hearth',
  bounds: { x0: -Infinity, x1: Infinity, z0: -Infinity, z1: -100 },
  land: (x, z) => inYard(x, z) ? null : yardLand(x, z),
  warm: [WARM[1]], anchor: SPOTS.hearth
};

export const yard = makeIsle({
  name: 'yard', parts: [yardPart, yardHearth], first: 'yard', lab: true,
  // Nothing of the yard is saved: it is a playground behind ?lab.
  extra: { cliff: CLIFF, yard: YARD }
});
