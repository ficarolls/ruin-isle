// The forest's eye grid as the game lays it, for node tests: the Elder (his foot flattened as drawn) and every giant's
// pressed trunk, read from public/forest.glb and placed as the picture places them (giantLook). Without it the eye in
// node walks a wood with no bark (the driver, 27 Dec: the four cases were green while the live eye stood in his head).
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { makeEyeGrid } from '../src/view/eyegrid.js';
import { elderFoot, pressFoot, setEyeGrid } from '../src/view/stages/isle/forest/land.js';
import { BOUNDS, ELDER, FLOOR, GIANTS, giantLook, land } from '../src/levels/isle/forest/land.js';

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
export function meshGeometry(name) {
  const prim = gltf.meshes.find(m => m.name === name).primitives[0], g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(read(prim.attributes.POSITION), 3));
  g.setIndex(read(prim.indices));
  return g;
}
const m4 = (x, y, z, sx, sy, sz, yaw = 0) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw), new THREE.Vector3(sx, sy, sz));

let laid = null;
/** Lays the wood's eye grid once (the Elder and the giants), as the game does when the wood is built. */
export function layForestGrid() {
  if (laid) return laid;
  const grid = makeEyeGrid({ x0: BOUNDS.x0, x1: BOUNDS.x1, y0: 0, y1: 84, z0: BOUNDS.z0, z1: -158 }, .5);
  const elder = elderFoot(meshGeometry('Elder')).applyMatrix4(m4(ELDER.x, (land(ELDER.x + ELDER.r + 2, ELDER.z) ?? FLOOR) - .3, ELDER.z, ELDER.r, 1, ELDER.r));
  grid.add(new THREE.Mesh(elder));
  const trunk = pressFoot(meshGeometry('Trunk0'));
  for (const [x, z, r] of GIANTS) {
    const look = giantLook(x, z);
    grid.add(new THREE.Mesh(trunk.clone().applyMatrix4(m4(x, (land(x, z) ?? FLOOR) - .3, z, r, look.tall, r, look.yaw))));
  }
  setEyeGrid(grid);
  return (laid = grid);
}
