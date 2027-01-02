import { AnimationMixer, Group, LoopOnce, Quaternion, Vector3 } from 'three';
import { land } from '../../../../levels/isle/hearth/land.js';
import { WAKES } from './blocks.js';
import { CHILD, awakeOf, folkNow } from '../../../../levels/isle/hearth/village.js';
import { WARM_LIGHTS } from '../../../light.js';

const IDLE = { warmer: 'warm', heart: 'wait', child: 'look' };
const gap = (p, x, z) => Math.hypot(p.x - x, p.z - z);
// When the whole family is awake the child looks up at the heart now and then: a glance of a second and a half.
const GLANCE = { every: 9, hold: 1.6, head: 1.05, body: .45, up: .26 };
// The warmer's look across the fire to the tall one: longer, level (they are of a height).
const WARMER_GLANCE = { every: 9, hold: 2.6, head: .9, body: .35, up: 0 };
const ALL_AWAKE = Math.max(...Object.values(WAKES));
const LIFT = { long: 2.2, up: .35 }, TURN = { hold: 4, rate: 3.5 };
const UP = new Vector3(0, 1, 0), axis = new Vector3(), turnQ = new Quaternion(), parentQ = new Quaternion();
const ease = t => t * t * (3 - 2 * t);

// The stone look of a villager not yet awake: ash grey as the unlit land, never above .36 (the sun lifts it), so the eye finds the living first.
// The tall one is the third fire's gift: her slate coat (the texture's dark, cool, unsaturated cloth) turns a deep
// blue-green, away from the child's blue and from the red that is only the hero's; skin, hair and shawl keep theirs.
const HEART_COAT = /* glsl */`{
  vec3 c = diffuseColor.rgb;
  float lum = dot(c, vec3(.3, .59, .11)), spread = max(c.r, max(c.g, c.b)) - min(c.r, min(c.g, c.b));
  float coat = smoothstep(.004, .02, c.b - max(c.r, c.g)) * (1. - smoothstep(.2, .3, lum)) * (1. - smoothstep(.06, .12, spread));
  diffuseColor.rgb = mix(c, vec3(.02, .19, .17) * (.55 + lum * 4.), coat);
}
`;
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

/** `warm(root)`: readies a model that came in play, unseen in the scene, before it takes its stone stand-in's place. */
export function makePeople(group, villagers, optionalModel, disposeModel, greeted, toon = null, warm = null) {
  const loading = new AbortController();
  let started = false;
  const rigs = [], unseen = new Set();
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
          ash: false, uniforms, head: 'uniform float uStill;\n', albedo: (figure.name === 'heart' ? HEART_COAT : '') + STILL, after: WARM_SIDE });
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
      const rig = { figure, model, stand, mixer, clips, action: null, gesture: null, uniforms, head: file.scene.getObjectByName('mixamorigHead') ?? file.scene.getObjectByName('mixamorig:Head') };
      mixer.addEventListener('finished', event => { if (event.action === rig.action) rig.gesture = null; });
      play(rig, 'stone');
      mixer.update(0);
      if (warm) {
        model.visible = false;
        group.add(model);
        unseen.add(model);
        await warm(model);
        unseen.delete(model);
        if (loading.signal.aborted) { disposeModel?.(file.scene); return; }
        model.visible = true;
      }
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
    action.reset();
    if (once) action.setLoop(LoopOnce, 1);
    action.play();
    // The child goes from her run to a stand and back many times: a quarter second of both, not a jump.
    if (rig.action && rig.action !== action) action.crossFadeFrom(rig.action, .25, false);
    rig.action = action;
  }

  // The camp fire takes: the warmer lifts her head to it, over two seconds, and lowers it again.
  function lift(rig, dt) {
    const head = rig.head;
    rig.lift = Math.max(0, rig.lift - dt);
    if (!head) return;
    const w = Math.sin(Math.PI * (1 - rig.lift / LIFT.long)), across = new Vector3(Math.cos(rig.figure.yaw), 0, -Math.sin(rig.figure.yaw));
    rig.model.updateMatrixWorld(true);
    rig.headSaved ??= head.quaternion.clone();
    head.parent.getWorldQuaternion(parentQ).invert();
    head.quaternion.premultiply(turnQ.setFromAxisAngle(across.applyQuaternion(parentQ), -LIFT.up * w));
  }

  // A glance at another of the family: now and then (`every` s, held `hold` s) the body turns a little, the head the
  // rest, and tips `up` to a taller face. The child up at the tall one; at three fires the warmer across the fire to
  // the tall one, who has turned to her.
  function glance(rig, at, may, dt, g = GLANCE) {
    const other = rigs.find(r => r.figure.name === at), head = rig.head;
    rig.glanceClock = (rig.glanceClock ?? g.every * .6) + dt;
    const t = rig.glanceClock % g.every, on = may && other && head ? Math.sin(Math.PI * Math.min(1, t / g.hold)) : 0;
    const w = ease(Math.max(0, on)), home = rig.home ?? rig.figure.yaw;
    if (!other || !head) { rig.model.rotation.y = home; return; }
    const want = Math.atan2(other.model.position.x - rig.model.position.x, other.model.position.z - rig.model.position.z);
    let delta = Math.atan2(Math.sin(want - home), Math.cos(want - home));
    delta = Math.sign(delta) * Math.min(Math.abs(delta), g.head + g.body);
    const body = Math.sign(delta) * Math.min(Math.abs(delta) * .35, g.body) * w;
    rig.model.rotation.y = home + body;
    if (w <= 0) return;
    rig.model.updateMatrixWorld(true);
    rig.headSaved = head.quaternion.clone();
    head.parent.getWorldQuaternion(parentQ).invert();
    head.quaternion.premultiply(turnQ.setFromAxisAngle(axis.copy(UP).applyQuaternion(parentQ), (delta * w) - body));
    const across = new Vector3(Math.cos(want), 0, -Math.sin(want)).applyQuaternion(parentQ);
    head.quaternion.premultiply(turnQ.setFromAxisAngle(across, -g.up * w));
  }

  // Halfway from facing the fire to facing another of the family.
  function towardHalf(rig, at) {
    const other = rigs.find(r => r.figure.name === at), home = rig.figure.yaw;
    if (!other) return home;
    const want = Math.atan2(other.model.position.x - rig.model.position.x, other.model.position.z - rig.model.position.z);
    return home + Math.atan2(Math.sin(want - home), Math.cos(want - home)) * .5;
  }

  // At two and three fires the child runs her loop round the well (village.js CHILD: the rules move her); within
  // CHILD.near of him she stops and turns to him. Back home by the fire at four.
  function runRound(rig, now, run, look, dt) {
    const { model, figure } = rig, onLoop = look >= WAKES.child && look < 4;
    if (!onLoop) {
      if (rig.running !== undefined) { rig.running = undefined; atHome(model, figure); }
      return;
    }
    // On her loop she turns to him herself (the talk's turn would send her back to her place by the fire).
    rig.facing = null;
    const hero = run.hero, near = hero && Math.hypot(hero.x - now.x, hero.z - now.z) <= CHILD.near;
    model.position.set(now.x, land(now.x, now.z), now.z);
    const want = near ? Math.atan2(hero.x - now.x, hero.z - now.z) : now.yaw;
    const d = Math.atan2(Math.sin(want - model.rotation.y), Math.cos(want - model.rotation.y));
    model.rotation.y += d * Math.min(1, dt * (near ? 6 : 12));
    rig.running = now.running && !near;
    if (!rig.gesture) play(rig, rig.running ? 'run' : IDLE.child);
  }

  return {
    rigs,
    start() {
      if (started || !optionalModel) return;
      started = true;
      for (const { figure, stand } of villagers) void replace(figure, stand);
    },
    update(run, look, dt = 0) {
      const now = folkNow(run);
      for (const rig of rigs) {
        const { figure, model, clips } = rig, awake = awakeOf(run, figure.name);
        if (figure.name === 'child') runRound(rig, now.find(f => f.name === 'child'), run, look, dt);
        if (!awake) rig.gesture = null;
        if (awake && run.part === 'hearth' && run.hero && !rig.gesture && clips.has('greet') &&
            !greeted.has(figure.name) && gap(model.position, run.hero.x, run.hero.z) <= 4) {
          greeted.add(figure.name);
          rig.gesture = 'greet';
          play(rig, 'greet', true);
        }
        if (!rig.gesture && !rig.running) play(rig, awake ? IDLE[figure.name] : 'stone');
        // Stone before its fire, its colours back (over a second) after; the tall one's stone breaks quicker, in his sight.
        rig.uniforms.uStill.value += ((awake ? 0 : 1) - rig.uniforms.uStill.value) * Math.min(1, dt * (figure.name === 'heart' ? 4 : 1.5));
        // The glance bends the head after the clip: give the clip back its own head first (a clip that keys no head
        // would keep last frame's bend and add to it).
        if (rig.headSaved) { rig.head.quaternion.copy(rig.headSaved); rig.headSaved = null; }
        rig.mixer.update(dt);
        // Home by the fire (not on her loop) the child glances up at the tall one now and then.
        if (figure.name === 'child' && rig.running === undefined) glance(rig, 'heart', look >= ALL_AWAKE && !rig.gesture, dt);
        // From three fires the family together: the tall one stands turned half to the warmer, and the warmer, warming
        // her hands, looks across the fire to her every nine seconds.
        if (figure.name === 'heart') rig.home = awake && look >= 3 ? towardHalf(rig, 'warmer') : figure.yaw;
        if (figure.name === 'heart' && !rig.facing && !rig.gesture) { const d = Math.atan2(Math.sin(rig.home - model.rotation.y), Math.cos(rig.home - model.rotation.y)); model.rotation.y += d * Math.min(1, dt * 1.2); }
        if (figure.name === 'warmer' && !rig.facing && !rig.lift) glance(rig, 'heart', awakeOf(run, 'heart') && look >= 3 && !rig.gesture, dt, WARMER_GLANCE);
        if (rig.lift > 0) lift(rig, dt);
        // Turned to him while spoken to, then back to the fire.
        if (rig.facing) {
          rig.facing.left -= dt;
          const want = rig.facing.left > 0 ? rig.facing.yaw : figure.yaw, d = Math.atan2(Math.sin(want - model.rotation.y), Math.cos(want - model.rotation.y));
          model.rotation.y += d * Math.min(1, dt * TURN.rate);
          if (rig.facing.left <= 0 && Math.abs(d) < .01) { model.rotation.y = figure.yaw; rig.facing = null; }
        }
      }
    },
    fireTook() {
      for (const rig of rigs) if (rig.figure.name === 'warmer') rig.lift = LIFT.long;
    },
    /** She was spoken to: she turns to him for a few seconds, then back to the fire. */
    turnTo(name, x, z) {
      const rig = rigs.find(r => r.figure.name === name);
      if (!rig) return;
      rig.facing = { yaw: Math.atan2(x - rig.model.position.x, z - rig.model.position.z), left: TURN.hold };
    },
    /** The tall one wakes: the warmer looks across the fire to her at once (then every nine seconds). */
    heartWoke() {
      const warmer = rigs.find(r => r.figure.name === 'warmer');
      if (warmer) warmer.glanceClock = 0;
    },
    /** A blow near her: a quick start of the head (no line). */
    startle(name) {
      const rig = rigs.find(r => r.figure.name === name);
      if (rig) rig.lift = Math.max(rig.lift ?? 0, LIFT.long * .35);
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
      // One still being readied leaves the scene now; its own load lets its model go.
      for (const model of unseen) model.removeFromParent();
    }
  };
}
