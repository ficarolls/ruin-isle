// The giants' feet as drawn stand on the rules' circle (the driver: the rules' wall stays round, the picture yields, only
// pressed in, never pushed out): after pressFoot no vertex of a trunk mesh stands further out than it did, and its
// outermost line between .45 and 2.2 m is at most .1 m beyond the wall (trunkWall), at a giant of r 2.6.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { pressFoot } from '../src/view/stages/isle/forest/land.js';
import { TRUNK_BODY, trunkRadius } from '../src/levels/isle/forest/land.js';

const file = readFileSync(new URL('../public/forest.glb', import.meta.url)), size = file.readUInt32LE(12);
const gltf = JSON.parse(file.toString('utf8', 20, 20 + size)), bin = 20 + size + 8;
function read(index) {
  const a = gltf.accessors[index], view = gltf.bufferViews[a.bufferView], at = bin + (view.byteOffset ?? 0) + (a.byteOffset ?? 0);
  const per = { SCALAR: 1, VEC3: 3 }[a.type], bytes = { 5123: 2, 5125: 4, 5126: 4 }[a.componentType], stride = view.byteStride ?? per * bytes, out = [];
  for (let i = 0; i < a.count; i++) for (let k = 0; k < per; k++) {
    const o = at + i * stride + k * bytes;
    out.push({ 5123: () => file.readUInt16LE(o), 5125: () => file.readUInt32LE(o), 5126: () => file.readFloatLE(o) }[a.componentType]());
  }
  return out;
}
function geometry(name) {
  const prim = gltf.meshes.find(m => m.name === name).primitives[0], g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(read(prim.attributes.POSITION), 3));
  g.setIndex(read(prim.indices));
  return g;
}

const R = 2.6, WALL = trunkRadius(TRUNK_BODY / 1.15);
for (const name of ['Trunk0', 'Trunk1', 'Trunk2', 'TrunkMid', 'TrunkLite']) {
  test(`${name}: its foot is only pressed in, to the rules' wall`, () => {
    const before = geometry(name).attributes.position, p = pressFoot(geometry(name)).attributes.position;
    let out = 0, worst = 0;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i), r = Math.hypot(x, z);
      if (r > Math.hypot(before.getX(i), before.getZ(i)) + 1e-5) out++;
      if (y >= .3 + .45 && y <= .3 + 2.2) worst = Math.max(worst, (r - WALL) * R);
    }
    assert.equal(out, 0, `${name}: ${out} vertices moved outward`);
    // vertices at one place (split by the file at seams) stay at one place: else the bark tears open
    const at = new Map();
    let torn = 0;
    for (let i = 0; i < p.count; i++) {
      const k = `${Math.round(before.getX(i) * 1e4)},${Math.round(before.getY(i) * 1e4)},${Math.round(before.getZ(i) * 1e4)}`, now = [p.getX(i), p.getY(i), p.getZ(i)];
      const was = at.get(k);
      if (!was) at.set(k, now); else if (Math.hypot(was[0] - now[0], was[1] - now[1], was[2] - now[2]) > 1e-4) torn++;
    }
    assert.equal(torn, 0, `${name}: ${torn} seam vertices pressed apart`);
    assert.ok(worst <= .1, `${name}'s outermost line stands ${worst.toFixed(2)} m beyond the wall`);
  });
}

// The outline isle-forest turns the giants by (tools/forest-giants.mjs reads tools/forest-feet.json): it is the press's
// own, read along the faces, so it lies on the wall too and is written again whenever the press changes.
test('tools/forest-feet.json is the press as it is now, and no face of a pressed foot stands out of the wall', async () => {
  const saved = JSON.parse(readFileSync(new URL('../tools/forest-feet.json', import.meta.url), 'utf8'));
  const { feetOutline } = await import('../tools/forest-feet.mjs'), fresh = feetOutline();
  assert.deepEqual(fresh.meshes, saved.meshes, 'tools/forest-feet.json is stale: run node tools/forest-feet.mjs');
  for (const [name, radii] of Object.entries(saved.meshes)) assert.ok(Math.max(...radii) <= WALL + .035, `${name}'s drawn outline reaches ${Math.max(...radii).toFixed(3)} r, the wall is ${WALL.toFixed(3)}`);
});
