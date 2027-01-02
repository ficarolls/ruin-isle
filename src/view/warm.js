// Readies meshes for play behind the picture: no shader program, texture or bone texture is first made in play.
import * as THREE from 'three';

export function textures(material, add) {
  for (const value of Object.values(material)) if (value?.isTexture) add(value);
  for (const uniforms of [material.uniforms, material.userData.uniforms]) {
    if (uniforms) for (const { value } of Object.values(uniforms)) if (value?.isTexture) add(value);
  }
}

export function materials(o, visit) {
  if (Array.isArray(o.material)) for (const m of o.material) visit(m);
  else if (o.material) visit(o.material);
  if (o.customDepthMaterial) visit(o.customDepthMaterial);
  if (o.customDistanceMaterial) visit(o.customDistanceMaterial);
}

/**
 * The promise's value, or null once `ms` have passed (a failure is null at once). The choice is made once: a value
 * that comes after it goes to `late` and is used for nothing.
 */
export function byDeadline(promise, ms, late = () => {}) {
  return new Promise(resolve => {
    let chosen = false;
    const choose = value => { chosen = true; clearTimeout(timer); resolve(value); };
    const timer = setTimeout(() => { if (!chosen) choose(null); }, ms);
    promise.then(value => {
      if (!chosen) choose(value ?? null);
      else if (value) late(value);
    }, () => { if (!chosen) choose(null); });
  });
}

const tick = () => new Promise(resolve => setTimeout(resolve, 10));

// Some meshes first appear after a lit foreground has left. Compile and draw
// with the lights of that next picture. Never leave the foreground hidden
// while waiting for a program, a texture or another frame.
function portion(job, work) {
  // `job.scene()` sets another place's picture (its lights key the programs) and returns what puts this one back.
  if (job.scene) {
    const back = job.scene();
    try { return work(); } finally { back(); }
  }
  const group = job.omit;
  if (!group) return work();
  const visible = group.visible;
  try {
    group.visible = false;
    return work();
  } finally {
    group.visible = visible;
  }
}

/**
 * `warmUp(meshes, breathe, job, report)`: every program the meshes need (the scene pass into `target()`, which keys
 * programs on its colour space and tone, and the sun's depth pass) is compiled in parallel and waited for, program by
 * program; then one real unseen draw uploads buffers, bone textures and the rest. The spare eye sees one batch at a
 * time, the sun's shadow pass too (it draws what the eye's layers see).
 *
 * Between batches the page may draw a real picture, so each batch is one synchronous piece that shows, layers and
 * binds only for itself and puts back exactly what it found. `job` belongs to the stage: once `job.live` is false
 * (the stage is dropped, before anything is disposed) nothing more touches the renderer, and the answer is false.
 * Textures it uploads go into `job.uploaded`, the stage's own list.
 */
export function makeWarmUp({ renderer, scene, eye, target, wait = tick }) {
  const WARM = 31;

  // A program can finish only on the card; three's compileAsync looks at each material's current program, which may
  // have changed meanwhile (a two-sided see-through material has a back and a front one), so the very programs are kept.
  function keep(programs, material) {
    const program = renderer.properties.get(material).currentProgram;
    if (program) programs.add(program);
  }
  // `step` hears the finished share: on a first visit the card may work for half a minute, and that is no silence.
  async function finished(programs, job, step = () => {}) {
    const all = programs.size;
    for (;;) {
      if (!job.live) return false;
      if (renderer.getContext().isContextLost?.()) throw new Error('The graphics context was lost while warming up');
      for (const program of programs) if (program.usedTimes <= 0 || program.isReady()) programs.delete(program);
      step(all ? 1 - programs.size / all : 1);
      if (!programs.size) return true;
      await wait();
    }
  }

  // One synchronous batch: the meshes and every hidden parent shown, the lights and the eye on the warm layer, the
  // scene target bound; all of it back as found afterwards, also when three throws.
  function drawBatch(list, render) {
    const target0 = renderer.getRenderTarget(), face = renderer.getActiveCubeFace(), level = renderer.getActiveMipmapLevel();
    const eyeMask = eye.layers.mask, lights = [], shown = [], saved = [], counts = new Map(), shadowEyes = [];
    try {
      scene.traverse(o => { if (o.isLight) { lights.push([o, o.layers.mask]); o.layers.enable(WARM); } });
      // A shadow camera that sees a layer of its own (the isle's lighter shadow bodies, view/twins.js) is tested by its
      // own layers, not the eye's: for the warm-up it too sees only the batch.
      for (const [o] of lights) if (o.shadow?.camera) { shadowEyes.push([o.shadow.camera.layers, o.shadow.camera.layers.mask]); o.shadow.camera.layers.set(WARM); }
      // A body's lighter shadow twin (view/shadows.js) is drawn with it: it may have come after the list was taken, and
      // then the body casts no shadow of its own and the twin's depth program would first be made in play.
      for (const mesh of list.flatMap(m => m.userData?.shadowTwin?.isMesh ? [m, m.userData.shadowTwin] : [m])) {
        for (let o = mesh; o && o !== scene; o = o.parent) if (!o.visible) { o.visible = true; shown.push(o); }
        const g = mesh.geometry;
        saved.push([mesh, mesh.layers.mask, mesh.frustumCulled, mesh.count]);
        if (!counts.has(g)) counts.set(g, [g.instanceCount, g.drawRange.count]);
        mesh.layers.enable(WARM);
        mesh.frustumCulled = false;
        if (g.isInstancedBufferGeometry) g.instanceCount = 1;
        if (mesh.isInstancedMesh) mesh.count = 1;
        if (g.drawRange.count === 0) g.drawRange.count = 3;
      }
      eye.layers.set(WARM);
      renderer.setRenderTarget(target());
      render();
    } finally {
      for (const [o, mask, culled, count] of saved) {
        o.layers.mask = mask;
        o.frustumCulled = culled;
        if (o.isInstancedMesh) o.count = count;
      }
      for (const [g, [instances, draw]] of counts) {
        if (g.isInstancedBufferGeometry) g.instanceCount = instances;
        g.drawRange.count = draw;
      }
      for (const o of shown) o.visible = false;
      for (const [o, mask] of lights) o.layers.mask = mask;
      for (const [layers, mask] of shadowEyes) layers.mask = mask;
      eye.layers.mask = eyeMask;
      renderer.setRenderTarget(target0, face, level);
      // The sun's map now holds one batch: the next picture draws it whole, also when the shadow is held still.
      renderer.shadowMap.needsUpdate = true;
    }
  }

  function texturesOf(meshes) {
    const found = new Set(), checked = new Set();
    for (const mesh of meshes) {
      materials(mesh, m => { if (!checked.has(m)) { checked.add(m); textures(m, t => found.add(t)); } });
      if (mesh.skeleton?.boneTexture) found.add(mesh.skeleton.boneTexture);
    }
    return [...found].filter(t => !t.isRenderTargetTexture);
  }

  // Mesh by mesh: a material shared by several kinds of mesh (instanced, coloured, plain) has a program for each, and
  // after a compile of them all together only the last one is its current program.
  function compileBatch(list, programs) {
    const target0 = renderer.getRenderTarget(), face = renderer.getActiveCubeFace(), level = renderer.getActiveMipmapLevel();
    try {
      renderer.setRenderTarget(target());
      for (const mesh of list) {
        const children = mesh.children;
        mesh.children = [];
        try {
          for (const material of renderer.compile(mesh, eye, scene)) keep(programs, material);
        } finally {
          mesh.children = children;
        }
      }
    } finally {
      renderer.setRenderTarget(target0, face, level);
    }
  }

  /**
   * The same in one synchronous go, with no wait for the card: the programs, the textures and one real unseen draw
   * (the scene pass and the sun's). Whatever the card has not finished stops this call, not a later picture.
   */
  function now(meshes, job) {
    if (!job.live) return false;
    for (const mesh of meshes) if (mesh.skeleton && !mesh.skeleton.boneTexture) mesh.skeleton.computeBoneTexture();
    compileBatch(meshes, new Set());
    for (const texture of texturesOf(meshes)) { renderer.initTexture(texture); job.uploaded?.add(texture); }
    drawBatch(meshes, () => renderer.render(scene, eye));
    return true;
  }

  // A big picture is uploaded with its mipmaps in a task of its own, apart from the other uploads and draws.
  const big = texture => (texture.image?.width ?? 0) * (texture.image?.height ?? 0) >= 512 * 512;

  /** `settle` waits after each big upload (behind play: till the next picture); the loading picture needs none. */
  return Object.assign(async function warmUp(meshes, breathe, job, report = () => {}, settle = breathe) {
    if (!job.live) return false;
    const programs = new Set();
    const compileCount = job.batch ?? 12, drawCount = job.batch ?? 16;
    for (const mesh of meshes) if (mesh.skeleton && !mesh.skeleton.boneTexture) mesh.skeleton.computeBoneTexture();
    // The scene pass's programs, made at once inside the call: the target counts only for it.
    for (let i = 0; i < meshes.length; i += compileCount) {
      if (!job.live) return false;
      portion(job, () => compileBatch(meshes.slice(i, i + compileCount), programs));
      await breathe();
    }
    if (!await finished(programs, job, share => report(.8 + .06 * share)) || !job.live) return false;
    report(.86);
    for (const texture of texturesOf(meshes)) {
      if (!job.live) return false;
      if (big(texture)) await settle();
      if (!job.live) return false;
      renderer.initTexture(texture);
      job.uploaded?.add(texture);
      await (big(texture) ? settle() : breathe());
    }
    report(.90);
    // Then the batches are drawn unseen, twice. The first time draws nothing: each draw of the scene pass and of the
    // sun's depth pass is readied as a parallel compile of the very material and object three would draw, in the
    // pass's own state (target, colour space, side, the depth material as the shadow pass set it up). The second time
    // draws for real, with every program ready: it uploads buffers, bone textures and the rest without a wait.
    const direct = renderer.renderBufferDirect;
    function ready(camera, _scene, _geometry, material, object) {
      const own = object.material, children = object.children;
      object.material = material;
      object.children = [];
      try {
        for (const m of renderer.compile(object, camera, scene)) keep(programs, m);
      } finally {
        object.material = own;
        object.children = children;
      }
    }
    for (const dry of [true, false]) {
      for (let i = 0; i < meshes.length; i += drawCount) {
        if (!job.live) return false;
        if (dry) renderer.renderBufferDirect = ready;
        try {
          portion(job, () => drawBatch(meshes.slice(i, i + drawCount), () => renderer.render(scene, eye)));
        } finally {
          renderer.renderBufferDirect = direct;
        }
        if (!dry) report(.92 + .04 * Math.min(1, (i + drawCount) / meshes.length));
        await breathe();
      }
      if (!await finished(programs, job, share => { if (dry) report(.90 + .02 * share); })) return false;
    }
    return true;
  }, { now });
}
