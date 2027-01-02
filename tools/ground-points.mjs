// The places the rules let one walk and a player is led over. `meadow` (the default): the court, the breach, the ledge
// to the rock, the meadow's trodden way (trail). `hearth`: the square round the fire, the ways between the houses, the
// glide's landing and the edge to the sea. `forest`: its rooms and ways; `forest-blocked`: where the rules close them.
// `cave`: the floors of its rooms. One line of JSON: [[x, z, y], ...] with the rules' floor. check.py `ground` asks the
// picture for its drawn surface under each, and for stone at body height (__lab.surfaces).
import { pathToFileURL } from 'node:url';
import { createRun } from '../src/sim.js';
import { floor } from '../src/levels/ground.js';
import { BREACH, LEDGE, EDGES, trail } from '../src/levels/isle/meadow/land.js';
import { COURT } from '../src/levels/isle/meadow/old.js';
import { LEVELS } from '../src/levels/index.js';
import { HEARTH } from '../src/levels/isle/hearth/land.js';
import { boxGapOf } from '../src/geometry.js';
import { roomFloor } from '../src/levels/isle/cave/land.js';
import { BOUNDS, RIM_WALLS, elderRise, land as forestLand } from '../src/levels/isle/forest/land.js';
import { outside } from '../src/levels/isle/forest/rooms.js';

export function groundPoints(part) {
  const run = createRun({ level: 'isle', seed: 7 });
  Object.assign(run.gates, { front: 'open', court: 'open', far: 'open', breach: 'open', heap: 'open' });
  // Every solid of the isle but the black walls of closed parts (which stand where nothing is walked).
  // GROUND_DROP=x,z (check.py ground's control): the trunk of the rules nearest that point left out, its drawing kept.
  const drop = process.env.GROUND_DROP?.split(',').map(Number);
  const gone = drop ? LEVELS.isle.colliders.filter(c => c.name === 'trunk').reduce((b, c) => !b || Math.hypot(c.x - drop[0], c.z - drop[1]) < Math.hypot(b.x - drop[0], b.z - drop[1]) ? c : b, null) : null;
  if (gone) process.stderr.write(`ground-points: trunk at ${gone.x.toFixed(1)}, ${gone.z.toFixed(1)} (r ${gone.r.toFixed(2)}) left out of the rules\n`);
  const SOLIDS = [...EDGES, ...LEVELS.isle.colliders.filter(c => c.name !== 'closed' && c !== gone)];
  // A solid without heights fills every height, as the rules take it (space.js span): a trunk has only its top.
  const blocked = (x, z, y) => SOLIDS.some(c => !(c.gate && run.gates[c.gate] === 'open') && y + 1 > (c.low ?? -Infinity) && y + .5 < (c.high ?? Infinity) &&
    // A box is turned (`turn`): its gap is taken in its own frame (as axis-aligned, the corners of the turned houses
    // were counted as walked places).
    (c.box ? boxGapOf(c, x, z) < .2 : Math.hypot(x - c.x, z - c.z) < c.r + .2));
  // The things that break stand on the ground as solids of their own (toys.js), drawn by the toys' picture: the top of
  // a barrel is no walked place of the land.
  const TOYS = new Set(Object.values(LEVELS.isle.toys).flatMap(t => t.things.map(thing => thing.id)));
  const out = new Map();
  const add = (x, z, at = 4.2) => {
    // A floor of the court's and the meadow's height (not a wall's top), not inside a solid.
    const f = floor(run, x, z, at);
    if (f && !TOYS.has(f.id) && !blocked(x, z, f.y)) out.set(`${x.toFixed(2)},${z.toFixed(2)}`, [+x.toFixed(2), +z.toFixed(2), +f.y.toFixed(3)]);
  };
  if (part === 'forest' || part === 'forest-blocked') {
    // The forest's rooms and ways (rooms.js), on a 1.5 m grid, at the floor of the land there (not the decks above).
    // `forest-blocked`: the places in them the rules close (a trunk, a root, a rim): the picture must draw something there.
    const blockedOut = new Map();
    for (let x = BOUNDS.x0; x <= BOUNDS.x1; x += 1.5) for (let z = BOUNDS.z0; z <= BOUNDS.z1; z += 1.5) {
      if (outside(x, z) > 0 || x > -140 && z > -158) continue;
      const g = forestLand(x, z);
      if (g === null) continue;
      const f = floor(run, x, z, g + .3);
      if (!f || TOYS.has(f.id)) continue;
      const shut = blocked(x, z, f.y) || RIM_WALLS.some(c => Math.hypot(x - c.x, z - c.z) < c.r + .2);
      const key = `${x.toFixed(2)},${z.toFixed(2)}`, at = [+x.toFixed(2), +z.toFixed(2), +f.y.toFixed(3)];
      // (A walked place is never on the Elder's roots, a slope one slides off; his trunk inside them stays closed.)
      if (shut) blockedOut.set(key, at); else if (elderRise(x, z) === null) out.set(key, at);
    }
    return part === 'forest' ? [...out.values()] : [...blockedOut.values()];
  }
  if (part === 'cave') {
    // The cave's rooms (isle-cave): every floor of them, a metre apart, from the trail to the Listener's hall, each
    // at its own height (rooms lie under the mountain's rock), the seal open.
    run.gates.seal = true;
    for (let x = 72; x <= 200; x += 1) for (let z = -330; z <= -196; z += 1) {
      const y = roomFloor(x, z);
      if (y !== null) add(x, z, y + .1);
    }
    return [...out.values()];
  }
  if (part === 'hearth') {
    // The square and the village round it to the houses' backs, and on to the sea's edge north of it.
    for (let x = HEARTH.x - 36; x <= HEARTH.x + 36; x += 1.5) for (let z = HEARTH.z - 40; z <= HEARTH.z + 24; z += 1.5) add(x, z);
  } else {
    for (let x = -COURT.r; x <= COURT.r; x += 1) for (let z = COURT.z - COURT.r; z <= COURT.z + COURT.r; z += 1) if (Math.hypot(x - COURT.x, z - COURT.z) < COURT.r - .8) add(x, z);
    for (let x = BREACH.x0 - .2; x <= BREACH.x1; x += .5) for (let z = BREACH.z0 + .2; z <= BREACH.z1 - .2; z += .5) add(x, z);
    for (let x = LEDGE.x0 + .2; x <= LEDGE.x1; x += .5) for (let z = LEDGE.z0 + .2; z <= LEDGE.z1 - .2; z += .5) add(x, z);
    for (let x = -40; x <= 40; x += 1) for (let z = -60; z <= 90; z += 1) if (trail(x, z) < .3) add(x, z);
  }
  return [...out.values()];
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  console.log(JSON.stringify(groundPoints(process.argv[2])));
}
