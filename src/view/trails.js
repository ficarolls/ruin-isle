// Ribbons of air behind the corners of an open cloak: two long, thin, soft strips that fade back along the way he came.
// One draw. World space: the stage's picture moves under them, they keep where the air was cut.
import * as THREE from 'three';

const POINTS = 32, WIDTH = .035;

export function makeTrails() {
  const count = 2 * POINTS * 2;
  const position = new Float32Array(count * 3), fade = new Float32Array(count);
  const index = [];
  for (let r = 0; r < 2; r++) for (let i = 0; i < POINTS - 1; i++) {
    const a = (r * POINTS + i) * 2;
    index.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(position, 3).setUsage(THREE.DynamicDrawUsage));
  geometry.setAttribute('fade', new THREE.BufferAttribute(fade, 1).setUsage(THREE.DynamicDrawUsage));
  geometry.setIndex(index);
  const amount = { value: 0 };
  const mesh = new THREE.Mesh(geometry, new THREE.ShaderMaterial({
    uniforms: { uAmount: amount }, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
    vertexShader: 'attribute float fade; varying float vFade; void main() { vFade = fade; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: 'uniform float uAmount; varying float vFade; void main() { gl_FragColor = vec4(vec3(.95, .97, 1.) * vFade * uAmount * .3, 1.); }'
  }));
  mesh.frustumCulled = false;
  mesh.renderOrder = 6;
  // Always 'visible' with nothing to draw while idle: the loading warm-up compiles its shader, so the first glide
  // never waits for it, and an empty draw range costs no draw.
  const hide = on => geometry.setDrawRange(0, on ? Infinity : 0);
  hide(false);
  // The way each corner went: newest first.
  const ways = [[], []];
  let shown = 0, spacing = 0;
  // The corners shake with the cloth's ripples; the air they leave is drawn from their smoothed way.
  const smooth = [new THREE.Vector3(), new THREE.Vector3()];
  const dir = new THREE.Vector3(), side = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);

  return {
    mesh,
    /** tips: the two corners now; strength: 0 to 1 (an open cloak at speed); dt: seconds of this picture. */
    /** Forgets the way, as the hero is put somewhere else. */
    reset() { ways[0].length = ways[1].length = 0; shown = 0; hide(false); },
    update(tips, strength, dt) {
      // A corner that jumped (a retry, a return from the sea) starts a new way instead of drawing across the map.
      if (ways[0].length && ways[0][0].distanceToSquared(tips[0]) > 4) this.reset();
      shown += (strength - shown) * (1 - Math.exp(-(dt || 0) * 5));
      if (shown < .01 && strength === 0) {
        hide(false);
        ways[0].length = ways[1].length = 0;
        return;
      }
      if (!(dt > 0)) return;
      // A new point about every 45 ms, so the ribbon is about as long in time on any screen.
      spacing += dt;
      const add = spacing >= .045 || !ways[0].length;
      if (add) spacing = Math.max(0, spacing - .045);
      const k = ways[0].length ? 1 - Math.exp(-dt * 10) : 1;
      for (let r = 0; r < 2; r++) {
        const way = ways[r];
        smooth[r].lerp(tips[r], k);
        // A point that falls off the end is used again: no new vectors while he flies.
        if (add) way.unshift(way.length >= POINTS ? way.pop().copy(smooth[r]) : smooth[r].clone());
        else way[0].copy(smooth[r]);
        if (way.length > POINTS) way.length = POINTS;
      }
      for (let r = 0; r < 2; r++) {
        const way = ways[r];
        for (let i = 0; i < POINTS; i++) {
          const p = way[Math.min(i, way.length - 1)], q = way[Math.min(i + 1, way.length - 1)];
          dir.subVectors(p, q);
          if (dir.lengthSq() < 1e-8) dir.set(0, 0, 1);
          side.crossVectors(dir.normalize(), UP).normalize().multiplyScalar(WIDTH * (1 - i / POINTS));
          const k = (r * POINTS + i) * 2, t = i / (POINTS - 1);
          p.toArray(position, k * 3);
          position[k * 3] -= side.x; position[k * 3 + 1] -= side.y; position[k * 3 + 2] -= side.z;
          p.toArray(position, (k + 1) * 3);
          position[(k + 1) * 3] += side.x; position[(k + 1) * 3 + 1] += side.y; position[(k + 1) * 3 + 2] += side.z;
          const f = i < way.length - 1 ? Math.sin(Math.PI * Math.min(1, t * 1.25)) * (1 - t) : 0;
          fade[k] = fade[k + 1] = f;
        }
      }
      geometry.attributes.position.needsUpdate = true;
      geometry.attributes.fade.needsUpdate = true;
      amount.value = shown;
      hide(true);
    },
    dispose() { geometry.dispose(); mesh.material.dispose(); }
  };
}
