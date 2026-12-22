// The isle: one sky, one sea and the plain picture of every part, always; the full picture of the part the hero is in,
// streamed one at a time over its plain one. For now the parts are the grey yard and the empty Hearth.
import * as THREE from 'three';
import { createRun, step } from '../../../sim.js';
import { LEVELS } from '../../../levels/index.js';
import { floor as support } from '../../../levels/ground.js';
import { GROUND, HEARTH, POOL, SEA, WARM, moving, movingAt } from '../../../levels/isle/yard/land.js';
import { makeSky } from '../../sky.js';
import { makeSea } from '../meadow/sky.js';
import { createStream } from './stream.js';
import { BOUNDS, WALL, partGeometry, shapeGeometry } from './shapes.js';
import { mood } from './mood.js';
import { camera } from './camera.js';
import { makeWind } from './wind.js';

export const files = [];
export const foes = { blob: 2 };

const isle = LEVELS.isle;
const TINT = /* glsl */`varying vec3 vTint; varying vec3 vN;\n`, TINT_ATTRIBUTE = 'attribute vec3 _tint;\n';
const TINT_VERTEX = 'vTint = _tint; vN = normalize(mat3(modelMatrix) * objectNormal);';

// Plain: the true shapes in a few flat colours, faces told apart by light alone. Tops a little warmer than sides.
const PLAIN_TINTS = {
  ground: [.35, .34, .32], floor: [.27, .27, .29], pool: [.23, .26, .28], stair: [.38, .37, .35], deck: [.41, .39, .37],
  tower: [.43, .42, .39], post: [.37, .36, .34], cliff: [.24, .24, .26], lift: [.26, .34, .36]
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

function picture(at, to, lens, setup) {
  const run = createRun({ seed: 7, level: 'isle' });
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

export async function build(kit, _files, breathe) {
  const { renderer, toon, shared } = kit;
  const group = new THREE.Group();
  const sky = makeSky(renderer, mood, kit.phone), sea = makeSea();
  sea.position.set(0, SEA, -90);
  group.add(sky.dome, sea);
  await breathe();

  // Plain pictures of every part: one draw each.
  const plainMaterial = toon({ key: 'isle-plain', head: TINT, vertexHead: TINT_ATTRIBUTE, vertex: TINT_VERTEX, albedo: PLAIN });
  const plain = {};
  for (const part of Object.keys(BOUNDS)) {
    const mesh = new THREE.Mesh(partGeometry(part, PLAIN_TINTS), plainMaterial);
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.name = `plain-${part}`;
    plain[part] = mesh;
    group.add(mesh);
  }
  // The pool's face, the closed part's wall, the moving platforms: the same in both pictures.
  const water = new THREE.Mesh(new THREE.PlaneGeometry(POOL.x1 - POOL.x0, POOL.z1 - POOL.z0).rotateX(-Math.PI / 2)
    .translate((POOL.x0 + POOL.x1) / 2, POOL.water, (POOL.z0 + POOL.z1) / 2),
  toon({ key: 'isle-pool', transparent: true, albedo: 'diffuseColor.rgb = vec3(.30, .52, .62); diffuseColor.a = .72;' }));
  water.renderOrder = 2;
  const wall = new THREE.Mesh(shapeGeometry(WALL, { closed: [0, 0, 0] }), new THREE.ShaderMaterial({
    uniforms: { uTime: shared.uTime },
    vertexShader: 'varying vec3 vAt; void main() { vAt = (modelMatrix * vec4(position, 1.)).xyz; gl_Position = projectionMatrix * viewMatrix * vec4(vAt, 1.); }',
    fragmentShader: /* glsl */`
varying vec3 vAt; uniform float uTime;
float h(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float n(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
void main() {
  // Black smoke that rolls slowly: the edge of the world that is not made yet.
  vec2 p = vAt.zy * .05 + vec2(uTime * .02, -uTime * .035);
  float s = n(p) * .6 + n(p * 2.3 + 4.) * .3 + n(p * 5.1 - 2.) * .1;
  // Thick at the sea, thinning upward into the sky: a bank of smoke, not a slab. The rules hold it at every height.
  float a = 1. - smoothstep(24., 90., vAt.y + (s - .5) * 30.);
  gl_FragColor = vec4(vec3(.012, .012, .018) + vec3(.035, .03, .05) * s * s, a);
}`,
    transparent: true, depthWrite: false
  }));
  wall.renderOrder = 4;
  group.add(water, wall);

  const liftMaterial = toon({ key: 'isle-lift', head: TINT, vertexHead: TINT_ATTRIBUTE, vertex: TINT_VERTEX, albedo: PLAIN });
  const lifts = moving(0).map(p => {
    const mesh = new THREE.Mesh(shapeGeometry({ role: 'lift', x0: -.5, x1: .5, y0: -1, y1: 0, z0: -.5, z1: .5 }, PLAIN_TINTS), liftMaterial);
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.userData.id = p.id;
    group.add(mesh);
    return mesh;
  });
  const place = (mesh, p) => {
    mesh.position.set((p.x0 + p.x1) / 2, p.top, (p.z0 + p.z1) / 2);
    mesh.scale.set(p.x1 - p.x0, Math.max(.05, p.top - p.low), p.z1 - p.z0);
  };
  moving(0).forEach((p, i) => place(lifts[i], p));

  // Warm air: a column of slow light that rises, one draw for each.
  for (const column of WARM) {
    const mesh = new THREE.Mesh(new THREE.CylinderGeometry(column.r, column.r * .7, column.top - GROUND, 32, 1, true)
      .translate(column.x, (column.top + GROUND) / 2, column.z), new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
      uniforms: { uTime: shared.uTime, uBase: { value: GROUND }, uTop: { value: column.top }, uAt: { value: new THREE.Vector2(column.x, column.z) } },
      vertexShader: 'varying vec3 vAt; varying vec3 vN; void main() { vAt = (modelMatrix * vec4(position, 1.)).xyz; vN = normalize(mat3(modelMatrix) * normal); gl_Position = projectionMatrix * viewMatrix * vec4(vAt, 1.); }',
      fragmentShader: /* glsl */`
varying vec3 vAt; varying vec3 vN; uniform float uTime, uBase, uTop; uniform vec2 uAt;
float h(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float n(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
void main() {
  float a = atan(vAt.x - uAt.x, vAt.z - uAt.y);
  float u = (vAt.y - uBase) / (uTop - uBase);
  // Ribbons of shimmer that climb: thin, warm and pale, fading at both ends and where the wall is seen edge-on.
  float streak = smoothstep(.62, .95, n(vec2(a * 3.2, vAt.y * .09 - uTime * .55)));
  float edge = pow(1. - abs(dot(normalize(vN), normalize(cameraPosition - vAt))), 1.5);
  float fade = smoothstep(0., .08, u) * (1. - smoothstep(.75, 1., u));
  gl_FragColor = vec4(vec3(1., .86, .62) * streak * fade * (.10 + .22 * edge), 1.);
}`
    }));
    mesh.renderOrder = 3;
    group.add(mesh);
  }

  // The camp fire of the Hearth: a ring of stones and embers, so its warm air has a source.
  const ring = new THREE.Mesh(new THREE.TorusGeometry(1.4, .35, 8, 24).rotateX(Math.PI / 2).translate(HEARTH.fire.x, GROUND + .2, HEARTH.fire.z),
    toon({ key: 'isle-ring', albedo: 'diffuseColor.rgb = vec3(.36, .35, .37) * (.8 + .3 * vnoise(vAt.xz * 4.));' }));
  ring.castShadow = true;
  const embers = new THREE.Mesh(new THREE.CircleGeometry(1.1, 24).rotateX(-Math.PI / 2).translate(HEARTH.fire.x, GROUND + .08, HEARTH.fire.z),
    toon({ key: 'isle-embers', albedo: 'diffuseColor.rgb = vec3(.1); glow = vec3(1.6, .82, .32) * (.55 + .45 * vnoise(vAt.xz * 3. + uTime * 1.7));' }));
  group.add(ring, embers);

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
  group.add(primer);
  let lastHeroY = GROUND, lastRun = null;
  const stream = createStream({
    async load(part) {
      const texture = await fetchGrid(part, renderer);
      renderer.initTexture(texture);                     // uploaded now, not on the frame that first shows it
      return { part, texture };
    },
    drop({ texture }) {
      if (grid.value === texture) grid.value = blank;
      texture.dispose();
      texture.image?.close?.();                          // the decoded picture outlives its texture
    },
    show(part, picture) {
      grid.value = picture?.texture ?? blank;
      for (const [name, mesh] of Object.entries(plain)) mesh.material = name === part ? fullMaterial : plainMaterial;
    }
  });

  // Waiting fog: while the full picture of the hero's own part is on its way, the air closes in a little.
  const air = shared.uAirDensity.value;
  let wait = 0;
  const baseAir = mood.airDensity[0];

  const views = [
    picture([-46, 34, 52], [4, 4, -10], 46),
    picture([12, 58, 30], [0, 30, -120], 50, run => Object.assign(run.hero, { x: 0, z: -60, y: 40, py: 40, air: 1, cloak: 20 }))
  ];

  return {
    name: 'isle', group, mood, camera, views, reach: 34, sea: SEA,
    ground(x, z) {
      const s = lastRun ? support(lastRun, x, z, lastHeroY + .6) : isle.floor(x, z, lastHeroY + .6, null);
      return s ? s.y : null;
    },
    floor: (x, z) => isle.floor(x, z, Infinity, null)?.y ?? SEA - 6,
    reset(run) { lastRun = run; lastHeroY = run.hero.y; },
    dispose() {
      stream.dispose();
      blank.dispose();
      sky.dispose();
      wind.dispose();
    },
    event(e) { wind.event(e); },
    update(run, frame) {
      const { time, dt, mix } = frame;
      lastRun = run;
      lastHeroY = run.hero.y;
      // Platforms where they are in this very picture, between two ticks.
      const t = run.tick - 1 + (mix ?? 1);
      movingAt(t).forEach((p, i) => place(lifts[i], p));
      const part = isle.partAt(run.hero.x, run.hero.z);
      stream.want(part, time * 1000);
      stream.update(time * 1000);
      wait += ((stream.full === part ? 0 : 1) - wait) * (1 - Math.exp(-(dt || 0) * 1.5));
      air.x = baseAir * (1 + wait * 1.6);
      wind.update(run, frame);
    }
  };
}
