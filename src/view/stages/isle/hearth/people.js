import { AnimationMixer, Group, LoopOnce } from 'three';
import { land } from '../../../../levels/isle/hearth/land.js';
import { WAKES } from './blocks.js';
import { WARM_LIGHTS } from '../../../light.js';

const IDLE = { warmer: 'warm', heart: 'wait', child: 'look' };
const gap = (p, x, z) => Math.hypot(p.x - x, p.z - z);

// The stone look of a villager not yet awake: ash grey as the unlit land, never above .36 (the sun lifts it), so the eye finds the living first.
const STILL = /* glsl */`diffuseColor.rgb = mix(diffuseColor.rgb, vec3(dot(diffuseColor.rgb, vec3(.3, .59, .11)) * .16 + .2), uStill);`;
// The fire on a person: the shared warm term (light.js) wraps round and lights the whole body; here it is a third less and
// lights only the side that faces it, so the side away keeps the night's blue, and no colour climbs past what still reads
// as skin and cloth.
const WARM_SIDE = /* glsl */`
{
  vec3 side = vec3(0.);
  for (int i = 0; i < ${WARM_LIGHTS}; i++) {
    vec4 source = uWarmLights[i].atRadius;
    if (source.w <= 0.) break;
    vec3 delta = source.xyz - vAt;
    float d2 = dot(delta, delta);
    if (d2 >= source.w * source.w) continue;
    float inverseD = inversesqrt(max(d2, .01));
    float fade = 1. - smoothstep(0., 1., d2 * inverseD / source.w);
    side += uWarmLights[i].radiance * (fade * fade * smoothstep(.05, .85, dot(n, delta) * inverseD));
  }
  outgoingLight += (diffuseColor.rgb + .045) * side * (.26 + 1.05 * (uNightGlow - 1.)) * .67 - warmLight(diffuseColor.rgb, n, vAt);
  float peak = max(outgoingLight.r, max(outgoingLight.g, outgoingLight.b));
  // By day the sun may be bright; at night nothing on a person burns past .82.
  outgoingLight *= min(1., mix(4., .82, clamp((uNightGlow - 1.) * 3., 0., 1.)) / max(peak, 1e-4));
}
`;

export function makePeople(group, villagers, optionalModel, disposeModel, greeted, toon = null) {
  const loading = new AbortController();
  let started = false;
  const rigs = [];
  function atHome(model, figure) {
    model.position.set(figure.x, land(figure.x, figure.z), figure.z);
    model.rotation.y = figure.yaw;
  }
  async function replace(figure, stand) {
    try {
      const file = await optionalModel(`villager-${figure.name}`, loading.signal);
      if (!file?.scene) return;
      if (loading.signal.aborted || !file.animations?.length) { disposeModel?.(file.scene); return; }
      const model = new Group(), mixer = new AnimationMixer(file.scene), clips = new Map();
      for (const clip of file.animations) clips.set(clip.name.toLowerCase(), mixer.clipAction(clip));
      if (!clips.has('stone') || !clips.has(IDLE[figure.name])) { disposeModel?.(file.scene); return; }
      model.name = `HearthRig-${figure.name}`;
      atHome(model, figure);
      // The cast's own frame: it looks down +X, one tall with its feet at 0, its height in the scene's extras.
      const tall = file.scene.userData?.[figure.name]?.tall ?? file.scene.userData?.tall ?? figure.tall ?? 1;
      const uniforms = { uStill: { value: 1 } };
      file.scene.traverse(child => {
        if (!child.isMesh) return;
        child.castShadow = child.receiveShadow = true;
        if (toon) child.material = toon({ key: `hearth-villager-${figure.name}`, map: child.material.map, color: child.material.map ? 0xffffff : child.material.color,
          ash: false, uniforms, head: 'uniform float uStill;\n', albedo: STILL, after: WARM_SIDE });
        if (child.isSkinnedMesh) {
          if (!child.geometry.boundingSphere) child.geometry.computeBoundingSphere();
          child.boundingSphere = child.geometry.boundingSphere.clone();
          child.boundingSphere.radius = child.boundingSphere.radius * 1.6 + .5;
        }
      });
      const turn = new Group();
      file.scene.rotation.y = -Math.PI / 2;
      turn.add(file.scene);
      turn.scale.setScalar(tall);
      model.add(turn);
      const rig = { figure, model, mixer, clips, action: null, gesture: null, uniforms };
      mixer.addEventListener('finished', event => { if (event.action === rig.action) rig.gesture = null; });
      play(rig, 'stone');
      mixer.update(0);
      rigs.push(rig);
      group.add(model);
      stand.visible = false;
    } catch {
      // Optional downloads and decode failures leave that villager's stone stand-in in place.
    }
  }
  function play(rig, key, once = false) {
    const action = rig.clips.get(key);
    if (!action || rig.action === action && !once) return;
    rig.action?.stop();
    action.reset();
    if (once) action.setLoop(LoopOnce, 1);
    action.play();
    rig.action = action;
  }

  return {
    start() {
      if (started || !optionalModel) return;
      started = true;
      for (const { figure, stand } of villagers) void replace(figure, stand);
    },
    update(run, look, dt = 0) {
      for (const rig of rigs) {
        const { figure, model, clips } = rig, awake = look >= WAKES[figure.name];
        if (!awake) rig.gesture = null;
        if (awake && run.part === 'hearth' && run.hero && !rig.gesture && clips.has('greet') &&
            !greeted.has(figure.name) && gap(model.position, run.hero.x, run.hero.z) <= 4) {
          greeted.add(figure.name);
          rig.gesture = 'greet';
          play(rig, 'greet', true);
        }
        if (!rig.gesture) play(rig, awake ? IDLE[figure.name] : 'stone');
        // Stone before its fire, its colours back (over a second) after.
        rig.uniforms.uStill.value += ((awake ? 0 : 1) - rig.uniforms.uStill.value) * Math.min(1, dt * 1.5);
        rig.mixer.update(dt);
      }
    },
    roll(e, look) {
      for (const rig of rigs) {
        if (rig.figure.name !== 'child' || look < WAKES.child || !rig.clips.has('roll') ||
            gap(rig.model.position, e.x, e.z) > 6) continue;
        rig.gesture = 'roll';
        play(rig, 'roll', true);
      }
    },
    dispose() {
      loading.abort();
      for (const { model, mixer } of rigs) {
        mixer.stopAllAction();
        mixer.uncacheRoot(model.children[0]);
        model.removeFromParent();
        disposeModel?.(model);
      }
      rigs.length = 0;
    }
  };
}
