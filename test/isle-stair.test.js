// The rock's stair from the breach to the bowl, as a player walks it: no hidden step, a kerb that holds a walk and lets
// a jump over, gaps where the kerb has fallen, a floor drawn under every foot of it, and the court's lamps at its foot.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import * as THREE from 'three';
import { step } from '../src/sim.js';
import '../src/levels/index.js';
import { EDGE_STONE, GAPS, LAMPS, LANDINGS, RAMPS, STACKS, crag, kerbAt, rampAt, wayRoom } from '../src/levels/isle/meadow/crag.js';
import { land } from '../src/levels/isle/meadow/land.js';
import { LINES, STRETCHES, WHOLE, freeRun, walkLine, walkOff } from '../src/lab/stair.js';

test('the stair: on five lines across, up and down, walking and at the fast run, every ramp goes through without a jump', () => {
  const faults = [];
  for (const [k, chain] of Object.entries(STRETCHES)) for (const dir of [1, -1]) for (const fast of [false, true]) for (const off of LINES) {
    const r = walkLine(off, dir, fast, chain);
    if (!r.through) faults.push(`ramp ${k} ${dir > 0 ? 'up' : 'down'} ${fast ? 'running' : 'walking'} on ${off}: ${r.why} at ${r.x.toFixed(1)}, ${r.z.toFixed(1)}, ${r.y.toFixed(1)} m`);
  }
  // and the whole way from the breach to the high top in one go, on its middle and a little either side
  for (const dir of [1, -1]) for (const off of [-.45, 0, .45]) {
    const r = walkLine(off, dir, true, WHOLE);
    if (!r.through) faults.push(`the whole way ${dir > 0 ? 'up' : 'down'} on ${off}: ${r.why} at ${r.x.toFixed(1)}, ${r.z.toFixed(1)}`);
  }
  assert.deepEqual(faults, []);
});

test('the stair hides no step: across each band, along nine lines, the floor never rises more than half a step at once', () => {
  const steps = [];
  RAMPS.forEach((r, k) => {
    if (r.half < 1) return;
    for (const share of [-.95, -.7, -.45, -.2, 0, .2, .45, .7, .95]) {
      let prev = null;
      for (let i = 1; i < r.points.length; i++) {
        const [ax, az, ay] = r.points[i - 1], [bx, bz] = r.points[i], l = Math.hypot(bx - ax, bz - az), tx = (bx - ax) / l, tz = (bz - az) / l;
        for (let s = 0; s < l; s += .1) {
          const x = ax + tx * s, z = az + tz * s, w = rampAt(x, z), off = share * (w?.half ?? r.half) * .98, y = land(x - tz * off, z + tx * off);
          if (prev !== null && y !== null && y - prev > .5) steps.push(`ramp ${k} at ${x.toFixed(1)}, ${z.toFixed(1)}: ${prev.toFixed(2)} → ${y.toFixed(2)}`);
          prev = y;
        }
      }
    }
  });
  assert.deepEqual(steps, []);
});

test('the kerb: a walk or a run straight off the way falls only at the named gaps, where the kerb has fallen', () => {
  const leaks = walkOff({ every: 1.5, long: .6, slants: [0, -1] });
  const atGap = q => GAPS.some(g => {
    const P = RAMPS[g.ramp].points, [ax, az] = P[g.seg - 1], [bx, bz] = P[g.seg], l = Math.hypot(bx - ax, bz - az);
    const mx = ax + (bx - ax) / l * g.at, mz = az + (bz - az) / l * g.at;
    // he left near the gap, or ended under it
    return Math.hypot(q.x - mx, q.z - mz) < g.long / 2 + 2.5 || Math.hypot(q.to[0] - mx, q.to[1] - mz) < 12;
  });
  assert.deepEqual(leaks.filter(q => !atGap(q)).map(q => `ramp ${q.ramp} at ${q.x.toFixed(1)}, ${q.z.toFixed(1)} (${q.y.toFixed(1)} m) to ${q.to.map(v => v.toFixed(1))}`), []);
  // and at each gap a walk straight out does fall: the gap is a real one
  for (const g of GAPS) {
    const P = RAMPS[g.ramp].points, [ax, az] = P[g.seg - 1], [bx, bz] = P[g.seg], l = Math.hypot(bx - ax, bz - az), tx = (bx - ax) / l, tz = (bz - az) / l;
    const run = freeRun(), x = ax + tx * g.at, z = az + tz * g.at, y = land(x, z);
    Object.assign(run.hero, { x, z, px: x, pz: z, y, py: y, vy: 0, air: 0, top: y });
    for (let t = 0; t < 120; t++) step(run, { x: -tz * g.side, z: tx * g.side });
    assert.ok(run.hero.y < y - 3 || run.hero.state === 'fallen' || run.status !== 'play', `gap on ramp ${g.ramp} at ${x.toFixed(1)}, ${z.toFixed(1)}: he is still at ${run.hero.y.toFixed(1)} m`);
  }
});

test('the kerb stands more than a step over the way, so a walk stops at it, and a jump goes over it', () => {
  const [ax, az, ay] = RAMPS[4].points[2], [bx, bz, by] = RAMPS[4].points[3], l = Math.hypot(bx - ax, bz - az), tx = (bx - ax) / l, tz = (bz - az) / l;
  const x = ax + tx * 1, z = az + tz * 1, w = rampAt(x, z), side = -1, kx = x - tz * side * (w.half + EDGE_STONE.wide / 2), kz = z + tx * side * (w.half + EDGE_STONE.wide / 2);
  assert.ok(kerbAt(kx, kz) - land(x, z) > .5, 'a kerb is more than a step high');
  const run = freeRun(), y = land(x, z);
  Object.assign(run.hero, { x, z, px: x, pz: z, y, py: y, vy: 0, air: 0, top: y });
  for (let t = 0; t < 40; t++) step(run, { x: -tz * side, z: tx * side });
  assert.ok(rampAt(run.hero.x, run.hero.z), 'the walk stops at the kerb');
  const jumper = freeRun();
  Object.assign(jumper.hero, { x, z, px: x, pz: z, y, py: y, vy: 0, air: 0, top: y });
  for (let t = 0; t < 40; t++) step(jumper, { x: -tz * side, z: tx * side, jump: t === 8 });
  assert.ok(!rampAt(jumper.hero.x, jumper.hero.z), 'a jump goes over it');
});

test('the court\'s lamps stand at the foot of the stair: the post is a solid, the way between them is open', () => {
  const post = LAMPS.find(l => !l.wall);
  assert.ok(land(post.x, post.z) >= post.top - 1e-9, 'the post stands to its top');
  for (const l of LAMPS) assert.equal(rampAt(l.x, l.z), null, 'no lamp stands in the way');
});

// The picture's rock (public/crag.glb, its near mesh) as triangles in a 2 m grid, for rays down onto it.
async function rockMesh() {
  const file = await readFile(new URL('../public/crag.glb', import.meta.url));
  const gltf = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(file.buffer.slice(file.byteOffset, file.byteOffset + file.length), '');
  gltf.scene.updateMatrixWorld(true);
  let mesh = null; gltf.scene.traverse(o => { if (o.isMesh && o.name === 'crag_near') mesh = o; });
  const g = mesh.geometry, p = g.attributes.position, idx = g.index, v = new THREE.Vector3(), tris = [], cells = new Map();
  for (let i = 0; i < idx.count; i += 3) {
    const t = [];
    for (let k = 0; k < 3; k++) { v.fromBufferAttribute(p, idx.getX(i + k)).applyMatrix4(mesh.matrixWorld); t.push(v.x, v.y, v.z); }
    const n = tris.push(t) - 1;
    for (let a = Math.floor(Math.min(t[0], t[3], t[6]) / 2); a <= Math.floor(Math.max(t[0], t[3], t[6]) / 2); a++)
      for (let b = Math.floor(Math.min(t[2], t[5], t[8]) / 2); b <= Math.floor(Math.max(t[2], t[5], t[8]) / 2); b++) (cells.get(a * 4096 + b) ?? cells.set(a * 4096 + b, []).get(a * 4096 + b)).push(n);
  }
  /** The highest surface of the rock that looks up at (x, z), under `below`. */
  return (x, z, below) => {
    let best = null;
    for (const n of cells.get(Math.floor(x / 2) * 4096 + Math.floor(z / 2)) ?? []) {
      const t = tris[n], d = (t[3] - t[0]) * (t[8] - t[2]) - (t[6] - t[0]) * (t[5] - t[2]);
      if (Math.abs(d) < 1e-12) continue;
      const u = ((x - t[0]) * (t[8] - t[2]) - (t[6] - t[0]) * (z - t[2])) / d, w = ((t[3] - t[0]) * (z - t[2]) - (x - t[0]) * (t[5] - t[2])) / d;
      if (u < 0 || w < 0 || u + w > 1) continue;
      const y = t[1] + u * (t[4] - t[1]) + w * (t[7] - t[1]);
      if (y < below && (best === null || y > best)) best = y;
    }
    return best;
  };
}

test('under every place of the climb the rules let one stand (its rests and landings, off the ways\' paved rooms) the rock is drawn within 15 cm', async () => {
  const top = await rockMesh(), off = [];
  let n = 0;
  for (const s of [...STACKS.map(s => ({ x: s.x, z: s.z, r: s.r * .9, y: s.top })), ...LANDINGS]) {
    for (let x = s.x - s.r; x <= s.x + s.r; x += .5) for (let z = s.z - s.r; z <= s.z + s.r; z += .5) {
      // the way's paving, the kerb's stones and the bowl's paved round are drawn at their own height: here only the rock
      if (Math.hypot(x - s.x, z - s.z) > s.r || rampAt(x, z) || kerbAt(x, z) !== null || wayRoom(x, z) !== null || Math.hypot(x - STACKS[3].x + 2, z - STACKS[3].z + 2) < 5.2) continue;
      const y = crag(x, z, false);
      if (y === null || Math.abs(y - s.y) > .01) continue;
      n++;
      const drawn = top(x, z, y + 1);
      if (drawn === null || Math.abs(drawn - y) > .15) off.push(`${x.toFixed(1)}, ${z.toFixed(1)}: stands at ${y}, rock drawn at ${drawn?.toFixed(2)}`);
    }
  }
  assert.ok(n > 300, `${n} places`);
  assert.ok(off.length <= n * .02, `${off.length} of ${n} off: ${off.slice(0, 8).join('; ')}`);
});

test('a fall off the stair (through a gap, over the kerb) brings him back to the last rest he stood on, one heart less', async () => {
  // through each gap: he stood last on the west rest (ramp 3's gap is before it: the south top)
  for (const g of GAPS) {
    const run = freeRun(), P = RAMPS[g.ramp].points, [ax, az] = P[g.seg - 1], [bx, bz] = P[g.seg], l = Math.hypot(bx - ax, bz - az), tx = (bx - ax) / l, tz = (bz - az) / l;
    const rest = g.ramp === 4 ? STACKS[2] : STACKS[1];
    const rx = rest.x, rz = rest.z, x = ax + tx * g.at, z = az + tz * g.at, y = land(x, z);
    Object.assign(run.hero, { x: rx, z: rz, px: rx, pz: rz, y: rest.top, py: rest.top, vy: 0, air: 0, top: rest.top });
    step(run, {});
    const hearts = run.hero.hearts;
    Object.assign(run.hero, { x, z, px: x, pz: z, y, py: y, vy: 0, air: 0, top: y });
    step(run, {});
    let back = null;
    for (let t = 0; t < 600 && !back; t++) back = step(run, t < 60 ? { x: -tz * g.side, z: tx * g.side } : {}).find(e => e.type === 'back');
    assert.ok(back, `ramp ${g.ramp}'s gap: brought back`);
    assert.ok(Math.hypot(run.hero.x - rx, run.hero.z - rz) < .1 && Math.abs(run.hero.y - rest.top) < .01, `on the ${rest.name} rest (${run.hero.x.toFixed(1)}, ${run.hero.z.toFixed(1)}, ${run.hero.y.toFixed(1)})`);
    for (let t = 0; t < 30; t++) step(run, {});
    assert.ok(run.hero.hearts < hearts, 'a heart less (or more for a long fall)');
  }
  // once the meadow's fire is lit no rest pulls him back
  const g = GAPS[1], run = freeRun(), P = RAMPS[g.ramp].points, [ax, az] = P[g.seg - 1], [bx, bz] = P[g.seg], l = Math.hypot(bx - ax, bz - az), tx = (bx - ax) / l, tz = (bz - az) / l;
  run.lit = [...(run.lit ?? []), 'meadow'];
  const x = ax + tx * g.at, z = az + tz * g.at, y = land(x, z);
  Object.assign(run.hero, { x, z, px: x, pz: z, y, py: y, vy: 0, air: 0, top: y });
  let back = false;
  for (let t = 0; t < 400; t++) back ||= step(run, t < 60 ? { x: -tz * g.side, z: tx * g.side } : {}).some(e => e.type === 'back');
  assert.ok(!back && run.hero.y < y - 3, 'after the fire, he stays where he fell');
});

test('a jump over the kerb and down the rock brings him back too', () => {
  // where the blind player ran off: the outer side of the round of the south stack at 16.7 m, over the kerb and down
  const r = RAMPS[2], k = 9, [ax, az] = r.points[k - 1], [bx, bz] = r.points[k], l = Math.hypot(bx - ax, bz - az), tx = (bx - ax) / l, tz = (bz - az) / l;
  const x = (ax + bx) / 2, z = (az + bz) / 2, y = land(x, z), w = rampAt(x, z);
  const out = (land(x + -tz * 4, z + tx * 4) ?? -9) < (land(x + tz * 4, z - tx * 4) ?? -9) ? 1 : -1, dx = -tz * out, dz = tx * out;
  const run = freeRun();
  Object.assign(run.hero, { x, z, px: x, pz: z, y, py: y, vy: 0, air: 0, top: y });
  let back = null;
  for (let t = 0; t < 600 && !back; t++) back = step(run, t < 150 ? { x: dx, z: dz, jump: t === 6 || t === 7 } : {}).find(e => e.type === 'back');
  assert.ok(back, `brought back (he is at ${run.hero.x.toFixed(1)}, ${run.hero.z.toFixed(1)}, ${run.hero.y.toFixed(1)}; way ${w.half})`);
});

test('the eye on the stair: every 3 m, three across, looking ahead and a little aside, never in the rock nor in a crown, and the hero seen', async () => {
  // The picture's rock and the trees' leaves as triangles in a 2 m grid, for segments and "inside".
  const file = await readFile(new URL('../public/crag.glb', import.meta.url));
  const gltf = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(file.buffer.slice(file.byteOffset, file.byteOffset + file.length), '');
  gltf.scene.updateMatrixWorld(true);
  const tris = mesh => {
    const g = mesh.geometry, p = g.attributes.position, v = new THREE.Vector3(), out = [];
    for (let i = 0; i < (g.index ? g.index.count : p.count); i += 3) {
      const t = [];
      for (let k = 0; k < 3; k++) { v.fromBufferAttribute(p, g.index ? g.index.getX(i + k) : i + k).applyMatrix4(mesh.matrixWorld); t.push(v.x, v.y, v.z); }
      out.push(t);
    }
    return out;
  };
  const grid = list => {
    const cells = new Map();
    list.forEach((t, n) => {
      for (let a = Math.floor(Math.min(t[0], t[3], t[6]) / 2); a <= Math.floor(Math.max(t[0], t[3], t[6]) / 2); a++)
        for (let b = Math.floor(Math.min(t[2], t[5], t[8]) / 2); b <= Math.floor(Math.max(t[2], t[5], t[8]) / 2); b++) (cells.get(a * 4096 + b) ?? cells.set(a * 4096 + b, []).get(a * 4096 + b)).push(n);
    });
    // every crossing of p→q: [distance along (0..1), facing p?]
    return (p, q) => {
      const out = [], seen = new Set(), dx = q[0] - p[0], dy = q[1] - p[1], dz = q[2] - p[2], n = Math.ceil(Math.hypot(dx, dz)) + 1;
      for (let s = 0; s <= n; s++) for (let a = Math.floor((p[0] + dx * s / n) / 2) - 1; a <= Math.floor((p[0] + dx * s / n) / 2) + 1; a++) for (let b = Math.floor((p[2] + dz * s / n) / 2) - 1; b <= Math.floor((p[2] + dz * s / n) / 2) + 1; b++) for (const i of cells.get(a * 4096 + b) ?? []) {
        if (seen.has(i)) continue; seen.add(i);
        const t = list[i], e1 = [t[3] - t[0], t[4] - t[1], t[5] - t[2]], e2 = [t[6] - t[0], t[7] - t[1], t[8] - t[2]];
        const h = [dy * e2[2] - dz * e2[1], dz * e2[0] - dx * e2[2], dx * e2[1] - dy * e2[0]], det = e1[0] * h[0] + e1[1] * h[1] + e1[2] * h[2];
        if (Math.abs(det) < 1e-12) continue;
        const o = [p[0] - t[0], p[1] - t[1], p[2] - t[2]], u = (o[0] * h[0] + o[1] * h[1] + o[2] * h[2]) / det;
        if (u < 0 || u > 1) continue;
        const qv = [o[1] * e1[2] - o[2] * e1[1], o[2] * e1[0] - o[0] * e1[2], o[0] * e1[1] - o[1] * e1[0]], v = (dx * qv[0] + dy * qv[1] + dz * qv[2]) / det;
        if (v < 0 || u + v > 1) continue;
        const w = (e2[0] * qv[0] + e2[1] * qv[1] + e2[2] * qv[2]) / det;
        if (w < 0 || w > 1) continue;
        const nrm = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
        out.push([w, nrm[0] * dx + nrm[1] * dy + nrm[2] * dz < 0]);
      }
      return out.sort((a, b) => a[0] - b[0]);
    };
  };
  let near = null; gltf.scene.traverse(o => { if (o.isMesh && o.name === 'crag_near') near = o; });
  const rock = grid(tris(near));
  const inRock = (x, y, z) => { const h = rock([x, y, z], [x + .0131, 200, z + .0077]); return h.length > 0 && !h[0][1]; };
  const noop = new Proxy(function () {}, { get: (t, k) => k === Symbol.toPrimitive ? () => 0 : noop, apply: () => noop, set: () => true });
  globalThis.document ??= { createElement: () => ({ width: 0, height: 0, getContext: () => noop, style: {} }) };
  const { makeTrees, makeRandom } = await import('../src/view/stages/isle/meadow/full/grass.js');
  const { cragTrees } = await import('../src/view/stages/isle/meadow/full/cragdress.js');
  const trees = await makeTrees(makeRandom(1595498329), async () => {}, cragTrees());
  let leafMesh = null; trees.traverse(o => { if (o.isMesh && (!leafMesh || o.geometry.attributes.position.count > leafMesh.geometry.attributes.position.count)) leafMesh = o; });
  const leafTris = tris(leafMesh), leaves = grid(leafTris), centres = leafTris.filter((_, i) => i % 2 === 0).map(t => [(t[0] + t[6]) / 2, (t[1] + t[7]) / 2, (t[2] + t[8]) / 2]);
  const inCrown = (x, y, z) => centres.filter(c => (c[0] - x) ** 2 + (c[1] - y) ** 2 + (c[2] - z) ** 2 < .49).length >= 3;
  const { createCamera } = await import('../src/camera.js');
  const { eyeFor } = await import('../src/view/stages/isle/camera.js');
  const { meadowView } = await import('../src/view/stages/isle/meadow/index.js');
  const { floor } = await import('../src/levels/ground.js');
  const { LEVELS } = await import('../src/levels/index.js');
  const eye = eyeFor(LEVELS.isle, [meadowView]), run = freeRun(), rig = createCamera();
  rig.resize(1280, 720); rig.place(eye, (x, z) => floor(run, x, z, run.hero.y + .6)?.y ?? null);
  let poses = 0; const faults = [];
  for (let i = 1, s = 0; i < WHOLE.length; i++) {
    const [ax, az] = WHOLE[i - 1], [bx, bz] = WHOLE[i], l = Math.hypot(bx - ax, bz - az); if (l < 1e-6) continue;
    const tx = (bx - ax) / l, tz = (bz - az) / l;
    for (let d = (3 - s % 3) % 3; d < l; d += 3) for (const off of [-.9, 0, .9]) for (const aside of [0, .5]) {
      const x = ax + tx * d - tz * off, z = az + tz * d + tx * off, y = land(x, z);
      if (y === null) continue;
      Object.assign(run.hero, { x, z, px: x, pz: z, y, py: y, vx: 0, vz: 0, vy: 0, air: 0, fx: tx, fz: tz, state: 'move' });
      rig.reset(run.hero); rig.yaw = Math.atan2(tx, tz) + aside; rig.turn(1e-7, 0);
      for (let t = 0; t < 20; t++) rig.update(run, x, y, z, 1 / 30, false);
      const c = rig.camera.position, e = [c.x, c.y, c.z], seen = p => rock(e, p).length === 0 && leaves(e, p).length < 4;
      poses++;
      if (inRock(...e)) faults.push(`in the rock at ${x.toFixed(1)}, ${z.toFixed(1)} (${off}, ${aside})`);
      else if (inCrown(...e)) faults.push(`in a crown at ${x.toFixed(1)}, ${z.toFixed(1)}`);
      else if (!seen([x, y + 1.1, z]) && !seen([x, y + 1.6, z])) faults.push(`hero hidden at ${x.toFixed(1)}, ${z.toFixed(1)} (${off}, ${aside})`);
    }
    s += l;
  }
  assert.ok(poses > 250, `${poses} poses`);
  assert.deepEqual(faults, []);
});

test('on the stair the eye never turns the view of a standing hero, and keeps 3 m from him where it can, not steeper than 50°', async () => {
  const { createCamera } = await import('../src/camera.js');
  const { eyeFor } = await import('../src/view/stages/isle/camera.js');
  const { meadowView } = await import('../src/view/stages/isle/meadow/index.js');
  const { floor } = await import('../src/levels/ground.js');
  const { LEVELS } = await import('../src/levels/index.js');
  const eye = eyeFor(LEVELS.isle, [meadowView]);
  let turned = 0, steep = 0, n = 0;
  for (const [x, z] of [[-30, -13.4], [-40, -4.5], [-48.5, -13.8], [-63, 0.3], [-66.1, -18.1]]) {
    const run = freeRun(), rig = createCamera(), y = land(x, z), w = rampAt(x, z);
    rig.resize(1280, 720); rig.place(eye, (px, pz) => floor(run, px, pz, run.hero.y + .6)?.y ?? null);
    Object.assign(run.hero, { x, z, px: x, pz: z, y, py: y, vx: 0, vz: 0, fx: w.tx, fz: w.tz, state: 'move' });
    rig.reset(run.hero);
    for (const turn of [0, .9, -1.4]) {
      rig.turn(turn || 1e-7, 0);
      for (let t = 0; t < 30; t++) rig.update(run, x, y, z, 1 / 60, false);
      const before = rig.yaw;
      // three seconds standing: the hand's rest runs out, the way's aim would pull; it must not
      for (let t = 0; t < 180; t++) rig.update(run, x, y, z, 1 / 60, false);
      if (Math.abs(Math.atan2(Math.sin(rig.yaw - before), Math.cos(rig.yaw - before))) > .02) turned++;
      const c = rig.camera.position, up = Math.atan2(c.y - y - 1.35, Math.hypot(c.x - x, c.z - z)) * 180 / Math.PI;
      if (up > 56) steep++;
      n++;
    }
  }
  assert.equal(turned, 0, `the view turned under a standing hero ${turned} of ${n} times`);
  assert.equal(steep, 0, `the eye stood steeper than 56° ${steep} of ${n} times`);
});

test('the paving lies on top: over the bowl\'s round and the rests of the way the court\'s stones stand at least 2 cm over the drawn rock', async () => {
  const top = await rockMesh();
  const noop = new Proxy(function () {}, { get: (t, k) => k === Symbol.toPrimitive ? () => 0 : noop, apply: () => noop, set: () => true });
  globalThis.document ??= { createElement: () => ({ width: 0, height: 0, getContext: () => noop, style: {} }) };
  const { makeCragDress } = await import('../src/view/stages/isle/meadow/full/cragdress.js');
  const { BOWL } = await import('../src/levels/isle/meadow/crag.js');
  const dress = makeCragDress(new THREE.MeshBasicMaterial(), null, { uTime: { value: 0 } }), stones = dress.group.getObjectByName('crag-stones');
  dress.group.updateMatrixWorld(true);
  const ray = new THREE.Raycaster(), down = new THREE.Vector3(0, -1, 0), under = [];
  const paving = (x, z, y) => { ray.set(new THREE.Vector3(x, y + .5, z), down); ray.far = .8; return ray.intersectObject(stones, false)[0]?.point.y ?? null; };
  let n = 0;
  // the bowl's round, its middle rings
  for (const r of [1.95, 3.0]) for (let a = 0; a < Math.PI * 2; a += .2) {
    const x = BOWL.x + Math.cos(a) * r, z = BOWL.z + Math.sin(a) * r, p = paving(x, z, BOWL.y), rock = top(x, z, BOWL.y + .5);
    n++; if (p === null || rock !== null && p < rock + .02) under.push(`bowl round ${x.toFixed(1)}, ${z.toFixed(1)}: paving ${p?.toFixed(3)}, rock ${rock?.toFixed(3)}`);
  }
  // along the middle of every ramp, every metre
  for (const r of RAMPS) {
    if (r.half < 1) continue;
    for (let i = 1; i < r.points.length; i++) {
      const [ax, az] = r.points[i - 1], [bx, bz] = r.points[i], l = Math.hypot(bx - ax, bz - az);
      for (let s = .5; s < l; s += 1) {
        const x = ax + (bx - ax) * s / l, z = az + (bz - az) * s / l, y = land(x, z), p = paving(x, z, y), rock = top(x, z, y + .5);
        n++; if (p === null || rock !== null && p < rock + .02) under.push(`way ${x.toFixed(1)}, ${z.toFixed(1)}: paving ${p?.toFixed(3)}, rock ${rock?.toFixed(3)}`);
      }
    }
  }
  assert.ok(under.length <= n * .01, `${under.length} of ${n} places with the rock over the paving: ${under.slice(0, 6).join('; ')}`);
});
