import * as THREE from 'three';
import { insideSquare } from '../colossus.js';
import { SQUARE } from '../levels/vigil/land.js';

const vec = (...xyz) => new THREE.Vector3(...xyz);
const up = vec(0, 1, 0), right = vec(1, 0, 0), forward = vec(0, 0, 1);
const clamp = THREE.MathUtils.clamp;

// Rubble flies 3-5 m away from the Keeper and out of the eye's line to him; what lands within `crumble` of him turns
// to gravel in `crumbleTime` s; a taller stone crumbles down to a remnant lower than `low` (but the arm's fall and the end).
export const RUBBLE = { near: 3.5, crumble: 2.5, crumbleTime: .6, low: .5, sight: 1.1, nudge: .3 };

// Round the calm face no stone rests within this many metres (and none on the way to the eyes that see it).
const FACE_CLEAR = .9;
const segmentGap = (p, a, b) => {
  const dx = b.x - a.x, dz = b.z - a.z, length = dx * dx + dz * dz;
  const k = length ? clamp(((p.x - a.x) * dx + (p.z - a.z) * dz) / length, 0, 1) : 0;
  return Math.hypot(p.x - a.x - dx * k, p.z - a.z - dz * k);
};

// The stair's central approach and the Keeper's capsule stay clear, even
// when he moves into an old pile. Search only when a rest spot is blocked.
// `sight` is the eye's line to the Keeper ({ a, b, r }), or a list of such lines: no stone rests on them.
export function rubbleRestSpot(dest, radius, keeper, landing, head, sight) {
  const margin = radius + .2, lane = 2.7 + radius;
  const start = insideSquare(dest, margin);
  const clear = p => (Math.abs(p.x - SQUARE.x) >= lane || p.z >= SQUARE.z - 5 + radius) &&
    [keeper, landing, head].every(obstacle => !obstacle ||
      Math.hypot(p.x - obstacle.x, p.z - obstacle.z) >= radius + (obstacle.r ?? 1)) &&
    (!sight || [].concat(sight).every(line => !line || segmentGap(p, line.a, line.b) >= radius + line.r));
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

/** How much of a landed stone stays (its scale): none near the Keeper, a low remnant of a tall one, all of the big ones. */
export function rubbleKeep(rest, keeper, height, big = false) {
  if (Math.hypot(rest.x - keeper.x, rest.z - keeper.z) < RUBBLE.crumble) return 0;
  return big || height <= RUBBLE.low ? 1 : RUBBLE.low * .9 / height;
}

// The GLB's mesh child contains Meshopt's quantization transform. Bake that
// once into floating-point vertex data, leaving its parent in bone space.
// The cut faces (dark, R < .5) are flat: each triangle its own normal, no smooth shading across the cut's edges.
// The skin keeps the body's own normals so a chunk reads as the plate it came from.
function readChunks(source) {
  const entries = [];
  source.scene.updateMatrixWorld(true);
  source.scene.traverse(node => {
    const data = node.userData;
    if (!data.bone || !Number.isInteger(data.chunk)) return;
    const child = node.children[0], from = child.geometry;
    const { position, normal, color, uv } = from.attributes, index = from.index;
    const points = [], normals = [], colors = [], uvs = [], normalMatrix = new THREE.Matrix3().getNormalMatrix(child.matrix);
    const corner = [vec(), vec(), vec()], bent = [vec(), vec(), vec()], face = vec(), edge = vec();
    for (let t = 0; t < index.count; t += 3) {
      const ids = [index.getX(t), index.getX(t + 1), index.getX(t + 2)];
      const cut = ids.every(i => color.getX(i) < .5);
      ids.forEach((i, k) => {
        corner[k].fromBufferAttribute(position, i).applyMatrix4(child.matrix);
        bent[k].fromBufferAttribute(normal, i).applyNormalMatrix(normalMatrix);
      });
      face.subVectors(corner[1], corner[0]).cross(edge.subVectors(corner[2], corner[0])).normalize();
      if (face.dot(bent[0].clone().add(bent[1]).add(bent[2])) < 0) face.negate();
      ids.forEach((i, k) => {
        points.push(...corner[k].toArray());
        normals.push(...(cut ? face : bent[k]).toArray());
        colors.push(color.getX(i), color.getY(i), color.getZ(i), color.getW(i));
        uvs.push(uv.getX(i), uv.getY(i));
      });
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 4));
    geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geometry.setIndex(Array.from({ length: points.length / 3 }, (_, i) => i));
    entries.push({ ...data, node, geometry, points, normals, center: vec(...data.centre),
      restBone: node.matrixWorld.clone(), position: vec(), matrix: new THREE.Matrix4(), moving: false });
  });
  return entries;
}

// One indexed mesh for all the fragments, with a compact visible index. Only
// the vertices of moving fragments are transformed; resting stones cost no work.
// `crumble(at, radius)` is called once when a stone turns to gravel (the view throws the gravel and dust).
// `local(entry)`, when given, is the matrix from a chunk's bone space to the body's own space: each vertex keeps that
// point in `aGold` (xyz), and w = 1 while the chunk is part of the body's end (its gold veins follow it as it falls).
export function makeGuardianChunks(source, material, floor, options) {
  return makeChunkSet(readChunks(source), material, floor, options);
}

// The same flight for any set of closed stones on the guardian's bones: `entries` as readChunks() gives them (bone-space
// `points`, `normals`, `center`, a `geometry` with color, uv and any own `a…` attributes, `piece_index`, `piece`, `group`,
// `chunk`, `outward`, `volume`, `node.name`). The view's own core stones fly with it too.
export function makeChunkSet(entries, material, floor, { crumble, local, name = 'Guardian real chunks' } = {}) {
  const geometry = new THREE.BufferGeometry();
  const vertices = entries.reduce((n, entry) => n + entry.geometry.attributes.position.count, 0);
  const elements = entries.reduce((n, entry) => n + entry.geometry.index.count, 0);
  const positions = new Float32Array(vertices * 3), normals = new Float32Array(vertices * 3);
  const colors = new Float32Array(vertices * 4), uvs = new Float32Array(vertices * 2), indices = new Uint32Array(elements);
  // Attributes of the stones' own (`aRaw`, …) are carried over as they are.
  const own = Object.entries(entries[0]?.geometry.attributes ?? {}).filter(([key]) => /^a[A-Z]/.test(key) && key !== 'aGold')
    .map(([key, attribute]) => [key, attribute.itemSize, new Float32Array(vertices * attribute.itemSize)]);
  let offset = 0;
  for (const entry of entries) {
    const { color, uv, position } = entry.geometry.attributes;
    entry.offset = offset;
    for (const [key, size, values] of own) values.set(entry.geometry.attributes[key].array.subarray(0, position.count * size), offset * size);
    for (let i = 0; i < position.count; i++, offset++) {
      colors.set([color.getX(i), color.getY(i), color.getZ(i), color.getW(i)], offset * 4);
      uvs.set([uv.getX(i), uv.getY(i)], offset * 2);
    }
  }
  for (const [key, size, values] of own) geometry.setAttribute(key, new THREE.BufferAttribute(values, size));
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3).setUsage(THREE.DynamicDrawUsage));
  geometry.setAttribute('normal', new THREE.BufferAttribute(normals, 3).setUsage(THREE.DynamicDrawUsage));
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 4));
  geometry.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geometry.setIndex(new THREE.BufferAttribute(indices, 1).setUsage(THREE.DynamicDrawUsage));
  const gold = new Float32Array(vertices * 4);
  geometry.setAttribute('aGold', new THREE.BufferAttribute(gold, 4));
  if (local) for (const entry of entries) {
    const matrix = local(entry);
    if (!matrix) continue;
    for (let i = 0; i < entry.points.length; i += 3) gold.set(vec().fromArray(entry.points, i).applyMatrix4(matrix).toArray(), (entry.offset + i / 3) * 4);
  }
  function golden(entry, on) {
    if (!!entry.golden === on) return;
    entry.golden = on;
    for (let i = 0; i < entry.points.length / 3; i++) gold[(entry.offset + i) * 4 + 3] = on ? 1 : 0;
    geometry.attributes.aGold.needsUpdate = true;
  }
  geometry.setDrawRange(0, 0);
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = name; mesh.castShadow = true; mesh.frustumCulled = false; mesh.visible = false;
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

  // The lowest of a few ways to lie: the rotation and its height above the floor's contact.
  function lie(entry, scale, base, keep) {
    const turns = keep ? [null] : [null, [right, Math.PI / 2], [right, -Math.PI / 2], [forward, Math.PI / 2], [forward, -Math.PI / 2], [right, Math.PI]];
    let best = null;
    for (const t of turns) {
      const q = t ? new THREE.Quaternion().setFromAxisAngle(t[0], t[1]).multiply(base) : base.clone();
      let low = Infinity, high = -Infinity, radius = .15;
      for (let i = 0; i < entry.points.length; i += 3) {
        p.fromArray(entry.points, i).sub(entry.center).multiply(scale).applyQuaternion(q);
        low = Math.min(low, p.y); high = Math.max(high, p.y);
        radius = Math.max(radius, Math.hypot(p.x, p.z));
      }
      if (!best || high - low < best.height - 1e-6) best = { rotation: q, low, height: high - low, radius };
    }
    return best;
  }

  // `faceRest` ({ x, z, dx, dz, sx, sz, tilt }): where the end's face lies, on its cheek, looking along (dx, dz) and a
  // little up, the crown toward (sx, sz).
  function start(entry, record, matrix, seed, keeper, landing, eye, faceRest) {
    const from = entry.center.clone().applyMatrix4(matrix), rotation = new THREE.Quaternion(), scale = vec();
    matrix.decompose(vec(), rotation, scale);
    const angle = (entry.piece_index * 7 + entry.chunk * 13 + seed * .17) * 2.39996;
    const outward = vec(...entry.outward).transformDirection(matrix);
    const blow = vec(record.fx ?? Math.sin(angle), 0, record.fz ?? Math.cos(angle)).normalize();
    // Away from the Keeper (the blow's way), out of the body, and toward the edge of the fight.
    const edge = vec(from.x - SQUARE.x, 0, from.z - SQUARE.z);
    const direction = outward.multiplyScalar(.60).addScaledVector(blow, .85).addScaledVector(edge.lengthSq() > .01 ? edge.normalize() : blow, .35);
    direction.y = 0;
    if (direction.lengthSq() < .01) direction.copy(blow);
    direction.normalize();
    const volumeRadius = clamp(Math.cbrt(entry.volume) * Math.max(scale.x, scale.y, scale.z), .15, 1.4);
    const big = !!(record.final || record.arm);
    const distance = record.final ? 1.6 + 1.1 * (1 + Math.sin(angle)) : 3 + (1 + Math.sin(angle));
    const dest = record.arm ? vec(record.arm.x, 0, record.arm.z).addScaledVector(direction, .35 + volumeRadius) : from.clone().addScaledVector(direction, distance);
    const face = entry.piece === 'head' && entry.group === 'end';
    const axis = vec(Math.cos(angle), .4, Math.sin(angle)).normalize();
    let endRotation = new THREE.Quaternion().setFromAxisAngle(axis, 1.5 + entry.chunk * .7).multiply(rotation);
    if (face && faceRest) {
      // The calm face ends on its cheek, turned to where the eye will stand, irrespective of the bow at the blow.
      entry.restBone.decompose(vec(), endRotation, vec());
      const front = vec(faceRest.dx, Math.tan(faceRest.tilt ?? 0), faceRest.dz).normalize(), top = vec(faceRest.sx, 0, faceRest.sz).normalize();
      const basis = new THREE.Matrix4().makeBasis(top.clone().cross(front), top, front);
      endRotation.premultiply(new THREE.Quaternion().setFromRotationMatrix(basis));
    } else if (face) {
      // Without a place for it the sculpted face ends looking up, irrespective of the bow at the blow.
      entry.restBone.decompose(vec(), endRotation, vec());
      endRotation.premultiply(new THREE.Quaternion().setFromAxisAngle(right, -Math.PI / 2));
      endRotation.premultiply(new THREE.Quaternion().setFromAxisAngle(up, record.yaw ?? 0));
    }
    const rested = lie(entry, scale, endRotation, face);
    endRotation = rested.rotation;
    const { low, radius, height } = rested;
    // At the break the Keeper keeps a wide ring; the end's mound keeps clear of where he lands.
    const near = { x: keeper.x, z: keeper.z, r: big ? RUBBLE.crumble + .2 : RUBBLE.near };
    const sight = eye && !big ? { a: { x: eye.x, z: eye.z }, b: near, r: RUBBLE.sight } : null;
    const clearFace = !face && faceRest?.sight ? { x: faceRest.sight[0].a.x, z: faceRest.sight[0].a.z, r: FACE_CLEAR } : null;
    const to = face && faceRest ? faceRest : rubbleRestSpot(dest, radius, near, landing, clearFace, [sight, ...faceRest?.sight ?? []]);
    const rest = vec(to.x, floor - low + .015, to.z);
    const lift = 2.1 + clamp(outward.y, -.45, .65);
    const airTime = Math.max(.2, (lift + Math.sqrt(lift ** 2 + 36 * Math.max(0, from.y - rest.y))) / 18);
    return { from, rest, spot: rest.clone(), radius, height, low, big, face, scale, rotation, endRotation, axis, landing: airTime, duration: airTime + .55,
      spin: face ? .45 : 1 + entry.chunk % 3, crumbleAt: undefined, keep: 1 };
  }

  const shrunk = vec();
  function fly(entry, age) {
    const { from, rest, scale, rotation, endRotation, axis, landing, duration, spin, crumbleAt, keep, low } = entry.flight;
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
    // Gravel: the stone sinks into itself, to a low remnant or to nothing, its foot kept on the paving.
    const crumbling = crumbleAt == null ? 0 : clamp((age - crumbleAt) / RUBBLE.crumbleTime, 0, 1), left = 1 - (1 - keep) * crumbling;
    if (left < 1) center.y += low * (1 - left);
    shrunk.copy(scale).multiplyScalar(Math.max(left, 1e-3));
    transform.compose(center, q, shrunk);
    transform.multiply(new THREE.Matrix4().makeTranslation(-entry.center.x, -entry.center.y, -entry.center.z));
    write(entry, transform);
    entry.gone = left <= 0;
    entry.moving = age < duration || crumbleAt != null && crumbling < 1;
  }

  return {
    mesh, entries,
    // `swapFace`: the view lays its own sculpted face where this one comes to rest, so this one goes once at rest.
    // `attached`: pieces whose stones are still drawn on their bones (no record yet), as the face is before the fall.
    update(records, endRecords, bones, poseAt, tick, seed, keeper, landing, eye, faceRest, swapFace = false, attached = null) {
      const faceEntry = entries.find(entry => entry.piece === 'head' && entry.group === 'end');
      const clearOf = landing && { x: landing.x, z: landing.z, r: RUBBLE.crumble + .2 };
      dirty = false;
      const visible = [];
      for (const entry of entries) {
        const id = entry.piece_index;
        const face = entry.piece === 'head' && entry.group === 'end';
        const record = face ? endRecords.get(id) : records.get(id);
        const attachedFace = face && !record && records.has(id) || !record && !!attached?.has(id);
        if (!record && !attachedFace) continue;
        // A body without this plate (older cut) has no bone for it: skip its chunks.
        const bone = bones.get(id)?.bone;
        if (!bone) continue;
        golden(entry, attachedFace || !!record.final);
        if (attachedFace) {
          visible.push(entry);
          write(entry, bone.matrixWorld);
          continue;
        }
        if (!entry.flight) {
          entry.flight = start(entry, record, poseAt(id, record, bone), seed, keeper, clearOf, eye, face ? faceRest : faceRest && { sight: faceRest.sight });
          entry.moving = true;
        }
        const flight = entry.flight, age = Math.max(0, (tick - record.tick) / 60);
        // On landing: near the Keeper, or too tall for small rubble, it turns to gravel; the face never does.
        if (flight.crumbleAt === undefined && age >= flight.landing) {
          flight.keep = flight.face ? 1 : rubbleKeep(flight.rest, keeper, flight.height, flight.big);
          flight.crumbleAt = flight.keep < 1 ? flight.landing : null;
          if (flight.keep < 1) crumble?.(flight.rest, flight.radius);
        }
        if (entry.gone) continue;
        if (face && swapFace && age >= flight.duration) {
          if (entry.moving) fly(entry, age);
          continue;
        }
        const { rest, spot } = flight, radius = flight.radius * flight.keep;
        const faceFlight = faceEntry?.flight;
        const head = !face && faceFlight ? { x: faceFlight.rest.x, z: faceFlight.rest.z, r: faceRest ? Math.max(FACE_CLEAR, faceFlight.radius + .25) : faceFlight.radius + .25 }
          : !face && faceRest ? { x: faceRest.x, z: faceRest.z, r: FACE_CLEAR } : null;
        // A Keeper walking into resting rubble pushes it aside: it slides to the nearest clear spot.
        // Stone that goes wholly to gravel crumbles where it fell.
        if (flight.keep === 0) { spot.x = rest.x; spot.z = rest.z; }
        // Nor in front of the calm face, on the way to where the eye stands to see it.
        const to = flight.keep === 0 || face ? spot : rubbleRestSpot(spot, radius, keeper, clearOf, head, faceRest?.sight);
        spot.x = to.x; spot.z = to.z;
        const gap = Math.hypot(spot.x - rest.x, spot.z - rest.z), shifted = gap > 1e-6;
        if (shifted) {
          const k = gap < 1e-3 ? 1 : RUBBLE.nudge;
          rest.x += (spot.x - rest.x) * k; rest.z += (spot.z - rest.z) * k;
        }
        if (entry.moving || shifted) fly(entry, age);
        if (!entry.gone) visible.push(entry);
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
      for (const entry of entries) { entry.flight = null; entry.written = entry.moving = entry.gone = false; golden(entry, false); }
      visibleKey = ''; mesh.visible = false; geometry.setDrawRange(0, 0);
    }
  };
}
