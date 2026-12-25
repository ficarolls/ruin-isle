// What the painting puts on the crag besides the rock: the bowl's broken ring wall, low broken stones along the way's
// outer side where it falls away, the bowl's paved round on its drum, and mist where the falls meet
// the sea. The meadow's own trees grow on the crag too (cragTrees, drawn by full/grass.js). Each kind is one draw.
import * as THREE from 'three';
import { BOWL, FALL, RAMPS, RESTS, crag, rockTop } from '../../../../../levels/isle/meadow/crag.js';
import { makeRandom } from './grass.js';
import { SHORE } from './cragshore.js';

/** Where the way's outer side drops more than `deep` metres: the places one could fall to one's death. */
function deepEdges(deep = 6, every = 2.4) {
  const out = [];
  for (const r of RAMPS) {
    if (r.half < 1) continue;   // the grotto's way at the sea
    let carry = 0;
    for (let i = 1; i < r.points.length; i++) {
      const [ax, az, ay] = r.points[i - 1], [bx, bz, by] = r.points[i], l = Math.hypot(bx - ax, bz - az) || 1;
      const nx = -(bz - az) / l, nz = (bx - ax) / l;
      for (let s = carry; s < l; s += every) {
        const t = s / l, x = ax + (bx - ax) * t, z = az + (bz - az) * t, y = ay + (by - ay) * t;
        for (const side of [1, -1]) {
          const ex = x + nx * side * (r.half + .9), ez = z + nz * side * (r.half + .9), below = crag(ex, ez);
          if (below === null || below < y - deep) out.push({ x: x + nx * side * (r.half - .15), z: z + nz * side * (r.half - .15), y, nx: nx * side, nz: nz * side });
        }
      }
      carry = (carry + every - (l % every)) % every;
    }
  }
  return out;
}

/** Where the meadow's own trees grow on the crag (full/grass.js makeTrees draws them): small and leaning, on the rests
 *  and the ledges beside the way, none on the bowl's top. */
export function cragTrees() {
  const random = makeRandom(5113), out = [];
  for (const s of RESTS) for (let k = 0; k < 14; k++) {
    const a = random() * Math.PI * 2, r = 3.2 + random() * 3;
    const x = s.x + Math.cos(a) * r, z = s.z + Math.sin(a) * r, y = rockTop(x, z);
    // only on the picture's own rock, where it is flat round the foot (the trunk stands on it, sunk a little)
    const flat = y !== null && [[.6, 0], [-.6, 0], [0, .6], [0, -.6]].every(([dx, dz]) => { const q = rockTop(x + dx, z + dz); return q !== null && Math.abs(q - y) < .3; });
    if (flat && Math.abs(y - s.y) < 1.5 && Math.hypot(x - BOWL.x, z - BOWL.z) > 9 && out.length < 8 && out.every(t => Math.hypot(t.x - x, t.z - z) > 4)) out.push({ x, y: y - .05, z, tall: 2.6 + random() * 1.6 });
  }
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
  // the way: flagstones in rows of two or three across, a gap of 6 cm between them
  for (const r of RAMPS) {
    if (r.half < 1) continue;
    for (let i = 1; i < r.points.length; i++) {
      const [ax, az, ay] = r.points[i - 1], [bx, bz, by] = r.points[i], l = Math.hypot(bx - ax, bz - az) || 1;
      const tx = (bx - ax) / l, tz = (bz - az) / l, nx = -tz, nz = tx, yaw = Math.atan2(tx, tz), rows = Math.max(1, Math.round(l / .9));
      const climbs = Math.abs(by - ay) / l > .12, across = 2.4;
      for (let k = 0; k < rows; k++) {
        const t = (k + .5) / rows, x = ax + (bx - ax) * t, z = az + (bz - az) * t;
        const y = climbs ? ay + (by - ay) * (k + 1) / rows : ay + (by - ay) * t;
        // a plain ground of the same stone 3 cm under the flagstones, so a joint never opens onto the rock below
        put(x, y - .09, z, across + .04, .16, l / rows + .02, yaw);
        const n = 2 + (random() > .5 ? 1 : 0), w = across / n;
        for (let j = 0; j < n; j++) {
          const o = -across / 2 + w * (j + .5) + (random() - .5) * .08;
          put(x + nx * o, y - .1, z + nz * o, w - .06, .24 + random() * .04, l / rows - .06, yaw, (random() - .5) * .02);
        }
      }
    }
  }
  // the bowl's round: rings of flagstones, the drum of two courses of blocks under its rim
  for (let ring = 0; ring < 4; ring++) {
    const r = .9 + ring * 1.05, many = Math.round(r * 6.283 / 1.1);
    for (let i = 0; i < many; i++) {
      const a = (i + ring * .5) / many * Math.PI * 2;
      put(BOWL.x + Math.cos(a) * r, BOWL.y - .1, BOWL.z + Math.sin(a) * r, 1.0, .24, 1.04 - .1, -a + Math.PI / 2, (random() - .5) * .02);
      put(BOWL.x + Math.cos(a) * r, BOWL.y - .17, BOWL.z + Math.sin(a) * r, 1.12, .2, 1.1, -a + Math.PI / 2);
    }
  }
  for (let course = 0; course < 3; course++) for (let i = 0; i < 22; i++) {
    const a = (i + course * .5) / 22 * Math.PI * 2, r = 4.45 - course * .12;
    put(BOWL.x + Math.cos(a) * r, BOWL.y - .5 - course * .62, BOWL.z + Math.sin(a) * r, 1.25, .58, .7, -a + Math.PI / 2);
  }
  // the parapet: towards the sea, broken, one gap towards the Hearth (north) for his leap
  const hearth = Math.atan2(-180 - BOWL.z, 0 - BOWL.x);
  for (let i = 0; i < 26; i++) {
    const a = i / 26 * Math.PI * 2, off = Math.abs(Math.atan2(Math.sin(a - hearth), Math.cos(a - hearth)));
    const meadow = Math.abs(Math.atan2(Math.sin(a - Math.atan2(.88, .48)), Math.cos(a - Math.atan2(.88, .48))));
    if (off < .38 || meadow < .7 || random() < .25) continue;              // the gap, the way in from the meadow, broken stones
    const tall = .45 + random() * .5;
    put(BOWL.x + Math.cos(a) * 4.5, BOWL.y + tall / 2 + .1, BOWL.z + Math.sin(a) * 4.5, .95, tall, .5, -a + Math.PI / 2, (random() - .5) * .1);
  }
  // low stones where the way falls away, laid flat on its rim
  for (const p of deepEdges(1.2, 1.7)) if (random() > .3) put(p.x, p.y + .12, p.z, .6 + random() * .4, .3 + random() * .2, .45, Math.atan2(p.nx, p.nz), (random() - .5) * .08);
  const box = new THREE.BoxGeometry(1, 1, 1);
  const tint = new Float32Array(box.attributes.position.count * 4);
  for (let i = 0; i < box.attributes.position.count; i++) tint.set([1, .45, 0, 1], i * 4);
  box.setAttribute('color', new THREE.BufferAttribute(tint, 4));
  const stones = new THREE.InstancedMesh(box, stoneMaterial, blocks.length);
  blocks.forEach(([x, y, z, sx, sy, sz, yaw, tilt], i) => {
    q.setFromEuler(e.set(tilt, yaw, tilt * .7));
    stones.setMatrixAt(i, m.compose(new THREE.Vector3(x, y, z), q, new THREE.Vector3(sx, sy, sz)));
  });
  // Its bounds from the stones themselves, not the one box at the origin: else it is culled wherever the court is not in view.
  stones.computeBoundingSphere(); stones.computeBoundingBox();
  stones.castShadow = false; stones.receiveShadow = true;
  stones.name = 'crag-stones';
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
