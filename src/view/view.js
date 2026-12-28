// Puts the picture together: reads the state of the sim, never changes it.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { defaultWorld, shared, stone, toon, viewState } from './light.js';
import { makeMood, air } from './mood.js';
import { STAGES } from './stages/index.js';
import { makeHero } from './hero.js';
import { lightGlow } from './shard.js';
import { makeFoes } from './foes.js';
import { makeEffects, WEAPON_COLOR } from './effects.js';
import { makePost } from './post.js';
import { makeShadowTwins } from './shadows.js';
import { createPace } from './pace.js';
import { faces } from './face.js';
import { MEMORY, batchCost, chooseTier, highest, pictureTiers, startTier } from './tiers.js';
import { makeWarmUp, materials, textures } from './warm.js';
import { holdDeletes } from './programs.js';

// Every place loads the kit and a hero: the apprentice (hero.glb), or the model its stage names (`hero: 'keeper'`).
const COMMON = ['kit', 'faces'];
// The guardian's optional maps may come this long after his body; later, he is plain stone for the stage.
const MAP_WAIT = 4000;
const heroFile = name => STAGES[name].hero ?? 'hero';
// A stage may also carry other bodies for the hero (`bodies: ['keeper']`) and say per run which one is shown
// (`bodyOf(run)`): the isle's memories are played as young Halden.
const bodyFiles = name => STAGES[name].bodies ?? [];

// Bytes of one texel: channels by format times bytes by type.
const CHANNELS = { [THREE.RedFormat]: 1, [THREE.RedIntegerFormat]: 1, [THREE.RGFormat]: 2, [THREE.RGIntegerFormat]: 2, [THREE.RGBFormat]: 3 };
const SIZE = { [THREE.UnsignedByteType]: 1, [THREE.ByteType]: 1, [THREE.HalfFloatType]: 2, [THREE.UnsignedShortType]: 2, [THREE.ShortType]: 2 };
const texelBytes = t => t.type === THREE.UnsignedInt101111Type ? 4 : (CHANNELS[t.format] ?? 4) * (SIZE[t.type] ?? 4);

function dispose(roots, uploaded) {
  const resources = new Set();
  function material(m) {
    if (resources.has(m)) return;
    resources.add(m);
    textures(m, t => { if (!t.isRenderTargetTexture && t !== defaultWorld) resources.add(t); });
  }
  for (const root of roots) root.traverse(o => {
    if (o.geometry) resources.add(o.geometry);
    if (o.skeleton) resources.add(o.skeleton);
    if (o.isInstancedMesh) resources.add(o);
    materials(o, material);
  });
  if (uploaded) for (const t of uploaded) if (!t.isRenderTargetTexture && t !== defaultWorld) resources.add(t);
  for (const resource of resources) {
    resource.dispose();
    resource.image?.close?.();                            // a decoded picture outlives its texture
  }
}

const lerp = (a, b, t) => a + (b - a) * t;
/** A Keeper's blow kicks the eye as hard as it stops the world: by its hit-stop, from the arsenal record. */
function kicker(rig) {
  // One kick for one blow, however many foes it meets: the weight is the blow's, not the crowd's.
  let kicked = null;
  return (run, e, share) => {
    const move = run.hero.move;
    if (!move || move.name !== e.move || kicked === run.hero.from) return;
    kicked = run.hero.from;
    const power = Math.min(1, move.freeze / 10);
    rig.kick((.2 + power * 1.1) * share);
    rig.shake(power * power * 1.2 * share);
  };
}
const SHADOW_SHAKE = { rake: .3, back: .3, crush: .8, leap: 1.1, rush: .5, sweep: .45, breath: .6, pillars: .45, last: 1.2 };
// A message, not a timer: timers of a page in the background run once a second.
const channel = new MessageChannel(), waiting = [];
channel.port1.onmessage = () => waiting.shift()();
const yieldTask = () => new Promise(resolve => { waiting.push(resolve); channel.port2.postMessage(0); });
const visible = () => document.hidden ? new Promise(resolve => {
  const look = () => { if (!document.hidden) { document.removeEventListener('visibilitychange', look); resolve(); } };
  document.addEventListener('visibilitychange', look);
}) : undefined;
function makeBreathe(onWait) {
  let started = performance.now();
  return async () => {
    if (performance.now() - started < 12) return;
    onWait?.();
    await yieldTask();
    started = performance.now();
  };
}

export async function createView(canvas, rig, { quality = null, picture = 'auto', pace = createPace({ sharp: quality !== null }) } = {}) {
  // The lab's depth test of the hero (heroSeen): its small picture and materials, made on first use.
  const seeing = {};
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', depth: false, stencil: false });
  // A program deleted before its parallel link is done waits for it (programs.js).
  holdDeletes(renderer.getContext());
  renderer.info.autoReset = false;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  const loader = new GLTFLoader(), cache = new Map(), mood = makeMood();
  let moodNow = null;
  // shadow.glb is Meshopt-packed (EXT_meshopt_compression) to keep the vigil's models in budget.
  loader.setMeshoptDecoder(MeshoptDecoder);
  const scene = new THREE.Scene(), post = makePost(renderer), effects = makeEffects();
  const sun = new THREE.DirectionalLight(0xffffff, 1);
  sun.castShadow = true;
  sun.shadow.bias = -.0006;
  sun.shadow.normalBias = .035;
  sun.shadow.radius = 1.6;
  Object.assign(sun.shadow.camera, { near: 1, far: 150 });
  scene.add(sun, sun.target, effects.group);
  // Big casters throw their shadow with a lighter twin (shadows.js); new bodies are looked for twice a second.
  const twins = makeShadowTwins(sun, null);
  let twinScan = 0;
  const gl = renderer.getContext(), eye = new THREE.PerspectiveCamera(48, 1, .1, 1400), aim = new THREE.Vector3();
  let stage, hero, bodies = {}, foes, roots, uploaded, show = false, reach = 30, onCue, pending = Promise.resolve();
  let later = null, stageDepth = null, lateBodies = null;
  const LATE_TRIES = 4;
  // The stage's work that outlives a call (warm-ups of later files): dropped before anything of the stage is disposed.
  let job = null;
  const kick = kicker(rig);
  let width, tall, phone, tier, costs = [], selecting = false, lastRun, lastMix, lastCalm;
  const hidden = {};
  let memory = { shadows: 0, textures: 0, buffers: 0 };
  const readSize = () => {
    width = canvas.clientWidth || innerWidth;
    tall = canvas.clientHeight || innerHeight;
  };
  const rows = () => pictureTiers(width, tall, devicePixelRatio, phone);

  function setTier(row) {
    tier = row;
    post.resize(row.w, row.h, row);
    lightGlow(post.grade.uGlow.value);                    // the light blade carries its look in colour without the glow
    sun.shadow.mapSize.set(row.shadow, row.shadow);
  }

  // Targets, shadow maps and textures together stay in the budget (the contract's count: the canvas has its own cap).
  const fits = row => post.bytesFor(row.w, row.h, row) + row.shadow ** 2 * 8 + memory.textures <= (phone ? MEMORY.phone : MEMORY.other);

  function resize() {
    readSize();
    rig.resize(width, tall);
    if (!show || selecting) return;
    const list = rows();
    setTier(list[quality ?? highest(list, fits, tier.index)]);      // a bigger window may not fit the tier it had
    if (canvas.width !== tier.w || canvas.height !== tier.h) renderer.setSize(tier.w, tier.h, false);
  }

  async function waitForCard() {
    const fence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    if (!fence) throw new Error('The graphics context was lost during loading');
    gl.flush();
    try {
      let status;
      while ((status = gl.clientWaitSync(fence, 0, 0)) === gl.TIMEOUT_EXPIRED) await yieldTask();
      if (status === gl.WAIT_FAILED) throw new Error('Could not wait for the graphics card');
    } finally {
      gl.deleteSync(fence);
    }
  }

  function asset(name) {
    if (cache.has(name)) return cache.get(name);
    const file = { total: 0, bytes: 0, done: false, progress: new Set() };
    cache.set(name, file);
    file.ready = (async () => {
      const response = await fetch(`./${name}.glb`);
      if (!response.ok) throw new Error(`Could not fetch ${name}.glb: ${response.status}`);
      file.total = Number(response.headers.get('Content-Length'));
      const reader = response.body.getReader(), chunks = [];
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        chunks.push(value);
        file.bytes += value.length;
        for (const report of file.progress) report();
      }
      const bytes = new Uint8Array(file.bytes);
      let offset = 0;
      for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.length; }
      file.done = true;
      for (const report of file.progress) report();
      return bytes.buffer;
    })().catch(error => { cache.delete(name); throw error; });
    return file;
  }

  const optionalVillagers = globalThis.VILLAGER_FILES ?? [];
  async function optionalModel(name, signal) {
    if (!optionalVillagers.includes(name)) return null;
    const response = await fetch(`./${name}.glb`, { signal });
    if (!response.ok) return null;
    const data = await response.arrayBuffer();
    if (data.byteLength < 12 || new DataView(data).getUint32(0, true) !== 0x46546c67) return null;
    return loader.parseAsync(data, './');
  }

  async function fetchStage(name, progress) {
    const names = [...new Set([heroFile(name), ...bodyFiles(name), ...COMMON, ...STAGES[name].files])], files = names.map(asset);
    let last = 0;
    const report = () => {
      const totals = files.every(f => f.total > 0);
      const ratio = totals ? files.reduce((sum, f) => sum + Math.min(f.bytes, f.total), 0) / files.reduce((sum, f) => sum + f.total, 0)
        : files.filter(f => f.done).length / files.length;
      last = Math.max(last, ratio * .5);
      progress(last);
    };
    if (progress) {
      for (const f of files) f.progress.add(report);
      report();
    }
    try {
      const bytes = await Promise.all(files.map(f => f.ready));
      progress?.(.5);
      return Object.fromEntries(names.map((name, i) => [name, bytes[i]]));
    } finally {
      for (const f of files) f.progress.delete(report);
    }
  }

  /** The faces, actors and cloth checks a place left (globalThis registries): none may keep a disposed object. */
  function forget() {
    for (const key of Object.keys(faces.live)) delete faces.live[key];
    for (const key of Object.keys(globalThis.__actors ?? {})) delete globalThis.__actors[key];
    for (const key of Object.keys(globalThis.__clothChecks ?? {})) delete globalThis.__clothChecks[key];
  }

  function drop(name) {
    if (!stage || stage.name !== name) return;
    if (job) job.live = false;
    foes.dispose?.();
    scene.remove(stage.group, foes.group);
    for (const body of Object.values(bodies)) scene.remove(body.group, body.world);
    effects.place(null);
    effects.reset();
    shared.uWorld.value = defaultWorld;
    shared.uArea.value.set(0, 0, 1, 1);
    shared.uFire.value.set(0, 0, 0, 0);
    shared.uShard.value.set(0, 0, 0, 0);
    shared.uRose.value.set(0, 0, 0, 0);
    shared.uStorm.value = 0;
    forget();
    faces.source = null;
    defaultWorld.dispose();
    dispose([...roots, effects.group], uploaded);
    effects.group.traverse(o => { if (o.customDepthMaterial) delete o.customDepthMaterial; });
    stage.dispose();
    post.drop();
    sun.shadow.map?.dispose();
    sun.shadow.map = null;
    renderer.renderLists.dispose();
    if (show) rig.place(null);
    stage = hero = foes = roots = uploaded = null;
    bodies = {};
    later = stageDepth = lateBodies = job = null;
    lastRun = null;
    costs = [];
    memory = { shadows: 0, textures: 0, buffers: 0 };
    show = false;
    laterAsked = false;
  }

  function clearBodies() { foes.reset(); effects.reset(); for (const body of Object.values(bodies)) body.reset(); }

  /** The body the run wants shown: the stage's own hero, or another it carries; the rest are hidden. */
  function chooseBody(run) {
    const want = bodies[stage.bodyOf?.(run)] ?? bodies.main;
    if (want === hero) return;
    hero.group.visible = hero.world.visible = false;
    hero = want;
    hero.group.visible = hero.world.visible = true;
    rig.body?.(hero.height);
    effects.body(hero.height);
  }

  async function load(name, progress) {
    let last = 0;
    const report = value => { last = Math.max(last, value); progress(last); };
    report(0);
    const bytes = await fetchStage(name, report);
    if (stage) drop(stage.name);
    readSize();
    phone = matchMedia('(pointer: coarse)').matches && Math.min(width, tall) < 700;

    let steps = 0;
    const breathe = makeBreathe(() => { if (last < .8) report(.79 - .22 / (1 + ++steps * .08)); });
    const files = {};
    // A stage owns its depth variants so the renderer can release them with the other programs.
    const depth = new THREE.MeshDepthMaterial();
    let nextStage, nextHero, nextFoes, nextBodies = {};
    try {
      for (const [file, data] of Object.entries(bytes)) {
        files[file] = await loader.parseAsync(data, './');
        await breathe();
      }
      const parts = {};
      files.kit.scene.traverse(o => { if (o.isMesh) parts[o.name] = o; });
      faces.source = files.faces.scene;
      // The faces, actors and cloth checks of the place before are gone with it: none may be looked at or acted on.
      forget();
      const kit = { renderer, shared, toon, stone, effects, rig, parts, phone, optionalModel, disposeModel: model => dispose([model]), cue: e => { if (show && !selecting) onCue?.(e); } };
      const spec = STAGES[name], stageFiles = Object.fromEntries(spec.files.map(file => [file, files[file]]));
      report(.69);
      nextStage = await spec.build(kit, stageFiles, breathe);
      // Tavi's lantern and Flick come with the places that load them (the isle), not with the prologue's first screen.
      nextHero = await makeHero(files[heroFile(name)], parts.h_blade, nextStage.ground, breathe, effects, { lantern: files.lantern, flick: files.flick });
      nextBodies = { main: nextHero };
      for (const file of bodyFiles(name)) {
        nextBodies[file] = await makeHero(files[file], parts.h_blade, nextStage.ground, breathe, effects);
        nextBodies[file].group.visible = nextBodies[file].world.visible = false;
      }
      nextFoes = await makeFoes({ kinds: spec.foes, parts, files: stageFiles, ground: nextStage.ground, cue: kit.cue,
        stage: nextStage, effects, hammer: nextHero.hammer, spear: nextHero.spear }, breathe);
    } catch (error) {
      const built = [nextStage?.group, ...Object.values(nextBodies).flatMap(b => [b.group, b.world]), nextHero?.group, nextHero?.world, ...Object.values(files).map(f => f.scene)];
      dispose(built.filter(Boolean));
      nextStage?.dispose();
      forget();
      faces.source = null;
      depth.dispose();
      shared.uWorld.value = defaultWorld;
      shared.uArea.value.set(0, 0, 1, 1);
      throw error;
    }
    stage = nextStage;
    hero = nextHero;
    bodies = nextBodies;
    foes = nextFoes;
    uploaded = new Set();
    job = { live: true, uploaded };
    const bodyRoots = Object.values(bodies).flatMap(b => [b.group, b.world]);
    for (const root of [stage.group, ...bodyRoots, foes.group, effects.group]) root.traverse(o => {
      if (o.isMesh && o.castShadow) o.customDepthMaterial ??= depth;
    });
    roots = [stage.group, ...bodyRoots, foes.group, ...Object.values(files).map(f => f.scene)];
    reach = stage.reach ?? 30;
    // A stage under a low sun asks for more bias: light that grazes the land draws stripes of its own shadow.
    sun.shadow.bias = stage.shadowBias?.[0] ?? -.0006;
    sun.shadow.normalBias = stage.shadowBias?.[1] ?? .035;
    Object.assign(sun.shadow.camera, { left: -reach, right: reach, top: reach, bottom: -reach });
    sun.shadow.camera.updateProjectionMatrix();
    scene.add(stage.group, ...bodyRoots, foes.group);
    effects.place(stage);
    mood.set(stage.mood, 0);
    report(.8);
    try {
      await yieldTask();
      await preparePicture(breathe, report, true);
      clearBodies();
    } catch (error) {
      drop(name);
      depth.dispose();
      throw error;
    }
    stageDepth = depth;
    // Until the later files come, the stage keeps its still guardian; they are asked for after the first picture.
    if (STAGES[name].later?.length) stage.guardianBody?.(false);
    report(1);
  }

  /**
   * The stage's later files (the moving guardian) load behind the first picture. His bodies are built aside, out of
   * the pool; the optional maps are chosen once (they come, or he stays plain stone); the bodies are warmed; only then
   * do they join the pool, in the same moment the still guardian gives way. Until then he stays a statue.
   */
  function fetchLater(tries = 0) {
    const files = STAGES[stage?.name]?.later ?? [];
    if (!files.length || later) return later;
    const owner = stage, ownFoes = foes, own = job;
    ownFoes.fetchMaps?.();                               // the maps come along with the body file
    later = Promise.all(files.map(async name => {
      let made = lateBodies?.[name];
      if (!made) {
        const data = await asset(name).ready;
        if (!own.live) return;
        const file = await loader.parseAsync(data, './');
        made = own.live ? await ownFoes.attach?.(name, file, yieldTask) ?? [] : [];
        if (!own.live || !made.length) { dispose([file.scene]); return; }
        roots.push(file.scene);
        for (const f of made) for (const root of [f.group, f.world]) root?.traverse(o => {
          if (o.isMesh && o.castShadow) o.customDepthMaterial ??= stageDepth;
        });
        (lateBodies ??= {})[name] = made;                  // a retry warms these again, it builds no others
      }
      const meshes = [];
      for (const f of made) for (const root of [f.group, f.world]) root?.traverse(o => { if (o.geometry) meshes.push(o); });
      try {
        // Decided once, before any program is made: with the maps, or plain stone for good.
        const maps = await ownFoes.chooseMaps(MAP_WAIT);
        if (!own.live) return;
        // What he becomes at his end (both sides' parts) is built now, in slices between pictures, and warmed with him.
        for (const f of made) await f.prepare?.(yieldTask);
        if (!own.live) return;
        meshes.length = 0;
        for (const f of made) for (const root of [f.group, f.world]) root?.traverse(o => { if (o.geometry) meshes.push(o); });
        for (const f of made) f.useMaps?.(maps);
        // Behind play every big picture goes up between two pictures of its own.
        const frame = () => new Promise(resolve => requestAnimationFrame(() => setTimeout(resolve, 0)));
        if (!await warmUp(meshes, makeBreathe(), own, undefined, frame)) return;
        // The card finishes the warm draws before he can be drawn in play: a run that waits for him starts only then.
        await waitForCard();
        if (!own.live) return;
      } catch (error) {
        if (!own.live) return;
        if (tries < LATE_TRIES) throw error;
        console.error(error);
        // The last try readies him in one go, while the statue still shows: a stop, if any, falls here and not at
        // the wake. A guardian nobody sees would be worse than that one stop.
        try {
          warmUp.now(meshes, own);
        } catch (again) {
          console.error(again);
        }
        console.warn('The guardian was readied in one go after his warm-up failed: the picture may have stopped once');
      }
      delete lateBodies[name];
      ownFoes.publish(made);
      owner.guardianBody?.(true);
      accountMemory();
    })).catch(error => {
      if (!own.live) return;
      later = null;
      console.error(error);
      // Ask again a little later; a run that waits for the body (view.ready) asks at once.
      if (tries < LATE_TRIES) setTimeout(() => { if (own.live && !later) fetchLater(tries + 1); }, 2000 * 2 ** tries);
      throw error;
    });
    later.catch(() => {});
    return later;
  }

  const at = new THREE.Vector3(), right = new THREE.Vector3(), up = new THREE.Vector3(), center = new THREE.Vector3();
  let time = 0;
  const stats = { calls: 0, triangles: 0 }, frame = { hero: at };
  let pixels = 0;

  function place({ hero: h }, mix) { at.set(lerp(h.px, h.x, mix), lerp(h.py, h.y, mix), lerp(h.pz, h.z, mix)); }

  // A film's wide shot (the first fire's sunrise over the isle) sees far past the box round the hero: for it the box
  // grows over all the land the shot sees, and the sun's eye stands back to hold it, so no edge of the box and no
  // shadow of what lies past its far plane shows. Only in that film; play keeps its box.
  let filmReach = 0;
  function boxFor(r) {
    Object.assign(sun.shadow.camera, { left: -r, right: r, top: r, bottom: -r, near: 1, far: r > reach ? 600 : 150 });
    sun.shadow.camera.updateProjectionMatrix();
  }
  function shadow(yaw) {
    const r = filmReach || reach, back = filmReach ? 280 : 75;
    sun.shadow.radius = shared.uShadowRadius.value;
    // Move the shadow box in whole texels so its edges stay still.
    center.set(Math.sin(yaw), 0, Math.cos(yaw)).multiplyScalar(filmReach ? 0 : 12).add(at);
    const direction = shared.uSun.value;
    right.set(direction.z, 0, -direction.x).normalize();
    if (!right.lengthSq()) right.x = 1;
    up.copy(direction).cross(right).normalize();
    const texel = r * 2 / tier.shadow, a = center.dot(right), b = center.dot(up);
    center.addScaledVector(right, Math.round(a / texel) * texel - a).addScaledVector(up, Math.round(b / texel) * texel - b);
    sun.target.position.copy(center);
    sun.position.copy(center).addScaledVector(direction, back);
    sun.target.updateMatrixWorld();
  }

  /** `live` is true only on the real render path of play; still shots, warm-ups and lab draws pass false. */
  function updatePicture(run, camera, mix, dt, real, calm, scale, detail = 1, live = false) {
    chooseBody(run);
    hero.dress(stage.shore?.look ?? null);               // a scene's look of the hero (the shore), never the rules'
    // The leap meets the brow in this picture. The King catches the Keeper's already posed hammer.
    const finishing = run.stepName === 'colossus' && run.enemies.some(e => e.type === 'colossus' && e.state === 'finish');
    viewState.calm = calm;
    if (finishing) foes.update(run, mix, dt, real, camera);
    hero.update(run, at.x, at.y, at.z, dt, real, mix, stage.heroPose?.(run, at, mix, hero));
    if (!finishing) foes.update(run, mix, dt, real, camera);
    hero.covered?.(!!(stage.camera?.coverActive?.(run) && stage.camera.cover(run, camera.position) ||
      [...foes.live.values()].some(f => f.type === 'colossus' && f.uniforms.uHiddenPiece.value >= 0)));
    const last = run.level === 'vigil' && run.enemies.find(e => e.type === 'shadow' && e.move === 'last' && e.state === 'tell');
    post.grade.uDoom.value = last ? Math.min(1, (last.stateTick + mix) / 22) : 0;
    const side = Math.sqrt(scale);
    frame.width = Math.max(1, Math.floor(tier.w * side));
    frame.tall = Math.max(1, Math.floor(tier.h * side));
    frame.camera = camera; frame.time = time; frame.dt = dt; frame.real = real;
    frame.mix = mix; frame.calm = calm; frame.tier = tier; frame.detail = detail; frame.live = live;
    effects.update(run, frame);
    frame.heroBones = hero.bones;
    stage.update(run, frame);
    // A stage whose sky follows the run (the isle's hour by its fires) names the mood it wants; a change blends.
    const wanted = stage.moodOf?.(run);
    // A mood marked `cut` (a memory's gold, and the hour it leaves for) comes at once, as a cut of a film.
    if (wanted && wanted !== moodNow) { mood.set(wanted, moodNow && !wanted.cut && !moodNow.cut ? stage.moodBlend ?? 8 : 0); moodNow = wanted; }
    stage.fade?.(camera.position, at, real);
    effects.finish(dt);
  }

  function shot({ run, at: from, to, lens }) {
    clearBodies();                                        // every run counts its foes from one
    eye.layers.set(0);
    eye.aspect = tier.w / tier.h;
    eye.fov = lens ?? 48;
    eye.position.fromArray(from);
    eye.lookAt(aim.fromArray(to));
    eye.updateProjectionMatrix();
    eye.updateMatrixWorld();
    at.set(run.hero.x, run.hero.y, run.hero.z);
    updatePicture(run, eye, 1, 0, 0, true, 1);
    shadow(Math.atan2(aim.x - eye.position.x, aim.z - eye.position.z));
  }

  function sceneTextures() {
    const found = new Set(uploaded), checked = new Set();
    found.add(shared.uWorld.value);
    const visit = m => {
      if (checked.has(m)) return;
      checked.add(m);
      textures(m, t => found.add(t));
    };
    scene.traverse(o => {
      materials(o, visit);
      if (o.skeleton?.boneTexture) found.add(o.skeleton.boneTexture);
    });
    return found;
  }

  function accountMemory() {
    let total = 0, shadows = 0, buffers = 0;
    for (const t of sceneTextures()) {
      if (!t.image?.width) continue;
      total += t.image.width * t.image.height * texelBytes(t) * (t.generateMipmaps ? 4 / 3 : 1);
    }
    const attributes = new Set();
    const count = a => { if (a) attributes.add(a.isInterleavedBufferAttribute ? a.data : a); };
    scene.traverse(o => {
      if (o.shadow?.map) shadows += o.shadow.map.width * o.shadow.map.height * 8;
      if (o.geometry) {
        count(o.geometry.index);
        for (const a of Object.values(o.geometry.attributes)) count(a);
      }
      if (o.isInstancedMesh) { count(o.instanceMatrix); count(o.instanceColor); }
    });
    for (const a of attributes) buffers += a.array.byteLength;
    memory = { textures: Math.round(total), shadows, buffers };
  }

  const warmUp = makeWarmUp({ renderer, scene, eye, target: () => post.scene });

  async function warmDraws(output, breathe, report) {
    const meshes = [], own = job;
    scene.traverse(o => { if (o.geometry) meshes.push(o); });
    for (const texture of sceneTextures()) {
      uploaded.add(texture);
      if (!texture.isRenderTargetTexture) renderer.initTexture(texture);
      await breathe();
    }
    if (!await warmUp(meshes, breathe, own, report)) throw new Error('The place was left while it was warming up');
    await post.compileOutput();
    post.render(scene, eye, tier.w, tier.h, output);
    await waitForCard();
  }

  async function preparePicture(breathe, report, warm, again = true) {
    accountMemory();
    const list = rows(), old = tier;
    let top = highest(list, fits);
    const first = list[startTier(list, fits, quality)];
    const measured = [], output = new THREE.WebGLRenderTarget(1, 1, { depthBuffer: false });
    const setup = row => { setTier(row); output.setSize(row.w, row.h); };
    selecting = true;
    try {
      setup(first);
      shot(stage.views[0]);
      if (warm) await warmDraws(output, breathe, report);
      accountMemory();                                      // the warm-up made bone textures
      top = highest(list, fits);
      // Never more than a 60 Hz slot: the rate may be disturbed by loading, and steady 30 is not a goal.
      let chosen = quality !== null ? first : await chooseTier(list, picture, Math.min(1000 / 60, 1000 * pace.every / pace.rate), async row => {
        setup(row);
        let worst = 0;
        for (let i = 0; i < stage.views.length; i++) {
          shot(stage.views[i]);
          post.render(scene, eye, tier.w, tier.h, output);
          await waitForCard();
          const ms = await batchCost(async () => {
            await visible();
            await breathe();
            const start = performance.now();
            for (let j = 0; j < 4; j++) {
              post.render(scene, eye, tier.w, tier.h, output);
              if (j < 3 && performance.now() - start > 24) await breathe();
            }
            await waitForCard();
            return document.hidden ? Infinity : (performance.now() - start) / 4;
          });
          worst = Math.max(worst, ms);
          measured.push({ tier: row.index, view: i, ms });
        }
        report(.99);
        return worst;
      }, top, fits);
      readSize();
      const now = rows();
      if (now[chosen.index].w !== chosen.w || now[chosen.index].h !== chosen.h) {
        if (again) return await preparePicture(breathe, report, false, false);      // turned or resized meanwhile
        chosen = now[quality ?? highest(now, fits, chosen.index)];     // turned again: what fits now
      }
      setup(chosen);
      shot(stage.views[0]);
      post.render(scene, eye, tier.w, tier.h, output);
      await waitForCard();
      costs = measured;
      accountMemory();
    } catch (error) {
      if (show) setTier(old);
      throw error;
    } finally {
      output.dispose();
      selecting = false;
    }
  }

  // On a retina computer screen (a fine pointer: not a phone, not a tablet) the pictures hold 1.5 pixels to the CSS
  // pixel while the ladder gives up detail; once detail is at its least, the pixels go too, so a slow card keeps its rhythm.
  const fine = typeof matchMedia === 'function' && matchMedia('(pointer: fine)').matches;
  const floorScale = () => phone || !fine || devicePixelRatio < 1.5 || !tier || pace.detail <= .4 ? 0 : Math.min(1, 2.25 * width * tall / (tier.w * tier.h));
  // ?stats: one line in a corner (tier, pixels drawn of the screen's, ladder step, draws, triangles), for the author to read out.
  const statsLine = typeof location !== 'undefined' && new URLSearchParams(location.search).has('stats') ? (() => {
    const line = document.createElement('div');
    line.style.cssText = 'position:fixed;left:6px;top:6px;z-index:99;font:12px/1.3 monospace;color:#fff;background:#0009;padding:3px 6px;pointer-events:none';
    document.body.append(line);
    return line;
  })() : null;
  let statsAt = 0;
  let laterAsked = false;
  function present(run, mix, dt, real, calm, live = false) {
    const camera = rig.camera, scale = Math.max(pace.scale, floorScale());
    updatePicture(run, camera, mix, dt, real, calm, scale, pace.detail, live);
    // Drawn under the screen's own size the picture gets a light sharpening in the grade.
    post.grade.uSharp.value = fine && !phone && frame.width < width * devicePixelRatio * .95 ? .32 : 0;
    if ((twinScan -= real || dt || 0) <= 0) { twinScan = .5; twins.scan([scene]); }
    shadow(rig.yaw);
    renderer.info.reset();
    post.render(scene, camera, frame.width, frame.tall);
    if (show && !laterAsked) {
      laterAsked = true;
      fetchLater();
    }
    stats.calls = renderer.info.render.calls;
    stats.triangles = renderer.info.render.triangles;
    pixels = Math.sqrt(frame.width * frame.tall / (width * tall));
    const now = performance.now();
    if (statsLine && now - statsAt > 500) {
      statsAt = now;
      statsLine.textContent = `tier ${tier.index} · ${frame.width}x${frame.tall} of ${Math.round(width * devicePixelRatio)}x${Math.round(tall * devicePixelRatio)} (${pixels.toFixed(2)}x) · step ${pace.step} · detail ${pace.detail} · ${stats.calls} draws · ${Math.round(stats.triangles / 1000)}k tri${pace.slow ? ' · slow' : ''}`;
    }
  }

  const view = {
    renderer, scene, resize,
    get stage() { return stage; },
    /** The hero's bones by full name: what a cloak on him lies on (src/view/cloth.js). */
    get heroBones() { return hero?.bones ?? null; },
    fetch(name) { return fetchStage(name).then(() => undefined); },
    /** Resolves when the run can be drawn: a run that starts at the guardian waits for his body. */
    ready(run) {
      return STAGES[stage?.name]?.waitsFor?.(run) ? fetchLater() ?? Promise.resolve() : Promise.resolve();
    },
    load(name, progress = () => {}) {
      const next = pending.then(() => load(name, progress));
      pending = next.catch(() => {});
      return next;
    },
    drop(name) {
      const next = pending.then(() => drop(name));
      pending = next.catch(() => {});
      return next;
    },
    show(name, run) {
      if (stage?.name !== name) throw new Error(`Stage ${name} is not loaded`);
      view.setMood(stage.mood);
      moodNow = stage.moodOf?.(run) ?? null;
      if (moodNow) view.setMood(moodNow);
      rig.place(stage.camera, stage.ground);
      rig.body?.(hero.height);                            // the eye follows a man of the model's own height
      effects.body(hero.height);
      effects.place(stage);
      show = true;
      resize();
      pace.place();
      view.reset(run, true);
    },
    setPicture(mode) {
      const next = pending.then(async () => {
        picture = mode;
        if (!stage || quality !== null) return tier?.index;
        try {
          await preparePicture(makeBreathe(), () => {}, false);
        } finally {
          if (show) {
            resize();
            pace.place();
            if (lastRun) {
              // The measured pictures moved doors, cloth and lights: let them settle back before the one picture of a pause.
              clearBodies();
              stage.reset?.(lastRun, false);
              place(lastRun, lastMix);
              for (let i = 0; i < 40; i++) updatePicture(lastRun, rig.camera, lastMix, 1 / 60, 1 / 60, true, pace.scale, pace.detail);
              present(lastRun, lastMix, 0, 0, lastCalm);
            }
          }
        }
        return tier.index;
      });
      pending = next.catch(() => {});
      return next;
    },
    /** Lab only: every draw of one picture of the place, with what it drew and where. */
    /**
     * Lab only: the drawn surface under each `[x, z, y]`: the highest of what a ray down from `from` over y meets within
     * `far` (stone, decks, the rock, a land drawn as it is) and the land's mesh where its shader lifts it (a stage's
     * `userData.drawnLand`). Grass, water, smoke, bodies and shadow twins are no surface. null: nothing within reach.
     * With `from` 1.8 and `far` 1.2 it finds drawn stone at body height instead. `names`: `[top, mesh name, uv]` each.
     */
    surfaces(points, { from = .6, far = 1.2, names = false } = {}) {
      // The toys are solids of their own in the rules (toys.js), not the land's stone.
      const NOT = /grass|water|sea|foam|flame|smoke|spark|fog|cloud|sky|life|effect|flower|bush|aura|glow|light|toys/i;
      const solid = [], lands = [];
      scene.updateMatrixWorld(true);
      stage.group.traverseVisible(o => {
        if (o.userData.drawnLand) lands.push(o.userData.drawnLand);
        if (!o.isMesh || o.isSkinnedMesh || o.userData.isShadowTwin || o.userData.drawnLandMesh || NOT.test(o.name) || NOT.test(o.parent?.name ?? '')) return;
        const m = Array.isArray(o.material) ? o.material[0] : o.material;
        if (m?.transparent || m?.depthWrite === false || m?.isShaderMaterial) return;
        solid.push(o);
      });
      const ray = new THREE.Raycaster(), down = new THREE.Vector3(0, -1, 0), start = new THREE.Vector3();
      ray.far = far;
      return points.map(([x, z, y]) => {
        ray.set(start.set(x, y + from, z), down);
        const hit = ray.intersectObjects(solid, false)[0];
        let top = hit ? hit.point.y : -Infinity, what = hit?.object.name ?? null;
        for (const land of lands) { const g = land(x, z); if (g <= y + from && g >= y + from - far && g > top) [top, what] = [g, 'land']; }
        const found = Number.isFinite(top) ? Math.round(top * 1000) / 1000 : null;
        return names ? [found, what, hit?.uv ? [+hit.uv.x.toFixed(3), +hit.uv.y.toFixed(3)] : null] : found;
      });
    },
    /**
     * Lab only: what is drawn at body height AT each point ([x, z, y]): [mesh name, ways] or null. The point stands
     * inside a drawn body (a way's first hit, four ways round at `at` m over y, is a back face; `ways` how many) or a
     * drawn surface passes within `near` m of it (ways 4). For the places the rules close: a downward ray from inside a trunk sees nothing, its faces look out.
     */
    drawnAt(points, { at = 1, near = .3, open = [], fresh = false, fit = 0 } = {}) {
      // The closed bodies' triangles in world space on a grid of 2 m cells, made once (`fresh` makes it again): a
      // raycaster over the merged forest ran the page out. Open shells (`open`, by name) are left out: a sheet seen
      // from behind is no body, and the land is judged by its own height.
      const CELL = 2;
      if (fresh || !seeing.tris) {
        const NOT = /grass|water|sea|foam|flame|smoke|spark|fog|cloud|sky|life|effect|flower|bush|aura|glow|light|toys/i;
        const tris = [], names = [], cells = new Map(), v = new THREE.Vector3(), m4 = new THREE.Matrix4(), inst = new THREE.Matrix4();
        scene.updateMatrixWorld(true);
        stage.group.traverseVisible(o => {
          if (!o.isMesh || o.isSkinnedMesh || o.userData.isShadowTwin || NOT.test(o.name) || NOT.test(o.parent?.name ?? '')) return;
          const what = o.name || o.parent?.name || 'mesh';
          if (open.includes(what)) return;
          const mat = Array.isArray(o.material) ? o.material[0] : o.material;
          if (!mat || mat.transparent || mat.depthWrite === false) return;
          const pos = o.geometry.attributes.position, index = o.geometry.index;
          if (!pos) return;
          const count = index ? index.count : pos.count, copies = o.isInstancedMesh ? o.count : 1;
          for (let c = 0; c < copies; c++) {
            m4.copy(o.matrixWorld);
            if (o.isInstancedMesh) { o.getMatrixAt(c, inst); m4.multiply(inst); }
            for (let i = 0; i + 2 < count; i += 3) {
              const t = tris.length / 9;
              let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
              for (let k = 0; k < 3; k++) {
                v.fromBufferAttribute(pos, index ? index.getX(i + k) : i + k).applyMatrix4(m4);
                tris.push(v.x, v.y, v.z);
                x0 = Math.min(x0, v.x); x1 = Math.max(x1, v.x); z0 = Math.min(z0, v.z); z1 = Math.max(z1, v.z);
              }
              names.push(what);
              for (let cx = Math.floor(x0 / CELL); cx <= Math.floor(x1 / CELL); cx++) for (let cz = Math.floor(z0 / CELL); cz <= Math.floor(z1 / CELL); cz++) {
                const key = cx * 100003 + cz;
                let list = cells.get(key);
                if (!list) cells.set(key, list = []);
                list.push(t);
              }
            }
          }
        });
        seeing.tris = { tris: new Float32Array(tris), names, cells };
      }
      const { tris, names, cells } = seeing.tris;
      // The nearest triangle a horizontal ray from (x, y, z) along (dx, dz) meets within `far`: [distance, back face?, t].
      const cast = (x, y, z, dx, dz, far) => {
        let best = null;
        const seen = new Set();
        for (let s = 0; s <= far + CELL; s += CELL / 2) {
          const key = Math.floor((x + dx * s) / CELL) * 100003 + Math.floor((z + dz * s) / CELL);
          for (const t of cells.get(key) ?? []) {
            if (seen.has(t)) continue;
            seen.add(t);
            const o = t * 9, ax = tris[o], ay = tris[o + 1], az = tris[o + 2];
            const e1x = tris[o + 3] - ax, e1y = tris[o + 4] - ay, e1z = tris[o + 5] - az;
            const e2x = tris[o + 6] - ax, e2y = tris[o + 7] - ay, e2z = tris[o + 8] - az;
            // Moller-Trumbore with the ray (dx, 0, dz): p = d x e2.
            const px = -dz * e2y, py = dz * e2x - dx * e2z, pz = dx * e2y;
            const det = e1x * px + e1y * py + e1z * pz;
            if (Math.abs(det) < 1e-12) continue;
            const inv = 1 / det, tx = x - ax, ty = y - ay, tz = z - az;
            const u = (tx * px + ty * py + tz * pz) * inv;
            if (u < 0 || u > 1) continue;
            const qx = ty * e1z - tz * e1y, qy = tz * e1x - tx * e1z, qz = tx * e1y - ty * e1x;
            const w = (dx * qx + dz * qz) * inv;
            if (w < 0 || u + w > 1) continue;
            const d = (e2x * qx + e2y * qy + e2z * qz) * inv;
            if (d <= 0 || d > far || best && d >= best[0]) continue;
            // The face's normal e1 x e2 along the ray: a back face is met from inside.
            const nx = e1y * e2z - e1z * e2y, nz = e1x * e2y - e1y * e2x;
            best = [d, nx * dx + nz * dz > 0, t];
          }
          if (best && best[0] < s - CELL) break;
        }
        return best;
      };
      // Inside: a way's first hit is a back face of a closed body (16 m: the widest drawn body round a walked place is
      // the Elder's foot, 14 m). Each answer: [name, ways of four] or null; fewer than three of four ways is told, a
      // closed mesh that may be open after all. A surface within `near` answers at once.
      // `fit`: WOULD HE FIT there (the player's own question at a closed place)? Not, when a closed body stands within
      // `fit` m of the point at knee, waist or head height (16 ways round), or the point is inside one: then the name.
      if (fit) {
        const ROUND = Array.from({ length: 16 }, (_, k) => [Math.cos(k * Math.PI / 8), Math.sin(k * Math.PI / 8)]);
        return points.map(([x, z, y]) => {
          for (const h of [.5, 1, 1.6]) for (const [dx, dz] of ROUND) {
            const hit = cast(x, y + h, z, dx, dz, fit);
            if (hit) return [names[hit[2]], 4];
          }
          let backs = 0, name = null;
          for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
            const hit = cast(x, y + at, z, dx, dz, 16);
            if (hit?.[1]) { backs++; name ??= names[hit[2]]; }
          }
          return backs ? [name, backs] : null;
        });
      }
      return points.map(([x, z, y]) => {
        let backs = 0, name = null;
        for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const hit = cast(x, y + at, z, dx, dz, 16);
          if (!hit) continue;
          if (hit[0] <= near) return [names[hit[2]], 4];
          if (hit[1]) { backs++; name ??= names[hit[2]]; }
        }
        return backs ? [name, backs] : null;
      });
    },
    /** A film that wants the wide shadow box (`metres`, half its side), or 0 for play's own. */
    filmShadow(metres) {
      if (metres === filmReach) return;
      filmReach = metres;
      boxFor(metres || reach);
    },
    /** Lab only: the meshes of a name, whether they and every parent are shown, their triangles and bounds. */
    /** Lab only: how much of the hero the eye truly sees, by the depth test, not by colours: the world drawn into a
     *  small picture (depth only, the rims' soft cut-out left out: it never hides him), then the hero in one key colour
     *  over it. `{ seen, whole }` in pixels of 160x90; whole is his size there with nothing in front. */
    heroSeen() {
      if (!stage || !hero) return null;
      const W = 160, H = 90, cam = rig.camera;
      seeing.target ??= new THREE.WebGLRenderTarget(W, H, { depthBuffer: true });
      seeing.key ??= new THREE.MeshBasicMaterial({ color: 0xff0000 });
      seeing.depth ??= new THREE.MeshBasicMaterial({ colorWrite: false });
      seeing.pixels ??= new Uint8Array(W * H * 4);
      // Every body root is kept for the key pass (the one shown is the hero's, the rest hide themselves): not the stage,
      // the foes, the effects or the sun.
      const mine = new Set(scene.children.filter(o => o !== stage.group && o !== foes.group && o !== effects.group && !o.isLight && o !== sun.target));
      const kept = scene.children.map(o => [o, o.visible]), soft = [];
      // Left out of the world's depth: the soft rims (cut round the eye), what its shader cuts out on the line to him
      // (userData.cutOnLine: the cave hall's columns), and what only half hides (leaf cards cut by
      // their alpha, see-through things): drawn whole by one plain material they would hide him where the picture does not.
      stage.group.traverse(o => {
        const m = Array.isArray(o.material) ? o.material[0] : o.material;
        if (o.visible && (o.name === 'forest-rims' || o.userData?.cutOnLine || o.isMesh && (m?.alphaTest > 0 || m?.transparent || m?.depthWrite === false))) { soft.push(o); o.visible = false; }
      });
      const was = { target: renderer.getRenderTarget(), override: scene.overrideMaterial, background: scene.background, auto: renderer.autoClear,
        shadows: renderer.shadowMap.autoUpdate, hero: hero.group.visible, world: hero.world?.visible, clear: renderer.getClearColor(new THREE.Color()), alpha: renderer.getClearAlpha() };
      const count = () => { renderer.readRenderTargetPixels(seeing.target, 0, 0, W, H, seeing.pixels); let n = 0; for (let i = 0; i < W * H; i++) if (seeing.pixels[i * 4] > 200) n++; return n; };
      renderer.shadowMap.autoUpdate = false; renderer.autoClear = false; scene.background = null;
      renderer.setRenderTarget(seeing.target); renderer.setClearColor(0x000000, 1); renderer.clear(true, true, true);
      hero.group.visible = false; if (hero.world) hero.world.visible = false;
      scene.overrideMaterial = seeing.depth; renderer.render(scene, cam);
      hero.group.visible = true;
      for (const [o] of kept) o.visible = mine.has(o);
      if (hero.world) hero.world.visible = was.world;
      scene.overrideMaterial = seeing.key; renderer.render(scene, cam);
      const seen = count();
      // A great foe drawn see-through where she stands on the line (userData.seeThrough, the cave's Listener): the
      // pixels of him hidden by her alone are counted apart (`foe`), as the player sees him through her.
      const glass = [];
      stage.group.traverse(o => { if (o.userData?.seeThrough && o.visible) glass.push(o); });
      let foe = 0;
      if (glass.length) {
        renderer.clear(true, true, true);
        for (const [o, v] of kept) o.visible = v;
        for (const o of glass) o.visible = false;
        hero.group.visible = false; if (hero.world) hero.world.visible = false;
        scene.overrideMaterial = seeing.depth; renderer.render(scene, cam);
        hero.group.visible = true; if (hero.world) hero.world.visible = was.world;
        for (const [o] of kept) o.visible = mine.has(o);
        scene.overrideMaterial = seeing.key; renderer.render(scene, cam);
        foe = Math.max(0, count() - seen);
        for (const o of glass) o.visible = true;
      }
      renderer.clear(true, true, true); renderer.render(scene, cam);
      const whole = count();
      for (const [o, v] of kept) o.visible = v;
      for (const o of soft) o.visible = true;
      hero.group.visible = was.hero; if (hero.world) hero.world.visible = was.world;
      scene.overrideMaterial = was.override; scene.background = was.background; renderer.autoClear = was.auto; renderer.shadowMap.autoUpdate = was.shadows;
      renderer.setClearColor(was.clear, was.alpha); renderer.setRenderTarget(was.target);
      return { seen, whole, foe };
    },
    /** Lab only: the first drawn mesh on the line from `a` to `b` ({x, y, z}), by name and distance from `a`, or null. */
    firstHit(a, b) {
      scene.updateMatrixWorld(true);
      const from = new THREE.Vector3(a.x, a.y, a.z), way = new THREE.Vector3(b.x, b.y, b.z).sub(from), far = way.length();
      const ray = new THREE.Raycaster(from, way.normalize(), .05, far), meshes = [];
      stage.group.traverseVisible(o => { if (o.isMesh && !o.isSkinnedMesh && !/shaft|glow|spark|column|fog|smoke/i.test(o.name)) meshes.push(o); });
      // both sides, so a face seen from behind counts (the materials' own side is put back at once)
      const sides = meshes.map(o => { const m = Array.isArray(o.material) ? o.material[0] : o.material, was = m.side; m.side = THREE.DoubleSide; return [m, was]; });
      const hit = ray.intersectObjects(meshes, false)[0];
      for (const [m, was] of sides) m.side = was;
      if (!hit) return null;
      // whether the first face met is a back face (its normal along the ray: the ray starts inside, or the face is flipped)
      const n = hit.face ? hit.face.normal.clone().transformDirection(hit.object.matrixWorld) : null;
      if (n && hit.instanceId !== undefined && hit.object.getMatrixAt) { const m = new THREE.Matrix4(); hit.object.getMatrixAt(hit.instanceId, m); n.copy(hit.face.normal).transformDirection(m.premultiply(hit.object.matrixWorld)); }
      return { name: hit.object.name || hit.object.parent?.name || '?', at: Math.round(hit.distance * 100) / 100, back: !!n && n.dot(ray.ray.direction) > 0, instance: hit.instanceId ?? null, point: hit.point.toArray().map(v => Math.round(v * 10) / 10) };
    },
    find(name) {
      const out = [];
      scene.traverse(o => {
        if (o.name !== name) return;
        let shown = true;
        for (let p = o; p; p = p.parent) shown &&= p.visible;
        const g = o.geometry;
        if (g && !g.boundingSphere) g.computeBoundingSphere();
        out.push({ visible: o.visible, shown, inScene: !!o.parent, frustumCulled: o.frustumCulled, castShadow: o.castShadow, twin: !!o.userData.shadowTwin?.isMesh, depth: o.customDepthMaterial?.customProgramCacheKey?.().split('|')[1] ?? (o.customDepthMaterial ? 'plain' : null), count: g?.attributes.position?.count ?? 0, sphere: g?.boundingSphere ? [...g.boundingSphere.center.toArray(), g.boundingSphere.radius].map(v => Math.round(v)) : null });
      });
      return out;
    },
    /** Lab only: every program the renderer holds, by name and the material it was made for. */
    programs() {
      return (renderer.info.programs ?? []).map(p => ({ id: p.id, name: p.name, used: p.usedTimes, key: p.cacheKey }));
    },
    /** Lab only: how many programs, geometries and textures the renderer holds now (a rise tells what a frame built). */
    held: () => ({ programs: renderer.info.programs?.length ?? 0, geometries: renderer.info.memory.geometries, textures: renderer.info.memory.textures }),
    /** Lab only: the lighter shadow bodies, `[{ name, body, shadow }]`; `twins(false)` gives each body its own back. */
    twins(on) {
      if (on !== undefined) twins.use(on, [scene]);
      return twins.list([scene]);
    },
    /** The lab's look at bodies alone: every effect (sparks, trails, rings, cracks) hidden or shown. */
    showEffects(on) { effects.group.visible = Boolean(on); },
    draws() {
      const list = [], direct = renderer.renderBufferDirect;
      renderer.renderBufferDirect = function (camera, scene, geometry, material, object, group) {
        const target = renderer.getRenderTarget();
        const index = geometry.index ? geometry.index.count : geometry.attributes.position?.count ?? 0;
        const count = Math.min(index, geometry.drawRange.count) * (object.isInstancedMesh ? object.count : geometry.isInstancedBufferGeometry ? geometry.instanceCount : 1);
        list.push({ name: object.name || object.parent?.name || '', kind: object.type, material: material.type + (material.name ? ` ${material.name}` : ''),
          pass: target === post.scene ? 'world' : target === null ? 'screen' : target === sun.shadow.map ? 'shadow' : 'post',
          triangles: Math.round(count / 3), parent: object.parent?.name || object.parent?.type || '', path: (() => { const names = []; for (let o = object; o && names.length < 6; o = o.parent) names.push(o.name || o.type); return names.join('<'); })(), materialId: material.id, static: !object.isSkinnedMesh && object.matrixAutoUpdate === false,
          key: material.customProgramCacheKey?.().split('|')[0] ?? '',
          program: renderer.properties.get(material).currentProgram?.id ?? null,
          instances: object.isInstancedMesh ? object.count : geometry.isInstancedBufferGeometry ? geometry.instanceCount : 1,
          // Where it stands and how big, so an unnamed mesh can be found: its bounding sphere in the world, metres.
          at: (() => { if (!geometry.boundingSphere) geometry.computeBoundingSphere(); const s = geometry.boundingSphere.clone().applyMatrix4(object.matrixWorld); return [s.center.x, s.center.y, s.center.z, s.radius].map(v => Math.round(v * 10) / 10); })() });
        return direct.apply(this, arguments);
      };
      try {
        present(lastRun, lastMix ?? 1, 0, 0, true);
      } finally {
        renderer.renderBufferDirect = direct;
      }
      return list;
    },
    /** Lab only: leaves out of every picture the draws whose path (as draws() names it) contains `part`; '' puts all back. */
    hideDraws(part) {
      hidden.direct ??= renderer.renderBufferDirect;
      const direct = hidden.direct;
      if (!part) { renderer.renderBufferDirect = direct; return; }
      renderer.renderBufferDirect = function (camera, scene, geometry, material, object) {
        const names = [];
        for (let o = object; o && names.length < 6; o = o.parent) names.push(o.name || o.type);
        if (names.join('<').includes(part) || `#${material.id}` === part) return;
        return direct.apply(this, arguments);
      };
    },
    /** Lab only: the ways the card test draws this place. */
    ways: ['empty', 'full', 'drift', 'live-still', 'live-send', 'live-held', 'live', 'post-only', 'twice', 'tier0', 'full-again'],
    /** Lab only: switches to one way of drawing the still place; draw() puts one picture on the screen, cost() is
     *  what one picture costs the card in ms, done() puts everything back. */
    way(name) {
      const base = tier, camera = rig.camera, side = Math.sqrt(.55), auto = renderer.shadowMap.autoUpdate;
      const change = { part: { scale: .55 }, small: { tier: { ...base, w: Math.floor(base.w * side), h: Math.floor(base.h * side) } },
        'no-msaa': { tier: { ...base, samples: 0 } }, 'no-glow': { tier: { ...base, glow: false } },
        'no-shadow': { shadow: false }, tier0: { tier: rows()[0] } }[name] ?? {};
      setTier(change.tier ?? base);
      if (canvas.width !== tier.w || canvas.height !== tier.h) renderer.setSize(tier.w, tier.h, false);   // a real smaller picture
      renderer.shadowMap.autoUpdate = change.shadow !== false;
      const k = Math.sqrt(change.scale ?? 1), pw = Math.floor(tier.w * k), ph = Math.floor(tier.h * k);
      const nothing = new THREE.Scene();
      // post-only: the chain over an empty world; twice: the place drawn once more first, so its draws count double.
      // drift: the eye drifts and nothing else changes. live-still: every picture also updates the place as play does
      // (bodies, grass, effects); live-send: and the grass lists go to the card whole; live-held: the eye drifts and
      // all but the grass lists update; live: the eye drifts and everything updates, as in play.
      const from = { at: camera.position.clone(), turn: camera.quaternion.clone() };
      let tick = 0;
      const drift = () => {
        tick++;
        camera.position.copy(from.at);
        camera.position.x += Math.sin(tick / 30) * .5;
        camera.quaternion.copy(from.turn);
        camera.rotateY(Math.sin(tick / 45) * .08);
        camera.updateMatrixWorld();
      };
      const live = (moving, grass) => {
        if (moving) drift();
        frame.grass = grass;
        try {
          updatePicture(lastRun, camera, lastMix ?? 1, 1 / 60, 1 / 60, true, 1, 1);
        } finally {
          frame.grass = undefined;
        }
        shadow(rig.yaw);
        post.render(scene, camera, pw, ph);
      };
      const paint = {
        empty: () => { renderer.setRenderTarget(null); renderer.clear(); },
        drift: () => { drift(); post.render(scene, camera, pw, ph); },
        'live-still': () => live(false),
        'live-send': () => live(false, 'send'),
        'live-held': () => live(true, 'hold'),
        live: () => live(true),
        'post-only': () => post.render(nothing, camera, pw, ph),
        twice: () => {
          renderer.setRenderTarget(post.scene);
          renderer.render(scene, camera);
          post.render(scene, camera, pw, ph);
        }
      }[name] ?? (() => post.render(scene, camera, pw, ph));
      let calls = 0;
      const draw = () => {
        renderer.info.reset();
        paint();
        calls = renderer.info.render.calls;
      };
      return {
        draw,
        async cost(breathe) {
          draw();
          await waitForCard();
          return batchCost(async () => {
            await breathe();
            const start = performance.now();
            for (let j = 0; j < 10; j++) draw();
            await waitForCard();
            return document.hidden ? Infinity : (performance.now() - start) / 10;
          });
        },
        done() {
          camera.position.copy(from.at);
          camera.quaternion.copy(from.turn);
          camera.updateMatrixWorld();
          setTier(base);
          if (canvas.width !== base.w || canvas.height !== base.h) renderer.setSize(base.w, base.h, false);
          renderer.shadowMap.autoUpdate = auto;
        },
        size: { w: base.w, h: base.h, tier: base.index },
        get calls() { return calls; }
      };
    },
    setMood(value, seconds = 0) { mood.set(value, seconds); },
    /** For checks: the sun the air now holds and the one the run's hour wants (null where the stage has no hours). */
    day(run) {
      const want = stage?.moodOf?.(run) ?? null;
      return { sun: air.uSun.value.toArray(), want: want?.sun ?? null };
    },
    /** The run's own day back after a scene's light (the shore's, the menu's): the hour the stage wants for it, or its
     *  base light. Unlike setMood it also says which mood stands, so the hour is asked again in the next frames (laid
     *  under the stage's base light, the hour never came back: a violet haze over the whole first flight). */
    dayBack(run, seconds = 0) {
      const own = stage?.moodOf?.(run) ?? null;
      moodNow = own;
      mood.set(own ?? stage.mood, seconds);
    },
    setHourOverride(value, run) {
      if (!stage?.setHourOverride || run?.level !== stage.name) throw new Error('Hours are available on the isle only (?level=isle&lab).');
      stage.setHourOverride(value);
      moodNow = stage.moodOf(run);
      mood.set(moodNow, 0);
    },
    cue(callback) { onCue = callback; },
    onLost(callback) {
      canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); callback(e); });
    },
    /** Counts the memory of the picture again (a place that streams parts changes it while it plays). */
    measure() { if (stage) accountMemory(); return view.frame.bytes; },
    /** The largest picture of the tier in use, in pixels. */
    get size() { return { w: tier?.w, h: tier?.h, tier: tier?.index }; },
    get frame() {
      const { shadows, textures, buffers } = memory;
      return { level: tier?.index, scale: pace.scale, detail: pace.detail, every: pace.every, slow: pace.slow,
        ...pace.stats, ...stats, pixels, costs,
        bytes: { targets: post.bytes() + shadows, textures, buffers: buffers + canvas.width * canvas.height * 8 } };
    },
    reset(run, fresh) {
      clearBodies();
      stage.reset?.(run, fresh);
      rig.reset(run.hero);
    },
    event(e, run, calmly) {
      effects.event(e, run);
      foes.event(e, run);
      stage.event(e, run, calmly);
      const near = e.x === undefined ? 1 : Math.max(0, 1 - Math.hypot(e.x - run.hero.x, e.z - run.hero.z) / 16);
      switch (e.type) {
        // The isle's first look at its mountain: the eye turns to the bowl's smoke and widens for a moment (calm
        // players too: it is slow and the keys keep their way).
        case 'wayHint': effects.wayHint(run.hero, e); break;
        case 'firstLook': rig.glance(new THREE.Vector3(e.x, e.y, e.z)); break;
        // Back in the Hearth after another fire: the eye turns to the camp fire with the lit windows behind it.
        case 'hearthLook': rig.glance(new THREE.Vector3(e.x, e.y, e.z), { long: 3, back: 9, up: 3.4 }); break;
        // The Hearth's camp fire takes: the eye turns to it (a player walking on to the people missed it behind him).
        case 'stoneKnock': effects.knock?.(e); break;
        case 'warmCatch': effects.warmBreath?.(e); break;
        // The tall one wakes in his sight: her stone breaks in dust, and the eye turns to her.
        case 'heartWakes': effects.knock?.(e); effects.knock?.({ ...e, y: e.y - .6 }); rig.glance(new THREE.Vector3(e.x, e.y, e.z), { long: 2.4, back: 7, up: 2.2 }); break;
        case 'hearthFire': rig.glance(new THREE.Vector3(e.x, (e.y ?? run.hero.y) + 1.4, e.z), { long: 2.6, back: 8, up: 3 }); break;
        // Back from a memory: the eye stands behind him as he stands (the meadow turns him to the Hearth's way).
        case 'memory': if (e.over) rig.reset(run.hero); break;
        case 'deedLook': rig.glance(new THREE.Vector3(e.x, e.y, e.z), { long: e.long, lens: 52 }); break;
        case 'wayLook': {
          const [first, ...rest] = e.path.map(p => new THREE.Vector3(p.x, p.y, p.z));
          rig.glance(first, { path: rest, long: 4.8, lens: 54 });
          break;
        }
        case 'hit':
          if (e.bite) hero.bite?.(e.bite);
          if (e.move) kick(run, e, .5);
          else { rig.shake(e.index === 2 ? .42 : .20); rig.kick(e.index === 2 ? .9 : .35); }
          break;
        // A blow on the ground (whirl, hammer, fall, Dawn) kicks the eye when it lands, hit or not; a cut when it hits.
        case 'swing':
          // keeper-weapons: the hammer's chain grows to its finisher; a tap kicks lightly, the third more, the great
          // smash shakes the stone.
          if (e.move && e.shape === 'circle') kick(run, e, e.move === 'smash' && e.weapon === 'hammer' && !e.heavy ? (e.at >= 2 ? .75 : .4) : 1);
          if (e.heavy) rig.shake(.8);
          break;
        // The spear leaves the Keeper's hand; a new one kindles in it.
        case 'throw': hero.thrown?.(); break;
        // A switch blow (keeper-weapons) bursts in the new weapon's colour, so one sees it is not a plain first tap.
        case 'windup':
          if (e.swap) {
            const h = run.hero, color = WEAPON_COLOR[e.weapon] ?? WEAPON_COLOR.sword;
            effects.sparks(h.x, h.y + 1.2, h.z, 26, color, 6.5);
            effects.bits.add('star', h.x, h.y + 1.3, h.z, { size: 2.6, life: .22, color: color.map(c => c * 1.6) });
            rig.kick(.5);
          }
          break;
        case 'deathImpact': rig.shake(e.part === 'chest' ? .95 : .6); break;
        case 'hurt': hero.hurt(e.harm); rig.shake(e.harm === 'heavy' ? .9 : e.harm === 'light' ? .35 : .6); break;
        case 'ward': if (e.ended) hero.hurt(); break;
        case 'strike':
          if (e.enemyType === 'warden') rig.shake(e.move === 'stones' ? .4 : .75 * near);
          else if (e.enemyType === 'shadow') rig.shake(SHADOW_SHAKE[e.move] * near);
          else if (e.enemyType === 'colossus') rig.shake((e.move === 'sweep' ? .65 : 1) * near);
          break;
        case 'stride': if (e.enemyType === 'colossus') rig.shake(.2 * near); break;
        case 'felled': rig.shake(.8); break;
        case 'roar': rig.shake(1.1); break;
        case 'kneel': rig.shake(.7); break;
        case 'slain': rig.shake(1.4); break;
        case 'stone': rig.shake(.4 * near); break;
        case 'crash': rig.shake(.5 * near); break;
        // While the bridge falls behind the hero, the ground trembles.
        case 'crumble': rig.shake(.12 * near); break;
      }
    },
    /** The eye follows on every step of the clock, drawn or not: where you walk depends on where you look. */
    follow(run, mix, real, calm) {
      if (!show) return;
      place(run, mix);
      stage.shot?.(run, rig, at, real, calm);              // a stage's own short shots, from the run's beats
      rig.update(run, at.x, at.y, at.z, real, calm);
      // A great foe close by is seen through where he stands between the eye and the hero (not in a film's shot).
      shared.uSee.value.set(at.x, at.y + .8, at.z, rig.shot?.on > 0 ? 0 : rig.see ?? rig.under ?? 0);
    },
    render(run, mix, dt, real, calm) {
      if (!show || selecting) return;
      time += dt;
      shared.uTime.value = time;
      mood.update(real);
      place(run, mix);
      const { uHurt, uFadeOut } = post.grade, down = run.status === 'down';
      uHurt.value += ((run.hero.immune > 40 ? 1 : down ? .8 : 0) - uHurt.value) * Math.min(1, real * 9);
      uFadeOut.value += ((down && run.downTick > 55 ? 1 : 0) - uFadeOut.value) * Math.min(1, real * 7);
      present(run, mix, dt, real, calm, true);
      lastRun = run; lastMix = mix; lastCalm = calm;
    },
    screen(x, y, z, out) {
      out.set(x, y, z).project(rig.camera);
      return { x: (out.x * .5 + .5) * width, y: (.5 - out.y * .5) * tall, ahead: out.z < 1 };
    }
  };
  return view;
}
