import { spans } from '../../../../levels/summit/route.js';
// The parts not built yet, seen from afar: each one good low shape (models.js) behind its black wall. The temple's
// peak also carries what the sky of the whole hour turns round: the storm, the bitten moon, a thread of smoke.
import { BRIDGE_FOOT } from '../../../../levels/isle/hearth/village.js';
import { BRIDGE_LIGHT } from '../bridge-light.js';
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { cave, shore, summit } from '../../../../levels/isle/far/index.js';
import { FILM } from '../../../../levels/isle/meadow/script.js';
import { crystalsOf } from './models.js';
import { inMountain } from '../../../../levels/isle/cave/land.js';
/** One far place from public/far.glb (tools/far.py): its meshes as one, each vertex tinted by its role; round where
 *  the file says so, flat on cuts. */
function fromFile(files, names, tinted, key) {
  const parts = names.map(name => {
    const mesh = files.far.scene.getObjectByName(name);
    mesh.updateWorldMatrix(true, false);
    const g = mesh.geometry.clone().applyMatrix4(mesh.matrixWorld).toNonIndexed(), color = g.attributes.color;
    const tint = new Float32Array(color.count * 3);
    for (let i = 0; i < color.count; i++) tint.set([color.getX(i), color.getY(i), color.getZ(i)], i * 3);
    g.deleteAttribute('color');
    g.setAttribute('_tint', new THREE.BufferAttribute(tint, 3));
    if (!g.attributes.normal) g.computeVertexNormals();
    return g;
  });
  // Landmarks take less than half the haze at their distance, so they stand darker than the sky behind them.
  const mesh = new THREE.Mesh(parts.length > 1 ? mergeGeometries(parts) : parts[0], tinted(key, { air: .45 }));
  mesh.castShadow = mesh.receiveShadow = true;
  mesh.name = key;
  return mesh;
}


/** A non-indexed geometry without the triangles whose middle `inside` holds. */
function outside(g, inside) {
  const p = g.attributes.position, keep = [];
  for (let i = 0; i < p.count; i += 3) {
    const x = (p.getX(i) + p.getX(i + 1) + p.getX(i + 2)) / 3, z = (p.getZ(i) + p.getZ(i + 1) + p.getZ(i + 2)) / 3;
    if (!inside(x, z)) keep.push(i, i + 1, i + 2);
  }
  if (keep.length === p.count) return g;
  const out = new THREE.BufferGeometry();
  for (const [name, a] of Object.entries(g.attributes)) {
    const arr = new a.array.constructor(keep.length * a.itemSize);
    keep.forEach((v, k) => { for (let c = 0; c < a.itemSize; c++) arr[k * a.itemSize + c] = a.array[v * a.itemSize + c]; });
    out.setAttribute(name, new THREE.BufferAttribute(arr, a.itemSize, a.normalized));
  }
  return out;
}

const mid = b => ({ x: (b.x0 + b.x1) / 2, z: (b.z0 + b.z1) / 2 });
// The far places' sizes as tools/far.py builds them; the crystals follow the mountain.
const K = { mountain: .58 };
// The tree stands in the forest's north-east, so the crag of the meadow never hides it from the tower.
const MOUNTAIN = mid(cave.bounds), BAY = mid(shore.bounds), PEAK = mid(summit.bounds);
// The mountain's hole looks back towards the meadow, its crystals glow dim round it.
// South-west: the tower, the path and the Hearth all see the sky through it. It is the mountain's whole identity.
const FACE = 2.36;

// The giant tree and its crown (its own mesh: ash grey now; the forest's fire may turn it gold).
export const forestView = {
  name: 'forest', files: ['far'],
  // Used until this part has a real fire record: the top of the plateau by the giant tree.
  pillar: { x: -119, y: 22, z: -245 },
  // Forest lane: bend(run, hour) can return a partial mood (e.g. { skylight: [...] }) or null.
  // The stage calls it only for the current part and merges cloud and sea fields separately.
  build({ tinted }, files) {
    const group = new THREE.Group();
    group.add(fromFile(files, ['Tree'], tinted, 'far-tree'), fromFile(files, ['TreeCrown'], tinted, 'far-tree-crown'));
    return { group };
  }
};

export const caveView = {
  name: 'cave',
  pillar: { x: MOUNTAIN.x - 27, y: 8, z: MOUNTAIN.z + 27 },
  files: ['far'],
  build({ toon, tinted }, files) {
    const group = new THREE.Group();
    group.add(fromFile(files, ['Mountain'], tinted, 'far-mountain'));
    const spike = new THREE.OctahedronGeometry(1, 0).scale(.55, 1.6, .55);
    const list = crystalsOf(MOUNTAIN.x, MOUNTAIN.z, FACE);
    for (const cool of [true, false]) {
      const own = list.filter(c => c.cool === cool);
      const mesh = new THREE.InstancedMesh(spike, toon({ key: cool ? 'far-crystal-cool' : 'far-crystal-warm', ash: false,
        albedo: `diffuseColor.rgb = vec3(.2, .2, .28); glow = ${cool ? 'vec3(.30, .55, 1.1)' : 'vec3(.75, .35, 1.1)'} * (.55 + .2 * sin(uTime * .7 + vAt.x));` }), own.length);
      const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
      own.forEach((c, i) => mesh.setMatrixAt(i, m.compose(new THREE.Vector3(MOUNTAIN.x + (c.x - MOUNTAIN.x) * K.mountain, c.y * K.mountain, MOUNTAIN.z + (c.z - MOUNTAIN.z) * K.mountain), q.setFromEuler(e.set((i % 3 - 1) * .35, i, (i % 2 - .5) * .5)), new THREE.Vector3(c.s * K.mountain, c.s * K.mountain, c.s * K.mountain))));
      group.add(mesh);
    }
    return { group };
  }
};

export const shoreView = {
  name: 'shore', files: ['far'],
  pillar: { x: BAY.x + 23, y: 3, z: BAY.z + 16 },
  build({ tinted }, files) {
    const wrecks = fromFile(files, ['Wrecks'], tinted, 'far-wrecks');
    // The cave's mountain is real now: what of the far model stands inside it (one stone in the Listener's hall) goes.
    wrecks.geometry = outside(wrecks.geometry, (x, z) => inMountain(x, z));
    return { group: new THREE.Group().add(wrecks) };
  }
};

/** The storm that turns over the temple, with the moon a bite has been taken from in its eye. One draw each. */
function makeStorm(shared) {
  const at = new THREE.Vector3(PEAK.x, 270, PEAK.z - 90);
  const uniforms = { uTime: shared.uTime, uNight: shared.uNight, uStormEye: shared.uStormEye, uMotion: { value: 1 } };
  const storm = new THREE.Mesh(new THREE.CircleGeometry(340, 72).rotateX(Math.PI / 2), new THREE.ShaderMaterial({
    uniforms, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    vertexShader: 'varying vec2 vP; void main() { vP = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: /* glsl */`
varying vec2 vP; uniform float uTime, uStormEye, uMotion;
float h(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float n(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
void main() {
  float r = length(vP) / 340., a = atan(vP.y, vP.x);
  // Arms that wind into the eye and turn slowly; the eye itself is clear for the moon.
  float swirl = a * 2. + log(max(r, .02)) * 5.5 - uTime * .045;
  float arms = .5 + .5 * sin(swirl * 2.);
  float cloud = n(vec2(swirl * 1.3, r * 9.) + 3.) * .6 + n(vec2(swirl * 3.1, r * 22.)) * .4;
  float body = smoothstep(.06, .2, r) * (1. - smoothstep(.62, 1., r));
  float thick = body * smoothstep(.25, .8, arms * .6 + cloud * .7);
  // Violet lightning runs along the arms now and then.
  float flash = step(.985, h(vec2(floor(uTime * 3.), 7.))) * smoothstep(.75, 1., arms) * body * uMotion;
  vec3 c = mix(vec3(.05, .045, .11), vec3(.22, .18, .38), cloud) + vec3(.6, .45, 1.2) * flash * 1.6;
  c += vec3(.30, .24, .55) * smoothstep(.12, .07, abs(r - .14)) * .6;               // the rim of the eye, lit by the moon
  gl_FragColor = vec4(c, thick * .92 * uStormEye);
}`
  }));
  storm.position.copy(at);
  storm.renderOrder = 6;
  storm.frustumCulled = false;
  const moon = new THREE.Mesh(new THREE.CircleGeometry(30, 40), new THREE.ShaderMaterial({
    uniforms, transparent: true, depthWrite: false,
    vertexShader: 'varying vec2 vP; void main() { vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: /* glsl */`
varying vec2 vP; uniform float uStormEye; uniform vec4 uNight;
void main() {
  float d = length(vP) / 30.;
  // The bite: a dark disc over the moon's right side, as if the storm had eaten it.
  float bite = length(vP - vec2(17., 4.)) / 21.;
  float lit = (1. - smoothstep(.96, 1., d)) * smoothstep(.98, 1.02, bite);
  vec3 c = mix(vec3(.82, .84, .95), vec3(1.05, 1.02, 1.1), 1. - d) * (.9 + .1 * sin(vP.x * .4) * sin(vP.y * .5));
  gl_FragColor = vec4(c * 1.2, lit * uStormEye * (1. - uNight.y));
}`
  }));
  moon.position.set(PEAK.x, 250, PEAK.z - 40);
  moon.renderOrder = 7;
  return { storm, moon, uniforms };
}

/**
 * The bridge of light (world.md): four spans, one standing for each fire lit. A high arch of loose old stones hanging in
 * the air, lit gold from within, broad enough for people, with a parapet: it leaves the ground steeply behind the
 * village, bends over and ends in the air beside the temple, never in front of it. Each span builds itself stone by stone
 * from its foot and ends broken in the air until the next fire, light dripping from its end. One draw a span.
 */
// Seen from 400 m: a deck 16 m broad of stones 5 m long, 3.5 m thick, so its side and underside read from below.
const BRIDGE = { width: 16, step: 5, deck: 3.5, cuts: [0, .5, .68, .85, 1] };
// Its first span climbs steeply west of the village and bends over, ending in the air left of the temple.
// Its foot stands on the Hearth's pedestal (village.js BRIDGE_FOOT).
const BRIDGE_P = [new THREE.Vector3(BRIDGE_FOOT.x, 2 + BRIDGE_FOOT.h, BRIDGE_FOOT.z), new THREE.Vector3(-62, 140, -300), new THREE.Vector3(120, 150, -385), new THREE.Vector3(PEAK.x - 10, 95, PEAK.z + 60)];
const bridgeAlong = t => {
  const u = 1 - t, P = BRIDGE_P;
  return new THREE.Vector3().addScaledVector(P[0], u * u * u).addScaledVector(P[1], 3 * t * u * u).addScaledVector(P[2], 3 * t * t * u).addScaledVector(P[3], t * t * t);
};
// The bridge's body for the eye: points along its first spans a metre or so apart (its foot glows white from within:
// an eye inside it saw nothing else)
const BRIDGE_BODY = Array.from({ length: 160 }, (_, i) => bridgeAlong(.68 * i / 159));
/** Whether a point is inside the bridge of light (with 2 m to spare round its 16 m deck): no place for the eye. */
export const inBridge = (x, y, z) => x > -110 && x < 160 && z < -240 && BRIDGE_BODY.some(p => (p.x - x) ** 2 + (p.z - z) ** 2 < 100 && Math.abs(p.y - y) < 6);
function makeBridge(toon, shared) {
  const along = bridgeAlong;
  // Stone lit from within: pale old stone, gold burning out of every joint and most where it is broken.
  const material = toon({
    key: 'bridge-stone', ash: false, air: .55, uniforms: BRIDGE_LIGHT,
    vertex: 'vBox = position;\n', head: 'varying vec3 vBox;\nuniform float uBridgeLit, uBridgeDim;\n',
    albedo: /* glsl */`
vec3 q = abs(vBox) * 2.;
float edge = max(max(smoothstep(.72, .98, q.x) * smoothstep(.72, .98, q.y), smoothstep(.72, .98, q.y) * smoothstep(.72, .98, q.z)), smoothstep(.72, .98, q.x) * smoothstep(.72, .98, q.z));
diffuseColor.rgb = mix(vec3(.50, .45, .40), vec3(.72, .63, .50), vnoise(vAt.xz * .4 + vAt.y * .3));
glow = vec3(2.3, 1.3, .34) * (.07 + 1.25 * edge) * (.85 + .15 * sin(uTime * 1.3 + vAt.x * .05)) * uBridgeLit * uBridgeDim;`
  });
  const cube = new THREE.BoxGeometry(1, 1, 1);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), sc = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
  let seed = 7;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const spans = [];
  for (let i = 0; i < 4; i++) {
    const t0 = BRIDGE.cuts[i], t1 = BRIDGE.cuts[i + 1], stones = [];
    // Length of the span, then a row of stones every step: three slabs across, a parapet block at each edge.
    let length = 0;
    for (let k = 0; k < 40; k++) length += along(t0 + (t1 - t0) * (k + 1) / 40).distanceTo(along(t0 + (t1 - t0) * k / 40));
    const rows = Math.round(length / BRIDGE.step);
    for (let r = 0; r < rows; r++) {
      const a = along(t0 + (t1 - t0) * r / rows), b = along(t0 + (t1 - t0) * (r + 1) / rows), d = b.clone().sub(a);
      const mid = a.clone().add(b).multiplyScalar(.5), yaw = Math.atan2(d.x, d.z), pitch = -Math.atan2(d.y, Math.hypot(d.x, d.z));
      const side = new THREE.Vector3(Math.cos(yaw), 0, -Math.sin(yaw)), len = d.length();
      // Toward the broken end the stones loosen: wider gaps, more tilt, some missing.
      const loose = i === 0 ? Math.max(0, (r - rows + 6) / 6) : .15;
      for (let c = -1; c <= 1; c++) {
        if (loose > .4 && rnd() < loose * .5) continue;
        const w = BRIDGE.width / 3 * (.92 - .1 * rnd());
        q.setFromEuler(e.set(pitch + (rnd() - .5) * (.06 + loose * .3), yaw + (rnd() - .5) * (.05 + loose * .2), (rnd() - .5) * (.05 + loose * .3), 'YXZ'));
        const at = mid.clone().addScaledVector(side, c * BRIDGE.width / 3 + (rnd() - .5) * .3).addScaledVector(up, (rnd() - .5) * (.2 + loose * 1.6));
        stones.push(m.compose(at, q, sc.set(w, BRIDGE.deck * (.85 + .3 * rnd()), len * (.86 - .08 * rnd()))).clone());
      }
      for (const c of [-1, 1]) {
        if (r % 2 && rnd() < .5 || loose > .3 && rnd() < .6) continue;
        q.setFromEuler(e.set(pitch + (rnd() - .5) * .1, yaw + (rnd() - .5) * .1, (rnd() - .5) * .08, 'YXZ'));
        const at = mid.clone().addScaledVector(side, c * (BRIDGE.width / 2 - .6)).addScaledVector(up, BRIDGE.deck * .5 + 1.1);
        stones.push(m.compose(at, q, sc.set(1.8, 2.2, len * .45)).clone());
      }
    }
    const mesh = new THREE.InstancedMesh(cube, material, stones.length);
    stones.forEach((matrix, k) => mesh.setMatrixAt(k, matrix));
    mesh.count = 0;
    mesh.frustumCulled = false;
    spans.push({ mesh, grown: 0, total: stones.length, end: along(t1) });
  }
  // Light dripping from the newest span's broken end: gold drops falling and fading.
  const N = 40, dripGeo = new THREE.BufferGeometry(), seeds = new Float32Array(N), pos = new Float32Array(N * 3);
  for (let k = 0; k < N; k++) seeds[k] = k / N;
  dripGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  dripGeo.setAttribute('seed', new THREE.BufferAttribute(seeds, 1));
  const dripUniforms = { uTime: shared.uTime, uAt: { value: new THREE.Vector3() }, uOn: { value: 0 } };
  const drip = new THREE.Points(dripGeo, new THREE.ShaderMaterial({
    uniforms: dripUniforms, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */`
attribute float seed; uniform float uTime, uOn; uniform vec3 uAt; varying float vA;
void main() {
  float t = fract(uTime * .22 + seed * 7.3);
  vec3 p = uAt + vec3((fract(seed * 13.7) - .5) * 16., -t * t * 70., (fract(seed * 5.1) - .5) * 8.);
  vA = (1. - t) * uOn;
  vec4 v = modelViewMatrix * vec4(p, 1.);
  gl_Position = projectionMatrix * v;
  gl_PointSize = clamp(1400. / -v.z, 1.5, 6.) * (1. - t * .5);
}`,
    fragmentShader: 'varying float vA; void main() { float d = length(gl_PointCoord - .5); if (d > .5) discard; gl_FragColor = vec4(vec3(2.2, 1.3, .35) * vA * (1. - d * 2.), 1.); }'
  }));
  drip.frustumCulled = false;
  return { spans, drip, dripUniforms };
}

export const summitView = {
  name: 'summit',
  files: ['far'],
  eyeBlock: (x, y, z) => inBridge(x, y, z),
  build({ toon, shared, tinted }, files) {
    const group = new THREE.Group();
    // The temple from the file: its one great pointed arch is part of it, no rows of small windows from afar.
    group.add(fromFile(files, ['Temple'], tinted, 'far-temple'));
    // A thread of black smoke from the hall's roof, bending in the wind.
    const smoke = new THREE.Mesh(new THREE.PlaneGeometry(6, 150, 1, 24).translate(0, 75, 0), new THREE.ShaderMaterial({
      uniforms: { uTime: shared.uTime }, transparent: true, depthWrite: false, side: THREE.DoubleSide,
      vertexShader: /* glsl */`
uniform float uTime; varying vec2 vUv;
void main() {
  vUv = uv; vec3 p = position;
  float up = p.y / 150.;
  p.x += sin(up * 5. - uTime * .4) * 6. * up + up * up * 40.;
  p.z += cos(up * 4. - uTime * .3) * 4. * up;
  p.x *= 1. + up * 2.5;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.);
}`,
      fragmentShader: 'varying vec2 vUv; void main() { float a = (1. - abs(vUv.x - .5) * 2.) * smoothstep(0., .08, vUv.y) * (1. - smoothstep(.55, 1., vUv.y)); gl_FragColor = vec4(vec3(.05, .05, .07), a * .8); }'
    }));
    smoke.position.set(PEAK.x, 75 + 40, PEAK.z + 2);
    smoke.scale.setScalar(.7);
    smoke.renderOrder = 4;
    group.add(smoke);
    const storm = makeStorm(shared);
    group.add(storm.storm, storm.moon);
    const { spans: bridge, drip, dripUniforms } = makeBridge(toon, shared);
    for (const { mesh } of bridge) group.add(mesh);
    group.add(drip);
    return {
      group,
      // What is lit at a start is lit already: its spans stand.
      reset(run) { const lit = spans(run); bridge.forEach((b, i) => { b.grown = i < lit ? 1 : 0; b.mesh.count = Math.round(b.grown * b.total); }); },
      update(run, { camera, dt: frameDt, calm }) {
        // A memory is the past: no storm, no bitten moon, no bridge over it.
        group.visible = run.part !== 'terrace';
        BRIDGE_LIGHT.uBridgeLit.value = .55 + .15 * Math.min(4, spans(run));
        BRIDGE_LIGHT.uBridgeDim.value += (1 - BRIDGE_LIGHT.uBridgeDim.value) * Math.min(1, (frameDt ?? 0) * 1.1);
        // The bitten moon and smoke face the eye. The storm fades out with the final dawn.
        storm.moon.lookAt(camera.position);
        smoke.rotation.y = Math.atan2(camera.position.x - smoke.position.x, camera.position.z - smoke.position.z);
        const eye = shared.uStormEye.value;
        storm.storm.visible = eye > 0;
        storm.moon.visible = eye > 0 && shared.uNight.value.y < 1;
        storm.uniforms.uMotion.value = calm ? 0 : 1;
        // A span for each fire: it rises out of the clouds over 8 s, the sky's own time to turn.
        const lit = spans(run);
        // The meadow's film builds its span at its own beat, out of the clouds.
        const waiting = run.part === 'meadow' && run.story?.bowl === 'film' && run.story.film < FILM.bridge;
        // The storm draws back to the temple as the fires are lit.
        storm.storm.scale.setScalar(1 - .16 * Math.min(4, lit));
        bridge.forEach((b, i) => {
          const want = i < lit - (waiting ? 1 : 0) ? 1 : 0;
          b.grown = Math.max(0, Math.min(1, b.grown + Math.sign(want - b.grown) * (frameDt ?? .016) / (run.story?.bowl === 'film' ? 1.8 : 3)));
          // Stone by stone from its foot.
          b.mesh.count = Math.round(b.grown * b.total);
        });
        // Light drips from the end of the last span standing, once it is whole, until the bridge is done.
        const last = bridge.filter(b => b.grown >= 1).length;
        dripUniforms.uOn.value = last > 0 && last < 4 ? 1 : 0;
        if (last > 0) dripUniforms.uAt.value.copy(bridge[last - 1].end);
      }
    };
  }
};
