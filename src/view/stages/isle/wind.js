// Rare light streaks of air far round a flier: long, thin, soft and a little curved; more with speed, none while
// he hangs in warm air. The ribbons from the cloak's corners are the hero's own (view/trails.js). One draw.
import * as THREE from 'three';

const COUNT = 12;

export function makeWind({ shared }) {
  const quad = new THREE.InstancedBufferGeometry();
  // Each streak is a strip of eight pieces: x across it (-1 to 1), y along it (0 at its head, 1 at its tail), so it can
  // bend and fade in at both ends.
  const along = [], cut = [];
  for (let i = 0; i <= 8; i++) along.push(-1, i / 8, 0, 1, i / 8, 0);
  for (let i = 0; i < 8; i++) cut.push(i * 2, i * 2 + 1, i * 2 + 3, i * 2, i * 2 + 3, i * 2 + 2);
  quad.setAttribute('position', new THREE.Float32BufferAttribute(along, 3));
  quad.setIndex(cut);
  const seeds = new Float32Array(COUNT * 4);
  let s = 7;
  const random = () => (s = (s * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < COUNT; i++) {
    // Far out round him, 4 to 9 m: the air he flies through, not rain in front of the eye.
    const angle = random() * Math.PI * 2, r = 4 + random() * 5;
    seeds.set([Math.cos(angle) * r, Math.sin(angle) * r * .8 + .9, random(), .6 + random() * .8], i * 4);
  }
  quad.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seeds, 4));
  quad.instanceCount = COUNT;
  const uniforms = {
    uTime: shared.uTime, uHero: { value: new THREE.Vector3() }, uDir: { value: new THREE.Vector3(0, 0, 1) },
    uAmount: { value: 0 }, uSpeed: { value: 0 }
  };
  const material = new THREE.ShaderMaterial({
    uniforms, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    vertexShader: /* glsl */`
attribute vec4 aSeed; uniform vec3 uHero, uDir; uniform float uTime, uSpeed;
varying float vAlpha, vAcross;
void main() {
  vec3 dir = normalize(uDir);
  vec3 side = normalize(cross(dir, vec3(0., 1., 0.)) + vec3(1e-4, 0., 0.)), up = normalize(cross(side, dir));
  float phase = fract(aSeed.z + uTime * aSeed.w * (.35 + uSpeed * .07));
  // Ahead of him to behind him: each streak is born 9 m ahead and dies 9 m back, flying at the wind's own speed.
  vec3 head = uHero + side * aSeed.x + up * aSeed.y + dir * (14. - phase * 28.);
  float length_ = 2.5 + uSpeed * .45;
  // A soft bend along each streak, as air curls round a body.
  vec3 at = head - dir * position.y * length_ + side * sin(position.y * 2.4 + aSeed.z * 6.) * .35;
  vec3 view = normalize(cameraPosition - at);
  vec3 across = normalize(cross(dir, view));
  at += across * position.x * .03;
  vAcross = position.x;
  vAlpha = sin(phase * 3.14159) * sin(position.y * 3.14159);
  gl_Position = projectionMatrix * viewMatrix * vec4(at, 1.);
}`,
    fragmentShader: /* glsl */`
uniform float uAmount; varying float vAlpha, vAcross;
void main() { gl_FragColor = vec4(vec3(.92, .96, 1.) * vAlpha * (1. - abs(vAcross)) * uAmount, 1.); }`
  });
  const mesh = new THREE.Mesh(quad, material);
  mesh.frustumCulled = false;
  mesh.renderOrder = 6;
  // Kept 'visible' with nothing to draw while still, so the loading warm-up compiles it (see view/trails.js).
  quad.instanceCount = 0;
  const group = new THREE.Group();
  group.add(mesh);
  let amount = 0;
  return {
    group,
    event() {},
    update(run, { dt, hero }) {
      const h = run.hero, speed = Math.hypot(h.vx, h.vz, h.cloak ? 0 : Math.min(0, h.vy));
      // Strongest in the glide; a long fall shows it too, a jump does not.
      const want = h.state === 'fallen' || h.vy > 0 ? 0 : h.cloak ? Math.min(1, (speed - 4) / 3) : Math.min(1, Math.max(0, (-h.vy - 12) / 14));
      amount += (Math.max(0, want) - amount) * (1 - Math.exp(-(dt || 0) * 4));
      quad.instanceCount = amount > .01 ? COUNT : 0;
      if (!quad.instanceCount) return;
      uniforms.uAmount.value = amount * .32;
      uniforms.uSpeed.value = speed;
      uniforms.uHero.value.copy(hero);
      uniforms.uDir.value.set(h.vx || h.fx * .01, h.cloak ? h.vy : Math.min(h.vy, 0), h.vz || h.fz * .01);
      if (uniforms.uDir.value.lengthSq() < 1e-6) uniforms.uDir.value.set(h.fx, 0, h.fz);
    },
    dispose() { quad.dispose(); material.dispose(); }
  };
}
