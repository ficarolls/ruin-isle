// What the painting puts on the crag besides the rock: the way paved in the court's stone from the breach to the bowl,
// its kerb of low stones along every open edge (fallen at a few gaps), the court's lamps at its foot, the bowl's paved
// round on its drum and its broken ring wall, and mist where the falls meet the sea. The meadow's own trees grow on the
// crag too (cragTrees, drawn by full/grass.js). Each kind is one draw.
import * as THREE from 'three';
import { BOWL, FALL, GAPS, LAMPS, LANDINGS, RAMPS, RESTS, crag, kerbAt, parapet, rockTop, wayEdges, wayNear } from '../../../../../levels/isle/meadow/crag.js';
import { makeRandom } from './grass.js';
import { SHORE } from './cragshore.js';

/**
 * Where the meadow's own trees grow on the crag (full/grass.js makeTrees draws them): small and leaning, on the rests
 * and the ledges, against the sky; none on the bowl's top, and no crown within 6 m of the way's middle line from 2 m
 * under it to 9 m over it, where the eye follows him (makeTrees leans each crown up to 5 m toward x .86, z .51).
 */
export function cragTrees() {
  const random = makeRandom(5113), out = [];
  const line = RAMPS.filter(r => r.half >= 1).flatMap(r => r.points.slice(1).flatMap((b, i) => {
    const a = r.points[i], l = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.ceil(l / .5);
    return Array.from({ length: n + 1 }, (_, k) => [a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n, a[2] + (b[2] - a[2]) * k / n]);
  }));
  const clear = (x, y, z, tall) => {
    const cx = x + .86 * 1.9, cz = z + .51 * 1.9, low = y + 1.6, high = y + tall + 2.3;
    return line.every(([px, pz, py]) => Math.hypot(px - cx, pz - cz) > 6 + 4 || high < py - 2 || low > py + 9);
  };
  // every flat spot of the rock (a metre apart) where a crown is clear of the way, high on the mountain; then the three
  // highest that stand far apart (they show against the sky from the meadow and the way)
  const spots = [];
  for (let x = -100; x <= -14; x += 1) for (let z = -40; z <= 12; z += 1) {
    const y = rockTop(x, z), tall = 2.8 + random() * 1.4;
    if (y === null || y < 8 || crag(x, z, false) !== null) continue;
    const flat = [[.6, 0], [-.6, 0], [0, .6], [0, -.6]].every(([dx, dz]) => { const q = rockTop(x + dx, z + dz); return q !== null && Math.abs(q - y) < .3; });
    if (flat && Math.hypot(x - BOWL.x, z - BOWL.z) > 9 && clear(x, y, z, tall)) spots.push({ x, y: y - .05, z, tall });
  }
  spots.sort((p, q) => q.y - p.y);
  for (const p of spots) if (out.length < 3 && out.every(t => Math.hypot(t.x - p.x, t.z - p.z) > 15)) out.push(p);
  return out;
}

export function makeCragDress(stoneMaterial, toon, shared) {
  const group = new THREE.Group(), random = makeRandom(4021), m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
  // Everything one stands on or beside is the court's stone, in one draw: flagstones along the way with a step's edge
  // where it climbs, the bowl's round of flagstones, the drum under it, its broken parapet towards the sea (one gap
  // towards the Hearth, from which he leaps), and low stones where the way falls away. Each stone's tint and moss is
  // the court's (stone(), its vertex colour: no carving, a little warmth, a little moss in the joints).
  const blocks = [];
  const put = (x, y, z, sx, sy, sz, yaw, tilt = 0) => blocks.push([x, y, z, sx, sy, sz, yaw, tilt]);
  // the way: flagstones in rows of two to four across its whole width (wider at its turns), a gap of 6 cm between them;
  // each stone is laid by the stretch it lies nearest to, and the round of a turn's outside by the turn itself, so no
  // two overlap. The first steps of the climb are pale: the way up is seen from the court.
  // each block may carry a mark: 1 pale (the first steps), 2 burning (a lamp's flame)
  const marks = new Map();
  const inGap = (k, seg, side, at) => GAPS.some(g => g.ramp === k && g.seg === seg && g.side === side && Math.abs(at - g.at) < g.long / 2 + .3);
  RAMPS.forEach((r, k) => {
    if (r.half < 1) return;
    const P = r.points, halfAt = i => P[i][3] ?? r.half;
    for (let i = 1; i < P.length; i++) {
      const [ax, az, ay] = P[i - 1], [bx, bz, by] = P[i], l = Math.hypot(bx - ax, bz - az) || 1;
      // rows of about .9 m, and no step taller than 18 cm: each row lies at the way's height at its own middle, so the
      // feet stand on it within a hand
      const tx = (bx - ax) / l, tz = (bz - az) / l, nx = -tz, nz = tx, yaw = Math.atan2(tx, tz), rows = Math.max(1, Math.round(l / .9), Math.ceil(Math.abs(by - ay) / .18));
      const climbs = Math.abs(by - ay) / l > .12;
      for (let row = 0; row < rows; row++) {
        const t = (row + .5) / rows, x = ax + (bx - ax) * t, z = az + (bz - az) * t;
        const y = ay + (by - ay) * t + (climbs ? Math.abs(by - ay) / rows * .3 : 0);
        const across = 2 * (halfAt(i - 1) + (halfAt(i) - halfAt(i - 1)) * t) - .1, n = Math.max(2, Math.round(across / 1.05 + random() * .4)), w = across / n;
        const first = k === 0 && y > ay - 1e-6 && y < 3.4 && climbs || k === 0 && i === 3 && t > .6;
        // beside a wall the rock's floor runs .6 m past the paving (bright in the light): a gutter of the same stone covers it
        for (const side of [1, -1]) {
          const half = across / 2 + .05, gx = x + nx * side * (half + .3), gz = z + nz * side * (half + .3);
          const own = wayNear(gx, gz), q = crag(gx, gz), kerb = kerbAt(gx, gz);
          // where the kerb's stones stand there is no gutter
          if (y < 2.2 || kerb !== null && q !== null && Math.abs(q - kerb) < .05) continue;
          if (own.ramp !== k || own.seg !== i || own.at < .02 || own.at > own.long - .02 || q === null || q < y - .3 && kerb === null) continue;
          put(gx, y - .1, gz, .62, .22, l / rows - .02, yaw, (random() - .5) * .02);
        }
        for (let j = 0; j < n; j++) {
          const o = -across / 2 + w * (j + .5) + (random() - .5) * .08, sx = x + nx * o, sz = z + nz * o, own = wayNear(sx, sz);
          if (own.ramp !== k || own.seg !== i || own.at < .02 || own.at > own.long - .02) continue;
          const edge = j === 0 || j === n - 1, side = o > 0 ? 1 : -1, broken = edge && inGap(k, i, side, own.at);
          // a plain ground of the same stone 3 cm under each flagstone, so a joint never opens onto the rock below
          put(x + nx * (-across / 2 + w * (j + .5)), y - .09, z + nz * (-across / 2 + w * (j + .5)), w + .12, .16, l / rows + .04, yaw);
          // at a gap where the kerb has fallen the paving's edge is broken too: narrower stones, tipped out and down
          const stone = [sx - nx * side * (broken ? w * .2 : 0), y - .1 - (broken ? .05 : 0), sz - nz * side * (broken ? w * .2 : 0),
            (w - .06) * (broken ? .55 + random() * .2 : 1), .24 + random() * .04, l / rows - .06, yaw, broken ? side * .14 : (random() - .5) * .02];
          if (first) marks.set(blocks.length, 1);
          blocks.push(stone);
        }
      }
      // the outside of the turn at the far end: rings of stones round it, laid by the turn
      if (i < P.length - 1) {
        const [cx, cz] = P[i + 1], m = Math.hypot(cx - bx, cz - bz) || 1, mx = -(cz - bz) / m, mz = (cx - bx) / m;
        const turn = Math.atan2(nx * mz - nz * mx, nx * mx + nz * mz), half = halfAt(i), side = turn > 0 ? -1 : 1;
        const a0 = Math.atan2(nz * side, nx * side);
        for (let rr = .45; rr < half; rr += .9) {
          const many = Math.max(1, Math.ceil(Math.abs(turn) * rr / 1.05));
          for (let q = 0; q < many; q++) {
            const aa = a0 + turn * (q + .5) / many, sx = bx + Math.cos(aa) * rr, sz = bz + Math.sin(aa) * rr, own = wayNear(sx, sz);
            if (own.ramp !== k || !(own.seg === i && own.at >= own.long - .02 || own.seg === i + 1 && own.at <= .02)) continue;
            const arc = Math.abs(turn) * rr / many;
            put(sx, by - .09, sz, .92, .16, arc + .04, -aa);
            put(sx, by - .1, sz, .84, .24 + random() * .04, Math.max(.3, arc - .06), -aa, (random() - .5) * .02);
          }
        }
      }
    }
  });
  // the landings: rings of flagstones round their middle, where no ramp's paving lies
  for (const l of LANDINGS) for (let rr = .5; rr < l.r; rr += 1) {
    const many = Math.max(3, Math.round(rr * 6.283 / 1.05));
    for (let q = 0; q < many; q++) {
      const aa = (q + rr) / many * Math.PI * 2, sx = l.x + Math.cos(aa) * rr, sz = l.z + Math.sin(aa) * rr, own = wayNear(sx, sz);
      if (own.gap < own.half) continue;
      put(sx, l.y - .09, sz, 1.02, .16, rr * 6.283 / many + .04, -aa);
      put(sx, l.y - .1, sz, .94, .24 + random() * .04, rr * 6.283 / many - .06, -aa, (random() - .5) * .02);
    }
  }
  // the bowl's round: rings of flagstones, the drum of two courses of blocks under its rim
  for (let ring = 0; ring < 4; ring++) {
    const r = .9 + ring * 1.05, many = Math.round(r * 6.283 / 1.1);
    for (let i = 0; i < many; i++) {
      const a = (i + ring * .5) / many * Math.PI * 2;
      put(BOWL.x + Math.cos(a) * r, BOWL.y - .1, BOWL.z + Math.sin(a) * r, 1.0, .24, 1.04 - .1, -a + Math.PI / 2, (random() - .5) * .02);
      put(BOWL.x + Math.cos(a) * r, BOWL.y - .13, BOWL.z + Math.sin(a) * r, 1.16, .2, 1.14, -a + Math.PI / 2);
    }
  }
  for (let course = 0; course < 3; course++) for (let i = 0; i < 22; i++) {
    const a = (i + course * .5) / 22 * Math.PI * 2, r = 4.45 - course * .12;
    put(BOWL.x + Math.cos(a) * r, BOWL.y - .5 - course * .62, BOWL.z + Math.sin(a) * r, 1.25, .58, .7, -a + Math.PI / 2);
  }
  // the parapet: the rules' blocks (crag.js parapet()), each a solid there
  for (const p of parapet()) put(p.x, BOWL.y + p.tall / 2 + .1, p.z, .95, p.tall, .5, -p.a + Math.PI / 2, (random() - .5) * .1);
  // the kerb: a low broken wall of the court's stone on the rules' kerb (crag.js wayEdges, a point every .8 m along each
  // edge in order): long pieces of two to four points that touch end to end, now and then a short one lying tipped
  // between them, as the court's low walls; each stands to the kerb's top less a hand, set .15 m into the rock
  const edges = wayEdges(), runs = [];
  for (const p of edges) { const last = runs.at(-1)?.at(-1); if (last && Math.hypot(p.x - last.x, p.z - last.z) < 1.2) runs.at(-1).push(p); else runs.push([p]); }
  const up = new THREE.Vector3(0, 1, 0), along = new THREE.Vector3(), across = new THREE.Vector3(), basis = new THREE.Matrix4();
  for (const run of runs) for (let i = 0; i < run.length;) {
    const n = Math.min(run.length - i, 2 + Math.floor(random() * 3)), a = run[i], b = run[i + n - 1];
    const lie = n === 2 && random() < .25;
    // the piece from the first point to the last, half a step past each (so pieces meet), its top along the kerb's
    along.set(b.x - a.x, b.top - a.top, b.z - a.z);
    const span = along.length(), long = span + .78 + (lie ? -.3 : 0);
    if (span < 1e-6) along.set(-a.nz, 0, a.nx); else along.divideScalar(span);
    across.crossVectors(up, along).normalize();
    const lift = new THREE.Vector3().crossVectors(along, across).normalize();
    const top = (a.top + b.top) / 2 - random() * .06, floor = (a.y + b.y) / 2, tall = lie ? .32 : top - floor + .15;
    const mid = new THREE.Vector3((a.x + b.x) / 2, lie ? floor + .1 : top - tall / 2, (a.z + b.z) / 2);
    const quat = new THREE.Quaternion().setFromRotationMatrix(basis.makeBasis(across, lift, along));
    if (lie) quat.multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, .35)));
    blocks.push([mid.x, mid.y, mid.z, .48 + random() * .06, tall, long, 0, 0, quat]);
    i += n;
  }
  // where the kerb has fallen: its stones lie tipped past the edge on the rock, if there is rock near under it
  for (const g of GAPS) {
    const P = RAMPS[g.ramp].points, [ax, az, ay] = P[g.seg - 1], [bx, bz, by] = P[g.seg], l = Math.hypot(bx - ax, bz - az);
    const tx = (bx - ax) / l, tz = (bz - az) / l, nx = -tz * g.side, nz = tx * g.side, half = P[g.seg][3] ?? RAMPS[g.ramp].half;
    for (const f of [-.35, .1, .4]) {
      const along = g.at + f * g.long, out = half + .7 + random() * .9, x = ax + tx * along + nx * out, z = az + tz * along + nz * out;
      const y = ay + (by - ay) * along / l, under = crag(x, z);
      if (under === null || under < y - 2.5) continue;
      put(x, under + .12, z, .42, .5, .75, Math.atan2(tx, tz) + random() * .6, .5 + random() * .5);
    }
  }
  // the court's lamps at the foot: a post (base, shaft, cap) on the shore rock and one set on the low stack's wall
  for (const l of LAMPS) {
    const yaw = -l.a + Math.PI / 2;
    if (l.wall) {
      const bx = l.x - Math.cos(l.a) * .25, bz = l.z - Math.sin(l.a) * .25;
      put(bx, l.top - .55, bz, .34, .9, .34, yaw);                                          // the bracket's back on the wall
      put(l.x, l.top - .2, l.z, .5, .14, .5, yaw);                                           // its shelf
      marks.set(blocks.length, 2); put(l.x, l.top - .02, l.z, .2, .24, .2, yaw + .4);            // its flame, a burning stone
    } else {
      const base = l.top - 1.25;
      put(l.x, base + .12, l.z, .56, .36, .56, yaw);
      put(l.x, base + .7, l.z, .32, .9, .32, yaw);
      put(l.x, l.top - .06, l.z, .52, .14, .52, yaw);
      marks.set(blocks.length, 2); put(l.x, l.top + .12, l.z, .2, .24, .2, yaw + .4);
    }
  }
  const box = new THREE.BoxGeometry(1, 1, 1);
  const tint = new Float32Array(box.attributes.position.count * 4);
  for (let i = 0; i < box.attributes.position.count; i++) tint.set([1, .45, 0, 1], i * 4);
  box.setAttribute('color', new THREE.BufferAttribute(tint, 4));
  const stones = new THREE.InstancedMesh(box, stoneMaterial, blocks.length);
  blocks.forEach(([x, y, z, sx, sy, sz, yaw, tilt, turned], i) => {
    if (turned) q.copy(turned); else q.setFromEuler(e.set(tilt, yaw, tilt * .7));
    stones.setMatrixAt(i, m.compose(new THREE.Vector3(x, y, z), q, new THREE.Vector3(sx, sy, sz)));
  });
  // Its bounds from the stones themselves, not the one box at the origin: else it is culled wherever the court is not in view.
  stones.computeBoundingSphere(); stones.computeBoundingBox();
  stones.castShadow = false; stones.receiveShadow = true;
  stones.name = 'crag-stones';
  // the marks into each instance's colour (index.js reads r as pale, b as burning)
  const c = new THREE.Color();
  blocks.forEach((_, i) => { const k = marks.get(i); stones.setColorAt(i, c.setRGB(k === 1 ? 1 : 0, 0, k === 2 ? 1 : 0)); });
  // Mist where the falls meet the water and along the rock's waterline: soft puffs that always face the eye, drifting,
  // all of it one draw.
  const feet = [[FALL.x, FALL.z, 2.6, 6], [-101.5, 3.1, 3.2, 7], ...SHORE.map(([x, z]) => [x, z, 1.6, 2])];
  const at = [], corner = [], size = [];
  for (const [x, z, r, many] of feet) for (let i = 0; i < many; i++) {
    const a = random() * 6.3, d = random() * r, c = [x + Math.cos(a) * d, .6 + random() * r * .6, z + Math.sin(a) * d], s = r * (.8 + random() * .7);
    for (const [cx, cy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { at.push(...c); corner.push(cx, cy); size.push(s); }
  }
  const index = [];
  for (let i = 0; i < at.length / 12; i++) index.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3);
  const puffs = new THREE.BufferGeometry();
  puffs.setAttribute('position', new THREE.Float32BufferAttribute(at, 3));
  puffs.setAttribute('aCorner', new THREE.Float32BufferAttribute(corner, 2));
  puffs.setAttribute('aSize', new THREE.Float32BufferAttribute(size, 1));
  puffs.setIndex(index);
  const mist = new THREE.Mesh(puffs, new THREE.ShaderMaterial({
    uniforms: { uTime: shared.uTime }, transparent: true, depthWrite: false,
    vertexShader: /* glsl */`
uniform float uTime; attribute vec2 aCorner; attribute float aSize; varying vec2 vC; varying float vSeed;
void main() {
  vC = aCorner; vSeed = position.x * .37 + position.z * .91;
  vec3 c = position + vec3(sin(uTime * .3 + vSeed) * .6, .25 * sin(uTime * .21 + vSeed * 2.), cos(uTime * .27 + vSeed) * .6);
  vec3 right = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]), up = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
  vec3 p = c + (right * aCorner.x + up * aCorner.y * .6) * aSize;
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.);
}`,
    fragmentShader: /* glsl */`
uniform float uTime; varying vec2 vC; varying float vSeed;
void main() {
  float r = dot(vC, vC);
  float a = smoothstep(1., .15, r) * (.16 + .06 * sin(uTime * .5 + vSeed));
  gl_FragColor = vec4(vec3(.86, .9, .96), a);
}`
  }));
  mist.frustumCulled = false;
  mist.renderOrder = 4;
  mist.name = 'crag-mist';
  group.add(stones, mist);
  return { group };
}
