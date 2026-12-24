// The Hollow King's face: no flesh, a pale mask. What it can do is little and must read far: a jaw that opens with his
// voice, two eyes that burn brighter when he takes or wants, a head that tilts. And once, at the end, a crack through
// the mask with old human eyes behind it: he was a Keeper too (the story lane shows it, card 11).
// The jaw opens in the vertex shader (src/view/shadow.js asks for JAW): the mask's points under the mouth line move
// down and back with uJaw, by how much of them the head bone carries. The eyes and the crack are one small mesh on the
// head bone. Positions are in the head bone's space, measured on public/shadow.glb (KING_FACE).
import * as THREE from 'three';
import { toon } from './light.js';
import { visemesOf } from '../app/visemes.js';

/** Where the King's face is, in the head bone's space of public/shadow.glb (metres of the model, 2 tall at rest). */
export const KING_FACE = {
  // Measured: the head bone's region of the mask runs y -.03..13, its front at z .13 near y .05, its middle at x -.015.
  // First guesses from that; looked at in the game's light before they are kept.
  eyes: [[.02, .075, .118], [-.05, .075, .118]],     // the sockets: x across (his left +), y up, z ahead
  eyeSize: .014,
  mouth: { y: .022, z: .11, depth: .035 },             // the jaw line, how far ahead the mask is there, how far it drops
  crack: { from: [.0, .13, .12], to: [-.03, .0, .125] }
};

/** The jaw for the vertex shader: points under the mouth line, ahead of the head, drop with uJaw. */
export const JAW_VERTEX = /* glsl */`
#ifdef KING_JAW
{
  float under = smoothstep(uJawLine.x + .015, uJawLine.x - .02, aHead.y) * smoothstep(uJawLine.y - .05, uJawLine.y, aHead.z);
  transformed += uJawDrop * under * uJaw * aHeadWeight;
}
#endif`;

const EYES = /* glsl */`
// The King's eyes: embers in the sockets; the crack's human eyes, pale and wet, look out only when it is open.
float r = length(vFace);
if (vPart < .5) {
  float core = 1. - smoothstep(.15, .55, r), halo = 1. - smoothstep(.3, 1., r);
  diffuseColor.rgb = vec3(0.);
  glow += vec3(2.6, .85, .16) * (core * 1.4 + halo * .35) * uBurn;
  if (halo * uBurn < .02) discard;
} else if (vPart < 1.5) {
  // The crack: a jagged line of ember through the mask, wider where it is open.
  float width = uCrack * (.25 + .75 * (1. - abs(vFace.y)));
  float line = abs(vFace.x + .18 * sin(vFace.y * 11.) + .08 * sin(vFace.y * 27.)) ;
  if (line > width + .02) discard;
  diffuseColor.rgb = vec3(.02, .01, .01);
  glow += vec3(2.2, .6, .1) * smoothstep(width + .02, width * .4, line) * (1. - smoothstep(0., width * .6, line)) * .8;
} else {
  // Behind the crack: an old human eye, grey-blue, wet, tired.
  float iris = 1. - smoothstep(.36, .42, r), pupil = 1. - smoothstep(.14, .18, r);
  vec3 eye = mix(vec3(.80, .78, .74), vec3(.38, .46, .52), iris);
  eye = mix(eye, vec3(.03), pupil);
  diffuseColor.rgb = eye;
  glow += vec3(.9) * (1. - smoothstep(.06, .1, length(vFace - vec2(.14, .16)))) * iris;
  if (r > 1. || uCrack < .3) discard;
}`;

/** A quad as two triangles, in a plane facing +z (the head's ahead), at `c` with half sizes w, h; uv −1..1; part. */
function quad(out, c, w, h, part) {
  const [x, y, z] = c, base = out.pos.length / 3;
  for (const [u, v] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
    out.pos.push(x + u * w, y + v * h, z);
    out.uv.push(u, v);
    out.part.push(part);
  }
  out.index.push(base, base + 1, base + 2, base, base + 2, base + 3);
}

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
  g.setAttribute('aHead', new THREE.BufferAttribute(inHead, 3));
  g.setAttribute('aHeadWeight', new THREE.BufferAttribute(weight, 1));
  const { mouth } = KING_FACE;
  const jaw = { uJaw: { value: 0 }, uJawLine: { value: new THREE.Vector2(mouth.y, mouth.z * .5) }, uJawDrop: { value: new THREE.Vector3(0, -mouth.depth, -mouth.depth * .3) } };
  Object.assign(material.userData.uniforms, jaw);
  material.defines = { ...material.defines, KING_JAW: 1 };
  material.needsUpdate = true;

  // Eyes and crack: one small mesh on the head bone.
  const out = { pos: [], uv: [], part: [], index: [] }, s = KING_FACE.eyeSize;
  for (const at of KING_FACE.eyes) quad(out, at, s * 2.2, s * 2.2, 0);
  const { from, to } = KING_FACE.crack, mid = from.map((v, i) => (v + to[i]) / 2), len = Math.hypot(from[0] - to[0], from[1] - to[1]);
  quad(out, [mid[0], mid[1], mid[2] + .004], .02, len / 2, 1);
  for (const at of KING_FACE.eyes) quad(out, [at[0] * .9, at[1], at[2] - .004], s * .9, s * .9, 2);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(out.pos, 3));
  geometry.setAttribute('_face', new THREE.Float32BufferAttribute(out.uv, 2));
  geometry.setAttribute('_part', new THREE.Float32BufferAttribute(out.part, 1));
  geometry.setIndex(out.index);
  const uniforms = { uBurn: { value: 1 }, uCrack: { value: 0 } };
  const eyesMaterial = toon({ key: 'king-eyes', transparent: true, head: 'uniform float uBurn, uCrack; varying float vPart; varying vec2 vFace;\n',
    vertexHead: 'attribute float _part; attribute vec2 _face;\n', vertex: 'vPart = _part; vFace = _face;', uniforms, albedo: EYES });
  eyesMaterial.depthWrite = false;
  const mesh = new THREE.Mesh(geometry, eyesMaterial);
  mesh.name = 'King eyes';
  mesh.frustumCulled = false;
  mesh.renderOrder = 4;
  head.add(mesh);

  const want = { burn: 1, tilt: 0, crack: 0 };
  let speech = null, open = 0, burn = 1, tilt = 0, crack = 0, clock = 0;
  const euler = new THREE.Euler(), turn = new THREE.Quaternion();
  const king = {
    mesh, want,
    feel() {}, listen() {},
    get speaking() { return !!speech; },
    /** Says a recorded line: the jaw opens with its shapes (slowly: a heavy jaw). */
    say(name) { speech = { shapes: visemesOf(name) ?? [], t: 0 }; },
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
      open += (target - open) * Math.min(1, dt * 9);
      jaw.uJaw.value = open;
      // The eyes flare with his voice and with what he wants; they breathe a little always.
      burn += (want.burn + open * .5 - burn) * Math.min(1, dt * 5);
      uniforms.uBurn.value = burn * (.9 + .1 * Math.sin(clock * 2.3));
      crack += (want.crack - crack) * Math.min(1, dt * 2.5);
      uniforms.uCrack.value = crack;
      tilt += (want.tilt - tilt) * Math.min(1, dt * 4);
      if (tilt) head.quaternion.multiply(turn.setFromEuler(euler.set(0, 0, tilt * Math.PI / 180)));
    },
    dispose() { head.remove(mesh); geometry.dispose(); eyesMaterial.dispose(); }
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
