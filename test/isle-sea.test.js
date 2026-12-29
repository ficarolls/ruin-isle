import test from 'node:test';
import assert from 'node:assert/strict';
import { seaGeometry } from '../src/view/stages/isle/shapes.js';
import { seaGrid } from '../src/view/stages/isle/shore/water.js';

test('the isle sea has no corner where many triangles meet (a software rasteriser draws such a fan as a seam)', () => {
  const g = seaGeometry(), index = g.index.array, count = new Map();
  for (const i of index) count.set(i, (count.get(i) ?? 0) + 1);
  assert.ok(Math.max(...count.values()) <= 6, `most triangles at one corner: ${Math.max(...count.values())}`);
  g.computeBoundingBox();
  assert.ok(g.boundingBox.max.x - g.boundingBox.min.x >= 2000, 'reaches the horizon haze');
});

for (const cell of [4, 10]) test(`the tidal band meets the open sea edge to edge at ${cell} m`, () => {
  const g = seaGrid(cell), p = g.attributes.position, index = g.index.array, half = 1200;
  const edges = new Map();
  let area = 0;
  for (let i = 0; i < index.length; i += 3) {
    const a = index[i], b = index[i + 1], c = index[i + 2];
    const twice = (p.getZ(b) - p.getZ(a)) * (p.getX(c) - p.getX(a)) - (p.getX(b) - p.getX(a)) * (p.getZ(c) - p.getZ(a));
    assert.ok(twice > 0, 'every triangle faces up and has area');
    area += twice / 2;
    for (const [u, v] of [[a, b], [b, c], [c, a]]) {
      const key = Math.min(u, v) * p.count + Math.max(u, v);
      if (!edges.has(key)) edges.set(key, []);
      edges.get(key).push(u < v ? 1 : -1);
    }
  }
  assert.ok(Math.abs(area - (2 * half) ** 2) < .01);
  for (const [key, directions] of edges) {
    const a = Math.floor(key / p.count), b = key % p.count;
    const rim = (x, y) => x === y && Math.abs(x) === half;
    if (rim(p.getX(a), p.getX(b)) || rim(p.getZ(a), p.getZ(b))) assert.equal(directions.length, 1);
    else {
      assert.equal(directions.length, 2, `unpaired sea edge at ${p.getX(a)}, ${p.getZ(a)}`);
      assert.equal(directions[0], -directions[1]);
    }
  }
  g.dispose();
});
