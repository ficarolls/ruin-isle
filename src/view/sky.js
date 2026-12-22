// Paint the clouds once and tint their dome with the live light.
import * as THREE from 'three';
import { fbm, smoothstep } from '../geometry.js';
import { AIR, NOISE, shared } from './light.js';
import { air } from './mood.js';

const CLOUDS = /* glsl */`
varying vec2 vUv;
${NOISE}
uniform vec2 uSunAt;
uniform vec3 uHot, uHotSun, uMid, uMidSun, uDark, uDarkSun, uCover;
// Loop bounds from a uniform keep the compiler from unrolling everything: on Windows that took seconds.
uniform int uOne;
float puffs(vec2 p) {                       // rounded cells, the shape of a cumulus head
  vec2 i = floor(p), f = fract(p); float d = 1.;
  for (int y = -uOne; y <= uOne; y++) for (int x = -uOne; x <= uOne; x++) {
    vec2 g = vec2(x, y), o = hash2(i + g) * .8 + .1;
    d = min(d, length(g + o - f));
  }
  return 1. - d;
}
float billow(vec2 p) {
  const float S[4] = float[4](1., 2.1, 4.3, 8.7), O[4] = float[4](0., 5., 9., 0.), W[4] = float[4](.52, .27, .14, .07);
  float s = 0.;
  for (int k = 0; k < uOne * 4; k++) s += puffs(p * S[k] + O[k]) * W[k];
  return s;
}
// One bank of cloud: x runs round the horizon, y is elevation. Flat base, heaped top.
float bank(vec2 p, float base, float tall, float scale, float seed, float cover) {
  float hump = vnoise(vec2(p.x * scale * .38 + seed, seed)) * .65 + vnoise(vec2(p.x * scale * 1.1 + seed, seed + 4.)) * .35;
  float top = base + tall * smoothstep(1. - cover, 1.05, hump + .12 + (puffs(vec2(p.x * scale * .8 + seed, seed)) - .6) * .35);
  float y = (p.y - base) / max(top - base, .001);
  float round_ = 1. - y * y;
  float d = round_ * .62 + .30 * smoothstep(.75, .25, y) * smoothstep(.30, .65, (top - base) / tall) + (billow(vec2(p.x * scale, p.y * scale * 1.15) + seed) - .56) * .95;
  // Past the south the heaps shrink away, so the two ends of the painting can overlap.
  d -= 1.1 * smoothstep(2.95, 3.55, abs(p.x));
  return (d - .7 * smoothstep(.50, .12, (top - base) / tall)) * smoothstep(-.10, .12, y) * step(base + .004, top);
}
vec4 layer(vec2 p, float base, float tall, float scale, float seed, float cover, vec3 litC, vec3 midC, vec3 darkC) {
  float d = bank(p, base, tall, scale, seed, cover);
  float a = smoothstep(.20, .30, d);
  if (a <= 0.) return vec4(0.);
  vec2 to = normalize(uSunAt - p + vec2(0., .12));
  float around[2];
  for (int k = 0; k < uOne * 2; k++) around[k] = bank(p + to * (k == 0 ? .05 : .12) * 8. / scale, base, tall, scale, seed, cover);
  float near = around[0], far = around[1];
  float light = smoothstep(-.18, .34, (d - near) * 1.1 + (d - far) * .6 + .06);
  float rise = smoothstep(base, base + tall, p.y);
  vec3 c = mix(darkC, midC, smoothstep(.12, .55, light + rise * .25));
  c = mix(c, litC, smoothstep(.50, .82, light + rise * .12));
  c += litC * .5 * (1. - smoothstep(.22, .40, d)) * exp(-length((uSunAt - p) * vec2(.8, 1.)) * 1.6);   // bright hem near the sun
  return vec4(c, a);
}
vec4 paint(vec2 p) {
  float sunny = exp(-length((uSunAt - p) * vec2(.55, .9)) * .9);
  vec3 hot = mix(uHot, uHotSun, sunny), mid = mix(uMid, uMidSun, sunny), dark = mix(uDark, uDarkSun, sunny);
  vec4 sum = vec4(0.);
  // High feathers first, then three heaps, nearest last.
  float wisps = smoothstep(.50, .85, fbm(vec2(p.x * 2.1 + p.y * 1.6, p.y * 9. - p.x * .8) + vec2(0., fbm(p * 3.) * 1.6))) * smoothstep(.30, .55, p.y) * (1. - smoothstep(.95, 1.3, p.y));
  sum = vec4(mix(mid, hot, .75), wisps * .50 * smoothstep(3.49, 2.79, abs(p.x)));
  const vec4 BANKS[3] = vec4[3](vec4(.085, .20, 5.5, 3.1), vec4(.035, .34, 3.6, 11.7), vec4(.42, .17, 4.2, 27.3));
  for (int k = 0; k < uOne * 3; k++) {
    vec4 b = BANKS[k];
    vec4 l = k == 0 ? layer(p, b.x, b.y, b.z, b.w, uCover.x, mix(hot, mid, .35), mix(mid, dark, .2), mix(dark, mid, .35))
      : layer(p, b.x, b.y, b.z, b.w, k == 1 ? uCover.y : uCover.z, k == 1 ? hot : hot * 1.04, mid, dark);
    sum = mix(sum, vec4(l.rgb, 1.), l.a * (k == 0 ? .85 : .95));
  }
  return sum;
}
void main() {
  vec2 p = vec2((vUv.x - .5) * 6.28318, vUv.y * 1.5708);
  // Both ends of the painting run on past the south, one lies over the other: the east end on top.
  vec4 ends[2];
  for (int k = 0; k < (abs(p.x) > 2.7 ? uOne * 2 : uOne); k++) ends[k] = paint(p - vec2(float(k) * sign(p.x) * 6.28318, 0.));
  vec4 clouds = ends[0];
  if (abs(p.x) > 2.7) {
    vec4 far = ends[1];
    if (p.x < 0.) { far = clouds; clouds = ends[1]; }
    clouds = vec4(mix(far.rgb, clouds.rgb, clouds.a / max(clouds.a + far.a * (1. - clouds.a), 1e-4)), clouds.a + far.a * (1. - clouds.a));
  }
  gl_FragColor = vec4(sqrt(max(clouds.rgb, 0.) * .5), clouds.a);
}`;

function paintClouds(renderer, mood, phone) {
  // Keep more of the dark cloud tones in the byte texture.
  const target = new THREE.WebGLRenderTarget(phone ? 2816 : 4096, phone ? 704 : 1024, { depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, wrapS: THREE.RepeatWrapping });
  const sun = new THREE.Vector3(...mood.sun).normalize();
  const sunAt = new THREE.Vector2(Math.atan2(sun.x, -sun.z), Math.asin(sun.y));
  const uniforms = { uSunAt: { value: sunAt }, uOne: { value: 1 } };
  for (const key of ['hot', 'hotSun', 'mid', 'midSun', 'dark', 'darkSun', 'cover']) {
    uniforms['u' + key[0].toUpperCase() + key.slice(1)] = { value: new THREE.Vector3(...mood.clouds[key]) };
  }
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
    uniforms, vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }', fragmentShader: CLOUDS, depthTest: false
  }));
  const before = renderer.getRenderTarget();
  renderer.setRenderTarget(target);
  renderer.render(quad, new THREE.Camera());
  renderer.setRenderTarget(before);
  quad.material.dispose();
  quad.geometry.dispose();
  return target;
}

// The eye of a storm, painted once: cloud arms that wind in round a clear hole. Polar: the middle is the eye.
const SPIRAL = /* glsl */`
varying vec2 vUv;
${NOISE}
uniform vec3 uLit, uMid, uDark, uRim; uniform vec2 uShape;
// Rounded heads of cloud, as in a cumulus: the cells of a Worley pattern whose columns wrap after n, so a band of
// them closes round the eye without a seam.
float heads(vec2 p, float n) {
  vec2 i = floor(p), f = fract(p); float d = 1.;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    vec2 g = vec2(x, y), o = hash2(vec2(mod(i.x + g.x, n), i.y + g.y)) * .8 + .1;
    d = min(d, length(g + o - f));
  }
  return 1. - d;
}
// How thick the cloud is at p. In log-polar space (angle, log distance) shapes keep their proportions at every
// distance from the eye; a shear winds them into a spiral.
float dens(vec2 p) {
  float r = length(p), l = log(max(r, .02)), a = atan(p.y, p.x) / 6.28318 + .5;
  vec2 q = vec2(a * 12. + l * 2., l * 12. / 6.28318);
  float lumps = heads(q, 12.) * .55 + heads(q * 2. + vec2(0., 3.7), 24.) * .25 + heads(q * 4. + vec2(0., 1.3), 48.) * .13 + heads(q * 8. + vec2(0., 5.1), 96.) * .07;
  float hole = smoothstep(uShape.x, uShape.x + .14, r + (lumps - .5) * .1);
  return (lumps - .42 + smoothstep(.95, .45, r) * .16) * hole;
}
void main() {
  vec2 p = vUv * 2. - 1.; float r = length(p);
  float d = dens(p);
  // Lit from the eye: a mass is bright where its thickness rises towards the middle, most of all near the rim.
  float inner = dens(p * .97);
  float rim = 1. - smoothstep(uShape.x, uShape.x + .28, r);
  float edge = clamp((d - inner) * 5., 0., 1.) * (.12 + .88 * rim) + smoothstep(.05, .35, d) * rim * .3;
  // Cloud has an edge: the masses end in a short soft rim, not a long smear.
  float a1 = smoothstep(.03, .13, d) * smoothstep(1., .62, r);
  vec3 c = mix(uDark, uMid, smoothstep(.05, .5, d) * (.25 + .75 * rim));
  c = mix(c, uLit, clamp(edge, 0., 1.));
  c += uRim * smoothstep(.0, .25, d) * smoothstep(.6, .1, d) * rim * .4;
  gl_FragColor = vec4(sqrt(max(c, 0.) * .5), a1);
}`;

function paintSpiral(renderer, heavens, phone) {
  const size = phone ? 1024 : 2048;
  const target = new THREE.WebGLRenderTarget(size, size, { depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
  const { lit, mid, dark, rim, hole } = heavens.eye;
  const uniforms = { uLit: { value: new THREE.Vector3(...lit) }, uMid: { value: new THREE.Vector3(...mid) }, uDark: { value: new THREE.Vector3(...dark) },
    uRim: { value: new THREE.Vector3(...rim) }, uShape: { value: new THREE.Vector2(hole, hole + .35) } };
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
    uniforms, vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }', fragmentShader: SPIRAL, depthTest: false
  }));
  const before = renderer.getRenderTarget();
  renderer.setRenderTarget(target);
  renderer.render(quad, new THREE.Camera());
  renderer.setRenderTarget(before);
  quad.material.dispose();
  quad.geometry.dispose();
  return target;
}

// The heavens a stage may add to the dome: a storm's eye that turns slowly, and a moon that a dark disc bites.
const HEAVENS = /* glsl */`
uniform sampler2D uSpiral; uniform vec3 uEye, uMoon, uMoonColor, uBite; uniform vec4 uEyeShape, uMoonShape;
vec3 heavens(vec3 d, vec3 c) {
  // The moon: a disc with soft seas on it, its halo, and the bite of a dark body that stands before it.
  float m = acos(clamp(dot(d, uMoon), -1., 1.));
  vec3 mu = normalize(cross(uMoon, vec3(0., 1., 0.))), mv = cross(mu, uMoon);
  vec2 mq = vec2(dot(d, mu), dot(d, mv)) / uMoonShape.x;
  float facing = step(0., dot(d, uMoon)), rq = length(mq);
  float bitten = smoothstep(.985, 1., length(mq - uBite.xy) / uBite.z);
  c += (uMoonColor * .045 * exp(-m / uMoonShape.x * .55) * uMoonShape.y + uMoonColor * .25 * exp(-m / uMoonShape.x * 2.2) * bitten) * facing;
  // Only on the disc is its face worth the noise.
  if (rq < 1.02 && facing > 0.) {
    float disc = smoothstep(1., .985, rq);
    float seas = fbm(mq * 2.3 + 4.) * .55 + fbm(mq * 6. + 1.) * .25;
    vec3 face = uMoonColor * (1.05 - smoothstep(.45, .8, seas) * .35) * (1. - .25 * dot(mq, mq));
    c = mix(c, face, disc * bitten);
    c = mix(c, c * .35 + vec3(.004, .006, .016), disc * (1. - bitten));
  }
  // The eye: the painted arms laid round its axis and turned by time. Its place in the painting and how fast that
  // changes across the screen are found outside the branch: derivatives inside one are undefined on some cards.
  float e = acos(clamp(dot(d, uEye), -1., 1.));
  vec3 eu = normalize(cross(uEye, vec3(0., 1., 0.))), ev = cross(eu, uEye);
  vec2 q = normalize(vec2(dot(d, eu), dot(d, ev)) + 1e-6) * e / uEyeShape.x;
  float turn = uTime * uEyeShape.z;
  q = mat2(cos(turn), -sin(turn), sin(turn), cos(turn)) * q * .5 + .5;
  vec2 qx = dFdx(q), qy = dFdy(q);
  if (e < uEyeShape.x) {
    vec4 k = textureGrad(uSpiral, q, qx, qy);
    c = mix(c, k.rgb * k.rgb * 2. * uCloudTint + uStormColor * uStorm * .8, k.a * uEyeShape.w);
  }
  return c;
}
`;

/**
 * heavens (optional): { eye: { dir, angle (radians), turn (radians a second), hole (0..1), lit, mid, dark, rim },
 * moon: { dir, size (radians), color, halo, bite: [x, y, r] in the moon's radii } }.
 */
export function makeSky(renderer, mood, phone, heavens = null) {
  const clouds = paintClouds(renderer, mood, phone);
  const spiral = heavens ? paintSpiral(renderer, heavens, phone) : null;
  const own = heavens ? {
    uSpiral: { value: spiral.texture },
    uEye: { value: new THREE.Vector3(...heavens.eye.dir).normalize() },
    uEyeShape: { value: new THREE.Vector4(heavens.eye.angle, heavens.eye.hole, heavens.eye.turn, 1) },
    uMoon: { value: new THREE.Vector3(...heavens.moon.dir).normalize() },
    uMoonShape: { value: new THREE.Vector4(heavens.moon.size, heavens.moon.halo, 0, 0) },
    uMoonColor: { value: new THREE.Vector3(...heavens.moon.color) },
    uBite: { value: new THREE.Vector3(...heavens.moon.bite) }
  } : {};
  const dome = new THREE.Mesh(new THREE.SphereGeometry(600, 48, 24), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false,
    uniforms: { ...air, uClouds: { value: clouds.texture }, uTime: shared.uTime, ...own },
    vertexShader: 'varying vec3 vDir; void main() { vDir = position; vec4 p = projectionMatrix * viewMatrix * vec4(position + cameraPosition, 1.); gl_Position = p.xyww; }',
    fragmentShader: /* glsl */`
varying vec3 vDir; uniform sampler2D uClouds; uniform float uTime;
uniform vec3 uCloudTint, uDiscColor; uniform vec2 uDisc; uniform vec4 uCloudBlend;
${AIR}
${heavens ? NOISE + HEAVENS : ''}
void main() {
  vec3 d = normalize(vDir), c = skyColor(d);
  float s = dot(d, uSun);
  c += uDiscColor * smoothstep(uDisc.x, uDisc.y, s);
  vec2 uv = vec2(atan(d.x, -d.z) / 6.28318 + .5 - uTime * .00012, asin(d.y) / 1.5708);
  vec2 dx = dFdx(uv), dy = dFdy(uv);
  // Take the short way across the wrap, with the same one-level mip bias.
  dx.x -= round(dx.x);
  dy.x -= round(dy.x);
  ${heavens ? 'c = heavens(d, c);' : ''}
  if (d.y > 0.) {
    vec4 k = textureGrad(uClouds, uv, dx * .5, dy * .5);
    c = mix(c, mix(k.rgb * k.rgb * 2. * uCloudTint + uStormColor * uStorm, c, uCloudBlend.x + uCloudBlend.y * (1. - smoothstep(0., uCloudBlend.z, d.y))), k.a * smoothstep(0., uCloudBlend.w, d.y));
  }
  gl_FragColor = vec4(c, 1.);
}`
  }));
  dome.frustumCulled = false;
  dome.renderOrder = 5;                                   // after the solid world, so most of it is never drawn
  return { dome, dispose() { clouds.dispose(); spiral?.dispose(); } };
}

// Rock islands round the horizon and the hill that carries the temple. Height is a function, so every one has its own outline.
export async function makeIsland(breathe, cx, cz, rx, rz, tall, seed, flat = .35, detail = 72, trim = false) {
  const geometry = new THREE.PlaneGeometry(2.5, 2.5, detail, detail).rotateX(-Math.PI / 2);
  const p = geometry.attributes.position;
  for (let i = 0; i < p.count; i++) {
    if (i % (detail + 1) === 0) await breathe();
    const x = p.getX(i), z = p.getZ(i);
    const r = Math.hypot(x, z) + (fbm(x * 2.2 + seed, z * 2.2) - .5) * .55;
    const body = smoothstep(1, flat, r);
    const steps = body * 4 + fbm(x * 5 + seed, z * 5) * .8, terrace = (Math.floor(steps) + smoothstep(.25, .8, steps % 1)) / 4.6;
    const y = (body * .45 + terrace * .55) * tall + (fbm(x * 9 + seed, z * 9) - .5) * tall * .10 * body - (1 - body) * 4;
    p.setXYZ(i, cx + x * rx, y, cz + z * rz);
  }
  geometry.computeVertexNormals();
  if (trim) {
    // The opaque sea covers fully submerged faces.
    const indices = geometry.index.array, above = [];
    for (let i = 0; i < indices.length; i += 3) {
      const a = indices[i], b = indices[i + 1], c = indices[i + 2];
      if (Math.max(p.getY(a), p.getY(b), p.getY(c)) >= -.05) above.push(a, b, c);
    }
    geometry.setIndex(above);
  }
  return geometry;
}
