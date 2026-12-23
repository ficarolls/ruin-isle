// The terrace of the memories: a round floor of old pale stone with a low balustrade and broken columns, high in a
// sky of old gold (story.md: "Цвет тёплый, как старое золото"). Its own hour while the hero is there.
import * as THREE from 'three';
import { TERRACE } from '../../../../levels/isle/terrace/index.js';
import { mood as meadow } from '../../meadow/mood.js';

/** The memory's light: warm, golden, soft, the air itself gold. */
export const MEMORY = {
  ...meadow,
  cut: true,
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
  // A memory is played as young Halden (story.md, "Воспоминания"): the Keeper's model, not Tavi's.
  bodies: ['keeper'],
  body: run => run.part === 'terrace' ? 'keeper' : null,
  foes: { orrin: 1 },
  hour: run => run.part === 'terrace' ? MEMORY : null,
  past: run => run.part === 'terrace',
  build({ toon }) {
    const group = new THREE.Group();
    // The temple whole, as it was: a floor of rings and joints round a gold inlaid sun, a balustrade on round
    // balusters, six whole columns carrying a ring of lintel, and the hall's wall behind Orrin.
    const floorStone = toon({ key: 'terrace-floor', albedo: /* glsl */`
vec2 q = vAt.xz - vec2(${TERRACE.x.toFixed(1)}, ${TERRACE.z.toFixed(1)});
float r = length(q), a = atan(q.y, q.x), ring = floor(r / 1.5), slab = floor(a / 6.2832 * (8. + ring * 6.));
float k = fract(sin(dot(vec2(ring, slab), vec2(12.9898, 78.233))) * 43758.5453);
float joint = step(.94, fract(r / 1.5)) + step(.96, fract(a / 6.2832 * (8. + ring * 6.)));
vec3 c = vec3(.80, .71, .58) * (.86 + .16 * k) * (1. - .22 * min(1., joint));
// The sun at the centre: a disc and rays of gold set in the stone.
float sun = smoothstep(1.25, 1.15, r) * (1. - smoothstep(.9, .8, r)) + step(r, .5) + step(1.4, r) * step(r, 3.2) * step(.82, abs(cos(a * 6.)));
diffuseColor.rgb = mix(c, vec3(.74, .50, .20), clamp(sun, 0., 1.) * .7);` });
    const stone = toon({ key: 'terrace-stone', albedo: 'diffuseColor.rgb = vec3(.82, .73, .60) * (.88 + .14 * vnoise(vAt.xz * 2. + vAt.y * 1.3));' });
    const floor = new THREE.Mesh(new THREE.CylinderGeometry(TERRACE.r, TERRACE.r - .6, 1.2, 64).translate(0, -.6, 0), floorStone);
    const step = new THREE.Mesh(new THREE.CylinderGeometry(TERRACE.r + .9, TERRACE.r + .7, .5, 64).translate(0, -1.0, 0), stone);
    const rail = new THREE.Mesh(new THREE.TorusGeometry(TERRACE.r + .35, .2, 6, 64).rotateX(Math.PI / 2).translate(0, 1.1, 0), stone);
    const base = new THREE.Mesh(new THREE.TorusGeometry(TERRACE.r + .35, .2, 6, 64).rotateX(Math.PI / 2).translate(0, .14, 0), stone);
    const under = new THREE.Mesh(new THREE.CylinderGeometry(TERRACE.r - .6, 2.2, 9, 24, 1, true).translate(0, -5.7, 0), stone);
    group.add(floor, step, rail, base, under);
    const baluster = new THREE.LatheGeometry([[0, 0], [.13, 0], [.09, .2], [.16, .5], [.08, .8], [.12, .95], [0, .95]].map(([x, y]) => new THREE.Vector2(x, y)), 8);
    const balusters = new THREE.InstancedMesh(baluster, stone, 72), m = new THREE.Matrix4();
    for (let i = 0; i < 72; i++) {
      const a = i / 72 * Math.PI * 2;
      balusters.setMatrixAt(i, m.makeTranslation(Math.cos(a) * (TERRACE.r + .35), .14, Math.sin(a) * (TERRACE.r + .35)));
    }
    group.add(balusters);
    // Six columns round the edge, the side towards the eye left open; a lintel ring over them.
    const column = new THREE.LatheGeometry([[0, 0], [.62, 0], [.62, .3], [.46, .45], [.42, 5.6], [.5, 5.8], [.66, 6.0], [.66, 6.3], [0, 6.3]].map(([x, y]) => new THREE.Vector2(x, y)), 14);
    for (let i = 0; i < 6; i++) {
      const a = -Math.PI / 2 + (i - 2.5) * .5;
      const post = new THREE.Mesh(column, stone);
      post.position.set(Math.cos(a) * (TERRACE.r + .35), 0, Math.sin(a) * (TERRACE.r + .35));
      group.add(post);
    }
    const lintel = new THREE.Mesh(new THREE.TorusGeometry(TERRACE.r + .35, .42, 4, 40, 2.6).rotateX(Math.PI / 2).rotateY(Math.PI / 2 + 1.3).translate(0, 6.55, 0), stone);
    group.add(lintel);
    for (const o of group.children) { o.castShadow = o !== floor && o !== under; o.receiveShadow = true; }
    group.position.set(TERRACE.x, TERRACE.y, TERRACE.z);
    return { group };
  }
};
