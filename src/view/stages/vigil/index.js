// The vigil, first and plain: a round square of pale stone over the clouds, its balustrade, the bridge to the south.
// The bridge, the statues, the temple and the storm come with their own work; this stage carries the crowd.
import * as THREE from 'three';
import { createRun, step } from '../../../sim.js';
import { BRIDGE, SQUARE, ground as land } from '../../../levels/vigil/land.js';
import { makeSky } from '../../sky.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { mood } from '../temple/mood.js';

export const files = ['husk'];
export const hero = 'keeper';                     // the Keeper, not the apprentice (view.js loads keeper.glb)
// The crowd is drawn by view/horde.js: these are the most of each that ever stand on the square at once.
export const foes = { husk: 24, soldier: 2 };

// Rings of slabs round the middle, joints dark, a worn rosette at the centre.
const PAVING = /* glsl */`
vec2 p = vAt.xz - uMiddle; float r = length(p), a = atan(p.y, p.x);
float ring = r / 1.6, row = floor(ring), cells = max(6., floor(row * 6.28 + 6.));
float cell = a / 6.2832 * cells + row * .5;
float joint = min(min(fract(ring), 1. - fract(ring)) * 1.6, min(fract(cell), 1. - fract(cell)) * r * 6.28 / cells);
float grain = vnoise(vAt.xz * 3.1) * .6 + vnoise(vAt.xz * 9.) * .4, slab = hash1(vec2(row, floor(cell)));
diffuseColor.rgb = mix(vec3(.38, .40, .48), vec3(.55, .55, .60), slab * .55 + grain * .45);
diffuseColor.rgb *= mix(.45, 1., smoothstep(.0, .06, joint));
diffuseColor.rgb *= 1. - .25 * smoothstep(1.6, .4, r);
ao = mix(.55, 1., smoothstep(.0, .08, joint));`;

function picture(wave, ticks, at, to, lens = 50) {
  const run = createRun({ seed: 7, level: 'vigil', step: 'horde' });
  if (wave > 1) {
    run.enemies = [];
    Object.assign(run.story, { wave: wave - 1, waveAt: run.tick + 1 });
  }
  for (let i = 0; i < ticks; i++) step(run, { x: 0, z: 0 });
  return { run, at, to, lens };
}

export async function build(kit, _files, breathe) {
  const { renderer, toon } = kit;
  const group = new THREE.Group();
  const paving = toon({ key: 'vigil-paving', head: 'uniform vec2 uMiddle;\n', albedo: PAVING,
    uniforms: { uMiddle: { value: new THREE.Vector2(SQUARE.x, SQUARE.z) } } });
  const floor = new THREE.Mesh(new THREE.CircleGeometry(SQUARE.r + 1.2, 96).rotateX(-Math.PI / 2), paving);
  floor.position.set(SQUARE.x, 0, SQUARE.z);
  floor.receiveShadow = true;
  group.add(floor);
  await breathe();

  // The balustrade: one draw of posts round the square and along the bridge, one of rails.
  const rock = toon({ key: 'vigil-stone', albedo: 'diffuseColor.rgb = vec3(.46, .47, .54) * (.8 + .35 * vnoise(vAt.xz * 2.3 + vAt.y * 3.1));' });
  const posts = [], rails = [];
  const around = Math.round(SQUARE.r * 2 * Math.PI / 2.2), gap = Math.asin((BRIDGE.half + .4) / (SQUARE.r + .5));
  for (let i = 0; i < around; i++) {
    const a = i / around * Math.PI * 2, x = SQUARE.x + Math.sin(a) * (SQUARE.r + .5), z = SQUARE.z + Math.cos(a) * (SQUARE.r + .5);
    if (Math.abs(Math.atan2(Math.sin(a), Math.cos(a))) < gap) continue;            // the bridge comes in from the south
    posts.push([x, z, a]);
  }
  for (let z = BRIDGE.foot + 1; z < BRIDGE.south; z += 2.2) for (const x of [-BRIDGE.half - .4, BRIDGE.half + .4]) posts.push([x, z, 0]);
  const post = new THREE.BoxGeometry(.5, 1.1, .5).translate(0, .55, 0), place = new THREE.Matrix4();
  const postMesh = new THREE.InstancedMesh(post, rock, posts.length);
  posts.forEach(([x, z, a], i) => postMesh.setMatrixAt(i, place.makeRotationY(a).setPosition(x, 0, z)));
  postMesh.castShadow = postMesh.receiveShadow = true;
  // Its bounds would be measured during the warm-up, which draws one instance only: the posts round the square are one draw anyway.
  postMesh.frustumCulled = false;
  const rail = new THREE.TorusGeometry(SQUARE.r + .5, .2, 6, 96, Math.PI * 2 - gap * 2).rotateX(Math.PI / 2).rotateY(-Math.PI / 2 - gap);   // the opening faces south, to the bridge
  rails.push(rail.translate(SQUARE.x, 1.15, SQUARE.z));
  for (const x of [-BRIDGE.half - .4, BRIDGE.half + .4]) rails.push(new THREE.BoxGeometry(.5, .3, BRIDGE.south - BRIDGE.foot).translate(x, 1.15, (BRIDGE.south + BRIDGE.foot) / 2));
  const railMesh = new THREE.Mesh(mergeGeometries(rails), rock);
  railMesh.castShadow = railMesh.receiveShadow = true;
  const deck = new THREE.Mesh(new THREE.BoxGeometry(BRIDGE.half * 2 + 1.4, 1.2, BRIDGE.south - BRIDGE.foot + 1).translate(0, -.6, (BRIDGE.south + BRIDGE.foot - 1) / 2), paving);
  deck.receiveShadow = true;
  // Under the square the stone goes down into the clouds.
  const base = new THREE.Mesh(new THREE.CylinderGeometry(SQUARE.r + 1.2, SQUARE.r - 3, 14, 48, 1, true).translate(SQUARE.x, -7, SQUARE.z), rock);
  group.add(postMesh, railMesh, deck, base);
  await breathe();

  // Clouds below: the sky's own colours, far down.
  const clouds = new THREE.Mesh(new THREE.PlaneGeometry(1200, 1200).rotateX(-Math.PI / 2).translate(0, -24, 0),
    toon({ key: 'vigil-clouds', albedo: 'diffuseColor.rgb = vec3(.10, .12, .20) * (.6 + .8 * fbm(vAt.xz * .02 + uTime * .004));' }));
  group.add(clouds);
  const sky = makeSky(renderer, mood, kit.phone);
  group.add(sky.dome);

  const views = [
    picture(3, 70, [0, 9, 17], [0, 0, -3], 52),
    picture(1, 5, [6, 3.5, 14], [0, 1.2, 4], 48)
  ];
  return {
    name: 'vigil', group, mood, camera, views, reach: 26,
    ground: (x, z) => land.walk(x, z) <= .6 ? land.height(x, z) : null,
    reset() {},
    dispose() { sky.dispose(); },
    event() {},
    update() {}
  };
}

const RAD = Math.PI / 180;
const frame = { wide: 0, foe: null };
// Over the crowd the eye stands back and looks down a little, so the whole ring round the hero shows.
const camera = {
  pitch: 24 * RAD, length: 8.4, lens: 50, portrait: { length: 14, lens: 70 },
  frame(run) {
    frame.wide = run.stepName === 'horde' ? 1 : 0;
    return frame;
  },
  // The eye stays inside the balustrade: beyond it there is only the drop to the clouds.
  room(x, z, dx, dz, far) {
    for (let s = .3; s < far; s += .3) if (land.walk(x + dx * s, z + dz * s) > .9) return s;
    return far;
  },
  clip(pivot, direction, length) {
    for (let s = .15; s < length + .15; s += .15) {
      const at = Math.min(s, length), py = pivot.y + direction.y * at;
      if (py < .4) return Math.max(2.4, at - .45);
    }
    return length;
  }
};
