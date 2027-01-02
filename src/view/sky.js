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
// The storm: two arms that wind in to the eye, made of cloud by noise read in plain (x, y) so nothing has a seam;
// thick at the rim of the eye, thinning outwards. Lit from the eye: a bright rim where the cloud curls over it.
float cloud(vec2 p) {
  float r = length(p), a = atan(p.y, p.x);
  vec2 w = p + vec2(fbm(p * 3. + 1.7), fbm(p * 3. - 4.2)) * .18;
  float arms = sin(a * 2. + log(max(r, .02)) * 3.4 + fbm(w * 2.5) * 1.6) * .5 + .5;
  float puffs = fbm(w * 6.) * .6 + fbm(w * 13. + 3.) * .4;
  float ring = smoothstep(uShape.x - .02, uShape.x + .1, r) * (1. - smoothstep(.45, 1., r) * .75);
  return (arms * .75 + puffs * .8 - .58) * ring;
}
void main() {
  vec2 p = vUv * 2. - 1.; float r = length(p);
  float d = cloud(p), inner = cloud(p * .95);
  float near = 1. - smoothstep(uShape.x, uShape.x + .3, r);
  float lit = clamp((d - inner) * 6., 0., 1.) * (.25 + .75 * near) + smoothstep(.0, .25, d) * near * .55;
  float a1 = smoothstep(.0, .14, d) * (1. - smoothstep(.7, 1., r));
  vec3 c = mix(uDark, uMid, smoothstep(.0, .45, d) * (.35 + .65 * near));
  c = mix(c, uLit, clamp(lit, 0., 1.));
  c += uRim * smoothstep(.02, .2, d) * (1. - smoothstep(.0, .5, d)) * (.3 + .7 * near);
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

const MOON = /* glsl */`
uniform vec3 uMoon, uMoonColor, uBite; uniform vec4 uMoonShape;
vec3 moonlight(vec3 d, vec3 c) {
  // The moon: a disc with soft seas on it, its halo, and the bite of a dark body that stands before it.
  float m = acos(clamp(dot(d, uMoon), -1., 1.));
  vec3 mu = normalize(cross(uMoon, vec3(0., 1., 0.))), mv = cross(mu, uMoon);
  vec2 mq = vec2(dot(d, mu), dot(d, mv)) / uMoonShape.x;
  float facing = step(0., dot(d, uMoon)), rq = length(mq);
  float bitten = uBite.z > 0. ? smoothstep(.985, 1., length(mq - uBite.xy) / uBite.z) : 1.;
  c += (uMoonColor * .045 * exp(-m / uMoonShape.x * .55) * uMoonShape.y + uMoonColor * .25 * exp(-m / uMoonShape.x * 2.2) * bitten) * facing;
  // Only on the disc is its face worth the noise.
  if (rq < 1.02 && facing > 0.) {
    float disc = smoothstep(1., .985, rq);
    float seas = fbm(mq * 2.3 + 4.) * .55 + fbm(mq * 6. + 1.) * .25;
    vec3 face = uMoonColor * (1.05 - smoothstep(.45, .8, seas) * .35) * (1. - .25 * dot(mq, mq));
    c = mix(c, face, disc * bitten);
    c = mix(c, c * .35 + vec3(.004, .006, .016), disc * (1. - bitten));
  }
  return c;
}
`;

// The heavens a stage may add to the dome: a storm's eye that turns slowly, and a moon that a dark disc bites.
const HEAVENS = /* glsl */`
uniform sampler2D uSpiral; uniform vec3 uEye; uniform vec4 uEyeShape;
vec3 heavens(vec3 d, vec3 c) {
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

const STARS = /* glsl */`
vec3 starlight(vec3 d) {
  // Project the upper hemisphere onto a diamond: no seam or pole, and no clock in the pattern.
  vec2 p = d.xz / (abs(d.x) + abs(d.z) + max(d.y, 0.)) * 108.;
  vec2 cell = floor(p), r = hash2(cell), point = .24 + .52 * r;
  float kind = hash1(cell + 67.);
  // Measured on the screen, not on the diamond: near the horizon its cells stretch, and a star drawn in them became a
  // stroke like falling snow. Points of a pixel or so; a few of the brightest a little bigger.
  mat2 toScreen = inverse(mat2(dFdx(p), dFdy(p)) + mat2(1e-6));
  float radius = mix(.75, 1.9, pow(kind, 14.));
  float star = 1. - smoothstep(radius - .6, radius + .6, length(toScreen * (fract(p) - point)));
  star *= mix(.8, 1.25, pow(kind, 14.));
  float arc = dot(d, normalize(vec3(.52, .57, -.64)));
  float band = exp(-arc * arc * 63.) * (.25 + .75 * fbm(d.xz * 9. + d.y * 3.));
  vec3 milk = vec3(.032, .042, .068) * band;
  return (milk + mix(vec3(.49, .65, 1.), vec3(1., .87, .74), r.x) * star
    * smoothstep(.74 - .14 * band, .99, kind) * .88) * smoothstep(.02, .25, d.y);
}
`;

/**
 * heavens (optional): { eye: { dir, angle (radians), turn (radians a second), hole (0..1), lit, mid, dark, rim },
 * moon: { dir, size (radians), color, halo, bite: [x, y, r] in the moon's radii } }.
 * nightMoon (optional): a full moon and stars shown by the hour's night vector.
 */
export function makeSky(renderer, mood, phone, heavens = null, nightMoon = null) {
  const clouds = paintClouds(renderer, mood, phone);
  const spiral = heavens ? paintSpiral(renderer, heavens, phone) : null;
  const moon = heavens?.moon ?? nightMoon;
  const own = heavens ? {
    uSpiral: { value: spiral.texture },
    uEye: { value: new THREE.Vector3(...heavens.eye.dir).normalize() },
    uEyeShape: { value: new THREE.Vector4(heavens.eye.angle, heavens.eye.hole, heavens.eye.turn, 1) }
  } : {};
  if (moon) Object.assign(own, {
    uMoon: { value: new THREE.Vector3(...moon.dir).normalize() },
    uMoonShape: { value: new THREE.Vector4(moon.size, moon.halo, 0, 0) },
    uMoonColor: { value: new THREE.Vector3(...moon.color) },
    uBite: { value: new THREE.Vector3(...(moon.bite ?? [0, 0, 0])) }
  });
  const dome = new THREE.Mesh(new THREE.SphereGeometry(600, 48, 24), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false,
    uniforms: { ...air, uClouds: { value: clouds.texture }, uTime: shared.uTime, ...own },
    vertexShader: 'varying vec3 vDir; void main() { vDir = position; vec4 p = projectionMatrix * viewMatrix * vec4(position + cameraPosition, 1.); gl_Position = p.xyww; }',
    fragmentShader: /* glsl */`
varying vec3 vDir; uniform sampler2D uClouds; uniform float uTime;
uniform vec3 uCloudTint, uDiscColor; uniform vec2 uDisc; uniform vec4 uCloudBlend;
${AIR}
${moon ? NOISE + MOON : ''}${heavens ? HEAVENS : ''}${nightMoon ? STARS : ''}
void main() {
  vec3 d = normalize(vDir), c = skyColor(d);
  float s = dot(d, uSun);
  c += uDiscColor * smoothstep(uDisc.x, uDisc.y, s);
  vec2 uv = vec2(atan(d.x, -d.z) / 6.28318 + .5 - uTime * .00012, asin(d.y) / 1.5708);
  vec2 dx = dFdx(uv), dy = dFdy(uv);
  // Take the short way across the wrap, with the same one-level mip bias.
  dx.x -= round(dx.x);
  dy.x -= round(dy.x);
  ${heavens ? 'c = heavens(d, moonlight(d, c));' : ''}
  ${nightMoon ? `
  if (uNight.x > 0.) c += starlight(d) * uNight.x;
  if (uNight.y > 0.) c = mix(c, moonlight(d, c), uNight.y);
  ` : ''}
  if (d.y > 0.) {
    vec4 k = textureGrad(uClouds, uv, dx * .5, dy * .5);
    vec3 cloud = k.rgb * k.rgb * 2. * uCloudTint + uStormColor * uStorm;
    ${nightMoon ? `
    float silver = smoothstep(.48, .9, dot(k.rgb, vec3(.3, .55, .15)));
    float moonSide = .55 + .45 * max(0., dot(normalize(d.xz + 1e-5), normalize(uMoon.xz)));
    vec3 nightCloud = mix(vec3(.015, .025, .058), vec3(.20, .29, .44), silver * moonSide);
    cloud = mix(cloud, nightCloud, uNight.y);
    ` : ''}
    c = mix(c, mix(cloud, c, uCloudBlend.x + uCloudBlend.y * (1. - smoothstep(0., uCloudBlend.z, d.y))), k.a * smoothstep(0., uCloudBlend.w, d.y));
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
