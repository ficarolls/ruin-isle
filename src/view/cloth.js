// A cloak that lies on a body. The scene says where each point of the cloth should be (its target shape); a coarse
// grid of cloth over the cloak (across × down) hangs from that shape: the collar holds, the cloth below keeps its
// lengths, carries weight to the hem, sways a little, and is pushed out of the wearer by capsules round his bones.
// Every point of the cloak then moves as the grid moved round it, so the outside and the lining, and the mantle and
// the cape (separate pieces of the mesh), move together: no layer crosses another, no seam opens.
import * as THREE from 'three';

const STEP = 1 / 60;
const COLUMNS = 13, ROWS = 17;
// Settling a cloak just put on: this many still steps in all, at most SETTLE_EACH a picture (one picture of all of
// them stalls a phone for a tenth of a second).
const SETTLE = 48, SETTLE_EACH = 8;
// The lab may set it off, to see the old rigid cloak beside the new one.
export const clothSwitch = globalThis.__cloth ??= { off: false };

/**
 * geometry: the cloak's BufferGeometry, whose positions this writes. rest: its points at rest in the collar frame
 * (+Y up, X across), `top` and `low` its highest and lowest y. Returns reset and step.
 */
export function makeDrape(geometry, rest, top, low) {
  const count = rest.length / 3, at = geometry.attributes.position.array;
  let minX = Infinity, maxX = -Infinity;
  for (let i = 0; i < count; i++) { minX = Math.min(minX, rest[i * 3]); maxX = Math.max(maxX, rest[i * 3]); }
  const nodes = COLUMNS * ROWS;
  const corner = (base, k) => base + (k & 1) + (k >> 1) * COLUMNS;
  // Each point of the cloak in the grid: its cell and its four weights.
  const cell = new Uint32Array(count), wt = new Float32Array(count * 4);
  const splat = new Float32Array(nodes);
  for (let i = 0; i < count; i++) {
    const u = (rest[i * 3] - minX) / (maxX - minX) * (COLUMNS - 1), v = (top - rest[i * 3 + 1]) / (top - low) * (ROWS - 1);
    const c = Math.min(COLUMNS - 2, Math.floor(u)), r = Math.min(ROWS - 2, Math.floor(v)), fu = u - c, fv = v - r;
    cell[i] = r * COLUMNS + c;
    const w = [(1 - fu) * (1 - fv), fu * (1 - fv), (1 - fu) * fv, fu * fv];
    for (let k = 0; k < 4; k++) { wt[i * 4 + k] = w[k]; splat[corner(cell[i], k)] += w[k]; }
  }
  // Grid nodes with no cloth round them (the corners beside a narrow collar) take their target from a neighbour.
  const donor = new Int32Array(nodes).fill(-1);
  for (let pass = 0; pass < COLUMNS + ROWS; pass++) for (let n = 0; n < nodes; n++) {
    if (splat[n] > 1e-4 || donor[n] >= 0) continue;
    const c = n % COLUMNS, r = Math.floor(n / COLUMNS);
    for (const [dc, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      if (c + dc < 0 || c + dc >= COLUMNS || r + dr < 0 || r + dr >= ROWS) continue;
      const m = (r + dr) * COLUMNS + c + dc;
      if (splat[m] > 1e-4 || donor[m] >= 0) { donor[n] = splat[m] > 1e-4 ? m : donor[m]; break; }
    }
  }
  const pin = new Uint8Array(nodes), shape = new Float32Array(nodes), heavy = new Float32Array(nodes);
  for (let n = 0; n < nodes; n++) {
    const v = Math.floor(n / COLUMNS) / (ROWS - 1);                     // 0 at the collar, 1 at the hem
    const across = Math.abs((n % COLUMNS) / (COLUMNS - 1) - .5) * 2;     // 0 at the middle, 1 at the sides
    // The collar holds at the neck; over the shoulders the top keeps its shape but yields to an arm under it.
    pin[n] = v < .001 && across < .35 ? 1 : 0;
    // The mantle over the shoulders keeps its shape strongly but yields to an arm under it; below, the cloth hangs.
    shape[n] = v < .001 ? .85 : v < .25 ? THREE.MathUtils.lerp(.6, .12, v / .25) : THREE.MathUtils.lerp(.12, .015, (v - .25) / .75);
    heavy[n] = 1 + .7 * v * v;
  }
  const ties = [];
  for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLUMNS; c++) {
    const n = r * COLUMNS + c;
    if (c + 1 < COLUMNS) ties.push(n, n + 1);
    if (r + 1 < ROWS) ties.push(n, n + COLUMNS);
    if (c + 1 < COLUMNS && r + 1 < ROWS) ties.push(n, n + COLUMNS + 1, n + 1, n + COLUMNS);
  }
  const pairs = new Uint16Array(ties), lengths = new Float32Array(pairs.length / 2);
  const goal = new Float32Array(nodes * 3), p = new Float32Array(nodes * 3), prev = new Float32Array(nodes * 3);
  let ready = false, clock = 0, owed = 0, settle = 0;
  const seg = new THREE.Vector3(), rel = new THREE.Vector3(), q = new THREE.Vector3();

  // The cloth's own lengths: the cloak's true size at rest. On a smaller wearer it has slack, and folds.
  let measured = false;
  function measure() {
    aim(rest);
    for (let e = 0; e < lengths.length; e++) {
      const a = pairs[2 * e] * 3, b = pairs[2 * e + 1] * 3;
      lengths[e] = Math.hypot(goal[a] - goal[b], goal[a + 1] - goal[b + 1], goal[a + 2] - goal[b + 2]);
    }
    measured = true;
  }

  /** Where each grid node should be: the weighted middle of the cloth's targets round it. */
  function aim(target) {
    goal.fill(0);
    for (let i = 0; i < count; i++) for (let k = 0; k < 4; k++) {
      const n = corner(cell[i], k), w = wt[i * 4 + k];
      goal[n * 3] += target[i * 3] * w; goal[n * 3 + 1] += target[i * 3 + 1] * w; goal[n * 3 + 2] += target[i * 3 + 2] * w;
    }
    for (let n = 0; n < nodes; n++) if (splat[n] > 1e-4) for (let a = 0; a < 3; a++) goal[n * 3 + a] /= splat[n];
    for (let n = 0; n < nodes; n++) if (splat[n] <= 1e-4 && donor[n] >= 0) for (let a = 0; a < 3; a++) goal[n * 3 + a] = goal[donor[n] * 3 + a];
  }

  function substep(capsules, wind, h) {
    clock += h;
    const g = -9.8 * h * h, wx = (wind?.x ?? 0) * h * h, wy = (wind?.y ?? 0) * h * h, wz = (wind?.z ?? 0) * h * h;
    for (let n = 0; n < nodes; n++) {
      const k = n * 3;
      if (pin[n]) { p[k] = prev[k] = goal[k]; p[k + 1] = prev[k + 1] = goal[k + 1]; p[k + 2] = prev[k + 2] = goal[k + 2]; continue; }
      for (let c = 0; c < 3; c++) {
        const now = p[k + c], moved = (now - prev[k + c]) * .965;
        prev[k + c] = now;
        p[k + c] = now + moved;
      }
      // A soft breath of air, stronger toward the hem; the scene's wind on top.
      const sway = Math.sin(clock * 1.3 + n * .7) * .4 * h * h * (n / nodes);
      p[k] += wx + sway; p[k + 1] += g * heavy[n] + wy; p[k + 2] += wz + sway * .6;
      const s = shape[n];
      p[k] += (goal[k] - p[k]) * s; p[k + 1] += (goal[k + 1] - p[k + 1]) * s; p[k + 2] += (goal[k + 2] - p[k + 2]) * s;
    }
    for (let it = 0; it < 4; it++) {
      for (let e = 0; e < lengths.length; e++) {
        const a = pairs[2 * e], b = pairs[2 * e + 1], ka = a * 3, kb = b * 3;
        const wa = pin[a] ? 0 : 1, wb = pin[b] ? 0 : 1, w = wa + wb;
        if (!w) continue;
        const dx = p[kb] - p[ka], dy = p[kb + 1] - p[ka + 1], dz = p[kb + 2] - p[ka + 2];
        const d = Math.hypot(dx, dy, dz) || 1e-6, f = (d - lengths[e]) / d / w;
        p[ka] += dx * f * wa; p[ka + 1] += dy * f * wa; p[ka + 2] += dz * f * wa;
        p[kb] -= dx * f * wb; p[kb + 1] -= dy * f * wb; p[kb + 2] -= dz * f * wb;
      }
      // Out of the body: each free node leaves every capsule it has entered, by the shortest way, with room for the
      // cloth's thickness and the grid's coarseness (a coarse grid passes round a thin arm unless it keeps well off it).
      for (const { a, b, r } of capsules) {
        seg.subVectors(b, a);
        const len2 = Math.max(seg.lengthSq(), 1e-8), room = (r + .035) * 1.6;
        for (let n = 0; n < nodes; n++) {
          if (pin[n]) continue;
          const k = n * 3;
          rel.set(p[k] - a.x, p[k + 1] - a.y, p[k + 2] - a.z);
          const t = Math.max(0, Math.min(1, rel.dot(seg) / len2));
          q.copy(seg).multiplyScalar(t);
          rel.sub(q);
          const d2 = rel.lengthSq();
          if (d2 >= room * room) continue;
          const d = Math.sqrt(d2) || 1e-6, push = (room - d) / d;
          p[k] += rel.x * push; p[k + 1] += rel.y * push; p[k + 2] += rel.z * push;
        }
      }
    }
  }

  return {
    /** Forget the cloth's motion: the next step starts it on its target, settled. */
    reset() { ready = false; owed = 0; settle = 0; },
    /**
     * target: where every point of the cloak should be this frame (Float32Array, world). capsules: [{ a, b, r }] round
     * the wearer (world Vector3, metres). dt: seconds. wind: a world Vector3 of air on the free cloth (m/s²).
     */
    step(target, capsules = [], dt = STEP, wind = null) {
      if (clothSwitch.off) { at.set(target); geometry.attributes.position.needsUpdate = true; geometry.computeVertexNormals(); return; }
      if (!measured) measure();
      aim(target);
      if (!ready) {
        p.set(goal); prev.set(goal); ready = true; settle = SETTLE;
      }
      if (settle > 0) {
        const n = Math.min(settle, SETTLE_EACH);
        for (let i = 0; i < n; i++) substep(capsules, null, STEP);
        settle -= n;
        owed = 0;
      } else {
        // Fixed steps of 1/60 s against real time: a 120 or 144 Hz screen steps every second or third picture.
        owed = Math.min(owed + Math.max(0, dt), STEP * 3);
        while (owed >= STEP) { substep(capsules, wind, STEP); owed -= STEP; }
      }
      // Each point of the cloak moves as the grid moved round it.
      for (let i = 0; i < count; i++) {
        let dx = 0, dy = 0, dz = 0;
        for (let k = 0; k < 4; k++) {
          const n = corner(cell[i], k) * 3, w = wt[i * 4 + k];
          dx += (p[n] - goal[n]) * w; dy += (p[n + 1] - goal[n + 1]) * w; dz += (p[n + 2] - goal[n + 2]) * w;
        }
        at[i * 3] = target[i * 3] + dx; at[i * 3 + 1] = target[i * 3 + 1] + dy; at[i * 3 + 2] = target[i * 3 + 2] + dz;
      }
      geometry.attributes.position.needsUpdate = true;
      geometry.computeVertexNormals();
    }
  };
}

/** Capsules round a Mixamo body's torso, arms, hands and legs, from its bones (by full name, as the loader keeps them). */
export function bodyCapsules(bones, scale = 1) {
  const pick = name => bones[`mixamorig${name}`];
  const spec = [
    ['Hips', 'Spine2', .15], ['Spine2', 'Neck', .14],
    ['LeftArm', 'LeftForeArm', .06], ['LeftForeArm', 'LeftHand', .055], ['LeftHand', 'LeftHandMiddle2', .05],
    ['RightArm', 'RightForeArm', .06], ['RightForeArm', 'RightHand', .055], ['RightHand', 'RightHandMiddle2', .05],
    ['LeftUpLeg', 'LeftLeg', .085], ['LeftLeg', 'LeftFoot', .065], ['RightUpLeg', 'RightLeg', .085], ['RightLeg', 'RightFoot', .065]
  ].filter(([a, b]) => pick(a) && pick(b));
  const capsules = spec.map(([, , r]) => ({ a: new THREE.Vector3(), b: new THREE.Vector3(), r: r * scale }));
  return {
    capsules,
    /** Where the bones stand now. */
    update() {
      spec.forEach(([a, b], i) => { pick(a).getWorldPosition(capsules[i].a); pick(b).getWorldPosition(capsules[i].b); });
      return capsules;
    }
  };
}
