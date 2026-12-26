// The hero: our temple apprentice (Tripo model, Quaternius motions), a cape that swings on cloth, and a blade that leaves light.
// The same code draws the Keeper of the prologue (public/keeper.glb): his size, clips, weapons and glow come from his model.
import * as THREE from 'three';
import { faces, makeFace } from './face.js';
import { ACT_CLIPS, makeActor } from './acting.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { joinSkins } from './batch.js';
import { NOISE, stone, toon, shared } from './light.js';
import { bladePoses, heroCues } from './effects.js';
import { blowPhase, capeOn, glowOf, weaponOf, WEAPON_NODES } from './arms.js';
import { burning } from '../arsenal.js';
import { dashLength } from '../sim.js';
import { levelOf } from '../levels/index.js';
import { FLAME } from '../levels/vigil/takings.js';

/** Ticks into the flame's film (taking 4), or -1: until its snap the Keeper's blade still burns in the King's claws. */
const flameFilmAt = run => run.story.taking === 'fire' && run.enemies.some(e => e.type === 'shadow' && e.state === 'catch') ? run.tick - run.story.takeAt : -1;

const ease = (value, goal, rate, dt) => value + (goal - value) * (1 - Math.exp(-rate * dt));
export const HERO_SCALE = 1.65;
// A held hero (thrown by the King's last blow) hangs this many ticks before he drops.
const HELD_PUSH = 70;
const SIDES = ['l', 'r'];
// The hero's skeleton is Mixamo's; the glTF loader drops the colon from its names.
const BONE = { hand: 'mixamorigRightHand', chest: 'mixamorigSpine2', hips: 'mixamorigHips', head: 'mixamorigHead',
  armL: 'mixamorigLeftArm', armR: 'mixamorigRightArm', legL: 'mixamorigLeftUpLeg', legR: 'mixamorigRightUpLeg',
  kneeL: 'mixamorigLeftLeg', kneeR: 'mixamorigRightLeg', footL: 'mixamorigLeftFoot', footR: 'mixamorigRightFoot',
  elbowL: 'mixamorigLeftForeArm', elbowR: 'mixamorigRightForeArm', palmL: 'mixamorigLeftHandMiddle1', palmR: 'mixamorigRightHandMiddle1' };
// Chains down the cape, as tools/hero.py names them, from the right front edge round the back to the left one: front edge,
// corner behind the arm, back, corner, front edge. Five joints each, the last at the hem.
const CAPE = ['FR', 'R', 'B', 'L', 'FL'], CAPE_ROWS = 5;
// How each cape hangs. spring: how hard it is pulled back to its made shape; carry: the share of the body's own
// movement simply taken along (the rest lags as drag); wind: how hard the run blows it back; breeze: how much the
// standing air stirs it; weight: how hard it falls; wings: its front edges
// hang behind the arms and give way backward to them (the Keeper's long cloak, over both shoulders), not between arm
// and trunk (the apprentice's short cape).
const CAPE_HANG = {
  hero: { spring: 70, carry: .62, wind: 1, breeze: 1, weight: 1, wings: false },
  // Heavy wool to the calves: slower back to its shape, later after the body, less blown.
  keeper: { spring: 38, carry: .55, wind: .55, breeze: .4, weight: 1.3, wings: true },
};
// What the cape lies on: a rod between two bones and how thick the body and the cloth are round it, in metres.
const RODS = [['hips', 'chest', .165], ['legL', 'kneeL', .125], ['legR', 'kneeR', .125], ['kneeL', 'footL', .115], ['kneeR', 'footR', .115]];
const ARMS = [['armL', 'elbowL', .12], ['elbowL', 'palmL', .11], ['armR', 'elbowR', .12], ['elbowR', 'palmR', .11]];
// The sprint's planted foot slides back at 3.54 model heights a second: at that pace the feet do not skate.
const RUN_STRIDE = 3.54;
// The Keeper's full run: strides this much longer (legs swing wider) at the same foot speed, so the cadence reads as a
// run and not as a fast-forwarded walk.
const KEEPER_STRIDE = .3;
const LEGS = ['legL', 'legR', 'kneeL', 'kneeR'], unturned = new THREE.Quaternion(), swing = new THREE.Quaternion();
// How long the blade is in the world, the same as before.
const SWORD_SIZE = .75;
// Game phase and clip phase at the dive, ground contact, tumble, feet down and standing.
const ROLL_DIVE = [0, 0], ROLL_CONTACT = [.12, .2], ROLL_TUMBLE = [.36, .45],
  ROLL_FEET = [.66, .70], ROLL_UP = [1, 1];
const ROLL_ANCHORS = [ROLL_DIVE, ROLL_CONTACT, ROLL_TUMBLE, ROLL_FEET, ROLL_UP];
function rollClipPhase(phase) {
  const i = ROLL_ANCHORS.findIndex(([at]) => at >= phase);
  if (i <= 0) return phase;
  const [a, from] = ROLL_ANCHORS[i - 1], [b, to] = ROLL_ANCHORS[i];
  return from + (to - from) * (phase - a) / (b - a);
}

/** Fire along the apprentice's blade. */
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

/**
 * The Keeper's living gold fire, wound round his blade: one ribbon along the blade that always turns its face to the eye,
 * so it reads as broad from the high fight camera as from the side. On it the shader draws a sleeve of fire round a
 * round blade: tongues that lick up and past the tip, and three strands that spiral up round the steel, bright where
 * they pass in front of it and dim behind. Made in the sword node's frame: +Y along the blade from the grip, `uLength`
 * the tip there; `uWidth` the sleeve's half width in metres in the world.
 */
function makeKeeperFlame(length, width) {
  const at = [], uv = [], indices = [], ROWS = 18;
  for (let i = 0; i <= ROWS; i++) {
    const v = i / ROWS;
    for (const s of [-1, 1]) { at.push(0, v, 0); uv.push(s, v); }
    if (i) indices.push(i * 2 - 2, i * 2 - 1, i * 2, i * 2, i * 2 - 1, i * 2 + 1);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(at, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geometry.setIndex(indices);
  const uniforms = { uTime: shared.uTime, uLength: { value: length }, uWidth: { value: width }, uHeat: { value: 0 }, uBlaze: { value: 1 } };
  const mesh = new THREE.Mesh(geometry, new THREE.ShaderMaterial({
    uniforms, side: THREE.DoubleSide, transparent: true, depthWrite: false,
    blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    vertexShader: /* glsl */`
uniform float uTime, uLength, uWidth, uBlaze; varying vec2 vFlame;
void main() {
  vFlame = uv;
  // From a hand's breadth below the guard to a third of the blade past the tip: the fire climbs off its point.
  float y = mix(-.06, 1.34, position.y) * uLength;
  vec4 at = modelViewMatrix * vec4(0., y, 0., 1.);
  vec3 axis = normalize((modelViewMatrix * vec4(0., 1., 0., 0.)).xyz);
  vec3 side = cross(axis, normalize(at.xyz));
  // Seen straight down the blade, any side will do.
  side = dot(side, side) < 1e-4 ? vec3(1., 0., 0.) : normalize(side);
  float v = position.y;
  // The flame sways as it climbs, more the higher it is.
  float sway = (sin(v * 7. - uTime * 9.) * .55 + sin(v * 13. - uTime * 15.) * .25) * v * v * .32;
  at.xyz += side * (uv.x + sway) * uWidth * uBlaze;
  // In front of the steel: the blade must not hide the strands that pass before it.
  at.xyz -= normalize(at.xyz) * uWidth * .7;
  gl_Position = projectionMatrix * at;
}`,
    fragmentShader: /* glsl */`
uniform float uTime, uHeat; varying vec2 vFlame;
${NOISE}
void main() {
  float s = vFlame.x, v = vFlame.y, t = uTime;
  // How far round the blade the fire is wound here: thin at the guard, broad along the blade, tongues past the tip.
  float body = smoothstep(.0, .1, v) * (1. - smoothstep(.6, .97, v));
  float rad = mix(.28, 1., body);
  // A halo of fire whose edge licks upward.
  float lick = vnoise(vec2(s * 2.6, v * 6.5 - t * 6.5)) * .65 + vnoise(vec2(s * 5.8 + 7., v * 13. - t * 10.)) * .35;
  float field = 1. - abs(s) / (rad * (.62 + .55 * lick)) - (1. - body) * .25 * smoothstep(.6, 1., v);
  float halo = smoothstep(.0, .55, field);
  // Two strands wound round a round blade, climbing as they turn: bright in front of the steel, dim behind it.
  float x = s / (rad * .74), th = asin(clamp(x, -1., 1.)), climb = v * 10.5 - t * 5.5 + vnoise(vec2(v * 5. - t * 2., 4.)) * 1.3;
  float rim = 1. - smoothstep(.85, 1., abs(x));
  float front = smoothstep(.45, .92, cos(2. * (th - climb))) * rim;
  float back = smoothstep(.45, .92, cos(2. * (3.1416 - th - climb))) * rim;
  float strand = (front + back * .3) * smoothstep(.04, .14, v) * (1. - smoothstep(.8, .98, v));
  float a = max(halo * (.42 + .25 * uHeat), strand);
  if (a < .01) discard;
  vec3 deep = vec3(1.45, .5, .07), gold = vec3(1.95, 1.12, .28), pale = vec3(2.5, 2.05, 1.1);
  vec3 c = mix(deep, gold, smoothstep(.1, .8, field)) * halo * (.55 + .3 * uHeat);
  c += mix(gold, pale, front * front) * strand * 1.25;
  gl_FragColor = vec4(c, a * .6);
}`
  }));
  mesh.frustumCulled = mesh.visible = false;
  mesh.renderOrder = 8;
  mesh.name = 'Keeper flame';
  return { mesh, uniforms };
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

const c1 = new THREE.Vector3(), c2 = new THREE.Vector3(), c3 = new THREE.Vector3(), c4 = new THREE.Vector3();

/** Moves p out of a rod: to the nearest side, or, with `way`, always out on that side, also from the far side of the
 * rod. So an arm that swings back in one frame takes the cape along and never ends up on the wrong side of it. */
function clear(p, rod, way, reach = Infinity) {
  const mx = p.x - (rod.a.x + rod.b.x) / 2, my = p.y - (rod.a.y + rod.b.y) / 2, mz = p.z - (rod.a.z + rod.b.z) / 2;
  if (mx * mx + my * my + mz * mz > rod.far * rod.far) return false;
  c1.subVectors(rod.b, rod.a);
  const t = Math.max(0, Math.min(1, c2.subVectors(p, rod.a).dot(c1) / (c1.lengthSq() || 1)));
  c2.copy(rod.a).addScaledVector(c1, t);
  c1.subVectors(p, c2);
  if (!way) {
    const d = c1.length();
    if (d >= rod.r || d < 1e-5) return false;
    p.addScaledVector(c1, (rod.r - d) / d);
    return true;
  }
  const along = c1.dot(way), aside = c1.lengthSq() - along * along, r2 = rod.r * rod.r;
  if (aside >= r2) return false;
  const need = Math.sqrt(r2 - aside) - along;
  if (need <= 0) return false;
  if (need > reach) {
    // Far round the rod that way (a shin flat on the floor behind a kneeling man): the cloth goes over it, the short way.
    const d = Math.sqrt(c1.lengthSq());
    if (d < 1e-5) return false;
    p.addScaledVector(c1, (rod.r - d) / d);
    return true;
  }
  p.addScaledVector(way, need);
  return true;
}

/** The cape's cloth: columns of points held at the top. Verlet, a few passes; the body's rods lie under it. */
class Cloth {
  /** rest: a row of points per column, top to hem, as the model was made; the threads keep those lengths. */
  constructor(rest, hang = CAPE_HANG.hero) {
    this.hang = hang;
    const columns = this.columns = rest.length, rows = this.rows = rest[0].length, n = columns * rows;
    this.at = new Float32Array(n * 3);
    this.was = new Float32Array(n * 3);
    this.pins = rest.map(column => column[0].clone());
    this.ties = [];
    for (let j = 1; j < rows; j++) for (let i = 0; i < columns; i++) {
      this.ties.push([(j - 1) * columns + i, j * columns + i, rest[i][j - 1].distanceTo(rest[i][j])]);
      if (i) this.ties.push([j * columns + i - 1, j * columns + i, rest[i - 1][j].distanceTo(rest[i][j])]);
    }
    // Two rows or two columns apart: such a pair may stretch but not fold flat together.
    this.stays = [];
    for (let j = 1; j < rows; j++) for (let i = 0; i < columns; i++) {
      if (j > 1) this.stays.push([(j - 2) * columns + i, j * columns + i, rest[i][j - 2].distanceTo(rest[i][j]) * .8]);
      if (i > 1) this.stays.push([j * columns + i - 2, j * columns + i, rest[i - 2][j].distanceTo(rest[i][j]) * .7]);
    }
    this.fresh = true;
  }
  /** What a body moves, it moves with its past: the cloth is set aside, not thrown. */
  shift(k, x, y, z) {
    const { at, was } = this;
    at[k] += x; at[k + 1] += y; at[k + 2] += z;
    was[k] += x * .85; was[k + 1] += y * .85; was[k + 2] += z * .85;
  }
  tie(a, b, length, stay = false) {
    const { at, columns } = this, fixedA = a < columns, fixedB = b < columns;
    a *= 3; b *= 3;
    const dx = at[b] - at[a], dy = at[b + 1] - at[a + 1], dz = at[b + 2] - at[a + 2], d = Math.hypot(dx, dy, dz) || 1e-5;
    if (stay && d > length) return;
    const push = (d - length) / d, fa = fixedA ? 0 : fixedB ? 1 : .5, fb = fixedB ? 0 : fixedA ? 1 : .5;
    at[a] += dx * push * fa; at[a + 1] += dy * push * fa; at[a + 2] += dz * push * fa;
    at[b] -= dx * push * fb; at[b + 1] -= dy * push * fb; at[b + 2] -= dz * push * fb;
  }
  /** A still picture: no time passes, so nothing swings; the cloth is carried whole to where its pins are now. */
  pin() {
    const { at, was, pins } = this;
    const dx = pins[0].x - at[0], dy = pins[0].y - at[1], dz = pins[0].z - at[2];
    for (let k = 0; k < at.length; k += 3) {
      at[k] += dx; at[k + 1] += dy; at[k + 2] += dz;
      was[k] += dx; was[k + 1] += dy; was[k + 2] += dz;
    }
  }
  /** The points between the threads: a rod that would pass through the cloth between two columns moves their corners. */
  between(i, j, u, v, rods, way) {
    const { at, columns } = this, a = (j * columns + i) * 3, b = a + 3, c = a + columns * 3, d = c + 3;
    const wa = j ? (1 - u) * (1 - v) : 0, wb = j ? u * (1 - v) : 0, wc = (1 - u) * v, wd = u * v;
    for (let e = 0; e < 3; e++) c3.setComponent(e, (at[a + e] * (1 - u) + at[b + e] * u) * (1 - v) + (at[c + e] * (1 - u) + at[d + e] * u) * v);
    c4.copy(c3);
    let moved = false;
    for (const rod of rods) moved = clear(c3, rod, way) || moved;
    if (!moved) return;
    c3.sub(c4).multiplyScalar(1 / (wa * wa + wb * wb + wc * wc + wd * wd));
    const { x, y, z } = c3;
    this.shift(a, x * wa, y * wa, z * wa); this.shift(b, x * wb, y * wb, z * wb);
    this.shift(c, x * wc, y * wc, z * wc); this.shift(d, x * wd, y * wd, z * wd);
  }
  /** rods: the trunk first, then the legs; rear: which way is out for the back of the cape. */
  step(dt, force, rods, arms, rear, floor, carry, turn, shaped) {
    const { at, was, columns, rows, pins, ties, stays } = this, n = columns * rows;
    if (this.fresh) { at.set(shaped); was.set(shaped); this.fresh = false; }
    const h = Math.min(dt, .033), drag = Math.pow(.03, h);
    // The same for a turn, about the hero: a quick about-face would else pull the trunk through the cloth.
    const cos = Math.cos(turn * .8), sin = Math.sin(turn * .8), { x: cx, z: cz } = rods[0].a;
    for (const points of turn ? [at, was] : []) for (let k = columns * 3; k < n * 3; k += 3) {
      const x = points[k] - cx, z = points[k + 2] - cz;
      points[k] = cx + x * cos + z * sin; points[k + 2] = cz - x * sin + z * cos;
    }
    for (let k = columns * 3; k < n * 3; k += 3) {
      // Most of your own movement is simply taken along, the rest is drag.
      for (let a = 0; a < 3; a++) { const c = carry.getComponent(a) * this.hang.carry; at[k + a] += c; was[k + a] += c; }
      const row = Math.floor(k / 3 / columns) / rows;
      for (let a = 0; a < 3; a++) {
        const now = at[k + a], v = (now - was[k + a]) * drag;
        was[k + a] = now;
        at[k + a] = now + v + force(a, row, k) * h * h;
      }
    }
    for (let i = 0; i < columns; i++) pins[i].toArray(at, i * 3);
    // Only an arm at his back lifts the cape: one that reaches forward or out to the side (to a boy's chin, kneeling)
    // passes in front of it and must not throw it up like a wing.
    const trunk = rods[0], flat = Math.hypot(rear.x, rear.z) || 1, bx = rear.x / flat, bz = rear.z / flat;
    arms = arms.filter(rod => ((rod.a.x + rod.b.x - trunk.a.x - trunk.b.x) * bx + (rod.a.z + rod.b.z - trunk.a.z - trunk.b.z) * bz) / 2 > .02);
    for (let pass = 0; pass < 5; pass++) {
      for (const [a, b, length] of stays) this.tie(a, b, length, true);
      for (const [a, b, length] of ties) this.tie(a, b, length);
      for (let j = 1; j < rows; j++) for (let i = 0; i < columns; i++) {
        const k = (j * columns + i) * 3, edge = !this.hang.wings && (!i || i === columns - 1);
        c3.fromArray(at, k);
        for (let r = 0; r < rods.length; r++) clear(c3, rods[r], edge ? null : rear, r ? rods[r].r * 1.5 : Infinity);
        // A front edge hangs inside the arm, between it and the trunk; the rest of the cape hangs behind it.
        for (const rod of arms) clear(c3, rod, edge ? c4.subVectors(rods[0].a, rod.b).setY(0).normalize() : rear);
        if (floor !== null && c3.y < floor) c3.y = floor;
        this.shift(k, c3.x - at[k], c3.y - at[k + 1], c3.z - at[k + 2]);
      }
      for (let j = 0; j < rows - 1; j++) for (let i = this.hang.wings ? 0 : 1; i < (this.hang.wings ? columns - 1 : columns - 2); i++) for (const u of [.25, .5, .75]) {
        this.between(i, j, u, .5, arms, rear);
        this.between(i, j, u, 1, arms, rear);
      }
    }
  }
}

const q0 = new THREE.Quaternion(), q1 = new THREE.Quaternion(), q2 = new THREE.Quaternion(), q3 = new THREE.Quaternion();
const m1 = new THREE.Matrix4(), CAPE_BEND = 1.1;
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
    const chain = chains[c], root = chain[0];
    root.position.copy(cloth.pins[c]).applyMatrix4(m1.copy(root.parent.matrixWorld).invert());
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

// The Keeper's stone arms: cracks are where the texture is bright orange on the bare arms (_lava), his hair burns where
// it is gold (_hair). uLava and uHair are the share of his powers left; with none the cracks cool and the flames go white.
// The Keeper without his cloak: the red of his mantle goes the dark of his tunic, so he stands bare and dark, his white
// hair and the sun on his breast still his.
// Without his flame his skin goes paler and colder: the warmth of his face was his fire's.
const KEEPER_COLD = /* glsl */`
if (uCool > 0.) {
  vec3 c = diffuseColor.rgb;
  float pale = dot(c, vec3(.3, .55, .15));
  diffuseColor.rgb = mix(c, vec3(pale) * vec3(1.04, 1., 1.06) * 1.12, .55 * uCool * vSkin);
}`;
const KEEPER_BARE = /* glsl */`
if (uBare > .5) {
  vec3 c = diffuseColor.rgb;
  // Only the scarlet cloth: strong red, little green or blue (his ember skin is orange and stays).
  float red = smoothstep(.38, .5, c.r) * (1. - smoothstep(.16, .26, c.g)) * (1. - smoothstep(.18, .3, c.b));
  diffuseColor.rgb = mix(c, vec3(.17, .14, .18) * (.6 + dot(c, vec3(.5, .3, .2))), red);
}`;
// While the Keeper cannot be hurt: a thin warm light along his silhouette, running up him in slow bands.
const KEEPER_WARD = /* glsl */`
if (uWard > 0.) {
  float edge = pow(1. - abs(dot(n, v)), 4.), band = .55 + .45 * sin(vAt.y * 9. - uTime * 7.);
  outgoingLight += vec3(1.25, .82, .38) * edge * band * uWard * 1.4;
}`;
const KEEPER_GLOW = /* glsl */`
vec3 tex = diffuseColor.rgb;
float crack = vLava * smoothstep(.32, .7, tex.r) * smoothstep(.22, .5, tex.r - tex.b);
float flame = vHair * smoothstep(.22, .55, tex.r - tex.b);
float flick = .84 + .16 * sin(uTime * 9. + vAt.y * 13.) * sin(uTime * 5.3 + vAt.x * 7.);
glow = tex * vec3(1.15, .9, .6) * (crack * uLava * 2.6 + flame * uHair * 1.7) * flick;
float grey = dot(tex, vec3(.3, .55, .15));
diffuseColor.rgb = mix(tex, vec3(.075, .065, .07) * (.7 + grey), crack * (1. - uLava));
diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.62 + grey * .3), flame * (1. - uHair));
// The cloak's folds (_fold, 0 off the cloak): a ridge lifts the red toward a warm scarlet, a fold sinks it to deep wine.
float ridge = max(vFold, 0.), sunk = max(-vFold, 0.);
diffuseColor.rgb *= mix(vec3(1.), vec3(1.38, 1.2, 1.06), ridge);
diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(.44, .22, .32), sunk);`;

// The Keeper's weapons: each one mesh, its colours in a vertex tint. aGlow 1 is the blade (it burns with the sword's
// fire and turns to steel without it), 2 the spear's flame and the hammer's cracks. uCall: 1 as a weapon comes into
// the hand, falling to 0: its fire gathers into it, the cracks and flame light from dark up to their full glow.
const WEAPONS_GLSL = /* glsl */`
diffuseColor.rgb = vTint;
if (vGlow > .5) {
  float blade = 1. - step(1.5, vGlow), cold = uSteel * blade;
  diffuseColor.rgb = mix(vTint, vec3(.58, .61, .66), cold);
  // The spear's flame and the hammer's cracks burn bright: over a crowd, from the high eye, they must read at a glance.
  // Lit from the base of the glow upward as it gathers: dark rock first, then ember, then gold.
  float kindle = 1. - uCall;
  kindle = kindle * kindle * (3. - 2. * kindle);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.06, .05, .06), uCall * (1. - cold));
  glow = vTint * (1. - cold) * (blade > .5 ? .45 + uHot * 1.25 : 1.7 + uHot * 1.) * kindle * mix(vec3(1.), vec3(1., .55, .25), uCall);
}`;

/** A weapon node of the Keeper's model becomes one mesh in the weapon's frame (+Y along the shaft from the grip). */
function forge(weapon, material) {
  weapon.updateMatrixWorld(true);
  const into = new THREE.Matrix4().copy(weapon.matrixWorld).invert(), meshes = [], parts = [], m = new THREE.Matrix4();
  weapon.traverse(o => { if (o.isMesh) meshes.push(o); });
  for (const o of meshes) {
    const g = o.geometry, n = g.attributes.position.count, at = new Float32Array(n * 3), normal = new Float32Array(n * 3);
    const tint = new Float32Array(n * 3), glow = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      at[i * 3] = g.attributes.position.getX(i); at[i * 3 + 1] = g.attributes.position.getY(i); at[i * 3 + 2] = g.attributes.position.getZ(i);
      normal[i * 3] = g.attributes.normal.getX(i); normal[i * 3 + 1] = g.attributes.normal.getY(i); normal[i * 3 + 2] = g.attributes.normal.getZ(i);
    }
    const { color, emissive } = o.material, lit = emissive && emissive.r + emissive.g + emissive.b > .01;
    let blade = false;
    for (let p = o; p && p !== weapon; p = p.parent) blade ||= /Blade$/.test(p.name);
    for (let i = 0; i < n; i++) { tint[i * 3] = color.r; tint[i * 3 + 1] = color.g; tint[i * 3 + 2] = color.b; glow[i] = lit ? blade ? 1 : 2 : 0; }
    const part = new THREE.BufferGeometry();
    part.setAttribute('position', new THREE.BufferAttribute(at, 3));
    part.setAttribute('normal', new THREE.BufferAttribute(normal, 3));
    part.setAttribute('aTint', new THREE.BufferAttribute(tint, 3));
    part.setAttribute('aGlow', new THREE.BufferAttribute(glow, 1));
    part.setIndex(g.index ? Array.from(g.index.array) : Array.from({ length: n }, (_, i) => i));
    part.applyMatrix4(m.multiplyMatrices(into, o.matrixWorld));
    parts.push(part);
  }
  for (const o of meshes) {
    o.removeFromParent();
    o.geometry.dispose();
    o.material.dispose();
  }
  const geometry = mergeGeometries(parts);
  for (const p of parts) p.dispose();
  geometry.computeBoundingBox();
  // Where it glows: the blade, the flame, the head; its top is the tip, its middle where the light sits.
  const lit = new THREE.Box3(), p = geometry.attributes.position, g = geometry.attributes.aGlow, v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) if (g.getX(i) > .5) lit.expandByPoint(v.fromBufferAttribute(p, i));
  if (lit.isEmpty()) lit.copy(geometry.boundingBox);
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = weapon.name;
  mesh.castShadow = true;
  mesh.frustumCulled = false;
  weapon.add(mesh);
  weapon.visible = false;
  // Which way the weapon points: its longest side, toward where it glows (the grip is at the node). A sword of the
  // model lies along -Z of its node; read it from the shape rather than trust an axis.
  const box = geometry.boundingBox, size = box.getSize(new THREE.Vector3()), head = lit.getCenter(new THREE.Vector3());
  const k = size.x > size.y ? size.x > size.z ? 'x' : 'z' : size.y > size.z ? 'y' : 'z', sign = head[k] < 0 ? -1 : 1;
  const axis = new THREE.Vector3(); axis[k] = sign;
  const end = sign > 0 ? box.max[k] : -box.min[k], start = sign > 0 ? lit.min[k] : -lit.max[k];
  return { node: weapon, mesh, tip: axis.clone().multiplyScalar(end), axis, start, length: end - start, head, lit };
}

/**
 * gltf: hero.glb (the apprentice) or keeper.glb (the Keeper: its scene's extras `keeper` give his height, the clip
 * table of his blows and his weapons). blade: the kit's blade the apprentice holds. effects: for the embers and flashes
 * of the Keeper's weapons.
 */
export async function makeHero(gltf, blade, ground, breathe, effects) {
  const group = new THREE.Group(), model = gltf.scene, inner = new THREE.Group();
  const keeper = model.userData.keeper ?? null, height = keeper?.height ?? HERO_SCALE, size = height / HERO_SCALE;
  const fade = { value: 1 }, broken = { value: 0 }, bladeCut = { value: 0 }, night = { value: 0 }, hideMantle = { value: 0 };
  const hairGlow = { value: 1 }, lavaGlow = { value: 1 }, ward = { value: 0 }, plain = { value: 0 }, bare = { value: 0 }, cool = { value: 0 };
  const material = keeper
    // His weathered grey-pink skin is not one hue: a hue test takes some texels and leaves others, in blotches. So all
    // of his head, neck and hands is skin alike, but for the hair (white: its value), the lava and what is cold-coloured (the scarf); and
    // it keeps its own colours: no day or night toning, which would flatten his modelling.
    ? toon({ key: 'keeper', map: null, fade: true, skin: 'attribute', side: THREE.DoubleSide,
      skinMask: '(1. - smoothstep(.2, .6, vHair)) * (1. - smoothstep(.2, .6, vLava)) * smoothstep(-.6, -.1, (diffuseColor.r - diffuseColor.b) / max(diffuseColor.r, .001)) * (1. - smoothstep(.42, .62, dot(diffuseColor.rgb, vec3(.3, .55, .15))))', retone: false, head: 'uniform float uHair, uLava, uWard, uBare, uCool; varying float vHair, vLava, vFold;\n',
      vertexHead: 'attribute float _hair; attribute float _lava; attribute float _fold;\n', vertex: 'vHair = _hair; vLava = _lava; vFold = _fold;',
      uniforms: { uFade: fade, uHair: hairGlow, uLava: lavaGlow, uWard: ward, uBare: bare, uCool: cool }, albedo: KEEPER_GLOW + KEEPER_BARE + KEEPER_COLD, after: KEEPER_WARD })
    : toon({ key: 'hero', map: null, fade: true, skin: true, side: THREE.DoubleSide, head: 'uniform float uHeroNight, uPlain, uHideMantle; varying float vMantle;\n',
      vertexHead: 'attribute float _mantle;\n', vertex: 'vMantle = _mantle;',
      uniforms: { uFade: fade, uHeroNight: night, uPlain: plain, uHideMantle: hideMantle },
      // Under the Keeper's cloak his own mantle is not there: no grey shows through along the cloak's collar.
      albedo: `if (uHideMantle > .5 && vMantle > .5) discard;
vec3 dye = diffuseColor.rgb;
float rust = smoothstep(.055, .27, dye.r - dye.g) * (1. - smoothstep(.45, .75, dye.g));
diffuseColor.rgb = mix(dye, dye * vec3(.62, .92, 1.24) + vec3(.018, .023, .055), rust * uHeroNight);
// Before the Keeper's cloak is his, Tavi's mantle is an apprentice's undyed grey-green wool, its folds kept.
float wool = clamp(dot(dye, vec3(.30, .59, .11)) / .36, .35, 1.6);
diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.40, .45, .34) * wool, vMantle * uPlain);` });
  // The Keeper's weapons, one material for the three: only one is in his hand at a time.
  const hot = { value: 0 }, steelBlade = { value: 0 }, call = { value: 0 };
  // The King's last blow breaks the Keeper's blade: past `uCut.w` along its axis `uCut.xyz` it is gone.
  const brokenArm = { value: 0 }, cut = { value: new THREE.Vector4(0, 0, 1, 1e3) };
  const armsMaterial = keeper && toon({ key: 'keeper-arms', fade: true, head: 'varying vec3 vTint; varying float vGlow, vAlong; uniform float uHot, uSteel, uCall, uBrokenArm; uniform vec4 uCut;\n',
    vertexHead: 'attribute vec3 aTint; attribute float aGlow;\n', vertex: 'vTint = aTint; vGlow = aGlow; vAlong = dot(position, uCut.xyz);',
    uniforms: { uFade: fade, uHot: hot, uSteel: steelBlade, uCall: call, uBrokenArm: brokenArm, uCut: cut },
    albedo: 'if (uBrokenArm > .5 && vAlong > uCut.w) discard;\n' + WEAPONS_GLSL + '\nif (uBrokenArm > .5 && vAlong > uCut.w - .02) diffuseColor.rgb = vec3(.30, .31, .37);' });
  const arms = {};
  if (keeper) for (const [name, node] of Object.entries(WEAPON_NODES)) if (node) arms[name] = forge(model.getObjectByName(node), armsMaterial);
  if (arms.sword) { const a = arms.sword; cut.value.set(a.axis.x, a.axis.y, a.axis.z, a.start + a.length * .34); }
  const meshes = [], originals = new Set();
  model.traverse(o => { if (o.isSkinnedMesh) meshes.push(o); });
  // How much of each point is head, neck or hand: there the skin keeps its own light (light.js SKIN_LIGHT).
  const skinBone = /Head|Neck|Hand|Thumb|Index|Middle|Ring|Pinky/;
  // Only the Keeper's material reads it (SKIN_ATTRIBUTE): Tavi's is skin all through, so his bodies carry none.
  if (keeper) for (const o of meshes) {
    const bones = o.skeleton.bones.map(b => skinBone.test(b.name) && !/HeadTop/.test(b.name)), si = o.geometry.attributes.skinIndex, sw = o.geometry.attributes.skinWeight;
    const share = new Float32Array(si.count);
    for (let i = 0; i < si.count; i++) for (let k = 0; k < 4; k++) if (bones[si.getComponent(i, k)]) share[i] += sw.getComponent(i, k);
    o.geometry.setAttribute('_skin', new THREE.BufferAttribute(share, 1));
  }
  for (const o of meshes) {
    material.map ??= o.material.map;
    originals.add(o.material);
    o.material = material;
    o.castShadow = o.receiveShadow = true;
    o.frustumCulled = false;
  }
  // The face that acts (public/faces.glb): hung on the head bone before the body's parts are joined.
  const face = makeFace(faces.source, model, meshes.reduce((a, b) => (b.geometry.attributes.position.count > a.geometry.attributes.position.count ? b : a)), keeper ? 'keeper' : 'tavi', { cool: keeper ? cool : null, fade });
  // The cloth has an inside; its shadow stays the one of the far side, or the hero would shade himself in stripes.
  material.shadowSide = THREE.BackSide;
  for (const m of originals) m.dispose();
  // The cape stays its own mesh, so a story can take it off; the rest of the body is one draw.
  const capeMesh = model.getObjectByName('Cape'), capeParent = capeMesh?.parent;
  capeMesh?.removeFromParent();
  // The cloak's fold shade is the cloak's: the body reads it as none.
  if (keeper) for (const o of meshes) if (o !== capeMesh && !o.geometry.attributes._fold) {
    o.geometry.setAttribute('_fold', new THREE.BufferAttribute(new Float32Array(o.geometry.attributes.position.count), 1));
  }
  joinSkins(model);
  if (capeMesh) {
    capeParent.add(capeMesh);
    // The glow masks are the body's: the cape has none, and the shader reads it as none.
    for (const name of keeper ? ['_hair', '_lava'] : []) if (!capeMesh.geometry.attributes[name]) {
      capeMesh.geometry.setAttribute(name, new THREE.BufferAttribute(new Float32Array(capeMesh.geometry.attributes.position.count), 1));
    }
  }
  // A narrow warm silhouette stays readable through intervening stone, without drawing the Keeper's full body twice.
  const coverMeshes = [];
  let coverMaterial;
  // The rims are made with the hero, hidden, so the warm-up behind the loading picture readies their program.
  function makeCover() {
    coverMaterial = toon({ key: 'keeper-cover-rim', side: THREE.FrontSide, transparent: true,
      albedo: 'float edge = 1. - smoothstep(.04, .38, abs(dot(n, v))); if (edge < .05) discard; diffuseColor.a = edge * .88;',
      after: 'outgoingLight = vec3(2.1, 1.05, .32);' });
    coverMaterial.depthTest = false; coverMaterial.depthWrite = false;
    const sources = [];
    model.traverse(o => { if (o.isSkinnedMesh && o.material === material) sources.push(o); });
    for (const source of sources) {
      const rim = source.clone(false);
      rim.name = 'Keeper sight rim'; rim.material = coverMaterial;
      rim.castShadow = rim.receiveShadow = false;
      rim.renderOrder = 20;
      source.parent.add(rim);
      coverMeshes.push({ source, rim });
      rim.visible = false;
    }
  }
  function covered(on) {
    for (const { source, rim } of coverMeshes) rim.visible = on && source.visible;
  }
  model.rotation.y = -Math.PI / 2;                     // the model looks down +X; the game's hero looks down +Z
  inner.add(model);
  inner.scale.setScalar(height);
  group.add(inner);
  // By full name: the loader drops the colon of mixamorig:, and the digits matter (Spine2, CapeB3).
  const bones = {}, flash = material.userData.uniforms.uFlash;
  model.traverse(o => { if (o.isBone) bones[o.name] = o; });
  // The scenes' acts (src/view/acting.js): hips, spine, a knee down, hands that touch the other hero.
  const actor = makeActor(keeper ? 'keeper' : 'tavi', bones, group);
  // A scene may hold the Keeper's blade low (the end, at the fallen guardian's head): the hand turns so the blade points
  // down and forward, by a share k. The blade's line is the sword's longest side, its grip the end nearer the hand.
  let bladeEnds = null;
  const bladeTurn = new THREE.Quaternion(), bladeParent = new THREE.Quaternion(), bladeNow = new THREE.Quaternion();
  function bladeDown(k, yaw) {
    const mesh = arms.sword.mesh, palmBone = bones[BONE.hand];
    if (!mesh?.geometry || !palmBone) return;
    if (!bladeEnds) {
      mesh.geometry.computeBoundingBox();
      const box = mesh.geometry.boundingBox, size = box.getSize(new THREE.Vector3()), mid = box.getCenter(new THREE.Vector3());
      const axis = size.x >= size.y && size.x >= size.z ? 'x' : size.y >= size.z ? 'y' : 'z';
      bladeEnds = [mid.clone(), mid.clone()];
      bladeEnds[0][axis] = box.min[axis]; bladeEnds[1][axis] = box.max[axis];
    }
    mesh.updateWorldMatrix(true, false);
    const a = mesh.localToWorld(bladeEnds[0].clone()), b = mesh.localToWorld(bladeEnds[1].clone()), at = palmBone.getWorldPosition(new THREE.Vector3());
    const [grip, tip] = a.distanceTo(at) < b.distanceTo(at) ? [a, b] : [b, a];
    const now = tip.sub(grip).normalize(), want = new THREE.Vector3(Math.sin(yaw) * .75, -.66, Math.cos(yaw) * .75).normalize();
    bladeTurn.setFromUnitVectors(now, want);
    bladeTurn.slerp(bladeNow.identity(), 1 - k);
    palmBone.getWorldQuaternion(bladeNow).premultiply(bladeTurn);
    palmBone.parent.getWorldQuaternion(bladeParent).invert();
    palmBone.quaternion.copy(bladeParent.multiply(bladeNow));
    palmBone.updateMatrixWorld(true);
  }
  // The bones acts and faces may turn (all but the cape's, which its own cloth sets), and their clip pose this frame.
  const overClipBones = Object.values(bones).filter(b => !/Cape/.test(b.name));
  const overClip = { bones: overClipBones, q: overClipBones.map(() => new THREE.Quaternion()), p: overClipBones.map(() => new THREE.Vector3()), saved: false };

  // The apprentice holds the kit's blade; the Keeper his own weapons, which his model put in his hand.
  const sword = keeper ? arms.sword.mesh : blade.clone(), steel = keeper ? armsMaterial : stone({ moss: 0, carve: { value: 0 }, fade: true,
    head: 'uniform float uHot, uBroken, uBladeCut; varying vec2 vSword;\n', vertex: 'vSword = position.xy;',
    uniforms: { uHot: hot, uBroken: broken, uFade: fade, uBladeCut: bladeCut }, albedo: /* glsl */`
float breakAt = uBladeCut + .67 * abs(vSword.x - .023);
if (uBroken > .5 && vSword.y > breakAt) discard;
diffuseColor.rgb = vStone.b > .5 ? vec3(.80, .84, .82) : mix(vec3(.28, .17, .12), vec3(.86, .60, .26), vStone.g);
if (uBroken > .5 && vSword.y > breakAt - .045) diffuseColor.rgb = vec3(.36, .37, .43);
glow = vStone.b * vec3(1.15, .98, .58) * (.22 + uHot * 1.4) * (1. - uBroken);` });
  const hand = new THREE.Group(), palm = bones[BONE.hand];
  // A scene's lifted blade (the shore's shard): forward and out from the right shoulder, before his face but clear of it.
  const gripTurn = new THREE.Quaternion(), liftWay = new THREE.Vector3(-.42, .78, .48).normalize(), liftTurn = new THREE.Quaternion(), upY = new THREE.Vector3(0, 1, 0);
  const fracture = new THREE.Mesh(new THREE.BufferGeometry(), steel);
  let flame, keeperFlame = null, bladeFrame = null;
  let blaze = 1;
  if (keeper) {
    // The fire is wound round his blade, from the guard to past the tip; a fifth of the blade broad on each side.
    // Its frame (+Y along the blade from where the fire starts) is the blade's for sparks and light too.
    const a = arms.sword;
    bladeFrame = new THREE.Group();
    bladeFrame.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), a.axis);
    bladeFrame.position.copy(a.axis).multiplyScalar(a.start);
    a.node.add(bladeFrame);
    group.updateMatrixWorld(true);
    const scale = a.node.getWorldScale(new THREE.Vector3()).x;
    keeperFlame = makeKeeperFlame(a.length, Math.max(.14, a.length * scale * .22));
    flame = keeperFlame.mesh;
    bladeFrame.add(flame);
    fracture.visible = false;
  } else {
    flame = makeFlame();
    sword.material = steel;
    sword.castShadow = true;
    hand.add(sword);
    sword.position.sub(new THREE.Vector3(...sword.userData.origin));
    bladeCut.value = (.255 - sword.position.y) / sword.scale.y;
    const breakFace = new THREE.BufferGeometry();
    breakFace.setAttribute('position', new THREE.Float32BufferAttribute([
      -.085, .324, 0, .017, .255, .028, .085, .301, 0, .017, .255, -.028
    ], 3));
    breakFace.setIndex([0, 1, 3, 1, 2, 3]);
    breakFace.computeVertexNormals();
    fracture.geometry = breakFace;
    fracture.material = toon({ key: 'fracture', side: THREE.DoubleSide, color: 0x828da8, fade: true, uniforms: { uFade: fade } });
    fracture.visible = false;
    hand.add(fracture);
    hand.add(flame);
    gripIn(bones, hand);
    palm.add(hand);
    gripTurn.copy(hand.quaternion);
    group.updateMatrixWorld(true);
    hand.scale.multiplyScalar(SWORD_SIZE / palm.getWorldScale(new THREE.Vector3()).x);
  }

  // The cape hangs on five chains of bones; a small cloth of 5 × 5 points swings them.
  const chains = CAPE.map(side => Array.from({ length: CAPE_ROWS }, (_, i) => bones[`Cape${side}${i}`]));
  const capeRest = chains.flat().map(b => [b, b.quaternion.clone(), b.position.clone()]);   // the clips leave these bones to the game
  group.updateMatrixWorld(true);
  const capeHang = keeper ? CAPE_HANG.keeper : CAPE_HANG.hero;
  const cape = new Cloth(chains.map(chain => chain.map(b => b.getWorldPosition(new THREE.Vector3()))), capeHang);
  // The body under the cloth is as broad as the man.
  const rodsOf = table => table.map(([from, to, r]) => ({ from: bones[BONE[from]], to: bones[BONE[to]], a: new THREE.Vector3(), b: new THREE.Vector3(), r: r * size, far: 0 }));
  const rods = rodsOf(RODS), arms_ = rodsOf(ARMS), rear = new THREE.Vector3();
  // Behind is behind the chest: in a strike the trunk turns far from where the hero looks.
  const chestRear = new THREE.Vector3(0, 0, -1).applyQuaternion(bones[BONE.chest].getWorldQuaternion(new THREE.Quaternion()).invert());
  const world = new THREE.Group();

  const mixer = new THREE.AnimationMixer(model), actions = {};
  for (const clip of gltf.animations) actions[clip.name] = mixer.clipAction(clip);
  // Bind every clip now, while the place loads: the first strike or roll would otherwise build its bindings mid-fight.
  for (const action of Object.values(actions)) action.play();
  mixer.update(0);
  mixer.stopAllAction();
  let current = null, sceneClip = false;
  function play(name, fade = .12, speed = 1, once = false, again = false) {
    const next = actions[name] ?? actions.Idle;
    if (current === next && !again && next.loop === (once ? THREE.LoopOnce : THREE.LoopRepeat)) { next.timeScale = speed; return; }
    next.reset();
    next.setLoop(once ? THREE.LoopOnce : THREE.LoopRepeat);
    next.clampWhenFinished = once;
    next.timeScale = speed;
    next.play();
    if (current && current !== next) next.crossFadeFrom(current, fade, false);
    else if (current === next) next.setEffectiveWeight(1);
    current = next;
  }
  const hammerImpactOffset = keeper && arms.hammer ? new THREE.Vector3() : null;
  if (hammerImpactOffset) {
    play('Smash', 0, 0, true);
    actions.Smash.time = .29 * actions.Smash.getClip().duration;
    mixer.update(0);
    inner.position.y = .012;
    group.updateMatrixWorld(true);
    arms.hammer.node.localToWorld(hammerImpactOffset.copy(arms.hammer.head));
    mixer.stopAllAction();
    current = null;
  }
  play('Idle');
  // hit: where in the clip the blade crosses the front (measured from the hand's sweep); end: where the recovery stops.
  const strikes = [
    { clip: 'Strike1', hit: .55, end: .85 },
    { clip: 'Strike2', hit: .45, end: .75 },
    { clip: 'Strike3', hit: .22, end: .55 }
  ];
  const v1 = new THREE.Vector3(), speed = new THREE.Vector3(), last = new THREE.Vector3();
  // The hammer's head goes a hand's breadth into the stone it breaks: at contact the clip's hammer is turned about the
  // grip (the hand keeps it) until the bottom of its head is SINK below the ground, and eased back as it rises.
  const EMPTY_HANDS = .3;
  const SINK = .1, hammerRest = keeper && arms.hammer ? arms.hammer.node.quaternion.clone() : null;
  // Points of the head (all of the hammer from where its glow starts along the shaft) to find its lowest one.
  const corners = [];
  if (hammerRest) {
    const { axis, start } = arms.hammer, p = arms.hammer.mesh.geometry.attributes.position, all = [];
    for (let i = 0; i < p.count; i++) if (axis.x * p.getX(i) + axis.y * p.getY(i) + axis.z * p.getZ(i) >= start - .01) all.push(i);
    for (let i = 0; i < all.length; i += Math.max(1, Math.floor(all.length / 96))) corners.push(new THREE.Vector3().fromBufferAttribute(p, all[i]));
  }
  const grip = new THREE.Vector3(), headAt = new THREE.Vector3(), turnAxis = new THREE.Vector3(), turn1 = new THREE.Quaternion(), turn2 = new THREE.Quaternion(), turn3 = new THREE.Quaternion();
  const down = new THREE.Vector3(0, -1, 0);
  function sink(h, mix) {
    const node = arms.hammer.node, move = h.move;
    node.quaternion.copy(hammerRest);
    if (shown !== 'hammer' || h.state !== 'strike' || !move || move.weapon !== 'hammer') { node.updateMatrixWorld(true); return; }
    const [windup, active] = move.times, f = h.stateTick - 1 + mix;
    const w = h.strikePhase === 'windup' ? (move.motion === 'plunge' ? 0 : Math.min(1, Math.max(0, (f - windup + 2.5) / 2.5)))
      : h.strikePhase === 'active' ? 1 : 1 - Math.min(1, Math.max(0, (f - windup - active) / 10));
    node.updateMatrixWorld(true);
    if (!(w > 0)) return;
    node.localToWorld(headAt.copy(arms.hammer.head));
    const floor = ground(headAt.x, headAt.z);
    if (floor === null || floor === undefined) return;
    node.getWorldPosition(grip);
    // The turn is solved in three small steps: the head's lowest point moves as the hammer turns.
    for (let pass = 0, goal = null, first = 0; pass < 3; pass++) {
      let bottom = Infinity;
      for (const c of corners) bottom = Math.min(bottom, node.localToWorld(v1.copy(c)).y);
      const above = bottom - floor;
      goal ??= (above + SINK) * w * (1 - Math.min(1, Math.max(0, (above - .2) / .25)));
      if (!pass) first = bottom;
      const drop = goal - (first - bottom);
      node.localToWorld(headAt.copy(arms.hammer.head));
      const reach = headAt.distanceTo(grip), flat = Math.hypot(headAt.x - grip.x, headAt.z - grip.z) / Math.max(reach, 1e-6);
      if (!(drop > .003) || reach < .1 || flat < .2) break;
      turnAxis.copy(headAt).sub(grip).normalize().cross(down).normalize();
      turn1.setFromAxisAngle(turnAxis, Math.min(.4, drop / (reach * flat)));
      node.parent.getWorldQuaternion(turn2);
      // a turn in the world on the node: local = parent⁻¹ · turn · parent · local
      node.quaternion.premultiply(turn3.copy(turn2).invert().multiply(turn1).multiply(turn2));
      node.updateMatrixWorld(true);
    }
  }
  // keeper-weapons: between blows the spear and the hammer are carried where the high eye behind sees them, not hidden
  // along the leg as the sword's rest pose would hold them: the spear upright and slanted out past the right shoulder,
  // the hammer's shaft leant back over it with the head clear of the hair. A blow takes the clip's own hold back at once.
  const CARRY = { spear: { up: 1, back: .1, out: .32 }, hammer: { up: .55, back: .3, out: .42 } };
  const carried = { spear: 0, hammer: 0 }, carryRest = {}, carryTo = new THREE.Vector3(), carryAxis = new THREE.Vector3();
  const carryQ = new THREE.Quaternion(), parentQ = new THREE.Quaternion(), carryWorld = new THREE.Quaternion();
  function carry(h, real, scene) {
    for (const name of ['spear', 'hammer']) {
      const a = arms[name];
      if (!a) continue;
      const want = shown === name && !scene && h.state !== 'strike' && h.state !== 'down' && !braced ? 1 : 0;
      carried[name] = want ? Math.min(1, carried[name] + real * 7) : Math.max(0, carried[name] - real * 24);
      const w = carried[name] * carried[name] * (3 - 2 * carried[name]);
      if (!(w > 0) || !a.node.visible) continue;
      const shape = CARRY[name], node = a.node;
      bones.mixamorigRightArm.getWorldPosition(carryTo);
      node.getWorldPosition(v1);
      carryAxis.set(-shape.out, shape.up, -shape.back).applyQuaternion(group.quaternion);
      carryTo.add(carryAxis).sub(v1).normalize();
      node.getWorldQuaternion(carryWorld);
      carryAxis.copy(a.axis).applyQuaternion(carryWorld).normalize();
      carryQ.setFromUnitVectors(carryAxis, carryTo);
      node.parent.getWorldQuaternion(parentQ);
      // a turn in the world on the node: local = parent⁻¹ · turn · parent · local
      carryRest[name] ??= new THREE.Quaternion();
      carryRest[name].copy(node.quaternion);
      node.quaternion.premultiply(carryQ.premultiply(parentQ.clone().invert()).multiply(parentQ));
      if (w < 1) node.quaternion.slerpQuaternions(carryRest[name], node.quaternion.clone(), w);
      node.updateMatrixWorld(true);
    }
  }
  // Both hands brace the spear across the Keeper's head in the guardian's catch.
  const spear = arms.spear, spearRest = spear && [spear.node.position.clone(), spear.node.quaternion.clone()];
  const braceBones = ['LeftArm', 'LeftForeArm', 'RightArm', 'RightForeArm', 'LeftUpLeg', 'LeftLeg', 'RightUpLeg', 'RightLeg']
    .map(name => bones['mixamorig' + name]);
  const braceRest = braceBones.map(b => b?.quaternion.clone());
  let braced = false;
  function reachLimb(side, names, goal, pole, weight) {
    const [upper, lower, palm] = names.map(name => bones['mixamorig' + side + name]);
    const start = upper.getWorldPosition(new THREE.Vector3()), elbow = lower.getWorldPosition(new THREE.Vector3());
    const end = palm.getWorldPosition(new THREE.Vector3());
    const a = start.distanceTo(elbow), b = elbow.distanceTo(end);
    const line = goal.clone().sub(start), d = THREE.MathUtils.clamp(line.length(), Math.abs(a - b) + .001, a + b - .001);
    line.normalize();
    const along = (a * a - b * b + d * d) / (2 * d);
    const outward = pole.applyQuaternion(group.quaternion);
    outward.addScaledVector(line, -outward.dot(line)).normalize();
    const mid = start.clone().addScaledVector(line, along).addScaledVector(outward, Math.sqrt(Math.max(0, a * a - along * along)));
    const hand = start.clone().addScaledVector(line, d);
    function aim(bone, old, target) {
      const inverse = bone.parent.getWorldQuaternion(new THREE.Quaternion()).invert();
      old.applyQuaternion(inverse).normalize();
      target.applyQuaternion(inverse).normalize();
      const q = new THREE.Quaternion().setFromUnitVectors(old, target).multiply(bone.quaternion);
      bone.quaternion.slerp(q, weight);
      bone.updateWorldMatrix(true, true);
    }
    aim(upper, elbow.sub(start), mid.sub(start));
    const joint = lower.getWorldPosition(new THREE.Vector3());
    aim(lower, palm.getWorldPosition(new THREE.Vector3()).sub(joint), hand.sub(joint));
  }
  function braceSpear(weight) {
    group.updateMatrixWorld(true);
    const head = bones[BONE.head].getWorldPosition(new THREE.Vector3());
    const across = new THREE.Vector3(1, 0, 0).applyQuaternion(group.quaternion);
    const front = new THREE.Vector3(0, .26, .16).applyQuaternion(group.quaternion);
    const center = head.add(front);
    const arm = ['Arm', 'ForeArm', 'Hand'], leg = ['UpLeg', 'Leg', 'Foot'];
    // One knee takes the weight under the shield of the spear, the other foot braces in front.
    reachLimb('Left', leg, group.localToWorld(new THREE.Vector3(.24, .14, -.55)), new THREE.Vector3(0, -1, 1), weight);
    reachLimb('Right', leg, group.localToWorld(new THREE.Vector3(-.23, .14, .48)), new THREE.Vector3(0, 0, 1), weight);
    reachLimb('Right', arm, center.clone().addScaledVector(across, -.28), new THREE.Vector3(-1, -.4, 0), weight);
    reachLimb('Left', arm, center.clone().addScaledVector(across, .28), new THREE.Vector3(1, -.4, 0), weight);
    const right = bones.mixamorigRightHand.getWorldPosition(new THREE.Vector3());
    const left = bones.mixamorigLeftHand.getWorldPosition(new THREE.Vector3());
    const axis = left.clone().sub(right);
    axis.y = 0;
    axis.normalize();
    const { node } = spear;
    const target = axis.clone().applyQuaternion(node.parent.getWorldQuaternion(new THREE.Quaternion()).invert());
    const wanted = new THREE.Quaternion().setFromUnitVectors(spear.axis, target);
    node.quaternion.copy(spearRest[1]).slerp(wanted, weight);
    // Center the shaft on the grips. Its node normally sits inside the right palm for a one-handed thrust.
    const grip = right.clone().lerp(left, .5).addScaledVector(axis, -.16);
    node.position.copy(spearRest[0]).lerp(node.parent.worldToLocal(grip), weight);
    node.updateMatrixWorld(true);
  }
  const pose = { tip: new THREE.Vector3(), light: new THREE.Vector3(), rotation: new THREE.Quaternion() };
  const posedBones = [bones[BONE.armL], bones[BONE.armR], bones[BONE.legL], bones[BONE.legR]], saved = posedBones.map(() => new THREE.Quaternion());
  let stretch = 1, dustIn = 0, dustFoot = 0;
  const legRest = LEGS.map(name => bones[BONE[name]]).filter(Boolean).map(bone => ({ bone, rest: bone.quaternion.clone() }));
  let bite = 0, biteAt = null, holding = false, hitFrom = .34, harmed = null, yaw = null, strike = -1, lean = 0, run_ = 0, state = '', heat = 0, hit = 0, cheer = 0, bank = 0, haste = 0, rollTick = 0;
  let fx, fz, time;
  let posed = false, held = false, landing = 0, squash = 0, returning = 0;
  // The Keeper's blow clip and where it stood, the weapon in his hand and how long an empty chain keeps it there.
  const glint = { size: .1, life: .06, color: [1.6, 1.1, .45] };
  let blowClip = null, blowAt = 0, shown = keeper ? 'sword' : null, linger = 0, wearing = true, dressed = null, emptyHands = 0;
  // A thrown spear has left the hand: for `empty` seconds the hand is empty, then a new spear flashes into it.
  let empty = 0;
  const glow = { hair: 1, arms: 1 };
  if (keeper) arms.sword.node.visible = true;
  // Where each cape point would be if the cloth kept the shape the model was made with: a spring pulls it there,
  // so the cape swings and flutters but follows a roll or a jump instead of flying over the head.
  // In a roll the cape goes round with the body; the spring is far stronger then and for a moment after.
  const shaped = new Float32Array(CAPE.length * CAPE_ROWS * 3), CAPE_SPRING = capeHang.spring;
  let rolled = 0;
  const capeWind = (a, row, k) => {
    const g = Math.sin(time * 2.1 + k * .13) * .5 + Math.sin(time * 5.3 + k * .31) * .3;
    const spring = (shaped[k + a] - cape.at[k + a]) * CAPE_SPRING * (1 + rolled * 7);
    const wind = run_ * (1.6 + haste * 1.4) * capeHang.wind;
    const breeze = capeHang.breeze;
    return spring + (a === 0 ? (.86 * (1.9 + g * 2.6) * breeze - fx * wind) * row : a === 1 ? (held ? 31 : -12.5 * capeHang.weight) + g * 1.2 * row * breeze : (.51 * (1.9 + g * 2.6) * breeze - fz * wind) * row);
  };
  /** Embers off a weapon that leaves the hand, a gold flash and sparks on one that comes. */
  function swap(next) {
    const old = arms[shown];
    if (old) {
      old.node.visible = false;
      if (effects && shown !== 'sword') {
        old.node.localToWorld(v1.copy(old.head));
        effects.puff(v1.x, v1.y, v1.z, shown === 'hammer' ? 16 : 11);
      }
    }
    shown = next;
    const now = arms[next];
    if (now) {
      now.node.visible = true;
      call.value = next === 'sword' ? .45 : 1;
      if (effects && next !== 'sword') {
        // Its fire gathers into it: gold embers drawn in from round the head as the cracks light.
        group.updateMatrixWorld(true);
        now.node.localToWorld(v1.copy(now.head));
        effects.kindle(v1.x, v1.y, v1.z, 12);
      }
    }
  }

  const hero = {
    group, world, bones, height, keeper: Boolean(keeper),
    // The King catches a copy of the same forged hammer, with his own material.
    hammer: arms.hammer, hammerImpactOffset,
    // And of the spear, for the spear's taking.
    spear: arms.spear ?? null,
    covered,
    /** The weapon in the Keeper's hand now (null for the apprentice). */
    get weapon() { return shown; },
    /** A scene's look of the hero, outside the rules (the shore: { pose, cape, mantle, sword }), or null. */
    dress(look) { dressed = look; },
    /** Wears the cape or not. update() asks the run each picture (run.story.cape), so this is for still pictures and tests. */
    cape(on) {
      if (!capeMesh || on === wearing) return;
      wearing = on;
      capeMesh.visible = on;
      cape.fresh = true;
    },
    /** How brightly hair and arms burn now, 0 to 1 each. */
    face, sword,
    get glow() { return { hair: hairGlow.value, arms: lavaGlow.value, steel: steelBlade.value > .5 }; },
    /** harm: the weight of the crowd's blow (design decision 17): light staggers, medium throws back, heavy knocks down. */
    /** A hit on a giant: the Keeper's own swing bites for `ticks` while the world goes on. */
    bite(ticks) { bite = Math.max(bite, ticks / 60); },
    hurt(harm) { harmed = keeper && actions.Knockback ? harm ?? null : null; hit = harmed === 'heavy' ? .6 : harmed === 'medium' ? .5 : .34; hitFrom = hit; },
    cheer() { cheer = 2.2; },
    /** The spear leaves his hand (the rules' `throw`): the hand is empty a moment, then a new one kindles in it. */
    thrown() {
      if (!arms.spear) return;
      empty = .07;
      arms.spear.node.visible = false;
    },
    stopCheer() { cheer = 0; },
    reset() {
      cape.fresh = true;
      harmed = null; yaw = null; state = ''; cheer = hit = landing = squash = returning = haste = rollTick = 0;
      blowClip = null; linger = 0; empty = 0; bite = 0; biteAt = null; holding = false; emptyHands = 0;
      carried.spear = carried.hammer = 0;
      if (keeper && shown !== 'sword') { for (const a of Object.values(arms)) a.node.visible = false; arms.sword.node.visible = true; shown = 'sword'; }
      call.value = 0;
      shared.uFire.value.w = 0;
    },
    /** where the sword tip is, for sparks */
    tip(out) {
      const a = arms[shown];
      return a ? a.node.localToWorld(out.copy(a.tip)) : keeper ? palm.localToWorld(out.set(0, 0, 0)) : hand.localToWorld(out.set(0, 1.2, 0));
    },
    // A stage may pass a picture-only pose: world x/y/z, yaw, clip, moment (0–1, default 0), and weapon (or null).
    update(run, x, y, z, dt, real, mix, scene = null) {
      const h = run.hero;
      if (scene) { x = scene.x ?? x; y = scene.y ?? y; z = scene.z ?? z; }
      const fire = levelOf(run).rules.fire, fallen = h.state === 'fallen';
      night.value = fire ? 1 : 0;
      held = h.state === 'held';
      const goal = scene?.yaw ?? Math.atan2(h.fx, h.fz) + (held ? Math.PI : 0);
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
      if (scene?.yaw !== undefined) yaw = goal;
      bank = ease(bank, dt > 0 ? Math.max(-.30, Math.min(.30, -turned / dt * .035)) : bank, 9, dt);
      group.position.set(x, y, z);
      group.rotation.y = yaw;
      const pace = Math.hypot(h.vx, h.vz), air = h.air > 0;
      run_ = ease(run_, h.state === 'move' ? Math.min(1, pace / 5.5) : 0, 14, dt);
      haste = h.haste;
      stretch = keeper && h.state === 'move' && !air ? 1 + KEEPER_STRIDE * haste * run_ : 1;
      const roll = h.state === 'dash' && h.roll, flight = h.state === 'dash' && !h.roll;
      lean = roll ? 0 : ease(lean, flight ? .42 : run_ * (.13 + haste * .17), 12, dt);
      hit = Math.max(0, hit - dt);
      cheer = Math.max(0, cheer - dt);
      // An act may ask for its own clip under it (acting.js ACT_CLIPS).
      const actClip = scene?.act ? ACT_CLIPS[scene.act.name] : null;
      if (actClip && actions[actClip[0]]) { scene.clip = actClip[0]; scene.moment = actClip[1]; }
      const scenePlaying = !!(scene?.clip && actions[scene.clip]);
      if (scenePlaying) {
        play(scene.clip, .08, 0, true, !sceneClip);
        actions[scene.clip].time = (scene.moment ?? 0) * actions[scene.clip].getClip().duration;
      } else if (h.state === 'strike' && keeper && h.move) {
        // The rules own the timing; the blow's clip is bent so that its contact falls on the record's active ticks.
        const f = h.stateTick - 1 + mix, phase = blowPhase(keeper.blows, h.move, f, h.strikePhase === 'windup'), clip = phase.clip;
        // Biting into a giant, his swing holds where it struck while the world goes on, then runs on.
        let at = phase.at;
        if (bite > 0 && blowClip === clip) { biteAt ??= phase.at; at = biteAt; holding = true; } else biteAt = null;
        if (blowClip !== clip || state !== 'strike' || at < blowAt - .3) play(clip, clip === 'PlungeLand' ? .03 : .06, 0, true, true);
        blowClip = clip; blowAt = at;
        actions[clip].time = at * actions[clip].getClip().duration;
      } else if (h.state === 'strike' && !keeper) {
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
        blowClip = null;
        const told = dressed?.pose ?? run.story.pose;
        if (told && actions[told.clip]) {
          // A scene tells the pose (the shore: Tavi lying in the foam, then up): the clip held at its share `at`.
          play(told.clip, .3, 0, true);
          actions[told.clip].time = Math.min(1, Math.max(0, told.at)) * actions[told.clip].getClip().duration;
        } else if (h.state === 'down') play('Down', .08, 1.25, true);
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
        else if (h.floored > run.tick && actions.GetUp) {
          // Thrown onto his back while the rules hold him there, then up in the last half second.
          const left = (h.floored - run.tick - mix) / 60, up = actions.GetUp.getClip().duration;
          if (left > .5) play('Knockback', .04, 1.4, true);
          else {
            // What is left of the clip fills what is left of the time: he is up as the rules let him go.
            play('GetUp', .08, 1, true);
            actions.GetUp.timeScale = Math.max(.1, (up - actions.GetUp.time) / Math.max(.05, left));
          }
        }
        else if (hit > .05) play('Hit', .04, harmed === 'heavy' ? .8 : harmed === 'medium' ? .95 : 1.5, true);
        else if (landing > 0) play('JumpLand', .05, 1.65, true);
        else if (cheer > 0) play('Cheer', .18);
        else if (run_ > .12) play('Run', .14, Math.max(.55, pace / (RUN_STRIDE * stretch * height)));
        else play('Idle', .22);
      }
      state = h.state;
      if (posed) for (let i = 0; i < posedBones.length; i++) posedBones[i].quaternion.copy(saved[i]);
      // The legs as the clip left them, before the last stride stretch (a mixer that samples nothing new keeps them).
      for (const leg of legRest) if (leg.stretched) { leg.bone.quaternion.copy(leg.clip); leg.stretched = false; }
      if (braced) {
        braceBones.forEach((bone, i) => bone.quaternion.copy(braceRest[i]));
        spear.node.position.copy(spearRest[0]); spear.node.quaternion.copy(spearRest[1]);
      }
      // A bite on a giant holds his own swing a moment; the world goes on.
      const biting = holding;
      holding = false;
      bite = Math.max(0, bite - real);
      if (!bite) biteAt = null;
      // What was laid over the clip last frame (the shore's look, acts, gestures, the face's carry) comes off first:
      // a clip held at one moment does not write its bones again, and those turns would pile up frame on frame.
      if (overClip.saved) overClip.bones.forEach((b, i) => { b.quaternion.copy(overClip.q[i]); b.position.copy(overClip.p[i]); });
      mixer.update(biting ? 0 : dt);
      overClip.bones.forEach((b, i) => { overClip.q[i].copy(b.quaternion); overClip.p[i].copy(b.position); });
      overClip.saved = true;
      if (!keeper && dressed) {
        // The shore's lifted fragment: the hand turned forward and out; while its light stands his eyes go up to it.
        hand.quaternion.copy(gripTurn);
        const lift = dressed.raise ?? 0;
        if (lift > .001) {
          palm.getWorldQuaternion(q1).invert();
          liftTurn.setFromUnitVectors(upY, v1.copy(liftWay).applyQuaternion(group.quaternion));
          hand.quaternion.slerp(q2.copy(q1).multiply(liftTurn), lift);
          const gaze = Math.min(1, (dressed.blade ?? 0) * 1.2) * lift, neck = bones[BONE.head];
          if (gaze > .001 && neck) { turnIn(neck, inner, v1.set(1, 0, 0), -.42 * gaze); turnIn(neck, inner, v1.set(0, 1, 0), -.25 * gaze); }
        }
      }
      // A scene's act, else a line's gesture while he stands free (not in a fight, a roll or a run).
      const free = !scene?.clip && (h.state === 'move' || h.state === 'idle') && Math.hypot(h.vx ?? 0, h.vz ?? 0) < .4 && !(h.air > 0);
      actor.apply(scene?.act ?? actor.gestureAct(dt, free), dt);
      if (keeper && scene?.bladeDown > 0 && arms.sword.node.visible) bladeDown(scene.bladeDown, yaw);
      if (face) { face.update(dt); face.pose(); }
      // The Keeper's full run kicks a little dust from the stone, a foot at a time (the pooled particles: no new draw).
      if (effects?.dust && stretch > 1.18 && dt > 0 && (dustIn -= dt) <= 0) {
        dustIn = .11;
        const foot = bones[BONE[(dustFoot ^= 1) ? 'footL' : 'footR']];
        if (foot) { foot.getWorldPosition(v1); effects.dust(v1.x, y + .02, v1.z, 2, .9, .3, [.33, .39, .46]); }
      }
      // A longer stride: the legs' swing away from their made pose grows with it.
      if (stretch > 1.001) for (let i = 0; i < legRest.length; i++) {
        const leg = legRest[i], { bone, rest } = leg;
        (leg.clip ??= bone.quaternion.clone()).copy(bone.quaternion);
        leg.stretched = true;
        swing.copy(rest).invert().multiply(bone.quaternion);
        bone.quaternion.copy(rest).multiply(unturned.identity().slerp(swing, stretch));
      }
      // Back to the shape the model was made with: the cloth springs toward it, then turns the bones again.
      for (const [bone, turn, place] of capeRest) { bone.quaternion.copy(turn); bone.position.copy(place); }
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
      const drop = held ? Math.max(0, age - HELD_PUSH) : 0;
      const tumble = held ? -.92 * Math.min(1, age / 22) - drop * .018 : lean;
      inner.position.y = scenePlaying ? .012 : .012 - squash * .25;                // the soles a hair below the hips' zero
      if (scenePlaying) inner.scale.setScalar(height);
      else inner.scale.set(height * (1 + squash * .36), height * (1 - squash), height * (1 + squash * .36));
      squash = ease(squash, 0, 19, dt);
      inner.rotation.x = scenePlaying ? 0 : tumble;
      inner.rotation.z = scenePlaying ? 0 : bank + (held ? .20 * Math.sin(age / 29) : 0);
      sceneClip = scenePlaying;
      hero.cape(capeOn(dressed?.cape === false ? dressed : run.story));
      bare.value = keeper && run.story.cape === false ? 1 : 0;
      plain.value = dressed?.mantle === 'plain' || dressed?.mantle === 'hidden' ? 1 : 0;
      hideMantle.value = dressed?.mantle === 'hidden' ? 1 : 0;            // a scene's Tavi before the cloak is his
      const swordTold = dressed?.sword || run.story.sword;           // the sword's story: 'burning', 'broken'…
      let burns;
      if (keeper) {
        // The weapon of the blow comes at its wind-up and goes after its recovery; between two blows of a chain the
        // hammer or spear waits a moment rather than flicker back to the sword.
        const want = scene && 'weapon' in scene ? scene.weapon : weaponOf(h);
        // keeper-weapons: the weapon the King took out of the hand leaves it at once, and the hands stay empty a moment
        // (EMPTY_HANDS s) before the next one comes into them; a scene's own weapon is never kept waiting.
        if (!scene && shown && shown !== 'sword' && run.story.powers?.[shown] === false && h.weapon) { swap(null); emptyHands = EMPTY_HANDS; }
        if (emptyHands > 0 && !scene) emptyHands -= real;
        else if (want !== shown) {
          // A weapon the King took leaves the hand at once.
          // The weapon in hand is the player's (keeper-weapons): a switch flicks it into the hands at once. Elsewhere a
          // hammer or spear waits a moment between two blows rather than flicker back to the sword.
          const taken = shown !== 'sword' && !run.story.powers?.[shown];
          linger = taken || h.weapon ? 1 : h.state !== 'strike' && shown !== 'sword' ? linger + real : 1;
          if (scene || linger > .14 || !(dt > 0) && want === 'sword') { swap(want); linger = 0; }
        } else linger = 0;
        if (scene?.brace > 0) { empty = 0; spear.node.visible = true; }
        if (empty > 0) {
          empty -= real;
          const spear = arms.spear;
          if (empty > 0) spear.node.visible = false;
          else if (shown === 'spear') {
            spear.node.visible = true;
            call.value = 1;
            if (effects) { group.updateMatrixWorld(true); spear.node.localToWorld(v1.copy(spear.head)); effects.kindle(v1.x, v1.y, v1.z, 14); }
          }
        }
        call.value = scene?.weaponCooling ?? Math.max(0, call.value - real * 9);   // lit in .11 s: the spear's 5-tick lunge too lands lit
        // Each power the Hollow King takes dims the fire of hair and arms; without the sword's fire the blade is steel.
        const g = glowOf(run.story.powers), flaming = flameFilmAt(run), stillBurning = flaming >= 0 && flaming < FLAME.snap;
        // A hero just made (a run begun at a later step) starts as the story already stands.
        if (!glow.seen) { glow.hair = g.hair; glow.arms = g.arms; cool.value = g.steel ? 1 : 0; glow.seen = true; }
        glow.hair = ease(glow.hair, g.hair, 3, real); glow.arms = ease(glow.arms, g.arms, 3, real);
        hairGlow.value = glow.hair; lavaGlow.value = glow.arms;
        steelBlade.value = g.steel && !stillBurning ? 1 : 0;
        cool.value = ease(cool.value, g.steel && !stillBurning ? 1 : 0, 1.5, real);
        burns = (burning(run) || stillBurning) && shown === 'sword';
        // Broken from the flame's snap on (taking 4), or from the end of the duel.
        brokenArm.value = run.story.sword === 'broken' ? 1 : 0;
      } else {
        sword.visible = swordTold !== 'none';                          // a scene's boy may carry no sword (Tavi's lantern)
        broken.value = swordTold === 'broken' ? 1 : 0;                // the temple's fall, and the shore's fragment
        fracture.visible = !!broken.value;
        sword.castShadow = !broken.value;
        burns = fire && run.story.sword === 'burning';
      }
      // The sword's fire burns whole until the King breaks the blade (story.sword); the old dimming by blows is gone.
      // In the flame's film the river drains the blade's fire into the King's claws before the snap.
      const drain = keeper ? flameFilmAt(run) : -1, left = drain >= FLAME.river ? Math.max(.05, 1 - (drain - FLAME.river) / (FLAME.snap - FLAME.river)) : 1;
      blaze = Math.abs(left - blaze) > .9 ? left : ease(blaze, left, 5, dt);
      if (keeperFlame) keeperFlame.uniforms.uBlaze.value = blaze;
      else {
        flame.scale.set(.55 + .45 * blaze, .16 + .84 * blaze, .55 + .45 * blaze);
        flame.position.y = .17 * (1 - flame.scale.y);
      }
      flame.visible = burns && group.visible && !fallen && blaze > .03;
      heat = ease(heat, h.state === 'strike' && h.strikePhase !== 'recovery' ? 1 : 0, 14, dt);
      hot.value = heat;
      if (keeperFlame) keeperFlame.uniforms.uHeat.value = heat;
      if (keeper) {
        // The Keeper's blow taken is told by his motion: a warm flash of three frames at most, then his own colours;
        // while he cannot be hurt a thin light runs along his edges.
        flash.value = hit > hitFrom - 3 / 60 ? .3 : 0;
        ward.value = ease(ward.value, h.immune > 0 && h.state !== 'down' ? 1 : 0, 18, real);
      } else {
        const blink = h.immune > 0 && h.state !== 'down' && h.immune % 12 < 6;
        flash.value = ease(flash.value, hit > hitFrom - .12 ? .85 : blink ? .22 : 0, 26, real);
      }
      braced = !!(spear && scene?.brace > 0);
      if (braced) {
        braceBones.forEach((bone, i) => braceRest[i].copy(bone.quaternion));
        braceSpear(scene.brace);
      }
      group.updateMatrixWorld(true);
      if (keeper && arms.hammer) {
        arms.hammer.mesh.scale.setScalar(scene?.weaponScale ?? 1);
        sink(h, mix);
      }
      if (keeper) {
        if (spear && !braced) spear.node.quaternion.copy(spearRest[1]);
        carry(h, real, scene);
      }
      const uFire = shared.uFire.value, blade_ = keeper ? bladeFrame : hand;
      const length = keeper ? arms.sword.length / 1.2 : 1;
      pose.lit = keeper && flame.visible;
      if (flame.visible) {
        blade_.localToWorld(pose.tip.set(0, 1.2 * length, 0));
        blade_.localToWorld(pose.light.set(0, .74 * length, 0));
        // The Keeper's embers leave the whole burning blade, not one point of it.
        if (keeper) blade_.localToWorld((pose.base ??= new THREE.Vector3()).set(0, 0, 0));
        blade_.getWorldQuaternion(pose.rotation);
        if (bladePoses.get(h) !== pose) bladePoses.set(h, pose);
        const t = shared.uTime.value;
        uFire.set(pose.light.x, pose.light.y, pose.light.z, (1.24 + Math.sin(t * 17) * .105 + Math.sin(t * 29.8) * .055) * (.35 + .65 * blaze));
      } else if (keeper && run.stepName === 'king' && run.story.sword === 'broken' && group.visible) {
        // After the flame's snap one ember stays caught in the stump of his blade, breathing as the shard breathes in the
        // ending: the reason it still glows there.
        blade_.localToWorld(pose.light.set(0, .3 * length, 0));
        const t = shared.uTime.value, breath = .72 + .28 * Math.sin(t * 5.3);
        uFire.set(pose.light.x, pose.light.y, pose.light.z, .22 * breath);
        glint.size = .07 + .05 * breath;
        if (effects && dt > 0) effects.bits.add('star', pose.light.x, pose.light.y, pose.light.z, glint);
      } else if (!keeper && run.stepName === 'fall' && run.story.sword === 'broken' && group.visible) {
        // The broken blade still glows in his hand as he falls, and goes out before the sea: the last warm thing.
        hand.localToWorld(pose.light.set(0, .35, 0));
        uFire.set(pose.light.x, pose.light.y, pose.light.z, .95 * (1 - Math.min(1, run.stepTick / 330)));
      } else if (!keeper && swordTold === 'broken' && group.visible) {
        // After the night, on the shore: a tiny gold glimmer is left at the break, alive but weak.
        hand.localToWorld(pose.light.set(0, .35, 0));
        if (dressed) dressed.hand = hand.matrixWorld;      // the shore's blade of light stands on this hand
        const t = shared.uTime.value;
        const breath = .5 + .3 * Math.sin(t * 2.3) + .2 * Math.sin(t * 7.1);
        uFire.set(pose.light.x, pose.light.y, pose.light.z, .05 * breath);
        // The glimmer itself: a gold point that breathes at the break (one short-lived star a picture).
        glint.size = .09 + .05 * breath;
        if (effects && dt > 0) effects.bits.add('star', pose.light.x, pose.light.y, pose.light.z, glint);
      } else uFire.w = 0;
      if (keeper && h.state === 'strike' && h.move?.name === 'dawn' && h.strikePhase !== 'recovery') {
        // The Dawn gathers between his raised hands: its light warms everything round him.
        const k = Math.min(1, (h.stateTick + mix) / h.move.times[0]);
        (bones[BONE.palmL] ?? palm).getWorldPosition(v1).add((bones[BONE.palmR] ?? palm).getWorldPosition(pose.light)).multiplyScalar(.5);
        uFire.set(v1.x, v1.y, v1.z, .6 + 2.2 * k * k);
        if (effects && dt > 0) effects.gather(v1.x, v1.y, v1.z, k);
      }

      if (!wearing) return;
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
      for (const table of [rods, arms_]) for (const rod of table) {
        rod.a.setFromMatrixPosition(rod.from.matrixWorld);
        rod.b.setFromMatrixPosition(rod.to.matrixWorld);
        // Past this the cloth is not on the wrong side of the rod, it is elsewhere.
        rod.far = rod.a.distanceTo(rod.b) / 2 + rod.r + .3;
      }
      rear.copy(chestRear).transformDirection(bones[BONE.chest].matrixWorld);
      // Bent forward on the run, his back looks up; the arm must take the cape back, not throw it over the shoulder.
      rear.y *= 1 - .8 * Math.hypot(rear.x, rear.z);
      rear.normalize();
      for (let i = 0; i < CAPE.length; i++) {
        const pin = cape.pins[i].setFromMatrixPosition(chains[i][0].matrixWorld);
        for (let j = 0; j < CAPE_ROWS; j++) v1.setFromMatrixPosition(chains[i][j].matrixWorld).toArray(shaped, (j * CAPE.length + i) * 3);
        // The cloth lies over the upper arms: an elbow that goes back carries the corner of the cape with it.
        if (capeHang.wings || i && i < CAPE.length - 1) for (const rod of arms_) clear(pin, rod, rear);
      }
      const floor = held || fallen ? null : ground(x, z), hem = floor === null ? null : floor + .05;
      if (still && !cape.fresh) cape.pin(); else cape.step(still ? 0 : dt, capeWind, rods, arms_, rear, hem, speed, turned, shaped);
      hang(chains, cape);
    }
  };
  if (keeper) makeCover();
  return hero;
}
