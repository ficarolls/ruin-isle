// The real island keeps updating behind the dinner shot.
import * as THREE from 'three';
import { TINT } from '../isle/hearth/blocks.js';
import { SQUARE, PAVING } from '../../../levels/isle/hearth/village.js';
import { backcloth, boards, setting } from './evening-set.js';
import { cast, resting, wrapOf, dressAtDawn } from './cast.js';
import { cues, ending, vista } from './closing.js';
import { landing } from './plain-landing.js';
import { chairs, dinnerCamera } from './chairs.js';

const { PI, sin } = Math;
const { x: X, z: Z } = SQUARE, Y = PAVING.steps.at(-1).y + .012;
const at = (parent, object, x, y, z) => {
  object.position.set(x, y, z);
  parent.add(object);
  return object;
};
function joint(group, suffix) {
  let bone;
  group.traverse(o => { if (o.isBone && o.name.endsWith(suffix)) bone = o; });
  return bone;
}
function gaze(group) {
  const bone = joint(group, 'Head'), base = bone?.quaternion.clone();
  const local = new THREE.Quaternion(), turn = new THREE.Quaternion(), actor = new THREE.Quaternion();
  const rotation = new THREE.Euler(0, 0, 0, 'YXZ');
  return (yaw, nod) => {
    if (!bone) return;
    bone.quaternion.copy(base);
    // Mixamo's head axes differ between rigs. Turn in the sitting
    // actor's frame, around the neck, without tilting the whole torso.
    bone.parent.getWorldQuaternion(local).invert().multiply(group.getWorldQuaternion(actor));
    turn.setFromEuler(rotation.set(nod, yaw, 0, 'YXZ'));
    bone.quaternion.premultiply(turn.premultiply(local).multiply(local.invert()));
  };
}

// cast() owns the skeleton, transforms and materials. Give these posed
// copies a private attribute table too: makeHero adds attributes, joins
// the original skins and disposes the old geometries after stage.build.
// Only immutable attribute buffers (and the uploaded textures) are shared.
function protect(group) {
  group.traverse(o => {
    if (!o.isMesh) return;
    const source = o.geometry, own = new THREE.BufferGeometry();
    for (const [key, value] of Object.entries(source.attributes)) own.setAttribute(key, value);
    own.setIndex(source.index);
    for (const g of source.groups) own.addGroup(g.start, g.count, g.materialIndex);
    own.setDrawRange(source.drawRange.start, source.drawRange.count);
    own.morphAttributes = { ...source.morphAttributes };
    own.morphTargetsRelative = source.morphTargetsRelative;
    o.geometry = own;
  });
  return group;
}

// The existing plain square already has every house and paving stone.
// Reuse its vertex buffers even if the streaming stage hides the original.
// Its only standing figures are the plain cylinders tagged TINT.people.
function square(home) {
  const g = home.getObjectByName('plain-hearth').geometry;
  const material = new THREE.MeshStandardMaterial();
  material.customProgramCacheKey = () => 'evening-square';
  material.onBeforeCompile = shader => {
    shader.vertexShader = 'attribute vec3 _tint; varying vec3 wallTint;\n' +
      shader.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
        wallTint = _tint;
        if (distance(_tint, vec3(${TINT.people.join(',')})) < .0001) transformed = vec3(0.);`);
    shader.fragmentShader = 'varying vec3 wallTint;\n' +
      shader.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb *= wallTint;');
  };
  return new THREE.Mesh(g, material);
}

async function build(parent, home, files, seats, breathe) {
  const room = new THREE.Group(), dark = new THREE.Group();
  room.name = 'Evening square';
  dark.name = 'Last light';
  parent.add(room, dark);
  const wood = new THREE.MeshStandardMaterial({ color: 0x854030, roughness: .95 });
  const brass = new THREE.MeshStandardMaterial({ color: 0xe9ac51, roughness: .48 });
  const glaze = new THREE.MeshStandardMaterial({ color: 0x419695, roughness: .44 });
  const night = new THREE.MeshBasicMaterial({ color: 0x182443, side: THREE.BackSide, fog: false });
  const heart = new THREE.MeshBasicMaterial({ color: new THREE.Color(5, 3.1, 1.28) });
  const cylinder = new THREE.CylinderGeometry(1, 1, 1, 20);
  const bead = new THREE.IcosahedronGeometry(1, 1);
  const lip = new THREE.TorusGeometry(1, .12, 6, 18);
  function shape(root, geo, mat, x, y, z, w, h = w, d = w) {
    const o = at(root, new THREE.Mesh(geo, mat), x, y, z);
    o.scale.set(w, h, d);
    return o;
  }
  // The front row sits on the lowest step of the amphitheatre.
  if (files.hearth) backcloth(room, home, files.hearth, new THREE.Vector3(X, Y, Z));
  else at(room, square(home), -X, -Y, -Z);
  const warmth = at(parent, new THREE.PointLight(0xffc47b, 16, 8), -.21, 2.46, 5.67);
  const dusk = new THREE.HemisphereLight(0xadc9ff, 0x65527f, 1.28);
  parent.add(dusk);
  const table = at(room, new THREE.Mesh(boards(1), wood), 0, 0, 4.65);
  table.name = 'Supper table';
  const service = setting(room, wood, brass, seats.length + 2);
  const actors = new Map();
  for (const id of ['keeper', 'hero', ...seats.map(s => s.name)]) {
    await breathe();
    const key = id === 'odd' ? 'granny' : id;
    const actor = resting(files[key], key);
    if (id === 'keeper' || id === 'hero') protect(actor);
    actor.name = 'At table ' + id;
    room.add(actor);
    actors.set(id, actor);
  }
  const teacher = actors.get('keeper'), tavi = actors.get('hero');
  wrapOf(tavi, false);
  // Same settled garment and scarf as the dawn shot. Hide the baked Cape.
  dressAtDawn(teacher, tavi);
  const look = gaze(teacher), answer = gaze(tavi), ask = gaze(actors.get('pip'));
  const cup = new THREE.Group();
  cup.name = 'Halden cup';
  const hand = joint(teacher, 'RightHand');
  const grip = hand ? teacher.worldToLocal(hand.getWorldPosition(new THREE.Vector3())) :
    new THREE.Vector3(-.28, .49, .37);
  cup.position.copy(grip).add(new THREE.Vector3(-.108, .019, .029));
  teacher.add(cup);
  shape(cup, cylinder, glaze, 0, 0, 0, .093, .176);
  shape(cup, lip, brass, 0, .088, 0, .094).rotation.x = PI / 2;
  // The inner edge of the handle passes through the curled hand.
  shape(cup, lip, glaze, .115, -.015, -.008, .062, .069, .062).rotation.y = .25;

  // An insert of the same table. Only the empty shell and its hinge, no
  // Flick mesh, portrait or second flame anywhere in this isolated picture.
  shape(dark, new THREE.SphereGeometry(9, 16, 8), night, 0, 0, 0);
  at(dark, new THREE.Mesh(boards(4), wood), 0, -.327, 0);
  await breathe();
  const lamp = protect(cast(files.lantern, 'lantern', 'DoorOpen', .995).group);
  lamp.rotation.y = .32;
  // The source includes its actual .28 m height. Keep one physical size
  // on the tabletop and for the insert, and aim the eye at its doorway.
  lamp.scale.setScalar(1.38);
  lamp.traverse(o => {
    if (!o.isMesh) return;
    o.material.metalness = .28;
    o.material.roughness = .53;
  });
  const pane = lamp.getObjectByName('LanternPane');
  if (pane) pane.visible = false;
  // One physical lamp across the cut. The two shots cannot own copies.
  parent.add(lamp);
  const socket = lamp.getObjectByName('LanternSeat');
  const seed = socket ? parent.worldToLocal(socket.getWorldPosition(new THREE.Vector3())) :
    new THREE.Vector3(0, .24, 0);
  const spark = shape(dark, bead, heart, seed.x, seed.y, seed.z, .011);
  const glint = shape(dark, new THREE.PlaneGeometry(.145, .145),
    new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      uniforms: { heat: { value: 0 } },
      vertexShader: `varying vec2 delta;
        void main() {
          delta = uv * 2. - 1.;
          vec4 eye = modelViewMatrix * vec4(0., 0., 0., 1.);
          gl_Position = projectionMatrix * (eye + vec4(position.xy, 0., 0.));
        }`,
      fragmentShader: `varying vec2 delta;
        uniform float heat;
        void main() {
          float light = pow(max(0., 1. - length(delta)), 3.);
          gl_FragColor = vec4(1., .46, .08, light * heat);
        }`
    }), seed.x, seed.y, seed.z, 1);
  const ember = at(parent, new THREE.PointLight(0xffad3f, 0, .68), seed.x, seed.y, seed.z);
  const rim = at(parent, new THREE.DirectionalLight(0xb1cbff, 0), 2, 3, -2);
  parent.add(rim.target);
  let places;
  function seat(friends) {
    places = chairs(seats, friends);
    service.set(places);
    for (const actor of actors.values()) actor.visible = false;
    for (const [id, x, z] of places) {
      const actor = actors.get(id);
      actor.visible = true;
      actor.position.set(x, 0, z);
      actor.rotation.y = id === 'keeper' ? .39 : id === 'hero' ? -.39 :
        Math.atan2(-x, Math.max(.44, 5.65 - z));
    }
  }
  function compose(rig, age, plan, calm) {
    const { camera, shot } = rig, narrow = camera.aspect < 1;
    const t = calm ? 0 : age / 60, wave = sin(t * 4);
    room.visible = !plan.dark;
    dark.visible = plan.dark;
    rim.intensity = plan.dark ? 2.35 : 1.32;
    dusk.intensity = plan.dark ? 1.06 : 1.28;
    if (!plan.dark) {
      ember.intensity = 0;
      lamp.position.set(.02, .327, 4.84);
      look(.11 + plan.glance * .73, .066 + plan.glance * .065);
      answer(-.48 - plan.glance * .24, -.11 + plan.nod * .24);
      ask(-.18, .08 * (1 - plan.glance));
      warmth.position.set(-.21, 2.46, 5.67);
      warmth.intensity = 15.6 + .8 * wave;
      service.burn(places, t);
      const view = dinnerCamera(places, camera.aspect);
      shot.at.set(X + view.x + .09 * sin(t * .35), Y + view.y, Z + view.z);
      shot.to.set(X + view.x, Y + view.aim, Z + view.centre);
      shot.lens = view.lens;
    } else {
      warmth.position.set(.47, .64, .6);
      warmth.intensity = .9;
      lamp.position.set(0, 0, 0);
      spark.visible = glint.visible = plan.lit;
      const breath = calm ? 1 : 1 + .14 * sin(plan.since / 19);
      spark.scale.setScalar(.011 * breath * (1 - plan.dim));
      glint.material.uniforms.heat.value = .68 * breath * (1 - plan.dim);
      ember.intensity = plan.lit ? .045 * breath * (1 - plan.dim) : 0;
      // On a restored last answer the original 720 ticks still run.
      // Drift out to reveal the table rim, without replaying the gathering.
      const drift = calm ? 0 : THREE.MathUtils.smoothstep(plan.since, 96, 670);
      shot.at.set(X + .14 + .15 * drift, Y + .31 + .095 * drift, Z + (narrow ? 1.02 : .96) + .31 * drift);
      shot.to.set(X, Y + .16, Z);
      shot.lens = narrow ? 52 : 44;
    }
    shot.on = 1;
    shot.free = true;
  }
  return { seat, compose };
}

export async function hearthShot(root, home, files, seats, breathe) {
  const group = at(root, new THREE.Group(), X, Y, Z);
  group.name = 'Summit epilogue';
  group.visible = false;
  const dialogue = cues(), support = landing(home);
  // All poses and the empty lantern are complete while the source GLBs
  // are clean. Hidden children participate in the normal stage warm-up.
  const shot = await build(group, home, files, seats, breathe);
  let rig, last;
  function reset() {
    dialogue.reset();
    support?.reset();
    if (rig) { rig.shot.free = false; rig.shot.on = 0; home.visible = true; }
    group.visible = false;
    rig = last = null;
  }
  return {
    group, reset, spoken: dialogue.spoken,
    frame(run, cameraRig, calm) {
      const p = ending(run);
      if (!p) {
        if (rig) {
          // Credits and the meadow share one island stage. Cut its follow
          // pivot to the new fire before the first playable camera update.
          const returned = last.step === 'credits' && run.level === 'isle' &&
            run.part === 'meadow' && run.stepName === 'free';
          reset();
          if (returned) cameraRig.reset(run.hero);
        }
        support?.frame(run, null);
        return false;
      }
      support?.frame(run, p);
      const age = p.story.age ?? 0;
      rig = cameraRig;
      group.visible = p.step === 'epilogue';
      home.visible = !group.visible;
      if (group.visible) {
        if (last !== p) shot.seat(run.friends);
        shot.compose(rig, age, dialogue.frame(age), calm);
      } else vista(rig, age, calm);
      last = p;
      return true;
    },
    // view.dispose walks the stage root, including hidden meshes, before
    // stage.dispose. Never detach or dispose shared buffers early on Skip.
    dispose() { reset(); group.removeFromParent(); },
    get active() { return !!rig; }
  };
}
