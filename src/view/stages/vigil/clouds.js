// The sea of clouds far under the stone: one plane, a cheap shader. Billows lit by the moon on their tops, deep violet
// in the hollows, a glow where the lightning is, and far out the sky's own horizon so the sea has no edge.
import * as THREE from 'three';
import { BRIDGE, CLOUDS, SQUARE } from '../../../levels/vigil/land.js';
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
  // Two layers of noise, the second warped by the first: enough for billows at this distance, cheap on a phone.
  float big = vnoise(p * .5 + 3.1), b = fbm(p + big * 1.3);
  float top = smoothstep(.38, .78, b);
  vec3 deep = vec3(.012, .014, .036), lit = vec3(.11, .12, .22);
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
  const puffs = makePuffs();
  return { mesh, puffs };
}

// Banks of cloud that hug the piers and the square's foot, under the stone: soft cards in one draw, turned to the eye.
function makePuffs() {
  const list = [], random = seeded(11);
  // Banks round the piers and between the guardians, a little under the deck, and a ring round the square's foot.
  for (let z = BRIDGE.foot + 2; z < BRIDGE.south + 14; z += 4) for (const side of [-1, 1]) {
    list.push([side * (7 + random() * 18), -3 - random() * 8, z + random() * 3, 16 + random() * 14]);
  }
  for (let i = 0; i < 22; i++) {
    const a = i / 22 * Math.PI * 2, r = SQUARE.r + 5 + random() * 14;
    list.push([Math.sin(a) * r, -4 - random() * 9, -Math.cos(a) * r, 18 + random() * 16]);
  }
  // A ring at the foot of the crags round the stair and the court: it shows how high the court stands.
  for (let i = 0; i < 16; i++) {
    const side = i % 2 ? 1 : -1;
    list.push([side * (16 + random() * 22), -2 - random() * 8, -20 - random() * 50, 22 + random() * 18]);
  }
  const geometry = new THREE.PlaneGeometry(1, 1);
  geometry.setAttribute('aPuff', new THREE.InstancedBufferAttribute(new Float32Array(list.flatMap(([, , , size], i) => [size, (i * .37) % 1])), 2));
  const material = new THREE.ShaderMaterial({
    uniforms: { ...air, uTime: shared.uTime }, transparent: true, depthWrite: false,
    vertexShader: /* glsl */`
attribute vec2 aPuff; varying vec2 vUv; varying vec2 vSeed; varying vec3 vAt;
void main() {
  vUv = uv; vSeed = aPuff;
  vec3 base = (modelMatrix * instanceMatrix * vec4(0., 0., 0., 1.)).xyz;
  vec3 e = cameraPosition - base; vec3 side = normalize(vec3(e.z, 0., -e.x));
  vec3 p = base + side * position.x * aPuff.x + vec3(0., position.y * aPuff.x * .45, 0.);
  vAt = p;
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.);
}`,
    fragmentShader: /* glsl */`
varying vec2 vUv; varying vec2 vSeed; varying vec3 vAt; uniform float uTime;
${NOISE}
${AIR}
void main() {
  vec2 q = vUv - .5; q.y *= 1.6;
  float n = fbm(vUv * vec2(3., 2.) + vec2(vSeed.y * 17. + uTime * .015, vSeed.y * 5.));
  float a = smoothstep(.5, .1, length(q) + (n - .5) * .45) * .62;
  if (a < .01) discard;
  float top = smoothstep(.2, .9, vUv.y + (n - .5) * .5);
  vec3 c = mix(vec3(.025, .028, .06), vec3(.16, .17, .30), top) + uStormColor * uStorm * .3;
  c = air(c, vAt);
  gl_FragColor = vec4(c * a, a);
}`,
    premultipliedAlpha: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor
  });
  const mesh = new THREE.InstancedMesh(geometry, material, list.length), m = new THREE.Matrix4();
  list.forEach(([x, y, z], i) => mesh.setMatrixAt(i, m.makeTranslation(x, y, z)));
  mesh.frustumCulled = false;
  mesh.renderOrder = 5;
  return mesh;
}

function seeded(seed) {
  return () => (seed = (seed * 16807) % 2147483647) / 2147483647;
}
