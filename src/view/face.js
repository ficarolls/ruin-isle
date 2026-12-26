// Faces that act: the eyes, lids, brows and mouth of Tavi and the Keeper (public/faces.glb, tools/faces.py), hung on
// the head bone and lit like the body. The eye's iris and the mouth's inside are drawn here, from the patch's UV.
// The driver (update) gives a face its life: feelings that move on springs (the brows first, the mouth after them),
// blinks at uneven times, eyes that jump to what they look at and dart round it, a head that follows the eyes a little
// later, a mouth that says the recorded line (src/app/visemes.js), and a listener who acts between the words.
import * as THREE from 'three';
import { toon } from './light.js';
import { visemesOf } from '../app/visemes.js';
import { actors, LINE_GESTURES } from './acting.js';

/** faces.glb's scene, set by the view when it loads; the faces made last, by name, for the lab and the story. */
// One registry for the game and the lab, which is bundled apart.
export const faces = globalThis.__faces ??= { source: null, live: {} };

export const MORPHS = ['blink_L', 'blink_R', 'squint', 'wide', 'brow_up', 'brow_down', 'brow_sad', 'brow_angry', 'smile',
  'frown', 'jaw', 'mouth_wide', 'mouth_round', 'mouth_press', 'sneer', 'chin'];
const MOUTH = new Set(['jaw', 'mouth_wide', 'mouth_round', 'mouth_press']);
const BROWS = new Set(['brow_up', 'brow_down', 'brow_sad', 'brow_angry']);

// Feelings: the face's morphs, where the eyes go (-1..1 across and up, added to the look), wet eyes, and how the head
// (pitch down +, yaw to his left +, roll to his right shoulder +) and the chest (pitch forward +) carry it, in degrees.
// A body says the feeling before the face does.
export const FEELINGS = {
  rest: { w: { brow_up: .12 }, head: [0, 0, 0], chest: 0 },
  // Real joy: the cheeks push the lower lids up (smile does), the upper lids stay open, the brows lift a little.
  joy: { w: { smile: 1, jaw: .5, wide: .15, brow_up: .45 }, head: [-5, 0, 6], chest: -3 },
  fear: { w: { wide: 1, brow_up: .75, brow_sad: .85, frown: .75, mouth_round: .45, jaw: .4 }, head: [6, -8, 0], chest: -5 },
  grief: { w: { brow_sad: 1, brow_up: .25, frown: 1, squint: .2, chin: .8, mouth_press: .2, blink_L: .1, blink_R: .1 },
    wet: 1, gaze: [0, -.15], head: [11, 0, -5], chest: 7 },
  anger: { w: { brow_angry: 1, squint: .55, sneer: .8, mouth_wide: .6, jaw: .2, frown: .4 }, head: [7, 0, 0], chest: 5 },
  tender: { w: { smile: .55, brow_sad: .45, squint: .35 }, wet: .4, gaze: [0, -.1], head: [6, 0, 9], chest: 2 },
  resolve: { w: { brow_down: .75, brow_angry: .15, mouth_press: .9, chin: .6, squint: .45 }, head: [-7, 0, 0], chest: -5 },
  awe: { w: { wide: .45, brow_up: .6, brow_sad: .3, jaw: .3, mouth_round: .25 }, wet: .8, head: [3, 0, 4], chest: -2 },
  panic: { w: { wide: 1, brow_up: .9, brow_sad: 1, frown: .8, mouth_wide: .5, jaw: .55 }, head: [4, 0, 0], chest: -6 },
  spent: { w: { blink_L: .35, blink_R: .35, brow_sad: .5, frown: .4, jaw: .15 }, head: [8, 0, -4], chest: 8 },
  pain: { w: { squint: 1, blink_L: .6, blink_R: .6, brow_angry: .5, brow_sad: .6, mouth_press: 1, chin: .7, sneer: .3 },
    head: [6, 0, 0], chest: 4 }
};

// The feeling of each line for its speaker and for the one who listens (lane story's table, 24 Dec): [feeling, strength].
// A line not named here is said at rest, listened to at rest.
export const LINE_FEELINGS = {
  open1: { say: ['tender', .4] }, open2: { say: ['resolve', .4] }, open3: { say: ['tender', .5] },
  afraid: { say: ['fear', .6], hear: ['tender', .5] }, close: { say: ['tender', .6], hear: ['awe', .4] },
  shades: { say: ['fear', .7] }, breath: { say: ['resolve', .5] }, dawn: { say: ['awe', .7] },
  stolen: { say: ['grief', .5] }, never: { say: ['anger', .6] }, cannot: { say: ['pain', .6] },
  hammer: { hear: ['fear', .7] }, spear: { hear: ['anger', .6] }, yourdawn: { hear: ['pain', .8] }, flame: { hear: ['spent', .7] },
  over: { hear: ['spent', .8] },
  look: { say: ['tender', .7], hear: ['fear', .8] }, blade: { say: ['tender', .7], hear: ['awe', .6] },
  keeper: { say: ['resolve', .6], hear: ['awe', .5] }, cant: { say: ['panic', 1], hear: ['grief', .4] },
  can: { say: ['tender', .7], hear: ['grief', .5] }, live: { say: ['grief', .9], hear: ['panic', .8] },
  master: { say: ['panic', 1], hear: ['resolve', .8] },
  gave: { say: ['awe', .6] }, shard: { say: ['resolve', .5] }, light: { say: ['resolve', .8] }, bring: { say: ['resolve', .8] }
};

/** Every line was cut (a skip, a new scene): every mouth stops and nobody listens. */
export function hushLines() {
  for (const face of Object.values(faces.live)) face.hush?.();
}

/**
 * A recorded line begins: its speaker's face says it with its feeling (the mouth only if `voiced`), the other face listens
 * and looks at the speaker.
 */
export function speakLine(name, who, voiced = true) {
  const feelings = LINE_FEELINGS[name] ?? {};
  // The speaker's body says it too, for about as long as his voice (src/view/acting.js LINE_GESTURES).
  const kind = LINE_GESTURES[name], cues = visemesOf(name);
  if (kind) actors[who]?.gesture?.(kind, cues?.length ? cues[cues.length - 1][0] : 2.5, who === 'tavi' ? 'keeper' : 'tavi');
  for (const [id, face] of Object.entries(faces.live)) {
    if (id === who) {
      face.feel(...(feelings.say ?? ['rest', 1]));
      // The mouth moves only with a voice: a line whose voice is not loaded yet (its place's list still loading) shows
      // its caption with a still mouth, never a silent one that talks.
      if (voiced) face.say(name); else face.hush?.();
    } else {
      // A new line cuts the one before ("notyet" over "getup"): the other mouth stops, then listens.
      face.hush?.();
      face.feel(...(feelings.hear ?? ['rest', 1]));
      face.listen(true);
    }
  }
}

// The mouth of each recorded shape (Rhubarb's A..H and X).
const SHAPES = {
  // Consonants barely part the lips; the open vowels carry the jaw.
  A: { mouth_press: .9 }, B: { jaw: .05, mouth_wide: .28 }, C: { jaw: .26, mouth_wide: .2 }, D: { jaw: .75, mouth_wide: .1 },
  E: { jaw: .32, mouth_round: .6 }, F: { jaw: .06, mouth_round: .9 }, G: { jaw: .04, mouth_press: .4, sneer: .15 },
  H: { jaw: .28, mouth_wide: .08 }, X: {}
};

// Sizes in metres of the model at rest (1 m tall), as tools/faces.py lays the face out.
const LOOKS = {
  tavi: { iris: .0074, pupil: .0031, colour: [.42, .25, .11], reach: [.0050, .0030], browsOverHair: true },
  keeper: { iris: .0050, pupil: .0020, colour: [.30, .22, .15], reach: [.0036, .0020], browsOverHair: false }
};

const FACE = /* glsl */`
diffuseColor.rgb = vTint;
if (vPart > .5 && vPart < 1.5) {
  // The eye: white, an iris that slides with the look, its pupil, and a light that stays where the moon is.
  vec2 q = vFace - uLook;
  float r = length(q), fw = max(fwidth(r), 1e-5);
  float iris = 1. - smoothstep(uIris - fw, uIris + fw, r);
  float pupil = 1. - smoothstep(uPupil - fw, uPupil + fw, r);
  vec3 ic = uIrisColour * mix(.55, 1.35, smoothstep(-uIris, uIris * .9, -q.y));
  ic *= mix(1., .45, smoothstep(uIris * .72, uIris, r));
  // The upper lid shades the top of the white; wet eyes shine along the lower rim.
  vec3 white = vec3(.86, .83, .79) * mix(.58, 1., (1. - smoothstep(uIris * .1, uIris * 1.25, vFace.y)));
  white += uWet * .35 * (1. - smoothstep(-uIris * 1.3, -uIris * .5, vFace.y));
  vec3 eye = mix(white, ic, iris);
  eye = mix(eye, vec3(.035, .03, .03), pupil);
  vec2 l = q - vec2(uIris * .32, uIris * .38);
  float spark = 1. - smoothstep(uIris * .20 - fw, uIris * .20 + fw, length(l));
  vec2 l2 = q - vec2(-uIris * .30, -uIris * .42);
  spark += uWet * .8 * (1. - smoothstep(uIris * .11 - fw, uIris * .11 + fw, length(l2)));
  diffuseColor.rgb = eye;
  // At night the white stays the lightest thing in the eye: a little of its own light (the lid's shade kept in it),
  // so the moon's dim blue does not sink it to the iris's value.
  glow += white * (1. - iris) * .34 * clamp(1.25 - dot(uSunlight, vec3(.3, .55, .15)), 0., 1.);
  glow += vec3(.85, .88, .95) * spark * iris + vec3(.5, .55, .6) * uWet * .25 * (1. - smoothstep(-uIris * 1.3, -uIris * .6, vFace.y));
} else if (vPart > 1.5 && vPart < 2.5) {
  // The mouth: a dark inside, deeper at the middle; the upper teeth and the tongue only when it is open.
  float a = abs(vFace.x), t = vFace.y;
  vec3 inside = mix(vec3(.30, .09, .08), vec3(.10, .025, .03), (1. - a * a) * smoothstep(0., .6, t));
  float teeth = (1. - smoothstep(.20, .30, t)) * (1. - smoothstep(.62, .78, a)) * uOpen;
  float tongue = smoothstep(.62, .80, t) * (1. - smoothstep(.40, .62, a)) * uOpen;
  inside = mix(inside, vec3(.62, .24, .22), tongue);
  diffuseColor.rgb = mix(inside, vec3(.93, .91, .86), teeth);
}
`;

// The Keeper's lids go pale and cold with the skin of his head (hero.js KEEPER_COLD), the same mix.
const COOL_LIDS = /* glsl */`
if (uCool > 0. && vPart < .5) {
  float pale = dot(diffuseColor.rgb, vec3(.3, .55, .15));
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(pale) * vec3(1.04, 1., 1.06) * 1.12, .55 * uCool);
}
`;

// Brows drawn over the fringe: from the front only, fading out as the head turns away, so they never float.
const OVER_HAIR = /* glsl */`
diffuseColor.rgb = vTint;
diffuseColor.a = smoothstep(.18, .5, dot(n, v));
if (diffuseColor.a < .01) discard;
`;

/** A spring that overshoots a little: x moves to the target with speed `w` (1/s) and damping `z`. */
function spring(state, target, w, z, dt) {
  // Semi-implicit steps of at most 1/240 s: stable for the stiffest spring here (w 45) at 30 fps or below.
  let left = Math.min(dt, .1);
  while (left > 1e-6) {
    const k = Math.min(left, 1 / 240);
    state.v += (w * w * (target - state.x) - 2 * z * w * state.v) * k;
    state.x += state.v * k;
    left -= k;
  }
  return state.x;
}

/**
 * Hangs `who`'s face from faces.glb (`scene`, its parsed scene) on the hero's head bone. `model`: the hero's glTF
 * scene as loaded, before the game turns or scales it; `body`: its skinned body. `cool`: the Keeper's body's uCool
 * uniform (his skin pale and cold once his fire is spent), so the skin of his face goes with it; `fade`: the body's
 * uFade, so the face turns to dust with him. Returns the face's controls.
 */
export function makeFace(scene, model, body, who, { cool = null, fade = null } = {}) {
  const source = scene?.getObjectByName(`${who}_face`);
  if (!source) return null;
  const look = LOOKS[who];
  const uniforms = {
    uLook: { value: new THREE.Vector2() }, uIris: { value: look.iris }, uPupil: { value: look.pupil },
    uIrisColour: { value: new THREE.Color().fromArray(look.colour) }, uOpen: { value: 0 }, uWet: { value: 0 },
    uCool: cool ?? { value: 0 }, uFade: fade ?? { value: 1 }
  };
  const head = 'uniform vec2 uLook; uniform float uIris, uPupil, uOpen, uWet, uCool; uniform vec3 uIrisColour; varying float vPart; varying vec2 vFace; varying vec3 vTint;\n';
  const vertexHead = 'attribute float _part; attribute vec2 _face; attribute vec4 _tint;\n', vertex = 'vPart = _part; vFace = _face; vTint = _tint.rgb;';
  // The Keeper's lids and the skin round his eyes take the same light as his head (hero.js): no hue test, no day or
  // night retoning of their own, so they never stand out as a patch of another tone in his grey face.
  const material = who === 'keeper'
    ? toon({ key: 'face-keeper', fade: true, skin: true, skinMask: '1. - step(.5, vPart)', retone: false, head, vertexHead, vertex, uniforms, albedo: FACE + COOL_LIDS })
    : toon({ key: 'face', fade: true, skin: true, head, vertexHead, vertex, uniforms, albedo: FACE });
  const geometry = source.geometry.clone();
  // glTF's UV runs down from the top: the face's own coordinates run up.
  const uv = geometry.attributes.uv, flat = new Float32Array(uv.count * 2);
  for (let i = 0; i < uv.count; i++) { flat[2 * i] = uv.getX(i); flat[2 * i + 1] = 1 - uv.getY(i); }
  geometry.setAttribute('_face', new THREE.BufferAttribute(flat, 2));
  geometry.deleteAttribute('uv');
  geometry.setAttribute('_tint', geometry.attributes.color);
  geometry.deleteAttribute('color');
  // The face was laid out in the model's space at rest. The body file is packed: its points are scaled into -1..1
  // and the bind matrices carry the scale back. The body's true bounds (faces.glb) against its packed ones give that
  // scale, so the face is packed the same way, then carried into the head bone's space.
  const skeleton = body.skeleton, headIndex = skeleton.bones.findIndex(b => /Head$/.test(b.name));
  const headBone = skeleton.bones[headIndex];
  body.geometry.computeBoundingBox();
  const packed = body.geometry.boundingBox, min = new THREE.Vector3().fromArray(source.userData.body_min);
  const max = new THREE.Vector3().fromArray(source.userData.body_max), size = max.clone().sub(min), packedSize = packed.getSize(new THREE.Vector3());
  const k = Math.max(packedSize.x, packedSize.y, packedSize.z) / Math.max(size.x, size.y, size.z);
  const unpack = new THREE.Matrix4().makeScale(k, k, k).setPosition(packed.min.clone().sub(min.clone().multiplyScalar(k)));
  // A packed faces.glb keeps its own scale on the face's node: that comes first.
  source.updateWorldMatrix(true, false);
  const toBone = new THREE.Matrix4().copy(skeleton.boneInverses[headIndex]).multiply(body.bindMatrix).multiply(unpack)
    .multiply(source.matrixWorld);
  geometry.applyMatrix4(toBone);
  // Morph targets are offsets: they turn and scale with the face, without its move.
  const turn = new THREE.Matrix3().setFromMatrix4(toBone), v = new THREE.Vector3();
  for (const target of geometry.morphAttributes.position ?? []) {
    for (let i = 0; i < target.count; i++) target.setXYZ(i, ...v.fromBufferAttribute(target, i).applyMatrix3(turn).toArray());
  }
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = `${who} face`;
  mesh.morphTargetDictionary = { ...source.morphTargetDictionary };
  mesh.morphTargetInfluences = new Array(Object.keys(mesh.morphTargetDictionary).length).fill(0);
  mesh.frustumCulled = false;
  mesh.receiveShadow = true;
  headBone.add(mesh);
  // Tavi's brows sit under his fringe: they are drawn on their own over it, from the front only.
  let brows = null;
  if (look.browsOverHair && geometry.index) {
    const part = geometry.attributes._part, index = geometry.index.array, face = [], brow = [];
    for (let i = 0; i < index.length; i += 3) {
      const isBrow = part.getX(index[i]) > 2.5 && part.getX(index[i + 1]) > 2.5 && part.getX(index[i + 2]) > 2.5;
      (isBrow ? brow : face).push(index[i], index[i + 1], index[i + 2]);
    }
    if (brow.length) {
      geometry.setIndex(face);
      const browGeometry = geometry.clone();
      browGeometry.setIndex(brow);
      const browMaterial = toon({ key: 'face-brows', fade: true, skin: true, transparent: true, head, vertexHead, vertex, uniforms, albedo: OVER_HAIR });
      // Over his fringe, not over the world: tested against the depth as if 7 cm nearer the eye (the fringe lies within
      // that of the brow), so a wall or a body in front of him still hides them.
      browMaterial.depthWrite = false;
      const compile = browMaterial.onBeforeCompile;
      browMaterial.onBeforeCompile = (shader, renderer) => {
        compile(shader, renderer);
        shader.vertexShader = shader.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
mvPosition.z += .07;
gl_Position = projectionMatrix * mvPosition;`);
      };
      brows = new THREE.Mesh(browGeometry, browMaterial);
      brows.name = `${who} brows`;
      brows.morphTargetDictionary = mesh.morphTargetDictionary;
      brows.morphTargetInfluences = mesh.morphTargetInfluences;
      brows.frustumCulled = false;
      brows.receiveShadow = true;
      brows.renderOrder = 5;
      headBone.add(brows);
    }
  }

  const D = Math.PI / 180, neck = skeleton.bones.find(b => /Neck$/.test(b.name)), chest = skeleton.bones.find(b => /Spine2$/.test(b.name));
  const euler = new THREE.Euler(), carried = new THREE.Quaternion(), point = new THREE.Vector3(), inModel = new THREE.Matrix4();
  const carriers = [{ bone: headBone }, { bone: neck }, { bone: chest }];
  // What drives the face: a feeling and its strength, what it looks at, the line it says, whether it listens.
  const want = { feeling: 'rest', strength: 1, look: null, listen: false };
  const morph = Object.fromEntries(MORPHS.map(n => [n, { x: 0, v: 0 }]));
  const carryNow = { pitch: { x: 0, v: 0 }, yaw: { x: 0, v: 0 }, roll: { x: 0, v: 0 }, chest: { x: 0, v: 0 }, wet: { x: 0, v: 0 } };
  const gazeNow = { x: { x: 0, v: 0 }, y: { x: 0, v: 0 } }, followNow = { yaw: { x: 0, v: 0 }, pitch: { x: 0, v: 0 } };
  let clock = 0, blinkAt = 1.5 + Math.random() * 2, blinkT = -1, doubleBlink = false;
  let dartAt = 0, dart = [0, 0], beatAt = 2 + Math.random() * 2, beat = null;
  let speech = null, emphasis = 0, lastShape = 'X', snap = false, held = false, settle = 0;
  const out = Object.fromEntries(MORPHS.map(n => [n, 0]));
  const random = (a, b) => a + Math.random() * (b - a);

  function blink(now = false) {
    if (blinkT >= 0) return;
    blinkT = 0;
    doubleBlink = !now && Math.random() < .15;
  }

  function applyMorphs(values) {
    for (const n of MORPHS) {
      const i = mesh.morphTargetDictionary[n];
      if (i !== undefined) mesh.morphTargetInfluences[i] = values[n] ?? 0;
    }
    uniforms.uOpen.value = Math.max(0, Math.min(1, (values.jaw ?? 0) * 1.8 + (values.mouth_wide ?? 0) * 1.5 + (values.sneer ?? 0) * 1.5
      - (values.mouth_round ?? 0) * .9));
  }

  // Where a point lies seen from the head, in the model's space (forward +X, left -Z, up +Y): yaw and pitch, radians.
  function aimAt(target) {
    if (!target) return null;
    const at = target.isObject3D ? target.getWorldPosition(point) : point.copy(target);
    inModel.copy(model.matrixWorld).invert();
    at.applyMatrix4(inModel);
    const from = new THREE.Vector3().setFromMatrixPosition(headBone.matrixWorld).applyMatrix4(inModel);
    const d = at.sub(from);
    return [Math.atan2(-d.z, d.x), Math.atan2(d.y, Math.hypot(d.x, d.z))];
  }

  const face = faces.live[who] = {
    mesh, brows, uniforms, look, want,
    /** A named feeling (FEELINGS) at a strength 0..1; snap: at once, for a still picture. */
    feel(name, strength = 1, { snapNow = false } = {}) {
      if (snapNow) { blinkT = -1; blinkAt = clock + 3; dart = [0, 0]; dartAt = clock + 3; beat = null; }
      else if (name !== want.feeling && Math.random() < .5) blink();
      want.feeling = FEELINGS[name] ? name : 'rest';
      want.strength = strength;
      settle = 0;
      snap = snapNow;
      held = false;
    },
    /** What the eyes look at: an Object3D, a world point, or null for straight ahead. */
    lookAt(target) {
      const before = aimAt(want.look), after = aimAt(target);
      want.look = target;
      if (before && after && Math.hypot(before[0] - after[0], before[1] - after[1]) > .35) blink();
    },
    /** Says a recorded line: its shapes from src/app/visemes.js, from now. */
    say(name) { speech = { shapes: visemesOf(name) ?? [], t: 0 }; want.listen = false; settle = 0; },
    /** The line was cut (captions reset): the mouth stops at once, nobody listens any more. */
    hush() { speech = null; want.listen = false; settle = 0; },
    listen(on = true) { want.listen = on; settle = 0; },
    get speaking() { return !!speech; },
    /** One frame of life. dt: seconds. */
    update(dt) {
      clock += dt;
      const f = FEELINGS[want.feeling], s = want.strength;
      // Speech: the shape of now, eased into the next.
      let mouth = null, talk = 0;
      if (speech) {
        speech.t += dt;
        const cues = speech.shapes;
        let i = 0;
        while (i + 1 < cues.length && cues[i + 1][0] <= speech.t) i++;
        if (!cues.length || speech.t > cues[cues.length - 1][0] + .1) speech = null;
        else {
          const [t0, shape] = cues[i], next = cues[i + 1], blend = next ? Math.max(0, Math.min(1, (speech.t - (next[0] - .06)) / .06)) : 0;
          mouth = {};
          for (const [k, w] of Object.entries(SHAPES[shape])) mouth[k] = (mouth[k] ?? 0) + w * (1 - blend);
          if (next) for (const [k, w] of Object.entries(SHAPES[next[1]])) mouth[k] = (mouth[k] ?? 0) + w * blend;
          if (shape !== lastShape && (shape === 'D' || shape === 'C') && speech.t - t0 < dt * 1.5) emphasis = 1;
          lastShape = shape;
          talk = 1;
        }
      }
      emphasis = Math.max(0, emphasis - dt * 3);
      // Some seconds after the last line the face rests again and stops listening.
      if (!speech) {
        settle += dt;
        if (settle > 4 && (want.feeling !== 'rest' || want.listen)) { want.feeling = 'rest'; want.strength = 1; want.listen = false; }
      }
      // The listener acts between the words: a glance down, a swallow, a small nod, then back to the eyes.
      if (want.listen && !speech && clock > beatAt) {
        beat = { kind: ['glance', 'swallow', 'nod'][Math.floor(Math.random() * 3)], t: 0 };
        beatAt = clock + random(1.6, 3.4);
      }
      let beatFace = {}, beatGaze = [0, 0], beatPitch = 0;
      if (beat) {
        beat.t += dt;
        const p = Math.sin(Math.PI * Math.min(1, beat.t / (beat.kind === 'glance' ? .7 : .45)));
        if (beat.kind === 'glance') beatGaze = [.15 * p, -.85 * p];
        else if (beat.kind === 'swallow') beatFace = { chin: .5 * p, mouth_press: .45 * p };
        else beatPitch = 4 * p;
        if (beat.t > .8) beat = null;
      }
      // Blinks: every 2 to 6 s, sometimes twice; closing quickly, opening slower.
      if (clock > blinkAt) { blink(); blinkAt = clock + random(2, 6); }
      let shut = 0;
      if (blinkT >= 0) {
        blinkT += dt;
        shut = blinkT < .07 ? blinkT / .07 : blinkT < .11 ? 1 : Math.max(0, 1 - (blinkT - .11) / .13);
        if (blinkT > .24) { blinkT = doubleBlink ? 0 : -1; doubleBlink = false; }
      }
      // The look: eyes jump at once, dart round what they look at; the head follows later and only part of the way.
      // Unless told otherwise, two faces near each other look at each other.
      let target = want.look;
      if (!target) for (const [id, other] of Object.entries(faces.live)) {
        if (id === who || !other.mesh?.isMesh || !other.mesh.parent) continue;   // a hero's face, not the King's head bone
        const there = other.mesh.getWorldPosition(new THREE.Vector3()), here = mesh.getWorldPosition(new THREE.Vector3());
        if (there.distanceTo(here) < 4.5) target = other.mesh;
      }
      const aim = aimAt(target) ?? [0, 0];
      if (clock > dartAt) { dart = [random(-.12, .12), random(-.08, .08)]; dartAt = clock + random(want.listen ? .35 : .6, want.listen ? 1.1 : 1.8); }
      const fy = spring(followNow.yaw, Math.max(-.6, Math.min(.6, aim[0] * .6)), 5, .9, dt);
      const fp = spring(followNow.pitch, Math.max(-.35, Math.min(.35, aim[1] * .45)), 5, .9, dt);
      const eyeYaw = (aim[0] - fy) / .55, eyePitch = (aim[1] - fp) / .45;
      const gx = Math.max(-1, Math.min(1, eyeYaw + dart[0] + (f.gaze?.[0] ?? 0) * s + beatGaze[0]));
      const gy = Math.max(-1, Math.min(1, eyePitch + dart[1] + (f.gaze?.[1] ?? 0) * s + beatGaze[1]));
      // The eyes' sideways: the face's own +x runs toward the hero's left (the model's -Z).
      uniforms.uLook.value.set(spring(gazeNow.x, gx, 45, .8, dt) * look.reach[0], spring(gazeNow.y, gy, 45, .8, dt) * look.reach[1]);
      if (held) return;
      // The feeling, channel by channel: brows lead quick, lids next, the mouth last; each overshoots a little.
      for (const n of MORPHS) {
        let target = (f.w[n] ?? 0) * s;
        if (mouth && MOUTH.has(n)) target = target * .25 + (mouth[n] ?? 0);
        if (mouth && n === 'sneer') target += mouth.sneer ?? 0;
        target += beatFace[n] ?? 0;
        if (n === 'brow_up') target += emphasis * .3;
        const speed = BROWS.has(n) ? 24 : MOUTH.has(n) ? (mouth ? 30 : 12) : 18;
        if (snap) { morph[n].x = target; morph[n].v = 0; }
        out[n] = Math.max(0, Math.min(1.2, spring(morph[n], target, speed, MOUTH.has(n) && mouth ? .9 : .55, dt)));
      }
      out.blink_L = Math.min(1, out.blink_L + shut);
      out.blink_R = Math.min(1, out.blink_R + shut);
      applyMorphs(out);
      const wet = spring(carryNow.wet, (f.wet ?? 0) * s, 3, 1, dt);
      uniforms.uWet.value = snap ? (carryNow.wet.x = (f.wet ?? 0) * s) : wet;
      // The body carries the feeling, the look and the words: a nod with the strong syllables.
      const speakNod = talk * ((out.jaw ?? 0) * 3 + emphasis * 3);
      const targets = { pitch: f.head[0] * s + beatPitch + speakNod, yaw: f.head[1] * s, roll: f.head[2] * s, chest: f.chest * s };
      for (const [key, value] of Object.entries(targets)) {
        if (snap) { carryNow[key].x = value; carryNow[key].v = 0; } else spring(carryNow[key], value, 7, .7, dt);
      }
      snap = false;
    },
    /** After the clip has posed the body: the head, neck and chest carry the feeling and the look on top of it. */
    pose() {
      // A posed scene may leave a bone as the last frame left it, carry and all: take last frame's carry off first, so
      // it never piles up.
      for (const c of carriers) {
        if (c.bone && c.applied && c.bone.quaternion.equals(c.applied)) c.bone.quaternion.copy(c.base);
      }
      const pitch = carryNow.pitch.x * D - followNow.pitch.x, yaw = carryNow.yaw.x * D + followNow.yaw.x, roll = carryNow.roll.x * D;
      const turns = [[pitch * .6, yaw * .6, -roll * .6], [pitch * .4, yaw * .4, -roll * .4], [carryNow.chest.x * D, 0, 0]];
      carriers.forEach((c, i) => {
        if (!c.bone) return;
        (c.base ??= new THREE.Quaternion()).copy(c.bone.quaternion);
        c.bone.quaternion.multiply(carried.setFromEuler(euler.set(...turns[i])));
        (c.applied ??= new THREE.Quaternion()).copy(c.bone.quaternion);
      });
    },
    /** For the lab: morph weights at once, and the gaze (-1..1 across and up); no feeling moves them after. */
    set(next, gaze = null) {
      held = true;
      for (const n of MORPHS) { morph[n].x = next[n] ?? 0; morph[n].v = 0; }
      applyMorphs(next);
      if (gaze) uniforms.uLook.value.set(gaze[0] * look.reach[0], gaze[1] * look.reach[1]);
    },
    dispose() {
      headBone.remove(mesh); geometry.dispose(); material.dispose();
      if (brows) { headBone.remove(brows); brows.geometry.dispose(); brows.material.dispose(); }
      if (faces.live[who] === face) delete faces.live[who];
    }
  };
  return face;
}
