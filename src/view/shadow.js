// The Shadow: our hollow king (tools/shadow.py), burning from inside, and what its powers look like.
// The game says what it does and when; the picture plays each motion by the game's own ticks, so a claw lands with its blow.
import { closeCatch } from './stages/vigil/scene.js';
import { SACRIFICE } from '../levels/vigil/pupil.js';
import { kingCrack } from './stages/vigil/sacrifice.js';
import { DAWN, FLAME, HAMMER, SPEAR, TAKINGS } from '../levels/vigil/takings.js';
import * as THREE from 'three';
import { JAW_VERTEX, KING_EYES, KING_FACE_HEAD, makeKingFace } from './king.js';
import { NOISE, shared, toon, viewState } from './light.js';
import { clamp, mix, smoothstep } from '../geometry.js';
import { GLINT } from '../enemies.js';
import { bladePoses, fireCuts, shadowGlow, WHIRL } from './effects.js';

const TALL = 5.7, STRIKE = .6, TAU = Math.PI * 2;
const ease = (value, goal, rate, dt) => value + (goal - value) * (1 - Math.exp(-rate * dt));
const swell = (a, b, c, d, t) => smoothstep(a, b, t) * (1 - smoothstep(c, d, t));
const CLIPS = { rake: 'Rake', back: 'Back', crush: 'Crush', leap: 'Leap', rush: 'Rush', sweep: 'Sweep', breath: 'Breath', pillars: 'Pillars', last: 'Last' };
// A gait's planted foot goes back this many of the figure's heights in a second (tools/shadow.py).
const WALK = .29 * 2 / 1.16 * TALL, RUN = .42 * 2 / .70 * TALL;

const HEAD = /* glsl */`
uniform float uHeat, uGone, uRage, uTall, uLast, uRoseIn; uniform vec3 uFoot, uCore; uniform vec4 uCuts[3];
varying float vLoose;
${KING_FACE_HEAD}`;
// Before the skin moves: x ahead, y up, the figure is 2 tall. The rags flutter, more the looser they hang.
const VERTEX = /* glsl */`
vLoose = aLoose;
vec3 wind = vec3(vnoise(vec2(position.y * 3. - uTime * 2.1, position.z * 4.)), vnoise(vec2(position.z * 4. + uTime * 1.7, position.x * 3.)), vnoise(vec2(position.x * 4. - uTime * 1.9, position.y * 3.))) - .5;
transformed += wind * vec3(.16, .07, .13) * aLoose;
transformed.xyz += uDrag * aLoose;
transformed += normal * uGone * .10 * vnoise(position.xy * 5. + uTime * 2.);`;
const ALBEDO = /* glsl */`
vec3 q = vAt - uFoot, ink = diffuseColor.rgb;
float smoke = vnoise(q.xz * 1.5 + vec2(q.y * 1.7, -uTime * 1.5)) * .62 + vnoise(q.xy * 4.2 + vec2(q.z * 3.1, -uTime * 2.6)) * .38;
float edge = 1. - abs(dot(n, v));
// It comes out of smoke and goes into it: from the feet up, eaten at the edges, the rags always a little.
float eaten = uGone * 1.12 + vLoose * vLoose * .34 + smoothstep(.75, 1., edge) * uGone * .3;
if (smoke < eaten - .04) discard;
// The pale mask holds all three colours high; ember has no blue in it.
float bone = smoothstep(.20, .34, ink.b) * smoothstep(.30, .45, ink.g), hot = smoothstep(.30, .62, ink.r - ink.b) * (1. - bone);
diffuseColor.rgb = mix(ink * vec3(.22, .22, .38), ink * vec3(1.15, 1.2, 1.4) + vec3(.03, .04, .07), bone);
float beat = .82 + .18 * sin(uTime * 3.1 + q.y * 1.3) * vnoise(q.xy * 2. - uTime);
// The painted embers in the mask (under the eyes, in the mouth) die with his fires (the face's want.burn).
// On his body (the ribs) they sink to a last glow; on his head they go out.
float hotHead = 1.;
#ifdef KING_JAW
hotHead = mix(mix(.12, 1., clamp(uKBurn, 0., 1.)), clamp(uKBurn, 0., 1.), smoothstep(.3, .6, vHeadW));
#endif
vec3 ember = mix(vec3(1.5, .20, .02), vec3(2.6, 1.05, .22), smoothstep(.35, 1.2, uHeat * beat));
// The Dawn pouring into him (taking 3): his ribs burn rose, the pit the sun sinks into.
ember = mix(ember, vec3(2.4, .95, 1.5), uRoseIn);
glow += ember * hot * uHeat * beat * hotHead;
// In its rage the skin splits: ember seams that crawl over the body.
float seam = abs(vnoise(q.xy * 1.9 + vec2(q.z * 1.6, uTime * .10)) - .5) + abs(vnoise(q.zy * 2.7 - uTime * .07) - .5) * .5;
glow += vec3(2.1, .42, .05) * smoothstep(.10, .015, seam) * uRage * (1. - bone) * (.55 + .45 * beat);
// The last blow: thin seams only; the claws and the ribs carry its fire, the body stays dark.
glow += vec3(2.8, .63, .055) * uLast * (1. - smoothstep(.015, .08, seam)) * .6 * (1. - bone);
glow += vec3(2.4, .66, .10) * smoothstep(.10, .0, smoke - eaten + .04) * step(.02, uGone) * min(1., uGone * 3.);
for (int i = 0; i < 3; ++i) {
  vec4 cut = uCuts[i];
  float across = dot(q.xz, cut.yz), line = abs(q.y - cut.x - across * .55 + (smoke - .5) * .12);
  glow += vec3(2.8, .95, .16) * (1. - smoothstep(.01, .075, line)) * smoothstep(1.1, .5, abs(across)) * cut.w;
}`;
const AFTER = /* glsl */`
outgoingLight = (outgoingLight - glow) * .62 + glow;
// A cold edge from the storm keeps the black shape apart from the night; the fire in its chest lights it from below.
outgoingLight += vec3(.10, .13, .27) * pow(edge, 2.6) * (1. - uGone);
vec3 toCore = uCore - vAt;
float near = max(0., 1. - length(toCore) / 2.6);
outgoingLight += bone * diffuseColor.rgb * vec3(.20, .23, .32) * (1. - uGone);   // the mask is what the eye finds first
// When his fires die (the face's want.burn), his head loses their light: the mask is moonlit stone.
float headLit = 1.;
#ifdef KING_JAW
headLit = mix(1., clamp(uKBurn, 0., 1.), smoothstep(.3, .6, vHeadW));
#endif
outgoingLight += (diffuseColor.rgb + .012) * vec3(3.4, 1.0, .20) * uHeat * near * near * clamp(dot(n, normalize(toCore)) + .25, 0., 1.) * headLit;`;

// ---------------------------------------------------------------- flames on the body, all in one draw
const BURNING = /* glsl */`
float tongue(vec2 uv, float seed, float t) {
  float y = uv.y, sway = (vnoise(vec2(seed * 31., y * 1.6 - t * .6)) - .5) * .34 * y;
  float tear = fbm(vec2(uv.x * 3.2 + seed * 13., y * 2.4 - t * 1.4)) + (vnoise(vec2(uv.x * 9. - seed * 5., y * 6. - t * 2.6)) - .5) * .5;
  return 1. - abs(uv.x - .5 - sway) / mix(.42, .10, pow(y, .7)) + (tear - .5) * (1.1 + y * 2.6) - smoothstep(.3, 1., y) * .8 - smoothstep(.16, 0., y) * 1.4;
}
vec4 fire(float shape, float y, float power) {
  vec3 c = mix(vec3(.95, .12, .02), vec3(1.9, .66, .10), smoothstep(.05, .45, shape));
  c = mix(c, vec3(2.6, 1.9, .85), smoothstep(.45, .85, shape) * (1. - y * .6));
  float a = smoothstep(.02, .2, shape) * min(power * 1.5, 1.);
  return vec4(c * a, a * .9);
}`;
const blend = { transparent: true, depthWrite: false, premultipliedAlpha: true, side: THREE.DoubleSide, blending: THREE.CustomBlending,
  blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor };
const effect = (geometry, uniforms, vertexShader, fragmentShader, order = 6) => {
  const mesh = new THREE.Mesh(geometry, new THREE.ShaderMaterial({ ...blend, uniforms: { uTime: shared.uTime, ...uniforms }, vertexShader,
    fragmentShader: `uniform float uTime;\n${NOISE}${BURNING}${fragmentShader}` }));
  mesh.frustumCulled = mesh.visible = false;
  mesh.renderOrder = order;
  return mesh;
};

// [bone, ahead, left, up in the figure's heights, size in metres, what lights it]
const FLAMES = [
  ['Spine2', .105, .050, .030, .52, 'heart'], ['Spine2', .105, -.050, .030, .52, 'heart'], ['Spine2', .100, .040, -.050, .46, 'heart'], ['Spine2', .100, -.040, -.050, .46, 'heart'],
  ['HeadTop_End', -.07, 0, .07, 1.2, 'rage'], ['Head', -.08, .045, .12, .8, 'rage'], ['Head', -.08, -.045, .12, .8, 'rage'],
  ['LeftArm', -.05, .03, .02, 1.35, 'rage'], ['RightArm', -.05, -.03, .02, 1.35, 'rage'], ['Spine2', -.14, .06, .05, 1.6, 'rage'], ['Spine2', -.14, -.06, .03, 1.6, 'rage'],
  ['LeftHandMiddle1', 0, 0, 0, 1.0, 'left'], ['LeftHandMiddle3', 0, 0, 0, .6, 'left'], ['RightHandMiddle1', 0, 0, 0, 1.0, 'right'], ['RightHandMiddle3', 0, 0, 0, .6, 'right'],
  ['Head', .085, 0, -.05, .9, 'mouth']
];
function makeFlames() {
  const geometry = new THREE.InstancedBufferGeometry(), card = new THREE.PlaneGeometry(1, 1).translate(.5, .5, 0);
  geometry.index = card.index;
  geometry.setAttribute('uv', card.attributes.uv);
  geometry.setAttribute('position', card.attributes.position);
  const at = new THREE.InstancedBufferAttribute(new Float32Array(FLAMES.length * 4), 4).setUsage(THREE.DynamicDrawUsage);
  const seed = new THREE.InstancedBufferAttribute(new Float32Array(FLAMES.map((_, i) => (i * .37 + .1) % 1)), 1);
  geometry.setAttribute('aAt', at);
  geometry.setAttribute('aSeed', seed);
  geometry.instanceCount = FLAMES.length;
  const lean = { value: new THREE.Vector3() };
  const mesh = effect(geometry, { uLean: lean }, /* glsl */`
attribute vec4 aAt; attribute float aSeed; uniform vec3 uLean; varying vec2 vUv; varying float vSeed, vNear;
void main() {
  vUv = uv; vSeed = aSeed;
  vec3 e = cameraPosition - aAt.xyz, side = normalize(vec3(e.z, 0., -e.x));
  // A flame close to the eye would fill the picture: it fades out under 2.5 m, full again from 5 m.
  vNear = smoothstep(2.5, 5., length(e));
  vec3 p = aAt.xyz + side * (uv.x - .5) * aAt.w + vec3(0., (uv.y * 1.9 - .22) * aAt.w, 0.) + uLean * uv.y * uv.y * aAt.w + normalize(e) * .16;
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.);
}`, /* glsl */`
varying vec2 vUv; varying float vSeed, vNear;
void main() {
  float shape = tongue(vUv, vSeed, uTime * (2.2 + vSeed));
  if (shape < .02 || vNear < .01) discard;
  gl_FragColor = fire(shape, vUv.y, 1.) * vNear;
}`, 5);
  return { mesh, at, lean: lean.value };
}

// ---------------------------------------------------------------- three burning lines behind each hand
/** Which hand strikes: L, R or both. */
const HANDS = { rake: 'R', back: 'L', crush: 'LR', leap: 'LR', rush: 'R', sweep: 'LR', breath: '', pillars: '', last: 'LR' };
const TIPS = ['LeftHandIndex3', 'LeftHandMiddle3', 'LeftHandPinky3', 'RightHandIndex3', 'RightHandMiddle3', 'RightHandPinky3'], FRAMES = 8, FINE = 5, LINKS = (FRAMES - 1) * FINE + 1;
function makeClaws() {
  const n = TIPS.length * LINKS * 2, at = new Float32Array(n * 3), along = new Float32Array(n * 2), index = [];
  for (let i = 0; i < n; i++) along.set([Math.floor(i / 2) % LINKS / (LINKS - 1), i % 2], i * 2);
  for (let r = 0; r < TIPS.length; r++) for (let k = 0; k < LINKS - 1; k++) {
    const a = (r * LINKS + k) * 2;
    index.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
  }
  const geometry = new THREE.BufferGeometry(), position = new THREE.BufferAttribute(at, 3).setUsage(THREE.DynamicDrawUsage);
  geometry.setAttribute('position', position);
  geometry.setAttribute('aAlong', new THREE.BufferAttribute(along, 2));
  geometry.setIndex(index);
  const power = { value: 0 };
  const mesh = effect(geometry, { uPower: power }, `attribute vec2 aAlong; varying vec2 vAlong;
void main() { vAlong = aAlong; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); }`, /* glsl */`
uniform float uPower; varying vec2 vAlong;
void main() {
  float old = vAlong.x, side = abs(vAlong.y - .5) * 2.;
  float thin = (1. - old) * (.75 + .5 * vnoise(vec2(old * 9. - uTime * 6., vAlong.y * 3.)));
  float a = smoothstep(thin, thin * .35, side) * (1. - old) * uPower;
  if (a < .01) discard;
  gl_FragColor = vec4(mix(vec3(1.7, .24, .03), vec3(2.8, 1.8, .7), smoothstep(.55, .0, side) * (1. - old)) * a, a * .6);
}`, 7);
  const points = TIPS.map(() => Array.from({ length: FRAMES }, () => new THREE.Vector3())), curve = Array.from({ length: LINKS }, () => new THREE.Vector3());
  let fresh = true;
  return {
    mesh, forget() { fresh = true; mesh.visible = false; power.value = 0; },
    /** hands: which of them burn, by their first letters. */
    update(bones, on, dt, camera, hands) {
      power.value = on ? 1 : Math.max(0, power.value - dt * 4.5);
      mesh.visible = power.value > 0;
      if (!mesh.visible) { fresh = true; return; }
      let o = 0;
      for (let r = 0; r < TIPS.length; r++) {
        const wide = on && !hands.includes(TIPS[r][0]) ? 0 : hands.includes(TIPS[r][0]) ? .15 : 0;
        const line = points[r], head = line.pop();
        line.unshift(head);
        head.setFromMatrixPosition(bones[TIPS[r]].matrixWorld);
        if (fresh) for (const p of line) p.copy(head);
        // A claw crosses metres in one frame: a curve through the frames, not a chain of straight pieces.
        for (let k = 0; k < LINKS; k++) {
          const i = Math.min(FRAMES - 2, Math.floor(k / FINE)), t = k / FINE - i, t2 = t * t, t3 = t2 * t;
          const p0 = line[Math.max(0, i - 1)], p1 = line[i], p2 = line[i + 1], p3 = line[Math.min(FRAMES - 1, i + 2)];
          curve[k].set(0, 0, 0).addScaledVector(p0, (-t3 + 2 * t2 - t) / 2).addScaledVector(p1, (3 * t3 - 5 * t2 + 2) / 2)
            .addScaledVector(p2, (-3 * t3 + 4 * t2 + t) / 2).addScaledVector(p3, (t3 - t2) / 2);
        }
        for (let k = 0; k < LINKS; k++) {
          const p = curve[k], a = curve[Math.max(0, k - 1)], b = curve[Math.min(LINKS - 1, k + 1)];
          way.subVectors(b, a);
          across.subVectors(camera, p).cross(way);
          const l = across.length();
          across.multiplyScalar(l > 1e-6 ? wide * (1 - k / LINKS) / l : 0);
          at[o++] = p.x - across.x; at[o++] = p.y - across.y; at[o++] = p.z - across.z;
          at[o++] = p.x + across.x; at[o++] = p.y + across.y; at[o++] = p.z + across.z;
        }
      }
      fresh = false;
      position.needsUpdate = true;
    }
  };
}
const way = new THREE.Vector3(), across = new THREE.Vector3(), eye = new THREE.Vector3(), spot = new THREE.Vector3();

// ---------------------------------------------------------------- the ground: a burning ring that runs out and leaves glowing cracks
function makeScorch() {
  const uniforms = { uAge: { value: 0 }, uSize: { value: 1 }, uSeed: { value: 0 } };
  const mesh = effect(new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), uniforms, `varying vec2 vP; uniform float uSize;
void main() { vP = position.xz * uSize; gl_Position = projectionMatrix * modelViewMatrix * vec4(vP.x, .07, vP.y, 1.); }`, /* glsl */`
varying vec2 vP; uniform float uAge, uSize, uSeed;
void main() {
  float r = length(vP), front = uSize * (1. - pow(1. - min(1., uAge * 2.6), 3.)), torn = (fbm(vP * 1.3 + uSeed) - .5) * uSize * .16;
  if (r > uSize) discard;
  float ring = smoothstep(.34 + uSize * .05, 0., abs(r + torn - front)) * (1. - smoothstep(.25, .42, uAge));
  float a = atan(vP.y, vP.x) / 6.2832, spokes = abs(fract(a * 9. + fbm(vP * .7 + uSeed) * 1.3) - .5) * r;
  float crack = smoothstep(.10 + fwidth(r) * 1.5, .0, min(spokes, abs(vnoise(vP * 1.4 + uSeed) - .5) * 1.1)) * step(r, front) * smoothstep(uSize * .8, uSize * .15, r) * (1. - smoothstep(.35, 1., uAge));
  vec3 c = vec3(2.3, .80, .13) * ring + vec3(2.1, .40, .05) * crack;
  float char_ = smoothstep(uSize * .7, 0., r + torn) * step(r, front) * (1. - smoothstep(.5, 1., uAge)) * .55;
  gl_FragColor = vec4(c, max(char_, ring * .6));
}`, 3);
  mesh.material.polygonOffset = true;
  mesh.material.polygonOffsetFactor = -5;
  mesh.material.polygonOffsetUnits = -5;
  let long = 1;
  return {
    mesh,
    burn(x, y, z, size, seconds) {
      mesh.position.set(x, y, z);
      uniforms.uSize.value = size; uniforms.uAge.value = 0; uniforms.uSeed.value = x + z;
      long = seconds;
      mesh.visible = true;
    },
    update(dt) { if (mesh.visible && (uniforms.uAge.value += dt / long) >= 1) mesh.visible = false; }
  };
}

// The low wave as a wall of cold flame: it stands where the blue crest on the ground is, knee high, so a jump clears it.
function makeWave() {
  const uniforms = { uRadius: { value: 1 }, uPower: { value: 0 } };
  const mesh = effect(new THREE.CylinderGeometry(1, 1, 1, 72, 5, true).translate(0, .5, 0), uniforms, `varying vec2 vUv; uniform float uRadius, uPower;
void main() { vUv = uv; float out_ = uRadius + (1. - uv.y) * .10 - uv.y * .45; gl_Position = projectionMatrix * modelViewMatrix * vec4(position.x * out_, position.y * 1.15 * (.55 + .45 * uPower), position.z * out_, 1.); }`, /* glsl */`
varying vec2 vUv; uniform float uRadius, uPower;
void main() {
  float x = vUv.x * 6.2832 * uRadius, t = uTime * 2.4;
  float tear = fbm(vec2(x * 1.3, vUv.y * 1.5 - t)) + (vnoise(vec2(x * 4., vUv.y * 3.4 - t * 1.9)) - .5) * .45;
  float shape = 1.02 - vUv.y * 1.5 + (tear - .5) * 1.3;
  float a = smoothstep(.12, .42, shape) * uPower;
  if (a < .01) discard;
  vec3 c = mix(vec3(.10, .16, .75), vec3(.40, .85, 1.9), smoothstep(.3, .8, shape));
  gl_FragColor = vec4(mix(c, vec3(1.5, 1.9, 2.4), smoothstep(.85, 1.25, shape)) * a, a * .6);
}`);
  return { mesh, uniforms };
}

// Fire breathed from the open ribs: a fan of flame that runs along the ground, as wide as the mark.
function makeBreath() {
  const uniforms = { uAge: { value: 0 }, uReach: { value: 1 }, uHalf: { value: 1 } };
  const geometry = new THREE.PlaneGeometry(1, 1, 26, 14).translate(0, .5, 0), layers = [];
  const layer = [], positions = [], uvs = [], index = [];
  for (let k = 0; k < 5; k++) {
    const base = positions.length / 3;
    for (let i = 0; i < geometry.attributes.position.count; i++) {
      positions.push(geometry.attributes.position.getX(i), geometry.attributes.position.getY(i), 0);
      uvs.push(geometry.attributes.uv.getX(i), geometry.attributes.uv.getY(i));
      layer.push(k);
    }
    for (let i = 0; i < geometry.index.count; i++) index.push(base + geometry.index.getX(i));
    layers.push(k);
  }
  const all = new THREE.BufferGeometry();
  all.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  all.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  all.setAttribute('aLayer', new THREE.Float32BufferAttribute(layer, 1));
  all.setIndex(index);
  const mesh = effect(all, uniforms, /* glsl */`
attribute float aLayer; varying vec2 vUv; varying float vLayer; uniform float uReach, uHalf, uAge;
void main() {
  vUv = uv; vLayer = aLayer;
  float a = (uv.x - .5) * 2. * uHalf, r = .8 + uv.y * (uReach - .8);
  // From the chest down to the ground, then along it, the layers one over the other like a rolling front.
  float h = mix(2.75, .25, smoothstep(0., .42, uv.y)) + (aLayer - 1.) * mix(.10, .52, uv.y) * (1. - uv.y * .25);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(sin(a) * r, max(.1, h), cos(a) * r, 1.);
}`, /* glsl */`
varying vec2 vUv; varying float vLayer; uniform float uAge;
void main() {
  float y = vUv.y, x = abs(vUv.x - .5) * 2., front = min(1., uAge * 3.4), tail = smoothstep(.42, 1., uAge) * 1.25;
  float n = fbm(vec2(vUv.x * 7. + vLayer * 3.7, y * 5. - uTime * 5.2)) + (vnoise(vec2(vUv.x * 17., y * 13. - uTime * 9. + vLayer)) - .5) * .45;
  float shape = .72 - smoothstep(.62, 1., x) * .9 - smoothstep(front - .16, front + .02, y) - (1. - smoothstep(tail - .3, tail, y)) * step(.001, tail) + (n - .5) * 1.5 - vLayer * .05;
  if (shape < .03) discard;
  gl_FragColor = fire(shape * .95, y * .8, 1.) * (.62 - vLayer * .05);
}`);
  return { mesh, uniforms };
}

// Fire that breaks out of the ground, one column for each mark, each on its own tick.
const COLUMNS = 4;
function makeColumns() {
  const geometry = new THREE.InstancedBufferGeometry(), side = new THREE.CylinderGeometry(1, 1, 1, 20, 8, true).translate(0, .5, 0);
  for (const name of ['position', 'uv']) geometry.setAttribute(name, side.attributes[name]);
  geometry.index = side.index;
  const at = new THREE.InstancedBufferAttribute(new Float32Array(COLUMNS * 4).fill(9), 4).setUsage(THREE.DynamicDrawUsage);
  geometry.setAttribute('aAt', at);
  geometry.instanceCount = COLUMNS;
  const uniforms = { uWide: { value: 1.35 } };
  const mesh = effect(geometry, uniforms, /* glsl */`uniform float uTime;
${NOISE}
attribute vec4 aAt; varying vec2 vUv; varying float vAge, vSide; uniform float uWide;
void main() {
  vUv = uv; vAge = aAt.w;
  float up = 1. - pow(1. - clamp(vAge * 5., 0., 1.), 3.), wide = uWide * (1. - smoothstep(.45, 1., vAge) * .75) * (.62 + .55 * pow(1. - uv.y, 5.) + .16 * uv.y) * (1. + .16 * (vnoise(vec2(uv.x * 8., uv.y * 5. - uTime * 7.)) - .5));
  vec3 p = aAt.xyz + vec3(position.x * wide, position.y * 7.2 * up, position.z * wide), e = normalize(vec3(cameraPosition.x - p.x, 0., cameraPosition.z - p.z));
  vSide = abs(dot(normalize(vec3(position.x, 0., position.z)), e));
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.);
}`, /* glsl */`
varying vec2 vUv; varying float vAge, vSide;
void main() {
  if (vAge >= 1.) discard;
  float y = vUv.y, n = fbm(vec2(vUv.x * 9., y * 3.6 - uTime * 3.6)) + (vnoise(vec2(vUv.x * 26., y * 9. - uTime * 7.)) - .5) * .4;
  // Torn at the top and thin at its sides, so it reads as fire and not as a pipe.
  float shape = 1.02 - y * .5 - pow(y, 3.) * 1.2 + (n - .5) * 1.7 - smoothstep(.35, 1., vAge) * 1.3 - (1. - smoothstep(.0, .75, vSide)) * .9;
  if (shape < .05) discard;
  gl_FragColor = fire(shape * .8, y * .7, 1.) * .66;
}`);
  return { mesh, at };
}

/** `source` is the loaded shadow.glb. `world` holds what stays on the ground while the body moves on. */
export function makeShadow(source, ground, cue = () => {}, hammer, effects, spear = null) {
  const group = new THREE.Group(), spin = new THREE.Group(), model = source.scene, world = new THREE.Group();
  const cuts = Array.from({ length: 3 }, () => new THREE.Vector4());
  const uniforms = { uBurn: { value: 0 }, uGone: { value: 1 }, uHeat: { value: 0 }, uRoseIn: { value: 0 }, uRage: { value: 0 }, uTall: { value: TALL }, uLast: { value: 0 },
    uFoot: { value: group.position }, uCuts: { value: cuts }, uDrag: { value: new THREE.Vector3() }, uCore: { value: new THREE.Vector3() } };
  let body;
  model.traverse(o => { if (o.isSkinnedMesh) body = o; });
  if (body.geometry.attributes.color) {
    // Only the first number of the colour says anything: how loose the point hangs.
    const color = body.geometry.attributes.color, loose = new Float32Array(color.count);
    for (let i = 0; i < loose.length; i++) loose[i] = color.getX(i);
    body.geometry.setAttribute('aLoose', new THREE.BufferAttribute(loose, 1));
    body.geometry.deleteAttribute('color');
  }
  const skin = toon({ key: 'shadow-king', map: body.material.map, head: HEAD,
    vertexHead: 'attribute float aLoose; uniform vec3 uDrag;\n#ifdef KING_JAW\nattribute vec3 aHead; attribute float aHeadWeight; uniform float uJaw; uniform vec2 uJawLine; uniform vec3 uJawDrop;\n#endif\n', uniforms,
    vertex: VERTEX + JAW_VERTEX, albedo: ALBEDO + KING_EYES, after: AFTER });
  body.material = skin;
  body.castShadow = body.receiveShadow = true;
  body.frustumCulled = false;
  model.rotation.y = -Math.PI / 2;                       // the model looks down +X, the game down +Z
  spin.add(model);
  spin.scale.setScalar(TALL);
  group.add(spin);
  const bones = {};
  model.traverse(o => { if (o.isBone) bones[o.name.replace('mixamorig', '')] = o; });
  // His face: a jaw that opens with his voice, eyes that burn, the crack of card 11 (src/view/king.js).
  const face = makeKingFace(body, bones, skin);
  let laughing = false, roseOn = false;
  // Each flame keeps its place against its bone, however the body turns: taken once, in the pose the model was made in.
  group.updateMatrixWorld(true);
  const seats = FLAMES.map(([bone, ahead, side, up]) => {
    const at = new THREE.Vector3().setFromMatrixPosition(bones[bone].matrixWorld).add(spot.set(side * TALL, up * TALL, ahead * TALL));
    return bones[bone].worldToLocal(at);
  });
  const flames = makeFlames(), claws = makeClaws(), scorches = [makeScorch(), makeScorch()], wave = makeWave(), breath = makeBreath(), columns = makeColumns();
  world.add(flames.mesh, claws.mesh, wave.mesh, breath.mesh, columns.mesh, ...scorches.map(s => s.mesh));
  const cooling = { value: 0 };
  const caught = hammer && new THREE.Mesh(hammer.mesh.geometry, toon({
    key: 'caught-hammer', head: 'uniform float uCooling; varying vec3 vTint; varying float vGlow;',
    vertexHead: 'attribute vec3 aTint; attribute float aGlow;', vertex: 'vTint = aTint; vGlow = aGlow;',
    uniforms: { uCooling: cooling },
    albedo: 'diffuseColor.rgb = mix(vTint, vec3(.075,.035,.024), uCooling); glow += step(.5, vGlow) * mix(vTint * 3., vec3(1.5,.20,.025), uCooling) * (1. - uCooling * .85);'
  }));
  caught?.geometry.computeBoundingBox();
  const caughtScale = caught ? 3.2 / caught.geometry.boundingBox.getSize(new THREE.Vector3()).length() : 1;
  if (caught) { caught.frustumCulled = false; caught.visible = false; caught.name = 'Caught hammer'; world.add(caught); }
  // The spear's film: a copy of the Keeper's spear flies into his chest, stays, is drawn out and snapped.
  const spearFire = { value: 1 };
  const stuck = spear && new THREE.Mesh(spear.mesh.geometry, toon({
    key: 'stuck-spear', head: 'uniform float uSpearFire; varying vec3 vTint; varying float vGlow;',
    vertexHead: 'attribute vec3 aTint; attribute float aGlow;', vertex: 'vTint = aTint; vGlow = aGlow;',
    uniforms: { uSpearFire: spearFire },
    albedo: 'diffuseColor.rgb = vTint; glow += step(.5, vGlow) * vTint * 3. * uSpearFire;'
  }));
  stuck?.geometry.computeBoundingBox();
  // A King's size of it, and thicker than true, so the shaft reads in his chest from the close eye.
  const stuckScale = stuck ? 4.2 / stuck.geometry.boundingBox.getSize(new THREE.Vector3()).length() : 1;
  if (stuck) { stuck.frustumCulled = false; stuck.visible = false; stuck.name = 'Stuck spear'; world.add(stuck); }
  const spearDir = new THREE.Vector3(), spearTip = new THREE.Vector3(), spearFrom = new THREE.Vector3(), spearAxis = new THREE.Vector3();
  // A continuous tube of light follows the power from the Keeper to the hand and ribs.
  const RIBBON = 32, SIDES = 6;
  const ribbonAt = new Float32Array((RIBBON + 1) * SIDES * 3), ribbonColor = new Float32Array(ribbonAt.length), ribbonIndices = [];
  for (let i = 0; i < RIBBON; i++) for (let j = 0; j < SIDES; j++) {
    const a = i * SIDES + j, b = i * SIDES + (j + 1) % SIDES;
    ribbonIndices.push(a, a + SIDES, b, b, a + SIDES, b + SIDES);
  }
  const ribbonGeometry = new THREE.BufferGeometry();
  ribbonGeometry.setAttribute('position', new THREE.BufferAttribute(ribbonAt, 3));
  ribbonGeometry.setAttribute('color', new THREE.BufferAttribute(ribbonColor, 3));
  ribbonGeometry.setAttribute('uv', new THREE.Float32BufferAttribute(Array.from({ length: RIBBON + 1 }, (_, i) =>
    Array.from({ length: SIDES }, (_, j) => [j / SIDES, i / RIBBON]).flat()).flat(), 2));
  ribbonGeometry.setIndex(ribbonIndices);
  const ribbon = new THREE.Mesh(ribbonGeometry, new THREE.ShaderMaterial({ vertexColors: true, toneMapped: false,
    transparent: true, depthWrite: false, side: THREE.FrontSide, blending: THREE.AdditiveBlending,
    uniforms: { uTime: shared.uTime, uFade: { value: 0 } },
    vertexShader: 'varying vec2 vUv; varying vec3 vTint; void main() { vUv = uv; vTint = color; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: /* glsl */`${NOISE}
varying vec2 vUv; varying vec3 vTint; uniform float uTime, uFade;
void main() {
  float n = fbm(vec2(vUv.x * 4., vUv.y * 14. - uTime * 5.));
  float surge = smoothstep(.22, .70, n);
  float a = surge * smoothstep(0., .13, vUv.y) * (1. - smoothstep(.86, 1., vUv.y)) * uFade;
  gl_FragColor = vec4(mix(vec3(1.1, .19, .025), vTint, surge), a);
}`
  }));
  ribbon.name = 'Taken power'; ribbon.visible = false; ribbon.frustumCulled = false; world.add(ribbon);
  const ribbonSide = new THREE.Vector3(), ribbonUp = new THREE.Vector3(), ribbonPoint = new THREE.Vector3();
  const palm = new THREE.Vector3(), core = new THREE.Vector3(), start = new THREE.Vector3(), flow = new THREE.Vector3();
  const target = new THREE.Vector3(), parentQ = new THREE.Quaternion(), deltaQ = new THREE.Quaternion();
  const up = new THREE.Vector3(0, 1, 0);
  const fingers = [];
  for (const finger of ['Index', 'Middle', 'Ring', 'Pinky']) for (const joint of [1, 2, 3]) {
    const bone = bones['RightHand' + finger + joint];
    if (bone) fingers.push({ bone, rest: bone.quaternion.clone() });
  }
  // Aim a limb towards a world-space point while keeping the clip's own twist.
  function reach(name, point) {
    const bone = bones[name];
    bone.parent.getWorldQuaternion(parentQ);
    target.copy(point).sub(bone.getWorldPosition(flow)).normalize().applyQuaternion(parentQ.invert());
    deltaQ.setFromUnitVectors(flow.copy(up).applyQuaternion(bone.quaternion), target);
    bone.quaternion.premultiply(deltaQ);
    bone.updateMatrixWorld(true);
  }
  const shoulder = new THREE.Vector3(), elbowAt = new THREE.Vector3(), wrist = new THREE.Vector3();
  const fingerOffset = new THREE.Vector3(), forward = new THREE.Vector3(), bendAt = new THREE.Vector3();
  // Solve the arm as two links, keeping the elbow on the outside of the body.
  function catchHand(point, raise) {
    const arm = bones.RightArm, forearm = bones.RightForeArm, hand = bones.RightHand;
    arm.getWorldPosition(shoulder);
    forearm.getWorldPosition(elbowAt);
    hand.getWorldPosition(wrist);
    const a = shoulder.distanceTo(elbowAt), b = elbowAt.distanceTo(wrist);
    bones.RightHandMiddle1.getWorldPosition(fingerOffset).sub(wrist);
    wrist.lerp(target.copy(point).sub(fingerOffset), raise);
    forward.copy(wrist).sub(shoulder);
    const d = Math.min(a + b - .001, Math.max(Math.abs(a - b) + .001, forward.length()));
    forward.normalize();
    const along = (a * a - b * b + d * d) / (2 * d);
    bendAt.copy(elbowAt).sub(shoulder);
    bendAt.addScaledVector(forward, -bendAt.dot(forward)).normalize();
    elbowAt.copy(shoulder).addScaledVector(forward, along).addScaledVector(bendAt, Math.sqrt(Math.max(0, a * a - along * along)));
    wrist.copy(shoulder).addScaledVector(forward, d);
    hand.getWorldQuaternion(handWorld);
    reach('RightArm', elbowAt);
    reach('RightForeArm', wrist);
    // Retain the hand orientation so the middle finger joint matches the solved target.
    hand.parent.getWorldQuaternion(parentQ);
    deltaQ.copy(parentQ).invert().multiply(handWorld);
    hand.quaternion.copy(deltaQ);
  }
  const handWorld = new THREE.Quaternion();
  let crushed = false;

  const mixer = new THREE.AnimationMixer(model), actions = {};
  for (const clip of source.animations) {
    const action = actions[clip.name] = mixer.clipAction(clip);
    action.clampWhenFinished = true;
    action.timeScale = 0;                                  // every motion is put where the game's tick says
  }
  let current = null, stride = 0, beat = 0;
  const play = (name, share, fade = .16) => {
    const next = actions[name];
    if (next !== current) {
      next.reset().play();
      next.timeScale = 0;
      if (current) next.crossFadeFrom(current, fade, false);
      current = next;
    }
    next.time = clamp(share, 0, .9999) * next.getClip().duration;
  };
  const lit = { heart: .6, rage: 0, left: 0, right: 0, mouth: 0 };
  let heat = 0, kick = 0, lastCut = null, cutSlot = 0, struck = null, scorch = 0, moved = 0, blowEnd = 0, step = 0, told = false;
  const burn = (x, z, size, seconds) => scorches[scorch++ % scorches.length].burn(x, ground(x, z) ?? group.position.y, z, size, seconds);

  return {
    group, world, materials: [skin], uniforms, bones,
    reset() {
      for (const cut of cuts) cut.w = 0;
      for (const mesh of world.children) mesh.visible = false;
      claws.forget();
      mixer.stopAllAction();
      current = struck = lastCut = null;
      told = false;
      heat = kick = moved = 0;
      for (const key in lit) lit[key] = 0;
      uniforms.uGone.value = 1;
      // A run begun again mid-Dawn: its rose light goes out with it.
      if (roseOn) { shared.uRose.value.w = 0; roseOn = false; }
      columns.at.array.fill(9);
      shadowGlow.power = 0;
      shadowGlow.smoky = false;                          // no smoke follows a skip out of his rush
      uniforms.uLast.value = 0;
      crushed = false;
    },
    update(e, dt, t, run, camera) {
      const taking = e.state === 'catch' ? run.story.taking ?? 'hammer' : null, hammerFilm = taking === 'hammer', spearFilm = taking === 'spear', dawnFilm = taking === 'dawn', flameFilm = taking === 'fire';
      // Out of the spear's laugh: his head and jaw are his own again.
      if (laughing && !spearFilm && face) { face.want.bow = 0; face.holdJaw(null); laughing = false; }
      const { state, move } = e, spec = run.tuning.shadow, k = e.stateTicks ? Math.min(1, t / e.stateTicks) : 0;
      const pace = Math.hypot(e.x - e.px, e.z - e.pz) * 60, blow = state === 'tell' || state === 'strike' || state === 'recover' || state === 'tired';
      const clip = actions[CLIPS[move]], long = clip.getClip().duration;
      const whirl = move === 'sweep' && blow;
      moved = ease(moved, pace, 9, dt);
      let gone = 0, lift = 0, turn = 0, hot = .62, left = 0, right = 0, mouth = 0, heart = .62, trail = false, smoky = false, drag = moved * .012;
      const after = state === 'tell' ? 0 : (state === 'strike' ? t : t) / 60;    // seconds since the blow landed
      if (state === 'wake') {
        const rising = k;
        if (run.level === 'vigil' && rising === 1) play('Idle', (t / 60 / 2.6) % 1, .3);
        else play('Rise', rising);
        if (k > .80 && !told && dt > 0) { told = true; cue({ type: 'bellow', x: e.x, z: e.z }); }
        gone = run.level === 'vigil' && run.story.wakeAt === null ? 1 : .96 * (1 - smoothstep(.02, .42, rising));
        hot = smoothstep(run.level === 'vigil' ? .12 : .16, .34, rising) * .35 + swell(.76, .82, .92, 1, rising) * 1.2 + smoothstep(.5, .8, rising) * .3;
        heart = run.level === 'vigil' ? Math.max(hot, .46 * smoothstep(.03, .22, rising) * (1 - smoothstep(.72, 1, rising))) : hot;
      } else if (blow && (state !== 'tired' || after < long * (1 - STRIKE) * .72)) {
        // Before the blow the clip follows the warning; after it, its own time.
        let at = state === 'tell' ? k * STRIKE : STRIKE + after / long;
        if (whirl) {
          const total = e.from ? e.stateTicks : 1;
          at = state === 'tell' ? (k < WHIRL ? k / WHIRL * STRIKE : STRIKE + (k - WHIRL) * total / 60 / long) : clamp(STRIKE + .2 + after / long, 0, 1);
          turn = TAU * smoothstep(WHIRL * .55, WHIRL * 1.35, state === 'tell' ? k : 1);
        }
        if (move === 'pillars' && state !== 'tell') at = STRIKE + after / long * .8;
        play(CLIPS[move], Math.min(1, at), state === 'tell' ? .1 : .14);
        const near = state === 'tell' ? k : 1, fade = state === 'tell' ? 1 : Math.max(0, 1 - after * 1.8);
        const wind = smoothstep(.08, .75, near) * fade;
        hot = .62 + wind * .6;
        if (move === 'rake') right = wind;
        if (move === 'back') left = wind;
        if (move === 'crush' || move === 'leap' || move === 'last') left = right = wind;
        if (move === 'rush') right = wind;
        if (whirl) { left = right = fade * smoothstep(.05, .3, near); }
        if (move === 'pillars') right = smoothstep(0, .3, near) * (state === 'tired' || state === 'recover' ? fade : 1);
        if (move === 'breath') { mouth = wind; hot = .62 + wind * 1.5; heart = 1.2 + wind * 1.6; }
        trail = (move === 'rake' || move === 'back' || move === 'crush' || move === 'rush' || move === 'leap' || move === 'last')
          && (state === 'tell' ? k > .84 : after < .16) || whirl && state === 'tell' && k > WHIRL * .4 && k < WHIRL * 1.6;
        if (move === 'leap' && state === 'tell') { const p = clamp((k - .42) / .58, 0, 1); lift = 4 * 3.1 * p * (1 - p); }
        if (move === 'last' && state === 'tell' && e.airy) lift = 4 * 3.1 * k * (1 - k);
        // As smoke it is a streak with two eyes: thin, and drawn out along its way.
        if (move === 'rush' && state === 'tell') { gone = .66 * swell(.68, .80, .95, 1.0, k); drag += gone * .5; smoky = gone > .2; }
        blowEnd = t;
      } else if (state === 'tired') {
        play('Tired', (t / 60 / 1.1) % 1, .32);
        hot = .95 + .25 * Math.sin(t * .1); heart = 1.7;
      } else if (state === 'roar') {
        play('Roar', k, .1);
        hot = .3 + swell(.2, .3, .86, 1, k) * 2.2; heart = hot * 1.2; mouth = swell(.22, .3, .8, .95, k);
        left = right = swell(.24, .34, .8, 1, k);
      } else if (spearFilm) {
        // The spear's film (takings.js): the blow of it in his chest, a step back, his silent laugh (the shoulders), the
        // slow draw, the snap; then the fire he drinks from the break grows in him.
        // He looks down at the shaft in his chest, and laughs: the head sinks to it (8 ticks), a pause, the shoulders shake
        // twice, then the head comes up at the Keeper with the jaw open (lane faces' want.bow and holdJaw), and shuts as
        // he draws.
        const S = SPEAR, k = t - S.look;
        const down = smoothstep(0, 8, k) * (1 - smoothstep(26, 32, k)), shake = k > 14 && k < 26 ? Math.sin((k - 14) / 12 * Math.PI * 4) : 0;
        play('Back', .18 + .24 * swell(S.stick, S.stick + 6, S.look, S.look + 18, t) + .05 * Math.max(0, shake), .08);
        if (face) {
          face.want.bow = 75 * down;      // asked high: want.bow eases down over 0.5 s, so he is about 40 degrees down by the shakes
          face.holdJaw(k > 26 && t < S.draw ? .8 * smoothstep(26, 32, k) : null);
          laughing = true;
        }
        right = smoothstep(S.draw - 10, S.draw, t) * .6 + smoothstep(S.draw, S.snap, t) * 1.4 * (1 - smoothstep(S.snap, S.drunk, t));
        hot = .5 + 1.2 * swell(S.snap, S.snap + 10, S.drunk, S.back, t);
        heart = .8 + 1.6 * swell(S.snap + 30, S.drunk, S.back, e.stateTicks, t);
        mouth = swell(S.snap + 8, S.snap + 20, S.drunk - 10, S.drunk, t) * 1.6;
      } else if (flameFilm) {
        // The flame's film (takings.js): he catches the burning blade, the river of its fire runs up his arm into his ribs,
        // his fist closes and the blade snaps; he drinks it, his crown grows; then the stillness of the fourth fire.
        const F = FLAME;
        play('Back', .16 + .1 * smoothstep(F.catch - 6, F.catch + 4, t) + .08 * swell(F.snap, F.snap + 4, F.snap + 20, F.drink + 20, t), .08);
        right = smoothstep(F.catch, F.river, t) * .8 + smoothstep(F.river, F.snap, t) * 1.6 * (1 - smoothstep(F.snap, F.drunk, t));
        hot = .5 + 1.4 * swell(F.snap, F.snap + 12, F.drunk, F.back, t);
        heart = .8 + 1.2 * smoothstep(F.river, F.snap, t) + 1.4 * swell(F.drink, F.drunk, F.back, e.stateTicks, t);
        mouth = swell(F.drink, F.drink + 10, F.drunk - 10, F.drunk, t) * 1.4;
      } else if (dawnFilm) {
        // The Dawn's film (takings.js): it strikes him and for a breath it seems to work, he is pressed back and his fires
        // pale (hope .. open); then he spreads his arms, his ribs open and the Dawn pours into them, a rose blaze inside
        // him (open .. shut); after it his fire grows as in the others.
        const D = DAWN, pressed = swell(D.hope, D.hope + 8, D.open - 4, D.open + 8, t), spread = swell(D.open, D.open + 16, D.shut, D.shut + 20, t);
        if (spread > .01) play('Roar', .25 + .3 * spread, .1);
        else play('Back', .16 + .3 * pressed, .08);
        hot = .5 * (1 - .6 * pressed) + 1.2 * swell(D.shut, D.shut + 10, D.drunk, D.back, t);
        heart = .8 * (1 - .7 * pressed) + 2.6 * swell(D.open + 6, D.open + 24, D.shut - 2, D.shut + 10, t) + 1.6 * swell(D.shut + 40, D.drunk, D.back, e.stateTicks, t);
        // In the dark after the shut only his crown burns: the body's fire comes back with the drink.
        if (t > D.shut + 4 && t < D.shut + 40) hot *= .25;
      } else if (state === 'catch') {
        // The hammer's film (takings.js): reach, hold still, squeeze, burst, then his fire grows in him.
        play('Back', .25 + .20 * smoothstep(HAMMER.reach, HAMMER.caught, t), .08);
        right = smoothstep(HAMMER.reach, HAMMER.caught, t) * .6 + smoothstep(HAMMER.squeeze, HAMMER.burst, t) * 1.6 * (1 - smoothstep(HAMMER.burst, HAMMER.drunk, t));
        hot = .5 + 1.2 * swell(HAMMER.burst, HAMMER.burst + 10, HAMMER.drunk, HAMMER.back, t);
        heart = .8 + 1.6 * swell(HAMMER.burst + 30, HAMMER.drunk, HAMMER.back, e.stateTicks, t);
      } else if (state === 'still') {
        play('Idle', .5, .08);
        hot = .45; heart = 1.7;
      } else if (state === 'kneel') {
        play('Kneel', (t / 60 / 2) % 1, .28);
        hot = 1.1 + .7 * Math.sin(t * .16); heart = 2.2;
      } else if (state === 'dying') {
        play('Die', t / 60 / 2.2, .06);
        hot = 2.6 * (1 - smoothstep(60, 130, t)); heart = 3 * (1 - smoothstep(70, 120, t)); mouth = left = right = swell(6, 20, 60, 100, t);
        gone = smoothstep(62, 140, t);
      } else if (state === 'loom' && pace <= .4) {
        // The sacrifice: he stands over them with both arms wide, bent low; at the end the claws close.
        const close = smoothstep(SACRIFICE.claws, SACRIFICE.claws + 50, t);
        play(close > 0 ? 'Crush' : 'Roar', close > 0 ? .3 + .35 * close : .5, .35);
        hot = 1.3; heart = 2.4; left = right = 1;
      } else {
        const run_ = pace > 3.6;
        if (pace > .4) {
          stride = (stride + dt * pace / (run_ ? RUN * .70 : WALK * 1.16)) % 1;
          play(run_ ? 'Run' : 'Walk', stride, .2);
          const foot = Math.floor(stride * 2);
          if (foot !== step) { step = foot; if (dt > 0) cue({ type: 'stomp', x: e.x, z: e.z, foot, fast: run_ }); }
        } else { beat = (beat + dt / 2.6) % 1; play('Idle', beat, .24); }
      }
      const final = run.level === 'vigil' && move === 'last' && state === 'tell';
      uniforms.uLast.value = final ? .7 + 1.8 * smoothstep(0, .75, k) : 0;
      if (final) { hot += .8; heart += 2; left += 2.4; right += 2.4; }
      if (run.level === 'vigil') for (const mark of run.marks) if (mark.enemyId === e.id && !mark.done) {
        const glint = Math.max(0, 1 - Math.abs(mark.due - run.tick - GLINT) / 4);
        hot += glint * (move === 'last' ? 3 : 1.6);
        if (HANDS[move]?.includes('L')) left += glint * 2;
        if (HANDS[move]?.includes('R') || move === 'pillars') right += glint * 2;
        if (move === 'breath') mouth += glint * 2;
      }
      // The hand can keep its curl for several pictures even when a clip does not animate the fingers.
      if (state === 'catch') for (const { bone, rest } of fingers) bone.quaternion.copy(rest);
      mixer.update(dt);
      face?.update(dt);

      // Hits: the burning cut on the body, and the body gives way to it a little.
      for (const cut of cuts) cut.w = Math.max(0, cut.w - dt / .7);
      const hit = fireCuts.get(e);
      if (hit && hit !== lastCut) {
        lastCut = hit;
        cuts[cutSlot++ % cuts.length].set(1.15 + .35 * hit.index, hit.fz, -hit.fx, 1.2);
        kick = hit.index === 2 ? 1 : .55;
      }
      kick = ease(kick, 0, 9, dt);
      const s = smoothstep(0, 1, uniforms.uGone.value);
      spin.position.y = lift;
      spin.rotation.set(-.07 * kick, turn, .03 * kick * (cutSlot % 2 ? 1 : -1));
      // Looming over them he stands a tenth taller: from the close eye his claw stays clear of the Keeper's hair.
      const grow = state === 'loom' ? 1.1 : 1;
      spin.scale.set(TALL * grow * (1 - s * .12), TALL * grow * (1 - s * .1), TALL * grow * (1 + s * (state === 'tell' ? .55 : 0)));
      uniforms.uDrag.value.set(-drag * 1.4, drag * .35 - lift * .02, 0);

      const rage = e.phase > 1 && state !== 'dying' ? state === 'roar' ? smoothstep(.2, .45, k) : state === 'kneel' ? .35 : 1 : 0;
      // Card 11: his whole body's fire sinks with the rest, ribs and mouth to dull embers, so the crack and the old eye are
      // the only bright things in the picture; it comes back with the jolt.
      const sunk = run.stepName === 'fall' ? kingCrack(run.stepTick).sink : 0;
      if (sunk) { hot *= 1 - .9 * sunk; heart *= 1 - .9 * sunk; mouth *= 1 - sunk; left *= 1 - sunk; right *= 1 - sunk; }
      heat = ease(heat, hot, 12, dt);
      uniforms.uHeat.value = heat * (e.phase > 1 ? 1.25 : 1);
      uniforms.uGone.value = ease(uniforms.uGone.value, gone, blow ? 34 : 12, dt);
      uniforms.uRage.value = ease(uniforms.uRage.value, rage, 4, dt);
      const goal = { heart, rage, left, right, mouth };
      for (const key in lit) lit[key] = ease(lit[key], goal[key], 12, dt);

      // What burns on it follows its bones.
      if (state === 'catch') group.rotation.y = Math.atan2(run.hero.x - e.x, run.hero.z - e.z);
      group.updateMatrixWorld(true);
      if (spearFilm && stuck) {
        const S = SPEAR;
        bones.Spine2.getWorldPosition(core);
        // Where it stands in him: the chest, a little before the ribs; the shaft points back the way it came.
        core.addScaledVector(spearDir.set(Math.sin(group.rotation.y), 0, Math.cos(group.rotation.y)), .55);
        spearDir.set(run.hero.x - core.x, run.hero.y + 1.4 - core.y, run.hero.z - core.z).normalize().negate();
        if (spear.node) spear.node.localToWorld(spearFrom.copy(spear.tip)); else spearFrom.set(run.hero.x, run.hero.y + 1.5, run.hero.z);
        const fly = smoothstep(S.release, S.stick, t), drawn = 1.5 * smoothstep(S.draw + 8, S.snap - 4, t);
        spearTip.lerpVectors(spearFrom, core, fly).addScaledVector(spearDir, .3 * fly - drawn);
        stuck.visible = t >= S.release && t < S.snap;
        if (stuck.visible) {
          stuck.scale.set(stuckScale * 2.4, stuckScale, stuckScale * 2.4);
          stuck.quaternion.setFromUnitVectors(spearAxis.copy(spear.axis).normalize(), fly < 1 ? flow.copy(core).sub(spearFrom).normalize() : spearDir);
          stuck.position.copy(spearTip).sub(flow.copy(spear.tip).multiplyScalar(stuckScale).applyQuaternion(stuck.quaternion));
        }
        // His hand closes on the shaft and draws it out; after the snap it brings the break to his mouth.
        const grip = smoothstep(S.draw - 14, S.draw, t), drink = swell(S.snap + 6, S.snap + 18, S.drunk - 12, S.drunk, t);
        if (grip > 0 && t < S.snap) {
          catchHand(palm.copy(spearTip).addScaledVector(spearDir, -.9), grip);
          for (const { bone, rest } of fingers) { bone.quaternion.copy(rest); bone.rotateZ(.75 * grip); }
          group.updateMatrixWorld(true);
        } else if (drink > 0) {
          // Beside his mouth, at his right: the face stays seen, the fire flows in from the side.
          bones.Head.getWorldPosition(palm);
          const yaw = group.rotation.y;
          palm.addScaledVector(spearDir.set(Math.sin(yaw), 0, Math.cos(yaw)), .28).addScaledVector(flow.set(-Math.cos(yaw), 0, Math.sin(yaw)), .42).y -= .3;
          catchHand(palm, drink);
          group.updateMatrixWorld(true);
        }
        if (t < S.snap) crushed = false;
        else if (!crushed && dt > 0) {
          crushed = true;
          bones.RightHandMiddle1.getWorldPosition(spot);
          effects?.sparks(spot.x, spot.y, spot.z, 26, [2.4, 2.0, 1.3], 5);
        }
      }
      if (flameFilm) {
        // His claw on the burning blade (the Keeper's blade tip), closing; at the snap the fist shuts; then the break's
        // fire brought to his mouth beside his face, as the spear's.
        const F = FLAME, grip = smoothstep(F.catch - 12, F.catch, t), drink = swell(F.drink, F.drink + 12, F.drunk - 12, F.drunk, t);
        const blade = bladePoses.get(run.hero);
        if (grip > 0 && t < F.snap + 6 && blade?.tip) {
          catchHand(palm.copy(blade.light).lerp(blade.tip, .6), grip);
          const close = .55 * grip + .4 * smoothstep(F.snap - 10, F.snap, t), strain = smoothstep(F.river, F.snap, t) * .04 * Math.sin(t * 2.1);
          for (const { bone, rest } of fingers) { bone.quaternion.copy(rest); bone.rotateZ(close + strain); }
          group.updateMatrixWorld(true);
        } else if (drink > 0) {
          bones.Head.getWorldPosition(palm);
          const yaw = group.rotation.y;
          palm.addScaledVector(spearDir.set(Math.sin(yaw), 0, Math.cos(yaw)), .28).addScaledVector(flow.set(-Math.cos(yaw), 0, Math.sin(yaw)), .42).y -= .3;
          catchHand(palm, drink);
          for (const { bone, rest } of fingers) { bone.quaternion.copy(rest); bone.rotateZ(.95); }
          group.updateMatrixWorld(true);
        }
      }
      if (hammerFilm) {
        // Near, the claw holds the hammer in the Keeper's hands until the cut; from the cut on, the far staging: the
        // hammer in the claw before his eyes (the rules moved the Keeper off then).
        const near = closeCatch(run, e) && t < HAMMER.squeeze;
        const raise = smoothstep(HAMMER.reach, HAMMER.caught - 8, t);
        const fx = Math.sin(group.rotation.y), fz = Math.cos(group.rotation.y);
        palm.set(group.position.x + fx * 2.1 - fz * .9, group.position.y + 3.45, group.position.z + fz * 2.1 + fx * .9);
        if (near && hammer?.node) hammer.node.localToWorld(palm.copy(hammer.head));
        // The hand reaches and closes round the hammer head as it arrives; he squeezes until it bursts, a tremor in it.
        if (raise > 0) {
          catchHand(palm, raise);
          const close = smoothstep(HAMMER.caught - 10, HAMMER.caught, t) * .6 + smoothstep(HAMMER.squeeze, HAMMER.burst, t) * .35;
          const shake = smoothstep(HAMMER.squeeze, HAMMER.burst, t) * (1 - smoothstep(HAMMER.burst, HAMMER.burst + 4, t)) * .05 * Math.sin(t * 2.3);
          for (const { bone, rest } of fingers) {
            bone.quaternion.copy(rest);
            bone.rotateZ(close + shake);
          }
          group.updateMatrixWorld(true);
        }
      }
      if (caught) {
        const far = hammerFilm && !(closeCatch(run, e) && t < HAMMER.squeeze);
        // From afar the Keeper hurls the hammer: it flies to the claw and stays in it until the burst (near: from the cut).
        caught.visible = far && t >= HAMMER.release && t < HAMMER.burst;
        if (hammerFilm && !far) {
          if (t < HAMMER.burst) crushed = false;
          else if (!crushed && dt > 0) {
            crushed = true;
            bones.RightHandMiddle1.getWorldPosition(spot);
            effects?.sparks(spot.x, spot.y, spot.z, 30, [2.8, .55, .1], 6);
            effects?.dust(spot.x, spot.y, spot.z, 14, 2.3, .5, [.16, .10, .12]);
          }
        }
        if (caught.visible) {
          const fly = smoothstep(HAMMER.release, HAMMER.caught, t), palm = bones.RightHandMiddle1.getWorldPosition(spot);
          if (hammer.node) hammer.node.localToWorld(start.copy(hammer.head));
          else start.set(run.hero.x, run.hero.y + 2.3, run.hero.z);
          caught.position.lerpVectors(start, palm, fly);
          caught.position.y += Math.sin(fly * Math.PI) * 1.6;
          const scale = caughtScale * (1 - .25 * smoothstep(HAMMER.squeeze, HAMMER.burst, t));
          caught.scale.setScalar(scale);
          target.set(run.hero.x, run.hero.y + .8, run.hero.z).sub(palm).normalize();
          target.y = Math.min(-.35, target.y); target.normalize();
          if (target.lengthSq() < .1) target.set(0, -1, 0);
          caught.quaternion.setFromUnitVectors(hammer.axis, target.negate());
          caught.position.sub(flow.copy(hammer.head).multiplyScalar(scale).applyQuaternion(caught.quaternion));
          cooling.value = smoothstep(HAMMER.squeeze, HAMMER.burst, t);
        }
        if (hammerFilm && far) {
          if (t < HAMMER.burst) crushed = false;
          else if (!crushed && dt > 0) {
            crushed = true;
            bones.RightHandMiddle1.getWorldPosition(spot);
            effects?.sparks(spot.x, spot.y, spot.z, 30, [2.8, .55, .1], 6);
            effects?.dust(spot.x, spot.y, spot.z, 14, 2.3, .5, [.16, .10, .12]);
          }
        }
      }
      // The fire he takes runs into him: from the Keeper to his hand and his ribs; in the hammer's film from the burst in
      // his hand up the arm (then the arc rises from the hand to the shoulder).
      // In the spear's film from the break in his hand into his mouth and down to the ribs.
      // In the Dawn's film the Dawn itself: from the Keeper's raised hand in an arc into the King's open ribs.
      const film = !!taking, age = film ? t - (spearFilm ? SPEAR.snap : dawnFilm ? DAWN.fly : flameFilm ? FLAME.river : HAMMER.burst) : run.story.lossAt == null ? Infinity : run.tick - run.story.lossAt;
      const span = dawnFilm ? DAWN.shut - DAWN.fly + 4 : flameFilm ? FLAME.drunk - FLAME.river : 68;
      ribbon.visible = run.level === 'vigil' && age >= 0 && age < span;
      // The rose night: one slow swell while it pours into him, weaker with reduced motion; never a flicker.
      // ... and at the shut it falls dark within .2 s, his crown alone.
      const rose = dawnFilm ? swell(DAWN.open + 8, DAWN.rose + 12, DAWN.shut - 2, DAWN.shut + 10, t) * (viewState.calm ? .5 : 1) : 0;
      uniforms.uRoseIn.value = dawnFilm ? swell(DAWN.open, DAWN.open + 12, DAWN.shut - 2, DAWN.shut + 10, t) : 0;
      if (rose > 0) { bones.Spine2.getWorldPosition(core); shared.uRose.value.set(core.x, core.y, core.z, 1.25 * rose); roseOn = true; }
      else if (roseOn) { shared.uRose.value.w = 0; roseOn = false; }
      if (ribbon.visible) {
        bones.RightHand.getWorldPosition(palm);
        bones.Spine2.getWorldPosition(core);
        start.set(run.hero.x, run.hero.y + 1.35, run.hero.z);
        if (hammerFilm || flameFilm) { start.copy(palm); bones.RightArm.getWorldPosition(palm); }
        if (spearFilm) { start.copy(palm); bones.Head.getWorldPosition(palm); }
        if (dawnFilm) {
          const h = run.hero, fx = e.x - h.x, fz = e.z - h.z, d = Math.hypot(fx, fz) || 1;
          start.set(h.x + fx / d * .45, h.y + 1.75, h.z + fz / d * .45);
          palm.lerpVectors(start, core, .7).y += .6;
        }
        const head = dawnFilm ? smoothstep(0, DAWN.hope - DAWN.fly, age) : flameFilm ? smoothstep(0, FLAME.snap - FLAME.river, age) : smoothstep(0, 40, age);
        // (The Dawn's arc stands whole from his hand to the ribs through the pour, and only goes into him at the shut.)
        const tail = dawnFilm ? smoothstep(DAWN.shut - DAWN.fly - 12, span - 2, age) : flameFilm ? smoothstep(FLAME.drink - FLAME.river, span, age) : smoothstep(24, 68, age);
        ribbonSide.copy(palm).sub(start).cross(up).normalize();
        if (ribbonSide.lengthSq() < .1) ribbonSide.set(1, 0, 0);
        ribbonUp.copy(ribbonSide).cross(target.copy(palm).sub(start).normalize()).normalize();
        if (ribbonUp.lengthSq() < .1) ribbonUp.set(0, 1, 0);
        for (let i = 0; i <= RIBBON; i++) {
          const f = tail + (head - tail) * i / RIBBON;
          if (f < .70) {
            const q = f / .70;
            ribbonPoint.lerpVectors(start, palm, q);
            ribbonPoint.y += Math.sin(q * Math.PI) * (dawnFilm ? .45 : 1.65);
          } else ribbonPoint.lerpVectors(palm, core, (f - .70) / .30);
          const pulse = .75 + .25 * Math.sin(f * 43 - age * .45);
          const width = (.045 + .15 * Math.sin(Math.PI * i / RIBBON)) * pulse * (dawnFilm ? 2.8 : 1);      // (the Dawn reads from the wide)
          ribbonPoint.addScaledVector(ribbonSide, .10 * Math.sin(f * 21 - age * .32)).addScaledVector(ribbonUp, .07 * Math.cos(f * 30 - age * .40));
          const lit = dawnFilm ? .7 + .9 * f * f : 1;
          const red = (dawnFilm ? 2.2 : 2.1) * lit, green = dawnFilm ? .95 * lit : mix(1.35, .32, smoothstep(.65, 1, f)), blue = dawnFilm ? mix(1.3, .9, f) * lit : mix(.20, .025, smoothstep(.65, 1, f));
          for (let j = 0; j < SIDES; j++) {
            const a = j / SIDES * TAU, n = (i * SIDES + j) * 3;
            flow.copy(ribbonPoint).addScaledVector(ribbonSide, Math.cos(a) * width).addScaledVector(ribbonUp, Math.sin(a) * width);
            flow.toArray(ribbonAt, n);
            ribbonColor[n] = red; ribbonColor[n + 1] = green; ribbonColor[n + 2] = blue;
          }
        }
        ribbonGeometry.attributes.position.needsUpdate = ribbonGeometry.attributes.color.needsUpdate = true;
        ribbon.material.uniforms.uFade.value = swell(0, 8, span - 16, span, age);      // (each film's own span)
      }
      const sin = Math.sin(group.rotation.y + turn), cos = Math.cos(group.rotation.y + turn), { array } = flames.at;
      const solid = 1 - uniforms.uGone.value * .55;
      // While his mask cracks (the ending's card 11) his fire sinks to a third: the dark holds, the crack reads.
      const hush = run.stepName === 'fall' ? 1 - .93 * kingCrack(run.stepTick).sink : 1;
      flames.mesh.visible = true;
      const taken = (run.level === 'vigil' ? Number(!run.story.powers.hammer) + Number(!run.story.powers.spear) + Number(!run.story.powers.dawn) + Number(!run.story.powers.fire) : 4)
        - (taking && t < (TAKINGS[taking] ?? HAMMER).drunk - 20 ? 1 : 0);
      for (let i = 0; i < FLAMES.length; i++) {
        const [bone, , , , size, by] = FLAMES[i];
        spot.copy(seats[i]).applyMatrix4(bones[bone].matrixWorld);
        // His crown (the three flames on his head) grows with every fire he has taken.
        const crown = run.level === 'vigil' && i >= 4 && i <= 6 ? taken : 0;
        const power = by === 'heart' ? i < taken ? Math.min(1.7, lit.heart) : 0 : crown ? Math.max(lit[by], .28 * crown) * (1 + .16 * crown) : lit[by];
        array[i * 4] = spot.x;
        array[i * 4 + 1] = spot.y;
        array[i * 4 + 2] = spot.z;
        array[i * 4 + 3] = power < .04 ? 0 : size * Math.sqrt(power * hush) * solid;
      }
      flames.at.needsUpdate = true;
      flames.lean.set(-(e.x - e.px) * 5, 0, -(e.z - e.pz) * 5);
      claws.update(bones, trail && dt > 0, dt, camera ? eye.copy(camera.position) : eye, HANDS[move]);

      // The powers, each by the marks of its own cast.
      wave.mesh.visible = false;
      if (whirl && (state === 'tell' && k > WHIRL || state !== 'tell' && after < .28)) {
        const mark = run.marks.find(m => m.enemyId === e.id && m.low), h = run.hero;
        const reach = spec.sweep.reach, x = mark?.x ?? e.x, z = mark?.z ?? e.z;
        const meet = clamp((Math.hypot(h.x - x, h.z - z) - .35) / reach, .02, 1), out = clamp((k - WHIRL) / (1 - WHIRL - 8 / e.stateTicks), 0, 1);
        if (state === 'tell') blowEnd = reach * mix(.08, meet, out);
        const radius = state === 'tell' ? blowEnd : Math.min(reach + 2, Math.max(blowEnd, reach * .4) + after * 26);
        wave.mesh.visible = true;
        wave.mesh.position.set(x, (ground(x, z) ?? group.position.y) - .04, z);
        wave.uniforms.uRadius.value = radius;
        wave.uniforms.uPower.value = state === 'tell' ? smoothstep(0, .15, out) : 1 - after / .28;
      }
      const ticks = state === 'tell' ? t - e.stateTicks : t;
      breath.mesh.visible = move === 'breath' && blow && ticks > -4 && ticks < 40;
      if (breath.mesh.visible) {
        breath.mesh.position.copy(group.position);
        breath.mesh.rotation.y = Math.atan2(e.fx, e.fz);
        breath.uniforms.uAge.value = (ticks + 4) / 44;
        breath.uniforms.uReach.value = spec.breath.reach;
        breath.uniforms.uHalf.value = spec.breath.arc * Math.PI / 360;
      }
      columns.mesh.visible = false;
      for (let i = 0; i < COLUMNS; i++) {
        const age = columns.at.array[i * 4 + 3];
        if (age >= 1) continue;
        columns.at.array[i * 4 + 3] = age + dt / .85;
        columns.mesh.visible = true;
        columns.at.needsUpdate = true;
      }
      for (const one of scorches) one.update(dt);

      uniforms.uCore.value.copy(seats[0]).applyMatrix4(bones.Spine2.matrixWorld);
      spot.copy(uniforms.uCore.value);
      shadowGlow.x = spot.x + sin * .8; shadowGlow.y = Math.max(group.position.y + 1.2, spot.y - .6); shadowGlow.z = spot.z + cos * .8;
      shadowGlow.smoky = smoky;
      shadowGlow.power = Math.min(3, heat * .75 + lit.rage * .5 + (breath.mesh.visible ? 1.6 : 0)) * solid;
    },
    /** What the game says happened. */
    event(e, run) {
      if (e.type === 'strike' && e.enemyType === 'shadow') {
        if (e.move === 'crush') burn(e.x, e.z, 3.3, 1.6);
        else if (e.move === 'leap') burn(e.x, e.z, 5.6, 2.1);
        else if (e.move === 'last') burn(e.x, e.z, 7, 2.4);
        else if (e.move === 'pillars') {
          const { array } = columns.at, slot = struck = ((struck ?? -1) + 1) % COLUMNS;
          array.set([e.x, (ground(e.x, e.z) ?? run.hero.y) - .1, e.z, 0], slot * 4);
          burn(e.x, e.z, 2.3, 1.1);
        }
      } else if (run.level === 'vigil' && e.enemyType === 'colossus') return;
      else if (e.type === 'roar') burn(e.x, e.z, 11, 2.6);
      else if (e.type === 'slain') burn(e.x, e.z, 13, 3);
      else if (e.type === 'rise') burn(e.x, e.z, 5, 3.4);
    }
  };
}
