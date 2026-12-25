import assert from 'node:assert/strict';
import test from 'node:test';
import { readFile } from 'node:fs/promises';
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { choose, createRun, step } from '../src/sim.js';
import { collapse, END, newParts } from '../src/colossus.js';
import { createCamera } from '../src/camera.js';
import { camera as vigilCamera, vigilShot } from '../src/view/stages/vigil/camera.js';
import { FIGHTS } from '../src/lab/fights.js';
import { BOTS, newMemory } from '../src/lab/bots.js';
import { GUARDIAN, ground } from '../src/levels/vigil/land.js';
import { makeColossus } from '../src/view/colossus.js';

// Every stone the guardian breaks into stays the size of the plate it came from: no stray point far out, no long
// sliver across the square. Checked on the chunk file itself and on every shed, fallen and broken piece in play.

// The shipped body is ONE skinned statue (public/guardian-body.glb has _CAV): the plate tests below that measure rigid
// plates leaving the body, raw cores under them, or the plate chunk file against the plates, wait for the great breaks
// and the baked end (openspec last-keeper, whole guardian steps b to d), which replace them.
const WHOLE = (() => {
  const file = readFileSync(new URL('../public/guardian-body.glb', import.meta.url));
  const json = JSON.parse(file.toString('utf8', 20, 20 + file.readUInt32LE(12)));
  return json.meshes.some(mesh => mesh.primitives.some(p => p.attributes._CAV !== undefined));
})();
const PLATES = WHOLE && 'plates only: the whole statue keeps his shape (whole guardian, steps b to d)';

async function loadRig(name) {
  const file = await readFile(new URL('../public/' + name + '.glb', import.meta.url)), size = file.readUInt32LE(12);
  const json = JSON.parse(file.toString('utf8', 20, size + 20));
  delete json.images; delete json.textures; delete json.samplers;
  json.materials = json.materials?.map(({ name }) => ({ name }));
  let body = JSON.stringify(json);
  body += ' '.repeat((4 - Buffer.byteLength(body) % 4) % 4);
  const bytes = Buffer.concat([file.subarray(0, 20), Buffer.from(body), file.subarray(20 + size)]);
  bytes.writeUInt32LE(bytes.length, 8);
  bytes.writeUInt32LE(Buffer.byteLength(body), 12);
  return new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength), '');
}

async function viewWithChunks() {
  const view = makeColossus(await loadRig('guardian-body'));
  await view.upgradeChunks(() => loadRig('guardian-chunks'));
  assert.ok(view.chunks, 'the chunks are loaded');
  return view;
}

const MARGIN = .15;
const p = new THREE.Vector3(), q = new THREE.Vector3(), scale = new THREE.Vector3();

test('every chunk of the chunk file lies inside its piece and has no edge longer than the piece', { skip: PLATES }, async () => {
  const view = await viewWithChunks(), bad = [];
  for (const entry of view.chunks.entries) {
    const { bone, box } = view.pieceBounds.get(entry.piece_index);
    // The box is in the bone's own units; the margin is in metres.
    const margin = MARGIN / bone.getWorldScale(scale).x, room = box.clone().expandByScalar(margin), diagonal = box.getSize(q).length();
    let outside = 0, far = 0, longest = 0;
    const points = entry.points;
    for (let i = 0; i < points.length; i += 3) {
      p.fromArray(points, i);
      if (!room.containsPoint(p)) { outside++; far = Math.max(far, room.distanceToPoint(p)); }
    }
    // The chunk's geometry is a plain triangle list: three points a triangle.
    for (let t = 0; t < points.length; t += 9) for (const [a, b] of [[0, 3], [3, 6], [6, 0]]) {
      longest = Math.max(longest, p.fromArray(points, t + a).distanceTo(q.fromArray(points, t + b)));
    }
    if (outside || longest > diagonal) bad.push(`${entry.node.name}: ${outside} points outside (up to ${far.toFixed(2)} past the margin), longest edge ${longest.toFixed(2)} of ${diagonal.toFixed(2)}`);
  }
  assert.deepEqual(bad, []);
});

function checkPieces(view, where) {
  const bad = [];
  // The real chunks, in the world: each triangle's corners near its own chunk's middle, no edge longer than its piece.
  const chunks = view.chunks, mesh = chunks.mesh;
  if (mesh.visible) {
    const positions = mesh.geometry.attributes.position, index = mesh.geometry.index, count = mesh.geometry.drawRange.count;
    const owner = new Map();
    for (const entry of chunks.entries) owner.set(entry.offset, entry);
    const starts = [...owner.keys()].sort((a, b) => a - b);
    const entryOf = v => { let lo = 0, hi = starts.length - 1; while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (starts[mid] <= v) lo = mid; else hi = mid - 1; } return owner.get(starts[lo]); };
    const reported = new Set();
    for (let t = 0; t < count; t += 3) {
      const entry = entryOf(index.getX(t));
      if (reported.has(entry)) continue;
      const { bone, box } = view.pieceBounds.get(entry.piece_index);
      const limit = box.getSize(q).length() * bone.getWorldScale(scale).x * 1.1;
      for (let k = 0; k < 3; k++) {
        const a = index.getX(t + k), b = index.getX(t + (k + 1) % 3);
        p.fromBufferAttribute(positions, a);
        const edge = p.distanceTo(q.fromBufferAttribute(positions, b)), off = p.distanceTo(entry.position);
        if (edge > limit || off > limit) {
          bad.push(`${where}: ${entry.node.name} edge ${edge.toFixed(2)}, ${off.toFixed(2)} from its middle, limit ${limit.toFixed(2)}`);
          reported.add(entry);
          break;
        }
      }
    }
  }
  // The shed mantle, the fallen arms and the broken pieces drawn whole: in their own space against their pieces' boxes.
  for (const piece of view.world.children) {
    if (!piece.visible || !/^Guardian (shed mantle|fallen arm|fallen right arm|broken piece \d+)$/.test(piece.name)) continue;
    const boxes = piece.userData.pieceBounds, positions = piece.geometry.attributes.position, color = piece.geometry.attributes.color;
    const index = piece.geometry.index;
    let worst = null;
    for (let t = 0; t < index.count && !worst; t += 3) {
      const id = Math.round(color.getW(index.getX(t)) * 32), box = boxes.get(id);
      if (!box) continue;
      const limit = box.getSize(q).length() * 1.1, middle = box.getCenter(new THREE.Vector3());
      for (let k = 0; k < 3; k++) {
        p.fromBufferAttribute(positions, index.getX(t + k));
        const edge = p.distanceTo(q.fromBufferAttribute(positions, index.getX(t + (k + 1) % 3))), off = p.distanceTo(middle);
        if (edge > limit || off > limit) { worst = `${where}: ${piece.name} (piece ${id}) edge ${edge.toFixed(2)}, ${off.toFixed(2)} from its middle, limit ${limit.toFixed(2)}`; break; }
      }
    }
    if (worst) bad.push(worst);
  }
  return bad;
}

for (const seed of [3, 7]) {
  test(`in a played guardian fight (clumsy, seed ${seed}) no shed or broken stone has a stray point or a long edge`, async () => {
    const view = await viewWithChunks(), run = FIGHTS.colossus.setup({ seed }), memory = newMemory(seed), bad = [];
    let chunked = 0, ended = false;
    for (let i = 0; i < 60 * 60 * 8 && run.stepName === 'colossus' && run.status !== 'down'; i++) {
      const input = BOTS.clumsy(run, memory);
      if (run.status === 'choosing') { choose(run, input.choose); continue; }
      step(run, input);
      const e = run.enemies.find(enemy => enemy.type === 'colossus');
      if (!e || i % 2) continue;
      view.group.position.set(e.x, GUARDIAN.y, e.z);
      view.group.rotation.y = Math.atan2(e.fx, e.fz);
      view.update(e, 2 / 60, e.stateTick, run);
      if (i % 6) continue;
      if (view.chunks.mesh.visible) chunked++;
      if (e.state === 'finish') ended = true;
      bad.push(...checkPieces(view, `tick ${run.tick} ${e.state} ${e.stateTick}`));
      if (bad.length > 12) break;
    }
    assert.deepEqual(bad, []);
    // The whole statue throws no chunks: he breaks into his own parts where he lies (whole guardian, step c).
    assert.ok((view.whole || chunked > 20) && ended, `the fight broke stone (${chunked} pictures with chunks) and reached the end`);
  });
}

// The end's break holds the silhouette: on the first tick of each wave of the fall every part of him is still there, in
// the same place (the raw stone under broken plates included, the stump of a lost arm, the stones held in light), and
// only then falls. Measured as the share of a 320 x 180 picture from the end's low eye that his stone covers.
const W = 320, H = 180;
function coverage(view, camera) {
  const seen = new Uint8Array(W * H), v = new THREE.Vector3(), m = new THREE.Matrix4(), at = [];
  camera.updateMatrixWorld(true);
  const project = (x, y, z) => { v.set(x, y, z).project(camera); return v.z > 1 || v.z < -1 ? null : [(v.x + 1) * W / 2, (1 - v.y) * H / 2]; };
  function triangle(a, b, c) {
    if (!a || !b || !c) return;
    const area = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
    if (Math.abs(area) < 1e-9) return;
    const x0 = Math.max(0, Math.floor(Math.min(a[0], b[0], c[0]))), x1 = Math.min(W - 1, Math.ceil(Math.max(a[0], b[0], c[0])));
    const y0 = Math.max(0, Math.floor(Math.min(a[1], b[1], c[1]))), y1 = Math.min(H - 1, Math.ceil(Math.max(a[1], b[1], c[1])));
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const px = x + .5, py = y + .5, s = Math.sign(area);
      const w0 = ((b[0] - a[0]) * (py - a[1]) - (b[1] - a[1]) * (px - a[0])) * s;
      const w1 = ((c[0] - b[0]) * (py - b[1]) - (c[1] - b[1]) * (px - b[0])) * s;
      const w2 = ((a[0] - c[0]) * (py - c[1]) - (a[1] - c[1]) * (px - c[0])) * s;
      if (w0 >= 0 && w1 >= 0 && w2 >= 0) seen[y * W + x] = 1;
    }
  }
  for (const root of [view.group, view.world]) root.traverseVisible(mesh => {
    if (!mesh.isMesh || mesh.material.transparent || mesh.material.blending === THREE.AdditiveBlending) return;
    const g = mesh.geometry, position = g.attributes.position;
    if (!position) return;
    const start = g.drawRange.start, end = Math.min(g.drawRange.start + g.drawRange.count, g.index ? g.index.count : position.count);
    const copies = mesh.isInstancedMesh ? mesh.count : 1;
    for (let k = 0; k < copies; k++) {
      if (mesh.isInstancedMesh) mesh.getMatrixAt(k, m).premultiply(mesh.matrixWorld); else m.copy(mesh.matrixWorld);
      at.length = 0;
      for (let i = 0; i < position.count; i++) {
        v.fromBufferAttribute(position, i);
        if (mesh.isSkinnedMesh) mesh.applyBoneTransform(i, v);
        v.applyMatrix4(m);
        at.push(project(v.x, v.y, v.z));
      }
      for (let t = start; t + 2 < end; t += 3) {
        const [a, b, c] = [0, 1, 2].map(j => at[g.index ? g.index.getX(t + j) : t + j]);
        triangle(a, b, c);
      }
    }
  });
  return seen.reduce((n, x) => n + x, 0);
}

const brokenPart = (story, run, names) => {
  for (const name of names) Object.assign(story.parts[name], { stage: 'broken', hp: 0, break: { tick: run.tick - 900, fx: 0, fz: 1 } });
};
const END_STATES = [];
for (const arm of [null, 'l', 'r']) for (const shins of [false, true]) END_STATES.push({ arm, shins });

for (const { arm, shins } of END_STATES) {
  test(`the end's break holds his silhouette on each wave's first tick (${arm ? `${arm === 'l' ? 'left' : 'right'} arm lost` : 'both arms'}, shins ${shins ? 'broken' : 'whole'})`, { skip: PLATES }, async () => {
    const view = await viewWithChunks(), run = createRun({ level: 'vigil', step: 'colossus', seed: 7 }), story = run.story.guardian;
    const e = run.enemies.find(enemy => enemy.type === 'colossus');
    run.tick = 5000;
    story.parts = newParts();
    // Plates broken in the fight: raw stone shows under them.
    brokenPart(story, run, ['thigh_l', 'mantle_lower_r', 'mantle_back', arm === 'l' ? 'forearm_r' : 'forearm_l']);
    if (shins) { brokenPart(story, run, ['shin_l', 'shin_r']); story.limp = true; story.limpLeg = 'l'; }
    story.shed = true;
    if (arm) {
      brokenPart(story, run, [`forearm_${arm}`, `shoulder_${arm}`]);
      Object.assign(story, { armLost: true, armSide: arm, armAt: run.tick - 600, arm: { x: arm === 'l' ? -4 : 4, z: 3, r: 1.6, height: 1.8, yaw: 1 } });
    } else brokenPart(story, run, ['shoulder_r']);
    if (!arm) story.armLost = false;
    const [gx, gz, lx, lz] = [0, 0, 3.2, 0];
    Object.assign(e, { x: gx, z: gz, px: gx, pz: gz, fx: 1, fz: 0, state: 'finish', stateTicks: END.total, stateTick: 0 });
    Object.assign(run.hero, { x: lx, z: lz, y: 0 });
    Object.assign(story, { landing: { x: lx, y: 0, z: lz }, from: { x: lx, y: 0, z: lz }, collapse: { at: run.tick, detached: [] } });
    const rig = createCamera();
    rig.place(vigilCamera, ground.height); rig.resize(1280, 720); rig.reset(run.hero);
    const at = run.tick, lens = new THREE.PerspectiveCamera(50, 1280 / 720, .1, 200);
    const waves = new Set([228, 247, 269, 289, 303, 318]), areas = new Map(), report = [];
    for (let t = 0; t <= END.fallUntil + 2; t++) {
      e.stateTick = t; run.tick = at + t;
      collapse(run, e, []);
      if (t === END.fall - 1) {
        vigilShot(run, rig, run.hero, 1 / 60, false);
        lens.fov = rig.shot.lens; lens.position.copy(rig.shot.at); lens.lookAt(rig.shot.to); lens.updateProjectionMatrix();
      }
      view.group.position.set(e.x, GUARDIAN.y, e.z);
      view.group.rotation.y = Math.atan2(e.fx, e.fz);
      view.update(e, 1 / 60, t, run, t >= END.fall - 1 ? lens : undefined);
      if (t < END.fall - 1) continue;
      view.group.updateMatrixWorld(true); view.world.updateMatrixWorld(true);
      if (waves.has(t + 1) || waves.has(t)) areas.set(t, coverage(view, lens));
    }
    for (const t of waves) if (areas.has(t) && areas.has(t - 1)) {
      const kept = areas.get(t) / areas.get(t - 1);
      report.push(`${t}: ${areas.get(t - 1)} -> ${areas.get(t)} (${(kept * 100).toFixed(1)} %)`);
      assert.ok(kept >= .95, `tick ${t} of the finish: ${(kept * 100).toFixed(1)} % of his silhouette stays`);
    }
    console.log(`end silhouette, arm ${arm ?? 'none'}, shins ${shins ? 'broken' : 'whole'}:`, report.join(', '));
    assert.ok(areas.get(END.fall - 1) > W * H * .08, 'he fills a good part of the low eye');
    // The raw stone under the broken plates is its own stones now, on him until their piece falls.
    const stones = view.world.getObjectByName('Guardian core stones');
    assert.ok(stones, 'the core stones are built');
  });
}
