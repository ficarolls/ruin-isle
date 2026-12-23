// The parts not built yet, seen from afar: each one good low shape (models.js) behind its black wall. The temple's
// peak also carries what the sky of the whole hour turns round: the storm, the bitten moon, a thread of smoke.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { forest, cave, shore, summit } from '../../../../levels/isle/far/index.js';
import { FILM } from '../../../../levels/isle/meadow/script.js';
import { crystalsOf } from './models.js';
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
  build({ tinted }, files) {
    const group = new THREE.Group();
    group.add(fromFile(files, ['Tree'], tinted, 'far-tree'), fromFile(files, ['TreeCrown'], tinted, 'far-tree-crown'));
    return { group };
  }
};

export const caveView = {
  name: 'cave',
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
  build: ({ tinted }, files) => ({ group: new THREE.Group().add(fromFile(files, ['Wrecks'], tinted, 'far-wrecks')) })
};

/** The storm that turns over the temple, with the moon a bite has been taken from in its eye. One draw each. */
function makeStorm(shared) {
  const at = new THREE.Vector3(PEAK.x, 270, PEAK.z - 90);
  const uniforms = { uTime: shared.uTime, uCalm: { value: 0 } };
  const storm = new THREE.Mesh(new THREE.CircleGeometry(340, 72).rotateX(Math.PI / 2), new THREE.ShaderMaterial({
    uniforms, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    vertexShader: 'varying vec2 vP; void main() { vP = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: /* glsl */`
varying vec2 vP; uniform float uTime, uCalm;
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
  float flash = step(.985, h(vec2(floor(uTime * 3.), 7.))) * smoothstep(.75, 1., arms) * body;
  vec3 c = mix(vec3(.05, .045, .11), vec3(.22, .18, .38), cloud) + vec3(.6, .45, 1.2) * flash * 1.6;
  c += vec3(.30, .24, .55) * smoothstep(.12, .07, abs(r - .14)) * .6;               // the rim of the eye, lit by the moon
  gl_FragColor = vec4(c, thick * .92 * (1. - uCalm));
}`
  }));
  storm.position.copy(at);
  storm.renderOrder = 6;
  storm.frustumCulled = false;
  const moon = new THREE.Mesh(new THREE.CircleGeometry(30, 40), new THREE.ShaderMaterial({
    uniforms, transparent: true, depthWrite: false,
    vertexShader: 'varying vec2 vP; void main() { vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: /* glsl */`
varying vec2 vP; uniform float uCalm;
void main() {
  float d = length(vP) / 30.;
  // The bite: a dark disc over the moon's right side, as if the storm had eaten it.
  float bite = length(vP - vec2(17., 4.)) / 21.;
  float lit = (1. - smoothstep(.96, 1., d)) * smoothstep(.98, 1.02, bite);
  vec3 c = mix(vec3(.82, .84, .95), vec3(1.05, 1.02, 1.1), 1. - d) * (.9 + .1 * sin(vP.x * .4) * sin(vP.y * .5));
  gl_FragColor = vec4(c * 1.2, lit * (1. - uCalm));
}`
  }));
  moon.position.set(PEAK.x, 250, PEAK.z - 40);
  moon.renderOrder = 7;
  return { storm, moon, uniforms };
}

/**
 * The bridge of light from the shore's bay to the temple: four spans, one standing for each fire lit (world.md).
 * Each builds itself stone by stone out of the bay, a great arch reaching towards the temple and ending in the air
 * until the next fire. Gold is sacred fire: it is the only gold on the horizon. One draw a span (instanced stones).
 */
const STONES = 22;
function makeBridge(toon) {
  // One great curve out of the bay behind the village, swinging east and up, then back in to the temple's door.
  // The first span is the longest: from the meadow it fills the middle of the north, a third of the picture's width.
  const P0 = new THREE.Vector3(BAY.x - 190, -2, BAY.z + 6), P1 = new THREE.Vector3(BAY.x + 230, 230, BAY.z - 40), P2 = new THREE.Vector3(PEAK.x, 78, PEAK.z + 70);
  const along = t => new THREE.Vector3().copy(P0).multiplyScalar((1 - t) ** 2).addScaledVector(P1, 2 * t * (1 - t)).addScaledVector(P2, t * t);
  const CUTS = [0, .45, .66, .84, 1], spans = [];
  const material = toon({ key: 'bridge-light', ash: false, albedo: 'diffuseColor.rgb = vec3(.9, .5, .12); glow = vec3(1.9, .86, .12) * (.8 + .2 * sin(uTime * 1.3 + vAt.z * .05));' });
  const stone = new THREE.BoxGeometry(22, 6, 1);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), sc = new THREE.Vector3();
  for (let i = 0; i < 4; i++) {
    const mesh = new THREE.InstancedMesh(stone, material, STONES);
    for (let k = 0; k < STONES; k++) {
      const t0 = CUTS[i] + (CUTS[i + 1] - CUTS[i]) * k / STONES, t1 = CUTS[i] + (CUTS[i + 1] - CUTS[i]) * (k + 1) / STONES;
      const a = along(t0), b = along(t1), d = b.clone().sub(a), flat = Math.hypot(d.x, d.z);
      // Each stone lies along the curve, a little short of the next so the joints show.
      q.setFromEuler(e.set(-Math.atan2(d.y, flat), Math.atan2(d.x, d.z), 0, 'YXZ'));
      mesh.setMatrixAt(k, m.compose(a.add(b).multiplyScalar(.5), q, sc.set(1, 1, d.length() * .9)));
    }
    mesh.count = 0;
    mesh.frustumCulled = false;
    spans.push({ mesh, grown: 0 });
  }
  return spans;
}

export const summitView = {
  name: 'summit',
  files: ['far'],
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
    const bridge = makeBridge(toon);
    for (const { mesh } of bridge) group.add(mesh);
    return {
      group,
      // What is lit at a start is lit already: its spans stand.
      reset(run) { const lit = run.lit?.length ?? 0; bridge.forEach((b, i) => { b.grown = i < lit ? 1 : 0; b.mesh.count = Math.round(b.grown * STONES); }); },
      update(run, { camera, dt: frameDt }) {
        // A memory is the past: no storm, no bitten moon, no bridge over it.
        group.visible = run.part !== 'terrace';
        // The moon and the smoke turn to face the eye; the storm calms as the fires are lit (the last one ends it).
        storm.moon.lookAt(camera.position);
        smoke.rotation.y = Math.atan2(camera.position.x - smoke.position.x, camera.position.z - smoke.position.z);
        storm.uniforms.uCalm.value = run.tale?.over ? 1 : 0;
        // A span for each fire: it rises out of the clouds over 8 s, the sky's own time to turn.
        const lit = run.lit?.length ?? 0;
        // The meadow's film builds its span at its own beat, out of the clouds.
        const waiting = run.part === 'meadow' && run.story?.bowl === 'film' && run.story.film < FILM.bridge;
        // The storm draws back to the temple as the fires are lit.
        storm.storm.scale.setScalar(1 - .16 * Math.min(4, lit));
        bridge.forEach((b, i) => {
          const want = i < lit - (waiting ? 1 : 0) ? 1 : 0;
          b.grown = Math.max(0, Math.min(1, b.grown + Math.sign(want - b.grown) * (frameDt ?? .016) / (run.story?.bowl === 'film' ? 1.8 : 3)));
          // Stone by stone from its foot.
          b.mesh.count = Math.round(b.grown * STONES);
        });
      }
    };
  }
};
