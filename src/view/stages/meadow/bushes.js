import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { levelOf } from '../../../levels/index.js';
import { glowing } from '../../effects.js';
import { PLACES, ground } from './land.js';
import { makeRandom } from './grass.js';

export function seekerTarget(hero, chests, found, range) {
  let nearest, distance = range;
  for (const chest of chests) {
    if (found.includes(chest.name)) continue;
    const gap = Math.hypot(chest.x - hero.x, chest.z - hero.z);
    if (gap < distance) { nearest = chest; distance = gap; }
  }
  return nearest;
}

const CLUMPS = 7, HEARTS = 64, CHIME_TICKS = 4 * 60;
const greens = [0x546a2b, 0x627b30, 0x748333, 0x8d923a];

function leafyClump() {
  const core = new THREE.IcosahedronGeometry(.71, 0), at = [];
  core.deleteAttribute('uv');
  const random = makeRandom(16341);
  // Folded leaves around a solid heart of foliage, like a small version of the meadow's tree crowns.
  for (let i = 0; i < 32; i++) {
    const y = 1 - (i + .5) * 2 / 32, a = i * 2.39996, r = Math.sqrt(1 - y * y);
    const normal = new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r);
    const center = normal.clone().multiplyScalar(.83 + random() * .08);
    const long = new THREE.Vector3(0, 1, 0).cross(normal).normalize().applyAxisAngle(normal, random() * Math.PI * 2);
    const side = long.clone().cross(normal);
    const size = .8 + random() * .4;
    const corners = [[0, -.36], [-.22, -.08], [-.17, .20], [0, .40], [.17, .20], [.22, -.08]]
      .map(([x, y]) => center.clone().addScaledVector(side, x * size).addScaledVector(long, y * size));
    const fold = center.clone().addScaledVector(normal, .13);
    for (let j = 0; j < corners.length; j++) {
      at.push(...fold, ...corners[j], ...corners[(j + 1) % corners.length]);
    }
  }
  const foliage = new THREE.BufferGeometry();
  foliage.setAttribute('position', new THREE.Float32BufferAttribute(at, 3));
  foliage.computeVertexNormals();
  const geometry = mergeGeometries([core, foliage]);
  core.dispose();
  foliage.dispose();
  return geometry;
}

function batch(name, geometry, material, count) {
  const mesh = new THREE.InstancedMesh(geometry, material, count);
  mesh.name = name;
  mesh.count = 0;
  mesh.frustumCulled = false;                  // the active instances can be anywhere on the island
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
  const group = new THREE.Group(), pose = new THREE.Object3D(), color = new THREE.Color();
  const leaves = batch('Bushes', leafyClump(), toon({
    key: 'bush-leaf', side: THREE.DoubleSide,
    albedo: 'diffuseColor.rgb *= .80 + .35 * vnoise(vec2(vAt.x + vAt.z, vAt.y) * 9.);'
  }), PLACES.bushes.length * CLUMPS);
  const stumps = batch('Bush stumps', new THREE.CylinderGeometry(.22, .32, .50, 7), toon({
    key: 'bush-stump', color: 0x65503b,
    albedo: 'diffuseColor.rgb *= mix(.75, 1.8, smoothstep(.55, .95, n.y));'
  }), PLACES.bushes.length);
  const hearts = batch('Ground hearts', new THREE.PlaneGeometry(1, 1), heartMaterial(), HEARTS);
  hearts.renderOrder = 8;
  group.add(leaves, stumps, hearts);

  // The shape of each bush is fixed by its own id. Repacking the batch after a cut changes no other bush.
  const plants = PLACES.bushes.map(bush => {
    const random = makeRandom(bush.id * 1741), y = ground(bush.x, bush.z), turn = random() * Math.PI * 2;
    const clumps = [];
    for (let i = 0; i < CLUMPS; i++) {
      const a = turn + i * Math.PI / 3, out = i ? bush.r * (.59 + random() * .13) : 0;
      const r = bush.r * (i ? .67 + random() * .15 : .88);
      pose.position.set(bush.x + Math.cos(a) * out, y + bush.r * (i ? .65 + random() * .35 : 1.43), bush.z + Math.sin(a) * out);
      pose.rotation.set(random() * .3, a, random() * .3);
      pose.scale.set(r, r * (.85 + random() * .3), r * (.82 + random() * .3));
      pose.updateMatrix();
      clumps.push({ matrix: pose.matrix.clone(), color: greens[Math.floor(random() * greens.length)] });
    }
    pose.position.set(bush.x, y + .23, bush.z);
    pose.rotation.set(0, turn, .07);
    pose.scale.setScalar(bush.r / .6);
    pose.updateMatrix();
    return { id: bush.id, clumps, stump: pose.matrix.clone() };
  });

  let lastCut, liveRun, lastTick, nextChime;
  function plantsAt(run) {
    const cut = run.story.cut ?? [], key = cut.join(',');
    if (key === lastCut) return;
    lastCut = key;
    leaves.count = stumps.count = 0;
    for (const plant of plants) {
      if (cut.includes(plant.id)) stumps.setMatrixAt(stumps.count++, plant.stump);
      else for (const clump of plant.clumps) {
        leaves.setColorAt(leaves.count, color.set(clump.color));
        leaves.setMatrixAt(leaves.count++, clump.matrix);
      }
    }
    leaves.instanceMatrix.needsUpdate = stumps.instanceMatrix.needsUpdate = true;
    if (leaves.instanceColor) leaves.instanceColor.needsUpdate = true;
    leaves.visible = leaves.count > 0;
    stumps.visible = stumps.count > 0;
  }

  function heartsAt(run, frame) {
    hearts.count = 0;
    pose.quaternion.copy(frame.camera.quaternion);
    for (const heart of run.pickups ?? []) {
      const remaining = heart.until - run.tick;
      if (remaining <= 0 || remaining < 120 && Math.floor(remaining / 8) % 2) continue;
      const y = ground(heart.x, heart.z);
      if (y === null) continue;
      pose.position.set(heart.x, y + 1.05 + Math.sin(frame.time * 3 + heart.x) * .13, heart.z);
      pose.scale.setScalar(.96);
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
      plantsAt(run);
      hearts.visible = false;
      liveRun = run;
      lastTick = run.tick;
      nextChime = run.tick;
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
      heartsAt(run, frame);
      // Only a new tick of the current run can ring. Still pictures and quality warm-ups cannot.
      if (run !== liveRun || run.tick <= lastTick) return;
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
