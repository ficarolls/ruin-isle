// The terrace of the memories: a round floor of old pale stone with a low balustrade and broken columns, high in a
// sky of old gold (story.md: "Цвет тёплый, как старое золото"). Its own hour while the hero is there.
import * as THREE from 'three';
import { TERRACE } from '../../../../levels/isle/terrace/index.js';
import { mood as meadow } from '../../meadow/mood.js';

/** The memory's light: warm, golden, soft, the air itself gold. */
export const MEMORY = {
  ...meadow,
  sun: [-.4, .55, -.7],
  sunlight: [1.6, 1.15, .62], skylight: [.62, .48, .32], bounce: [.5, .38, .24], side: [.5, .4, .3],
  horizonAway: [1.05, .74, .42], horizonSun: [1.5, 1.05, .55], middleAway: [.85, .58, .34], middleSun: [1.2, .86, .5], skyTop: [.42, .30, .2],
  // The world beyond the terrace is lost in the gold: only the terrace and the two of them.
  airDensity: [.016, 1.3, .96, 1],
  clouds: { ...meadow.clouds, tint: [1.2, .95, .7] }
};

export const terraceView = {
  name: 'terrace',
  files: ['orrin'],
  foes: { orrin: 1 },
  hour: run => run.part === 'terrace' ? MEMORY : null,
  build({ toon }) {
    const group = new THREE.Group();
    const stoneA = toon({ key: 'terrace-floor', albedo: 'vec2 c = floor(vAt.xz * .9); float k = fract(sin(dot(c, vec2(12.9898, 78.233))) * 43758.5453); diffuseColor.rgb = vec3(.78, .70, .58) * (.82 + .2 * k) * (1. - .25 * step(.92, fract(vAt.x * .9)) - .25 * step(.92, fract(vAt.z * .9)));' });
    const stoneB = toon({ key: 'terrace-stone', albedo: 'diffuseColor.rgb = vec3(.74, .66, .55) * (.85 + .2 * vnoise(vAt.xz * 3. + vAt.y));' });
    const floor = new THREE.Mesh(new THREE.CylinderGeometry(TERRACE.r, TERRACE.r - .6, 1.2, 48).translate(0, -.6, 0), stoneA);
    const rail = new THREE.Mesh(new THREE.TorusGeometry(TERRACE.r + .35, .32, 6, 48).rotateX(Math.PI / 2).translate(0, 1.05, 0), stoneB);
    const under = new THREE.Mesh(new THREE.ConeGeometry(TERRACE.r - .6, 7, 16, 1, true).rotateX(Math.PI).translate(0, -4.7, 0), stoneB);
    group.add(floor, rail, under);
    for (let i = 0; i < 10; i++) {
      const a = i / 10 * Math.PI * 2, h = i % 3 === 0 ? 1.4 : 3.4 + (i % 2) * 1.2;
      const post = new THREE.Mesh(new THREE.CylinderGeometry(.34, .4, h, 10).translate(0, h / 2, 0), stoneB);
      post.position.set(Math.cos(a) * (TERRACE.r + .35), 0, Math.sin(a) * (TERRACE.r + .35));
      post.castShadow = true;
      group.add(post);
    }
    for (const m of group.children) { m.castShadow = m.castShadow || m === rail; m.receiveShadow = true; }
    group.position.set(TERRACE.x, TERRACE.y, TERRACE.z);
    return { group };
  }
};
