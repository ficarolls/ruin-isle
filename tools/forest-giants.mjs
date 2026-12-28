// Writes src/levels/isle/forest/giants.js: the forest's giants and root walls as land.js places them (placeGiants,
// placeRoots), and the turn of each giant whose pressed foot stands by walked ground (turnGiants). Since 28 Dec the
// written list is the truth (the driver): rooms, looks and pictures were won on it, so this is run for new trees only,
// and what is written is not replaced wholesale; npm test holds what each written giant must keep.
import { readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const BODY = .35;        // his radius: a gap between roots wider than his body, facing ground he walks, is a fault
const TURNS = 24;        // the turns tried, a full round

/**
 * The driver's cure for the gaps between a pressed foot's roots (the wall is round, the turn is only the picture): for
 * each giant drawn with a pressed mesh, the turn of TURNS (its present one first) under which no gap a body fits into
 * faces walked ground; the fewest such degrees if none is clean. Returns { "x,z": yaw } for the giants it turned.
 */
export async function turnGiants(giants) {
  await import('../src/sim.js');                     // (the view's modules after the rules', as the game loads them)
  const view = await import('../src/view/stages/isle/forest/land.js');
  const rules = await import('../src/levels/isle/forest/land.js');
  const { outside } = await import('../src/levels/isle/forest/rooms.js');
  const feet = JSON.parse(readFileSync(new URL('./forest-feet.json', import.meta.url), 'utf8')).meshes;
  const trunks = rules.EDGES.filter(e => e.name === 'trunk');
  const looks = {}, report = [];
  giants.forEach(([x, z, r], i) => {
    const meshes = [view.giantMeshOf(i), view.giantMeshOf(i, true)].filter(Boolean);
    if (!meshes.length) return;
    const wall = rules.trunkWall(r), present = rules.giantLookOf(x, z, null).yaw;
    // Where he walks round it: the ring just outside its wall, in a room or a way, not in another trunk.
    const walked = deg => {
      const a = deg * Math.PI / 180, px = x + Math.cos(a) * (wall + .5), pz = z + Math.sin(a) * (wall + .5);
      return outside(px, pz) <= 0 && rules.land(px, pz) !== null && !trunks.some(t => (t.x !== x || t.z !== z) && Math.hypot(px - t.x, pz - t.z) < t.r + BODY);
    };
    const faces = Array.from({ length: 360 }, (_, deg) => walked(deg));
    if (!faces.some(Boolean)) return;
    // The drawn radius at world angle deg under a turn: a mesh angle a lands at a - yaw (isle-wood's m4).
    const drawn = (mesh, yaw, deg) => {
      const o = feet[mesh], at = (((deg + yaw * 180 / Math.PI) % 360) + 360) % 360 / 5, k = Math.floor(at) % 72, f = at - Math.floor(at);
      return (o[k] * (1 - f) + o[(k + 1) % 72] * f) * r;
    };
    // A gap: over the arc his body spans at the wall, the drawing stands back far enough for him to stand there.
    const span = Math.ceil(BODY / wall * 180 / Math.PI);
    const bad = yaw => {
      let n = 0;
      for (let deg = 0; deg < 360; deg++) {
        if (!faces[deg]) continue;
        for (const mesh of meshes) {
          let most = 0;
          for (let d = -span; d <= span; d++) most = Math.max(most, drawn(mesh, yaw, deg + d));
          if (most <= wall + .2 - 2 * BODY) { n++; break; }
        }
      }
      return n;
    };
    const tries = [present, ...Array.from({ length: TURNS }, (_, k) => k / TURNS * 2 * Math.PI)];
    let best = tries[0], worst = bad(best), score = worst;
    for (const yaw of tries.slice(1)) { const n = bad(yaw); if (n < score) { score = n; best = yaw; } }
    if (best !== present) looks[`${x},${z}`] = +best.toFixed(4);
    report.push({ i, mesh: meshes.join('/'), was: worst, now: score });
  });
  return { looks, report };
}

export async function reckon() {
  const land = await import('../src/levels/isle/forest/land.js');
  const giants = land.placeGiants();
  const { looks } = await turnGiants(giants);
  return { giants, roots: land.placeRoots(giants), looks };
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const baked = await reckon();
  writeFileSync(new URL('../src/levels/isle/forest/giants.js', import.meta.url),
    `// Written by tools/forest-giants.mjs from land.js placeGiants and placeRoots and its turnGiants; do not edit by hand.\nexport const BAKED = ${JSON.stringify(baked)};\n`);
  const { report } = await turnGiants(baked.giants);
  console.log(`giants ${baked.giants.length}, root walls ${baked.roots.walls.length}, arches ${baked.roots.arches.length}, turned ${Object.keys(baked.looks).length}`);
  for (const r of report) console.log(`  giant ${r.i} (${r.mesh}): degrees of gap facing walked ground ${r.was} -> ${r.now}`);
}
