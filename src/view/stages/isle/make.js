// The pictures of a level of parts: one sky, one sea and the plain picture of every part, always; the full picture of
// the part the hero is in, streamed one at a time over its plain one. Each part gives its picture as one record in
// src/view/stages/isle/<part>/: its shapes, its own things (`build`), its shots of the lab's look and its vista.
import * as THREE from 'three';
import { createRun, step } from '../../../sim.js';
import { floor as support } from '../../../levels/ground.js';
import { makeSky } from '../../sky.js';
import { makeSea } from '../meadow/sky.js';
import { createStream } from './stream.js';
import { partGeometry, seaGeometry, shapeGeometry, wallOf } from './shapes.js';
import { mood as yardMood } from './mood.js';
import { AIR, LIVE } from '../../light.js';
import { air as airUniforms } from '../../mood.js';
import { eyeFor } from './camera.js';
import { makeWind } from './wind.js';
import { makeWarm } from './warm.js';
import { makeToys } from '../../toys.js';

const SEA = 0, GROUND = 2;
const TINT = /* glsl */`varying vec3 vTint; varying vec3 vN;\n`, TINT_ATTRIBUTE = 'attribute vec3 _tint;\n';
const TINT_VERTEX = 'vTint = _tint; vN = normalize(mat3(modelMatrix) * objectNormal);';

// Plain: the true shapes in a few flat colours, faces told apart by light alone. Tops a little warmer than sides.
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
 *   name, shapes             its plain picture: true shapes in a few flat colours, always drawn
 *   files, foes              the files of the stage it needs at once, its foes' pool (the most of all parts is kept)
 *   build(kit, files)        what it draws of its own all the time: `{ group, update, reset, event, dispose }`
 *   load(kit), show(full, on), drop(full)   its full picture, streamed in when the hero comes near; without them a
 *                            grid texture `isle-<name>.png` dresses its plain shapes
 *   shots, vista             the lab's look, and where the eye stands back
 *   bodies, body(run)        other models the hero may wear (view.js), and which one this part wants now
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
  const sky = makeSky(renderer, hours ? { ...mood, clouds: hours[1].clouds, sun: hours[1].sun } : mood, kit.phone), sea = makeSea();
  // The meadow's sea is a ring whose triangles all meet at one point: seen straight along the line through that point,
  // a software rasteriser (SwiftShader) draws the meeting as a 1 px seam over everything. The isle's sea is a plain grid.
  sea.geometry.dispose();
  sea.geometry = seaGeometry();
  sea.position.set(0, SEA, -90);
  group.add(sky.dome, sea);
  await breathe();

  // Plain pictures of every part: one draw each.
  const plainMaterial = toon({ key: 'isle-plain', head: TINT, vertexHead: TINT_ATTRIBUTE, vertex: TINT_VERTEX, albedo: PLAIN });
  const tinted = key => toon({ key, head: TINT, vertexHead: TINT_ATTRIBUTE, vertex: TINT_VERTEX, albedo: PLAIN });
  const plain = {};
  for (const view of parts) {
    const shapes = typeof view.shapes === 'function' ? view.shapes() : view.shapes;
    if (!shapes) continue;
    const mesh = new THREE.Mesh(partGeometry(shapes, PLAIN_TINTS), plainMaterial);
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.name = `plain-${view.name}`;
    plain[view.name] = mesh;
    group.add(mesh);
  }
  // The black wall round every closed box: one draw for all.
  const wall = isle.closed.length ? new THREE.Mesh(partGeometry(isle.closed.map(wallOf), { closed: [0, 0, 0] }), new THREE.ShaderMaterial({
    uniforms: { ...airUniforms, uTime: shared.uTime },
    vertexShader: 'varying vec3 vAt; void main() { vAt = (modelMatrix * vec4(position, 1.)).xyz; gl_Position = projectionMatrix * viewMatrix * vec4(vAt, 1.); }',
    fragmentShader: /* glsl */`
varying vec3 vAt; uniform float uTime;
${AIR}
float h(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float n(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
void main() {
  // Black smoke that rolls slowly: the edge of the world that is not made yet. Its billows run along the wall,
  // whichever way the wall faces.
  vec2 p = vec2(vAt.x + vAt.z, vAt.y * 1.6) * .045 + vec2(uTime * .018, -uTime * .03);
  float s = n(p) * .55 + n(p * 2.3 + 4.) * .3 + n(p * 5.1 - 2.) * .15;
  // Thick at the sea, thinning upward into the sky in a broken edge: a bank of smoke, not a slab.
  // A low bank of dark mist, rolling: thick on the water, gone by 20 m, never a slab against the sky.
  float a = (1. - smoothstep(1., 20., vAt.y + (s - .5) * 18.)) * mix(.55, .92, s) * smoothstep(.15, .55, s + .25);
  vec3 smoke = vec3(.03, .028, .045) + vec3(.07, .06, .1) * s * s;
  // Far away the air pales it like everything else, so it reads as weather at the edge of the sea.
  // Distance pales it only half as much as the land: it stays a dark weather at the edge of the sea.
  gl_FragColor = vec4(mix(smoke, air(smoke, vAt), .5), a);
}`,
    transparent: true, depthWrite: false
  })) : null;
  if (wall) { wall.renderOrder = 4; group.add(wall); }

  // What each part draws of its own: the yard's pool and lifts, the Hearth's fire ring.
  const own = [];
  for (const view of parts) if (view.build) own.push(await view.build({ ...kit, tinted, tints: PLAIN_TINTS }, files, breathe));
  for (const o of own) group.add(o.group);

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
  // A full picture built in play gives up the frame after 4 ms of work, so the game keeps its pace while it streams.
  let sliceAt = performance.now();
  const slice = async () => {
    if (performance.now() - sliceAt < 4) return;
    await new Promise(done => requestAnimationFrame(done));
    sliceAt = performance.now();
  };
  let shown = null;
  const stream = createStream({
    async load(part) {
      const view = byName[part];
      // A part with its own full picture builds it; the others get the grid over their plain shapes.
      if (view?.load) return { part, own: await view.load({ ...kit, tinted, tints: PLAIN_TINTS, group }, files, slice) };
      const texture = await fetchGrid(part, renderer);
      renderer.initTexture(texture);                     // uploaded now, not on the frame that first shows it
      return { part, texture };
    },
    drop(picture) {
      if (picture.own) return byName[picture.part].drop?.(picture.own);
      const { texture } = picture;
      if (grid.value === texture) grid.value = blank;
      texture.dispose();
      texture.image?.close?.();                          // the decoded picture outlives its texture
    },
    show(part, picture) {
      if (shown?.own) byName[shown.part].show?.(shown.own, false);
      shown = picture ?? null;
      grid.value = picture?.texture ?? blank;
      if (picture?.own) byName[part].show?.(picture.own, true);
      for (const [name, mesh] of Object.entries(plain)) {
        mesh.material = name === part && picture?.texture ? fullMaterial : plainMaterial;
        // A part's own full picture stands in for its plain one.
        mesh.visible = !(name === part && picture?.own);
      }
    }
  });

  // The first part's own full picture is built while the place loads, so the game opens on it.
  const opening = byName[isle.parts.find(p => p.ready !== false)?.name];
  if (opening?.load) stream.adopt(opening.name, { part: opening.name, own: await opening.load({ ...kit, tinted, tints: PLAIN_TINTS, group }, files, breathe) });

  // The colour wave: each lit part's circle of its own colours, grown from its fire over WAVE seconds, the rest ash.
  const WAVE = 6, live = shared.uLive.value, ash = shared.uAsh.value;
  const grown = new Map();                               // part -> seconds since its fire took, Infinity when long done
  const fired = parts.filter(view => view.fire);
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
  function edgeAt(x, z, r, strength) {
    edge.visible = strength > .01;
    edgeUniforms.uOn.value = strength;
    if (!edge.visible) return;
    for (let i = 0; i <= EDGE; i++) {
      const a = i / EDGE * Math.PI * 2, px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r;
      const y = isle.floor(px, pz, 99, null)?.y ?? SEA;
      edgePos.set([px, y + .05, pz, px, y + 1.55, pz], i * 6);
    }
    edgeGeo.attributes.position.needsUpdate = true;
  }

  function liveFrom(run, dt) {
    // A memory is the past, before the sickness: nothing there is ash.
    ash.set(hours && !parts.some(view => view.past?.(run)) ? 1 : 0, 0, 0, 0);
    let i = 0;
    for (const view of fired) {
      if (i >= LIVE) break;
      const lit = run.lit?.includes(view.name);
      if (!lit) { grown.delete(view.name); continue; }
      const t = (grown.get(view.name) ?? Infinity) + dt;
      grown.set(view.name, t);
      // A film's ring runs at an even speed so the eye can ride with it; otherwise it starts fast and settles.
      const u = Math.min(1, t / WAVE), eased = view.fire.even ? Math.max(0, u) : 1 - (1 - u) ** 3;
      live[i++].set(view.fire.x, view.fire.z, view.fire.reach * eased + .01, u < 1 ? 1 - u * u : 0);
      if (u > 0 && u < 1) edgeAt(view.fire.x, view.fire.z, view.fire.reach * eased, Math.min(1, u * 8, (1 - u) * 6));
      else if (u >= 1) edgeAt(0, 0, 0, 0);
    }
    for (; i < LIVE; i++) live[i].set(0, 0, 0, 0);
  }

  // Waiting fog: while the full picture of the hero's own part is on its way, the air closes in a little.
  const air = shared.uAirDensity.value;
  let wait = 0;
  const baseAir = mood.airDensity[0];

  const views = parts.flatMap(view => (view.shots ?? []).map(shot => picture(isle.name, shot)));

  return {
    name: isle.name, group, mood, camera, views, reach: 34, sea: SEA,
    // The isle's first hour has the sun on the sea's edge: its light grazes every slope.
    ...(hours ? { shadowBias: [-.0016, .14] } : {}),
    ...(hours ? {
      // The hour by the fires lit; a part's film may hold the old one a moment (the sun rises at its own beat).
      moodOf: run => parts.reduce((own, view) => own ?? view.hour?.(run) ?? null, null) ??
        hours[Math.min(hours.length - 1, Math.max(0, (run.lit?.length ?? 0) - (parts.some(view => view.holdsHour?.(run)) ? 1 : 0)))],
      moodBlend: 5.5
    } : {}),
    bodyOf: run => parts.reduce((own, view) => own ?? view.body?.(run) ?? null, null),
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
      for (const o of own) o.reset?.(run, fresh);
      if (shown?.own) byName[shown.part].reset?.(shown.own, run, fresh);
    },
    dispose() {
      stream.dispose();
      blank.dispose();
      sky.dispose();
      wind.dispose();
      warm.dispose();
      toys.dispose();
      for (const o of own) o.dispose?.();
    },
    event(e, run, calm) {
      wind.event(e); toys.event(e, run);
      // A fire just lit: its wave starts from the fire.
      // A fire just lit: its wave starts from the fire, after the view's own delay (the meadow's film waits 4.2 s).
      if (e.type === 'light' && fired.some(view => view.name === e.part)) grown.set(e.part, -(byName[e.part].fire.delay ?? 0));
      for (const o of own) o.event?.(e, run, calm);
      if (shown?.own) byName[shown.part].event?.(shown.own, e, run, calm);
    },
    update(run, frame) {
      const { time, dt } = frame;
      lastRun = run;
      lastHeroY = run.hero.y;
      liveFrom(run, dt || 0);
      for (const o of own) o.update?.(run, frame);
      if (shown?.own) byName[shown.part].update?.(shown.own, run, frame);
      const part = isle.partAt(run.hero.x, run.hero.z);
      stream.want(part, time * 1000);
      stream.update(time * 1000);
      wait += ((stream.full === part ? 0 : 1) - wait) * (1 - Math.exp(-(dt || 0) * 1.5));
      air.x = baseAir * (1 + wait * 1.6);
      wind.update(run, frame);
      warm.resize(frame.tall / 720);
      toys.update(run, frame);
    }
  };
}
