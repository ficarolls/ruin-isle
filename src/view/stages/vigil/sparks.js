// The four sparks at the end of the prologue (storyboard card 19): they leave the dome together and fall far apart,
// each its own colour and way of falling, so that one counts four; each landing lights the far land for a moment.
// Only the ending uses it; nothing here names or explains them.
import * as THREE from 'three';
import { clamp, smoothstep } from '../../../geometry.js';

/**
 * The four, where they fall seen from the temple looking south: the hammer east into the mountain (heavy, low arc,
 * dust at the peak), the sword's flame west into the forest (a fast red-gold streak, a flash in the trees), the spear
 * south onto the meadow (a straight white-gold line, a glow in the grass), the Dawn into the north bay below (slow, a
 * pale rose star drifting down, a ring on the water). `at` and `land` in world metres; `lift`: the arc's height;
 * `start`/`end`: seconds of the shot.
 */
export const SPARKS = [
  { name: 'hammer', color: [2.6, .9, .25], lift: 80, start: 0, end: 2.6, width: 1.3, land: { kind: 'dust', color: [1.4, .9, .55] } },
  { name: 'flame', color: [2.8, .35, .12], lift: 140, start: .1, end: 2.0, width: .9, land: { kind: 'flash', color: [2.6, .6, .2] } },
  { name: 'spear', color: [2.4, 2.2, 1.6], lift: 40, start: .05, end: 2.3, width: .7, land: { kind: 'glow', color: [2.2, 2.0, 1.2] } },
  { name: 'dawn', color: [2.4, 1.5, 1.7], lift: 25, start: .2, end: 3.6, width: 1.1, land: { kind: 'ring', color: [2.0, 1.4, 1.6] } }
];
const TRAIL = 28;

/** Where a spark is at shot time t: from `from` up over its arc to `to`; the Dawn sinks slowly with a little sway. */
export function sparkAt(spark, from, to, t, out = new THREE.Vector3()) {
  const k = clamp((t - spark.start) / (spark.end - spark.start), 0, 1);
  const e = spark.name === 'dawn' ? smoothstep(0, 1, k) : spark.name === 'hammer' ? k * k * (3 - 2 * k) * .4 + k * k * .6 : k;
  out.lerpVectors(from, to, e);
  out.y += Math.sin(Math.PI * Math.min(1, e * (spark.name === 'flame' ? 1.15 : 1))) * spark.lift;
  if (spark.name === 'dawn') out.x += Math.sin(k * 9) * 4 * (1 - k);
  return out;
}

/** The four comets with their trails and their landings. `targets`: { hammer, flame, spear, dawn } world points. */
export function makeSparks(targets) {
  const group = new THREE.Group(), from = new THREE.Vector3(), p = new THREE.Vector3();
  const count = SPARKS.length * TRAIL;
  const position = new THREE.BufferAttribute(new Float32Array(count * 3), 3).setUsage(THREE.DynamicDrawUsage);
  const color = new THREE.BufferAttribute(new Float32Array(count * 3), 3).setUsage(THREE.DynamicDrawUsage);
  const size = new THREE.BufferAttribute(new Float32Array(count), 1).setUsage(THREE.DynamicDrawUsage);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', position); geometry.setAttribute('color', color); geometry.setAttribute('size', size);
  const material = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexColors: true,
    vertexShader: 'attribute float size; varying vec3 vColor; void main() { vColor = color; vec4 v = modelViewMatrix * vec4(position, 1.); gl_PointSize = size * 900. / -v.z; gl_Position = projectionMatrix * v; }',
    fragmentShader: 'varying vec3 vColor; void main() { float d = length(gl_PointCoord - .5) * 2.; float a = 1. - smoothstep(0., 1., d); gl_FragColor = vec4(vColor * a, a); }'
  });
  const points = new THREE.Points(geometry, material);
  points.frustumCulled = false;
  group.add(points);
  // A landing: one soft light on the far land for a moment (dust, flash, glow or ring: its size and how long it lasts).
  const flashes = SPARKS.map(spark => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
      uniforms: { uColor: { value: new THREE.Vector3(...spark.land.color) }, uAge: { value: 0 }, uRing: { value: spark.land.kind === 'ring' ? 1 : 0 } },
      vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader: `varying vec2 vUv; uniform vec3 uColor; uniform float uAge, uRing;
void main() {
  float d = length(vUv - .5) * 2.;
  float disc = 1. - smoothstep(0., 1., d), ring = 1. - smoothstep(0., .12, abs(d - uAge));
  float a = mix(disc, ring, uRing) * (1. - smoothstep(.4, 1., uAge));
  gl_FragColor = vec4(uColor * a, a);
}` }));
    m.visible = false;
    if (spark.land.kind === 'ring') m.rotation.x = -Math.PI / 2;
    group.add(m);
    return m;
  });
  return {
    group,
    /** The shot's time t (s), from = the dome; `eye` for the flashes to face it. */
    update(t, dome, eye) {
      from.copy(dome);
      SPARKS.forEach((spark, i) => {
        const to = targets[spark.name];
        for (let j = 0; j < TRAIL; j++) {
          const n = i * TRAIL + j, back = j * .035 * (spark.name === 'dawn' ? 2.2 : 1);
          const live = t >= spark.start + back && t <= spark.end + back * .2;
          sparkAt(spark, from, to, t - back, p);
          position.setXYZ(n, p.x, p.y, p.z);
          const fade = (1 - j / TRAIL) ** 1.6;
          color.setXYZ(n, spark.color[0] * fade, spark.color[1] * fade, spark.color[2] * fade);
          size.setX(n, live ? spark.width * (j ? .6 * fade + .1 : 1.4) : 0);
        }
        const age = (t - spark.end) / (spark.land.kind === 'ring' ? 1.6 : spark.land.kind === 'dust' ? 1.4 : .9);
        const flash = flashes[i];
        flash.visible = age >= 0 && age < 1;
        if (flash.visible) {
          flash.position.copy(to);
          flash.scale.setScalar(spark.land.kind === 'ring' ? 60 : spark.land.kind === 'dust' ? 70 : 55);
          if (spark.land.kind !== 'ring' && eye) flash.lookAt(eye);
          flash.material.uniforms.uAge.value = age;
        }
      });
      position.needsUpdate = color.needsUpdate = size.needsUpdate = true;
    }
  };
}
