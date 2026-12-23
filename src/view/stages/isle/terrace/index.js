// The terrace of the memories: a round floor of old pale stone with a low balustrade and broken columns, high in a
// sky of old gold (story.md: "Цвет тёплый, как старое золото"). Its own hour while the hero is there.
import * as THREE from 'three';
import { TERRACE } from '../../../../levels/isle/terrace/index.js';
import { mood as meadow } from '../../meadow/mood.js';

/**
 * The memory's light, old gold: a warm low sun behind Orrin through the columns, long clear shadows with blue in them,
 * dust in the light, the sea far below with a road of gold on it.
 */
export const MEMORY = {
  ...meadow,
  cut: true,
  sun: [-.18, .24, -.95],
  sunlight: [1.85, 1.25, .62], skylight: [.30, .36, .60], bounce: [.34, .27, .2], side: [.5, .38, .3],
  sunBands: [-.04, .16, .42, .76], sunMix: [.72, .3, .55],
  horizonAway: [.78, .54, .36], horizonSun: [1.1, .7, .35], middleAway: [.42, .38, .46], middleSun: [1.05, .7, .42], skyTop: [.16, .17, .3],
  haloColor: [1, .7, .35], halo: [10, .04, 90, .15], aureole: [900, .4, 0, 0],
  airDensity: [.0012, 1.4, .6, 1],
  clouds: { ...meadow.clouds, tint: [1.2, .95, .7] },
  sea: { ...meadow.sea, deep: [.03, .06, .10], glint: [3.2, 2.0, .8] },
  moteColor: [2.2, 1.6, .8]
};

const eyeAt = new THREE.Vector3(), lookAt = new THREE.Vector3();

export const terraceView = {
  name: 'terrace',
  files: ['orrin'],
  // A memory is played as young Halden (story.md, "Воспоминания"): the Keeper's model, not Tavi's.
  bodies: ['keeper'],
  body: run => run.part === 'terrace' ? 'keeper' : null,
  foes: { orrin: 1 },
  // The eye of the lesson: low over Halden's right shoulder, Orrin's face and sword in the middle.
  shot(run, rig, at, real) {
    const shot = rig.shot;
    const orrin = run.part === 'terrace' && run.enemies.find(e => e.type === 'orrin');
    if (!orrin) {
      if (shot.memory) { shot.on = 0; shot.free = false; shot.memory = false; }
      return;
    }
    const h = run.hero, dx = orrin.x - h.x, dz = orrin.z - h.z, d = Math.hypot(dx, dz) || 1, fx = dx / d, fz = dz / d;
    eyeAt.set(at.x - fx * 2.9 - fz * 2.3, at.y + 1.5, at.z - fz * 2.9 + fx * 2.3);
    lookAt.set(orrin.x - fx * .9, at.y + 1.3, orrin.z - fz * .9);
    const k = shot.memory ? Math.min(1, (real || 0) * 5) : 1;
    shot.at.lerp(eyeAt, k);
    shot.to.lerp(lookAt, k);
    shot.lens = 42;
    shot.on = 1;
    shot.free = true;
    shot.memory = true;
  },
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
    // The red cloak, not his yet: it hangs over the balustrade behind Orrin.
    const cloth = [];
    const W = 10, H = 24, cloak = new THREE.PlaneGeometry(1.25, 1, W, H), p = cloak.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const u = p.getX(i) / 1.25 + .5, t = p.getY(i) + .5, fold = Math.sin(u * 15.7) * .05 * (1 - Math.abs(t - .5) * 1.4);
      let y, r;
      if (t < .42) { y = 1.32 - (.42 - t) / .42 * 1.05; r = -.26 - (.42 - t) * .12; }
      else if (t > .58) { y = 1.32 - (t - .58) / .42 * 1.25; r = .26 + (t - .58) * .2; }
      else { const a = (t - .42) / .16 * Math.PI; y = 1.32 + Math.sin(a) * .1; r = -Math.cos(a) * .26; }
      p.setXYZ(i, (u - .5) * 1.25 * (1 + (1 - Math.abs(t - .5)) * .08), y, r + fold);
    }
    cloak.computeVertexNormals();
    const cape = new THREE.Mesh(cloak, toon({ key: 'terrace-cloak', side: THREE.DoubleSide, albedo: 'diffuseColor.rgb = vec3(.62, .07, .06) * (.8 + .35 * vnoise(vAt.xy * 6.));' }));
    const a = -Math.PI / 2 + .3, rr = TERRACE.r + .35;
    cape.position.set(Math.cos(a) * rr, 0, Math.sin(a) * rr);
    cape.rotation.y = Math.atan2(Math.cos(a), Math.sin(a));
    cape.castShadow = true;
    cloth.push(cape);
    group.add(...cloth);
    group.position.set(TERRACE.x, TERRACE.y, TERRACE.z);
    // Orrin's bread, in his open hand once the lesson is learned: "Eat something."
    const bread = new THREE.Mesh(new THREE.CapsuleGeometry(.07, .14, 4, 8).rotateZ(Math.PI / 2), toon({ key: 'terrace-bread', albedo: 'diffuseColor.rgb = mix(vec3(.55, .32, .12), vec3(.86, .62, .32), smoothstep(.0, .06, vAt.y - floor(vAt.y)) * vnoise(vAt.xz * 40.));' }));
    bread.visible = false;
    bread.castShadow = true;
    return {
      group: new THREE.Group().add(group, bread),
      update(run) {
        const s = run.part === 'terrace' ? run.story : null, orrin = s && run.enemies.find(e => e.type === 'orrin');
        bread.visible = !!(orrin && s.phase === 'done' && s.after > 50);
        if (!bread.visible) return;
        const dx = run.hero.x - orrin.x, dz = run.hero.z - orrin.z, d = Math.hypot(dx, dz) || 1;
        bread.position.set(orrin.x + dx / d * .42 - dz / d * .18, TERRACE.y + 1.02, orrin.z + dz / d * .42 + dx / d * .18);
        bread.rotation.y = Math.atan2(dx, dz);
      }
    };
  }
};
