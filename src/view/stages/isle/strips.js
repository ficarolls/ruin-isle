import { Box3, BufferAttribute, Frustum, Matrix4, Vector3 } from 'three';

// A single draw for the visible span of a large, static sheet. Sort whole triangles
// into eight-metre strips, keeping split normals and colours on their own vertices.
// The box includes even the far corners of triangles crossing a strip boundary.
export function stripDraw(mesh) {
  const g = mesh.geometry, p = g.attributes.position;
  if (g.index || g.groups.length || g.drawRange.start || g.drawRange.count < p.count) return;
  const bins = new Map(), point = new Vector3();
  for (let i = 0; i < p.count; i += 3) {
    const x = Math.floor((p.getX(i) + p.getX(i + 1) + p.getX(i + 2)) / (3 * 8));
    let bin = bins.get(x);
    if (!bin) bins.set(x, bin = { box: new Box3(), first: [], x });
    bin.first.push(i);
    for (let j = i; j < i + 3; j++) bin.box.expandByPoint(point.fromBufferAttribute(p, j));
  }
  const order = new Uint32Array(p.count), strips = [];
  let end = 0;
  for (const bin of [...bins.values()].sort((a, b) => a.x - b.x)) {
    const start = end;
    for (const i of bin.first) {
      order[end++] = i;
      order[end++] = i + 1;
      order[end++] = i + 2;
    }
    strips.push({ box: bin.box.expandByScalar(.5), start, end });
  }

  // Only the colour/depth draw uses the index. Shadow passes (including the
  // first frame before the twin arrives), eye grids and raycasts see the original.
  const index = new BufferAttribute(order, 1), clip = new Matrix4(), eye = new Frustum();
  const count = g.drawRange.count;
  mesh.onBeforeRender = (_renderer, _scene, camera) => {
    clip.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse).multiply(mesh.matrixWorld);
    eye.setFromProjectionMatrix(clip);
    let first = 0, last = 0;
    for (const strip of strips) if (eye.intersectsBox(strip.box)) {
      if (!last) first = strip.start;
      last = strip.end;
    }
    g.setIndex(index);
    g.setDrawRange(first, last - first);
  };
  mesh.onAfterRender = () => {
    g.setIndex(null);
    g.setDrawRange(0, count);
  };

  // WebGLGeometries releases only the index attached during the dispose event.
  const dispose = g.dispose;
  g.dispose = () => {
    g.setIndex(index);
    try { dispose.call(g); } finally { g.setIndex(null); }
  };
}
