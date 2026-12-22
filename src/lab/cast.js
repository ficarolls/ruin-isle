// The cast of the island in the game's own light, before any place uses them: `__lab.cast({ model, clip, share })` in a
// lab build stands a model in front of the camera, posed at one moment of one motion. Sheets and the boot smoke use it.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { shared, toon } from '../view/light.js';

/** The models of the cast, their height in metres in the game, and the clip each one rests in. */
export const CAST = {
  watcher: { tall: 4.2, rest: 'Idle' }
};

// The Watcher's eyes and the gaps between his stones are dark in the texture; the file marks where they are.
// Sick, both glow violet; healed, the eyes glow gold and the gaps go dark. `uSick` 1 is sick, 0 healed.
const GLOW = {
  head: 'varying float vEyes; varying float vSeams; uniform float uSick;\n',
  vertexHead: 'attribute float _eyes; attribute float _seams;\n',
  vertex: 'vEyes = _eyes; vSeams = _seams;\n',
  albedo: `
float dark = 1. - smoothstep(.22, .46, dot(diffuseColor.rgb, vec3(.3, .59, .11)));
vec3 violet = vec3(.75, .32, 1.6), gold = vec3(2.2, 1.45, .45);
glow += dark * (vEyes * mix(gold, violet, uSick) * 1.4 + vSeams * violet * uSick * .9);
`
};

const loader = new GLTFLoader(), files = new Map();
const load = name => files.get(name) ?? files.set(name, loader.loadAsync(`./${name}.glb`)).get(name);

/** Builds a fresh, posable copy of a model: skinned body in the toon light, its clips, its column if it has one. */
export async function makeCast(name, { plain = false } = {}) {
  const gltf = await load(name), info = CAST[name];
  const { clone } = await import('three/addons/utils/SkeletonUtils.js');
  const model = clone(gltf.scene), group = new THREE.Group(), spin = new THREE.Group();
  const uniforms = { uSick: { value: 1 } };
  model.traverse(o => {
    if (!o.isMesh) return;
    const glow = o.geometry.attributes._eyes && !plain ? GLOW : {};
    o.material = toon({ key: `cast-${name}-${o.name}`, map: o.material.map, uniforms, ...glow });
    o.castShadow = o.receiveShadow = true;
    o.frustumCulled = false;
  });
  const column = model.getObjectByName('WatcherColumn');
  if (column) column.visible = false;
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
  pose(info.rest);
  return { group, model, uniforms, column, clips: Object.keys(clips), extras: gltf.scene.userData, pose };
}

let shown = null;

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
export async function showCast(game, { model = 'watcher', clip, share = 0, ahead = 9, side = 0, turn = 0, column = false, sick = 1, plain = false } = {}) {
  const scene = game.view.scene, run = game.run, yaw = game.rig.yaw;
  if (shown) scene.remove(shown.group);
  borrowLight(game.view);
  shown = await makeCast(model, { plain });
  shown.pose(clip ?? CAST[model].rest, share);
  if (shown.column) shown.column.visible = column;
  shown.uniforms.uSick.value = sick;
  const hero = run.hero, ax = Math.sin(yaw), az = Math.cos(yaw);   // where the camera looks, as look.js reads it
  shown.group.position.set(hero.x + ax * ahead + az * side, hero.y ?? 0, hero.z + az * ahead - ax * side);
  shown.group.rotation.y = Math.atan2(-ax, -az) + turn * Math.PI / 180;
  scene.add(shown.group);
  game.advance(0);
  return { clips: shown.clips, extras: shown.extras, at: shown.group.position.toArray() };
}
