import { Box3, BufferAttribute, Frustum, Matrix4, Vector3 } from 'three';

// The two always-visible silhouettes need their strips from the first frame.
export function stripDraw(mesh) {
  for (const _ of prepareStrips(mesh, 'x')) {}
}

// Keep drawing the original surface until both passes are done. Yield to the
// isle's frame budget every 1024 triangles, including inside a large bin.
export function* prepareStrips(mesh, axis, cross = 0) {
  const g = mesh.geometry, p = g.attributes.position, original = g.index;
  const indices = original?.array, n = indices?.length ?? p.count;
  if (g.groups.length || g.drawRange.start || g.drawRange.count < n) return;
  const at = i => indices ? indices[i] : i;
  const along = axis === 'z' ? i => p.getZ(i) : i => p.getX(i);
  const across = axis === 'z' ? i => p.getX(i) : i => p.getZ(i);
  const bins = new Map(), point = new Vector3();
  for (let i = 0; i < n; i += 3) {
    if (i && i % 3072 === 0) yield;
    const a = at(i), b = at(i + 1), c = at(i + 2);
    const row = Math.floor((along(a) + along(b) + along(c)) / (3 * 8));
    const column = cross ? Math.floor((across(a) + across(b) + across(c)) / (3 * cross)) : 0;
    const key = cross ? row + ':' + column : row;
    let bin = bins.get(key);
    if (!bin) bins.set(key, bin = { box: new Box3(), first: [], row, column });
    bin.first.push(i);
    // Include even the far corners of triangles crossing a cell boundary.
    for (let j = i; j < i + 3; j++) bin.box.expandByPoint(point.fromBufferAttribute(p, at(j)));
  }
  const order = indices ? new indices.constructor(n) : new Uint32Array(n), strips = [];
  let end = 0;
  for (const bin of [...bins.values()].sort((a, b) => a.row - b.row || a.column - b.column)) {
    const start = end;
    for (const i of bin.first) {
      if (end && end % 3072 === 0) yield;
      order[end++] = at(i);
      order[end++] = at(i + 1);
      order[end++] = at(i + 2);
    }
    strips.push({ box: bin.box.expandByScalar(.5), start, end });
  }

  // Only the colour/depth draw uses this index. Shadows, eye grids and rays
  // keep the original faces. A partial range also refers to the original order.
  const index = new BufferAttribute(order, 1), clip = new Matrix4(), eye = new Frustum();
  let count;
  mesh.onBeforeRender = (_renderer, _scene, camera) => {
    if (g.drawRange.start || g.drawRange.count < n) return;
    count = g.drawRange.count;
    clip.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse).multiply(mesh.matrixWorld);
    eye.setFromProjectionMatrix(clip);
    let first = 0, last = strips.length - 1;
    while (first <= last && !eye.intersectsBox(strips[first].box)) first++;
    while (last > first && !eye.intersectsBox(strips[last].box)) last--;
    g.setIndex(index);
    if (first > last) g.setDrawRange(0, 0);
    else g.setDrawRange(strips[first].start, strips[last].end - strips[first].start);
  };
  mesh.onAfterRender = () => {
    if (g.index !== index) return;
    g.setIndex(original);
    g.setDrawRange(0, count);
  };

  // WebGLGeometries releases only the attached index and attributes. On an
  // indexed mesh both element buffers can be resident after the first draw.
  const dispose = g.dispose;
  g.dispose = () => {
    if (original) g.setAttribute('_stripDispose', index);
    else g.setIndex(index);
    try { dispose.call(g); } finally {
      if (original) g.deleteAttribute('_stripDispose');
      else g.setIndex(null);
      g.dispose = dispose;
    }
  };
}
