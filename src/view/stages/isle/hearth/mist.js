import * as THREE from 'three';
import { GROUND } from '../../../../levels/isle/hearth/base.js';
import { HOUSES, SQUARE, at } from '../../../../levels/isle/hearth/village.js';
import { NOISE } from '../../../light.js';

/** Low banks along the plinths and in the gaps between them, in one draw. */
export function makeHearthMist() {
  const places = HOUSES.flatMap((house, i) => {
    const next = HOUSES[(i + 1) % HOUSES.length];
    const gap = ((next.turn - house.turn + 1) % 1) / 2;
    const foot = at(house.turn, Math.hypot(house.x - SQUARE.x, house.z - SQUARE.z) - house.d / 2 - .95);
    const alley = at(house.turn + gap, 20.4);
    return [
      [foot.x, GROUND + .45, foot.z, house.w * .74],
      [alley.x, GROUND + .54, alley.z, 4.3]
    ];
  });
  const plane = new THREE.PlaneGeometry(2, 2);
  const geometry = new THREE.InstancedBufferGeometry();
  geometry.setIndex(plane.index);
  geometry.setAttribute('position', plane.attributes.position);
  geometry.setAttribute('aBank', new THREE.InstancedBufferAttribute(new Float32Array(places.flat()), 4));
  geometry.instanceCount = places.length;
  const strength = { value: 0 }, drift = { value: 0 };
  const material = new THREE.ShaderMaterial({
    uniforms: { uStrength: strength, uDrift: drift, uSquare: { value: new THREE.Vector3(SQUARE.x, SQUARE.z, SQUARE.r) } },
    transparent: true, depthWrite: false,
    vertexShader: /* glsl */`
attribute vec4 aBank;
varying vec2 vCard;
varying vec3 vAt;
void main() {
  vCard = position.xy;
  vec3 right = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
  vec3 up = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
  vAt = aBank.xyz + right * vCard.x * aBank.w + up * vCard.y * mix(.72, 2.25, 1. - abs(up.y));
  gl_Position = projectionMatrix * viewMatrix * vec4(vAt, 1.);
}`,
    fragmentShader: /* glsl */`
uniform float uStrength, uDrift;
uniform vec3 uSquare;
varying vec2 vCard;
varying vec3 vAt;
${NOISE}
void main() {
  float verge = smoothstep(uSquare.z, uSquare.z + 2.4, length(vAt.xz - uSquare.xy));
  float bank = 1. - smoothstep(.06, 1., dot(vCard, vCard));
  float body = vnoise(vAt.xz * vec2(.36, .63) + vec2(-uDrift * .18, uDrift * .09));
  float alpha = uStrength * verge * bank * (.10 + .25 * body);
  gl_FragColor = vec4(.79, .78, .83, alpha);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`
  });
  const mesh = new THREE.Mesh(geometry, material);
  // Expand the bounds for cards turned towards the camera in the shader.
  geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(SQUARE.x, GROUND, SQUARE.z), 27);
  mesh.name = 'HearthMist';
  mesh.visible = false;
  return {
    mesh,
    update(look, { calm, dt = 0 } = {}) {
      strength.value = look === 1 ? 1 : look === 2 ? .4 : 0;
      mesh.visible = strength.value > 0;
      if (mesh.visible && !calm) drift.value += dt;
    }
  };
}
