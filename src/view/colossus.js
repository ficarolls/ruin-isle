// The guardian uses the statue's own rig and Kneel clip. Poses are set on the bones in metres before scaling.
import * as THREE from 'three';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import { smoothstep } from '../geometry.js';
import { GLINT } from '../enemies.js';
import { GUARDIAN } from '../levels/vigil/land.js';
import { stone, NOISE } from './light.js';
import { finishPose, setBrow } from './stages/vigil/scene.js';

const Y = new THREE.Vector3(0, 1, 0);
const GOLD = [2.6, 1.5, .45];
const vec = (...xyz) => new THREE.Vector3(...xyz);
const turn = (x, y, z) => new THREE.Quaternion().setFromEuler(new THREE.Euler(x, y, z, 'YXZ'));

// The stone's veins follow the bind surface, while the eyes and attacking limb light the posed surface.
export const guardianLight = {
  head: 'uniform float uGold, uRobe; uniform vec4 uBrow, uLimb, uGuardian; varying vec3 vGuardian; varying float vEyes, vTear, vRobe;\n',
  vertexHead: 'attribute float aEyes, aTear, aRobe;\n',
  vertex: 'vGuardian = position; vEyes = aEyes; vTear = aTear; vRobe = aRobe;',
  albedo: /* glsl */`
vec3 gp = vGuardian * 12.;
// The skirt was cut for stone in a kneeling pose. Break the low plates away as the boots come out.
float chipped = vnoise(gp.xz * .4 + gp.y) * .22;
if (uRobe * vRobe > .63 + chipped) discard;
float veins = abs(vnoise(gp.xy * .65 + gp.z) - .5) + .42 * abs(vnoise(gp.yz * .9 + gp.x * .4) - .5);
float fissure = abs(vnoise(gp.xy * .47 + gp.z * .23) - .5);
float split = max(1. - smoothstep(.015, .047, veins), 1. - smoothstep(.008, .027, fissure));
float brow = 1. - smoothstep(.22, .9, length(vAt - uBrow.xyz));
float limb = 1. - smoothstep(.4, 2.0, length(vAt - uLimb.xyz));
float waking = smoothstep(0., 1., uGuardian.y);
float fade = smoothstep(uGuardian.z - .8, uGuardian.z + .8, vAt.y);
float power = uGuardian.x * (1. - fade);
glow += vec3(.72, .27, 2.3) * (split * power * (1. + waking) + (brow * .12 + vEyes * 2.4) * uBrow.w + limb * uLimb.w * (.18 + split));
glow += vec3(.85, .35, 2.7) * vTear * power * waking * smoothstep(0., 1., uGuardian.w) * (.15 + split * 1.6);
float broken = smoothstep(1., 2., uGuardian.w);
diffuseColor.rgb *= (1. - split * (.24 + broken * .74)) * mix(1., .42, broken);
glow *= 1. - broken;
glow += vec3(1.9, .82, .08) * split * uGold;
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
  const made = fn => { pose(stand); fn(); return save(); };
  const brace = made(() => {
    bend(-2.8, .92, -.18);
    foot('Left', 1, .7, .45);
    foot('Right', -1, .7, -.6);
    hand('Right', -2.3, 1.0, 2.2);
    arm('Left', [.4, -.9, .25], [-.15, -.8, .45]);
  });
  const ready = made(() => {
    bones.Hips.position.z += .65;
    bend(-.6, .58, 0);
    foot('Left', 1.06, .7, .18);
    foot('Right', -1.06, .7, -.45);
    hand('Right', -1.85, 2.25, 3.3);
    hand('Left', 1.85, 2.3, 3.15);
  });
  const fist = made(() => {
    bend(-.25, -.27, -.34, -.08);
    foot('Left', 1.06, .7, -.32);
    foot('Right', -1.06, .7, -.32);
    arm('Right', [-.90, .17, -.39], [.01, .98, .12]);
    arm('Left', [.82, -.24, .43], [-.2, .2, 1]);
  });
  const fistDown = made(() => {
    bend(-2.5, 1.32, .3);
    foot('Left', 1.05, .7, .1);
    foot('Right', -1.05, .7, -.5);
    hand('Right', -.6, 1.10, 5.5);
    arm('Left', [.8, -.6, -.25], [-.1, -.9, .2]);
  });
  const sweep = made(() => {
    bend(-2.8, .82, -.70, -.40);
    foot('Left', 1.2, .7, .15);
    foot('Right', -1.2, .7, -.55);
    hand('Right', -3.15, 1.05, -.65);
    arm('Left', [.4, -.8, .4], [0, -.8, .5]);
  });
  const sweepDown = made(() => {
    bend(-2.8, 1.3, .65, .45);
    foot('Left', 1.2, .7, .15);
    foot('Right', -1.2, .7, -.55);
    hand('Right', 2.1, .9, 3.8);
    arm('Left', [.6, -.9, -.4], [0, -.8, .2]);
  });
  const stomp = made(() => {
    bend(-.08, -.18, .1);
    foot('Left', 1.05, 3.4, 1.65);
    foot('Right', -1.05, .7, -.32);
    arm('Left', [.86, .15, .13], [-.25, 1, .12]);
    arm('Right', [-.86, .15, .13], [.25, 1, .12]);
  });
  const stompDown = made(() => {
    bend(-.75, .5, -.1);
    foot('Left', 1.05, .7, .55);
    foot('Right', -1.05, .7, -.32);
    arm('Left', [.6, -.75, .25], [0, -1, .15]);
    arm('Right', [-.6, -.75, .25], [0, -1, .15]);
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
    uBrow: { value: new THREE.Vector4() }, uLimb: { value: new THREE.Vector4() },
    uGuardian: { value: new THREE.Vector4(0, 0, 20, 0) }, uGold: { value: 0 }, uRobe: { value: 0 }
  };
  const skin = guardian.skin?.(uniforms) ?? stone({ tint: 0xe4e4f2, moss: 0, key: 'guardian', side: THREE.DoubleSide, ...guardianLight, uniforms });
  const depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.DoubleSide });
  depth.onBeforeCompile = shader => {
    shader.uniforms.uRobe = uniforms.uRobe;
    shader.vertexShader = 'attribute float aRobe; varying float vRobe; varying vec3 vGuardian;\n' + shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvRobe = aRobe; vGuardian = position;');
    shader.fragmentShader = 'uniform float uRobe; varying float vRobe; varying vec3 vGuardian;\n' + NOISE + shader.fragmentShader.replace('#include <alphatest_fragment>', '#include <alphatest_fragment>\nvec3 gp = vGuardian * 12.; float chipped = vnoise(gp.xz * .4 + gp.y) * .22; if (uRobe * vRobe > .63 + chipped) discard;');
  };
  depth.customProgramCacheKey = () => 'guardian-robe';
  const legs = model.getObjectByName('guardian_legs');
  pose(stand);
  group.updateMatrixWorld(true);
  const eyePoint = new THREE.Vector3();
  model.traverse(o => {
    if (!o.isSkinnedMesh) return;
    o.material = skin;
    o.castShadow = o.receiveShadow = true;
    o.frustumCulled = false;
    // The small eye slits are marked in the standing bind surface, so they follow the face in every pose.
    const p = o.geometry.attributes.position, eyes = new Float32Array(p.count), tears = new Float32Array(p.count), robe = new Float32Array(p.count);
    if (o !== legs) for (let i = 0; i < p.count; i++) {
      o.applyBoneTransform(i, eyePoint.fromBufferAttribute(p, i));
      o.localToWorld(eyePoint);
      const x = Math.abs(eyePoint.x), y = eyePoint.y - 9.22 - (x - .3) * .19;
      robe[i] = 1 - smoothstep(4.9, 6.15, eyePoint.y);
      const slit = Math.hypot((x - .32) / .26, y / .13);
      eyes[i] = (1 - smoothstep(.5, 1.1, slit)) * smoothstep(.47, .69, eyePoint.z);
      // The stone mantle separates at the shoulders and the old forward knee.
      const shoulder = Math.hypot((x - 1.5) / .8, (eyePoint.y - 7.8) / 1.15);
      const knee = Math.hypot((x - .75) / 1.1, (eyePoint.y - 4.3) / 1.3);
      tears[i] = Math.max(1 - smoothstep(.2, 1.25, shoulder),
        (1 - smoothstep(.4, 1.25, knee)) * smoothstep(.8, 1.5, eyePoint.z));
    }
    o.geometry.setAttribute('aEyes', new THREE.BufferAttribute(eyes, 1));
    o.geometry.setAttribute('aTear', new THREE.BufferAttribute(tears, 1));
    o.geometry.setAttribute('aRobe', new THREE.BufferAttribute(robe, 1));
    o.customDepthMaterial = depth;
  });
  pose(kneel);
  group.scale.setScalar(guardian.size);
  const brow = vec(), limb = vec(), at = vec();
  let wakeBits = 0, finishBits = 0, dustAt = -30, previous = null;
  const entry = save(), ribbonPose = {}, entryOffset = vec();
  let entryLegs = false;
  const world = new THREE.Group();
  // One golden ribbon follows the Keeper's leap, from the square to the brow.
  const segments = 24, ribbonAt = new Float32Array((segments + 1) * 6);
  const ribbonShape = new THREE.BufferGeometry();
  ribbonShape.setAttribute('position', new THREE.BufferAttribute(ribbonAt, 3));
  ribbonShape.setIndex(Array.from({ length: segments }, (_, i) =>
    [2 * i, 2 * i + 1, 2 * i + 2, 2 * i + 1, 2 * i + 3, 2 * i + 2]).flat());
  const ribbon = new THREE.Mesh(ribbonShape, new THREE.MeshBasicMaterial({
    color: new THREE.Color(3.5, 1.5, .22), transparent: true, depthWrite: false, side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending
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
    for (const mesh of world.children) mesh.visible = false;
    pose(kneel);
    legs.visible = false;
  }
  return {
    group, world, bones, materials: [skin], uniforms,
    reset,
    update(e, dt, t, run) {
      const { state, move } = e, k = Math.min(1, t / Math.max(1, e.stateTicks));
      if (state === 'dead' && previous === 'dead') return;
      if (state !== previous && (state === 'kneel' || state === 'finish')) {
        entryOffset.copy(model.position); entryLegs = legs.visible;
        for (let i = 0; i < joints.length; i++) {
          entry[i][0].copy(joints[i].position); entry[i][1].copy(joints[i].quaternion); entry[i][2].copy(joints[i].scale);
        }
      }
      previous = state;
      let power = .37, wake = 1, glow = .55, hit = 0, extinguish = 20, cracks = 1;
      let active = 'RightHand';
      const settling = state === 'kneel' || state === 'finish', settle = 1 - smoothstep(0, 46, t);
      model.position.y = state === 'wake' ? .72 * Math.sin(Math.PI * smoothstep(180, 253, t)) : settling ? entryOffset.y * settle : 0;
      model.position.z = state === 'wake' ? .85 * smoothstep(156, 253, t) : settling ? entryOffset.z * settle : state === 'dead' ? 0 : .85;
      if (state === 'wake') {
        // First reach the rail, then drive the body up on the braced hand.
        if (t < 180) pose(kneel, brace, smoothstep(106, 168, t));
        else pose(brace, ready, smoothstep(180, 253, t));
        legs.visible = t >= 156;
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
          for (const key of ['LeftShoulder', 'RightShoulder', 'LeftLeg']) chips(bones[key].getWorldPosition(at), 12);
          wakeBits = 2;
        }
      } else if (state === 'tell' || state === 'strike' || state === 'tired' || state === 'recover') {
        legs.visible = true;
        const wind = move === 'fist' ? fist : move === 'sweep' ? sweep : stomp;
        const contact = move === 'fist' ? fistDown : move === 'sweep' ? sweepDown : stompDown;
        // Stomp has two impacts: the planted foot starts the travelling shock, then the body follows through.
        const first = move === 'stomp' ? run.tuning.colossus.stomp.times[0] : e.stateTicks;
        const progress = state === 'tell' ? t / first : 1;
        if (state === 'tell') {
          if (progress < .80) pose(ready, wind, smoothstep(0, .48, progress));
          else pose(wind, contact, smoothstep(.80, 1, progress));
          hit = .6 + 1.3 * smoothstep(0, .7, progress);
        } else {
          const settling = state === 'tired' ? smoothstep(8, 52, t) : 0;
          pose(contact, ready, settling);
          if (move === 'stomp' && state === 'strike') {
            const shock = smoothstep(1, 13, t) * (1 - smoothstep(13, 24, t));
            pose(contact, brace, shock * .45);
          }
          hit = (1 - smoothstep(0, 24, t)) * .8;
        }
        if (move === 'stomp') active = 'LeftFoot';
        for (const mark of run.marks) if (mark.enemyId === e.id && !mark.done) {
          const glint = Math.max(0, 1 - Math.abs(mark.due - run.tick - GLINT) / 4);
          hit += glint * 3; glow += glint * 2;
        }
        power += hit * .32;
      } else if (state === 'kneel' || state === 'finish' || state === 'dead') {
        legs.visible = false;
        if (state === 'kneel') {
          pose(entry, bowed, smoothstep(0, 46, t));
          legs.visible = entryLegs && t < 46;
          power = .23 + Math.sin(t * .13) * .1;
          glow = .30;
        } else {
          legs.visible = state === 'finish' && entryLegs && t < 24;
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
        legs.visible = true;
      }
      group.updateMatrixWorld(true);
      bones.Head.getWorldPosition(brow);
      // A brow lies just above and in front of the head joint, towards the hero.
      brow.y += .48 * guardian.size;
      brow.x += Math.sin(group.rotation.y) * .66 * guardian.size;
      brow.z += Math.cos(group.rotation.y) * .66 * guardian.size;
      setBrow(run, brow);
      bones[active].getWorldPosition(limb);
      uniforms.uBrow.value.set(brow.x, brow.y, brow.z, state === 'dead' ? 0 : glow * power * 2.1);
      uniforms.uLimb.value.set(limb.x, limb.y, limb.z, hit);
      uniforms.uGuardian.value.set(power, wake, extinguish, cracks);
      uniforms.uRobe.value = state === 'wake' ? smoothstep(164, 235, t)
        : state === 'kneel' ? 1 - smoothstep(0, 46, t) : state === 'finish' || state === 'dead' ? 0 : 1;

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
        ribbon.material.opacity = .9 * (1 - smoothstep(61, 80, t));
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
