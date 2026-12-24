import assert from 'node:assert/strict';
import test from 'node:test';
import { readFile } from 'node:fs/promises';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { choose, step } from '../src/sim.js';
import { FIGHTS } from '../src/lab/fights.js';
import { BOTS, newMemory } from '../src/lab/bots.js';
import { GUARDIAN } from '../src/levels/vigil/land.js';
import { makeColossus } from '../src/view/colossus.js';

// Every stone the guardian breaks into stays the size of the plate it came from: no stray point far out, no long
// sliver across the square. Checked on the chunk file itself and on every shed, fallen and broken piece in play.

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

test('every chunk of the chunk file lies inside its piece and has no edge longer than the piece', async () => {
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
    assert.ok(chunked > 20 && ended, `the fight broke stone (${chunked} pictures with chunks) and reached the end`);
  });
}
