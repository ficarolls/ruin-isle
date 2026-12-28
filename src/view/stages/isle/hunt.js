// The hunt's picture (isle-hunt): the King's own right hand, huge, out of the eye of the storm, where the rules hold it
// (src/hunt.js, run.hunt). Four draws: the hand (public/hand.glb, cut from the prologue's King by tools/hand.mjs, its
// fingers posed here), the sleeve of smoke from its forearm up into the eye, the embers that drift up in it, and the
// shadow of the palm on the ground, which grows and darkens as it comes down (where it will land). Its fingers open wide
// and their embers flare on a reach (when); the Ward's burn and a snag throw it back with its embers dimmed (why it let
// go). Only the King burns orange: his embers in the cracks; the smoke is black, never violet (that is the sickness).
import * as THREE from 'three';
import { HUNT } from '../../../levels/isle/hearth/village.js';
import { HOURS } from './mood.js';
import { AIR, NOISE } from '../../light.js';
import { summit } from '../../../levels/isle/far/index.js';

// The eye of the storm over the temple (far/index.js makeStorm: its disc at 270 m, 90 m north of the peak).
const EYE = new THREE.Vector3((summit.bounds.x0 + summit.bounds.x1) / 2, 266, (summit.bounds.z0 + summit.bounds.z1) / 2 - 90);
// The light while it hunts comes from the eye: from the Hearth (0, -180) up to it, north and high.
const FROM_EYE = new THREE.Vector3(EYE.x, EYE.y - 2, EYE.z + 180).normalize();
/**
 * Noon gone dark while the hand hunts: the night's sky with no friendly moon (night.y 0; the bitten moon in the storm's
 * eye stays), a cold dim light from the eye itself. `unbent`: no part bends it (make.js hourOf: the forest's roof would
 * light it as a day). It falls in 3 s (`blend`, view.js), before the hand's first reach.
 */
const DARK = { ...HOURS[4], stormEye: 1, unbent: true, blend: 3, sun: FROM_EYE.toArray(), sunlight: [.2, .23, .32], skylight: [.11, .12, .16],
  bounce: [.06, .07, .1], night: [1, 0, 1, 0] };
const TAU = Math.PI * 2;
// The hand is drawn 13 m from wrist to fingertip (hand.glb is 17): near, at its blow, it must fit into the picture.
const SIZE = 13 / 17;
// What flies from under the palm: the field's snow and the dark earth under it.
const SNOW = [.82, .85, .92], EARTH = [.22, .17, .13];
const clamp01 = x => Math.max(0, Math.min(1, x));
const smooth = (a, b, x) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };

// ---------------------------------------------------------------- the poses
// Turns (radians) from the King's own hand at rest (half open): each finger's three joints bend toward the palm
// (`curl`), its first joint fans out across it (`spread`, by SPREAD per finger), the thumb its own way.
const POSES = {
  open: { curl: [-.32, -.06, .34], spread: 1.5, thumb: [-.35, -.25, -.15], thumbOut: .55 },
  claws: { curl: [.42, .78, .72], spread: .55, thumb: [.25, .45, .4], thumbOut: .1 },
  fist: { curl: [1.45, 1.75, 1.25], spread: -.15, thumb: [.75, .75, .7], thumbOut: -.55 }
};
const SPREAD = { Index: .2, Middle: .04, Ring: -.11, Pinky: -.26 };
const FINGERS = ['Index', 'Middle', 'Ring', 'Pinky'];

// ---------------------------------------------------------------- the hand's skin
const HAND_HEAD = /* glsl */`
uniform float uHeat, uFlare, uGone;
varying vec3 vHand; varying float vTip;`;
// Never black: what of it comes within a few metres of the eye thins away (a dither, as the great foes' see-through),
// and what stands between the eye and him is seen through (toon see, its own uSee: his middle, w how much).
// The rest point of the skin (the hand's own metres: wrist at 0, fingers along +z): the smoke and the seams keep to
// the hand however it moves.
const HAND_VERTEX = 'vHand = position; vTip = aTip;';
const HAND_ALBEDO = /* glsl */`
if (hash1(floor(gl_FragCoord.xy) + 7.) > smoothstep(3., 9., length(vAt - cameraPosition))) discard;
vec3 ink = diffuseColor.rgb, q = vHand * .45;
float smoke = vnoise(q.xz * 1.5 + vec2(q.y * 1.7, -uTime * .5)) * .62 + vnoise(q.xy * 4.2 + vec2(q.z * 3.1, -uTime * .9)) * .38;
// The forearm goes into the sleeve: eaten from the elbow toward the wrist, and all of it when it goes.
float eaten = smoothstep(-2., -8., vHand.z) * 1.05 + uGone * 1.15;
float wisp = smoke * .6 + vnoise(vHand.xy * 1.7 + vec2(vHand.z * .9, -uTime * .8)) * .4;
if (wisp < eaten - .04) discard;
// The King's painted skin: black, its embers where the paint is hot (ember has no blue in it).
float hot = smoothstep(.30, .62, ink.r - ink.b);
diffuseColor.rgb = ink * vec3(.19, .18, .2) + .004;
float beat = .8 + .2 * sin(uTime * 1.9 + vHand.z * .35) * vnoise(q.xy * 2. - uTime * .4);
vec3 ember = mix(vec3(1.5, .20, .02), vec3(2.6, 1.05, .22), smoothstep(.35, 1.4, uHeat * beat * (1. + uFlare)));
glow += ember * hot * uHeat * beat * (1. + uFlare * 1.4) * mix(.1, 1., smoothstep(-4., 0., vHand.z));
// Seams that crawl slowly over it, brighter as it wants: it is all fire under the skin.
float seam = abs(vnoise(q.xy * 1.9 + vec2(q.z * 1.6, uTime * .05)) - .5) + abs(vnoise(q.zy * 2.7 - uTime * .04) - .5) * .5;
float crack = smoothstep(.05, .008, seam);
glow += vec3(2.1, .42, .05) * crack * uHeat * (.22 + uFlare * .9) * beat;
// The fingertips: the claws' embers in their cracks, a dull heat at rest, the warning when they flare.
float claw = vTip * vTip * vTip;
glow += vec3(2.6, .95, .18) * claw * uHeat * beat * (crack * (.35 + uFlare * 2.2) + (smoothstep(.12, .03, seam) * .25 + .05) * (.08 + uFlare * 1.9));
// Where the smoke eats it, its edge burns.
glow += vec3(2.4, .66, .10) * smoothstep(.05, .0, wisp - eaten + .04) * smoothstep(.15, .4, eaten) * (.03 + uGone) * uHeat;`;
const HAND_AFTER = /* glsl */`
outgoingLight = (outgoingLight - glow) * .55 + glow;
// A thin grey edge from the storm keeps the black shape apart from the night.
float edge = 1. - abs(dot(n, v));
outgoingLight += vec3(.075, .075, .085) * pow(edge, 2.4);`;

// ---------------------------------------------------------------- the sleeve and its embers
// A curve from the forearm up to the eye (uP0..uP3, a cubic Bezier), drawn as ribbons that face the eye.
const CURVE = /* glsl */`
uniform vec3 uP0, uP1, uP2, uP3;
vec3 bez(float t) { float s = 1. - t; return s * s * s * uP0 + 3. * s * s * t * uP1 + 3. * s * t * t * uP2 + t * t * t * uP3; }
vec3 bezD(float t) { float s = 1. - t; return normalize(3. * s * s * (uP1 - uP0) + 6. * s * t * (uP2 - uP1) + 3. * t * t * (uP3 - uP2)); }
// Its half width: full over the forearm, thinner toward the sky.
float wide(float t) { return mix(5., 1.6, pow(t, .45)) * (1. + .3 * (1. - smoothstep(.0, .18, t))); }`;
const SLEEVE_VERTEX = /* glsl */`
attribute vec3 aAlong; varying vec3 vAt; varying vec2 vUv; varying float vLayer;
uniform float uTime;
${CURVE}
void main() {
  float t = aAlong.x, side = aAlong.y, layer = aAlong.z;
  vec3 c = bez(t), d = bezD(t);
  // Each layer meanders on its own, slowly, like smoke that holds together.
  c += vec3(sin(t * 23. - uTime * .7 + layer * 2.1), 0., cos(t * 19. - uTime * .6 + layer * 1.3)) * wide(t) * .25 * smoothstep(.0, .1, t);
  // Over the wrist it stands before the arm (toward the eye), so the forearm's end is always inside the smoke.
  c += normalize(cameraPosition - c) * wide(t) * .5 * (1. - smoothstep(.0, .12, t));
  vec3 across = normalize(cross(d, normalize(cameraPosition - c)));
  vAt = c + across * side * wide(t) * (1. + layer * .35);
  vUv = vec2(side, t); vLayer = layer;
  gl_Position = projectionMatrix * viewMatrix * vec4(vAt, 1.);
}`;
const SLEEVE_FRAGMENT = /* glsl */`
varying vec3 vAt; varying vec2 vUv; varying float vLayer;
uniform float uTime, uHeat, uGone;
${NOISE}${AIR}
void main() {
  float x = vUv.x, t = vUv.y;
  // Smoke that climbs: billows along it, torn at its edges.
  vec2 p = vec2(x * 1.6 + vLayer * 3.7, t * 150. - uTime * 1.1);
  float s = fbm(p * vec2(1., .5)) + (vnoise(p * vec2(2.6, 1.4) + 9.) - .5) * .4;
  float base = 1. - smoothstep(.0, .15, t);
  // Its edge torn in the world's own noise too, so seen from near (the ribbon's few metres filling the picture) it
  // never shows a straight line.
  float torn = vnoise(vAt.xy * .35 + vAt.zx * .27 - uTime * .2) - .5;
  float body = (1. - smoothstep(mix(.25, .45, base), 1., abs(x) + (s - .5) * .9 + torn * .7)) * (1. - smoothstep(.55, 1., abs(x) - torn * .3));
  // It grows out of the forearm and goes into the storm; the outer layers are thinner.
  float a = body * smoothstep(.0, .004, t + (s - .5) * .004) * (1. - smoothstep(.85, 1., t)) * mix(1., .45, vLayer * .5) * mix(smoothstep(.25, .5, s + .25), smoothstep(.1, .35, s + .2), base);
  a *= 1. - uGone;
  // Passing close over the eye it thins away: a few metres of ribbon filling the picture would read as a flat sheet.
  a *= smoothstep(3., 12., distance(cameraPosition, vAt));
  // Black smoke: its billows' tops grey in the storm's light so it stands out of the night, its heart lit by the
  // embers inside, near the hand.
  float lit = smoothstep(.45, .9, s) * (.35 + .65 * (1. - abs(x)));
  vec3 c = vec3(.014, .013, .014) + vec3(.16, .16, .17) * lit;
  // Its heart glows only in thin veins near the hand, as the King's cracks do.
  float vein = smoothstep(.04, .0, abs(vnoise(p * vec2(1.3, .35) + 5.) - .5)) * (1. - abs(x));
  vein *= smoothstep(.45, .75, vnoise(p * vec2(.8, .25) + 11.));               // broken: sparks, not threads
  c += vec3(1.5, .36, .04) * vein * (1. - smoothstep(.0, .1, t)) * uHeat * .55;
  c = mix(c, air(c, vAt), .85);
  gl_FragColor = vec4(c * a, a);
}`;
const EMBER_VERTEX = /* glsl */`
attribute vec4 aSeed; varying float vLight;
uniform float uTime, uPx, uHeat, uFlare;
${CURVE}
void main() {
  // Each ember rises along the sleeve and burns out; most of them near the hand, where they are seen.
  float life = fract(aSeed.x + uTime * (.05 + .05 * aSeed.y)), t = life * life * .32;
  vec3 c = bez(t), d = bezD(t), side = normalize(cross(d, vec3(0., 1., 0.)) + vec3(1e-4)), up = cross(side, d);
  float a = aSeed.z * TAU + uTime * (.3 + aSeed.w * .4), r = wide(t) * (.25 + .6 * aSeed.w);
  vec3 at = c + (side * cos(a) + up * sin(a)) * r;
  vec4 view = viewMatrix * vec4(at, 1.);
  vLight = smoothstep(.0, .08, life) * (1. - smoothstep(.55, 1., life)) * uHeat * (.6 + uFlare * 1.2) * (.5 + .5 * sin(uTime * 7. + aSeed.z * 40.));
  gl_PointSize = clamp((.22 + .3 * aSeed.y) * uPx / -view.z, 1., 24.);
  gl_Position = projectionMatrix * view;
}`.replace('void main', 'const float TAU = 6.2831853;\nvoid main');
const EMBER_FRAGMENT = /* glsl */`
varying float vLight;
void main() {
  float r = length(gl_PointCoord - .5) * 2., k = (1. - smoothstep(.2, 1., r)) * vLight;
  gl_FragColor = vec4(mix(vec3(1.6, .32, .04), vec3(2.6, 1.15, .3), 1. - r), k);
}`;

// ---------------------------------------------------------------- the shadow on the ground
const SHADOW_FRAGMENT = /* glsl */`
varying vec2 vUv; uniform float uDark, uSharp, uOpen;
void main() {
  // The palm's shadow, and the fingers' ahead of it (x across, y along the fingers; the palm's middle at y -.45).
  vec2 p = (vUv - .5) * 2. * vec2(1., -1.);
  float palm = length((p - vec2(0., -.45)) / vec2(.66, .5));
  float fingers = length((p - vec2(0., .38)) / vec2(mix(.5, .8, uOpen), .5));
  // One soft shape: the two joined smoothly, never two holes.
  float k = .35, hm = clamp(.5 + .5 * (fingers - palm) / k, 0., 1.);
  float d = mix(fingers, palm, hm) - k * hm * (1. - hm);
  float soft = mix(.85, .25, uSharp);
  float a = (1. - smoothstep(1. - soft, 1., d)) * uDark;
  gl_FragColor = vec4(vec3(.0), a);
}`;

/** The hand's bones, posed by turns about the hand's own axes at rest (its fingers' hinges, its wrist). */
function rigOf(model) {
  const bones = {};
  model.traverse(o => { if (o.isBone) bones[o.name.replace('mixamorig', '').replace(/^Right/, '')] = o; });
  model.updateMatrixWorld(true);
  const q = new THREE.Quaternion();
  // The hand's own axes (tools/hand.mjs): x across toward the index, y the back of the hand, z along the fingers.
  const axes = { x: new THREE.Vector3(1, 0, 0), y: new THREE.Vector3(0, 1, 0), z: new THREE.Vector3(0, 0, 1) };
  const joint = bone => {
    bone.getWorldQuaternion(q).invert();
    return { bone, rest: bone.quaternion.clone(), x: axes.x.clone().applyQuaternion(q), y: axes.y.clone().applyQuaternion(q), z: axes.z.clone().applyQuaternion(q) };
  };
  const fingers = FINGERS.map(name => ({ name, joints: [1, 2, 3].map(i => joint(bones[`Hand${name}${i}`])) }));
  const thumb = [1, 2, 3].map(i => joint(bones[`HandThumb${i}`]));
  return { bones, wrist: joint(bones.Hand), fingers, thumb };
}

const turnA = new THREE.Quaternion(), turnB = new THREE.Quaternion();
function turn(j, ax, a, ay = 0, b = 0) {
  j.bone.quaternion.copy(j.rest).multiply(turnA.setFromAxisAngle(j[ax], a));
  if (b) j.bone.quaternion.multiply(turnB.setFromAxisAngle(j[ay], b));
}

// The sleeve arcs in from the open side of the road. The far palm hangs just off the line
// to the Hearth, so its fingers read against the sky even on a narrow screen.
function forestBend(run) {
  // The forest road first runs east under the arch, then turns toward the roofs.
  return run.hunt.from === 'forest' ? smooth(62, 100, Math.hypot(HUNT.circle.x - run.hero.x, HUNT.circle.z - run.hero.z)) : 0;
}

function bearing(run) {
  return Math.atan2(HUNT.circle.x - run.hero.x, HUNT.circle.z - run.hero.z) + (run.hunt.side ?? 1) * (.04 + .29 * forestBend(run));
}

export const huntView = {
  // Draw back as the dark falls. Leave a little room on either side before turning.
  chase(run, yaw) {
    const h = run.hunt;
    if (!h || run.tale?.hunt !== 'active' || run.status !== 'play' || h.phase === 'burn') return null;
    // Follow the distant bearing, never the palm as it sweeps past the eye. A small correction
    // leaves the runner looking along the road, even while the hand draws back after a blow.
    const rel = bearing(run) - yaw;
    const angle = Math.atan2(Math.sin(rel), Math.cos(rel));
    const turn = Math.sign(angle) * Math.max(0, Math.abs(angle) - .16);
    const k = h.phase === 'dark' ? smooth(60, 150, h.t) : 1;
    return { aside: k * Math.max(-.42, Math.min(.42, turn)), lift: -k * .08, raise: k * 2, wider: k * 22, back: 5,
      climb: (36 - 30 * k) * Math.PI / 180 };
  },
  name: 'hunt',
  files: ['hand'],
  hour: run => run.tale?.hunt === 'active' || run.hunt?.phase === 'burn' ? DARK : null,
  build({ toon, shared, cue = () => {}, rig: eye = null, effects = null }, files) {
    const group = new THREE.Group();
    group.name = 'hunt';
    group.visible = false;

    // ---- the hand
    const model = files.hand.scene;
    let skin;
    model.traverse(o => { if (o.isSkinnedMesh) skin = o; });
    const g = skin.geometry, names = skin.skeleton.bones.map(b => b.name);
    // How much of each point the last two joints of a finger carry: its claw, the embers that flare.
    const tipBone = names.map(n => /(Index|Middle|Ring|Pinky|Thumb)[34]$/.test(n) ? 1 : /(Index|Middle|Ring|Pinky|Thumb)2$/.test(n) ? .35 : 0);
    const si = g.attributes.skinIndex, sw = g.attributes.skinWeight, tip = new Float32Array(si.count);
    for (let i = 0; i < si.count; i++) for (let k = 0; k < 4; k++) tip[i] += tipBone[si.getComponent(i, k)] * sw.getComponent(i, k);
    g.setAttribute('aTip', new THREE.BufferAttribute(tip, 1));
    const handU = { uHeat: { value: 1 }, uFlare: { value: 0 }, uGone: { value: 0 }, uSee: { value: new THREE.Vector4() } };
    skin.material = toon({ key: 'hunt-hand', map: skin.material.map, head: HAND_HEAD, vertexHead: 'attribute float aTip;\n', uniforms: handU,
      vertex: HAND_VERTEX, albedo: HAND_ALBEDO, after: HAND_AFTER, ash: false, see: true });
    skin.castShadow = skin.receiveShadow = false;
    skin.name = 'hunt-hand';
    const rig = rigOf(model);
    // Where the palm's underside is, in the hand's rest frame: the rules' hand.h is its height over the ground.
    const p = new THREE.Vector3(), knuckles = new THREE.Vector3();
    for (const n of ['Index1', 'Pinky1']) knuckles.add(rig.bones[`Hand${n}`].getWorldPosition(p).multiplyScalar(.5));
    const palm = knuckles.clone().multiplyScalar(.55);
    let under = Infinity;
    for (let i = 0; i < g.attributes.position.count; i++) {
      p.fromBufferAttribute(g.attributes.position, i);
      if (Math.abs(p.x - palm.x) < 2.5 && Math.abs(p.z - palm.z) < 2.5) under = Math.min(under, p.y);
    }
    palm.y = under;
    const palmMark = new THREE.Object3D(), elbowMark = new THREE.Object3D(), armMark = new THREE.Object3D();
    rig.bones.Hand.add(palmMark);
    palmMark.position.copy(rig.bones.Hand.worldToLocal(palm.clone()));
    const forearm = rig.bones.ForeArm;
    forearm.add(elbowMark, armMark);
    elbowMark.position.copy(forearm.worldToLocal(new THREE.Vector3(0, .3, -2.2)));
    armMark.position.copy(forearm.worldToLocal(new THREE.Vector3(0, .3, -9)));
    const hand = new THREE.Group();
    hand.add(model);
    hand.rotation.order = 'YXZ';
    hand.scale.setScalar(SIZE);
    skin.computeBoundingSphere();
    skin.boundingSphere.radius *= 1.3;

    // ---- the sleeve: three ribbons of smoke along one curve, one draw
    const SEG = 72, LAYERS = 3, along = [], index = [];
    for (let l = 0; l < LAYERS; l++) for (let i = 0; i <= SEG; i++) {
      // Segments closer near the hand, where the eye is near.
      const t = Math.pow(i / SEG, 1.8);
      along.push(t, -1, l, t, 1, l);
      if (i < SEG) { const a = (l * (SEG + 1) + i) * 2; index.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    }
    const sleeveG = new THREE.BufferGeometry();
    sleeveG.setAttribute('aAlong', new THREE.Float32BufferAttribute(along, 3));
    sleeveG.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(along.length), 3));
    sleeveG.setIndex(index);
    const curve = { uP0: { value: new THREE.Vector3() }, uP1: { value: new THREE.Vector3() }, uP2: { value: new THREE.Vector3() }, uP3: { value: EYE.clone() } };
    const sleeveU = { ...shared, ...curve, uTime: shared.uTime, uHeat: handU.uHeat, uGone: handU.uGone };
    const sleeve = new THREE.Mesh(sleeveG, new THREE.ShaderMaterial({
      uniforms: sleeveU, vertexShader: SLEEVE_VERTEX, fragmentShader: SLEEVE_FRAGMENT,
      transparent: true, depthWrite: false, premultipliedAlpha: true, side: THREE.DoubleSide,
      blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor
    }));
    sleeve.frustumCulled = false;
    // After the sky dome (5), which would paint over a sleeve that writes no depth.
    sleeve.renderOrder = 6;
    sleeve.name = 'hunt-sleeve';

    // ---- the embers in it: one draw of points
    const EMBERS = 90, seeds = new Float32Array(EMBERS * 4);
    let r = 7;
    const rand = () => (r = (r * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < seeds.length; i++) seeds[i] = rand();
    const emberG = new THREE.BufferGeometry();
    emberG.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 4));
    emberG.setAttribute('position', new THREE.BufferAttribute(new Float32Array(EMBERS * 3), 3));
    const emberU = { ...curve, uTime: shared.uTime, uPx: { value: 400 }, uHeat: handU.uHeat, uFlare: handU.uFlare };
    const embers = new THREE.Points(emberG, new THREE.ShaderMaterial({
      uniforms: emberU, vertexShader: EMBER_VERTEX, fragmentShader: EMBER_FRAGMENT,
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending
    }));
    embers.frustumCulled = false;
    embers.renderOrder = 7;
    embers.name = 'hunt-embers';

    // ---- the palm's shadow on the ground
    const shadowU = { uDark: { value: 0 }, uSharp: { value: 0 }, uOpen: { value: 0 } };
    const shade = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
      uniforms: shadowU, fragmentShader: SHADOW_FRAGMENT,
      vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4
    }));
    shade.renderOrder = 1;
    shade.name = 'hunt-shadow';
    group.add(hand, sleeve, embers, shade);

    // ---- what the picture keeps between frames
    const was = { tick: -1, of: null, x: 0, z: 0, h: 0 }, now = { x: 0, z: 0, h: 0 };
    const launch = new THREE.Vector3();
    const look = { yaw: null, open: 0, claws: 1, fist: 0, heat: 1, flare: 0, pitch: .7, droop: .25 };
    const target = new THREE.Vector3(), mark = new THREE.Vector3(), elbow = new THREE.Vector3(), arm = new THREE.Vector3(), n = new THREE.Vector3();
    let clock = 0, rumble = 0, lastGround = () => null;
    // What the lab measures (src/lab/control.js huntWatch): the shadow's middle and points of the hand, in the world.
    const picture = globalThis.__huntPicture = {
      shadow: new THREE.Vector3(),
      get shown() { return group.visible; },
      /** The shadow's palm (its middle and both sides) and fingers, in the world: what of it may be in the picture. */
      shadowPoints() {
        shade.updateMatrixWorld();
        return [[0, -.225], [-.2, -.225], [.2, -.225], [0, .19], [0, .4]].map(([x, z]) => shade.localToWorld(new THREE.Vector3(x, 0, z)));
      },
      hand() {
        const marks = [palmMark, elbowMark, rig.bones.Hand, ...rig.fingers.map(f => f.joints[2].bone), rig.thumb[2].bone];
        return marks.map(m => m.getWorldPosition(new THREE.Vector3()));
      },
      /** The test's seven points: wrist, palm, then the tips of thumb and four fingers. */
      points() {
        return [rig.bones.Hand, palmMark, ...['Thumb', ...FINGERS].map(n => rig.bones[`Hand${n}4`])].map(m => m.getWorldPosition(new THREE.Vector3()));
      },
      skin
    };

    /** What the hand wants to look like now: its pose, its fire, its tilt, a jerk back; and where it is drawn. */
    function want(h, tt, run) {
      const t = run.tuning.hunt, w = { open: 0, claws: 1, fist: 0, heat: 1, flare: 0, pitch: .9, droop: .3, back: 0, up: 0, shake: 0, drift: 1, gone: 0, rise: 0, rate: 4 };
      switch (h.phase) {
        case 'dark': Object.assign(w, { heat: .85, pitch: 1.1, droop: .45 }); break;
        case 'stalk': case 'lift': case 'rise': {
          // Far, it breathes: its fingers open and close slowly, like something deciding (dim: embers only).
          const o = .4 * (.5 + .5 * Math.sin(clock * .9)) * (h.phase === 'stalk' ? 1 : .4);
          Object.assign(w, { open: o, claws: 1 - o, heat: .85 });
          break;
        }
        case 'take': {
          // Down on the thing it takes, a fist round it, up again; drawn there, the rules keep it where it was.
          const down = smooth(0, 24, tt) * (1 - smooth(t.takeHold - 22, t.takeHold, tt));
          Object.assign(w, { open: 1 - smooth(18, 28, tt), claws: 0, fist: smooth(18, 28, tt), flare: down * .6, pitch: .85 - down * .2, droop: .15, drift: 1 - down, rate: 8, take: down });
          w.claws = 1 - w.open - w.fist;
          break;
        }
        case 'reach': {
          // The warning: its fingers open wide and their embers flare until the lock; then it comes down flat.
          const k = smooth(0, t.lock, tt), fall = smooth(t.lock, t.reach, tt);
          Object.assign(w, { open: k, claws: 1 - k, flare: k * (1 + fall * .4), pitch: .9 - fall * .3, droop: .3 - fall * .3 - k * .1, drift: 1 - smooth(t.lock - 4, t.lock, tt), rate: 9 });
          break;
        }
        case 'stuck': {
          const k = smooth(0, 10, tt);
          if (h.caught) Object.assign(w, { open: 1 - k, claws: 0, fist: k, flare: 1 - .5 * k, pitch: .6, droop: 0, drift: 0, rate: 7 });
          else Object.assign(w, { open: 1 - k * .45, claws: k * .45, flare: 1 - smooth(0, 30, tt) * .8, pitch: .6, droop: -.05, drift: 0, rate: 5 });
          break;
        }
        case 'snag': {
          // Held up by what lies broken: a jerk back, its fingers tense, its embers dimmed.
          const j = smooth(0, 5, tt) * Math.exp(-tt / 30);
          Object.assign(w, { claws: 1, heat: .45 + .55 * smooth(10, h.snagFor ?? 40, tt), back: 2.2 * j, up: 1.5 * j, shake: .35 * j, rate: 10 });
          break;
        }
        case 'recoil': {
          // Burnt by the Ward (or the Dawn): it is thrown back and up, its fingers spasm open, its fire nearly out.
          const j = smooth(0, 6, tt) * (.35 + .65 * Math.exp(-tt / 45));
          Object.assign(w, { open: .65, claws: .35, heat: .12 + .88 * smooth(30, t.recoil, tt), back: 5 * j, up: 3.5 * j, shake: .7 * Math.exp(-tt / 25), pitch: 1.05, droop: .5, rate: 12 });
          break;
        }
        case 'beat': Object.assign(w, { open: 1, claws: 0, flare: .6, pitch: .7, droop: .1, rate: 8 }); break;
        case 'burn': {
          // At the circle's edge its fingers burn, it closes in pain and goes up into the eye, eaten by smoke.
          const k = smooth(0, 30, tt);
          Object.assign(w, { open: 1 - k, claws: k * .6, fist: k * .4, flare: 1.6 * (1 - smooth(40, 120, tt)), heat: 1 - smooth(60, 200, tt) * .8,
            back: 3 * smooth(0, 10, tt), up: 2, pitch: 1.1, droop: .5, gone: smooth(110, t.burn, tt), rise: Math.max(0, tt - 50) ** 2 * .004, shake: .4 * Math.exp(-tt / 30), rate: 8 });
          break;
        }
      }
      return w;
    }

    return {
      group,
      reset() { was.tick = -1; look.yaw = null; },
      /**
       * Its touch shakes the ground, more the nearer he is; earth and snow fly from under the palm. A near miss (within
       * about 3 m, or saved by a roll or a turn: 'missed') shakes as hard as a catch, so it is felt.
       */
      event(e, run) {
        if (!effects || e.x === undefined) return;
        const hero = run.hero, d = Math.hypot(hero.x - e.x, hero.z - e.z);
        if (e.type === 'slam') {
          const y = lastGround(e.x, e.z) ?? hero.y;
          effects.dustRing?.(e.x, y, e.z, 26, 7, 6);
          effects.dust(e.x, y, e.z, d < 4 ? 34 : 20, 8, 1.3, SNOW);
          effects.dust(e.x, y, e.z, 14, 5, .9, EARTH);
          effects.stones?.(e.x, y + .4, e.z, d < 4 ? 12 : 6);
          eye?.shake(Math.max(.25, 1 - Math.max(0, d - 3) / 16));
          eye?.kick?.(d < 4 ? .9 : .4);
        } else if (e.type === 'hunt' && e.state === 'missed') eye?.shake(.6);
      },
      update(run, frame) {
        const h = run.hunt;
        group.visible = !!h;
        if (!h) { was.tick = -1; look.yaw = null; return; }
        const dt = Math.min(.1, frame.dt || 0), mix = frame.mix ?? 1, t = run.tuning.hunt;
        clock += dt;
        // Drawn between the last two ticks, as the hero is (a tick behind the rules).
        if (h.tick !== was.tick || h !== was.of) {
          // A new attempt (a new record) or a jump in its ticks starts from where it is, not from the last one.
          if (was.tick < 0 || h !== was.of || h.tick !== was.tick + 1) {
            Object.assign(now, h.hand);
            was.lay = false;
            launch.set(0, 0, 0);
          }
          was.of = h;
          was.x = now.x; was.z = now.z; was.h = now.h;
          now.x = h.hand.x; now.z = h.hand.z; now.h = h.hand.h;
          was.tick = h.tick;
        }
        // The lab holds a hunt still (__lab.hand): its pose then stands as it wants, with no easing and no sway.
        const still = h.still === h.tick || !dt;
        const k = still ? 1 : mix, tt = Math.max(0, h.t - 1 + k);
        let x = was.x + (now.x - was.x) * k, z = was.z + (now.z - was.z) * k, y = was.h + (now.h - was.h) * k;
        const w = want(h, tt, run);
        // Move the far silhouette, leaving the reach used for broken wood and the locked touch intact.
        // Ease onto the arc on the way back. Freeze its origin at the lock, not at Tavi's next step.
        const show = h.still !== h.tick;
        const returning = h.phase === 'lift' && was.lay && h.aim;
        const acrossSky = show && (h.phase === 'stalk' || h.phase === 'reach' || h.phase === 'snag') ? 1
          : show && h.phase === 'lift' ? smooth(0, t.lift, tt) : 0;
        // Retrace the blow above the road instead of following the wide sweep of the rules' hand.
        if (returning) { x = h.aim.x; z = h.aim.z; }
        // Once it lets go, draw the wrist away as it rises. It clears the runner even
        // when the long eye has just been pushed towards him by the trees.
        if (show && (returning || h.phase === 'stuck' && !h.caught)) {
          const away = 13 * (returning ? 1 : smooth(6, 18, tt)), a = bearing(run);
          x += Math.sin(a) * away;
          z += Math.cos(a) * away;
        }
        const fall = h.phase === 'reach' && h.aim ? clamp01((tt - t.lock) / (t.reach - t.lock)) : 0;
        if (acrossSky) {
          const a = bearing(run);
          if (!fall || !launch.lengthSq()) launch.set(run.hero.x + Math.sin(a) * t.behind, run.hero.y + 3 * forestBend(run), run.hero.z + Math.cos(a) * t.behind);
          const aim = h.aim ?? launch;
          x += (launch.x + (aim.x - launch.x) * fall - x) * acrossSky;
          z += (launch.z + (aim.z - launch.z) * fall - z) * acrossSky;
        }
        const high = acrossSky * (1 - fall * fall);
        // After the slam it lets go of the ground at once and rises (picture only: the rules keep it there while it lies),
        // so he runs on under it, not into it; then it is drawn back.
        if (h.phase === 'stuck') y += 11 * smooth(h.caught ? 6 : 9, 26, tt);
        else if (returning) y = 11 + (y - 11) * acrossSky;
        was.lay = h.phase === 'stuck' || h.phase === 'lift' && was.lay;
        if (w.take && h.taken) { x += (h.taken.x - x) * w.take; z += (h.taken.z - z) * w.take; y *= 1 - w.take; }
        // The pose eases: heavy, slow, quicker when it strikes or is burnt.
        const ease = still ? 1 : 1 - Math.exp(-w.rate * dt);
        for (const key of ['open', 'claws', 'fist', 'heat', 'flare', 'pitch', 'droop']) look[key] += (w[key] - look[key]) * ease;
        // Its fingers turn toward him, slowly; over him it keeps its heading.
        const hero = run.hero, dx = hero.x - x, dz = hero.z - z;
        let yawWant = Math.hypot(dx, dz) > 2.5 ? Math.atan2(dx, dz) : look.yaw ?? 0;
        // Its strike comes down across the eye's line, never onto the eye: from the lock (and while it lies, or beats
        // him down) its fingers point across the picture, a little toward the eye's side, and its back and sleeve lie
        // on the far side, toward where it came from.
        const across = h.phase === 'reach' ? smooth(t.lock - 8, t.lock, tt) : ['stuck', 'beat'].includes(h.phase) ? 1 : h.phase === 'lift' ? 1 - smooth(10, 24, tt) : 0;
        const cam = frame.camera?.position;
        if (across > 0 && cam) {
          let fx = hero.x - cam.x, fz = hero.z - cam.z;
          const fl = Math.hypot(fx, fz) || 1; fx /= fl; fz /= fl;
          const from = h.lockedFrom ?? h.hand, side = Math.sign((from.x - hero.x) * -fz + (from.z - hero.z) * fx) || 1;
          const gx = fz * side * .85 - fx * .3, gz = -fx * side * .85 - fz * .3;
          const crossYaw = Math.atan2(gx, gz);
          yawWant += Math.atan2(Math.sin(crossYaw - yawWant), Math.cos(crossYaw - yawWant)) * across;
        }
        if (look.yaw === null || still) look.yaw = yawWant;
        else look.yaw += Math.atan2(Math.sin(yawWant - look.yaw), Math.cos(yawWant - look.yaw)) * (1 - Math.exp(-(across > 0 ? 7 : 1.6) * dt));
        const time = still ? 0 : clock, drift = w.drift;
        const sx = Math.sin(look.yaw), sz = Math.cos(look.yaw);
        // A slow drift and sway while it stalks: something that big never stands still.
        const swayA = Math.sin(time * .41) * .9 + Math.sin(time * .23 + 1) * .5, swayB = Math.sin(time * .53 + 2) * .6;
        const shake = w.shake * Math.sin(time * 37) * (still ? 0 : 1);
        x += (-sz * swayA * drift) - sx * w.back + sz * shake;
        z += (sx * swayA * drift) - sz * w.back - sx * shake;
        y += swayB * drift * .6 + w.up + w.rise;

        // ---- the pose
        hand.rotation.set(look.pitch + Math.sin(time * .37) * .05 * drift, look.yaw, Math.sin(time * .29) * .07 * drift);
        turn(rig.wrist, 'x', -(look.pitch - look.droop));
        const { open, claws, fist } = look, sum = open + claws + fist || 1;
        const mixPose = key => (POSES.open[key] * open + POSES.claws[key] * claws + POSES.fist[key] * fist) / sum;
        const mixJoint = (key, i) => (POSES.open[key][i] * open + POSES.claws[key][i] * claws + POSES.fist[key][i] * fist) / sum;
        const spread = mixPose('spread');
        rig.fingers.forEach((f, fi) => {
          // Each finger flexes on its own while it stalks: slow, like something deciding.
          const flex = (Math.sin(time * (.7 + fi * .13) + fi * 1.7) * .1 + Math.sin(time * 1.9 + fi) * .03) * claws * drift;
          f.joints.forEach((j, i) => turn(j, 'x', mixJoint('curl', i) + flex * (i + 1) * .6, 'y', i === 0 ? SPREAD[f.name] * spread : 0));
        });
        rig.thumb.forEach((j, i) => turn(j, 'z', mixJoint('thumb', i), 'y', i === 0 ? mixPose('thumbOut') : 0));
        // The palm's underside where the rules hold it, its height over the ground under it.
        lastGround = frame?.ground ?? lastGround;
        const ground = frame?.ground?.(x, z) ?? run.hero.y;
        hand.position.set(0, 0, 0);
        hand.updateMatrixWorld(true);
        palmMark.getWorldPosition(mark);
        // Measure the high arc above the road under Tavi. A ravine or a ridge under the far palm
        // must not drag it behind the roofs or jerk it up. At contact the ground at the lock wins.
        target.set(x, ground + y + high * (launch.y + 8 - ground), z);
        hand.position.copy(target).sub(mark);
        hand.updateMatrixWorld(true);
        handU.uHeat.value = look.heat;
        handU.uFlare.value = look.flare * (.85 + .15 * Math.sin(time * 9));
        handU.uGone.value = w.gone;
        // Seen through between the eye and his middle (most at the strike, when it is over him).
        handU.uSee.value.set(hero.x, hero.y + .8, hero.z, 1.5);

        // ---- the sleeve: from the forearm, out along it, then up into the eye
        elbowMark.getWorldPosition(elbow);
        armMark.getWorldPosition(arm);
        const out = n.subVectors(arm, elbow).normalize(), far = elbow.distanceTo(EYE);
        curve.uP0.value.copy(elbow);
        curve.uP1.value.copy(elbow).addScaledVector(out, far * .28);
        curve.uP2.value.copy(EYE).add(mark.set(Math.sin(time * .05) * 30, -far * .35, 40));
        emberU.uPx.value = (frame.tall ?? 720) / (2 * Math.tan((frame.camera?.fov ?? 48) * Math.PI / 360));

        // ---- the shadow: the eye of the storm stands behind the hand (north, high), so the palm's shadow falls before
        // it, along the light, sliding over the ground; once a reach locks it goes to where it will strike and grows.
        const height = Math.max(0, target.y - ground);
        const lowness = 1 - clamp01(height / (t.over + 10));
        const toEye = n.subVectors(EYE, target).normalize(), along = Math.min(40, height / Math.max(.2, toEye.y));
        let px = x - toEye.x * along, pz = z - toEye.z * along;
        if (h.phase === 'reach') {
          // The warning: from its first tick the shadow slides to where the palm is going (where he will be, as the
          // rules aim it), and from the lock exactly there; so it is in his picture all through the warning.
          const ahead = (t.reach - t.lock) * t.lead, k = smooth(0, 8, tt), locked = h.aim ? smooth(t.lock, t.lock + 4, tt) : 0;
          const gx = hero.x + (hero.x - (hero.px ?? hero.x)) * ahead, gz = hero.z + (hero.z - (hero.pz ?? hero.z)) * ahead;
          px += (gx - px) * k; pz += (gz - pz) * k;
          if (h.aim) { px += (h.aim.x - px) * locked; pz += (h.aim.z - pz) * locked; }
        }
        const size = (.75 + .25 * lowness) * (1 + .15 * look.open);
        shade.scale.set(12 * SIZE * size, 1, 18 * SIZE * size);
        shadowU.uDark.value = Math.min(.95, .5 + .4 * lowness * lowness + .2 * look.flare) * (1 - w.gone);
        shadowU.uSharp.value = lowness;
        shadowU.uOpen.value = look.open;
        // Laid on the ground's slope: four heights round it; its palm where the palm's shadow falls.
        const under = frame?.ground?.(px, pz) ?? ground;
        const gx = (frame?.ground?.(px + 3, pz) ?? under) - (frame?.ground?.(px - 3, pz) ?? under);
        const gz = (frame?.ground?.(px, pz + 3) ?? under) - (frame?.ground?.(px, pz - 3) ?? under);
        shade.position.set(px + sx * 4 * SIZE * size, under + .12, pz + sz * 4 * SIZE * size);
        shade.rotation.set(Math.atan2(gz, 6), look.yaw, -Math.atan2(gx, 6), 'YXZ');
        picture.shadow.set(px, under + .1, pz);

        // ---- its sound from its side: a low rumble while it is near, more often and louder as its fingers open
        if (!still && dt > 0 && h.phase !== 'burn' && !(h.phase === 'dark' && h.t < t.descend)) {
          rumble -= dt;
          if (rumble <= 0) {
            rumble = h.phase === 'reach' ? .6 : 1.8;
            cue({ type: 'rumble', x, z, loud: .45 + .8 * look.open + .3 * look.flare });
          }
        }
      },
      dispose() {
        sleeveG.dispose(); emberG.dispose(); shade.geometry.dispose();
        sleeve.material.dispose(); embers.material.dispose(); shade.material.dispose(); skin.material.dispose();
      }
    };
  }
};
