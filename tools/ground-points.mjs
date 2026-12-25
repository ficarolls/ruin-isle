// The places of the isle meadow the rules let one walk and a player is led over: the court, the breach, the ledge to
// the rock, and the meadow's trodden way (trail). One line of JSON: [[x, z, y], ...] with the rules' floor. check.py
// `ground` asks the picture for its drawn surface under each (__lab.surfaces).
import { createRun } from '../src/sim.js';
import { floor } from '../src/levels/ground.js';
import { BREACH, LEDGE, EDGES, trail } from '../src/levels/isle/meadow/land.js';
import { COURT } from '../src/levels/isle/meadow/old.js';

const run = createRun({ level: 'isle', seed: 7 });
Object.assign(run.gates, { front: 'open', court: 'open', far: 'open', breach: 'open', heap: 'open' });
const blocked = (x, z, y) => EDGES.some(c => !(c.gate && run.gates[c.gate] === 'open') && y + 1 > c.low && y + .5 < c.high &&
  (c.box ? Math.abs(x - c.x) < c.hx + .2 && Math.abs(z - c.z) < c.hz + .2 : Math.hypot(x - c.x, z - c.z) < c.r + .2));
const out = new Map();
const add = (x, z) => {
  // A floor of the court's and the meadow's height (not a wall's top), not inside a solid.
  const f = floor(run, x, z, 4.2);
  if (f && !blocked(x, z, f.y)) out.set(`${x.toFixed(2)},${z.toFixed(2)}`, [+x.toFixed(2), +z.toFixed(2), +f.y.toFixed(3)]);
};
for (let x = -COURT.r; x <= COURT.r; x += 1) for (let z = COURT.z - COURT.r; z <= COURT.z + COURT.r; z += 1) if (Math.hypot(x - COURT.x, z - COURT.z) < COURT.r - .8) add(x, z);
for (let x = BREACH.x0 - .2; x <= BREACH.x1; x += .5) for (let z = BREACH.z0 + .2; z <= BREACH.z1 - .2; z += .5) add(x, z);
for (let x = LEDGE.x0 + .2; x <= LEDGE.x1; x += .5) for (let z = LEDGE.z0 + .2; z <= LEDGE.z1 - .2; z += .5) add(x, z);
for (let x = -40; x <= 40; x += 1) for (let z = -60; z <= 90; z += 1) if (trail(x, z) < .3) add(x, z);
console.log(JSON.stringify([...out.values()]));
