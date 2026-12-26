import { AnimationMixer, Group, LoopOnce } from 'three';
import { land } from '../../../../levels/isle/hearth/land.js';
import { WELL } from '../../../../levels/isle/hearth/village.js';
import { WAKES } from './blocks.js';

const IDLE = { warmer: 'warm', heart: 'wait', child: 'look' };
const RING = WELL.r + 1.1, SPEED = 2.5, LOOK_TIME = 3;
const gap = (p, x, z) => Math.hypot(p.x - x, p.z - z);

export function makePeople(group, villagers, optionalModel, disposeModel, greeted) {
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
      file.scene.traverse(child => { if (child.isMesh) child.castShadow = child.receiveShadow = true; });
      model.add(file.scene);
      const rig = { figure, model, mixer, clips, action: null, gesture: null, ring: null, awakeTime: 0 };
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

  function followWell(rig, dt) {
    const { position } = rig.model;
    const angle = rig.ring ?? Math.atan2(position.z - WELL.z, position.x - WELL.x);
    const next = rig.ring === null ? angle : angle + SPEED * dt / RING;
    const x = WELL.x + RING * Math.cos(next), z = WELL.z + RING * Math.sin(next);
    const d = gap(position, x, z), u = Math.min(1, SPEED * dt / (d || 1));
    const yaw = d > 1e-6 ? Math.atan2(x - position.x, z - position.z) : rig.model.rotation.y;
    position.x += (x - position.x) * u;
    position.z += (z - position.z) * u;
    position.y = land(position.x, position.z) ?? position.y;
    rig.model.rotation.y = yaw;
    if (u === 1 || rig.ring !== null) rig.ring = next;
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
        if (awake) rig.awakeTime += dt;
        else if (rig.awakeTime > 0) {
          rig.gesture = rig.ring = null;
          rig.awakeTime = 0;
          atHome(model, figure);
        }
        if (awake && run.part === 'hearth' && run.hero && !rig.gesture && clips.has('greet') &&
            !greeted.has(figure.name) && gap(model.position, run.hero.x, run.hero.z) <= 4) {
          greeted.add(figure.name);
          rig.gesture = 'greet';
          play(rig, 'greet', true);
        }
        if (!rig.gesture) {
          const running = awake && figure.name === 'child' && rig.awakeTime >= LOOK_TIME && clips.has('run');
          if (running && dt > 0) followWell(rig, dt);
          play(rig, awake ? running ? 'run' : IDLE[figure.name] : 'stone');
        }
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
