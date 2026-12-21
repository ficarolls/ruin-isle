// The hero: our temple apprentice (Tripo model, Quaternius motions), a cape that swings on cloth, and a blade that leaves light.
import * as THREE from 'three';
import { joinSkins } from './batch.js';
import { NOISE, stone, toon, shared } from './light.js';
import { bladePoses, heroCues } from './effects.js';
import { dashLength } from '../sim.js';
import { levelOf } from '../levels/index.js';

const ease = (value, goal, rate, dt) => value + (goal - value) * (1 - Math.exp(-rate * dt));
export const HERO_SCALE = 1.65;
const SIDES = ['l', 'r'];
// The hero's skeleton is Mixamo's; the glTF loader drops the colon from its names.
const BONE = { hand: 'mixamorigRightHand', chest: 'mixamorigSpine2', hips: 'mixamorigHips', head: 'mixamorigHead',
  armL: 'mixamorigLeftArm', armR: 'mixamorigRightArm', legL: 'mixamorigLeftUpLeg', legR: 'mixamorigRightUpLeg',
  kneeL: 'mixamorigLeftLeg', kneeR: 'mixamorigRightLeg' };
// Chains down the cape, as tools/hero.py names them: right side, back, left side; five joints each, the last at the hem.
const CAPE = ['R', 'B', 'L'];
// The sprint's planted foot slides back at 3.54 model metres a second: at that pace the feet do not skate.
const RUN_SPEED = 3.54 * HERO_SCALE;
// How long the blade is in the world, the same as before.
const SWORD_SIZE = .75;
// Game phase and clip phase at the dive, ground contact, tumble, feet down and standing.
const ROLL_DIVE = [0, 0], ROLL_CONTACT = [.16, .2], ROLL_TUMBLE = [.38, .45],
  ROLL_FEET = [.70, .70], ROLL_UP = [1, 1];
const ROLL_ANCHORS = [ROLL_DIVE, ROLL_CONTACT, ROLL_TUMBLE, ROLL_FEET, ROLL_UP];
function rollClipPhase(phase) {
  const i = ROLL_ANCHORS.findIndex(([at]) => at >= phase);
  if (i <= 0) return phase;
  const [a, from] = ROLL_ANCHORS[i - 1], [b, to] = ROLL_ANCHORS[i];
  return from + (to - from) * (phase - a) / (b - a);
}

function makeFlame() {
  const at = [], uv = [], indices = [];
  for (let plane = 0; plane < 3; plane++) {
    const a = plane * Math.PI / 3, first = at.length / 3;
    for (let i = 0; i <= 14; i++) {
      const y = i / 14;
      for (let j = -1; j <= 1; j++) {
        at.push(Math.cos(a) * j, y, Math.sin(a) * j);
        uv.push(j, y);
      }
      if (i) for (let k = 0; k < 2; k++) {
        const v = first + i * 3 + k;
        indices.push(v - 3, v, v - 2, v - 2, v, v + 1);
      }
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(at, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geometry.setIndex(indices);
  const mesh = new THREE.Mesh(geometry, new THREE.ShaderMaterial({
    uniforms: { uTime: shared.uTime }, side: THREE.DoubleSide,
    vertexShader: `uniform float uTime; varying vec2 vFlame;
void main() {
  vFlame = uv;
  float y = position.y, beat = sin(y * 12. - uTime * 14.);
  float w = mix(.14, .30, smoothstep(.02, .25, y)) * (1. - smoothstep(.55, 1.06, y));
  vec3 p = vec3(position.x * w, .17 + y * 1.39, position.z * w);
  p.x += beat * y * y * .18;
  p.z += sin(y * 18. - uTime * 11.) * y * .095;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.);
}`,
    fragmentShader: `uniform float uTime; varying vec2 vFlame;
${NOISE}
void main() {
  float y = vFlame.y, x = abs(vFlame.x);
  float grain = vnoise(vec2(vFlame.x * 3.5, y * 9. - uTime * 4.));
  float tongue = .32 + grain * .69;
  if (x > tongue || y > .85 + grain * .14) discard;
  vec3 c = mix(vec3(1.65, .19, .018), vec3(1.8, .69, .05), 1. - smoothstep(.3, 1., x / tongue));
  float core = (1. - smoothstep(.12, .45, x)) * (1. - smoothstep(.52, .84, y));
  gl_FragColor = vec4(mix(c, vec3(2.6, 2.24, 1.32), core), 1.);
}`
  }));
  mesh.frustumCulled = mesh.visible = false;
  return mesh;
}

/** Longer legs, smaller head, narrower body: the toy becomes a traveller. Call after the mixer. */
export function shape(bones, s) {
  for (const side of SIDES) {
    bones[`upperleg${side}`].scale.set(s.leg, s.legs, s.leg);
    bones[`foot${side}`].scale.set(1 / s.leg, 1 / s.legs, 1 / s.leg);
    bones[`upperarm${side}`].scale.set(s.arm, s.arms, s.arm);
    bones[`hand${side}`].scale.set(1 / s.arm, 1 / s.arms, 1 / s.arm);
  }
  bones.spine.scale.set(s.body, s.tall, s.body);
  bones.head.scale.set(s.head / s.body, s.head / s.tall, s.head / s.body);
}

export function bonesOf(root) {
  const bones = {};
  root.traverse(o => { if (o.isBone) bones[o.name.replace(/[^a-z]/gi, '')] = o; });
  return bones;
}

/** Round shapes lose their facets: corners at one place share a normal unless the edge is sharp. */
export async function soften(geometry, breathe, sharp = .25) {
  const p = geometry.attributes.position, n = geometry.attributes.normal, out = new Float32Array(p.count * 3), spots = new Map();
  for (let i = 0; i < p.count; i++) {
    if (i % 1024 === 0) await breathe();
    const x = Math.round(p.getX(i) * 2000), y = Math.round(p.getY(i) * 2000), z = Math.round(p.getZ(i) * 2000);
    let row = spots.get(x);
    if (!row) spots.set(x, row = new Map());
    let column = row.get(y);
    if (!column) row.set(y, column = new Map());
    let spot = column.get(z);
    if (!spot) column.set(z, spot = []);
    spot.push(i);
  }
  let groups = 0;
  for (const row of spots.values()) for (const column of row.values()) for (const spot of column.values()) {
    if (groups++ % 1024 === 0) await breathe();
    for (const i of spot) {
      const nx = n.getX(i), ny = n.getY(i), nz = n.getZ(i);
      let x = 0, y = 0, z = 0;
      for (const j of spot) {
        const a = n.getX(j), b = n.getY(j), c = n.getZ(j);
        if (nx * a + ny * b + nz * c < sharp) continue;
        x += a; y += b; z += c;
      }
      const l = Math.hypot(x, y, z) || 1, k = i * 3;
      out[k] = x / l; out[k + 1] = y / l; out[k + 2] = z / l;
    }
  }
  geometry.setAttribute('normal', new THREE.BufferAttribute(out, 3));
}

/** A sheet or a ribbon of points held at one edge. Verlet, a few passes, a round body to lie on. */
class Cloth {
  constructor(columns, rows, gapX, gapY, material) {
    Object.assign(this, { columns, rows, gapX, gapY, flare: columns > 4 ? .85 : .3 });
    const n = columns * rows;
    this.at = new Float32Array(n * 3);
    this.was = new Float32Array(n * 3);
    this.pins = Array.from({ length: columns }, () => new THREE.Vector3());
    const geometry = new THREE.BufferGeometry(), index = [], uv = [];
    geometry.setAttribute('position', new THREE.BufferAttribute(this.at, 3).setUsage(THREE.DynamicDrawUsage));
    geometry.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage));
    for (let j = 0; j < rows; j++) for (let i = 0; i < columns; i++) {
      uv.push(i / (columns - 1), j / (rows - 1));
      if (i && j) { const a = j * columns + i, b = a - columns; index.push(b - 1, a - 1, b, b, a - 1, a); }
    }
    geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geometry.setIndex(index);
    this.mesh = new THREE.Mesh(geometry, material);
    this.mesh.frustumCulled = false;
    this.mesh.castShadow = this.mesh.receiveShadow = true;
    this.fresh = true;
  }
  tie(a, b, length) {
    const { at, columns } = this;
    const dx = at[b] - at[a], dy = at[b + 1] - at[a + 1], dz = at[b + 2] - at[a + 2], d = Math.hypot(dx, dy, dz) || 1e-5;
    const push = (d - length) / d, fa = a < columns * 3 ? 0 : b < columns * 3 ? 1 : .5, fb = b < columns * 3 ? 0 : a < columns * 3 ? 1 : .5;
    at[a] += dx * push * fa; at[a + 1] += dy * push * fa; at[a + 2] += dz * push * fa;
    at[b] -= dx * push * fb; at[b + 1] -= dy * push * fb; at[b + 2] -= dz * push * fb;
  }
  /** A still picture: no time passes, so nothing swings; the cloth is carried whole to where its pins are now. */
  pin() {
    const { at, was, columns, rows, pins } = this;
    const dx = pins[0].x - at[0], dy = pins[0].y - at[1], dz = pins[0].z - at[2];
    for (let k = 0; k < columns * rows * 3; k += 3) {
      at[k] += dx; at[k + 1] += dy; at[k + 2] += dz;
      was[k] += dx; was[k + 1] += dy; was[k + 2] += dz;
    }
    this.mesh.geometry.attributes.position.needsUpdate = true;
  }
  place() {
    const { at, was, columns, rows, pins } = this;
    for (let j = 0; j < rows; j++) for (let i = 0; i < columns; i++) {
      const k = (j * columns + i) * 3, p = pins[i];
      at[k] = was[k] = p.x; at[k + 1] = was[k + 1] = p.y - j * this.gapY; at[k + 2] = was[k + 2] = p.z;
    }
    this.fresh = false;
  }
  step(dt, force, body, floor, carry) {
    const { at, was, columns, rows, pins } = this, n = columns * rows;
    if (this.fresh) this.place();
    const h = Math.min(dt, .033), drag = Math.pow(.42, h);
    for (let k = columns * 3; k < n * 3; k += 3) {
      // Most of your own movement is simply taken along, the rest is drag.
      for (let a = 0; a < 3; a++) { const c = carry.getComponent(a) * .62; at[k + a] += c; was[k + a] += c; }
      const row = Math.floor(k / 3 / columns) / rows;
      for (let a = 0; a < 3; a++) {
        const now = at[k + a], v = (now - was[k + a]) * drag;
        was[k + a] = now;
        at[k + a] = now + v + force(a, row, k) * h * h;
      }
    }
    for (let i = 0; i < columns; i++) { at[i * 3] = pins[i].x; at[i * 3 + 1] = pins[i].y; at[i * 3 + 2] = pins[i].z; }
    for (let pass = 0; pass < 5; pass++) {
      for (let j = 1; j < rows; j++) for (let i = 0; i < columns; i++) {
        const k = (j * columns + i) * 3, wide = this.gapX * (1 + j / rows * this.flare);
        this.tie(k - columns * 3, k, this.gapY);
        if (i) this.tie(k - 3, k, wide);
        for (const ball of body) {
          const dx = at[k] - ball[0], dy = (at[k + 1] - ball[1]) * .55, dz = at[k + 2] - ball[2], d = Math.hypot(dx, dy, dz), r = ball[3];
          if (d < r && d > 1e-4) { at[k] += dx / d * (r - d); at[k + 1] += dy / d * (r - d); at[k + 2] += dz / d * (r - d); }
        }
        if (floor !== null && at[k + 1] < floor) at[k + 1] = floor;
      }
    }
    this.mesh.geometry.attributes.position.needsUpdate = true;
    this.mesh.geometry.computeVertexNormals();
  }
}

const q0 = new THREE.Quaternion(), q1 = new THREE.Quaternion(), q2 = new THREE.Quaternion(), q3 = new THREE.Quaternion();
const CAPE_BEND = 1.1;
const w1 = new THREE.Vector3(), w2 = new THREE.Vector3(), w3 = new THREE.Vector3(), w4 = new THREE.Vector3();

/** The fist closes round the hilt: the blade leaves on the thumb side, its edge leads with the knuckles. */
function gripIn(bones, hand) {
  const at = name => bones[`${BONE.hand}${name}1`].position;
  const up = w1.subVectors(at('Index'), at('Pinky')).normalize();
  const knuckles = w4.addVectors(at('Index'), at('Pinky')).multiplyScalar(.5);
  const fingers = w2.copy(knuckles).normalize();
  const side = w3.crossVectors(fingers, up).normalize();
  if (side.dot(at('Thumb')) < 0) side.negate();             // toward the palm, where the thumb folds
  fingers.crossVectors(up, side).normalize();
  hand.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(fingers, up, side));
  const reach = knuckles.length();
  hand.position.copy(knuckles).multiplyScalar(.85).addScaledVector(side, reach * .3);
}

/** Turn a bone about an axis given in the hero's own frame (+Z ahead, +X to his left). */
function turnIn(bone, frame, axis, angle) {
  axis.applyQuaternion(frame.getWorldQuaternion(q1)).normalize();
  bone.getWorldQuaternion(q2).premultiply(q3.setFromAxisAngle(axis, angle));
  bone.parent.getWorldQuaternion(q1).invert();
  bone.quaternion.copy(q1.multiply(q2));
  bone.updateMatrixWorld(true);
}

/** Each cape bone turns so that the joint below it lies where the cloth's point is. The hero's matrices are fresh;
 * each bone's own is redone from its parent's after it turns, so its child sees the turn. */
function hang(chains, cloth) {
  const at = cloth.at;
  for (let c = 0; c < chains.length; c++) {
    const chain = chains[c];
    for (let j = 0; j < chain.length - 1; j++) {
      const bone = chain[j], parent = bone.parent;
      bone.updateMatrix();
      bone.matrixWorld.multiplyMatrices(parent.matrixWorld, bone.matrix);
      w1.setFromMatrixPosition(bone.matrixWorld);
      w2.copy(chain[j + 1].position).applyMatrix4(bone.matrixWorld).sub(w1).normalize();
      const k = ((j + 1) * chains.length + c) * 3;
      w3.set(at[k], at[k + 1], at[k + 2]).sub(w1);
      if (w3.lengthSq() < 1e-10) continue;
      q1.setFromUnitVectors(w2, w3.normalize());
      const angle = 2 * Math.acos(Math.min(1, Math.abs(q1.w)));
      if (angle > CAPE_BEND) q1.slerp(q0, 1 - CAPE_BEND / angle);   // a cape bone bends at most this far from its pose
      bone.matrixWorld.decompose(w4, q2, w3);
      q2.premultiply(q1);
      parent.matrixWorld.decompose(w4, q3, w3);
      bone.quaternion.copy(q3.invert().multiply(q2));
      bone.updateMatrix();
      bone.matrixWorld.multiplyMatrices(parent.matrixWorld, bone.matrix);
    }
  }
}

export async function makeHero(gltf, blade, ground, breathe) {
  const group = new THREE.Group(), model = gltf.scene, inner = new THREE.Group();
  const fade = { value: 1 }, broken = { value: 0 }, bladeCut = { value: 0 }, night = { value: 0 };
  const material = toon({ key: 'hero', map: null, fade: true, head: 'uniform float uHeroNight;',
    uniforms: { uFade: fade, uHeroNight: night },
    albedo: `vec3 dye = diffuseColor.rgb;
float rust = smoothstep(.055, .27, dye.r - dye.g) * (1. - smoothstep(.45, .75, dye.g));
diffuseColor.rgb = mix(dye, dye * vec3(.62, .92, 1.24) + vec3(.018, .023, .055), rust * uHeroNight);` });
  const meshes = [], originals = new Set();
  model.traverse(o => { if (o.isMesh) meshes.push(o); });
  for (const o of meshes) {
    material.map ??= o.material.map;
    originals.add(o.material);
    o.material = material;
    o.castShadow = o.receiveShadow = true;
    o.frustumCulled = false;
  }
  for (const m of originals) m.dispose();
  joinSkins(model);
  model.rotation.y = -Math.PI / 2;                     // the model looks down +X; the game's hero looks down +Z
  inner.add(model);
  inner.scale.setScalar(HERO_SCALE);
  group.add(inner);
  // By full name: the loader drops the colon of mixamorig:, and the digits matter (Spine2, CapeB3).
  const bones = {}, flash = material.userData.uniforms.uFlash;
  model.traverse(o => { if (o.isBone) bones[o.name] = o; });

  const sword = blade.clone(), steel = stone({ moss: 0, carve: { value: 0 }, fade: true,
    head: 'uniform float uHot, uBroken, uBladeCut; varying vec2 vSword;\n', vertex: 'vSword = position.xy;',
    uniforms: { uHot: { value: 0 }, uBroken: broken, uFade: fade, uBladeCut: bladeCut }, albedo: /* glsl */`
float breakAt = uBladeCut + .67 * abs(vSword.x - .023);
if (uBroken > .5 && vSword.y > breakAt) discard;
diffuseColor.rgb = vStone.b > .5 ? vec3(.80, .84, .82) : mix(vec3(.28, .17, .12), vec3(.86, .60, .26), vStone.g);
if (uBroken > .5 && vSword.y > breakAt - .045) diffuseColor.rgb = vec3(.36, .37, .43);
glow = vStone.b * vec3(1.15, .98, .58) * (.22 + uHot * 1.4) * (1. - uBroken);` });
  sword.material = steel;
  sword.castShadow = true;
  const hand = new THREE.Group();
  hand.add(sword);
  sword.position.sub(new THREE.Vector3(...sword.userData.origin));
  bladeCut.value = (.255 - sword.position.y) / sword.scale.y;
  const breakFace = new THREE.BufferGeometry();
  breakFace.setAttribute('position', new THREE.Float32BufferAttribute([
    -.085, .324, 0, .017, .255, .028, .085, .301, 0, .017, .255, -.028
  ], 3));
  breakFace.setIndex([0, 1, 3, 1, 2, 3]);
  breakFace.computeVertexNormals();
  const fracture = new THREE.Mesh(breakFace, toon({ key: 'fracture', side: THREE.DoubleSide,
    color: 0x828da8, fade: true, uniforms: { uFade: fade } }));
  fracture.visible = false;
  hand.add(fracture);
  const flame = makeFlame();
  hand.add(flame);
  gripIn(bones, hand);
  const palm = bones[BONE.hand];
  palm.add(hand);
  group.updateMatrixWorld(true);
  hand.scale.multiplyScalar(SWORD_SIZE / palm.getWorldScale(new THREE.Vector3()).x);

  // The cape hangs on three chains of bones; a small cloth of 3 × 5 points swings them.
  const chains = CAPE.map(side => [0, 1, 2, 3, 4].map(i => bones[`Cape${side}${i}`]));
  const capeRest = chains.flat().map(b => [b, b.quaternion.clone()]);   // the clips leave these bones to the game
  const rest = chains.map(chain => chain.map(b => b.getWorldPosition(new THREE.Vector3())));
  const across = (rest[0][0].distanceTo(rest[1][0]) + rest[1][0].distanceTo(rest[2][0])) / 2;
  const down = rest.reduce((sum, chain) => sum + chain[0].distanceTo(chain[4]) / 4, 0) / 3;
  const cape = new Cloth(3, 5, across, down, null);
  const world = new THREE.Group();

  const mixer = new THREE.AnimationMixer(model), actions = {};
  for (const clip of gltf.animations) actions[clip.name] = mixer.clipAction(clip);
  // Bind every clip now, while the place loads: the first strike or roll would otherwise build its bindings mid-fight.
  for (const action of Object.values(actions)) action.play();
  mixer.update(0);
  mixer.stopAllAction();
  let current = null;
  function play(name, fade = .12, speed = 1, once = false, again = false) {
    const next = actions[name];
    if (current === next && !again) { next.timeScale = speed; return; }
    next.reset();
    next.setLoop(once ? THREE.LoopOnce : THREE.LoopRepeat);
    next.clampWhenFinished = once;
    next.timeScale = speed;
    next.play();
    if (current && current !== next) next.crossFadeFrom(current, fade, false);
    else if (current === next) next.setEffectiveWeight(1);
    current = next;
  }
  play('Idle');
  // hit: where in the clip the blade crosses the front (measured from the hand's sweep); end: where the recovery stops.
  const strikes = [
    { clip: 'Strike1', hit: .55, end: .85 },
    { clip: 'Strike2', hit: .45, end: .75 },
    { clip: 'Strike3', hit: .22, end: .55 }
  ];
  const v1 = new THREE.Vector3(), v2 = new THREE.Vector3(), v3 = new THREE.Vector3(), speed = new THREE.Vector3(), last = new THREE.Vector3();
  const pose = { tip: new THREE.Vector3(), light: new THREE.Vector3(), rotation: new THREE.Quaternion() };
  const posedBones = [bones[BONE.armL], bones[BONE.armR], bones[BONE.legL], bones[BONE.legR]], saved = posedBones.map(() => new THREE.Quaternion());
  // Chest, hips, thighs and shins keep the cape outside the body.
  const body = [[0, 0, 0, .30], [0, 0, 0, .30], [0, 0, 0, .15], [0, 0, 0, .15], [0, 0, 0, .13], [0, 0, 0, .13]];
  const legBones = [[BONE.legL, BONE.kneeL], [BONE.legR, BONE.kneeR]].map(pair => pair.map(n => bones[n]));
  let yaw = null, strike = -1, lean = 0, run_ = 0, state = '', hot = 0, hit = 0, cheer = 0, bank = 0, haste = 0, rollTick = 0;
  let fx, fz, time;
  let posed = false, held = false, landing = 0, squash = 0, returning = 0;
  // Where each cape point would be if the cloth kept the shape the model was made with: a spring pulls it there,
  // so the cape swings and flutters but follows a roll or a jump instead of flying over the head.
  // In a roll the cape goes round with the body; the spring is far stronger then and for a moment after.
  const shaped = new Float32Array(15 * 3), CAPE_SPRING = 70;
  let rolled = 0;
  const capeWind = (a, row, k) => {
    const g = Math.sin(time * 2.1 + k * .13) * .5 + Math.sin(time * 5.3 + k * .31) * .3;
    const spring = (shaped[k + a] - cape.at[k + a]) * CAPE_SPRING * (1 + rolled * 7);
    const wind = run_ * (1.6 + haste * 1.4);
    return spring + (a === 0 ? (.86 * (1.9 + g * 2.6) - fx * wind) * row : a === 1 ? (held ? 31 : -12.5) + g * 1.2 * row : (.51 * (1.9 + g * 2.6) - fz * wind) * row);
  };

  return {
    group, world, bones,
    hurt() { hit = .34; },
    cheer() { cheer = 2.2; },
    stopCheer() { cheer = 0; },
    reset() {
      cape.fresh = true;
      yaw = null; state = ''; cheer = hit = landing = squash = returning = haste = rollTick = 0;
      shared.uFire.value.w = 0;
    },
    /** where the sword tip is, for sparks */
    tip(out) { return hand.localToWorld(out.set(0, 1.2, 0)); },
    update(run, x, y, z, dt, real, mix) {
      const h = run.hero;
      const fire = levelOf(run).rules.fire, fallen = h.state === 'fallen';
      night.value = fire ? 1 : 0;
      held = h.state === 'held';
      const goal = Math.atan2(h.fx, h.fz) + (held ? Math.PI : 0);
      const age = h.stateTick + mix;
      group.visible = world.visible = !fallen || age < 18;
      const cue = heroCues.get(h);
      if (cue) {
        heroCues.delete(h);
        if (cue.type === 'land') {
          squash = cue.hard ? .23 : .11; landing = .20;
          if (h.state !== 'strike') play('JumpLand', .05, 1.65, true, true);
        } else if (cue.type === 'back') {
          returning = .19;
          cape.fresh = true;
        }
      }
      fade.value = Math.max(0, (1 - returning / .19) * (fallen ? Math.min(1, (18 - age) / 8) : 1));
      returning = Math.max(0, returning - dt); landing = Math.max(0, landing - dt);
      if (yaw === null) { yaw = goal; last.set(x, y, z); }
      let d = (goal - yaw) % (Math.PI * 2);
      if (d > Math.PI) d -= Math.PI * 2;
      if (d < -Math.PI) d += Math.PI * 2;
      const turned = d * (1 - Math.exp(-(h.state === 'strike' ? 34 : 17) * dt));
      yaw += turned;
      bank = ease(bank, dt > 0 ? Math.max(-.30, Math.min(.30, -turned / dt * .035)) : bank, 9, dt);
      group.position.set(x, y, z);
      group.rotation.y = yaw;
      const pace = Math.hypot(h.vx, h.vz), air = h.air > 0;
      run_ = ease(run_, h.state === 'move' ? Math.min(1, pace / 5.5) : 0, 14, dt);
      haste = h.haste;
      const roll = h.state === 'dash' && h.roll, flight = h.state === 'dash' && !h.roll;
      lean = roll ? 0 : ease(lean, flight ? .42 : run_ * (.13 + haste * .17), 12, dt);
      hit = Math.max(0, hit - dt);
      cheer = Math.max(0, cheer - dt);
      if (h.state === 'strike') {
        // The sim owns the timing; the clip is bent so that its cut falls on the active ticks.
        const s = strikes[h.strikeIndex], action = actions[s.clip], length = action.getClip().duration;
        const sword = run.tuning.sword, timing = (run.cards.includes('quick') ? sword.quick : sword.times)[h.strikeIndex], t = h.stateTick;
        const windup = timing[0], active = timing[1], rest = timing[2];
        if (strike !== h.strikeIndex || state !== 'strike' || t < (action.userData ?? 0)) play(s.clip, .05, 0, true, true);
        action.userData = t;
        strike = h.strikeIndex;
        const a = s.hit - .20, b = s.hit + .16, f = t + mix;
        const k = f < windup ? a * (.35 + .65 * (f / windup) ** .7) : f < windup + active ? a + (b - a) * ((f - windup) / active) : b + (s.end - b) * Math.min(1, (f - windup - active) / rest) ** .6;
        action.time = k * length;
      } else {
        strike = -1;
        if (h.state === 'down') play('Down', .08, 1.25, true);
        else if (roll) {
          landing = hit = squash = 0;
          play('Dash', .04, 0, true, state !== 'dash' || h.stateTick < rollTick);
          rollTick = h.stateTick;
          const phase = Math.max(0, Math.min(1, (h.stateTick - 1 + mix) / dashLength(h, run.tuning.dash)));
          actions.Dash.time = rollClipPhase(phase) * actions.Dash.getClip().duration;
        } else if (flight) play('JumpIdle', .05);
        else if (fallen || held) play('Idle');
        else if (air) {
          if (h.vy > 0 && h.air < 13) play('JumpStart', .05, 1, true);
          else play('JumpIdle', .10);
        }
        else if (hit > .05) play('Hit', .04, 1.5, true);
        else if (landing > 0) play('JumpLand', .05, 1.65, true);
        else if (cheer > 0) play('Cheer', .18);
        else if (run_ > .12) play('Run', .14, Math.max(.55, pace / RUN_SPEED));
        else play('Idle', .22);
      }
      state = h.state;
      if (posed) for (let i = 0; i < posedBones.length; i++) posedBones[i].quaternion.copy(saved[i]);
      mixer.update(dt);
      // Back to the shape the model was made with: the cloth springs toward it, then turns the bones again.
      for (const [bone, rest] of capeRest) bone.quaternion.copy(rest);
      posed = fallen || held;
      if (posed) {
        // Arms flung up and back, legs apart: turned in the hero's own frame, whatever the bones' axes are.
        model.updateMatrixWorld(true);
        for (let i = 0; i < posedBones.length; i++) {
          const bone = posedBones[i];
          saved[i].copy(bone.quaternion);
          if (i < 2) {
            turnIn(bone, inner, v1.set(0, 0, 1), i ? -2.15 : 2.15);
            turnIn(bone, inner, v1.set(1, 0, 0), held ? -.4 : -.72);
          } else turnIn(bone, inner, v1.set(1, 0, 0), i % 2 ? .60 : -.32);
        }
      }
      const drop = held ? Math.max(0, age - run.tuning.temple.fall.push) : 0;
      const tumble = held ? -.92 * Math.min(1, age / 22) - drop * .018 : lean;
      inner.position.y = .012 - squash * .25;                // the soles a hair below the hips' zero
      inner.scale.set(HERO_SCALE * (1 + squash * .36), HERO_SCALE * (1 - squash), HERO_SCALE * (1 + squash * .36));
      squash = ease(squash, 0, 19, dt);
      inner.rotation.x = tumble;
      inner.rotation.z = bank + (held ? .20 * Math.sin(age / 29) : 0);
      broken.value = fire && run.story.sword === 'broken' ? 1 : 0;
      fracture.visible = !!broken.value;
      sword.castShadow = !broken.value;
      flame.visible = fire && run.story.sword === 'burning' && group.visible && !fallen;
      hot = ease(hot, h.state === 'strike' && h.strikePhase !== 'recovery' ? 1 : 0, 14, dt);
      steel.userData.uniforms.uHot.value = hot;
      const blink = h.immune > 0 && h.state !== 'down' && h.immune % 12 < 6;
      flash.value = ease(flash.value, hit > .22 ? .85 : blink ? .22 : 0, 26, real);
      group.updateMatrixWorld(true);
      const uFire = shared.uFire.value;
      if (flame.visible) {
        hand.localToWorld(pose.tip.set(0, 1.2, 0));
        hand.localToWorld(pose.light.set(0, .74, 0));
        hand.getWorldQuaternion(pose.rotation);
        if (bladePoses.get(h) !== pose) bladePoses.set(h, pose);
        const t = shared.uTime.value;
        uFire.set(pose.light.x, pose.light.y, pose.light.z, 1.24 + Math.sin(t * 17) * .105 + Math.sin(t * 29.8) * .055);
      } else if (run.stepName === 'fall' && run.story.sword === 'broken' && group.visible) {
        // The broken blade still glows in his hand as he falls, and goes out before the sea: the last warm thing.
        hand.localToWorld(pose.light.set(0, .35, 0));
        uFire.set(pose.light.x, pose.light.y, pose.light.z, .95 * (1 - Math.min(1, run.stepTick / 330)));
      } else uFire.w = 0;

      // Cloth: pinned at the shoulders, dragged by how you move, stirred by the wind.
      speed.set(x, y, z).sub(last);
      if (speed.length() > 1.2) { speed.set(0, 0, 0); cape.fresh = true; }
      last.set(x, y, z);
      // A still picture (first frame, poster, pause, hit-stop) pins and places the cloth; only time makes it swing.
      const still = !(dt > 0);
      rolled = roll ? 1 : Math.max(0, rolled - dt / .25);
      time = shared.uTime.value;
      fx = Math.sin(yaw); fz = Math.cos(yaw);
      // The whole hero was brought up to date above: read the matrices, do not walk the chain again for each bone.
      v1.setFromMatrixPosition(bones[BONE.chest].matrixWorld);
      v2.setFromMatrixPosition(bones[BONE.hips].matrixWorld);
      body[0][0] = v1.x; body[0][1] = v1.y - .05; body[0][2] = v1.z;
      body[1][0] = v2.x; body[1][1] = v2.y - .04; body[1][2] = v2.z;
      for (let n = 0; n < 2; n++) {
        v1.setFromMatrixPosition(legBones[n][0].matrixWorld);
        v3.setFromMatrixPosition(legBones[n][1].matrixWorld);
        const thigh = body[2 + n], shin = body[4 + n];
        thigh[0] = (v1.x + v3.x) / 2; thigh[1] = (v1.y + v3.y) / 2; thigh[2] = (v1.z + v3.z) / 2;
        shin[0] = v3.x; shin[1] = v3.y - .12; shin[2] = v3.z;
      }
      for (let i = 0; i < 3; i++) {
        cape.pins[i].setFromMatrixPosition(chains[i][0].matrixWorld);
        for (let j = 0; j < 5; j++) {
          v1.setFromMatrixPosition(chains[i][j].matrixWorld);
          const k = (j * 3 + i) * 3;
          shaped[k] = v1.x; shaped[k + 1] = v1.y; shaped[k + 2] = v1.z;
        }
      }
      const floor = held || fallen ? null : ground(x, z), hem = floor === null ? null : floor + .05;
      if (still && !cape.fresh) cape.pin(); else cape.step(still ? 0 : dt, capeWind, body, hem, speed);
      hang(chains, cape);
    }
  };
}
