// Warm air seen: soft motes that drift up the column and a faint shimmer round it, never hard beams. Two draws for all.
import * as THREE from 'three';

const MOTES = 90;

export function makeWarm(columns, ground, { shared, phone }) {
  const group = new THREE.Group();
  // A column may stand on a crag: it starts at its own `y0`, else on the ground of the yard.
  if (!columns.length) return { group, resize() {}, dispose() {} };
  // Motes: each has its column, its place round the middle, its speed and its phase; the shader lifts and loops them.
  const per = phone ? 50 : MOTES, count = per * columns.length;
  const seed = new Float32Array(count * 4), column = new Float32Array(count * 4);
  let s = 11;
  const random = () => (s = (s * 16807) % 2147483647) / 2147483647;
  columns.forEach((c, n) => {
    for (let i = 0; i < per; i++) {
      const k = (n * per + i) * 4;
      seed.set([random() * Math.PI * 2, Math.sqrt(random()) * c.r * .9, .25 + random() * .6, random()], k);
      column.set([c.x, c.z, c.y0 ?? ground, c.top], k);
    }
  });
  const points = new THREE.BufferGeometry();
  points.setAttribute('position', new THREE.BufferAttribute(new Float32Array(count * 3), 3));
  points.setAttribute('aSeed', new THREE.BufferAttribute(seed, 4));
  points.setAttribute('aColumn', new THREE.BufferAttribute(column, 4));
  const motes = new THREE.Points(points, new THREE.ShaderMaterial({
    uniforms: { uTime: shared.uTime, uScale: { value: 1 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */`
attribute vec4 aSeed, aColumn; uniform float uTime, uScale; varying float vAlpha;
void main() {
  float tall = aColumn.w - aColumn.z, rise = fract(aSeed.w + uTime * aSeed.z * 2.2 / tall);
  float a = aSeed.x + uTime * .25 + rise * 3.;
  vec3 at = vec3(aColumn.x + sin(a) * aSeed.y, aColumn.z + rise * tall, aColumn.y + cos(a) * aSeed.y);
  vec4 view = viewMatrix * vec4(at, 1.);
  gl_Position = projectionMatrix * view;
  gl_PointSize = min(uScale * 90. / max(1., -view.z), uScale * 24.);
  vAlpha = smoothstep(0., .1, rise) * (1. - smoothstep(.7, 1., rise));
}`,
    fragmentShader: /* glsl */`
varying float vAlpha;
void main() {
  float d = length(gl_PointCoord - .5) * 2.;
  gl_FragColor = vec4(vec3(1., .88, .66) * (1. - smoothstep(.2, 1., d)) * vAlpha * .55, 1.);
}`
  }));
  motes.frustumCulled = false;
  motes.renderOrder = 3;
  // Shimmer: one open cylinder per column in one geometry, a breath of warm light at the rim, moving slowly up.
  const shells = columns.map(c => new THREE.CylinderGeometry(c.r, c.r * .8, c.top - (c.y0 ?? ground), 32, 1, true).translate(c.x, (c.top + (c.y0 ?? ground)) / 2, c.z));
  const shell = new THREE.Mesh(mergeShells(shells), new THREE.ShaderMaterial({
    uniforms: { uTime: shared.uTime }, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
    vertexShader: 'varying vec3 vAt; varying vec3 vN; varying float vU; void main() { vU = uv.y; vAt = (modelMatrix * vec4(position, 1.)).xyz; vN = normalize(mat3(modelMatrix) * normal); gl_Position = projectionMatrix * viewMatrix * vec4(vAt, 1.); }',
    fragmentShader: /* glsl */`
varying vec3 vAt; varying vec3 vN; varying float vU; uniform float uTime;
float h(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float n(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
void main() {
  float edge = pow(1. - abs(dot(normalize(vN), normalize(cameraPosition - vAt))), 2.);
  float wave = n(vec2(vAt.x + vAt.z, vAt.y * .25 - uTime * .4) * .35);
  float fade = smoothstep(0., .1, vU) * (1. - smoothstep(.6, 1., vU));
  gl_FragColor = vec4(vec3(1., .9, .72) * edge * fade * (.025 + .035 * wave), 1.);
}`
  }));
  shell.renderOrder = 3;
  group.add(shell, motes);
  return {
    group,
    resize(pixelRatio) { motes.material.uniforms.uScale.value = pixelRatio; },
    dispose() { points.dispose(); shell.geometry.dispose(); motes.material.dispose(); shell.material.dispose(); }
  };
}

function mergeShells(list) {
  const geometry = new THREE.BufferGeometry(), attributes = ['position', 'normal', 'uv'];
  for (const name of attributes) {
    const size = list[0].attributes[name].itemSize, arrays = list.map(g => g.index ? g.toNonIndexed() : g).map(g => g.attributes[name].array);
    const out = new Float32Array(arrays.reduce((n, a) => n + a.length, 0));
    let at = 0;
    for (const a of arrays) { out.set(a, at); at += a.length; }
    geometry.setAttribute(name, new THREE.BufferAttribute(out, size));
  }
  for (const g of list) g.dispose();
  return geometry;
}
