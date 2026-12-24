import * as THREE from 'three';
import { insideSquare } from '../colossus.js';
import { SQUARE } from '../levels/vigil/land.js';

const vec = (...xyz) => new THREE.Vector3(...xyz);
const up = vec(0, 1, 0), right = vec(1, 0, 0);
const clamp = THREE.MathUtils.clamp;

// The stair's central approach and the Keeper's capsule stay clear, even
// when he moves into an old pile. Search only when a rest spot is blocked.
export function rubbleRestSpot(dest, radius, keeper, landing, head) {
  const margin = radius + .2, lane = 2.7 + radius;
  const start = insideSquare(dest, margin);
  const clear = p => (Math.abs(p.x - SQUARE.x) >= lane || p.z >= SQUARE.z - 5 + radius) &&
    [keeper, landing, head].every(obstacle => !obstacle ||
      Math.hypot(p.x - obstacle.x, p.z - obstacle.z) >= radius + (obstacle.r ?? 1));
  if (clear(start)) return start;
  for (let d = .25; d <= 2 * SQUARE.r; d += .25) {
    for (let i = 0; i < 32; i++) {
      const a = i * Math.PI / 16;
      const p = insideSquare({ x: start.x + Math.sin(a) * d, z: start.z + Math.cos(a) * d }, margin);
      if (clear(p)) return p;
    }
  }
  return start;
}

// The GLB's mesh child contains Meshopt's quantization transform. Bake that
// once into floating-point vertex data, leaving its parent in bone space.
function readChunks(source) {
  const entries = [];
  source.scene.updateMatrixWorld(true);
  source.scene.traverse(node => {
    const data = node.userData;
    if (!data.bone || !Number.isInteger(data.chunk)) return;
    const child = node.children[0], geometry = child.geometry;
    const position = geometry.attributes.position, normal = geometry.attributes.normal;
    const points = [], normals = [], p = vec(), n = vec(), normalMatrix = new THREE.Matrix3().getNormalMatrix(child.matrix);
    for (let i = 0; i < position.count; i++) {
      points.push(...p.fromBufferAttribute(position, i).applyMatrix4(child.matrix).toArray());
      normals.push(...n.fromBufferAttribute(normal, i).applyNormalMatrix(normalMatrix).toArray());
    }
    entries.push({ ...data, node, geometry, points, normals, center: vec(...data.centre),
      restBone: node.matrixWorld.clone(), position: vec(), matrix: new THREE.Matrix4(), moving: false });
  });
  return entries;
}

// One indexed mesh for all the fragments, with a compact visible index. Only
// the vertices of moving fragments are transformed; resting stones cost no work.
export function makeGuardianChunks(source, material, floor) {
  const entries = readChunks(source), geometry = new THREE.BufferGeometry();
  const vertices = entries.reduce((n, entry) => n + entry.geometry.attributes.position.count, 0);
  const elements = entries.reduce((n, entry) => n + entry.geometry.index.count, 0);
  const positions = new Float32Array(vertices * 3), normals = new Float32Array(vertices * 3);
  const colors = new Float32Array(vertices * 4), uvs = new Float32Array(vertices * 2), indices = new Uint32Array(elements);
  let offset = 0;
  for (const entry of entries) {
    const { color, uv, position } = entry.geometry.attributes;
    entry.offset = offset;
    for (let i = 0; i < position.count; i++, offset++) {
      colors.set([color.getX(i), color.getY(i), color.getZ(i), color.getW(i)], offset * 4);
      uvs.set([uv.getX(i), uv.getY(i)], offset * 2);
    }
  }
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3).setUsage(THREE.DynamicDrawUsage));
  geometry.setAttribute('normal', new THREE.BufferAttribute(normals, 3).setUsage(THREE.DynamicDrawUsage));
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 4));
  geometry.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geometry.setIndex(new THREE.BufferAttribute(indices, 1).setUsage(THREE.DynamicDrawUsage));
  geometry.setDrawRange(0, 0);
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = 'Guardian real chunks'; mesh.castShadow = true; mesh.frustumCulled = false; mesh.visible = false;
  const p = vec(), n = vec(), normalMatrix = new THREE.Matrix3(), transform = new THREE.Matrix4();
  let visibleKey = '', dirty = false;

  function write(entry, matrix) {
    if (entry.written && entry.matrix.equals(matrix)) return;
    entry.matrix.copy(matrix); entry.written = true;
    entry.position.copy(entry.center).applyMatrix4(matrix);
    normalMatrix.getNormalMatrix(matrix);
    for (let i = 0; i < entry.points.length; i += 3) {
      p.fromArray(entry.points, i).applyMatrix4(matrix).toArray(positions, entry.offset * 3 + i);
      n.fromArray(entry.normals, i).applyNormalMatrix(normalMatrix).toArray(normals, entry.offset * 3 + i);
    }
    dirty = true;
  }

  function start(entry, record, matrix, seed, keeper, landing) {
    const from = entry.center.clone().applyMatrix4(matrix), rotation = new THREE.Quaternion(), scale = vec();
    matrix.decompose(vec(), rotation, scale);
    const angle = (entry.piece_index * 7 + entry.chunk * 13 + seed * .17) * 2.39996;
    const outward = vec(...entry.outward).transformDirection(matrix);
    const blow = vec(record.fx ?? Math.sin(angle), 0, record.fz ?? Math.cos(angle)).normalize();
    const direction = outward.multiplyScalar(.60).addScaledVector(blow, .85);
    direction.y = 0;
    if (direction.lengthSq() < .01) direction.copy(blow);
    direction.normalize();
    const volumeRadius = clamp(Math.cbrt(entry.volume) * Math.max(scale.x, scale.y, scale.z), .15, 1.4);
    const distance = 1.3 + .65 * (1 + Math.sin(angle));
    const dest = record.arm ? vec(record.arm.x, 0, record.arm.z).addScaledVector(direction, .35 + volumeRadius) : from.clone().addScaledVector(direction, distance);
    const face = entry.piece === 'head' && entry.group === 'end';
    const axis = vec(Math.cos(angle), .4, Math.sin(angle)).normalize();
    const endRotation = new THREE.Quaternion().setFromAxisAngle(axis, 1.5 + entry.chunk * .7).multiply(rotation);
    if (face) {
      // The sculpted face ends looking up, irrespective of the bow at the blow.
      entry.restBone.decompose(vec(), endRotation, vec());
      endRotation.premultiply(new THREE.Quaternion().setFromAxisAngle(right, -Math.PI / 2));
      endRotation.premultiply(new THREE.Quaternion().setFromAxisAngle(up, record.yaw ?? 0));
    }
    let low = Infinity, radius = .15;
    for (let i = 0; i < entry.points.length; i += 3) {
      p.fromArray(entry.points, i).sub(entry.center).multiply(scale).applyQuaternion(endRotation);
      low = Math.min(low, p.y);
      radius = Math.max(radius, Math.hypot(p.x, p.z));
    }
    const to = rubbleRestSpot(dest, radius, keeper, landing);
    const rest = vec(to.x, floor - low + .015, to.z);
    const lift = 2.1 + clamp(outward.y, -.45, .65);
    const airTime = Math.max(.2, (lift + Math.sqrt(lift ** 2 + 36 * Math.max(0, from.y - rest.y))) / 18);
    return { from, rest, radius, scale, rotation, endRotation, axis, landing: airTime, duration: airTime + .55,
      spin: 1 + entry.chunk % 3 };
  }

  function fly(entry, age) {
    const { from, rest, scale, rotation, endRotation, axis, landing, duration, spin } = entry.flight;
    const k = clamp(age / duration, 0, 1), q = new THREE.Quaternion();
    const center = from.clone().lerp(rest, k);
    if (age < landing) {
      const t = age / landing;
      center.y = THREE.MathUtils.lerp(from.y, rest.y, t) + 9 * landing ** 2 * t * (1 - t);
    }
    else {
      const bounce = clamp((age - landing) / .55, 0, 1);
      center.y = rest.y + .28 * (1 - bounce) * Math.abs(Math.sin(bounce * Math.PI * 2));
    }
    if (age < duration) {
      q.setFromAxisAngle(axis, Math.sin(Math.PI * k) * spin * 2.8).multiply(rotation.clone().slerp(endRotation, k));
    } else q.copy(endRotation);
    transform.compose(center, q, scale);
    transform.multiply(new THREE.Matrix4().makeTranslation(-entry.center.x, -entry.center.y, -entry.center.z));
    write(entry, transform);
    entry.moving = age < duration;
  }

  return {
    mesh, entries,
    update(records, endRecords, bones, poseAt, tick, seed, keeper, landing) {
      const faceEntry = entries.find(entry => entry.piece === 'head' && entry.group === 'end');
      dirty = false;
      const visible = [];
      for (const entry of entries) {
        const id = entry.piece_index, bone = bones.get(id).bone;
        const face = entry.piece === 'head' && entry.group === 'end';
        const record = face ? endRecords.get(id) : records.get(id);
        const attachedFace = face && !record && records.has(id);
        if (!record && !attachedFace) continue;
        visible.push(entry);
        if (attachedFace) {
          write(entry, bone.matrixWorld);
          continue;
        }
        if (!entry.flight) {
          entry.flight = start(entry, record, poseAt(id, record, bone), seed, keeper, landing);
          entry.moving = true;
        }
        const { rest, radius } = entry.flight;
        const faceFlight = faceEntry?.flight;
        const head = !face && faceFlight ? { x: faceFlight.rest.x, z: faceFlight.rest.z, r: faceFlight.radius + .25 } : null;
        const to = rubbleRestSpot(rest, radius, keeper, landing, head);
        const shifted = to.x !== rest.x || to.z !== rest.z;
        rest.x = to.x; rest.z = to.z;
        if (entry.moving || shifted) fly(entry, Math.max(0, (tick - record.tick) / 60));
      }
      const key = visible.map(entry => entry.node.name).join(',');
      if (key !== visibleKey) {
        visibleKey = key;
        let count = 0;
        for (const entry of visible) for (let i = 0; i < entry.geometry.index.count; i++) indices[count++] = entry.geometry.index.getX(i) + entry.offset;
        geometry.setDrawRange(0, count);
        geometry.index.needsUpdate = true;
      }
      if (dirty) geometry.attributes.position.needsUpdate = geometry.attributes.normal.needsUpdate = true;
      mesh.visible = visible.length > 0;
    },
    reset() {
      for (const entry of entries) { entry.flight = null; entry.written = entry.moving = false; }
      visibleKey = ''; mesh.visible = false; geometry.setDrawRange(0, 0);
    }
  };
}
