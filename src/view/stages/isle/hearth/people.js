import { AnimationMixer, Group, LoopOnce } from 'three';
import { land } from '../../../../levels/isle/hearth/land.js';
import { WAKES } from './blocks.js';

const IDLE = { warmer: 'warm', heart: 'wait', child: 'look' };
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
      const rig = { figure, model, mixer, clips, action: null, gesture: null };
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
