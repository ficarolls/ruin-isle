import { spans } from '../../../../levels/summit/route.js';
// The foot of the bridge of light: its eight panels carry four signs, one for each place's fire (tools/hearth.py
// bridge_drum: the relief of panel i is design i/2 mod 4, in the order of the isle's parts). Within a few metres they
// show their state: gold for each fire that burns, nothing for the others. Struck or leapt at while the bridge is shut,
// they dim for a moment with the bridge (far/index.js BRIDGE_LIGHT). One mesh, one draw.
import * as THREE from 'three';
import { BRIDGE_FOOT } from '../../../../levels/isle/hearth/village.js';
import { GROUND } from '../../../../levels/isle/hearth/base.js';
import { BRIDGE_LIGHT } from '../bridge-light.js';

const PARTS = ['meadow', 'forest', 'cave', 'shore'];
// The panel's face (the drum's shaft r - .52, its sixteen faces) and how far the relief stands out; its middle's height.
const FACE = (BRIDGE_FOOT.r - .52) * Math.cos(Math.PI / 16) + .17, MIDDLE = 1.695, NEAR = 9, FAR = 15;

let built = null;
/** The shut foot struck: its signs and the bridge dim for a moment (the Hearth's `footShut` event). */
export const footShut = () => built?.shut();

export function makeFootSigns() {
  const discs = [];
  for (let i = 0; i < 16; i += 2) {
    const t = (i + .5) * Math.PI * 2 / 16, g = new THREE.CircleGeometry(.5, 20);
    g.rotateY(Math.PI / 2 - t);
    g.translate(BRIDGE_FOOT.x + Math.cos(t) * FACE, GROUND + MIDDLE, BRIDGE_FOOT.z + Math.sin(t) * FACE);
    g.setAttribute('aSign', new THREE.Float32BufferAttribute(new Array(g.attributes.position.count).fill(i / 2 % 4), 1));
    discs.push(g);
  }
  const geometry = mergeAll(discs);
  const uLit = { value: [0, 0, 0, 0] }, uNear = { value: 0 }, uDim = { value: 1 }, uTime = { value: 0 };
  let held = 0;
  const mesh = new THREE.Mesh(geometry, new THREE.ShaderMaterial({
    uniforms: { uLit, uNear, uDim, uTime }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    vertexShader: 'attribute float aSign; varying float vSign; varying vec2 vUv; void main() { vSign = aSign; vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: /* glsl */`
uniform float uLit[4], uNear, uDim, uTime; varying float vSign; varying vec2 vUv;
void main() {
  float lit = uLit[int(vSign + .5)], r = length(vUv - .5) * 2.;
  float soft = (1. - smoothstep(.15, 1., r)) * (.8 + .2 * sin(uTime * 1.7 + vSign * 1.9));
  gl_FragColor = vec4(vec3(1.9, 1.15, .36) * soft * lit * uNear * uDim, 1.);
}`
  }));
  mesh.name = 'HearthBridgeSigns';
  mesh.renderOrder = 5;
  return built = {
    mesh,
    update(run, dt) {
      for (let k = 0; k < 4; k++) uLit.value[k] = run.lit?.slice(0, spans(run)).includes(PARTS[k]) ? 1 : 0;
      const gap = run.hero ? Math.hypot(run.hero.x - BRIDGE_FOOT.x, run.hero.z - BRIDGE_FOOT.z) - BRIDGE_FOOT.r : Infinity;
      const want = 1 - Math.min(1, Math.max(0, (gap - NEAR) / (FAR - NEAR)));
      uNear.value += (want - uNear.value) * Math.min(1, (dt ?? 0) * 2.5);
      // Struck: dark for a moment, then slowly back (about a second and a half in all).
      held = Math.max(0, held - (dt ?? 0));
      if (held <= 0) uDim.value += (1 - uDim.value) * Math.min(1, (dt ?? 0) * 1.1);
      if (dt > 0) uTime.value += dt;
      mesh.visible = uNear.value > .01 && run.part !== 'terrace';
    },
    shut() { uDim.value = .15; held = .35; BRIDGE_LIGHT.uBridgeDim.value = .3; }
  };
}

function mergeAll(list) {
  const out = new THREE.BufferGeometry(), keys = ['position', 'uv', 'aSign'], arrays = Object.fromEntries(keys.map(k => [k, []])), index = [];
  let base = 0;
  for (const g of list) {
    for (const k of keys) arrays[k].push(...g.attributes[k].array);
    index.push(...Array.from(g.index.array, i => i + base));
    base += g.attributes.position.count;
  }
  out.setAttribute('position', new THREE.Float32BufferAttribute(arrays.position, 3));
  out.setAttribute('uv', new THREE.Float32BufferAttribute(arrays.uv, 2));
  out.setAttribute('aSign', new THREE.Float32BufferAttribute(arrays.aSign, 1));
  out.setIndex(index);
  return out;
}
