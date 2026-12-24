// The first meeting with Flick (the shore, scene 1): a spark leaves the break of Tavi's shard, hangs before his face as if
// it looked at him, and arcs into the empty lantern with a short trail of light. Flick has no body in the world yet: the
// light's shape and movement do it. One mesh of a few quads turned to the eye, one draw call, no light and no pass.
// It is drawn over his body: the lantern hangs at his hip under his hand, and the light going into it must be seen.
// The path is a function of the film's time, so a slow device or a skip never changes what is seen.
import * as THREE from 'three';

/** The film's beats in seconds, from the rules (levels/isle/meadow/script.js SHORE): depart, arc, flare, end. */
export const SPARK = { depart: 55 / 60, arc: 95 / 60, flare: 2, end: (120 + 42) / 60 };
const TRAIL = 14, STEP = .009, FLARE = .9;
const ease = t => t * t * (3 - 2 * t);
const clamp01 = t => Math.min(1, Math.max(0, t));

/**
 * Where the spark is at film time `t` (seconds), from the break to the hanging point to the lantern; null before it
 * leaves and after the flare. `out` receives it. from, hang, to: world points.
 */
export function sparkAt(t, from, hang, to, out, wobble = 1) {
  const { depart, arc, flare } = SPARK;
  if (t < depart || t >= flare) return null;
  if (t < depart + .22) return out.copy(from).lerp(hang, 1 - (1 - (t - depart) / .22) ** 3);
  if (t < arc) {
    // It hangs and breathes; twice it leans a little to one side and back, as a head tilts to look.
    const k = t - depart - .22;
    out.copy(hang);
    out.y += Math.sin(k * 7.5) * .012 * wobble;
    const lean = Math.sin(Math.min(1, k / (arc - depart - .22)) * Math.PI * 2) * .025 * wobble;
    return out.set(out.x + lean * .7, out.y, out.z + lean * .7);
  }
  // The arc: up a little and over, then down into the lantern.
  const k = ease(clamp01((t - arc) / (flare - arc))), a = (1 - k) * (1 - k), b = 2 * k * (1 - k), c = k * k;
  const mx = (hang.x + to.x) / 2, my = Math.max(hang.y, to.y) + .22, mz = (hang.z + to.z) / 2;
  return out.set(a * hang.x + b * mx + c * to.x, a * hang.y + b * my + c * to.y, a * hang.z + b * mz + c * to.z);
}

/** The spark's mesh, in `parent` (the hero's group); update it each picture with world points. */
export function makeSpark(parent) {
  const count = TRAIL + 1, at = [], corner = [], index = [];
  for (let i = 0; i < count; i++) {
    for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { at.push(i, 0, 0); corner.push(x, y); }
    const b = i * 4;
    index.push(b, b + 1, b + 2, b, b + 2, b + 3);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(at, 3));
  geometry.setAttribute('corner', new THREE.Float32BufferAttribute(corner, 2));
  geometry.setIndex(index);
  const points = Array.from({ length: count }, () => new THREE.Vector3());
  const uniforms = { uAt: { value: points }, uShow: { value: 0 }, uTrail: { value: 0 }, uTime: { value: 0 }, uSize: { value: 1 } };
  const mesh = new THREE.Mesh(geometry, new THREE.ShaderMaterial({
    uniforms, transparent: true, depthWrite: false, depthTest: false, side: THREE.DoubleSide,
    blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    vertexShader: /* glsl */`
uniform vec3 uAt[${count}]; uniform float uTrail, uTime, uSize; attribute vec2 corner; varying vec2 vP; varying float vK;
void main() {
  float i = position.x, k = i / ${TRAIL}.;
  vP = corner; vK = k;
  // The head: a hot point that flickers; the trail thins behind it.
  float size = i < .5 ? .075 * uSize * (1. + .12 * sin(uTime * 23.)) : .04 * (1. - k * .7) * uTrail;
  vec4 at = modelViewMatrix * vec4(uAt[int(i)], 1.);
  at.xy += corner * size;
  gl_Position = projectionMatrix * at;
}`,
    fragmentShader: /* glsl */`
uniform float uShow, uTrail; varying vec2 vP; varying float vK;
void main() {
  float d = length(vP);
  float core = 1. - smoothstep(.0, .26, d), halo = (1. - smoothstep(.0, 1., d));
  float a = (core + halo * halo * .8) * uShow * (vK < .01 ? 1. : (1. - vK) * (1. - vK) * .8 * uTrail);
  if (a < .004) discard;
  // Gold, white at its heart: sacred fire, not the King's orange.
  vec3 c = mix(vec3(1.6, 1.15, .45), vec3(2.2, 2.05, 1.7), core);
  gl_FragColor = vec4(c * a, a * .45);
}` }));
  mesh.frustumCulled = false;
  mesh.visible = false;
  mesh.renderOrder = 9;
  mesh.name = 'Flick spark';
  parent.add(mesh);
  const p = new THREE.Vector3();
  return {
    mesh,
    /** t: film time (s); from, hang, to: world points; calm: reduced motion (no wobble, a shorter trail). */
    update(t, from, hang, to, time, calm = false) {
      // The flare: the spark stays in the lantern as a swelling glow that settles in .9 s, so the lantern is seen taking it.
      if (t >= SPARK.flare && t < SPARK.flare + FLARE) {
        const k = (t - SPARK.flare) / FLARE;
        mesh.visible = true;
        uniforms.uTrail.value = 0;
        uniforms.uShow.value = 1 - k * k;
        uniforms.uTime.value = time;
        uniforms.uSize.value = 1 + 1.8 * Math.sin(Math.min(1, k * 3) * Math.PI / 2) * (1 - k * .6);
        for (const point of points) parent.worldToLocal(point.copy(to));
        return;
      }
      const head = sparkAt(t, from, hang, to, p, calm ? 0 : 1);
      mesh.visible = !!head;
      if (!head) return;
      const flying = t < SPARK.depart + .22 || t >= SPARK.arc;
      uniforms.uTrail.value = flying && !calm ? 1 : 0;
      uniforms.uShow.value = 1;
      uniforms.uTime.value = time;
      // Bigger for a breath as it comes out, as if it opened its eyes.
      uniforms.uSize.value = 1 + .5 * Math.exp(-Math.max(0, t - SPARK.depart - .22) * 6) * (t > SPARK.depart + .22 ? 1 : 0);
      for (let i = 0; i < points.length; i++) {
        const back = sparkAt(Math.max(SPARK.depart, t - i * STEP), from, hang, to, points[i], calm ? 0 : 1) ?? points[i].copy(head);
        parent.worldToLocal(back);
      }
    },
    hide() { mesh.visible = false; }
  };
}
