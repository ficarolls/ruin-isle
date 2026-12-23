// The storm round the temple: violet lightning that runs along the eye's arms on a slow uneven beat. No rain here.
import * as THREE from 'three';
import { shared } from '../../light.js';

let flashes = 0;              // ids of flashes stay unique across loads of the stage: sound answers each id once

function makeBolt() {
  // A jagged ribbon with two forks, drawn in the sky like a crack of light.
  const at = [], index = [];
  const strand = (points, width) => {
    const first = at.length / 3;
    points.forEach(([x, y], i) => { const w = width * (1 - i / points.length * .7); at.push(x - w, y, 0, x + w, y, 0); });
    for (let i = 0; i < points.length - 1; i++) { const a = first + i * 2; index.push(a, a + 1, a + 2, a + 2, a + 1, a + 3); }
  };
  const main = [];
  let x = 0;
  for (let y = 0; y >= -1; y -= .05) { main.push([x, y]); x += (Math.random() - .5) * .2; }
  strand(main, .011);
  for (const from of [5, 11]) {
    const fork = [main[from]];
    for (let i = 1; i < 6; i++) fork.push([fork[i - 1][0] + (from % 2 ? -1 : 1) * (.03 + Math.random() * .06), fork[i - 1][1] - .045]);
    strand(fork, .006);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(at, 3));
  geometry.setIndex(index);
  const material = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.9, 1.5, 3.2), side: THREE.DoubleSide, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.visible = false;
  mesh.frustumCulled = false;
  mesh.renderOrder = 6;
  return mesh;
}

/** cue(e): the stage's report of a flash, for thunder. eye: the direction of the storm's eye. */
export function makeStorm(cue, eye) {
  const bolt = makeBolt(), group = new THREE.Group(), axis = new THREE.Vector3(...eye).normalize();
  const side = new THREE.Vector3().crossVectors(axis, new THREE.Vector3(0, 1, 0)).normalize(), up = new THREE.Vector3().crossVectors(side, axis);
  group.add(bolt);
  let next = 2.5, flash = -1, strength = 1;
  return {
    group,
    update(frame, calm, camera, duel = false, hold = false) {
      // `hold`: the storm holds its breath (the sacrifice): no bolt and no flash.
      next = hold ? Math.max(next, 1.5) : next - frame.real;
      if (hold) flash = -1;
      if (next <= 0) {
        // Never faster than one in three seconds; with reduced motion softer and without the bolt.
        flash = 0;
        strength = calm ? .15 : .3 + Math.random() * .35;
        next = 3.5 + Math.random() * 6;
        const a = Math.random() * Math.PI * 2, r = .3 + Math.random() * .35;
        const d = axis.clone().addScaledVector(side, Math.cos(a) * r).addScaledVector(up, Math.sin(a) * r * .7).normalize();
        bolt.position.copy(camera.position).addScaledVector(d, 480);
        bolt.scale.set(150, 140 + Math.random() * 60, 1);
        bolt.lookAt(camera.position.x, bolt.position.y, camera.position.z);
        bolt.rotateZ((Math.random() - .5) * .9);
        cue({ type: 'flash', id: ++flashes, x: bolt.position.x, z: bolt.position.z });
      }
      let storm = 0;
      if (flash >= 0) {
        flash += frame.real;
        const t = flash;
        storm = calm ? Math.max(0, 1 - t / .35) : Math.max(0, 1 - t / .07) + (t > .11 ? Math.max(0, 1 - (t - .11) / .25) * .8 : 0);
        storm *= strength;
        if (t > .4) flash = -1;
      }
      // The guardian's violet should read against the night. Leave lightning in the sky during its duel.
      shared.uStorm.value = duel ? storm * .055 : storm;
      bolt.visible = storm > .12 && !calm;
    },
    dispose() { bolt.geometry.dispose(); bolt.material.dispose(); }
  };
}
