// The forest's land builds in node as in the game (a load error in the view shows only in the browser otherwise: on
// 27 Dec a crown merge of mismatched colours and a name read before it was set broke two pushed heads).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import '../src/sim.js';
import { toon } from '../src/view/light.js';
import { buildLand } from '../src/view/stages/isle/forest/land.js';

test('the forest land builds whole, inside and from outside', async () => {
  const keep = THREE.TextureLoader.prototype.loadAsync;
  THREE.TextureLoader.prototype.loadAsync = async () => new THREE.Texture();
  try {
    const buf = readFileSync(new URL('../public/forest.glb', import.meta.url));
    const gltf = await new Promise((ok, no) => new GLTFLoader().parse(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength), '', ok, no));
    const began = process.cpuUsage(), group = new THREE.Group(), land = await buildLand(group, toon, { forest: gltf }, false), spent = process.cpuUsage(began), took = (spent.user + spent.system) / 1000;
    // (its time on this computer, told; a phone takes several times as long, so it must stay small; the processor's own
    //  time, not the wall's: npm test runs files side by side, and other lanes' runs share the computer)
    console.log(`forest land built in ${Math.round(took)} ms of processor time`);
    assert.ok(took < 6000, `the forest land took ${Math.round(took)} ms to build`);
    group.traverse(o => { if (o.isMesh) assert.ok(o.geometry?.attributes?.position?.count > 0, `${o.name} has no geometry`); });
    land.update({ hero: { x: -110, y: 14, z: -219 }, part: 'forest', lit: [], tick: 1 });
    land.update({ hero: { x: 0, y: 14, z: 40 }, part: 'meadow', lit: [], tick: 2 });
  } finally { THREE.TextureLoader.prototype.loadAsync = keep; }
});
