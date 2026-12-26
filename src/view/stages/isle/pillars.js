import * as THREE from 'three';

const FIRES = ['meadow', 'forest', 'cave', 'shore'];

/** One draw of soft gold columns, independent of which part is streamed in. */
export function makePillars(isle, views, shared) {
  const places = FIRES.map(name => ({
    name, view: views.find(view => view.name === name), part: isle.parts.find(part => part.name === name)
  }));
  const vertices = new THREE.PlaneGeometry(2, 1).translate(0, .5, 0);
  const geometry = new THREE.InstancedBufferGeometry();
  geometry.setIndex(vertices.index);
  geometry.setAttribute('position', vertices.attributes.position);
  const feet = new THREE.InstancedBufferAttribute(new Float32Array(places.length * 3), 3).setUsage(THREE.DynamicDrawUsage);
  geometry.setAttribute('aFoot', feet);
  const motion = { value: 0 };
  const material = new THREE.ShaderMaterial({
    uniforms: { uNight: shared.uNight, uTime: shared.uTime, uMotion: motion },
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */`
attribute vec3 aFoot;
varying vec2 vBeam;
varying float vSeed;
void main() {
  vBeam = position.xy;
  vSeed = aFoot.x * .1 + aFoot.z * .07;
  vec2 toward = cameraPosition.xz - aFoot.xz;
  float away = length(toward);
  vec2 across = away > .01 ? vec2(toward.y, -toward.x) / away : vec2(1., 0.);
  float width = mix(1., .78, position.y) * clamp(away * .009, 2.2, 7.);
  vec3 p = aFoot + vec3(across.x * position.x * width, position.y * 300., across.y * position.x * width);
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.);
}`,
    fragmentShader: /* glsl */`
uniform vec4 uNight;
uniform float uTime, uMotion;
varying vec2 vBeam;
varying float vSeed;
void main() {
  float x = abs(vBeam.x), y = vBeam.y;
  float core = exp(-x * x * 33.);
  float skirt = exp(-x * x * 5.) * (1. - smoothstep(.6, 1., x));
  float shimmer = 1. + uMotion * .10 * sin(y * 21. - uTime * 1.1 + vSeed);
  float fade = (1. - smoothstep(.52, 1., y)) * uNight.x;
  gl_FragColor = vec4((vec3(1.5, .92, .37) * core + vec3(.56, .27, .065) * skirt) * shimmer * fade, 1.);
}`
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = 'isle-fire-pillars';
  mesh.frustumCulled = false;
  mesh.visible = false;
  mesh.renderOrder = 7;
  return {
    mesh,
    update(run, { calm }) {
      mesh.visible = false;
      if (shared.uNight.value.x <= 0 || !run.lit?.length) return;
      let count = 0;
      for (const { name, view, part } of places) {
        if (!run.lit.includes(name)) continue;
        const ownFire = typeof view?.fire === 'function' ? view.fire(run) : view?.fire;
        const fire = ownFire ?? part?.fire ?? view?.pillar;
        if (!fire) continue;
        const y = fire.y ?? (isle.floor(fire.x, fire.z, Infinity, null)?.y ?? 0) + .5;
        feet.setXYZ(count++, fire.x, y, fire.z);
      }
      geometry.instanceCount = count;
      feet.needsUpdate = true;
      motion.value = calm ? 0 : 1;
      mesh.visible = count > 0;
    },
    dispose() { geometry.dispose(); material.dispose(); }
  };
}
