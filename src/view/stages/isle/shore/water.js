// The shore's water as the picture draws it: the isle's one sea, thicker over the bay, carries the tide (its level, the
// returning wall's step and crest); the wave's curl is one ribbon on the front; Mother Tide's two walls are one opaque
// body whose colour is worked out along the eye's ray inside the water, with her shadow in it; spray is one cloud of
// points. Nothing here reads the scene's colour or depth, nothing draws the scene twice. The numbers come from the rules
// (src/levels/isle/shore/tide.js) through the uniforms below, every frame.
import * as THREE from 'three';
import { AIR, NOISE, shared } from '../../../light.js';
import { CROWN, HALL, LEDGE, TRENCH } from '../../../../levels/isle/shore/land.js';
import { LEVEL, WALL } from '../../../../levels/isle/shore/tide.js';

/** The bay's band of the sea: full tide inside, none at its rim (where it meets the open sea's grid at y 0). */
export const BAND = { x0: -264, x1: 264, z0: -540, z1: -290 };
/** Where the tide is whole: the bay and its fan to the north, which ends at the Summit's box (driver, 27.12). */
export const TIDE_BOX = { x0: -240, x1: 240, z0: -500, z1: -334, fade: 24 };
/** The shore's own depth texture covers its box: heights of the floor, one byte from -20 m to +10 m. */
export const DEPTH = { x0: -240, z0: -500, w: 480, d: 166, low: -20, high: 10 };

/** The tide's uniforms, shared by the sea, the crest, the floor and the walls. */
export const tide = {
  // ahead: the level where the wall has not come yet; behind: the level it brings; front: its z; crest: its height.
  uTide: { value: new THREE.Vector4(0, 0, -1e4, 0) },
  uTideBox: { value: new THREE.Vector4(TIDE_BOX.x0, TIDE_BOX.z0, TIDE_BOX.x1, TIDE_BOX.z1) },
  uShoreDepth: { value: null },
  uShoreArea: { value: new THREE.Vector4(DEPTH.x0, DEPTH.z0, DEPTH.w, DEPTH.d) },
  uShoreRange: { value: new THREE.Vector2(DEPTH.low, DEPTH.high) },
  // The corridor Mother Tide holds open (x0, z0, x1, z1): no sea over it while her walls stand; x0 > x1: none.
  uVault: { value: 0 },
  uTideCut: { value: new THREE.Vector4(1, 0, -1, 0) }
};

/** GLSL: the water's face at (x, z): the tide's level inside its box, the wall's step and crest at its front. */
export const TIDE = /* glsl */`
uniform vec4 uTide, uTideBox, uTideCut;
float tideMask(vec2 p) {
  float f = ${TIDE_BOX.fade.toFixed(1)};
  return smoothstep(uTideBox.x - f, uTideBox.x + f, p.x) * (1. - smoothstep(uTideBox.z - f, uTideBox.z + f, p.x)) *
    smoothstep(uTideBox.y - f, uTideBox.y + f, p.y) * (1. - smoothstep(uTideBox.w - 8., uTideBox.w, p.y));
}
// 0 ahead of the wall (south of it), 1 behind it: the wall runs south, toward +z.
float tideBehind(vec2 p) { return 1. - smoothstep(uTide.z - 1.5, uTide.z + 1.5, p.y); }
float tideLevel(vec2 p) {
  float level = mix(uTide.x, uTide.y, tideBehind(p));
  float crest = uTide.w * exp(-pow((p.y - uTide.z + 1.) / 2.2, 2.));
  return (level + crest) * tideMask(p);
}
`;

// Both the sea and the moving curl cross the ramp in a single triangle.
// Cut at the fragment's world position. Inverted bounds leave the sea whole.
const DRY_TRENCH = /* glsl */`
uniform vec4 uTideCut;
bool dryTrench(vec2 p) {
  return p.x >= uTideCut.x && p.x <= uTideCut.z && p.y >= uTideCut.y &&
    (p.y <= uTideCut.w || (p.x >= ${LEDGE.x1}. && p.x <= ${TRENCH.x1}. && p.y < ${LEDGE.z1}.));
}
`;

/** GLSL: the floor of the shore from its depth texture (metres), and whether a point is in its area. */
export const SHORE_FLOOR = /* glsl */`
uniform sampler2D uShoreDepth; uniform vec4 uShoreArea; uniform vec2 uShoreRange;
vec2 shoreUv(vec2 p) { return (p - uShoreArea.xy) / uShoreArea.zw; }
float shoreIn(vec2 p) { vec2 uv = shoreUv(p); vec2 e = min(uv, 1. - uv) * uShoreArea.zw; return smoothstep(0., 12., min(e.x, e.y)); }
float shoreFloor(vec2 p) { return mix(uShoreRange.x, uShoreRange.y, texture2D(uShoreDepth, clamp(shoreUv(p), 0., 1.)).r); }
`;

/** The depth texture of the shore's floor, from `floorAt(x, z)`: one byte a texel, linear between. */
export function makeDepthTexture(floorAt, w = 256, h = 96) {
  const data = new Uint8Array(w * h);
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const x = DEPTH.x0 + (i + .5) / w * DEPTH.w, z = DEPTH.z0 + (j + .5) / h * DEPTH.d;
    data[j * w + i] = Math.round(THREE.MathUtils.clamp((floorAt(x, z) - DEPTH.low) / (DEPTH.high - DEPTH.low), 0, 1) * 255);
  }
  const texture = new THREE.DataTexture(data, w, h, THREE.RedFormat, THREE.UnsignedByteType);
  texture.magFilter = texture.minFilter = THREE.LinearFilter;
  texture.needsUpdate = true;
  return texture;
}

/**
 * The isle's sea grid, thicker over the bay: 50 m cells as before, and about `cell` metres inside the band (BAND snapped
 * to the 50 m lines). The coarse cells round the band take the band's own vertices on their shared edge (a fan), so
 * no crack opens at its rim and every pixel is drawn once.
 */
function seaAxes(cell, size, coarse, centre) {
  const half = size / 2, step = size / coarse;
  const cx = Array.from({ length: coarse + 1 }, (_, k) => centre.x - half + k * step);
  const cz = Array.from({ length: coarse + 1 }, (_, k) => centre.z - half + k * step);
  const bx0 = cx.find(v => v >= BAND.x0), bx1 = cx.findLast(v => v <= BAND.x1);
  const bz0 = cz.find(v => v >= BAND.z0), bz1 = cz.findLast(v => v <= BAND.z1);
  const fine = (a, b) => { const n = Math.max(1, Math.round((b - a) / cell)); return Array.from({ length: n + 1 }, (_, k) => a + (b - a) * k / n); };
  const fx = fine(bx0, bx1), fz = fine(bz0, bz1);
  return { cx, cz, bx0, bx1, bz0, bz1, fx, fz };
}

const seaSize = 2400, seaCoarse = 48, seaCentre = { x: 0, z: -90 };
export function seaGrid(cell = 4, size = seaSize, coarse = seaCoarse, centre = seaCentre) {
  const { cx, cz, bx0, bx1, bz0, bz1, fx, fz } = seaAxes(cell, size, coarse, centre);
  const positions = [], index = [], vertex = new Map();
  const at = (x, z) => {
    const key = `${x.toFixed(3)},${z.toFixed(3)}`;
    let i = vertex.get(key);
    if (i === undefined) { i = positions.length / 3; positions.push(x - centre.x, 0, z - centre.z); vertex.set(key, i); }
    return i;
  };
  const inBand = (x, z) => x > bx0 && x < bx1 && z > bz0 && z < bz1;
  // The points along one edge of a coarse cell, from (ax, az) up to (bx, bz) not included: the band's own where it borders.
  const edge = (ax, az, bx, bz) => {
    const pts = [[ax, az]];
    if (az === bz && (az === bz0 || az === bz1) && Math.min(ax, bx) >= bx0 && Math.max(ax, bx) <= bx1) {
      const inner = fx.filter(x => x > Math.min(ax, bx) && x < Math.max(ax, bx));
      pts.push(...(bx > ax ? inner : inner.reverse()).map(x => [x, az]));
    } else if (ax === bx && (ax === bx0 || ax === bx1) && Math.min(az, bz) >= bz0 && Math.max(az, bz) <= bz1) {
      const inner = fz.filter(z => z > Math.min(az, bz) && z < Math.max(az, bz));
      pts.push(...(bz > az ? inner : inner.reverse()).map(z => [ax, z]));
    }
    return pts;
  };
  for (let j = 0; j < coarse; j++) for (let i = 0; i < coarse; i++) {
    const x0 = cx[i], x1 = cx[i + 1], z0 = cz[j], z1 = cz[j + 1];
    if (inBand((x0 + x1) / 2, (z0 + z1) / 2)) continue;
    const ring = [...edge(x0, z0, x1, z0), ...edge(x1, z0, x1, z1), ...edge(x1, z1, x0, z1), ...edge(x0, z1, x0, z0)];
    if (ring.length === 4) {
      const [a, b, c, d] = ring.map(([x, z]) => at(x, z));
      index.push(a, d, b, b, d, c);
      continue;
    }
    const mid = at((x0 + x1) / 2, (z0 + z1) / 2);
    for (let k = 0; k < ring.length; k++) {
      const p = ring[k], q = ring[(k + 1) % ring.length];
      index.push(mid, at(q[0], q[1]), at(p[0], p[1]));
    }
  }
  const prefix = index.length;
  // The 4 m rows miss some 50 m corners. Use those same corner vertices on
  // both sides of the rim, splitting only the triangles that touch them.
  const cuts = (fine, coarse) => fine.slice(1).map((end, i) => coarse.find(v => v > fine[i] && v < end));
  const cutX = cuts(fx, cx), cutZ = cuts(fz, cz);
  const corner = (a, b, c, ab, ac) => {
    index.push(a, ab ?? b, ac ?? c);
    if (ab != null) index.push(ab, b, c);
    if (ac != null) index.push(ac, ab ?? b, c);
  };
  for (let j = 0; j < fz.length - 1; j++) for (let i = 0; i < fx.length - 1; i++) {
    const a = at(fx[i], fz[j]), b = at(fx[i + 1], fz[j]), c = at(fx[i + 1], fz[j + 1]), d = at(fx[i], fz[j + 1]);
    const x = cutX[i], z = cutZ[j];
    corner(a, d, b, i === 0 && z != null ? at(bx0, z) : null, j === 0 && x != null ? at(x, bz0) : null);
    corner(c, b, d, i === fx.length - 2 && z != null ? at(bx1, z) : null, j === fz.length - 2 && x != null ? at(x, bz1) : null);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setIndex(index);
  geometry.userData.bay = {
    prefix,
    box: new THREE.Box3(
      new THREE.Vector3(fx[0] - centre.x, LEVEL.low, fz[0] - centre.z),
      new THREE.Vector3(fx.at(-1) - centre.x, LEVEL.high + WALL.crest, fz.at(-1) - centre.z)
    ).expandByScalar(.5)
  };
  geometry.computeBoundingSphere();
  return geometry;
}

// All open water, including the fans along the bay, precedes the fine cells.
// Intersect the requested range with that prefix only while the bay is out of sight.
export function cullSeaBand(sea) {
  const clip = new THREE.Matrix4(), eye = new THREE.Frustum();
  let count;
  sea.onBeforeRender = (_renderer, _scene, camera, geometry) => {
    const { prefix, box } = geometry.userData.bay, range = geometry.drawRange;
    count = range.count;
    clip.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse).multiply(sea.matrixWorld);
    if (!eye.setFromProjectionMatrix(clip).intersectsBox(box)) {
      range.count = Math.max(0, Math.min(count, prefix - range.start));
    }
  };
  sea.onAfterRender = (_renderer, _scene, _camera, geometry) => { geometry.drawRange.count = count; };
}

/**
 * Turns the isle's sea (a ShaderMaterial of meadow/sky.js) into the tide's sea: its face follows the tide, its depth in
 * the shore's box comes from the shore's floor. Returns nothing; the material keeps its name and its colours.
 */
export function tideSea(sea, depthTexture) {
  cullSeaBand(sea);
  const m = sea.material;
  tide.uShoreDepth.value = depthTexture;
  Object.assign(m.uniforms, tide);
  m.vertexShader = `${TIDE}
varying vec3 vAt; varying float vLevel;
void main() {
  vec3 p = (modelMatrix * vec4(position, 1.)).xyz;
  vLevel = tideLevel(p.xz);
  p.y += vLevel;
  vAt = p;
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.);
}`;
  let f = m.fragmentShader;
  f = f.replace('varying vec3 vAt;', `varying vec3 vAt; varying float vLevel; uniform float uVault;\n${DRY_TRENCH}${SHORE_FLOOR}`);
  // In the shore's box the depth is the water's face over the shore's own floor, and its colours are whole there.
  f = f.replace('float near = max(-texture2D(uWorld, uv).r, 0.), depth = mix(5., near, inside);',
    `// Cut the narrow approach per pixel. Dropping sea vertices pulls a sheet of water across the ramp.
  if (uVault > .5 && p.x >= ${HALL.x0}. && p.x <= ${HALL.x1}. && p.y >= ${HALL.z0}. && p.y <= ${HALL.z1}.) discard;
  if (dryTrench(p)) discard;
  float inShore = shoreIn(p);
  inside = max(inside, inShore);
  float near = mix(max(-texture2D(uWorld, uv).r, 0.), max(vLevel - shoreFloor(p), 0.), inShore), depth = mix(5., near, inside);`);
  if (!f.includes('shoreFloor(p)')) throw new Error('The sea shader changed: the tide cannot find its depth line');
  m.fragmentShader = f;
  m.needsUpdate = true;
}

// ---------------------------------------------------------------- the wave's curl

/** The curl's profile across the front, from behind (on the water it brings) to ahead (down at the low level). */
const CURL = [[-9, .97, 0], [-4, 1.02, 0], [-1.6, 1.1, .1], [-.3, 1.2, .4], [.6, 1.26, .9], [1.3, 1.18, 1], [1.6, .98, 1], [1.2, .66, .9], [2.2, .28, .7], [3.4, 0, .5]];

/** One ribbon on the wall's front: `columns` along x over the band; its shape is the front's, set by the uniforms. */
export function makeCrest({ columns = 64 } = {}) {
  const positions = [], uv = [], index = [], rows = CURL.length;
  for (let i = 0; i <= columns; i++) {
    const x = BAND.x0 + (BAND.x1 - BAND.x0) * i / columns;
    for (let r = 0; r < rows; r++) { positions.push(x, CURL[r][1], CURL[r][0]); uv.push(i / columns, CURL[r][2]); }
  }
  for (let i = 0; i < columns; i++) for (let r = 0; r < rows - 1; r++) {
    const a = i * rows + r, b = (i + 1) * rows + r;
    index.push(a, a + 1, b, b, a + 1, b + 1);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geometry.setIndex(index);
  const material = new THREE.ShaderMaterial({
    name: 'crest',
    uniforms: { ...shared, ...tide },
    side: THREE.DoubleSide,
    vertexShader: /* glsl */`${TIDE}${NOISE}
uniform float uTime;
varying vec3 vAt; varying vec2 vUv, vCurl;
void main() {
  vec3 p = position;
  float drop = max(uTide.y - uTide.x, 0.);
  // Its height breaks along the front, so the wall is never a ruler.
  float rag = .85 + .3 * vnoise(vec2(p.x * .045 + uTime * .2, uTime * .13));
  p.z += uTide.z + (vnoise(vec2(p.x * .02, uTime * .1)) - .5) * 3.;
  p.y = uTide.x + p.y * drop * rag;
  vec2 xz = p.xz; float mask = tideMask(xz);
  p.y = mix(-20., p.y, step(.02, mask) * step(.2, drop));
  // Keep the profile's relative height and depth as the front moves.
  vAt = p; vUv = uv; vCurl = position.yz;
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.);
}`,
    fragmentShader: /* glsl */`${NOISE}${AIR}${DRY_TRENCH}
uniform float uTime; uniform vec3 uSeaDeep, uSeaShoal, uSeaClear, uSeaFoam;
varying vec3 vAt; varying vec2 vUv, vCurl;
void main() {
  if (dryTrench(vAt.xz)) discard;
  float lip = vUv.y;
  // Height on the curl separates the pale lip from the deep water below it.
  vec2 p = vec2(vAt.x, 12. * (vCurl.x - 1.) - .72 * vCurl.y);
  mat2 tilt = mat2(.84, -.54, .54, .84);
  float swell = vnoise(vec2(p.x * .31 + uTime * .41, p.y * .57 + uTime * .8));
  vec2 flow = vec2(.9 * p.x + 1.7 * swell, p.y * 1.32 + uTime * 1.8);
  float froth = vnoise(flow) * .62 + vnoise(tilt * flow * 2.4 + vec2(.8, -.9) * uTime) * .38;
  float fleck = vnoise(tilt * p * 5.2 + vec2(-.9, 1.7) * uTime);
  float chop = .42 * swell + .36 * froth + .22 * fleck;
  float rise = vCurl.x + .34 * (chop - .5);
  float light = smoothstep(.77, 1.22, rise);
  vec3 c = mix(uSeaDeep, uSeaShoal + uSeaClear * .24, light);
  c *= .58 + .72 * froth;
  // The slope behind the curling lip catches light from the open sea.
  float back = 1. - smoothstep(.1, .52, lip);
  c = mix(c, mix(uSeaShoal, uSeaFoam, .21 + .42 * froth), back);
  float ridge = smoothstep(1.06, 1.22, rise);
  float frothLine = 1. - smoothstep(.008, .04, abs(rise - 1.15 + .08 * (fleck - .5)));
  float lace = smoothstep(.565, .69, chop) * smoothstep(.63, .95, rise);
  float spray = (1. - smoothstep(.45, .62, lip)) * smoothstep(.55, .73, froth) * smoothstep(.39, .52, lip);
  float foam = ridge * (.23 + .6 * smoothstep(.32, .64, chop)) + .29 * frothLine + .48 * lace + .4 * spray;
  c = mix(c, uSeaFoam, min(.96, foam));
  gl_FragColor = vec4(air(c, vAt), 1.);
}`
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = 'tide-crest';
  mesh.frustumCulled = false;
  return mesh;
}

// ---------------------------------------------------------------- the walls

/** How many capsules of her body the walls know: every second spine bone and the head. */
export const CAPSULES = 13;

/** The walls' uniforms: the corridor (inner box x0, z0, x1, z1), floor and top, how far it has fallen; her capsules. */
export function wallUniforms() {
  return {
    uCorridor: { value: new THREE.Vector4(34, -458, 62, -430) },
    uCrossFoam: { value: new THREE.Vector4() },
    uWallHero: { value: new THREE.Vector4(0, 0, 0, 0) },
    uWallY: { value: new THREE.Vector3(-9, 1.2, 30) },          // floor, top, depth of the water behind the face
    uFall: { value: 0 },
    uSerpent: { value: Array.from({ length: CAPSULES }, () => new THREE.Vector4(0, -100, 0, 0)) },
    uSerpentBox: { value: [new THREE.Vector3(1e4, 1e4, 1e4), new THREE.Vector3(-1e4, -1e4, -1e4)] },
    uWallDetail: { value: new THREE.Vector2(1, 0) }             // x: her shadow on (1) or off; y: fish and caustics
  };
}

/** GLSL: the water of the walls as a volume, and the distance from a segment to her body. */
export const WALL_VOLUME = /* glsl */`
uniform vec4 uCorridor; uniform vec3 uWallY; uniform float uFall;
uniform vec4 uSerpent[${CAPSULES}]; uniform vec3 uSerpentBox[2];
float wallTop() { return mix(uWallY.y, uWallY.x - .5, smoothstep(0., 1., uFall)); }
// Inside the water of the walls: outside the corridor, inside its rim of uWallY.z, between floor and top. The south
// side (+z) is the Crown Rock: no water there.
bool inWalls(vec3 p) {
  if (p.y > wallTop() || p.y < uWallY.x) return false;
  bool corridor = p.x > uCorridor.x && p.x < uCorridor.z && p.z > uCorridor.y;
  bool rim = p.x > uCorridor.x - uWallY.z && p.x < uCorridor.z + uWallY.z && p.z > uCorridor.y - uWallY.z && p.z < uCorridor.w;
  return rim && !corridor;
}
// The distance along ray (o, d) to where it leaves the water: through the top, the floor, or the rim's far side.
float wallExit(vec3 o, vec3 d) {
  float t = 1e4;
  if (d.y > 1e-4) t = min(t, (wallTop() - o.y) / d.y);
  if (d.y < -1e-4) t = min(t, (uWallY.x - o.y) / d.y);
  vec3 lo = vec3(uCorridor.x - uWallY.z, -1e4, uCorridor.y - uWallY.z), hi = vec3(uCorridor.z + uWallY.z, 1e4, uCorridor.w);
  vec3 inv = 1. / (d + vec3(1e-6));
  vec3 far = max((lo - o) * inv, (hi - o) * inv);
  t = min(t, min(far.x, far.z));
  // Back into the corridor (a ray across a corner): the water ends there.
  vec3 clo = vec3(uCorridor.x, -1e4, uCorridor.y), chi = vec3(uCorridor.z, 1e4, 1e4);
  vec3 a = (clo - o) * inv, b = (chi - o) * inv;
  vec3 n = min(a, b), f = max(a, b);
  float tin = max(max(n.x, n.z), 1e-3), tout = min(f.x, f.z);
  if (tin < tout && tin > .05) t = min(t, tin);
  return max(t, 0.);
}
// Closest distance between segment p0-p1 and segment q0-q1; s: where on p0-p1 (0..1).
float segments(vec3 p0, vec3 p1, vec3 q0, vec3 q1, out float s) {
  vec3 d1 = p1 - p0, d2 = q1 - q0, r = p0 - q0;
  float a = dot(d1, d1), e = dot(d2, d2), f = dot(d2, r), c = dot(d1, r), b = dot(d1, d2);
  float den = a * e - b * b;
  s = den > 1e-6 ? clamp((b * f - c * e) / den, 0., 1.) : 0.;
  float t = clamp((b * s + f) / max(e, 1e-6), 0., 1.);
  s = clamp((b * t - c) / max(a, 1e-6), 0., 1.);
  return length(p0 + d1 * s - q0 - d2 * t);
}
// Her body against the ray's piece in the water: how near (metres past her surface, negative inside) and how deep.
// Her capsules: [0] the snout, [1] the head, then down the spine. The tube between them blends smoothly (no sausages),
// her crest of fronds rides on its back as a thin ridge.
float smin(float a, float b, float k) { float h = clamp(.5 + .5 * (b - a) / k, 0., 1.); return mix(b, a, h) - k * h * (1. - h); }
vec2 serpentNear(vec3 o, vec3 e) {
  vec3 lo = min(o, e), hi = max(o, e);
  if (any(lessThan(hi, uSerpentBox[0] - 3.)) || any(greaterThan(lo, uSerpentBox[1] + 3.))) return vec2(1e3, 0.);
  float best = 1e3, deep = 0.;
  for (int i = 0; i < ${CAPSULES - 1}; i++) {
    vec4 a = uSerpent[i], b = uSerpent[i + 1];
    if (a.w <= 0. || b.w <= 0.) continue;
    float s; float r = (a.w + b.w) * .5;
    float d = segments(o, e, a.xyz, b.xyz, s) - r;
    // The crest: a ridge along her back, a little more than her radius above her middle.
    float sc; float c = segments(o, e, a.xyz + vec3(0., a.w * .95, 0.), b.xyz + vec3(0., b.w * .95, 0.), sc) - .55;
    d = smin(d, c, .6);
    if (d < best) deep = s * length(e - o);
    best = smin(best, d, 1.2);
  }
  return vec2(best, deep);
}
`;

// A panorama in metres around the trench. Red holds the sunken spars and
// hulls. Green holds schools, read nearer the surface and moving separately.
// Paint once. The walls and their shadow still take a single opaque draw.
function drownedFleet() {
  const sheet = document.createElement('canvas');
  sheet.width = 2048; sheet.height = 256;
  const ctx = sheet.getContext('2d');
  ctx.fillRect(0, 0, sheet.width, sheet.height);
  ctx.translate(1024, 256);
  ctx.scale(20.48, -20.48);
  let seed = 741;
  const random = () => ((seed = Math.imul(1664525, seed) + 1013904223 >>> 0) / 4294967296);
  function stroke(points, width) {
    ctx.lineWidth = width;
    ctx.beginPath();
    for (const [x, y] of points) ctx.lineTo(x, y);
    ctx.stroke();
  }
  const hull = new Path2D('M-5 1 L-4.8 -.2 Q-4.1 -1.5 -1 -1.6 L1.9 -1.5 Q4 -1.2 5.4 1.2 L4 .7 L3.2 .35 L-2 .25 L-2.4 .64 Z');
  const sail = new Path2D('M-1.7 3.5 Q-1 2.5 -1.36 1.4 L-.91 1.77 L-.8 1.38 L-.45 1.67 L-.36 2.4 L.02 2 L.18 2.44 L.76 2.1 L.92 1.54 Q1.34 2.2 1.52 3.72 Z');
  const shoal = new Path2D('M.5 0 Q.19 .21 -.05 .15 L-.17 .23 L-.2 .1 L-.42 .03 L-.61 .17 L-.57 0 L-.61 -.17 L-.42 -.03 Q.12 -.26 .5 0');
  ctx.strokeStyle = ctx.fillStyle = '#e00';
  // Different wrecks survive in different pieces. Keep water clear
  // behind the Mother as she swims past the middle of either bank.
  const stern = new Path2D('M-7 -4 V6 H1 L.2 2 L.9 .6 L.5 .2 L1 .1 L.1 -.1 L.9 -.4 L-.4 -.8 L.25 -1.4 L-1 -3 Z');
  const bow = new Path2D('M7 -4 H-2 L-1 -1.3 L-2 -.9 L-.6 -.6 L-1 -.3 L-2 -.2 L-.7 .1 L-2 .6 L-1 .9 L-1.6 2 L-1.8 6 H7 Z');
  for (const [x, y, k, angle, piece] of [
    [-34, 3.3, 1.13, -.37, bow], [-11, 2.65, -.83, -.43, stern],
    [9.2, 3.38, 1.04, .21], [29, 2.7, -1.03, .48, bow]
  ]) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.scale(k, Math.abs(k));
    ctx.save();
    if (piece) ctx.clip(piece);
    ctx.fill(hull);
    stroke([[-4.9,1.45],[-2.5,1.12],[-2,.76],[3.2,.81],[6.4,1.86]],.095);
    for (let i = -4.7; i < 4.8; i += .66) {
      const deck = i < -2 ? 1.28 : .78 + Math.max(0, i-3.2) * .32;
      if (random() > .19) ctx.fillRect(i,deck-.63,.094,.69);
    }
    ctx.fillStyle = '#200';
    for (let i = -3.6; i < 3; i += .78) ctx.fillRect(i,-.37,.35,.22);
    ctx.fillStyle = '#c00';
    stroke([[-3,.45],[-3.27,2.2]],.18);
    stroke([[-.4,0],[.1,4.6]],.21);
    stroke([[-1.79,3.5],[1.81,3.76]],.14);
    stroke([[-4.6,1.25],[0,4.1],[4.7,1.34]],.065);
    stroke([[-1.5,.4],[.05,4.3],[1.5,.42]],.065);
    if (k > 0) ctx.fill(sail);
    ctx.restore();
    for (let i = 0; i < 16; i++) {
      ctx.rotate((random()-.5)*.67);
      ctx.fillRect(random()*9-4.5, -1.35-random()*1.4, .22+random()*1.3, .06+random()*.11);
    }
    ctx.restore();
  }
  ctx.globalCompositeOperation = 'lighter';
  ctx.fillStyle = '#0d0';
  for (let i = 0; i < 13; i++) {
    const x = -45 + i * 7.4, y = 2 + random()*5.8, size = .29 + random()*.62;
    const count = 3 + Math.floor(random()*14), slope = random() * .78 - .39;
    for (let j = 0; j < count; j++) {
      const dx = (random() + random() - 1) * 4.6, r = size * (.6 + random()*.7);
      ctx.save();
      ctx.translate(x + dx, y + slope * dx + random()*1.55);
      ctx.rotate(slope + (random()-.5)*.36);
      ctx.scale(r, r * (.65 + random()*.6));
      ctx.globalAlpha = .55 + random()*.45;
      ctx.fill(shoal);
      ctx.restore();
    }
  }
  const texture = new THREE.CanvasTexture(sheet);
  texture.wrapS = THREE.RepeatWrapping;
  return texture;
}

/**
 * The two walls (and the north end) as one closed opaque body: the face toward the corridor, a rounded top, ends into
 * the rock. `rows` up the face, `along` metres between columns.
 */
export function makeWalls(uniforms, { rows = 14, along = .7, back = 6 } = {}) {
  const c = uniforms.uCorridor.value;
  // The face's outline, west wall north, the north end east, the east wall south: corners rounded by 4 m.
  const r = 4, path = [];
  const line = (ax, az, bx, bz) => {
    const n = Math.max(1, Math.round(Math.hypot(bx - ax, bz - az) / along));
    for (let k = 0; k < n; k++) path.push([ax + (bx - ax) * k / n, az + (bz - az) * k / n]);
  };
  const corner = (cx, cz, a0) => { for (let k = 0; k < 6; k++) { const a = a0 + k / 6 * Math.PI / 2; path.push([cx + Math.cos(a) * r, cz + Math.sin(a) * r]); } };
  line(c.x, c.w + 1, c.x, c.y + r);
  corner(c.x + r, c.y + r, Math.PI);
  line(c.x + r, c.y, c.z - r, c.y);
  corner(c.z - r, c.y + r, -Math.PI / 2);
  line(c.z, c.y + r, c.z, c.w + 1);
  path.push([c.z, c.w + 1]);
  const positions = [], kind = [], index = [];
  // Each column: up the face (kind 0), over the lip (kind 1) and back on the top a few metres (kind 2).
  const lip = [[0, 0], [.45, .35], [1.1, .55], [2.5, .4], [back, -1.5]];
  const per = rows + 1 + lip.length;
  for (let i = 0; i < path.length; i++) {
    const [x, z] = path[i], [nx, nz] = path[Math.min(i + 1, path.length - 1)], [px, pz] = path[Math.max(i - 1, 0)];
    // Outward: away from the corridor's middle (into the water).
    let ox = -(nz - pz), oz = nx - px; const l = Math.hypot(ox, oz) || 1; ox /= l; oz /= l;
    if ((x + ox - (c.x + c.z) / 2) ** 2 + (z + oz - (c.y + c.w) / 2) ** 2 < (x - (c.x + c.z) / 2) ** 2 + (z - (c.y + c.w) / 2) ** 2) { ox = -ox; oz = -oz; }
    for (let k = 0; k <= rows; k++) { positions.push(x, k / rows, z); kind.push(0, ox, oz); }
    for (const [out, up] of lip) { positions.push(x + ox * out, 1 + up, z + oz * out); kind.push(1, ox, oz); }
  }
  for (let i = 0; i < path.length - 1; i++) for (let k = 0; k < per - 1; k++) {
    const a = i * per + k, b = (i + 1) * per + k;
    index.push(a, b, a + 1, a + 1, b, b + 1);
  }
  // The eye can sit inside the rock behind the near wall. Below the trench all it should see is deep
  // water. Keep this sheet just above the drowned sand, cut out of the dry corridor.
  const base = positions.length / 3, reach = 11;
  for (const z of [c.y - reach, c.w + reach]) for (const x of [c.x - reach, c.z + reach]) {
    positions.push(x, 0, z);
    kind.push(2, 0, 0);
  }
  index.push(base, base + 2, base + 1, base + 1, base + 2, base + 3);
  // Close the two ends beside the ramp. When the near face is cut for a turn along
  // the water, the view must end in deep water here, before the back of the island.
  function closeEnd(x0, z0, x1, z1, face) {
    const start = positions.length / 3;
    for (const top of [0, 1]) for (const [x, z] of [[x0, z0], [x1, z1]]) {
      positions.push(x, top, z);
      kind.push(face, 0, 0);
    }
    index.push(start, start + 2, start + 1, start + 1, start + 2, start + 3);
  }
  closeEnd(c.x - reach, c.w, CROWN.x0, c.w, 3);
  closeEnd(c.z, c.w, c.z + reach, c.w, 3);
  // In a wide turn the edge of the picture sees past the end into the back of the cliff.
  for (const x of [c.x - reach, c.z + reach]) closeEnd(x, c.w, x, c.y - reach, 4);
  // At the narrow width even an eye inside the north wall sees along a side.
  // Close the side just behind the foam, before the low-tide bank can show through.
  for (const x of [c.x - .35, c.z + .35]) closeEnd(x, c.w, x, c.y - reach, 6);
  // Looking sideways from the northern deck cuts the near face up to its curved corner.
  // The outside of that corner must still end in water, including during the turn back.
  closeEnd(c.x - reach, c.y - .6, c.z + reach, c.y - .6, 5);
  const geometry = new THREE.BufferGeometry();
  // position.y is a share up the face (0..1) or 1 + the lip's rise; the shader puts it between floor and top.
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('kind', new THREE.Float32BufferAttribute(kind, 3));
  // Each column meets the incoming slope once, including both copies of its rim.
  // The returning wave always uses the close sea. Follow its outside row around the corners.
  const outside = seaAxes(4, seaSize, seaCoarse, seaCentre).fz.findLast(z => z < c.y);
  const columnZ = new Float32Array(positions.length / 3);
  path.forEach(([, z], i) => {
    const north = 1 - THREE.MathUtils.smoothstep(z, c.y, c.y + r);
    columnZ.fill(z - (c.y - outside) * north, i * per, (i + 1) * per);
  });
  geometry.setAttribute('columnZ', new THREE.BufferAttribute(columnZ, 1));
  geometry.setIndex(index);
  geometry.computeBoundingSphere();
  geometry.boundingSphere.radius += 60;
  const material = new THREE.ShaderMaterial({
    name: 'tide-walls',
    uniforms: { ...shared, ...uniforms, uTide: tide.uTide, uFleet: { value: drownedFleet() },
      uWallHead: { value: new THREE.Vector4(0, 0, 0, 0) } },
    side: THREE.DoubleSide,
    vertexShader: /* glsl */`${NOISE}${WALL_VOLUME}
uniform float uTime; uniform vec4 uWallHero;
attribute vec3 kind;
attribute float columnZ;
uniform vec4 uTide;
varying vec3 vAt; varying float vFace, vLip; varying vec2 vOut;
void main() {
  // Keep the thickness of the lip and the backing sheet when the inner faces close in.
  float original = clamp((position.x - ${c.x.toFixed(2)}) / ${(c.z - c.x).toFixed(2)}, 0., 1.);
  float x = position.x + mix(uCorridor.x - ${c.x.toFixed(2)}, uCorridor.z - ${c.z.toFixed(2)}, original);
  // The existing side sheet must stay beyond the eye, even during a lunge.
  if (kind.x > 5.5) {
    float side = sign(x - .5 * (uCorridor.x + uCorridor.z));
    x += side * max(0., (cameraPosition.x - x) * side + .35);
  }
  if (kind.x > 1.5) {
    vLip = position.y;
    vFace = kind.x;
    vOut = vec2(0.);
    vAt = vec3(x, mix(uWallY.x + (kind.x < 2.5 ? .115 : -.04), wallTop(), position.y), position.z);
    gl_Position = projectionMatrix * viewMatrix * vec4(vAt, 1.);
    return;
  }
  float top = wallTop(), ground = uWallY.x - .5, share = kind.x < .5 ? position.y : 1.;
  float rimLift = 0.;
  if (uTide.w > 0.) {
    const float band = ${WALL.step.toFixed(2)};
    float reached = smoothstep(columnZ - band, columnZ + band, uTide.z);
    float returned = mix(max(uTide.y + .4, uWallY.x + 5.), ground, smoothstep(0., 1., uFall));
    // Once the whole rim has risen, ease the interior rows onto their middle-tide
    // parameterisation before the LOD switch. Keep the rim at the same height.
    float settled = smoothstep(uCorridor.w + 1. + band, ${WALL.done.toFixed(2)}, uTide.z);
    rimLift = reached * (returned - top) * (1. - settled);
    top = mix(top, returned, reached * settled);
  }
  vec3 p = vec3(x, ground + (top - ground) * share, position.z);
  vec2 out_ = kind.yz;
  if (kind.x > .5) p.y = top + (position.y - 1.) * (1. - uFall);
  // A rolling ridge folds in as it breaks. Both copies of the seam
  // (face and cap) follow the same displacement.
  float swell = vnoise(p.xz * .21 + vec2(.24, -.32) * uTime);
  float chop = vnoise(p.zx * .67 - vec2(.41, .34) * uTime);
  float curl = smoothstep(.69, 1., share) * (1. - uFall);
  p.y += curl * (.13 + .9 * swell + .47 * chop);
  p.xz -= out_ * ((swell - .42) * .29 * share + curl * (.19 + .54 * chop));
  vLip = share;
  // Her body near the face bulges it toward the corridor.
  float bulge = 0.;
  for (int i = 0; i < ${CAPSULES}; i++) {
    vec4 s = uSerpent[i];
    if (s.w <= 0.) continue;
    float d = length(p - s.xyz) - s.w;
    bulge = max(bulge, (1. - smoothstep(0., 3.5, d)) * min(s.w * .45, 1.6));
  }
  p.xz -= out_ * bulge * (kind.x < .5 ? 1. : .4);
  // Where he leans against the wall the water yields round his shoulders, even during her swell.
  if (uWallHero.w > 0.) {
    vec3 gap = p - uWallHero.xyz;
    float push = max(0., .78 - dot(gap.xz, out_));
    // Keep the foot against the bank. Pulling it back past the bank exposes a patch of rock through the foam.
    float bank = max(0., dot(position.xz - p.xz, out_) + .015);
    p.xz += out_ * min(push, bank) * (1. - smoothstep(1.2, 2.6, length(gap)));
  }
  // Falling: the face leans into the corridor as the top drops.
  p.y += rimLift * smoothstep(.69, 1., share);
  p.xz -= out_ * uFall * (p.y - ground) * .6;
  vFace = kind.x;
  vOut = out_;
  vAt = p;
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.);
}`,
    fragmentShader: /* glsl */`${NOISE}${AIR}${WALL_VOLUME}
uniform sampler2D uFleet;
uniform vec4 uCrossFoam;
uniform float uTime; uniform vec2 uWallDetail; uniform vec4 uWallHero, uWallHead;
uniform vec3 uSeaDeep, uSeaShoal, uSeaClear, uSeaFoam, uSeaGlint;
varying vec3 vAt; varying float vFace, vLip; varying vec2 vOut;
// A wake against the far side of the same charge. Narrow teeth open into
// violet foam at glint time. No additional cast, particle system or floor mark.
vec3 echoFoam(vec3 c) {
  float span = uCrossFoam.z;
  if (span <= 0. || abs(vAt.x - uCrossFoam.x) > 2.) return c;
  float dz = abs(vAt.z - uCrossFoam.y);
  if (dz >= span) return c;
  float age = uCrossFoam.w;
  float h = vAt.y - uWallY.x;
  float swell = smoothstep(-28., 0., age);
  float beat = max(0., age);
  float ridge = 1.5 + .22 * cos(dz * 4. - age * .43) - .31 * dz + .05 * beat;
  float water = 1. - smoothstep(.22, 1.15, abs(h - ridge));
  float edge = 1. - smoothstep(span - .34, span, dz);
  float ripple = vnoise(vAt.zy * vec2(7., 11.) - vec2(0., uTime * 4.));
  float d = abs(h - ridge - (ripple - .5) * .14);
  float thorn = abs(fract(3. * dz / span + .08 * beat) - .5);
  float crest = 1. - smoothstep(.03, .12, abs(d - .52 * thorn));
  float flash = step(0., age) * (1. - smoothstep(2., 11., beat));
  float lit = water * edge * swell;
  c = mix(c, vec3(.028,.035,.135), lit * (.48 + .36 * flash));
  c += lit * (.2 + .5 * ripple + crest) * vec3(.075,.14,.22);
  return c + lit * flash * (.24 + 1.5 * crest) * vec3(.85,.27,1.6);
}
// The walls' own glass: her sea's turquoise, a little of the hour's water in it.
const vec3 WALL_DEEP = vec3(.015, .24, .30), WALL_CLEAR = vec3(.28, .86, .80);
void main() {
  // Looking west from the sand the short return against the Crown
  // catches the same light and foam as the face, right up to the rock.
  bool end = vFace > 2.5 && vFace < 3.5;
  if (end && (uWallHero.w == 0. || cameraPosition.z >= uCorridor.w)) discard;
  // The face, underside and foot can all be the nearest surface on one ray.
  // Use a single point for their optical detail. The physical depth and the
  // hero's window still use the original surface.
  vec3 v = normalize(vAt - cameraPosition);
  float side = cameraPosition.x < .5 * (uCorridor.x + uCorridor.z) ? -1. : 1.;
  float bank = side < 0. ? uCorridor.x : uCorridor.z;
  float outside = side * (cameraPosition.x - bank);
  float blend = smoothstep(-1.9, -.6, outside)
              * (1. - smoothstep(wallTop() - 1.2, wallTop(), cameraPosition.y))
              * smoothstep(-1.65, -.55, (vAt.x - bank) * side)
              * uWallHero.w;
  bool sheet = vFace > 1.5 && !end;
  if (end || (sheet && vFace > 2.5 && vFace < 5.5)) blend = 0.;
  vec3 backing = vec3(0.);
  if (sheet) {
    if (uWallHero.w == 0.) discard;
    if (vFace > 4.5 && vFace < 5.5 && cameraPosition.z <= vAt.z) discard;
    if (vFace > 5.5 && (cameraPosition.x - vAt.x) * (uCorridor.x + uCorridor.z - 2. * vAt.x) <= 0.) discard;
    float depth = length(vAt.xz - clamp(vAt.xz, uCorridor.xy, uCorridor.zw));
    float light = vnoise(vAt.xz * 1.6 + uTime * .4);
    float rise = smoothstep(uWallY.x, uWallY.y, vAt.y);
    // A cut near face reveals the foot of the water behind it, right down to the sand.
    if (vFace < 2.5) {
      // Match the rounded corners of the wall, including their compression during the squeeze.
      vec2 radius = vec2((uCorridor.z - uCorridor.x) / 7., 4.);
      vec2 q = (vAt.xz - clamp(vAt.xz, uCorridor.xy + radius, uCorridor.zw - vec2(radius.x, 0.))) / radius;
      if (vAt.z > uCorridor.w || dot(q, q) < 1.) discard;
      backing = mix(WALL_DEEP, WALL_CLEAR, .22 + .18 * light);
    } else backing = mix(uSeaDeep * .4, uSeaClear, (.3 + .3 * light) * exp(-depth) + .64 * rise);
    if (blend <= 0.) {
      gl_FragColor = vec4(vFace > 5.5 ? echoFoam(backing) : backing, 1.);
      return;
    }
  }
  // The face looks into the corridor, the lip up: smooth normals, no facets of the grid.
  // At the outer edge he may put the camera behind the water. Look through the near wall into the fight.
  if (uWallHero.w > 0. && dot(cameraPosition.xz - vAt.xz, vOut) > 0. && vAt.y > uWallY.x + .09) {
    // From inside a curved bank keep water on rays which only see the back of the bank.
    // The corridor and anything at the rider's height must stay clear.
    vec3 d = vAt - cameraPosition;
    vec2 foot = cameraPosition.xz + d.xz * ((uWallY.x - cameraPosition.y) / min(-.001, d.y));
    bool inside = foot.x > uCorridor.x && foot.x < uCorridor.z && foot.y > uCorridor.y;
    if (inside || vAt.y >= uWallHero.y - 1.) discard;
  }
  vec3 n = sheet ? vec3(-side, 0., 0.) : end ? vec3(0., 0., -1.) : normalize(mix(vec3(-vOut.x, 0., -vOut.y), vec3(-vOut.x * .3, 1., -vOut.y * .3), step(.5, vFace)));
  // When the eye is almost parallel to the bank the ripples can still cross his face.
  // Cut only the sliver in front of his silhouette, leaving the swell behind him.
  if (!sheet && uWallHero.w > 0.) {
    vec3 hero = uWallHero.xyz - cameraPosition;
    float depth = dot(hero, v);
    if (length(vAt - cameraPosition) < depth) {
      float gap = length((hero - v * depth) * vec3(1., .52, 1.));
      float grain = fract(52.982 * fract(dot(gl_FragCoord.xy, vec2(.06711, .00584))));
      float clearHead = 0.;
      // Only soften the existing window on the near side skin, looking along it.
      // The back sheet, cap and foot remain closed even if the head crosses the bank.
      if (gap < .86 && vFace < .5 && vAt.y > uWallY.x + .115 && uWallHead.w * vOut.x > 0.) {
        // The joint sits below the centre of the visible head.
        vec3 head = uWallHead.xyz + vec3(0., .09, 0.) - cameraPosition;
        float along = dot(head, v);
        float radius = length(head - along * v);
        clearHead = abs(uWallHead.w) * smoothstep(.74, .89, abs(v.z))
                  * smoothstep(.4, .9, sign(uWallHead.w) * vOut.x)
                  * (1. - smoothstep(.72, .86, gap))
                  * smoothstep(.03, .23, along - length(vAt - cameraPosition))
                  * (1. - smoothstep(.18, .24, radius));
      }
      if (clearHead >= 1. || grain > smoothstep(.42, .86, gap) * (1. - clearHead)) discard;
    }
  }
  vec3 surface = vAt, entry = vAt;
  float lip = vLip;
  if (blend > 0.) {
    // A gently curving curtain about four metres behind the bank. At grazing
    // angles the curve limits the ray to about seven metres, never 1 / v.x.
    float reach = (4.2 - clamp(outside, -2., 1.5)) * inversesqrt(.34 + .66 * v.x * v.x);
    vec3 atDepth = cameraPosition + v * reach;
    float high = max(.1, wallTop() - uWallY.x);
    // Roll off at the foot and lip, retaining the same foam through both joins.
    float raw = atDepth.y - uWallY.x;
    float y = .5 * (raw + sqrt(raw * raw + .12));
    float drop = high - y;
    y = high - .5 * (drop + sqrt(drop * drop + .16));
    atDepth.y = uWallY.x + y;
    float lens = sheet ? 1. : blend;
    surface = mix(surface, atDepth, lens);
    lip = mix(lip, y / high, lens);
    n = normalize(mix(n, vec3(-side, 0., 0.), lens));
    // Keep the shadow on the real side of the trench. At grazing angles
    // approach the nearest point on that side without a division by v.x.
    float start = min(reach, max(-outside, 0.) * inversesqrt(.04 + v.x * v.x));
    vec3 onBank = cameraPosition + start * v;
    onBank.x = bank + side * max(0., outside);
    entry = mix(entry, onBank, lens);
  }
  // Look into the water, beyond a thin, shifting skin. Sample the wreck
  // deeper than the fish. Neither layer follows the camera on a turn.
  vec2 centre = (uCorridor.xy + uCorridor.zw) * .5;
  vec2 axis = surface.xz - centre;
  float h = surface.y - uWallY.x;
  float along = atan(axis.x, -axis.y) * 15.9155;
  vec2 uv = vec2(along, h);
  float drift = vnoise(uv * vec2(.39,.82) + vec2(-.24,.49) * uTime);
  float chop = vnoise(uv * vec2(1.76,2.37) + vec2(.31,1.05) * uTime);
  vec2 bend = vec2(drift - .5, chop - .5);
  float up = smoothstep(0., 1., lip);
  float sun = smoothstep(.53, .998, dot(normalize(v + vec3(0., .17, 0.)), uSun));
  float warm = uSunsetBands * (.12 + sun * .83);
  vec3 beam = mix(vec3(.28, .93, .92), vec3(1.8, .98, .39), warm);
  vec3 abyss = vec3(.009, .068, .136);
  vec3 c = mix(abyss, vec3(.015,.48,.58), .13 + .78 * up);
  float shaft = along + h * (.32 - .48 * uSun.x) + drift * .43;
  float rays = vnoise(vec2(shaft * .25, uTime * .065)) * .7
             + vnoise(vec2(shaft * 1.47, h * .115 - uTime * .16)) * .3;
  c += beam * (.045 + smoothstep(.38, .85, rays) * .43 + .32 * sun) * (.16 + .84 * up);
  c = mix(c, uHorizonSun, warm * (.05 + up * .33));
  float shadow = 0.;
  if (uWallDetail.y > 0.) {
    vec2 deep = axis + v.xz * 5.3;
    vec2 near = axis + v.xz * 1.75;
    float wreck = texture2D(uFleet, vec2(.5 + atan(deep.x,-deep.y) * .159155 + bend.x * .0026,
                                       (h + 3.6 * v.y + bend.y * .11) * .08)).r;
    float fish = texture2D(uFleet, vec2(.5 + atan(near.x,-near.y) * .159155 - .007 * uTime + bend.x * .001,
                                      (h + 1.65 * v.y + .17 * sin(along * 1.9 + uTime * 2.) + bend.y * .1) * .08)).g;
    c = mix(c, abyss, (.54 * wreck + .71 * fish * (1. - .6 * wreck)) * (1. - smoothstep(.76, 1., up)));
    float stripe = smoothstep(.7, .93, rays) * (.22 + drift);
    c += beam * (.03 + stripe * .27 + .11 * smoothstep(.65, .93, chop)) * (.37 + up);
  }
  // Her shadow in the water: dark where the ray passes her, softer and fainter the deeper she swims.
  if (uWallDetail.x > 0. && (vFace < .5 || end || blend > 0.)) {
    vec3 exitAt = entry + v * wallExit(entry + v * .02, v);
    vec2 s = serpentNear(entry, exitAt);
    float soft = .16 + s.y * .13, fade = exp(-s.y * .05);
    float shade = (1. - smoothstep(-soft * .5, soft, s.x)) * fade;
    shadow = shade;
    c += beam * .07 * (1. - smoothstep(.0, 1.8, s.x));
    c = mix(c, vec3(.002, .024, .052), min(1., shade * 1.09));
    // One broken lip round the whole breach. Separate rings round snout and head looked like a bullseye.
    float skin = 1e3;
    for (int i = 0; i < ${CAPSULES}; i++) {
      vec4 q = uSerpent[i];
      if (q.w <= 0.) continue;
      skin = min(skin, length(entry - q.xyz) - q.w);
    }
    if (skin < .7) {
      vec2 uv = vec2(surface.x + surface.z, surface.y);
      float eddy = vnoise(uv * 3. + vec2(uTime, uTime * 2.));
      float lace = vnoise(uv * 11. - uTime * 3.);
      float edge = abs(skin + .52 * (eddy - .5) + .18 * (lace - .5));
      c = mix(c, uSeaFoam, (1. - smoothstep(.03, .2 + .28 * lace, edge)) * (.55 + .45 * eddy));
    }
  }
  // The face reflects the sky a little, more at a glancing look.
  float fres = .02 + .22 * pow(1. - abs(dot(n, v)), 5.);
  c = mix(c, skyColor(reflect(v, n)), fres * (vFace < .5 ? 1. : mix(.6, 1., blend)));
  // The rim breaks into patches. The same froth spreads across the
  // sand on the other side of the join. Keep the breach readable.
  float streak = vnoise(vec2(along * 1.9 + drift, h * .45 + uTime * 1.21));
  float lace = vnoise(uv * vec2(5., 6.) - vec2(.6, -2.1) * uTime);
  float froth = drift * .38 + chop * .37 + lace * .25;
  float curl = smoothstep(.83, 1.06, lip + .15 * (froth - .5));
  float veil = smoothstep(.57, .99, streak) * smoothstep(.31, 1., up) * (.13 + .58 * chop);
  float foam = max(veil, curl * (.24 + smoothstep(.33, .78, froth)));
  float surge = smoothstep(.28, .83, froth);
  float foot = 1. - smoothstep(-.24, .12 + surge * surge * 1.08, h);
  c += vec3(.018,.19,.24) * (1. - smoothstep(.0, 1.34, h)) * (.33 + froth);
  foam = max(foam, foot * (.07 + surge) + smoothstep(.73,.91, lace) * foot);
  foam = max(foam, uFall * smoothstep(.4, .7, vnoise(surface.xz * .9 + surface.y * .5 - uTime * 2.)));
  vec3 white = mix(uSeaFoam, vec3(1.65, .97, .61), warm * .85);
  c = mix(c, white, clamp(foam, 0., 1.) * (1. - .75 * shadow));
  c += white * smoothstep(.68, .87, froth) * (.12 + 1.5 * curl) * (1. - shadow);
  // Keep the existing glint at its real world point, independent of parallax.
  if (sheet) {
    vec3 sea = mix(backing, air(c, surface), blend);
    gl_FragColor = vec4(vFace > 5.5 ? echoFoam(sea) : sea, 1.);
  } else gl_FragColor = vec4(air(echoFoam(c), surface), 1.);
}`
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = 'tide-walls';
  mesh.castShadow = false;
  mesh.receiveShadow = false;
  return mesh;
}

/** Her material keeps out of the walls' water: what of her is inside it is not drawn (the walls show her shadow). */
export const SERPENT_CLIP = { head: WALL_VOLUME, albedo: 'if (inWalls(vAt)) discard;\n' };

// ---------------------------------------------------------------- spray

/** Spray: `count` points thrown up where the uniforms say: at the foot of the walls, on the curl, at a breach. */
export function makeSpray(uniforms, count = 600, swimmer = new THREE.Vector3(0, -1e5, 0)) {
  const seed = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) { seed[i * 3] = Math.random(); seed[i * 3 + 1] = Math.random(); seed[i * 3 + 2] = Math.random(); }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(seed, 3));
  geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e5);
  const material = new THREE.ShaderMaterial({
    name: 'tide-spray',
    uniforms: { ...shared, ...uniforms, ...tide, uBreach: { value: new THREE.Vector4(0, -100, 0, 0) }, uSwimmer: { value: swimmer } },
    transparent: true, depthWrite: false,
    vertexShader: /* glsl */`${WALL_VOLUME}${TIDE}
uniform float uTime; uniform vec4 uBreach; uniform vec3 uSwimmer;
varying float vOpacity;
void main() {
  vec3 s = position;
  float life = fract(s.z + uTime * (.5 + s.y * .4));
  vec3 p;
  if (s.x < .55) {
    // Along the walls' foot and lip.
    float k = s.x / .55, len = (uCorridor.z - uCorridor.x) * 2. + (uCorridor.w - uCorridor.y) * 2.;
    float along = k * len, side = (uCorridor.w - uCorridor.y);
    vec2 at = along < side ? vec2(uCorridor.x, uCorridor.w - along) : along < side + (uCorridor.z - uCorridor.x) ? vec2(uCorridor.x + along - side, uCorridor.y) : vec2(uCorridor.z, uCorridor.y + along - side - (uCorridor.z - uCorridor.x));
    float high = step(.5, s.y);
    p = vec3(at.x, mix(uWallY.x, wallTop(), high), at.y) + vec3(sin(s.z * 40.) * .6, life * (high > .5 ? -4. : 2.5) * (1. - life * .5), cos(s.z * 37.) * .6);
  } else if (s.x < .8) {
    // On the curl's lip.
    float x = mix(-200., 200., (s.x - .55) / .25);
    p = vec3(x + sin(s.z * 50.) * 2., uTide.x + (uTide.y - uTide.x + uTide.w) * 1.05 + life * 3. - life * life * 4., uTide.z + 1. + life * 3.);
  } else {
    // A breach: thrown out of the face where she comes through.
    float a = s.y * 6.2832, r = uBreach.w * (.6 + life * 1.4);
    p = uBreach.xyz + vec3(cos(a) * r * .48, life * (1. - life) * 3. * uBreach.w + sin(a) * r * .28, sin(a) * r);
    life = uBreach.w > 0. ? life : 1.;
  }
  vec4 view = viewMatrix * vec4(p, 1.);
  // A step into the wall throws up a fan of white water. Keep its edges, clear the spray over his cloak.
  vec3 hero = (viewMatrix * vec4(uSwimmer, 1.)).xyz;
  vec2 gap = view.xy * (hero.z / min(view.z, -.01)) - hero.xy;
  float clear = smoothstep(.44, .94, length(gap * vec2(1., .55)));
  vOpacity = (1. - life) * clear;
  gl_Position = projectionMatrix * view;
  gl_PointSize = (1. - life) * 260. / max(-view.z, 1.);
}`,
    fragmentShader: /* glsl */`
uniform vec3 uSeaFoam;
varying float vOpacity;
void main() {
  vec2 q = gl_PointCoord - .5;
  float a = (1. - smoothstep(.3, .5, length(q))) * vOpacity * .85;
  if (a < .02) discard;
  gl_FragColor = vec4(uSeaFoam, a);
}`
  });
  const points = new THREE.Points(geometry, material);
  points.name = 'tide-spray';
  points.frustumCulled = false;
  return points;
}
