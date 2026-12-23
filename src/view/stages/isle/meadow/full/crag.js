// The crag's own meshes: its rock from public/crag.glb (tools/crag.py builds it round the way of
// src/levels/isle/meadow/crag-way.js), in the land's material, so grass grows on its backs and the rock is the land's
// rock; and its water.
import * as THREE from 'three';
import { FALL, POOL, crag, nearCrag } from '../../../../../levels/isle/meadow/crag.js';
import { AIR, ASH, NOISE } from '../../../../light.js';
import { air } from '../../../../mood.js';

/** Whether the land's own mesh leaves (x, z) to the crag's meshes. */
export const cragOwns = (x, z) => nearCrag(x, z) && crag(x, z) !== null;

/** The crag's rock from public/crag.glb (tools/crag.py), in the land's material: grass where it lies flat, rock where
 *  it is steep, as on the land itself. */
export function makeCrag(material, file) {
  const rock = file.scene.getObjectByName('Crag');
  const mesh = new THREE.Mesh(rock.geometry, material);
  mesh.receiveShadow = mesh.castShadow = true;
  mesh.name = 'crag';
  return mesh;
}

/**
 * The waterfall out of the cleft and its pool. Before the meadow's fire the water hangs still and pale; the colour
 * wave sets it running (world.md: "течёт вода"), read from the same lit circles as the ash.
 */
export function makeWater(shared) {
  const group = new THREE.Group();
  const uniforms = { uTime: shared.uTime, uLive: shared.uLive, uAsh: shared.uAsh, ...air };
  const fall = new THREE.Mesh(new THREE.PlaneGeometry(FALL.width, FALL.top - POOL.water, 1, 24)
    .translate(0, (FALL.top + POOL.water) / 2, 0), new THREE.ShaderMaterial({
    uniforms, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    vertexShader: /* glsl */`
varying vec2 vUv; varying vec3 vAt;
void main() {
  vUv = uv; vec3 p = position;
  // The fall leans out from the rock as it drops, and spreads at its foot.
  float drop = 1. - uv.y;
  p.x *= 1. + drop * .6;
  p.z += drop * drop * 1.4;
  vAt = (modelMatrix * vec4(p, 1.)).xyz;
  gl_Position = projectionMatrix * viewMatrix * vec4(vAt, 1.);
}`,
    fragmentShader: /* glsl */`
varying vec2 vUv; varying vec3 vAt; uniform float uTime;
${NOISE}${AIR}${ASH}
void main() {
  float live = uAsh.x > 0. ? liveAt(vAt.xz) : 1.;
  // Streaks that run down: still while the meadow is ash, running once its fire has lit it.
  float t = uTime * mix(.0, 1.6, live);
  float streak = vnoise(vec2(vUv.x * 9., vUv.y * 3. + t * 2.)) * .6 + vnoise(vec2(vUv.x * 23., vUv.y * 7. + t * 3.4)) * .4;
  float edge = smoothstep(0., .18, vUv.x) * smoothstep(1., .82, vUv.x);
  vec3 c = mix(vec3(.55, .66, .74), vec3(.92, .96, 1.), streak);
  c = ashen(c, vAt);
  float foam = smoothstep(.12, 0., vUv.y);
  c = mix(c, vec3(1.), foam * .7);
  gl_FragColor = vec4(air(c, vAt), edge * (.45 + .45 * streak + foam * .3));
}`
  }));
  // Facing out of the cleft, to the east.
  fall.position.set(FALL.x + .6, 0, FALL.z);
  fall.rotation.y = Math.PI / 2;
  fall.renderOrder = 3;
  const pool = new THREE.Mesh(new THREE.CircleGeometry(POOL.r + .3, 32).rotateX(-Math.PI / 2).translate(POOL.x, POOL.water, POOL.z),
    new THREE.ShaderMaterial({
      uniforms, transparent: true, depthWrite: false,
      vertexShader: 'varying vec3 vAt; void main() { vAt = (modelMatrix * vec4(position, 1.)).xyz; gl_Position = projectionMatrix * viewMatrix * vec4(vAt, 1.); }',
      fragmentShader: /* glsl */`
varying vec3 vAt; uniform float uTime;
${NOISE}${AIR}${ASH}
void main() {
  float live = uAsh.x > 0. ? liveAt(vAt.xz) : 1.;
  float d = length(vAt.xz - vec2(${FALL.x.toFixed(2)}, ${FALL.z.toFixed(2)}));
  float rings = .5 + .5 * sin(d * 5. - uTime * 4. * live);
  vec3 c = mix(vec3(.16, .3, .36), vec3(.5, .68, .74), rings * smoothstep(4., 0., d) * .6 + .2);
  gl_FragColor = vec4(air(ashen(c, vAt), vAt), .82);
}`
    }));
  pool.renderOrder = 2;
  group.add(fall, pool);
  return { group };
}
