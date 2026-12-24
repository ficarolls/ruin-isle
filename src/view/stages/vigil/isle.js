// The isle far to the south, seen only in the ending's high shot (storyboard card 19): where the four sparks fall. Seen
// from high over the southern sea looking north, toward the moon and the temple: the forest at the left (west), the
// mountain with the round hole through its peak at the right (east), the meadow in the middle, the bay on its north
// shore. One moonlit height field with its colours in the vertices, the sea with the moon's path on it, the forest,
// the hole and a few thin clouds: all hidden but in that shot. Its own small light (the moon from the north, its rim on
// the peaks and the tree tops, and a haze that grows with distance and swallows the horizon), not the scene's.
import * as THREE from 'three';

const SEA = -20;
/** The high shot's eye (storyboard card 19): over the southern sea, looking north at the isle, the moon and the temple. */
export const EYE19 = new THREE.Vector3(60, 150, 980);
export const ISLE = {
  centre: new THREE.Vector3(0, SEA + 2, 500), radius: 230,
  meadow: new THREE.Vector3(0, SEA + 5, 540), forest: new THREE.Vector3(-150, SEA + 12, 470),
  mountain: new THREE.Vector3(160, 62, 470), bay: new THREE.Vector3(30, SEA, 300)
};

const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const bump = (x, z, at, s) => Math.exp(-((x - at.x) ** 2 + (z - at.z) ** 2) / (2 * s * s));

/** The land's height over the sea at world x, z, and how much of it is land (1) or sea floor (0). */
export function isleHeight(x, z) {
  const lx = x - ISLE.centre.x, lz = z - ISLE.centre.z, a = Math.atan2(lz, lx);
  const coast = ISLE.radius * (1 + .12 * Math.sin(a * 5) + .07 * Math.sin(a * 11 + 1.3) + .03 * Math.sin(a * 23 + .4));
  const land = smooth(1.04, .86, Math.hypot(lx, lz) / coast);
  const roll = 2.2 * Math.sin(x * .031 + 1.1) * Math.sin(z * .027) + 1.3 * Math.sin(x * .071 - z * .053);
  let h = land * (5 + roll * land) - 7 * (1 - land);
  // The mountain is rock: ridges and gullies run down from its peak, not a smooth hill.
  const peak = bump(x, z, ISLE.mountain, 46), around = Math.atan2(z - ISLE.mountain.z, x - ISLE.mountain.x);
  const ridges = 1 + .22 * Math.abs(Math.sin(around * 4.5 + Math.sin(around * 2) * 1.3)) - .11 + .06 * Math.sin(x * .19 + z * .23);
  h += 92 * peak * ridges + 18 * bump(x, z, ISLE.mountain, 110);
  h += 6 * bump(x, z, ISLE.forest, 60);
  h -= 16 * bump(x, z, ISLE.bay, 42);
  h -= 3 * bump(x, z, ISLE.meadow, 60) * land;
  return { h, land };
}

// Each landing mark sits on the ground there (the bay on the water).
for (const at of [ISLE.meadow, ISLE.forest, ISLE.mountain]) at.y = SEA + isleHeight(at.x, at.z).h + 1;

export function makeIsle(moonDir = [-.02, .335, -.942]) {
  const group = new THREE.Group();
  const moon = new THREE.Vector3(...moonDir).normalize();
  const uniforms = { uMoon: { value: moon }, uTime: { value: 0 }, uHaze: { value: new THREE.Color(.016, .02, .045) } };
  // The land's light: the moon from the north, a cold sky from above, its rim on the edges that turn from us toward it,
  // the haze over all of it with distance.
  // The haze: light over the isle, whole by 1.35 km, before the eye's far plane cuts the sea, so no line is left.
  const shared = `
uniform vec3 uMoon, uHaze; uniform float uTime;
float haze(float far) { return .05 * smoothstep(150., 600., far) + .95 * smoothstep(600., 1350., far); }
vec3 lit(vec3 albedo, vec3 n, vec3 toEye, float far) {
  float moonLit = max(dot(n, uMoon), 0.), sky = .5 + .5 * n.y;
  // The rim: only faces turned toward the moon and away from us (ridges, peaks, tree tops), never the flat fields.
  float rim = pow(1. - max(dot(n, toEye), 0.), 4.) * smoothstep(.1, .6, dot(n, normalize(vec3(uMoon.x, 0., uMoon.z))));
  vec3 c = albedo * (vec3(.09, .11, .21) * sky + vec3(.95, .98, 1.1) * moonLit * 1.6) + vec3(.5, .58, .85) * rim * .8;
  return mix(c, uHaze, haze(far));
}`;
  const landMaterial = (color, instanced = false) => new THREE.ShaderMaterial({
    uniforms, vertexColors: !color,
    vertexShader: `varying vec3 vColor, vAt; varying vec3 vNormal;
void main() {
  vColor = ${color ? `vec3(${color.r.toFixed(3)}, ${color.g.toFixed(3)}, ${color.b.toFixed(3)})` : 'color'};
  vec4 w = modelMatrix * ${instanced ? 'instanceMatrix * ' : ''}vec4(position, 1.);
  vAt = w.xyz; vNormal = normalize(mat3(modelMatrix) * ${instanced ? 'mat3(instanceMatrix) * ' : ''}normal);
  gl_Position = projectionMatrix * viewMatrix * w;
}`,
    fragmentShader: `${shared}
varying vec3 vColor, vAt; varying vec3 vNormal;
void main() {
  vec3 n = normalize(cross(dFdx(vAt), dFdy(vAt)));            // faceted: the land breaks in planes
  if (dot(n, vNormal) < 0.) n = -n;
  vec3 toEye = normalize(cameraPosition - vAt);
  gl_FragColor = vec4(lit(vColor, n, toEye, distance(cameraPosition, vAt)), 1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}` });
  // The land: a height field, coloured in moonlight: surf at the waterline, wet sand, dark grass in patches, the paler
  // meadow, grey rock up high.
  const size = 640, n = 160;
  const field = new THREE.PlaneGeometry(size, size, n, n).rotateX(-Math.PI / 2).translate(ISLE.centre.x, 0, ISLE.centre.z);
  const pos = field.attributes.position, colors = new Float32Array(pos.count * 3);
  const foam = new THREE.Color(.62, .66, .74), sand = new THREE.Color(0x8d8a7c), grass = new THREE.Color(0x2e443d), meadow = new THREE.Color(0x5a7059);
  const rock = new THREE.Color(0x5a5866), floor = new THREE.Color(0x1d2c45), c = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i), { h } = isleHeight(x, z);
    pos.setY(i, SEA + (h < 0 ? h * 3 - .6 : h));         // under the water well under it: no shallows fight the sea
    if (h < 0) c.copy(floor).lerp(foam, Math.max(0, 1 + h / .8));
    else if (h < .5) c.copy(foam);
    else if (h < 1.6) c.copy(sand);
    else {
      // Value steps: fields and copses as patches of lighter and darker green.
      const patch = .82 + .3 * (Math.sin(x * .045 + Math.sin(z * .03) * 2) * Math.sin(z * .05 - x * .02) > .15 ? 1 : 0);
      c.copy(grass).multiplyScalar(patch).lerp(sand, smooth(3, 1.6, h));
      c.lerp(meadow, bump(x, z, ISLE.meadow, 55) * .9);
      c.lerp(rock, smooth(16, 40, h));
    }
    colors.set([c.r, c.g, c.b], i * 3);
  }
  field.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  field.computeVertexNormals();
  const ground = new THREE.Mesh(field, landMaterial(null));
  // The sea: dark, the moon's path glittering on it toward the moon, all of it fading into the haze, no line between.
  const sea = new THREE.Mesh(new THREE.CircleGeometry(6000, 64).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
    uniforms,
    vertexShader: 'varying vec3 vAt; void main() { vec4 w = modelMatrix * vec4(position, 1.); vAt = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: `${shared}
varying vec3 vAt;
float wave(vec2 p) { return sin(p.x * .21 + uTime * 1.3) * sin(p.y * .17 - uTime * .9) + .6 * sin(p.x * .53 - p.y * .41 + uTime * 2.1); }
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5); }
void main() {
  vec3 toEye = normalize(cameraPosition - vAt);
  vec2 q = vAt.xz;
  // The waves' lines fade near the eye and where it looks steeply down: up close they would read as stripes.
  float near = smoothstep(120., 420., distance(cameraPosition, vAt)) * smoothstep(.95, .6, toEye.y);
  vec3 n = normalize(vec3(.025 * near * wave(q * .7 + wave(q.yx * .13)), 1., .025 * near * wave(q.yx * .8 + 17.)));
  vec3 r = reflect(-toEye, n);
  // The moon's path: a soft sheen toward the moon, and in it sparse glints that come and go, never a pattern.
  float toward = max(dot(r, uMoon), 0.), path = pow(toward, 40.);
  vec2 cellAt = floor(q * .7) + floor(uTime * 3.) * vec2(7.13, 3.71);
  float glint = step(.965, hash(cellAt)) * pow(toward, 14.);
  vec3 c = vec3(.01, .017, .04) + vec3(.55, .6, .78) * path * .7 + vec3(.9, .95, 1.1) * glint * 1.2;
  gl_FragColor = vec4(mix(c, uHaze, haze(distance(cameraPosition, vAt))), 1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}` }));
  sea.position.set(ISLE.centre.x, SEA, ISLE.centre.z);
  // The forest: dark cones on the western hills, their tops taking the moon's rim.
  const cones = new THREE.InstancedMesh(new THREE.ConeGeometry(6, 20, 6), landMaterial(new THREE.Color(0x1c3a26), true), 150);
  const m = new THREE.Matrix4();
  for (let i = 0; i < 150; i++) {
    const a = i * 2.399, r = 6 + Math.sqrt(i) * 6.4, x = ISLE.forest.x + Math.cos(a) * r, z = ISLE.forest.z + Math.sin(a) * r * .85;
    const s = .7 + .5 * ((i * 37) % 11) / 11;
    m.makeScale(s, s, s).setPosition(x, SEA + isleHeight(x, z).h + 8 * s, z);
    cones.setMatrixAt(i, m);
  }
  // The round hole through the peak: a ring of rock standing on the ridge, open north to south.
  const hx = ISLE.mountain.x, hz = ISLE.mountain.z;
  const hole = new THREE.Mesh(new THREE.TorusGeometry(10, 4.5, 8, 18), landMaterial(new THREE.Color(0x4a4856)));
  hole.position.set(hx, SEA + isleHeight(hx, hz).h + 4, hz);
  // Thin clouds between us and the isle: soft, slow, mostly see-through.
  const veil = new THREE.ShaderMaterial({
    uniforms, transparent: true, depthWrite: false,
    vertexShader: 'varying vec2 vUv; varying vec3 vAt; void main() { vUv = uv; vec4 w = modelMatrix * vec4(position, 1.); vAt = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: `${shared}
varying vec2 vUv; varying vec3 vAt;
float h(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5); }
float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
void main() {
  vec2 p = vUv * vec2(6., 2.) + vec2(uTime * .02, 0.);
  float f = noise(p) * .5 + noise(p * 2.1) * .3 + noise(p * 4.3) * .2;
  float edge = smoothstep(0., .25, vUv.x) * smoothstep(1., .75, vUv.x) * smoothstep(0., .35, vUv.y) * smoothstep(1., .65, vUv.y);
  float a = smoothstep(.45, .8, f) * edge * .32;
  gl_FragColor = vec4(mix(vec3(.2, .23, .36), uHaze, .4), a);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}` });
  const veils = [[-120, 70, 640, 520], [150, 55, 700, 460], [20, 85, 560, 600]].map(([x, y, z, w]) => {
    const v = new THREE.Mesh(new THREE.PlaneGeometry(w, w * .4), veil);
    v.rotation.x = -Math.PI / 2; v.position.set(x, y, z);
    return v;
  });
  // The far mist: a ring round the shot's eye, inside its far plane, thick at the water and thinning up into the sky,
  // so the sea ends in no line.
  const mist = new THREE.Mesh(new THREE.CylinderGeometry(1250, 1250, 420, 64, 1, true), new THREE.ShaderMaterial({
    uniforms, transparent: true, depthWrite: false, side: THREE.BackSide,
    vertexShader: 'varying float vUp; void main() { vUp = uv.y; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `uniform vec3 uHaze; varying float vUp;
void main() {
  gl_FragColor = vec4(uHaze * (1. + .6 * vUp), 1. - smoothstep(.04, .5, vUp));
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}` }));
  mist.position.set(EYE19.x, SEA + 200, EYE19.z);
  group.add(sea, ground, cones, hole, mist, ...veils);
  group.visible = false;
  return { group, update: time => { uniforms.uTime.value = time; } };
}
