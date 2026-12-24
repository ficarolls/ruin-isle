// The shore after the night, at first light: Tavi wakes in the foam with the broken sword, the Keeper's cloak lies
// wet beside him. He gets up, takes it, puts it on (far too long for him) and stands at the water's edge with the dead
// temple in one line with him: "I'll bring you back." The eye draws back to the menu's picture. Hope and loss, no hurry.
// A shot is a function of the scene's own time, so a skip or a slow device never changes what is seen.
// The scene tells the view what to show through its `look`, never through the run (recordings stay true): `pose` (a
// clip held at a share), `cape` (his own short cape hidden), `mantle` ('plain': undyed), `sword` ('broken': the
// fragment), `dead` (the temple dark, no beam). Tavi's own look comes back while the eye is far away.
import * as THREE from 'three';
import { bodyCapsules, makeDrape } from '../../cloth.js';
import { clamp } from '../../../geometry.js';
import { height } from './land.js';
import { PLACES } from '../../../levels/meadow/land.js';
import { dawn } from './dawn.js';

// Where he wakes: on the wet sand above the foam. The cloak lies a step away, half in the foam.
const WAKE = { x: -11.35, z: 107.95 };
const CLOAK = { x: -12.5, z: 108.75, turn: .9 };
// The menu's picture: out over the sea, the hero small in the cove, the path up the cliff, the far temple above it.
const REST = { at: new THREE.Vector3(-14, 10.5, 131), to: new THREE.Vector3(-14, 5, 80), lens: 38 };
// The beats, in seconds: the water clears on him lying; he gets up; he lifts the fragment and looks at it: for a
// second its missing half stands there as pale gold light, then shrinks to the living glow at the break ("Broken... but
// the fire in it is not."); he takes the cloak; it goes on; (with SWORD_RESTORED the light comes back and becomes the
// plain sword); he turns to the temple and the eye stands far out over the sea behind him; the line; the eye draws
// back; his own look comes back.
const B = { up: 4.6, stood: 7.1, shard: 7.3, said: 7.9, take: 10.9, lift: 11.8, wear: 12.3, worn: 13.5, whole: 14.2, face: 15.7, far: 15.7, line: 16.5, back: 19.3, own: 20.5, long: 22.3 };
/**
 * The switch the island's part turns off (it gives Tavi back his blade later): on, the shore ends with the light becoming
 * the plain sword he carries in the meadow today, so the prologue stands alone; off, he keeps the shard with its glow.
 */
export const SWORD_RESTORED = true;
export const SHORE_LONG = B.long;                // seconds; reduced motion keeps the same beats
const ease = t => t * t * (3 - 2 * t);
const part = (t, a, b) => ease(clamp((t - a) / (b - a), 0, 1));
// The Keeper's cloak on a boy: narrower than on the Keeper, as long as his, so its hem lies on the sand behind Tavi.
const WIDE = .86, DEEP = .85, SHOULDER = 1.21;

/** How the scene shows Tavi and the temple: never in the run, so recordings and saves do not see it. */
export function makeLook() {
  return { pose: null, cape: true, mantle: '', sword: '', dead: false, blade: 0, raise: 0, hand: null };
}
function plainLook(look) { look.pose = null; look.cape = true; look.mantle = look.sword = ''; look.blade = 0; look.raise = 0; }

/** `file`: public/cloak.glb, the Keeper's own cloak (tools/cloak.py) in its collar frame: +Y up, its back toward +Z. */
export function makeShore({ toon }, file, look = makeLook()) {
  const group = new THREE.Group();
  const source = [];
  file.scene.updateMatrixWorld(true);
  file.scene.traverse(o => { if (o.isMesh) source.push(o); });
  const found = source[0];
  // The file is quantized: plain floats here, in the collar frame, so the scene can move every point each frame.
  const geometry = new THREE.BufferGeometry(), plainOf = (a, n) => {
    const out = new Float32Array(a.count * n);
    for (let i = 0; i < a.count; i++) for (let c = 0; c < n; c++) out[i * n + c] = a.getComponent(i, c);
    return new THREE.BufferAttribute(out, n);
  };
  geometry.setAttribute('position', plainOf(found.geometry.attributes.position, 3));
  geometry.setAttribute('uv', plainOf(found.geometry.attributes.uv, 2));
  geometry.setIndex(found.geometry.index.clone());
  geometry.applyMatrix4(found.matrixWorld);
  geometry.computeVertexNormals();
  geometry.computeBoundingBox();
  const rest = geometry.attributes.position.array.slice(), count = rest.length / 3, top = geometry.boundingBox.max.y, low = geometry.boundingBox.min.y;
  geometry.attributes.position.setUsage(THREE.DynamicDrawUsage);
  const wet = { value: 1 };
  const cloak = new THREE.Mesh(geometry, toon({ key: 'shore-cloak', map: found.material.map, side: THREE.DoubleSide, head: 'uniform float uWet;\n',
    uniforms: { uWet: wet },
    // Soaked: darker, a little colder, until it has hung in the air a while.
    albedo: 'diffuseColor.rgb *= mix(vec3(1.), vec3(.52, .46, .5), uWet);' }));
  cloak.frustumCulled = false;
  cloak.castShadow = cloak.receiveShadow = true;
  cloak.visible = false;
  group.add(cloak);
  // The blade of light: the fragment's missing half as pale gold, see-through light, from the break (.30 in the hand's
  // frame, where the hero view's fracture lies) to where the tip was (1.22). Not steel and not flame: a flame blade is
  // a power the King took. It stands on the hand the hero view hands over in look.hand.
  const BREAK = .30, TIP = 1.22, lightLength = { value: 0 };
  const lightShape = new THREE.BufferGeometry();
  {
    const at = [], v = [];
    for (const [a, b] of [[1, 0], [0, 1]]) {            // two crossed cards, so it reads from every side
      const w = .075, base = at.length / 3;
      at.push(-w * a, BREAK, -w * b, w * a, BREAK, w * b, w * .2 * a, TIP, w * .2 * b, -w * .2 * a, TIP, -w * .2 * b);
      v.push(0, 0, 1, 0, 1, 1, 0, 1);
      lightShape.setIndex([...(lightShape.index?.array ?? []), base, base + 1, base + 2, base, base + 2, base + 3]);
    }
    lightShape.setAttribute('position', new THREE.Float32BufferAttribute(at, 3));
    lightShape.setAttribute('uv', new THREE.Float32BufferAttribute(v, 2));
  }
  const lightBlade = new THREE.Mesh(lightShape, new THREE.ShaderMaterial({
    uniforms: { uLength: lightLength, uTime: { value: 0 } }, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
    vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `varying vec2 vUv; uniform float uLength, uTime;
void main() {
  float along = vUv.y, edge = 1. - abs(vUv.x - .5) * 2.;
  if (along > uLength) discard;
  float core = smoothstep(.0, .7, edge), shimmer = .85 + .15 * sin(along * 40. - uTime * 6.);
  float a = core * (.35 + .65 * (1. - smoothstep(uLength - .15, uLength, along))) * shimmer;
  // Gold of its own (a phone's tier draws no glow: white light would come out grey).
  gl_FragColor = vec4(vec3(1., .78, .36) * a * 2.1, a);
}` }));
  lightBlade.matrixAutoUpdate = false;
  // Its place comes from the hand of the picture being drawn (the hero is posed after the scene's step).
  lightBlade.onBeforeRender = () => { if (look.hand) lightBlade.matrixWorld.copy(look.hand); };
  lightBlade.frustumCulled = false;
  lightBlade.visible = false;
  group.add(lightBlade);
  const sand = Math.max(.05, height(CLOAK.x, CLOAK.z)), ground = Math.max(.05, height(WAKE.x, WAKE.z));
  const hand = new THREE.Vector3(), eye = new THREE.Vector3(), aim = new THREE.Vector3(), far = new THREE.Vector3();
  // The worn cloth hangs from the shape found here and stays out of him (src/view/cloth.js).
  const at = new Float32Array(rest.length), drape = makeDrape(geometry, rest, top, low);
  let capsules = null, bonesNow = null, clothAt = -1;
  // For the lab's check that nothing comes through the cloak's back: his arms and hands, and his way.
  const facing = new THREE.Vector3(0, 0, 1);
  let wornNow = 0;
  (globalThis.__clothChecks ??= {}).shore = { mesh: cloak, facing, get on() { return wornNow > .999; }, points() {
    const out = [];
    if (!bonesNow) return out;
    for (const side of ['Left', 'Right']) {
      const [arm, fore, hand] = ['Arm', 'ForeArm', 'Hand'].map(n => bonesNow[`mixamorig${side}${n}`]);
      if (!arm || !fore || !hand) continue;
      const a = arm.getWorldPosition(new THREE.Vector3()), b = fore.getWorldPosition(new THREE.Vector3()), c = hand.getWorldPosition(new THREE.Vector3());
      for (const k of [.5, 1]) out.push({ name: `${side} upper arm ${k}`, at: a.clone().lerp(b, k) });
      for (const k of [.33, .66, 1]) out.push({ name: `${side} forearm ${k}`, at: b.clone().lerp(c, k) });
    }
    return out;
  } };
  const lc = Math.cos(CLOAK.turn), ls = Math.sin(CLOAK.turn), restTo = new THREE.Vector3();
  let posedAt = -1, posedTime = -1, posedTurn = 0;

  // Three shapes of the same cloth, blended by the scene: lying wet in the foam, hanging from his fist, worn.
  function pose(t, time, h) {
    const lift = part(t, B.take, B.lift), wear = part(t, B.lift, B.worn);
    const toss = Math.sin(Math.PI * clamp((t - B.lift) / (B.worn - B.lift), 0, 1));
    const fx = h.fx, fz = h.fz, y0 = h.y ?? ground;
    const rx = -fz, rz = fx, bx = -fx, bz = -fz;         // his right, his back
    for (let k = 0; k < count; k++) {
      const X = rest[k * 3], Y = rest[k * 3 + 1] - top, Z = rest[k * 3 + 2], v = -Y / (top - low);
      // Lying: spread on the sand along its length, a few slow folds, the foam lifting its far end.
      const fold = Math.sin(X * 7 + Y * 2.3) * .035 + Math.max(0, Math.sin(Y * 4.1 - X * 2)) * .05;
      const wash = Math.sin(time * 1.6 - v * 3) * .03 * v;
      const ax = X * 1.1, az = -Y * .85;
      let x = CLOAK.x + ax * lc - az * ls, z = CLOAK.z + ax * ls + az * lc, y = sand + .03 + Z * .1 + fold + wash;
      // Hanging from the fist: gathered at the top, open below; what is longer than his arm is high pools on the sand.
      const gather = .2 + .8 * Math.min(1, v * 2.2), drop = -Y * .95;
      const hy = Math.max(sand + .02, hand.y - drop), pool = Math.max(0, drop - hand.y + sand) * .6;
      const hx = hand.x + rx * X * WIDE * gather + bx * (Z * DEEP * .5 + pool), hz = hand.z + rz * X * WIDE * gather + bz * (Z * DEEP * .5 + pool);
      x += (hx - x) * lift; y += (hy - y) * lift; z += (hz - z) * lift;
      if (wear > 0) {
        // Worn: the Keeper's mantle and clasp on his shoulders, the cloak down his back; the hem trails on the sand.
        let wy = y0 + SHOULDER + Y, back = -.02 + Z * DEEP;
        const under = y0 + .025 - wy;
        if (under > 0) { wy = y0 + .025 + Math.min(.02, under * .05); back += under * .95; }
        back += Math.sin(time * 1.2 + Y * 2.2) * .035 * v;
        const up = toss * .25 * (1 - v);
        const wx = h.x + rx * X * WIDE + bx * back, wz = h.z + rz * X * WIDE + bz * back;
        x += (wx - x) * wear; y += (wy + up - y) * wear; z += (wz - z) * wear;
      }
      at[k * 3] = x; at[k * 3 + 1] = y; at[k * 3 + 2] = z;
    }
    wornNow = wear;
    // Worn (or going on), the cloth hangs and keeps out of him; lying or in his fist it is the shape itself.
    if (wear > 0 && bonesNow) {
      capsules ??= bodyCapsules(bonesNow, 1);   // full size: his arm lifting the fragment stays under the cloth
      const dt = clothAt < 0 ? 1 / 60 : Math.max(0, Math.min(.05, time - clothAt));
      clothAt = time;
      drape.step(at, capsules.update(), dt || 1 / 60);
    } else {
      drape.reset();
      geometry.attributes.position.array.set(at);
      geometry.attributes.position.needsUpdate = true;
      geometry.computeVertexNormals();
    }
    wet.value = 1 - .6 * part(t, B.lift, B.back);
  }

  /** The way to a point, as an order: straight on, slowing over its last half metre; null once there. */
  function toward(h, x, z, stop = .05) {
    const gx = x - h.x, gz = z - h.z, d = Math.hypot(gx, gz);
    if (d <= stop) return null;
    const pace = Math.min(1, .25 + d);
    return { x: gx / d * pace, z: gz / d * pace };
  }
  /** A small step that only turns him to face (x, z). */
  function face(h, x, z) {
    const gx = x - h.x, gz = z - h.z, d = Math.hypot(gx, gz);
    return gx / d * h.fx + gz / d * h.fz > .995 ? null : { x: gx / d * .08, z: gz / d * .08 };
  }
  const temple = PLACES.temple;

  return {
    group, long: SHORE_LONG, beats: B, mood: dawn, look,
    reset() { cloak.visible = false; lightBlade.visible = false; posedAt = -1; drape.reset(); clothAt = -1; },
    /** The player takes Tavi: his own cape, mantle and sword, a living temple; the scene's cloak goes. */
    release() {
      cloak.visible = false;
      lightBlade.visible = false;
      plainLook(look);
      look.dead = false;
    },
    /** How much of the picture shows: the dawn comes slowly out of the dark water; reduced motion dips at each cut. */
    shows(t, calm) {
      const dawn = clamp((t - .5) / 1.8, 0, 1);
      if (!calm) return dawn;
      const dip = c => clamp(Math.abs(t - c) / .3 - .2, 0, 1);
      return Math.min(dawn, dip(B.up), dip(B.wear), dip(B.face), dip(B.back));
    },
    /**
     * One step of the scene at time t (seconds). Writes the shot into rig.shot and the look, and gives
     * the order the hero walks by, or null. `time` is the picture's clock for the foam and the cloth.
     * Reduced motion (calm) keeps the beats and drops the movement: each beat is held still.
     */
    frame(t, time, run, rig, calm, bones = null) {
      if (bones !== bonesNow) { bonesNow = bones; capsules = null; }
      facing.set(run.hero.fx, 0, run.hero.fz).normalize();
      const h = run.hero, s = rig.shot, tall = rig.camera.aspect < 1;
      // Reduced motion: every beat its own still picture: up, the light, the glow, the cloak, (the sword), the far eye.
      const k = calm ? (t < B.up ? 0 : t < B.shard ? B.stood : t < B.shard + 1.6 ? B.shard + .6 : t < B.take ? B.shard + 2.6 : t < B.wear ? B.take
        : t < B.whole ? B.worn : t < B.face ? (SWORD_RESTORED ? B.whole + .4 : B.worn) : t < B.back ? B.line : B.long) : t;
      const y = h.y ?? ground;
      // His own look comes back while the eye is far out over the sea; the temple stays dead until the player takes him.
      look.dead = true;
      if (k < B.own) {
        // The fragment, until the light (with SWORD_RESTORED) has become the whole sword.
        look.sword = SWORD_RESTORED && k >= B.whole + .55 ? '' : 'broken';
        look.cape = false;
        look.mantle = 'plain';
        cloak.visible = true;
        hand.set(h.x + h.fx * .3 - h.fz * .2, y + .9, h.z + h.fz * .3 + h.fx * .2);
        // The cloth moves only when the scene or the foam's clock does: a still callback costs nothing.
        const turned = h.fx * 7 + h.fz;
        if (k !== posedAt || turned !== posedTurn || !calm && time !== posedTime) { pose(k, calm ? 0 : time, h); posedAt = k; posedTime = time; posedTurn = turned; }
      } else {
        plainLook(look);
        cloak.visible = false;
        // Switched off, the shard stays his to the end of the scene (what the meadow then gives him is the island's).
        if (!SWORD_RESTORED) look.sword = 'broken';
      }
      // Up from the foam; then the fragment lifted before his eyes (a sword's wind-up held, his look on the blade).
      const lifted = part(k, B.stood, B.shard + .3) * (1 - part(k, B.take - 1.1, B.take - .5));
      look.pose = k < B.stood ? { clip: 'GetUp', at: part(k, B.up, B.stood) } : k < B.take - .5 ? { clip: 'Cheer', at: .3 * lifted } : null;
      // The blade held forward and out from his shoulder, free of his hair; his eyes go up to the light (the hero view).
      look.raise = k < B.stood ? 0 : lifted;
      // The blade of light: up out of the break for a second, then back down into the glow; with the switch it comes
      // once more after the cloak and the plain sword is there when it goes.
      const rise = part(k, B.shard + .2, B.shard + .55) * (1 - part(k, B.shard + 1.6, B.shard + 2.4));
      const again = SWORD_RESTORED ? part(k, B.whole, B.whole + .5) * (1 - part(k, B.whole + .55, B.whole + .9)) : 0;
      look.blade = Math.max(rise, again);
      lightLength.value = look.blade;
      lightBlade.material.uniforms.uTime.value = time;
      lightBlade.visible = look.blade > .01 && !!look.hand;
      if (lightBlade.visible) lightBlade.matrix.copy(look.hand);
      s.free = true;
      s.on = 1;
      // Where he is led: down to the foam in the dark, lying toward the sea; to the cloak; then to face the temple.
      let order = null;
      if (t < B.up) order = toward(h, WAKE.x, WAKE.z) ?? face(h, WAKE.x, WAKE.z + 5);
      else if (t >= B.take - .5 && t < B.take) order = toward(h, CLOAK.x + .45, CLOAK.z - .35, .08);
      else if (t >= B.worn && t < B.far) order = face(h, temple.x, temple.z);
      if (k < B.stood) {
        // Low at the water's edge, from the side: his profile on the wet sand, the hand round the hilt with the glimmer
        // at the break, the cloak beyond him. A slow push in; as he gets up the eye rises and steps back with him.
        // Calm and wide, well back from him: the eye never comes into the boy's body (a fresh player saw it do so).
        const push = part(k, 0, B.up), rise = part(k, B.up, B.stood), away = (tall ? 4.8 : 2.6) + rise * 1.2;
        eye.set(WAKE.x + (1.3 - push * .1) * away, ground + .55 + rise * .7, WAKE.z - .3 - rise * .2);
        aim.set(WAKE.x, ground + .2 + rise * .7, WAKE.z + (tall ? .3 : -.15));
        s.lens = tall ? 54 : 40;
      } else if (k < B.take) {
        // The fragment: from the sea side at the height of his hands, the sand and the cliff behind (against the low sun
        // the pale light would vanish); the light stands up out of the break.
        // Far enough back to hold the light whole; tall, further and centred between the boy and the blade held out to
        // his right (the hero's frame: +X his left), the tip clear of a two-line caption too.
        const lean = part(k, B.stood, B.take), out = tall ? .55 * look.raise : 0;
        eye.set(h.x + (tall ? 1.5 : 1.7), y + 1.25, h.z + (tall ? 4.9 : 2.9));
        eye.y = Math.max(eye.y, height(eye.x, eye.z) + .6);
        aim.set(h.x + h.fx * .25 - h.fz * out, y + 1.3 + lean * .05 + out * .3, h.z + h.fz * .25 + h.fx * out);
        s.lens = tall ? 58 : 42;
      } else if (k < B.face) {
        // From the land side, looking out: behind him the sea, the low sun and the wide sky. He takes the cloak and
        // swings it on, then turns back toward the eye: the clasp at his throat, the hem on the sand. Head and hem in frame.
        // Well back and a little high, a calm wide frame: the whole boy, the cloak's hem and the sea round him.
        const g = part(k, B.take, B.face), away = tall ? 1.4 : 1;
        eye.set(h.x + .6, 0, h.z - (4.6 + g * .4) * away);
        eye.y = Math.max(y + 1.05 + g * .1, height(eye.x, eye.z) + .7);
        aim.set(h.x, y + .78, h.z + .4);
        s.lens = tall ? 56 : 40;
      } else {
        // Far out over the sea behind him, a long lens: the boy in the too-long cloak at the water's edge, the cliff, and
        // the dead temple on its hill in one line. Then the eye draws back to the menu's picture.
        // A cut to the far eye; it only drifts in a little until the line, then draws back home.
        const out = 1, home = part(k, B.back, B.long), drift = part(k, B.face, B.back);
        far.set(h.x + (tall ? 3 : 13), 9, 190 - drift * 6);
        eye.copy(far);
        aim.set(h.x + (temple.x - h.x) * (tall ? .05 : .12), tall ? 6.6 : 7.4, h.z - 60);
        restTo.copy(REST.to);
        if (tall) restTo.y -= 8;
        eye.lerp(REST.at, home);
        aim.lerp(restTo, home);
        const near = tall ? 54 : 40, long = tall ? 28 : 15, rest = tall ? 60 : REST.lens;
        s.lens = (near + (long - near) * out) * (1 - home) + rest * home;
      }
      s.at.copy(eye);
      s.to.copy(aim);
      return order;
    }
  };
}
