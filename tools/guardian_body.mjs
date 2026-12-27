// Packs the ONE skinned stone body and its death clips into public/guardian-body.glb (the node half of
// tools/guardian_body.py, whose docstring has the whole build):
//   npx -y -p meshoptimizer@1.3.0 node tools/guardian_body.mjs PLATES.glb BODY_DIR OUT.glb [DEATH-L.glb DEATH-R.glb]
// PLATES.glb is the plate statue's guardian-body.glb (git show 263a28bd:public/guardian-body.glb), BODY_DIR what
// `guardian_body.py dump` wrote, the DEATH files what `guardian_body.py death L|R` wrote.
// - The body in place of the 27 plates. The rig's nodes and every clip stay byte for byte (their Meshopt streams are
//   copied, not decoded). The body is quantised as gltf-transform would (16-bit positions with the dequantisation
//   folded into the inverse bind matrices, 8-bit normals, colours, weights) and Meshopt-encoded here. A new joint,
//   mantle_back_spring (a child of Spine2 at the top of the back cape, rest turn none), carries the cape's late
//   follow; the view turns it. Attributes: COLOR_0 (r occlusion from the cracks, g the stone's hue, b the glowing rim
//   of a break, a the old plate / 32), _PIECE, _BREAK (code, chunk), _CAV.
// - The death clips (DeathL, DeathR): the Hips' translation and every bone's turn, keys thinned where a straight line
//   between keys stays within a hair of the curve (LINEAR); turns as 16-bit quaternions (Meshopt QUATERNION filter),
//   times and the Hips' path as floats, all Meshopt-encoded.
// meshoptimizer is no dependency of the game: the pinned 1.3.0 comes by npx (its encoder makes these exact bytes).
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

async function meshoptimizer() {
  // npx -p puts its package folder's node_modules/.bin on PATH; the package lies beside it.
  for (const dir of (process.env.PATH ?? '').split(path.delimiter)) {
    const file = path.join(dir, '..', 'meshoptimizer', 'index.js');
    if (/node_modules[\\/]\.bin$/.test(dir) && fs.existsSync(file)) {
      const { version } = JSON.parse(fs.readFileSync(path.join(dir, '..', 'meshoptimizer', 'package.json')));
      if (version !== '1.3.0') console.warn('meshoptimizer', version, 'is not 1.3.0: the bytes may differ');
      return import(pathToFileURL(file));
    }
  }
  throw new Error('no meshoptimizer: run as npx -y -p meshoptimizer@1.3.0 node tools/guardian_body.mjs ...');
}
const { MeshoptEncoder, MeshoptDecoder } = await meshoptimizer();
await MeshoptEncoder.ready;
await MeshoptDecoder.ready;

const align = x => x + (-x % 4 + 4) % 4;
function read(glb) {
  const jsonLength = glb.readUInt32LE(12);
  const gltf = JSON.parse(glb.subarray(20, 20 + jsonLength).toString());
  const at = 20 + jsonLength, bin = glb.subarray(at + 8, at + 8 + glb.readUInt32LE(at));
  return { gltf, bin };
}
function write(gltf, data) {
  let text = Buffer.from(JSON.stringify(gltf));
  text = Buffer.concat([text, Buffer.alloc((4 - text.length % 4) % 4, 0x20)]);
  const header = Buffer.alloc(12), jh = Buffer.alloc(8), bh = Buffer.alloc(8);
  header.writeUInt32LE(0x46546C67, 0); header.writeUInt32LE(2, 4); header.writeUInt32LE(12 + 8 + text.length + 8 + data.length, 8);
  jh.writeUInt32LE(text.length, 0); jh.writeUInt32LE(0x4E4F534A, 4); bh.writeUInt32LE(data.length, 0); bh.writeUInt32LE(0x004E4942, 4);
  return Buffer.concat([header, jh, text, bh, Buffer.from(data)]);
}

// ---------------------------------------------------------------- matrices (column-major 4x4 as glTF)
const mul = (a, b) => { const o = new Array(16).fill(0); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) for (let k = 0; k < 4; k++) o[c * 4 + r] += a[k * 4 + r] * b[c * 4 + k]; return o; };
const trs = ({ translation: t = [0, 0, 0], rotation: q = [0, 0, 0, 1], scale: s = [1, 1, 1] }) => {
  const [x, y, z, w] = q;
  return [(1 - 2 * (y * y + z * z)) * s[0], 2 * (x * y + z * w) * s[0], 2 * (x * z - y * w) * s[0], 0,
    2 * (x * y - z * w) * s[1], (1 - 2 * (x * x + z * z)) * s[1], 2 * (y * z + x * w) * s[1], 0,
    2 * (x * z + y * w) * s[2], 2 * (y * z - x * w) * s[2], (1 - 2 * (x * x + y * y)) * s[2], 0, t[0], t[1], t[2], 1];
};
function invert(m) {
  // Affine inverse: the 3x3 part by its adjugate, then the translation.
  const [a, b, c, , d, e, f, , g, h, i] = m, A = e * i - f * h, B = -(d * i - f * g), C = d * h - e * g;
  const det = a * A + b * B + c * C, r = [
    A / det, -(b * i - c * h) / det, (b * f - c * e) / det, 0,
    B / det, (a * i - c * g) / det, -(a * f - c * d) / det, 0,
    C / det, -(a * h - b * g) / det, (a * e - b * d) / det, 0, 0, 0, 0, 1];
  for (let k = 0; k < 3; k++) r[12 + k] = -(r[k] * m[12] + r[4 + k] * m[13] + r[8 + k] * m[14]);
  return r;
}
const apply = (m, [x, y, z]) => [0, 1, 2].map(k => m[k] * x + m[4 + k] * y + m[8 + k] * z + m[12 + k]);

// ---------------------------------------------------------------- the body in place of the plates
function spliceBody({ gltf, bin }, DIR) {
  const meta = JSON.parse(fs.readFileSync(path.join(DIR, 'meta.json')));
  const raw = (name, Kind) => new Kind(fs.readFileSync(path.join(DIR, name + '.bin')).buffer.slice(0));
  const position = raw('position', Float32Array), normal = raw('normal', Float32Array), tris = raw('tris', Uint32Array);
  const codeIn = raw('code', Int32Array), chunkIn = raw('chunk', Int32Array), glowIn = raw('glow', Float32Array);
  const jointsIn = raw('joints', Int32Array), weightsIn = raw('weights', Float32Array), cav = raw('cav', Float32Array), pieceIn = raw('piece', Int32Array);
  const count = meta.position[0];

  const nodes = gltf.nodes, parent = new Map();
  nodes.forEach((n, i) => (n.children ?? []).forEach(c => parent.set(c, i)));
  const rigIndex = nodes.findIndex(n => n.name === 'guardian_rig');
  const global = i => (parent.get(i) === rigIndex || !parent.has(i)) ? trs(nodes[i]) : mul(global(parent.get(i)), trs(nodes[i]));
  const skin = gltf.skins[0], bodyNode = nodes.findIndex(n => n.name === 'guardian_body');
  const mesh = gltf.meshes[nodes[bodyNode].mesh], prim = mesh.primitives[0];

  // The old inverse bind matrices are G^-1 * D with one dequantisation D for all joints; G from the nodes must agree.
  function viewBytes(v) {
    const view = gltf.bufferViews[v], ext = view.extensions?.EXT_meshopt_compression;
    if (!ext) return bin.subarray(view.byteOffset ?? 0, (view.byteOffset ?? 0) + view.byteLength);
    const out = new Uint8Array(ext.count * ext.byteStride);
    MeshoptDecoder.decodeGltfBuffer(out, ext.count, ext.byteStride, bin.subarray(ext.byteOffset, ext.byteOffset + ext.byteLength), ext.mode, ext.filter);
    return out;
  }
  const ibmAcc = gltf.accessors[skin.inverseBindMatrices];
  const oldIbm = new Float32Array(viewBytes(ibmAcc.bufferView).slice().buffer, ibmAcc.byteOffset ?? 0, 16 * ibmAcc.count);
  let worst = 0;
  const D0 = mul(global(skin.joints[0]), Array.from(oldIbm.subarray(0, 16)));
  skin.joints.forEach((j, k) => {
    const D = mul(global(j), Array.from(oldIbm.subarray(16 * k, 16 * k + 16)));
    worst = Math.max(worst, ...D.map((v, i) => Math.abs(v - D0[i]) / (1 + Math.abs(D0[i]))));
  });
  console.log('old dequantisation agrees over every joint to', worst.toExponential(2));
  if (worst > 1e-3) throw new Error('the nodes do not explain the old inverse bind matrices');

  // The body in the rig's own glTF space (Y up).
  const P = new Float32Array(count * 3), N = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    P[i * 3] = position[i * 3]; P[i * 3 + 1] = position[i * 3 + 2]; P[i * 3 + 2] = -position[i * 3 + 1];
    N[i * 3] = normal[i * 3]; N[i * 3 + 1] = normal[i * 3 + 2]; N[i * 3 + 2] = -normal[i * 3 + 1];
  }
  // The cape joint: at the top middle of the cape region (old plate 4), its frame turned as Spine2's.
  const names = meta.names, jointIndex = new Map(skin.joints.map((j, k) => [nodes[j].name, k]));
  const spine2 = skin.joints[jointIndex.get('mixamorig:Spine2')];
  let lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < count; i++) if (pieceIn[i] === 4) for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], P[i * 3 + k]); hi[k] = Math.max(hi[k], P[i * 3 + k]); }
  const pivot = apply(invert(global(spine2)), [(lo[0] + hi[0]) / 2, hi[1], (lo[2] + hi[2]) / 2]);
  if (nodes.some(n => n.name === 'mantle_back_spring')) throw new Error('PLATES already holds a whole body: start from the plates');
  const capeNode = nodes.length;
  nodes.push({ name: 'mantle_back_spring', translation: pivot });
  nodes[spine2].children = [...(nodes[spine2].children ?? []), capeNode];
  parent.set(capeNode, spine2);
  skin.joints.push(capeNode);
  jointIndex.set('mantle_back_spring', skin.joints.length - 1);
  console.log('cape pivot in Spine2 space', pivot.map(v => +v.toFixed(3)));

  // Optimise the order (Meshopt likes it), then quantise.
  const [remap, unique] = MeshoptEncoder.reorderMesh(tris.slice(), true, false);
  const index = new Uint32Array(tris.length);
  for (let t = 0; t < tris.length; t++) index[t] = remap[tris[t]];
  const order = new Uint32Array(unique);
  for (let i = 0; i < count; i++) if (remap[i] !== 0xffffffff) order[remap[i]] = i;
  const n = unique;
  lo = [Infinity, Infinity, Infinity]; hi = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < count; i++) for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], P[i * 3 + k]); hi[k] = Math.max(hi[k], P[i * 3 + k]); }
  const mid = lo.map((v, k) => (v + hi[k]) / 2), reach = Math.max(...hi.map((v, k) => v - mid[k]));
  const D = [reach, 0, 0, 0, 0, reach, 0, 0, 0, 0, reach, 0, mid[0], mid[1], mid[2], 1];
  const pos = new Int16Array(n * 4), nor = new Int8Array(n * 4), col = new Uint8Array(n * 4), jnt = new Uint8Array(n * 4),
    wgt = new Uint8Array(n * 4), pce = new Uint8Array(n * 4), cv = new Uint8Array(n * 4), brk = new Uint8Array(n * 4);
  const qmin = [32767, 32767, 32767], qmax = [-32767, -32767, -32767];
  const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  for (let k = 0; k < n; k++) {
    const i = order[k];
    for (let c = 0; c < 3; c++) {
      const q = Math.round((P[i * 3 + c] - mid[c]) / reach * 32767);
      pos[k * 4 + c] = q; qmin[c] = Math.min(qmin[c], q); qmax[c] = Math.max(qmax[c], q);
      nor[k * 4 + c] = Math.round(N[i * 3 + c] * 127);
    }
    // Colour as the plates had it: r the stone's occlusion (here the sculpt's crack floors and creases), g the cool
    // stone's hue, b the glowing rim of a break.
    const r = 1 - .88 * smooth(.04, .62, cav[i]);
    col[k * 4] = Math.round(r * 255); col[k * 4 + 1] = 30; col[k * 4 + 2] = Math.round(glowIn[i] * 255);
    // a: the plate the point lies in, as the plates' shaders read it (floor(a * 32 + .5)): per-plate damage, hits, dither.
    col[k * 4 + 3] = Math.round(pieceIn[i] / 32 * 255);
    // Weights to 8 bits that still sum to 255, the largest first.
    const w = [0, 1, 2, 3].map(s => weightsIn[i * 4 + s]), q = w.map(v => Math.round(v * 255));
    q[0] += 255 - q.reduce((a, b) => a + b, 0);
    for (let s = 0; s < 4; s++) {
      const name = names[jointsIn[i * 4 + s]], joint = q[s] > 0 ? jointIndex.get(name) : 0;
      // Checked before the typed array, which would quietly store a missing joint as joint 0.
      if (joint === undefined) throw new Error(`no joint ${name} in the rig (weighted on point ${i})`);
      jnt[k * 4 + s] = joint;
      wgt[k * 4 + s] = q[s];
    }
    pce[k * 4] = pieceIn[i];
    // _BREAK: the break code (0 body, k its skin, 8+k under it, 16+k only in its falling pieces) and the piece's number.
    brk[k * 4] = codeIn[i]; brk[k * 4 + 1] = chunkIn[i];
    cv[k * 4] = Math.round((Math.max(-1, Math.min(1, cav[i])) + 1) / 2 * 255);
  }

  // Inverse bind matrices of every joint for the new body.
  const ibm = new Float32Array(skin.joints.length * 16);
  skin.joints.forEach((j, k) => ibm.set(mul(invert(global(j)), D), k * 16));

  // Rebuild the buffers: keep every view but the old body's.
  const oldAccessors = new Set([...Object.values(prim.attributes), prim.indices, skin.inverseBindMatrices]);
  const dropViews = new Set([...oldAccessors].map(a => gltf.accessors[a].bufferView));
  const views = [], viewMap = new Map(), packed = [];
  let size0 = 0, size1 = 0;
  function addPacked(bytes) { size0 = align(size0); const at = size0; packed.push([at, bytes]); size0 += bytes.length; return at; }
  gltf.bufferViews.forEach((view, i) => {
    if (dropViews.has(i)) return;
    const ext = view.extensions?.EXT_meshopt_compression;
    if (!ext) throw new Error('an unpacked view: not expected here');
    const at = addPacked(bin.subarray(ext.byteOffset, ext.byteOffset + ext.byteLength));
    size1 = align(size1);
    views.push({ ...view, byteOffset: size1, extensions: { EXT_meshopt_compression: { ...ext, byteOffset: at } } });
    size1 += view.byteLength;
    viewMap.set(i, views.length - 1);
  });
  function addView(bytes, stride, elements, mode, target) {
    const encoded = MeshoptEncoder.encodeGltfBuffer(new Uint8Array(bytes.buffer, bytes.byteOffset, bytes.byteLength), elements, stride, mode, 0);
    const at = addPacked(encoded);
    size1 = align(size1);
    views.push({ buffer: 1, byteOffset: size1, byteLength: bytes.byteLength, target, ...(mode === 'ATTRIBUTES' && target ? { byteStride: stride } : {}),
      extensions: { EXT_meshopt_compression: { buffer: 0, byteOffset: at, byteLength: encoded.length, mode, byteStride: stride, count: elements } } });
    size1 += bytes.byteLength;
    return views.length - 1;
  }
  const accessors = [], accMap = new Map();
  gltf.accessors.forEach((a, i) => {
    if (oldAccessors.has(i)) return;
    accessors.push({ ...a, bufferView: viewMap.get(a.bufferView) }); accMap.set(i, accessors.length - 1);
  });
  const addAccessor = a => { accessors.push(a); return accessors.length - 1; };
  const ARRAY = 34962, ELEMENTS = 34963;
  const attributes = {
    POSITION: addAccessor({ bufferView: addView(pos, 8, n, 'ATTRIBUTES', ARRAY), componentType: 5122, normalized: true, count: n, type: 'VEC3', min: qmin, max: qmax }),
    NORMAL: addAccessor({ bufferView: addView(nor, 4, n, 'ATTRIBUTES', ARRAY), componentType: 5120, normalized: true, count: n, type: 'VEC3' }),
    COLOR_0: addAccessor({ bufferView: addView(col, 4, n, 'ATTRIBUTES', ARRAY), componentType: 5121, normalized: true, count: n, type: 'VEC4' }),
    JOINTS_0: addAccessor({ bufferView: addView(jnt, 4, n, 'ATTRIBUTES', ARRAY), componentType: 5121, count: n, type: 'VEC4' }),
    WEIGHTS_0: addAccessor({ bufferView: addView(wgt, 4, n, 'ATTRIBUTES', ARRAY), componentType: 5121, normalized: true, count: n, type: 'VEC4' }),
    _PIECE: addAccessor({ bufferView: addView(pce, 4, n, 'ATTRIBUTES', ARRAY), componentType: 5121, count: n, type: 'SCALAR' }),
    _BREAK: addAccessor({ bufferView: addView(brk, 4, n, 'ATTRIBUTES', ARRAY), componentType: 5121, count: n, type: 'VEC2' }),
    _CAV: addAccessor({ bufferView: addView(cv, 4, n, 'ATTRIBUTES', ARRAY), componentType: 5121, normalized: true, count: n, type: 'SCALAR' })
  };
  const wide = n > 65535, indexData = wide ? index : new Uint16Array(index);
  const indices = addAccessor({ bufferView: addView(indexData, wide ? 4 : 2, index.length, 'TRIANGLES', ELEMENTS), componentType: wide ? 5125 : 5123, count: index.length, type: 'SCALAR' });
  skin.inverseBindMatrices = addAccessor({ bufferView: addView(new Uint8Array(ibm.buffer), 64, skin.joints.length, 'ATTRIBUTES'), componentType: 5126, count: skin.joints.length, type: 'MAT4' });
  prim.attributes = attributes; prim.indices = indices;
  for (const anim of gltf.animations) for (const s of anim.samplers) { s.input = accMap.get(s.input); s.output = accMap.get(s.output); }

  const data = new Uint8Array(align(size0));
  for (const [at, bytes] of packed) data.set(bytes, at);
  gltf.bufferViews = views; gltf.accessors = accessors;
  gltf.buffers = [{ byteLength: data.length }, { byteLength: align(size1), extensions: { EXT_meshopt_compression: { fallback: true } } }];
  console.log('body: vertices', n, 'triangles', index.length / 3, 'joints', skin.joints.length);
  return write(gltf, data);
}

// ---------------------------------------------------------------- the death clips
// Greedy thinning: keep a key wherever leaving it out would move the line between its neighbours more than eps.
function thin(times, values, n, eps) {
  const keep = [0];
  let a = 0;
  for (let b = 2; b < times.length; b++) {
    let ok = true;
    for (let k = a + 1; k < b && ok; k++) {
      const u = (times[k] - times[a]) / (times[b] - times[a]);
      for (let c = 0; c < n; c++) {
        const line = values[a * n + c] + (values[b * n + c] - values[a * n + c]) * u;
        if (Math.abs(line - values[k * n + c]) > eps) { ok = false; break; }
      }
    }
    if (!ok) { keep.push(b - 1); a = b - 1; }
  }
  keep.push(times.length - 1);
  return [...new Set(keep)];
}

function spliceDeaths(game, files) {
  const g = game.gltf;
  const nodeByName = new Map(g.nodes.map((node, i) => [node.name, i]));
  const EPS = { translation: .002, rotation: .0008 };
  let packed = Buffer.from(game.bin), virtual = g.buffers[1].byteLength;
  function addView(bytes, count, stride, filter) {
    const encoded = MeshoptEncoder.encodeGltfBuffer(bytes, count, stride, 'ATTRIBUTES');
    const at = align(packed.length);
    packed = Buffer.concat([packed, Buffer.alloc(at - packed.length), Buffer.from(encoded)]);
    virtual = align(virtual);
    g.bufferViews.push({ buffer: 1, byteOffset: virtual, byteLength: bytes.length,
      extensions: { EXT_meshopt_compression: { buffer: 0, byteOffset: at, byteLength: encoded.length, mode: 'ATTRIBUTES', byteStride: stride, count, ...(filter ? { filter } : {}) } } });
    virtual += bytes.length;
    return g.bufferViews.length - 1;
  }
  let keys = 0, raw = 0;
  const pack = { T: [], R: [], P: [] }, sharedTimes = new Map();
  for (const file of files) {
    const death = read(fs.readFileSync(file)), d = death.gltf;
    const floats = acc => {
      const a = d.accessors[acc], v = d.bufferViews[a.bufferView], n = { SCALAR: 1, VEC3: 3, VEC4: 4 }[a.type];
      if (a.componentType !== 5126) throw new Error('death clip data not float');
      const off = (v.byteOffset ?? 0) + (a.byteOffset ?? 0);
      return { n, count: a.count, data: new Float32Array(death.bin.buffer.slice(death.bin.byteOffset + off, death.bin.byteOffset + off + a.count * n * 4)) };
    };
    for (const anim of d.animations) {
      if (g.animations.some(a => a.name === anim.name)) throw new Error(`${anim.name} is in the file already: start from the plates`);
      const out = { name: anim.name, channels: [], samplers: [] };
      for (const ch of anim.channels) {
        const name = d.nodes[ch.target.node].name, target = nodeByName.get(name), path_ = ch.target.path;
        if (target === undefined || path_ === 'scale') continue;
        if (path_ === 'translation' && name !== 'mixamorig:Hips') continue;
        const s = anim.samplers[ch.sampler], t = floats(s.input), v = floats(s.output);
        raw += t.count;
        // Every bone's turn is kept (two keys when it holds still): a bone the clip left out would keep the last clip's pose.
        if (path_ === 'rotation') for (let k = 1; k < t.count; k++) {
          // the shorter way between keys
          let dot = 0;
          for (let c = 0; c < 4; c++) dot += v.data[k * 4 + c] * v.data[(k - 1) * 4 + c];
          if (dot < 0) for (let c = 0; c < 4; c++) v.data[k * 4 + c] *= -1;
        }
        const kept = thin(t.data, v.data, v.n, EPS[path_]);
        keys += kept.length;
        const times = new Float32Array(kept.map(k => t.data[k])), values = new Float32Array(kept.length * v.n);
        kept.forEach((k, i) => values.set(v.data.subarray(k * v.n, k * v.n + v.n), i * v.n));
        // Packed: all times in one view, all turns in another, the Hips' path in a third (fewer views, less JSON).
        // Channels with the same key times share one input.
        const timeKey = Array.from(times).join(',');
        let input = sharedTimes.get(timeKey);
        if (input === undefined) {
          input = g.accessors.push({ bufferView: 'T', byteOffset: pack.T.length * 4, componentType: 5126, count: times.length, type: 'SCALAR',
            min: [times[0]], max: [times.at(-1)] }) - 1;
          pack.T.push(...times);
          sharedTimes.set(timeKey, input);
        }
        let output;
        if (path_ === 'rotation') {
          output = g.accessors.push({ bufferView: 'R', byteOffset: pack.R.length * 2, componentType: 5122, normalized: true, count: kept.length, type: 'VEC4' }) - 1;
          pack.R.push(...values);
        } else {
          output = g.accessors.push({ bufferView: 'P', byteOffset: pack.P.length * 4, componentType: 5126, count: kept.length, type: 'VEC3' }) - 1;
          pack.P.push(...values);
        }
        out.samplers.push({ input, output, interpolation: 'LINEAR' });
        out.channels.push({ sampler: out.samplers.length - 1, target: { node: target, path: path_ } });
      }
      g.animations.push(out);
      console.log(anim.name, 'channels', out.channels.length);
    }
  }
  console.log('death keys', keys, 'of', raw);
  const times = new Float32Array(pack.T), turns = new Float32Array(pack.R), hips = new Float32Array(pack.P);
  const views = {
    T: addView(new Uint8Array(times.buffer), times.length, 4),
    R: addView(MeshoptEncoder.encodeFilterQuat(turns, turns.length / 4, 8, 16), turns.length / 4, 8, 'QUATERNION'),
    P: hips.length ? addView(new Uint8Array(hips.buffer), hips.length / 3, 12) : null
  };
  for (const a of g.accessors) if (typeof a.bufferView === 'string') a.bufferView = views[a.bufferView];
  g.buffers[0].byteLength = align(packed.length);
  g.buffers[1].byteLength = align(virtual);
  packed = Buffer.concat([packed, Buffer.alloc(align(packed.length) - packed.length)]);
  return write(g, packed);
}

const [PLATES, DIR, OUT, ...DEATHS] = process.argv.slice(2);
if (!OUT) throw new Error('usage: node tools/guardian_body.mjs PLATES.glb BODY_DIR OUT.glb [DEATH-L.glb DEATH-R.glb]');
let glb = spliceBody(read(fs.readFileSync(PLATES)), DIR);
if (DEATHS.length) glb = spliceDeaths(read(glb), DEATHS);
fs.writeFileSync(OUT, glb);
console.log(OUT, 'bytes', glb.length);
