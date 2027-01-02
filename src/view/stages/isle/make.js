// The pictures of a level of parts: one sky, one sea and the plain picture of every part, always; the full picture of
// the part the hero is in, streamed one at a time over its plain one. Each part gives its picture as one record in
// src/view/stages/isle/<part>/: its shapes, its own things (`build`), its shots of the lab's look and its vista.
import * as THREE from 'three';
import { createRun, step } from '../../../sim.js';
import { floor as support } from '../../../levels/ground.js';
import { makeSky } from '../../sky.js';
import { makeSea } from '../meadow/sky.js';
import { createStream } from './stream.js';
import { partGeometry, seaGeometry, shapeGeometry } from './shapes.js';
import { prepareStrips, stripDraw } from './strips.js';
import { mood as yardMood, NIGHT_MOON } from './mood.js';
import { AIR, LIVE } from '../../light.js';
import { air as airUniforms } from '../../mood.js';
import { eyeFor } from './camera.js';
import { makeWind } from './wind.js';
import { makeWarm } from './warm.js';
import { makeToys } from '../../toys.js';
import { makePillars } from './pillars.js';

const SEA = 0, GROUND = 2;
const FIRE_COLOR = [1, .39, .105];
const TINT = /* glsl */`varying vec3 vTint; varying vec3 vN;\n`, TINT_ATTRIBUTE = 'attribute vec3 _tint;\n';
const TINT_VERTEX = 'vTint = _tint; vN = normalize(mat3(modelMatrix) * objectNormal);';

// The view only starts a blend when the mood object changes. A bend may return the same values in a fresh object.
function samePatch(a, b) {
  if (a === b) return true;
  if (!a || !b || typeof a !== 'object' || typeof b !== 'object') return false;
  const keys = Object.keys(a);
  return keys.length === Object.keys(b).length && keys.every(key => samePatch(a[key], b[key]));
}

// Plain: the true shapes in a few flat colours, faces told apart by light alone. Tops a little warmer than sides.
// A plain picture made later: begun after this many frames of play, at most this many milliseconds a frame.
const LATER = { after: 30, ms: 4 };
const PLAIN_TINTS = {
  ground: [.35, .34, .32], floor: [.27, .27, .29], pool: [.23, .26, .28], stair: [.38, .37, .35], deck: [.41, .39, .37],
  tower: [.43, .42, .39], post: [.37, .36, .34], cliff: [.24, .24, .26], lift: [.26, .34, .36],
  // The parts far away: pale and cool, the air does the rest.
  far: [.36, .37, .4], trunk: [.34, .31, .3], crown: [.42, .44, .42], hole: [.2, .2, .24], wreck: [.3, .27, .25], temple: [.4, .4, .43]
};
const PLAIN = /* glsl */`
float top = smoothstep(.55, .9, vN.y);
diffuseColor.rgb = vTint * mix(.86, 1.04, top);`;

// Full: the same shapes with the streamed grid. The grid is a data tile: red lines, green grain, blue dots at each metre.
const FULL = /* glsl */`
vec3 w = pow(abs(vN), vec3(4.)); w /= w.x + w.y + w.z;
vec4 g = texture2D(uGrid, vAt.zy * .25) * w.x + texture2D(uGrid, vAt.xz * .25) * w.y + texture2D(uGrid, vAt.xy * .25) * w.z;
float top = smoothstep(.55, .9, vN.y);
vec3 base = vTint * 1.1 * mix(vec3(.84, .86, .92), vec3(1.04, 1.02, .98), top) * (.88 + .2 * g.g);
// Height reads at a glance: every 5 m a faint band on the walls, so a drop is measured before the jump.
float band = 1. - smoothstep(.0, .06, abs(fract(vAt.y / 5.) - .5) * 2. - .94);
base *= 1. - .07 * band * (1. - top);
diffuseColor.rgb = mix(base, base * .55, g.r * mix(.65, .9, top)) + g.b * .06 * top;
// Contact shadow at the foot of every wall: a soft dark where it meets the ground.
ao = mix(.72, 1., smoothstep(.0, 1.2, vAt.y - uFoot));`;

/** The smoke round closed boxes: the four upright faces of each, from under the sea to 60 m, each vertex with its
 *  distances (m) to the two ends of its face, for the soft corners. */
function smokeGeometry(boxes) {
  const pos = [], nor = [], ends = [], index = [], Y0 = -12, Y1 = 60;
  for (const b of boxes) {
    const faces = [
      [[b.x0, b.z1], [b.x1, b.z1], [0, 1]], [[b.x1, b.z0], [b.x0, b.z0], [0, -1]],
      [[b.x1, b.z1], [b.x1, b.z0], [1, 0]], [[b.x0, b.z0], [b.x0, b.z1], [-1, 0]]
    ];
    for (const [[ax, az], [bx, bz], [nx, nz]] of faces) {
      const length = Math.hypot(bx - ax, bz - az), i = pos.length / 3;
      pos.push(ax, Y0, az, bx, Y0, bz, bx, Y1, bz, ax, Y1, az);
      for (let k = 0; k < 4; k++) nor.push(nx, 0, nz);
      ends.push(0, length, length, 0, length, 0, 0, length);
      index.push(i, i + 1, i + 2, i, i + 2, i + 3);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('ends', new THREE.Float32BufferAttribute(ends, 2));
  g.setIndex(index);
  return g;
}

function picture(name, { at, to, lens, setup }) {
  const run = createRun({ seed: 7, level: name });
  setup?.(run);
  for (let i = 0; i < 4; i++) step(run, { x: 0, z: 0 });
  return { run, at, to, lens };
}

/** The grid of a part's full picture, fetched as the hero arrives. */
async function fetchGrid(name, renderer) {
  const response = await fetch(`./isle-${name}.png`);
  if (!response.ok) throw new Error(`Could not fetch isle-${name}.png: ${response.status}`);
  const bitmap = await createImageBitmap(await response.blob(), { imageOrientation: 'flipY', colorSpaceConversion: 'none' });
  const texture = new THREE.Texture(bitmap);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  texture.colorSpace = THREE.NoColorSpace;
  texture.needsUpdate = true;
  return texture;
}

/**
 * The stage of a level made of parts (src/levels/isle/make.js), with the picture record of each part:
 *   name, shapes(files)      its plain picture: shapes in a few flat colours, always available
 *   files, foes              the files of the stage it needs at once, its foes' pool (the most of all parts is kept)
 *   build(kit, files)        what it draws of its own all the time: `{ group, update, reset, event, dispose }`
 *                           optional prepare() yields between small jobs after the picture is already visible
 *   load(kit), show(full, on), drop(full)   its full picture, streamed in when the hero comes near; without them a
 *                            grid texture `isle-<name>.png` dresses its plain shapes
 *   shots, vista             the lab's look, and where the eye stands back
 *   bodies, body(run)        other models the hero may wear (view.js), and which one this part wants now
 *   bend(run, hour)          a small mood patch for the current part (clouds and sea merge by field), or null
 *   lights(run)              warm sources { x, y, z, r, strength, color?, steady? }; overrides the part's default bowl light
 */
export function makeIsleStage(isle, parts, { files = [], foes = {}, hours = null } = {}) {
  const camera = eyeFor(isle, parts);
  const all = [...new Set([...files, ...parts.flatMap(view => view.files ?? [])])];
  const pool = { ...foes };
  for (const view of parts) for (const [type, n] of Object.entries(view.foes ?? {})) pool[type] = Math.max(pool[type] ?? 0, n);
  const bodies = [...new Set(parts.flatMap(view => view.bodies ?? []))];
  return { files: all, foes: pool, bodies, build: (kit, stageFiles, breathe) => build(isle, parts, camera, hours, kit, stageFiles, breathe) };
}

async function build(isle, parts, camera, hours, kit, files, breathe) {
  const { renderer, toon, shared } = kit;
  // The isle's sky follows its fires (hours); the yard keeps its one light.
  const mood = hours ? hours[0] : yardMood;
  const group = new THREE.Group();
  // The clouds are painted once, in the morning's colours; each hour tints them (the first hour dark and violet).
  const sky = makeSky(renderer, hours ? { ...mood, clouds: hours[1].clouds, sun: hours[1].sun } : mood, kit.phone, null, hours ? NIGHT_MOON : null);
  const sea = makeSea(), pillars = hours ? makePillars(isle, parts, shared) : null;
  // The isle's foam is a thin broken lace, not a white band.
  sea.material.uniforms.uFoam.value = .1;
  // The meadow's sea is a ring whose triangles all meet at one point: seen straight along the line through that point,
  // a software rasteriser (SwiftShader) draws the meeting as a 1 px seam over everything. The isle's sea is a plain grid.
  sea.geometry.dispose();
  sea.geometry = seaGeometry();
  sea.position.set(0, SEA, -90);
  sea.name = 'sea';
  group.add(sky.dome, sea);
  if (pillars) group.add(pillars.mesh);
  await breathe();

  // Plain pictures of every part: one draw each.
  const plainMaterial = toon({ key: 'isle-plain', head: TINT, vertexHead: TINT_ATTRIBUTE, vertex: TINT_VERTEX, albedo: PLAIN });
  const tinted = (key, extra = {}) => toon({ key, head: TINT, vertexHead: TINT_ATTRIBUTE, vertex: TINT_VERTEX, albedo: PLAIN, ...extra });
  const plain = {};
  for (const view of parts) {
    const shapes = typeof view.shapes === 'function' ? view.shapes(files) : view.shapes;
    if (!shapes?.length) continue;
    const mesh = new THREE.Mesh(partGeometry(shapes, PLAIN_TINTS), plainMaterial);
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.name = `plain-${view.name}`;
    if (view.name === 'cave') stripDraw(mesh);
    plain[view.name] = mesh;
    group.add(mesh);
  }
  // A part whose true plain picture takes long to make gives a stand-in in `shapes` and the rest as `later(files)`: a
  // generator that returns the whole picture's geometry (position, normal, `_tint`), run a few milliseconds a frame
  // once play has begun, then put in the stand-in's place.
  function* replacePlain(view) {
    const value = yield* view.later(files);
    const mesh = plain[view.name], old = mesh.geometry;
    // Its lighter shadow twin belongs to the old geometry. The next scan asks anew.
    const twin = mesh.userData.shadowTwin;
    if (twin?.isMesh) { mesh.remove(twin); mesh.castShadow = true; }
    delete mesh.userData.shadowTwin;
    value.computeBoundingSphere();
    mesh.geometry = value;
    old.dispose();
    if (view.name === 'meadow') {
      yield;
      yield* prepareStrips(mesh, 'z');
    }
  }
  const later = parts.filter(view => view.later && plain[view.name]).map(replacePlain);
  let laterFrames = 0;
  function makeLater() {
    if (!later.length || ++laterFrames < LATER.after) return;
    const end = performance.now() + LATER.ms;
    while (later.length && performance.now() < end) {
      if (later[0].next().done) later.shift();
    }
  }
  // The black wall round every closed box: one draw for all.
  const wall = isle.closed.length ? new THREE.Mesh(smokeGeometry(isle.closed), new THREE.ShaderMaterial({
    uniforms: { ...airUniforms, uTime: shared.uTime },
    vertexShader: 'attribute vec2 ends; varying vec3 vAt; varying vec3 vN; varying vec2 vEnds; void main() { vAt = (modelMatrix * vec4(position, 1.)).xyz; vN = normalize(mat3(modelMatrix) * normal); vEnds = ends; gl_Position = projectionMatrix * viewMatrix * vec4(vAt, 1.); }',
    fragmentShader: /* glsl */`
varying vec3 vAt; varying vec3 vN; varying vec2 vEnds; uniform float uTime;
${AIR}
float h(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float n(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
void main() {
  // Black smoke that rolls slowly: the edge of the world that is not made yet. Its billows run along the wall,
  // whichever way the wall faces.
  float along = vAt.x + vAt.z;
  vec2 p = vec2(along, vAt.y * 1.6) * .045 + vec2(uTime * .018, -uTime * .03);
  float s = n(p) * .55 + n(p * 2.3 + 4.) * .3 + n(p * 5.1 - 2.) * .15;
  // A low bank lying on the water: its top rises and falls along the wall in soft heaps, 8 to 26 m, never a line.
  float top = 8. + 18. * (n(vec2(along * .012, 3.) + vec2(uTime * .004, 0.)) * .7 + n(vec2(along * .041, 9.)) * .3);
  float a = (1. - smoothstep(top * .25, top, vAt.y + (s - .5) * 14.)) * mix(.6, .95, s) * smoothstep(.12, .5, s + .25);
  // Seen along its face the bank has no edge: a face turned away from the eye fades, so its corners are soft.
  vec3 eye = normalize(cameraPosition - vAt);
  a *= smoothstep(.05, .45, abs(dot(normalize(vN), eye)));
  // Seen from above (the glide, a film's high shot) an upright bank is only a thin straight strip on the water: it
  // fades as the eye looks down on it, and it rises out of the sea softly, never in a line where it meets the water.
  a *= smoothstep(.8, .45, eye.y) * smoothstep(0., 5., vAt.y + (s - .5) * 4.);
  // And it thins out towards the ends of each face, in a wandering line: no straight edge at a corner.
  a *= smoothstep(0., 34., min(vEnds.x, vEnds.y) + (s - .5) * 30.);
  // Darkest where it lies on the sea, a little lighter and bluer in its rolling top.
  float up = clamp(vAt.y / top, 0., 1.);
  vec3 smoke = mix(vec3(.012, .011, .02), vec3(.07, .065, .1), up) + vec3(.05, .045, .08) * s * s * up;
  // Distance pales it only half as much as the land: it stays a dark weather at the edge of the sea.
  gl_FragColor = vec4(mix(smoke, air(smoke, vAt), .45), a);
}`,
    transparent: true, depthWrite: false, side: THREE.DoubleSide
  })) : null;
  if (wall) { wall.renderOrder = 4; wall.name = 'closed-smoke'; group.add(wall); }

  // What each part draws of its own: the yard's pool and lifts, the Hearth's fire ring.
  const built = new Map();
  // The sea goes to the builds too: the shore's tide is drawn on the isle's one sea (stages/isle/shore/water.js).
  for (const view of parts) if (view.build) built.set(view.name, await view.build({ ...kit, tinted, tints: PLAIN_TINTS, sea }, files, breathe));
  const own = [...built.values()];
  for (const o of own) {
    group.add(o.group);
    if (o.prepare) later.push(o.prepare());
  }

  // Warm air: rising motes and a faint shimmer.
  const warm = makeWarm(isle.warm(), GROUND, kit);
  group.add(warm.group);

  const wind = makeWind(kit);
  group.add(wind.group);
  await breathe();

  // The full picture of one part: its plain mesh with the grid material. The grid is the only file streamed.
  // One full material for all parts, built and drawn from the start (on a speck under the sea), so its shader is ready
  // long before the first grid arrives: a part that streams in never waits for a compile at the border.
  const blank = new THREE.DataTexture(new Uint8Array([0, 128, 0, 255]), 1, 1);
  blank.needsUpdate = true;
  const grid = { value: blank };
  const fullMaterial = toon({ key: 'isle-full', head: `${TINT}uniform sampler2D uGrid; uniform float uFoot;\n`, vertexHead: TINT_ATTRIBUTE,
    vertex: TINT_VERTEX, albedo: FULL, uniforms: { uGrid: grid, uFoot: { value: GROUND } } });
  const primer = new THREE.Mesh(shapeGeometry({ role: 'ground', x0: 0, x1: .01, y0: -60, y1: -59.99, z0: 0, z1: .01 }, PLAIN_TINTS), fullMaterial);
  primer.frustumCulled = false;
  // The same shadow flags as the part meshes it stands in for: they are part of the shader's variant, and a primer
  // without them warmed a different program, so the first grid that came late still compiled one in mid-flight.
  primer.castShadow = primer.receiveShadow = true;
  group.add(primer);
  let lastHeroY = GROUND, lastRun = null;
  // The things that break, burn and fall (view/toys.js), standing on what the hero stands on.
  const toys = makeToys(kit, isle, (x, z) => {
    const s = lastRun ? support(lastRun, x, z, 60) : isle.floor(x, z, 60, null);
    return s ? s.y : null;
  });
  group.add(toys.group);
  const byName = Object.fromEntries(parts.map(view => [view.name, view]));
  let meadowWorld = null;
  function keepWorld(texture, area) {
    if (gone) { texture.dispose(); return; }
    meadowWorld?.dispose();
    meadowWorld = shared.uWorld.value = texture;
    shared.uArea.value.set(area.x0, area.z0, area.w, area.d);
  }
  const loadPart = (view, breathe) => view.load({ ...kit, tinted, tints: PLAIN_TINTS, group, keepWorld, warm: readyUnseen }, files, breathe, built.get(view.name));
  // What streams in during play is readied unseen before it shows: its first picture would otherwise wait for the card
  // to make each of its programs (the Hearth stopped the first flight for a second and a half). One after another, a
  // few meshes a picture. If it cannot be readied it shows all the same.
  const nextPicture = () => new Promise(resolve => requestAnimationFrame(() => setTimeout(resolve, 0)));
  let warming = Promise.resolve();
  function readyUnseen(root) {
    return warming = warming.then(async () => {
      const owner = kit.credits?.owner();
      if (gone || !owner?.live || !kit.credits.parallel()) return;
      const meshes = [];
      root.traverse(o => { if (o.geometry && o.material) meshes.push(o); });
      await kit.credits.warmUp(meshes, nextPicture, {
        get live() { return !gone && owner.live && kit.credits.owner() === owner && !!root.parent; }, batch: 2
      });
    }).catch(error => console.warn('A streamed picture was not readied:', error));
  }
  // A full picture built in play gives up the frame after 4 ms of work, so the game keeps its pace while it streams.
  // A stage let go (a new game, another place) while a part still builds: the build runs out at once, without
  // waiting for frames, and the stream lets the finished picture go whole (its drop disposes all of it).
  let sliceAt = performance.now(), gone = false;
  const slice = async () => {
    if (gone || performance.now() - sliceAt < 4) return;
    await new Promise(done => requestAnimationFrame(done));
    sliceAt = performance.now();
  };
  let shown = null;
  const stream = createStream({
    async load(part) {
      if (gone) throw new Error('The stage is gone.');
      const view = byName[part];
      // A part with its own full picture builds it; the others get the grid over their plain shapes.
      if (view?.load) {
        const own = await loadPart(view, slice);
        // It takes up the run first, as it does when it shows: some of it (the meadow's bushes) has its colours from there,
        // and a program made without them does not compile.
        if (!gone && lastRun?.part === part) view.reset?.(own, lastRun, false);
        await readyUnseen(own.group);
        return { part, own };
      }
      // A part that draws itself whole in its build (the terrace, the sleeping Hearth) has nothing to stream.
      if (!view?.grid) return { part };
      const texture = await fetchGrid(part, renderer);
      if (!gone) renderer.initTexture(texture);          // uploaded now, not on the frame that first shows it
      return { part, texture };
    },
    drop(picture) {
      if (picture.own) return byName[picture.part].drop?.(picture.own);
      const { texture } = picture;
      // A part that draws itself whole streamed nothing: nothing to let go.
      if (!texture) return;
      if (grid.value === texture) grid.value = blank;
      texture.dispose();
      texture.image?.close?.();                          // the decoded picture outlives its texture
    },
    show(part, picture) {
      if (shown?.own) byName[shown.part].show?.(shown.own, false);
      shown = picture ?? null;
      grid.value = picture?.texture ?? blank;
      if (picture?.own) {
        byName[part].show?.(picture.own, true);
        // A picture streamed in late takes up the run as it stands (its chests, bowl, gifts' sounds).
        if (lastRun) byName[part].reset?.(picture.own, lastRun, false);
      }
      for (const [name, mesh] of Object.entries(plain)) {
        mesh.material = name === part && picture?.texture ? fullMaterial : plainMaterial;
        // A part's own full picture stands in for its plain one.
        mesh.visible = !(name === part && picture?.own);
      }
    }
  });

  // The first part's own full picture is built while the place loads, so the game opens on it.
  const opening = byName[isle.parts.find(p => p.ready !== false)?.name];
  if (opening?.load) stream.adopt(opening.name, { part: opening.name, own: await loadPart(opening, breathe) });

  // The colour wave: each lit part's circle of its own colours, grown from its fire over WAVE seconds, the rest ash.
  const WAVE = 6, live = shared.uLive.value, liveBox = shared.uLiveBox.value, ash = shared.uAsh.value;
  const grown = new Map();                               // part -> seconds since its fire took, Infinity when long done
  const fired = parts.filter(view => view.fire).map(view => ({
    view, dynamic: typeof view.fire === 'function', reachKey: `${view.name}:reach`, reach: { from: 0, to: 0 }
  }));
  const lightSources = parts.map(view => {
    if (view.lights) return { view };
    const fire = view.fire ?? isle.parts.find(p => p.name === view.name)?.fire;
    if (!fire || typeof fire === 'function') return null;
    const { x, z, r = 15, strength = 2.5 } = fire;
    return { view, light: { x, z, r, strength, y: fire.y ?? (isle.floor(x, z, Infinity, null)?.y ?? SEA) + 1.6 } };
  }).filter(Boolean);
  const warmLights = shared.uWarmLights.value, lights = [];
  let eyeAt;
  const distance = ({ x, y, z }) => (x - eyeAt.x) ** 2 + (y - eyeAt.y) ** 2 + (z - eyeAt.z) ** 2;
  const byDistance = (a, b) => distance(a) - distance(b);
  function lightFrom(run, eye = run.hero, time = 0, calm = false) {
    lights.length = 0;
    for (const { view, light } of lightSources) {
      if (view.lights) {
        // A part's own sources; none (null) away from it (the forest gives none outside itself).
        for (const own of view.lights(run) ?? []) lights.push(own);
      } else if (run.lit?.includes(view.name)) lights.push(light);
    }
    // The camp fire and four bowls can all be lit. Keep the four sources closest to the picture.
    eyeAt = eye;
    lights.sort(byDistance);
    let i = 0;
    for (const { x, y, z, r, strength, color, steady } of lights) {
      if (i === warmLights.length) break;
      if (!(r > 0 && strength > 0)) continue;
      const light = warmLights[i++], phase = x * .41 + z * .21;
      const flicker = calm || steady ? 1 : 1 + .08 * Math.sin(time * 2.35 + phase) + .045 * Math.sin(time * 4.7 - phase);
      light.atRadius.set(x, y, z, r);
      // A light of its own colour (the cave's crystals, isle-cave), else the fire's.
      light.radiance.fromArray(color ?? FIRE_COLOR).multiplyScalar(strength * flicker);
    }
    for (; i < warmLights.length; i++) warmLights[i].atRadius.w = 0;
  }
  // The ring's edge one sees: a thin band of gold light 1.5 m high standing on the land at the ring's radius,
  // grey before it, green behind it. One draw; its points follow the ground each frame while it runs.
  const EDGE = 160, edgeGeo = new THREE.BufferGeometry(), edgePos = new Float32Array((EDGE + 1) * 2 * 3), edgeUp = new Float32Array((EDGE + 1) * 2);
  for (let i = 0; i <= EDGE; i++) { edgeUp[i * 2] = 0; edgeUp[i * 2 + 1] = 1; }
  const edgeIndex = [];
  for (let i = 0; i < EDGE; i++) edgeIndex.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
  edgeGeo.setAttribute('position', new THREE.BufferAttribute(edgePos, 3));
  edgeGeo.setAttribute('aUp', new THREE.BufferAttribute(edgeUp, 1));
  edgeGeo.setIndex(edgeIndex);
  const edgeUniforms = { uTime: shared.uTime, uOn: { value: 0 } };
  const edge = new THREE.Mesh(edgeGeo, new THREE.ShaderMaterial({
    uniforms: edgeUniforms, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    vertexShader: 'attribute float aUp; varying float vUp; varying float vAround; void main() { vUp = aUp; vAround = float(gl_VertexID / 2); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: 'uniform float uTime, uOn; varying float vUp; varying float vAround; void main() { float flick = .75 + .25 * sin(vAround * .9 + uTime * 9.); gl_FragColor = vec4(vec3(.75, .48, .15) * (1. - vUp) * (1. - vUp) * (1. - vUp) * flick * uOn, 1.); }'
  }));
  edge.frustumCulled = false;
  edge.renderOrder = 3;
  edge.visible = false;
  group.add(edge);
  function edgeAt(x, z, r, strength, box) {
    edge.visible = strength > .01;
    edgeUniforms.uOn.value = strength;
    if (!edge.visible) return;
    for (let i = 0; i <= EDGE; i++) {
      const a = i / EDGE * Math.PI * 2, px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r;
      const y = isle.floor(px, pz, 99, null)?.y ?? SEA;
      // Outside its fire's land the edge folds flat: the colour stops there.
      const inside = !box || px > box.x0 && px < box.x1 && pz > box.z0 && pz < box.z1;
      const k = i * 6;
      edgePos[k] = edgePos[k + 3] = px; edgePos[k + 2] = edgePos[k + 5] = pz;
      edgePos[k + 1] = y + .05; edgePos[k + 4] = y + (inside ? 1.55 : .05);
    }
    edgeGeo.attributes.position.needsUpdate = true;
  }

  const pastViews = parts.filter(view => view.past);
  const inPast = run => {
    for (const view of pastViews) if (view.past(run)) return true;
    return false;
  };
  function liveFrom(run, dt) {
    // A memory is the past, before the sickness: nothing there is ash, and no smoke closes any part.
    const past = inPast(run);
    ash.set(hours && !past ? 1 : 0, 0, 0, 0);
    if (wall) wall.visible = !past;
    let i = 0;
    edgeAt(0, 0, 0, 0);
    for (const { view, dynamic, reachKey, reach: wave } of fired) {
      if (i >= LIVE) break;
      // A part's fire is its record, lit when its part is; or a function of the run (the Hearth's camp fire, whose
      // living circle grows with every fire lit): then it gives its reach now, and a new reach grows from the last.
      const fire = dynamic ? view.fire(run) : view.fire;
      const lit = dynamic ? !!fire?.reach : run.lit?.includes(view.name);
      if (!lit) { grown.delete(view.name); grown.delete(reachKey); continue; }
      let from = 0;
      if (dynamic) {
        const was = grown.get(reachKey);
        if (was && was.to !== fire.reach) { from = was.to; grown.set(view.name, 0); }
        else if (was) from = was.from;
        wave.from = from;
        wave.to = fire.reach;
        grown.set(reachKey, wave);
      }
      const t = (grown.get(view.name) ?? Infinity) + dt;
      grown.set(view.name, t);
      // A film's ring runs at an even speed so the eye can ride with it; otherwise it starts fast and settles.
      const u = Math.min(1, t / WAVE), eased = fire.even ? Math.max(0, u) : 1 - (1 - u) ** 3;
      const reach = from + (fire.reach - from) * eased;
      const b = fire.box;
      if (b) liveBox[i].set(b.x0, b.z0, b.x1, b.z1); else liveBox[i].set(-1e5, -1e5, 1e5, 1e5);
      live[i++].set(fire.x, fire.z, reach + .01, u < 1 ? 1 - u * u : 0);
      // Not in a memory: the wave's band would stand across the terrace's floor in the sky (it follows any floor).
      if (u > 0 && u < 1 && !past) edgeAt(fire.x, fire.z, reach, Math.min(1, u * 8, (1 - u) * 6), fire.box);
    }
    for (; i < LIVE; i++) live[i].set(0, 0, 0, 0);
  }

  // Waiting fog: while the full picture of the hero's own part is on its way, the air closes in a little.
  let wait = 0;

  const views = parts.flatMap(view => (view.shots ?? []).map(shot => picture(isle.name, shot)));

  // The hour by the fires lit; a part's film may hold the old one a moment (the sun rises at its own beat).
  let hourOverride = null, baseHour, lastPatch, bentHour;
  function usualHour(run) {
    const count = (run.lit?.length ?? 0) - (parts.some(view => view.holdsHour?.(run)) ? 1 : 0);
    return hourOverride !== null ? hours[hourOverride] : run.tale?.over ? hours.at(-1) :
      parts.reduce((own, view) => own ?? view.hour?.(run) ?? null, null) ?? hours[Math.min(hours.length - 2, Math.max(0, count))];
  }
  const hourOf = parts.some(view => view.bend) ? run => {
    // An hour marked `unbent` (the hunt's dark) keeps itself: no part's patch lights it as its own (the forest's roof).
    const hour = usualHour(run), patch = hour?.unbent ? null : byName[run.part]?.bend?.(run, hour);
    if (!patch) return hour;
    if (hour !== baseHour || !samePatch(patch, lastPatch)) {
      baseHour = hour;
      lastPatch = patch;
      bentHour = { ...hour, ...patch };
      if (patch.clouds) bentHour.clouds = { ...hour.clouds, ...patch.clouds };
      if (patch.sea) bentHour.sea = { ...hour.sea, ...patch.sea };
    }
    return bentHour;
  } : usualHour;
  return {
    // The sun's shadow box, half its side. A phone's narrow picture sees little of the land more than 26 m off, and a
    // smaller box drops the far small casters from its shadow pass (each a draw) and sharpens the near shadows.
    name: isle.name, group, mood, camera, views, reach: kit.phone ? 26 : 34, sea: SEA,
    ...(kit.credits && { creditsHearth: () => shown?.part === 'hearth' ? shown : null, plainHearth: plain.hearth }),
    // The part pictures themselves, for the lab (__lab.sight reads the forest's eyeBlock).
    parts,
    // The isle's first hour has the sun on the sea's edge: its light grazes every slope.
    ...(hours ? { shadowBias: [-.0016, .14] } : {}),
    ...(hours ? {
      moodOf: hourOf,
      moodBlend: 8,
      setHourOverride(value) { hourOverride = value; }
    } : {}),
    /** A scene's look of the hero: the shore's of the morning after the night, when the part that holds it (the meadow)
     *  is drawn whole; else a built part's own (the forest's scene of the power lifts the burning blade). */
    get shore() { return shown?.own?.shore ?? own.reduce((look, part) => look ?? part?.shore ?? null, null); },
    bodyOf: run => parts.reduce((own, view) => own ?? view.body?.(run) ?? null, null),
    /** A scene's pose of the hero, picture only (view.js reads it): the first part's that gives one. */
    heroPose: (run, at, mix, hero) => parts.reduce((own, view) => own ?? view.heroPose?.(run, at, mix, hero) ?? null, null),
    /** The parts' own shots of their films (view.js calls this each frame). */
    shot(run, rig, at, real, calm) {
      for (const view of parts) view.shot?.(run, rig, at, real, calm, shown?.part === view.name ? shown.own : null);
    },
    ground(x, z) {
      const s = lastRun ? support(lastRun, x, z, lastHeroY + .6) : isle.floor(x, z, lastHeroY + .6, null);
      return s ? s.y : null;
    },
    floor: (x, z) => isle.floor(x, z, Infinity, null)?.y ?? SEA - 6,
    reset(run, fresh) {
      lastRun = run; lastHeroY = run.hero.y; toys.reset(run);
      // What is lit at a start is lit already: no wave.
      grown.clear();
      liveFrom(run, 0);
      if (hours) lightFrom(run);
      for (const o of own) o.reset?.(run, fresh);
      if (shown?.own) byName[shown.part].reset?.(shown.own, run, fresh);
    },
    dispose() {
      // The isle's ash and colour wave are shared with every toon: a stage after it starts clean.
      ash.set(0, 0, 0, 0);
      shared.uAirWait.value = 1;
      if (hours) for (const light of warmLights) light.atRadius.w = 0;
      for (let i = 0; i < LIVE; i++) { live[i].set(0, 0, 0, 0); liveBox[i].set(-1e5, -1e5, 1e5, 1e5); }
      gone = true;
      stream.dispose();
      meadowWorld?.dispose();
      meadowWorld = null;
      blank.dispose();
      sky.dispose();
      pillars?.dispose();
      wind.dispose();
      warm.dispose();
      toys.dispose();
      for (const o of own) o.dispose?.();
    },
    event(e, run, calm) {
      wind.event(e); toys.event(e, run);
      // A fire just lit: its wave starts from the fire, after the view's own delay (the meadow's film waits 4.2 s).
      if (e.type === 'light' && byName[e.part]?.fire) grown.set(e.part, -(byName[e.part].fire.delay ?? 0));
      for (const o of own) o.event?.(e, run, calm);
      if (shown?.own) byName[shown.part].event?.(shown.own, e, run, calm);
    },
    update(run, frame) {
      const { time, dt } = frame;
      lastRun = run;
      lastHeroY = run.hero.y;
      liveFrom(run, dt || 0);
      if (hours) lightFrom(run, frame.camera?.position, time, frame.calm);
      pillars?.update(run, frame);
      for (const o of own) o.update?.(run, frame);
      if (shown?.own) byName[shown.part].update?.(shown.own, run, frame);
      // A full picture is let go only for another one: in a part that streams none (a memory's terrace, the sleeping
      // Hearth) the last one stays, hidden, for he may stand again in it by a jump (back from a memory, a retry at the
      // fire, the sea's return); let go, it had to be built anew and its place stood bare for seconds.
      const here = isle.partAt(run.hero.x, run.hero.z), streams = !!byName[here]?.load;
      // A part the hero flies straight at may ask for its full picture ahead (the Hearth, from the first leap): it
      // stood grey and plain until 25 m out after a glide of twenty seconds toward it.
      const ahead = parts.find(view => view.ahead?.(run))?.name ?? null;
      const part = ahead ?? (streams || !stream.full ? here : stream.full);
      stream.want(part, time * 1000);
      stream.update(time * 1000);
      // A part asked for ahead is shown as soon as it comes, before he is in it (it loaded at the leap and stood hidden
      // until 24 m out, where he crossed into it).
      const hidden = !!stream.full && stream.full !== here && stream.full !== ahead;
      if (shown?.own && shown.hidden !== hidden) {
        shown.hidden = hidden;
        byName[shown.part].show?.(shown.own, !hidden);
        // Its plain picture stands in while the full one waits hidden: from the Hearth the meadow was open sea.
        if (plain[shown.part]) plain[shown.part].visible = hidden;
      }
      wait += ((stream.full === part ? 0 : 1) - wait) * (1 - Math.exp(-(dt || 0) * 1.5));
      shared.uAirWait.value = 1 + wait * 1.6;
      wind.update(run, frame);
      warm.resize(frame.tall / 720);
      toys.update(run, frame);
      makeLater();
    }
  };
}
