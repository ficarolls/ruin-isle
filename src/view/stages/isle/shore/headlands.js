import * as THREE from 'three';
import { BOUNDS, CROWN, GRID, GUT, TRENCH, land } from '../../../../levels/isle/shore/land.js';

// The ledges are part of the shore mesh. Keep their feet on the rock side
// of the last walkable grid cell, and the offshore stacks beyond the reef.
export function strandRock(facets, distant = false) {
  const faces = [], colours = [];
  const face = (a, b, c, tint) => { faces.push([a, b, c]); colours.push(tint); };
  const stack = (x, z, rx, rz, base, top, drift = 0, lean = 0) => {
    if (distant && top < 0) return;
    const seed = x * 5.7 + z * 3.1, n = 9, rim = [];
    for (let i = 0; i < n; i++) {
      const a = i * Math.PI * 2 / n + .19 * Math.sin(seed + i);
      const r = .92 + .08 * Math.cos(i * 3.5 + seed);
      rim.push([Math.cos(a) * rx * r, Math.sin(i * 4.1 + seed) * .06, Math.sin(a) * rz * r]);
    }
    const stone = [.21, .19, .23], height = top - base;
    let lower;
    const layers = [[0, 1, .53], [.58, .95, .8], [.76, .83, .58], [.81, .91, 1], [.95, .84, 1.2], [1, .64, 1.35]];
    // The cap can overhang the face, but leave headroom at the sand.
    if (lean) layers.splice(1, 0, [2.25 / height, .98, .63]);
    for (const [h, span, tone] of layers) {
      // Retain the exact rim and cap, omit the narrow bands below them.
      if (distant && h > 0 && h < .95) continue;
      const row = rim.map(([dx, dy, dz]) => {
        const y = base + height * (h + dy) + dx * .11;
        const edge = z + dz * span + lean * Math.min(1, h * 2);
        if (!lean) return [x + dx * span + h * drift, y, edge];
        const along = THREE.MathUtils.clamp(x + dx * span + h * drift, CROWN.x0, CROWN.x1);
        if (h < .58) return [along, base + height * h, Math.max(CROWN.z0 - .47, edge)];
        return [along, Math.max(base + 2.3, y), Math.max(CROWN.z0 - 1.62, edge)];
      });
      if (lower) for (let i = 0; i < n; i++) {
        const j = (i + 1) % n, tint = stone.map(t => t * tone * (.96 + .15 * Math.cos(seed + i * 4.)));
        face(lower[i], row[i], lower[j], tint);
        face(lower[j], row[i], row[j], tint);
      }
      lower = row;
    }
    for (let i = 0; i < n; i++) face(lower[i], [x + drift, top + .18, z + lean], lower[(i + 1) % n], [.32, .32, .26]);
  };
  // A stepped silhouette under the far temple. Leave the light over the
  // Dawn's hole and the western stretch of the horizon clear.
  for (const ridge of [[36, -486, 19, 12, -14, 14, -2], [24, -481, 12, 9, -12, 10], [53, -483, 13, 9, -12, 8, 2],
    [12, -478, 9, 6, -12, 4], [47, -475, 10, 5, -12, 6], [58, -471, 7, 6, -12, 8], [68, -467, 9, 6, -12, 13]]) stack(...ridge);
  // Break the straight edge of the headland and the plumb joint at the Crown.
  for (let i = 0; i < 10; i++) {
    const z = -457 + i * 3.8, radius = 2.8 + Math.sin(i * 1.7);
    stack(TRENCH.x1 + radius, z, radius, 4.2, -10, 18 + 4 * Math.cos(i * 1.56), .5);
  }
  for (let i = 0; i < 7; i++) {
    const x = CROWN.x0 + 1.95 + i * 2.67;
    stack(x, CROWN.z0 + 1.5, 2.2, 1.96, TRENCH.y, 8 + 6 * Math.cos(i * 2.15), .36, -1.17);
    stack(x + .4, CROWN.z0 + 1.2, 2.1, 1.63, TRENCH.y, -3.4 + .8 * Math.cos(i * 4.3), -.32, -.74);
  }
  // Exposed bands of shale below the far lip of the Gut. Leave the
  // landing under the bow and the stumps of the old crossing open.
  for (const [x, width, drop] of [[-52,5,.88],[-46,3,.3],[-38,4,.42],[-35,2,1.4],[-29,5,.08],
    [-23,3,.35],[-20,1.5,1.65],[-5,3,.93],[0,4.4,.17],[6,3.2,.72],[13,5.2,.15],[18,2.8,1.33]]) {
    // The final cell plunges all the way to the seabed at z0.
    const rim = GUT.z0 - GRID.step;
    stack(x, rim + 1.52, width, 1.48, GUT.y, land(x, rim) - drop, .45);
  }
  // Cliffs flanking the exposed bay. Recessed steps leave the mast and
  // the door to the hall clear on the western side.
  for (const side of [-1, 1]) for (let i = 0; i < 13; i++) {
    const z = -462 + i * 10, r = 6 + 2.5 * Math.sin(i * 2.3);
    stack(side * (150 + r), z, r, 8, -14, 21 + 5 * Math.sin(i * 1.28), side);
    if (z + 14 <= BOUNDS.z1) stack(side * (159 + r), z + 4, 11, 10, 10, 28 + 7 * Math.cos(i * .66), side * 2);
  }
  const g = facets(faces, colours);
  g.setAttribute('_pond', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count).fill(-99), 1));
  return g;
}
