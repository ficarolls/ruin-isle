// Memory 2's picture on the terrace, "Four winters": the same temple four winters on, in snow at a blue dusk. The
// three keepers who leave are people (keeper.glb, cloaked and hooded, a sack on the back), each with a gait of his own,
// and their prints stay in the snow: three tracks to the gate. The gate stands in a piece of the temple's wall, warm
// gold light through it while it is open; it shuts, the gold goes, and Orrin lights the four bowls alone, his own short
// tracks from bowl to bowl. A fall on the shield bursts its snow in a ring; breath smokes in the cold.
import * as THREE from 'three';
import { lighter } from '../../../lighter.js';

/** About how many triangles a keeper who leaves is drawn with. */
const FOLK_TRIANGLES = 3600;
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import { TERRACE } from '../../../../levels/isle/terrace/index.js';
import { KEEPERS, wintersFrame } from '../../../../levels/isle/terrace/winters.js';

/** The winter dusk: the memory's light (passed in) turned blue, the warm left only in the gate and the bowls. */
export function winterHour(memory, toward) {
  return {
    ...memory,
    // The blue hour: the sun gone under the sea before Halden, a thin warm rim left at the horizon, no disc; the
    // light from the sky alone, cold, so the gate's gold and the bowls are the only warmth.
    sun: [toward.x * .99, -.05, toward.z * .99],
    skyTop: [.012, .018, .06], middleAway: [.035, .05, .13], middleSun: [.10, .09, .18],
    horizonAway: [.10, .13, .25], horizonSun: [.34, .22, .27], horizonCurve: [.7, 1, 5], discColor: [0, 0, 0],
    sunlight: [.10, .10, .16], skylight: [.34, .44, .78], bounce: [.10, .12, .20], side: [.16, .20, .36],
    sunBands: [-.2, .1, .4, .8], sunMix: [.5, .35, .6],
    haloColor: [.5, .3, .3], halo: [4, .01, 40, .02], aureole: [300, .08, 0, 0],
    clouds: { ...memory.clouds, hot: [.30, .34, .50], hotSun: [.52, .36, .40], mid: [.16, .19, .32], midSun: [.26, .21, .30], dark: [.06, .07, .15], tint: [.27, .30, .48] },
    airDensity: [.012, 1.4, .7, 1], moteColor: [.9, 1.0, 1.3]
  };
}

// The three cloaks: moss, slate and ochre, all muted (red is the hero's cloak only).
const CLOAKS = { moss: [.20, .25, .15], slate: [.20, .23, .29], ochre: [.40, .29, .13] };
const SACK = [.33, .27, .19];
// How each one walks. H: height in metres; T: one stride (two steps) in seconds; duty: the share of a stride each foot
// stands (left, right); lean and bow: the back and the head forward; side: the feet apart; lift: a foot's swing height.
const GAITS = [
  // The first walks and never looks back.
  { H: 1.98, T: 1.02, duty: [.54, .54], lean: .10, bow: .30, side: .10, lift: .085, swing: .30, strap: true },
  // The second looks back once, half way along.
  { H: 2.02, T: 1.08, duty: [.54, .54], lean: .05, bow: .16, side: .11, lift: .09, swing: .32, strap: true, look: .5 },
  // The old woman: smaller, bent, a limp on her right leg; she lays her hand on the gate's frame as she goes.
  { H: 1.98 * .86, T: .86, duty: [.64, .42], lean: .42, bow: .22, side: .12, lift: .06, swing: .12, limp: .05, touch: true }
];
const SPEED = 1.4;                                 // the rules' walk, metres a second (winters.js WINTER.walk)
const BEYOND = 2.6;                                // metres they are still drawn past the rules' end, down the stair
const WALL = { r: TERRACE.r + .8, thick: .55, high: 4.1, open: 1.7, jamb: 2.45 };
const PRINTS = 420;

const v1 = new THREE.Vector3(), v2 = new THREE.Vector3(), v3 = new THREE.Vector3(), v4 = new THREE.Vector3();
const q1 = new THREE.Quaternion(), q2 = new THREE.Quaternion(), q3 = new THREE.Quaternion();
const m1 = new THREE.Matrix4();
const UP = new THREE.Vector3(0, 1, 0);
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const seeded = i => { const s = Math.sin(i * 12.9898 + 78.233) * 43758.5453; return s - Math.floor(s); };

/** Turns `bone` so the way from it to `child` points along `dir` (world), the least turn. */
const t1 = new THREE.Vector3(), t2 = new THREE.Vector3(), t3 = new THREE.Vector3(), ts = new THREE.Vector3();
// The bones' world matrices are kept fresh as each is turned (updateMatrixWorld on it), so they are read directly.
const wpos = (b, out) => out.setFromMatrixPosition(b.matrixWorld);
const wquat = (b, out) => { b.matrixWorld.decompose(ts, out, ts); return out; };
/** Turns `bone` so the way from it to `child` points along `dir` (world), the least turn. */
function aim(bone, child, dir) {
  t3.copy(dir).normalize();
  wpos(bone, t1);
  wpos(child, t2);
  t2.sub(t1).normalize();
  q1.setFromUnitVectors(t2, t3);
  wquat(bone, q2).premultiply(q1);
  wquat(bone.parent, q3).invert();
  bone.quaternion.copy(q3.multiply(q2));
  bone.updateMatrixWorld(true);
}
/** Turns `bone` about a world axis. */
function turn(bone, axis, angle) {
  if (!angle) return;
  q1.setFromAxisAngle(axis, angle);
  wquat(bone, q2).premultiply(q1);
  wquat(bone.parent, q3).invert();
  bone.quaternion.copy(q3.multiply(q2));
  bone.updateMatrixWorld(true);
}
const r1 = new THREE.Vector3(), r2 = new THREE.Vector3(), r3 = new THREE.Vector3(), r4 = new THREE.Vector3(), r5 = new THREE.Vector3(), r6 = new THREE.Vector3();
/** Two bones reach for `goal` (world), the middle joint bending toward `pole`. */
function reach(upper, mid, end, goal, pole) {
  const a0 = wpos(upper, r1), b0 = wpos(mid, r2), c0 = wpos(end, r3);
  const a = a0.distanceTo(b0), b = b0.distanceTo(c0);
  const line = r4.copy(goal).sub(a0), d = Math.min(a + b - 1e-4, Math.max(Math.abs(a - b) + 1e-4, line.length()));
  line.normalize();
  const along = (a * a - b * b + d * d) / (2 * d), out = r5.copy(pole).addScaledVector(line, -pole.dot(line)).normalize();
  const knee = r6.copy(a0).addScaledVector(line, along).addScaledVector(out, Math.sqrt(Math.max(0, a * a - along * along)));
  const hand = r3.copy(a0).addScaledVector(line, d);
  aim(upper, mid, r5.copy(knee).sub(a0));
  aim(mid, end, hand.sub(wpos(mid, r2)));
}

// The way the keepers walk (the rules' path, hall -> pass -> gate -> out), and on past its end down the stair.
let way = null;
function theWay() {
  if (way) return way;
  const f = wintersFrame(), points = [f.hall, f.pass, f.gate, f.out];
  const legs = points.slice(1).map((p, i) => Math.hypot(p.x - points[i].x, p.z - points[i].z));
  way = { points, legs, whole: legs.reduce((a, b) => a + b, 0) };
  return way;
}
/** The point `d` metres along the way, and the way's heading there. */
function along(d, out = {}) {
  const { points, legs } = theWay();
  for (let j = 0; j < legs.length; j++) {
    if (d <= legs[j] || j === legs.length - 1) {
      const a = points[j], b = points[j + 1], u = Math.max(0, d / legs[j]);
      out.x = a.x + (b.x - a.x) * u; out.z = a.z + (b.z - a.z) * u;
      out.fx = (b.x - a.x) / legs[j]; out.fz = (b.z - a.z) / legs[j];
      // Round the corners: the heading turns over a metre before and after each bend.
      if (j < legs.length - 1 && d > legs[j] - 1) {
        const c = points[j + 2], n = Math.hypot(c.x - b.x, c.z - b.z), k = smooth(legs[j] - 1, legs[j] + 1, d) ;
        out.fx += ((c.x - b.x) / n - out.fx) * k; out.fz += ((c.z - b.z) / n - out.fz) * k;
      } else if (j > 0 && d < 1) {
        const p = points[j - 1], n = legs[j - 1], k = smooth(-1, 1, d);
        out.fx = (a.x - p.x) / n + (out.fx - (a.x - p.x) / n) * k; out.fz = (a.z - p.z) / n + (out.fz - (a.z - p.z) / n) * k;
      }
      const l = Math.hypot(out.fx, out.fz) || 1;
      out.fx /= l; out.fz /= l;
      return out;
    }
    d -= legs[j];
  }
  return out;
}

/** The ground under (x, z) in this memory: the snow on the floor and the landing past the gate, then the stair down. */
function ground(x, z) {
  const C = TERRACE, r = Math.hypot(x - C.x, z - C.z);
  return C.y + .04 - Math.max(0, r - (WALL.r + 1.7)) * .62;
}

/** A hood over the head and down to the shoulders, and a sack on the back: points of the model at rest (it looks down +X). */
function hoodAndSack(rest, sackSize) {
  const head = rest.head, top = rest.top, neck = rest.neck, chest = rest.chest;
  const tall = top.y - neck.y;
  const pos = [], bone = [], paint = [], index = [];
  // The hood: rings from its peak down to a collar on the shoulders, open at the face.
  const RINGS = 12, ROUND = 18, c = head.clone().lerp(top, .32);
  for (let j = 0; j <= RINGS; j++) {
    const t = j / RINGS;
    const y = top.y + tall * .1 - t * (top.y + tall * .1 - (neck.y - tall * .3));
    // Round over the head, widening to the shoulders; the peak a little forward and pointed.
    const r = t < .5 ? tall * .5 * Math.sin(Math.min(1, .25 + t * 1.6) * Math.PI / 2) : tall * (.5 + (t - .5) * 1.1);
    const open = t < .2 ? 0 : t < .32 ? (t - .2) / .12 * .95 : t < .72 ? .95 : .95 - (t - .72) / .28 * .5;
    for (let k = 0; k <= ROUND; k++) {
      const a = open + (Math.PI * 2 - 2 * open) * k / ROUND;
      const fwd = t < .2 ? tall * .05 * (1 - t / .2) : 0;
      pos.push(c.x - tall * .06 + Math.cos(a) * r + fwd, y, c.z + Math.sin(a) * r * (t > .5 ? 1 : .92));
      bone.push(t < .55 ? 1 : t < .8 ? 1 - (t - .55) / .25 : 0);
      paint.push(1);
    }
  }
  for (let j = 0; j < RINGS; j++) for (let k = 0; k < ROUND; k++) {
    const a = j * (ROUND + 1) + k, b = a + ROUND + 1;
    index.push(a, a + 1, b, b, a + 1, b + 1);
  }
  // The sack: a lumpy round bundle on the back, tied at the top.
  const base = pos.length / 3, s = sackSize, sc = new THREE.Vector3(chest.x - tall * 1.0, chest.y - tall * .25, chest.z);
  const sphere = new THREE.SphereGeometry(1, 12, 9), sp = sphere.attributes.position;
  for (let i = 0; i < sp.count; i++) {
    const x = sp.getX(i), y = sp.getY(i), z = sp.getZ(i), lump = 1 + .1 * Math.sin(x * 5 + y * 3) * Math.cos(z * 4);
    pos.push(sc.x + x * tall * .5 * s * lump, sc.y + y * tall * .72 * s * lump * (y > .7 ? .8 : 1), sc.z + z * tall * .7 * s * lump);
    bone.push(-1);
    paint.push(2);
  }
  for (let i = 0; i < sphere.index.count; i++) index.push(base + sphere.index.getX(i));
  return { pos, bone, paint, index };
}

/**
 * One keeper: keeper.glb's body and cloak merged into one skinned mesh with a hood and a sack (one draw), its own bones
 * posed each frame by a walk made here (no clip walks like a tired person carrying all he has).
 */
function makeFolk(gltf, name, gait, toon) {
  const source = gltf.scene;
  const body = source.getObjectByName('KeeperBody');
  const root = clone(source);
  root.position.set(0, 0, 0); root.quaternion.identity(); root.scale.setScalar(1);
  const cbody = root.getObjectByName('KeeperBody'), ccape = root.getObjectByName('Cape');
  root.updateMatrixWorld(true);
  cbody.skeleton.pose();
  root.updateMatrixWorld(true);
  const bones = cbody.skeleton.bones, byName = Object.fromEntries(bones.map(b => [b.name, b]));
  const B = n => byName[`mixamorig${n}`] ?? byName[n];
  const rest = {
    head: B('Head').getWorldPosition(new THREE.Vector3()), top: B('HeadTop_End').getWorldPosition(new THREE.Vector3()),
    neck: B('Neck').getWorldPosition(new THREE.Vector3()), chest: B('Spine2').getWorldPosition(new THREE.Vector3())
  };
  // Positions in the body's own space: the cloak's moved over from its own (their skins share the bones and the bind).
  const toBody = cbody.matrixWorld.clone().invert();
  const pieces = [[cbody.geometry, new THREE.Matrix4(), 0], [ccape.geometry, toBody.clone().multiply(ccape.matrixWorld), 1]];
  let count = 0;
  for (const [g] of pieces) count += g.attributes.position.count;
  const extra = hoodAndSack(rest, gait.touch ? .8 : 1);
  count += extra.pos.length / 3;
  const position = new Float32Array(count * 3), normal = new Float32Array(count * 3), uv = new Float32Array(count * 2);
  const skinIndex = new Uint16Array(count * 4), skinWeight = new Float32Array(count * 4), paint = new Float32Array(count * 4), index = [];
  const cloak = CLOAKS[name];
  let at = 0;
  const headBone = bones.indexOf(B('Head')), neckBone = bones.indexOf(B('Neck')), chestBone = bones.indexOf(B('Spine2'));
  const isHead = new Set(['Head', 'Neck', 'HeadTop_End'].map(n => bones.indexOf(B(n))));
  for (const [g, m, kind] of pieces) {
    const p = g.attributes.position, n = g.attributes.normal, t = g.attributes.uv, si = g.attributes.skinIndex, sw = g.attributes.skinWeight;
    const nm = new THREE.Matrix3().getNormalMatrix(m);
    for (let i = 0; i < p.count; i++, at++) {
      v1.fromBufferAttribute(p, i).applyMatrix4(m); position.set([v1.x, v1.y, v1.z], at * 3);
      v1.fromBufferAttribute(n, i).applyMatrix3(nm).normalize(); normal.set([v1.x, v1.y, v1.z], at * 3);
      if (t) uv.set([t.getX(i), t.getY(i)], at * 2);
      let head = 0;
      for (let c = 0; c < 4; c++) {
        skinIndex[at * 4 + c] = si.getComponent(i, c); skinWeight[at * 4 + c] = sw.getComponent(i, c);
        if (isHead.has(si.getComponent(i, c))) head += sw.getComponent(i, c);
      }
      // The body keeps its own light and dark in a plain dusk wool; its head lies in the hood's shadow; the cloak dyed.
      if (kind === 1) paint.set([...cloak, 0], at * 4);
      else if (head > .5) paint.set([cloak[0] * .3, cloak[1] * .3, cloak[2] * .3, 0], at * 4);
      else paint.set([.30, .28, .27, .85], at * 4);
    }
    const ix = g.index;
    const base = at - p.count;
    if (ix) for (let i = 0; i < ix.count; i++) index.push(base + ix.getX(i));
    else for (let i = 0; i < p.count; i++) index.push(base + i);
  }
  // The hood (on the head, giving way to the neck and chest down to the collar) and the sack (on the chest bone).
  const base = at;
  for (let i = 0; i < extra.pos.length / 3; i++, at++) {
    v1.set(extra.pos[i * 3], extra.pos[i * 3 + 1], extra.pos[i * 3 + 2]).applyMatrix4(toBody);
    position.set([v1.x, v1.y, v1.z], at * 3);
    const w = extra.bone[i];
    if (w < 0) { skinIndex.set([chestBone, 0, 0, 0], at * 4); skinWeight.set([1, 0, 0, 0], at * 4); }
    else { skinIndex.set([headBone, neckBone, chestBone, 0], at * 4); skinWeight.set([w, (1 - w) * .3, (1 - w) * .7, 0], at * 4); }
    const kind = extra.paint[i];
    paint.set(kind === 2 ? [...SACK, 0] : [cloak[0] * .92, cloak[1] * .92, cloak[2] * .92, 0], at * 4);
  }
  for (const i of extra.index) index.push(base + i);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(position, 3));
  geometry.setAttribute('normal', new THREE.BufferAttribute(normal, 3));
  geometry.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  geometry.setAttribute('skinIndex', new THREE.BufferAttribute(skinIndex, 4));
  geometry.setAttribute('skinWeight', new THREE.BufferAttribute(skinWeight, 4));
  geometry.setAttribute('aPaint', new THREE.BufferAttribute(paint, 4));
  geometry.setIndex(index);
  // Seen from behind at a few metres, a keeper needs no more than about 3 600 triangles (keeper.glb's body has 33 000):
  // the index list is made lighter once loaded (meshoptimizer keeps every vertex, so the skin stays as it is).
  lighter(position, Uint32Array.from(index), FOLK_TRIANGLES * 3 / index.length, .03).then(({ indices }) => {
    if (indices.length >= 3) geometry.setIndex(new THREE.BufferAttribute(indices, 1));
  });
  // The hood's own normals (the rest have theirs).
  const hoodNormals = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(position.slice(base * 3), 3));
  hoodNormals.setIndex(extra.index);
  hoodNormals.computeVertexNormals();
  normal.set(hoodNormals.attributes.normal.array, base * 3);
  hoodNormals.dispose();
  const fade = { value: 1 };
  const material = toon({ key: 'winter-folk', map: body.material.map ?? null, fade: true, side: THREE.DoubleSide, ash: false,
    uniforms: { uFade: fade },
    vertexHead: 'attribute vec4 aPaint;\n', vertex: 'vPaint = aPaint;\n', head: 'varying vec4 vPaint;\n',
    albedo: `float l = dot(diffuseColor.rgb, vec3(.3, .55, .15));
vec3 wool = vPaint.rgb * (.82 + .3 * vnoise(vAt.xz * 9. + vAt.y * 7.));
diffuseColor.rgb = mix(wool, vec3(l) * vec3(.62, .62, .7) + vPaint.rgb * .2, vPaint.a);
// Inside the hood and the cloak: the cloth's dark underside.
if (!gl_FrontFacing) diffuseColor.rgb *= .35;` });
  const mesh = new THREE.SkinnedMesh(geometry, material);
  mesh.name = `winter-${name}`;
  cbody.parent.add(mesh);
  mesh.position.copy(cbody.position); mesh.quaternion.copy(cbody.quaternion); mesh.scale.copy(cbody.scale);
  mesh.bind(cbody.skeleton, cbody.bindMatrix);
  mesh.castShadow = true;
  mesh.frustumCulled = false;
  // Everything else of the model goes: his body and cloak (now in the one mesh), his weapons.
  const drop = [];
  root.traverse(o => { if (o.isMesh && o !== mesh) drop.push(o); });
  for (const o of drop) o.parent.remove(o);
  // The figure: a group the world turns (looks down +Z), the model inside turned to look down it, its soles at the
  // group's origin and its hips over it (the bind pose stands wherever its maker left it).
  const box = new THREE.Box3().setFromBufferAttribute(cbody.geometry.attributes.position).applyMatrix4(cbody.matrixWorld);
  const sole = box.min.y, hipsAt = B('Hips').getWorldPosition(new THREE.Vector3());
  const tallest = box.max.y - sole;
  const ankle = (B('LeftFoot').getWorldPosition(new THREE.Vector3()).y - sole) / tallest;
  const hipH = (B('LeftUpLeg').getWorldPosition(new THREE.Vector3()).y - sole) / tallest;
  const group = new THREE.Group(), turner = new THREE.Group();
  root.position.set(-hipsAt.x, -sole, -hipsAt.z);
  turner.rotation.y = -Math.PI / 2;
  turner.add(root);
  turner.name ||= 'winter-turner'; group.add(turner);
  group.visible = false;
  const restQ = bones.map(b => b.quaternion.clone()), restP = bones.map(b => b.position.clone());
  const legs = ['Left', 'Right'].map(s => ({ up: B(`${s}UpLeg`), knee: B(`${s}Leg`), foot: B(`${s}Foot`), toe: B(`${s}ToeBase`) }));
  const arms = ['Left', 'Right'].map(s => ({ arm: B(`${s}Arm`), fore: B(`${s}ForeArm`), hand: B(`${s}Hand`) }));
  const spine = [B('Spine'), B('Spine1'), B('Spine2')], neck = B('Neck'), headB = B('Head');
  const capeRoots = ['CapeB1', 'CapeL1', 'CapeR1', 'CapeB2', 'CapeL2', 'CapeR2'].map(n => byName[n]).filter(Boolean);
  // The Keeper's cloak was made to spread over his great shoulders: on these thinner folk its sides fall in.
  const capeFold = [['CapeFL0', -.18], ['CapeFR0', .18], ['CapeL0', 0], ['CapeR0', 0]].map(([n, a]) => [byName[n], a]).filter(([b]) => b);
  const hips = B('Hips');
  return { group, mesh, material, fade, bones, restQ, restP, legs, arms, spine, neck, head: headB, capeRoots, capeFold, hips, ankle, hipH, scale: gait.H / tallest };
}

/** Where foot `i` (0 left, 1 right) of a walker `d` metres along stands, and whether it is down. */
function footAt(gait, d, i, out) {
  const S = SPEED * gait.T, duty = gait.duty[i], u = d / S + (i ? .5 : 0), c = Math.floor(u), f = u - c;
  const plant = (c - (i ? .5 : 0)) * S + duty * S / 2;
  let at = plant, lift = 0, heel = 0;
  if (f >= duty) {
    const s = (f - duty) / (1 - duty);
    at = plant + S * (s * s * (3 - 2 * s));
    lift = Math.sin(Math.PI * s) * gait.lift * (i && gait.limp ? .55 : 1);
  } else heel = smooth(duty * .55, duty, f) * .07;
  out.d = at; out.lift = lift + heel; out.down = f < duty; out.cycle = c; out.f = f;
  return out;
}

export function buildWinters({ toon, renderer, keeper, stone: terraceStone, baluster }) {
  const group = new THREE.Group();
  group.visible = false;
  const f = wintersFrame(), C = TERRACE, y0 = C.y;
  const stone = terraceStone ?? toon({ key: 'winter-stone', albedo: 'diffuseColor.rgb = vec3(.56, .52, .50);' });
  const wood = toon({ key: 'winter-wood', ash: false, albedo: `float plank = abs(fract(vAt.x * 1.7 + vAt.z * 1.7) - .5);
diffuseColor.rgb = vec3(.30, .20, .12) * (.75 + .35 * vnoise(vec2(vAt.y * 9., (vAt.x + vAt.z) * 2.))) * (1. - .35 * smoothstep(.44, .5, plank));` });
  // ash: false (all of these): the isle's colour wave draws its front ring on 'ash' materials; this is a memory.
  const snowMat = toon({ key: 'winter-snow', ash: false, albedo: 'diffuseColor.rgb = vec3(.80, .85, .96) * (.93 + .1 * vnoise(vAt.xz * 1.3));',
    after: '{ float g = step(.985, fract(sin(dot(floor(vAt.xz * 30.), vec2(12.9898, 78.233))) * 43758.5453)) * smoothstep(.2, .8, dot(n, normalize(v + uSun))); outgoingLight += vec3(.6, .7, 1.) * g * .5; }' });
  const wallStone = toon({ key: 'winter-wall', ash: false, albedo: `vec2 q = vAt.xz - vec2(${C.x.toFixed(1)}, ${C.z.toFixed(1)});
float u = atan(q.y, q.x) * ${WALL.r.toFixed(2)}, row = floor((vAt.y - ${y0.toFixed(1)}) / .46);
float brick = fract(u / 1.1 + mod(row, 2.) * .5), course = fract((vAt.y - ${y0.toFixed(1)}) / .46);
float k = fract(sin(dot(vec2(row, floor(u / 1.1 + mod(row, 2.) * .5)), vec2(12.9898, 78.233))) * 43758.5453);
float joint = max(1. - smoothstep(.0, .035, min(brick, 1. - brick) * 1.1), 1. - smoothstep(.0, .07, min(course, 1. - course)));
diffuseColor.rgb = vec3(.58, .53, .47) * (.84 + .18 * k) * (.9 + .14 * vnoise(vAt.xy * 3. + vAt.z)) * (1. - .35 * joint);` });

  // The angle of a point round the terrace's middle, and the gate's.
  const angle = p => Math.atan2(p.z - C.z, p.x - C.x);
  const gateA = angle(f.gate);
  const ring = (a, r, y = 0) => new THREE.Vector3(C.x + Math.cos(a) * r, y0 + y, C.z + Math.sin(a) * r);
  // The 4th bowl stands on the newel at one side of the gate's gap, its twin on the other.
  const bowlA = f.bowls.map(angle), gapHalf = Math.abs(bowlA[3] - gateA);
  const railR = C.r + .35;

  // --- Stone: the wall round the gate, its newels, the landing and stair outside, the four bowls: one mesh. ---
  const parts = [];
  // A block bent round the terrace: u0..u1 metres along the wall from the gate (at radius r0..r1), v0..v1 high.
  function block(a0, a1, r0, r1, h0, h1, n = 1) {
    const g = new THREE.BufferGeometry(), p = [];
    for (let i = 0; i < n; i++) {
      const b0 = a0 + (a1 - a0) * i / n, b1 = a0 + (a1 - a0) * (i + 1) / n;
      const c = [[b0, r0], [b1, r0], [b1, r1], [b0, r1]].map(([a, r]) => [C.x + Math.cos(a) * r, C.z + Math.sin(a) * r]);
      const lo = y0 + h0, hi = y0 + h1, quad = (A, Bq, Cq, D) => p.push(...A, ...Bq, ...Cq, ...A, ...Cq, ...D);
      const P = (k, y) => [c[k][0], y, c[k][1]];
      quad(P(0, lo), P(1, lo), P(1, hi), P(0, hi));          // inner face
      quad(P(2, lo), P(3, lo), P(3, hi), P(2, hi));          // outer face
      quad(P(0, hi), P(1, hi), P(2, hi), P(3, hi));          // top
      if (i === 0) quad(P(3, lo), P(0, lo), P(0, hi), P(3, hi));
      if (i === n - 1) quad(P(1, lo), P(2, lo), P(2, hi), P(1, hi));
    }
    g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
    // The quads wind either way: turn each face to look away from the block's middle.
    const pos = g.attributes.position, mid = ring((a0 + a1) / 2, (r0 + r1) / 2, (h0 + h1) / 2);
    for (let i = 0; i < pos.count; i += 3) {
      v1.fromBufferAttribute(pos, i); v2.fromBufferAttribute(pos, i + 1); v3.fromBufferAttribute(pos, i + 2);
      const nrm = v4.copy(v2).sub(v1).cross(v3.clone().sub(v1));
      const cen = v1.clone().add(v2).add(v3).divideScalar(3).sub(mid);
      if (nrm.dot(cen) < 0) { pos.setXYZ(i + 1, v3.x, v3.y, v3.z); pos.setXYZ(i + 2, v2.x, v2.y, v2.z); }
    }
    g.computeVertexNormals();
    return g;
  }
  const wr0 = WALL.r - WALL.thick / 2, wr1 = WALL.r + WALL.thick / 2;
  // The wall reaches from the column on one side of the gate to the one on the other (columns stand .5 rad apart).
  const wallHalf = .27, openA = WALL.open / 2 / WALL.r, segs = 14;
  for (const s of [-1, 1]) {
    const a0 = gateA + s * openA, a1 = gateA + s * wallHalf;
    parts.push(block(Math.min(a0, a1), Math.max(a0, a1), wr0, wr1, -1.2, WALL.high, segs));
    parts.push(block(Math.min(a0, a1) - (s < 0 ? .01 : 0), Math.max(a0, a1) + (s > 0 ? .01 : 0), wr0 - .12, wr1 + .12, WALL.high, WALL.high + .26, segs));
  }
  // Over the opening: an arch of thin upright slices, the soffit round.
  const ARCH = 12;
  for (let i = 0; i < ARCH; i++) {
    const u0 = -1 + 2 * i / ARCH, u1 = -1 + 2 * (i + 1) / ARCH, um = (u0 + u1) / 2;
    const bottom = WALL.jamb + Math.sqrt(Math.max(0, 1 - um * um)) * WALL.open / 2;
    parts.push(block(gateA + u0 * openA, gateA + u1 * openA, wr0, wr1, bottom, WALL.high, 1));
    parts.push(block(gateA + u0 * openA, gateA + u1 * openA, wr0 - .12, wr1 + .12, WALL.high, WALL.high + .26, 1));
  }
  // The newels at the gap's two sides, the 4th bowl on one of them.
  for (const a of [bowlA[3], gateA * 2 - bowlA[3]]) {
    const w = .2 / railR;
    parts.push(block(a - w, a + w, railR - .22, railR + .22, 0, 1.2, 1));
  }
  // The landing past the gate and a stair down from it.
  const outA = angle(f.out);
  parts.push(block(gateA - openA * 1.1, gateA + openA * 1.1, C.r - .2, WALL.r + 1.7, -.8, 0, 3));
  for (let i = 0; i < 6; i++) {
    const r0 = WALL.r + 1.7 + i * .45, h = -.28 * (i + 1);
    parts.push(block(outA - openA * 1.05, outA + openA * 1.05, r0, r0 + .45, h - .5, h, 3));
  }
  // The bowls on the balustrade.
  const bowlGeometry = new THREE.CylinderGeometry(.34, .2, .3, 14);
  for (const b of f.bowls) parts.push(bowlGeometry.clone().translate(b.x, y0 + 1.35, b.z));
  const masonry = new THREE.Mesh(mergeAll(parts), wallStone);
  masonry.castShadow = masonry.receiveShadow = true;
  masonry.name = 'winter-wall';
  masonry.name ||= 'winter-masonry'; group.add(masonry);

  // The balustrade again, with a gap at the gate (the terrace's own whole ring hides while this memory lasts).
  const gapFrom = gateA + gapHalf, gap = gapHalf * 2;
  const railGeometry = (y, tube) => new THREE.TorusGeometry(railR, tube, 6, 64, Math.PI * 2 - gap).rotateX(Math.PI / 2).rotateY(-gapFrom).translate(C.x, y0 + y, C.z);
  const rails = new THREE.Mesh(mergeAll([railGeometry(1.1, .2), railGeometry(.14, .2)]), stone);
  rails.castShadow = rails.receiveShadow = true;
  rails.name ||= 'winter-rails'; group.add(rails);
  if (baluster) {
    const turnY = Math.atan2(-f.toward.x, -f.toward.z), keep = [];
    for (let i = 0; i < 72; i++) {
      const a = i / 72 * Math.PI * 2 - turnY;
      let d = Math.atan2(Math.sin(a - gateA), Math.cos(a - gateA));
      if (Math.abs(d) > gapHalf + .03) keep.push(a);
    }
    const posts = new THREE.InstancedMesh(baluster, stone, keep.length);
    keep.forEach((a, i) => posts.setMatrixAt(i, m1.makeTranslation(C.x + Math.cos(a) * railR, y0 + .14, C.z + Math.sin(a) * railR)));
    posts.castShadow = posts.receiveShadow = true;
    posts.name ||= 'winter-posts'; group.add(posts);
  }

  // --- Snow lying: on the floor, the rail, the wall's top, the landing and the stair, the lintel ring: one mesh. ---
  const snowParts = [];
  const floorSnow = new THREE.CylinderGeometry(C.r - .05, C.r - .05, .04, 72, 1).translate(C.x, y0 + .02, C.z);
  snowParts.push(floorSnow);
  // A cap: the top half of a fatter tube, its lower half pressed up flat into the stone.
  const cap = (g, cy, tube) => {
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) if (p.getY(i) < cy + tube * .2) p.setY(i, cy + tube * .2);
    g.computeVertexNormals();
    return g;
  };
  snowParts.push(cap(new THREE.TorusGeometry(railR, .23, 6, 64, Math.PI * 2 - gap).rotateX(Math.PI / 2).rotateY(-gapFrom).translate(C.x, y0 + 1.1, C.z), y0 + 1.1, .23));
  for (const s of [-1, 1]) {
    const a0 = gateA + s * openA, a1 = gateA + s * wallHalf;
    snowParts.push(block(Math.min(a0, a1), Math.max(a0, a1), wr0 - .1, wr1 + .08, WALL.high + .26, WALL.high + .36, segs));
  }
  snowParts.push(block(gateA - openA - .01, gateA + openA + .01, wr0 - .1, wr1 + .08, WALL.high + .26, WALL.high + .36, 4));
  snowParts.push(block(gateA - openA * 1.1, gateA + openA * 1.1, C.r - .05, WALL.r + 1.7, 0, .04, 3));
  for (let i = 0; i < 6; i++) {
    const r0 = WALL.r + 1.7 + i * .45, h = -.28 * (i + 1);
    snowParts.push(block(outA - openA * 1.0, outA + openA * 1.0, r0, r0 + .36, h, h + .04, 3));
  }
  for (const a of [bowlA[3], gateA * 2 - bowlA[3]]) {
    const w = .21 / railR;
    snowParts.push(block(a - w, a + w, railR - .23, railR + .23, 1.2, 1.24, 1));
  }
  {
    // The lintel ring over the columns (terrace/index.js): the same arc, turned as the terrace is.
    const turnY = Math.atan2(-f.toward.x, -f.toward.z);
    const g = new THREE.TorusGeometry(railR, .46, 4, 40, 2.6).rotateX(Math.PI / 2).rotateY(Math.PI / 2 + 1.3).translate(0, 6.55, 0);
    cap(g, 6.55, .46);
    g.rotateY(turnY).translate(C.x, y0, C.z);
    snowParts.push(g);
  }
  const lying = new THREE.Mesh(mergeAll(snowParts), snowMat);
  lying.receiveShadow = true;
  lying.name = 'winter-snow';
  lying.name ||= 'winter-lying'; group.add(lying);

  // The hall's door behind Halden: a dark stone frame, the hall cold and empty within.
  const door = new THREE.Group();
  door.add(new THREE.Mesh(new THREE.BoxGeometry(3.4, 4.6, .6).translate(0, 2.3, 0), stone));
  door.add(new THREE.Mesh(new THREE.PlaneGeometry(2.2, 3.4).translate(0, 1.7, .31), new THREE.MeshBasicMaterial({ color: new THREE.Color(.012, .016, .03) })));
  const out0 = Math.hypot(f.hall.x - C.x, f.hall.z - C.z);
  const back = { x: C.x + (f.hall.x - C.x) / out0 * (C.r + .6), z: C.z + (f.hall.z - C.z) / out0 * (C.r + .6) };
  door.position.set(back.x, y0, back.z);
  door.rotation.y = Math.atan2(C.x - back.x, C.z - back.z);
  for (const o of door.children) o.castShadow = o.receiveShadow = true;
  door.name ||= 'winter-door'; group.add(door);

  // --- The gate's two leaves, hung in the opening: one draw. ---
  const leafShape = new THREE.Shape();
  const lw = WALL.open / 2 - .03, archR = WALL.open / 2;
  // From the hinge (x 0) to the middle (x lw); its top follows the arch, round about the opening's middle.
  const archTop = x => WALL.jamb + Math.sqrt(Math.max(0, archR * archR - (archR - x) ** 2));
  leafShape.moveTo(0, 0); leafShape.lineTo(lw, 0);
  for (let i = 0; i <= 10; i++) { const x = lw * (1 - i / 10); leafShape.lineTo(x, archTop(x) - .04); }
  leafShape.lineTo(0, 0);
  const leafGeometry = new THREE.ExtrudeGeometry(leafShape, { depth: .1, bevelEnabled: false, curveSegments: 4 }).translate(0, 0, -.05);
  const leaves = new THREE.InstancedMesh(leafGeometry, wood, 2);
  leaves.castShadow = leaves.receiveShadow = true;
  leaves.frustumCulled = false;
  leaves.name ||= 'winter-leaves'; group.add(leaves);
  const tangent = new THREE.Vector3(-Math.sin(gateA), 0, Math.cos(gateA)), outward = new THREE.Vector3(Math.cos(gateA), 0, Math.sin(gateA));
  const hinges = [1, -1].map(s => {
    const at = ring(gateA, WALL.r).addScaledVector(tangent, s * WALL.open / 2);
    // Shut the leaf runs from its hinge toward the opening's middle; open it lies back against the outside of the wall.
    const shutWay = tangent.clone().multiplyScalar(-s), openWay = outward.clone().addScaledVector(tangent, s * .25).normalize();
    // Its free edge (the arch side) faces the middle: the right-hand leaf is mirrored.
    return { at, s, shut: Math.atan2(-shutWay.z, shutWay.x), open: Math.atan2(-openWay.z, openWay.x) };
  });
  const placeLeaves = shut => {
    hinges.forEach((h, i) => {
      let d = h.shut - h.open;
      d = Math.atan2(Math.sin(d), Math.cos(d));
      const yawL = h.open + d * shut;
      q1.setFromAxisAngle(UP, yawL);
      // A leaf is drawn mirrored on one side so both arches meet in the middle.
      v1.set(1, 1, h.s > 0 ? 1 : -1);
      leaves.setMatrixAt(i, m1.compose(h.at, q1, v1));
    });
    leaves.instanceMatrix.needsUpdate = true;
  };
  placeLeaves(0);

  // --- The gold beyond the open gate, and its fan of light on the snow: the only warm light until the bowls. ---
  const goldUniforms = { uGold: { value: 1 }, uTime: { value: 0 } };
  const goldMaterial = new THREE.ShaderMaterial({
    uniforms: goldUniforms, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    vertexShader: 'attribute float aKind; varying vec2 vUv; varying float vKind; void main() { vUv = uv; vKind = aKind; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `uniform float uGold, uTime; varying vec2 vUv; varying float vKind;
void main() {
  vec3 gold = vec3(2.1, 1.25, .48);
  float a;
  if (vKind < .5) {
    // The opening itself, filled with light from below and beyond: brightest low in its middle.
    float x = abs(vUv.x - .5) * 2.;
    a = (1. - smoothstep(.55, 1., x)) * mix(1., .35, vUv.y) * (1. - smoothstep(.8, 1., vUv.y)) * (.92 + .08 * sin(uTime * 2.1));
  } else {
    // The fan on the snow: from the threshold inward, widening, fading.
    float x = abs(vUv.x - .5) * 2.;
    a = (1. - smoothstep(.45 + .45 * vUv.y, .7 + .5 * vUv.y, x)) * pow(1. - vUv.y, 1.6) * .32;
  }
  gl_FragColor = vec4(gold * a * uGold, 1.);
}`
  });
  {
    const gate = ring(gateA, WALL.r + .35), inward = outward.clone().negate();
    const glowH = WALL.jamb + WALL.open / 2 + .2, gw = WALL.open + .3;
    const g1 = new THREE.PlaneGeometry(gw, glowH).translate(0, glowH / 2, 0);
    g1.lookAt(inward);
    g1.translate(gate.x, y0, gate.z);
    g1.setAttribute('aKind', new THREE.Float32BufferAttribute(new Array(4).fill(0), 1));
    // The fan: a quad on the snow from the threshold 5 m in.
    const near = ring(gateA, C.r - .1, .05), farW = 3.6, len = 5.5;
    // Across the way in, on the ground (from the way in itself: the fan must not fold into a line).
    const g2 = new THREE.BufferGeometry(), sideW = new THREE.Vector3(-inward.z, 0, inward.x).normalize();
    const P = (w, l) => near.clone().addScaledVector(inward, l).addScaledVector(sideW, w);
    const corners = [P(-WALL.open * .5, 0), P(WALL.open * .5, 0), P(farW, len), P(-farW, len)];
    g2.setAttribute('position', new THREE.Float32BufferAttribute(corners.flatMap(c => [c.x, c.y, c.z]), 3));
    g2.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1], 2));
    g2.setAttribute('normal', new THREE.Float32BufferAttribute(new Array(12).fill(0).map((_, i) => i % 3 === 1 ? 1 : 0), 3));
    g2.setAttribute('aKind', new THREE.Float32BufferAttribute([1, 1, 1, 1], 1));
    g2.setIndex([0, 1, 2, 0, 2, 3]);
    // Two meshes, not merged: mergeAll keeps position, normal and uv only, and without aKind the fan drew as a long bright
    // sliver across the snow.
    // The fan on the snow is not drawn: flat on the floor, seen from eye height, it read as one hard bright line across
    // the terrace. The gate's warm light (lights) spreads its gold on the snow instead.
    g2.dispose();
    for (const [g, name] of [[g1, 'winter-gold-door']]) {
      const gold = new THREE.Mesh(g, goldMaterial);
      gold.frustumCulled = false;
      gold.renderOrder = 3;
      gold.name = name;
      group.add(gold);
    }
  }
  const goldLight = ring(gateA, WALL.r - .4, 1.6);

  // --- The three keepers. ---
  const folk = keeper ? KEEPERS.map((name, i) => makeFolk(keeper, name, GAITS[i], toon)) : [];
  for (const k of folk) group.add(k.group);

  // --- Orrin's shield over his head, and the snow on it (then on him). ---
  const shield = new THREE.Mesh(new THREE.CylinderGeometry(.55, .55, .08, 20), wood);
  const shieldSnow = new THREE.Mesh(new THREE.SphereGeometry(.42, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, .5, 1), snowMat);
  shield.castShadow = shieldSnow.castShadow = true;
  shield.name ||= 'winter-shield'; shieldSnow.name ||= 'winter-shield-snow'; group.add(shield, shieldSnow);

  // --- The bowls' snow (it melts as each is lit) and their flames: one draw each. ---
  const bowlSnow = new THREE.InstancedMesh(new THREE.SphereGeometry(.3, 12, 5, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, .45, 1), snowMat, 4);
  f.bowls.forEach((b, i) => bowlSnow.setMatrixAt(i, m1.makeTranslation(b.x, y0 + 1.47, b.z)));
  bowlSnow.frustumCulled = false;
  bowlSnow.name ||= 'winter-bowl-snow'; group.add(bowlSnow);
  const flameUniforms = { uTime: { value: 0 } };
  const flames = new THREE.InstancedMesh(new THREE.ConeGeometry(.16, .55, 10, 4, true).translate(0, .3, 0), new THREE.ShaderMaterial({
    uniforms: flameUniforms, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `uniform float uTime; varying float vUp;
void main() {
  vec3 p = position; float id = float(gl_InstanceID); vUp = clamp(p.y / .58, 0., 1.);
  p.x += sin(uTime * 7. + id * 2. + p.y * 6.) * .05 * vUp; p.z += cos(uTime * 6. + id * 3. + p.y * 5.) * .04 * vUp;
  p.y *= .85 + .2 * sin(uTime * 9. + id * 1.7);
  gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(p, 1.);
}`,
    fragmentShader: 'varying float vUp; void main() { vec3 c = mix(vec3(2.6, 1.5, .5), vec3(1.6, .45, .1), vUp); gl_FragColor = vec4(c * (1. - vUp * vUp) * .9, 1.); }'
  }), 4);
  flames.frustumCulled = false;
  flames.count = 0;
  flames.name ||= 'winter-flames'; group.add(flames);

  // --- Falling snow: soft flakes drifting down round the terrace, moved in the shader. ---
  const FLAKES = 900, flakePos = new Float32Array(FLAKES * 3), flakeSeed = new Float32Array(FLAKES);
  for (let i = 0; i < FLAKES; i++) {
    const a = seeded(i) * Math.PI * 2, r = Math.sqrt(seeded(i + .5)) * (C.r + 9);
    flakePos.set([C.x + Math.cos(a) * r, seeded(i + .25) * 14, C.z + Math.sin(a) * r], i * 3);
    flakeSeed[i] = seeded(i + .75);
  }
  const pointScale = { value: 400 };
  const flakeGeometry = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(flakePos, 3)).setAttribute('aSeed', new THREE.BufferAttribute(flakeSeed, 1));
  const flakeUniforms = { uTime: { value: 0 }, uScale: pointScale, uBase: { value: y0 - 3 } };
  const flakes = new THREE.Points(flakeGeometry, new THREE.ShaderMaterial({
    uniforms: flakeUniforms, transparent: true, depthWrite: false,
    vertexShader: `attribute float aSeed; uniform float uTime, uScale, uBase; varying float vA;
void main() {
  vec3 p = position;
  p.y = uBase + mod(p.y - uTime * (.55 + .45 * aSeed), 14.);
  p.x += sin(uTime * (.4 + aSeed * .5) + aSeed * 40.) * .5 + uTime * .12;
  p.z += cos(uTime * (.3 + aSeed * .4) + aSeed * 23.) * .5;
  p.x = mod(p.x - ${(C.x - 18).toFixed(1)}, 36.) + ${(C.x - 18).toFixed(1)};
  vec4 mv = modelViewMatrix * vec4(p, 1.);
  gl_PointSize = clamp(uScale * (.035 + .05 * aSeed) / max(.5, -mv.z), 1., 24.);
  vA = smoothstep(.0, 1.5, p.y - uBase) * smoothstep(14., 12., p.y - uBase) * (1. - smoothstep(25., 40., -mv.z));
  gl_Position = projectionMatrix * mv;
}`,
    fragmentShader: 'varying float vA; void main() { float d = length(gl_PointCoord - .5); gl_FragColor = vec4(vec3(.82, .88, 1.05), smoothstep(.5, .1, d) * .85 * vA); }'
  }));
  flakes.frustumCulled = false;
  flakes.name ||= 'winter-flakes'; group.add(flakes);

  // --- Breath and the shield's snow: one pool of soft points, moved here. ---
  const PUFFS = 220, puffPos = new Float32Array(PUFFS * 3), puffSize = new Float32Array(PUFFS), puffAlpha = new Float32Array(PUFFS);
  const puffs = Array.from({ length: PUFFS }, () => ({ life: 0, age: 0, vx: 0, vy: 0, vz: 0, grow: 0, size: 0, a: 0, fall: 0 }));
  const puffGeometry = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(puffPos, 3))
    .setAttribute('aSize', new THREE.BufferAttribute(puffSize, 1)).setAttribute('aAlpha', new THREE.BufferAttribute(puffAlpha, 1));
  const puffPoints = new THREE.Points(puffGeometry, new THREE.ShaderMaterial({
    uniforms: { uScale: pointScale }, transparent: true, depthWrite: false,
    vertexShader: `attribute float aSize, aAlpha; uniform float uScale; varying float vA;
void main() { vec4 mv = modelViewMatrix * vec4(position, 1.); vA = aAlpha; gl_PointSize = clamp(uScale * aSize / max(.3, -mv.z), 0., 160.); gl_Position = projectionMatrix * mv; }`,
    fragmentShader: 'varying float vA; void main() { float d = length(gl_PointCoord - .5); float a = smoothstep(.5, .0, d); gl_FragColor = vec4(vec3(.80, .86, 1.0), a * a * vA); }'
  }));
  puffPoints.frustumCulled = false;
  puffPoints.name ||= 'winter-puffs'; group.add(puffPoints);
  let puffNext = 0;
  const emit = (x, y, z, o) => {
    const p = puffs[puffNext = (puffNext + 1) % PUFFS];
    Object.assign(p, { life: o.life, age: 0, vx: o.vx, vy: o.vy, vz: o.vz, size: o.size, grow: o.grow, a: o.a, fall: o.fall ?? 0 });
    puffPos.set([x, y, z], puffNext * 3);
  };
  const breathe = (x, y, z, fx, fz) => {
    for (let i = 0; i < 5; i++) {
      const s = Math.random();
      emit(x + fx * .05, y, z + fz * .05, { life: 1.3 + s * .6, vx: fx * (.25 + s * .2) + (Math.random() - .5) * .06, vy: .06 + s * .06, vz: fz * (.25 + s * .2) + (Math.random() - .5) * .06, size: .06, grow: .22 + s * .1, a: .26 });
    }
  };
  const burst = (x, y, z) => {
    for (let i = 0; i < 46; i++) {
      const a = i / 46 * Math.PI * 2 + Math.random() * .2, v = 1.6 + Math.random() * 1.6;
      emit(x, y, z, { life: .8 + Math.random() * .5, vx: Math.cos(a) * v, vy: .6 + Math.random() * 1.4, vz: Math.sin(a) * v, size: .07 + Math.random() * .05, grow: .06, a: .95, fall: 5.5 });
    }
    for (let i = 0; i < 14; i++) {
      const a = Math.random() * Math.PI * 2, v = .5 + Math.random() * .6;
      emit(x, y, z, { life: 1.2 + Math.random() * .6, vx: Math.cos(a) * v, vy: .2 + Math.random() * .4, vz: Math.sin(a) * v, size: .2, grow: .5, a: .4, fall: .6 });
    }
  };

  // --- Prints in the snow: dark blue soles, laid as feet come down and kept. One draw. ---
  const printGeometry = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  const prints = new THREE.InstancedMesh(printGeometry, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    // Multiplied into the snow, so a print is the snow's own light, darker and bluer, at any hour.
    blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.DstColorFactor, blendDst: THREE.ZeroFactor,
    vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.); }',
    fragmentShader: `varying vec2 vUv;
void main() {
  // A boot's sole: a broad front and a round heel, with a soft rim pushed up round it.
  vec2 p = vUv - .5; p.y *= -1.;
  float front = length(vec2(p.x / .44, (p.y - .14) / .36)), heel = length(vec2(p.x / .36, (p.y + .3) / .2));
  float d = min(front, heel);
  float inside = 1. - smoothstep(.75, 1., d);
  vec3 c = mix(vec3(.22, .30, .66), vec3(.48, .57, .88), smoothstep(.2, .95, d));
  gl_FragColor = vec4(mix(vec3(1.), c, inside), 1.);
}`
  }), PRINTS);
  prints.count = 0;
  prints.frustumCulled = false;
  prints.renderOrder = 2;
  prints.name ||= 'winter-prints'; group.add(prints);
  let printAt = 0;
  const lay = (x, z, yaw, w, l, mirror = 1) => {
    const y = ground(x, z) + .005;
    q1.setFromAxisAngle(UP, yaw);
    prints.setMatrixAt(printAt % PRINTS, m1.compose(v1.set(x, y, z), q1, v2.set(w * mirror, 1, l)));
    printAt++;
    prints.count = Math.min(PRINTS, printAt);
    prints.instanceMatrix.needsUpdate = true;
  };

  // State of the picture between frames.
  const walkers = folk.map(() => ({ d: null, ruleD: null, beyond: 0, laid: [-1, -1], m: 0, yaw: null, breath: 1 + Math.random() * 2 }));
  let story = null, shut = 0, time = 0, orrinWas = null, orrinStep = 0, orrinFoot = 0;
  const breath = { halden: 1.2, orrin: 2.6 };
  function reset(s) {
    story = s;
    printAt = 0; prints.count = 0;
    for (const w of walkers) Object.assign(w, { d: null, ruleD: null, beyond: 0, laid: [-1, -1], m: 0, yaw: null });
    orrinWas = null; orrinStep = 0;
    for (const p of puffs) p.life = 0;
    shut = s?.gate === 'shut' ? 1 : 0;
  }

  const foot = {}, here = {}, there = {};
  /** Poses keeper `i` `d` metres along its way, `m` how much it walks (0 standing). */
  function pose(i, k, w, run, dt) {
    const gait = GAITS[i], d = w.d, m = w.m, { whole } = theWay();
    along(d, here);
    // The heading turns smoothly.
    const goal = Math.atan2(here.fx, here.fz);
    if (w.yaw === null) w.yaw = goal;
    let dy = Math.atan2(Math.sin(goal - w.yaw), Math.cos(goal - w.yaw));
    w.yaw += dy * Math.min(1, dt * 6);
    const fx = Math.sin(w.yaw), fz = Math.cos(w.yaw);
    const fwd = v1.set(fx, 0, fz).clone(), left = new THREE.Vector3(fz, 0, -fx);
    // Back to the made pose, then each part turned from there.
    k.bones.forEach((b, j) => { b.quaternion.copy(k.restQ[j]); b.position.copy(k.restP[j]); });
    // The feet first: where they stand decides how low the hips ride.
    const feet = [0, 1].map(s => {
      footAt(gait, d, s, foot);
      along(foot.d, there);
      const side = (s ? -1 : 1) * gait.side * (gait.H / 1.98);
      const stand = { x: here.x + left.x * side, z: here.z + left.z * side };
      const walkAt = { x: there.x + left.x * side, z: there.z + left.z * side };
      const x = stand.x + (walkAt.x - stand.x) * m, z = stand.z + (walkAt.z - stand.z) * m;
      return { x, z, y: ground(x, z) + k.ankle * gait.H + foot.lift * m * (gait.H / 1.98), down: foot.down, f: foot.f };
    });
    const leg = (k.hipH - k.ankle) * gait.H * .985;
    let drop = 0;
    for (const p of feet) {
      const hd = Math.hypot(p.x - here.x, p.z - here.z), room = Math.sqrt(Math.max(0, leg * leg - hd * hd));
      drop = Math.max(drop, (ground(here.x, here.z) + k.hipH * gait.H) - (p.y + room));
    }
    // The old woman dips onto her bad leg.
    if (gait.limp && feet[1].down) drop += gait.limp * m * Math.sin(Math.PI * Math.min(1, feet[1].f / gait.duty[1]));
    const y = ground(here.x, here.z) - drop - .015;
    k.group.position.set(here.x, y, here.z);
    k.group.rotation.y = w.yaw;
    k.group.scale.setScalar(k.scale);
    k.group.updateMatrixWorld(true);
    // A cycle's phase for the arms and the sway: the left foot's.
    const phase = (d / (SPEED * gait.T)) * Math.PI * 2;
    // The back bent forward, the head bowed (a sad going), and the second's one look back half way.
    turn(k.spine[0], left, gait.lean * .5 + .02 * m * Math.sin(phase * 2));
    turn(k.spine[1], left, gait.lean * .35);
    turn(k.spine[0], fwd, .05 * m * Math.sin(phase) * (gait.limp ? 2 : 1));
    if (gait.look) {
      const mid = whole * gait.look, look = smooth(mid - 1, mid - .55, d) * (1 - smooth(mid + .35, mid + .85, d));
      if (look > 0) {
        const hx = run.hero.x - here.x, hz = run.hero.z - here.z, way = Math.sign(fx * hz - fz * hx) || 1;
        turn(k.spine[2], UP, way * .45 * look);
        turn(k.neck, UP, way * .35 * look);
        turn(k.head, UP, way * .55 * look);
        turn(k.head, left, -.1 * look);
      }
    }
    turn(k.neck, left, gait.bow * .55);
    turn(k.head, left, gait.bow * .45);
    // Its tops drawn in toward the neck, then its sides fall in.
    wpos(k.spine[2], v4);
    for (const [b, a] of k.capeFold) {
      wpos(b, t1);
      const lat = (t1.x - v4.x) * left.x + (t1.z - v4.z) * left.z;
      t1.addScaledVector(left, -lat * .35);
      b.parent.worldToLocal(t1);
      b.position.copy(t1);
      b.updateMatrixWorld(true);
      turn(b, fwd, a);
    }
    // The cloak trails a little as they walk.
    for (const b of k.capeRoots) turn(b, left, (.16 + .04 * Math.sin(phase * 2 + 1)) * m * (b.name.endsWith('2') ? .5 : 1));
    // Arms: hanging, swinging against the legs; the right hand holds the sack's strap at the chest.
    const touch = gait.touch ? touchOf(d, here) : 0;
    k.arms.forEach((a, s) => {
      const sideOut = s ? -1 : 1, swing = Math.sin(phase + (s ? 0 : Math.PI)) * gait.swing * m;
      if (s === 1 && gait.strap) {
        aim(a.arm, a.fore, v2.set(0, -1, 0).addScaledVector(fwd, .32).addScaledVector(left, .12));
        aim(a.fore, a.hand, v2.set(0, .85, 0).addScaledVector(fwd, .45).addScaledVector(left, .45));
        return;
      }
      if (s === 1 && touch > 0) {
        // The old woman's hand on the gate's frame as she goes through.
        const post = postFor(here);
        const goalHand = wpos(a.hand, new THREE.Vector3()).lerp(post, touch);
        reach(a.arm, a.fore, a.hand, goalHand, v2.set(0, -1, 0).addScaledVector(fwd, -.4));
        return;
      }
      aim(a.arm, a.fore, v2.set(0, -1, 0).addScaledVector(left, .2 * sideOut).addScaledVector(fwd, swing));
      aim(a.fore, a.hand, v2.set(0, -1, 0).addScaledVector(fwd, .35 + swing * .6).addScaledVector(left, .08 * sideOut));
    });
    // Legs reach their feet, knees forward; the feet lie along the way, the toe pressing at the step's end.
    k.legs.forEach((l, s) => {
      const p = feet[s];
      reach(l.up, l.knee, l.foot, v2.set(p.x, p.y, p.z), v3.copy(fwd).addScaledVector(left, (s ? -1 : 1) * .1));
      const toe = v2.copy(fwd).setY(p.down ? -.15 - .5 * smooth(.6, 1, p.f / (gait.duty[s])) * m : -.05);
      aim(l.foot, l.toe, toe);
    });
    return { fx, fz };
  }
  // How much the old woman's hand lies on the frame: as she passes through the gate, and all the while she waits in it.
  const gateD = () => { const w = theWay(); return w.legs[0] + w.legs[1]; };
  const touchOf = d => 1 - smooth(.25, .9, Math.abs(d - (gateD() - .15)));
  const postFor = at => {
    // The jamb on her right as she goes out.
    const a = ring(gateA, WALL.r - WALL.thick / 2 - .02).addScaledVector(tangent, -WALL.open / 2 + .02);
    const b = ring(gateA, WALL.r - WALL.thick / 2 - .02).addScaledVector(tangent, WALL.open / 2 - .02);
    const right = { x: -Math.cos(walkers[2]?.yaw ?? 0), z: Math.sin(walkers[2]?.yaw ?? 0) };
    const pick = (a.x - at.x) * right.x + (a.z - at.z) * right.z > (b.x - at.x) * right.x + (b.z - at.z) * right.z ? a : b;
    pick.y = ground(at.x, at.z) + 1.22;
    return pick;
  };

  let on = false;
  return {
    group,
    get on() { return on; },
    update(run, frame) {
      let dt = frame?.dt ?? 1 / 60;
      const s = run.part === 'terrace' && run.story?.n === 2 ? run.story : null;
      on = group.visible = !!s;
      if (!s) { story = null; return; }
      if (s !== story) reset(s);
      dt = Math.min(.1, dt || 0);
      const camera = frame?.camera;
      time += dt;
      flakeUniforms.uTime.value = time;
      flameUniforms.uTime.value = goldUniforms.uTime.value = time;
      if (renderer) {
        const h = renderer.domElement.height || 800;
        pointScale.value = h / (2 * Math.tan(THREE.MathUtils.degToRad((camera?.fov ?? 45) / 2)));
      }
      const { whole } = theWay();
      // The keepers, on the rules' way and a little past its end, down the stair.
      folk.forEach((k, i) => {
        const r = s.keepers[i], w = walkers[i];
        if (!r || r.walk === null) { k.group.visible = false; return; }
        const ruleD = r.gone ? whole : r.walk * whole;
        if (w.d === null) { w.d = ruleD; w.ruleD = ruleD; if (r.gone) w.beyond = BEYOND; }
        if (r.gone) w.beyond = Math.min(BEYOND, w.beyond + SPEED * dt);
        const target = ruleD + w.beyond;
        const before = w.d;
        w.d += (target - w.d) * Math.min(1, dt * 12);
        if (Math.abs(target - w.d) > 3) w.d = target;
        const speed = dt > 0 ? (w.d - before) / dt : 0;
        w.m += (Math.min(1, Math.max(0, speed / SPEED)) - w.m) * Math.min(1, dt * 5);
        k.group.visible = w.beyond < BEYOND;
        k.fade.value = 1 - smooth(BEYOND * .45, BEYOND, w.beyond);
        // Their prints, laid analytically from the way walked: the same however the run began.
        for (let side = 0; side < 2; side++) {
          const gait = GAITS[i], S = SPEED * gait.T;
          for (let guard = 0; guard < 400; guard++) {
            const c = w.laid[side] + 1, plant = (c - (side ? .5 : 0)) * S + gait.duty[side] * S / 2;
            if (plant > w.d + gait.duty[side] * S / 2 - .05) break;
            w.laid[side] = c;
            if (plant < .4 || plant > whole + .9) continue;
            along(plant, there);
            const sideW = (side ? -1 : 1) * gait.side * (gait.H / 1.98), lx = there.fz, lz = -there.fx;
            const px = there.x + lx * sideW, pz = there.z + lz * sideW;
            const small = gait.H / 1.98, drag = gait.limp && side ? 1.45 : 1;
            lay(px, pz, Math.atan2(there.fx, there.fz) + (side ? .06 : -.06), .17 * small, .36 * small * drag, side ? -1 : 1);
          }
        }
        if (!k.group.visible) return;
        const facing = pose(i, k, w, run, dt);
        // Breath in the cold, now and then, at the mouth.
        if ((w.breath -= dt) <= 0) {
          w.breath = 2.4 + Math.random() * 1.6;
          wpos(k.head, v4);
          breathe(v4.x + facing.fx * .12, v4.y - .02, v4.z + facing.fz * .12, facing.fx, facing.fz);
        }
      });
      // The gate shuts by itself after the last; the gold goes with it.
      shut = Math.min(1, Math.max(0, shut + (s.gate === 'shut' ? 1 : -1) * dt * .9));
      const eased = shut * shut * (3 - 2 * shut);
      placeLeaves(eased);
      goldUniforms.uGold.value = 1 - smooth(.15, .95, shut);
      // Orrin: the shield over his head while the lesson lasts, the snow on it, then on him; his prints and breath.
      const orrin = run.enemies.find(e => e.type === 'orrin');
      const kneel = s.phase === 'lesson';
      shield.visible = !!orrin && kneel;
      if (orrin) {
        shield.position.set(orrin.x, y0 + (kneel ? 1.45 : 1.9), orrin.z);
        const onHead = s.phase === 'snow';
        shieldSnow.visible = kneel && s.hits < 2 || onHead;
        shieldSnow.position.set(orrin.x, y0 + (onHead ? 1.82 : 1.5), orrin.z);
        shieldSnow.scale.setScalar(kneel ? 1 - s.hits * .4 : 1);
        if (orrinWas && s.phase === 'bowls') {
          const dx = orrin.x - orrinWas.x, dz = orrin.z - orrinWas.z, dd = Math.hypot(dx, dz);
          if (dd > 0 && dd < 1) {
            orrinStep += dd;
            if (orrinStep > .62) {
              orrinStep = 0;
              orrinFoot ^= 1;
              const side = orrinFoot ? .13 : -.13, ux = dx / dd, uz = dz / dd;
              lay(orrin.x + uz * side, orrin.z - ux * side, Math.atan2(ux, uz), .19, .4, orrinFoot ? -1 : 1);
            }
          }
        }
        orrinWas = { x: orrin.x, z: orrin.z };
        if ((breath.orrin -= dt) <= 0) {
          breath.orrin = 2.8 + Math.random() * 1.4;
          const fx = orrin.fx ?? 0, fz = orrin.fz ?? 1;
          breathe(orrin.x + fx * .2, y0 + 1.56, orrin.z + fz * .2, fx, fz);
        }
      } else shieldSnow.visible = false;
      const h = run.hero;
      if ((breath.halden -= dt) <= 0) {
        breath.halden = 2.2 + Math.random() * 1.4;
        const tx = orrin ? orrin.x - h.x : 0, tz = orrin ? orrin.z - h.z : 1, d = Math.hypot(tx, tz) || 1;
        if (!(h.air > 0)) breathe(h.x + tx / d * .2, (h.y ?? y0) + 1.82, h.z + tz / d * .2, tx / d, tz / d);
      }
      // The bowls: lit ones lose their snow and burn.
      flames.count = 0;
      f.bowls.forEach((b, i) => {
        const lit = s.lit > i;
        bowlSnow.setMatrixAt(i, m1.makeScale(lit ? 0 : 1, lit ? 0 : 1, lit ? 0 : 1).setPosition(b.x, y0 + 1.47, b.z));
        if (lit) flames.setMatrixAt(flames.count++, m1.makeTranslation(b.x, y0 + 1.45, b.z));
      });
      bowlSnow.instanceMatrix.needsUpdate = true;
      flames.instanceMatrix.needsUpdate = true;
      // The pool of puffs.
      for (let i = 0; i < PUFFS; i++) {
        const p = puffs[i];
        if (p.life <= 0) { puffAlpha[i] = 0; continue; }
        p.age += dt;
        if (p.age >= p.life) { p.life = 0; puffAlpha[i] = 0; continue; }
        p.vy -= p.fall * dt;
        const drag = Math.exp(-dt * (p.fall > 1 ? .6 : 1.6));
        p.vx *= drag; p.vz *= drag;
        puffPos[i * 3] += p.vx * dt; puffPos[i * 3 + 1] += p.vy * dt; puffPos[i * 3 + 2] += p.vz * dt;
        const t = p.age / p.life;
        puffSize[i] = p.size + p.grow * t;
        puffAlpha[i] = p.a * smooth(0, .12, t) * (1 - smooth(.35, 1, t));
      }
      puffGeometry.attributes.position.needsUpdate = puffGeometry.attributes.aSize.needsUpdate = puffGeometry.attributes.aAlpha.needsUpdate = true;
    },
    event(e) {
      if (!on || !story) return;
      // A fall on the shield: its snow bursts off in a ring.
      if (e.type === 'shield') burst(e.x, y0 + 1.5, e.z);
    },
    /** The warm sources (make.js lights): the gold of the open gate, then the four small fires. */
    lights(run) {
      const s = run.part === 'terrace' && run.story?.n === 2 ? run.story : null;
      if (!s) return [];
      const out = [];
      const gold = 1 - smooth(.15, .95, shut);
      if (gold > 0) out.push({ x: goldLight.x, y: goldLight.y, z: goldLight.z, r: 8, strength: 3.2 * gold });
      f.bowls.forEach((b, i) => { if (s.lit > i) out.push({ x: b.x, y: y0 + 1.9, z: b.z, r: 4.2, strength: 2.4 }); });
      return out;
    }
  };
}

/** Plain geometries merged into one (position and normal only; uvs where all have them). */
function mergeAll(list) {
  const flat = list.map(g => g.index ? g.toNonIndexed() : g);
  let count = 0;
  for (const g of flat) count += g.attributes.position.count;
  const position = new Float32Array(count * 3), normal = new Float32Array(count * 3);
  const kinds = flat.every(g => g.attributes.aKind), uvs = flat.every(g => g.attributes.uv);
  const kind = kinds ? new Float32Array(count) : null, uv = uvs ? new Float32Array(count * 2) : null;
  let at = 0;
  for (const g of flat) {
    if (!g.attributes.normal) g.computeVertexNormals();
    position.set(g.attributes.position.array, at * 3);
    normal.set(g.attributes.normal.array, at * 3);
    if (kind) kind.set(g.attributes.aKind.array, at);
    if (uv) uv.set(g.attributes.uv.array, at * 2);
    at += g.attributes.position.count;
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(position, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(normal, 3));
  if (kind) out.setAttribute('aKind', new THREE.BufferAttribute(kind, 1));
  if (uv) out.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return out;
}
