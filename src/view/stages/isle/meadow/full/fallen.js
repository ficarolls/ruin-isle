// Rock that fell away: blocks lying in the water under the meadow's cliffs and in the gap and the chasm of the gorge,
// so a cut reads as broken rock and not as a slice. Picture only; nothing stands on them (their tops lie low or
// lean). One draw.
import * as THREE from 'three';
import { AREA, height } from './land.js';
import { CHASM_STEPS, GORGE, RIDGE, gorgeX, inCut } from '../../../../../levels/isle/meadow/land.js';

const rand = seed => () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296;

export function makeFallen(toon) {
  const next = rand(4242), spots = [];
  // Under the cliffs: where the land drops from above 2 m to the sea within 3 m.
  for (let z = AREA.z0 + 2; z < AREA.z0 + AREA.d - 2; z += 2.2) for (let x = AREA.x0 + 2; x < AREA.x0 + AREA.w - 2; x += 2.2) {
    const y = height(x, z);
    if (y > .2 || y < -3.5) continue;
    let cliff = false;
    for (let a = 0; a < 6 && !cliff; a++) cliff = height(x + Math.cos(a) * 3, z + Math.sin(a) * 3) > 2.2;
    if (cliff && next() < .42) spots.push([x + (next() - .5) * 1.6, z + (next() - .5) * 1.6, .8 + Math.pow(next(), 1.8) * 2.4]);
  }
  // In the gorge's cuts: blocks heaped in the water between their crooked rims.
  for (const cut of [GORGE.gap, GORGE.chasm]) {
    for (let i = 0; i < 40; i++) {
      const x = RIDGE.x0 + next() * (RIDGE.x1 - RIDGE.x0), z = cut.z0 - 4 + next() * (cut.z1 - cut.z0 + 8);
      if (!inCut(x, z) || Math.abs(x - gorgeX(z)) < 3) continue;
      spots.push([x, z, 1 + next() * 2.2]);
    }
  }
  const rocks = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(1, 0), toon({
    key: 'meadow-fallen', albedo: /* glsl */`
float t = vnoise(vAt.xz * .4 + vAt.y * .7);
vec3 c = mix(vec3(.30, .27, .28), vec3(.52, .45, .40), t);
// Wet and dark below the tide line, a little weed green on it.
c = mix(c * .55, c, smoothstep(-.2, .5, vAt.y));
c = mix(c, vec3(.16, .22, .12), smoothstep(.2, -.1, vAt.y) * smoothstep(-.6, -.2, vAt.y) * .6);
diffuseColor.rgb = c;
` }), spots.length);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), s = new THREE.Vector3(), p = new THREE.Vector3();
  spots.forEach(([x, z, k], i) => {
    q.setFromEuler(e.set(next() * 3, next() * 6.28, next() * 3));
    // Half sunk: its middle under the water, so a top shows a little and leans.
    rocks.setMatrixAt(i, m.compose(p.set(x, -k * .45, z), q, s.set(k * (.8 + next() * .5), k * (.55 + next() * .4), k * (.8 + next() * .5))));
  });
  // The blocks one climbs back up the chasm on: big, upright, their flat tops where the rules stand him (CHASM_STEPS).
  const steps = new THREE.InstancedMesh(new THREE.CylinderGeometry(1, 1.15, 1, 7).translate(0, -.5, 0), rocks.material, CHASM_STEPS.length);
  CHASM_STEPS.forEach((step, i) => {
    q.setFromEuler(e.set((next() - .5) * .08, next() * 6.28, (next() - .5) * .08));
    steps.setMatrixAt(i, m.compose(p.set(step.x, step.y, step.z), q, s.set(step.r * 1.02, step.y + 6, step.r * 1.02)));
  });
  steps.castShadow = steps.receiveShadow = true;
  const group = new THREE.Group();
  rocks.castShadow = rocks.receiveShadow = true;
  group.add(rocks, steps);
  return group;
}
