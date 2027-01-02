// The terrace of the memories: a round floor of old pale stone with a low balustrade and broken columns, high in a
// sky of old gold (story.md: "Цвет тёплый, как старое золото"). Its own hour while the hero is there.
import * as THREE from 'three';
import { TERRACE, TOWARD } from '../../../../levels/isle/terrace/index.js';
import { buildCage, cageShot } from './cage.js';
import { HOURS } from '../mood.js';
import { buildWinters, winterHour } from './winters.js';
import { buildSpark, sparkShot, sparkPose, sparkNight } from './spark.js';
import { wintersFrame } from '../../../../levels/isle/terrace/winters.js';

const morning = HOURS[1];

/**
 * The memory's light, old gold: a warm low sun behind Orrin through the columns, long clear shadows with blue in them,
 * dust in the light, the sea far below with a road of gold on it.
 */
export const MEMORY = {
  // The clear morning of the isle after its fires: its sky, air and sea; only the light golden.
  ...morning,
  cut: true,
  // The sun low beyond Orrin, over the island: the terrace looks out to the world as it was.
  sun: [TOWARD.x * .97, .24, TOWARD.z * .97],
  sunlight: [1.0, .72, .4], skylight: [.2, .27, .48], bounce: [.18, .15, .12], side: [.36, .3, .25],
  sunBands: [-.04, .16, .42, .76], sunMix: [.72, .3, .55],
  haloColor: [1, .7, .35], halo: [10, .04, 90, .15], aureole: [900, .4, 0, 0],
  clouds: { ...morning.clouds, hotSun: [1.3, 1.0, .7], tint: [1.04, .96, .86] },
  moteColor: [2.2, 1.6, .8]
};

/** Memory 2's winter dusk (winters.js). */
const WINTER = winterHour(MEMORY, TOWARD);
const NIGHT = sparkNight(WINTER);
const MEMORY_HOURS = { 1: MEMORY, 2: WINTER, 3: NIGHT, 4: HOURS[4] };

const eyeAt = new THREE.Vector3(), lookAt = new THREE.Vector3(), v = new THREE.Vector3();
// The frame rule of src/camera.js (the forest's eye): he stays in the middle 80 % of the picture, feet and head (held
// at 75 %: the eye eases toward its aim over some frames, and his walk swings his feet).
const probe = new THREE.PerspectiveCamera(), want = new THREE.Vector3(), tried = new THREE.Vector3();
function keepInFrame(at, aspect, lens) {
  probe.aspect = aspect; probe.fov = lens; probe.updateProjectionMatrix();
  probe.position.copy(eyeAt);
  const out = to => {
    probe.lookAt(to); probe.updateMatrixWorld();
    return [0, .95, 1.8].some(up => { v.set(at.x, at.y + up, at.z).project(probe); return Math.abs(v.x) > .75 || Math.abs(v.y) > .75 || v.z > 1; });
  };
  if (!out(lookAt)) return;
  // The look turns toward his middle only as far as needed (found by halving), so the shot keeps what it can.
  want.set(at.x, at.y + .95, at.z);
  let lo = 0, hi = 1;
  for (let k = 0; k < 8; k++) { const mid = (lo + hi) / 2; if (out(tried.copy(lookAt).lerp(want, mid))) lo = mid; else hi = mid; }
  lookAt.lerp(want, hi);
}
// Memory 2's eye at rest (see shot): how long the hand has been still, where the hero stood, and the eye's turn round him.
const rest = { still: 0, x: null, z: null, turn: 0 };
let winterLights = null, spark = null;

export const terraceView = {
  name: 'terrace',
  // keeper.glb (the hero's body here, loaded anyway) also makes memory 2's three keepers who leave (winters.js).
  files: ['orrin', 'keeper'],
  // A memory is played as Halden (story.md, "Воспоминания"): the Keeper's model, not Tavi's.
  bodies: ['keeper'],
  body: run => run.part === 'terrace' ? 'keeper' : null,
  foes: { orrin: 1 },
  heroPose(run, at, mix, hero) {
    if (run.part !== 'terrace') return null;
    if (run.story.n === 4) return { adult: true, weapon: 'sword' };
    if (run.story.n !== 3) return null;
    spark?.hold(hero);
    return sparkPose(run, mix);
  },
  // The eye of the lesson: low over Halden's right shoulder, Orrin's face and sword in the middle.
  shot(run, rig, at, real, calm) {
    if (run.part === 'terrace' && run.story.n === 4) return cageShot(run, rig);
    const shot = rig.shot;
    const orrin = run.part === 'terrace' && run.enemies.find(e => e.type === 'orrin');
    if (!orrin) {
      if (shot.memory) { shot.on = 0; shot.free = false; shot.memory = false; }
      return;
    }
    if (run.story.n === 3) return sparkShot(run, rig, at, orrin, real, calm);
    const h = run.hero, dx = orrin.x - h.x, dz = orrin.z - h.z, d = Math.hypot(dx, dz) || 1;
    let fx = dx / d, fz = dz / d;
    // Memory 2: once the hand has been still about a second, the eye turns slowly round Halden (over about 1.5 s, eased)
    // until the gate stands behind Orrin, never more than 60 degrees from the line to Orrin. It holds that turn while
    // the hand moves (it never turns against the hand) and lets it go only by turning further when still again.
    if (run.story?.n === 2 && run.story.phase !== 'none') {
      const dt = Math.min(.1, real || 0), moved = rest.x === null ? 0 : Math.hypot(h.x - rest.x, h.z - rest.z);
      rest.x = h.x; rest.z = h.z;
      rest.still = moved > .002 || h.air > 0 ? 0 : rest.still + dt;
      if (run.tick - (run.story.at ?? run.tick) < 2) rest.turn = 0;
      if (rest.still > 1) {
        const g = wintersFrame().gate;
        let want = Math.atan2(g.x - orrin.x, g.z - orrin.z) - Math.atan2(fx, fz);
        want = Math.max(-1.05, Math.min(1.05, Math.atan2(Math.sin(want), Math.cos(want))));
        rest.turn += (want - rest.turn) * Math.min(1, dt * 2.2);
      }
      if (rest.turn) {
        const c = Math.cos(rest.turn), s = Math.sin(rest.turn), tx = fx * c + fz * s, tz = -fx * s + fz * c;
        fx = tx; fz = tz;
      }
    }
    // The first two seconds: high behind Halden, down past Orrin to the island far below with its four fires, the two
    // of them in the picture from its first frame (the island alone over the balustrade hid who stood here); then
    // the eye comes down to his shoulder.
    const age = run.tick - (run.story.at ?? run.tick);
    if (age < 120) {
      const tall = typeof innerWidth === 'number' && innerHeight > innerWidth, behind = tall ? 6.5 : 4.5;
      shot.at.set(h.x - TOWARD.x * behind, at.y + 4.2, h.z - TOWARD.z * behind);
      shot.to.set(TERRACE.x + TOWARD.x * 48, TERRACE.y - 12, TERRACE.z + TOWARD.z * 48);
      shot.lens = 44; shot.on = 1; shot.free = true; shot.memory = true;
      return;
    }
    // Upright screens (a phone held tall) see less to the sides: the eye comes in behind him, further back and higher,
    // with a longer lens (as the shore's spark film does), so both men stand whole in the picture and neither is so
    // near the eye that he draws faded.
    const upright = rig.camera ? rig.camera.aspect < 1 : typeof innerWidth === 'number' && innerHeight > innerWidth;
    const side = upright ? 1.45 : 2.3, back = upright ? 5.2 : 2.9, up = upright ? 2.5 : 1.6;
    eyeAt.set(at.x - fx * back - fz * side, at.y + up, at.z - fz * back + fx * side);
    const ahead = upright ? 1.5 : .9;
    lookAt.set(orrin.x - fx * ahead, at.y + (upright ? .95 : 1.3), orrin.z - fz * ahead);
    // Memory 2, while the old woman waits in the gate: the eye goes over whichever shoulder keeps Orrin out of the
    // line to the gate, and looks a third of the way toward it, so she stands free in the picture.
    const s2 = run.story?.n === 2 ? run.story : null;
    if (s2 && (s2.phase === 'talk' || s2.phase === 'gone') && s2.gate === 'open') {
      const g = wintersFrame().gate;
      const apart = sign => {
        const ex = at.x - fx * back - fz * side * sign, ez = at.z - fz * back + fx * side * sign;
        const a = Math.atan2(orrin.x - ex, orrin.z - ez) - Math.atan2(g.x - ex, g.z - ez);
        return Math.abs(Math.atan2(Math.sin(a), Math.cos(a)));
      };
      if (apart(-1) > apart(1)) eyeAt.set(at.x - fx * back + fz * side, at.y + up, at.z - fz * back - fx * side);
      lookAt.lerp(v.set(g.x, at.y + 1.2, g.z), .35);
    }
    // Memory 2's eye stays over the terrace: with Halden at the balustrade it would stand outside, past the wall, the
    // rail filling the picture. It comes in toward him until inside, and rises a little (he must stay in the picture).
    if (s2) {
      // (Never into his own face: it keeps at least half its way back, and he near the rail, the eye may stand at it.)
      const inside = Math.max(TERRACE.r, Math.hypot(at.x - TERRACE.x, at.z - TERRACE.z) + .6), ox = eyeAt.x - at.x, oz = eyeAt.z - at.z;
      let lo = 0, hi = 1;
      if (Math.hypot(eyeAt.x - TERRACE.x, eyeAt.z - TERRACE.z) > inside) {
        for (let i = 0; i < 12; i++) {
          const m = (lo + hi) / 2;
          if (Math.hypot(at.x + ox * m - TERRACE.x, at.z + oz * m - TERRACE.z) > inside) hi = m; else lo = m;
        }
        lo = Math.max(.55, lo);
        eyeAt.set(at.x + ox * lo, eyeAt.y + (1 - lo) * .8, at.z + oz * lo);
      }
    }
    const lens = upright ? 50 : 42;
    if (s2) keepInFrame(at, rig.camera?.aspect ?? (typeof innerWidth === 'number' ? innerWidth / innerHeight : 16 / 9), lens);
    const k = shot.memory && !calm ? Math.min(1, (real || 0) * 5) : 1;
    shot.at.lerp(eyeAt, k);
    shot.to.lerp(lookAt, k);
    shot.lens = lens;
    // The walk follows the eye shown: forward is where this eye looks (main.js moves by rig.yaw).
    rig.yaw = Math.atan2(shot.to.x - shot.at.x, shot.to.z - shot.at.z);
    shot.on = 1;
    shot.free = true;
    shot.memory = true;
  },
  hour: run => run.part === 'terrace' ? MEMORY_HOURS[run.story.n] ?? MEMORY : null,
  past: run => run.part === 'terrace',
  // Memory 2's warm sources: the open gate's gold, then the four bowls (winters.js); none in memory 1.
  lights: run => run.part === 'terrace' && run.story.n === 3 ? spark?.lights() ?? [] : winterLights?.(run) ?? [],
  build({ toon, renderer }, files = {}) {
    const group = new THREE.Group(), cage = buildCage(toon);
    // The temple whole, as it was: a floor of rings and joints round a gold inlaid sun, a balustrade on round
    // balusters, six whole columns carrying a ring of lintel, and the hall's wall behind Orrin.
    const floorStone = toon({ key: 'terrace-floor', albedo: /* glsl */`
vec2 q = vAt.xz - vec2(${TERRACE.x.toFixed(1)}, ${TERRACE.z.toFixed(1)});
float r = length(q), a = atan(q.y, q.x), ring = floor(r / 1.5), slab = floor(a / 6.2832 * (8. + ring * 6.));
float k = fract(sin(dot(vec2(ring, slab), vec2(12.9898, 78.233))) * 43758.5453);
float joint = step(.94, fract(r / 1.5)) + step(.96, fract(a / 6.2832 * (8. + ring * 6.)));
vec3 c = vec3(.60, .53, .44) * (.86 + .16 * k) * (1. - .22 * min(1., joint));
// The sun at the centre: a disc and rays of gold set in the stone.
float sun = smoothstep(1.25, 1.15, r) * (1. - smoothstep(.9, .8, r)) + step(r, .5) + step(1.4, r) * step(r, 3.2) * step(.82, abs(cos(a * 6.)));
diffuseColor.rgb = mix(c, vec3(.74, .50, .20), clamp(sun, 0., 1.) * .7);` });
    const stone = toon({ key: 'terrace-stone', albedo: 'diffuseColor.rgb = vec3(.62, .55, .46) * (.88 + .14 * vnoise(vAt.xz * 2. + vAt.y * 1.3));' });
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
    const W = 12, H = 28, cloak = new THREE.PlaneGeometry(1.8, 1, W, H), p = cloak.attributes.position, hem = [];
    for (let i = 0; i < p.count; i++) {
      const u = p.getX(i) / 1.25 + .5, t = p.getY(i) + .5, fold = Math.sin(u * 15.7) * .05 * (1 - Math.abs(t - .5) * 1.4);
      let y, r;
      if (t < .36) { y = 1.32 - (.36 - t) / .36 * 1.1; r = -.26 - (.36 - t) * .12; }
      else if (t > .5) { y = 1.32 - (t - .5) / .5 * 1.9; r = .26 + (t - .5) * .25; }
      else { const a = (t - .36) / .14 * Math.PI; y = 1.32 + Math.sin(a) * .1; r = -Math.cos(a) * .26; }
      p.setXYZ(i, (u - .5) * 1.8 * (1 + (1 - Math.abs(t - .5)) * .08), y, r + fold);
      hem.push(t, u);
    }
    cloak.computeVertexNormals();
    cloak.setAttribute('aHem', new THREE.Float32BufferAttribute(hem, 2));
    // The Keeper's red with its gold zigzag at the hem, as Tavi will wear it: whoever knows it, knows it.
    const cape = new THREE.Mesh(cloak, toon({ key: 'terrace-cloak', side: THREE.DoubleSide, ash: false,
      vertexHead: 'attribute vec2 aHem;\n', vertex: 'vHem = aHem;\n', head: 'varying vec2 vHem;\n',
      albedo: `diffuseColor.rgb = vec3(.62, .07, .06) * (.8 + .35 * vnoise(vAt.xy * 6.));
float zig = abs(fract(vHem.y * 9.) - .5) * .06;
float band = max(step(abs(vHem.x - .03 - zig), .012), step(abs(vHem.x - .97 + zig), .012));
diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.95, .66, .2), band);` }));
    const a = -Math.PI / 2 + .45, rr = TERRACE.r + .35;
    cape.position.set(Math.cos(a) * rr, 0, Math.sin(a) * rr);
    cape.rotation.y = Math.atan2(Math.cos(a), Math.sin(a));
    cape.castShadow = true;
    cloth.push(cape);
    group.add(...cloth);
    group.position.set(TERRACE.x, TERRACE.y, TERRACE.z);
    // Its far side, the columns and the cloak, toward the island.
    group.rotation.y = Math.atan2(-TOWARD.x, -TOWARD.z);
    // Orrin's bread, in his open hand once the lesson is learned: "Eat something."
    const bread = new THREE.Mesh(new THREE.CapsuleGeometry(.07, .14, 4, 8).rotateZ(Math.PI / 2), toon({ key: 'terrace-bread', albedo: 'diffuseColor.rgb = mix(vec3(.55, .32, .12), vec3(.86, .62, .32), smoothstep(.0, .06, vAt.y - floor(vAt.y)) * vnoise(vAt.xz * 40.));' }));
    bread.visible = false;
    bread.castShadow = true;
    // The world as it was, seen from the memory: the four fires of the isle burning, columns of gold over their places.
    const fires = new THREE.InstancedMesh(new THREE.CylinderGeometry(1.4, 3.2, 70, 10, 1, true).translate(0, 35, 0), new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
      vertexShader: 'varying float vUp; void main() { vUp = position.y / 70.; gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.); }',
      fragmentShader: 'varying float vUp; void main() { gl_FragColor = vec4(vec3(2.2, 1.3, .4) * (1. - vUp) * (1. - vUp) * .55, 1.); }'
    }), 4);
    const at = new THREE.Matrix4();
    [[-45.6, 46, -35.9], [-156, 14, -230], [156, 18, -230], [0, 4, -395]].forEach(([x, y, z], i) => fires.setMatrixAt(i, at.makeTranslation(x, y, z)));
    fires.frustumCulled = false;
    fires.visible = false;
    const winter = buildWinters({ toon, renderer, keeper: files.keeper, stone, baluster });
    winterLights = winter.lights;
    const gift = spark = buildSpark();
    // Memory 2 has its own balustrade, with a gap at its gate.
    // and the red cloak is not hung over it: it would stand in the gate (and red is the hero's alone there).
    const whole = [rail, base, balusters, ...cloth];
    return {
      group: new THREE.Group().add(group, bread, fires, winter.group, gift.group, cage.group),
      event(e, run) { winter.event(e, run); },
      update(run, frame) {
        winter.update(run, frame);
        gift.update(run, frame);
        for (const o of whole) o.visible = !winter.on;
        cage.update(run.part === 'terrace' ? run.story : null);
        group.visible = !cage.group.visible;
        fires.visible = run.part === 'terrace' && group.visible;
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
