import * as THREE from 'three';
import { levelOf } from '../../../../../levels/index.js';
import { glowing } from '../../../../effects.js';
import { GUST, PLACES, ground } from './land.js';
import { makeRandom } from './grass.js';

const ease = (value, goal, rate, dt) => value + (goal - value) * (1 - Math.exp(-rate * dt));

/**
 * How much of a bush stays when the eye is near it: a bush right by the camera, or one that hides the hero from the eye,
 * thins to dust like the ruin pillars do, so it never fills the screen. `top` is the height of its crown; the sight line
 * aims at the hero's chest, so a low bush the camera looks over stays whole.
 */
export function bushVeil(eye, hero, bush) {
  const ey = eye.y ?? 0, top = bush.top ?? Infinity;
  const near = Math.hypot(bush.x - eye.x, bush.z - eye.z) - bush.r;
  // With the eye inside the crown even dust would veil the whole screen, so the bush goes.
  if (near < 2.2 && ey - top < 2.2) return near < .4 ? 0 : .2 + .1 * near / 2.2;
  const dx = hero.x - eye.x, dz = hero.z - eye.z, l2 = dx * dx + dz * dz || 1;
  const t = Math.min(1, Math.max(0, ((bush.x - eye.x) * dx + (bush.z - eye.z) * dz) / l2));
  const gap = Math.hypot(eye.x + dx * t - bush.x, eye.z + dz * t - bush.z);
  const sight = ey + ((hero.y ?? 0) + .9 - ey) * t;
  return gap < bush.r + .45 && t > .02 && t < .97 && sight < top ? .3 : 1;
}

export function seekerTarget(hero, chests, found, range) {
  let nearest, distance = range;
  for (const chest of chests) {
    if (found.includes(chest.name)) continue;
    const gap = Math.hypot(chest.x - hero.x, chest.z - hero.z);
    if (gap < distance) { nearest = chest; distance = gap; }
  }
  return nearest;
}

const HEARTS = 64, CHIME_TICKS = 4 * 60;

// The same painted sprays and rounded crown normals as the meadow's trees.
function leafTexture(random) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 256;
  const g = canvas.getContext('2d');
  for (let i = 0; i < 46; i++) {
    const a = random() * 6.283, r = Math.sqrt(random()) * 74;
    g.save();
    g.translate(128 + Math.cos(a) * r, 128 + Math.sin(a) * r);
    g.rotate(a + (random() - .5) * 1.5);
    const s = .55 + random() * .42, v = 120 + i * 2.6 | 0;
    g.scale(s, s);
    g.fillStyle = `rgb(${v},${v},${v})`;
    g.beginPath();
    g.moveTo(0, 0);
    g.bezierCurveTo(16, -20, 42, -16, 60, 0);
    g.bezierCurveTo(42, 16, 16, 18, 0, 0);
    g.fill();
    g.restore();
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.anisotropy = 4;
  return texture;
}

function bushCrown() {
  const at = [], normals = [], uv = [], tones = [], index = [];
  const random = makeRandom(16341);
  for (let i = 0; i < 84; i++) {
    const u = 1 - (i + .5) * 2 / 84, a = i * 2.39996 + random() * .35;
    const s = Math.sqrt(1 - u * u), r = .68 + .32 * Math.sqrt(random());
    const n = new THREE.Vector3(Math.cos(a) * s, u, Math.sin(a) * s);
    const width = .76 * (1 + .11 * Math.cos(a * 3));
    const p = new THREE.Vector3(n.x * width * r, .45 + n.y * .43 * r, n.z * width * r);
    const size = .29 + random() * .12, k = at.length / 3;
    const t = new THREE.Vector3(random() - .5, random() - .5, random() - .5).cross(n).normalize();
    const b = n.clone().add(new THREE.Vector3(random() - .5, random() - .5, random() - .5)).cross(t).normalize();
    const tone = random() * .999 + (u < -.3 ? 2 : u < .25 ? 1 : 0);
    for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      at.push(...p.clone().addScaledVector(t, x * size).addScaledVector(b, y * size));
      normals.push(...n);
      uv.push(x * .5 + .5, y * .5 + .5);
      tones.push(tone);
    }
    index.push(k, k + 1, k + 2, k, k + 2, k + 3);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(at, 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geometry.setAttribute('tone', new THREE.Float32BufferAttribute(tones, 1));
  geometry.setIndex(index);
  return geometry;
}

function stumpGeometry() {
  const random = makeRandom(824), sides = 9, at = [], index = [];
  const radii = Array.from({ length: sides }, () => .84 + random() * .32);
  const heights = Array.from({ length: sides }, () => .22 + random() * .025);
  const ring = (radius, height) => {
    for (let i = 0; i < sides; i++) {
      const a = i / sides * Math.PI * 2;
      at.push(Math.cos(a) * radius * radii[i], height ?? heights[i], Math.sin(a) * radius * radii[i]);
    }
  };
  ring(.36, -.06);
  ring(.27, .09);
  ring(.24);
  for (let row = 0; row < 2; row++) for (let i = 0; i < sides; i++) {
    const a = row * sides + i, b = row * sides + (i + 1) % sides;
    index.push(a, a + sides, b, b, a + sides, b + sides);
  }
  ring(.24);                               // separate rim for a sharp edge between bark and cut wood
  const center = at.length / 3;
  at.push(0, .232, 0);
  for (let i = 0; i < sides; i++) index.push(center, 3 * sides + (i + 1) % sides, 3 * sides + i);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(at, 3));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  return geometry;
}

const none = [];

function batch(name, geometry, material, count) {
  const mesh = new THREE.InstancedMesh(geometry, material, count);
  mesh.name = name;
  mesh.count = 0;
  mesh.frustumCulled = false;                  // until its instances are placed; hearts can be anywhere
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  return mesh;
}

function heartMaterial() {
  return new THREE.ShaderMaterial({
    ...glowing,
    vertexShader: /* glsl */`
varying vec2 vP;
void main() {
  vP = position.xy;
  gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.);
}`,
    fragmentShader: /* glsl */`
varying vec2 vP;
// The same angular silhouette as the HUD heart, with a warm rim and soft halo.
float heart(vec2 p) {
  float x = abs(p.x), y = p.y;
  float top = min(.40, .24 + x);
  top = min(top, .68 - x);
  return min(min(top - y, .40 - x), y + .42 - x);
}
void main() {
  float d = heart(vP);
  float core = smoothstep(.055, .085, d);
  float edge = smoothstep(-.014, .015, d);
  float halo = .24 * exp(-max(-d, 0.) * 22.);
  vec3 c = mix(vec3(1.2, .84, .60), vec3(.93, .035, .055), core);
  gl_FragColor = vec4(c * edge + vec3(.8, .23, .12) * halo, max(edge, halo));
}`
  });
}

export function makeBushes({ toon, effects, cue }) {
  const group = new THREE.Group(), pose = new THREE.Object3D();
  const leaves = batch('Bushes', bushCrown(), toon({
    key: 'bush-leaf', map: leafTexture(makeRandom(12731)), side: THREE.DoubleSide,
    head: 'varying float vTone, vRise, vFade; varying vec3 vBushTint;\n',
    vertexHead: `attribute float tone, aFade;\n${GUST}`,
    vertex: /* glsl */`
vTone = tone;
vFade = aFade;
vRise = max(transformed.y, 0.);
vBushTint = instanceColor;
vec2 base = instanceMatrix[3].xz;
float blow = gust(base, uTime);
float bend = smoothstep(0., .8, vRise);
transformed += vec3(.86, 0., .51) * bend * (blow * .055 + sin(uTime * 2.3 + base.x + transformed.y) * .014);
transformed.y += sin(uTime * 3.1 + base.y + tone * 9.) * .012 * bend;`,
    albedo: /* glsl */`
if (texture2D(map, vMapUv).a < .5 || vFade < .985 && hash1(floor(gl_FragCoord.xy)) > vFade) discard;
n = normalize((vec4(vNormal, 0.) * viewMatrix).xyz);
float low = floor(vTone), own = fract(vTone);
diffuseColor.rgb = mix(vec3(.16, .27, .055), vec3(.42, .42, .07), own) * mix(1.12, .62, low * .5) * vBushTint;
diffuseColor.rgb *= .82 + .36 * texture2D(map, vMapUv).g;
ao = mix(1., .55, low * .5) * mix(.65, 1., smoothstep(.02, .4, vRise));`,
    after: 'outgoingLight += diffuseColor.rgb * (uSunlight * vec3(1.9 / 1.42, 1.35 / 1.06, .45 / .68)) * pow(max(dot(-v, uSun), 0.), 2.2) * .95 * getShadowMask();'
  }), PLACES.bushes.length);
  leaves.receiveShadow = true;
  const veil = new THREE.InstancedBufferAttribute(new Float32Array(PLACES.bushes.length).fill(1), 1);
  veil.setUsage(THREE.DynamicDrawUsage);
  leaves.geometry.setAttribute('aFade', veil);
  const stumps = batch('Bush stumps', stumpGeometry(), toon({
    key: 'bush-stump',
    head: 'varying vec3 vWood;\n',
    vertex: 'vWood = position;',
    albedo: /* glsl */`
float grain = vnoise(vec2((vAt.x + vAt.z) * 6., vAt.y * 1.6)) * .8 + vnoise(vAt.xz * 9.) * .2;
vec3 bark = mix(vec3(.17, .115, .10), vec3(.46, .33, .24), grain);
float r = length(vWood.xz) + (grain - .5) * .025;
float ring = smoothstep(.12, .145, r) * (1. - smoothstep(.16, .18, r));
vec3 wood = mix(vec3(.71, .49, .26), vec3(.43, .27, .125), max(ring * .62, smoothstep(.20, .23, r)));
diffuseColor.rgb = mix(bark, wood, smoothstep(.65, .95, n.y)) * mix(.72, 1., smoothstep(-.04, .19, vWood.y));`
  }), PLACES.bushes.length);
  const hearts = batch('Ground hearts', new THREE.PlaneGeometry(1, 1), heartMaterial(), HEARTS);
  hearts.renderOrder = 8;
  group.add(leaves, stumps, hearts);

  // The shape of each bush is fixed by its own id. Repacking the batch after a cut changes no other bush.
  const plants = PLACES.bushes.map(bush => {
    const random = makeRandom(bush.id * 1741), y = ground(bush.x, bush.z), turn = random() * Math.PI * 2;
    const scale = bush.r / .6;
    pose.position.set(bush.x, y, bush.z);
    pose.rotation.set(0, turn, 0);
    const tall = scale * (.88 + random() * .24);
    pose.scale.set(scale, tall, scale * (.92 + random() * .16));
    pose.updateMatrix();
    const crown = pose.matrix.clone();
    const tint = new THREE.Color().setRGB(.75 + random() * .12, .84 + random() * .12, .83 + random() * .14);
    pose.scale.setScalar(bush.r / .6);
    pose.updateMatrix();
    return { id: bush.id, x: bush.x, z: bush.z, r: bush.r, top: y + 1.25 * tall, crown, tint, stump: pose.matrix.clone(), slot: -1, fade: 1 };
  });

  let lastCut, lastCount, liveRun, lastTick, nextChime;
  function plantsAt(run) {
    const cut = run.story.cut ?? none;
    if (cut === lastCut && cut.length === lastCount) return;
    lastCut = cut;
    lastCount = cut.length;
    leaves.count = stumps.count = 0;
    for (const plant of plants) {
      plant.slot = -1;
      if (cut.includes(plant.id)) {
        plant.fade = 1;                          // it grows back whole
        stumps.setMatrixAt(stumps.count++, plant.stump);
      }
      else {
        plant.slot = leaves.count;
        veil.setX(leaves.count, whole ? 1 : plant.fade);
        leaves.setColorAt(leaves.count, plant.tint);
        leaves.setMatrixAt(leaves.count++, plant.crown);
      }
    }
    leaves.instanceMatrix.needsUpdate = stumps.instanceMatrix.needsUpdate = veil.needsUpdate = true;
    if (leaves.instanceColor) leaves.instanceColor.needsUpdate = true;
    leaves.visible = leaves.count > 0;
    stumps.visible = stumps.count > 0;
    // Bushes and stumps stand still: their bounds let the camera skip them where none is in view (court, Warden).
    for (const mesh of [leaves, stumps]) if (mesh.count) {
      mesh.computeBoundingSphere();
      mesh.boundingSphere.radius += .5;          // the sway
      mesh.frustumCulled = true;
    }
  }

  // Pictures that are not play (quality pictures, lab draws) show every bush whole and leave the play fades alone.
  let whole = false;
  function thin(frame) {
    if (!frame.live) {
      if (!whole) for (const plant of plants) if (plant.slot >= 0) veil.setX(plant.slot, 1);
      veil.needsUpdate = !whole || veil.needsUpdate;
      whole = true;
      return;
    }
    const eye = frame.camera.position;
    let moved = whole;
    for (const plant of plants) {
      if (plant.slot < 0) continue;
      // When no time passes (a resume, hit-stop with a still clock) the fade holds, as the ruin pillars do.
      const fade = frame.real > 0 ? ease(plant.fade, bushVeil(eye, frame.hero, plant), 10, frame.real) : plant.fade;
      const shown = fade > .985 ? 1 : fade;
      if (shown === plant.fade && !whole) continue;
      plant.fade = shown;
      veil.setX(plant.slot, shown);
      moved = true;
    }
    whole = false;
    if (moved) veil.needsUpdate = true;
  }

  function heartsAt(run, frame) {
    hearts.count = 0;
    pose.quaternion.copy(frame.camera.quaternion);
    for (const heart of run.pickups ?? []) {
      const remaining = heart.until - run.tick;
      if (remaining <= 0 || remaining < 120 && Math.floor(remaining / 8) % 2) continue;
      const y = ground(heart.x, heart.z);
      if (y === null) continue;
      pose.position.set(heart.x, y + .96 + Math.sin(frame.time * 3 + heart.x) * .055, heart.z);
      pose.scale.setScalar(.75);
      pose.updateMatrix();
      hearts.setMatrixAt(hearts.count++, pose.matrix);
      if (hearts.count === HEARTS) break;
    }
    hearts.visible = hearts.count > 0;
    if (hearts.count) hearts.instanceMatrix.needsUpdate = true;
  }

  return {
    group,
    reset(run) {
      // A new run starts the fades and the chime clock afresh; a retry or a picture reset keeps them.
      if (run !== liveRun) {
        for (const plant of plants) plant.fade = 1;
        liveRun = run;
        lastTick = run.tick;
        nextChime = run.tick;
      }
      lastCut = null;
      plantsAt(run);
      hearts.visible = false;
    },
    event(e, run) {
      if (e.type !== 'bushCut') return;
      const random = makeRandom(e.id * 823), spots = [];
      for (let i = 0; i < 36; i++) {
        const a = random() * Math.PI * 2, r = Math.sqrt(random()) * .65;
        spots.push([e.x + Math.cos(a) * r, e.z + Math.sin(a) * r]);
      }
      effects.leaves(spots, run.hero.fx, run.hero.fz, .55);
    },
    update(run, frame) {
      plantsAt(run);
      thin(frame);
      heartsAt(run, frame);
      // Only a new tick of the current run can ring. Still pictures and quality warm-ups cannot.
      if (!frame.live || run !== liveRun || run.tick <= lastTick) return;
      lastTick = run.tick;
      if (frame.dt <= 0 || run.status !== 'play' || !run.cards.includes('seeker') || run.tick < nextChime) return;
      const target = seekerTarget(run.hero, levelOf(run).secretChests, run.story.found, run.tuning.cards.seekerRange);
      if (!target) return;
      nextChime = run.tick + CHIME_TICKS;
      effects.seeker(frame.hero, target);
      cue({ type: 'seeker', x: run.hero.x, z: run.hero.z });
    }
  };
}
