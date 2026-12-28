import * as THREE from 'three';

const FIRES = ['meadow', 'forest', 'cave', 'shore'];

/** One draw of soft gold columns, independent of which part is streamed in. */
export function makePillars(isle, views, shared) {
  const places = FIRES.flatMap(name => {
    const view = views.find(view => view.name === name);
    const fallback = isle.parts.find(part => part.name === name)?.fire ?? view?.pillar;
    if (typeof view?.fire === 'function') return [{ name, getFire: run => point(view.fire(run) ?? fallback) }];
    const fire = point(view?.fire ?? fallback);
    return fire ? [{ name, fire }] : [];
  });
  function point(fire) {
    if (!fire) return null;
    const { x, z } = fire;
    return { x: Math.fround(x), z: Math.fround(z), y: Math.fround(fire.y ?? (isle.floor(x, z, Infinity, null)?.y ?? 0) + .5) };
  }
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
varying float vSeed, vNearFade;
void main() {
  vBeam = position.xy;
  vSeed = aFoot.x * .1 + aFoot.z * .07;
  vec2 toward = cameraPosition.xz - aFoot.xz;
  float away = length(toward);
  vNearFade = smoothstep(12., 45., away);
  vec2 across = away > .01 ? vec2(toward.y, -toward.x) / away : vec2(1., 0.);
  float width = mix(1., 1.35, position.y) * clamp(away * .022, 4., 15.);
  vec3 p = aFoot + vec3(across.x * position.x * width, position.y * 310., across.y * position.x * width);
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.);
}`,
    fragmentShader: /* glsl */`
uniform vec4 uNight;
uniform float uTime, uMotion;
varying vec2 vBeam;
varying float vSeed, vNearFade;
void main() {
  float x = abs(vBeam.x), y = vBeam.y;
  float core = exp(-x * x * 13.);
  float skirt = (1. - smoothstep(.05, 1., x)) * (1. - x);
  float shimmer = 1. + uMotion * .10 * sin(y * 21. - uTime * 1.1 + vSeed);
  float fade = (1. - smoothstep(.03, 1., y)) * uNight.x * vNearFade;
  gl_FragColor = vec4((vec3(.85, .51, .20) * core + vec3(.42, .22, .075) * skirt) * shimmer * fade, 1.);
}`
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = 'isle-fire-pillars';
  mesh.frustumCulled = false;
  mesh.visible = false;
  mesh.renderOrder = 7;
  geometry.instanceCount = 0;
  return {
    mesh,
    update(run, { calm }) {
      mesh.visible = false;
      if (shared.uNight.value.x <= 0 || !run.lit?.length) return;
      let count = 0, changed = false;
      for (const place of places) {
        if (!run.lit.includes(place.name)) continue;
        const fire = place.getFire ? place.getFire(run) : place.fire;
        if (!fire) continue;
        const { x, y, z } = fire;
        if (feet.getX(count) !== x || feet.getY(count) !== y || feet.getZ(count) !== z) {
          feet.setXYZ(count, x, y, z);
          changed = true;
        }
        count++;
      }
      geometry.instanceCount = count;
      if (changed) feet.needsUpdate = true;
      motion.value = calm ? 0 : 1;
      mesh.visible = count > 0;
    },
    dispose() { geometry.dispose(); material.dispose(); }
  };
}
