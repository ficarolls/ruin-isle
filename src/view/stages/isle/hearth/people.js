import { AnimationMixer, Group, LoopOnce, Quaternion, Vector3 } from 'three';
import { land } from '../../../../levels/isle/hearth/land.js';
import { WAKES } from './blocks.js';
import { WARM_LIGHTS } from '../../../light.js';

const IDLE = { warmer: 'warm', heart: 'wait', child: 'look' };
const gap = (p, x, z) => Math.hypot(p.x - x, p.z - z);
// When the whole family is awake the child looks up at the heart now and then: a glance of a second and a half.
const GLANCE = { every: 9, hold: 1.6, head: 1.05, body: .45, up: .26 };
const ALL_AWAKE = Math.max(...Object.values(WAKES));
const UP = new Vector3(0, 1, 0), axis = new Vector3(), turnQ = new Quaternion(), parentQ = new Quaternion();
const ease = t => t * t * (3 - 2 * t);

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
      const rig = { figure, model, mixer, clips, action: null, gesture: null, uniforms, head: file.scene.getObjectByName('mixamorigHead') ?? file.scene.getObjectByName('mixamorig:Head') };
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

  // The child's glance up at the heart: the body turns a little, the head the rest, and tips up to her face.
  function glance(rig, may, dt) {
    const heart = rigs.find(r => r.figure.name === 'heart'), head = rig.head;
    rig.glanceClock = (rig.glanceClock ?? GLANCE.every * .6) + dt;
    const t = rig.glanceClock % GLANCE.every, on = may && heart && head ? Math.sin(Math.PI * Math.min(1, t / GLANCE.hold)) : 0;
    const w = ease(Math.max(0, on)), home = rig.figure.yaw;
    if (!heart || !head) { rig.model.rotation.y = home; return; }
    // The heart's side of the child's facing: its yaw toward her, at most what a body and neck can turn.
    const want = Math.atan2(-(heart.model.position.x - rig.model.position.x), -(heart.model.position.z - rig.model.position.z));
    let delta = Math.atan2(Math.sin(want - home), Math.cos(want - home));
    delta = Math.sign(delta) * Math.min(Math.abs(delta), GLANCE.head + GLANCE.body);
    const body = Math.sign(delta) * Math.min(Math.abs(delta) * .35, GLANCE.body) * w;
    rig.model.rotation.y = home + body;
    if (w <= 0) return;
    rig.model.updateMatrixWorld(true);
    rig.headSaved = head.quaternion.clone();
    head.parent.getWorldQuaternion(parentQ).invert();
    head.quaternion.premultiply(turnQ.setFromAxisAngle(axis.copy(UP).applyQuaternion(parentQ), (delta * w) - body));
    // Up to her face: about the axis across the look.
    const across = new Vector3(Math.cos(want), 0, -Math.sin(want)).applyQuaternion(parentQ);
    head.quaternion.premultiply(turnQ.setFromAxisAngle(across, -GLANCE.up * w));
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
        // The glance bends the head after the clip: give the clip back its own head first (a clip that keys no head
        // would keep last frame's bend and add to it).
        if (rig.headSaved) { rig.head.quaternion.copy(rig.headSaved); rig.headSaved = null; }
        rig.mixer.update(dt);
        if (figure.name === 'child') glance(rig, look >= ALL_AWAKE && !rig.gesture, dt);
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
