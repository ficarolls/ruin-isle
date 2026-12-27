// Writes src/levels/isle/forest/giants.js: the forest's giants and root walls as land.js places them (placeGiants,
// placeRoots). Run after any change to the rooms, the ways or the land the placing reads; npm test fails until then.
import { writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

export async function reckon() {
  const land = await import('../src/levels/isle/forest/land.js');
  const giants = land.placeGiants();
  return { giants, roots: land.placeRoots(giants) };
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const baked = await reckon();
  writeFileSync(new URL('../src/levels/isle/forest/giants.js', import.meta.url),
    `// Written by tools/forest-giants.mjs from land.js placeGiants and placeRoots; do not edit by hand.\nexport const BAKED = ${JSON.stringify(baked)};\n`);
  console.log(`giants ${baked.giants.length}, root walls ${baked.roots.walls.length}, arches ${baked.roots.arches.length}`);
}
