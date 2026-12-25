// The Hollow King's face: no flesh, a pale mask. What it can do is little and must read far: a jaw that opens with his
// voice, two eyes that burn brighter when he takes or wants, a head that tilts. And once, at the end, a crack through
// the mask with old human eyes behind it: he was a Keeper too (the story lane shows it, card 11).
// The jaw opens in the vertex shader (src/view/shadow.js asks for JAW): the mask's points under the mouth line move
// down and back with uJaw, by how much of them the head bone carries. The eyes and the crack are painted in the mask's
// own material (KING_EYES): each point's place on the face at bind, seen from the front, against a slanted almond per
// socket. Nothing can stand out of the mask, clip or float, from any side. No mesh, no texture.
import * as THREE from 'three';
import { toon } from './light.js';
import { visemesOf } from '../app/visemes.js';

/** Where the King's face is, in the head bone's space of public/shadow.glb (metres of the model, 2 tall at rest). */
export const KING_FACE = {
  // In the face's own frame: x to his left, y up, z ahead, from the mask's most forward point; metres of the head
  // bone's space (the head region is about .16 tall). The model is made bowed: this frame is the model's own forward
  // and up, carried into the head bone at bind. The sockets are painted on the mask; these are their middles.
  eyes: [[.026, .012], [-.026, .012]],
  almond: [.0125, .0052, 16],                           // half length, half height (m), slant (degrees, inner corner low)
  mouth: { y: -.052, back: .08, depth: .06 },          // the jaw line's height, how far back it reaches, how far it drops
  crack: { from: [.004, .07], to: [.024, .018] }       // down the mask and through his left eye
};

/** The jaw for the vertex shader: points under the mouth line, ahead of the head, drop with uJaw. */
export const JAW_VERTEX = /* glsl */`
#ifdef KING_JAW
{
  float under = (1. - smoothstep(uJawLine.x - .006, uJawLine.x + .004, aHead.y)) * smoothstep(-uJawLine.y, -uJawLine.y * .6, aHead.z);
  transformed += uJawDrop * under * uJaw * smoothstep(.1, .35, aHeadWeight);
  vHead = aHead; vHeadW = aHeadWeight;
}
#endif`;

/** The varyings and inputs the painted face needs, for both shaders of the King's skin (shadow.js HEAD). */
export const KING_FACE_HEAD = /* glsl */`
#ifdef KING_JAW
varying vec3 vHead; varying float vHeadW;
uniform float uKBurn, uKCrack, uKLid; uniform vec2 uKGaze;
#endif
`;

const f = v => v.toFixed(4);
const [EYE_A, EYE_B, EYE_SLANT] = KING_FACE.almond;
/** The eyes and the crack, painted in the mask (shadow.js ALBEDO + KING_EYES): position only, never the normals. */
export const KING_EYES = /* glsl */`
#ifdef KING_JAW
if (vHeadW > .5 && vHead.z > -.05) {
  vec2 fp = vHead.xy;
  float emb = uKBurn * (1. - smoothstep(.2, .7, uKCrack));
  for (int i = 0; i < 2; i++) {
    float side = i == 0 ? 1. : -1.;
    vec2 c = vec2(side * ${f(KING_FACE.eyes[0][0])}, ${f(KING_FACE.eyes[0][1])});
    // The almond's own frame: u along it, v across; the inner corner (toward the nose) lower.
    float an = side * ${f(EYE_SLANT * Math.PI / 180)};
    vec2 d = fp - c, uv = vec2(d.x * cos(an) + d.y * sin(an), -d.x * sin(an) + d.y * cos(an));
    float k = clamp(abs(uv.x) / ${f(EYE_A)}, 0., 1.);
    float halfH = ${f(EYE_B)} * (1. - k * k);
    float inside = min(${f(EYE_A)} - abs(uv.x), halfH - abs(uv.y));          // > 0 inside the almond
    float fw = max(fwidth(inside), 1e-5);
    float shape = smoothstep(-fw, fw, inside);
    // The ember: a hot core, falling off to the almond's edge, a weak glow on the socket's walls round it.
    float core = 1. - smoothstep(0., 1., length(uv / vec2(${f(EYE_A)}, ${f(EYE_B)})) * 1.1);
    float walls = (1. - smoothstep(0., ${f(EYE_B * 1.6)}, -inside)) * (1. - shape);
    glow += vec3(2.6, .85, .16) * (shape * (.45 + 1.6 * core) + walls * .22) * emb;
    if (shape > .02) diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * .25, shape * emb);
    // His left eye, when the mask cracks: one old human eye in the same almond.
    if (i == 0 && uKCrack > .02) {
      // A larger almond than the ember's (one old eye must read at head-and-shoulders), its own opening.
      vec2 e = uv / vec2(${f(EYE_A * 1.15)}, ${f(EYE_B * 1.15)});   // -1..1 across the almond: the ember's, a little larger
      float hk = clamp(abs(e.x), 0., 1.);
      float hin = min(1. - abs(e.x), (1. - hk * hk) - abs(e.y));
      float hw = max(fwidth(hin), 1e-4);
      float hshape = smoothstep(-hw, hw, hin);
      // The socket round it in deep shadow, so the eye has a frame and depth.
      float rim = (1. - smoothstep(0., .45, -hin)) * (1. - hshape);
      diffuseColor.rgb *= 1. - .75 * rim * uKCrack;
      float lid = mix(1.05, -1.05, uKLid) - .5 * e.x * e.x;           // the upper lid, a second curve that comes down
      float opened = hshape * smoothstep(-.06, .06, lid - e.y);
      // The look moves the iris, kept so that seven tenths of it stay in the opening.
      vec2 g = clamp(uKGaze, vec2(-.45, -.25), vec2(.45, .25));
      vec2 q = (e - g) * vec2(${f(EYE_A / EYE_B)}, 1.);               // round in metres, not in almond units
      float rr = length(q), ir = .68;
      float iris = 1. - smoothstep(ir - .06, ir + .02, rr), pupil = 1. - smoothstep(.28, .34, rr);
      // The white greyer toward the corners, darker under the upper lid.
      vec3 white = mix(vec3(.82, .74, .70), vec3(.46, .43, .44), smoothstep(.35, .95, abs(e.x)));
      vec3 col = mix(white, vec3(.30, .38, .45), iris);
      col = mix(col, col * .5, smoothstep(ir - .2, ir, rr) * iris);        // the iris's dark ring
      col = mix(col, vec3(.02), pupil);
      col *= 1. - .5 * smoothstep(lid - .62, lid - .05, e.y);               // the lid's soft shadow over the top third
      col *= 1. - .7 * (1. - smoothstep(.0, .14, lid - e.y));                // the upper lid's edge, a thin darker line
      float glint = (1. - smoothstep(.1, .16, length(q - vec2(.28, .3)))) * iris;
      diffuseColor.rgb = mix(diffuseColor.rgb, col, opened * uKCrack);
      glow *= 1. - uKCrack * max(hshape, rim);                              // no ember in or round the human eye
      glow += vec3(.6, .65, .75) * glint * opened * uKCrack * 1.2 + col * opened * uKCrack * .18;   // a little self-light
    }
  }
  // The crack: a jagged line of ember down the mask and through his left eye, wider at the eye.
  if (uKCrack > .02) {
    vec2 ca = vec2(${f(KING_FACE.crack.from[0])}, ${f(KING_FACE.crack.from[1])}), cb = vec2(${f(KING_FACE.crack.to[0])}, ${f(KING_FACE.crack.to[1])});
    vec2 ab = cb - ca;
    float t = dot(fp - ca, ab) / dot(ab, ab);
    vec2 nrm = normalize(vec2(-ab.y, ab.x));
    float off = dot(fp - ca, nrm) + (.0024 * sin(t * 17.) + .001 * sin(t * 43.)) * (1. - smoothstep(.75, 1., t));
    float width = uKCrack * (.0007 + .0016 * clamp(t, 0., 1.));
    float line = abs(off), fl = max(fwidth(line), 1e-5);
    float inCrack = (1. - smoothstep(width - fl, width + fl, line)) * step(0., t) * step(t, 1.);
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.02, .01, .01), inCrack);
    glow += vec3(2.2, .6, .1) * inCrack * (1. - smoothstep(0., width * .7, line)) * .8;
  }
}
#endif`;

/**
 * The King's face on his head bone. body: his skinned mesh (its material gets the jaw), bones: by name without
 * mixamorig. Returns its controls; update(dt) each frame after the mixer.
 */
export function makeKingFace(body, bones, material) {
  const head = bones.Head;
  if (!head) return null;
  const skeleton = body.skeleton, headIndex = skeleton.bones.indexOf(head);
  // Each point's place in the head bone's space at rest, and how much the head carries it: what the jaw needs.
  const g = body.geometry, count = g.attributes.position.count;
  const inHead = new Float32Array(count * 3), weight = new Float32Array(count);
  const toHead = new THREE.Matrix4().copy(skeleton.boneInverses[headIndex]).multiply(body.bindMatrix), p = new THREE.Vector3();
  const si = g.attributes.skinIndex, sw = g.attributes.skinWeight;
  for (let i = 0; i < count; i++) {
    p.fromBufferAttribute(g.attributes.position, i).applyMatrix4(toHead).toArray(inHead, i * 3);
    for (let k = 0; k < 4; k++) if (si.getComponent(i, k) === headIndex) weight[i] += sw.getComponent(i, k);
  }
  // The face's frame: the model's forward (+X), up (+Y) and his left (-Z), at bind, carried into the head's space.
  const rel = new THREE.Matrix4().copy(body.matrix);
  for (let o = body.parent; o && o.parent && !o.isScene; o = o.parent) rel.premultiply(o.matrix);
  const meshToModel = rel, modelToHead = new THREE.Matrix4().copy(toHead).multiply(new THREE.Matrix4().copy(meshToModel).invert());
  const dir = v => v.transformDirection(modelToHead);
  const fwd = dir(new THREE.Vector3(1, 0, 0)), up0 = dir(new THREE.Vector3(0, 1, 0));
  const left = new THREE.Vector3().crossVectors(up0, fwd).normalize(), up = new THREE.Vector3().crossVectors(fwd, left).normalize();
  let front = -Infinity, origin = new THREE.Vector3();
  for (let i = 0; i < count; i++) if (weight[i] > .6) {
    p.fromArray(inHead, i * 3);
    const f = p.dot(fwd);
    if (f > front) { front = f; origin.copy(p); }
  }
  const basis = new THREE.Matrix4().makeBasis(left, up, fwd).setPosition(origin), toFace = basis.clone().invert();
  // Each point in the face frame, for the jaw.
  for (let i = 0; i < count; i++) p.fromArray(inHead, i * 3).applyMatrix4(toFace).toArray(inHead, i * 3);
  g.setAttribute('aHead', new THREE.BufferAttribute(inHead, 3));
  g.setAttribute('aHeadWeight', new THREE.BufferAttribute(weight, 1));
  const { mouth } = KING_FACE;
  // The jaw drops in the mesh's own space: down and a little back, in the model's frame.
  const modelToMesh = new THREE.Matrix4().copy(meshToModel).invert();
  const drop = new THREE.Vector3(-mouth.depth * .3, -mouth.depth, 0).applyMatrix4(modelToHead).sub(new THREE.Vector3().applyMatrix4(modelToHead));
  const headToMesh = new THREE.Matrix4().copy(toHead).invert(), dropMesh = drop.clone().applyMatrix4(headToMesh).sub(new THREE.Vector3().applyMatrix4(headToMesh));
  const jaw = { uJaw: { value: 0 }, uJawLine: { value: new THREE.Vector2(mouth.y, mouth.back) }, uJawDrop: { value: dropMesh } };
  Object.assign(material.userData.uniforms, jaw);
  material.defines = { ...material.defines, KING_JAW: 1 };
  material.needsUpdate = true;

  // The painted eyes and crack read these (KING_EYES in the mask's own material).
  const uniforms = { uKBurn: { value: 1 }, uKCrack: { value: 0 }, uKLid: { value: 0 }, uKGaze: { value: new THREE.Vector2() } };
  Object.assign(material.userData.uniforms, uniforms);

  // bow: degrees his head and neck lower toward where he faces (40: toward the kneeling Keeper); 0 is his pose.
  const want = { burn: 1, tilt: 0, crack: 0, crackSeconds: 1.6, bow: 0 };
  let speech = null, open = 0, burn = 1, tilt = 0, crack = 0, clock = 0, held = null, crackTime = 0, bow = 0;
  const bowed = [bones.Neck, bones.Head].filter(Boolean).map(bone => ({ bone, base: new THREE.Quaternion(), applied: null }));
  const neck = bones.Neck, bowFwd = new THREE.Vector3(), bowSide = new THREE.Vector3(), q1 = new THREE.Quaternion(), q2 = new THREE.Quaternion(), q3 = new THREE.Quaternion();
  // A turn about a world axis, kept by the bone's children.
  const turnWorld = (bone, axis, angle) => {
    bone.getWorldQuaternion(q2).premultiply(q3.setFromAxisAngle(axis, angle));
    bone.parent.getWorldQuaternion(q1).invert();
    bone.quaternion.copy(q1.multiply(q2));
    bone.updateMatrixWorld(true);
  };
  const euler = new THREE.Euler(), turn = new THREE.Quaternion();
  const king = {
    want,
    // No mesh of its own (the eyes are painted): his head bone is where eyes look to find him.
    mesh: head,
    feel() {}, listen() {},
    get speaking() { return !!speech; },
    /** Says a recorded line: the jaw opens with its shapes (slowly: a heavy jaw). */
    say(name) { speech = { shapes: visemesOf(name) ?? [], t: 0 }; },
    /** For a still picture: the jaw held open this much (null lets his voice drive it again). */
    holdJaw(k = null) { held = k; },
    /** After the mixer: jaw, eyes, the tilt of his head, the crack. */
    update(dt) {
      clock += dt;
      let target = 0;
      if (speech) {
        speech.t += dt;
        const cues = speech.shapes;
        let i = 0;
        while (i + 1 < cues.length && cues[i + 1][0] <= speech.t) i++;
        if (!cues.length || speech.t > cues[cues.length - 1][0] + .15) speech = null;
        else target = { A: 0, B: .25, C: .6, D: 1, E: .7, F: .35, G: .15, H: .5, X: 0 }[cues[i][1]] ?? 0;
      }
      open += ((held ?? target) - open) * Math.min(1, dt * 9);
      jaw.uJaw.value = open;
      // The eyes flare with his voice and with what he wants; they breathe a little always.
      burn += (want.burn + open * .5 - burn) * Math.min(1, dt * 5);
      uniforms.uKBurn.value = burn * (.9 + .1 * Math.sin(clock * 2.3));
      // The crack runs in the first fifth of the beat (about .3 s of 1.6), and closes as fast at the jolt.
      crack += (want.crack - crack) * Math.min(1, dt * 12);
      uniforms.uKCrack.value = crack;
      // The old eye: it looks at the Keeper, then down at the boy's lantern; it closes before the crack does.
      crackTime = want.crack > .5 ? crackTime + dt : 0;
      // Within the crack's time (want.crackSeconds, the story's beat): the Keeper for its first half, the lantern, then
      // the lid comes down over its last fifth.
      const beat = crackTime / (want.crackSeconds ?? 1.6);
      // The old eye looks at the real Keeper, then at the boy's lantern (his left hand): each target is carried into
      // the face's own frame and seen from the eye's middle.
      const actorsNow = globalThis.__actors ?? {};
      // The beat (lane story, 24 Dec): crack .0-.19, the eye on the Keeper .19-.56, on the lantern .56-.875, the lid .875-1.
      const lookAt = beat < .56 ? actorsNow.keeper?.point('head') : (actorsNow.tavi?.point('handL') ?? actorsNow.keeper?.point('head'));
      if (lookAt && crack > .02) {
        head.updateWorldMatrix(true, false);
        const inFace = head.worldToLocal(lookAt).applyMatrix4(toFace);
        const e = KING_FACE.eyes[0], dx = inFace.x - e[0], dy = inFace.y - e[1], dz = Math.max(.05, inFace.z);
        uniforms.uKGaze.value.set(Math.max(-1, Math.min(1, dx / dz * 1.6)), Math.max(-1, Math.min(1, dy / dz * 1.6)));
      } else uniforms.uKGaze.value.set(beat < .56 ? .3 : -.2, beat < .56 ? .1 : -.25);
      // Shut while the crack runs, open by .25, shut again from .875.
      uniforms.uKLid.value = beat < .19 ? 1 : beat < .25 ? 1 - (beat - .19) / .06 : Math.max(0, Math.min(1, (beat - .875) / .125));
      tilt += (want.tilt - tilt) * Math.min(1, dt * 4);
      if (tilt && !Math.abs(want.bow ?? 0)) head.quaternion.multiply(turn.setFromEuler(euler.set(0, 0, tilt * Math.PI / 180)));
      // The bow: slow down (about .5 s), a snap back up (about .08 s). About the model's own side, in the world: the
      // head bone is turned 45 degrees in the model, so its own axes would roll, not nod.
      // A clip may not move his neck and head every frame: last frame's bow comes off first, so it never piles up.
      for (const c of bowed) if (c.applied && c.bone.quaternion.equals(c.applied)) c.bone.quaternion.copy(c.base);
      for (const c of bowed) c.applied = null;
      const goal = want.bow ?? 0;
      bow += (goal - bow) * Math.min(1, dt / (goal > bow ? .5 : .08));
      if (Math.abs(bow) > .01) {
        for (const c of bowed) c.base.copy(c.bone.quaternion);
        body.parent.updateWorldMatrix(true, false);
        bowFwd.set(1, 0, 0).transformDirection(body.parent.matrixWorld).setY(0).normalize();  // the model looks down +X
        bowSide.crossVectors(new THREE.Vector3(0, 1, 0), bowFwd).normalize();               // turning about it lowers the face
        if (neck) turnWorld(neck, bowSide, bow * .45 * Math.PI / 180);   // about up x forward: forward turns toward down
        turnWorld(head, bowSide, bow * .55 * Math.PI / 180);
        for (const c of bowed) c.applied = c.bone.quaternion.clone();
      }
    },
    dispose() {}
  };
  (globalThis.__faces ??= { source: null, live: {} }).live.king = king;
  // His hands, for the Keeper who holds them (src/view/acting.js HoldKing).
  (globalThis.__actors ??= {}).king = {
    name: 'king',
    point(part) {
      const b = { handL: bones.LeftHand, handR: bones.RightHand, head, chest: bones.Spine2 }[part];
      return b ? b.getWorldPosition(new THREE.Vector3()) : null;
    }
  };
  return king;
}
