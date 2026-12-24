// The crag's own meshes, from its rules (src/levels/isle/meadow/crag.js): each stack a prism of flat faces from the
// sea floor to its top, leaning out a little above the path; each ramp a ledge of stone with a lip, laid along its
// line. The land's material, so grass grows on the tops and the rock is the land's rock.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { FALL, POOL, RAMPS, STACKS, crag, nearCrag } from '../../../../../levels/isle/meadow/crag.js';
import { BOWL, CRAG_FLOOR } from '../../../../../levels/isle/meadow/land.js';
import { AIR, ASH, NOISE } from '../../../../light.js';
import { air } from '../../../../mood.js';

/** Whether the land's own mesh leaves (x, z) to the crag's meshes. */
export const cragOwns = (x, z) => { if (!nearCrag(x, z)) return false; const c = crag(x, z); return c !== null && c >= CRAG_FLOOR; };

const BOTTOM = -6;

/** A stack: its outline extruded, its upper half leaning out from the cluster's middle, faces flat, a flat top. */
function stackGeometry(s, middle) {
  const pos = [], out = Math.atan2(s.z - middle.z, s.x - middle.x), n = s.corners.length;
  // Rings every 5 to 7 m, each corner of each ring pushed on its own: the faces break into broad facets, as old
  // sea rock does, never a prism's clean sides. Only inwards above the foot, so no rock stands on a ledge.
  const levels = [BOTTOM];
  for (let y = 2.5; y < s.top - 2; y += 5.5 + 1.5 * Math.sin(y * 1.3 + s.top)) levels.push(y);
  levels.push(s.top);
  const ring = (y, k) => {
    const up = Math.max(0, y) / 46, lean = up * up * .6;
    return s.corners.map(([cx, cz], i) => {
      const h = Math.sin(i * 12.9898 + k * 78.233 + s.top * 3.1) * 43758.5453, jitter = (h - Math.floor(h));
      // The top's rim is rounded in a little: grass hangs over a worn edge, not a cut one.
      const pull = k === 0 ? 1.04 : k === levels.length - 1 ? .9 : 1 - jitter * .16;
      return [s.x + (cx - s.x) * pull + Math.cos(out) * lean, y, s.z + (cz - s.z) * pull + Math.sin(out) * lean];
    });
  };
  const rings = levels.map((y, k) => ring(y, k));
  for (let k = 0; k < rings.length - 1; k++) {
    for (let i = 0; i < n; i++) {
      const a = rings[k][i], b = rings[k][(i + 1) % n], c = rings[k + 1][i], d = rings[k + 1][(i + 1) % n];
      pos.push(...a, ...b, ...c, ...b, ...d, ...c);
    }
  }
  const top = rings.at(-1), mid = [top.reduce((t, p) => t + p[0], 0) / n, s.top, top.reduce((t, p) => t + p[2], 0) / n];
  for (let i = 0; i < n; i++) pos.push(...mid, ...top[(i + 1) % n], ...top[i]);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  return g;
}

/** A ramp: a ledge of stone along its line, its top flat at the rules' height, its outer side a rough lip down. */
function rampGeometry(r) {
  const pos = [], { points, half } = r;
  // The ledge's sideways at each point: across its line, in x/z (points are [x, z, y]).
  const side = i => {
    const q = points[Math.min(points.length - 1, i + 1)], o = points[Math.max(0, i - 1)];
    const dx = q[0] - o[0], dz = q[1] - o[1], len = Math.hypot(dx, dz) || 1;
    return [-dz / len, dx / len];
  };
  for (let i = 0; i < points.length - 1; i++) {
    const [ax, az, ay] = points[i], [bx, bz, by] = points[i + 1], [nx, nz] = side(i), [mx, mz] = side(i + 1);
    const a0 = [ax - nx * half, ay, az - nz * half], a1 = [ax + nx * half, ay, az + nz * half];
    const b0 = [bx - mx * half, by, bz - mz * half], b1 = [bx + mx * half, by, bz + mz * half];
    // The walking top, then both sides down 1.6 m: a slab that hangs on the rock.
    pos.push(...a0, ...a1, ...b0, ...a1, ...b1, ...b0);
    for (const [p, q] of [[a0, b0], [b1, a1]]) {
      const pl = [p[0], p[1] - 1.6, p[2]], ql = [q[0], q[1] - 1.6, q[2]];
      pos.push(...p, ...q, ...pl, ...q, ...ql, ...pl);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  return g;
}

export function makeCrag(material) {
  const middle = { x: STACKS.reduce((t, s) => t + s.x, 0) / STACKS.length, z: STACKS.reduce((t, s) => t + s.z, 0) / STACKS.length };
  const geometry = mergeGeometries([...STACKS.map(s => stackGeometry(s, middle)), ...RAMPS.map(rampGeometry)]);
  const mesh = new THREE.Mesh(geometry, material);
  mesh.receiveShadow = mesh.castShadow = true;
  mesh.name = 'crag';
  return mesh;
}

/**
 * The waterfall out of the cleft and its pool. Before the meadow's fire the water hangs still and pale; the colour
 * wave sets it running (world.md: "течёт вода"), read from the same lit circles as the ash.
 */
export function makeWater(shared) {
  const group = new THREE.Group();
  const uniforms = { uTime: shared.uTime, uLive: shared.uLive, uLiveBox: shared.uLiveBox, uAsh: shared.uAsh, ...air };
  const fall = new THREE.Mesh(new THREE.PlaneGeometry(FALL.width, FALL.top - POOL.water, 1, 24)
    .translate(0, (FALL.top + POOL.water) / 2, 0), new THREE.ShaderMaterial({
    uniforms, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    vertexShader: /* glsl */`
varying vec2 vUv; varying vec3 vAt;
void main() {
  vUv = uv; vec3 p = position;
  // The fall leans out from the rock as it drops, and spreads at its foot.
  float drop = 1. - uv.y;
  p.x *= 1. + drop * .6;
  p.z += drop * drop * 1.4;
  vAt = (modelMatrix * vec4(p, 1.)).xyz;
  gl_Position = projectionMatrix * viewMatrix * vec4(vAt, 1.);
}`,
    fragmentShader: /* glsl */`
varying vec2 vUv; varying vec3 vAt; uniform float uTime;
${NOISE}${AIR}${ASH}
void main() {
  float live = uAsh.x > 0. ? liveAt(vAt.xz) : 1.;
  // Streaks that run down: still while the meadow is ash, running once its fire has lit it.
  float t = uTime * mix(.0, 1.6, live);
  float streak = vnoise(vec2(vUv.x * 9., vUv.y * 3. + t * 2.)) * .6 + vnoise(vec2(vUv.x * 23., vUv.y * 7. + t * 3.4)) * .4;
  float edge = smoothstep(0., .18, vUv.x) * smoothstep(1., .82, vUv.x);
  vec3 c = mix(vec3(.55, .66, .74), vec3(.92, .96, 1.), streak);
  c = ashen(c, vAt);
  float foam = smoothstep(.12, 0., vUv.y);
  c = mix(c, vec3(1.), foam * .7);
  // Close to the eye the falling water thins away: the eye may stand in it without the picture going white.
  float near = smoothstep(1.2, 4.5, distance(cameraPosition, vAt));
  gl_FragColor = vec4(air(c, vAt), edge * (.45 + .45 * streak + foam * .3) * near);
}`
  }));
  // Facing out of the cleft, to the east.
  fall.position.set(FALL.x + .6, 0, FALL.z);
  fall.rotation.y = Math.PI / 2;
  fall.renderOrder = 3;
  const pool = new THREE.Mesh(new THREE.CircleGeometry(POOL.r + .3, 32).rotateX(-Math.PI / 2).translate(POOL.x, POOL.water, POOL.z),
    new THREE.ShaderMaterial({
      uniforms, transparent: true, depthWrite: false,
      vertexShader: 'varying vec3 vAt; void main() { vAt = (modelMatrix * vec4(position, 1.)).xyz; gl_Position = projectionMatrix * viewMatrix * vec4(vAt, 1.); }',
      fragmentShader: /* glsl */`
varying vec3 vAt; uniform float uTime;
${NOISE}${AIR}${ASH}
void main() {
  float live = uAsh.x > 0. ? liveAt(vAt.xz) : 1.;
  float d = length(vAt.xz - vec2(${FALL.x.toFixed(2)}, ${FALL.z.toFixed(2)}));
  float rings = .5 + .5 * sin(d * 5. - uTime * 4. * live);
  vec3 c = mix(vec3(.16, .3, .36), vec3(.5, .68, .74), rings * smoothstep(4., 0., d) * .6 + .2);
  gl_FragColor = vec4(air(ashen(c, vAt), vAt), .82);
}`
    }));
  pool.renderOrder = 2;
  group.add(fall, pool);
  return { group };
}

/**
 * The fire bowl on the high stack's north rim: a broad stone bowl on a step, cold and ashen until Flick goes in;
 * then a column of gold fire stands in it and warm air rises from it (the way of the first flight).
 */
// The cold bowl's thread of smoke: its height over the bowl and how far it leans down the wind at its top.
const SMOKE_TALL = 34, SMOKE_LEAN = 10;

export function makeBowl(stoneMaterial, kit) {
  const group = new THREE.Group();
  const profile = [[0, 0], [1.25, 0], [1.4, .35], [1.1, .6], [1.25, .75], [2.1, 1.25], [2.25, 1.5], [2.0, 1.55], [1.6, 1.25], [0, 1.15]]
    .map(([r, y]) => new THREE.Vector2(r, y));
  const bowl = new THREE.Mesh(new THREE.LatheGeometry(profile, 12), stoneMaterial);
  bowl.castShadow = bowl.receiveShadow = true;
  const step = new THREE.Mesh(new THREE.CylinderGeometry(2.9, 3.2, .5, 8).translate(0, -.2, 0), stoneMaterial);
  step.receiveShadow = true;
  group.add(step, bowl);
  const fireUniforms = { uTime: kit.shared.uTime, uLit: { value: 0 } };
  // The fire: broad ribbons that turn upwards round each other, orange at their edges and tips, gold inside, white
  // only in a small heart at the root; one sees through them. Exposure low enough that it keeps its colour.
  const ribbons = [];
  for (let i = 0; i < 6; i++) {
    const g = new THREE.PlaneGeometry(1.7, 5.2, 1, 20).translate(0, 2.6 + 1.1, 0).rotateY(i / 6 * Math.PI);
    const seed = new Float32Array(g.attributes.position.count).fill(i);
    g.setAttribute('aRibbon', new THREE.BufferAttribute(seed, 1));
    ribbons.push(g);
  }
  const fire = new THREE.Mesh(mergeGeometries(ribbons), new THREE.ShaderMaterial({
    uniforms: fireUniforms, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    vertexShader: /* glsl */`
uniform float uTime, uLit; attribute float aRibbon; varying vec2 vUv; varying float vUp; varying float vSeed;
void main() {
  vUv = uv; vSeed = aRibbon; vec3 p = position; vUp = uv.y;
  // Each ribbon twists as it rises and leans with its own sway; the whole grows with the fire.
  float turn = vUp * (2.2 + .4 * sin(aRibbon * 2.1)) + uTime * (.9 + .15 * aRibbon);
  float c = cos(turn), s = sin(turn);
  p.xz = mat2(c, -s, s, c) * p.xz * (1. - .55 * vUp);
  p.x += sin(uTime * 2.3 + aRibbon * 1.7 + vUp * 4.) * .35 * vUp;
  p.y = 1.1 + (p.y - 1.1) * uLit * (.8 + .25 * sin(uTime * 3.7 + aRibbon));
  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.);
}`,
    fragmentShader: /* glsl */`
uniform float uTime, uLit; varying vec2 vUv; varying float vUp; varying float vSeed;
float h(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float n(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
void main() {
  float across = abs(vUv.x - .5) * 2.;
  // A tongue: thick at its middle, frayed at its edges by noise that runs upwards, thinning to a point at the top.
  float fray = n(vec2(vUv.x * 4. + vSeed * 3., vUp * 6. - uTime * 2.6)) * .55 + n(vec2(vUv.x * 9., vUp * 13. - uTime * 4.1)) * .45;
  float tongue = smoothstep(1., .25, across + vUp * .7 - fray * .45) * (1. - smoothstep(.55, 1., vUp));
  vec3 gold = vec3(1.05, .62, .16), orange = vec3(.95, .32, .06), heart = vec3(1.25, 1.1, .8);
  vec3 c = mix(gold, orange, smoothstep(.2, .9, across + vUp * .6));
  c = mix(c, heart, smoothstep(.35, 0., vUp) * smoothstep(.5, 0., across) * .8);
  gl_FragColor = vec4(c * tongue * uLit * .32, 1.);
}`
  }));
  fire.renderOrder = 3;
  group.add(fire);
  // The cold bowl's thread: one thin line of pale smoke leaning in the wind, with a rare gold spark climbing it, seen
  // from the court, the meadow and every rest of the way up. The way to the fire; it goes when the fire burns.
  const smokeUniforms = { uTime: kit.shared.uTime, uSmoke: { value: 1 } };
  // One strip that always turns to the eye round its upright: a column of smoke, never a flat card seen edge on.
  const smoke = new THREE.Mesh(new THREE.PlaneGeometry(1, 1, 1, 48).translate(0, .5, 0), new THREE.ShaderMaterial({
    uniforms: smokeUniforms, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    vertexShader: /* glsl */`
uniform float uTime; varying vec2 vUv; varying float vUp;
void main() {
  vUv = uv; vUp = uv.y;
  float up = vUp;
  // Its spine: up over the bowl, leaning down the wind as it climbs, wavering slowly.
  vec3 spine = vec3(up * up * ${SMOKE_LEAN.toFixed(1)} + sin(uTime * .45 + up * 6.) * .7 * up,
    1.2 + up * ${SMOKE_TALL.toFixed(1)}, sin(uTime * .35 + up * 4.5 + 1.3) * .6 * up);
  // Thin at the bowl, spreading as it rises.
  float wide = .7 + up * 3.6;
  vec4 at = modelMatrix * vec4(spine, 1.);
  vec3 toEye = cameraPosition - at.xyz; toEye.y = 0.;
  vec3 side = normalize(cross(vec3(0., 1., 0.), normalize(toEye + vec3(1e-4, 0., 0.))));
  at.xyz += side * position.x * wide;
  gl_Position = projectionMatrix * viewMatrix * at;
}`,
    fragmentShader: /* glsl */`
uniform float uTime, uSmoke; varying vec2 vUv; varying float vUp;
float h(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float n(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
void main() {
  float across = abs(vUv.x - .5) * 2.;
  // Puffs that climb and come apart: soft at its sides, broken up more the higher it goes.
  float puff = n(vec2(vUv.x * 2.5, vUp * 9. - uTime * .35)) * .6 + n(vec2(vUv.x * 6., vUp * 22. - uTime * .8)) * .4;
  float body = smoothstep(1., .1, across + (puff - .5) * (.5 + vUp)) * smoothstep(0., .05, vUp) * (1. - smoothstep(.6, 1., vUp));
  body *= .55 + .45 * puff;
  vec3 c = vec3(.84, .81, .88);
  // A gold spark now and then, climbing the thread: one at a time, about every six seconds.
  float cycle = fract(uTime / 6.3), at = cycle * .7 + .02;
  float spark = smoothstep(.012, 0., abs(vUp - at)) * smoothstep(.12, 0., across) * step(cycle, .5) * (1. - cycle * 2.);
  c = mix(c, vec3(2.2, 1.45, .45), spark);
  gl_FragColor = vec4(c, max(body * .55, spark) * uSmoke);
}`
  }));
  smoke.renderOrder = 3;
  smoke.frustumCulled = false;
  group.add(smoke);
  group.position.set(BOWL.x, BOWL.y, BOWL.z);
  let lit = 0;
  return {
    group,
    reset(run) {
      lit = run.lit?.includes('meadow') ? 1 : 0; fireUniforms.uLit.value = lit;
      smokeUniforms.uSmoke.value = 1 - lit; smoke.visible = !lit;
    },
    update(run, { dt }) {
      // Flick's jump: the fire takes two seconds after he goes in, and grows over two more.
      const want = run.lit?.includes('meadow') ? 1 : 0;
      lit += Math.sign(want - lit) * Math.min(Math.abs(want - lit), (dt || 0) / 2);
      fireUniforms.uLit.value = lit;
      smokeUniforms.uSmoke.value = 1 - Math.min(1, lit * 3);
      smoke.visible = smokeUniforms.uSmoke.value > .01;
      if (lit > .05) kit.shared.uFire.value.set(BOWL.x, BOWL.y + 2, BOWL.z, lit * 1.2);
    }
  };
}
