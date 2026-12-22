// The sea of clouds far under the stone: one plane, a cheap shader. Billows lit by the moon on their tops, deep violet
// in the hollows, a glow where the lightning is, and far out the sky's own horizon so the sea has no edge.
import * as THREE from 'three';
import { CLOUDS } from '../../../levels/vigil/land.js';
import { AIR, NOISE, shared } from '../../light.js';
import { air } from '../../mood.js';

export function makeClouds() {
  const material = new THREE.ShaderMaterial({
    uniforms: { ...air, uTime: shared.uTime },
    depthWrite: true,
    vertexShader: 'varying vec3 vAt; void main() { vec4 w = modelMatrix * vec4(position, 1.); vAt = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: /* glsl */`
varying vec3 vAt; uniform float uTime;
${NOISE}
${AIR}
void main() {
  vec2 p = vAt.xz * .016 + vec2(uTime * .006, uTime * .0025);
  float big = fbm(p * .5 + 3.1), b = fbm(p + big * 1.3) * .62 + fbm(p * 2.6 - big + 7.) * .38;
  float top = smoothstep(.38, .78, b);
  vec3 deep = vec3(.030, .028, .070), lit = vec3(.25, .25, .42);
  vec3 c = mix(deep, lit, top);
  // The moon's sheen on the tops, brighter towards it.
  vec3 way = vAt - cameraPosition; float far = length(way.xz);
  vec3 d = normalize(way);
  c += vec3(.18, .19, .30) * pow(max(dot(normalize(vec3(-d.x, .25, -d.z)), -uSun * vec3(1., 0., 1.) + vec3(0., .2, 0.)), 0.), 2.) * top * .4;
  c += uStormColor * uStorm * (.25 + .5 * top);
  // Far out the clouds melt into the sky at the horizon.
  c = mix(c, skyColor(normalize(vec3(d.x, 0.01, d.z))), smoothstep(120., 700., far));
  gl_FragColor = vec4(c, 1.);
}`
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(4000, 4000).rotateX(-Math.PI / 2).translate(0, CLOUDS, 0), material);
  mesh.frustumCulled = false;
  mesh.renderOrder = 4;
  return { mesh, update() {} };
}
