// The lighter triangle list a body throws its shadow with (src/view/shadows.js, in src/view/shadow-worker.js).
// meshoptimizer's simplifier (MIT) works on the index list only and keeps every vertex, so skinning, morphs and the
// model files stay as they are.
import { MeshoptSimplifier } from 'meshoptimizer/simplifier';

/** `share` of the triangles of `indices` over `positions` (xyz), at most `error` of the body's size from it. */
export async function lighter(positions, indices, share, error) {
  await MeshoptSimplifier.ready;
  // Vertices split at a seam of colour or texture stand in one place: welded by position first, so a seam is no
  // border to the simplifier. Each welded index still names a vertex of the same buffer.
  const remap = MeshoptSimplifier.generatePositionRemap(positions, 3), welded = new Uint32Array(indices.length);
  for (let i = 0; i < indices.length; i++) welded[i] = remap[indices[i]];
  const target = Math.max(3, Math.floor(indices.length * share / 3) * 3);
  const [list, reached] = MeshoptSimplifier.simplify(welded, positions, 3, target, error, []);
  return { indices: list, error: reached };
}
