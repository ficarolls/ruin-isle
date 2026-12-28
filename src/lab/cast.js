// The cast of the island in the game's own light, before any place uses them: `__lab.cast({ model, clip, share })` in a
// lab build stands a model in front of the camera, posed at one moment of one motion. Sheets and the boot smoke use it.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { shared, toon } from '../view/light.js';
import { GLOW_DARK, pieceDepth } from '../view/glows.js';
import { BRONZE, GLOW_FLAME, GLOW_INSIDE, GLOW_PANE, auraMaterial } from '../view/flick.js';

/** The models of the cast, their height in metres in the game, and the clip each one rests in. */
export const CAST = {
  watcher: { tall: 5.4, rest: 'Idle', glow: 'dark' },
  granny: { tall: 1.45, rest: 'Idle' },
  orrin: { tall: 1.8, rest: 'Idle' },
  nib: { tall: .95, rest: 'Idle', glow: 'lilac' },
  slasher: { tall: 1.9, rest: 'Idle' },
  tusker: { tall: 1.5, rest: 'Idle', glow: 'violet' },
  blot: { tall: .8, rest: 'Idle' },
  goat: { tall: 1.15, rest: 'Idle' },
  flick: { tall: .17, rest: 'Idle', glow: 'flame' },
  lantern: { tall: .28, rest: null },
  antler: { tall: 17.79, rest: 'Idle' },
  thornling: { tall: .7, rest: 'Idle', glow: 'lilac' },
  mimic: { tall: 6.4, rest: 'Tree', glow: 'lilac' },
  pip: { tall: 1.05, rest: 'Idle' },
  whiteflame: { tall: .5, rest: 'Idle', glow: 'flame' },
  listener: { tall: 5.11, rest: 'Rest' },
  dorn: { tall: 1.6, rest: 'Idle' },
  ringer: { tall: .9, rest: 'Idle' },
  digger: { tall: 1.4, rest: 'Idle', glow: 'lilac' },
  tide: { tall: 10.122, rest: 'Coil' },
  crab: { tall: 1.8, rest: 'Idle', glow: 'lilac' },
  drowned: { tall: 2.1, rest: 'Idle', glow: 'lure' },
  mirel: { tall: 1.75, rest: 'Idle' },
  'villager-heart': { tall: 1.8, rest: 'wait' },
  'villager-warmer': { tall: 1.65, rest: 'warm' },
  'villager-child': { tall: 1.1, rest: 'look' }
};

// The Watcher's glow, his pieces and wounds: src/view/glows.js, as the game draws him.
// Nib's eyes are big and dark lilac: they glow a little from inside, the grey mask round them does not.
const GLOW_LILAC = {
  head: 'varying float vEyes; uniform float uSick;\n',
  vertexHead: 'attribute float _eyes;\n',
  vertex: 'vEyes = _eyes;\n',
  albedo: `
float lilac = smoothstep(.04, .14, diffuseColor.b - diffuseColor.g);
glow += vEyes * lilac * vec3(.55, .3, 1.) * .5;
`
};
// Flick's fire and aura, the lantern's pane, inside and bronze: the game's own (view/flick.js).
// The Tusker's eyes: the only violet of his texture (tools/tusker.py keeps it so), glowing; no marks needed.
const GLOW_VIOLET = { albedo: `
float violet = smoothstep(.1, .22, diffuseColor.b - diffuseColor.g) * smoothstep(.0, .06, diffuseColor.r - diffuseColor.g);
glow += violet * vec3(.8, .35, 1.6) * 1.3;
` };
// The Drowned's lure: the lantern's glass (`_sick`) the brightest thing about it, violet; a faint violet deep in the
// holes of its bone face (`_eyes`).
const GLOW_LURE = {
  head: 'varying float vSick; varying float vEyes; uniform float uSick;\n',
  vertexHead: 'attribute float _sick; attribute float _eyes;\n',
  vertex: 'vSick = _sick; vEyes = _eyes;\n',
  albedo: `
glow += smoothstep(.3, 1., vSick) * vec3(.8, .35, 1.6) * 1.6;
glow += vEyes * vec3(.55, .3, 1.) * .35;
`
};
// Old Antler's things on his back (public/antler.glb, material Props) carry plain vertex colours; his root tangles
// glow violet deep inside by `_sick` while he is sick; his eyes (`_eyes`) glow violet then and gold once he is healed.
const GLOW_ANTLER_PROPS = {
  head: 'varying float vSick; varying float vEyes; uniform float uSick;\n',
  vertexHead: 'attribute float _sick; attribute float _eyes;\n',
  vertex: 'vSick = _sick; vEyes = _eyes;\n',
  albedo: `
diffuseColor.rgb = vStone.rgb; ao = 1.;
glow += smoothstep(.7, 1., vSick) * vec3(.8, .35, 1.6) * .5 * uSick;
glow += vEyes * vec3(1.9, 1.3, .4) * (1. - uSick);
`
};
const GLOWS = { dark: GLOW_DARK, lilac: GLOW_LILAC, flame: GLOW_FLAME, violet: GLOW_VIOLET, lure: GLOW_LURE };

const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder), files = new Map();
const load = name => files.get(name) ?? files.set(name, loader.loadAsync(`./${name}.glb`)).get(name);

/** Builds a fresh, posable copy of a model: skinned body in the toon light, its clips, its column if it has one. */
export async function makeCast(name, { plain = false } = {}) {
  const gltf = await load(name), info = CAST[name];
  const { clone } = await import('three/addons/utils/SkeletonUtils.js');
  const model = clone(gltf.scene), group = new THREE.Group(), spin = new THREE.Group();
  const uniforms = { uWhite: { value: name === 'whiteflame' ? 1 : 0 }, uSick: { value: 1 }, uCool: { value: 0 }, uFight: { value: 0 }, uBroken: { value: new THREE.Vector4() }, uWound: { value: 0 }, uBlaze: { value: 0 }, uHit: { value: 0 }, uHitAt: { value: new THREE.Vector3() } };
  // The cut planes of his places (tools/watcher.py `cuts`), as glows.js PIECE_CUT reads them.
  const pieces = gltf.scene.userData?.[name]?.pieces;
  uniforms.uCut = { value: [1, 2, 3, 4].map(k => new THREE.Vector4(...(pieces?.cuts?.[k] ?? [0, 0, 0, 1e9]))) };
  uniforms.uWave = { value: pieces?.wave ?? 0 };
  model.traverse(o => {
    if (!o.isMesh) return;
    const marked = o.geometry.attributes._eyes || o.geometry.attributes._flame;
    const glow = plain ? {} : o.material.name === 'Pane' ? GLOW_PANE : o.material.name === 'Bronze' ? BRONZE : o.material.name === 'BronzeIn' ? GLOW_INSIDE : marked || info.glow === 'violet' ? GLOWS[info.glow] ?? {} : {};
    if (o.material.name === 'Aura') { o.material = auraMaterial(uniforms); o.castShadow = false; o.frustumCulled = false; return; }
    if (o.material.name === 'Turf' && !plain) {
      // The pale ash round his wounds, a stain in the moss (`_ash`), while he is sick.
      o.material = toon({ key: `cast-${name}-turf`, map: o.material.map, uniforms, head: 'varying float vAshes; uniform float uSick;\n',
        vertexHead: 'attribute float _ash;\n', vertex: 'vAshes = _ash;\n',
        albedo: 'diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.62, .60, .63) * (.8 + .4 * diffuseColor.g), vAshes * .8 * uSick);' });
      o.castShadow = o.receiveShadow = true;
      o.frustumCulled = false;
      return;
    }
    if (o.material.name === 'Parts') {                  // the Listener's ears, petals, crystals and cracks: vertex colours
      o.material = toon({ key: `cast-${name}-parts`, vertexColors: true, uniforms });
      o.castShadow = o.receiveShadow = true;
      o.frustumCulled = false;
      return;
    }
    if (o.material.name === 'Props') {
      // Old Antler's things glow by his own sickness; another model's parts (eyes, ore) by its own glow over their colours.
      const own = GLOWS[info.glow] ?? {}, colours = 'diffuseColor.rgb = vStone.rgb; ao = 1.;\n';
      o.material = toon({ key: `cast-${name}-props`, vertexColors: true, uniforms, ...(plain ? { albedo: colours } : name === 'antler' ? GLOW_ANTLER_PROPS : { ...own, albedo: colours + (own.albedo ?? '') }) });
      o.castShadow = o.receiveShadow = true;
      o.frustumCulled = false;
      return;
    }
    o.material = toon({ key: `cast-${name}-${o.name}`, map: o.material.map, color: o.material.map ? 0xffffff : o.material.color, uniforms, ...glow });
    if (!plain && o.geometry.attributes._piece) o.customDepthMaterial = pieceDepth(THREE, uniforms);
    o.castShadow = o.receiveShadow = true;
    o.frustumCulled = false;
  });
  // Props (the Watcher's column, Orrin's sword) hang from a hand bone; each place shows them when its story says.
  const props = [];
  model.traverse(o => { if (o.isMesh && !o.isSkinnedMesh) props.push(o); });
  for (const o of props) o.visible = name === 'lantern';
  model.rotation.y = -Math.PI / 2;                       // the model looks down +X, the game down +Z
  spin.add(model);
  spin.scale.setScalar(info.tall);
  group.add(spin);
  const mixer = new THREE.AnimationMixer(model), clips = Object.fromEntries(gltf.animations.map(c => [c.name, c]));
  let action = null;
  const pose = (clip, share = 0) => {
    if (!clips[clip]) throw new Error(`${name} has no clip ${clip}. It has: ${Object.keys(clips).join(', ')}`);
    action?.stop();
    action = mixer.clipAction(clips[clip]);
    action.play();
    action.time = Math.min(share, .9999) * clips[clip].duration;
    mixer.update(0);
  };
  if (info.rest) pose(info.rest);
  return { group, spin, model, uniforms, props, clips: Object.keys(clips), extras: gltf.scene.userData, pose };
}

let shown = null;
// What a still picture changed in the lab, put back by the next showCast that does not ask for it.
const kept = { update: null, hero: null, hidden: [] };

/**
 * The lab is a bundle of its own, with its own copy of light.js: its toon materials would read a sky and sun nobody sets.
 * They take the game's live uniforms instead, from any toon material the game has already drawn.
 */
function borrowLight(view) {
  let live = null;
  view.scene.traverse(o => {
    const m = o.material;
    if (!live && m?.userData?.uniforms?.uFlash) live = view.renderer.properties.get(m).uniforms;
  });
  if (!live) throw new Error('No lit thing is drawn yet: start a place first.');
  for (const key of Object.keys(live)) if (/^u[A-Z]/.test(key) && !['uFlash', 'uFade'].includes(key)) shared[key] = live[key];
}

/** Stands `model` `ahead` metres in front of the camera, turned `turn` degrees from facing it, at `share` of `clip`. */
export async function showCast(game, { model = 'watcher', clip, share = 0, ahead = 9, side = 0, turn = 0, column = false, prop = null, sick = 1, plain = false, inside = null, high = 0, zoom = 1, door = 'open', broken = [], wound = 0, fight = 0, blaze = 0, ground = false, eye = null, look = null, stage = null, heroAt = null } = {}) {
  const scene = game.view.scene, run = game.run, yaw = game.rig.yaw;
  if (shown) scene.remove(shown.group);
  borrowLight(game.view);
  shown = await makeCast(model, { plain });
  if (clip ?? CAST[model].rest) shown.pose(clip ?? CAST[model].rest, share);
  if (model !== 'lantern') for (const o of shown.props) o.visible = o.name === prop || column && o.name === 'WatcherColumn';
  shown.uniforms.uSick.value = sick;
  // The Watcher's pieces broken away (1 the dome, 2 the left shoulder, 3 the left forearm, 4 the right shoulder), his wounds.
  shown.uniforms.uBroken.value.set(0, 0, 0, 0);
  for (const k of broken) shown.uniforms.uBroken.value.setComponent(k - 1, 1);
  shown.uniforms.uWound.value = wound;
  shown.uniforms.uFight.value = fight;
  shown.uniforms.uBlaze.value = blaze;
  shown.uniforms.uCool.value = shown.extras[model]?.cool?.[clip] ?? 0;
  if (inside) {
    // A model in the lantern (Flick): it sits on the lantern's seat, 8.5 cm tall, looking out of the door.
    const lantern = await makeCast(inside);
    const seat = lantern.model.getObjectByName('LanternSeat');
    const fit = .085 / CAST[model].tall / CAST[inside].tall;
    shown.spin.scale.setScalar(CAST[model].tall * fit);
    seat.add(shown.group);
    shown.group.rotation.y = Math.PI / 2;
    lantern.pose('DoorOpen', door === 'open' ? .999 : 0);    // open, he leans out of the door; shut, his light shows
    lantern.inner = shown;
    shown = lantern;
  }
  kept.update ??= game.rig.update;
  game.rig.update = kept.update;
  if (kept.hero && !heroAt) Object.assign(run.hero, kept.hero), kept.hero = null;
  const hero = run.hero, ax = Math.sin(yaw), az = Math.cos(yaw);   // where the camera looks, as look.js reads it
  shown.group.position.set(hero.x + ax * ahead + az * side, (hero.y ?? 0) + high, hero.z + az * ahead - ax * side);
  // `ground`: a big model far ahead stands on the drawn land under its own middle, not at the hero's height.
  if (ground) {
    let land = null;
    scene.traverseVisible(o => { land ??= o.userData.drawnLand ?? null; });
    const y = land?.(shown.group.position.x, shown.group.position.z);
    if (Number.isFinite(y)) shown.group.position.y = y + high;
  }
  shown.group.rotation.y = Math.atan2(-ax, -az) + turn * Math.PI / 180;
  shown.group.scale.setScalar(zoom);
  // `eye`, `look`: [ahead, to his right, up] in the model's own frame (up a number from his root, or 'land+h' over the
  // drawn land): the camera stands there and looks there, for still pictures of a model too big for the hero's eye.
  if (eye) {
    const ry = shown.group.rotation.y, p = shown.group.position, f = [Math.sin(ry), Math.cos(ry)], r = [-Math.cos(ry), Math.sin(ry)];
    let land = null;
    scene.traverseVisible(o => { land ??= o.userData.drawnLand ?? null; });
    const put = ([a, b, h]) => {
      const x = p.x + f[0] * a + r[0] * b, z = p.z + f[1] * a + r[1] * b;
      if (typeof h === 'string' && !/^land([+-]\d*\.?\d+)?$/.test(h)) throw new Error(`eye or look height ${h}: a number or 'land+h'`);
      return new THREE.Vector3(x, typeof h === 'string' ? (land?.(x, z) ?? p.y) + Number(h.slice(4) || 0) : p.y + h, z);
    };
    const from = put(eye), to = put(look ?? [0, 0, 8]), camera = game.rig.camera;
    game.rig.update = () => { camera.position.copy(from); camera.lookAt(to); camera.updateMatrixWorld(); };
    // `heroAt` [ahead, to his right] in the model's frame: the hero stands there, on the land, for scale.
    if (heroAt) {
      const at = put([...heroAt, 'land+0']);
      kept.hero ??= { x: run.hero.x, z: run.hero.z, y: run.hero.y, px: run.hero.px, pz: run.hero.pz, py: run.hero.py };
      Object.assign(run.hero, { x: at.x, z: at.z, y: at.y, px: at.x, pz: at.z, py: at.y });
    }
  }
  // `stage: 'plain'`: a neutral stage, the place's land and things hidden, a plain field of grass colour to the haze.
  if (stage === 'plain') {
    // Hidden at every call: the place streams its grass and things back in as the hero stands.
    scene.traverse(o => {
      if (!(o.isMesh || o.isPoints || o.isLine) || /sky|sun|cloud|hero|tavi|cloak|flick|lantern|sword|LabPlainField/i.test(`${o.name} ${o.parent?.name ?? ''}`)) return;
      let inModel = false;
      for (let p = o; p; p = p.parent) if (p === shown.group) inModel = true;
      const sky = o.material?.isShaderMaterial && (o.geometry?.type === 'SphereGeometry' || o.geometry?.parameters?.width === 2);
      if (!inModel && !o.isSkinnedMesh && !sky && o.visible) o.visible = false, kept.hidden.push(o);
    });
    let field = scene.getObjectByName('LabPlainField');
    if (!field) {
      field = new THREE.Mesh(new THREE.CircleGeometry(900, 48).rotateX(-Math.PI / 2), toon({ key: 'lab-plain-field', color: 0x6d8a45 }));
      field.name = 'LabPlainField';
      field.receiveShadow = true;
      scene.add(field);
    }
    field.position.copy(shown.group.position).setY(shown.group.position.y - high);   // the glade's level when he sleeps sunk
  } else {
    for (const o of kept.hidden) o.visible = true;
    kept.hidden = [];
    scene.getObjectByName('LabPlainField')?.removeFromParent();
  }                    // a close-up seen as if from far: the size it has on a screen
  scene.add(shown.group);
  // Flick lights the inside of his lantern and what stands near it: the game's one warm fire light, put on him.
  if (shown.inner) {
    shown.group.updateMatrixWorld(true);
    const at = shown.inner.group.getWorldPosition(new THREE.Vector3());
    shared.uFire.value.set(at.x, at.y, at.z, door === 'open' ? .9 : .5);
  }
  game.advance(0);
  return { clips: shown.clips, extras: shown.extras, at: shown.group.position.toArray(), yaw: shown.group.rotation.y };
}
