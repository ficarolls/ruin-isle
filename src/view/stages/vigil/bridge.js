// The bridge: slabs, the deck under them, the walls and their lanterns, laid metre by metre from the kit of vigil.glb
// and baked into one draw. Once the guardian is up the metres fall in the shader, each from the tick land.js names.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { BRIDGE, awake, fallsAt } from '../../../levels/vigil/land.js';

/** A kit piece's shape in metres about its own origin: tools/pack.py keeps positions small and puts their scale on the node. */
export function kitGeometry(mesh) {
  mesh.updateMatrix();
  const source = mesh.geometry, geometry = new THREE.BufferGeometry(), v = new THREE.Vector3();
  const { position, normal } = source.attributes, normals = new THREE.Matrix3().getNormalMatrix(mesh.matrix);
  // A piece without colours (the sculpted statue) is plain stone: full light, a cool tint, no glow.
  const color = source.attributes.color ?? { itemSize: 4, count: position.count, getComponent: (i, k) => [1, .12, 0, 1][k] };
  const at = new Float32Array(position.count * 3), facing = new Float32Array(normal.count * 3), tint = new Float32Array(color.count * 4);
  for (let i = 0; i < position.count; i++) {
    v.fromBufferAttribute(position, i).applyMatrix4(mesh.matrix).toArray(at, i * 3);
    v.fromBufferAttribute(normal, i).applyNormalMatrix(normals).toArray(facing, i * 3);
    for (let k = 0; k < color.itemSize; k++) tint[i * 4 + k] = color.getComponent(i, k);
    if (color.itemSize === 3) tint[i * 4 + 3] = 1;
  }
  geometry.setAttribute('position', new THREE.BufferAttribute(at, 3));
  geometry.setAttribute('normal', new THREE.BufferAttribute(facing, 3));
  geometry.setAttribute('color', new THREE.BufferAttribute(tint, 4));
  // A sculpted piece keeps its UVs: its normal and occlusion maps hang on them.
  if (source.attributes.uv) {
    const { uv } = source.attributes, flat = new Float32Array(uv.count * 2);
    for (let i = 0; i < uv.count; i++) { flat[i * 2] = uv.getX(i); flat[i * 2 + 1] = uv.getY(i); }
    geometry.setAttribute('uv', new THREE.BufferAttribute(flat, 2));
  }
  geometry.setIndex(source.index);
  geometry.computeBoundingSphere();
  return geometry;
}

// Each piece knows its metre (-1: the stub that stays), a seed, and its middle, round which it tumbles as it falls.
const HEAD = 'attribute float aMetre; attribute float aSeed; attribute vec3 aMiddle; uniform float uFall; uniform float uMetre; uniform float uTick;\n';
const FALL = /* glsl */`
vFall = 0.;
if (aMetre >= 0.) {
  // A stone may start a little before its metre's tick, never after: the picture never shows stone where the rules see none.
  float fallen = max(0., uTick - (uFall + aMetre * uMetre) + 2. + aSeed * 6.) / 60.;
  if (fallen > 0.) {
    vFall = 1.;
    vec3 p = transformed - aMiddle;
    float spin = fallen * (1.2 + aSeed * 2.4) * (aSeed > .5 ? 1. : -1.);
    p.yz = mat2(cos(spin), -sin(spin), sin(spin), cos(spin)) * p.yz;
    p.xy = mat2(cos(spin * .6), -sin(spin * .6), sin(spin * .6), cos(spin * .6)) * p.xy;
    transformed = aMiddle + p + vec3((aSeed - .5) * fallen * 2.4, -4.9 * fallen * fallen - fallen * .8, (fract(aSeed * 7.3) - .5) * fallen * 1.5);
    if (fallen > 3.2) transformed *= 0.;
  }
}`;

/** Where each stone of the bridge lies: [piece, x, y, z, scale x, metre]. The metre counts from the stub's end. */
// The lanterns in the walls: every `every` metres from the foot, the first at `first` (z), `x` from the middle.
export const LANTERN = { every: 6, phase: 3, x: BRIDGE.half + .4 };
LANTERN.first = BRIDGE.foot + LANTERN.phase + .5;

export function bridgeLayout() {
  const out = [], length = Math.ceil(BRIDGE.south - BRIDGE.foot);
  for (let m = 0; m < length; m++) {
    const z = BRIDGE.foot + m + .5, metre = m < BRIDGE.stub ? -1 : m - BRIDGE.stub;
    const offset = m % 2 ? .8 : 0;
    for (let x = -BRIDGE.half + offset - (offset ? 1.6 : 0); x < BRIDGE.half - .01; x += 1.6) {
      const a = Math.max(x, -BRIDGE.half), b = Math.min(x + 1.6, BRIDGE.half);
      if (b - a < .2) continue;
      out.push([`k_slab${(m * 7 + Math.round(x * 3)) % 3 < 0 ? 0 : (m * 7 + Math.round(x * 3)) % 3}`, (a + b) / 2, 0, z, (b - a) / 1.6, metre]);
    }
    out.push(['k_beam', 0, 0, z, 1, metre]);
    const lantern = m % LANTERN.every === LANTERN.phase;
    for (const side of [-1, 1]) out.push([lantern ? 'k_lantern' : 'k_wall', side * LANTERN.x, 0, z, 1, metre]);
  }
  return out;
}

export function makeBridge(shape, stone, look) {
  const shapes = {}, parts = [], matrix = new THREE.Matrix4(), middle = new THREE.Vector3();
  bridgeLayout().forEach(([piece, x, y, z, sx, metre], i) => {
    const source = shapes[piece] ??= shape(piece);
    const geometry = source.clone().applyMatrix4(matrix.makeScale(sx, 1, 1).setPosition(x, y, z));
    geometry.computeBoundingBox();
    geometry.boundingBox.getCenter(middle);
    const n = geometry.attributes.position.count;
    geometry.setAttribute('aMetre', new THREE.BufferAttribute(new Float32Array(n).fill(metre), 1));
    geometry.setAttribute('aSeed', new THREE.BufferAttribute(new Float32Array(n).fill((i * .618) % 1), 1));
    geometry.setAttribute('aMiddle', new THREE.BufferAttribute(new Float32Array(n * 3).map((_, k) => middle.getComponent(k % 3)), 3));
    parts.push(geometry);
  });
  const geometry = mergeGeometries(parts);
  // The layout runs from the foot outwards, so the stub's stones come first: once the rest has fallen only they are drawn.
  const stub = parts.filter(part => part.attributes.aMetre.array[0] < 0).reduce((sum, part) => sum + (part.index ? part.index.count : part.attributes.position.count), 0);
  for (const part of parts) part.dispose();
  for (const source of Object.values(shapes)) source.dispose();
  const uniforms = { uFall: { value: 1e9 }, uMetre: { value: 4 }, uTick: { value: 0 } };
  // A falling lantern's windows go dark with it.
  const material = stone({ moss: 0, key: 'vigil-bridge', ...look, head: (look.head ?? '') + 'varying float vFall;\n', albedo: 'glow *= 1. - vFall;' + (look.walls ?? ''),
    vertexHead: HEAD, vertex: FALL, uniforms: { ...look.uniforms, ...uniforms } });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.receiveShadow = true;
  mesh.frustumCulled = false;                           // its stones leave their bounds as they fall
  return {
    mesh,
    /** Where the bridge has fallen, as [from, to) in z: a lantern there gives no light. Empty while it all stands. */
    gone(run, out = [1e4, 1e4]) {
      const first = BRIDGE.foot + BRIDGE.stub;
      if (!awake(run)) return (out[0] = out[1] = 1e4, out);
      if (run.stepName !== 'colossus') return (out[0] = first, out[1] = 1e4, out);
      // It falls from the square outwards: metres from `first` up to the last one whose tick has come.
      const spec = run.tuning.vigil.collapse, start = fallsAt(first, run);
      out[0] = first;
      out[1] = run.tick < start ? first : first + Math.floor((run.tick - start) / spec.metre) + 1;
      return out;
    },
    update(run, mix) {
      // The same ticks as the rules: in the step `colossus` from its start, after it all gone.
      uniforms.uMetre.value = run.tuning.vigil.collapse.metre;
      uniforms.uFall.value = !awake(run) ? 1e9 : run.stepName === 'colossus' ? fallsAt(BRIDGE.foot + BRIDGE.stub, run) : -1e6;
      // After its fall only the stub is left: the fallen stones are not sent to the card at all.
      if (awake(run) && run.stepName !== 'colossus') geometry.setDrawRange(0, stub);
      else geometry.setDrawRange(0, Infinity);
      // The picture shows the run between its last two ticks, as the hero is drawn.
      uniforms.uTick.value = run.tick - 1 + mix;
    }
  };
}
