import * as THREE from 'three';
import { clone } from 'three/addons/utils/SkeletonUtils.js';

// A held pose owns its skeleton. Do not turn the bones of a villager who still
// lives on the island or of the playable Keeper who appears in a memory.
export function cast(file, name, clip = 'Idle', moment = .25) {
  const group = new THREE.Group(), model = clone(file.scene);
  const height = name === 'hero' ? 1.65 : name === 'shadow' ? 1 :
    model.userData[name]?.tall ?? model.userData.keeper?.height ?? 1;
  const bones = {};
  model.rotation.y = -Math.PI / 2;
  model.scale.setScalar(height);
  group.add(model);
  model.traverse(o => {
    if (o.isBone) bones[o.name.replace(/^mixamorig:?/, '')] = o;
    if (!o.isMesh) return;
    if (/^(Keeper(Hammer|Spear|Blade|Sword)|OrrinSword|Watcher(Column|Stumps|Dome))/.test(o.name)) o.visible = false;
    // Unlike a moving fighter, this clone holds one pose. Let three compute
    // its own bounds on the first draw, including when we look back.
    if (o.isSkinnedMesh) {
      o.frustumCulled = true;
      o.boundingSphere = null;
    }
    // The file can also supply the playable body. Its materials get replaced on that path.
    o.material = o.material.clone();
    // Shadow stores the order in which its stones fall apart here.
    if (name === 'shadow') o.material.vertexColors = false;
    o.receiveShadow = true;
    if (o.name === 'Cape') {
      o.material.side = THREE.DoubleSide;
      if (name === 'keeper') o.material.color.setHex(0xc34452);
    }
  });
  const action = file.animations.find(c => c.name === clip);
  if (action) {
    const mixer = new THREE.AnimationMixer(model);
    mixer.clipAction(action).play();
    mixer.setTime(action.duration * moment);
  }
  group.updateMatrixWorld(true);
  group.name = 'Summit ' + name;
  return { group, model, bones };
}

const point = bone => bone.getWorldPosition(new THREE.Vector3());

// Aim each joint in the seated figure's frame before the figure is placed.
// The hip, knee and ankle keep the lengths of this person's own legs.
function aim(bone, child, x, y, z) {
  if (!bone || !child) return;
  const from = point(child).sub(point(bone)).normalize();
  const delta = new THREE.Quaternion().setFromUnitVectors(from, new THREE.Vector3(x, y, z).normalize());
  const parent = bone.parent.getWorldQuaternion(new THREE.Quaternion());
  bone.quaternion.premultiply(parent.clone().invert().multiply(delta).multiply(parent));
  bone.updateMatrixWorld(true);
}

export function resting(file, name, { facing = 0, glance = 0, kneel = false, support = false } = {}) {
  const { group, bones, model } = cast(file, name);
  const { Hips, Spine, Head, Neck } = bones;
  if (Hips && Spine) {
    aim(Hips, Spine, 0, 1, kneel ? .28 : support ? -.15 : .08);
    for (const [side, sign] of [['Left', 1], ['Right', -1]]) {
      const joint = suffix => bones[side + suffix];
      const thigh = joint('UpLeg'), knee = joint('Leg'), foot = joint('Foot');
      const low = kneel && sign < 0;
      aim(thigh, knee, sign * .28, low ? -1 : kneel ? -.08 : sign > 0 ? .56 : .24, low ? .2 : 1);
      aim(knee, foot, sign * .11, low ? -.05 : kneel ? -1 : -.67, low ? -1 : kneel ? .09 : .77);
      aim(foot, joint('ToeBase'), 0, -.22, 1);
      const brace = support && sign < 0;
      aim(joint('Arm'), joint('ForeArm'), sign * .29, -1, brace ? -.4 : .57);
      aim(joint('ForeArm'), joint('Hand'), sign * (brace ? .13 : -.31), brace ? -1 : -.36, brace ? -.35 : 1);
    }
    if (Neck && Head) {
      aim(Neck, Head, 0, 1, kneel ? .58 : -.08);
      Head.rotateY(glance);
    }
    const ankle = Math.min(...[bones.LeftFoot, bones.RightFoot].filter(Boolean).map(bone => point(bone).y));
    const seat = point(Hips).y - model.scale.y * .12;
    model.position.y -= kneel && Number.isFinite(ankle) ? ankle - .085 : Math.min(seat, ankle - .07);
  }
  group.rotation.y = facing;
  return group;
}

export function camp(temple, files, seats) {
  const group = new THREE.Group();
  temple.add(group);
  const folk = seats.map(({ name, x, z }) => {
    const key = name === 'odd' ? 'granny' : name;
    const figure = resting(files[key], key, { facing: Math.atan2(-4 - x, 98 - z) });
    // Curve round the fire, within a step of the conversation points.
    figure.position.set(x, 0, z + .1 * (x + 4) ** 2);
    group.add(figure);
    return figure;
  });
  const nib = cast(files.nib, 'nib', 'Peek').group;
  nib.position.set(-2.53, 0, 98.76);
  nib.rotation.y = -1.91;
  const watcher = cast(files.watcher, 'watcher', 'Sitting', .6).group;
  watcher.position.set(-15, 0, 93);
  watcher.rotation.y = .94;
  const spur = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 1),
    new THREE.MeshStandardMaterial({ color: 0x726882 }));
  spur.scale.set(5.7, 10.2, 5.6);
  spur.position.set(-15, -10, 93);
  group.add(nib, watcher, spur);
  const ring = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(.18),
    new THREE.MeshStandardMaterial({ color: 0x89798e }), 10);
  for (let i = 0; i < 10; i++) {
    const a = i * Math.PI / 5;
    ring.setMatrixAt(i, new THREE.Matrix4().makeTranslation(-4 + .47 * Math.sin(a), .075, 98 + .47 * Math.cos(a)));
  }
  group.add(ring);
  for (const side of [-1, 0, 1]) {
    const flame = new THREE.Mesh(new THREE.ConeGeometry(.21, side ? .68 : 1.13, 7),
      new THREE.MeshBasicMaterial({ color: side ? 0xf57935 : 0xffd471 }));
    flame.position.set(-4 + .17 * side, side ? .34 : .56, 98 + .12 * Math.abs(side));
    flame.rotation.z = -.23 * side;
    group.add(flame);
  }
  return run => {
    nib.visible = run.friends.nib !== 'gone';
    folk.forEach((m, i) => { m.visible = run.friends[seats[i].name] === 'helped'; });
  };
}
