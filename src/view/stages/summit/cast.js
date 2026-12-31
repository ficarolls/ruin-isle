import * as THREE from 'three';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import { lightCamp } from './camp.js';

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
    // Held poses get bounds of their own. Moving fighters can swing a
    // weapon or a claw well beyond the first frame's bounds.
    if (o.isSkinnedMesh) {
      o.frustumCulled = name !== 'keeper' && name !== 'shadow';
      o.boundingSphere = null;
    }
    // The file can also supply the playable body. Its materials get replaced on that path.
    o.material = o.material.clone();
    // The boss files use COLOR_0 for effects masks, not an albedo.
    if (name === 'shadow' || name === 'antler' && o.material.map) o.material.vertexColors = false;
    if (name === 'antler' && o.material.name === 'Props') {
      // Healed forest pose: positive pieces are sick roots, negatives
      // are their clean stumps. Leave the shared forest skin untouched.
      const { index, attributes } = o.geometry, kept = [];
      for (let i = 0; i < index.count; i += 3) {
        const part = Math.round(attributes._piece.getX(index.getX(i)));
        if (part >= 1 && part <= 3) continue;
        kept.push(index.getX(i), index.getX(i + 1), index.getX(i + 2));
      }
      o.geometry = o.geometry.clone();
      o.geometry.setIndex(kept);
    }
    o.receiveShadow = true;
    if (o.name === 'Cape') {
      o.material.side = THREE.DoubleSide;
      if (name === 'keeper') o.material.color.setHex(0xc34452);
    }
  });
  const mixer = new THREE.AnimationMixer(model);
  let current;
  // Seek from the sim's phase. Pausing, hit-stop and an asset arriving
  // mid-attack must not introduce a second clock for an impact.
  function pose(name, fraction) {
    const take = file.animations.find(c => c.name === name);
    if (!take) return;
    if (current?.getClip() !== take) {
      current?.stop();
      current = mixer.clipAction(take).reset().play();
      current.paused = true;
    }
    current.time = take.duration * Math.max(0, Math.min(.9999, fraction));
    mixer.update(0);
  }
  pose(clip, moment);
  group.updateMatrixWorld(true);
  group.name = 'Summit ' + name;
  return { group, model, bones, pose };
}

const point = bone => bone.getWorldPosition(new THREE.Vector3());

// Both shoulder rolls are painted onto the body, separate from Cape.
// Change only the material on this copy. The island and the fight share
// the original garment texture. Keep the gold clasp and the skin.
export function wrapOf(group, worn, moving = false) {
  const cloak = group.getObjectByName('Cape');
  const bare = { value: !worn }, rim = { value: 0 };
  group.traverse(o => {
    if (!o.isMesh || o === cloak) return;
    const boy = !!o.geometry.attributes._mantle;
    if (!boy && !o.name.startsWith('KeeperBody')) return;
    const key = boy ? 'summit-mantle' : 'summit-collar';
    o.material.customProgramCacheKey = () => moving ? key + '-moving' : key;
    o.material.onBeforeCompile = shader => {
      shader.uniforms.bare = bare;
      if (moving) shader.uniforms.uReturnLight = rim;
      if (boy) shader.vertexShader = 'attribute float _mantle; varying float collar;\n' +
        shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\ncollar = _mantle;');
      // Keeper's cloth mask matches the bare shoulders in hero.js.
      const mask = boy ? 'collar' : 'smoothstep(.38,.5,c.r)*(1.-smoothstep(.16,.26,c.g))*(1.-smoothstep(.18,.30,c.b))';
      const uniform = moving ? 'uniform float bare, uReturnLight;' : 'uniform bool bare;';
      shader.fragmentShader = (boy ? 'varying float collar;\n' : '') + uniform + '\n' +
        shader.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
          ${moving ? '' : 'if (bare)'} {
            vec3 c = diffuseColor.rgb;
            ${boy ? `float wool = clamp(dot(c, vec3(.30,.59,.11)) / .36, .35, 1.6);
              diffuseColor.rgb = mix(c, vec3(.40,.45,.34) * wool, collar);` :
              `diffuseColor.rgb = mix(c, vec3(.17,.14,.18)*(.6+dot(c,vec3(.5,.3,.2))), ${mask});`}
            ${moving ? 'diffuseColor.rgb = mix(c, diffuseColor.rgb, bare);' : ''}
          }`);
      if (moving) shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>', `
        float profileLight = pow(1.-clamp(abs(dot(normal,normalize(vViewPosition))),0.,1.),2.);
        float litSlope = max(0.,dot(normal,normalize(vec3(-.48,.78,.34))));
        outgoingLight += uReturnLight * (.11 * diffuseColor.rgb * litSlope
          + vec3(.086,.043,.021) * profileLight * (.25+.75*litSlope));
        #include <opaque_fragment>`);
    };
  });
  function wear(on, elapsed) {
    // During the handover only the travelling panel is visible. Fade
    // the painted rolls at the two shoulders as its clasp passes them.
    const passing = moving && elapsed != null;
    rim.value = passing ? 1 : 0;
    bare.value = passing ? (worn ? THREE.MathUtils.smoothstep(elapsed, 9, 31) :
      1 - THREE.MathUtils.smoothstep(elapsed, 81, 107)) : moving ? Number(!on) : !on;
    if (cloak) cloak.visible = !passing && on;
  }
  wear(worn);
  return wear;
}

// On the last step the cloth can finally pool on the floor. Anchor both
// garments to the posed necks, in each figure's local frame.
export function dressAtDawn(teacher, boy) {
  function neck(group) {
    let joint;
    group.traverse(o => { if (o.isBone && /Neck$/.test(o.name)) joint = o; });
    return joint ? group.worldToLocal(point(joint)) : new THREE.Vector3(0, .86, 0);
  }
  const n = neck(boy);
  const wool = new THREE.MeshStandardMaterial({ color: 0x15a8ae, roughness: 1 });
  const scarf = new THREE.Mesh(new THREE.TorusGeometry(.162, .055, 8, 22), wool);
  scarf.position.copy(n);
  scarf.rotation.set(Math.PI / 2 + .09, -.17, 0);
  const end = new THREE.Mesh(new THREE.BoxGeometry(.132, .32, .047), wool);
  end.position.set(n.x + .089, n.y - .142, n.z - .172);
  end.rotation.set(.14, -.2, .14);
  boy.add(scarf, end);

  const clasp = neck(teacher);
  const old = teacher.getObjectByName('Cape');
  if (old) old.visible = false;
  const positions = [], colors = [], faces = [];
  // Distance down the back, half-width, sweep, and colour at each fold.
  const folds = [[0, .18, .08], [.1, .315, .22], [.25, .36, .31], [.56, .375, .39],
    [.84, .43, .49], [.957, .46, .58], [.98, .48, .65], [1, .5, .72]];
  const sections = 28;
  for (const [j, [drop, width, back]] of folds.entries()) {
    for (let i = 0; i <= sections; i++) {
      const u = 2 * i / sections - 1, ripple = Math.sin(u * 12 + drop);
      const below = j === 5 || j === 6 ? .044 * Math.cos(u * 3 * Math.PI) : 0;
      const y = Math.max(.014, (clasp.y + .035) * (1 - drop) + below);
      positions.push(clasp.x + u * width + .026 * drop, y + .013 * (1 + ripple),
        clasp.z - back - .046 * ripple + .17 * u * u);
      const color = new THREE.Color(j === 5 || j === 6 ? 0xfbb34c : 0xbb283c);
      colors.push(...color.multiplyScalar(.83 + .17 * ripple).toArray());
      const k = positions.length / 3 - 1, a = k - sections - 1;
      if (i && j) faces.push(a - 1, a, k, a - 1, k, k - 1);
    }
  }
  const fabric = new THREE.BufferGeometry();
  fabric.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  fabric.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  fabric.setIndex(faces);
  fabric.computeVertexNormals();
  const cape = new THREE.Mesh(fabric, new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide }));
  cape.name = 'Cape';
  teacher.add(cape);
}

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

// Two held arm poses on the same skeleton. Calculate in the actor's own
// frame, before the actor is placed on the line between the two feet.
export function giving(file) {
  const { group, bones } = cast(file, 'hero');
  const arms = [];
  for (const [side, sign] of [['Left', 1], ['Right', -1]]) {
    const arm = bones[side + 'Arm'], elbow = bones[side + 'ForeArm'], hand = bones[side + 'Hand'];
    if (!arm || !elbow || !hand) continue;
    aim(arm, elbow, sign * .22, -1, .24);
    aim(elbow, hand, -sign * .2, -.6, 1);
    const low = [arm.quaternion.clone(), elbow.quaternion.clone()];
    aim(arm, elbow, sign * .27, -.32, 1);
    aim(elbow, hand, -sign * .2, .55, 1);
    for (const [i, joint] of [arm, elbow].entries()) arms.push({ joint, from: low[i], to: joint.quaternion.clone() });
  }
  group.rotation.y = 1.34;
  const wear = wrapOf(group, true, true);
  return { group, pose(lift, worn, elapsed) {
    for (const { joint, from, to } of arms) joint.quaternion.slerpQuaternions(from, to, lift);
    wear(worn, elapsed);
  } };
}

export function resting(file, name, { facing = 0, glance = 0, kneel = false, support = false, dining = false } = {}) {
  const { group, bones, model } = cast(file, name);
  const { Hips, Spine, Head, Neck } = bones;
  if (Hips && Spine) {
    aim(Hips, Spine, 0, 1, kneel ? .28 : support ? -.15 : dining ? .14 : .08);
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
    if (!dining) model.position.y -= kneel && Number.isFinite(ankle) ? ankle - .085 : Math.min(seat, ankle - .07);
    if (dining) {
      // On a low stool, bend at the hip and knee instead of stretching the
      // shin. Keep both of Mirel's knees together inside the single skirt.
      const skirt=name==='mirel';
      // A taller seat lets the hem hang past the knee without folding
      // the long skirt back onto the thigh. Feet still aim at the same floor.
      model.position.y += (skirt ? .31 : .13) + model.scale.y * .105 - point(Hips).y;
      group.updateMatrixWorld(true);
      for (const [side,sign] of [['Left',1],['Right',-1]]) {
        const hip=bones[side+'UpLeg'], knee=bones[side+'Leg'], heel=bones[side+'Foot'];
        if (!hip || !knee || !heel) continue;
        const upper=point(hip).distanceTo(point(knee)), lower=point(knee).distanceTo(point(heel));
        if (!upper || !lower) continue;
        const rise=skirt ? -.36 : sign>0 ? .22 : .13;
        const spread=sign*(skirt ? .025 : .17);
        aim(hip,knee,spread,rise,1);
        const drop=THREE.MathUtils.clamp((point(knee).y-.045*model.scale.y)/lower,.08,.94);
        const reach=Math.sqrt(1-drop*drop);
        aim(knee,heel,Math.sin(spread)*reach,-drop,Math.cos(spread)*reach);
        aim(heel,bones[side+'ToeBase'],spread,-.19,1);
      }
    }
  }
  group.rotation.y = facing;
  return group;
}

// The same outcrop supports the seated Watcher in the wide and narrow views.
export const lookout = { x: -12.15, z: 82.25 };

// Small offsets from the conversation points. Keep Pip on the left of
// the flame even when looking over Tavi's right shoulder.
const places = {
  odd: [-6.54, 97.28, -.10], pip: [-5.14, 96.53, -.10],
  dorn: [-3.40, 96.36, -.05], mirel: [-2.13, 96.88, .12]
};

export function camp(temple, files, seats) {
  const group = new THREE.Group();
  temple.add(group);
  const boy = resting(files.hero, 'hero', { support: true, glance: -.3 });
  boy.visible = false;
  group.add(boy);
  const folk = seats.map(({ name }) => {
    const key = name === 'odd' ? 'granny' : name;
    const [x, z, glance] = places[name];
    const figure = resting(files[key], key, { facing: .74 * Math.atan2(-4 - x, 98 - z), glance, dining: key === 'mirel' });
    figure.position.set(x, 0, z);
    group.add(figure);
    return figure;
  });
  const nib = cast(files.nib, 'nib', 'Idle', .30).group;
  nib.position.set(-2.90, 0, 99.60);
  nib.rotation.y = -.78;
  const watcher = cast(files.watcher, 'watcher', 'Sitting', .6).group;
  watcher.position.set(lookout.x, 0, lookout.z);
  watcher.rotation.y = .46;
  watcher.scale.setScalar(1.36);
  group.add(nib, watcher);
  const light = lightCamp(group, boy, folk, nib, watcher);
  return (run, seated) => {
    boy.visible = seated;
    if (seated) {
      const { x, z } = run.hero;
      boy.position.set(x, 0, z);
      boy.rotation.y = Math.atan2(-4 - x, 98 - z);
    }
    const busy = run.story.assists ?? {};
    nib.visible = run.friends.nib !== 'gone' && !busy.door && !busy.nib;
    watcher.visible = !busy.watcher;
    folk.forEach((m, i) => {
      const name = seats[i].name;
      m.visible = run.friends[name] === 'helped' && !busy[name];
    });
    light(run);
  };
}

// Only a player who stops on the near side of the fire sees this view.
// A turn cancels it for this stop. A step, attack or jump releases it at once.
export function campShot() {
  let since = null, turns;
  return (run, rig) => {
    const h = run?.hero;
    if (!run || run.stepName !== 'camp' || h.air || h.ramp || h.state !== 'move' ||
        h.z < 99.35 || h.z > 101 || h.x < -6 || h.x > -4.45) {
      since = null;
      return false;
    }
    if (since === null) { since = run.tick; turns = rig.turns; }
    if (rig.turns !== turns || run.tick - since < 45) return false;
    const { shot, camera } = rig, portrait = camera.aspect < 1;
    if (portrait) {
      const eyeZ = Math.max(105.36, h.z + 5.26);
      shot.at.set(-3.2, 4.15, eyeZ);
      shot.to.set(-5.05, 3.28, eyeZ - 10);
      shot.lens = 83;
    } else {
      const eyeZ = Math.max(104.35, h.z + 4.28 + .31 * Math.max(0, h.x + 5.4));
      shot.at.set(-2.55, 2.84, eyeZ);
      shot.to.set(-5.16, 1.54, eyeZ - 10);
      shot.lens = 53;
    }
    shot.on = 1;
    shot.free = true;
    return true;
  };
}
