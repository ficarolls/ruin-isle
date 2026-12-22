// The guardian uses the statue's own rig and Kneel clip. Poses are set on the bones in metres before scaling.
import * as THREE from 'three';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import { smoothstep } from '../geometry.js';
import { GLINT } from '../enemies.js';
import { GUARDIAN } from '../levels/vigil/land.js';
import { stone } from './light.js';

const Y = new THREE.Vector3(0, 1, 0);
const GOLD = [2.6, 1.5, .45];
const vec = (...xyz) => new THREE.Vector3(...xyz);
const turn = (x, y, z) => new THREE.Quaternion().setFromEuler(new THREE.Euler(x, y, z, 'YXZ'));

// The stone's veins follow the bind surface, while the eyes and attacking limb light the posed surface.
export const guardianLight = {
  head: 'uniform vec4 uBrow, uLimb, uGuardian; varying vec3 vGuardian; varying float vEyes, vTear;\n',
  vertexHead: 'attribute float aEyes, aTear;\n',
  vertex: 'vGuardian = position; vEyes = aEyes; vTear = aTear;',
  albedo: /* glsl */`
vec3 gp = vGuardian * 12.;
float veins = abs(vnoise(gp.xy * .65 + gp.z) - .5) + .42 * abs(vnoise(gp.yz * .9 + gp.x * .4) - .5);
float split = 1. - smoothstep(.015, .047, veins);
float brow = 1. - smoothstep(.22, .9, length(vAt - uBrow.xyz));
float limb = 1. - smoothstep(.4, 2.0, length(vAt - uLimb.xyz));
float waking = smoothstep(0., 1., uGuardian.y);
float fade = smoothstep(uGuardian.z - .8, uGuardian.z + .8, vAt.y);
float power = uGuardian.x * (1. - fade);
glow += vec3(.72, .27, 2.3) * (split * power * (1. + waking) + (brow * .12 + vEyes * 2.4) * uBrow.w + limb * uLimb.w * (.18 + split));
glow += vec3(.85, .35, 2.7) * vTear * power * waking * (.15 + split * 1.6);
diffuseColor.rgb *= 1. - split * min(.45, uGuardian.w);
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
    bend(-2.5, .58, -.18);
    foot('Left', 1, .7, .45);
    foot('Right', -1, .7, -.6);
    hand('Right', -.8, 1.45, 2.1);
    arm('Left', [.4, -.9, .25], [-.15, -.8, .45]);
  });
  const fist = made(() => {
    bend(-.25, -.35, -.58, -.15);
    foot('Left', 1.06, .7, -.32);
    foot('Right', -1.06, .7, -.32);
    arm('Right', [-.75, .65, -.55], [.05, 1, .25]);
    arm('Left', [.5, -.35, .8], [-.2, .2, 1]);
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
    arm('Left', [.55, .8, .1], [-.25, 1, .1]);
    arm('Right', [-.55, .8, .1], [.25, 1, .1]);
  });
  const stompDown = made(() => {
    bend(-.75, .5, -.1);
    foot('Left', 1.05, .7, .55);
    foot('Right', -1.05, .7, -.32);
    arm('Left', [.6, -.75, .25], [0, -1, .15]);
    arm('Right', [-.6, -.75, .25], [0, -1, .15]);
  });
  pose(kneel);
  aim('Head', 0, .96, .22);
  const bowed = save();
  pose(kneel);
  bones.Hips.position.y -= .65;
  aim('Head', 0, .65, .75);
  aim('LeftArm', .3, -.95, .2);
  aim('RightArm', -.3, -.95, .2);
  const ruin = save();

  const uniforms = {
    uBrow: { value: new THREE.Vector4() }, uLimb: { value: new THREE.Vector4() },
    uGuardian: { value: new THREE.Vector4(0, 0, 20, 0) }
  };
  const skin = guardian.skin?.(uniforms) ?? stone({ tint: 0xe4e4f2, moss: 0, key: 'guardian', ...guardianLight, uniforms });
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
    const p = o.geometry.attributes.position, eyes = new Float32Array(p.count), tears = new Float32Array(p.count);
    if (o !== legs) for (let i = 0; i < p.count; i++) {
      o.applyBoneTransform(i, eyePoint.fromBufferAttribute(p, i));
      o.localToWorld(eyePoint);
      const x = Math.abs(eyePoint.x), y = eyePoint.y - 9.22 - (x - .3) * .19;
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
  });
  pose(kneel);
  group.scale.setScalar(guardian.size);
  const brow = vec(), limb = vec(), from = vec(), at = vec();
  let wakeBits = 0, finishBits = false;
  const world = new THREE.Group();
  // The Keeper's actual hammer, made of light for the finishing stroke.
  const lightHammer = new THREE.Mesh(weapon?.mesh.geometry ?? new THREE.BoxGeometry(.95, .68, .68),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(3.4, 1.8, .45) }));
  world.add(lightHammer);
  lightHammer.visible = false;

  function chips(p, count) {
    if (!effects) return;
    for (let i = 0; i < count; i++) {
      const a = i * 2.39996;
      effects.bits.add('crumb', p.x, p.y, p.z, { vx: Math.cos(a) * 2.2, vy: 1.1 + i % 3, vz: Math.sin(a) * 2.2,
        size: .25 + (i % 4) * .14, life: 1.45, color: [.42, .40, .52], fall: 12, spin: a });
    }
  }
  function reset() {
    wakeBits = 0; finishBits = false;
    lightHammer.visible = false;
    pose(kneel);
    legs.visible = false;
  }
  return {
    group, world, bones, materials: [skin], uniforms,
    reset,
    update(e, dt, t, run) {
      const { state, move } = e, k = Math.min(1, t / Math.max(1, e.stateTicks));
      let power = .37, wake = 1, glow = .55, hit = 0, extinguish = 20, cracks = 1;
      let active = 'RightHand';
      if (state === 'wake') {
        if (k < .61) pose(kneel, brace, smoothstep(.28, .56, k));
        else pose(brace, stand, smoothstep(.61, .94, k));
        legs.visible = k > .29;
        wake = smoothstep(.16, .65, k);
        power = smoothstep(.03, .34, k) * (.45 + .38 * Math.sin(k * Math.PI));
        glow = smoothstep(.12, .32, k) * 1.3;
        cracks = wake;
        group.rotation.y = guardian.yaw + Math.atan2(Math.sin(group.rotation.y - guardian.yaw), Math.cos(group.rotation.y - guardian.yaw)) * smoothstep(.48, 1, k);
        group.updateMatrixWorld(true);
        if (dt > 0 && k > .30 && wakeBits === 0) {
          for (const key of ['LeftShoulder', 'RightShoulder', 'LeftLeg']) chips(bones[key].getWorldPosition(at), 8);
          wakeBits = 1;
        }
        if (dt > 0 && k > .56 && wakeBits === 1) {
          chips(bones.RightHand.getWorldPosition(at), 9);
          effects?.dust(at.x, guardian.y + .4, at.z, 22, 4, .7);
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
          if (progress < .80) pose(stand, wind, smoothstep(0, .48, progress));
          else pose(wind, contact, smoothstep(.80, 1, progress));
          hit = .6 + 1.3 * smoothstep(0, .7, progress);
        } else {
          const settling = state === 'tired' ? smoothstep(8, 52, t) : 0;
          pose(contact, stand, settling);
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
          pose(stand, bowed, smoothstep(0, 46, t));
          legs.visible = t < 46;
          power = .23 + Math.sin(t * .13) * .1;
          glow = .30;
        } else {
          const ending = state === 'dead' ? 1 : smoothstep(.42, .95, k);
          pose(bowed, ruin, ending);
          power = .48 * (1 - ending);
          glow = .48 * (1 - smoothstep(.43, .51, k));
          extinguish = 20 * (1 - ending);
        }
      } else {
        pose(stand);
        legs.visible = true;
      }
      group.updateMatrixWorld(true);
      bones.Head.getWorldPosition(brow);
      // A brow lies just above and in front of the head joint, towards the hero.
      brow.y += .48 * guardian.size;
      brow.x += Math.sin(group.rotation.y) * .66 * guardian.size;
      brow.z += Math.cos(group.rotation.y) * .66 * guardian.size;
      bones[active].getWorldPosition(limb);
      uniforms.uBrow.value.set(brow.x, brow.y, brow.z, state === 'dead' ? 0 : glow * power * 2.1);
      uniforms.uLimb.value.set(limb.x, limb.y, limb.z, hit);
      uniforms.uGuardian.value.set(power, wake, extinguish, cracks);

      lightHammer.visible = state === 'finish' && k > .12 && k < .56;
      if (lightHammer.visible) {
        const fly = smoothstep(.12, .46, k);
        from.set(run.hero.x, run.hero.y + 3, run.hero.z);
        lightHammer.position.lerpVectors(from, brow, fly);
        lightHammer.position.y += Math.sin(fly * Math.PI) * 3 + .35;
        lightHammer.scale.setScalar(1 - smoothstep(.48, .56, k));
        if (weapon) {
          at.copy(brow).sub(from).normalize();
          lightHammer.quaternion.setFromUnitVectors(weapon.axis, at);
          lightHammer.position.sub(at.copy(weapon.head).multiplyScalar(lightHammer.scale.x).applyQuaternion(lightHammer.quaternion));
        }
        if (dt > 0 && !finishBits && k >= .44) {
          finishBits = true;
          effects?.sparks(brow.x, brow.y, brow.z, 30, GOLD, 8);
          effects?.bits.add('star', brow.x, brow.y, brow.z, { size: 3.9, life: .23, color: GOLD });
          chips(brow, 11);
        }
      }
    }
  };
}
