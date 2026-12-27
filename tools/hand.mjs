// Cuts the King's right forearm and hand out of public/shadow.glb into public/hand.glb, for the hunt's hand
// (src/view/stages/isle/hunt.js):  node tools/hand.mjs [--info]
// - Kept: every triangle whose three points the forearm, the hand and the fingers carry at least half of. Weights on
//   other bones (the upper arm at the elbow) go to the forearm.
// - Turned and scaled into the hand's own frame: the wrist at the origin, the fingers along +Z, the back of the hand
//   up (+Y, the palm faces down), the index finger toward +X; LENGTH m from the wrist to the middle finger's tip.
// - Its bones keep their names and their rest pose (the King's half-open hand); the view poses the fingers.
// - The King's painted skin (its JPEG) is copied byte for byte; the geometry is plain floats (a few hundred kB is not
//   worth a Meshopt pass for one file: see the size printed).
import fs from 'node:fs';
import * as THREE from 'three';
import { MeshoptDecoder } from 'meshoptimizer';

const LENGTH = 17;
const SOURCE = 'public/shadow.glb', OUT = 'public/hand.glb';
const KEEP = /^mixamorig:Right(ForeArm|Hand)/;
await MeshoptDecoder.ready;

const glb = fs.readFileSync(SOURCE);
const jsonLength = glb.readUInt32LE(12);
const gltf = JSON.parse(glb.subarray(20, 20 + jsonLength).toString());
const binAt = 20 + jsonLength, bin = glb.subarray(binAt + 8, binAt + 8 + glb.readUInt32LE(binAt));

// ---------------------------------------------------------------- reading (Meshopt and quantised accessors)
const SIZE = { 5120: 1, 5121: 1, 5122: 2, 5123: 2, 5125: 4, 5126: 4 }, WIDTH = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 };
const views = new Map();
function viewBytes(index) {
  if (views.has(index)) return views.get(index);
  const v = gltf.bufferViews[index], m = v.extensions?.EXT_meshopt_compression;
  let bytes;
  if (m) {
    bytes = new Uint8Array(m.count * m.byteStride);
    MeshoptDecoder.decodeGltfBuffer(bytes, m.count, m.byteStride, bin.subarray(m.byteOffset, m.byteOffset + m.byteLength), m.mode, m.filter ?? 'NONE');
  } else bytes = new Uint8Array(bin.buffer, bin.byteOffset + (v.byteOffset ?? 0), v.byteLength);
  views.set(index, { bytes, stride: m?.byteStride ?? v.byteStride });
  return views.get(index);
}
/** An accessor as an array of numbers per element, normalised integers made -1..1 or 0..1. */
function accessor(index) {
  const a = gltf.accessors[index], { bytes, stride } = viewBytes(a.bufferView), size = SIZE[a.componentType], width = WIDTH[a.type];
  const step = stride ?? size * width, dv = new DataView(bytes.buffer, bytes.byteOffset + (a.byteOffset ?? 0));
  const out = [];
  for (let i = 0; i < a.count; i++) {
    const e = [];
    for (let k = 0; k < width; k++) {
      const at = i * step + k * size;
      let x = { 5120: () => dv.getInt8(at), 5121: () => dv.getUint8(at), 5122: () => dv.getInt16(at, true), 5123: () => dv.getUint16(at, true),
        5125: () => dv.getUint32(at, true), 5126: () => dv.getFloat32(at, true) }[a.componentType]();
      if (a.normalized) x = { 5120: Math.max(x / 127, -1), 5121: x / 255, 5122: Math.max(x / 32767, -1), 5123: x / 65535 }[a.componentType];
      e.push(x);
    }
    out.push(e);
  }
  return out;
}

// ---------------------------------------------------------------- the rig at rest
const local = gltf.nodes.map(n => n.matrix ? new THREE.Matrix4().fromArray(n.matrix) : new THREE.Matrix4().compose(
  new THREE.Vector3(...(n.translation ?? [0, 0, 0])), new THREE.Quaternion(...(n.rotation ?? [0, 0, 0, 1])), new THREE.Vector3(...(n.scale ?? [1, 1, 1]))));
const parent = [];
gltf.nodes.forEach((n, i) => (n.children ?? []).forEach(c => { parent[c] = i; }));
const world = gltf.nodes.map((_, i) => {
  const m = new THREE.Matrix4();
  for (let j = i; j !== undefined; j = parent[j]) m.premultiply(local[j]);
  return m;
});
const skin = gltf.skins[0], prim = gltf.meshes[0].primitives[0];
const joints = skin.joints, ibm = accessor(skin.inverseBindMatrices).map(e => new THREE.Matrix4().fromArray(e));
const jointMatrix = joints.map((n, i) => world[n].clone().multiply(ibm[i]));
const nameOf = j => gltf.nodes[joints[j]].name;
const kept = joints.map((_, j) => j).filter(j => KEEP.test(nameOf(j)));
const keptIndex = new Map(kept.map((j, i) => [j, i]));
const forearm = kept.find(j => nameOf(j) === 'mixamorig:RightForeArm');

const pos = accessor(prim.attributes.POSITION), nrm = accessor(prim.attributes.NORMAL), uv = accessor(prim.attributes.TEXCOORD_0);
const jo = accessor(prim.attributes.JOINTS_0), we = accessor(prim.attributes.WEIGHTS_0), index = accessor(prim.indices).map(e => e[0]);
const share = pos.map((_, i) => jo[i].reduce((s, j, k) => s + (keptIndex.has(j) ? we[i][k] : 0), 0));

// The hand's frame from its bones at rest.
const at = name => new THREE.Vector3().setFromMatrixPosition(world[gltf.nodes.findIndex(n => n.name === `mixamorig:${name}`)]);
const wrist = at('RightHand');
const ahead = at('RightHandMiddle1').sub(wrist).normalize(), across = at('RightHandIndex1').sub(at('RightHandPinky1'));
const up = new THREE.Vector3().crossVectors(ahead, across).normalize(), side = new THREE.Vector3().crossVectors(up, ahead).normalize();
const turn = new THREE.Matrix4().makeBasis(side, up, ahead).transpose();          // model space to the hand's frame
const frame = turn.clone().multiply(new THREE.Matrix4().makeTranslation(-wrist.x, -wrist.y, -wrist.z));

// ---------------------------------------------------------------- the cut
const keep = [];
for (let t = 0; t < index.length; t += 3) if ([0, 1, 2].every(k => share[index[t + k]] >= .5)) keep.push(index[t], index[t + 1], index[t + 2]);
const used = [...new Set(keep)], newIndex = new Map(used.map((v, i) => [v, i]));
const P = [], N = [], UV = [], J = [], W = [];
const m = new THREE.Matrix4(), p = new THREE.Vector3(), n = new THREE.Vector3(), nm = new THREE.Matrix3();
for (const v of used) {
  // The skinned point at rest: the blend of its joints' matrices, then the hand's frame.
  m.set(0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0);
  for (let k = 0; k < 4; k++) if (we[v][k] > 0) { const e = jointMatrix[jo[v][k]].elements; for (let i = 0; i < 16; i++) m.elements[i] += e[i] * we[v][k]; }
  m.premultiply(frame);
  P.push(p.fromArray(pos[v]).applyMatrix4(m).clone());
  N.push(n.fromArray(nrm[v]).applyMatrix3(nm.getNormalMatrix(m)).normalize().clone());
  UV.push(uv[v]);
  // Joints outside the cut give their weight to the forearm.
  const w = new Map();
  for (let k = 0; k < 4; k++) if (we[v][k] > 0) { const j = keptIndex.has(jo[v][k]) ? jo[v][k] : forearm; w.set(j, (w.get(j) ?? 0) + we[v][k]); }
  const list = [...w].sort((a, b) => b[1] - a[1]).slice(0, 4), sum = list.reduce((s, e) => s + e[1], 0);
  J.push([0, 1, 2, 3].map(k => list[k] ? keptIndex.get(list[k][0]) : 0));
  W.push([0, 1, 2, 3].map(k => list[k] ? list[k][1] / sum : 0));
}
// The scale: LENGTH from the wrist to the furthest point ahead.
const tip = Math.max(...P.map(q => q.z)), scale = LENGTH / tip;
for (const q of P) q.multiplyScalar(scale);
const place = new THREE.Matrix4().makeScale(scale, scale, scale).multiply(frame);

// ---------------------------------------------------------------- writing
const chunks = [];
let length = 0;
function addView(array, target) {
  const bytes = Buffer.from(array.buffer, array.byteOffset, array.byteLength);
  const pad = (4 - length % 4) % 4;
  if (pad) { chunks.push(Buffer.alloc(pad)); length += pad; }
  chunks.push(bytes);
  out.bufferViews.push({ buffer: 0, byteOffset: length, byteLength: bytes.length, ...(target ? { target } : {}) });
  length += bytes.length;
  return out.bufferViews.length - 1;
}
function addAccessor(array, type, componentType, extra = {}) {
  out.accessors.push({ bufferView: addView(array, extra.target), componentType, count: array.length / WIDTH[type], type, ...extra, target: undefined });
  return out.accessors.length - 1;
}
const out = { asset: { version: '2.0', generator: 'ruin-isle tools/hand.mjs' }, accessors: [], bufferViews: [], buffers: [], nodes: [], meshes: [], skins: [], materials: [], textures: [], images: [], samplers: [], scenes: [], scene: 0 };
const box = P.reduce((b, q) => (b.min = b.min.map((x, k) => Math.min(x, q.getComponent(k))), b.max = b.max.map((x, k) => Math.max(x, q.getComponent(k))), b), { min: [1e9, 1e9, 1e9], max: [-1e9, -1e9, -1e9] });
const attributes = {
  POSITION: addAccessor(new Float32Array(P.flatMap(q => q.toArray())), 'VEC3', 5126, { target: 34962, ...box }),
  NORMAL: addAccessor(new Float32Array(N.flatMap(q => q.toArray())), 'VEC3', 5126, { target: 34962 }),
  TEXCOORD_0: addAccessor(new Float32Array(UV.flat()), 'VEC2', 5126, { target: 34962 }),
  JOINTS_0: addAccessor(new Uint8Array(J.flat()), 'VEC4', 5121, { target: 34962 }),
  WEIGHTS_0: addAccessor(new Float32Array(W.flat()), 'VEC4', 5126, { target: 34962 })
};
const indices = addAccessor(new Uint16Array(keep.map(v => newIndex.get(v))), 'SCALAR', 5123, { target: 34963 });
// The image, as it is.
const image = gltf.images[0], imageBytes = viewBytes(image.bufferView).bytes;
out.images.push({ name: 'shadow-king_basecolor', mimeType: image.mimeType, bufferView: addView(new Uint8Array(imageBytes)) });
out.samplers.push(gltf.samplers?.[0] ?? {});
out.textures.push({ source: 0, sampler: 0 });
out.materials.push({ name: 'king-hand', pbrMetallicRoughness: { roughnessFactor: .9, metallicFactor: 0, baseColorTexture: { index: 0 } } });
out.meshes.push({ name: 'KingHand', primitives: [{ attributes, indices, material: 0, mode: 4 }] });
// The bones: node 0 the mesh, then one node per kept joint, at rest in the hand's frame.
out.nodes.push({ name: 'KingHand', mesh: 0, skin: 0 });
const placed = kept.map(j => place.clone().multiply(world[joints[j]]));
kept.forEach((j, i) => {
  const parentJoint = kept.find(k => joints[k] === parent[joints[j]]);
  const rel = parentJoint === undefined ? placed[i] : placed[keptIndex.get(parentJoint)].clone().invert().multiply(placed[i]);
  const t = new THREE.Vector3(), q = new THREE.Quaternion(), s = new THREE.Vector3();
  rel.decompose(t, q, s);
  out.nodes.push({ name: nameOf(j), translation: t.toArray(), rotation: q.toArray(), ...(Math.abs(s.x - 1) > 1e-4 ? { scale: s.toArray() } : {}) });
});
kept.forEach((j, i) => {
  const children = kept.filter(k => parent[joints[k]] === joints[j]).map(k => keptIndex.get(k) + 1);
  if (children.length) out.nodes[i + 1].children = children;
});
const roots = kept.filter(j => !kept.some(k => joints[k] === parent[joints[j]])).map(j => keptIndex.get(j) + 1);
out.skins.push({ joints: kept.map((_, i) => i + 1), inverseBindMatrices: addAccessor(new Float32Array(placed.flatMap(mm => mm.clone().invert().toArray())), 'MAT4', 5126), skeleton: roots[0] });
out.nodes.push({ name: 'Hand', children: [0, ...roots] });
out.scenes.push({ nodes: [out.nodes.length - 1] });
out.buffers.push({ byteLength: length });

let text = Buffer.from(JSON.stringify(out));
text = Buffer.concat([text, Buffer.alloc((4 - text.length % 4) % 4, 0x20)]);
const data = Buffer.concat(chunks), dataPad = Buffer.concat([data, Buffer.alloc((4 - data.length % 4) % 4)]);
const header = Buffer.alloc(12), jh = Buffer.alloc(8), bh = Buffer.alloc(8);
header.writeUInt32LE(0x46546C67, 0); header.writeUInt32LE(2, 4); header.writeUInt32LE(12 + 8 + text.length + 8 + dataPad.length, 8);
jh.writeUInt32LE(text.length, 0); jh.writeUInt32LE(0x4E4F534A, 4); bh.writeUInt32LE(dataPad.length, 0); bh.writeUInt32LE(0x004E4942, 4);
const file = Buffer.concat([header, jh, text, bh, dataPad]);
if (!process.argv.includes('--info')) fs.writeFileSync(OUT, file);
const palm = ['Index1', 'Pinky1'].map(b => at(`RightHand${b}`).applyMatrix4(place));
console.log(`${OUT}: ${keep.length / 3} triangles, ${used.length} points, ${kept.length} bones, ${(file.length / 1024).toFixed(0)} kB;`,
  `wrist to tip ${LENGTH} m, knuckles ${palm[0].distanceTo(palm[1]).toFixed(1)} m apart, box`, box.min.map(x => x.toFixed(1)), box.max.map(x => x.toFixed(1)));
