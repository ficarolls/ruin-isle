// The lighter triangle list a body throws its shadow with (src/view/shadows.js, in src/view/shadow-worker.js).
// meshoptimizer's simplifier (MIT) works on the index list only and keeps every vertex, so skinning, morphs and the
// model files stay as they are.
import { MeshoptSimplifier } from 'meshoptimizer/simplifier';

/**
 * `share` of the triangles of `indices` over `positions` (xyz), at most `error` of the body's size from it. `keys`, if
 * given, holds a value per vertex that must not be welded across (the Watcher's `_piece`: his depth material hides a
 * broken place by it, so a triangle joining two places would leave stray holes in his shadow).
 */
export async function lighter(positions, indices, share, error, keys = null) {
  await MeshoptSimplifier.ready;
  // Vertices split at a seam of colour or texture stand in one place: welded by position first, so a seam is no
  // border to the simplifier. Each welded index still names a vertex of the same buffer. Vertices whose keys differ
  // stay apart: their parts stay apart, and no triangle can join them.
  const remap = MeshoptSimplifier.generatePositionRemap(positions, 3), welded = new Uint32Array(indices.length);
  if (keys) {
    const first = new Map();
    for (let v = 0; v < remap.length; v++) {
      const name = `${remap[v]} ${keys[v]}`;
      if (!first.has(name)) first.set(name, v);
      remap[v] = first.get(name);
    }
  }
  for (let i = 0; i < indices.length; i++) welded[i] = remap[indices[i]];
  const target = Math.max(3, Math.floor(indices.length * share / 3) * 3);
  // A mesh drawn without shared vertices (one per triangle corner) welds to a small part of its vertices: the
  // simplifier is told so, or it leaves such a mesh as it was.
  const used = new Set(welded).size, sparse = used < remap.length / 2;
  const [list, reached] = MeshoptSimplifier.simplify(welded, positions, 3, target, error, sparse ? ['Sparse'] : []);
  return { indices: list, error: reached };
}
