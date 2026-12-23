import test from 'node:test';
import assert from 'node:assert/strict';
import { seaGeometry } from '../src/view/stages/isle/shapes.js';

test('the isle sea has no corner where many triangles meet (a software rasteriser draws such a fan as a seam)', () => {
  const g = seaGeometry(), index = g.index.array, count = new Map();
  for (const i of index) count.set(i, (count.get(i) ?? 0) + 1);
  assert.ok(Math.max(...count.values()) <= 6, `most triangles at one corner: ${Math.max(...count.values())}`);
  g.computeBoundingBox();
  assert.ok(g.boundingBox.max.x - g.boundingBox.min.x >= 2000, 'reaches the horizon haze');
});
