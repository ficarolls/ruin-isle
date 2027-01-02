// Light and motion that belongs to no body: warnings, sparks, leaves, dust and drifting seeds.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { levelOf } from '../levels/index.js';
import { SNAP_ADVANCE } from '../levels/isle/shore/narrow.js';
import { clamp } from '../geometry.js';
import { NOISE, WORLD, defaultWorld, shared, stone, world } from './light.js';
import { shape as markOf } from '../arsenal.js';
import { lifted, tossed } from './horde.js';

/** Of a low wave's warning, the share before the wave leaves the body: the Shadow's whirl. */
export const WHIRL = .4;
export const heroCues = new WeakMap(), fireCuts = new WeakMap(), bladePoses = new WeakMap();
/** Where the tip of Tavi's blade of light is this picture (hero.js), for the swing's arc to join it. */
export const lightTips = new WeakMap();
/** Where the Shadow burns and how strongly: it lights the stone round it. */
export const shadowGlow = { x: 0, y: 0, z: 0, power: 0, smoky: false };

export const rand = (a = 1, b) => b === undefined ? Math.random() * a : a + Math.random() * (b - a);
export const glowing = { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor };

// ---------------------------------------------------------------- particles: one draw for all
const MOST = 420, SHAPE = { leaf: 0, spark: 1, dust: 2, star: 3, crumb: 4, stoneDust: 5, flare: 6 };
const PARTICLE = { vx: 0, vy: 0, vz: 0, size: .1, grow: 0, life: .5, t: 0, color: [1, 1, 1], alpha: 1, spin: 0, flip: 0, long: 1, fall: 0, drag: 1, floor: -99, bounce: 0 };
class Bits {
  constructor() {
    const quad = new THREE.PlaneGeometry(1, 1), geometry = new THREE.InstancedBufferGeometry();
    geometry.index = quad.index;
    geometry.setAttribute('position', quad.attributes.position);
    this.place = new THREE.InstancedBufferAttribute(new Float32Array(MOST * 4), 4).setUsage(THREE.DynamicDrawUsage);
    this.paint = new THREE.InstancedBufferAttribute(new Float32Array(MOST * 4), 4).setUsage(THREE.DynamicDrawUsage);
    this.shape = new THREE.InstancedBufferAttribute(new Float32Array(MOST * 4), 4).setUsage(THREE.DynamicDrawUsage);
    geometry.setAttribute('aPlace', this.place);
    geometry.setAttribute('aPaint', this.paint);
    geometry.setAttribute('aShape', this.shape);
    // `uClear`: where the Keeper stands (xyz, his feet) and w 1 while no dust may veil him: dust nearer the eye than he is
    // leaves a soft gap where it would lie over him, so he stays whole and solid inside a cloud (dust behind him the
    // depth test already hides).
    this.clear = new THREE.Vector4();
    this.mesh = new THREE.Mesh(geometry, new THREE.ShaderMaterial({
      ...glowing,
      uniforms: { uClear: { value: this.clear } },
      vertexShader: /* glsl */`
attribute vec4 aPlace; attribute vec4 aPaint; attribute vec4 aShape; varying vec2 vP; varying vec4 vPaint; varying float vKind;
uniform vec4 uClear; varying vec3 vView, vFeet, vHead;
void main() {
  vP = position.xy * 2.; vPaint = aPaint; vKind = aShape.x;
  vec4 c = viewMatrix * vec4(aPlace.xyz, 1.);
  vec2 q = position.xy * vec2(aShape.w, 1.); float s = sin(aShape.y), k = cos(aShape.y);
  if (aShape.z > 0.) { q.x *= abs(cos(aShape.z)) * .8 + .2; }
  c.xy += vec2(q.x * k - q.y * s, q.x * s + q.y * k) * aPlace.w;
  vView = c.xyz;
  vFeet = (viewMatrix * vec4(uClear.xyz + vec3(0., .1, 0.), 1.)).xyz; vHead = (viewMatrix * vec4(uClear.xyz + vec3(0., 1.8, 0.), 1.)).xyz;
  gl_Position = projectionMatrix * c;
}`,
      fragmentShader: /* glsl */`
varying vec2 vP; varying vec4 vPaint; varying float vKind;
uniform vec4 uClear; varying vec3 vView, vFeet, vHead;
${NOISE}
// How much of this dust stays: none where it lies before the Keeper over his figure (a capsule from feet to head).
float keeperGap() {
  if (uClear.w <= 0. || !(vKind > 1.5 && vKind < 2.5 || vKind > 4.5)) return 1.;
  float depth = .5 * (vFeet.z + vHead.z);
  // Where the eye's ray through this point passes at his depth, and how far that is from his axis, in metres.
  vec2 at = vView.xy * (depth / min(vView.z, -.01)), axis = vHead.xy - vFeet.xy;
  float d = length(at - vFeet.xy - axis * clamp(dot(at - vFeet.xy, axis) / max(dot(axis, axis), 1e-4), 0., 1.));
  // A billow is a flat card at its middle's depth: one whose middle is level with him (or a little behind his axis)
  // still lies over his near side, so only dust well behind him keeps its own (the depth test hides it there).
  float before = smoothstep(-.9, -.1, vView.z - depth);
  return 1. - before * (1. - smoothstep(.5, 1.05, d)) * uClear.w;
}
void main() {
  float a; vec3 c = vPaint.rgb;
  if (vKind < .5) { a = step(abs(vP.x), (1. - vP.y * vP.y) * .85); c *= .8 + .4 * step(0., vP.x); gl_FragColor = vec4(c * a, a) * vPaint.a; }
  else if (vKind < 1.5) { a = smoothstep(1., .0, length(vP * vec2(1., 1.))); a *= a; gl_FragColor = vec4(c * a * 2. + vec3(1.) * a * a * a * 1.4, a * .3) * vPaint.a; }
  else if (vKind < 2.5) { float d = length(vP); a = smoothstep(1., .55, d) * .75; c *= .82 + .28 * smoothstep(-.5, .8, vP.y - vP.x * .5); gl_FragColor = vec4(c * a, a) * vPaint.a; }
  else if (vKind < 3.5) { float d = length(vP); a = smoothstep(1., 0., d) * .35 + smoothstep(.16, .0, abs(vP.x) * (1. + 3. * abs(vP.y))) * smoothstep(1., .2, abs(vP.y)) + smoothstep(.16, .0, abs(vP.y) * (1. + 3. * abs(vP.x))) * smoothstep(1., .2, abs(vP.x)); gl_FragColor = vec4(c * a * 1.6, a * .2) * vPaint.a; }
  else if (vKind < 4.5) { a = step(abs(vP.x + vP.y * .28) + .45 * abs(vP.y), .83) * step(vP.y, .76); gl_FragColor = vec4(c * (.65 + .55 * step(vP.x, vP.y)), 1.) * a * vPaint.a; }
  else if (vKind < 5.5) {
    // Stone dust as a soft lit volume: a billow, thick in its middle, lit from above on the moon's side.
    float grain = .65 * vnoise(vP * 3.4 + 4.) + .35 * vnoise(vP * 9.0);
    float d = length(vP) + (grain - .5) * .25, body = clamp(1. - d * d, 0., 1.);
    vec3 bulge = normalize(vec3(vP * .85 + (grain - .5) * .5, sqrt(body) + .2));
    float light = .5 + .6 * max(dot(bulge, vec3(-.42, .72, .55)), 0.);
    a = smoothstep(1., .1, d) * (.32 + .6 * grain) * (.5 + .5 * body);
    c *= light * (.78 + .32 * grain);
    gl_FragColor = vec4(c * a, a) * vPaint.a;
  }
  else {
    // A hard point with long thin rays: four long, four short between them. Nothing round round it to hide what is behind.
    float d = length(vP), core = 1. - smoothstep(.0, .12, d);
    vec2 q = abs(vP), r = abs(vec2(vP.x + vP.y, vP.x - vP.y)) * .7071;
    float rays = (1. - smoothstep(.0, .022, min(q.x, q.y))) * (1. - smoothstep(.05, 1., d)) + (1. - smoothstep(.0, .016, min(r.x, r.y))) * (1. - smoothstep(.05, .55, d)) * .7;
    a = min(1., core + rays);
    gl_FragColor = vec4(c * (core * 2.2 + rays * 1.4), a * .15) * vPaint.a;
  }
  gl_FragColor *= keeperGap();
}`
    }));
    this.mesh.frustumCulled = false;
    this.mesh.name = 'Effects particles';
    this.mesh.renderOrder = 9;
    this.all = [];
    this.free = Array.from({ length: MOST }, () => ({}));
  }
  add(kind, x, y, z, o) {
    const p = this.all.length === MOST ? this.all.shift() : this.free.pop();
    p.kind = SHAPE[kind]; p.x = x; p.y = y; p.z = z; p.turn = rand(6.28);
    this.all.push(Object.assign(p, PARTICLE, o));
  }
  reset() {
    for (const p of this.all) this.free.push(p);
    this.all.length = this.mesh.geometry.instanceCount = 0;
  }
  update(dt) {
    let i = 0;
    for (const p of this.all) {
      p.t += dt;
      if (p.t >= p.life) { this.free.push(p); continue; }
      this.all[i] = p;
      const k = p.t / p.life, d = Math.exp(-p.drag * dt);
      p.vx *= d; p.vy = p.vy * d - p.fall * dt; p.vz *= d;
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      if (p.y < p.floor) {
        p.y = p.floor;
        // A chip of stone hops on and skids; a leaf or a crumb lies where it fell.
        if (p.bounce && p.vy < -1.2) { p.vy *= -p.bounce; p.vx *= .55; p.vz *= .55; p.spin *= .6; } else { p.vx = p.vz = p.vy = 0; p.spin = p.flip = 0; }
      }
      p.turn += p.spin * dt;
      this.place.setXYZW(i, p.x, p.y, p.z, (p.size + p.grow * Math.sqrt(k)) * (p.kind === 1 || p.kind === 3 ? 1 - k * k : 1));
      this.paint.setXYZW(i, p.color[0], p.color[1], p.color[2], p.alpha * ((p.kind === 2 || p.kind === 5) ? (1 - k) ** 1.4 : Math.min(1, (1 - k) * 3)));
      this.shape.setXYZW(i, p.kind, p.turn, p.flip ? p.t * p.flip + .01 : 0, p.long);
      i++;
    }
    this.all.length = this.mesh.geometry.instanceCount = i;
    if (i) this.place.needsUpdate = this.paint.needsUpdate = this.shape.needsUpdate = true;
  }
}

// ---------------------------------------------------------------- warnings: the same shapes that do the damage
const MARK = /* glsl */`
varying vec2 vLocal; uniform float uKind; uniform vec2 uSize; uniform float uHalf; uniform float uFill; uniform float uAlpha; uniform float uTime; uniform float uMeet;
${NOISE}
void main() {
  float edge, inside, fill;
  if (uKind > 2.5) {
    float r = length(vLocal), limit = uSize.x;
    if (r > limit) discard;
    bool low = uKind < 3.5;
    // The low wave reaches the hero exactly when it hits: a jump timed by the picture clears it.
    float front = limit * (low ? mix(.08, uMeet, uFill) : mix(1., .095, uFill));
    float gap = low ? front - r : abs(r - front);
    float crest = 1. - smoothstep(low ? .14 : .055, low ? .36 : .13, abs(r - front));
    float band = (1. - smoothstep(.14, low ? 1.3 : .25, gap)) * (low ? step(0., gap) : 1.);
    // The low wave rolls out with two smaller crests behind it: a thing to jump, not a place to leave.
    if (low) crest = max(crest, max(1. - smoothstep(.06, .16, abs(gap - .55)), 1. - smoothstep(.05, .12, abs(gap - 1.0))) * .6);
    float ray = abs(fract(atan(vLocal.y, vLocal.x) * (8. / 3.141593)) - .5);
    float teeth = (1. - smoothstep(.13, .31, ray)) * (1. - smoothstep(.13, .38, abs(r - front - .22)));
    float border = 1. - smoothstep(.035, .11, limit - r);
    float k = max(max(crest * .94, band * (low ? .36 : .48)), low ? border * .32 : teeth * .75);
    vec3 c = low ? mix(vec3(.15, .35, 1.15), vec3(.56, .94, 1.55), crest) : mix(vec3(.65, .24, 1.), vec3(1.35, .73, 1.65), crest);
    gl_FragColor = vec4(c * k, k * .8) * uAlpha;
    return;
  }
  if (uKind < 1.5) {
    float r = length(vLocal), a = abs(atan(vLocal.x, vLocal.y));
    float rim = uSize.x - r, side = uKind < .5 ? 99. : (uHalf > 1.56 ? vLocal.y : sin(clamp(uHalf - a, -1.5, 1.5)) * r);
    inside = min(rim, side); fill = r / uSize.x;
  } else { inside = min(uSize.y - abs(vLocal.x), min(vLocal.y, uSize.x - vLocal.y)); fill = vLocal.y / uSize.x; }
  if (inside < 0.) discard;
  edge = smoothstep(.085, .045, inside);
  float ring = smoothstep(.10, .0, abs(fill - uFill)) * step(fill, uFill + .04);
  float body = step(fill, uFill) * .40 + .24 + .07 * smoothstep(.45, .6, vnoise(vLocal * 2.6 + uTime * .3));
  float k = max(max(edge * .95, body), ring * .8) * uAlpha;
  gl_FragColor = vec4(mix(vec3(1.05, .10, .06), vec3(1.7, .50, .30), max(edge, ring) * .5) * k, k * .95);
}`;
function makeMark() {
  const uniforms = { uKind: { value: 0 }, uSize: { value: new THREE.Vector2() }, uHalf: { value: 0 }, uFill: { value: 0 }, uMeet: { value: 1 }, uAlpha: { value: 0 }, uTime: shared.uTime, ...world, uLift: { value: 0 }, uBase: { value: 0 } };
  const geometry = new THREE.PlaneGeometry(1, 1, 18, 18).rotateX(-Math.PI / 2);
  const heights = new THREE.BufferAttribute(new Float32Array(geometry.attributes.position.count), 1).setUsage(THREE.DynamicDrawUsage);
  geometry.setAttribute('aGround', heights);
  const mesh = new THREE.Mesh(geometry, new THREE.ShaderMaterial({
    ...glowing, uniforms, side: THREE.DoubleSide, fragmentShader: MARK, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4,
    vertexShader: /* glsl */`
attribute float aGround; varying vec2 vLocal; uniform float uKind; uniform vec2 uSize;
uniform float uLift, uBase;
${WORLD}
void main() {
  bool line = uKind > 1.5 && uKind < 2.5;
  vec2 size = line ? vec2(uSize.y * 2.1, uSize.x * 1.02) : vec2(uSize.x * 2.1);
  vLocal = vec2(position.x * size.x, -position.z * size.y); if (line) vLocal.y += uSize.x * .5;
  vec4 p = modelMatrix * vec4(vLocal.x, 0., vLocal.y, 1.);
  p.y = world(p.xz).r + aGround + uBase + uLift;
  gl_Position = projectionMatrix * viewMatrix * p;
}`
  }));
  mesh.frustumCulled = false;
  mesh.visible = false;
  return { mesh, uniforms, heights };
}

function placeMark(m, stage, mark, x, z) {
  const u = m.uniforms, line = mark.kind === 'line', turn = m.mesh.rotation.y;
  const samplesGround = shared.uWorld.value === defaultWorld;
  u.uLift.value = stage.lift?.(x, z) ?? .07;
  u.uBase.value = samplesGround ? stage.ground(x, z) ?? 0 : 0;
  m.mesh.material.depthTest = stage.markDepth?.(x, z) ?? true;
  if (!samplesGround && !m.sampled) return;
  const p = m.mesh.geometry.attributes.position, c = Math.cos(turn), s = Math.sin(turn);
  const width = (line ? u.uSize.value.y : u.uSize.value.x) * 2.1, depth = u.uSize.value.x * (line ? 1.02 : 2.1);
  const shift = line ? u.uSize.value.x * .5 : 0;
  for (let i = 0; i < p.count; i++) {
    const a = p.getX(i) * width, b = -p.getZ(i) * depth + shift;
    const y = samplesGround ? stage.ground(x + a * c + b * s, z - a * s + b * c) : null;
    m.heights.setX(i, y === null ? 0 : y - u.uBase.value);
  }
  m.sampled = samplesGround;
  m.heights.needsUpdate = true;
}

// The King's approaching shadow: a soft patch of light missing from the stone, the shadow of his body, never a ring.
function makeLandingShadow() {
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, premultipliedAlpha: true, blending: THREE.MultiplyBlending,
    polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4,
    uniforms: { uProgress: { value: 0 } },
    vertexShader: 'varying vec2 vP; void main() { vP = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: /* glsl */`
varying vec2 vP; uniform float uProgress;
void main() {
  float r = length(vP);
  // His body coming down, not a drawn zone: darkest in the middle and fading out softly long before the reach (at most
  // seven tenths of it, the edge never crisp), a little tighter as he nears the stone.
  float a = 1. - smoothstep(0., mix(.75, .62, uProgress), r);
  a *= a;
  // Faint as he leaves the ground, deeper under him as he comes down.
  a *= mix(.25, .8, sqrt(uProgress));
  gl_FragColor = vec4(vec3(.07, .09, .13) * a, a);
}`
  }));
  mesh.name = 'King landing shadow';
  mesh.renderOrder = 2;
  mesh.visible = false;
  return mesh;
}

// ---------------------------------------------------------------- seeds and dust in the low sun
function makeMotes() {
  const n = 190, at = new Float32Array(n * 3);
  for (let i = 0; i < n * 3; i++) at[i] = Math.random();
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(at, 3));
  const mesh = new THREE.Points(geometry, new THREE.ShaderMaterial({
    ...glowing, uniforms: { uTime: shared.uTime, uSun: shared.uSun, uScale: { value: 600 }, uMoteColor: shared.uMoteColor },
    vertexShader: /* glsl */`
uniform float uTime; uniform vec3 uSun; uniform float uScale; varying float vA;
void main() {
  vec3 box = vec3(26., 7., 26.), drift = vec3(uTime * .55, sin(uTime * .4 + position.x * 20.) * .35, uTime * .30) + vec3(sin(uTime * .9 + position.z * 30.), 0., cos(uTime * .7 + position.y * 30.)) * .4;
  vec3 p = mod(position * box + drift - cameraPosition, box) - box * .5 + cameraPosition;
  vec4 m = viewMatrix * vec4(p, 1.); float far = -m.z;
  float light = pow(max(dot(normalize(p - cameraPosition), uSun), 0.), 3.);
  vA = smoothstep(13., 8., far) * smoothstep(.6, 2.4, far) * (.16 + light * 1.1) * (.6 + .4 * sin(uTime * 2. + position.x * 50.));
  gl_PointSize = uScale * (.018 + .022 * position.y) / max(far, .1);
  gl_Position = projectionMatrix * m;
}`,
    fragmentShader: 'uniform vec3 uMoteColor; varying float vA; void main() { float d = length(gl_PointCoord - .5) * 2., a = smoothstep(1., .2, d) * vA; gl_FragColor = vec4(uMoteColor * a, a * .2); }'
  }));
  mesh.frustumCulled = false;
  mesh.renderOrder = 8;
  return mesh;
}

// A soft shaft of light that always faces you: over the temple, out of a chest.
export function makeShaft(color, width, tall, solid = .12) {
  const uniforms = { uSolid: { value: solid }, uPower: { value: 0 }, uColor: { value: new THREE.Color(color) }, uTime: shared.uTime, uSize: { value: new THREE.Vector2(width, tall) } };
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).translate(0, .5, 0), new THREE.ShaderMaterial({
    ...glowing, uniforms, side: THREE.DoubleSide,
    vertexShader: 'varying vec2 vUv; uniform vec2 uSize; void main() { vUv = uv; vec3 p = (modelMatrix * vec4(0., 0., 0., 1.)).xyz; vec3 e = cameraPosition - p; vec3 s = normalize(vec3(e.z, 0., -e.x)); gl_Position = projectionMatrix * viewMatrix * vec4(p + s * position.x * uSize.x + vec3(0., position.y * uSize.y, 0.), 1.); }',
    fragmentShader: `varying vec2 vUv; uniform float uPower; uniform float uSolid; uniform vec3 uColor; uniform float uTime;
${NOISE}
void main() { float x = abs(vUv.x - .5) * 2. / mix(.45, 1., vUv.y); float k = pow(max(1. - x, 0.), 2.2) * pow(max(1. - vUv.y, 0.), 1.3) * smoothstep(0., .06, vUv.y); k *= .75 + .5 * vnoise(vec2(vUv.x * 9. + uTime * .2, vUv.y * 2. - uTime * .5)); gl_FragColor = vec4(uColor * k * uPower, k * uSolid * min(uPower, 1.)); }`
  }));
  mesh.frustumCulled = false;
  mesh.renderOrder = 7;
  return { mesh, uniforms };
}

function makeCrescent() {
  const shape = [], index = [];
  for (let i = 0; i <= 18; i++) {
    const a = (i / 18 - .5) * 2.5, w = Math.cos(a * 1.22) * .30;
    shape.push(Math.sin(a) * 1.15, 0, Math.cos(a) * 1.15 - .8, Math.sin(a) * (1.15 - w), 0, Math.cos(a) * (1.15 - w) - .8);
    if (i) index.push(i * 2 - 2, i * 2 - 1, i * 2, i * 2, i * 2 - 1, i * 2 + 1);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(shape, 3));
  geometry.setIndex(index);
  const mesh = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ ...glowing, color: new THREE.Color(1.5, 1.35, .95), side: THREE.DoubleSide, opacity: .7 }));
  mesh.visible = false;
  return mesh;
}

// The cut itself: a crescent of light that runs round the hero from one side to the other.
function makeArc() {
  const at = [], index = [], n = 36;
  for (let i = 0; i <= n; i++) { at.push(i / n, 0, 0, i / n, 1, 0); if (i) index.push(i * 2 - 2, i * 2 - 1, i * 2, i * 2, i * 2 - 1, i * 2 + 1); }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(at, 3));
  geometry.setIndex(index);
  // uWidth: how thin the crescent is at its ends; uRise: a spiral, it climbs this much from end to end; uUpright: the
  // cut goes over the head and down in front (the hammer), about uCentre, from the shoulder at uLift.
  const uniforms = { uT: { value: 1 }, uHeadMax: { value: 1 }, uHalf: { value: 1 }, uReach: { value: 2.2 }, uTilt: { value: 0 }, uColor: { value: new THREE.Color() }, uFlame: { value: 0 },
    uWidth: { value: .58 }, uRise: { value: 0 }, uUpright: { value: 0 }, uCentre: { value: 0 }, uLift: { value: 1.4 }, uRim: { value: new THREE.Color(2.4, 2.2, 1.8) } };
  const mesh = new THREE.Mesh(geometry, new THREE.ShaderMaterial({
    ...glowing, uniforms, side: THREE.DoubleSide,
    vertexShader: /* glsl */`
uniform float uHalf; uniform float uReach; uniform float uTilt; uniform float uWidth, uRise, uUpright, uCentre, uLift; varying vec2 vP;
void main() {
  vP = position.xy; float a = (position.x - .5) * 2. * uHalf, thin = sin(clamp(position.x, .0, 1.) * 3.1416);
  float r = uReach * mix(1. - uWidth * thin, 1., position.y);
  vec3 p = vec3(sin(a) * r, .92 + uTilt * sin(a) * r * .42 + max(cos(a), 0.) * r * .16 + uRise * (position.x - .5), cos(a) * r);
  // Upright, the band is broad across: seen from behind, a vertical cut would be a line.
  if (uUpright > .5) { float rr = uReach * (1. - .25 * thin * (1. - position.y)); p = vec3((position.y - .5) * uWidth * thin, uLift + cos(a + uCentre) * rr, sin(a + uCentre) * rr); }
  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.);
}`,
    fragmentShader: /* glsl */`
uniform float uT, uHeadMax, uFlame; uniform vec3 uColor, uRim; varying vec2 vP;
${NOISE}
void main() {
  // uHeadMax: how far the leading edge got, when it followed a blade of light; the tail still fades by uT.
  float side = clamp(vP.y, 0., 1.), head = min(uHeadMax, uT * 2.1), behind = head - vP.x; if (behind < 0.) discard;
  float tail = pow(max(1. - behind / .85, 0.), 1.5) * (1. - smoothstep(.45, 1., uT));
  float rim = smoothstep(.55, .95, side) * (1. - smoothstep(.97, 1., side)), body = pow(side, 2.2) * (1. - smoothstep(.96, 1., side));
  float streak = .7 + .3 * step(.5, fract(side * 5.3 + .2));
  if (uFlame > .5) {
    float noise = vnoise(vec2(vP.x * 24. - uT * 5., side * 7.));
    float tongue = smoothstep(.52 - noise * .48, .69, side) * (1. - smoothstep(.95, 1., side));
    float core = smoothstep(.70, .84, side) * (1. - smoothstep(.92, 1., side));
    gl_FragColor = vec4(vec3(1.48, .20, .025) * tongue + vec3(1.5, 1.22, .69) * core, tongue * .87) * tail;
    return;
  }
  gl_FragColor = vec4((uColor * body * 1.25 * streak + uRim * rim * tail) * tail, body * tail * .55);
}`
  }));
  mesh.frustumCulled = mesh.visible = false;
  mesh.renderOrder = 8;
  return { mesh, uniforms, long: .2 };
}

// ---------------------------------------------------------------- the Keeper's blows: each a single mesh, shown only while it lives
// A straight streak of light, two crossed ribbons along +Z from 0 to 1, so it reads from behind and from the side: the
// spear's lunge along the ground, the hammer's fall from the sky. uHead: how far it has come (0..1), uAge: its fading.
function makeStreak() {
  const at = [], uv = [], index = [];
  for (const [x, y] of [[1, 0], [0, 1]]) {
    const first = at.length / 3;
    for (const v of [0, 1]) for (const u of [-1, 1]) { at.push(u * x * .5, u * y * .5, v); uv.push(u, v); }
    index.push(first, first + 1, first + 2, first + 2, first + 1, first + 3);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(at, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geometry.setIndex(index);
  // uBody, uCore: its colours, the weapon's (the spear white-gold, the sword gold).
  // uTaper: how wide it is at its far end (1 a straight band; the spear's quick thrust narrows to a point).
  const uniforms = { uHead: { value: 0 }, uAge: { value: 0 }, uTime: shared.uTime, uBody: { value: new THREE.Vector3(1.5, .82, .26) }, uCore: { value: new THREE.Vector3(2.6, 2.2, 1.5) }, uTaper: { value: 1 } };
  const mesh = new THREE.Mesh(geometry, new THREE.ShaderMaterial({
    ...glowing, uniforms, side: THREE.DoubleSide,
    vertexShader: 'uniform float uTaper; varying vec2 vUv; void main() { vUv = uv; vec3 p = position; p.xy *= mix(1., uTaper, uv.y * uv.y); gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.); }',
    fragmentShader: /* glsl */`
uniform float uHead, uAge, uTime; uniform vec3 uBody, uCore; varying vec2 vUv;
${NOISE}
void main() {
  float behind = uHead - vUv.y; if (behind < 0.) discard;
  float across = abs(vUv.x), core = 1. - smoothstep(.0, .22, across), body = 1. - smoothstep(.15, 1., across);
  float tail = smoothstep(0., .25, vUv.y) * (1. - smoothstep(0., .06, -behind + .0));
  float grain = .75 + .25 * vnoise(vec2(vUv.y * 30. - uTime * 20., across * 4.));
  float k = (core * 1.6 + body * .55 * grain) * tail * (1. - uAge) * (1. - uAge);
  gl_FragColor = vec4(mix(uBody, uCore, core) * k, k * .5);
}`
  }));
  mesh.frustumCulled = mesh.visible = false;
  mesh.renderOrder = 8;
  mesh.name = 'Keeper streak';
  return { mesh, uniforms, age: 1, life: .3, live: false };
}

// ---------------------------------------------------------------- the thrown spear: one draw for every spear there is
// Built along +Z with its point at 0: a bronze shaft, a collar, the white-gold flame of its head, a soft glow round
// the head that faces the eye, and a trail of fire behind (two crossed ribbons, as long as `aTail`).
export const SPEARS = 6;
const SPEAR_LENGTH = 2.1, SPEAR_HEAD = .5;
function spearGeometry() {
  const parts = [];
  const tag = (geometry, part) => {
    const g = geometry.index ? geometry.toNonIndexed() : geometry, n = g.attributes.position.count;
    g.setAttribute('aPart', new THREE.Float32BufferAttribute(new Float32Array(n).fill(part), 1));
    if (!g.attributes.uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(n * 2), 2));
    if (!g.attributes.normal) g.computeVertexNormals();
    for (const name of Object.keys(g.attributes)) if (!['position', 'normal', 'uv', 'aPart'].includes(name)) g.deleteAttribute(name);
    parts.push(g);
  };
  // The head: a leaf of flame, widest a third of the way back from its point.
  const leaf = [[0, -SPEAR_HEAD], [.075, -SPEAR_HEAD + .06], [.105, -SPEAR_HEAD * .62], [.06, -SPEAR_HEAD * .25], [0, 0]].map(([r, z]) => new THREE.Vector2(r, z));
  tag(new THREE.LatheGeometry(leaf, 6).rotateX(Math.PI / 2).scale(1, 1, -1), 1);
  tag(new THREE.CylinderGeometry(.05, .05, .07, 6).rotateX(Math.PI / 2).translate(0, 0, -SPEAR_HEAD - .03), 0);
  tag(new THREE.CylinderGeometry(.026, .03, SPEAR_LENGTH - SPEAR_HEAD - .06, 5).rotateX(Math.PI / 2).translate(0, 0, -(SPEAR_LENGTH + SPEAR_HEAD + .06) / 2), 0);
  tag(new THREE.SphereGeometry(.045, 6, 3).translate(0, 0, -SPEAR_LENGTH), 0);
  // The trail: uv.x across (-1..1), uv.y along (0 at the head, 1 at its end); the shader stretches it.
  const ribbon = new THREE.BufferGeometry(), at = [], uv = [];
  for (const [x, y] of [[1, 0], [0, 1]]) for (const [u, v] of [[-1, 0], [1, 0], [-1, 1], [-1, 1], [1, 0], [1, 1]]) { at.push(u * x * .22, u * y * .22, -v); uv.push(u, v); }
  ribbon.setAttribute('position', new THREE.Float32BufferAttribute(at, 3));
  ribbon.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  ribbon.setAttribute('normal', new THREE.Float32BufferAttribute(new Float32Array(at.length), 3));
  tag(ribbon, 2);
  // The glow round the head: a quad the vertex shader turns to the eye.
  const halo = new THREE.BufferGeometry(), corners = [[-1, -1], [1, -1], [-1, 1], [-1, 1], [1, -1], [1, 1]];
  halo.setAttribute('position', new THREE.Float32BufferAttribute(corners.flatMap(() => [0, 0, -SPEAR_HEAD * .55]), 3));
  halo.setAttribute('uv', new THREE.Float32BufferAttribute(corners.flat(), 2));
  halo.setAttribute('normal', new THREE.Float32BufferAttribute(new Float32Array(corners.length * 3), 3));
  tag(halo, 3);
  return mergeGeometries(parts);
}
function makeSpears() {
  const geometry = spearGeometry();
  // aLook: x light (1 a spear of the volley: light more than bronze), y how much is left of it (1 whole, 0 gone),
  // z the trail's length in metres, w its heat (1 in flight, falling to 0 as a stuck spear cools).
  const look = new THREE.InstancedBufferAttribute(new Float32Array(SPEARS * 4), 4).setUsage(THREE.DynamicDrawUsage);
  geometry.setAttribute('aLook', look);
  const mesh = new THREE.InstancedMesh(geometry, new THREE.ShaderMaterial({
    ...glowing, uniforms: { uTime: shared.uTime },
    vertexShader: /* glsl */`
attribute float aPart; attribute vec4 aLook; varying float vPart; varying vec2 vUv; varying vec4 vLook; varying vec3 vN, vEye;
void main() {
  vPart = aPart; vUv = uv; vLook = aLook;
  vec3 p = position;
  if (aPart > 1.5 && aPart < 2.5) p.z = -${(SPEAR_HEAD * .4).toFixed(2)} - uv.y * aLook.z;
  vec4 m = modelViewMatrix * instanceMatrix * vec4(p, 1.);
  if (aPart > 2.5) m.xy += uv * mix(.55, .8, aLook.x) * (.5 + .5 * aLook.w);
  vN = normalize(mat3(modelViewMatrix) * mat3(instanceMatrix) * normal); vEye = -m.xyz;
  gl_Position = projectionMatrix * m;
}`,
    fragmentShader: /* glsl */`
uniform float uTime; varying float vPart; varying vec2 vUv; varying vec4 vLook; varying vec3 vN, vEye;
void main() {
  float light = vLook.x, left = vLook.y, heat = vLook.w, flick = .88 + .12 * sin(uTime * 37. + vLook.z * 3.);
  vec4 c;
  if (vPart < .5) {
    // Bronze, lit from above; a spear of light is a pale gold rod you see through.
    float sun = .45 + .55 * max(0., normalize(vN).y) + .25 * pow(1. - abs(dot(normalize(vN), normalize(vEye))), 2.);
    vec3 bronze = vec3(.66, .40, .19) * sun + vec3(1., .55, .2) * heat * .25;
    c = mix(vec4(bronze, 1.), vec4(vec3(1.7, 1.35, .8) * .55, .12), light);
  } else if (vPart < 1.5) {
    float rim = pow(1. - abs(dot(normalize(vN), normalize(vEye))), 1.5);
    vec3 hot = mix(vec3(2.7, 2.45, 1.85), vec3(2.2, 1.25, .38), rim) * flick;
    c = vec4(mix(vec3(.22, .12, .06), hot, heat), mix(1., .25, light) * mix(.3, 1., heat));
  } else if (vPart < 2.5) {
    // The trail: hot white-gold at the head, cooling to gold and gone at its end.
    float along = vUv.y, core = 1. - smoothstep(0., .5, abs(vUv.x)), body = 1. - smoothstep(.2, 1., abs(vUv.x));
    float k = (core * 1.2 + body * .45) * pow(1. - along, 1.6) * smoothstep(0., .04, along) * heat;
    c = vec4(mix(vec3(1.5, .72, .22), vec3(2.4, 2.1, 1.5), core * (1. - along)) * k * (1. + light * .6), k * .3);
  } else {
    float d = length(vUv), k = pow(max(0., 1. - d), 2.2) * heat * flick * (.55 + .45 * light);
    c = vec4(vec3(1.6, 1.15, .55) * k, 0.);
  }
  gl_FragColor = c * left;
}`
  }), SPEARS);
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  mesh.count = 0;
  mesh.frustumCulled = false;
  mesh.renderOrder = 8;
  mesh.name = 'Keeper spears';
  return { mesh, look };
}

// Rings of gold light that run out over the ground: the hammer's and the fall's shock (one crest and dust), the Dawn's
// sun (three rings and its rays out to its whole reach). Unit radius; scaled to the blow's reach.
function makeRing() {
  const uniforms = { uAge: { value: 1 }, uSun: { value: 0 }, uThin: { value: 1 }, uTime: shared.uTime, uColor: { value: new THREE.Vector3(1.55, 1.02, .38) } };
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 2.2).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
    ...glowing, uniforms, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4,
    vertexShader: 'varying vec2 vP; void main() { vP = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: /* glsl */`
uniform float uAge, uSun, uThin, uTime; uniform vec3 uColor; varying vec2 vP;
${NOISE}
void main() {
  float r = length(vP), a = 0., t = uAge;
  if (r > 1.06) discard;
  if (uSun > .5) {
    // Three rings one after the other, as the sun's sign on the weapons' picture; rays between them.
    for (int i = 0; i < 3; ++i) {
      float at = (t - float(i) * .09) / .55;
      float front = 1. - pow(1. - clamp(at, 0., 1.), 2.2);
      a += step(0., at) * (1. - smoothstep(.006, .03, abs(r - front))) * (1. - smoothstep(.5, 1., t)) * (1. - float(i) * .22);
    }
    float ray = pow(abs(sin(atan(vP.y, vP.x) * 8. + vnoise(vP * 3.) * .6)), 18.);
    a += ray * smoothstep(1., .05, r) * smoothstep(.08, .25, r) * (1. - smoothstep(.0, .6, t)) * .3;
    a += (1. - smoothstep(.0, .12, r)) * (1. - smoothstep(.0, .45, t)) * .7;
  } else {
    float front = 1. - pow(1. - t, 3.);
    a = (1. - smoothstep(.02 * uThin, .09 * uThin, abs(r - front))) * (1. - t) * 1.2;
    a += (1. - smoothstep(.0, .35, r)) * (1. - smoothstep(.0, .25, t)) * 1.3;
  }
  gl_FragColor = vec4(uColor * a, a * .55);
}`
  }));
  mesh.frustumCulled = mesh.visible = false;
  mesh.renderOrder = 8;
  mesh.name = 'Keeper ring';
  return { mesh, uniforms, life: 1 };
}

// ---------------------------------------------------------------- the isle's fight: glints and the counter
// The two glints differ in shape as well as colour, for eyes that do not tell white from violet: white is a star that
// flares on the foe (answer it), violet a ring of thorns that closes on the ground round the foe (leave it).
export const GLINT_WHITE = [1.7, 1.62, 1.5], GLINT_VIOLET = [.66, .2, 1.3];
function makeThorns() {
  const uniforms = { uAge: { value: 1 } };
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 2.2).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
    ...glowing, uniforms, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4,
    vertexShader: 'varying vec2 vP; void main() { vP = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: /* glsl */`
uniform float uAge; varying vec2 vP;
void main() {
  float r = length(vP), t = clamp(uAge, 0., 1.);
  if (r > 1.06) discard;
  // It closes from wide to the body: thorns point inward, sharp and uneven, never a smooth halo.
  float front = mix(1., .32, 1. - pow(1. - t, 2.));
  float ang = atan(vP.y, vP.x), tooth = abs(fract(ang * (9. / 3.141593)) - .5) * 2.;
  float thorn = (1. - smoothstep(.0, .5, tooth)) * (1. - smoothstep(.0, .22, front - r)) * step(r, front);
  float band = 1. - smoothstep(.012, .045, abs(r - front));
  float a = max(band, thorn * .85) * (1. - smoothstep(.55, 1., t)) * smoothstep(0., .12, t + .04);
  gl_FragColor = vec4(vec3(.66, .2, 1.3) * a * 1.4, a * .6);
}`
  }));
  mesh.frustumCulled = mesh.visible = false;
  mesh.renderOrder = 8;
  mesh.name = 'Violet glint';
  return { mesh, uniforms, age: 1 };
}

// Cracks in the stone where the hammer fell: gold first, then they cool to dark and go. Unit radius.
function makeCracks() {
  // uHot: the colour of the fresh cracks (the hammer's gold; the crack of a hold burns orange).
  const uniforms = { uAge: { value: 1 }, uSeed: { value: 0 }, uHot: { value: new THREE.Vector3(2.2, 1.35, .45) } };
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
    ...glowing, uniforms, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3,
    vertexShader: 'varying vec2 vP; void main() { vP = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: /* glsl */`
uniform float uAge, uSeed; uniform vec3 uHot; varying vec2 vP;
${NOISE}
void main() {
  float r = length(vP); if (r > 1.) discard;
  float a = atan(vP.y, vP.x), bend = vnoise(vec2(r * 5. + uSeed, a * 2.)) * .9;
  // Nine cracks out from the middle, forking; rings where the stone broke round.
  float rays = abs(fract((a + bend * (.15 + r * .35)) * 9. / 6.2832 + uSeed) - .5) * 6.2832 / 9. * r;
  float width = .028 * (1. - r) + .004;
  float crack = 1. - smoothstep(width * .4, width, rays);
  crack *= step(.07, r) * step(vnoise(vec2(a * 6. + uSeed, 3.)) * .7 + .35, 1. - r * .5 + .3);
  float ring = (1. - smoothstep(.0, .012, abs(r - .32 - bend * .06))) * step(.5, vnoise(vec2(a * 3. + uSeed, 1.)));
  float k = max(crack, ring * .8) * (1. - smoothstep(.6, 1., r));
  float heat = 1. - smoothstep(.0, .45, uAge), gone = 1. - smoothstep(.55, 1., uAge);
  vec3 c = mix(vec3(.05, .04, .05), uHot, heat * (1. - r * .6));
  float bowl = (1. - smoothstep(.0, .5, r)) * .35 * gone;
  gl_FragColor = vec4(c * k * gone, max(k * gone * .9, bowl));
}`
  }));
  mesh.frustumCulled = mesh.visible = false;
  mesh.renderOrder = 7;
  mesh.name = 'Keeper cracks';
  return { mesh, uniforms };
}

// The whole picture warms for a moment: a gold breath over the screen, brightest at its edges.
function makeWarm() {
  const uniforms = { uPower: { value: 0 } };
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
  const mesh = new THREE.Mesh(geometry, new THREE.ShaderMaterial({
    ...glowing, uniforms, depthTest: false,
    vertexShader: 'varying vec2 vP; void main() { vP = position.xy; gl_Position = vec4(position.xy, 0., 1.); }',
    fragmentShader: 'uniform float uPower; varying vec2 vP; void main() { float e = .55 + .45 * smoothstep(.2, 1.3, length(vP)); gl_FragColor = vec4(vec3(1., .62, .22) * uPower * e * .3, 0.); }'
  }));
  mesh.frustumCulled = mesh.visible = false;
  mesh.renderOrder = 10;
  mesh.name = 'Dawn warmth';
  return { mesh, uniforms, age: 1 };
}

export const GOLD = [1.0, .72, .30], CORAL = [1, .36, .22], PALE = [1, .88, .62], DUST = [.56, .47, .40], GREEN = [.36, .42, .10];

export const burst = (n, make) => { for (let i = 0; i < n; i++) make(rand(6.283), i); };

// The crowd of the vigil burns to violet ash: a whole wave of it at once must fit the shared pool.
const ASH = [.36, .2, .55], CROWD = ['husk', 'soldier'];
// The Keeper's gold is GOLD; what his light strikes glows cold violet.
const VIOLET = [.62, .38, 1.25];
// Chips of the vigil's floor, light and dark stone.
const CHIP = [[.50, .53, .58], [.38, .41, .47], [.62, .64, .68]];
// Each weapon's light: the sword gold, the spear white-gold, the hammer orange-gold.
const SPEAR = [1, .92, .68], EMBER = [1, .52, .16];
export const WEAPON_COLOR = { sword: GOLD, spear: SPEAR, hammer: EMBER, dawn: PALE };
const SPEAR_MOVES = ['whirl', 'lunge', 'thrust', 'storm', 'throw', 'volley', 'dive'], HAMMER_MOVES = ['smash', 'plunge', 'crack', 'heave', 'ram', 'upswing'];
export const weaponOfMove = move => SPEAR_MOVES.includes(move) ? 'spear' : HAMMER_MOVES.includes(move) ? 'hammer' : move === 'dawn' ? 'dawn' : 'sword';
// How a blow throws the small foes it strikes (a toss of horde.js: how high, how long): the sweep knocks them off their
// feet, the crack and the wheel's last turn throw them. The launch's foes hang instead (horde.js `juggleLift`).
const THROWN = { sweep: { h: .45, life: .34 }, crack: { h: 1.6, life: .66 }, wheel: { h: 1, life: .5 } };
const SLATE = [.33, .39, .46], FOAM = [.68, .91, 1.17], SMOKE = [.30, .26, .43], SWING_TILT = [.55, -.12, 0];

function makeSeaSplash() {
  const age = { value: 1 };
  const ring = new THREE.Mesh(new THREE.PlaneGeometry(8, 8).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
    ...glowing, uniforms: { uAge: age }, side: THREE.DoubleSide,
    vertexShader: 'varying vec2 vP; void main() { vP = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `uniform float uAge; varying vec2 vP;
void main() {
  float a = 0., r = length(vP);
  for (int i = 0; i < 3; ++i) {
    float t = uAge - float(i) * .11;
    a += step(0., t) * (1. - smoothstep(.03, .14, abs(r - t * 3.9))) * (1. - uAge);
  }
  gl_FragColor = vec4(vec3(.70, .89, 1.2) * a, a * .72);
}`
  }));
  const column = makeShaft(0xd7f5ff, 2.8, 4.7, .82), group = new THREE.Group();
  group.add(ring, column.mesh);
  group.visible = false;
  return { group, age, column };
}

function makeBladePiece() {
  const outline = new THREE.Shape();
  outline.moveTo(-.083, -.44); outline.lineTo(.007, -.35); outline.lineTo(.084, -.43);
  outline.lineTo(.10, .17); outline.lineTo(.071, .40); outline.lineTo(0, .55);
  outline.lineTo(-.077, .40); outline.lineTo(-.10, .16);
  const mesh = new THREE.Mesh(new THREE.ExtrudeGeometry(outline, { depth: .034, bevelEnabled: false }).translate(0, 0, -.017),
    new THREE.MeshBasicMaterial({ color: 0xa5abb4 }));
  mesh.visible = false;
  return mesh;
}

function makeWard() {
  const mesh = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 1), new THREE.ShaderMaterial({
    ...glowing, uniforms: { uPower: { value: 0 } },
    vertexShader: /* glsl */`
varying vec3 vN, vEye;
void main() {
  vec4 p = modelViewMatrix * vec4(position, 1.);
  vN = normalize(normalMatrix * normal);
  vEye = -p.xyz;
  gl_Position = projectionMatrix * p;
}`,
    fragmentShader: /* glsl */`
uniform float uPower;
varying vec3 vN, vEye;
void main() {
  float rim = pow(1. - max(0., dot(normalize(vN), normalize(vEye))), 1.6);
  vec3 facet = normalize(cross(dFdx(vEye), dFdy(vEye)));
  float crystal = abs(dot(facet, normalize(vec3(.4, .7, 1.))));
  float a = (.12 + rim * .80 + crystal * .15) * uPower;
  gl_FragColor = vec4(mix(vec3(.49, .64, .78), vec3(1.24, 1.4, 1.55), rim) * a, a);
}`
  }));
  mesh.name = 'Ward flash';
  mesh.renderOrder = 9;
  mesh.visible = false;
  return mesh;
}

export function makeEffects() {
  const group = new THREE.Group(), bits = new Bits(), motes = makeMotes();
  let clearLease = 0;
  const marks = Array.from({ length: 7 }, makeMark), winds = [makeCrescent(), makeCrescent(), makeCrescent()], arc = makeArc();
  const landing = makeLandingShadow();
  const slash = makeSlash();
  const sea = makeSeaSplash(), blade = makeBladePiece(), bladeVelocity = new THREE.Vector3(), ward = makeWard();
  // The Keeper's: a heavy arc beside the sword's, a streak along the ground and one from the sky, shock and sun rings,
  // cracks in the stone and the warm breath of the Dawn. All hidden but while a blow lives.
  const heavy = makeArc(), lungeStreak = makeStreak(), fallStreak = makeStreak(), shock = makeRing(), sun = makeRing();
  const cracks = [makeCracks(), makeCracks()], warm = makeWarm();
  // The isle's fight: thorn rings of violet glints, the counter's thin fast ring of gold.
  const thorns = [makeThorns(), makeThorns(), makeThorns()], counterRing = makeRing(), shrugRing = makeRing();
  counterRing.uniforms.uThin.value = .45;
  let thornNext = 0;
  // The holds and the longer chain: the thrown spears (one draw for all), the ring where one bursts, the spear's quick
  // thrusts (three at once for the storm) and the launch's rising streak.
  const spears = makeSpears(), burstRing = makeRing(), stabs = [makeStreak(), makeStreak(), makeStreak()], upStreak = makeStreak();
  // The rings that age out on their own: the shock of a heavy blow, the Dawn's sun, the spear's burst.
  const rings = [shock, sun, burstRing, counterRing, shrugRing];
  sun.uniforms.uSun.value = 1;
  lungeStreak.uniforms.uBody.value.set(1.5, 1.08, .52); lungeStreak.uniforms.uCore.value.set(2.7, 2.45, 1.95);
  burstRing.uniforms.uColor.value.set(1.7, 1.45, .95);
  for (const s of stabs) { s.uniforms.uBody.value.set(1.45, 1.1, .6); s.uniforms.uCore.value.set(2.9, 2.6, 2.1); s.uniforms.uTaper.value = .22; s.t = 9; }
  upStreak.t = 9;
  const keeperParts = [heavy.mesh, lungeStreak.mesh, fallStreak.mesh, shock.mesh, sun.mesh, ...cracks.map(c => c.mesh), warm.mesh,
    spears.mesh, burstRing.mesh, ...stabs.map(s => s.mesh), upStreak.mesh, ...thorns.map(t => t.mesh), counterRing.mesh, shrugRing.mesh];
  group.add(arc.mesh, bits.mesh, motes, slash.mesh, sea.group, blade, ward, landing, ...marks.map(m => m.mesh), ...winds, ...keeperParts);
  let stage, ember = 0, bladeAge = 0, wardAge = 0, tall = 1, crackNext = 0, gathered = 0;
  let landingId = null, trembleTick = -Infinity;
  // The blow whose trail is drawn now, and how far (in ticks, with the fraction) it has come.
  const trail = { move: null, f: 0, arc: null, from: { x: 0, z: 0 }, fx: 0, fz: 1, dy: 0, spin: 0, hold: false };
  // Spears in flight by projectile id (where they were and are, for the frame mix), and spears that stuck in a foe or a
  // wall: they stay a moment where they struck, then go to embers.
  const flying = new Map(), stuck = [], spearAt = new THREE.Vector3(), spearTurn = new THREE.Quaternion(), spearWay = new THREE.Vector3();
  const spearScale = new THREE.Vector3(1, 1, 1), spearMatrix = new THREE.Matrix4(), FORWARD = new THREE.Vector3(0, 0, 1);
  // The last blow that struck each foe: its throw (the rules' `flinch` with `thrown`) is drawn by that blow.
  const struckBy = new Map();
  // The foe a thrown spear stuck in, from its `hit` until the `spearBurst` that follows it.
  let pendingStuck = null, frames = 0;
  // A blow through a crowd: the first foes it meets throw the full spray, the rest a little, so the shared particles last.
  const CROWD_SPRAY = 6;
  let blowHits = 0;
  // Foes the Keeper's blow just killed, by id, with the blow: their kill is drawn by the blow, not the bowls or fire.
  const keeperKills = new Map();
  const ring = (r, age, x, y, z, size) => { r.uniforms.uAge.value = age; r.mesh.position.set(x, y + .06, z); r.mesh.scale.setScalar(size); r.mesh.visible = true; };
  const emberBit = { color: GOLD, drag: 2.8 }, windBit = { size: .12, life: .25, color: PALE };
  const pebbleBit = { size: .14, life: .45, fall: 16, drag: .6, bounce: .38 };
  const crackDust = { color: SLATE, alpha: .5, size: .28, grow: .45, life: .5, drag: 2.4 };
  const landingEmber = { color: GOLD, size: .1, life: .32, fall: 3.4, drag: 2 };
  const ground = (x, z) => stage.ground(x, z);
  const sparks = (x, y, z, n, color, fast, fx = 0, fz = 0) => burst(n, a => {
    const s = rand(.3, 1) * fast;
    bits.add('spark', x, y, z, { vx: Math.cos(a) * s + fx * fast * .6, vy: rand(-.2, .9) * fast * .7, vz: Math.sin(a) * s + fz * fast * .6, size: rand(.08, .2), life: rand(.16, .42), color, fall: 9, drag: 3 });
  });
  const way = { age: 2 }, wayGold = [1.6, 1.05, .36];
  const dust = (x, y, z, n, spread, size = .5, color = DUST) => burst(n, a => {
    const s = rand(.5, 1) * spread;
    bits.add('dust', x + Math.cos(a) * spread * .12, y + rand(.05, .25), z + Math.sin(a) * spread * .12, { vx: Math.cos(a) * s, vy: rand(.3, 1.1), vz: Math.sin(a) * s, size: size * rand(.5, 1), grow: size * 1.1, life: rand(.45, .95), color, alpha: .55, drag: 3.2 });
  });
  // A low rolling ring of overlapping stone dust, with soft textured edges.
  const dustRing = (x, y, z, n, radius, speed) => burst(n, a => {
    const r = radius * rand(.8, 1.15), s = speed * rand(.75, 1.1);
    bits.add('stoneDust', x + Math.cos(a) * r, y + rand(.06, .35), z + Math.sin(a) * r, {
      vx: Math.cos(a) * s, vy: rand(.2, .8), vz: Math.sin(a) * s, size: rand(.8, 1.5),
      grow: rand(1.4, 2.4), life: rand(1.1, 1.65), color: SLATE, alpha: .75, drag: .7, spin: rand(-1, 1), long: 1.4
    });
  });
  // Sparks that rise and hang: what is left of the fires it swallowed.
  const embers = (x, y, z, n, fast) => burst(n, a => {
    const s = rand(.2, 1) * fast;
    bits.add('spark', x + Math.cos(a) * .5, y, z + Math.sin(a) * .5, { vx: Math.cos(a) * s, vy: rand(1.5, 1 + fast * .8), vz: Math.sin(a) * s, size: rand(.07, .22), life: rand(.5, 1.5), color: GOLD, fall: 3.4, drag: 1.6 });
  });
  function tremble(x, z, fiery) {
    const y = ground(x, z);
    if (y == null) return;
    const a = rand(6.283), dx = Math.cos(a), dz = Math.sin(a);
    pebbleBit.vx = dx * .8; pebbleBit.vz = dz * .8; pebbleBit.vy = rand(1.5, 2.4);
    pebbleBit.size = rand(.06, .11); pebbleBit.spin = rand(-9, 9); pebbleBit.floor = y + .04;
    pebbleBit.color = CHIP[Math.floor(rand(CHIP.length))];
    bits.add('crumb', x, y + .07, z, pebbleBit);
    if (fiery) {
      landingEmber.vx = dx * .5; landingEmber.vz = dz * .5; landingEmber.vy = rand(.7, 1.5);
      bits.add('spark', x, y + .09, z, landingEmber);
    } else {
      crackDust.vx = dx * 2.1; crackDust.vz = dz * 2.1; crackDust.vy = rand(.15, .4);
      bits.add('dust', x, y + .07, z, crackDust);
    }
  }
  function bodyTells(run, mix, dt) {
    landing.visible = false;
    const shaking = dt > 0 && run.tick >= trembleTick + 4, quick = dt > 0 && run.tick >= trembleTick + 2;
    // The vigil has one duel at a time. The crowd's own tells need no ground particles.
    let e;
    for (const foe of run.enemies) if (foe.state === 'tell' && (foe.type === 'shadow' || foe.type === 'colossus')) { e = foe; break; }
    if (!e) { landingId = null; return; }
    for (const mark of run.marks) {
      if (mark.done || mark.kind !== 'circle' || mark.enemyId !== e.id) continue;
      const left = mark.due - run.tick;
      if (e.type === 'shadow' && e.move === 'leap') {
        if (landingId !== mark.id || landing.position.x !== mark.x || landing.position.z !== mark.z) {
          // The stair's treads sit around the smooth slope of the rules. Lay the quad just above their tops.
          const floor = stage.floor ?? stage.ground, y = floor(mark.x, mark.z);
          if (y == null) continue;
          const slope = ((floor(mark.x, mark.z - .1) ?? y) - (floor(mark.x, mark.z + .1) ?? y)) / .2;
          landing.rotation.x = Math.atan(slope);
          landing.position.set(mark.x, y + .04 + Math.min(.23, Math.abs(slope) * .46), mark.z);
          landingId = mark.id;
        }
        // The shadow is there only while he is in the air: from the takeoff (42 % of the warning, src/shadow.js TRAVEL).
        const k = clamp(((mark.total - left + mix) / mark.total - .42) / .58, 0, 1), radius = mark.r * (.55 + .45 * k);
        if (k <= 0) continue;
        landing.material.uniforms.uProgress.value = k;
        landing.scale.set(radius, 1, radius / Math.cos(landing.rotation.x));
        landing.visible = true;
        if (quick && left > 0 && left <= 12) {
          for (let i = 0; i < 2; i++) {
            const a = rand(6.283), r = rand(0, radius * .55);
            tremble(mark.x + Math.cos(a) * r, mark.z + Math.sin(a) * r, i === 0);
          }
          trembleTick = run.tick;
        }
      } else if (shaking && e.type === 'colossus' && (e.move === 'stomp' || e.move === 'fist') &&
        e.stateTick >= e.stateTicks / 2 && e.stateTick < e.stateTicks && left > 0) {
        tremble(mark.x, mark.z, false);
        trembleTick = run.tick;
      }
    }
    if (!landing.visible) landingId = null;
  }
  const effects = {
    group, bits, sparks, dust, dustRing, motes, slash, makeShaft,
    /** A stone villager knocked on: a little dust off the stone. */
    knock(e) { dust(e.x, e.y, e.z, 8, .35, .3); },
    /** A villager's stone breaks as she wakes: a low ring of stone dust at her feet, a puff off her shoulders. */
    wake(e) { dustRing(e.x, e.ground ?? e.y - 1, e.z, 16, .5, 1.1); dust(e.x, e.y, e.z, 18, .9, .45); },
    /** The warm air takes a falling cloak (glide.js warmCatch): a breath of its dust rises from the ground under him. */
    warmBreath(e) {
      burst(10, a => {
        const r = rand(.3, 1.3);
        bits.add('dust', e.x + Math.cos(a) * r, e.ground + rand(.05, .3), e.z + Math.sin(a) * r, { vx: Math.cos(a) * rand(.2, .6), vy: rand(2.2, 4.2),
          vz: Math.sin(a) * rand(.2, .6), size: rand(.2, .35), grow: .6, life: rand(.6, 1), color: DUST, alpha: .28, drag: 1.6 });
      });
    },
    wayHint(hero, target) {
      const dx = target.x - hero.x, dz = target.z - hero.z, gap = Math.hypot(dx, dz);
      if (gap < .01) return;
      Object.assign(way, { x: hero.x, y: hero.y + 1.35, z: hero.z, fx: dx / gap, fz: dz / gap,
        reach: Math.min(gap, 5), age: 0, beat: 0 });
    },
    place(place) { stage = place; },
    /** No dust veils the Keeper standing at `p` ({ x, y, z }) while it is given; null lets dust over him again. */
    // It holds for the picture it is given in: a picture without a call lets the dust back.
    keepClear(p) { if (p) { bits.clear.set(p.x, p.y, p.z, 1); clearLease = 2; } else { bits.clear.w = 0; clearLease = 0; } },
    reset() {
      bits.reset();
      bits.clear.w = 0; clearLease = 0;
      way.age = 2;
      shadowGlow.smoky = false;
      ember = 0;
      landing.visible = false; landingId = null; trembleTick = -Infinity;
      sea.group.visible = blade.visible = false;
      ward.visible = false;
      arc.mesh.visible = false;
      for (const m of keeperParts) m.visible = false;
      trail.move = trail.arc = null;
      blowHits = 0;
      keeperKills.clear();
      flying.clear(); stuck.length = 0; struckBy.clear(); spears.mesh.count = 0; pendingStuck = null;
      for (const s of [...stabs, upStreak]) s.t = 9;
      for (const m of marks) { m.mesh.visible = false; m.id = null; }
      for (const w of winds) w.visible = false;
      slash.reset();
    },
    leaves(spots, fx, fz, lift = 0) {
      for (const [x, z] of spots.slice(0, 46)) {
        const y = ground(x, z);
        if (y === null) continue;
        const g = rand(.75, 1.25), dry = Math.random() < .25;
        bits.add('leaf', x, y + lift + rand(.15, .6), z, {
          vx: fx * rand(1, 3.4) + rand(-1.4, 1.4), vy: rand(1.4, 4.2), vz: fz * rand(1, 3.4) + rand(-1.4, 1.4), size: rand(.16, .34), long: .26, life: rand(.7, 1.5),
          color: dry ? [.60 * g, .48 * g, .16 * g] : [GREEN[0] * g, GREEN[1] * g, GREEN[2] * g], fall: 5.4, drag: 2.0, spin: rand(-11, 11), flip: rand(5, 14), floor: y + .04
        });
      }
    },
    seeker(hero, target) {
      const dx = target.x - hero.x, dz = target.z - hero.z, gap = Math.hypot(dx, dz);
      const speed = Math.min(5.8, gap / .85), fx = dx / (gap || 1), fz = dz / (gap || 1);
      const light = { vx: fx * speed, vy: .35, vz: fz * speed, drag: .2, color: [1, .83, .42] };
      bits.add('star', hero.x, hero.y + 1.35, hero.z, { ...light, size: .64, life: 1 });
      for (let i = 1; i <= 5; i++) {
        const s = 1 - i * .085;
        bits.add('spark', hero.x, hero.y + 1.35, hero.z, {
          ...light, vx: light.vx * s, vz: light.vz * s, size: .40 - i * .045, life: 1 - i * .08
        });
      }
    },
    event(e, run) {
      const y = e.x === undefined ? 0 : ground(e.x, e.z) ?? run.hero.y;
      switch (e.type) {
        // A blow whose power was taken ends with nothing drawn after it.
        case 'dropped':
          if (trail.arc) trail.arc.mesh.visible = false;
          heavy.mesh.visible = lungeStreak.mesh.visible = fallStreak.mesh.visible = false;
          trail.arc = trail.move = null;
          blowHits = 0;
          break;
        // The Dawn cast in the Dawn's film (takings.js): its own burst from his hand, smaller, toward the King.
        case 'cast': this.keeperBlow({ ...e, move: 'dawn', reach: 2.4, film: true }, y, run); break;
        case 'swing': {
          if (e.move) { blowHits = 0; this.keeperBlow(e, y, run); break; }
          const u = arc.uniforms, way = e.index === 1 ? -1 : 1;
          u.uT.value = 0; u.uHalf.value = e.half * 1.12; u.uReach.value = e.reach * .96; u.uTilt.value = SWING_TILT[e.index];
          u.uFlame.value = e.fire ? 1 : 0;
          u.uWidth.value = .58; u.uRise.value = 0; u.uUpright.value = 0; u.uRim.value.setRGB(2.4, 2.2, 1.8);
          u.uColor.value.set(run.cards.includes('ember') ? 0xff7a2c : 0xffd27a);
          arc.long = e.index === 2 ? .30 : .21;
          arc.mesh.scale.set(way, 1, 1);
          arc.mesh.rotation.y = Math.atan2(e.fx, e.fz);
          arc.mesh.visible = true;
          const pose = bladePoses.get(run.hero);
          if (e.fire && pose) sparks(pose.tip.x, pose.tip.y, pose.tip.z, 7, GOLD, 3.4, e.fx, e.fz);
          break;
        }
        case 'hit': {
          if (e.stuck) pendingStuck = e;
          // The guardian's rigid rig finds the actual surface of the struck piece and emits its own chips and sparks.
          if (e.enemyType === 'colossus') break;
          if (e.move) {
            // Foes glow cold violet where gold strikes them; the hammer and the fall throw them up. A launched foe is
            // struck where it hangs; the spear's touch, at the spear's height.
            // A blow that strikes again and again (the storm's thrusts, the wheel's turns) sprays less each time.
            const again = e.move === 'wheel' || e.move === 'storm', crowd = ++blowHits > (again ? 3 : CROWD_SPRAY), small = CROWD.includes(e.enemyType);
            const high = (typeof e.y === 'number' && !small ? e.y : y + .9) + (lifted.get(e.id) ?? 0);
            // On a guardian's guard: grey stone chips, no glow; his opening takes the cold violet of a real wound.
            if (e.guarded) { sparks(e.x, high, e.z, 4, SLATE, 3.2, e.fx, e.fz); break; }
            sparks(e.x, high, e.z, crowd ? again ? 1 : 3 : again ? 3 : 6, VIOLET, 4.5, e.fx, e.fz);
            struckBy.set(e.id, e.move);
            if (e.killed) keeperKills.set(e.id, e.move);
            // A foe killed by a blow that throws flies as the living ones do (they fly by the rules' `flinch`).
            if (e.killed && small && THROWN[e.move]) tossed.set(e.id, { t: 0, ...THROWN[e.move] });
            // Thrown up only when the blow ends or breaks it: a soldier that stands its ground keeps its feet for its own blow.
            if ((e.move === 'smash' || e.move === 'plunge' || e.reaction === 'crush' && e.move !== 'ram') && (e.killed || e.enemyType !== 'soldier' || e.armorBreak)) tossed.set(e.id, { t: 0, h: e.move === 'plunge' ? 1.5 : 1.1, life: .55 });
            // keeper-weapons (src/reactions.js): the soldier's armour throws a blade's sparks back, bright and wide.
            if (e.armor) {
              sparks(e.x, high + .2, e.z, 14, PALE, 7, -e.fx, -e.fz);
              bits.add('star', e.x, high + .2, e.z, { size: 2.2, life: .12, color: PALE, turn: rand(1.5) });
              break;
            }
            // The spear goes through: fire out of the foe's back along the thrust. The hammer crushes: dust at its feet.
            if (!crowd && e.reaction === 'pierce') sparks(e.x + e.fx * .5, high, e.z + e.fz * .5, 9, WEAPON_COLOR.spear, 7, e.fx, e.fz);
            if (!crowd && e.reaction === 'crush') dust(e.x, y, e.z, 6, 1.1, .4, SLATE);
            if (!crowd && small && e.move !== 'dawn') {
              // The weapon's own colour off the body, and a little flash: many foes struck at once read as many.
              const color = WEAPON_COLOR[weaponOfMove(e.move)];
              sparks(e.x, high, e.z, again ? 5 : 8, color, 5.5, e.fx, e.fz);
              bits.add('star', e.x, high, e.z, { size: blowHits === 1 ? 1.5 : 1, life: .1, color, turn: rand(1.5) });
              break;
            }
            if (e.move === 'dawn') {
              if (e.killed && crowd) embers(e.x, y + .5, e.z, 3, 1.5);
              else if (e.killed) {
                // Burnt to ash: dark flakes that rise, the last embers in them.
                burst(7, a => bits.add('crumb', e.x + Math.cos(a) * .3, y + rand(.3, 1.3), e.z + Math.sin(a) * .3, { vx: Math.cos(a) * .6, vy: rand(1.2, 2.6), vz: Math.sin(a) * .6, size: rand(.08, .17), life: rand(.8, 1.4), color: ASH, fall: -.6, drag: 1.2, spin: rand(-6, 6) }));
                embers(e.x, y + .5, e.z, 5, 1.5);
              } else sparks(e.x, y + 1.4, e.z, 12, GOLD, 5);
              break;
            }
            if (crowd) break;
          }
          if (CROWD.includes(e.enemyType)) { sparks(e.x, y + .8, e.z, e.index === 2 ? 9 : 6, e.fire ? GOLD : PALE, 5, e.fx, e.fz); break; }
          const big = e.move ? !/slash/.test(e.move) : e.index === 2;
          const high = typeof e.y === 'number' && e.move ? e.y : y + (e.enemyType === 'warden' ? 1.6 : e.enemyType === 'blob' ? .45 : e.enemyType === 'shadow' ? 1.3 : .9);
          if (e.fire && (e.enemyType === 'shade' || e.enemyType === 'shadow')) {
            for (const foe of run.enemies) if (foe.id === e.id) { fireCuts.set(foe, e); break; }
            sparks(e.x, high, e.z, big ? 14 : 8, GOLD, 5.4, e.fx, e.fz);
            break;
          }
          sparks(e.x, high, e.z, big ? 18 : 10, e.move ? WEAPON_COLOR[weaponOfMove(e.move)] : PALE, big ? 8 : 5.5, e.fx, e.fz);
          bits.add('star', e.x, high, e.z, { size: big ? 2.1 : 1.35, life: .13, color: PALE, turn: rand(1.5) });
          if (e.enemyType === 'blob') burst(7, a => bits.add('dust', e.x, high, e.z, { vx: Math.cos(a) * 2.2 + e.fx * 2, vy: rand(1, 3), vz: Math.sin(a) * 2.2 + e.fz * 2, size: rand(.10, .22), life: .5, color: [.40, .13, .42], alpha: .95, fall: 10, drag: 1 }));
          else if (e.enemyType !== 'raider') burst(6, a => bits.add('leaf', e.x, high, e.z, { vx: Math.cos(a) * 2.6, vy: rand(1, 3.4), vz: Math.sin(a) * 2.6, size: rand(.08, .2), long: .9, life: .7, color: [.46, .40, .34], fall: 12, spin: rand(-9, 9), floor: y + .04 }));
          break;
        }
        case 'armorBreak': {
          // The hammer bursts the soldier's armour: plates fly off him, a ring of dust, a white flash.
          burst(14, a => { const v = rand(2, 4.5); bits.add('crumb', e.x + Math.cos(a) * .3, y + rand(.8, 1.5), e.z + Math.sin(a) * .3, {
            vx: Math.cos(a) * v + e.fx * 1.5, vy: rand(2.5, 5), vz: Math.sin(a) * v + e.fz * 1.5, size: rand(.16, .3), life: rand(1.2, 1.8), color: [.72, .77, .86],
            fall: 15, drag: .5, spin: rand(-14, 14), floor: y + .04, bounce: .35 }); });
          sparks(e.x, y + 1.1, e.z, 16, PALE, 7);
          bits.add('star', e.x, y + 1.1, e.z, { size: 3, life: .14, color: PALE, turn: rand(1.5) });
          dust(e.x, y, e.z, 8, 1.6, .45, SLATE);
          break;
        }
        case 'flinch': {
          // A small foe thrown by a heavy blow: the rules slide it away, the picture lifts it, each blow its own way.
          const by = e.thrown && struckBy.get(e.id);
          if (by && THROWN[by] && !tossed.has(e.id)) {
            tossed.set(e.id, { t: 0, ...THROWN[by], h: THROWN[by].h * rand(.8, 1.15) });
            const foe = run.enemies.find(f => f.id === e.id);
            if (foe && by === 'sweep') dust(foe.x, (ground(foe.x, foe.z) ?? y) + .05, foe.z, 2, .9, .35, SLATE);
          }
          break;
        }
        case 'throw': this.thrown(e, run); break;
        case 'spearBurst': this.spearBurst(e, run); break;
        case 'spearEnd': this.spearEnd(e, run); break;
        case 'spearBlock': sparks(e.x, e.y, e.z, 10, SPEAR, 6, -e.fx, -e.fz); break;
        case 'kill':
          if (keeperKills.has(e.id)) {
            // The Dawn's ash is its kills' end; a crowd blow past its first foes leaves a small puff.
            const by = keeperKills.get(e.id);
            keeperKills.delete(e.id);
            if (by === 'dawn') break;
            if (blowHits > CROWD_SPRAY || by === 'wheel' || by === 'storm') { dust(e.x, y + .3, e.z, 3, 2, .5, DUST); break; }
          }
          if (CROWD.includes(e.enemyType)) {
            dust(e.x, y + .6, e.z, 6, 1.5, .45, ASH);
            burst(4, a => bits.add('spark', e.x, y + .9, e.z, { vx: Math.cos(a) * .8, vy: rand(1.2, 2.6), vz: Math.sin(a) * .8, size: rand(.07, .16), life: rand(.5, 1), color: [.75, .4, 1.3], fall: 1.5, drag: 1.4 }));
            break;
          }
          if (e.enemyType === 'shade') { dust(e.x, y + 1, e.z, 8, 1.3, .55, SMOKE); break; }
          dust(e.x, y + .3, e.z, 9, 2.4, .6, e.enemyType === 'blob' ? [.42, .20, .46] : DUST); sparks(e.x, y + .6, e.z, 12, GOLD, 4); break;
        case 'dash': dust(e.x, y, e.z, 5, 1.2, .32); break;
        case 'dashHit': sparks(e.x, y + .8, e.z, 14, [.8, .95, 1], 7); break;
        case 'windHit': sparks(e.x, y + .8, e.z, 10, PALE, 6); break;
        case 'hurt':
          sparks(e.x, y + .9, e.z, 10, CORAL, 5, e.fx, e.fz);
          // A blow that knocks the Keeper out of his own leaves no trail of it.
          if (run.hero.floored > run.tick && trail.move) {
            if (trail.arc) trail.arc.mesh.visible = false;
            heavy.mesh.visible = lungeStreak.mesh.visible = fallStreak.mesh.visible = false;
            trail.arc = trail.move = null;
          }
          break;
        case 'ward':
          wardAge = 0;
          ward.visible = true;
          break;
        case 'glint': {
          // The vigil's crowd glints in its own bodies (horde.js); the isle's blows by colour and shape here.
          if (!e.color) break;
          const foe = run.enemies.find(f => f.id === e.id), at = foe ?? e, fy = foe?.y ?? y, high = (foe?.tall ?? 1.8) * .8;
          // In the Dark Mouth the water at his feet carries the thorn ring (mother.js).
          if (foe?.guard === 'tide' && foe.part === 2 && (e.move === 'tail' || e.move === 'wave' ||
              (e.move === 'gulp' && e.swing === 0 && e.color === 'violet'))) break;
          if (e.color === 'white') {
            // The jaw hinge is buried in the head. Put the same white star just
            // ahead of the lip, along the live bite sector (swing 0 or 1).
            const gulp = foe?.guard === 'tide' && foe.part === 2 && e.move === 'gulp';
            const snap = foe?.guard === 'tide' && foe.part === 1 && e.move === 'snap';
            const bite = (snap || gulp) && run.marks.find(m => m.enemyId === e.id && m.cast === e.cast &&
              m.swing === e.swing && m.kind === 'sector' && m.glint === 'white' && !m.done && m.due > run.tick);
            if (snap && (!bite || foe.state !== 'tell' || foe.move !== 'snap')) break;
            // Help flashes before the breach. Then follow the cheek, not the fixed sector.
            const hinge = snap && !foe.tide.out ? bite.x + SNAP_ADVANCE * bite.fx : at.x;
            const x = snap ? hinge + 2.23 * bite.fx : bite ? bite.x + 3.2 * bite.fx : at.x;
            const z = gulp && bite ? bite.z + 3.2 * bite.fz : at.z;
            const top = fy + (snap ? 1.52 : bite ? 3.04 : high);
            bits.add('star', x, top, z, { size: 1.5, life: .26, color: GLINT_WHITE, turn: .785 });
            bits.add('star', x, top, z, { size: .7, life: .34, color: GLINT_WHITE, spin: 3 });
            burst(6, a => bits.add('spark', x, top, z, { vx: Math.cos(a) * 2.2, vy: rand(.4, 1.6), vz: Math.sin(a) * 2.2, size: rand(.06, .12), life: rand(.18, .3), color: GLINT_WHITE, drag: 4 }));
          } else {
            const t = thorns[thornNext++ % thorns.length];
            t.age = 0;
            t.mesh.position.set(at.x, fy + .05, at.z);
            t.mesh.scale.setScalar((foe?.radius ?? .5) + 2.2);
            t.mesh.visible = true;
            burst(5, a => bits.add('dust', at.x + Math.cos(a) * .4, fy + rand(.4, 1.4), at.z + Math.sin(a) * .4, { vx: Math.cos(a) * .6, vy: rand(.2, .7), vz: Math.sin(a) * .6, size: rand(.3, .5), grow: .3, life: .45, color: [.3, .08, .55], alpha: .5, drag: 2.5 }));
          }
          break;
        }
        case 'counter': {
          // The best moment of the fight, kept readable: a small hard star of gold-white where blade meets blow, long
          // thin rays, sparks thrown off along the foe's swing; both silhouettes stay clear through the stop. A thin
          // fast ring of gold runs out on the ground.
          const to = e.at ?? e, h = run.hero;
          const reach = Math.min(1.1, Math.hypot(to.x - e.x, to.z - e.z) * .5);
          const mx = e.x + e.fx * reach, mz = e.z + e.fz * reach, my = h.y + 1.15 * tall;
          bits.add('flare', mx, my, mz, { size: 1.6, life: .2, color: [1.9, 1.6, 1.05], turn: .3 });
          bits.add('spark', mx, my, mz, { size: .22, life: .14, color: [2.4, 2.3, 2.1] });
          // The foe's blade came across the hero's: the sparks fly on along its swing, to both sides of the line between them.
          const sx = -e.fz, sz = e.fx;
          for (const side of [1, -1]) burst(9, () => {
            const s = rand(4, 9) * side;
            bits.add('spark', mx, my, mz, { vx: sx * s + e.fx * rand(-1, 2), vy: rand(-.5, 2.5), vz: sz * s + e.fz * rand(-1, 2), size: rand(.05, .11), life: rand(.18, .4), color: GOLD, fall: 7, drag: 2.5 });
          });
          ring(counterRing, 0, h.x, h.y, h.z, 3.4);
          counterRing.life = .26;
          break;
        }
        case 'finish': {
          const to = e.at ?? run.hero;
          ring(sun, 0, to.x, run.hero.y, to.z, 4.5);
          sun.life = 1.1;
          embers(to.x, run.hero.y + 1.4 * tall, to.z, 46, 6);
          bits.add('star', to.x, run.hero.y + 1.4 * tall, to.z, { size: 5, life: .18, color: PALE });
          break;
        }
        case 'aftershock':
          ring(shock, 0, e.x, y, e.z, e.reach);
          shock.life = .5;
          dust(e.x, y, e.z, 14, e.reach * .8, .5, SLATE);
          break;
        case 'kindle': {
          const pose = bladePoses.get(run.hero);
          if (pose) embers(pose.tip.x, pose.tip.y, pose.tip.z, 14, 2.2);
          break;
        }
        case 'grow': {
          const h = run.hero;
          embers(h.x, h.y + .4, h.z, 48, 4.5);
          bits.add('star', h.x, h.y + 1.3 * tall, h.z, { size: 3.4, life: .3, color: GOLD });
          break;
        }
        case 'guardianPart':
          if (!e.begun) { const g = run.enemies.find(f => f.id === e.id); if (g) { dust(g.x, g.y ?? y, g.z, 30, 5, 1.1, SLATE); this.stones(g.x, g.y ?? y, g.z, 10); } }
          break;
        case 'shrug': ring(shrugRing, 0, e.x, y, e.z, 3.2); shrugRing.life = .35; dust(e.x, y, e.z, 18, 3.4, .7, SLATE); break;
        case 'awake': embers(e.x, y + 1, e.z, 90, 6); bits.add('star', e.x, y + 2.4, e.z, { size: 6, life: .4, color: GOLD }); break;
        case 'foeLand': dust(e.x, y, e.z, e.height > 3 ? 14 : 6, 2.4, .6); break;
        case 'strike':
          if (e.enemyType === 'warden' && e.move !== 'stones') { dust(e.x, y, e.z, 22, e.move === 'slam' ? 6.5 : 5, .9); this.stones(e.x, y, e.z, 12); }
          else if (e.enemyType === 'blob') dust(e.x, y, e.z, 7, 2.4, .35);
          else if (e.enemyType === 'shadow') this.blow(e, y);
          else if (e.enemyType === 'colossus') {
            const floor = stage.floor?.(e.x, e.z) ?? y;
            dust(e.x, floor, e.z, 26, 7, 1.05, SLATE);
            this.stones(e.x, floor, e.z, 20);
            sparks(e.x, floor + .2, e.z, 12, [.80, .36, 1.9], 6);
          }
          break;
        case 'blockLand':
          dust(e.x, y + .12, e.z, 24, 5.5, .9, SLATE);
          this.stones(e.x, y, e.z, 18);
          break;
        case 'blockBreak':
          if (e.cancelled) break;
          for (let i = 0; i < 18; i++) {
            const a = i * 2.4;
            bits.add('crumb', e.x, e.y ?? y, e.z, { vx: Math.cos(a) * 4, vy: rand(1, 5), vz: Math.sin(a) * 4,
              size: rand(.14, .36), life: .95, color: SLATE, fall: 12, spin: a, floor: y });
          }
          sparks(e.x, e.y ?? y, e.z, 10, [.8, .36, 1.9], 4);
          break;
        case 'block':
          dust(e.x, y, e.z, 16, 3.2, .7, SLATE);
          this.stones(e.x, y, e.z, 10);
          break;
        case 'roar': case 'slain':
          dust(e.x, y, e.z, 26, 11, 1.4, SMOKE);
          this.stones(e.x, y, e.z, 18);
          embers(e.x, y + 2.6, e.z, e.type === 'slain' ? 90 : 54, 9);
          break;
        case 'kneel': dust(e.x, y, e.z, 16, 4, 1, SLATE); embers(e.x, y + 1.6, e.z, 20, 4); break;
        case 'rise': dust(e.x, y, e.z, 20, 3.4, 1.4, SMOKE); break;
        case 'stone': this.stones(e.x, y, e.z, 16); dust(e.x, y, e.z, 12, 2.8, .7); slash.pillar(e.x, y, e.z); break;
        case 'crash': dust(e.x, y, e.z, 16, 3.4, .8); this.stones(e.x, y, e.z, 10); break;
        case 'spawn': if (e.enemyType !== 'shade') dust(e.x, y, e.z, 9, 1.8, .5); break;
        case 'crumble': {
          const north = e.z - .65, height = ground(e.x, north) ?? stage.floor(e.x, north);   // the stairs there may be gone already
          dust(e.x, height, e.z, 10, 3.6, .55, SLATE);
          for (let i = 0; i < 6; i++) bits.add('crumb', e.x + rand(-3.3, 3.3), height, e.z, {
            vx: rand(-.9, .9), vy: rand(-.6, .9), vz: rand(.3, 2), size: rand(.14, .37), life: rand(.65, 1.1), color: SLATE, fall: 12, spin: rand(-9, 9)
          });
          break;
        }
        case 'land':
          heroCues.set(run.hero, e);
          if (e.hard) burst(12, a => bits.add('dust', e.x + Math.cos(a) * .35, y + .08, e.z + Math.sin(a) * .35, {
            vx: Math.cos(a) * 2.4, vz: Math.sin(a) * 2.4, vy: .24, size: .26, grow: 1.5, life: .36, color: SLATE, alpha: .6, drag: 3
          }));
          break;
        case 'back': heroCues.set(run.hero, e); break;
        case 'fell': dust(e.x, y, e.z, 7, 1.8, .36, SLATE); break;
        case 'broken': {
          const h = run.hero, pose = bladePoses.get(h);
          bladeAge = 0;
          blade.visible = true;
          if (pose) { blade.position.copy(pose.light); blade.quaternion.copy(pose.rotation); }
          else { blade.position.set(h.x, h.y + 1.05, h.z); blade.rotation.set(0, Math.atan2(h.fx, h.fz), -.4); }
          bladeVelocity.set(h.fx * 3.4, 4.8, h.fz * 3.4);
          sparks(blade.position.x, blade.position.y, blade.position.z, e.film ? 10 : 24, GOLD, e.film ? 3 : 6);
          // In the flame's film: a white flash as wide as the hand, never the frame.
          if (e.film) bits.add('star', blade.position.x, blade.position.y, blade.position.z, { size: .9, life: .09, color: [1.8, 1.75, 1.6] });
          shared.uFire.value.w = 0;
          break;
        }
        case 'sea':
          sea.group.visible = true;
          sea.group.position.set(e.x, stage.sea + .08, e.z);
          sea.age.value = 0;
          burst(20, a => bits.add('dust', e.x, stage.sea + .18, e.z, {
            vx: Math.cos(a) * rand(1, 3), vy: rand(2.7, 7), vz: Math.sin(a) * rand(1, 3), size: rand(.13, .32), grow: .65, life: rand(.4, .85), color: FOAM, fall: 12
          }));
          break;
        case 'heal': { const h = run.hero, hy = h.y; burst(12, a => bits.add('spark', h.x + Math.cos(a) * .5, hy + rand(.2, 1), h.z + Math.sin(a) * .5, { vy: rand(.8, 2), size: .16, life: rand(.4, .9), color: [1, .50, .36] })); break; }
      }
    },
    /** The hero's height: the Keeper's trails sit at his shoulders, not the apprentice's. */
    body(height) { tall = height / 1.65; },
    /** Embers and a breath of smoke off a weapon that leaves the Keeper's hand. */
    puff(x, y, z, n) { embers(x, y - .4, z, n, 1.6); dust(x, y, z, 3, .5, .3, SMOKE); },
    /** The Dawn gathers between his hands: sparks drawn in from round him, more as it fills (k 0..1). */
    gather(x, y, z, k) {
      gathered += .5 + k * 1.6;
      while (gathered >= 1) {
        gathered--;
        const a = rand(6.283), b = rand(-.8, 1.2), r = rand(1.2, 2.2), ox = Math.cos(a) * r, oy = b, oz = Math.sin(a) * r;
        bits.add('spark', x + ox, y + oy, z + oz, { vx: -ox * 3.2, vy: -oy * 3.2, vz: -oz * 3.2, size: rand(.07, .16), life: .3, color: GOLD, drag: 0 });
      }
      if (Math.random() < k * .5) bits.add('star', x, y, z, { size: .5 + k * 1.3, life: .1, color: PALE, turn: rand(1.5) });
    },
    /** A weapon comes into the Keeper's hand: n gold embers drawn into it from round it, arriving together. */
    kindle(x, y, z, n) {
      burst(n, a => {
        const r = rand(.55, 1.1), b = rand(-.6, .8), life = rand(.16, .22), ox = Math.cos(a) * r, oy = b * r, oz = Math.sin(a) * r;
        bits.add('spark', x + ox, y + oy, z + oz, { vx: -ox / life, vy: -oy / life, vz: -oz / life, size: rand(.06, .13), life, color: GOLD, drag: 0 });
      });
    },
    /** The moment a Keeper's blow makes contact, read from its swing event: where, how far, which blow. */
    keeperBlow(e, y, run) {
      const fx = e.fx, fz = e.fz;
      switch (e.move) {
        case 'slash': case 'backslash': {
          const pose = bladePoses.get(run.hero);
          if (e.fire && pose) sparks(pose.tip.x, pose.tip.y, pose.tip.z, 7, GOLD, 3.4, fx, fz);
          break;
        }
        case 'whirl':
          // The spear's ring: sparks thrown out all round at its reach, and a crest of fire over the ground to the
          // edge of what it hits.
          burst(22, a => bits.add('spark', e.x + Math.cos(a) * e.reach * .97, y + 1.1 * tall, e.z + Math.sin(a) * e.reach * .97, { vx: Math.cos(a) * 4, vy: rand(.2, 1.6), vz: Math.sin(a) * 4, size: rand(.08, .18), life: rand(.2, .4), color: GOLD, fall: 6, drag: 3 }));
          dust(e.x, y, e.z, 8, e.reach * .9, .45, SLATE);
          ring(shock, 0, e.x, y, e.z, e.reach);
          shock.uniforms.uColor.value.set(1.55, 1.02, .38);
          shock.life = .32;
          break;
        case 'smash': case 'plunge': {
          // Stone breaks under the hammer: gold cracks, a ring of dust and shock out to its reach, stones and embers up.
          // keeper-weapons: the chain grows (`at`, `heavy`): a tap a short crack and no ring, the third a small ring, the
          // great finisher long cracks, a wide ring and more of everything. Elsewhere (no `at`) the full smash.
          const plunge = e.move === 'plunge', grade = plunge ? 'plunge' : e.heavy ? 'finish' : e.at === undefined || e.at >= 2 ? 'third' : 'tap';
          const G = { tap: { crack: .45, ring: 0, dust: 8, crumbs: 5, stones: 1, embers: 6, star: 2 },
            third: { crack: .8, ring: .7, life: .32, dust: 16, crumbs: 10, stones: 3, embers: 14, star: 3.2 },
            plunge: { crack: .95, ring: 1, life: .55, dust: 26, crumbs: 14, stones: 8, embers: 26, star: 4.2 },
            finish: { crack: 1.45, ring: 1.75, life: .6, dust: 30, crumbs: 18, stones: 9, embers: 30, star: 4.8 } }[grade];
          if (e.at === undefined && !plunge) Object.assign(G, { ring: 1, life: .45, dust: 18, stones: 4, embers: 16 });
          for (const [i, c] of cracks.slice(0, grade === 'finish' ? 2 : 1).entries()) {
            const c_ = grade === 'finish' ? c : cracks[crackNext++ % cracks.length];
            c_.age = 0;
            c_.uniforms.uSeed.value = rand(10);
            c_.uniforms.uHot.value.set(2.2, grade === 'finish' ? 1 : 1.35, grade === 'finish' ? .25 : .45);
            c_.mesh.position.set(e.x, y + .03 + i * .005, e.z);
            c_.mesh.rotation.y = rand(6.28);
            c_.mesh.scale.setScalar(e.reach * (i ? .75 : G.crack));
            c_.mesh.visible = true;
          }
          if (G.ring) {
            ring(shock, 0, e.x, y, e.z, e.reach * G.ring);
            shock.uniforms.uColor.value.set(1.55, grade === 'finish' ? .85 : 1.02, grade === 'finish' ? .28 : .38);
            shock.life = G.life;
          }
          burst(G.dust, a => bits.add('dust', e.x + Math.cos(a) * .5, y + .1, e.z + Math.sin(a) * .5, {
            vx: Math.cos(a) * e.reach * 2.4, vz: Math.sin(a) * e.reach * 2.4, vy: rand(.2, .9), size: rand(.3, .55), grow: 1.4, life: rand(.45, .7), color: SLATE, alpha: .7, drag: 3.4 }));
          // Chips of the floor thrown up from under the head: grey, they fall, hop and skid.
          burst(G.crumbs, a => { const s = rand(1.2, 3.8); bits.add('crumb', e.x + Math.cos(a) * .25, y + .12, e.z + Math.sin(a) * .25, {
            vx: Math.cos(a) * s, vy: rand(2.6, 5.6), vz: Math.sin(a) * s, size: rand(.09, .2), life: rand(1.1, 1.6), color: CHIP[Math.floor(rand(CHIP.length))],
            fall: 16, drag: .4, spin: rand(-12, 12), floor: y + .04, bounce: .38 }); });
          this.stones(e.x, y, e.z, G.stones);
          embers(e.x, y + .2, e.z, G.embers, 5.5);
          bits.add('star', e.x, y + .4, e.z, { size: G.star, life: .12, color: PALE, turn: rand(1.5) });
          break;
        }
        case 'lunge':
          dust(e.x, y, e.z, 7, 1.6, .45, SLATE);
          break;
        case 'ram':
          // The hammer's charge: the floor scuffed along the way, chips kicked up.
          dust(e.x, y, e.z, 12, 2, .5, SLATE);
          this.stones(e.x, y, e.z, 2);
          break;
        case 'heave':
          // The flat swing throws a fan of sparks and dust out to its side.
          burst(18, a => bits.add('spark', e.x + Math.cos(a) * e.reach * .9, y + rand(.6, 1.2) * tall, e.z + Math.sin(a) * e.reach * .9, { vx: Math.cos(a) * rand(3, 6), vy: rand(.3, 1.6), vz: Math.sin(a) * rand(3, 6), size: rand(.08, .18), life: rand(.25, .45), color: a % 2 < 1 ? EMBER : GOLD, fall: 5, drag: 2.6 }));
          dust(e.x, y, e.z, 9, e.reach, .45, SLATE);
          break;
        case 'upswing': {
          // From under up: a streak of light up in front of him, chips thrown high.
          const ux = e.x + fx * 1.1, uz = e.z + fz * 1.1, uy = ground(ux, uz) ?? y;
          upStreak.t = 0; upStreak.mesh.visible = true;
          upStreak.mesh.position.set(ux, uy, uz);
          upStreak.mesh.rotation.set(-Math.PI / 2, 0, 0);
          upStreak.mesh.scale.set(1, 1, 3);
          upStreak.uniforms.uHead.value = 0; upStreak.uniforms.uAge.value = 0;
          burst(10, a => { const v = rand(1, 3); bits.add('crumb', ux + Math.cos(a) * .3, uy + .12, uz + Math.sin(a) * .3, {
            vx: Math.cos(a) * v, vy: rand(5, 8), vz: Math.sin(a) * v, size: rand(.1, .2), life: rand(1.1, 1.6), color: CHIP[Math.floor(rand(CHIP.length))],
            fall: 16, drag: .4, spin: rand(-12, 12), floor: uy + .04, bounce: .38 }); });
          dust(ux, uy, uz, 10, 2.2, .55, SLATE);
          break;
        }
        case 'dive': {
          // The spear driven down where he lands: a short crack round its point, a small ring, a spurt of fire.
          const c = cracks[crackNext++ % cracks.length];
          c.age = 0; c.uniforms.uSeed.value = rand(10); c.uniforms.uHot.value.set(2.3, 1.45, .5);
          c.mesh.position.set(e.x, y + .03, e.z); c.mesh.rotation.y = rand(6.28); c.mesh.scale.setScalar(e.reach * .6); c.mesh.visible = true;
          ring(shock, 0, e.x, y, e.z, e.reach * .9);
          shock.uniforms.uColor.value.set(1.6, 1.1, .45); shock.life = .35;
          burst(14, a => bits.add('spark', e.x, y + .2, e.z, { vx: Math.cos(a) * rand(2, 4), vy: rand(2, 5), vz: Math.sin(a) * rand(2, 4), size: rand(.08, .16), life: rand(.25, .45), color: GOLD, fall: 9, drag: 1.5 }));
          dust(e.x, y, e.z, 8, 1.6, .45, SLATE);
          break;
        }
        case 'thrust': this.stab(e, run, 0, 1); break;
        case 'storm':
          // Four quick thrusts, each a little off the last; the carry draws its own streak (keeperTrails).
          if (!(e.window >= run.tuning.keeper.storm.windows)) this.stab(e, run, e.window ? (e.window % 2 ? 1 : -1) * rand(.1, .26) : 0, rand(.75, .95));
          else dust(e.x, y, e.z, 6, 1.8, .45, SLATE);
          break;
        case 'rise': case 'air1': case 'air2': case 'air3': {
          const pose = bladePoses.get(run.hero);
          if (pose) sparks(pose.tip.x, pose.tip.y, pose.tip.z, 6, GOLD, 3.6, fx, fz);
          break;
        }
        case 'launch': {
          // A streak of light up from the stone in front of him, as high as the foes go; dust kicked from under them.
          const ux = e.x + fx * 1.2, uz = e.z + fz * 1.2, uy = ground(ux, uz) ?? y;
          upStreak.t = 0; upStreak.mesh.visible = true;
          upStreak.mesh.position.set(ux, uy, uz);
          upStreak.mesh.rotation.set(-Math.PI / 2, 0, 0);
          upStreak.mesh.scale.set(.8, .8, 3.3);
          upStreak.uniforms.uHead.value = 0; upStreak.uniforms.uAge.value = 0;
          dust(ux, uy, uz, 10, 2.4, .55, SLATE);
          bits.add('star', ux, uy + .8, uz, { size: 2.4, life: .12, color: PALE, turn: rand(1.5) });
          break;
        }
        case 'sweep':
          // Dust thrown along the ground round him where the low cut passes.
          burst(12, a => bits.add('dust', e.x + Math.cos(a) * e.reach * .8, y + .08, e.z + Math.sin(a) * e.reach * .8, {
            vx: -Math.sin(a) * 3 + Math.cos(a), vz: Math.cos(a) * 3 + Math.sin(a), vy: rand(.1, .5), size: rand(.22, .4), grow: .9, life: rand(.35, .6), color: SLATE, alpha: .6, drag: 3.4 }));
          break;
        case 'wheel': {
          const spec = run.tuning.keeper.wheel, turns = Math.ceil(spec.times[1] / spec.turn);
          if (e.window !== turns - 1) break;
          // The last turn throws them: fire flung out all round, a ring of shock, dust.
          burst(26, a => bits.add('spark', e.x + Math.cos(a) * e.reach * .9, y + rand(.5, 1.3) * tall, e.z + Math.sin(a) * e.reach * .9, { vx: Math.cos(a) * rand(5, 8), vy: rand(.5, 2.4), vz: Math.sin(a) * rand(5, 8), size: rand(.09, .2), life: rand(.3, .55), color: a % 2 < 1 ? EMBER : GOLD, fall: 5, drag: 2.4 }));
          ring(shock, 0, e.x, y, e.z, e.reach * 1.4);
          shock.uniforms.uColor.value.set(1.7, .8, .25);
          shock.life = .4;
          dust(e.x, y, e.z, 10, e.reach * 1.2, .5, SLATE);
          break;
        }
        case 'crack': {
          // Bigger than the smash: the stone splits wide and burns orange, a second ring of cracks inside the first,
          // more chips and stones, the small foes thrown up (`flinch` with `thrown`).
          for (const [i, c] of cracks.entries()) {
            c.age = 0;
            c.uniforms.uSeed.value = rand(10);
            c.uniforms.uHot.value.set(2.4, .78, .12);
            c.mesh.position.set(e.x, y + .03 + i * .005, e.z);
            c.mesh.rotation.y = rand(6.28);
            c.mesh.scale.setScalar(e.reach * (i ? .7 : 1.3));
            c.mesh.visible = true;
          }
          ring(shock, 0, e.x, y, e.z, e.reach * 1.5);
          shock.uniforms.uColor.value.set(1.8, .85, .25);
          shock.life = .5;
          burst(22, a => bits.add('dust', e.x + Math.cos(a) * .5, y + .1, e.z + Math.sin(a) * .5, {
            vx: Math.cos(a) * e.reach * 2.8, vz: Math.sin(a) * e.reach * 2.8, vy: rand(.2, 1.1), size: rand(.32, .6), grow: 1.5, life: rand(.5, .8), color: SLATE, alpha: .7, drag: 3.4 }));
          burst(16, a => { const v = rand(1.5, 4.6); bits.add('crumb', e.x + Math.cos(a) * .3, y + .12, e.z + Math.sin(a) * .3, {
            vx: Math.cos(a) * v, vy: rand(3, 6.6), vz: Math.sin(a) * v, size: rand(.1, .24), life: rand(1.1, 1.7), color: CHIP[Math.floor(rand(CHIP.length))],
            fall: 16, drag: .4, spin: rand(-12, 12), floor: y + .04, bounce: .38 }); });
          this.stones(e.x, y, e.z, 8);
          embers(e.x, y + .2, e.z, 18, 6);
          bits.add('star', e.x, y + .4, e.z, { size: 4.2, life: .13, color: [1, .7, .35], turn: rand(1.5) });
          break;
        }
        case 'dawn':
          ring(sun, 0, e.x, y, e.z, e.reach);
          sun.life = 1.25;
          // (Cast in the Dawn's film the burst stays local: no warm veil over the whole picture.)
          if (!e.film) { warm.age = 0; warm.mesh.visible = true; }
          embers(e.x, y + 1.6 * tall, e.z, 60, 7);
          dust(e.x, y, e.z, 20, e.reach * .5, 1.1, [.62, .5, .32]);
          bits.add('star', e.x, y + 1.6 * tall, e.z, { size: 4, life: .16, color: PALE });
          break;
      }
    },
    /** One quick thrust of the spear: a white-gold streak straight ahead from his chest, sparks at its point. */
    stab(e, run, turn, size) {
      let st = stabs[0];
      for (const o of stabs) if (o.t > st.t) st = o;
      st.t = 0;
      const yaw = Math.atan2(e.fx, e.fz) + turn, wx = Math.sin(yaw), wz = Math.cos(yaw), length = (e.length ?? 3.2) * 1.05 * size;
      const sy = run.hero.y + (1.05 + (turn ? rand(-.14, .14) : 0)) * tall;
      st.mesh.position.set(e.x + wx * .35, sy, e.z + wz * .35);
      st.mesh.rotation.set(0, yaw, 0);
      st.mesh.scale.set(.62, .46, length);
      st.uniforms.uHead.value = 0; st.uniforms.uAge.value = 0;
      st.mesh.visible = true;
      sparks(e.x + wx * (length + .35), sy, e.z + wz * (length + .35), 4, SPEAR, 4, wx, wz);
    },
    /** The spear leaves his hand: a white flash there, sparks along its way, dust from under his feet. */
    thrown(e, run) {
      blowHits = 0;
      const many = e.count > 1;
      bits.add('star', e.x, e.y, e.z, { size: many ? 2.8 : 2, life: .12, color: PALE, turn: rand(1.5) });
      sparks(e.x, e.y, e.z, many ? 14 : 9, SPEAR, 5, e.fx, e.fz);
      dust(run.hero.x, ground(run.hero.x, run.hero.z) ?? run.hero.y, run.hero.z, 4, 1.4, .4, SLATE);
    },
    /** The spear in flight nearest a point: its way, height and look are the view's own, from the frames before. */
    nearestSpear(x, z) {
      let best = null, gap = Infinity;
      for (const sp of flying.values()) { const d = Math.hypot(sp.x - x, sp.z - z); if (d < gap) { gap = d; best = sp; } }
      return best;
    },
    /** A spear stays where it struck a big foe or a wall, moving with the foe, then goes to embers. */
    stick(sp, e, run, foeId, life) {
      const way = spearWay.set(sp.fx, sp.slope, sp.fz).normalize();
      const foe = foeId == null ? null : run.enemies.find(f => f.id === foeId);
      const at = { x: e.x + way.x * .45, y: e.y + way.y * .45, z: e.z + way.z * .45 };
      if (stuck.length >= SPEARS - 3) stuck.shift();
      stuck.push({ foe, dx: at.x - (foe?.x ?? 0), dz: at.z - (foe?.z ?? 0), dy: at.y - (typeof foe?.y === 'number' ? foe.y : 0), x: at.x, y: at.y, z: at.z,
        fx: sp.fx, fz: sp.fz, slope: sp.slope, light: sp.light, age: 0, life });
    },
    spearBurst(e, run) {
      const sp = this.nearestSpear(e.x, e.z), light = e.move === 'volley', floor = ground(e.x, e.z) ?? run.hero.y;
      // A gold ring on the stone under it (or at its height, high on a big foe), a white flash, sparks and embers.
      ring(burstRing, 0, e.x, e.y - floor > 2.5 ? e.y - .4 : floor, e.z, run.tuning.keeper.throw.burstReach * (light ? .85 : 1.1));
      burstRing.life = .42;
      bits.add('star', e.x, e.y, e.z, { size: light ? 2.6 : 3.4, life: .14, color: PALE, turn: rand(1.5) });
      sparks(e.x, e.y, e.z, light ? 10 : 16, SPEAR, 7);
      embers(e.x, e.y - .4, e.z, light ? 4 : 8, 3);
      if (sp && pendingStuck && Math.hypot(pendingStuck.x - e.x, pendingStuck.z - e.z) < 6) this.stick(sp, e, run, pendingStuck.id, light ? .3 : .85);
      pendingStuck = null;
    },
    spearEnd(e, run) {
      const sp = this.nearestSpear(e.x, e.z), floor = ground(e.x, e.z) ?? run.hero.y;
      if (!e.wall) { embers(e.x, e.y - .3, e.z, 6, 1.4); return; }
      // Against a wall: a knock, chips of stone, sparks back the way it came; it stands in the stone a moment.
      bits.add('star', e.x, e.y, e.z, { size: 2.2, life: .1, color: PALE, turn: rand(1.5) });
      if (sp) sparks(e.x, e.y, e.z, 10, SPEAR, 5.5, -sp.fx, -sp.fz);
      burst(9, a => { const v = rand(1.2, 3.4); bits.add('crumb', e.x, e.y, e.z, {
        vx: Math.cos(a) * v - (sp?.fx ?? 0) * 2, vy: rand(1, 3.5), vz: Math.sin(a) * v - (sp?.fz ?? 0) * 2, size: rand(.07, .16), life: rand(.8, 1.3),
        color: CHIP[Math.floor(rand(CHIP.length))], fall: 16, drag: .4, spin: rand(-12, 12), floor: floor + .04, bounce: .38 }); });
      dust(e.x, e.y - .2, e.z, 4, 1.2, .4, SLATE);
      if (sp) this.stick(sp, e, run, null, sp.light ? .25 : .7);
    },
    /** Every spear the rules fly, drawn between its last two ticks, and the stuck ones; their trails of fire. */
    flyingSpears(run, mix, dt) {
      const spec = run.tuning.keeper.throw, step = spec.speed / 60;
      frames++;
      for (const p of run.projectiles) {
        if (p.kind !== 'spear' || p.left <= 1e-8) continue;
        let sp = flying.get(p.id);
        if (!sp) {
          const flown = spec.range - p.left, back = Math.min(step, flown);
          sp = { ox: p.x - p.fx * flown, oz: p.z - p.fz * flown, px: p.x - p.fx * back, py: p.y - p.slope * back, pz: p.z - p.fz * back, x: p.x, y: p.y, z: p.z, tick: run.tick, embers: 0 };
          flying.set(p.id, sp);
        } else if (sp.tick !== run.tick) {
          sp.px = sp.x; sp.py = sp.y; sp.pz = sp.z; sp.x = p.x; sp.y = p.y; sp.z = p.z; sp.tick = run.tick;
        }
        sp.fx = p.fx; sp.fz = p.fz; sp.slope = p.slope; sp.light = p.move === 'volley'; sp.seen = frames;
      }
      for (const [id, sp] of flying) if (sp.seen !== frames) flying.delete(id);
      let n = 0;
      const put = (x, y, z, fx, slope, fz, light, left, tail, heat) => {
        spearWay.set(fx, slope, fz).normalize();
        spearTurn.setFromUnitVectors(FORWARD, spearWay);
        spearMatrix.compose(spearAt.set(x, y, z), spearTurn, spearScale);
        spears.mesh.setMatrixAt(n, spearMatrix);
        spears.look.setXYZW(n++, light ? 1 : 0, left, tail, heat);
      };
      for (const sp of flying.values()) {
        if (n >= SPEARS) break;
        // The point leads the rules' point a little: what it pierces it is seen to go into.
        const x = sp.px + (sp.x - sp.px) * mix, y = sp.py + (sp.y - sp.py) * mix, z = sp.pz + (sp.z - sp.pz) * mix;
        const way = spearWay.set(sp.fx, sp.slope, sp.fz).normalize(), tx = x + way.x * .5, ty = y + way.y * .5, tz = z + way.z * .5;
        const flown = Math.hypot(tx - sp.ox, tz - sp.oz);
        if (dt > 0) {
          sp.embers += dt * (sp.light ? 40 : 55);
          for (; sp.embers >= 1; sp.embers--) {
            const k = rand(.4, 1.6);
            bits.add('spark', tx - way.x * k, ty - way.y * k + rand(-.05, .05), tz - way.z * k, { vx: rand(-.6, .6), vy: rand(.2, 1.3), vz: rand(-.6, .6), size: rand(.06, .14), life: rand(.16, .32), color: sp.light ? SPEAR : GOLD, drag: 2.5, fall: 2 });
          }
        }
        put(tx, ty, tz, sp.fx, sp.slope, sp.fz, sp.light, 1, Math.max(0, Math.min(sp.light ? 3.6 : 2.8, flown - .6)), 1);
      }
      for (let i = stuck.length - 1; i >= 0; i--) {
        const k = stuck[i];
        k.age += dt;
        if (k.age >= k.life) {
          embers(k.x, k.y, k.z, k.light ? 3 : 7, 1.6);
          stuck.splice(i, 1);
          continue;
        }
        const alive = k.foe && run.enemies.includes(k.foe) && k.foe.state !== 'dead';
        if (alive) {
          k.x = k.foe.px + (k.foe.x - k.foe.px) * mix + k.dx; k.z = k.foe.pz + (k.foe.z - k.foe.pz) * mix + k.dz;
          k.y = k.dy + (typeof k.foe.y === 'number' ? k.foe.y : 0);
        }
        const u = k.age / k.life;
        if (n < SPEARS) put(k.x, k.y, k.z, k.fx, k.slope, k.fz, k.light, u > .75 ? (1 - u) / .25 : 1, 0, Math.max(0, 1 - u * 1.4));
        if (dt > 0 && Math.random() < .3) bits.add('spark', k.x, k.y, k.z, { vy: rand(.6, 1.4), size: rand(.05, .1), life: .3, color: GOLD, drag: 1.5 });
      }
      spears.mesh.count = n;
      spears.mesh.visible = n > 0;
      if (n) { spears.mesh.instanceMatrix.needsUpdate = true; spears.look.needsUpdate = true; }
    },
    /** The trails of the Keeper's blow, from the hero's own state: they sweep with the blow and stand still in its hit-stop. */
    keeperTrails(run, hero, dt, calm, mix) {
      const h = run.hero, move = h.state === 'strike' ? h.move : null;
      if (move && move !== trail.move) {
        trail.move = move;
        if (trail.arc) trail.arc.mesh.visible = false;
        trail.arc = null;
        trail.fx = h.fx; trail.fz = h.fz;
        const mark = markOf(run, move, h, h.from ?? h);
        const big = ['whirl', 'smash', 'crack', 'wheel', 'heave', 'upswing'].includes(move.name), u = (big ? heavy : arc).uniforms, a = big ? heavy : arc;
        trail.dy = 0; trail.spin = 0; trail.roll = 0; trail.hold = false; trail.carried = false;
        u.uCentre.value = 0; u.uLift.value = 1.4; u.uRise.value = 0; u.uUpright.value = 0; u.uTilt.value = 0; u.uFlame.value = 0;
        u.uColor.value.setRGB(1.35, .82, .28); u.uRim.value.setRGB(2.5, 1.9, 1.0);
        a.mesh.scale.set(1, tall, 1);
        trail.arc = a; trail.lead = 1.5; trail.fade = 9;
        trail.back = false; trail.head = 0; trail.lit = false; u.uHeadMax.value = 1;
        // Each blow its own silhouette: flat cuts round him, rising cuts in front of him, the hammer over his head.
        const upright = (half, centre, reach, lift, width) => {
          u.uUpright.value = 1; u.uHalf.value = half; u.uCentre.value = centre; u.uReach.value = reach * tall; u.uLift.value = lift * tall; u.uWidth.value = width;
          a.mesh.scale.set(1, 1, 1);
        };
        switch (move.name) {
          case 'rise':
            // From low in front up over the shoulder: the half runs backwards, so the cut climbs.
            upright(-1.25, .95, 1.55, .9, 1.0);
            trail.roll = .32;
            break;
          case 'launch':
            upright(-1.35, .9, 1.95, .95, 1.3);
            u.uColor.value.setRGB(1.5, .95, .34); u.uRim.value.setRGB(2.8, 2.2, 1.2);
            trail.lead = 2; trail.fade = 12;
            break;
          case 'sweep':
            // Low and flat all round him, at the shins.
            u.uHalf.value = Math.PI * .98; u.uReach.value = mark.r * .98; u.uWidth.value = .45;
            trail.dy = -.62 * tall; trail.fade = 10;
            break;
          case 'air1': case 'air2':
            u.uHalf.value = mark.half * 1.1; u.uReach.value = mark.r * .95; u.uTilt.value = move.name === 'air1' ? .35 : -.3; u.uWidth.value = .62;
            a.mesh.scale.set(move.name === 'air2' ? -1 : 1, tall, 1);
            trail.dy = .2 * tall;
            break;
          case 'air3':
            upright(1.25, .72, 1.5, .8, 1.15);
            trail.fade = 10;
            break;
          case 'whirl':
            // The fire runs out to what the rule hits, past the spear's head.
            u.uHalf.value = Math.PI * 1.04; u.uReach.value = mark.r * 1.03; u.uRise.value = .8; u.uWidth.value = .84;
            u.uColor.value.setRGB(1.3, .68, .2); u.uRim.value.setRGB(2.3, 1.55, .6);
            trail.lead = 2; trail.fade = 12;
            break;
          case 'smash': case 'crack': {
            // keeper-weapons: the trail follows the clip: the third smash comes down across from the left shoulder
            // (mirrored, tilted), the Earth Breaker from high over the head (taller, wider, hotter).
            const breaker = move.name === 'smash' && move.heavy, left = move.name === 'smash' && !move.heavy && move.at === 2 && !move.opens;
            upright(1.3, .72, .8 * 1.65 * (move.name === 'crack' ? 1.15 : breaker ? 1.25 : 1), .7 * 1.65 * (breaker ? 1.3 : 1), move.name === 'crack' ? 1.5 : breaker ? 1.7 : 1.3);
            if (left) { u.uTilt.value = .45; a.mesh.scale.set(-1, 1, 1); }
            if (move.name === 'crack' || breaker) { u.uColor.value.setRGB(1.6, .58, .12); u.uRim.value.setRGB(2.7, 1.45, .45); }
            else { u.uColor.value.setRGB(1.5, .78, .2); u.uRim.value.setRGB(2.6, 1.7, .7); }
            trail.lead = 5; trail.fade = 14;
            break;
          }
          case 'heave':
            // keeper-weapons: the hammer's flat swing round at the waist, wide and heavy, ember-coloured.
            u.uHalf.value = mark.half * 1.05; u.uReach.value = mark.r * .98; u.uWidth.value = 1.1; u.uTilt.value = .08;
            u.uColor.value.setRGB(1.5, .7, .18); u.uRim.value.setRGB(2.6, 1.5, .55);
            trail.dy = -.25 * tall; trail.lead = 4; trail.fade = 12;
            break;
          case 'upswing':
            // From under up in front of him: a tall rising arc, as the launch's but broader.
            upright(-1.3, .85, 1.7, .55, 1.6);
            u.uColor.value.setRGB(1.55, .72, .18); u.uRim.value.setRGB(2.7, 1.55, .55);
            trail.lead = 3; trail.fade = 12;
            break;
          case 'wheel':
            // A wheel of the sword's fire round him for the whole of its contact: it turns as the rule's turns do.
            u.uFlame.value = 1; u.uHalf.value = Math.PI * .92; u.uReach.value = mark.r * .96; u.uWidth.value = .62;
            trail.dy = -.3 * tall; trail.hold = true; trail.lead = move.times[0]; trail.fade = 12; trail.spin = move.spec.turn;
            break;
          default:
            if (move.weapon === 'sword') {
              // A sword blow with a round mark (Tavi's downcut, his finish) has no half of its own: it draws a broad arc.
              u.uHalf.value = (mark.half ?? 1.2) * 1.12; u.uReach.value = mark.r * .96; u.uTilt.value = move.name === 'slash' ? .5 : -.18; u.uWidth.value = .8;
              // The second cut swings back the other way: the Keeper's backslash, Tavi's second cut.
              trail.back = move.name === 'backslash' || move.name === 'cut' && move.spec.cut === 1;
              a.mesh.scale.set(trail.back ? -1 : 1, tall, 1);
            } else trail.arc = null;
        }
        // The broken blade (after the flame's film): at each strike its ember flares into a thin, short-lived edge of pale
        // gold in the shape of the lost blade, then falls back to the ember. No flame, clearly weaker than the burning
        // sword: "The blade is broken. The fire in it is not."
        if (trail.arc && run.story.sword === 'broken' && move.weapon === 'sword') {
          u.uColor.value.setRGB(.9, .78, .5); u.uRim.value.setRGB(1.5, 1.35, .95); u.uFlame.value = 0;
          u.uWidth.value *= .45; trail.fade = 16; trail.lead = 1.2;
        }
        if (move.motion === 'lunge') {
          lungeStreak.mesh.position.set(h.from.x, h.y + .95 * tall, h.from.z);
          lungeStreak.mesh.rotation.set(0, Math.atan2(h.fx, h.fz), 0);
          lungeStreak.mesh.scale.set(move.spec.width * .9, move.spec.width * .7, move.spec.length);
          lungeStreak.age = 0; lungeStreak.mesh.visible = true;
        }
      }
      if (!move && trail.move) trail.f += dt * 60;               // the blow ended: what is left of its trail fades out
      else if (move) trail.f = h.stateTick - 1 + mix;
      if (trail.arc && trail.move) {
        const [windup, active] = trail.move.times, start = windup - trail.lead, span = trail.lead + active;
        const f = trail.f - start;
        // A held trail (the wheel) comes round once in the wind-up and stays whole while the blow lasts.
        const t = trail.hold ? (f < trail.lead ? .476 * Math.max(0, f) / trail.lead : f < span ? .476 : .476 + .524 * (f - span) / trail.fade)
          : f < span ? .476 * Math.max(0, f) / span : .476 + .524 * (f - span) / trail.fade;
        const a = trail.arc;
        // Tavi's blade of light: the arc's leading edge is where the light's tip is, so blade and arc are one thing.
        const lit = trail.move.weapon === 'sword' && f < span ? lightTips.get(h) : null;
        if (lit && 'on' in lit) {
          trail.lit = true;
          // It begins where the light's tip is, and only once the light is out; it never runs ahead of the blade.
          if (lit.on) {
            const dx = lit.x - hero.x, dz = lit.z - hero.z, side = trail.back ? -1 : 1;
            const ang = Math.atan2(dx * trail.fz - dz * trail.fx, dx * trail.fx + dz * trail.fz) * side;
            // A tip behind him (the clip's wind-up and follow-through swing the hand round the back) is no place on the
            // arc: only angles within 30 degrees of its span move its leading edge.
            if (Math.abs(ang) <= a.uniforms.uHalf.value + .52) {
              trail.head = Math.max(trail.head ?? 0, Math.min(1, Math.max(0, ang / (2 * a.uniforms.uHalf.value) + .5)));
            }
          }
          a.uniforms.uT.value = trail.head / 2.1;
          a.uniforms.uHeadMax.value = 1;
          a.mesh.visible = trail.head > 0 && f > 0;
        } else {
          a.uniforms.uT.value = t;
          // After a blade of light it fades from where its edge got, not from a full arc.
          a.uniforms.uHeadMax.value = trail.head !== undefined && trail.head > 0 && trail.lit ? trail.head : 1;
          a.mesh.visible = f > 0 && t < 1 && a.uniforms.uHeadMax.value > 0;
        }
        a.mesh.position.copy(hero);
        a.mesh.position.y += trail.dy;
        const turned = trail.spin ? Math.max(0, f - trail.lead) / trail.spin * 6.2832 : 0;
        a.mesh.rotation.set(0, Math.atan2(trail.fx, trail.fz) + turned, trail.roll);
        if (trail.spin && dt > 0 && f > trail.lead && f < span) {
          // Fire thrown off the head of the wheel as it turns.
          const head = Math.atan2(trail.fx, trail.fz) + turned + a.uniforms.uHalf.value, r = a.uniforms.uReach.value;
          for (let i = 0; i < 2; i++) {
            const k = head - rand(.1, .5), ox = Math.sin(k), oz = Math.cos(k);
            bits.add('spark', hero.x + ox * r, hero.y + trail.dy + rand(.75, 1.1) * tall, hero.z + oz * r, { vx: ox * rand(2, 4) + oz * 2, vy: rand(.3, 1.6), vz: oz * rand(2, 4) - ox * 2, size: rand(.07, .15), life: rand(.2, .38), color: i ? EMBER : GOLD, drag: 2.6, fall: 3 });
          }
        }
        if (t >= 1) trail.arc = null;
      }
      // The storm's last thrust carries him: the lunge's streak along the way he goes.
      const carrying = move?.name === 'storm' && h.carry;
      if (carrying && !trail.carried) {
        trail.carried = true;
        lungeStreak.mesh.position.set(h.from.x, h.y + .95 * tall, h.from.z);
        lungeStreak.mesh.rotation.set(0, Math.atan2(h.fx, h.fz), 0);
        lungeStreak.mesh.scale.set(move.spec.width * .9, move.spec.width * .7, move.spec.carry + move.spec.tip);
        lungeStreak.age = 0; lungeStreak.mesh.visible = true;
      }
      if (lungeStreak.mesh.visible) {
        if (carrying || move?.motion === 'lunge' && h.strikePhase !== 'recovery') {
          const drawn = markOf(run, move, h, h.from);
          lungeStreak.uniforms.uHead.value = carrying ? Math.min(1, drawn.length / (move.spec.carry + move.spec.tip)) : h.strikePhase === 'windup' ? 0 : drawn.length / move.spec.length;
          // Embers torn off the spear's flame along the way.
          if (h.strikePhase === 'active' && dt > 0) for (let i = 0; i < 3; i++) bits.add('spark', hero.x + rand(-.3, .3), hero.y + rand(.7, 1.3) * tall, hero.z + rand(-.3, .3), { vx: -h.fx * rand(2, 5) + rand(-1, 1), vy: rand(0, 1.5), vz: -h.fz * rand(2, 5) + rand(-1, 1), size: rand(.07, .15), life: rand(.2, .4), color: GOLD, drag: 2.5, fall: 3 });
        } else lungeStreak.age += dt / .3;
        lungeStreak.uniforms.uAge.value = Math.min(1, lungeStreak.age);
        lungeStreak.mesh.visible = lungeStreak.age < 1;
      }
      // The fall from the sky: a streak above him while the hammer drops.
      const falling = move?.name === 'plunge' && h.strikePhase === 'windup' && h.vy < 0;
      // Tavi's downcut: a short trail of sparks off the blade, no column from the sky (that is the hammer's).
      if (move?.name === 'downcut' && h.strikePhase === 'windup' && h.vy < 0 && dt > 0) {
        for (let i = 0; i < 2; i++) bits.add('spark', hero.x + rand(-.2, .2), hero.y + rand(.4, 1.4) * tall, hero.z + rand(-.2, .2), { vy: rand(2, 4), size: rand(.06, .12), life: rand(.15, .3), color: GOLD, drag: 3 });
      }
      if (falling) {
        fallStreak.age = 0;
        fallStreak.mesh.visible = true;
        fallStreak.mesh.position.set(hero.x, hero.y + 1.1 * tall, hero.z);
        fallStreak.mesh.rotation.set(-Math.PI / 2, 0, 0);
        fallStreak.mesh.scale.set(.7, .7, 7);
        fallStreak.uniforms.uHead.value = 1;
      } else if (fallStreak.mesh.visible) {
        fallStreak.age += dt / .18;
        fallStreak.mesh.visible = fallStreak.age < 1;
      }
      fallStreak.uniforms.uAge.value = Math.min(1, fallStreak.age);
      // The spear's quick thrusts and the launch's rising streak: each runs out in a few frames, then fades.
      for (const st of stabs) if (st.mesh.visible) {
        st.t += dt;
        st.uniforms.uHead.value = Math.min(1, st.t / .05);
        st.uniforms.uAge.value = Math.min(1, Math.max(0, (st.t - .04) / .2));
        st.mesh.visible = st.t < .24;
      }
      if (upStreak.mesh.visible) {
        upStreak.t += dt;
        upStreak.uniforms.uHead.value = Math.min(1, upStreak.t / .12);
        upStreak.uniforms.uAge.value = Math.min(1, Math.max(0, (upStreak.t - .08) / .2));
        upStreak.mesh.visible = upStreak.t < .28;
        if (dt > 0 && upStreak.t < .25) bits.add('spark', upStreak.mesh.position.x + rand(-.3, .3), upStreak.mesh.position.y + rand(0, 3.5) * upStreak.uniforms.uHead.value, upStreak.mesh.position.z + rand(-.3, .3), { vy: rand(2, 5), size: rand(.07, .14), life: rand(.2, .4), color: GOLD, drag: 2, fall: 2 });
      }
      this.flyingSpears(run, mix, dt);
      for (const r of rings) if (r.mesh.visible) {
        const age = r.uniforms.uAge.value += dt / r.life;
        r.mesh.visible = age < 1;
      }
      for (const c of cracks) if (c.mesh.visible) {
        c.age += dt / 2.4;
        c.uniforms.uAge.value = c.age;
        c.mesh.visible = c.age < 1;
      }
      if (warm.mesh.visible) {
        warm.age += dt / .9;
        // Reduced motion keeps the light and drops the flash.
        warm.uniforms.uPower.value = (calm ? .35 : 1) * Math.sin(Math.min(1, warm.age) * Math.PI) ** .7;
        warm.mesh.visible = warm.age < 1;
        // The sun's light lies on everything near for a moment.
        const fire = shared.uFire.value;
        fire.set(sun.mesh.position.x, sun.mesh.position.y + 2.5 * tall, sun.mesh.position.z, Math.max(fire.w, 3.2 * (1 - warm.age)));
      }
      for (const t of thorns) if (t.mesh.visible) {
        t.age += dt / .32;
        t.uniforms.uAge.value = t.age;
        t.mesh.visible = t.age < 1;
      }
    },
    /** A blow of the Shadow, where it lands. */
    blow(e, y) {
      if (e.move === 'crush' || e.move === 'leap' || e.move === 'last') {
        const big = e.move !== 'crush';
        dust(e.x, y, e.z, big ? 26 : 14, big ? 9 : 5.5, big ? 1.2 : .8, SLATE);
        this.stones(e.x, y, e.z, big ? 22 : 12);
        embers(e.x, y + .3, e.z, big ? 34 : 18, big ? 8 : 5.5);
      } else if (e.move === 'pillars') {
        this.stones(e.x, y, e.z, 7);
        embers(e.x, y + .4, e.z, 14, 6);
      } else if (e.move === 'rush') { dust(e.x, y + .6, e.z, 14, 3, 1.1, SMOKE); }
    },
    stones(x, y, z, n) {
      burst(n, a => { const s = rand(1.4, 4.6); bits.add('leaf', x + Math.cos(a) * .6, y + .1, z + Math.sin(a) * .6, { vx: Math.cos(a) * s, vy: rand(2.4, 6.4), vz: Math.sin(a) * s, size: rand(.12, .32), long: .85, life: rand(.7, 1.2), color: [.50, .42, .36], fall: 15, drag: .6, spin: rand(-9, 9), floor: y + .05 }); });
    },
    update(run, { mix, hero, dt, tall: height, calm }) {
      if (clearLease > 0 && --clearLease === 0) bits.clear.w = 0;
      if (way.age < 1.2 && dt > 0) {
        way.age += dt;
        while (way.beat <= Math.min(way.age, 1.2)) {
          const t = way.beat / 1.2, d = way.reach * t;
          sparks(way.x + way.fx * d, way.y + .55 * Math.sin(t * Math.PI), way.z + way.fz * d,
            2, wayGold, 1.25, way.fx, way.fz);
          way.beat += .085;
        }
      }
      this.keeperTrails(run, hero, dt, calm, mix);
      // A place whose blows are read from the foes' bodies (`rules.tells: 'body'`) draws no warning on the ground.
      const onGround = levelOf(run)?.rules.tells !== 'body';
      if (onGround) { landing.visible = false; landingId = null; }
      else bodyTells(run, mix, dt);
      for (let i = 0; i < marks.length; i++) {
        const m = marks[i], mark = onGround ? run.marks[i] : null;
        m.mesh.visible = !!mark;
        if (!mark) { m.id = null; continue; }
        const u = m.uniforms, t = (mark.t + mix) / mark.total;
        u.uKind.value = mark.low === true || mark.jump ? 3 : mark.forced ? 4 : mark.kind === 'circle' ? 0 : mark.kind === 'sector' ? 1 : 2;
        u.uSize.value.set(mark.kind === 'line' ? mark.length : mark.r, mark.width ?? 0);
        u.uHalf.value = mark.half ?? 0;
        // The low wave leaves the body after the whirl and meets the hero 8 ticks before it lands: a jump started then
        // is above its reach (.35 m) in time.
        u.uFill.value = Math.max(0, Math.min(1, mark.low === true || mark.jump ? (t - WHIRL) / (1 - WHIRL - 8 / mark.total) : t));
        u.uAlpha.value = Math.min(1, mark.t / 6) * (t > 1 ? .55 : 1);
        const x = mark.forced ? hero.x : mark.x, z = mark.forced ? hero.z : mark.z;
        // The crest is where the hero's body is now, so where it stands says the time left: it reaches him as he must jump.
        u.uMeet.value = mark.low === true || mark.jump ? Math.min(1, Math.max(.02, (Math.hypot(hero.x - x, hero.z - z) - .35) / mark.r)) : 1;
        const yaw = Math.atan2(mark.fx ?? 0, mark.fz ?? 1);
        if (m.id !== mark.id || m.mesh.position.x !== x || m.mesh.position.z !== z || m.mesh.rotation.y !== yaw) {
          m.id = mark.id;
          m.mesh.position.set(x, 0, z);
          m.mesh.rotation.y = yaw;
          placeMark(m, stage, mark, x, z);
        }
      }
      // The wind card's crescents: the projectiles of that kind only (a spear or a thrown block has its own picture).
      let wind = 0;
      for (let i = 0; i < winds.length; i++) {
        while (wind < run.projectiles.length && run.projectiles[wind].kind !== 'wind') wind++;
        const w = winds[i], p = run.projectiles[wind++];
        w.visible = !!p;
        if (!p) continue;
        w.position.set(p.x, (ground(p.x, p.z) ?? hero.y) + .85, p.z);
        w.rotation.y = Math.atan2(p.fx, p.fz);
        if (dt > 0 && Math.random() < .5) {
          windBit.vx = p.fx * 3; windBit.vz = p.fz * 3;
          bits.add('spark', p.x + rand(-.7, .7), w.position.y, p.z + rand(-.7, .7), windBit);
        }
      }
      if (arc.mesh.visible && trail.arc !== arc) {
        arc.mesh.position.copy(hero);
        arc.uniforms.uT.value += dt / arc.long;
        arc.mesh.visible = arc.uniforms.uT.value < 1;
      }
      if (ward.visible) {
        wardAge += dt;
        ward.visible = wardAge < .30;
        ward.position.set(hero.x, hero.y + .95, hero.z);
        ward.scale.set(.83 + wardAge, 1.06 + wardAge, .83 + wardAge);
        ward.material.uniforms.uPower.value = Math.max(0, 1 - wardAge / .30);
      }
      motes.material.uniforms.uScale.value = height;
      if (blade.visible) {
        bladeAge += dt;
        blade.position.addScaledVector(bladeVelocity, dt);
        bladeVelocity.y -= dt * 12;
        blade.rotateX(dt * 10); blade.rotateZ(dt * 6);
        blade.visible = bladeAge < .65;
      }
      if (sea.group.visible) {
        const t = sea.age.value += dt / 1.4;
        sea.group.visible = t < 1;
        sea.column.uniforms.uPower.value = Math.min(1, t * 18) * Math.max(0, 1 - t * 3.2) * 2.5;
        sea.column.uniforms.uSize.value.y = 1.5 + 3.2 * Math.min(1, t * 6);
      }
      if (shadowGlow.smoky && dt > 0) {
        // As smoke it leaves a trail of itself.
        dust(shadowGlow.x, shadowGlow.y - .6, shadowGlow.z, 3, 1.5, 1.5, [.05, .04, .09]);
        embers(shadowGlow.x, shadowGlow.y, shadowGlow.z, 2, 2);
      }
      const fire = shared.uFire.value, h = run.hero, pose = bladePoses.get(h);
      if (fire.w > 0 && dt > 0 && (h.state === 'strike' || Math.hypot(h.vx, h.vz) > .5)) {
        ember += dt * (h.state === 'strike' ? 39 : 23);
        while (ember >= 1) {
          ember--;
          emberBit.vx = rand(-.8, .8) - h.vx * .28; emberBit.vy = rand(.65, 2.15); emberBit.vz = rand(-.8, .8) - h.vz * .28;
          emberBit.size = rand(.05, .11); emberBit.life = rand(.18, .37);
          if (pose?.lit) {
            // The Keeper's blade burns whole: an ember leaves anywhere along it, a few off the tongues past its tip.
            const k = rand(.1, 1.15);
            bits.add('spark', pose.base.x + (pose.tip.x - pose.base.x) * k, pose.base.y + (pose.tip.y - pose.base.y) * k, pose.base.z + (pose.tip.z - pose.base.z) * k, emberBit);
          } else bits.add('spark', fire.x, fire.y, fire.z, emberBit);
        }
      } else ember = 0;
    },
    finish(dt) {
      slash.update(dt);
      bits.update(dt);
    }
  };
  return effects;
}

// Ground waves: a ring that runs out, and a tooth of stone that breaks through.
function makeSlash() {
  const group = new THREE.Group(), teeth = [];
  const geometry = new THREE.ConeGeometry(.55, 1.9, 5, 1).translate(0, .75, 0);
  const colors = new Float32Array(geometry.attributes.position.count * 4);
  for (let i = 0; i < colors.length; i += 4) colors.set([.9, .4, 0, .9], i);
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 4));
  const material = stone({ moss: 0 });
  for (let i = 0; i < 4; i++) {
    const m = new THREE.Mesh(geometry, material);
    m.visible = false;
    m.castShadow = true;
    group.add(m);
    teeth.push({ m, t: 9 });
  }
  let next = 0;
  return {
    mesh: group, teeth,
    reset() { for (const o of teeth) { o.t = 9; o.m.visible = false; } },
    pillar(x, y, z) { const t = teeth[next++ % teeth.length]; t.t = 0; t.y = y; t.m.position.set(x, y, z); t.m.rotation.y = rand(6); },
    update(dt) {
      for (const o of teeth) {
        o.t += dt;
        const up = o.t < .08 ? o.t / .08 : o.t < .5 ? 1 : Math.max(0, 1 - (o.t - .5) / .3);
        o.m.visible = o.t < .8;
        if (o.m.visible) o.m.position.y = o.y - (1 - up) * 1.9;
      }
    }
  };
}
