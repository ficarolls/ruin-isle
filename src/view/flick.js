// Tavi's lantern and Flick in it (isle-cast's public/lantern.glb and public/flick.glb, tools/lantern.py and
// tools/flick.py), hung at his hip on the isle. Flick is fire, unlit by the sun; the lantern's pane is lit from inside
// while he is home. Three draws in all: the lantern in one (body, inside, door and pane merged, the door turned on its
// hinge in the shader), Flick's body and his aura. Nothing casts a shadow: they are a hand's size.
// His mood goes with the line he speaks (`talk`, set from the captions each picture); while he speaks the pane pulses.
import * as THREE from 'three';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { shared, toon } from './light.js';

/** Heights in metres (the files' extras say the same) and Flick's size on his seat. */
export const SIZES = { lantern: .28, flick: .17, seated: .085 };

// Flick is fire, unlit by the sun: white-gold at his heart (`_heat` 1), deep orange at his ends, a slow swirl along his
// bands, tips (`_flame`) that lick upward; his face's own pieces (`_heat` -1) keep the light of the world.
// uCool (Sad) cools his edges toward blue. uWhite 1 makes the White Flame (public/whiteflame.glb): the same fire in
// white-gold, cold at its very rim, never orange.
export const GLOW_FLAME = {
  head: 'varying float vFlame; varying float vHeat; varying float vUp; uniform float uCool; uniform float uNear; uniform float uWhite;\n',
  vertexHead: 'attribute float _flame; attribute float _heat;\n',
  vertex: `vFlame = _flame; vHeat = _heat; vUp = position.y;
transformed += vec3(sin(uTime * 9. + position.y * 40.) * .012, abs(sin(uTime * 6. + position.x * 50.)) * .03 + .01, cos(uTime * 7. + position.y * 31.) * .012) * _flame;
`,
  after: `
if (vHeat >= 0.) {
  float h = vHeat, band = .5 + .5 * sin(vAt.y * 26. - uTime * 2.2 + dot(diffuseColor.rgb, vec3(6.)));
  vec3 deep = mix(vec3(1., .32, .04), vec3(.5, .55, .78), uWhite), gold = mix(vec3(1., .72, .22), vec3(.95, .86, .6), uWhite);
  vec3 core = mix(vec3(1., .96, .78), vec3(1.), uWhite);
  vec3 c = mix(deep, gold, smoothstep(.0, .45, h));
  c = mix(c, core, smoothstep(.5, .95, h));
  c *= (1.25 + .9 * h) * (.82 + .18 * band) * (.85 + .3 * dot(diffuseColor.rgb, vec3(.3, .59, .11)));
  c *= 1. - .3 * uCool;                                    // Sad: dimmer, still amber
  c *= 1. - .45 * uWhite;                                  // the White Flame: no blaze, so its face and arms read
  c = mix(c, vec3(.35, .6, 1.4) * 1.1, uCool * (1. - smoothstep(.04, .2, h)));   // only the very rim cools
  // Near the eye (the first meeting, out of the lantern): his white heart stays in chest and belly, his head is gold,
  // and he glows half as much, so his face reads at a phone's size.
  c = mix(c, mix(c, gold * (1.1 + .5 * h), smoothstep(.42, .55, vUp)) * .55, uNear);
  outgoingLight = c;
} else {
  outgoingLight = mix(outgoingLight * .6 + diffuseColor.rgb * .55, diffuseColor.rgb * .3, uNear);   // brows, eyes, mouth: dark and clear
}
`
};

// His aura: the body a little larger, added on top: bright at the rim, gone where it faces us, licking upward; and
// three sparks (`_spark`) that rise from him, fade and start again.
export function auraMaterial(uniforms) {
  const material = new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, color: 0xffffff });
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, { uTime: shared.uTime, uCool: uniforms.uCool, uAura: uniforms.uAura ?? { value: 1 }, uWhite: uniforms.uWhite ?? { value: 0 } });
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
      .replace('#include <common>', '#include <common>\nuniform float uTime; uniform float uCool; uniform float uAura; uniform float uWhite; varying float vRim; varying float vSpark; varying float vUp;')
      .replace('vec4 diffuseColor = vec4( diffuse, opacity );', `
float flick = .8 + .2 * sin(uTime * 11. + vUp * 30.);
vec3 hot = mix(mix(vec3(1., .45, .08), vec3(.85, .9, 1.15), uWhite), vec3(.4, .6, 1.2), uCool * .5) * (1. - .45 * uCool);
vec4 diffuseColor = (vSpark >= 0. ? vec4(vec3(1., .8, .4) * 2.2 * vSpark, 1.) : vec4(hot * pow(vRim, 2.2) * 1.4 * flick, 1.)) * uAura;`);
  };
  material.customProgramCacheKey = () => 'flick-aura';
  return material;
}

// The lantern's inside, warmed by him while he is home, and its pane lit from inside; bronze with a glance of sun.
export const GLOW_INSIDE = { albedo: 'glow += diffuseColor.rgb * vec3(5., 3.2, 1.4) * (.8 + .2 * sin(uTime * 2.4));\n' };
export const GLOW_PANE = { albedo: 'glow += vec3(1.6, 1., .4) * (1. + .45 * sin(uTime * 2.4) + .08 * sin(uTime * 13.));\n' };
export const BRONZE = { after: `
vec3 half_ = normalize(uSun + v);
outgoingLight += diffuseColor.rgb * vec3(1.5, 1.2, .8) * pow(max(dot(n, half_), 0.), 18.) * 1.4 * getShadowMask();
outgoingLight += vec3(.5, .3, .12) * pow(1. - max(dot(n, v), 0.), 3.) * .35;
` };

/** Flick's moods (src/app/words.js MOODS) and the clip each plays. */
export const MOOD_CLIPS = { idle: 'Idle', laugh: 'Laugh', shout: 'Angry', scared: 'Scared', sad: 'Sad', proud: 'Proud' };
/** What he says now, as the captions show it (src/main.js sets it each picture): his mood, and whether he speaks. */
export const talk = { mood: 'idle', speaking: false };

/**
 * The lantern in one mesh: every part's points in the lantern's frame, the door's (and its pane's) in the door's own,
 * turned about the hinge by `uDoor` in the vertex shader. `aPart`: 0 bronze, 1 its inside, 2 the pane; `aDoor` 1 on the
 * door. Its colours are the materials' own.
 */
function lanternMesh(gltf, uniforms) {
  const root = gltf.scene, pieces = [], hinge = new THREE.Vector3();
  root.updateMatrixWorld(true);
  const door = root.getObjectByName('LanternDoor');
  hinge.copy(door.position);
  const inverse = new THREE.Matrix4();
  root.traverse(o => {
    if (!o.isMesh) return;
    const inDoor = o === door || o.parent === door;
    // The door's points stay in its frame (the shader turns and places them); the rest go to the lantern's.
    const matrix = inDoor ? (o === door ? new THREE.Matrix4() : o.matrix.clone()) : o.matrixWorld.clone().premultiply(inverse.copy(root.matrixWorld).invert());
    const materials = Array.isArray(o.material) ? o.material : [o.material];
    const groups = o.geometry.groups.length ? o.geometry.groups : [{ start: 0, count: o.geometry.index?.count ?? o.geometry.attributes.position.count, materialIndex: 0 }];
    for (const g of groups) {
      const m = materials[g.materialIndex], part = m.name === 'Pane' ? 2 : m.name === 'BronzeIn' ? 1 : 0;
      let piece = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone();
      if (o.geometry.index) {
        // The group's own triangles, from the non-indexed copy.
        const from = g.start, count = g.count, pos = piece.attributes.position, nor = piece.attributes.normal;
        const take = (a, n) => new THREE.BufferAttribute(a.array.slice(from * n, (from + count) * n), n);
        piece = new THREE.BufferGeometry();
        piece.setAttribute('position', take(pos, 3));
        piece.setAttribute('normal', take(nor, 3));
      } else {
        for (const name of Object.keys(piece.attributes)) if (name !== 'position' && name !== 'normal') piece.deleteAttribute(name);
      }
      // Quantized files decode to normalized ints: plain floats for the merge.
      for (const name of ['position', 'normal']) {
        const a = piece.attributes[name], out = new Float32Array(a.count * 3);
        for (let i = 0; i < a.count; i++) { out[i * 3] = a.getX(i); out[i * 3 + 1] = a.getY(i); out[i * 3 + 2] = a.getZ(i); }
        piece.setAttribute(name, new THREE.BufferAttribute(out, 3));
      }
      piece.applyMatrix4(matrix);
      const n = piece.attributes.position.count, c = m.color ?? new THREE.Color(1, 1, 1);
      piece.setAttribute('aPart', new THREE.BufferAttribute(new Float32Array(n).fill(part), 1));
      piece.setAttribute('aDoor', new THREE.BufferAttribute(new Float32Array(n).fill(inDoor ? 1 : 0), 1));
      piece.setAttribute('aTint', new THREE.BufferAttribute(new Float32Array(n * 3).map((_, i) => [c.r, c.g, c.b][i % 3]), 3));
      pieces.push(piece);
    }
  });
  const geometry = mergeGeometries(pieces);
  const material = toon({
    key: 'tavi-lantern', ash: false, fade: true, uniforms,
    head: 'varying float vPart; varying vec3 vTint; uniform float uLit, uDoor; uniform vec3 uHinge;\n',
    vertexHead: 'attribute float aPart; attribute float aDoor; attribute vec3 aTint;\n',
    normal: 'if (aDoor > .5) { float c = cos(uDoor), s = sin(uDoor); objectNormal = vec3(c * objectNormal.x + s * objectNormal.z, objectNormal.y, -s * objectNormal.x + c * objectNormal.z); }\n',
    vertex: `vPart = aPart; vTint = aTint;
if (aDoor > .5) { float c = cos(uDoor), s = sin(uDoor); transformed = vec3(c * transformed.x + s * transformed.z, transformed.y, -s * transformed.x + c * transformed.z) + uHinge; }
`,
    albedo: `diffuseColor.rgb *= vTint;
if (vPart > 1.5) glow += vec3(1.6, 1., .4) * (1. + .45 * sin(uTime * 2.4) + .08 * sin(uTime * 13.)) * uLit * uNightGlow;
else if (vPart > .5) glow += diffuseColor.rgb * vec3(5., 3.2, 1.4) * (.8 + .2 * sin(uTime * 2.4)) * uLit * uNightGlow;
`,
    after: `if (vPart < .5) {
  vec3 half_ = normalize(uSun + v);
  outgoingLight += diffuseColor.rgb * vec3(1.5, 1.2, .8) * pow(max(dot(n, half_), 0.), 18.) * 1.4 * getShadowMask();
  outgoingLight += vec3(.5, .3, .12) * pow(1. - max(dot(n, v), 0.), 3.) * .35;
}
`
  });
  uniforms.uHinge = { value: hinge };
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = 'Tavi lantern';
  mesh.frustumCulled = false;
  return mesh;
}

/**
 * The lantern with Flick, for Tavi's kit: `group` hangs from the belt anchor by its ring. `flick` is Flick's own group
 * (the leap's film may hold him in free air for a moment; `seat()` gives him back to the lantern).
 * update(dt, { lit, home, door, speaking, mood }): lit 0..: the pane's light; home: Flick shows; door 0..1 open.
 */
export function makeLantern(lanternFile, flickFile, fade) {
  const uniforms = { uFade: fade, uLit: { value: 0 }, uDoor: { value: 0 } };
  const lantern = new THREE.Group(), body = lanternMesh(lanternFile, uniforms);
  lantern.name = 'Lantern';
  // The file is 1 tall, its door down +X, its origin at its foot: hung by its top, the door ahead (+Z).
  // (Measured on the file's own scene: the merged points of the door are in the door's frame.)
  const top = new THREE.Box3().setFromObject(lanternFile.scene).max.y;
  body.rotation.y = -Math.PI / 2;
  body.scale.setScalar(SIZES.lantern);
  body.position.y = -top * SIZES.lantern;
  lantern.add(body);
  const seatAt = lanternFile.scene.getObjectByName('LanternSeat').getWorldPosition(new THREE.Vector3());
  const seat = new THREE.Group();
  seat.name = 'LanternSeat';
  body.add(seat);
  seat.position.copy(seatAt);

  // Flick: skinned body and aura, in fire's own colours.
  const fu = { uCool: { value: 0 }, uAura: { value: 1 }, uNear: { value: 0 }, uWhite: { value: 0 } };
  const model = clone(flickFile.scene), flick = new THREE.Group(), spin = new THREE.Group();
  model.traverse(o => {
    if (!o.isMesh) return;
    if (o.material.name === 'Aura') o.material = auraMaterial(fu);
    else o.material = toon({ key: 'flick-body', map: o.material.map, color: o.material.map ? 0xffffff : o.material.color, uniforms: fu, ...GLOW_FLAME });
    o.castShadow = o.receiveShadow = false;
    o.frustumCulled = false;
  });
  model.rotation.y = -Math.PI / 2;                       // he looks down +X in his file, +Z here
  spin.add(model);
  spin.scale.setScalar(SIZES.flick);
  flick.add(spin);
  flick.name = 'Flick';
  // On his seat: 8.5 cm tall in the lantern's frame (which is scaled to the lantern's height), looking out of the door.
  const seated = () => { seat.add(flick); flick.position.set(0, 0, 0); flick.rotation.set(0, Math.PI / 2, 0); flick.scale.setScalar(SIZES.seated / SIZES.flick / SIZES.lantern); };
  seated();
  flick.visible = false;

  const mixer = new THREE.AnimationMixer(model), clips = Object.fromEntries(flickFile.animations.map(c => [c.name, c]));
  const cool = flickFile.scene.userData?.flick?.cool ?? {};
  let action = null, clip = null, beat = 0;
  const play = name => {
    if (name === clip || !clips[name]) return;
    const next = mixer.clipAction(clips[name]);
    next.reset().play();
    if (action) next.crossFadeFrom(action, .25, false);
    action = next;
    clip = name;
  };
  play('Idle');

  return {
    group: lantern, flick, seatNode: seat,
    /** Flick back on his seat in the lantern (after the leap's film held him in the air). */
    reseat: seated,
    update(dt, { lit = 0, home = false, door = 0, speaking = false, mood = 'idle', posed = null, near = 0 } = {}) {
      fu.uNear.value = near;
      fu.uAura.value = 1 - .5 * near;
      flick.visible = home;
      const want = posed ?? (speaking ? MOOD_CLIPS[mood] ?? 'Idle' : 'Idle');
      play(want);
      fu.uCool.value += ((cool[want] ?? 0) - fu.uCool.value) * Math.min(1, dt * 4);
      if (home) mixer.update(dt);
      // While he speaks the pane pulses a little with his voice: one sees where it comes from.
      beat += dt;
      const voice = speaking && home ? .35 * Math.max(0, Math.sin(beat * 15) * Math.sin(beat * 4.3)) : 0;
      uniforms.uLit.value = lit * (1 + voice);
      uniforms.uDoor.value = -door * 110 * Math.PI / 180;
    }
  };
}
