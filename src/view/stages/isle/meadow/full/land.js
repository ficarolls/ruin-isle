// The meadow of the isle as a texture: height, grass, path and shore. The old meadow's drawing (old.js) where it was,
// the new land (land.js: crag, shelf, gorge) round it; heights from what the rules stand on.
import * as THREE from 'three';
import { clamp, fbm, noise, smoothstep } from '../../../../../geometry.js';
import { COURT, FLOOR, SEA, SECRET_CHESTS, STONES, TOWER, TOWER_WAY, hole, land, onSecretStone, COLLIDERS, PLACES, walk, raycast } from '../../../../../levels/isle/meadow/old.js';
import { land as rulesLand, surface, trail } from '../../../../../levels/isle/meadow/land.js';
import { BOWL, crag, nearCrag, rampAt, rampGap, rockTop, shelves, wayNear } from '../../../../../levels/isle/meadow/crag.js';
/** The crag's own top where it stands (its meshes draw it), else nothing. */
function cragBase(x, z) {
  if (!nearCrag(x, z)) return null;
  const c = crag(x, z, false);
  if (c === null) {
    // Off the way the meadow's blades grow on the rock's own ledges near it: flat enough (under about 40 degrees), within
    // 16 m of the way.
    const r = rockTop(x, z), gap = rampGap(x, z);
    if (r === null || r < 3 || gap > 16) return null;
    const e = rockTop(x + .75, z), w = rockTop(x - .75, z), n = rockTop(x, z - .75), s = rockTop(x, z + .75);
    if ([e, w, n, s].some(q => q === null || Math.abs(q - r) > .6)) return null;
    // as dense as the meadow within 12 m of the way, thinning out beyond
    const thin = Math.sin(x * 12.9898 + z * 78.233) * 43758.5453;
    return gap < 12 || thin - Math.floor(thin) < 1 - (gap - 12) / 4 ? r : null;
  }
  // Not where the picture has no rock at that height (an overhang, a rest's disc past the edge), not on the way's
  // paving, not on the bowl's round: a blade there would stand in the air or hide the way.
  const r = rockTop(x, z);
  if (c > 3 && (r === null || Math.abs(r - c) > .15 || rampAt(x, z) || Math.hypot(x - BOWL.x, z - BOWL.z) < 4.6)) return null;
  return c;
}
/**
 * The crag's top for the meadow's picture (its blades and grass): only where the texels round it (0.5 m) agree within
 * 0.3 m, so a blade read between a top and the ledge below it never hangs in the air at a height in between.
 */
export function cragTop(x, z) {
  const c = cragBase(x, z);
  if (c === null) return null;
  for (const [dx, dz] of [[.5, 0], [-.5, 0], [0, .5], [0, -.5], [.5, .5], [-.5, -.5], [.5, -.5], [-.5, .5]]) {
    const q = cragBase(x + dx, z + dz);
    if (q === null ? c > 3 : Math.abs(q - c) > .3) return null;
  }
  return c;
}
import { NOISE, world } from '../../../../light.js';

/** The drawn height: what the rules stand on, the sea floor under the water. */
export const height = surface;
const pathDistance = trail;
export { COURT, FLOOR, SEA, SECRET_CHESTS, STONES, TOWER, TOWER_WAY, hole, COLLIDERS, PLACES, walk, land, raycast };
// Where things stand: the rules' land, none over water.
export const ground = (x, z) => rulesLand(x, z);
// Where the ground's shader paints sand (grass.js), without its noise: low and near the sea. Footsteps follow it.
export const sandAt = (x, z) => smoothstep(1.25, .85, height(x, z)) * smoothstep(-1.5, .3, land(x, z)) > .5;
/** What the hero stands on there: the ruin's floor, a stone of the secrets (the sea stones and the tower stand above the land
 *  by their footprint), sand, or grass. Footsteps, their sound and the swish of a swing ask this. */
export const surfaceAt = (x, z) => z <= 3 || onSecretStone(x, z) ? 'stone' : sandAt(x, z) ? 'sand' : 'grass';

// Sides in whole strips of 22 m: the ground is drawn in strips (grass.js).
// West to -154: the rock of the isle-crag lane grows to x -140. Sizes in whole 22 m tiles.
export const AREA = { x0: -154, z0: -168, w: 220, d: 308 };
export const STEP = .5;
export async function makeWorldTexture(breathe) {
  const w = AREA.w / STEP, h = AREA.d / STEP, data = new Uint16Array(w * h * 4);
  const half = THREE.DataUtils.toHalfFloat, heights = new Float64Array((w + 1) * (h + 1)), row = w + 1;
  for (let j = 0; j <= h; j++) {
    if (j % 8 === 0) await breathe();
    for (let i = 0; i <= w; i++) heights[j * row + i] = height(AREA.x0 + i * STEP, AREA.z0 + j * STEP);
  }
  for (let j = 0; j < h; j++) {
    if (j % 8 === 0) await breathe();
    for (let i = 0; i < w; i++) {
      const x = AREA.x0 + (i + .5) * STEP, z = AREA.z0 + (j + .5) * STEP, k = (j * w + i) * 4;
      // Height and permission apart: the crag's height wherever it has one (so a texel at a top's edge keeps the top's
      // height), its grass only where cragTop lets it grow; between them the shader never reads a blade off the rock.
      const a = j * row + i, base = nearCrag(x, z) ? crag(x, z, false) ?? rockTop(x, z) : null, on = cragTop(x, z);
      // On the crag the grass grows on its tops and ramps at their own height, flat.
      // Under the crag's own rock the land's mesh lies at the sea floor; the sea there reads it as deep water, so its foam
      // is only the thin lace the swell makes, not a white shelf round the rock's foot.
      const flat = (heights[a] + heights[a + 1] + heights[a + row] + heights[a + row + 1]) / 4;
      const y = base ?? (nearCrag(x, z) ? Math.min(flat, -1.6) : flat);
      // The slope of the cell, from its corners: steep rock carries no grass.
      const sx = (heights[a + 1] + heights[a + row + 1] - heights[a] - heights[a + row]) / (2 * STEP);
      const sz = (heights[a + row] + heights[a + row + 1] - heights[a] - heights[a + 1]) / (2 * STEP);
      const slope = base !== null ? 0 : Math.hypot(sx, sz);
      const old = land(x, z), path = pathDistance(x, z);
      // Near the old meadow its own shore line; on the new land a line from the height, so sand lies low by the sea.
      const shore = old < 3 ? old : Math.min(3, 1.2 - y);
      const court = Math.hypot(x - COURT.x, z - COURT.z);
      let grass = old < 3 ? smoothstep(.4, -1.6, old) : smoothstep(1.4, 2.4, y) * smoothstep(1.3, .55, slope) * (on !== null ? .9 : base !== null ? 0 : smoothstep(40, 30, y));
      // The rock may say where its shelves carry grass (crag.js `shelves`); else height and slope decide.
      if (shelves && nearCrag(x, z)) grass *= shelves(x, z);
      grass *= smoothstep(.85, 1.9, path + (noise(x * .9, z * .9) - .5) * .9) * .9 + .1 * smoothstep(.5, 1.1, path);
      // Between the stones of the ruin only tufts find room.
      if (z < 1.2 && z > -52) grass *= smoothstep(14.2, 15.4, court) * (Math.abs(x) < 5.8 && z > -12 ? 0 : 1) * (Math.abs(x) < 4.4 && z < -35 ? .12 : 1);
      else if (z < 4.4 && z >= 1.2) grass *= smoothstep(3.1, 4.2, z) * (Math.abs(x) < 3.6 ? 0 : 1);
      for (const c of COLLIDERS) if (!c.box && z > 3) grass *= smoothstep(c.r * .72, c.r + .35, Math.hypot(x - c.x, z - c.z));
      // Bare rock at the lip where the sea stones start: from there you see the first stone and where to leap.
      grass *= smoothstep(1.2, 3.2, Math.hypot(x - 22.9, z - 45.1));
      data[k] = half(y);
      data[k + 1] = half(grass);
      data[k + 2] = half(smoothstep(1.7, .35, path) * (z > 2 || z < -44 || old > 3 ? 1 : 0));
      data[k + 3] = half(shore);
    }
  }
  // At a wall of the crag (a texel more than a metre over a neighbour, no grass on it or round it) the land's mesh takes
  // the low side: between the two texels it would climb the wall in the air over the way's edge; the rock draws the wall.
  const lift = THREE.DataUtils.fromHalfFloat, low = new Float32Array(w * h);
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const k = j * w + i, y = lift(data[k * 4]);
    low[k] = y;
    const cx = AREA.x0 + (i + .5) * STEP, cz = AREA.z0 + (j + .5) * STEP;
    if (!nearCrag(cx, cz)) continue;
    // in the clear room beside the way (the rock cut back .6 m past its band) the land lies at the way's floor
    const way = wayNear(cx, cz);
    if (way.half >= 1 && way.gap < way.half + .9 && lift(data[k * 4 + 1]) <= .04 && y > way.y + .5) { low[k] = way.y; continue; }
    let green = false;
    for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) { const ii = i + di, jj = j + dj; if (ii >= 0 && jj >= 0 && ii < w && jj < h && lift(data[(jj * w + ii) * 4 + 1]) > .04) green = true; }
    if (green) continue;
    for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const ii = i + di, jj = j + dj;
      if (ii < 0 || jj < 0 || ii >= w || jj >= h) continue;
      const q = lift(data[(jj * w + ii) * 4]);
      if (q < y - 1) low[k] = Math.min(low[k], q);
    }
  }
  // and no blade beside a texel laid low: read between the two, it would hang off the rock's top
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const k = j * w + i;
    if (low[k] >= lift(data[k * 4]) - .01) continue;
    for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) { const ii = i + di, jj = j + dj; if (ii >= 0 && jj >= 0 && ii < w && jj < h) data[(jj * w + ii) * 4 + 1] = half(0); }
  }
  // Shallows only round coasts: the sea floor falls away from the nearest land, .3 m a metre, so the water is turquoise
  // in a soft band along the shore and deep in open sea. (The land's flat plates under the sea drew shoals with straight
  // edges far out, slabs a player took for a path, and the sunrise film's straight edge and box of shallow water.)
  const far = new Float32Array(w * h).fill(1e9), D = STEP, DD = STEP * Math.SQRT2;
  for (let k = 0; k < w * h; k++) if (low[k] > -.2) far[k] = 0;
  const relax = (k, kk, d) => { if (far[kk] + d < far[k]) far[k] = far[kk] + d; };
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const k = j * w + i;
    if (i > 0) relax(k, k - 1, D);
    if (j > 0) { relax(k, k - w, D); if (i > 0) relax(k, k - w - 1, DD); if (i < w - 1) relax(k, k - w + 1, DD); }
  }
  for (let j = h - 1; j >= 0; j--) for (let i = w - 1; i >= 0; i--) {
    const k = j * w + i;
    if (i < w - 1) relax(k, k + 1, D);
    if (j < h - 1) { relax(k, k + w, D); if (i < w - 1) relax(k, k + w + 1, DD); if (i > 0) relax(k, k + w - 1, DD); }
  }
  for (let k = 0; k < w * h; k++) if (far[k] > 0) low[k] = Math.min(low[k], -.2 - far[k] * .3);
  for (let k = 0; k < w * h; k++) data[k * 4] = half(low[k]);
  const cover = new Float32Array(w * h);
  for (let i = 0; i < cover.length; i++) cover[i] = THREE.DataUtils.fromHalfFloat(data[i * 4 + 1]);
  const texture = new THREE.DataTexture(data, w, h, THREE.RGBAFormat, THREE.HalfFloatType);
  texture.minFilter = texture.magFilter = THREE.LinearFilter;
  texture.needsUpdate = true;
  return {
    texture, heights,
    /** The height the blades stand on: the crag's top where it is, else the land's mesh. */
    top: (x, z, fallback) => cragTop(x, z) ?? fallback,
    grassAt(x, z) {
      const i = Math.floor((x - AREA.x0) / STEP), j = Math.floor((z - AREA.z0) / STEP);
      return i < 0 || j < 0 || i >= w || j >= h ? 0 : cover[j * w + i];
    },
    grassCover(x, z) {
      const u = clamp((x - AREA.x0) / STEP - .5, 0, w - 1), v = clamp((z - AREA.z0) / STEP - .5, 0, h - 1);
      const i = Math.floor(u), j = Math.floor(v), k = j * w, next = Math.min(j + 1, h - 1) * w;
      const right = Math.min(i + 1, w - 1);
      return THREE.MathUtils.lerp(
        THREE.MathUtils.lerp(cover[k + i], cover[k + right], u - i),
        THREE.MathUtils.lerp(cover[next + i], cover[next + right], u - i), v - j);
    },
    grows(x, z, size) {
      const i = (x - AREA.x0) / STEP, j = (z - AREA.z0) / STEP, n = size / STEP;
      // Linear filtering can bring grass across the edge of a square.
      for (let y = Math.max(0, j - 1); y < Math.min(h, j + n + 1); y++)
        for (let x = Math.max(0, i - 1); x < Math.min(w, i + n + 1); x++)
          if (data[(y * w + x) * 4 + 1]) return true;
      return false;
    }
  };
}

// Ground and blades use the same colours so they melt together.
export const MEADOW = /* glsl */`
vec3 meadow(vec2 p) {
  float a = vnoise(p * .055 + 3.), b = vnoise(p * .17 - 8.), c = vnoise(p * .62);
  // Fresh green, cool in its hollows; little of the old meadow's straw.
  vec3 col = mix(vec3(.105, .245, .060), vec3(.200, .340, .075), smoothstep(.25, .75, a));
  col = mix(col, vec3(.055, .200, .095), smoothstep(.52, .86, b) * .75);
  col = mix(col, vec3(.34, .36, .09), smoothstep(.68, .95, a * .6 + b * .25 + c * .25) * .45);
  return col;
}
`;

export const GUST = /* glsl */`
// Slow fronts of wind that roll over the field, 0..1.
float gust(vec2 p, float t) {
  vec2 w = vec2(.86, .51);
  vec2 q = vec2(dot(p, w), dot(p, vec2(-w.y, w.x)));
  float n = vnoise(vec2(q.x * .085 - t * .55, q.y * .032 + t * .03));
  float m = vnoise(vec2(q.x * .24 - t * 1.05, q.y * .11));
  return smoothstep(.30, .86, n * .72 + m * .34);
}
`;

export function paintGrass(renderer) {
  const target = new THREE.WebGLRenderTarget(AREA.w * 4, AREA.d * 4, { depthBuffer: false });
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
    uniforms: world, depthTest: false,
    vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }',
    fragmentShader: /* glsl */`
varying vec2 vUv; uniform vec4 uArea;
${NOISE}${MEADOW}
void main() {
  vec2 root = uArea.xy + vUv * uArea.zw;
  gl_FragColor = vec4(sqrt(meadow(root)), vnoise(root * .11 + 20.));
}`
  }));
  const before = renderer.getRenderTarget();
  renderer.setRenderTarget(target);
  renderer.render(quad, new THREE.Camera());
  renderer.setRenderTarget(before);
  quad.geometry.dispose();
  quad.material.dispose();
  return target;
}
