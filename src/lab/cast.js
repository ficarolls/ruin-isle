// The cast of the island in the game's own light, before any place uses them: `__lab.cast({ model, clip, share })` in a
// lab build stands a model in front of the camera, posed at one moment of one motion. Sheets and the boot smoke use it.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { shared, toon } from '../view/light.js';
import { GLOW_DARK, pieceDepth } from '../view/glows.js';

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
  lantern: { tall: .28, rest: null }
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
// Flick is fire, unlit by the sun: white-gold at his heart (`_heat` 1), deep orange at his ends, a slow swirl along his
// bands, tips (`_flame`) that lick upward; his face's own pieces (`_heat` -1) keep the light of the world.
// uCool (Sad) cools his edges toward blue.
const GLOW_FLAME = {
  head: 'varying float vFlame; varying float vHeat; uniform float uCool;\n',
  vertexHead: 'attribute float _flame; attribute float _heat;\n',
  vertex: `vFlame = _flame; vHeat = _heat;
transformed += vec3(sin(uTime * 9. + position.y * 40.) * .012, abs(sin(uTime * 6. + position.x * 50.)) * .03 + .01, cos(uTime * 7. + position.y * 31.) * .012) * _flame;
`,
  after: `
if (vHeat >= 0.) {
  float h = vHeat, band = .5 + .5 * sin(vAt.y * 26. - uTime * 2.2 + dot(diffuseColor.rgb, vec3(6.)));
  vec3 deep = vec3(1., .32, .04), gold = vec3(1., .72, .22), core = vec3(1., .96, .78);
  vec3 c = mix(deep, gold, smoothstep(.0, .45, h));
  c = mix(c, core, smoothstep(.5, .95, h));
  c *= (1.25 + .9 * h) * (.82 + .18 * band) * (.85 + .3 * dot(diffuseColor.rgb, vec3(.3, .59, .11)));
  c *= 1. - .3 * uCool;                                    // Sad: dimmer, still amber
  c = mix(c, vec3(.35, .6, 1.4) * 1.1, uCool * (1. - smoothstep(.04, .2, h)));   // only the very rim cools
  outgoingLight = c;
} else {
  outgoingLight = outgoingLight * .6 + diffuseColor.rgb * .55;
}
`
};
// His aura: the body a little larger, added on top: bright at the rim, gone where it faces us, licking upward; and
// three sparks (`_spark`) that rise from him, fade and start again.
function auraMaterial(uniforms) {
  const material = new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, color: 0xffffff });
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, { uTime: shared.uTime, uCool: uniforms.uCool });
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>
attribute float _flame; attribute float _spark; uniform float uTime; varying float vRim; varying float vSpark; varying float vUp;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
float life = fract(uTime * .45 + _spark);
vSpark = _spark > 0. ? 1. - life : -1.;
if (_spark > 0.) transformed += vec3(sin(_spark * 40. + uTime) * .05 * life, life * .55, cos(_spark * 30.) * .05 * life);
transformed += vec3(0., abs(sin(uTime * 5. + position.x * 40.)) * .03 * _flame, 0.);
vUp = position.y;`)
      .replace('#include <project_vertex>', `#include <project_vertex>
vec3 wn = normalize(normalMatrix * objectNormal);
vRim = 1. - abs(dot(wn, normalize(-mvPosition.xyz)));`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uTime; uniform float uCool; varying float vRim; varying float vSpark; varying float vUp;')
      .replace('vec4 diffuseColor = vec4( diffuse, opacity );', `
float flick = .8 + .2 * sin(uTime * 11. + vUp * 30.);
vec3 hot = mix(vec3(1., .45, .08), vec3(.4, .6, 1.2), uCool * .5) * (1. - .45 * uCool);
vec4 diffuseColor = vSpark >= 0. ? vec4(vec3(1., .8, .4) * 2.2 * vSpark, 1.) : vec4(hot * pow(vRim, 2.2) * 1.4 * flick, 1.);`);
  };
  material.customProgramCacheKey = () => 'flick-aura';
  return material;
}
// The lantern's pane is lit from inside while Flick is home.
// The lantern's inside, warmed by him while he is home (the game's one fire light is the hero's to move).
const GLOW_INSIDE = { albedo: 'glow += diffuseColor.rgb * vec3(5., 3.2, 1.4) * (.8 + .2 * sin(uTime * 2.4));\n' };
const GLOW_PANE = { albedo: 'glow += vec3(1.6, 1., .4) * (1. + .45 * sin(uTime * 2.4) + .08 * sin(uTime * 13.));\n' };
// Bronze: a little sheen where the sun glances off it and a warm rim; the game's toon light has no shine of its own.
const BRONZE = { after: `
vec3 half_ = normalize(uSun + v);
outgoingLight += diffuseColor.rgb * vec3(1.5, 1.2, .8) * pow(max(dot(n, half_), 0.), 18.) * 1.4 * getShadowMask();
outgoingLight += vec3(.5, .3, .12) * pow(1. - max(dot(n, v), 0.), 3.) * .35;
` };
// The Tusker's eyes: the only violet of his texture (tools/tusker.py keeps it so), glowing; no marks needed.
const GLOW_VIOLET = { albedo: `
float violet = smoothstep(.1, .22, diffuseColor.b - diffuseColor.g) * smoothstep(.0, .06, diffuseColor.r - diffuseColor.g);
glow += violet * vec3(.8, .35, 1.6) * 1.3;
` };
const GLOWS = { dark: GLOW_DARK, lilac: GLOW_LILAC, flame: GLOW_FLAME, violet: GLOW_VIOLET };

const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder), files = new Map();
const load = name => files.get(name) ?? files.set(name, loader.loadAsync(`./${name}.glb`)).get(name);

/** Builds a fresh, posable copy of a model: skinned body in the toon light, its clips, its column if it has one. */
export async function makeCast(name, { plain = false } = {}) {
  const gltf = await load(name), info = CAST[name];
  const { clone } = await import('three/addons/utils/SkeletonUtils.js');
  const model = clone(gltf.scene), group = new THREE.Group(), spin = new THREE.Group();
  const uniforms = { uSick: { value: 1 }, uCool: { value: 0 }, uFight: { value: 0 }, uBroken: { value: new THREE.Vector4() }, uWound: { value: 0 }, uBlaze: { value: 0 }, uHit: { value: 0 }, uHitAt: { value: new THREE.Vector3() } };
  // The cut planes of his places (tools/watcher.py `cuts`), as glows.js PIECE_CUT reads them.
  const pieces = gltf.scene.userData?.[name]?.pieces;
  uniforms.uCut = { value: [1, 2, 3, 4].map(k => new THREE.Vector4(...(pieces?.cuts?.[k] ?? [0, 0, 0, 1e9]))) };
  uniforms.uWave = { value: pieces?.wave ?? 0 };
  model.traverse(o => {
    if (!o.isMesh) return;
    const marked = o.geometry.attributes._eyes || o.geometry.attributes._flame;
    const glow = plain ? {} : o.material.name === 'Pane' ? GLOW_PANE : o.material.name === 'Bronze' ? BRONZE : o.material.name === 'BronzeIn' ? GLOW_INSIDE : marked || info.glow === 'violet' ? GLOWS[info.glow] ?? {} : {};
    if (o.material.name === 'Aura') { o.material = auraMaterial(uniforms); o.castShadow = false; o.frustumCulled = false; return; }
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
export async function showCast(game, { model = 'watcher', clip, share = 0, ahead = 9, side = 0, turn = 0, column = false, prop = null, sick = 1, plain = false, inside = null, high = 0, zoom = 1, door = 'open', broken = [], wound = 0, fight = 0, blaze = 0 } = {}) {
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
  const hero = run.hero, ax = Math.sin(yaw), az = Math.cos(yaw);   // where the camera looks, as look.js reads it
  shown.group.position.set(hero.x + ax * ahead + az * side, (hero.y ?? 0) + high, hero.z + az * ahead - ax * side);
  shown.group.rotation.y = Math.atan2(-ax, -az) + turn * Math.PI / 180;
  shown.group.scale.setScalar(zoom);                    // a close-up seen as if from far: the size it has on a screen
  scene.add(shown.group);
  // Flick lights the inside of his lantern and what stands near it: the game's one warm fire light, put on him.
  if (shown.inner) {
    shown.group.updateMatrixWorld(true);
    const at = shown.inner.group.getWorldPosition(new THREE.Vector3());
    shared.uFire.value.set(at.x, at.y, at.z, door === 'open' ? .9 : .5);
  }
  game.advance(0);
  return { clips: shown.clips, extras: shown.extras, at: shown.group.position.toArray() };
}
