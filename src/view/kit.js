// What Tavi carries on the isle, built here from a few boxes and cylinders: the spear and the hammer on his back (in
// his hand for their blows), the Dawn's sun on his chest, the lantern at his belt and the gold heart of Halden's sword.
// Each piece is one mesh of one material: its colours in a vertex tint, its glow in a part number the shader reads.
// What to show comes from arms.js taviLook(run); the hero's view (hero.js) moves the pieces with his bones.
import * as THREE from 'three';
import { makeLantern } from './flick.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { toon } from './light.js';

// Parts: 0 plain, 1 the hammer's cracks, 2 the sun, 3 the lantern's flame, 4 the spear's gold head, 5 the sword's heart.
const KIT_GLSL = /* glsl */`
diffuseColor.rgb = vTint;
if (vPart > .5) {
  float k = vPart < 1.5 ? uCracks : vPart < 2.5 ? uDawnSun : vPart < 3.5 ? uLantern : vPart < 4.5 ? .35 + uCall : .3 + .4 * uHeart;
  // The hammer's cracks run as lines of fire through dark stone; the rest glows whole.
  float line = 1.;
  if (vPart < 1.5) {
    vec3 p = vKit * 26.;
    line = 1. - smoothstep(.02, .07, abs(vnoise(p.xy + p.z * .7) - .5));
    diffuseColor.rgb = mix(vTint, vec3(.12, .1, .1), line * k);
  }
  glow = mix(vTint, vec3(1.9, 1.15, .4), vPart < 1.5 ? 1. : .35) * line * k * (vPart < 1.5 ? 1.1 : 1.6);
}`;

const BROWN = [.36, .2, .1], DARK = [.13, .1, .09], GOLD = [1, .72, .3], STONE = [.22, .22, .24];

/** One piece of the kit: boxes and cylinders, each with its tint and part. */
function piece(parts) {
  const geometries = parts.map(({ g, tint, part = 0, at = [0, 0, 0], turn = [0, 0, 0] }) => {
    const geometry = g.index ? g.toNonIndexed() : g.clone();
    geometry.rotateX(turn[0]).rotateY(turn[1]).rotateZ(turn[2]).translate(...at);
    const n = geometry.attributes.position.count;
    geometry.setAttribute('aTint', new THREE.Float32BufferAttribute(Array.from({ length: n }, () => tint).flat(), 3));
    geometry.setAttribute('aPart', new THREE.Float32BufferAttribute(new Array(n).fill(part), 1));
    geometry.deleteAttribute('uv');
    return geometry;
  });
  const geometry = mergeGeometries(geometries);
  for (const g of geometries) g.dispose();
  return geometry;
}

const cylinder = (r, length, sides = 7) => new THREE.CylinderGeometry(r, r, length, sides);
const box = (x, y, z) => new THREE.BoxGeometry(x, y, z);

/** The spear, its butt at 0 and its head up +Y: 1.75 m. */
const spear = () => piece([
  { g: cylinder(.022, 1.5), tint: BROWN, at: [0, .75, 0] },
  { g: cylinder(.03, .05), tint: GOLD, at: [0, .02, 0] },
  { g: cylinder(.03, .05), tint: GOLD, at: [0, 1.48, 0] },
  { g: new THREE.OctahedronGeometry(.07), tint: GOLD, part: 4, at: [0, 1.62, 0], turn: [0, Math.PI / 4, 0] },
  { g: new THREE.ConeGeometry(.045, .2, 4), tint: GOLD, part: 4, at: [0, 1.74, 0] }
]);
// The octahedron is stretched into a leaf: done on the merged piece below.
function spearGeometry() {
  const g = spear(), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) if (p.getY(i) > 1.55 && p.getY(i) < 1.7) p.setY(i, 1.62 + (p.getY(i) - 1.62) * 1.9);
  g.computeVertexNormals();
  return g;
}

/** The hammer, the end of its handle at 0 and its head up +Y: .8 m, a head of stone bound in iron with cracks of fire. */
const hammer = () => piece([
  { g: cylinder(.026, .72), tint: BROWN, at: [0, .36, 0] },
  { g: cylinder(.034, .08), tint: DARK, at: [0, .05, 0] },
  { g: box(.36, .2, .2), tint: STONE, part: 1, at: [0, .78, 0] },
  { g: box(.05, .22, .22), tint: DARK, at: [-.1, .78, 0] },
  { g: box(.05, .22, .22), tint: DARK, at: [.1, .78, 0] }
]);

/** The Dawn on his chest: a disc and eight short rays. */
function sun() {
  const parts = [{ g: new THREE.CylinderGeometry(.045, .045, .012, 14), tint: GOLD, part: 2, turn: [Math.PI / 2, 0, 0] }];
  for (let i = 0; i < 8; i++) {
    const a = i / 8 * Math.PI * 2;
    parts.push({ g: box(.016, .05, .01), tint: GOLD, part: 2, at: [Math.sin(a) * .07, Math.cos(a) * .07, 0], turn: [0, 0, -a] });
  }
  return piece(parts);
}

/**
 * A plain stand-in for the lantern, until its model comes: a frame of four posts, a cap, a ring and a flame inside.
 * It hangs from its anchor (`LanternAnchor`) by the ring at 0.
 */
const lantern = () => piece([
  ...[[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([x, z]) => ({ g: box(.012, .11, .012), tint: DARK, at: [x * .04, -.1, z * .04] })),
  { g: box(.1, .02, .1), tint: BROWN, at: [0, -.04, 0] },
  { g: box(.1, .02, .1), tint: BROWN, at: [0, -.16, 0] },
  { g: new THREE.TorusGeometry(.022, .006, 5, 10), tint: DARK, at: [0, -.01, 0] },
  { g: box(.05, .07, .05), tint: GOLD, part: 3, at: [0, -.1, 0] }
]);

/** The gold heart in the guard of Halden's sword. */
const heart = () => piece([{ g: new THREE.OctahedronGeometry(.032), tint: GOLD, part: 5 }]);

/**
 * Tavi's kit, hung on his bones: `back` (the chest bone, for spear and hammer), `belt` (the hips, for the lantern),
 * `chest` (for the sun), `hand` (the group his sword is in, +Y along the blade from the grip).
 * The places are given in the hero's own frame at the rest pose (+Z ahead, +Y up, metres), whatever the bones' axes.
 */
export function makeKit({ group, bones, hand, fade, height, files = {} }) {
  const uniforms = { uFade: fade, uCracks: { value: 0 }, uDawnSun: { value: 0 }, uLantern: { value: 0 }, uCall: { value: 0 }, uHeart: { value: 0 } };
  const material = toon({ key: 'tavi-kit', ash: false, fade: true, head: 'varying vec3 vTint, vKit; varying float vPart; uniform float uCracks, uDawnSun, uLantern, uCall, uHeart;\n',
    vertexHead: 'attribute vec3 aTint; attribute float aPart;\n', vertex: 'vTint = aTint; vPart = aPart; vKit = position;',
    uniforms, albedo: KIT_GLSL });
  const mesh = (geometry, name) => {
    const m = new THREE.Mesh(geometry, material);
    m.name = name;
    m.castShadow = true;
    m.frustumCulled = false;
    return m;
  };
  group.updateMatrixWorld(true);
  const own = new THREE.Quaternion(), frame = group.getWorldQuaternion(new THREE.Quaternion()), turn = new THREE.Quaternion();
  /** An empty on `bone` at (x, y, z) of the hero's frame, turned by `euler` there; it follows the bone as it moves. */
  function anchor(bone, name, x, y, z, euler = [0, 0, 0]) {
    const a = new THREE.Group();
    a.name = name;
    bone.add(a);
    const scale = bone.getWorldScale(new THREE.Vector3()).x;
    a.scale.setScalar(1 / scale);
    a.quaternion.copy(bone.getWorldQuaternion(own).invert().multiply(frame).multiply(turn.setFromEuler(new THREE.Euler(...euler))));
    const at = new THREE.Vector3(x, y, z).multiplyScalar(height / 1.65).applyQuaternion(frame).add(group.getWorldPosition(new THREE.Vector3()));
    a.position.copy(bone.worldToLocal(at));
    return a;
  }
  const chestAt = bones.mixamorigSpine2.getWorldPosition(new THREE.Vector3()).sub(group.getWorldPosition(new THREE.Vector3()));
  const hipsAt = bones.mixamorigHips.getWorldPosition(new THREE.Vector3()).sub(group.getWorldPosition(new THREE.Vector3()));
  const y0 = chestAt.y * 1.65 / height, h0 = hipsAt.y * 1.65 / height;
  // Spear and hammer cross on his back, the spear's head up over his right shoulder, the hammer's over his left.
  const back = {
    // Laid over the cloak: leaning in at the top so the shaft follows the back, the butt out over the cloth.
    spear: anchor(bones.mixamorigSpine2, 'SpearOnBack', .05, y0 - .55, -.25, [.17, 0, -.48]),
    hammer: anchor(bones.mixamorigSpine2, 'HammerOnBack', -.04, y0 - .3, -.27, [.17, 0, .55])
  };
  const items = { spear: mesh(spearGeometry(), 'Tavi spear'), hammer: mesh(hammer(), 'Tavi hammer') };
  back.spear.add(items.spear);
  back.hammer.add(items.hammer);
  const sunMesh = mesh(sun(), 'Tavi sun');
  anchor(bones.mixamorigSpine2, 'SunOnChest', 0, y0 - .1, .15).add(sunMesh);
  // The lantern hangs at his right hip from an empty a file can fill: isle-cast's lantern replaces the stand-in.
  const belt = anchor(bones.mixamorigHips, 'LanternAnchor', -.16, h0 - .04, .05);
  // isle-cast's lantern with Flick in it (view/flick.js) where the isle loads its files; the stand-in elsewhere.
  const made = files.lantern && files.flick ? makeLantern(files.lantern, files.flick, fade) : null;
  const lanternMesh = made ? made.group : mesh(lantern(), 'Tavi lantern');
  // The real lantern is larger than the stand-in: it hangs a hand further out and forward, clear of the thigh and the
  // tunic, where the eye sees it from the front (the hero's frame: +X his left, +Z ahead).
  if (made) made.group.position.set(-.1, .02, .06);
  belt.add(lanternMesh);
  // Halden's sword brings his halo: soft sunlight behind head and shoulders, a broad faint disc with a warm rim, seen
  // from the fight camera behind him too. Only while he stands or lets the Dawn go.
  const haloAt = { value: 0 };
  const haloMesh = new THREE.Mesh(new THREE.PlaneGeometry(1.25, 1.25), new THREE.ShaderMaterial({
    uniforms: { uHalo: haloAt, uFade: fade }, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    // Faces the eye and stands behind the head as the eye sees it, from the camera behind him and in front alike.
    vertexShader: `varying vec2 vP;
void main() {
  vP = position.xy / .625;
  vec3 centre = (modelMatrix * vec4(0., 0., 0., 1.)).xyz;
  centre += normalize(centre - cameraPosition) * .32;
  vec4 at = viewMatrix * vec4(centre, 1.);
  at.xy += position.xy;
  gl_Position = projectionMatrix * at;
}`,
    fragmentShader: `uniform float uHalo, uFade; varying vec2 vP;
void main() {
  float r = length(vP);
  if (r > 1.) discard;
  float disc = (1. - smoothstep(.0, 1., r)) * .22, rim = (1. - smoothstep(.0, .16, abs(r - .8))) * .35;
  float a = (disc + rim) * uHalo * uFade;
  gl_FragColor = vec4(vec3(1.5, 1.05, .45) * a, a * .25);
}`
  }));
  haloMesh.name = 'Tavi halo';
  haloMesh.frustumCulled = false;
  haloMesh.renderOrder = 7;
  anchor(bones.mixamorigSpine2, 'HaloBehindHead', 0, y0 + .38, -.02).add(haloMesh);
  const heartMesh = mesh(heart(), 'Halden heart');
  heartMesh.position.set(0, .24, 0);
  hand.add(heartMesh);
  // Nothing shows until the isle asks for it: the apprentice of the old places carries none of this.
  for (const m of [items.spear, items.hammer, sunMesh, lanternMesh, heartMesh, haloMesh]) m.visible = false;
  // In the hand the grip is a third up the spear, near the end of the hammer's handle.
  const grips = { spear: -.55, hammer: -.04 };
  let held = null;

  return {
    material, items, lantern: lanternMesh, belt,
    /** Flick in his lantern (null without isle-cast's files): the leap's film holds him in the air for a moment. */
    flick: made?.flick ?? null, reseat: () => made?.reseat(), seat: made?.seatNode ?? null,
    /** The weapon now in his hand for its blow (spear or hammer), or null: the other hangs on his back. */
    hold(name) {
      if (name === held) return;
      if (held) { back[held].add(items[held]); items[held].position.set(0, 0, 0); items[held].scale.setScalar(1); }
      held = name === 'spear' || name === 'hammer' ? name : null;
      if (held) {
        // The hand's frame is the sword's size; a weapon keeps its own.
        const unit = hand.getWorldScale(new THREE.Vector3()).x / group.getWorldScale(new THREE.Vector3()).x;
        hand.add(items[held]);
        items[held].position.set(0, grips[held] / unit, 0);
        items[held].scale.setScalar(1 / unit);
      }
    },
    get held() { return held; },
    /**
     * look: arms.js taviLook(run); call: 1 as a weapon comes into the hand, falling to 0; halo: 0 to 1, eased by the hero;
     * flare: the lantern's flame flaring as Flick goes into it (the first meeting), 1 falling to 0;
     * lantern: { dt, home, door, speaking, mood, posed } for Flick and his lantern.
     */
    update(look, call, halo = 0, sheathed = false, flare = 0, lantern = {}) {
      // The lantern hangs at his hip on the isle, empty until Flick is found.
      lanternMesh.visible = true;
      items.spear.visible = look.back.spear || held === 'spear';
      items.hammer.visible = look.back.hammer || held === 'hammer';
      uniforms.uCracks.value = look.cracks;
      sunMesh.visible = look.sun > 0;
      uniforms.uDawnSun.value = look.sun;
      uniforms.uLantern.value = look.lantern + 2.2 * flare;
      made?.update(lantern.dt ?? 0, { lit: look.lantern * 1.6 + 2.6 * flare, home: lantern.home, door: lantern.door ?? 0,
        speaking: lantern.speaking, mood: lantern.mood, posed: lantern.posed, near: lantern.near ?? 0 });
      heartMesh.visible = look.blade.heart && held === null && !sheathed;
      haloAt.value = look.blade.heart ? halo : 0;
      haloMesh.visible = haloAt.value > .01;
      uniforms.uHeart.value = look.blade.glow;
      uniforms.uCall.value = call;
    }
  };
}
