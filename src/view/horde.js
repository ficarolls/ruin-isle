// The vigil's crowd: every husk and soldier is one instance of one mesh, so the whole crowd is a draw in the world
// and one in the sun's shadow. The sim says where each one stands and what it does; here that becomes a pose.
import * as THREE from 'three';
import { smoothstep } from '../geometry.js';
import { toon } from './light.js';

const lerp = (a, b, t) => a + (b - a) * t;
const ease = (value, goal, rate, dt) => value + (goal - value) * (1 - Math.exp(-rate * dt));
const SIZE = { husk: 1, soldier: 1.45 };
export const CROWD = ['husk', 'soldier'];

const HEAD = 'varying vec4 vLife; varying float vMask;\n', ATTRIBUTES = 'attribute vec4 aLife; attribute float aMask;\n';
// A stand-in body until the husk model comes: a hunched dark trunk and a pale mask, swaying.
const VERTEX = /* glsl */`
vLife = aLife; vMask = aMask;
float sway = sin(uTime * 3. + aLife.z * 6.2832) * .06 * smoothstep(.2, 1., transformed.y);
transformed.x += sway;
transformed.z += .12 * smoothstep(.4, 1.2, transformed.y) * (1. + aLife.w);`;
const ALBEDO = /* glsl */`
diffuseColor.rgb = mix(vec3(.075, .045, .10), vec3(.80, .76, .72), vMask);`;
const AFTER = /* glsl */`
float gone = vnoise(vAt.xy * 7. + vAt.z * 5.); if (gone < vLife.x) discard;
outgoingLight += vec3(.75, .32, 1.5) * smoothstep(vLife.x + .14, vLife.x, gone) * step(.001, vLife.x) * 2.;
outgoingLight = mix(outgoingLight, vec3(1.6, 1.45, 1.2), vLife.y);`;

function standIn() {
  const parts = [
    new THREE.CapsuleGeometry(.24, .5, 4, 10).translate(0, .62, 0),
    new THREE.SphereGeometry(.2, 12, 8).scale(1, 1.15, .7).translate(0, 1.12, .08)
  ];
  let count = 0;
  for (const g of parts) count += g.attributes.position.count;
  const position = new Float32Array(count * 3), normal = new Float32Array(count * 3), mask = new Float32Array(count), index = [];
  let at = 0;
  parts.forEach((g, part) => {
    position.set(g.attributes.position.array, at * 3);
    normal.set(g.attributes.normal.array, at * 3);
    mask.fill(part, at, at + g.attributes.position.count);
    for (const i of g.index.array) index.push(i + at);
    at += g.attributes.position.count;
    g.dispose();
  });
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(position, 3));
  geometry.setAttribute('normal', new THREE.BufferAttribute(normal, 3));
  geometry.setAttribute('aMask', new THREE.BufferAttribute(mask, 1));
  geometry.setIndex(index);
  return geometry;
}

/** The crowd for `count` bodies at most. update() reads run.enemies; nothing here changes the run. */
export function makeHorde(count, ground) {
  const geometry = standIn(), life = new Float32Array(count * 4);
  const lives = new THREE.InstancedBufferAttribute(life, 4).setUsage(THREE.DynamicDrawUsage);
  geometry.setAttribute('aLife', lives);
  const material = toon({ key: 'horde', head: HEAD, vertexHead: ATTRIBUTES, vertex: VERTEX, albedo: ALBEDO, after: AFTER });
  const mesh = new THREE.InstancedMesh(geometry, material, count);
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  mesh.castShadow = mesh.receiveShadow = true;
  mesh.count = 0;
  // The crowd moves over the whole square: the bounds of one body would cull it wrongly.
  mesh.frustumCulled = false;
  const yaws = new Map(), flashes = new Map(), matrix = new THREE.Matrix4(), turn = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
  const at = new THREE.Vector3(), scale = new THREE.Vector3();
  return {
    mesh,
    reset() { yaws.clear(); flashes.clear(); mesh.count = 0; },
    update(run, mix, dt) {
      let n = 0;
      for (const e of run.enemies) {
        if (!CROWD.includes(e.type) || n >= count) continue;
        const x = lerp(e.px, e.x, mix), z = lerp(e.pz, e.z, mix), goal = Math.atan2(e.fx, e.fz);
        let yaw = yaws.get(e.id) ?? goal;
        yaw += Math.atan2(Math.sin(goal - yaw), Math.cos(goal - yaw)) * (1 - Math.exp(-13 * dt));
        yaws.set(e.id, yaw);
        const flash = ease(flashes.get(e.id) ?? 0, e.flash < 4 ? .9 : 0, e.flash < 4 ? 60 : 20, dt);
        flashes.set(e.id, flash);
        const k = e.stateTicks ? (e.stateTick + mix) / e.stateTicks : 0;
        const rise = e.state === 'spawn' ? smoothstep(0, 1, k) : 1, s = SIZE[e.type] * (.35 + .65 * rise);
        at.set(x, (ground(x, z) ?? 0) - (1 - rise) * .5, z);
        matrix.compose(at, turn.setFromAxisAngle(up, yaw), scale.set(s, s, s));
        mesh.setMatrixAt(n, matrix);
        life[n * 4] = e.state === 'dead' ? smoothstep(.1, 1, k) * 1.05 : 0;
        life[n * 4 + 1] = flash;
        life[n * 4 + 2] = (e.id * .618034) % 1;
        life[n * 4 + 3] = e.state === 'tell' ? 1 : e.state === 'strike' ? -1.5 : 0;
        n++;
      }
      for (const id of yaws.keys()) if (!run.enemies.some(e => e.id === id)) { yaws.delete(id); flashes.delete(id); }
      mesh.count = n;
      mesh.instanceMatrix.needsUpdate = true;
      lives.needsUpdate = true;
    }
  };
}
