// The real island keeps updating behind the dinner shot.
import * as THREE from 'three';
import { TINT } from '../isle/hearth/blocks.js';
import { SQUARE, PAVING, HOUSES } from '../../../levels/isle/hearth/village.js';
import { GROUND } from '../../../levels/isle/hearth/base.js';
import { cast, resting, wrapOf, dressAtDawn } from './cast.js';
import { cues, ending, vista } from './closing.js';
import { chairs, dinnerCamera } from './chairs.js';

const { PI, sin } = Math;
const { x: X, z: Z } = SQUARE, Y = PAVING.y + .018;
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
  return (yaw, nod) => {
    if (!bone) return;
    bone.quaternion.copy(base);
    bone.rotateY(yaw);
    bone.rotateX(nod);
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
  const night = new THREE.MeshBasicMaterial({ color: 0x09081b, side: THREE.BackSide, fog: false });
  const amber = new THREE.MeshBasicMaterial({ color: 0xffcc65 });
  const heart = new THREE.MeshBasicMaterial({ color: 0xfff9ca });
  const cylinder = new THREE.CylinderGeometry(1, 1, 1, 20);
  const bead = new THREE.IcosahedronGeometry(1, 1);
  const plank = new THREE.BoxGeometry();
  const lip = new THREE.TorusGeometry(1, .12, 6, 18);
  function shape(root, geo, mat, x, y, z, w, h = w, d = w) {
    const o = at(root, new THREE.Mesh(geo, mat), x, y, z);
    o.scale.set(w, h, d);
    return o;
  }
  function dome(group) {
    shape(group, new THREE.SphereGeometry(42, 24, 12), night, 0, 0, 0);
  }
  // Same square, fire ring, frontages and tower as the real village.
  // The streamed people and the three default stone figures never share this shot.
  dome(room);
  at(room, square(home), -X, -Y, -Z);
  for (const h of HOUSES) {
    const face = at(room, new THREE.Group(), h.x - X, GROUND + h.plinth - Y, h.z - Z);
    face.rotation.y = h.yaw;
    for (const side of [-1, 1]) shape(face, plank, amber, side * h.w * .29, 1.63, h.d / 2 + .06, .72, .96, .08);
  }
  // The warm-up draws the hidden parents of each mesh. Both inserts and
  // the lantern must have the same light counts then and during play.
  const warmth = at(parent, new THREE.PointLight(0xff9947, 27, 10), -.68, 2.29, 5.2);
  const dusk = new THREE.HemisphereLight(0xffdfc6, 0x785879, 1.35);
  parent.add(dusk);
  function flame(root, x, y, z, scale) {
    const body = at(root, new THREE.Group(), x, y, z);
    shape(body, bead, amber, 0, .09, 0, .067, .105, .065);
    const tip = shape(body, new THREE.ConeGeometry(.057, .167, 7), amber, .018, .22, 0, 1);
    tip.rotation.z = -.25;
    shape(body, bead, heart, .008, .063, .029, .038, .063, .039);
    body.scale.setScalar(scale);
    return body;
  }
  const hearth = flame(room, 0, .41, 0, 5.6);
  // Low table. A shared rail under the individual bowls, below the chins.
  const table = at(room, new THREE.Group(), 0, 0, 4.65);
  for (let i = -1; i <= 1; i++) shape(table, plank, wood, 0, .285, i * .258, 2.47, .083, .25);
  for (const x of [-.95, .95]) shape(table, plank, wood, x, .125, 0, .126, .25, .66);
  const actors = new Map(), lights = new Map();
  for (const id of ['keeper', 'hero', ...seats.map(s => s.name)]) {
    await breathe();
    const key = id === 'odd' ? 'granny' : id;
    const actor = resting(files[key], key);
    if (id === 'keeper' || id === 'hero') protect(actor);
    actor.name = 'At table ' + id;
    room.add(actor);
    actors.set(id, actor);
    const bowl = new THREE.Group();
    bowl.name = 'Own fire ' + id;
    room.add(bowl);
    const guest = id !== 'hero' && id !== 'keeper';
    if (guest) shape(bowl, cylinder, wood, 0, -.15, 0, .15, .30);
    shape(bowl, cylinder, brass, 0, .034, 0, .115, .068);
    shape(bowl, lip, brass, 0, .07, 0, .11).rotation.x = PI / 2;
    const wick = flame(bowl, 0, .074, 0, .85);
    wick.name = 'Wick ' + id;
    lights.set(id, { bowl, wick });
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
  cup.position.copy(grip).add(new THREE.Vector3(-.106, .054, .055));
  teacher.add(cup);
  shape(cup, cylinder, glaze, 0, 0, 0, .093, .176);
  shape(cup, lip, brass, 0, .088, 0, .094).rotation.x = PI / 2;
  shape(cup, lip, glaze, .1, -.005, 0, .052, .062, .052);

  // An insert of the same table. Only the empty shell and its hinge, no
  // Flick mesh, portrait or second flame anywhere in this isolated picture.
  dome(dark);
  for (let j = -4; j <= 4; j++) shape(dark, plank, wood, 0, -.05, .258 * j, 2.47, .1, .25);
  await breathe();
  const lamp = protect(cast(files.lantern, 'lantern', 'DoorOpen', .995).group);
  lamp.rotation.y = .32;
  lamp.scale.setScalar(.67);
  const pane = lamp.getObjectByName('LanternPane');
  if (pane) pane.visible = false;
  // One physical lamp across the cut. The two shots cannot own copies.
  parent.add(lamp);
  const socket = lamp.getObjectByName('LanternSeat');
  const seed = socket ? parent.worldToLocal(socket.getWorldPosition(new THREE.Vector3())) :
    new THREE.Vector3(0, .24, 0);
  const spark = shape(dark, bead, heart, seed.x, seed.y, seed.z, .009);
  const ember = at(parent, new THREE.PointLight(0xffad3f, 0, .68), seed.x, seed.y, seed.z);
  const rim = at(parent, new THREE.DirectionalLight(0xb1cbff, 0), 2, 3, -2);
  parent.add(rim.target);
  let places;
  function seat(friends) {
    places = chairs(seats, friends);
    for (const [id, actor] of actors) actor.visible = lights.get(id).bowl.visible = false;
    for (const [id, x, z, bx, bz] of places) {
      const actor = actors.get(id), { bowl } = lights.get(id);
      actor.visible = bowl.visible = true;
      actor.position.set(x, 0, z);
      actor.rotation.y = Math.atan2(-.54 * x, 5.2 - z);
      bowl.position.set(bx, Math.abs(x) > 1 ? .30 : .327, bz);
    }
  }
  function compose(rig, age, plan, calm) {
    const { camera, shot } = rig, narrow = camera.aspect < 1;
    const t = calm ? 0 : age / 60, wave = sin(t * 4);
    room.visible = !plan.dark;
    dark.visible = plan.dark;
    rim.intensity = plan.dark ? .81 : 0;
    dusk.intensity = plan.dark ? .36 : 1.35;
    dusk.color.setHex(plan.dark ? 0xc6cbff : 0xffdfc6);
    if (!plan.dark) {
      ember.intensity = 0;
      lamp.position.set(.92, .327, 4.79);
      lamp.scale.setScalar(.36);
      look(plan.glance * .48, .055);
      answer(-.19, plan.nod * .17);
      ask(-.13, .08 * (1 - plan.glance));
      warmth.intensity = 27 + 1.2 * wave;
      hearth.rotation.z = wave * .073;
      for (const [i, [id]] of places.entries()) {
        const w = lights.get(id).wick;
        w.rotation.z = sin(t * 5 + i) * .16;
        w.scale.y = .89 + .1 * sin(t * 9 + i);
      }
      const view = dinnerCamera(places, camera.aspect);
      shot.at.set(X + view.x + .09 * sin(t * .35), Y + view.y, Z + view.z);
      shot.to.set(X + view.x, Y + .63, Z + 4);
      shot.lens = view.lens;
    } else {
      warmth.intensity = 0;
      lamp.position.set(0, 0, 0);
      lamp.scale.setScalar(.67);
      spark.visible = plan.lit;
      const breath = calm ? 1 : 1 + .14 * sin(plan.since / 19);
      spark.scale.setScalar(.009 * breath * (1 - plan.dim));
      ember.intensity = plan.lit ? .012 * breath * (1 - plan.dim) : 0;
      // On a restored last answer the original 720 ticks still run.
      // Drift out to reveal the table rim, without replaying the gathering.
      const drift = calm ? 0 : THREE.MathUtils.smoothstep(plan.since, 96, 670);
      shot.at.set(X + .12 + .25 * drift, Y + .39 + .16 * drift, Z + (narrow ? 1.54 : 1.21) + .43 * drift);
      shot.to.set(X, Y + .28, Z);
      shot.lens = narrow ? 52 : 44;
    }
    shot.on = 1;
    shot.free = true;
  }
  return { seat, compose };
}

export async function hearthShot(root, home, files, fireAt, seats, breathe) {
  const group = at(root, new THREE.Group(), X, Y, Z);
  group.name = 'Summit epilogue';
  group.visible = false;
  const dialogue = cues();
  // All poses and the empty lantern are complete while the source GLBs
  // are clean. Hidden children participate in the normal stage warm-up.
  const shot = await build(group, home, files, seats, breathe);
  let rig, last;
  function reset() {
    dialogue.reset();
    if (rig) { rig.shot.free = false; rig.shot.on = 0; home.visible = true; }
    group.visible = false;
    rig = last = null;
  }
  return {
    reset, spoken: dialogue.spoken,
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
        return false;
      }
      const age = p.story.age ?? 0;
      rig = cameraRig;
      group.visible = p.step === 'epilogue';
      home.visible = !group.visible;
      if (group.visible) {
        if (last !== p) shot.seat(run.friends);
        shot.compose(rig, age, dialogue.frame(age), calm);
      } else vista(rig, age, calm, fireAt(run, 'meadow'));
      last = p;
      return true;
    },
    // view.dispose walks the stage root, including hidden meshes, before
    // stage.dispose. Never detach or dispose shared buffers early on Skip.
    dispose() { reset(); group.removeFromParent(); },
    get active() { return !!rig; }
  };
}
