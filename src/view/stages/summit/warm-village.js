import { ending } from './closing.js';

const afterFrame = () => new Promise(resolve => requestAnimationFrame(() => setTimeout(resolve, 0)));

// The stream can finish behind the supper set. Prepare the real village and
// each optional villager separately, without holding up either cut or Skip.
export function warmVillage({ owner, warmUp, parallel }, picture, plain, supper, nextFrame = afterFrame) {
  const ready = new WeakSet(), presented = new WeakSet();
  let active, worker;
  function live(a) {
    return active === a && a.owner.live && owner() === a.owner && picture() === a.picture &&
      !a.picture.hidden && !!a.full.group.parent && !!ending(a.run);
  }

  function stop() {
    const a = active;
    active = null;
    if (!a || !a.owner.live || picture() !== a.picture || !a.full.group.parent) return;
    if (a.masked) {
      a.full.group.visible = !a.picture.hidden;
      plain.visible = !!a.picture.hidden;
    }
    for (const { model, stand } of a.muted) {
      model.visible = true;
      stand.visible = false;
    }
  }

  async function consume(a) {
    while (live(a) && a.todo.length) {
      await nextFrame();
      if (!live(a)) return;
      const { root, meshes } = a.todo.shift();
      // The stream owns these textures. Do not keep them in the stage's
      // uploaded set once the stream has released this picture.
      const job = {
        get live() { return live(a) && (root === a.full.group || root.parent === a.full.group); },
        omit: supper, batch: 3
      };
      if (!job.live) continue;
      try {
        if (await warmUp(meshes, nextFrame, job) && job.live) ready.add(root);
      } catch {
        // Retain the simple picture or the stone stand-in. A synchronous
        // retry here would stop the very picture we are trying to protect.
      }
    }
  }
  function pump() {
    if (!worker && active?.todo.length && live(active)) {
      worker = consume(active).finally(() => {
        worker = null;
        return pump();
      });
    }
    return worker;
  }

  // A house already on screen stays there. That does not prove the material
  // is ready under the title lights, so still warm it when possible.
  function prepare(a, root, skip) {
    if (ready.has(root)) return false;
    if (a.parallel) {
      const meshes = [];
      function collect(o) {
        if (skip?.has(o)) return;
        if (o.geometry && o.material) meshes.push(o);
        for (const child of o.children) if (child !== o.userData.shadowTwin) collect(child);
      }
      collect(root);
      a.todo.push({ root, meshes });
    }
    return !presented.has(root);
  }

  function update(run, visible) {
    const current = picture();
    if (active && (active.run !== run || !live(active))) stop();
    const full = current?.own;
    if (!full?.group.parent || current.hidden) return;
    const rigs = full.people.rigs;
    if (!ending(run)) {
      if (visible && full.group.visible) {
        presented.add(full.group);
        for (const { model } of rigs) if (model.visible) presented.add(model);
      }
      return;
    }
    if (!active) {
      const stage = owner();
      if (!stage?.live) return;
      active = { run, owner: stage, picture: current, full, parallel: parallel(), todo: [], seen: new Set(), muted: new Set() };
      active.masked = prepare(active, full.group, new Set(rigs.map(rig => rig.model)));
    }
    const a = active;
    for (const rig of rigs) {
      if (a.seen.has(rig.model)) continue;
      a.seen.add(rig.model);
      if (prepare(a, rig.model)) {
        rig.model.visible = false;
        rig.stand.visible = true;
        a.muted.add(rig);
      }
    }
    // Only the frame can reveal an object. A late promise never changes a
    // new run, and a cold Continue at the titles can draw immediately.
    if (a.masked) {
      a.masked = !ready.has(full.group);
      full.group.visible = !a.masked;
      plain.visible = a.masked;
    }
    for (const rig of a.muted) if (ready.has(rig.model)) {
      rig.model.visible = true;
      rig.stand.visible = false;
      a.muted.delete(rig);
    }
    return pump();
  }
  return { update, stop };
}
