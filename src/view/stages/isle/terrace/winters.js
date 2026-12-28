// Memory 2's picture on the terrace, "Four winters": the same temple four winters on, in snow at a blue dusk. The
// three keepers who leave are people (keeper.glb, cloaked and hooded, a sack on the back), each with a gait of his own,
// and their prints stay in the snow: three tracks to the gate. The gate stands in a piece of the temple's wall, warm
// gold light through it while it is open; it shuts, the gold goes, and Orrin lights the four bowls alone, his own short
// tracks from bowl to bowl. A fall on the shield bursts its snow in a ring; breath smokes in the cold.
import * as THREE from 'three';
import { MeshoptSimplifier } from 'meshoptimizer/simplifier';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import { TERRACE } from '../../../../levels/isle/terrace/index.js';
import { KEEPERS, wintersFrame } from '../../../../levels/isle/terrace/winters.js';

/** About how many triangles a keeper who leaves is drawn with: his body and cloak, and his head and face apart. */
const FOLK_TRIANGLES = 3000, FOLK_HEAD = 1400;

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
// Under the cloak each is a person, not a statue: a tunic in a second, lighter tone of the cloak, dark breeches, worn
// boots, warm skin on face and hands, hair (and the men's beards) of their own.
const FOLK = {
  moss: { tunic: [.20, .19, .09], legs: [.11, .09, .07], skin: [.52, .34, .24], hair: [.12, .08, .05], beard: true },
  slate: { tunic: [.17, .15, .18], legs: [.10, .09, .09], skin: [.44, .29, .21], hair: [.20, .19, .18], beard: true },
  ochre: { tunic: [.30, .21, .11], legs: [.17, .12, .09], skin: [.54, .40, .32], hair: [.55, .53, .51], beard: false }
};
const BOOTS = [.15, .10, .07];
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

// The rules walk all three on one line. In the picture each keeps a lane of his own, so their prints stay three
// tracks: side by side out of the hall, wider apart across the terrace, drawn in again to pass the gate. The number
// is the lane's side (+ his left as he goes out); the old woman goes on the right, by the jamb she lays her hand on.
const LANES = [1, 0, -1];
function laneWidth(d) {
  const { legs } = theWay(), gate = legs[0] + legs[1];
  if (d < legs[0]) return .42 + .5 * smooth(0, legs[0], d);
  if (d < gate) return .92 - .5 * smooth(legs[0], gate, d);
  return .42 - .12 * smooth(gate, gate + 1.5, d);
}
const ahead = {};
/** The point `d` metres along keeper `i`'s own lane, and the lane's heading there. */
function wayAt(i, d, out) {
  along(d, out);
  const s = LANES[i] * laneWidth(d);
  out.x += out.fz * s; out.z -= out.fx * s;
  along(d + .1, ahead);
  const s2 = LANES[i] * laneWidth(d + .1);
  const nx = ahead.x + ahead.fz * s2 - out.x, nz = ahead.z - ahead.fx * s2 - out.z, l = Math.hypot(nx, nz);
  if (l > 1e-5) { out.fx = nx / l; out.fz = nz / l; }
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
    // Its peak closed: the top ring draws in to a point (an open ring left a dark hole at the crown).
    const r = (t < .5 ? tall * .5 * Math.sin(Math.min(1, .25 + t * 1.6) * Math.PI / 2) : tall * (.5 + (t - .5) * 1.1)) * Math.sqrt(Math.min(1, t / .09));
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

/** The keeper's lighter index list (see makeFolk), or null if the cut failed. */
async function folkLighter(position, index, headVertex, keepFrom) {
  await MeshoptSimplifier.ready;
  const remap = MeshoptSimplifier.generatePositionRemap(position, 3);
  const head = [], rest = [], keep = [];
  for (let t = 0; t < index.length; t += 3) {
    const a = index[t], b = index[t + 1], c = index[t + 2];
    if (a >= keepFrom) { keep.push(a, b, c); continue; }
    // Welded by position first (as lighter.js does), so a seam of colour or texture is no border to the cut.
    (headVertex[a] || headVertex[b] || headVertex[c] ? head : rest).push(remap[a], remap[b], remap[c]);
  }
  const cut = (list, triangles, error) => {
    if (list.length / 3 <= triangles) return Uint32Array.from(list);
    const [out] = MeshoptSimplifier.simplify(Uint32Array.from(list), position, 3, triangles * 3, error, ['Sparse', 'LockBorder']);
    return out;
  };
  const a = cut(head, FOLK_HEAD, .02), b = cut(rest, FOLK_TRIANGLES, .03);
  if (a.length + b.length < 3) return null;
  const out = new Uint32Array(a.length + b.length + keep.length);
  out.set(a); out.set(b, a.length); out.set(keep, a.length + b.length);
  return out;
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
  const headVertex = new Uint8Array(count);
  const cloak = CLOAKS[name];
  let at = 0;
  const headBone = bones.indexOf(B('Head')), neckBone = bones.indexOf(B('Neck')), chestBone = bones.indexOf(B('Spine2'));
  const isHead = new Set(['Head', 'Neck', 'HeadTop_End'].map(n => bones.indexOf(B(n))));
  // What each bone carries: 1 hands, 2 boots, 3 breeches, else the tunic.
  const part = bones.map(b => /Hand/.test(b.name) ? 1 : /Foot|Toe/.test(b.name) ? 2 : /UpLeg|Leg/.test(b.name) ? 3 : 0);
  const look = FOLK[name], headTall = rest.top.y - rest.head.y, toWorld = cbody.matrixWorld;
  const nWorld = new THREE.Matrix3().getNormalMatrix(toWorld), nBack = new THREE.Matrix3().getNormalMatrix(toBody);
  const spineX = rest.chest.x, spineZ = rest.chest.z;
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
      // The body keeps its own light and dark in a plain dusk wool; the face is skin (paint's alpha 2), its shapes from
      // the model's own light and dark; the cloak dyed.
      headVertex[at] = kind === 0 && head > .5 ? 1 : 0;
      v2.set(position[at * 3], position[at * 3 + 1], position[at * 3 + 2]).applyMatrix4(toWorld);
      if (kind === 1) {
        // The cloak hangs in folds: pushed in and out round the body, deeper toward the hem, the normals turned with
        // the folds so they shade, and their hollows a little darker.
        const a = Math.atan2(v2.z - spineZ, v2.x - spineX), fall = Math.min(1, Math.max(0, (rest.chest.y - v2.y) / (rest.chest.y * .9)));
        const wave = Math.sin(a * 7 + v2.y * 3), amp = headTall * (.08 + .4 * fall);
        v3.fromBufferAttribute(n, i).applyMatrix3(nm).applyMatrix3(nWorld).normalize();
        v2.addScaledVector(v3, wave * amp);
        v4.set(-Math.sin(a), 0, Math.cos(a)).multiplyScalar(Math.cos(a * 7 + v2.y * 3) * (.5 + .6 * fall));
        v3.add(v4).normalize().applyMatrix3(nBack).normalize();
        v2.applyMatrix4(toBody);
        position.set([v2.x, v2.y, v2.z], at * 3); normal.set([v3.x, v3.y, v3.z], at * 3);
        const shade = .74 + .26 * (.5 + .5 * wave);
        paint.set([cloak[0] * shade, cloak[1] * shade, cloak[2] * shade, 0], at * 4);
      } else if (head > .5) {
        // The head: hair over the crown and the back, the men's beard on the jaw, the face skin with its own shapes.
        const up = (v2.y - rest.head.y) / headTall, front = (v2.x - rest.head.x) / headTall;
        if (up > .42 || front < -.08 && up > -.1) paint.set([...look.hair, 0], at * 4);
        else if (look.beard && up > -.12 && up < .12 && front > .2) paint.set([look.hair[0] * .9, look.hair[1] * .9, look.hair[2] * .9, 0], at * 4);
        else paint.set([...look.skin, 2], at * 4);
      } else {
        const w = [0, 0, 0, 0];
        for (let c = 0; c < 4; c++) w[part[si.getComponent(i, c)]] += sw.getComponent(i, c);
        const most = w.indexOf(Math.max(...w));
        paint.set(most === 1 ? [...look.skin, 2] : most === 2 ? [...BOOTS, 0] : most === 3 ? [...look.legs, 0] : [...look.tunic, 0], at * 4);
      }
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
  // A keeper needs far fewer triangles than keeper.glb's 33 000: the index list is made lighter once loaded
  // (meshoptimizer keeps every vertex, so the skin stays as it is). The head and face are cut apart from the rest, to
  // their own count and with their border to the neck held, so the cut never smears a face; the hood and the sack,
  // made here and light already, are kept whole.
  folkLighter(position, index, headVertex, base).then(indices => {
    if (indices) geometry.setIndex(new THREE.BufferAttribute(indices, 1));
  });
  // The hood's own normals (the rest have theirs).
  const hoodNormals = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(position.slice(base * 3), 3));
  hoodNormals.setIndex(extra.index);
  hoodNormals.computeVertexNormals();
  normal.set(hoodNormals.attributes.normal.array, base * 3);
  hoodNormals.dispose();
  const fade = { value: 1 }, face = { value: new THREE.Vector4() }, gate = { value: new THREE.Vector4() };
  const material = toon({ key: 'winter-folk', map: body.material.map ?? null, fade: true, side: THREE.DoubleSide, ash: false,
    uniforms: { uFade: fade, uFace: face, uGate: gate },
    vertexHead: 'attribute vec4 aPaint;\n', vertex: 'vPaint = aPaint;\n', head: 'varying vec4 vPaint; uniform vec4 uFace, uGate;\n',
    albedo: `float l = dot(diffuseColor.rgb, vec3(.3, .55, .15));
vec3 wool = vPaint.rgb * (.82 + .3 * vnoise(vAt.xz * 9. + vAt.y * 7.));
// The model's own light and dark kept soft: its armour's lines must not show through a traveller's wool.
float soft = mix(.3, l, .45);
if (vPaint.a > 1.5) diffuseColor.rgb = vPaint.rgb * (.72 + .45 * l);
else diffuseColor.rgb = mix(wool, vec3(soft) * vec3(.62, .62, .7) + vPaint.rgb * .2, vPaint.a);
// Inside the hood and the cloak: the cloth's dark underside.
if (!gl_FrontFacing) diffuseColor.rgb *= .35;`,
    // A small warm light before the face (the gate's gold thrown back off the snow): only on this one figure.
    after: `if (uFace.w > 0.) {
  vec3 toFace = uFace.xyz - vAt;
  float d = length(toFace), falloff = max(0., 1. - d / 1.5);
  float wrap = clamp((dot(n, toFace / max(d, .001)) + .4) / 1.4, 0., 1.);
  outgoingLight += (diffuseColor.rgb + .02) * vec3(1.7, 1.05, .55) * falloff * falloff * wrap * uFace.w;
}
// The open gate's gold on the side toward it, strongest at the edges seen from the eye: it lifts them from the dusk.
if (uGate.w > 0.) {
  vec3 toGate = uGate.xyz - vAt;
  float d = length(toGate), lit = max(0., dot(n, toGate / max(d, .001)));
  float rim = pow(1. - max(0., dot(n, v)), 2.), falloff = max(0., 1. - d / 16.);
  outgoingLight += (diffuseColor.rgb + .05) * vec3(1.6, 1.0, .45) * lit * (.3 + 1.1 * rim) * falloff * uGate.w;
}` });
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
  // The cloak's five chains of bones (back, sides, fronts), rows 1..4 from the shoulders down.
  const capeChains = ['B', 'L', 'R', 'FL', 'FR'].map((c, j) => ({ j, rows: [1, 2, 3, 4].map(r => byName[`Cape${c}${r}`]).filter(Boolean) }));
  // The Keeper's cloak was made to spread over his great shoulders: on these thinner folk its sides fall in.
  const capeFold = [['CapeFL0', -.18], ['CapeFR0', .18], ['CapeL0', 0], ['CapeR0', 0]].map(([n, a]) => [byName[n], a]).filter(([b]) => b);
  const hips = B('Hips');
  return { group, mesh, material, fade, face, gate, capeChains, bones, restQ, restP, legs, arms, spine, neck, head: headB, capeRoots, capeFold, hips, ankle, hipH, scale: gait.H / tallest };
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

/** Turns `bone` so its own direction `local` (in its frame) points along `dir` (world), the least turn. */
function aimAxis(bone, local, dir) {
  wquat(bone, q2);
  t1.copy(local).applyQuaternion(q2).normalize();
  q1.setFromUnitVectors(t1, t3.copy(dir).normalize());
  q2.premultiply(q1);
  wquat(bone.parent, q3).invert();
  bone.quaternion.copy(q3.multiply(q2));
  bone.updateMatrixWorld(true);
}

// The bones of Orrin's rig (orrin.glb, Mixamo's names) the lesson's pose turns; the rest stay as his clip has them.
const ORRIN_BONES = ['Hips', 'Spine', 'Spine1', 'Spine2', 'Neck', 'Head', 'LeftUpLeg', 'LeftLeg', 'LeftFoot', 'LeftToeBase',
  'RightUpLeg', 'RightLeg', 'RightFoot', 'RightToeBase', 'LeftShoulder', 'LeftArm', 'LeftForeArm', 'LeftHand', 'RightArm', 'RightForeArm', 'RightHand'];
// His arms are short for his great head (a hand held straight up reaches a hand's breadth over the top of his skull):
// the shield arm is drawn this much longer while it holds the shield up, and he bows his head under it.
const SHIELD_REACH = 1.14;
const o1 = new THREE.Vector3(), o2 = new THREE.Vector3(), o3 = new THREE.Vector3(), o4 = new THREE.Vector3(), o5 = new THREE.Vector3();
const oFwd = new THREE.Vector3(), oLeft = new THREE.Vector3(), oRight = new THREE.Vector3(), oNormal = new THREE.Vector3();
const DOWN = new THREE.Vector3(0, -1, 0);

/**
 * Orrin holding the shield over himself through the lesson: down on his right knee, the left foot before him, the
 * round shield on his left forearm over his head, his right hand on the sword's hilt, its point in the snow. His model
 * (orrin.glb) is posed by castfoes.js from the rules before this picture's update; this turns his own bones on from
 * that pose, blended in by `weight`. A fall on the shield (`give`, 0..1) presses arm and knees down for a moment.
 * Gives the shield's place on his arm and the top of his head (`on` false while the clip alone poses him), or null while his
 * model is not in the world.
 */
export function makeOrrinPose(scene, y0) {
  let rig = null, wait = 0;
  // His body in the world: castfoes' copy of orrin.glb, named as in the file (one Orrin in the terrace's pool).
  const shown = o => { for (; o; o = o.parent) if (!o.visible) return false; return true; };
  function find() {
    if (rig && shown(rig.body)) return rig;
    if (rig && !shown(rig.body)) rig = null;
    if (wait-- > 0) return null;
    wait = 20;
    let top = scene;
    while (top.parent) top = top.parent;
    let body = null;
    top.traverse(o => { if (!body && o.isSkinnedMesh && o.name === 'OrrinBody' && shown(o)) body = o; });
    if (!body) return null;
    const by = Object.fromEntries(body.skeleton.bones.map(b => [b.name.replace(/^mixamorig:?/, ''), b]));
    if (ORRIN_BONES.some(n => !by[n]) || !by.HeadTop_End || !by.LeftHandMiddle1) return null;
    const bones = ORRIN_BONES.map(n => by[n]);
    // The sword's length along its blade, as a direction in the hand's frame (the hand points it into the snow).
    const sword = by.RightHand.getObjectByName('OrrinSword');
    let tip = null;
    if (sword?.geometry) {
      sword.geometry.computeBoundingBox();
      const box = sword.geometry.boundingBox, size = box.getSize(new THREE.Vector3()), mid = box.getCenter(new THREE.Vector3());
      const axis = size.x > size.y ? size.x > size.z ? 'x' : 'z' : size.y > size.z ? 'y' : 'z';
      const a = mid.clone(), b = mid.clone();
      a[axis] = box.min[axis]; b[axis] = box.max[axis];
      sword.updateMatrix();
      a.applyMatrix4(sword.matrix); b.applyMatrix4(sword.matrix);
      // The point is the end far from the hand's own middle.
      tip = a.length() > b.length() ? { at: a, dir: a.clone().sub(b).normalize() } : { at: b, dir: b.clone().sub(a).normalize() };
    }
    // The shield arm's own lengths, before any stretch (the clips move no bone but the hips).
    const lengths = [by.LeftForeArm.position.clone(), by.LeftHand.position.clone()];
    rig = { body, by, bones, lengths, base: bones.map(b => b.quaternion.clone()), wrote: bones.map(() => new THREE.Quaternion()),
      basePos: new THREE.Vector3(), wrotePos: new THREE.Vector3(), written: false, tip };
    return rig;
  }
  const held = { at: new THREE.Vector3(), q: new THREE.Quaternion(), head: new THREE.Vector3(), on: false };
  const pose = (e, weight, give, gift = null) => {
    const r = find();
    if (!r) return null;
    const { by, bones, base, wrote } = r, hips = by.Hips;
    // The mixer writes a bone only when its sample changes: one still as this pose left it gets the clip's pose back.
    bones.forEach((b, j) => { if (r.written && b.quaternion.equals(wrote[j])) b.quaternion.copy(base[j]); else base[j].copy(b.quaternion); });
    if (r.written && hips.position.equals(r.wrotePos)) hips.position.copy(r.basePos); else r.basePos.copy(hips.position);
    const stretch = gift ? 1 : 1 + (SHIELD_REACH - 1) * Math.max(0, weight);
    by.LeftForeArm.position.copy(r.lengths[0]).multiplyScalar(stretch);
    by.LeftHand.position.copy(r.lengths[1]).multiplyScalar(stretch);
    hips.updateWorldMatrix(true, true);
    wpos(by.HeadTop_End, held.head);
    if (weight <= 0) { r.written = false; held.on = false; return held; }
    const fwd = oFwd.set(e.fx ?? 0, 0, e.fz ?? 1).normalize(), right = oRight.set(-fwd.z, 0, fwd.x), left = oLeft.copy(right).negate();
    const g = y0 + .04;
    const thigh = wpos(by.LeftUpLeg, o1).distanceTo(wpos(by.LeftLeg, o2)), shin = o2.distanceTo(wpos(by.LeftFoot, o3));
    const ankle = Math.min(.14, Math.max(.05, Math.min(wpos(by.LeftFoot, o1).y, wpos(by.RightFoot, o2).y) - g));
    const kneeH = thigh * .16;
    // Down on one knee, the hips a little back over it.
    wpos(hips, o1);
    o1.addScaledVector(fwd, -.06);
    o1.y = g + kneeH + thigh * .93 - give * .07;
    hips.position.copy(hips.parent.worldToLocal(o1));
    hips.updateMatrixWorld(true);
    // The back braced a little forward under the weight; it gives more as a fall lands.
    turn(by.Spine, left, .08 + give * .10);
    turn(by.Spine1, left, .05 + give * .05);
    // The right knee in the snow, its shin and foot back along the ground, the toes dug in.
    wpos(by.RightUpLeg, o1);
    const knee = o2.copy(o1).addScaledVector(fwd, .12).addScaledVector(right, .03).setY(g + kneeH);
    const back = Math.sqrt(Math.max(0, shin * shin - (ankle - kneeH) ** 2));
    o3.copy(knee).addScaledVector(fwd, -back * .97).setY(g + ankle * .9);
    reach(by.RightUpLeg, by.RightLeg, by.RightFoot, o3, o4.copy(fwd).addScaledVector(DOWN, .2));
    aim(by.RightFoot, by.RightToeBase, o4.copy(fwd).negate().addScaledVector(DOWN, .55));
    // The left foot planted before him, its knee up.
    wpos(by.LeftUpLeg, o1);
    o3.copy(o1).addScaledVector(fwd, thigh * .98).addScaledVector(left, .07).setY(g + ankle);
    reach(by.LeftUpLeg, by.LeftLeg, by.LeftFoot, o3, o4.copy(fwd).addScaledVector(UP, .7));
    aim(by.LeftFoot, by.LeftToeBase, o4.copy(fwd).addScaledVector(DOWN, .3));
    if (gift) {
      // M3: his left hand rests on his breast, closes round the spark and offers it to the boy.
      turn(by.Neck, left, .08 + .18 * gift.chest);
      turn(by.Head, left, .12 + .24 * gift.chest - .24 * gift.out);
      const rest = wpos(by.LeftArm, o1).addScaledVector(DOWN, .37).addScaledVector(fwd, .26);
      const heart = wpos(by.Spine2, o2).addScaledVector(fwd, .21).addScaledVector(left, .04);
      o3.copy(rest).lerp(heart, gift.chest).addScaledVector(fwd, .4 * gift.out).addScaledVector(UP, .09 * gift.out);
      reach(by.LeftArm, by.LeftForeArm, by.LeftHand, o3, o4.copy(left).addScaledVector(DOWN, 1));
      aim(by.LeftHand, by.LeftHandMiddle1, o4.copy(fwd).multiplyScalar(gift.out).addScaledVector(right, 1 - gift.out).addScaledVector(UP, .35));
      held.at.lerpVectors(wpos(by.LeftHand, o1), wpos(by.LeftHandMiddle1, o2), .7).addScaledVector(UP, .085);
    } else {
      // He looks up at the shield, toward the boy who falls on it; a fall tucks his chin hard down to his chest.
      turn(by.Neck, left, -.10 + give * .45);
      turn(by.Head, left, -.28 + give * .75);
      // The shield arm: the shoulder lifted, the arm up over the bowed head, the hand under the shield's near half.
      aim(by.LeftShoulder, by.LeftArm, o1.copy(left).addScaledVector(UP, .45));
      const top = wpos(by.HeadTop_End, o1);
      o3.copy(top).addScaledVector(UP, .24 - give * .10).addScaledVector(left, .02).addScaledVector(fwd, .03);
      reach(by.LeftArm, by.LeftForeArm, by.LeftHand, o3, o4.copy(left).addScaledVector(fwd, .45).addScaledVector(DOWN, .3));
      const elbow = wpos(by.LeftForeArm, o4), hand = wpos(by.LeftHand, o5);
      aim(by.LeftHand, by.LeftHandMiddle1, o3.copy(hand).sub(elbow).addScaledVector(right, .3));
      // The shield over his head on that hand: facing up and a little toward the boy, its far side over his head; a fall
      // tips it toward him.
      const normal = oNormal.copy(UP).addScaledVector(fwd, .26 - give * .10).addScaledVector(left, .05).normalize();
      held.at.copy(hand).addScaledVector(normal, .07).addScaledVector(right, .13).addScaledVector(fwd, .02);
      held.q.setFromUnitVectors(UP, normal);
    }
    // The sword hand: on the hilt at his right side, the blade straight down into the snow.
    if (r.tip) {
      const handNow = wpos(by.RightHand, o1), length = by.RightHand.localToWorld(o2.copy(r.tip.at)).distanceTo(handNow);
      wpos(by.RightUpLeg, o3).addScaledVector(right, .26).addScaledVector(fwd, .36);
      o3.y = g + Math.min(.95, length * .97) - give * .03;
      reach(by.RightArm, by.RightForeArm, by.RightHand, o3, o4.copy(right).addScaledVector(fwd, -.4).addScaledVector(DOWN, .4));
      aimAxis(by.RightHand, r.tip.dir, o4.copy(DOWN).addScaledVector(fwd, .10).addScaledVector(right, .05));
    }
    // Blended over his clip's pose by `weight`, bone by bone (each in its parent's frame).
    bones.forEach((b, j) => { if (weight < 1) b.quaternion.slerpQuaternions(base[j], b.quaternion, weight); wrote[j].copy(b.quaternion); });
    if (weight < 1) hips.position.lerpVectors(r.basePos, hips.position, weight);
    r.wrotePos.copy(hips.position);
    r.written = true;
    held.on = true;
    return held;
  };
  /** The memory over: his bones and the arm's length as his clip has them. */
  pose.release = () => {
    if (!rig) return;
    if (rig.written) rig.bones.forEach((b, j) => { if (b.quaternion.equals(rig.wrote[j])) b.quaternion.copy(rig.base[j]); });
    if (rig.written && rig.by.Hips.position.equals(rig.wrotePos)) rig.by.Hips.position.copy(rig.basePos);
    rig.by.LeftForeArm.position.copy(rig.lengths[0]);
    rig.by.LeftHand.position.copy(rig.lengths[1]);
    rig.written = false;
  };
  return pose;
}

export function buildWinters({ toon, renderer, keeper, stone: terraceStone, baluster }) {
  const group = new THREE.Group();
  group.visible = false;
  const f = wintersFrame(), C = TERRACE, y0 = C.y;
  const stone = terraceStone ?? toon({ key: 'winter-stone', albedo: 'diffuseColor.rgb = vec3(.56, .52, .50);' });
  // The leaves' wood: upright boards, and two iron straps across them with their nails (the same seen from either side).
  const wood = toon({ key: 'winter-wood', ash: false, albedo: `float along = (vAt.x + vAt.z) * 4.2, plank = abs(fract(along) - .5);
vec3 c = vec3(.30, .20, .12) * (.75 + .35 * vnoise(vec2(vAt.y * 9., along * .5))) * (1. - .45 * smoothstep(.42, .5, plank));
float h = vAt.y - ${y0.toFixed(2)};
float strap = max(1. - smoothstep(.055, .07, abs(h - .62)), 1. - smoothstep(.055, .07, abs(h - 1.95)));
float nail = strap * (1. - smoothstep(.02, .035, length(vec2((fract(along) - .5) * .24, mod(h + .03, 1.33) - .65))));
c = mix(c, vec3(.11, .11, .12) * (.9 + .25 * vnoise(vAt.xz * 30. + h * 20.)), strap);
diffuseColor.rgb = c + vec3(.12) * nail;` });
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
  // `h0b`: the bottom at the a1 end, if it slopes (the arch's soffit); a sloped block is shut underneath too.
  function block(a0, a1, r0, r1, h0, h1, n = 1, h0b = h0) {
    const g = new THREE.BufferGeometry(), p = [];
    for (let i = 0; i < n; i++) {
      const b0 = a0 + (a1 - a0) * i / n, b1 = a0 + (a1 - a0) * (i + 1) / n;
      const c = [[b0, r0], [b1, r0], [b1, r1], [b0, r1]].map(([a, r]) => [C.x + Math.cos(a) * r, C.z + Math.sin(a) * r]);
      const lo0 = y0 + h0 + (h0b - h0) * i / n, lo1 = y0 + h0 + (h0b - h0) * (i + 1) / n, hi = y0 + h1;
      const quad = (A, Bq, Cq, D) => p.push(...A, ...Bq, ...Cq, ...A, ...Cq, ...D);
      const P = (k, y) => [c[k][0], y, c[k][1]];
      quad(P(0, lo0), P(1, lo1), P(1, hi), P(0, hi));        // inner face
      quad(P(2, lo1), P(3, lo0), P(3, hi), P(2, hi));        // outer face
      quad(P(0, hi), P(1, hi), P(2, hi), P(3, hi));          // top
      if (h0b !== h0) quad(P(0, lo0), P(3, lo0), P(2, lo1), P(1, lo1));
      if (i === 0) quad(P(3, lo0), P(0, lo0), P(0, hi), P(3, hi));
      if (i === n - 1) quad(P(1, lo1), P(2, lo1), P(2, hi), P(1, hi));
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
  /**
   * A piece of the temple's wall round an arched opening at angle `mid`, `half` radians to each side: both faces of
   * stone, a coping over it, and over the opening an arch of thin upright slices, each slice's underside sloped from
   * one point of the round to the next (flat-bottomed slices drew the gold's edge as a stair). Taken evenly round the
   * half circle, not evenly across, so its steep feet get as many slices as its crown.
   */
  function archedWall(mid, half) {
    for (const s of [-1, 1]) {
      const a0 = mid + s * openA, a1 = mid + s * half;
      parts.push(block(Math.min(a0, a1), Math.max(a0, a1), wr0, wr1, -1.2, WALL.high, segs));
      parts.push(block(Math.min(a0, a1) - (s < 0 ? .01 : 0), Math.max(a0, a1) + (s > 0 ? .01 : 0), wr0 - .12, wr1 + .12, WALL.high, WALL.high + .26, segs));
    }
    const ARCH = 28, archAt = th => ({ u: -Math.cos(th), h: WALL.jamb + Math.sin(th) * WALL.open / 2 });
    for (let i = 0; i < ARCH; i++) {
      const p0 = archAt(Math.PI * i / ARCH), p1 = archAt(Math.PI * (i + 1) / ARCH);
      parts.push(block(mid + p0.u * openA, mid + p1.u * openA, wr0, wr1, p0.h, WALL.high, 1, p1.h));
    }
    parts.push(block(mid - openA, mid + openA, wr0 - .12, wr1 + .12, WALL.high, WALL.high + .26, 4));
  }
  archedWall(gateA, wallHalf);
  // The hall's door behind Halden: the same wall round the same arch, its two leaves shut on the cold empty hall (a
  // box with a black square in it read, from the far side of Orrin, as a hole in the world).
  const hallA = angle(f.hall), hallHalf = 1.9 / WALL.r;
  archedWall(hallA, hallHalf);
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
  snowParts.push(block(hallA - hallHalf - .01, hallA + hallHalf + .01, wr0 - .1, wr1 + .08, WALL.high + .26, WALL.high + .36, segs));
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
  // The hall's two leaves, shut for good: baked into one mesh of the same wood.
  {
    const ht = new THREE.Vector3(-Math.sin(hallA), 0, Math.cos(hallA)), hallLeaves = [];
    for (const s of [1, -1]) {
      const g = leafGeometry.clone(), way = ht.clone().multiplyScalar(-s);
      g.applyMatrix4(m1.compose(ring(hallA, WALL.r).addScaledVector(ht, s * WALL.open / 2), q1.setFromAxisAngle(UP, Math.atan2(-way.z, way.x)), v1.set(1, 1, 1)));
      hallLeaves.push(g);
    }
    const hall = new THREE.Mesh(mergeAll(hallLeaves), wood);
    hall.castShadow = hall.receiveShadow = true;
    hall.name = 'winter-hall-leaves'; group.add(hall);
  }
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
      // Never mirrored: a mirrored instance turns its faces inside out (the leaf drew dark, open, from outside).
      v1.set(1, 1, 1);
      leaves.setMatrixAt(i, m1.compose(h.at, q1, v1));
    });
    leaves.instanceMatrix.needsUpdate = true;
  };
  placeLeaves(0);

  // --- The gold beyond the open gate, and its fan of light on the snow: the only warm light until the bowls. ---
  // uIn: the way into the terrace. The gold is light from beyond the gate seen from inside; from outside (an eye past
  // the wall) it is not drawn, so it never hangs there as a lit sheet.
  const goldUniforms = { uGold: { value: 1 }, uTime: { value: 0 }, uIn: { value: new THREE.Vector3(-Math.cos(gateA), 0, -Math.sin(gateA)) } };
  const goldMaterial = new THREE.ShaderMaterial({
    uniforms: goldUniforms, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    vertexShader: 'attribute float aKind; varying vec2 vUv; varying float vKind; varying vec3 vW; void main() { vUv = uv; vKind = aKind; vW = (modelMatrix * vec4(position, 1.)).xyz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `uniform float uGold, uTime; uniform vec3 uIn; varying vec2 vUv; varying float vKind; varying vec3 vW;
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
  a *= smoothstep(-.05, .25, dot(normalize(cameraPosition - vW), uIn));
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

  // --- Orrin's shield, on his arm over his head (orrinPose), and the snow on it (then on him). ---
  // A round shield of boards: a low dome, an iron boss in its middle and an iron rim; its face looks up its +Y.
  const shieldGeometry = (() => {
    const R = .48, profile = [[0, .08], [.065, .077], [.09, .056], [.11, .034], [.2, .028], [.32, .016], [.43, .006], [R, 0], [R + .012, -.02], [R, -.042], [.43, -.037], [.2, -.03], [0, -.03]];
    const g = new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r, y)), 28);
    const p = g.attributes.position, iron = new Float32Array(p.count), flat = new Float32Array(p.count * 2);
    for (let i = 0; i < p.count; i++) {
      const r = Math.hypot(p.getX(i), p.getZ(i));
      iron[i] = r < .115 && p.getY(i) > .03 || r > .44 ? 1 : 0;
      flat[i * 2] = p.getX(i); flat[i * 2 + 1] = p.getZ(i);
    }
    g.setAttribute('aIron', new THREE.BufferAttribute(iron, 1));
    g.setAttribute('aFlat', new THREE.BufferAttribute(flat, 2));
    return g;
  })();
  const shieldMat = toon({ key: 'winter-shield', ash: false, side: THREE.DoubleSide,
    vertexHead: 'attribute float aIron; attribute vec2 aFlat;\n', vertex: 'vIron = aIron; vFlat = aFlat;\n', head: 'varying float vIron; varying vec2 vFlat;\n',
    albedo: `float board = abs(fract(vFlat.x * 8.3 + .5) - .5);
float grain = vnoise(vec2(vFlat.x * 30., vFlat.y * 3.)) * .5 + vnoise(vec2(vFlat.x * 7., vFlat.y * 1.1)) * .5;
vec3 wood = vec3(.36, .22, .12) * (.72 + .45 * grain) * (1. - .45 * smoothstep(.40, .5, board));
// Old paint worn off the boards: a faded ring of ochre between boss and rim.
float ring = smoothstep(.27, .29, length(vFlat)) * (1. - smoothstep(.36, .38, length(vFlat)));
wood = mix(wood, vec3(.42, .30, .12) * (.8 + .3 * grain), ring * .55 * step(.45, vnoise(vFlat * 9.)));
diffuseColor.rgb = mix(wood, vec3(.13, .13, .15) * (.85 + .3 * vnoise(vFlat * 40.)), vIron);
if (!gl_FrontFacing) diffuseColor.rgb *= .6;` });
  const shield = new THREE.Mesh(shieldGeometry, shieldMat);
  const shieldSnow = new THREE.Mesh(new THREE.SphereGeometry(.36, 14, 6, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, .3, 1), snowMat);
  shield.castShadow = shieldSnow.castShadow = true;
  shield.frustumCulled = shieldSnow.frustumCulled = false;
  shield.visible = shieldSnow.visible = false;
  shield.name ||= 'winter-shield'; shieldSnow.name ||= 'winter-shield-snow'; group.add(shield, shieldSnow);
  const orrinPose = makeOrrinPose(group, y0);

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
    // Both sides: a right foot's print is a left one mirrored (a negative scale), which turns its face away.
    side: THREE.DoubleSide,
    // Multiplied into the snow, so a print is the snow's own light, darker and bluer, at any hour.
    blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.DstColorFactor, blendDst: THREE.ZeroFactor,
    vertexShader: `varying vec2 vUv; varying float vNear;
void main() {
  vUv = uv;
  vec4 at = modelMatrix * instanceMatrix * vec4(position, 1.);
  // Near the eye a print is deeper and darker; far off it fades into the snow's own light.
  vNear = 1. - smoothstep(6., 24., distance(at.xyz, cameraPosition));
  gl_Position = projectionMatrix * viewMatrix * at;
}`,
    fragmentShader: `varying vec2 vUv; varying float vNear;
void main() {
  // The quad is the trodden patch round one boot (2.4 soles wide, 1.7 long); p in the sole's own measure.
  vec2 p = (vUv - .5) * vec2(2.4, 1.7); p.y *= -1.;
  // The snow pressed down round it and along the stride: a soft trough, so a walker's prints read as one track.
  float trough = 1. - smoothstep(.45, 1., length(p / vec2(.95, .85)));
  // The boot: a broad front a little toward the instep, a round heel.
  float front = length(vec2((p.x - .05) / .44, (p.y - .14) / .36)), heel = length(vec2(p.x / .36, (p.y + .3) / .21));
  float d = min(front, heel);
  float inside = 1. - smoothstep(.72, 1., d);
  // Its bottom deep blue, its walls lighter where they rise to the rim.
  vec3 deep = mix(vec3(.50, .57, .82), vec3(.30, .37, .66), vNear);
  vec3 c = mix(vec3(1.), vec3(.74, .80, .95), trough * (.6 + .4 * vNear));
  c = mix(c, mix(deep, vec3(.62, .69, .90), smoothstep(.15, .95, d)), inside);
  gl_FragColor = vec4(c, 1.);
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
    // The quad holds the trodden snow round the boot as well (the shader's measure).
    prints.setMatrixAt(printAt % PRINTS, m1.compose(v1.set(x, y, z), q1, v2.set(w * 2.4 * mirror, 1, l * 1.7)));
    printAt++;
    prints.count = Math.min(PRINTS, printAt);
    prints.instanceMatrix.needsUpdate = true;
  };

  // State of the picture between frames.
  const walkers = folk.map(() => ({ d: null, ruleD: null, beyond: 0, laid: [-1, -1], m: 0, yaw: null, back: 0, breath: 1 + Math.random() * 2 }));
  let story = null, shut = 0, time = 0, orrinWas = null, orrinStep = 0, orrinFoot = 0, kneel = 1, giveT = 9, shieldDown = null;
  const breath = { halden: 1.2, orrin: 2.6 };
  function reset(s) {
    story = s;
    printAt = 0; prints.count = 0;
    for (const w of walkers) Object.assign(w, { d: null, ruleD: null, beyond: 0, laid: [-1, -1], m: 0, yaw: null, back: 0 });
    orrinWas = null; orrinStep = 0; kneel = 1; giveT = 9; shieldDown = null;
    for (const p of puffs) p.life = 0;
    shut = s?.gate === 'shut' ? 1 : 0;
  }

  const foot = {}, here = {}, there = {};
  /** Poses keeper `i` `d` metres along its way, `m` how much it walks (0 standing). */
  function pose(i, k, w, run, dt) {
    const gait = GAITS[i], d = w.d, m = w.m, { whole } = theWay();
    wayAt(i, d, here);
    // The heading turns smoothly. The old woman, waiting in the gate with her hand on its frame, turns back over her
    // right shoulder toward the two she leaves: most of it in her feet and body (a twist in the back tears the cloak),
    // her neck and head the rest.
    const touch = gait.touch ? touchOf(d) : 0;
    w.back += ((touch > .6 && m < .25 ? 1 : 0) - w.back) * Math.min(1, dt * 1.4);
    let behind = 0;
    if (w.back > .001) {
      behind = Math.atan2(run.hero.x - here.x, run.hero.z - here.z) - Math.atan2(here.fx, here.fz);
      behind = Math.atan2(Math.sin(behind), Math.cos(behind));
      if (behind > 2.2) behind -= Math.PI * 2;
      behind = Math.max(-2.9, Math.min(2.9, behind)) * smooth(0, 1, w.back);
    }
    const goal = Math.atan2(here.fx, here.fz) + behind * .7;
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
      wayAt(i, foot.d, there);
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
    if (behind) {
      const rest = behind * .3;
      turn(k.neck, UP, rest * .4);
      turn(k.head, UP, rest * .6);
    }
    // Looking back she lifts her head a little out of its bow, so her face is seen under the hood.
    const lift = Math.abs(behind) > 0 ? .6 * smooth(0, 1, w.back) : 0;
    turn(k.neck, left, gait.bow * .55 * (1 - lift));
    turn(k.head, left, gait.bow * .45 * (1 - lift) - .08 * lift);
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
    // Bent across in a few places, not one board, and swaying with the step: each row a little the other way.
    for (const { j, rows } of k.capeChains) rows.forEach((b, r) => {
      turn(b, left, (r % 2 ? -.06 : .09) + .07 * m * Math.sin(phase * 2 + r * .9 + j * .7) + .02 * Math.sin(time * 1.3 + r + j));
      turn(b, fwd, .04 * m * Math.sin(phase + r * .6 + j));
    });
    // Arms: hanging, swinging against the legs; the right hand holds the sack's strap at the chest.
    const post = touch > 0 ? postFor(here) : null;
    // The hand on the jamb's side lays itself on it.
    const touchArm = post ? (post.x - here.x) * left.x + (post.z - here.z) * left.z > 0 ? 0 : 1 : -1;
    k.arms.forEach((a, s) => {
      const sideOut = s ? -1 : 1, swing = Math.sin(phase + (s ? 0 : Math.PI)) * gait.swing * m;
      if (s === 1 && gait.strap) {
        aim(a.arm, a.fore, v2.set(0, -1, 0).addScaledVector(fwd, .32).addScaledVector(left, .12));
        aim(a.fore, a.hand, v2.set(0, .85, 0).addScaledVector(fwd, .45).addScaledVector(left, .45));
        return;
      }
      if (s === touchArm) {
        // The old woman's hand on the gate's frame as she goes through.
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
    // The jamb nearer her (her lane passes the gate by the one on her right as she goes out), on its inner edge.
    const a = ring(gateA, WALL.r - WALL.thick / 2 + .05).addScaledVector(tangent, -WALL.open / 2 + .02);
    const b = ring(gateA, WALL.r - WALL.thick / 2 + .05).addScaledVector(tangent, WALL.open / 2 - .02);
    const pick = Math.hypot(a.x - at.x, a.z - at.z) < Math.hypot(b.x - at.x, b.z - at.z) ? a : b;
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
      if (!s) { if (story) orrinPose.release(); story = null; return; }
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
            wayAt(i, plant, there);
            const sideW = (side ? -1 : 1) * gait.side * (gait.H / 1.98), lx = there.fz, lz = -there.fx;
            const px = there.x + lx * sideW, pz = there.z + lz * sideW;
            const small = gait.H / 1.98, drag = gait.limp && side ? 1.45 : 1;
            lay(px, pz, Math.atan2(there.fx, there.fz) + (side ? .06 : -.06), .17 * small, .36 * small * drag, side ? -1 : 1);
          }
        }
        if (!k.group.visible) return;
        const facing = pose(i, k, w, run, dt);
        k.gate.value.set(goldLight.x, goldLight.y, goldLight.z, .9 * (1 - smooth(.15, .95, shut)));
        // The old woman in the gate: a little warm light before her face and her hand on the frame, the gate's gold
        // thrown back off the snow, so a face is seen under the hood (only while the gold lasts).
        if (GAITS[i].touch) {
          wpos(k.head, v4);
          const cx = (camera?.position.x ?? run.hero.x) - v4.x, cz = (camera?.position.z ?? run.hero.z) - v4.z, cd = Math.hypot(cx, cz) || 1;
          k.face.value.set(v4.x + cx / cd * .55, v4.y - .3, v4.z + cz / cd * .55, 1.3 * touchOf(w.d) * (1 - smooth(.15, .95, shut)));
        }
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
      // Orrin: down on one knee holding the shield over himself while the lesson lasts (orrinPose), the snow on it; then
      // he sets it down beside him, rises, and the snow is on his head. His prints and breath.
      const orrin = run.enemies.find(e => e.type === 'orrin');
      const lesson = s.phase === 'lesson';
      kneel = lesson ? Math.min(1, kneel + dt * 3) : Math.max(0, kneel - dt * 1.3);
      giveT += dt;
      const give = giveT < .06 ? giveT / .06 : Math.exp(-(giveT - .06) * 5.5);
      const held = orrin ? orrinPose(orrin, smooth(0, 1, kneel), give) : null;
      shield.visible = !!orrin;
      if (orrin) {
        const fx = orrin.fx ?? 0, fz = orrin.fz ?? 1;
        if (lesson && held?.on) {
          shield.position.copy(held.at); shield.quaternion.copy(held.q);
          shieldDown = null;
        } else if (lesson) {
          // No rig to hold it (his model not in the world yet): over his head, as it would be held.
          shield.position.set(orrin.x + fx * .06, y0 + 1.55, orrin.z + fz * .06); shield.quaternion.identity();
        } else {
          // Leant against the balustrade nearest him, standing on its rim, its face to the terrace (flat on the snow it
          // read as a disc floating).
          if (!shieldDown) {
            const ox = orrin.x - C.x, oz = orrin.z - C.z, o = Math.hypot(ox, oz) || 1, nx = -ox / o, nz = -oz / o, at = C.r - .45;
            shieldDown = { at: new THREE.Vector3(C.x - nx * at, y0 + .56, C.z - nz * at),
              q: new THREE.Quaternion().setFromUnitVectors(UP, v1.set(nx, .27, nz).normalize()) };
          }
          const k = Math.min(1, dt * 3.5);
          shield.position.lerp(shieldDown.at, k); shield.quaternion.slerp(shieldDown.q, k);
        }
        const onHead = s.phase === 'snow' && held;
        shieldSnow.visible = lesson && s.hits < 3 || !!onHead;
        if (onHead) {
          shieldSnow.position.copy(held.head).addScaledVector(UP, -.04);
          shieldSnow.quaternion.identity();
          shieldSnow.scale.set(.55, .8, .55);
        } else {
          shieldSnow.quaternion.copy(shield.quaternion);
          shieldSnow.position.copy(v1.set(0, .045, 0).applyQuaternion(shield.quaternion).add(shield.position));
          shieldSnow.scale.setScalar(1 - s.hits * .4);
        }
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
          const mouth = held ? held.head.y - .16 : y0 + 1.56;
          breathe(orrin.x + fx * .2, mouth, orrin.z + fz * .2, fx, fz);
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
      // A fall on the shield: he gives under it (orrinPose), and its snow bursts off its rim in a ring.
      if (e.type === 'shield') {
        giveT = 0;
        if (shield.visible) burst(shield.position.x, shield.position.y + .06, shield.position.z);
        else burst(e.x, y0 + 1.5, e.z);
      }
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
