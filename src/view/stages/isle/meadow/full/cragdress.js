// What the painting puts on the crag besides the rock: the bowl's broken ring wall, low broken stones along the way's
// outer side where it falls away, the bowl's paved round on its drum, and mist where the falls meet
// the sea. The meadow's own trees grow on the crag too (cragTrees, drawn by full/grass.js). Each kind is one draw.
import * as THREE from 'three';
import { BOWL, FALL, RAMPS, RESTS, crag } from '../../../../../levels/isle/meadow/crag.js';
import { makeRandom } from './grass.js';
import { SHORE } from './cragshore.js';

/** A rough stone: a box with its corners pulled in, a little uneven. */
function roughStone(random) {
  const g = new THREE.BoxGeometry(1, 1, 1, 2, 2, 2), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), corner = Math.abs(x) + Math.abs(y) + Math.abs(z);
    const k = corner > 1.2 ? .78 : 1;
    p.setXYZ(i, x * k * (1 + (random() - .5) * .12), y * k, z * k * (1 + (random() - .5) * .12));
  }
  g.computeVertexNormals();
  return g;
}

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
  for (const s of RESTS) for (let k = 0; k < 3; k++) {
    const a = random() * Math.PI * 2, r = 3.2 + random() * 3;
    const x = s.x + Math.cos(a) * r, z = s.z + Math.sin(a) * r, y = crag(x, z);
    if (y !== null && Math.abs(y - s.y) < .6 && Math.hypot(x - BOWL.x, z - BOWL.z) > 9 && out.every(t => Math.hypot(t.x - x, t.z - z) > 4)) out.push({ x, y, z, tall: 2.6 + random() * 1.6 });
  }
  return out;
}

export function makeCragDress(stoneMaterial, toon, shared) {
  const group = new THREE.Group(), random = makeRandom(4021), m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
  const place = (mesh, i, x, y, z, sx, sy, sz, yaw, tilt = 0) => {
    q.setFromEuler(e.set(tilt, yaw, tilt * .6));
    mesh.setMatrixAt(i, m.compose(new THREE.Vector3(x, y, z), q, new THREE.Vector3(sx, sy, sz)));
  };
  // The bowl's ring wall: broken, a few stones missing, the rest of uneven height.
  const ring = [];
  for (let i = 0; i < 18; i++) if (random() > .22) ring.push(i);
  const edges = deepEdges(1.2, 1.9).filter(() => random() > .28);
  const stones = new THREE.InstancedMesh(roughStone(random), stoneMaterial, ring.length + edges.length);
  ring.forEach((i, k) => {
    const a = i / 18 * Math.PI * 2, r = 4.4;
    place(stones, k, BOWL.x + Math.cos(a) * r, BOWL.y + .25, BOWL.z + Math.sin(a) * r, 1.1 + random() * .4, .5 + random() * .9, .55, -a, (random() - .5) * .15);
  });
  edges.forEach((p, k) => place(stones, ring.length + k, p.x, p.y + .15, p.z, .7 + random() * .5, .35 + random() * .45, .45, Math.atan2(p.nx, p.nz), (random() - .5) * .25));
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
  // The bowl's round stands on a low drum of the court's stone, sunk half a metre into the rock: its foot is seen from
  // the meadow, where the top's edge would otherwise leave the bowl in the air.
  const drum = new THREE.Mesh(new THREE.CylinderGeometry(4.35, 4.6, 2.2, 20, 1).translate(BOWL.x, BOWL.y - 1.06, BOWL.z), stoneMaterial);
  drum.receiveShadow = drum.castShadow = true;
  drum.name = 'crag-bowl-drum';
  // The way's paving: pale flat stones laid along every ramp but the grotto's, a step's edge every 0.9 m where it climbs,
  // and the bowl's paved round. One draw, lighter than the rock, so the eye follows the way from the meadow to the bowl.
  const pave = [], shade = [];
  const quad = (a, b, c, d, t) => { pave.push(...a, ...b, ...c, ...a, ...c, ...d); for (let i = 0; i < 6; i++) shade.push(t); };
  for (const r of RAMPS) {
    if (r.half < 1) continue;
    for (let i = 1; i < r.points.length; i++) {
      const [ax, az, ay] = r.points[i - 1], [bx, bz, by] = r.points[i], l = Math.hypot(bx - ax, bz - az) || 1;
      const nx = -(bz - az) / l * (r.half - .2), nz = (bx - ax) / l * (r.half - .2), steps = Math.max(1, Math.round(l / .9));
      const climbs = Math.abs(by - ay) / l > .12;
      for (let k = 0; k < steps; k++) {
        const t0 = k / steps, t1 = (k + 1) / steps, x0 = ax + (bx - ax) * t0, z0 = az + (bz - az) * t0, x1 = ax + (bx - ax) * t1, z1 = az + (bz - az) * t1;
        const y0 = ay + (by - ay) * t0 + .05, y1 = climbs ? y0 : ay + (by - ay) * t1 + .05, tone = .85 + random() * .3;
        quad([x0 - nx, y0, z0 - nz], [x1 - nx, y1, z1 - nz], [x1 + nx, y1, z1 + nz], [x0 + nx, y0, z0 + nz], tone);
        if (climbs) { const yn = ay + (by - ay) * t1 + .05; quad([x1 - nx, y1, z1 - nz], [x1 - nx, yn, z1 - nz], [x1 + nx, yn, z1 + nz], [x1 + nx, y1, z1 + nz], tone * .7); }
      }
    }
  }
  for (let i = 0; i < 20; i++) {
    const a0 = i / 20 * Math.PI * 2, a1 = (i + 1) / 20 * Math.PI * 2, y = BOWL.y + .04, R = 4.3;
    quad([BOWL.x, y, BOWL.z], [BOWL.x, y, BOWL.z], [BOWL.x + Math.cos(a1) * R, y, BOWL.z + Math.sin(a1) * R], [BOWL.x + Math.cos(a0) * R, y, BOWL.z + Math.sin(a0) * R], .9 + random() * .2);
  }
  const paving = new THREE.BufferGeometry();
  paving.setAttribute('position', new THREE.Float32BufferAttribute(pave, 3));
  paving.setAttribute('aTone', new THREE.Float32BufferAttribute(shade, 1));
  paving.computeVertexNormals();
  const way = new THREE.Mesh(paving, toon({ key: 'crag-paving', side: THREE.DoubleSide, vertexHead: 'attribute float aTone;', head: 'varying float vTone;\n', vertex: 'vTone = aTone;',
    albedo: 'float joint = smoothstep(.06, 0., abs(fract(vAt.x * .7 + vAt.z * .45) - .5) - .44) + smoothstep(.06, 0., abs(fract(vAt.z * .8 - vAt.x * .3) - .5) - .45); diffuseColor.rgb = vec3(.62, .60, .63) * vTone * (1. - .35 * min(1., joint)) * (.9 + .2 * vnoise(vAt.xz * 2.));' }));
  way.receiveShadow = true;
  way.name = 'crag-paving';
  group.add(stones, mist, way, drum);
  return { group };
}
