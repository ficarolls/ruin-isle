// Extracted shapes only. The full picture keeps its own materials, effects and colours.
import * as THREE from 'three';

export function bowlLathe() {
  const profile = [[0, 0], [1.25, 0], [1.4, .35], [1.1, .6], [1.25, .75], [2.1, 1.25], [2.25, 1.5], [2, 1.55], [1.6, 1.25], [0, 1.15]]
    .map(([r, y]) => new THREE.Vector2(r, y));
  return new THREE.LatheGeometry(profile, 12);
}

export function bowlStep(top = .05) {
  return new THREE.CylinderGeometry(2.9, 3.2, .5, 8).translate(0, top - .25, 0);
}
