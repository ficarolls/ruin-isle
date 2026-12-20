// Birds, butterflies and fish: the meadow's life. Picture and sound only: nothing here reads or writes the rules,
// so a run with life and one without go step for step the same. One instanced mesh for all of it, without
// shadows (a draw costs a phone far more than its pixels); the water drops go through the shared particles.
import * as THREE from 'three';
import { PATH, pathDistance } from '../../../levels/meadow/land.js';
import { COLLIDERS, PLACES, ground, height, land } from './land.js';
import { makeRandom } from './grass.js';

const FLOCKS = 4, BIRDS = 6, BUTTERFLIES = 20, FISH = 2;
const NEAR = 6, LAND_AWAY = 10, STARTLE = { dash: 9, swing: 8 };
const SEA = 0, DROP = [.68, .91, 1.17];

// ---------------------------------------------------------------- where things may be (pure, tested in Node)
const smooth = t => t * t * (3 - 2 * t);

/** Spots on the path's grassy verge where a flock may sit: the grass there is short enough to show them, the ground
 *  gentle, and stones, trees and bushes are clear. */
export function landingSites(grassAt, random, most = 28) {
  const sites = [], solids = [...COLLIDERS.filter(c => !c.box), ...(PLACES.bushes ?? [])];
  for (let tries = 0; tries < 1500 && sites.length < most; tries++) {
    // A point beside the path, either side of it.
    const i = 1 + Math.floor(random() * (PATH.length - 1)), t = random(), side = (random() < .5 ? -1 : 1) * (.9 + random() * 1.5);
    const [ax, az] = PATH[i - 1], [bx, bz] = PATH[i], l = Math.hypot(bx - ax, bz - az);
    const x = ax + (bx - ax) * t - (bz - az) / l * side, z = az + (bz - az) * t + (bx - ax) / l * side, path = pathDistance(x, z);
    if (z < 9 || z > 97) continue;
    const cover = grassAt(x, z);
    if (path < .9 || path > 2.5 || cover < .15 || cover > .8 || land(x, z) > -2.5) continue;
    const y = height(x, z);
    if (Math.abs(height(x + 1.5, z) - y) > .45 || Math.abs(height(x, z + 1.5) - y) > .45) continue;
    if (solids.some(c => Math.hypot(x - c.x, z - c.z) < c.r + 2.2)) continue;
    if (sites.some(s => Math.hypot(x - s.x, z - s.z) < 5)) continue;
    sites.push({ x, z });
  }
  return sites;
}

/** Water near the west and south shores, where a fish may jump; never the east coast between z 36 and 56. */
export function fishSpots() {
  const spots = [];
  for (let z = 6; z <= 112; z += 2) for (let x = -42; x <= 42; x += 2) {
    if (x > -4 && z < 93) continue;                        // west, or south of the start
    if (x > 0 && z > 36 && z < 56) continue;
    if (height(x, z) > -.7) continue;
    let shore = false;
    for (let a = 0; a < 12 && !shore; a++) {
      const r = 5 + (a % 3) * 2.5, b = a / 12 * 6.283;
      shore = height(x + Math.cos(b) * r, z + Math.sin(b) * r) > 1;
    }
    if (shore) spots.push({ x, z });
  }
  return spots;
}

/** A new place for a flock: at least `away` m from the hero, not where it sat, nearer ones first. */
export function pickSite(sites, hero, from, random, away = LAND_AWAY + 6) {
  const fine = sites.filter(s => Math.hypot(s.x - hero.x, s.z - hero.z) >= away && Math.hypot(s.x - from.x, s.z - from.z) > 8);
  if (!fine.length) return sites.reduce((a, b) => Math.hypot(b.x - hero.x, b.z - hero.z) > Math.hypot(a.x - hero.x, a.z - hero.z) ? b : a);
  fine.sort((a, b) => Math.hypot(a.x - from.x, a.z - from.z) - Math.hypot(b.x - from.x, b.z - from.z));
  return fine[Math.floor(random() * Math.min(5, fine.length))];
}

// ---------------------------------------------------------------- shapes
function shape(parts) {
  const positions = [], wing = [], tone = [];
  for (const [w, t, ...points] of parts) for (const p of points) { positions.push(...p); wing.push(w); tone.push(t); }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('wing', new THREE.Float32BufferAttribute(wing, 1));
  geometry.setAttribute('tone', new THREE.Float32BufferAttribute(tone, 1));
  geometry.computeVertexNormals();
  return geometry;
}
const mirror = tris => tris.flatMap(([w, t, ...p]) => [[w, t, ...p], [w, t, ...p.map(([x, y, z]) => [-x, y, z]).reverse()]]);

// A small bird, beak along +z: a body of eight faces, two wings and a fan tail.
const BIRD = shape([
  ...mirror([
    [0, 0, [0, .06, .15], [.05, .045, .02], [0, .1, .03]], [0, 1, [0, .06, .15], [0, .005, .02], [.05, .045, .02]],
    [0, 0, [0, .1, .03], [.05, .045, .02], [0, .06, -.11]], [0, 1, [.05, .045, .02], [0, .005, .02], [0, .06, -.11]],
    [0, .6, [0, .06, .15], [.012, .055, .19], [0, .07, .15]],
    [1, .3, [.04, .065, .06], [.15, .066, .05], [.25, .066, -.02]], [1, .3, [.04, .065, .06], [.25, .066, -.02], [.035, .066, -.05]]
  ]),
  [0, .3, [0, .06, -.09], [-.06, .055, -.21], [.06, .055, -.21]], [0, .3, [0, .06, -.09], [.06, .055, -.21], [-.06, .055, -.21]]
]);
// A butterfly: a thin body, a forewing and a hindwing each side.
const BUTTERFLY = shape([
  ...mirror([
    [1, 1, [.006, 0, .02], [.1, 0, .075], [.115, 0, -.005]], [1, 1, [.006, 0, .02], [.115, 0, -.005], [.006, 0, -.012]],
    [1, .8, [.006, 0, -.008], [.085, 0, -.02], [.05, 0, -.085]],
    [0, 0, [0, .008, .035], [.006, 0, 0], [0, .008, -.05]]
  ])
]);
// A fish, nose along +z: a long diamond and a forked tail.
const FISH_SHAPE = shape([
  ...mirror([
    [0, 0, [0, 0, .24], [.035, 0, .02], [0, .055, .02]], [0, 1, [0, 0, .24], [0, -.045, .02], [.035, 0, .02]],
    [0, 0, [0, .055, .02], [.035, 0, .02], [0, .01, -.15]], [0, 1, [.035, 0, .02], [0, -.045, .02], [0, .01, -.15]]
  ]),
  [1, .5, [0, .01, -.13], [0, .075, -.26], [0, -.05, -.25]]
]);

const FLAP = /* glsl */`
attribute float wing; attribute float tone; attribute float part; attribute vec4 aFly; attribute float aKind; varying float vTone; varying float vPart;`;
// A vertex of another kind's shape folds to nothing; birds and butterflies flap, birds fold, fish wag their tails.
const BODY_VERTEX = /* glsl */`
vTone = tone; vPart = part;
transformed *= step(abs(part - aKind), .1);
float flap = aFly.y * sin(uTime * aFly.x + aFly.z) + aFly.y * .35;
float reach = abs(transformed.x) * wing;
transformed.x = mix(transformed.x, sign(transformed.x) * reach * cos(flap), wing);
transformed.y += reach * sin(flap);
// Folded (aFly.w = 1): each wing lies back along the body.
transformed.x = mix(transformed.x, sign(transformed.x) * (.045 + reach * .08), aFly.w * wing);
transformed.z -= reach * .75 * aFly.w * wing;
transformed.y += reach * .06 * aFly.w * wing;
transformed.x += sin(uTime * 26. + aFly.z) * .05 * max(0., -transformed.z) * step(1.5, part);`;
const BODY_ALBEDO = /* glsl */`
if (vPart < .5) {
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.86, .78, .64), step(.9, vTone));
  diffuseColor.rgb *= 1. - .45 * step(.25, vTone) * step(vTone, .35);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.95, .72, .25), step(.55, vTone) * step(vTone, .65));
} else if (vPart < 1.5) {
  diffuseColor.rgb *= mix(.35, 1., vTone); n = normalize(n * .5 + vec3(0., 1., 0.));
} else diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.92, .90, .82), vTone * .7);
`;

/** One mesh, one material, one draw for every kind: each kind has its own run of instances. */
function makeBody(kit, kinds) {
  const geometry = new THREE.BufferGeometry(), names = ['position', 'normal', 'wing', 'tone'], data = { part: [] };
  for (const name of names) data[name] = [];
  kinds.forEach(({ shape }, part) => {
    for (const name of names) data[name].push(...shape.attributes[name].array);
    data.part.push(...new Array(shape.attributes.position.count).fill(part));
  });
  for (const [name, list] of Object.entries(data)) geometry.setAttribute(name, new THREE.Float32BufferAttribute(list, name === 'position' || name === 'normal' ? 3 : 1));
  const most = kinds.reduce((sum, kind) => sum + kind.most, 0), kind = new Float32Array(most);
  let at = 0;
  const runs = kinds.map(({ most: n }, part) => { kind.fill(part, at, at + n); const run = { at, most: n }; at += n; return run; });
  const fly = new THREE.InstancedBufferAttribute(new Float32Array(most * 4), 4).setUsage(THREE.DynamicDrawUsage);
  geometry.setAttribute('aFly', fly);
  geometry.setAttribute('aKind', new THREE.InstancedBufferAttribute(kind, 1));
  const material = kit.toon({ key: 'life', side: THREE.DoubleSide, vertexHead: FLAP, vertex: BODY_VERTEX, albedo: BODY_ALBEDO });
  const compile = material.onBeforeCompile;
  material.onBeforeCompile = shader => { compile(shader); shader.fragmentShader = 'varying float vTone; varying float vPart;\n' + shader.fragmentShader; };
  const mesh = new THREE.InstancedMesh(geometry, material, most);
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  mesh.frustumCulled = false;                        // they move every frame; three's sphere would be stale
  mesh.castShadow = false;
  mesh.receiveShadow = true;
  mesh.name = 'life';
  return { mesh, fly, runs };
}

// ---------------------------------------------------------------- the module
export function makeLife(kit, grassAt, flowers) {
  const random = makeRandom(0x5eed1a7e);
  const group = new THREE.Group();
  const body = makeBody(kit, [{ shape: BIRD, most: FLOCKS * BIRDS }, { shape: BUTTERFLY, most: BUTTERFLIES }, { shape: FISH_SHAPE, most: FISH }]);
  const [birdsAt, fliesAt, fishAt] = body.runs.map(run => run.at), { mesh, fly: beat } = body;
  group.add(mesh);
  const hide = new THREE.Matrix4().makeScale(0, 0, 0);

  const sites = landingSites(grassAt, random);
  const spots = fishSpots();
  const start = PLACES.start;
  const home = sites.filter(s => Math.hypot(s.x - start.x, s.z - start.z) > 14).sort((a, b) => b.z - a.z);
  // Four flocks spread along the path, from the start towards the ruin.
  const first = Array.from({ length: FLOCKS }, (_, i) => home[Math.floor((i + .5) / FLOCKS * home.length)] ?? sites[i]);
  const tints = [[.46, .34, .25], [.40, .33, .28], [.52, .40, .28], [.36, .31, .28]];
  const flocks = first.map((site, f) => ({
    first: site, site, state: 'sit', t: 0, T: 1, startled: false, from: new THREE.Vector3(), path: [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()],
    birds: Array.from({ length: BIRDS }, (_, i) => ({
      p: new THREE.Vector3(), v: new THREE.Vector3(), ox: 0, oz: 0, yaw: random() * 6.283, pitch: 0, hop: random() * 2, hopT: 1, hx: 0, hz: 0,
      k: 2.6 + random() * 2.2, wob: random() * 6.283, rate: 24 + random() * 8, amp: 0, color: tints[(f + i) % 4].map(c => c * (.9 + random() * .2))
    }))
  }));
  const color = new THREE.Color();
  flocks.forEach((flock, f) => flock.birds.forEach((b, i) => mesh.setColorAt(birdsAt + f * BIRDS + i, color.setRGB(...b.color))));

  // Butterflies: a few homes over the flowers that can be seen from the path, two or three to each.
  const sample = (flowers.userData.sample ?? []).filter(p => pathDistance(p.x, p.z) < 14 && p.z > 6);
  const homes = [];
  for (let tries = 0; tries < 200 && homes.length < 8 && sample.length; tries++) {
    const p = sample[Math.floor(random() * sample.length)];
    if (!homes.some(h => Math.hypot(h.x - p.x, h.z - p.z) < 7)) homes.push(p);
  }
  const wings = [[.98, .82, .30], [.97, .55, .16], [.94, .93, .86], [.52, .62, .95], [.90, .72, .78]];
  const butterflies = Array.from({ length: BUTTERFLIES }, (_, i) => {
    const h = homes[i % Math.max(1, homes.length)] ?? { x: 0, z: 40 };
    return { hx: h.x + (random() - .5) * 2, hz: h.z + (random() - .5) * 2, f: [.35 + random() * .4, .8 + random() * .7, .5 + random() * .5], q: [random() * 6.3, random() * 6.3, random() * 6.3],
      off: new THREE.Vector3(), v: new THREE.Vector3(), p: new THREE.Vector3(), yaw: 0, rate: 15 + random() * 5, phase: random() * 6.283 };
  });
  butterflies.forEach((b, i) => mesh.setColorAt(fliesAt + i, color.setRGB(...wings[i % wings.length])));
  for (let i = 0; i < FISH; i++) mesh.setColorAt(fishAt + i, color.setHex(0x8fa3ad));
  const fish = Array.from({ length: FISH }, (_, i) => ({ wait: 0, t: 0, T: 1, on: false, x: 0, z: 0, dx: 0, dz: 1, high: 1, far: 2, sprayed: false, splashed: false, id: i }));

  let clock = 0, lastTime = 0, count = { birds: FLOCKS, flies: BUTTERFLIES, fish: FISH };
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(0, 0, 0, 'YXZ'), s = new THREE.Vector3(), at = new THREE.Vector3();
  const cues = [];

  // A bird's own spot near its flock's site, on the same short verge grass as the site (a few tries, then close in).
  function perch(b, site) {
    for (let i = 0; i < 8; i++) {
      const a = random() * 6.283, r = (.3 + Math.sqrt(random()) * 1.2) * (i < 6 ? 1 : .4), x = Math.cos(a) * r, z = Math.sin(a) * r;
      const cover = grassAt(site.x + x, site.z + z);
      if (cover >= .15 && cover <= .8 || i === 7) { b.ox = x; b.oz = z; return; }
    }
  }
  function sit(flock, site) {
    flock.site = site; flock.state = 'sit'; flock.startled = false;
    for (const b of flock.birds) {
      perch(b, site);
      b.hx = b.ox; b.hz = b.oz; b.hopT = 1; b.amp = 0; b.pitch = 0;
    }
  }
  function settle(flock) {
    for (const b of flock.birds) { b.p.set(flock.site.x + b.ox, ground(flock.site.x + b.ox, flock.site.z + b.oz), flock.site.z + b.oz); b.v.set(0, 0, 0); }
  }
  function course(flock, from, to, hero) {
    const [p0, p1, p2, p3] = flock.path;
    p0.copy(from);
    let ax = from.x - hero.x, az = from.z - hero.z;
    const l = Math.hypot(ax, az) || 1;
    ax /= l; az /= l;
    const y = ground(to.x, to.z), dx = to.x - from.x, dz = to.z - from.z, d = Math.hypot(dx, dz) || 1;
    p1.set(from.x + ax * 7, from.y + 5 + random() * 2, from.z + az * 7);
    p2.set(to.x - dx / d * 9 + (random() - .5) * 8, y + 6 + random() * 2, to.z - dz / d * 9 + (random() - .5) * 8);
    p3.set(to.x, y, to.z);
    flock.t = 0;
    flock.T = Math.max(4.5, (d + 20) / 7);
    flock.target = to;
  }
  function takeOff(flock, hero) {
    const to = pickSite(sites, hero, flock.site, random);
    at.set(flock.site.x, ground(flock.site.x, flock.site.z), flock.site.z);
    course(flock, at, to, hero);
    flock.state = 'fly'; flock.startled = false;
    for (const b of flock.birds) { b.v.set(0, 2 + random() * 2, 0); b.hx = (random() - .5) * 2.4; b.hz = (random() - .5) * 2.4; }
    cues.push({ type: 'birds', x: flock.site.x, z: flock.site.z });
  }
  const bez = (t, out, [a, b, c, d]) => {
    const u = 1 - t;
    return out.set(0, 0, 0).addScaledVector(a, u * u * u).addScaledVector(b, 3 * u * u * t).addScaledVector(c, 3 * u * t * t).addScaledVector(d, t * t * t);
  };

  function fly(flock, dt, hero) {
    flock.t += dt;
    const k = Math.min(1, flock.t / flock.T);
    // Late in the flight and until the last bird is down, the place below must stay free of the hero (each bird
    // sits up to 1.5 m off the site); else the flock goes on to another.
    if (k > .6 && Math.hypot(flock.target.x - hero.x, flock.target.z - hero.z) < LAND_AWAY + 1.6) {
      const lead = flock.birds[0].p;
      flock.landing = false;
      course(flock, at.copy(lead), pickSite(sites, hero, flock.target, random), hero);
      return;
    }
    // Up at once, slowing down to land.
    const u = k * (2 - k), spread = Math.sin(Math.PI * Math.min(1, k * 1.2)) * 1.8;
    const centre = bez(u, s, flock.path);
    let down = 0;
    for (const b of flock.birds) {
      const goal = at.set(centre.x + b.hx * spread + Math.sin(clock * 1.7 + b.wob) * .4 * spread, centre.y + Math.sin(clock * 2.3 + b.wob) * .3 * spread, centre.z + b.hz * spread);
      if (k === 1) goal.set(flock.target.x + b.ox, ground(flock.target.x + b.ox, flock.target.z + b.oz), flock.target.z + b.oz);
      const lx = b.p.x, ly = b.p.y, lz = b.p.z, pull = 1 - Math.exp(-(k === 1 ? 6 : b.k) * dt);
      b.p.lerp(goal, pull);
      b.v.set(b.p.x - lx, b.p.y - ly, b.p.z - lz).divideScalar(Math.max(dt, 1e-4));
      const speed = Math.hypot(b.v.x, b.v.z);
      if (speed > .3) b.yaw = Math.atan2(b.v.x, b.v.z);
      b.pitch = THREE.MathUtils.clamp(-Math.atan2(b.v.y, Math.max(speed, .5)), -.7, .7);
      // Hard flapping to climb, a glide on the way down, wings folding as the feet touch.
      const target = k === 1 ? .15 : b.v.y < -.6 ? .36 : 1;
      b.amp += (target - b.amp) * Math.min(1, dt * 4);
      if (b.p.distanceTo(goal) < .04 && k === 1) down++;
    }
    if (k === 1) {
      // Choose each bird's spot on arrival; then all sit.
      if (!flock.landing) {
        flock.landing = true;
        for (const b of flock.birds) perch(b, flock.target);
      } else if (down === flock.birds.length || flock.t > flock.T + 3) {
        flock.landing = false;
        const offsets = flock.birds.map(b => [b.ox, b.oz]);
        sit(flock, flock.target);
        flock.birds.forEach((b, i) => { [b.ox, b.oz] = offsets[i]; b.hx = b.ox; b.hz = b.oz; });
        settle(flock);
      }
    }
  }

  function peck(flock, dt) {
    for (const b of flock.birds) {
      b.amp += (0 - b.amp) * Math.min(1, dt * 6);
      b.hop -= dt;
      if (b.hopT < 1) {
        b.hopT = Math.min(1, b.hopT + dt / .22);
        const t = smooth(b.hopT), x = b.hx + (b.ox - b.hx) * t, z = b.hz + (b.oz - b.hz) * t;
        b.p.set(flock.site.x + x, ground(flock.site.x + x, flock.site.z + z) + Math.sin(Math.PI * b.hopT) * .09, flock.site.z + z);
      } else if (b.hop < 0) {
        b.hop = .6 + random() * 2.2;
        if (random() < .55) {
          b.hx = b.ox; b.hz = b.oz;
          perch(b, flock.site);
          b.yaw = Math.atan2(b.ox - b.hx, b.oz - b.hz);
          b.hopT = 0;
        } else b.yaw += (random() - .5) * 2.2;
      }
      // Heads down now and then: the whole little body tips.
      b.pitch = b.hopT === 1 && Math.sin(clock * 1.3 + b.wob * 3) > .6 ? .45 : 0;
    }
  }

  function spray(x, z, n, big) {
    for (let i = 0; i < n; i++) {
      const a = random() * 6.283, sp = (big ? 1.2 : .6) + random() * 1.4;
      kit.effects.bits.add('dust', x, SEA + .1, z, { vx: Math.cos(a) * sp, vy: (big ? 2.6 : 1.6) + random() * 2.6, vz: Math.sin(a) * sp,
        size: .06 + random() * .1, grow: .25, life: .45 + random() * .35, color: DROP, fall: 11 });
    }
  }
  // A jump in the camera's view when the hero is near water, else one near the hero, else anywhere; its whole arc over water.
  const frustum = new THREE.Frustum(), view = new THREE.Matrix4(), probe = new THREE.Vector3();
  const wet = (x, z) => height(x, z) < -.5;
  function leap(f, hero, camera) {
    view.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    frustum.setFromProjectionMatrix(view);
    const near = spots.filter(p => { const d = Math.hypot(p.x - hero.x, p.z - hero.z); return d > 7 && d < 35; });
    const seen = near.filter(p => frustum.containsPoint(probe.set(p.x, SEA + .5, p.z)));
    const pool = seen.length ? seen : near.length ? near : spots;
    for (let i = 0; i < 12; i++) {
      const p = pool[Math.floor(random() * pool.length)], a = random() * 6.283, far = 1.4 + random();
      const x = p.x + (random() - .5) * 1.5, z = p.z + (random() - .5) * 1.5, dx = Math.cos(a), dz = Math.sin(a);
      if (!wet(x, z) || !wet(x + dx * far * .5, z + dz * far * .5) || !wet(x + dx * far, z + dz * far)) continue;
      Object.assign(f, { on: true, t: 0, T: .75 + random() * .3, x, z, dx, dz, far, high: .55 + random() * .45, sprayed: false, splashed: false, heard: near.length > 0 });
      return;
    }
    f.wait = 1;                                              // no fair arc this time: ask again in a second
  }

  function live(run, dt, hero, camera) {
    clock += dt;
    for (let f = 0; f < count.birds; f++) {
      const flock = flocks[f];
      if (flock.state === 'sit') {
        if (flock.startled || Math.hypot(flock.site.x - hero.x, flock.site.z - hero.z) < NEAR) takeOff(flock, hero);
        else peck(flock, dt);
      }
      if (flock.state === 'fly') fly(flock, dt, hero);
    }
    for (let i = 0; i < count.flies; i++) {
      const b = butterflies[i];
      const away = Math.hypot(b.p.x - hero.x, b.p.z - hero.z);
      if (away < 2.6 && hero.y < b.p.y + 1.5) {
        const k = (2.6 - away) * 16 * dt / Math.max(away, .3);
        b.v.x += (b.p.x - hero.x) * k; b.v.z += (b.p.z - hero.z) * k; b.v.y += 4 * dt;
      }
      // A slow spring home: they come back to the flowers in a few seconds.
      b.v.addScaledVector(b.off, -.9 * dt).multiplyScalar(Math.exp(-1.3 * dt));
      b.off.addScaledVector(b.v, dt);
      b.off.y = Math.max(-.2, Math.min(3, b.off.y));
    }
    for (let i = 0; i < count.fish; i++) {
      const f = fish[i];
      if (!f.on) {
        f.wait -= dt;
        if (f.wait <= 0) leap(f, hero, camera);
        continue;
      }
      f.t += dt;
      const k = f.t / f.T;
      if (!f.sprayed && k > .12) { f.sprayed = true; spray(f.x, f.z, 6, false); }
      if (!f.splashed && k > .88) {
        f.splashed = true;
        const x = f.x + f.dx * f.far * .88, z = f.z + f.dz * f.far * .88;
        spray(x, z, 12, true);
        if (f.heard) cues.push({ type: 'splash', x, z });
      }
      if (k >= 1) { f.on = false; f.wait = 15 + random() * 25; }
    }
  }

  function draw() {
    // What the quality tier leaves out, and fish under water, fold to nothing in the same draw.
    for (let f = 0; f < FLOCKS; f++) flocks[f].birds.forEach((b, i) => {
      const n = birdsAt + f * BIRDS + i;
      if (f >= count.birds) { mesh.setMatrixAt(n, hide); return; }
      e.set(b.pitch, b.yaw, 0);
      mesh.setMatrixAt(n, m.compose(b.p, q.setFromEuler(e), s.setScalar(1.7)));
      beat.setXYZW(n, b.rate, b.amp * .9, b.wob * 7, Math.max(0, 1 - b.amp * 3));
    });
    for (let i = 0; i < BUTTERFLIES; i++) {
      if (i >= count.flies) { mesh.setMatrixAt(fliesAt + i, hide); continue; }
      const b = butterflies[i], { f, q: ph } = b, t = clock;
      const x = b.hx + Math.sin(t * f[0] + ph[0]) * 1.3 + Math.sin(t * f[1] * 1.7 + ph[1]) * .45 + b.off.x;
      const z = b.hz + Math.cos(t * f[0] * .9 + ph[0]) * 1.3 + Math.cos(t * f[1] * 1.3 + ph[2]) * .45 + b.off.z;
      const y = ground(x, z) + 1.05 + Math.sin(t * f[2] + ph[1]) * .3 + Math.sin(t * 6.5 + ph[2]) * .06 + b.off.y;
      const dx = x - b.p.x, dz = z - b.p.z;
      if (dx * dx + dz * dz > 1e-6) b.yaw = Math.atan2(dx, dz);
      b.p.set(x, y, z);
      e.set(Math.sin(t * 6.5 + ph[2]) * .25, b.yaw, 0);
      mesh.setMatrixAt(fliesAt + i, m.compose(b.p, q.setFromEuler(e), s.setScalar(1.9)));
      beat.setXYZW(fliesAt + i, b.rate, 1.05, b.phase, 0);
    }
    for (let i = 0; i < FISH; i++) {
      const f = fish[i];
      if (i >= count.fish || !f.on) { mesh.setMatrixAt(fishAt + i, hide); continue; }
      const k = Math.min(1, f.t / f.T), y = SEA - .12 + 4 * f.high * k * (1 - k), slope = 4 * f.high * (1 - 2 * k) / f.far;
      at.set(f.x + f.dx * f.far * k, y, f.z + f.dz * f.far * k);
      e.set(-Math.atan(slope), Math.atan2(f.dx, f.dz), 0);
      mesh.setMatrixAt(fishAt + i, m.compose(at, q.setFromEuler(e), s.setScalar(1.6)));
      beat.setXYZW(fishAt + i, 0, 0, f.id * 2.1, 0);
    }
    mesh.instanceMatrix.needsUpdate = beat.needsUpdate = true;
  }

  return {
    group, sites, spots, flocks,
    reset(run, fresh) {
      for (const flock of flocks) flock.startled = false;
      cues.length = 0;
      if (!fresh) return;
      clock = 0;
      for (const flock of flocks) { flock.landing = false; sit(flock, flock.first); settle(flock); }
      for (const b of butterflies) { b.off.set(0, 0, 0); b.v.set(0, 0, 0); }
      for (const f of fish) { f.on = false; f.wait = 5 + random() * 15; }
      draw();
    },
    event(e, run) {
      const reach = STARTLE[e.type];
      if (!reach || !Number.isFinite(e.x)) return;
      for (let f = 0; f < count.birds; f++) {
        const flock = flocks[f];
        if (flock.state === 'sit' && Math.hypot(flock.site.x - e.x, flock.site.z - e.z) < reach) flock.startled = true;
      }
    },
    update(run, frame) {
      const { dt, time, tier, hero } = frame;
      const low = tier?.index === 0;
      count = { birds: low ? FLOCKS / 2 : FLOCKS, flies: low ? BUTTERFLIES / 2 : BUTTERFLIES, fish: low ? FISH / 2 : FISH };
      // Only a frame of the game moves life: the pictures that choose quality, the restore after them and the
      // lab's draw count all keep the view clock still, and no sound may come from them.
      const moved = dt > 0 && time !== lastTime;
      lastTime = time;
      if (moved && run.stepName !== 'end') {
        live(run, Math.min(dt, .1), hero, frame.camera);
        for (const cue of cues) kit.cue(cue);
      }
      cues.length = 0;
      draw();
    }
  };
}
