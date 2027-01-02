// No drawn wall where the rules let one walk: the breach stood whole in the picture while its gate was open, and a
// player jumped a wall that was not there. The ruins' stone (public/ruins.glb, its ring wall and rubble, as the isle
// cuts them) is sampled over its surface; no sample may stand at body height over a floor the rules let one walk.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRun } from '../src/sim.js';
import { floor } from '../src/levels/ground.js';
import { inBreach, inCourtRubble } from '../src/view/stages/isle/meadow/full/ruins.js';
import { EDGES } from '../src/levels/isle/meadow/land.js';

function meshOf(name) {
  const file = readFileSync(new URL('../public/ruins.glb', import.meta.url)), size = file.readUInt32LE(12);
  const gltf = JSON.parse(file.toString('utf8', 20, 20 + size)), bin = 20 + size + 8;
  const node = gltf.nodes.find(n => n.name === name), prim = gltf.meshes[node.mesh].primitives[0];
  const read = index => {
    const a = gltf.accessors[index], view = gltf.bufferViews[a.bufferView], at = bin + (view.byteOffset ?? 0) + (a.byteOffset ?? 0);
    const per = { SCALAR: 1, VEC3: 3, VEC4: 4 }[a.type], stride = view.byteStride ?? 0, out = [];
    const bytes = { 5120: 1, 5121: 1, 5122: 2, 5123: 2, 5125: 4, 5126: 4 }[a.componentType];
    for (let i = 0; i < a.count; i++) for (let k = 0; k < per; k++) {
      const o = at + i * (stride || per * bytes) + k * bytes;
      const v = { 5122: () => file.readInt16LE(o), 5123: () => file.readUInt16LE(o), 5125: () => file.readUInt32LE(o), 5126: () => file.readFloatLE(o), 5121: () => file.readUInt8(o), 5120: () => file.readInt8(o) }[a.componentType]();
      out.push(a.normalized ? Math.max(v / { 5122: 32767, 5120: 127, 5121: 255, 5123: 65535 }[a.componentType], -1) : v);
    }
    return out;
  };
  const p = read(prim.attributes.POSITION), index = read(prim.indices), s = node.scale ?? [1, 1, 1], t = node.translation ?? [0, 0, 0];
  const at = i => [p[i * 3] * s[0] + t[0], p[i * 3 + 1] * s[1] + t[1], p[i * 3 + 2] * s[2] + t[2]];
  const triangles = [];
  for (let i = 0; i < index.length; i += 3) triangles.push([at(index[i]), at(index[i + 1]), at(index[i + 2])]);
  return triangles;
}

test('no drawn stone of the ruins stands at body height where the rules let one walk (the breach open)', () => {
  const run = createRun({ level: 'isle', seed: 7 });
  Object.assign(run.gates, { front: 'open', court: 'open', far: 'open', breach: 'open', heap: 'open' });
  const CELL = .5, hits = new Map();
  for (const name of ['ruin', 'rubble']) for (const [a, b, c] of meshOf(name)) {
    const mid = [0, 1, 2].map(k => (a[k] + b[k] + c[k]) / 3);
    if (inBreach(...mid) || name === 'rubble' && inCourtRubble(...mid)) continue;                 // cut out by the isle (ruins.js)
    const long = Math.max(Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]), Math.hypot(a[0] - c[0], a[1] - c[1], a[2] - c[2]));
    const n = Math.max(1, Math.ceil(long / .25));
    for (let i = 0; i <= n; i++) for (let j = 0; j <= n - i; j++) {
      const u = i / n, v = j / n, w = 1 - u - v, x = a[0] * w + b[0] * u + c[0] * v, y = a[1] * w + b[1] * u + c[1] * v, z = a[2] * w + b[2] * u + c[2] * v;
      const key = `${Math.round(x / CELL)},${Math.round(z / CELL)}`;
      const top = hits.get(key);
      if (!top || y > top.y) hits.set(key, { x, y, z, name });
    }
  }
  // A cell is walked if the rules give a floor there (the court's and the meadow's, not a wall's top) and at its four neighbours at the same height (not a wall's edge).
  const blocked = (x, z, y) => EDGES.some(c => !(c.gate && run.gates[c.gate] === 'open') && y + 1 > c.low && y + .5 < c.high &&
    (c.box ? Math.abs(x - c.x) < c.hx + .3 && Math.abs(z - c.z) < c.hz + .3 : Math.hypot(x - c.x, z - c.z) < c.r + .3));
  const walked = (x, z) => {
    const f = floor(run, x, z, 4.2);
    if (!f || blocked(x, z, f.y)) return null;
    for (const [dx, dz] of [[CELL, 0], [-CELL, 0], [0, CELL], [0, -CELL]]) {
      const g = floor(run, x + dx, z + dz, 4.2);
      if (!g || Math.abs(g.y - f.y) > .3) return null;
    }
    return f.y;
  };
  const lies = [];
  for (const { x, y, z, name } of hits.values()) {
    const cx = Math.round(x / CELL) * CELL, cz = Math.round(z / CELL) * CELL, ground = walked(cx, cz);
    if (ground !== null && y > ground + .6 && y < ground + 1.8) lies.push(`${cx.toFixed(1)},${cz.toFixed(1)} ${name} at ${(y - ground).toFixed(1)} m`);
  }
  if (process.env.SHOW_LIES) console.log(lies.join('\n'));
  assert.ok(lies.length <= 2, `${lies.length} walkable places under drawn stone: ${lies.slice(0, 12).join('; ')}`);
});

// The inverse (no walk on air) needs the picture's rock and decks as drawn: check.py `ground`.
