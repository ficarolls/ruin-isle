// The forest's light (isle-wood): under the roof the hour is bent, and the warm lights near the eye.
import * as THREE from 'three';
import { shared } from '../../../light.js';
import { EMBER, FLOOR, GLADE, land } from '../../../../levels/isle/forest/land.js';
import { RIDDLE } from '../../../../levels/isle/forest/toys.js';
import { TORCHES, points } from '../../../../levels/isle/forest/antler.js';
import { sample } from '../../../../levels/isle/forest/antlerPath.js';

// The air under the roof (concept 06): what is near keeps its warm colour, the middle goes teal, the far pale teal;
// darkness is a colour here, never black. Looking toward the sun the air turns gold, as if lit through the crowns.
const AIR = {
  horizonAway: [.10, .36, .34], horizonSun: [.20, .42, .34], horizonCurve: [.55, 1, 5],
  middleAway: [.05, .22, .22], middleSun: [.09, .27, .24], skyTop: [.03, .13, .14], skyHeights: [0, .3, .2, .9],
  airDensity: [.022, 2.4, .9, 1], airHeight: [1, 0, 70, 0], airRay: [0, 1, 0, 0],
  // No crimson band of the open sky's sunset in the air under the roof.
  sunsetBands: 0,
  // Soft, bluish shadow edges under the roof.
  shadowRadius: 3.5
};

/** Where the roof begins: the gate at the way in. East of GATE_OPEN the morning is open; by GATE_SHUT it is teal. */
const GATE_OPEN = -76, GATE_SHUT = -100;
const blend = (a, b, k) => Array.isArray(a) ? a.map((v, i) => v + (b[i] - v) * k) : a + (b - a) * k;

/** Under the roof the hour is bent: the sky's light comes down teal and dim, the sun through the holes amber, the air
 *  between the trunks teal in three planes; at the way in it bends little by little, from the open morning to the teal
 *  within ten steps of the gate. Shadow sides lean blue. */
export function bend(run, hour) {
  if (run.part !== 'forest' || !hour) return null;
  const h = run.hero;
  if (h.y > 50) return null;
  // The glade (the arena): its own open light: the sky of the hour, a long warm light low from the sea through the gap,
  // the air clear: light ground before the dark wall of trunks.
  if (Math.hypot(h.x - GLADE.x, h.z - GLADE.z) < GLADE.r - 4) return hour.sun?.[1] < .02 ? null : {
    sunlight: [hour.sunlight[0] * 1.25, hour.sunlight[1] * 1.02, hour.sunlight[2] * .72],
    skylight: [hour.skylight[0] * .9, hour.skylight[1] * .95, hour.skylight[2] * 1.05],
    bounce: [.30, .25, .16], sunBands: [-.05, .12, .35, .7], shadowRadius: 2.5
  };
  const night = hour.sun?.[1] < .02;
  const k = Math.min(1, Math.max(0, (GATE_OPEN - h.x) / (GATE_OPEN - GATE_SHUT)));
  if (k <= 0) return null;
  const under = {
    skylight: night ? [hour.skylight[0] * .8, hour.skylight[1] * .9, hour.skylight[2] * .9] : [.16, .25, .30],
    bounce: night ? hour.bounce : [.15, .12, .08],
    sunlight: night ? hour.sunlight : [hour.sunlight[0] * 1.1, hour.sunlight[1] * .9, hour.sunlight[2] * .5],
    ...(night ? { airDensity: [hour.airDensity[0] * 1.6, hour.airDensity[1], hour.airDensity[2], hour.airDensity[3]] } : AIR)
  };
  if (k >= 1) return under;
  // Ten steps of the gate: every number of the hour moves toward the roof's (a step of the patch, held by its value).
  const patch = {};
  for (const [key, v] of Object.entries(under)) patch[key] = hour[key] === undefined ? v : blend(hour[key], v, Math.round(k * 8) / 8);
  return patch;
}

/** The warm lights near the eye: the riddle's torch, the burning tree, the torches and bowl on his back. */
export function lights(run) {
  if (run.part !== 'forest') return null;
  const s = run.story, out = [
    { x: RIDDLE.torch.x, y: RIDDLE.torch.y + 1.1, z: RIDDLE.torch.z, r: 9, strength: 1.6 },
    { x: EMBER.x, y: FLOOR + 8, z: EMBER.z, r: 18, strength: 2.6 }
  ];
  // The way in's first lamps throw warm pools on the path while one is near them.
  if (run.hero.x > -112) for (const side of [-1, 1]) out.push({ x: -88, y: FLOOR + 1, z: -215.5 + side * 2.4, r: 6, strength: .9 });
  if (s?.board) {
    const st = s.antler, sm = sample(st.clip, Math.max(0, (run.tick - st.since) / 60)), pts = points(st, sm);
    TORCHES.forEach((k, i) => { if (s.torches[i]) out.push({ x: pts.torches[k].x, y: pts.torches[k].y + .4, z: pts.torches[k].z, r: 10, strength: 1.4 }); });
    if (run.lit?.includes('forest')) out.push({ x: pts.bowl.x, y: pts.bowl.y + 1, z: pts.bowl.z, r: 20, strength: 2.8 });
  }
  return out;
}

// Shafts of sun through the holes in the roof (06): soft gold columns slanting down to the moss, one draw of cards that
// turn about their own slant to face the eye, fading where they meet the ground and the roof and near the eye.
const SLANT = new THREE.Vector3(.36, -1, .28).normalize();
const SHAFTS = [[-118, -216, 3.2], [-127, -209, 2.4], [-134, -199, 3.6], [-146, -207, 2.6], [-153, -196, 3], [-139, -222, 3.4],
  [-110, -227, 2.8], [-161, -213, 3.8], [-171, -204, 2.6], [-176, -190, 3.2], [-150, -250, 4], [-161, -262, 3.4],
  [-131, -240, 3], [-96, -216, 2.6], [-186, -214, 3.6], [-166, -180, 3], [-101, -213, 2.2], [-105, -221, 2.8], [-93, -219, 1.8]];

export function makeShafts() {
  const card = new THREE.PlaneGeometry(2, 1).translate(0, .5, 0);
  const geometry = new THREE.InstancedBufferGeometry();
  geometry.setIndex(card.index);
  geometry.setAttribute('position', card.attributes.position);
  const foot = new Float32Array(SHAFTS.length * 4);
  SHAFTS.forEach(([x, z, w], i) => foot.set([x, (land(x, z) ?? FLOOR) - .5, z, w], i * 4));
  geometry.setAttribute('aFoot', new THREE.InstancedBufferAttribute(foot, 4));
  geometry.instanceCount = SHAFTS.length;
  const material = new THREE.ShaderMaterial({
    uniforms: { uTime: shared.uTime, uAsh: shared.uAsh, uSlant: { value: SLANT } },
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    vertexShader: /* glsl */`
attribute vec4 aFoot;
uniform vec3 uSlant;
varying vec2 vCard;
varying float vNear, vSeed;
void main() {
  vCard = position.xy;
  vSeed = aFoot.x * .37 + aFoot.z * .21;
  vec3 at = aFoot.xyz - uSlant * (position.y * 34.);
  vec3 across = normalize(cross(uSlant, cameraPosition - at));
  at += across * position.x * aFoot.w * mix(1.25, .7, position.y);
  vNear = length(cameraPosition - at);
  gl_Position = projectionMatrix * viewMatrix * vec4(at, 1.);
}`,
    fragmentShader: /* glsl */`
uniform float uTime;
uniform vec4 uAsh;
varying vec2 vCard;
varying float vNear, vSeed;
float h1(float n) { return fract(sin(n) * 43758.5453); }
float n1(float x) { float i = floor(x), f = fract(x); return mix(h1(i), h1(i + 1.), f * f * (3. - 2. * f)); }
void main() {
  float x = abs(vCard.x), y = vCard.y;
  float body = (1. - smoothstep(.1, 1., x)) * smoothstep(0., .22, y) * (1. - smoothstep(.55, 1., y));
  float streak = .55 + .45 * n1(vCard.x * 4. + vSeed + uTime * .04);
  float a = body * streak * smoothstep(9., 26., vNear) * .13;
  vec3 c = mix(vec3(1.0, .74, .36), vec3(.78, .80, .74), clamp(uAsh.x, 0., 1.));
  gl_FragColor = vec4(c * a, 1.);
}`
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = 'forest-shafts';
  mesh.frustumCulled = false;
  mesh.renderOrder = 6;
  return mesh;
}

/**
 * The burning tree's column (the plan of rooms): a warm pillar of light and sparks over the tree, up through the roof,
 * so from the hall, the bank and the decks one sees where the fire is. Gold, the sacred fire's colour, never orange.
 * Two draws, both additive: the pillar (one card turned to the eye about the upright) and its sparks (points that rise
 * and come round again). `uOn` (0..1) lets it fade when the flame is taken.
 */
export function makeFireColumn() {
  const base = FLOOR + 6, high = 64, on = { value: 1 };
  const group = new THREE.Group();
  group.name = 'forest-fire-column';
  const card = new THREE.PlaneGeometry(2, 1, 1, 8).translate(0, .5, 0);
  const pillar = new THREE.Mesh(card, new THREE.ShaderMaterial({
    uniforms: { uTime: shared.uTime, uAsh: shared.uAsh, uOn: on, uFoot: { value: new THREE.Vector3(EMBER.x, base, EMBER.z) } },
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    vertexShader: /* glsl */`
uniform vec3 uFoot;
varying vec2 vCard;
varying float vNear;
void main() {
  vCard = position.xy;
  vec3 at = uFoot + vec3(0., position.y * ${high.toFixed(1)}, 0.);
  vec3 to = cameraPosition - at; to.y = 0.;
  vec3 across = normalize(vec3(-to.z, 0., to.x) + 1e-5);
  at += across * position.x * mix(3.4, 6.5, position.y);
  vNear = length(cameraPosition - at);
  gl_Position = projectionMatrix * viewMatrix * vec4(at, 1.);
}`,
    fragmentShader: /* glsl */`
uniform float uTime, uOn;
uniform vec4 uAsh;
varying vec2 vCard;
varying float vNear;
float h1(float n) { return fract(sin(n) * 43758.5453); }
float n1(float x) { float i = floor(x), f = fract(x); return mix(h1(i), h1(i + 1.), f * f * (3. - 2. * f)); }
void main() {
  float x = abs(vCard.x), y = vCard.y;
  float core = 1. - smoothstep(0., 1., x);
  core *= core;
  float rise = .6 + .4 * n1(y * 9. - uTime * 1.6 + vCard.x * 2.) * n1(y * 3.1 - uTime * .7 + 5.);
  float a = core * rise * smoothstep(0., .08, y) * (1. - smoothstep(.45, 1., y)) * smoothstep(6., 22., vNear) * .5 * uOn;
  vec3 c = mix(vec3(1.0, .80, .38), vec3(1.0, .93, .66), core * (1. - y));
  gl_FragColor = vec4(c * a * (1. - .5 * clamp(uAsh.x, 0., 1.)), 1.);
}`
  }));
  pillar.frustumCulled = false;
  pillar.renderOrder = 6;
  pillar.name = 'forest-fire-pillar';
  group.add(pillar);
  // Sparks: each has its own place round the axis, speed and start; they rise the column's height and begin again.
  const COUNT = 90, seed = new Float32Array(COUNT * 4);
  for (let i = 0; i < COUNT; i++) {
    const h = n => { const v = Math.sin((i + 1) * 12.9898 + n * 78.233) * 43758.5453; return v - Math.floor(v); };
    seed.set([h(1) * 6.283, .6 + h(2) * 2.6, h(3), .5 + h(4) * .5], i * 4);
  }
  const dots = new THREE.BufferGeometry();
  dots.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(COUNT * 3), 3));
  dots.setAttribute('aSeed', new THREE.Float32BufferAttribute(seed, 4));
  const sparks = new THREE.Points(dots, new THREE.ShaderMaterial({
    uniforms: { uTime: shared.uTime, uOn: on, uFoot: { value: new THREE.Vector3(EMBER.x, base - 2, EMBER.z) }, uScale: { value: 600 } },
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */`
attribute vec4 aSeed;
uniform vec3 uFoot;
uniform float uTime, uScale;
varying float vLife;
void main() {
  float t = fract(uTime * .045 * aSeed.w + aSeed.z);
  vLife = t;
  float r = aSeed.y * (1. + t * 1.6), a = aSeed.x + uTime * .3 * (aSeed.w - .7) + t * 3.;
  vec3 at = uFoot + vec3(cos(a) * r, t * ${(high * .8).toFixed(1)}, sin(a) * r);
  vec4 view = viewMatrix * vec4(at, 1.);
  gl_PointSize = clamp(uScale * .16 / -view.z, 1.5, 7.);
  gl_Position = projectionMatrix * view;
}`,
    fragmentShader: /* glsl */`
uniform float uOn;
varying float vLife;
void main() {
  vec2 p = gl_PointCoord - .5;
  float a = (1. - smoothstep(.15, .5, length(p))) * smoothstep(0., .08, vLife) * (1. - smoothstep(.6, 1., vLife)) * uOn;
  gl_FragColor = vec4(vec3(1.0, .82, .42) * a * 1.4, 1.);
}`
  }));
  sparks.frustumCulled = false;
  sparks.renderOrder = 6;
  sparks.name = 'forest-fire-sparks';
  group.add(sparks);
  group.userData.on = on;
  return group;
}
