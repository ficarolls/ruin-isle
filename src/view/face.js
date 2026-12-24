// Faces that act: the eyes, lids, brows and mouth of Tavi and the Keeper (public/faces.glb, tools/faces.py), hung on
// the head bone and lit like the body. The eye's iris and the mouth's inside are drawn here, from the patch's UV.
import * as THREE from 'three';
import { toon } from './light.js';

/** faces.glb's scene, set by the view when it loads; the faces made last, by name, for the lab. */
// One registry for the game and the lab, which is bundled apart.
export const faces = globalThis.__faces ??= { source: null, live: {} };

export const MORPHS = ['blink_L', 'blink_R', 'squint', 'wide', 'brow_up', 'brow_down', 'brow_sad', 'brow_angry', 'smile',
  'frown', 'jaw', 'mouth_wide', 'mouth_round', 'mouth_press', 'sneer', 'chin'];

// Feelings: the face's morphs, where the eyes go, and how the head (pitch down +, yaw to his left +, roll to his right
// shoulder +) and the chest (pitch forward +) carry it, in degrees. A body says the feeling before the face does.
export const FEELINGS = {
  rest: { w: { brow_up: .12 }, head: [0, 0, 0], chest: 0 },
  joy: { w: { smile: 1, jaw: .5, squint: .5, brow_up: .35 }, head: [-5, 0, 6], chest: -3 },
  fear: { w: { wide: 1, brow_up: .8, brow_sad: .8, jaw: .55, mouth_wide: .35 }, gaze: [.35, .2], head: [6, -8, 0], chest: -5 },
  grief: { w: { brow_sad: 1, frown: 1, squint: .5, chin: .8, blink_L: .25, blink_R: .25, mouth_press: .3 }, gaze: [0, -.8],
    head: [13, 0, -5], chest: 7 },
  anger: { w: { brow_angry: 1, squint: .55, sneer: .8, mouth_wide: .6, jaw: .2, frown: .4 }, head: [7, 0, 0], chest: 5 },
  tender: { w: { smile: .55, brow_sad: .45, squint: .35 }, gaze: [0, -.2], head: [6, 0, 9], chest: 2 },
  resolve: { w: { brow_down: .6, mouth_press: .7, chin: .5, squint: .25 }, head: [-3, 0, 0], chest: -4 }
};

// Sizes in metres of the model at rest (1 m tall), as tools/faces.py lays the face out.
const LOOKS = {
  tavi: { iris: .0074, pupil: .0031, colour: [.42, .25, .11], reach: [.0050, .0030] },
  keeper: { iris: .0037, pupil: .0015, colour: [.30, .22, .15], reach: [.0026, .0014] }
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
  // The upper lid shades the top of the white; the corners are a little darker.
  vec3 white = vec3(.86, .83, .79) * mix(.58, 1., smoothstep(uIris * 1.25, uIris * .1, vFace.y));
  vec3 eye = mix(white, ic, iris);
  eye = mix(eye, vec3(.035, .03, .03), pupil);
  vec2 l = q - vec2(uIris * .32, uIris * .38);
  float spark = 1. - smoothstep(uIris * .20 - fw, uIris * .20 + fw, length(l));
  diffuseColor.rgb = eye;
  glow += vec3(.85, .88, .95) * spark * iris;
} else if (vPart > 1.5) {
  // The mouth: a dark inside, deeper at the middle; the upper teeth and the tongue only when it is open.
  float a = abs(vFace.x), t = vFace.y;
  vec3 inside = mix(vec3(.30, .09, .08), vec3(.10, .025, .03), (1. - a * a) * smoothstep(0., .6, t));
  float teeth = (1. - smoothstep(.20, .30, t)) * (1. - smoothstep(.62, .78, a)) * uOpen;
  float tongue = smoothstep(.62, .80, t) * (1. - smoothstep(.40, .62, a)) * uOpen;
  inside = mix(inside, vec3(.62, .24, .22), tongue);
  diffuseColor.rgb = mix(inside, vec3(.93, .91, .86), teeth);
}
`;

/**
 * Hangs `who`'s face from faces.glb (`faces`, its parsed scene) on the hero's head bone. `model`: the hero's glTF
 * scene as loaded, before the game turns or scales it; `body`: its skinned body. Returns the face's controls.
 */
export function makeFace(scene, model, body, who) {
  const source = scene?.getObjectByName(`${who}_face`);
  if (!source) return null;
  const look = LOOKS[who];
  const uniforms = {
    uLook: { value: new THREE.Vector2() }, uIris: { value: look.iris }, uPupil: { value: look.pupil },
    uIrisColour: { value: new THREE.Color().fromArray(look.colour) }, uOpen: { value: 0 }
  };
  const material = toon({ key: 'face', skin: true,
    head: 'uniform vec2 uLook; uniform float uIris, uPupil, uOpen; uniform vec3 uIrisColour; varying float vPart; varying vec2 vFace; varying vec3 vTint;\n',
    vertexHead: 'attribute float _part; attribute vec2 _face; attribute vec4 _tint;\n', vertex: 'vPart = _part; vFace = _face; vTint = _tint.rgb;',
    uniforms, albedo: FACE });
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
  const head = skeleton.bones[headIndex];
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
  head.add(mesh);

  const weights = Object.fromEntries(MORPHS.map(n => [n, 0]));
  const carry = { head: [0, 0, 0], chest: 0 }, euler = new THREE.Euler(), carried = new THREE.Quaternion();
  const D = Math.PI / 180, neck = skeleton.bones.find(b => /Neck$/.test(b.name)), chest = skeleton.bones.find(b => /Spine2$/.test(b.name));
  return faces.live[who] = {
    mesh, uniforms, weights, look, carry,
    /** A named feeling (FEELINGS) at a strength 0..1. */
    feel(name, strength = 1) {
      const f = FEELINGS[name] ?? FEELINGS.rest;
      this.set(Object.fromEntries(Object.entries(f.w).map(([k, v]) => [k, v * strength])), (f.gaze ?? [0, 0]).map(v => v * strength));
      carry.head = f.head.map(v => v * strength);
      carry.chest = f.chest * strength;
    },
    /** After the clip has posed the body: the head, neck and chest carry the feeling on top of it. */
    pose() {
      const [pitch, yaw, roll] = carry.head;
      if (!pitch && !yaw && !roll && !carry.chest) return;
      carried.setFromEuler(euler.set(pitch * .6 * D, yaw * .6 * D, -roll * .6 * D));
      head.quaternion.multiply(carried);
      if (neck) neck.quaternion.multiply(carried.setFromEuler(euler.set(pitch * .4 * D, yaw * .4 * D, -roll * .4 * D)));
      if (chest) chest.quaternion.multiply(carried.setFromEuler(euler.set(carry.chest * D, 0, 0)));
    },
    /** weights: morph name → 0..1; gaze: where the eyes look, -1..1 across and up. */
    set(next, gaze = null) {
      for (const n of MORPHS) {
        const i = mesh.morphTargetDictionary[n];
        if (i !== undefined) mesh.morphTargetInfluences[i] = next[n] ?? 0;
      }
      uniforms.uOpen.value = Math.min(1, (next.jaw ?? 0) * 2.5 + (next.mouth_wide ?? 0) * 1.5 + (next.mouth_round ?? 0) * .8 + (next.sneer ?? 0) * 1.5);
      if (gaze) uniforms.uLook.value.set(gaze[0] * look.reach[0], gaze[1] * look.reach[1]);
    },
    dispose() { head.remove(mesh); geometry.dispose(); material.dispose(); }
  };
}
