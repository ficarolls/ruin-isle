// The guardian uses the statue's own rig and Kneel clip. Poses are set on the bones in metres before scaling.
import * as THREE from 'three';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import { smoothstep } from '../geometry.js';
import { GLINT } from '../enemies.js';
import { GUARDIAN } from '../levels/vigil/land.js';
import { stone, NOISE, shared } from './light.js';
import { finishPose, setBrow } from './stages/vigil/scene.js';

const Y = new THREE.Vector3(0, 1, 0);
const GOLD = [2.6, 1.5, .45];
const vec = (...xyz) => new THREE.Vector3(...xyz);
const turn = (x, y, z) => new THREE.Quaternion().setFromEuler(new THREE.Euler(x, y, z, 'YXZ'));

// The stone's veins follow the bind surface, while the eyes and attacking limb light the posed surface.
export const guardianLight = {
  head: 'uniform float uGold, uMist; uniform vec4 uBrow, uLimb, uOtherLimb, uGuardian; varying vec3 vGuardian; varying float vEyes;\n',
  vertexHead: 'attribute float aEyes; attribute vec3 aStoneAt;\n',
  vertex: 'vGuardian = aStoneAt; vEyes = aEyes;',
  albedo: /* glsl */`
vec3 gp = vGuardian;
// Three long, irregular fissures cut across the solid face of the mantle.
float a = abs(gp.x + .32 * gp.y - 1.7 + .35 * (vnoise(gp.yz * 2.) - .5));
float b = abs(gp.x - .58 * gp.y + 2.3 + .4 * (vnoise(gp.yz * 1.5 + 4.) - .5));
float c = abs(gp.y + .45 * abs(gp.x) - 6.2 + .25 * (vnoise(gp.xz * 2.) - .5));
float veins = min(min(a, b), c);
float inside = smoothstep(3.6, 4.6, gp.y) * (1. - smoothstep(7.4, 8.4, gp.y))
  * (1. - smoothstep(2.2, 3.1, abs(gp.x))) * smoothstep(.05, .42, abs(gp.z));
float split = (1. - smoothstep(.035, .10, veins)) * inside;
float deep = (1. - smoothstep(.012, .050, veins)) * inside;
float brow = 1. - smoothstep(.22, .9, length(vAt - uBrow.xyz));
float limb = max((1. - smoothstep(.4, 3.6, length(vAt - uLimb.xyz))) * uLimb.w,
                 (1. - smoothstep(.4, 3.6, length(vAt - uOtherLimb.xyz))) * uOtherLimb.w);
float waking = smoothstep(0., 1., uGuardian.y);
float fade = smoothstep(uGuardian.z - .8, uGuardian.z + .8, vAt.y);
float power = uGuardian.x * (1. - fade);
glow += vec3(.43, .14, 1.2) * (deep * power * (.4 + waking * .3 + limb * 1.6) + (brow * .025 + vEyes * 1.7) * uBrow.w);
float broken = smoothstep(1., 2., uGuardian.w);
diffuseColor.rgb *= (1. - split * (.64 + broken * .30)) * mix(1., .42, broken);
glow *= 1. - broken;
glow += vec3(1.9, .82, .08) * deep * uGold;
`,
  after: /* glsl */`
float dust = (1. - smoothstep(2.2, 4.8, vAt.y + (vnoise(vAt.xz * .6 + uTime * .18) - .5) * 1.3)) * uMist;
outgoingLight = mix(outgoingLight, vec3(.095, .10, .16), dust * .97);
`
};

export function makeColossus(source, guardian = GUARDIAN, effects, weapon) {
  const group = new THREE.Group(), model = clone(source.scene.getObjectByName('guardian_rig'));
  group.add(model);
  const bones = {};
  model.traverse(o => { if (o.isBone) bones[o.name.replace(/^mixamorig[:]?/, '')] = o; });
  const joints = Object.values(bones);
  const save = () => joints.map(b => [b.position.clone(), b.quaternion.clone(), b.scale.clone()]);
  const pose = (a, b = a, k = 0) => joints.forEach((joint, i) => {
    joint.position.lerpVectors(a[i][0], b[i][0], k);
    joint.quaternion.copy(a[i][1]).slerp(b[i][1], k);
    joint.scale.lerpVectors(a[i][2], b[i][2], k);
  });
  const stand = save();
  // The tracks refer to the bone names, so they can be played on the cloned rig.
  const mixer = new THREE.AnimationMixer(model);
  mixer.clipAction(source.animations.find(c => c.name === 'Kneel')).play();
  mixer.update(0);
  const kneel = save();
  mixer.stopAllAction();

  function aim(name, x, y, z) {
    const bone = bones[name];
    bone.parent.updateWorldMatrix(true, false);
    const target = vec(x, y, z).normalize().applyQuaternion(bone.parent.getWorldQuaternion(new THREE.Quaternion()).invert());
    const from = Y.clone().applyQuaternion(bone.quaternion);
    bone.quaternion.premultiply(new THREE.Quaternion().setFromUnitVectors(from, target));
  }
  function bend(hip, lean, twist, roll = 0) {
    bones.Hips.position.y += hip;
    bones.Hips.quaternion.premultiply(turn(0, twist, 0));
    aim('Spine', Math.sin(roll), 1, Math.sin(lean));
    aim('Spine1', Math.sin(roll), Math.cos(lean), Math.sin(lean));
    aim('Spine2', Math.sin(roll), Math.cos(lean), Math.sin(lean));
  }
  // Turn the upper body as one piece during combat so the carved chest plates stay together.
  function lean(hip, angle, twist, roll = 0) {
    bones.Hips.position.y += hip;
    bones.Hips.quaternion.premultiply(turn(angle, twist, roll));
  }
  // A two-bone bend keeps the feet on the stone and lets a hand meet the rail or the floor.
  function plant(upper, lower, end, goal, bendToward) {
    const start = bones[upper].getWorldPosition(vec());
    const along = vec().subVectors(goal, start);
    const a = bones[lower].position.length(), b = bones[end].position.length();
    const d = Math.min(a + b - .01, Math.max(Math.abs(a - b) + .01, along.length()));
    along.normalize();
    const knee = (a * a - b * b + d * d) / (2 * d);
    const out = bendToward.addScaledVector(along, -bendToward.dot(along)).normalize();
    const mid = start.clone().addScaledVector(along, knee).addScaledVector(out, Math.sqrt(Math.max(0, a * a - knee * knee)));
    const target = start.clone().addScaledVector(along, d);
    aim(upper, ...mid.sub(start).toArray());
    aim(lower, ...target.sub(bones[lower].getWorldPosition(vec())).toArray());
  }
  // All directions are in the statue's own frame, +z towards the square. The elbows and knees
  // bend independently, giving each warning a distinct outline even with the light turned off.
  const arm = (side, upper, fore) => { aim(side + 'Arm', ...upper); aim(side + 'ForeArm', ...fore); };
  const foot = (side, x, y, z) => {
    plant(side + 'UpLeg', side + 'Leg', side + 'Foot', vec(x, y, z), vec(0, 0, 1));
    aim(side + 'Foot', 0, -.65, .75);
  };
  const hand = (side, x, y, z) => {
    plant(side + 'Arm', side + 'ForeArm', side + 'Hand', vec(x, y, z), vec(side === 'Right' ? -1 : 1, .2, -.2));
    aim(side + 'Hand', 0, -.75, .65);
  };
  const made = fn => {
    // Keep the mantle and the shoulders in the sculpted kneeling rig. Only the torso and arms rise.
    pose(kneel);
    bones.Hips.position.y = stand[joints.indexOf(bones.Hips)][0].y;
    fn();
    return save();
  };
  const brace = made(() => {
    lean(-2.8, .65, -.18);
    foot('Left', 1, .7, .45);
    foot('Right', -1, .7, -.6);
    hand('Right', -2.3, 1.0, 2.2);
    arm('Left', [.4, -.9, .25], [-.15, -.8, .45]);
  });
  const ready = made(() => {
    bones.Hips.position.z += .20;
    lean(-1.9, .48, 0);
    hand('Right', -1.85, 2.25, 3.3);
    hand('Left', 1.85, 2.3, 3.15);
  });
  const fist = made(() => {
    bones.Hips.position.z += .25;
    lean(-1.8, .26, -.46, -.12);
    arm('Right', [-.82, .35, -.46], [-.12, .94, -.32]);
    hand('Left', 2.25, 1.45, 3.45);
  });
  const fistDown = made(() => {
    lean(-2.5, .95, .3);
    foot('Left', 1.05, .7, .1);
    foot('Right', -1.05, .7, -.5);
    hand('Right', -.6, 1.10, 5.5);
    arm('Left', [.8, -.6, -.25], [-.1, -.9, .2]);
  });
  const sweep = made(() => {
    lean(-2.8, .70, -.70, -.32);
    foot('Left', 1.2, .7, .15);
    foot('Right', -1.2, .7, -.55);
    hand('Right', -3.15, 1.05, -.65);
    arm('Left', [.4, -.8, .4], [0, -.8, .5]);
  });
  const sweepDown = made(() => {
    lean(-2.8, .98, .65, .30);
    foot('Left', 1.2, .7, .15);
    foot('Right', -1.2, .7, -.55);
    hand('Right', 2.1, .9, 3.8);
    arm('Left', [.6, -.9, -.4], [0, -.8, .2]);
  });
  const stomp = made(() => {
    bones.Hips.position.z += .25;
    lean(-1.8, .28, 0);
    arm('Left', [.64, .74, -.14], [-.42, .91, .36]);
    arm('Right', [-.64, .74, -.14], [.42, .91, .36]);
  });
  const stompDown = made(() => {
    bones.Hips.position.z += .20;
    lean(-2.7, .94, 0);
    hand('Left', 1.15, .65, 3.5);
    hand('Right', -1.15, .65, 3.5);
  });
  const stompFar = made(() => {
    bones.Hips.position.z += .35;
    lean(-2.7, 1.08, 0);
    hand('Left', 1.15, .65, 5.5);
    hand('Right', -1.15, .65, 5.5);
  });
  pose(kneel);
  aim('Head', 0, .78, .62);
  const bowed = save();
  pose(kneel);
  bones.Hips.position.y -= .85;
  bones.Hips.position.z += .60;
  bend(0, .85, -.22, -.24);
  aim('Head', -.12, .38, .92);
  hand('Right', -2.0, .62, 3.8);
  arm('Left', [.4, -.65, .4], [.15, -.8, .5]);
  const ruin = save();

  const uniforms = {
    uBrow: { value: new THREE.Vector4() }, uLimb: { value: new THREE.Vector4() }, uOtherLimb: { value: new THREE.Vector4() },
    uGuardian: { value: new THREE.Vector4(0, 0, 20, 0) }, uGold: { value: 0 }, uMist: { value: 0 }
  };
  const skin = guardian.skin?.(uniforms) ?? stone({ tint: 0xe4e4f2, moss: 0, key: 'guardian', side: THREE.DoubleSide, ...guardianLight, uniforms });
  const legs = model.getObjectByName('guardian_legs');
  // Some chest vertices in the statue carry arm weights from its sculpted kneeling pose.
  // Keep that stone attached to the torso when the arms lift, without changing the kneeling surface.
  const shell = model.getObjectByName('guardian_body');
  const quietShell = shell.clone(false);
  quietShell.name = 'guardian_rest';
  shell.parent.add(quietShell);
  shell.geometry = shell.geometry.clone();
  pose(kneel);
  shell.visible = false;
  group.updateMatrixWorld(true);
  const { position: points, normal: normals, skinIndex, skinWeight } = shell.geometry.attributes;
  const chestIndex = shell.skeleton.bones.indexOf(bones.Spine1);
  const hipIndex = shell.skeleton.bones.indexOf(bones.Hips);
  const skinMatrices = shell.skeleton.bones.map((bone, i) => new THREE.Matrix4().copy(shell.bindMatrixInverse)
    .multiply(bone.matrixWorld).multiply(shell.skeleton.boneInverses[i]).multiply(shell.bindMatrix));
  const inverses = skinMatrices.map(m => m.clone().invert());
  const point = vec(), normal = vec(), posed = vec(), worldPoint = vec();
  // The sculpt is made of separate stone plates. Weld the coincident corners for finding each plate,
  // so a stray finger weight on the cloak cannot drag a triangle up with the hand.
  const roots = Int32Array.from({ length: points.count }, (_, i) => i);
  const root = i => {
    while (roots[i] !== i) { roots[i] = roots[roots[i]]; i = roots[i]; }
    return i;
  };
  const join = (a, b) => { roots[root(b)] = root(a); };
  const weld = new Map(), welded = new Int32Array(points.count), kneeling = new Float32Array(points.count * 3);
  for (let i = 0; i < points.count; i++) {
    shell.applyBoneTransform(i, posed.fromBufferAttribute(points, i));
    shell.localToWorld(worldPoint.copy(posed));
    worldPoint.toArray(kneeling, i * 3);
    const key = [worldPoint.x, worldPoint.y, worldPoint.z].map(v => Math.round(v * 10000)).join(',');
    const other = weld.get(key);
    if (other !== undefined) join(other, i);
    else weld.set(key, i);
    welded[i] = other ?? i;
  }
  const triangles = shell.geometry.index;
  for (let i = 0; i < triangles.count; i += 3) {
    join(triangles.getX(i), triangles.getX(i + 1));
    join(triangles.getX(i), triangles.getX(i + 2));
  }
  const jointNames = shell.skeleton.bones.map(b => b.name.replace(/^mixamorig[:]?/, ''));
  const rigidJoint = bone => {
    const name = jointNames[bone];
    if (/Hand/.test(name)) return shell.skeleton.bones.indexOf(bones[name.startsWith('Left') ? 'LeftHand' : 'RightHand']);
    return bone;
  };
  const plates = new Map();
  for (let i = 0; i < points.count; i++) {
    const id = root(i);
    if (!plates.has(id)) plates.set(id, new Map());
    const weights = plates.get(id);
    for (let j = 0; j < 4; j++) {
      const bone = rigidJoint(skinIndex.getComponent(i, j));
      weights.set(bone, (weights.get(bone) ?? 0) + skinWeight.getComponent(i, j));
    }
  }
  const attached = new Map(), sleeves = new Map();
  for (const [id, weights] of plates) {
    const ranked = [...weights].sort((a, b) => b[1] - a[1]);
    const total = ranked.reduce((sum, pair) => sum + pair[1], 0);
    const torso = ranked.reduce((sum, [bone, weight]) => sum + (/Spine|Shoulder|Hips/.test(jointNames[bone]) ? weight : 0), 0);
    const stone = ranked[0][0];
    // The robe stays on the hips, and carved mantle, collar and chest plates move together.
    const joint = stone === hipIndex ? hipIndex : torso / total > .19 ? chestIndex : stone;
    attached.set(id, joint);
    if (joint === stone && /^(Left|Right)(Arm|ForeArm|Hand)$/.test(jointNames[stone])) {
      const side = jointNames[stone].startsWith('Left') ? 'Left' : 'Right';
      sleeves.set(id, ['Arm', 'ForeArm', 'Hand'].map(name => shell.skeleton.bones.indexOf(bones[side + name])));
    }
  }
  // The arms still bend. Keep weights within their own limb and smooth them over welded neighbours.
  const adjacent = new Map(), weightsAt = new Float32Array(points.count * 3);
  for (let i = 0; i < triangles.count; i += 3) for (let j = 0; j < 3; j++) {
    const a = welded[triangles.getX(i + j)], b = welded[triangles.getX(i + (j + 1) % 3)];
    if (a === b || !sleeves.has(root(a))) continue;
    if (!adjacent.has(a)) adjacent.set(a, new Set());
    if (!adjacent.has(b)) adjacent.set(b, new Set());
    adjacent.get(a).add(b); adjacent.get(b).add(a);
  }
  for (let i = 0; i < points.count; i++) {
    const limb = sleeves.get(root(i));
    if (!limb) continue;
    for (let j = 0; j < 4; j++) {
      const joint = limb.indexOf(rigidJoint(skinIndex.getComponent(i, j)));
      if (joint >= 0) weightsAt[welded[i] * 3 + joint] += skinWeight.getComponent(i, j);
    }
  }
  for (const i of adjacent.keys()) {
    const a = i * 3, sum = weightsAt[a] + weightsAt[a + 1] + weightsAt[a + 2];
    if (sum > 0) for (let j = 0; j < 3; j++) weightsAt[a + j] /= sum;
    else weightsAt[a + sleeves.get(root(i)).indexOf(attached.get(root(i)))] = 1;
  }
  const nextWeights = weightsAt.slice();
  for (let pass = 0; pass < 6; pass++) {
    for (const [i, neighbours] of adjacent) for (let j = 0; j < 3; j++) {
      let weight = 0;
      for (const neighbour of neighbours) weight += weightsAt[neighbour * 3 + j];
      nextWeights[i * 3 + j] = .40 * weightsAt[i * 3 + j] + .60 * weight / neighbours.size;
    }
    weightsAt.set(nextWeights);
  }
  const blended = new THREE.Matrix4();
  for (let i = 0; i < points.count; i++) {
    const id = root(i), bone = attached.get(id), limb = sleeves.get(id);
    let unpose = inverses[bone];
    let indices = [bone, 0, 0, 0], weights = [1, 0, 0, 0];
    if (limb && adjacent.has(welded[i])) {
      indices = [...limb, 0];
      weights = [...weightsAt.subarray(welded[i] * 3, welded[i] * 3 + 3), 0];
      blended.elements.fill(0);
      for (let j = 0; j < 3; j++) for (let k = 0; k < 16; k++) blended.elements[k] += skinMatrices[indices[j]].elements[k] * weights[j];
      unpose = blended.invert();
    }
    point.fromBufferAttribute(points, i);
    shell.applyBoneTransform(i, posed.copy(point));
    shell.applyBoneTransform(i, normal.fromBufferAttribute(normals, i).add(point));
    normal.sub(posed).transformDirection(unpose);
    posed.applyMatrix4(unpose);
    points.setXYZ(i, posed.x, posed.y, posed.z);
    normals.setXYZ(i, normal.x, normal.y, normal.z);
    skinIndex.setXYZW(i, ...indices);
    skinWeight.setXYZW(i, ...weights);
  }
  const stoneAt = new THREE.BufferAttribute(kneeling, 3);
  shell.geometry.setAttribute('aStoneAt', stoneAt);
  quietShell.geometry.setAttribute('aStoneAt', stoneAt);
  pose(stand);
  group.updateMatrixWorld(true);
  const eyePoint = new THREE.Vector3();
  model.traverse(o => {
    if (!o.isSkinnedMesh) return;
    o.material = skin;
    o.castShadow = o.receiveShadow = true;
    o.frustumCulled = false;
    // The small eye slits are marked in the standing bind surface, so they follow the face in every pose.
    const p = o.geometry.attributes.position, eyes = new Float32Array(p.count);
    if (o !== legs) for (let i = 0; i < p.count; i++) {
      o.applyBoneTransform(i, eyePoint.fromBufferAttribute(p, i));
      o.localToWorld(eyePoint);
      const x = Math.abs(eyePoint.x), y = eyePoint.y - 9.22 - (x - .3) * .19;
      const slit = Math.hypot((x - .32) / .26, y / .13);
      eyes[i] = (1 - smoothstep(.5, 1.1, slit)) * smoothstep(.47, .69, eyePoint.z);
    }
    o.geometry.setAttribute('aEyes', new THREE.BufferAttribute(eyes, 1));
    if (!o.geometry.attributes.aStoneAt) o.geometry.setAttribute('aStoneAt', o.geometry.attributes.position);
  });
  pose(kneel);
  group.updateMatrixWorld(true);
  // Solid stone under the carved mantle. The statue was sculpted with its arms over its chest;
  // raising them exposes gaps between the plates. The stone core moves with the chest itself.
  const coreShape = new THREE.IcosahedronGeometry(1, 2).scale(1.48, .86, .92);
  coreShape.computeVertexNormals();
  const coreCount = coreShape.attributes.position.count;
  coreShape.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: coreCount }, () => [.70, .50, 0]).flat(), 3));
  coreShape.setAttribute('aEyes', new THREE.BufferAttribute(new Float32Array(coreCount), 1));
  coreShape.setAttribute('aStoneAt', coreShape.attributes.position);
  const chestStone = new THREE.Mesh(coreShape, skin);
  chestStone.position.copy(bones.Spine1.worldToLocal(vec(.03, 5.35, -.06)));
  chestStone.quaternion.copy(bones.Spine1.getWorldQuaternion(new THREE.Quaternion()).invert());
  chestStone.receiveShadow = true;
  bones.Spine1.add(chestStone);
  chestStone.visible = false;
  group.scale.setScalar(guardian.size);
  const brow = vec(), limb = vec(), otherLimb = vec(), at = vec();
  const width = model.scale.x;
  let wakeBits = 0, finishBits = 0, dustAt = -30, previous = null, entryMist = 0;
  const entry = save(), ribbonPose = {}, entryOffset = vec();
  const world = new THREE.Group();
  // One golden ribbon follows the Keeper's leap, from the square to the brow.
  const segments = 24, ribbonAt = new Float32Array((segments + 1) * 6);
  const ribbonShape = new THREE.BufferGeometry();
  ribbonShape.setAttribute('position', new THREE.BufferAttribute(ribbonAt, 3));
  ribbonShape.setAttribute('uv', new THREE.Float32BufferAttribute(Array.from({ length: segments + 1 }, (_, i) =>
    [0, i / segments, 1, i / segments]).flat(), 2));
  ribbonShape.setIndex(Array.from({ length: segments }, (_, i) =>
    [2 * i, 2 * i + 1, 2 * i + 2, 2 * i + 1, 2 * i + 3, 2 * i + 2]).flat());
  const ribbon = new THREE.Mesh(ribbonShape, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
    uniforms: { uTime: shared.uTime, uFade: { value: 1 } },
    vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: /* glsl */`${NOISE}
varying vec2 vUv; uniform float uTime, uFade;
void main() {
  float turbulence = fbm(vec2(vUv.x * 4., vUv.y * 12. - uTime * 5.));
  float flame = 1. - abs(vUv.x * 2. - 1. + (turbulence - .5) * .8) + (turbulence - .5) * 1.4;
  float a = smoothstep(.04, .42, flame) * smoothstep(0., .18, vUv.y) * (1. - smoothstep(.88, 1., vUv.y)) * uFade;
  vec3 c = mix(vec3(1.4, .21, .025), vec3(2.5, 1.25, .20), smoothstep(.24, .88, flame));
  gl_FragColor = vec4(c, a);
}`
  }));
  ribbon.frustumCulled = false;
  const flash = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 1), new THREE.MeshBasicMaterial({ color: new THREE.Color(5, 4, 2.6), transparent: true, depthWrite: false }));
  const ring = new THREE.Mesh(new THREE.RingGeometry(.80, 1, 64), new THREE.MeshBasicMaterial({ color: 0xe8c8a5, transparent: true, depthWrite: false, side: THREE.DoubleSide }));
  ring.rotation.x = -Math.PI / 2;
  world.add(ribbon, flash, ring);
  for (const mesh of world.children) mesh.visible = false;

  function chips(p, count) {
    if (!effects) return;
    for (let i = 0; i < count; i++) {
      const a = i * 2.39996;
      effects.bits.add('crumb', p.x, p.y, p.z, { vx: Math.cos(a) * 2.2, vy: 1.1 + i % 3, vz: Math.sin(a) * 2.2,
        size: .25 + (i % 4) * .14, life: 1.45, color: [.42, .40, .52], fall: 12, spin: a });
    }
  }
  function reset() {
    wakeBits = finishBits = 0; dustAt = -30; previous = null;
    uniforms.uMist.value = entryMist = 0;
    for (const mesh of world.children) mesh.visible = false;
    pose(kneel);
    legs.visible = false;
    chestStone.visible = false;
    shell.visible = false; quietShell.visible = true;
    model.scale.x = width;
  }
  return {
    group, world, bones, materials: [skin], uniforms,
    reset,
    update(e, dt, t, run) {
      const { state, move } = e, k = Math.min(1, t / Math.max(1, e.stateTicks));
      if (state === 'dead' && previous === 'dead') return;
      if (state !== previous && (state === 'kneel' || state === 'finish')) {
        entryOffset.copy(model.position);
        entryMist = uniforms.uMist.value;
        for (let i = 0; i < joints.length; i++) {
          entry[i][0].copy(joints[i].position); entry[i][1].copy(joints[i].quaternion); entry[i][2].copy(joints[i].scale);
        }
      }
      previous = state;
      let power = .37, wake = 1, glow = .55, hit = 0, extinguish = 20, cracks = 1;
      const settling = state === 'kneel' || state === 'finish', settle = 1 - smoothstep(0, 46, t);
      model.position.y = settling ? entryOffset.y * settle : 0;
      model.position.z = state === 'wake' ? .18 * smoothstep(156, 253, t) : settling ? entryOffset.z * settle : state === 'dead' ? 0 : .18;
      legs.visible = false;
      uniforms.uMist.value = state === 'wake' ? smoothstep(155, 230, t) : settling ? entryMist * settle : state === 'dead' ? 0 : 1;
      model.scale.x = width * (1 + .30 * uniforms.uMist.value);
      chestStone.visible = uniforms.uMist.value > .01;
      shell.visible = chestStone.visible || state === 'wake' && t >= 106; quietShell.visible = !shell.visible;
      if (state === 'wake') {
        // First reach the rail, then drive the body up on the braced hand.
        if (t < 180) pose(kneel, brace, smoothstep(106, 168, t));
        else pose(brace, ready, smoothstep(180, 253, t));
        wake = smoothstep(48, 108, t);
        power = wake * (.48 + .25 * Math.sin(k * Math.PI));
        extinguish = guardian.y + 12 * wake;
        glow = smoothstep(65, 108, t) * 1.35;
        cracks = smoothstep(155, 225, t);
        group.rotation.y = guardian.yaw + Math.atan2(Math.sin(group.rotation.y - guardian.yaw), Math.cos(group.rotation.y - guardian.yaw)) * smoothstep(.67, 1, k);
        if (dt > 0 && t >= 168 && wakeBits === 0) {
          bones.RightHand.getWorldPosition(at);
          chips(at, 20);
          effects?.dust(at.x, guardian.y + .55, at.z, 38, 4, 1.3);
          wakeBits = 1;
        }
        if (dt > 0 && t >= 180 && wakeBits === 1) {
          for (const key of ['LeftShoulder', 'RightShoulder']) chips(bones[key].getWorldPosition(at), 6);
          wakeBits = 2;
        }
      } else if (state === 'tell' || state === 'strike' || state === 'tired' || state === 'recover') {
        const wind = move === 'fist' ? fist : move === 'sweep' ? sweep : stomp;
        const contact = move === 'fist' ? fistDown : move === 'sweep' ? sweepDown : stompDown;
        // Both hands strike the rail, lift again, then fall farther into the square.
        const first = move === 'stomp' ? run.tuning.colossus.stomp.times[0] : e.stateTicks;
        const progress = state === 'tell' ? t / first : 1;
        if (state === 'tell') {
          if (progress < .80) pose(ready, wind, smoothstep(0, .48, progress));
          else pose(wind, contact, smoothstep(.80, 1, progress));
          hit = .6 + 1.3 * smoothstep(0, .7, progress);
        } else {
          const settling = state === 'tired' ? smoothstep(8, 52, t) : 0;
          pose(move === 'stomp' ? stompFar : contact, ready, settling);
          if (move === 'stomp' && state === 'strike') {
            const interval = run.tuning.colossus.stomp.times[1] - first;
            if (t < interval * .58) pose(contact, wind, smoothstep(2, interval * .58, t));
            else pose(wind, stompFar, smoothstep(interval * .70, interval, t));
          }
          hit = (1 - smoothstep(0, 24, t)) * .8;
        }
        for (const mark of run.marks) if (mark.enemyId === e.id && !mark.done) {
          const glint = Math.max(0, 1 - Math.abs(mark.due - run.tick - GLINT) / 4);
          hit += glint * 3; glow += glint * 2;
        }
        power += hit * .32;
      } else if (state === 'kneel' || state === 'finish' || state === 'dead') {
        if (state === 'kneel') {
          pose(entry, bowed, smoothstep(0, 46, t));
          power = .23 + Math.sin(t * .13) * .1;
          glow = .30;
        } else {
          const ending = state === 'dead' ? 1 : smoothstep(.48, .94, k);
          const bow = smoothstep(0, .30, k);
          pose(entry, ruin, state === 'dead' ? 1 : .45 * bow + .55 * ending);
          power = state === 'dead' ? 0 : .55 * (1 - smoothstep(.39, .52, k));
          glow = state === 'dead' ? 0 : .95 * (1 - smoothstep(.37, .47, k));
          extinguish = guardian.y + 12 * (1 - smoothstep(.39, .53, k));
          cracks = 1 + (state === 'dead' ? 1 : smoothstep(.42, .88, k));
        }
      } else {
        pose(ready);
      }
      group.updateMatrixWorld(true);
      bones.Head.getWorldPosition(brow);
      // A brow lies just above and in front of the head joint, towards the hero.
      brow.y += .48 * guardian.size;
      brow.x += Math.sin(group.rotation.y) * .66 * guardian.size;
      brow.z += Math.cos(group.rotation.y) * .66 * guardian.size;
      setBrow(run, brow);
      bones.RightHand.getWorldPosition(limb);
      bones.LeftHand.getWorldPosition(otherLimb);
      uniforms.uBrow.value.set(brow.x, brow.y, brow.z, state === 'dead' ? 0 : glow * power * 2.1);
      uniforms.uLimb.value.set(limb.x, limb.y, limb.z, hit);
      uniforms.uOtherLimb.value.set(otherLimb.x, otherLimb.y, otherLimb.z, move === 'stomp' ? hit : 0);
      uniforms.uGuardian.value.set(power, wake, extinguish, cracks);

      if (state !== 'dead' && (state !== 'wake' || t >= 166) && dt > 0 && run.tick - dustAt >= 16) {
        dustAt = run.tick;
        effects?.dust(guardian.x - 2.1, guardian.y + .32, guardian.z, 5, 2.2, 1.0);
      }
      const finishing = state === 'finish';
      ribbon.visible = finishing && t > 12 && t < 80;
      flash.visible = finishing && k >= .40 && k < .49;
      ring.visible = finishing && k >= .40 && k < .82;
      uniforms.uGold.value = finishing ? smoothstep(58, 62, t) * (1 - smoothstep(67, 87, t)) : 0;
      if (ribbon.visible) {
        const tail = Math.max(0, t - 54);
        for (let i = 0; i <= segments; i++) {
          const f = i / segments, age = tail + (Math.min(60, t) - tail) * f;
          const p = finishPose(run, run.hero, age - e.stateTick, ribbonPose);
          const w = .35 * Math.sin(Math.PI * f);
          const j = i * 6;
          ribbonAt[j] = ribbonAt[j + 3] = p.x;
          ribbonAt[j + 1] = p.y + .9 - w; ribbonAt[j + 4] = p.y + .9 + w;
          ribbonAt[j + 2] = ribbonAt[j + 5] = p.z;
        }
        ribbonShape.attributes.position.needsUpdate = true;
        ribbon.material.uniforms.uFade.value = .9 * (1 - smoothstep(61, 80, t));
      }
      if (flash.visible) {
        const fade = 1 - smoothstep(.40, .49, k);
        flash.position.copy(brow);
        flash.scale.setScalar(.10 + .40 * fade);
        flash.material.opacity = fade;
      }
      if (ring.visible) {
        const spread = smoothstep(.40, .82, k);
        ring.position.set(brow.x, guardian.y + .12, brow.z);
        ring.scale.setScalar(1 + 8 * spread);
        ring.material.opacity = .60 * (1 - spread);
      }
      if (finishing && dt > 0 && k >= .40 && finishBits === 0) {
        finishBits = 1;
        effects?.sparks(brow.x, brow.y, brow.z, 45, GOLD, 11);
        effects?.bits.add('star', brow.x, brow.y, brow.z, { size: 5.5, life: .28, color: [4, 3.5, 2.5] });
        chips(brow, 14);
        effects?.dust(brow.x, guardian.y + .4, brow.z, 35, 7, 1.3);
      }
      if (finishing && dt > 0 && k >= .65 && finishBits === 1) {
        finishBits = 2;
        for (const key of ['LeftShoulder', 'RightShoulder', 'Spine', 'LeftLeg']) chips(bones[key].getWorldPosition(at), 10);
        effects?.dust(group.position.x - 1.8, guardian.y + .2, group.position.z, 20, 2.8, .9);
      }
    }
  };
}
